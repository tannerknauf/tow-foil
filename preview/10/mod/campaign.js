// Campaign: missions, shells, what is in the shop and what he owns. Keeps the progress; draws nothing.
// Progress is kept in this browser, and also with the page itself where the page can store things, so it survives a cleared browser.
(function (root) {
  const nd = typeof module !== 'undefined', G = nd ? require('../gear.js') : root.Foil.gear, T = nd ? require('./tricks.js') : root.Foil.tricks, R = nd ? require('./rivals.js') : root.Foil.rivals, TOUR = nd ? require('./tour.js') : root.Foil.tour, DAILY = nd ? require('./daily.js') : root.Foil.daily, TROPHY = nd ? require('./trophies.js') : root.Foil.trophies, SPON = nd ? require('./sponsors.js') : root.Foil.sponsors, TRIPS = nd ? require('./trips.js') : root.Foil.trips;
  const { max, min, round, floor, pow } = Math, has = (o, k) => (o.done && o.done[k] || 0) > 0, jumps = f => { let n = 0; for (const k in f.done) n += f.done[k]; return n; };

  // Each mission: a spot, a few words of the story and three goals. heat: against other surfers. solo: just the ski. All three have to be done before the next mission opens. ok(f, run): f is the ride so far (see tricks.js), run is this run's waves.
  // v(f), say(n): for a goal that has to be done on one wave. On the wave it shows how this one is going; off it, the best so far. secs: seconds to stay on: the best is always shown, and a counter runs on the screen while he is on the wave.
  // now(f, run): for a goal that adds up over the run
  const n0 = v => round(v).toLocaleString('en-US');
  const won = (r, p) => R.over(r.heat) && R.place(r.heat) <= p, count = (r, v) => r.waves.filter(w => w >= v).length;
  const times = v => '\u00d7' + v, stay = n => ({ secs: n, v: f => f.time, say: v => floor(v) + ' s' });
  const CHAPTERS = [{ id: 'one', name: 'N\u0101 Pali', spot: 'napali' }, { id: 'two', name: 'Pe\u02bbahi', spot: 'peahi' }, { id: 'three', name: 'Nazar\u00e9', spot: 'nazare' }];
  const MISSIONS = [
    { id: 'first', ch: 'one', spot: 'napali', name: 'First wave', tell: 'Nobody else is out this morning. A good time to get your first real one.', goals: [
      { text: 'Stay on one wave for 15 seconds', pay: 300, ok: f => f.time >= 15, ...stay(15) },
      { text: 'Do 3 turns on one wave', pay: 100, ok: f => f.turns >= 3, v: f => f.turns, say: v => v + ' of 3' },
      { text: 'Finish a wave clean', pay: 150, ok: f => f.clean } ] },
    { id: 'rail', ch: 'one', spot: 'napali', name: 'Rail to rail', tell: 'You can ride. Now make it flow, one turn into the next, all the way down the line.', goals: [
      { text: 'Link 4 moves in one line', pay: 400, ok: f => f.linked >= 4, v: f => f.linked, say: v => v + ' of 4' },
      { text: 'Hold one turn for 2 seconds', pay: 150, ok: f => f.longest >= 2, v: f => f.longest, say: v => v.toFixed(1) + ' s' },
      { text: 'Reach a \u00d73 multiplier', pay: 200, ok: f => f.mult >= 3, v: f => f.mult, say: times } ] },
    { id: 'back', ch: 'one', spot: 'napali', name: 'Swing it back', tell: 'There is someone on the beach. Dane Holloway, off the tour. He is watching your turns.', goals: [
      { text: 'Land a cutback', pay: 500, ok: f => has(f, 'cutback') || has(f, 'roundhouse') },
      { text: 'Turn it into a roundhouse', pay: 250, ok: f => has(f, 'roundhouse') },
      { text: 'Bank a line worth 3,000', pay: 250, ok: f => f.bestLine >= 3000, v: f => f.bestLine, say: n0 } ] },
    { id: 'duel', ch: 'one', spot: 'napali', name: 'One on one', tell: 'Dane left a note on the boat: \u201cOne heat, just us. Loser buys breakfast.\u201d', heat: { ids: ['dane'], base: 1.7 }, goals: [
      { text: 'Beat Dane Holloway', pay: 700, ok: (f, r) => won(r, 1) },
      { text: 'Score 3.5 or better on one wave', pay: 200, ok: (f, r) => count(r, 3.5) > 0 },
      { text: 'Finish two waves clean', pay: 200, ok: (f, r) => r.clean > 1, now: (f, r) => min(2, r.clean) + ' of 2' } ] },
    { id: 'air', ch: 'two', spot: 'peahi', name: 'Leave the water', tell: 'Word of that breakfast got around. Pe\u02bbahi will have you, if you can show them some air.', goals: [
      { text: 'Land any air', pay: 700, ok: f => f.air > 0 },
      { text: 'Stay up for 1.2 seconds', pay: 250, ok: f => f.air >= 1.2, v: f => f.air, say: v => v.toFixed(1) + ' s' },
      { text: 'Land a 360 or a backflip', pay: 400, ok: f => has(f, 'spin') || has(f, 'backflip') } ] },
    { id: 'day', ch: 'two', spot: 'peahi', name: 'Ski day', tell: 'The foil is getting a new bolt. Teva left you his stand-up jet ski, a full tank and a note: \u201cBring it back in one piece.\u201d', solo: true, lend: 'stand', goals: [
      { text: 'Land 5 jumps in one run', pay: 250, ok: f => jumps(f) >= 5, now: f => min(5, jumps(f)) + ' of 5' },
      { text: 'Land a backflip or a 360', pay: 500, ok: f => jumps(f) - (f.done.jump || 0) > 0 },
      { text: 'Score 4,000 in one run', pay: 300, ok: f => f.pts >= 4000, now: f => n0(min(4000, f.pts)) } ] },
    { id: 'lineup', ch: 'two', spot: 'peahi', name: 'Four in the water', tell: 'Your first proper heat. Teva knows this wave, Maya will try anything, and Dane wants his breakfast back.', heat: { ids: ['teva', 'maya', 'dane'], base: 2.3, through: 2 }, goals: [
      { text: 'Finish in the top two', pay: 800, ok: (f, r) => won(r, 2) },
      { text: 'Score 4.5 or better on one wave', pay: 300, ok: (f, r) => count(r, 4.5) > 0 },
      { text: 'Land any air in the heat', pay: 300, ok: f => f.air > 0 } ] },
    { id: 'cliff', ch: 'three', spot: 'nazare', name: 'Under the cliff', tell: 'Nazar\u00e9. Rui grew up here, and he has one piece of advice: learn the wave before you race on it.', goals: [
      { text: 'Stay on one wave for 45 seconds', pay: 500, ok: f => f.time >= 45, ...stay(45) },
      { text: 'Reach 35 mph on the foil', pay: 300, ok: f => f.fast * 2.237 >= 35, v: f => f.fast * 2.237, say: v => floor(v) + ' mph' },
      { text: 'Score 4,000 on one wave', pay: 400, ok: f => f.pts >= 4000, v: f => f.pts, say: n0 } ] },
    { id: 'heat', ch: 'three', spot: 'nazare', name: 'The heat', tell: 'The whole village is up on the cliff. Four surfers and one clock. This is the one they will remember.', heat: { ids: ['dane', 'rui', 'jonah'], base: 3.2 }, light: 'gold', goals: [
      { text: 'Win the heat', pay: 1500, ok: (f, r) => won(r, 1) },
      { text: 'Score 6.0 or better on one wave', pay: 400, ok: (f, r) => count(r, 6) > 0 },
      { text: 'Reach a \u00d74 multiplier', pay: 300, ok: f => f.mult >= 4, v: f => f.mult, say: times } ] },
  ];
  // what is said once a mission is finished
  const AFTER = {
    first: 'That was no accident. Do it again tomorrow.', rail: 'Now it looks like surfing.', back: 'Dane was still there at sunset. He nodded, which from him is a speech.', duel: 'Dane bought breakfast. He had the pancakes and did not say much.',
    air: 'They had to rewind the video to be sure. You are in.', day: 'The foil is fixed. Teva got his ski back, and only asked about one of the scratches.', lineup: 'Teva swam over to shake your hand. Next stop: the biggest wave on the planet.',
    cliff: 'Rui says you are ready. His grandmother says you are too thin.', heat: 'You could hear them from the water. There is a whole tour out there, and they know your name now.',
  };
  const LESSON = { id: 'learn', ch: 'one', spot: 'napali', name: 'Learn to ride', pay: 500, tell: 'A borrowed boat, a borrowed ski and one foil. Every control, one at a time.' };

  // The trick book opens up as he goes: what finishing each one adds. A trick is always open before a mission asks for it. 'ski:' is on the jet ski.
  // Bottom and top turns are open from the start, and landing a trick opens it early.
  const BOOK = {
    learn: ['snap', 'air', 'ski:jump'], first: ['tip', 'ski:spin'], rail: ['cutback', 'roundhouse', 'ski:flip'], back: ['spin', 'backflip', 'ski:roll', 'ski:front'],
    air: ['barrel', 'ski:cork'], day: ['ski:spin2'], cliff: ['ski:flip2'],
  };

  // The shop. The standard kit is his from the start.
  const PRICES = {
    board: { pocket: 800, mid: 700 }, wing: { cruiser: 900, glider: 1100, racer: 1400 }, mast: { m65: 400, m95: 600 }, tail: { big: 400, small: 500 },
    ski: { sport: 2000, rescue: 2200, stand: 2400 }, colour: 150, skin: 150,
  };
  // For the boat. These change what he can do out there, never a score. has(id) says whether he owns one.
  const BOAT = [
    { id: 'rack', name: 'Board rack', price: 1500, note: 'Keeps a setup for each spot. Whatever board and foil you last used there is on the ski when you get back.' },
    { id: 'motor', name: 'Bigger outboards', price: 4000, note: 'The boat gets there early. Missions start with him up on the rope and a wave on the way.' },
    { id: 'spare', name: 'Spare foil', price: 6000, note: 'If he blacks out in a heat or on a trip, you carry on with the waves you have. It costs 20 seconds, and works once a heat.' },
  ];
  // The lists in mod/style.js say how fancy a thing is. The first ones stay cheap, and it climbs from there: 200 is 200, 350 is 450, 600 is 1,050, 900 is 1,900
  const climb = p => p <= 200 ? p : round(pow(p / 200, 1.5) * 4) * 50;
  // Everything there is to buy of one kind
  const LOOK = Object.keys(G.LOOKS), KINDS = ['board', 'wing', 'mast', 'tail', 'ski', 'skin', 'colour', ...LOOK, 'boat', 'hull'], stock = k => k === 'boat' ? BOAT : G.list(k), item = (k, id) => KINDS.includes(k) && stock(k).find(o => o.id === id) || null;
  const PRIZES = { skin: { champ: { how: 'Win a season on tour', ok: s => s.titles > 0 }, world: { how: 'Win the World Championship', ok: s => s.worlds > 0 } } }, prizeOf = (k, id) => PRIZES[k] && PRIZES[k][id];      // not for sale: these have to be won
  for (const k in SPON.PRIZES) { PRIZES[k] = PRIZES[k] || {}; for (const id in SPON.PRIZES[k]) if (G.list(k).some(o => o.id === id)) PRIZES[k][id] = SPON.PRIZES[k][id]; }      // these come with a sponsor's contract. ok is missing: they are handed over and kept with what he owns
  const FOUND = { bottom: 40, top: 40, snap: 60, cutback: 60, roundhouse: 100, tip: 100, barrel: 200, air: 100, spin: 150, backflip: 150 };      // first time he lands each one
  const PAY = { easy: 1, medium: 1.25, hard: 1.5 }, AGAIN = 0.2, PER = 80, MOST = 180;      // harder pays more; a mission done before pays a fifth; a ride pays a shell for every 80 points

  const blank = () => ({ v: 1, seq: 0, shells: 0, earned: 0, learned: false, goals: {}, own: {}, kit: null, tricks: {}, best: 0, marks: 0, waves: 0, tour: TOUR.blank(), stats: TROPHY.blank(), cups: [], daily: { day: 0, streak: 0 }, near: {}, spons: SPON.blank(), trips: TRIPS.blank(), pin: null, kits: {}, spared: '' });
  const RIG = ['board', 'wing', 'mast', 'tail'], SPOT = { napali: 1, peahi: 1, nazare: 1 };
  const num = (v, d) => Number.isFinite(v) && v >= 0 ? v : d;
  function tidy(o) {                                                 // anything read back is checked, so a damaged save cannot break the game
    const b = blank(); if (!o || typeof o !== 'object') return b;
    b.seq = floor(num(o.seq, 0)); b.shells = floor(num(o.shells, 0)); b.earned = floor(num(o.earned, 0)); b.learned = !!o.learned; b.best = num(o.best, 0); b.marks = num(o.marks, 0); b.waves = floor(num(o.waves, 0));
    for (const m of MISSIONS) { const g = o.goals && o.goals[m.id]; if (Array.isArray(g)) b.goals[m.id] = m.goals.map((_, i) => g[i] ? 1 : 0); }
    for (const k in G.DEFAULT) { const list = G.PARTS[k] || (k === 'skin' ? G.SKINS : G.COLOURS), a = o.own && o.own[k]; if (Array.isArray(a)) b.own[k] = a.filter(id => list.some(p => p.id === id)); }
    for (const k of [...LOOK, 'boat', 'hull']) { const a = o.own && o.own[k]; if (Array.isArray(a)) b.own[k] = [...new Set(a.filter(id => typeof id === 'string' && /^[a-z0-9]{1,16}$/.test(id)))].slice(0, 80); }      // kept even if this version of the game does not know one: he paid for it
    b.spons = SPON.tidy(o.spons); b.trips = TRIPS.tidy(o.trips); if (typeof o.spared === 'string') b.spared = o.spared.slice(0, 40); if (o.pin && item(o.pin.k, o.pin.id)) b.pin = { k: o.pin.k, id: o.pin.id };
    for (const id in SPOT) if (o.kits && o.kits[id]) { const c = G.clean(o.kits[id]); b.kits[id] = {}; for (const k of RIG) b.kits[id][k] = c[k]; }
    for (const k of T.IDS) { const c = o.tricks && num(o.tricks[k], 0); if (c) b.tricks[k] = floor(c); }
    b.tour = TOUR.tidy(o.tour); b.stats = TROPHY.tidy(o.stats, b); const old = !o.stats || o.stats.judge !== TROPHY.JUDGE; if (old) b.marks = 0; b.cups = TROPHY.LIST.filter(t => !(old && t.marks)).filter(t => Array.isArray(o.cups) && o.cups.includes(t.id)).map(t => t.id); if (o.daily) b.daily = { day: floor(num(o.daily.day, 0)), streak: floor(num(o.daily.streak, 0)) };
    for (const m of MISSIONS) { const n = o.near && o.near[m.id]; if (Array.isArray(n)) b.near[m.id] = m.goals.map((_, i) => num(n[i], 0)); }
    b.kit = G.clean(o.kit); return b;
  }

  // store: {get(key, default), set(key, value)}; changed(): called when progress arrives from the page's own storage
  function create(store, changed) {
    let s; try { s = tidy(JSON.parse(store.get('campaign', 'null'))); } catch (e) { s = blank(); }
    let cloud = null, timer = null, busy = false; const deal = () => { if (s.tour.seed === 1) s.tour.seed = 2 + floor(Math.random() * 1e6); }; deal();
    const api = {
      get shells() { return s.shells; }, get learned() { return s.learned; }, get tricks() { return s.tricks; }, get best() { return s.best; }, get marks() { return s.marks; },
      near, best, owns, price, prize, buy, kit, wear, goals, finished, open, next, page, begin, live, heatDone, rideEnd, learn, save, link, tour: null, tourRun, tourEnd, daily, dailyRun, tally, jet,
      get stats() { return s.stats; }, get cups() { return s.cups; }, get earned() { return s.earned; },
      has: id => (s.own.boat || []).includes(id), pin, goal, sponsors: null, hear, trips, fly, land, spare,
    };
    api.sponsors = SPON.create(() => s.spons, () => [s.stats, api], c => earn(c), (k, id) => { const o = item(k, id); if (!o || owns(k, id)) return { pay: earn(o ? climb(o.price) : 500) }; (s.own[k] = s.own[k] || []).push(id); return { item: o.name, k, id }; });
    api.tour = TOUR.create(() => s.tour, () => save());
    function save() { s.seq++; try { store.set('campaign', JSON.stringify(s)); } catch (e) { /* full or blocked: carry on in memory */ } push(); }
    function push() { if (!cloud) return; clearTimeout(timer); timer = setTimeout(async () => { if (busy) return push(); busy = true; try { await cloud.set(JSON.parse(JSON.stringify(s))); } catch (e) { /* tried again at the next save */ } busy = false; }, 1200); if (timer.unref) timer.unref(); }
    // The page's own storage, private to whoever is playing. Whichever copy has been saved more often is the one to keep.
    async function link(claude) {
      try {
        if (!claude || !claude.use) return; const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return;
        const doc = db.doc('data/users/' + id + '/campaign'), snap = await doc.get(), far = snap.exists ? tidy(snap.data()) : null, unsure = snap.metadata && snap.metadata.fromCache;
        if (far && far.seq > s.seq) { s = far; deal(); try { store.set('campaign', JSON.stringify(s)); } catch (e) { } if (changed) changed(); }
        if (!unsure || far) { cloud = doc; if (s.seq > (far ? far.seq : 0)) push(); }
      } catch (e) { /* no page storage here: this browser's copy is all there is */ }
    }

    const earn = c => { c = round(c); s.shells += c; s.earned += c; return c; };
    function prize(k, id) { const p = prizeOf(k, id); return p && !owns(k, id) ? p.how : ''; }
    function price(k, id) { return id === G.DEFAULT[k] || prizeOf(k, id) ? 0 : typeof PRICES[k] === 'number' ? (item(k, id) || {}).price || PRICES[k] : PRICES[k] ? PRICES[k][id] || 0 : LOOK.includes(k) ? climb((item(k, id) || {}).price || 0) : (item(k, id) || {}).price || 0; }
    function owns(k, id) { { const p = prizeOf(k, id); if (p && p.ok) return p.ok(s.stats); } if (k === 'sponsor') return !id || id === s.spons.on; return ['rider', 'fits', 'hues', 'suit'].includes(k) || id === G.DEFAULT[k] || (s.own[k] || []).includes(id); }
    function buy(k, id) { const p = price(k, id); if (!item(k, id) || owns(k, id) || prizeOf(k, id) || s.shells < p) return false; s.shells -= p; (s.own[k] = s.own[k] || []).push(id); if (s.pin && s.pin.k === k && s.pin.id === id) s.pin = null; save(); return true; }
    // spot: with the board rack, what he last rode there
    function kit(spot) { const k = G.clean({ ...s.kit, ...(spot && api.has('rack') && s.kits[spot]), sponsor: s.spons.on }); for (const n in k) if (!owns(n, k[n])) k[n] = G.DEFAULT[n]; return k; }
    function wear(sel, spot) { s.kit = G.clean(sel); s.kit = kit(); if (SPOT[spot]) { s.kits[spot] = {}; for (const k of RIG) s.kits[spot][k] = s.kit[k]; } save(); return s.kit; }
    // What he is saving for. goal(): {k, id, name, price, have, ready}, or null
    function pin(k, id) { s.pin = item(k, id) && !owns(k, id) && !prizeOf(k, id) && !(s.pin && s.pin.k === k && s.pin.id === id) ? { k, id } : null; save(); return !!s.pin; }
    function goal() { const p = s.pin, o = p && item(p.k, p.id); if (!o || owns(p.k, p.id)) return null; const c = price(p.k, p.id); return { ...p, name: o.name, price: c, have: min(c, s.shells), ready: s.shells >= c }; }
    // Tells the sponsor what happened. Returns what it paid, line by line
    function hear(e) { if (!s.spons.on) return []; if (e.type === 'wave') e = { type: 'wave', f: { ...facts(e.f), marks: e.f.marks || 0, how: e.f.how } }; const o = api.sponsors.hear(e); if (o.length || e.type === 'wave') save(); return o; }
    // Swell trips. fly() takes the fare and returns the run, land() settles it. Nobody pays for a trip without a wave
    function trips() { return TRIPS.LIST.map(t => ({ ...t, open: finished(t.after), by: M(t.after).name, top: s.trips[t.id] || [] })); }
    function fly(id) { const t = trips().find(q => q.id === id); if (!t || !t.open || s.shells < t.cost) return null; s.shells -= t.cost; save(); return { id: 'trip', trip: t, m: { name: t.name, spot: t.spot, goals: [], light: t.light }, waves: [], clean: 0, hit: [], shells: 0 }; }
    function land(run, level) {
      const t = run.trip, w = run.waves; if (run.home) return run.home; if (!w.length) { s.shells += t.cost; save(); return run.home = { back: t.cost, total: 0, pay: 0, place: 0 }; }
      const total = TRIPS.two(w), old = (s.trips[t.id] || [])[0], pay = earn(TRIPS.pay(t, total)), record = old !== undefined && total > old, more = record ? earn(t.cost * TRIPS.BEST) : 0; const place = TRIPS.enter(s.trips, t.id, total); save(); return run.home = { total, pay, more, record, place, first: old === undefined };
    }
    // The spare foil: once a heat, even if he goes home and comes back to it
    function spare(run) { if (!api.has('spare') || run.spared) return false; const T = s.tour, k = run.id === 'tour' ? [T.seed, T.tier, T.season, T.stop, T.round].join('/') : ''; if (k && s.spared === k) return false; run.spared = true; if (k) { s.spared = k; save(); } return true; }

    const M = id => MISSIONS.find(m => m.id === id);
    function goals(id) { return s.goals[id] || (M(id) || { goals: [] }).goals.map(() => 0); }
    function finished(id) { return goals(id).every(Boolean); }      // all three goals, however many runs it takes
    function open(id) { if (id === 'learn') return true; const i = MISSIONS.findIndex(m => m.id === id); return s.learned && (i === 0 || finished(MISSIONS[i - 1].id)); }      // one at a time, in order
    function next() { if (!s.learned) return 'learn'; const m = MISSIONS.find(m => !finished(m.id)); return m ? m.id : MISSIONS[MISSIONS.length - 1].id; }
    // the trick book: '' when the trick is open, otherwise the name of what has to be finished first
    function page(id) { const by = Object.keys(BOOK).find(m => BOOK[m].includes(id)); if (!by || s.tricks[id] || (by === 'learn' ? s.learned : finished(by))) return ''; return by === 'learn' ? LESSON.name : M(by).name; }
    function learn(skip) { if (s.learned) return 0; s.learned = true; const c = skip ? 0 : earn(LESSON.pay); save(); return c; }

    // One run of a mission, from the boat until the ski flips or he goes home.
    function begin(id) { const m = M(id); if (!m) return null; const r = { id, m, waves: [], clean: 0, hit: m.goals.map(() => false), shells: 0 }; if (m.heat) { r.heat = R.heat({ name: m.name, spot: m.spot, seed: id + Math.random(), ...m.heat }); r.waves = r.heat.waves; } return r; }
    // The tour's next heat, and what it leads to once it is ridden
    function tourRun() { const h = api.tour.heat(); return { id: 'tour', m: { name: h.name, spot: h.spot, goals: [] }, heat: h, waves: h.waves, clean: 0, hit: [], shells: 0 }; }
    function tourEnd(level) { const o = api.tour.finish(), st = s.stats; if (o.place === 1) st.heats++; if (o.stopPlace === 1) st.stops++; if (o.champion) { st.titles++; if (o.tier === 3) st.worlds++; } o.pay = o.prize ? earn(o.prize * (PAY[level] || 1)) : 0; o.cups = cups(); save(); return o; }
    // Today's challenge. One goal; paid once a day, more on days in a row
    function daily() { const n = DAILY.day(), c = DAILY.today(n), d = s.daily, done = d.day === n, run = done || d.day === n - 1 ? d.streak : 0; return { ...c, done, streak: run, pay: DAILY.pay(done ? run - 1 : run) }; }
    function dailyRun() { const c = daily(); return { id: 'daily', m: { name: 'Today\u2019s challenge', spot: c.spot, solo: c.solo, lend: c.solo ? 'stand' : '', goals: [c] }, waves: [], clean: 0, hit: [c.done], shells: 0 }; }
    // Every ride counts towards his records and trophies, whatever he is playing. Returns the trophies just won.
    function tally(f, spot) { TROPHY.ride(s.stats, f, spot); const c = cups(); save(); return c; }
    function jet(id, f) { TROPHY.jet(s.stats, id, f); const c = cups(); if (c.length) save(); return c; }
    function cups() { const got = TROPHY.LIST.filter(t => !s.cups.includes(t.id) && t.ok(s.stats, { campaign: MISSIONS.every(m => finished(m.id)) })); for (const t of got) { s.cups.push(t.id); earn(t.pay); } return got; }
    // How close he has come to each goal that has to be done on one wave: the best of every try, kept with the rest of his progress
    let today = {}; const nears = run => { const all = run.id === 'daily' ? today : s.near, k = run.id === 'daily' ? run.m.goals[0].day : run.id; return all[k] || (all[k] = run.m.goals.map(() => 0)); };
    function best(run, i) { return nears(run)[i] || 0; }
    function near(run, i, f) { const q = run.m.goals[i], b = best(run, i); return f && !q.secs ? q.say(q.v(facts(f))) : b > 0 && q.say(b) !== q.say(0) ? 'Best ' + q.say(b) : ''; }
    const facts = f => ({ time: f.time || 0, turns: f.turns || 0, linked: f.linked || 0, longest: f.longest || 0, mult: f.mult || 1, bestLine: f.bestLine || 0, pts: f.pts || 0, air: f.air || 0, high: f.high || 0, fast: f.fast || 0, tube: f.tube || 0, done: f.done || {}, clean: f.how === 'clean' });
    // Looks over the goals; pays for each one once a run. Returns the ones just reached.
    function check(run, f, level) {
      const got = []; if (!run || !run.m.goals.length) return got; f = facts(f); { const n = nears(run); run.m.goals.forEach((q, i) => { if (q.v) n[i] = max(n[i], num(q.v(f), 0)); }); } if (run.id === 'daily') return dailyDone(run, f); const k = PAY[level] || 1, had = goals(run.id).slice(), was = finished(run.id);
      run.m.goals.forEach((g, i) => { if (run.hit[i] || !g.ok(f, run)) return; run.hit[i] = true; const first = !had[i], pay = earn(g.pay * k * (first ? 1 : AGAIN)); run.shells += pay; had[i] = 1; got.push({ i, text: g.text, pay, first, main: i === 0 }); });
      if (got.length) { s.goals[run.id] = had; got[got.length - 1].whole = !was && finished(run.id); save(); } return got;      // whole: that was the last goal, and the next mission opens
    }
    function dailyDone(run, f) { const c = run.m.goals[0]; if (run.hit[0] || !c.ok(f, run)) return []; const n = c.day, d = s.daily; run.hit[0] = true; const pay = earn(c.pay); d.streak = d.day === n - 1 ? d.streak + 1 : 1; d.day = n; s.stats.days = max(s.stats.days, d.streak); save(); return [{ i: 0, text: c.text, pay, first: true, main: true, whole: true }]; }
    function live(run, f, level) { return check(run, f, level); }
    // The hooter has gone and the last wave is in. x: {total, won, late: came from behind right at the end}
    function heatDone(run, x, level) { TROPHY.heat(s.stats, x); const got = check(run, {}, level), won = cups(); save(); return { got, cups: won }; }
    // A wave is over: pay for the points, any trick landed for the first time, and any goals it finished.
    function rideEnd(run, f, level) {
      const o = { got: [], found: [], points: 0 }; s.waves++; for (const id in f.done) { if (!s.tricks[id]) { const pay = earn(FOUND[id] || 0); o.found.push({ id, name: T.TRICKS[id].name, pay }); } s.tricks[id] = (s.tricks[id] || 0) + f.done[id]; }
      o.points = earn(min(MOST, floor(f.pts / PER)) * (PAY[level] || 1)); o.record = f.pts > s.best && s.best > 0; s.best = max(s.best, f.pts); s.marks = max(s.marks, f.marks);
      if (run && f.how === 'clean') run.clean++; if (run && run.heat) { if (run.id === 'tour') api.tour.wave(f.marks); run.waves.push(f.marks); } else if (run && run.trip) run.waves.push(f.marks);
      o.got = check(run, f, level); o.shells = o.points + o.found.reduce((a, b) => a + b.pay, 0); save(); return o;
    }
    return api;
  }
  const API = { create, MISSIONS, CHAPTERS, AFTER, LESSON, PRICES, PRIZES, BOAT, KINDS, LOOK, stock, item, BOOK, FOUND, PAY, tidy };
  if (nd) module.exports = API; else (root.Foil = root.Foil || {}).campaign = API;
})(typeof window !== 'undefined' ? window : globalThis);
