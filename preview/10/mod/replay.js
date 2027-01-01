// Replays. While he plays, a tape keeps the last 100 seconds: where everyone was, thirty times a second. The sea needs no tape, it only depends on the time.
// tape(): records and reads it back into a second game object, made only for drawing, so the real game is never touched. director(): four cameras worked out from the tape.
// create(): plays the best moment behind the card after a ride, and the whole ride full screen with a bar to scrub along.
(function (root) {
  const node = typeof module !== 'undefined', P = node ? require('../physics.js') : root.Phys, Tm = () => node ? require('./tumble.js') : root.Foil.tumble;
  const { sin, cos, min, max, abs, floor, round, atan, atan2, asin, sqrt, exp, hypot, PI } = Math, { clamp, mix, step } = P;
  const RATE = 30, CAP = 3000, NB = 96, wrap = a => atan2(sin(a), cos(a)), num = v => Number.isFinite(v) ? v : 0;
  const MODES = ['tow', 'ride', 'down', 'rescue', 'solo'];
  // what one row holds: the ski, the rider, then the two ragdolls (him, and the driver when the ski goes over)
  const SK = ['x', 'y', 'z', 'psi', 'pit', 'rol', 'V', 'vx', 'vy', 'vz', 'st', 'thr', 'air', 'rate', 'wind'], RD = ['x', 'y', 'z', 'psi', 'th', 'ph', 'V', 'vx', 'vy', 'vz', 'load', 'lw', 'xw', 'stand', 'wet', 'dep', 'clr', 'clrv', 'vent', 'thv', 'duck'];
  const MODE = 0, ON = 1, LOOK = 2, PUMP = 3, RIDET = 4, FELL = 5, DRV = 6, FLY = 7, TUCK = 8, FLIP = 9, AIR = 10, AIRU = 11, LAND = 12, TUBE = 13, BOAT = 14, S0 = 18, R0 = S0 + SK.length, T1 = R0 + RD.length, DOLL = 45, T2 = T1 + DOLL, N = T2 + DOLL;

  function tape() {
    const data = new Float32Array(CAP * N), T = new Float64Array(CAP), boom = new Float64Array(NB * 8), notes = [];
    let head = 0, n = 0, game = null, nb = 0, mode = '', began = 0, ended = 0, ok = true, last = null, tipped = 0;      // began, ended: this ride; ok: it ended well; last: the ride before, once he is on his way to the next one; tipped: when the ski went over
    const row = i => (head - n + i + CAP) % CAP, clear = () => { n = nb = 0; notes.length = 0; began = ended = tipped = 0; last = null; ok = true; mode = ''; };
    const me = {
      bytes: data.byteLength + T.byteLength + boom.byteLength, clear, notes, get count() { return n; }, get game() { return game; }, get from() { return n ? T[row(0)] : 0; }, get to() { return n ? T[row(n - 1)] : 0; }, get began() { return began; },
      // once a frame; keeps a row when it is time for one. fell and drv: the ragdolls, if there are any
      record(g, fell, drv) {
        if (g !== game) { clear(); game = g; }
        if (g.mode !== mode) { if (g.mode === 'ride' || g.mode === 'solo') { began = g.t; ended = 0; } if (g.mode === 'down') { ended = g.t; ok = P.made(g.why) || /^(Ran out|Rode it)/.test(g.why); } if (mode === 'down' && began) last = [began - 2.5, me.to, ended, ok]; if (g.mode === 'tow' || g.mode === 'rescue') began = ended = 0; mode = g.mode; }
        if (!g.ski.flip) tipped = 0; else if (!tipped) tipped = g.t;
        if (n) { const d = g.t - me.to; if (d < 0 || d > 1) { clear(); began = g.mode === 'ride' || g.mode === 'solo' ? g.t : 0; mode = g.mode; } else if (d < 1 / RATE - 0.004) return; }
        const o = head * N, k = P.seen(g.ski), r = g.rider, f = g.ski.fly, a = data; T[head] = g.t;
        if (n) { const q = row(n - 1) * N; if (hypot(k.x - a[q + S0], k.z - a[q + S0 + 2]) > 9) { n = 0; if (began) began = g.t; } }      // put somewhere else: nothing before that belongs to the same shot
        a[o] = MODES.indexOf(g.mode); a[o + ON] = g.on ? 1 : 0; a[o + LOOK] = num(g.look); a[o + PUMP] = g.pumpT; a[o + RIDET] = g.rideT; a[o + FELL] = fell ? 1 : 0; a[o + DRV] = drv ? 1 : 0; a[o + FLY] = f ? 1 : 0; a[o + TUCK] = f ? num(f.tuck) : 0; a[o + FLIP] = g.ski.flip ? 1 : 0;
        a[o + AIR] = r.air ? 1 : 0; a[o + AIRU] = r.air ? r.air.u : 0; a[o + LAND] = r.land ? 1 : 0; a[o + TUBE] = g.inTube ? 1 : 0; const b = g.boat; a[o + BOAT] = b ? 1 : 0; if (b) { a[o + BOAT + 1] = b.x; a[o + BOAT + 2] = b.z; a[o + BOAT + 3] = b.psi; }
        for (let i = 0; i < SK.length; i++) a[o + S0 + i] = num(k[SK[i]]); for (let i = 0; i < RD.length; i++) a[o + R0 + i] = num(r[RD[i]]);
        if (fell) fell.save(a, o + T1); if (drv) drv.save(a, o + T2); head = (head + 1) % CAP; if (n < CAP) n++;
      },
      burst(t, x, y, z, p, vx, vy, vz) { const o = (nb++ % NB) * 8; boom[o] = t; boom[o + 1] = x; boom[o + 2] = y; boom[o + 3] = z; boom[o + 4] = p; boom[o + 5] = vx || 0; boom[o + 6] = vy || 0; boom[o + 7] = vz || 0; },
      bursts(a, b, fn) { for (let i = max(0, nb - NB); i < nb; i++) { const o = (i % NB) * 8; if (boom[o] > a && boom[o] <= b) fn(boom[o + 1], boom[o + 2], boom[o + 3], boom[o + 4], boom[o + 5], boom[o + 6], boom[o + 7]); } },
      // a trick has just been counted. When it was at its best is read off the rows
      note(id, name, pts) { notes.push({ t: me.to, id, name, pts }); if (notes.length > 60) notes.shift(); },
      val(i, k) { return data[row(i) * N + k]; }, time: i => T[row(i)], find,
      // the stretch worth watching: from the rope to now
      range() { if (n < 2) return null; let b = me.to, a = began ? began - (mode === 'solo' ? 0 : 2.5) : b - 9; if (!began && !tipped && mode !== 'down') { if (!last) return null; [a, b] = last; } a = max(me.from, a); return b - a > 1 ? [a, b] : null; },
      best, read, ghost,
    };
    function find(t) { let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (T[row(m)] <= t) a = m; else b = m; } return a; }
    // The moment to show by itself: the best move, or the fall if there was nothing much before it. { a, b, peak, name }
    function best() {
      const w = me.range(); if (!w) return null; const [a0, b0] = w; let top = null, sc = 0; const old = b0 < me.to, E = old ? last[2] : tipped || ended, fell = (tipped && !old || !(old ? last[3] : ok)) && E > a0 ? E : 0;
      for (const q of notes) { if (q.t < a0 || q.t > b0 + 0.1) continue; const s = q.pts * (/air|spin|flip|roll|cork|front|barrel/.test(q.id) ? 1.5 : 1); if (s >= sc) { sc = s; top = q; } }
      if (fell && sc < 700) top = { t: fell + 0.35, id: 'fall', name: 'Fall' }; if (!top) top = { t: mix(a0, b0, 0.45), id: '', name: '' };
      let peak = top.t, lead = 2.4; const key = /barrel/.test(top.id) ? TUBE : AIR, on = i => key === AIR ? me.val(i, AIR) || mode === 'solo' && (me.val(i, FLY) || me.val(i, S0 + 12) > 0.9) : me.val(i, TUBE);
      if (/air|spin|flip|roll|cork|front|barrel|jump/.test(top.id)) { let i = find(top.t), j; for (let s = 0; s < 20 && i > 0 && !on(i); s++) i--; j = i; while (j > 0 && on(j)) j--; if (i > j) { peak = (me.time(i) + me.time(j)) / 2; lead = (me.time(i) - me.time(j)) / 2 + 1.9; } } else if (top.id && top.id !== 'fall') peak -= 0.55;
      let a = max(a0, peak - lead), b = min(b0, peak + max(1.7, lead - 0.3)); if (b - a < 2) a = max(a0, b - 2); return { a, b, peak, name: top.name };
    }
    // a game object with just enough in it to be drawn
    function ghost() { const g = { t: 0, mode: 'tow', on: false, look: 0, pumpT: -1, rideT: 0, boat: null, ski: P.newSki(0, 0, 0, 0), rider: P.newRider(0, 0, 0, 0), fell: null, drv: null }; g.w = { fly: { tuck: 0, tw: 0, tf: 0, tr: 0, on: true }, flip: { tw: 0, how: '' }, air: { u: 0 }, land: {}, boat: { x: 0, z: 0, psi: 0, len: 4.5, half: 1.5 }, a: Tm().create({}), b: Tm().create({}) }; g.rope = P.rope(g.ski, g.rider); return g; }
    const lerp3 = (a, b, u) => { const v = [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)], l = hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    function turn(q, A, B, i, u, keys) {      // where it points, part way between two rows. Over the top the three angles jump about, so go by which way its nose and its deck point
      const a = P.axes(data[A + i], data[A + i + 1], data[A + i + 2]), b = P.axes(data[B + i], data[B + i + 1], data[B + i + 2]), f = lerp3(a.f, b.f, u), v = lerp3(a.u, b.u, u), th = asin(clamp(f[1], -1, 1)), psi = atan2(f[0], f[2]), sp = sin(psi), cp = cos(psi), st = sin(th), ct = cos(th);
      q[keys[0]] = psi; q[keys[1]] = th; q[keys[2]] = atan2(-v[0] * cp + v[2] * sp, -v[0] * st * sp + v[1] * ct - v[2] * st * cp);
    }
    const kA = ['psi', 'pit', 'rol'], kB = ['psi', 'th', 'ph'], buf = new Float32Array(DOLL);
    function doll(w, A, B, at, flag, u) { const x = data[A + flag], y = data[B + flag]; if (!(u < 0.5 ? x : y)) return null; for (let i = 0; i < DOLL; i++) { const p = data[(x ? A : B) + at + i], q = data[(y ? B : A) + at + i]; buf[i] = i > 41 ? p + wrap(q - p) * u : p + (q - p) * u; } w.load(buf, 0); return w; }
    function read(t, g) {
      if (n < 2) return g; t = clamp(t, me.from, me.to); const i = find(t), A = row(i) * N, B = row(i + 1) * N, u = clamp((t - T[row(i)]) / max(1e-4, T[row(i + 1)] - T[row(i)]), 0, 1), O = u < 0.5 ? A : B, a = data, w = g.w, k = g.ski, r = g.rider;
      g.t = t; g.mode = MODES[a[O]]; g.on = !!a[O + ON]; g.look = mix(a[A + LOOK], a[B + LOOK], u); g.pumpT = a[A + PUMP] >= 0 && a[B + PUMP] >= 0 ? mix(a[A + PUMP], a[B + PUMP], u) : a[O + PUMP]; g.rideT = mix(a[A + RIDET], a[B + RIDET], u); g.inTube = !!a[O + TUBE];
      for (let q = 0; q < SK.length; q++) k[SK[q]] = mix(a[A + S0 + q], a[B + S0 + q], u); for (let q = 0; q < RD.length; q++) r[RD[q]] = mix(a[A + R0 + q], a[B + R0 + q], u);
      turn(k, A, B, S0 + 3, u, kA); turn(r, A, B, R0 + 3, u, kB); k.steer = k.st;
      k.fly = a[O + FLY] ? w.fly : null; w.fly.tuck = a[O + TUCK]; k.flip = a[O + FLIP] ? w.flip : null; r.air = a[O + AIR] ? w.air : null; w.air.u = a[O + AIRU]; r.land = a[O + LAND] ? w.land : null;
      g.boat = a[O + BOAT] ? w.boat : null; w.boat.x = a[O + BOAT + 1]; w.boat.z = a[O + BOAT + 2]; w.boat.psi = a[O + BOAT + 3];
      g.fell = doll(w.a, A, B, T1, FELL, u); g.drv = doll(w.b, A, B, T2, DRV, u); g.rope = P.rope(k, r); return g;
    }
    return me;
  }

  /* ---- the cameras. The whole ride is known, so each path is worked out in one go, smoothed both ways, and lifted clear of the water ahead of time ---- */
  const ANGLES = [{ id: 'water', name: 'Water' }, { id: 'channel', name: 'Channel' }, { id: 'drone', name: 'Drone' }, { id: 'chase', name: 'Chase' }];
  function blur(a, sec) {      // a bell curve, near enough: three passes of a plain average, mirrored at the ends
    const n = a.length, r = max(1, round(sec * RATE)); let p = Float64Array.from(a), q = new Float64Array(n), at = i => { i = abs(i); return p[i > n - 1 ? max(0, 2 * n - 2 - i) : i]; };
    for (let k = 0; k < 3; k++) { let s = 0; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < n; i++) { q[i] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); } [p, q] = [q, p]; } return p;
  }
  const crest = (a, r) => { const n = a.length, o = new Float64Array(n); for (let i = 0; i < n; i++) { let v = -1e9; for (let j = max(0, i - r); j <= min(n - 1, i + r); j++) v = max(v, a[j]); o[i] = v; } return o; };
  function director(tp, a, b) {
    const n = max(2, floor((b - a) * RATE) + 1), t = i => a + i * (b - a) / (n - 1), A = () => new Float64Array(n), X = A(), Y = A(), Z = A(), H = A(), S = A(), G = tp.ghost(), paths = {}; let jet = false;
    for (let i = 0; i < n; i++) {
      tp.read(t(i), G); const solo = G.mode === 'solo', k = G.ski, r = G.rider; jet = jet || solo; let x = r.x, y = r.y, z = r.z;
      if (solo || G.mode === 'rescue') { x = k.x; y = k.y; z = k.z; } else if (G.mode === 'down' && G.fell) { const h = G.fell.hips; x = h[0]; y = h[1] - 0.8; z = h[2]; }
      const p = P.parts(x, z, t(i)); X[i] = x; Z[i] = z; Y[i] = max(y, P.floor(x, z, t(i)) - 0.2); H[i] = min(p.H, 14); S[i] = clamp(p.s, -30, 30);
    }
    const sx = blur(X, 0.16), sy = blur(Y, 0.22), sz = blur(Z, 0.16), h = blur(H, 0.8), s = blur(S, 0.35), far = X[n - 1] - X[0], side = !P.W.both || abs(far) < 6 ? (P.W.both && X[n >> 1] > 0 ? 1 : -1) : Math.sign(far);      // side: which way the open face is
    const wide = [blur(X, 1.5), blur(Z, 1.0)], mx = blur(X, 0.5), mz = blur(Z, 0.5), go = A(); { let w = 0; for (let i = 0; i < n; i++) { const p = max(0, i - 2), q = min(n - 1, i + 2), dx = mx[q] - mx[p], dz = mz[q] - mz[p]; if (hypot(dx, dz) > 0.12) { const v = atan2(dx, dz); w = i ? w + wrap(v - w) : v; } go[i] = w; } } const dir = blur(go, 0.4);
    // [across towards the open face, towards the beach, up], how tall the picture is where he is (metres), how clear of the water
    const PLAN = {
      water: i => { const k = jet ? 1.35 : 1; return [side * (7.6 + 0.6 * h[i]) * k, (6.6 + 0.6 * h[i]) * k, 0.6, (4.6 + 0.24 * h[i]) * k, 0.75]; },
      channel: i => [side * (30 + 2 * h[i]), 13 + 1.1 * h[i], 1.6, (4.8 + 0.24 * h[i]) * (jet ? 1.25 : 1), 1.7],
      drone: i => { const w = 0.35 * sin((t(i) - a) * 0.22), q = 17 + 1.1 * h[i], c = side * 0.75 + w; return [q * sin(c), q * cos(c), 5.5 + 0.55 * h[i], 7.2 + 0.5 * h[i], 3]; },
      chase: i => { const d = jet ? 8.5 : 6.6; return [-d * sin(dir[i]), -d * cos(dir[i]) + (jet ? 0 : 1.2 + 0.12 * h[i]), 1.9, jet ? 6.8 : 5.6, 1.0]; },
    };
    function path(id) {
      if (paths[id]) return paths[id]; const x = A(), y = A(), z = A(), e = A(), plan = PLAN[id], long = id === 'channel', out = A();
      for (let i = 0; i < n; i++) { const q = plan(i), over = id === 'chase' ? 1 : step(-1.6 * h[i] - 3, -0.3 * h[i], s[i]); x[i] = (long ? wide[0][i] : sx[i]) + q[0]; z[i] = (long ? wide[1][i] : sz[i]) + q[1] * mix(-0.5, 1, over); e[i] = q[3]; }      // once he goes out over the back, the camera comes over with him
      const bx = blur(x, long ? 0.6 : 0.25), bz = blur(z, long ? 0.6 : 0.4);
      for (let i = 0; i < n; i++) { let o = 0; for (; o < 16; o += 0.5) if (!P.lip(bx[i], bz[i] + o, t(i))) break; out[i] = o ? o + 0.8 : 0; } const push = blur(crest(out, 12), 0.2);      // never under the falling water
      for (let i = 0; i < n; i++) {
        const q = plan(i), T = t(i); bz[i] += push[i]; if (id === 'chase') { const dx = bx[i] - sx[i], dz = bz[i] - sz[i], d = hypot(dx, dz), m = jet ? 6.5 : 5; if (d < m) { const w = d > 0.3 ? m / d : 1; bx[i] = sx[i] + dx * w; bz[i] = d > 0.3 ? sz[i] + dz * w : sz[i] + m; } } const fl = P.floor(bx[i], bz[i], T); let v = max(fl + q[4], id === 'drone' ? sy[i] + q[2] : id === 'chase' ? sy[i] + q[2] : fl + q[2]);
        const o = P.lip(bx[i], bz[i], T); if (o) v = max(v, o.top + 0.7);
        const cap = v + 1.2 * h[i] + 1, ty = sy[i] + 0.9; for (let j = 1; j < 7; j++) { const u = j * 0.12, w = P.floor(mix(bx[i], sx[i], u), mix(bz[i], sz[i], u), T) + 0.25; v = max(v, min(cap, (w - u * ty) / (1 - u))); }      // and nothing between him and the lens
        y[i] = v;
      }
      const by = blur(crest(y, 7), 0.13); return paths[id] = { x: bx, y: by, z: bz, e: blur(e, 0.5) };
    }
    const at = (v, f) => { const i = min(n - 2, floor(f)); return mix(v[i], v[i + 1], f - i); };
    const view = { pos: [0, 5, 0], target: [0, 0, 0], up: null, roll: 0, fov: 0.7, clock: 0, rush: 0, kind: 'film' };
    // aspect: width over height; nudge: [right, up], how far off the middle he sits, as a share of the picture
    function look(id, T, aspect, nudge) {
      const p = path(id), f = clamp((T - a) / (b - a), 0, 1) * (n - 1), x = at(p.x, f), z = at(p.z, f), v = view, tall = aspect < 1.25 ? pow(1.25 / aspect, 0.75) : 1, e = at(p.e, f) * tall; let y = at(p.y, f);
      const breathe = id === 'drone' ? 0.05 : 0.03; y = max(y + breathe * sin(T * 0.9), P.floor(x, z, T) + 0.35);
      const tx = at(sx, f), ty = at(sy, f) + (jet ? 0.7 : 0.75), tz = at(sz, f), dx = tx - x, dy = ty - y, dz = tz - z, d = hypot(dx, dy, dz) || 1, L = hypot(dx, dz) || 1, r = [-dz / L, dx / L], up = id === 'drone' ? 0 : -0.06;
      v.pos[0] = x; v.pos[1] = y; v.pos[2] = z; v.fov = clamp(2 * atan(e / 2 / d), 0.09, 1.25); const E = 2 * d * Math.tan(v.fov / 2), nx = nudge ? nudge[0] : 0, ny = nudge ? nudge[1] : 0;
      v.target[0] = tx - r[0] * nx * E * aspect; v.target[2] = tz - r[1] * nx * E * aspect; v.target[1] = ty - (ny + up) * E; v.roll = 0; v.clock = T; return v;
    }
    return { look, side, a, b, n, path };
  }
  const pow = Math.pow;

  const CSS = `
.rp{position:fixed;inset:0;z-index:21;pointer-events:none;color:#fff;font:500 16px/1.3 Archivo,'Helvetica Neue',Arial,sans-serif;font-stretch:88%;-webkit-user-select:none;user-select:none}
.rp[hidden],.rp [hidden]{display:none!important}.rp *{box-sizing:border-box;margin:0}
.rp-cut{position:absolute;inset:0;background:#04121a;opacity:0}
.rp-bar{position:absolute;left:0;right:0;bottom:0;padding:44px clamp(16px,4vw,60px) max(16px,env(safe-area-inset-bottom));display:flex;flex-wrap:wrap;align-items:center;gap:4px 24px;background:linear-gradient(transparent,rgba(4,18,26,.72));pointer-events:auto}
.rp button{font:inherit;font-stretch:inherit;font-weight:600;font-size:17px;color:inherit;background:none;border:0;padding:0;min-width:44px;min-height:44px;cursor:pointer;touch-action:manipulation;white-space:nowrap}
.rp button:focus-visible,.rp input:focus-visible{outline:2px solid #fff;outline-offset:3px}
.rp button:hover,.rp button[aria-pressed=true]{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:6px}.rp button[aria-pressed=false]{opacity:.8}
.rp .rp-play{width:44px;margin-left:-10px}.rp-play svg{width:26px;height:26px;fill:currentColor;display:block;margin:auto}
.rp-line{position:relative;flex:1 0 100%;height:44px;order:-1}.rp-line input{position:absolute;inset:0;width:100%;height:44px;margin:0;background:none;-webkit-appearance:none;appearance:none;cursor:pointer;touch-action:none}
.rp-line input::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(90deg,#fff var(--at,0%),rgba(255,255,255,.38) var(--at,0%))}
.rp-line input::-moz-range-track{height:4px;border-radius:2px;background:rgba(255,255,255,.38)}.rp-line input::-moz-range-progress{height:4px;border-radius:2px;background:#fff}
.rp-line input::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;margin-top:-7px;border-radius:50%;background:#fff;border:0}.rp-line input::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:#fff;border:0}
.rp-line i{position:absolute;top:9px;width:3px;height:8px;margin-left:-1px;border-radius:1px;background:var(--hot,#ff5c2b);pointer-events:none}
.rp-views{display:flex;gap:4px 22px;margin-left:auto}.rp .rp-done{background:var(--hot,#ff5c2b);opacity:1;font-weight:700;font-stretch:112%;padding:0 22px;border-radius:3px;text-decoration:none!important}.rp .rp-done:hover{background:#ff7548}
.scr-act .rp-watch{font-weight:600;font-size:17px;white-space:nowrap;text-decoration:underline;text-decoration-color:rgba(255,255,255,.45);text-underline-offset:6px;text-decoration-thickness:1.5px}.scr-act .rp-watch:hover{text-decoration-color:#fff}.scr-act{width:max-content;max-width:calc(100cqw - 78px)}.scr-act .rp-watch kbd{display:inline-block;margin-left:9px;font:inherit;font-size:14px;opacity:.85}
.is-reel .rad-map{visibility:hidden}.is-film .sb,.is-film .tch-root{display:none!important}
@media (max-width:700px){.rp-bar{gap:2px 16px}.rp-views{order:3;margin:0;flex:1 0 100%;justify-content:space-between}.rp .rp-done{margin-left:auto}}`;
  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5v15l13-7.5z"/></svg>', STOP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5h4.4v15H6zM13.6 4.5H18v15h-4.4z"/></svg>';

  // cb: ready() may he watch it right now; full(on) the whole screen is the replay's, or not any more; wind the breeze for the spray
  function create(host, cb) {
    const doc = host.ownerDocument, win = doc.defaultView, F = root.Foil, tp = tape(), css = doc.createElement('style'), el = doc.createElement('div'); css.textContent = CSS; el.className = 'rp'; el.hidden = true;
    el.innerHTML = `<div class="rp-cut"></div><div class="rp-bar" role="group" aria-label="Replay" hidden><div class="rp-line"><input type="range" min="0" max="1000" value="0" aria-label="Place in the ride"></div><button type="button" class="rp-play" aria-label="Pause">${STOP}</button><button type="button" class="rp-slow" aria-pressed="false">Slow motion</button><div class="rp-views" role="group" aria-label="Camera">${ANGLES.map(q => `<button type="button" data-v="${q.id}" aria-pressed="false">${q.name}</button>`).join('')}</div><button type="button" class="rp-done">Done</button></div>`;
    host.append(css, el); const $ = q => el.querySelector(q), bar = $('.rp-bar'), line = $('.rp-line'), scrub = $('input'), play = $('.rp-play'), slowB = $('.rp-slow'), dark = $('.rp-cut'), views = [...el.querySelectorAll('[data-v]')];
    const watch = doc.createElement('button'); watch.type = 'button'; watch.className = 'rp-watch'; watch.dataset.own = ''; watch.hidden = true; watch.innerHTML = 'Watch<kbd class="scr-keys">W</kbd>'; const act = doc.querySelector('#down-card .scr-act'); if (act) act.insertBefore(watch, act.querySelector('#pickup'));
    const G = tp.ghost(), wake = F.wake.create(), dots = F.particles.create(2600);
    let on = false, full = false, dir = null, whole = null, clip = null, t = 0, was = 0, going = true, slow = false, angle = 'water', turnNo = 0, stale = false, drag = false, since = 0, shade = 0;
    const me = {
      tape: tp, game: G, wake, dots, sled: null, sway: {}, get on() { return on; }, get full() { return full; }, get t() { return t; }, get angle() { return angle; }, get going() { return going; }, get range() { return dir && [dir.a, dir.b]; },
      record(g, fell, drv) { tp.record(g, fell, drv); }, has: g => tp.game === g && !!tp.range(),
      offer(b) { if (watch.hidden === b) watch.hidden = !b; },
      // the best moment, over and over, behind the card
      roll() { const q = tp.best(); if (!q) return false; clip = q; dir = director(tp, q.a, q.b); on = true; full = false; since = 0; turnNo = 0; el.hidden = false; bar.hidden = true; doc.body.classList.add('is-reel'); cut(q.a, ANGLES[0].id); return true; },
      open, close() { if (!full) return; full = false; bar.hidden = true; whole = null; doc.body.classList.remove('is-film'); if (el.contains(doc.activeElement)) doc.activeElement.blur(); cb.full(false); if (clip) { dir = director(tp, clip.a, clip.b); going = true; cut(clip.a, ANGLES[0].id); } },
      stop() { if (full) { full = false; bar.hidden = true; doc.body.classList.remove('is-film'); if (el.contains(doc.activeElement)) doc.activeElement.blur(); cb.full(false); } if (!on) return; on = false; clip = dir = whole = null; drag = false; el.hidden = true; doc.body.classList.remove('is-reel'); me.offer(false); dots.clear(); wake.reset(); },
      step: run, view(aspect) { return dir.look(angle, t, aspect, full ? null : aspect > 1.15 ? [0.17, 0.12] : [0, 0.22]); },
    };
    // jump to a time: the foam behind him and the spray in the air are laid again from the seconds before it
    function cut(to, v, quick) {
      t = was = clamp(to, dir.a, dir.b); if (v) setView(v, true); me.sled = null; me.sway = {}; wake.reset(); dots.clear(); const a = max(tp.from, t - (quick ? 2 : 4.5)), b = max(tp.from, t - (quick ? 0.5 : 1.3)); let p = a;
      for (; p < t; p = min(t, p + (p < b ? 1 / 20 : 1 / 24))) { tp.read(p, G); wake.update(G, 1 / 20); if (p >= b) { dots.fromGame(G, 1 / 24); tp.bursts(p - 1 / 24, p, dots.burst); dots.step(1 / 24, p, P.height, cb.wind); } if (t - p < 1e-4) break; }
      tp.read(t, G); stale = false;
    }
    function run(dt) {
      if (!on) return; since += dt; if (stale) cut(t, null, drag);
      let q = full ? slow ? 0.3 : 1 : 1; if (!full && clip) { const u = (t - clip.peak) / 0.6; q = 1 - 0.58 * exp(-u * u); } if (!going || drag) q = 0;
      was = t; t = min(dir.b, t + dt * q); const d = t - was;
      if (d > 1e-5) { tp.read(t, G); wake.update(G, d); dots.fromGame(G, d); tp.bursts(was, t, dots.burst); dots.step(d, t, P.height, cb.wind); }
      if (!full) { const left = (dir.b - t) / 0.22, up = since / 0.22; shade = clamp(1 - min(left, up), 0, 1); if (t >= dir.b - 1e-4) { since = 0; turnNo++; cut(dir.a, ANGLES[turnNo % 4].id); } } else { shade = 0; if (t >= dir.b - 1e-4 && going && !drag) { going = false; show(); } }
      const s = shade.toFixed(2); if (dark.style.opacity !== s) dark.style.opacity = s; if (full && !drag) place();
    }
    const place = () => { const v = (t - dir.a) / (dir.b - dir.a); const s = String(round(v * 1000)); if (scrub.value !== s) scrub.value = s; line.style.setProperty('--at', (v * 100).toFixed(1) + '%'); };
    function show() { play.innerHTML = going ? STOP : PLAY; play.setAttribute('aria-label', going ? 'Pause' : 'Play'); slowB.setAttribute('aria-pressed', String(slow)); }
    function setView(v) { angle = v; for (const b of views) b.setAttribute('aria-pressed', String(b.dataset.v === v)); }
    function toggle() { going = !going; if (going && t >= dir.b - 0.05) cut(dir.a); show(); }
    function seek(to) { t = clamp(to, dir.a, dir.b); stale = true; place(); }
    function open() {
      if (full || !cb.ready()) return false; const w = tp.range(); if (!w) return false; if (!on) { on = true; el.hidden = false; clip = null; }
      whole = director(tp, w[0], w[1]); dir = whole; full = true; going = true; slow = false; drag = false; shade = 0; bar.hidden = false; doc.body.classList.add('is-reel', 'is-film'); cb.full(true);
      line.querySelectorAll('i').forEach(e => e.remove()); for (const q of tp.notes) if (q.t >= w[0] && q.pts >= 200) { const i = doc.createElement('i'); i.title = q.name; i.style.left = `calc(9px + (100% - 18px) * ${((q.t - w[0]) / (w[1] - w[0])).toFixed(4)})`; line.appendChild(i); }
      cut(w[0], 'water'); show(); place(); return true;
    }
    watch.addEventListener('click', () => open()); play.addEventListener('click', e => { toggle(); if (e.detail) play.blur(); }); slowB.addEventListener('click', e => { slow = !slow; show(); if (e.detail) slowB.blur(); }); $('.rp-done').addEventListener('click', () => me.close());
    for (const b of views) b.addEventListener('click', e => { setView(b.dataset.v); if (e.detail) b.blur(); });
    scrub.addEventListener('input', () => { if (!full) return; drag = true; seek(dir.a + scrub.value / 1000 * (dir.b - dir.a)); }); for (const n of ['change', 'pointerup', 'pointercancel', 'blur']) scrub.addEventListener(n, () => { if (drag) { drag = false; stale = true; } });
    // While it fills the screen every key is its own, so nothing gets through to the game behind it
    win.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return; const k = String(e.key || ''), low = k.toLowerCase();
      if (!full) { if (low === 'w' && !e.repeat && !watch.hidden && open()) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
      e.stopImmediatePropagation(); if (k === 'Tab') return; const f = doc.activeElement, mine = f && f !== scrub && bar.contains(f); if (mine && (k === ' ' || k === 'Enter')) return; e.preventDefault(); if (e.repeat && !k.startsWith('Arrow')) return;
      if (k === 'Escape' || low === 'w') me.close(); else if (k === ' ' || e.code === 'Space') toggle(); else if (low === 's') { slow = !slow; show(); } else if (k === 'ArrowLeft' || k === 'ArrowRight') seek(t + (k === 'ArrowLeft' ? -1 : 1) * (going ? 1 : 0.1)); else if (k >= '1' && k <= '4') setView(ANGLES[k - 1].id); else if (low === 'v') setView(ANGLES[(ANGLES.findIndex(q => q.id === angle) + 1) % 4].id);
    }, true);
    return me;
  }

  const API = { create, tape, director, ANGLES };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).replay = API;
})(typeof window !== 'undefined' ? window : globalThis);
