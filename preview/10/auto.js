// A test pilot. Rides the wave behind the start screen, and plays the whole game for automatic checks.
(function (root) {
  const P = typeof module !== 'undefined' ? require('./physics.js') : root.Phys, { clamp } = P;
  function create(o = {}) {
    let back = false, lv = 0; const save = {};
    return function (g, inp, dt) {
      const k = g.ski, r = g.rider, p = P.parts(r.x, r.z, g.t), K = P.W.k, C = P.W.C, sweet = clamp(0.62 * p.w, 4, 15 * K);
      inp.gas = inp.steer = inp.fwd = inp.lean = 0; inp.release = false;
      if (g.mode === 'tow') {
        if (g.boat && !g.lined) {                                    // from the support boat: across to the take-off, then sit and wait for a wave
          const q = r.x < 0 ? -1 : 1, away = Math.abs(k.x) > 26 * K, psi = away ? Math.atan2(16 * K * q - k.x, -214 * K - k.z) : 0, e = Math.atan2(Math.sin(psi - k.psi), Math.cos(psi - k.psi));
          const v = away ? Math.min(7.4 * P.W.SPEED, 0.9 * (g.t - (g.t1 || (g.t1 = g.t))) + 0.5) : Math.abs(e) > 0.4 ? 5 : 0; const a = dt > 0 ? (k.V - lv) / dt : 0; lv = k.V;
          inp.gas = clamp((v - k.V) * 2.5 - a * 0.6, -1, 1); inp.steer = clamp(-e * 1.4, -0.7, 0.7);
          if (!away && k.V < 1.2 && p.s > 44 * K && P.SIZE[P.waveId(r.z - p.s, g.t)] >= (o.size || 0) || (!away && k.V < 1.2 && p.s < -40 * K && !o.size)) g.lined = true;
          return;
        }
        const v = g.up ? C + clamp((7.5 * K - p.s) * 0.1, -1.8, 0.9) : Math.min(C, 0.85 * (g.t - (g.t0 || (g.t0 = g.t))));
        const a = dt > 0 ? (k.V - lv) / dt : 0; lv = k.V;
        inp.gas = clamp((v - k.V) * 3 - a * 0.6, -1, 1);
        inp.steer = clamp(Math.sin(k.psi) * 1.5, -0.4, 0.4);
        if (g.up && p.zp > (o.releaseAt || -100) * K && p.s > 3 && p.s < 12 * K) inp.release = true;
      } else if (g.mode === 'ride' && o.tube && P.HOL[p.id] > 0.45) {      // drops back into the barrel and tries to hold it there
        const V = P.W.PEEL * P.FAST[p.id], want = p.zp < P.W.B0 + 25 * K ? 9 * K : -0.42 * p.q2 * p.T * V, q = { ...r };
        P.pilot(q, P.F.CLEAR, Math.atan2(-(V - clamp(0.8 * (p.d - want), -5, 5)), C + clamp(1.3 * (0.5 * p.w - p.s), -5, 5))); inp.fwd = q.fwd; inp.lean = q.lean;
      } else if (g.mode === 'ride') {
        const side = !P.W.both ? -1 : o.side || (r.x >= 0 ? 1 : -1);
        if (p.d > 30 * K) back = true; if (p.d < 14 * K) back = false;
        const psi = clamp(side * ((p.zp < P.W.B0 ? 0.15 : back ? -0.05 : 0.72) + (sweet - p.s) * -0.08 / K), -1.2, 1.2);
        save.f = r.fwd; save.l = r.lean; P.pilot(r, P.F.CLEAR, psi); inp.fwd = r.fwd; inp.lean = r.lean; r.fwd = save.f; r.lean = save.l;
      }
    };
  }
  const API = { create };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).auto = API;
})(typeof window !== 'undefined' ? window : globalThis);
