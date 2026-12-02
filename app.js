'use strict';
(() => {
  const $ = s => document.querySelector(s);
  const canvas = $('#c');
  const hint = $('#hint');

  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
  if (!gl) { $('#err').style.display = 'flex'; hint.style.display = 'none'; $('#menuBtn').style.display = 'none'; return; }

  // iOS peut couper le contexte WebGL en arrière-plan : on recharge proprement.
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => location.reload());

  /* ===================== Réglages ===================== */

  const QUALITY = {
    low:    { dpr: 1.5, stars: 8000 },
    medium: { dpr: 2,   stars: 16000 },
    high:   { dpr: 2,   stars: 30000 }
  };
  const STAR_FOCAL = 1.1;  // zoom du ciel : plus petit = champ de vision plus large (identique en portrait et en paysage)

  const STORE_KEY = 'fluide-settings-v2';
  const settings = Object.assign({ quality: 'medium' }, (() => {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; }
  })());
  if (!QUALITY[settings.quality]) settings.quality = 'medium';
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ } };
  const Q = () => QUALITY[settings.quality];

  /* ===================== Shaders ===================== */

  const VERT = `#version 300 es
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
  const FRAG = `#version 300 es
  precision mediump float;
  in vec3 vColor; out vec4 o;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    o = vec4(vColor * exp(-dot(c, c) * 3.0), 1.0);
  }`;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const U = {};
  ['uRot', 'uAspect', 'uTime', 'uDpr', 'uFocal'].forEach(n => { U[n] = gl.getUniformLocation(prog, n); });

  /* ===================== Étoiles ===================== */

  const STAR_MAX = QUALITY.high.stars;
  const vao = gl.createVertexArray();
  (function buildStars() {
    const data = new Float32Array(STAR_MAX * 7);
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;
    // Bande lumineuse façon Voie lactée : un grand cercle incliné, étoiles plus serrées et plus ternes.
    const nrm = [0.3, 0.9, 0.3], nl = Math.hypot(...nrm); nrm.forEach((_, i) => nrm[i] /= nl);
    const u = [nrm[1], -nrm[0], 0]; const ul = Math.hypot(...u); u.forEach((_, i) => u[i] /= ul);
    const v = [nrm[1] * u[2] - nrm[2] * u[1], nrm[2] * u[0] - nrm[0] * u[2], nrm[0] * u[1] - nrm[1] * u[0]];
    for (let i = 0; i < STAR_MAX; i++) {
      let d; const band = Math.random() < 0.4;
      if (band) {
        const a = Math.random() * Math.PI * 2, off = gauss() * 0.16;
        d = [0, 1, 2].map(k => Math.cos(a) * u[k] + Math.sin(a) * v[k] + off * nrm[k]);
      } else {
        const z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - z * z);
        d = [r * Math.cos(a), z, r * Math.sin(a)];
      }
      const l = Math.hypot(...d), big = Math.pow(Math.random(), 9), o = i * 7;
      data[o] = d[0] / l; data[o + 1] = d[1] / l; data[o + 2] = d[2] / l;
      data[o + 3] = 1.5 + big * 3.2;                                                      // taille
      data[o + 4] = (band ? 0.28 : 0.4) + Math.pow(Math.random(), 2) * 0.5 + big * 0.5;  // luminosité
      data[o + 5] = Math.random() * 6.2832;                                               // phase du scintillement
      data[o + 6] = Math.random();                                                        // température de couleur
    }
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
  })();

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, Q().dpr);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr)), h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  /* ===================== Caméra : le téléphone devient une fenêtre sur le ciel ===================== */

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

  const tilt = { on: false, ready: false, target: [0, 0, 0, 1], cur: [0, 0, 0, 1], mat: null };

  function onOrientation(e) {
    if (e.beta == null || e.gamma == null) return;
    tilt.target = quatFromEuler(e.alpha || 0, e.beta, e.gamma);
    if (!tilt.ready) { tilt.cur = tilt.target.slice(); tilt.ready = true; hideHint(); }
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
    tilt.on = false; tilt.ready = false; tilt.mat = null;
    window.removeEventListener('deviceorientation', onOrientation);
  }

  function updateTilt(dt) {
    if (!(tilt.on && tilt.ready)) return;
    // Lissage de l'orientation : fluide, sans retard visible.
    let t = tilt.target;
    if (t[0] * tilt.cur[0] + t[1] * tilt.cur[1] + t[2] * tilt.cur[2] + t[3] * tilt.cur[3] < 0) t = t.map(v => -v);
    const k = 1 - Math.exp(-dt * 18);
    const q = tilt.cur.map((v, i) => v + (t[i] - v) * k), n = Math.hypot(...q);
    tilt.cur = q.map(v => v / n);

    const angle = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * Math.PI / 180;
    const c = Math.cos(angle), s = Math.sin(angle);
    const rotScreen = [c, -s, 0, s, c, 0, 0, 0, 1];  // le haut de l'écran suit le sens du téléphone, en portrait comme en paysage
    tilt.mat = transM(mulM(mulM(FLIP_Z, rotScreen), mulM(transM(matFromQuat(tilt.cur)), SWAP_YZ)));  // prêt pour WebGL
  }

  let drift = 0, driftLocked = false;
  const look = { yaw: 0, pitch: 0 };  // visée au doigt quand il n'y a pas de gyroscope
  function viewMatrix() {
    if (tilt.mat) return new Float32Array(tilt.mat);  // mode caméra : suit le téléphone à 360°
    const yaw = drift + look.yaw, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(look.pitch), sp = Math.sin(look.pitch);
    return new Float32Array([cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy]);  // sinon : rotation lente + glisser du doigt
  }

  /* ===================== Dessin ===================== */

  function render(time) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(prog);
    gl.uniformMatrix3fv(U.uRot, false, viewMatrix());
    gl.uniform1f(U.uAspect, canvas.width / canvas.height);
    gl.uniform1f(U.uTime, time);
    gl.uniform1f(U.uDpr, canvas.width / canvas.clientWidth);
    gl.uniform1f(U.uFocal, STAR_FOCAL * Math.max(canvas.width, canvas.height) / canvas.height);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.POINTS, 0, Q().stars);
  }

  /* ===================== Interface ===================== */

  let hintHidden = false;
  function hideHint() { if (!hintHidden) { hintHidden = true; hint.style.opacity = 0; } }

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
  document.addEventListener('pointerdown', e => {
    if (!panel.contains(e.target) && !menuBtn.contains(e.target)) closePanel();
    wakeButton();
  });

  const showNote = text => { note.textContent = text; note.hidden = !text; };

  const tiltSwitch = panel.querySelector('[data-key="tilt"]');
  async function setTilt(next) {
    showNote('');
    if (next) {
      if (!(await enableTilt())) { showNote("L'inclinaison n'est pas disponible ou l'accès a été refusé."); return false; }
      showNote('Bouge ton téléphone dans toutes les directions pour regarder le ciel.');
    } else disableTilt();
    tiltSwitch.setAttribute('aria-checked', String(next));
    return true;
  }
  tiltSwitch.addEventListener('click', () => setTilt(tiltSwitch.getAttribute('aria-checked') !== 'true'));

  function syncQuality() { panel.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.q === settings.quality))); }
  panel.querySelectorAll('.seg button').forEach(btn => btn.addEventListener('click', () => {
    if (settings.quality === btn.dataset.q) return;
    settings.quality = btn.dataset.q; save(); syncQuality(); resize();
  }));
  syncQuality();

  ['gesturestart', 'gesturechange', 'contextmenu'].forEach(ev => document.addEventListener(ev, e => e.preventDefault()));
  document.addEventListener('touchmove', e => { if (e.target === canvas || e.target.id === 'fx') e.preventDefault(); }, { passive: false });

  // Sans gyroscope (ordinateur), on regarde autour en glissant le doigt ou la souris.
  let drag = null;
  document.addEventListener('pointerdown', e => { if (e.target === canvas || e.target.id === 'fx') drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  document.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId || tilt.mat) return;
    look.yaw += (e.clientX - drag.x) * 0.004; look.pitch = clamp(look.pitch + (e.clientY - drag.y) * 0.004, -1.4, 1.4);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  ['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, () => { drag = null; }));

  // Ce dont le mini-jeu a besoin.
  window.FluideSky = {
    canvas, viewMatrix, panel, closePanel, setTilt,
    focal: () => STAR_FOCAL * Math.max(canvas.width, canvas.height) / canvas.height,
    tiltOn: () => tilt.on, tiltReady: () => tilt.ready && !!tilt.mat,
    lockDrift: v => { driftLocked = v; },
    onFrame: []
  };

  /* ===================== Démarrage ===================== */

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 150));
  if (screen.orientation) screen.orientation.addEventListener('change', () => setTimeout(resize, 150));
  resize();
  setTimeout(hideHint, 7000);
  wakeButton();

  let last = performance.now(), clock = 0;
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now; clock += dt; if (!driftLocked) drift += dt * 0.012;
    updateTilt(dt);
    render(clock);
    window.FluideSky.onFrame.forEach(fn => fn(dt, clock));
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
