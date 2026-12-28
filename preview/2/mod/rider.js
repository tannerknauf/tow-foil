// The foiler's body, posed in the board's local frame.
// Origin = deck centre, y = 0 is the deck top, +z nose, +y up, +x = LEFT rail.
// Regular stance: left foot forward, chest facing the right rail (-x).
(function (root) {
  const { min, max, abs, sin, cos, sqrt } = Math;
  const INK = [0.106, 0.169, 0.2], INK2 = [0.15, 0.225, 0.262], CORAL = [1, 0.353, 0.235],
    SKIN = [0.788, 0.553, 0.388], SKIN2 = [0.72, 0.48, 0.33], HAIR = [0.36, 0.22, 0.12];
  // bone lengths, metres (adds up to 1.78 m stood straight)
  const B = { THIGH: 0.43, SHIN: 0.42, UPPER: 0.29, FORE: 0.26, HAND: 0.07, SPINE: 0.5, SHOULDER: 0.44, HIPW: 0.095, SHW: 0.18, ANKLE: 0.085 };
  const LEG = (B.THIGH + B.SHIN) * 0.99, ARM = (B.UPPER + B.FORE) * 0.99;

  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ease = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mix = (a, b, k) => add(a, sub(b, a), k);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => sqrt(dot(a, a));
  const unit = (a, d) => { const l = len(a); return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : d || [0, 1, 0]; };
  const perp = (a, n) => add(a, n, -dot(a, n));                    // the part of a at right angles to unit n
  const key = (a, b, c, u, v) => mix(mix(a, b, u), c, v);          // lying -> kneeling -> standing

  // Two-bone joint. Returns [middle, end]; both bones always keep their exact length.
  function ik(from, to, l1, l2, pole, floor) {
    const v = sub(to, from), n = unit(v, [0, -1, 0]);
    const d = clamp(len(v), abs(l1 - l2) + 0.02, (l1 + l2) * 0.995);
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = sqrt(max(0, l1 * l1 - a * a));
    const base = add(from, n, a);
    let p = perp(pole, n); if (len(p) < 1e-3) p = perp([-1, 0.01, 0.02], n);
    p = unit(p);
    let m = add(base, p, h);
    for (let i = 0; i < 8 && m[1] < floor; i++) { p = unit(perp(add(p, [0, 1, 0], 0.35), n), p); m = add(base, p, h); }
    return [m, add(from, n, d)];
  }

  function pose(r, o) {
    r = r || {}; o = o || {};
    const xw = clamp(num(r.xw, 0), -1, 1), lw = clamp(num(r.lw, 0), -1, 1), load = clamp(num(r.load, 1), 0, 3);
    const { lag = 0, dip = 0, lead = 0 } = o.loose || {};              // how far his body trails behind what the board just did (loosen, below)
    const st = clamp(num(r.stand, 1), 0, 1), th = clamp(num(r.th, 0), -0.6, 0.6), t = num(o.t, 0), tuck = clamp(num(o.tuck, 0), 0, 1), tow = clamp(num(o.towing, 0), 0, 1);
    const panel = Array.isArray(o.suit) && o.suit.length > 2 && o.suit.every(Number.isFinite) ? o.suit.slice(0, 3) : CORAL;   // wetsuit panel colour
    const shaky = min(1.6, abs(num(r.ph, 0)) + abs(num(r.thv, 0)));
    const u = ease(0, 0.5, st), s = ease(0.5, 1, st), plant = ease(0.45, 0.8, st), swing = ease(0.05, 0.5, st);
    const amp = (0.006 + 0.05 * shaky) * s, w1 = amp * sin(t * 7.3), w2 = amp * sin(t * 5.9 + 1.7), w3 = amp * sin(t * 9.1 + 0.6);
    const H = Array.isArray(o.handle) ? o.handle : [];
    const grip = [num(H[0], 0), num(H[1], 0.35 + 0.7 * st), num(H[2], 0.45)];

    /* feet. Planted for good once stand passes 0.8 */
    const toeF = unit([-0.93 * swing, 0, 0.36 * swing - (1 - swing)], [-1, 0, 0]);
    const toeB = unit([-0.15 - 0.85 * plant, 0, -(1 - plant) + 0.04 * plant], [-1, 0, 0]);
    const footF = [0.1 * (1 - swing), 0.1 * sin(Math.PI * swing), -1.26 + 1.54 * swing];
    const footB = [-0.1 * (1 - plant), 0.05 * sin(Math.PI * plant), -1.26 + 0.64 * u * (1 - plant) + 1.04 * plant];
    const ankF = add(add(footF, toeF, -0.05), [0, 1, 0], B.ANKLE), ankB = add(add(footB, toeB, -0.05), [0, 1, 0], B.ANKLE);

    /* hips: over the loaded foot, dropped to the inside of a turn, squashed by g */
    const squash = 0.16 * clamp(load - 1, 0, 1.1) - 0.09 * clamp(1 - load, 0, 1) + 0.33 * clamp(num(r.duck, 0), 0, 1);
    const hipS = [0.09 - 0.19 * lw + 0.3 * w2, 0.77 - squash - 0.075 * dip - 0.27 * tuck - 0.07 * abs(lw) - 0.035 * abs(xw) + 0.25 * w1,
      0.03 + 0.17 * xw + 0.35 * sin(th) + 0.3 * w3 + 0.04 * tow];
    let P = key([0, 0.125, -0.42], [0.03, 0.47, -0.17 + 0.05 * xw], hipS, u, s);
    /* spine: shoulders carry on over the foot, but counter the lean */
    const spS = [-0.34 - 0.35 * squash - 0.5 * tuck + 0.34 * lw + 0.40 * lag + w1, 1, 0.02 + (0.3 - 0.1 * tow) * xw + 0.3 * sin(th) - 0.3 * tow + w2];
    let T = unit(key([0, 0.22, 1], [-0.12 - 0.1 * lw, 1, 0.42 - 0.25 * tow], unit(spS), u, s));

    /* which way the hips and chest point: 90 deg = down the board, 0 = square to the right rail */
    const yh1 = 1.57 - 0.77 * u, yawC = 1.57 - 0.62 * u;
    const yc = yawC + (0.42 + 0.42 * tow + 0.22 * lw - yawC) * s, yh = yh1 + (0.22 + 0.12 * lw - yh1) * s;
    const sideways = (a, up) => unit(perp([sin(a), 0, cos(a)], up), [0, 0, 1]);
    let Lh, Lc, hipL, hipR, shL, shR;
    const frame = () => {
      Lh = sideways(yh, unit(mix(T, [0, 1, 0], 0.5 * u)));
      Lh = unit(add(Lh, [0, 1, 0], -0.32 * xw * s));               // pelvis tips down towards the loaded foot
      Lc = unit(add(sideways(yc, T), T, -0.16 * xw * s), Lh);
      hipL = add(P, Lh, B.HIPW); hipR = add(P, Lh, -B.HIPW);
      const c = add(P, T, B.SHOULDER); shL = add(c, Lc, B.SHW); shR = add(c, Lc, -B.SHW);
    };
    const gL = add(grip, [1, 0, 0], 0.075), gR = add(grip, [1, 0, 0], -0.075);
    // keep the feet and the handle in reach by moving the body, never by stretching a bone
    for (let i = 0; i < 14; i++) {
      frame();
      if (tow > 0) {
        let sh = [0, 0, 0], reach = ARM + B.HAND - 0.01;
        for (const [a, g] of [[shL, gL], [shR, gR]]) { const v = sub(g, a), e = len(v) - reach; if (e > 0) sh = add(sh, unit(v), min(0.3, e) * 0.7 * tow); }
        const neck = add(add(P, T, B.SPINE), sh, 1);
        P = add(P, sh, 0.35); T = unit(sub(neck, P)); frame();
      }
      for (const [h, a] of [[hipL, ankF], [hipR, ankB]]) { const v = sub(a, h), e = len(v) - LEG; if (e > 0) P = add(P, unit(v), e * 1.02); }
      P[1] = max(P[1], 0.12);
    }
    frame();
    const front = unit(cross(Lc, T)), frontH = unit(cross(Lh, T));

    /* legs */
    const [knF, anF] = ik(hipL, ankF, B.THIGH, B.SHIN, key([0.8, 0.1, 0.5], [0.35, 0.8, 0.8], [-1, 0.15, 0.42], u, s), 0.07);
    const [knB, anB] = ik(hipR, ankB, B.THIGH, B.SHIN, key([-0.5, -0.3, 0.2], [-0.4, -0.5, 0.8], [-1, 0.1, -0.1 + 0.25 * xw], u, s), 0.07);

    /* arms: spread for balance, or both hands on the handle */
    const up = abs(lw), wide = 0.12 * min(1, shaky);
    const outF = unit([-0.3 - 0.3 * lw + 3 * w1, -0.22 - 0.3 * up + wide - 0.25 * xw + 3 * w2 - 1.5 * lag + 0.55 * dip, 0.95]);
    const outB = unit([-0.22 + 0.42 * lw + 3 * w3, -0.12 + 0.75 * up + wide + 0.3 * xw - 3 * w1 + 1.5 * lag + 0.55 * dip, -0.95]);
    const railL = [0.21, 0.07, P[2] + 0.62], railR = [-0.21, 0.07, P[2] + 0.62];
    const arm = (sh, out, rail, g, side) => {
      const free = mix(mix(rail, add(sh, out, 0.43 + 0.08 * min(1, shaky + abs(dip))), ease(0.3, 0.8, st)), [-0.24, 0.16, side * 0.22 + 0.05], tuck);   // tucked: hands down to the rail
      const wrist = mix(free, add(add(g, unit(sub(g, sh)), -B.HAND), [0, 1, 0], 0.020), tow);
      const poleFree = mix([side, 0.5, -0.4], [0.75, -0.7, 0.1 * side], ease(0.3, 0.8, st));
      const [el, wr] = ik(sh, wrist, B.UPPER, B.FORE, mix(poleFree, add([0, -0.8 * u, 0], Lc, side * 0.7), tow), 0.05);
      const dir = unit(mix(unit(sub(wr, el)), unit(sub(g, wr), sub(wr, el)), tow));
      if (wr[1] + dir[1] * B.HAND < 0.035) { dir[1] = max(0, dir[1]); }
      return [el, wr, add(wr, unit(dir), B.HAND)];
    };
    const [elL, wrL, haL] = arm(shL, outF, railL, gL, 1), [elR, wrR, haR] = arm(shR, outB, railR, gR, -1);

    /* head: eyes down the line, turning into the turn */
    const neck = add(P, T, B.SPINE - 0.03), hu0 = unit(add(mix(T, [0, 1, 0], 0.6), [0, 0, 1], 0.06 * xw));
    const look = unit(perp([-0.55 * lw - 0.75 * lead - 0.12 * s, -0.12, 1], hu0)), hc = add(add(P, T, B.SPINE), hu0, 0.165), ear = cross(hu0, look);
    const at = (f, y, x) => add(add(add(hc, look, f), hu0, y), ear, x || 0);
    const chest = add(P, T, 0.375), waist = add(P, T, 0.17);
    const limb = (a, b, r0, r1, c) => ({ a, b, r0, r1, c });

    const limbs = [
      // legs
      limb(hipL, knF, 0.088, 0.058, INK), limb(knF, anF, 0.057, 0.036, INK2),
      limb(hipR, knB, 0.088, 0.058, INK), limb(knB, anB, 0.057, 0.036, INK2),
      limb(add(add(anF, toeF, -0.03), [0, 1, 0], -0.047), add(add(anF, toeF, 0.17), [0, 1, 0], -0.055), 0.037, 0.029, SKIN),
      limb(add(add(anB, toeB, -0.03), [0, 1, 0], -0.047), add(add(anB, toeB, 0.17), [0, 1, 0], -0.055), 0.037, 0.029, SKIN),
      // hips and trunk
      limb(add(add(P, Lh, 0.055), frontH, -0.018), add(add(P, Lh, -0.055), frontH, -0.018), 0.103, 0.103, INK),
      limb(P, waist, 0.112, 0.1, INK),
      limb(add(waist, Lc, 0.02), add(chest, Lc, 0.082), 0.092, 0.098, INK),
      limb(add(waist, Lc, -0.02), add(chest, Lc, -0.082), 0.092, 0.098, INK),
      limb(add(waist, T, 0.03), add(chest, T, 0.015), 0.104, 0.117, panel),    // panel, front and back
      limb(add(shL, Lc, -0.03), add(shR, Lc, 0.03), 0.07, 0.07, INK2),
      limb(add(P, T, 0.45), add(neck, hu0, 0.1), 0.06, 0.05, SKIN2),
      // arms
      limb(shL, elL, 0.062, 0.044, INK), limb(elL, wrL, 0.044, 0.03, INK2), limb(wrL, haL, 0.027, 0.031, SKIN),
      limb(shR, elR, 0.062, 0.044, INK), limb(elR, wrR, 0.044, 0.03, INK2), limb(wrR, haR, 0.027, 0.031, SKIN),
      // head: jaw to brow, then short hair over the top and back
      limb(at(0.03, -0.055), at(0.012, 0.03), 0.062, 0.09, SKIN),
      limb(at(0.004, 0.058), at(-0.036, 0), 0.094, 0.088, HAIR),
    ];
    const balls = [
      { p: at(0.105, -0.012), r: 0.018, c: SKIN2 },                 // nose
      { p: at(0, -0.01, 0.092), r: 0.021, c: SKIN2 }, { p: at(0, -0.01, -0.092), r: 0.021, c: SKIN2 },
      { p: at(0.05, 0.088, 0.025), r: 0.05, c: HAIR },              // fringe
      { p: knF, r: 0.06, c: INK2 }, { p: knB, r: 0.06, c: INK2 },
    ];
    limbs[limbs.length - 1].head = limbs[limbs.length - 2].head = limbs[12].head = true; for (let i = 0; i < 4; i++) balls[i].head = true;
    // hands: a palm with four fingers and a thumb, loosely open, or closed round the handle
    for (const [w, h, el, q] of [[wrL, haL, elL, 1], [wrR, haR, elR, -1]]) {
      const d = unit(sub(h, w)), side = unit(perp(Lc, d), [0, 0, 1]), nrm = unit(cross(d, side)), dn = nrm[1] > 0 ? unit(add([0, 0, 0], nrm, -1)) : nrm, cl = 0.25 + 0.75 * max(tow, tuck);
      for (let i = 0; i < 4; i++) { const b = add(add(h, side, (i - 1.5) * 0.0195), d, 0.012), m = add(add(b, d, 0.036 - 0.012 * cl), dn, 0.012 + 0.018 * cl); limbs.push(limb(b, m, 0.0112, 0.0102, SKIN), limb(m, add(add(m, d, 0.026 - 0.040 * cl), dn, 0.014 + 0.018 * cl), 0.0102, 0.0088, SKIN)); limbs[limbs.length - 1].f = limbs[limbs.length - 2].f = true; }
      const b = add(add(w, d, 0.022), side, -0.028 * q), m = add(add(b, side, -0.022 * q), d, 0.028); limbs.push(limb(b, m, 0.0135, 0.0115, SKIN), limb(m, add(add(m, d, 0.026), dn, 0.010), 0.0115, 0.0098, SKIN)); limbs[limbs.length - 1].f = limbs[limbs.length - 2].f = true;
    }
    { const K = [0.045, 0.06, 0.07], n = limbs.length;                  // wraparound sunglasses, a brow line and a mouth
      limbs.push(limb(at(0.080, 0.014, 0.044), at(0.082, 0.014, 0.022), 0.026, 0.027, K), limb(at(0.080, 0.014, -0.044), at(0.082, 0.014, -0.022), 0.026, 0.027, K), limb(at(0.090, 0.022, 0.030), at(0.090, 0.022, -0.030), 0.012, 0.012, K),
        limb(at(0.056, 0.020, 0.078), at(-0.012, 0.014, 0.093), 0.008, 0.008, K), limb(at(0.056, 0.020, -0.078), at(-0.012, 0.014, -0.093), 0.008, 0.008, K), limb(at(0.086, -0.060, 0.016), at(0.086, -0.058, -0.016), 0.0065, 0.0065, [0.60, 0.31, 0.26]));
      for (let i = n; i < limbs.length; i++) limbs[i].head = true; }
    const toe = (a, d) => add(add(a, d, 0.185), [0, 1, 0], -0.052), j = { P, nk: add(P, T, B.SPINE), Lh, Lc, hc, hu: hu0, look, hipL, knL: knF, anL: anF, toeL: toe(anF, toeF), hipR, knR: knB, anR: anB, toeR: toe(anB, toeB), shL, elL, wrL, haL, shR, elR, wrR, haR, barL: [-1, 0, 0], barR: [1, 0, 0] };
    return { limbs, balls, j, grip: max(tow, 0.8 * tuck, 0.12), fingers: [], eye: { p: at(0.07, 0.03), f: look, u: hu0 } };
  }

  // Goofy: right foot forward, facing the other way. The same pose seen in a mirror.
  function stance(r, o) {
    if (!o || !o.goofy) return pose(r, o);
    const H = Array.isArray(o.handle) ? [-o.handle[0], o.handle[1], o.handle[2]] : undefined;
    const q = pose(Object.assign({}, r, { ph: -num(r && r.ph, 0), lw: -num(r && r.lw, 0) }), Object.assign({}, o, { handle: H })), done = new Set();
    const flip = v => { if (!done.has(v)) { done.add(v); v[0] = -v[0]; } };
    const j = root.Foil ? root.Foil.people.mirror(q.j) : require('./people.js').mirror(q.j); q.j = j;
    for (const l of q.limbs) { flip(l.a); flip(l.b); } for (const b of q.balls) flip(b.p); for (const k of ['p', 'f', 'u']) flip(q.eye[k]);
    return q;
  }
  // Face down on the rescue sled, holding the front handles. Origin: middle of the mat's top, +z towards the ski.
  function prone(o) {
    const t = o.t || 0, v = Math.min(1, (o.V || 0) / 9), suit = o.suit || CORAL, hw = o.half || 0.5, b = 0.012 * v * sin(t * 13), limb = (a, c, r0, r1, k) => ({ a, b: c, r0, r1, c: k });
    const jo = { Lh: [1, 0, 0], Lc: [1, 0, 0], look: unit([0.10 * sin(t * 0.6), 0.10, 1]), hu: unit([0, 0.86, 0.40]) };
    const hip = [0, 0.13 + b, -0.30], ch = [0, 0.17 + b, 0.16], nk = [0, 0.24 + b, 0.40], hd = [0, 0.33 + b, 0.55], limbs = [], balls = [], kick = 0.03 * sin(t * 2.1) * (1 - v);
    limbs.push(limb([0.055, hip[1], hip[2]], [-0.055, hip[1], hip[2]], 0.103, 0.103, INK), limb(hip, [0, 0.15 + b, -0.05], 0.112, 0.1, INK));
    for (const s of [1, -1]) {
      const el = [s * 0.34, 0.12, 0.50], ha = [s * hw * 0.72, 0.09, 0.76], sh = [s * 0.18, ch[1] + 0.05, 0.27], kn = [s * 0.14, 0.09, -0.73], an = [s * 0.17, 0.10 + s * kick, -1.14];
      limbs.push(limb([s * 0.02, 0.15 + b, -0.08], [s * 0.08, ch[1], ch[2] + 0.05], 0.092, 0.1, INK), limb([s * 0.05, 0.17 + b, -0.06], [s * 0.06, ch[1] + 0.03, ch[2]], 0.082, 0.09, suit),
        limb(sh, el, 0.062, 0.046, INK), limb(el, ha, 0.045, 0.031, INK2), limb([s * 0.095, hip[1], hip[2]], kn, 0.088, 0.058, INK), limb(kn, an, 0.057, 0.036, INK2), limb(an, [an[0] + s * 0.03, an[1] - 0.03, an[2] - 0.18], 0.036, 0.028, SKIN));
      { const k = s > 0 ? 'L' : 'R'; jo['sh' + k] = sh; jo['el' + k] = el; jo['wr' + k] = ha; jo['ha' + k] = [ha[0], ha[1] - 0.02, ha[2] + 0.09]; jo['hip' + k] = [s * 0.095, hip[1], hip[2]]; jo['kn' + k] = kn; jo['an' + k] = an; jo['toe' + k] = [an[0] + s * 0.03, an[1] - 0.05, an[2] - 0.19]; }
      balls.push({ p: ha, r: 0.042, c: SKIN }, { p: kn, r: 0.06, c: INK2 });
    }
    limbs.push(limb([0.15, ch[1] + 0.05, 0.27], [-0.15, ch[1] + 0.05, 0.27], 0.07, 0.07, INK2), limb([0, ch[1] + 0.05, 0.32], nk, 0.06, 0.055, SKIN2));
    limbs.push(limb([0, hd[1] - 0.05, hd[2] + 0.03], [0, hd[1] + 0.01, hd[2] + 0.02], 0.062, 0.09, SKIN), limb([0, hd[1] + 0.06, hd[2] - 0.02], [0, hd[1] + 0.02, hd[2] - 0.07], 0.094, 0.09, HAIR), limb([0.05, hd[1] + 0.02, hd[2] + 0.10], [-0.05, hd[1] + 0.02, hd[2] + 0.10], 0.024, 0.024, [0.045, 0.06, 0.07]));
    jo.P = [0, hip[1], hip[2]]; jo.nk = [0, 0.21 + b, 0.19]; jo.hc = [0, 0.33 + b, 0.33]; jo.barL = [-1, 0, 0]; jo.barR = [1, 0, 0]; return { limbs, balls, j: jo, grip: 1, fingers: [] };
  }
  // Muscles are springs: arms and shoulders swing after the board rolls, knees soak up a bump and rebound, and the eyes go into the turn first.
  // s keeps the springs between frames. Gives the pose its lag, dip and lead.
  function loosen(s, r, dt) {
    const ph = num(r.ph, 0), load = clamp(num(r.load, 1), 0, 2.6), lw = clamp(num(r.lw, 0), -1, 1); if (s.ph === undefined || dt > 0.25) Object.assign(s, { ph, phv: 0, k: load, kv: 0, lw, lead: 0 });
    for (let n = Math.ceil(dt / 0.008), h = n ? dt / n : 0; n > 0; n--) { s.phv += ((ph - s.ph) * 190 - s.phv * 13) * h; s.ph += s.phv * h; s.kv += ((load - s.k) * 260 - s.kv * 14) * h; s.k += s.kv * h; }
    if (dt > 0) { const v = clamp((lw - s.lw) / dt, -4, 4); s.lead += (clamp(v * 0.22, -0.6, 0.6) - s.lead) * (1 - Math.exp(-dt * 9)); s.lw = lw; }
    return { lag: clamp(ph - s.ph, -0.35, 0.35), dip: clamp(s.k - 1 + 0.05 * s.kv, -0.9, 0.9), lead: s.lead };
  }
  const API = { pose: stance, prone, loosen, BONES: B };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).rider = API;
})(typeof window !== 'undefined' ? window : globalThis);
