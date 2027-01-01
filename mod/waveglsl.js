// The wave from physics.js as GLSL ES 3.00, for the spot in use, plus the folded surface: the same wave with its lip thrown over.
// The formulas must be kept in step with physics.js by hand; glsltest.js compares the two. glsl and period change with Phys.setSpot().
(function (root) {
  const PH = typeof module !== 'undefined' ? require('../physics.js') : root.Phys;
  const f = v => { const s = String(+v.toFixed(6)); return /[.e]/.test(s) ? s : s + '.0'; };
  const D0 = 78, D1 = 42;                                            // metres (x k) of folded surface behind and ahead of the break

  function build() {
    const W = PH.W, k = W.k, N = PH.NW;
    return `
const vec4 WT[${N}] = vec4[${N}](${PH.SIZE.map((a, i) => `vec4(${[a, PH.OFF[i], PH.HOL[i], PH.FAST[i]].map(f).join(',')})`).join(',')});
const float WPH[${N}] = float[${N}](${PH.PH.map(f).join(',')});
const float WK = ${f(k)};
struct WaveP { float s; float s0; float zp; float grow; float br; float d; float sh; float H; float wf; float wb; float A; float e; float q; float q2; float c; float w; float hol; float age; float old; float ph; };
WaveP waveParts(vec2 xz, float t) {
  float a = xz.y - ${f(W.C)} * t + ${f(W.L / 2)};
  int id = int(mod(floor(a / ${f(W.L)}), ${f(N)}) + 0.5);
  vec4 w4 = WT[id];
  float A = w4.x;
  float ph = WPH[id];
  float s0 = mod(a, ${f(W.L)}) - ${f(W.L / 2)};
  float zp = xz.y - s0;
  float s = s0 + WK * (0.55 * sin(xz.x * 0.021 / WK + ph * 1.7) + 0.28 * sin(xz.x * 0.047 / WK + ph * 3.1));
  float xr = xz.x - w4.y;
  float dx = abs(xr);
  float mn = ${W.both ? '1.0' : 'xr < 0.0 ? 1.0 : 0.0'};
  float V = mix(${f(W.PEEL2)}, ${f(W.PEEL)}, mn) * w4.w;
  float lim = mix(${f(W.LIM2)}, 10000.0, mn);
  float grow = smoothstep(${f(-250 * k)}, ${f(-30 * k)}, zp) * (1.0 - smoothstep(${f(230 * k)}, ${f(310 * k)}, zp));
  float run = clamp(zp - ${f(W.B0)}, 0.0, ${f(445 * k)}) / ${f(W.C)};
  float d = dx - run * V;
  float hold = exp(-(dx / lim) * (dx / lim));
  float dn = max(d, 0.0) / ${f(W.SH)};
  float sh = hold / (1.0 + dn * dn * (0.9 + 1.3 * dn));
  float on = smoothstep(0.35, 0.62, hold);
  float hol = w4.z * (1.0 - smoothstep(${f(200 * k)}, ${f(290 * k)}, zp));
  float br = smoothstep(${f(W.B0 - 1)}, ${f(W.B0 + 5 * k)}, zp) * on;
  float bump = 1.0 + ${f(W.lump)} * (0.7 * sin(xz.x * 0.031 / WK + ph) + 0.3 * sin(xz.x * 0.067 / WK + 2.0 * ph));
  float H1 = A * (${f(W.H0)} + ${f(W.H1)} * sh * grow) * bump;
  float e = (1.0 - smoothstep(0.0, 26.0 * WK, d)) * smoothstep(${f(W.B0 - 42 * k)}, ${f(W.B0 + 3 * k)}, zp) * on * smoothstep(0.25, 0.8, grow);
  float age = max(-d, 0.0) / V;
  float gone = smoothstep(${f(W.B0 - 1)}, ${f(W.B0 + 5 * k)}, zp) * age / sqrt(0.19 * H1);
  float q = gone * smoothstep(0.6, 1.0, on);
  float q2 = 0.8 + 1.7 * hol * (0.68 + 0.32 * cos(0.1 * zp / WK + 4.0 * ph));
  float tail = 4.0 * (s - s0);
  float c = max(smoothstep(q2, q2 + 0.9, gone) * on, smoothstep(${f(W.ZS - 36 * k)}, ${f(W.ZS - 17 * k)}, zp + tail));
  float old = smoothstep(1.0, 15.0, age / ${f(Math.sqrt(k))});
  float X = xz.x / WK;
  float Z = zp / WK;
  s = s + WK * c * (0.9 * sin(0.09 * X - 0.018 * Z + 3.0 * ph) + 0.5 * sin(0.22 * X + 0.045 * Z + ph) + 0.25 * sin(0.53 * X - 0.08 * Z));
  float H = H1 * (1.0 - smoothstep(${f(W.ZS - 26 * k)}, ${f(W.ZS + 9 * k)}, zp)) * mix(1.0, 0.66, c) * mix(1.0, 0.52, old) * (1.0 - 0.42 * old * smoothstep(${f(200 * k)}, ${f(310 * k)}, zp)) * (1.0 + c * (0.24 * sin(0.058 * X + 0.021 * Z + 2.3 * ph) + 0.12 * sin(0.143 * X - 0.04 * Z + 4.1 * ph) + 0.07 * sin(0.37 * X + 0.07 * Z)));
  float sg = sh * grow;
  float wf = mix(14.0 * WK, ${f(W.WF)} * WK * pow(A, 0.4), sg);
  float wb = mix(15.0, 11.0, sg) * WK;
  float w = H1 * mix(2.5, 1.12 - 0.22 * hol, e);
  return WaveP(s, s0, zp, grow, br, d, sh, H, wf, wb, A, e, q, q2, c, w, hol, age, old, ph);
}
float waveProf(WaveP p, float s) {
  float edge = 1.0 - smoothstep(30.0 * WK, 40.0 * WK, abs(s));
  float cb = cosh(max(-s, 0.0) / p.wb);
  float back = p.H / (cb * cb) * edge;
  float cf = cosh(clamp(s, 0.0, 40.0 * WK) / p.wf);
  float wall = pow(1.0 - clamp(s / p.w, 0.0, 1.0), 1.75 + 0.75 * p.e + 0.35 * p.hol * p.e);
  float bore = 1.0 - pow(clamp(s / (1.25 * p.H + 0.5), 0.0, 1.0), 2.6);
  float qa = (s - 2.6 * p.wf) / (1.2 * p.wf);
  float qb = (s - 1.15 * p.w) / (0.7 * p.w);
  float dip = 0.1 * mix(exp(-qa * qa), exp(-qb * qb), p.e) * (1.0 - p.c);
  float frnt = p.H * (mix(mix(1.0 / (cf * cf), wall, p.e), bore, p.c) - dip) * edge;
  return s <= 0.0 ? back : frnt;
}
float waveLull(vec2 xz, float t) {
  return (${W.SEA.map(q => `${f(q[3])} * sin(${q[0].toFixed(5)} * xz.x + ${q[1].toFixed(5)} * xz.y - ${q[2].toFixed(9)} * t)`).join(' + ')}) * (1.0 - 0.9 * smoothstep(${f(W.ZS - 90 * k)}, ${f(W.ZS)}, xz.y));
}
// The waterline and the ground, as in physics.js
float shoreZ(float x) {
  float o = max(0.0, abs(x) - 700.0);
  return ${f(W.ZS)} + 3.2 * sin(x * 0.021 + 0.7) + 1.3 * sin(x * 0.083 + 2.1) - 0.00008 * o * o;
}
float groundY(vec2 xz) {
  float q = xz.y - shoreZ(xz.x);
  return q < 0.0 ? ${f(-W.D)} * (1.0 - exp(0.055 * q / ${f(W.D)})) : 3.2 * (1.0 - exp(-0.024 * q));
}
float waveH(vec2 xz, float t) {
  WaveP p = waveParts(xz, t);
  return waveProf(p, p.s) + waveLull(xz, t);
}
float waveReach(WaveP p) {
  return (0.36 + 0.80 * p.hol) * p.H;
}
float waveFoamOf(WaveP p, float s) {
  float wF = 1.25 * p.H + 0.5;
  float roll = p.c * (s > 0.0 ? 1.0 - smoothstep(0.80 * wF, 1.45 * wF, s) : exp(s / (17.0 * WK)) * smoothstep(-40.0 * WK, -26.0 * WK, s)) * (1.0 - 0.35 * p.old);
  float L = waveReach(p);
  float gone = (s - L - 0.22 * p.H) / (0.30 * p.H + 0.3);
  float land = smoothstep(0.82, 1.05, p.q) * (1.0 - p.c) * exp(-gone * gone) * smoothstep(L - 0.12 * p.H, L + 0.05 * p.H, s);
  return max(roll, land);
}
float waveFoam(vec2 xz, float t) {
  WaveP p = waveParts(xz, t);
  return waveFoamOf(p, p.s);
}
// Which way the water faces at xz, where p = waveParts(xz, t). Across the wave only s changes, so one more look at the wave, along it, is all it takes.
vec3 waveN(WaveP p, vec2 xz, float t) {
  float calm = 1.0 - 0.9 * smoothstep(${f(W.ZS - 90 * k)}, ${f(W.ZS)}, xz.y);
  const float e = 0.15;
  WaveP a = waveParts(vec2(xz.x + e, xz.y), t);
  float dx = (waveProf(a, a.s) - waveProf(p, p.s)) / e;
  float dz = (waveProf(p, p.s + e) - waveProf(p, p.s - e)) / (2.0 * e);
  ${W.SEA.map(q => `{ float c = calm * ${f(q[3])} * cos(${q[0].toFixed(5)} * xz.x + ${q[1].toFixed(5)} * xz.y - ${q[2].toFixed(9)} * t); dx += ${q[0].toFixed(5)} * c; dz += ${q[1].toFixed(5)} * c; }`).join('\n  ')}
  return normalize(vec3(-dx, 1.0, -dz));
}
float foldBack(WaveP p) { return 5.0 * WK + 1.2 * p.H; }              // how much of the back and the front the folded surface covers
float foldFront(WaveP p) { return 6.0 * WK + 2.6 * p.H; }
`;
  }

  // The folded surface. v runs 0..1 up the back, 1..2 out along the top of the lip, 2..3 back along its underside, 3..4 down the face.
  // Inside, 2..4 is one curve: from the tip along the ceiling, round the back of the tube (its deepest place, where the two halves meet upright) and out onto the floor.
  const fold = `
float foldNoise(vec2 p) { vec2 i = floor(p), f = p - i; vec4 h = texelFetch(uNoise, ivec2(i) & 63, 0); f = f * f * (3.0 - 2.0 * f); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
// m: x = metres in front of the crest, y = foam, z = how thin the water is (0 solid .. 1 lip edge), w = distance along the water's own skin
vec3 waveFold(WaveP p, float x, float v, float cz, float t, out vec4 m) {        // p = waveParts(vec2(x, cz), t)
  float wob = p.s, live = 1.0 - p.c, L = waveReach(p), rag = foldNoise(vec2(x * 0.9 / sqrt(WK), 3.0 + p.ph * 5.0));
  float tau = min(p.q, 1.0) * (1.0 - 0.16 * rag * live * smoothstep(0.05, 0.4, p.q) * (1.0 - smoothstep(0.85, 1.05, p.q)));
  tau *= 1.0 - smoothstep(0.35, 0.95, p.c);
  float th = p.H * (0.10 + 0.13 * p.hol) * min(1.0, p.q * 3.0) * live, open = smoothstep(0.0, 0.75, p.q) * live;
  float s, y, foam = 0.0, thin = 0.0, arc, yw = waveProf(p, p.w), a0 = p.w - 1.04 * length(vec2(p.w, p.H - yw));
  float b0 = 0.20 * p.w * open * smoothstep(0.1, 0.5, p.hol), deepIn = b0 + 0.12 * p.H * p.hol * open, yB = waveProf(p, b0), arcB = p.w - 1.04 * length(vec2(p.w - b0, yB - yw));      // the back of the tube: how far down the wall, how far in
  if (v < 1.0) {
    float sb = foldBack(p); s = -sb * (1.0 - v) * (1.0 - 0.25 * v); y = waveProf(p, s); arc = s + a0 * (1.0 + s / sb);
    foam = waveFoamOf(p, s);
  } else if (v < 3.0) {
    bool top = v < 2.0; float g = top ? v - 1.0 : 3.0 - v; if (!top) g *= g * (2.0 - g); float f = g * tau;
    s = L * f; y = p.H * (1.0 - 0.93 * f * f); float t1 = th * (1.0 - 0.8 * f) * (1.0 - smoothstep(0.20, 0.86, g));      // it thins to nothing at the edge, or there would be a gap between its top and its underside
    if (!top) {
      float in1 = 1.0 - g, bend = 1.0 - min(f / max(min(tau, 0.55), 0.001), 1.0);
      s -= 0.28 * t1 * (1.0 - in1 * in1); s += (b0 - deepIn) * in1 * in1; y -= t1 + (p.H - th - yB) * (1.0 - sqrt(max(0.0, 1.0 - bend * bend)));
    }
    y = mix(y, waveProf(p, s) + 0.02, p.c); arc = (top ? a0 : mix(arcB, a0, g)) - 1.15 * L * f;
    thin = mix(0.35, 1.0, g) * smoothstep(0.0, 0.55, g) * live * smoothstep(0.0, 0.1, p.q);      // no light comes through where it is still part of the wave
    float torn = foldNoise(vec2(x * 2.1, arc * 0.5 + 1.7 * t));
    foam = max(p.c * 0.95, live * smoothstep(0.10, 0.35, p.q) * (smoothstep(0.80, 1.0, g + 0.22 * (torn - 0.5)) + (top ? 0.55 : 0.10) * smoothstep(0.55, 1.0, g) * smoothstep(0.45, 0.8, torn)));
    foam = max(foam, live * (1.0 - smoothstep(0.18, 0.42, p.hol)) * smoothstep(0.05, 0.5, p.q));      // a soft wave crumbles instead of throwing
  } else {
    float u = v - 3.0, b = b0 + (foldFront(p) - b0) * u * mix(u, 1.0, 0.18), run = 0.26 * p.w, h = min((b - b0) / run, 1.0), i = 1.0 - h;
    y = waveProf(p, b); s = b - deepIn * i * i * (1.0 + 2.0 * h) - open * run * h * i * i;       // leaves the back wall upright and is the plain face again further down
    arc = b > p.w ? b : p.w - 1.04 * length(vec2(p.w - b, waveProf(p, b) - yw)); foam = waveFoamOf(p, b);
  }
  // whitewater is lumps of foam tumbling over each other, not a smooth hill
  float fade = smoothstep(-${D0}.0 * WK, -${D0 - 14}.0 * WK, p.d) * (v < 1.0 ? smoothstep(0.0, 0.7, v) : v > 3.0 ? 1.0 - smoothstep(0.7, 0.95, v - 3.0) : 1.0);
  float amp = foam * fade * (1.0 - smoothstep(230.0 * WK, 300.0 * WK, p.zp)) * (0.17 * p.H + 0.20) * smoothstep(0.35, 0.8, max(p.c, step(3.0, v) * smoothstep(0.8, 1.0, p.q))), sc = 1.0 / (0.8 + 0.24 * p.H);
  if (amp > 0.001) {
    float roll = 1.2 * t * sqrt(p.H + 0.5), a = (s > 0.0 ? s - y : s + y - 2.0 * p.H);                      // distance down the front of the bore: it tumbles down it
    float n1 = foldNoise(vec2(x, a - roll) * sc + p.ph * 9.0), n2 = foldNoise(vec2(x * 0.38 + 31.0, a * 0.45 - roll * 0.35) * sc), n3 = foldNoise(vec2(x + 5.0, a - 1.4 * roll) * sc * 2.6);
    float lump = 0.60 * sqrt(abs(2.0 * n2 - 1.0) + 0.02) + 0.70 * n1 + 0.42 * n3 - 0.88;      // round tops, narrow creases
    float up = clamp(0.5 - 0.5 * s / (0.6 * p.H + 0.4), 0.25, 1.0);                                     // swells upward on top, outward on the front
    y += amp * lump * 1.9 * up; s += amp * lump * 1.5 * (1.0 - 0.7 * up);
    if (v > 3.0) y += live * foam * foam * fade * p.H * 0.13 * smoothstep(0.25, 0.8, 0.6 * n2 + 0.4 * n1);       // the splash that jumps up where the lip lands
  }
  float blend = smoothstep(${D1}.0 * WK, ${D1 - 14}.0 * WK, p.d) * smoothstep(-${D0}.0 * WK, -${D0 - 14}.0 * WK, p.d);
  m = vec4(s, foam, thin, mix(s, arc, blend));
  return vec3(x, y + waveLull(vec2(x, cz + s - wob), t), cz + s - wob);
}
`;
  let made = null, forSpot = '';
  const now = () => { if (forSpot !== PH.W.id) { forSpot = PH.W.id; made = build(); } return made; };
  const API = { get glsl() { return now(); }, fold, D0, D1, get period() { return PH.NW * PH.W.L / PH.W.C; }, get wavePeriod() { return PH.W.L / PH.W.C; } };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).waveglsl = API;
})(typeof window !== 'undefined' ? window : globalThis);
