// The tutorial: one control at a time, in the order he needs them. It watches what is done and moves on by itself.
// create() -> { update(c, dt) -> {n, of, title, text, key, good} , finished, skip() }. c: {g, input, tricks, view, level}
(function (root) {
  const P = typeof module !== 'undefined' ? require('../physics.js') : root.Phys, mph = v => Math.round(v * P.MPH);
  const touch = () => typeof document !== 'undefined' && !!document.querySelector('.touch');
  // when: which part of the game it belongs to. test(c, m, dt): done? m is a scratch pad kept for that lesson
  const LESSONS = [
    { id: 'gas', when: 'tow', title: 'Give it some gas', key: '\u2191', text: () => 'Hold \u2191 and build speed slowly. Too much too soon yanks him off the rope. \u2193 slows down.', touch: 'Hold More gas and build speed slowly. Too much too soon yanks him off the rope.', test: (c, m, dt) => (m.t = (m.t || 0) + (c.g.ski.V > 3 ? dt : 0)) > 0.8 },
    { id: 'steer', when: 'tow', title: 'Steer the ski', key: '\u2190 \u2192', text: () => 'Turn a little left, then a little right. Long, wide turns keep him on the rope.', touch: 'Turn a little left, then a little right, with the two arrows.', test: (c, m, dt) => { const s = c.input.steer + (c.input.touchSteer || 0); if (s < -0.2) m.l = (m.l || 0) + dt; if (s > 0.2) m.r = (m.r || 0) + dt; return m.l > 0.25 && m.r > 0.25; } },
    { id: 'fly', when: 'tow', title: 'Get him flying', key: '\u2191', text: () => `Bring him up to about ${mph(P.BAND[0]) + 2} mph and hold it. He lifts onto the foil by himself. Stay between the two marks on the Speed bar.`, test: (c, m, dt) => (m.t = c.g.up ? (m.t || 0) + dt : 0) > 1.2 },
    { id: 'view', when: 'tow', title: 'Change the view', key: 'V', text: () => 'Press V to swap between third person, first person and the drone. Pick the one you like.', skipTouch: true, test: (c, m) => { if (m.v === undefined) m.v = c.view; return c.view !== m.v; } },
    { id: 'find', when: 'tow', title: 'Find the wave', text: () => 'Look at the map. The beach is at the top and the pale patch is the reef, where waves break. Head for the outer tip of the reef and let a wave come up behind you.', test: (c, m, dt) => { const r = c.g.rider, p = P.parts(r.x, r.z, c.g.t), K = P.W.k; return (m.t = c.g.up && p.s > 1 && p.s < 16 * K && p.zp > -190 * K && p.zp < 90 * K ? (m.t || 0) + dt : 0) > 0.4; } },
    { id: 'go', when: 'tow', title: 'Let go of the rope', key: 'Space', text: () => 'Match the wave\u2019s speed. When the Wave push bar passes the glide mark and the map lights up, press Space.', touch: 'Match the wave\u2019s speed. When the map lights up, tap Let go.', test: () => false },
    { id: 'balance', when: 'ride', title: 'You are riding', key: 'Trackpad', text: () => 'One finger does everything. The middle is level. Slide forward if he climbs too high, back if he sinks. Tiny moves.', touch: 'One finger does everything. The middle is level. Slide up if he climbs too high, down if he sinks.', test: c => c.g.rideT > 4 },
    { id: 'turnA', when: 'ride', title: 'Bottom turn', text: c => `Slide halfway ${c.out} and hold it. He swings along the wave, away from the foam. The longer and deeper the turn, the more it scores.`, test: c => c.has('bottom', 'roundhouse') },
    { id: 'turnB', when: 'ride', title: 'Top turn', text: c => `Now slide ${c.back} and hold it, to drop back down the face. Bottom, top, bottom, top is how you stay on the wave.`, test: c => c.has('top', 'snap', 'cutback', 'roundhouse') },
    { id: 'pump', when: 'ride', title: 'Pump', key: 'Space', text: () => 'Press Space to push down and spring up. It gives a burst of speed when the wave goes soft, and tires him out.', touch: 'Tap Pump for a burst of speed when the wave goes soft. It tires him out.', test: c => c.g.pumpT >= 0 },
    { id: 'link', when: 'ride', title: 'Link your turns', text: () => 'Start the next move before the timer runs out. Every different move adds to the multiplier. Glide out to bank it: if you fall, the line only counts once.', test: c => !!c.tricks.line && c.tricks.line.n >= 2 },
    { id: 'exit', when: 'ride', title: 'Pull out', tries: 3, text: c => `Finish every wave on purpose. Climb and ride out over the back of it, or steer ${c.out} onto the soft shoulder and hold it straight until the bar fills. Once you are over the back, a breach or a touchdown costs nothing. Fall on the face and the wave never scores more than 3.`, test: () => false },
    { id: 'jump', when: 'ride', title: 'Jump', tries: 2, text: () => 'Drop down the face until your speed is past the jump mark, then pull your finger all the way back. In the air, follow the ring on the pad to come down level.', test: c => !!c.g.rider.air },
    { id: 'swap', when: 'down', title: 'He is in the water', key: 'Space', text: () => 'Every ride ends like this. Press Space to take the ski and go and get him.', touch: 'Every ride ends like this. Tap Pick him up to take the ski.', test: () => false },
    { id: 'fetch', when: 'fetch', title: 'Go and get him', key: '\u2191 \u2190 \u2192', text: () => 'Drive over, then slow right down and pull up beside him. Hit whitewater nose first: if the ski flips, the run is over.', test: () => false },
    { id: 'out', when: 'carry', title: 'Take him back out', text: () => 'Go round the end of the reef, where the waves are not breaking, and out past the first line of the break.', test: c => !!c.g.canDrop },
    { id: 'drop', when: 'carry', title: 'Drop him in', key: 'Space', text: () => 'You are outside. Press Space and he slides off with the rope, ready for the next wave.', touch: 'You are outside. Tap Drop him and he slides off with the rope.', test: () => false },
  ];
  const BY = { tow: 'tow', ride: 'ride', down: 'down' };

  function create() {
    const list = LESSONS.filter(l => !(l.skipTouch && touch())), done = {}, pad = {}, seen = {}; let was = null, rides = 0, good = 0, goodText = '', landed = {};
    const api = { finished: false, update, done, get count() { return list.filter(l => done[l.id]).length; } };
    const tick = l => { if (done[l.id]) return; done[l.id] = true; good = 1.1; goodText = l.title; };
    function update(c, dt) {
      const g = c.g, now = g.mode === 'rescue' ? g.phase : BY[g.mode] || g.mode; c.has = (...ids) => ids.some(i => landed[i]);
      for (const i in c.tricks.done) landed[i] = true;
      { const r = g.rider, p = P.parts(r.x, r.z, g.t), side = !P.W.both ? -1 : Math.sign(r.x - P.OFF[p.id]) || -1; c.out = side < 0 ? 'right' : 'left'; c.back = side < 0 ? 'left' : 'right'; }
      if (now !== was) {                                               // some lessons are the move from one part of the game to the next
        const by = id => tick(LESSONS.find(l => l.id === id));
        if (was === 'tow' && now === 'ride') { by('go'); by('find'); } if (was === 'down' && (now === 'fetch' || now === 'carry')) by('swap'); if (now === 'carry') by('fetch'); if (was === 'carry' && now === 'tow') { by('out'); by('drop'); }
        if (was === 'ride') { rides++; if (P.made(g.why)) by('exit'); for (const l of list) if (l.tries && seen[l.id] && rides - seen[l.id] + 1 >= l.tries) done[l.id] = true; }      // these are hard: a few goes is enough to move on
        was = now;
      }
      good = Math.max(0, good - dt);
      let cur = null; for (const l of list) if (l.when === now && !done[l.id]) { cur = l; break; }
      if (cur && l0(cur, c, dt)) { tick(cur); cur = null; }
      if (cur && cur.tries && !seen[cur.id]) seen[cur.id] = rides + 1;
      api.finished = list.every(l => done[l.id]);
      if (good > 0) return { n: api.count, of: list.length, title: goodText, text: '', good: true };
      if (api.finished) return null;
      if (!cur) { const more = list.find(l => !done[l.id]); return { n: api.count, of: list.length, title: now === 'tow' ? 'Catch the next one' : now === 'ride' ? 'Keep riding' : now === 'down' ? 'Pick him up again' : now === 'fetch' ? 'Drive to him' : 'Out past the break', text: now === 'tow' ? `Same again: get him flying, line up with a wave and let go. Still to learn: ${more.title.toLowerCase()}.` : '' }; }
      return { n: api.count, of: list.length, title: cur.title, text: touch() && cur.touch ? cur.touch : cur.text(c), key: touch() ? '' : cur.key };
    }
    const l0 = (l, c, dt) => l.test(c, pad[l.id] || (pad[l.id] = {}), dt);
    return api;
  }
  const API = { create, LESSONS };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).tutorial = API;
})(typeof window !== 'undefined' ? window : globalThis);
