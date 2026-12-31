// The foiler's body: how he stands, moves and holds on, posed in the board's local frame.
// Origin = deck centre, y = 0 is the deck top, +z nose, +y up, +x = LEFT rail.
// Regular stance: left foot forward, chest facing the right rail (-x). Goofy is the same skeleton in a mirror.
// feel() is his weight: hips, shoulders, head and hands are masses on springs, pushed about by what the board does (turns, bumps, g, landings).
// pose() turns that into joints: feet and hands stay where they hold on, knees and elbows follow. ride() does both for the game.
(function (root) {
  const { min, max, abs, sin, cos, sqrt, exp, PI, atan2, ceil } = Math, G = 9.81;
  // bone lengths, metres (adds up to 1.78 m stood straight)
  const B = { THIGH: 0.43, SHIN: 0.42, UPPER: 0.29, FORE: 0.26, HAND: 0.07, SPINE: 0.5, SHOULDER: 0.44, HIPW: 0.095, SHW: 0.18, ANKLE: 0.085 };
  const LEG = (B.THIGH + B.SHIN) * 0.985, ARM = (B.UPPER + B.FORE) * 0.985;

  // Little vectors come out of a ring that is used over and over, so posing him leaves nothing to clean up. Whatever has to outlive the pose is copied out of it (keep).
  const RING = Array.from({ length: 4096 }, () => [0, 0, 0]); let ri = 0;
  const V = (x, y, z) => { const v = RING[ri = (ri + 1) & 4095]; v[0] = x; v[1] = y; v[2] = z; return v; };
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
  const ease = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const add = (a, b, k) => V(a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k);
  const sub = (a, b) => V(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const mix = (a, b, k) => V(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => V(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
  const len = a => sqrt(dot(a, a));
  const unit = (a, d) => { const l = len(a); return l > 1e-6 ? V(a[0] / l, a[1] / l, a[2] / l) : d || V(0, 1, 0); };
  const perp = (a, n) => add(a, n, -dot(a, n));                    // the part of a at right angles to unit n
  const key = (a, b, c, u, v) => mix(mix(a, b, u), c, v);          // lying -> kneeling -> standing
  const UP = [0, 1, 0], NOSE = [0, 0, 1], TOES = [-1, 0, 0];

  // Two-bone joint. Both bones always keep their exact length, and the joint never quite locks. Puts the middle in out[0], the end in out[1].
  function ik(from, to, l1, l2, pole, floor, out) {
    const v = sub(to, from), n = unit(v, [0, -1, 0]);
    const d = clamp(len(v), abs(l1 - l2) + 0.06, (l1 + l2) * 0.992);
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = sqrt(max(0, l1 * l1 - a * a));
    const base = add(from, n, a);
    let p = perp(pole, n); if (len(p) < 1e-3) p = perp(V(-1, 0.01, 0.02), n);
    p = unit(p);
    let m = add(base, p, h);
    for (let i = 0; i < 8 && m[1] < floor; i++) { p = unit(perp(add(p, UP, 0.35), n), p); m = add(base, p, h); }
    out[0] = m; out[1] = add(from, n, d);
  }

  /* ---------- his weight ---------- */
  // A mass on a spring: w how quick (rad/s), z how damped (1 = no overshoot), f a push. s[n] is where it is, s[n + 'v'] how fast it goes
  const VEL = { q: 'qv', hx: 'hxv', hz: 'hzv', tx: 'txv', tz: 'tzv', yc: 'ycv', yh: 'yhv', hy: 'hyv', hp: 'hpv', lx: 'lxv', ly: 'lyv', lz: 'lzv', rx: 'rxv', ry: 'ryv', rz: 'rzv' }, SPRUNG = Object.keys(VEL);
  function go(s, n, to, w, z, h, f) { const v = VEL[n]; s[v] += (w * w * (to - s[n]) - 2 * z * w * s[v] + (f || 0)) * h; s[n] += s[v] * h; }
  const WANT = {};                                                  // where each of them wants to be, filled in afresh every time
  // S keeps the springs between frames. e: { goofy, towing, pull (0 to 1), pump (seconds into one, or below 0), fear, go (the way he flies, rad) }. No dt: straight to where they settle.
  //  q how far his hips have dropped; hx hz hips and tx tz shoulders, off to the side and along the board; yc yh the way chest and hips are turned;
  //  hy hp the way he looks; l r his hands, measured from the shoulders
  function feel(S, r, dt, e) {
    e = e || {}; const m = e.goofy ? -1 : 1, W = WANT, st = clamp(num(r.stand, 1), 0, 1), A = r.air, spun = !!(A && A.spun), tow = clamp(num(e.towing, 0), 0, 1);
    const V0 = num(r.V, 0), psi = num(r.psi, 0), ph = A ? 0 : clamp(num(r.ph, 0), -1.2, 1.2) * m, th = A && spun ? 0 : clamp(num(r.th, 0), -0.7, 0.8), lw = A ? 0 : clamp(num(r.lw, 0), -1, 1) * m, xw = clamp(num(r.xw, 0), -1, 1);
    const fresh = S.q === undefined || !(dt >= 0) || dt > 0.25, load = A ? 1 : clamp(num(r.load, 1), 0, 3);
    if (fresh) { for (const n of SPRUNG) S[VEL[n]] = 0; Object.assign(S, { V: V0, psi, ph, af: 0, al: 0, pv: 0, inst: 0, tow, hit: 0, air: !!A, airT: 0, t: num(S.t, 0), tug: 0 }); }
    if (dt > 0 && !fresh) {                                          // what he feels through his feet: pushed along, round and over
      const k = 1 - exp(-dt / 0.07), w = atan2(sin(psi - S.psi), cos(psi - S.psi)) / dt;
      S.af += (clamp((V0 - S.V) / dt, -8, 8) - S.af) * k; S.al += ((A || r.land ? 0 : clamp(w * V0 * m, -14, 14)) - S.al) * k; S.pv += (clamp((ph - S.ph) / dt, -6, 6) - S.pv) * k;
      S.t += dt; S.tug += (clamp((num(e.pull, 0) - S.pull) / dt, -4, 4) - S.tug) * k;
    }
    S.V = V0; S.psi = psi; S.ph = ph; S.pull = num(e.pull, 0); S.tow = fresh ? tow : S.tow + (tow - S.tow) * (1 - exp(-dt / (tow > S.tow ? 0.18 : 0.07)));
    // a landing: how hard, once, as the wing goes back in
    if (A) { S.airT = S.air ? S.airT + (dt || 0) : 0; S.air = true; } else if (S.air) { S.air = false; if (r.land) { const hit = clamp(num(r.land.impact, clamp(-num(r.clrv, 0) / 7, 0, 1)), 0, 1); S.hit = hit; S.qv += 0.5 + 3.0 * hit; S.lyv -= 1.2 * hit; S.ryv -= 1.2 * hit; } }
    if (dt > 0) S.hit *= exp(-dt / 0.35);
    // shaky: wobbling, thrown about by foam, or skidding. Comes on fast, dies away slowly
    { const w = clamp(0.16 * abs(num(r.phv, 0)) + 0.22 * abs(num(r.thv, 0)) + 0.20 * num(r.wob, 0) + 0.7 * num(r.foam, 0) + 0.5 * num(r.skid, 0) + 0.25 * num(r.tube, 0) - 0.08, 0, 1) * (A ? 0.4 : 1); S.inst = fresh ? w : S.inst + (w - S.inst) * (1 - exp(-dt / (w > S.inst ? 0.10 : 0.55))); }
    const t = S.t, bad = S.inst, n1 = 0.55 * sin(t * 6.7) + 0.45 * sin(t * 10.9 + 1), n2 = 0.6 * sin(t * 5.3 + 2) + 0.4 * sin(t * 12.1), n3 = 0.6 * sin(t * 7.9 + 4) + 0.4 * sin(t * 4.1 + 1), live = 0.018 * sin(t * 1.3) + 0.012 * sin(t * 2.9 + 1);      // never quite still
    // balance: he hangs over his feet along the pull he feels, which is not the way the mast points when a turn starts, ends or skids
    const side = clamp(Math.atan(S.al / G) + ph, -0.5, 0.5) * (A ? 0 : 1), fore = clamp(sin(th) + S.af / G * (1 - 0.7 * S.tow), -0.6, 0.6);
    const duck = clamp(num(r.duck, 0), 0, 1), tuck = A ? clamp(num(A.tuck, num(A.u, 0)), 0, 1) : 0, fear = clamp(num(e.fear, 0), 0, 1) * (1 - duck), fast = ease(8, 15, V0) * (1 - S.tow), turn = abs(lw), p = num(e.pump, -1), heave = clamp(num(e.pull, 0.5), 0, 1);
    // in the air: springs up, pulls the board up under him, then reaches for the water with his legs
    let up = 0, near = 0, wind = 0; if (A) { near = ease(0.42, 0.12, num(A.tl, 1)); up = ease(0.08, 0.32, S.airT) * (1 - near); wind = spun ? clamp(num(A.w, 0) / 5, -1, 1) : 0; }
    const pu = p >= 0 ? min(1, p / 0.6) : 0, press = p >= 0 ? sin(2 * PI * pu) * (pu < 0.5 ? 1 : 0.55) : 0, swing = p >= 0 ? sin(2 * PI * min(1, pu * 1.05) - 0.7) * sin(PI * pu) + 0.35 * sin(PI * pu) : 0;
    W.q = 0.075 + 0.07 * fast + 0.055 * turn + 0.30 * duck + 0.09 * fear + 0.05 * bad + 0.27 * press + 0.10 * S.hit + 0.09 * S.tow + live * 0.4;
    if (A) W.q = lerp(-0.03, 0.17 + (spun ? 0.10 : 0.02) + 0.15 * tuck, up) + 0.05 * near;
    // weight goes over before the board does: lw is what he asks of it, ph is what it has done so far
    W.hx = 0.055 + 0.8 * live + 0.30 * W.q - 0.12 * lw + 0.42 * side + 0.02 * bad * n1; W.hz = 0.055 + 0.13 * xw + 0.40 * fore + 0.03 * bad * n2 + 0.05 * press - 0.15 * S.tow * (0.4 + 0.6 * heave) + 0.03 * fast - 0.05 * duck;
    W.tx = -0.17 - 0.95 * max(0, W.q - 0.05) - 0.10 * lw + 0.45 * side - 0.25 * tuck - 0.06 * fear - 0.22 * duck + 0.07 * bad * n3 + 0.4 * live; W.tz = 0.10 + 0.24 * xw + 0.55 * fore + 0.10 * fast + 0.50 * duck - 0.30 * S.tow * (0.4 + 0.6 * heave) + 0.08 * press + 0.06 * bad * n1 - 0.05 * near;
    // turning starts at the eyes, then shoulders, then hips. Turning right (toes) closes the chest, left opens it down the line
    const lead = clamp(0.75 * lw + 0.10 * S.pv - 0.030 * S.al, -1.1, 1.1);
    W.hy = -0.62 * lead * (1 - 0.5 * S.tow) - 0.10 * fear; W.hp = -0.10 - 0.10 * fast + 0.06 * duck - 0.10 * turn - 0.12 * S.hit + 0.10 * fear;
    W.yc = 0.72 - 0.42 * lead + 0.50 * S.tow + 0.14 * duck + 0.10 * fast + 0.08 * press; W.yh = 0.46 - 0.20 * lw + 0.24 * S.tow + 0.06 * duck + 0.08 * fast;
    if (spun) { W.yc = 0.72 - 0.45 * wind * m * num(A.k && A.k[1] < 0 ? 1 : -1, 1) * (1 - near); }
    // arms, seen from the chest: l the leading hand, r the trailing one. x across towards the nose side, y up, z out in front of the chest
    const low = 0.10 * W.q, toe = max(0, lw), heel = max(0, -lw);
    let lx = 0.20 + 0.04 * toe + 0.13 * heel, ly = -0.29 + low - 0.07 * toe + 0.07 * heel, lz = 0.22 + 0.10 * toe - 0.02 * heel, rx = -0.23 - 0.03 * toe + 0.10 * heel, ry = -0.33 + low + 0.15 * toe + 0.02 * heel, rz = 0.10 - 0.06 * toe + 0.16 * heel;
    lx += 0.06 * fast + 0.06 * duck - 0.03 * fear; lz += 0.03 * duck; ly += 0.05 * duck + 0.06 * fear; rx -= 0.13 * duck; ry += 0.05 * fear + 0.03 * duck; rz += 0.06 * fear;
    lz += 0.18 * swing; ly += 0.30 * swing; rz += 0.22 * swing; ry += 0.26 * swing; rx += 0.05 * swing;                       // pumping: back as he sinks, up and through as he springs
    lx += bad * (0.10 + 0.07 * n1); ly += bad * (0.17 + 0.10 * n2); rx -= bad * (0.12 + 0.07 * n3); ry += bad * (0.20 - 0.10 * n2); ly += live; ry -= live * 0.8;
    if (A) {
      const f = up * (spun ? 1 : 0); lx = lerp(0.24 + 0.08 * near, 0.06, f); ly = lerp(-0.20 - 0.08 * near, -0.26, f); lz = lerp(0.22, 0.27, f); rx = lerp(-0.30 - 0.06 * near, -0.07, f); ry = lerp(-0.19 - 0.06 * near, -0.27, f); rz = lerp(0.08, 0.27, f);
      if (tuck > 0) { lx = lerp(lx, 0.34, tuck); ly = lerp(ly, 0.02, tuck); lz = lerp(lz, 0.10, tuck); }      // one hand on the rail, the other out for balance
    }
    S.grab = fresh ? 0 : S.grab + (ease(0.3, 0.75, tuck) * (1 - near) - S.grab) * (1 - exp(-dt / 0.09));
    { const c = cos(W.yc), s = sin(W.yc); W.lx = lx * s - lz * c; W.lz = lx * c + lz * s; W.ly = ly; W.rx = rx * s - rz * c; W.rz = rx * c + rz * s; W.ry = ry; }      // into the board's axes
    if (fresh) for (const n of SPRUNG) S[n] = W[n];
    else for (let n = ceil(dt / 0.006), h = n ? dt / n : 0; n > 0; n--) {
      const qv = S.qv; go(S, 'q', W.q, 9.5, 0.72, h, A ? 0 : 1.15 * G * (load - 1) * st);       // legs: the g he feels squashes him, a drop lets him stand up, so the head stays level
      const drop = (S.qv - qv) / h * 0.5, roll = S.pv * 9;
      go(S, 'hx', W.hx, 10, 0.85, h, 0); go(S, 'hz', W.hz, 8.5, 0.85, h, 0); go(S, 'tx', W.tx, 8, 0.72, h, S.pv * 2.2); go(S, 'tz', W.tz, 7.5, 0.75, h, S.tug * S.tow * 5);
      go(S, 'hy', W.hy, 11, 0.9, h, 0); go(S, 'hp', W.hp, 8, 0.9, h, 0); go(S, 'yc', W.yc, 7.5, 0.8, h, 0); go(S, 'yh', W.yh, 6, 0.85, h, 0);
      go(S, 'lx', W.lx, 7.5, 0.62, h, roll * 0.35); go(S, 'ly', W.ly, 8, 0.6, h, drop); go(S, 'lz', W.lz, 7.5, 0.62, h, -S.af * 0.5); go(S, 'rx', W.rx, 7, 0.62, h, roll * 0.35); go(S, 'ry', W.ry, 7.5, 0.6, h, drop); go(S, 'rz', W.rz, 7, 0.62, h, -S.af * 0.5);
    }
    if (S.q > 0.46) { S.q = 0.46; S.qv = min(S.qv, 0); } if (S.q < -0.06) { S.q = -0.06; S.qv = max(S.qv, 0); }                // as low as his knees go, and never locked straight
    return S;
  }

  /* ---------- the pose ---------- */
  const still = {}, KN = [null, null], EL = [null, null];
  function keep(j, o) { for (const k in j) { const v = j[k], q = o[k] || (o[k] = [0, 0, 0]); q[0] = v[0]; q[1] = v[1]; q[2] = v[2]; } return o; }
  // r: the rider from physics.js. o: { loose: what feel() gave, handle: where the rope is, towing, goofy, t, out: a skeleton to fill in again }
  function pose(r, o) {
    r = r || {}; o = o || {}; const goofy = !!o.goofy, m = goofy ? -1 : 1, tow = clamp(num(o.towing, 0), 0, 1);
    let S = o.loose; if (!S || S.q === undefined) { S = still; S.q = undefined; S.t = num(o.t, 0); feel(S, r, undefined, { goofy, towing: tow }); }
    const st = clamp(num(r.stand, 1), 0, 1), A = r.air, spun = !!(A && A.spun), u = ease(0, 0.5, st), s = ease(0.5, 1, st), plant = ease(0.45, 0.8, st), swing = ease(0.05, 0.5, st);
    const th = spun ? 0 : clamp(num(r.th, 0), -0.7, 0.8), ph = A ? 0 : clamp(num(r.ph, 0), -1.2, 1.2) * m, lift = V(sin(ph) * cos(th), cos(ph) * cos(th), sin(th));      // straight up, seen from the board
    const H = Array.isArray(o.handle) ? o.handle : 0, grip = H ? V(num(H[0], 0) * m, num(H[1], 1), num(H[2], 0.45)) : V(0, 0.35 + 0.7 * st, 0.45);

    /* feet. Planted for good once stand passes 0.8 */
    const toeF = unit(V(-0.93 * swing, 0, 0.36 * swing - (1 - swing)), TOES);
    const toeB = unit(V(-0.15 - 0.85 * plant, 0, -(1 - plant) + 0.04 * plant), TOES);
    const footF = V(0.1 * (1 - swing), 0.1 * sin(PI * swing), -1.26 + 1.54 * swing);
    const footB = V(-0.1 * (1 - plant), 0.05 * sin(PI * plant), -1.26 + 0.64 * u * (1 - plant) + 1.04 * plant);
    const ankF = add(add(footF, toeF, -0.05), UP, B.ANKLE), ankB = add(add(footB, toeB, -0.05), UP, B.ANKLE);

    /* hips over the front foot, back over the heels as they drop; the trunk folds the other way */
    let P = key(V(0, 0.125, -0.42), V(0.03, 0.47, -0.17), V(S.hx, 0.835 - S.q, S.hz), u, s);
    let T = unit(key(V(0, 0.22, 1), V(-0.12, 1, 0.42 - 0.25 * tow), V(S.tx, 1, S.tz), u, s));

    /* which way the hips and chest point: 90 deg = down the board, 0 = square to the right rail */
    const yc = lerp(1.57 - 0.62 * u, S.yc, s), yh = lerp(1.57 - 0.77 * u, S.yh, s), dipH = -0.16 * s;
    let Lh, Lc, hipL, hipR, shL, shR;
    const sideways = (a, up) => unit(perp(V(sin(a), 0, cos(a)), up), NOSE);
    const frame = () => {
      Lh = sideways(yh, unit(mix(T, UP, 0.5 * u))); Lh = unit(add(Lh, UP, dipH));      // pelvis tips down towards the front foot
      Lc = unit(add(sideways(yc, T), T, -0.06 * s), Lh);
      hipL = add(P, Lh, B.HIPW); hipR = add(P, Lh, -B.HIPW);
      const c = add(P, T, B.SHOULDER); shL = add(c, Lc, B.SHW); shR = add(c, Lc, -B.SHW);
    };
    const gL = add(grip, V(1, 0, 0), 0.075), gR = add(grip, V(1, 0, 0), -0.075), rail = V(-0.225, 0.03, 0.05), grab = num(S.grab, 0) * (1 - tow);
    // keep the feet, the handle and the rail in reach by moving the body, never by stretching a bone
    const pullTo = (a, g, k) => { const v = sub(g, a), e = len(v) - (ARM + B.HAND - 0.015); if (e <= 0) return; const d = add(V(0, 0, 0), unit(v), min(0.3, e) * k), neck = add(add(P, T, B.SPINE), d, 1); P = add(P, d, 0.35); T = unit(sub(neck, P)); frame(); };
    for (let i = 0; i < 12; i++) {
      frame();
      if (tow > 0) { pullTo(shL, gL, 0.7 * tow); pullTo(shR, gR, 0.7 * tow); }
      if (grab > 0) pullTo(shR, rail, 0.8 * grab);
      let far = 0; for (let q = 0; q < 2; q++) { const v = sub(q ? ankB : ankF, q ? hipR : hipL), e = len(v) - LEG; if (e > 0) { P = add(P, unit(v), e * 1.02); far = 1; } }
      if (P[1] < 0.12) P[1] = 0.12; if (!far && !(tow > 0) && !(grab > 0)) break;
    }
    frame();
    const front = unit(cross(Lc, T));

    /* legs: shins over the toes, the back knee tucked in behind the front one */
    ik(hipL, ankF, B.THIGH, B.SHIN, key(V(0.8, 0.1, 0.5), V(0.35, 0.8, 0.8), V(-1, 0.15, 0.40), u, s), 0.07, KN); const knF = KN[0], anF = KN[1];
    ik(hipR, ankB, B.THIGH, B.SHIN, key(V(-0.5, -0.3, 0.2), V(-0.4, -0.5, 0.8), V(-1, 0.1, 0.62), u, s), 0.07, KN); let knB = KN[0]; const anB = KN[1];
    { const v = sub(knB, knF), d = len(v); if (s > 0.5 && d < 0.15) { ik(hipR, ankB, B.THIGH, B.SHIN, V(-1, 0.1, 0.62 - 7 * (0.15 - d)), 0.07, KN); knB = KN[0]; } }      // knees never go through each other

    /* arms: loose and low, or both hands on the handle, or one on the rail */
    const lie = ease(0.3, 0.8, st), arm = (sh, ox, oy, oz, g, sd) => {
      const free = mix(V(sd * 0.21, 0.07, P[2] + 0.62), V(sh[0] + ox, sh[1] + oy, sh[2] + oz), lie);
      let to = mix(free, add(add(g, unit(sub(g, sh)), -B.HAND), UP, 0.02), tow); if (sd < 0 && grab > 0) to = mix(to, add(rail, unit(sub(rail, sh)), -B.HAND), grab);
      // elbows hang down and a little behind him, and out to the side when his hands are high
      const hang = V(-0.55 * front[0] + sd * 0.45 * Lc[0], -1, -0.55 * front[2] + sd * 0.45 * Lc[2]), hold = V(Lc[0] * sd * 0.7, Lc[1] * sd * 0.7 - 0.8 * u, Lc[2] * sd * 0.7);
      ik(sh, to, B.UPPER, B.FORE, mix(mix(V(sd, 0.5, -0.4), hang, lie), hold, tow), 0.05, EL); const el = EL[0], wr = EL[1], fo = unit(sub(wr, el));
      const loose = unit(V(fo[0], fo[1] - 0.22 * (1 - S.inst), fo[2])), hb = sd < 0 ? grab : 0, dir = unit(mix(loose, unit(sub(hb > tow ? rail : g, wr), fo), max(tow, hb)));      // a loose wrist drops a little
      if (wr[1] + dir[1] * B.HAND < 0.02) dir[1] = max(0, dir[1]);
      return [el, wr, add(wr, unit(dir), B.HAND)];
    };
    const [elL, wrL, haL] = arm(shL, S.lx, S.ly, S.lz, gL, 1), [elR, wrR, haR] = arm(shR, S.rx, S.ry, S.rz, gR, -1);
    if (tow > 0.5 && S !== still) { S.lx = wrL[0] - shL[0]; S.ly = wrL[1] - shL[1]; S.lz = wrL[2] - shL[2]; S.rx = wrR[0] - shR[0]; S.ry = wrR[1] - shR[1]; S.rz = wrR[2] - shR[2]; S.lxv = S.lyv = S.lzv = S.rxv = S.ryv = S.rzv = 0; }      // when he lets go, his hands start from the handle

    /* head: held level while the body leans, eyes down the line, or on the place where he will land */
    const hu = unit(mix(unit(mix(T, UP, 0.5)), lift, 0.55 * s)); let look = V(sin(S.hy * s), S.hp, cos(S.hy * s));
    if (A && num(A.tl, 1) < 0.9 && s > 0.5) { const go = num(A.go, r.psi), psi = num(r.psi, 0), a = -clamp(num(r.th, 0), -1.6, 1.6), b = -num(r.ph, 0), dx = sin(go - psi) * 0.8, dz = cos(go - psi) * 0.8, dy = -0.6;      // the landing spot, turned into the board's axes
      const z1 = dz * cos(a) - dy * sin(a), y1 = dy * cos(a) + dz * sin(a), x2 = dx * cos(b) - y1 * sin(b), y2 = y1 * cos(b) + dx * sin(b); look = mix(look, V(x2 * m, y2, z1), ease(0.9, 0.45, A.tl) * 0.9); }
    { // no further round than a neck goes
      const f = dot(look, front), l = dot(look, Lc), up = dot(look, T), a = clamp(atan2(l, f), -1.35, 1.35), e = clamp(atan2(up, sqrt(f * f + l * l)), -0.75, 0.6), c = cos(e); look = unit(add(add(add(V(0, 0, 0), front, c * cos(a)), Lc, c * sin(a)), T, sin(e))); }
    look = unit(perp(look, hu), NOSE); const nk = add(P, T, B.SPINE), hc = add(add(nk, hu, 0.165), look, 0.012);
    const j = { P, nk, Lh, Lc, hc, hu, look, hipL, knL: knF, anL: anF, toeL: add(add(anF, toeF, 0.185), UP, -0.052), hipR, knR: knB, anR: anB, toeR: add(add(anB, toeB, 0.185), UP, -0.052), shL, elL, wrL, haL, shR, elR, wrR, haR, barL: TOES, barR: V(1, 0, 0) };
    const out = keep(goofy ? flip(j) : j, o.out || {}), ey = add(add(hc, look, 0.07), hu, 0.03), hold = max(tow, 0.9 * grab);
    return { limbs: NONE, balls: NONE, j: out, grip: max(hold, 0.16 + 0.12 * S.inst), fingers: NONE, eye: { p: [ey[0] * m, ey[1], ey[2]], f: out.look, u: out.hu } };
  }
  const NONE = [];
  // his left becomes his right (as people.mirror does)
  const PAIR = ['hip', 'kn', 'an', 'toe', 'sh', 'el', 'wr', 'ha', 'bar'].map(k => [k + 'L', k + 'R']), X = v => V(-v[0], v[1], v[2]);
  function flip(j) { for (const [a, b] of PAIR) { const v = X(j[a]); j[a] = X(j[b]); j[b] = v; } for (const k of ['P', 'nk', 'hc', 'hu', 'look']) j[k] = X(j[k]); for (const k of ['Lh', 'Lc']) j[k] = V(j[k][0], -j[k][1], -j[k][2]); return j; }

  // Everything for the foiler in the game: S is his body from one frame to the next, hand the rope handle in the board's frame
  const now = { goofy: false, towing: 0, pull: 0, pump: -1, fear: 0 }, how = { loose: null, handle: null, towing: 0, goofy: false, out: null };
  function ride(S, g, o) {
    const r = g.rider, dt = S.at === undefined ? NaN : g.t - S.at; S.at = g.t; if (S.goofy !== !!o.goofy) { S.goofy = !!o.goofy; S.q = undefined; }
    now.goofy = S.goofy; now.towing = g.on ? 1 : 0; now.pull = clamp(num(g.pull, 0) / 420, 0, 1); now.pump = g.mode === 'ride' && !r.air ? num(g.pumpT, -1) : -1; now.fear = g.mode === 'ride' && !r.air ? lipOver(r, g.t) : 0;
    feel(S, r, dt >= 0 ? dt : NaN, now); how.loose = S; how.handle = o.hand; how.towing = S.tow > 0.02 ? S.tow : 0; how.goofy = S.goofy; how.out = S.j || (S.j = {}); return pose(r, how);
  }
  // a steep wall or a throwing lip right over him makes him shrink a little, before he has to duck
  function lipOver(r, t) { const Q = root.Phys; if (!Q || !Q.parts) return 0; const p = Q.parts(r.x, r.z, t), k = Q.W.k; return clamp(num(p.hol, 0) * 1.6, 0.25, 1) * ease(24 * k, 5 * k, abs(p.d)) * ease(-1, 1.5, p.s) * ease(9 * k, 4 * k, p.s) * ease(1.6, 4, p.H); }

  // Face down on the rescue sled, holding the front handles. Origin: middle of the mat's top, +z towards the ski.
  // o: { t, V, half, len: half the sled's width and its length, u: 0 to 1 how far he is aboard, S: his own weight on the mat from frame to frame, vy: how fast the sled goes up or down, dt }
  // Slow, he lifts his chest and looks about. Fast, he lies flat and tight. Over bumps he comes off the mat and lands on it again.
  function prone(o) {
    const t = o.t || 0, v = ease(1.5, 8, o.V || 0), hw = o.half || 0.5, u = o.u === undefined ? 1 : clamp(o.u, 0, 1), S = o.S, slow = (1 - v) * u, off = 1 - ease(0.2, 1, u); let b = 0.006 * v * sin(t * 13);
    if (S && o.dt > 0) { if (S.y === undefined || o.dt > 0.25) { S.y = S.yv = 0; S.vy = o.vy; } const ay = clamp((o.vy - S.vy) / o.dt, -30, 40), n = ceil(o.dt / 0.006), h = o.dt / n; S.vy = o.vy; for (let i = 0; i < n; i++) { S.yv += (-190 * S.y - 14 * S.yv - 0.35 * ay) * h; S.y += S.yv * h; if (S.y < -0.025) { S.y = -0.025; S.yv = max(S.yv, 0); } if (S.y > 0.14) { S.y = 0.14; S.yv = min(S.yv, 0); } } }
    if (S) b += num(S.y, 0);
    const br = 0.005 * sin(t * 2.3), up = 0.075 * slow + br, yaw = (0.55 * sin(t * 0.53) + 0.2 * sin(t * 1.3)) * slow, nod = 0.05 - 0.05 * v, sw = 0.02 * sin(t * 1.1);
    const P = V(sw * 0.5, 0.13 + b * 0.8 - 0.05 * off, -0.38), nk = V(sw * 0.3, 0.20 + b + up, 0.115 - 0.015 * slow), T = unit(sub(nk, P)), hu = unit(V(0.15 * sin(yaw), 0.80 + 0.25 * slow, 0.50 - 0.22 * slow)), look = unit(perp(V(sin(yaw), nod, cos(yaw)), hu), NOSE), c = add(P, T, B.SHOULDER);
    const j = { P, nk, Lh: V(1, 0, 0), Lc: V(1, 0.03 * sin(t * 1.1), 0), hu, look, hc: add(add(nk, hu, 0.155), look, 0.012) };
    for (let q = 0; q < 2; q++) {
      const s = q ? -1 : 1, k = q ? 'R' : 'L', kick = off * 0.16 * sin(t * 15 + q * PI) + 0.05 * slow * max(0, sin(t * 0.9 + q * 2.4)), sh = add(c, j.Lc, s * B.SHW), hip = add(P, j.Lh, s * B.HIPW), an = V(s * (0.15 + 0.05 * v), 0.105 + b * 0.5 + max(-0.04, kick), -1.21 + 0.02 * sin(t * 0.9 + q));
      const bar = V(s * hw * 0.84, 0.066, 0.27 * num(o.len, 2) - 0.07), in1 = V(s * -0.060, 0.050, -0.030);      // the front pair of handles, built in jetski.js
      ik(sh, add(bar, in1, 1), B.UPPER, B.FORE, V(s, -0.25 - 0.8 * slow, -0.1), 0.05, EL); ik(hip, an, B.THIGH, B.SHIN, V(s * 0.5, -0.5, 0), 0.075, KN);
      j['sh' + k] = sh; j['el' + k] = EL[0]; j['wr' + k] = EL[1]; j['ha' + k] = add(EL[1], in1, -1); j['bar' + k] = NOSE; j['hip' + k] = hip; j['kn' + k] = KN[0]; j['an' + k] = KN[1]; j['toe' + k] = add(KN[1], V(s * 0.03, -0.045, -0.185), 1);
    }
    return { limbs: NONE, balls: NONE, j: keep(j, {}), grip: 1, fingers: NONE };
  }

  const API = { pose, ride, feel, loosen: feel, prone, BONES: B };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).rider = API;
})(typeof window !== 'undefined' ? window : globalThis);
