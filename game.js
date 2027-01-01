// Ties it together: fixed-step physics, input, drawing, sound, screens.
// The page shows itself first; the sky, the hills and the sea are then worked out in one go.
(function (begin) { requestAnimationFrame(() => setTimeout(() => { begin(); const l = document.getElementById('loading'); if (l) l.remove(); }, 30)); })(function () {
  const $ = id => document.getElementById(id), P = window.Phys, F = window.Foil, DT = 1 / 240;
  const canvas = $('sea'), ui = $('ui'), clamp = P.clamp;
  const store = { get(k, d) { try { return localStorage.getItem('towfoil.' + k) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('towfoil.' + k, v); } catch (e) { } } };
  let shortRides = 0, level = 'medium', muted = store.get('mute', '0') === '1';      // always opens on Medium
  const opt = { stance: store.get('stance', 'regular'), camera: store.get('camera', 'third'), feel: store.get('feel', 'normal'), graphics: store.get('graphics', 'auto'), light: store.get('light', 'day'), bars: store.get('bars', '1') === '1', shake: store.get('shake', '1') === '1', music: store.get('music', '0') === '1' };
  if (store.get('gfx', '') !== '2') { store.set('gfx', '2'); if (opt.graphics === 'fast') { opt.graphics = 'auto'; store.set('graphics', 'auto'); } }      // Fast used to mean blurry
  let g, playing = false, paused = false, acc = 0, last = 0, tumble = null, tumT = 0, lastMode = 'tow', wasUp = false, releaseReq = false, err = null, auto = F.auto.create(), bot = false;
  const WIND = [0.4, 0, -2.2];
  const ctl = { gas: 0, steer: 0, fwd: 0, lean: 0, release: false, pump: false }; let pumpReq = false;

  // The campaign: its progress, the tricks he does, this run of a mission, and the tutorial while it lasts
  let campaign = false, run = null, lesson = null, wantLevel = null, result = null, flight = null, seen = 0, brandPay = [], fresher = [], sheet = [], ended = null, after = null; const R = F.rivals;
  let solo = store.get('solo', '0') === '1', today = false; const alone = () => campaign ? playing ? !!(run && run.m.solo) : !!(lobby && lobby.solo) : solo, onJet = m => m === 'rescue' || m === 'solo';      // free play with nobody on the rope
  const career = F.campaign.create(store, () => { seen = career.earned; if (lobby && !playing) { lobby.mission = career.next(); if (campaign && !inLocker) { useKit(mine(career.kit(lobby.spot))); toSpot(lobby.spot); } } }), tricks = F.tricks.create(); let lobby = null;
  const screens = F.screens.create(ui, {
    start: play, restart, rescue, home() { goHome(); }, next() { skipOut(); },
    locker() { openPage(locker); }, riders() { openPage(riders); }, settings() { openSettings(); }, spot(id) { toSpot(id); },
    spots: F.spots.IDS.map(id => { const s = P.SPOTS[id], L = F.spots.LOOKS[id], ft = a => Math.round(a * (s.H0 + s.H1) * 3.281); return { id, name: L.name, note: L.note, size: `${ft(s.low)} to ${ft(s.high)} ft` }; }),
  });
  const audio = F.audio.create(); audio.setMuted(muted); audio.setMusic(opt.music);
  for (const n of ['pointerdown', 'keydown']) addEventListener(n, () => audio.start(), true);      // a browser only lets sound begin on a click or a key, so the first one anywhere wakes it
  addEventListener('click', e => { if (e.target.closest && e.target.closest('#ui button')) audio.event('tap'); }, true);
  { const show = screens.showDown; screens.showDown = (...a) => { const c = a[4], n = c && c.got ? c.got.filter(q => /\+\d/.test(q)).length : 0; if (n) audio.event('shells', 3 + 2 * n); return show(...a); }; }      // pay on a card is heard as well as seen
  F.spots.light = opt.light; P.setSpot(store.get('spot', 'napali')); screens.setSpot(P.W.id);
  let E; try { E = F.engine.create(canvas); } catch (e) { console.error(e); screens.showError(String(e.message || e)); return; }

  canvas.addEventListener('webglcontextlost', () => { paused = true; screens.showError('The graphics were reset. Reload to carry on.'); });
  const input = F.input.create(canvas, {
    release() { if (playing && !paused && g.mode === 'tow') releaseReq = true; }, rescue() { rescue(); }, drop() { if (playing && !paused) releaseReq = true; }, restart() { if (playing) restart(); }, home() { goHome(); }, next() { skipOut(); },
    view() { const L = ['third', 'first', 'drone']; if (playing) setOpt('camera', L[(L.indexOf(opt.camera) + 1) % 3]); }, mute() { screensMute(!muted); }, assist() { const L = Object.keys(P.LEVELS); setMode(L[(L.indexOf(level) + 1) % L.length]); }, pump() { pumpReq = true; }, pause() { if (playing) { setPaused(!paused); if (paused) input.unlock(); else if (g.mode === 'ride') { input.centre(); input.lock(); } } },
  });
  let flying = false, kick = 0, kickT = 9; const calmView = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
  const setPaused = b => { paused = b; $('paused').hidden = !b; };
  const screensMute = b => { muted = b; store.set('mute', b ? 1 : 0); audio.setMuted(b); };
  // The mode helps the foiler, never the ski. It can be changed at any moment.
  const setMode = m => { if (lesson) { wantLevel = m; return; } level = m; if (g) P.setLevel(g, m); if (lobby && !playing) lobby.render(); };      // the tutorial is always on Easy; the choice comes back after it
  const FEEL = { slow: 330, normal: 230, fast: 150 };
  function setOpt(k, v) {
    if (k === 'mode') return setMode(v); if (k === 'sound') return screensMute(!v);
    opt[k] = v; store.set(k, typeof v === 'boolean' ? (v ? 1 : 0) : v);
    if (k === 'light') { if (F.spots.light !== v) { F.spots.light = v; E.setSpot(); useKit(kit); } }
    else if (k === 'camera') cam.view(v); else if (k === 'feel') input.range = FEEL[v] || 230; else if (k === 'graphics') Q.set(v); else if (k === 'bars') showBars(); else if (k === 'music') audio.setMusic(v);
  }
  // What he did on the last wave, and the longest ride so far at each spot
  const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'), record = id => +store.get('best.' + id, 0) || 0;
  const showBest = () => { for (const id of F.spots.IDS) { const b = record(id); screens.best(id, b ? 'Your longest ride: ' + clock(b) : ''); } };
  function rideFacts() {
    if (!g.wasRide || !(g.rideT > 3)) return null;
    const old = record(P.W.id), far = (g.far || 0) * 3.281, Z = result && result.f, f = [...(Z ? [[F.scoreboard.num(Z.pts), 'points' + (Z.plus ? ', streak +' + Math.round(Z.plus * 100) + '%' : '')], ...(Z.best ? [[Z.best.name, 'best move, ' + F.scoreboard.num(Z.best.pts)]] : [])] : []), [clock(g.rideT), 'ride'], ...(Z ? [] : [[far > 2640 ? (far / 5280).toFixed(1) + ' mi' : Math.round(far / 10) * 10 + ' ft', 'distance']]), [Math.round((g.fast || 0) * P.MPH) + ' mph', 'top speed']];
    if (g.tubeBest > 0.7) f.push([g.tubeBest.toFixed(1) + ' s', 'in the barrel']);
    if (g.rideT > old + 0.5) { store.set('best.' + P.W.id, g.rideT.toFixed(1)); showBest(); if (old) f.push(['Longest yet', 'last best ' + clock(old)]); } else if (!Z) f.push([clock(old), 'your longest here']);
    return f;
  }
  const showBars = () => { const film = reel.full, on = playing && !inLocker && opt.bars && !show && !film; board.setVisible(playing && !inLocker && !show && !film); hud.setVisible(on); radar.setVisible(on); };
  const touch = F.touch.create(ui, input, { release() { if (playing && !paused && (g.mode === 'tow' || g.mode === 'rescue')) releaseReq = true; }, recentre() { input.centre(); }, pump() { pumpReq = true; } });
  const board = F.scoreboard.create(ui, { skip() { if (lesson) { career.learn(true); goHome(); } } });
  let hud = F.hud.create(ui); const radar = F.radar.create(ui), coach = F.coach.create(), cam = F.camera.create(), field = F.field.create(); let lens = cam;      // lens: the camera the picture is drawn for, his own or a replay's
  const wake = F.wake.create(), dots = F.particles.create(2600), gpu = (() => { const gl = E.gl, x = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); })(), software = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(gpu), Q = F.quality.create({ software });
  cam.view(opt.camera, true); if (opt.graphics !== 'auto') Q.set(opt.graphics); hud.setVisible(false); radar.setVisible(false);

  const M = {};
  // The support boat in its paint: the two colors it was built in are swapped for the ones he picked
  let hullId = ''; function paintBoat(o) {
    if (hullId === o.id) return; hullId = o.id; const m = F.boat.mesh(), old = F.gear.list('hull')[0], near = (i, c) => Math.abs(m.c[i] - c[0]) + Math.abs(m.c[i + 1] - c[1]) + Math.abs(m.c[i + 2] - c[2]) < 0.012, pairs = [[old.a, o.a], [old.b, o.b]];
    for (let i = 0; i < m.c.length; i += 3) for (const [a, b] of pairs) if (near(i, a)) { m.c[i] = b[0]; m.c[i + 1] = b[1]; m.c[i + 2] = b[2]; break; }
    if (M.support) E.dropMesh(M.support); M.support = E.makeMesh(F.look.finish('boat', m));
  }
  // The rider picked in the locker surfs; one of the others drives the ski and the last one waits on the boat
  const cast = () => { const id = kitParts.rider.id, o = F.people.others(id); return { rider: id, driver: alone() ? id : o[0], boat: o[1] }; }, tall = id => F.people.get(id).tall;
  // your own head is only left out once the first person camera has glided up to it
  const near = (b, mat) => { const h = mat ? E.at(mat, b.j.hc) : b.j.hc, c = lens.pos; return Math.hypot(h[0] - c[0], h[1] - c[1], h[2] - c[2]) < 0.9; };
  const human = (b, mat, o) => E.person(b, mat, { look: o.id === kit.rider ? dressed : null, ...o, hide: o.hide && near(b, mat), fit: kit.fits[o.id] }), stretch = (m, s) => { for (let i = 0; i < 11; i++) if (i % 4 < 3) m[i] *= s; return m; };
  // long hair: hangs down, streams back with speed and flutters
  const windy = (V, t) => { const k = Math.min(1.1, V / 11); return [0.10 * k * Math.sin(t * 7.1), -1, -k * (0.9 + 0.16 * Math.sin(t * 11.3) + 0.10 * Math.sin(t * 17.9))]; };
  const sc = F.scenery.meshes(); for (const n in sc) M[n] = E.makeMesh(n === 'boat' ? F.look.finish('boat', sc[n]) : sc[n]);
  if (software) screens.slow();      // drawn by the processor: say so, or it just looks broken
  E.setGrid(Q.gridN); E.setDetail(Q.tier);
  const m1 = new Float32Array(16), m2 = new Float32Array(16), m3 = new Float32Array(16), mb = new Float32Array(16), m2h = new Float32Array(16); let his = null;

  // A different surf spot: other waves, water, sky and land. Always from the dock.
  function toSpot(id, anyway) {
    if (!F.spots.LOOKS[id] || id === P.W.id && !anyway) return; P.setSpot(id); if (!campaign) store.set('spot', id); screens.setSpot(id); E.setSpot(); useKit(campaign ? mine(career.kit(id)) : kit);
    hud.destroy(); hud = F.hud.create(ui); g = P.newGame(level); homeStart(); wake.reset(); dots.clear(); cam.reset(g); showBars();
  }

  // A swell trip: that spot with the waves of the day (mod/trips.js). swell(null) puts everything back
  let sea = null; const chop = (spot, v) => { P.setSpot(spot); const light = F.spots.light; let was; for (const l of ['gold', 'day']) { F.spots.light = l; was = F.spots.now.chop; F.spots.now.chop = v; } F.spots.light = light; return was; };
  function swell(t) {
    const was = sea; if (sea) { Object.assign(P.SPOTS[sea.spot], sea.o); chop(sea.spot, sea.chop); sea = null; }
    if (t) { sea = { spot: t.spot, o: { ...P.SPOTS[t.spot] }, chop: chop(t.spot, t.chop) }; Object.assign(P.SPOTS[t.spot], t.sea); } if (t || was) toSpot(t ? t.spot : was.spot, true);
  }
  function fly(id) { if (playing) goHome(); const r = career.fly(id); if (!r) return; today = false; flight = r; swell(r.trip); play(); }

  /* ---- locker: the kit changes both the models and the numbers the physics flies on ---- */
  let kit; try { kit = F.gear.clean(JSON.parse(store.get('kit', 'null'))); } catch (e) { kit = F.gear.clean(null); }
  // who he rides as, and in what, is the same in the campaign and in free play
  let me = null; try { me = JSON.parse(store.get('me', 'null')); } catch (e) { /* first visit */ } var mine = k => ({ ...k, ...me });
  let skiId = null, kitParts, dressed = null, inLocker = null, spin = 0;
  function useKit(sel, quiet) {      // quiet: only for a picture, so nothing is saved
    kit = F.gear.clean(sel); me = { rider: kit.rider, fits: kit.fits, hues: kit.hues }; if (!quiet) store.set('me', JSON.stringify(me)); kitParts = F.gear.use(kit); paintBoat(kitParts.hull); if (!campaign && !quiet) store.set('kit', JSON.stringify(kit));
    for (const n of ['board', 'foil']) { if (M[n]) E.dropMesh(M[n]); M[n] = E.makeMesh(F.look.finish(n, F.board[n](kitParts), 1)); }
    const id = kitParts.ski.id, skin = kitParts.skin, all = id + skin.id + kit.wrap; if (skiId !== all) { skiId = all; for (const n of ['hull', 'bars', 'sled']) if (M[n]) E.dropMesh(M[n]); M.hull = E.makeMesh(F.jetski.hull(id, skin)); M.bars = E.makeMesh(F.jetski.bars(skin)); M.sled = E.makeMesh(F.look.finish('sled', F.jetski.sled(id, kitParts.ski.sled), 1)); }
    dressed = F.style.look(kit); Object.assign(M.board, { art: dressed.art, brand: dressed.brand }); Object.assign(M.hull, { art: dressed.wrap, brand: dressed.brand });
  }
  useKit(mine(kit));
  // Ski day and the ski challenges are ridden on a borrowed Stand-up. It goes back the moment he leaves
  const borrow = on => { if (!campaign) return; const own = mine(career.kit()), ski = on && run && run.m.lend || own.ski; if (ski !== kit.ski) useKit({ ...own, ski }, true); };
  const locker = F.locker.create(ui, { current: () => kit, level: () => level, spots: F.spots.IDS.map(id => ({ id, name: F.spots.LOOKS[id].name.replace(/ \(.*/, '') })), here: () => P.W.id, change(sel) { useKit(sel); }, close: closeLocker, shop: () => campaign ? career : null, landed: () => career.tricks, page: () => campaign ? career.page : null, bought() { audio.event('buy'); }, tab(k) { lockSki = k === 'ski'; }, toShop(tab) { openPage(shop, campaign ? tab === 'paint' ? 'colour' : tab : ''); } });
  const shop = F.shop.create(ui, { current: () => kit, change(sel) { useKit(sel); }, close: closeLocker, shop: () => campaign ? career : null, spot: () => P.W.id, bought() { audio.event('buy'); }, fly, size: t => { const s = P.SPOTS[t.spot], ft = a => Math.round(a * (s.H0 + t.sea.H1) * 3.281); return `${ft(t.sea.low)} to ${ft(t.sea.high)} ft`; } });
  let lockSki = false;
  const riders = F.riders.create(ui, { current: () => kit.rider, pick(id) { useKit({ ...kit, rider: id }); }, fit: id => kit.fits[id], wear(id, f) { useKit({ ...kit, fits: { ...kit.fits, [id]: f } }); }, hue: id => kit.hues[id], paint(id, c) { useKit({ ...kit, hues: { ...kit.hues, [id]: c } }); }, role: id => { const c = cast(); return id === c.rider ? 'Riding' : id === c.driver ? 'Drives the jet ski' : 'On the boat'; }, close: closeLocker });
  M.deck = E.makeMesh(F.riders.deck());
  // The ski, its handlebars and the sled on its strap. m: where the ski is; afloat: the sled follows the water
  const mSled = new Float32Array(16); let sledPsi = null, sledTh = 0, sledY = 0, sledT = 0;
  function drawSki(k, m, afloat) {
    E.draw(M.hull, m); const pv = F.jetski.pivot(kitParts.ski.id), q = E.at(m, pv); E.matrix(m2, q[0], q[1], q[2], k.psi + F.jetski.barsAngle(k), k.pit || 0, k.rol || 0); E.draw(M.bars, m2); if (afloat === 'bare') return;
    const back = (kitParts.ski.id === 'stand' ? -1.62 : -1.80) - (kitParts.ski.phys.TAIL || 1.3) + 1.3, h = E.at(m, [0, 0.10, back]), L = kitParts.ski.sled.len;
    if (!afloat) { E.matrix(mSled, h[0], h[1] - 0.06, h[2], k.psi, 0.02, 0); E.draw(M.sled, mSled); return; }
    const dt = Math.min(0.1, Math.max(0, g.t - sledT)); sledT = g.t; const turn = Math.atan2(Math.sin(k.psi - (sledPsi ?? k.psi)), Math.cos(k.psi - (sledPsi ?? k.psi)));
    if (sledPsi === null || Math.abs(turn) > 0.9 || Math.abs(h[1] - sledY) > 6) { sledPsi = k.psi; sledY = h[1] - 0.04; sledTh = 0; } else sledPsi += turn * Math.min(1, dt * (2.2 + 0.5 * k.V));      // it swings out behind in a turn
    if (k.flip || k.fly) { E.matrix(mSled, h[0], h[1] - 0.05, h[2], k.psi, k.pit, k.rol); E.draw(M.sled, mSled); sledPsi = null; return; }
    const s = Math.sin(sledPsi), c = Math.cos(sledPsi), plane = Math.min(1, k.V / 7), tail = P.height(h[0] - s * L, h[2] - c * L, g.t) + 0.02 + 0.13 * plane, nose = Math.max(h[1] - 0.06, P.height(h[0], h[2], g.t) + 0.16 * plane);
    const th = Math.atan2(nose - tail, L) + 0.02 * Math.sin(g.t * 11) * Math.min(1, k.V / 9); sledTh += (th - sledTh) * Math.min(1, dt * 14); sledY = nose;
    const l = P.height(h[0] - s + c * 0.5, h[2] - c - s * 0.5, g.t), r = P.height(h[0] - s - c * 0.5, h[2] - c + s * 0.5, g.t);
    E.matrix(mSled, h[0], nose, h[2], sledPsi, sledTh, clamp(0.8 * Math.atan(l - r) + 0.25 * turn, -0.35, 0.35)); E.draw(M.sled, mSled);
  }
  // page: the locker or the riders page
  function openPage(page, at) {
    if (inLocker) return; reel.stop(); borrow(false); inLocker = page; spin = 0.6; input.unlock(); screens.setBlocked(true); document.body.classList.add('locker');
    hud.setVisible(false); radar.setVisible(false); page.open(at || (page === locker && alone() ? 'ski' : '')); if (alone()) lockSki = true;
  }
  function closeLocker() {                                           // a new kit starts a new tow
    if (!inLocker) return; const page = inLocker; if (campaign) { career.wear(kit, P.W.id); lobby.render(); } inLocker = null; document.body.classList.remove('locker'); page.close(); screens.setBlocked(false);
    hud.destroy(); hud = F.hud.create(ui);
    showBars(); if (playing) { if (after) return goHome(); fresh(!!(run && (run.heat || run.trip))); }
    canvas.focus({ preventScroll: true });
  }
  // Everyone on the dock, side by side, turned so the sun is on their faces. A narrow screen looks at the picked one, with the others either side.
  let ridX = null;
  function drawRiders(dt, riders) {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight), s = Q.scale, t = g.t, as = w / h, slim = w <= 700, ids = F.gear.RIDERS.map(r => r.id), n = ids.length, gap = 1.12, X = i => (i - (n - 1) / 2) * gap;
    const cz = -340 * P.W.k, by = 2.3 + 1.3 * (P.W.H0 - 0.95), fov = 0.5, want = slim ? X(ids.indexOf(riders.id)) : 0; ridX = ridX === null || !slim ? want : ridX + (want - ridX) * Math.min(1, dt * 7);
    const d = Math.max(1.32, (slim ? 0.62 : 1.85) / as) / Math.tan(fov / 2), cy = by + 0.76;
    const L = F.spots.now.sun, a = Math.atan2(L[0], L[2]) + 0.6, fx = Math.sin(a), fz = Math.cos(a), spot = (x, y, z) => [x * fz + z * fx, y, cz - x * fx + z * fz];      // spot: across the dock, up, towards the camera
    E.begin({ pos: spot(ridX, cy + 0.42, d), target: spot(ridX, cy, 0), roll: 0, fov, clock: t }, t % F.waveglsl.period, Math.round(w * s), Math.round(h * s));
    E.matrix(m3, 0, by, cz, a, 0, 0); E.draw(M.deck, m3);
    ids.forEach((id, i) => { const q = spot(X(i), by, id === riders.id ? 0.22 : 0); E.matrix(m1, q[0], q[1], q[2], a + riders.turn(id), 0, 0); human(F.emotes.pose(riders.move(id), riders.since(id), t + i * 5.3), stretch(m1, tall(id)), { id, suit: F.gear.hue(kit, id) }); });
    E.finish({ focus: { x: 0, y: by + 1.0, z: cz, r: 3.2 }, wake: null, dots: null });
    const xs = ids.map((id, i) => slim ? w * (i + 0.5) / n : E.project(spot(X(i), by, 0))[0] * w); riders.place(xs, xs[1] - xs[0]);
  }
  // The kit turning in the air over the sea, on the side the panel leaves free.
  function drawLocker(dt) {
    if (inLocker === riders) return drawRiders(dt, inLocker); if (inLocker === shop) return drawShop(dt);
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight), s = Q.scale, wide = w >= 760, t = g.t;
    spin += dt * 0.5; const mast = kitParts.mast.m, cx = 0, cz = -340 * P.W.k, cy = 2.75 + mast * 0.5 + 1.3 * (P.W.H0 - 0.95), d = (wide ? 3.3 : 4.2) * (0.8 + mast * 0.3), off = wide ? 0.62 : 0, up = wide ? 0 : -0.75;
    E.begin({ pos: [cx - off, cy + 0.75 + up * 0.2, cz - d], target: [cx - off, cy - 0.1 + up, cz], roll: 0, fov: 0.85, clock: t }, t % F.waveglsl.period, Math.round(w * s), Math.round(h * s));
    if (lockSki) {
      const b = 1.9, dd = wide ? 6.4 : 8.6, o2 = wide ? 1.75 : 0, u2 = wide ? 0 : -1.5; E.begin({ pos: [cx - o2, cy + b + 0.5 + u2 * 0.2, cz - dd], target: [cx - o2, cy + 0.1 + u2, cz], roll: 0, fov: 0.85, clock: t }, t % F.waveglsl.period, Math.round(w * s), Math.round(h * s));
      E.matrix(m1, cx + 0.9 * Math.sin(spin), cy - 0.35, cz + 0.9 * Math.cos(spin), spin, 0.04, 0); drawSki({ psi: spin, st: 0.4 * Math.sin(spin * 0.8), rate: 0 }, m1, false);
      E.finish({ focus: { x: cx, y: cy, z: cz, r: 4.5 }, wake: null, dots: null }); return;
    }
    E.matrix(m3, cx, cy + mast * 0.45, cz, spin, 0.10 + 0.05 * Math.sin(spin * 0.7), 0.16 * Math.sin(spin * 0.9)); E.draw(M.board, m3); E.draw(M.foil, m3);
    E.finish({ focus: { x: cx, y: cy, z: cz, r: 3.4 }, wake: null, dots: null });
  }

  // The shop: whatever is picked, turning on the side the panel leaves free. While pictures for the cards are missing, one is taken before each frame, off the same canvas.
  const SHOT = [320, 240], BASE = () => ({ cz: -340 * P.W.k, by: 2.3 + 1.3 * (P.W.H0 - 0.95) });
  function showcase(tab, turn, room, tight) {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight), s = Q.scale, as = w / h, t = g.t, { cz, by } = BASE(), fov = 0.5, T = Math.tan(fov / 2), [x0, x1, y0, y1] = room, wide = (x1 - x0) * as, tall = y1 - y0;
    const person = ['vest', 'top', 'shorts', 'helmet', 'logo'].includes(tab), boat = tab === 'boat', ski = tab === 'ski' || tab === 'wrap', V = P.height(0, cz, t);
    // what has to fit: how high, how wide, and where its middle is
    const [H, B, my] = person ? tight ? { vest: [0.86, 0.8, 1.14], top: [0.9, 0.86, 1.14], shorts: [0.86, 0.7, 0.66], helmet: [0.52, 0.5, 1.6] }[tab] || [2, 1, 0.9] : tab === 'helmet' ? [1.05, 0.9, 1.36] : tab === 'vest' || tab === 'top' ? [1.55, 1.05, 1.08] : [2.15, 1.1, 0.88] : boat ? [4.6, 9, 1.3] : ski ? [2.2, tight ? 3.5 : 4.9, 0.5] : [tight ? 1 : 1.9, tight ? 1.45 : 2.1, tight ? 0.05 : -0.3];
    const d = Math.max(H / tall, B / wide) * (tight ? 1 : 1.12) / (2 * T), cy = boat ? V + my : by + (person ? my : 0.75 + my), kx = -((x0 + x1) - 1) * T * as * d, ky = ((y0 + y1) - 1) * T * d;
    const L = F.spots.now.sun, a = Math.atan2(L[0], L[2]) + 0.6, fx = Math.sin(a), fz = Math.cos(a), at = (x, y, z) => [x * fz + z * fx, y, cz - x * fx + z * fz], rise = person ? 0.10 : boat ? 0.2 : tight ? 0.5 : 0.3;
    E.begin({ pos: at(kx, cy + ky + d * rise, d), target: at(kx, cy + ky, 0), roll: 0, fov, clock: t }, t % F.waveglsl.period, Math.round(w * s), Math.round(h * s));
    if (person) { const id = kit.rider; E.matrix(m3, 0, by, cz, a, 0, 0); E.draw(M.deck, m3); E.matrix(m1, 0, by, cz, a + turn, 0, 0); human(F.emotes.pose('', 99, t), stretch(m1, F.people.get(id).tall), { id, suit: kitParts.suit.a }); }
    else if (boat) { E.matrix(mb, 0, V, cz, a + turn, 0.02 * Math.sin(t * 0.9), 0.03 * Math.sin(t * 0.7)); E.draw(M.support, mb); }
    else if (ski) { E.matrix(m1, 0.9 * Math.sin(a + turn), by + 0.75, cz + 0.9 * Math.cos(a + turn), a + turn, 0.04, 0); drawSki({ psi: a + turn, st: 0.2, rate: 0 }, m1, tight ? 'bare' : false); }
    else { E.matrix(m3, 0, by + 0.75, cz, a + turn, tight ? 0.5 : 0.24, tight ? 0.62 : 0.3 + 0.1 * Math.sin(turn * 0.7)); E.draw(M.board, m3); E.draw(M.foil, m3); }
    E.finish({ focus: { x: 0, y: cy, z: cz, r: boat ? 8 : ski ? 4.2 : 2.6 }, wake: null, dots: null });
  }
  function drawShop(dt) {
    const tab = shop.tab, need = shop.want(); if (!drag) spin += dt * (tab === 'boat' ? 0.25 : 0.45);
    if (need) {
      const now = kit; useKit({ ...need.kit }, true); const as = canvas.clientWidth / canvas.clientHeight, fit = 0.9, room = as > SHOT[0] / SHOT[1] ? [0.5 - fit / 2 * SHOT[0] / SHOT[1] / as, 0.5 + fit / 2 * SHOT[0] / SHOT[1] / as, 0.5 - fit / 2, 0.5 + fit / 2] : [0.05, 0.95, 0.5 - fit / 2 * as * SHOT[1] / SHOT[0], 0.5 + fit / 2 * as * SHOT[1] / SHOT[0]];
      showcase(tab, ['wrap', 'ski'].includes(tab) ? 1.05 : tab === 'art' ? 1.2 : 0.25, room, true); const c = document.createElement('canvas'), W = canvas.width, H = canvas.height; [c.width, c.height] = SHOT;
      c.getContext('2d').drawImage(canvas, room[0] * W, room[2] * H, (room[1] - room[0]) * W, (room[3] - room[2]) * H, 0, 0, SHOT[0], SHOT[1]); shop.show(need.k, need.id, c); useKit(now, true);
    }
    showcase(tab, spin - 0.6, shop.room(), false);
  }

  // What he is about to play: a mission, the tour's next heat, or today's challenge
  const deal = () => !playing || !campaign || lesson ? null : flight || (today ? career.dailyRun() : lobby.mode === 'tour' ? career.tourRun() : career.begin(lobby.mission));
  // The light at this spot: golden for a final, otherwise what he picked in the settings
  function lightUp(v) { if (F.spots.light !== v) { F.spots.light = v; E.setSpot(); useKit(kit); } }
  // Leaving in the middle of a wave in a heat: it is scored as it stands
  function leaveWave() { if (run && run.trip && !run.home && g.mode === 'ride') career.rideEnd(run, { ...tricks.facts(), marks: tricks.judged('fell').score }, level); if (run && run.heat && g.mode === 'ride' && !R.over(run.heat)) career.rideEnd(run, { ...tricks.facts(), marks: tricks.judged('fell').score }, level); if (run && run.id === 'tour' && !run.end) career.tour.clock(run.heat.time); }
  // keep: the same run goes on from the boat, as it does in a heat
  function fresh(keep) {
    reel.stop(); field.reset(); if (playing) screens.veil();
    setPaused(false); ended = after = result = null; fresher = []; spun = false; tricks.reset(); board.reset(); if (!keep || !run) { run = deal(); sheet = []; } borrow(playing);
    endShow(); if (playing) lightUp(run && (run.m.light || run.id === 'tour' && run.heat.through === 1) ? 'gold' : opt.light); const look = !keep && run && run.heat && !run.heat.time;
    g = P.newGame(level, playing || !g ? { boat: true, side: Math.random() < 0.5 ? -1 : 1, wave: Math.random(), solo: alone() } : undefined); acc = 0; pumpReq = false; ui.classList.remove('go'); ui.classList.add('towing'); tumble = driver = null; lift = null; screens.cue(''); screens.marks([]); lastMode = 'tow'; releaseReq = false; g.look = 0; carded = false; health.reset();
    wake.reset(); coach.reset && coach.reset(); dots.clear(); cam.reset(g); screens.hideDown();
    if (!keep && run && (run.heat || run.trip)) onRope();                          // a heat starts with him up behind the ski and a wave on the way
    if (look) { const f = field.show(g, run.heat), q = R.who(f.id); show = { pos: null }; document.body.classList.add('is-tv'); tv.open({ over: `${run.m.name}, ${F.spots.LOOKS[P.W.id].name}`, name: q.name, line: `${q.from}. ${q.line}` }); showBars(); }
  }
  // A heat opens with a rival on the first wave, seen from the water
  let show = null; const tv = F.podium.caption(ui, () => endShow());
  function filming(dt) {
    const o = field.rider.r, d = show.d || (show.d = Math.sign(o.x - P.OFF[P.waveId(o.z, g.t)]) || -1), far = Math.max(1, 1.25 / (canvas.clientWidth / canvas.clientHeight)), p = [o.x + d * 9.5 * far, 0, o.z + 11 * far], a = show.pos, m = a ? Math.min(1, dt * 2.6) : 1; show.pos = a ? a.map((v, i) => v + (p[i] - v) * m) : p;
    const y = Math.max(P.height(show.pos[0], show.pos[2], g.t) + 1.5, o.y + 0.5); show.y = show.y === undefined ? y : show.y + (y - show.y) * Math.min(1, dt * 4);
  }
  function endShow() { if (!show) return; show = null; if (playing && run && run.heat && !run.heat.time) audio.event('horn', 1); document.body.classList.remove('is-tv'); tv.close(); field.finish(); cam.reset(g); showBars(); canvas.focus({ preventScroll: true }); }
  function play() {
    if (playing) return;
    if (campaign && !today && !flight && (lobby.mode === 'tour' ? !career.learned : lobby.mission === 'learn')) { wantLevel = level; setMode('easy'); lesson = F.tutorial.create(); }
    if (today) toSpot(career.daily().spot); playing = true; document.body.classList.add('playing'); screens.hideStart(); lobby.show(false); audio.start(); seen = career.earned; brandPay = []; fresh(); early(); showBars(); canvas.focus({ preventScroll: true });
  }
  // With the bigger outboards the boat is out there first: a mission starts with him up on the rope
  function early() { if (run && !run.heat && !run.trip && !lesson && !alone() && career.has('motor')) onRope(); }
  // Back to the dock.
  function goHome() {
    if (!playing || inLocker) return;
    reel.stop(); endShow();
    if (!after) { leaveWave(); if (run && run.id === 'tour' && R.late(run.heat) && !run.end) { run.end = career.tourEnd(level); } }
    if (run && run.trip) career.land(run, level); const home = !!flight; flight = null;
    const book = after === 'book', back = today; today = false; playing = false; ended = after = run = null; if (lesson) { lesson = null; setMode(wantLevel || 'medium'); } setPaused(false); input.unlock(); releaseReq = pumpReq = false; document.body.classList.remove('playing'); ui.classList.remove('go', 'towing');
    screens.veil(); lightUp(opt.light); tumble = driver = null; lift = null; screens.cue(''); g = P.newGame(level); homeStart(); wake.reset(); dots.clear(); screens.hideDown(); screens.showStart(); hud.setVisible(false); radar.setVisible(false); audio.event('up'); canvas.focus({ preventScroll: true });
    if (back) setGame(lobby.mode); else if (campaign) { lobby.mission = career.next(); if (home) swell(null); toSpot(lobby.spot); } borrow(false); lobby.show(true); board.setVisible(false); if (book) openPage(locker, 'book');
  }
  // Space after a fall: over to the ski, which goes and gets him.
  let pinnedBy = -1, lift = null, late = 0, driver = null; const health = F.health.create();
  function rescue() {
    if (after === 'again') { after = null; restart(true); return early(); } if (after === 'spare') { after = ended = null; return fresh(true); } if (after) return goHome(); if (ended) return restart();      // the ski went over: back to the boat
    if (!playing || g.mode !== 'down') return; if (paused) setPaused(false);
    if (!carded && (run && (run.heat && R.over(run.heat) || run.trip && run.waves.length >= F.trips.WAVES) || result && (result.all || []).some(q => q.whole))) return;      // a finished heat or mission is never skipped by a quick press: its card comes first
    if (!P.startRescue(g)) return;
    screens.hideDown(); if (!tumble) { sitDown(); } carded = false; lift = null; late = 0; sledPsi = null; if (g.moved) { wake.reset(); g.moved = false; } cam.reset2(); audio.event('up'); canvas.focus({ preventScroll: true });
  }
  // After a clean pull-out he is still stood on the board; he steps off it into the water, so there is somebody to pick up
  function sitDown() { const r = g.rider; tumble = F.tumble.create({ suit: kitParts.suit.a, goofy: opt.stance === 'goofy' }); tumble.start({ x: r.x, y: r.y, z: r.z, psi: r.psi, th: 0, ph: 0.12, vx: r.vx * 0.5, vy: 0.2, vz: r.vz * 0.5, stand: 0.7 }, 'Ran out of speed'); tumT = 1; pinnedBy = -1; g.held = false; }
  // Straight to the next wave: he is back on the rope and flying, with a wave coming up behind. The long way round is still there for whoever likes it.
  // Only in Free Play. In a mission, the tour or today's challenge he has to be fetched, and how long that takes matters.
  function skipOut() {
    if (!playing || paused || inLocker || lesson || ended || after || show || alone() || run || g.mode === 'ride' || g.mode === 'down' && !carded) return;
    if (g.mode === 'tow' && P.parts(g.rider.x, g.rider.z, g.t).zp > -215 * P.W.k && g.up) return;      // he is already lining one up
    onRope(); audio.event('up'); canvas.focus({ preventScroll: true });
  }
  let carded = false, free = 0;
  function onRope() {
    screens.veil();
    let n = null; for (let tries = 0; tries < 4; tries++) {
      n = P.newGame(level, { wave: Math.random() }); const drive = F.auto.create({ side: P.W.both && Math.random() < 0.5 ? 1 : -1 }), c = {}; let up = 0; for (let i = 0; i < 240 * 16 && up < 0.8 && n.mode === 'tow'; i++) { drive(n, c, DT); P.stepGame(n, DT, c); if (n.up) up += DT; } if (n.mode === 'tow' && n.up) break;
    }
    n.runs = (g.runs || 1) + 1; g = n; acc = 0; releaseReq = pumpReq = false; tumble = driver = lift = null; sledPsi = null; pinnedBy = -1; wasUp = true; lastMode = 'tow'; ui.classList.remove('go'); ui.classList.add('towing');
    wake.reset(); dots.clear(); coach.reset && coach.reset(); cam.reset(g); screens.cue(''); screens.hideDown(); carded = false; health.reset(); showBars();
  }
  // How he is holding up in the water. The waves take it out of him; on the sled or the rope he gets it back. At nothing he passes out, and the mission starts again.
  function wellness(dt) {
    const was = health.low; if (!tumble || g.mode !== 'down' && g.mode !== 'rescue') { if (!ended) health.rest(dt); return; }
    if (ended || after) return; const read = g.mode === 'down'; health.step(dt, P.W.H0 + P.W.H1, { level: lesson ? 'easy' : level, floor: lesson ? 0.4 : read ? 0.5 : 0, slow: read && carded ? 0.5 : 1 });      // reading the card costs him less, and never everything
    tumble.weak = health.low ? 1 - health.v / health.LOW : 0; if (health.low && !was) audio.event('warn');
    if (health.out) { tumble.limp(); ended = { t: 0, out: true }; screens.cue(''); ui.classList.remove('go'); audio.event('warn'); }
  }
  // In a heat, back to the boat is not a new heat
  function restart(anew) { if (!playing) return play(); if (after && anew !== true) return goHome(); if (anew !== true) leaveWave(); if (run && run.heat && R.late(run.heat) && anew !== true) return goHome(); fresh(anew !== true && !!(run && (run.heat && !R.over(run.heat) || run.trip && !run.home))); canvas.focus({ preventScroll: true }); }

  /* ---- homepage: waiting on the rope in the channel, on the inside, watching what comes through. Drag to look around ---- */
  let turn = 0, turnTo = 0, homeT = 0, drag = null; const hg = { mode: 'tow', on: true, t: 0, look: 1, pull: 0 };
  canvas.addEventListener('pointerdown', e => { if (!playing && !inLocker) drag = { x: e.clientX, at: turnTo }; });
  addEventListener('pointermove', e => { if (drag) turnTo = clamp(drag.at - (e.clientX - drag.x) * 0.004, -1.2, 1.2); });
  for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, () => { drag = null; });
  // The intro opens with a small wave about to break, then a medium one, then a big set
  function homeStart() { camY = 99; const W = P.W, z = -72 * W.k; let m = 0; for (let i = 1; i < 400; i++) { const t = (z + i * W.L) / W.C; if (P.waveId(z, t) === 8) { m = t; break; } } g.t = m; hg.look = 0; }
  const HOME = () => { const K = P.W.k; return { x: -118 * K, z: 34 * K, a: Math.atan2(66 * K, -51 * K) }; };
  const feet = a => Math.round(a * 3.281);
  function drawHome(dt) {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight), s = Q.scale, as = w / h, W = P.W, K = W.k, H0 = HOME(), t = hg.t = g.t;
    homeT += dt; if (!drag) turnTo *= 1 - Math.min(1, dt * 0.2); turn += (turnTo - turn) * Math.min(1, dt * 7);
    // he bobs at the end of a slack rope; the ski idles ahead of him, nose to the break
    const a = H0.a + 0.05 * Math.sin(homeT * 0.21), sk = [Math.sin(a), Math.cos(a)], D = 8.6, rx = H0.x - 0.25 * Math.sin(homeT * 0.33), rz = H0.z, kx = rx + sk[0] * D + 0.9 * sk[1], kz = rz + sk[1] * D - 0.9 * sk[0];
    const lay = (x, z, psi, L, B) => { const c = Math.cos(psi), q = Math.sin(psi), f = P.height(x + q * L, z + c * L, t), b = P.height(x - q * L, z - c * L, t), l = P.height(x + c * B, z - q * B, t), r = P.height(x - c * B, z + q * B, t); return { y: (f + b + l + r) / 4, pit: Math.atan((f - b) / (2 * L)), rol: Math.atan((l - r) / (2 * B)) }; };
    const kl = lay(kx, kz, a - 0.12, 1.4, 0.6), k = hg.ski = { x: kx, z: kz, y: kl.y + 0.03 * Math.sin(homeT * 1.3), psi: a - 0.12 + 0.05 * Math.sin(homeT * 0.4), pit: kl.pit + 0.02, rol: kl.rol + 0.03 * Math.sin(homeT * 0.9), V: 0, vx: 0, vz: 0, st: 0.25 * Math.sin(homeT * 0.4), thr: 0, air: 0, rate: 0 };
    const r = hg.rider || (hg.rider = P.newRider(rx, rz, a, t)); Object.assign(r, { x: rx, z: rz, y: P.height(rx, rz, t) - 0.05 + 0.02 * Math.sin(homeT * 1.7), psi: a + 0.04 * Math.sin(homeT * 0.5), th: 0.1, ph: 0.05 * Math.sin(homeT * 0.8), stand: 0, load: 1, V: 0 });
    hg.rope = P.rope(k, r); hg.look += (((Math.sin(homeT * 0.35) > 0.8) ? 1 : 0) - hg.look) * Math.min(1, dt * 3);
    // from behind his shoulder with a long lens, so the break fills the frame
    const tall = Math.max(0, 1.5 / as - 1), yaw = H0.a + turn + 0.02 * Math.sin(homeT * 0.17), d = 15 + 9 * tall, f = [Math.sin(yaw), Math.cos(yaw)], side = as < 1 ? 0 : -0.4, fov = 0.44 + 0.16 * tall;
    const cx = rx + 2.5 * sk[0] - d * f[0], cz = rz + 2.5 * sk[1] - d * f[1], base = P.height(rx, rz, t); camY += (Math.max(base * 0.6 + 2.9 + 0.25 * K, P.height(cx, cz, t) + 1.6) - camY) * (dt > 0.2 || camY > 60 ? 1 : Math.min(1, dt * 1.5)); const y = Math.max(camY, P.height(cx, cz, t) + 0.8);
    E.begin({ pos: [cx + f[1] * side, y, cz - f[0] * side], target: [cx + f[1] * side + 40 * f[0], y - 2.1 - 3.4 * Math.min(1, tall), cz - f[0] * side + 40 * f[1]], roll: 0, fov, clock: t }, t % F.waveglsl.period, Math.round(w * s), Math.round(h * s));
    pose(hg); figures(hg, null);
    dots.fromGame(hg, dt); dots.step(dt, t, P.height, WIND);
    E.finish({ focus: { x: (rx + kx) / 2, y: base + 0.6, z: (rz + kz) / 2, r: 12 }, wake: null, dots });
    // name each wave as it comes, over the place where it is breaking, and show where to be
    const list = [], pin = (id, p, o) => { const q = E.project(p); if (q && q[0] > 0.04 && q[0] < 0.96 && q[1] > 0.10 && q[1] < 0.9) list.push({ id, x: clamp(q[0] * w, 74, w - 74), y: q[1] * h, ...o }); };
    if (!settings || !settings.isOpen) {
      { const q = E.project([P.W.both ? 0 : -16 * K, P.height(-16 * K, -100 * K, t) + 0.3, -100 * K]); if (q && q[0] > 0.04 && q[0] < 0.96) list.push({ id: 'go', goal: true, x: clamp(q[0] * w, 74, w - 74), y: q[1] * h, text: 'Take off here' }); }
      for (let i = -9; i < 4; i++) {
        const z = (Math.floor(H0.z / W.L - W.C * t / W.L) + i) * W.L + W.C * t; if (z < -120 * K || z > 26 * K) continue; const id = P.waveId(z, t), A = P.SIZE[id], run = Math.max(0, z - W.B0) / W.C, x = P.OFF[id] - run * W.PEEL * P.FAST[id] - 4 * K, q = P.parts(x, z, t);
        pin('w' + id, [x, q.H + 0.4 * K, z], { text: feet(A * (W.H0 + W.H1)) + ' ft', sub: A < 0.76 ? 'Small' : A < 1.1 ? 'Medium' : 'Big' });
      }
    }
    const box = $('start-screen').querySelector(lobby && lobby.mode === 'tour' ? '.lob-tour h2' : campaign ? '.lob-m[aria-checked=true] b' : '.scr-spot[aria-checked=true] b'), spots = $('start-screen').getBoundingClientRect(), menu = box && spots.width ? { t: spots.top, r: box.getBoundingClientRect().left + box.textContent.length * parseFloat(getComputedStyle(box).fontSize) * 0.56 } : null;      // never over the menu
    if (menu) menu.r = Math.max(menu.r, ui.querySelector('.lob-modes').getBoundingClientRect().right + 10);
    const keep = []; for (const m of list) { for (let n = 0; n < 3 && keep.some(o => Math.abs(o.x - m.x) < 112 && Math.abs(o.y - m.y) < 56); n++) m.y -= 58; if (m.y > 60 && !(menu && m.x - 56 < menu.r && m.y > menu.t + 16) && !keep.some(o => Math.abs(o.x - m.x) < 112 && Math.abs(o.y - m.y) < 56)) keep.push(m); }
    screens.marks(keep); radar.setVisible(opt.bars && h > 470); radar.update(hg, 0);
  }
  var camY = 3;

  let range = +store.get('range', 0) || FEEL[opt.feel] || input.range; input.range = range;
  // Settings can be opened from the dock or in the middle of a ride, which waits until it is closed.
  let wasPaused = false;
  const settings = F.settings.create(ui, {
    get: () => ({ mode: lesson ? wantLevel : level, sound: !muted, ...opt }), set: setOpt,
    open() { wasPaused = paused; if (playing) paused = true; input.unlock(); },
    close() { if (playing) paused = wasPaused; canvas.focus({ preventScroll: true }); },
  });
  function openSettings() { if (!inLocker) settings.open(); }

  // Points, goals and the tutorial, once a frame while he is playing.
  function score(dt) {
    tricks.update(g, dt); if (g.mode === 'solo') return scoreJet(dt); const goalHit = list => { for (const q of list) { fresher.push({ i: q.i, pay: q.pay, t: 4 }); audio.event('goal'); } };
    for (const e of tricks.events) {
      board.event(e); if (e.type === 'trick') reel.tape.note(e.id, e.name, e.pts);
      if (e.type === 'trick') audio.event('trick', e.mult); else if (e.type === 'bank' && e.n > 1) audio.event('bank');
      else if (e.type === 'end') { result = { f: e.final, o: null }; if (!lesson) {
        sheet.push(e.final.marks); const h = run && run.heat, was = h ? R.place(h) : 0;
        if (campaign) { result.o = career.rideEnd(run, e.final, level); result.all = [...(run ? run.paid || [] : []), ...result.o.got]; if (run) run.paid = []; goalHit(result.o.got); brandPay.push(...career.hear({ type: 'wave', f: e.final })); }
        result.cups = career.tally(e.final, P.W.id); if (h) { h.late = was > 1 && R.place(h) === 1 && h.len - h.time < 40; if (run.id === 'tour') career.tour.clock(h.time); if (R.late(h)) { const d = heatOver(); goalHit(d.got); result.all.push(...d.got); result.cups.push(...d.cups); } }
      } }
    }
    tricks.events.length = 0;
    if (run && g.mode === 'ride') { const got = career.live(run, { ...tricks.facts(), fast: g.fast || 0 }, level); if (got.length) { run.paid = [...(run.paid || []), ...got]; goalHit(got); } }
    for (const q of fresher) q.t -= dt; fresher = fresher.filter(q => q.t > 0);
    let say = null; if (lesson) {
      say = lesson.update({ g, input, tricks, view: cam.kind }, dt);
      if (lesson.finished && !say && !after && g.mode !== 'ride') {                       // all done: pay him, then back to the lobby and the trick book
        const pay = career.learn(); after = 'book'; paused = true; input.unlock(); audio.event('goal'); screens.cue('');
        showCard('', false, 'You know every control. Next: ten tricks to find, and five missions that pay for new gear.', null, { head: 'Tutorial done', got: pay ? [`Shells earned<span>${F.scoreboard.SHELL}+${F.scoreboard.num(pay)}</span>`] : [], only: 'See the tricks', bare: true });
      }
    }
    if (field.update(g, run && run.heat || null, dt)) audio.event('bank');
    // The clock runs while he tows, rides and goes back out. It waits while a card is up.
    const H = run && run.heat; if (H && !show && !H.done && !after && !(ended && ended.shown) && (g.mode !== 'down' || !carded)) {
      const was = Math.ceil(H.len - H.time), e = R.tick(H, dt), left = Math.ceil(H.len - H.time); if (left !== was && left > 0 && left <= 10) audio.event('tick'); if (e === 'in') audio.event('bank');
      if (e === 'end') { audio.event('horn', 1); if (g.mode !== 'ride' && !ended) { const d = heatOver(); goalHit(d.got); result = { f: null, all: [...(result && result.all || []), ...(run.paid || []), ...d.got], cups: [...(result && result.cups || []), ...d.cups] }; run.paid = []; ended = { t: 0, horn: true }; screens.cue(''); ui.classList.remove('go'); } }
    }
    if (show) { if (field.rider) { tv.score(field.rider.score); filming(dt); } else endShow(); }
    const f = { ...tricks.facts(), fast: g.fast || 0 }; free = g.mode === 'ride' && g.free ? free + dt : 0; board.update({ mode: g.mode, tricks, exit: { out: g.mode === 'ride' && g.out || 0, free }, waves: lesson ? null : { list: H || run && run.trip ? run.waves : sheet, note: run && run.trip ? `Wave ${Math.min(F.trips.WAVES, run.waves.length + 1)} of ${F.trips.WAVES}. A total of ${F.trips.PAYS.find(p => p[1] === 1)[0]} pays for the trip.` : '', live: g.mode === 'ride' && tricks.on ? tricks.judged('clean').clean : null, heat: H }, lesson: say, title: run ? run.m.name : '', goals: goalList(f) }, dt);
    // A flipped ski is the end of the run, as it would be out there: he starts again at the boat.
    if (!ended && !after && g.ski.flip && g.mode !== 'ride') { ended = { t: 0 }; g.ski.flip.keep = true; screens.cue(''); screens.hideDown(); ui.classList.remove('go'); }
    if (ended && (ended.t += dt) > (ended.horn ? 1.3 : ended.out ? 3 : 2.2) && !ended.shown) { ended.shown = true; if (ended.out) return passedOut(); input.unlock(); tricks.streak = 0; if (run && run.heat && !run.end && R.late(run.heat) && !R.over(run.heat)) { const d = heatOver(); result = { f: null, all: d.got, cups: d.cups }; } if (run && run.heat && R.over(run.heat)) { const c = card(); showCard('', false, c.tip, null, c); } else { const w = g.ski.flip && g.ski.flip.why, t = g.ski.flip && DOWN[g.ski.flip.tip]; showCard(run && run.heat ? '' : w || '', false, run && run.heat ? 'Back to the boat for a new one. The clock starts again when you do. ' + R.story(run.heat) : t || 'The run ends here. Take whitewater straight on and with speed, or go round the end of it.', null, { head: w && !(run && run.heat) ? '' : 'You flipped the ski', only: 'Back to the boat', home: homeWord() }); } }
  }
  // He passed out. A mission starts again from the beginning, a heat too. On tour a heat is only surfed once, so it ends with the waves he has.
  function passedOut() {
    input.unlock(); tricks.streak = 0; const h = run && run.heat;
    if (run && (h ? !R.over(h) && h.len - h.time > 25 : run.trip && !run.home && run.waves.length < F.trips.WAVES) && career.spare(run)) { if (h) { h.time += 20; if (run.id === 'tour') career.tour.clock(h.time); } after = 'spare'; return showCard('', false, `The spare foil is on the ski. You keep the waves you have${h ? ', and 20 seconds are gone' : ''}. It only works once.`, null, { head: 'He blacked out', only: 'Carry on', home: homeWord() }); }
    if (run && run.trip) { const c = tripCard([]); return showCard('', false, 'He blacked out, so the trip stopped there. ' + c.tip, c.facts, c); }
    const tour = run && run.id === 'tour', tip = 'Every wave that lands on him costs him health, and big ones cost a lot. Go for him between waves.';
    if (tour) { if (run.end) return goHome(); if (!R.over(run.heat)) { const d = heatOver(); result = { f: null, all: d.got, cups: d.cups }; } const c = card(); return showCard('', false, 'He blacked out, so his heat stopped there. ' + c.tip, c.facts, c); }
    if (run && run.heat) after = 'again'; showCard('', false, 'The rescue team has him, and he will be fine. ' + tip, null, { head: 'He blacked out', only: run ? run.id === 'daily' ? 'Try again' : 'Restart the mission' : 'Back to the boat', home: homeWord() });
  }
  // Just the ski: the same points and lines, and the run lasts until it goes over.
  const DOWN = {      // what went wrong, and what to do about it
    early: 'He leaned back too soon and had nothing left at the lip. Press the arrow about half a second before the top.', weak: 'Not enough wave for that. Pick a bigger, steeper one and hit it straight, with speed.',
    short: 'So close. Hold the arrow until it is nearly round: tucked in, it turns faster.', over: 'Too far round. Let go of the arrow sooner, and hold the other way to slow it down.',
    side: 'It has to point where it is going when it lands. Straighten up before the lip, or finish the spin.', nose: 'The nose dug in. Let off the gas in the air and it comes up, or lean back a little.',
    tail: 'The nose was too high. A touch of gas in the air brings it down.', tip: 'It came down on its edge. Leave the wave straight, not at a slant.', hard: 'A long way to fall. Ease off before a wave that big, or land on its back slope.',
  };
  const goalList = f => run && run.m.goals.length ? run.m.goals.map((q, i) => { const n = fresher.find(z => z.i === i); return { text: q.text, ok: run.hit[i] || !!career.goals(run.id)[i], now: q.v ? career.near(run, i, g.mode === 'ride' ? f : null) : q.now ? q.now(f, run) : '', secs: q.secs ? { need: q.secs, now: g.mode === 'ride' ? f.time : null} : null, fresh: n ? n.pay : 0 }; }) : null;
  let cups = [];      // trophies won on the ski since the last card
  function scoreJet(dt) {
    for (const e of tricks.events) {
      board.event(e); if (e.type === 'trick') { reel.tape.note(e.id, e.name, e.pts); audio.event('trick', e.mult); if (campaign) for (const q of career.hear({ type: 'jet', id: e.id })) { brandPay.push(q); if (!q.bonus) { audio.event('goal'); if (q.pay) board.event({ type: 'cup', name: q.text, pay: q.pay }); } } for (const c of career.jet(e.id)) { cups.push(c); audio.event('goal'); board.event({ type: 'cup', name: c.name, pay: c.pay }); } } else if (e.type === 'bank' && e.n > 1) audio.event('bank'); else if (e.type === 'over') result = { f: e.final };
    }
    tricks.events.length = 0; const jf = tricks.facts();
    if (run && !ended) { const got = career.live(run, jf, level); for (const q of got) { fresher.push({ i: q.i, pay: q.pay, t: 4 }); audio.event('goal'); } if (got.length && !run.whole && run.hit.every(Boolean) || got.some(q => q.whole)) run.whole = 0.001; run.paid = [...(run.paid || []), ...got]; if (run.whole && !(g.ski.fly && g.ski.fly.on)) run.whole += dt; }
    for (const q of fresher) q.t -= dt; fresher = fresher.filter(q => q.t > 0);
    board.update({ mode: 'solo', tricks, waves: null, lesson: null, title: run ? run.m.name : '', goals: goalList(jf) }, dt);
    // every goal done: say so, whether he is still riding or has just gone over
    if (run && run.whole && !(ended && ended.shown) && (ended ? ended.t > 1.6 : run.whole > 2.6)) { after = 'home'; ended = { t: 0, shown: true }; if (!run.paid.some(q => q.whole)) run.paid = run.paid.map((q, i) => i === run.paid.length - 1 ? { ...q, whole: true } : q); result = { f: { pts: Math.round(tricks.ride / 10) * 10 }, o: null, all: run.paid, cups }; cups = []; input.unlock(); const c = card(); showCard('', false, c.tip, null, c); } const k = g.ski; g.fast = Math.max(g.fast || 0, k.V);
    const up = !!(k.fly && k.fly.on); if (up !== spun) { spun = up; if (spun) audio.event('jump'); }
    if (!ended && k.flip) { ended = { t: 0, why: k.flip.why, tip: k.flip.tip }; k.flip.keep = true; }
    if (ended && (ended.t += dt) > 2 && !ended.shown) {
      ended.shown = true; const f = result ? result.f : null, N = F.scoreboard.num; result = null; const old = +store.get('jet', 0) || 0, facts = f ? [[N(f.pts), 'points'], ...(f.best ? [[f.best.name, 'best trick, ' + N(f.best.pts)]] : []), ...(f.air ? [[f.air.toFixed(1) + ' s', 'longest in the air']] : []), ...(f.high > 0.3 ? [[Math.round(f.high * 3.281) + ' ft', 'highest jump']] : []), [Math.round(f.fast * P.MPH) + ' mph', 'top speed']] : null;
      if (f && f.pts > old) { store.set('jet', f.pts); if (old) facts.push(['Your best', 'last best ' + N(old)]); }
      const his = ended.why || ''; let tip = DOWN[ended.tip] || 'Take whitewater straight on and with speed, or go round the end of it.'; if (ui.classList.contains('touch')) tip = tip.replace(/the arrow/g, 'the button');
      const left = run && run.id !== 'daily' ? run.m.goals.filter((q, i) => !career.goals(run.id)[i]) : [], n = run && run.m.goals.length; if (left.length) tip = `${n - left.length} of ${n} goals done. Still to do: ${left.map(q => q.text[0].toLowerCase() + q.text.slice(1)).join(', and ')}. ` + tip;
      const got = [...(run && run.paid || []).map(q => `${q.text}${pays(q.pay)}`), ...cups.map(cupLine), ...brandGot()]; if (run) run.paid = []; cups = []; showCard(his, false, tip, facts, { head: his ? '' : 'You flipped the ski', only: 'Back to the boat', got, home: homeWord() });
    }
  }
  let spun = false;
  const pays = v => `<span>${F.scoreboard.SHELL}+${F.scoreboard.num(v)}</span>`, cupLine = c => `Trophy: ${c.name}${pays(c.pay)}`, homeWord = () => !campaign || lesson ? '' : today || flight ? 'Lobby' : lobby.mode === 'tour' ? 'Tour' : 'Missions';
  // The clock is up and the last wave is in: every score counts now, and the tour moves on
  function heatOver() { const h = R.settle(run.heat), d = career.heatDone(run, { total: R.two(h.waves), won: R.place(h) === 1, late: !!h.late && R.place(h) === 1 }, level); brandPay.push(...career.hear({ type: 'heat', won: R.place(h) === 1 })); if (run.id === 'tour') { run.end = career.tourEnd(level); if (run.end.stopOver) brandPay.push(...career.hear({ type: 'stop', won: run.end.stopPlace === 1 })); } return d; }
  // Every card goes up through here: under it, the shells since the last one and what he is saving for
  const sum = F.shop.tally(ui); function showCard(...a) { screens.showDown(...a); const n = career.earned - seen; seen = career.earned; sum.show(n, career.shells, campaign ? career.goal() : null); }
  // What the sponsor paid since the last card, the small bonuses in one line
  function brandGot() { const L = brandPay, b = L.filter(q => q.bonus); brandPay = []; return [...(b.length ? [`${b[0].text}${pays(b.reduce((a, q) => a + q.pay, 0))}`] : []), ...L.filter(q => !q.bonus).map(q => q.item ? `${q.text}. ${q.item} is yours` : `${q.text}${pays(q.pay)}`)]; }
  // The end of a swell trip: the total, what it paid, and where it stands among his own
  function tripCard(got) {
    const o = career.land(run, level), t = run.trip, n = F.scoreboard.num; after = 'home'; if (o.pay) got.push(`Trip total ${o.total.toFixed(1)}${pays(o.pay)}`); if (o.more) got.push(`Your best here${pays(o.more)}`); if (o.back) got.push(`Your fare back<span>${F.scoreboard.SHELL}${n(o.back)}</span>`);
    const next = F.trips.PAYS.slice().reverse().find(p => o.total < p[0]); return { got, last: true, home: homeWord(), facts: run.waves.length ? [[o.total.toFixed(1), 'trip total'], ...run.waves.map((v, i) => [v.toFixed(1), 'wave ' + (i + 1)])] : null, head: o.record || o.first ? `Your best ${t.name}` : `${t.name}, done`, tip: o.back ? 'No waves ridden, so the flight is free.' : `${o.place > 1 ? `${R.TH[o.place]} of your totals here. ` : ''}${next ? `A ${next[0]}.0 pays ${n(F.trips.pay(t, next[0]))}.` : 'Nothing pays more than that.'}`, only: 'Back to the lobby' };
  }
  // How a heat came out: the headline, what it paid, what someone had to say about it, and where to go next
  function heatCard(got) {
    const h = run.heat, t = R.table(h), me = t.find(r => r.me), e = run.end, foe = me.place === 1 ? t[1] : t[0], quote = `${foe.name}: \u201c${R.say(foe.id, me.place === 1 ? 'lost' : 'won', run.id + h.waves.join())}\u201d`, th = R.TH[me.place];
    const c = { got, home: homeWord(), facts: [[R.two(h.waves).toFixed(1), 'heat total'], ...t.filter(r => !r.me).map(r => [r.total.toFixed(1), r.name])], tip: R.story(h) + ' ' + quote, head: me.place === 1 ? 'You won the heat' : `${th} in the heat` }; if (me.place > h.through) { c.near = { now: (t[h.through - 1].total - me.total).toFixed(1), text: `behind ${t[h.through - 1].name}` }; c.tip = quote; }
    if (!e) { after = 'again'; c.only = 'Surf it again'; return c; }
    if (e.through) { after = 'again'; c.head = me.place === 1 ? 'You won the semi-final' : 'Through to the final'; c.only = 'On to the final'; return c; }
    after = 'home'; c.last = true; c.only = 'Back to the tour'; const where = F.spots.LOOKS[e.spot].name; c.head = e.final ? me.place === 1 ? `You won ${where}` : `${th} at ${where}` : 'Out in the semi-final';
    if (e.pay) c.got.push(`Prize money${pays(e.pay)}`); c.got.push(`${F.scoreboard.num(e.points)} tour points. ${R.TH[e.rank]} of 8 ${e.seasonOver ? 'at the end of the season' : 'so far'}`);
    if (e.seasonOver) c.got.push(e.champion ? (audio.event('title'), `You are the ${e.name} champion`) : `${R.who(e.board[0].id) ? R.who(e.board[0].id).name : 'You'} won the ${e.name}`); if (e.up) c.got.push(`The ${career.tour.tier.name} is open`); else if (e.seasonOver && !e.champion) c.got.push('Win a season to move up. A new one starts now');
    for (const q of e.cups) c.got.push(cupLine(q)); return c;
  }
  // What he only just missed on that wave: the lead of a heat, the closest goal still open, a place in his best two, or his best wave ever
  function nearly(f) {
    if (run && run.heat) { const h = run.heat, x = R.needs({ ...h, waves: h.waves.slice(0, -1) }), to = h.through > 1 ? 'the top ' + h.through : 'the lead', d = x - f.marks; return x && !R.needs(h) ? { now: f.marks.toFixed(1), text: 'puts you in ' + to } : d > 0 && d <= 2 ? { now: d.toFixed(1), text: 'short of ' + to } : null; }
    if (run) { const now = { ...f, fast: g.fast || 0 }, best = run.m.goals.map((q, i) => { if (run.hit[i] || run.id !== 'daily' && career.goals(run.id)[i]) return null; const a = q.v && F.scoreboard.short(q, q.v(now)), b = F.scoreboard.short(q, career.best(run, i)); return a && (!b || a.share >= 0.6 * b.share) ? a : b && { ...b, now: 'Best ' + b.now }; }).filter(Boolean).sort((a, b) => b.share - a.share)[0]; return best || null; }
    const two = sheet.slice(0, -1).sort((a, b) => b - a), d = two.length > 1 ? two[1] - f.marks : 0; return d > 0 && d <= 1.5 ? { now: d.toFixed(1), text: 'short of your best two' } : null;
  }
  // The card after a ride: what it was worth and what it earned
  function card() {
    const over = !!(run && run.heat && R.over(run.heat)); if (!result || !g.wasRide && !after && !over) { result = null; return over ? heatCard([]) : { home: homeWord(), lesson: !!lesson }; } const { f, o, all, cups: won = [] } = result, S = F.scoreboard, got = []; result = null;
    for (const q of all || []) got.push(`${q.text}${pays(q.pay)}`); for (const q of won) got.push(cupLine(q)); const whole = (all || []).some(q => q.whole), first = (all || []).some(q => q.first);
    if (o) { for (const q of o.found) got.push(`First ${q.name.toLowerCase()}${pays(q.pay)}`); if (o.points) got.push(`${S.num(f.pts)} points${pays(o.points)}`); }
    else if (f && f.streak > 1) got.push(`${f.streak} good waves in a row: next one pays +${Math.round(100 * Math.min(5, f.streak) * 0.1)}%`);
    if (run && run.id !== 'daily' && first && !whole) got.push(`${career.goals(run.id).filter(Boolean).length} of 3 goals done`);
    got.push(...brandGot()); const flown = run && run.trip && run.waves.length >= F.trips.WAVES; let c = over ? heatCard(got) : flown ? tripCard(got) : { got, home: homeWord(), lesson: !!lesson, head: first && !whole ? 'Goal reached' : '' }; const J = f && f.judge, why = !J ? '' : f.how === 'fell' && J.clean - f.marks >= 0.8 ? `Pulled out clean, that was a ${J.clean.toFixed(1)}. A fall never scores more than ${F.judge.FALL}.` : f.how === 'sank' && J.clean - f.marks >= 0.8 ? `You sank before it was finished. Pulled out clean, that was a ${J.clean.toFixed(1)}.` : f.how === 'clean' && f.marks < 8 ? F.judge.HINT[J.low] : '';
    if (J && !lesson && !over) c.judge = { score: f.marks, word: F.judge.word(f.marks), parts: F.judge.five(J) }; if (f && !lesson && !over && !whole) c.near = nearly(f);
    if (flown) return c; if (run && run.trip) { const n = F.trips.WAVES - run.waves.length; c.keep = true; c.tip = `${why ? why + ' ' : ''}${n} ${n === 1 ? 'wave' : 'waves'} left. ${F.trips.two(run.waves).toFixed(1)} so far.`; } else if (run && run.heat && !over) { c.tip = (why ? why + ' ' : '') + R.story(run.heat); c.keep = c.heat = true; } else if (why && !lesson && !over && !whole) c.tip = why;
    else if (run && !over && !whole && run.id !== 'daily' && [P.CLEAN, P.MADE, 'Rode it all the way', 'Ran out of water at the beach'].includes(g.why)) { const left = run.m.goals.filter((q, i) => !career.goals(run.id)[i]); if (left.length) c.tip = `Still to do: ${left.map(q => q.text[0].toLowerCase() + q.text.slice(1)).join(', and ')}.`; }
    if (whole) {
      const id = run.id; after = 'home'; c.last = true; if (id === 'daily') { const d = career.daily(); return { ...c, head: 'Challenge done', tip: d.streak > 1 ? `That is ${d.streak} days in a row. A new one tomorrow, and it pays more.` : 'A new one tomorrow. Do it two days in a row and it pays more.', only: 'Back to the lobby' }; }
      if (id !== 'heat') { const C = F.campaign, n = C.MISSIONS[C.MISSIONS.findIndex(m => m.id === id) + 1], ch = n.ch !== run.m.ch && C.CHAPTERS.find(q => q.id === n.ch).name; got.push((ch ? ch + ' is open' : 'Next mission open') + (C.BOOK[id] ? ', and new tricks in the trick book' : '')); } c = { ...c, head: 'Mission complete', tip: F.campaign.AFTER[id], only: id === 'heat' ? 'Finish' : 'Next mission' };
    }
    return c;
  }

  /* ---- replays: they are drawn from a copy, and the real game stands still until the card is gone ---- */
  const reel = F.replay.create(ui, { wind: WIND, ready: () => cardUp() && !paused && !ended?.out && reelT > 0.4, full(b) { screens.setBlocked(b); showBars(); if (!b) canvas.focus({ preventScroll: true }); } }); let reelT = 0;
  const burst = (x, y, z, p, vx, vy, vz) => { dots.burst(x, y, z, p, vx, vy, vz); reel.tape.burst(g.t, x, y, z, p, vx, vy, vz); }, cardUp = () => playing && !inLocker && !lesson && !$('down-card').hidden;
  // True while a replay has the picture. It lives and dies with the card, so nothing can leave it running. The fall gets a moment to finish first.
  function replaying(dt) {
    if (!cardUp() || ended && ended.out || !reel.has(g)) { if (reel.on) reel.stop(); reel.offer(false); reelT = 0; return false; }
    reel.offer(true); reelT += dt; if (!reel.on && !(reelT > 1.3 && reel.roll())) return false;
    input.update(dt, 'down'); touch.update('down', false); reel.step(dt); return true;
  }
  function drawReel() {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight), s = Q.scale, G = reel.game, keep = [sledPsi, sledTh, sledY, sledT, driver, lift, sway];
    try {
      [sledPsi, sledTh, sledY, sledT] = reel.sled || [null, 0, 0, G.t]; driver = G.drv; lift = null; sway = reel.sway; lens = reel.view(w / h);
      E.begin(lens, G.t % F.waveglsl.period, Math.round(w * s), Math.round(h * s)); const fell = G.fell && G.fell.pose(), k = G.ski, r = G.rider, jet = onJet(G.mode); if (!fell && !jet) pose(G); figures(G, fell); reel.sled = [sledPsi, sledTh, sledY, sledT];
      const fx = jet ? k.x : G.on ? (r.x + k.x) / 2 : fell ? fell.head[0] : r.x, fz = jet ? k.z : G.on ? (r.z + k.z) / 2 : fell ? fell.head[2] : r.z; E.finish({ focus: { x: fx, y: P.height(fx, fz, G.t) + 0.6, z: fz, r: G.on || G.mode === 'rescue' ? 13 : 7.5 }, wake: reel.wake, dots: reel.dots });
    } finally { [sledPsi, sledTh, sledY, sledT, driver, lift, sway] = keep; lens = cam; }
  }

  function update(dt) {
    if (replaying(dt)) return;
    input.update(dt, !playing ? 'down' : g.mode === 'solo' ? 'rescue' : g.mode);
    acc = Math.min(acc + dt, 0.05);
    while (acc >= DT) {
      acc -= DT;
      if (show) { ctl.gas = ctl.steer = ctl.fwd = ctl.lean = 0; ctl.sx = ctl.sy = undefined; ctl.release = ctl.pump = releaseReq = pumpReq = false; }
      else if (playing && !bot) {
        ctl.gas = clamp(input.gas + (input.touchGas || 0), -1, 1); ctl.steer = clamp(input.steer + (input.touchSteer || 0), -1, 1);
        ctl.fwd = input.fwd; ctl.lean = input.lean; ctl.sx = input.dot.x; ctl.sy = input.dot.y; ctl.release = releaseReq; ctl.tricks = true; if (releaseReq && g.mode === 'rescue' && !g.canDrop && g.phase === 'carry') late = 1.6; ctl.pump = pumpReq;
      } else { ctl.sx = ctl.sy = undefined; ctl.tricks = false; auto(g, ctl, DT); }
      const still = g.pumpT < 0; P.stepGame(g, DT, ctl); if (g.mode === 'ride') { g.far = (g.rideT < 0.05 ? 0 : g.far || 0) + g.rider.V * DT; g.fast = g.rideT < 0.05 ? g.rider.V : Math.max(g.fast || 0, g.rider.V); } releaseReq = pumpReq = false; if (still && g.pumpT >= 0) audio.event('pump');
    }
    if (playing) score(dt);
    if (!!g.rider.air !== flying) { flying = !!g.rider.air; if (flying) audio.event('jump'); else if (g.rider.land) { audio.event('land'); kick = clamp(0.03 + 0.032 * Math.abs(g.rider.clrv || 0), 0.05, 0.26); kickT = 0; } }
    if (g.mode !== lastMode) {
      if (g.mode === 'ride') { audio.event('release'); }
      if (g.mode === 'down' && g.why === P.CLEAN) { tumble = null; tumT = 0; g.held = false; audio.event('goal'); }
      else if (g.mode === 'down') {
        tumble = F.tumble.create({ suit: kitParts.suit.a, goofy: opt.stance === 'goofy' }); tumble.start(g.rider, g.slip || g.why, undefined, bodyNow()); tumT = 0; if (P.made(g.why)) audio.event('goal'); else health.fall(P.parts(g.rider.x, g.rider.z, g.t).H); pinnedBy = -1; g.held = false; audio.event('splash');
        kick = Math.min(0.3, 0.02 * g.rider.V); kickT = 0;
      }
      if (g.mode === 'tow') { cam.glide(); tumble = null; lift = null; screens.cue(''); wake.reset(); sledPsi = null; coach.reset(); wasUp = false; ui.classList.remove('go'); }
      lastMode = g.mode; ui.classList.toggle('towing', g.mode === 'tow' || onJet(g.mode)); showBars();
    }
    // the ski in the surf: noise, spray and a jolt; and if it rolls, the driver goes in too
    { const k = g.ski, near = Math.hypot(k.x - g.rider.x, k.z - g.rider.z) < 60 || g.on || onJet(g.mode);
      if (k.slam > 0.15 && near) { burst(k.x, P.height(k.x, k.z, g.t), k.z, 0.8 + 1.6 * k.slam, k.vx * 0.6, 0.3, k.vz * 0.6); if (g.on || onJet(g.mode)) { kick = 0.05 + 0.13 * k.slam; kickT = 0; audio.event('slam', k.slam); } k.slam = 0; }
      if (g.skiHit) { const h = g.skiHit; g.skiHit = null; burst(k.x, P.height(k.x, k.z, g.t) + 0.3, k.z, h === 'punch' ? 2.2 : 3.4, k.vx * 0.4, 1.2, k.vz * 0.4); kick = h === 'punch' ? 0.16 : 0.30; kickT = 0; audio.event('splash'); }
      if (k.flip && !driver) { if (k.flip.why && near) { burst(k.x, P.height(k.x, k.z, g.t) + 0.3, k.z, 3.2, k.vx * 0.4, 1.2, k.vz * 0.4); kick = 0.26; kickT = 0; audio.event('splash'); } driver = F.tumble.create({ goofy: false }); driver.start({ x: k.x, y: k.y + (k.flip.why ? 0.3 : 0.6), z: k.z, psi: k.psi, th: 0, ph: 0.3 * k.flip.dir, vx: k.vx * 0.8 + 1.5 * k.flip.dir, vy: 2.4, vz: k.vz * 0.9, stand: 1 }, 'Tipped over sideways', undefined, driverNow()); }
      if (driver) { driver.look = [k.x, k.z]; { const h = driver.pose().head, x = k.x - h[0], z = k.z - h[2], d = Math.hypot(x, z); if (d > 1.7) { const m = Math.min(1, dt * (0.6 + 1.5 * Math.max(0, d - 1.7))) * (d - 1.7) / d; driver.tug(x * m, z * m); } } driver.step(dt, g.t, P.height, P.foam); for (const e of driver.events) burst(e.x, e.y, e.z, e.power, 0, 1, 0); driver.events.length = 0; if (!k.flip || k.flip.up > 1.05) driver = null; } }
    if (g.spill) { tumble = F.tumble.create({ suit: kitParts.suit.a, goofy: opt.stance === 'goofy' }); tumble.shown = true; tumble.start({ x: g.spill.x, y: g.ski.y + 0.4, z: g.spill.z, psi: g.ski.psi, th: 0, ph: 0.4, vx: g.ski.vx, vy: 2, vz: g.ski.vz, stand: 0.6 }, 'Dragged through whitewater'); tumT = 0; lift = null; g.spill = null; audio.event('splash'); }
    if (g.mode === 'rescue') {
      if (tumble) tumble.look = [g.ski.x, g.ski.z];
      if (g.phase === 'carry' && !lift && tumble) { const h = tumble.pose().head; lift = { t: 0, p: h }; tumble = null; audio.event('slam', 0.1); burst(h[0], P.height(h[0], h[2], g.t), h[2], 0.8, g.ski.vx, 0, g.ski.vz); }
      if (lift) lift.t += dt;
      if (releaseReq) releaseReq = false;
      late -= dt;
      const go = g.canDrop, inside = g.phase === 'carry' && !go && !g.dropping;
      screens.cue(g.dropping || ended || lesson && !(go) ? '' : g.phase === 'fetch' && g.held ? 'Held under. He will come up soon' : g.phase === 'fetch' && health.low ? 'He is fading. Get to him now' : g.phase === 'fetch' ? (Math.hypot(g.rider.x - g.ski.x, g.rider.z - g.ski.z) > 16 ? 'Drive to him' : 'Pull up beside him, slowly') : go ? 'Drop him in' : late > 0 ? 'Not in here. Get out past the break first' : 'Take him out past the break', go ? 'Space' : ''); if (go !== ui.classList.contains('go')) { ui.classList.toggle('go', go); if (go) audio.event('up'); }
    }
    if (playing) wellness(dt); if (playing && campaign && !carded) career.sponsors.tick(dt);      // time on the water, for a sponsor he signed with
    if (!tumble && g.mode === 'down') tumT += dt;
    if (tumble) {
      tumT += dt; tumble.step(dt, g.t, P.height, P.foam); { const h = tumble.pose().head, over = h[2] - P.shoreZ(h[0]) + 14; if (over > 0) { tumble.tug(0, -over); h[2] -= over; } g.swim = [h[0], h[2]]; const w = P.parts(h[0], h[2], g.t);
        if (!tumble.held && P.foamOf(w, w.s) > 0.3 && w.id !== pinnedBy && tumT > 0.15) { pinnedBy = w.id; const s = P.pinned(w.H); tumble.hold(s, P.sweep(h[0], w)); health.wave(w.H, s); } g.held = tumble.held || health.out; }      // a broken wave on top of him holds him down, once each, takes him along with it, and costs him
      for (const e of tumble.events) burst(e.x, e.y, e.z, e.power, 0, 1, 0); tumble.events.length = 0;
    }
    {
      if (playing && !ended && tumT > (g.why === P.CLEAN ? 1.3 : 0.9) && !carded && g.mode === 'down') { carded = true; 
        if (g.wasRide) shortRides = g.rideT < 9 ? shortRides + 1 : 0;
        const nudge = level !== 'easy' && shortRides >= 3; if (nudge) shortRides = 0;
        const facts = rideFacts(), c = card(); if (c.only) input.unlock(); showCard(g.why, g.wasRide, c.tip || (nudge ? (level === 'hard' ? 'Medium' : 'Easy') + ', in settings, does more of the balancing while you get the feel.' : undefined), c.facts || facts, { ...c, next: !run && !lesson && !alone() });
      }
    }
    g.look += ((g.mode === 'tow' && Math.sin(g.t * 0.75) > 0.78 ? 1 : 0) - g.look) * Math.min(1, dt * 4);
    wake.update(g, dt); dots.fromGame(g, dt); dots.step(dt, g.t, P.height, WIND);
    const push = P.push(g.rider);
    if (playing) {
      if (g.up && !wasUp) audio.event('up'); wasUp = g.up;
      if ((g.mode === 'tow' && g.stress && g.hold < 0.8) || (g.mode === 'ride' && g.rider.skid > 0.3)) audio.event('warn');
      const c = coach.update(g, push, dt), go = g.mode === 'rescue' ? ui.classList.contains('go') : !!c && c.tone === 'go';                 // no words: the map lights up when it is time to let go
      if (go !== ui.classList.contains('go')) { ui.classList.toggle('go', go); if (go) audio.event('up'); }
      if (input.range !== range) { range = input.range; store.set('range', range); }
      showBars(); hud.update(g, input, push, health.v); radar.update(g, push);      // checked every frame: whichever way he got here, the bars are there when he is on the rope, on the wave or out on the ski
      audio.update(g, dt, push, health.v);
    }
    if (playing && !show && !lesson) reel.record(g, (g.mode === 'down' || g.mode === 'rescue') && tumble, g.ski.flip && driver);
    touch.update(!playing ? 'down' : onJet(g.mode) ? 'tow' : g.mode, g.mode === 'rescue' ? g.canDrop : g.up, g.mode === 'rescue' ? 'Drop him' : g.mode === 'solo' ? '-' : 'Let go');
  }


  // Him on the sled, coming aboard with a heave, and his board strapped on behind.
  const lying = {};
  function onSled(g) {
    const L = kitParts.ski.sled, u = lift ? clamp(lift.t / 0.7, 0, 1) : 1, e = u * u * (3 - 2 * u), o = E.at(mSled, [0, 0.155, -0.12 - L.len * 0.47]), p = lift ? lift.p : o;
    const x = p[0] + (o[0] - p[0]) * e, z = p[2] + (o[2] - p[2]) * e, y = p[1] - 0.25 + (o[1] - p[1] + 0.25) * e + 0.35 * Math.sin(Math.PI * e);
    m2h.set(mSled); m2h[12] = x; m2h[13] = y; m2h[14] = z; human(Object.assign(F.rider.prone({ t: g.t, V: g.ski.V, half: L.half, len: L.len, u, S: lying, vy: g.ski.vy, dt: lying.t === undefined ? 0 : g.t - lying.t }), { hair: windy(g.ski.V, g.t) }), m2h, { id: kitParts.rider.id, suit: kitParts.suit.a, wet: 1 });
    lying.t = g.t;
    const b = E.at(mSled, [L.half + 0.10, 0.20, -L.len * 0.66]); E.matrix(m3, b[0], b[1], b[2], sledPsi, sledTh, -1.42); E.draw(M.board, m3); E.draw(M.foil, m3);
  }
  // The driver, with his weight on his legs and one eye on the foiler: now and then on the rope, all the time once he has let go
  // his joints in the world, as he was drawn last, moved along to where he is now
  const inWorld = (j, m, dx, dy, dz) => { const o = {}; for (const n in j) { const p = o[n] = E.at(m, j[n]); p[0] += dx; p[1] += dy; p[2] += dz; } return o; };
  function bodyNow() { if (!his || !his.j || !his.j.hc) return null; const r = g.rider, dx = r.x - m3[12], dy = r.y - m3[13], dz = r.z - m3[14]; return Math.hypot(dx, dy, dz) > 3 ? null : inWorld(his.j, m2h, dx, dy, dz); }
  function driverNow() { const k = g.ski, dx = k.x - m1[12], dy = k.y - m1[13], dz = k.z - m1[14]; return !seat.j || seat.g !== g || Math.hypot(dx, dy, dz) > 3 ? null : inWorld(seat.j, m1, dx, dy, dz); }
  const seat = {}, seek = { id: '', look: 0, mate: 0 };
  function helm(g, k) {
    const r = g.rider, id = kitParts.ski.id, dt = seat.g === g && seat.id === id ? g.t - seat.at : NaN, a = Math.atan2(r.x - k.x, r.z - k.z) - k.psi, b = Math.atan2(Math.sin(a), Math.cos(a)), far = Math.hypot(r.x - k.x, r.z - k.z); seat.g = g; seat.id = id; seat.at = g.t;
    seek.id = id; seek.mate = Math.abs(b) > 2.7 ? (seek.mate < 0 ? -Math.abs(b) : Math.abs(b)) : b; seek.look = bare(g) ? 0 : g.mode === 'ride' || g.mode === 'rescue' && g.phase === 'fetch' ? P.step(2, 6, far) * (1 - P.step(60, 110, far)) : g.look; F.jetski.feel(seat, k, dt, seek); return F.jetski.driverPose(k, g.t, 0, id, seat);
  }
  // nobody but the driver: just the ski, on the water or in the lobby
  const bare = g => g.mode === 'solo' || g === hg && alone();
  // Everyone and everything on the water, for the game g.
  function figures(g, fell) {
    const k = P.seen(g.ski), r = g.rider, who = cast(), DR = { id: who.driver, suit: F.gear.hue(kit, who.driver), wet: 0.4 };
    E.matrix(m1, k.x, k.y, k.z, k.psi, k.pit, k.rol); drawSki(k, m1, bare(g) ? 'bare' : true);
    if (k.flip && driver) human(driver.pose().body, null, { ...DR, sub: true, hide: lens.kind === 'first' }); else { const d = helm(g, k); d.hair = windy(k.V, g.t + 3); human(d, m1, { ...DR, hide: onJet(g.mode) && lens.kind === 'first' }); }
    if (fell) {
      const t = fell, b = t.board; E.matrix(m3, b.x, b.y, b.z, b.psi, b.th, b.ph); E.draw(M.board, m3, true); E.draw(M.foil, m3, true); human(t.body, null, { id: who.rider, wet: 1, suit: kitParts.suit.a, sub: true, hide: lens.kind === 'first' && g.mode === 'down' });
    } else if (g.mode === 'rescue') { onSled(g); } else if (!bare(g)) {
      E.draw(M.board, m3); E.draw(M.foil, m3, true);
      his.hair = windy(g.on ? k.V : r.V, g.t); human(his, m2h, { id: who.rider, wet: 1, suit: kitParts.suit.a, sub: true, hide: lens.kind === 'first' });
      if (g.on) {                                                    // rope: a sagging line of short tubes
        const a = k.fly ? E.at(m1, [0, 0.75, -(kitParts.ski.phys.TAIL || 1.3)]) : g.rope.a, b = g.rope.b, sag = Math.sqrt(Math.max(0, P.ROPE - g.rope.d)) * 0.55 + 0.04; let o = a;
        for (let i = 1; i <= 10; i++) { const u = i / 10, x = a[0] + (b[0] - a[0]) * u, z = a[2] + (b[2] - a[2]) * u; let y = a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u); y = Math.max(y, P.height(x, z, g.t) + 0.02); const n = [x, y, z]; const w = lens.kind === 'first' ? 0.007 : 0.013; E.put(o, n, w, w, i > 9 ? [1, 0.36, 0.24] : [1, 0.86, 0.35]); o = n; }
        const hx = -Math.cos(r.psi) * 0.2, hz = Math.sin(r.psi) * 0.2; E.put([b[0] + hx, b[1], b[2] + hz], [b[0] - hx, b[1], b[2] - hz], 0.0165, 0.0165, [0.1, 0.16, 0.2]);
      }
    }
    const b = g.boat; if (b && Math.hypot(b.x - r.x, b.z - r.z) < 700) {
      const o = F.boat.place(b, g.t); E.matrix(mb, o.x, o.y, o.z, o.psi, o.th, o.ph); E.draw(M.support, mb);
      if (Math.hypot(b.x - r.x, b.z - r.z) < 160) for (const c of F.boat.crew(g.t)) { const p = E.at(mb, c.at); E.matrix(m2, p[0], p[1], p[2], o.psi + c.turn, o.th, o.ph); human(c.body, stretch(m2, tall(who.boat)), { id: who.boat, suit: F.gear.hue(kit, who.boat) }); }
    }
    for (const o of F.scenery.place(g, g.t, lens.pos)) { E.matrix(m2, o.x, o.y, o.z, o.psi || 0, o.th || 0, o.ph || 0, o.s || 1); if (o.mirror) { m2[0] *= -1; m2[1] *= -1; m2[2] *= -1; } E.draw(M[o.mesh], m2); }
  }
  // The one riding the wave in front, with his name and the score so far over his head
  const m4 = new Float32Array(16), m5 = new Float32Array(16); let tagged = false;
  function rival() {
    const o = playing && field.rider; if (!o) { if (tagged) { tagged = false; screens.marks([]); } return; }
    const r = o.r, far = Math.hypot(r.x - cam.pos[0], r.z - cam.pos[2]), who = cast(), id = o.body !== who.rider || o.body === 'caitlin' ? o.body : o.body === 'tanner' ? 'grayson' : 'tanner', deck = kitParts.board.thick + 0.007;
    if (show || far < 420) { E.matrix(m4, r.x, r.y, r.z, r.psi, r.th, r.ph); E.draw({ ...M.board, art: 0, brand: 0 }, m4); E.draw(M.foil, m4, true); const b = F.rider.ride(o.body2 || (o.body2 = {}), { rider: r, t: g.t, mode: 'field' }, {}); b.hair = windy(r.V, g.t); E.matrix(m5, m4[12] + m4[4] * deck, m4[13] + m4[5] * deck, m4[14] + m4[6] * deck, r.psi, r.th, r.ph, tall(id)); human(b, m5, { id, wet: 1, suit: o.suit, look: null }); }
    if (show) { screens.marks([]); return; } const w = canvas.clientWidth, h = canvas.clientHeight, q = E.project([r.x, r.y + 2.3 + far * 0.012, r.z]); tagged = true; screens.marks(q && q[0] > 0.05 && q[0] < 0.95 && q[1] > 0.08 && q[1] < 0.8 ? [{ id: 'foe', x: q[0] * w, y: q[1] * h, text: o.score.toFixed(1), sub: o.foe.name }] : []);
  }
  // How he stands, crouches or hangs off the rope right now. Returns where his eyes are.
  let sway = {};
  function pose(g) {
    const r = g.rider;
      E.matrix(m3, r.x, r.y, r.z, r.psi, r.th, r.ph);
      const deck = kitParts.board.thick + 0.007, s = tall(kitParts.rider.id), hand = E.inv(m3, g.rope.b); hand[1] -= deck; for (let i = 0; i < 3; i++) hand[i] /= s;
      his = F.rider.ride(sway, g, { hand, goofy: opt.stance === 'goofy' });      // his weight and how he holds on: mod/rider.js
      E.matrix(m2h, m3[12] + m3[4] * deck, m3[13] + m3[5] * deck, m3[14] + m3[6] * deck, r.psi, r.th, r.ph, s);
      const o = [m2h[12], m2h[13], m2h[14]], way = v => { const a = E.at(m2h, v); return [(a[0] - o[0]) / s, (a[1] - o[1]) / s, (a[2] - o[2]) / s]; };
      return { p: E.at(m2h, his.eye.p), f: way(his.eye.f), u: way(his.eye.u) };
  }
  // Move the camera, working out his pose on the way. Returns the ragdoll's pose after a fall.
  function aim(dt, aspect) {
    cam.update(g, dt, aspect);
    const k = g.ski, r = g.rider; let fell = null, eye;
    if (g.mode === 'rescue' && tumble) fell = tumble.pose();
    if (g.mode === 'down' && tumble) { fell = tumble.pose(); eye = fell.eye; }
    else if (onJet(g.mode)) { const q = P.seen(k); E.matrix(m1, q.x, q.y, q.z, q.psi, q.pit, q.rol); if (k.flip && driver) { const q = driver.pose().eye; eye = { p: q.p, f: q.f, u: [0, 1, 0] }; } else eye = { p: E.at(m1, kitParts.ski.id === 'stand' ? [0, 1.52, -0.60] : [0, 1.40, 0.14]), f: [0, 0, 1], u: [0, 1, 0] }; }      // you are the driver now
    else eye = pose(g);
    cam.finish(g, dt, eye);
    return fell;
  }
  function draw(dt) {
    if (reel.on) return drawReel();
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight), s = Q.scale;
    const fell = aim(dt, w / h), k = g.ski, r = g.rider;
    if (kickT < 0.7 && !calmView && opt.shake) { kickT += dt; const a = kick * Math.exp(-7 * kickT); cam.pos[1] += a * Math.sin(kickT * 34); cam.target[1] += a * 0.7 * Math.sin(kickT * 34 + 0.8); }   // a jolt when he hits the water
    cam.clock = g.t; cam.rush = opt.shake && !calmView && g.mode !== 'down' ? P.step(7.5, 12.5, g.on || onJet(g.mode) ? k.V : r.V) * (cam.kind === 'drone' ? 0 : 1) : 0;
    let view = cam; if (show && show.pos && field.rider) {           // from the water in front of him, on a long lens
      const o = field.rider.r, d = show.d, [x, , z] = show.pos; view = { pos: [x, Math.max(show.y, P.height(x, z, g.t) + 0.7), z], target: [o.x - d * 1.2, o.y + 0.9, o.z], up: null, roll: 0, fov: 0.72, clock: g.t, rush: 0 };
    }
    E.begin(view, g.t % F.waveglsl.period, Math.round(w * s), Math.round(h * s));
    figures(g, fell); rival();
    // shadows follow the two of them; a tighter box, and so a sharper shadow, once he is on his own
    const fx = onJet(g.mode) ? k.x : g.on ? (r.x + k.x) / 2 : fell ? fell.head[0] : r.x, fz = onJet(g.mode) ? k.z : g.on ? (r.z + k.z) / 2 : fell ? fell.head[2] : r.z;
    E.finish({ focus: view !== cam ? { x: field.rider.r.x, y: field.rider.r.y, z: field.rider.r.z, r: 6 } : { x: fx, y: P.height(fx, fz, g.t) + 0.6, z: fz, r: g.on || g.mode === 'rescue' ? 13 : 7.5 }, wake, dots });
  }

  let tempo = 1; const px1 = new Uint8Array(4);
  function frame(now) {
    requestAnimationFrame(frame);
    const ms = now - last; last = now; if (paused || document.hidden) return;
    Q.frame(ms); if (Q.changed || Q.fresh) { Q.fresh = false; E.setGrid(Q.gridN); E.setDetail(Q.tier); dots.limit = Q.particleMax; }
    let dt = clamp(ms / 1000, 0, 0.05); { const air = playing && (g.rider.air || g.mode === 'solo' && g.ski.fly && g.ski.fly.on); tempo += ((air ? 0.8 : 1) - tempo) * Math.min(1, dt * 6); if (playing) dt *= tempo; }   // time stretches a little in the air
    if (!playing || inLocker) audio.home(playing ? null : hg, dt, !!inLocker);
    try { if (reel.on && !cardUp()) reel.stop(); if (inLocker) { g.t += dt; drawLocker(dt); } else if (!playing) { g.t += dt; drawHome(dt); touch.update('down', false); } else { update(dt); draw(dt); }
      if (Q.probe) { let best = 1e9; const done = () => E.gl.readPixels(0, 0, 1, 1, E.gl.RGBA, E.gl.UNSIGNED_BYTE, px1); done(); for (let i = 0; i < (best > 200 ? 1 : 3) && (i === 0 || best < 60); i++) { const t = performance.now(); if (inLocker) drawLocker(0); else if (!playing) drawHome(0); else draw(0); done(); best = Math.min(best, performance.now() - t); } Q.report(best); last = performance.now(); } } catch (e) { if (!err) { err = e; console.error(e); screens.showError('Something broke: ' + e.message); } }
  }
  window.TowFoil = { reel, get state() { return { paused, carded, tumT, after, inLocker: !!inLocker, show: !!show, lastMode, tumble: !!tumble }; }, E, human, career, tricks, get lobby() { return lobby; }, get run() { return run; }, health, get lesson() { return lesson; }, get ended() { return ended; }, keys(c, on) { dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, key: c })); }, setOpt, opt, settings, goHome, rescue, homeStart, get lift() { return lift; }, get tumble() { return tumble; }, drawHome, setMode, openLocker() { openPage(locker); }, openRiders() { openPage(riders); }, openShop(at) { openPage(shop, at); }, shop, closeLocker, useKit, drawLocker, get g() { return g; }, set bot(b) { bot = !!b; auto = F.auto.create(b === true ? { side: 1 } : b || {}); }, play, restart, Q, cam, stepOnly(d) { update(d); if (!reel.on) aim(d, canvas.clientWidth / canvas.clientHeight); }, step(sec) { for (let i = 0; i < sec * 60; i++) { update(1 / 60); aim(1 / 60, canvas.clientWidth / canvas.clientHeight); } draw(1 / 60); }, freeze(b) { paused = b; },
    pose(zp, d, s, hdg, view) {                                      // test hook: put the rider on the wave and look from a chosen side
      const r = g.rider, sd = Math.sign(hdg) || 1; g.t = (zp + 8 * P.W.L) / P.W.C; r.z = zp + s; r.x = sd * (d + Math.max(0, zp) * P.W.PEEL / P.W.C);
      r.psi = hdg; const V = 8.8; r.vx = V * Math.sin(hdg); r.vz = V * Math.cos(hdg); r.vy = 0; const w = P.water(r.x, r.z, g.t); r.y = w.h + 0.42; r.th = Math.atan(w.hx * Math.sin(hdg) + w.hz * Math.cos(hdg)); r.ph = -0.15 * sd; r.stand = 1; r.wet = 0;
      g.mode = 'ride'; g.on = false; g.rideT = 5; g.ski.x = -300; lastMode = 'ride'; dots.clear(); wake.reset(); for (let i = 0; i < 40; i++) { dots.fromGame(g, 0.016); dots.step(0.016, g.t, P.height, WIND); }
      cam.reset(g, canvas.clientWidth / canvas.clientHeight);
      const real = cam.update; if (view) { const [yaw, dist, up, tup, fov] = view; cam.update = () => { cam.pos = [r.x - dist * Math.sin(yaw), Math.max(r.y - 0.42 + up, P.height(r.x - dist * Math.sin(yaw), r.z - dist * Math.cos(yaw), g.t) + 0.5), r.z - dist * Math.cos(yaw)]; cam.target = [r.x + 1.5 * Math.sin(yaw), r.y - 0.42 + tup, r.z + 1.5 * Math.cos(yaw)]; cam.fov = fov; cam.roll = 0; }; }
      draw(1 / 60); cam.update = real;
    }, setSpot: toSpot,
    // test hook: the break of a wave of size row n, crest at zp, seen from an offset [along the peel, up, towards shore] from the lip
    shot(o) {
      const W = P.W, n = o.n || 0, sd = o.side || -1, c = o.zp; let t = 0; for (let q = 6; q < 6 + P.NW; q++) if (P.waveId(c, (c + q * W.L) / W.C) === n) { t = (c + q * W.L) / W.C; break; }
      g.t = t; const cz = o.zp;
      const V = (W.both || sd < 0 ? W.PEEL : W.PEEL2) * P.FAST[n], x = P.OFF[n] + sd * (Math.max(0, o.zp - W.B0) / W.C * V), r = g.rider;
      r.x = o.rider ? x + sd * o.rider[0] : x + sd * 60; r.z = cz + (o.rider ? o.rider[1] : 30); g.ski.x = r.x + 500; g.ski.z = r.z; g.on = false; g.mode = 'ride'; lastMode = 'ride'; g.boat = null; const ps = o.rider ? sd * (o.rider[2] ?? 1.2) : sd; const w = P.water(r.x, r.z, t); r.y = w.h + 0.45; r.psi = ps; r.th = Math.atan(w.hx * Math.sin(ps) + w.hz * Math.cos(ps)); r.ph = -0.12 * sd; r.vx = 9 * Math.sin(ps); r.vz = 9 * Math.cos(ps); r.stand = 1; r.wet = 0; r.V = 9;
      dots.clear(); wake.reset(); for (let i = 0; i < (o.spray ?? 60); i++) { dots.fromGame(g, 0.02); dots.step(0.02, g.t, P.height, WIND); }
      cam.reset(g, 1.6); const real = cam.update, fin = cam.finish; cam.finish = () => {};
      cam.update = () => { cam.pos = [x + sd * o.eye[0], o.eye[1], cz + o.eye[2]]; cam.target = [x + sd * o.at[0], o.at[1], cz + o.at[2]]; cam.fov = o.fov || 0.9; cam.roll = 0; cam.up = null; }; draw(1 / 60); cam.update = real; cam.finish = fin; return [x, cz, g.t, P.SIZE[n], P.HOL[n]].map(v => +v.toFixed(2)).join(' ');
    }, dots, wake, field, get err() { return err; } };
  const honours = F.honours.create(ui, { career, open() { input.unlock(); }, close() { canvas.focus({ preventScroll: true }); } });
  // The lobby: Campaign, Tour or Free Play
  lobby = F.lobby.create(ui, { career, spots: Object.fromEntries(F.spots.IDS.map(id => { const q = P.SPOTS[id], ft = a => Math.round(a * (q.H0 + q.H1) * 3.281); return [id, { name: F.spots.LOOKS[id].name, size: `${ft(q.low)} to ${ft(q.high)} ft` }]; })),
    level: () => level, book() { openPage(locker, 'book'); }, solo: () => solo, setSolo(b) { solo = b; store.set('solo', b ? 1 : 0); }, mode: setGame, mission() { toSpot(lobby.spot); }, today() { today = true; if (!campaign) { campaign = true; useKit(mine(career.kit())); } play(); }, cups() { if (!inLocker) honours.open(); }, shop(at) { openPage(shop, at); } });
  function setGame(m) {
    campaign = m !== 'free'; store.set('game', m); let own; try { own = JSON.parse(store.get('kit', 'null')); } catch (e) { own = null; }
    useKit(mine(campaign ? career.kit(lobby.spot) : own)); toSpot(campaign ? lobby.spot : store.get('spot', 'napali'));
  }
  g = P.newGame(level); { const m = store.get('game', 'campaign'); lobby.mode = m; if (m !== 'free') setGame(lobby.mode); } career.link(window.claude);
  showBest(); fresh(); homeStart(); camY = 99; screens.showStart(); requestAnimationFrame(t => { last = t; frame(t); });
});
