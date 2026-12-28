// Jet ski and its driver. Local frame: +z nose, +y up, +x = left side. Origin: waterline centre of the ski.
(function (root) {
  'use strict';
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const WHITE = hex('#f7f5ef'), SHADE = hex('#dcdfd9'), CORAL = hex('#ff5a3c'), INK = hex('#17323c'), MAT = hex('#2f4e59'),
    STEEL = hex('#9fb0b3'), GLASS = hex('#2b6677'), SKIN = hex('#c98d63'), SHORTS = hex('#1f8a94'), DARK = hex('#0e2129'), YEL = hex('#ffc72b'), RED = hex('#e2332b'), LIME = hex('#c9f227'), NIGHT = hex('#1b2230');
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

  /* ---------- the ski: modelled in Blender (blender/ski.py), painted and stretched here ---------- */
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
  const hull = (id, skin) => { if (id === 'stand') return finish(standHull()); const q = MODEL[id] || MODEL.tow; return painted(q.groups, q.warp, skin); };

  /* ---------- the stand-up: short, narrow, a tray to stand in and a pole to hang on to ---------- */
  // It keeps its own colours. finish: gives the flat shapes their materials and rounded edges
  const finish = m => root.Foil.look.finish('stand', m, 1);
  const COBALT = hex('#1f4fd6'), ORANGE = hex('#ff7a1f');
  function standHull() {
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
      if (z > .02) return s === 6 ? COBALT : s === 7 ? WHITE : s === 8 ? COBALT : z > .3 && z < 1.1 ? ORANGE : COBALT;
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
    return m;
  }

  /* ---------- rescue sled: a thick inflatable mat hooked to the stern. Local origin: where it hooks on; it runs back along -z ---------- */
  const SLEDS = { tow: [CORAL, WHITE, INK], sport: [NIGHT, LIME, DARK], rescue: [RED, YEL, INK], stand: [hex('#1f4fd6'), hex('#ff7a1f'), INK] };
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
  const PIVOT = [0, .85, .40], PIVOT2 = [0, 1.02, -.44], pivot = id => (id === 'stand' ? PIVOT2 : PIVOT), GRIP = [.335, .045, -.115], TURN = .5;       // full lock is about 29 degrees
  const steerOf = k => clamp(num(k.st, num(k.steer, 0)), -1, 1);
  const barsAngle = k => -TURN * steerOf(k);                               // rotation about +y; steer + is right
  const bars = (id, skin) => (id === 'stand' ? finish(standBars()) : painted(['bars'], p => p, skin));      // PIVOT is the same in blender/ski.py
  function standBars() {
    const m = mesh();
    tube(m, [[0, -.17, .06, .06], [0, -.02, .01, .045], [0, .03, 0, .05]], 7, INK);
    tube(m, [[.24, .045, -.07, .017], [.1, .02, 0, .02], [-.1, .02, 0, .02], [-.24, .045, -.07, .017]], 6, STEEL);
    loft(m, [[.05, .8], [.03, 1], [-.045, 1], [-.06, .8]].map(([z, q]) => mirror([[0, .0], [.1 * q, .005], [.105 * q, .05], [.07 * q, .075], [0, .08]], z)),
      (i, j) => (j === 2 || j === 5 ? CORAL : INK), CORAL, INK);
    for (const s of [1, -1]) {
      tube(m, [[s * .24, .045, -.07, .027], [s * .425, .045, -.158, .025], [s * .43, .045, -.161, .034], [s * .45, .045, -.17, .032]], 7, i => (i === 0 ? DARK : CORAL));
      tube(m, [[s * .22, .05, -.03, .012], [s * .37, .04, -.055, .009]], 4, STEEL);
    }
    return m;
  }

  /* ---------- driver ---------- */
  // two-bone joint between a and b, bent towards pole; stretches rather than letting go
  function joint(a, b, l1, l2, pole) {
    let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const L = Math.hypot(...d) || 1e-6; d = d.map(v => v / L);
    const k = Math.max(1, L / (l1 + l2)), u = l1 * k, w = l2 * k;
    const x = clamp((L * L + u * u - w * w) / (2 * L), -u, u), h = Math.sqrt(Math.max(0, u * u - x * x));
    const dot = pole[0] * d[0] + pole[1] * d[1] + pole[2] * d[2];
    const p = pole.map((v, i) => v - d[i] * dot), lp = Math.hypot(...p) || 1;
    return a.map((v, i) => v + d[i] * x + p[i] / lp * h);
  }
  const spin = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], v[2] * Math.cos(a) - v[0] * Math.sin(a)];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

  const SEAT = .665;                                                       // how high his hips are
  function driverPose(k, t, lookBack, id) {
    const on = id === 'stand', PIVOT = pivot(id), tuck = clamp(k && k.trick ? .55 + .45 * num(k.trick.u, 0) : 0, 0, 1) * Math.min(1, k && k.trick ? k.trick.t / .15 : 0);
    k = k || {}; t = num(t, 0);
    const look = clamp(num(lookBack, 0), 0, 1), V = Math.max(0, num(k.V, 0)), air = clamp(num(k.air, 0), 0, 1), st = steerOf(k);
    const lean = st * (.3 + .7 * Math.min(1, V / 4.5)), fast = Math.min(1, V / 8), up = (on ? .03 : .13) * air - (on ? .24 : .12) * tuck;
    const buzz = .006 * fast * (1 - air) * Math.sin(t * 17), breath = .004 * Math.sin(t * 1.9);
    const limbs = [], balls = [];
    const limb = (a, b, r0, r1, c) => limbs.push({ a, b, r0, r1, c: c.slice() }), ball = (p, r, c) => balls.push({ p, r, c: c.slice() });

    const hip = on ? [-.11 * lean, .885 + up + buzz - .03 * fast, -1.0 - .05 * tuck - .03 * fast] : [-.05 * lean, SEAT + up + buzz, -.15 + .05 * air];
    const twist = -.18 * st + .5 * look;                                     // looks over the left shoulder, right hand stays on the throttle
    const chest = [-.17 * lean + .02 * look, hip[1] + .37 - .02 * fast - .02 * Math.abs(lean) + breath, hip[2] + .13 + .05 * fast + .03 * air - .05 * look + (on ? .07 + .06 * fast : 0)];
    const footAt = s => on ? [s * .165, .135, s > 0 ? -.74 : -.98] : [s * .335, .172, 0], knees = s => on ? [s * .30, .1, 1] : [s * .55, .25, 1];
    const body = v => add(chest, spin(v, twist));

    // vest: two side panels make a chest that is wider than it is deep
    for (const s of [1, -1]) {
      limb(add(hip, [s * .055, .06, .005]), body([s * .075, .015, 0]), .115, .118, CORAL);
      limb(body([s * .085, .092, -.06]), body([s * .08, .092, .06]), .045, .045, INK);        // shoulder straps
    }
    const mid = f => [0, 1, 2].map(i => hip[i] + (chest[i] - hip[i]) * f);
    for (const f of [.42, .72]) {                                                            // belts
      const c = mid(f), a = twist * f; limb(add(c, spin([-.115, .02, .098], a)), add(c, spin([.115, .02, .098], a)), .028, .028, INK);
    }
    limb(add(hip, [-.07, 0, 0]), add(hip, [.07, 0, 0]), .118, .118, SHORTS);

    // legs: feet stay planted in the footwells, knees grip the seat and soak up the air time
    for (const s of [1, -1]) {
      const h = add(hip, [s * .09, -.02, .01]), foot = footAt(s), knee = joint(h, foot, .43, .43, knees(s));
      const cuff = h.map((v, i) => v + (knee[i] - v) * .68);
      limb(h, cuff, .092, .088, SHORTS); limb(cuff, knee, .068, .056, SKIN); limb(knee, foot, .056, .038, SKIN);
      limb([foot[0], foot[1] - .037, foot[2] - .05], [foot[0] + s * .012, foot[1] - .047, foot[2] + .15], .045, .036, INK);
    }
    // arms: the hands ride on the grips as the bars turn
    const ang = barsAngle(k);
    for (const s of [1, -1]) {
      const sh = body([s * .19, .055, 0]), hand = add(PIVOT, spin([s * GRIP[0], GRIP[1], GRIP[2]], ang));
      const wrist = add(hand, spin([s * .005, .022, -.045], ang)), el = joint(sh, wrist, .29, .26, [s * .9, -.55, -.35]);
      const slv = sh.map((v, i) => v + (el[i] - v) * .42);
      limb(sh, slv, .062, .056, WHITE); limb(slv, el, .047, .041, SKIN); limb(el, wrist, .042, .031, SKIN);
      ball(hand, .042, SKIN);
    }
    // head: eyes level, turning much further than the chest
    const yaw = twist + 1.75 * look - .22 * st * (1 - look), tilt = -.05 * lean;
    const nl = limbs.length, nb = balls.length;
    const neck = body([0, .10, .005]), head = add(neck, [tilt * .5 + .02 * look, .155, .03 - .02 * look]), at = v => add(head, spin(v, yaw));
    limb(neck, add(head, [0, -.05, -.01]), .052, .05, SKIN);
    ball(head, .102, SKIN); ball(at([0, -.045, .035]), .068, SKIN); ball(at([0, -.012, .104]), .018, SKIN);
    limb(at([-.062, .014, .072]), at([.062, .014, .072]), .026, .026, DARK);                  // sunglasses
    ball(at([0, .036, -.012]), .106, WHITE);                                                 // cap
    limb(at([-.035, .055, .085]), at([-.03, .042, .175]), .026, .018, CORAL); limb(at([.035, .055, .085]), at([.03, .042, .175]), .026, .018, CORAL);
    limb(at([0, .052, .085]), at([0, .042, .185]), .026, .018, CORAL);
    for (let i = limbs.length - 3; i < limbs.length; i++) limbs[i].peak = true;
    for (let i = nl; i < limbs.length; i++) limbs[i].head = true; for (let i = nb; i < balls.length; i++) balls[i].head = true;      // left out when the view is from his eyes
    const j = { P: hip, nk: neck, hc: head, hu: sub3(head, neck), look: spin([0, 0, 1], yaw), Lh: [1, 0, 0], Lc: spin([1, 0, 0], twist) };
    for (const s of [1, -1]) {
      const k = s > 0 ? 'L' : 'R', sh = body([s * .18, .045, -.01]), hand = add(PIVOT, spin([s * GRIP[0], GRIP[1], GRIP[2]], ang)), wrist = add(hand, spin([s * .005, .036, -.074], ang)), foot = footAt(s), h = add(hip, [s * .095, -.02, .01]);
      j['sh' + k] = sh; j['wr' + k] = wrist; j['el' + k] = joint(sh, wrist, .29, .26, [s * .9, -.55, -.35]); j['ha' + k] = add(hand, spin([s * .010, .010, .02], ang)); j['bar' + k] = spin([-s, 0, 0], ang); j['hip' + k] = h; j['an' + k] = foot; j['kn' + k] = joint(h, foot, .43, .43, knees(s)); j['toe' + k] = [foot[0] + s * .02, foot[1] - .05, foot[2] + .19];
    }
    return { limbs, balls, j, grip: 1, fingers: [] };
  }
  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

  const API = { hull, sled, MADE, MODEL, bars, driverPose, barsAngle, PIVOT, pivot, TOW: [0, .75, -1.3] };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).jetski = API;
})(typeof window !== 'undefined' ? window : globalThis);
