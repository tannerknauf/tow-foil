// The riders page: everyone stands on a dock, full length. Click one to ride as them, drag to turn them round, dress them, make them do an emote. The engine draws the people behind this page.
// create(root, {current, pick, role, fit, wear, hue, paint, close}) -> {open(), close(), isOpen, id, turn(id), move(id), since(id), place(xs)}. deck() -> the dock's mesh.
(function (root) {
  const CSS = `
.rid{position:fixed;inset:0;z-index:40;pointer-events:auto;color:#fff;font:500 16px/1.3 Archivo,'Helvetica Neue',Arial,sans-serif;font-stretch:88%;text-shadow:0 1px 10px rgba(4,20,30,.6),0 0 3px rgba(4,20,30,.5);touch-action:none;cursor:grab;-webkit-user-select:none;user-select:none;background:linear-gradient(to top,rgba(4,18,26,.72),transparent 34%)}
.rid[hidden]{display:none}.rid:active{cursor:grabbing}
.rid *{box-sizing:border-box;margin:0}
.rid button{font:inherit;font-stretch:inherit;color:inherit;text-shadow:inherit;background:none;border:0;padding:0;cursor:pointer}
.rid .rid-done:focus-visible,.rid-one:focus-visible .rid-tag{outline:2px solid #fff;outline-offset:3px}.rid .rid-one:focus{outline:0}
.rid h2{position:absolute;top:16px;left:clamp(18px,4vw,60px);font-size:clamp(30px,4vw,54px);line-height:1;font-weight:700;font-stretch:120%;letter-spacing:-.02em}
.rid .rid-done{position:absolute;top:16px;right:22px;height:48px;padding:0 30px;border-radius:3px;background:var(--hot,#ff5c2b);text-shadow:none;font-weight:700;font-stretch:112%;font-size:18px}
.rid .rid-done:hover{background:#ff7548}
.rid .rid-one{position:absolute;top:84px;bottom:clamp(12px,3vh,30px);width:var(--w,33%);transform:translateX(-50%);display:flex;align-items:flex-end;justify-content:center;cursor:inherit}
.rid-tag{display:flex;white-space:nowrap;align-items:center;gap:12px;padding:8px 16px 8px 8px;border-radius:3px;text-align:left;opacity:.8;transition:opacity .15s}
.rid-tag img{width:52px;height:52px;border-radius:3px;object-fit:cover}
.rid-tag b{display:block;font-size:24px;line-height:1.1;font-weight:700;font-stretch:112%}
.rid-one:hover .rid-tag{opacity:1}
.rid-one[aria-checked=true] .rid-tag{opacity:1;background:var(--hot,#ff5c2b);text-shadow:none}
/* outfits down the left, emotes down the right */
.rid-set{position:absolute;top:50%;transform:translateY(-54%);display:flex;flex-direction:column;gap:2px;cursor:default}
.rid-set p{font-size:15px;opacity:.85;margin-bottom:4px}.rid-fits{left:clamp(18px,4vw,60px)}.rid-moves{right:22px;text-align:right}
.rid .rid-chip{display:block;min-height:42px;padding:0 12px;margin:0 -12px;border-radius:3px;font-weight:600;font-stretch:108%;font-size:19px;text-align:inherit;opacity:.82}
.rid .rid-chip:hover{opacity:1;background:rgba(4,18,26,.34)}.rid .rid-chip[aria-checked=true]{opacity:1;background:#fff;color:#07141b;text-shadow:none}.rid .rid-chip.on{opacity:1;background:var(--hot,#ff5c2b);text-shadow:none}
.rid-chip:focus-visible{outline:2px solid #fff;outline-offset:2px}
.rid-set .rid-hue{margin-top:14px}.rid-hues{display:grid;grid-template-columns:repeat(3,44px);gap:2px}.rid .rid-dot{width:44px;min-width:44px;height:44px;margin:0;padding:0;display:flex;align-items:center;justify-content:center;background:none!important}.rid-dot i{width:28px;height:28px;border-radius:50%;box-shadow:0 0 0 1.5px rgba(255,255,255,.75)}.rid-dot:hover i{box-shadow:0 0 0 2.5px #fff}.rid .rid-dot[aria-checked=true] i{box-shadow:0 0 0 3px rgba(4,18,26,.8),0 0 0 6px #fff}
@media (max-width:700px){.rid .rid-set{top:auto;transform:none;left:0;right:0;flex-direction:row;align-items:center;gap:2px;padding:0 12px;overflow-x:auto;scrollbar-width:none;text-align:left}.rid-set p{display:none}.rid .rid-chip{flex:none;margin:0;font-size:15px;min-height:40px;padding:0 10px}.rid-moves{bottom:138px}.rid-fits{bottom:180px}.rid-fits .rid-hues{position:fixed;left:0;right:0;bottom:224px;display:flex;justify-content:center;gap:6px}}
@media (max-width:700px){.rid .rid-one{top:auto}.rid-tag{flex-direction:column;gap:5px;padding:7px 8px;text-align:center}.rid-tag b{font-size:17px}.rid-tag span{font-size:13px}}
@media (max-height:480px){.rid h2{font-size:26px}.rid .rid-done{height:44px}.rid .rid-one{top:64px}.rid-tag img{width:36px;height:36px}.rid-tag b{font-size:17px}.rid-tag span{font-size:13px}.rid-tag{gap:8px;padding:5px 10px 5px 5px}.rid-set p{display:none}.rid .rid-chip{min-height:38px}.rid-set .rid-hues{margin-top:6px}.rid .rid-dot{height:40px}}`;

  function create(host, cb) {
    const fits = root.Foil.gear.FITS, hues = root.Foil.gear.COLOURS, moves = root.Foil.emotes.LIST, list = root.Foil.gear.RIDERS, doc = host.ownerDocument || document, win = doc.defaultView || window;
    const style = doc.createElement('style'), el = doc.createElement('section'); style.textContent = CSS; el.className = 'rid'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Riders');
    el.innerHTML = `<h2>Riders</h2><div role="radiogroup" aria-label="Who rides">${list.map(o => `<button type="button" class="rid-one" role="radio" data-id="${o.id}"><span class="rid-tag"><img src="mod/rider-${o.id}.jpg" alt="" draggable="false"><span><b>${o.name}</b><span class="rid-job"></span></span></span></button>`).join('')}</div>
<div class="rid-set rid-fits" role="radiogroup" aria-label="Outfit"><p>Outfit</p>${fits.map(f => `<button type="button" class="rid-chip" role="radio" data-fit="${f.id}">${f.name}</button>`).join('')}<p class="rid-hue">Color</p><div class="rid-hues" role="radiogroup" aria-label="Color">${hues.map(c => `<button type="button" class="rid-chip rid-dot" role="radio" data-hue="${c.id}" aria-label="${c.name}" title="${c.name}"><i style="background:rgb(${c.a.map(v => Math.round(v * 255)).join()})"></i></button>`).join('')}</div></div>
<div class="rid-set rid-moves" role="group" aria-label="Emotes"><p>Emotes</p>${moves.map(m => `<button type="button" class="rid-chip" data-move="${m.id}">${m.name}</button>`).join('')}</div><button type="button" class="rid-done">Done</button>`;
    host.appendChild(style); host.appendChild(el);
    const ones = [...el.querySelectorAll('.rid-one')], done = el.querySelector('.rid-done'), turns = {}, chips = [...el.querySelectorAll('.rid-chip')], doing = {}, now = () => win.performance.now() / 1000; let open = false, drag = null, slid = false;
    const render = () => { for (const b of ones) { const on = b.dataset.id === cb.current(); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; b.querySelector('.rid-job').textContent = cb.role(b.dataset.id); } for (const b of chips) if (b.dataset.fit) b.setAttribute('aria-checked', String(b.dataset.fit === cb.fit(cb.current()))); else if (b.dataset.hue) b.setAttribute('aria-checked', String(b.dataset.hue === cb.hue(cb.current()))); };
    const act = m => { const id = cb.current(); doing[id] = { m, at: now() }; turns[id] = 0; for (const b of chips) if (b.dataset.move) { b.classList.toggle('on', b.dataset.move === m); } clearTimeout(act.t); act.t = setTimeout(() => { for (const b of chips) b.classList.remove('on'); }, moves.find(q => q.id === m).len * 1000); };
    const pick = b => { if (b.dataset.id !== cb.current()) { cb.pick(b.dataset.id); render(); act('wave'); } b.focus({ preventScroll: true }); };
    const finish = () => { if (open) cb.close(); };
    // Dragging turns whoever is under the finger, or the picked one
    el.addEventListener('pointerdown', e => { if (e.target === done || e.target.closest('.rid-set')) return; const b = e.target.closest('.rid-one'), id = b ? b.dataset.id : cb.current(); slid = false; drag = { id, x: e.clientX, at: turns[id] || 0 }; });
    win.addEventListener('pointermove', e => { if (!drag) return; const d = e.clientX - drag.x; if (Math.abs(d) > 6) slid = true; if (slid) turns[drag.id] = drag.at + d * 0.011; });
    for (const n of ['pointerup', 'pointercancel', 'blur']) win.addEventListener(n, () => { drag = null; });
    el.addEventListener('click', e => { if (e.target === done) return finish(); const q = e.target.closest('.rid-chip'); if (q) { if (q.dataset.fit) { cb.wear(cb.current(), q.dataset.fit); render(); } else if (q.dataset.hue) { cb.paint(cb.current(), q.dataset.hue); render(); } else act(q.dataset.move); return; } const b = e.target.closest('.rid-one'); if (b && !(slid && e.detail)) pick(b); });
    // While open this page owns the keyboard, like the locker
    win.addEventListener('keydown', e => {
      if (!open || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation();
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], at = ones.findIndex(b => b.dataset.id === cb.current());
      const f = doc.activeElement, all = [ones[at], ...chips, done];
      if ((e.key === 'Enter' || e.key === ' ') && chips.includes(f)) { if (e.repeat) e.preventDefault(); return; }      // the button does its thing
      if (moves[+e.key - 1]) { act(moves[+e.key - 1].id); return; }
      if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) finish(); }
      else if (step) { e.preventDefault(); pick(ones[(at + step + ones.length) % ones.length]); }
      else if (e.key === 'Tab') { e.preventDefault(); all[(all.indexOf(f) + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus(); }
    }, true);
    return {
      get isOpen() { return open; }, get id() { return cb.current(); }, turn: id => turns[id] || 0, move: id => doing[id] ? doing[id].m : '', since: id => doing[id] ? now() - doing[id].at : 99,
      // xs: where each one stands across the screen, in pixels. The names sit under their feet
      place(xs, w) { ones.forEach((b, i) => { b.style.left = xs[i].toFixed(1) + 'px'; }); el.style.setProperty('--w', w.toFixed(0) + 'px'); },
      open() { open = true; for (const k in turns) delete turns[k]; render(); el.hidden = false; ones.find(b => b.dataset.id === cb.current()).focus({ preventScroll: true }); },
      close() { open = false; el.hidden = true; },
    };
  }

  // A small wooden dock, its top at y = 0
  function deck() {
    const m = { p: [], c: [] }, FACES = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
    const box = (x0, x1, y0, y1, z0, z1, c) => { const v = i => [i & 4 ? x1 : x0, i & 2 ? y1 : y0, i & 1 ? z1 : z0]; for (const f of FACES) for (const i of [0, 1, 2, 0, 2, 3]) { m.p.push(...v(f[i])); m.c.push(...c); } };
    const wood = k => [0.50 * k, 0.37 * k, 0.25 * k];
    for (let i = 0; i < 17; i++) box(-2.3, 2.3, -0.045, 0, -1.25 + i * 0.15, -1.25 + i * 0.15 + 0.138, wood(0.86 + 0.24 * Math.abs(Math.sin(i * 12.9))));
    for (const x of [-1.9, 0, 1.9]) box(x - 0.06, x + 0.06, -0.2, -0.045, -1.2, 1.25, wood(0.6));
    for (const x of [-2.05, 2.05]) for (const z of [-1.05, 1.1]) box(x - 0.09, x + 0.09, -9, -0.045, z - 0.09, z + 0.09, wood(0.52));
    return m;
  }

  const API = { create, deck };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).riders = API;
})(typeof window !== 'undefined' ? window : globalThis);
