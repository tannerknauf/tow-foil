// Camera: chase view behind the foiler while towing; while riding, low on the beach side of him and turned back towards the wave,
// so the face, the lip and the whitewater fill the picture and he runs across it; slow orbit after a fall.
// create() -> {pos, target, roll, fov, update(g, dt, aspect), reset(g)}
// roll is in radians, + leans the camera to its right (same sign as rider.ph). fov is vertical, radians.
(function (root) {
  const P = typeof module !== 'undefined' ? require('../physics.js') : root.Phys;
  const { sin, cos, exp, max, min, abs, atan2, hypot, sqrt, PI } = Math;
  const { clamp, mix, step } = P, DEG = PI / 180;
  const CLEAR = 0.9, SAFE = 1.05;                                   // hard floor over water; what the soft lift aims for
  const AHEAD = [0, 0.2, 0.45, 0.75, 1.05];                         // seconds of look-ahead for rising water
  const wrap = a => atan2(sin(a), cos(a));
  const smax = (a, b, k) => (a + b + sqrt((a - b) * (a - b) + k * k)) / 2;

  // Critically damped spring, solved exactly for a goal that moved in a straight line during the frame,
  // so the path does not depend on the frame rate.
  const spring = v => ({ x: v, v: 0, g: v });
  function set(s, v) { s.x = s.g = v; s.v = 0; }
  function go(s, goal, w, dt) {
    const gv = (goal - s.g) / dt, lag = -2 * gv / w;
    const e = s.x - s.g - lag, ev = s.v - gv, c = ev + w * e, k = exp(-w * dt);
    s.x = goal + lag + (e + c * dt) * k; s.v = gv + (ev - w * c * dt) * k; s.g = goal;
    return s.x;
  }
  // The same spring for the view direction, but it never turns faster than vmax nor jerks harder than amax.
  function turn(s, a, w, vmax, amax, dt) {
    s.g = s.x + wrap(a - s.x);
    for (let n = Math.ceil(dt * 240), h = dt / n, i = 0; i < n; i++) {
      s.v += clamp(w * (clamp(w / 2 * (s.g - s.x), -vmax, vmax) - s.v) * 2, -amax, amax) * h;
      s.v = clamp(s.v, -vmax, vmax); s.x += s.v * h;
    }
  }
  // Riding, the view is hung on the wave, not on his heading: it looks along the wall and LINE radians round towards it, further
  // once he is out on the flat in front (OUT). How far it leans from his heading is capped at TILT, so right stays right on the
  // screen, and it fades out before the line is dead behind him, where left and right would swap over: a long cutback brings the
  // view round to the whitewater he is heading for.
  const LINE = 1.92, OUT = 0.25, TILT = 82 * DEG;
  const lean = e => { const q = e / TILT; return TILT * q / sqrt(sqrt(1 + q * q * q * q)) * (1 - step(2.6, 3.1, abs(e))); };

  function create() {
    const S = {}; for (const n of ['yaw', 'base', 'ax', 'az', 'ride', 'ride0', 'down', 'side', 'lift', 'tlift', 'roll', 'fov', 'wide', 'air', 'tube', 'bank', 'push', 'big', 'far', 'hop', 'out', 'go', 'ly', 'lp']) S[n] = spring(0);
    let asp = 1.6, under = false, last = null, lx = 0, lz = 0, side = 1, score = 0, orbit = 0;
    const POS = [0, 3, -6], TGT = [0, 1, 0], cam = { pos: POS, target: TGT, up: null, roll: 0, fov: 0.95, update, reset };

    // Which way the unbroken shoulder lies (+1: +x). Undecided for a moment after the release, until he picks a line;
    // sticky after that, so weaving near the peak does not swing the view from one side to the other.
    const right = () => P.W.both ? 0 : 1.6;                          // a spot that only breaks right: the open wall is always that way
    const lineScore = r => -right() + clamp(r.x / (25 * P.W.k), -2, 2) + 1.2 * sin(r.psi);
    function shoulder(g, dt) {
      const r = g.rider, q = lineScore(r); score += (q - score) * min(1, dt / 0.7);
      if (g.mode === 'tow') { const e = P.W.both ? (r.x - P.OFF[P.parts(r.x, r.z, g.t).id]) / (9 * P.W.k) : -1; if (e * side < -0.4) side = -side; return side; }      // which side of the peak he is being towed onto
      if (g.mode === 'ride' && g.rideT < 4) {
        const p = P.parts(r.x, r.z, g.t), pick = 0.9 * clamp((r.x - P.OFF[p.id]) / (9 * P.W.k), -1, 1) + 2.2 * sin(r.psi) + 0.4 * clamp(q - 1.2 * sin(r.psi), -1, 1), sure = step(0.8, 2.2, g.rideT);
        if (sure < 0.5 && pick * side < 0) side = -side;
        return mix(clamp(pick * 1.6, -1, 1), side, sure);
      }
      if (score * side < -0.75) side = -side;
      return side;
    }
    function goals(g) {
      const r = g.rider, k = g.ski, m = g.mode, o = {};
      const dx = k.x - r.x, dz = k.z - r.z, d = hypot(dx, dz) || 1;
      if (m === 'tow') {
        const dir = atan2(dx, dz), f = 0.4 * min(d, 14) / d, s = sin(k.psi), c = cos(k.psi), look = 1.6 * k.rate;
        o.yaw = dir + 0.3 * wrap(k.psi - dir);
        if (g.sea) {                                                // on a pick-up: turned part of the way to the swimmer, so the ski and he are both in the picture
          const e = wrap(atan2(g.sea[0] - k.x, g.sea[1] - k.z) - k.psi); o.yaw += clamp(0.55 * e, -44 * DEG, 44 * DEG) * (1 - step(1.9, 2.8, abs(e)));
        } else if (g.on && g.up && !g.seat) o.yaw += 84 * DEG * S.side.x * swell(g);      // on the rope: as the swell gets under him the view comes round to it
        o.ax = f * dx + 1.2 * s - look * c; o.az = f * dz + 1.2 * c + look * s;   // look into the turn
      } else {
        const V = hypot(r.vx, r.vz), q = step(1, 2.5, V);
        o.yaw = r.psi + q * wrap(atan2(r.vx, r.vz) - r.psi);
        if (m === 'ride') {                                         // look down the line, so the wall stands beside him
          const p = P.parts(r.x, r.z, g.t), sd = S.side.x, on = step(0.7, 2.2, p.H) * min(1, abs(sd) * 1.4);
          o.yaw += lean(wrap((LINE + OUT * S.far.x) * Math.sign(sd) - o.yaw)) * on;
          o.shift = -sd * on * (1 - clamp(S.tube.x, 0, 1));                                 // he sits a little to the open side, the wave gets the rest
        }
        const a = m === 'down' ? 0 : 3.4, b = 0.30 * (S.big.x + 3.4) * min(1, 0.55 * asp) * (o.shift || 0);
        o.ax = a * sin(S.yaw.x) - b * cos(S.yaw.x); o.az = a * cos(S.yaw.x) + b * sin(S.yaw.x);            // along the view, so it cannot swing the picture
      }
      o.roll = m === 'ride' ? clamp(r.ph * 0.16, -6 * DEG, 6 * DEG) : 0;
      o.fov = (m === 'ride' ? mix(54 + 12 * step(5, 12, r.V), 40 + 6 * step(5, 12, r.V), S.far.x) : m === 'tow' ? 52 + 5 * step(3, 9, r.V) : 54) * DEG;
      o.wide = 0;
      return o;
    }

    // The wave behind them on the rope: 0 while it is far off or still low, 1 once it stands up right behind him.
    const swell = g => { const p = P.parts(g.rider.x, g.rider.z, g.t); return step(1.2, 3, p.H) * step(0.12, 0.40, P.prof(p, p.s) / p.H) * step(-0.6, 0.8, p.s / p.wf); };

    // Lowest camera height that keeps the camera and its sight line `m` metres over the water, tau seconds from now.
    function need(g, x, z, tx, ty, tz, tau, m) {
      const r = g.rider, ox = r.vx * tau, oz = r.vz * tau; let y = -1e9;
      if (tau) ty += P.floor(r.x + ox, r.z + oz, g.t + tau) - P.floor(r.x, r.z, g.t);   // the target climbs with him
      for (let i = 0; i < 7; i++) {
        const u = i * 0.13;                                         // 0 .. 0.78 of the way to the target
        y = max(y, (P.floor(mix(x, tx, u) + ox, mix(z, tz, u) + oz, g.t + tau) + m - u * ty) / (1 - u));
      }
      return y;
    }

    // Raise y to the coming water softly, and to the present water without fail.
    function rise(s, y, soon, now, w, dt) {
      const before = s.x;
      let v = go(s, smax(soon - y, 0, 0.35) - 0.0875, w, dt);
      if (y + v < now) { v = now - y; s.v = max(s.v, clamp((v - before) / dt, 0, 6)); s.x = v; }
      return y + v;
    }

    function place(g, dt, aspect) {
      const r = g.rider, wr = S.ride.x, wd = S.down.x, pull = 1 + S.wide.x;
      const tb = clamp(S.tube.x, 0, 1) * (1 - wd), par = (a, b, c) => mix(mix(a, b, wr), c, wd);
      const dist = mix(par(6.5 * (1 + 0.14 * (P.W.k - 1)), S.big.x, 8.2 * (1 + 0.14 * (P.W.k - 1))), 3.3, tb) * pull * (1 + 0.22 * S.air.x + 0.1 * step(7, 12, r.V) - 0.22 * S.go.x), yaw = S.yaw.x + orbit - S.side.x * par(0.2, 0.0, 0.2);
      const x = r.x + S.ax.x * wd - dist * sin(yaw), z = r.z + S.az.x * wd - dist * cos(yaw);
      const near = 4.5 * wd, tx = r.x + S.ax.x - near * sin(yaw), tz = r.z + S.az.x - near * cos(yaw), base = S.base.x;
      // target
      let ty = base + mix(par(1.2, mix(1.9, 1.5, S.far.x) + 0.7 * S.wide.x, 1.15), 1.0, tb) + 0.75 * S.hop.x, a = -1e9;
      const h0 = P.floor(r.x, r.z, g.t), climb = q => q ? P.floor(r.x + r.vx * q, r.z + r.vz * q, g.t + q) - h0 : 0;
      for (const q of AHEAD) a = max(a, P.floor(tx + r.vx * q, tz + r.vz * q, g.t + q) + SAFE - max(0, climb(q)));
      ty = rise(S.tlift, ty, a, P.floor(tx, tz, g.t) + 0.95, 6, dt);
      // camera
      let soon = -1e9; for (const q of AHEAD) soon = max(soon, need(g, x, z, tx, ty, tz, q, SAFE));
      const y = rise(S.lift, base + mix(par(3.5, 1.35, 2.5), 1.1, tb) * (1 + 0.3 * S.wide.x) + 0.3 * S.hop.x, soon, need(g, x, z, tx, ty, tz, 0, CLEAR), 5, dt);
      const p = cam.pos, t = cam.target;
      { // a lip coming down where the camera is: slide out in front of it, so it is seen being thrown
        let out = 0; if (wr > 0.3 && wd < 0.5 && tb < 0.5) for (; out < 9; out += 0.4) { const o = P.lip(x, z + out, g.t), n = P.lip(x + r.vx * 0.35, z + r.vz * 0.35 + out, g.t + 0.35); if (!(o && y < o.top + 0.5) && !(n && y < n.top + 0.5)) break; }
        go(S.out, out < 9 ? min(out * 1.15, 9) : 0, 5, dt); }
      if (!isFinite(x + y + z + tx + ty + tz)) return;
      p[0] = x; p[2] = z + S.out.x; p[1] = max(y, P.floor(x, p[2], g.t) + CLEAR * (1 - tb));
      { // where the usual camera would sit there may be a lip overhead: duck in under a big one, stay over the top of a small one
        const far = par(6.5, 6.3, 7.4) * 1.05, o = wr > 0.5 && wd < 0.5 && (P.lip(r.x - far * sin(yaw), r.z - far * cos(yaw), g.t) || P.lip(r.x - 0.6 * far * sin(yaw), r.z - 0.6 * far * cos(yaw), g.t)); under = !!o && o.H > 3 && P.parts(r.x, r.z, g.t).s < 2.2 * o.H; if (o && !under) p[1] = max(p[1], o.top + 0.6); }
      { // tucked in under the roof behind him, and never closer to the wall than a camera could float
        let out = 0; if (tb > 0.2) for (; out < 4.5; out += 0.3) { const Z = z + out, h = P.floor(x, Z, g.t), sl = (P.floor(x, Z + 0.2, g.t) - P.floor(x, Z - 0.2, g.t)) / 0.4, o = P.lip(x, Z, g.t), top = o ? min(p[1], mix(p[1], o.roof - 0.4, step(0.2, 0.7, tb))) : p[1]; if (top - h > 0.62 * Math.sqrt(1 + sl * sl)) break; }
        go(S.push, out < 4.5 ? out : 0, 7, dt); p[2] += S.push.x; if (tb > 0.2) { const o = P.lip(x, p[2], g.t); if (o) p[1] = max(P.floor(x, p[2], g.t) + 0.35, min(p[1], mix(p[1], o.roof - 0.4, step(0.2, 0.7, tb)))); } }
      t[0] = tx; t[1] = ty; t[2] = tz;
      // in a hard turn the view swings slowly into it and leans, so you see where you are going
      { const b = S.bank.x * (1 - wd), a = mix(-0.40, -0.16, wr) * b, dx = t[0] - p[0], dz = t[2] - p[2], c = cos(a), s = sin(a); t[0] = p[0] + dx * c + dz * s; t[2] = p[2] - dx * s + dz * c;
        cam.roll = clamp(S.roll.x * 0.5 + 0.125 * b, -9 * DEG, 9 * DEG); cam.fov = S.fov.x + 0.075 * abs(b) + 9 * DEG * S.go.x * wr; }
      { // last of all, a hand on the tripod: whatever happened above, the picture never swings faster than this nor starts with a jerk
        const dx = t[0] - p[0], dy = t[1] - p[1], dz = t[2] - p[2], far = hypot(dx, dz) || 1, a = atan2(dx, dz), b = atan2(dy, far);
        if (S.ly.x === null) { set(S.ly, a); set(S.lp, b); } else { turn(S.ly, a, 13, 82 * DEG, 7, dt); turn(S.lp, b, 13, 60 * DEG, 6, dt); }
        t[0] = p[0] + far * sin(S.ly.x); t[1] = p[1] + far * Math.tan(S.lp.x); t[2] = p[2] + far * cos(S.ly.x); }
    }
    const bigFor = g => { const p = P.parts(g.rider.x, g.rider.z, g.t); return (5.2 + 0.30 * clamp(p.H, 1, 15)) * (1 + 0.75 * S.far.x); };      // further back from a bigger wave, so its height fits
    const farFor = g => { const p = P.parts(g.rider.x, g.rider.z, g.t); return g.mode === 'ride' ? step(1.4 * p.H, 3 * p.H, p.s) * step(1, 3, p.H) : 0; };      // out on the flat in front: a longer lens from further off, which stands the wave up behind him
    const wideFor = a => a < 1 ? clamp((1 / max(a, 0.4) - 1) * 0.75, 0, 0.9) : 0;

    function reset(g, aspect) {
      asp = aspect || 1.6; const r = g.rider, o = goals(g); orbit = 0;
      const x = r.x; side = x < 0 || !P.W.both ? -1 : 1; score = lineScore(r);
      set(S.yaw, wrap(o.yaw)); set(S.ax, o.ax); set(S.az, o.az); set(S.base, P.floor(r.x, r.z, g.t));
      set(S.ride, g.mode === 'ride' ? 1 : 0); set(S.ride0, S.ride.x); set(S.down, g.mode === 'down' ? 1 : 0); if (g.mode === 'tow' && P.W.both) side = r.x < P.OFF[P.parts(r.x, r.z, g.t).id] ? -1 : 1; set(S.side, side);
      set(S.roll, o.roll); set(S.fov, o.fov); set(S.wide, wideFor(aspect || 1.6)); set(S.lift, 0); set(S.air, 0); set(S.bank, 0); set(S.push, 0); set(S.tube, 0); set(S.tlift, 0); set(S.hop, 0); set(S.go, 0); set(S.out, 0); set(S.far, farFor(g)); set(S.big, bigFor(g));
      last = g; lx = r.x; lz = r.z;
      for (let i = 0; i < 40; i++) { S.ly.x = null; place(g, 0.05); }                  // let the lift settle
    }

    /* ---- the other two views, worked out from the same moving frame ---- */
    const V = { kind: 'third', from: null, k: 1, f: null, u: null, shot: 0, t: 0, yaw: 0, d: {} };
    const n3 = a => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
    // Through his eyes. On the water the view follows where he is going and leans with him; in the air it goes over with him.
    function first(g, dt, eye) {
      if (!eye) return; const r = g.rider, sp = hypot(r.vx, r.vz); let f, u, rate = 9;
      if (g.mode === 'down') { f = n3([eye.f[0], clamp(eye.f[1], -0.5, 0.35), eye.f[2]]); u = n3([eye.u[0] * 0.35, 1, eye.u[2] * 0.35]); rate = 5; }
      else if (g.ski.fly && g.seat) { const q = P.seen(g.ski), a = P.axes(q.psi, q.pit, q.rol); f = a.f; u = a.u; f = n3([f[0] - 0.16 * u[0], f[1] - 0.16 * u[1], f[2] - 0.16 * u[2]]); rate = 16; }      // driving: he goes round with the ski
      else if (r.air) { const st = sin(r.th), ct = cos(r.th), s = sin(r.psi), c = cos(r.psi), cf = cos(r.ph), sf = sin(r.ph); f = [ct * s, st, ct * c]; u = [-cf * st * s - sf * c, cf * ct, -cf * st * c + sf * s]; f = n3([f[0] - 0.16 * u[0], f[1] - 0.16 * u[1], f[2] - 0.16 * u[2]]); rate = 16; }
      else {
        let yaw = r.psi + step(1, 3, sp) * 0.5 * wrap(atan2(r.vx, r.vz) - r.psi); if (g.on) { const d = atan2(g.ski.x - r.x, g.ski.z - r.z); yaw += 0.75 * wrap(d - yaw); }
        yaw -= 0.35 * r.ph + 0.42 * S.bank.x; const pit = -0.13 + 0.35 * r.th, a = 0.55 * r.ph + 0.14 * S.bank.x;       // eyes go into the turn
        f = [cos(pit) * sin(yaw), sin(pit), cos(pit) * cos(yaw)]; u = [-sin(a) * cos(yaw), cos(a), sin(a) * sin(yaw)]; rate = g.on ? 6 : 10;
      }
      const k = V.f ? 1 - exp(-rate * dt) : 1; V.f = n3(lerp(V.f || f, f, k)); V.u = n3(lerp(V.u || u, u, k));
      const y = max(eye.p[1], P.floor(eye.p[0], eye.p[2], g.t) + 0.24);
      cam.pos = [eye.p[0], y, eye.p[2]]; cam.target = [eye.p[0] + V.f[0], y + V.f[1], eye.p[2] + V.f[2]]; cam.up = V.u; cam.roll = 0; cam.fov = (84 + 11 * step(5, 12, r.V)) * DEG;
    }
    // A drone flying its own line: each shot is [turn round him, distance, height, lens]. It never swings in front, so left stays left.
    const SHOTS = [[1.05, 21, 7, 42], [1.3, 26, 3.5, 32], [0.55, 13, 22, 44], [0.95, 34, 15, 34], [1.2, 15, 5, 46], [0.75, 27, 6, 32]], HOLD = 8.5;
    function drone(g, dt) {
      const r = g.rider, k = g.ski, on = g.on, D = V.d, sp = hypot(r.vx, r.vz), head = on ? atan2(k.x - r.x, k.z - r.z) : sp > 2 ? atan2(r.vx, r.vz) : V.yaw, snap = !D.a;
      const mx = on ? mix(r.x, k.x, 0.4) : r.x + S.ax.x * S.down.x, mz = on ? mix(r.z, k.z, 0.4) : r.z + S.az.x * S.down.x, my = S.base.x + 0.8;
      V.t += dt; if (V.t > HOLD) { V.t = 0; V.shot = (V.shot + 1) % SHOTS.length; }
      const q = SHOTS[V.shot], want = [q[0] * S.side.x + 0.05 * sin(g.t * 0.31), q[1], q[2], q[3] * DEG, head, mx, my, mz], w = [0.85, 0.7, 0.7, 0.8, 1.5, 3.2, 1.6, 3.2];
      if (snap || hypot(D.a[5].x - mx, D.a[7].x - mz) > 60) { D.a = want.map(spring); }
      else want.forEach((v, i) => { if (i === 4) v = D.a[4].x + wrap(v - D.a[4].x); go(D.a[i], v, w[i], dt); });
      const [off, dist, high, fov, yaw0, x, y, z] = D.a.map(s => s.x), yaw = yaw0 + off, near = 1 + 0.35 * S.wide.x; V.yaw = yaw0;
      const px = x - dist * near * sin(yaw), pz = z - dist * near * cos(yaw); let py = y + high * near; for (let i = 0; i < 6; i++) { const u = i * 0.14; py = max(py, (P.floor(mix(px, x, u), mix(pz, z, u), g.t) + 1.4 - u * y) / (1 - u)); }
      if (D.y === undefined || snap) D.y = py; D.y = max(D.y + (py - D.y) * min(1, dt * 1.6), P.floor(px, pz, g.t) + 1.2);
      const lead = 2.2 * (1 - S.down.x); cam.pos = [px + 0.12 * sin(g.t * 0.9), D.y + 0.1 * sin(g.t * 0.7), pz + 0.1 * sin(g.t * 1.1)]; cam.target = [x + lead * sin(yaw0), y, z + lead * cos(yaw0)];
      cam.up = null; cam.fov = fov; cam.roll = clamp(-0.05 * D.a[4].v, -0.07, 0.07);
    }
    cam.view = (kind, cut) => { if (kind === V.kind && !cut) return; V.kind = kind; V.k = cut ? 1 : 0; V.from = cut ? null : { p: cam.pos.slice(), t: cam.target.slice(), f: cam.fov }; V.f = V.u = null; V.d = {}; V.t = 0; V.shot = 0; };
    // Call once a frame after update(): eye is { p, f, u } of his head in the world.
    cam.finish = (real, dt, eye) => {
      const g = seat(real);
      cam.up = null; if (V.game !== real) { V.game = real; V.f = V.u = null; V.d = {}; V.t = 0; V.shot = 0; V.k = 1; }
      if (V.kind === 'first') first(g, dt, eye); else if (V.kind === 'drone') drone(g, dt);
      if (V.k >= 1) V.last = { p: cam.pos.slice(), t: cam.target.slice(), f: cam.fov };
      if (V.k < 1 && V.from) {                                       // glide over to the new view
        V.k = min(1, V.k + dt / 0.7); const e = V.k * V.k * (3 - 2 * V.k), d = n3([cam.target[0] - cam.pos[0], cam.target[1] - cam.pos[1], cam.target[2] - cam.pos[2]]), a = n3([V.from.t[0] - V.from.p[0], V.from.t[1] - V.from.p[1], V.from.t[2] - V.from.p[2]]), m = lerp(a, d, e);
        const vx = g.rider.vx * dt, vz = g.rider.vz * dt; V.from.p[0] += vx; V.from.p[2] += vz; V.from.t[0] += vx; V.from.t[2] += vz;
        cam.pos = lerp(V.from.p, cam.pos, e); cam.pos[1] = max(cam.pos[1], P.floor(cam.pos[0], cam.pos[2], g.t) + 0.3); cam.target = [cam.pos[0] + m[0], cam.pos[1] + m[1], cam.pos[2] + m[2]]; cam.fov = mix(V.from.f, cam.fov, e);
      }
      return cam;
    };
    Object.defineProperty(cam, 'kind', { get: () => V.kind });

    // In a pick-up the view belongs to the ski: the usual chase view, from just behind the sled.
    // After a fall it belongs to the swimmer, wherever the sea takes him.
    const seat = g => { if (g.mode === 'down' && g.swim) { const q = Object.create(g), r = g.rider, u = step(0, 1.2, g.t - (g.downT || 0)); q.rider = Object.assign({}, r, { x: mix(r.x, g.swim[0], u), z: mix(r.z, g.swim[1], u), vx: r.vx * (1 - u), vz: r.vz * (1 - u), air: null }); return q; } if (g.mode !== 'rescue' && g.mode !== 'solo') return g; const k = g.ski, s = sin(k.psi), c = cos(k.psi), q = Object.create(g); q.mode = 'tow'; q.ski = k; q.on = q.seat = true; q.sea = g.mode === 'rescue' && g.phase === 'fetch' && g.swim || null; q.rider = Object.assign({}, g.rider, { x: k.x - 2.4 * s, z: k.z - 2.4 * c, y: k.y, psi: k.psi, vx: k.vx, vz: k.vz, V: k.V, ph: 0, th: 0, air: null }); return q; };
    // the seat has just changed: ease over from the last view instead of cutting
    cam.glide = () => { if (V.last) { V.from = V.last; V.k = 0; } };
    cam.reset2 = () => { last = null; V.f = V.u = null; V.d = {}; V.k = 1; V.last = null; };      // cut to the new place instead of flying there
    function update(real, dt, aspect) {
      cam.pos = POS; cam.target = TGT;
      let g = seat(real);
      if (real.rider.air) {                                         // in the air, follow his middle and the way he is travelling, not the spinning board
        const a = real.rider.air; g = Object.create(real); g.rider = Object.assign({}, real.rider, { x: a.c[0], z: a.c[2], psi: a.go, ph: 0, th: 0 });
      }
      const r = g.rider, high = real.rider.air ? max(0, real.rider.air.c[1] - 0.8 - P.floor(r.x, r.z, g.t)) : real.mode === 'solo' ? max(0, real.ski.y - 0.4 - P.floor(real.ski.x, real.ski.z, g.t)) : 0; aspect = aspect > 0 ? aspect : 1.6;
      if (real !== last || !(hypot(r.x - lx, r.z - lz) < 8) || !isFinite(S.yaw.x + S.base.x + S.lift.x)) { reset(g, aspect); last = real; return cam; }
      if (!(dt > 0)) return cam;
      dt = min(dt, 0.1); asp = aspect; lx = r.x; lz = r.z;
      const o = goals(g), m = g.mode;
      go(S.ride, go(S.ride0, m === 'ride' || (m === 'down' && g.wasRide) ? 1 : 0, 9, dt), 9, dt);   // about a second from tow to ride, eased at both ends
      go(S.down, m === 'down' ? 1 : 0, 3, dt);
      if (m === 'down') {                                             // let him surface, then come round until the ski is in the picture behind him
        const k = real.ski, kx = k.x - r.x, kz = k.z - r.z, far = hypot(kx, kz), late = step(1.0, 2.5, g.t - (g.downT || 0)); orbit *= 1 - 1.5 * dt;
        turn(S.yaw, far > 5 ? S.yaw.x + late * wrap(atan2(kx, kz) + 0.30 - S.yaw.x) : S.yaw.x, 2.2, 34 * DEG, 1.6, dt); }
      else if (m === 'tow') turn(S.yaw, o.yaw, 4.2, 100 * DEG, 12, dt);
      else turn(S.yaw, o.yaw, 3.6, 50 * DEG, 2.6, dt);
      { const w = m === 'ride' ? 2.6 : 4; go(S.ax, o.ax, w, dt); go(S.az, o.az, w, dt); }
      go(S.base, P.floor(r.x, r.z, g.t), 6, dt); go(S.hop, high, 6, dt); go(S.far, farFor(g), 1.5, dt); go(S.big, bigFor(g), 1.6, dt); go(S.go, m === 'ride' && g.rideT < 0.8 ? 1 : 0, 3.2, dt);      // letting go: in close and wide for a moment, then it draws back as the wave stands up go(S.air, real.rider.air || real.ski.fly && real.ski.fly.on && real.mode === 'solo' ? 1 : 0, 5, dt);
      { const k = real.ski, hard = v => Math.sign(v) * step(0.12, 0.85, abs(v)); go(S.bank, m === 'tow' ? hard(clamp(k.rate * min(1, k.V / 6) / 0.95, -1, 1)) : m === 'ride' && !real.rider.air ? hard(clamp(real.rider.ph / 0.72, -1, 1)) : 0, 1.9, dt); }
      go(S.side, shoulder(g, dt), 1.8, dt); go(S.tube, m === 'ride' && (real.inTube || under) ? 1 : 0, 5, dt);
      go(S.roll, o.roll, 5, dt); go(S.fov, o.fov, 2.5, dt); go(S.wide, wideFor(aspect), 4, dt);
      place(g, dt);
      return cam;
    }
    return cam;
  }

  const API = { create };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).camera = API;
})(typeof window !== 'undefined' ? window : globalThis);
