// Buildings on the headland at Nazare: the old fort with its red lighthouse, and the village along the cliff top. Placed on the ground made by land.js.
(function (root) {
  const N = typeof module !== 'undefined' ? require('./tex.js') : root.Foil.tex;
  function build(land) {
    const p = [], c = [], m = [], r = N.seeded(31), { sin, cos, PI, max, min } = Math;
    const tri = (a, b, d, col, mt) => { p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) { c.push(...col); m.push(...(mt || [0.92, 0, 0])); } }, quad = (a, b, d, e, col, mt) => { tri(a, b, d, col, mt); tri(a, d, e, col, mt); };
    // a box on the ground, turned by a: middle, width, depth, foot, top
    const box = (x, z, w, d, y0, y1, a, col, o = {}) => { const q = (u, v, y) => [x + cos(a) * u + sin(a) * v, y, z - sin(a) * u + cos(a) * v], t = o.in || 0, A = [[-w, -d], [w, -d], [w, d], [-w, d]].map(e => [e[0] / 2, e[1] / 2]); for (let i = 0; i < 4; i++) { const e = A[i], g = A[(i + 1) % 4]; quad(q(e[0], e[1], y0), q(e[0] * (1 - t), e[1] * (1 - t), y1), q(g[0] * (1 - t), g[1] * (1 - t), y1), q(g[0], g[1], y0), col, o.m); } const k = 1 - t; quad(q(A[0][0] * k, A[0][1] * k, y1), q(A[3][0] * k, A[3][1] * k, y1), q(A[2][0] * k, A[2][1] * k, y1), q(A[1][0] * k, A[1][1] * k, y1), o.top || col, o.m); return q; };
    const drum = (x, z, R0, R1, y0, y1, col, mt, n = 18) => { for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, q = (t, R, y) => [x + R * cos(t), y, z + R * sin(t)]; quad(q(a, R0, y0), q(a, R1, y1), q(b, R1, y1), q(b, R0, y0), col, mt); tri([x, y1, z], q(b, R1, y1), q(a, R1, y1), col, mt); } };
    const STONE = [0.80, 0.72, 0.58], STONE2 = [0.68, 0.60, 0.47], RED = [0.80, 0.09, 0.06], WHITE = [0.95, 0.94, 0.90], TILE = [0.74, 0.40, 0.26], DARK = [0.12, 0.13, 0.15];
    // the point: the highest ground closest to the waves
    let fx = 0, fz = 1e9; for (let x = -1300; x < -380; x += 8) for (let z = -880; z < -300; z += 8) if (land.H(x, z) > 27 && land.H(x + 22, z - 14) > 20 && z - 0.35 * x < fz - 0.35 * fx) { fx = x; fz = z; }
    fx -= 14; fz += 16; const g = max(26, land.H(fx, fz)) - 1, turn = 0.35;
    box(fx, fz, 46, 34, g - 14, g + 11, turn, STONE, { in: 0.05, top: STONE2 }); box(fx - 5, fz + 4, 24, 16, g + 11, g + 15.5, turn, STONE2);
    for (let i = 0; i < 9; i++) for (const [u, v] of [[-21 + i * 5.2, -15.4], [-21 + i * 5.2, 15.4]]) box(fx + cos(turn) * u + sin(turn) * v, fz - sin(turn) * u + cos(turn) * v, 2.6, 1.6, g + 11, g + 12.6, turn, STONE);
    for (const [u, v] of [[-22, -16], [22, -16], [22, 16], [-22, 16]]) { const x = fx + cos(turn) * u + sin(turn) * v, z = fz - sin(turn) * u + cos(turn) * v; drum(x, z, 3.0, 2.5, g + 3, g + 14, STONE2); drum(x, z, 2.7, 0.2, g + 14, g + 17, STONE); }
    for (let i = 0; i < 4; i++) box(fx + cos(turn) * (-12 + i * 8) + sin(turn) * -16.6, fz - sin(turn) * (-12 + i * 8) + cos(turn) * -16.6, 1.4, 0.8, g + 3.5, g + 5.8, turn, DARK);
    const lx = fx + cos(turn) * 9 + sin(turn) * -9, lz = fz - sin(turn) * 9 + cos(turn) * -9, RM = [0.38, 0, 0.6]; drum(lx, lz, 3.4, 2.9, g + 10, g + 17, RED, RM); drum(lx, lz, 3.9, 3.9, g + 17, g + 17.6, WHITE); drum(lx, lz, 2.1, 2.1, g + 17.6, g + 20.4, [0.75, 0.85, 0.9], [0.08, 0, 1]); drum(lx, lz, 2.6, 0.25, g + 20.4, g + 22.6, RED, RM);
    // the road out to the fort, and the village
    for (let i = 0; i < 26; i++) { const t = i / 26, x = fx - 30 - 300 * t, z = fz + 26 + 230 * t, y = land.H(x, z); if (y > 20) box(x, z, 13, 4.5, y - 4, y + 0.6, 0.65, [0.62, 0.58, 0.52]); }
    for (let i = 0, n = 0; i < 2600 && n < 230; i++) { const x = -760 - 1000 * r(), z = -520 + 900 * r(), y = land.H(x, z); if (y < 62 || Math.abs(land.H(x + 9, z) - y) > 5 || Math.abs(land.H(x, z - 9) - y) > 7) continue; n++;
      const w = 8 + 7 * r(), d = 8 + 5 * r(), h = 5.5 + 5.5 * r() * r() * 1.6, a = 0.2 + 0.25 * (r() - 0.5) + (r() < 0.5 ? PI / 2 : 0), wall = r() < 0.74 ? WHITE : r() < 0.5 ? [0.93, 0.86, 0.70] : [0.86, 0.72, 0.62], q = box(x, z, w, d, y - 5, y + h, a, wall), e = y + h, k = e + 2.4;
      quad(q(-w / 2 - 0.5, -d / 2 - 0.5, e), q(-w / 2 - 0.5, 0, k), q(w / 2 + 0.5, 0, k), q(w / 2 + 0.5, -d / 2 - 0.5, e), TILE); quad(q(w / 2 + 0.5, d / 2 + 0.5, e), q(w / 2 + 0.5, 0, k), q(-w / 2 - 0.5, 0, k), q(-w / 2 - 0.5, d / 2 + 0.5, e), TILE); tri(q(-w / 2, -d / 2, e), q(-w / 2, d / 2, e), q(-w / 2, 0, k), wall); tri(q(w / 2, d / 2, e), q(w / 2, -d / 2, e), q(w / 2, 0, k), wall);
      for (let f = 0; f < min(3, (h - 2) / 3); f++) for (let s = 0; s < 3; s++) { const u = (-0.32 + 0.32 * s) * w; quad(q(u - 0.6, -d / 2 - 0.06, y + 1.4 + f * 3), q(u - 0.6, -d / 2 - 0.06, y + 3 + f * 3), q(u + 0.6, -d / 2 - 0.06, y + 3 + f * 3), q(u + 0.6, -d / 2 - 0.06, y + 1.4 + f * 3), [0.22, 0.27, 0.32], [0.2, 0, 1]); } }
    return { p, c, m, crease: 0.95 };
  }
  const API = { build };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).town = API;
})(typeof window !== 'undefined' ? window : globalThis);
