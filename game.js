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
  store.best = store.best || 0; store.seeds = store.seeds || 0; store.owned = store.owned || { classique: 1 }; store.eq = store.eq || 'classique';
  const persist = () => { try { localStorage.setItem('fluide-game-v1', JSON.stringify(store)); } catch (e) { /* ignore */ } };

  const el = { hud: $('hud'), score: $('score'), lives: $('lives'), fire: $('fire'), over: $('over'), toast: $('toast'),
    overScore: $('overScore'), overBest: $('overBest'), again: $('again') };
  const swGame = sky.panel.querySelector('[data-key="game"]'), swSound = sky.panel.querySelector('[data-key="sound"]');
  swSound.setAttribute('aria-checked', String(store.sound));

  /* ===================== Réglages du jeu ===================== */

  const ARENA = { yaw: 56, elMin: -14, elMax: 32 };   // zone du ciel (en degrés) autour de la direction où tu regardes au départ
  const MAX_LIVES = 3, FIRE_DELAY = 0.32, SHOT_TIME = 0.42;

  /* ===================== Arsenal : 20 armes, 5 niveaux chacune ===================== */

  // d = délai entre deux tirs (s) · dmg = dégâts · n = nb de joints · sp = éventail · aim = rayon de visée · spl = explosion · ch = rebonds · size = taille
  const PAPER = {
    white: ['#a8946a', '#e9dcb4', '#fffdf3', '#eadfbb', '#8f7c55'], brown: ['#5e3d1f', '#a9774a', '#e2b284', '#a9774a', '#4a2f16'],
    green: ['#245a22', '#4f9f45', '#a6ec86', '#4f9f45', '#1d4a1c'], gold: ['#8a6a10', '#dcb02c', '#fff1a6', '#dcb02c', '#765a0c'],
    purple: ['#3a1f66', '#8a5ac8', '#d6b4ff', '#8a5ac8', '#2e1952'], blue: ['#1c4a7a', '#4a95d8', '#b4deff', '#4a95d8', '#173a60'],
    pink: ['#8a2a55', '#e0609a', '#ffc4de', '#e0609a', '#6e2044'], black: ['#141414', '#3c3c3c', '#7a7a7a', '#3c3c3c', '#0a0a0a'], red: ['#6e1414', '#cc3a3a', '#ffb0a0', '#cc3a3a', '#561010']
  };
  const WEAPONS = [
    { id: 'classique', name: 'Le Classique', cost: 0, d: 0.32, dmg: 1, paper: 'white', smoke: '238,246,240', info: 'Le basique, fiable.' },
    { id: 'cone', name: 'Le Cône XL', cost: 150, d: 0.29, dmg: 1, aim: 1.3, size: 1.15, paper: 'white', smoke: '238,246,240', info: 'Plus gros, plus facile à placer.' },
    { id: 'serre', name: 'Le Roulé Serré', cost: 300, d: 0.24, dmg: 1, paper: 'green', smoke: '200,245,200', info: 'Cadence améliorée.' },
    { id: 'brun', name: 'Le Brun', cost: 500, d: 0.22, dmg: 1, aim: 1.2, paper: 'brown', smoke: '214,190,160', info: 'Fumée épaisse, tir rapide.' },
    { id: 'double', name: 'Le Double', cost: 750, d: 0.3, dmg: 1, n: 2, sp: 0.05, paper: 'white', smoke: '238,246,240', info: 'Deux joints à la fois.' },
    { id: 'gros', name: 'Le Gros Calibre', cost: 1000, d: 0.36, dmg: 2, size: 1.4, paper: 'gold', smoke: '255,236,170', info: 'Tue les costauds en un tir.' },
    { id: 'petard', name: 'Le Pétard', cost: 1300, d: 0.3, dmg: 1, spl: 0.12, paper: 'red', smoke: '255,200,170', info: 'Explosion qui touche les voisins.' },
    { id: 'turbo', name: 'Le Turbo', cost: 1700, d: 0.16, dmg: 1, paper: 'blue', smoke: '190,225,255', info: 'Cadence très rapide.' },
    { id: 'triple', name: 'Le Triple', cost: 2100, d: 0.3, dmg: 1, n: 3, sp: 0.08, paper: 'pink', smoke: '255,205,225', info: 'Trois joints en éventail.' },
    { id: 'eclair', name: "L'Éclair", cost: 2600, d: 0.26, dmg: 1, ch: 2, paper: 'blue', smoke: '170,215,255', info: 'Saute sur 2 feuilles proches.' },
    { id: 'radar', name: 'Le Radar', cost: 3000, d: 0.22, dmg: 1, aim: 2.2, paper: 'green', smoke: '170,255,200', info: 'Visée très tolérante.' },
    { id: 'bombe', name: 'La Bombe', cost: 3500, d: 0.4, dmg: 2, spl: 0.2, size: 1.3, paper: 'black', smoke: '150,150,150', info: 'Gros dégâts, grosse explosion.' },
    { id: 'gatling', name: 'La Gatling', cost: 4200, d: 0.1, dmg: 1, paper: 'gold', smoke: '255,240,190', info: 'Un déluge de joints.' },
    { id: 'eventail', name: "L'Éventail", cost: 5000, d: 0.34, dmg: 1, n: 5, sp: 0.14, paper: 'purple', smoke: '220,190,255', info: 'Cinq joints en large.' },
    { id: 'tonnerre', name: 'Le Tonnerre', cost: 6000, d: 0.24, dmg: 1, ch: 4, paper: 'purple', smoke: '200,170,255', info: 'La foudre saute sur 4 feuilles.' },
    { id: 'dragon', name: 'Le Dragon', cost: 7200, d: 0.18, dmg: 1, spl: 0.12, paper: 'red', smoke: '255,170,120', info: 'Rapide et explosif.' },
    { id: 'titan', name: 'Le Titan', cost: 8500, d: 0.3, dmg: 3, spl: 0.12, size: 1.7, paper: 'gold', smoke: '255,225,150', info: 'Écrase tout sur son passage.' },
    { id: 'cosmique', name: 'Le Cosmique', cost: 10000, d: 0.12, dmg: 1, n: 2, sp: 0.06, ch: 1, paper: 'blue', smoke: '150,200,255', info: 'Double, rapide, et ça rebondit.' },
    { id: 'nuage', name: 'Le Nuage Noir', cost: 12500, d: 0.15, dmg: 2, spl: 0.16, ch: 2, paper: 'black', smoke: '110,110,125', info: 'Explosions, rebonds, dégâts doubles.' },
    { id: 'roi', name: 'Le Roi 420', cost: 15000, d: 0.09, dmg: 2, n: 3, sp: 0.1, spl: 0.14, ch: 3, size: 1.3, paper: 'gold', smoke: '190,255,160', info: 'La totale. Respect.' }
  ];
  const wById = id => WEAPONS.find(w => w.id === id) || WEAPONS[0];
  function wstats(w, lv) {
    return { delay: w.d * (1 - 0.06 * (lv - 1)), dmg: w.dmg + (lv >= 5 ? 1 : 0), n: w.n || 1, spread: w.sp || 0, aim: (w.aim || 1) * (1 + 0.05 * (lv - 1)),
      splash: (w.spl || 0) * (1 + 0.1 * (lv - 1)), chain: w.ch || 0, size: w.size || 1 };
  }
  const curW = () => wById(store.eq), curLv = () => store.owned[store.eq] || 1, curStats = () => wstats(curW(), curLv());
  const upCost = (w, lv) => Math.round((w.cost * 0.3 + 80) * lv / 10) * 10;

  /* ===================== Sons (synthétisés) ===================== */

  let ac = null;
  function audio() {
    if (!store.sound) return null;
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function sfxFire() {  // un « whoosh » de joint lancé
    const a = audio(); if (!a) return;
    const len = Math.floor(a.sampleRate * 0.45), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len);
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    src.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.4);
    g.gain.value = 0.22; src.connect(f).connect(g).connect(a.destination); src.start(t);
  }
  function sfxBonus() {
    const a = audio(); if (!a) return;
    [660, 880, 1320].forEach((fr, i) => {
      const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * 0.08;
      o.type = 'triangle'; o.frequency.value = fr; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.28);
    });
  }
  function sfxBoom(power = 1) {
    const a = audio(); if (!a) return;
    const len = Math.floor(a.sampleRate * 0.4), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    src.buffer = buf; f.type = 'lowpass'; f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(120, t + 0.35);
    g.gain.value = 0.32 * power; src.connect(f).connect(g).connect(a.destination); src.start(t);
  }
  function sfxPouf() {  // impact sourd
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.28);
    g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.32);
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

  function drawCrosshair(c, cx, cy, r, t, lock, recoil, hit) {
    const D = r / 60, k = 1 + recoil * 0.16, st = curStats(), m = Math.min(W, H), frac = G.cdMax > 0 ? clamp(1 - G.cd / G.cdMax, 0, 1) : 1;
    const arcCol = lock ? '#8dffa8' : 'rgba(255,255,255,.95)';
    c.save(); c.translate(cx, cy);
    c.shadowColor = lock ? 'rgba(80,255,140,.9)' : 'rgba(255,120,200,.75)'; c.shadowBlur = (lock ? 14 : 9) * D;
    // anneau de rechargement : se remplit entre deux tirs
    c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 2 * D; c.beginPath(); c.arc(0, 0, r * 1.05, 0, TAU); c.stroke();
    if (frac < 1) { const g = c.createLinearGradient(-r, 0, r, 0); g.addColorStop(0, '#ff5fa8'); g.addColorStop(1, '#5dffa0'); c.strokeStyle = g; c.lineWidth = 3.2 * D; c.beginPath(); c.arc(0, 0, r * 1.05, -Math.PI / 2, -Math.PI / 2 + TAU * frac); c.stroke(); }
    // arcs épais ouverts sur les axes
    c.lineCap = 'butt'; c.strokeStyle = arcCol; c.lineWidth = 4 * D; const gap = 0.3;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(0, 0, r * 0.78 * k, i * Math.PI / 2 + gap, (i + 1) * Math.PI / 2 - gap); c.stroke(); }
    // pointes effilées, dégradé rose -> rouge
    const a = r * 0.3 * k, b = r * 1.32 * k, w = 3 * D;
    for (let i = 0; i < 4; i++) {
      c.save(); c.rotate(i * Math.PI / 2); const g = c.createLinearGradient(0, -a, 0, -b); g.addColorStop(0, lock ? '#d9ffe6' : '#ff9ccb'); g.addColorStop(1, lock ? '#35e08a' : '#ff2f6d');
      c.fillStyle = g; c.beginPath(); c.moveTo(0, -a); c.quadraticCurveTo(w, -(a + b) / 2, 0, -b); c.quadraticCurveTo(-w, -(a + b) / 2, 0, -a); c.fill(); c.restore();
    }
    c.shadowBlur = 0; c.strokeStyle = lock ? '#8dffa8' : '#ff6fb5'; c.lineWidth = 2 * D; c.beginPath(); c.arc(0, 0, r * 0.42 * k, 0, TAU); c.stroke();
    // indicateur des projectiles : un point par joint tiré
    if (st.n > 1) { c.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < st.n; i++) { const off = i - (st.n - 1) / 2, px = off * st.spread * m * 1.8, py = (Math.abs(off) * 0.25 - 0.1) * st.spread * m; c.beginPath(); c.arc(px, py, 3.2 * D, 0, TAU); c.fill(); } }
    c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 2.6 * D, 0, TAU); c.fill();
    if (lock) {  // crochets qui se resserrent sur la cible
      const sq = 1 + 0.08 * Math.sin(t * 9); c.strokeStyle = '#8dffa8'; c.lineWidth = 2.8 * D; c.lineCap = 'round'; const q = r * 1.55 * sq, l = r * 0.3;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => { c.beginPath(); c.moveTo(sx * q, sy * (q - l)); c.lineTo(sx * q, sy * q); c.lineTo(sx * (q - l), sy * q); c.stroke(); });
    }
    if (hit > 0) {  // marqueur de touche
      c.globalAlpha = hit; c.strokeStyle = '#ffe14d'; c.lineWidth = 3.6 * D; c.shadowColor = '#ffa600'; c.shadowBlur = 8 * D; c.lineCap = 'round';
      const h1 = r * (0.2 + (1 - hit) * 0.25), h2 = r * (0.45 + (1 - hit) * 0.25);
      for (let i = 0; i < 4; i++) { c.save(); c.rotate(Math.PI / 4 + i * Math.PI / 2); c.beginPath(); c.moveTo(0, -h1); c.lineTo(0, -h2); c.stroke(); c.restore(); }
    }
    c.restore();
  }

  const UI = 'ui-rounded, "SF Pro Rounded", -apple-system, "SF Pro Display", system-ui, "Segoe UI", sans-serif';
  function spacedWidth(c, t, sp) { let w = 0; for (const ch of t) w += c.measureText(ch).width + sp; return w - sp; }
  function spacedText(c, t, x, y, sp) { const w = spacedWidth(c, t, sp); let px = x - w / 2; c.textAlign = 'left'; for (const ch of t) { c.fillText(ch, px, y); px += c.measureText(ch).width + sp; } c.textAlign = 'center'; }

  // Foliole dentelée aux angles arrondis.
  function leaflet(c, len, w) {
    const n = 8, x = t => w * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.78)), 0.9);
    c.beginPath(); c.moveTo(0, 0);
    for (let i = 1; i <= n; i++) { const t = i / n; c.lineTo(x(t) * (i % 2 ? 1 : 0.8), -len * t); }
    for (let i = n; i >= 1; i--) { const t = i / n; c.lineTo(-x(t) * (i % 2 ? 1 : 0.8), -len * t); }
    c.closePath();
  }
  // Mascotte « feuille » : volumes dégradés, contour net, reflets, visage expressif (dessin original).
  function drawLeaf(c, t, mad, talk) {
    const k = clamp((mad - 0.4) / 0.6, 0, 1), sway = Math.sin(t * 1.3) * 0.04, blink = (t * 0.55 % 4) > 3.88 ? 0.12 : 1;
    c.save(); c.translate(0, 0.1); c.lineJoin = 'round'; c.lineCap = 'round';
    c.fillStyle = 'rgba(20,0,50,.22)'; c.beginPath(); c.ellipse(0.02, 0.46, 0.25, 0.045, 0, 0, TAU); c.fill();
    c.strokeStyle = '#0d5b33'; c.lineWidth = 0.066; c.beginPath(); c.moveTo(0, 0.05); c.quadraticCurveTo(0.04, 0.23, 0.01, 0.42); c.stroke();
    c.strokeStyle = '#36c56f'; c.lineWidth = 0.034; c.beginPath(); c.moveTo(0, 0.05); c.quadraticCurveTo(0.04, 0.23, 0.01, 0.42); c.stroke();
    [[-98, .27, .068], [98, .27, .068], [-64, .41, .084], [64, .41, .084], [-31, .55, .094], [31, .55, .094], [0, .62, .1]].forEach(([deg, len, w], i) => {
      c.save(); c.rotate(deg * RAD + sway * (i % 2 ? 1 : -1));
      const g = c.createLinearGradient(-w, 0, w, -len); g.addColorStop(0, '#12904f'); g.addColorStop(0.5, '#3fd26b'); g.addColorStop(1, k > 0 ? `rgb(${Math.round(190 + 60 * k)},${Math.round(245 - 60 * k)},${Math.round(90 - 40 * k)})` : '#c4f56a');
      leaflet(c, len, w); c.fillStyle = g; c.fill(); c.strokeStyle = '#0d5b33'; c.lineWidth = 0.021; c.stroke();
      c.strokeStyle = 'rgba(10,90,50,.35)'; c.lineWidth = 0.009; c.beginPath(); c.moveTo(0, -len * 0.05); c.lineTo(0, -len * 0.9); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 0.013; c.beginPath(); c.moveTo(-w * 0.5, -len * 0.22); c.quadraticCurveTo(-w * 0.62, -len * 0.5, -w * 0.3, -len * 0.82); c.stroke();
      c.restore();
    });
    // visage
    let g = c.createRadialGradient(-0.04, -0.04, 0.01, 0, 0, 0.17); g.addColorStop(0, '#6ee388'); g.addColorStop(1, '#27a859');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 0.16, 0, TAU); c.fill(); c.strokeStyle = '#0d5b33'; c.lineWidth = 0.018; c.stroke();
    c.fillStyle = 'rgba(255,100,160,.5)'; [-1, 1].forEach(s2 => { c.beginPath(); c.ellipse(s2 * 0.105, 0.05, 0.03, 0.019, 0, 0, TAU); c.fill(); });
    [-1, 1].forEach(s2 => {
      const ex = s2 * 0.068, ey = -0.016;
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, ey, 0.05, 0.058 * blink, 0, 0, TAU); c.fill(); c.strokeStyle = '#0d5b33'; c.lineWidth = 0.012; c.stroke();
      if (blink > 0.5) {
        c.fillStyle = k > 0.5 ? '#ff2f4e' : '#2a1850'; c.beginPath(); c.arc(ex - s2 * 0.004, ey + 0.012, 0.027 + k * 0.006, 0, TAU); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(ex - s2 * 0.004 - 0.009, ey + 0.002, 0.009, 0, TAU); c.fill(); c.beginPath(); c.arc(ex - s2 * 0.004 + 0.008, ey + 0.02, 0.0045, 0, TAU); c.fill();
      }
      c.strokeStyle = '#0d3f25'; c.lineWidth = 0.02; c.beginPath();
      if (k > 0.35) { c.moveTo(ex + s2 * 0.05, ey - 0.07 - k * 0.012); c.lineTo(ex - s2 * 0.045, ey - 0.032); } else { c.moveTo(ex - s2 * 0.045, ey - 0.062); c.quadraticCurveTo(ex, ey - 0.085, ex + s2 * 0.045, ey - 0.058); }
      c.stroke();
    });
    c.strokeStyle = '#0d3f25'; c.lineWidth = 0.016; c.fillStyle = '#3b0f2e';
    if (k > 0.5 || talk) { c.beginPath(); c.ellipse(0, 0.088, 0.045, (talk ? 0.014 : 0.03) + Math.abs(Math.sin(t * (talk ? 11 : 14))) * (talk ? 0.03 : 0.012), 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.fillRect(-0.03, 0.062, 0.06, 0.012); }
    else { c.beginPath(); c.moveTo(-0.05, 0.065); c.quadraticCurveTo(0, 0.125, 0.05, 0.065); c.quadraticCurveTo(0, 0.075, -0.05, 0.065); c.fill(); c.stroke(); c.fillStyle = '#ff7aa6'; c.beginPath(); c.ellipse(0.01, 0.09, 0.02, 0.016, 0, 0, TAU); c.fill(); }
    c.restore();
  }

  // Le joint, vu en 3D : un cône de papier ombré, avec braise, cendre, bout en carton et torsades.
  // L'axe tourne dans l'espace pendant le vol, la perspective change la taille des deux bouts.
  function drawJoint(c, cx, cy, dx, dy, L, tm, roll, pal) {
    pal = pal || PAPER.white;
    const ph = 0.3 + 0.55 * Math.sin(tm * 9), aw = Math.atan2(dy, dx) + 0.2 * Math.sin(tm * 7);
    const ax = Math.cos(aw) * Math.cos(ph), ay = Math.sin(aw) * Math.cos(ph), az = Math.sin(ph);   // az > 0 : le bout filtre s'éloigne
    const pB = 1 / (1 - az * 0.5), pF = 1 / (1 + az * 0.5), h = L / 2, r = L * 0.085;
    const B = { x: cx - ax * h * pB, y: cy - ay * h * pB }, F = { x: cx + ax * h * pF, y: cy + ay * h * pF };
    const rB = r * pB, rF = r * 0.6 * pF;
    let ux = F.x - B.x, uy = F.y - B.y; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
    const nx = -uy, ny = ux, mix = (p, q, k) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });
    c.save(); c.lineJoin = 'round';
    // lueur de la braise
    c.globalCompositeOperation = 'lighter';
    const gl = c.createRadialGradient(B.x, B.y, 0, B.x, B.y, rB * 4.2 * (0.85 + 0.15 * Math.sin(tm * 33)));
    gl.addColorStop(0, 'rgba(255,170,60,.9)'); gl.addColorStop(0.35, 'rgba(255,90,20,.4)'); gl.addColorStop(1, 'rgba(255,60,0,0)');
    c.fillStyle = gl; c.beginPath(); c.arc(B.x, B.y, rB * 4.2, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over';
    // ombre portée douce
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.moveTo(B.x + nx * rB + 3, B.y + ny * rB + 5); c.lineTo(F.x + nx * rF + 3, F.y + ny * rF + 5); c.lineTo(F.x - nx * rF + 3, F.y - ny * rF + 5); c.lineTo(B.x - nx * rB + 3, B.y - ny * rB + 5); c.fill();
    // corps en papier : dégradé cylindrique
    const bg = c.createLinearGradient(B.x + nx * rB, B.y + ny * rB, B.x - nx * rB, B.y - ny * rB);
    bg.addColorStop(0, pal[0]); bg.addColorStop(0.22, pal[1]); bg.addColorStop(0.45, pal[2]); bg.addColorStop(0.75, pal[3]); bg.addColorStop(1, pal[4]);
    c.fillStyle = bg; c.beginPath(); c.moveTo(B.x + nx * rB, B.y + ny * rB); c.lineTo(F.x + nx * rF, F.y + ny * rF); c.lineTo(F.x - nx * rF, F.y - ny * rF); c.lineTo(B.x - nx * rB, B.y - ny * rB); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(80,60,30,.55)'; c.lineWidth = Math.max(1, r * 0.07); c.stroke();
    // herbe qui se devine à travers le papier, près de la braise
    c.save(); c.clip();
    const hg = c.createLinearGradient(B.x, B.y, F.x, F.y); hg.addColorStop(0, 'rgba(70,130,40,.55)'); hg.addColorStop(0.45, 'rgba(120,170,70,.16)'); hg.addColorStop(1, 'rgba(120,170,70,0)');
    c.fillStyle = hg; c.fillRect(Math.min(B.x, F.x) - rB * 2, Math.min(B.y, F.y) - rB * 2, Math.abs(F.x - B.x) + rB * 4, Math.abs(F.y - B.y) + rB * 4);
    c.restore();
    // cendre grise près de la braise
    const A = mix(B, F, 0.1), rA = rB + (rF - rB) * 0.1;
    const ag = c.createLinearGradient(B.x, B.y, A.x, A.y); ag.addColorStop(0, '#3a3834'); ag.addColorStop(1, 'rgba(160,156,148,.85)');
    c.fillStyle = ag; c.beginPath(); c.moveTo(B.x + nx * rB, B.y + ny * rB); c.lineTo(A.x + nx * rA, A.y + ny * rA); c.lineTo(A.x - nx * rA, A.y - ny * rA); c.lineTo(B.x - nx * rB, B.y - ny * rB); c.fill();
    // torsades du papier + couture qui tourne avec le joint
    c.strokeStyle = 'rgba(120,98,55,.32)'; c.lineWidth = Math.max(1, r * 0.08);
    for (let i = 1; i <= 5; i++) {
      const k = 0.12 + i * 0.15, P = mix(B, F, k), rp = rB + (rF - rB) * k;
      c.beginPath(); c.moveTo(P.x + nx * rp - ux * rp * 0.5, P.y + ny * rp - uy * rp * 0.5); c.lineTo(P.x - nx * rp + ux * rp * 0.5, P.y - ny * rp + uy * rp * 0.5); c.stroke();
    }
    const sm = Math.sin(roll) * 0.75; c.strokeStyle = `rgba(110,90,50,${0.25 + 0.2 * Math.max(0, Math.cos(roll))})`; c.lineWidth = Math.max(1, r * 0.1);
    c.beginPath(); c.moveTo(B.x + nx * rB * sm, B.y + ny * rB * sm); c.lineTo(F.x + nx * rF * sm, F.y + ny * rF * sm); c.stroke();
    // reflet sur le papier
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = Math.max(1, r * 0.16); c.lineCap = 'round';
    c.beginPath(); c.moveTo(B.x + nx * rB * 0.35 + ux * rB * 0.6, B.y + ny * rB * 0.35 + uy * rB * 0.6); c.lineTo(F.x + nx * rF * 0.35 - ux * rF, F.y + ny * rF * 0.35 - uy * rF); c.stroke();
    // bout en carton (filtre) à l'avant
    const rot = Math.atan2(uy, ux), fcap = 0.25 + 0.75 * Math.abs(az);
    c.fillStyle = '#c59a5d'; c.strokeStyle = '#7a5528'; c.lineWidth = Math.max(1, r * 0.1);
    c.beginPath(); c.ellipse(F.x, F.y, rF * fcap, rF, rot, 0, TAU); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(90,60,25,.6)'; c.lineWidth = Math.max(1, r * 0.07); c.beginPath(); c.ellipse(F.x, F.y, rF * fcap * 0.55, rF * 0.55, rot, 0, TAU); c.stroke();
    // braise (visible quand le bout allumé nous fait face)
    const eg = c.createRadialGradient(B.x, B.y, 0, B.x, B.y, rB);
    eg.addColorStop(0, '#fff2b0'); eg.addColorStop(0.35, '#ffb02e'); eg.addColorStop(0.75, '#e0431a'); eg.addColorStop(1, '#5a160a');
    c.fillStyle = eg; c.beginPath(); c.ellipse(B.x, B.y, rB * (0.3 + 0.7 * Math.max(0, az)), rB, rot, 0, TAU); c.fill();
    c.restore();
    return B;
  }

  // Fumée : de grosses bouffées qui grossissent, montent et s'effacent.
  function puff(x, y, vx, vy, r0, r1, life, a, col) { G.smoke.push({ x, y, vx, vy, r0, r1, age: 0, life, a, col: col || '238,246,240', sd: rand(0, 6.3) }); }
  function drawSmoke(c, dt, D) {
    for (let i = G.smoke.length - 1; i >= 0; i--) {
      const p = G.smoke[i]; p.age += dt;
      if (p.age >= p.life) { G.smoke.splice(i, 1); continue; }
      const k = p.age / p.life, e = 1 - Math.pow(1 - k, 2);
      p.x += (p.vx + Math.sin(p.age * 5 + p.sd) * 18 * D) * dt; p.y += p.vy * dt; p.vy -= 22 * D * dt; p.vx *= 0.985;
      const rad = p.r0 + (p.r1 - p.r0) * e, al = p.a * Math.pow(1 - k, 1.4) * Math.min(1, p.age * 14);
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
      g.addColorStop(0, `rgba(${p.col},${al})`); g.addColorStop(0.55, `rgba(${p.col},${al * 0.65})`); g.addColorStop(1, `rgba(${p.col},0)`);
      c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, rad, 0, TAU); c.fill();
    }
  }

  // Bonus : une bulle lumineuse avec une icône.
  const BONUS = { heart: ['#ff4f87', '#ffc2d9'], slow: ['#35c4ff', '#c8f1ff'], dbl: ['#ffc93d', '#fff0a8'], bomb: ['#a26bff', '#e0d0ff'], rapid: ['#ff8a2e', '#ffd9b0'] };
  function drawBonus(c, kind, t) {
    const [c1, c2] = BONUS[kind];
    let g = c.createRadialGradient(0, 0, 0.3, 0, 0, 1.6); g.addColorStop(0, c1 + '80'); g.addColorStop(1, c1 + '00'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1.6, 0, TAU); c.fill();
    g = c.createRadialGradient(-0.25, -0.3, 0.04, 0.05, 0.05, 0.9); g.addColorStop(0, c2); g.addColorStop(0.5, c1); g.addColorStop(1, '#2a0f5e');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 0.74, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineWidth = 0.05; c.beginPath(); c.arc(0, 0, 0.74, 0, TAU); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-0.24, -0.4, 0.3, 0.15, -0.55, 0, TAU); c.fill();
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const [ox, oy, col] of [[0, 0.035, 'rgba(40,10,80,.35)'], [0, 0, '#fff']]) {
      c.save(); c.translate(ox, oy); c.fillStyle = col; c.strokeStyle = col;
      if (kind === 'heart') { c.beginPath(); c.moveTo(0, 0.32); c.bezierCurveTo(-0.58, -0.06, -0.28, -0.46, 0, -0.17); c.bezierCurveTo(0.28, -0.46, 0.58, -0.06, 0, 0.32); c.fill(); }
      else if (kind === 'slow') { c.lineWidth = 0.085; for (let i = 0; i < 3; i++) { c.save(); c.rotate(i * Math.PI / 3); c.beginPath(); c.moveTo(0, -0.4); c.lineTo(0, 0.4); c.stroke(); [-1, 1].forEach(sg => { c.beginPath(); c.moveTo(-0.1, sg * 0.28); c.lineTo(0, sg * 0.38); c.lineTo(0.1, sg * 0.28); c.stroke(); }); c.restore(); } }
      else if (kind === 'dbl') { c.font = `900 0.66px ${UI}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('×3', 0, 0.04); }
      else if (kind === 'rapid') { c.beginPath(); c.moveTo(0.1, -0.46); c.lineTo(-0.28, 0.05); c.lineTo(-0.02, 0.05); c.lineTo(-0.1, 0.46); c.lineTo(0.28, -0.1); c.lineTo(0.02, -0.1); c.closePath(); c.fill(); }
      else { c.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rr = i % 2 ? 0.19 : 0.44; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath(); c.fill(); }
      c.restore();
    }
    const an = t * 2.2; c.save(); c.translate(Math.cos(an) * 0.97, Math.sin(an) * 0.97); c.rotate(an); c.fillStyle = '#fff'; c.beginPath();
    for (let i = 0; i < 8; i++) { const rr = i % 2 ? 0.035 : 0.13, a = i * Math.PI / 4; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath(); c.fill(); c.restore();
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
    ox: [], shots: [], parts: [], rings: [], texts: [], flashes: [], smoke: [], arcs: [], cdMax: 0, wave: 1, waveLeft: 0, phase: 'spawn', clearT: 0, banner: null, slow: 0, dbl: 0, rapid: 0, tintT: 0, tintC: '255,255,255', recoil: 0, hit: 0, red: 0, shake: 0, cd: 0, holding: false, lock: false, spawnT: 0 };

  const waveEl = document.createElement('div'); waveEl.className = 'pill'; waveEl.id = 'wavePill'; el.hud.appendChild(waveEl);
  const effEl = document.createElement('div'); effEl.id = 'effects'; el.hud.appendChild(effEl);
  let effKey = '';
  function renderEffects() {
    const key = `${Math.ceil(G.slow)}|${Math.ceil(G.dbl)}|${Math.ceil(G.rapid)}`; if (key === effKey) return; effKey = key; effEl.innerHTML = '';
    [[G.slow, '❄️ Chill', '#35c4ff'], [G.dbl, '✨ Score ×3', '#ffc93d'], [G.rapid, '⚡ Rafale', '#ff8a2e']].forEach(([v, label, col]) => {
      if (v <= 0) return; const p = document.createElement('div'); p.className = 'pill eff'; p.style.borderColor = col; p.style.color = col;
      p.textContent = `${label} · ${Math.ceil(v)} s`; effEl.appendChild(p);
    });
  }
  let toastTimer;
  function say(text, ms = 2600) {
    el.toast.textContent = text; el.toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.toast.classList.remove('show'), ms);
  }
  function renderLives() {
    el.lives.innerHTML = '';
    for (let i = 0; i < MAX_LIVES; i++) { const s = document.createElement('span'); s.textContent = ''; if (i >= G.lives) s.className = 'lost'; el.lives.appendChild(s); }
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
    Object.assign(G, { mode: 'ready', score: 0, lives: MAX_LIVES, kills: 0, ox: [], shots: [], parts: [], rings: [], texts: [], flashes: [], smoke: [], arcs: [], cdMax: 0, wave: 1, waveLeft: 0, phase: 'spawn', clearT: 0, banner: null, slow: 0, dbl: 0, rapid: 0, tintT: 0, tintC: '255,255,255',
      recoil: 0, hit: 0, red: 0, shake: 0, cd: 0, holding: false, needCenter: true, waited: 0, readyT: 0, spawnT: 0 });
    el.over.hidden = true; el.hud.hidden = false; el.fire.classList.add('on'); renderLives(); renderScore(false); if (window.Jokes) Jokes.reset();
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
    const rec = G.score > store.best && G.score > 0; if (G.score > store.best) { store.best = G.score; persist(); }
    const earned = Math.floor(G.score / 10) + 15 * (G.wave - 1); store.seeds += earned; persist(); $('overSeeds').textContent = `+${earned} graines (total ${store.seeds})`;
    $('overWave').textContent = G.wave; el.overScore.textContent = G.score; el.overBest.textContent = store.best; el.over.hidden = false; if (window.Jokes) Jokes.over(rec);
  }

  /* ===================== Arsenal (écran) ===================== */

  const arm = $('armory'), armList = $('armList');
  function wtags(w, lv) {
    const st = wstats(w, lv), t = [`${(st.n / st.delay).toFixed(1)} tirs/s`, `Dégâts ${st.dmg}`];
    if (st.n > 1) t.push(`×${st.n} joints`); if (st.splash) t.push('Explosion'); if (st.chain) t.push(`Rebonds ${st.chain}`); if (st.aim > 1.1) t.push('Visée large'); if (st.size > 1.1) t.push('Gros joint');
    return t;
  }
  const TIERS = [['Commune', '#9fb4c8'], ['Rare', '#35c4ff'], ['Épique', '#b06bff'], ['Légendaire', '#ffc93d']];
  const tierOf = w => { const i = WEAPONS.indexOf(w), q = i / (WEAPONS.length - 1); return TIERS[q < 0.3 ? 0 : q < 0.6 ? 1 : q < 0.85 ? 2 : 3]; };
  const MAXV = { rate: 0, dmg: 0, n: 0 };
  WEAPONS.forEach(w => { const st = wstats(w, 5); MAXV.rate = Math.max(MAXV.rate, st.n / st.delay); MAXV.dmg = Math.max(MAXV.dmg, st.dmg); MAXV.n = Math.max(MAXV.n, st.n); });
  function bars(w, lv) {
    const cur = wstats(w, Math.max(1, lv)), nxt = wstats(w, Math.min(5, Math.max(1, lv) + 1));
    const rows = [['Cadence', cur.n / cur.delay, nxt.n / nxt.delay, MAXV.rate], ['Puissance', cur.dmg * (1 + (cur.splash || 0)), nxt.dmg * (1 + (nxt.splash || 0)), MAXV.dmg * 2.2], ['Précision', cur.aim, nxt.aim, 2.2]];
    return rows.map(([n, v, v2, m]) => `<div class="bar"><span>${n}</span><div><u style="width:${clamp(v2 / m, 0, 1) * 100}%" class="nx"></u><u style="width:${clamp(v / m, 0, 1) * 100}%"></u></div></div>`).join('');
  }
  let armT = 0, armRaf = 0;
  function drawWeaponArt(x, w, cw, ch, t, big) {
    x.clearRect(0, 0, cw, ch); const tier = tierOf(w), pal = PAPER[w.paper];
    const g = x.createRadialGradient(cw / 2, ch / 2, 0, cw / 2, ch / 2, cw * 0.55); g.addColorStop(0, tier[1] + (big ? '70' : '48')); g.addColorStop(1, tier[1] + '00'); x.fillStyle = g; x.fillRect(0, 0, cw, ch);
    x.save(); x.translate(cw / 2, ch / 2); x.rotate(Math.sin(t * 0.9) * 0.14); const bob = Math.sin(t * 1.7) * ch * 0.04;
    for (let i = 0; i < 5; i++) { const a = t * 0.8 + i * 1.26, r = ch * 0.42; x.fillStyle = tier[1]; x.globalAlpha = 0.7; x.beginPath(); x.arc(Math.cos(a) * r * 1.5, Math.sin(a) * r * 0.55, ch * 0.012 + 1, 0, TAU); x.fill(); } x.globalAlpha = 1;
    drawJoint(x, 0, bob, Math.cos(t * 0.7), -0.35 + Math.sin(t * 0.9) * 0.25, ch * 1.55 * (w.size || 1) * (big ? 0.85 : 0.8), t, t * 1.3, pal); x.restore();
  }
  function armLoop(ms) {
    if (arm.hidden) { armRaf = 0; return; } armT = ms / 1000;
    armList.querySelectorAll('canvas').forEach(c => { const w = wById(c.dataset.id), r = c.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) drawWeaponArt(c.getContext('2d'), w, c.width, c.height, armT + c.dataset.id.length, false); });
    const hc2 = $('armHero'); if (hc2) drawWeaponArt(hc2.getContext('2d'), curW(), hc2.width, hc2.height, armT, true);
    armRaf = requestAnimationFrame(armLoop);
  }
  function renderArmory() {
    $('armSeeds').textContent = store.seeds; armList.innerHTML = '';
    const cw = curW(), ct = tierOf(cw); $('armHeroTxt').innerHTML = `<small style="color:${ct[1]}">${ct[0]} · Niv ${curLv()}</small><b>${cw.name}</b><span>${cw.info}</span>`;
    WEAPONS.forEach(w => {
      const lv = store.owned[w.id] || 0, shown = Math.max(1, lv), eq = store.eq === w.id, card = document.createElement('div'), tier = tierOf(w);
      card.className = 'wcard' + (eq ? ' eq' : '') + (lv ? '' : ' locked'); card.style.setProperty('--tc', tier[1]);
      const pips = [1, 2, 3, 4, 5].map(i => `<i class="${i <= lv ? 'on' : ''}"></i>`).join('');
      let btns;
      if (!lv) btns = `<button data-act="buy" data-id="${w.id}" ${store.seeds >= w.cost ? '' : 'disabled'}>Acheter 🌱 ${w.cost}</button>`;
      else {
        const up = lv < 5 ? `<button class="alt" data-act="up" data-id="${w.id}" ${store.seeds >= upCost(w, lv) ? '' : 'disabled'}>Niv ${lv + 1} · 🌱 ${upCost(w, lv)}</button>` : '<button class="alt" disabled>Niveau max</button>';
        btns = `<button data-act="eq" data-id="${w.id}" ${eq ? 'disabled' : ''}>${eq ? 'Équipée ✓' : 'Équiper'}</button>${up}`;
      }
      card.innerHTML = `<em class="tier">${lv ? '' : '🔒 '}${tier[0]}</em><canvas width="360" height="150" data-id="${w.id}"></canvas><h3>${w.name}</h3><p>${w.info}</p><div class="bars">${bars(w, lv)}</div><div class="wstats">${wtags(w, shown).map(x => `<span>${x}</span>`).join('')}</div><div class="pips">${pips}</div><div class="wbtns">${btns}</div>`;
      armList.appendChild(card);
    });
  }
  function openArmory() { renderArmory(); arm.hidden = false; if (!armRaf) armRaf = requestAnimationFrame(armLoop); }
  armList.addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b || b.disabled) return; const w = wById(b.dataset.id), lv = store.owned[w.id] || 0;
    if (b.dataset.act === 'buy' && store.seeds >= w.cost) { store.seeds -= w.cost; store.owned[w.id] = 1; store.eq = w.id; }
    else if (b.dataset.act === 'up' && lv < 5 && store.seeds >= upCost(w, lv)) { store.seeds -= upCost(w, lv); store.owned[w.id] = lv + 1; }
    else if (b.dataset.act === 'eq') store.eq = w.id;
    persist(); renderArmory(); updateHomeInfo();
  });
  $('armClose').addEventListener('click', () => { arm.hidden = true; updateHomeInfo(); });
  $('armBtn').addEventListener('click', openArmory);
  $('overArm').addEventListener('click', openArmory);
  function updateHomeInfo() { $('homeBest').textContent = `${store.best ? `Meilleur score : ${store.best} · ` : ''}🌱 ${store.seeds} · Arme : ${curW().name} niv ${curLv()}`; }

  /* ===================== Écran d'accueil PodStrike ===================== */

  const home = $('home'), art = $('homeArt'), hc = art.getContext('2d'), playBtn = $('play');
  let homeOn = true;
  const hs = { last: 0, dust: [], smoke: [], fw: [], nD: 0, nS: 0, nF: 0 };
  function drawHome(t) {
    const dp = Math.min(window.devicePixelRatio || 1, 2), w = art.clientWidth, h = art.clientHeight;
    if (art.width !== Math.round(w * dp) || art.height !== Math.round(h * dp)) { art.width = Math.round(w * dp); art.height = Math.round(h * dp); }
    const c = hc; c.setTransform(dp, 0, 0, dp, 0, 0); c.clearRect(0, 0, w, h);
    const land = w > h * 1.25, u = land ? h * 0.42 : Math.min(h * 0.5, w * 0.5), cx = land ? w * 0.27 : w / 2, cy = land ? h * 0.42 : h * 0.52, dt = Math.min(0.05, Math.max(0, t - hs.last)); hs.last = t;
    if (t > hs.nS) { hs.nS = t + 0.45; hs.smoke.push({ x: rand(0, w), y: h * rand(0.75, 1.05), vx: rand(-9, 9), vy: rand(-16, -7), age: 0, life: rand(7, 11), r: rand(0.25, 0.5) * u, c: Math.random() < 0.5 ? '255,120,200' : '90,240,170' }); }
    if (t > hs.nD) { hs.nD = t + 0.06; hs.dust.push({ x: rand(0, w), y: h + 6, vy: rand(-70, -22), sd: rand(0, 6), age: 0, life: rand(5, 9), s: rand(1, 3), c: ['255,150,210', '130,255,190', '255,225,110', '190,160,255'][Math.floor(Math.random() * 4)] }); }
    hs.smoke = hs.smoke.filter(p => p.age < p.life); hs.smoke.forEach(p => { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; const k = p.age / p.life, a = 0.16 * Math.sin(Math.PI * k);
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r); g.addColorStop(0, `rgba(${p.c},${a})`); g.addColorStop(1, `rgba(${p.c},0)`); c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill(); });
    // feux d'artifice discrets
    if (t > hs.nF) { hs.nF = t + rand(0.9, 2); const col = ['255,110,190', '110,255,180', '255,220,90', '170,140,255'][Math.floor(Math.random() * 4)]; hs.fw.push({ x: rand(w * 0.12, w * 0.88), y: rand(h * 0.12, h * 0.45), age: 0, life: 1.1, r: rand(0.12, 0.22) * u, col }); }
    hs.fw = hs.fw.filter(f => f.age < f.life); c.globalCompositeOperation = 'lighter';
    hs.fw.forEach(f => { f.age += dt; const k = f.age / f.life, e = 1 - Math.pow(1 - k, 3), al = (1 - k) * 0.9;
      for (let i = 0; i < 16; i++) { const an = i / 16 * TAU, r0 = f.r * e, x = f.x + Math.cos(an) * r0, y = f.y + Math.sin(an) * r0 + k * k * 20; c.fillStyle = `rgba(${f.col},${al})`; c.beginPath(); c.arc(x, y, 3.2 * (1 - k) + 0.6, 0, TAU); c.fill(); } });
    c.globalCompositeOperation = 'source-over';
    // halo + anneaux du viseur
    c.save(); c.translate(cx, cy);
    let g = c.createRadialGradient(0, 0, 0, 0, 0, 0.8 * u); g.addColorStop(0, 'rgba(255,110,190,.42)'); g.addColorStop(0.55, 'rgba(120,80,255,.14)'); g.addColorStop(1, 'rgba(120,80,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 0.8 * u, 0, TAU); c.fill();
    c.save(); c.rotate(t * 0.25); c.lineCap = 'round'; c.lineWidth = 0.034 * u; g = c.createLinearGradient(-0.5 * u, 0, 0.5 * u, 0); g.addColorStop(0, '#ff5fa8'); g.addColorStop(1, '#5dffa0'); c.strokeStyle = g;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(0, 0, 0.5 * u, i * Math.PI / 2 + 0.25, (i + 1) * Math.PI / 2 - 0.25); c.stroke(); } c.restore();
    c.save(); c.rotate(-t * 0.16); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.012 * u; c.setLineDash([0.012 * u, 0.05 * u]); c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, 0.58 * u, 0, TAU); c.stroke(); c.restore();
    for (let i = 0; i < 4; i++) { c.save(); c.rotate(i * Math.PI / 2); const gg = c.createLinearGradient(0, -0.3 * u, 0, -0.68 * u); gg.addColorStop(0, '#ffa6d2'); gg.addColorStop(1, '#ff2f6d'); c.fillStyle = gg; const w2 = 0.026 * u;
      c.beginPath(); c.moveTo(0, -0.3 * u); c.quadraticCurveTo(w2, -0.5 * u, 0, -0.68 * u); c.quadraticCurveTo(-w2, -0.5 * u, 0, -0.3 * u); c.fill(); c.restore(); }
    c.restore();
    // la mascotte flotte
    c.save(); c.translate(cx, cy + 0.04 * u + Math.sin(t * 1.6) * 0.022 * u); c.rotate(Math.sin(t * 0.8) * 0.05); c.scale(0.66 * u, 0.66 * u); drawLeaf(c, t, 0.1); c.restore();
    hs.dust = hs.dust.filter(p => p.age < p.life); c.globalCompositeOperation = 'lighter';
    hs.dust.forEach(p => { p.age += dt; p.y += p.vy * dt; const x = p.x + Math.sin(p.age * 0.9 + p.sd) * 16, k = p.age / p.life; c.fillStyle = `rgba(${p.c},${0.85 * Math.sin(Math.PI * k)})`; c.beginPath(); c.arc(x, p.y, p.s, 0, TAU); c.fill(); });
    c.globalCompositeOperation = 'source-over';
    // titre 3D bonbon
    const fs = land ? Math.min(w * 0.17, h * 0.32) : Math.min(w * 0.27, h * 0.2), ty = land ? h * 0.36 : Math.max(fs * 1.05, h * 0.2), bob = Math.sin(t * 1.4) * fs * 0.03;
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    c.save(); c.translate(land ? w * 0.73 : cx, ty + bob); c.rotate(-0.035);
    c.font = `900 ${fs}px ${UI}`; const tw = c.measureText('420').width;
    for (let i = 12; i >= 1; i--) { c.fillStyle = i > 6 ? '#1c0a4a' : '#3b1a8a'; c.fillText('420', 0, i * fs * 0.012); }
    c.lineWidth = fs * 0.14; c.strokeStyle = '#2a0f5e'; c.strokeText('420', 0, 0);
    g = c.createLinearGradient(-tw / 2, -fs * 0.8, tw / 2, 0); g.addColorStop(0, '#ff5fa8'); g.addColorStop(0.5, '#ffe14d'); g.addColorStop(1, '#4dffa0'); c.fillStyle = g; c.fillText('420', 0, 0);
    g = c.createLinearGradient(0, -fs * 0.8, 0, 0); g.addColorStop(0, 'rgba(255,255,255,.7)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillText('420', 0, 0);
    c.font = `900 ${fs * 0.4}px ${UI}`; const sy = fs * 0.52; c.lineWidth = fs * 0.1; c.strokeStyle = '#2a0f5e'; c.strokeText('STRIKE', 0, sy);
    c.fillStyle = '#fff'; c.fillText('STRIKE', 0, sy); c.restore();
  }
  function homeLoop(ms) { if (!homeOn) return; drawHome(ms / 1000); requestAnimationFrame(homeLoop); }
  function showHome() {
    homeOn = true; document.body.classList.add('home'); home.classList.remove('off'); updateHomeInfo();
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
        const tough = G.wave >= 3 && Math.random() < 0.25, fast = !tough && G.wave >= 2 && Math.random() < 0.28;
        const dur = Math.max(3.2, 7 - 0.45 * (G.wave - 1)) * (fast ? 0.7 : tough ? 1.15 : 1);
        G.ox.push({ type: 'leaf', tough, fast, hp: tough ? 2 : 1, k: tough ? 1.3 : fast ? 0.78 : 1, yo, eo, ph: rand(0, 6.3), sp: rand(0.25, 0.5) * (fast ? 1.8 : 1),
          age: 0, grow: 0, dur, pop: 0, dead: false, hurt: 0, sx: 0, sy: 0, size: 1, vis: false });
        return;
      }
    }
  }
  function spawnBonus(from) {
    const kinds = ['slow', 'dbl', 'bomb', 'rapid'].concat(G.lives < MAX_LIVES ? ['heart', 'heart'] : []);
    G.ox.push({ type: 'bonus', kind: kinds[Math.floor(Math.random() * kinds.length)], yo: from.yo, eo: from.eo, ph: from.ph, sp: from.sp * 0.5,
      age: 0, grow: 0, dur: 9, pop: 0, dead: false, sx: 0, sy: 0, size: 1, vis: false });
  }
  function beginWave(n) {
    G.wave = n; G.waveLeft = 5 + 2 * n; G.phase = 'spawn'; G.spawnT = 2.5;
    G.banner = { text: `Vague ${n}`, sub: n === 1 ? 'Défends le ciel !' : n === 3 ? 'Des gros costauds arrivent' : 'Ça se corse…', t: 0, dur: 2.3 };
    waveEl.textContent = `Vague ${n}`; if (window.Jokes) Jokes.wave(n);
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
    const w = curW(), st = curStats();
    G.cd = G.rapid > 0 ? Math.min(st.delay * 0.4, 0.11) : st.delay; G.cdMax = G.cd; G.recoil = 1;
    el.fire.classList.remove('kick'); void el.fire.offsetWidth; el.fire.classList.add('kick');
    sfxFire();
    const o = origin(), D = dpr(), m = Math.min(W, H);
    for (let i = 0; i < st.n; i++) {
      const off = i - (st.n - 1) / 2, ax = W / 2 + off * st.spread * m * 1.8, ay = H / 2 + (Math.abs(off) * 0.25 - 0.1) * st.spread * m * (st.n > 1 ? 1 : 0);
      let best = null, bd = 1e9;
      for (const ox of G.ox) {
        if (!ox.vis || ox.dead) continue;
        const d = Math.hypot(ox.sx - ax, ox.sy - ay);
        if (d < Math.max(ox.size * 0.4, 30 * D) * st.aim && d < bd) { best = ox; bd = d; }
      }
      G.shots.push({ x0: o.x, y0: o.y, x1: best ? best.sx : ax, y1: best ? best.sy : ay, t: -i * 0.045, target: best, tm: rand(0, 6),
        dmg: st.dmg, splash: st.splash * m, chain: st.chain, size: st.size, pal: PAPER[w.paper], smoke: w.smoke });
    }
    G.flashes.push({ x: o.x, y: o.y, t: 0 });
    for (let i = 0; i < 7; i++) puff(o.x + rand(-10, 10) * D, o.y + rand(-10, 10) * D, rand(-90, 20) * D, rand(-90, -20) * D, 8 * D, rand(36, 60) * D, rand(0.7, 1.2), 0.5, w.smoke);
    G.shake = Math.max(G.shake, 0.25);
  }

  function killEnemy(ox, bomb) {
    ox.dead = true;
    const early = Math.round((1 - ox.grow) * 50), base = ox.tough ? 250 : ox.fast ? 150 : 100, pts = (base + early) * (G.dbl > 0 ? 3 : 1);
    G.kills++; G.score += pts; renderScore(true); if (window.Jokes && G.kills % 15 === 0) Jokes.streak();
    G.rings.push({ x: ox.sx, y: ox.sy, r1: ox.size * 0.9, t: 0, dur: 0.5, c: bomb ? '200,160,255' : '140,255,110' });
    if (!bomb) G.rings.push({ x: ox.sx, y: ox.sy, r1: ox.size * 0.55, t: 0, dur: 0.35, c: '255,255,255' });
    burst(ox.sx, ox.sy, bomb ? 16 : 34, ['#7be05a', '#c8ff9a', '#2f9e3d', '#e8ffd0', '#ffe27a'], 420);
    const D = dpr(); for (let i = 0; i < 5; i++) puff(ox.sx + rand(-12, 12) * D, ox.sy + rand(-12, 12) * D, rand(-60, 60) * D, rand(-70, -10) * D, 10 * D, rand(40, 80) * D, rand(0.8, 1.4), 0.55);
    G.texts.push({ x: ox.sx, y: ox.sy - ox.size * 0.4, t: 0, s: `+${pts}` });
    if (!bomb && Math.random() < 0.26) spawnBonus(ox);
  }
  function collect(b) {
    b.dead = true; const D = dpr(), col = BONUS[b.kind]; if (window.Jokes) Jokes.bonus(b.kind);
    G.rings.push({ x: b.sx, y: b.sy, r1: b.size * 2.2, t: 0, dur: 0.6, c: '255,255,255' });
    G.rings.push({ x: W / 2, y: H / 2, r1: Math.max(W, H) * 0.6, t: 0, dur: 0.8, c: '255,255,255' });
    burst(b.sx, b.sy, 40, [col[0], col[1], '#ffffff'], 520); sfxBonus(); G.hit = 1; G.shake = Math.max(G.shake, 0.7);
    const hex = col[0], rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(','); G.tintC = rgb; G.tintT = 1;
    const ban = (text, sub) => { G.banner = { text, sub, t: 0, dur: 1.8 }; };
    if (b.kind === 'heart') { G.lives = MAX_LIVES; renderLives(); ban('VIES COMPLÈTES', 'Tu repars de plus belle'); }
    else if (b.kind === 'slow') { G.slow = 10; ban('CHILL', 'Les feuilles sont au ralenti (10 s)'); }
    else if (b.kind === 'dbl') { G.dbl = 12; ban('SCORE ×3', 'Triple points pendant 12 s'); }
    else if (b.kind === 'rapid') { G.rapid = 9; G.cd = 0; ban('RAFALE', 'Tir ultra rapide (9 s)'); }
    else {
      ban('NUAGE GÉANT', 'Tout part en fumée !'); G.shake = 1.6; sfxBoom(1.3);
      G.rings.push({ x: W / 2, y: H / 2, r1: Math.max(W, H) * 0.8, t: 0, dur: 0.8, c: '200,160,255' });
      for (let i = 0; i < 14; i++) puff(rand(0, W), rand(H * 0.2, H), rand(-40, 40) * D, rand(-80, -20) * D, 20 * D, rand(80, 150) * D, rand(1.2, 2), 0.5);
      G.ox.forEach(o => { if (!o.dead && o.type === 'leaf' && o.vis) killEnemy(o, true); });
    }
  }
  // inflige des dégâts : renvoie 'kill', 'hurt' ou 'bonus'
  function dealDamage(ox, dmg) {
    if (ox.dead) return null;
    if (ox.type === 'bonus') { collect(ox); return 'bonus'; }
    if (ox.hp > dmg) {   // costaud : il encaisse
      ox.hp -= dmg; ox.hurt = 1;
      G.rings.push({ x: ox.sx, y: ox.sy, r1: ox.size * 0.6, t: 0, dur: 0.3, c: '255,230,120' });
      burst(ox.sx, ox.sy, 14, ['#ffe27a', '#ffffff', '#7be05a'], 300);
      G.texts.push({ x: ox.sx, y: ox.sy - ox.size * 0.4, t: 0, s: 'Encore !' }); return 'hurt';
    }
    killEnemy(ox, false); return 'kill';
  }
  function bolt(x0, y0, x1, y1) { G.arcs.push({ x0, y0, x1, y1, t: 0, sd: rand(0, 99) }); }
  function impact(shot) {
    const D = dpr(), ox = shot.target; let res = null, px = shot.x1, py = shot.y1;
    if (ox && !ox.dead) { px = ox.sx; py = ox.sy; res = dealDamage(ox, shot.dmg); }
    if (res === 'bonus') return;
    if (shot.splash > 0) {   // explosion : touche aussi les voisins
      G.rings.push({ x: px, y: py, r1: shot.splash, t: 0, dur: 0.45, c: '255,170,70' });
      burst(px, py, 18, ['#ffb02e', '#ff6a1a', '#fff3c4'], 360);
      for (const o of G.ox.slice()) { if (o !== ox && !o.dead && o.vis && o.type === 'leaf' && Math.hypot(o.sx - px, o.sy - py) < shot.splash + o.size * 0.3) { if (dealDamage(o, shot.dmg) === 'kill') res = res || 'kill'; } }
      if (!res) res = 'splash';
    }
    if (ox && res && shot.chain > 0) {   // l'éclair saute de feuille en feuille
      let cur = { x: px, y: py }; const hit = new Set([ox]);
      for (let j = 0; j < shot.chain; j++) {
        let nx = null, nd = Math.min(W, H) * 0.42;
        for (const o of G.ox) { if (o.dead || !o.vis || o.type !== 'leaf' || hit.has(o)) continue; const d = Math.hypot(o.sx - cur.x, o.sy - cur.y); if (d < nd) { nx = o; nd = d; } }
        if (!nx) break; hit.add(nx); bolt(cur.x, cur.y, nx.sx, nx.sy); cur = { x: nx.sx, y: nx.sy }; dealDamage(nx, shot.dmg);
      }
    }
    if (window.Jokes && G.mode === 'play') Jokes.shot(!!res);
    if (res === 'kill') { G.hit = 1; G.shake = 0.9; sfxBoom(); sfxPouf(); }
    else if (res === 'hurt') { G.hit = 1; G.shake = 0.6; sfxBoom(0.6); }
    else if (res === 'splash') { G.shake = 0.5; sfxBoom(0.7); }
    else {
      G.rings.push({ x: shot.x1, y: shot.y1, r1: 34 * D, t: 0, dur: 0.3, c: '120,210,255' });
      burst(shot.x1, shot.y1, 8, ['#aee6ff', '#ffffff'], 200);
      for (let i = 0; i < 3; i++) puff(shot.x1, shot.y1, rand(-40, 40) * D, rand(-40, 0) * D, 8 * D, rand(24, 40) * D, 0.9, 0.4, shot.smoke);
      sfxBoom(0.25);
    }
  }

  el.fire.addEventListener('pointerdown', e => { e.preventDefault(); G.holding = true; el.fire.classList.add('down'); fire(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.fire.addEventListener(ev, () => { G.holding = false; el.fire.classList.remove('down'); }));
  el.fire.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => { if (e.code === 'Space' && G.mode === 'play') { e.preventDefault(); fire(); } });

  /* ===================== Boucle ===================== */

  const stars = []; let nextStar = 1.5;
  function shootingStars(dt, clock) {
    const D = dpr();
    if (clock > nextStar) { nextStar = clock + rand(2.5, 6); const a = rand(0.35, 0.8), sp = rand(900, 1400) * D; stars.push({ x: rand(W * 0.1, W), y: rand(0, H * 0.45), vx: -Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: rand(0.5, 0.9), col: Math.random() < 0.5 ? '255,160,215' : '150,255,210' }); }
    for (let i = stars.length - 1; i >= 0; i--) {
      const q = stars[i]; q.age += dt; if (q.age > q.life) { stars.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt; const k = q.age / q.life, al = Math.sin(Math.PI * k), len = 0.16;
      const g = ctx.createLinearGradient(q.x, q.y, q.x - q.vx * len, q.y - q.vy * len); g.addColorStop(0, `rgba(255,255,255,${al})`); g.addColorStop(0.3, `rgba(${q.col},${al * 0.6})`); g.addColorStop(1, `rgba(${q.col},0)`);
      ctx.strokeStyle = g; ctx.lineWidth = 2.6 * D; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * len, q.y - q.vy * len); ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${al})`; ctx.beginPath(); ctx.arc(q.x, q.y, 2.6 * D, 0, TAU); ctx.fill();
    }
  }
  function frame(dt, clock) {
    const cw = sky.canvas.width, ch = sky.canvas.height;
    if (fx.width !== cw || fx.height !== ch) { fx.width = cw; fx.height = ch; }
    W = cw; H = ch; aspect = W / H; focal = sky.focal(); view = sky.viewMatrix();
    ctx.clearRect(0, 0, W, H);
    shootingStars(dt, clock);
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

    if (G.mode === 'ready') { G.readyT += dt; if (G.readyT > 1.5) { G.mode = 'play'; beginWave(1); } }
    if (G.mode === 'play') {
      if (G.holding) fire();
      G.slow = Math.max(0, G.slow - dt); G.dbl = Math.max(0, G.dbl - dt); G.rapid = Math.max(0, G.rapid - dt); renderEffects();
      const alive = G.ox.filter(o => !o.dead && o.type === 'leaf').length;
      if (G.phase === 'spawn') {
        G.spawnT -= dt;
        if (G.waveLeft > 0 && G.spawnT <= 0 && alive < Math.min(6, 1 + G.wave)) { spawnOx(); G.waveLeft--; G.spawnT = Math.max(0.8, 2.2 - 0.15 * G.wave); }
        if (G.waveLeft === 0 && alive === 0) {
          const b = 50 * G.wave * (G.dbl > 0 ? 3 : 1); G.score += b; renderScore(true); G.phase = 'clear'; G.clearT = 2.3;
          G.ox.forEach(o => { if (o.type === 'bonus') o.dead = true; });
          G.banner = { text: `Vague ${G.wave} terminée !`, sub: `Bonus +${b}`, t: 0, dur: 2.2 };
        }
      } else { G.clearT -= dt; if (G.clearT <= 0) beginWave(G.wave + 1); }
    }

    // ennemis et bonus
    const pxPerTan = focal * H / 2;
    G.lock = false;
    for (const o of G.ox) {
      o.pop = Math.min(1, o.pop + dt * 4); o.hurt = Math.max(0, (o.hurt || 0) - dt * 4);
      const bonus = o.type === 'bonus';
      o.age += dt * (!bonus && G.slow > 0 ? 0.15 : 1);
      if (!o.dead) { o.grow = Math.min(1, o.age / o.dur); }
      if (bonus && !o.dead && o.age >= o.dur) o.dead = true;
      const p = oxPos(o, clock), pr = project(dirOf(p.yaw, p.el));
      o.vis = false;
      if (!pr) continue;
      const pop = 0.4 + 0.6 * (1 - Math.pow(1 - o.pop, 3));
      o.size = bonus ? 0.125 * pop * pxPerTan / pr.z : 0.2 * (0.55 + 0.65 * o.grow) * pop * (o.k || 1) * pxPerTan / pr.z;
      o.sx = pr.x; o.sy = pr.y; o.vis = !o.dead;
      if (o.dead) continue;
      if (Math.hypot(o.sx - cx, o.sy - cy) < Math.max(o.size * (bonus ? 0.8 : 0.4), 30 * D) * (bonus ? 1 : curStats().aim)) G.lock = true;
      ctx.save(); ctx.translate(o.sx, o.sy);
      if (bonus) {
        ctx.globalAlpha = Math.min(1, o.pop * 1.5, (o.dur - o.age) * 2); ctx.scale(o.size, o.size); drawBonus(ctx, o.kind, clock + o.ph);
        ctx.restore(); continue;
      }
      ctx.globalAlpha = Math.min(1, o.pop * 1.5);
      if (o.tough) { const R = o.size * 0.64; ctx.strokeStyle = o.hp > 1 ? '#ffd84a' : 'rgba(255,216,74,.35)'; ctx.lineWidth = 3.5 * D; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke(); ctx.fillStyle = ctx.strokeStyle; for (let q = 0; q < 6; q++) { const an = q * Math.PI / 3 + clock; ctx.beginPath(); ctx.arc(Math.cos(an) * R, Math.sin(an) * R, 4 * D, 0, TAU); ctx.fill(); } }
      if (G.slow > 0) { ctx.fillStyle = 'rgba(80,190,255,.1)'; ctx.beginPath(); ctx.arc(0, 0, o.size * 0.6, 0, TAU); ctx.fill(); }
      ctx.scale(o.size, o.size); ctx.rotate(Math.sin(clock * 1.4 + o.ph) * 0.07);
      if (o.hurt > 0) ctx.translate(rand(-0.04, 0.04) * o.hurt, rand(-0.04, 0.04) * o.hurt);
      drawLeaf(ctx, clock + o.ph, o.grow);
      if (o.hurt > 0.3) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = o.hurt * 0.6; drawLeaf(ctx, clock + o.ph, o.grow); }
      ctx.restore();
      if (G.mode === 'play' && o.grow >= 1) {   // la feuille est arrivée : une vie en moins
        o.dead = true; G.lives--; G.red = 1; G.shake = 1.2; renderLives(); sfxBoom(1); if (window.Jokes && G.lives > 0) Jokes.hurt();
        G.rings.push({ x: o.sx, y: o.sy, r1: o.size * 1.1, t: 0, dur: 0.5, c: '255,80,70' });
        burst(o.sx, o.sy, 22, ['#ff5a3d', '#ffb199', '#ffffff'], 380);
        if (G.lives <= 0) gameOver();
      }
    }
    G.ox = G.ox.filter(o => !(o.dead && o.age > 0 && !o.vis && o.pop >= 1));

    // fumée (derrière le joint)
    drawSmoke(ctx, dt, D);

    // joints en vol
    for (let i = G.shots.length - 1; i >= 0; i--) {
      const s = G.shots[i]; s.t += dt / SHOT_TIME; s.tm += dt;
      if (s.t < 0) continue;
      const k = Math.min(1, s.t);
      if (s.target && !s.target.dead && s.target.vis) { s.x1 = s.target.sx; s.y1 = s.target.sy; }
      const pos = kk => { const e = Math.pow(kk, 0.85); return { x: s.x0 + (s.x1 - s.x0) * e, y: s.y0 + (s.y1 - s.y0) * e - Math.sin(Math.PI * kk) * 0.07 * H }; };
      const a = pos(k), b = pos(Math.min(1, k + 0.03)), dxv = b.x - a.x, dyv = b.y - a.y, dl = Math.hypot(dxv, dyv) || 1;
      const L = Math.min(W, H) * 0.3 * s.size * (1 - 0.55 * k);
      const B = drawJoint(ctx, a.x, a.y, dxv / dl, dyv / dl, L, s.tm, s.tm * 14, s.pal);
      for (let q = 0; q < 2; q++) puff(B.x + rand(-3, 3) * D, B.y + rand(-3, 3) * D, (-dxv / dl * 60 + rand(-25, 25)) * D, (-dyv / dl * 60 + rand(-25, 10)) * D, 5 * D, rand(22, 40) * D * (1 - 0.3 * k), rand(0.8, 1.3), 0.5, s.smoke);
      if (Math.random() < 0.5) G.parts.push({ x: B.x, y: B.y, vx: rand(-60, 60) * D, vy: rand(-70, 20) * D, age: 0, life: rand(0.25, 0.5), s: rand(2, 4) * D, c: Math.random() < 0.5 ? '#ffb02e' : '#ff6a1a' });
      if (k >= 1) { impact(s); G.shots.splice(i, 1); }
    }

    // éclairs (rebonds)
    for (let i = G.arcs.length - 1; i >= 0; i--) {
      const q = G.arcs[i]; q.t += dt / 0.28; if (q.t >= 1) { G.arcs.splice(i, 1); continue; }
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const [wd, col] of [[9, `rgba(120,255,120,${0.35 * (1 - q.t)})`], [3, `rgba(235,255,225,${1 - q.t})`]]) {
        ctx.strokeStyle = col; ctx.lineWidth = wd * D; ctx.beginPath(); ctx.moveTo(q.x0, q.y0);
        const n = 7, dx = q.x1 - q.x0, dy = q.y1 - q.y0, l = Math.hypot(dx, dy) || 1;
        for (let j = 1; j < n; j++) { const f = j / n, jit = (Math.sin(q.sd * 13 + j * 5.1 + Math.floor(q.t * 9) * 3.7) * 0.5) * 26 * D; ctx.lineTo(q.x0 + dx * f - dy / l * jit, q.y0 + dy * f + dx / l * jit); }
        ctx.lineTo(q.x1, q.y1); ctx.stroke();
      }
      ctx.restore();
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
      ctx.globalAlpha = Math.min(1, (1.1 - q.t) * 2); ctx.fillStyle = '#fff6b0'; ctx.strokeStyle = '#2a0f5e'; ctx.lineWidth = 5 * D; ctx.lineJoin = 'round';
      ctx.font = `900 ${25 * D}px ${UI}`; ctx.textAlign = 'center';
      const y = q.y - q.t * 70 * D; ctx.strokeText(q.s, q.x, y); ctx.fillText(q.s, q.x, y);
    }
    ctx.globalAlpha = 1;

    if (G.tintT > 0) { G.tintT = Math.max(0, G.tintT - dt * 2.2); ctx.fillStyle = `rgba(${G.tintC},${G.tintT * 0.3})`; ctx.fillRect(0, 0, W, H); }
    // bannière de vague
    if (G.banner) {
      const bn = G.banner; bn.t += dt; const k = bn.t / bn.dur;
      if (k >= 1) G.banner = null; else {
        const al = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1, pop = 1 + 0.22 * Math.max(0, 1 - k / 0.22), fs = Math.min(W, H) * 0.12;
        ctx.save(); ctx.globalAlpha = al; ctx.translate(cx, H * 0.37); ctx.scale(pop, pop); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ctx.font = `900 ${fs}px ${UI}`; const text = bn.text.toUpperCase(), tw = ctx.measureText(text).width, f = tw > W * 0.9 ? W * 0.9 / tw : 1; ctx.scale(f, f);
        for (let i = 7; i >= 1; i--) { ctx.fillStyle = '#2a0f5e'; ctx.fillText(text, 0, i * fs * 0.012 + fs * 0.01); }
        ctx.lineWidth = fs * 0.16; ctx.strokeStyle = '#2a0f5e'; ctx.strokeText(text, 0, 0);
        const g = ctx.createLinearGradient(-tw / 2, 0, tw / 2, 0); [['0', '#ff5fa8'], ['0.5', '#ffe14d'], ['1', '#4dffa0']].forEach(([o, col]) => g.addColorStop(+o, col));
        ctx.fillStyle = g; ctx.fillText(text, 0, 0);
        const hg = ctx.createLinearGradient(0, -fs * 0.5, 0, fs * 0.5); hg.addColorStop(0, 'rgba(255,255,255,.65)'); hg.addColorStop(0.5, 'rgba(255,255,255,0)'); ctx.fillStyle = hg; ctx.fillText(text, 0, 0);
        ctx.font = `800 ${fs * 0.34}px ${UI}`; ctx.lineWidth = fs * 0.09; ctx.strokeStyle = '#2a0f5e'; ctx.strokeText(bn.sub, 0, fs * 0.78); ctx.fillStyle = '#fff'; ctx.fillText(bn.sub, 0, fs * 0.78);
        ctx.restore();
      }
    }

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

  window.FluideGame = { addSeeds(n) { store.seeds += n; persist(); updateHomeInfo(); }, start, stop, fire, state: G, drawJoint, drawLeaf };  // pratique pour les essais
})();
