// One short teaching line at a time. create() -> { update(g, push, dt) -> {text, tone} | null, reset() }
(function (root) {
  const P = typeof module !== 'undefined' ? require('../physics.js') : root.Phys;
  const MIN = 1.6, WARN_MIN = 1.2;                 // shortest time a line stays; a newer warning may cut in sooner
  const fin = (v, d) => Number.isFinite(v) ? v : d;

  // Each rule: [id, tone, test(c, on), text or fn(c), options]. First match wins, so order is priority.
  // `on` is true while that line is showing: tests use a looser limit then, so lines do not flicker.
  // Options: max = seconds on screen each time, once = show once per run, basic = drops out as a ride gets longer.
  const mph = v => Math.round(v * P.MPH), SLOW = () => mph(P.BAND[0]) + 2, FAST = () => mph(P.BAND[1]), MATCH = () => mph(P.W.C);
  const STRESS = {
    pull: 'Too much gas: ease off, he is getting yanked', turn: 'Turning too hard: straighten up',
    slow: 'Too slow: add gas or he sinks', fast: 'Too fast: ease off the gas',
    bump: 'Bumpy: slow down a little', foam: 'Whitewater! Steer him out of it',
  };
  // Already putting it right? Then say so instead of asking for more of the same.
  function stress(c) {
    if (c.stress === 'fast' && c.acc < -0.6) return 'Good, he is slowing down';
    if (c.stress === 'slow' && c.acc > 0.6) return 'Good, he is picking up speed';
    if (c.stress === 'bump' && c.skiV < 8.4) return 'Bumpy: hold this speed and let him settle';
    return STRESS[c.stress];
  }
  // In a tow, c.S is how far he is ahead of the wave to go for: this one, or the next one back once this one is missed.
  const TOW = [
    ['stress', 'warn', (c, on) => c.stress && c.hold < (c.stress === 'bump' && c.upT < 2 ? 0.7 : on ? 0.97 : 0.9), stress],
    ['foam', 'warn', (c, on) => c.foamSoon > (on ? 0.06 : 0.09), c => 'Whitewater coming: steer ' + c.out],
    ['gas', 'info', (c, on) => !c.up && c.skiV < (on ? 1.6 : 1), 'Tap ↑ to ease the throttle on'],
    ['build', 'info', (c, on) => !c.up && c.skiV < P.BAND[0] * (on ? 0.95 : 0.87), 'Good. Build speed slowly'],
    ['lift', 'info', c => !c.up, () => 'Hold ' + Math.ceil(P.BAND[0] * P.MPH) + ' to ' + Math.floor(P.BAND[1] * P.MPH) + ' mph and he will lift'],
    ['go', 'go', (c, on) => c.push >= (on ? 0.8 : 1) && c.zp > (on ? -155 : -150) && c.zp < 215 && c.s - 2 * Math.max(0, c.close) > (on ? 0 : 2.8) && c.close < (on ? 2.2 : 1.5) && c.foam < 0.05 && c.d < 60 && (c.zp < -65 || c.d > (on ? 12 : 15)), c => c.zp > -85 && c.zp < -60 && c.d < 15 ? 'Last chance! Space to let go' : 'Wave has him. Space to let go'],
    ['peak', 'warn', (c, on) => c.up && c.zp > -65 && c.zp < 0 && c.d < (on ? 16 : 14) && c.s > 0 && c.s < 25, c => 'Too close to the peak: steer ' + c.out],
    ['near', 'info', (c, on) => c.S > 2 && c.S < (on ? 13 : 10.5) + 2.4 * c.close && c.close > (on ? 0.5 : 1.2), () => 'Here it comes. Speed up to ' + MATCH() + ' mph to match it'],
    ['fly', 'info', () => true, 'He is flying. Hold this speed', { max: 2, once: true }],
    ['done', 'info', (c, on) => c.zp > (on ? 205 : 215), 'This wave is fading. Tow on to the next one'],
    ['missed', 'info', (c, on) => c.S > 45 && c.close < (on ? 1.6 : 1.2), () => 'Missed that one. Slow to ' + SLOW() + ' mph for the next wave', { max: 3.5, once: true }],
    ['round', 'info', (c, on) => c.S > 14 && c.S < (on ? 60 : 55) && c.zA > -45 && c.zA < 230 && (on ? c.dP < 14 : c.dA < 6), c => 'Steer ' + c.out + ' round the whitewater. Hold ' + SLOW() + ' mph'],
    ['wide', 'info', (c, on) => c.S > 14 ? c.zA > -200 && c.dA > (on ? 45 : 60) : c.zp > -200 && c.d > (on ? 38 : 48), c => 'Too wide: steer ' + c.back + ' toward the peak'],
    ['drift', 'info', (c, on) => c.S > (on ? 8.5 : 11) && c.S < (on ? 17 : 16) && c.close < (on ? 1.1 : 0.7), 'A little ahead of it: ease back to 15 mph'],
    ['ahead', 'info', (c, on) => c.S > 14 && (c.S - 12) / Math.max(c.close, 0.05) > (on ? 6 : 8) && c.close < (on ? 1.5 : 0.7), () => 'Ahead of the wave: slow to ' + SLOW() + ' mph and let it catch up'],
    ['coming', 'info', (c, on) => c.S > (on ? 11 : 13), () => 'A wave is coming up behind. Hold ' + SLOW() + ' mph'],
    ['gain', 'info', (c, on) => c.s < (on ? 4.5 : 3) && c.close < (on ? -0.4 : -0.7), 'Catching the wave. Hold this speed'],
    ['behind', 'info', (c, on) => c.s < (on ? 4.5 : 3), () => 'Behind the wave: speed up to ' + FAST() + ' mph'],
    ['match', 'info', c => c.zp <= -120, () => 'Right spot. Stay at ' + MATCH() + ' mph while it builds'],
    ['stand', 'info', () => true, () => 'Stay at ' + MATCH() + ' mph, close to the peak'],
  ];
  const RIDE = [
    ['rfoam', 'warn', (c, on) => c.foam > (on ? 0.04 : 0.12), c => 'Whitewater! Steer out ' + c.out],
    ['rise', 'warn', (c, on) => c.clrSoon > (on ? 0.56 : 0.66), 'Rising: lean forward'],
    ['sink', 'warn', (c, on) => c.t > 1 && c.V > (on ? 4 : 4.4) && c.clrSoon < (on ? 0.26 : 0.15), 'Sinking: lean back'],
    ['rsoon', 'warn', (c, on) => c.foamSoon > (on ? 0.1 : 0.25), c => 'Foam is close: turn ' + c.out],
    ['first', 'info', c => c.t < 1.7, 'Finger in the middle. Make tiny moves', { max: 1.7, once: true }],
    ['end', 'info', c => c.zp > 235, 'The wave is fading. Glide as far as you can', { max: 4, once: true }],
    ['stall', 'warn', (c, on) => c.t > 1 && c.V < (on ? 4.6 : 4.2), 'Losing speed: get back to the steep part', { max: 3 }],
    ['off', 'info', (c, on) => c.push < (on ? 0.85 : 0.6) && c.s < (on ? 2 : 0.5), 'Wave is passing you: lean forward for speed', { basic: true }],
    ['far', 'info', (c, on) => c.push < (on ? 0.85 : 0.65) && (c.zp < -55 || c.d > (on ? 14 : 18)) && (c.s > (on ? 11 : 14) || c.d > (on ? 45 : 60)), c => c.zp < -55 && c.d < 38 ? 'Too far ahead: let the wave catch you' : 'Too far ahead: turn back toward the foam', { basic: true }],
    ['along', 'info', (c, on) => c.zp > -160 && c.zp < 215 && c.d < (on ? 22 : 16) && c.across < (on ? 0.5 : 0.35), c => c.zp < -45 && c.d < 14 ? 'Now turn along the wave, left or right' : 'Turn ' + c.out + ' along the wave, away from the foam', { basic: true }],
    ['nice', 'info', c => c.t > 5 && c.push > 0.9, 'That is it. Stay just ahead of the foam', { max: 2.4, once: true }],
  ];

  function look(g, push, m) {                       // everything the rules need, with safe fallbacks
    const r = g.rider, k = g.ski, p = P.parts(r.x, r.z, g.t), X = P.W.XP, K = P.W.k;
    const xm = r.x - X * Math.floor((r.x + X / 2) / X), sgn = xm >= 0 ? 1 : -1;   // which side of the peak he is on
    const who = g.mode === 'tow' ? k : r;           // left and right as the player sees them: +x is left when heading out along +z
    const left = sgn * Math.cos(who.psi) >= 0;
    let soon = 0;                                   // whitewater he will meet if nothing changes
    for (const a of g.mode === 'tow' ? [0.8, 1.6, 2.4] : [0.7, 1.4]) soon = Math.max(soon, P.foam(r.x + r.vx * a, r.z + r.vz * a, g.t + a));
    // the wave to go for, and where it will be on the reef when it reaches him
    const close = P.W.C - fin(r.vz, 0), end = (p.d > 12 * K ? 215 : -45) * K;
    if (g.mode === 'tow') {
      if (!g.up || p.s > 3) m.miss = false;
      else if (p.s < -12 * K || (p.s < 1.5 && (4 - p.s) / Math.max(0.3, FAST() / P.MPH - P.W.C) + 1 > (end - p.zp) / P.W.C)) m.miss = true;
    }
    const S = m.miss ? p.s + P.W.L : p.s, eta = Math.max(0, S - 9 * K) / Math.max(close, 1), zA = p.zp - S + p.s + P.W.C * eta;
    const peel = Math.max(0, Math.min(zA, 270 * K) - P.W.B0) * (P.W.both || xm < 0 ? P.W.PEEL : P.W.PEEL2) / P.W.C;       // how wide the whitewater will be by then
    const dP = Math.abs(xm) - peel, dA = Math.abs(xm + r.vx * Math.min(eta, 8)) - peel;
    return {
      S: S / K, zA: zA / K, dA: dA / K, dP: dP / K, acc: m.acc, upT: m.upT,
      up: g.up, hold: fin(g.hold, 1), stress: g.stress, t: fin(g.rideT, 0), V: fin(r.V, 0), skiV: fin(k.V, 0),
      push: fin(typeof push === 'number' ? push : P.push(r), 0), s: p.s / K, zp: p.zp / K, d: p.d / K,
      close,                                        // + means the wave is gaining on him
      foam: fin(r.foam, 0), foamSoon: fin(soon, 0), clrSoon: fin(r.clr + 0.3 * r.clrv, 0.42) * 0.8 / P.F.MAST,
      across: Math.sin(r.psi) * sgn, out: left ? 'left' : 'right', back: left ? 'right' : 'left',
    };
  }

  function create() {
    let cur, age, mode, clock, seen;                // seen[id] = clock when that line last left the screen
    let m, v0;                                      // m: what look() remembers between frames
    function reset() { cur = null; age = 0; mode = ''; clock = 0; seen = {}; m = { miss: false, acc: 0, upT: 0 }; v0 = null; }
    function drop() { if (cur) seen[cur.id] = clock; cur = null; }
    reset();

    function pick(c, rules) {
      for (const [id, tone, test, text, o = {}] of rules) {
        const on = !!cur && cur.id === id;
        if (o.once && !on && id in seen) continue;
        if (o.max && on && age >= o.max) continue;
        if (o.basic) {                              // long rides: repeat less and less, then stay quiet
          if (!on && (c.t > 25 || clock - (id in seen ? seen[id] : -99) < 3 + c.t * 0.5)) continue;
          if (on && age > 4) continue;
        }
        if (test(c, on)) return { id, tone, text: typeof text === 'function' ? text(c) : text };
      }
      return null;
    }

    function update(g, push, dt) {
      if (!g || !g.rider || !g.ski || g.mode === 'down' || g.mode === 'rescue') { drop(); mode = 'down'; return null; }
      dt = Math.min(Math.max(fin(dt, 0), 0), 0.1); clock += dt; age += dt;
      if (g.mode !== mode) { if (mode === 'down' || g.mode === 'tow') reset(); drop(); mode = g.mode; }
      const v = fin(g.ski.V, 0); if (v0 !== null && dt > 0) m.acc += ((v - v0) / dt - m.acc) * Math.min(1, dt / 0.25); v0 = v;
      m.upT = g.up ? m.upT + dt : 0;
      const n = pick(look(g, push, m), mode === 'ride' ? RIDE : TOW);
      const same = n && cur && n.id === cur.id && n.text === cur.text;
      const wait = !cur ? 0 : n && n.tone === 'warn' ? (cur.tone === 'warn' ? WARN_MIN : 0) : MIN;
      if (!same && age >= wait) { drop(); cur = n; age = 0; }
      return cur ? { text: cur.text, tone: cur.tone } : null;
    }
    return { update, reset };
  }

  const API = { create };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).coach = API;
})(typeof window !== 'undefined' ? window : globalThis);
