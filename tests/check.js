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
try {                                                               // tricks: wound up on the way up a wave they have to come round and land; an arrow pressed in mid-air must never make one
  const P = require('../physics.js'), G = require('../gear.js'), DT = 1 / 240, TAU = 2 * Math.PI; P.setSpot('peahi'); G.use({ ...G.DEFAULT, ski: 'stand' }); const W = P.W;
  for (const [name, how] of [['backflips', 'flip'], ['spins', 'spin'], ['mid-air presses', 'late']]) {
    let landed = 0, rolled = 0, lost = '';
    for (let n = 0; n < 10 && !lost; n++) {
      let t = n * 7.3; const k = P.newSki((-90 + n * 7) * W.k, W.B0 + 10 * W.k, Math.PI, t); k.free2 = 1; k.vz = -9;
      for (let j = 0; j < 240 * 25; j++) {
        t += DT; const f = k.fly, off = k.wasAir || 0, p = P.parts(k.x, k.z, t), climb = p.s > -1 && p.s < (k.V + W.C) * 0.4, e = Math.atan2(Math.sin(k.psi - Math.PI), Math.cos(k.psi - Math.PI)); let st = off ? 0 : Math.max(-1, Math.min(1, 2 * e)), u = 1;
        const round = f && Math.max(Math.abs(f.tf), Math.abs(f.tw)), nearly = round > 1 && TAU - round % TAU < 0.9 && f.tl < 1.2;
        if (how === 'flip' && (climb || f)) u = nearly ? 0 : -1; if (how === 'late' && off > 0.25) u = -1; if (how === 'spin') { if (climb && Math.abs(e) < 0.7) st = 1; if (f) st = nearly ? 0 : 1; }
        P.stunt(k, DT, t, st, u); k.steer = st; if (!k.fly && u >= 0) k.thr = 1; P.stepSki(k, DT, t); P.surf(k, DT, t); if (k.did) { if (k.did.turns) landed++; k.did = null; } if (k.flip) { if (k.flip.tip) rolled++; break; }
        if (![k.x, k.y, k.z, k.psi, k.pit].every(Number.isFinite)) { lost = 'the ski stopped being a number'; break; } if (k.z < -420 * W.k) break;
      }
    }
    say(!lost && (how === 'late' ? landed + rolled === 0 : landed > rolled && landed > 4), 'ski ' + name + ': ' + landed + ' landed, ' + rolled + ' crashed', lost || (how === 'late' ? 'none of these should flip' : 'most of them should land'));
  }
} catch (e) { say(false, 'tricks on the ski', e.stack.split('\n').slice(0, 3).join(' ')); }
try {                                                               // the campaign opens one mission at a time and can be finished; a tour season always adds up
  const C = require('../mod/campaign.js'), T = require('../mod/tour.js'), st = {}, c = C.create({ get: (k, d) => st[k] ?? d, set: (k, v) => { st[k] = v; } }); c.learn(); let why = '';
  const great = { time: 90, turns: 9, linked: 9, longest: 3, mult: 6, bestLine: 9000, pts: 12000, marks: 9.9, air: 2, fast: 20, tube: 2, done: { cutback: 1, roundhouse: 1, spin: 1, air: 2 } };
  C.MISSIONS.forEach((m, i) => { if (c.next() !== m.id) why = why || m.id + ' did not open'; if (C.MISSIONS[i + 1] && c.open(C.MISSIONS[i + 1].id)) why = why || C.MISSIONS[i + 1].id + ' opened too early'; const r = c.begin(m.id); if (m.solo) c.live(r, { ...great, done: { jump: 3, flip: 1 } }, 'medium'); else for (let n = 0; n < (m.waves || 1); n++) c.rideEnd(r, great, 'medium'); if (!c.finished(m.id)) why = why || m.id + ' could not be finished'; });
  say(!why, 'the campaign opens in order and can be finished (' + C.MISSIONS.length + ' missions)', why);
  let s = T.blank(), odd = ''; const t = T.create(() => s, () => { s = T.tidy(JSON.parse(JSON.stringify(s))); });
  for (let q = 0; q < 60 && !odd; q++) { for (let i = 0; i < 3; i++) t.wave((q * 7 + i * 3) % 10); const o = t.finish(); if (o.stopOver) { const sum = o.board.reduce((a, b) => a + b.pts, 0), want = 4410 * (o.stop + 1); if (sum !== want) odd = 'stop ' + o.stop + ' handed out ' + sum + ' points, not ' + want; } }
  say(!odd && s.season > 3, 'the tour runs season after season', odd || 'it got stuck');
} catch (e) { say(false, 'the campaign and the tour', e.stack.split('\n').slice(0, 3).join(' ')); }
console.log(bad ? '\n' + bad + ' thing(s) broken. Do not approve this yet.' : '\nAll good.'); process.exit(bad ? 1 : 0);
