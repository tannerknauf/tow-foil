// The shop: everything shells can buy, the sponsors, and the swell trips. What he tries on is drawn on him, his board or his ski by the engine, on the side this panel leaves free.
// create(host, cb) -> {open(at), close(), isOpen, view, room(), want(), show(k, id, canvas)}. cb: {current, change, close, shop, bought, fly, size}
// tally(host): the line on the result card with the shells he just earned and what he is saving for.
(function (root) {
  const F = root.Foil, G = F.gear, C = F.campaign, { SHELL, num } = F.scoreboard, T = F.trips;
  const CATS = [['vest', 'Vests', ['vest']], ['shorts', 'Board shorts', ['shorts']], ['top', 'Rash guards', ['top']], ['helmet', 'Helmets', ['helmet']], ['art', 'Board art', ['art', 'colour']], ['wrap', 'Ski wraps', ['wrap', 'skin']], ['kit', 'Boards and foils', ['board', 'wing', 'mast', 'tail']], ['ski', 'Jet skis', ['ski']], ['boat', 'Boat', ['boat', 'hull']]];
  const HEAD = { art: 'Graphics', colour: 'Colors', wrap: 'Wraps', skin: 'Paint', board: 'Boards', wing: 'Front wings', mast: 'Masts', tail: 'Tails', boat: 'Upgrades', hull: 'Paint' }, ON = { board: 'Riding', wing: 'Riding', mast: 'Riding', tail: 'Riding', ski: 'Riding', art: 'On the board', colour: 'On the board', wrap: 'On the ski', skin: 'On the ski', hull: 'On the boat', boat: 'On the boat' };
  const catOf = k => (CATS.find(c => c[2].includes(k)) || CATS[0])[0], esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LINE = p => `<svg viewBox="0 0 64 48" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const BOAT = { rack: LINE('<path d="M14 40V10M50 40V10M14 16h36M14 28h36"/><path d="M8 13q24-6 48 0-24 5-48 0z" fill="#ffd9a0" stroke="none"/><path d="M8 25q24-6 48 0-24 5-48 0z" fill="#ff5c2b" stroke="none"/>'), motor: LINE('<path d="M20 8h22q4 0 4 5v9H17v-9q0-5 3-5z" fill="#ffd9a0" stroke="none"/><path d="M26 22v14q0 5 5 5h3q3 0 3-5V22M22 38h20M18 14h26"/>'), spare: LINE('<path d="M10 11q22-6 46 0-22 5-46 0z" fill="#ffd9a0" stroke="none"/><path d="M33 14v20M16 36q17-6 34 0"/>') };

  const CSS = `
.shp{position:fixed;z-index:18;right:0;top:0;bottom:0;width:min(680px,58%);display:flex;flex-direction:column;gap:clamp(8px,1.7vh,16px);padding:clamp(14px,4vh,40px) clamp(20px,3vw,44px) clamp(14px,3.4vh,34px) 84px;background:linear-gradient(to left,rgba(4,18,26,.92) 74%,rgba(4,18,26,.6) 88%,transparent);color:#fff;pointer-events:auto;font:500 15px/1.35 Archivo,'Helvetica Neue',Arial,sans-serif;font-stretch:88%;font-variant-numeric:tabular-nums;-webkit-user-select:none;user-select:none;animation:shp-side .24s ease-out}
.shp[hidden],.shp [hidden]{display:none!important}.shp *{box-sizing:border-box;margin:0}
.shp button{font:inherit;font-stretch:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer;min-height:44px;min-width:44px;touch-action:manipulation}
.shp button:focus-visible{outline:2px solid #fff;outline-offset:2px}
.shp-head{display:flex;align-items:flex-end;gap:0 26px;flex:none}.shp-head h2{font-size:clamp(30px,3.6vw,52px);line-height:1;font-weight:700;font-stretch:122%;letter-spacing:-.02em;margin-right:auto}
.shp .shp-mode{position:relative;font-size:18px;font-weight:600;opacity:.76;white-space:nowrap}.shp-mode:hover{opacity:1}.shp .shp-mode[aria-selected=true]{opacity:1;font-weight:700}.shp-mode[aria-selected=true]::after,.shp-cat[aria-selected=true]::after{content:"";position:absolute;left:0;right:0;bottom:6px;height:2.5px;background:var(--hot,#ff5c2b)}
.shp-purse{flex:none;display:flex;align-items:baseline;justify-content:space-between;gap:4px 18px;font-size:16px;line-height:22px}.shp-purse b{font-size:24px;font-weight:700;font-stretch:108%;color:#ffd9a0;white-space:nowrap}.shp-purse span{text-align:right}
.shp-cats{display:flex;flex-wrap:wrap;gap:0 18px;flex:none;border-bottom:1px solid rgba(255,255,255,.2)}
.shp .shp-cat{position:relative;font-size:16px;min-height:40px;opacity:.76;white-space:nowrap}.shp-cat:hover{opacity:1}.shp .shp-cat[aria-selected=true]{opacity:1;font-weight:700}
.shp-body{flex:1 1 0;min-height:0;overflow:auto;overscroll-behavior:contain;margin:0 -8px;padding:4px 8px 10px;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.35) transparent}
.shp-body h3{margin:14px 0 7px;font-size:17px;font-weight:700;font-stretch:108%}.shp-body h3:first-child{margin-top:0}
.shp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(134px,1fr));gap:10px}
.shp .shp-card{display:flex;flex-direction:column;text-align:left;border-radius:3px;overflow:hidden;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}
.shp .shp-card:hover{background:rgba(255,255,255,.15)}.shp .shp-card[aria-checked=true]{box-shadow:inset 0 0 0 2.5px #fff;background:rgba(255,255,255,.16)}
.shp-pic{position:relative;display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:4/3;background:rgba(9,45,60,.65);overflow:hidden}.shp-pic canvas{width:100%;height:100%;display:block;animation:shp-fade .25s}.shp-pic svg{width:86%;height:74%;fill:#fff;color:#fff}.shp-pic svg[fill=none]{fill:none}.shp-pic .shp-ball{width:52px;height:52px;border-radius:50%;box-shadow:0 0 0 1.5px rgba(255,255,255,.5)}
.shp-card>b{padding:7px 10px 0;font-size:15px;line-height:18px;font-weight:700}.shp-tag{padding:1px 10px 8px;font-size:14px;line-height:19px;font-weight:600}
.shp-cost{color:#ffd9a0;font-weight:700}.shp-far{color:rgba(255,255,255,.82)}.shp-far .shell{opacity:.6}.shp-own{color:#c4f7d0}.shp-on{color:#a6f0b8;font-weight:700}
.shp-pinned::after{content:"Saving";position:absolute;left:7px;top:7px;padding:1px 7px 2px;border-radius:2px;background:#ffd9a0;color:#07141b;font-size:13px;line-height:16px;font-weight:700}
.shp-foot{flex:none;display:grid;grid-template-columns:1fr auto;align-items:end;gap:10px 20px;padding-top:12px;border-top:1px solid rgba(255,255,255,.2)}
.shp-what{min-height:70px}.shp-what b{display:block;font-size:22px;line-height:26px;font-weight:700;font-stretch:112%}.shp-what p{font-size:15px;line-height:20px;text-wrap:pretty;max-width:46ch}.shp-what p i{font-style:normal;font-weight:700;margin-right:7px}.shp-what .shp-pro i{color:#a6f0b8}.shp-what .shp-con i{color:#ff9a78}
.shp-acts{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:8px 20px}
.shp .shp-buy{height:50px;padding:0 24px;border-radius:3px;background:#ffd9a0;color:#07141b;font-weight:700;font-stretch:108%;font-size:18px;white-space:nowrap}.shp .shp-buy:hover{background:#ffe6c0}.shp .shp-buy[aria-disabled=true]{background:rgba(255,255,255,.15);color:#fff;cursor:default}.shp-buy .shell{margin-left:.35em}
.shp .shp-pin,.shp .shp-gear{font-weight:600;font-size:16px;white-space:nowrap;text-decoration:underline;text-underline-offset:5px;text-decoration-color:rgba(255,255,255,.5)}.shp .shp-pin:hover,.shp .shp-gear:hover{text-decoration-color:#fff}
.shp .shp-done{margin-left:auto;height:50px;padding:0 30px;border-radius:3px;background:var(--hot,#ff5c2b);font-weight:700;font-stretch:112%;font-size:18px}.shp .shp-done:hover{background:#ff7548}
/* sponsors */
.shp-logos{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.shp .shp-logo{position:relative;text-align:left;border-radius:3px;overflow:hidden}.shp-logo canvas{display:block;width:100%;aspect-ratio:2/1;border-radius:3px}.shp-logo span{display:block;padding:4px 2px 2px;font-size:14px;line-height:18px;font-weight:600}
.shp-logo.shp-shut canvas{opacity:.42}.shp .shp-logo[aria-checked=true] canvas{box-shadow:0 0 0 2.5px rgba(4,18,26,1),0 0 0 5px #fff}.shp-logos{padding:5px}
.shp-deal{margin-top:12px}.shp-deal h3{margin:0;font-size:26px;line-height:30px;font-stretch:115%}.shp-deal>p{font-size:16px;line-height:22px}.shp-deal ul{list-style:none;padding:0;margin:10px 0 8px}
.shp-deal li{display:grid;grid-template-columns:1fr auto auto;gap:0 16px;padding:8px 0 9px;border-top:1px solid rgba(255,255,255,.18);font-size:16px;line-height:21px}.shp-deal li em{font-style:normal;color:rgba(255,255,255,.85);white-space:nowrap}.shp-deal li b{font-weight:700;color:#ffd9a0;white-space:nowrap;min-width:58px;text-align:right}.shp-deal li.shp-ok,.shp-deal li.shp-ok b{color:#a6f0b8}
.shp-bar{grid-column:1/-1;height:3px;margin-top:6px;background:rgba(255,255,255,.22)}.shp-bar i{display:block;height:100%;background:#fff}.shp-ok .shp-bar i{background:#7fe39a}
/* trips */
.shp-trips{display:grid;gap:10px}.shp .shp-trip{display:grid;grid-template-columns:1fr auto;gap:0 16px;padding:11px 15px 12px;text-align:left;border-radius:3px;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}.shp .shp-trip[aria-checked=true]{box-shadow:inset 0 0 0 2.5px #fff;background:rgba(255,255,255,.16)}.shp-trip b{font-size:21px;line-height:26px;font-weight:700;font-stretch:112%}.shp-trip em{font-style:normal;font-weight:700;line-height:26px;white-space:nowrap}.shp-trip span{grid-column:1/-1;font-size:15px;line-height:20px}.shp-trip.shp-shut b,.shp-trip.shp-shut span{opacity:.75}
.shp-cols{display:grid;grid-template-columns:1fr 1fr;gap:4px 34px;margin-top:14px}.shp-cols h3{margin:0 0 3px}.shp-cols dl{display:grid;grid-template-columns:1fr auto;font-size:16px;line-height:24px}.shp-cols dd{font-weight:700;text-align:right}
.shp-panel-in{animation:shp-fade .2s}
@media (min-width:760px) and (max-width:1099.98px){.shp{width:62%;padding-left:64px}.shp-logos{grid-template-columns:repeat(4,minmax(0,1fr))}.shp-head{gap:0 18px}.shp .shp-mode{font-size:16px}}
@media (min-width:760px) and (max-height:560px){.shp{gap:6px;padding-top:12px;padding-bottom:10px}.shp-head h2{font-size:26px}.shp-what{min-height:0}.shp-what b{font-size:18px;line-height:21px}.shp-what p{font-size:14px;line-height:17px}.shp-foot{padding-top:7px;gap:5px 16px}.shp .shp-buy,.shp .shp-done{height:44px;font-size:16px}.shp .shp-cat{font-size:15px;min-height:34px}.shp-cats{gap:0 13px}.shp-purse b{font-size:19px}.shp-purse{font-size:14px;line-height:18px}.shp-grid{grid-template-columns:repeat(auto-fill,minmax(112px,1fr))}.shp-pic{aspect-ratio:16/10}}
@media (max-width:759.98px){.shp{left:0;width:auto;top:auto;height:min(500px,62%);gap:7px;padding:24px 14px 12px;background:linear-gradient(to top,rgba(4,18,26,.94) 86%,rgba(4,18,26,.6) 95%,transparent);animation-name:shp-up}
 .shp.shp-tall{height:min(640px,82%)}
 .shp-head{gap:0 16px}.shp-head h2{font-size:26px;line-height:44px}.shp .shp-mode{font-size:16px}.shp-purse{font-size:14px;line-height:18px}.shp-purse b{font-size:19px}
 .shp-cats{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin:0 -14px;padding:0 14px;gap:0 17px}.shp-cats::-webkit-scrollbar,.shp-row::-webkit-scrollbar{display:none}.shp .shp-cat{flex:none}
 .shp:not(.shp-tall) .shp-body{display:flex;overflow-x:auto;overflow-y:hidden;gap:10px;padding:2px 14px 4px;margin:0 -14px;scrollbar-width:none}.shp:not(.shp-tall) .shp-body h3{display:none}.shp:not(.shp-tall) .shp-grid{display:flex;gap:10px}.shp:not(.shp-tall) .shp-card{flex:none;width:124px}.shp:not(.shp-tall) .shp-pic{flex:1 1 0;min-height:0;aspect-ratio:auto}
 .shp-foot{padding-top:8px;gap:6px 14px}.shp-what{min-height:62px}.shp-what b{font-size:18px;line-height:22px}.shp-what p{font-size:14px;line-height:18px}.shp-acts{gap:4px 14px;flex-wrap:nowrap}.shp .shp-buy{height:46px;padding:0 15px;font-size:15px}.shp .shp-done{height:46px;padding:0 20px;font-size:16px}.shp .shp-pin{font-size:14px;white-space:normal;line-height:17px}.shp .shp-gear{display:none}
 .shp-logos{gap:9px}.shp-logo span{font-size:12px;line-height:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.shp-deal h3{font-size:21px;line-height:25px}.shp-deal>p{font-size:14px;line-height:18px}.shp-deal li{font-size:14px;line-height:18px;gap:0 10px;padding:6px 0 7px}.shp-deal li b{min-width:46px}.shp-cols{gap:4px 20px}.shp-cols dl{font-size:14px;line-height:21px}}
@media (max-width:759.98px) and (max-height:700px){.shp-what p:nth-of-type(n+2){display:none}.shp-what{min-height:42px}}
@keyframes shp-side{from{transform:translateX(24px);opacity:0}}@keyframes shp-up{from{transform:translateY(20px);opacity:0}}@keyframes shp-fade{from{opacity:0}}
@media (prefers-reduced-motion:reduce){.shp,.shp *{animation:none!important;transition:none!important}}`;

  function create(host, cb) {
    const doc = host.ownerDocument, win = doc.defaultView, st = doc.createElement('style'), el = doc.createElement('section'); st.textContent = CSS; el.className = 'shp'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Shop');
    el.innerHTML = `<div class="shp-head"><h2>Shop</h2><div role="tablist" aria-label="Shop" style="display:flex;gap:inherit">${[['items', 'Gear'], ['sponsors', 'Sponsors'], ['trips', 'Trips']].map(m => `<button type="button" class="shp-mode" role="tab" data-mode="${m[0]}">${m[1]}</button>`).join('')}</div></div><div class="shp-purse"><b aria-live="polite"></b><span></span></div>
<div class="shp-cats" role="tablist" aria-label="Kind">${CATS.map(c => `<button type="button" class="shp-cat" role="tab" data-cat="${c[0]}">${c[1]}</button>`).join('')}</div><div class="shp-body"></div>
<div class="shp-foot"><div class="shp-what" aria-live="polite"></div><div class="shp-acts"><button type="button" class="shp-buy"></button><button type="button" class="shp-pin"></button><button type="button" class="shp-done">Done</button></div></div>`;
    host.appendChild(st); host.appendChild(el);
    const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)], body = $('.shp-body'), what = $('.shp-what'), buy = $('.shp-buy'), pin = $('.shp-pin'), done = $('.shp-done');
    let open = false, mode = 'items', cat = 'vest', at = { k: 'vest', id: 'slim' }, shop = null, worn = null, tries = {}, who = '', trip = 'glass', shots = new Map(), shown = null, drawn = '';
    const owns = (k, id) => !shop || (k === 'boat' ? shop.has(id) : shop.owns(k, id)), price = (k, id) => shop ? shop.price(k, id) : 0, how = (k, id) => shop ? shop.prize(k, id) : '', kinds = () => CATS.find(c => c[0] === cat)[2].filter(k => shop || k !== 'boat'), kit = () => dress({ ...worn, ...tries });
    // rash guards and board shorts only show with that outfit on, so trying one puts it on
    // and the rash guard outfit has no vest until he tries one on over it
    const outfit = (f, r, k) => { const now = f[r], to = k === 'top' ? 'rash' : k === 'shorts' ? now === 'rashvest' ? now : 'rash' : k === 'vest' && now === 'rash' ? 'rashvest' : now; return to === now ? f : { ...f, [r]: to }; }, dress2 = (k, id) => ({ ...worn, [k]: id, fits: outfit(worn.fits, worn.rider, k) });
    const wears = (k, id) => { const f = worn.fits[worn.rider]; return worn[k] === id && (k === 'vest' ? f !== 'rash' : k === 'top' || k === 'shorts' ? f === 'rash' || f === 'rashvest' : true); };      // on him, and not under or instead of something else
    const dress = k => { for (const q of ['vest', 'shorts', 'top']) if (tries[q]) k = { ...k, fits: outfit(k.fits, k.rider, q) }; return k; }, tell = () => cb.change(kit());
    const look = (k, o) => k === 'colour' || k === 'skin' || k === 'hull' ? `<i class="shp-ball" style="background:linear-gradient(120deg,${rgb(k === 'skin' ? o.body : o.a)} 58%,${rgb(k === 'skin' ? o.accent : o.b)} 58%)"></i>` : k === 'boat' ? BOAT[o.id] || '' : ['board', 'wing', 'mast', 'tail'].includes(k) ? F.locker.ART[k](o) : '', rgb = c => 'rgb(' + c.map(v => Math.round(v * 255)).join() + ')';
    const sig = k => { const q = worn; return [q.rider, q.hues[q.rider], outfit(q.fits, q.rider, k)[q.rider], G.LOOKS[k] && k !== 'art' && k !== 'wrap' ? '' : [q.board, q.colour, q.ski, q.skin].join()].join(); }, key = (k, id) => k + '/' + id + '/' + sig(k), pics = k => k === 'ski' || G.LOOKS[k];
    const tag = (k, o) => { const on = k === 'boat' ? shop && shop.has(o.id) : wears(k, o.id); if (on) return `<span class="shp-tag shp-on">${ON[k] || 'Wearing'}</span>`; if (owns(k, o.id)) return `<span class="shp-tag shp-own">${shop ? 'Owned' : 'Yours to use'}</span>`; const h = how(k, o.id); if (h) return `<span class="shp-tag shp-far">${C.PRIZES[k][o.id].short || h}</span>`; const c = price(k, o.id); return `<span class="shp-tag ${c <= shop.shells ? 'shp-cost' : 'shp-far'}">${SHELL}${num(c)}</span>`; };

    // The shells he has, counted up or down to the new number
    let count = 0; function purse() {
      const b = $('.shp-purse b'), to = shop ? shop.shells : 0; $('.shp-purse').hidden = !shop; if (!shop) return; const g = shop.goal(); $('.shp-purse span').textContent = g ? `Saving for ${g.name}, ${num(g.have)} of ${num(g.price)}` : 'Earn more on waves, heats and trips';
      const from = shown === null ? to : shown, t0 = win.performance.now(), id = ++count; shown = to; const step = () => { if (id !== count) return; const u = Math.min(1, (win.performance.now() - t0) / 500); b.innerHTML = SHELL + num(Math.round(from + (to - from) * (1 - (1 - u) ** 3))); if (u < 1 && open) win.requestAnimationFrame(step); }; step();
    }
    const logo = (c, id) => { const w = c.width = 240, h = c.height = 120; F.brands.draw(c.getContext('2d'), id, 0, 0, w, h); };
    function render() {
      el.classList.toggle('shp-tall', mode !== 'items'); for (const b of $$('.shp-mode')) { const on = b.dataset.mode === mode; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; b.hidden = !shop && b.dataset.mode === 'trips'; }
      $('.shp-cats').hidden = mode !== 'items'; for (const b of $$('.shp-cat')) { const on = b.dataset.cat === cat; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
      const was = doc.activeElement && body.contains(doc.activeElement) ? doc.activeElement.dataset.id + (doc.activeElement.dataset.k || '') : null, now = mode + cat, top = drawn === now ? [body.scrollTop, body.scrollLeft] : [0, 0]; drawn = now;
      pin.hidden = true; purse(); (mode === 'items' ? items : mode === 'sponsors' ? sponsors : trips)(); [body.scrollTop, body.scrollLeft] = top;
      if (was) { const b = [...body.querySelectorAll('button')].find(b => b.dataset.id + (b.dataset.k || '') === was); if (b) b.focus({ preventScroll: true }); }
    }
    function items() {
      const ks = kinds(), goal = shop && shop.goal();
      body.innerHTML = ks.map(k => (ks.length > 1 ? `<h3>${HEAD[k]}</h3>` : '') + `<div class="shp-grid" role="radiogroup" aria-label="${HEAD[k] || CATS.find(c => c[0] === cat)[1]}">` + C.stock(k).map(o => { const on = at.k === k && at.id === o.id; return `<button type="button" class="shp-card" role="radio" data-k="${k}" data-id="${o.id}" aria-checked="${on}" tabindex="${on ? 0 : -1}"><span class="shp-pic${goal && goal.k === k && goal.id === o.id ? ' shp-pinned' : ''}">${look(k, o)}</span><b>${esc(o.name)}</b>${tag(k, o)}</button>`; }).join('') + '</div>').join('');
      for (const b of body.querySelectorAll('.shp-card')) { const c = shots.get(key(b.dataset.k, b.dataset.id)); if (c && pics(b.dataset.k)) b.firstChild.replaceChildren(c); }
      const { k, id } = at, o = C.item(k, id) || C.stock(k)[0]; if (!o) { what.innerHTML = '<b>Nothing here yet</b>'; buy.hidden = true; return; }
      const has = owns(k, id), h = how(k, id), c = price(k, id), can = shop && c <= shop.shells, G0 = goal && goal.k === k && goal.id === id;
      what.innerHTML = `<b>${esc(o.name)}</b>` + (o.good ? `<p class="shp-pro"><i>+</i>${esc(o.good)}</p><p class="shp-con"><i>\u2212</i>${esc(o.bad)}</p>` : `<p>${esc(o.note || (k === 'skin' ? 'Paint for the jet ski.' : 'Board color.'))}${(k === 'top' || k === 'shorts') && !has ? ' Goes with the rash guard outfit.' : ''}</p>`);
      buy.hidden = false; buy.setAttribute('aria-disabled', String(has ? k === 'boat' || wears(k, id) : !!h || !can)); buy.innerHTML = has && k !== 'boat' && !wears(k, id) ? 'Put it on' : has ? k === 'boat' ? 'On the boat' : ON[k] || 'Wearing' : h ? esc(h) : can ? `Buy for ${num(c)}` : `${num(c - (shop ? shop.shells : 0))} shells to go`;
      pin.hidden = has || !!h || can && !G0; pin.textContent = G0 ? 'Stop saving' : 'Save for this';
    }
    function sponsors() {
      const S = shop && shop.sponsors, L = S ? S.list() : F.brands.LIST.map(b => ({ ...b, open: true, on: worn.sponsor === b.id })); if (!L.some(b => b.id === who)) who = (L.find(b => b.on) || L.find(b => b.open && !b.done) || L[0]).id; const d = L.find(b => b.id === who);
      body.innerHTML = `<div class="shp-logos" role="radiogroup" aria-label="Sponsors">${L.map(b => `<button type="button" class="shp-logo${b.open ? '' : ' shp-shut'}" role="radio" data-id="${b.id}" aria-label="${b.name}" aria-checked="${b.id === who}" tabindex="${b.id === who ? 0 : -1}"><canvas></canvas><span class="${b.on ? 'shp-on' : b.done ? 'shp-own' : ''}">${b.on ? S ? 'Your sponsor' : 'Wearing' : b.done && b.open ? 'Finished' : !b.open ? b.need ? 'Locked' : 'No offer yet' : b.signed ? 'Signed before' : S ? 'Has an offer' : b.line}</span></button>`).join('')}</div>` + (!S ? '' :
        `<div class="shp-deal"><h3>${d.name}</h3><p>${d.line}. They pay extra for: ${d.likes[0].toLowerCase() + d.likes.slice(1)}.${d.sum ? ` ${num(d.sum)} shells so far.` : ''}</p><ul>${d.goals.map(g => `<li class="${g.done ? 'shp-ok' : ''}"><span>${g.text}</span><em>${g.done ? '' : g.now}</em><b>${g.done ? 'Paid' : SHELL + num(g.pay)}</b>${d.signed ? `<div class="shp-bar"><i style="width:${(100 * g.part).toFixed(0)}%"></i></div>` : ''}</li>`).join('')}</ul></div>`);
      body.querySelectorAll('.shp-logo').forEach((b, i) => logo(b.firstChild, L[i].id)); const p = S && C.item(...d.prize);
      what.innerHTML = !S ? `<b>${d.name}</b><p>${d.line}. Pick any logo to wear in Free Play.</p>` : !d.open ? `<b>${d.need ? 'Not yet' : 'They are watching'}</b><p>${d.need ? `Win the ${d.need} first. ${d.name} only looks at riders further up` : `${d.offer} and ${d.name} will make you an offer`}.${d.far && !d.need ? ` ${Math.floor(d.far[0])} of ${d.far[1]} so far.` : ''}</p>` : d.done ? `<b>Contract finished</b><p>${p ? p.name + ' is yours. ' : ''}They still pay extra while you ride for them.</p>` : `<b>${p ? 'Final prize: ' + p.name : 'Three goals'}</b><p>${p ? 'Finish all three goals and it is yours. Not in the shop. ' : ''}${d.on ? '' : `Signing ties you to them ${d.long ? 'until this tour season is over' : 'for 10 minutes on the water'}. `}How far you get is kept.</p>`;
      const tied = S && S.bound(), mins = tied && tied.left ? Math.ceil(tied.left / 60) : 0, until = tied ? tied.season ? 'until the season ends' : `for ${mins} more ${mins === 1 ? 'minute' : 'minutes'}` : '', mine = tied && L.find(b => b.on);
      buy.hidden = false; buy.setAttribute('aria-disabled', String(!d.open || !!tied)); buy.innerHTML = tied ? d.on ? `Signed ${until}` : d.open ? `With ${mine.name} ${until}` : d.need ? 'Locked' : 'No offer yet' : !S ? d.on ? 'Take the logo off' : 'Wear the logo' : !d.open ? d.need ? 'Locked' : 'No offer yet' : d.on ? 'Ride without a sponsor' : d.signed ? `Ride for ${d.name}` : `Sign, and get ${num(d.sign)}`;
    }
    function trips() {
      const L = shop.trips(), t = L.find(q => q.id === trip) || L[0], place = q => F.spots.LOOKS[q.spot].name.replace(/ \(.*/, '');
      body.innerHTML = `<div class="shp-trips" role="radiogroup" aria-label="Trips">${L.map(q => `<button type="button" class="shp-trip${q.open ? '' : ' shp-shut'}" role="radio" data-id="${q.id}" aria-checked="${q === t}" tabindex="${q === t ? 0 : -1}"><b>${q.name}</b><em class="${q.open ? q.cost <= shop.shells ? 'shp-cost' : 'shp-far' : 'shp-far'}">${q.open ? SHELL + num(q.cost) : 'Locked'}</em><span>${place(q)}, ${cb.size(q)}. ${q.open ? q.tell : `Finish the mission ${q.by} to open it.`}</span></button>`).join('')}</div>
<div class="shp-cols"><div><h3>What it pays</h3><dl>${T.PAYS.map(p => `<dt>${p[0]}.0 or better</dt><dd class="shp-cost">${SHELL}${num(T.pay(t, p[0]))}</dd>`).join('')}</dl></div><div><h3>Your best here</h3>${t.top.length ? `<dl>${t.top.map((v, i) => `<dt>${F.rivals.TH[i + 1]}</dt><dd>${v.toFixed(1)}</dd>`).join('')}</dl>` : '<p>Nobody has ridden it yet. Your totals go here.</p>'}</div></div>`;
      what.innerHTML = `<b>${t.name}</b><p>${T.WAVES} waves, and your best two add up out of 20. Waves pay their usual shells too, and beating your own best pays ${num(t.cost * T.BEST)} more.</p>`;
      const can = t.open && t.cost <= shop.shells; buy.hidden = false; buy.setAttribute('aria-disabled', String(!can)); buy.innerHTML = !t.open ? 'Locked' : can ? `Go for ${num(t.cost)}` : `${num(t.cost - shop.shells)} shells to go`;
    }
    const keep = (k, id) => { delete tries[k]; worn = { ...worn, [k]: id, fits: outfit(worn.fits, worn.rider, k) }; };
    function pick(k, id) { at = { k, id }; if (k !== 'boat') { if (owns(k, id)) keep(k, id); else tries[k] = id; tell(); } render(); }
    function goTo(c) { cat = c; const k = kinds()[0], g = shop && shop.goal(); at = g && catOf(g.k) === c ? { k: g.k, id: g.id } : { k, id: k === 'boat' ? (C.BOAT.find(o => !shop.has(o.id)) || C.BOAT[0]).id : (tries[k] || worn[k]) }; render(); }
    function act() {
      if (buy.getAttribute('aria-disabled') === 'true') return;
      if (mode === 'items') { const { k, id } = at; if (k !== 'boat' && owns(k, id)) return pick(k, id); if (!shop.buy(k, id)) return; if (k !== 'boat') keep(k, id); shop.wear(worn, cb.spot()); cb.bought(); tell(); render(); }
      else if (mode === 'sponsors') { if (!shop) worn = { ...worn, sponsor: worn.sponsor === who ? '' : who }; else { const S = shop.sponsors; if (S.on === who) S.drop(); else S.sign(who); shop.save(); worn = { ...worn, sponsor: S.on }; cb.bought(); } tell(); render(); }
      else { const id = trip; finish(); cb.fly(id); }
    }
    // what he only tried on goes back on the rack
    const finish = () => { if (!open) return; tries = {}; tell(); api.close(); cb.close(); };
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; if (b === done) return finish(); if (b === buy) return act(); if (b === pin) { shop.pin(at.k, at.id); return render(); }
      if (b.dataset.mode) { mode = b.dataset.mode; if (mode !== 'items') tries = {}; tell(); render(); } else if (b.dataset.cat) goTo(b.dataset.cat); else if (b.dataset.k) pick(b.dataset.k, b.dataset.id); else if (mode === 'sponsors') { who = b.dataset.id; cb.change({ ...worn, sponsor: who }); render(); } else if (mode === 'trips') { trip = b.dataset.id; render(); }
    });
    // While open this page owns the keyboard, like the locker
    win.addEventListener('keydown', e => {
      if (!open || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation(); const f = el.contains(doc.activeElement) ? doc.activeElement : null, k = e.key, step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[k];
      if (k === 'Escape') { e.preventDefault(); if (!e.repeat) finish(); }
      else if (step) {
        e.preventDefault(); const group = f && (f.dataset.mode ? $$('.shp-mode') : f.dataset.cat ? $$('.shp-cat') : body.contains(f) ? [...body.querySelectorAll('button')] : null), L = group && group.filter(b => !b.hidden); if (!L) { (body.querySelector('[tabindex="0"]') || done).focus(); return; }
        let n = L.indexOf(f) + step; if (/Up|Down/.test(k) && body.contains(f)) { const r = f.getBoundingClientRect(), o = L.filter(b => step * (b.getBoundingClientRect().top - r.top) > 4).sort((a, b) => { const d = q => { const p = q.getBoundingClientRect(); return Math.abs(p.top - r.top) * 4 + Math.abs(p.left - r.left); }; return d(a) - d(b); })[0]; n = o ? L.indexOf(o) : L.indexOf(f); }
        const to = L[(n + L.length) % L.length], q = [to.dataset.mode, to.dataset.cat, to.dataset.k, to.dataset.id]; to.click(); const now = $$('button').find(b => [b.dataset.mode, b.dataset.cat, b.dataset.k, b.dataset.id].every((v, i) => v === q[i])); if (now) { now.focus({ preventScroll: true }); now.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
      } else if (k === 'Tab') { const L = $$('button').filter(b => b.tabIndex === 0 && b.offsetParent), i = L.indexOf(f); if (i < 0 || (e.shiftKey ? i === 0 : i === L.length - 1)) { e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0].focus(); } }
      else if ((k === 'Enter' || k === ' ') && (!f || e.repeat)) e.preventDefault();
    }, true);
    const api = {
      get isOpen() { return open; }, get tab() { return mode === 'trips' ? 'boat' : mode === 'sponsors' ? 'logo' : cat; },
      // at: '' to carry on, a kind of thing, 'kind/id', 'sponsors' or 'trips'
      open(to) {
        if (open) return; shop = cb.shop(); worn = G.clean(cb.current()); tries = {}; open = true; shown = null; drawn = ''; const [k, id] = String(to || '').split('/');
        mode = k === 'sponsors' || k === 'trips' ? k : 'items'; el.hidden = false; if (!shop && mode === 'trips') mode = 'items'; if (mode === 'items') { goTo(k ? catOf(k) : cat); if (id) pick(k, id); } else render();
        $(mode === 'items' ? '.shp-cat[tabindex="0"]' : '.shp-mode[tabindex="0"]').focus({ preventScroll: true });
      },
      close() { open = false; el.hidden = true; },
      // the part of the screen the panel leaves free: [left, right, top, bottom], each 0 to 1
      room() { const r = el.getBoundingClientRect(), w = win.innerWidth, h = win.innerHeight; return r.left > 40 ? [0, (r.left + 40) / w, 0, 1] : [0, 1, 0, Math.max(0.15, (r.top + 16) / h)]; },
      // the next card that still needs a picture, or null; show() puts it there
      want() { if (mode !== 'items') return null; for (const k of kinds()) if (pics(k)) for (const o of C.stock(k)) if (!shots.has(key(k, o.id))) return { k, id: o.id, kit: dress2(k, o.id) }; return null; },
      show(k, id, canvas) { shots.set(key(k, id), canvas); const b = [...body.querySelectorAll('.shp-card')].find(b => b.dataset.k === k && b.dataset.id === id); if (b) b.firstChild.replaceChildren(canvas); },
    };
    return api;
  }

  // On the card after a ride: the shells it brought in, counting up, and how close he is to what he is saving for
  function tally(host) {
    const doc = host.ownerDocument, win = doc.defaultView, st = doc.createElement('style'), el = doc.createElement('div'), calm = win.matchMedia && win.matchMedia('(prefers-reduced-motion:reduce)').matches; let turn = 0;
    st.textContent = `.shp-sum{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 20px;margin-top:12px;font-size:16px;line-height:22px;font-weight:600}.shp-sum[hidden]{display:none}.shp-sum b{font-size:26px;line-height:30px;font-weight:700;font-stretch:110%;color:#ffd9a0;font-variant-numeric:tabular-nums}.shp-sum span{flex:0 1 auto}.shp-sum .shp-line{flex-basis:100%;max-width:330px;height:4px;background:rgba(255,255,255,.28)}.shp-sum .shp-line i{display:block;height:100%;background:#ffd9a0;transition:width .9s cubic-bezier(.2,.8,.3,1)}@media (max-height:560px){.shp-sum{margin-top:6px}.shp-sum b{font-size:20px;line-height:24px}}`;
    el.className = 'shp-sum'; el.hidden = true; host.appendChild(st); const list = doc.getElementById('down-got'); list.parentNode.insertBefore(el, list.nextSibling);
    return {
      hide() { el.hidden = true; },
      // gain: since the last card. now: what he has. goal: see campaign.goal()
      show(gain, now, goal) {
        const id = ++turn; el.hidden = !(gain > 0); if (el.hidden) return; const part = v => goal ? Math.max(0, Math.min(100, 100 * v / goal.price)) : 0;
        el.innerHTML = `<b>${SHELL}+0</b><span>${num(now)} shells in all</span>` + (goal ? `<span>${goal.ready ? `You can buy ${esc(goal.name)}` : `${esc(goal.name)}: ${num(goal.have)} of ${num(goal.price)}`}</span><div class="shp-line"><i style="width:${part(now - gain)}%"></i></div>` : ''); const b = el.firstChild, bar = el.querySelector('i'), t0 = win.performance.now(), step = () => { if (id !== turn) return; const u = calm ? 1 : Math.min(1, (win.performance.now() - t0) / 900); b.innerHTML = SHELL + '+' + num(Math.round(gain * (1 - (1 - u) ** 3))); if (u < 1) win.requestAnimationFrame(step); };
        step(); if (bar) win.requestAnimationFrame(() => { bar.style.width = part(now) + '%'; });
      },
    };
  }
  F.shop = { create, tally, CATS };
})(typeof window !== 'undefined' ? window : globalThis);
