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
console.log(bad ? '\n' + bad + ' thing(s) broken. Do not approve this yet.' : '\nAll good.'); process.exit(bad ? 1 : 0);
