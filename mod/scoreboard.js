// What he is earning, on screen: the move he is doing, the line it belongs to, the ride so far, the mission's goals, and the tutorial's card.
(function (root) {
  const T = root.Foil.tricks, num = v => Math.round(v).toLocaleString('en-US'), x = v => '\u00d7' + (v % 1 ? v.toFixed(1) : v);
  const SHELL = '<svg class="shell" viewBox="0 0 20 18" aria-hidden="true"><path d="M10 17 1.2 8.6A9 9 0 0 1 18.8 8.6Z" fill="#ffd9a0"/><path d="M10 16.4 3.2 5.6M10 16.4 7.2 2.8M10 16.4 12.8 2.8M10 16.4 16.8 5.6" stroke="#c97a3a" stroke-width="1.1" fill="none" stroke-linecap="round"/></svg>';
  const CSS = `
.shell{width:1.05em;height:.95em;vertical-align:-.1em;margin-right:.3em}
.sb-root{position:absolute;inset:0;pointer-events:none;color:#fff;font:500 16px/1.3 Archivo,'Helvetica Neue',Arial,sans-serif;font-stretch:88%;font-variant-numeric:tabular-nums;--h:clamp(64px,17vh,140px)}
.sb-root *{box-sizing:border-box;margin:0}.sb-root [hidden]{display:none!important}
.sb-top{position:absolute;left:clamp(16px,2.6vw,38px);top:66px;width:min(370px,44vw)}
.sb-goals h3{font-size:18px;line-height:1.2;font-weight:700;font-stretch:112%;margin-bottom:5px}
.sb-goals p{display:grid;grid-template-columns:18px 1fr auto;gap:0 7px;font-size:15px;line-height:19px;padding:2px 0}
.sb-goals i{width:13px;height:13px;margin-top:3px;border-radius:50%;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.8)}
.sb-goals em{font-style:normal;font-weight:700;white-space:nowrap}
.sb-goals .sb-ok i{background:#7fe39a;box-shadow:none}.sb-goals .sb-ok{color:#c4f7d0}
.sb-goals .sb-new{animation:sb-pop .5s cubic-bezier(.2,.8,.3,1)}
.sb-riding .sb-goals h3,.sb-riding .sb-goals p:not(.sb-main):not(.sb-new){display:none}
.sb-card{padding:13px 16px 14px;border-radius:3px;background:rgba(4,18,26,.72);text-shadow:none}
.sb-card small{display:flex;justify-content:space-between;align-items:center;font-size:14px;line-height:18px;font-weight:600}
.sb-card b{display:block;margin-top:5px;font-size:25px;line-height:1.1;font-weight:700;font-stretch:115%;letter-spacing:-.01em}
.sb-card p{margin-top:6px;font-size:16px;line-height:21px;text-wrap:pretty}
.sb-card kbd{display:inline-block;margin:9px 0 0;padding:2px 11px 3px;border-radius:3px;background:#fff;color:#07141b;font:inherit;font-weight:700}
.sb-card button{pointer-events:auto;font:inherit;color:inherit;background:none;border:0;padding:6px 0;margin:-6px 0;cursor:pointer;text-decoration:underline;text-underline-offset:4px;text-decoration-color:rgba(255,255,255,.5)}
.sb-dots{height:4px;margin-top:11px;background:rgba(255,255,255,.25)}.sb-dots i{display:block;height:100%;background:#fff;transition:width .3s}
.sb-good b{color:#a6f0b8}
.sb-score{position:absolute;left:clamp(16px,2.6vw,38px);bottom:calc(var(--h) + 188px)}
.sb-live{font-size:clamp(25px,2.9vw,38px);line-height:1.05;font-weight:700;font-stretch:115%;letter-spacing:-.015em;white-space:nowrap}
.sb-live em{display:inline-block;margin-left:.4em;font-style:normal;font-stretch:100%}
.sb-live.sb-done{color:#a6f0b8}.sb-live.sb-off{visibility:hidden}
.sb-line{margin-top:7px;font-size:18px;line-height:22px;font-weight:600;white-space:nowrap}
.sb-line b{font-weight:700;font-size:22px;margin-left:7px;color:#ffd9a0}.sb-line.sb-off{visibility:hidden}
.sb-time{width:190px;height:4px;margin-top:5px;background:rgba(255,255,255,.28)}.sb-time i{display:block;height:100%;background:#ffd9a0;transform-origin:0 50%}
.sb-sum{margin-top:9px;font-size:16px;line-height:20px;font-weight:600}.sb-sum b{font-size:22px;font-weight:700;font-stretch:108%}.sb-sum span{margin-left:14px}
.is-down .sb-score,.is-down .sb-goals{visibility:hidden}
.touch .sb-top{top:212px;left:16px;width:min(320px,calc(100% - 32px))}.touch .sb-card p{font-size:15px;line-height:19px}.touch .sb-card b{font-size:21px}
.touch .sb-score{bottom:auto;top:270px;left:16px}
@media (min-width:560px){.touch .sb-top{top:150px;left:76px}.touch .sb-score{top:205px;left:76px}}
@media (max-height:600px){.sb-goals h3{display:none}.sb-goals p{font-size:14px;line-height:17px;padding:1px 0}.sb-card{padding:9px 13px}.sb-card b{font-size:20px}.sb-card p{font-size:15px;line-height:19px}.sb-live{font-size:23px}.sb-line{margin-top:3px;font-size:16px}.sb-sum{margin-top:4px}.sb-top{top:58px}.sb-score{bottom:calc(var(--h) + 172px)}}
@keyframes sb-pop{from{transform:scale(1.12)}}
@media (prefers-reduced-motion:reduce){.sb-root *{animation:none!important;transition:none!important}}`;

  function create(host, cb) {
    const doc = host.ownerDocument, st = doc.createElement('style'); st.textContent = CSS; host.appendChild(st);
    const el = doc.createElement('div'); el.className = 'sb-root'; el.hidden = true;
    el.innerHTML = `<div class="sb-top"><div class="sb-card" role="status" hidden><small><span></span><button type="button" data-own>Skip tutorial</button></small><b></b><p></p><kbd></kbd><div class="sb-dots"><i></i></div></div><div class="sb-goals" hidden><h3></h3><div></div></div></div>
<div class="sb-score" aria-hidden="true"><div class="sb-live sb-off">.</div><div class="sb-line sb-off">.</div><div class="sb-time"><i></i></div><div class="sb-sum"><b>0</b> points<span></span></div></div>`;
    host.appendChild(el);
    const $ = s => el.querySelector(s), card = $('.sb-card'), goals = $('.sb-goals'), rows = goals.lastChild, live = $('.sb-live'), line = $('.sb-line'), time = $('.sb-time'), bar = time.firstChild, sum = $('.sb-sum'), score = $('.sb-score');
    card.querySelector('button').addEventListener('click', e => { e.target.blur(); if (cb && cb.skip) cb.skip(); });
    const set = (e, k, v) => { if (e['_' + k] !== v) { e['_' + k] = v; if (k === 'html') e.innerHTML = v; else if (k === 'text') e.textContent = v; else if (k === 'cls') e.className = v; else e.hidden = v; } };
    let flash = null, shown = 0;
    return {
      setVisible(b) { set(el, 'hidden', !b); },
      // a move just finished, or a line was banked or lost
      event(e) {
        if (e.type === 'trick') flash = { t: 1.3, html: `${e.name}<em>+${num(e.pts)}</em>${e.clean ? '<em>clean</em>' : ''}` };
        else if (e.type === 'bank' && e.n > 1) flash = { t: 1.6, html: `Line banked<em>+${num(e.pts)}</em>` };
      },
      reset() { flash = null; shown = 0; },
      update(v, dt) {
        const s = v.tricks, riding = v.mode === 'ride' || v.mode === 'solo'; el.classList.toggle('sb-riding', riding);
        // the tutorial's card, or the mission's goals
        const l = v.lesson; set(card, 'hidden', !l);
        if (l) { card.classList.toggle('sb-good', !!l.good); set(card.querySelector('span'), 'text', `Tutorial ${Math.min(l.n + (l.good ? 0 : 1), l.of)} of ${l.of}`); set(card.querySelector('b'), 'text', l.title); set(card.querySelector('p'), 'text', l.good ? 'Got it.' : l.text || ''); const k = card.querySelector('kbd'); set(k, 'hidden', !l.key || !!l.good); if (l.key) set(k, 'text', l.key); card.querySelector('.sb-dots i').style.width = 100 * l.n / l.of + '%'; }
        set(goals, 'hidden', !v.goals || !!l);
        if (v.goals && !l) { set(goals.firstChild, 'text', v.title); let main = v.goals.findIndex(g => !g.ok); if (main < 0) main = 0; set(rows, 'html', v.goals.map((g, i) => `<p class="${g.ok ? 'sb-ok' : ''}${g.fresh ? ' sb-new' : ''}${i === main ? ' sb-main' : ''}"><i></i><span>${g.text}</span><em>${g.fresh ? '+' + num(g.fresh) + ' ' + SHELL : g.ok ? '' : g.now || ''}</em></p>`).join('')); }
        // the ride
        set(score, 'hidden', !riding); if (!riding) { flash = null; return; }
        if (flash && (flash.t -= dt) <= 0) flash = null;
        if (s.live && !(flash && flash.t > 0.9)) { flash = null; set(live, 'cls', 'sb-live'); set(live, 'html', `${s.live.name}${s.live.tip ? ', tip out' : ''}<em>${num(Math.round(s.live.pts / 10) * 10)}</em>`); }
        else if (flash) { set(live, 'cls', 'sb-live sb-done'); set(live, 'html', flash.html); } else set(live, 'cls', 'sb-live sb-off');
        const L = s.line; set(line, 'cls', 'sb-line' + (L ? '' : ' sb-off')); time.style.visibility = L ? '' : 'hidden';
        if (L) { set(line, 'html', `${L.n} ${L.n === 1 ? 'move' : 'moves'}, ${num(L.sum)}<b>${x(L.mult)}</b>`); bar.style.transform = `scaleX(${Math.max(0, Math.min(1, L.t / s.link)).toFixed(3)})`; }
        shown += (s.ride - shown) * Math.min(1, dt * 9); if (Math.abs(s.ride - shown) < 6) shown = s.ride;
        set(sum.firstChild, 'text', num(shown)); set(sum.lastChild, 'text', s.streak && v.mode !== 'solo' ? `Streak ${s.streak}, +${Math.round(100 * Math.min(T.STREAK.top, s.streak) * T.STREAK.step)}%` : '');
      },
    };
  }
  (root.Foil = root.Foil || {}).scoreboard = { create, SHELL, num };
})(typeof window !== 'undefined' ? window : globalThis);
