// How he is doing in the water after a fall: 1 is fresh, 0 and he blacks out. No drawing.
// Every broken wave that lands on him takes some, a bigger one far more, and each one in a row more than the last. Waiting costs a little too, more in big surf.
// create() -> { v, waves, out, low, fall(H), wave(H, seconds), step(dt, big, o), rest(dt), reset() }
(function (root) {
  const { max, min } = Math, LOW = 0.35;
  // what a wave this high (metres) takes in all, spread over the time it holds him under
  const cost = H => 0.035 + 0.026 * max(0, H);
  const HARD = { easy: 0.7, medium: 1, hard: 1.25 };      // the difficulty he picked
  function create() {
    let due = 0, rate = 0;
    const s = {
      v: 1, waves: 0, out: false, LOW, get low() { return s.v < LOW; },
      reset() { s.v = 1; s.waves = 0; s.out = false; due = rate = 0; },
      fall(H) { s.waves = 0; due = 0.02 + 0.006 * max(0, H); rate = due / 0.6; },      // the fall itself: a knock, no more
      wave(H, secs) { const c = cost(H) * (1 + 0.12 * s.waves++); due += c; rate = due / max(1, secs); },
      // big: how high the waves are out there. o.level; o.floor: he cannot go below this, for the tutorial and while a card is up; o.slow: share of the usual
      step(dt, big, o) {
        o = o || {}; if (s.out) return s; const k = (HARD[o.level] || 1) * (o.slow === undefined ? 1 : o.slow), hit = min(due, rate * dt); due -= hit;
        const floor = o.floor || 0, to = s.v - (hit + (0.0012 + 0.0004 * big) * dt) * k; s.v = max(min(s.v, floor), to); if (s.v <= 0) { s.v = 0; s.out = true; } return s;
      },
      // on the sled, on the rope, on a wave: he gets his breath back
      rest(dt) { if (!s.out) { due = s.waves = 0; s.v = min(1, s.v + 0.05 * dt); } return s; },
    };
    return s;
  }
  const API = { create, cost, LOW };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).health = API;
})(typeof window !== 'undefined' ? window : globalThis);
