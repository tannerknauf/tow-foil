// How each surf spot looks: water, light, air and ground. The waves are in physics.js (SPOTS), the shape of the coast in land.js.
// Colours are in linear light. sun: where it stands (x + = left facing the beach, z + = over the land).
(function (root) {
  const PH = typeof module !== 'undefined' ? require('../physics.js') : root.Phys;
  const LOOKS = {
    napali: {
      name: 'N\u0101 Pali', where: 'Kaua\u02bbi, Hawaii', note: 'Right-hander under tall green cliffs',
      sun: [0.80, 0.52, -0.16], sunC: [3.05, 2.72, 2.20], deep: [0.0030, 0.0400, 0.0780], turq: [0.010, 0.235, 0.265], glow: [0.090, 0.520, 0.470],
      haze: 1.0, air: 15000, cover: 0.47, base: 850, top: 2300, puff: 5000, veil: 0.12, chop: 0.95,
      low: [0.022, 0.070, 0.040], high: [0.055, 0.115, 0.060], rock: [0.150, 0.105, 0.080], rock2: [0.050, 0.046, 0.046], sand: [0.46, 0.37, 0.25], steep: [0.62, 0.86], strata: 0.35, blue: 0.70, landAir: 14000 },
    nazare: {
      name: 'Nazar\u00e9', where: 'Portugal', note: 'Giant shifting peaks, left or right',
      sun: [0.62, 0.42, -0.30], sunC: [2.75, 2.35, 1.80], deep: [0.0048, 0.0310, 0.0370], turq: [0.022, 0.150, 0.125], glow: [0.140, 0.400, 0.290],
      haze: 2.0, air: 10000, cover: 0.58, base: 1100, top: 1900, puff: 5200, veil: 0.80, chop: 1.35,
      low: [0.055, 0.065, 0.028], high: [0.085, 0.088, 0.040], rock: [0.330, 0.215, 0.120], rock2: [0.170, 0.115, 0.072], sand: [0.60, 0.47, 0.30], steep: [0.52, 0.74], strata: 1.0, blue: 0.10, landAir: 7500 },
    peahi: {
      name: 'Pe\u02bbahi (Jaws)', where: 'Maui, Hawaii', note: 'Big, hollow right-hand barrel',
      sun: [0.76, 0.56, 0.04], sunC: [3.15, 2.82, 2.30], deep: [0.0020, 0.0240, 0.0700], turq: [0.006, 0.145, 0.225], glow: [0.060, 0.430, 0.480],
      haze: 1.1, air: 13000, cover: 0.44, base: 900, top: 2000, puff: 4600, veil: 0.08, chop: 1.25,
      low: [0.050, 0.110, 0.022], high: [0.115, 0.165, 0.042], rock: [0.150, 0.070, 0.042], rock2: [0.050, 0.036, 0.030], sand: [0.10, 0.08, 0.07], steep: [0.55, 0.78], strata: 0.6, blue: 1.0, landAir: 10500 },
  };
  // The last hour of the day: a low sun over the sea, long shadows, warm light and a dimmer blue above.
  const GOLD = {
    napali: { sun: [0.90, 0.175, -0.34], sunC: [3.30, 1.78, 0.82], sky2: 0.50, haze: 1.5, cover: 0.45, veil: 0.30 },
    nazare: { sun: [0.72, 0.160, -0.58], sunC: [3.20, 1.66, 0.74], sky2: 0.48, haze: 2.4, cover: 0.52, veil: 0.50 },
    peahi: { sun: [0.94, 0.170, -0.22], sunC: [3.35, 1.80, 0.80], sky2: 0.50, haze: 1.5, cover: 0.44, veil: 0.26 },
  };
  for (const n in LOOKS) { LOOKS[n].sky2 = 1; GOLD[n] = Object.assign({}, LOOKS[n], GOLD[n]); for (const L of [LOOKS[n], GOLD[n]]) { const s = L.sun, l = Math.hypot(...s); L.sun = s.map(v => v / l); } }
  // How the picture is developed: exposure times white balance (red, green, blue), then color strength.
  const TONE = { napali: [[1.0, 1.0, 1.0, 1.05], [1.0, 1.0, 1.0, 1.05]], nazare: [[0.98, 1.0, 1.02, 0.86], [1.0, 1.0, 1.0, 1.0]], peahi: [[1.0, 1.0, 1.0, 1.0], [1.0, 1.0, 1.0, 1.05]] };
  for (const n in LOOKS) { LOOKS[n].tone = TONE[n][0]; GOLD[n].tone = TONE[n][1]; }
  let light = 'day';
  const API = { LOOKS, IDS: Object.keys(LOOKS), get light() { return light; }, set light(v) { light = v === 'gold' ? 'gold' : 'day'; }, get now() { return (light === 'gold' ? GOLD : LOOKS)[PH.W.id]; }, vec: a => `vec3(${a.map(v => v.toFixed(4)).join(', ')})` };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).spots = API;
})(typeof window !== 'undefined' ? window : globalThis);
