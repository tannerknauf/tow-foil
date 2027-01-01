// The sky. pano: worked out once per spot into a wide picture, with scattered sunlight and clouds that have depth.
// glsl: how everything else looks it up. The same picture lights the water, the board, the skis and the hills.
(function (root) {
  const SP = typeof module !== 'undefined' ? require('./spots.js') : root.Foil.spots, f = v => { const s = String(+v.toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; };
  const glsl = `
uniform sampler2D uEnv;
vec2 envUV(vec3 d) { return vec2(atan(d.x, d.z) * 0.15915494 + 0.5, sqrt(asin(clamp(d.y, 0.0, 1.0)) * 0.63661977)); }
// Light from direction d, blurred by lod.
vec3 skyLook(vec3 d, float lod) { return textureLod(uEnv, envUV(d), lod).rgb; }
vec3 skyFog(vec3 v) { vec3 d = normalize(vec3(v.x, 0.0, v.z)); return textureLod(uEnv, vec2(envUV(d).x, 0.10), 4.0).rgb; }
vec3 skyAmb(float up) { return mix(textureLod(uEnv, vec2(0.5, 0.30), 9.0).rgb * 0.85, textureLod(uEnv, vec2(0.5, 0.82), 9.0).rgb, clamp(0.5 + 0.5 * up, 0.0, 1.0)); }
`;
  function pano() {
    const L = SP.now;
    return `
in vec2 q; out vec4 o; uniform vec3 uSun; uniform highp sampler3D uCloud;
const vec3 BR = vec3(5.8e-6, 13.5e-6, 33.1e-6), BO = vec3(0.65e-6, 1.88e-6, 0.09e-6); const float BM = ${f(L.haze)} * 5.2e-6;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 hit(float r0, float mu, float R) { float b = r0 * mu, c = r0 * r0 - R * R, d = b * b - c; return d < 0.0 ? vec2(1e9, -1e9) : vec2(-b - sqrt(d), -b + sqrt(d)); }
float ozone(float h) { return max(0.0, 1.0 - abs(h - 25000.0) / 15000.0); }
// sunlight scattered once by the air and the haze. Ozone takes out some green, or a low sun turns the horizon the color of pea soup
vec3 air(vec3 d, vec3 s) {
  const float R0 = 6360e3, R1 = 6440e3; float r = R0 + 60.0, len = hit(r, d.y, R1).y, mu = dot(d, s); vec2 g = hit(r, d.y, R0); if (g.x > 0.0 && g.x < len) len = g.x;
  vec3 sr = vec3(0.0), sm = vec3(0.0); float hr = 0.0, hm = 0.0, ho = 0.0, a = 0.0;
  for (int i = 0; i < 20; i++) {
    float b = len * pow(float(i + 1) / 20.0, 2.0), ds = b - a; vec3 p = vec3(0.0, r, 0.0) + d * (a + 0.5 * ds); a = b; float h = length(p) - R0, dr = exp(-h / 8000.0) * ds, dm = exp(-h / 1200.0) * ds; hr += dr; hm += dm; ho += ozone(h) * ds;
    float rl = length(p), ml = dot(p, s) / rl, ll = hit(rl, ml, R1).y / 6.0, lr = 0.0, lm = 0.0, lo = 0.0; for (int j = 0; j < 6; j++) { float k = length(p + s * ll * (float(j) + 0.5)) - R0; lr += exp(-k / 8000.0) * ll; lm += exp(-k / 1200.0) * ll; lo += ozone(k) * ll; }
    vec3 T = exp(-(BR * (hr + lr) + BM * 1.1 * (hm + lm) + BO * (ho + lo))); sr += T * dr; sm += T * dm;
  }
  float pr = 0.0597 * (1.0 + mu * mu), g2 = 0.76, pm = 0.1194 * (1.0 - g2 * g2) * (1.0 + mu * mu) / ((2.0 + g2 * g2) * pow(1.0 + g2 * g2 - 2.0 * g2 * mu, 1.5));
  return 13.0 * (sr * BR * pr + sm * BM * pm) + ${SP.vec(L.more || [0.37, 0.58, 0.95])} * (1.0 - exp(-BR * hr * 0.9)) * ${f(0.62 * L.sky2)};          // the last part stands in for light scattered more than once
}
const float B = ${f(L.base)}, T = ${f(L.top)};
float cover(vec2 p) { return ${f(L.cover)} + 0.42 * (textureLod(uCloud, vec3(p / 31000.0, 0.13), 0.0).r - 0.42) + 0.16 * (textureLod(uCloud, vec3(p / 9000.0 + 0.4, 0.61), 0.0).r - 0.42); }
float dens(vec3 p, bool fine) {
  float h = (p.y - B) / (T - B); if (h < 0.0 || h > 1.0) return 0.0;
  float c = cover(p.xz), tall = clamp(0.30 + 1.6 * (c - ${f(L.cover - 0.07)}) / 0.22, 0.25, 1.0); h /= tall; if (h > 1.0) return 0.0;
  // the same heaps all the way up, narrower with height: a flat floor where the air turns to cloud, and domes on top
  float n = 0.62 * textureLod(uCloud, vec3(p.x, ${f(L.base)}, p.z) / ${f(L.puff * 0.62)}, 0.0).r + 0.38 * textureLod(uCloud, p / ${f(L.puff * 0.42)} + 0.21, 0.0).r;
  float d = n - (1.0 - c) + 0.040 - 0.40 * h * h; if (d <= 0.0) return 0.0; d *= smoothstep(0.0, 0.05, h);
  if (fine) { float w1 = textureLod(uCloud, p / 980.0, 0.0).g, w2 = textureLod(uCloud, p / 330.0 + 0.2, 0.0).g, w3 = textureLod(uCloud, p / 128.0 + 0.3, 0.0).g; d -= (0.20 * (1.0 - w1) + 0.13 * (1.0 - w2) + 0.075 * (1.0 - w3)) * (0.45 + 0.55 * smoothstep(0.0, 0.35, h)) * (1.0 - 0.6 * clamp(d * 4.0, 0.0, 1.0)); }
  return clamp(d * 7.0, 0.0, 1.0);
}
void main() {
  float el = q.y * q.y * 1.5707963, az = (q.x - 0.5) * 6.2831853; vec3 d = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el)), s = normalize(uSun);
  vec3 col = air(normalize(vec3(d.x, max(d.y, 0.004), d.z)), s), sunC = ${SP.vec(L.sunC)}; float mu = dot(d, s);
  vec3 up = air(vec3(0.0, 1.0, 0.0), s), hz = air(normalize(vec3(d.x, 0.02, d.z)), s);
  // high thin cloud
  { vec2 p = d.xz / (d.y + 0.10) * 0.22; float a = textureLod(uCloud, vec3(p.x * 0.9 + p.y * 0.35, p.y * 2.6 - p.x * 0.7, 0.3) * 0.55, 0.0).r, b = textureLod(uCloud, vec3(p.x * 3.1 + p.y, p.y * 7.0 - p.x * 2.0, 0.7) * 0.6, 0.0).r;
    float v = smoothstep(0.42, 0.80, 0.68 * a + 0.32 * b) * ${f(L.veil)} * smoothstep(0.03, 0.30, d.y); col = mix(col, sunC * 0.30 * (0.75 + 1.6 * pow(max(mu, 0.0), 24.0)) + up * 0.7, v * 0.85); }
  // cumulus: step through the layer, and from each step towards the sun
  float y = d.y + 0.012, t0 = B / y, t1 = min(T / y, 62000.0), tr = 1.0; vec3 acc = vec3(0.0); float where = 0.0, wsum = 0.0;
  if (t0 < 60000.0) {
    const int N = 96; float ds = (t1 - t0) / float(N), t = t0 + ds * hash(gl_FragCoord.xy); float ph = mix(0.0796 * (1.0 - 0.36) / pow(1.36 - 1.2 * mu, 1.5), 0.0796 * (1.0 - 0.09) / pow(1.09 + 0.6 * mu, 1.5), 0.35);
    for (int i = 0; i < N; i++) {
      vec3 p = vec3(d.x * t, y * t, d.z * t); float k = dens(p, t < 26000.0);
      if (k > 0.002) {
        float od = 0.0, a = 0.0; for (int j = 0; j < 6; j++) { float st = 38.0 * pow(1.75, float(j)); a += st; od += dens(p + s * (a - 0.5 * st), j < 3) * st; }
        float sig = 0.026, e = od * sig, h = (p.y - B) / (T - B); float lit = (0.76 * exp(-1.25 * e) + 0.22 * exp(-0.30 * e) + 0.09 * exp(-0.07 * e)) * (0.35 + 0.65 * (1.0 - exp(-k * 9.0)));       // light finds its way round inside a cloud
        vec3 c = sunC * lit * (0.74 + 5.2 * ph) * 0.68 + mix(hz * 0.42 + vec3(0.03, 0.05, 0.08), up * 1.4 + hz * 0.30, clamp(h * 1.2, 0.0, 1.0)) * 0.60;
        float dt = min(ds, 260.0), b = exp(-k * sig * dt * 1.2); acc += tr * (1.0 - b) * c; where += tr * (1.0 - b) * t; wsum += tr * (1.0 - b); tr *= b; if (tr < 0.01) break;
      }
      t += ds;
    }
    if (wsum > 0.0) { float far = 1.0 - exp(-where / wsum / ${f(L.air * 1.9)}); acc = mix(acc, col * wsum, far); }
  }
  col = col * tr + acc;
  // glow round the sun
  col += sunC * (0.020 * pow(max(mu, 0.0), 40.0) + 0.10 * pow(max(mu, 0.0), 600.0)) * tr;
  o = vec4(max(col, 0.0), 1.0);
}`;
  }
  // the picture on screen, plus the sun itself
  const scene = `in vec2 q; uniform vec3 uF, uX, uY, uSun, uSunC; uniform highp sampler3D uCloud; out vec4 o;
void main() { vec3 d = normalize(uF + uX * q.x + uY * q.y); float a = dot(d, uSun);
  // the sky picture is coarser than the screen: nudging where it is read by fine noise frays the cloud edges, and leaves plain sky alone
  vec2 u = envUV(d), e = vec2(u.x * 4.0, u.y); vec2 w = textureLod(uCloud, vec3(e * 17.0, 0.2), 0.0).rg + 0.6 * textureLod(uCloud, vec3(e.yx * 47.0, 0.7), 0.0).gr - vec2(0.70, 0.76);
  vec3 c = textureLod(uEnv, u + w * vec2(0.0027, 0.0095) * smoothstep(0.03, 0.30, d.y), 0.0).rgb;
  float haze = clamp(dot(c, vec3(0.33)) * 0.30, 0.0, 1.0); c += uSunC * (40.0 * smoothstep(0.99991, 0.99995, a) + 0.9 * exp((a - 1.0) * 5000.0)) * (1.0 - haze); o = vec4(c, 1.0); }`;
  const API = { glsl, scene, get pano() { return pano(); } };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).sky = API;
})(typeof window !== 'undefined' ? window : globalThis);
