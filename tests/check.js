// Run with: node tests/check.js
// Makes sure the game still starts and plays: every file reads, the waves agree, and a test driver can tow, ride and drive over waves at every spot.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), root = path.join(__dirname, '..');
let bad = 0; const say = (ok, what, why) => { console.log((ok ? 'OK    ' : 'BROKEN ') + what + (ok || !why ? '' : '\n        ' + why)); if (!ok) bad++; };
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), used = [...page.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
for (const f of used) if (!fs.existsSync(path.join(root, f))) say(false, f, 'index.html asks for this file and it is missing');
const files = [...fs.readdirSync(root), ...fs.readdirSync(path.join(root, 'mod')).map(f => 'mod/' + f)].filter(f => f.endsWith('.js'));
let fine = true; for (const f of files) { try { execFileSync(process.execPath, ['--check', path.join(root, f)], { stdio: 'pipe' }); } catch (e) { fine = false; say(false, f, String(e.stderr).split('\n').slice(0, 4).join(' ')); } }
if (fine) say(true, 'every file can be read (' + files.length + ')');
try { execFileSync(process.execPath, [path.join(__dirname, 'waves-match.js')], { stdio: 'pipe' }); say(true, 'the waves you see match the waves you ride'); } catch (e) { say(false, 'the waves you see match the waves you ride', 'physics.js and mod/waveglsl.js hold the same formulas and must be changed together. ' + String(e.stdout).trim()); }
try {
  const P = require('../physics.js'), G = require('../gear.js'), auto = require('../auto.js'), DT = 1 / 240, sound = o => ['x', 'y', 'z', 'vx', 'vy', 'vz', 'psi'].every(k => Number.isFinite(o[k]));
  for (const spot of Object.keys(P.SPOTS)) for (const ski of G.PARTS.ski) {
    P.setSpot(spot); G.use({ ...G.DEFAULT, ski: ski.id }); let rides = 0, broken = '';
    for (let i = 0; i < 8 && !broken; i++) { const g = P.newGame('easy'), drive = auto.create({ side: -1 }), c = {}; g.t += i * 31; for (let j = 0; j < 240 * 110 && g.mode !== 'down' && g.rideT < 5; j++) { drive(g, c, DT); P.stepGame(g, DT, c); if (!sound(g.rider) || !sound(g.ski)) { broken = 'a position stopped being a number after ' + (j * DT).toFixed(1) + ' s'; break; } } if (g.rideT >= 5) rides++; }
    say(!broken && rides >= 3, P.SPOTS[spot].name + ', ' + ski.name + ': caught ' + rides + ' of 8 waves', broken || 'the test driver should catch at least 3');
  }
} catch (e) { say(false, 'playing a few waves', e.stack.split('\n').slice(0, 3).join(' ')); }
try {                                                               // the ski in the air: real heights, tricks that have to be flown, and nothing that jumps when it leaves the water or comes back
  const P = require('../physics.js'), G = require('../gear.js'), DT = 1 / 240, TAU = 2 * Math.PI, W = P.W, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), dice = s => () => { s = s * 16807 % 2147483647; return s / 2147483647; };
  // one driver out through the waves. how: straight, flip (leans back just before the lip of a big one, then plays the spin with the arrow), late (only in mid-air), or keys at random
  const out = (ski, spot, how, runs, secs) => {
    P.setSpot(spot); G.use({ ...G.DEFAULT, ski }); const r = { landed: 0, crashed: 0, top: 0, air: 0, snap: 0, n: 0, mins: 0, lost: '' };
    for (let n = 0; n < runs && !r.lost; n++) {
      let t = 50 + n * 17.3, key = 0, st = 0, u = 1, hold = 0, was = null, f = null, goes = false; const rnd = dice(991 * n + 7), k = P.newSki((-90 + (n * 13) % 130) * W.k, W.B0 + 30 * W.k, Math.PI, t); k.free2 = 1; k.vz = -9;
      for (let j = 0; j < 240 * secs; j++) {
        t += DT; r.mins += DT / 60; const p = P.parts(k.x, k.z, t), lip = p.s > -3.5 ? Math.max(0, p.s - 1.5) / (W.C + Math.max(1, -k.vz)) : 9; st = k.fly ? 0 : Math.max(-1, Math.min(1, 2 * wrap(k.psi - Math.PI))); u = 1;
        if (how === 'random') { if ((hold -= DT) <= 0) { hold = 0.25 + rnd() * 1.5; const w = q => rnd() < q ? 1 : 0; r.u = w(0.55) - w(0.25); r.s = w(0.22) - w(0.22); } st = r.s; u = r.u; }
        else if (k.fly) { if (f !== k.fly) { f = k.fly; goes = Math.abs(f.lf) > 1.6; } u = how === 'late' ? f.t > 0.25 ? -1 : 0 : 0; if (how === 'flip' && goes) { const left = TAU - f.tf, will = Math.abs(f.wf) * f.tl; key = f.tf < 1.1 || left > will * 1.02 && left > 0.35 ? 1 : left < will * 0.93 ? -1 : 0; u = -key; } }
        else if (how === 'flip' && lip < 0.42 && p.H > 5.5) u = -1;
        const flying = !!k.fly; P.stunt(k, DT, t, st, u); k.steer = st; if (!k.fly) k.thr = Math.max(-0.35, Math.min(1, k.thr + (u > 0 ? 1.7 : u < 0 && how !== 'random' ? 0 : -2.6) * DT)); P.stepSki(k, DT, t);
        const q = P.seen(k), a = P.axes(q.psi, q.pit, q.rol); if (was && flying !== !!k.fly) r.snap = Math.max(r.snap, Math.hypot(q.x - was[0] - k.vx * DT, q.y - was[1] - k.vy * DT, q.z - was[2] - k.vz * DT) * 10, Math.hypot(a.f[0] - was[3], a.f[1] - was[4], a.f[2] - was[5]), Math.hypot(k.vx - was[6], k.vy - was[7], k.vz - was[8]) / 10); was = [q.x, q.y, q.z, ...a.f, k.vx, k.vy, k.vz];
        P.surf(k, DT, t); if (k.fly) { r.top = Math.max(r.top, k.fly.top); r.air = Math.max(r.air, k.fly.t); } if (k.did) { r.n++; if (k.did.turns) r.landed++; k.did = null; } if (k.flip) { if (k.flip.tip) r.crashed++; break; }
        if (![k.x, k.y, k.z, k.psi, k.pit].every(Number.isFinite)) { r.lost = 'the ski stopped being a number'; break; } if (k.z < -420 * W.k) break;
      }
    }
    return r;
  };
  const high = [], bad = []; for (const spot of Object.keys(P.SPOTS)) for (const ski of G.PARTS.ski) { const r = out(ski.id, spot, 'straight', 3, 22); high.push([r.top, ski.id, spot]); if (r.lost || r.top > 7 || r.air > 3.8 || r.snap > 0.12) bad.push(`${ski.name} at ${P.SPOTS[spot].name}: ${r.lost || r.top.toFixed(1) + ' m up, ' + r.air.toFixed(1) + ' s, snap ' + r.snap.toFixed(3)}`); }
  const best = high.sort((a, b) => b[0] - a[0])[0]; say(!bad.length && best[0] > 2, `no ski jumps higher than 7 m: the best was ${best[0].toFixed(1)} m, and nothing snaps on the way up or down`, bad.join('; ') || 'the jumps have gone flat');
  const flip = out('stand', 'peahi', 'flip', 10, 25), tow = out('tow', 'peahi', 'flip', 5, 25), late = out('stand', 'peahi', 'late', 6, 20), keys = out('stand', 'peahi', 'random', 12, 40);
  say(!flip.lost && flip.landed >= 4 && flip.landed > flip.crashed && flip.snap < 0.12, `a well-flown backflip lands on the Stand-up: ${flip.landed} landed, ${flip.crashed} crashed`, flip.lost || 'more of them should land than not');
  say(tow.landed === 0, 'the Tow 3-seat is too heavy to flip', tow.landed + ' landed'); say(late.landed + late.crashed === 0 || late.landed === 0 && late.crashed < 2, 'leaning back in mid-air never makes a flip', late.landed + ' landed, ' + late.crashed + ' crashed');
  say(keys.landed <= 2 && keys.n > 4, `random keys rarely land a trick: ${keys.landed} in ${keys.mins.toFixed(0)} minutes`, keys.landed + ' landed, ' + keys.n + ' jumps');
} catch (e) { say(false, 'the ski in the air', e.stack.split('\n').slice(0, 3).join(' ')); }
try {                                                               // the campaign opens one mission at a time and can be finished; a tour season always adds up
  const C = require('../mod/campaign.js'), R = require('../mod/rivals.js'), T = require('../mod/tour.js'), st = {}, c = C.create({ get: (k, d) => st[k] ?? d, set: (k, v) => { st[k] = v; } }); c.learn(); let why = '';
  const great = { time: 90, turns: 9, linked: 9, longest: 3, mult: 6, bestLine: 9000, pts: 12000, marks: 9.9, air: 2, fast: 20, tube: 2, how: 'clean', done: { cutback: 1, roundhouse: 1, spin: 1, air: 2 } };
  C.MISSIONS.forEach((m, i) => { if (c.next() !== m.id) why = why || m.id + ' did not open'; if (C.MISSIONS[i + 1] && c.open(C.MISSIONS[i + 1].id)) why = why || C.MISSIONS[i + 1].id + ' opened too early'; const r = c.begin(m.id); if (m.solo) c.live(r, { ...great, done: { jump: 5, flip: 1 } }, 'medium'); else { for (let n = 0; n < (m.heat ? 3 : 1); n++) c.rideEnd(r, great, 'medium'); if (m.heat) { R.settle(r.heat); c.heatDone(r, {}, 'medium'); } } if (!c.finished(m.id)) why = why || m.id + ' could not be finished'; });
  say(!why, 'the campaign opens in order and can be finished (' + C.MISSIONS.length + ' missions)', why);
  let s = T.blank(), odd = ''; const t = T.create(() => s, () => { s = T.tidy(JSON.parse(JSON.stringify(s))); });
  for (let q = 0; q < 60 && !odd; q++) { for (let i = 0; i < 3; i++) t.wave((q * 7 + i * 3) % 10); const o = t.finish(); if (o.stopOver) { const sum = o.board.reduce((a, b) => a + b.pts, 0), want = 4410 * (o.stop + 1); if (sum !== want) odd = 'stop ' + o.stop + ' handed out ' + sum + ' points, not ' + want; } }
  { const climb = (waves, n) => { let q = T.blank(), jump = ''; const u = T.create(() => q, () => { q = T.tidy(JSON.parse(JSON.stringify(q))); }); for (let i = 0; i < n; i++) { const at = q.tier; for (const v of waves) u.wave(v); const o = u.finish(); if (q.tier > at && !(o.seasonOver && o.rank === 1 && q.tier === at + 1)) jump = 'moved up without winning'; if (o.seasonOver && o.rank === 1 && at < 3 && q.tier === at) jump = 'won and did not move up'; } return { tier: q.tier, titles: q.titles, jump }; };
    const top = climb([9.8, 9.7, 9.6], 40), low = climb([0.5, 0.4, 0.3], 40), mid = climb([3.1, 3.4, 2.8], 60), w = top.jump || low.jump || mid.jump;
    say(!w && top.tier === 3 && [0, 1, 2, 3].every(i => top.titles.includes(i)) && low.tier === 0, 'only winning a season opens the next tour: ' + T.TIERS.map(x => x.name).join(', '), w || JSON.stringify({ top, low, mid })); }
  say(!odd && s.season > 3, 'the tour runs season after season', odd || 'it got stuck');
} catch (e) { say(false, 'the campaign and the tour', e.stack.split('\n').slice(0, 3).join(' ')); }
try {                                                               // the judges: a fall is never more than 3, a couple of turns is not a good wave, and a 9 takes nearly everything
  const J = require('../mod/judge.js'), M = (s, q) => s.split(' ').map(id => ({ id, q, line: 1 })), O = (time, speed, power, busy) => ({ time, speed, power, busy, size: 1 });
  const two = J.score(M('bottom tip top tip', 0.8), O(15, 1.15, 0.7, 0.6), 'clean', 1).score, good = J.score(M('bottom snap bottom tip roundhouse top snap', 0.65), O(35, 1.1, 0.62, 0.65), 'clean', 1).score, all = M('bottom snap tip roundhouse barrel backflip snap cutback', 0.95), most = J.score(all, O(50, 1.2, 0.9, 0.85), 'clean', 1).score, fell = J.score(all, O(50, 1.2, 0.9, 0.85), 'fell').score, sank = J.score(all, O(50, 1.2, 0.9, 0.85), 'sank').score;
  say(two < 4.5 && good > 5 && good < 7.5 && most > 9 && fell <= 3 && sank < 4, 'judging: two big turns ' + two + ', a good wave ' + good + ', nearly perfect ' + most + ', the same with a fall ' + fell, 'the scale has drifted');
} catch (e) { say(false, 'the judges', e.stack.split('\n').slice(0, 3).join(' ')); }
try {                                                               // leaving the wave: over the back is a clean finish whatever happens out there, a crash on the face is not
  const P = require('../physics.js'), G = require('../gear.js'), A = require('../auto.js'), T = require('../mod/tricks.js'); P.setSpot('napali'); G.use(G.DEFAULT); let out = 0, n = 0, face = 0, m = 0, high = 0;
  for (let i = 0; i < 16; i++) {
    const g = P.newGame('medium', { wave: i / 16 }), d = A.create({ side: -1 }), c = {}, tr = T.create(), leave = i % 2 === 0; let f = null, left = false;
    for (let j = 0; j < 240 * 120 && !f; j++) { const r = g.rider; if (g.mode === 'tow') d(g, c, 1 / 240); else { const a = r.fwd, b = r.lean, go = g.rideT > 9; P.pilot(r, P.F.CLEAR, leave && go ? -2.1 : -0.9); c.fwd = c.sy = !leave && go ? 0 : r.fwd; c.lean = c.sx = !leave && go ? -1 : r.lean * 1.4; if (go) left = true; r.fwd = a; r.lean = b; } P.stepGame(g, 1 / 240, c); if (j % 4 === 3) { tr.update(g, 1 / 60); for (const e of tr.events) if (e.type === 'end') f = e.final; tr.events.length = 0; } }
    if (!f || !left) continue; if (leave) { n++; if (f.how === 'clean') out++; } else if (f.how === 'fell') { m++; if (f.marks <= 3) face++; high = Math.max(high, f.marks); }
  }
  say(n > 3 && out >= n - 1 && face === m, 'leaving the wave: ' + out + ' of ' + n + ' rides out over the back were clean, and no crash on the face scored more than ' + high, 'expected nearly all of them clean, and no crash above 3');
} catch (e) { say(false, 'leaving the wave', e.stack.split('\n').slice(0, 3).join(' ')); }
try {                                                               // letting him off while a wave has the ski going backwards: the player must always get the controls back
  const P = require('../physics.js'), G = require('../gear.js'); G.use(G.DEFAULT); let n = 0, ok = 0, worst = 0;
  for (const spot of ['napali', 'peahi', 'nazare']) for (const back of [4, 8, 12]) for (let i = 0; i < 4; i++) {
    P.setSpot(spot); const g = P.newGame('medium', { wave: i / 4 }), k = g.ski, c = {}; g.mode = 'down'; g.wasRide = true; g.on = false; g.downT = g.t; g.swim = [130 * P.W.k, P.W.B0 - 150 * P.W.k]; P.startRescue(g);
    k.x = 130 * P.W.k; k.z = P.W.B0 - 150 * P.W.k; k.y = P.height(k.x, k.z, g.t); k.psi = Math.PI; k.vz = back; k.vx = 0; g.phase = 'carry'; g.phaseT = 2; n++; let t = 0;      // nose out to sea, sliding back towards the beach
    for (; t < 15 && g.mode === 'rescue'; t += 1 / 240) { c.release = !g.dropping; P.stepGame(g, 1 / 240, c); if (k.flip) break; } if (g.mode !== 'rescue' || !g.dropping || k.flip) ok++; worst = Math.max(worst, t);
  }
  say(ok === n, 'letting him off while sliding backwards works ' + ok + ' of ' + n + ' times, in ' + worst.toFixed(1) + ' s at most', 'the ski runs away with no controls');
} catch (e) { say(false, 'letting him off while sliding backwards', e.stack.split('\n').slice(0, 3).join(' ')); }
try {                                                               // a fallen foiler: waves carry him, tire him, and if nobody comes he blacks out. Bigger surf, sooner
  const P = require('../physics.js'), T = require('../mod/tumble.js'), H = require('../mod/health.js'), D = 1 / 60, row = {};
  for (const spot of ['napali', 'peahi', 'nazare']) {
    P.setSpot(spot); const W = P.W, outs = [], far = [], at15 = []; let leash = 0;
    for (let i = 0; i < 12; i++) {
      let t = 100 + i * 37.7; const z = W.B0 + (20 + 22 * (i % 6)) * W.k, x = P.OFF[P.waveId(z, t)] - 30 * W.k, b = T.create({}), h = H.create(); b.start({ x, y: P.height(x, z, t) + 0.5, z, psi: -1.3, th: 0, ph: 0.3, vx: -6, vy: 0, vz: 3, stand: 1 }, 'Nose-dived'); h.fall(P.parts(x, z, t).H); let pin = -1, a = 0;
      for (; a < 240 && !h.out; a += D) {
        t += D; b.step(D, t, P.height, P.foam); const q = b.pose(), c = q.head, w = P.parts(c[0], c[2], t), over = c[2] - P.shoreZ(c[0]) + 14; if (over > 0) b.tug(0, -over);
        if (!b.held && P.foamOf(w, w.s) > 0.3 && w.id !== pin && a > 0.15) { pin = w.id; b.hold(P.pinned(w.H), P.sweep(c[0], w)); h.wave(w.H, P.pinned(w.H)); } h.step(D, W.H0 + W.H1, { level: 'medium' }); if (a > 6) leash = Math.max(leash, Math.hypot(q.board.x - c[0], q.board.z - c[2])); if (Math.abs(a - 15) < D / 2) at15.push(h.v); if (Math.abs(a - 30) < D / 2) far.push(c[2] - z);
      } outs.push(a);
    }
    const mid = a => a.sort((x, y) => x - y)[a.length >> 1]; row[spot] = { out: mid(outs), first: outs[0], in15: at15.length ? mid(at15) : 0, far: far.length ? mid(far) : 0, leash };
  }
  const r = Object.values(row), h = H.create(); h.v = 0.4; for (let i = 0; i < 60 * 20; i++) h.rest(D);
  say(r.every(q => q.out < 200 && q.first > 18 && q.in15 > 0.35 && q.far > 15 && q.leash < 7) && row.napali.out > row.peahi.out && row.peahi.out > row.nazare.out && h.v === 1, 'a fallen foiler is carried in and lasts about ' + r.map(q => q.out.toFixed(0)).join(', ') + ' s (N\u0101 Pali, Pe\u02bbahi, Nazar\u00e9)', JSON.stringify(row));
} catch (e) { say(false, 'a fallen foiler', e.stack.split('\n').slice(0, 3).join(' ')); }
try {                                                               // spins and flips are named by how many times round, and never start again at one
  const P = require('../physics.js'), T = require('../mod/tricks.js'), name = (id, turns) => { const t = T.create(), g = P.newGame('medium', { solo: true }); t.update(g, 1 / 60); g.ski.did = { id, turns, t: 2, top: 3, clean: false }; t.update(g, 1 / 60); return t.events.find(e => e.type === 'trick').name; };
  const spins = [1, 2, 3, 4].map(n => name('spin', n)).join(' '), flips = [1, 2, 3].map(n => name('flip', n)).join(', '), front = name('front', 2);
  say(spins === '360 720 1080 1080' && flips === 'Backflip, Double backflip, Double backflip' && front === 'Front flip', 'spins count up: ' + spins.slice(0, 12), spins + ' | ' + flips + ' | ' + front);
  const C = require('../mod/campaign.js'), old = C.tidy({ v: 1, stats: { ski: { flip3: 2, spin4: 1, front2: 1 }, judge: 2 }, goals: { day: [1, 1, 0] } }), H = require('../mod/trophies.js'), all = [...new Set(Object.values(C.BOOK).flat())].filter(q => q.startsWith('ski:')).every(q => T.JET[q.slice(4)] && T.JET[q.slice(4)].how);
  say(old.stats.ski.flip3 === 2 && old.stats.ski.spin4 === 1 && old.goals.day.join() === '1,1,0' && H.LIST.find(q => q.id === 'double').ok(old.stats) && all, 'ski tricks landed before the jumps changed still count', JSON.stringify(old.stats.ski) + ' book ' + all);
} catch (e) { say(false, 'naming the spins', e.stack.split('\n').slice(0, 3).join(' ')); }
try {                                                               // goals done on one wave remember the best try
  const C = require('../mod/campaign.js'), mem = {}, c = C.create({ get: (k, d) => mem[k] || d, set: (k, v) => { mem[k] = v; } }), run = c.begin('cliff'), f = { time: 31.4, pts: 900, fast: 10, done: {}, how: 'fell', marks: 1 };
  const a = c.near(run, 0, null); c.rideEnd(run, f, 'medium'); c.live(c.begin('cliff'), { time: 12, done: {} }, 'medium'); const b = c.near(c.begin('cliff'), 0, null), on = c.near(run, 0, { time: 5 }), again = C.create({ get: (k, d) => mem[k] || d, set() { } }), kept = again.near(again.begin('cliff'), 0, null);
  say(a === '' && b === 'Best 31 s' && on === 'Best 31 s' && kept === 'Best 31 s' && c.near(run, 2, { pts: 120 }) === '120', 'time on a wave shows the best try: ' + b, [a, b, on, kept].join(' | '));
} catch (e) { say(false, 'time on a wave', e.stack.split('\n').slice(0, 3).join(' ')); }
try {                                                               // flat out at an unbroken wave the ski keeps its way until it is on the face
  const P = require('../physics.js'), was = P.W.id, low = []; P.setSpot('peahi');
  for (let x = -200; x <= -120; x += 8) { const g = P.newGame('medium', { boat: true, solo: true, wave: 0.33 }), k = g.ski; for (let i = 0; i < 240; i++) P.stepGame(g, 1 / 240, { gas: 0, steer: 0 }); let z = 40; while (z < 260 && !(P.parts(x, z, g.t).s > 58 && P.parts(x, z, g.t).s < 61)) z++;
    k.psi = Math.PI; k.x = x; k.z = z; k.vx = 0; k.vz = -16.5; k.thr = 0.95; k.y = P.height(x, z, g.t); let v = 99; for (let i = 0; i < 960 && !k.fly && !k.hit; i++) { P.stepGame(g, 1 / 240, { gas: 1, steer: 0, tricks: true }); if (P.parts(k.x, k.z, g.t).s < 9) break; v = Math.min(v, k.V); } low.push(v * P.MPH); }
  P.setSpot(was); const m = Math.min(...low); say(low.length > 5 && m > 24 && m < 60, 'the ski keeps its speed on the way to a wave: never under ' + m.toFixed(0) + ' mph', low.map(v => v.toFixed(0)).join(' '));
} catch (e) { say(false, 'the ski on the way to a wave', e.stack.split('\n').slice(0, 3).join(' ')); }
try {                                                               // the shop: everything can be bought and worn, the shells add up, prizes cannot be bought, and any save loads
  const C = require('../mod/campaign.js'), G = require('../gear.js'), S = require('../mod/sponsors.js'), mem = {}, make = m => C.create({ get: (k, d) => m[k] || d, set: (k, v) => { m[k] = v; } }), c = make(mem), why = [];
  const save = () => JSON.parse(mem.campaign), rich = n => { const s = save(); s.shells = n; mem.campaign = JSON.stringify(s); return make(mem); }; c.learn(); let total = 0, n = 0;
  for (const k of C.KINDS) for (const o of C.stock(k)) {
    if (!o.name || k !== 'boat' && !G.list(k).some(q => q.id === o.id)) why.push(k + '/' + o.id + ' has no name or is not in the gear'); if (!(k === 'boat' ? c.has(o.id) : c.owns(k, o.id)) && !c.prize(k, o.id) && !(c.price(k, o.id) > 0)) why.push(k + '/' + o.id + ' is free but not his');
  }
  let d = rich(0); if (d.buy('ski', 'stand')) why.push('bought with no shells'); d = rich(1e6); const had = d.shells;
  for (const k of C.KINDS) for (const o of C.stock(k)) {
    const has = () => k === 'boat' ? d.has(o.id) : d.owns(k, o.id); if (has()) continue; if (d.prize(k, o.id)) { if (d.buy(k, o.id)) why.push(k + '/' + o.id + ' is a prize and was sold'); continue; } const p = d.price(k, o.id); d.pin(k, o.id); if (!d.goal() || d.goal().price !== p) why.push('cannot save for ' + k + '/' + o.id); if (!d.buy(k, o.id) || !has()) why.push('cannot buy ' + k + '/' + o.id); if (d.goal()) why.push('still saving for ' + o.id); if (d.buy(k, o.id)) why.push(o.id + ' was sold twice'); total += p; n++;
    if (k !== 'boat' && d.wear({ ...d.kit(), [k]: o.id })[k] !== o.id) why.push('cannot wear ' + k + '/' + o.id);
  }
  if (had - d.shells !== total) why.push('paid ' + (had - d.shells) + ' for ' + total); const back = make(mem); if (back.shells !== d.shells || JSON.stringify(back.kit()) !== JSON.stringify(d.kit())) why.push('the shop did not survive a reload');
  // a save from before the shop, one with rubbish in it, and one from a later version with things this one does not know
  const old = make({ campaign: JSON.stringify({ v: 1, seq: 4, shells: 900, learned: true, own: { ski: ['stand'], skin: ['red'] }, kit: { ski: 'stand', board: 'tow', suit: 'mint' } }) }); if (old.shells !== 900 || !old.owns('ski', 'stand') || old.kit().ski !== 'stand' || old.kit().vest !== 'slim') why.push('an old save lost something');
  const odd = make({ campaign: JSON.stringify({ shells: 'x', own: { vest: 'no', art: [1, null, 'later'], boat: { a: 1 } }, pin: { k: 'zz', id: 9 }, spons: { on: 'nobody', got: { dunlin: { n: 'a', paid: 3 }, zz: 1 } }, trips: { glass: ['a', 30, 5.5], x: 2 }, kits: { napali: 7, mars: {} }, kit: { vest: 'gone', sponsor: 'gone' } }) }); odd.kit(); odd.sponsors.list(); odd.trips(); if (odd.goal() || odd.sponsors.on || odd.trips()[0].top.join() !== '5.5' || odd.kit().vest !== 'slim' || !odd.owns('art', 'later')) why.push('a damaged save was not cleaned');
  say(!why.length, 'the shop: ' + n + ' things to buy for ' + total.toLocaleString('en-US') + ' shells, all of them can be worn or used, and old saves load', why.slice(0, 4).join('; '));
  // sponsors: each contract can be finished, pays each goal once, and hands over something that is not for sale
  const bad2 = []; for (const q of S.LIST) {
    const m = {}, e = make(m); e.learn(); const s = JSON.parse(m.campaign); s.spons = { on: q.id, got: { [q.id]: { n: [0, 0, 0], paid: [0, 0, 0] } } }; m.campaign = JSON.stringify(s); const x = make(m), f = { time: 70, turns: 9, linked: 9, longest: 3, mult: 8, bestLine: 9000, pts: 9000, marks: 9, air: 2, fast: 20, tube: 3, how: 'clean', done: { cutback: 2, roundhouse: 1, spin: 2, backflip: 1, air: 2, barrel: 1 } }; const before = x.earned; let paid = 0, item = 0;
    for (let i = 0; i < 45; i++) for (const ev of [{ type: 'wave', f }, { type: 'jet', id: ['flip', 'spin', 'roll', 'cork'][i % 4] }, { type: 'heat', won: true }, { type: 'stop', won: true }]) for (const l of x.hear(ev)) { paid += l.pay || 0; if (l.item) item++; }
    if (!x.sponsors.done(q.id)) bad2.push(q.id + ' cannot be finished'); if (x.earned - before !== paid) bad2.push(q.id + ' paid ' + paid + ' but he got ' + (x.earned - before)); if (item !== 1 || !x.owns(...q.prize)) bad2.push(q.id + ' did not hand over its prize'); if (x.sponsors.sign(q.id) !== -1 || x.sponsors.drop()) bad2.push(q.id + ' let him go early'); x.sponsors.tick(S.TERM + 1); if (x.sponsors.sign(q.id) !== 0) bad2.push(q.id + ' pays for signing twice'); x.sponsors.tick(S.TERM + 1); x.tour.state.season++; x.sponsors.drop(); if (x.hear({ type: 'wave', f }).length) bad2.push(q.id + ' pays after he left');
  }
  { // two brands for a rookie, two more at each step, all of them at the World Championship, and no hopping from one to the next
    const m = {}, e = make(m); e.learn(); const at = (tier, more) => { const q = JSON.parse(m.campaign); q.goals = { ...q.goals }; for (const M of C.MISSIONS) q.goals[M.id] = [1, 1, 1]; q.stats = { ...q.stats, fast: 20, waves: 500, long: 99, turns: 900, barrels: 50, airs: 90, flips: 90, stops: 9, heats: 9 }; q.tour = { ...q.tour, tier, top: tier }; if (more) q.spons = more; const w = { campaign: JSON.stringify(q) }; return [make(w), w]; }, n = [0, 1, 2, 3].map(t => at(t)[0].sponsors.list().filter(v => v.open).length);
    if (n[0] !== 2 || n[3] !== S.LIST.length || n[1] <= n[0] || n[2] <= n[1]) bad2.push('open at each tour: ' + n); if (make({}).sponsors.list().some(v => v.open)) bad2.push('a brand signs a beginner who has done nothing');
    const [x, w] = at(3), P = x.sponsors, L = S.LIST, small = L[0].id, other = L[1].id, big = L[7].id; P.sign(small); P.tick(S.TERM - 30); x.save(); if (P.sign(other) !== -1 || P.on !== small || P.drop()) bad2.push('he left during the ten minutes'); const y = make(w); if (!y.sponsors.bound() || Math.abs(y.sponsors.bound().left - 30) > 1) bad2.push('the time left was not kept'); P.tick(31); if (P.bound() || !(P.sign(big) > 0)) bad2.push('he could not change after the ten minutes');
    P.tick(1e5); if (P.sign(other) !== -1) bad2.push('he left ' + big + ' during the season'); x.tour.state.season++; if (P.bound() || P.sign(other) < 0) bad2.push('he could not change after the season');
  }
  say(!bad2.length && S.LIST.length > 5, 'sponsors: ' + S.LIST.length + ' contracts can be finished and pay what they say', bad2.slice(0, 4).join('; '));
  // trips: the fare, the pay, his own table, and a trip without a wave costs nothing
  const T2 = require('../mod/trips.js'), P = require('../physics.js'), auto = require('../auto.js'), bad3 = [], m3 = {}; let z = make(m3); z.learn(); if (z.fly('glass')) bad3.push('flew before it was open'); { const s = JSON.parse(m3.campaign); s.shells = 5000; for (const q of C.MISSIONS) s.goals[q.id] = [1, 1, 1]; m3.campaign = JSON.stringify(s); z = make(m3); }
  for (const t of T2.LIST) {
    let a = z.shells, r = z.fly(t.id); if (!r || z.shells !== a - t.cost) { bad3.push(t.id + ' fare'); continue; } z.land(r); if (z.shells !== a) bad3.push(t.id + ' kept the fare'); a = z.shells; r = z.fly(t.id); r.waves = [3, 5, 1, 6, 2]; const o = z.land(r); z.land(r); if (o.total !== 11 || z.shells !== a - t.cost + T2.pay(t, 11)) bad3.push(t.id + ' pay'); if (z.trips().find(q => q.id === t.id).top[0] !== 11) bad3.push(t.id + ' table');
    const keep = { ...P.SPOTS[t.spot] }; Object.assign(P.SPOTS[t.spot], t.sea); P.setSpot(t.spot); G.use(G.DEFAULT); let rides = 0; for (let i = 0; i < 6; i++) { const g = P.newGame('easy'), go = auto.create({ side: -1 }), k = {}; g.t += i * 31; for (let j = 0; j < 240 * 110 && g.mode !== 'down' && g.rideT < 5; j++) { go(g, k, 1 / 240); P.stepGame(g, 1 / 240, k); } if (g.rideT >= 5) rides++; } if (rides < 2) bad3.push(t.id + ': only caught ' + rides + ' of 6 waves'); P.SPOTS[t.spot] = keep; P.setSpot(t.spot);
  }
  say(!bad3.length, 'swell trips: ' + T2.LIST.map(t => t.name).join(', ') + ' can be flown to, ridden and paid for', bad3.slice(0, 4).join('; '));
  const eco = require('./economy.js').run(5), o = eco.out; say(o.beginner.first < 15 && o.average.gap < 120 && o.beginner.earned20 < eco.total, 'shells: first thing bought after ' + o.beginner.first.toFixed(0) + ' minutes, and in 20 hours a beginner earns ' + o.beginner.earned20.toLocaleString('en-US') + ', an average player ' + o.average.earned20.toLocaleString('en-US'), JSON.stringify(o));
} catch (e) { say(false, 'the shop', e.stack.split('\n').slice(0, 3).join(' ')); }
try {                                                               // replays: what comes back off the tape is where he was, and no camera ever goes under
  const P = require('../physics.js'), G = require('../gear.js'), auto = require('../auto.js'), R = require('../mod/replay.js'), DT = 1 / 240; let why = '', secs = 0;
  for (const spot of Object.keys(P.SPOTS)) {
    P.setSpot(spot); G.use(G.DEFAULT); const g = P.newGame('easy'), drive = auto.create({ side: -1 }), c = {}, tp = R.tape(), seen = [], q = tp.ghost(); for (let f = 0; f < 60 * 110 && g.mode !== 'down' && g.rideT < 25; f++) { for (let j = 0; j < 4; j++) { drive(g, c, DT); P.stepGame(g, DT, c); } tp.record(g, null, null); if (f % 37 === 0) seen.push([g.t, g.rider.x, g.rider.y, g.rider.z, g.rider.psi]); }
    for (const [t, x, y, z, psi] of seen) { if (t < tp.from || t > tp.to) continue; tp.read(t, q); if (Math.hypot(q.rider.x - x, q.rider.y - y, q.rider.z - z) > 0.05 || Math.abs(Math.sin(q.rider.psi - psi)) > 0.05) why = why || spot + ': the replay has him in the wrong place'; }
    const w = tp.range(); if (!w) continue; const d = R.director(tp, w[0], w[1]); secs += w[1] - w[0];
    for (const a of R.ANGLES) for (let t = w[0]; t < w[1]; t += 0.05) { const v = d.look(a.id, t, 1.6), o = P.lip(v.pos[0], v.pos[2], t); if (!v.pos.every(Number.isFinite) || v.pos[1] < P.height(v.pos[0], v.pos[2], t) + 0.3 || o && v.pos[1] < o.top) why = why || spot + ': the ' + a.name + ' camera went under'; }
  }
  say(!why && secs > 10, 'replays: ' + Math.round(secs) + ' seconds of riding filmed from ' + R.ANGLES.length + ' sides', why);
} catch (e) { say(false, 'replays', e.stack.split('\n').slice(0, 3).join(' ')); }
console.log(bad ? '\n' + bad + ' thing(s) broken. Do not approve this yet.' : '\nAll good.'); process.exit(bad ? 1 : 0);
