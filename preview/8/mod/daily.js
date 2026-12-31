// Today's challenge: one goal at one spot, the same all day, a new one every morning. Doing it on days in a row pays more. No drawing.
(function (root) {
  const nd = typeof module !== 'undefined', R = nd ? require('./rivals.js') : root.Foil.rivals, { min, max, floor, round } = Math;
  const has = (f, k) => (f.done && f.done[k] || 0), n0 = v => round(v).toLocaleString('en-US'), of = (v, m) => min(m, floor(v)) + ' of ' + m;
  const turns = (f, k) => has(f, k) + 2 * has(f, k + '2') + 3 * has(f, k + '3') + 4 * has(f, k + '4');      // a double counts as two
  // solo: just the ski. Easier ones come up as often as hard ones
  const LIST = [
    { text: 'Do 6 turns on one wave', ok: f => f.turns >= 6, v: f => f.turns, say: v => of(v, 6) },
    { text: 'Stay on one wave for 40 seconds', ok: f => f.time >= 40, secs: 40, v: f => f.time, say: v => floor(v) + ' s' },
    { text: 'Score 2,500 on one wave', ok: f => f.pts >= 2500, v: f => f.pts, say: n0 },
    { text: 'Reach a \u00d73 multiplier', ok: f => f.mult >= 3, v: f => f.mult, say: v => '\u00d7' + v },
    { text: 'Link 5 moves in one line', ok: f => f.linked >= 5, v: f => f.linked, say: v => of(v, 5) },
    { text: 'Hold one turn for 2.2 seconds', ok: f => f.longest >= 2.2, v: f => f.longest, say: v => v.toFixed(1) + ' s' },
    { text: 'Land a cutback', ok: f => has(f, 'cutback') + has(f, 'roundhouse') > 0 },
    { text: 'Land any air', ok: f => f.air > 0 },
    { text: 'Land 2 snaps on one wave', ok: f => has(f, 'snap') >= 2, v: f => has(f, 'snap'), say: v => of(v, 2) },
    { text: 'Bank a line worth 2,000', ok: f => f.bestLine >= 2000, v: f => f.bestLine, say: n0 },
    { text: 'Land 2 backflips on the jet ski', solo: true, ok: f => turns(f, 'flip') >= 2, now: f => of(turns(f, 'flip'), 2) },
    { text: 'Land 2 spins on the jet ski', solo: true, ok: f => turns(f, 'spin') >= 2, now: f => of(turns(f, 'spin'), 2) },
  ];
  const SPOTS = ['napali', 'peahi', 'nazare'], day = (d = new Date()) => floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  // every one of them comes up before any comes round again
  function today(n) { const L = LIST.length, lap = floor(n / L), r = R.dice('lap' + lap), a = LIST.map((_, i) => i); for (let i = L - 1; i > 0; i--) { const j = floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } if (lap) { const q = R.dice('lap' + (lap - 1)), b = LIST.map((_, i) => i); for (let i = L - 1; i > 0; i--) { const j = floor(q() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } if (b[L - 1] === a[0]) [a[0], a[1]] = [a[1], a[0]]; } const c = LIST[a[n - lap * L]]; return { ...c, day: n, spot: c.solo ? 'peahi' : SPOTS[R.hash('spot' + n) % 3] }; }
  const pay = streak => 200 + 50 * min(6, max(0, streak));
  const API = { today, day, pay, LIST };
  if (nd) module.exports = API; else (root.Foil = root.Foil || {}).daily = API;
})(typeof window !== 'undefined' ? window : globalThis);
