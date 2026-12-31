// The other surfers, and the heats against them. No drawing. Their scores come from a seed, so a heat that is left and picked up again is the same heat.
(function (root) {
  const { max, min, round, sqrt, log, cos, PI, imul } = Math;

  // skill: how good, on top of the level of the contest. wild: how far their scores swing. at: where they are at home, or not
  // before / won / lost: what they say before a heat, when they beat you, and when you beat them
  const PEOPLE = [
    { id: 'dane', name: 'Dane Holloway', from: 'Santa Cruz', skill: 0.7, wild: 0.8, at: {}, line: 'Never falls. Never smiles much either.',
      before: ['Clock is running. Try to keep up.', 'You again. Good.', 'I watched your last heat. Twice.'], won: ['Closer than I liked.', 'Go home, sleep, come back better.'], lost: ['That was a real heat. Well surfed.', 'Next one is mine.'] },
    { id: 'rui', name: 'Rui Tavares', from: 'Nazar\u00e9', skill: 0.3, wild: 1.1, at: { nazare: 1.1, napali: -0.5 }, line: 'Grew up under the cliff. Happiest when it is too big.',
      before: ['If it is big, I am happy.', 'My grandmother is watching from the cliff.'], won: ['She will be pleased.', 'The big ones listen to me.'], lost: ['You read it better today.', 'I will hear about this at dinner.'] },
    { id: 'teva', name: 'Teva Marin', from: 'Tahiti', skill: 0.4, wild: 1.0, at: { peahi: 0.7 }, line: 'Smooth in anything hollow.',
      before: ['Nice morning for it.', 'Save me one good wave.'], won: ['The wave did most of it.', 'Good heat. Coffee?'], lost: ['Beautiful. I would have scored it higher.', 'You found the good one.'] },
    { id: 'maya', name: 'Maya Okafor', from: 'Cape Town', skill: 0.3, wild: 1.8, at: { nazare: 0.3 }, line: 'Goes for everything. Lands about half of it.',
      before: ['I am going to try something.', 'No plan. Best plan.'], won: ['It worked!', 'I cannot believe that stuck.'], lost: ['Worth it.', 'I had fun. Did you have fun?'] },
    { id: 'jonah', name: 'Jonah Pike', from: 'Margaret River', skill: 0, wild: 1.5, at: { nazare: 0.4 }, line: 'All or nothing, mostly on purpose.',
      before: ['Biggest wave wins, yeah?', 'My board is held together with tape.'], won: ['Did not see that coming.', 'The tape held!'], lost: ['Fair enough.', 'The tape did not hold.'] },
    { id: 'luz', name: 'Luz Herrera', from: 'Pichilemu', skill: 0.1, wild: 0.6, at: { napali: 0.3 }, line: 'Two good waves, every heat, like clockwork.',
      before: ['Two good ones. That is all it takes.', 'I counted the sets already.'], won: ['As planned.', 'Patience pays.'], lost: ['You were patient. I noticed.', 'I will count again.'] },
    { id: 'iker', name: 'Iker Soto', from: 'Zarautz', skill: -0.2, wild: 0.9, at: { napali: 0.8, nazare: -0.4 }, line: 'The best turns on tour when the waves are small.',
      before: ['I hope it stays clean.', 'Watch the turns.'], won: ['Turns win heats.', 'Clean waves, clean scores.'], lost: ['Those were better turns than mine.', 'I need a new fin.'] },
  ];
  const who = id => PEOPLE.find(p => p.id === id);

  const hash = s => { let h = 2166136261; for (const c of String(s)) h = imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  function dice(seed) { let a = hash(seed); return () => { a = a + 0x6D2B79F5 | 0; let t = imul(a ^ a >>> 15, 1 | a); t = t + imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // n scores for one of them, judged like his: a fall is a low score. base: what a decent wave is worth at this level, out of 10
  function scores(id, spot, base, seed, n) {
    const p = who(id), r = dice(seed + id), out = [], mean = base + p.skill + (p.at[spot] || 0);
    for (let i = 0; i < n; i++) { const g = sqrt(-2 * log(max(1e-9, r()))) * cos(2 * PI * r()), fell = r() < 0.14 + 0.08 * p.wild, u = r(); out.push(round(10 * (fell ? min(2.8, 0.4 + 0.27 * mean + 0.7 * u) : min(9.7, max(0.8, mean + 0.75 * p.wild * g)))) / 10); }
    return out;
  }

  const two = a => { const s = a.slice().sort((x, y) => y - x); return round(10 * ((s[0] || 0) + (s[1] || 0))) / 10; }, top = a => a.length ? max(...a) : 0;
  // A heat runs on a clock: as many waves as he can fit in, and the best two count. A wave he has let go on before the hooter still counts.
  // through: how many places are good enough. time: seconds gone. Everyone else rides three, spread over the heat.
  // How long: tested with real pick-ups, so that two waves fit, and a third if he is quick. Nazar\u00e9 breaks further out, so it gets longer.
  const LEN = { napali: 150, peahi: 150, nazare: 180 };
  function heat(o) {
    const len = o.len || LEN[o.spot] || 150, foes = o.ids.map(id => { const r = dice(o.seed + id + 'at'); return { id, name: who(id).name, all: scores(id, o.spot, o.base, o.seed, 3), at: [0.08 + 0.2 * r(), 0.38 + 0.2 * r(), 0.72 + 0.24 * r()].map(v => v * len) }; });
    return { name: o.name, spot: o.spot, len, time: min(len, o.time || 0), through: o.through || 1, waves: (o.waves || []).slice(), foes, done: false, hold: null, news: null };
  }
  const over = h => h.done, late = h => h.time >= h.len;
  const mine = (h, f, k) => !!h.hold && h.hold.id === f.id && h.hold.k === k;      // hold: the wave one of them is riding right now
  const shown = (h, f) => f.all.filter((v, k) => f.at[k] <= h.time && !mine(h, f, k));
  // The next score to come in from the others: {f, k, at}
  function coming(h) { let best = null; for (const f of h.foes) f.at.forEach((at, k) => { if (at > h.time && (!best || at < best.at)) best = { f, k, at }; }); return best; }
  // The clock. Returns 'end' as it runs out, 'in' when a score has just come in, or nothing
  function tick(h, dt) {
    if (h.done || late(h)) return ''; const was = h.time; h.time = min(h.len, h.time + dt); let hit = '';
    for (const f of h.foes) f.at.forEach((at, k) => { if (at > was && at <= h.time && !mine(h, f, k)) { h.news = { id: f.id, v: f.all[k], t: h.time }; hit = 'in'; } }); return late(h) ? 'end' : hit;
  }
  function settle(h) { h.time = h.len; h.hold = null; h.done = true; return h; }      // the heat is finished and every score is in
  function table(h) {
    const rows = h.foes.map(f => { const s = shown(h, f); return { id: f.id, name: f.name, me: false, total: two(s), top: top(s) }; });
    rows.push({ id: 'me', name: 'You', me: true, total: two(h.waves), top: top(h.waves) });
    rows.sort((a, b) => b.total - a.total || b.top - a.top || (a.me ? -1 : 1)); rows.forEach((r, i) => { r.place = i + 1; }); return rows;
  }
  const place = h => table(h).find(r => r.me).place;
  // What the next wave has to score to be in the first `through`. 0: already there; Infinity: one wave is not enough
  function needs(h) {
    const t = table(h), me = t.find(r => r.me); if (me.place <= h.through) return 0; const bar = t.filter(r => !r.me)[h.through - 1].total, x = round(10 * (bar - me.top + 0.1)) / 10; return x > 10 ? Infinity : max(0.1, x);
  }
  const TH = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'], first = n => n.split(' ')[0];
  // One line on where the heat stands, said as he sees it
  function story(h) {
    if (!h.done) { if (h.hold) return `${first(who(h.hold.id).name)} is on a wave.`; const n = h.news; return (n && h.time - n.t < 9 ? `${first(who(n.id).name)} scored a ${n.v.toFixed(1)}. ` : '') + stand(h); } return stand(h);
  }
  function stand(h) {
    const t = table(h), me = t.find(r => r.me), best = t.find(r => !r.me), bar = t.filter(r => !r.me)[h.through - 1], goal = h.through > 1 ? 'top ' + h.through : 'the lead', x = needs(h), gap = (me.total - best.total).toFixed(1);
    if (h.done) return me.place === 1 ? (gap !== '0.0' ? `You beat ${first(best.name)} by ${gap}.` : `A tie with ${first(best.name)}, and yours was the better wave.`) : me.place <= h.through ? `${TH[me.place]}, and through.` : `${TH[me.place]}. ${(bar.total - me.total).toFixed(1)} short.`;
    if (!h.waves.length) return 'Two good waves win a heat.';
    if (!x) return me.place === 1 ? gap === '0.0' ? `Level with ${first(best.name)}, but your best wave is better.` : `You lead by ${gap}.` : `${TH[me.place]}, and that is enough for now.`;
    return x === Infinity ? `You need two good waves for ${goal}.` : `You need a ${x.toFixed(1)} for ${goal}.`;
  }
  const say = (id, when, seed) => { const a = who(id)[when]; return a[hash(seed + when) % a.length]; };
  const API = { PEOPLE, LEN, who, dice, hash, scores, heat, over, late, coming, tick, settle, table, place, needs, story, say, two, TH };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).rivals = API;
})(typeof window !== 'undefined' ? window : globalThis);
