// The others in the water: while he waits for his wave in a heat, one of them rides the one in front, and the score comes in when that ride is over. No drawing.
(function (root) {
  const P = typeof module !== 'undefined' ? require('../physics.js') : root.Phys, R = typeof module !== 'undefined' ? require('./rivals.js') : root.Foil.rivals, { sin, cos, min, max, atan, atan2, hypot, PI } = Math, TAU = 2 * PI;
  const WHO = { dane: ['grayson', [0.12, 0.14, 0.17]], rui: ['grayson', [0.08, 0.42, 0.26]], teva: ['tanner', [0.95, 0.72, 0.16]], maya: ['caitlin', [0.93, 0.38, 0.10]], jonah: ['tanner', [0.16, 0.32, 0.66]], luz: ['caitlin', [0.62, 0.16, 0.34]], iker: ['grayson', [0.75, 0.75, 0.72]] };      // which body, and the colour of the suit

  function create() {
    let cur = null, heat = null, side = -1;
    const smooth = (a, b, v) => { const k = min(1, max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
    // where the ride is at time t: along the open face, up and down it, then out over the back
    function at(c, t) {
      const W = P.W, K = W.k, u = t - c.t0, zc = c.z0 + W.C * u, runs = max(0, zc - W.B0) / W.C, out = smooth(c.T - 1.6, c.T, u), a = c.ph + u * TAU / c.beat;
      const ahead = (9 + 2.2 * sin(a - 0.4) + 10 * (1 - smooth(0, 3, u))) * K + 10 * K * out, s = (6.5 - 5.0 * cos(a) * smooth(0.5, 3, u)) * (0.75 + 0.25 * K) * smooth(-0.6, 1.4, u) * (1 - out) - 7 * K * out;
      return [P.OFF[c.id] + side * (runs * (side < 0 || W.both ? W.PEEL : W.PEEL2) * P.FAST[c.id] + ahead), zc + s];
    }
    const over = () => { if (!cur) return; heat.hold = null; cur.foe.at[cur.k] = min(cur.foe.at[cur.k], heat.time); heat.news = { id: cur.foe.id, v: cur.v, t: heat.time }; cur = null; };
    const begin = (g, h, e, z) => { const foe = e.f, k = e.k, v = foe.all[k], W = P.W, K = W.k; h.hold = { id: foe.id, k }; side = W.both ? g.rider.x > 0 ? 1 : -1 : -1; cur = { foe, k, v, id: P.waveId(z, g.t), z0: z, t0: g.t, T: min(9 + 1.5 * v, (185 * K) / W.C), beat: 5.2 + 0.08 * (10 - v), ph: 2 }; };
    const api = {
      // straight away, for the look at him that opens a heat: on whichever wave is breaking best right now
      show(g, h) { heat = h; const W = P.W, z = W.B0 + 8 * W.k; begin(g, h, R.coming(h), W.C * g.t + Math.ceil((z - W.C * g.t) / W.L) * W.L); cur.T = 9.5; return cur.foe; },
      finish() { if (cur) over(); }, get rider() { return cur && cur.r ? cur : null; }, reset() { if (heat) heat.hold = null; cur = heat = null; },
      // h: the heat, or null. Returns true at the moment a score comes in
      update(g, h, dt) {
        if (h !== heat) { cur = null; heat = h; } if (!h) return false; const t = g.t, W = P.W, K = W.k;
        if (h.done || g.mode === 'ride' || g.mode === 'down') { if (cur) { over(); return true; } return false; }
        if (!cur && g.mode === 'tow') { const e = R.coming(h); if (!e || e.at - h.time > 9 + 1.5 * e.f.all[e.k]) return false;      // one of them is due a score: he rides the next wave for it
          for (let n = Math.floor((W.B0 - 10 * K - W.C * t) / W.L); n < 40; n++) { const z = W.C * t + n * W.L; if (z < W.B0 - 10 * K) continue; if (z > W.B0 + 14 * K) break;
            begin(g, h, e, z); break; } }
        if (!cur) return false; const u = t - cur.t0; if (u > cur.T) { over(); return true; }
        const [x, z] = at(cur, t), [x1, z1] = at(cur, t + 0.06), [x2, z2] = at(cur, t + 0.12), a = atan2(x1 - x, z1 - z), b = atan2(x2 - x1, z2 - z1), w = atan2(sin(b - a), cos(b - a)) / 0.06, V = hypot(x1 - x, z1 - z) / 0.06, r = cur.r || (cur.r = P.newRider(x, z, a, t)), m = min(1, dt * 9);
        const y = P.height(x, z, t) + 0.44, ph = max(-0.75, min(0.75, SIGN * atan(w * V / 9.81))); Object.assign(r, { x, z, y: cur.new ? r.y + (y - r.y) * min(1, dt * 14) : y, psi: a, V, stand: 1, wet: 0, load: 1 + 0.35 * abs(w), dep: 0.4 }); r.ph += (ph - r.ph) * m; r.lw = r.ph; cur.new = true;
        const c = cos(a), q = sin(a); r.th += (atan((P.height(x + q, z + c, t) - P.height(x - q, z - c, t)) / 2) * 0.7 - r.th) * m; [cur.body, cur.suit] = WHO[cur.foe.id]; cur.score = cur.v * min(1, max(0, (u - 1.5) / (cur.T - 4))); return false;
      },
    };
    return api;
  }
  const abs = Math.abs, SIGN = -1, API = { create };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).field = API;
})(typeof window !== 'undefined' ? window : globalThis);
