// One human body: sculpted as a smooth volume at the start, then bent by a skeleton. Used for the surfer, the ski driver and the boat crew.
// Rest pose: standing, arms a little out. +x his left, +y up, +z the way he faces, metres.
(function (root) {
  const { sqrt, min, max, abs, exp, hypot, floor } = Math, BONES = 17;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, step = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => hypot(a[0], a[1], a[2]), unit = (a, d) => { const l = len(a); return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : (d || [0, 1, 0]).slice(); };
  const X = v => [-v[0], v[1], v[2]];
  const R = { P: [0, 0.965, -0.005], C: [0, 1.295, -0.005], nk: [0, 1.475, -0.020], hc: [0, 1.645, 0.012], hip: [0.095, 0.915, 0], kn: [0.112, 0.490, 0.018], an: [0.122, 0.082, -0.030], toe: [0.150, 0.030, 0.165], sh: [0.180, 1.420, -0.015], el: [0.345, 1.186, -0.030], wr: [0.470, 0.965, 0.012], ha: [0.536, 0.848, 0.035] };

  /* ---- the sculpture: left half only, mirrored ---- */
  const cone = (a, b, r0, r1) => { const d = sub(b, a), l2 = dot(d, d); return p => { const v = sub(p, a), t = clamp(dot(v, d) / l2, 0, 1); return hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t) - (r0 + (r1 - r0) * t); }; };
  const egg = (c, r) => p => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k = sqrt(x * x + y * y + z * z), g = hypot(x / r[0], y / r[1], z / r[2]); return k < 1e-4 ? -min(...r) : k * (k - 1) / g; };
  const L = (a, b, t) => add(a, sub(b, a), t);
  // [shape, how softly it melts into the rest, part] part: 0 trunk, 1 arm, 2 leg, 3 head
  const S = [
    [egg([0, 1.300, 0.000], [0.150, 0.178, 0.104]), 0.05, 0], [egg([0.062, 1.335, 0.050], [0.090, 0.078, 0.066]), 0.035, 0], [egg([0.095, 1.270, -0.040], [0.080, 0.150, 0.070]), 0.04, 0],
    [egg([0, 1.120, 0.004], [0.124, 0.140, 0.090]), 0.06, 0], [egg([0, 0.975, -0.004], [0.150, 0.100, 0.100]), 0.05, 0], [egg([0.074, 0.930, -0.058], [0.086, 0.092, 0.074]), 0.035, 0],
    [cone([0.02, 1.470, -0.030], [0.150, 1.440, -0.025], 0.052, 0.046), 0.04, 0], [cone([0, 1.44, -0.022], [0, 1.560, -0.004], 0.060, 0.054), 0.035, 0],
    [egg([0.188, 1.408, -0.016], [0.064, 0.070, 0.062]), 0.035, 1], [cone(L(R.sh, R.el, 0.05), L(R.sh, R.el, 0.62), 0.050, 0.046), 0.03, 1], [egg(add(L(R.sh, R.el, 0.50), [0.004, 0, 0.012]), [0.044, 0.078, 0.044]), 0.03, 1], [cone(L(R.sh, R.el, 0.5), R.el, 0.044, 0.037), 0.03, 1],
    [cone(R.el, L(R.el, R.wr, 0.32), 0.038, 0.043), 0.03, 1], [cone(L(R.el, R.wr, 0.32), R.wr, 0.043, 0.0255), 0.03, 1], [cone(add(R.wr, [0, 0, 0.004]), L(R.wr, R.ha, 0.62), 0.023, 0.030), 0.018, 1], [cone(add(L(R.wr, R.ha, 0.45), [0, 0, -0.012]), add(L(R.wr, R.ha, 0.66), [0, 0, 0.022]), 0.022, 0.021), 0.014, 1],
    [cone(add(R.hip, [0.008, 0.02, -0.004]), L(R.hip, R.kn, 0.55), 0.092, 0.071), 0.04, 2], [cone(L(R.hip, R.kn, 0.5), R.kn, 0.073, 0.052), 0.03, 2], [egg(add(L(R.hip, R.kn, 0.45), [0.008, 0, 0.026]), [0.060, 0.170, 0.056]), 0.035, 2], [egg(add(R.kn, [0, 0.004, 0.026]), [0.040, 0.050, 0.034]), 0.02, 2],
    [cone(R.kn, L(R.kn, R.an, 0.35), 0.050, 0.050), 0.03, 2], [egg(add(L(R.kn, R.an, 0.27), [0.004, 0, -0.026]), [0.047, 0.112, 0.046]), 0.03, 2], [cone(L(R.kn, R.an, 0.35), R.an, 0.047, 0.032), 0.03, 2],
    [egg(add(R.an, [0, -0.030, -0.028]), [0.030, 0.036, 0.034]), 0.02, 2], [cone(add(R.an, [0.002, -0.022, 0.010]), [0.140, 0.040, 0.095], 0.035, 0.029), 0.025, 2], [cone([0.128, 0.026, 0.105], [0.137, 0.022, 0.182], 0.024, 0.017), 0.016, 2], [cone([0.163, 0.024, 0.095], [0.178, 0.020, 0.150], 0.021, 0.014), 0.016, 2],
    // head
    [egg([0, 1.672, -0.008], [0.077, 0.094, 0.098]), 0.02, 3], [egg([0, 1.612, 0.030], [0.058, 0.074, 0.066]), 0.025, 3], [egg([0, 1.572, 0.062], [0.030, 0.026, 0.028]), 0.022, 3], [cone([0, 1.654, 0.092], [0, 1.622, 0.112], 0.009, 0.0135), 0.012, 3], [egg([0.011, 1.619, 0.101], [0.010, 0.008, 0.010]), 0.008, 3],
    [egg([0, 1.676, 0.079], [0.052, 0.013, 0.018]), 0.014, 3], [egg([0, 1.590, 0.094], [0.024, 0.006, 0.010]), 0.008, 3], [egg([0, 1.5815, 0.092], [0.021, 0.006, 0.010]), 0.008, 3], [egg([0.079, 1.640, 0.000], [0.010, 0.030, 0.019]), 0.008, 3],
  ];
  // tow vest, a separate padded layer over the wetsuit; hair; wraparound glasses
  const VEST = [egg([0, 1.290, 0.002], [0.180, 0.190, 0.134]), egg([0.060, 1.340, 0.052], [0.106, 0.100, 0.088]), egg([0.060, 1.33, -0.070], [0.108, 0.140, 0.062])];
  const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
  function parts(p) { const d = [9, 9, 9, 9]; for (const [f, k, g] of S) d[g] = smin(d[g], f(p), k); return d; }
  function sdf(p0) {
    const p = [abs(p0[0]), p0[1], p0[2]], d = parts(p); let s = smin(d[0], d[1], 0.045); s = smin(s, d[2], 0.035); s = smin(s, d[3], 0.022);
    // vest: open at the arms, the neck and the waist
    let v = VEST[0](p); for (let i = 1; i < 3; i++) v = smin(v, VEST[i](p), 0.05); const arm = hypot((p[1] - 1.405) / 1.15, p[2] + 0.012) - 0.082, hole = max(0.128 - p[0], arm), neck = hypot(p[0], (p[2] - 0.022) * 0.9) - 0.088;
    v = max(v, -(p[0] > 0.10 ? min(arm, 9) : 9) + 0.0); v = max(v, 1.085 - p[1]); v = max(v, p[1] - 1.462); v = max(v, -(p[1] > 1.36 ? neck : 9)); v = max(v, p[0] - 0.176); s = min(s, smin(v, v, 0.001) + 0.004);
    // hair, short and a bit ruffled by the salt
    const hair = max(egg([0, 1.684, -0.018], [0.0865, 0.100, 0.106])(p) + 0.0035 * Math.sin(p[0] * 150 + p[2] * 60) * Math.sin(p[1] * 90 + p[2] * 130), max((1.716 - 0.62 * max(0, 0.055 - p[2]) - 0.25 * max(0, -p[2])) - p[1], -(hypot(p[1] - 1.640, p[2] - 0.004) - 0.030))); s = min(s, hair);
    const g = max(max(egg([0, 1.655, 0.006], [0.0835, 0.090, 0.104])(p), abs(p[1] - 1.6545) - 0.0165 + 0.05 * max(0, 0.02 - p[0]) + 0.10 * max(0, 0.055 - p[2])), 0.004 - p[2]); s = min(s, g);
    return s;
  }

  /* ---- skin it ---- */
  let made = null;
  function mesh() {
    if (made) return made;
    const h = 0.0118, x0 = -0.6 * h, y0 = -0.012, z0 = -0.200, nx = 52, ny = 152, nz = 37, D = new Float32Array(nx * ny * nz).fill(1), id = new Int32Array(nx * ny * nz).fill(-1), V = [], N = [], I = [];
    const at = (i, j, k) => (k * ny + j) * nx + i;
    for (let k = 0; k < nz; k += 1) for (let j = 0; j < ny; j++) for (let i = 0; i < nx;) { const d = sdf([x0 + i * h, y0 + j * h, z0 + k * h]); D[at(i, j, k)] = d; const skip = d > 3 * h ? min(floor(d / h * 0.6), nx - i - 1) : 0; for (let q = 1; q <= skip; q++) D[at(i + q, j, k)] = d - q * h * 0.9 > 0 ? d - q * h * 0.9 : h; i += skip + 1; }
    const grad = p => { const e = 0.004; return unit([sdf([p[0] + e, p[1], p[2]]) - sdf([p[0] - e, p[1], p[2]]), sdf([p[0], p[1] + e, p[2]]) - sdf([p[0], p[1] - e, p[2]]), sdf([p[0], p[1], p[2] + e]) - sdf([p[0], p[1], p[2] - e])], [0, 1, 0]); };
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {          // one point in every cell the surface passes through
      let m = 0, c = 0, sx = 0, sy = 0, sz = 0; const g = []; for (let q = 0; q < 8; q++) { const v = D[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; g.push(v); if (v < 0) m |= 1 << q; } if (!m || m === 255) continue;
      for (let a = 0; a < 8; a++) for (let b = 0; b < 3; b++) { const e = a | 1 << b; if (e === a || (m >> a & 1) === (m >> e & 1)) continue; const t = g[a] / (g[a] - g[e]); sx += (a & 1) + (b === 0 ? t : 0); sy += (a >> 1 & 1) + (b === 1 ? t : 0); sz += (a >> 2) + (b === 2 ? t : 0); c++; }
      let p = [x0 + (i + sx / c) * h, y0 + (j + sy / c) * h, z0 + (k + sz / c) * h]; for (let q = 0; q < 2; q++) { const n = grad(p), d = sdf(p); p = add(p, n, -d * 0.8); } if (p[0] < 0.0015) p[0] = 0;
      id[at(i, j, k)] = V.length; V.push(p); N.push(grad(p));
    }
    const quad = (a, b, c, d, f) => { if (min(a, b, c, d) < 0) return; if (f) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const s = D[at(i, j, k)] < 0; if (i > 0 || true) { if (i + 1 < nx && s !== D[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s); if (i > 0 && s !== D[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], s); if (i > 0 && s !== D[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s); }
    }
    // weights: along each limb from joint to joint, melting into the trunk at the shoulder and hip
    const n = V.length, v = new Float32Array(n * 2 * 15), i2 = [];
    const chain = (p, js, w) => { let best = 0, bd = 9, bt = 0; for (let i = 0; i + 1 < js.length; i++) { const d = sub(js[i + 1], js[i]), t = clamp(dot(sub(p, js[i]), d) / dot(d, d), 0, 1), q = len(sub(p, add(js[i], d, t))); if (q < bd) { bd = q; best = i; bt = t * len(d); } } const l = len(sub(js[best + 1], js[best])), o = {}; const near = 0.052, a = best > 0 ? 0.5 - 0.5 * step(0, near, bt) : 0, b = best + 2 < js.length ? 0.5 - 0.5 * step(0, near, l - bt) : 0; o[best] = 1 - a - b; if (a) o[best - 1] = a; if (b) o[best + 1] = b; return o; };
    for (let q = 0; q < n; q++) {
      const p = V[q], d = parts(p), W = new Float32Array(BONES), y = p[1], tr = [0, 0, 0, 0, 0];
      { const a = step(1.00, 1.12, y), b = step(1.12, 1.27, y), c = step(1.45, 1.52, y), e = step(1.53, 1.60, y); tr[0] = 1 - a; tr[1] = a * (1 - b); tr[2] = b * (1 - c); tr[3] = c * (1 - e); tr[4] = e; }
      const arm = clamp(0.5 + (min(d[0], d[3]) - d[1]) / 0.05, 0, 1) * step(-0.055, 0.060, dot(sub(p, R.sh), unit(sub(R.el, R.sh)))) * (p[0] > 0.11 ? 1 : 0), leg = (1 - arm) * clamp(0.5 + (d[0] - d[2]) / 0.09, 0, 1) * step(-0.045, 0.100, dot(sub(p, R.hip), unit(sub(R.kn, R.hip))) + 0.10 * step(0.02, 0.10, p[0]) * 0), trunk = max(0, 1 - arm - leg);
      const A = arm ? chain(p, [R.sh, R.el, R.wr, R.ha]) : {}, G = leg ? chain(p, [R.hip, R.kn, R.an, R.toe]) : {}; for (let i = 0; i < 5; i++) W[i] += tr[i] * trunk; for (const i in A) W[5 + +i] += A[i] * arm; for (const i in G) W[11 + +i] += G[i] * leg;
      let occ = 0; for (const e of [0.02, 0.05, 0.11]) occ += clamp(sdf(add(p, N[q], e)) / e, 0, 1); occ = 0.30 + 0.70 * occ / 3;
      const top = [...W].map((w, i) => [w, i]).sort((a, b) => b[0] - a[0]).slice(0, 4), s = top.reduce((a, b) => a + b[0], 0) || 1, mir = b => b < 5 ? b : b < 8 ? b + 3 : b < 11 ? b - 3 : b < 14 ? b + 3 : b - 3;
      for (let m = 0; m < 2; m++) { const o = (q + m * n) * 15, f = m ? -1 : 1; v[o] = p[0] * f; v[o + 1] = p[1]; v[o + 2] = p[2]; v[o + 3] = N[q][0] * f; v[o + 4] = N[q][1]; v[o + 5] = N[q][2]; for (let i = 0; i < 4; i++) { v[o + 6 + i] = m ? mir(top[i][1]) : top[i][1]; v[o + 10 + i] = top[i][0] / s; } v[o + 14] = occ; }
    }
    for (let i = 0; i < I.length; i += 3) { i2.push(I[i], I[i + 1], I[i + 2], I[i] + n, I[i + 2] + n, I[i + 1] + n); }
    return made = { v, i: new Uint32Array(i2), n: n * 2 };
  }

  /* ---- skeleton: j holds where the joints are; each bone goes from its rest place to there ---- */
  // frame: origin, along (y), and a second direction that settles the twist (z)
  function frame(o, d, s) { const y = unit(d), z = unit(sub(s, [y[0] * dot(s, y), y[1] * dot(s, y), y[2] * dot(s, y)]), abs(y[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]), x = cross(y, z); return { o, x, y, z }; }
  const REST = (() => { const f = [], c = (a, b, s) => f.push({ ...frame(a, sub(b, a), s), l: len(sub(b, a)) }); c(R.P, [0, 1.10, -0.005], [0, 0, 1]); c([0, 1.10, -0.005], [0, 1.24, -0.005], [0, 0, 1]); c([0, 1.24, -0.005], R.nk, [0, 0, 1]); c(R.nk, [0, 1.565, 0], [0, 0, 1]); c([0, 1.565, 0], [0, 1.70, 0], [0, 0, 1]);
    for (const m of [v => v, X]) { c(m(R.sh), m(R.el), [0, 0, -1]); c(m(R.el), m(R.wr), [0, 0, -1]); c(m(R.wr), m(R.ha), [0, 0, -1]); }
    const legs = []; for (const m of [v => v, X]) { c(m(R.hip), m(R.kn), [0, 0, 1]); c(m(R.kn), m(R.an), [0, 0, 1]); c(m(R.an), m(R.toe), [0, 1, 0]); } return f; })();
  // which way an elbow or knee points: off the straight line, or along `back` when the limb is nearly straight
  const bend = (a, m, b, back) => { const d = unit(sub(b, a)), v = sub(m, a), o = sub(v, [d[0] * dot(v, d), d[1] * dot(v, d), d[2] * dot(v, d)]), w = step(0.012, 0.05, len(o)); return add([back[0] * (1 - w), back[1] * (1 - w), back[2] * (1 - w)], unit(o, back), w); };
  function bones(j, mat) {
    const F = [], up = unit(sub(j.nk, j.P)), fh = unit(cross(j.Lh, up)), fc = unit(cross(j.Lc, up)), fm = unit(add(fh, fc)), Up = j.hipUp ? unit(j.hipUp) : unit(cross(fh, j.Lh)), l = len(sub(j.nk, j.P)), k = l / 0.51, at = t => add(j.P, up, l * t);
    F.push([j.P, add(Up, up, 1), fh, k], [at(0.265), up, fm, k], [at(0.54), up, fc, k]);
    const nd = sub(j.hc, j.nk), hu = unit(j.hu), hb = add(j.hc, hu, -0.082); F.push([j.nk, sub(hb, j.nk), unit(add(fc, j.look)), len(sub(hb, j.nk)) / 0.092], [hb, hu, j.look, 1]);
    for (const [s, e, w, h] of [[j.shL, j.elL, j.wrL, j.haL], [j.shR, j.elR, j.wrR, j.haR]]) { const b = bend(s, e, w, [-fc[0], -fc[1], -fc[2]]); F.push([s, sub(e, s), b, 0], [e, sub(w, e), b, 0], [w, sub(h, w), b, 1]); }
    for (const [h, n, a, t] of [[j.hipL, j.knL, j.anL, j.toeL], [j.hipR, j.knR, j.anR, j.toeR]]) { const b = bend(h, n, a, fh), shin = unit(sub(n, a)); F.push([h, sub(n, h), b, 0], [n, sub(a, n), b, 0], [a, sub(t, a), shin, 1]); }
    const out = new Float32Array(BONES * 16);
    for (let i = 0; i < BONES; i++) {
      const r = REST[i], [o, d, s, sc] = F[i], q = frame(o, d, s), ly = sc || len(d) / r.l, wide = sc && i < 3 ? 1 : 1, m = new Float32Array(16);
      // posed * inverse(rest), both turned as [x y z]
      const col = c => { const a = r.x[c], b = r.y[c] * ly, e = r.z[c]; return [q.x[0] * a * wide + q.y[0] * b + q.z[0] * e, q.x[1] * a * wide + q.y[1] * b + q.z[1] * e, q.x[2] * a * wide + q.y[2] * b + q.z[2] * e]; }, A = [col(0), col(1), col(2)];
      const tr = [0, 1, 2].map(n => o[n] - (A[0][n] * r.o[0] + A[1][n] * r.o[1] + A[2][n] * r.o[2])); let M = [A[0], A[1], A[2], tr];
      if (mat) M = M.map((v, c) => [0, 1, 2].map(n => mat[n] * v[0] + mat[4 + n] * v[1] + mat[8 + n] * v[2] + (c === 3 ? mat[12 + n] : 0)));
      for (let c = 0; c < 4; c++) { out[i * 16 + c * 4] = M[c][0]; out[i * 16 + c * 4 + 1] = M[c][1]; out[i * 16 + c * 4 + 2] = M[c][2]; out[i * 16 + c * 4 + 3] = c === 3 ? 1 : 0; }
    }
    return out;
  }
  // his left becomes his right: the same skeleton in a mirror
  function mirror(j) { const o = {}; for (const k in j) { const v = [-j[k][0], j[k][1], j[k][2]]; o[/L$/.test(k) ? k.slice(0, -1) + 'R' : /R$/.test(k) ? k.slice(0, -1) + 'L' : k] = v; } for (const k of ['Lh', 'Lc']) if (j[k]) { const v = [j[k][0], -j[k][1], -j[k][2]]; delete o[k]; o[k] = v; } return o; }

  // what he is wearing, told from where on the resting body a point is. uWho: 0 surfer, 1 ski driver, 2 boat crew
  const glsl = `
uniform int uWho; uniform vec3 uSuit; uniform float uHide; uniform sampler2D uFoam;
float ln(float d, float w) { float a = fwidth(d) + 1e-5; return 1.0 - smoothstep(w, w + a, abs(d)); }
void person(vec3 q, inout vec3 n, out vec3 c, out vec3 m, inout float occ) {
  float ax = abs(q.x), y = q.y; if (uHide > 0.5 && y > 1.468 && ax < 0.15) discard;
  vec3 skinC = uWho == 0 ? vec3(0.46, 0.245, 0.140) : uWho == 1 ? vec3(0.36, 0.185, 0.105) : vec3(0.52, 0.30, 0.19), suit = uSuit * uSuit;
  vec4 f0 = texture(uFoam, vec2(q.x + q.z * 0.7, y) * 3.1), f1 = texture(uFoam, vec2(q.z - q.x * 0.6, y) * 11.0);
  float head = step(1.50, y) * step(ax, 0.13), armT = dot(vec2(ax, y) - vec2(0.180, 1.420), vec2(0.576, -0.817)), arm = step(0.182, ax) * step(0.75, y);          // metres down the arm
  // neoprene: soft sheen, creases where he bends
  float bendy = arm * exp(-pow((armT - 0.286) / 0.075, 2.0)) + (1.0 - arm) * (exp(-pow((y - 0.49) / 0.085, 2.0)) + 0.7 * exp(-pow((y - 0.92) / 0.06, 2.0)) + 0.5 * exp(-pow((y - 1.12) / 0.07, 2.0)));
  float cr = sin((y + 0.35 * q.z + 0.03 * f0.b) * 230.0) * bendy * smoothstep(0.35, 0.65, f0.b); n = normalize(n + vec3(0.0, cr * 0.16, 0.0) + (f1.bab - 0.5) * 0.10);
  c = vec3(0.0135, 0.0150, 0.0175) * (0.8 + 0.5 * f0.b); m = vec3(0.50 + 0.12 * f1.a, 0.0, 0.0);
  bool vest = y > 1.083 && y < 1.466 && ax < 0.178 && !(y > 1.40 && length(vec2(q.x, (q.z - 0.022) * 0.9)) < 0.066) && !(q.z > 0.0 && ax < (y - 1.385) * 0.62) && length(vec3(ax - 0.205, (y - 1.400) / 1.12, q.z + 0.012)) > 0.098;
  if (uWho == 0) {
    float side = smoothstep(0.004, 0.0, abs(q.z + 0.012) - 0.020); if (y < 0.93 && y > 0.16) c = mix(c, vec3(0.045, 0.050, 0.056), side * step(0.10, ax));            // side panels
    c = mix(c, vec3(0.05), max(ln(y - 0.62, 0.0012), ln(y - 0.36, 0.0012)) * step(y, 0.95)); if (arm > 0.5) c = mix(c, vec3(0.05), max(ln(armT - 0.13, 0.0012), ln(armT - 0.42, 0.0012)));
    if (arm > 0.5 && armT > 0.17 && armT < 0.185) c = suit * 0.8;
    if (arm > 0.5 && armT > 0.535) { c = skinC; m = vec3(0.46, 0.0, 0.0); } if (y < 0.118) { c = skinC; m = vec3(0.48, 0.0, 0.0); }
  } else {
    if (y < 0.93) { c = skinC; m = vec3(0.5, 0.0, 0.0); } if (y < 1.03 && y > (uWho == 1 ? 0.60 : 0.55)) { c = uWho == 1 ? vec3(0.020, 0.105, 0.130) : vec3(0.030, 0.045, 0.075); c *= 0.75 + 0.5 * f0.b; m = vec3(0.85, 0.0, 0.0); n = normalize(n + (f0.bab - 0.5) * 0.55); if (abs(ax - 0.17) < 0.012 && q.z < 0.03) c = vec3(0.7); }       // board shorts
    if (y < 0.075) { c = vec3(0.02); m = vec3(0.7, 0.0, 0.0); }
    if (y >= 1.03 && head < 0.5) { c = uWho == 1 ? vec3(0.62, 0.62, 0.60) : suit * 0.7; m = vec3(0.8, 0.0, 0.0); n = normalize(n + (f0.bab - 0.5) * 0.30); if (arm > 0.5 && armT > (uWho == 1 ? 0.14 : 0.50)) { c = skinC; m = vec3(0.48, 0.0, 0.0); } }
  }
  if (vest) {                                                                                                     // tow vest: foam panels, zip, webbing and buckles
    vec3 col = uWho == 1 ? vec3(0.62, 0.085, 0.030) : suit * 0.85; float g = max(ln(y - 1.205, 0.0022), max(ln(y - 1.325, 0.0022), ln(ax - 0.088, 0.0022) * step(1.10, y))); c = col * (0.86 + 0.28 * f0.b); m = vec3(0.55, 0.0, 0.0); n = normalize(n + (f1.bab - 0.5) * 0.16); c *= 1.0 - 0.55 * g; occ *= 1.0 - 0.3 * g;
    if (y < 1.112 || y > 1.448 || (ax > 0.165)) c = vec3(0.016);
    if (ax < 0.0065 && q.z > 0.0) { c = vec3(0.03); m = vec3(0.35, 0.6, 0.0); }
    for (int i = 0; i < 2; i++) { float yy = i == 0 ? 1.150 : 1.265; if (abs(y - yy) < 0.0125) { c = vec3(0.018); m = vec3(0.6, 0.0, 0.0); if (q.z > 0.0 && ax < 0.022) { c = vec3(0.028); m = vec3(0.28, 0.0, 0.0); } } }
    if (q.z > 0.06 && q.x > 0.045 && q.x < 0.105 && y > 1.352 && y < 1.374) c = vec3(0.72); if (q.z < -0.05 && ax < 0.070 && y > 1.350 && y < 1.392) c = vec3(0.72);                                                             // maker's tag
  }
  if (head > 0.5) {
    c = skinC; m = vec3(0.44, 0.0, 0.0); c *= 1.0 + 0.10 * (f1.b - 0.5); c = mix(c, c * vec3(1.18, 0.86, 0.80), exp(-pow(length(vec2(ax - 0.040, y - 1.618)) / 0.022, 2.0)) * 0.6 * step(0.04, q.z) + exp(-pow(length(vec2(ax, y - 1.622)) / 0.013, 2.0)) * 0.35 * step(0.09, q.z));
    float lip = exp(-pow((y - 1.586) / 0.0060, 2.0)) * smoothstep(0.026, 0.016, ax) * step(0.07, q.z); c = mix(c, vec3(0.32, 0.115, 0.085), lip * 0.85); c *= 1.0 - 0.7 * ln(y - 1.5862, 0.0007) * step(ax, 0.021) * step(0.08, q.z);
    float stub = smoothstep(1.615, 1.585, y) * smoothstep(1.535, 1.56, y) * step(-0.01, q.z); c = mix(c, c * vec3(0.72, 0.70, 0.72), 0.55 * stub * smoothstep(0.35, 0.6, f1.a));
    bool hair = length(vec3(q.x / 0.0865, (y - 1.684) / 0.100, (q.z + 0.018) / 0.106)) > 0.955 && y > 1.716 - 0.62 * max(0.0, 0.055 - q.z) - 0.25 * max(0.0, -q.z) - 0.003 && length(vec2(y - 1.640, q.z - 0.004)) > 0.029;
    if (hair) { float st = texture(uFoam, vec2(atan(q.x, q.z + 0.03) * 2.2, y * 1.3)).b; if (uWho == 1) { c = vec3(0.70, 0.70, 0.67); m = vec3(0.8, 0.0, 0.0); if (y < 1.728 && q.z > 0.0) c = vec3(0.60, 0.09, 0.035); } else { c = mix(vec3(0.050, 0.026, 0.012), vec3(0.200, 0.110, 0.045), smoothstep(0.35, 0.75, st)); m = vec3(0.52, 0.0, 0.0); n = normalize(n + vec3(st - 0.5, 0.0, f1.a - 0.5) * 0.9); } }
    float brow = exp(-pow((y - 1.6815 - 0.10 * (ax - 0.03) * step(0.03, ax)) / 0.0042, 2.0)) * smoothstep(0.012, 0.018, ax) * smoothstep(0.060, 0.050, ax) * step(0.05, q.z); if (!hair) c = mix(c, vec3(0.045, 0.024, 0.012), 0.8 * brow);
    if (q.z > 0.004 && length(vec3(q.x / 0.0835, (y - 1.655) / 0.090, (q.z - 0.006) / 0.104)) > 0.972 && abs(y - 1.6545) < 0.0185 - 0.05 * max(0.0, 0.02 - ax) - 0.10 * max(0.0, 0.055 - q.z) && !hair) { c = q.z > 0.052 ? vec3(0.010, 0.012, 0.016) : vec3(0.012); m = vec3(q.z > 0.052 ? 0.06 : 0.35, 0.0, q.z > 0.052 ? 1.0 : 0.0); }
  }
}
`;
  const API = { mesh, bones, mirror, REST: R, BONES, glsl, sdf };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).body = API;
})(typeof window !== 'undefined' ? window : globalThis);
