// The support boat every run starts beside: a 9 m rigid inflatable with a centre console, a shade top and someone aboard.
// mesh() -> {p,c}; crew(t, suit) -> [{body, at:[x,y,z], turn}]; place(b, t) -> {x,y,z,psi,th,ph}. Local frame: +z bow, +y up, +x port, origin on the waterline.
(function (root) {
  const P = typeof module !== 'undefined' ? require('../physics.js') : root.Phys, F = typeof module !== 'undefined' ? { scenery: require('./scenery.js'), home: require('./home.js') } : root.Foil;
  const { loft, lathe, box, post, hex } = F.scenery.kit, { sin, cos, PI, atan } = Math;
  const WHITE = hex(0xe9ebe6), NAVY = hex(0x1b2a33), ORANGE = hex(0xe8502c), GREY = hex(0x6f7d84), DARK = hex(0x15191c), FOAM = hex(0x565f60), SEAT = hex(0x39454b), GLASS = hex(0x24404a), STEEL = hex(0xb9c3c6), BLACK = hex(0x20262a), SHADE = hex(0x24303a), LINE = hex(0xd8c25a), SCREEN = hex(0x0c2a3a), BUOY = hex(0xd97a2c), BOARD = hex(0xefe3c4);
  const DECK = 0.5, { max, min, hypot, abs, pow, sign } = Math;

  // Points along a bent path, so tubes curve instead of kinking
  function curve(p, n) {
    const out = []; for (let i = 0; i < p.length - 1; i++) { const a = p[max(0, i - 1)], b = p[i], c = p[i + 1], d = p[min(p.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n; out.push(b.map((v, j) => 0.5 * (2 * v + (c[j] - a[j]) * t + (2 * a[j] - 5 * v + 4 * c[j] - d[j]) * t * t + (3 * v - a[j] - 3 * c[j] + d[j]) * t * t * t))); } } out.push(p[p.length - 1]); return out;
  }
  // A round pipe through points [x, y, z, radius?]
  function pipe(m, p, r, col, n = 8) {
    loft(m, p.map((o, i) => { const a = p[max(0, i - 1)], b = p[min(p.length - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d) || 1, f = d.map(v => v / l), h = abs(f[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0]; let u = [h[1] * f[2] - h[2] * f[1], h[2] * f[0] - h[0] * f[2], h[0] * f[1] - h[1] * f[0]]; const k = hypot(...u); u = u.map(v => v / k); const w = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]], R = o[3] === undefined ? r : o[3]; return Array.from({ length: n }, (_, j) => { const t = j / n * 2 * PI, c = cos(t) * R, s = sin(t) * R; return [o[0] + u[0] * c + w[0] * s, o[1] + u[1] * c + w[1] * s, o[2] + u[2] * c + w[2] * s]; }); }), typeof col === 'function' ? col : () => col);
  }
  // A block with soft corners: rings [x, y, z, half width, half depth] stacked upwards (or along z when flat), sq: 2 is an ellipse, 6 nearly square
  function soft(m, rings, col, sq = 5, n = 20, along) {
    loft(m, rings.map(([x, y, z, a, b]) => Array.from({ length: n }, (_, j) => { const t = (j + 0.5) / n * 2 * PI, c = cos(t), s = sin(t), u = sign(c) * pow(abs(c), 2 / sq) * a, v = sign(s) * pow(abs(s), 2 / sq) * b; return along ? [x + u, y + v, z] : [x + u, y, z + v]; })), typeof col === 'function' ? col : () => col);
  }
  const cushion = (m, x, y, z, a, b, h, col) => soft(m, [[x, y, z, a * 0.96, b * 0.94], [x, y + h * 0.35, z, a, b], [x, y + h * 0.75, z, a * 0.985, b * 0.97], [x, y + h, z, a * 0.90, b * 0.86]], col, 6);

  function mesh() {
    const m = { p: [], c: [] };
    // hull: [z, half beam, top, chine half width, chine height, keel]
    const S = curve([[-4.1, 1.05, 0.62, 0.98, 0.02, -0.4], [-1.5, 1.12, 0.62, 1.02, 0, -0.5], [1.2, 1.08, 0.66, 0.9, 0.08, -0.5], [2.9, 0.8, 0.78, 0.5, 0.3, -0.34], [4.0, 0.36, 0.95, 0.16, 0.62, 0.12], [4.55, 0.06, 1.08, 0.03, 0.98, 0.8]], 4);
    loft(m, S.map(([z, b, t, cw, ch, k]) => { const at = (u, d) => [cw * u, ch + (k - ch) * (1 - u) - d]; const [ax, ay] = at(0.62, 0), [bx, by] = at(0.58, 0.05), l = [[b, t, z], [cw + 0.05, ch + 0.04, z], [cw, ch, z], [ax, ay, z], [bx, by, z]]; return [...l, [0, k, z], ...l.reverse().map(([x, y, q]) => [-x, y, q])]; }), (i, j) => i < 0 ? NAVY : j === 10 ? FOAM : j === 0 || j === 9 ? NAVY : WHITE);      // a step under each side throws the spray down
    box(m, [0, DECK - 0.02, -4.0, 0.95, 0.03], [0, DECK - 0.02, 2.6, 0.84, 0.03], FOAM);
    // the two tubes meet at the bow; a rubbing strip, glued patches and a grab line along each
    for (const q of [1, -1]) {
      const base = curve([[1.18, 0.74, -4.62, 0.05], [1.18, 0.74, -4.5, 0.2], [1.19, 0.74, -4.2, 0.30], [1.24, 0.74, -2.5, 0.31], [1.24, 0.76, 0, 0.31], [1.14, 0.8, 1.6, 0.31], [0.9, 0.88, 2.9, 0.3], [0.5, 1.0, 3.95, 0.28], [0.14, 1.12, 4.55, 0.25], [-0.02, 1.16, 4.72, 0.2]], 4), path = base.map(o => [q * o[0], o[1], o[2], o[3]]), N = path.length;
      pipe(m, path, 0.3, i => i < 0 || i < 5 || i > N - 9 ? NAVY : i === 11 || i === 12 ? ORANGE : GREY, 18);
      const side = (o, k) => { const i = base.indexOf(o), a = base[max(0, i - 1)], b = base[min(N - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = hypot(dx, dz); return [q * (o[0] + dz / l * k * o[3]), 0, o[2] - dx / l * k * o[3], o[3]]; };
      loft(m, base.slice(3, N - 2).map(o => { const u = side(o, 0.99), w = side(o, 1.10), y = o[1] - 0.02; return [[u[0], y - 0.05, u[2]], [w[0], y - 0.03, w[2]], [w[0], y + 0.03, w[2]], [u[0], y + 0.05, u[2]]]; }), () => BLACK);
      const rope = []; for (let i = 9; i < N - 8; i++) for (let k = 0; k < 4; k++) { const u = k / 4, a = side(base[i], 0.78), b = side(base[i + 1], 0.78), sag = 0.07 * 4 * u * (1 - u); rope.push([a[0] + (b[0] - a[0]) * u, base[i][1] + (base[i + 1][1] - base[i][1]) * u + 0.235 - sag * 0.6, a[2] + (b[2] - a[2]) * u + 0]); if (!k) soft(m, [[a[0], base[i][1] + 0.19, a[2], 0.05, 0.06], [a[0], base[i][1] + 0.25, a[2], 0.035, 0.045]], BLACK, 3, 8); } pipe(m, rope, 0.011, LINE, 5);
      for (const i of [15, 21]) soft(m, [[path[i][0], path[i][1] + 0.29, path[i][2], 0.07, 0.17], [path[i][0], path[i][1] + 0.335, path[i][2], 0.045, 0.13]], BLACK, 4, 12);
    }
    // transom and twin outboards: cowl, leg, fin, propeller
    soft(m, [[0, 0.30, -4.15, 1.0, 0.09], [0, 0.94, -4.15, 1.0, 0.08], [0, 0.98, -4.15, 0.98, 0.05]], NAVY, 9);
    for (const x of [0.43, -0.43]) {
      soft(m, [[x, 0.86, -4.62, 0.15, 0.24], [x, 0.98, -4.64, 0.20, 0.32], [x, 1.18, -4.66, 0.225, 0.355], [x, 1.40, -4.67, 0.215, 0.345], [x, 1.55, -4.66, 0.18, 0.295], [x, 1.62, -4.64, 0.11, 0.20]], i => i === 2 ? WHITE : i === 0 ? BLACK : DARK, 3.6, 22);
      soft(m, [[x, 1.30, -4.67, 0.226, 0.356], [x, 1.33, -4.67, 0.226, 0.356]], ORANGE, 3.6, 22);
      box(m, [x, 0.72, -4.34, 0.13, 0.22], [x, 0.72, -4.20, 0.15, 0.24], BLACK);
      soft(m, [[x, -0.42, -4.66, 0.03, 0.10], [x, -0.20, -4.64, 0.045, 0.17], [x, 0.10, -4.62, 0.05, 0.16], [x, 0.50, -4.60, 0.07, 0.17], [x, 0.88, -4.60, 0.11, 0.20]], DARK, 2.4, 14);
      box(m, [x, 0.06, -4.95, 0.15, 0.012], [x, 0.06, -4.48, 0.12, 0.012], DARK); pipe(m, [[x, -0.20, -4.98, 0.03], [x, -0.20, -4.86, 0.06], [x, -0.20, -4.55, 0.075], [x, -0.20, -4.34, 0.02]], 0.06, DARK, 10);
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + x, c = cos(a), d = sin(a); loft(m, [[0.04, 0.03, 0.05], [0.13, 0.05, 0.07], [0.19, 0.02, 0.03]].map(([r, w, t]) => [[x + c * r - d * w, -0.20 + d * r + c * w, -4.90 - t], [x + c * r + d * w, -0.20 + d * r - c * w, -4.90 + t], [x + c * r + d * w, -0.20 + d * r - c * w, -4.888 + t], [x + c * r - d * w, -0.20 + d * r + c * w, -4.888 - t]]), () => STEEL); }
    }
    pipe(m, curve([[0.43, 0.95, -4.34], [0.2, 0.78, -4.05], [0, 0.72, -3.9]], 4), 0.03, BLACK, 6); pipe(m, curve([[-0.43, 0.95, -4.34], [-0.2, 0.78, -4.05], [0, 0.72, -3.9]], 4), 0.03, BLACK, 6);
    // console: leans back, dash with two screens, wheel, throttle, a curved windscreen in a steel frame
    soft(m, [[0, DECK, 0.18, 0.44, 0.52], [0, DECK + 0.45, 0.16, 0.43, 0.50], [0, DECK + 0.86, 0.12, 0.42, 0.44], [0, DECK + 1.00, 0.14, 0.40, 0.36], [0, DECK + 1.04, 0.16, 0.36, 0.30]], i => i === 0 ? NAVY : WHITE, 6, 24);
    for (const x of [0.17, -0.17]) { const y = DECK + 0.88, z = -0.335; loft(m, [[x - 0.145], [x + 0.145]].map(([u]) => [[u, y - 0.10, z - 0.022], [u, y + 0.10, z + 0.042], [u, y + 0.10, z + 0.10], [u, y - 0.10, z + 0.04]]), () => SCREEN); }
    { const c = [0, DECK + 0.68, -0.44], ring = []; for (let i = 0; i <= 18; i++) { const a = i / 18 * 2 * PI; ring.push([c[0] + 0.19 * cos(a), c[1] + 0.17 * sin(a), c[2] + 0.085 * sin(a)]); } pipe(m, ring, 0.016, DARK, 6); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; pipe(m, [c, [c[0] + 0.19 * cos(a), c[1] + 0.17 * sin(a), c[2] + 0.085 * sin(a)]], 0.011, STEEL, 5); } pipe(m, [c, [0, DECK + 0.64, -0.32]], 0.03, DARK, 7); }
    box(m, [-0.33, DECK + 0.92, -0.36, 0.05, 0.05], [-0.33, DECK + 0.94, -0.24, 0.05, 0.05], DARK); pipe(m, [[-0.33, DECK + 0.95, -0.30], [-0.33, DECK + 1.10, -0.37]], 0.014, STEEL, 6); soft(m, [[-0.33, DECK + 1.08, -0.37, 0.03, 0.03], [-0.33, DECK + 1.14, -0.38, 0.03, 0.03]], DARK, 2, 8);
    { const f = (u, v) => [0.41 * sin(u * 1.15) / sin(1.15) * (1 - 0.10 * v), DECK + 1.0 + 0.52 * v, 0.12 + 0.36 * cos(u * 1.15) - 0.24 * v], N = 10; for (const d of [0, 0.012]) for (let i = 0; i < N; i++) { const a = f(-1 + 2 * i / N, 0), b = f(-1 + 2 * (i + 1) / N, 0), c = f(-1 + 2 * (i + 1) / N, 1), e = f(-1 + 2 * i / N, 1), t = d ? [[a, c, b], [a, e, c]] : [[a, b, c], [a, c, e]]; for (const q of t) { for (const o of q) { m.p.push(o[0], o[1], o[2] - d); m.c.push(...GLASS); } } } pipe(m, Array.from({ length: 11 }, (_, i) => f(-1 + i / 5, 1)), 0.014, STEEL, 6); for (const u of [-1, 1]) pipe(m, [f(u, 0), f(u, 1)], 0.014, STEEL, 6); }
    // seat in front of the console, leaning post behind it
    soft(m, [[0, DECK, 1.0, 0.34, 0.32], [0, DECK + 0.44, 0.98, 0.34, 0.31]], WHITE, 6); cushion(m, 0, DECK + 0.44, 0.98, 0.35, 0.32, 0.10, SEAT);
    soft(m, [[0, DECK, -1.72, 0.44, 0.24], [0, DECK + 0.78, -1.72, 0.46, 0.25]], i => WHITE, 7); cushion(m, 0, DECK + 0.78, -1.70, 0.50, 0.27, 0.12, SEAT); soft(m, [[0, DECK + 1.02, -1.97, 0.46, 0.045], [0, DECK + 1.12, -1.985, 0.49, 0.06], [0, DECK + 1.30, -2.01, 0.48, 0.055], [0, DECK + 1.36, -2.02, 0.43, 0.03]], i => i === 1 ? ORANGE : SEAT, 5); for (const x of [0.4, -0.4]) pipe(m, curve([[x, DECK + 0.8, -1.9], [x, DECK + 0.95, -1.99], [x, DECK + 1.2, -2.0]], 3), 0.018, STEEL, 6);
    // shade top: bent pipes, cloth pulled tight over a frame, lights on the edge
    for (const x of [1, -1]) { pipe(m, curve([[x * 0.60, DECK, 0.62], [x * 0.60, DECK + 1.1, 0.50], [x * 0.66, DECK + 2.0, 0.42], [x * 0.74, DECK + 2.24, 0.62]], 5), 0.026, STEEL, 9); pipe(m, curve([[x * 0.60, DECK, -1.35], [x * 0.60, DECK + 1.1, -1.30], [x * 0.66, DECK + 2.0, -1.36], [x * 0.74, DECK + 2.24, -1.62]], 5), 0.026, STEEL, 9); pipe(m, [[x * 0.605, DECK + 1.25, 0.49], [x * 0.605, DECK + 1.25, -1.30]], 0.018, STEEL, 7); pipe(m, [[x * 0.62, DECK + 1.62, -1.32], [x * 0.66, DECK + 2.1, -0.75]], 0.016, STEEL, 6); }
    { const X = 1.02, Z0 = -2.1, Z1 = 1.2, N = 8, K = 9, f = (i, k, low) => { const u = i / N * 2 - 1, v = k / K, z = Z0 + (Z1 - Z0) * v, e = 1 - 0.06 * pow(abs(2 * v - 1), 4); return [u * X * e, DECK + 2.34 - 0.10 * u * u * u * u + 0.05 * v - 0.018 * pow(sin(v * PI * 3), 2) * (1 - u * u) - (low ? 0.035 : 0), z]; };
      for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const put = (a, b, c, d) => { for (const o of [a, b, c, a, c, d]) { m.p.push(...o); m.c.push(...SHADE); } }; put(f(i, k), f(i, k + 1), f(i + 1, k + 1), f(i + 1, k)); put(f(i, k, 1), f(i + 1, k, 1), f(i + 1, k + 1, 1), f(i, k + 1, 1)); }
      const rim = []; for (let i = 0; i <= N; i++) rim.push(f(i, 0)); for (let k = 1; k <= K; k++) rim.push(f(N, k)); for (let i = N - 1; i >= 0; i--) rim.push(f(i, K)); for (let k = K - 1; k >= 0; k--) rim.push(f(0, k)); pipe(m, rim.map(o => [o[0], o[1] - 0.018, o[2]]), 0.026, WHITE, 7); for (const v of [0.2, 0.5, 0.8]) pipe(m, [[-0.96, DECK + 2.25, Z0 + 3.3 * v], [0.96, DECK + 2.25, Z0 + 3.3 * v]], 0.016, STEEL, 6); }
    for (const x of [0.35, -0.35]) soft(m, [[x, DECK + 2.24, 1.23, 0.07, 0.04], [x, DECK + 2.32, 1.23, 0.07, 0.04]], WHITE, 4, 10);
    // two spare boards strapped on top
    for (const [x, y, c] of [[0.36, 2.42, BOARD], [-0.36, 2.42, WHITE]]) { soft(m, [[-0.95, 0.03, 0.03], [-0.9, 0.15, 0.04], [-0.6, 0.23, 0.05], [0, 0.26, 0.055], [0.45, 0.22, 0.05], [0.75, 0.11, 0.035], [0.86, 0.02, 0.02]].map(([z, w, h]) => [x, DECK + y + 0.04 * max(0, z), -0.45 + z, w, h]), c, 2.6, 14, true); for (const z of [-0.85, 0]) box(m, [x, DECK + y + 0.005, z - 0.02, 0.275, 0.062], [x, DECK + y + 0.005, z + 0.02, 0.275, 0.062], BLACK); }
    // tow arch over the engines, with a pad eye and a lamp
    pipe(m, curve([[0.86, DECK + 0.1, -3.72], [0.84, DECK + 0.9, -3.80], [0.66, DECK + 1.28, -3.86], [0, DECK + 1.36, -3.88], [-0.66, DECK + 1.28, -3.86], [-0.84, DECK + 0.9, -3.80], [-0.86, DECK + 0.1, -3.72]], 5), 0.034, STEEL, 9); for (const x of [0.82, -0.82]) pipe(m, [[x, DECK + 0.1, -3.05], [x * 1.0, DECK + 0.95, -3.80]], 0.024, STEEL, 7); soft(m, [[0, DECK + 1.38, -3.88, 0.05, 0.05], [0, DECK + 1.52, -3.88, 0.045, 0.045], [0, DECK + 1.55, -3.88, 0.02, 0.02]], i => i ? ORANGE : DARK, 2, 10);
    // whip and a flag that bellies in the wind
    pipe(m, [[-0.92, DECK + 2.3, -2.0, 0.014], [-0.92, DECK + 3.2, -2.06, 0.010], [-0.92, DECK + 4.1, -2.18, 0.005]], 0.01, DARK, 5);
    { const f = (u, v) => [-0.92 + 0.11 * u * sin(u * 6.5 + v * 0.8), DECK + 3.98 - 0.42 * v - 0.12 * u * u + 0.02 * sin(u * 9), -2.17 - 0.62 * u + 0.03 * v]; for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) { const a = f(i / 8, k / 3), b = f((i + 1) / 8, k / 3), c = f((i + 1) / 8, (k + 1) / 3), d = f(i / 8, (k + 1) / 3), col = ORANGE; for (const o of [a, b, c, a, c, d]) { m.p.push(...o); m.c.push(...col); } for (const o of [a, c, b, a, d, c]) { m.p.push(o[0] + 0.004, o[1], o[2]); m.c.push(...col); } } }
    // what lies about: a cool box, a rescue can, a coil of tow rope, fenders
    soft(m, [[0.45, DECK, 1.95, 0.26, 0.19], [0.45, DECK + 0.30, 1.95, 0.27, 0.20]], WHITE, 7); soft(m, [[0.45, DECK + 0.30, 1.95, 0.285, 0.215], [0.45, DECK + 0.37, 1.95, 0.27, 0.20]], SEAT, 7);
    soft(m, [[-0.36, 0.06, 0.03], [-0.30, 0.12, 0.07], [0.0, 0.15, 0.085], [0.30, 0.12, 0.07], [0.36, 0.06, 0.03]].map(([z, w, h]) => [-0.42, DECK + 0.09, 1.95 + z, w, h]), BUOY, 2.4, 12, true);
    for (let k = 0; k < 4; k++) { const ring = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * 2 * PI, R = 0.20 - 0.012 * k; ring.push([0.52 + R * cos(a), DECK + 0.02 + 0.026 * k, -3.2 + R * sin(a)]); } pipe(m, ring, 0.015, LINE, 5); }
    for (const x of [1, -1]) { pipe(m, [[x * 1.60, 0.98, -2.05, 0.012], [x * 1.60, 0.90, -2.05, 0.05], [x * 1.62, 0.84, -2.05, 0.085], [x * 1.62, 0.46, -2.05, 0.085], [x * 1.60, 0.40, -2.05, 0.03]], 0.08, WHITE, 10); }
    return m;
  }

  // One at the wheel, one at the side waving you off.
  function crew(t) {
    const wave = 0.16 * sin(t * 5.2) * (0.5 + 0.5 * sin(t * 0.7) > 0.35 ? 1 : 0.15);
    return [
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
