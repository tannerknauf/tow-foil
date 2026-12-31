// Jet ski and its driver. Local frame: +z nose, +y up, +x = left side. Origin: waterline centre of the ski.
(function (root) {
  'use strict';
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const WHITE = hex('#f7f5ef'), CORAL = hex('#ff5a3c'), INK = hex('#17323c'), RED = hex('#e2332b'), YEL = hex('#ffc72b'), LIME = hex('#c9f227'), NIGHT = hex('#1b2230'), SKIN = hex('#c98d63'), SHORTS = hex('#1f8a94'), DARK = hex('#0e2129');
  const num = (v, d) => (Number.isFinite(v) ? v : d), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- mesh helpers: triangles are counter-clockwise from outside ---------- */
  const mesh = () => ({ p: [], c: [] });
  function tri(m, a, b, c, col) { m.p.push(...a, ...b, ...c); m.c.push(...col, ...col, ...col); }
  function quad(m, a, b, c, d, col) { tri(m, a, b, c, col); tri(m, a, c, d, col); }
  // rings run counter-clockwise seen from the start end looking down the loft; col(i,j) colours each strip
  function loft(m, rings, col, capA, capB) {
    const n = rings[0].length;
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) {
      const k = (j + 1) % n, A = rings[i], B = rings[i + 1];
      quad(m, A[j], B[j], B[k], A[k], col(i, j));
    }
    const cap = (r, flip, cc) => {
      const o = [0, 1, 2].map(a => r.reduce((s, v) => s + v[a], 0) / n);
      for (let j = 0; j < n; j++) { const a = r[j], b = r[(j + 1) % n]; flip ? tri(m, o, b, a, cc) : tri(m, o, a, b, cc); }
    };
    cap(rings[0], false, capA); cap(rings[rings.length - 1], true, capB || capA);
  }
  // tapered tube through points [x,y,z,r]
  function tube(m, pts, n, col) {
    const rings = pts.map((q, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let w = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; const l = Math.hypot(...w) || 1; w = w.map(v => v / l);
      const h = Math.abs(w[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
      let u = [h[1] * w[2] - h[2] * w[1], h[2] * w[0] - h[0] * w[2], h[0] * w[1] - h[1] * w[0]];
      const lu = Math.hypot(...u) || 1; u = u.map(v => v / lu);
      const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
      return Array.from({ length: n }, (_, j) => {
        const t = j / n * 2 * Math.PI, c = Math.cos(t) * q[3], s = Math.sin(t) * q[3];
        return [0, 1, 2].map(k => q[k] + u[k] * c + v[k] * s);
      });
    });
    loft(m, rings, typeof col === 'function' ? col : () => col, typeof col === 'function' ? col(0, 0) : col);
  }
  // half profile (x >= 0, bottom centre to top centre) -> full ring at z (z may be a function of the point)
  function mirror(half, z) {
    const r = half.map(q => [q[0], q[1], q[2] === undefined ? z : q[2]]);
    for (let j = half.length - 2; j > 0; j--) r.push([-r[j][0], r[j][1], r[j][2]]);
    return r;
  }

  /* ---------- the stand-up: short, narrow, a tray to stand in and a pole to hang on to ---------- */
  function standHull(skin) {
    const COBALT = skin.body, ORANGE = skin.accent, STRIPE = skin.panel, SHADE = skin.hull, INK = hex('#25272a'), MAT = hex('#26292c'), STEEL = hex('#a9b1b6'), DARK = hex('#0a0b0c');
    const m = mesh();
    // z | keel | chine x,y | rail x,y | gunwale x,y | top outer x,y | top inner x,y | floor x,y | middle y
    const R = [
      [1.30, .300, .04, .315, .075, .345, .065, .385, .050, .400, .035, .408, .02, .412, .414],
      [1.20, .120, .13, .200, .200, .320, .180, .400, .150, .440, .105, .468, .06, .482, .488],
      [1.00, -.050, .22, .090, .300, .300, .275, .420, .230, .490, .165, .540, .09, .565, .575],
      [.70, -.170, .285, .010, .350, .280, .325, .425, .275, .520, .195, .590, .10, .625, .640],
      [.35, -.210, .310, -.030, .372, .265, .348, .415, .300, .515, .215, .590, .11, .630, .645],
      [.10, -.215, .318, -.040, .378, .258, .355, .400, .312, .470, .230, .520, .12, .545, .552],
      [-.04, -.215, .320, -.040, .380, .255, .358, .390, .318, .400, .245, .250, .12, .170, .165],
      [-.20, -.215, .320, -.040, .380, .252, .358, .385, .320, .385, .262, .120, .13, .095, .095],
      [-.75, -.215, .320, -.040, .378, .246, .356, .370, .320, .368, .265, .105, .13, .090, .090],
      [-1.14, -.215, .312, -.040, .370, .240, .348, .325, .312, .318, .260, .105, .13, .090, .090],
      [-1.28, -.200, .300, -.030, .355, .232, .330, .250, .295, .235, .245, .112, .13, .096, .096],
    ];
    const rings = R.map(s => mirror([[0, s[1]], [s[2], s[3]], [s[4] - .025, s[5] - .04], [s[4], s[5] - .02], [s[4], s[5] + .015], [s[4] - .02, s[5] + .03], [s[6], s[7]], [s[8], s[9]], [s[10], s[11]], [s[12], s[13]], [0, s[14]]], s[0])), N = rings[0].length;
    loft(m, rings, (i, j) => {
      const s = j < N / 2 ? j : N - 1 - j, z = (R[i][0] + R[i + 1][0]) / 2;
      if (s === 0) return SHADE; if (s === 1) return COBALT; if (s <= 4) return INK; if (s === 5) return ORANGE;
      if (z > .02) return s === 6 ? COBALT : s === 7 ? STRIPE : s === 8 ? COBALT : z > .3 && z < 1.1 ? ORANGE : COBALT;
      return s === 6 ? ORANGE : s === 7 ? INK : MAT;
    }, COBALT, INK);
    // pole: hinged on the hood, padded, running back to the bars
    tube(m, [[-.10, .60, .40, .045], [.10, .60, .40, .045]], 8, STEEL);
    tube(m, [[0, .61, .42, .050], [0, .68, .28, .062], [0, .92, -.28, .055], [0, .985, -.42, .050]], 8, i => (i === 1 ? ORANGE : INK));
    loft(m, [[.02, .80, .05], [-.05, .84, .085], [-.30, .955, .085], [-.38, .985, .05]].map(([z, y, w]) => mirror([[0, y], [w, y], [w, y + .045], [w * .6, y + .07], [0, y + .075]], z)), () => INK, INK);
    for (const s of [1, -1]) {
      tube(m, [[s * .13, .10, -.62, .020], [s * .15, .185, -.60, .024], [s * .255, .185, -.60, .024], [s * .272, .11, -.62, .020]], 6, ORANGE);       // foot holds
      loft(m, [[-.70, .02], [-.80, .055], [-1.12, .055], [-1.20, .03]].map(([z, h]) => { const r = [[s * .33, .15 - h, z], [s * .405, .15 - h, z], [s * .395, .15 + h * .5, z], [s * .33, .15 + h * .5, z]]; return s > 0 ? r : r.reverse(); }), () => INK, INK);
    }
    tube(m, [[-.05, .22, -1.25, .014], [-.045, .36, -1.27, .014], [.045, .36, -1.27, .014], [.05, .22, -1.25, .014]], 5, STEEL);      // tow eye
    const ring = (z, r) => Array.from({ length: 10 }, (_, j) => [Math.cos(j * Math.PI / 5) * r, -.075 + Math.sin(j * Math.PI / 5) * r, z]);
    loft(m, [ring(-1.22, .105), ring(-1.33, .10), ring(-1.34, .075), ring(-1.40, .066), ring(-1.40, .048), ring(-1.35, .04)], i => (i < 1 ? INK : i < 4 ? STEEL : DARK), INK, DARK);
    const MADEOF = [[INK, [.60, 0, .06]], [MAT, [.95, 0, 0]], [STEEL, [.24, 1, 0]], [DARK, [.62, 0, 0]], [SHADE, [.42, 0, .35]], [STRIPE, [.4, 0, .5]], [ORANGE, [.34, 0, .7]]]; m.m = [];
    for (let i = 0; i < m.c.length; i += 3) { const q = MADEOF.find(e => e[0][0] === m.c[i] && e[0][1] === m.c[i + 1] && e[0][2] === m.c[i + 2]); m.m.push(...(q ? q[1] : [.24, 0, 1])); }
    m.kind = 1; m.round = 1; m.tint = skin.accent; return m;
  }
  /* ---------- the others: modelled in Blender (blender/ski.py), painted and stretched here ---------- */
  // what each face is made of, in the order blender/ski.py numbers them: colour (or which of the picked colours) and [roughness, metal, clear coat]
  const MADE = [['body', [.24, 0, 1]], ['hull', [.42, 0, .35]], [hex('#25272a'), [.60, 0, .06]], [hex('#1c1e21'), [.72, 0, 0]], ['panel', [.62, 0, 0]], [hex('#26292c'), [.95, 0, 0]],
    [hex('#a9b1b6'), [.24, 1, 0]], [hex('#17191b'), [.76, 0, 0]], ['accent', [.34, 0, .7]], [hex('#c8d3da'), [.05, 1, 0]], [hex('#0a0b0c'), [.62, 0, 0]], [hex('#0c2c3c'), [.07, 0, 1]]];
  // groups: which pieces it has. warp: how the one shape is stretched
  const MODEL = {
    tow: { groups: ['base', 'cruise'], warp: p => p },
    sport: { groups: ['base', 'sport'], warp([x, y, z]) { const b = Math.max(0, z - .62); return [x * (1 - .10 * Math.min(1, b / .9)), y * (1 - .08 * Math.min(1, b)), z + .06 * b]; } },          // low and sharp
    rescue: { groups: ['base', 'cruise', 'rescue'], warp([x, y, z]) { const t = Math.max(0, Math.min(1, (-z - .98) / .3)), b = Math.max(0, z - .6), o = Math.max(0, Math.abs(x) - .3); return [x + Math.sign(x) * o * .24, y + .05 * Math.min(1, b), z - .26 * t + .10 * b]; } },      // longer and wider
  };
  let shape = null;
  function take() {
    if (shape) return shape; const [meta, v, i] = root.Foil.skiShape, raw = t => { const s = atob(t), b = new Uint8Array(s.length); for (let n = 0; n < b.length; n++) b[n] = s.charCodeAt(n); return b; };
    root.Foil.skiShape = null; return (shape = { meta, v: new DataView(raw(v).buffer), i: new Uint16Array(raw(i).buffer) });
  }
  // -> { v: [place, normal, colour, light reaching it, material] for each point, i: triangles }, ready for the engine
  function painted(groups, warp, skin) {
    const { meta, v, i } = take(), at = new Int32Array(meta.n).fill(-1), used = [], idx = [];
    for (const g of groups) { const [a, k] = meta.groups[g]; for (let e = a; e < a + k; e++) { const q = i[e]; if (at[q] < 0) { at[q] = used.length; used.push(q); } idx.push(at[q]); } }
    const out = new Float32Array(used.length * 13);
    for (let r = 0; r < used.length; r++) {
      const o = used[r] * 12, w = r * 13, p = warp([0, 2, 4].map(e => v.getInt16(o + e, true) / 12000)), [c, m] = MADE[v.getUint8(o + 9)], col = typeof c === 'string' ? skin[c] : c;
      for (let e = 0; e < 3; e++) { out[w + e] = p[e]; out[w + 3 + e] = v.getInt8(o + 6 + e) / 127; out[w + 6 + e] = col[e]; out[w + 10 + e] = m[e]; } out[w + 9] = v.getUint8(o + 10) / 255;
    }
    return { ready: true, v: out, i: new Uint16Array(idx), kind: 1, tint: skin.accent };
  }
  const hull = (id, skin) => { if (id === 'stand') return standHull(skin); const q = MODEL[id] || MODEL.tow; return painted(q.groups, q.warp, skin); };

  /* ---------- rescue sled: a thick inflatable mat hooked to the stern. Local origin: where it hooks on; it runs back along -z ---------- */
  const SLEDS = { tow: [CORAL, WHITE, INK], sport: [NIGHT, LIME, DARK], rescue: [RED, YEL, INK], stand: [NIGHT, WHITE, DARK] };
  function sled(id, s) {
    const m = mesh(), [A, B, G] = SLEDS[id] || SLEDS.tow, L = s.len, H = s.half, N = 14, T = .15;
    const rings = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, nose = Math.min(1, u / .10), tail = Math.min(1, (1 - u) / .07), w = H * (.62 + .38 * Math.sqrt(nose)) * (.86 + .14 * Math.sqrt(tail)), t = T * (.45 + .55 * Math.sqrt(Math.min(nose, tail))), up = .10 * Math.max(0, 1 - u / .22) ** 2;       // the front turns up a little so it rides over chop
      const y = up, z = -.10 - u * L, r = [];
      r.push([w * .55, y, z], [w * .9, y + .01, z], [w, y + t * .5, z], [w * .93, y + t * 1.05, z], [w * .72, y + t * 1.12, z], [w * .66, y + t * .92, z]);
      for (let j = 5; j >= 0; j--) r.push([-r[j][0], r[j][1], r[j][2]]);
      rings.push(r);
    }
    loft(m, rings, (i, j) => (j === 1 || j === 2 || j === 9 || j === 8 ? A : j === 3 || j === 7 ? B : j === 0 || j === 11 || j === 10 ? G : j === 4 || j === 6 ? A : i % 2 ? [.24, .31, .35] : [.19, .26, .30]), A, A);
    for (const q of [1, -1]) for (let i = 0; i < 4; i++) {                  // handles down both sides, and a pair at the top for him to hold
      const z = -.10 - L * (.20 + .20 * i), x = q * H * .84, y = T * 1.10; tube(m, [[x, y, z, .014], [x, y + .055, z - .03, .016], [x, y + .055, z - .15, .016], [x, y, z - .18, .014]], 5, WHITE);
    }
    for (const q of [1, -1]) tube(m, [[q * .10, .08, .16, .014], [q * H * .55, .12, -.12, .014]], 5, WHITE);       // straps to the stern
    return m;
  }

  /* ---------- handlebars ---------- */
  const PIVOT = [0, .85, .40], PIVOT2 = [0, 1.02, -.44], pivot = id => (id === 'stand' ? PIVOT2 : PIVOT), GRIP = [.335, .045, -.115], TURN = .5;       // where they turn, the same as in blender/ski.py; full lock is about 29 degrees
  const steerOf = k => clamp(num(k.st, num(k.steer, 0)), -1, 1);
  const barsAngle = k => -TURN * steerOf(k);                               // rotation about +y; steer + is right
  const bars = skin => painted(['bars'], p => p, skin);

  /* ---------- driver ---------- */
  // vectors out of a ring that is used over and over, so a pose leaves nothing to clean up (see mod/rider.js)
  const RING = Array.from({ length: 1024 }, () => [0, 0, 0]); let ri = 0;
  const V3 = (x, y, z) => { const v = RING[ri = (ri + 1) & 1023]; v[0] = x; v[1] = y; v[2] = z; return v; };
  const spin = (v, a) => V3(v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], v[2] * Math.cos(a) - v[0] * Math.sin(a));
  const add = (a, b, k = 1) => V3(a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // two-bone joint between a and b, bent towards pole; stretches rather than letting go
  function joint(a, b, l1, l2, px, py, pz) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], L = Math.hypot(x, y, z) || 1e-6, dx = x / L, dy = y / L, dz = z / L;
    const k = Math.max(1, L / (l1 + l2)), u = l1 * k, w = l2 * k, m = clamp((L * L + u * u - w * w) / (2 * L), -u, u), h = Math.sqrt(Math.max(0, u * u - m * m)), t = px * dx + py * dy + pz * dz;
    const qx = px - dx * t, qy = py - dy * t, qz = pz - dz * t, l = Math.hypot(qx, qy, qz) || 1; return V3(a[0] + dx * m + qx / l * h, a[1] + dy * m + qy / l * h, a[2] + dz * m + qz / l * h);
  }

  const SEAT = .665, FOOT = .0;                                            // how high his hips are, and how far forward his feet
  /* His weight, on springs, pushed about by what the hull does. S keeps it from frame to frame.
     y: hips off the seat, or legs bent when he stands; x, z: sideways and fore and aft; tx, tz: the lean of his back; yaw: where he looks.
     e: { id, look: 0 to 1 he looks for the foiler, mate: which way that is from the nose (rad, + is left) } */
  const VEL = { y: 'yv', x: 'xv', z: 'zv', tx: 'txv', tz: 'tzv', yaw: 'yawv' }, go = (s, n, to, w, z, h, f) => { const v = VEL[n]; s[v] += (w * w * (to - s[n]) - 2 * z * w * s[v] + (f || 0)) * h; s[n] += s[v] * h; };
  function feel(S, k, dt, e) {
    const on = e && e.id === 'stand', A = k.fly, st = steerOf(k), V = Math.max(0, num(k.V, 0)), pit = A ? 0 : clamp(num(k.pit, 0), -.9, .9), rol = A ? 0 : clamp(num(k.rol, 0), -.8, .8), air = clamp(num(k.air, 0), 0, 1), fast = Math.min(1, V / 11), vy = num(k.vy, 0);
    const fresh = S.y === undefined || !(dt >= 0) || dt > .25; if (fresh) Object.assign(S, { yv: 0, xv: 0, zv: 0, txv: 0, tzv: 0, yawv: 0, stv: 0, ay: 0, af: 0, vy, V, chop: 0, t: 0 });
    else if (dt > 0) { const m = 1 - Math.exp(-dt / .03), n = 1 - Math.exp(-dt / .10); S.ay += (clamp((vy - S.vy) / dt, -30, 45) - S.ay) * m; S.af += (clamp((V - S.V) / dt, -9, 9) - S.af) * n; S.chop += (Math.min(1, Math.abs(S.ay) / 9) - S.chop) * (1 - Math.exp(-dt / (Math.abs(S.ay) / 9 > S.chop ? .15 : 1.4))); S.t += dt; }
    S.vy = vy; S.V = V; S.dt = fresh ? -1 : dt;
    const tuck = A ? num(A.tuck, 0) : 0, coil = A ? 0 : clamp(Math.abs(num(k.wind, 0)), 0, 1), lean = clamp(st * (.25 + .75 * Math.min(1, V / 4.5)) * .6 + .4 * clamp(num(k.rate, 0) * V / 7, -1, 1), -1, 1), rough = S.chop * Math.min(1, V / 5);
    // over chop and in the air he is up off the seat, on his legs; before a trick he coils, in it he folds up small. The landing goes into his knees
    const y = on ? -.05 * fast - .05 * rough - .05 * Math.abs(lean) + .02 * air - .24 * tuck - .16 * coil : .075 * rough + .05 * Math.abs(lean) * fast + .10 * air - .06 * tuck - .05 * coil;
    const x = (on ? -.15 : -.085) * lean + .10 * Math.sin(rol), z = -.05 * coil - .04 * tuck + .10 * Math.sin(pit) + (on ? -.02 * fast - .05 * Math.abs(lean) : .03 * air);
    const tx = -.42 * lean + .38 * Math.sin(rol), tz = .30 + .12 * fast + .15 * rough + .50 * Math.sin(pit) + .12 * air + (on ? .12 : .35) * tuck + (on ? .06 : .15) * coil + .16 * Math.abs(lean);
    const look = clamp(num(e && e.look, 0), 0, 1) * (1 - .7 * Math.abs(st)), mate = clamp(num(e && e.mate, 1.9), -1.95, 1.95), yaw = mate * look + (1 - look) * (-.55 * st - .10 * clamp(num(k.rate, 0), -1.5, 1.5));      // where he turns, or back at the foiler
    if (fresh) Object.assign(S, { y, x, z, tx, tz, yaw, st });
    else for (let n = Math.ceil(dt / .006), h = n ? dt / n : 0; n > 0; n--) {
      go(S, 'y', y, on ? 10 : 11, .62, h, -.55 * S.ay); go(S, 'x', x, 7, .85, h); go(S, 'z', z, 8, .85, h, -.35 * S.af); go(S, 'tx', tx, 6.5, .75, h); go(S, 'tz', tz, 7, .72, h, -.9 * S.af + .25 * Math.min(0, S.yv)); go(S, 'yaw', yaw, 8, .9, h);
      const lo = on ? -.29 : -.012, hi = on ? .05 : .20; if (S.y < lo) { S.y = lo; S.yv = Math.max(S.yv, -.12 * S.yv); } if (S.y > hi) { S.y = hi; S.yv = Math.min(S.yv, 0); }      // the seat, and the length of his legs
    }
    return S;
  }
  const calm = {}, one = {};
  // elbows swing round to where they want to be, they do not flick across
  function elbow(e, S, sh, w, x, y, z) { const k = S.dt >= 0 && (e[0] || e[1] || e[2]) ? 1 - Math.exp(-S.dt * 9) : 1, a = joint(sh, w, .29, .26, e[0] + (x - e[0]) * k, e[1] + (y - e[1]) * k, e[2] + (z - e[2]) * k); let l = 0; for (let i = 0; i < 3; i++) l += (e[i] = a[i] - (sh[i] + w[i]) / 2) ** 2; l = Math.sqrt(l) || 1; for (let i = 0; i < 3; i++) e[i] /= l; return a; }
  function driverPose(k, t, lookBack, id, S) {
    const on = id === 'stand', PIVOT = pivot(id); k = k || {}; t = num(t, 0);
    if (!S || S.y === undefined) { S = calm; S.y = undefined; one.id = id; one.look = clamp(num(lookBack, 0), 0, 1); feel(S, k, NaN, one); }
    const V = Math.max(0, num(k.V, 0)), buzz = .004 * Math.min(1, V / 8) * (1 - clamp(num(k.air, 0), 0, 1)) * Math.sin(t * 17), breath = .004 * Math.sin(t * 1.9), ang = barsAngle(k), twist = clamp(.36 * S.yaw * (1 - .85 * Math.abs(steerOf(k))) + .55 * ang, -.62, .62);      // shoulders turn with the bars, and with his head
    let hip = V3(S.x, (on ? .885 : SEAT) + S.y + buzz, (on ? -1.0 + .62 * Math.min(0, S.y) : -.15) + S.z), T; const j = {}, fold = on ? Math.max(0, -S.y) * .45 : 0;
    { const l = Math.hypot(S.tx, 1, S.tz + fold); T = V3(S.tx / l, 1 / l, (S.tz + fold) / l); }
    const UPR = .425, side = V3(1, 0, 0), grips = [0, 0], sh = [0, 0];
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; grips[i] = add(PIVOT, spin(V3(s * GRIP[0], GRIP[1], GRIP[2]), ang)); }
    const wrist = i => add(grips[i], spin(V3((i ? -1 : 1) * .005, .036, -.074), ang)), chest = () => { const c = add(hip, T, UPR), q = spin(side, twist), d = q[0] * T[0] + q[1] * T[1] + q[2] * T[2], x = q[0] - T[0] * d, y = q[1] - T[1] * d, z = q[2] - T[2] * d, l = Math.hypot(x, y, z); j.Lc = V3(x / l, y / l, z / l); sh[0] = add(c, j.Lc, .18); sh[1] = add(c, j.Lc, -.18); };
    // his hands never leave the grips: too far off and his back and hips go to them, too close and he sits back
    for (let n = 0; n < 6; n++) { chest(); let far = 0; for (let i = 0; i < 2; i++) { const w = wrist(i), q0 = dist(w, sh[i]), e = q0 > .54 ? q0 - .54 : q0 < .27 && n < 3 ? (q0 - .27) * .4 : 0; if (!e) continue; far = 1; const l = e / q0 * .75, d = V3((w[0] - sh[i][0]) * l, (w[1] - sh[i][1]) * l, (w[2] - sh[i][2]) * l), nk = add(add(hip, T, UPR), d); hip = add(hip, d, .3); const q = add(nk, hip, -1), m = Math.hypot(q[0], q[1], q[2]); T = V3(q[0] / m, q[1] / m, q[2] / m); } if (!far) break; }
    chest(); const front = V3(j.Lc[1] * T[2] - j.Lc[2] * T[1], j.Lc[2] * T[0] - j.Lc[0] * T[2], j.Lc[0] * T[1] - j.Lc[1] * T[0]);
    j.P = hip; j.nk = add(add(hip, T, .478 + breath), front, -.005); j.Lh = V3(Math.cos(twist * .35), -.10 * S.tx, -Math.sin(twist * .35));
    // the head stays level and turns much further than the chest
    const sr = k.fly ? 0 : Math.sin(clamp(num(k.rol, 0), -.8, .8)), sp = k.fly ? 0 : Math.sin(clamp(num(k.pit, 0), -.9, .9)), hx = T[0] * .35 + sr * .55, hy = 1, hz = T[2] * .30 + sp * .55, hl = Math.hypot(hx, hy, hz); j.hu = V3(hx / hl, hy / hl, hz / hl);
    const yaw = clamp(S.yaw, twist - 1.3, twist + 1.3), lx = Math.sin(yaw), ly = -.05, lz = Math.cos(yaw), d = lx * j.hu[0] + ly * j.hu[1] + lz * j.hu[2], l = Math.hypot(lx - d * j.hu[0], ly - d * j.hu[1], lz - d * j.hu[2]); j.look = V3((lx - d * j.hu[0]) / l, (ly - d * j.hu[1]) / l, (lz - d * j.hu[2]) / l); j.hc = add(add(j.nk, j.hu, .155), j.look, .02);
    // arms: elbows out and down, the hands turn with the bars. Legs: feet planted, knees round the seat or over the toes
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, n = i ? 'R' : 'L', w = wrist(i), h = add(add(hip, j.Lh, s * .095), V3(0, -.02, .01)), foot = on ? V3(s * .165, .135, s > 0 ? -.74 : -.98) : V3(s * .335, .172, FOOT);
      j['sh' + n] = sh[i]; j['wr' + n] = w; j['el' + n] = elbow(S['e' + n] || (S['e' + n] = [0, 0, 0]), S, sh[i], w, s * j.Lc[0], s * j.Lc[1] - .55, s * j.Lc[2] - .45); j['ha' + n] = add(grips[i], spin(V3(s * .010, .010, .02), ang)); j['bar' + n] = spin(V3(-s, 0, 0), ang);
      j['hip' + n] = h; j['an' + n] = foot; j['kn' + n] = on ? joint(h, foot, .43, .43, s * .30 - .25 * S.tx, .1, 1) : joint(h, foot, .43, .43, s * .55, .25, 1); j['toe' + n] = V3(foot[0] + s * .02, foot[1] - .05, foot[2] + .19);
    }
    const out = S.j || (S.j = {}); for (const n in j) { const v = j[n], q = out[n] || (out[n] = [0, 0, 0]); q[0] = v[0]; q[1] = v[1]; q[2] = v[2]; }
    return { limbs: NONE, balls: NONE, j: out, grip: 1, fingers: NONE };
  }
  const NONE = [];

  const API = { hull, sled, MADE, MODEL, bars, driverPose, feel, barsAngle, PIVOT, pivot, TOW: [0, .75, -1.3] };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).jetski = API;
})(typeof window !== 'undefined' ? window : globalThis);
