// What things are made of. mat() turns a model's paint into surface properties; mesh is the GLSL that adds grain, weave, treads and lettering.
(function (root) {
  const near = (a, b, e = 0.012) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < e;
  const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => v / 255), KIND = { plain: 0, ski: 1, sled: 2, board: 3, foil: 4, boat: 5, helmet: 6 };
  // [roughness, metal, clear coat] by kind and colour
  const T = {
    board: [[hex(0x2a3d47), [0.96, 0, 0]], [hex(0x3a505b), [0.96, 0, 0]], [hex(0x17323c), [0.85, 0, 0]]],
    foil: [[hex(0x3f525b), [0.30, 0, 0.8]], [hex(0x93a5aa), [0.26, 1, 0]]],
    boat: [[hex(0x6f7d84), [0.62, 0, 0]], [hex(0x1b2a33), [0.55, 0, 0.1]], [hex(0x20262a), [0.75, 0, 0]], [hex(0x565f60), [0.95, 0, 0]], [hex(0x39454b), [0.70, 0, 0]], [hex(0x24303a), [0.88, 0, 0]], [hex(0xb9c3c6), [0.24, 1, 0]], [hex(0xd8c25a), [0.85, 0, 0]], [hex(0x24404a), [0.05, 0, 1]], [hex(0x0c2a3a), [0.10, 0, 1]], [hex(0xe9ebe6), [0.30, 0, 0.7]], [hex(0x15191c), [0.28, 0, 0.8]]],
  }, BASE = { sled: [0.62, 0, 0], board: [0.30, 0, 1], foil: [0.34, 0, 1], boat: [0.45, 0, 0.35], plain: [0.6, 0, 0] };
  function finish(kind, m, round) {
    const n = m.c.length / 3, out = new Float32Array(n * 3), t = T[kind] || [], c = m.c.slice ? m.c : Array.from(m.c);
    for (let i = 0; i < n; i++) { const q = [c[i * 3], c[i * 3 + 1], c[i * 3 + 2]], f = t.find(e => near(e[0], q)); const v = f ? f[1] : BASE[kind]; out[i * 3] = v[0]; out[i * 3 + 1] = v[1]; out[i * 3 + 2] = v[2]; }
    if (m.skin) for (let i = 0; i < m.skin.length; i += 3) { out[i] = m.skin[i]; out[i + 1] = m.skin[i + 1]; out[i + 2] = 2 + m.skin[i + 2]; }      // the shell of the board carries its place on the outline where its finish would be; detail() puts the finish back
    m.m = out; m.kind = KIND[kind]; m.round = round || 0; return m;
  }
  // lettering, drawn once onto a small picture
  function decals() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 256); g.fillStyle = '#fff'; g.textBaseline = 'middle';
    g.font = 'italic 900 104px Archivo,"Arial Narrow",Arial,sans-serif'; g.fillText('TOW FOIL', 14, 62, 480); g.fillText('RESCUE', 526, 62, 480);
    g.font = '700 84px Archivo,"Arial Narrow",Arial,sans-serif'; g.fillText('HA 4127 TF', 14, 190, 480); g.font = 'italic 800 84px Archivo,"Arial Narrow",Arial,sans-serif'; g.fillText('OUTER REEF', 526, 190, 480); return c;
  }
  const mesh = `
uniform int uKind, uArt; uniform sampler2D uFoam, uDecal; uniform vec3 uTint;
float word(vec2 p, vec2 at) { vec2 q = clamp(p, 0.01, 0.99), g = vec2(0.5, -0.5); return p == q ? textureGrad(uDecal, at + vec2(q.x, 1.0 - q.y) * 0.5, dFdx(p) * g, dFdy(p) * g).r : 0.0; }
const vec3 BONE = vec3(0.70, 0.67, 0.60), INK = vec3(0.0135, 0.0150, 0.0170);
bool light(vec3 c) { return dot(c, vec3(0.3, 0.6, 0.1)) > 0.24; }
// graphics under the gloss of the board. e: 0 in the middle, 1 at the edge. s: 0 at the tail, 1 at the nose. main and trim: its two colors
void boardArt(vec3 q, float e, float s, vec3 main, vec3 trim, inout vec3 c) {
  int k = uArt; float x = q.x, z = q.z; vec2 u = vec2(-x, z);
  if (k == 1) { float d = (0.80 - e) * 0.24; c = mix(main, trim, soft(0.0028 - abs(d - 0.012))); c = mix(c, trim, soft(0.0010 - abs(d - 0.0205))); }
  else if (k == 2) c = mix(main, trim, smoothstep(0.50, 0.98, s + 0.10 * (e - 0.5)));
  else if (k == 3) { vec2 p = vec2(x, z - 0.50); float r = length(p); c = mix(main, trim, soft(0.115 - r) * bars((0.03 - p.y) / 0.15, 7.0)); c = mix(c, trim, soft(0.0022 - abs(r - 0.132)) * soft(p.y + 0.01)); }
  else if (k == 4) c = mix(main, trim, 0.9 * depths(u, 0.075, 0.0016));
  else if (k == 5) { float a = z + 0.75 * x; c = mix(main, trim, soft(min(a - 0.40, 0.62 - z + 0.55 * x))); c = mix(c, light(main) ? INK : BONE, soft(min(0.024 - abs(a - 0.358), 0.17 + x))); c = mix(c, trim * 0.35, soft(min(z - 0.60 - 0.55 * x, a - 0.40))); c = mix(c, trim, soft(-0.30 - z + 0.9 * x)); c = mix(c, light(main) ? INK : BONE, soft(0.012 - abs(-0.262 - z + 0.9 * x))); }
  else if (k == 6) { vec2 g = u / 0.040, w = fwidth(g) + 1e-5, f = (abs(fract(g * 0.5) - 0.5) - 0.25) * 2.0; vec2 t = clamp(f / w * 2.0, -1.0, 1.0); float on = 0.5 + 0.5 * t.x * t.y, z1 = max(soft(s - 0.80), soft(0.13 - s)); c = mix(main, mix(BONE, INK, on), z1); c = mix(c, trim, soft(0.006 - abs(s - 0.795)) + soft(0.006 - abs(s - 0.135))); }
  else if (k == 7) { vec4 l = textureGrad(uGear, u * 2.4, dFdx(u) * 2.4, dFdy(u) * 2.4); c = mix(mix(main, mix(main, trim, 0.35), l.a), trim, l.g); }
  else { c = mix(main, trim, soft(0.0045 - abs(x)) + soft(0.0025 - abs(abs(x) - 0.060))); c = mix(c, trim, soft(s - 0.93)); }
}
// a wrap over the glossy paint of the jet ski. body: the paint, trim: the color of its lettering
void skiWrap(vec3 q, vec3 qn, vec3 body, vec3 trim, inout vec3 c) {
  int k = uArt; bool top = abs(qn.y) > 0.75; vec2 u = top ? q.xz : vec2(q.z, q.y); vec3 far = light(body) ? INK * 1.6 : BONE;
  if (k == 1) { float a = q.z - 0.9 * q.y; c = mix(c, trim, soft(0.110 - abs(a - 0.62))); c = mix(c, far, soft(0.030 - abs(a - 0.44))); c = mix(c, trim, soft(0.016 - abs(a - 0.36))); c = mix(c, trim * 0.35, soft(0.016 - abs(a - 0.30))); }
  else if (k == 2) c = mix(body, trim, smoothstep(0.10, 1.25, q.z + 0.25 * q.y));
  else if (k == 3) c = mix(body, trim, 0.8 * depths(vec2(q.z + 0.6 * q.x, q.y * 1.4 + abs(q.x)), 0.115, 0.0028));
  else if (k == 4) { vec2 b = bed(vec2(q.z, q.y + abs(q.x) * 0.9), 0.085); c = mix(mix(vec3(0.115, 0.105, 0.045), vec3(0.040, 0.058, 0.030), b.x), vec3(0.011, 0.018, 0.015), b.y); }
  else { float x = abs(q.x); c = mix(c, trim, soft(0.075 - x) * soft(q.z - 0.35)); c = mix(c, far, soft(0.008 - abs(x - 0.094)) * soft(q.z - 0.35)); vec2 g = vec2(q.z, q.y + x) / 0.055, w = fwidth(g) + 1e-5, t = clamp((abs(fract(g * 0.5) - 0.5) - 0.25) * 4.0 / w, -1.0, 1.0); c = mix(c, mix(INK, BONE, 0.5 + 0.5 * t.x * t.y), soft(-0.74 - q.z)); c = mix(c, trim, soft(0.012 - abs(q.z + 0.725))); }
}
// the shell of a helmet; q as on the resting body, uTint: the rider's color
void helmetPaint(vec3 q, inout vec3 c, inout vec3 m) {
  float y = q.y - 1.678, a = atan(q.x, q.z - 0.038); if (m.z < 0.5) { c = m.y > 0.5 ? vec3(0.35) : vec3(0.012, 0.013, 0.015); return; }      // straps, buckle, lining
  vec3 own = uTint * uTint * 0.85, base = uArt == 1 ? vec3(0.016, 0.017, 0.019) : uArt == 2 ? mix(own, BONE * 1.1, soft(y + 0.004 - 0.022 * cos(a))) : own;
  if (uArt == 2) base = mix(base, INK, soft(0.0022 - abs(y + 0.004 - 0.022 * cos(a)))); if (uArt == 3) { base = mix(base, light(own) ? INK : BONE, soft(0.0135 - abs(abs(q.x) - 0.022))); }
  vec2 p = vec2(abs(q.x) - 0.052, 0.0); float slot = 0.0; if (y > 0.02) { float z = q.z - 0.045; vec2 b = vec2(abs(q.x) - 0.050, abs(abs(z) - 0.034) - 0.017); slot = soft(0.0055 - length(vec2(b.x, max(b.y, 0.0)))); } base = mix(base, vec3(0.004), slot);
  float sg = q.x < 0.0 ? -1.0 : 1.0; if (uBrand > 0) { if (abs(q.x) > 0.06) base = mix(base, uArt == 1 ? uBa : uArt == 2 || !light(own) ? BONE : INK, 0.95 * brandWord(vec2(-sg * (q.z - 0.030), y + 0.022) / vec2(0.104, 0.0130))); if (q.z > 0.10 && uArt != 3) base = mix(base, uArt == 2 ? INK : uArt == 1 ? uBa : light(own) ? INK : BONE, 0.95 * brandMark(vec2(q.x, y - 0.050) / 0.030)); }
  c = base; m = uArt == 1 ? vec3(0.46, 0.0, 0.15) : vec3(0.30, 0.0, 0.9); m.z *= 1.0 - slot;
}
// q: place on the model in metres
void detail(vec3 q, inout vec3 n, inout vec3 c, inout vec3 m, inout float occ) {
  if (uKind == 6) { helmetPaint(q, c, m); return; }
  if (uKind == 3 && m.z > 1.5) {                                     // the shell of the board
    float s = m.x, e = m.y, part = m.z; m = vec3(0.30, 0.0, 1.0); vec3 trim = uTint * uTint; if (uArt == 0 && part > 3.5) c = trim;
    if (part > 2.5) { vec3 main = c; if (uArt > 0) boardArt(q, e, s, main, trim, c); if (uBrand > 0) { float r = q.y > 0.0 ? 1.0 : 0.0; c = mix(c, light(uArt == 2 ? trim : main) ? INK : BONE, 0.95 * r * max(brandWord(vec2(-q.x, q.z - 0.455) / vec2(0.250, 0.03125)), brandMark(vec2(-q.x, q.z - 0.530) / 0.085))); } }
    else if (uBrand > 0) c = mix(c, INK, 0.95 * max(brandMark(vec2(q.x, q.z - 0.40) / 0.170), brandWord(vec2(q.x, q.z - 0.27) / vec2(0.330, 0.04125))));
  }
  vec3 qn = normalize(cross(dFdx(q), dFdy(q))); vec3 w = abs(qn); vec2 uv = w.y > max(w.x, w.z) ? q.xz : w.x > w.z ? q.zy : q.xy; vec4 a = texture(uFoam, uv * 1.7), b = texture(uFoam, uv * 9.0);
  float aa = length(fwidth(uv));
  if (m.x > 0.90) {                                                 // grippy foam: grooves pressed into it
    vec2 g = uKind == 1 ? vec2(uv.x * 58.0, 0.0) : vec2((uv.x + uv.y) * 46.0, (uv.x - uv.y) * 46.0); if (uKind == 1 && w.y > max(w.x, w.z)) g = vec2(q.x * 58.0, 0.0);
    float k = min(abs(fract(g.x) - 0.5), uKind == 1 ? 1.0 : abs(fract(g.y) - 0.5)) * 2.0, l = 1.0 - smoothstep(0.10, 0.34, k), vis = 1.0 - smoothstep(0.004, 0.012, aa); c *= mix(0.86, 1.10 - 0.55 * l, vis) * (0.86 + 0.28 * b.b); occ *= mix(0.92, 1.0 - 0.35 * l, vis);
  } else if (uKind == 4 && m.y < 0.5) {                              // carbon under clear resin
    vec2 t = uv * 210.0; float tw = mod(floor(t.x) + floor(t.y), 4.0) < 2.0 ? 1.0 : 0.0, vis = 1.0 - smoothstep(0.0012, 0.004, aa); c = mix(vec3(0.022, 0.024, 0.027), c, 0.35); c *= mix(1.0, 0.72 + 0.56 * tw, vis);
  } else if (uKind == 2) {                                           // rubberised cloth with a glued seam
    c *= 0.84 + 0.30 * a.b; n = normalize(n + (vec3(b.b, b.a, b.g) - 0.5) * 0.10); if (w.y > 0.8 && abs(q.x) < 0.33) { float l = 1.0 - smoothstep(0.06, 0.20, abs(fract(q.z * 11.0) - 0.5)); c *= 1.0 - 0.35 * l; m.x = 0.92; float t = word(vec2((0.27 - q.x) / 0.54, (q.z + 1.52) / 0.135 * 1.0), vec2(0.5, 0.0)); c = mix(c, vec3(0.70, 0.69, 0.64), t); }
  } else {                                                           // paint: never perfectly clean, a little salt and wear
    float worn = smoothstep(0.62, 0.86, a.r * 0.6 + b.b * 0.4); m.x = clamp(m.x + 0.16 * (a.b - 0.45) + 0.12 * worn, 0.05, 1.0); c = mix(c, c * 0.90 + 0.012, worn * 0.5);
    if (uKind == 1 && uArt > 0 && m.z > 0.9 && m.x > 0.10) skiWrap(q, qn, c, uTint * uTint, c);
    if (uKind == 1 && w.x > 0.22 && m.z > 0.3) {         // name along the hull, numbers on the bow
      float sd = sign(q.x); vec2 p = vec2((sd > 0.0 ? 0.30 - q.z : q.z + 0.64) / 0.94, (q.y + 0.040) / 0.150); float t = word(p, vec2(0.0, 0.0)) * step(q.y, 0.125) * step(0.45, w.x); c = mix(c, uTint * uTint, t * 0.96); n = normalize(n + vec3(0.0, 0.45 * smoothstep(0.16, 0.08, q.y) * step(0.9, m.z), 0.0));      // the paint low on the sides catches some sky, or the sea turns it green
      vec2 p2 = vec2((sd > 0.0 ? 1.37 - q.z : q.z - 0.95) / 0.42, (q.y - 0.330) / 0.078); float dark = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(c, dark > 0.25 ? vec3(0.012, 0.022, 0.030) : vec3(0.75), word(p2, vec2(0.0, 0.5)) * 0.94);
    }
    if (uKind == 3 && w.y > 0.7 && uBrand == 0) { float t = word(vec2((q.y < 0.0 ? q.x + 0.135 : 0.135 - q.x) / 0.27, (q.z - 0.36) / 0.066), vec2(0.0, 0.0)); if (q.y > 0.0) c = mix(c, vec3(0.012, 0.020, 0.026), t * 0.9); }
  }
}
`;
  const API = { finish, decals, mesh, KIND };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).look = API;
})(typeof window !== 'undefined' ? window : globalThis);
