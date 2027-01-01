// Swell trips: a flight to one of the three spots on the day a special swell lands. Bigger, cleaner waves, five of them, and the best two count. No drawing.
// He pays for the flight, and a good total pays it back and more. Every total is kept, so there is always one of his own to beat.
(function (root) {
  const { floor, round } = Math, WAVES = 5, KEEP = 5;
  // sea: what changes in that spot's line in SPOTS (physics.js). chop: how rough the skin of the water is (LOOKS in mod/spots.js). after: the mission that opens it
  const LIST = [
    { id: 'glass', spot: 'napali', name: 'Glass morning', tell: 'No wind since midnight, and a long swell from the south. The cleanest water of the year.', cost: 400, after: 'duel', light: 'gold', sea: { H1: 3.3, vary: 0.12, lump: 0.008, rest: 0.4, low: 0.92, high: 1.45 }, chop: 0.45 },
    { id: 'hollow', spot: 'peahi', name: 'Hollow days', tell: 'The wind has gone round behind it. Teva says to bring a helmet.', cost: 700, after: 'lineup', light: 'day', sea: { H1: 6.3, vary: 0.08, hol: 0.88, lump: 0.012, rest: 0.5, low: 0.95, high: 1.4 }, chop: 0.6 },
    { id: 'giant', spot: 'nazare', name: 'The big one', tell: 'Rui called at four in the morning. He only said \u201ccome\u201d.', cost: 1000, after: 'heat', light: 'gold', sea: { H1: 10.2, vary: 0.2, lump: 0.025, rest: 0.7, low: 0.92, high: 1.5 }, chop: 0.75 },
  ];
  // what a total out of 20 pays, as a share of the flight
  const PAYS = [[13, 2.5], [10, 1.75], [7, 1], [4, 0.5]], BEST = 0.25;
  const of = id => LIST.find(t => t.id === id), pay = (t, total) => { const p = PAYS.find(p => total >= p[0]); return p ? round(t.cost * p[1]) : 0; };
  const two = w => { const a = w.slice().sort((x, y) => y - x); return round(10 * ((a[0] || 0) + (a[1] || 0))) / 10; };
  const blank = () => ({}), good = v => Number.isFinite(v) && v >= 0 && v <= 20;
  function tidy(o) { const b = {}; if (o && typeof o === 'object') for (const t of LIST) { const a = o[t.id]; if (Array.isArray(a)) b[t.id] = a.filter(good).sort((x, y) => y - x).slice(0, KEEP); } return b; }
  // Puts a total in the table. Returns its place there, 0 if it did not make it
  function enter(book, id, total) { const a = book[id] = book[id] || [], at = a.filter(v => v >= total).length; a.splice(at, 0, total); a.length = Math.min(a.length, KEEP); return at < KEEP ? at + 1 : 0; }
  const API = { LIST, WAVES, PAYS, BEST, of, pay, two, blank, tidy, enter };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).trips = API;
})(typeof window !== 'undefined' ? window : globalThis);
