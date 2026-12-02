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
  const WAVE = [
    'Beau tir ! La récolte est bonne.', 'Respire un coup, puis on repart.', 'Ça pousse vite par ici, hein ?',
    'Chaque feuille touchée, une pensée zen de plus.', 'Le calme avant la prochaine vague… profites-en.',
    'Tu gères ça comme un vrai jardinier.', 'Reste cool, vise bien, souris.', 'Vague après vague, tu deviens une légende du jardin.',
    'Un petit nuage de félicitations pour toi !'
  ];
  const HURT = [
    'Aïe ! Une feuille a filé à travers.', 'Oups… on respire et on se reprend.', 'Pas grave, ça repousse.',
    'Ça pique un peu, non ?', 'Ne lâche rien, la prochaine sera pour toi.', 'Tranquille. Enfin, un peu moins tranquille là.'
  ];
  const BONUS = {
    heart: ['Un petit cœur pour la route.', 'Câlin de la nature : vies au maximum !'],
    slow: ['Chill activé : tout passe au ralenti.', 'Même le temps fait une pause.', 'Doucement, doucement… tout est fluide.'],
    dbl: ['Score ×3 : la fête commence !', 'Les points tombent comme des confettis.'],
    rapid: ['Rafale ! Ça part dans tous les sens.', 'Les joints sont en pleine forme !'],
    bomb: ['BOUM ! Grand ménage de printemps.', 'Nuage géant : plus personne en vue.']
  };
  const STREAK = ['Enchaînement de maître zen !', 'Tu es en feu… enfin, en nuage.', 'Aucune feuille ne te résiste.'];
  const OVER = [
    'Pas de souci, on se refait une session.', 'La graine est plantée, la prochaine sera la bonne.', 'Perdre un peu, c’est pousser un peu plus.',
    'Même les meilleurs jardiniers ont de mauvaises récoltes.', 'Respire. Bois de l’eau. Rejoue.', 'Quelques graines pour l’arsenal et ça repart.'
  ];
  const TAGS = { home: ['Blague du jour', 'Citation zen', 'Sagesse de jardinier', 'Flash info 420'], wave: ['Zen attitude'], hurt: ['Aïe !'], bonus: ['Bonus !'], streak: ['Quel talent !'], over: ['Le mot de la fin'], record: ['Record !'], special: ['Il est 4:20 !'] };
  const SFXW = { home: ['POUF !', 'CHILL', 'ZEN', 'HAHA'], wave: ['YEAH !', 'ZEN'], hurt: ['AÏE !', 'OUPS'], bonus: ['YEAH !', 'WOW'], bomb: ['BOUM !'], streak: ['WOW'], over: ['OUPS'], record: ['BRAVO'], special: ['4:20'] };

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

  /* ---------- événements du jeu ---------- */
  const gameGap = 5.5;
  window.Jokes = {
    wave(n) { if (n > 1 && now() - lastAt > 1.5) show('wave', pick(WAVE, 'wave'), 'game'); },
    hurt() { if (now() - shownAt > 2.5 || !card.classList.contains('in')) show('hurt', pick(HURT, 'hurt'), 'game', { prio: 2, dur: 3.4 }); },
    bonus(k) { if (now() - lastAt > 1.2) show('bonus', pick(BONUS[k] || BONUS.heart, 'b' + k), 'game', { prio: 1, dur: 3.6, sfx: k === 'bomb' ? 'BOUM !' : pick(SFXW.bonus, 'sfxb') }); },
    streak() { if (now() - lastAt > gameGap) show('streak', pick(STREAK, 'streak'), 'game', { dur: 3.4 }); },
    over(isRecord, seedsHint) { setTimeout(() => { if (G.state.mode !== 'over') return; hide(); setTimeout(() => show(isRecord ? 'record' : 'over', isRecord ? 'Nouveau record ! Les étoiles applaudissent.' : pick(OVER, 'over'), 'over', { prio: 4, dur: 8 }), 450); }, 700); },
    clear() { hide(); }
  };
  document.addEventListener('click', e => { if (e.target.closest('#play, #again, #menuHome, #armBtn, #overArm')) hide(); });
})();
