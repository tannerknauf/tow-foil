// Tow-foil physics. Units: metres, seconds, kilograms, newtons.
// World: x runs along the wave, y is up, z is the way the waves travel.
(function (root) {
  const { abs, exp, min, max, sin, cos, atan2, hypot, floor, cosh, sqrt } = Math;
  const G = 9.81, RHO = 1025, MPH = 2.23694;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mix = (a, b, k) => a + (b - a) * k;
  const step = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const mod = (a, n) => a - n * floor(a / n);

  /* ---------- the wave ----------
     It walks in as a soft swell, stands up over the reef, goes steep and hollow, throws its lip, runs as a barrel, then falls in on
     itself and rolls on as whitewater, smaller and smaller, until it runs up the beach. There is one reef and one beach: z = 0 is on the
     reef, z = W.ZS is the waterline. The break starts at a peak and peels along the crest, so every stage can be seen at once:
     ahead of the break it is still a clean wall, at the break the lip is in the air, behind it the tube, and behind that the foam.
     mod/waveglsl.js holds the same formulas in GLSL; glsltest.js checks that they agree. */
  const SPOTS = {
    // C speed, L length between waves, H0 swell and H1 added over the reef (m), peel speed (m/s) of the main side and the other one,
    // both: breaks both ways alike; LIM2: how far the other side holds up (m); hol: how hollow, vary: wave to wave; lump: bumps along the crest
    napali: { name: 'N\u0101 Pali', C: 7.5, L: 90, D: 5, H0: 0.95, H1: 2.75, WF: 8.2, SH: 128, PEEL: 5.4, PEEL2: 3.4, LIM2: 34, both: false, hol: 0.56, vary: 0.26, lump: 0.025, off: 10, rest: 0.9, seed: 3, low: 0.62, high: 1.5 },
    nazare: { name: 'Nazar\u00e9', C: 10.2, L: 160, D: 12, H0: 2.3, H1: 8.6, WF: 8.6, SH: 165, PEEL: 7.2, PEEL2: 7.2, LIM2: 1e4, both: true, hol: 0.40, vary: 0.34, lump: 0.055, off: 34, rest: 1.25, seed: 11, low: 0.66, high: 1.55 },
    peahi: { name: 'Pe\u02bbahi', C: 9.2, L: 126, D: 9, H0: 1.6, H1: 5.7, WF: 8.0, SH: 150, PEEL: 6.6, PEEL2: 6.8, LIM2: 95, both: false, hol: 0.82, vary: 0.16, lump: 0.030, off: 16, rest: 1.0, seed: 23, low: 0.66, high: 1.45 },
  };
  const W = {};
  const NW = 40;                                                    // waves in the list before it comes round again
  const SIZE = [], BROAD = [], OFF = [], HOL = [], FAST = [], PH = [];
  // Small and middling waves roll through on their own; the big ones come in sets of 2 to 6. The pattern is the same everywhere, the waves are not.
  const SETS = '0000111000011000011111000011110000111111';
  function rnd(a, b) { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
  const r4 = v => Math.round(v * 1e4) / 1e4;
  function setSpot(id) {
    const q = SPOTS[id] ? id : 'napali', o = SPOTS[q], k = o.L / 90;
    for (const n in W) delete W[n];
    Object.assign(W, o, { id: q, k: r4(k), B0: -45 * k, ZS: 400 * k, HS: 1 });
    for (let i = 0; i < NW; i++) {
      const u = n => rnd(i * 7 + n, o.seed), big = SETS[i] === '1';
      SIZE[i] = r4(big ? mix(1.2, o.high, u(1)) : mix(o.low, 1.02, u(1))); BROAD[i] = r4(SIZE[i] ** 0.4);
      if (i > 5 && i < 9) SIZE[i] = r4(i === 8 ? o.low + 0.05 : i === 7 ? 0.98 : 0.9 * o.high), BROAD[i] = r4(SIZE[i] ** 0.4);      // one of each in a row: small, medium, then the first of a big set. The intro starts here
      if (i === 14 || i === 31) SIZE[i] = r4(1.4 * o.high), BROAD[i] = r4(SIZE[i] ** 0.4);      // every couple of sets, one on its own that is far bigger than the rest
      OFF[i] = r4((u(2) - 0.5) * 2 * o.off); HOL[i] = r4(clamp(o.hol + (u(3) - 0.5) * 2 * o.vary + (big ? 0.05 : -0.05) + (i === 14 || i === 31 ? 0.14 : 0), 0.04, 1)); FAST[i] = r4(0.86 + 0.28 * u(4)); PH[i] = r4(u(5) * 6.283);
    }
    W.SPEED = r4(o.C / 7.5);
    // the sea between the sets: three low swells from different quarters. [x, z wave numbers, turning rate, height]
    const T = NW * o.L / o.C, q5 = v => Math.round(v * 1e5) / 1e5; W.SEA = [[0.62, 31, 0.045], [-0.38, 47, 0.060], [2.55, 70, 0.075]].map(([a, l, h]) => { const K = 2 * Math.PI / (l * sqrt(k)); return [q5(K * sin(a)), q5(K * cos(a)), Math.round(sqrt(G * K) * T / (2 * Math.PI)) * 2 * Math.PI / T, r4(h * k * o.rest)]; });
  }
  setSpot('napali');
  const waveId = (z, t) => mod(floor((z - W.C * t + W.L / 2) / W.L), NW);

  function parts(x, z, t) {
    const id = waveId(z, t), k = W.k, A = SIZE[id], ph = PH[id];
    const s0 = mod(z - W.C * t + W.L / 2, W.L) - W.L / 2;
    const zp = z - s0;                                              // where this crest is: 0 on the reef, W.ZS at the beach
    const s = s0 + k * (0.55 * sin(x * 0.021 / k + ph * 1.7) + 0.28 * sin(x * 0.047 / k + ph * 3.1));      // metres in front of the crest, which is never quite straight
    const xr = x - OFF[id], dx = abs(xr), main = W.both || xr < 0;
    const V = (main ? W.PEEL : W.PEEL2) * FAST[id], lim = main ? 1e4 : W.LIM2;
    const grow = step(-250 * k, -30 * k, zp) * (1 - step(230 * k, 310 * k, zp));
    const run = clamp(zp - W.B0, 0, 445 * k) / W.C;                 // seconds since this wave first broke
    const d = dx - run * V, hold = exp(-(dx / lim) * (dx / lim));   // + is ahead of the break
    const dn = max(d, 0) / W.SH, sh = hold / (1 + dn * dn * (0.9 + 1.3 * dn));                   // the shoulder tapers off slowly, the way a real wall does
    const on = step(0.35, 0.62, hold), hol = HOL[id] * (1 - step(200 * k, 290 * k, zp));      // past the reef there is nothing to make it throw, so it only crumbles
    const br = step(W.B0 - 1, W.B0 + 5 * k, zp) * on;
    const bump = 1 + W.lump * (0.7 * sin(x * 0.031 / k + ph) + 0.3 * sin(x * 0.067 / k + 2 * ph));
    const H1 = A * (W.H0 + W.H1 * sh * grow) * bump;
    const e = step(26 * k, 0, d) * step(W.B0 - 42 * k, W.B0 + 3 * k, zp) * on * step(0.25, 0.8, grow);   // how far it has steepened
    const age = d < 0 ? -d / V : 0, T = sqrt(0.19 * H1);            // seconds since the lip let go here; seconds it takes to land
    const gone = step(W.B0 - 1, W.B0 + 5 * k, zp) * age / T, q = gone * step(0.6, 1, on), q2 = 0.8 + 1.7 * hol * (0.68 + 0.32 * cos(0.1 * zp / k + 4 * ph));      // 0 lets go, 1 lands, q2 the tube falls in. The reef is uneven: the tube runs long, then pinches, then opens again
    const tail = 4 * (s - s0), c = max(step(q2, q2 + 0.9, gone) * on, step(W.ZS - 36 * k, W.ZS - 17 * k, zp + tail)), old = step(1, 15, age / sqrt(k));
    // whitewater is ragged: it surges ahead in places and lags in others, and it has low spots, which move along as it comes in
    const X = x / k, Z = zp / k, surge = c * (0.9 * sin(0.09 * X - 0.018 * Z + 3 * ph) + 0.5 * sin(0.22 * X + 0.045 * Z + ph) + 0.25 * sin(0.53 * X - 0.08 * Z));
    const H = H1 * (1 - step(W.ZS - 26 * k, W.ZS + 9 * k, zp)) * mix(1, 0.66, c) * mix(1, 0.52, old) * (1 - 0.42 * old * step(200 * k, 310 * k, zp)) * (1 + c * (0.24 * sin(0.058 * X + 0.021 * Z + 2.3 * ph) + 0.12 * sin(0.143 * X - 0.04 * Z + 4.1 * ph) + 0.07 * sin(0.37 * X + 0.07 * Z)));
    const wf = mix(14 * k, W.WF * k * BROAD[id], sh * grow), wb = mix(15, 11, sh * grow) * k;
    const w = H1 * mix(2.5, 1.12 - 0.22 * hol, e);                  // foot of the face
    return { s: s + k * surge, zp, grow, br, d, sh, H, wf, wb, id, A, e, q, q2, c, w, hol, age, T, old, inF: c };
  }
  const f01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  // Height of the water s metres in front of the crest. Under a thrown lip this is the face, the floor of the tube.
  function prof(p, s) {
    const k = W.k, edge = 1 - step(30 * k, 40 * k, abs(s));
    if (s <= 0) { const c = cosh(s / p.wb); return p.H / (c * c) * edge; }
    const c = cosh(s / p.wf), soft = 1 / (c * c), wall = (1 - f01(s / p.w)) ** (1.75 + 0.75 * p.e + 0.35 * p.hol * p.e);      // steep at the top, curved out flat at the foot
    const bore = 1 - f01(s / (1.25 * p.H + 0.5)) ** 2.6, qa = (s - 2.6 * p.wf) / (1.2 * p.wf), qb = (s - 1.15 * p.w) / (0.7 * p.w);
    const dip = 0.1 * mix(exp(-qa * qa), exp(-qb * qb), p.e) * (1 - p.c);
    return p.H * (mix(mix(soft, wall, p.e), bore, p.c) - dip) * edge;
  }
  const lull = (x, z, t) => { let y = 0; for (const s of W.SEA) y += s[3] * sin(s[0] * x + s[1] * z - s[2] * t); return y * (1 - 0.9 * step(W.ZS - 90 * W.k, W.ZS, z)); };
  // The ground: where the waterline runs (a long bay, with small scallops in the sand), and how high the sand or the seabed is.
  const shoreZ = x => { const f = max(0, abs(x) - 700); return W.ZS + 3.2 * sin(x * 0.021 + 0.7) + 1.3 * sin(x * 0.083 + 2.1) - 0.00008 * f * f; };
  const ground = (x, z) => { const q = z - shoreZ(x); return q < 0 ? -W.D * (1 - exp(0.055 * q / W.D)) : 3.2 * (1 - exp(-0.024 * q)); };
  const floor2 = (x, z, t) => { const h = height(x, z, t); return z > W.ZS - 40 || abs(x) > 700 ? max(h, ground(x, z) + 0.05) : h; };      // water, or sand where there is none
  const height = (x, z, t) => { const p = parts(x, z, t); return prof(p, p.s) + lull(x, z, t); };
  // The lip leaves the crest level and falls like anything else thrown: how far out it lands, and how thick it is where it leaves
  const reach = p => (0.36 + 0.80 * p.hol) * p.H, thick = p => p.H * (0.10 + 0.13 * p.hol);
  function foamOf(p, s) {
    const k = W.k, wF = 1.25 * p.H + 0.5;
    const roll = p.c * (s > 0 ? 1 - step(0.80 * wF, 1.45 * wF, s) : exp(s / (17 * k)) * step(-40 * k, -26 * k, s)) * (1 - 0.35 * p.old);
    const L = reach(p), out = (s - L - 0.22 * p.H) / (0.30 * p.H + 0.3);                     // where the lip lands it blows up in front of itself
    const land = step(0.82, 1.05, p.q) * (1 - p.c) * exp(-out * out) * step(L - 0.12 * p.H, L + 0.05 * p.H, s);
    return max(roll, land);
  }
  const foam = (x, z, t) => { const p = parts(x, z, t); return foamOf(p, p.s); };
  // The thrown water overhead at a place: null, or roof = height of its underside, tip = how far out it has got, deep = 0 at the mouth .. 1 at the back of the tube.
  function lip(x, z, t) {
    const p = parts(x, z, t); if (p.q <= 0.02 || p.c > 0.9 || p.hol < 0.2) return null;
    const tau = min(p.q, 1), L = reach(p), tip = L * tau; if (p.s < -0.2 * p.H || p.s > tip) return null;
    const f = max(0, p.s) / L, top = p.H * (1 - 0.93 * f * f) + lull(x, z, t), roof = top - thick(p) * (1 - 0.8 * f);
    return { roof, top, tip, s: p.s, H: p.H, q: p.q, c: p.c, deep: clamp((p.q - 0.5) / max(0.3, p.q2 - 0.5), 0, 1) };
  }
  // How much of the wall here is the hollow part: 0 on an open face .. 1 under the lip and just ahead of it.
  const hollow = p => p.e * p.br * (1 - p.c) * step(0.2, 0.4, p.hol) * step(8 * W.k, 0, p.d) * step(-0.25 * p.H, 0, p.s) * step(1.7 * p.w, 1.1 * p.w, p.s);
  // Surface height, slopes and the water's own motion (shallow-water orbital flow).
  // On a wall this steep that flow is far too fast: the water has spent its speed on climbing. There it rises gently low down and quicker near the top, so a high line runs away from the foam and a low one drops back into it.
  function water(x, z, t) {
    const e = 0.05, h = height(x, z, t);
    const hx = (height(x + e, z, t) - height(x - e, z, t)) / (2 * e);
    const hz = (height(x, z + e, t) - height(x, z - e, t)) / (2 * e);
    const ht = (height(x, z, t + 0.01) - height(x, z, t - 0.01)) / 0.02;
    const u = W.C * h / (W.D + h);                                 // pushes along with the wave
    const p = parts(x, z, t), hol = hollow(p), w = ht + u * hz, up = hol && (0.3 + 3.2 * clamp(prof(p, p.s) / p.H, 0, 1)) * W.SPEED; return { h, hx, hz, ht, u, hol, w: hol ? mix(w, clamp(w, 0.4 * up, up), hol) : w };                   // w: water rising
  }

  /* ---------- rider + board + foil ---------- */
  const BAND = [4.6, 8.7];                                          // tow speeds the foiler is happy at; depends on his wing
  const F = {
    M: 85, S: 0.125, MAST: 0.8, CLA: 4.8, A0: 0.035, CD0: 0.0125, AIR: 0.45, K: 0.045,
    STALL: 0.21, SIDE: 0.2, IP: 60, M1: 1.95, DAMP: 1.7, XW: 0.38, BANK: 47 * Math.PI / 180,
    VTRIM: 7.7,                                                    // speed at which a dead-even stance holds
  };
  Object.assign(F, { SPAN: 0.935, VS: 3.7, RKP: 26, RKD: 6.2, FLOAT: 1, NOSE: 0.23, SLAP: 2.3, BAND0: 4.6, BAND1: 10.4,
    EDGE: 7.7, VWOB: 11.2, PUMPF: 1, BREATH: 1 });                 // EDGE: how fast it still takes a full turn. VWOB: speed where it starts to wobble. PUMPF, BREATH: how hard a pump drives and what it costs him
  const BASE = Object.freeze({ ...F });                              // the standard kit; gear.js works from it
  let kitNow = {}; const JUMP = { V: 8.05 };                         // speed needed to jump
  function setGear(o) {
    kitNow = o; Object.assign(F, BASE, o); const v = W.SPEED;                   // faster waves are ridden on a smaller, faster foil: every speed on the kit goes up with the wave's
    F.S /= v * v; F.VTRIM *= v; F.VS *= v; F.BAND0 *= v; F.BAND1 *= v; F.EDGE *= v; F.VWOB *= v; F.AIR /= v * v; F.DAMP *= v; F.SPAN /= Math.sqrt(v); JUMP.V = 8.05 * v;
    F.ATRIM = F.M * G / (0.5 * RHO * F.VTRIM ** 2 * F.S) / F.CLA;
    F.CLEAR = 0.525 * F.MAST;                                        // comfortable deck height for this mast
    BAND[0] = F.BAND0; BAND[1] = F.BAND1;
  }
  setGear({});

  function newRider(x, z, psi, t) {
    return { x, z, y: height(x, z, t), vx: 0, vy: 0, vz: 0, psi, th: 0, thv: 0, ph: 0, phv: 0,
      fwd: 0, lean: 0, xw: 0, lw: 0, vent: 0, V: 0, clr: 0, clrv: 0, dep: F.MAST, foam: 0, w: 0, load: 1,
      wet: 1, stand: 0, down: null, n1: 0, n2: 0, wob: 0, wb: 0, wph: 0, wbT: 0, shaky: 1, skid: 0, grip: 1, alpha: 0, calm: 1, forgive: 1, damp: 0 };
  }

  // ext: extra force on the rider (the rope). Inputs: r.fwd, r.lean in -1..1 (body weight).
  function stepRider(r, dt, t, ext) {
    const wa = water(r.x, r.z, t);
    // the body takes time to move
    r.fwd = +r.fwd || 0; r.lean = +r.lean || 0;
    r.xw += (clamp(r.fwd, -1, 1) - r.xw) * min(1, dt / 0.11);
    r.lw += (clamp(r.lean, -1, 1) - r.lw) * min(1, dt / 0.09);

    const sp = sin(r.psi), cp = cos(r.psi), st = sin(r.th), ct = cos(r.th), sf = sin(r.ph), cf = cos(r.ph);
    // body axes: F forward, U up out of the deck, R to the rider's right side of travel
    const Fx = ct * sp, Fy = st, Fz = ct * cp;
    const nx = -st * sp, ny = ct, nz = -st * cp;
    const Rx0 = -cp, Rz0 = sp;
    const Ux = cf * nx + sf * Rx0, Uy = cf * ny, Uz = cf * nz + sf * Rz0;
    const Rx = cf * Rx0 - sf * nx, Ry = -sf * ny, Rz = cf * Rz0 - sf * nz;

    r.dep = wa.h - (r.y - F.MAST * cf * ct);
    r.clr = r.y - wa.h;
    r.clrv = r.vy - (wa.ht + wa.hx * r.vx + wa.hz * r.vz);
    r.foam = foam(r.x, r.z, t);
    r.w = wa.w; r.hol = wa.hol;

    // flow past the foil, including the water's own motion: this is what drives you on a wave
    const dk = clamp(1 - max(0, r.dep || 0) / W.D, 0, 1);
    const ax = r.vx, ay = r.vy - wa.w * dk, az = r.vz - wa.u;
    const Vf = ax * Fx + ay * Fy + az * Fz, Vu = ax * Ux + ay * Uy + az * Uz, Vs = ax * Rx + ay * Ry + az * Rz;
    const V2 = Vf * Vf + Vu * Vu, V = sqrt(V2) + 1e-6;
    r.V = hypot(r.vx, r.vz); r.flow = V;

    // breaching: air gets pulled down to the wing and the lift goes
    if (r.dep < 0.03) r.vent = 0.3; else r.vent = max(0, r.vent - dt);
    let kw = clamp(r.dep / 0.05, 0, 1) * (1 - 0.45 * exp(-max(0, r.dep || 0) / 0.12)) * (r.vent > 0 ? 0.3 : 1) * (1 - 0.35 * r.foam);
    const tip = clamp((F.SPAN / 2 * abs(sf) - r.dep) / 0.14, 0, 1);  // in a hard turn the high wingtip can break the surface
    kw *= 1 - 0.3 * tip;
    const al = clamp(atan2(-Vu, max(Vf, 0.3)), -0.6, 0.6), a = al + F.A0;
    r.alpha = a;
    let CL = F.CLA * a;
    const top = F.CLA * F.STALL;
    if (a > F.STALL) CL = max(top * 0.55, top - (a - F.STALL) * 6);
    if (a < -F.STALL) CL = min(-top * 0.55, -top - (a + F.STALL) * 6);
    const qS = 0.5 * RHO * V2 * F.S;
    const L = qS * CL * kw, D = qS * (F.CD0 + F.K * CL * CL + (abs(a) > F.STALL ? 0.12 : 0) + 0.02 * tip + 0.022 * sf * sf + 0.004 * r.wb) * clamp(r.dep / 0.05, 0.1, 1);
    const Lx = (Ux * Vf - Fx * Vu) / V, Ly = (Uy * Vf - Fy * Vu) / V, Lz = (Uz * Vf - Fz * Vu) / V;
    const slip = clamp(Vs / V, -0.35, 0.35);
    const Sd = -0.5 * RHO * V2 * F.SIDE * clamp(r.dep / F.MAST, 0, 1) * slip;

    let X = L * Lx - D * ax / V + Sd * Rx, Y = L * Ly - D * ay / V + Sd * Ry - F.M * G, Z = L * Lz - D * az / V + Sd * Rz;

    // board on the water: floats, slaps, drags
    const pen = -r.clr; let hullM = 0;
    r.wet = clamp(pen / 0.05, 0, 1);
    if (pen > 0) {
      Y += clamp(11000 * F.FLOAT * pen - 900 * r.clrv, 0, 5000);
      const hd = 26 * V / (1 + 0.05 * V2) * r.wet;
      X -= hd * ax; Z -= hd * az;
      const slope = wa.hx * sp + wa.hz * cp;
      hullM = r.wet * (-900 * (r.th - slope - 0.03) - 260 * r.thv);
    }
    const air = 0.5 * 1.2 * F.AIR * hypot(r.vx, r.vy, r.vz); X -= air * r.vx; Y -= air * r.vy; Z -= air * r.vz;   // wind on the rider
    if (ext) { X += ext.x; Y += ext.y; Z += ext.z; }
    const load = hypot(X, Y + F.M * G, Z) / (F.M * G);
    r.load += (load - r.load) * min(1, dt / 0.08);

    r.vx += X / F.M * dt; r.vy += Y / F.M * dt; r.vz += Z / F.M * dt;
    r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;

    // smooth random knocks: small in clean water, violent in whitewater
    r.n1 += (-r.n1 * 2.2 * dt) + (Math.random() - 0.5) * sqrt(dt) * 7.2;
    r.n2 += (-r.n2 * 2.2 * dt) + (Math.random() - 0.5) * sqrt(dt) * 7.2;
    const q = parts(r.x, r.z, t), rough = r.calm * (0.6 + 7 * r.foam) + r.wob + r.calm * (q.s > -4 && q.s < 1.4 * q.H + 3 ? 15 * q.c : 0) + r.calm * 1.2 * (r.tube || 0);          // the air and spray in a barrel shake him about

    // Too fast for this foil: it starts to hunt from side to side, and the faster he goes the wilder it gets. Slowing down settles it.
    r.wb += (clamp((r.V / F.VWOB - 1) / 0.20, 0, 1.7) * (1 - r.wet) * (r.dep > 0.03 ? 1 : 0) - r.wb) * min(1, dt / 0.35); r.wph += dt * (8.6 + 1.5 * r.wb);
    const shake = r.wb ** 1.3 * r.shaky; r.wbT = max(0, r.wbT + (r.wb * r.shaky > 0.85 ? r.wb * r.shaky : -1.2) * dt);

    // pitch: tail wing wants the nose up more the faster you go; your weight forward holds it down
    const pm = kw * qS * F.M1 * (tail(max(qS, 1)) - a) - max(0, L) * F.XW * r.xw - kw * qS * F.DAMP / V * r.thv - 40 * r.thv
      + hullM - r.wet * F.M * G * F.XW * r.xw * 0.4 + r.n1 * rough * 9 + (ext && ext.m || 0) + shake * F.IP * 3.2 * sin(r.wph * 0.71 + 1);
    r.thv += pm / F.IP * dt; r.th += r.thv * dt;

    // roll: you are stood on a stick, so it wants to fall over; leaning steers and catches it
    const auth = clamp(V / 5, 0.25, 1), s = r.lw;
    // big turns need low speed: lean past what the foil will take and it only skids, and if he keeps forcing it the wingtip lets go
    const ask = 0.45 * s + 0.55 * s * s * s, cap = r.grip = hold(r.V, (-(wa.hx * sp + wa.hz * cp) - 0.05) / 0.2), want = F.BANK * clamp(ask, -cap, cap);
    r.skid = max(0, (r.skid || 0) + (abs(ask) - cap > 0.22 && r.wet < 0.5 ? (abs(ask) - cap) * 2 : -1.6) * dt);
    const ra = auth * (F.RKP * (want - r.ph) - F.RKD * (1 + r.damp) * (1 - 0.35 * min(1, shake)) * r.phv) + 3 * (sin(r.ph) - sin(want)) - r.wet * (22 * r.ph + 3 * r.phv) + r.n2 * rough * 0.32 + shake * 21 * sin(r.wph);
    r.phv += ra * dt; r.ph += r.phv * dt;

    // yaw: the foil weathervanes into the direction it is really moving
    r.psi -= (clamp(V * 3 * slip, -3.4, 3.4) + (1 - r.wet) * clamp(L * sf / (F.M * max(V, 4)), -1.6, 1.6)) * dt;   // and carves round with the bank

    r.stand += (clamp((r.V - 2.6) / 1.2, 0, 1) - r.stand) * min(1, dt / 0.35);

    // wipeouts
    const nose = r.th - (wa.hx * sp + wa.hz * cp);
    if (!r.down && r.V > 2.5) {
      if (r.wbT > 1.5 || r.wb * r.shaky > 0.6 && abs(r.ph) > 1.25) r.down = 'Speed wobble';
      else if (abs(r.ph) > 1.25) r.down = 'Tipped over sideways';
      else if (r.th > 0.6) r.down = 'Nose went too high';
      else if (pen > 0.02 && nose < -F.NOSE * r.forgive * (ext && ext.ride ? 1.3 : 1)) r.down = 'Nose-dived';
      else if (pen > 0 && r.clrv < -F.SLAP * r.forgive * (ext && ext.ride ? 1.5 : 1)) r.down = 'Came down too hard';
      else if (pen > 0.05 && abs(r.ph) > 0.92 * min(r.forgive, 1.2) * (ext && ext.ride ? 1.15 : 1)) r.down = 'Caught an edge';
    }
  }

  // The tail's pull. Lift grows with the square of speed, so the faster he goes the further forward he must stand to hold it down.
  // Towards full lean the need levels off, so there is always just enough lean to hold him.
  function tail(qS) {
    const w = F.M * G, u = (F.ATRIM - w / (qS * F.CLA)) * F.M1 * qS / (w * F.XW), k = 0.62;
    return u < 0.35 ? F.ATRIM : F.ATRIM - (u - 0.35 - k * (1 - exp(-(u - 0.35) / k))) * w * F.XW / (F.M1 * qS);
  }
  // How much of full lean the foil will take: all of it up to about 18 mph, a third at 26, and less again while dropping down the face.
  const hold = (V, drop) => (1 - 0.7 * step(8.1, 11.6, V * 7.7 / F.EDGE)) * (1 - 0.3 * clamp(drop || 0, 0, 1));
  // Weight needed to hold level flight at speed V (1 = all the way forward).
  function trim(V, load) {
    const qS = 0.5 * RHO * max(V, 0.86 * F.VS) ** 2 * F.S, wgt = F.M * G * (load || 1);
    return clamp((tail(qS) - wgt / (qS * F.CLA)) * F.M1 * qS / (wgt * F.XW), -1.3, 1.3);
  }
  // A competent rider. Drives the towed foiler, and test-rides the game.
  function pilot(r, clr, psiWant) {
    const e = Math.atan2(sin(psiWant - r.psi), cos(psiWant - r.psi));
    const lim = min(0.5, 0.98 * F.BANK * (r.grip === undefined ? 1 : r.grip)), bank = clamp(-e * 0.9, -lim, lim), b = bank / F.BANK;
    let s = b; for (let i = 0; i < 4; i++) s -= (0.45 * s + 0.55 * s ** 3 - b) / (0.45 + 1.65 * s * s);
    r.lean = clamp(s, -1, 1);
    r.fwd = clamp(trim(r.flow || 0, 1 / max(0.6, cos(r.ph))) + 1.5 * (r.clr - clr) + 0.95 * r.clrv, -1, 1);
  }

  /* ---------- jet ski ---------- */
  const S = { M: 400, THRUST: 7600, TURN: 1, TAIL: 1.3, PLOW: 1, DRAG: 1, JERK: 0.5, REST: 1.4, WAKE: 0, REACH: 3.4, FLIP: 1.5, SPIN: 2.6, POP: 0.2, SHIFT: 2.2, HOP: 1.38, TIE: 0.75, MID: 0.45, CARVE: 11.5 };       // DRAG: how hard the hull is to push, JERK: how much the rope snatches at his hands, REST: how fast they recover, WAKE: how much its wake bounces him, REACH: how near he must be to grab the sled
        // TURN: how sharply it steers, TAIL: how far back the rope is tied, PLOW: how well it holds its own in whitewater
        // FLIP, SPIN: how fast a perfect lip sends it over or round (rad/s), POP: how hard he can spring off it with his legs (m/s), SHIFT: how much his weight can steady it in the air (rad/s2), HOP: how many times its own weight the hull carries when a ramp throws it up; past that it digs in and slows, TIE: height of the rope, MID: its middle, where it turns about, CARVE: how well it still turns when it is going fast
  const SKI0 = Object.freeze({ ...S });
  const setSki = o => { Object.assign(S, SKI0, o); GRAB.near = S.REACH; GRAB.V = 5 * S.REACH / 3.4; };
  // The hull floats on four places: bow, stern and both sides. Whatever the water does under each of them pitches, rolls and throws it.
  function newSki(x, z, psi, t) {
    return { x, z, y: height(x, z, t), vx: 0, vy: 0, vz: 0, psi, rate: 0, thr: 0, steer: 0, st: 0, pit: 0, rol: 0, pv: 0, rv: 0, V: 0, air: 0, wash: 0, flip: null, slam: 0, did: null, leapt: 0, leapTop: 0, wasAir: 0, fly: null, wind: 0, punch: 0, press: 0, inWhite: 0, load: 1, give: 0, scrub: 0, hard: 0, inU: 0, inS: 0 };
  }
  const PADS = [[0, 1.25], [0, -1.25], [0.46, -0.1], [-0.46, -0.1]], KH = 9200, CH = 1250;      // [right, forward] metres; springs and dampers of the water
  function stepSki(k, dt, t, ext, load) {
    if (k.flip) return rolled(k, dt, t); if (k.fly) return aloft(k, dt, t, ext, S.M + (load || 0));
    const M = S.M + (load || 0), wa = water(k.x, k.z, t), s = sin(k.psi), c = cos(k.psi), sl = hypot(wa.hx, wa.hz), lim = sl > 1.5 ? 1.5 / sl : 1, hx = wa.hx * lim, hz = wa.hz * lim;
    k.st += (k.steer - k.st) * min(1, dt / 0.09);
    const bed = k.z > W.ZS - 60 || abs(k.x) > 700 ? ground(k.x, k.z) : -9, sand = bed > -9 ? clamp((bed + 0.42 - wa.h) / 0.3, 0, 1) : 0; k.sand = sand;      // aground: 0 afloat .. 1 on the beach
    const ax = k.vx, az = k.vz - wa.u, vf = ax * s + az * c, vs = ax * -c + az * s, V = abs(vf);
    k.V = hypot(k.vx, k.vz);
    const sp = sin(k.pit), sr = sin(k.rol), rise = clamp(wa.ht + hx * k.vx + hz * k.vz, -14, 14); let up = 0, tp = 0, tr = 0, stern = 0, bow = 0;
    for (let i = 0; i < 4; i++) {
      const [rt, fw] = PADS[i], h = floor2(k.x + s * fw - c * rt, k.z + c * fw + s * rt, t), dep = h - (k.y + fw * sp - rt * sr) + M * G / (4 * KH); if (dep <= 0) continue;
      const F = clamp(KH * dep - CH * (k.vy + fw * k.pv - rt * k.rv - rise), 0, k.vy - rise > 1.5 ? 4200 : 9500); up += F; tp += F * fw; tr -= F * rt; if (i === 0) bow = dep; if (i === 1) stern = dep;
    }
    const push = min(S.THRUST * max(0, k.thr) * clamp(sp, 0, 0.6), 0.25 * M * G), most = 1 + (S.HOP - 1) * (1 - min(1, max(0, k.vy) / 10.8) ** 2) - push / (M * G) + 14 * (k.give || 0); up = min(up, most * M * G);      // a planing hull only carries so much: more than that and it digs in
    const wet = clamp(up / (0.45 * M * G), 0, 1), jet = clamp(stern / 0.10, 0, 1) * (1 - sand * step(-0.5, 0.3, c * Math.sign(k.thr))); k.air = 1 - wet;     // on the sand only the way back to the water works
    const T = S.THRUST * k.thr * jet * (1 - 0.35 * k.wash);
    const Df = S.DRAG * (28 * V + 24 * V * V + 170 * V * exp(-(((V - 3) / 1.6) ** 2))) * Math.sign(vf) * wet;     // includes the hump before planing
    const Dl = (1300 + 950 * V) * vs * wet, dig = min(max(0, bow - 0.50) * V * V * 70, 0.7 * M * G), lift = min(up, 1.9 * M * G);      // bury the bow at speed and it slows like a shovel, but never stops dead
    let X = (T - Df - dig) * s - Dl * -c - lift * hx * 0.80, Z = (T - Df - dig) * c - Dl * s - lift * hz * 0.80, Y = up - M * G + push * (T > 0 ? jet : 0);
    if (ext) { X += ext.x; Z += ext.z; }
    if (sand > 0) { X -= 6 * sand * M * k.vx; Z -= M * sand * (5 * k.vz + 3.5); }      // the hull digs in, and the backwash draws it off again
    k.vx += X / M * dt; k.vy += Y / M * dt; k.vz += Z / M * dt;
    k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt;
    // The hull planes: however steep the face, it rides up the surface instead of going in. The water can only push it square to its own slope, so
    // every bit of climb is paid for in speed, and the harder it is squeezed into the ramp the more it digs in. What it has at the top is what it takes off with.
    { k.give = max(0, (k.give || 0) - 1.7 * dt); const deep = floor2(k.x, k.z, t) - 0.16 - k.give - k.y; let N = up / (M * G);
      if (deep > 0) {
        k.y += min(deep, 20 * dt); k.skim = 0.12; const n2 = 1 + hx * hx + hz * hz, need = max(0, clamp(wa.ht + hx * k.vx + hz * k.vz, -25, 25) - k.vy), J = min(need / n2, max(0, most - N) * G * dt); k.vy += J; k.vx -= J * hx; k.vz -= J * hz; N += J / (dt * G);
        const wx = k.vx, wz = k.vz - wa.u, v = hypot(wx, wz), rest = need - J * n2, up1 = (hx * wx + hz * wz) / max(v, 0.1); if (rest > 0 && up1 > 0.02) { const lose = min(rest / up1, 62 * dt, 0.5 * v) * step(0.6, 1.2, up1); k.vx -= lose * wx / v; k.vz -= lose * wz / v; }
      } else k.skim = max(0, (k.skim || 0) - dt);
      k.load += (min(N, 12) - k.load) * min(1, dt / 0.03);
      if (k.scrub > 0.001) { const q = min(k.scrub, 1.6 * k.scrub * dt / 0.16 + 0.02 * dt); k.scrub -= q; k.vx *= 1 - q; k.vz *= 1 - q; } }      // what a bad landing costs, over the next few tenths
    // it steers with its jet: off the gas it barely turns, and in the air not at all
    const bite = max(S.TURN * (0.3 + 0.7 * min(1, abs(k.thr) * 2.2)) * clamp(V / 2.5, 0, 1) * jet, 0.55 * sand), want = k.st * bite * min(1.7, S.CARVE / max(V, 1));
    k.rate += (want - k.rate) * min(1, dt / 0.13) * (0.06 + 0.94 * max(jet, sand)); k.psi -= k.rate * dt;
    // squat on the way up to planing, lean into turns, and the driver's own balance in the air
    const Ip = M * 0.78, Ir = M * 0.16, trim = 0.13 * exp(-(((V - 3.2) / 2) ** 2)) * (0.3 + max(0, k.thr)) + 0.03 + 0.05 * max(0, k.thr), lean = clamp(k.rate * V * 0.058, -0.58, 0.58);        // he throws his weight into the turn
    k.pv += (tp + 2 * KH * 1.56 * trim * wet - 260 * k.pv - (1 - wet) * M * (1.1 * k.pit + 0.7 * k.pv)) / Ip * dt; k.rv += (tr * 0.4 / Ir + wet * (1 - 0.55 * k.wash) * (46 * (lean - Math.atan(clamp(-hx * c + hz * s, -1.2, 1.2)) * 0.9 - k.rol) - 9 * k.rv) - (1 - wet) * (3.2 * k.rol + 1.9 * k.rv)) * dt;
    k.pv = clamp(k.pv, -5, 5); k.rv = clamp(k.rv, -7, 7); k.pit = clamp(k.pit + k.pv * dt, -1.35, 1.45); if (!k.inWhite && k.pit > 1.05) { k.pit = 1.05; k.pv = min(k.pv, 0); }      // on clean water the driver leans over the bars and keeps the nose from going over
    k.rol += k.rv * dt;
    // a hard landing: how hard, for the splash and the camera
    k.slam = k.hard || 0; k.hard = 0; if (up <= 0) k.wasAir = (k.wasAir || 0) + dt; else if (wet > 0.3) k.wasAir = 0;
    if (wet > 0.3) { const n = k.left || (k.left = {}); n.along = hx * s + hz * c; n.steep = max(n.along, (n.steep || 0) - 0.8 * dt); n.across = -hx * c + hz * s; n.rate = k.rate; n.V = k.V;      // how it left the water: the steepest of the last moments, the slant, the turn
      k.leapt = 0; }
    if (k.wasAir > 0.03 && !(k.skim > 0.119)) launch(k, t);      // not while the wave is still lifting the hull
  }

  /* ---------- the ski in the air ----------
     The surface falls away faster than the ski can, and it is off, with the speed it had: up, along and round. The jet has nothing to push on, so
     from there it is a stone with a driver on it. How far it turns is settled at the lip: the ramp, how hard he leans back and how well he times it
     (Down, the last moments before the lip: too early and he has nothing left), how hard it is carving, and a slant that turns a flip into a roll.
     In the air that spin is only his to share out: the arrow held tucks him in and it goes round faster, let go is slower, the other way he
     stretches out and it goes slowest. His weight alone can tip it a little, and catch it when it is nearly level. */
  const TRICK = { WIND: 0.22, KEEP: 0.62, TIRE: 0.55, FADE: 0.30, TUCK: 1.18, OPEN: 0.96, HOLD: 0.76, SIDE: 0.95, TIP: 0.34, SWING: 0.30, NEAR: 1.0 };
  // WIND, FADE: seconds to wind up and to lose it again; KEEP: how long he can hold it, TIRE: and how long until it is gone; TUCK, OPEN, HOLD: how fast it turns with the arrow held, let go, or held against it;
  // SIDE: how far off straight it may land; TIP, SWING: how far his weight alone tips and turns it (rad); NEAR: how close to level he can catch it (rad)
  const wrapA = a => atan2(sin(a), cos(a)), TAU = 2 * Math.PI, ZERO = { along: 0, across: 0, steep: 0, rate: 0, V: 0 };
  const topRate = V => S.TURN * min(1.7, S.CARVE / max(V, 1));        // the tightest it can turn at this speed
  // What his hands and weight are doing. Returns true while it is in the air
  function stunt(k, dt, t, st, u) {
    k.inU = u; k.inS = st; if (k.flip) { k.wind = 0; return false; } if (k.fly) return true;
    const down = u < -0.3, was = k.gasOff || 0; k.press = down ? (k.press || 0) + dt : 0; k.gasOff = u > 0.3 ? 0 : was + dt; if (u > 0.3 && was > 0.12) k.punch = 0.42; else k.punch = u > 0.3 ? max(0, (k.punch || 0) - dt) : 0;
    const want = down ? 1 - 0.8 * step(TRICK.KEEP, TRICK.KEEP + TRICK.TIRE, k.press) : k.punch > 0 && k.free2 === 1 ? -0.95 : 0;
    k.wind = (k.wind || 0) + clamp(want - (k.wind || 0), -dt / TRICK.FADE, dt / TRICK.WIND);
    const swing = clamp(-k.rate / (0.8 * topRate(k.V)), -1, 1); k.carve = abs(swing) > 0.55 ? min(1, (k.carve || 0) + dt / 0.45) : max(0, (k.carve || 0) - dt / 0.15);      // a spin takes a real carve, held
    return false;
  }
  function launch(k, t) {
    const l = k.left || ZERO, V = k.V, alone = k.free2 === 1 ? 1 : 0.6, ramp = step(0.12, 0.5, max(l.steep, k.vy / max(5, V))) * step(1.2, 5.5, k.vy), wind = k.wind || 0, bite = step(0.10, 0.45, ramp) * (0.72 + 0.28 * ramp), kick = S.FLIP * wind * bite * step(4, 9, V) * alone;
    const slant = clamp(1.6 * l.across / (abs(l.steep) + abs(l.across) + 0.05), -1, 1), over = step(0.35, 0.65, abs(slant)), swing = clamp(-k.rate / (0.8 * topRate(V)), -1, 1);
    const wf = clamp(k.pv, -1.2, 1.2) * 0.5 + kick * (1 - 0.85 * over), wr = clamp(k.rv, -1, 1) * 0.5 - Math.sign(slant) * abs(kick) * over, ww = -k.rate + (S.SPIN * swing - -k.rate) * step(0.5, 1, k.carve || 0) * bite * alone * (abs(k.inS) > 0.3 && Math.sign(-k.inS) === Math.sign(swing) ? 1 : 0);
    k.vy += S.POP * abs(wind) * ramp;
    k.fly = { t: k.wasAir, on: false, tf: 0, tw: 0, tr: 0, wf, ww, wr, lf: wf, lw: ww, lr: wr, tuck: 0, y0: k.y, top: 0, tl: 1, eye: 0, wind, ramp, big: abs(kick), carve: swing, late: 0 }; k.pv = k.rv = k.rate = 0; k.leapt = k.wasAir; k.leapTop = 0; k.air = 1;
  }
  const fallTime = (k, t) => { let T = 0.6; for (let i = 0; i < 4; i++) { const d = k.y - height(k.x + k.vx * T, k.z + k.vz * T, t + T); T = max(0.02, (k.vy + sqrt(max(0, k.vy * k.vy + 2 * G * d))) / G); } return T; };      // seconds until it meets the water ahead of it
  // what can touch the water first: the four corners of the hull, the bow, the tail and the bars. [right, forward, up]
  const FEEL = [[0, 1.25, -0.02], [0, -1.25, -0.02], [0.46, -0.1, -0.02], [-0.46, -0.1, -0.02], [0, 1.4, 0.4], [0, -1.2, 0.45], [0, 0.35, 1.0], [0.3, -0.3, 1.0], [-0.3, -0.3, 1.0]];
  function aloft(k, dt, t, ext, M) {
    const f = k.fly, wind = 0.33 * hypot(k.vx, k.vy, k.vz) / M; f.t += dt; k.leapt = f.t; k.wasAir = f.t; k.air = 1; k.load += (0 - k.load) * min(1, dt / 0.03); k.slam = 0; k.st += (k.steer - k.st) * min(1, dt / 0.09); k.skim = 0; k.sand = 0;
    k.vx -= wind * k.vx * dt; k.vz -= wind * k.vz * dt; k.vy -= (G + wind * k.vy) * dt; if (ext) { k.vx += ext.x / M * dt; k.vz += ext.z / M * dt; }
    k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; k.V = hypot(k.vx, k.vz); f.top = k.leapTop = max(f.top, k.y - f.y0);
    if ((f.eye -= dt) <= 0) { f.eye = 0.03; f.tl = fallTime(k, t); const T = f.tl, x = k.x + k.vx * T, z = k.z + k.vz * T, e = 1.2, s = sin(k.psi + f.tw), c = cos(k.psi + f.tw); f.slope = clamp((height(x + e * s, z + e * c, t + T) - height(x - e * s, z - e * c, t + T)) / (2 * e), -0.7, 0.7); } else f.tl = max(0.02, f.tl - dt);
    const u = k.inU, st = k.inS, kf = abs(u) > 0.3 ? -Math.sign(u) : 0, kw = abs(st) > 0.3 ? -Math.sign(st) : 0, roll = abs(f.lr) > abs(f.lf) && abs(f.lr) > 1.2;
    // one axis. a: the angle so far, w: how fast, L: the spin it left with, home: where he wants it, key: the arrow. All he can add is a bounded shove, and only when it is near level
    const turn = (a, w, L, key, home, tip) => {
      const goes = abs(L) > 1.6, way = Math.sign(L) || 1, with_ = key * way, I = !goes ? 1 : with_ > 0 ? TRICK.TUCK : with_ < 0 ? TRICK.HOLD : TRICK.OPEN; w += (L * I - w) * min(1, dt / 0.10);
      const off = a - home - TAU * Math.round((a - home) / TAU), can = !(goes && with_ > 0) && abs(off) < TRICK.NEAR ? 1 : 0; if (!can) return [w, L];
      const want = 22 * (key * tip * (key < 0 ? 0.6 : 1) - off) - 8.5 * w, shove = clamp(want, -S.SHIFT * tip / 0.34, S.SHIFT * tip / 0.34) * dt / I; return [w + shove * I, L + shove];
    };
    [f.wf, f.lf] = turn(f.tf, f.wf, f.lf, roll ? 0 : kf, 0.08 + 0.45 * (f.slope || 0) - k.pit, TRICK.TIP); [f.ww, f.lw] = turn(f.tw, f.ww, f.lw, kw, wrapA(atan2(k.vx, k.vz) - k.psi), TRICK.SWING); [f.wr, f.lr] = turn(f.tr, f.wr, f.lr, roll ? kf * Math.sign(f.lr) : 0, -k.rol, TRICK.TIP);
    f.tf += f.wf * dt; f.tw += f.ww * dt; f.tr += f.wr * dt;
    f.on = abs(f.tf) > 1.1 || abs(f.tw) > 1.1 || abs(f.tr) > 1.1; f.tuck += ((f.on && (kf || kw) ? 1 : 0) - f.tuck) * min(1, dt / 0.12);
    if (f.t < 0.35) { const wa = water(k.x, k.z, t); if (k.vy > wa.ht + wa.hx * k.vx + wa.hz * k.vz - 0.5 && k.y > wa.h - 0.3) return; }      // still leaving: the tail may brush the lip behind it
    const o = seen(k), b = axes(o.psi, o.pit, o.rol); for (let i = 0; i < FEEL.length; i++) { const [r, w, v] = FEEL[i], x = o.x + b.r[0] * r + b.f[0] * w + b.u[0] * v, y = o.y + b.r[1] * r + b.f[1] * w + b.u[1] * v, z = o.z + b.r[2] * r + b.f[2] * w + b.u[2] * v; if (floor2(x, z, t) - y + (i < 4 ? M * G / (4 * KH) : 0) > 0) return touchdown(k, t, o, b); }
  }
  // which trick that was, from the whole turns it made
  function stuntId(f) { const n = a => Math.round(abs(a) / TAU), a = n(f.tw), b = n(f.tf), c = n(f.tr); return (a > 0) + (b > 0) + (c > 0) > 1 ? { id: 'cork', turns: 1 } : b ? { id: f.tf > 0 ? 'flip' : 'front', turns: b } : c ? { id: 'roll', turns: c } : a ? { id: 'spin', turns: a } : null; }
  // the way it hangs in the air becomes the way it sits, with nothing jumping: same place, same angles, same spin
  function fold(k) {
    const f = k.fly, o = seen(k), b = axes(o.psi, o.pit, o.rol), x = o.x, y = o.y, z = o.z; k.fly = null; k.wind = k.carve = 0; k.wasAir = 0; k.leapt = 0; k.x = x; k.y = y; k.z = z;
    if (hypot(b.f[0], b.f[2]) > 0.05) k.psi = atan2(b.f[0], b.f[2]); k.pit = Math.asin(clamp(b.f[1], -1, 1)); const q = axes(k.psi, k.pit, 0); k.rol = atan2(dot3(b.u, q.r), dot3(b.u, q.u));
    k.pv = clamp(f.wf, -4, 4); k.rv = clamp(f.wr, -4, 4); k.rate = clamp(-f.ww, -3, 3); return b;
  }
  // Back on the water. How it meets it decides everything: the nose against the slope, how far off straight, how hard, and how much it is still turning.
  // They add up. A little of each only costs speed; too much of any, or some of all, and it goes over.
  function touchdown(k, t, o, b) {
    const f = k.fly, wa = water(o.x, o.z, t), n = 1 / hypot(1, wa.hx, wa.hz), up = (b.u[1] - b.u[0] * wa.hx - b.u[2] * wa.hz) * n, nose = Math.asin(clamp((b.f[1] - b.f[0] * wa.hx - b.f[2] * wa.hz) * n, -1, 1)), tilt = Math.asin(clamp((b.r[1] - b.r[0] * wa.hx - b.r[2] * wa.hz) * n, -1, 1));
    const vx = k.vx, vz = k.vz - wa.u, v = hypot(vx, vz), off = abs(wrapA(atan2(b.f[0], b.f[2]) - atan2(vx, vz))) * step(2, 7, v), hit = max(0, (wa.ht + wa.hx * k.vx + wa.hz * k.vz - k.vy) * n), q = stuntId(f), T = f.t, top = f.top;
    const lean = nose + 0.05 * f.wf, bad = { nose: max(0, 0.10 - lean) / 0.62, tail: max(0, lean - 0.42) / 0.68, side: off / TRICK.SIDE, tip: abs(tilt) / 0.85, hard: max(0, hit - 6) / 13, spin: abs(f.ww) / 9 }; let sum = 0, why = 'nose'; for (const i in bad) { sum += bad[i] ** 2; if (bad[i] > bad[why]) why = i; }
    const over = up < 0.1, rough = k.rough = sum, dbg = (k.bad = { ...bad, hitv: hit, nosev: nose, upv: up, V: v, T }), turned = max(abs(f.tf), abs(f.tr)), left = turned % TAU; fold(k); k.hard = clamp((hit - 2.5) / 7, 0, 1) * (T > 0.2 ? 1 : 0); k.give = 0.55;
    if (!over && rough < 1) {
      const clean = rough < 0.32; if (q) k.did = { ...q, t: T, top, clean }; else if (T > 0.75) k.did = { id: 'jump', turns: 0, t: T, top, clean };
      k.scrub = 0.45 * rough; k.rv -= (tilt > 0 ? 1 : -1) * 2.2 * min(1, rough); k.pv -= 0.9 * bad.hard + 1.2 * bad.nose; return;
    }
    const trick = f.on && turned > 1.1, across = -vx * cos(k.psi) + vz * sin(k.psi), from = k.rol;
    k.scrub = 0.5; k.flip = { t: 0, how: 'side', dir: Math.sign(abs(from) > 0.6 ? from : across) || 1, h: 1, from, splash: true,
      why: over ? 'The ski landed upside down' : why === 'nose' ? 'The nose went under' : why === 'side' || why === 'spin' ? 'The ski landed sideways' : why === 'tail' ? 'The ski landed on its tail' : why === 'tip' ? 'The ski landed on its edge' : 'The ski came down too hard',
      tip: !trick || !over && (why === 'side' || why === 'spin') ? why === 'spin' ? 'side' : over ? 'tip' : why : turned < TAU - 0.4 ? f.big < 0.72 * S.FLIP ? abs(f.wind) < 0.6 ? 'early' : 'weak' : 'short' : left < Math.PI ? 'over' : 'short' };
  }
  // the ski as it looks right now, part way through a trick
  function seen(k) {
    const f = k.fly, tw = f ? f.tw : 0, tf = f ? f.tf : 0, tr = f ? f.tr : 0; if (!tw && !tf && !tr) return k;
    const o = Object.create(k), H = S.MID; o.fly = f; o.psi = k.psi + tw; o.pit = k.pit + tf; o.rol = k.rol + tr;
    if (f) { const a = axes(k.psi, k.pit, k.rol).u, b = axes(o.psi, o.pit, o.rol).u; o.x = k.x + H * (a[0] - b[0]); o.y = k.y + H * (a[1] - b[1]); o.z = k.z + H * (a[2] - b[2]); } return o;
  }

  /* ---------- the ski in the surf ----------
     Small whitewater is punched through: straight at it, with speed. Too big, and it stops the ski and throws it back; much too big, or met at
     an angle, and it rolls it. So: go round the end, over the shoulder before it breaks, or sit inside and wait for a small one. */
  const HIT = { straight: 0.55 };                                    // how square on he has to be: within about 55 degrees
  function plow(u) { return sqrt(S.PLOW) * (1.12 + 0.088 * clamp(u, 0, 15)); }          // height of whitewater, metres, it can get over at u m/s: head high at an ordinary pace
  function whiteAt(x, z, t) {                                          // the front of the whitewater here: its height, or 0
    const p = parts(x, z, t); return p.c > 0.35 && p.s > -0.8 && p.s < 1.25 * p.H + 0.9 ? p.H : p.q > 0.35 && p.c <= 0.35 && p.s > -0.3 && p.s < reach(p) * 1.15 && p.br > 0.5 ? p.H * 1.1 : 0;
  }
  function surf(k, dt, t) {
    if (k.flip) { if (k.flip.splash) { k.flip.splash = false; return 'side'; } return null; } k.free = max(0, (k.free || 0) - dt); k.spared = max(0, (k.spared || 0) - dt); k.over = max(0, (k.over || 0) - dt);      // over: bouncing across the top of one it has got the better of
    const h = whiteAt(k.x, k.z, t), p = parts(k.x, k.z, t), f = foamOf(p, p.s); k.wash += (clamp(f, 0, 1) - k.wash) * min(1, dt / 0.12); let hit = null;
    if (h > 0.30 && !k.inWhite && k.y < height(k.x, k.z, t) + 0.9) {
      const face = -cos(k.psi), u = -k.vz, can = plow(u); k.inWhite = 1; hit = 'shove'; if (k.fly) fold(k);
      if (face > HIT.straight) { if (h <= can) hit = 'punch'; else if (h > 1.7 * can) hit = 'back'; else hit = 'stop'; }
      else if (face < -0.86) { if (h > 1.8 * plow(8)) hit = 'side'; }
      else if (h > 1.12 * plow(6)) hit = 'side';                      // caught broadside: only the bigger ones roll it
      if (k.spared > 0 && (hit === 'side' || hit === 'back')) { hit = 'stop'; k.spared = 0; }      // just climbed back on: he turns it to the beach and holds on
      const v = clamp(h / 2.5, 0.3, 1.5);
      if (hit === 'punch') { const lose = 0.08 + 0.30 * h / can; k.vz += (0.20 * W.C - k.vz) * lose; k.vx *= 1 - 0.5 * lose; k.vy = max(k.vy, 0) + 0.8 + 1.1 * h; k.pv = 0.5 + 0.35 * h; k.pit = min(k.pit, 0.5); k.over = 1.8; k.rv += (Math.random() - 0.5) * 1.2; k.free = 1.6; }
      else if (hit === 'stop') { k.vz = 0.72 * W.C; k.vx *= 0.4; k.vy += 1.6; k.pv = 1.4; k.pit = min(k.pit, 0.6); k.rv += (Math.random() - 0.5) * 2; k.free = 1.4; }
      else if (hit === 'back' || hit === 'side') { k.vz = 0.8 * W.C; k.vx *= 0.4; k.vy += 2.4 * v; k.flip = { t: 0, how: hit, dir: hit === 'side' ? Math.sign(sin(k.psi)) || 1 : 1, h }; }
      k.hitH = h; k.hit = hit;
    } else if (h > 0) { if (!k.flip && !(k.over > 0)) { const a = 0.9 * clamp(h / 2, 0.2, 1) / S.PLOW; k.vz += (0.75 * W.C - k.vz) * min(1, a * dt); k.rv += sin(t * 9.1) * 2.6 * a * dt * 6; k.pv += sin(t * 7.3) * 1.6 * a * dt * 6; } }
    else k.inWhite = 0;
    if (k.free > 0) { k.pit = min(k.pit, 0.75); k.rol = clamp(k.rol, -0.7, 0.7); if (k.pit > 0.7) k.pv = min(k.pv, 0); }
    if (!k.flip && !(k.free > 0) && (abs(k.rol) > 1.25 || k.pit > 1.30)) { k.flip = { t: 0, how: k.pit > 1.3 ? 'back' : 'side', dir: Math.sign(k.rol) || 1, h: 1 }; hit = k.hit = k.flip.how; }
    return hit;
  }
  // Upside down: dragged along with the foam until it lets go, then righted and climbed back onto.
  function rolled(k, dt, t) {
    const F = k.flip, h = height(k.x, k.z, t), f = foam(k.x, k.z, t); F.t += dt; k.thr = 0; k.rate *= 1 - 2 * dt; k.psi -= k.rate * dt; k.wash += (f - k.wash) * min(1, dt / 0.2); k.air = 0; k.slam = 0;
    const u = W.C * h / (W.D + h); k.vz += ((f > 0.25 ? 0.44 * W.C : u) - k.vz) * min(1, 1.4 * dt); k.vx *= 1 - 0.9 * dt; k.x += k.vx * dt; k.z += k.vz * dt; k.V = hypot(k.vx, k.vz);
    if (F.up === undefined && !F.keep && F.t > 2.4 && (f < 0.25 && whiteAt(k.x, k.z, t) < 0.6 || F.t > 9)) F.up = 0;
    const over = F.dir * Math.PI; if (F.up !== undefined) F.up += dt;
    const from = F.from || 0, roll = F.up === undefined ? min(1, F.t / (F.from === undefined ? 0.75 : 0.35 + 0.13 * abs(over - F.from))) : max(0, 1 - F.up / 1.1), e = roll * roll * (3 - 2 * roll);
    if (F.how === 'back' && F.up === undefined) { k.pit += (0 - k.pit) * min(1, dt * (F.t > 0.5 ? 4 : 0)); if (F.t < 0.5) k.pit = min(1.4, k.pit + 4.5 * dt); } else k.pit += (0 - k.pit) * min(1, 3 * dt);
    k.rol = (F.up === undefined ? from * (1 - e) : 0) + over * e + 0.10 * sin(t * 3.1) * (1 - e); k.y += (h + (F.t < 0.6 && F.from === undefined ? 0.9 * sin(F.t / 0.6 * Math.PI) : 0) - 0.08 * e - k.y) * min(1, 9 * dt); k.vy = 0; k.pv = k.rv = 0;
    if (F.up > 1.5) { k.flip = null; k.spared = 9; k.rol = k.pit = 0; k.inWhite = 1; }
  }

  /* ---------- rope ---------- */
  const ROPE = 11;
  function rope(k, r) {
    const kx = k.x - S.TAIL * sin(k.psi), kz = k.z - S.TAIL * cos(k.psi), ky = k.y + S.TIE;
    const hx = r.x + 0.45 * sin(r.psi), hz = r.z + 0.45 * cos(r.psi), hy = r.y + 0.35 + 0.7 * r.stand;
    const dx = kx - hx, dy = ky - hy, dz = kz - hz, d = hypot(dx, dy, dz) + 1e-6;
    const rate = ((k.vx - r.vx) * dx + (k.vz - r.vz) * dz) / d;
    const T = d > ROPE ? clamp(520 * (d - ROPE) + 230 * rate * min(1, (d - ROPE) / 0.12), 0, 2200) : 0;
    return { T, d, x: T * dx / d, y: T * dy / d, z: T * dz / d, a: [kx, ky, kz], b: [hx, hy, hz], dir: atan2(dx, dz) };
  }

  /* ---------- the whole scene ---------- */
  // mode: 'tow' (you drive) -> 'ride' (you foil) -> 'down'
  // How much help the foiler gets; the ski drives the same in every mode. stress: how easily he is upset on the rope;
  // hp, hd: balance done for you (height, climb); turn: back pressure added in turns; calm: size of the random knocks;
  // forgive: how bad a touchdown may be; damp: steadier side to side; glide: push when the wave lets go of you (N).
  const LEVELS = {
    easy: { stress: 0.55, hp: 0.6, hd: 0.6, turn: 1, calm: 0.3, forgive: 2, damp: 0.5, glide: 70, wob: 0.55, bank: 0.9, land: 1.5, any: true, spot: 0.92, skid: 3, level: 0.5, brace: 0.9 },
    medium: { stress: 0.78, hp: 0.32, hd: 0.46, turn: 0.95, calm: 0.65, forgive: 1.35, damp: 0.25, glide: 30, wob: 0.8, bank: 0.95, land: 1.2, spot: 0.45, skid: 1.1, level: 0, brace: 0.68 },
    hard: { stress: 1, hp: 0.05, hd: 0.2, turn: 0.95, calm: 1, forgive: 1, damp: 0, glide: 0, wob: 1, bank: 0.95, land: 0.72, spot: 0, skid: 0.75, level: 0, brace: 0.5 },
  };
  function setLevel(g, name) { g.level = LEVELS[name] ? name : name === 1 ? 'medium' : 'hard'; g.lv = LEVELS[g.level]; }
  // Keep a body out of the support boat. Returns how hard it hit.
  function bump(b, m, pad) {
    const s = sin(b.psi), c = cos(b.psi), dx = m.x - b.x, dz = m.z - b.z, along = dx * s + dz * c, off = dx * c - dz * s, L = b.len + pad, B = b.half + pad;
    if (abs(along) > L || abs(off) > B) return 0;
    const pa = L - abs(along), po = B - abs(off), q = pa < po ? Math.sign(along) || 1 : Math.sign(off) || 1, nx = pa < po ? s * q : c * q, nz = pa < po ? c * q : -s * q, p = min(pa, po), vn = min(0, m.vx * nx + m.vz * nz);
    m.x += nx * p; m.z += nz * p; m.vx -= 1.2 * vn * nx; m.vz -= 1.2 * vn * nz; return -vn;
  }
  function newGame(level, o) {
    const g = { wind: 1, pumpT: -1, offSide: 1, t: 0, mode: 'tow', up: false, hold: 1, pull: 0, stress: null, blend: 0, over: 0, rideT: 0, why: null, still: 0 };
    const K = W.k, x0 = 4 - (W.both ? 0 : 8), z0 = -215 * K;
    // start in the flat 48 m ahead of a wave, so it arrives soon after the foiler gets up
    g.t = (z0 - ROPE - 1.6 - 48 * K + W.L * (6 + floor((o && o.wave || 0) * NW))) / W.C; g.ski = newSki(x0, z0, 0, g.t); g.rider = newRider(x0, z0 - ROPE - 1.6, 0, g.t);
    if (o && o.boat) {                                               // alongside the support boat, out the back and off to one side of the peak
      const q = !W.both || o.side < 0 ? -1 : 1, psi = -0.75 * q, fx = sin(psi), fz = cos(psi), x = 104 * K * q, z = -205 * K, n = ROPE + 1.5;
      g.t = W.L / W.C * floor((o.wave || 0) * NW) + 3;
      g.rider = newRider(x, z, psi, g.t); g.ski = newSki(x + fx * n, z + fz * n, psi, g.t);
      g.boat = { x: x + fx * 4.2 + fz * 4.9 * q, z: z + fz * 4.2 - fx * 4.9 * q, psi, len: 4.5, half: 1.5 };
    }
    setLevel(g, level); g.rope = rope(g.ski, g.rider); g.on = true; if (o && o.solo) { g.mode = 'solo'; g.on = false; g.rope.T = 0; }
    return g;
  }

  // As the tube pinches behind him the air in it has only one way out: a push in the back.
  const spit = (p, deep) => max(0, sin(0.1 * p.zp / W.k + 4 * PH[p.id])) * step(0.35, 0.8, deep);
  // The pocket carries him along the wall at about the pace the wave breaks. A high line is quicker and runs ahead of the foam, a low one is slower and
  // drops him back into it. Left alone he keeps his height on the wall; leaning takes him up or down it. (m/s2, along the wave and towards the beach)
  function pocket(r, t, lean) {
    const p = parts(r.x, r.z, t), sd = r.x < OFF[p.id] ? -1 : 1, V = (W.both || sd < 0 ? W.PEEL : W.PEEL2) * FAST[p.id], on = step(1.05 * p.w, 0.8 * p.w, p.s);
    return [on * clamp(1.2 * (sd * V * (0.42 + 1.95 * clamp(prof(p, p.s) / p.H, 0, 0.5)) + sd * 3 * (r.spit || 0) - r.vx), -5, 5), on * clamp(1.6 * (W.C - r.vz) * (1 - 0.6 * min(1, abs(lean))), -5, 6)];
  }
  // Pumping: push down and spring up for a burst of speed. Each one costs breath, which comes back slowly.
  const PUMP = 0.45;
  function effort(g, dt, inp) {
    const r = g.rider; g.wind = min(1, g.wind + 0.06 / sqrt(F.BREATH) * dt);
    if (inp.pump && g.pumpT < 0 && (r.wet < 0.5 || r.V > 0.45 * F.VS)) { g.popping = r.wet >= 0.5;      // from the surface a pump is a shove that gets the board moving and pops it back up
      g.pumpT = 0; g.pumpK = 0.12 + 0.88 * g.wind; g.wind = max(0, g.wind - 0.17 * F.BREATH); }
    let f = g.lv.glide * clamp(1.3 - push(r), 0, 1) * clamp((10 * W.SPEED - r.V) / 2, 0, 1) * (1 - r.wet), up = 0;
    if (g.pumpT >= 0) {
      const u = (g.pumpT += dt) / PUMP;
      if (u >= 1) g.pumpT = u > 1.35 ? -1 : g.pumpT;
      else if (g.popping) { f += 760 * F.PUMPF * max(0.5, g.pumpK) * sin(Math.PI * u); up = 420 * sin(Math.PI * u); }
      else { f += 230 * F.PUMPF * g.pumpK * sin(Math.PI * u); up = -260 * g.pumpK * sin(2 * Math.PI * u); }
    }
    if (r.hol > 0.01) up += r.hol * g.lv.brace * F.M * clamp(44 * (F.CLEAR - r.clr) - 12 * r.clrv, -34, 20);      // low and wide in the barrel, he rides the bumps of the wall with his legs. Where he goes on it is still up to him
    const c = r.hol > 0.01 ? pocket(r, g.t, inp.lean || 0) : [0, 0], hm = F.M * g.lv.brace * (r.hol || 0);
    return { x: f * sin(r.psi) + hm * c[0], y: up + (g.pop = spring(g, dt, inp)) * F.M * G * 0.7, z: f * cos(r.psi) + hm * c[1], m: g.pop * POP, ride: true };
  }
  // The pop. A wing only pushes while it is in the water, so all he can add to the climb is one good shove off it with his legs, on the way out.
  // The shove is as big as the crouch before it: from sinking his weight forward first, or, much better, from a pump that springs up as the wing comes out.
  const SLOW = 0.88, PUSH = 0.42, POP = 2200;                       // too slow to leave the water, against the jump mark; seconds the shove lasts; how hard his back foot tips the wing up into it (N m)
  function spring(g, dt, inp) {
    const r = g.rider, sy = inp.sy === undefined ? (inp.fwd || 0) : inp.sy, u = g.pumpT >= 0 && !g.popping ? g.pumpT / PUMP : -1, k = g.pumpK || 0;
    g.coil = max((g.coil === undefined ? 0.35 : g.coil) + (0.35 - (g.coil || 0)) * min(1, dt / 0.5), u >= 0 && u < 0.75 ? 0.35 + 0.65 * k * step(0, 0.35, u) : 0, 0.35 + 0.25 * clamp(sy, 0, 1));
    if (sy > -0.5 || r.dep > 0.62 || r.wet > 0.2 || r.V < SLOW * JUMP.V) { g.push = 0; return 0; }
    g.push = min(PUSH, (g.push || 0) + dt); return g.coil * step(0.5, 0.85, -sy) * sin(Math.PI * step(-0.15, 1, g.push / PUSH)) * clamp(r.dep / 0.06, 0, 1) * F.PUMPF ** 0.4;      // over in a moment: then they are straight, and there is no more to give
  }

  /* ---------- in the barrel ----------
     There is room under a big hollow lip, and only there. He ducks by himself; everything else is up to the player: stay just behind
     the falling edge, ahead of the place where the tube shuts, on the part of the face where the roof clears his head. */
  const HEAD = { up: 1.62, down: 0.98 };                             // top of his head above the deck, standing and tucked right down
  function barrel(g, dt) {
    const r = g.rider, o = lip(r.x, r.z, g.t); g.lip = o;
    let ahead = null; if (!o) { const p = parts(r.x, r.z, g.t); if (p.hol >= 0.2 && p.d < 6 * W.k && p.d > -20 * W.k && p.s > 0 && p.s < reach(p) * 1.1 && p.c < 0.1) ahead = p; }      // about to go under: duck early
    r.duck = (r.duck || 0) + ((o || ahead ? 1 : 0) - (r.duck || 0)) * min(1, dt / (o || ahead ? 0.16 : 0.45));
    const was = g.inTube; g.inTube = !!o && o.q > 0.12 && r.clr < 1.2;
    r.rs = o ? o.s : 1e9;
    if (g.inTube) {
      g.tube = (g.tube || 0) + dt; g.tubeNow = (was ? g.tubeNow : 0) + dt; g.tubeBest = max(g.tubeBest || 0, g.tubeNow); g.tubeDeep = o.deep; r.spit = spit(parts(r.x, r.z, g.t), o.deep);
      const room = o.roof - (r.y + mix(HEAD.up, HEAD.down, r.duck) * cos(r.ph)), slack = 0.10 + 0.16 * (r.forgive - 1) + 0.1 * (W.k - 1);
      g.room = room;
      if (room < -slack && g.blend < 0.4) r.down = o.s > 0.72 * o.tip ? 'The lip landed on you' : 'Clipped by the lip';
      else if (o.c > 0.30) r.down = 'The barrel shut on you';
    } else { g.tubeDeep = r.spit = 0; if (was) g.madeIt = g.tubeNow > 0.8 ? { s: g.tubeNow, t: g.rideT } : g.madeIt; }
  }

  /* ---------- the pick-up ----------
     After a fall the player takes the ski. It runs to the swimmer by itself unless the arrows are used; come alongside slowly and he
     grabs the sled. Then it is the player's job to get out the back, round the break or between waves, and drop him in for the next one. */
  const GRAB = { near: 3.4, V: 5 };
  // How long a wave of this height keeps him under: 3 seconds for a small one, 6 for a giant.
  const pinned = H => 3 + 3 * clamp((H - 1.5) / 7.5, 0, 1);
  // Broken water takes him with it: how fast, and which way. Most of it is towards the beach, some along the wave, the way it is peeling. A bigger wave takes him further.
  function sweep(x, w) { const v = W.C * (0.30 + 0.50 * clamp(w.H / 10, 0, 1)); return [(x < OFF[w.id] ? -1 : 1) * 0.35 * v, v]; }
  const swimmer = g => { const s = g.swim || [g.rider.x, g.rider.z]; return [s[0], min(s[1], shoreZ(s[0]) - 14)]; };      // never past waist deep
  // The outside, beyond where waves start to break: the only place to drop him in.
  function outBack(x, z, t) { const p = parts(x, z, t); return z < W.B0 - 34 * W.k && foamOf(p, p.s) < 0.05; }
  // Seconds until whitewater or a throwing lip next comes through a place, looking `ahead` seconds on.
  function danger(x, z, t, ahead) { for (let a = 0; a <= ahead; a += 0.4) { const p = parts(x, z, t + a); if (foamOf(p, p.s) > 0.22 && p.H > max(0.5, 0.5 * W.k) || p.e > 0.72 && p.s > -1.5 && p.s < p.w && p.d < 5 * W.k) return a; } return ahead; }
  // The channel beside the break, level with a place: the nearest water that no wave breaks in.
  function safeSpot(x, z, side) {
    const xr = x, clear = z < W.B0 - 15 * W.k || z > 306 * W.k, run = clamp(z - W.B0, 0, 315 * W.k) / W.C, open = clear ? 0 : run * W.PEEL * 1.14 + W.off + 24 * W.k, back = W.both || clear ? open : 84 * W.k;
    const l = min(xr, -open), r = max(xr, back), sd = side || (xr - l <= r - xr ? -1 : 1);      // a one-way wave leaves deep water close behind the peak
    return [x - xr + (sd < 0 ? l : r), z];
  }
  // Drive towards a velocity. Everything the driver does by himself goes through here.
  function helm(k, vx, vz, dt) {
    const V = hypot(vx, vz), a = atan2(vx, vz), e = V > 0.6 ? atan2(sin(a - k.psi), cos(a - k.psi)) : 0, go = V * (0.30 + 0.70 * max(0, cos(e)));
    k.steer = clamp(-e * 1.7, -1, 1); k.thr = clamp(k.thr + clamp((28 * go + 24 * go * go) / S.THRUST + 0.17 * (go - k.V) - k.thr, -2.4 * dt, 1.8 * dt), -0.35, 1);
  }
  // While you ride he shadows you: out ahead on the open shoulder, just over the back of your wave, ready to come in.
  function shadow(g, dt) {
    const k = g.ski, r = g.rider, down = g.mode === 'down', me = down ? swimmer(g) : [r.x, r.z], p = parts(me[0], me[1], g.t), K = W.k; if (k.flip) return;
    if (g.over < 3 && abs(r.vx) > 1.2) g.offSide = r.vx > 0 ? 1 : -1;
    const sd = !W.both ? -1 : g.offSide || 1; let tx, tz, vx = 0, vz = 0;
    if (!down && p.grow > 0.05 && g.over < 400) {                      // on the wave with you
      const lead = max(p.d + 26 * K, 40 * K); tx = me[0] + sd * (lead - p.d); tz = me[1] - p.s + (g.over < 2.2 ? 16 * K : -14 * K); vz = W.C; vx = r.vx;
    } else { const q = safeSpot(me[0], me[1], down ? 0 : sd); tx = q[0]; tz = q[1]; if (hypot(tx - me[0], tz - me[1]) < 16) { tx = me[0] + sd * 16; tz = me[1] - 6; } if (!down) { vx = r.vx; vz = r.vz; } }
    let dx = tx - k.x, dz = tz - k.z; const d = hypot(dx, dz), kp = d > 60 * K ? 0.9 : 0.55; vx += dx * kp; vz += dz * kp;
    const rx = k.x - me[0], rz = k.z - me[1], rd = hypot(rx, rz) + 0.01; if (rd < 13) { const a = (13 - rd) * 1.3; vx += rx / rd * a; vz += rz / rd * a; }      // never across your line
    // do not sit where the next wave lands: if whitewater is on its way, get out wide
    if ((g.eyeT = (g.eyeT || 0) - dt) <= 0) { g.eyeT = 0.3; g.warned = danger(k.x, k.z, g.t, 5) < 5; } if (g.warned) { vx += sd * 9 * W.SPEED; if (vz < 0) vz *= 0.3; }
    const top = 15.5, V = hypot(vx, vz); if (V > top) { vx *= top / V; vz *= top / V; } if (down && d < 5) vx = vz = 0;
    helm(k, vx, vz, dt);
  }
  function startRescue(g) {
    if (g.mode !== 'down') return false;
    const k = g.ski, s = swimmer(g), far = 95 * sqrt(W.k); g.mode = 'rescue'; g.phase = 'fetch'; g.on = false; g.phaseT = 0; g.idle = 9; g.pull = 0; g.hold = 1; g.stress = null; g.up = false; g.spill = null; g.plan = null;
    if (!k.flip && (hypot(k.x - s[0], k.z - s[1]) > far * 1.6 || danger(k.x, k.z, g.t, 9) < 7)) {       // too far off, or a wave is about to land on it: start in the channel nearest to him instead
      const q = safeSpot(s[0], s[1]), dx = q[0] - s[0], l = abs(dx), x = s[0] + (l < 30 ? (Math.sign(dx) || -1) * 34 : dx), psi = atan2(s[0] - x, s[1] - q[1] + 0.01); Object.assign(k, newSki(x, q[1] - 8, psi, g.t)); k.vx = 2 * sin(psi); k.vz = 2 * cos(psi); k.V = 2; g.moved = true;
    }
    if (!k.flip) { const psi = atan2(s[0] - k.x, s[1] - k.z); Object.assign(k, newSki(k.x, k.z, psi, g.t)); g.moved = true; }      // sat still, nose towards him. The rest is up to the player
    k.steer = 0; follow(g); return true;
  }
  // While he is not foiling, his place is wherever the swimmer or the sled is.
  function follow(g) {
    const k = g.ski, r = g.rider, s = g.phase === 'carry' ? [k.x - 2.7 * sin(k.psi), k.z - 2.7 * cos(k.psi)] : swimmer(g);
    r.x = s[0]; r.z = s[1]; r.y = height(r.x, r.z, g.t); r.vx = k.vx; r.vz = k.vz; r.vy = 0; r.V = r.flow = k.V; r.psi = k.psi; r.th = r.ph = 0; r.air = r.fall = r.land = null; r.wet = 1; r.w = 0; r.foam = foam(r.x, r.z, g.t); r.skid = 0; r.duck = 0;
    r.dep = F.MAST; g.rope = rope(k, r); g.rope.T = 0;
  }
  // Would a straight run in from here stay clear of every wave? Follows the ski along the line, with the time it takes, and leaves `spare` seconds to grab him.
  function clearRun(k, s, t, spare, bold) {
    const dx = s[0] - k.x, dz = s[1] - k.z, d = hypot(dx, dz), T = d / 11.5 + 1, hit = (x, z, tt) => { const p = parts(x, z, tt); return foamOf(p, p.s) > 0.22 && p.H > (bold ? 1.4 : 0.5) || p.e > 0.72 && p.s > -1.5 && p.s < p.w && p.d < 5 * W.k; };
    for (let a = 0; a < T + spare; a += 0.35) { const f = min(1, a / T); if (hit(k.x + dx * f, k.z + dz * f, t + a) || a < T && hit(k.x + dx * f, k.z + dz * f, t + a + 0.7)) return false; }
    return true;
  }
  // Going in for him by itself. The way in is behind a wave: wait at the edge a little further out, let one go by, and follow it in at an angle.
  function stage(k, s, t, bold) {
    let best = null; const K = W.k, sd = k.x >= s[0] ? 1 : -1;            // from the side he is on: never across the break
    for (let i = 0; i <= 9; i++) {
      const z = s[1] - i * 22 * K, q = safeSpot(s[0], z, sd), x = q[0] + (abs(q[0] - s[0]) < 12 ? sd * 12 : 0), there = hypot(x - k.x, z - k.z) / 12, run = hypot(x - s[0], z - s[1]) / 11.5;
      if (best && there + run > best.T) continue;
      for (let w = there; w < there + 13; w += 1.1) { if (best && w + run > best.T) break; if (clearRun({ x, z }, s, t + w, 2.8, bold)) { best = { x, z, T: w + run }; break; } }
    }
    return best;
  }
  function fetch(g, dt) {
    const k = g.ski, s = swimmer(g), dx = s[0] - k.x, dz = s[1] - k.z, d = hypot(dx, dz), P = g.plan || (g.plan = { go: false, t: 0, wait: 0, at: 0, q: null });
    if ((P.t -= dt) <= 0) {
      P.t = 0.3; const bold = P.wait > 30 ? 1 : 0;
      if (P.go) { if (d > 9 && !clearRun(k, s, g.t, 0.4, bold)) { P.go = false; P.at = 0; } } else P.go = clearRun(k, s, g.t, P.wait > 22 ? 1.4 : 2.8, bold);
      if (!P.go && (P.at -= 0.3) <= 0) { P.at = 2.4; P.q = stage(k, s, g.t, bold) || P.q; }
      P.near = danger(k.x, k.z, g.t, 5) < 4;
    }
    if (!P.go) {
      P.wait += dt; const safe = safeSpot(k.x, k.z), q = P.q || safe, wide = abs(k.x - s[0]) < abs(safe[0] - s[0]) - 6 && P.near; let ex = q.x === undefined ? q[0] - k.x : q.x - k.x, ez = (q.z === undefined ? q[1] : q.z) - k.z;
      if (wide) return away(k, dt, P, g.t);                              // a wave is coming: out sideways first, running ahead of it
      const e = hypot(ex, ez), v = min(14, 0.7 * e); helm(k, e > 3 ? ex / e * v : 0, e > 3 ? ez / e * v : 0, dt); g.waiting = e < 14; return;
    }
    g.waiting = false; const V = d < GRAB.near + 1.2 ? 1.5 : clamp((d - 2.6) * 0.62, 2, 14.5); helm(k, dx / d * V, dz / d * V, dt);
  }
  // Got him and nobody at the bars: out to the channel and wait there. With a wave on the way, run ahead of it at an angle, as fast as it travels.
  function away(k, dt, mem, t) {
    const q = safeSpot(k.x, k.z), ex = q[0] - k.x, far = abs(ex); if ((mem.eyeT = (mem.eyeT || 0) - dt) <= 0) { mem.eyeT = 0.25; mem.due = danger(k.x, k.z, t, 9); }
    if (far < 5 && mem.due > 8) return helm(k, 0, 0, dt);
    const vz = mem.due < 7 ? W.C * mix(1.08, 0.7, step(4, 7, mem.due)) : 0, V = min(15.5, 4 + 0.6 * far + vz), vx = sqrt(max(4, V * V - vz * vz)); helm(k, Math.sign(ex || -1) * vx, vz, dt);
  }
  function rescue(g, dt, inp) {
    const k = g.ski, s = swimmer(g), d = hypot(s[0] - k.x, s[1] - k.z), u = clamp(inp.gas || 0, -1, 1), st = clamp(inp.steer || 0, -1, 1);
    g.phaseT += dt; g.over += dt; g.idle = u || abs(st) > 0.05 ? 0 : g.idle + dt; g.waiting = false;
    k.free2 = g.phase === 'fetch' && !g.self ? 2 : 0;      // 1 nobody else about, 2 on the way to a pick-up, 0 with somebody on the rope or the sled
    if (inp.tricks) stunt(k, dt, g.t, st, u);
    if (k.flip || k.fly) { /* upside down or in the middle of a trick: nothing to steer */ }
    else if (g.dropping) {                                            // ease to a stop, then he slides off the back with the handle
      const along = k.vx * sin(k.psi) + k.vz * cos(k.psi); g.easing = (g.easing || 0) + dt;      // the brake is gas the other way from how it is moving, or a ski shoved backwards by a wave would never stop
      k.steer = 0; k.thr += ((k.V > 2 ? -0.3 * Math.sign(along) : 0) - k.thr) * min(1, dt / 0.2);
      if (k.V < 2.6) { g.easing = 0; return void drop(g); }
      if (g.easing > 7 || !outBack(k.x, k.z, g.t)) g.dropping = false;                   // it is taking too long, or a wave got him: the ski is his again
    } else if (g.self && g.idle > 1.4 && g.phase === 'fetch') fetch(g, dt);      // self: only the tests let the ski drive itself
    else if (g.self && g.phase === 'carry' && g.idle > (g.due < 7 ? 0.5 : 2.5) && !outBack(k.x, k.z, g.t)) away(k, dt, g, g.t);
    else trigger(k, u, st, dt);
    stepSki(k, dt, g.t, null, g.phase === 'carry' ? 85 : 0); const hit = surf(k, dt, g.t); if (hit) g.skiHit = hit;
    if (g.boat) bump(g.boat, k, 0.9);
    if (k.flip && g.phase === 'carry') { g.phase = 'fetch'; g.phaseT = 0; g.idle = 0; g.dropping = false; g.swim = [k.x + 1.5 * k.flip.dir, k.z + 1.2]; g.spill = { x: g.swim[0], z: g.swim[1] }; g.plan = null; }      // over he goes too
    follow(g);
    if (g.phase === 'fetch' && !k.flip) {
      const sx = k.x - 1.6 * sin(k.psi) - s[0], sz = k.z - 1.6 * cos(k.psi) - s[1];
      if (min(d, hypot(sx, sz)) < GRAB.near && !g.held && k.V < GRAB.V && g.phaseT > 1.0) { g.phase = 'carry'; g.phaseT = 0; g.from = null; g.idle = 0; g.due = danger(k.x, k.z, g.t, 9); g.eyeT = 0; follow(g); }
    }
    g.canDrop = g.phase === 'carry' && !g.dropping && !k.flip && g.phaseT > 0.8 && outBack(k.x, k.z, g.t);
    if (inp.release && g.canDrop) { g.dropping = true; g.easing = 0; g.canDrop = false; }
  }
  // Just the ski and the waves: nobody on the rope, nobody to fetch.
  function solo(g, dt, inp) {
    const k = g.ski, r = g.rider, u = clamp(inp.gas || 0, -1, 1); g.over += dt; k.free2 = 1; const st = clamp(inp.steer || 0, -1, 1); if (inp.tricks) stunt(k, dt, g.t, st, u); if (!k.fly) trigger(k, u, st, dt);
    stepSki(k, dt, g.t, null, 0); const hit = surf(k, dt, g.t); if (hit) g.skiHit = hit; if (g.boat && !k.flip && !k.fly) bump(g.boat, k, 0.9);
    r.x = k.x; r.z = k.z; r.y = k.y; r.vx = k.vx; r.vz = k.vz; r.vy = 0; r.V = r.flow = k.V; r.psi = k.psi; r.th = r.ph = 0; r.air = r.fall = r.land = null; r.wet = 1; r.w = 0; r.foam = 0; r.skid = 0; r.duck = 0;
  }
  // A thumb throttle: squeeze and it goes, let go and it settles, pull back and it brakes.
  // Leaning back up a wave with nobody else about he stays on the gas: Down is his weight there, not the brake.
  function trigger(k, u, st, dt) { k.steer = st; if (k.free2 === 1 && u < 0 && k.V > 5 && (k.press < 0.35 || k.press < 1.1 && k.left && k.left.steep > 0.07)) return; k.thr = clamp(k.thr + clamp((u > 0 ? 0.95 * u : u < 0 ? -0.35 : 0) - k.thr, -2.6 * dt, 1.7 * dt), -0.35, 1); }
  // Back on the rope: he is in the water behind the sled, handle in hand, and the slack pays out as the ski moves off.
  function drop(g) {
    g.out = g.shaky = g.softT = 0; g.free = g.past = g.going = g.soft = false; g.slip = ''; const k = g.ski; g.mode = 'tow'; g.on = true; g.dropping = g.canDrop = g.up = g.wasRide = g.inTube = g.let = false; g.phase = null; g.swim = null; g.boat = g.boat || null;
    g.rider = newRider(k.x - 4.6 * sin(k.psi), k.z - 4.6 * cos(k.psi), k.psi, g.t); g.rider.vx = k.vx; g.rider.vz = k.vz; k.thr = 0;
    Object.assign(g, { hold: 1, pull: 0, stress: null, blend: 0, over: 0, rideT: 0, why: null, still: 0, keep: 0, from: null, carry: 0, foamed: undefined, tube: 0, tubeNow: 0, tubeBest: 0, tubeDeep: 0, madeIt: null, landed: null, jumps: 0, pumpT: -1, wind: 1, runs: (g.runs || 1) + 1, slack: 3, lined: false, t0: 0, t1: 0 });
    setLevel(g, g.level); g.rope = rope(k, g.rider);
  }

  const NOTCH = 1, PULL = 330;
  function stepGame(g, dt, inp) {
    const k = g.ski, r = g.rider, lv = g.lv; g.t += dt;
    if (g.mode === 'solo') return solo(g, dt, inp);
    if (g.mode === 'rescue') return rescue(g, dt, inp);
    k.free2 = 0;
    if (inp.tricks && g.on && stunt(k, dt, g.t, inp.steer || 0, inp.gas || 0)) inp = { ...inp, gas: 0 };
    r.calm = lv.calm; r.forgive = lv.forgive; r.damp = lv.damp; r.shaky = lv.wob;
    if (g.on) {
      // a held key moves the lever and it stays where you leave it; once he flies, the driver's finger feathers it to keep the speed you let go at
      // the notch: one long squeeze lifts him and settles near the top of the safe band. Let go and squeeze again to go past it
      const u = clamp(inp.gas || 0, -1, 1), notch = BAND[1] - NOTCH;
      if (!(u > 0)) g.from = null; else if (g.from == null) g.from = k.V;
      const held = u > 0 && g.from < notch - 0.5;
      if (held && g.up && k.V > notch - 1.2) g.keep = min(max(g.keep, k.V) + 1.5 * dt, notch);
      if ((inp.gas || !g.up) && !(held && g.up && k.V > notch - 1.2)) {
        const v = k.V, tug = held ? clamp((g.pull - PULL) / 60, 0, 1.6) : 0;   // and he eases the lever as the rope loads up
        k.thr = clamp(k.thr + u * dt * (u < 0 ? 0.6 : 0.27 * (1 - tug)), 0, 1);
        g.keep = !g.up ? max(v, 1.15 * BAND[0]) : u < 0 ? max(min(g.keep, v) + 4.5 * u * dt, v - 2) : min(max(g.keep, v) + 3.2 * u * dt, v + 1);
      }
      else k.thr = clamp(k.thr + clamp((28 * k.V + 24 * k.V * k.V + g.pull) / S.THRUST + 0.2 * (max(g.keep, BAND[0] + 0.25) - k.V) - k.thr, -0.7 * dt, 0.7 * dt), 0, 1);
      k.steer = inp.steer || 0;
    } else shadow(g, dt);
    g.over += dt;
    const rp = rope(k, r); g.rope = rp;
    if (g.on && g.slack > 0) { if (rp.d < ROPE - 0.1 && g.slack > 2.9) { if (k.V > 2.6) k.thr = min(k.thr, 0.1); } else g.slack -= dt; }      // easing away until the rope comes tight
    const T = g.on ? rp.T : 0;
    const er = g.on ? { x: rp.x, y: rp.y, z: rp.z } : null;
    if (g.on && g.up) {                                             // running up on the ski: he drags a hand to stay behind it
      const over = r.V - k.V + (rp.d < ROPE - 0.4 ? (ROPE - rp.d) * 0.25 : 0);
      const f = clamp(over * 260, 0, 330); er.x -= f * r.vx / max(r.V, 1); er.z -= f * r.vz / max(r.V, 1);
    }
    const es = g.on ? { x: -rp.x, z: -rp.z } : null;
    stepSki(k, dt, g.t, es);
    if (g.on) { const hit = surf(k, dt, g.t); if (hit) g.skiHit = hit; if (k.flip) r.down = k.flip.why || 'The whitewater rolled the ski'; }
    const bx = k.x - r.x, bz = k.z - r.z, bd = hypot(bx, bz) + 1e-6;
    if (bd < 2.4) {                                                 // hull meets board: the ski slides round him, never through him
      const nx = bx / bd, nz = bz / bd, vn = min(0, (k.vx - r.vx) * nx + (k.vz - r.vz) * nz);
      k.x += (2.4 - bd) * nx; k.z += (2.4 - bd) * nz; k.vx -= vn * nx; k.vz -= vn * nz; r.vx += 0.3 * vn * nx; r.vz += 0.3 * vn * nz;
    }

    if (g.boat) { bump(g.boat, k, 0.9); if (g.mode !== 'down' && bump(g.boat, r, 0.35) > 3) { r.down = 'Hit the boat'; } }

    if (g.mode === 'down') {
      if (g.why === CLEAN) {                                        // he glides on, straight and level, and settles as he slows
        r.vx *= 1 - 0.75 * dt; r.vz *= 1 - 0.75 * dt; r.x += r.vx * dt; r.z = min(r.z + r.vz * dt, shoreZ(r.x) - 14); r.V = r.flow = hypot(r.vx, r.vz); const h = height(r.x, r.z, g.t), m = min(1, 4 * dt);
        r.y += (h + F.CLEAR * clamp((r.V - 0.3 * F.VS) / (0.5 * F.VS), 0.12, 1) - r.y) * min(1, 6 * dt); r.ph -= r.ph * m; r.lw -= r.lw * m; r.xw -= r.xw * m; r.th += (0.03 - r.th) * m; r.wet = r.foam = r.skid = 0; r.dep = 0.4; r.load += (1 - r.load) * m; return;
      }
      r.vx *= 1 - 2 * dt; r.vz *= 1 - 2 * dt; r.x += r.vx * dt; r.z += r.vz * dt;
      r.z = min(r.z, shoreZ(r.x) - 14); const h = height(r.x, r.z, g.t); r.y += (h - 0.25 - r.y) * min(1, 5 * dt);
      return;
    }

    if (g.mode === 'tow') {
      // the foiler rides himself, aiming down the rope
      const clr = g.up ? F.CLEAR : clamp((r.V - 1.08 * F.VS) * 0.4, -0.05, F.CLEAR);
      let lead = rp.dir;
      pilot(r, clr, lead);
      if (!g.up && r.clr > 0.2 && r.V > 1.08 * F.VS) g.up = true;
      if (r.V < 0.97 * F.VS && r.clr < 0.06) { g.up = false; }
      g.pull += (T - g.pull) * min(1, dt / 0.12);
      const st = {
        pull: max(0, g.pull - 420) / 330 * (g.slack > 0 ? 0.1 : 1),                            // yanked by the throttle or a slack rope snapping tight
        turn: max(0, abs(k.rate) * k.V - 8) / 4.5 * (g.up ? 1 : 0.6) + max(0, abs(r.ph) - 0.75) * 2,
        slow: g.up ? clamp((BAND[0] - r.V) / 1.1, 0, 1) * 0.6 : 0,
        fast: clamp((r.V - BAND[1]) / 2.2, 0, 2) * 0.75,
        bump: g.up ? max(0, abs(r.load - 1) - 0.35) * 2.2 + (r.dep < 0.12 ? 0.8 : 0) + S.WAKE * max(0, sin(g.t * 3.3)) * clamp(k.V / (8 * W.SPEED), 0, 1.3) : 0,
        foam: r.foam * 1.6,
      };
      const sum = st.pull + st.turn + st.slow + st.fast + st.bump + st.foam;
      g.hold = clamp(g.hold + (sum > 0.12 ? -sum * 0.62 * lv.stress * S.JERK : 0.2 / lv.stress * S.REST) * dt, 0, 1);
      g.stress = sum > 0.12 ? Object.keys(st).reduce((a, b) => st[a] > st[b] ? a : b) : null;
      r.wob = (1 - g.hold) ** 1.5 * 5;
      if (g.hold <= 0) r.down = { pull: 'Yanked off the rope: ease the throttle on', turn: 'Whipped off: turn wider', slow: 'Too slow: he sank off the foil',
        fast: 'Too fast: he lost control', bump: 'Launched off a bump', foam: 'Dragged through whitewater' }[g.stress === 'slow' && abs(k.rate) > 0.35 ? 'turn' : g.stress || 'pull'];
      if (inp.release && g.up) {
        g.on = false; g.mode = 'ride'; g.carry = push(r); { const q = parts(r.x, r.z, g.t); g.let = q.s > -2 && q.s < 16 * W.k && q.grow > 0.15; } g.over = 0; g.blend = 1; g.rideT = 0; r.wob = 0;
        // send the ski to whichever side is away from where the foiler is pointing
        const side = Math.sin(r.psi) > 0.12 ? 1 : Math.sin(r.psi) < -0.12 ? -1 : (k.x >= 0 ? 1 : -1);
        g.offSide = side;
      }
    } else {
      if (r.air || r.fall || r.land) { g.rideT += dt; flight(g, dt, inp); leave(g, dt); if (r.down) { excuse(g); down(g); } return; }
      // you. The towed rider's balance fades out over the first moment so the hand-over is not a cliff
      g.blend = max(0, g.blend - dt / 1.3); g.rideT += dt;
      pilot(r, F.CLEAR, r.psi);
      const help = (1 - step(0.6, 0.9, -(inp.fwd || 0))) * step(0.06, 0.2, r.dep) * clamp(lv.hp * (r.clr - F.CLEAR) + lv.hd * r.clrv, -0.7, 0.7)     // your legs soak up a little; the easier modes do much more. Pull right back and you mean it
        + lv.turn * (trim(r.flow, 1 / max(0.62, cos(r.ph))) - trim(r.flow, 1));                       // and press harder through a banked turn
      r.fwd = mix(clamp((inp.fwd || 0) + help, -1, 1), r.fwd, g.blend); r.lean = mix((inp.lean || 0) * lv.bank, r.lean, g.blend);
      g.still = r.V < 0.95 * F.VS && r.wet > 0.5 ? g.still + dt : 0;
      if (r.wet < 0.1) g.carry += (push(r) - g.carry) * min(1, dt / 0.4);
      if (r.foam > 0.2 && r.wet < 0.5) g.foamed = g.rideT;
      if (g.still > 1.9) r.down = g.rideT > 40 && parts(r.x, r.z, g.t).zp > 225 * W.k ? 'Rode it all the way' : g.foamed > g.rideT - 6 ? 'Caught by the whitewater' : !g.let && g.rideT < 8 ? 'Let go with no wave' : g.carry < 0.8 ? 'Ran out of speed' : 'Touched down and stuck';
    }
    stepRider(r, dt, g.t, g.mode === 'ride' ? effort(g, dt, inp) : er);
    if (g.mode === 'ride' && !r.down && r.skid > lv.skid) { r.skid = 0; r.down = 'Turned too hard at speed'; }
    if (g.mode === 'tow') r.skid = 0;
    if (g.mode === 'ride' && !r.down) leave(g, dt);
    if (g.mode === 'ride' && !r.down) barrel(g, dt); r.tube = g.inTube ? 0.4 + 0.6 * g.tubeDeep : 0;
    if (g.mode === 'ride' && !r.down && g.rideT > 0.25 && r.dep < 0.02) breach(g, inp);
    if (!r.down && r.z > W.ZS - 60 && r.y - F.MAST < ground(r.x, r.z)) r.down = 'Ran out of water at the beach';
    if (r.down) { if (g.mode === 'ride') excuse(g); down(g); }
  }
  // Finishing a wave. Once he is over the back, or on his way over it, the wave is made: a breach, a touchdown or a fall out there costs him nothing.
  // Out on the soft shoulder in front of the wave he could still turn back, so there he levels off and holds it to show that he is done.
  // g.out fills from 0 to 1. g.past: he is over the back.
  const OUT = 1.2, HOLD = 1.7, CLEAN = 'Pulled out clean', MADE = 'Kicked out', made = why => why === CLEAN || why === MADE;
  const NOPASS = ['Ran out of water at the beach', 'Hit the boat', 'Caught by the whitewater', 'Landed in the whitewater', 'The lip landed on you', 'Clipped by the lip', 'The barrel shut on you'];
  function leave(g, dt) {
    const r = g.rider, p = parts(r.x, r.z, g.t), K = W.k, a = r.psi, w = g.psiWas === undefined ? 0 : atan2(sin(a - g.psiWas), cos(a - g.psiWas)) / dt; g.psiWas = a; g.yaw = (g.yaw || 0) + (w - (g.yaw || 0)) * min(1, dt / 0.12);
    const up = r.vz - W.C, dry = r.foam < 0.1, busy = r.air || r.land || r.fall;      // up: how fast he moves towards the beach against the wave. Below 0 he is climbing to the back of it
    g.past = g.rideT > 3 && dry && p.s < -0.6;
    g.going = g.rideT > 3 && dry && p.d > 2 * K && up < -1 && p.s + up * 0.55 < -0.6;      // still on the face, but about to be over the top
    g.soft = g.rideT > 7 && dry && !busy && p.d > 7 * K && push(r) < (g.soft ? 0.48 : 0.38); g.softT = g.soft ? (g.softT || 0) + dt : 0;
    g.free = g.past || g.soft; const still = g.past || g.soft && abs(r.ph) < 0.24 && abs(g.yaw) < 0.30;
    if (!still) { g.out = max(0, (g.out || 0) - dt / 0.5); if (!g.out) g.shaky = 0; return; }
    g.out = min(1, (g.out || 0) + dt / (g.past ? OUT : HOLD)); if (!g.past) g.shaky = (g.shaky || 0) + dt / HOLD * clamp(abs(r.ph) / 0.24 * 0.5 + abs(r.clrv) / 0.7 * 0.5, 0, 1); if (g.out >= 1 && !busy && !r.down) r.down = CLEAN;
  }
  // He has come off. Was he already done with the wave?
  function excuse(g) { const r = g.rider; if (!made(r.down) && !NOPASS.includes(r.down) && (g.past || g.going || g.softT > 0.35)) { g.slip = r.down; r.down = MADE; g.out = 1; g.shaky = 0; } }
  function down(g) { const r = g.rider; g.mode = 'down'; g.why = r.down; g.wasRide = !g.on; if (g.on) g.over = 0; g.on = false; g.downT = g.t; }

  /* ---------- out of the water ----------
     The wing only lifts under water. Let it out and the lift is gone at once: too slow and the board drops, digs its nose in
     and throws him over the front. With plenty of speed the same pull is a jump. */
  const COM = 0.8;                                                   // his middle above the deck
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function axes(psi, th, ph) {                                       // board axes: forward, up out of the deck, right
    const sp = sin(psi), cp = cos(psi), st = sin(th), ct = cos(th), sf = sin(ph), cf = cos(ph), n = [-st * sp, ct, -st * cp];
    return { f: [ct * sp, st, ct * cp], u: [cf * n[0] - sf * cp, cf * n[1], cf * n[2] + sf * sp], r: [-cf * cp - sf * n[0], -sf * n[1], cf * sp - sf * n[2]] };
  }
  function turnBy(v, k, a) {                                         // v turned by angle a about the unit axis k
    const c = cos(a), s = sin(a), d = dot3(k, v) * (1 - c);
    return [v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d, v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d, v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d];
  }
  // Nothing is added here. He leaves with the speed, the climb and the turning he had, and height is only ever that climb: v * v / 2g.
  const TUCK = 0.62, OPEN = 0.45;                                    // how much faster he goes round curled up, and how much slower stretched out
  const turnRate = u => 1 + (u > 0 ? TUCK : OPEN) * u;
  function breach(g, inp) {
    const r = g.rider; g.pumpT = -1; g.push = 0;
    if (r.V < SLOW * JUMP.V) { r.fall = { t: 0 }; r.vent = 0.3; return; }
    const psi = atan2(r.vx, r.vz), a = axes(r.psi, r.th, r.ph), sy = inp.sy === undefined ? (inp.fwd || 0) : inp.sy, sx = inp.sx === undefined ? (inp.lean || 0) : inp.sx;
    // How he leaves the water is how he turns in the air, and nothing else is chosen. Pulled straight back he goes over backwards, never quite
    // square. Pulled out of a turn, the turn carries on into a spin. Anything between is a mix of the two.
    const way = 0.45 * sx + 0.55 * clamp(r.ph / 0.6, -1, 1), w = abs(way), R = [-cos(psi), 0, sin(psi)], pull = clamp(-sy, 0, 1);
    const m = step(0.12, 0.62, w / (w + 0.55 * pull + 0.001)), q = w > 0.12 ? Math.sign(way) : Math.sign(R[2]) || 1, up = mix(0.30, 1, m), tip = sqrt(1 - up * up), k = [R[0] * tip, -q * up, R[2] * tip];
    // The wing gives him the turning too, in the same last shove, so a weak pop barely turns him. With no height to come round in, it is only a nose-high hop.
    const kick = clamp((r.vy - 1.8) / 2.4, 0, 1), spun = (pull > 0.62 || w > 0.34) && kick > 0.3, rate = spun ? (3.7 + 1.9 * max(pull, min(1, 1.3 * w))) * (0.72 + 0.28 * kick) * (1 + 0.28 * m) : 0;      // upright he is narrow, so a spin comes round quicker than a flip
    r.air = { t: 0, k, rate, ang: 0, w: spun ? clamp(r.thv, 0, 3) * tip : 0, u: 0, spun, psi: r.psi, th: r.th, ph: r.ph, tv: spun ? 0 : r.thv, go: psi, c: [r.x + a.u[0] * COM, r.y + a.u[1] * COM, r.z + a.u[2] * COM], vy0: r.vy, load0: r.load, tuck: 0, open: 0, tl: max(0.1, 2 * r.vy / G), aim: r.th, top: 0, need: 0 };
    r.air.y0 = r.air.c[1]; r.thv = r.phv = 0; g.jumps = (g.jumps || 0) + 1;
  }
  function sense(r, t, wingY, wx, wz) {
    const wa = water(r.x, r.z, t);
    r.clr = r.y - wa.h; r.clrv = r.vy - (wa.ht + wa.hx * r.vx + wa.hz * r.vz); r.w = wa.w; r.V = hypot(r.vx, r.vz); r.flow = max(r.V, 1);
    r.dep = (wx === undefined ? wa.h : height(wx, wz, t)) - wingY; r.foam = foam(r.x, r.z, t); return wa;
  }
  // The pitch that holds level flight right now.
  function steady(r, wa) {
    const dk = clamp(1 - max(0, r.dep || 0) / W.D, 0, 1), vf = max(3, (r.vx * sin(r.psi) + (r.vz - wa.u) * cos(r.psi))), qS = 0.5 * RHO * vf * vf * F.S;
    return clamp(F.M * G / (qS * F.CLA) - F.A0 + atan2(r.vy - wa.w * dk, vf), -0.4, 0.4);
  }
  const DIP = 2.5, LIFT = 1.0;                                       // how fast he can tip the board in the air with his weight, nose down and nose up (rad/s)
  function flight(g, dt, inp) {
    const r = g.rider, t = g.t;
    if (!r.air) r.xw += (0 - r.xw) * min(1, dt / 0.15); r.lw += (0 - r.lw) * min(1, dt / 0.15); r.stand = 1; r.wet = 0; r.vent = 0.3;
    if (r.fall) {
      const f = r.fall; f.t += dt; r.vy -= G * dt; r.vx *= 1 - 0.35 * dt; r.vz *= 1 - 0.35 * dt;
      r.thv += (-3.4 - r.thv) * min(1, dt / 0.16); r.th = max(-0.62, r.th + r.thv * dt); r.ph *= 1 - min(1, dt / 0.4); r.phv = 0;
      r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.load = 0.3;
      const wa = sense(r, t, r.y - F.MAST * cos(r.th) * cos(r.ph));
      const nose = r.y + 0.62 * sin(r.th) - wa.h - 0.62 * (wa.hx * sin(r.psi) + wa.hz * cos(r.psi));
      if (nose < 0.02 || r.clr < 0.02 || f.t > 1.4) { r.fall = null; r.wet = 1; r.om = [cos(r.psi) * 2.5, 0, -sin(r.psi) * 2.5]; r.down = 'Breached the foil'; }
      return;
    }
    if (r.land) {                                                    // the wing is back in, still wrapped in air: it bites bit by bit while his legs fold
      const l = r.land, wa = water(r.x, r.z, t); l.t += dt; const bite = mix(l.bite, 1, step(0, l.hang, l.t)), most = 4 * bite * clamp((r.V / JUMP.V) ** 2, 0.2, 1.3), pen = max(0, -r.clr);
      const slam = pen > 0 ? clamp(130 * pen - 9 * r.clrv, 0, 60) * min(1, pen / 0.03) : 0, a = clamp(-49 * (r.clr - l.to) - 14 * r.clrv, -G, (most - 1) * G) + slam; r.clrv += a * dt; r.clr += r.clrv * dt;
      const slow = l.drag * (1 - step(0, 1.2 * l.hang, l.t)) + (pen > 0 ? 0.55 : 0); r.vx *= 1 - slow * dt; r.vz *= 1 - slow * dt; r.x += r.vx * dt; r.z += r.vz * dt;
      const h = height(r.x, r.z, t); r.y = h + r.clr; r.vy = wa.ht + wa.hx * r.vx + wa.hz * r.vz + r.clrv; r.V = hypot(r.vx, r.vz); r.flow = r.V; r.w = wa.w;
      r.dep = F.MAST - r.clr; r.foam = foam(r.x, r.z, t); r.load += (clamp(1 + a / G, 0, 3) - r.load) * min(1, dt / 0.05); l.load = r.load;
      r.psi += atan2(sin(l.go - r.psi), cos(l.go - r.psi)) * min(1, dt / (0.12 * l.ease)); r.ph += (0 - r.ph) * min(1, dt / (0.14 * l.ease));
      const flat = Math.atan(wa.hx * sin(r.psi) + wa.hz * cos(r.psi)), th = max(steady(r, wa), flat - 0.08), was = r.th; r.th += (th - r.th) * min(1, dt / (0.13 * l.ease)); r.wet = clamp(pen / 0.05, 0, 1);
      if (pen > 0 && !l.skim) { l.skim = true; l.slap = -r.clrv; if (l.slap > F.SLAP * r.forgive * 1.5) { r.om = [cos(r.psi) * 2, 0, -sin(r.psi) * 2]; r.land = null; r.wet = 1; r.down = 'Landed too hard'; return; } }      // down on the board: too fast and it stops dead under him, otherwise it skips and he has only lost speed
      if (l.t > l.hang + 0.22 && (abs(r.clr - l.to) < 0.12 && abs(r.clrv) < 0.6 || l.t > l.hang + 0.75)) { r.thv = clamp((r.th - was) / dt, -0.6, 0.6); r.land = null; r.phv = 0; r.vent = 0; r.xw = r.fwd = trim(r.flow, 1); g.blend = 0.7; }
      return;
    }
    const A = r.air, sy = inp.sy === undefined ? (inp.fwd || 0) : inp.sy; A.t += dt; const c = A.c;
    { const x = c[0] + r.vx * A.tl, z = c[2] + r.vz * A.tl, wl = water(x, z, t + A.tl), drop = c[1] - wl.h - F.MAST - COM, d = r.vy * r.vy + 2 * G * drop; A.tl += (max(0.03, (r.vy + sqrt(max(0, d))) / G) - A.tl) * min(1, dt / 0.03);      // where and when he comes down
      // Coming down right: nose dipped towards the way he is falling, so the wing slices in and does not slap, but never so far that the board follows it under
      const slope = Math.atan(wl.hx * sin(A.go) + wl.hz * cos(A.go)), path = atan2(r.vy - G * A.tl - wl.w, max(3, r.vx * sin(A.go) + (r.vz - wl.u) * cos(A.go))); A.aim += (clamp(mix(slope, path, 0.35), -0.55, 0.35) - A.aim) * min(1, dt / 0.06); }
    // Finger back: curled up, so he goes round faster. Finger forward: stretched out, so he goes round slower. How much he is turning was settled when he left the water.
    const left = A.spun ? 2 * Math.PI - A.ang : 0; let u = A.spun ? clamp(-sy, -1, 1) : 0;
    if (A.spun) { const v = left / A.tl / A.rate; u = mix(u, clamp(v > 1 ? (v - 1) / TUCK : (v - 1) / OPEN, -1, 1), g.lv.spot); }      // the easier modes help him find the landing
    A.u += (u - A.u) * min(1, dt / 0.11); A.tuck = max(0, A.u); A.open = max(0, -A.u); A.w += (A.rate * turnRate(A.u) - A.w) * min(1, dt / 0.10); A.ang += A.w * dt;
    const wind = 0.6 * F.AIR * hypot(r.vx, r.vy, r.vz) / F.M * dt; r.vx *= 1 - wind; r.vz *= 1 - wind; r.vy -= G * dt + r.vy * wind; c[0] += r.vx * dt; c[1] += r.vy * dt; c[2] += r.vz * dt;
    A.psi += atan2(sin(A.go - A.psi), cos(A.go - A.psi)) * min(1, dt / 0.25); A.tv += ((A.spun ? 0 : -(sy > 0 ? DIP : LIFT) * sy + 0.07) - A.tv) * min(1, dt / 0.13); A.th = clamp(A.th + (A.tv + (A.aim - A.th) * (A.spun ? 2.2 : g.lv.level)) * dt, -1.2, 1.3); A.ph += (0 - A.ph) * min(1, dt / 0.32);
    const b = axes(A.psi, A.th, A.ph), f = turnBy(b.f, A.k, A.ang), uu = turnBy(b.u, A.k, A.ang), low = 1 - 0.22 * A.tuck;
    r.th = Math.asin(clamp(f[1], -1, 1)); r.psi = atan2(f[0], f[2]);
    { const sp = sin(r.psi), cp = cos(r.psi), st = sin(r.th), ct = cos(r.th); r.ph = atan2(-uu[0] * cp + uu[2] * sp, -uu[0] * st * sp + uu[1] * ct - uu[2] * st * cp); }
    r.x = c[0] - uu[0] * COM * low; r.y = c[1] - uu[1] * COM * low; r.z = c[2] - uu[2] * COM * low; r.load += (0.35 + 1.2 * A.tuck - r.load) * min(1, dt / 0.10);
    const wx = r.x - uu[0] * F.MAST, wy = r.y - uu[1] * F.MAST, wz = r.z - uu[2] * F.MAST; sense(r, t, wy, wx, wz); r.vent = 0.3; r.foam = 0;
    if (A.tl > 0.12) {                                               // where the finger has to be to come down right: the ring on the pad
      if (A.spun) { const v = left / A.tl / A.rate; A.need = clamp(v > 1 ? (1 - v) / TUCK : (1 - v) / OPEN, -1, 1); }
      else { const v = (A.aim - A.th) / A.tl - 0.07; A.need = clamp(v < 0 ? -v / DIP : -v / LIFT, -1, 1); }
    }
    r.xw += (clamp(sy, -1, 1) * 0.9 - r.xw) * min(1, dt / 0.1);
    A.top = max(A.top, c[1] - A.y0); if (A.t < 0.08) return;          // top: how far up he went from where he left the water
    const hd = [c[0] + uu[0] * 0.85, c[1] + uu[1] * 0.85, c[2] + uu[2] * 0.85], hit = r.dep > 0.04 && r.clrv < 0, flop = r.clr < 0 || hd[1] < height(hd[0], hd[2], t) + 0.1;
    if (!hit && !flop) return;
    // Landing. The wing goes in along the way he falls, mast upright, pointing where he is going. The faster he comes down, the less it forgives.
    const go = [sin(A.go), 0, cos(A.go)], rt = [-cos(A.go), 0, sin(A.go)], hard = max(0, -r.clrv), tol = g.lv.land * (1 - 0.35 * step(3.5, 8.5, hard)), pit = Math.asin(clamp(f[1], -1, 1)) - A.aim, fwd = dot3(f, go), yaw = atan2(dot3(f, rt), fwd), rol = Math.asin(clamp(dot3(uu, rt), -1, 1));
    const by = { high: max(0, pit) / 0.44, low: max(0, -pit) / 0.28, side: abs(yaw) / 0.48, tilt: abs(rol) / 0.42 }; let over = max(by.high, by.low, by.side, by.tilt) / tol; const any = g.lv.any && hit && uu[1] > 0.12; if (any) over = min(over, 0.95);      // on Easy, foil first is good enough
    const white = foam(wx, wz, t) > 0.45;
    if ((any || uu[1] > 0.3 && fwd > 0) && over < 1 && !white && (hit || r.clr < 0)) {
      // bite: how much of its lift the wing has as it goes in. hang: how long the air stays on it. impact: 0 to 1, for the picture and the sound
      r.air = null; r.land = { t: 0, to: F.CLEAR * 0.95, bite: 0.62 - 0.42 * over, hang: 0.12 + 0.38 * over * over, drag: 0.12 + 0.9 * over * over, go: A.go, over, hard, impact: clamp((hard - 1) / 6, 0, 1), load: r.load, skim: false, ease: 1 + min(1.2, max(abs(yaw), abs(pit)) * 0.6) }; r.ph = rol;
      g.landed = { clean: over < 0.45, t: g.rideT, over, hard }; g.carry = 1; g.still = 0; return;
    }
    r.om = A.k.map(v => v * A.w); r.air = null; r.wet = 1; const most = Object.keys(by).reduce((a, b) => by[a] >= by[b] ? a : b);
    r.down = white && over < 1 ? 'Landed in the whitewater' : A.spun && abs(left) > 0.5 ? (left > 0 ? 'Did not get all the way round' : 'Spun too far') : white ? 'Landed in the whitewater' : { high: 'Landed nose high', low: 'Landed nose first', side: 'Landed sideways', tilt: 'Landed off balance' }[most];
  }

  // Is the wave carrying you? 1 = enough rising water to hold speed with no rope.
  function push(r) {
    const V = max(r.flow || r.V || 0, 4), CL = F.M * G / (0.5 * RHO * V * V * F.S);
    return r.w * (1 - max(0, r.dep || 0) / W.D) * CL / (V * (F.CD0 + F.K * CL * CL + 1.2 / RHO * F.AIR / F.S));
  }

  const API = { CLEAN, MADE, made, LEVELS, setLevel, BASE, setGear, G, RHO, MPH, W, F, S, ROPE, BAND, SPOTS, setSpot(id) { setSpot(id); setGear(kitNow); }, prof, lull, reach, thick, lip, foamOf, OFF, HOL, FAST, PH, NW, HEAD, parts, height, foam, water, newRider, stepRider, newSki, stepSki, stunt, seen, axes, TRICK, setSki, surf, plow, whiteAt, startRescue, pinned, sweep, outBack, GRAB, safeSpot, danger, shoreZ, ground, floor: floor2, SKI: S, SKI0, rope, newGame, stepGame, pilot, trim, hold, push, clamp, mix, step, SIZE, waveId, JUMP };
  if (typeof module !== 'undefined') module.exports = API; else root.Phys = API;
})(typeof window !== 'undefined' ? window : globalThis);
