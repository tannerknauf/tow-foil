// The judges. One wave, out of ten, on the five things the WSL looks for: commitment and difficulty, progressive moves, linking big moves,
// variety, and speed, power and flow. How it ends decides how much of that he keeps. No drawing.
(function (root) {
  const { min, max, round, pow } = Math, clamp = (v, a, b) => min(b, max(a, v));
  // hard: how hard the move is, done as well as it can be. new: how progressive it is
  const MOVES = {
    bottom: { hard: 0.16, fresh: 0 }, top: { hard: 0.34, fresh: 0 }, snap: { hard: 0.66, fresh: 0.15 }, cutback: { hard: 0.62, fresh: 0.1 }, roundhouse: { hard: 0.84, fresh: 0.2 },
    tip: { hard: 0.72, fresh: 0.4 }, barrel: { hard: 1, fresh: 0.7 }, air: { hard: 0.74, fresh: 0.6 }, spin: { hard: 1, fresh: 1 }, backflip: { hard: 1, fresh: 1 },
  };
  const MAJOR = ['snap', 'cutback', 'roundhouse', 'tip', 'barrel', 'air', 'spin', 'backflip'];
  const PART = { hard: 'Difficulty', fresh: 'Progression', link: 'Combinations', kinds: 'Variety', flow: 'Speed, power and flow' }, WEIGHT = { hard: 0.32, fresh: 0.12, link: 0.20, kinds: 0.14, flow: 0.22 };
  const WORDS = [[8, 'excellent'], [6, 'good'], [4, 'average'], [2, 'fair'], [0, 'poor']], word = v => WORDS.find(w => v >= w[0])[1];
  const FALL = 3, SANK = 3.9;                                       // the most a wave can score if he falls, or if he just runs out of speed and sinks

  // moves: [{id, q, line}] in order, q 0 to 1 for how well it was done, line: which linked run it belonged to
  // o: {time, speed: average against a good speed, power: average lean in his turns 0 to 1, busy: share of the ride spent doing something, size: height of the wave against the usual one}
  function parts(moves, o) {
    const v = moves.map(m => ({ ...m, d: MOVES[m.id].hard * (0.45 + 0.55 * m.q) })), seen = {};
    // the best three count most, and a repeat of the same move is worth less each time
    const best = v.slice().sort((a, b) => b.d - a.d).map(m => { const n = seen[m.id] = (seen[m.id] || 0) + 1; return m.d * pow(0.72, n - 1); }).sort((a, b) => b - a);
    const hard = 0.42 * (best[0] || 0) + 0.26 * (best[1] || 0) + 0.18 * (best[2] || 0) + 0.14 * (best[3] || 0);
    const fresh = v.reduce((a, m) => max(a, MOVES[m.id].fresh * (0.4 + 0.6 * m.q)), 0);
    const runs = {}; for (const m of v) if (MAJOR.includes(m.id)) { const r = runs[m.line] = runs[m.line] || { n: 0, ids: {} }; r.ids[m.id] = (r.ids[m.id] || 0) + 1; r.n += pow(0.6, r.ids[m.id] - 1) * (0.5 + 0.5 * m.q); }
    const link = min(1, Object.values(runs).reduce((a, r) => max(a, r.n), 0) / 4.5), kinds = min(1, MAJOR.filter(id => v.some(m => m.id === id && m.q > 0.2)).length / 5);
    const flow = (0.45 * clamp((o.speed - 0.72) / 0.50, 0, 1) + 0.55 * clamp(o.power, 0, 1)) * clamp(0.15 + o.busy / 0.62, 0, 1);      // fast and hard, and no long gaps with nothing happening
    return { hard, fresh, link, kinds, flow };
  }
  // What the surfing was worth, before the ending: 0 to 10
  function worth(moves, o) {
    const p = parts(moves, o); let e = 0; for (const k in WEIGHT) e += WEIGHT[k] * p[k];
    const long = clamp(0.35 + o.time / 34, 0.35, 1), size = clamp(0.80 + 0.20 * o.size, 0.86, 1.04);      // a longer ride on a bigger wave has shown more
    return { p, v: 10 * clamp(pow(e, 1.12) * long * size, 0, 1) };
  }
  // how: 'clean' (tidy 0 to 1), 'sank' or 'fell'
  function score(moves, o, how, tidy) {
    const w = worth(moves, o), v = w.v; let s = how === 'clean' ? v * (0.86 + 0.14 * (tidy === undefined ? 1 : tidy)) + 0.4 * min(1, o.time / 12) : how === 'sank' ? min(SANK, 0.62 * v) : min(FALL, v, 0.45 + 0.27 * v);
    s = round(10 * clamp(s, 0.1, 10)) / 10; const low = w.p.hard < 0.4 ? 'hard' : Object.keys(WEIGHT).sort((a, b) => w.p[a] - w.p[b])[0]; return { score: s, clean: round(10 * clamp(v + 0.4 * min(1, o.time / 12), 0.1, 10)) / 10, parts: w.p, low, word: word(s) };
  }
  // what would have scored more
  const HINT = { hard: 'Judges want a harder move: a snap under the crest or a full cutback.', fresh: 'Judges want something bolder: a tip-out carve or some air.', link: 'Judges want big moves back to back, with no gap between them.', kinds: 'Judges want variety: mix in a different big move.', flow: 'Judges want more speed and lean, and no quiet stretches.' };
  // the five, in a word each, for the card after a wave. low: the one that held the score back
  const SHORT = { hard: 'Difficulty', fresh: 'Boldness', link: 'Linking', kinds: 'Variety', flow: 'Flow' }, five = j => Object.keys(SHORT).map(k => ({ name: SHORT[k], v: j.parts[k], low: k === j.low }));
  const API = { HINT, five, score, worth, parts, word, MOVES, MAJOR, PART, WEIGHT, FALL, SANK };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).judge = API;
})(typeof window !== 'undefined' ? window : globalThis);
