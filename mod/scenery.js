// Things that give the empty sea speed and place: support boats, gulls, a flying fish.
// meshes() -> {boat, birdBody, birdWing, fish}, each {p,c}. Local frame: +z nose, +y up, +x LEFT.
// place(g,t,eye?) -> eye [x,y,z] is the camera; one reused array of reused {mesh,x,y,z,psi,th,ph,s,mirror}. Angles mean what they mean on Phys riders.
// mirror: negate local x BEFORE rotating (used for the right wing), so the engine must flip culling and normals too.
(function (root) {
  const Phys = typeof module !== 'undefined' ? require('../physics.js') : root.Phys;
  const { sin, cos, atan, atan2, floor, round, hypot, PI, abs, min, max, sqrt } = Math;
  const { clamp, step, W } = Phys, TAU = 2 * PI;

  /* ---------- meshes ---------- */
  const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
  const WHITE = hex(0xf7f5ef), CORAL = hex(0xff5a3c), INK = hex(0x17323c), SUN = hex(0xffcf33), FOAM = hex(0xf3fbf7),
    TURQ = hex(0x1fb0a8), DEEP = hex(0x0a5570), GLOW = hex(0x7fe3cf), SAND = hex(0xf7e6c6), SKIN = hex(0xc98d63), GREY = hex(0xa9bcc2);

  // Closed solid through equal-sized point rings. col(i,j): ring gap i, side j; caps get col(-1) and col(-2).
  // Winding is fixed from the signed volume, so every part faces outwards.
  function loft(m, rings, col) {
    const tris = [], n = rings[0].length, N = rings.length;
    const add = (a, b, c, k) => tris.push([a, b, c, k]);
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < n; j++) {
      const a = rings[i][j], b = rings[i][(j + 1) % n], c = rings[i + 1][(j + 1) % n], d = rings[i + 1][j], k = col(i, j);
      add(a, b, c, k); add(a, c, d, k);
    }
    for (let j = 1; j < n - 1; j++) {
      add(rings[0][0], rings[0][j + 1], rings[0][j], col(-1, j));
      add(rings[N - 1][0], rings[N - 1][j], rings[N - 1][j + 1], col(-2, j));
    }
    let vol = 0; const o = rings[0][0];
    const cr = (a, b, c, q) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      return (uy * vz - uz * vy) * (a[0] - q[0]) + (uz * vx - ux * vz) * (a[1] - q[1]) + (ux * vy - uy * vx) * (a[2] - q[2]);
    };
    for (const [a, b, c] of tris) vol += cr(a, b, c, o);
    for (const [a, b, c, k] of tris) {
      if (hypot(...[0, 1, 2].map(i => (b[(i + 1) % 3] - a[(i + 1) % 3]) * (c[(i + 2) % 3] - a[(i + 2) % 3]) - (b[(i + 2) % 3] - a[(i + 2) % 3]) * (c[(i + 1) % 3] - a[(i + 1) % 3]))) < 1e-9) continue;
      m.p.push(...a, ...(vol < 0 ? c : b), ...(vol < 0 ? b : c)); m.c.push(...k, ...k, ...k);
    }
  }
  const lathe = (m, prof, n, cols, cx = 0, cz = 0) => loft(m, prof.map(([r, y]) =>
    Array.from({ length: n }, (_, j) => [cx + r * cos(j / n * TAU), y, cz + r * sin(j / n * TAU)])), i => cols[i < 0 ? (i === -1 ? 0 : cols.length - 1) : i]);
  // box between two z-facing rectangles: [cx,cy,cz,halfWidth,halfHeight]
  const box = (m, a, b, c) => loft(m, [a, b].map(([x, y, z, w, h]) => [[x - w, y - h, z], [x + w, y - h, z], [x + w, y + h, z], [x - w, y + h, z]]), () => c);
  const post = (m, a, b, r, c) => loft(m, [a, b].map(([x, y, z]) => [[x - r, y, z - r], [x + r, y, z - r], [x + r, y, z + r], [x - r, y, z + r]]), () => c);
  const M = () => ({ p: [], c: [] });


  function boat() {                                                  // 6.6 m centre console, origin amidships on the waterline
    const m = M();
    // [z, half beam, sheer height, chine half width, chine height, keel depth]
    const S = [[-3.1, 1.08, 0.72, 0.98, 0.02, -0.3], [-1.4, 1.2, 0.74, 1.05, 0.0, -0.4], [0.5, 1.18, 0.82, 0.96, 0.05, -0.42], [2, 0.84, 0.98, 0.56, 0.22, -0.32], [2.95, 0.4, 1.12, 0.2, 0.5, 0.05], [3.5, 0.06, 1.24, 0.04, 0.95, 0.75]];
    loft(m, S.map(([z, b, s, cw, ch, k]) => {
      const mw = b * 0.7 + cw * 0.3, my = s * 0.7 + ch * 0.3;
      return [[b, s, z], [mw, my, z], [cw, ch, z], [0, k, z], [-cw, ch, z], [-mw, my, z], [-b, s, z]];
    }), (i, j) => i === -1 ? WHITE : i === -2 ? CORAL : [CORAL, WHITE, DEEP, DEEP, WHITE, CORAL, SAND][j]);
    for (const q of [1, -1]) loft(m, S.map(([z, b, s]) => {          // raised gunwales
      const o = q * b, n = q * max(0.01, b - 0.13); return [[o, s - 0.02, z], [o, s + 0.24, z], [n, s + 0.24, z], [n, s - 0.02, z]];
    }), () => WHITE);
    box(m, [0, 1.05, -3.1, 1.06, 0.2], [0, 1.0, -2.95, 1.06, 0.2], WHITE);         // transom
    box(m, [0, 1.2, -0.5, 0.42, 0.45], [0, 1.15, 0.45, 0.36, 0.4], WHITE);         // console
    loft(m, [[-0.4, -0.25], [0.4, -0.25]].map(([x]) => [[x, 1.62, 0.35], [x, 2.05, 0], [x, 2.02, -0.05], [x, 1.62, 0.25]]), () => TURQ);   // screen
    box(m, [0, 1.0, -1.7, 0.42, 0.25], [0, 1.0, -1.15, 0.42, 0.25], INK);          // seat
    for (const x of [0.62, -0.62]) for (const z of [-1.3, 0.35]) post(m, [x, 0.75, z], [x * 0.95, 2.62, z], 0.035, INK);
    box(m, [0, 2.64, -1.75, 0.86, 0.05], [0, 2.72, 0.75, 0.78, 0.04], CORAL);      // shade top
    box(m, [0, 1.3, -3.62, 0.2, 0.26], [0, 1.32, -3.12, 0.24, 0.3], INK);          // outboard
    box(m, [0, 0.35, -3.5, 0.07, 0.75], [0, 0.35, -3.2, 0.09, 0.75], INK);
    post(m, [0.6, 2.7, -1.5], [0.6, 4.0, -1.6], 0.02, INK);                         // whip and flag
    loft(m, [[-1.6, 0.17], [-1.95, 0.15], [-2.3, 0.12]].map(([z, h], i) => [[0.59 + i % 2 * 0.06, 3.8 - h, z], [0.61 + i % 2 * 0.06, 3.8 - h, z], [0.61 + i % 2 * 0.06, 3.8 + h, z], [0.59 + i % 2 * 0.06, 3.8 + h, z]]), () => SUN);
    lathe(m, [[0.15, 0.8], [0.17, 1.4], [0.24, 1.95], [0.1, 2.06]], 7, [INK, CORAL, CORAL], 0, -0.85);   // skipper
    lathe(m, [[0.06, 2.04], [0.125, 2.13], [0.125, 2.26], [0.07, 2.36]], 7, [SKIN, SKIN, INK], 0, -0.85);
    loft(m, [[1.12, 3.4], [-0.8, 6.2]].map(([y, z]) => [[-0.025, y, z], [0.025, y, z], [0, y + 0.05, z]]), () => SAND);  // anchor line
    return m;
  }

  function birdBody() {                                              // 0.62 m long, origin at the shoulders
    const m = M(), n = 8;
    const R = [[-0.33, 0.07, 0.008, 0.02], [-0.22, 0.045, 0.02, 0.015], [-0.12, 0.055, 0.05, 0], [0.02, 0.075, 0.07, -0.005], [0.12, 0.065, 0.06, 0], [0.18, 0.045, 0.045, 0.02], [0.23, 0.048, 0.046, 0.03], [0.28, 0.018, 0.018, 0.022]];
    loft(m, R.map(([z, w, h, y]) => Array.from({ length: n }, (_, j) => [w * cos((j + 0.5) / n * TAU), y + h * sin((j + 0.5) / n * TAU), z])),
      (i, j) => i === 6 && (j === 0 || j === 2) ? INK : i > 0 && i < 4 && j > 0 && j < 3 ? GREY : FOAM);
    loft(m, [[0.27, 0.016], [0.33, 0.012], [0.355, 0.003]].map(([z, r], i) => [[r, 0.02 - i * 0.004, z], [0, 0.02 + r - i * 0.004, z], [-r, 0.02 - i * 0.004, z], [0, 0.02 - r - i * 0.006, z]]), () => SUN);
    return m;
  }
  function birdWing() {                                              // LEFT wing, hinge at the origin, 0.72 m out along +x
    const m = M();
    // [x, y, leading z, trailing z, thickness]
    const R = [[-0.02, 0, 0.09, -0.09, 0.02], [0.14, 0.035, 0.12, -0.085, 0.018], [0.3, 0.06, 0.135, -0.055, 0.015], [0.46, 0.05, 0.09, -0.07, 0.011], [0.6, 0.025, 0.02, -0.1, 0.008], [0.72, -0.005, -0.09, -0.13, 0.003]];
    loft(m, R.map(([x, y, a, b, h]) => [[x, y, a], [x, y + h, a * 0.6 + b * 0.4], [x, y + h * 0.4, b * 0.8 + a * 0.2], [x, y, b], [x, y - h * 0.5, a * 0.5 + b * 0.5]]),
      (i, j) => i >= 4 || i === -2 ? INK : j < 2 ? GREY : FOAM);
    return m;
  }

  function fish() {                                                  // 0.5 m flying fish, origin mid-body
    const m = M(), n = 8;
    const R = [[-0.2, 0.012, 0.02], [-0.1, 0.03, 0.04], [0.02, 0.045, 0.055], [0.12, 0.045, 0.052], [0.2, 0.03, 0.035], [0.255, 0.008, 0.01]];
    loft(m, R.map(([z, w, h]) => Array.from({ length: n }, (_, j) => [w * cos((j + 0.5) / n * TAU), h * sin((j + 0.5) / n * TAU), z])),
      (i, j) => i === 3 && (j === 0 || j === 2) ? INK : j < 3 ? DEEP : j === 3 || j === 7 ? TURQ : FOAM);
    const fin = (q, z0, len, chord, up) => loft(m, [[0.03, 1, 0], [len * 0.5, 1.25, 0.5], [len, 0.35, 1]].map(([x, c, k]) => {
      const y = 0.015 + up * k, z = z0 - k * len * 0.45; return [[q * x, y, z + chord * c / 2], [q * x, y + 0.006, z], [q * x, y, z - chord * c / 2], [q * x, y - 0.006, z]];
    }), () => GLOW);
    for (const q of [1, -1]) { fin(q, 0.11, 0.3, 0.11, 0.07); fin(q, -0.09, 0.12, 0.06, 0.02); }
    for (const q of [1, -1.5]) loft(m, [[0, 0.03, -0.17], [q * 0.05, 0.028, -0.24], [q * 0.1, 0.01, -0.32]].map(([y, c, z]) => [[0.006, y, z], [0, y, z + c], [-0.006, y, z], [0, y, z - c]]), () => TURQ);
    return m;
  }
  const meshes = () => ({ boat: boat(), birdBody: birdBody(), birdWing: birdWing(), fish: fish() });

  /* ---------- placement ---------- */
  const BOAT = { get x() { return (W.both ? 165 : 120) * W.k; }, get z() { return (W.both ? -150 : 25) * W.k; }, reach: 480 };      // in the channel, or out the back where it breaks both ways
  function hash(i, j, k) {                                           // 0..1, same for ever
    let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(k | 0, 1274126177) | 0;
    h = Math.imul(h ^ h >>> 13, 1103515245); h = Math.imul(h ^ h >>> 15, 1911520717);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
  }
  const wrap = (a, n) => a - n * round(a / n);
  const pool = [], out = [];
  let n = 0;
  function put(mesh, x, y, z, psi, th, ph, s, mirror) {
    const o = pool[n] || (pool[n] = { mesh: '', x: 0, y: 0, z: 0, psi: 0, th: 0, ph: 0, s: 1, mirror: false });
    o.mesh = mesh; o.x = x; o.y = y; o.z = z; o.psi = psi; o.th = th; o.ph = ph; o.s = s; o.mirror = !!mirror;
    out[n++] = o;
  }
  // Float something on the sea: sample at half its length and half its beam, so big hulls ride smoother.
  function float(mesh, x, z, psi, t, len, beam, s, sway) {
    const H = Phys.height, sp = sin(psi), cp = cos(psi);
    const f = H(x + sp * len, z + cp * len, t), b = H(x - sp * len, z - cp * len, t);
    const r = H(x - cp * beam, z + sp * beam, t), l = H(x + cp * beam, z - sp * beam, t);
    put(mesh, x, (f + b + r + l) / 4, z, psi, atan((f - b) / (2 * len)) + 0.04 * sin(t * 1.7 + sway), atan((l - r) / (2 * beam)) + 0.05 * sin(t * 1.3 + sway * 2), s);
  }
  const nearBoat = (x, z) => hypot(wrap(x - BOAT.x, W.XP), wrap(z - BOAT.z, W.P)) < 18;
  const onStart = (x, z) => x > -22 && x < 52 && z > -242 && z < -138;

  // 1, or less for something standing between the camera and him: it shrinks away rather than hide him.
  function clear(x, z, px, pz, eye) {
    if (!eye) return 1;
    const ex = px - eye[0], ez = pz - eye[2], u = clamp(((x - eye[0]) * ex + (z - eye[2]) * ez) / (ex * ex + ez * ez + 1e-6), 0, 0.85);
    return 0.02 + 0.98 * step(1.0, 2.3, hypot(x - eye[0] - u * ex, z - eye[2] - u * ez));
  }
  function boats(px, pz, t) {
    const bx = BOAT.x + W.XP * floor((px - BOAT.x) / W.XP), bz = BOAT.z + W.P * floor((pz - BOAT.z) / W.P);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x = bx + i * W.XP, z = bz + j * W.P, d = hypot(x - px, z - pz);
      if (d < BOAT.reach) float('boat', x, z, PI + 0.22 * sin(t * 0.11 + x), t, 2.4, 0.9, 1 - step(BOAT.reach - 40, BOAT.reach, d) * 0.98, x);   // bow to the swell
    }
  }
  // Gulls circle in the world, not round you, so you really pass them; the sky tiles every 200 m to keep five near.
  const SKY = 200;
  function gulls(px, pz, t) {
    for (let i = 0; i < 5; i++) {
      const h = k => hash(i, 77, k), R = 22 + 22 * h(1), dir = i % 2 ? 1 : -1, V = 8 + 2 * h(2), a = dir * V / R * t + TAU * h(3);
      const dx = 1.2 * (h(4) - 0.5), dz = 1.5;                       // lazy drift with the breeze
      const x = px + wrap(SKY * h(5) + R * sin(a) + dx * t - px, SKY), z = pz + wrap(SKY * h(6) + R * cos(a) + dz * t - pz, SKY);
      const vx = dir * V * cos(a) + dx, vz = -dir * V * sin(a) + dz, psi = atan2(vx, vz);
      const per = 5 + 4 * h(7), u = (t + 9 * h(8)) % per, env = step(0, 0.3, u) * (1 - step(1.5, 2.1, u));   // a burst of beats, then a long glide
      const beat = sin(u * TAU * 2.6), w = 0.5 + 0.2 * h(9), y = 6 + 8 * h(10) + 1.2 * sin(w * t + i) + 0.07 * env * -beat;
      const s = 1.5 * (1 - step(SKY / 2 - 18, SKY / 2, max(abs(x - px), abs(z - pz))) * 0.98);
      const ph = -dir * 0.4 * (1 - 0.4 * env), th = 0.03 + 1.2 * w * cos(w * t + i) / V + 0.1 * env;   // psi grows = turning left = roll left
      put('birdBody', x, y, z, psi, th, ph, s);
      const flap = 0.1 + 0.55 * env * beat, sp = sin(psi), cp = cos(psi), sf = sin(ph), cf = cos(ph);
      const ux = -sin(th) * sp, uy = cos(th), uz = -sin(th) * cp;    // up before roll; then left and up after it
      const lx = cf * cp + sf * ux, ly = sf * uy, lz = -cf * sp + sf * uz, Ux = cf * ux - sf * cp, Uy = cf * uy, Uz = cf * uz + sf * sp;
      for (const q of WINGS) put('birdWing', x + s * (q * 0.05 * lx + 0.03 * Ux), y + s * (q * 0.05 * ly + 0.03 * Uy), z + s * (q * 0.05 * lz + 0.03 * Uz), psi, th, ph + q * flap, s, q < 0);
    }
  }
  const WINGS = [1, -1];

  // A flying fish breaks out ahead of the ski (or of you, once riding) and skims off to one side.
  const leap = { g: null, k: -1, x: 0, z: 0, psi: 0 }, EVERY = 9, AIR = 2.1, FV = 10;
  const arc = u => 1.35 * sqrt(max(0, sin(PI * u))) * (1 - 0.25 * u) - 0.3;
  function jumper(g, t) {
    const k = floor(t / EVERY), u = (t - k * EVERY) / AIR, lead = g.mode === 'tow' ? g.ski : g.rider;
    if (u >= 1 || hash(k, 5, 9) > 0.7) return;
    if (leap.g !== g || leap.k !== k) {
      if (u > 0.1) return;                                           // joined half way through: wait for the next one
      const q = hash(k, 6, 9) < 0.5 ? 1 : -1, f = 20 + 8 * hash(k, 7, 9), o = q * (3 + 4 * hash(k, 8, 9)), sp = sin(lead.psi), cp = cos(lead.psi);
      leap.g = g; leap.k = k; leap.x = lead.x + sp * f + cp * o; leap.z = lead.z + cp * f - sp * o; leap.psi = lead.psi + q * (0.45 + 0.4 * hash(k, 9, 9));
    }
    const x = leap.x + sin(leap.psi) * FV * AIR * u, z = leap.z + cos(leap.psi) * FV * AIR * u, e = 0.02;
    const rise = (arc(min(1, u + e)) - arc(max(0, u - e))) / ((min(1, u + e) - max(0, u - e)) * AIR * FV);
    put('fish', x, Phys.height(x, z, t) + arc(u), z, leap.psi + 0.06 * sin(t * 30), clamp(atan(rise), -0.7, 0.7), 0.12 * sin(t * 24), 1.7);
  }

  function place(g, t, eye) {
    n = 0;
    const p = g && g.rider;
    if (p && isFinite(p.x + p.z + t)) { boats(p.x, p.z, t); gulls(p.x, p.z, t); jumper(g, t); }
    out.length = n;
    return out;
  }

  const API = { meshes, place, kit: { loft, lathe, box, post, hex } };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).scenery = API;
})(typeof window !== 'undefined' ? window : globalThis);
