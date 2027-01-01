// Spray, mist and whitewater. One flat pool, swap-remove, nothing allocated after create().
// Three kinds of water: 0 drops, that streak along the way they fly; 1 mist, soft torn wisps the wind draws out; 2 sheets, thick water that
// stretches, opens into holes and breaks up into drops. data holds STRIDE floats for each live one: x,y,z,size(m) | alpha, speed x,y,z |
// kind + its own number, age 0..1, height of the water under it, how far it is drawn out. Only the first count*STRIDE floats are valid.
(function (root) {
  const { sin, cos, abs, min, max, sqrt, round, PI } = Math;
  const TAU = PI * 2, N = 12, M = 11;
  const VX = 0, VY = 1, VZ = 2, LIFE = 3, FULL = 4, GROW = 5, A0 = 6, DRAG = 7, GRAV = 8, LONG = 9, FRAME = 10;
  const SKI = { stern: 3.7, bare: 1.75, half: 0.5 }, BOARD = { nose: 0.55, half: 0.24 };
  const LIP_R = 140, WHITE_R = 90;

  function create(maxN = 2600) {
    const Phys = root.Phys || require('../physics.js'), W = Phys.W;
    const data = new Float32Array(maxN * N), st = new Float32Array(maxN * M), acc = new Float32Array(32);
    let limit = maxN, soft = maxN * 0.85, thin = 1;      // waves stop at soft, so the ski and rider always have room; thin: fewer from the waves on slower machines
    let n = 0, frame = 0, seed = 0x2f6e2b1;
    // what fromGame remembers between frames
    let last = null, skiGap = 0, skiAir = 0, skiFall = 0, vent = 0, wet = 1, fell = false, flew = false;

    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
    const r2 = (a, b) => a + (b - a) * rnd();

    // long: how far it is drawn out, and grows by; fz: speed towards the beach of whatever it came off, so mist trails back from the wave and not from the ground
    function add(kind, x, y, z, vx, vy, vz, size, grow, life, alpha, drag, grav, long, fz) {
      if (n >= limit || !(abs(x + y + z + vx + vy + vz) < 1e7)) return;   // the second test also drops NaN
      let i = n * N; data[i] = x; data[i + 1] = y; data[i + 2] = z; data[i + 3] = size; data[i + 4] = 0; data[i + 5] = vx; data[i + 6] = vy; data[i + 7] = vz - fz;
      data[i + 8] = kind + 0.999 * rnd(); data[i + 9] = 0; data[i + 10] = -99; data[i + 11] = long;
      i = n * M; st[i] = vx; st[i + 1] = vy; st[i + 2] = vz; st[i + 3] = st[i + 4] = life;
      st[i + 5] = grow; st[i + 6] = alpha; st[i + 7] = drag; st[i + 8] = grav; st[i + 9] = long; st[i + 10] = fz;
      n++;
    }
    // drops fly like stones, many fine and a few fat; mist is stopped by the air and drifts; sheets are heavy and tear as they go
    const drop = (x, y, z, vx, vy, vz) => add(0, x, y, z, vx, vy, vz, 0.012 + 0.075 * rnd() ** 4, 0.004, r2(0.6, 1.3), r2(0.6, 0.95), 0.45, 1, 0, 0);
    const fine = (x, y, z, vx, vy, vz, drag) => add(0, x, y, z, vx, vy, vz, r2(0.010, 0.026), 0, r2(0.7, 1.7), r2(0.35, 0.75), drag, 0.45, 0, 0);
    const mist = (x, y, z, vx, vy, vz, s, long, life, a, fz) => add(1, x, y, z, vx, vy, vz, s * r2(0.6, 1.4), s * 1.2, life * r2(0.7, 1.3), a * r2(0.7, 1.3), 1.9, 0.14, long, fz);
    const sheet = (x, y, z, vx, vy, vz, s, long, life, fz) => add(2, x, y, z, vx, vy, vz, s * r2(0.55, 1.45), s * 1.1, life * r2(0.7, 1.3), r2(0.75, 1), 0.7, 0.9, long, fz);

    // turns a rate per second into a whole number of particles this frame
    function due(slot, rate, dt) {
      if (!(rate > 0)) return 0;
      const a = min(acc[slot] + rate * dt, 40), k = a | 0; acc[slot] = a - k; return k;
    }

    function step(dt, t, heightFn, wind) {
      if (!(dt > 0)) return;
      const hf = heightFn || Phys.height; dt = min(dt, 0.05); frame++; const top = 0.8 * W.high * (W.H0 + W.H1);
      let wx = 0, wy = 0, wz = -2;                  // light offshore breeze unless told otherwise
      if (wind) { if (wind.length) { wx = +wind[0] || 0; wy = +wind[1] || 0; wz = +wind[2] || 0; } else { wx = +wind.x || 0; wy = +wind.y || 0; wz = +wind.z || 0; } }
      for (let i = 0; i < n;) {
        const d = i * N, s = i * M;
        let life = st[s + LIFE] - dt, dead = life <= 0;
        if (!dead) {
          const k = st[s + DRAG] * dt, q = 1 / (1 + k);      // implicit drag: stable at any step
          const vx = st[s + VX] = (st[s + VX] + k * wx) * q;
          const vy = st[s + VY] = (st[s + VY] - 9.81 * st[s + GRAV] * dt + k * wy) * q;
          const vz = st[s + VZ] = (st[s + VZ] + k * wz) * q;
          const x = data[d] += vx * dt, z = data[d + 2] += vz * dt, y = data[d + 1] += vy * dt, kind = data[d + 8] | 0;
          // the water test is the dear part: a quarter of the drops each frame, half of the rest, and nothing that is clearly above every wave
          if (y > top) data[d + 10] = -99;
          else if (((i + frame) & (kind ? 1 : 3)) === 0 || kind && data[d + 9] === 0) {
            const h = data[d + 10] = hf(x, z, t);
            if (y < h) {
              if (kind) { data[d + 1] = h; st[s + VY] = max(vy, 0); life = min(life, 0.25); }   // it melts into the surface
              else dead = y < h - 0.02 || vy < 0;
            }
          }
          if (!dead) {
            const f = st[s + FULL], u = life / f;
            st[s + LIFE] = life; data[d + 5] = vx; data[d + 6] = vy; data[d + 7] = vz - st[s + FRAME]; data[d + 3] += st[s + GROW] * dt; data[d + 9] = 1 - u;
            data[d + 4] = st[s + A0] * (kind === 2 ? min(1, 3.5 * u) : u * (2 - u)) * min(1, (f - life) * (kind === 1 ? 7 : 40));
            if (kind) { data[d + 11] = st[s + LONG] * (1 + 0.8 * (1 - u)); if (kind === 2 && u < 0.7 && n < soft && rnd() < dt * 9) fine(x, y, z, vx * r2(0.8, 1.15) + r2(-0.4, 0.4), vy + r2(-0.4, 0.5), vz * r2(0.8, 1.15) + r2(-0.4, 0.4), 0.5); }      // a tearing sheet sheds drops along its way
          }
        }
        if (dead) {
          n--;
          if (i < n) { const e = n * N, o = n * M; for (let j = 0; j < N; j++) data[d + j] = data[e + j]; for (let j = 0; j < M; j++) st[s + j] = st[o + j]; }
        } else i++;
      }
    }

    // A crown of water: a ring of sheets leaning out, a column up the middle, drops off the rim, and mist left hanging. power 1 is a good hard slap, 3 a big wipeout.
    function burst(x, y, z, power, vx, vy, vz) {
      const p = min(max(power || 0, 0), 4); if (!p) return;
      vx = vx || 0; vy = vy || 0; vz = vz || 0;
      const up = sqrt(p), ring = round(8 + 9 * p), col = round(3 + 4 * p), c = round(16 + 44 * p), m = round(2 + 5 * p), a0 = rnd() * TAU;
      for (let i = 0; i < ring; i++) {
        const a = a0 + (i + r2(-0.4, 0.4)) / ring * TAU, tall = 0.75 + 0.35 * sin(3 * a + a0) * r2(0.6, 1), o = r2(1.0, 2.1) * up, ca = cos(a), sa = sin(a), q = r2(0.12, 0.3) * up;
        sheet(x + ca * q, y + 0.05, z + sa * q, vx + ca * o, vy + r2(1.9, 3.7) * up * tall, vz + sa * o, 0.15 * up, 1.1, 0.55 + 0.12 * p, 0);
      }
      for (let i = 0; i < col; i++) sheet(x + r2(-0.15, 0.15) * up, y + 0.05, z + r2(-0.15, 0.15) * up, vx + r2(-0.6, 0.6), vy + r2(2.6, 5.0) * up, vz + r2(-0.6, 0.6), 0.13 * up, 1.6, 0.6 + 0.12 * p, 0);
      for (let i = 0; i < c; i++) {
        const a = rnd() * TAU, o = r2(0.5, 3.0) * up, ca = cos(a), sa = sin(a), q = r2(0.05, 0.35) * up;
        drop(x + ca * q, y + 0.04, z + sa * q, vx + ca * o, vy + r2(1.2, 5.0) * up, vz + sa * o);
      }
      for (let i = 0; i < m; i++) {
        const a = rnd() * TAU, o = r2(0.3, 1.3) * up;
        mist(x, y + 0.2, z, vx * 0.7 + cos(a) * o, vy + r2(0.8, 3.2) * up, vz * 0.7 + sin(a) * o, 0.30 * up, 0.6, 1.3, 0.34, 0);
      }
    }

    function fromSki(k, t, dt, stern) {      // stern: metres back to the end of the sled, or of the ski when there is none
      const s = sin(k.psi), c = cos(k.psi), V = k.V, h = Phys.height(k.x, k.z, t), gap = k.y - h;
      const wetK = 1 - k.air, sp = min(V / 9, 1.4);                  // right = (-c, 0, s)
      // landing after air
      if (gap > 0.15) { skiAir += dt; skiFall = min(skiFall, (gap - skiGap) / dt); }
      else {
        if (skiAir > 0.1 && gap < 0.06) burst(k.x + s * 0.9, h, k.z + c * 0.9, min(0.4 - skiFall * 0.45, 2.6), k.vx * 0.7, 0.3, k.vz * 0.7);
        if (gap < 0.06) { skiAir = 0; skiFall = 0; }
      }
      skiGap = gap;
      // rooster tail: the jet, thrown up and back, swinging with the nozzle. It comes in gulps, which is what draws the streaks in it
      const jx = k.x - s * stern, jz = k.z - c * stern, jh = Phys.height(jx, jz, t);
      const jet = min(1, max(k.thr, 0) * 2) * (0.25 + sp) * wetK;    // cruising is only a third throttle
      const gulp = 0.80 + 0.22 * sin(t * 31) * sin(t * 13.7) + 0.10 * sin(t * 57), b0 = (2 + 5 * k.thr) * gulp, up0 = (1.7 + 4.2 * min(sp, 1) * max(k.thr, 0)) * gulp;
      for (let i = due(0, 150 * jet, dt); i > 0; i--) {
        const q = sqrt(rnd()), b = b0 * (1.15 - 0.45 * q), side = k.st * b * 0.45 + r2(-0.75, 0.75) * (1.25 - q), f = rnd() * dt;
        drop(jx - k.vx * f, jh + 0.08, jz - k.vz * f, k.vx * 0.75 - s * b - c * side, up0 * q * r2(0.9, 1.15), k.vz * 0.75 - c * b + s * side);
      }
      for (let i = due(1, 70 * jet, dt); i > 0; i--) {
        const q = rnd() ** 0.7, b = b0 * (1.1 - 0.4 * q), side = k.st * b * 0.45 + r2(-0.4, 0.4), f = rnd() * dt;
        sheet(jx - k.vx * f, jh + 0.05, jz - k.vz * f, k.vx * 0.75 - s * b - c * side, up0 * q, k.vz * 0.75 - c * b + s * side, 0.085 + 0.05 * sp, 1.7, 0.62, 0);
      }
      for (let i = due(28, 13 * jet, dt); i > 0; i--)
        mist(jx - s * 0.6, jh + 0.3, jz - c * 0.6, k.vx * 0.45 - s * 2 + r2(-0.6, 0.6), r2(1.2, 3), k.vz * 0.45 - c * 2 + r2(-0.6, 0.6), 0.30, 1, 1.3, 0.20, 0);
      // side sheets off the chines; the outside of a turn throws far more
      const turn = min(abs(k.rate) * V / 5, 1.6), out = k.rate > 0 ? -1 : 1;           // +1 = right side
      for (let e = 0; e < 2; e++) {
        const sd = e ? 1 : -1, amt = (max(0, V - 1.8) / 7 * 0.7 + (sd === out ? turn : -0.3 * turn)) * wetK, hard = sd === out ? turn : 0;
        for (let i = due(2 + e, 150 * amt, dt); i > 0; i--) {
          const a = r2(-0.5, 0.9), f0 = rnd() * dt, px = k.x + s * a - c * sd * SKI.half - k.vx * f0, pz = k.z + c * a + s * sd * SKI.half - k.vz * f0;
          const o = sd * r2(0.8, 1.6 + 0.22 * V + 2 * hard), f = r2(0.45, 0.85), kind = rnd();
          const vx = k.vx * f - c * o, vz = k.vz * f + s * o, y = Phys.height(px, pz, t) + 0.05;
          if (kind < 0.05) mist(px, y + 0.1, pz, vx * 0.8, r2(0.5, 1.4), vz * 0.8, 0.22, 1, 1, 0.16, 0);
          else if (kind < 0.36) sheet(px, y, pz, vx, r2(0.6, 1.2 + 0.09 * V + 0.8 * hard), vz, 0.07 + 0.05 * hard, 1.8, 0.45, 0);
          else drop(px, y, pz, vx, r2(0.7, 1.7 + 0.12 * V + 0.9 * hard), vz);
        }
      }
    }

    function fromRider(r, t, dt) {
      const s = sin(r.psi), c = cos(r.psi), V = r.V;
      // board touching
      if (r.wet > 0 && V > 1.2) {
        if (wet <= 0 && r.clrv < -0.35) burst(r.x + s * 0.3, r.y, r.z + c * 0.3, min(-r.clrv * 0.4, 1.2), r.vx * 0.7, 0, r.vz * 0.7);
        for (let i = due(4, r.wet * min(V, 9) * 18, dt); i > 0; i--) {
          const sd = rnd() < 0.5 ? -1 : 1, a = r2(-0.2, BOARD.nose), px = r.x + s * a - c * sd * BOARD.half, pz = r.z + c * a + s * sd * BOARD.half;
          const o = sd * r2(0.4, 1 + 0.25 * V), y = Phys.height(px, pz, t) + 0.03;
          if (rnd() < 0.25) sheet(px, y, pz, r.vx * 0.6 - c * o, r2(0.4, 0.9 + 0.12 * V), r.vz * 0.6 + s * o, 0.05, 1.6, 0.4, 0);
          else drop(px, y, pz, r.vx * 0.6 - c * o, r2(0.5, 1.2 + 0.2 * V), r.vz * 0.6 + s * o);
        }
      }
      wet = r.wet;
      // where the mast cuts the surface: down from the deck along the mast
      if (r.clr > 0.02 && r.dep > 0) {
        const cf = cos(r.ph), ct = cos(r.th), l = min(r.clr / max(0.3, cf * ct), Phys.F.MAST);
        const ux = -cf * sin(r.th) * s - sin(r.ph) * c, uz = -cf * sin(r.th) * c + sin(r.ph) * s;
        const px = r.x - ux * l, pz = r.z - uz * l, h = Phys.height(px, pz, t) + 0.02;
        const shallow = min(max((0.3 - r.dep) / 0.3, 0), 1), work = 0.35 + 1.6 * min(abs(r.ph), 0.9) + 1.8 * shallow;
        if (r.vent > 0 && vent <= 0) burst(px, h, pz, 0.5, r.vx * 0.55, 0, r.vz * 0.55);
        const v = max(0, V - 1.5);
        // a hard turn throws a sheet of water to the outside of the turn, fanned back along the track; more of it when the high wingtip comes out
        const out = r.ph > 0 ? 1 : -1, tip = min(max((Phys.F.SPAN / 2 * abs(sin(r.ph)) - r.dep + 0.10) / 0.2, 0), 1), dig = min(max((abs(r.ph) - 0.3) / 0.45, 0), 1) * min(max((V - 5) / 5, 0), 1);
        for (let i = due(6, (90 + 60 * tip) * dig, dt); i > 0; i--) {
          const fr = rnd(), o = -out * r2(0.8, 1.2 + 3.2 * dig), f = r2(0.35, 0.8), up = r2(0.8, 1.6 + 2.0 * dig), b = r2(0, 0.35), w = tip * 0.4 * out * rnd(), x = px - s * b + c * w - r.vx * dt * fr, z = pz - c * b - s * w - r.vz * dt * fr, kind = rnd();
          if (kind < 0.07) mist(x, h + 0.05, z, r.vx * f - c * o, up * 0.7, r.vz * f + s * o, 0.18, 1.2, 0.9, 0.18, 0);
          else if (kind < 0.42) sheet(x, h, z, r.vx * f - c * o, up, r.vz * f + s * o, 0.06 + 0.05 * dig, 1.8, 0.45, 0);
          else drop(x, h, z, r.vx * f - c * o, up * 1.15, r.vz * f + s * o);
        }
        for (let i = due(5, 11 * v * work, dt); i > 0; i--) {
          const o = r2(-0.5, 0.5) * (1 + work), f = r2(0.35, 0.7), fr = rnd() * dt, x = px - r.vx * fr, z = pz - r.vz * fr;
          if (rnd() < 0.22) sheet(x, h, z, r.vx * f - c * o, r2(0.3, 0.6 + 0.4 * work), r.vz * f + s * o, 0.028 + 0.018 * work, 1.8, 0.3, 0);
          else fine(x, h, z, r.vx * f - c * o, r2(0.4, 0.9 + 0.7 * work), r.vz * f + s * o, 1);
        }
      }
      vent = r.vent;
    }

    // Spray that belongs to the breaking wave: the lip shedding sheets and beads as it falls, the explosion where it lands, spindrift the offshore wind
    // rips off the crest and lays back over the wave, lumps thrown about in the whitewater, and now and then a hollow wave spits its trapped air out of the tube.
    const spit = [0, 0, 0, 0];
    function fromWaves(px, pz, t, dt) {
      const k = W.k, s0 = Phys.parts(px, pz, t).s, X0 = 0, rk = sqrt(k), far = LIP_R * k, near = WHITE_R * k, C = W.C;
      for (let w = 0; w < 2; w++) {
        const zc = pz - s0 + (w ? (s0 > 0 ? W.L : -W.L) : 0), dz = zc - pz, id = Phys.waveId(zc, t), xc = X0 + Phys.OFF[id];
        for (let e = 0; e < 2; e++) {
          const sd = e ? 1 : -1, V = (W.both || sd < 0 ? W.PEEL : W.PEEL2) * Phys.FAST[id], slot = 7 + (w * 2 + e) * 5, f = Phys.parts(xc + sd, zc, t);
          if (f.zp < W.B0 || f.zp > 305 * k) continue;
          const edge = min(max(f.zp - W.B0, 0), 445 * k) / C * V, dx = xc + sd * edge - px, dist = sqrt(dx * dx + dz * dz), room = n < soft ? thin : 0;
          const at = d => Phys.parts(xc + sd * max(0, edge + d), zc, t);
          if (dist < far) {
            const m = at(-0.4 * V), H = m.H, T = m.T, amt = m.br * min(1, (far - dist) / (60 * k)) * room, L = Phys.reach(m), out = L / T, g = sqrt(H), q0 = Phys.parts(xc + sd * edge, zc, t).s;       // q0: the crest is never quite straight
            for (let i = due(slot, 120 * amt, dt); i > 0; i--) {                                          // off the edge of the lip as it falls
              const a = r2(0.05, 1.2), u = min(a, 1), x = xc + sd * max(0, edge - a * T * V), z = zc - q0 + L * u + r2(-0.2, 0.3) * rk, y = max(H * (1 - 0.93 * u * u) + r2(-0.1, 0.25) * rk, 0.2), vx = sd * r2(-0.5, 1.2), vy = -u * g * 1.7;
              if (rnd() < 0.28) sheet(x, y, z, vx, vy + r2(-0.3, 1.0) * rk, C + out * r2(0.75, 1.1), 0.045 * H, 1.2, 0.6, C);
              else add(0, x, y, z, vx, vy + r2(-0.4, 2.4) * rk, C + out * r2(0.5, 1.25), (0.012 + 0.07 * rnd() ** 3) * rk, 0.005, r2(0.5, 1.2), r2(0.6, 0.95), 0.6, 1, 0, 0);
            }
            for (let i = due(slot + 1, 180 * amt, dt); i > 0; i--) {                                      // where it lands
              const a = r2(0.95, max(1.3, m.q2 + 0.7)), x = xc + sd * max(0, edge - a * T * V), z = zc - q0 + L * r2(0.95, 1.35), h = Phys.height(x, z, t), kind = rnd(), jump = rnd() * rnd();
              if (kind < 0.45) add(0, x, h + 0.1, z, sd * r2(-1, 2), g * (0.8 + 3.0 * jump), C + out * r2(0.1, 0.9), (0.012 + 0.07 * rnd() ** 3) * rk, 0.004, r2(0.6, 1.4), r2(0.6, 0.95), 0.45, 1, 0, 0);
              else if (kind < 0.84) sheet(x, h + 0.1, z, sd * r2(-0.6, 1.2), g * (0.8 + 2.8 * jump), C + out * r2(0.1, 0.7), 0.075 * H, 0.9, 0.35 * T + 0.5, C);
              else mist(x, h + 0.4 * rk, z, sd * r2(-0.5, 1), g * r2(0.6, 1.8), C * r2(0.8, 1.1), 0.11 * H, 0.6, 1.5, 0.34, C);
            }
            // off the crest, from the wall that is about to go to well behind the break: fine water and torn wisps, left behind as the wave runs on
            for (let i = due(slot + 2, 180 * amt, dt); i > 0; i--) {
              const a = r2(-9 * k, 3.2 * T * V), q = at(-a); if (a < 0 && rnd() > q.e * q.e) continue;
              const x = xc + sd * max(0, edge - a), z = zc - q.s + r2(-0.6, 0.5) * rk, y = q.H * r2(0.98, 1.05), kind = rnd(), vx = sd * r2(0, 1.6), vz = C * r2(0.55, 0.95);
              if (kind < 0.50) add(0, x, y, z, vx, r2(1.2, 4.6) * rk, vz, r2(0.010, 0.030) * rk, 0, r2(0.8, 2.0), r2(0.35, 0.8), 1.5, 0.42, 0, 0);
              else if (kind < 0.60) sheet(x, y, z, vx, r2(1.0, 3.0) * rk, vz, 0.035 * H, 1.6, 0.55, C);
              else mist(x, y + 0.1 * rk, z, vx, r2(1.0, 3.6) * rk, vz, 0.095 * q.H, 1.7, 1.9, 0.40, C);
            }
            const c = w * 2 + e; spit[c] = max(-1, spit[c] - dt); if (spit[c] <= -1 && m.hol > 0.5 && m.br > 0.9 && rnd() < dt * 0.3) spit[c] = 0.7;
            if (spit[c] > 0) for (let i = due(slot + 3, 190 * amt, dt); i > 0; i--) {                     // the spit
              const a = r2(0.5, 1.1) * T * V, x = xc + sd * max(0, edge - a), b = r2(0.2, 0.75), z = zc - q0 + L * r2(0.3, 0.8), vx = sd * (V + r2(6, 14) * rk);
              if (rnd() < 0.45) fine(x, H * b, z, vx * 1.2, r2(-0.3, 1.6), C + r2(-0.8, 2.5), 0.9);
              else add(1, x, H * b, z, vx, r2(-0.3, 1.2), C + r2(-0.5, 2.5), r2(0.18, 0.40) * rk, 1.0 * rk, r2(0.5, 1.1), r2(0.16, 0.34), 0.9, 0.12, 1.6, C);
            }
          }
          const hw = near * near - dz * dz; if (hw <= 0 || !room) continue;                               // whitewater close enough to see
          const half = sqrt(hw), hi = edge - 1.2 * V, a0 = max(0, sd * (px - xc) - half), a1 = min(hi, sd * (px - xc) + half); if (a1 <= a0) continue;
          for (let i = due(slot + 4, min((a1 - a0) * 3 / k, 140) * thin, dt); i > 0; i--) {
            const a = r2(a0, a1), q = at(a - edge); if (rnd() > q.c * (1 - 0.6 * q.old)) continue; const x = xc + sd * a, z = zc - q.s + r2(-0.3, 1.15) * q.H, y = Phys.height(x, z, t), kind = rnd(), jump = rnd() * rnd();
            if (kind < 0.55) drop(x, y + 0.15, z, r2(-1, 1), (1 + 4 * jump) * rk, C + r2(-0.5, 2.5));
            else if (kind < 0.85) sheet(x, y + 0.05, z, r2(-0.7, 0.7), (0.9 + 3.4 * jump) * rk, C * r2(0.9, 1.2), 0.17 * rk, 0.9, 0.65, C);
            else mist(x, y + 0.3 * rk, z, r2(-0.6, 0.6), r2(0.8, 2.4) * rk, C * r2(0.7, 1.0), 0.40 * rk, 1, 1.5, 0.18, C);
          }
        }
      }
    }

    function fromGame(g, dt) {
      if (!g || !g.ski || !g.rider || !(dt > 0)) return;
      dt = min(dt, 0.05); const k = g.ski, r = g.rider, t = g.t;
      if (g !== last) { last = g; n = 0; acc.fill(0); skiGap = k.y - Phys.height(k.x, k.z, t); skiAir = skiFall = 0; vent = r.vent; wet = r.wet; fell = g.mode === 'down'; flew = false; }
      fromSki(k, t, dt, g.mode === 'solo' ? SKI.bare : SKI.stern);
      if (r.air && !flew) { flew = true; burst(r.x, Phys.height(r.x, r.z, t), r.z, 0.9, r.vx * 0.55, 0.6, r.vz * 0.55); }
      else if (!r.air && flew) { flew = false; if (r.land) burst(r.x, Phys.height(r.x, r.z, t), r.z, 0.9 + 1.4 * min(max(+r.land.hit || 0.45, 0), 1), r.vx * 0.6, 0, r.vz * 0.6); }      // hit, 0 to 1: how hard, if the physics says so
      if (r.air) { vent = 1; if (rnd() < dt * 40) fine(r.x, r.y - 0.5, r.z, r.vx * 0.85, r.vy * 0.5, r.vz * 0.85, 0.8); }     // drips off the foil
      else if (g.mode === 'rescue' || g.mode === 'solo') fell = true;
      else if (g.mode !== 'down') { fromRider(r, t, dt); fell = false; }
      else if (!fell) { fell = true; burst(r.x, Phys.height(r.x, r.z, t), r.z, min(0.7 + r.V * 0.24, 3.6), r.vx * 0.4, 0, r.vz * 0.4); }
      fromWaves(r.x, r.z, t, dt);
    }

    return { data, max: maxN, stride: N, get count() { return n; }, step, burst, fromGame, clear() { n = 0; acc.fill(0); last = null; },
      set limit(v) { limit = min(max(v | 0, 100), maxN); soft = limit * 0.85; thin = 0.4 + 0.6 * min(1, limit / 1600); if (n > limit) n = limit; }, get limit() { return limit; } };      // follows the quality ladder
  }

  // How they are drawn: one flat card each, turned and drawn out along the way it flies. Light is worked out once per corner.
  const vs = `layout(location=0) in vec4 aD; layout(location=1) in vec4 aV; layout(location=2) in vec4 aK; uniform mat4 uVP; uniform float uPx,uH,uT; uniform vec3 uEyeV,uCam,uSun,uSunC; out vec3 Q; out float Wf; flat out vec4 S; flat out vec4 C;
    void main(){ float kind=floor(aK.x), sd=fract(aK.x), soft=step(0.5,kind); gl_Position=vec4(2.0,2.0,2.0,1.0); Q=vec3(0.0); Wf=1.0; S=vec4(0.0); C=vec4(0.0);
      vec3 e=uCam-aD.xyz; float D=length(e); e/=D; vec4 h=uVP*vec4(aD.xyz,1.0), p=uVP*vec4(aD.xyz+soft*e*min(aD.w*0.5,D*0.3),1.0); if(p.w<0.35) return;
      float a=aV.x*smoothstep(0.35,1.6,p.w)*(1.0-soft*smoothstep(0.035,0.10,aD.w/p.w)); if(a<0.008) return;
      vec2 px=vec2(length(vec3(uVP[0][1],uVP[1][1],uVP[2][1]))/length(vec3(uVP[0][0],uVP[1][0],uVP[2][0])),1.0)*uH*0.5;
      vec3 v=aV.yzw-(1.0-soft)*uEyeV; vec4 g=uVP*vec4(aD.xyz+v*0.012,1.0); vec2 k=g.w>0.1?(g.xy/g.w-h.xy/h.w)*px:vec2(0.0); float l=length(k), an=sd*40.0;
      vec2 ax=l>0.4?k/l:vec2(cos(an),sin(an)), sz=vec2(0.0); float m=uPx*0.5/p.w, z=aD.w*m;                       // half its width in pixels
      if(kind<0.5){ float zz=clamp(z,0.62,uPx*0.0021); a*=clamp(z/0.62,0.3,1.0); sz=vec2(zz+min(l*0.5,zz*5.0),zz); a*=mix(1.0,zz/sz.x,0.55); }      // drops smear along the way they fly
      else { float f=min(l/max(length(v)*0.012*m,0.01),1.0); sz=vec2(z*(1.0+aK.w*f),z*mix(1.0,0.82,f)); }
      vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.0-1.0, u=vec2(-ax.y,ax.x), o=ax*c.x*sz.x+u*c.y*sz.y; float r=sz.x/sz.y;
      vec2 sl=vec2(dot(vec3(uVP[0][0],uVP[1][0],uVP[2][0]),uSun)*px.x/px.y,dot(vec3(uVP[0][1],uVP[1][1],uVP[2][1]),uSun))/length(vec3(uVP[0][1],uVP[1][1],uVP[2][1]))+vec2(0.0,0.35);                     // where the sun stands on screen: that side of each lump is the bright one
      gl_Position=p+vec4(o/px*p.w,0.0,0.0); Q=vec3(c.x*r,c.y,dot(ax*c.x*0.8+u*c.y,sl)); Wf=soft>0.5?(aD.y+o.y/m-aK.z)/(aD.w*0.8):1.0; S=vec4(r,kind,sd,aK.y);
      float s1=aD.y+uSun.y*3.0*WK-waveH(aD.xz+uSun.xz*3.0*WK,uT), s2=aD.y+uSun.y*9.0*WK-waveH(aD.xz+uSun.xz*9.0*WK,uT), sh=smoothstep(-0.6*WK,0.5*WK,min(s1,s2)), b=max(dot(-e,uSun),0.0); b*=b; b*=b*b;      // the wave shades it; looking into the sun it lights up
      C=vec4(vec3(0.74,0.765,0.785)*(skyAmb(0.7)*1.05+uSunC*sh*(kind<0.5?0.30+1.3*b:kind<1.5?0.30+0.95*b:0.29+0.45*b)),a); }`;
  const fs = `uniform sampler2D uFoam; in vec3 Q; in float Wf; flat in vec4 S; flat in vec4 C; out vec4 o;
    void main(){ float r=S.x, a, l=0.95+0.16*Q.z;
      if(S.y<0.5){ float x=max(abs(Q.x)-r+1.0,0.0), y=Q.y/mix(0.55,1.0,0.5+0.5*Q.x/r), d=x*x+y*y; if(d>1.0) discard; a=C.a*(1.0-d*d); }
      else { vec2 n=vec2(Q.x/r,Q.y); float d=dot(n,n); if(d>1.0) discard; float s=S.z*61.0; vec2 u=vec2(Q.x/sqrt(r)*0.11,Q.y*0.15)+vec2(fract(s*0.37),fract(s*0.73)); vec4 t0=texture(uFoam,u), t1=texture(uFoam,u*2.7+0.4);
        if(S.y<1.5){ float t=0.55*t0.b+0.25*t0.a+0.20*t1.b; a=C.a*(1.0-d)*(1.0-d)*1.5*smoothstep(0.30+0.10*S.w,0.62+0.10*S.w,t+0.08*(1.0-d)); l*=0.90+0.25*t; }                // mist: torn wisps, thin at the edges
        else { float t=0.52*t0.r+0.48*t1.r, th=mix(0.10,0.60,sqrt(S.w))+0.42*d*d; a=C.a*smoothstep(th,th+0.22,t)*smoothstep(0.0,0.30,1.0-d); l*=(0.60+0.52*smoothstep(0.36,0.74,0.6*t1.g+0.4*t0.g))*(0.86+0.20*fract(s*1.7)); }       // sheets: solid at first, then holes, then threads
        a*=smoothstep(0.0,1.0,Wf); }
      if(a<0.004) discard; o=vec4(C.rgb*l,a); }`;

  const API = { create, vs, fs, STRIDE: N };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).particles = API;
})(typeof window !== 'undefined' ? window : globalThis);
