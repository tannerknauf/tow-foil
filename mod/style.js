// Things that are just nice to wear: vests, rash guards, board shorts, helmets, board graphics and jet ski wraps. No numbers that change the riding, only looks.
// Each list: id (saved), name and note (on screen), price in shells (0: everyone has it), n (the number the shaders in mod/people.js and mod/look.js go by; 0 is the look the game always had).
(function (root) {
  const item = (n, id, name, price, note) => ({ id, name, price, note, n });
  const VESTS = [
    item(0, 'slim', 'Inflatable', 0, 'Slim, black, and big when you pull the handle.'),
    item(1, 'pro', 'Inflatable Pro', 450, 'Stitched panels, a chest strap and red pull handles.'),
    item(2, 'foam', 'Impact, red', 350, 'The classic red foam vest with two black belts.'),
    item(3, 'rescue', 'Rescue yellow', 400, 'Easy to spot in whitewater. Reflective bands.'),
    item(4, 'camo', 'Kelp camo', 600, 'Drawn from a kelp bed seen from above.'),
    item(5, 'stripe', 'Deck stripe', 550, 'Three chest stripes in your color.'),
    item(6, 'champ', 'Champion', 2500, 'White, with gold seams.'),
  ];
  const TOPS = [
    item(0, 'block', 'Block', 0, 'Navy, with the front in your color.'),
    item(1, 'band', 'Chest band', 200, 'Two wide bands across the chest and arms.'),
    item(2, 'raglan', 'Raglan', 200, 'White body, sleeves in your color.'),
    item(3, 'fade', 'Low sun', 300, 'Your color, sinking into navy.'),
    item(4, 'topo', 'Sea floor', 350, 'Depth lines of a reef, from the chart.'),
    item(5, 'shard', 'Shard', 350, 'Big cut shapes across the chest.'),
    item(6, 'kelp', 'Kelp', 400, 'Long fronds on dark water.'),
  ];
  const SHORTS = [
    item(0, 'stripe', 'Hem stripe', 0, 'Navy, with one stripe in your color.'),
    item(1, 'check', 'Checks', 200, 'Two sizes of check, washed out.'),
    item(2, 'leaf', 'Tropical', 350, 'Big leaves in your color.'),
    item(3, 'sunset', 'Sunset', 300, 'Navy at the waist, warm at the hem.'),
    item(4, 'retro', 'Side panel', 250, 'Curved panels down each side, white piping.'),
    item(5, 'topo', 'Sea floor', 350, 'Depth lines of a reef, from the chart.'),
    item(6, 'geo', 'Tile', 300, 'Small triangles, in rows.'),
  ];
  const HELMETS = [
    item(0, 'none', 'No helmet', 0, ''),
    item(1, 'plain', 'Helmet', 400, 'Matte black, with vents and a chin strap.'),
    item(2, 'two', 'Two-tone helmet', 550, 'White over your color.'),
    item(3, 'race', 'Race helmet', 750, 'Your color, with a double stripe.'),
  ];
  const ARTS = [
    item(0, 'plain', 'Plain', 0, 'One color and a nose band.'),
    item(1, 'pin', 'Pinline', 200, 'A thin line that follows the edge.'),
    item(2, 'fade', 'Nose fade', 250, 'The two colors, sprayed into each other.'),
    item(3, 'sun', 'Low sun', 350, 'A sun going down behind bars of water.'),
    item(4, 'topo', 'Sea floor', 350, 'Depth lines of a reef, from the chart.'),
    item(5, 'shard', 'Shard', 400, 'Cut shapes from nose to tail.'),
    item(6, 'check', 'Checker', 300, 'A checkered nose and tail.'),
    item(7, 'leaf', 'Tropical', 450, 'Big leaves under the gloss.'),
    item(8, 'stringer', 'Three stringers', 250, 'Straight lines, tail to nose.'),
  ];
  const WRAPS = [
    item(0, 'none', 'No wrap', 0, 'Just the paint.'),
    item(1, 'slash', 'Slash', 500, 'Slanted bars down the sides.'),
    item(2, 'fade', 'Bow fade', 500, 'The trim color, sprayed back from the bow.'),
    item(3, 'topo', 'Sea floor', 700, 'Depth lines of a reef, from the chart.'),
    item(4, 'camo', 'Kelp camo', 800, 'Goes with the vest.'),
    item(5, 'race', 'Race day', 900, 'A wide stripe over the hood, checks at the back.'),
  ];
  const n = (list, id) => (list.find(o => o.id === id) || list[0]).n;
  // the numbers for the shaders, from what is saved in the kit. Anything missing or unknown looks like it always did
  function look(kit) {
    const k = kit || {}, B = root.Foil && root.Foil.brands, b = B && k.sponsor ? B.LIST.find(o => o.id === k.sponsor) : null;
    return { vest: n(VESTS, k.vest), top: n(TOPS, k.top), shorts: n(SHORTS, k.shorts), helmet: n(HELMETS, k.helmet), art: n(ARTS, k.art), wrap: n(WRAPS, k.wrap), brand: b ? b.n : 0 };
  }
  // Patterns the shaders share. u: metres on the thing itself. Lines are kept a pixel soft, so they stay clean from any distance.
  const glsl = `
float soft(float d) { float w = fwidth(d) + 1e-6; return smoothstep(-w, w, d); }
vec2 swell(vec2 u) { return vec2(sin(u.x + 1.4 * sin(u.y * 0.7 + 1.0)) + sin(u.y * 1.3 - 1.1 * sin(u.x * 0.9 + 2.0)) + 0.6 * sin((u.x + u.y) * 1.9 + 0.8 * sin(u.x * 1.7)), sin(u.x * 1.7 - u.y * 0.8 + 1.6 * sin(u.y * 1.1 + 4.0)) + 0.7 * sin(u.y * 2.3 + 1.2 * sin(u.x * 1.4))); }
// depth lines, thick: metres
float depths(vec2 u, float size, float thick) { float h = swell(u / size).x * 2.2, w = fwidth(h) + 1e-5, m = length(vec2(dFdx(h), dFdy(h))) / (length(vec2(dFdx(u.x) + dFdy(u.x), dFdx(u.y) + dFdy(u.y))) * 0.8 + 1e-6) * thick, d = abs(fract(h) - 0.5); m = min(m, 0.22); return (1.0 - smoothstep(m, m + w, d)) * (1.0 - smoothstep(0.35, 0.9, w)) + 0.25 * smoothstep(0.35, 0.9, w); }
// a kelp bed from above: x how much of the mid tone, y of the dark one
vec2 bed(vec2 u, float size) { vec2 s = swell(u * vec2(1.0, 0.55) / size), r = swell(u.yx * vec2(1.1, 2.1) / size + 3.0); return vec2(soft(s.x + 0.35 * r.y), soft(s.y + 0.45 * r.x - 0.75)); }
// triangles in rows, three tones: 0 to 2. Looked at four times per pixel, because the edges are everywhere
float tile1(vec2 p) { p = vec2(p.x - p.y * 0.577, p.y * 1.155); vec2 i = floor(p), f = p - i; float t = step(1.0, f.x + f.y); return mod(i.x * 2.0 + i.y + t * (1.0 + mod(i.y, 2.0)), 3.0); }
vec3 tiles(vec2 p, vec3 a, vec3 b, vec3 c) { vec2 x = dFdx(p) * 0.25, y = dFdy(p) * 0.25; vec3 o = vec3(0.0); for (int i = 0; i < 4; i++) { float t = tile1(p + (i < 2 ? x : -x) + (i % 2 == 0 ? y : -y) * 0.9); o += t < 0.5 ? a : t < 1.5 ? b : c; } return o * 0.25; }
// a sun sinking: 1 above, 0 below, broken into bars that get thinner. f: 0 at the top of the change, 1 at the bottom
float bars(float f, float n) { float x = clamp(f, 0.0, 1.0) * n, w = fwidth(x) + 1e-5, on = 1.0 - clamp(f, 0.0, 1.0), d = on * 0.5 - abs(fract(x) - 0.5); return f <= 0.0 ? 1.0 : f >= 1.0 ? 0.0 : mix(smoothstep(-w, w, d), on, smoothstep(0.4, 1.0, w)); }
`;
  // A water helmet, built round the head of the resting body (r: a rider's rest) and moved by the bone of his head. Low at the ears and the back, high over the brow; mod/people.js tucks the hair in along the same line.
  function helmet(r) {
    const p = [], c = [], m = [], [, hy, hz] = r.hc, { sin, cos, min, max, sqrt, PI, hypot } = Math, A = 48, B = 12, cy = hy + 0.012, cz = 0.038, rx = 0.113, ry = 0.133, rz = 0.127, smooth = (a, b, v) => { const k = min(1, max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
    const tri = (a, b, d, g) => { p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) { c.push(1, 1, 1); m.push(...g); } }, quad = (a, b, d, e, g) => { tri(a, b, d, g); tri(a, d, e, g); };
    const rim = a => hy + (-0.050 + 0.092 * smooth(0.30, 0.80, cos(a))) - 0.004, SHELL = [0.3, 0, 1], LINE = [0.85, 0, 0], STRAP = [0.75, 0, 0], CLIP = [0.35, 1, 0];
    // a: round the head from the front, t: 0 on top to 1 at the rim, k: 1 outside, less for the lining
    const at = (a, t, k) => { const lo = rim(a), end = lo > cy ? Math.acos(min(1, (lo - cy) / ry)) : PI / 2 + (cy - lo) / ry, f = end * t, y = f < PI / 2 ? cy + ry * cos(f) * k : cy - ry * (f - PI / 2), w = (f < PI / 2 ? sin(f) : 1 - 0.55 * (f - PI / 2) ** 2) * k; return [sin(a) * rx * w, y, cz + cos(a) * rz * w]; };
    for (let i = 0; i < A; i++) {
      const a = -PI + 2 * PI * i / A, b = -PI + 2 * PI * (i + 1) / A;
      for (let j = 0; j < B; j++) if (j) quad(at(a, j / B, 1), at(a, (j + 1) / B, 1), at(b, (j + 1) / B, 1), at(b, j / B, 1), SHELL); else tri(at(a, 0, 1), at(a, 1 / B, 1), at(b, 1 / B, 1), SHELL);
      const low = (q, k) => { const v = at(q, 1, k); v[1] -= 0.0035; return v; }; quad(at(a, 1, 1), low(a, 0.985), low(b, 0.985), at(b, 1, 1), LINE); quad(low(a, 0.985), low(a, 0.91), low(b, 0.91), low(b, 0.985), LINE); quad(low(a, 0.91), at(a, 0.80, 0.90), at(b, 0.80, 0.90), low(b, 0.91), LINE);
    }
    // the chin strap: flat webbing from in front of each ear, under the chin
    const way = [[0.099, -0.040, 0.030], [0.084, -0.066, 0.042], [0.076, -0.088, 0.053], [0.069, -0.108, 0.063], [0.058, -0.128, 0.074], [0.040, -0.144, 0.084], [0.018, -0.149, 0.089], [0, -0.150, 0.090]], path = [...way, ...way.slice(0, -1).reverse().map(v => [-v[0], v[1], v[2]])].map(v => [v[0], hy + v[1], hz + v[2] - 0.004]);
    const ribbon = (pts, half, out, g) => { const R = pts.map((q, i) => { const o = [q[0], q[1] - hy + 0.05, 0], l = hypot(...o) || 1, n = o.map(v => v / l * out); return [[q[0], q[1], q[2] - half], [q[0] + n[0], q[1] + n[1], q[2] - half], [q[0] + n[0], q[1] + n[1], q[2] + half], [q[0], q[1], q[2] + half]]; }); for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < 4; j++) { const k = (j + 1) % 4; quad(R[i][j], R[i][k], R[i + 1][k], R[i + 1][j], g); } };
    ribbon(path, 0.0085, 0.0030, STRAP); for (const s of [1, -1]) ribbon([[s * 0.0735, hy - 0.092, hz + 0.051], [s * 0.066, hy - 0.112, hz + 0.061]], 0.0115, 0.0060, CLIP);
    return { p, c, m, kind: 6 };
  }
  const API = { glsl, helmet, VESTS, TOPS, SHORTS, HELMETS, ARTS, WRAPS, look };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).style = API;
})(typeof window !== 'undefined' ? window : globalThis);
