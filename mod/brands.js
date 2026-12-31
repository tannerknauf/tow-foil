// The sponsors. All made up for this game, names and logos alike: every mark and every letter is drawn here, line by line.
// LIST: a: main color, b: second color (hex). n: which one it is in the shaders, 0 is none.
// draw(ctx, id, x, y, w, h, how) puts a logo in a box on any canvas. how: 'card' (default: mark over name on the brand's own color), 'mark', 'word', 'line' (mark and name side by side); the last three have no background, and take a color after it.
// texture(gl) fills the one picture the shaders read: names in red (a row each), leaves in green and alpha, marks in blue (4 by 2, the top half).
(function (root) {
  const LIST = [
    { n: 1, id: 'saltvane', name: 'Saltvane', line: 'Big wave suits', a: '#e2452b', b: '#f6f1e7' },
    { n: 2, id: 'brack', name: 'Brack', line: 'Board shorts', a: '#f2b632', b: '#14181c' },
    { n: 3, id: 'murre', name: 'Murre', line: 'Eyewear', a: '#f4f4f0', b: '#1b2a33' },
    { n: 4, id: 'tarnwick', name: 'Tarnwick', line: 'Dive watches', a: '#c9a45c', b: '#10231f' },
    { n: 5, id: 'hexwell', name: 'Hexwell', line: 'Jet ski tuning', a: '#c7e23a', b: '#15181a' },
    { n: 6, id: 'dunlin', name: 'Dunlin', line: 'Wax and repair', a: '#ef7f9a', b: '#3a1f2b' },
    { n: 7, id: 'foldwater', name: 'Foldwater', line: 'Foils and masts', a: '#35b7c4', b: '#0b2530' },
    { n: 8, id: 'millrow', name: 'Millrow', line: 'Trail bars', a: '#5fae57', b: '#f5ecd2' },
  ];
  const find = id => LIST.find(o => o.id === id || o.n === id);
  // The letters, as the line a pen would follow: [width, path], 100 high. Each brand sets its own pen, slant and spacing
  const ABC = {
    S: [60, 'M58 22Q58 0 30 0Q2 0 2 25Q2 45 30 50Q58 55 58 76Q58 100 30 100Q2 100 2 78'], A: [72, 'M0 100L36 0L72 100M13 68L59 68'], L: [48, 'M0 0L0 100L48 100'], T: [60, 'M0 0L60 0M30 0L30 100'], V: [72, 'M0 0L36 100L72 0'], N: [62, 'M0 100L0 0L62 100L62 0'], E: [48, 'M48 0L0 0L0 100L48 100M0 50L40 50'],
    B: [56, 'M0 50L34 50Q54 50 54 25Q54 0 34 0L0 0L0 100L34 100Q58 100 58 75Q58 50 34 50'], R: [56, 'M0 100L0 0L32 0Q54 0 54 28Q54 56 32 56L0 56M28 56L56 100'], C: [58, 'M58 26Q56 0 31 0Q0 0 0 50Q0 100 31 100Q56 100 58 74'], K: [56, 'M0 0L0 100M54 0L0 60M19 40L56 100'], M: [78, 'M0 100L0 0L39 64L78 0L78 100'], U: [60, 'M0 0L0 64Q0 100 30 100Q60 100 60 64L60 0'],
    W: [98, 'M0 0L25 100L49 12L73 100L98 0'], I: [0, 'M0 0L0 100'], H: [60, 'M0 0L0 100M60 0L60 100M0 50L60 50'], X: [64, 'M0 0L64 100M64 0L0 100'], D: [60, 'M0 0L24 0Q60 0 60 50Q60 100 24 100L0 100Z'], F: [46, 'M46 0L0 0L0 100M0 50L38 50'], O: [68, 'M34 0Q68 0 68 50Q68 100 34 100Q0 100 0 50Q0 0 34 0Z'],
    d: [46, 'M46 0L46 100M46 66A23 34 0 1 0 0 66A23 34 0 1 0 46 66'], u: [44, 'M0 32L0 76Q0 100 21 100Q44 100 44 74M44 32L44 100'], n: [44, 'M0 100L0 32M0 58Q0 32 23 32Q44 32 44 56L44 100'], l: [0, 'M0 0L0 100'], i: [0, 'M0 34L0 100M0 5L0 7'], m: [78, 'M0 100L0 32M0 56Q0 32 20 32Q39 32 39 56L39 100M39 56Q39 32 58 32Q78 32 78 56L78 100'],
    r: [30, 'M0 100L0 32M0 62Q0 32 30 33'], o: [48, 'M0 66A24 34 0 1 0 48 66A24 34 0 1 0 0 66'], w: [74, 'M0 32L19 100L37 42L55 100L74 32'],
  };
  // pen: thickness, sl: slant, sx: how wide, gap: between letters, cut: a slice taken out across the word [height, thickness]
  const HAND = {
    saltvane: { pen: 18, sl: 0.20, sx: 1.16, gap: 27 }, brack: { pen: 30, sl: 0, sx: 1.42, gap: 42, cut: [50, 7] }, murre: { pen: 12, sl: 0, sx: 1.05, gap: 62 }, tarnwick: { pen: 13, sl: 0, sx: 0.86, gap: 38 },
    hexwell: { pen: 23, sl: 0.28, sx: 1.22, gap: 36, cut: [27, 6] }, dunlin: { pen: 20, sl: 0, sx: 1.12, gap: 44, low: true, round: true }, foldwater: { pen: 16, sl: 0, sx: 1.0, gap: 30 }, millrow: { pen: 25, sl: 0, sx: 1.12, gap: 45, low: true },
  };
  const wide = o => { const q = HAND[o.id], t = q.low ? o.name.toLowerCase() : o.name.toUpperCase(); let x = 0; for (const c of t) x += ABC[c][0] * q.sx + q.gap; return x - q.gap + q.pen; };
  // the name, centered in a box
  function word(ctx, o, x, y, w, h, color) {
    const q = HAND[o.id], t = q.low ? o.name.toLowerCase() : o.name.toUpperCase(), L = wide(o), T = 100 + q.pen, lean = q.sl * T, k = Math.min(w / (L + lean), h / T), P = root.Path2D; ctx.save();
    ctx.translate(x + w / 2, y + h / 2); ctx.scale(k, k); ctx.transform(1, 0, -q.sl, 1, 0, 0); ctx.translate(-L / 2 + q.pen / 2, -50); ctx.strokeStyle = color; ctx.lineWidth = q.pen; ctx.lineJoin = q.round ? 'round' : 'miter'; ctx.miterLimit = 3; ctx.lineCap = q.round ? 'round' : 'butt';
    if (q.cut) { const r = new P(), [a, b] = q.cut; r.rect(-200, -200, L + 400, 200 + a - b / 2); r.rect(-200, a + b / 2, L + 400, 400); ctx.clip(r); }
    let at = 0; for (const c of t) { const [cw, d] = ABC[c], p = new P(); p.addPath(new P(d), { a: q.sx, b: 0, c: 0, d: 1, e: at, f: 0 }); ctx.stroke(p); at += cw * q.sx + q.gap; } ctx.restore();
  }
  // The marks, in a box of 100 by 100. Drawn with fills only, so they hold up small
  const poly = (...v) => 'M' + v.map(p => p.join(' ')).join('L') + 'Z';
  const turned = (d, n) => Array.from({ length: n }, (_, i) => [d, i * 360 / n]);
  const MARKS = {
    saltvane: [poly([14, 4], [26, 4], [26, 96], [14, 96]), 'M32 6L92 6Q70 14 62 30L32 30Z', 'M32 37L80 37Q62 44 55 59L32 59Z', 'M32 66L68 66Q55 72 50 84L32 84Z'],                              // three pennants on a mast, all blown the same way
    brack: [poly([8, 8], [46, 8], [46, 26], [28, 26], [28, 74], [46, 74], [46, 92], [8, 92]), poly([92, 8], [54, 8], [54, 26], [72, 26], [72, 41], [54, 41], [54, 59], [72, 59], [72, 74], [54, 74], [54, 92], [92, 92], [92, 57], [84, 50], [92, 43])],      // two brackets that make a B
    murre: ['M8 74Q14 30 60 14Q78 8 95 9Q84 18 78 30Q64 60 8 74Z', 'M20 82Q66 70 86 32Q88 66 58 80Q42 87 20 82Z'],                                                                                      // a sea bird going under: dark back, light belly
    tarnwick: ['M50 2A48 48 0 1 0 50.1 2ZM50 15A35 35 0 1 1 49.9 15Z', poly([43, 20], [57, 20], [50, 52]), poly([53, 47], [79, 62], [74, 70], [47, 54])],                                                    // the dial and the hands
    hexwell: [poly([50, 2], [92, 26], [92, 40], [64, 40], [64, 14.5], [50, 6.5]), poly([50, 2], [8, 26], [8, 74], [36, 90], [36, 60], [64, 45], [92, 45], [92, 74], [64, 90], [64, 58], [42, 70], [42, 93.5], [50, 98], [92, 74], [92, 45], [36, 45], [36, 10])],
    dunlin: [['M50 66Q43 40 45 6Q50 0 55 6Q57 40 50 66Z', 0], ['M50 66Q43 40 45 6Q50 0 55 6Q57 40 50 66Z', 52], ['M50 66Q43 40 45 6Q50 0 55 6Q57 40 50 66Z', -52], 'M46 70Q50 66 54 70L53 94Q50 99 47 94Z'],                    // the track it leaves in wet sand
    foldwater: [poly([4, 18], [34, 34], [34, 84], [4, 68]), poly([38, 34], [64, 18], [64, 68], [38, 84]), poly([68, 18], [96, 34], [96, 84], [68, 68])],                                                   // a sheet folded three times
    millrow: turned('M53 47L53 8Q82 6 90 32Q74 47 53 47Z', 4),                                                                                                                                       // four sails turning
  };
  MARKS.hexwell = [poly([46, 4], [46, 38], [30, 47], [30, 13.5]), poly([25, 16.5], [25, 83.5], [8, 74], [8, 26]), poly([75, 16.5], [75, 83.5], [92, 74], [92, 26]), poly([54, 96], [54, 62], [70, 53], [70, 86.5]), poly([30, 53], [70, 30.5], [70, 47], [30, 69.5])];      // a hexagon cut into an H on the move
  function mark(ctx, o, x, y, w, h, color) {
    const k = Math.min(w, h) / 100, P = root.Path2D; ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(k, k); ctx.fillStyle = color;
    for (const m of MARKS[o.id]) { const [d, a] = Array.isArray(m) ? m : [m, 0]; ctx.save(); if (o.id === 'dunlin') { ctx.translate(0, 16); ctx.rotate(a * Math.PI / 180); ctx.translate(-50, -66); } else { ctx.rotate(a * Math.PI / 180); ctx.translate(-50, -50); } ctx.fill(new P(d)); ctx.restore(); } ctx.restore();
  }
  function draw(ctx, id, x, y, w, h, how, color) {
    const o = find(id); if (!o) return; const c = color || o.a;
    if (how === 'mark') return mark(ctx, o, x, y, w, h, c); if (how === 'word') return word(ctx, o, x, y, w, h, c);
    if (how === 'line') { const m = Math.min(h, w * 0.24); mark(ctx, o, x, y + (h - m) / 2, m, m, c); return word(ctx, o, x + m * 1.25, y + h * 0.18, w - m * 1.25, h * 0.64, c); }
    ctx.fillStyle = o.b; ctx.fillRect(x, y, w, h); const s = Math.min(h * 0.46, w * 0.4); mark(ctx, o, x + (w - s) / 2, y + h * 0.13, s, s, o.a); word(ctx, o, x + w * 0.12, y + h * 0.70, w * 0.76, h * 0.16, o.a);
  }

  /* ---------- the picture for the shaders ---------- */
  const N = 1024;
  // Two layers of big leaves that repeat without a seam: fronds with slim fingers, and split blades
  function leaves(ctx, back) {
    let s = back ? 71 : 29; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, put = [];
    const frond = (L) => { const p = new root.Path2D(); for (let i = 0; i < 11; i++) for (const e of [1, -1]) { const u = 0.10 + 0.86 * i / 11, y = -u * L, l = L * 0.46 * Math.sin(Math.PI * Math.pow(0.10 + 0.88 * u, 0.8)) + L * 0.05, tx = e * l * 0.86, ty = y - l * 0.62, w = L * 0.026; p.moveTo(0, y + w); p.quadraticCurveTo(e * l * 0.52, y - l * 0.06 + w, tx, ty); p.quadraticCurveTo(e * l * 0.40, y - l * 0.24 - w, 0, y - w); p.closePath(); } p.rect(-L * 0.008, -L * 0.99, L * 0.016, L * 1.06); return p; };
    const blade = L => { const p = new root.Path2D(); for (const e of [1, -1]) { p.moveTo(e * L * 0.012, 0); p.bezierCurveTo(e * L * 0.34, -L * 0.10, e * L * 0.30, -L * 0.66, e * L * 0.012, -L); p.closePath(); } return p; };
    const slits = (g, L) => { g.globalCompositeOperation = 'destination-out'; g.lineWidth = L * 0.016; g.lineCap = 'butt'; g.strokeStyle = '#fff'; for (let i = 1; i < 8; i++) for (const e of [1, -1]) { const y = -L * (0.06 + 0.105 * i); g.beginPath(); g.moveTo(e * L * (0.09 + 0.012 * i), y - L * 0.045); g.quadraticCurveTo(e * L * 0.2, y - L * 0.09, e * L * 0.36, y - L * 0.21); g.stroke(); } g.globalCompositeOperation = 'source-over'; };
    for (let i = 0, tries = 0; i < (back ? 11 : 9) && tries < 900; tries++) { const x = rnd() * N, y = rnd() * N, gap = (back ? 260 : 285); if (put.some(q => Math.hypot(Math.min(Math.abs(q[0] - x), N - Math.abs(q[0] - x)), Math.min(Math.abs(q[1] - y), N - Math.abs(q[1] - y))) < gap)) continue; put.push([x, y, rnd() * 6.283, (back ? 330 : 300) + 90 * rnd(), i % 2]); i++; }
    const one = root.document.createElement('canvas'); one.width = one.height = N; const g = one.getContext('2d');
    for (const [x, y, a, L, kind] of put) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, N, N); g.fillStyle = '#fff'; g.translate(N / 2, N / 2); g.rotate(a); g.translate(0, L * 0.5); if (kind) { g.fill(blade(L)); slits(g, L); } else g.fill(frond(L));
      for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { const X = x - N / 2 + dx, Y = y - N / 2 + dy; if (X > -N && X < N && Y > -N && Y < N) ctx.drawImage(one, X, Y); }
    }
  }
  function picture() {
    const layer = f => { const c = root.document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); f(g); return g.getImageData(0, 0, N, N).data; };
    const names = layer(g => { for (const o of LIST) word(g, o, 14, (o.n - 1) * 128 + 12, N - 28, 104, '#fff'); }), marks = layer(g => { for (const o of LIST) mark(g, o, (o.n - 1) % 4 * 256 + 16, (o.n > 4 ? 256 : 0) + 16, 224, 224, '#fff'); });
    const l1 = layer(g => leaves(g, false)), l2 = layer(g => leaves(g, true)), out = new Uint8Array(N * N * 4); for (let i = 0; i < out.length; i += 4) { out[i] = names[i + 3]; out[i + 1] = l1[i + 3]; out[i + 2] = marks[i + 3]; out[i + 3] = l2[i + 3]; } return out;
  }
  function texture(gl) {                                             // onto whatever texture unit is picked at the time
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, picture()); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t;
  }
  // p: -0.5 to 0.5 across the box, y up. The name's box is 8 wide to 1 high, the mark's is square
  const glsl = `
uniform sampler2D uGear; uniform vec3 uBa; uniform int uBrand;
float brandWord(vec2 p) { if (uBrand < 1 || abs(p.x) > 0.5 || abs(p.y) > 0.46) return 0.0; const vec2 k = vec2(1.0, -0.125); return textureGrad(uGear, vec2(p.x + 0.5, (float(uBrand) - 0.5 - p.y) * 0.125), dFdx(p) * k, dFdy(p) * k).r; }
float brandMark(vec2 p) { if (uBrand < 1 || max(abs(p.x), abs(p.y)) > 0.48) return 0.0; const vec2 k = vec2(0.25, -0.25); int b = uBrand - 1; return textureGrad(uGear, (vec2(float(b % 4), float(b / 4)) + vec2(p.x, -p.y) + 0.5) * 0.25, dFdx(p) * k, dFdy(p) * k).b; }
`;
  const API = { LIST, find, draw, texture, glsl };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).brands = API;
})(typeof window !== 'undefined' ? window : globalThis);
