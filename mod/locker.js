// The locker: pick board, front wing, mast, tail and colours, and see what each swap costs. The 3D kit is drawn by the engine behind this panel.
// create(root, {current, change, close}) -> {open(), close(), isOpen}. All parts and figures come from Foil.gear.
(function (root) {
  const GROUPS = [['board', 'Board'], ['wing', 'Front wing'], ['mast', 'Mast'], ['tail', 'Tail'], ['ski', 'Jet ski'], ['paint', 'Colors']];
  const PAINT = [['colour', 'Board']];      // what the riders wear is picked on the Riders page
  const LEVEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
  const STATS = ['lift', 'speed', 'turn', 'pump', 'glide', 'steady', 'height'], SKI = ['pull', 'top', 'bite', 'rope', 'plow', 'bed', 'trick'];

  /* ---- silhouettes, in centimetres; every option in a group shares one scale ---- */
  const path = pts => 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'z';
  const svg = (w, h, body) => `<svg viewBox="${-w / 2} ${-h / 2} ${w} ${h}" aria-hidden="true" focusable="false">${body}</svg>`;
  // Wing seen from above: rounded planform, swept back towards the tips, scaled so its area is exactly cm2.
  function wing(cm2, ar, sweep) {
    const span = Math.sqrt(ar * cm2), N = 24, f = u => Math.pow(1 - Math.pow(Math.abs(u), 2.4), 0.55), top = [], low = [];
    let mean = 0; for (let i = 0; i < 200; i++) mean += f(-1 + (i + 0.5) / 100) / 200;
    const c0 = cm2 / span / mean;
    for (let i = 0; i <= N; i++) { const u = -Math.cos(Math.PI * i / N), x = u * span / 2, c = c0 * f(u), y = sweep * span * u * u - c0 / 2; top.push([x, y + (c0 - c) * 0.35]); low.push([x, y + (c0 - c) * 0.35 + c]); }
    return `<path d="${path(top.concat(low.reverse()))}"/>`;
  }
  // Board from above, nose to the right, with its two pads.
  function board(p) {
    const L = p.len * 100, W = p.width * 50, up = [], N = 28;
    for (let i = 0; i <= N; i++) { const e = -Math.cos(Math.PI * i / N); up.push([e * L / 2, W * (e < 0 ? 1 - 0.21 * e * e : Math.sqrt(Math.max(0, 1 - Math.pow(e, 2.7))))]); }
    const pad = (a, b) => `<rect x="${a * L}" y="${-W * 0.62}" width="${(b - a) * L}" height="${W * 1.24}" rx="3" fill="#0d2b36" opacity=".45"/>`;
    return `<path d="${path(up.concat(up.map(q => [q[0], -q[1]]).reverse()))}"/>` + pad(-0.42, -0.08) + pad(0, 0.24);
  }
  // Mast from the side: same board above, longer or shorter blade below.
  function mast(p) {
    const m = p.m * 100, y = -50;
    return `<path d="M-52 ${y}h104q-6 8-18 8h-80q-6 0-6-8z" opacity=".55"/><path d="M-8 ${y + 8}h13l-2 ${m - 8}h-9z"/><path d="M-26 ${y + m - 1}h52q5 2 0 5h-52z"/>`;
  }
  // Ski and sled from the side, nose to the right.
  function skiArt(p) {
    if (p.id === 'stand') { const s = p.sled.len * 34; return `<path d="M-24 6V-3L-20 -6H20L30 -14L46 -14L70 1L62 11L44 17H-20z"/><path d="M40 -12L8 -34M2 -36L14 -32" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/><rect x="${-28 - s}" y="8" width="${s}" height="8" rx="4" opacity=".7"/>`; }
    const L = p.id === 'rescue' ? 1.10 : p.id === 'sport' ? 0.96 : 1, s = p.sled.len * 34, x = v => (22 + v * 31 * L).toFixed(1), y = v => (13 - v * 31).toFixed(1), line = q => 'M' + q.map(v => x(v[0]) + ' ' + y(v[1])).join('L') + 'z';
    const back = p.id === 'sport' ? [[-1.2, .42], [-.8, .59], [-.68, .60]] : [[-1.1, .34], [-1.2, .80], [-1.1, .81], [-1, .70], [-.7, .69]];
    return `<path d="${line([[-1.75, .10], [-1.74, .19], [-1.2, .32], ...back, [-.62, .64], [-.42, .64], [-.28, .55], [0, .53], [.22, .58], [.34, .74], [.32, .90], [.2, .90], [.2, .95], [.44, .96], [.52, .70], [.7, .85], [1.1, .64], [1.5, .44], [1.78, .24], [1.78, .09], [1.55, .04], [1.2, -.12], [.7, -.24], [-1.62, -.24]])}"/><path d="${line([[-1.7, .105], [.3, .13], [.6, .11], [1.7, .10], [1.7, .125], [.6, .26], [.3, .165], [-1.7, .135]])}" fill="#0d2b36" opacity=".55"/><rect x="${22 - 57 * L - s}" y="11" width="${s}" height="8" rx="4" opacity=".7"/>`;
  }
  const ART = {
    ski: p => svg(188, 60, skiArt(p)),
    board: p => svg(172, 56, board(p)), wing: p => svg(116, 32, wing(p.cm2, p.ar, 0.045)),
    mast: p => svg(108, 104, mast(p)), tail: p => svg(44, 13, wing(p.cm2, 6, 0.05)),
  };
  const rgb = c => 'rgb(' + c.map(v => Math.round(v * 255)).join(',') + ')';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const CSS = `
.lok-panel{position:fixed;z-index:18;left:0;right:0;bottom:0;max-height:62%;display:flex;flex-direction:column;gap:8px;padding:26px 18px 14px;background:linear-gradient(to top,rgba(4,18,26,.90) 72%,rgba(4,18,26,.55) 90%,transparent);color:#fff;pointer-events:auto;font:500 15px/1.3 Archivo,'Helvetica Neue',Arial,sans-serif;font-stretch:88%;font-variant-numeric:tabular-nums;-webkit-user-select:none;user-select:none;animation:lok-in .24s ease-out;--art:30px}
.lok-panel[hidden],.lok-panel [hidden]{display:none!important}
.lok-head{display:flex;align-items:baseline;justify-content:space-between;gap:0 22px;flex:none}.lok-modes{display:flex;gap:20px}
.lok-panel .lok-mode{position:relative;font-size:18px;font-weight:600;opacity:.74;white-space:nowrap}.lok-mode:hover{opacity:1}.lok-panel .lok-mode[aria-selected=true]{opacity:1;font-weight:700}
.lok-mode[aria-selected=true]::after{content:"";position:absolute;left:0;right:0;bottom:6px;height:2.5px;background:var(--hot,#ff5c2b)}
.lok-book{min-height:0;flex:1 1 auto;overflow:auto;overscroll-behavior:contain;margin:0 -10px;padding:0 10px 8px}
.lok-book h3{margin:20px 0 4px;font-size:21px;font-weight:700;font-stretch:112%}.lok-book h3:first-child{margin-top:4px}
.lok-book>p{font-size:15px;line-height:20px;margin-bottom:6px;text-wrap:pretty}
.lok-trick{display:grid;grid-template-columns:1fr auto;gap:2px 14px;align-items:baseline;padding:9px 0;border-top:1px solid rgba(255,255,255,.2)}
.lok-trick b{font-size:17px;font-weight:700}.lok-trick b i{font-style:normal;font-weight:600;font-size:14px;color:#a6f0b8;margin-left:9px;white-space:nowrap}.lok-trick em{font-style:normal;font-weight:700;font-variant-numeric:tabular-nums}.lok-trick p{grid-column:1/-1;font-size:15px;line-height:20px;text-wrap:pretty}
.lok-panel .lok-how{padding:10px 12px;margin-bottom:14px;border-radius:3px;background:rgba(255,255,255,.12);font-size:15px;line-height:20px}.lok-shut b,.lok-shut em{opacity:.6}.lok-shut p{color:#ffd9a0}
.lok-read .lok-best,.lok-read .lok-segs,.lok-read .lok-body,.lok-read .lok-std,.lok-read .lok-buy,.lok-read .lok-purse{display:none!important}
.lok-skis .lok-best{display:none}.lok-sws[data-group=skin]{margin-top:-4px}
.lok-panel:not(.lok-skis) .lok-forski,.lok-skis .lok-stat:not(.lok-forski){display:none}
.lok-hue .lok-stats{display:none}
.lok-panel *{box-sizing:border-box;margin:0}
.lok-panel button{font:inherit;font-stretch:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer;min-height:44px;min-width:44px;touch-action:manipulation}
.lok-panel button:focus-visible{outline:2px solid #fff;outline-offset:3px;position:relative;z-index:2}
.lok-book:focus-visible{outline:none}
.lok-panel h2{font-size:28px;line-height:1.1;font-weight:700;font-stretch:122%;letter-spacing:-.02em;flex:none}
.lok-best{flex:none}.lok-shop .lok-best,.lok-panel:not(.lok-shop) .lok-purse{display:none}
.lok-purse{flex:none;font-size:16px;line-height:21px}.lok-purse b{font-size:21px;font-weight:700;margin-right:8px;color:#ffd9a0}
.lok-panel .lok-buy{padding:0 22px;border-radius:3px;background:#ffd9a0;color:#07141b;text-shadow:none;font-weight:700;font-stretch:108%;font-size:17px;white-space:nowrap}.lok-panel .lok-buy:hover{background:#ffe6c0}.lok-panel .lok-buy[aria-disabled=true]{background:rgba(255,255,255,.16);color:#fff;cursor:default}
.lok-opt.lok-sale .lok-tag{visibility:inherit;color:#ffd9a0;padding-left:0}.lok-opt.lok-sale .lok-tag::before{content:attr(data-price)}
.lok-panel .lok-opt.lok-sale[aria-checked=true] .lok-tag{background:var(--hot,#ff5c2b);color:#fff;padding-left:7px}.lok-panel .lok-opt.lok-sale[aria-checked=true] .lok-tag::before{content:"Trying"}
.lok-sw.lok-sale i{opacity:.55}
.lok-places{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;max-width:470px}
.lok-panel .lok-places button{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;padding:7px 13px 8px;border-radius:3px;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.5);line-height:1.15;text-align:left}
.lok-places b{font-weight:700;font-size:17px;font-stretch:112%}.lok-places span{font-size:14px;white-space:nowrap}
.lok-places button:hover{box-shadow:inset 0 0 0 1.5px #fff!important}
.lok-places button[aria-pressed=true]{background:#fff;color:#07141b!important;text-shadow:none}
.lok-best p{margin-top:7px!important;font-size:15px;line-height:19px;min-height:19px}
.lok-acts{position:absolute;top:20px;right:18px;display:flex;gap:20px;align-items:center}
.lok-panel .lok-std{font-weight:600;font-size:16px;text-decoration:underline;text-underline-offset:5px;text-decoration-color:rgba(255,255,255,.5)}
.lok-panel .lok-std[aria-disabled=true]{opacity:.55;cursor:default;text-decoration:none}
.lok-panel .lok-done{padding:0 24px;border-radius:3px;background:var(--hot,#ff5c2b);text-shadow:none;font-weight:700;font-stretch:112%;font-size:18px}
.lok-panel .lok-done:hover{background:#ff7548}
.lok-segs{display:flex;flex-wrap:wrap;gap:0 20px;flex:none}
.lok-panel .lok-seg{position:relative;min-width:0;opacity:.74;font-weight:500;font-size:17px;white-space:nowrap}
.lok-seg:hover{opacity:1}
.lok-panel .lok-seg[aria-selected=true]{opacity:1;font-weight:700}
.lok-seg[aria-selected=true]::after{content:"";position:absolute;left:0;right:0;bottom:7px;height:2.5px;background:var(--hot,#ff5c2b)}
.lok-body{min-height:0;overflow:auto;overscroll-behavior:contain;display:grid;gap:12px;margin:0 -18px;padding:4px 18px}
.lok-pages{display:grid;align-content:start}
.lok-page{grid-area:1/1;display:flex;flex-direction:column;gap:8px;min-width:0}
.lok-page:not(.lok-on){visibility:hidden}
.lok-opts{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:10px;flex:1}
.lok-panel .lok-opt{display:flex;flex-direction:column;align-items:flex-start;padding:6px 8px 8px;line-height:17px;text-align:left;border-radius:3px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.24);opacity:.80}
.lok-panel .lok-opt:hover{opacity:1}
.lok-opt svg{display:block;width:100%;height:var(--art);flex:1 0 auto;margin:4px 0;fill:#fff;color:#fff}
.lok-opts[data-group=wing] b span{display:block}.lok-opt b{font-weight:600}.lok-opt b span{white-space:nowrap}
.lok-panel .lok-opt.lok-cur{opacity:1;box-shadow:inset 0 0 0 2px #fff;background:rgba(255,255,255,.13)}
.lok-panel .lok-opt[aria-checked=true]:not(.lok-cur){opacity:1;box-shadow:inset 0 0 0 2.5px var(--hot,#ff5c2b)}
.lok-opt[aria-checked=true] b{font-weight:700}
.lok-tag{visibility:hidden;margin-top:4px;padding:1px 7px 2px;border-radius:3px;font-size:13px;line-height:15px;font-weight:700}
.lok-tag::before{content:"\\a0"}
.lok-cur .lok-tag{visibility:inherit;background:#fff;color:#07141b}.lok-cur .lok-tag::before{content:"Current"}
.lok-opt[aria-checked=true]:not(.lok-cur) .lok-tag{visibility:inherit;background:var(--hot,#ff5c2b);color:#fff}.lok-opt[aria-checked=true]:not(.lok-cur) .lok-tag::before{content:"Trying"}
.lok-note{min-height:44px;font-size:15px;line-height:20px}
.lok-note span{display:block;padding-left:17px;text-indent:-17px}.lok-note span::before{display:inline-block;width:17px;text-indent:0;font-weight:700}
.lok-pro::before{content:"+";color:#a6f0b8}.lok-con::before{content:"\\2212";color:#ff9a78}
.lok-paint{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 4px;border-top:1px solid rgba(255,255,255,.28);padding-top:6px}
.lok-paint p{flex:1 0 90px;line-height:18px}
.lok-paint p b{font-weight:700;display:block}
.lok-sws{display:flex;gap:1px}
.lok-panel .lok-sw{width:44px;height:44px;padding:9px;border-radius:50%}
.lok-sws[data-group=skin] .lok-sw{flex:0 1 44px;min-width:0;padding:9px 0}.lok-sws[data-group=skin]{max-width:100%}.lok-sws[data-group=skin] i{margin:0 auto}.lok-sws[data-group=skin] .lok-cur::after{left:calc(50% - 3px)}
.lok-sw i{display:block;width:26px;height:26px;border-radius:50%}
.lok-sw:hover i{box-shadow:0 0 0 2px rgba(255,255,255,.6)}
.lok-sw[aria-checked=true] i{box-shadow:0 0 0 3px rgba(4,18,26,1),0 0 0 5px #fff}
.lok-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;align-content:start}
.lok-stat{display:grid;grid-template-columns:1fr auto auto;align-items:baseline;gap:3px 7px;font-size:14px;line-height:17px}
.lok-stat span{white-space:nowrap;font-weight:600}
.lok-stat em{font-style:normal;font-weight:700;white-space:nowrap}.lok-stat em small{font-size:.82em;font-weight:500;margin-left:.22em}
.lok-stat u{text-decoration:none;font-weight:700;white-space:nowrap}.lok-stat u.lok-up{color:#a6f0b8}.lok-stat u.lok-dn{color:#ff9a78}
.lok-bar{grid-column:1/-1;position:relative;height:4px;align-self:center}
.lok-well{position:absolute;inset:0;overflow:hidden;background:rgba(255,255,255,.28)}
.lok-fill,.lok-lost,.lok-won{position:absolute;inset:0;transform-origin:0 50%;transform:scaleX(0)}
.lok-fill{background:#fff;transition:transform .35s cubic-bezier(.2,.8,.3,1)}
.lok-lost{background:var(--hot,#ff5c2b)}.lok-won{background:#7fe39a}
.lok-was{position:absolute;top:-5px;bottom:-5px;width:2px;margin-left:-1px;background:#fff;box-shadow:0 0 0 2px rgba(4,18,26,.9)}
.lok-vs .vs-say{display:block;margin:0}
.lok-vs{grid-column:1/-1;min-height:40px;font-size:15px;line-height:20px}
.lok-vs b{font-weight:700}.lok-vs i{display:inline-block;vertical-align:-3px;margin:0 6px 0 2px}.lok-vs .k-now{width:2px;height:15px;background:#fff}
.lok-vs span{white-space:nowrap;margin-right:14px}.lok-vs .k-up,.lok-vs .k-dn{width:14px;height:5px;vertical-align:2px}.lok-vs .k-up{background:#7fe39a}.lok-vs .k-dn{background:var(--hot,#ff5c2b)}
.lok-sw.lok-cur{position:relative}.lok-sw.lok-cur::after{content:"";position:absolute;left:19px;bottom:-1px;width:6px;height:6px;border-radius:50%;background:#fff}
@media (min-width:600px) and (max-width:759.98px){.lok-body{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:8px 26px}.lok-stats{gap:9px 16px}}
@media (min-width:760px){.lok-panel{left:auto;top:0;width:min(560px,54%);max-height:none;padding:clamp(14px,5vh,52px) clamp(20px,3.4vw,52px) clamp(14px,4vh,40px) 90px;background:linear-gradient(to left,rgba(4,18,26,.90) 62%,rgba(4,18,26,.55) 84%,transparent);animation-name:lok-side;justify-content:center;gap:14px}
 .lok-panel h2{font-size:clamp(32px,3.8vw,54px)}
 .lok-acts{position:static;order:9;margin-top:8px;gap:28px}.lok-panel .lok-done{order:-1;height:52px;padding:0 38px}
 .lok-body{margin:0 -6px;padding:4px 6px}}
@media (min-width:760px) and (min-height:640px){.lok-panel{gap:18px;--art:50px}.lok-body{gap:20px}.lok-stats{grid-template-columns:1fr;gap:12px}.lok-stat{grid-template-columns:112px 1fr 76px 44px;align-items:center;gap:12px;font-size:16px}.lok-stat .lok-bar{grid-column:2;grid-row:1}.lok-stat em,.lok-stat u{text-align:right}.lok-note{font-size:17px;min-height:46px}.lok-opt b{font-size:16px}}
@media (max-width:759.98px){.lok-best p{display:none}.lok-panel .lok-places button{min-height:44px;padding:4px 10px}.lok-places b{font-size:15px}.lok-places span{font-size:13px}}
@media (min-width:760px) and (min-height:640px) and (max-height:840px){.lok-panel{gap:11px;--art:34px;padding-top:26px;padding-bottom:24px}.lok-panel h2{font-size:34px}.lok-body{gap:9px}.lok-stats{gap:6px}.lok-opt svg{flex:none!important}.lok-panel .lok-done{height:46px}.lok-note{min-height:40px}}
@media (min-width:760px) and (max-height:639.98px){.lok-panel{--art:24px;gap:8px}.lok-segs{gap:0 13px}.lok-panel .lok-seg{font-size:15px}.lok-panel h2{font-size:26px}.lok-body{gap:6px}.lok-best p{display:none}.lok-vs{min-height:20px}.lok-vs .vs-say{display:none}.lok-stats{gap:6px 20px}}
@media (max-width:759.98px){.lok-head{flex-wrap:wrap}.lok-head h2{flex:1 0 100%}.lok-read.lok-panel{top:0;max-height:none;background:rgba(4,18,26,.90)}.lok-panel .lok-mode{min-height:38px}}
@media (max-width:759.98px){.lok-panel{max-height:74%;--art:24px;gap:6px}.lok-body{gap:6px}.lok-opt svg{flex:none!important}.lok-vs{min-height:20px}.lok-vs .vs-say{display:none}.lok-stats{gap:7px 20px}}
@media (min-width:760px) and (max-height:430px){.lok-panel .lok-opt{font-size:12px;padding-left:6px;padding-right:4px}}
@media (max-width:480px){.lok-segs{gap:0 13px}.lok-panel .lok-seg{font-size:15px}.lok-opts{gap:8px}.lok-panel .lok-opt{font-size:13px}.lok-panel{padding-left:14px;padding-right:14px}}
@media (max-width:599.98px) and (max-height:660px){.lok-panel{--art:22px;gap:4px}.lok-body{gap:6px}.lok-note{min-height:34px;font-size:14px}}
@keyframes lok-in{from{transform:translateY(20px);opacity:0}}
@keyframes lok-side{from{transform:translateX(24px);opacity:0}}
@media (prefers-reduced-motion:reduce){.lok-panel,.lok-panel *{animation:none!important;transition:none!important}}`;

  function create(host, cb) {
    cb = cb || {};
    const G = root.Foil.gear, doc = host.ownerDocument || document, win = doc.defaultView || window;
    const two = s => { const m = /^(\S+) (\S+)$/.exec(s); return m && !/^\d/.test(s) ? `<span>${esc(m[1])}</span> <span>${esc(m[2])}</span>` : `<span>${esc(s)}</span>`; };
    const row = (c, n, list, look) => `<div class="lok-paint"><p>${n}<b data-name="${c}"></b></p><div class="lok-sws" role="radiogroup" aria-label="${n} colour" data-group="${c}">` + list.map(o => `<button type="button" class="lok-sw" role="radio" data-id="${o.id}" aria-label="${esc(o.name)}" title="${esc(o.name)}"><i style="background:${look(o)}"></i></button>`).join('') + '</div></div>', split = (a, b) => `linear-gradient(120deg,${rgb(a)} 62%,${rgb(b)} 62%)`;
    const page = ([k, name]) => k === 'paint'
      ? `<div class="lok-page lok-hues" id="lok-p-paint" role="tabpanel" aria-label="${name}">` + PAINT.map(([c, n]) => row(c, n, G.COLOURS, o => c === 'suit' ? rgb(o.a) : split(o.a, o.b))).join('') + '</div>'
      : `<div class="lok-page" id="lok-p-${k}" role="tabpanel" aria-label="${name}"><div class="lok-opts" role="radiogroup" aria-label="${name}" data-group="${k}">` +
        G.PARTS[k].map(o => `<button type="button" class="lok-opt" role="radio" data-id="${o.id}" aria-label="${esc(o.name)}">${ART[k](o)}<b>${two(o.name)}</b><span class="lok-tag"></span></button>`).join('') + `</div><p class="lok-note" aria-live="polite" data-note="${k}"></p>${k === 'ski' ? row('skin', 'Paint', G.SKINS, o => split(o.body, o.accent)) : ''}</div>`;

    const style = doc.createElement('style'); style.textContent = CSS;
    const el = doc.createElement('section'); el.className = 'lok-panel'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Locker');
    el.innerHTML = `<div class="lok-head"><h2>Locker</h2><div class="lok-modes" role="tablist" aria-label="Locker"><button type="button" class="lok-mode" role="tab" data-mode="">Gear</button><button type="button" class="lok-mode" role="tab" data-mode="1">Trick book</button><button type="button" class="lok-mode lok-to" data-go="shop">Shop</button></div></div><p class="lok-purse" aria-live="polite"></p>
<div class="lok-best" role="group" aria-label="Optimal kit for each place"><div class="lok-places">${(cb.spots || []).map(s => `<button type="button" data-best="${s.id}"><b>Optimal</b><span>${esc(s.name)}</span></button>`).join('')}</div><p aria-live="polite"></p></div>
<div class="lok-segs" role="tablist" aria-label="Part to change">${GROUPS.map(([k, n]) => `<button type="button" class="lok-seg" role="tab" data-tab="${k}" aria-controls="lok-p-${k}">${n}</button>`).join('')}</div>
<div class="lok-body"><div class="lok-pages">${GROUPS.map(page).join('')}</div>
<div class="lok-stats"><p class="lok-vs"></p>${[...STATS, ...SKI].map(k => `<div class="lok-stat${SKI.includes(k) ? ' lok-forski' : ''}" data-stat="${k}"><span></span><em></em><u></u><div class="lok-bar" role="meter" aria-valuemin="0" aria-valuemax="100"><div class="lok-well"><div class="lok-lost"></div><div class="lok-won"></div><div class="lok-fill"></div></div><i class="lok-was"></i></div></div>`).join('')}
</div></div>
<div class="lok-book" tabindex="0" aria-label="Trick book" hidden></div>
<div class="lok-acts"><button type="button" class="lok-std">Standard kit</button><button type="button" class="lok-buy" hidden></button><button type="button" class="lok-done">Done</button></div>`;
    host.appendChild(style); host.appendChild(el);
    const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];
    for (const b of $$('[data-id]')) b.dataset.name0 = b.getAttribute('aria-label');
    const std = $('.lok-std'), done = $('.lok-done'), buy = $('.lok-buy'), fmt = v => v.toLocaleString('en-US'); let shop = null;      // shop: in the campaign the gear has to be bought. {shells, owns(k, id), price(k, id), buy(k, id)}
    const wants = () => !shop ? [] : (tab === 'paint' ? ['colour'] : tab === 'ski' ? ['ski', 'skin'] : [tab]).filter(k => !shop.owns(k, sel[k])), cost = () => wants().reduce((a, k) => a + shop.price(k, sel[k]), 0);
    const tabs = $$('.lok-seg'), modes = $$('.lok-mode[data-mode]'), toShop = $('.lok-to'), book = $('.lok-book'); let reading = false;
    // Every trick there is, what it pays and how to do it
    function write() {
      const T = root.Foil.tricks, got = cb.landed ? cb.landed() : {}, touch = host.classList.contains('touch'), say = s => esc(touch ? s.replace(/\bDown\b/g, 'Less gas').replace(/\bUp\b(?= right)/g, 'More gas') : s);
      const page = cb.page && cb.page(); let open = 0, all = 0;                                  // in the campaign: what has to be finished before a trick opens
      const line = (id, t, n) => { const by = page ? page(id) : ''; all++; if (!by) open++; return `<div class="lok-trick${by ? ' lok-shut' : ''}"><b>${esc(t.name)}${n ? `<i>Landed ${fmt(n)}</i>` : ''}</b><em>${by ? 'Locked' : fmt(t.base) + '+'}</em><p>${by ? `Finish \u201c${esc(by)}\u201d to unlock` : say(t.how)}</p></div>`; };
      const pages = `<h3>On the foil</h3><p>Hold a move longer and lean harder to earn more. Link different moves to build a multiplier, up to \u00d78.</p>` + T.IDS.map(id => line(id, T.TRICKS[id], got[id])).join('') + `<h3>On the jet ski</h3><p>${touch ? '' : 'Arrow keys. '}What you do going up the wave decides the trick. In Free Play, pick Just the ski.</p>` + Object.keys(T.JET).filter(id => T.JET[id].how).map(id => line('ski:' + id, T.JET[id], 0)).join('');
      book.innerHTML = `<p class="lok-how">${page ? (open < all ? `<b>${open} of ${all} unlocked.</b> Tricks unlock as you finish the tutorial, then all 3 goals of each mission. Land a foil trick early and it unlocks right away.` : `<b>All ${all} unlocked.</b> You finished the campaign\u2019s trick book.`) : 'Every trick is open in Free Play. In the Campaign, they unlock as you finish missions.'}</p>` + pages;
    }
    function read(on) { reading = on; if (on) { write(); book.scrollTop = 0; } book.hidden = !on; el.classList.toggle('lok-read', on); for (const m of modes) { const y = !!m.dataset.mode === on; m.setAttribute('aria-selected', String(y)); m.tabIndex = y ? 0 : -1; } }
    let open = false, tab = 'board', sel = G.clean(null), current = sel;   // current = what he was riding when the locker opened
    const same = (a, b) => Object.keys(G.DEFAULT).every(k => a[k] === b[k]), std0 = () => ({ ...G.DEFAULT, rider: sel.rider, fits: sel.fits, hues: sel.hues, suit: sel.suit });      // standard kit, same person

    function render() {
      const p = G.parts(sel), now = G.stats(sel), was = G.stats(current);
      for (const t of tabs) { const on = t.dataset.tab === tab; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; $('#lok-p-' + t.dataset.tab).classList.toggle('lok-on', on); }
      { const lv = cb.level ? cb.level() : 'medium', KEYS = ['board', 'wing', 'mast', 'tail'], fits = id => { const o = G.optimal(id, lv); return KEYS.every(k => o[k] === sel[k]); }; let on = '';
        for (const b of $$('[data-best]')) { const y = fits(b.dataset.best); b.setAttribute('aria-pressed', String(y)); if (y) on += (on ? ' and ' : '') + b.lastChild.textContent; }
        $('.lok-best p').textContent = on ? 'Best for ' + on + ' on ' + LEVEL[lv] : 'Picks the board and foil for that wave on ' + LEVEL[lv]; }
      for (const g of $$('[data-group]')) for (const b of g.children) { const on = b.dataset.id === sel[g.dataset.group]; const cur = b.dataset.id === current[g.dataset.group]; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; b.classList.toggle('lok-cur', cur); b.setAttribute('aria-label', b.dataset.name0 + (cur ? ', current' : '')); }
      for (const n of $$('[data-note]')) { const o = p[n.dataset.note]; if (n.dataset.id0 !== o.id) { n.dataset.id0 = o.id; n.innerHTML = `<span class="lok-pro">${esc(o.good)}</span><span class="lok-con">${esc(o.bad)}</span>`; } }
      for (const n of $$('[data-name]')) n.textContent = p[n.dataset.name].name + (sel[n.dataset.name] === current[n.dataset.name] ? ' (current)' : '');
      el.classList.toggle('lok-skis', tab === 'ski'); el.classList.toggle('lok-hue', tab === 'paint');
      for (const row of $$('[data-stat]')) {
        const s = now[row.dataset.stat], o = was[row.dataset.stat], diff = Math.abs(o.v - s.v) > 0.004, bar = row.querySelector('.lok-bar'), mark = row.querySelector('.lok-was');
        const fig = v => v.num === undefined ? Math.round(v.v * 100) : v.num, d = Math.round((fig(s) - fig(o)) * 10) / 10, [name, em, u] = row.children;
        name.textContent = s.label; em.innerHTML = fig(s) + (s.unit ? `<small>${s.unit}</small>` : ''); u.textContent = d ? (d > 0 ? '+' : '\u2212') + Math.abs(d) : ''; u.className = d ? (d > 0) !== !!s.less ? 'lok-up' : 'lok-dn' : '';
        // white: what both have. Green past the tick: gained on what he rides now. Red up to the tick: lost
        row.querySelector('.lok-fill').style.transform = `scaleX(${Math.min(s.v, diff ? o.v : 1)})`;
        row.querySelector('.lok-won').style.transform = `scaleX(${diff && s.v > o.v ? s.v : 0})`;
        row.querySelector('.lok-lost').style.transform = `scaleX(${diff && o.v > s.v ? o.v : 0})`;
        mark.style.left = o.v * 100 + '%'; mark.hidden = !diff;
        const say = v => fig(v) + (v.unit ? ' ' + v.unit : ' out of 100');
        bar.setAttribute('aria-label', s.label); bar.setAttribute('aria-valuenow', Math.round(s.v * 100)); bar.setAttribute('aria-valuetext', say(s) + (diff ? ', current ' + say(o) : ''));
      }
      { // what is being compared with what
        const kinds = tab === 'ski' ? ['ski'] : ['board', 'wing', 'mast', 'tail'], changed = kinds.filter(k => sel[k] !== current[k]), old = G.parts(current), WORD = { board: 'board', wing: 'wing', mast: 'mast', tail: 'tail', ski: 'jet ski' };
        const one = changed.length === 1 ? changed[0] : '';
        $('.lok-vs').innerHTML = tab === 'paint' ? '' : !changed.length ? `<span class="vs-say">Your current ${WORD[tab]}: <b>${esc(old[tab].name)}</b></span><span>Pick another to compare</span>`
          : `<span class="vs-say">${one ? `<b>${esc(p[one].name)}</b> against your current <b>${esc(old[one].name)}</b>` : 'This kit against your <b>current kit</b>'}</span>` + `<span><i class="k-now"></i>Current</span><span><i class="k-up"></i>Better</span><span><i class="k-dn"></i>Worse</span>`;
      }
      std.setAttribute('aria-disabled', String(same(sel, std0())));
      el.classList.toggle('lok-shop', !!shop);
      for (const g of $$('[data-group]')) for (const b of g.children) { const sale = !!shop && !shop.owns(g.dataset.group, b.dataset.id), c = sale ? shop.price(g.dataset.group, b.dataset.id) : 0; b.classList.toggle('lok-sale', sale); const t = b.querySelector('.lok-tag'); if (t) t.dataset.price = fmt(c); if (sale) b.setAttribute('aria-label', b.dataset.name0 + ', ' + (shop.prize(g.dataset.group, b.dataset.id) || fmt(c) + ' shells')); }
      if (shop) { const c = cost(), won = wants().map(k => shop.prize(k, sel[k])).find(Boolean), can = !won && c <= shop.shells; $('.lok-purse').innerHTML = `<b>${fmt(shop.shells)} shells</b>Earn more on waves`; buy.hidden = !c && !won; buy.textContent = won ? won : can ? `Buy for ${fmt(c)}` : `Costs ${fmt(c)}, you need ${fmt(c - shop.shells)} more`; buy.setAttribute('aria-disabled', String(!can)); } else buy.hidden = true;
    }
    function pick(next) {
      next = G.clean(next); if (same(next, sel)) return;
      sel = next; render(); if (typeof cb.change === 'function') cb.change({ ...sel });
    }
    const tell = () => { if (cb.tab) cb.tab(tab); };
    const show = k => { if (k !== tab) { tab = k; render(); tell(); $('.lok-body').scrollTop = 0; } };
    const finish = () => { if (open) { if (shop) { const own = { ...sel }; for (const k in own) if (!shop.owns(k, own[k])) own[k] = shop.owns(k, current[k]) ? current[k] : G.DEFAULT[k]; if (!same(own, sel)) { sel = own; if (cb.change) cb.change({ ...sel }); } }      // what he did not buy goes back on the rack
      api.close(); if (typeof cb.close === 'function') cb.close(); } };

    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b === done) finish(); else if (b === toShop) { finish(); if (cb.toShop) cb.toShop(tab); }
      else if (b.dataset.mode !== undefined) read(!!b.dataset.mode);
      else if (b === std) pick(std0());
      else if (b === buy) { if (shop && cost() <= shop.shells && !wants().some(k => shop.prize(k, sel[k]))) { for (const k of wants()) { shop.buy(k, sel[k]); current = { ...current, [k]: sel[k] }; } if (cb.bought) cb.bought(); render(); done.focus({ preventScroll: true }); } }
      else if (b.dataset.best) pick({ ...sel, ...G.optimal(b.dataset.best, cb.level ? cb.level() : 'medium') });
      else if (b.dataset.tab) show(b.dataset.tab);
      else pick({ ...sel, [b.parentNode.dataset.group]: b.dataset.id });
    });
    // While open the locker owns the keyboard: nothing reaches the game underneath.
    win.addEventListener('keydown', e => {
      if (!open || e.ctrlKey || e.metaKey || e.altKey) return;
      e.stopImmediatePropagation();
      const f = el.contains(doc.activeElement) ? doc.activeElement : null, key = e.key;
      if (key === 'Escape' || (key === 'Enter' && f !== std && f !== buy && f !== toShop && !(f && f.dataset.mode !== undefined && !!f.dataset.mode !== reading) && !(f && (f.dataset.best || f.dataset.tab && f.dataset.tab !== tab)))) { e.preventDefault(); if (!e.repeat) finish(); return; }
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[key];
      if (reading && !(f && f.dataset.mode !== undefined && /Left|Right/.test(key)) && (step || ['Home', 'End', 'PageUp', 'PageDown', ' '].includes(key)) && !(key === ' ' && f && f !== book)) { e.preventDefault(); const h = book.clientHeight * 0.85; book.scrollTop += key === 'Home' ? -1e6 : key === 'End' ? 1e6 : key === 'PageUp' ? -h : key === 'PageDown' || key === ' ' ? h : step * 70; return; }
      if (step || key === 'Home' || key === 'End') {
        const row = f && (f.dataset.tab || f.dataset.id || f.dataset.mode !== undefined) ? [...f.parentNode.children] : null;
        e.preventDefault(); if (!row) { if (!f) tabs.find(t => t.dataset.tab === tab).focus(); return; }
        const to = row[key === 'Home' ? 0 : key === 'End' ? row.length - 1 : (row.indexOf(f) + step + row.length) % row.length];
        to.focus(); to.click();
      } else if (key === 'Tab') {                                    // stay inside the panel
        const list = $$('button,.lok-book').filter(b => b.tabIndex === 0 && b.offsetParent && win.getComputedStyle(b).visibility === 'visible'), i = list.indexOf(f), last = list.length - 1;
        if (i < 0 || (e.shiftKey ? i === 0 : i === last)) { e.preventDefault(); list[e.shiftKey ? last : 0].focus(); }
      } else if (key === ' ' && !f) e.preventDefault();
    }, true);

    const api = {
      get isOpen() { return open; },
      open(first) {
        if (open) return; const bk = first === 'book'; if (first && !bk) tab = first;
        sel = G.clean(typeof cb.current === 'function' ? cb.current() : null); current = sel; shop = cb.shop ? cb.shop() : null; open = true; tell();
        render(); el.hidden = false; $('.lok-body').scrollTop = 0; read(bk); (bk ? book : tabs.find(t => t.dataset.tab === tab)).focus({ preventScroll: true });
      },
      close() { open = false; el.hidden = true; },
    };
    return api;
  }

  const API = { create, ART };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).locker = API;
})(typeof window !== 'undefined' ? window : globalThis);
