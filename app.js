'use strict';
(() => {
  const $ = s => document.querySelector(s);
  const canvas = $('#c');
  const hint = $('#hint');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
  if (!gl) { $('#err').style.display = 'flex'; hint.style.display = 'none'; $('#menuBtn').style.display = 'none'; return; }
  gl.getExtension('EXT_color_buffer_float');
  gl.getExtension('EXT_color_buffer_half_float');

  // iOS peut couper le contexte WebGL en arrière-plan : on recharge proprement.
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => location.reload());

  /* ===================== Réglages ===================== */

  const QUALITY = {
    low:    { sim: 96,  dye: 384,  dpr: 1.5, stars: 6000 },
    medium: { sim: 128, dye: 512,  dpr: 2,   stars: 12000 },
    high:   { sim: 192, dye: 1024, dpr: 2,   stars: 20000 }
  };
  const SIM = { pressureIter: 20, pressure: 0.8, velDissipation: 0.2, dyeDissipation: 1.0, curl: 30, radius: 0.25, force: 6000, gravity: 50 };
  const STAR_FOCAL = 1.1;
  const BLOOM = { res0: 256, res1: 64, threshold: 0.3 };

  const STORE_KEY = 'fluide-settings-v1';
  const settings = Object.assign({ stars: true, glow: true, quality: 'medium' }, (() => {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; }
  })());
  if (!QUALITY[settings.quality]) settings.quality = 'medium';
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ } };
  const Q = () => QUALITY[settings.quality];

  /* ===================== Shaders ===================== */

  const VERT = `#version 300 es
  out vec2 vUv;
  void main() {
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    vUv = p;
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  }`;
  const HEAD = `#version 300 es
  precision highp float; precision highp sampler2D;
  in vec2 vUv; out vec4 o;`;

  const FRAG = {
    copy: HEAD + `uniform sampler2D uTex; uniform float uValue;
      void main() { o = uValue * texture(uTex, vUv); }`,

    splat: HEAD + `uniform sampler2D uTarget; uniform float uAspect; uniform vec3 uColor; uniform vec2 uPoint; uniform float uRadius;
      void main() {
        vec2 p = vUv - uPoint; p.x *= uAspect;
        o = vec4(texture(uTarget, vUv).xyz + exp(-dot(p, p) / uRadius) * uColor, 1.0);
      }`,

    // La couleur « tombe » quand on incline : la force dépend de la quantité de colorant.
    gravity: HEAD + `uniform sampler2D uVelocity; uniform sampler2D uDye; uniform vec2 uG;
      void main() {
        vec3 c = texture(uDye, vUv).rgb;
        float d = clamp(max(c.r, max(c.g, c.b)) * 3.0, 0.0, 1.0);
        o = vec4(texture(uVelocity, vUv).xy + uG * d, 0.0, 1.0);
      }`,

    advect: HEAD + `uniform sampler2D uVelocity; uniform sampler2D uSource; uniform vec2 uTexel; uniform float uDt; uniform float uDiss;
      void main() {
        vec2 coord = vUv - uDt * texture(uVelocity, vUv).xy * uTexel;
        o = texture(uSource, coord) / (1.0 + uDiss * uDt);
      }`,

    divergence: HEAD + `uniform sampler2D uVelocity; uniform vec2 uTexel;
      void main() {
        vec2 vL = vUv - vec2(uTexel.x, 0.0), vR = vUv + vec2(uTexel.x, 0.0);
        vec2 vT = vUv + vec2(0.0, uTexel.y), vB = vUv - vec2(0.0, uTexel.y);
        float L = texture(uVelocity, vL).x, R = texture(uVelocity, vR).x;
        float T = texture(uVelocity, vT).y, B = texture(uVelocity, vB).y;
        vec2 C = texture(uVelocity, vUv).xy;
        if (vL.x < 0.0) L = -C.x;
        if (vR.x > 1.0) R = -C.x;
        if (vT.y > 1.0) T = -C.y;
        if (vB.y < 0.0) B = -C.y;
        o = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
      }`,

    curl: HEAD + `uniform sampler2D uVelocity; uniform vec2 uTexel;
      void main() {
        float L = texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).y;
        float R = texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).y;
        float T = texture(uVelocity, vUv + vec2(0.0, uTexel.y)).x;
        float B = texture(uVelocity, vUv - vec2(0.0, uTexel.y)).x;
        o = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
      }`,

    vorticity: HEAD + `uniform sampler2D uVelocity; uniform sampler2D uCurl; uniform vec2 uTexel; uniform float uCurlK; uniform float uDt;
      void main() {
        float L = texture(uCurl, vUv - vec2(uTexel.x, 0.0)).x;
        float R = texture(uCurl, vUv + vec2(uTexel.x, 0.0)).x;
        float T = texture(uCurl, vUv + vec2(0.0, uTexel.y)).x;
        float B = texture(uCurl, vUv - vec2(0.0, uTexel.y)).x;
        float C = texture(uCurl, vUv).x;
        vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
        force /= length(force) + 0.0001;
        force *= uCurlK * C; force.y *= -1.0;
        vec2 v = texture(uVelocity, vUv).xy + force * uDt;
        o = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
      }`,

    pressure: HEAD + `uniform sampler2D uPressure; uniform sampler2D uDivergence; uniform vec2 uTexel;
      void main() {
        float L = texture(uPressure, vUv - vec2(uTexel.x, 0.0)).x;
        float R = texture(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
        float T = texture(uPressure, vUv + vec2(0.0, uTexel.y)).x;
        float B = texture(uPressure, vUv - vec2(0.0, uTexel.y)).x;
        o = vec4((L + R + B + T - texture(uDivergence, vUv).x) * 0.25, 0.0, 0.0, 1.0);
      }`,

    gradient: HEAD + `uniform sampler2D uPressure; uniform sampler2D uVelocity; uniform vec2 uTexel;
      void main() {
        float L = texture(uPressure, vUv - vec2(uTexel.x, 0.0)).x;
        float R = texture(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
        float T = texture(uPressure, vUv + vec2(0.0, uTexel.y)).x;
        float B = texture(uPressure, vUv - vec2(0.0, uTexel.y)).x;
        o = vec4(texture(uVelocity, vUv).xy - vec2(R - L, T - B), 0.0, 1.0);
      }`,

    // Lueur : on isole les zones très lumineuses, puis on les floute à deux échelles.
    prefilter: HEAD + `uniform sampler2D uDye; uniform float uThreshold;
      void main() {
        vec3 c = 1.0 - exp(-max(texture(uDye, vUv).rgb, 0.0) * 1.6);
        float br = max(c.r, max(c.g, c.b));
        o = vec4(c * (max(br - uThreshold, 0.0) / max(br, 0.0001)), 1.0);
      }`,

    blur: HEAD + `uniform sampler2D uTex; uniform vec2 uDir;
      void main() {
        vec3 c = texture(uTex, vUv).rgb * 0.2270270270;
        c += (texture(uTex, vUv + uDir * 1.3846153846).rgb + texture(uTex, vUv - uDir * 1.3846153846).rgb) * 0.3162162162;
        c += (texture(uTex, vUv + uDir * 3.2307692308).rgb + texture(uTex, vUv - uDir * 3.2307692308).rgb) * 0.0702702703;
        o = vec4(c, 1.0);
      }`,

    display: HEAD + `uniform sampler2D uDye; uniform sampler2D uBloomA; uniform sampler2D uBloomB; uniform float uGlow;
      void main() {
        vec3 c = 1.0 - exp(-max(texture(uDye, vUv).rgb, 0.0) * 1.6);
        c += (texture(uBloomA, vUv).rgb * 0.75 + texture(uBloomB, vUv).rgb) * uGlow;
        c = pow(c, vec3(0.9));
        float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        o = vec4(c + (n - 0.5) / 255.0, 1.0);
      }`
  };

  const STAR_VERT = `#version 300 es
  precision highp float;
  layout(location = 0) in vec3 aDir;
  layout(location = 1) in vec4 aProps; // taille, luminosité, phase, température
  uniform mat3 uRot; uniform float uAspect, uTime, uDpr, uFocal;
  out vec3 vColor;
  void main() {
    vec3 p = uRot * aDir;
    if (p.z < 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vColor = vec3(0.0); return; }
    gl_Position = vec4(p.x / p.z * uFocal / uAspect, p.y / p.z * uFocal, 0.0, 1.0);
    float px = aProps.x * uDpr;
    gl_PointSize = max(px, 3.0);
    float tw = 0.82 + 0.18 * sin(uTime * (0.8 + fract(aProps.z * 3.7) * 1.5) + aProps.z);
    float bright = aProps.y * tw * clamp(px / 3.0, 0.45, 1.0);
    vec3 cool = vec3(0.62, 0.76, 1.0), warm = vec3(1.0, 0.8, 0.58);
    float t = aProps.w;
    vec3 col = t < 0.5 ? mix(cool, vec3(1.0), t * 2.0) : mix(vec3(1.0), warm, (t - 0.5) * 2.0);
    vColor = col * bright;
  }`;
  const STAR_FRAG = `#version 300 es
  precision mediump float;
  in vec3 vColor; out vec4 o;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    o = vec4(vColor * exp(-dot(c, c) * 3.0), 1.0);
  }`;

  /* ===================== Utilitaires WebGL ===================== */

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function makeProgram(vertShader, fragSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, vertShader);
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  const fullVert = compile(gl.VERTEX_SHADER, VERT);
  const P = {};
  for (const k in FRAG) P[k] = makeProgram(fullVert, FRAG[k]);
  const starProg = makeProgram(compile(gl.VERTEX_SHADER, STAR_VERT), STAR_FRAG);
  const use = name => { gl.useProgram(P[name].p); return P[name].u; };

  const fullVAO = gl.createVertexArray();
  gl.bindVertexArray(fullVAO);

  function blit(target) {
    if (target) { gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo); gl.viewport(0, 0, target.w, target.h); }
    else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function createFBO(w, h, filter) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo, w, h, texel: [1 / w, 1 / h], bind(unit) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); return unit; }, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); } };
  }
  function createDouble(w, h, filter) {
    let a = createFBO(w, h, filter), b = createFBO(w, h, filter);
    return { get read() { return a; }, get write() { return b; }, swap() { const t = a; a = b; b = t; }, texel: a.texel, free() { a.free(); b.free(); } };
  }

  function getRes(res) {
    let aspect = gl.drawingBufferWidth / gl.drawingBufferHeight;
    if (aspect < 1) aspect = 1 / aspect;
    const min = Math.round(res), max = Math.round(res * aspect);
    return gl.drawingBufferWidth > gl.drawingBufferHeight ? { w: max, h: min } : { w: min, h: max };
  }

  /* ===================== Framebuffers ===================== */

  let velocity, dye, pressure, divergence, curl, bloomA, bloomATmp, bloomB, bloomBTmp;

  function initFBOs() {
    [velocity, dye, pressure, divergence, curl, bloomA, bloomATmp, bloomB, bloomBTmp].forEach(f => f && f.free());
    const q = Q(), s = getRes(q.sim), d = getRes(q.dye), b0 = getRes(BLOOM.res0), b1 = getRes(BLOOM.res1);
    velocity = createDouble(s.w, s.h, gl.LINEAR);
    dye = createDouble(d.w, d.h, gl.LINEAR);
    pressure = createDouble(s.w, s.h, gl.NEAREST);
    divergence = createFBO(s.w, s.h, gl.NEAREST);
    curl = createFBO(s.w, s.h, gl.NEAREST);
    bloomA = createFBO(b0.w, b0.h, gl.LINEAR); bloomATmp = createFBO(b0.w, b0.h, gl.LINEAR);
    bloomB = createFBO(b1.w, b1.h, gl.LINEAR); bloomBTmp = createFBO(b1.w, b1.h, gl.LINEAR);
  }

  function resize(force) {
    const dpr = Math.min(window.devicePixelRatio || 1, Q().dpr);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr)), h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (!force && canvas.width === w && canvas.height === h && velocity) return;
    canvas.width = w; canvas.height = h;
    initFBOs();
  }

  /* ===================== Étoiles ===================== */

  const STAR_MAX = QUALITY.high.stars;
  const starVAO = gl.createVertexArray();
  (function buildStars() {
    const data = new Float32Array(STAR_MAX * 7);
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;
    // Bande lumineuse façon Voie lactée : un grand cercle incliné, étoiles plus serrées et plus ternes.
    const nrm = [0.3, 0.9, 0.3], nl = Math.hypot(...nrm); nrm.forEach((_, i) => nrm[i] /= nl);
    const u = [nrm[1], -nrm[0], 0]; const ul = Math.hypot(...u); u.forEach((_, i) => u[i] /= ul);
    const v = [nrm[1] * u[2] - nrm[2] * u[1], nrm[2] * u[0] - nrm[0] * u[2], nrm[0] * u[1] - nrm[1] * u[0]];
    for (let i = 0; i < STAR_MAX; i++) {
      let d, band = Math.random() < 0.4;
      if (band) {
        const a = Math.random() * Math.PI * 2, off = gauss() * 0.16;
        d = [0, 1, 2].map(k => Math.cos(a) * u[k] + Math.sin(a) * v[k] + off * nrm[k]);
      } else {
        const z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - z * z);
        d = [r * Math.cos(a), z, r * Math.sin(a)];
      }
      const l = Math.hypot(...d);
      const big = Math.pow(Math.random(), 9);
      const o = i * 7;
      data[o] = d[0] / l; data[o + 1] = d[1] / l; data[o + 2] = d[2] / l;
      data[o + 3] = 1.5 + big * 3.2;                                   // taille
      data[o + 4] = (band ? 0.28 : 0.4) + Math.pow(Math.random(), 2) * 0.5 + big * 0.5; // luminosité
      data[o + 5] = Math.random() * 6.2832;                            // phase du scintillement
      data[o + 6] = Math.random();                                     // température de couleur
    }
    gl.bindVertexArray(starVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindVertexArray(fullVAO);
  })();

  const view = { yaw: 0 };
  function viewMatrix() {
    if (tilt.mat) return new Float32Array(tilt.mat);  // mode caméra : suit le téléphone à 360°
    const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw);
    return new Float32Array([cy, 0, -sy, 0, 1, 0, sy, 0, cy]);  // sinon : lente rotation automatique
  }
  function drawStars(time) {
    const rot = viewMatrix();
    gl.useProgram(starProg.p);
    gl.uniformMatrix3fv(starProg.u.uRot, false, rot);
    gl.uniform1f(starProg.u.uAspect, canvas.width / canvas.height);
    gl.uniform1f(starProg.u.uTime, time);
    gl.uniform1f(starProg.u.uDpr, canvas.width / canvas.clientWidth);
    gl.uniform1f(starProg.u.uFocal, STAR_FOCAL);
    gl.bindVertexArray(starVAO);
    gl.drawArrays(gl.POINTS, 0, Q().stars);
    gl.bindVertexArray(fullVAO);
  }

  /* ===================== Simulation ===================== */

  const radius = () => { const a = canvas.width / canvas.height, r = SIM.radius / 100; return a > 1 ? r * a : r; };

  function splat(x, y, dx, dy, color) {
    const u = use('splat');
    gl.uniform1i(u.uTarget, velocity.read.bind(0));
    gl.uniform1f(u.uAspect, canvas.width / canvas.height);
    gl.uniform2f(u.uPoint, x, y);
    gl.uniform3f(u.uColor, dx, dy, 0);
    gl.uniform1f(u.uRadius, radius());
    blit(velocity.write); velocity.swap();
    gl.uniform1i(u.uTarget, dye.read.bind(0));
    gl.uniform3f(u.uColor, color[0], color[1], color[2]);
    blit(dye.write); dye.swap();
  }

  function step(dt, g) {
    gl.disable(gl.BLEND);
    let u;
    if (Math.abs(g[0]) + Math.abs(g[1]) > 0.002) {
      u = use('gravity');
      gl.uniform1i(u.uVelocity, velocity.read.bind(0));
      gl.uniform1i(u.uDye, dye.read.bind(1));
      gl.uniform2f(u.uG, g[0] * SIM.gravity * dt, g[1] * SIM.gravity * dt);
      blit(velocity.write); velocity.swap();
    }

    u = use('curl');
    gl.uniform2fv(u.uTexel, velocity.texel);
    gl.uniform1i(u.uVelocity, velocity.read.bind(0)); blit(curl);

    u = use('vorticity');
    gl.uniform2fv(u.uTexel, velocity.texel);
    gl.uniform1i(u.uVelocity, velocity.read.bind(0));
    gl.uniform1i(u.uCurl, curl.bind(1));
    gl.uniform1f(u.uCurlK, SIM.curl); gl.uniform1f(u.uDt, dt);
    blit(velocity.write); velocity.swap();

    u = use('divergence');
    gl.uniform2fv(u.uTexel, velocity.texel);
    gl.uniform1i(u.uVelocity, velocity.read.bind(0)); blit(divergence);

    u = use('copy');
    gl.uniform1i(u.uTex, pressure.read.bind(0)); gl.uniform1f(u.uValue, SIM.pressure);
    blit(pressure.write); pressure.swap();

    u = use('pressure');
    gl.uniform2fv(u.uTexel, velocity.texel);
    gl.uniform1i(u.uDivergence, divergence.bind(1));
    for (let i = 0; i < SIM.pressureIter; i++) {
      gl.uniform1i(u.uPressure, pressure.read.bind(0));
      blit(pressure.write); pressure.swap();
    }

    u = use('gradient');
    gl.uniform2fv(u.uTexel, velocity.texel);
    gl.uniform1i(u.uPressure, pressure.read.bind(0));
    gl.uniform1i(u.uVelocity, velocity.read.bind(1));
    blit(velocity.write); velocity.swap();

    u = use('advect');
    gl.uniform2fv(u.uTexel, velocity.texel);
    gl.uniform1f(u.uDt, dt);
    gl.uniform1i(u.uVelocity, velocity.read.bind(0));
    gl.uniform1i(u.uSource, velocity.read.bind(0));
    gl.uniform1f(u.uDiss, SIM.velDissipation);
    blit(velocity.write); velocity.swap();

    gl.uniform1i(u.uVelocity, velocity.read.bind(0));
    gl.uniform1i(u.uSource, dye.read.bind(1));
    gl.uniform1f(u.uDiss, SIM.dyeDissipation);
    blit(dye.write); dye.swap();
  }

  function blurPass(a, tmp) {
    const u = use('blur');
    gl.uniform1i(u.uTex, a.bind(0)); gl.uniform2f(u.uDir, a.texel[0], 0); blit(tmp);
    gl.uniform1i(u.uTex, tmp.bind(0)); gl.uniform2f(u.uDir, 0, a.texel[1]); blit(a);
  }
  function computeBloom() {
    let u = use('prefilter');
    gl.uniform1i(u.uDye, dye.read.bind(0)); gl.uniform1f(u.uThreshold, BLOOM.threshold);
    blit(bloomA);
    blurPass(bloomA, bloomATmp);
    u = use('copy');
    gl.uniform1i(u.uTex, bloomA.bind(0)); gl.uniform1f(u.uValue, 1);
    blit(bloomB);
    blurPass(bloomB, bloomBTmp); blurPass(bloomB, bloomBTmp);
  }

  function render(time) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    if (settings.stars) drawStars(time);
    const u = use('display');
    gl.uniform1i(u.uDye, dye.read.bind(0));
    gl.uniform1i(u.uBloomA, bloomA.bind(1));
    gl.uniform1i(u.uBloomB, bloomB.bind(2));
    gl.uniform1f(u.uGlow, settings.glow ? 1 : 0);
    blit(null);
    gl.disable(gl.BLEND);
  }

  /* ===================== Inclinaison : le téléphone devient une caméra ===================== */

  // Petites fonctions de calcul 3D (matrices 3x3 rangées ligne par ligne).
  const mulM = (a, b) => {
    const r = new Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
    return r;
  };
  const transM = a => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
  const matFromQuat = ([x, y, z, w]) => [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)
  ];
  // Orientation du téléphone (alpha, beta, gamma en degrés) -> quaternion, sans blocage ni saut aux limites.
  function quatFromEuler(alpha, beta, gamma) {
    const d = Math.PI / 360;
    const cx = Math.cos(beta * d), sx = Math.sin(beta * d), cy = Math.cos(gamma * d), sy = Math.sin(gamma * d), cz = Math.cos(alpha * d), sz = Math.sin(alpha * d);
    return [sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz + sx * sy * cz, cx * cy * cz - sx * sy * sz];
  }
  const SWAP_YZ = [1, 0, 0, 0, 0, 1, 0, 1, 0];  // repère du ciel (haut = y) <-> repère terrestre (haut = z)
  const FLIP_Z = [1, 0, 0, 0, 1, 0, 0, 0, -1];  // on regarde « à travers » l'écran

  const tilt = { on: false, ready: false, target: [0, 0, 0, 1], cur: [0, 0, 0, 1], gBase: [0, 0, 0], g: [0, 0], mat: null };

  function onOrientation(e) {
    if (e.beta == null || e.gamma == null) return;
    tilt.target = quatFromEuler(e.alpha || 0, e.beta, e.gamma);
    if (!tilt.ready) { tilt.cur = tilt.target.slice(); tilt.ready = true; tilt.first = true; }
  }
  async function enableTilt() {
    const DOE = window.DeviceOrientationEvent;
    if (!DOE) return false;
    if (typeof DOE.requestPermission === 'function') {
      try { if ((await DOE.requestPermission()) !== 'granted') return false; } catch (e) { return false; }
    }
    tilt.on = true; tilt.ready = false;
    window.addEventListener('deviceorientation', onOrientation);
    return true;
  }
  function disableTilt() {
    tilt.on = false; tilt.ready = false; tilt.mat = null; tilt.g = [0, 0];
    window.removeEventListener('deviceorientation', onOrientation);
  }

  function updateTilt(dt) {
    let tg = [0, 0];
    if (tilt.on && tilt.ready) {
      // Lissage de l'orientation : fluide, sans retard visible.
      let t = tilt.target;
      if (t[0] * tilt.cur[0] + t[1] * tilt.cur[1] + t[2] * tilt.cur[2] + t[3] * tilt.cur[3] < 0) t = t.map(v => -v);
      const k = 1 - Math.exp(-dt * 18);
      const q = tilt.cur.map((v, i) => v + (t[i] - v) * k), n = Math.hypot(...q);
      tilt.cur = q.map(v => v / n);

      const R = matFromQuat(tilt.cur);
      const angle = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * Math.PI / 180;
      const c = Math.cos(angle), s = Math.sin(angle);
      const rotScreen = [c, s, 0, -s, c, 0, 0, 0, 1];
      tilt.mat = transM(mulM(mulM(FLIP_Z, rotScreen), mulM(transM(R), SWAP_YZ)));  // prêt pour WebGL (colonne par colonne)

      // Gravité ressentie par le colorant : elle suit les mouvements, puis se calme quand tu ne bouges plus.
      const gdev = [-R[6], -R[7], -R[8]];
      if (tilt.first) { tilt.gBase = gdev.slice(); tilt.first = false; }
      const kb = 1 - Math.exp(-dt * 0.35);
      tilt.gBase = tilt.gBase.map((v, i) => v + (gdev[i] - v) * kb);
      const gx = (gdev[0] - tilt.gBase[0]) * 2.4, gy = (gdev[1] - tilt.gBase[1]) * 2.4;
      tg = [clamp(gx * c + gy * s, -1, 1), clamp(-gx * s + gy * c, -1, 1)];
    }
    const k = 1 - Math.exp(-dt * 6);
    tilt.g[0] += (tg[0] - tilt.g[0]) * k; tilt.g[1] += (tg[1] - tilt.g[1]) * k;
  }

  /* ===================== Doigts et souris ===================== */

  function hsv(h, s, v) {
    const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
    return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
  }
  const randColor = () => hsv(Math.random(), 1, 1).map(c => c * 0.15);

  const pointers = new Map();
  let hintHidden = false;
  const hideHint = () => { if (!hintHidden) { hintHidden = true; hint.style.opacity = 0; } };
  const posOf = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height }; };

  canvas.addEventListener('pointerdown', e => {
    e.preventDefault(); canvas.setPointerCapture(e.pointerId); hideHint(); closePanel(); wakeButton();
    const p = posOf(e), color = randColor();
    pointers.set(e.pointerId, { x: p.x, y: p.y, color });
    splat(p.x, p.y, 0, 0, color.map(c => c * 3));
  });
  canvas.addEventListener('pointermove', e => {
    const s = pointers.get(e.pointerId); if (!s) return;
    e.preventDefault();
    const p = posOf(e), a = canvas.width / canvas.height;
    let dx = p.x - s.x, dy = p.y - s.y;
    if (a < 1) dx *= a; else dy /= a;
    s.x = p.x; s.y = p.y;
    if (dx || dy) {
      if (Math.random() < 0.02) s.color = randColor();
      splat(p.x, p.y, dx * SIM.force, dy * SIM.force, s.color);
    }
  });
  const endPointer = e => pointers.delete(e.pointerId);
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  ['gesturestart', 'gesturechange', 'contextmenu'].forEach(ev => document.addEventListener(ev, e => e.preventDefault()));
  document.addEventListener('touchmove', e => { if (e.target === canvas) e.preventDefault(); }, { passive: false });

  /* ===================== Menu ===================== */

  const menuBtn = $('#menuBtn'), panel = $('#panel'), note = $('#note');
  let idleTimer;
  function wakeButton() {
    menuBtn.classList.remove('idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (panel.hidden) menuBtn.classList.add('idle'); }, 3000);
  }
  function openPanel() { panel.hidden = false; menuBtn.setAttribute('aria-expanded', 'true'); wakeButton(); }
  function closePanel() { panel.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); wakeButton(); }
  menuBtn.addEventListener('click', () => (panel.hidden ? openPanel() : closePanel()));

  function setSwitch(key, value) { const el = panel.querySelector(`[data-key="${key}"]`); el.setAttribute('aria-checked', String(value)); }
  function showNote(text) { note.textContent = text; note.hidden = !text; }

  panel.querySelectorAll('.switch').forEach(btn => btn.addEventListener('click', async () => {
    const key = btn.dataset.key, next = btn.getAttribute('aria-checked') !== 'true';
    showNote('');
    if (key === 'tilt') {
      if (next) {
        const ok = await enableTilt();
        if (!ok) { showNote("L'inclinaison n'est pas disponible ou l'accès a été refusé."); return; }
      } else disableTilt();
      setSwitch('tilt', next);
      showNote(next ? 'Bouge ton téléphone dans toutes les directions pour regarder le ciel.' : '');
      return;
    }
    settings[key] = next; setSwitch(key, next); save();
  }));

  function syncQuality() { panel.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.q === settings.quality))); }
  panel.querySelectorAll('.seg button').forEach(btn => btn.addEventListener('click', () => {
    if (settings.quality === btn.dataset.q) return;
    settings.quality = btn.dataset.q; save(); syncQuality(); resize(true);
  }));
  $('#clear').addEventListener('click', () => { resize(true); closePanel(); });

  setSwitch('stars', settings.stars); setSwitch('glow', settings.glow); syncQuality();

  /* ===================== Démarrage ===================== */

  window.addEventListener('resize', () => resize());
  window.addEventListener('orientationchange', () => setTimeout(resize, 150));
  resize(true);
  for (let i = 0; i < 6; i++) {
    splat(Math.random(), Math.random(), (Math.random() - 0.5) * 1500, (Math.random() - 0.5) * 1500, randColor().map(v => v * 8));
  }
  setTimeout(hideHint, 6000);
  wakeButton();

  let last = performance.now(), clock = 0, drift = 0;
  function frame(now) {
    const real = Math.min((now - last) / 1000, 0.05);
    const dt = Math.min(real, 1 / 60) || 1 / 60;
    last = now; clock += real; drift += real * 0.012;
    updateTilt(real);
    view.yaw = drift;
    step(dt, tilt.g);
    if (settings.glow) computeBloom();
    render(clock);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
