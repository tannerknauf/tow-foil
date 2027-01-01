// The beach: sand from under the shallows up to the plants, then low ground running back to the hills. It stands still in the world.
// The waterline and the slope of the sand come from physics.js (shoreZ, ground), so the water meets the sand exactly where the ski runs aground.
(function (root) {
  const nd = typeof module !== 'undefined', PH = nd ? require('../physics.js') : root.Phys, L = nd ? require('./land.js') : root.Foil.land;
  const { sin, cos, max, min, abs, hypot, sinh, PI } = Math, { step, mix } = PH;
  // Where the hills stand (land.js draws them round their own zero): metres left of the peak, metres in from the waterline.
  const HILLS = { napali: [0, 1450], nazare: [-620, 40], peahi: [0, 430] };
  const EDGE = 46;                                                   // metres of open sand
  const hump = (x, y) => { const n = 2 * L.noise(x, y) - 1; return 1 - n * n; };      // round tops, narrow creases: tree crowns
  const edge = x => EDGE + 9 * (L.noise(x / 60, 4.2) - 0.5) + 6 * (L.noise(x / 15, 9.1) - 0.5);
  function plants(id, x, q) {                                        // [height, how much of the ground is plants]
    const e = edge(x), on = step(e, e + (id === 'nazare' ? 26 : 5), q), in1 = step(60, 300, q);
    if (id === 'nazare') return [on * (1.4 + 7 * L.fbm(x / 85, q / 60, 4) + 0.7 * hump(x / 7, q / 7)) + 0.004 * max(0, q - 60), on * step(0.30, 0.62, L.fbm(x / 34 + 5, q / 30, 3) + 0.25 * in1)];
    if (id === 'peahi') return [on * (1.6 + 2.6 * hump(x / 13, q / 13) + 1.2 * hump(x / 4.6 + 3, q / 4.6) + 5 * in1 * L.fbm(x / 90, q / 90, 3)) + 0.016 * max(0, q - 60), on];
    return [on * (2.6 + 4.2 * hump(x / 19, q / 19) + 1.9 * hump(x / 7.3 + 3, q / 7.3) + 0.8 * hump(x / 3.1, q / 3.1 + 7) + 5 * in1 * L.fbm(x / 120, q / 120, 3)) + 0.010 * max(0, q - 60), on];
  }
  const done = {};
  function build(id) {
    if (done[id]) return done[id];
    const NC = 560, XM = 5200, A = 3.4, qs = [-70, -45, -28, -16, -9, -4, 0, 4, 8, 13, 19, 26, 33], back = HILLS[id][1] + 620; for (let q = 38; q < 112; q += 3.8) qs.push(q); for (let q = 112, d = 6; q < back; q += d, d *= 1.2) qs.push(q);
    const NQ = qs.length, m = NC + 1, h = new Float32Array(m * NQ), g = new Float32Array(m * NQ), xs = [], v = new Float32Array(m * NQ * 8), idx = new Uint32Array(NC * (NQ - 1) * 6);
    for (let i = 0; i <= NC; i++) xs.push(sinh((i / NC * 2 - 1) * A) / sinh(A) * XM);
    for (let j = 0; j < NQ; j++) for (let i = 0; i <= NC; i++) { const x = xs[i], q = qs[j], z = PH.shoreZ(x) + q, p = q > 30 ? plants(id, x, q) : [0, 0]; h[j * m + i] = PH.ground(x, z) + p[0] - 26 * step(XM * 0.8, XM, abs(x)); g[j * m + i] = p[1]; }
    for (let j = 0, o = 0; j < NQ; j++) for (let i = 0; i <= NC; i++) {
      const a = max(0, i - 1), b = min(NC, i + 1), c = max(0, j - 1), d = min(NQ - 1, j + 1), k = j * m + i, dx = (h[j * m + b] - h[j * m + a]) / (xs[b] - xs[a]), dz = (h[d * m + i] - h[c * m + i]) / (qs[d] - qs[c]), n = 1 / hypot(1, dx, dz);
      let up = 0; for (const [e, f] of [[a, j], [b, j], [i, c], [i, d]]) up = max(up, h[f * m + e] - h[k]);                       // down in a crease between crowns it is darker
      v[o++] = xs[i]; v[o++] = h[k]; v[o++] = PH.shoreZ(xs[i]) + qs[j]; v[o++] = -dx * n; v[o++] = n; v[o++] = -dz * n; v[o++] = g[k]; v[o++] = 1 / (1 + 0.55 * up);
    }
    for (let j = 0, o = 0; j < NQ - 1; j++) for (let i = 0; i < NC; i++) { const a = j * m + i, b = a + m; idx[o++] = a; idx[o++] = b; idx[o++] = a + 1; idx[o++] = a + 1; idx[o++] = b; idx[o++] = b + 1; }
    const w = woods(id); if (id !== 'nazare') { const p = palms(id), n = w.v.length / 8; for (let k = 0; k < p.length; k++) w.v.push(p[k]); for (let k = 0; k < p.length / 8; k++) w.i.push(n + k); } const o = new Float32Array(v.length + w.v.length), e = new Uint32Array(idx.length + w.i.length), b = m * NQ; o.set(v); o.set(w.v, v.length); e.set(idx); for (let i = 0; i < w.i.length; i++) e[idx.length + i] = w.i[i] + b;
    return done[id] = { v: o, idx: e };
  }

  // A ball of 42 points: lumped by noise it is a crown of leaves, or a boulder.
  const BALL = (() => {
    const t = (1 + Math.sqrt(5)) / 2, p = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]], f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]], mid = {}, i = [];
    const half = (a, b) => { const k = min(a, b) + '_' + max(a, b); if (!(k in mid)) { mid[k] = p.length; p.push(p[a].map((v, j) => (v + p[b][j]) / 2)); } return mid[k]; };
    for (const [a, b, c] of f) { const d = half(a, b), e = half(b, c), g = half(c, a); i.push(a, d, g, b, e, d, c, g, e, d, e, g); } for (const q of p) { const l = hypot(...q); q[0] /= l; q[1] /= l; q[2] /= l; } return { p, i };
  })();
  // Trees along the top of the beach, bushes in the dunes, boulders below a cliff coast. Same layout as the ground they stand on; a first number of -2 means stone.
  function woods(id) {
    const v = [], i = []; let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let k = 0; k < 9; k++) r();
    const ball = (x, y, z, a, h, rough, kind, lo) => {
      const b = v.length / 8, n = BALL.p.length, q = BALL.p.map(([X, Y, Z]) => { const k = 1 + rough * 2 * (L.noise(X * 2.3 + x * 3.1, Z * 2.3 + Y * 3.1 + z * 1.7) - 0.5); return [X * a * k, Y * h * k, Z * a * k]; }), N = q.map(() => [0, 0, 0]);
      for (let k = 0; k < BALL.i.length; k += 3) { const [A, B, C] = [q[BALL.i[k]], q[BALL.i[k + 1]], q[BALL.i[k + 2]]], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2], m = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx], g = m[0] * (A[0] + B[0] + C[0]) + m[1] * (A[1] + B[1] + C[1]) + m[2] * (A[2] + B[2] + C[2]) < 0 ? -1 : 1; for (let e = 0; e < 3; e++) for (let c = 0; c < 3; c++) N[BALL.i[k + e]][c] += g * m[c]; }
      for (let k = 0; k < n; k++) { const l = hypot(...N[k]) || 1, up = y + q[k][1]; v.push(x + q[k][0], up, z + q[k][2], N[k][0] / l, N[k][1] / l, N[k][2] / l, kind, kind < 0 ? 0.55 + 0.45 * step(-0.6, 0.5, BALL.p[k][1]) : 0.22 + 0.78 * step(-0.5, 0.75, BALL.p[k][1] * 0.6 + lo)); }
      for (const k of BALL.i) i.push(b + k);
    };
    const wide = u => (u < 0.5 ? -1 : 1) * 1500 * Math.pow(abs(2 * u - 1), 1.35);                         // thicker in front of the break, thinner far down the beach
    if (id === 'nazare') for (let n = 0; n < 420; n++) { const x = wide(r()), q = edge(x) + 4 + 90 * r() * r(), z = PH.shoreZ(x) + q, p = plants(id, x, q); if (p[1] < 0.35) continue; const a = 0.7 + 1.5 * r(); ball(x, PH.ground(x, z) + p[0] + 0.1 * a, z, a * 1.35, a * 0.75, 0.26, 1, 0.2); }
    else {
      const jaws = id === 'peahi';
      for (let n = 0; n < (jaws ? 210 : 250); n++) {                 // a tree is a few crowns leaning together
        const x = wide(r()), q = edge(x) + 1 + 58 * r() * r(), z = PH.shoreZ(x) + q, p = plants(id, x, q), y = PH.ground(x, z) + p[0] * 0.45, H = (jaws ? 3.4 : 5.2) + (jaws ? 3.4 : 6.2) * r() * (0.45 + 0.55 * step(0, 24, q - EDGE)), m = 4 + (r() * 3 | 0);
        for (let k = 0; k < m; k++) { const a = r() * 6.283, d = k ? H * (0.26 + 0.24 * r()) : 0, e = H * (k ? 0.19 + 0.13 * r() : 0.34), up = H * (k ? 0.40 + 0.38 * r() : 0.74); ball(x + d * cos(a), y + up, z + d * sin(a), e * 1.25, e * 0.80, 0.62, 1, up / H - 0.45); }
      }
      for (let n = 0; n < (jaws ? 1050 : 70); n++) { const x = jaws ? wide(r()) : (r() * 2 - 1) * 1300, q = jaws ? 5 + 43 * Math.pow(r(), 0.7) : 30 + 18 * r(), a = (jaws ? 0.34 : 0.3) + (jaws ? 1.25 : 0.9) * Math.pow(r(), 4), z = PH.shoreZ(x) + q; ball(x, PH.ground(x, z) + 0.12 * a, z, a, a * (0.55 + 0.3 * r()), 0.42, -2, 0); }
    }
    return { v, i };
  }

  // Coconut palms along the top of the beach, in loose groups, leaning towards the sea.
  function palms(id) {
    const p = [], many = id === 'napali' ? 64 : 26; let s = id === 'napali' ? 5 : 8; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 9; i++) r();
    const tri = (a, b, d, k) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = (hypot(x, y, z) || 1) * (k[0] > 0 && y < 0 ? -1 : 1), n = [x / l, y / l, z / l]; for (const o of [a, b, d]) p.push(o[0], o[1], o[2], n[0], n[1], n[2], k[0], k[1]); };
    const groups = Array.from({ length: many / 4 | 0 }, () => (r() * 2 - 1) * 1050);
    for (let n = 0; n < many; n++) {
      const x = groups[n % groups.length] + (r() - 0.5) * 46, q = edge(x) - 5 + 14 * r(), z0 = PH.shoreZ(x) + q, y0 = PH.ground(x, z0) - 0.4, H = 8 + 8 * r(), lean = 0.8 + 3.0 * r(), side = (r() - 0.5) * 3.2, at = u => [x + side * u * u, y0 + H * u, z0 - lean * u * u];
      for (let j = 0; j < 6; j++) { const A = at(j / 6), B = at((j + 1) / 6), wd = u => 0.17 - 0.07 * u + 0.16 * Math.exp(-u * 14), ra = wd(j / 6), rb = wd((j + 1) / 6), k = [-3, 0.9 - 0.16 * (j % 2)]; for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI, b = (i + 1) / 6 * 2 * PI, P = (o, R, w) => [o[0] + R * cos(w), o[1], o[2] + R * sin(w)]; tri(P(A, ra, a), P(B, rb, a), P(B, rb, b), k); tri(P(A, ra, a), P(B, rb, b), P(A, ra, b), k); } }
      const T = at(1), nearby = abs(x) < 520, nf = nearby ? 18 : 13, a0 = r() * 6;
      for (let i = 0; i < 5; i++) { const a = a0 + i * 1.26, o = [T[0] + 0.24 * cos(a), T[1] - 0.22, T[2] + 0.24 * sin(a)], k = [-3, 0.35]; for (let j = 0; j < 4; j++) { const b = j / 4 * 2 * PI, e = (j + 1) / 4 * 2 * PI, B = w => [o[0] + 0.13 * cos(w), o[1], o[2] + 0.13 * sin(w)]; tri(B(b), [o[0], o[1] + 0.17, o[2]], B(e), k); tri(B(e), [o[0], o[1] - 0.17, o[2]], B(b), k); } }        // nuts
      for (let f = 0; f < nf; f++) {                                 // the youngest stand up in the middle, the oldest hang down the trunk; the trade wind pushes them all one way
        const age = f / (nf - 1), a = a0 + f * 2.39996, l = (3.3 + 1.1 * r()) * (0.72 + 0.28 * min(1, age * 3)), up = 1.35 - 1.75 * age, sag = 0.62 + 0.55 * age, dx = cos(a), dz = sin(a), g = 0.35 + 0.30 * r() + 0.30 * (1 - age), dead = f > nf - 3, k0 = [dead ? 3 : 2, g], k1 = [dead ? 3 : 2, g * 1.45];
        const S = u => { const o = l * u * (1 - 0.24 * u * sag); return [T[0] + dx * o - 0.34 * u * u * l * 0.5, T[1] + 0.12 + l * (0.62 * up * u - sag * u * u * 0.86), T[2] + dz * o]; }, M = nearby ? 8 : 5;
        for (let j = 0; j < M; j++) {                                // leaflets: a solid strip along the spine that ends in points, swept to the tip and hanging
          const u = 0.06 + 0.94 * j / M, w = 0.06 + 0.94 * (j + 1) / M, A = S(u), B = S(w), C = S(min(1.06, w + 0.10)), W = (0.16 + 0.70 * Math.pow(sin(PI * min(1, u * 0.80 + 0.12)), 0.8)) * (dead ? 0.6 : 1), drop = 0.45 + 0.55 * age;
          for (const e of [1, -1]) { const tip = [C[0] - e * dz * W, C[1] - drop * W, C[2] + e * dx * W], b1 = [B[0] - e * dz * W * 0.34, B[1] - 0.30 * drop * W, B[2] + e * dx * W * 0.34]; tri(A, B, tip, j % 2 ? k0 : k1); tri(A, tip, [A[0] - e * dz * W * 0.36, A[1] - 0.32 * drop * W, A[2] + e * dx * W * 0.36], j % 2 ? k1 : k0); if (j < M - 1) tri(B, b1, tip, k0); }
        }
      }
    }
    return p;
  }

  // Drawing. Colours match the hills behind it.
  const vert = `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aG; uniform mat4 uVP; centroid out vec3 P,N; centroid out vec2 G; void main(){ P=aP; N=aN; G=aG; gl_Position=uVP*vec4(aP,1.0); }`;
  const frag = (LK, V3, K = L.PAL[PH.W.id]) => `centroid in vec3 P,N; centroid in vec2 G; uniform vec3 uCam,uSun,uSunC; uniform sampler2D uFoam; uniform float uT; out vec4 o;
    void main(){ vec3 n=normalize(N); float D=length(P-uCam), near=1.0-smoothstep(60.0,500.0,D); vec2 up=n.y<0.75?vec2(P.x+0.3*P.z,P.y*1.4+0.35*P.z):P.xz; vec4 d0=texture(uFoam,P.xz/67.0), d1=textureGrad(uFoam,up/13.0+0.3,dFdx(P.xz)/13.0,dFdy(P.xz)/13.0), d2=textureGrad(uFoam,up/2.9+0.7,dFdx(P.xz)/2.9,dFdy(P.xz)/2.9);      // on a steep edge the pattern runs up it, not through it
      float stone=step(G.x,-1.0), bark=step(G.x,-2.5), palm=step(1.5,G.x), leaf=(1.0-stone)*smoothstep(0.10,0.45,G.x+0.35*(d1.b-0.5)+0.25*near*(d2.b-0.5)), wet=1.0-smoothstep(0.30,0.95,P.y+0.5*(d0.b-0.5)+0.2*(d1.b-0.5));
      vec3 sand=${V3(LK.sand)}*(0.86+0.28*(d0.b-0.5)+0.22*(d1.g-0.5)+0.16*near*(d2.g-0.5)); sand*=mix(1.0,0.42,wet);
      float line=smoothstep(0.16,0.0,abs(P.y-1.55-0.7*(d0.a-0.5)))*smoothstep(0.52,0.68,d1.a); sand*=1.0-0.42*line;                       // what the last high tide left behind
      sand=mix(sand,mix(${V3(K.rock2)},${V3(K.rock)},0.15+0.45*d1.b)*(0.45+0.85*d2.g)*mix(1.0,0.55,wet),stone);
      vec3 veg=mix(${V3(K.low)},${V3(K.high)},clamp(0.35+1.5*(d0.b-0.45)+0.9*(d1.g-0.5),0.0,1.0))*(0.45+0.55*d1.g+0.65*d2.g*near)*mix(0.30,1.0,G.y);
      n=normalize(n+vec3(d1.r-0.5+0.7*near*(d2.r-0.5),0.0,d1.g-0.5+0.7*near*(d2.g-0.5))*mix(0.10,0.95,leaf)*(1.0-palm)); if(palm>0.5&&dot(n,uCam-P)<0.0) n=normalize(n*vec3(-1.0,-0.4,-1.0)); veg=mix(veg,mix(mix(${V3(K.low)},${V3(K.high)}*1.15,G.y),vec3(0.20,0.13,0.055),step(2.5,G.x)),palm); vec3 c=mix(mix(sand,vec3(0.21,0.17,0.13)*G.y,bark),veg,leaf);
      float cloud=smoothstep(0.36,0.58,texture(uFoam,P.xz/5200.0+uT*0.0006).b), open=mix(1.0,mix(G.y,0.75,palm),max(leaf,stone));
      vec3 l=c*(skyAmb(max(n.y,0.0))*open*1.05+uSunC*0.40*max(dot(n,uSun),0.0)*mix(0.30,1.0,cloud)*mix(1.0,open,0.6)+uSunC*veg*(0.10+0.16*palm)*leaf*open);         // some light comes through the leaves
      vec3 v=normalize(P-uCam), r=reflect(v,vec3(0,1,0)); l+=skyLook(normalize(r),3.0)*wet*(1.0-leaf)*(1.0-0.7*stone)*(0.03+0.45*pow(1.0-max(-v.y,0.0),5.0));      // wet sand mirrors the sky
      float f=exp(-pow(D/${(K.air).toFixed(1)},1.15)*exp(-max(P.y,0.0)/2600.0)); vec3 hz=skyFog(P-uCam); ${LK.blue ? `hz=mix(hz,vec3(0.12,0.33,0.74)*dot(hz,vec3(0.33))*1.08,${LK.blue.toFixed(2)}*exp(-D/16000.0));` : ''}
      o=vec4(mix(hz,l,f),1.0); }`;
  const API = { build, HILLS, EDGE, vert, frag, at: () => { const h = HILLS[PH.W.id]; return [h[0], 0, PH.W.ZS + h[1]]; } };
  if (nd) module.exports = API; else (root.Foil = root.Foil || {}).shore = API;
})(typeof window !== 'undefined' ? window : globalThis);
