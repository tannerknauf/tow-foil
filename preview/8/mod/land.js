// The coast behind each spot as real ground: a height map, worn down by running water, then turned into a mesh seen from the sea.
// Local frame: x along the coast (+ = left when facing the shore), z inland, metres; the viewer sits near (0, -OFF).
(function (root) {
  const T = typeof module !== 'undefined' ? require('./tex.js') : root.Foil.tex;
  const { floor, min, max, sqrt, abs, sin, cos, exp, hypot, pow, PI, atan2 } = Math;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, step = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const G = (() => { const r = T.seeded(9), a = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = r(); return a; })();
  function noise(x, y) { const X = floor(x), Y = floor(y), f = x - X, g = y - Y, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10), a = (Y & 255) << 8, b = ((Y + 1) & 255) << 8, i = X & 255, j = (X + 1) & 255; return mix(mix(G[a + i], G[a + j], u), mix(G[b + i], G[b + j], u), v); }
  const ridge = (x, y) => 1 - abs(2 * noise(x, y) - 1);
  const fbm = (x, y, o) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, y); const q = 1.62 * x - 1.21 * y + 13.1; y = 1.21 * x + 1.62 * y + 7.7; x = q; a *= 0.5; } return s; };

  // W, D: size of the carved map; NX, NZ its cells. drops: how much rain. far: how far the ground is drawn
  const SPOT = {
    napali: { W: 13500, D: 9200, z0: -5600, OFF: 2150, far: 6500, drops: 60000, hard: 0.22,
      h(x, z) {
        const zc = 260 * noise(x / 900, 3.3) + 130 * noise(x / 330, 8.1) - (x > 0 ? 5000 * step(1900, 5900, x) : 2300 * step(1900, 5600, -x)), w = x + 240 * (noise(x / 800, z / 700) - 0.5), s = z - zc;
        const spur = pow(ridge(w / 860 + 0.37, 1.7 + z / 7000), 1.9), spur2 = ridge(w / 520 + 4.4, 5.1 + z / 2600), face = step(-20, mix(1900, 520, spur), s);          // spurs run out to the sea, valleys hang between them
        const H = mix(300, 1060, spur) * (0.84 + 0.30 * noise(x / 1900, 6.6)) + 330 * spur2 * step(60, 620, s) + 210 * (fbm(x / 700, z / 700, 4) - 0.5);
        return max(-30, H * face * (0.72 + 0.28 * step(300, 2400, s)) + s * 0.05 - 8);
      } },
    nazare: { W: 5600, D: 3000, OFF: 1150, far: 7000, drops: 26000, hard: 0.16,
      h(x, z) {
        const px = x + 420, tip = -760, edge = 40 * noise(x / 90, z / 90) + 26 * noise(z / 38, 4.4);                                    // the headland: a flat-topped promontory pushed out towards the waves
        const front = tip + 0.9 * max(0, -px - 90) * 0.28, side = step(14, -16, px + edge * 0.6 - 0.10 * (z - tip)), out = step(front - 4, front + 26, z + edge * 0.7);
        const top = mix(36, 118, step(-50, -420, px)) + 14 * (fbm(x / 260, z / 260, 3) - 0.5), head = side * out * top;
        const beach = z < 0 ? -6 : 2.5 + z * 0.018, dune = step(120, 420, z) * (9 + 34 * fbm(x / 420, z / 380, 4)) + step(500, 2600, z) * 80 * fbm(x / 1500 + 4, z / 1200, 4);
        return max(head > 1 ? head + 2 : -30, beach + (z > 60 ? dune : 0));
      } },
    peahi: { W: 9000, D: 3200, OFF: 1250, far: 24000, drops: 52000, hard: 0.22,
      h(x, z) {
        const zc = 150 * noise(x / 620, 2.2) + 70 * noise(x / 210, 7.4), s = z - zc, gulch = pow(ridge(x / 520 + 0.35 * noise(z / 500, 3), 3.1 + z / 7000), 5);
        const top = 78 + 34 * noise(x / 1500, 5) + 0.052 * max(0, s) + 16 * (fbm(x / 300, z / 300, 4) - 0.5);
        return max(-30, top * step(-6, 78, s) - gulch * (62 + 0.02 * max(0, s)) * step(-60, 200, s) * step(3000, 1500, s) - 3);
      },
      // the volcano, far behind: one long smooth dome
      beyond(x, z) { const r = hypot((x - 5200) / 1.35, z - 17500), v = 2900 * exp(-pow(r / 8800, 1.55)); return v * (0.94 + 0.12 * fbm(x / 2600, z / 2600, 4)) + 140; } },
  };

  // Rain: each drop runs downhill, picks up ground where it is fast and steep, leaves it where it slows.
  function erode(h, nx, nz, cell, drops, hard, seed) {
    const r = T.seeded(seed), at = (x, z) => { const X = min(nx - 2, max(0, floor(x))), Z = min(nz - 2, max(0, floor(z))), f = x - X, g = z - Z, i = Z * nx + X, a = h[i], b = h[i + 1], c = h[i + nx], d = h[i + nx + 1]; return [a * (1 - f) * (1 - g) + b * f * (1 - g) + c * (1 - f) * g + d * f * g, (b - a) * (1 - g) + (d - c) * g, (c - a) * (1 - f) + (d - b) * f, i, f, g]; };
    for (let n = 0; n < drops; n++) {
      let x = r() * (nx - 3) + 1, z = r() * (nz - 3) + 1, dx = 0, dz = 0, v = 1, w = 1, s = 0, o = at(x, z); if (o[0] < 4) continue;
      for (let k = 0; k < 44; k++) {
        dx = dx * 0.12 - o[1] * 0.88; dz = dz * 0.12 - o[2] * 0.88; const l = hypot(dx, dz); if (l < 1e-5) break; dx /= l; dz /= l; x += dx; z += dz; if (x < 1 || z < 1 || x > nx - 3 || z > nz - 3) break;
        const q = at(x, z), fall = q[0] - o[0], i = o[3], f = o[4], g = o[5], put = m => { h[i] += m * (1 - f) * (1 - g); h[i + 1] += m * f * (1 - g); h[i + nx] += m * (1 - f) * g; h[i + nx + 1] += m * f * g; };
        const cap = max(-fall / cell, 0.02) * v * w * 5.5 * cell * 0.12;
        if (fall > 0) { const m = min(fall, s); put(m); s -= m; } else if (s > cap) { const m = (s - cap) * 0.25; put(m); s -= m; } else { const m = min((cap - s) * hard, -fall * 0.8); put(-m); s += m; }
        v = sqrt(max(0.05, v * v - fall / cell * 1.4)) * 0.97; w *= 0.972; o = q; if (q[0] < 0) break;
      }
    }
  }

  const done = {};
  function build(id, sun) {
    const key = id + sun[1].toFixed(3); if (done[key]) return done[key];
    const S = SPOT[id], nx = 512, nz = id === 'napali' ? 360 : 192, cx = S.W / nx, cz = S.D / nz, h = new Float32Array(nx * nz), z0 = S.z0 || (id === 'nazare' ? -900 : -120);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = S.h((i + 0.5) * cx - S.W / 2, (j + 0.5) * cz + z0);
    erode(h, nx, nz, cx, S.drops, S.hard, 5);
    for (let p = 0; p < 5; p++) { const o = h.slice(); for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const q = j * nx + i, m = 0.25 * (o[q - 1] + o[q + 1] + o[q - nx] + o[q + nx]); h[q] = o[q] + (m - o[q]) * clamp(abs(m - o[q]) / (cx * 0.5), 0.15, 0.75); } }        // take the needle points off
    const H = (x, z) => {                                             // smooth lookup, metres in and out
      const u = clamp((x + S.W / 2) / cx - 0.5, 1, nx - 3), v = clamp((z - z0) / cz - 0.5, 1, nz - 3), X = floor(u), Z = floor(v), f = u - X, g = v - Z, c = (a, b, e, d, t) => b + 0.5 * t * (e - a + t * (2 * a - 5 * b + 4 * e - d + t * (3 * (b - e) + d - a)));
      const row = k => { const o = (Z + k) * nx + X; return c(h[o - 1], h[o], h[o + 1], h[o + 2], f); }; return c(row(-1), row(0), row(1), row(2), g);
    };
    // slope, sunlight and openness to the sky, baked over the map
    const tex = new Uint8Array(nx * nz * 4), sl = hypot(sun[0], sun[2]), sx = sun[0] / sl, sz = sun[2] / sl, st = sun[1] / sl;       // sun seen from the land: x left, z inland
    for (let j = 0, o = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = (i + 0.5) * cx - S.W / 2, z = (j + 0.5) * cz + z0, y = h[j * nx + i], L = h[j * nx + max(0, i - 1)], R = h[j * nx + min(nx - 1, i + 1)], D = h[max(0, j - 1) * nx + i], U = h[min(nz - 1, j + 1) * nx + i];
      const gx = (R - L) / (2 * cx), gz = (U - D) / (2 * cz), n = 1 / sqrt(1 + gx * gx + gz * gz); let lit = 1, open = 0;
      for (let k = 1; k < 26; k++) { const d = k * k * 1.6 + k * 14; const over = (H(x + sx * d, z + sz * d) - y - st * d) / (d * 0.10 + 6); if (over > -1) lit = min(lit, clamp(-over, 0, 1)); if (lit <= 0) break; }
      for (let a = 0; a < 8; a++) { const ca = cos(a * PI / 4), sa = sin(a * PI / 4); let m = 0; for (const d of [35, 110, 260]) m = max(m, (H(x + ca * d, z + sa * d) - y) / d); open += 1 - m / sqrt(1 + m * m); }
      tex[o++] = 127.5 + 127.5 * -gx * n; tex[o++] = 127.5 + 127.5 * -gz * n; tex[o++] = 255 * lit; tex[o++] = 255 * open / 8;
    }
    // the mesh fans out from the viewer: fine across the view, coarser with distance
    const A = id === 'napali' ? 2.5 : 1.95, NA = 900, rows = []; let d = S.OFF * (id === 'nazare' ? 0.30 : 0.80); while (d < S.far) { rows.push(d); d *= id === 'napali' ? 1.009 : d < S.OFF + 1500 ? 1.014 : 1.04; }          // close rows: a thin ridge between two far ones turns into a string of beads
    const NR = rows.length, pos = new Float32Array((NA + 1) * NR * 3), idx = new Uint32Array(NA * (NR - 1) * 6);
    for (let j = 0, o = 0; j < NR; j++) for (let i = 0; i <= NA; i++) {
      const a = (i / NA * 2 - 1) * A, x = rows[j] * sin(a), z = rows[j] * cos(a) - S.OFF; let y;
      const inside = min(step(S.W / 2, S.W / 2 - 700, abs(x)), step(z0 + S.D, z0 + S.D - 500, z)); y = z < z0 + 5 ? -30 : H(x, z);
      const b = S.beyond ? S.beyond(x, z) : id === 'nazare' ? 30 : 0; y = mix(b, y, inside);
      { const q = abs(a) + 0.10 * (noise(rows[j] / 1400, 5.5 + (a > 0 ? 9 : 0)) - 0.5) + 0.05 * (noise(rows[j] / 260, a * 9) - 0.5), k = step(A - 0.10, A - 0.62, q); y = mix(-30, y, pow(k, 0.8)); }      // the coast runs down to the sea at both ends
      if (y > 12) { const k = min(1, y / 120) * inside; y += k * ((ridge(x / 61, z / 61) - 0.5) * 17 + (noise(x / 23, z / 23) - 0.5) * 10 + (noise(x / 9, z / 9) - 0.5) * 4) * (id === 'napali' ? 1 : 0.32);
        const e = 14, gx = (H(x + e, z) - H(x - e, z)) / (2 * e), gz = (H(x, z + e) - H(x, z - e)) / (2 * e), g = hypot(gx, gz), q = x + 60 * noise(x / 300, z / 300);         // rain cuts flutes straight down the steep faces
        y -= k * step(0.55, 1.5, g) * abs(gz) / (g + 0.01) * (pow(1 - ridge(q / 88, z / 1500), 1.5) * 34 + pow(1 - ridge(q / 37 + 5, z / 700), 1.5) * 15) * (id === 'napali' ? 1 : 0.4); }
      pos[o++] = x; pos[o++] = y; pos[o++] = z;
    }
    // smooth normals, so the flat triangles do not show as a weave
    const nor = new Int8Array((NA + 1) * NR * 4), pt = (j, i, k) => pos[(min(NR - 1, max(0, j)) * (NA + 1) + min(NA, max(0, i))) * 3 + k];
    for (let j = 0, o = 0; j < NR; j++) for (let i = 0; i <= NA; i++, o += 4) {
      const ax = pt(j, i + 1, 0) - pt(j, i - 1, 0), ay = pt(j, i + 1, 1) - pt(j, i - 1, 1), az = pt(j, i + 1, 2) - pt(j, i - 1, 2), bx = pt(j + 1, i, 0) - pt(j - 1, i, 0), by = pt(j + 1, i, 1) - pt(j - 1, i, 1), bz = pt(j + 1, i, 2) - pt(j - 1, i, 2);
      let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = hypot(x, y, z) * (y < 0 ? -1 : 1) || 1; nor[o] = 127 * x / l; nor[o + 1] = 127 * y / l; nor[o + 2] = 127 * z / l;
    }
    for (let j = 0, o = 0; j < NR - 1; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; idx[o++] = a; idx[o++] = b; idx[o++] = a + 1; idx[o++] = a + 1; idx[o++] = b; idx[o++] = b + 1; }
    return done[key] = { pos, nor, idx, tex, nx, nz, W: S.W, D: S.D, z0, OFF: S.OFF, H, h };
  }
  const API = { build, SPOT, noise, fbm };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).land = API;
})(typeof window !== 'undefined' ? window : globalThis);
