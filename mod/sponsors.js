// Sponsors: one contract with each made-up brand in mod/brands.js. What gets him an offer, what they pay extra for, three goals, and something of theirs that is not in the shop. No drawing.
// One logo at a time. Two brands look at a rookie, two more at each tour he climbs to, and at the World Championship every one of them wants him.
// Signing ties him to that brand: the small ones for TERM seconds on the water, the rest until the tour season is over. How far he got with each one is kept.
(function (root) {
  const nd = typeof module !== 'undefined', B = nd ? (() => { try { return require('./brands.js'); } catch (e) { return null; } })() : root.Foil.brands, T = nd ? require('./trophies.js') : root.Foil.trophies, { min, max, round, floor } = Math;
  const has = (f, k) => f.done && f.done[k] || 0, airs = f => has(f, 'air') + has(f, 'spin') + has(f, 'backflip'), clean = f => f.how === 'clean', s0 = v => floor(v) + ' s', s1 = v => v.toFixed(1), SIGN = 200, TERM = 600;
  // offer: what he has to have done first. s: his records (mod/trophies.js), c: {finished(mission)}
  // likes: what they pay for on every wave, trick or heat, whether the goals are done or not
  // goals: add: counts up over as many runs as it takes. best: has to be done in one go, and the best try is shown. e: {type: 'wave', f} | {type: 'jet', id} | {type: 'heat', won} | {type: 'stop', won}
  const wave = g => e => e.type === 'wave' ? g(e.f) : 0;
  const DEALS = [
    { id: 'dunlin', tier: 0, offer: 'Ride 12 waves', ok: s => s.waves >= 12, at: s => [s.waves, 12], likes: 'Every wave you finish clean', pay: wave(f => clean(f) ? 25 : 0), prize: ['art', 'pin'], goals: [
      { text: 'Finish 5 waves clean', need: 5, pay: 200, add: wave(f => clean(f) ? 1 : 0) }, { text: 'Ride 20 waves with their logo on', need: 20, pay: 350, add: wave(() => 1) }, { text: 'Finish a wave clean with a score of 4.0', need: 4, pay: 600, best: wave(f => clean(f) ? f.marks : 0), say: s1 } ] },
    { id: 'millrow', tier: 0, offer: 'Stay on one wave for 30 seconds', ok: s => s.long >= 30, at: s => [s.long, 30], likes: 'Every wave you stay on for 30 seconds', pay: wave(f => f.time >= 30 ? 35 : 0), prize: ['shorts', 'leaf'], goals: [
      { text: 'Stay on one wave for 35 seconds', need: 35, pay: 250, best: wave(f => f.time), say: s0 }, { text: 'Stay on one wave for 55 seconds', need: 55, pay: 500, best: wave(f => f.time), say: s0 }, { text: 'Ride 10 waves of 30 seconds or more', need: 10, pay: 800, add: wave(f => f.time >= 30 ? 1 : 0) } ] },
    { id: 'brack', tier: 1, offer: 'Finish the mission Swing it back', ok: (s, c) => c.finished('back'), likes: 'Every wave with a \u00d73 multiplier or better', pay: wave(f => f.mult >= 3 ? 35 : 0), prize: ['shorts', 'geo'], goals: [
      { text: 'Link 5 moves in one line', need: 5, pay: 250, best: wave(f => f.linked) }, { text: 'Land 20 cutbacks or roundhouses', need: 20, pay: 500, add: wave(f => has(f, 'cutback') + has(f, 'roundhouse')) }, { text: 'Reach a \u00d75 multiplier', need: 5, pay: 900, best: wave(f => f.mult), say: v => '\u00d7' + v } ] },
    { id: 'hexwell', tier: 2, offer: 'Finish the mission Ski day', ok: (s, c) => c.finished('day'), likes: 'Every trick you land on the jet ski', pay: e => e.type === 'jet' && e.id !== 'jump' ? 15 : 0, prize: ['wrap', 'race'], goals: [
      { text: 'Land 10 tricks on the jet ski', need: 10, pay: 250, add: e => e.type === 'jet' && e.id !== 'jump' ? 1 : 0 }, { text: 'Land 4 different ski tricks', need: 4, pay: 500, kinds: e => e.type === 'jet' && e.id !== 'jump' ? e.id : '' }, { text: 'Land 40 tricks on the jet ski', need: 40, pay: 900, add: e => e.type === 'jet' && e.id !== 'jump' ? 1 : 0 } ] },
    { id: 'foldwater', tier: 2, offer: 'Finish the mission Leave the water', ok: (s, c) => c.finished('air'), likes: 'Every air you land on the foil', pay: wave(f => min(3, airs(f)) * 35), prize: ['art', 'shard'], goals: [
      { text: 'Land 5 airs', need: 5, pay: 250, add: wave(airs) }, { text: 'Land 2 airs on one wave', need: 2, pay: 500, best: wave(airs) }, { text: 'Land 5 spins or backflips on the foil', need: 5, pay: 1000, add: wave(f => has(f, 'spin') + has(f, 'backflip')) } ] },
    { id: 'murre', tier: 1, offer: 'Reach 30 mph on the foil', ok: s => s.fast * T.MPH >= 30, at: s => [s.fast * T.MPH, 30], likes: 'Every wave where you pass 30 mph', pay: wave(f => f.fast * T.MPH >= 30 ? 35 : 0), prize: ['top', 'shard'], goals: [
      { text: 'Reach 33 mph on the foil', need: 33, pay: 250, best: wave(f => f.fast * T.MPH), say: v => floor(v) + ' mph' }, { text: 'Ride 10 waves past 30 mph', need: 10, pay: 500, add: wave(f => f.fast * T.MPH >= 30 ? 1 : 0) }, { text: 'Reach 38 mph on the foil', need: 38, pay: 900, best: wave(f => f.fast * T.MPH), say: v => floor(v) + ' mph' } ] },
    { id: 'tarnwick', tier: 3, offer: 'Ride a barrel', ok: s => s.foil.barrel > 0, likes: 'Every second inside a barrel', pay: wave(f => round(min(5, f.tube || 0) * 50)), prize: ['art', 'topo'], goals: [
      { text: 'Spend 1.5 seconds inside a barrel', need: 1.5, pay: 300, best: wave(f => f.tube || 0), say: v => s1(v) + ' s' }, { text: 'Ride 5 barrels', need: 5, pay: 600, add: wave(f => has(f, 'barrel')) }, { text: 'Come out of a barrel and score 6.0', need: 6, pay: 1000, best: wave(f => has(f, 'barrel') ? f.marks : 0), say: s1 } ] },
    { id: 'saltvane', tier: 3, offer: 'Win the Pro Tour', ok: () => true, likes: 'Every heat you win', pay: e => e.type === 'heat' && e.won ? 200 : 0, prize: ['vest', 'stripe'], goals: [
      { text: 'Win 3 heats', need: 3, pay: 400, add: e => e.type === 'heat' && e.won ? 1 : 0 }, { text: 'Score 7.0 on one wave', need: 7, pay: 700, best: wave(f => f.marks), say: s1 }, { text: 'Win 2 stops on the tour', need: 2, pay: 1200, add: e => e.type === 'stop' && e.won ? 1 : 0 } ] },
  ];
  const brand = id => (B && B.LIST || []).find(b => b.id === id), LIST = DEALS.filter(d => brand(d.id)), deal = id => LIST.find(d => d.id === id), num = v => Number.isFinite(v) && v >= 0 ? v : 0;
  LIST.sort((a, b) => a.tier - b.tier);
  const blank = () => ({ on: '', got: {}, term: null });
  function tidy(o) {
    const b = blank(); if (!o || typeof o !== 'object') return b;
    for (const d of LIST) { const g = o.got && o.got[d.id]; if (g && typeof g === 'object') { const a = Array.isArray(g.n) ? g.n : [], p = Array.isArray(g.paid) ? g.paid : []; b.got[d.id] = { n: d.goals.map((_, i) => num(a[i])), paid: d.goals.map((_, i) => p[i] ? 1 : 0), kinds: Array.isArray(g.kinds) ? g.kinds.filter(k => /^[a-z0-9]{1,12}$/.test(k)).slice(0, 30) : [], sum: floor(num(g.sum)) }; } }
    if (typeof o.on === 'string' && b.got[o.on]) { b.on = o.on; const t = o.term; b.term = t && t.season > 0 ? { season: floor(num(t.season)), tier: floor(num(t.tier)) } : { left: t ? min(TERM, num(t.left)) : TERM }; } return b;
  }
  const done = (s, id) => !!(s.got[id] && s.got[id].paid.every(Boolean));
  const TOURS = ['Rookie Tour', 'Amateur Tour', 'Pro Tour', 'World Championship'];
  // get(): the sponsors' part of the saved progress. facts(): [records, {finished, tour}]. earn(shells) pays him; prize(k, id) hands the item over
  function create(get, facts, earn, prize) {
    const s = () => get(), where = () => { const t = facts()[1].tour; return t ? t.state : { tier: 0, top: 0, season: 1 }; }, top = () => { const t = where(); return max(t.tier, t.top || 0); };
    const open = id => { const d = deal(id); return !!d && (s().on === id || top() >= 3 || top() >= d.tier && (!!s().got[id] || d.ok(...facts()))); };
    // how long he is still tied to the one he rides for: null once he is free
    function bound() { const t = s().on && s().term, w = where(); return !t ? null : t.season ? t.season === w.season && t.tier === w.tier ? { season: true } : null : t.left > 0 ? { left: t.left } : null; }
    function sign(id) {                                               // returns what they pay for signing: once each
      if (!open(id) || bound()) return -1; const first = !s().got[id]; if (first) s().got[id] = { n: [0, 0, 0], paid: [0, 0, 0], kinds: [], sum: 0 }; s().on = id; { const w = where(); s().term = deal(id).tier ? { season: w.season, tier: w.tier } : { left: TERM }; } return first ? earn(SIGN) : 0;
    }
    // Something happened out there. Returns the lines for the card: [{text, pay}]
    function hear(e) {
      const d = deal(s().on), out = []; if (!d) return out; const g = s().got[d.id], b = brand(d.id), extra = d.pay(e); if (extra > 0) { g.sum += earn(extra); out.push({ text: `${b.name} bonus`, pay: extra, bonus: true }); }
      d.goals.forEach((q, i) => {
        if (q.add) g.n[i] = min(q.need, g.n[i] + q.add(e)); else if (q.best) g.n[i] = max(g.n[i], q.best(e) || 0); else { const k = q.kinds(e); if (k && !g.kinds.includes(k)) g.kinds.push(k); g.n[i] = min(q.need, g.kinds.length); }
        if (!g.paid[i] && g.n[i] >= q.need) { g.paid[i] = 1; g.sum += earn(q.pay); out.push({ text: `${b.name}: ${q.text}`, pay: q.pay }); if (done(s(), d.id)) out.push({ text: `${b.name} contract finished`, ...prize(...d.prize) }); }
      });
      return out;
    }
    const view = id => {
      const d = deal(id), b = brand(id), g = s().got[id], [st, c] = facts(); return { ...b, offer: d.offer, likes: d.likes, prize: d.prize, sum: g ? g.sum : 0, sign: SIGN, open: open(id), need: top() < d.tier ? TOURS[d.tier - 1] : '', long: d.tier > 0, signed: !!g, on: s().on === id, done: done(s(), id), far: d.at && !open(id) ? d.at(st, c) : null,
        goals: d.goals.map((q, i) => { const n = g ? g.n[i] : 0, say = q.say || (v => String(floor(v))); return { text: q.text, pay: q.pay, done: !!(g && g.paid[i]), part: min(1, n / q.need), now: n > 0 ? q.best ? 'Best ' + say(n) : `${floor(n)} of ${q.need}` : '' }; }) };
    };
    return { sign, hear, view, open, drop() { if (bound()) return false; s().on = ''; s().term = null; return true; }, bound, tick(dt) { const t = s().term; if (s().on && t && t.left > 0) t.left = max(0, t.left - dt); }, get on() { return s().on; }, list: () => LIST.map(d => view(d.id)), done: id => done(s(), id) };
  }
  // what can only be had by finishing a contract
  const PRIZES = {}; for (const d of LIST) (PRIZES[d.prize[0]] = PRIZES[d.prize[0]] || {})[d.prize[1]] = { how: `Finish the ${brand(d.id).name} contract`, short: brand(d.id).name + ' contract', by: d.id };
  const API = { create, tidy, blank, done, LIST, PRIZES, SIGN, TERM };
  if (nd) module.exports = API; else (root.Foil = root.Foil || {}).sponsors = API;
})(typeof window !== 'undefined' ? window : globalThis);
