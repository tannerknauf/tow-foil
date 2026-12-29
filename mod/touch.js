// On-screen touch controls: steer pads (bottom left), gas pads and "Let go" (bottom right) on the tow; "Recentre" on the ride.
(function (root) {
  const CSS = `
.tch-root{position:absolute;inset:0;z-index:30;pointer-events:none;display:none;font:600 15px/1.15 Archivo,'Helvetica Neue',Arial,sans-serif;color:#fff}
.tch-root.tch-on{display:block}
.tch-root,.tch-root *{box-sizing:border-box;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.tch-left,.tch-right{position:absolute;bottom:calc(12px + env(safe-area-inset-bottom,0px));display:none}
.tch-left{left:calc(12px + env(safe-area-inset-left,0px))}
.tch-right{right:calc(12px + env(safe-area-inset-right,0px))}
.tch-root[data-mode=tow] .tch-tow,.tch-root[data-mode=ride] .tch-ride{display:block}
.tch-pads{display:flex;gap:8px;pointer-events:auto;cursor:pointer}
.tch-pad,.tch-btn{display:flex;align-items:center;justify-content:center;text-align:center;min-width:56px;min-height:56px;border:1.5px solid rgba(255,255,255,.55);border-radius:30px;background:rgba(4,16,24,.34);color:#fff;font-weight:600}
.tch-pad{width:76px;height:76px;padding:4px}
.tch-pad svg{width:30px;height:30px;pointer-events:none}
.tch-pad.tch-down{background:#fff;border-color:#fff;color:#0d2b36}
.tch-btn{font:inherit;margin:0;pointer-events:auto;cursor:pointer;-webkit-appearance:none;appearance:none}
.tch-go[hidden]{display:none}
.is-down .tch-root,.is-tv .tch-root{display:none}
.tch-go{width:100%;margin-bottom:8px;font-size:18px;color:rgba(255,255,255,.62)}
.tch-go.tch-lit{background:#ff5c2b;border-color:#fff;color:#0d2b36}
.tch-rec{min-width:88px;padding:0 14px;font-size:14px}
.tch-pump{width:100%;min-height:72px;margin-bottom:8px;font-size:18px}
@media (max-width:359px){.tch-pad{width:64px;height:68px}}
`;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  // thumb position across a pair of pads -> -1..1: gentle near the middle, full at the outer edge
  function steerAt(x, left, width) {
    const u = (x - left - width / 2) / (width / 2);
    if (!(width > 0) || u !== u) return 0;
    return (u < 0 ? -1 : 1) * (0.25 + 0.75 * Math.pow(clamp(Math.abs(u) / 0.9, 0, 1), 1.5));
  }
  const gasAt = (x, left, width) => !(width > 0) || x !== x ? 0 : x < left + width / 2 ? -1 : 1;

  function create(rootEl, input, cb) {
    cb = cb || {};
    const doc = rootEl.ownerDocument || document, win = doc.defaultView || root;
    const el = (tag, cls, parent, text) => {
      const e = doc.createElement(tag); e.className = cls;
      if (text) e.textContent = text;
      if (parent) parent.appendChild(e);
      return e;
    };
    el('style', 'tch-style', doc.head || rootEl).textContent = CSS;
    const box = el('div', 'tch-root', rootEl);
    let shown = false, mode = '', lit = false;
    input.touchGas = 0; input.touchSteer = 0;

    const eat = e => { if (e.cancelable !== false) e.preventDefault(); e.stopPropagation(); };
    // keep every gesture that starts on a control away from the drag surface, selection and long-press menus
    function guard(e) {
      for (const n of ['touchstart', 'touchmove', 'touchend']) e.addEventListener(n, eat, { passive: false });
      for (const n of ['contextmenu', 'selectstart', 'dragstart']) e.addEventListener(n, eat);
    }
    const capture = (e, id) => { try { e.setPointerCapture(id); } catch (_) { /* pointer already gone */ } };

    // two pads that act as one slider; the newest finger wins, and an older one takes over again when it lifts
    function pads(parent, key, valueAt, labels) {
      const wrap = el('div', 'tch-pads', parent), fingers = new Map();
      const pad = labels.map(l => {
        const p = el('div', 'tch-pad', wrap, l.text);
        p.setAttribute('role', 'button'); p.setAttribute('aria-label', l.name);
        if (l.svg) p.innerHTML = l.svg;
        return p;
      });
      let side = 0;
      function apply() {
        let v = 0; for (const f of fingers.values()) v = f;
        input[key] = v;
        const s = Math.sign(v);
        if (s !== side) { side = s; pad[0].classList.toggle('tch-down', s < 0); pad[1].classList.toggle('tch-down', s > 0); }
      }
      function read(e) { const b = wrap.getBoundingClientRect(); fingers.set(e.pointerId, valueAt(e.clientX, b.left, b.width)); apply(); }
      const lift = e => { e.stopPropagation(); if (fingers.delete(e.pointerId)) apply(); };
      guard(wrap);
      wrap.addEventListener('pointerdown', e => { eat(e); if (e.button > 0) return; capture(wrap, e.pointerId); read(e); });
      wrap.addEventListener('pointermove', e => { if (fingers.has(e.pointerId)) { eat(e); read(e); } });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) wrap.addEventListener(n, lift);
      return () => { fingers.clear(); apply(); };
    }

    function button(parent, cls, text, act) {
      const b = el('button', 'tch-btn ' + cls, parent, text);
      b.type = 'button'; b.tabIndex = -1;                 // never takes focus, so Space stays with the game
      guard(b);
      b.addEventListener('pointerdown', e => { eat(e); if (e.button > 0) return; capture(b, e.pointerId); act(); });
      b.addEventListener('click', e => { eat(e); if (e.detail === 0) act(); });   // assistive tech clicks have no pointer
      return b;
    }

    const arrow = d => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
    const left = el('div', 'tch-left tch-tow', box), right = el('div', 'tch-right tch-tow', box), ride = el('div', 'tch-right tch-ride', box);
    const go = button(right, 'tch-go', 'Let go', () => { if (mode === 'tow' && lit && cb.release) cb.release(); });
    go.setAttribute('aria-disabled', 'true');
    const dropSteer = pads(left, 'touchSteer', steerAt, [{ name: 'Steer left', svg: arrow('M15 5l-7 7 7 7') }, { name: 'Steer right', svg: arrow('M9 5l7 7-7 7') }]);
    const dropGas = pads(right, 'touchGas', gasAt, [{ name: 'Less gas', text: 'Less gas' }, { name: 'More gas', text: 'More gas' }]);
    button(ride, 'tch-pump', 'Pump', () => { if (mode === 'ride' && cb.pump) cb.pump(); });
    button(ride, 'tch-rec', 'Recentre', () => { if (mode === 'ride' && cb.recentre) cb.recentre(); });

    const drop = () => { dropSteer(); dropGas(); };
    function show() {
      if (shown) return;
      shown = true; box.classList.add('tch-on'); rootEl.classList.add('touch');   // .touch rearranges the bars, map and hints
      win.removeEventListener('pointerdown', first, true);
    }
    function first(e) { if (e.pointerType === 'touch') show(); }
    win.addEventListener('pointerdown', first, true);
    win.addEventListener('blur', drop);
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) drop(); });
    const mq = q => !!(win.matchMedia && win.matchMedia(q).matches);
    if (mq('(pointer: coarse)') && !mq('(any-pointer: fine)')) show();

    return {
      get shown() { return shown; },
      update(m, canRelease, word) {
        go.hidden = word === '-'; word = word || 'Let go'; if (go.textContent !== word) go.textContent = word;                             // cheap every frame: touches the page only on a change
        if (m !== mode) { mode = m; box.setAttribute('data-mode', m); drop(); }
        const l = m === 'tow' && !!canRelease;
        if (l !== lit) { lit = l; go.classList.toggle('tch-lit', l); go.setAttribute('aria-disabled', String(!l)); }
      }
    };
  }

  const API = { create, steerAt, gasAt };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).touch = API;
})(typeof window !== 'undefined' ? window : globalThis);
