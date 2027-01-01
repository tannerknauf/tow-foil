// What he is earning, on screen: the table of wave scores, the move he is doing, the line it belongs to, the ride so far, the mission's goals, and the tutorial's card.
(function (root) {
  const T = root.Foil.tricks, num = v => Math.round(v).toLocaleString('en-US'), x = v => '\u00d7' + (v % 1 ? v.toFixed(1) : v);
  const SHELL = '<svg class="shell" viewBox="0 0 20 18" aria-hidden="true"><path d="M10 17 1.2 8.6A9 9 0 0 1 18.8 8.6Z" fill="#ffd9a0"/><path d="M10 16.4 3.2 5.6M10 16.4 7.2 2.8M10 16.4 12.8 2.8M10 16.4 16.8 5.6" stroke="#c97a3a" stroke-width="1.1" fill="none" stroke-linecap="round"/></svg>';
  const CSS = `
.shell{width:1.05em;height:.95em;vertical-align:-.1em;margin-right:.3em}
.sb-root{position:absolute;inset:0;pointer-events:none;color:#fff;font:500 16px/1.3 Archivo,'Helvetica Neue',Arial,sans-serif;font-stretch:88%;font-variant-numeric:tabular-nums;--h:clamp(64px,17vh,140px)}
.sb-root *{box-sizing:border-box;margin:0}.sb-root [hidden]{display:none!important}
.sb-top{position:absolute;left:clamp(16px,2.6vw,38px);top:66px;width:min(370px,44vw)}
.sb-waves{width:max-content;margin-bottom:12px;padding:9px 13px 10px;border-radius:3px;background:var(--glass);text-shadow:none}
.sb-waves table{width:100%;border-collapse:collapse;font-size:15px;line-height:20px}
.sb-waves caption{text-align:left;padding-bottom:5px;font-weight:600;white-space:nowrap}.sb-waves caption>span{display:flex;align-items:baseline;justify-content:space-between;gap:22px}
.sb-waves caption b{font-size:26px;line-height:28px;font-weight:700;font-stretch:112%}.sb-waves caption small{margin-left:5px;font-size:14px;font-weight:500}
.sb-waves th{font-weight:600;text-align:left;padding:2px 14px 2px 0;white-space:nowrap}.sb-waves th span{display:none}
.sb-waves td{padding:2px 0;white-space:nowrap}.sb-waves td:last-child{text-align:right;padding-left:16px}
.sb-waves td b{display:inline-block;min-width:42px;padding:0 6px;border-radius:2px;text-align:right;font-weight:600}
.sb-waves .sb-in td b{background:#fff;color:#07141b;font-weight:700}.sb-waves .sb-now{color:var(--gold)}.sb-waves .sb-out{color:rgba(255,255,255,.78)}
.sb-waves .sb-pop td b{animation:sb-pop .5s cubic-bezier(.2,.8,.3,1)}
.sb-waves p:empty{display:none}.sb-waves li.sb-up{animation:sb-climb .7s cubic-bezier(.2,.8,.3,1)}
.sb-waves p{margin-top:6px;font-size:14px;line-height:18px}.sb-riding .sb-waves p,.sb-riding .sb-waves ol{display:none}.sb-riding .sb-vs p{display:block;font-weight:700}.sb-vs p{max-width:270px;text-wrap:pretty}
.sb-clock{display:flex;align-items:baseline;justify-content:space-between;gap:20px;margin-bottom:4px;font-size:16px;line-height:30px;font-weight:700;white-space:nowrap}.sb-clock[hidden]{display:none}.sb-clock b{font-size:30px;font-weight:700;font-stretch:112%;letter-spacing:-.01em}.sb-clock.sb-soon b{color:var(--gold)}.sb-clock.sb-last b{color:var(--warn)}
.sb-out-bar{position:fixed;left:50%;bottom:clamp(86px,17vh,150px);width:210px;margin-left:-105px;text-align:center;font-size:19px;line-height:25px;font-weight:700;opacity:0;transition:opacity .18s}.sb-out-bar.sb-on{opacity:1}.sb-out-bar i{display:block;height:7px;margin-top:6px;background:rgba(255,255,255,.3);border-radius:4px;overflow:hidden}.sb-out-bar i u{display:block;height:100%;background:var(--ok);transform-origin:0 50%;transform:scaleX(0)}
.sb-waves ol{list-style:none;padding:0 0 7px;margin-bottom:6px;border-bottom:1px solid rgba(255,255,255,.22);font-size:15px;line-height:22px}.sb-waves li{display:grid;grid-template-columns:16px 1fr auto;gap:0 6px}.sb-waves li b{font-weight:700;padding-right:6px}.sb-waves li.sb-me{font-weight:700;color:var(--gold)}.sb-waves h3{font-size:16px;line-height:20px;font-weight:700;margin-bottom:3px}
.is-down .sb-waves ol{display:block}
.is-down .sb-waves.sb-side{position:fixed;top:66px;right:clamp(16px,2.6vw,38px)}
.sb-goals h3{font-size:18px;line-height:1.2;font-weight:700;font-stretch:112%;margin-bottom:5px}
.sb-goals p{display:grid;grid-template-columns:18px auto auto;width:max-content;max-width:100%;gap:0 7px;font-size:15px;line-height:19px;padding:2px 0}
.sb-goals i{width:13px;height:13px;margin-top:3px;border-radius:50%;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.8)}
.sb-goals em{margin-left:7px;color:var(--gold);font-style:normal;font-weight:700;white-space:nowrap}
.sb-goals .sb-ok i{background:var(--ok);box-shadow:none}.sb-goals .sb-ok{color:var(--ok)}
.sb-goals .sb-new{animation:sb-pop .5s cubic-bezier(.2,.8,.3,1)}
.sb-tick{display:flex;align-items:baseline;gap:.5em;margin:9px 0 0 25px;font-size:16px;line-height:1;font-weight:600;white-space:nowrap}.sb-tick b{font-size:clamp(38px,4.4vw,58px);line-height:.95;font-weight:700;font-stretch:112%;letter-spacing:-.03em}.sb-tick.sb-ok b,.sb-tick.sb-ok span{color:var(--ok)}
.touch .sb-tick b{font-size:34px}
@media (max-width:559px){.touch .sb-ticking .sb-score,.touch.sb-ticking .sb-score,.touch .sb-root.sb-ticking .sb-score{top:398px}}
.sb-riding:not(.sb-solo) .sb-goals h3,.sb-riding:not(.sb-solo) .sb-goals p:not(.sb-main):not(.sb-new){display:none}
.sb-card{padding:13px 16px 14px;border-radius:3px;background:var(--glass);text-shadow:none}
.sb-card small{display:flex;justify-content:space-between;align-items:center;font-size:14px;line-height:18px;font-weight:600}
.sb-card b{display:block;margin-top:5px;font-size:25px;line-height:1.1;font-weight:700;font-stretch:115%;letter-spacing:-.01em}
.sb-card p{margin-top:6px;font-size:16px;line-height:21px;text-wrap:pretty}
.sb-card kbd{display:inline-block;margin:9px 0 0;padding:2px 11px 3px;border-radius:3px;background:#fff;color:#07141b;font:inherit;font-weight:700}
.sb-card button{pointer-events:auto;font:inherit;color:inherit;background:none;border:0;padding:6px 0;margin:-6px 0;cursor:pointer;text-decoration:underline;text-underline-offset:4px;text-decoration-color:rgba(255,255,255,.5)}
.sb-dots{height:4px;margin-top:11px;background:rgba(255,255,255,.25)}.sb-dots i{display:block;height:100%;background:#fff;transition:width .3s}
.sb-good b{color:var(--ok)}
.sb-score{position:absolute;left:clamp(16px,2.6vw,38px);bottom:calc(var(--h) + 188px)}
.sb-live{font-size:clamp(25px,2.9vw,38px);line-height:1.05;font-weight:700;font-stretch:115%;letter-spacing:-.015em;white-space:nowrap}
.sb-live em{display:inline-block;margin-left:.4em;font-style:normal;font-stretch:100%}.sb-live em.sb-tag{font-size:.5em;vertical-align:.32em;margin-left:.7em}
.sb-live.sb-done{color:var(--ok);transform-origin:0 100%}.sb-live.sb-bank{color:var(--gold);font-size:clamp(30px,3.6vw,48px)}
.sb-live.sb-a{animation:sb-land .42s cubic-bezier(.2,.8,.3,1)}.sb-live.sb-b{animation:sb-land2 .42s cubic-bezier(.2,.8,.3,1)}
.sb-chain{margin-top:6px;font-size:15px;line-height:19px;font-weight:600;white-space:nowrap}.sb-chain i{font-style:normal;margin:0 .4em;opacity:.7}.sb-chain.sb-off{visibility:hidden}.sb-live.sb-off{visibility:hidden}
.sb-line{margin-top:7px;font-size:18px;line-height:22px;font-weight:600;white-space:nowrap}
.sb-line{margin-top:2px;display:flex;align-items:baseline;gap:10px}.sb-line span{font-size:22px;font-weight:700}.sb-line b{font-weight:700;font-size:calc(24px + 5px*var(--m,0));line-height:1;font-stretch:112%;color:var(--gold);transform-origin:0 80%}.sb-line b.sb-a{animation:sb-mult .34s cubic-bezier(.2,.8,.3,1)}.sb-line b.sb-b{animation:sb-mult2 .34s cubic-bezier(.2,.8,.3,1)}.sb-line.sb-off{visibility:hidden}
.sb-time{width:190px;height:4px;margin-top:5px;background:rgba(255,255,255,.28)}.sb-time i{display:block;height:100%;background:var(--gold);transform-origin:0 50%}
.sb-sum{margin-top:9px;font-size:16px;line-height:20px;font-weight:600}.sb-sum b{font-size:22px;font-weight:700;font-stretch:108%}.sb-sum span{margin-left:14px}
.is-down .sb-score,.is-down .sb-goals{visibility:hidden}
.touch .sb-top{top:240px;left:16px;width:min(320px,calc(100% - 32px))}.touch .sb-card p{font-size:15px;line-height:19px}.touch .sb-card b{font-size:21px}
.touch .sb-score{bottom:auto;top:270px;left:16px}
@media (min-width:560px){.touch .sb-top{top:150px;left:76px}.touch .sb-score{top:205px;left:76px}}
@media (max-height:600px){.sb-goals h3{display:none}.sb-goals p{font-size:14px;line-height:17px;padding:1px 0}.sb-card{padding:9px 13px}.sb-card b{font-size:20px}.sb-card p{font-size:15px;line-height:19px}.sb-live{font-size:23px}.sb-line{margin-top:3px;font-size:16px}.sb-sum{margin-top:4px}.sb-top{top:58px}.sb-score{bottom:calc(var(--h) + 172px)}}
/* phones: the same scores in one strip, the counting ones still boxed */
.touch .sb-waves{padding:5px 9px 6px;margin-bottom:7px}.touch .sb-waves table,.touch .sb-waves tbody,.touch .sb-waves tr{display:flex;align-items:center}.touch .sb-waves tbody{gap:11px}.touch .sb-waves tr{gap:5px}
.touch .sb-waves table{font-size:14px;line-height:19px;gap:13px}.touch .sb-waves caption{display:block;padding:0}.touch .sb-waves caption>span{gap:6px}.touch .sb-waves caption b{font-size:19px;line-height:20px}.touch .sb-waves caption small,.touch .sb-waves p,.touch .sb-waves td:not(:last-child),.touch .sb-waves th i{display:none}
.touch .sb-waves th,.touch .sb-waves td,.touch .sb-waves td:last-child{padding:0}.touch .sb-waves th span{display:inline}.touch .sb-clock{float:left;margin:0 12px 0 0;line-height:19px}.touch .sb-clock span{display:none}.touch .sb-clock b{font-size:19px}.touch .sb-vs p{clear:both}.touch .sb-waves td b{min-width:0;padding:0 5px}
.touch .sb-score{top:346px}.touch.is-down .sb-top,.is-down .touch .sb-top{top:62px;left:16px}
@media (min-width:560px){.touch .sb-score{top:236px}}
@media (max-height:640px){.sb-waves ol,.is-down .sb-waves ol{display:none}}
.touch .sb-waves ol{display:none!important}.touch .sb-vs p{display:block;margin-top:2px;font-size:13px;line-height:16px}
@media (max-height:600px){.sb-waves{padding:6px 10px 7px;margin-bottom:6px}.sb-waves table{font-size:14px;line-height:17px}.sb-waves caption{padding-bottom:2px}.sb-waves caption b{font-size:20px;line-height:22px}.sb-waves th,.sb-waves td{padding-top:1px;padding-bottom:1px}.sb-waves:not(.sb-vs) p{display:none}}
@keyframes sb-pop{from{transform:scale(1.12)}}@keyframes sb-climb{0%{transform:translateY(22px);background:rgba(255,217,160,.35)}}
/* two of each, so the same thing twice in a row plays twice */
@keyframes sb-land{0%{transform:scale(1.32)}55%{transform:scale(.97)}}@keyframes sb-land2{0%{transform:scale(1.32)}55%{transform:scale(.97)}}@keyframes sb-mult{0%{transform:scale(1.7)}60%{transform:scale(.94)}}@keyframes sb-mult2{0%{transform:scale(1.7)}60%{transform:scale(.94)}}
@media (prefers-reduced-motion:reduce){.sb-root *{animation:none!important;transition:none!important}}`;

  // The wave scores the way surfing is judged: every wave out of 10, and the best two added up. list: scores so far; live: what the wave he is on would score if he pulled out clean now, or null; done: no more to come.
  function sheet(list, live, done) {
    const order = list.map((v, i) => i).sort((a, b) => list[b] - list[a] || a - b), two = order.slice(0, 2), low = two.length > 1 ? list[two[1]] : -1, top = list.length ? list[order[0]] : -1, n = list.length;
    const rows = list.map((v, i) => ({ n: i + 1, v, cls: two.includes(i) ? 'sb-in' : 'sb-out', say: i === two[0] ? 'Best, counts' : i === two[1] ? 'Counts' : 'Not counted' }));
    if (live !== null) rows.push({ n: n + 1, v: live, cls: 'sb-now', say: n > 1 && live <= low && low < 9.9 ? `Needs ${(low + 0.1).toFixed(1)} to count` : 'If you pull out' });
    if (live === null && !done) rows.push({ n: n + 1, v: null, cls: 'sb-out', say: 'Up next' });
    return { total: two.reduce((a, i) => a + list[i], 0), rows: rows.length > 4 ? rows.filter(r => r.cls === 'sb-in' || r.n >= n) : rows };      // a long session: the two that count, the last one and this one
  }

  // How close he came to a goal that is done on one wave: the target is the number in its own words. q: a goal with v and say; v: his best on it
  function short(q, v) {
    const m = q.v && /[\d.,]*\d/.exec(q.text), of = m ? parseFloat(m[0].replace(/,/g, '')) : 0; if (!(of > 0) || !(v >= 0.4 * of) || v >= of) return null;      // far off is not worth saying
    const a = q.say(v), b = q.say(of); return a === q.say(0) || a === b ? null : { share: v / of, text: q.text, now: / of /.test(a) ? a : `${a} of ${b}` };
  }

  // What the wave he is on would do in the heat, or what it still needs
  function chase(h, live) {
    const R = root.Foil.rivals, x = R.needs(h), last = R.late(h) ? 'Last wave. ' : '', goal = h.through > 1 ? `the top ${h.through}` : 'the lead', now = h.waves.concat(live), mine = R.two(now), bar = R.table(h).filter(r => !r.me)[h.through - 1].total;
    if (!x && !h.waves.length) return last + 'First wave. Finish it clean.'; if (!x) return last + (h.through > 1 ? `In the top ${h.through}. Make it safer.` : 'In the lead. Make it safer.'); return last + (x === Infinity ? last ? 'Out of reach. Go for the score.' : 'Two good waves needed. Start here.' : mine > bar ? `Pull out clean and it takes ${goal}` : `Needs ${x.toFixed(1)} for ${goal}`);
  }

  function create(host, cb) {
    const doc = host.ownerDocument, st = doc.createElement('style'); st.textContent = CSS; host.appendChild(st);
    const el = doc.createElement('div'); el.className = 'sb-root'; el.hidden = true;
    el.innerHTML = `<div class="sb-top"><div class="sb-card" role="status" hidden><small><span></span><button type="button" data-own>Skip tutorial</button></small><b></b><p></p><kbd></kbd><div class="sb-dots"><i></i></div></div><div class="sb-waves" hidden><div class="sb-clock" hidden><span></span><b></b></div><ol hidden></ol><table><caption></caption><tbody></tbody></table><p></p></div><div class="sb-goals" hidden><h3></h3><div></div><div class="sb-tick" hidden><b></b><span></span></div></div></div>
<div class="sb-score" aria-hidden="true"><div class="sb-live sb-off">.</div><div class="sb-chain sb-off">.</div><div class="sb-line sb-off"><span></span><b></b></div><div class="sb-time"><i></i></div><div class="sb-sum"><b>0</b> points<span></span></div></div><div class="sb-out-bar" aria-hidden="true"><span></span><i><u></u></i></div>`;
    host.appendChild(el);
    const $ = s => el.querySelector(s), card = $('.sb-card'), waves = $('.sb-waves'), goals = $('.sb-goals'), rows = goals.children[1], tick = goals.lastChild, live = $('.sb-live'), chain = $('.sb-chain'), line = $('.sb-line'), time = $('.sb-time'), bar = time.firstChild, sum = $('.sb-sum'), score = $('.sb-score');
    card.querySelector('button').addEventListener('click', e => { e.target.blur(); if (cb && cb.skip) cb.skip(); });
    const set = (e, k, v) => { if (e['_' + k] !== v) { e['_' + k] = v; if (k === 'html') e.innerHTML = v; else if (k === 'text') e.textContent = v; else if (k === 'cls') e.className = v; else e.hidden = v; } };
    let flash = null, shown = 0, had = 0, beat = 0, lit = 0, litAt = 9, was = '', multWas = 1, multBeat = 0;
    return {
      setVisible(b) { set(el, 'hidden', !b); },
      // a move just finished, or a line was banked or lost
      event(e) {
        // from: where the count starts, so the number he was watching runs on up to what it paid
        if (e.type === 'cup') { flash = { t: 2.6, len: 2.6, beat: ++beat, name: e.name, pts: e.pay, from: 0, tag: SHELL }; return; }
        if (e.type === 'trick') flash = { t: 1.3, len: 1.3, beat: ++beat, name: e.name, pts: e.pts, from: 0.6 * e.pts, tag: e.clean ? 'clean' : '' };
        else if (e.type === 'bank' && e.n > 1) flash = { t: 1.9, len: 1.9, beat: ++beat, name: 'Line banked', pts: e.pts, from: e.sum, tag: '', bank: true };
      },
      reset() { flash = null; shown = 0; lit = 0; litAt = 9; was = ''; multWas = 1; },
      update(v, dt) {
        const s = v.tricks, riding = v.mode === 'ride' || v.mode === 'solo'; el.classList.toggle('sb-riding', riding); el.classList.toggle('sb-solo', v.mode === 'solo');
        // the tutorial's card, or the mission's goals
        const l = v.lesson; set(card, 'hidden', !l);
        if (l) { card.classList.toggle('sb-good', !!l.good); set(card.querySelector('span'), 'text', `Tutorial ${Math.min(l.n + (l.good ? 0 : 1), l.of)} of ${l.of}`); set(card.querySelector('b'), 'text', l.title); set(card.querySelector('p'), 'text', l.good ? 'Got it.' : l.text || ''); const k = card.querySelector('kbd'); set(k, 'hidden', !l.key || !!l.good); if (l.key) set(k, 'text', l.key); card.querySelector('.sb-dots i').style.width = 100 * l.n / l.of + '%'; }
        set(goals, 'hidden', !v.goals || !!l);
        if (v.goals && !l) { set(goals.firstChild, 'text', v.title); set(goals.firstChild, 'hidden', !!(v.waves && v.waves.heat)); let main = v.goals.findIndex(g => !g.ok); if (main < 0) main = 0; set(rows, 'html', v.goals.map((g, i) => `<p class="${g.ok ? 'sb-ok' : ''}${g.fresh ? ' sb-new' : ''}${i === main ? ' sb-main' : ''}"><i></i><span>${g.text}</span><em>${g.fresh ? '+' + num(g.fresh) + ' ' + SHELL : g.ok ? '' : g.now || ''}</em></p>`).join(''));
          // seconds on this wave, for a goal that asks for them: counting while he is on it
          const c = v.goals.find(g => g.secs), T1 = c && c.secs; set(tick, 'hidden', !T1 || T1.now === null); el.classList.toggle('sb-ticking', !tick.hidden); if (T1 && T1.now !== null) { set(tick.firstChild, 'text', String(Math.floor(T1.now))); set(tick.children[1], 'text', Math.floor(T1.now) === 1 ? 'second on this wave' : 'seconds on this wave'); set(tick, 'cls', 'sb-tick' + (T1.now >= T1.need ? ' sb-ok' : '')); } }
        // the wave scores; beside the card after a ride if there is no room above it
        const Q = v.waves, down = doc.getElementById('down-card'); set(waves, 'hidden', !Q || !!l);
        if (Q && !l) {
          const H = Q.heat, t = sheet(Q.list, Q.live, H && (H.done || root.Foil.rivals.late(H))), pop = Q.list.length > had ? Q.list.length : 0; if (Q.list.length !== had) { had = Q.list.length; waves._pop = pop; }
          set(waves.querySelector('caption'), 'html', `<span>${Q.heat ? 'Your best two' : 'Best two waves'}<span><b>${t.total.toFixed(1)}</b><small>of 20</small></span></span>`);
          set(waves.querySelector('tbody'), 'html', t.rows.map(r => `<tr class="${r.cls}${r.n === waves._pop ? ' sb-pop' : ''}"><th scope="row"><i style="font-style:normal">Wave </i><span>W</span>${r.n}</th><td>${r.say}</td><td><b>${r.v === null ? '\u2013' : r.v.toFixed(1)}</b></td></tr>`).join(''));
          const ol = waves.children[1], clock = waves.firstChild; set(clock, 'hidden', !H); if (H) { const left = Math.ceil(H.len - H.time); set(clock.firstChild, 'text', H.name); set(clock.lastChild, 'text', H.done ? 'Finished' : left > 0 ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : 'Last wave'); set(clock, 'cls', 'sb-clock' + (H.done || left > 30 ? '' : left > 10 ? ' sb-soon' : ' sb-last')); }
          waves.classList.toggle('sb-vs', !!H); set(ol, 'hidden', !H);
          // moving up a place: his row climbs into it
          const rank = H ? root.Foil.rivals.place(H) : 0; if (rank !== waves._rank) { waves._up = rank && waves._rank && rank < waves._rank ? 2 : 0; waves._rank = rank; } else if (waves._up > 0) waves._up -= dt;
          if (H) set(ol, 'html', (H.through > 1 ? `<h3>Top ${H.through} go through</h3>` : '') + root.Foil.rivals.table(H).map(r => `<li class="${r.me ? 'sb-me' : ''}${r.me && waves._up > 0 ? ' sb-up' : ''}"><span>${r.place}</span><span>${r.name}</span><b>${r.total.toFixed(1)}</b></li>`).join(''));
          set(waves.lastChild, 'text', H ? Q.live !== null ? chase(H, Q.live) : v.mode === 'down' || H.done ? '' : root.Foil.rivals.story(H) : Q.note ? Q.note : Q.list.length ? '' : 'Your best 2 waves add up. Each is out of 10.');      // said once: after his first score the table speaks for itself
          const open = !!down && !down.hidden; if (open !== waves._open) { waves._open = open; waves.classList.remove('sb-side'); if (open && down.offsetTop < waves.getBoundingClientRect().bottom + 8) waves.classList.add('sb-side'); }
        }
        // pulling out: hold it straight until the bar is full
        { const q = v.exit, b = el.lastChild, on = riding && !!q && (q.out > 0.02 || q.free > 0.5); if (b._on !== on) { b._on = on; b.classList.toggle('sb-on', on); } if (on) { set(b.firstChild, 'text', q.out > 0.02 ? 'Pulling out' : 'Straighten up to finish'); b.lastChild.firstChild.style.transform = `scaleX(${Math.min(1, q.out).toFixed(3)})`; } }
        // how well he judged the moment to let go: the map lit up for it, so say whether that was then, before or after
        const go = host.classList.contains('go') && v.mode === 'tow'; if (go) { lit += dt; litAt = 0; } else litAt += dt;
        if (v.mode === 'ride' && was === 'tow') { flash = { t: 1.7, len: 1.7, beat: ++beat, name: litAt < 0.25 ? lit < 1.6 ? 'Right on time' : 'Good timing' : litAt < 4 ? 'A little late' : 'A little early', pts: 0, tag: '', plain: litAt >= 0.25 }; } if (v.mode !== 'tow') { lit = 0; litAt = 9; } was = v.mode;
        // the ride
        set(score, 'hidden', !riding); if (!riding) { flash = null; return; }
        if (flash && (flash.t -= dt) <= 0) flash = null;
        if (s.live && !(flash && (flash.t > flash.len - 0.4 || flash.bank && flash.t > 0.7))) { flash = null; set(live, 'cls', 'sb-live'); set(live, 'html', `${s.live.name}${s.live.tip ? ', tip out' : ''}<em>${num(Math.round(s.live.pts / 10) * 10)}</em>`); }
        else if (flash) {
          const u = Math.min(1, (flash.len - flash.t) / 0.34), n = Math.round((flash.from + (flash.pts - flash.from) * u * (2 - u)) / 10) * 10; set(live, 'cls', `sb-live${flash.plain ? '' : ' sb-done'}${flash.bank ? ' sb-bank' : ''} ${flash.beat % 2 ? 'sb-a' : 'sb-b'}`);
          set(live, 'html', `${flash.name}${flash.pts ? `<em>+${num(u < 1 ? n : flash.pts)}</em>` : ''}${flash.tag ? `<em class="sb-tag">${flash.tag}</em>` : ''}`);
        } else set(live, 'cls', 'sb-live sb-off');
        const L = s.line; set(line, 'cls', 'sb-line' + (L ? '' : ' sb-off')); set(chain, 'cls', 'sb-chain' + (L ? '' : ' sb-off')); time.style.visibility = L ? '' : 'hidden';
        if (L) { const last = L.list.slice(-3), b = line.lastChild; set(chain, 'html', (L.n > 3 ? L.n - 3 + ' more<i>+</i>' : '') + last.map(m => m.name).join('<i>+</i>')); set(line.firstChild, 'text', num(L.sum)); set(b, 'text', x(L.mult));
          if (L.mult > multWas) set(b, 'cls', ++multBeat % 2 ? 'sb-a' : 'sb-b'); if (L.mult !== multWas) { multWas = L.mult; b.style.setProperty('--m', (Math.min(5, L.mult) - 1).toFixed(1)); } bar.style.transform = `scaleX(${Math.max(0, Math.min(1, L.t / s.link)).toFixed(3)})`; } else multWas = 1;
        shown += (s.ride - shown) * Math.min(1, dt * 9); if (Math.abs(s.ride - shown) < 6) shown = s.ride;
        set(sum.firstChild, 'text', num(shown)); set(sum.lastChild, 'text', s.streak && v.mode !== 'solo' ? `Streak ${s.streak}, +${Math.round(100 * Math.min(T.STREAK.top, s.streak) * T.STREAK.step)}%` : '');
      },
    };
  }
  (root.Foil = root.Foil || {}).scoreboard = { create, sheet, short, SHELL, num };
})(typeof window !== 'undefined' ? window : globalThis);
