// The sponsors. All made up for this game, names and logos alike. a: main color, b: second color (hex). n: which one it is in the shaders, 0 is none.
// draw() puts a logo on any canvas; texture() is the one picture the shaders read.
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
  const find = id => LIST.find(o => o.id === id);
  // stand-in until the logos are drawn: the name in its colors
  function draw(ctx, id, x, y, w, h) { const o = find(id); if (!o) return; ctx.save(); ctx.fillStyle = o.b; ctx.fillRect(x, y, w, h); ctx.fillStyle = o.a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `800 ${Math.round(h * 0.34)}px Archivo,Arial,sans-serif`; ctx.fillText(o.name.toUpperCase(), x + w / 2, y + h / 2, w * 0.86); ctx.restore(); }
  const API = { LIST, find, draw, texture: () => null };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).brands = API;
})(typeof window !== 'undefined' ? window : globalThis);
