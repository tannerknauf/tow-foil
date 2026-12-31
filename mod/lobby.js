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
.lob-tour h3{margin-top:12px;font-size:17px;line-height:22px;font-weight:700;font-stretch:108%}.lob-tour h3+p{margin-top:1px}.lob-tour .lob-goal{max-width:440px;font-size:18px;line-height:24px;font-weight:600}
.scr .lob-drop{display:flex;align-items:center;gap:9px;min-height:36px;font-size:16px;font-weight:600;text-align:left;text-decoration:underline;text-underline-offset:5px;text-decoration-color:rgba(255,255,255,.5)}.scr .lob-drop:hover{text-decoration-color:#fff}
.lob-drop svg{width:12px;height:8px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;transition:transform .18s}.lob-drop[aria-expanded=true] svg{transform:rotate(180deg)}
.lob-stops{display:flex;gap:0 26px;margin:3px 0 2px;padding:0;list-style:none;font-size:16px;line-height:21px}.lob-stops li{opacity:.8}.lob-stops b{display:block;font-weight:700}.lob-stops .lob-on{opacity:1;color:#ffd9a0}.lob-stops .lob-was{opacity:1}
.lob-path{position:relative;margin:6px 0 4px;padding:0;list-style:none;max-width:430px}
.lob-path li{position:relative;display:grid;grid-template-columns:1fr auto;gap:0 16px;padding:0 0 11px 28px;font-size:15px;line-height:20px}
.lob-path b{font-size:19px;line-height:23px;font-weight:700;font-stretch:110%}.lob-path em{font-style:normal;font-weight:600;line-height:23px}.lob-path span{grid-column:1/-1}.lob-path span:empty{display:none}
.lob-path li::before{content:"";position:absolute;left:1px;top:5px;width:14px;height:14px;border-radius:50%;box-shadow:inset 0 0 0 2px #fff}
.lob-path li:not(:last-child)::after{content:"";position:absolute;left:7px;top:22px;bottom:-2px;width:2px;background:rgba(255,255,255,.45)}
.lob-path .lob-past{color:#c4f7d0}.lob-path .lob-past::before{background:#7fe39a;box-shadow:none}.lob-path .lob-here::before{background:var(--hot,#ff5c2b);box-shadow:0 0 0 2px #fff}.lob-path .lob-here em{color:#ffd9a0}.lob-path .lob-next b,.lob-path .lob-next em{opacity:.8}
.lob-rank{display:grid;grid-auto-flow:column;grid-template-rows:repeat(4,auto);grid-template-columns:1fr 1fr;gap:0 22px;max-width:390px;margin:9px 0 4px;padding:0;list-style:none;font-size:15px;line-height:22px}
.lob-rank li{display:grid;grid-template-columns:18px 1fr auto;white-space:nowrap}.lob-rank .lob-me{font-weight:700;color:#ffd9a0}
.scr .lob-shells{display:flex;align-items:center;gap:9px;font-weight:700;font-size:17px;white-space:nowrap}.lob-shells span{color:#ffd9a0}.scr .lob-shells:hover b{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:6px}.lob-shells b{font-weight:600;font-size:16px}
/* what he is saving for, and what his sponsor wants next */
.lob-side{position:absolute;top:66px;right:22px;width:min(290px,calc(100% - 36px));z-index:2;display:grid;gap:14px}
.scr .lob-side button{display:block;width:100%;text-align:left;font-size:15px;line-height:20px;font-weight:500}.lob-side b{display:flex;justify-content:space-between;gap:12px;font-size:16px;font-weight:700}.lob-side b u{text-decoration:none;font-weight:600;white-space:nowrap}.lob-side i{display:block;height:4px;margin-top:5px;background:rgba(255,255,255,.3)}.lob-side i s{display:block;height:100%;background:#ffd9a0}.lob-side button:hover b span{text-decoration:underline;text-underline-offset:4px}.lob-side span{display:block}
.lob-who{margin-bottom:clamp(6px,1.6cqh,16px)}.lob-who div{display:flex;gap:4px 24px;flex-wrap:wrap}
.scr .lob-who button{min-height:44px;font-size:17px;font-weight:600;opacity:.75;border-bottom:2px solid transparent}.scr .lob-who button:hover{opacity:1}.scr .lob-who [aria-checked=true]{opacity:1;font-weight:700;border-color:var(--hot,#ff5c2b)}
.lob-who p{font-size:15px;line-height:20px;margin-top:5px}
.lob-name{position:absolute;left:clamp(18px,4vw,60px);top:20px;font-size:22px;line-height:32px;font-weight:700;font-stretch:120%;letter-spacing:-.01em}
@container (max-height:700px){.scr .lob-m{min-height:29px}.lob-m b{font-size:17px}.scr .lob-m[aria-checked=true] b,.lob-tour h2{font-size:30px}.lob-m[aria-checked=true]>span,.lob-tour p{font-size:15px;line-height:19px;margin:3px 0 4px}.lob-m>span q{font-size:15px;line-height:19px;margin-bottom:3px}.lob-modes span,.lob-who p{display:none}.lob-who{margin-bottom:4px}.scr .lob-modes button{padding:4px 14px}.scr .lob-chaps button,.scr .lob-day{min-height:32px}.lob-stops,.lob-rank{font-size:14px;line-height:18px;margin-top:2px}.lob-tour h3{margin-top:6px;font-size:15px;line-height:19px}.scr .lob-drop{min-height:30px;font-size:15px}.lob-tour .lob-goal{font-size:16px;line-height:20px;margin:2px 0 0}.lob-path li{font-size:14px;line-height:17px;padding-bottom:7px}.lob-path b{font-size:17px;line-height:20px}.lob-path em{line-height:20px}.lob-path li::before{top:3px}.lob-path li:not(:last-child)::after{top:19px}}
@container (max-height:620px){.scr:has(.lob-path) .lob-name{display:none}}
@container (max-width:560px){.lob-path li{padding-bottom:8px}.lob-path+p{font-size:15px;line-height:20px}.scr:has(.lob-path) #marks,.scr:has(.lob-rank) #marks{visibility:hidden}}
@container (max-height:560px){.lob-m:not([aria-checked=true]){display:none!important}}
@container (max-height:430px){.lob-side,.lob-day,.lob-m>span q,.lob-m>span em{display:none!important}.lob-tour h3,.lob-tour h3+p,.lob-path span,.lob-path+p{display:none}.lob-path li{padding-bottom:3px}.scr .lob-drop{min-height:26px}.lob-name{display:none}}
@container (max-width:760px){.lob-name{display:none}}
@container (max-width:560px){.scr .lob-shells{font-size:15px;gap:6px}.lob-side{right:16px;width:auto;left:18px;gap:8px}.lob-side .lob-spon{display:none!important}.scr .lob-side button{min-height:38px;font-size:14px;line-height:18px}.scr .lob-modes button{padding:8px 10px}.lob-modes{gap:7px}.lob-modes b{font-size:16px;font-stretch:100%}.lob-modes span{display:none}.lob-chaps{gap:0 18px}.lob-chaps small{display:none}#start-tricks{display:none}.lob-rank{gap:0 16px;font-size:14px}.lob-day{flex-wrap:wrap}.scr .lob-m{min-height:29px}}`;

  // cb: {career, spots: {id: {name, size}}, level(), mode(m), mission(id), today(), cups()}
  function create(host, cb) {
    const doc = host.ownerDocument, st = doc.createElement('style'); st.textContent = CSS; host.appendChild(st);
    const start = doc.getElementById('start-screen'), spots = start.querySelector('.scr-spots'), row = host.querySelector('.scr-row'), locker = doc.getElementById('start-locker'), go = doc.getElementById('start').firstChild, career = cb.career;
    const make = (tag, cls, html) => { const e = doc.createElement(tag); e.className = cls; if (html) e.innerHTML = html; return e; }, put = (e, label) => { if (label) e.setAttribute('aria-label', label); start.insertBefore(e, spots); return e; };
    const modes = put(make('div', 'lob-modes', [['campaign', 'Campaign', 'Your story'], ['tour', 'Tour', 'Rookie to champion'], ['free', 'Free Play', 'All the gear']].map(m => `<button type="button" role="radio" data-own data-m="${m[0]}"><b>${m[1]}</b><span>${m[2]}</span></button>`).join('')), 'Game mode'); modes.setAttribute('role', 'radiogroup');
    const day = put(make('button', 'lob-day')); day.type = 'button'; day.dataset.own = ''; day.id = 'today';
    const who = put(make('div', 'lob-who', '<div role="radiogroup" aria-label="Who is riding"><button type="button" role="radio" data-own data-w="">Tow the foiler</button><button type="button" role="radio" data-own data-w="1">Just the ski</button></div><p></p>'));
    const chaps = put(make('div', 'lob-chaps'), 'Chapter'); chaps.setAttribute('role', 'tablist');
    const list = put(make('div', 'lob-list'), 'Mission'); list.setAttribute('role', 'radiogroup'); const tour = put(make('div', 'lob-tour'));
    const side = make('div', 'lob-side', '<button type="button" data-own class="lob-pin"></button><button type="button" data-own class="lob-spon"></button>'), purse = make('button', 'scr-sw lob-shells'), button = (id, text) => { const b = make('button', 'scr-sw', text); b.type = 'button'; b.dataset.own = ''; b.id = id; return b; }, tricks = button('start-tricks', 'Tricks'), cups = button('start-cups', 'Trophies'); row.insertBefore(purse, locker); row.insertBefore(cups, locker); row.insertBefore(tricks, locker);
    const name = make('div', 'lob-name', 'Tow foil'); host.querySelector('.scr').appendChild(name); host.querySelector('.scr').appendChild(side); purse.type = 'button'; purse.id = 'start-shop'; purse.dataset.own = '';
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
    // The tour: which one he is on, what it takes to move up, how the season stands and what comes next. Two drop-downs: the way to the top, and the table.
    let drop = '';
    const TT = F.tour.TIERS, tab = (id, text, on) => `<button type="button" class="lob-drop" data-own data-id="${id}" aria-expanded="${on}">${text}<svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5 6 6.5 11 1.5"/></svg></button>`;
    function path(s) {
      return `<ol class="lob-path" aria-label="Career path">${TT.map((t, i) => { const won = s.titles.includes(i), here = i === s.tier, past = i < s.tier; return `<li class="${here ? 'lob-here' : past ? 'lob-past' : 'lob-next'}"${here ? ' aria-current="step"' : ''}><b>${t.name}</b><em>${here ? won ? 'You are the champion' : 'You are here' : won ? 'Won' : past ? 'Done' : 'Locked'}</em><span>${past ? '' : here ? i < TT.length - 1 ? 'Win the season to move up' : 'Win the season to be world champion' : `Win the ${TT[i - 1].name} to open it`}</span></li>`; }).join('')}</ol><p>A season is 3 stops. At each one you surf a semi-final, then the final. Every stop earns points, and the most points at the end wins the season.</p>`;
    }
    function tourPage() {
      const T = career.tour, s = T.state, tier = T.tier, last = s.last, top = `<h2>${tier.name}</h2>`, ladder = tab('path', `Career path, step ${s.tier + 1} of ${TT.length}`, drop === 'path');
      if (drop === 'path') return top + ladder + path(s);
      if (!career.learned) return top + ladder + '<p class="lob-goal">Finish the tutorial first, then the tour is yours.</p>';
      const h = T.heat(), foes = h.foes.map(f => f.name), begun = !!(s.stop || s.round || s.clock), up = s.tier < 3 ? `reach the ${TT[s.tier + 1].name}` : 'be the world champion', board = T.board(), me = board.find(r => r.me), first = board.find(r => !r.me);
      const goal = !begun && last && last.tier < s.tier ? `You won the ${TT[last.tier].name}. Win this one to ${up}.` : !begun && last && last.champ === 'me' ? 'You are the champion. Win it again to keep the title.' : !begun && last ? `You came ${R.TH[last.rank].toLowerCase()} last season. Win this one to ${up}.` : `Win the season to ${up}.`;
      const table = tab('table', !s.stop ? 'Season table' : me.place === 1 ? `You lead by ${num(me.pts - first.pts)} points` : `You are ${R.TH[me.place].toLowerCase()}, ${num(first.pts - me.pts)} points off the lead`, drop === 'table');
      return `${top}<p class="lob-goal">${goal}</p>${ladder}<h3>Season ${s.season}</h3><ol class="lob-stops">${F.tour.STOPS.map((p, i) => `<li class="${i === s.stop ? 'lob-on' : i < s.stop ? 'lob-was' : ''}"><b>${place(p)}</b>${s.places[i] ? R.TH[s.places[i]] : i === s.stop ? h.name : 'To come'}</li>`).join('')}</ol>${table}` +
        (drop === 'table' ? `<ol class="lob-rank" aria-label="Season ${s.season} table">${board.map(r => `<li class="${r.me ? 'lob-me' : ''}"><span>${r.place}</span><span>${r.name}</span><span>${num(r.pts)}</span></li>`).join('')}</ol>`
          : `<h3>${s.clock ? 'Heat under way' : 'Next heat'}</h3><p>${s.clock ? `${h.name}, ${Math.floor((h.len - h.time) / 60)}:${String(Math.floor((h.len - h.time) % 60)).padStart(2, '0')} left. ${R.story(h)}` : `${h.name} against ${foes[0]}, ${foes[1]} and ${foes[2]}. ${h.through > 1 ? 'The top two reach the final.' : 'The winner takes the stop.'}`}</p>`);
    }
    function render() {
      for (const b of modes.children) b.setAttribute('aria-checked', String(b.dataset.m === mode));
      const camp = mode === 'campaign', free = mode === 'free'; spots.hidden = who.hidden = !free; list.hidden = chaps.hidden = !camp; tour.hidden = mode !== 'tour';
      if (free) { const a = !!cb.solo(); for (const b of who.querySelectorAll('button')) b.setAttribute('aria-checked', String(!!b.dataset.w === a)); const p = who.querySelector('p'); p.hidden = !a; p.textContent = host.classList.contains('touch') ? 'Hold Less gas as you leave a wave to flip it.' : 'Hold Down as you leave a wave to flip it.'; }
      fill(purse, '<b>Shop</b>' + (free ? '' : `<span>${SHELL}${num(career.shells)}</span>`)); purse.setAttribute('aria-label', free ? 'Shop' : `Shop, ${num(career.shells)} shells`);
      { const g = free ? null : career.goal(), id = !free && career.sponsors.on, S = id && career.sponsors.view(id), q = S && S.goals.find(q => !q.done), [a, b] = side.children; side.hidden = free || !g && !S; a.hidden = !g; b.hidden = !S;
        if (g) { fill(a, `<b><span>${g.ready ? 'You can buy' : 'Saving for'} ${g.name}</span><u>${num(g.have)} of ${num(g.price)}</u></b><i><s style="width:${(100 * g.have / g.price).toFixed(0)}%"></s></i>`); a.dataset.to = g.k + '/' + g.id; }
        if (S) fill(b, `<b><span>Riding for ${S.name}</span></b><span>${q ? q.text + (q.now ? '. ' + q.now : '') : 'Contract finished. They still pay extra'}</span>`); }
      { const d = career.daily(); day.hidden = !career.learned; day.disabled = d.done; fill(day, d.done ? `<b>Today</b><i>Done${d.streak > 1 ? `, ${d.streak} days in a row` : ''}. A new challenge tomorrow</i>` : `<b>Today</b><i>${d.text}, ${place(d.spot)}</i><u>${SHELL}${num(d.pay)}</u>`); }
      go.textContent = free ? 'Ready' : !camp ? career.learned ? career.tour.state.clock ? 'Carry on' : 'Start heat' : 'Learn to ride' : at === 'learn' ? 'Start lesson' : about(at).heat ? 'Start heat' : 'Start mission';
      if (camp) { fill(chaps, C.CHAPTERS.map(c => { const ids = inside(c.id), open = career.open(ids[0]), n = ids.filter(over).length; return `<button type="button" role="tab" data-own data-id="${c.id}" aria-selected="${c.id === chap}" aria-disabled="${!open}">${c.name}<small>${!open ? 'Locked' : n + ' of ' + ids.length}</small></button>`; }).join('')); fill(list, inside(chap).map(mission).join('')); }
      else if (!free) fill(tour, tourPage());
    }
    const pick = (e, f) => { const b = e.target.closest('button'); if (!b) return; if (e.detail) b.blur(); if (b.getAttribute('aria-disabled') !== 'true') f(b); };
    modes.addEventListener('click', e => pick(e, b => { if (b.dataset.m !== mode) { api.mode = b.dataset.m; cb.mode(mode); } }));
    list.addEventListener('click', e => pick(e, b => { if (b.dataset.id !== at) { api.mission = b.dataset.id; cb.mission(at); } }));
    tour.addEventListener('click', e => pick(e, b => { drop = drop === b.dataset.id ? '' : b.dataset.id; render(); }));
    chaps.addEventListener('click', e => pick(e, b => { if (b.dataset.id === chap) return; const ids = inside(b.dataset.id); api.mission = ids.find(id => career.open(id) && !over(id)) || ids[0]; cb.mission(at); }));
    who.addEventListener('click', e => pick(e, b => { cb.setSolo(!!b.dataset.w); render(); })); day.addEventListener('click', e => { if (e.detail) day.blur(); if (!day.disabled) cb.today(); });
    purse.addEventListener('click', e => { if (e.detail) purse.blur(); cb.shop(''); }); side.addEventListener('click', e => pick(e, b => cb.shop(b.dataset.to || 'sponsors')));
    tricks.addEventListener('click', e => { if (e.detail) tricks.blur(); cb.book(); }); cups.addEventListener('click', e => { if (e.detail) cups.blur(); cb.cups(); });

    const api = {
      get mode() { return mode; }, set mode(m) { drop = ''; mode = m === 'free' || m === 'tour' ? m : 'campaign'; if (mode === 'campaign') { at = career.next(); chap = about(at).ch; } render(); },
      get mission() { return at; }, set mission(id) { at = career.open(id) ? id : career.next(); chap = about(at).ch; render(); },
      get spot() { return mode === 'tour' ? career.tour.spot : about(at).spot; }, get solo() { return mode === 'campaign' && !!about(at).solo; }, render,
      show(b) { for (const e of [modes, day, who, tricks, cups, name]) e.hidden = !b; purse.hidden = !b; side.hidden = true; if (b) render(); },
    };
    return api;
  }
  F.lobby = { create };
})(typeof window !== 'undefined' ? window : globalThis);
