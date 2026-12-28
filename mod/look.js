// What things are made of. mat() turns a model's paint into surface properties; mesh is the GLSL that adds grain, weave, treads and lettering.
(function (root) {
  const near = (a, b, e = 0.012) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < e;
  const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => v / 255), KIND = { plain: 0, ski: 1, sled: 2, board: 3, foil: 4, boat: 5, stand: 6 };
  // [roughness, metal, clear coat] by kind and colour
  const T = {
    stand: [[hex(0x2f4e59), [0.92, 0, 0]], [hex(0x17323c), [0.48, 0, 0.15]], [hex(0x0e2129), [0.60, 0, 0]], [hex(0x9fb0b3), [0.24, 1, 0]], [hex(0x2b6677), [0.06, 0, 1]], [hex(0x3a4557), [0.4, 0, 1]]],
    board: [[hex(0x2a3d47), [0.96, 0, 0]], [hex(0x3a505b), [0.96, 0, 0]], [hex(0x17323c), [0.85, 0, 0]]],
    foil: [[hex(0x3f525b), [0.30, 0, 0.8]], [hex(0x93a5aa), [0.26, 1, 0]]],
  }, BASE = { stand: [0.32, 0, 1], sled: [0.62, 0, 0], board: [0.30, 0, 1], foil: [0.34, 0, 1], boat: [0.45, 0, 0.35], plain: [0.6, 0, 0] };
  function finish(kind, m, round) {
    const n = m.c.length / 3, out = new Float32Array(n * 3), t = T[kind] || [], c = m.c.slice ? m.c : Array.from(m.c);
    for (let i = 0; i < n; i++) { const q = [c[i * 3], c[i * 3 + 1], c[i * 3 + 2]], f = t.find(e => near(e[0], q)); const v = f ? f[1] : BASE[kind]; out[i * 3] = v[0]; out[i * 3 + 1] = v[1]; out[i * 3 + 2] = v[2]; }
    m.m = out; m.kind = KIND[kind]; m.round = round || 0; return m;
  }
  // lettering, drawn once onto a small picture
  function decals() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 256); g.fillStyle = '#fff'; g.textBaseline = 'middle';
    g.font = 'italic 900 104px Archivo,"Arial Narrow",Arial,sans-serif'; g.fillText('TOW FOIL', 14, 62, 480); g.fillText('RESCUE', 526, 62, 480);
    g.font = '700 84px Archivo,"Arial Narrow",Arial,sans-serif'; g.fillText('HA 4127 TF', 14, 190, 480); g.font = 'italic 800 84px Archivo,"Arial Narrow",Arial,sans-serif'; g.fillText('OUTER REEF', 526, 190, 480); return c;
  }
  const mesh = `
uniform int uKind; uniform sampler2D uFoam, uDecal; uniform vec3 uTint;
float word(vec2 p, vec2 at) { vec2 q = clamp(p, 0.01, 0.99), g = vec2(0.5, -0.5); return p == q ? textureGrad(uDecal, at + vec2(q.x, 1.0 - q.y) * 0.5, dFdx(p) * g, dFdy(p) * g).r : 0.0; }
// q: place on the model in metres
void detail(vec3 q, inout vec3 n, inout vec3 c, inout vec3 m, inout float occ) {
  vec3 qn = normalize(cross(dFdx(q), dFdy(q))); vec3 w = abs(qn); vec2 uv = w.y > max(w.x, w.z) ? q.xz : w.x > w.z ? q.zy : q.xy; vec4 a = texture(uFoam, uv * 1.7), b = texture(uFoam, uv * 9.0);
  float aa = length(fwidth(uv));
  if (m.x > 0.90) {                                                 // grippy foam: grooves pressed into it
    bool ski = uKind == 1 || uKind == 6; vec2 g = ski ? vec2(uv.x * 58.0, 0.0) : vec2((uv.x + uv.y) * 46.0, (uv.x - uv.y) * 46.0); if (ski && w.y > max(w.x, w.z)) g = vec2(q.x * 58.0, 0.0);
    float k = min(abs(fract(g.x) - 0.5), ski ? 1.0 : abs(fract(g.y) - 0.5)) * 2.0, l = 1.0 - smoothstep(0.10, 0.34, k), vis = 1.0 - smoothstep(0.004, 0.012, aa); c *= mix(0.86, 1.10 - 0.55 * l, vis) * (0.86 + 0.28 * b.b); occ *= mix(0.92, 1.0 - 0.35 * l, vis);
  } else if (uKind == 4 && m.y < 0.5) {                              // carbon under clear resin
    vec2 t = uv * 210.0; float tw = mod(floor(t.x) + floor(t.y), 4.0) < 2.0 ? 1.0 : 0.0, vis = 1.0 - smoothstep(0.0012, 0.004, aa); c = mix(vec3(0.022, 0.024, 0.027), c, 0.35); c *= mix(1.0, 0.72 + 0.56 * tw, vis);
  } else if (uKind == 2) {                                           // rubberised cloth with a glued seam
    c *= 0.84 + 0.30 * a.b; n = normalize(n + (vec3(b.b, b.a, b.g) - 0.5) * 0.10); if (w.y > 0.8 && abs(q.x) < 0.33) { float l = 1.0 - smoothstep(0.06, 0.20, abs(fract(q.z * 11.0) - 0.5)); c *= 1.0 - 0.35 * l; m.x = 0.92; float t = word(vec2((0.27 - q.x) / 0.54, (q.z + 1.52) / 0.135 * 1.0), vec2(0.5, 0.0)); c = mix(c, vec3(0.70, 0.69, 0.64), t); }
  } else {                                                           // paint: never perfectly clean, a little salt and wear
    float worn = smoothstep(0.62, 0.86, a.r * 0.6 + b.b * 0.4); m.x = clamp(m.x + 0.16 * (a.b - 0.45) + 0.12 * worn, 0.05, 1.0); c = mix(c, c * 0.90 + 0.012, worn * 0.5);
    if (uKind == 1 && w.x > 0.22 && m.z > 0.3) {         // name along the hull, numbers on the bow
      float sd = sign(q.x); vec2 p = vec2((sd > 0.0 ? 0.30 - q.z : q.z + 0.64) / 0.94, (q.y + 0.040) / 0.150); float t = word(p, vec2(0.0, 0.0)) * step(q.y, 0.125) * step(0.45, w.x); c = mix(c, uTint * uTint, t * 0.96); n = normalize(n + vec3(0.0, 0.45 * smoothstep(0.16, 0.08, q.y) * step(0.9, m.z), 0.0));      // the paint low on the sides catches some sky, or the sea turns it green
      vec2 p2 = vec2((sd > 0.0 ? 1.37 - q.z : q.z - 0.95) / 0.42, (q.y - 0.330) / 0.078); float dark = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(c, dark > 0.25 ? vec3(0.012, 0.022, 0.030) : vec3(0.75), word(p2, vec2(0.0, 0.5)) * 0.94);
    }
    if (uKind == 6 && w.x > 0.45 && c.r + c.g + c.b > 0.0) {         // the same on the stand-up
      float sd = sign(q.x); vec2 p = vec2((sd > 0.0 ? 0.36 - q.z : q.z + 0.80) / 1.16, (q.y - 0.015) / 0.155), p2 = vec2((sd > 0.0 ? 1.18 - q.z : q.z - 0.62) / 0.56, (q.y - 0.345) / 0.085);
      float t = max(word(p, vec2(0.0, 0.0)), word(p2, vec2(0.0, 0.5))), dark = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(c, dark > 0.25 ? vec3(0.012, 0.022, 0.030) : vec3(0.75), t * 0.94);
    }
    if (uKind == 3 && w.y > 0.7) { float t = word(vec2((q.y < 0.0 ? q.x + 0.135 : 0.135 - q.x) / 0.27, (q.z - 0.36) / 0.066), vec2(0.0, 0.0)); if (q.y > 0.0) c = mix(c, vec3(0.012, 0.020, 0.026), t * 0.9); }
  }
}
`;
  const API = { finish, decals, mesh, KIND };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).look = API;
})(typeof window !== 'undefined' ? window : globalThis);
