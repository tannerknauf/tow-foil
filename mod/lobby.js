// The lobby's game modes: the Campaign and Free Play boxes, the list of missions, the shells he has, and the trick book.
(function (root) {
  const F = root.Foil, C = F.campaign, T = F.tricks, { SHELL, num } = F.scoreboard;
  const CSS = `
.lob-modes{display:grid;grid-template-columns:1fr 1fr;gap:10px;max-width:430px;margin-bottom:clamp(8px,2cqh,20px)}
.scr .lob-modes button{padding:9px 15px 10px;border-radius:3px;text-align:left;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.6);background:rgba(4,18,26,.28);line-height:1.2}
.scr .lob-modes button:hover{box-shadow:inset 0 0 0 2px #fff}
.scr .lob-modes [aria-checked=true]{background:#fff;color:#07141b;text-shadow:none;box-shadow:none}
.lob-modes b{display:block;font-size:19px;font-weight:700;font-stretch:112%}.lob-modes span{font-size:14px}
.scr .lob-m{display:block;width:100%;text-align:left;min-height:36px;line-height:1.1;opacity:.8;transition:opacity .15s}
.scr .lob-m:hover{opacity:1}.scr .lob-m[aria-disabled=true]{opacity:.5;cursor:default}
.lob-m b{font-size:clamp(18px,2cqw,23px);font-weight:700;font-stretch:115%;letter-spacing:-.01em}
.lob-m small{margin-left:10px;font-size:14px;font-weight:600}
.scr .lob-m[aria-checked=true]{opacity:1}.scr .lob-m[aria-checked=true] b{font-size:clamp(34px,4.6cqw,56px)}
.lob-m>span{display:none}.lob-m[aria-checked=true]>span{display:block;margin:6px 0 8px;font-size:16px;line-height:22px}.lob-m[aria-checked=true] small{display:none}
.lob-m>span i{display:block;font-style:normal}.lob-m>span i::before{content:"";display:inline-block;width:12px;height:12px;margin-right:9px;border-radius:50%;box-shadow:inset 0 0 0 1.5px #fff;vertical-align:-1px}
.lob-m>span i.lob-ok{color:#c4f7d0}.lob-m>span i.lob-ok::before{background:#7fe39a;box-shadow:none}
.lob-m>span u{text-decoration:none;margin-left:10px;font-weight:700;white-space:nowrap}
.scr .lob-shells{display:flex;align-items:center;font-weight:700;font-size:17px;min-height:44px}
.lob-book{position:fixed;inset:0;z-index:40;overflow:auto;padding:clamp(14px,3.4vh,56px) clamp(18px,5vw,76px);background:rgba(5,22,31,.86);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);pointer-events:auto;color:#fff;text-shadow:none;font:500 16px/1.3 Archivo,'Helvetica Neue',Arial,sans-serif;font-stretch:88%}
.lob-book[hidden]{display:none}.lob-book *{box-sizing:border-box;margin:0}
.lob-book section{width:min(1040px,100%);margin:0 auto}
.lob-head{display:flex;align-items:baseline;justify-content:space-between}
.lob-head h2{font-size:clamp(34px,5vw,62px);line-height:1;font-weight:700;font-stretch:122%;letter-spacing:-.02em}
.lob-book button{font:inherit;border:0;cursor:pointer;color:#fff;padding:0 26px;height:50px;border-radius:3px;background:var(--hot,#ff5c2b);font-weight:700;font-stretch:112%;font-size:18px}
.lob-book button:focus-visible{outline:2px solid #fff;outline-offset:4px}
.lob-book>section>p{max-width:56em;margin:10px 0 12px;font-size:16px;line-height:21px;text-wrap:pretty}
.lob-who{max-width:430px;margin-bottom:clamp(6px,1.6cqh,16px)}.lob-who div{display:flex;gap:4px 24px;flex-wrap:wrap}
.scr .lob-who button{min-height:44px;font-size:17px;font-weight:600;opacity:.75;border-bottom:2px solid transparent}.scr .lob-who button:hover{opacity:1}.scr .lob-who [aria-checked=true]{opacity:1;font-weight:700;border-color:var(--hot,#ff5c2b)}
.lob-who p{font-size:15px;line-height:20px;margin-top:5px}
.lob-book h3{margin:24px 0 8px;font-size:26px;font-weight:700;font-stretch:115%}
.lob-t{display:grid;grid-template-columns:minmax(150px,200px) 1fr 116px 100px;gap:2px 18px;align-items:baseline;padding:8px 0;border-top:1px solid rgba(255,255,255,.17)}
.lob-t b{font-size:18px;font-weight:700}.lob-t em{font-style:normal;font-weight:700;text-align:right;font-variant-numeric:tabular-nums}.lob-t span:last-child{text-align:right;white-space:nowrap}.lob-t.lob-got span:last-child{color:#a6f0b8;font-weight:600}
@media (max-width:700px){.lob-t{grid-template-columns:1fr auto}.lob-t p{grid-column:1/-1;grid-row:2}.lob-t em{text-align:right}.lob-t span:last-child{grid-column:1/-1;text-align:left}}
@container (max-height:640px){.scr .lob-m{min-height:29px}.lob-m b{font-size:17px}.scr .lob-m[aria-checked=true] b{font-size:30px}.lob-m[aria-checked=true]>span{font-size:15px;line-height:19px;margin:3px 0 4px}.lob-modes span,.lob-who p{display:none}.lob-who{margin-bottom:4px}.scr .lob-modes button{padding:4px 14px}}
@container (max-height:520px){.lob-m:not([aria-checked=true]){display:none!important}}
@container (max-width:560px){.scr .lob-shells{font-size:15px}}`;

  // cb: {career, spots: {id: {name, size}}, level(), mode(m), mission(id)}
  function create(host, cb) {
    const doc = host.ownerDocument, win = doc.defaultView, st = doc.createElement('style'); st.textContent = CSS; host.appendChild(st);
    const start = doc.getElementById('start-screen'), spots = start.querySelector('.scr-spots'), row = host.querySelector('.scr-row'), locker = doc.getElementById('start-locker'), go = doc.getElementById('start').firstChild, career = cb.career;
    const make = (tag, cls, html) => { const e = doc.createElement(tag); e.className = cls; if (html) e.innerHTML = html; return e; };
    const modes = make('div', 'lob-modes', '<button type="button" role="radio" data-own data-m="campaign"><b>Campaign</b><span>Earn your gear</span></button><button type="button" role="radio" data-own data-m="free"><b>Free Play</b><span>Any spot, all the gear</span></button>');
    modes.setAttribute('role', 'radiogroup'); modes.setAttribute('aria-label', 'Game mode'); start.insertBefore(modes, spots);
    const who = make('div', 'lob-who', '<div role="radiogroup" aria-label="Who is riding"><button type="button" role="radio" data-own data-w="">Tow the foiler</button><button type="button" role="radio" data-own data-w="1">Just the ski</button></div><p></p>'); start.insertBefore(who, spots);
    const list = make('div', 'lob-list'); list.setAttribute('role', 'radiogroup'); list.setAttribute('aria-label', 'Mission'); start.insertBefore(list, spots);
    const purse = make('div', 'lob-shells'), tricks = make('button', 'scr-sw', 'Tricks'); tricks.type = 'button'; tricks.dataset.own = ''; tricks.id = 'start-tricks'; row.insertBefore(purse, locker); row.insertBefore(tricks, locker);
    const book = make('div', 'lob-book'); book.hidden = true; host.appendChild(book);
    let mode = 'free', at = 'learn', sent = '';
    const ORDER = ['learn', ...C.MISSIONS.map(m => m.id)], about = id => id === 'learn' ? C.LESSON : C.MISSIONS.find(m => m.id === id), over = id => id === 'learn' ? career.learned : career.finished(id);

    function render() {
      for (const b of modes.children) { const on = b.dataset.m === mode; b.setAttribute('aria-checked', String(on)); }
      const camp = mode === 'campaign'; spots.hidden = camp; who.hidden = camp; { const a = !!cb.solo(); for (const b of who.querySelectorAll('button')) b.setAttribute('aria-checked', String(!!b.dataset.w === a)); const p = who.querySelector('p'); p.hidden = !a; p.textContent = host.classList.contains('touch') ? 'Hold Less gas as you leave a wave to flip it.' : 'Hold Down as you leave a wave to flip it.'; } list.hidden = !camp; purse.hidden = !camp; purse.innerHTML = SHELL + num(career.shells); purse.setAttribute('aria-label', num(career.shells) + ' shells');
      go.textContent = !camp ? 'Ready' : at === 'learn' ? 'Start lesson' : 'Start mission'; if (!camp) return;
      const pays = C.PAY[cb.level()] || 1, h = ORDER.map(id => { const m = about(id), open = career.open(id), on = id === at, had = id === 'learn' ? null : career.goals(id), sp = cb.spots[m.spot];
        const more = id === 'learn' ? `<span>Every control, one at a time.${over(id) ? '' : `<u>${SHELL}${num(m.pay)}</u>`}</span>` : `<span>${sp.name}, ${sp.size}${pays > 1 ? `. ${pays > 1.3 ? 'Hard' : 'Medium'} pays \u00d7${pays}` : ''}${m.goals.map((g, i) => `<i class="${had[i] ? 'lob-ok' : ''}">${g.text}<u>${had[i] ? 'Done' : SHELL + num(Math.round(g.pay * pays))}</u></i>`).join('')}</span>`;
        const n = had ? had.filter(Boolean).length : 0;
        return `<button type="button" class="lob-m" role="radio" data-own data-id="${id}" aria-checked="${on}" aria-disabled="${!open}"><b>${m.name}</b><small>${!open ? 'Locked' : had ? (n ? n + ' of 3 goals' : '') : over(id) ? 'Done' : ''}</small>${more}</button>`; }).join('');
      if (h !== sent) { sent = h; const f = list.contains(doc.activeElement) ? doc.activeElement.dataset.id : ''; list.innerHTML = h; if (f) { const e = list.querySelector(`[data-id="${f}"]`); if (e) e.focus(); } }
    }
    modes.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (e.detail) b.blur(); if (b.dataset.m !== mode) { api.mode = b.dataset.m; cb.mode(mode); } });
    list.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (e.detail) b.blur(); if (b.getAttribute('aria-disabled') === 'true' || b.dataset.id === at) return; api.mission = b.dataset.id; cb.mission(at); });
    who.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (e.detail) b.blur(); cb.setSolo(!!b.dataset.w); render(); });
    tricks.addEventListener('click', e => { if (e.detail) tricks.blur(); openBook(); });

    let from = null;
    function openBook() {
      const got = career.tricks;
      book.innerHTML = `<section role="dialog" aria-modal="true" aria-label="Trick book"><div class="lob-head"><h2>Trick book</h2><button type="button">Done</button></div>
<p>A move starts at its base points and keeps earning while you hold it. More lean and more speed earn faster. Start another within ${T.LINK} seconds to link them: each different move adds 0.5 to the multiplier, up to \u00d78. Doing the same one again pays less. Glide out to bank the line. Fall, and it counts at \u00d71.</p>` +
        T.IDS.map(id => { const t = T.TRICKS[id], n = got[id] || 0; return `<div class="lob-t${n ? ' lob-got' : ''}"><b>${t.name}</b><p>${t.how}</p><em>${num(t.base)} + ${t.rate}/s</em><span>${n ? 'Landed ' + num(n) : mode === 'campaign' ? `First: ${SHELL}${C.FOUND[id]}` : 'Not yet'}</span></div>`; }).join('') + `<h3>On the ski, with no foiler</h3><p>Hold ${host.classList.contains('touch') ? 'Less gas' : 'the Down arrow'} as you leave a wave. How the ski is pointing when it leaves decides the trick. Keep holding to go round faster, press ${host.classList.contains('touch') ? 'More gas' : 'Up'} to slow it. Once you are in the air you can also press Left or Right to spin, or Up to go over forwards. Let go and it straightens out.</p>` + Object.values(T.JET).filter(t => t.how).map(t => `<div class="lob-t"><b>${t.name}</b><p>${t.how}</p><em>${num(t.base)} + ${t.rate}/s</em><span></span></div>`).join('') + '</section>';
      from = doc.activeElement; book.hidden = false; book.scrollTop = 0; const d = book.querySelector('button'); d.addEventListener('click', shut); d.focus({ preventScroll: true });
    }
    function shut() { if (book.hidden) return; book.hidden = true; if (from && from.focus) from.focus({ preventScroll: true }); }
    book.addEventListener('click', e => { if (e.target === book) shut(); });
    win.addEventListener('keydown', e => { if (book.hidden || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation(); if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); shut(); } else if (e.key === 'Tab') e.preventDefault(); }, true);

    const api = {
      get mode() { return mode; }, set mode(m) { mode = m === 'campaign' ? m : 'free'; if (mode === 'campaign') at = career.next(); render(); },
      get mission() { return at; }, set mission(id) { at = career.open(id) ? id : career.next(); render(); },
      get spot() { return about(at).spot; }, render, openBook,
      show(b) { modes.hidden = who.hidden = !b; tricks.hidden = !b; purse.hidden = !(b && mode === 'campaign'); if (b) render(); },
    };
    return api;
  }
  F.lobby = { create };
})(typeof window !== 'undefined' ? window : globalThis);
