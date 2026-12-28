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
  const hull = (id, skin) => { const q = MODEL[id] || MODEL.tow; return painted(q.groups, q.warp, skin); };

  /* ---------- rescue sled: a thick inflatable mat hooked to the stern. Local origin: where it hooks on; it runs back along -z ---------- */
  const SLEDS = { tow: [CORAL, WHITE, INK], sport: [NIGHT, LIME, DARK], rescue: [RED, YEL, INK] };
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
  const PIVOT = [0, .85, .40], GRIP = [.335, .045, -.115], TURN = .5;       // where they turn, the same as in blender/ski.py; full lock is about 29 degrees
  const steerOf = k => clamp(num(k.st, num(k.steer, 0)), -1, 1);
  const barsAngle = k => -TURN * steerOf(k);                               // rotation about +y; steer + is right
  const bars = skin => painted(['bars'], p => p, skin);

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

  const SEAT = .665, FOOT = .0;                                            // how high his hips are, and how far forward his feet
  function driverPose(k, t, lookBack) {
    k = k || {}; t = num(t, 0);
    const look = clamp(num(lookBack, 0), 0, 1), V = Math.max(0, num(k.V, 0)), air = clamp(num(k.air, 0), 0, 1), st = steerOf(k);
    const lean = st * (.3 + .7 * Math.min(1, V / 4.5)), fast = Math.min(1, V / 8), up = .13 * air;
    const buzz = .006 * fast * (1 - air) * Math.sin(t * 17), breath = .004 * Math.sin(t * 1.9);
    const limbs = [], balls = [];
    const limb = (a, b, r0, r1, c) => limbs.push({ a, b, r0, r1, c: c.slice() }), ball = (p, r, c) => balls.push({ p, r, c: c.slice() });

    const hip = [-.05 * lean, SEAT + up + buzz, -.15 + .05 * air];
    const twist = -.18 * st + .5 * look;                                     // looks over the left shoulder, right hand stays on the throttle
    const chest = [-.17 * lean + .02 * look, hip[1] + .37 - .02 * fast - .02 * Math.abs(lean) + breath, hip[2] + .13 + .05 * fast + .03 * air - .05 * look];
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
      const h = add(hip, [s * .09, -.02, .01]), foot = [s * .335, .172, FOOT], knee = joint(h, foot, .43, .43, [s * .55, .25, 1]);
      const cuff = h.map((v, i) => v + (knee[i] - v) * .68);
      limb(h, cuff, .092, .088, SHORTS); limb(cuff, knee, .068, .056, SKIN); limb(knee, foot, .056, .038, SKIN);
      limb([foot[0], .135, foot[2] - .05], [foot[0] + s * .012, .125, foot[2] + .15], .045, .036, INK);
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
      const k = s > 0 ? 'L' : 'R', sh = body([s * .18, .045, -.01]), hand = add(PIVOT, spin([s * GRIP[0], GRIP[1], GRIP[2]], ang)), wrist = add(hand, spin([s * .005, .036, -.074], ang)), foot = [s * .335, .172, FOOT], h = add(hip, [s * .095, -.02, .01]);
      j['sh' + k] = sh; j['wr' + k] = wrist; j['el' + k] = joint(sh, wrist, .29, .26, [s * .9, -.55, -.35]); j['ha' + k] = add(hand, spin([s * .010, .010, .02], ang)); j['bar' + k] = spin([-s, 0, 0], ang); j['hip' + k] = h; j['an' + k] = foot; j['kn' + k] = joint(h, foot, .43, .43, [s * .55, .25, 1]); j['toe' + k] = [foot[0] + s * .02, .122, foot[2] + .19];
    }
    return { limbs, balls, j, grip: 1, fingers: [] };
  }
  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

  const API = { hull, sled, MADE, MODEL, bars, driverPose, barsAngle, PIVOT, TOW: [0, .75, -1.3] };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).jetski = API;
})(typeof window !== 'undefined' ? window : globalThis);
