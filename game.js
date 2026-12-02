'use strict';
// Mini-jeu « Défense du ciel » : un viseur au centre, un bouton de tir, des têtes de bœuf qui approchent.
// Tous les dessins et les sons sont fabriqués ici, en code.
(() => {
  const sky = window.FluideSky;
  const fx = document.getElementById('fx');
  if (!sky || !fx) return;
  const ctx = fx.getContext('2d');
  const $ = id => document.getElementById(id);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const RAD = Math.PI / 180, TAU = Math.PI * 2;

  const store = (() => { try { return JSON.parse(localStorage.getItem('fluide-game-v1')) || {}; } catch (e) { return {}; } })();
  if (store.sound === undefined) store.sound = true;
  store.best = store.best || 0;
  const persist = () => { try { localStorage.setItem('fluide-game-v1', JSON.stringify(store)); } catch (e) { /* ignore */ } };

  const el = { hud: $('hud'), score: $('score'), lives: $('lives'), fire: $('fire'), over: $('over'), toast: $('toast'),
    overScore: $('overScore'), overBest: $('overBest'), again: $('again') };
  const swGame = sky.panel.querySelector('[data-key="game"]'), swSound = sky.panel.querySelector('[data-key="sound"]');
  swSound.setAttribute('aria-checked', String(store.sound));

  /* ===================== Réglages du jeu ===================== */

  const ARENA = { yaw: 38, elMin: -8, elMax: 22 };   // zone du ciel (en degrés) autour de la direction où tu regardes au départ
  const MAX_LIVES = 3, FIRE_DELAY = 0.3, SHOT_TIME = 0.2;

  /* ===================== Sons (synthétisés) ===================== */

  let ac = null;
  function audio() {
    if (!store.sound) return null;
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function sfxFire() {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(1100, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.14);
    g.gain.setValueAtTime(0.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.18);
  }
  function sfxBoom(power = 1) {
    const a = audio(); if (!a) return;
    const len = Math.floor(a.sampleRate * 0.4), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    src.buffer = buf; f.type = 'lowpass'; f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(120, t + 0.35);
    g.gain.value = 0.32 * power; src.connect(f).connect(g).connect(a.destination); src.start(t);
  }
  function sfxPouf() {  // la feuille fait « pouf » en rigolant
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + 0.03;
    o.type = 'square'; [0, 1, 2, 3].forEach(i => o.frequency.setValueAtTime(i % 2 ? 330 : 260, t + i * 0.07));
    g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.32);
  }
  function sfxMoo() {  // le bœuf proteste
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), lfo = a.createOscillator(), lg = a.createGain(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + 0.05;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(150, t); o.frequency.linearRampToValueAtTime(92, t + 0.5);
    lfo.frequency.value = 7; lg.gain.value = 6; lfo.connect(lg).connect(o.frequency);
    f.type = 'lowpass'; f.frequency.value = 700;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(f).connect(g).connect(a.destination); o.start(t); lfo.start(t); o.stop(t + 0.6); lfo.stop(t + 0.6);
  }

  /* ===================== Dessins ===================== */

  // Tête de bœuf, de face. Unité = hauteur de la tête (environ 1).
  function drawOx(c, t, mad) {
    c.save();
    c.translate(mad > 0.7 ? Math.sin(t * 40) * 0.012 : 0, 0);
    [-1, 1].forEach(s => {                                            // oreilles
      c.save(); c.scale(s, 1); c.translate(0.27, -0.14); c.rotate(-0.5 + Math.sin(t * 3 + s) * 0.08);
      c.fillStyle = '#5a3216'; c.beginPath(); c.ellipse(0, 0, 0.13, 0.065, 0, 0, TAU); c.fill();
      c.fillStyle = '#e9a1a1'; c.beginPath(); c.ellipse(0.01, 0, 0.085, 0.035, 0, 0, TAU); c.fill(); c.restore();
    });
    [-1, 1].forEach(s => {                                            // cornes
      c.save(); c.scale(s, 1);
      const g = c.createLinearGradient(0.2, -0.2, 0.5, -0.57); g.addColorStop(0, '#bfa97a'); g.addColorStop(0.6, '#f6ecd0'); g.addColorStop(1, '#fffaf0');
      c.fillStyle = g; c.beginPath(); c.moveTo(0.14, -0.2);
      c.bezierCurveTo(0.34, -0.16, 0.53, -0.2, 0.5, -0.42); c.bezierCurveTo(0.49, -0.5, 0.46, -0.54, 0.44, -0.57);
      c.bezierCurveTo(0.43, -0.4, 0.34, -0.3, 0.14, -0.29); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(60,40,10,.35)'; c.lineWidth = 0.012; c.stroke(); c.restore();
    });
    const hg = c.createRadialGradient(-0.06, -0.22, 0.02, 0, -0.1, 0.34);   // tête
    hg.addColorStop(0, '#b87543'); hg.addColorStop(1, '#58310f');
    c.fillStyle = hg; c.beginPath(); c.moveTo(0, -0.4);
    c.bezierCurveTo(0.2, -0.4, 0.28, -0.25, 0.25, -0.05); c.bezierCurveTo(0.23, 0.1, 0.2, 0.2, 0.15, 0.26);
    c.lineTo(-0.15, 0.26); c.bezierCurveTo(-0.2, 0.2, -0.23, 0.1, -0.25, -0.05); c.bezierCurveTo(-0.28, -0.25, -0.2, -0.4, 0, -0.4); c.closePath(); c.fill();
    c.fillStyle = '#3a1f0b'; c.beginPath(); c.moveTo(-0.1, -0.37); c.quadraticCurveTo(0, -0.5, 0.1, -0.37); c.quadraticCurveTo(0, -0.41, -0.1, -0.37); c.fill();  // toupet
    c.fillStyle = '#e8b6a0'; c.beginPath(); c.ellipse(0, 0.19, 0.175, 0.13, 0, 0, TAU); c.fill();                                                  // museau
    c.fillStyle = '#4a2a22'; [-1, 1].forEach(s => { c.beginPath(); c.ellipse(s * 0.07, 0.17, 0.028, 0.04, s * 0.3, 0, TAU); c.fill(); });         // narines
    c.strokeStyle = '#f2c230'; c.lineWidth = 0.024; c.beginPath(); c.arc(0, 0.26, 0.058, 0, TAU); c.stroke();                                       // anneau de nez
    [-1, 1].forEach(s => {                                                                                                                          // yeux
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(s * 0.11, -0.12, 0.056, 0.046, 0, 0, TAU); c.fill();
      c.fillStyle = mad > 0.7 ? '#e11d2e' : '#2b1a10'; c.beginPath(); c.arc(s * 0.1, -0.115, 0.026 + mad * 0.008, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 0.1 - 0.008, -0.126, 0.007, 0, TAU); c.fill();
    });
    c.strokeStyle = '#2a1507'; c.lineWidth = 0.034; c.lineCap = 'round';                                                                            // sourcils fâchés
    [-1, 1].forEach(s => { c.beginPath(); c.moveTo(s * 0.19, -0.205 - mad * 0.01); c.lineTo(s * 0.05, -0.15); c.stroke(); });
    if (mad > 0.55) {                                                                                                                               // fumée des narines
      c.fillStyle = 'rgba(255,255,255,.5)';
      [-1, 1].forEach((s, i) => { const k = (t * 1.6 + i * 0.5) % 1; c.beginPath(); c.arc(s * (0.09 + k * 0.05), 0.22 + k * 0.2, 0.02 + k * 0.035, 0, TAU); c.globalAlpha = 0.5 * (1 - k); c.fill(); c.globalAlpha = 1; });
    }
    c.restore();
  }

  function drawCrosshair(c, cx, cy, r, t, lock, recoil, hit) {
    const D = r / 60, k = 1 + recoil * 0.18, arcCol = lock ? '#ff6a5e' : 'rgba(255,255,255,.92)';
    c.save(); c.translate(cx, cy);
    c.shadowColor = lock ? 'rgba(255,60,50,.95)' : 'rgba(120,200,255,.75)'; c.shadowBlur = (lock ? 14 : 9) * D;
    c.lineCap = 'butt';
    // 4 gros arcs avec des ouvertures sur les axes
    c.strokeStyle = arcCol; c.lineWidth = 5 * D; const gap = 0.3;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(0, 0, r * 0.78 * k, i * Math.PI / 2 + gap, (i + 1) * Math.PI / 2 - gap); c.stroke(); }
    // 4 pointes rouges effilées qui traversent les ouvertures
    c.fillStyle = lock ? '#ffffff' : '#ff3b30'; c.shadowColor = '#ff3b30';
    const a = r * 0.3 * k, b = r * 1.3 * k, w = 3.6 * D;
    for (let i = 0; i < 4; i++) {
      c.save(); c.rotate(i * Math.PI / 2); c.beginPath(); c.moveTo(0, -a);
      c.quadraticCurveTo(w, -(a + b) / 2, 0, -b); c.quadraticCurveTo(-w, -(a + b) / 2, 0, -a); c.fill(); c.restore();
    }
    // anneau intérieur fin rouge + point central
    c.strokeStyle = '#ff3b30'; c.lineWidth = 2 * D; c.beginPath(); c.arc(0, 0, r * 0.42 * k, 0, TAU); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 2.4 * D, 0, TAU); c.fill();
    if (lock) {  // crochets de verrouillage
      c.strokeStyle = '#ff6a5e'; c.lineWidth = 2.6 * D; const q = r * 1.5, l = r * 0.3;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => {
        c.beginPath(); c.moveTo(sx * q, sy * (q - l)); c.lineTo(sx * q, sy * q); c.lineTo(sx * (q - l), sy * q); c.stroke();
      });
    }
    if (hit > 0) {  // marqueur de touche
      c.globalAlpha = hit; c.strokeStyle = '#ffdd55'; c.lineWidth = 3.4 * D; c.shadowColor = '#ffa600'; c.lineCap = 'round';
      const h1 = r * (0.2 + (1 - hit) * 0.25), h2 = r * (0.45 + (1 - hit) * 0.25);
      for (let i = 0; i < 4; i++) { c.save(); c.rotate(Math.PI / 4 + i * Math.PI / 2); c.beginPath(); c.moveTo(0, -h1); c.lineTo(0, -h2); c.stroke(); c.restore(); }
    }
    c.restore();
  }

  // Feuille de cannabis rigolote (dessin original), de face. Unité = environ 1 de hauteur.
  function leaflet(c, len, w) {
    c.beginPath(); c.moveTo(0, 0);
    const n = 7;
    for (let i = 1; i <= n; i++) { const t = i / n, x = w * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9) * (i % 2 ? 1 : 0.78); c.lineTo(x, -len * t); }
    for (let i = n; i >= 1; i--) { const t = i / n, x = w * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9) * (i % 2 ? 1 : 0.78); c.lineTo(-x, -len * t); }
    c.closePath();
  }
  function drawLeaf(c, t, mad) {
    c.save(); c.translate(0, 0.12);
    const wob = Math.sin(t * 2.2) * 0.04;
    c.strokeStyle = '#2f7a35'; c.lineWidth = 0.05; c.lineCap = 'round';                       // tige
    c.beginPath(); c.moveTo(0, 0.05); c.quadraticCurveTo(0.04, 0.22, 0.01, 0.36); c.stroke();
    [[-95, .27, .07], [95, .27, .07], [-62, .42, .085], [62, .42, .085], [-30, .55, .095], [30, .55, .095], [0, .62, .1]].forEach(([deg, len, w], i) => {
      c.save(); c.rotate(deg * RAD + wob * (i % 2 ? 1 : -1));
      const g = c.createLinearGradient(0, 0, 0, -len); g.addColorStop(0, '#1f6b2c'); g.addColorStop(1, mad > 0.7 ? '#9ad34a' : '#6fd35a');
      c.fillStyle = g; leaflet(c, len, w); c.fill();
      c.strokeStyle = '#0f3d18'; c.lineWidth = 0.011; c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 0.008; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -len * 0.88); c.stroke(); c.restore();
    });
    c.fillStyle = '#3f9e3d'; c.beginPath(); c.arc(0, 0, 0.13, 0, TAU); c.fill();              // centre de la face
    [-1, 1].forEach(s => {                                                                      // yeux mi-clos
      c.fillStyle = '#fffbe0'; c.beginPath(); c.ellipse(s * 0.075, -0.01, 0.052, 0.05, 0, 0, TAU); c.fill();
      c.fillStyle = mad > 0.7 ? '#e11d2e' : '#c8321f'; c.beginPath(); c.arc(s * 0.07, 0.003, 0.024, 0, TAU); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.arc(s * 0.07, 0.003, 0.011, 0, TAU); c.fill();
      c.fillStyle = '#3f9e3d'; c.beginPath(); c.rect(s * 0.075 - 0.056, -0.065, 0.112, mad > 0.7 ? 0.03 : 0.052); c.fill();  // paupière
      c.strokeStyle = '#143d18'; c.lineWidth = 0.011; c.beginPath(); c.moveTo(s * 0.075 - 0.054, mad > 0.7 ? -0.035 : -0.013); c.lineTo(s * 0.075 + 0.054, mad > 0.7 ? -0.035 : -0.013); c.stroke();
    });
    c.fillStyle = '#2a0c10'; c.beginPath();                                                     // bouche
    if (mad > 0.7) { c.ellipse(0, 0.085, 0.06, 0.04 + Math.abs(Math.sin(t * 14)) * 0.015, 0, 0, TAU); }
    else { c.moveTo(-0.07, 0.065); c.quadraticCurveTo(0, 0.14, 0.07, 0.065); c.quadraticCurveTo(0, 0.08, -0.07, 0.065); }
    c.fill();
    if (mad <= 0.7) { c.fillStyle = '#ff6f7d'; c.beginPath(); c.ellipse(0.02, 0.1, 0.022, 0.03, 0.2, 0, TAU); c.fill(); }   // langue
    c.fillStyle = 'rgba(255,255,255,.55)';                                                      // petit nuage de fumée
    for (let i = 0; i < 3; i++) { const k = (t * 0.7 + i / 3) % 1; c.globalAlpha = 0.55 * (1 - k); c.beginPath(); c.arc(0.1 + Math.sin(k * 6 + i) * 0.05, -0.55 - k * 0.3, 0.03 + k * 0.05, 0, TAU); c.fill(); }
    c.globalAlpha = 1; c.restore();
  }

  /* ===================== Projection ===================== */

  let view = new Float32Array(9), W = 1, H = 1, focal = 1.1, aspect = 1;
  const dpr = () => fx.width / fx.clientWidth || 1;
  function project(d) {
    const px = view[0] * d[0] + view[3] * d[1] + view[6] * d[2];
    const py = view[1] * d[0] + view[4] * d[1] + view[7] * d[2];
    const pz = view[2] * d[0] + view[5] * d[1] + view[8] * d[2];
    if (pz < 0.2) return null;
    return { x: (px / pz * focal / aspect * 0.5 + 0.5) * W, y: (0.5 - py / pz * focal * 0.5) * H, z: pz };
  }
  const dirOf = (yaw, el) => [Math.cos(el * RAD) * Math.sin(yaw * RAD), Math.sin(el * RAD), Math.cos(el * RAD) * Math.cos(yaw * RAD)];

  /* ===================== État du jeu ===================== */

  const G = { mode: 'off', score: 0, lives: MAX_LIVES, kills: 0, yaw0: 0, el0: 0, needCenter: false, waited: 0, readyT: 0,
    ox: [], shots: [], parts: [], rings: [], texts: [], flashes: [], recoil: 0, hit: 0, red: 0, shake: 0, cd: 0, holding: false, lock: false, spawnT: 0 };

  let toastTimer;
  function say(text, ms = 2600) {
    el.toast.textContent = text; el.toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.toast.classList.remove('show'), ms);
  }
  function renderLives() {
    el.lives.innerHTML = '';
    for (let i = 0; i < MAX_LIVES; i++) { const s = document.createElement('span'); s.textContent = '♥'; if (i >= G.lives) s.className = 'lost'; el.lives.appendChild(s); }
  }
  function renderScore(bump) {
    el.score.textContent = G.score;
    if (bump) { const p = el.score.parentElement; p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); }
  }

  async function start() {
    if (!sky.tiltOn()) {
      const ok = await sky.setTilt(true);
      if (!ok) say('Pas de gyroscope : glisse ton doigt pour viser.', 3800);
    }
    sky.lockDrift(true); sky.closePanel();
    Object.assign(G, { mode: 'ready', score: 0, lives: MAX_LIVES, kills: 0, ox: [], shots: [], parts: [], rings: [], texts: [], flashes: [],
      recoil: 0, hit: 0, red: 0, shake: 0, cd: 0, holding: false, needCenter: true, waited: 0, readyT: 0, spawnT: 0 });
    el.over.hidden = true; el.hud.hidden = false; el.fire.classList.add('on'); renderLives(); renderScore(false);
    swGame.setAttribute('aria-checked', 'true');
  }
  function stop() {
    G.mode = 'off'; G.ox = []; G.holding = false;
    el.hud.hidden = true; el.over.hidden = true; el.fire.classList.remove('on', 'down');
    sky.lockDrift(false); swGame.setAttribute('aria-checked', 'false');
    sky.canvas.style.transform = fx.style.transform = '';
  }
  function gameOver() {
    G.mode = 'over'; G.holding = false; el.fire.classList.remove('on', 'down');
    if (G.score > store.best) { store.best = G.score; persist(); }
    el.overScore.textContent = G.score; el.overBest.textContent = store.best; el.over.hidden = false;
  }

  /* ===================== Écran d'accueil PodStrike ===================== */

  const home = $('home'), art = $('homeArt'), hc = art.getContext('2d'), playBtn = $('play');
  let homeOn = true;
  function drawHome(t) {
    const dp = Math.min(window.devicePixelRatio || 1, 2), w = art.clientWidth, h = art.clientHeight;
    if (art.width !== Math.round(w * dp) || art.height !== Math.round(h * dp)) { art.width = Math.round(w * dp); art.height = Math.round(h * dp); }
    const c = hc; c.setTransform(dp, 0, 0, dp, 0, 0); c.clearRect(0, 0, w, h);
    const u = Math.min(h * 0.72, w * 0.62), cx = w / 2, cy = h * 0.47;
    // soleil couchant
    const sg = c.createLinearGradient(0, cy - 0.3 * u, 0, cy + 0.3 * u); sg.addColorStop(0, '#ffe45c'); sg.addColorStop(0.55, '#ff9a3c'); sg.addColorStop(1, '#ff4f7a');
    c.fillStyle = sg; c.beginPath(); c.arc(cx, cy + 0.02 * u, 0.3 * u, 0, TAU); c.fill();
    // palmiers en silhouette
    [-1, 1].forEach(sd => {
      c.save(); c.translate(cx + sd * 0.45 * u, cy + 0.33 * u); c.scale(sd, 1);
      c.strokeStyle = '#0c0818'; c.lineCap = 'round'; c.lineWidth = 0.022 * u;
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-0.03 * u, -0.2 * u, -0.07 * u, -0.38 * u); c.stroke();
      c.translate(-0.07 * u, -0.38 * u); c.fillStyle = '#0c0818';
      for (let i = 0; i < 7; i++) {
        c.save(); c.rotate((-110 + i * 36) * RAD + Math.sin(t * 1.3 + i + sd) * 0.04);
        c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(0.045 * u, -0.07 * u, 0.015 * u, -0.15 * u); c.quadraticCurveTo(-0.02 * u, -0.07 * u, 0, 0); c.fill(); c.restore();
      }
      c.restore();
    });
    // piscine : bord sable + eau
    c.fillStyle = '#e9d29a'; c.beginPath(); c.ellipse(cx, cy + 0.34 * u, 0.46 * u, 0.1 * u, 0, 0, TAU); c.fill();
    const wg = c.createLinearGradient(0, cy + 0.27 * u, 0, cy + 0.42 * u); wg.addColorStop(0, '#2fb7e8'); wg.addColorStop(1, '#1c6fb8');
    c.fillStyle = wg; c.beginPath(); c.ellipse(cx, cy + 0.345 * u, 0.4 * u, 0.072 * u, 0, 0, TAU); c.fill();
    // deux copains au bord de l'eau : la feuille et le bœuf (dessins originaux)
    const mate = (x, draw, size, ph) => {
      c.save(); c.translate(x, cy + 0.2 * u + Math.sin(t * 1.6 + ph) * 0.006 * u); c.scale(size, size); c.rotate(Math.sin(t * 1.1 + ph) * 0.05);
      draw(c, t + ph, 0); c.restore();
      c.fillStyle = 'rgba(255,255,255,.5)';                                           // petits nuages
      for (let i = 0; i < 4; i++) { const k = (t * 0.45 + i / 4 + ph) % 1; c.globalAlpha = 0.5 * (1 - k); c.beginPath();
        c.arc(x + Math.sin(k * 7 + i) * 0.04 * u, cy + 0.05 * u - k * 0.2 * u, (0.015 + k * 0.035) * u, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
    };
    mate(cx - 0.15 * u, drawLeaf, 0.3 * u, 0); mate(cx + 0.15 * u, drawOx, 0.24 * u, 1.7);
    // titre qui coule
    let fs = 0.21 * u; const title = 'PodStrike';
    c.font = `900 ${fs}px "Arial Black", Impact, system-ui, sans-serif`;
    const tw = c.measureText(title).width; if (tw > w * 0.92) { fs *= w * 0.92 / tw; c.font = `900 ${fs}px "Arial Black", Impact, system-ui, sans-serif`; }
    const tw2 = c.measureText(title).width, x0 = cx - tw2 / 2, ty = cy - 0.3 * u, g = c.createLinearGradient(x0, 0, x0 + tw2, 0);
    ['#ff6fa8', '#ffb347', '#fff06a', '#8ee05a', '#35d0b0', '#4aa3ff'].forEach((col, i, a) => g.addColorStop(i / (a.length - 1), col));
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; c.lineWidth = fs * 0.16; c.strokeStyle = '#1a0d24'; c.strokeText(title, x0, ty);
    c.fillStyle = g; c.fillText(title, x0, ty);
    let px = x0;
    for (let i = 0; i < title.length; i++) {   // gouttes
      const cw = c.measureText(title[i]).width, dx = px + cw * 0.5, len = fs * (0.12 + 0.16 * ((i * 37) % 5) / 4) * (1 + 0.1 * Math.sin(t * 2 + i));
      if (i % 2 === 0 || i === 3) { c.fillStyle = g; c.beginPath(); c.roundRect(dx - fs * 0.035, ty - fs * 0.02, fs * 0.07, len, fs * 0.035); c.fill();
        c.beginPath(); c.arc(dx, ty + len, fs * 0.045, 0, TAU); c.fill(); }
      px += cw;
    }
  }
  function homeLoop(ms) { if (!homeOn) return; drawHome(ms / 1000); requestAnimationFrame(homeLoop); }
  function showHome() {
    homeOn = true; document.body.classList.add('home'); home.classList.remove('off'); $('homeBest').textContent = store.best ? `Meilleur score : ${store.best}` : '';
    requestAnimationFrame(homeLoop);
  }
  function hideHome() { homeOn = false; document.body.classList.remove('home'); home.classList.add('off'); }
  playBtn.addEventListener('click', () => { hideHome(); start(); });
  showHome();

  swGame.addEventListener('click', () => { if (G.mode === 'off') { hideHome(); start(); } else { stop(); showHome(); } });
  el.again.addEventListener('click', () => start());
  $('menuHome') && $('menuHome').addEventListener('click', () => { stop(); showHome(); });
  swSound.addEventListener('click', () => {
    store.sound = swSound.getAttribute('aria-checked') !== 'true'; swSound.setAttribute('aria-checked', String(store.sound)); persist();
    if (store.sound) audio();
  });

  /* ===================== Bœufs ===================== */

  function spawnOx() {
    for (let tries = 0; tries < 30; tries++) {
      const yo = rand(-ARENA.yaw + 6, ARENA.yaw - 6), eo = rand(ARENA.elMin + 4, ARENA.elMax - 4);
      if (G.ox.every(o => Math.hypot(o.yo - yo, (o.eo - eo) * 1.6) > 17)) {
        G.ox.push({ type: 'leaf', yo, eo, ph: rand(0, 6.3), sp: rand(0.25, 0.5), age: 0, grow: 0, dur: Math.max(3.4, 7 - G.kills * 0.09), pop: 0, dead: false, sx: 0, sy: 0, size: 1, vis: false });
        return;
      }
    }
  }
  const oxPos = (o, t) => ({ yaw: G.yaw0 + o.yo + Math.sin(t * o.sp + o.ph) * 5, el: G.el0 + o.eo + Math.sin(t * o.sp * 1.3 + o.ph * 2) * 2.5 });

  /* ===================== Tir ===================== */

  function origin() {
    const b = el.fire.getBoundingClientRect(), r = fx.getBoundingClientRect();
    return { x: (b.left + b.width / 2 - r.left) / r.width * W, y: (b.top + b.height * 0.35 - r.top) / r.height * H };
  }

  function burst(x, y, n, colors, speed) {
    const D = dpr();
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), v = rand(0.3, 1) * speed * D;
      G.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: rand(0.4, 0.9), s: rand(3, 8) * D, c: colors[i % colors.length] });
    }
  }

  function fire() {
    if (G.mode !== 'play' || G.cd > 0) return;
    G.cd = FIRE_DELAY; G.recoil = 1;
    el.fire.classList.remove('kick'); void el.fire.offsetWidth; el.fire.classList.add('kick');
    sfxFire();
    const o = origin(), D = dpr();
    // cible : le bœuf le plus proche du centre, s'il est sous le viseur
    let best = null, bd = 1e9;
    for (const ox of G.ox) {
      if (!ox.vis || ox.dead) continue;
      const d = Math.hypot(ox.sx - W / 2, ox.sy - H / 2);
      if (d < Math.max(ox.size * 0.4, 30 * D) && d < bd) { best = ox; bd = d; }
    }
    G.shots.push({ x0: o.x, y0: o.y, x1: best ? best.sx : W / 2, y1: best ? best.sy : H / 2, t: 0, target: best });
    G.flashes.push({ x: o.x, y: o.y, t: 0 });
    G.shake = Math.max(G.shake, 0.25);
  }

  function impact(shot) {
    const D = dpr(), ox = shot.target;
    if (ox && !ox.dead) {
      ox.dead = true;
      const bonus = Math.round((1 - ox.grow) * 50);
      G.kills++; G.score += 100 + bonus; renderScore(true);
      G.rings.push({ x: ox.sx, y: ox.sy, r1: ox.size * 0.9, t: 0, dur: 0.5, c: '255,200,90' });
      G.rings.push({ x: ox.sx, y: ox.sy, r1: ox.size * 0.55, t: 0, dur: 0.35, c: '255,255,255' });
      burst(ox.sx, ox.sy, 34, ox.type === 'leaf' ? ['#7be05a', '#c8ff9a', '#2f9e3d', '#e8ffd0', '#ffe27a'] : ['#ffd166', '#ff8a3d', '#fff3c4', '#8a4b1f', '#ff5a3d'], 420);
      G.texts.push({ x: ox.sx, y: ox.sy - ox.size * 0.4, t: 0, s: `+${100 + bonus}` });
      G.hit = 1; G.shake = 0.9; sfxBoom(); if (ox.type === 'leaf') sfxPouf(); else sfxMoo();
    } else {
      G.rings.push({ x: shot.x1, y: shot.y1, r1: 34 * D, t: 0, dur: 0.3, c: '120,210,255' });
      burst(shot.x1, shot.y1, 8, ['#aee6ff', '#ffffff'], 200);
      sfxBoom(0.25);
    }
  }

  el.fire.addEventListener('pointerdown', e => { e.preventDefault(); G.holding = true; el.fire.classList.add('down'); fire(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.fire.addEventListener(ev, () => { G.holding = false; el.fire.classList.remove('down'); }));
  el.fire.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => { if (e.code === 'Space' && G.mode === 'play') { e.preventDefault(); fire(); } });

  /* ===================== Boucle ===================== */

  function frame(dt, clock) {
    const cw = sky.canvas.width, ch = sky.canvas.height;
    if (fx.width !== cw || fx.height !== ch) { fx.width = cw; fx.height = ch; }
    W = cw; H = ch; aspect = W / H; focal = sky.focal(); view = sky.viewMatrix();
    ctx.clearRect(0, 0, W, H);
    if (G.mode === 'off') return;
    const D = dpr(), cx = W / 2, cy = H / 2, r = Math.min(W, H) * 0.075;

    // centre de la zone de jeu : la direction où tu regardes quand la partie commence
    if (G.needCenter) {
      G.waited += dt;
      if (sky.tiltReady() || !sky.tiltOn() || G.waited > 1.3) {
        const f = [view[2], view[5], view[8]];
        G.yaw0 = Math.atan2(f[0], f[2]) / RAD; G.el0 = Math.asin(clamp(f[1], -1, 1)) / RAD;
        G.needCenter = false; G.readyT = 0; say('Regarde devant toi : ça arrive !', 2400);
      }
      return;
    }

    G.cd = Math.max(0, G.cd - dt); G.recoil = Math.max(0, G.recoil - dt * 6); G.hit = Math.max(0, G.hit - dt * 4);
    G.red = Math.max(0, G.red - dt * 1.6); G.shake = Math.max(0, G.shake - dt * 3.2);

    if (G.mode === 'ready') { G.readyT += dt; if (G.readyT > 1.8) { G.mode = 'play'; G.spawnT = 0; } }
    if (G.mode === 'play') {
      if (G.holding) fire();
      G.spawnT -= dt;
      const maxAlive = Math.min(5, 2 + Math.floor(G.kills / 6));
      if (G.spawnT <= 0 && G.ox.filter(o => !o.dead).length < maxAlive) { spawnOx(); G.spawnT = Math.max(0.9, 2.3 - G.kills * 0.05); }
    }

    // zone de jeu : un cadre très discret
    ctx.save(); ctx.strokeStyle = 'rgba(160,210,255,.16)'; ctx.lineWidth = 1.5 * D; ctx.setLineDash([6 * D, 8 * D]);
    const pts = [];
    const edge = (y0, e0, y1, e1) => { for (let i = 0; i <= 16; i++) pts.push(project(dirOf(G.yaw0 + y0 + (y1 - y0) * i / 16, G.el0 + e0 + (e1 - e0) * i / 16))); };
    edge(-ARENA.yaw, ARENA.elMin, ARENA.yaw, ARENA.elMin); edge(ARENA.yaw, ARENA.elMin, ARENA.yaw, ARENA.elMax);
    edge(ARENA.yaw, ARENA.elMax, -ARENA.yaw, ARENA.elMax); edge(-ARENA.yaw, ARENA.elMax, -ARENA.yaw, ARENA.elMin);
    ctx.beginPath(); let pen = false;
    for (const p of pts) { if (!p) { pen = false; continue; } if (pen) ctx.lineTo(p.x, p.y); else { ctx.moveTo(p.x, p.y); pen = true; } }
    ctx.stroke(); ctx.restore();

    // bœufs
    const pxPerTan = focal * H / 2;
    G.lock = false;
    for (const o of G.ox) {
      o.age += dt; o.pop = Math.min(1, o.pop + dt * 4);
      if (!o.dead) { o.grow = Math.min(1, o.age / o.dur); }
      const p = oxPos(o, clock), pr = project(dirOf(p.yaw, p.el));
      o.vis = false;
      if (!pr) continue;
      const scale = (0.55 + 0.65 * o.grow) * (0.4 + 0.6 * (1 - Math.pow(1 - o.pop, 3)));
      o.size = 0.2 * scale * pxPerTan / pr.z; o.sx = pr.x; o.sy = pr.y; o.vis = !o.dead;
      if (o.dead) continue;
      if (Math.hypot(o.sx - cx, o.sy - cy) < Math.max(o.size * 0.4, 30 * D)) G.lock = true;
      ctx.save(); ctx.translate(o.sx, o.sy); ctx.globalAlpha = Math.min(1, o.pop * 1.5);
      // halo rouge qui grossit quand le bœuf s'approche
      if (o.grow > 0.5) { const g = ctx.createRadialGradient(0, 0, 0, 0, 0, o.size * 0.9); g.addColorStop(0, o.type === 'leaf' ? `rgba(120,255,80,${(o.grow - 0.5) * 0.4})` : `rgba(255,50,40,${(o.grow - 0.5) * 0.45})`); g.addColorStop(1, 'rgba(255,50,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, o.size * 0.9, 0, TAU); ctx.fill(); }
      ctx.scale(o.size, o.size); ctx.rotate(Math.sin(clock * 1.4 + o.ph) * 0.07); (o.type === 'leaf' ? drawLeaf : drawOx)(ctx, clock + o.ph, o.grow);
      ctx.restore();
      if (G.mode === 'play' && o.grow >= 1) {   // le bœuf est arrivé : une vie en moins
        o.dead = true; G.lives--; G.red = 1; G.shake = 1.2; renderLives(); sfxBoom(1);
        G.rings.push({ x: o.sx, y: o.sy, r1: o.size * 1.1, t: 0, dur: 0.5, c: '255,80,70' });
        burst(o.sx, o.sy, 22, ['#ff5a3d', '#ffb199', '#ffffff'], 380);
        if (G.lives <= 0) gameOver();
      }
    }
    G.ox = G.ox.filter(o => !(o.dead && o.age > 0 && !o.vis && o.pop >= 1));

    // projectiles
    for (let i = G.shots.length - 1; i >= 0; i--) {
      const s = G.shots[i]; s.t += dt / SHOT_TIME;
      const k = Math.min(1, s.t), e = Math.pow(k, 0.75);
      if (s.target && !s.target.dead && s.target.vis) { s.x1 = s.target.sx; s.y1 = s.target.sy; }
      const x = s.x0 + (s.x1 - s.x0) * e, y = s.y0 + (s.y1 - s.y0) * e, sz = (16 - 10 * k) * D;
      const bx = s.x0 + (s.x1 - s.x0) * Math.max(0, e - 0.35), by = s.y0 + (s.y1 - s.y0) * Math.max(0, e - 0.35);
      const tg = ctx.createLinearGradient(x, y, bx, by); tg.addColorStop(0, 'rgba(170,235,255,.95)'); tg.addColorStop(1, 'rgba(70,170,255,0)');
      ctx.strokeStyle = tg; ctx.lineWidth = sz * 0.7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(bx, by); ctx.stroke();
      const g = ctx.createRadialGradient(x, y, 0, x, y, sz * 1.6); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#aee6ff'); g.addColorStop(1, 'rgba(60,160,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, sz * 1.6, 0, TAU); ctx.fill();
      if (k >= 1) { impact(s); G.shots.splice(i, 1); }
    }

    // flash à la bouche du « canon »
    for (let i = G.flashes.length - 1; i >= 0; i--) {
      const f = G.flashes[i]; f.t += dt / 0.14;
      if (f.t >= 1) { G.flashes.splice(i, 1); continue; }
      const rad = 64 * D * (1 - f.t * 0.5), g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rad);
      g.addColorStop(0, `rgba(255,250,220,${1 - f.t})`); g.addColorStop(0.4, `rgba(255,170,70,${0.7 * (1 - f.t)})`); g.addColorStop(1, 'rgba(255,100,30,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, rad, 0, TAU); ctx.fill();
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.t * 0.8); ctx.fillStyle = `rgba(255,235,170,${0.9 * (1 - f.t)})`;
      for (let a = 0; a < 6; a++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, -4 * D); ctx.lineTo(rad * 1.1, 0); ctx.lineTo(0, 4 * D); ctx.fill(); }
      ctx.restore();
    }

    // ondes de choc
    for (let i = G.rings.length - 1; i >= 0; i--) {
      const q = G.rings[i]; q.t += dt / q.dur;
      if (q.t >= 1) { G.rings.splice(i, 1); continue; }
      const e = 1 - Math.pow(1 - q.t, 3);
      ctx.strokeStyle = `rgba(${q.c},${1 - q.t})`; ctx.lineWidth = (8 * (1 - q.t) + 1) * D;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.r1 * e, 0, TAU); ctx.stroke();
    }
    // étincelles
    for (let i = G.parts.length - 1; i >= 0; i--) {
      const p = G.parts[i]; p.age += dt;
      if (p.age >= p.life) { G.parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * D * dt; p.vx *= 0.985;
      const k = 1 - p.age / p.life; ctx.globalAlpha = k; ctx.fillStyle = p.c;
      ctx.fillRect(p.x - p.s * k / 2, p.y - p.s * k / 2, p.s * k, p.s * k);
    }
    ctx.globalAlpha = 1;
    // points qui s'envolent
    for (let i = G.texts.length - 1; i >= 0; i--) {
      const q = G.texts[i]; q.t += dt;
      if (q.t >= 1.1) { G.texts.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, (1.1 - q.t) * 2); ctx.fillStyle = '#ffe27a'; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 4 * D;
      ctx.font = `700 ${26 * D}px -apple-system, system-ui, sans-serif`; ctx.textAlign = 'center';
      const y = q.y - q.t * 70 * D; ctx.strokeText(q.s, q.x, y); ctx.fillText(q.s, q.x, y);
    }
    ctx.globalAlpha = 1;

    // viseur
    drawCrosshair(ctx, cx, cy, r, clock, G.lock, G.recoil, G.hit);

    // éclair rouge quand on perd une vie
    if (G.red > 0) {
      const g = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.3, cx, cy, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(255,30,30,${0.55 * G.red})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // secousse de l'écran
    const sh = G.shake * 7;
    const tr = sh > 0.05 ? `translate(${rand(-sh, sh).toFixed(1)}px, ${rand(-sh, sh).toFixed(1)}px)` : '';
    sky.canvas.style.transform = fx.style.transform = tr;
  }
  sky.onFrame.push(frame);

  window.FluideGame = { start, stop, fire, state: G };  // pratique pour les essais
})();
