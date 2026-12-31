// The trophies page: his records, his seasons and every trophy. What they are is in mod/trophies.js.
(function (root) {
  const F = root.Foil, T = F.trophies, { SHELL, num } = F.scoreboard;
  const CSS = `
.hon-wrap{position:fixed;inset:0;z-index:40;overflow:auto;overscroll-behavior:contain;padding:clamp(18px,5vh,56px) clamp(18px,5vw,76px);background:rgba(5,22,31,.80);-webkit-backdrop-filter:blur(14px) saturate(1.15);backdrop-filter:blur(14px) saturate(1.15);pointer-events:auto;color:#fff;font:500 17px/1.35 Archivo,'Helvetica Neue',Arial,sans-serif;font-stretch:88%;font-variant-numeric:tabular-nums;animation:set-fade .2s}
.hon-wrap[hidden]{display:none}.hon-wrap *{box-sizing:border-box;margin:0}.hon-wrap:focus{outline:none}.hon-wrap .shell{margin-right:.3em}
.hon-in{width:min(980px,100%);margin:0 auto}
.hon-head{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:clamp(10px,2.6vh,26px)}
.hon-head h2{font-size:clamp(34px,5vw,62px);line-height:1;font-weight:700;font-stretch:122%;letter-spacing:-.02em}
.hon-head button{font:inherit;padding:0 26px;height:50px;border:0;border-radius:3px;background:var(--hot,#ff5c2b);color:#fff;font-weight:700;font-stretch:112%;font-size:18px;cursor:pointer}.hon-head button:hover{background:#ff7548}.hon-head button:focus-visible{outline:2px solid #fff;outline-offset:4px}
.hon-recs{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:16px 24px;padding:0;margin-bottom:clamp(20px,4vh,38px)}
.hon-recs div{display:flex;flex-direction:column-reverse}.hon-recs dd{font-size:30px;line-height:1.1;font-weight:700;font-stretch:112%}.hon-recs dt{font-size:15px;line-height:20px}
.hon-wrap h3{font-size:21px;font-weight:700;font-stretch:112%;margin-bottom:6px}
.hon-list{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,400px),1fr));gap:0 40px}
.hon-list li{display:grid;grid-template-columns:26px 1fr auto;gap:0 12px;padding:10px 0;border-top:1px solid rgba(255,255,255,.17)}
.hon-list svg{width:24px;height:24px;margin-top:2px}.hon-list b{display:block;font-size:18px;line-height:23px;font-weight:700}.hon-list span{font-size:15px;line-height:20px}
.hon-list em{font-style:normal;font-weight:700;white-space:nowrap;text-align:right}.hon-list .hon-no b,.hon-list .hon-no span{opacity:.8}.hon-list i{display:block;height:3px;margin-top:6px;background:rgba(255,255,255,.22)}.hon-list i u{display:block;height:100%;background:#fff}
@media (max-width:560px){.hon-recs{grid-template-columns:1fr 1fr;gap:12px 18px}.hon-recs dd{font-size:25px}}
@media (prefers-reduced-motion:reduce){.hon-wrap{animation:none}}`;
  const cup = on => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${on ? '#ffd9a0' : 'none'}" stroke="${on ? '#ffd9a0' : 'rgba(255,255,255,.7)'}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M7 3.5h10v6a5 5 0 0 1-10 0z"/><path d="M7 5.5H3.8c0 3 1.2 4.8 3.6 5M17 5.5h3.2c0 3-1.2 4.8-3.6 5M12 14.5v3M8 20.5h8M9.5 20.5c0-2 1-3 2.500-3s2.500 1 2.500 3" fill="none"/></svg>`;
  const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  function create(host, cb) {
    const doc = host.ownerDocument, win = doc.defaultView, st = doc.createElement('style'), el = doc.createElement('div'); st.textContent = CSS; el.className = 'hon-wrap'; el.hidden = true; el.tabIndex = -1; host.appendChild(st); host.appendChild(el);
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Trophies'); let from = null;
    function draw() {
      const c = cb.career, s = c.stats, won = c.cups, t = c.tour.state, best = t.titles.length ? F.tour.TIERS[Math.max(...t.titles)].name : '';
      const recs = [[s.marks.toFixed(1), 'best wave, out of 10'], [s.total.toFixed(1), 'best heat, out of 20'], [num(s.pts), 'most points on a wave'], [clock(s.long), 'longest ride'], [Math.round(s.fast * T.MPH) + ' mph', 'top speed on the foil'], [s.air.toFixed(1) + ' s', 'longest air'], [s.tube.toFixed(1) + ' s', 'longest barrel'], [num(s.waves), 'waves ridden'], [s.stops, s.stops === 1 ? 'tour stop won' : 'tour stops won'], [t.titles.length, best ? 'titles, best: ' + best : 'season titles']];
      el.innerHTML = `<div class="hon-in"><div class="hon-head"><h2>Trophies</h2><button type="button" data-own>Done</button></div><dl class="hon-recs">${recs.map(r => `<div><dt>${r[1]}</dt><dd>${r[0]}</dd></div>`).join('')}</dl><h3>${won.length} of ${T.LIST.length} won</h3><ul class="hon-list">${T.LIST.map(q => { const on = won.includes(q.id), a = !on && q.at ? q.at(s) : null, d = a && a[1] % 1 ? 1 : 0; return `<li class="${on ? '' : 'hon-no'}">${cup(on)}<div><b>${q.name}</b><span>${q.how}</span>${a && a[0] > 0 ? `<i><u style="width:${Math.min(100, 100 * a[0] / a[1]).toFixed(0)}%"></u></i>` : ''}</div><em>${on ? 'Won' : SHELL + num(q.pay)}${a ? `<br>${(d || a[1] <= 10 && a[0] % 1 ? a[0].toFixed(1) : Math.floor(a[0]))} of ${a[1]}` : ''}</em></li>`; }).join('')}</ul></div>`;
      el.querySelector('button').addEventListener('click', close);
    }
    function open() { if (!el.hidden) return; from = doc.activeElement; draw(); el.hidden = false; el.scrollTop = 0; el.querySelector('button').focus({ preventScroll: true }); if (cb.open) cb.open(); }
    function close() { if (el.hidden) return; el.hidden = true; if (cb.close) cb.close(); if (from && from.offsetParent) from.focus({ preventScroll: true }); }
    win.addEventListener('keydown', e => {
      if (el.hidden || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation(); const k = e.key, step = { ArrowDown: 80, ArrowUp: -80, PageDown: 0.85 * el.clientHeight, PageUp: -0.85 * el.clientHeight, ' ': 0.85 * el.clientHeight }[k];
      if (k === 'Escape' || k === 'Enter') { e.preventDefault(); if (!e.repeat) close(); } else if (k === 'Tab') { e.preventDefault(); el.querySelector('button').focus({ preventScroll: true }); } else if (step) { e.preventDefault(); el.scrollTop += step; }
    }, true);
    win.addEventListener('keyup', e => { if (!el.hidden) e.stopImmediatePropagation(); }, true);
    return { open, close, get isOpen() { return !el.hidden; } };
  }
  F.honours = { create };
})(typeof window !== 'undefined' ? window : globalThis);
