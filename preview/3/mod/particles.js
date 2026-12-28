// Spray, mist and whitewater. One flat pool, swap-remove, nothing allocated after create().
// data holds x,y,z,size(m),alpha and speed x,y,z for each live particle; only the first count*8 floats are valid.
(function (root) {
  const { sin, cos, abs, min, max, sqrt, round, PI } = Math;
  const TAU = PI * 2, N = 8, M = 10;
  const VX = 0, VY = 1, VZ = 2, LIFE = 3, FULL = 4, GROW = 5, A0 = 6, DRAG = 7, GRAV = 8, SOFT = 9;
  const SKI = { stern: 3.7, half: 0.5 }, BOARD = { nose: 0.55, half: 0.24 };
  const LIP_R = 140, WHITE_R = 90;

  function create(maxN = 2600) {
    const Phys = root.Phys || require('../physics.js'), W = Phys.W;
    const data = new Float32Array(maxN * N), st = new Float32Array(maxN * M), acc = new Float32Array(32);
    const soft = maxN * 0.85;                       // waves stop here, so the ski and rider always have room
    let n = 0, frame = 0, seed = 0x2f6e2b1;
    // what fromGame remembers between frames
    let last = null, skiGap = 0, skiAir = 0, skiFall = 0, vent = 0, wet = 1, fell = false, flew = false;

    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
    const r2 = (a, b) => a + (b - a) * rnd();

    function add(x, y, z, vx, vy, vz, size, grow, life, alpha, drag, grav, isSoft) {
      if (n >= maxN || !(abs(x + y + z + vx + vy + vz) < 1e7)) return;   // the second test also drops NaN
      let i = n * N; data[i] = x; data[i + 1] = y; data[i + 2] = z; data[i + 3] = size; data[i + 4] = 0; data[i + 5] = vx; data[i + 6] = vy; data[i + 7] = vz;
      i = n * M; st[i] = vx; st[i + 1] = vy; st[i + 2] = vz; st[i + 3] = st[i + 4] = life;
      st[i + 5] = grow; st[i + 6] = alpha; st[i + 7] = drag; st[i + 8] = grav; st[i + 9] = isSoft;
      n++;
    }
    // droplets fly like stones, mist is stopped by the air and drifts, puffs churn along on the foam
    const drop = (x, y, z, vx, vy, vz) => add(x, y, z, vx, vy, vz, 0.014 + 0.095 * rnd() ** 3.2, 0.012, r2(0.6, 1.3), r2(0.6, 0.95), 0.45, 1, 0);      // many fine, a few fat
    const mist = (x, y, z, vx, vy, vz, s) => add(x, y, z, vx, vy, vz, s * r2(0.7, 1.3), s * 1.3, r2(0.7, 1.4), r2(0.12, 0.26), 2.2, 0.22, 1);
    const puff = (x, y, z, vx, vy, vz, s) => add(x, y, z, vx, vy, vz, s * r2(0.7, 1.3), s * 0.7, r2(0.7, 1.5), r2(0.3, 0.55), 0.35, 0.5, 1);

    // turns a rate per second into a whole number of particles this frame
    function due(slot, rate, dt) {
      if (!(rate > 0)) return 0;
      const a = min(acc[slot] + rate * dt, 40), k = a | 0; acc[slot] = a - k; return k;
    }

    function step(dt, t, heightFn, wind) {
      if (!(dt > 0)) return;
      const hf = heightFn || Phys.height; dt = min(dt, 0.05); frame++;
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
          const x = data[d] += vx * dt, z = data[d + 2] += vz * dt; let y = data[d + 1] += vy * dt;
          // the water test is the dear part: half the pool each frame, and nothing that is clearly above every wave
          if (y < 0.72 * (W.H0 + W.H1) && ((i + frame) & 1)) {
            const h = hf(x, z, t);
            if (y < h) {
              if (st[s + SOFT]) { data[d + 1] = h; st[s + VY] = max(vy, 0); life = min(life, 0.2); }   // foam melts into the surface
              else dead = y < h - 0.02 || vy < 0;
            }
          }
          if (!dead) {
            const f = st[s + FULL], u = life / f;
            st[s + LIFE] = life; data[d + 5] = vx; data[d + 6] = vy; data[d + 7] = vz; data[d + 3] += st[s + GROW] * dt;
            data[d + 4] = st[s + A0] * u * (2 - u) * min(1, (f - life) * (st[s + SOFT] ? 9 : 40));
          }
        }
        if (dead) {
          n--;
          if (i < n) { const e = n * N, o = n * M; for (let j = 0; j < N; j++) data[d + j] = data[e + j]; for (let j = 0; j < M; j++) st[s + j] = st[o + j]; }
        } else i++;
      }
    }

    // A crown of water. power 1 is a good hard slap, 3 a big wipeout.
    function burst(x, y, z, power, vx, vy, vz) {
      const p = min(max(power || 0, 0), 4); if (!p) return;
      vx = vx || 0; vy = vy || 0; vz = vz || 0;
      const up = sqrt(p), c = round(14 + 50 * p), m = round(4 + 12 * p);
      for (let i = 0; i < c; i++) {
        const a = rnd() * TAU, o = r2(0.6, 2.6) * up, ca = cos(a), sa = sin(a), q = r2(0.05, 0.35) * up;
        drop(x + ca * q, y + 0.04, z + sa * q, vx + ca * o, vy + r2(1.2, 4.2) * up, vz + sa * o);
      }
      for (let i = 0; i < m; i++) {
        const a = rnd() * TAU, o = r2(0.3, 1.5) * up;
        mist(x, y + 0.1, z, vx * 0.7 + cos(a) * o, vy + r2(0.6, 2) * up, vz * 0.7 + sin(a) * o, 0.22 * up);
      }
    }

    function fromSki(k, t, dt) {
      const s = sin(k.psi), c = cos(k.psi), V = k.V, h = Phys.height(k.x, k.z, t), gap = k.y - h;
      const wetK = 1 - k.air, sp = min(V / 9, 1.4);                  // right = (-c, 0, s)
      // landing after air
      if (gap > 0.15) { skiAir += dt; skiFall = min(skiFall, (gap - skiGap) / dt); }
      else {
        if (skiAir > 0.1 && gap < 0.06) burst(k.x + s * 0.9, h, k.z + c * 0.9, min(0.4 - skiFall * 0.45, 2.6), k.vx * 0.7, 0.3, k.vz * 0.7);
        if (gap < 0.06) { skiAir = 0; skiFall = 0; }
      }
      skiGap = gap;
      // rooster tail: the jet, thrown up and back, swinging with the nozzle
      const jx = k.x - s * SKI.stern, jz = k.z - c * SKI.stern, jh = Phys.height(jx, jz, t);
      const jet = min(1, k.thr * 2) * (0.25 + sp) * wetK;   // cruising is only a third throttle
      for (let i = due(0, 170 * jet, dt); i > 0; i--) {
        const b = (2 + 5 * k.thr) * r2(0.5, 1.1), side = k.st * b * 0.45 + r2(-0.7, 0.7), f = rnd() * dt;
        drop(jx - k.vx * f, jh + 0.08, jz - k.vz * f, k.vx * 0.75 - s * b - c * side, r2(1.5, 3 + 3.6 * min(sp, 1) * k.thr), k.vz * 0.75 - c * b + s * side);
      }
      for (let i = due(1, 45 * jet, dt); i > 0; i--)
        mist(jx, jh + 0.15, jz, k.vx * 0.5 - s * 2 + r2(-0.6, 0.6), r2(0.8, 2.4), k.vz * 0.5 - c * 2 + r2(-0.6, 0.6), 0.28);
      // side sheets off the chines; the outside of a turn throws far more
      const turn = min(abs(k.rate) * V / 5, 1.6), out = k.rate > 0 ? -1 : 1;           // +1 = right side
      for (let e = 0; e < 2; e++) {
        const sd = e ? 1 : -1, amt = (max(0, V - 1.8) / 7 * 0.7 + (sd === out ? turn : -0.3 * turn)) * wetK;
        for (let i = due(2 + e, 200 * amt, dt); i > 0; i--) {
          const a = r2(-0.5, 0.9), px = k.x + s * a - c * sd * SKI.half, pz = k.z + c * a + s * sd * SKI.half;
          const o = sd * r2(0.8, 1.6 + 0.22 * V + (sd === out ? 2 * turn : 0)), f = r2(0.45, 0.85);
          const vx = k.vx * f - c * o, vz = k.vz * f + s * o, y = Phys.height(px, pz, t) + 0.05;
          if (rnd() < 0.14) mist(px, y, pz, vx * 0.8, r2(0.5, 1.4), vz * 0.8, 0.2);
          else drop(px, y, pz, vx, r2(0.7, 1.7 + 0.12 * V + 0.9 * (sd === out ? turn : 0)), vz);
        }
      }
    }

    function fromRider(r, t, dt) {
      const s = sin(r.psi), c = cos(r.psi), V = r.V;
      // board touching
      if (r.wet > 0 && V > 1.2) {
        if (wet <= 0 && r.clrv < -0.35) burst(r.x + s * 0.3, r.y, r.z + c * 0.3, min(-r.clrv * 0.4, 1.2), r.vx * 0.7, 0, r.vz * 0.7);
        for (let i = due(4, r.wet * min(V, 9) * 20, dt); i > 0; i--) {
          const sd = rnd() < 0.5 ? -1 : 1, a = r2(-0.2, BOARD.nose), px = r.x + s * a - c * sd * BOARD.half, pz = r.z + c * a + s * sd * BOARD.half;
          const o = sd * r2(0.4, 1 + 0.25 * V), y = Phys.height(px, pz, t) + 0.03;
          drop(px, y, pz, r.vx * 0.6 - c * o, r2(0.5, 1.2 + 0.2 * V), r.vz * 0.6 + s * o);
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
        // a hard turn throws a sheet of water to the outside of the turn, fanned back along the track
        const dig = min(max((abs(r.ph) - 0.3) / 0.45, 0), 1) * min(max((V - 5) / 5, 0), 1), out = r.ph > 0 ? 1 : -1;
        for (let i = due(6, 150 * dig, dt); i > 0; i--) {
          const o = -out * r2(0.8, 1 + 3.2 * dig), f = r2(0.35, 0.8), up = r2(0.8, 1.4 + 1.9 * dig), b = r2(0, 0.35);
          if (rnd() < 0.3) mist(px - s * b, h, pz - c * b, r.vx * f - c * o, up * 0.7, r.vz * f + s * o, 0.16);
          else add(px - s * b, h, pz - c * b, r.vx * f - c * o, up, r.vz * f + s * o, r2(0.02, 0.06), 0.03, r2(0.4, 0.9), r2(0.6, 0.95), 0.6, 1, 0);
        }
        for (let i = due(5, 13 * v * work, dt); i > 0; i--) {
          const o = r2(-0.5, 0.5) * (1 + work), f = r2(0.35, 0.7);
          if (rnd() < 0.4) mist(px, h, pz, r.vx * f - c * o, r2(0.2, 0.7), r.vz * f + s * o, 0.07 + 0.05 * work);
          else add(px, h, pz, r.vx * f - c * o, r2(0.4, 0.9 + 0.7 * work), r.vz * f + s * o, r2(0.015, 0.04), 0.02, r2(0.3, 0.6), r2(0.5, 0.8), 1, 1, 0);
        }
      }
      vent = r.vent;
    }

    // Spray that belongs to the breaking wave: beads off the falling lip, the splash where it lands, mist blown back off the crest,
    // lumps thrown about in the whitewater, and now and then a hollow wave spits its trapped air out of the tube.
    const spit = [0, 0, 0, 0];
    function fromWaves(px, pz, t, dt) {
      const k = W.k, s0 = Phys.parts(px, pz, t).s, X0 = round(px / W.XP) * W.XP, rk = sqrt(k), far = LIP_R * k, near = WHITE_R * k;
      for (let w = 0; w < 2; w++) {
        const zc = pz - s0 + (w ? (s0 > 0 ? W.L : -W.L) : 0), dz = zc - pz, id = Phys.waveId(zc, t), xc = X0 + Phys.OFF[id];
        for (let e = 0; e < 2; e++) {
          const sd = e ? 1 : -1, V = (W.both || sd < 0 ? W.PEEL : W.PEEL2) * Phys.FAST[id], slot = 7 + (w * 2 + e) * 5, f = Phys.parts(xc + sd, zc, t);
          if (f.zp < W.B0 || f.zp > 305 * k) continue;
          const edge = min(max(f.zp - W.B0, 0), 315 * k) / W.C * V, dx = xc + sd * edge - px, dist = sqrt(dx * dx + dz * dz), room = n < soft ? 1 : 0;
          const at = d => Phys.parts(xc + sd * max(0, edge + d), zc, t);
          if (dist < far) {
            const m = at(-0.4 * V), H = m.H, T = m.T, amt = m.br * min(1, (far - dist) / (60 * k)) * room, L = Phys.reach(m), out = L / T, g = sqrt(H);
            for (let i = due(slot, 170 * amt, dt); i > 0; i--) {                                          // beads off the edge of the lip
              const a = r2(0.05, 1.25), u = min(a, 1), x = xc + sd * max(0, edge - a * T * V), z = zc + L * u + r2(-0.2, 0.3) * rk, y = H * (1 - 0.93 * u * u) + r2(-0.1, 0.35) * rk;
              add(x, max(y, 0.2), z, sd * r2(-0.5, 1.5), -u * g * 1.7 + r2(-0.4, 2.2) * rk, W.C + out * r2(0.6, 1.25), (0.018 + 0.10 * rnd() ** 3) * rk, 0.015, r2(0.5, 1.2), r2(0.6, 0.95), 0.4, 1, 0);
            }
            for (let i = due(slot + 1, 190 * amt, dt); i > 0; i--) {                                      // where it lands
              const a = r2(0.95, max(1.3, m.q2 + 0.7)), x = xc + sd * max(0, edge - a * T * V), z = zc + L * r2(0.95, 1.35), h = Phys.height(x, z, t);
              if (rnd() < 0.55) drop(x, h + 0.1, z, sd * r2(-1, 2), g * r2(0.7, 2.5), W.C + out * r2(0.1, 0.9));
              else add(x, h + 0.2, z, sd * r2(-0.5, 1), g * r2(0.4, 1.5), W.C * r2(0.8, 1.15), r2(0.25, 0.6) * rk, 0.7 * rk, r2(0.7, 1.6), r2(0.16, 0.36), 1.1, 0.35, 1);
            }
            for (let i = due(slot + 2, 55 * amt, dt); i > 0; i--) {                                       // mist off the back of the crest
              const a = r2(-0.6, 3) * T * V, q = at(-a), x = xc + sd * max(0, edge - a);
              add(x, q.H * r2(0.98, 1.1), zc + r2(-0.8, 0.8) * rk, sd * r2(0.2, 2), r2(1.0, 3.2) * rk, W.C * r2(0.55, 0.95), r2(0.3, 0.65) * rk, 0.75 * rk, r2(1.3, 2.8), r2(0.09, 0.2), 1.3, 0.16, 1);
            }
            const c = w * 2 + e; spit[c] = max(-1, spit[c] - dt); if (spit[c] <= -1 && m.hol > 0.5 && m.br > 0.9 && rnd() < dt * 0.3) spit[c] = 0.7;
            if (spit[c] > 0) for (let i = due(slot + 3, 200 * amt, dt); i > 0; i--) {                     // the spit
              const a = r2(0.5, 1.1) * T * V, x = xc + sd * max(0, edge - a), b = r2(0.2, 0.75);
              add(x, H * b, zc + L * r2(0.3, 0.8), sd * (V + r2(6, 14) * rk), r2(-0.3, 1.2), W.C + r2(-0.5, 2.5), r2(0.2, 0.45) * rk, 1.1 * rk, r2(0.5, 1.1), r2(0.12, 0.3), 0.9, 0.12, 1);
            }
          }
          const hw = near * near - dz * dz; if (hw <= 0 || !room) continue;                               // whitewater close enough to see
          const half = sqrt(hw), hi = edge - 1.2 * V, a0 = max(0, sd * (px - xc) - half), a1 = min(hi, sd * (px - xc) + half); if (a1 <= a0) continue;
          for (let i = due(slot + 4, min((a1 - a0) * 3 / k, 150), dt); i > 0; i--) {
            const a = r2(a0, a1), q = at(a - edge); if (rnd() > q.c * (1 - 0.6 * q.old)) continue; const x = xc + sd * a, z = zc + r2(-0.3, 1.15) * q.H, y = Phys.height(x, z, t);
            if (rnd() < 0.4) drop(x, y + 0.2, z, r2(-1, 1), r2(1, 3.4) * rk, W.C + r2(-0.5, 2.5));
            else puff(x, y + 0.1, z, r2(-0.6, 0.6), r2(0.5, 2.0) * rk, W.C * r2(0.85, 1.15), 0.45 * rk);
          }
        }
      }
    }

    function fromGame(g, dt) {
      if (!g || !g.ski || !g.rider || !(dt > 0)) return;
      dt = min(dt, 0.05); const k = g.ski, r = g.rider, t = g.t;
      if (g !== last) { last = g; n = 0; acc.fill(0); skiGap = k.y - Phys.height(k.x, k.z, t); skiAir = skiFall = 0; vent = r.vent; wet = r.wet; fell = g.mode === 'down'; flew = false; }
      fromSki(k, t, dt);
      if (r.air && !flew) { flew = true; burst(r.x, Phys.height(r.x, r.z, t), r.z, 0.9, r.vx * 0.55, 0.6, r.vz * 0.55); }
      else if (!r.air && flew) { flew = false; if (r.land) burst(r.x, Phys.height(r.x, r.z, t), r.z, 1.5, r.vx * 0.6, 0, r.vz * 0.6); }
      if (r.air) { vent = 1; if (rnd() < dt * 26) mist(r.x, r.y, r.z, r.vx * 0.8, r.vy * 0.4, r.vz * 0.8, 0.05); }     // drips off the foil
      else if (g.mode === 'rescue') fell = true;
      else if (g.mode !== 'down') { fromRider(r, t, dt); fell = false; }
      else if (!fell) { fell = true; burst(r.x, Phys.height(r.x, r.z, t), r.z, min(0.7 + r.V * 0.24, 3.6), r.vx * 0.4, 0, r.vz * 0.4); }
      fromWaves(r.x, r.z, t, dt);
    }

    return { data, max: maxN, get count() { return n; }, step, burst, fromGame, clear() { n = 0; acc.fill(0); last = null; } };
  }

  const API = { create };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).particles = API;
})(typeof window !== 'undefined' ? window : globalThis);
