// The riders: Grayson, Tanner and Caitlin. Their bodies are modelled in Blender (see blender/) and arrive from mod/rider-<id>.js.
// bones(id, j, mat, o) turns a pose (where the joints are) into one matrix per bone; glsl says what skin, neoprene, hair and cloth look like.
(function (root) {
  const { max, min, abs, sin, cos, acos } = Math, BONES = 22, who = {};
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]);
  const unit = (a, d) => { const l = len(a); return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : d || [0, 1, 0]; }, mix = (a, b, k) => add(a, sub(b, a), k), X = v => [-v[0], v[1], v[2]];
  const step = (a, b, v) => { const k = min(1, max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

  // a frame: origin, along (y), and a second direction that settles the twist (z)
  function frame(o, d, s) { const y = unit(d), z = unit(sub(s, [y[0] * dot(s, y), y[1] * dot(s, y), y[2] * dot(s, y)]), abs(y[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]); return { o, x: cross(y, z), y, z }; }
  // Bones: 0 pelvis, 1 belly, 2 chest, 3 neck, 4 head, 5-7 left arm, 8-10 right arm, 11-13 left leg, 14-16 right leg, 17-18 left fingers, 19-20 right fingers, 21 long hair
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
      const b = bend(s, e, r, [-fc[0], -fc[1], -fc[2]]); go(i, s, sub(e, s), b, len(sub(e, s)) / S.f[i].l); go(i + 1, e, sub(r, e), b, len(sub(r, e)) / S.f[i + 1].l);
      const free = turn(M[i + 1], q(R.hinge)); go(i + 2, r, sub(h, r), bar ? mix(free, bar, grip) : free, 1);
      const hd = unit(sub(R.ha, R.wr)), ax = unit(cross(q(hd), q(R.palm))), n = i === 5 ? 17 : 19;
      M[n] = mul(M[i + 2], about(q(R.k1), ax, 0.16 + 1.10 * grip)); M[n + 1] = mul(M[n], about(q(R.k2), ax, 0.22 + 1.28 * grip)); i += 3;
    }
    for (const [h, n, a, t] of [[j.hipL, j.knL, j.anL, j.toeL], [j.hipR, j.knR, j.anR, j.toeR]]) { const b = bend(h, n, a, fh); go(i, h, sub(n, h), b, len(sub(n, h)) / S.f[i].l); go(i + 1, n, sub(a, n), b, len(sub(a, n)) / S.f[i + 1].l); go(i + 2, a, sub(t, a), unit(sub(n, a)), 1); i += 3; }
    { // long hair hangs from the back of the head, pulled down and by the wind, but never far enough to pass through the shoulders
      const down = [-hu[0], -hu[1], -hu[2]], to = unit(mix(down, unit(o && o.hair || [0, -1, 0]), 0.6)), a = acos(min(1, max(-1, dot(down, to)))), d = unit(mix(down, to, min(1, 0.62 / max(a, 1e-3))));
      M[21] = carry(S.hair, frame(add(turn(M[4], S.hair.o), M[4][3]), d, j.look), 1);
    }
    const out = new Float32Array(BONES * 16);
    for (let b = 0; b < BONES; b++) for (let c = 0; c < 4; c++) {
      const v = M[b][c]; for (let n = 0; n < 3; n++) out[b * 16 + c * 4 + n] = mat ? mat[n] * v[0] + mat[4 + n] * v[1] + mat[8 + n] * v[2] + (c === 3 ? mat[12 + n] : 0) : v[n];
      out[b * 16 + c * 4 + 3] = c === 3 ? 1 : 0;
    }
    return out;
  }
  // his left becomes his right: the same skeleton in a mirror
  function mirror(j) { const o = {}; for (const k in j) o[/L$/.test(k) ? k.slice(0, -1) + 'R' : /R$/.test(k) ? k.slice(0, -1) + 'L' : k] = X(j[k]); for (const k of ['Lh', 'Lc']) if (j[k]) o[k] = [j[k][0], -j[k][1], -j[k][2]]; return o; }

  // Models arrive as text: 28 bytes a point (place, normal, 4 bones, 4 weights, paint and crevice, surface and kind), then the triangles
  const bytes = s => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); return b; };
  function load(meta, v, i) { who[meta.id] = { ...meta, take() { const g = { v: bytes(v), i: new Uint16Array(bytes(i).buffer) }; v = i = null; return g; } }; }
  // the two who are not riding: one drives the ski, the other looks after the boat
  const others = id => Object.keys(who).filter(k => k !== id);

  const glsl = `
in vec3 P, N, Q; in vec4 vC, vK; uniform float uHide, uWet; uniform vec3 uSuit, uEl, uKn, uNk; uniform sampler2D uFoam;
float ln(float d, float w) { float a = fwidth(d) + 1e-5; return 1.0 - smoothstep(w, w + a, abs(d)); }
// q: place on the resting body in metres
void person(vec3 q, inout vec3 n, out vec3 c, out vec3 m, inout float occ) {
  int kind = int(vK.w * 255.0 + 0.5); float ax = abs(q.x), y = q.y;
  if (uHide > 0.5 && (kind > 3 || (y > uNk.y - 0.02 && ax < 0.13))) discard;                                       // his own head is not in his way
  c = vC.rgb * vC.rgb; m = vK.rgb; occ = vC.a; vec4 f0 = texture(uFoam, vec2(q.x + q.z * 0.7, y) * 3.1), f1 = texture(uFoam, vec2(q.z - q.x * 0.6, y) * 11.0);
  if (kind == 0) { c *= (0.95 + 0.10 * f1.b) * vec3(1.10, 1.0, 0.94); m.x = mix(m.x, 0.36, uWet * (0.5 + 0.5 * f0.b)); }
  else if (kind == 1) {                                                                                            // neoprene: matte, creased where it bends, glued seams
    vec3 a = vec3(ax, q.yz); float el = length(a - uEl), kn = length(a - uKn), bendy = exp(-pow(el / 0.075, 2.0)) + exp(-pow(kn / 0.095, 2.0)) + 0.6 * exp(-pow((y - uKn.y - 0.44) / 0.06, 2.0));
    float cr = sin((y + 0.35 * q.z + 0.03 * f0.b) * 230.0) * bendy * smoothstep(0.35, 0.65, f0.b); n = normalize(n + vec3(0.0, cr * 0.16, 0.0) + (f1.bab - 0.5) * 0.08);
    c *= 0.8 + 0.5 * f0.b; float side = smoothstep(0.004, 0.0, abs(q.z + 0.004) - 0.022) * step(y, uKn.y + 0.40) * step(0.17, ax); c = mix(c, vec3(0.040, 0.045, 0.050), side);
    float seam = max(ln(y - uKn.y - 0.13, 0.0012), ln(y - uKn.y + 0.13, 0.0012)); c = mix(c, vec3(0.045), seam * step(y, uKn.y + 0.3)); if (y > uEl.y && el > 0.120 && el < 0.136 && ax > 0.19) c = uSuit * uSuit * 0.8;
    m.x = mix(m.x + 0.08 * f1.a, 0.60, uWet * 0.8);
  } else if (kind == 2) {                                                                                          // tow vest: soft foam under woven cloth
    c = uSuit * uSuit * 0.85 * (0.86 + 0.28 * f0.b); n = normalize(n + (f1.bab - 0.5) * 0.14); if (ax < 0.0055 && q.z > 0.0) { c = vec3(0.03); m = vec3(0.35, 0.6, 0.0); }
    if (q.z > 0.06 && q.x > 0.045 && q.x < 0.105 && abs(y - uNk.y + 0.125) < 0.010) c = vec3(0.72); m.x = mix(m.x, 0.50, uWet);
  } else if (kind == 4) { float st = texture(uFoam, vec2(atan(q.x, q.z + 0.03) * 5.0, y * 2.0)).b; c *= (1.05 + 0.6 * st) * mix(1.0, 0.90, uWet); n = normalize(n + vec3(st - 0.5, 0.0, f1.a - 0.5) * 0.40); vec3 v = normalize(uCam - P); n = normalize(n + v * max(0.0, 0.45 - dot(n, v)) * 1.3 + vec3(0.0, 0.45, 0.0)); n.y = max(n.y, 0.25); n = normalize(n); m.x = mix(0.78, 0.60, uWet); occ = mix(occ, 1.0, 0.65);      // strands have no back: turn them to the eye
    c = (c + vec3(0.030, 0.021, 0.012)) * vec3(1.20, 0.98, 0.98); }      // blue sky on fair hair goes green: keep it warm in the shade
  else if (kind == 5) { float tw = sin((q.x + y) * 1900.0), vis = 1.0 - smoothstep(0.0006, 0.002, length(fwidth(q))); c *= (0.86 + 0.26 * f0.b) * (1.0 + 0.08 * tw * vis); }      // washed cotton twill
}
`;
  const API = { add: load, get: id => who[id] || who[Object.keys(who)[0]], others, bones, mirror, BONES, glsl };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).people = API;
})(typeof window !== 'undefined' ? window : globalThis);
