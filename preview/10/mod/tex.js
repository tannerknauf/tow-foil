// Textures worked out once at the start: a real wind-sea surface that loops in time, foam lace, and the 3D noise behind the clouds.
(function (root) {
  const { PI, sin, cos, sqrt, exp, floor, min, max, round, hypot, abs, pow } = Math, TAU = 2 * PI;
  const seeded = a => { let s = a | 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

  /* ---- in-place 2D FFT, n x n ---- */
  function fft2(re, im, n) {
    const bits = Math.log2(n), C = new Float32Array(n / 2), S = new Float32Array(n / 2), r = new Float32Array(n), q = new Float32Array(n), rev = new Uint16Array(n);
    for (let i = 0; i < n / 2; i++) { C[i] = cos(TAU * i / n); S[i] = sin(TAU * i / n); }
    for (let i = 0; i < n; i++) { let v = 0; for (let b = 0; b < bits; b++) if (i >> b & 1) v |= 1 << bits - 1 - b; rev[i] = v; }
    const line = (o, st) => {
      for (let i = 0; i < n; i++) { r[rev[i]] = re[o + i * st]; q[rev[i]] = im[o + i * st]; }
      for (let len = 2; len <= n; len <<= 1) { const h = len >> 1, step = n / len; for (let i = 0; i < n; i += len) for (let j = 0, k = 0; j < h; j++, k += step) { const a = i + j, b = a + h, x = r[b] * C[k] - q[b] * S[k], y = r[b] * S[k] + q[b] * C[k]; r[b] = r[a] - x; q[b] = q[a] - y; r[a] += x; q[a] += y; } }
      for (let i = 0; i < n; i++) { re[o + i * st] = r[i]; im[o + i * st] = q[i]; }
    };
    for (let y = 0; y < n; y++) line(y * n, 1); for (let x = 0; x < n; x++) line(x, n);
  }

  // The wind sea: a directional wave spectrum over a square that repeats, FR moments through one loop of LOOP seconds.
  // rgba = slope x, slope z, height, sharpness of the crests; scaled to fit 0..255.
  const SEA = { N: 128, FR: 24, TILE: 34, LOOP: 9 };
  function sea() {
    const { N, FR, TILE, LOOP } = SEA, n2 = N * N, rand = seeded(71), h0r = new Float32Array(n2), h0i = new Float32Array(n2), W = new Float32Array(n2), KX = new Float32Array(n2), KZ = new Float32Array(n2);
    const gauss = () => sqrt(-2 * Math.log(rand() + 1e-9)) * cos(TAU * rand()), kp = TAU / 11;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, kx = TAU / TILE * (x < N / 2 ? x : x - N), kz = TAU / TILE * (y < N / 2 ? y : y - N), k = hypot(kx, kz); KX[i] = kx; KZ[i] = kz; if (!k || k > TAU / TILE * N * 0.46) continue;
      const c = kz / k, spread = 0.10 + 0.90 * (c > 0 ? pow(c, 3) : 0.12 * c * c), S = exp(-1.25 * (kp / k) ** 2) / k ** 4.1 * spread;       // a touch flatter than fully developed, so the small waves keep their bite
      const a = sqrt(S); h0r[i] = a * gauss(); h0i[i] = a * gauss();
      const w = sqrt(9.81 * k); W[i] = max(1, round(w * LOOP / TAU)) * TAU / LOOP;                                  // whole turns per loop
    }
    const out = new Uint8Array(n2 * 4 * FR), fields = []; let ms = 0, mh = 0, mj = 0;
    for (let f = 0; f < FR; f++) {
      const t = LOOP * f / FR, ar = new Float32Array(n2), ai = new Float32Array(n2), br = new Float32Array(n2), bi = new Float32Array(n2);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = y * N + x, j = ((N - y) % N) * N + (N - x) % N, c = cos(W[i] * t), s = sin(W[i] * t);
        const hr = h0r[i] * c + h0i[i] * s + h0r[j] * c + h0i[j] * s, hi = h0i[i] * c - h0r[i] * s - h0i[j] * c + h0r[j] * s;     // h(k,t), kept real in space
        // two real fields in one complex transform: slope x + i slope z, and height + i curvature
        const sxr = -KX[i] * hi, sxi = KX[i] * hr, szr = -KZ[i] * hi, szi = KZ[i] * hr, k = hypot(KX[i], KZ[i]);
        ar[i] = sxr - szi; ai[i] = sxi + szr;
        const cr = k * hr, ci = k * hi; br[i] = hr - ci; bi[i] = hi + cr;
      }
      fft2(ar, ai, N); fft2(br, bi, N); fields.push([ar, ai, br, bi]);
      for (let i = 0; i < n2; i += 7) { ms += ar[i] * ar[i] + ai[i] * ai[i]; mh += br[i] * br[i]; mj += bi[i] * bi[i]; }
    }
    const cnt = FR * Math.ceil(n2 / 7), rs = sqrt(ms / cnt / 2), rh = sqrt(mh / cnt), rj = sqrt(mj / cnt);
    // one root mean square = 32 steps either side of the middle
    for (let f = 0, o = 0; f < FR; f++) { const [a, b, c, d] = fields[f]; for (let i = 0; i < n2; i++) { out[o++] = 128 + max(-127, min(127, a[i] / rs * 32)); out[o++] = 128 + max(-127, min(127, b[i] / rs * 32)); out[o++] = 128 + max(-127, min(127, c[i] / rh * 32)); out[o++] = 128 + max(-127, min(127, d[i] / rj * 32)); } }
    return { data: out, hOverS: rh / rs };                             // height in metres when the slope has an r.m.s. of 1
  }

  /* ---- foam: sheets of bubbles that tear into lace. r = how soon it breaks up, g = churned heaps, domes on domes with folds between them, b = soft lumps, a = streaks ---- */
  function cells(n, m, seed) {                                       // distance to the nearest two of m x m jittered points, on a tile
    const rand = seeded(seed), P = new Float32Array(m * m * 2); for (let i = 0; i < P.length; i++) P[i] = rand(); const out = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * m, v = y / n * m, ix = floor(u), iy = floor(v); let a = 9, b = 9;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const cx = (ix + i + m) % m, cy = (iy + j + m) % m, k = (cy * m + cx) * 2, dx = ix + i + P[k] - u, dy = iy + j + P[k + 1] - v, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      out[y * n + x] = sqrt(b) - sqrt(a);
    }
    return out;
  }
  function smooth(n, m, seed) {
    const rand = seeded(seed), G = Float32Array.from({ length: m * m }, rand), out = new Float32Array(n * n), f = t => t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0; y < n; y++) { const v = y / n * m, iy = floor(v), fy = f(v - iy), a = iy * m, b = (iy + 1) % m * m; for (let x = 0; x < n; x++) { const u = x / n * m, ix = floor(u), fx = f(u - ix), jx = (ix + 1) % m; out[y * n + x] = (G[a + ix] * (1 - fx) + G[a + jx] * fx) * (1 - fy) + (G[b + ix] * (1 - fx) + G[b + jx] * fx) * fy; } }
    return out;
  }
  function heaps(n, m, seed, R) {                                    // round domes leaning on one another, 0 in the creases .. 1 on top
    const rand = seeded(seed), P = new Float32Array(m * m * 3); for (let i = 0; i < P.length; i++) P[i] = rand(); const out = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * m, v = y / n * m, ix = floor(u), iy = floor(v); let s = 0;
      for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { const cx = (ix + i + m) % m, cy = (iy + j + m) % m, k = (cy * m + cx) * 3, r = R * (0.72 + 0.5 * P[k + 2]), dx = ix + i + P[k] - u, dy = iy + j + P[k + 1] - v, d = 1 - (dx * dx + dy * dy) / (r * r); if (d > 0) s += Math.exp(9 * sqrt(d)); }
      out[y * n + x] = Math.log(s + 1) / 9;                          // a smooth maximum, so domes melt together a little
    }
    return out;
  }
  function rough(n, m, seed) {                                       // smooth hills and hollows, about -0.6..0.6, with no trace of the squares they are made on
    const rand = seeded(seed), X = new Float32Array(m * m), Y = new Float32Array(m * m), out = new Float32Array(n * n), f = t => t * t * t * (t * (t * 6 - 15) + 10); for (let i = 0; i < m * m; i++) { const a = rand() * TAU; X[i] = cos(a); Y[i] = sin(a); }
    for (let y = 0; y < n; y++) { const v = y / n * m, iy = floor(v), b = v - iy, fb = f(b), r = iy * m, q = (iy + 1) % m * m; for (let x = 0; x < n; x++) { const u = x / n * m, i = floor(u), a = u - i, fa = f(a), j = (i + 1) % m, p0 = X[r + i] * a + Y[r + i] * b, p1 = X[r + j] * (a - 1) + Y[r + j] * b, p2 = X[q + i] * a + Y[q + i] * (b - 1), p3 = X[q + j] * (a - 1) + Y[q + j] * (b - 1), t = p0 + (p1 - p0) * fa; out[y * n + x] = t + (p2 + (p3 - p2) * fa - t) * fb; } }
    return out;
  }
  function domes(n, m, seed, wx, wy, k) {                            // round heads crowding each other, pulled about by the churn wx, wy
    const rand = seeded(seed), P = new Float32Array(m * m * 3), out = new Float32Array(n * n); for (let i = 0; i < P.length; i++) P[i] = rand();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const o = y * n + x, u = (x + k * wx[o]) / n * m + m, v = (y + k * wy[o]) / n * m + m, ix = floor(u), iy = floor(v); let s = 0;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = ((iy + j) % m * m + (ix + i) % m) * 3, r = 0.62 + 0.36 * P[q + 2], dx = ix + i + P[q] - u, dy = iy + j + P[q + 1] - v, d = 1 - (dx * dx + dy * dy) / (r * r); if (d > 0) s = max(s, sqrt(d) * r); }
      out[o] = s;
    }
    return out;
  }
  function foam(n = 512) {
    const out = new Uint8Array(n * n * 4), wx = smooth(n, 6, 5), wy = smooth(n, 6, 6), c1 = cells(n, 9, 11), c2 = cells(n, 21, 12), c3 = cells(n, 52, 13), s1 = smooth(n, 5, 21), s2 = smooth(n, 13, 22), s3 = smooth(n, 31, 23), s4 = smooth(n, 71, 24);
    const gx = rough(n, 6, 5), gy = rough(n, 6, 6), d1 = domes(n, 8, 41, gx, gy, 70), d2 = domes(n, 19, 42, gx, gy, 50), d3 = domes(n, 45, 43, gx, gy, 30), d4 = domes(n, 100, 44, gx, gy, 14), r1 = rough(n, 5, 21), r2 = rough(n, 11, 22), r3 = rough(n, 24, 23), r4 = rough(n, 53, 24), r5 = rough(n, 110, 25);
    const at = (F, x, y) => F[((y % n + n) % n | 0) * n + ((x % n + n) % n | 0)], byte = v => 255 * max(0, min(1, v));
    for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, dx = (wx[i] - 0.5) * 62, dy = (wy[i] - 0.5) * 62, a = at(c1, x + dx, y + dy), b = at(c2, x + 0.6 * dx, y + 0.6 * dy), c = at(c3, x + 0.3 * dx, y);
      const web = 1 - min(1, 1.9 * a) * 0.52 - min(1, 1.7 * b) * 0.31 - min(1, 1.4 * c) * 0.17;           // 1 on the threads, 0 in the middle of the holes
      const lump = 0.45 * s1[i] + 0.28 * s2[i] + 0.17 * s3[i] + 0.10 * s4[i];
      out[o++] = byte(0.78 * web + 0.44 * (lump - 0.28)); out[o++] = byte(0.58 + 1.119 * (0.38 * d1[i] + 0.29 * d2[i] + 0.20 * d3[i] + 0.13 * d4[i] - 0.665));
      out[o++] = byte(0.462 + 0.871 * (0.45 * r1[i] + 0.28 * r2[i] + 0.17 * r3[i] + 0.10 * r4[i])); out[o++] = byte(0.471 + 1.08 * (0.46 * r2[i] + 0.29 * r3[i] + 0.17 * r4[i] + 0.08 * r5[i]));
    }
    return out;
  }

  /* ---- bubbles: r = how far each one domes up, g = the bright skin round its edge, b = big ones only, a = fine froth between them ---- */
  function bubbles(n = 512) {
    const rand = seeded(91), H = new Float32Array(n * n), E = new Float32Array(n * n), T = new Float32Array(n * n), fine = heaps(n, 74, 92, 0.72), grit = heaps(n, 33, 93, 0.70);
    for (let q = 0; q < 9000; q++) {                                   // big ones first, small ones crowd into the gaps
      const big = q < 60, r = big ? 5 + 5 * rand() ** 2 : q < 700 ? 3 + 2.5 * rand() : 1.3 + 1.7 * rand(), cx = rand() * n, cy = rand() * n; if (!big && H[floor(cy) * n + floor(cx)] > 0.02) continue;
      for (let y = Math.ceil(cy - r); y <= cy + r; y++) for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
        const d = ((x - cx) ** 2 + (y - cy) ** 2) / (r * r); if (d >= 1) continue; const i = (y % n + n) % n * n + (x % n + n) % n, h = sqrt(1 - d); if (h * r < T[i]) continue;
        T[i] = h * r; H[i] = h; E[i] = max(0, min(1, (sqrt(d) - 0.70) / 0.22)) * min(1, (1 - d) * 9);
      }
    }
    const out = new Uint8Array(n * n * 4); for (let i = 0, o = 0; i < n * n; i++) { out[o++] = 255 * H[i]; out[o++] = 255 * E[i]; out[o++] = 255 * min(1, T[i] / 24); out[o++] = 255 * min(1, 0.55 * fine[i] + 0.45 * grit[i]); }
    return out;
  }

  /* ---- clouds: r = billowing shapes, g = finer wisps, on a cube that repeats ---- */
  function cloud(n = 48) {
    const out = new Uint8Array(n * n * n * 2), pts = (m, s) => { const r = seeded(s), a = new Float32Array(m * m * m * 3); for (let i = 0; i < a.length; i++) a[i] = r(); return a; }, val = (m, s) => Float32Array.from({ length: m * m * m }, seeded(s));
    const w = (P, m, x, y, z) => { x *= m; y *= m; z *= m; const X = floor(x), Y = floor(y), Z = floor(z); let b = 9; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const o = (((Z + k + m) % m * m + (Y + j + m) % m) * m + (X + i + m) % m) * 3, dx = X + i + P[o] - x, dy = Y + j + P[o + 1] - y, dz = Z + k + P[o + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < b) b = d; } return 1 - min(1, sqrt(b)); };
    const v = (G, m, x, y, z) => { x *= m; y *= m; z *= m; const X = floor(x), Y = floor(y), Z = floor(z), f = t => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), c = f(z - Z), g = (i, j, k) => G[((Z + k) % m * m + (Y + j) % m) * m + (X + i) % m]; const l = (p, q, t) => p + (q - p) * t; return l(l(l(g(0, 0, 0), g(1, 0, 0), a), l(g(0, 1, 0), g(1, 1, 0), a), b), l(l(g(0, 0, 1), g(1, 0, 1), a), l(g(0, 1, 1), g(1, 1, 1), a), b), c); };
    const A = pts(4, 1), B = pts(8, 2), C = pts(15, 3), G1 = val(4, 4), G2 = val(8, 5), G3 = val(16, 6);
    for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const X = (x + 0.5) / n, Y = (y + 0.5) / n, Z = (z + 0.5) / n, p = 0.55 * v(G1, 4, X, Y, Z) + 0.30 * v(G2, 8, X, Y, Z) + 0.15 * v(G3, 16, X, Y, Z), w1 = w(A, 4, X, Y, Z), w2 = w(B, 8, X, Y, Z), w3 = w(C, 15, X, Y, Z);
      const wf = 0.62 * w1 + 0.26 * w2 + 0.12 * w3; out[o++] = 255 * max(0, min(1, (p - (1 - wf) * 0.62) / (1 - (1 - wf) * 0.62) * 0.9 + 0.18)); out[o++] = 255 * max(0, min(1, 0.6 * w2 + 0.4 * w3));
    }
    return { n, data: out };
  }
  const API = { SEA, sea, foam, bubbles, cloud, smooth, seeded };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).tex = API;
})(typeof window !== 'undefined' ? window : globalThis);
