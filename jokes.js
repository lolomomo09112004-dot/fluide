/* 420 Strike : blagues, citations et réactions de la mascotte, en bulles de BD.
   Tous les textes sont originaux. La carte apparaît à certains moments : accueil, entre les vagues,
   quand on perd une vie, quand on ramasse un bonus, en fin de partie, et à l'heure 4:20. */
(() => {
  'use strict';
  const G = window.FluideGame;
  if (!G) return;
  const $ = id => document.getElementById(id);
  const pick = (arr, k) => { const h = (pick.h = pick.h || {}); const l = h[k] || (h[k] = []); if (!l.length) { for (let i = 0; i < arr.length; i++) l.push(i); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } } return arr[l.pop()]; };

  /* ---------- contenu ---------- */
  const HOME = [
    'Avant 16h20, je ne réponds de rien. Après non plus, d’ailleurs.',
    'Ma plante a plus de projets que moi. Mais elle, au moins, elle grandit.',
    'Pourquoi la feuille ne stresse jamais ? Elle laisse tout pousser.',
    'Quel est le sport préféré d’une feuille ? Le roulé-boulé.',
    'Je ne procrastine pas : je fais de la photosynthèse de motivation.',
    'On ne dit pas « j’ai la flemme ». On dit « je suis en mode chill ».',
    'Ce qui se passe dans le nuage reste dans le nuage.',
    'Qu’est-ce qu’une feuille dit à un briquet ? « Fais pas ton allumé. »',
    'Il n’y a pas de mauvaise heure pour une pause. Mais il y en a une meilleure : 16h20.',
    'Mon cerveau a 47 onglets ouverts, dont « pourquoi les chips font du bruit ? ».',
    'La patience, c’est comme une plante : ça ne se presse pas, ça se cultive.',
    'J’ai voulu rester sérieux. Mon fou rire n’a pas été d’accord.',
    'Un bon fou rire, ça se partage. Les paquets de chips aussi.',
    'Le canapé m’a dit : « Reste. » Je suis resté.',
    'Le vrai luxe, c’est un après-midi sans notifications.',
    'Pourquoi les feuilles sont de bonnes amies ? Elles sont toujours bien entourées.',
    'Fais pousser des idées, pas du stress.',
    'Quand la vie te donne des graines, plante-les.',
    'Paix, amour et gros fou rire.',
    'Rien ne presse. Sauf l’heure du goûter.',
    'J’ai demandé conseil à ma plante. Elle m’a répondu : « Respire. »',
    'Qui sème le chill récolte la zénitude.',
    'Le secret d’un bon score ? Viser, respirer, et ne pas se prendre au sérieux.',
    'Les grandes idées arrivent toujours quand on n’a pas de stylo.',
    'Prends ton temps. La graine aussi.'
  ];
  const BONUS = {
    heart: ['Un petit cœur pour la route.', 'Câlin de la nature : vies au maximum !'],
    slow: ['Chill activé : tout passe au ralenti.', 'Même le temps fait une pause.', 'Doucement, doucement… tout est fluide.'],
    dbl: ['Score ×3 : la fête commence !', 'Les points tombent comme des confettis.'],
    rapid: ['Rafale ! Ça part dans tous les sens.', 'Les joints sont en pleine forme !'],
    bomb: ['BOUM ! Grand ménage de printemps.', 'Nuage géant : plus personne en vue.']
  };
  const TAGS = { home: ['Blague du jour', 'Citation zen', 'Sagesse de jardinier', 'Flash info 420'], bonus: ['Bonus !'], special: ['Il est 4:20 !'] };
  const SFXW = { home: ['POUF !', 'CHILL', 'ZEN', 'HAHA'], bonus: ['YEAH !', 'WOW'], special: ['4:20'] };

  /* ---------- réglage ---------- */
  let on = true; try { on = localStorage.getItem('fluide-jokes') !== '0'; } catch (e) { /* ignore */ }
  const panel = document.querySelector('#panel'), sw = panel && panel.querySelector('[data-key="jokes"]');
  if (sw) {
    sw.setAttribute('aria-checked', String(on));
    sw.addEventListener('click', () => {
      on = sw.getAttribute('aria-checked') !== 'true'; sw.setAttribute('aria-checked', String(on));
      try { localStorage.setItem('fluide-jokes', on ? '1' : '0'); } catch (e) { /* ignore */ }
      if (!on) hide();
    });
  }

  /* ---------- carte ---------- */
  const star = (() => { let d = ''; for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 30 : 46; d += (i ? 'L' : 'M') + (50 + Math.cos(a) * r).toFixed(1) + ' ' + (50 + Math.sin(a) * r * 0.82).toFixed(1); } return d + 'Z'; })();
  const cloud = '<svg viewBox="0 0 60 40" aria-hidden="true"><g fill="#6fe39a" stroke="#1a1330" stroke-width="3.2" stroke-linejoin="round"><circle cx="16" cy="25" r="11"/><circle cx="31" cy="17" r="13"/><circle cx="46" cy="25" r="11"/></g><g fill="#6fe39a"><rect x="14" y="22" width="34" height="13" rx="3"/></g><path d="M12 36h38" stroke="#1a1330" stroke-width="3.2" stroke-linecap="round"/><ellipse cx="27" cy="12" rx="5" ry="2.4" fill="#d6ffe6" transform="rotate(-20 27 12)"/></svg>';
  const card = document.createElement('div'); card.id = 'joke'; card.setAttribute('aria-live', 'polite');
  card.innerHTML = `<div class="jk"><div class="jsmoke">${cloud}${cloud}${cloud}</div>
    <div class="jav"><canvas width="192" height="192"></canvas></div>
    <div class="jb"><i class="jtag"></i><p></p><svg class="jsfx" viewBox="0 0 100 100" aria-hidden="true"><path d="${star}" fill="#ff5fa8" stroke="#1a1330" stroke-width="4" stroke-linejoin="round"/><text x="50" y="57" text-anchor="middle"></text></svg></div></div>`;
  document.body.appendChild(card);
  const avC = card.querySelector('canvas'), avX = avC.getContext('2d'), tagEl = card.querySelector('.jtag'), txtEl = card.querySelector('p'), sfxEl = card.querySelector('.jsfx text');

  let shownAt = 0, hideT = 0, talkUntil = 0, raf = 0, prio = 0, lastAt = -99, cur = null;
  const now = () => performance.now() / 1000;

  function drawAvatar(ms) {
    const t = ms / 1000, c = avX; c.clearRect(0, 0, 192, 192); c.save();
    c.beginPath(); c.arc(96, 96, 90, 0, Math.PI * 2); c.clip();
    const g = c.createLinearGradient(0, 0, 192, 192); g.addColorStop(0, cur && cur.kind === 'hurt' ? '#ff8a8a' : '#ff6fb5'); g.addColorStop(1, cur && cur.kind === 'hurt' ? '#ff5a5a' : '#2fdc86'); c.fillStyle = g; c.fillRect(0, 0, 192, 192);
    c.fillStyle = 'rgba(255,255,255,.2)'; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { c.beginPath(); c.arc(i * 34 + (j % 2) * 17 + 6, j * 34 + 6, 3.2, 0, Math.PI * 2); c.fill(); }
    const talking = t < talkUntil, mad = cur && cur.kind === 'hurt' ? 0.8 : 0.1;
    c.translate(96, 100 + Math.sin(t * 3) * 2); c.rotate(Math.sin(t * 2.4) * 0.05 + (talking ? Math.sin(t * 9) * 0.03 : 0)); c.scale(158, 158);
    G.drawLeaf(c, t, mad, talking && mad < 0.5);
    c.restore(); c.lineWidth = 7; c.strokeStyle = '#1a1330'; c.beginPath(); c.arc(96, 96, 88, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 3; c.strokeStyle = '#fff'; c.beginPath(); c.arc(96, 96, 83, 0.2, Math.PI * 0.62); c.stroke();
  }
  function loop(ms) { if (!card.classList.contains('in')) { raf = 0; return; } drawAvatar(ms); raf = requestAnimationFrame(loop); }

  function place(where) {
    card.dataset.where = where; card.style.bottom = '';
    if (where === 'home') {
      const p = $('play'), r = p && p.getBoundingClientRect();
      if (r && innerWidth < innerHeight * 1.25) card.style.bottom = Math.max(12, innerHeight - r.top + 14) + 'px';
    }
  }
  function hide() { clearTimeout(hideT); if (!card.classList.contains('in')) return; card.classList.remove('in'); card.classList.add('out'); cur = null; prio = 0; setTimeout(() => { if (!card.classList.contains('in')) card.classList.remove('out'); }, 420); }

  function show(kind, text, where, opts = {}) {
    if (!on || !text) return false;
    const p = opts.prio || 0, visible = card.classList.contains('in');
    if (visible && p <= prio) return false;
    clearTimeout(hideT);
    cur = { kind, where }; prio = p; place(where);
    const tags = TAGS[kind] || TAGS.home; tagEl.textContent = opts.tag || pick(tags, 'tag' + kind);
    const sf = opts.sfx || pick(SFXW[kind] || SFXW.home, 'sfx' + kind); sfxEl.textContent = sf; card.querySelector('.jsfx').style.display = sf ? '' : 'none';
    txtEl.innerHTML = '';
    text.split(' ').forEach((w, i) => { const s = document.createElement('span'); s.textContent = w + ' '; s.style.animationDelay = (0.18 + i * 0.07) + 's'; txtEl.appendChild(s); });
    card.dataset.kind = kind; card.classList.remove('out', 'in'); void card.offsetWidth; card.classList.add('in');
    const words = text.split(' ').length, dur = opts.dur || Math.min(8.5, Math.max(3.8, 1.9 + words * 0.3));
    talkUntil = now() + 0.2 + words * 0.07 + 0.3; shownAt = now(); lastAt = shownAt;
    hideT = setTimeout(hide, dur * 1000);
    if (!raf) raf = requestAnimationFrame(loop);
    return true;
  }

  /* ---------- accueil : une blague de temps en temps ---------- */
  const armory = $('armory'), isHome = () => document.body.classList.contains('home') && armory.hidden && panel.hidden;
  let homeNext = now() + 1.6, specialDone = false;
  function in420() { const d = new Date(), h = d.getHours(); return (h === 4 || h === 16) && d.getMinutes() >= 20; }
  function special() {
    let first = false, key = new Date().toDateString();
    try { first = localStorage.getItem('fluide-420') !== key; if (first) localStorage.setItem('fluide-420', key); } catch (e) { /* ignore */ }
    if (first && G.addSeeds) { G.addSeeds(100); return 'Il est 4:20 ! Heure officielle de la pause zen. Cadeau : +100 graines 🌱'; }
    return 'Il est 4:20 ! Profite bien de cette petite heure magique.';
  }
  setInterval(() => {
    const t = now();
    if (!isHome()) { if (cur && cur.where === 'home') hide(); return; }
    if (t < homeNext || card.classList.contains('in')) return;
    if (!specialDone && in420()) { specialDone = true; show('special', special(), 'home', { prio: 3, dur: 7.5 }); homeNext = t + 11; return; }
    show('home', pick(HOME, 'home'), 'home'); homeNext = t + 4.5 + Math.random() * 3;
  }, 400);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); });

  /* ---------- le commentateur sarcastique (IA) ---------- */
  // Phrases de secours, utilisées hors connexion, sans clé, ou si l'IA est trop lente.
  const ROAST = {
    miss: ['Tu as raté. Encore. C’est devenu ta spécialité.', 'Tu visais quoi ? Le plafond ?', 'Le viseur marche très bien, c’est la main qui a pris sa journée.', 'Tu tires dans le vide avec une conviction touchante.', 'Le ciel te remercie : il n’a rien senti.', 'Même une feuille immobile te résiste. Bravo.'],
    hurt: ['Une feuille t’a eu. Une FEUILLE.', 'Bravo, tu viens de te faire battre par un légume.', 'Elle est passée comme chez elle. Belle hospitalité.', 'Tes vies partent plus vite que ma patience.', 'Continue comme ça, elles vont finir par te demander ton numéro.'],
    streak: ['Tiens, tu touches quelque chose ! Note la date.', 'Série en cours. Profites-en, ça ne durera pas.', 'Hé, mais tu sais viser, en fait. Suspect.', 'Trois coups au but, la chance du débutant est de retour.'],
    wave: ['Nouvelle vague : les feuilles ont hâte de te voir échouer.', 'Vague suivante. Essaie d’être utile cette fois.', 'Allez, on repart. Je garde le popcorn.', 'Elles reviennent. Toi aussi, visiblement. Courage.'],
    over: ['Fin de partie. Les feuilles te remercient pour ta générosité.', 'C’est fini. Ne t’inquiète pas, personne n’a regardé. Sauf moi.', 'Score honorable… pour un échauffement.', 'Même mon pot de terre aurait tenu plus longtemps.'],
    record: ['Un record ?! Qui t’a aidé ?', 'Nouveau record. Je suis presque vexé, honnêtement.']
  };
  const SFX = { miss: ['RATÉ !', 'OUPS', 'LOL'], hurt: ['AÏE !', 'OUCH'], streak: ['TIENS ?', 'WOW'], wave: ['HOP !', 'ALLEZ'], over: ['GAME OVER', 'OUPS'], record: ['BRAVO ?'] };
  const S = { hits: 0, miss: 0, missRun: 0, hitRun: 0, kills: 0 };
  let lastCall = -99, inflight = false, aiDay = 0;
  try { const d = JSON.parse(localStorage.getItem('fluide-ai') || '{}'); aiDay = d.day === new Date().toDateString() ? d.n : 0; } catch (e) { /* ignore */ }
  const AI_MAX = 80, AI_COOLDOWN = 7;
  function aiCount() { aiDay++; try { localStorage.setItem('fluide-ai', JSON.stringify({ day: new Date().toDateString(), n: aiDay })); } catch (e) { /* ignore */ } }

  async function roast(event, o = {}) {
    if (!on || G.state.mode === 'off') return;
    const t = now(), urgent = event === 'over' || event === 'record', hurtE = event === 'hurt';
    if (!urgent && (t - lastCall < AI_COOLDOWN && !(hurtE && t - lastCall > 2.5))) return;
    if (inflight && !urgent) return;
    lastCall = t;
    const st = G.state, tot = S.hits + S.miss, ctx = { event, wave: st.wave, score: st.score, lives: st.lives, acc: tot ? Math.round(S.hits / tot * 100) : 0, missRun: S.missRun, hitRun: S.hitRun };
    const fallback = () => pick(ROAST[event] || ROAST.miss, 'r' + event);
    let text = null;
    if (aiDay < AI_MAX && navigator.onLine !== false) {
      inflight = true;
      try {
        const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 3500);
        const r = await fetch('/api/roast', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ctx), signal: ctl.signal });
        clearTimeout(to);
        if (r.ok) { const j = await r.json(); if (j && typeof j.text === 'string' && j.text.length > 3) { text = j.text; aiCount(); } }
      } catch (e) { /* réseau ou délai : phrase de secours */ }
      inflight = false;
    }
    if (!text) text = fallback();
    // la réplique doit encore avoir du sens : la partie doit être dans le même état
    if (G.state.mode === 'off' || (event !== 'over' && event !== 'record' && G.state.mode === 'over')) return;
    show(urgent ? (event === 'record' ? 'record' : 'over') : hurtE ? 'hurt' : 'roast', text, o.where || 'game', { prio: urgent ? 4 : hurtE ? 2 : 1, dur: urgent ? 8 : 4.2, tag: urgent ? (event === 'record' ? 'Record ?!' : 'Le mot de la fin') : 'Le commentateur', sfx: pick(SFX[event] || SFX.miss, 'sx' + event) });
  }

  window.Jokes = {
    reset() { S.hits = S.miss = S.missRun = S.hitRun = S.kills = 0; lastCall = now() + 3; hide(); },
    shot(hit) {
      if (hit) { S.hits++; S.hitRun++; S.missRun = 0; if (S.hitRun >= 5 && S.hitRun % 5 === 0) roast('streak'); }
      else { S.miss++; S.missRun++; S.hitRun = 0; if (S.missRun === 2 || (S.missRun > 2 && S.missRun % 3 === 0)) roast('miss'); }
    },
    wave(n) { if (n > 1) roast('wave'); },
    hurt() { roast('hurt'); },
    bonus(k) { if (now() - lastAt > 1.2) show('bonus', pick(BONUS[k] || BONUS.heart, 'b' + k), 'game', { prio: 1, dur: 3.2, sfx: k === 'bomb' ? 'BOUM !' : pick(SFXW.bonus, 'sfxb') }); },
    streak() { },
    over(isRecord) { setTimeout(() => { if (G.state.mode !== 'over') return; hide(); setTimeout(() => roast(isRecord ? 'record' : 'over', { where: 'over' }), 400); }, 700); },
    clear() { hide(); }
  };
  document.addEventListener('click', e => { if (e.target.closest('#play, #again, #menuHome, #armBtn, #overArm')) hide(); });
})();
