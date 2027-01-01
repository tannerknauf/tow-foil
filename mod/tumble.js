// Wipeout: a 13-point ragdoll plus a loose board. World metres, y up. See SPEC.md for conventions.
//   const w = Foil.tumble.create({ suit });  w.start(r, why, ropeDir?);  w.step(dt, t, Phys.height);  w.pose();  w.events.length = 0;
(function (root) {
  const { abs, sin, cos, min, max, hypot, exp, atan2, ceil, random, sign, PI } = Math;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k;
  const ease = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const norm = (a, f) => { const l = hypot(a[0], a[1], a[2]); return l > 1e-5 ? [a[0] / l, a[1] / l, a[2] / l] : f; };
  const G = 9.81, INK = [.106, .169, .2], CORAL = [1, .353, .235], SKIN = [.788, .553, .388], HAIR = [.23, .15, .1];

  // points
  const HD = 0, LS = 1, RS = 2, LH = 3, RH = 4, LE = 5, LW = 6, RE = 7, RW = 8, LK = 9, LF = 10, RK = 11, RF = 12, N = 13;
  const IM = [1.1, .8, .8, .7, .7, 1.4, 1.8, 1.4, 1.8, 1, 1.4, 1, 1.4];                  // inverse masses
  const UARM = .29, FARM = .28, THIGH = .43, SHIN = .43;
  const NAMES = ['hc', 'shL', 'shR', 'hipL', 'hipR', 'elL', 'wrL', 'elR', 'wrR', 'knL', 'anL', 'knR', 'anR'];      // the same points in a posed skeleton
  // body frame, origin between the hips: +x body's left, +y towards the head, +z the way the chest faces
  const TORSO = [[0, .75, .02], [.19, .52, 0], [-.19, .52, 0], [.11, 0, 0], [-.11, 0, 0]];
  const LINK = [];
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) LINK.push([i, j, hypot(...sub(TORSO[i], TORSO[j]))]);
  LINK.push([LS, LE, UARM], [LE, LW, FARM], [RS, RE, UARM], [RE, RW, FARM], [LH, LK, THIGH], [LK, LF, SHIN], [RH, RK, THIGH], [RK, RF, SHIN]);
  // keep-apart pairs, so limbs do not fold up or pass through each other
  const APART = [[LS, LW, .24], [RS, RW, .24], [LH, LF, .42], [RH, RF, .42], [LK, RK, .19], [LF, RF, .17], [LK, LS, .36], [RK, RS, .36],
    [HD, LW, .2], [HD, RW, .2], [HD, LK, .3], [HD, RK, .3], [LW, RW, .12], [LE, LH, .2], [RE, RH, .2]];

  // elbow / knee position between a and b, bulging towards hint
  function bend(a, b, l1, l2, hint) {
    const d = sub(b, a), L = max(hypot(...d), 1e-4), n = [d[0] / L, d[1] / L, d[2] / L], l = clamp(L, .1, l1 + l2 - .005);
    const u = (l1 * l1 - l2 * l2 + l * l) / (2 * l), w = Math.sqrt(max(0, l1 * l1 - u * u));
    return add(add(a, n, u), norm(add(hint, n, -dot(hint, n)), [0, 0, 1]), w);
  }
  // full pose from hands and feet
  function shape(lw, rw, lf, rf, eh) {
    const q = TORSO.map(p => p.slice()); q[LW] = lw; q[RW] = rw; q[LF] = lf; q[RF] = rf;
    q[LE] = bend(q[LS], lw, UARM, FARM, eh || [.4, -.6, -.5]); q[RE] = bend(q[RS], rw, UARM, FARM, eh ? [-eh[0], eh[1], eh[2]] : [-.4, -.6, -.5]);
    q[LK] = bend(q[LH], lf, THIGH, SHIN, [.25, 0, 1]); q[RK] = bend(q[RH], rf, THIGH, SHIN, [-.25, 0, 1]);
    return q;
  }
  const put = (o, L, U, F, p) => [0, 1, 2].map(i => o[i] + L[i] * p[0] + U[i] * p[1] + F[i] * p[2]);

  // How each kind of fall throws the body: f forward, s sideways (+ = the way he leans), up, spin rad/s, keep = share of speed kept; board: speed share, kick up
  const KIND = {
    nose:  { f: 1.6, s: 0,   up: 1.9, spin: 5.2, keep: .95, bk: .45, bu: 1.2, bth: -1.5 },
    side:  { f: .3,  s: 2.0, up: 1.2, spin: 3.8, keep: .85, bk: .9,  bu: .8,  bth: 0 },
    back:  { f: -1.7, s: .2, up: 1.5, spin: 3.4, keep: .6,  bk: 1.2, bu: 2.4, bth: 1.6 },
    edge:  { f: 1.1, s: -2.1, up: 1.8, spin: 4.8, keep: .9, bk: .55, bu: 1,   bth: -.6 },
    rope:  { f: 2.4, s: 0,   up: 1.4, spin: 4.0, keep: 1,   bk: .7,  bu: .9,  bth: .3 },
    bump:  { f: -.9, s: .7,  up: 2.7, spin: 4.4, keep: .85, bk: 1.05, bu: 2.8, bth: 1.2 },
    foam:  { f: 1.2, s: .8,  up: 1.0, spin: 5.0, keep: .7,  bk: .7,  bu: 1.6, bth: -.8 },
    // the wing let go: the nose digs in, the board stops, and he goes over the front, feet last
    face:  { f: 1.0, s: 0,   up: .5,  spin: 4.3, keep: .92, bk: .22, bu: .1,  bth: -1.2, feet: 1 },
    twist: { f: .5,  s: .5,  up: .7,  spin: 1.6, keep: .92, bk: .85, bu: 1.3, bth: .4 },     // came down mid-trick: what spin he had carries on
    lip:   { f: 1.5, s: .5,  up: -1.6, spin: 6.4, keep: .75, bk: .6, bu: .6,  bth: -1.6 },    // over the falls with the lip
    sink:  { f: -.35, s: .5, up: .3,  spin: 1.0, keep: .7,  bk: 1,   bu: .2,  bth: .2 },
  };
  const kindOf = why => { const w = String(why || '').toLowerCase();
    return /rolled the ski/.test(w) ? 'foam' : /ski landed/.test(w) ? 'rope' : /lip|barrel/.test(w) ? 'lip' : /breach|nose first/.test(w) ? 'face' : /nose high/.test(w) ? 'back' : /all the way|spun|off balance|landed/.test(w) ? 'twist' : /boat/.test(w) ? 'back' : /whip|yank|rope/.test(w) ? 'rope' : /edge/.test(w) ? 'edge' : /tipped|side|turned/.test(w) ? 'side' : /high|back/.test(w) ? 'back'
      : /slow|ran out|sank/.test(w) ? 'sink' : /launch|bump/.test(w) ? 'bump' : /whitewater|foam/.test(w) ? 'foam' : 'nose'; };

  // o.suit: [r,g,b] of the wetsuit panel, coral if left out
  function create(o) {
    const suit = o && Array.isArray(o.suit) && o.suit.length > 2 && o.suit.every(Number.isFinite) ? o.suit.slice(0, 3) : CORAL;
    const goofy = !!(o && o.goofy), P = [], V = [], Q = [], cool = new Float32Array(N), was = new Uint8Array(N), acc = [];
    for (let i = 0; i < N; i++) { P.push([0, 0, 0]); V.push([0, 0, 0]); Q.push([0, 0, 0]); acc.push([0, 0, 0]); }
    const B = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, psi: 0, th: 0, ph: 0, wp: 0, wt: 0, wr: 0, side: 1, skips: 0, wet: 0 };
    const events = [], good = [0, 0, 0];
    let roll = [0, 0, 0], turnIn = 0, hard = 1, on = false, age = 0, wetT = 0, rec = 0, yaw = 0, kind = 'nose';
    let foamAt = null, held = 0, boil = 0, whole = 1, drag = null, weak = 0, limp = false;      // drag: [x, z] speed of the broken water that has him; weak 0..1, limp: he has passed out
    const me = { events, look: null, start, step, pose, get active() { return on; }, get held() { return held > 0; }, hold(s, w) { held = whole = s; wetT = 0; drag = w || null; }, get weak() { return weak; }, set weak(v) { weak = v; }, limp() { limp = true; held = min(held, .5); }, get kind() { return kind; }, get floating() { return rec > .95; } };

    function splash(x, y, z, power) {
      power = clamp(power, 0, 1); if (power < .08) return;
      for (const e of events) if (abs(e.x - x) + abs(e.z - z) < .7) { e.power = max(e.power, power); return; }
      if (events.length < 24) events.push({ x, y, z, power });
    }
    function frame() {
      const h = mid(P[LH], P[RH]), U = norm(sub(mid(P[LS], P[RS]), h), [0, 1, 0]);
      let L = sub(P[LS], P[RS]); L = norm(add(L, U, -dot(L, U)), [1, 0, 0]);
      return { h, U, L, F: cross(L, U) };
    }

    // carried along by something else, such as an arm through the strap of a drifting ski
    me.tug = (x, z) => { for (const p of P) { p[0] += x; p[2] += z; } good[0] += x; good[2] += z; };
    function start(r, why, ropeDir, from) {                          // from: his joints as he was riding, in the world, so the fall begins with the body he had
      const n = (v, d) => Number.isFinite(v) ? v : d || 0;
      const x = n(r.x), y = n(r.y), z = n(r.z), psi = n(r.psi), th = n(r.th), ph = n(r.ph), st = clamp(n(r.stand, 1), 0, 1);
      let vel = [clamp(n(r.vx), -16, 16), clamp(n(r.vy), -10, 7), clamp(n(r.vz), -16, 16)];
      kind = kindOf(why); const K = KIND[kind];
      on = true; turnIn = random() * 6; age = wetT = rec = held = weak = 0; limp = false; drag = null; hard = clamp(hypot(vel[0], vel[2]) / 8, .45, 1.6) * (1 + .06 * max(0, -vel[1]));   // faster falls throw him harder
      events.length = 0; cool.fill(0); was.fill(0);

      // same board axes as the physics: forward, up out of the deck, right
      const sp = sin(psi), cp = cos(psi), F = [cos(th) * sp, sin(th), cos(th) * cp], n0 = [-sin(th) * sp, cos(th), -sin(th) * cp], R0 = [-cp, 0, sp];
      const U = norm(add(n0.map(v => v * cos(ph)), R0, sin(ph)), n0), R = cross(F, U);
      // surf stance, left foot forward, chest to the right; crouched if he was not up yet
      const hip = mix(.45, .8, st), s = shape([.52, .42, .28], [-.5, .5, .2], [.36, .06 - hip, 0], [-.32, .06 - hip, 0]);
      const o = add([x, y, z], U, hip);
      for (let i = 0; i < N; i++) P[i] = goofy ? put(o, F.map(v => -v), U, R.map(v => -v), s[i]) : put(o, F, U, R, s[i]);

      if (from) for (let i = 0; i < N; i++) { const q = from[NAMES[i]]; if (q && Number.isFinite(q[0] + q[1] + q[2]) && hypot(q[0] - x, q[1] - y, q[2] - z) < 2.5) for (let e = 0; e < 3; e++) P[i][e] = q[e]; }
      // the throw
      const lean = abs(ph) > .06 ? sign(ph) : random() < .5 ? -1 : 1, rnd = () => mix(.88, 1.12, random());
      let fx = sp, fz = cp;
      if (kind === 'rope') { const a = Number.isFinite(ropeDir) ? ropeDir : hypot(vel[0], vel[2]) > 1 ? atan2(vel[0], vel[2]) : psi; fx = sin(a); fz = cos(a); }
      const f = K.f * hard * rnd(), sd = K.s * hard * lean * rnd(), D = [fx * f - cp * sd, 0, fz * f + sp * sd];
      const axis = norm(cross([0, 1, 0], norm(D, [sp, 0, cp])), [1, 0, 0]), w = K.spin * mix(.55, 1.05, hard) * rnd(), tw = (random() - .5) * 2.4 * hard, had = Array.isArray(r.om) && r.om.every(Number.isFinite) ? r.om : [0, 0, 0];
      const om = [axis[0] * w + had[0] * .85, tw + had[1] * .85, axis[2] * w + had[2] * .85], c = K.feet ? add(o, U, -hip) : add(o, U, .15);
      { const l = hypot(...om) || 1, k = (kind === 'sink' ? 0 : 15 * hard * min(1, l / 4)); roll = om.map(v => v / l * k); }       // the water keeps him rolling the way he fell
      for (let i = 0; i < N; i++) {
        const q = cross(om, sub(P[i], c));
        V[i] = [vel[0] * K.keep + D[0] + q[0], max(vel[1], -7) * .5 + K.up * mix(.6, 1, hard) + q[1], vel[2] * K.keep + D[2] + q[2]];
      }
      // the board goes the other way
      const side = -sign(D[0] * R0[0] + D[2] * R0[2] || lean), kick = kind === 'sink' ? .5 : 1.3;
      Object.assign(B, { x, y, z, vx: vel[0] * K.bk + R0[0] * side * kick, vy: max(vel[1], 0) * .4 + K.bu, vz: vel[2] * K.bk + R0[2] * side * kick,
        psi, th, ph, wp: -side * mix(.6, 1.8, random()), wt: K.bth, wr: side * 2, side, skips: 0, wet: 0 });
      yaw = psi + (goofy ? PI / 2 : -PI / 2); good[0] = x; good[1] = y; good[2] = z;
    }

    // treading water; the right arm comes up and waves
    function floatPose() {
      const k = age * 4.2, wv = ease(2, 2.6, age) * (1 - .8 * weak), a = sin(age * (6.5 - 3 * weak));
      const rest = [-.5, .46 + .03 * sin(k + 1), .24 - .12 * sin(k)], up = [-.27 + .17 * a, 1.03 - .03 * a * a, .1];
      return shape([.5, .46 + .03 * sin(k), .24 + .12 * sin(k)], rest.map((v, i) => mix(v, up[i], wv)),
        [.2 + .06 * cos(k), -.74 + .05 * sin(k), -.04 + .16 * sin(k)], [-.2 + .06 * cos(k), -.74 - .05 * sin(k), -.04 - .16 * sin(k)], [.8, -.5, -.2]);
    }

    // passed out: flat on his back, arms wide, only the water moving him
    function drift() { const a = .05 * sin(age * 1.6); return shape([.62, .34 + a, -.04], [-.62, .34 - a, -.04], [.2, -.8, -.06 + a], [-.24, -.78, -.06 - a], [.3, -.4, -.6]); }

    function step(dt, t, heightFn, foamFn) {
      foamAt = foamFn;
      if (!on || !(dt > 0)) return;
      dt = min(dt, .05); t = Number.isFinite(t) ? t : age;
      const H = (x, z, tt) => { const h = heightFn ? heightFn(x, z, tt) : 0; return Number.isFinite(h) ? h : 0; };
      const n = ceil(dt * 200), e = dt / n;
      for (let i = 1; i <= n; i++) tick(e, t - dt + i * e, H);
      let ok = true;
      for (let i = 0; i < N; i++) if (!Number.isFinite(P[i][0] + P[i][1] + P[i][2] + V[i][0] + V[i][1] + V[i][2])) ok = false;
      if (ok) for (let j = 0; j < 3; j++) good[j] = (P[LH][j] + P[RH][j]) / 2;
      else {                                                       // should never happen: carry on floating where he last was
        const s = floatPose(); yaw = Number.isFinite(yaw) ? yaw : 0; rec = 1;
        for (let i = 0; i < N; i++) { P[i] = put(good, [cos(yaw), 0, -sin(yaw)], [0, 1, 0], [sin(yaw), 0, cos(yaw)], s[i]); V[i] = [0, 0, 0]; }
      }
      if (!Number.isFinite(B.x + B.y + B.z + B.vx + B.vy + B.vz + B.psi + B.th + B.ph))
        Object.assign(B, { x: good[0] + 1.8, y: H(good[0] + 1.8, good[2], t), z: good[2], vx: 0, vy: 0, vz: 0, psi: 0, th: 0, ph: 1.35, wp: 0, wt: 0, wr: 0, side: 1, skips: 3, wet: 1 });
    }

    function tick(dt, t, H) {
      age += dt;
      const fr = frame(), c = [0, 0, 0], cv = [0, 0, 0];
      for (let i = 1; i < 5; i++) for (let j = 0; j < 3; j++) { c[j] += P[i][j] / 4; cv[j] += V[i][j] / 4; }
      const hc = H(c[0], c[2], t), wc = clamp((hc - H(c[0], c[2], t - dt)) / dt, -7, 7);
      if (held > 0) {                                              // held under: rolled about in the dark, a couple of metres down, until the wave lets him go
        held -= dt; wetT = 0; rec = max(0, rec - dt / .3); if ((boil -= dt) <= 0) { boil = .10 + .16 * random(); splash(c[0] + (random() - .5) * 2.4, hc, c[2] + (random() - .5) * 2.4, .10 + .12 * random()); }
        if (held <= 0) { held = 0; age = min(age, 2); }
      }
      if (c[1] < hc + .1) wetT += dt;
      if (held <= 0 && rec === 0 && (wetT > .5 || age > 3.8 && wetT > .1)) {   // head finds the surface: which way will he face once upright?
        yaw = atan2(fr.F[0] - fr.U[0] * fr.F[1], fr.F[2] - fr.U[2] * fr.F[1]);
      }
      const white = foamAt && rec < .3 ? clamp(foamAt(c[0], c[2], t) || 0, 0, 1) : 0;            // caught in the white part: rolled over and over
      if ((white > .25 && age < 3.6) || (rec === 0 && age < 2.6 && hypot(cv[0], cv[2]) > 3 + hc)) wetT = min(wetT, .5);   // still going too fast to get his head up
      const tow = held > 0 && drag ? min(1, 2.2 * held / whole) : 0, dx = tow * (drag ? drag[0] : 0), dz = tow * (drag ? drag[1] : 0);      // swept along with the wave, and let go of as it runs out
      if (held <= 0 && (wetT > .55 || age > 3.8 && wetT > .1)) rec = min(1, rec + dt / .75);
      if (me.look && rec > .5) { const a = atan2(me.look[0] - c[0], me.look[1] - c[2]) - yaw; if (Number.isFinite(a)) yaw += clamp(atan2(sin(a), cos(a)), -1, 1) * 1.6 * dt; }
      const g = rec * rec * (3 - 2 * rec);

      // the pose he is reaching for: flailing star in the air, upright in the water
      let T, o, L, U, F, k, d;
      if (rec > 0) {
        T = floatPose(); L = [cos(yaw), 0, -sin(yaw)]; U = [0, 1, 0]; F = [sin(yaw), 0, cos(yaw)];
        o = [c[0], hc - .47 - .05 * weak, c[2]]; k = 110 * g; d = 17 * g;
        if (limp) { T = drift(); U = [sin(yaw), 0, cos(yaw)]; F = [0, 1, 0]; L = [-cos(yaw), 0, sin(yaw)]; o = [c[0] - .12 * U[0], hc - .1, c[2] - .12 * U[2]]; k = 60 * g; d = 13 * g; }
      } else {
        // first his arms go out to catch himself; once the water has him he folds up, hands round his head
        const a = age * 9 + turnIn, s = sin(a), q = cos(a * .83), b = max(ease(.35, 1.0, age) * .55, ease(.05, .35, wetT), held > 0 ? 1 : 0), loose = 1 - .6 * b, m = (x, y) => mix(x, y, b);
        T = shape([m(.44, .17), m(.70 + .16 * s, .70 + .05 * q), m(.26 + .14 * q, .24)], [m(-.50, -.15), m(.50 - .16 * q, .76 - .05 * s), m(.18 + .16 * s, .22)],
          [m(.20, .15), m(-.66 + .09 * q, -.50 + .07 * s), m(.10 + .16 * s * loose, .24)], [m(-.26, -.13), m(-.52 - .10 * s, -.42 - .08 * q), m(.24 - .16 * s * loose, .30)], [.5, -.5, -.6]);
        o = fr.h; L = fr.L; U = fr.U; F = fr.F; k = 42 * ease(0, .18, age) + 6; d = 4.2;
      }
      const m = [0, 0, 0];
      for (let i = 0; i < N; i++) {
        const p = P[i], v = V[i], A = acc[i], q = put(o, L, U, F, T[i]), torso = i < 5;
        A[0] = A[1] = A[2] = 0;
        if (rec > 0 || !torso) for (let j = 0; j < 3; j++) A[j] = clamp(k * (q[j] - p[j]) - d * (v[j] - (rec > 0 && j === 1 ? wc : cv[j])), -60, 60);
        m[0] += A[0] / N; m[1] += A[1] / N; m[2] += A[2] / N;
      }
      for (let i = 0; i < N; i++) {
        const p = P[i], v = V[i], A = acc[i], h = H(p[0], p[2], t), w = clamp((h - H(p[0], p[2], t - dt)) / dt, -7, 7), s = clamp((h - p[1]) / .2 + .5, 0, 1);
        const u = 6.5 * max(h, 0) / (4.3 + max(h, 0)) + 2.6 * white * (held > 0 ? 1 : .5), uz = max(u, dz);               // water carried along by the wave, and faster in the white part
        const rx = v[0] - dx, ry = v[1] - w * s, rz = v[2] - uz, sp = hypot(rx, ry, rz);
        cool[i] -= dt;
        if (s > .5 && !was[i]) { if (rec < .3 && cool[i] <= 0 && w - v[1] > .8) { splash(p[0], h, p[2], (w - v[1] + .25 * hypot(rx, rz)) / 8 * (i < 5 ? 1 : .5)); } cool[i] = .3; }
        was[i] = s > .5 ? 1 : 0;
        // forces inside the body cannot move it as a whole, only the water can
        for (let j = 0; j < 3; j++) v[j] += (A[j] - (j === 1 && rec > 0 ? 0 : m[j])) * dt;
        if (held > 0) { const deep = hc - 1.7 - .5 * sin(age * 1.3); v[1] += clamp((deep - c[1]) * 9 - (cv[1] - wc) * 4, -26, 26) * dt; const q = cross([3.1 * sin(age * .9), 2.2 * cos(age * .7), 3.4 * cos(age * 1.1)], sub(p, c)); for (let j = 0; j < 3; j++) v[j] += q[j] * 1.6 * dt; }
        else v[1] += (s * 1.35 - 1) * G * (1 - g) * dt;
        const hs = hypot(rx, rz);
        if (rec === 0 && age < 3) { const k = exp(-age * 1.1) * min(1, hypot(cv[0], cv[2]) / 4), q = cross(roll, sub(p, c)); for (let j = 0; j < 3; j++) v[j] += q[j] * 2 * k * dt; }
        if (rec < .2 && s > .02 && hs > 4) v[1] += 62 * min(1, (hs - 4) / 6) * s * (1.15 - s) * dt * (i < 5 ? 1 : .5);      // fast and flat: he skips off the surface
        if (white > 0) { const a = 30 * white * s, up = clamp((p[1] - c[1]) / .5, -1, 1), fw = clamp((p[2] - c[2]) / .5, -1, 1); v[2] += a * up * dt; v[1] -= a * .8 * fw * dt; v[0] += a * .5 * sin(age * 5 + i) * dt; }
        const q = s * (1 - exp(-(i < 5 ? .5 + .17 * sp : 1.1 + .42 * sp) * dt)) * (1 - .6 * g);          // arms and legs catch the water first, so he cartwheels
        v[0] -= rx * q; v[1] -= ry * q; v[2] -= rz * q;
        const S = hypot(v[0], v[1], v[2]), lim = S > 16 ? 16 / S : 1;
        for (let j = 0; j < 3; j++) { v[j] *= lim; Q[i][j] = p[j]; p[j] += v[j] * dt; }
      }
      if (age < .9) offBoard(dt);
      for (let it = 0; it < 4; it++) {
        for (const l of LINK) pull(l, false);
        for (const l of APART) pull(l, true);
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) V[i][j] = (P[i][j] - Q[i][j]) / dt;
      stepBoard(dt, t, H, c);
    }
    // his legs come off the top of the board, never down through it
    function offBoard(dt) {
      const sp = sin(B.psi), cp = cos(B.psi), st = sin(B.th), ct = cos(B.th), sf = sin(B.ph), cf = cos(B.ph), nx = -st * sp, nz = -st * cp, ux = cf * nx - sf * cp, uy = cf * ct, uz = cf * nz + sf * sp;
      for (let i = LH; i < N; i++) {
        if (i > RH && i < LK) continue; const p = P[i], q = Q[i], x = p[0] - B.x, y = p[1] - B.y, z = p[2] - B.z, h = x * ux + y * uy + z * uz, f = x * ct * sp + y * st + z * ct * cp, w2 = x * x + y * y + z * z - h * h - f * f, gap = (i === LF || i === RF ? .18 : .10) - h;
        if (gap <= 0 || gap > .42 || abs(f) > .78 || w2 > .09) continue;
        const vn = ((p[0] - q[0]) * ux + (p[1] - q[1]) * uy + (p[2] - q[2]) * uz) / dt, vb = B.vx * ux + B.vy * uy + B.vz * uz, k = max(0, vb - vn) * dt, g = min(gap, 4 * dt);      // eased out, not shot out
        p[0] += ux * (g + k); p[1] += uy * (g + k); p[2] += uz * (g + k); q[0] += ux * g; q[1] += uy * g; q[2] += uz * g; B.vy -= .5 * max(0, vb - vn) * .3; B.wr += (random() - .5) * .3;
      }
    }
    function pull(l, apart) {
      const a = P[l[0]], b = P[l[1]], wa = IM[l[0]], wb = IM[l[1]];
      const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], d = max(hypot(x, y, z), 1e-4);
      if (apart && d >= l[2]) return;
      const k = clamp((d - l[2]) / d, -4, 1) / (wa + wb), ka = k * wa, kb = k * wb;
      a[0] += x * ka; a[1] += y * ka; a[2] += z * ka; b[0] -= x * kb; b[1] -= y * kb; b[2] -= z * kb;
    }

    // skips off the water a couple of times, then rolls onto its side and floats with the foil just under
    function stepBoard(dt, t, H, c) {
      const h = H(B.x, B.z, t), w = clamp((h - H(B.x, B.z, t - dt)) / dt, -7, 7), u = 6.5 * max(h, 0) / (4.3 + max(h, 0));
      const V = hypot(B.vx, B.vz - u), under = h + .04 - B.y, rv = B.vy - w;
      if (under > 0 && rv < -.5) {
        if (B.skips < 3) splash(B.x, h, B.z, (-rv + V * .3) / 9);
        if (B.skips < 2 && V > 2.2) { B.vy = w + min(2, -rv * .45 + V * .12); B.wp += (random() - .5) * 2; B.wt = -.7 * B.wt; B.vx *= .86; B.vz *= .86; }
        B.skips++;
      }
      const s = clamp(under / .12 + .3, 0, 1);
      B.wet = clamp(B.wet + (B.skips >= 2 || V < 2.2 && under > 0 ? dt / .5 : 0), 0, 1);
      B.vy += (-G * (1 - B.wet) + (under > 0 ? min(120 * under, 40) * (1 - B.wet) : 0) + B.wet * (90 * under - 13 * (B.vy - w))) * dt;
      if (B.wet < 1 && under > 0) B.vy -= (B.vy - w) * min(1, 6 * dt);
      const q = s * (1 - exp(-(.6 + .9 * B.wet + .4 * V) * dt)); B.vx -= B.vx * q; B.vz -= (B.vz - u) * q;
      const dx = B.x - c[0], dz = B.z - c[2], D = hypot(dx, dz) + 1e-3, away = clamp(1.9 - D, 0, 1) * 5;
      B.vx += dx / D * away * dt; B.vz += dz / D * away * dt;
      if (D > 2.6 && age > 1) { const k = min(1, 3 * dt) * (D - 2.6) / D; B.x -= dx * k; B.z -= dz * k; }      // the leash: it goes where he goes
      const wantR = B.side * (1.32 + .07 * sin(age * 1.9)), wantT = .06 * sin(age * 1.4 + 1);
      const kr = B.wet * 16, dr = .4 + B.wet * 5;
      B.wr += (kr * (wantR - B.ph) - dr * B.wr) * dt; B.wt += ((3 + kr) * (wantT - B.th) - (.8 + B.wet * 6) * B.wt) * dt; B.wp -= B.wp * (.3 + 1.6 * B.wet) * dt;
      B.ph = clamp(B.ph + B.wr * dt, -1.7, 1.7); B.th = clamp(B.th + B.wt * dt, -1.2, 1.2); B.psi += B.wp * dt;
      const S = hypot(B.vx, B.vy, B.vz); if (S > 16) { B.vx *= 16 / S; B.vy *= 16 / S; B.vz *= 16 / S; }
      B.x += B.vx * dt; B.y += B.vy * dt; B.z += B.vz * dt;
    }

    function pose() {
      const { h, U, L, F } = frame(), p = P, sh = mid(p[LS], p[RS]), hd = p[HD];
      const limb = (a, b, r0, r1, c) => ({ a: a.slice(), b: b.slice(), r0, r1, c: c.slice() }), ball = (q, r, c) => ({ p: q.slice(), r, c: c.slice() });
      const limbs = [
        limb(sh, h, .145, .125, INK), limb(p[LS], p[RS], .078, .078, INK), limb(p[LH], p[RH], .1, .1, INK),
        limb(add(add(sh, F, .078), U, -.04), add(add(h, F, .06), U, .14), .1, .088, suit),
        limb(sh, hd, .058, .052, SKIN),
      ];
      for (const [s, e, w] of [[LS, LE, LW], [RS, RE, RW]]) limbs.push(limb(p[s], p[e], .062, .048, INK), limb(p[e], p[w], .048, .036, INK));
      for (const [a, k, f] of [[LH, LK, LF], [RH, RK, RF]]) {
        const n = norm(sub(p[f], p[k]), [0, -1, 0]), toe = norm(add(add(F, n, -dot(F, n)), n, .35), F);
        limbs.push(limb(p[a], p[k], .092, .065, INK), limb(p[k], p[f], .062, .042, INK), limb(p[f], add(p[f], toe, .16), .045, .032, SKIN));
      }
      const eye = s => add(add(add(hd, F, .104), L, s * .042), U, .02);
      const balls = [ball(hd, .115, SKIN), ball(add(add(hd, F, -.026), U, .03), .118, HAIR), ball(eye(1), .015, INK), ball(eye(-1), .015, INK), ball(p[LW], .05, SKIN), ball(p[RW], .05, SKIN)];
      const J = { P: h, nk: add(h, U, .505), Lh: norm(sub(p[LH], p[RH]), L), Lc: L, hc: hd, hu: norm(sub(hd, sh), U), look: F, hipL: p[LH], knL: p[LK], anL: p[LF], hipR: p[RH], knR: p[RK], anR: p[RF], shL: p[LS], elL: p[LE], wrL: p[LW], shR: p[RS], elR: p[RE], wrR: p[RW] };
      for (const [k, kn, an, el, w] of [['L', LK, LF, LE, LW], ['R', RK, RF, RE, RW]]) { const n = norm(sub(p[an], p[kn]), [0, -1, 0]); J['toe' + k] = add(add(p[an], norm(add(add(F, n, -dot(F, n)), n, .55), F), .19), n, .02); J['ha' + k] = add(p[w], norm(sub(p[w], p[el]), F), .12); }
      return { body: { limbs, balls, j: J, fingers: [] }, board: { x: B.x, y: B.y, z: B.z, psi: B.psi, th: B.th, ph: B.ph }, head: hd.slice(), eye: { p: add(add(hd, F, .1), U, .03), f: F, u: U } };
    }
    // for the replays: where every joint and the board are, as 45 numbers in a row, and back again
    me.save = (a, o) => { for (let i = 0; i < N; i++) { a[o++] = P[i][0]; a[o++] = P[i][1]; a[o++] = P[i][2]; } a[o++] = B.x; a[o++] = B.y; a[o++] = B.z; a[o++] = B.psi; a[o++] = B.th; a[o] = B.ph; };
    me.load = (a, o) => { for (let i = 0; i < N; i++) { P[i][0] = a[o++]; P[i][1] = a[o++]; P[i][2] = a[o++]; } B.x = a[o++]; B.y = a[o++]; B.z = a[o++]; B.psi = a[o++]; B.th = a[o++]; B.ph = a[o]; };
    Object.defineProperty(me, 'hips', { get: () => mid(P[LH], P[RH]) });
    return me;
  }

  const API = { create };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).tumble = API;
})(typeof window !== 'undefined' ? window : globalThis);
