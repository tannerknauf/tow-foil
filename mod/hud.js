// On-screen bars and the little trackpad picture. Reads the game, never changes it.
// create(rootElement) -> { update(g, input, push), setVisible(b) }
// input.dot = {x, y} (or [x, y]), each -1..1 from the pad's centre: x + = right, y + = up (lean forward).
(function (root) {
  const P = typeof module !== 'undefined' ? require('../physics.js') : root.Phys;
  const { min, max, exp, round } = Math;
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const clamp = (v, a, b) => max(a, min(b, v));

  const CAUSE = { pull: 'Pulling too hard', turn: 'Turning too sharp', slow: 'Too slow', fast: 'Too fast', bump: 'Bumpy', foam: 'Whitewater', wob: 'Speed wobble' };
  const mph = v => round(v * P.MPH);

  // One upright bar each. lo..hi: range of the bar. zones: [from, to, kind]. marks: [at, words].
  // Grip: how much hold he has left on the handle. Pulling hard, sharp turns, bumps and the wrong speed all eat into it; at nothing he lets go.
  // Next wave: fills as the wave behind comes up to him; above the mark it is under him.
  // Wave push: what the wave gives against what he needs to keep gliding. Half full is just enough; past that the wave carries him and the bar turns green.
  const share = p => { const v = max(0, num(p, 0)); return v / (1 + v); };
  const makeBars = () => ({
    health: { label: 'Health', on: 'rescue', lo: 0, hi: 1, zones: [[0, 0.35, 'bad']], marks: [], text: v => v > 0 && v < 0.01 ? '1%' : round(v * 100) + '%' },      // the one in the water, while the ski is on its way to him
    speed: { label: 'Speed', on: 'tow ride solo rescue', lo: 0, hi: 12 * P.W.SPEED, zones: [[P.BAND[0], P.BAND[1], 'good towonly']],
      marks: [[P.BAND[0], mph(P.BAND[0]), 'towonly'], [P.BAND[1], mph(P.BAND[1]), 'towonly'], [P.JUMP.V, 'jump', 'line rideonly'], ...(P.F.VWOB < 11.6 * P.W.SPEED ? [[P.F.VWOB, 'wobble', 'line rideonly']] : [])], text: v => mph(v) + '<small>mph</small>' },
    grip: { label: 'Grip', on: 'tow', lo: 0, hi: 1, zones: [[0, 0.3, 'bad']], marks: [], text: v => v > 0.8 ? 'Good' : v > 0.3 ? 'Slipping' : 'Going' },
    next: { label: 'Next wave', on: 'tow solo', lo: 0, hi: 1, zones: [], marks: [[1 - 12 * P.W.k / P.W.L, '', 'line']], text: v => { const d = (1 - v) * P.W.L; return d < 12 * P.W.k ? 'Here' : round(d * 0.3281) * 10 + ' ft'; } },
    push: { label: 'Wave push', on: 'tow ride', lo: 0, hi: 1, zones: [], marks: [[0.5, 'glide', '']], text: v => v < 0.12 ? 'None' : v < 0.47 ? 'Weak' : v < 0.66 ? 'Enough' : 'Strong' },
    wind: { label: 'Pump', on: 'ride', lo: 0, hi: 1, zones: [], marks: [], text: v => v > 0.35 ? (document.querySelector('.touch') ? 'Ready' : 'Space') : 'Rest' },
  });

  const CSS = `
.hud-root{position:absolute;inset:0;pointer-events:none;overflow:hidden;color:#fff;font:500 14px/18px Archivo,'Helvetica Neue',Arial,sans-serif;font-stretch:88%;font-variant-numeric:tabular-nums;--h:clamp(64px,17vh,140px)}
.hud-root *{box-sizing:border-box}
.hud-panel{position:absolute;left:clamp(16px,2.6vw,38px);bottom:clamp(14px,3.4vh,30px)}
.hud-bars{display:flex;align-items:flex-end;gap:clamp(12px,1.7vw,24px)}
.hud-cell{display:none;min-width:60px}
.hud-tow .hud-in-tow,.hud-ride .hud-in-ride,.hud-solo .hud-in-solo,.hud-rescue .hud-in-rescue{display:block}.hud-solo .hud-towonly,.hud-solo .hud-rideonly,.hud-rescue .hud-towonly,.hud-rescue .hud-rideonly{display:none}
.hud-k-health{min-width:76px}.hud-k-health .hud-val{font-size:clamp(28px,3.2vw,42px);line-height:1;font-stretch:112%;letter-spacing:-.02em}.hud-k-health .hud-track{width:13px}
.touch .hud-k-health .hud-val{font-size:28px}
.hud-lab{white-space:nowrap;font-size:14px;font-weight:600}
.hud-val{font-weight:700;font-size:17px;line-height:20px;white-space:nowrap}
.hud-track{position:relative;height:var(--h);width:9px;margin:9px 0 8px 2px}
.hud-well{position:absolute;inset:0;background:rgba(255,255,255,.30);box-shadow:0 1px 8px rgba(4,16,24,.4)}
.hud-fill{position:absolute;inset:0;background:#fff;transform:scaleY(0);transform-origin:50% 100%}
.hud-zone{position:absolute;left:0;right:0}
.hud-zone.hud-bad{left:-5px;right:auto;width:2.5px;background:var(--hot,#ff5c2b)}
.hud-tick{position:absolute;left:-4px;width:17px;height:2.5px;margin-bottom:-1px;background:#fff}
.hud-tick.hud-line{background:var(--hot,#ff5c2b)}
.hud-mark{position:absolute;left:17px;font-size:13px;line-height:14px;white-space:nowrap;transform:translateY(50%)}
.hud-k-speed{min-width:92px}
.hud-k-speed .hud-val{min-width:1.98em;font-size:clamp(40px,5vw,66px);line-height:.92;font-stretch:112%;letter-spacing:-.035em}
.hud-k-speed .hud-val small{font-size:.28em;font-weight:600;letter-spacing:0;font-stretch:88%;margin-left:.35em}
.hud-k-speed .hud-track{width:13px}.hud-k-speed .hud-mark{left:23px}.hud-k-speed .hud-tick{width:21px}
.hud-k-speed .hud-zone.hud-good{left:-5px;right:-5px;border:solid #fff;border-width:2px 0}
.hud-ride .hud-towonly{display:none}.hud-tow .hud-rideonly{display:none}
.hud-carried .hud-k-push .hud-fill{background:var(--ok)}.hud-carried .hud-k-push .hud-val{color:var(--ok)}
.hud-k-push{min-width:84px}.hud-k-grip,.hud-k-next{min-width:70px}      /* wide enough for their longest word, so nothing shuffles sideways */
.hud-fast .hud-fill{background:var(--ok)}.hud-fast .hud-tick.hud-jump{background:var(--ok)}.hud-fast .hud-word-jump{color:var(--ok);font-weight:700}
.hud-alert .hud-fill{background:var(--hot,#ff5c2b)}
.hud-alert .hud-val,.hud-alert .hud-lab{color:var(--warn)}
.hud-cause{position:absolute;left:0;bottom:100%;margin-bottom:16px;padding:4px 12px 5px;border-radius:3px;background:var(--hot,#ff5c2b);text-shadow:none;font-weight:700;font-size:17px;line-height:22px;white-space:nowrap;visibility:hidden}
.hud-cause.hud-show{visibility:visible}
.hud-pad{position:absolute;left:50%;bottom:clamp(14px,3.4vh,30px);width:150px;height:96px;margin-left:-75px;border-radius:50px;border:1.5px solid rgba(255,255,255,.75);background:rgba(4,16,24,.24);display:none}
.hud-pad.hud-show{display:block}
.hud-pad i{position:absolute;display:block}
.hud-cx{left:50%;width:9px;margin-left:-4.5px;top:50%;height:1px;margin-top:-.5px;background:rgba(255,255,255,.8)}
.hud-cy{top:50%;height:9px;margin-top:-4.5px;left:50%;width:1px;margin-left:-.5px;background:rgba(255,255,255,.8)}
.hud-ring{left:50%;top:50%;width:0;height:30px;margin-top:-15px;border-radius:15px;border:1.5px solid rgba(255,255,255,.55);background:rgba(255,255,255,.10)}
.hud-skid .hud-ring{border-color:var(--hot,#ff5c2b);background:rgba(255,92,43,.35)}
.hud-even{left:50%;top:50%;width:20px;height:20px;margin:-10px;border-radius:50%;border:2px solid var(--hot,#ff5c2b)}
.hud-dot{left:50%;top:50%;width:12px;height:12px;margin:-6px;border-radius:50%;background:#fff;box-shadow:0 1px 5px rgba(4,16,24,.6)}
@media (max-width:760px){.hud-root{--h:clamp(48px,13vh,100px)}.hud-bars{gap:10px}.hud-cell{min-width:52px}.hud-k-speed{min-width:76px}}
@media (max-width:620px){.hud-pad{left:auto;right:14px;bottom:176px;margin:0}}
.touch .hud-panel{bottom:auto;top:66px;left:16px}
.touch .hud-cause{bottom:auto;top:100%;margin-top:8px}
.touch .hud-k-speed .hud-val{font-size:36px}
.touch .hud-root{--h:56px}.touch .hud-lab{font-size:13px}.touch .hud-val{font-size:15px}
@media (min-width:560px){.touch .hud-panel{top:14px;left:76px}}
@media (max-width:900px){.touch .hud-pad{left:50%;right:auto;bottom:14px;margin-left:-75px}}
@media (max-width:600px){.touch .hud-pad{left:14px;right:auto;margin:0}}
@media (max-width:480px){.touch .hud-bars{gap:4px}.touch .hud-cell{min-width:50px}.touch .hud-k-speed{min-width:68px}.touch .hud-k-push{min-width:62px}.touch .hud-k-grip,.touch .hud-k-next{min-width:54px}.touch .hud-lab{font-size:12px}}
.is-down .hud-panel,.is-down .hud-cause{visibility:hidden}
`;

  function create(host) {
    const BARS = makeBars(), doc = host.ownerDocument;
    const el = (cls, parent, tag) => { const e = doc.createElement(tag || 'div'); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };
    const style = el('', host, 'style'); style.textContent = CSS;
    const top = el('hud-root', host), panel = el('hud-panel hud-tow', top), bars = el('hud-bars', panel);

    const cells = {};
    for (const key in BARS) {
      const b = BARS[key], pc = v => clamp((v - b.lo) / (b.hi - b.lo), 0, 1) * 100;
      const cls = s => (s ? ' ' + s.split(' ').map(x => 'hud-' + x).join(' ') : '');
      const base = 'hud-cell hud-k-' + key + b.on.split(' ').map(m => ' hud-in-' + m).join('');
      const cell = el(base, bars), val = el('hud-val', cell), track = el('hud-track', cell), well = el('hud-well', track);
      const at = (e, from, to) => { e.style.bottom = pc(from) + '%'; if (to !== undefined) e.style.height = pc(to) - pc(from) + '%'; };
      const fill = el('hud-fill', well);
      for (const [from, to, kind] of b.zones) {
        at(el('hud-zone' + cls(kind), well), from, to);
      }
      for (const [v, words, kind] of b.marks) {
        if (!b.zones.some(z => z[2].startsWith('good')) || /ride/.test(kind)) at(el('hud-tick' + cls(kind) + (words === 'jump' ? ' hud-jump' : ''), track), v);
        const m = el('hud-mark' + cls(/only/.test(kind) ? kind.replace('line ', '') : ''), track); at(m, v); m.textContent = words; if (words === 'jump') m.classList.add('hud-word-jump');
      }
      el('hud-lab', cell).textContent = b.label;
      cells[key] = { b, base, cell, val, fill, v: b.lo, sent: -1, words: '', alert: false };
    }
    const cause = el('hud-cause', panel);
    const pad = el('hud-pad', top);
    for (const c of ['cx', 'cy', 'ring', 'even']) el('hud-' + c, pad, 'i');
    const dot = el('hud-dot', pad, 'i'), ring = pad.querySelector('.hud-ring'), even = pad.querySelector('.hud-even');
    // stick position that asks for lean or weight v: the input curves run backwards
    const back = (f, v) => { let a = 0, b = 1; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (f(m) < v) a = m; else b = m; } return (a + b) / 2; };
    const turnOf = x => { const s = x + x * (x - 0.5) * (1 - x); return 0.45 * s + 0.55 * s * s * s; }, leanOf = y => y * (0.65 + 0.35 * y * y);
    let ry = 0, rw = 1, ringSent = '';

    let mode = 'tow', game = null, last = 0, textAt = -1e9, visible = true;
    let causeOn = null, padOn = '', dx = 0, dy = 0, dotSent = '', stress = null, stressAt = -1e9, carried = false, wob = false, quick = false;

    function show(key, target, k, words, alert) {
      const c = cells[key], b = c.b;
      c.v += (num(target, c.v) - c.v) * k;
      const f = round(clamp((c.v - b.lo) / (b.hi - b.lo), 0, 1) * 500) / 500;
      if (f !== c.sent) { c.sent = f; c.fill.style.transform = 'scaleY(' + f + ')'; }
      if (words) { const s = b.text(max(0, c.v)); if (s !== c.words) { c.words = s; if (key === 'speed') c.val.innerHTML = s; else c.val.textContent = s; } }
      if (alert !== c.alert) { c.alert = alert; c.cell.className = c.base + (alert ? ' hud-alert' : ''); }
    }

    function pushes(push, fresh, dt, words) {
      show('push', share(push), fresh ? 1 : 1 - exp(-dt / 0.28), words, false);
      const on = cells.push.v > (carried ? 0.47 : 0.5); if (on !== carried) { carried = on; bars.classList.toggle('hud-carried', on); }
    }

    function update(g, input, push, well) {
      if (!visible || !g || !g.rider) return;
      const now = performance.now(), dt = clamp((now - last) / 1000, 0, 0.1); last = now;
      const fresh = g !== game, k = fresh ? 1 : 1 - exp(-dt / 0.11);       // a new game snaps straight to its values
      game = g;
      const r = g.rider, ride = g.mode === 'ride' || (g.mode === 'down' && !!g.wasRide), m = ride ? 'ride' : g.mode === 'solo' || g.mode === 'rescue' ? g.mode : 'tow'; cells.speed.b.hi = m === 'solo' || m === 'rescue' ? 1.05 * Math.sqrt(P.SKI.THRUST / P.SKI.DRAG / 24) : 12 * P.W.SPEED;
      const words = fresh || m !== mode || now - textAt >= 100;
      if (words) textAt = now;
      const was = mode; if (m !== mode) { mode = m; panel.className = 'hud-panel hud-' + m; quick = false; }

      show('speed', num(r.V, 0), k, words, !ride && (g.stress === 'slow' || g.stress === 'fast') && g.mode === 'tow');
      { const q = m === 'ride' && !r.air && num(r.V, 0) > P.JUMP.V * (quick ? 0.98 : 1); if (q !== quick) { quick = q; panel.classList.toggle('hud-fast', q); } }      // past the jump mark: the bar says so
      if (m === 'rescue') { show('health', well, m !== was ? 1 : k, words, num(well, 1) < 0.35); stress = null; }
      else if (ride) {
        pushes(push, fresh, dt, words);
        show('wind', num(g.wind, 1), k, words, false);
      } else {
        // hold a cause on screen briefly so it can be read
        if (g.mode !== 'tow' || fresh) stress = null;
        else if (g.stress && num(g.hold, 1) < (stress ? 0.88 : 0.8)) { if (!stress || g.stress === stress || now - stressAt > 400) { stress = g.stress; stressAt = now; } }
        else if (now - stressAt > 400) stress = null;
        show('grip', num(g.hold, 1), k, words, !!stress);
        const w = P.parts(r.x, r.z, g.t), d = w.s < -4 * P.W.k ? w.s + P.W.L : max(0, w.s), far = clamp(1 - d / P.W.L, 0, 1), c = cells.next; if (far < c.v - 0.5) c.v = far;      // that one has gone under him: on to the next
        show('next', far, k, words, false);
        pushes(push, fresh, dt, words);
      }
      if (ride) wob = g.mode === 'ride' && num(r.wb, 0) > (wob ? 0.12 : 0.3);
      const why = ride ? (wob ? 'wob' : null) : stress;
      if (why !== causeOn) {
        causeOn = why;
        if (why) cause.textContent = CAUSE[why] || 'Unsteady';
        cause.className = 'hud-cause' + (why ? ' hud-show' : '');
      }

      const p = g.mode === 'ride', look = !p ? '' : !r.air ? (' hud-show' + (num(r.skid, 0) > 0.12 ? ' hud-skid' : '')) : ' hud-show';
      if (look !== padOn) { padOn = look; pad.className = 'hud-pad' + look; }
      if (p) {
        const d = (input && input.dot) || 0, kd = fresh ? 1 : 1 - exp(-dt / 0.03);
        dx += (clamp(num(d.x, num(d[0], 0)), -1, 1) - dx) * kd;
        dy += (clamp(num(d.y, num(d[1], 0)), -1, 1) - dy) * kd;
        const s = 'translate(' + (dx * 66).toFixed(1) + 'px,' + (-dy * 39).toFixed(1) + 'px)';
        if (s !== dotSent) dot.style.transform = dotSent = s;
        // where his weight has to be at this speed, and how hard he can turn: stay inside the ring
        const need = r.air ? r.air.need : r.land ? 0 : P.trim(num(r.flow, 8), 1), kr = fresh ? 1 : 1 - exp(-dt / 0.12);
        ry += ((r.air ? need : Math.sign(need) * back(leanOf, min(1, Math.abs(need)))) - ry) * kr; rw += (back(turnOf, r.air ? 0.25 : num(r.grip, 1)) - rw) * kr;
        const q = Math.round(ry * -78) / 2, w2 = Math.round(rw * 66 + 9), t = q + '|' + w2;
        if (t !== ringSent) { ringSent = t; ring.style.width = 2 * w2 - 4 + 'px'; ring.style.transform = 'translate(-50%,' + clamp(q, -31, 31) + 'px)'; even.style.transform = 'translateY(' + q + 'px)'; }
      }
    }

    function setVisible(b) {
      b = !!b; if (b === visible) return;
      visible = b; top.style.display = b ? '' : 'none';
    }
    return { update, setVisible, destroy() { style.remove(); top.remove(); } };
  }

  const API = { create };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).hud = API;
})(typeof window !== 'undefined' ? window : globalThis);
