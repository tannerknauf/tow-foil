// Foam trails laid on the water, fixed in the world. create() -> { verts, count, triangles, update(g, dt), reset() }
// verts: x, z, alpha, edge per vertex (edge -1 = left rim, +1 = right rim), plain triangle list, CCW from above.
(function (root) {
  const { sin, cos, tan, asin, sqrt, cbrt, hypot, min, max, PI } = Math;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const step = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const G = 9.81, GAP = 0.5, BREAK = 6, HULL = 2.6, STERN = 1.2;
  const NSKI = 200, NRID = 128, MAXV = ((NSKI - 1) * 3 + NRID - 1) * 6;   // 4344
  const LIFE = 6, CUT = 2.5, SCUFF = 4;                                   // seconds
  const X = 0, Z = 1, NX = 2, NZ = 3, BORN = 4, STR = 5, A = 6, LINK = 7, JIT = 8, PAT = 9, N = 10;

  // Half-angle of a boat's V: Kelvin's 19.47 deg when slow, narrowing once it planes (Rabaud & Moisy 2013).
  function wakeAngle(V) {
    const f = 4 * PI * V * V / (G * HULL);                                // 4 pi Fr^2
    return f <= 3 ? asin(1 / 3) : asin(sqrt(f / 2 - 1) / (f - 1));
  }

  // Ring of samples along a path. The newest is live: it follows the source until it is GAP away
  // from the one before, then it is frozen where it lies and a new live one starts.
  function trail(cap, life) {
    const d = new Float64Array(cap * N);
    let head = 0, n = 0, seq = 0;
    const at = i => ((head - n + 1 + i + cap) % cap) * N;                 // i = 0 oldest .. n-1 live
    function add(x, z, nx, nz, now, str, a, link) {
      head = (head + 1) % cap; if (n < cap) n++;
      const o = head * N;
      d[o + X] = x; d[o + Z] = z; d[o + NX] = nx; d[o + NZ] = nz; d[o + BORN] = now; d[o + STR] = str; d[o + A] = a;
      d[o + LINK] = link; const h = sin(++seq * 12.9898) * 43758.5453; d[o + JIT] = (h - Math.floor(h)) * 2 - 1;
      d[o + PAT] = 0.5 + 0.32 * sin(seq * 0.83 + 1.9 * sin(seq * 0.29)) + 0.18 * sin(seq * 2.1 + 1);      // water breaks in patches, never in an even line
    }
    return {
      d, at, size: () => n, clear() { n = 0; },
      // psi is only the fallback direction, for when the source has not moved
      push(x, z, psi, now, str, a) {
        if (!Number.isFinite(x + z + psi + str + a)) return;
        const o = head * N;
        if (n < 2 || hypot(x - d[o + X], z - d[o + Z]) > BREAK) {
          const nx = -cos(psi), nz = sin(psi);
          add(x, z, nx, nz, now, str, a, 0); add(x, z, nx, nz, now, str, a, 1);
          return;
        }
        const p = at(n - 2), dx = x - d[p + X], dz = z - d[p + Z], len = hypot(dx, dz);
        let nx = d[p + NX], nz = d[p + NZ];
        if (len > 0.15) {
          const s = (-dz * nx + dx * nz) < 0 ? -1 / len : 1 / len;        // never flip sides between neighbours (reversing)
          nx = -dz * s; nz = dx * s;
        }
        d[o + X] = x; d[o + Z] = z; d[o + NX] = nx; d[o + NZ] = nz; d[o + BORN] = now; d[o + STR] = str; d[o + A] = a;
        if (len >= GAP) add(x, z, nx, nz, now, str, a, 1);
      },
      // drop the oldest once the one after it has faded too, so nothing pops
      trim(now) { while (n > 2 && now - d[at(1) + BORN] >= life) n--; },
    };
  }

  function create() {
    const verts = new Float32Array(MAXV * 4), ski = trail(NSKI, LIFE), rid = trail(NRID, SCUFF);
    const e = new Float64Array(3);                                        // offset to the right, half width, alpha
    let now = 0, c = 0;

    // shapes: fill e for the sample at offset o, aged t
    function churn(d, o, t) {                                             // turbulent wake: widens as time^(1/3)
      e[0] = 0.10 * d[o + JIT] * min(1, t); e[1] = 0.46 * cbrt(1 + t / 0.22) * (0.90 + 0.22 * d[o + PAT] + 0.10 * d[o + JIT] * min(1, t));
      e[2] = d[o + STR] * (0.72 + 0.38 * d[o + PAT]) * max(0, 1 - t / LIFE) ** 1.3 * step(0.08, 0.55, t);      // comes out from under the sled
    }
    const ARM = 3.2;                                                      // the arms of the V are waves: only their tops crumble, close to the hull
    const arm = side => (d, o, t) => {
      const p = step(0.30, 0.85, side > 0 ? d[o + PAT] : 1 - d[o + PAT]);
      e[0] = side * (0.55 + d[o + A] * t) + 0.07 * d[o + JIT]; e[1] = 0.12 + 0.20 * t;
      e[2] = 0.62 * d[o + STR] * step(0.33, 1, d[o + A]) * (0.25 + 0.75 * p) * max(0, 1 - t / ARM) ** 1.5;
    };
    const armL = arm(-1), armR = arm(1);
    function slit(d, o, t) {                                              // A = 0 mast only .. 1 board flat on the water
      const w = d[o + A];
      e[0] = 0.03 * (1 - w) * d[o + JIT]; e[1] = (0.045 + 0.23 * w) * (1 + (0.9 - 0.5 * w) * t);
      e[2] = ((0.26 + 0.36 * d[o + PAT]) * (1 - w) + 0.85 * w) * d[o + STR] * max(0, 1 - t / (CUT + (SCUFF - CUT) * w)) ** 1.3;      // thin bubbles off the mast
    }

    function put(x, z, a, s) { const i = c++ * 4; verts[i] = x; verts[i + 1] = z; verts[i + 2] = a; verts[i + 3] = s; }
    function ribbon(tr, shape) {
      const d = tr.d, n = tr.size();
      let plx = 0, plz = 0, prx = 0, prz = 0, pa = 0, run = 0;
      for (let i = 0; i < n; i++) {
        const o = tr.at(i); shape(d, o, now - d[o + BORN]);
        run = d[o + LINK] ? run + 1 : 0;                                     // fades in where a trail begins
        const x = d[o + X], z = d[o + Z], nx = d[o + NX], nz = d[o + NZ], l = e[0] - e[1], r = e[0] + e[1], a = e[2] * step(0, 12, run);
        const lx = x + nx * l, lz = z + nz * l, rx = x + nx * r, rz = z + nz * r;
        if (i && d[o + LINK] && (a > 0.004 || pa > 0.004)) {
          put(plx, plz, pa, -1); put(prx, prz, pa, 1); put(lx, lz, a, -1);
          put(prx, prz, pa, 1); put(rx, rz, a, 1); put(lx, lz, a, -1);
        }
        plx = lx; plz = lz; prx = rx; prz = rz; pa = a;
      }
    }

    function laySki(k) {
      const V = hypot(k.vx, k.vz), wetHull = 1 - clamp(k.air || 0, 0, 1);
      ski.push(k.x - STERN * sin(k.psi), k.z - STERN * cos(k.psi), k.psi, now,
        step(0.6, 4.5, V) * (0.6 + 0.4 * clamp(k.thr || 0, 0, 1)) * wetHull, V * tan(wakeAngle(V)));
    }
    function layRider(r, down) {
      // where the leaning mast goes through the surface: down from the deck along the mast
      const cf = cos(r.ph), sf = sin(r.ph), st = sin(r.th), sp = sin(r.psi), cp = cos(r.psi);
      const k = clamp(r.clr, 0, 0.8) / max(0.3, cf * cos(r.th));
      const x = r.x + k * (cf * st * sp + sf * cp), z = r.z + k * (cf * st * cp - sf * sp);
      const wet = clamp(r.wet, 0, 1), V = hypot(r.vx, r.vz);
      // the higher he flies the less of the mast is in the water, and the fainter the line; none once the foil is out; after a fall the splash is someone else's job
      rid.push(x, z, r.psi, now, down ? 0 : step(0.8, 3.5, V) * max(wet, step(0.03, 0.30, r.dep)), wet);
    }

    const w = {
      verts, count: 0, triangles: 0,
      update(g, dt) {
        now += dt > 0 && dt < 1 ? dt : 0;
        if (g && g.ski) laySki(g.ski);
        if (g && g.rider) layRider(g.rider, g.mode === 'down' || g.mode === 'rescue' || g.mode === 'solo');
        ski.trim(now); rid.trim(now);
        c = 0; ribbon(ski, churn); ribbon(ski, armL); ribbon(ski, armR); ribbon(rid, slit);
        w.count = c; w.triangles = c / 3;
      },
      reset() { ski.clear(); rid.clear(); now = 0; c = 0; w.count = w.triangles = 0; },
    };
    return w;
  }

  const API = { create, wakeAngle, MAXV };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).wake = API;
})(typeof window !== 'undefined' ? window : globalThis);
