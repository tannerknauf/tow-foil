// Campaign: missions, shells, what is in the shop and what he owns. Keeps the progress; draws nothing.
// Progress is kept in this browser, and also with the page itself where the page can store things, so it survives a cleared browser.
(function (root) {
  const nd = typeof module !== 'undefined', G = nd ? require('../gear.js') : root.Foil.gear, T = nd ? require('./tricks.js') : root.Foil.tricks;
  const { max, min, round, floor } = Math, has = (o, k) => (o.done && o.done[k] || 0) > 0;

  // Each mission: a spot and three goals. All three have to be done before the next mission opens. ok(f, run): f is the ride so far (see tricks.js), run is this run's waves.
  // now(f, run): progress to show, 0..1 or a short text
  const n0 = v => round(v).toLocaleString('en-US');
  const MISSIONS = [
    { id: 'first', spot: 'napali', name: 'First wave', goals: [
      { text: 'Ride one wave for 15 seconds', pay: 300, ok: f => f.time >= 15, now: f => floor(min(15, f.time)) + ' of 15 s' },
      { text: 'Do 3 turns on one wave', pay: 100, ok: f => f.turns >= 3, now: f => min(3, f.turns) + ' of 3' },
      { text: 'Score 1,000 on one wave', pay: 150, ok: f => f.pts >= 1000, now: f => n0(min(1000, f.pts)) } ] },
    { id: 'rail', spot: 'napali', name: 'Rail to rail', goals: [
      { text: 'Link 4 moves in one line', pay: 400, ok: f => f.linked >= 4, now: f => min(4, f.linked) + ' of 4' },
      { text: 'Hold one turn for 2 seconds', pay: 150, ok: f => f.longest >= 2, now: f => f.longest.toFixed(1) + ' s' },
      { text: 'Reach a \u00d73 multiplier', pay: 200, ok: f => f.mult >= 3, now: f => '\u00d7' + f.mult } ] },
    { id: 'back', spot: 'napali', name: 'Swing it back', goals: [
      { text: 'Land a cutback', pay: 500, ok: f => has(f, 'cutback') || has(f, 'roundhouse') },
      { text: 'Turn it into a roundhouse', pay: 250, ok: f => has(f, 'roundhouse') },
      { text: 'Bank a line worth 3,000', pay: 250, ok: f => f.bestLine >= 3000, now: f => n0(min(3000, f.bestLine)) } ] },
    { id: 'air', spot: 'peahi', name: 'Leave the water', goals: [
      { text: 'Land any air', pay: 700, ok: f => f.air > 0 },
      { text: 'Stay up for 1.2 seconds', pay: 250, ok: f => f.air >= 1.2, now: f => f.air.toFixed(1) + ' s' },
      { text: 'Land a 360 or a backflip', pay: 400, ok: f => has(f, 'spin') || has(f, 'backflip') } ] },
    { id: 'heat', spot: 'nazare', name: 'The heat', waves: 3, goals: [
      { text: 'Best 2 of 3 waves add up to 8.0', pay: 1000, ok: (f, r) => r.waves.length > 1 && total(r) >= 8 },
      { text: 'One wave scored 6.5 or better', pay: 400, ok: (f, r) => r.waves.some(w => w >= 6.5) },
      { text: 'Reach a \u00d74 multiplier', pay: 300, ok: f => f.mult >= 4, now: f => '\u00d7' + f.mult } ] },
  ];
  const total = r => r.waves.slice().sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0);
  const LESSON = { id: 'learn', spot: 'napali', name: 'Learn to ride', pay: 500 };

  // The trick book opens up as he goes: what finishing each one adds. A trick is always open before a mission asks for it. 'ski:' is on the jet ski.
  // Bottom and top turns are open from the start, and landing a trick opens it early.
  const BOOK = {
    learn: ['snap', 'air', 'ski:jump'], first: ['tip', 'ski:spin'], rail: ['cutback', 'roundhouse', 'ski:flip'], back: ['spin', 'backflip', 'ski:roll', 'ski:front'],
    air: ['barrel', 'ski:cork', 'ski:spin2', 'ski:flip2'], heat: ['ski:front2', 'ski:flip3'],
  };

  // The shop. The standard kit is his from the start.
  const PRICES = {
    board: { pocket: 800, mid: 700 }, wing: { cruiser: 900, glider: 1100, racer: 1400 }, mast: { m65: 400, m95: 600 }, tail: { big: 400, small: 500 },
    ski: { sport: 2000, rescue: 2200, stand: 2400 }, colour: 150, suit: 150, skin: 150,
  };
  const FOUND = { bottom: 40, top: 40, snap: 60, cutback: 60, roundhouse: 100, tip: 100, barrel: 200, air: 100, spin: 150, backflip: 150 };      // first time he lands each one
  const PAY = { easy: 1, medium: 1.25, hard: 1.5 }, AGAIN = 0.2, PER = 50, MOST = 300;      // harder pays more; a mission done before pays a fifth; a ride pays a shell for every 50 points

  const blank = () => ({ v: 1, seq: 0, shells: 0, earned: 0, learned: false, goals: {}, own: {}, kit: null, tricks: {}, best: 0, marks: 0, waves: 0 });
  const num = (v, d) => Number.isFinite(v) && v >= 0 ? v : d;
  function tidy(o) {                                                 // anything read back is checked, so a damaged save cannot break the game
    const b = blank(); if (!o || typeof o !== 'object') return b;
    b.seq = floor(num(o.seq, 0)); b.shells = floor(num(o.shells, 0)); b.earned = floor(num(o.earned, 0)); b.learned = !!o.learned; b.best = num(o.best, 0); b.marks = num(o.marks, 0); b.waves = floor(num(o.waves, 0));
    for (const m of MISSIONS) { const g = o.goals && o.goals[m.id]; if (Array.isArray(g)) b.goals[m.id] = m.goals.map((_, i) => g[i] ? 1 : 0); }
    for (const k in G.DEFAULT) { const list = G.PARTS[k] || (k === 'skin' ? G.SKINS : G.COLOURS), a = o.own && o.own[k]; if (Array.isArray(a)) b.own[k] = a.filter(id => list.some(p => p.id === id)); }
    for (const k of T.IDS) { const c = o.tricks && num(o.tricks[k], 0); if (c) b.tricks[k] = floor(c); }
    b.kit = G.clean(o.kit); return b;
  }

  // store: {get(key, default), set(key, value)}; changed(): called when progress arrives from the page's own storage
  function create(store, changed) {
    let s; try { s = tidy(JSON.parse(store.get('campaign', 'null'))); } catch (e) { s = blank(); }
    let cloud = null, timer = null, busy = false;
    const api = {
      get shells() { return s.shells; }, get learned() { return s.learned; }, get tricks() { return s.tricks; }, get best() { return s.best; }, get marks() { return s.marks; },
      owns, price, buy, kit, wear, goals, finished, open, next, page, begin, again, live, rideEnd, learn, save, link,
    };
    function save() { s.seq++; try { store.set('campaign', JSON.stringify(s)); } catch (e) { /* full or blocked: carry on in memory */ } push(); }
    function push() { if (!cloud) return; clearTimeout(timer); timer = setTimeout(async () => { if (busy) return push(); busy = true; try { await cloud.set(JSON.parse(JSON.stringify(s))); } catch (e) { /* tried again at the next save */ } busy = false; }, 1200); if (timer.unref) timer.unref(); }
    // The page's own storage, private to whoever is playing. Whichever copy has been saved more often is the one to keep.
    async function link(claude) {
      try {
        if (!claude || !claude.use) return; const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return;
        const doc = db.doc('data/users/' + id + '/campaign'), snap = await doc.get(), far = snap.exists ? tidy(snap.data()) : null, unsure = snap.metadata && snap.metadata.fromCache;
        if (far && far.seq > s.seq) { s = far; try { store.set('campaign', JSON.stringify(s)); } catch (e) { } if (changed) changed(); }
        if (!unsure || far) { cloud = doc; if (s.seq > (far ? far.seq : 0)) push(); }
      } catch (e) { /* no page storage here: this browser's copy is all there is */ }
    }

    const earn = c => { c = round(c); s.shells += c; s.earned += c; return c; };
    function price(k, id) { return id === G.DEFAULT[k] ? 0 : typeof PRICES[k] === 'number' ? PRICES[k] : PRICES[k][id] || 0; }
    function owns(k, id) { return k === 'rider' || k === 'fits' || id === G.DEFAULT[k] || (s.own[k] || []).includes(id); }
    function buy(k, id) { const p = price(k, id); if (owns(k, id) || s.shells < p) return false; s.shells -= p; (s.own[k] = s.own[k] || []).push(id); save(); return true; }
    function kit() { const k = G.clean(s.kit); for (const n in k) if (!owns(n, k[n])) k[n] = G.DEFAULT[n]; return k; }
    function wear(sel) { s.kit = G.clean(sel); s.kit = kit(); save(); return s.kit; }

    const M = id => MISSIONS.find(m => m.id === id);
    function goals(id) { return s.goals[id] || M(id).goals.map(() => 0); }
    function finished(id) { return goals(id).every(Boolean); }      // all three goals, however many runs it takes
    function open(id) { if (id === 'learn') return true; const i = MISSIONS.findIndex(m => m.id === id); return s.learned && (i === 0 || finished(MISSIONS[i - 1].id)); }      // one at a time, in order
    function next() { if (!s.learned) return 'learn'; const m = MISSIONS.find(m => !finished(m.id)); return m ? m.id : MISSIONS[MISSIONS.length - 1].id; }
    // the trick book: '' when the trick is open, otherwise the name of what has to be finished first
    function page(id) { const by = Object.keys(BOOK).find(m => BOOK[m].includes(id)); if (!by || s.tricks[id] || (by === 'learn' ? s.learned : finished(by))) return ''; return by === 'learn' ? LESSON.name : M(by).name; }
    function learn(skip) { if (s.learned) return 0; s.learned = true; const c = skip ? 0 : earn(LESSON.pay); save(); return c; }

    // One run of a mission, from the boat until the ski flips or he goes home.
    function begin(id) { const m = M(id); return m ? { id, m, waves: [], hit: m.goals.map(() => false), shells: 0 } : null; }
    // Another heat, once every wave of this one is ridden
    function again(run) { if (run && run.m.waves && run.waves.length >= run.m.waves) { run.waves = []; run.hit = run.hit.map(() => false); } }
    const facts = f => ({ time: f.time || 0, turns: f.turns || 0, linked: f.linked || 0, longest: f.longest || 0, mult: f.mult || 1, bestLine: f.bestLine || 0, pts: f.pts || 0, air: f.air || 0, tube: f.tube || 0, done: f.done || {} });
    // Looks over the goals; pays for each one once a run. Returns the ones just reached.
    function check(run, f, level) {
      const got = []; if (!run) return got; f = facts(f); const k = PAY[level] || 1, had = goals(run.id).slice(), was = finished(run.id);
      run.m.goals.forEach((g, i) => { if (run.hit[i] || !g.ok(f, run)) return; run.hit[i] = true; const first = !had[i], pay = earn(g.pay * k * (first ? 1 : AGAIN)); run.shells += pay; had[i] = 1; got.push({ i, text: g.text, pay, first, main: i === 0 }); });
      if (got.length) { s.goals[run.id] = had; got[got.length - 1].whole = !was && finished(run.id); save(); } return got;      // whole: that was the last goal, and the next mission opens
    }
    function live(run, f, level) { return run && !run.m.waves ? check(run, f, level) : run ? check(run, { ...f }, level) : []; }
    // A wave is over: pay for the points, any trick landed for the first time, and any goals it finished.
    function rideEnd(run, f, level) {
      const o = { got: [], found: [], points: 0 }; s.waves++; for (const id in f.done) { if (!s.tricks[id]) { const pay = earn(FOUND[id] || 0); o.found.push({ id, name: T.TRICKS[id].name, pay }); } s.tricks[id] = (s.tricks[id] || 0) + f.done[id]; }
      o.points = earn(min(MOST, floor(f.pts / PER)) * (PAY[level] || 1)); o.record = f.pts > s.best && s.best > 0; s.best = max(s.best, f.pts); s.marks = max(s.marks, f.marks);
      if (run && run.m.waves) { again(run); run.waves.push(f.marks); o.total = total(run); o.left = run.m.waves - run.waves.length; }
      o.got = check(run, f, level); o.shells = o.points + o.found.reduce((a, b) => a + b.pay, 0); save(); return o;
    }
    return api;
  }
  const API = { create, MISSIONS, LESSON, PRICES, BOOK, FOUND, PAY, tidy, total };
  if (nd) module.exports = API; else (root.Foil = root.Foil || {}).campaign = API;
})(typeof window !== 'undefined' ? window : globalThis);
