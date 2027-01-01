// Settings: a small panel opened from the gear. create(host, {get(), set(key, value), open(), close()}) -> {open(), close(), isOpen, sync()}
(function (root) {
  const ROWS = [
    ['mode', 'Difficulty', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']]],
    ['camera', 'Camera', [['first', 'First person'], ['third', 'Third person'], ['drone', 'Drone']]],
    ['stance', 'Stance', [['regular', 'Regular'], ['goofy', 'Goofy']]],
    ['light', 'Light', [['day', 'Midday'], ['gold', 'Golden hour']]],
    ['sound', 'Sound', null],
    ['music', 'Lobby music', null],
    ['feel', 'Trackpad speed', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']]],
    ['graphics', 'Graphics', [['fast', 'Fast'], ['auto', 'Auto'], ['high', 'High']]],
    ['bars', 'Bars and map', null],
    ['shake', 'Camera shake', null],
  ];
  const KEYS = [['Arrows', 'Drive the jet ski'], ['Up a wave', 'Hold Down or carve to flip or spin'], ['Space', 'Let go, then pump'], ['N', 'Skip to the next wave (Free Play)'], ['Trackpad', 'Lean the foiler'], ['V', 'Change camera'], ['C', 'Centre the finger'], ['P', 'Pause'], ['H', 'Home']];
  const DEFAULTS = { mode: 'medium', camera: 'third', stance: 'regular', sound: true, music: false, feel: 'normal', graphics: 'auto', light: 'day', bars: true, shake: true };

  const CSS = `
.set-wrap{position:fixed;inset:0;z-index:40;overflow:auto;padding:clamp(18px,5vh,56px) clamp(18px,5vw,76px);background:rgba(5,22,31,.80);-webkit-backdrop-filter:blur(14px) saturate(1.15);backdrop-filter:blur(14px) saturate(1.15);pointer-events:auto;font:500 17px/1.3 Archivo,'Helvetica Neue',Arial,sans-serif;font-stretch:88%;color:#fff;text-shadow:none;-webkit-user-select:none;user-select:none;animation:set-fade .18s ease-out}
.set-wrap[hidden]{display:none}
.set-wrap *{box-sizing:border-box;margin:0}
.set-panel{width:min(860px,100%);margin:0 auto}
.set-panel button{font:inherit;font-stretch:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer;min-height:44px;touch-action:manipulation}
.set-panel button:focus-visible{outline:2px solid #fff;outline-offset:4px}
.set-head{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:clamp(8px,2.4vh,26px)}
.set-head h2{font-size:clamp(34px,5vw,62px);line-height:1;font-weight:700;font-stretch:122%;letter-spacing:-.02em}
.set-panel .set-done{padding:0 26px;height:50px;border-radius:3px;background:var(--hot,#ff5c2b);font-weight:700;font-stretch:112%;font-size:18px}
.set-panel .set-done:hover{background:#ff7548}
.set-row{display:grid;grid-template-columns:minmax(130px,1fr) 2.1fr;align-items:center;min-height:clamp(46px,7.2vh,60px);border-top:1px solid rgba(255,255,255,.17)}
.set-row>span{font-weight:600}
.set-seg{display:flex;flex-wrap:wrap;gap:0 clamp(18px,3vw,38px)}
.set-panel .set-seg button{position:relative;opacity:.72;font-weight:500;font-size:18px;white-space:nowrap}
.set-panel .set-seg button:hover{opacity:1}
.set-panel .set-seg [aria-checked=true]{opacity:1;font-weight:700}
.set-seg [aria-checked=true]::after{content:"";position:absolute;left:0;right:0;bottom:6px;height:2.5px;background:var(--hot,#ff5c2b)}
.set-panel .set-sw{display:flex;align-items:center;justify-self:start;min-width:64px}
.set-sw i{width:46px;height:24px;border-radius:12px;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.75);position:relative;transition:background .15s,box-shadow .15s}
.set-sw i::after{content:"";position:absolute;left:5px;top:5px;width:14px;height:14px;border-radius:50%;background:#fff;transition:transform .16s cubic-bezier(.2,.8,.3,1)}
.set-sw[aria-checked=true] i{background:var(--hot,#ff5c2b);box-shadow:none}.set-sw[aria-checked=true] i::after{transform:translateX(22px)}
.set-keys{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:9px 26px;padding:20px 0 8px;border-top:1px solid rgba(255,255,255,.17);font-size:16px}
.set-keys div{display:flex;gap:12px;align-items:baseline}.set-keys b{min-width:74px;font-weight:700}
.set-panel .set-reset{margin-top:8px;font-weight:600;font-size:16px;text-decoration:underline;text-underline-offset:5px;text-decoration-color:rgba(255,255,255,.5)}
@media (max-width:620px){.set-row{grid-template-columns:1fr;padding:7px 0 3px;min-height:0}.set-row:has(.set-sw){grid-template-columns:1fr auto}.set-panel .set-sw{min-width:0}.touch .set-keys{display:none}}
@keyframes set-fade{from{opacity:0}}
@media (prefers-reduced-motion:reduce){.set-wrap,.set-wrap *{animation:none!important;transition:none!important}}`;

  function create(host, cb) {
    const doc = host.ownerDocument || document, win = doc.defaultView || window;
    const st = doc.createElement('style'); st.textContent = CSS; host.appendChild(st);
    const el = doc.createElement('div'); el.className = 'set-wrap'; el.hidden = true;
    el.innerHTML = `<section class="set-panel" role="dialog" aria-modal="true" aria-label="Settings"><div class="set-head"><h2>Settings</h2><button type="button" class="set-done">Done</button></div>` +
      ROWS.map(([k, name, opts]) => `<div class="set-row"><span id="set-l-${k}">${name}</span>` + (opts
        ? `<div class="set-seg" role="radiogroup" aria-labelledby="set-l-${k}" data-key="${k}">${opts.map(o => `<button type="button" role="radio" id="${k}-${o[0]}" data-v="${o[0]}">${o[1]}</button>`).join('')}</div>`
        : `<button type="button" class="set-sw" role="switch" id="set-${k}" data-key="${k}" aria-labelledby="set-l-${k}"><i></i></button>`) + '</div>').join('') +
      `<div class="set-keys">${KEYS.map(k => `<div><b>${k[0]}</b><span>${k[1]}</span></div>`).join('')}</div><button type="button" class="set-reset">Back to defaults</button></section>`;
    host.appendChild(el);
    const $$ = s => [...el.querySelectorAll(s)], done = el.querySelector('.set-done');
    let from = null;
    function sync() {
      const v = cb.get();
      for (const g of $$('.set-seg')) for (const b of g.children) { const on = v[g.dataset.key] === b.dataset.v; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }
      for (const b of $$('.set-sw')) b.setAttribute('aria-checked', String(!!v[b.dataset.key]));
    }
    const set = (k, v) => { cb.set(k, v); sync(); };
    el.addEventListener('click', e => {
      if (e.target === el) return api.close();
      const b = e.target.closest('button'); if (!b) return;
      if (b === done) api.close();
      else if (b.classList.contains('set-reset')) { for (const k in DEFAULTS) cb.set(k, DEFAULTS[k]); sync(); }
      else if (b.classList.contains('set-sw')) set(b.dataset.key, b.getAttribute('aria-checked') !== 'true');
      else set(b.parentNode.dataset.key, b.dataset.v);
    });
    // while it is open the panel owns the keyboard
    win.addEventListener('keydown', e => {
      if (el.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
      e.stopImmediatePropagation(); const f = doc.activeElement, step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (e.key === 'Escape') { e.preventDefault(); api.close(); }
      else if (step && f && f.dataset.v) { e.preventDefault(); const row = [...f.parentNode.children], n = row[(row.indexOf(f) + step + row.length) % row.length]; set(f.parentNode.dataset.key, n.dataset.v); n.focus(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Tab') {
        const list = $$('button').filter(b => b.tabIndex === 0), d = e.key === 'ArrowUp' || e.shiftKey ? -1 : 1; e.preventDefault(); list[(list.indexOf(f) + d + list.length) % list.length].focus();
      }
    }, true);
    win.addEventListener('keyup', e => { if (!el.hidden) e.stopImmediatePropagation(); }, true);
    const api = {
      get isOpen() { return !el.hidden; }, sync,
      open() { if (!el.hidden) return; from = doc.activeElement; sync(); el.hidden = false; done.focus({ preventScroll: true }); if (cb.open) cb.open(); },
      close() { if (el.hidden) return; el.hidden = true; if (from && from.focus) from.focus({ preventScroll: true }); if (cb.close) cb.close(); },
    };
    return api;
  }
  const API = { create, DEFAULTS };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).settings = API;
})(typeof window !== 'undefined' ? window : globalThis);
