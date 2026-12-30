// The lobby: the Campaign, Tour and Free Play boxes and what is under each, today's challenge, and the shells he has.
(function (root) {
  const F = root.Foil, C = F.campaign, R = F.rivals, { SHELL, num } = F.scoreboard;
  const CSS = `
#start-screen{width:min(560px,calc(100% - 36px))}
#start-screen::before{content:"";position:fixed;z-index:-1;left:0;top:0;bottom:0;width:min(680px,100%);background:linear-gradient(90deg,rgba(4,22,34,.44),rgba(4,22,34,.30) 45%,transparent);pointer-events:none}
.lob-modes{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:clamp(8px,1.6cqh,16px)}
.scr .lob-modes button{padding:9px 14px 10px;border-radius:3px;text-align:left;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.6);background:rgba(4,18,26,.28);line-height:1.2}
.scr .lob-modes button:hover{box-shadow:inset 0 0 0 2px #fff}
.scr .lob-modes [aria-checked=true]{background:#fff;color:#07141b;text-shadow:none;box-shadow:none}
.lob-modes b{display:block;font-size:19px;font-weight:700;font-stretch:112%;white-space:nowrap}.lob-modes span{font-size:14px}
.scr .lob-day{display:flex;align-items:baseline;gap:4px 12px;width:100%;text-align:left;min-height:36px;margin-bottom:clamp(6px,1.4cqh,14px);font-size:16px;line-height:20px;font-weight:600}
.lob-day b{font-weight:700;white-space:nowrap}.lob-day i{font-style:normal;text-decoration:underline;text-underline-offset:4px;text-decoration-color:rgba(255,255,255,.5)}.scr .lob-day:hover i{text-decoration-color:#fff}.lob-day u{text-decoration:none;font-weight:700;white-space:nowrap}
.scr .lob-day:disabled{cursor:default;opacity:.85}.scr .lob-day:disabled i{text-decoration:none}
.lob-chaps{display:flex;gap:0 24px;margin-bottom:6px}
.scr .lob-chaps button{min-height:40px;font-size:17px;font-weight:600;opacity:.78;border-bottom:2px solid transparent;white-space:nowrap}.scr .lob-chaps button:hover{opacity:1}.scr .lob-chaps [aria-selected=true]{opacity:1;font-weight:700;border-color:var(--hot,#ff5c2b)}.scr .lob-chaps [aria-disabled=true]{opacity:.7;cursor:default}
.lob-chaps small{margin-left:7px;font-size:14px;font-weight:600}
.scr .lob-m{display:block;width:100%;text-align:left;min-height:36px;line-height:1.1;opacity:.8;transition:opacity .15s}
.scr .lob-m:hover{opacity:1}.scr .lob-m[aria-disabled=true]{opacity:.62;cursor:default}
.lob-m b{font-size:clamp(18px,2cqw,23px);font-weight:700;font-stretch:115%;letter-spacing:-.01em}
.lob-m small{margin-left:10px;font-size:14px;font-weight:600}
.scr .lob-m[aria-checked=true]{opacity:1}.scr .lob-m[aria-checked=true] b{font-size:clamp(32px,4.2cqw,50px)}
.lob-m>span{display:none}.lob-m[aria-checked=true]>span{display:block;margin:6px 0 8px;font-size:16px;line-height:22px}.lob-m[aria-checked=true] small{display:none}
.lob-m>span q{display:block;quotes:none;max-width:350px;margin-bottom:5px;font-size:17px;line-height:23px;text-wrap:pretty}.lob-m>span q::before,.lob-m>span q::after{content:none}
.lob-m>span i{display:block;font-style:normal}.lob-m>span i::before{content:"";display:inline-block;width:12px;height:12px;margin-right:9px;border-radius:50%;box-shadow:inset 0 0 0 1.5px #fff;vertical-align:-1px}
.lob-m>span em{display:block;font-style:normal;margin-top:3px;font-size:15px;opacity:.9}
.lob-m>span i.lob-ok{color:#c4f7d0}.lob-m>span i.lob-ok::before{background:#7fe39a;box-shadow:none}
.lob-m>span u{text-decoration:none;margin-left:10px;font-weight:700;white-space:nowrap}
.lob-tour h2{font-size:clamp(32px,4.2cqw,50px);line-height:1.05;font-weight:700;font-stretch:120%;letter-spacing:-.018em}
.lob-tour p{font-size:16px;line-height:22px;margin-top:5px;max-width:370px;text-wrap:pretty}
.lob-stops{display:flex;gap:0 24px;margin-top:8px;font-size:16px;line-height:21px}.lob-stops span{opacity:.78}.lob-stops b{display:block;font-weight:700}.lob-stops .lob-on{opacity:1}
.lob-rank{display:grid;grid-auto-flow:column;grid-template-rows:repeat(4,auto);grid-template-columns:1fr 1fr;gap:0 22px;max-width:390px;margin:9px 0 4px;padding:0;list-style:none;font-size:15px;line-height:22px}
.lob-rank li{display:grid;grid-template-columns:18px 1fr auto;white-space:nowrap}.lob-rank .lob-me{font-weight:700;color:#ffd9a0}
.scr .lob-shells{display:flex;align-items:center;font-weight:700;font-size:17px;min-height:44px}
.lob-who{margin-bottom:clamp(6px,1.6cqh,16px)}.lob-who div{display:flex;gap:4px 24px;flex-wrap:wrap}
.scr .lob-who button{min-height:44px;font-size:17px;font-weight:600;opacity:.75;border-bottom:2px solid transparent}.scr .lob-who button:hover{opacity:1}.scr .lob-who [aria-checked=true]{opacity:1;font-weight:700;border-color:var(--hot,#ff5c2b)}
.lob-who p{font-size:15px;line-height:20px;margin-top:5px}
.lob-name{position:absolute;left:clamp(18px,4vw,60px);top:20px;font-size:22px;line-height:32px;font-weight:700;font-stretch:120%;letter-spacing:-.01em}
@container (max-height:700px){.scr .lob-m{min-height:29px}.lob-m b{font-size:17px}.scr .lob-m[aria-checked=true] b,.lob-tour h2{font-size:30px}.lob-m[aria-checked=true]>span,.lob-tour p{font-size:15px;line-height:19px;margin:3px 0 4px}.lob-m>span q{font-size:15px;line-height:19px;margin-bottom:3px}.lob-modes span,.lob-who p{display:none}.lob-who{margin-bottom:4px}.scr .lob-modes button{padding:4px 14px}.scr .lob-chaps button,.scr .lob-day{min-height:32px}.lob-stops,.lob-rank{font-size:14px;line-height:18px;margin-top:4px}}
@container (max-height:560px){.lob-m:not([aria-checked=true]){display:none!important}}
@container (max-height:430px){.lob-day,.lob-rank,.lob-m>span q,.lob-m>span em,.lob-tour .lob-foes{display:none!important}.lob-name{display:none}}
@container (max-width:760px){.lob-name{display:none}}
@container (max-width:560px){.scr .lob-shells{font-size:15px}.scr .lob-modes button{padding:8px 10px}.lob-modes{gap:7px}.lob-modes b{font-size:16px;font-stretch:100%}.lob-modes span{display:none}.lob-chaps{gap:0 18px}.lob-chaps small{display:none}#start-tricks{display:none}.lob-rank{gap:0 16px;font-size:14px}.lob-day{flex-wrap:wrap}.scr .lob-m{min-height:29px}}`;

  // cb: {career, spots: {id: {name, size}}, level(), mode(m), mission(id), today(), cups()}
  function create(host, cb) {
    const doc = host.ownerDocument, st = doc.createElement('style'); st.textContent = CSS; host.appendChild(st);
    const start = doc.getElementById('start-screen'), spots = start.querySelector('.scr-spots'), row = host.querySelector('.scr-row'), locker = doc.getElementById('start-locker'), go = doc.getElementById('start').firstChild, career = cb.career;
    const make = (tag, cls, html) => { const e = doc.createElement(tag); e.className = cls; if (html) e.innerHTML = html; return e; }, put = (e, label) => { if (label) e.setAttribute('aria-label', label); start.insertBefore(e, spots); return e; };
    const modes = put(make('div', 'lob-modes', [['campaign', 'Campaign', 'Your story'], ['tour', 'Tour', 'Race for the title'], ['free', 'Free Play', 'All the gear']].map(m => `<button type="button" role="radio" data-own data-m="${m[0]}"><b>${m[1]}</b><span>${m[2]}</span></button>`).join('')), 'Game mode'); modes.setAttribute('role', 'radiogroup');
    const day = put(make('button', 'lob-day')); day.type = 'button'; day.dataset.own = ''; day.id = 'today';
    const who = put(make('div', 'lob-who', '<div role="radiogroup" aria-label="Who is riding"><button type="button" role="radio" data-own data-w="">Tow the foiler</button><button type="button" role="radio" data-own data-w="1">Just the ski</button></div><p></p>'));
    const chaps = put(make('div', 'lob-chaps'), 'Chapter'); chaps.setAttribute('role', 'tablist');
    const list = put(make('div', 'lob-list'), 'Mission'); list.setAttribute('role', 'radiogroup'); const tour = put(make('div', 'lob-tour'));
    const purse = make('div', 'lob-shells'), button = (id, text) => { const b = make('button', 'scr-sw', text); b.type = 'button'; b.dataset.own = ''; b.id = id; return b; }, tricks = button('start-tricks', 'Tricks'), cups = button('start-cups', 'Trophies'); row.insertBefore(purse, locker); row.insertBefore(cups, locker); row.insertBefore(tricks, locker);
    const name = make('div', 'lob-name', 'Tow foil'); host.querySelector('.scr').appendChild(name);
    let mode = 'campaign', at = 'learn', chap = 'one'; const sent = new Map();
    const ORDER = ['learn', ...C.MISSIONS.map(m => m.id)], about = id => id === 'learn' ? C.LESSON : C.MISSIONS.find(m => m.id === id), over = id => id === 'learn' ? career.learned : career.finished(id), inside = c => ORDER.filter(id => about(id).ch === c);
    // only what changed is written, and the keyboard stays where it was
    const fill = (e, h) => { if (sent.get(e) === h) return; sent.set(e, h); const f = e.contains(doc.activeElement) ? doc.activeElement.dataset.id : ''; e.innerHTML = h; if (f) { const n = e.querySelector(`[data-id="${f}"]`); if (n) n.focus(); } };
    const place = id => cb.spots[id].name.replace(/ \(.*/, '');

    function mission(id) {
      const m = about(id), open = career.open(id), had = id === 'learn' ? null : career.goals(id), sp = cb.spots[m.spot], pays = C.PAY[cb.level()] || 1, n = had ? had.filter(Boolean).length : 0;
      const more = `<span><q>${m.tell}</q>` + (had ? `${sp.size}${pays > 1 ? `. ${pays > 1.3 ? 'Hard' : 'Medium'} pays \u00d7${pays}` : ''}${m.goals.map((g, i) => `<i class="${had[i] ? 'lob-ok' : ''}">${g.text}<u>${had[i] ? 'Done' : SHELL + num(Math.round(g.pay * pays))}</u></i>`).join('')}${over(id) || id === ORDER[ORDER.length - 1] ? '' : '<em>Do all 3 to open the next mission</em>'}` : over(id) ? '' : `<u style="margin:0">${SHELL}${num(m.pay)}</u>`) + '</span>';
      return `<button type="button" class="lob-m" role="radio" data-own data-id="${id}" aria-checked="${id === at}" aria-disabled="${!open}"><b>${m.name}</b><small>${!open ? 'Locked' : had ? (n === 3 ? 'Done' : n ? n + ' of 3 goals' : '') : over(id) ? 'Done' : ''}</small>${more}</button>`;
    }
    function tourPage() {
      if (!career.learned) return '<h2>Rookie Tour</h2><p>Eight surfers, three stops, one title. Finish the tutorial in the Campaign first, so you know what everything does.</p>';
      const T = career.tour, s = T.state, h = T.heat(), foes = h.foes.map(f => f.name), f = R.who(h.foes[R.hash(`${s.seed}${s.season}${s.stop}${s.round}`) % 3].id), last = s.last, name = T.tier.name;
      const news = last && !s.stop && !s.round && !s.clock ? (last.champ === 'me' ? `You won last season. ` : `${R.who(last.champ).name} won last season; you came ${R.TH[last.rank].toLowerCase()}. `) + (last.tier < s.tier ? `Welcome to the ${name}.` : last.tier < 3 ? 'The top three go up, so that is the job.' : '') : '';
      return `<h2>${name}</h2>${news ? `<p>${news}</p>` : ''}<div class="lob-stops">${F.tour.STOPS.map((p, i) => `<span class="${i === s.stop ? 'lob-on' : ''}"><b>${place(p)}</b>${s.places[i] ? R.TH[s.places[i]] : i === s.stop ? h.name : i > s.stop ? 'To come' : ''}</span>`).join('')}</div>
<p class="lob-foes">${s.clock ? `Heat under way, ${Math.floor((h.len - h.time) / 60)}:${String(Math.floor((h.len - h.time) % 60)).padStart(2, '0')} left. ${R.story(h)}` : `Against ${foes[0]}, ${foes[1]} and ${foes[2]}. ${h.through > 1 ? 'The top two reach the final.' : 'Winner takes the stop.'}`} ${f.name}: \u201c${R.say(f.id, 'before', '' + s.seed + s.season + s.stop + s.round)}\u201d</p>
<ol class="lob-rank" aria-label="Season ${s.season} standings">${T.board().map(r => `<li class="${r.me ? 'lob-me' : ''}"><span>${r.place}</span><span>${r.name}</span><span>${num(r.pts)}</span></li>`).join('')}</ol><p>${s.tier < 3 ? 'Finish the season in the top three to move up.' : 'The top of the sport. Win it, then defend it.'}</p>`;
    }
    function render() {
      for (const b of modes.children) b.setAttribute('aria-checked', String(b.dataset.m === mode));
      const camp = mode === 'campaign', free = mode === 'free'; spots.hidden = who.hidden = !free; list.hidden = chaps.hidden = !camp; tour.hidden = mode !== 'tour'; purse.hidden = free;
      if (free) { const a = !!cb.solo(); for (const b of who.querySelectorAll('button')) b.setAttribute('aria-checked', String(!!b.dataset.w === a)); const p = who.querySelector('p'); p.hidden = !a; p.textContent = host.classList.contains('touch') ? 'Hold Less gas as you leave a wave to flip it.' : 'Hold Down as you leave a wave to flip it.'; }
      fill(purse, SHELL + num(career.shells)); purse.setAttribute('aria-label', num(career.shells) + ' shells');
      { const d = career.daily(); day.hidden = !career.learned; day.disabled = d.done; fill(day, d.done ? `<b>Today</b><i>Done${d.streak > 1 ? `, ${d.streak} days in a row` : ''}. A new challenge tomorrow</i>` : `<b>Today</b><i>${d.text}, ${place(d.spot)}</i><u>${SHELL}${num(d.pay)}</u>`); }
      go.textContent = free ? 'Ready' : !camp ? career.learned ? career.tour.state.clock ? 'Carry on' : 'Start heat' : 'Learn to ride' : at === 'learn' ? 'Start lesson' : about(at).heat ? 'Start heat' : 'Start mission';
      if (camp) { fill(chaps, C.CHAPTERS.map(c => { const ids = inside(c.id), open = career.open(ids[0]), n = ids.filter(over).length; return `<button type="button" role="tab" data-own data-id="${c.id}" aria-selected="${c.id === chap}" aria-disabled="${!open}">${c.name}<small>${!open ? 'Locked' : n + ' of ' + ids.length}</small></button>`; }).join('')); fill(list, inside(chap).map(mission).join('')); }
      else if (!free) fill(tour, tourPage());
    }
    const pick = (e, f) => { const b = e.target.closest('button'); if (!b) return; if (e.detail) b.blur(); if (b.getAttribute('aria-disabled') !== 'true') f(b); };
    modes.addEventListener('click', e => pick(e, b => { if (b.dataset.m !== mode) { api.mode = b.dataset.m; cb.mode(mode); } }));
    list.addEventListener('click', e => pick(e, b => { if (b.dataset.id !== at) { api.mission = b.dataset.id; cb.mission(at); } }));
    chaps.addEventListener('click', e => pick(e, b => { if (b.dataset.id === chap) return; const ids = inside(b.dataset.id); api.mission = ids.find(id => career.open(id) && !over(id)) || ids[0]; cb.mission(at); }));
    who.addEventListener('click', e => pick(e, b => { cb.setSolo(!!b.dataset.w); render(); })); day.addEventListener('click', e => { if (e.detail) day.blur(); if (!day.disabled) cb.today(); });
    tricks.addEventListener('click', e => { if (e.detail) tricks.blur(); cb.book(); }); cups.addEventListener('click', e => { if (e.detail) cups.blur(); cb.cups(); });

    const api = {
      get mode() { return mode; }, set mode(m) { mode = m === 'free' || m === 'tour' ? m : 'campaign'; if (mode === 'campaign') { at = career.next(); chap = about(at).ch; } render(); },
      get mission() { return at; }, set mission(id) { at = career.open(id) ? id : career.next(); chap = about(at).ch; render(); },
      get spot() { return mode === 'tour' ? career.tour.spot : about(at).spot; }, get solo() { return mode === 'campaign' && !!about(at).solo; }, render,
      show(b) { for (const e of [modes, day, who, tricks, cups, name]) e.hidden = !b; purse.hidden = !(b && mode !== 'free'); if (b) render(); },
    };
    return api;
  }
  F.lobby = { create };
})(typeof window !== 'undefined' ? window : globalThis);
