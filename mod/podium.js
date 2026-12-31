// The short look at a rival's first wave that opens a heat, with words over the picture. No drawing.
(function (root) {
  const CSS = `
.tv{position:fixed;inset:0;z-index:20;pointer-events:none;color:#fff;font:500 17px/1.35 Archivo,'Helvetica Neue',Arial,sans-serif;font-stretch:88%;font-variant-numeric:tabular-nums;text-shadow:0 1px 14px rgba(4,20,30,.65)}
.tv[hidden]{display:none}.tv *{box-sizing:border-box;margin:0}.tv::before{content:"";position:absolute;left:0;right:0;bottom:0;height:52%;background:linear-gradient(transparent,rgba(4,20,30,.62))}
.tv-in{position:absolute;left:clamp(18px,4vw,60px);right:18px;bottom:clamp(20px,5.5vh,52px);display:flex;align-items:flex-end;justify-content:space-between;gap:24px;animation:tv-in .5s cubic-bezier(.2,.8,.3,1)}
.tv h2{font-size:clamp(30px,5vw,60px);line-height:1;font-weight:700;font-stretch:120%;letter-spacing:-.02em}.tv p{margin-top:7px;font-size:clamp(16px,1.6vw,19px);max-width:32em;text-wrap:pretty}.tv small{display:block;margin-bottom:8px;font-size:clamp(16px,1.6vw,19px);font-weight:600}
.tv b{font-size:clamp(46px,8vw,96px);line-height:.95;font-weight:700;font-stretch:115%;letter-spacing:-.03em}.tv kbd{font:inherit;font-size:15px;font-weight:600;white-space:nowrap}.tv-r{text-align:right}
@keyframes tv-in{from{transform:translateY(16px);opacity:0}}
@media (prefers-reduced-motion:reduce){.tv *{animation:none!important}}`;
  const styled = new WeakSet(), style = host => { if (styled.has(host)) return; styled.add(host); const s = host.ownerDocument.createElement('style'); s.textContent = CSS; host.appendChild(s); };

  // The caption. Any key, click or tap ends it
  function caption(host, skip) {
    style(host); const doc = host.ownerDocument, win = doc.defaultView, el = doc.createElement('div'); el.className = 'tv'; el.hidden = true; host.appendChild(el); let score = null;
    const stop = e => { if (el.hidden || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation(); if (e.type === 'keydown') { e.preventDefault(); if (e.repeat) return; } skip(); };
    win.addEventListener('keydown', stop, true); win.addEventListener('pointerdown', stop, true);
    return {
      open(o) { el.innerHTML = `<div class="tv-in"><div><small>${o.over}</small><h2>${o.name}</h2><p>${o.line}</p></div><div class="tv-r"><b>0.0</b><br><kbd>${host.classList.contains('touch') ? 'Tap' : 'Space'} to skip</kbd></div></div>`; score = el.querySelector('b'); el.hidden = false; },
      score(v) { if (score) { const t = v.toFixed(1); if (score.textContent !== t) score.textContent = t; } }, close() { el.hidden = true; }, get isOpen() { return !el.hidden; },
    };
  }

  (root.Foil = root.Foil || {}).podium = { caption };
})(typeof window !== 'undefined' ? window : globalThis);
