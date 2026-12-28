// Tricks and what they are worth. Watches a ride, names each move, and adds it up. No drawing, no sound: read .events.
// A turn earns for as long as it is held, faster the further he leans and the faster he goes. Moves done one after another make a line:
// each new one raises the multiplier, and the line is banked when he stops linking. Fall off and the line only counts at x1.
(function (root) {
  const P = typeof module !== 'undefined' ? require('../physics.js') : root.Phys;
  const { abs, max, min, sign, sin, exp, PI, round } = Math, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  // base: for doing it at all; rate: points a second for a full lean at a good speed
  const TRICKS = {
    bottom: { name: 'Bottom turn', base: 60, rate: 170, how: 'Low on the wave, lean and swing back up along it.' },
    top: { name: 'Top turn', base: 80, rate: 210, how: 'High on the wave, lean the other way and drop back down the face.' },
    snap: { name: 'Snap', base: 260, rate: 260, how: 'A quick, hard top turn right under the crest.' },
    cutback: { name: 'Cutback', base: 300, rate: 280, how: 'Out ahead of the foam, keep a top turn going until you point back at it.' },
    roundhouse: { name: 'Roundhouse cutback', base: 700, rate: 300, how: 'Straight after a cutback, turn all the way back down the line.' },
    tip: { name: 'Tip-out carve', base: 250, rate: 420, how: 'Ride high and lean hard, so the wingtip slices out of the water.' },
    barrel: { name: 'Barrel', base: 500, rate: 520, how: 'Tuck in just behind the falling lip on a big, hollow wave. Longer and deeper pays more.' },
    air: { name: 'Straight air', base: 450, rate: 520, how: 'Get past the jump mark, then pull a little way back and let go of the pull in the air.' },
    spin: { name: 'Air 360', base: 1300, rate: 700, how: 'Jump out of a turn. The turn carries on into a flat spin.' },
    backflip: { name: 'Backflip', base: 1600, rate: 800, how: 'Get past the jump mark, then pull straight back, hard.' },
  };
  // On the jet ski, with nobody on the rope
  const JET = {
    jump: { name: 'Jump', base: 100, rate: 260, how: 'Leave a wave with speed and come down level.' },
    roll: { name: 'Barrel roll', base: 1100, rate: 500, how: 'Take the wave at a slant, so one side is high, and pull back.' },
    spin: { name: 'Flat 360', base: 1200, rate: 500, how: 'Be turning as you leave the wave and pull back, or hold Left or Right in the air.' },
    flip: { name: 'Backflip', base: 1300, rate: 700, how: 'Straight up the face, nose high, and pull back.' },
    front: { name: 'Front flip', base: 1500, rate: 700, how: 'Let go of the gas as you leave, then hold Up in the air.' },
    cork: { name: 'Corkscrew', base: 1700, rate: 700, how: 'A bit of a turn or a slant on the way up, and pull back.' },
    flip2: { name: 'Double backflip', base: 4200, rate: 900, how: 'Off a big one, keep pulling back all the way round.' },
    spin2: { name: 'Flat 720', base: 3000, rate: 600, how: '' },
    front2: { name: 'Double front flip', base: 4600, rate: 900, how: '' },
    flip3: { name: 'Triple backflip', base: 9000, rate: 900, how: '' },
  };
  const IDS = Object.keys(TRICKS), AIRS = ['air', 'spin', 'backflip'], TURNS = ['bottom', 'top', 'snap', 'cutback', 'roundhouse', 'tip'];
  const LINK = 2.8, TOP = 8, STALE = [1, 0.8, 0.65, 0.5, 0.4];       // seconds to start the next move; highest multiplier; the same move again is worth less
  const SAFE = ['Rode it all the way', 'Ran out of speed', 'Ran out of water at the beach'];      // endings that are not a fall
  const STREAK = { need: 1500, step: 0.1, top: 5 };                  // waves in a row worth this many points: +10% each, up to +50%
  // Marks out of ten, the way judges give them
  const marks = pts => round(100 * (1 - exp(-pts / 6000))) / 10;

  function create() {
    let turn = null, air = null, tube = null, last = null, w = 0, psi = null, quiet = 0, cut = -9, wasRide = false;
    const s = {
      link: LINK,       on: false, t: 0, ride: 0, line: null, live: null, events: [], done: {}, count: 0, best: null, bestLine: 0, topMult: 1, longest: 0, air: 0, high: 0, tube: 0, streak: 0, final: null,
      facts: () => ({ time: s.time, turns: s.turns || 0, linked: s.linked, longest: s.longest, mult: s.topMult, bestLine: s.bestLine, pts: s.ride, air: s.air, tube: s.tube, done: s.done }),      // the ride so far, for the goals
      reset() { s.streak = 0; s.on = wasRide = false; s.link = LINK; s.final = null; clear(); }, update,
    };
    function clear() { turn = air = tube = last = psi = null; w = quiet = 0; cut = -9; Object.assign(s, { t: 0, time: 0, ride: 0, line: null, live: null, done: {}, count: 0, best: null, bestLine: 0, topMult: 1, longest: 0, air: 0, high: 0, tube: 0, turns: 0, linked: 0 }); }

    function add(id, pts, o) {
      const L = s.line || (s.line = { sum: 0, mult: 1, n: 0, t: s.link, list: [], seen: {} }), n = L.seen[id] || 0; pts = round(pts * STALE[min(n, STALE.length - 1)] / 10) * 10;
      if (L.n && L.list[L.list.length - 1].id !== id) L.mult = min(TOP, L.mult + 0.5);
      L.seen[id] = n + 1; L.n++; L.sum += pts; L.t = s.link; const m = { id, name: (s.ski ? JET : TRICKS)[id].name, pts, clean: !!(o && o.clean) }; L.list.push(m); if (L.list.length > 24) L.list.shift();
      s.linked = max(s.linked, L.n); s.count++; s.done[id] = (s.done[id] || 0) + 1; s.topMult = max(s.topMult, L.mult); if (!s.best || pts > s.best.pts) s.best = m; if (TURNS.includes(id) && id !== 'tip') s.turns++;
      s.events.push({ type: 'trick', id, name: m.name, pts, mult: L.mult, n: L.n, clean: m.clean });
    }
    // a cutback that swings all the way back becomes one bigger move
    function grow(id, pts) { const L = s.line, m = L && L.list[L.list.length - 1]; if (!m || m.id !== 'cutback') return add(id, pts); s.done.cutback--; if (!s.done.cutback) delete s.done.cutback; s.count--; s.turns--; L.sum -= m.pts; L.n--; L.seen.cutback--; L.list.pop(); const keep = L.mult; add(id, pts + m.pts); L.mult = max(keep, L.mult); }
    function bank(full) {
      const L = s.line; if (!L) return; const pts = round(L.sum * (full ? L.mult : 1)); s.ride += pts; s.bestLine = max(s.bestLine, pts); s.events.push({ type: full ? 'bank' : 'lost', pts, sum: L.sum, mult: L.mult, n: L.n }); s.line = null;
    }

    // Just the ski: a trick is worth more the longer it stays up. The next wave is a while away, so the line waits for it.
    const jetId = (id, n) => n > 1 && JET[id + n] ? id + n : id, whirl = f => Math.abs(f.tw) > 0.8 && Math.abs(f.tf) > 0.8 ? jetId('cork') : Math.abs(f.tf) > Math.abs(f.tw) ? jetId(f.tf > 0 ? 'flip' : 'front', round(Math.abs(f.tf) / 2 / PI)) : jetId('spin', round(Math.abs(f.tw) / 2 / PI));
    const jetPts = (id, t, top) => JET[id].base + JET[id].rate * t + 60 * max(0, top - 1);
    function jet(g, dt) {
      const k = g.ski; if (!s.on) { if (s.final) return s; clear(); s.on = s.ski = true; s.link = 1.8 * P.W.L / P.W.C; } s.t += dt; s.time = g.over; s.live = null;
      if (k.trick) { const A = k.trick, id = jetId(A.id, A.turns); s.live = { id, name: JET[id].name, pts: jetPts(id, A.t, A.top) }; } else if (k.fly && Math.max(Math.abs(k.fly.tw), Math.abs(k.fly.tf)) > 0.8) { const id = whirl(k.fly); s.live = { id, name: JET[id].name, pts: jetPts(id, k.leapt, k.leapTop) }; } else if (k.leapt > 0.75) s.live = { id: 'jump', name: JET.jump.name, pts: jetPts('jump', k.leapt, k.leapTop) };
      if (k.did) { const d = k.did, id = jetId(d.id, d.turns); k.did = null; s.air = max(s.air, d.t); s.high = max(s.high, d.top); add(id, jetPts(id, d.t, d.top) * (d.clean && d.turns ? 1.25 : 1), { clean: d.clean && d.turns > 0 }); }
      if (k.flip) { s.live = null; bank(false); s.final = { pts: round(s.ride / 10) * 10, count: s.count, best: s.best, bestLine: s.bestLine, mult: s.topMult, air: s.air, high: s.high, time: g.over, fast: g.fast || 0 }; s.on = false; s.events.push({ type: 'over', final: s.final }); }
      else if (s.line && !s.live) { s.line.t -= dt; if (s.line.t <= 0) bank(true); }
      return s;
    }

    const worth = (T, u) => TRICKS[T].base + TRICKS[T].rate * u;
    // which turn this is so far: towards the open face is a bottom turn; back down is a top turn; right round to the foam is a cutback
    function name(q) {
      const h = q.h0 + q.dh;
      if (q.dh > 0) return s.t - cut < 3.4 && q.h0 < -0.05 && q.dh > 0.6 ? 'roundhouse' : 'bottom';
      if (h < -0.22 && q.h0 > 0.08 && q.dh < -0.6) return 'cutback';
      return q.t > 0.25 && abs(q.dh) / q.t > 0.92 && q.up < 0.42 && abs(q.dh) > 0.5 ? 'snap' : 'top';
    }
    const counts = q => abs(q.dh) > 0.34 && q.t > 0.32 && q.peak > 0.24;
    function endTurn() {
      const q = turn; turn = null; if (!q || !counts(q)) return; const id = name(q), pts = worth(id, q.u); s.longest = max(s.longest, q.t);
      if (id === 'roundhouse') { cut = -9; grow(id, pts); } else { add(id, pts); if (id === 'cutback') cut = s.t; }
      if (q.tip > 0.35) add('tip', worth('tip', q.tip));
    }

    function update(g, dt) {
      const r = g.rider, ride = g.mode === 'ride'; if (!(dt > 0)) return s; if (g.mode === 'solo') return jet(g, dt); g.ski.did = null; s.ski = false;
      if (ride && !wasRide) { clear(); s.on = true; s.final = null; }
      if (!ride) { if (wasRide) finish(g); wasRide = false; return s; }
      wasRide = true; s.t += dt; s.time = g.rideT; s.live = null;
      const W = P.W, p = P.parts(r.x, r.z, g.t), side = sign(r.x - P.OFF[p.id]) || -1;
      if (r.air) {
        endTurn(); if (!air) { air = { t: 0, k: abs(r.air.k[1]), spun: r.air.spun }; s.events.push({ type: 'up' }); } air.t = r.air.t; air.top = r.air.top; psi = null;
        const id = !air.spun ? 'air' : air.k > 0.66 ? 'spin' : 'backflip'; air.id = id; air.pts = worth(id, air.t) + 130 * max(0, air.top - 0.6); s.live = { id, name: TRICKS[id].name, pts: air.pts };
      } else if (air) { if (r.land) { s.air = max(s.air, air.t); s.high = max(s.high, air.top); const clean = !!(g.landed && g.landed.clean); add(air.id, air.pts * (clean ? 1.25 : 1), { clean }); air = null; } else if (!r.fall) air = null; }

      if (g.inTube) { endTurn(); tube = tube || { u: 0 }; tube.t = g.tubeNow; tube.u += dt * (0.6 + 0.8 * (g.tubeDeep || 0)) * (1 + 0.25 * g.tubeNow); if (tube.t > 0.5) s.live = { id: 'barrel', name: 'Barrel', pts: worth('barrel', tube.u) }; }
      else if (tube) { if (tube.t > 0.7) { s.tube = max(s.tube, tube.t); add('barrel', worth('barrel', tube.u)); } tube = null; }

      if (!r.air && !r.fall && !g.inTube) {
        if (psi === null || r.land) { psi = r.psi; w = 0; }
        const d = wrap(r.psi - psi); psi = r.psi; w += (d / dt - w) * min(1, dt / 0.10);
        const lean = abs(sin(r.ph)), on = abs(w) > 0.24 && lean > 0.15 && r.wet < 0.4 && !r.land, sg = sign(w);
        if (turn && (!on || sg !== turn.sg)) { quiet += dt; if (quiet > 0.16 || sg !== turn.sg && abs(w) > 0.3) { endTurn(); quiet = 0; } } else quiet = 0;
        if (on && !turn) turn = { sg, side, t: 0, dh: 0, h0: side * wrap(r.psi), u: 0, peak: 0, tip: 0, up: p.w > 0 ? p.s / p.w : 1 };
        if (turn && on) {
          const q = turn, fast = P.clamp(r.V / (8.2 * W.SPEED), 0.5, 1.5); q.t += dt; q.dh += q.side * d; q.peak = max(q.peak, lean);
          q.u += dt * Math.pow(min(1, lean / 0.62), 1.25) * fast * (1 + 0.45 * q.t);
          if (P.F.SPAN / 2 * lean > r.dep + 0.05 && r.dep > 0.02 && lean > 0.4) q.tip += dt;
          if (counts(q)) { const id = name(q); s.live = { id, name: TRICKS[id].name, pts: worth(id, q.u), tip: q.tip > 0.35 }; }
        }
      }
      // the line stays open while something is going on
      if (s.line) { if (!s.live && !r.air) { s.line.t -= dt; if (s.line.t <= 0) bank(true); } }
      return s;
    }
    function finish(g) {
      const safe = SAFE.includes(g.why); if (safe) endTurn(); s.live = null; turn = air = tube = null; bank(safe);
      const plus = min(STREAK.top, s.streak) * STREAK.step, pts = round(s.ride * (1 + plus) / 10) * 10, kept = s.streak; s.streak = pts >= STREAK.need ? s.streak + 1 : 0;
      s.final = { pts, raw: s.ride, plus, streak: s.streak, before: kept, marks: marks(pts), time: g.rideT, safe, done: { ...s.done }, count: s.count, turns: s.turns || 0, linked: s.linked, best: s.best, bestLine: s.bestLine, mult: s.topMult, longest: s.longest, air: s.air, high: s.high, tube: s.tube, fast: g.fast || 0 };
      s.on = false; s.events.push({ type: 'end', final: s.final });
    }
    return s;
  }
  const API = { create, TRICKS, JET, IDS, AIRS, TURNS, LINK, STREAK, marks };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).tricks = API;
})(typeof window !== 'undefined' ? window : globalThis);
