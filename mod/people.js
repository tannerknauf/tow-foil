// The riders: Grayson, Tanner and Caitlin. Their bodies are modelled in Blender (see blender/) and arrive from mod/rider-<id>.js.
// bones(id, j, mat, o) turns a pose (where the joints are) into one matrix per bone; glsl says what skin, neoprene, hair and cloth look like.
(function (root) {
  const { max, min, abs, sin, cos, acos } = Math, BONES = 25, who = {};
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]);
  const unit = (a, d) => { const l = len(a); return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : d || [0, 1, 0]; }, mix = (a, b, k) => add(a, sub(b, a), k), X = v => [-v[0], v[1], v[2]];
  const step = (a, b, v) => { const k = min(1, max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

  // a frame: origin, along (y), and a second direction that settles the twist (z)
  function frame(o, d, s) { const y = unit(d), z = unit(sub(s, [y[0] * dot(s, y), y[1] * dot(s, y), y[2] * dot(s, y)]), abs(y[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]); return { o, x: cross(y, z), y, z }; }
  // Bones: 0 pelvis, 1 belly, 2 chest, 3 neck, 4 head, 5-7 left arm, 8-10 right arm, 11-13 left leg, 14-16 right leg, 17-18 left fingers, 19-20 right fingers, 21 long hair, 22 eyelids, 23-24 the top of each arm, which swings with it but takes less than half of its twist, so a shoulder never wrings like a cloth
  function resting(R) {
    const f = [], up = sub(R.nk, R.P), L = len(up), at = y => add(R.P, unit(up), (y - R.P[1]) * L / (R.nk[1] - R.P[1])), c = (a, b, s) => f.push({ ...frame(a, sub(b, a), s), l: len(sub(b, a)) });
    const f1 = (R.s1[1] - R.P[1]) / (R.nk[1] - R.P[1]), f2 = (R.s2[1] - R.P[1]) / (R.nk[1] - R.P[1]);
    c(R.P, at(R.s1[1]), [0, 0, 1]); c(at(R.s1[1]), at(R.s2[1]), [0, 0, 1]); c(at(R.s2[1]), R.nk, [0, 0, 1]); c(R.nk, R.hb, [0, 0, 1]); c(R.hb, add(R.hb, [0, 0.13, 0]), [0, 0, 1]);
    for (const m of [v => v, X]) { c(m(R.sh), m(R.el), [0, 0, -1]); c(m(R.el), m(R.wr), [0, 0, -1]); c(m(R.wr), m(R.ha), m(R.hinge)); }
    for (const m of [v => v, X]) { c(m(R.hip), m(R.kn), [0, 0, 1]); c(m(R.kn), m(R.an), [0, 0, 1]); c(m(R.an), m(R.toe), [0, 1, 0]); }
    const h = add(R.hb, [0, 0.02, -0.055]); return { f, L, f1, f2, neck: len(sub(R.hb, R.nk)), hair: frame(h, [0, -1, 0], [0, 0, 1]) };
  }
  // which way an elbow or knee points: off the straight line, or along `back` when the limb is nearly straight
  const bend = (a, m, b, back) => { const d = unit(sub(b, a)), v = sub(m, a), o = sub(v, [d[0] * dot(v, d), d[1] * dot(v, d), d[2] * dot(v, d)]), w = step(0.012, 0.05, len(o)); return add([back[0] * (1 - w), back[1] * (1 - w), back[2] * (1 - w)], unit(o, back), w); };
  // moves the frame r to the frame q, stretched k along the bone: [x, y, z columns, origin]
  const carry = (r, q, k) => { const c = n => { const a = r.x[n], b = r.y[n] * k, e = r.z[n]; return [0, 1, 2].map(i => q.x[i] * a + q.y[i] * b + q.z[i] * e); }, A = [c(0), c(1), c(2)]; return [...A, [0, 1, 2].map(i => q.o[i] - A[0][i] * r.o[0] - A[1][i] * r.o[1] - A[2][i] * r.o[2])]; };
  const turn = (M, v) => [0, 1, 2].map(i => M[0][i] * v[0] + M[1][i] * v[1] + M[2][i] * v[2]), mul = (A, B) => [turn(A, B[0]), turn(A, B[1]), turn(A, B[2]), add(turn(A, B[3]), A[3])];
  // a turn by a about the line through p along the unit vector u
  function about(p, u, a) { const c = cos(a), s = sin(a), k = 1 - c, R = [[c + u[0] * u[0] * k, u[1] * u[0] * k + u[2] * s, u[2] * u[0] * k - u[1] * s], [u[0] * u[1] * k - u[2] * s, c + u[1] * u[1] * k, u[2] * u[1] * k + u[0] * s], [u[0] * u[2] * k + u[1] * s, u[1] * u[2] * k - u[0] * s, c + u[2] * u[2] * k]]; return [...R, sub(p, turn(R, p))]; }

  // j: the joints. o.grip 0 to 1: hands open or closed, round a bar that runs along j.barL / j.barR. o.hair: where long hair is being pulled
  function bones(id, j, mat, o) {
    const w = who[id], R = w.rest, S = w.S || (w.S = resting(R)), M = [], grip = o && o.grip || 0;
    const up = unit(sub(j.nk, j.P)), fh = unit(cross(j.Lh, up)), fc = unit(cross(j.Lc, up)), fm = unit(add(fh, fc)), Up = unit(cross(fh, j.Lh)), l = len(sub(j.nk, j.P)), k = l / S.L, at = t => add(j.P, up, l * t);
    const go = (i, p, d, s, q) => { M[i] = carry(S.f[i], frame(p, d, s), q); };
    go(0, j.P, add(Up, up), fh, k); go(1, at(S.f1), up, fm, k); go(2, at(S.f2), up, fc, k);
    const hu = unit(j.hu), nd = unit(sub(add(j.hc, hu, -0.082), j.nk)), hb = add(j.nk, nd, S.neck * 0.96); go(3, j.nk, nd, unit(add(fc, j.look)), 0.96); go(4, hb, hu, j.look, 1);
    let i = 5;
    for (const [q, s, e, r, h, bar] of [[v => v, j.shL, j.elL, j.wrL, j.haL, j.barL], [X, j.shR, j.elR, j.wrR, j.haR, j.barR]]) {
      const b = bend(s, e, r, [-fc[0], -fc[1], -fc[2]]); go(i, s, sub(e, s), b, len(sub(e, s)) / S.f[i].l); { const F0 = S.f[i], T = v => turn(M[2], v), d0 = unit(T(F0.y)), d1 = unit(sub(e, s)), c = cross(d0, d1), a = Math.atan2(len(c), dot(d0, d1)), z = T(F0.z), zz = len(c) > 1e-4 ? turn(about([0, 0, 0], unit(c), a), z) : z, w0 = Math.atan2(dot(d1, cross(zz, b)), dot(zz, b)), tw = 0.42 * w0 * (1 - step(2.5, 3.1, abs(w0))); M[i === 5 ? 23 : 24] = carry(F0, frame(s, d1, turn(about([0, 0, 0], d1, tw), zz)), len(sub(e, s)) / F0.l); } go(i + 1, e, sub(r, e), b, len(sub(r, e)) / S.f[i + 1].l);
      const free = turn(M[i + 1], q(R.hinge)); go(i + 2, r, sub(h, r), bar ? mix(free, bar, grip) : free, 1);
      const hd = unit(sub(R.ha, R.wr)), ax = unit(cross(q(hd), q(R.palm))), n = i === 5 ? 17 : 19;
      M[n] = mul(M[i + 2], about(q(R.k1), ax, 0.16 + 1.10 * grip)); M[n + 1] = mul(M[n], about(q(R.k2), ax, 0.22 + 1.28 * grip)); i += 3;
    }
    for (const [h, n, a, t] of [[j.hipL, j.knL, j.anL, j.toeL], [j.hipR, j.knR, j.anR, j.toeR]]) { const b = bend(h, n, a, fh); go(i, h, sub(n, h), b, len(sub(n, h)) / S.f[i].l); go(i + 1, n, sub(a, n), b, len(sub(a, n)) / S.f[i + 1].l); go(i + 2, a, sub(t, a), unit(sub(n, a)), 1); i += 3; }
    { // long hair hangs from the back of the head, pulled down and by the wind, but never far enough to pass through the shoulders
      const down = [-hu[0], -hu[1], -hu[2]], to = unit(mix(down, unit(o && o.hair || [0, -1, 0]), 0.6)), a = acos(min(1, max(-1, dot(down, to)))), d = unit(mix(down, to, min(1, 0.62 / max(a, 1e-3))));
      M[21] = carry(S.hair, frame(add(turn(M[4], S.hair.o), M[4][3]), d, j.look), 1);
    }
    M[22] = mul(M[4], about(R.eye, [1, 0, 0], 0.22 + 0.96 * (o && o.blink || 0)));      // both lids turn about the line through the eyes, and rest a little way down
    const out = new Float32Array(BONES * 16);
    for (let b = 0; b < BONES; b++) for (let c = 0; c < 4; c++) {
      const v = M[b][c]; for (let n = 0; n < 3; n++) out[b * 16 + c * 4 + n] = mat ? mat[n] * v[0] + mat[4 + n] * v[1] + mat[8 + n] * v[2] + (c === 3 ? mat[12 + n] : 0) : v[n];
      out[b * 16 + c * 4 + 3] = c === 3 ? 1 : 0;
    }
    return out;
  }
  // his left becomes his right: the same skeleton in a mirror
  function mirror(j) { const o = {}; for (const k in j) o[/L$/.test(k) ? k.slice(0, -1) + 'R' : /R$/.test(k) ? k.slice(0, -1) + 'L' : k] = X(j[k]); for (const k of ['Lh', 'Lc']) if (j[k]) o[k] = [j[k][0], -j[k][1], -j[k][2]]; return o; }

  // Models arrive as text: 28 bytes a point (place, which way a hair runs, normal, 4 bones, 4 weights, paint and crevice, surface and kind), then the triangles, numbered from the start of their group
  const bytes = s => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); return b; };
  function load(meta, v, i) { who[meta.id] = { ...meta, take() { const g = { v: bytes(v), i: new Uint32Array(new Uint16Array(bytes(i).buffer)) }; for (const n in meta.groups) { const [a, k, b] = meta.groups[n]; for (let e = a; e < a + k; e++) g.i[e] += b; } v = i = null; return g; } }; }
  // the stretches of triangles to draw for an outfit: [first, how many], neighbours joined
  function wears(id, fit) { const w = who[id], out = []; for (const [a, k] of (w.fits[fit] || w.fits.classic).map(n => w.groups[n]).filter(Boolean).sort((a, b) => a[0] - b[0])) { const l = out[out.length - 1]; if (l && l[0] + l[1] === a) l[1] += k; else out.push([a, k]); } return out; }
  // the two who are not riding: one drives the ski, the other looks after the boat
  const others = id => Object.keys(who).filter(k => k !== id);

  const glsl = `
in vec3 P, N, Q, vT; in vec4 vC, vK; uniform float uHide, uWet; uniform vec3 uSuit, uEl, uKn, uNk; uniform sampler2D uFoam;
float ln(float d, float w) { float a = fwidth(d) + 1e-5; return 1.0 - smoothstep(w, w + a, abs(d)); }
float vn(float x) { float i = floor(x), f = fract(x); return mix(fract(sin(i * 127.1) * 43758.5453), fract(sin((i + 1.0) * 127.1) * 43758.5453), f * f * (3.0 - 2.0 * f)); }
int kind; float cover, strand;
// tilts n as if the surface were raised by h metres, whichever way the body is turned
vec3 raised(vec3 n, float h) { vec3 X = dFdx(P), Y = dFdy(P), a = cross(Y, n), b = cross(n, X); float d = dot(X, a); return normalize(abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b) + n * 1e-12); }
// drops of water standing on skin or neoprene: one in each little cell, some cells dry
float beads(vec3 q, float f) { vec3 g = q * f, i = floor(g), r = fract(sin(vec3(dot(i, vec3(127.1, 311.7, 74.7)), dot(i, vec3(269.5, 183.3, 246.1)), dot(i, vec3(113.5, 271.9, 124.6)))) * 43758.5453), d = fract(g) - 0.5 - (r - 0.5) * 0.45; float s = 0.05 + 0.20 * r.x * r.y; return max(0.0, s * s - dot(d, d)) / s * step(0.35, r.z); }
// q: place on the resting body in metres. cover: how much of the pixel this piece fills (loose hair ends)
void person(vec3 q, inout vec3 n, out vec3 c, out vec3 m, inout float occ) {
  kind = int(vK.w * 255.0 + 0.5); cover = 1.0; float ax = abs(q.x), y = q.y;
  if (uHide > 0.5 && ((kind > 3 && kind < 8) || kind == 12 || (y > uNk.y - 0.05 && ax < 0.15) || ((kind == 8 || kind == 9) && (!gl_FrontFacing || (y > uNk.y - 0.30 && ax < 0.235))))) discard;                       // his own head is not in his way
  c = vC.rgb * vC.rgb; m = vK.rgb; occ = vC.a; vec4 f0 = texture(uFoam, vec2(q.x + q.z * 0.7, y) * 3.1), f1 = texture(uFoam, vec2(q.z - q.x * 0.6, y) * 11.0);
  vec3 a = vec3(ax, q.yz); float el = length(a - uEl), kn = length(a - uKn), bendy = exp(-pow(el / 0.075, 2.0)) + exp(-pow(kn / 0.095, 2.0)) + 0.6 * exp(-pow((y - uKn.y - 0.44) / 0.06, 2.0)), cr = sin((y + 0.35 * q.z + 0.03 * f0.b) * 230.0) * bendy * smoothstep(0.35, 0.65, f0.b);
  float nv = max(dot(n, normalize(uCam - P)), 0.0), px = length(fwidth(q)), close = 1.0 - smoothstep(0.0008, 0.0024, px), drop = 0.0; strand = 0.5;
  if (uWet > 0.05 && px < 0.0024 && (kind < 3 || kind == 11)) drop = beads(q, 150.0) * close * uWet;
  if (kind == 0) {                                                                                                 // skin: uneven in tone, a little redder in places, never plastic
    float red = f0.b - 0.5, fine = f1.b - 0.5; c *= vec3(1.05, 0.97, 0.92) * (1.0 + 0.13 * fine) * mix(vec3(1.0), vec3(1.05, 0.93, 0.92), clamp(0.5 + 1.6 * red, 0.0, 1.0)); n = normalize(n + (f1.bab - 0.5) * 0.045 * close); occ = occ * (0.62 + 0.38 * occ);
    m.x = mix(clamp(m.x + 0.10 * fine, 0.05, 1.0), 0.24 + 0.16 * f1.a, uWet * (0.45 + 0.35 * f0.b)); c *= 1.0 - 0.10 * uWet;
  }
  else if (kind == 1) {                                                                                            // neoprene: matte, creased where it bends, glued seams
    float pit = exp(-(pow(ax - uEl.x * 0.50, 2.0) + pow(y - uNk.y + 0.19, 2.0)) / 0.0060), ply = cr + sin((y - 1.5 * ax + 0.05 * f0.b) * 170.0) * pit * smoothstep(0.30, 0.65, f0.b); n = raised(n, 0.00070 * ply + 0.0030 * f0.b * smoothstep(0.004, 0.001, px)); n = normalize(n + (f1.bab - 0.5) * 0.06); occ *= 1.0 - 0.22 * clamp(-ply, 0.0, 1.0);
    c *= 0.92 + 0.2 * f0.b; float side = smoothstep(0.004, 0.0, abs(q.z + 0.004) - 0.022 * smoothstep(uKn.y + 0.40, uKn.y + 0.22, y)) * step(0.10, ax) * step(y, uKn.y + 0.40); c = mix(c, vec3(0.040, 0.045, 0.050), side);
    float seam = max(ln(y - uKn.y - 0.13, 0.0012), ln(y - uKn.y + 0.13, 0.0012)); c = mix(c, vec3(0.045), seam * step(y, uKn.y + 0.3)); if (y > uEl.y && el > 0.120 && el < 0.136 && ax > 0.19) c = uSuit * uSuit * 0.8;
    m.x = mix(m.x + 0.08 * f1.a, 0.60, uWet * 0.8);
  } else if (kind == 2) {                                                                                          // the inflatable vest: black neoprene, air bladders under tight ripstop, piping and a yoke in the colour from the locker. The panels are the ones in blender/vest.py
    float h = y - uNk.y; vec2 e = q.z > 0.0 ? abs(vec2(ax - 0.074, h + 0.165)) - vec2(0.018, 0.075) : abs(vec2(ax, h + 0.135)) - vec2(0.067, 0.080); float pan = (q.z > 0.0 ? 0.030 : 0.045) - length(max(e, 0.0)) - min(max(e.x, e.y), 0.0);
    float aw = fwidth(pan) + 1e-5, in1 = smoothstep(-aw, aw, pan), pipe = 1.0 - smoothstep(0.0022, 0.0022 + aw, abs(pan)), vis = 1.0 - smoothstep(0.0006, 0.0022, length(fwidth(q)));
    vec3 own = uSuit * uSuit * 0.85; c = mix(vec3(0.0135, 0.0150, 0.0170), vec3(0.030, 0.033, 0.037) * (1.0 + 0.25 * vis * step(0.86, max(fract(q.x * 170.0), fract(y * 170.0)))), in1) * (0.86 + 0.28 * f0.b);
    float yoke = (q.z > 0.0 ? 0.0 : in1) * smoothstep(0.0, 0.0012 + aw, h + 0.052 + 0.18 * ax) + step(0.0, h - 0.004) * 0.0; c = mix(c, own * (0.88 + 0.24 * f0.b), max(pipe, yoke));
    if (q.z < 0.0) c = mix(c, vec3(0.0135), ln(h + 0.150, 0.0011) * in1); m = vec3(mix(0.74, 0.50, in1), 0.0, 0.0); n = normalize(n + (f1.bab - 0.5) * 0.10 + vec3(0.0, cr * 0.10, 0.0));
    if (ax < 0.0048 && q.z > 0.0) { c = vec3(0.022 + 0.02 * step(0.5, fract(y * 260.0)) * vis); m = vec3(0.38, 0.5, 0.0); } m.x = mix(m.x, m.x * 0.68, uWet);
  } else if (kind == 4) {                                                                                          // hair: fine strands cut out of a wide strip, thinning towards the tips
    float s = vK.x, u = vK.y, v = vK.z, e = abs(u * 2.0 - 1.0), scalp = step(abs(s - 0.50196), 0.001), far = 1.0 - smoothstep(0.35, 1.3, fwidth(u) * 30.0); strand = mix(0.5, vn(u * 30.0 + s * 310.0), far); float tuft = vn(u * 7.0 + s * 970.0);
    float d = 0.58 * tuft + 0.42 * strand - mix(0.10 + pow(v, 2.0) * 0.80 + e * e * e * 0.42 + 0.30 * smoothstep(0.09, 0.0, v), 0.02 + pow(v, 2.6) * 0.95, scalp); cover = clamp(d / max(fwidth(d) * 1.3, 0.04) + 0.5, 0.0, 1.0); if (cover < 0.06) discard;
    c *= (0.58 + 0.66 * strand) * (0.84 + 0.32 * tuft) * mix(mix(0.50, 1.10, smoothstep(0.0, 0.55, v)), 0.60, scalp); c = mix(c, c * vec3(0.62, 0.58, 0.55), uWet * 0.8); n = normalize(n + vec3(0.0, 0.20, 0.0)); m = vec3(mix(0.80, 0.55, uWet), 0.0, 0.0); occ = mix(occ, 1.0, 0.30);
  } else if (kind == 12) {                                                                                         // an eyebrow: short hairs that lean outwards, thick in the middle, thinning to nothing at the edges
    float u = vK.y, v = vK.z, a = v * 34.0 - u * mix(1.5, 7.0, v) + vK.x * 60.0, far = 1.0 - smoothstep(0.35, 1.3, fwidth(a)), h = mix(0.5, vn(a), far), body = smoothstep(0.0, 0.34, u) * smoothstep(1.0, 0.62, u) * smoothstep(0.0, 0.20, v) * smoothstep(1.0, 0.62, v), d = body * 1.15 + 0.62 * h - 0.92;
    cover = clamp(d / max(fwidth(d) * 1.2, 0.30) + 0.5, 0.0, 1.0); if (cover < 0.06) discard; c *= 0.55 + 0.5 * h; m = vec3(0.85, 0.0, 0.0);
  } else if (kind == 6) {                                                                                          // the eye: the lid throws a shadow over the top of it, the white is never paper white
    float mx = max(c.r, max(c.g, c.b)), col = step(0.22, (mx - min(c.r, min(c.g, c.b))) / max(mx, 0.02)) * step(0.012, mx), lid = smoothstep(0.0060, -0.0015, y - uNk.y - 0.1885); c *= mix(vec3(0.80, 0.74, 0.70), vec3(0.56), col) * mix(0.34, 1.0, lid); occ *= mix(0.35, 1.0, lid); m.z = min(m.z, 0.45);
  } else if (kind == 5) { float tw = sin((q.x + y) * 1900.0), vis = 1.0 - smoothstep(0.0006, 0.002, length(fwidth(q))); c *= (0.86 + 0.26 * f0.b) * (1.0 + 0.08 * tw * vis); }      // washed cotton twill
  else if (kind == 8) {                                                                                            // cloth: jersey, denim (about 0.1), ripstop (about 0.2)
    float vis = 1.0 - smoothstep(0.0006, 0.002, length(fwidth(q))), g = vK.y; n = normalize(n + (f0.bab - 0.5) * 0.16 + (f1.bab - 0.5) * 0.10 + vec3(0.0, cr * 0.20, 0.0)); c *= 0.93 + 0.14 * f0.b;
    if (g > 0.05 && g < 0.15) c = mix(c, vec3(0.36, 0.42, 0.50), 0.16 * f1.b) * (1.0 + 0.22 * sin((q.x + q.z + y) * 2300.0) * vis); else if (g > 0.15 && g < 0.25) c *= 1.0 + 0.10 * vis * step(0.86, max(fract(q.x * 170.0), fract(y * 170.0))); m = vec3(mix(vK.x, 0.62, uWet * 0.6), 0.0, 0.0); c *= mix(1.0, 0.78, uWet);
  } else if (kind == 9) { n = normalize(n + (f0.bab - 0.5) * 0.12 + (f1.bab - 0.5) * 0.13 + vec3(0.0, cr * 0.24, 0.0)); c *= 0.90 + 0.2 * f0.b; m = vec3(vK.x + 0.08 + 0.14 * f1.a, 0.0, 0.05); }      // leather
  else if (kind == 10) { n = normalize(n + (f1.bab - 0.5) * 0.05); c *= 0.85 + 0.30 * f1.b; m.x += 0.12 * f0.b; }                                    // armour plate, metal
  else if (kind == 11 && vK.y > 0.2 && vK.y < 0.8) {                                                                 // the rash guard and the board shorts (marks from blender/dress.py): navy, with the front or a stripe in the colour from the locker
    float d, w; if (vK.y < 0.45) { float s = uEl.x / 0.312; d = mix(0.140, 0.062, smoothstep(uNk.y - 0.19, uNk.y + 0.02, y)) * s + 0.016 * s * smoothstep(0.12, 0.0, abs(y - uNk.y + 0.20)) - ax; } else { float h = y - uKn.y - 0.055; d = min(h - 0.024, 0.060 - h); }
    w = fwidth(d) + 1e-5; float k = smoothstep(-w, w, d), seam = 1.0 - smoothstep(0.0009, 0.0009 + w, abs(d)); vec3 navy = vec3(0.010, 0.020, 0.060), own = uSuit * uSuit * 0.85; c = mix(navy, own, k) * (0.90 + 0.2 * f0.b); c *= 1.0 - 0.45 * seam;
    float loose = step(0.45, vK.y) * smoothstep(uNk.y - 0.46, uKn.y + 0.10, y), ply = sin(q.z * 62.0 + ax * 38.0 + y * 13.0 + 5.0 * f0.b) * loose + 0.45 * cr * step(vK.y, 0.45); n = raised(n, 0.0021 * ply * (0.4 + 0.6 * f0.a) * smoothstep(0.004, 0.001, px)); occ *= 1.0 - 0.25 * clamp(-ply, 0.0, 1.0);      // board shorts hang in soft folds, lycra creases where it bends
    n = normalize(n + (f1.bab - 0.5) * 0.10); m = vec3(mix(vK.x, 0.56, uWet * 0.7), 0.0, 0.0); c *= mix(1.0, 0.84, uWet);
  }
  else if (kind == 11) { float own = step(0.10, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))); c = mix(uSuit * uSuit * c * 0.9, c, own) * (0.90 + 0.2 * f0.b); if (vK.y > 0.9) m = vec3(0.4, 0.0, 0.0); }      // painted in the colour picked in the locker
  if (drop > 0.0) { n = raised(n, drop * 0.0045); m.x = mix(m.x, 0.10, smoothstep(0.0, 0.05, drop)); }
  if (m.z < 0.1 && kind != 4) m.x = mix(m.x, 1.0, 0.75 * pow(1.0 - nv, 3.0));                                       // no white outline where a limb turns away
}
// what plain lighting leaves out: light soaking through skin, the sheen along hair, lit strips
vec3 glowing(vec3 o, vec3 c, vec3 n, vec3 P, float occ) {
  float s = dot(n, uSun);
  if (kind == 0) { vec3 k = vec3(0.30, 0.50, 0.20), own = c / max(dot(c, k), 1e-3); o = mix(o, dot(o, k) * own, 0.55); return o + c * uSunC * occ * (0.030 + 0.10 * smoothstep(-0.5, 0.6, s) * vec3(1.25, 0.62, 0.45)); }
  if (kind == 6) { vec3 k = vec3(0.30, 0.50, 0.20); return mix(o, dot(o, k) * c / max(dot(c, k), 1e-3), 0.45); }
  if (kind == 4) {                                                                                                 // two streaks of light across the strands: a clear one, and a wider one in the colour of the hair a little further down
    vec3 k = vec3(0.30, 0.50, 0.20), T = normalize(vT + n * (strand - 0.5) * 0.35), h = normalize(uSun + normalize(uCam - P)); o = mix(o, dot(o, k) * c / max(dot(c, k), 1e-3), 0.55) + c * uSunC * 0.04 * occ;
    float a = dot(T, h) + 0.06, b = dot(T, h) - 0.12, t = dot(T, uSun); o += uSunC * smoothstep(-0.20, 0.55, s) * occ * occ * ((c * 0.5 + 0.03) * pow(max(0.0, 1.0 - a * a), 70.0) * mix(0.20, 0.45, uWet) + c * 0.42 * pow(max(0.0, 1.0 - b * b), 9.0) + c * 0.10 * sqrt(max(0.0, 1.0 - t * t))); return o; }
  if (kind == 11 && vK.y > 0.9) return o + uSuit * uSuit * 1.6; return o;
}
`;
  const API = { add: load, get: id => who[id] || who[Object.keys(who)[0]], others, wears, bones, mirror, BONES, glsl };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).people = API;
})(typeof window !== 'undefined' ? window : globalThis);
