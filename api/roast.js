// Fonction Vercel : le commentateur sarcastique de 420 Strike.
// La clé reste côté serveur (variable d'environnement ANTHROPIC_API_KEY). Le client n'envoie que des chiffres et un type d'événement,
// jamais de texte libre : impossible de détourner le commentateur.
const MODEL = 'claude-haiku-5-5';
const EVENTS = {
  miss: 'Le joueur vient de rater son tir (il a tiré dans le vide).',
  hurt: 'Une feuille ennemie vient d’atteindre le joueur : il perd une vie.',
  streak: 'Le joueur enchaîne les tirs réussis, ce qui est une surprise.',
  wave: 'Une nouvelle vague de feuilles arrive.',
  over: 'La partie vient de se terminer, le joueur a perdu.',
  record: 'La partie est terminée et le joueur vient de battre son record.'
};
const SYSTEM = `Tu es la mascotte feuille du jeu mobile « 420 Strike » : un commentateur de match sarcastique, grande gueule, très piquant, avec beaucoup d’humour.
Tu commentes la partie en direct, en français, en tutoyant le joueur.
Règles strictes :
- UNE seule phrase, de 6 à 20 mots. Pas d’émoji, pas de guillemets, pas de hashtag, pas d’explication.
- Tu te moques UNIQUEMENT de la façon de jouer (tirs ratés, vies perdues, lenteur, chance…). Jamais de son physique, de ses origines, de son genre, de sa santé ou de sa vie privée.
- Pas d’insultes graves ni de vulgarité lourde. Le piquant vient de l’exagération, de la mauvaise foi et des comparaisons absurdes.
- Pas d’incitation à consommer de la drogue, pas de quantités, pas de conseils. L’univers est un clin d’œil cartoon (feuilles, nuages, chill), rien de plus.
- Si le joueur réussit, tu restes sarcastique : compliment suspicieux ou à contrecœur.
- Varie les formulations à chaque réponse.`;

const hits = new Map(); // limite grossière par IP (par instance, c'est un garde-fou)
const DAY = 24 * 3600 * 1000, MAX_PER_IP = 150;

const num = (v, lo, hi) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : 0; };

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.statusCode = 405; return res.end(JSON.stringify({ error: 'method' })); }
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) { res.statusCode = 503; return res.end(JSON.stringify({ error: 'no-key' })); }

  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim(), now = Date.now();
  const h = hits.get(ip); if (!h || now - h.t > DAY) hits.set(ip, { t: now, n: 1 }); else if (++h.n > MAX_PER_IP) { res.statusCode = 429; return res.end(JSON.stringify({ error: 'limit' })); }
  if (hits.size > 5000) hits.clear();

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || !EVENTS[b.event]) { res.statusCode = 400; return res.end(JSON.stringify({ error: 'event' })); }

  const wave = num(b.wave, 1, 99), score = num(b.score, 0, 9999999), lives = num(b.lives, 0, 3), acc = num(b.acc, 0, 100), missRun = num(b.missRun, 0, 99), hitRun = num(b.hitRun, 0, 99);
  const ctx = `${EVENTS[b.event]}\nContexte : vague ${wave}, score ${score}, vies restantes ${lives}/3, précision ${acc} %, tirs ratés d’affilée ${missRun}, tirs réussis d’affilée ${hitRun}.\nÉcris ta réplique.`;

  try {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: 90, temperature: 1, system: SYSTEM, messages: [{ role: 'user', content: ctx }] })
    });
    clearTimeout(to);
    if (!r.ok) { res.statusCode = 502; return res.end(JSON.stringify({ error: 'upstream', status: r.status })); }
    const j = await r.json();
    let text = ((j.content || []).find(c => c.type === 'text') || {}).text || '';
    text = text.replace(/[\r\n]+/g, ' ').replace(/["«»“”#]/g, '').trim();
    if (text.length > 160) text = text.slice(0, 160).replace(/\s+\S*$/, '…');
    if (!text) { res.statusCode = 502; return res.end(JSON.stringify({ error: 'empty' })); }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ text }));
  } catch (e) {
    res.statusCode = 504; return res.end(JSON.stringify({ error: 'timeout' }));
  }
};
