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
    return done[id] = { v, idx, palms: id === 'nazare' ? null : palms(id) };
  }

  // Coconut palms along the top of the beach, in loose groups, leaning towards the sea.
  function palms(id) {
    const p = [], c = [], mt = [], many = id === 'napali' ? 64 : 26; let s = id === 'napali' ? 5 : 8; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 9; i++) r();
    const tri = (a, b, d, k) => { p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) { c.push(...k); mt.push(0.62, 0, 0); } };
    const groups = Array.from({ length: many / 4 | 0 }, () => (r() * 2 - 1) * 1050);
    for (let n = 0; n < many; n++) {
      const x = groups[n % groups.length] + (r() - 0.5) * 46, q = edge(x) - 5 + 14 * r(), z0 = PH.shoreZ(x) + q, y0 = PH.ground(x, z0) - 0.4, H = 7 + 6.5 * r(), lean = 0.8 + 2.4 * r(), side = (r() - 0.5) * 2.4, at = u => [x + side * u * u, y0 + H * u, z0 - lean * u * u];
      for (let j = 0; j < 5; j++) { const A = at(j / 5), B = at((j + 1) / 5), ra = 0.21 - 0.09 * j / 5 + (j ? 0 : 0.08), rb = 0.21 - 0.09 * (j + 1) / 5, k = [0.55 - 0.05 * (j % 2), 0.48 - 0.05 * (j % 2), 0.40]; for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI, b = (i + 1) / 6 * 2 * PI, P = (o, R, w) => [o[0] + R * cos(w), o[1], o[2] + R * sin(w)]; tri(P(A, ra, a), P(B, rb, a), P(B, rb, b), k); tri(P(A, ra, a), P(B, rb, b), P(A, ra, b), k); } }
      const T = at(1), nf = 13, a0 = r() * 6;
      for (let f = 0; f < nf; f++) {                                 // a frond arches out and hangs; its two halves fold down from the spine
        const a = a0 + f * 2.4, up = 1.15 - 1.5 * (f / nf), l = 2.7 + 1.2 * r(), dx = cos(a), dz = sin(a), g = 0.30 + 0.14 * r(), k = f > nf - 3 ? [0.50, 0.44, 0.22] : [g, g + 0.17, 0.16], S = u => { const o = l * u * (1 - 0.12 * u); return [T[0] + dx * o, T[1] + 0.15 + l * (0.62 * up * u - 0.78 * u * u), T[2] + dz * o]; };
        for (let j = 0; j < 5; j++) { const u = j / 5, w = (j + 1) / 5, A = S(u), B = S(w), wa = 0.10 + 0.62 * sin(PI * min(1, u * 0.86 + 0.10)), wb = j === 4 ? 0.02 : 0.10 + 0.62 * sin(PI * min(1, w * 0.86 + 0.10)); for (const e of [1, -1]) { const Q = (o, W) => [o[0] - e * dz * W, o[1] - 0.55 * W, o[2] + e * dx * W], a1 = Q(A, wa), b1 = Q(B, wb); tri(A, B, b1, k); tri(A, b1, a1, k); } }
      }
    }
    return { p, c, m: mt, crease: 0.5 };
  }

  // Drawing. Colours match the hills behind it.
  const vert = `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aG; uniform mat4 uVP; centroid out vec3 P,N; centroid out vec2 G; void main(){ P=aP; N=aN; G=aG; gl_Position=uVP*vec4(aP,1.0); }`;
  const frag = (LK, V3) => `centroid in vec3 P,N; centroid in vec2 G; uniform vec3 uCam,uSun,uSunC; uniform sampler2D uFoam; uniform float uT; out vec4 o;
    void main(){ vec3 n=normalize(N); float D=length(P-uCam), near=1.0-smoothstep(60.0,500.0,D); vec2 up=n.y<0.75?vec2(P.x+0.3*P.z,P.y*1.4+0.35*P.z):P.xz; vec4 d0=texture(uFoam,P.xz/67.0), d1=textureGrad(uFoam,up/13.0+0.3,dFdx(P.xz)/13.0,dFdy(P.xz)/13.0), d2=textureGrad(uFoam,up/2.9+0.7,dFdx(P.xz)/2.9,dFdy(P.xz)/2.9);      // on a steep edge the pattern runs up it, not through it
      float leaf=smoothstep(0.10,0.45,G.x+0.35*(d1.b-0.5)+0.25*near*(d2.b-0.5)), wet=1.0-smoothstep(0.30,0.95,P.y+0.5*(d0.b-0.5)+0.2*(d1.b-0.5));
      vec3 sand=${V3(LK.sand)}*(0.86+0.28*(d0.b-0.5)+0.22*(d1.g-0.5)+0.16*near*(d2.g-0.5)); sand*=mix(1.0,0.50,wet);
      float line=smoothstep(0.16,0.0,abs(P.y-1.55-0.7*(d0.a-0.5)))*smoothstep(0.52,0.68,d1.a); sand*=1.0-0.42*line;                       // what the last high tide left behind
      vec3 veg=mix(${V3(LK.low)},${V3(LK.high)},clamp(0.35+1.5*(d0.b-0.45)+0.9*(d1.g-0.5),0.0,1.0))*(0.55+0.55*d1.g+0.35*d2.g*near)*mix(0.55,1.0,G.y);
      n=normalize(n+vec3(d1.r-0.5+0.7*near*(d2.r-0.5),0.0,d1.g-0.5+0.7*near*(d2.g-0.5))*mix(0.10,0.95,leaf)); vec3 c=mix(sand,veg,leaf);
      float cloud=smoothstep(0.36,0.58,texture(uFoam,P.xz/5200.0+uT*0.0006).b), open=mix(1.0,G.y,leaf);
      vec3 l=c*(skyAmb(max(n.y,0.0))*open*1.05+uSunC*0.40*max(dot(n,uSun),0.0)*mix(0.30,1.0,cloud)*mix(1.0,open,0.6));
      vec3 v=normalize(P-uCam), r=reflect(v,vec3(0,1,0)); l+=skyLook(normalize(r),4.0)*wet*(1.0-leaf)*(0.03+0.55*pow(1.0-max(-v.y,0.0),5.0));      // wet sand mirrors the sky
      float f=exp(-pow(D/${(LK.landAir).toFixed(1)},1.15)*exp(-max(P.y,0.0)/2600.0)); vec3 hz=skyFog(P-uCam); ${LK.blue ? `hz=mix(hz,vec3(0.12,0.33,0.74)*dot(hz,vec3(0.33))*1.08,${LK.blue.toFixed(2)}*exp(-D/16000.0));` : ''}
      o=vec4(mix(hz,l,f),1.0); }`;
  const API = { build, HILLS, EDGE, vert, frag, at: () => { const h = HILLS[PH.W.id]; return [h[0], 0, PH.W.ZS + h[1]]; } };
  if (nd) module.exports = API; else (root.Foil = root.Foil || {}).shore = API;
})(typeof window !== 'undefined' ? window : globalThis);
