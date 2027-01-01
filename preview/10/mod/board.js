// Tow-foil board and hydrofoil. Origin: centre of the board's bottom skin at the mast. +z nose, +y up, +x left.
//   board(p), foil(p): p = Foil.gear.parts(sel); leave it out for the standard kit.
(function (root) {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const WHITE = hex('#fbf9f3'), PAD = hex('#2a3d47'), PAD2 = hex('#3a505b'),
    STRAP = hex('#17323c'), MAST = hex('#3f525b'), FUSE = hex('#93a5aa'), WING = hex('#cbd7d8'), WINGLO = hex('#b3c2c5');
  const { abs, min, max, pow, sqrt, PI } = Math;
  // Same shape as Foil.gear.parts(): the kit used when none is given.
  const KIT = {
    board: { id: 'tow', len: 1.35, width: 0.48, thick: 0.09 }, wing: { id: 'allround', cm2: 1250, ar: 7 },
    mast: { m: 0.8 }, tail: { cm2: 190 }, colour: { a: hex('#ffcf33'), b: hex('#ff5a3c') },
  };
  const kit = p => { const o = {}; for (const k in KIT) o[k] = Object.assign({}, KIT[k], p && p[k]); return o; };
  const wingY = p => -kit(p).mast.m;                               // height of the front wing below the board
  // tail: share of the length behind the mast. widest: where the outline is fullest (0 tail..1 nose). full: outline power, bigger = blunter.
  // tip: least half width at the nose, square: how much of the nose is cut straight across, tuck: narrowing at the tail (shares of half the width). flat: where the nose starts to lift (m). at: extra cross sections, band: nose stripe.
  const BOARDS = {
    pocket: { tail: 0.45, widest: 0.52, full: 2.8, tip: 0.46, square: 0.46, tuck: 0.13, flat: 0.17, rocker: 0.05, at: [0.52, 0.64, 0.75], band: [0.83, 0.91] },
    tow: { tail: 0.62 / 1.35, widest: 0.5, full: 2.7, tip: 0.035 / 0.24, square: 0, tuck: 0.05 / 0.24, flat: 0.1225, rocker: 0.075, at: [0.55, 0.66, 0.75], band: [0.81, 0.9] },
    mid: { tail: 0.43, widest: 0.42, full: 1.85, tip: 0.07, square: 0.07, tuck: 0.3, flat: 0.16, rocker: 0.15, at: [0.42, 0.56, 0.68], band: [0.79, 0.87] },
  };
  // full: planform power (2 = ellipse), tip: chord left at the very end, low: metres the wing hangs under the fuselage line, sweep: metres the tips sit back, line: how much of the taper comes off the front edge
  const WINGS = {
    cruiser: { full: 2.6, tip: 0.14, low: 0.01, t: 0.15, camber: 0.04, droop: 0.05, sweep: 0.015, bend: 2, line: 0.5, tipAt: 0.86 },
    allround: { full: 2, tip: 0.12, t: 0.13, camber: 0.03, droop: 0.045, sweep: 0.03, bend: 2, line: 0.38, tipAt: 0.88 },
    glider: { full: 2, tip: 0.3, t: 0.12, camber: 0.03, droop: 0.012, sweep: 0.045, bend: 2, line: 0.35, tipAt: 0.9 },
    racer: { full: 1.8, tip: 0.18, t: 0.1, camber: 0.02, droop: 0.035, sweep: 0.12, bend: 1.5, line: 0.35, tipAt: 0.87 },
  };
  const boardShape = b => BOARDS[b.id] || BOARDS[b.len < 1.24 ? 'pocket' : b.len > 1.5 ? 'mid' : 'tow'];
  const wingShape = w => WINGS[w.id] || WINGS[w.ar > 9.7 ? 'glider' : w.ar > 7.7 ? 'racer' : w.ar < 6.2 ? 'cruiser' : 'allround'];

  // Foot centres on the deck (x, z) and strap yaw: regular stance, toes to the right (-x), front foot opened to the nose.
  const FEET = { front: { x: 0, z: 0.25, yaw: 0.3 }, back: { x: 0, z: -0.24, yaw: 0.08 } };
  const mesh = () => ({ p: [], c: [] });

  // Skin a list of closed rings (same point count), cap both ends, then flip the solid if it came out inside-out.
  // col(ringSegment, station) -> colour; station -1 / rings.length-1 are the caps.
  function loft(m, rings, col) {
    const tris = [], n = rings[0].length, last = rings.length - 1;
    for (let k = 0; k < last; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = rings[k][i], b = rings[k][j], c = rings[k + 1][j], d = rings[k + 1][i], q = col(i, k);
      tris.push([a, b, c, q], [a, c, d, q]);
    }
    for (const k of [0, last]) {
      const r = rings[k], mid = [0, 1, 2].map(x => r.reduce((s, v) => s + v[x], 0) / n);
      for (let i = 0; i < n; i++) {
        const a = r[i], b = r[(i + 1) % n], q = col(i, k ? last : -1);
        tris.push(k ? [mid, a, b, q] : [mid, b, a, q]);
      }
    }
    let vol = 0;
    for (const [a, b, c] of tris) vol += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    for (const [a, b, c, q] of tris) {
      m.p.push(...a, ...(vol < 0 ? c : b), ...(vol < 0 ? b : c));
      m.c.push(...q, ...q, ...q);
    }
  }

  // Board outline as functions of z. The deck stays level where the feet go, whatever the length.
  function hull(p) {
    const b = kit(p).board, q = boardShape(b), W = b.width / 2, T = b.thick, tail = -q.tail * b.len, nose = tail + b.len;
    const sOf = z => (z - tail) / b.len;
    const rocker = z => { const s = sOf(z); return z > q.flat ? q.rocker * pow((z - q.flat) / (nose - q.flat), 2.2) : s < 0.25 ? 0.012 * pow((0.25 - s) / 0.25, 2) : 0; };
    const thinAt = tail + 0.65 * b.len, thick = z => z > thinAt ? T * (1 - 0.578 * pow((z - thinAt) / (nose - thinAt), 2)) : T;
    const half = z => {
      const s = sOf(z);
      if (s < q.widest) return W * (1 - q.tuck * pow(1 - s / q.widest, 2));
      return W * max(q.tip, q.square + (1 - q.square) * sqrt(max(0, 1 - pow((s - q.widest) / (1 - q.widest), q.full))));
    };
    return { q, W, tail, nose, len: b.len, rocker, thick, half, deckY: z => rocker(z) + thick(z) };
  }
  const deckY = (z, p) => hull(p).deckY(z);

  function strap(m, f, deckY, accent) {
    const rings = [], cs = Math.cos(f.yaw), sn = Math.sin(f.yaw), N = 8, base = deckY(f.z) - 0.004;
    for (let k = 0; k <= N; k++) {
      const t = PI * k / N, cz = Math.cos(t), sy = Math.sin(t);
      rings.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([w, h]) => {
        const x = w * 0.027, z = cz * (0.085 + h * 0.005), y = base + sy * (0.083 + h * 0.005);
        return [f.x + x * cs + z * sn, y, f.z - x * sn + z * cs];
      }));
    }
    loft(m, rings, (i, k) => k >= 3 && k <= 4 ? accent : STRAP);
  }

  function board(p) {
    const m = mesh(), { a: MAIN, b: ACCENT } = kit(p).colour, { q, W, tail, len, rocker, thick, half, deckY } = hull(p);
    // half section: [fraction of half width, fraction of thickness], bottom centre -> bevel -> rail -> deck centre
    const sec = [[0.74, 0], [0.95, 0.3], [1, 0.6], [0.94, 0.9], [0.8, 1]];
    const S = [0, 0.03, 0.12, 0.25, q.widest < 0.45 ? 0.34 : 0.4, ...q.at, ...q.band, 0.95, 0.985, 1];
    loft(m, S.map(s => {
      const z = tail + s * len, w = half(z), y = rocker(z), t = thick(z);
      const L = sec.map(([a, b]) => [a * w, y + b * t, z]);
      return [[0, y, z], ...L, [0, y + t, z], ...L.map(v => [-v[0], v[1], v[2]]).reverse()];
    }), (i, k) => {
      const r = i < 6 ? i : 11 - i;           // 0 bottom, 1 bevel, 2 low rail, 3 rail, 4 deck edge, 5 deck
      return r < 3 ? WHITE : k === 8 ? ACCENT : MAIN;
    });
m.skin = []; m.tint = ACCENT;      // for the graphics in mod/look.js: how far each corner is to the edge and to the nose, and which part it is (1 deck, 2 nose band, 0 underneath)
    for (let i = 0; i < m.p.length; i += 3) { const band = m.c[i] === ACCENT[0] && m.c[i + 1] === ACCENT[1] && m.c[i + 2] === ACCENT[2], under = !band && m.c[i] === WHITE[0] && m.c[i + 1] === WHITE[1] && m.c[i + 2] === WHITE[2]; m.skin.push((m.p[i + 2] - tail) / len, min(1, abs(m.p[i]) / half(m.p[i + 2])), band ? 2 : under ? 0 : 1); if (band) for (let k = 0; k < 3; k++) m.c[i + k] = MAIN[k]; }
    // traction pad: three grooved slabs and a tail kick, following the deck
    const slab = (z0, z1, w0, w1, h0, h1, c) => {
      const R = [];
      for (let k = 0; k <= 3; k++) {
        const f = k / 3, z = z0 + (z1 - z0) * f, w = w0 + (w1 - w0) * f, y = deckY(z), h = h0 + (h1 - h0) * f;
        R.push([[-w, y - 0.006, z], [w, y - 0.006, z], [w - 0.006, y + h, z], [0.006 - w, y + h, z]]);
      }
      loft(m, R, () => c);
    };
    const w = W / 0.24, back = tail + 0.093;
    slab(tail + 0.035, tail + 0.085, 0.145 * w, 0.148 * w, 0.03, 0.007, PAD2);
    slab(back, -0.115, 0.148 * w, 0.165 * w, 0.007, 0.007, PAD);
    slab(-0.105, 0.095, 0.165 * w, 0.165 * w, 0.007, 0.007, PAD2);
    slab(0.105, 0.4, 0.165 * w, 0.14 * w, 0.007, 0.007, PAD);
    strap(m, FEET.front, deckY, ACCENT); strap(m, FEET.back, deckY, ACCENT);
    return m;
  }

  // Aerofoil section (NACA 4-digit) as [chordwise 0 nose..1 tail, height], unit chord: upper tail -> nose -> lower tail
  function aerofoil(t, camber, X) {
    const th = x => 5 * t * (0.2969 * sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1015 * x * x * x * x);
    const P = 0.4, cam = x => camber * (x < P ? (2 * P * x - x * x) / (P * P) : (1 - 2 * P + 2 * P * x - x * x) / ((1 - P) * (1 - P)));
    return [...X.slice().reverse().map(x => [x, cam(x) + th(x)]), [0, 0], ...X.map(x => [x, cam(x) - th(x)])];
  }

  // Wing of a true span (m) and flat area (m2); o = one of WINGS plus z, y and accent. tipAt = span fraction where the accent starts
  function wing(m, span, area, o) {
    const sec = aerofoil(o.t, o.camber, [0.07, 0.28, 0.6, 1]), U = [0, 0.24, 0.46, 0.66, 0.79, o.tipAt, 0.95, 0.985, 1];
    const all = [...U.slice(1).reverse().map(u => -u), ...U];
    const f = u => o.tip + (1 - o.tip) * sqrt(max(0, 1 - pow(u, o.full)));
    let sum = 0; for (let i = 1; i < U.length; i++) sum += (f(U[i]) + f(U[i - 1])) / 2 * (U[i] - U[i - 1]);
    const chord = area / (span * sum);                             // so the faceted outline has exactly the area asked for
    loft(m, all.map(u => {
      const a = abs(u), c = f(a) * chord;
      const lead = o.z + chord * 0.35 - (chord - c) * o.line - o.sweep * pow(a, o.bend), y = o.y - (o.low || 0) - o.droop * a * a * a;
      return sec.map(([x, h]) => [u * span / 2, y + h * c, lead - x * c]);
    }), (i, k) => {
      const mid = k < 0 || k >= all.length - 1 ? 1 : abs(all[k] + all[k + 1]) / 2;
      return mid > o.tipAt ? o.accent : i < 4 ? WING : WINGLO;
    });
  }

  function foil(p) {
    const k = kit(p), DROP = -k.mast.m, accent = k.colour.b, S = k.wing.cm2 / 1e4, St = k.tail.cm2 / 1e4;
    const m = mesh(), sec = aerofoil(0.14, 0, [0.06, 0.25, 0.6, 1]);
    const blade = (y, c, t) => sec.map(([x, h]) => [h * c * t, y, c * (0.42 - x)]);
    // base plate flare, then a gentle taper to the fuselage
    loft(m, [blade(0, 0.17, 2.2), blade(-0.012, 0.165, 2), blade(-0.03, 0.135, 1.05), blade(DROP / 2, 0.125, 1), blade(DROP, 0.11, 1)], () => MAST);
    // fuselage 0.62-0.70 m, bullet nose; a bigger tail wing sits further back
    const end = 0.2 - max(0.62, min(0.7, 0.65 + (k.tail.cm2 - 190) * (k.tail.cm2 < 190 ? 0.0005 : 0.00072)));
    const Z = [[0.2, 0.003], [0.185, 0.011], [0.15, 0.0165], [0.05, 0.018], [-0.2, 0.015], [end + 0.03, 0.01], [end, 0.005]];
    loft(m, Z.map(([z, r]) => Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * PI / 4; return [r * Math.cos(a), DROP + r * Math.sin(a), z]; })), () => FUSE);
    wing(m, sqrt(k.wing.ar * S), S, Object.assign({ z: 0.1, y: DROP - 0.004, accent }, wingShape(k.wing)));
    wing(m, sqrt(5.5 * St), St, { full: 2, tip: 0.14, t: 0.1, camber: 0, z: end + 0.05, y: DROP + 0.006, droop: -0.012, sweep: 0.012, bend: 2, line: 0.38, tipAt: 0.89, accent });
    return m;
  }

  const API = { board, foil, FEET, deckY, wingY, WING_Y: -KIT.mast.m };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).board = API;
})(typeof window !== 'undefined' ? window : globalThis);
