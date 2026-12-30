// The tour: eight surfers, three stops a season, a semi-final and a final at each. Finish the season in the top three and the next tour up opens. No drawing.
(function (root) {
  const nd = typeof module !== 'undefined', R = nd ? require('./rivals.js') : root.Foil.rivals;
  const { floor, min, max } = Math;
  // base: what a decent wave from the others is worth. pay: prize money against the first tour's
  const TIERS = [
    { id: 'rookie', name: 'Rookie Tour', base: 2.0, pay: 1 }, { id: 'challenger', name: 'Challenger Tour', base: 3.0, pay: 1.5 },
    { id: 'pro', name: 'Pro Tour', base: 4.2, pay: 2 }, { id: 'world', name: 'World Tour', base: 5.6, pay: 3 },
  ];
  const STOPS = ['napali', 'peahi', 'nazare'], POINTS = [1000, 780, 650, 520, 400, 400, 330, 330], PRIZE = [500, 320, 220, 160, 90, 90, 60, 60], SEASON = [800, 400, 200], UP = 3;
  const blank = () => ({ tier: 0, season: 1, stop: 0, round: 0, pts: {}, waves: [], clock: 0, field: null, seed: 1, places: [], titles: [], top: 0, last: null, wild: false });
  const int = (v, lo, hi, d) => Number.isInteger(v) && v >= lo && v <= hi ? v : d, known = id => id === 'me' || !!R.who(id);
  function tidy(o) {
    const b = blank(); if (!o || typeof o !== 'object') return b; b.tier = int(o.tier, 0, 3, 0); b.top = max(b.tier, int(o.top, 0, 3, 0)); b.season = int(o.season, 1, 1e6, 1); b.stop = int(o.stop, 0, 2, 0); b.round = int(o.round, 0, 1, 0); b.seed = int(o.seed, 1, 1e9, 1);
    for (const p in o.pts || {}) if (known(p) && Number.isFinite(o.pts[p])) b.pts[p] = o.pts[p];
    if (Array.isArray(o.waves)) b.waves = o.waves.filter(v => Number.isFinite(v) && v >= 0 && v <= 10).slice(0, 40); if (Number.isFinite(o.clock)) b.clock = min(R.LEN[STOPS[b.stop]], max(0, o.clock));
    if (Array.isArray(o.field) && o.field.length === 3 && o.field.every(id => R.who(id))) b.field = o.field.slice(); else b.round = 0;
    if (Array.isArray(o.places)) b.places = o.places.filter(v => int(v, 1, 8, 0)).slice(0, 3); if (Array.isArray(o.titles)) b.titles = o.titles.map(v => int(v, 0, 3, 0)).slice(-40); b.wild = !!o.wild; return b;
  }

  // get() gives the tour's part of the saved progress
  function create(get, save) {
    const s = () => get(), tier = () => TIERS[s().tier], key = () => `${s().seed}/${s().tier}/${s().season}/${s().stop}`;
    // the level creeps up a little for a champion who stays on
    const base = () => tier().base + min(1.8, 0.3 * s().titles.filter(t => t === s().tier).length) + (s().round ? 0.3 : 0);
    // who is in which semi-final: he is always in the first one
    function draw() { const r = R.dice(key() + 'draw'), a = R.PEOPLE.map(p => p.id); for (let i = a.length - 1; i > 0; i--) { const j = floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return [a.slice(0, 3), a.slice(3)]; }
    const spot = () => STOPS[s().stop], semi = () => draw()[0];
    function heat() { const t = s(), f = t.round === 1; return R.heat({ name: f ? 'Final' : 'Semi-final', spot: spot(), ids: f ? t.field : semi(), base: base(), seed: key() + t.round, waves: t.waves, time: t.clock, through: f ? 1 : 2 }); }
    function wave(v) { s().waves.push(v); save(); }
    function clock(v) { if (v > s().clock) { s().clock = v; save(); } }      // so a heat he leaves is where he left it
    const add = (id, p) => { s().pts[id] = (s().pts[id] || 0) + POINTS[p - 1]; };
    function board() { return ['me', ...R.PEOPLE.map(p => p.id)].map(id => ({ id, me: id === 'me', name: id === 'me' ? 'You' : R.who(id).name, pts: s().pts[id] || 0 })).sort((a, b) => b.pts - a.pts || (a.me ? -1 : b.me ? 1 : 0)).map((r, i) => ({ ...r, place: i + 1 })); }
    // The other semi-final, worked out the same way as the one he surfed: everyone in order
    function other(ids) { return ids.map(id => { const a = R.scores(id, spot(), base(), key() + 'other', 3); return { id, t: R.two(a), b: max(...a) }; }).sort((a, b) => b.t - a.t || b.b - a.b).map(r => r.id); }
    // Call when the heat is over. Moves the tour on, and says what happened.
    function finish() {
      const t = s(), h = R.settle(heat()), tab = R.table(h), at = tab.find(r => r.me).place, was = { name: tier().name, tier: t.tier, season: t.season, stop: t.stop, spot: spot(), final: t.round === 1 }, o = { ...was, place: at, heat: h, prize: 0 };
      t.waves = []; t.clock = 0;
      if (!t.round) {
        const rest = other(draw()[1]), mine = tab.map(r => r.id);
        if (at <= 2) { t.field = [mine.slice(0, 2).find(id => id !== 'me'), rest[0], rest[1]]; mine.slice(2).forEach((id, i) => add(id, 5 + 2 * i)); rest.slice(2).forEach((id, i) => add(id, 6 + 2 * i)); t.round = 1; o.through = true; save(); return o; }
        // out: the final goes on without him
        const last = other([...mine.slice(0, 2), ...rest.slice(0, 2)]); last.forEach((id, i) => add(id, 1 + i)); mine.slice(2).forEach((id, i) => add(id, 5 + 2 * i)); rest.slice(2).forEach((id, i) => add(id, 6 + 2 * i)); o.stopPlace = at === 3 ? 5 : 7; o.winner = last[0];
      } else { tab.forEach(r => add(r.id, r.place)); o.stopPlace = at; o.winner = tab[0].id; }
      o.stopOver = true; o.prize = PRIZE[o.stopPlace - 1] * tier().pay; o.points = POINTS[o.stopPlace - 1]; t.places.push(o.stopPlace); t.round = 0; t.field = null; o.board = board(); o.rank = o.board.find(r => r.me).place;
      if (t.stop < 2) t.stop++;
      else {                                                         // the season is over
        o.seasonOver = true; if (SEASON[o.rank - 1]) o.prize += SEASON[o.rank - 1] * tier().pay; o.champion = o.rank === 1; if (o.champion) t.titles.push(t.tier); o.up = (o.rank <= UP || t.wild && t.tier < 2) && t.tier < 3;
        t.last = { tier: t.tier, season: t.season, rank: o.rank, champ: o.board[0].id }; if (o.up) { t.tier = t.wild ? max(2, t.tier + (o.rank <= UP ? 1 : 0)) : t.tier + 1; t.wild = false; t.top = max(t.top, t.tier); } t.season++; t.stop = 0; t.pts = {}; t.places = [];
      }
      save(); return o;
    }
    // A place on the Pro Tour, for winning the campaign: from the next season, or now if this one has not begun
    function invite() { const t = s(); if (t.tier >= 2) return; if (t.stop || t.round || t.waves.length || t.clock) t.wild = true; else { t.tier = 2; t.top = max(t.top, 2); } }
    return { heat, wave, clock, finish, board, invite, get tier() { return tier(); }, get spot() { return spot(); }, get state() { return s(); }, get started() { const t = s(); return !!(t.waves.length || t.round || t.stop || t.season > 1); } };
  }
  const API = { create, tidy, blank, TIERS, STOPS, POINTS, UP };
  if (nd) module.exports = API; else (root.Foil = root.Foil || {}).tour = API;
})(typeof window !== 'undefined' ? window : globalThis);
