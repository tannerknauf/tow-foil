// How water looks. shadeWater() takes a point on the sea and gives its light, in linear colour.
// Detail comes from a real wind-sea surface (tex.js); reflections come from the sky picture (sky.js); foam is lace that tears as it ages.
(function (root) {
  const nd = typeof module !== 'undefined', W = (nd ? require('../physics.js') : root.Phys).W, SP = nd ? require('./spots.js') : root.Foil.spots, G = nd ? require('./waveglsl.js') : root.Foil.waveglsl, T = nd ? require('./tex.js') : root.Foil.tex;
  const v = n => { const s = String(+n.toFixed(6)); return /[.e]/.test(s) ? s : s + '.0'; };
  function build() {
    const L = SP.now, V = SP.vec, k = W.k, P = G.period, turns = n => Math.max(1, Math.round(P / n)) / P;                // loops fit the clock exactly, so nothing jumps when it comes round
    return `
const vec3 OC_DEEP = ${V(L.deep)}, OC_TURQ = ${V(L.turq)}, OC_GLOW = ${V(L.glow)};
uniform highp sampler2DArray uSea; uniform sampler2D uFoam, uBub; uniform vec3 uSunC; uniform float uLow;                   // uLow: 1 on slow machines, which skip the smallest detail

float ocBand(float a, float b, float c, float d, float x) { return smoothstep(a, b, x) * (1.0 - smoothstep(c, d, x)); }
vec4 ocSea(vec2 p, float turn) {
  float f = fract(turn) * ${v(T.SEA.FR)}, a = floor(f);
  if (uLow > 0.5) return texture(uSea, vec3(p, floor(f + 0.5 - ${v(T.SEA.FR)} * step(${v(T.SEA.FR - 0.5)}, f)))) * 7.96875 - 4.0;
  vec2 gx = dFdx(p), gy = dFdy(p), u = p * ${v(T.SEA.N)} + 0.5, i = floor(u), w = u - i; p = (i + w * w * w * (w * (w * 6.0 - 15.0) + 10.0) - 0.5) / ${v(T.SEA.N)};           // rounder than the graphics card's own blending, so close water has no facets
  return mix(textureGrad(uSea, vec3(p, a), gx, gy), textureGrad(uSea, vec3(p, mod(a + 1.0, ${v(T.SEA.FR)})), gx, gy), f - a) * 7.96875 - 4.0;       // in units of its own r.m.s.
}

// wp, s: the wave here and metres in front of its crest. xz: where this bit of water is, measured along its own skin.
// fm: foam 0..1. lipv: x = how thin (thrown lip), y = how shut in (inside the tube), z = 1 on the folded surface. sh: 1 in the sun .. 0 in shade
vec3 shadeWater(vec3 P, vec3 N, vec3 cam, float t, vec3 sun, WaveP wp, float s, vec2 xz, float fm, vec3 lipv, float sh) {
  vec3 ray = P - cam; float dist = max(length(ray), 0.001); vec3 v = ray / dist;
  float Hs = max(wp.H, 0.5), sw = s * 7.5 / max(1.6 * wp.w, 4.0), steep = max(wp.sh * wp.grow, wp.e), clean = 1.0 - max(wp.c, fm);

  // ---- the surface: three sizes of wind wave, each turned and timed differently so no repeat shows
  float face = steep * clean * ocBand(-1.5, 1.0, 10.0, 20.0, sw), calm = 1.0 - 0.22 * face;
  mat2 R1 = mat2(0.799, 0.602, -0.602, 0.799), R2 = mat2(0.934, -0.358, 0.358, 0.934);
  vec4 A = ocSea(vec2(xz.x, -xz.y) / ${v(T.SEA.TILE)}, t * ${v(turns(T.SEA.LOOP))});
  vec4 B = ocSea(R1 * vec2(xz.x, -xz.y) / 9.7 + 0.37, t * ${v(turns(4.7))} + 0.31);
  vec4 C = vec4(0.0); if (uLow < 0.5 && dist < 75.0) C = ocSea(R2 * vec2(xz.x, -xz.y) / 2.3 + 0.11, t * ${v(turns(2.6))} + 0.67);
  float nearB = 1.0 - smoothstep(90.0, 420.0, dist), nearC = 1.0 - smoothstep(10.0, 70.0, dist);
  // gusts: patches of ruffled and smooth water drifting over the bay
  float gust = texture(uFoam, xz / 190.0 + vec2(0.0, t * ${v(Math.round(P / 95) / P)})).b, ruff = ${v(L.chop)} * mix(0.78, 1.20, smoothstep(0.20, 0.75, gust));
  vec2 ga = vec2(A.x, -A.y) * 0.038, gb = (vec2(B.x, B.y) * R1) * vec2(1.0, -1.0) * 0.052, gc = (vec2(C.x, C.y) * R2) * vec2(1.0, -1.0) * 0.052;
  vec2 g = (ga + gb * nearB + gc * nearC) * ruff * calm;
  // old foam lying on the water, in torn lace: the wave pulls it up its face into long threads
  float nearL = 1.0 - smoothstep(70.0, 260.0, dist); vec4 L = texture(uFoam, vec2(xz.x, xz.y * mix(0.80, 0.24, face)) / 8.3 + 0.08 * vec2(gust, -gust));
  float rough = 0.0019 + (0.0070 * (1.0 - nearC) + 0.0090 * (1.0 - nearB)) * ruff * ruff * calm + 0.0340 * smoothstep(12.0, 260.0, dist);          // ripples too small to see still blur the light
  vec3 n = normalize(normalize(N) + vec3(-g.x, 0.0, -g.y));
  float nv = dot(n, -v), nw = 0.5 * (nv + sqrt(nv * nv + 0.008)); n = normalize(n - v * (nw - nv)); nv = nw;             // ripples leaning away from the eye hide behind the next one
  float nl = max(dot(n, sun), 0.0);

  // ---- light coming up out of the water: deep blue below, green where it is thin enough for the sun to get through
  float lift = clamp(P.y / (0.9 + 0.80 * Hs), 0.0, 1.0), thinTop = smoothstep(0.30, 1.0, P.y / Hs) * smoothstep(0.9, 2.6, Hs) * steep * clean * ocBand(-4.0, -0.2, 1.4, 6.0, sw);
  float dep = P.z > ${v(W.B0)} || abs(P.x) > 700.0 ? max(P.y - groundY(P.xz), 0.0) : ${v(W.D)}, side = P.x > 0.0 ? ${v(W.both ? W.C / W.PEEL : 3.2)} : ${v(W.C / W.PEEL)};                    // dep: water over the sand
  float zw = P.z - ${v(W.B0)} - abs(P.x) * side, reef = ocBand(${v(-70 * k)}, ${v(15 * k)}, ${v(150 * k)}, ${v(300 * k)}, zw) * (1.0 - smoothstep(${v(250 * k)}, ${v(420 * k)}, abs(P.x))), inn = exp(-0.34 * dep);      // the reef lies along the line the waves break on
  float toSun = max(dot(v, sun), 0.0), sideSun = 0.55 + 0.45 * max(0.0, 1.0 - abs(N.y));
  vec3 amb = skyAmb(1.0), day = amb * 0.9 + uSunC * (0.18 + 0.52 * sun.y) * mix(0.35, 1.0, sh);
  float shallow = 0.05 + 0.10 * reef + 0.30 * inn + 0.13 * lift * lift * steep + 0.030 * (A.z * 0.6 + B.z * 0.4 * nearB) + 0.05 * (gust - 0.5);
  vec3 body = (OC_DEEP * 1.05 + OC_TURQ * max(shallow, 0.0)) * day;
  body += OC_TURQ * uSunC * thinTop * (0.16 + 0.55 * toSun * toSun) * sideSun * mix(0.4, 1.0, sh);
  body += OC_GLOW * uSunC * pow(thinTop, 3.0) * (0.12 + 0.50 * toSun * toSun) * mix(0.4, 1.0, sh);
  body *= 1.0 + clamp(dot(g, sun.xz) * 3.2 + 0.05 * (B.z + C.z * nearC), -0.40, 0.60);                                   // slopes that face the sun let more light in
  body *= 1.0 - 0.30 * steep * clean * ocBand(4.0, 11.0, 15.0, 30.0, sw);                                              // darker in the hollow in front of the wave

  if (dep < 3.0) body = mix(body, ${V(L.sand)} * vec3(0.55, 0.72, 0.68) * exp(-dep * vec3(0.9, 0.18, 0.22)) * day * (0.85 + 0.12 * (A.z * 0.5 + B.z * 0.5)), exp(-1.15 * dep) * (1.0 - lipv.z));      // the bottom shows through

  // ---- the thrown lip: a sheet of water with daylight on the other side
  vec4 rib = vec4(0.5); float sheet = 0.0;
  if (lipv.z > 0.5) {
    rib = texture(uFoam, vec2(xz.x * ${v(0.33 / Math.sqrt(k))}, xz.y * 0.035)); sheet = smoothstep(0.0, 0.45, lipv.x);
    body = mix(body, (OC_TURQ * (0.16 + 0.18 * lipv.x) + OC_GLOW * lipv.x * lipv.x * (0.10 + 0.70 * toSun)) * uSunC * (0.45 + 1.1 * rib.a), 0.80 * sheet * (1.0 - fm));
    fm = mix(fm, smoothstep(0.10, 1.05, fm + 1.1 * (rib.r - 0.45) * smoothstep(0.0, 0.3, lipv.x)), sheet);                  // it tears into threads of white as it falls
    body *= 1.0 - 0.62 * lipv.y * (1.0 - 0.35 * lipv.x);
  }

  // ---- reflection
  vec3 r = reflect(v, n); r.y = sqrt(r.y * r.y + 0.0100 + 3.6 * rough); r = normalize(r);                                // the ripples you can see are the ones that lean towards you: they mirror higher, bluer sky
  float sg = sqrt(0.6 * rough), F = 0.02 + 0.98 * pow(max(1.0 - nv, 0.0), 5.0 * exp(-2.69 * sg)) / (1.0 + 22.7 * sg * sqrt(sg));      // rough water far off never turns into a mirror
  vec3 refl = skyLook(r, clamp(2.4 + 1.5 * log2(1.0 + 900.0 * rough) + 3.0 * smoothstep(5.0, 30.0, dist), 1.8, 7.0));      // softer further out, or the ripples chop a cloud's sharp edge into a hatch
  // water in front of a wave mirrors the wave, not the sky behind it
  if (s > 0.0 && r.z < 0.0) { float up = (Hs * 0.92 - P.y) / max(s + 0.3, 0.3), a = r.y / max(-r.z, 0.02); refl = mix(refl, (OC_DEEP * 1.6 + OC_TURQ * (0.10 + 0.40 * smoothstep(0.4, 1.0, a / max(up, 0.02)) * steep)) * day, 0.90 * (1.0 - smoothstep(0.55 * up, 1.25 * up + 0.10, a)) * smoothstep(0.6, 1.8, Hs) * (1.0 - smoothstep(0.45, 0.90, P.y / Hs)) * (1.0 - smoothstep(${v(22 * k)}, ${v(42 * k)}, s))); }
  refl *= 1.0 - 0.80 * lipv.y;
  vec3 col = body * (1.0 - F) + refl * F;

  // ---- sun: glints on the near ripples, a bright path further out
  vec3 h = normalize(sun - v); float nh = max(dot(n, h), 0.0), a2 = rough * 1.1, dn = nh * nh * (a2 - 1.0) + 1.0;
  float spec = a2 / (3.14159 * dn * dn) * (0.02 + 0.98 * pow(1.0 - max(dot(h, -v), 0.0), 5.0)) * 0.25 / max(nv, 0.25);
  col += uSunC * min(spec * nl * 2.0, 11.0) * sh * (1.0 - lipv.y);

  // ---- foam
  float old = smoothstep(${v(-2 * k)}, ${v(-12 * k)}, s), white = 0.0; vec3 fn = n; float lumpy = 0.5, froth = 1.0;
  if (fm > 0.004) {
    float z1 = ${v(1 / (4.6 + 2.2 * k))}; vec2 fp = vec2(xz.x, lipv.z < 0.5 ? s : s > 0.0 ? s - P.y : s + P.y - 2.0 * Hs);           // the front tumbles down the wave; what is left behind lies still on the sea
    float roll = t * ${v(Math.round(P * 0.21) / P)};
    vec4 L0 = texture(uFoam, xz * ${v(1 / (5.5 + 2.0 * k))}), L1 = texture(uFoam, (R1 * xz) * ${v(1 / (2.1 + 0.7 * k))} + 0.2);
    float big = texture(uFoam, vec2(xz.x, 0.6 * fp.y - 4.0 * roll) * z1 * 0.21 + 0.13).b;                            // whole patches thicker and thinner
    vec4 K0 = texture(uFoam, fp * z1 - vec2(0.0, roll)), K1 = texture(uFoam, fp * z1 * 2.7 + vec2(0.31, -roll * 2.0)), K2 = texture(uFoam, fp * z1 * 7.3 + vec2(0.07, -roll * 3.0));
    float lace = 0.62 * L0.r + 0.38 * L1.r, th = 1.02 - 1.02 * fm, web = smoothstep(th, th + 0.20 + 0.25 * smoothstep(40.0, 200.0, dist), lace);
    float boil = 0.50 * K0.b + 0.26 * K1.b + 0.24 * mix(K2.r, 0.5, smoothstep(12.0, 60.0, dist)), solid = smoothstep(0.16, 0.42, fm - 0.62 * (0.52 - boil) - (0.16 + 0.50 * smoothstep(1.5, -5.0, s) + 0.10 * wp.old) * smoothstep(0.42, 0.72, 0.65 * big + 0.35 * K1.a) * wp.c);
    white = mix(mix(solid, web * (0.55 + 0.45 * fm), old), fm * (0.62 + 0.38 * smoothstep(0.35, 0.65, boil)), sheet * (1.0 - wp.c)); lumpy = mix(boil, 0.5 + 0.3 * (lace - 0.5), old);
    // torn heaps of foam: tops catch the light, one heap throws its shadow on the next, and water shows through the deepest folds
    vec3 tz = normalize(cross(vec3(1.0, 0.0, 0.0), N)); vec2 wr = (vec2(K1.b, K1.a) - 0.5) * 0.07, e = vec2(0.010, 0.0), ld = vec2(sun.x, dot(sun, tz)) * 0.045;
    vec2 q0 = fp * z1 * vec2(0.80, 0.62) - vec2(0.0, roll) + wr, q1 = fp * z1 * vec2(2.3, 1.9) + vec2(0.31, -roll * 2.0) - wr; float h0 = texture(uFoam, q0).g, h1 = texture(uFoam, q1).g, far = smoothstep(60.0, 260.0, dist);
    vec2 b0 = vec2(texture(uFoam, q0 + e).g - h0, texture(uFoam, q0 + e.yx).g - h0) * 2.2 + vec2(texture(uFoam, q1 + e).g - h1, texture(uFoam, q1 + e.yx).g - h1) * 1.1;
    float hh = 0.60 * h0 + 0.40 * h1, dark = 0.60 * (texture(uFoam, q0 + ld).g - h0) + 0.40 * (texture(uFoam, q1 + ld).g - h1), fresh = 1.0 - old; lumpy = mix(hh, lumpy, old);
    fn = normalize(N - (vec3(1.0, 0.0, 0.0) * b0.x + tz * b0.y) * 1.25 * fresh * (1.0 - 0.6 * far));
    froth = 1.0 - 0.30 * fresh * smoothstep(0.0, 0.26, dark) * (1.0 - 0.5 * far);
    white *= 1.0 - 0.40 * fresh * smoothstep(0.44, 0.24, hh + 0.35 * (K2.r - 0.5)) * (1.0 - 0.6 * smoothstep(0.75, 1.0, fm));
    // close up: fine froth, with small bubbles in it that thin out and pop
    float nb = 1.0 - smoothstep(7.0, 30.0, dist);
    if (nb > 0.01) {
      vec2 u0 = (s > 0.0 ? fp - vec2(0.0, roll / z1) : xz) * 0.9; vec4 B0 = texture(uBub, u0), fz = texture(uFoam, R1 * u0 * 1.7);
      froth *= mix(1.0, 0.80 + 0.22 * fz.g + 0.10 * B0.a + 0.10 * B0.g, nb);
      float pop = 0.5 + 0.5 * sin(t * ${v(Math.round(P * 0.55) / P * 6.28318)} + 40.0 * L0.b), raft = smoothstep(0.42, 0.86, fm * 0.9 + 0.60 * (lace - 0.5) + 0.40 * (fz.g - 0.5) - 0.10 * pop);      // loose rafts of froth round the edges of the lace
      white = max(white, nb * raft * (0.30 + 0.45 * fz.g + 0.25 * B0.g) * 0.85);
    }
  }
  // the crest feathers just before it throws
  float ew = smoothstep(0.80, 1.0, wp.e) * (1.0 - wp.c) * step(lipv.x, 0.2) * (1.0 - lipv.y);
  if (ew > 0.01) { float q = texture(uFoam, vec2(xz.x * 0.31, xz.y * 0.09)).r * 0.6 + texture(uFoam, vec2(xz.x * 0.97, xz.y * 0.21) + 0.4).r * 0.4; white = max(white, ew * ocBand(-1.4, -0.3, 0.05, 0.9, sw) * smoothstep(0.55, 0.78, q)); }
  // scattered whitecaps and flecks where the wind sea is sharpest
  float cap = uLow > 0.5 ? 0.0 : smoothstep(1.9, 3.1, A.w * 0.7 + B.w * 0.55) * smoothstep(0.52, 0.75, gust) * (1.0 - face) * nearB; white = max(white, 0.55 * cap * smoothstep(0.45, 0.7, L.r));
  float th1 = 0.78 - 0.20 * smoothstep(0.42, 0.72, gust) - 0.04 * reef + 0.020 * (B.z + C.z * nearC + C.w * nearC); white = max(white, nearL * (0.30 + 0.70 * max(face, reef)) * smoothstep(th1, th1 + 0.28, L.r) * (0.35 + 0.9 * L.b) * smoothstep(${v(-30 * k)}, ${v(-14 * k)}, wp.d));
  if (white > 0.002 || fm > 0.01) {
    float wrap = clamp((dot(fn, sun) + 0.60) / 1.60, 0.0, 1.0), deepIn = smoothstep(0.22, 0.72, lumpy);
    vec3 fc = vec3(0.70, 0.735, 0.755) * (skyAmb(0.4 + 0.6 * fn.y) * (0.50 + 0.52 * deepIn) + uSunC * 0.335 * wrap * mix(0.35, 1.0, sh) * (0.46 + 0.54 * deepIn)) * froth; fc *= 1.0 - 0.55 * lipv.y;
    vec3 milk = (OC_TURQ * 0.55 + OC_GLOW * 0.28) * day * 0.75;                                                        // bubbles under the surface turn the water pale green
    col = mix(col, milk, 0.50 * smoothstep(0.0, 0.7, fm) * (1.0 - white)); col = mix(col, fc, clamp(white, 0.0, 1.0));
  }
  return mix(skyFog(v), col, exp(-dist / ${v(L.air)}));
}
`;
  }
  const API = { get glsl() { return build(); } };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).ocean = API;
})(typeof window !== 'undefined' ? window : globalThis);
