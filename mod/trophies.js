// Records and trophies: his bests over every ride, and what they are worth. The page that shows them is in mod/honours.js.
(function (root) {
  const { max, floor } = Math, MPH = 2.237, SPOTS = ['napali', 'peahi', 'nazare'], TEN = ['bottom', 'top', 'snap', 'cutback', 'roundhouse', 'tip', 'barrel', 'air', 'spin', 'backflip'];
  const JUDGE = 2;      // goes up when waves are judged a new way: old scores no longer compare, so those records start again
  const NUMS = ['waves', 'marks', 'pts', 'total', 'long', 'fast', 'tube', 'air', 'mult', 'heats', 'duels', 'stops', 'titles', 'worlds', 'late', 'days', 'runs'];
  const blank = () => { const o = { foil: {}, ski: {}, spots: {}, judge: JUDGE }; for (const k of NUMS) o[k] = 0; return o; };
  function tidy(o, save) {
    const b = blank(), ok = v => Number.isFinite(v) && v >= 0; if (o && typeof o === 'object') { for (const k of NUMS) if (ok(o[k])) b[k] = o[k]; for (const g of ['foil', 'ski', 'spots']) for (const k in o[g] || {}) if (/^[a-z0-9]{1,12}$/.test(k) && ok(o[g][k])) b[g][k] = o[g][k]; }
    if (!o || o.judge !== JUDGE) b.marks = b.total = 0; if (!o || typeof o !== 'object') { b.waves = save.waves; b.pts = save.best; b.foil = { ...save.tricks }; }      // progress from before there were records
    return b;
  }
  const kinds = o => Object.keys(o).filter(k => k !== 'jump' && o[k] > 0).length;
  // ok(stats, more), at(stats): how far along, as [now, goal]
  const LIST = [
    { id: 'five', name: 'Judges awake', how: 'Score 5.0 or better on a wave', pay: 150, marks: true, ok: s => s.marks >= 5, at: s => [s.marks, 5] },
    { id: 'eight', name: 'Excellent', how: 'Score 8.0 or better on a wave', pay: 400, marks: true, ok: s => s.marks >= 8, at: s => [s.marks, 8] },
    { id: 'nine', name: 'Almost perfect', how: 'Score 9.0 or better on a wave', pay: 1500, marks: true, ok: s => s.marks >= 9, at: s => [s.marks, 9] },
    { id: 'minute', name: 'The long way in', how: 'Stay on one wave for a minute', pay: 250, ok: s => s.long >= 60, at: s => [s.long, 60] },
    { id: 'fast', name: 'Hold on', how: 'Reach 40 mph on the foil', pay: 250, ok: s => s.fast * MPH >= 40, at: s => [s.fast * MPH, 40] },
    { id: 'mult', name: 'In the flow', how: 'Reach a \u00d76 multiplier on the foil', pay: 350, ok: s => s.mult >= 6, at: s => [s.mult, 6] },
    { id: 'air', name: 'Hang time', how: 'Stay in the air for 1.8 seconds on the foil', pay: 300, ok: s => s.air >= 1.8, at: s => [s.air, 1.8] },
    { id: 'back', name: 'Upside down', how: 'Land a backflip on the foil', pay: 400, ok: s => s.foil.backflip > 0 },
    { id: 'tube', name: 'The green room', how: 'Spend 1.5 seconds inside a barrel', pay: 400, ok: s => s.tube >= 1.5, at: s => [s.tube, 1.5] },
    { id: 'ten', name: 'The full book', how: 'Land all ten foil tricks', pay: 800, ok: s => TEN.every(k => s.foil[k] > 0), at: s => [TEN.filter(k => s.foil[k] > 0).length, 10] },
    { id: 'ski', name: 'Not in the manual', how: 'Land three different tricks on the ski', pay: 300, ok: s => kinds(s.ski) >= 3, at: s => [kinds(s.ski), 3] },
    { id: 'double', name: 'Twice around', how: 'Land a 720 or a double backflip on the ski', pay: 600, ok: s => ['flip2', 'spin2', 'spin3', 'spin4', 'front2', 'flip3'].some(k => s.ski[k] > 0) },
    { id: 'spots', name: 'Three coasts', how: 'Stay on a wave for 30 seconds at every spot', pay: 300, ok: s => SPOTS.every(k => s.spots[k] >= 30), at: s => [SPOTS.filter(k => s.spots[k] >= 30).length, 3] },
    { id: 'fifty', name: 'Salt in the ears', how: 'Ride 50 waves', pay: 300, ok: s => s.waves >= 50, at: s => [s.waves, 50] },
    { id: 'lots', name: 'Local', how: 'Ride 250 waves', pay: 1000, ok: s => s.waves >= 250, at: s => [s.waves, 250] },
    { id: 'days', name: 'Every morning', how: 'Do today\u2019s challenge three days in a row', pay: 400, ok: s => s.days >= 3, at: s => [s.days, 3] },
    { id: 'heat', name: 'First in', how: 'Win a heat on tour', pay: 250, ok: s => s.heats > 0 },
    { id: 'late', name: 'Last wave', how: 'Come from behind on the last wave to win a heat', pay: 400, ok: s => s.late > 0 },
    { id: 'stop', name: 'On the podium', how: 'Win a stop on the tour', pay: 500, ok: s => s.stops > 0 },
    { id: 'title', name: 'Champion', how: 'Win a season', pay: 1000, ok: s => s.titles > 0 },
    { id: 'story', name: 'Breakfast is on them', how: 'Finish the campaign', pay: 1000, ok: (s, m) => m.campaign },
    { id: 'world', name: 'Champion of the world', how: 'Win the World Championship', pay: 3000, ok: s => s.worlds > 0 },
  ];
  function heat(s, x) { s.total = max(s.total, x.total || 0); if (x.late) s.late++; if (x.won) s.duels++; }
  // one foil ride
  function ride(s, f, spot) {
    s.waves++; s.marks = max(s.marks, f.marks || 0); s.pts = max(s.pts, f.pts || 0); s.long = max(s.long, floor(f.time || 0)); s.fast = max(s.fast, f.fast || 0); s.tube = max(s.tube, f.tube || 0); s.air = max(s.air, f.air || 0); s.mult = max(s.mult, f.mult || 0); s.spots[spot] = max(s.spots[spot] || 0, floor(f.time || 0));
    for (const k in f.done || {}) s.foil[k] = (s.foil[k] || 0) + f.done[k];
  }
  function jet(s, id) { s.ski[id] = (s.ski[id] || 0) + 1; }
  const API = { LIST, JUDGE, blank, tidy, ride, heat, jet, kinds, TEN, MPH };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).trophies = API;
})(typeof window !== 'undefined' ? window : globalThis);
