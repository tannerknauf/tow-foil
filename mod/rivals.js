// The other surfers, and the heats against them. No drawing. Their scores come from a seed, so a heat that is left and picked up again is the same heat.
(function (root) {
  const { max, min, round, sqrt, log, cos, PI, imul } = Math;

  // skill: how good, on top of the level of the contest. wild: how far their scores swing. at: where they are at home, or not
  // before / won / lost: what they say before a heat, when they beat you, and when you beat them
  const PEOPLE = [
    { id: 'dane', name: 'Dane Holloway', from: 'Santa Cruz', skill: 0.7, wild: 0.8, at: {}, line: 'Never falls. Never smiles much either.',
      before: ['Three waves. Try to keep up.', 'You again. Good.', 'I watched your last heat. Twice.'], won: ['Closer than I liked.', 'Go home, sleep, come back better.'], lost: ['That was a real heat. Well surfed.', 'Next one is mine.'] },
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
  // n scores for one of them. base: what a decent wave is worth at this level, out of 10
  function scores(id, spot, base, seed, n) {
    const p = who(id), r = dice(seed + id), out = [], mean = base + p.skill + (p.at[spot] || 0);
    for (let i = 0; i < n; i++) { const g = sqrt(-2 * log(max(1e-9, r()))) * cos(2 * PI * r()), fell = r() < 0.10 + 0.05 * p.wild; out.push(round(10 * min(9.9, max(0.3, fell ? mean * (0.15 + 0.35 * r()) : mean + 0.85 * p.wild * g))) / 10); }
    return out;
  }

  const two = a => { const s = a.slice().sort((x, y) => y - x); return round(10 * ((s[0] || 0) + (s[1] || 0))) / 10; }, top = a => a.length ? max(...a) : 0;
  // A heat. through: how many places are good enough. waves: his own scores, filled in as he rides
  function heat(o) { return { name: o.name, spot: o.spot, n: o.n || 3, through: o.through || 1, waves: (o.waves || []).slice(), foes: o.ids.map(id => ({ id, name: who(id).name, all: scores(id, o.spot, o.base, o.seed, o.n || 3) })) }; }
  const over = h => h.waves.length >= h.n;
  // They are always one wave ahead of him, so he knows what he needs before his last one
  const seen = h => min(h.n, h.waves.length + 1);
  function table(h) {
    const k = seen(h), rows = h.foes.map(f => { const s = f.all.slice(0, h.hold === f.id ? k - 1 : k);      // hold: he is still riding this one
      return { id: f.id, name: f.name, me: false, total: two(s), top: top(s), last: s[s.length - 1] }; });
    rows.push({ id: 'me', name: 'You', me: true, total: two(h.waves), top: top(h.waves), last: h.waves[h.waves.length - 1] });
    rows.sort((a, b) => b.total - a.total || b.top - a.top || (a.me ? -1 : 1)); rows.forEach((r, i) => { r.place = i + 1; }); return rows;
  }
  const place = h => table(h).find(r => r.me).place;
  // What the next wave has to score to be in the first `through`. 0: already there; Infinity: one wave is not enough
  function needs(h) {
    const t = table(h), me = t.find(r => r.me); if (me.place <= h.through) return 0; const bar = t.filter(r => !r.me)[h.through - 1].total, x = round(10 * (bar - me.top + 0.1)) / 10; return x > 10 ? Infinity : max(0.1, x);
  }
  const TH = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];
  // One line on where the heat stands, said as he sees it
  function story(h) {
    if (h.hold && !over(h)) return `${who(h.hold).name.split(' ')[0]} is on a wave.`; const said = h.news && h.news.n === h.waves.length && !over(h) ? `${who(h.news.id).name.split(' ')[0]} scored a ${h.news.v.toFixed(1)}. ` : ''; return said + stand(h, !!said);
  }
  function stand(h, said) {
    const t = table(h), me = t.find(r => r.me), left = h.n - h.waves.length, best = t.find(r => !r.me), goal = h.through > 1 ? 'top ' + h.through : 'the lead', x = needs(h), first = n => n.split(' ')[0];
    if (!left) return me.place === 1 ? (me.total > best.total ? `You beat ${first(best.name)} by ${(me.total - best.total).toFixed(1)}.` : `A tie with ${first(best.name)}, and yours was the better wave.`) : me.place <= h.through ? `${TH[me.place]}, and through.` : `${TH[me.place]}. ${(t.filter(r => !r.me)[h.through - 1].total - me.total).toFixed(1)} short.`;
    const last = left === 1 ? 'your last wave' : 'your next wave'; if (!h.waves.length) return said ? 'Your turn.' : `${first(best.name)} opens with a ${best.total.toFixed(1)}.`;
    const gap = (me.total - best.total).toFixed(1); if (!x) return me.place === 1 ? `${gap === '0.0' ? `Level with ${first(best.name)}, but your best wave is better.` : `You lead by ${gap}.`} ${left === 1 ? 'One wave left' : left + ' waves left'} for everyone.` : `${TH[me.place]}, and that is enough for now.`;
    return x === Infinity && left === 1 ? `${first(t.filter(r => !r.me)[h.through - 1].name)} is out of reach now. Go for your best wave of the day.` : x === Infinity ? `One wave cannot do it: you need two good ones for ${goal}.` : `You need a ${x.toFixed(1)} on ${last} for ${goal}.`;
  }
  const say = (id, when, seed) => { const a = who(id)[when]; return a[hash(seed + when) % a.length]; };
  const API = { PEOPLE, who, dice, hash, scores, heat, over, seen, table, place, needs, story, say, two, TH };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).rivals = API;
})(typeof window !== 'undefined' ? window : globalThis);
