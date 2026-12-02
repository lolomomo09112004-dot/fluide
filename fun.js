'use strict';
// Couche « chasse aux trucs cachés » : objets cachés dans le ciel, joint volant, étoile à vœu, compteur.
// Tous les dessins sont faits ici, en code (aucune image ni personnage existant).
(() => {
  const sky = window.FluideSky;
  const fx = document.getElementById('fx');
  if (!sky || !fx) return;
  const ctx = fx.getContext('2d');
  const $ = id => document.getElementById(id);
  const rand = (a, b) => a + Math.random() * (b - a);
  const RAD = Math.PI / 180;

  /* ===================== Petits outils de dessin ===================== */

  function rr(c, x, y, w, h, r) {  // rectangle arrondi
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function sparkle(c, x, y, r) {  // petite étoile à 4 branches
    c.beginPath();
    c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r);
    c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.fill();
  }

  // Pixel-art : une grille de lettres + une palette -> une petite image nette.
  function pixelSprite(rows, palette) {
    const w = Math.max(...rows.map(r => r.length)), h = rows.length, S = 8;
    const cv = document.createElement('canvas'); cv.width = w * S; cv.height = h * S;
    const c = cv.getContext('2d');
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (palette[ch]) { c.fillStyle = palette[ch]; c.fillRect(x * S, y * S, S, S); } }));
    return cv;
  }

  const ALIEN = pixelSprite([
    '...aaaaaa...', '..aaaaaaaa..', '.aaaaaaaaaa.', '.aaawwwwaaa.', '.aaawbbwaaa.',
    '.aaawbbwaaa.', '.aaaawwaaaa.', '.aaaaaaaaaa.', '..a.a..a.a..', '.a..a..a..a.'
  ], { a: '#62f27b', w: '#ffffff', b: '#101018' });
  const PAD = pixelSprite([
    '..kkkkkkkkkkk..', '.kgggggggggggk.', 'kgggwgggggrgggk', 'kggwwwgggbgrggk',
    'kgggwggggggbggk', 'kgggggggggggggk', '.kggk.......kgk', '..kk.......kk..'
  ], { k: '#1a1a24', g: '#8a94a8', w: '#ffffff', r: '#ff4d6d', b: '#4da3ff' });
  const TAPE = pixelSprite([
    'kkkkkkkkkkkkkk', 'koooooooooooook', 'kowwwwwwwwwwok', 'kowkkwwwwkkwok',
    'kowkkwwwwkkwok', 'kowwwwwwwwwwok', 'kooookkkkooook', 'kkkkkkkkkkkkkk'
  ], { k: '#151520', o: '#ff9f43', w: '#f4f1e6' });
  const BREAD = pixelSprite([
    '..bbbbbbbbbbbb..', '.bbcbbcbbcbbcbb.', 'bbbbbbbbbbbbbbbb', '.BBBBBBBBBBBBBB.', '..BBBBBBBBBBBB..'
  ], { b: '#e8b25d', c: '#fff0c2', B: '#b9782a' });

  /* ===================== Dessins vectoriels (unité = hauteur de l'objet) ===================== */

  function drawAstronaut(c, t) {
    c.save();
    c.translate(0, Math.sin(t * 1.3) * 0.02); c.rotate(Math.sin(t * 0.8) * 0.06);
    // dreadlocks qui dépassent du casque
    const cols = ['#e63946', '#f7c52b', '#2fb35f', '#1d1d1d'];
    c.lineCap = 'round'; c.lineWidth = 0.045;
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1, k = i % 4, sway = Math.sin(t * 2 + i) * 0.03;
      const x0 = side * (0.17 + 0.01 * k), y0 = -0.27 + 0.035 * k;
      c.strokeStyle = cols[(i + k) % 4];
      c.beginPath(); c.moveTo(x0, y0);
      c.quadraticCurveTo(x0 + side * (0.09 + sway), y0 + 0.12, x0 + side * (0.07 + sway * 1.5), y0 + 0.27 + 0.02 * k); c.stroke();
    }
    c.fillStyle = '#c3c7d4'; rr(c, -0.21, -0.12, 0.42, 0.36, 0.08); c.fill();                       // sac à dos
    c.fillStyle = '#e8e9ef'; rr(c, -0.14, 0.2, 0.11, 0.24, 0.05); c.fill(); rr(c, 0.03, 0.2, 0.11, 0.24, 0.05); c.fill();  // jambes
    c.fillStyle = '#6f7589'; rr(c, -0.155, 0.39, 0.14, 0.09, 0.04); c.fill(); rr(c, 0.015, 0.39, 0.14, 0.09, 0.04); c.fill(); // bottes
    c.fillStyle = '#f4f4f8'; rr(c, -0.17, -0.1, 0.34, 0.36, 0.1); c.fill();                          // corps
    ['#e63946', '#f7c52b', '#2fb35f'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(-0.07 + i * 0.07, 0.06, 0.024, 0, 7); c.fill(); });
    // bras gauche, qui pend
    c.save(); c.translate(-0.15, -0.04); c.rotate(0.25 + Math.sin(t * 1.3) * 0.05);
    c.fillStyle = '#f4f4f8'; rr(c, -0.045, 0, 0.09, 0.26, 0.045); c.fill();
    c.fillStyle = '#d9dce6'; c.beginPath(); c.arc(0, 0.27, 0.05, 0, 7); c.fill(); c.restore();
    // bras droit, qui fait coucou
    c.save(); c.translate(0.15, -0.04); c.rotate(-2.4 + Math.sin(t * 6) * 0.3);
    c.fillStyle = '#f4f4f8'; rr(c, -0.045, 0, 0.09, 0.27, 0.045); c.fill();
    c.fillStyle = '#d9dce6'; c.beginPath(); c.arc(0, 0.28, 0.055, 0, 7); c.fill(); c.restore();
    // casque + visière
    const hg = c.createRadialGradient(-0.07, -0.35, 0.02, 0, -0.28, 0.23);
    hg.addColorStop(0, '#ffffff'); hg.addColorStop(1, '#c9cfe0');
    c.fillStyle = hg; c.beginPath(); c.arc(0, -0.28, 0.2, 0, 7); c.fill();
    const vg = c.createLinearGradient(0, -0.38, 0, -0.16);
    vg.addColorStop(0, '#4f6fe0'); vg.addColorStop(1, '#141c47');
    c.fillStyle = vg; c.beginPath(); c.ellipse(0, -0.27, 0.145, 0.11, 0, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(-0.05, -0.31, 0.045, 0.022, -0.5, 0, 7); c.fill();
    // bonnet rasta posé sur le casque
    c.save(); c.beginPath(); c.ellipse(0, -0.4, 0.215, 0.16, 0, Math.PI, 2 * Math.PI); c.closePath(); c.clip();
    c.fillStyle = '#e63946'; c.fillRect(-0.3, -0.45, 0.6, 0.1);
    c.fillStyle = '#f7c52b'; c.fillRect(-0.3, -0.5, 0.6, 0.06);
    c.fillStyle = '#2fb35f'; c.fillRect(-0.3, -0.6, 0.6, 0.1);
    c.restore();
    c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 0.012;
    c.beginPath(); c.moveTo(-0.215, -0.4); c.lineTo(0.215, -0.4); c.stroke();
    c.restore();
  }

  function drawToy(c, t) {
    c.save();
    c.translate(0, Math.sin(t * 1.1) * 0.03); c.rotate(Math.sin(t * 0.7) * 0.35 + 0.3);
    const g = c.createLinearGradient(-0.1, 0, 0.1, 0);
    g.addColorStop(0, '#d9317f'); g.addColorStop(0.45, '#ff8cc3'); g.addColorStop(1, '#e03c8c');
    c.fillStyle = g; rr(c, -0.1, -0.5, 0.2, 0.74, 0.1); c.fill();
    c.fillStyle = '#b0226a'; rr(c, -0.15, 0.2, 0.3, 0.14, 0.06); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.03; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-0.045, -0.38); c.lineTo(-0.045, 0); c.stroke();
    c.restore();
    c.fillStyle = '#fff6b0';
    [[-0.3, -0.25, 0], [0.28, 0.05, 1.7], [-0.22, 0.3, 3.1]].forEach(([x, y, ph]) => {
      const r = 0.035 + 0.03 * Math.max(0, Math.sin(t * 3 + ph)); sparkle(c, x, y, r);
    });
  }

  // Joint : le bout qui brûle est à gauche, le filtre à droite (il vole vers la droite).
  function drawJoint(c, t) {
    c.save();
    const paper = c.createLinearGradient(0, -0.08, 0, 0.08);
    paper.addColorStop(0, '#fffdf4'); paper.addColorStop(1, '#d9d2bd');
    c.fillStyle = paper;
    c.beginPath(); c.moveTo(-0.42, -0.075); c.lineTo(0.4, -0.04); c.lineTo(0.4, 0.04); c.lineTo(-0.42, 0.075); c.closePath(); c.fill();
    c.fillStyle = '#c4a070'; rr(c, 0.36, -0.045, 0.14, 0.09, 0.02); c.fill();     // filtre
    c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 0.008;
    c.beginPath(); c.moveTo(-0.2, -0.07); c.lineTo(0.3, 0.03); c.moveTo(-0.05, -0.06); c.lineTo(0.2, 0.04); c.stroke();
    const f = 0.85 + 0.15 * Math.sin(t * 17);                                      // braise qui vacille
    const eg = c.createRadialGradient(-0.43, 0, 0, -0.43, 0, 0.17 * f);
    eg.addColorStop(0, 'rgba(255,240,170,1)'); eg.addColorStop(0.35, 'rgba(255,140,30,.95)'); eg.addColorStop(1, 'rgba(255,60,0,0)');
    c.fillStyle = eg; c.beginPath(); c.arc(-0.43, 0, 0.17 * f, 0, 7); c.fill();
    c.restore();
  }

  /* ===================== Objets cachés dans le ciel ===================== */

  const ITEMS = [
    { id: 'astro', yaw: 40, el: 12, size: 0.24, wander: 2, draw: drawAstronaut, text: 'Salut terrien ! Ici, pas de gravité, pas de stress.' },
    { id: 'toy', yaw: 165, el: 24, size: 0.17, wander: 3, draw: drawToy, text: 'Objet volant non identifié. Enfin… plus ou moins.' },
    { id: 'alien', yaw: -62, el: -14, size: 0.14, wander: 7, img: ALIEN, text: 'Je viens en paix. Et pour le wifi.' },
    { id: 'pad', yaw: 232, el: 34, size: 0.12, wander: 6, img: PAD, text: 'Manette sans fil, sans pile, sans lag. Le rêve.' },
    { id: 'tape', yaw: -135, el: 4, size: 0.13, wander: 6, img: TAPE, text: 'Rembobine-moi avec un crayon.' },
    { id: 'bread', yaw: 102, el: -30, size: 0.1, wander: 6, img: BREAD, text: 'Il manque juste le fromage.' }
  ];
  const JOINT_TEXT = 'Vol en cours. Destination : détente.';
  const STAR_TEXT = 'Ton vœu : plus jamais de lundi. Refusé.';
  const TOTAL = ITEMS.length + 2;  // + le joint et l'étoile filante

  ITEMS.forEach((it, i) => { it.ph = i * 1.7; it.vis = false; });

  /* ===================== Compteur, mémoire, messages ===================== */

  const STORE = 'fluide-found-v1';
  let found = new Set((() => { try { return JSON.parse(localStorage.getItem(STORE)) || []; } catch (e) { return []; } })());
  const saveFound = () => { try { localStorage.setItem(STORE, JSON.stringify([...found])); } catch (e) { /* ignore */ } };
  $('total').textContent = TOTAL;
  const counter = $('counter'), toast = $('toast');
  const refresh = () => { $('count').textContent = found.size; };
  refresh();

  let toastTimer;
  function say(text, ms = 3400) {
    toast.textContent = text; toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), ms);
  }

  const bursts = [];
  function discover(id, text, x, y) {
    const isNew = !found.has(id);
    if (isNew) {
      found.add(id); saveFound(); refresh();
      counter.classList.remove('pulse'); void counter.offsetWidth; counter.classList.add('pulse');
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * 6.283, v = rand(60, 220) * dpr();
        bursts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: rand(0.6, 1) });
      }
    }
    if (isNew && found.size === TOTAL) say('Tout trouvé ! Regard d\'astronome (ou de chat).', 5000);
    else say(text);
  }

  $('reset').addEventListener('click', () => {
    found = new Set(); saveFound(); refresh(); say('C\'est reparti : 8 trucs sont cachés dans le ciel.');
  });

  /* ===================== Projection ===================== */

  const dpr = () => fx.width / fx.clientWidth || 1;
  let view = new Float32Array(9), W = 1, H = 1, focal = 1.1, aspect = 1;

  function project(d) {  // direction du ciel -> position à l'écran
    const px = view[0] * d[0] + view[3] * d[1] + view[6] * d[2];
    const py = view[1] * d[0] + view[4] * d[1] + view[7] * d[2];
    const pz = view[2] * d[0] + view[5] * d[1] + view[8] * d[2];
    if (pz < 0.2) return null;
    return { x: (px / pz * focal / aspect * 0.5 + 0.5) * W, y: (0.5 - py / pz * focal * 0.5) * H, z: pz };
  }
  const dirOf = (yaw, el) => [Math.cos(el * RAD) * Math.sin(yaw * RAD), Math.sin(el * RAD), Math.cos(el * RAD) * Math.cos(yaw * RAD)];

  /* ===================== Joint volant, fumée et étoile à vœu (en coordonnées d'écran) ===================== */

  const smokeImg = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(240,240,245,1)'); g.addColorStop(0.5, 'rgba(225,225,232,.45)'); g.addColorStop(1, 'rgba(220,220,230,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64); return cv;
  })();

  const joint = { on: false, next: 9, t: 0, dur: 9, x0: 0, y0: 0, x1: 0, y1: 0, x: 0, y: 0, ang: 0, len: 100 };
  const wish = { on: false, next: 22, t: 0, dur: 3.6, x0: 0, y0: 0, x1: 0, y1: 0, x: 0, y: 0 };
  const smoke = [];

  function launchJoint() {
    joint.on = true; joint.t = 0; joint.len = Math.min(W, H) * 0.26;
    joint.x0 = -joint.len; joint.x1 = W + joint.len;
    joint.y0 = rand(0.2, 0.7) * H; joint.y1 = joint.y0 + rand(-0.15, 0.15) * H;
    joint.dur = Math.max(7, W / (140 * dpr()));
  }
  function launchWish() {
    wish.on = true; wish.t = 0;
    const fromLeft = Math.random() < 0.5;
    wish.x0 = fromLeft ? -0.05 * W : 1.05 * W; wish.x1 = fromLeft ? 1.05 * W : -0.05 * W;
    wish.y0 = rand(0.12, 0.45) * H; wish.y1 = wish.y0 + rand(0.2, 0.4) * H;
  }

  function updateJoint(dt, clock) {
    if (!joint.on) { if (clock >= joint.next) launchJoint(); return; }
    joint.t += dt;
    const k = joint.t / joint.dur;
    if (k >= 1) { joint.on = false; joint.next = clock + rand(30, 55); return; }
    const wob = Math.sin(joint.t * 1.6) * 0.03 * H;
    const px = joint.x, py = joint.y;
    joint.x = joint.x0 + (joint.x1 - joint.x0) * k;
    joint.y = joint.y0 + (joint.y1 - joint.y0) * k + wob;
    if (joint.t > 0.05) joint.ang = Math.atan2(joint.y - py, joint.x - px) * 0.6 + Math.sin(joint.t * 1.6) * 0.08;
    // fumée qui sort du bout qui brûle
    const tx = joint.x - Math.cos(joint.ang) * joint.len * 0.46, ty = joint.y - Math.sin(joint.ang) * joint.len * 0.46;
    const n = Math.round(dt * 45 + Math.random());
    for (let i = 0; i < n && smoke.length < 220; i++) {
      smoke.push({ x: tx + rand(-4, 4) * dpr(), y: ty + rand(-4, 4) * dpr(), vx: rand(-25, 5) * dpr(), vy: rand(-40, -10) * dpr(),
        age: 0, life: rand(2.6, 3.8), s0: rand(8, 14) * dpr(), s1: rand(55, 85) * dpr() });
    }
  }
  function updateWish(dt, clock) {
    if (!wish.on) { if (clock >= wish.next) launchWish(); return; }
    wish.t += dt;
    const k = wish.t / wish.dur;
    if (k >= 1) { wish.on = false; wish.next = clock + rand(45, 80); return; }
    wish.x = wish.x0 + (wish.x1 - wish.x0) * k; wish.y = wish.y0 + (wish.y1 - wish.y0) * k;
  }

  /* ===================== Dessin à chaque image ===================== */

  function drawBadge(x, y, r) {  // petite pastille « trouvé »
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#34c759'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = r * 0.22; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-r * 0.45, 0); ctx.lineTo(-r * 0.1, r * 0.35); ctx.lineTo(r * 0.5, -r * 0.35); ctx.stroke();
    ctx.restore();
  }

  function frame(dt, clock) {
    const cw = sky.canvas.width, ch = sky.canvas.height;
    if (fx.width !== cw || fx.height !== ch) { fx.width = cw; fx.height = ch; }
    W = cw; H = ch; aspect = W / H; focal = sky.focal(); view = sky.viewMatrix();
    ctx.clearRect(0, 0, W, H);
    const pxPerTan = focal * H / 2, D = dpr();

    // objets cachés
    for (const it of ITEMS) {
      const w = it.wander;
      const d = dirOf(it.yaw + Math.sin(clock * 0.17 + it.ph) * w, it.el + Math.sin(clock * 0.23 + it.ph * 2) * w * 0.5);
      const p = project(d);
      it.vis = false;
      if (!p) continue;
      const up = project(dirOf(it.yaw + Math.sin(clock * 0.17 + it.ph) * w, it.el + 2 + Math.sin(clock * 0.23 + it.ph * 2) * w * 0.5));
      const rot = up ? Math.atan2(up.x - p.x, -(up.y - p.y)) : 0;
      const size = it.size * pxPerTan / p.z;
      if (p.x < -size || p.x > W + size || p.y < -size || p.y > H + size) continue;
      it.vis = true; it.sx = p.x; it.sy = p.y; it.r = size * 0.5;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(rot);
      if (it.img) {
        const h = size, wd = h * it.img.width / it.img.height;
        ctx.imageSmoothingEnabled = false;
        ctx.translate(0, Math.sin(clock * 1.2 + it.ph) * size * 0.05);
        ctx.drawImage(it.img, -wd / 2, -h / 2, wd, h);
      } else { ctx.scale(size, size); it.draw(ctx, clock + it.ph); }
      ctx.restore();
      if (found.has(it.id)) drawBadge(p.x + size * 0.38, p.y - size * 0.4, Math.max(9 * D, size * 0.11));
    }

    // fumée
    updateJoint(dt, clock); updateWish(dt, clock);
    for (let i = smoke.length - 1; i >= 0; i--) {
      const s = smoke[i]; s.age += dt;
      if (s.age >= s.life) { smoke.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.995;
      const k = s.age / s.life, size = s.s0 + (s.s1 - s.s0) * Math.sqrt(k);
      ctx.globalAlpha = 0.3 * (1 - k) * Math.min(1, s.age * 4);
      ctx.drawImage(smokeImg, s.x - size / 2, s.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;

    // joint
    if (joint.on) {
      ctx.save(); ctx.translate(joint.x, joint.y); ctx.rotate(joint.ang);
      ctx.scale(joint.len, joint.len); drawJoint(ctx, clock);
      ctx.restore();
      if (found.has('joint')) drawBadge(joint.x, joint.y - joint.len * 0.25, 11 * D);
    }

    // étoile à vœu
    if (wish.on) {
      const k = wish.t / wish.dur, fade = Math.min(1, k * 8) * Math.min(1, (1 - k) * 6);
      const dx = wish.x1 - wish.x0, dy = wish.y1 - wish.y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, tail = 190 * D;
      const g = ctx.createLinearGradient(wish.x, wish.y, wish.x - ux * tail, wish.y - uy * tail);
      g.addColorStop(0, `rgba(255,248,210,${0.95 * fade})`); g.addColorStop(1, 'rgba(255,230,150,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 3.2 * D; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(wish.x, wish.y); ctx.lineTo(wish.x - ux * tail, wish.y - uy * tail); ctx.stroke();
      const hg = ctx.createRadialGradient(wish.x, wish.y, 0, wish.x, wish.y, 16 * D);
      hg.addColorStop(0, `rgba(255,255,235,${fade})`); hg.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(wish.x, wish.y, 16 * D, 0, 7); ctx.fill();
      if (found.has('wish')) drawBadge(wish.x + 18 * D, wish.y - 18 * D, 10 * D);
    }

    // étincelles quand on trouve quelque chose
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]; b.age += dt;
      if (b.age >= b.life) { bursts.splice(i, 1); continue; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 120 * D * dt;
      ctx.globalAlpha = 1 - b.age / b.life; ctx.fillStyle = '#ffe27a';
      sparkle(ctx, b.x, b.y, 7 * D * (1 - b.age / b.life * 0.5));
    }
    ctx.globalAlpha = 1;
  }
  sky.onFrame.push(frame);

  /* ===================== Toucher un objet ===================== */

  fx.addEventListener('pointerdown', e => {
    const r = fx.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H, D = dpr();
    const hits = [];
    const near = (cx, cy, rad) => Math.hypot(x - cx, y - cy) <= Math.max(rad, 38 * D) ? Math.hypot(x - cx, y - cy) : -1;
    if (joint.on) { const d = near(joint.x, joint.y, joint.len * 0.5); if (d >= 0) hits.push({ d, id: 'joint', text: JOINT_TEXT, x: joint.x, y: joint.y }); }
    if (wish.on) { const d = near(wish.x, wish.y, 50 * D); if (d >= 0) hits.push({ d, id: 'wish', text: STAR_TEXT, x: wish.x, y: wish.y }); }
    for (const it of ITEMS) if (it.vis) { const d = near(it.sx, it.sy, it.r * 0.9); if (d >= 0) hits.push({ d, id: it.id, text: it.text, x: it.sx, y: it.sy }); }
    if (!hits.length) return;
    hits.sort((a, b) => a.d - b.d);
    discover(hits[0].id, hits[0].text, hits[0].x, hits[0].y);
  });

  // Petit message de bienvenue la toute première fois.
  if (found.size === 0) setTimeout(() => { if (found.size === 0) say(`${TOTAL} trucs sont cachés dans le ciel. À toi de les trouver !`, 4500); }, 2500);

  // Pour tester vite (utilisé seulement par moi pendant les essais).
  window.FluideFun = { launchJoint, launchWish, items: ITEMS };
})();
