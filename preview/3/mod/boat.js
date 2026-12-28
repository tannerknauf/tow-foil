// The support boat every run starts beside: a 9 m rigid inflatable with a centre console, a shade top and two crew.
// mesh() -> {p,c}; crew(t, suit) -> [{body, at:[x,y,z], turn}]; place(b, t) -> {x,y,z,psi,th,ph}. Local frame: +z bow, +y up, +x port, origin on the waterline.
(function (root) {
  const P = typeof module !== 'undefined' ? require('../physics.js') : root.Phys, F = typeof module !== 'undefined' ? { scenery: require('./scenery.js'), home: require('./home.js') } : root.Foil;
  const { loft, lathe, box, post, hex } = F.scenery.kit, { sin, cos, PI, atan } = Math;
  const WHITE = hex(0xf7f5ef), NAVY = hex(0x17323c), CORAL = hex(0xff5a3c), GREY = hex(0x8fa3aa), DARK = hex(0x222f36), TEAK = hex(0xd9b98a), GLASS = hex(0x1f7f90), SUN = hex(0xffcf33), STEEL = hex(0xd5dee0);
  const DECK = 0.5;

  function mesh() {
    const m = { p: [], c: [] };
    // hull: [z, half beam, top, chine half width, chine height, keel]
    const S = [[-4.1, 1.05, 0.62, 0.98, 0.02, -0.4], [-1.5, 1.12, 0.62, 1.02, 0, -0.5], [1.2, 1.08, 0.66, 0.9, 0.08, -0.5], [2.9, 0.8, 0.78, 0.5, 0.3, -0.34], [4.0, 0.36, 0.95, 0.16, 0.62, 0.12], [4.55, 0.06, 1.08, 0.03, 0.98, 0.8]];
    loft(m, S.map(([z, b, t, cw, ch, k]) => [[b, t, z], [cw, ch, z], [0, k, z], [-cw, ch, z], [-b, t, z]]), (i, j) => i < 0 ? NAVY : [NAVY, WHITE, WHITE, NAVY, TEAK][j]);
    box(m, [0, DECK - 0.02, -4.0, 0.95, 0.03], [0, DECK - 0.02, 2.6, 0.84, 0.03], TEAK);
    // the two tubes meet at the bow
    for (const q of [1, -1]) {
      const path = [[1.18, 0.74, -4.55, 0.1], [1.18, 0.74, -4.3, 0.29], [1.24, 0.74, -2.5, 0.31], [1.24, 0.76, 0, 0.31], [1.14, 0.8, 1.6, 0.31], [0.9, 0.88, 2.9, 0.3], [0.5, 1.0, 3.95, 0.28], [0.14, 1.12, 4.55, 0.25], [-0.02, 1.16, 4.72, 0.2]], n = 10;
      loft(m, path.map(([x, y, z, r], i) => {
        const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz), sx = dz / l, sz = -dx / l;
        return Array.from({ length: n }, (_, j) => { const t = j / n * 2 * PI, c = cos(t) * r; return [q * (x + sx * c), y + sin(t) * r, z + sz * c]; });
      }), (i, j) => i < 1 || i >= 6 ? NAVY : i === 3 ? CORAL : j === 9 || j === 0 ? NAVY : GREY);
    }
    // transom and twin outboards
    box(m, [0, 0.62, -4.25, 1.0, 0.36], [0, 0.62, -4.05, 1.0, 0.36], NAVY);
    for (const x of [0.42, -0.42]) {
      box(m, [x, 1.22, -4.92, 0.19, 0.3], [x, 1.24, -4.36, 0.23, 0.34], DARK); box(m, [x, 1.54, -4.85, 0.12, 0.04], [x, 1.58, -4.42, 0.16, 0.04], CORAL);
      box(m, [x, 0.3, -4.78, 0.07, 0.72], [x, 0.3, -4.48, 0.1, 0.72], DARK);
    }
    // console, screen, wheel, seat
    box(m, [0, DECK + 0.5, -0.35, 0.46, 0.5], [0, DECK + 0.46, 0.7, 0.4, 0.46], WHITE);
    box(m, [0, DECK + 0.3, 0.7, 0.36, 0.3], [0, DECK + 0.24, 1.25, 0.32, 0.24], WHITE); box(m, [0, DECK + 0.62, 0.72, 0.35, 0.05], [0, DECK + 0.5, 1.22, 0.31, 0.05], CORAL);
    loft(m, [[0.46, 0], [-0.46, 0]].map(([x]) => [[x, DECK + 0.95, 0.66], [x * 0.94, DECK + 1.5, 0.3], [x * 0.94, DECK + 1.48, 0.25], [x, DECK + 0.95, 0.56]]), () => GLASS);
    box(m, [0, DECK + 1.02, -0.42, 0.4, 0.05], [0, DECK + 1.06, -0.3, 0.4, 0.09], DARK);
    box(m, [0, DECK + 0.42, -1.95, 0.5, 0.42], [0, DECK + 0.42, -1.45, 0.5, 0.42], WHITE); box(m, [0, DECK + 0.88, -1.97, 0.5, 0.06], [0, DECK + 0.88, -1.43, 0.5, 0.06], CORAL); box(m, [0, DECK + 1.15, -2.0, 0.5, 0.2], [0, DECK + 1.12, -1.9, 0.5, 0.2], CORAL);
    // shade top on four legs
    for (const x of [0.62, -0.62]) for (const [z, z2] of [[-1.7, -1.55], [0.75, 0.55]]) post(m, [x, DECK, z], [x * 0.98, DECK + 2.2, z2], 0.032, STEEL);
    box(m, [0, DECK + 2.24, -2.25, 1.0, 0.05], [0, DECK + 2.32, 1.15, 0.86, 0.045], WHITE); box(m, [0, DECK + 2.3, -2.27, 1.01, 0.02], [0, DECK + 2.3, -1.9, 1.0, 0.03], CORAL);
    // spare board and foil strapped on top
    box(m, [0.25, DECK + 2.42, -1.4, 0.24, 0.045], [0.25, DECK + 2.44, 0.35, 0.2, 0.045], SUN); box(m, [-0.42, DECK + 2.4, -1.5, 0.05, 0.035], [-0.42, DECK + 2.42, -0.6, 0.05, 0.035], DARK); box(m, [-0.42, DECK + 2.4, -0.62, 0.42, 0.02], [-0.42, DECK + 2.41, -0.45, 0.4, 0.02], DARK);
    // tow post with a light on it, whip and flag
    post(m, [0, DECK, -3.3], [0, DECK + 1.15, -3.3], 0.05, STEEL); post(m, [0.22, DECK, -3.75], [0, DECK + 1.05, -3.32], 0.03, STEEL); post(m, [-0.22, DECK, -3.75], [0, DECK + 1.05, -3.32], 0.03, STEEL);
    post(m, [-0.85, DECK + 2.3, -2.0], [-0.85, DECK + 3.9, -2.15], 0.018, DARK);
    loft(m, [[-2.15, 0.2], [-2.5, 0.18], [-2.9, 0.15]].map(([z, h], i) => [[-0.86 + i % 2 * 0.07, DECK + 3.65 - h, z], [-0.84 + i % 2 * 0.07, DECK + 3.65 - h, z], [-0.84 + i % 2 * 0.07, DECK + 3.65 + h, z], [-0.86 + i % 2 * 0.07, DECK + 3.65 + h, z]]), () => CORAL);
    lathe(m, [[0.02, DECK], [0.2, DECK + 0.02], [0.2, DECK + 0.4], [0.03, DECK + 0.42]], 9, [SUN, SUN, WHITE], 0.55, 2.0);   // a bucket up front
    return m;
  }

  // One at the wheel, one at the side waving you off.
  function crew(t) {
    const wave = 0.16 * sin(t * 5.2) * (0.5 + 0.5 * sin(t * 0.7) > 0.35 ? 1 : 0.15);
    return [
      { body: F.home.stand({ t: t + 9, suit: [0.106, 0.45, 0.55], hand: [-0.12, 1.14, 0.42] }), at: [0, DECK, -0.92], turn: 0 },
      { body: F.home.stand({ t, suit: [1, 0.81, 0.2], hand: [-0.42 + wave, 1.86 - 0.3 * Math.abs(wave), 0.12] }), at: [-0.5, DECK, -2.85], turn: -1.15 },
    ];
  }
  function place(b, t) {
    const s = sin(b.psi), c = cos(b.psi), H = (a, q) => P.height(b.x + s * a + c * q, b.z + c * a - s * q, t);
    const f = H(3, 0), k = H(-3, 0), l = H(0, 1.1), r = H(0, -1.1);
    return { x: b.x, y: (f + k + l + r) / 4, z: b.z, psi: b.psi + 0.02 * sin(t * 0.4), th: atan((f - k) / 6) + 0.018 * sin(t * 1.3), ph: atan((l - r) / 2.2) + 0.03 * sin(t * 1.05 + 1) };
  }
  const API = { mesh, crew, place };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).boat = API;
})(typeof window !== 'undefined' ? window : globalThis);
