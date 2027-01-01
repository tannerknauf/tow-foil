// The locker's contents and what they do. Each part has real dimensions; derive() turns them into the numbers physics.js flies on.
(function (root) {
  const P = typeof module !== 'undefined' ? require('./physics.js') : root.Phys;
  const { sqrt, PI, pow, exp, max, min } = Math;

  // Every part is good at something and pays for it somewhere else.
  // edge: turning, holds: how fast it stays steady (1 = 25 mph), pump: drive of a pump, tire: breath it costs, up: speed needed to fly
  const PARTS = {
    board: [
      { id: 'pocket', name: 'Pocket 3\'8"', len: 1.12, width: 0.45, thick: 0.08, mass: -1, edge: 1.06, holds: 1.02, pump: 1.05, tire: 0.92, up: 1.08, good: 'Quickest to turn and light to pump.', bad: 'Slow to get up, and digs in if it touches.' },
      { id: 'tow', name: 'Tow 4\'5"', len: 1.35, width: 0.48, thick: 0.09, mass: 0, edge: 1, holds: 1, pump: 1, tire: 1, up: 1, good: 'No weak spot.', bad: 'Not the best at anything.' },
      { id: 'mid', name: 'Mid 5\'6"', len: 1.68, width: 0.53, thick: 0.11, mass: 3, edge: 0.92, holds: 0.96, pump: 0.94, tire: 1.12, up: 0.92, good: 'Gets up early and skips off touchdowns.', bad: 'Slow to turn, heavy to pump.' },
    ],
    wing: [
      { id: 'cruiser', name: 'Cruiser 1800', cm2: 1800, ar: 5.5, cd: 1.25, edge: 0.80, holds: 0.82, pump: 1.35, tire: 0.62, good: 'Lifts first, sits still, and pumps hard.', bad: 'Wobbles when it gets fast, and turns wide.' },
      { id: 'allround', name: 'All-round 1250', cm2: 1250, ar: 7, cd: 1, edge: 1, holds: 1, pump: 1, tire: 1, good: 'Decent at everything.', bad: 'Not the best at anything.' },
      { id: 'glider', name: 'Glider 1150', cm2: 1150, ar: 11, cd: 0.92, damp: 1.05, edge: 0.68, holds: 0.90, pump: 1.12, tire: 0.42, good: 'Glides furthest and pumps for ages.', bad: 'The widest turns, and the tip pops out.' },
      { id: 'racer', name: 'Racer 800', cm2: 800, ar: 8.5, cd: 0.80, damp: 0.95, edge: 1.20, holds: 1.26, pump: 0.62, tire: 1.7, good: 'Fastest, and the sharpest turns.', bad: 'Drops when slow. Pumping tires him out.' },
    ],
    mast: [
      { id: 'm65', name: '65 cm', m: 0.65, holds: 1.07, good: 'Stiff and slippery: steady at speed.', bad: 'Little height, so it breaches and touches down easily.' },
      { id: 'm80', name: '80 cm', m: 0.80, holds: 1, good: 'Suits most waves.', bad: 'Not the best at anything.' },
      { id: 'm95', name: '95 cm', m: 0.95, holds: 0.93, good: 'Room for steep walls and hard turns.', bad: 'Flexes, so it wobbles sooner. Slower side to side.' },
    ],
    tail: [
      { id: 'big', name: 'Big 260', k: 1.35, cm2: 260, edge: 0.90, holds: 1.08, pump: 0.92, tire: 1.15, good: 'Holds you level and steady at speed.', bad: 'Turns wider, heavy to pump.' },
      { id: 'mid', name: 'Medium 190', k: 1, cm2: 190, edge: 1, holds: 1, pump: 1, tire: 1, good: 'Balanced.', bad: 'Not the best at anything.' },
      { id: 'small', name: 'Small 130', k: 0.78, cm2: 130, edge: 1.10, holds: 0.93, pump: 1.05, tire: 0.88, good: 'Loose and quick, easy to pump.', bad: 'Every twitch counts, and it wobbles sooner.' },
    ],
  };
  // The jet skis. Each tows its own rescue sled. phys goes to physics.js; the rest is the look.
  PARTS.ski = [
    { id: 'tow', name: 'Tow 3-seat', good: 'Smoothest tow by far: he can hold on for ages.', bad: 'Average speed, turns and whitewater.', phys: {}, sled: { len: 2.0, half: 0.50 } },
    { id: 'sport', name: 'Sport 2-seat', good: 'Quick off the line and turns tight.', bad: 'Jerks the rope, rolls easily, tiny sled.', phys: { M: 335, THRUST: 8900, TURN: 1.28, TAIL: 1.3, PLOW: 0.7, JERK: 1.6, REST: 0.9, REACH: 2.9, FLIP: 2.4, SPIN: 3.0, POP: 0.4, SHIFT: 3.0, HOP: 1.46 }, sled: { len: 1.75, half: 0.45 } },
    { id: 'rescue', name: 'Rescue XL', good: 'Beats whitewater. Easiest pick-ups.', bad: 'Slowest, turns wide, throws a bumpy wake.', phys: { M: 520, THRUST: 8200, TURN: 0.78, TAIL: 1.56, PLOW: 2.1, DRAG: 1.32, JERK: 1.2, REST: 0.8, WAKE: 0.6, REACH: 4.8, FLIP: 1.2, SPIN: 1.5, POP: 0.1, SHIFT: 1.6, HOP: 1.27 }, sled: { len: 2.3, half: 0.57 } },
    { id: 'stand', name: 'Stand-up', good: 'Stupidly fast, and made for flips.', bad: 'Yanks the rope, small sled, poor in whitewater.', phys: { M: 290, THRUST: 11500, DRAG: 0.38, CARVE: 21, TURN: 1.34, TAIL: 1.15, PLOW: 0.55, JERK: 1.5, REST: 0.95, REACH: 2.7, FLIP: 3.5, SPIN: 4.3, POP: 0.7, SHIFT: 4.6, HOP: 1.72, TIE: 0.40, MID: 0.6 }, sled: { len: 1.6, half: 0.42 } },
  ];
  const COLOURS = [
    { id: 'sun', name: 'Sunflower', a: [1, 0.81, 0.2], b: [1, 0.35, 0.24] }, { id: 'coral', name: 'Coral', a: [1, 0.35, 0.24], b: [1, 0.96, 0.9] },
    { id: 'mint', name: 'Mint', a: [0.45, 0.88, 0.74], b: [0.09, 0.25, 0.3] }, { id: 'white', name: 'White', a: [0.96, 0.96, 0.93], b: [0.12, 0.5, 0.6] },
    { id: 'ink', name: 'Ink', a: [0.12, 0.2, 0.25], b: [1, 0.81, 0.2] }, { id: 'violet', name: 'Violet', a: [0.5, 0.42, 0.85], b: [1, 0.72, 0.8] },
  ];
  // The jet ski's paint. body: the glossy top and sides, hull: underneath, panel: the sides of the seat, accent: lettering and trim
  const ink = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), skin = (id, name, body, hull, panel, accent) => ({ id, name, body: ink(body), hull: ink(hull), panel: ink(panel), accent: ink(accent) });
  const SKINS = [
    skin('gold', 'Black and gold', '#121214', '#1a1b1d', '#33343a', '#d9a441'), skin('red', 'Black and red', '#121214', '#1a1b1d', '#2c2d31', '#e0262f'), skin('grey', 'Black and grey', '#121214', '#1a1b1d', '#8d9096', '#e4e6e8'),
    skin('white', 'White and blue', '#f2f4f3', '#23272b', '#4b545d', '#1467c8'), skin('blue', 'Blue', '#0f4fc0', '#15181c', '#223a66', '#ffffff'), skin('racing', 'Red', '#c4141d', '#17181a', '#5b1a1e', '#ffffff'),
    skin('lime', 'Lime', '#a6dd1f', '#17181a', '#3e4a24', '#101214'), skin('orange', 'Orange', '#ff6a1c', '#17181a', '#5c3420', '#101214'), skin('yellow', 'Lifeguard yellow', '#ffc72b', '#26282b', '#3a3c40', '#d8261f'),
    { ...skin('pearl', 'Pearl', '#e9e4dc', '#3a3f47', '#b9aebb', '#7c5f8c'), price: 1200 }, { ...skin('copper', 'Copper', '#a8552c', '#1b1512', '#5a2f1c', '#ffd2a6'), price: 3000 },
    skin('champ', 'Champion gold', '#c8962e', '#17181a', '#2a2417', '#fff3d0'), skin('world', 'World champion', '#f4efe2', '#8a6420', '#c8962e', '#8a6420'),      // prizes: see PRIZES in mod/campaign.js
  ];
  // The support boat's paint. a: hull and tubes, b: the bands. The first is how it always looked
  const HULLS = [['navy', 'Navy and coral', 0, '#17323c', '#ff5a3c'], ['sand', 'Sand and sky', 600, '#c9b48c', '#2b8fb8'], ['kelp', 'Kelp green', 1200, '#1f4a35', '#e8d28a'], ['red', 'Rescue red', 2500, '#a81d22', '#f5f1e6'], ['black', 'Black and brass', 5000, '#15161a', '#c9a14a'], ['pearl', 'Pearl and gold', 12000, '#e8e3d8', '#d3a02c']].map(([id, name, price, a, b]) => ({ id, name, price, a: ink(a), b: ink(b), note: id === 'navy' ? 'How she came from the yard.' : 'A full respray of the support boat.' }));
  const RIDERS = [{ id: 'grayson', name: 'Grayson' }, { id: 'tanner', name: 'Tanner' }, { id: 'caitlin', name: 'Caitlin' }];
  const FITS = [{ id: 'classic', name: 'Wetsuit' }, { id: 'shorty', name: 'Shorty' }, { id: 'rash', name: 'Rash guard' }, { id: 'rashvest', name: 'Rash guard and vest' }];      // the pieces of each are listed in blender/surf.py
  const DEFAULT = { rider: 'tanner', board: 'tow', wing: 'allround', mast: 'm80', tail: 'mid', ski: 'tow', skin: 'gold', colour: 'sun', suit: 'coral' };
  // Looks: what he wears and what is painted on things. The lists are in mod/style.js, the sponsors in mod/brands.js. They change nothing about the ride.
  const nd = typeof module !== 'undefined', LOOKS = { vest: ['VESTS', 'slim'], top: ['TOPS', 'block'], shorts: ['SHORTS', 'stripe'], helmet: ['HELMETS', 'none'], art: ['ARTS', 'plain'], wrap: ['WRAPS', 'none'] }, NONE = { id: '', name: '', price: 0, note: '', n: 0 };
  const optional = (f, k) => { if (!nd) return (root.Foil || {})[k]; try { return require(f); } catch (e) { return null; } };
  // everything there is of one kind, in order
  const list = k => PARTS[k] || (k === 'skin' ? SKINS : k === 'hull' ? HULLS : k === 'colour' || k === 'suit' ? COLOURS : LOOKS[k] ? (optional('./mod/style.js', 'style') || {})[LOOKS[k][0]] || [] : k === 'sponsor' ? (optional('./mod/brands.js', 'brands') || {}).LIST || [] : []);
  for (const k in LOOKS) DEFAULT[k] = LOOKS[k][1]; DEFAULT.sponsor = ''; DEFAULT.hull = 'navy';
  // The best board, wing, mast and tail for each spot and difficulty: 'board wing mast tail'. Found by riding the kits that suit each
  // skill on that spot's waves with a simulated rider of that skill. Easy goes by how long the rides last, Hard mostly by how far and fast they go.
  const OPTIMAL = {
    napali: { easy: 'pocket allround m95 big', medium: 'mid racer m95 big', hard: 'mid racer m95 big' },
    nazare: { easy: 'mid allround m95 big', medium: 'pocket allround m95 mid', hard: 'pocket allround m95 mid' },
    peahi: { easy: 'pocket allround m95 big', medium: 'tow allround m95 mid', hard: 'pocket allround m95 mid' },
  };
  const optimal = (spot, level) => { const v = ((OPTIMAL[spot] || OPTIMAL.napali)[level] || '').split(' '); return { board: v[0], wing: v[1], mast: v[2], tail: v[3] }; };
  const find = (list, id, d) => list.find(p => p.id === id) || list.find(p => p.id === d);
  // fits and hues: what each of the three wears, and in which colour
  const clean = s => { s = s || {}; const o = {}; for (const k in PARTS) o[k] = find(PARTS[k], s[k], DEFAULT[k]).id; for (const k of ['colour', 'suit']) o[k] = find(COLOURS, s[k], DEFAULT[k]).id; o.skin = find(SKINS, s.skin, DEFAULT.skin).id; o.rider = find(RIDERS, s.rider, DEFAULT.rider).id; o.hull = find(HULLS, s.hull, 'navy').id; o.fits = {}; o.hues = {}; for (const r of RIDERS) { const f = (s.fits || {})[r.id]; o.fits[r.id] = find(FITS, f === 'boards' ? 'rash' : f, 'classic').id; o.hues[r.id] = find(COLOURS, (s.hues || {})[r.id] || (r.id === o.rider ? s.suit : ''), 'coral').id; } o.suit = o.hues[o.rider]; for (const k in LOOKS) o[k] = (find(list(k), s[k], DEFAULT[k]) || { id: DEFAULT[k] }).id; o.sponsor = (find(list('sponsor'), s.sponsor) || NONE).id; return o; };
  const parts = s => { s = clean(s); const o = {}; for (const k in PARTS) o[k] = find(PARTS[k], s[k]); o.colour = find(COLOURS, s.colour); o.suit = find(COLOURS, s.suit); o.skin = find(SKINS, s.skin); o.rider = find(RIDERS, s.rider); o.hull = find(HULLS, s.hull); for (const k in LOOKS) o[k] = find(list(k), s[k]) || NONE; o.sponsor = find(list('sponsor'), s.sponsor) || NONE; return o; };

  function derive(sel) {
    const p = parts(sel), S = p.wing.cm2 / 1e4, AR = p.wing.ar, M = 85 + p.board.mass, B = P.BASE;
    const span = sqrt(AR * S), span0 = sqrt(7 * 0.125);
    const CLA = 2 * PI * AR / (AR + 2) * 0.982;                      // lift slope of a finite wing
    // drag area: wing skin (thick sections drag more), mast blade plus the spray where it cuts the surface, tail
    const area = (wing, m, tail) => 0.0092 * wing + 0.00022 + 0.00045 * m + 0.00435 * tail;
    const CDA = area(p.wing.cd * S, p.mast.m, p.tail.cm2 / 1e4), CDA0 = area(0.125, 0.8, 0.019);
    const quick = pow(span0 / span, 2.3) * pow(0.125 / S, 0.3) * pow(0.8 / p.mast.m, 0.6) * pow(1 / p.tail.k, 0.25) * pow(1.35 / p.board.len, 0.4);
    // pitch damping of wing, tail and board; the rider's knees and the fuselage make up part of what a tiny kit lacks
    const have = S / 0.125 * (p.wing.damp || 1) * (0.3 + 0.7 * p.tail.k) * (0.7 + 0.3 * p.board.len / 1.35), calm = have < 0.85 ? 0.51 + 0.4 * have : have;
    const V = B.VTRIM * pow(0.125 / S, 0.2) * pow(B.CLA / CLA, 0.1);  // mast track set so the dead-even stance suits this wing
    const all = k => ['board', 'wing', 'mast', 'tail'].reduce((v, g) => v * (p[g][k] || 1), 1), edge = all('edge');
    const vs = sqrt(2 * M * P.G / (P.RHO * S * CLA * B.STALL));
    return {
      M, S, CLA, SPAN: span0 * pow(span / span0, 2.2), K: 0.045 * 7 / AR, CD0: B.CD0 * (CDA / CDA0) * 0.125 / S, MAST: p.mast.m, SIDE: 0.2 * p.mast.m / 0.8,
      M1: B.M1 * (0.45 + 0.55 * p.tail.k), DAMP: B.DAMP * calm * 0.125 / S, IP: B.IP * (0.55 + 0.45 * pow(p.board.len / 1.35, 2)),
      VTRIM: V, VS: vs, BANK: min(58, 47 * edge) * PI / 180, EDGE: B.EDGE * pow(edge, 0.6), VWOB: B.VWOB * all('holds'), PUMPF: all('pump'), BREATH: all('tire'), RKP: B.RKP * quick, RKD: B.RKD * sqrt(quick),
      FLOAT: p.board.len * p.board.width * p.board.thick / (1.35 * 0.48 * 0.09), NOSE: 0.23 * pow(p.board.len / 1.35, 1.1), SLAP: 2.3 * pow(p.board.len / 1.35, 0.7),
      BAND0: 1.24 * vs * p.board.up, BAND1: 10.4 * pow(0.125 / S, 0.22),
    };
  }

  // Bars for the locker, all worked out from the flight numbers (0..1), plus the figures behind them.
  function stats(sel) {
    const f = derive(sel), B = P.BASE, U = P.W.SPEED, W = f.M * P.G, kw = 1 - 0.45 * exp(-0.475 * f.MAST / 0.12);   // lift kept this close to the surface
    const alpha = v => W / (0.5 * P.RHO * v * v * f.S * kw * f.CLA);
    const ld = v => { const cl = f.CLA * alpha(v); return W / (0.5 * P.RHO * v * v * (f.S * (f.CD0 + f.K * cl * cl) + 1.2 / P.RHO * B.AIR)); };
    let best = 0;
    for (let v = 3; v < 16; v += 0.02) if (v > 1.1 * f.VS) best = max(best, ld(v));
    // twitch: how far the deck moves half a second after a short nudge of the stick
    const V = 8.5, q = 0.5 * P.RHO * V * V * f.S, dt = 0.01; let th = 0, w = 0, vy = 0, y = 0;
    for (let t = 0; t < 0.8; t += dt) {
      const a = th - vy / V;
      w += ((t < 0.3 ? 0.3 * W * B.XW : 0) - q * f.M1 * a - (q * f.DAMP / V + 40) * w) / f.IP * dt;
      th += w * dt; vy += q * f.CLA * a / f.M * dt; y += vy * dt;
    }
    const n = (v, a, b) => max(0.04, min(1, (v - a) / (b - a)));
    return {
      lift: { label: 'Early lift', v: n(-f.BAND0, -6.4, -3.3), num: Math.round(f.BAND0 * U * P.MPH), unit: 'mph', less: true },
      speed: { label: 'Steady up to', v: n(f.VWOB, 7, 16), num: Math.round(f.VWOB * U * P.MPH), unit: 'mph' },
      glide: { label: 'Glide', v: n(best, 12, 22), num: Math.round(best), unit: 'to 1' },
      pump: { label: 'Pumping', v: n(f.PUMPF / sqrt(f.BREATH), 0.3, 1.9), num: Math.round(1 / (0.17 * f.BREATH)), unit: 'pumps' },
      turn: { label: 'Turning', v: n(f.BANK / B.BANK * pow(f.RKP / B.RKP, 0.35), 0.35, 1.5) },
      steady: { label: 'Steadiness', v: n(1 / y, 5.5, 16) },
      height: { label: 'Height', v: n(f.MAST, 0.45, 1), num: Math.round(f.MAST * 39.37), unit: 'in' },
      ...skiStats(parts(sel).ski),
    };
  }
  function skiStats(k) {
    const s = { ...P.SKI0, ...k.phys }; let v = 0; for (let i = 0; i < 60; i++) v = 0.5 * v + 0.5 * sqrt(max(0, (s.THRUST / s.DRAG - 28 * v) / 24));
    const n = (x, a, b) => max(0.05, min(1, (x - a) / (b - a)));
    return { pull: { label: 'Acceleration', v: n(s.THRUST / s.M, 12, 27.5) }, top: { label: 'Top speed', v: n(v, 12.5, 19.5), num: Math.round(v * P.MPH), unit: 'mph' }, bite: { label: 'Turning', v: n(s.TURN, 0.55, 1.35) },
      rope: { label: 'Smooth rope', v: n(sqrt(s.REST / s.JERK) - 0.3 * s.WAKE, 0.1, 1.85) }, plow: { label: 'In whitewater', v: n(sqrt(s.PLOW), 0.45, 1.55) }, bed: { label: 'Sled', v: n(s.REACH, 2.2, 5.1), num: Math.round(k.sled.len * 3.281 * 10) / 10, unit: 'ft' }, trick: { label: 'Tricks', v: n(s.FLIP + 0.5 * s.POP, 0.6, 4.2) } };
  }
  function use(sel) { const p = parts(sel); P.setGear(derive(sel)); P.setSki(p.ski.phys); return p; }
  const API = { PARTS, COLOURS, SKINS, RIDERS, FITS, LOOKS, list, hue: (s, id) => find(COLOURS, (s.hues || {})[id], 'coral').a, DEFAULT, OPTIMAL, optimal, clean, parts, derive, stats, use };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).gear = API;
})(typeof window !== 'undefined' ? window : globalThis);
