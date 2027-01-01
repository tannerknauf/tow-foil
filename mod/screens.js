// Homepage button, wipeout card, error card and the home, riders, locker and settings buttons.
(function (root) {
  // Keyed to the r.down strings in physics.js: [headline, tip while towing, tip while riding]
  const SOFT = 'Smaller moves: slide a finger-width, then wait for the board to answer.';
  const TIPS = {
    'Yanked off the rope: ease the throttle on': ['Yanked off the rope', 'Give it gas in short bursts, and don\'t let the rope go slack.'],
    'Whipped off: turn wider': ['Whipped off the rope', 'Steer in short taps, or ease off the gas before you turn.'],
    'Too slow: he sank off the foil': ['Too slow, he sank off the foil', 'Once he is flying, keep him above 10 mph.'],
    'Too fast: he lost control': ['Too fast, he lost control', 'Ease off before 18 mph. Running down a swell takes even less gas.'],
    'Launched off a bump': ['Launched off a bump', 'Ease off as he comes over a crest, so he stays low.'],
    'Dragged through whitewater': ['Dragged through whitewater', 'Steer around the broken white part and tow him over smooth water.'],
    'Breached the foil': [0, '', 'The wing came out of the water and let go. Lean forward sooner, or be past the jump mark on the speed line before you pull up.'],
    'The ski landed sideways': ['The ski landed sideways', 'Let go of the arrow a little before you come down, and it straightens out.', ''],
    'The ski landed upside down': ['The ski landed upside down', 'A flip needs a big jump. Let go of the arrow once it is most of the way round.', ''],
    'The ski landed on its end': ['The ski landed on its end', 'Let go of the arrow once it is most of the way round, and it levels out.', ''],
    'The whitewater rolled the ski': ['The whitewater rolled the ski', 'A flipped ski ends the run. Go round the end of the whitewater, or hit small whitewater straight on and with speed.', ''],
    'The lip landed on you': [0, '', 'Inside a barrel, stay in tight against the face. The edge of the falling water is no place to be.'],
    'Clipped by the lip': [0, '', 'Not enough room for your head. Only big, hollow waves have a barrel you can fit in, and you have to be low on the face.'],
    'The barrel shut on you': [0, '', 'You were too deep. Keep your speed along the wave and stay just behind the falling lip.'],
    'Did not get all the way round': [0, '', 'Leave the water faster, or slide back in the air to tuck up and come round quicker.'],
    'Spun too far': [0, '', 'Slide forward sooner. Stretching out slows the spin so you come down level.'],
    'Landed nose high': [0, '', 'Lean forward in the air to bring the nose down, then land close to level.'],
    'Landed nose first': [0, '', 'You leaned forward too long. Ease back to the middle once the board is close to level.'],
    'Landed off balance': [0, '', 'Land nearly level, mast upright, pointing the way you are going.'],
    'Landed in the whitewater': [0, '', 'Aim jumps along the open face, away from the foam.'],
    'Turned too hard at speed': [0, '', 'Going fast, the foil only takes small turns. Drop to the bottom, let it slow, then lean right over. The ring on the pad shows how far.'],
    'Speed wobble': [0, '', 'Too fast for this foil. Climb the wave to slow down as soon as it starts to shake, or take a smaller wing or a shorter mast.'],
    'Hit the boat': [0, 'Steer away from the support boat before you add gas.', 'Leave more room around the boat.'],
    'Tipped over sideways': [0, 'Straighten the ski sooner. Long, wide turns keep him upright.', 'Slide back to the middle sooner. Halfway out is plenty for most turns.'],
    'Nose went too high': [0, 'Add gas gradually, so the pull never pops his nose up.', 'Slide up a little as soon as the board starts to climb.'],
    'Nose-dived': [0, 'Ease off before you drop down the front of a swell.', 'Slide down a touch before the nose drops, then come back to the middle.'],
    'Came down too hard': [0, 'Take crests slower, so he doesn\'t fly off the back.', 'You got too high first. Lean forward gently on the way up.'],
    'Caught an edge': [0, 'Wait until he is flying before you turn.', 'Get some height before you turn, and ease out if the board nears the water.'],
    'Let go with no wave': [0, '', 'Keep towing until the wave is under him and Wave push is green.'],
    'Touched down and stuck': [0, '', 'The board dropped onto the water and dragged. Slide back a touch as soon as it starts to sink.'],
    'Caught by the whitewater': [0, '', 'Turn along the wave sooner, away from the white part.'],
    'Ran out of water at the beach': ['Rode it to the beach', '', 'All the way to the sand. Turn off the wave earlier to stay in deep water.'],
    'Pulled out clean': [0, '', 'That is how to finish a wave. Do more on the next one before you go.'],
    'Kicked out': [0, '', 'Over the back and done. What happens out there does not count against you.'],
    'Rode it all the way': [0, '', 'That was the whole wave. Try a faster wing from the locker, or go again.'],
    'Ran out of speed': [0, 'Keep the rope tight.', 'Stay on the steep face. If the wave line drops below its mark, pump with Space and turn back to the wave.'],
  };
  function describe(why, wasRide, tip) {
    const e = Object.prototype.hasOwnProperty.call(TIPS, why) ? TIPS[why] : null;
    const P = root.Phys, mph = i => Math.round(P.BAND[i] * P.MPH) + ' mph';
    const t = tip || (e && ((wasRide && e[2]) || e[1])) || (wasRide ? SOFT : 'Gentle on the gas, gentle on the turns.');
    return { head: (e && e[0]) || why || 'Down', tip: P ? t.replace('10 mph', () => mph(0)).replace('18 mph', () => mph(1)) : t };
  }

  const CSS = `
.scr{position:fixed;inset:0;z-index:20;container-type:size;pointer-events:none;color:#fff;font:500 16px/1.35 Archivo,'Helvetica Neue',Arial,sans-serif;font-stretch:88%;-webkit-user-select:none;user-select:none}
.scr *{box-sizing:border-box;margin:0}
.scr [hidden],.scr-blocked>:not(#error-card){display:none!important}
.scr button{pointer-events:auto;font:inherit;font-stretch:inherit;color:inherit;text-shadow:inherit;background:none;border:0;padding:0;cursor:pointer;min-height:44px;min-width:44px;touch-action:manipulation}
.scr button:focus-visible{outline:2px solid #fff;outline-offset:4px}
.scr-row{position:absolute;top:14px;right:22px;display:flex;gap:22px;z-index:2}
.scr .scr-sw{font-weight:600;font-size:16px;white-space:nowrap}
.scr .scr-sw:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:6px}
.scr .scr-home{position:absolute;top:14px;left:22px;width:44px;text-align:left;z-index:2}
.scr .scr-gear{display:flex;align-items:center;justify-content:center;margin-right:-9px}
.scr-home svg,.scr-gear svg{width:25px;height:25px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 1px 3px rgba(4,16,24,.5))}
/* solid, for the one thing to do next */
.scr .scr-go{background:var(--hot,#ff5c2b);color:#fff;text-shadow:none;font-weight:700;font-stretch:112%;border-radius:3px;transition:background .15s}
.scr .scr-go:hover{background:#ff7548}
.scr .scr-go:active{background:#e4491c}
.scr .scr-slow{max-width:430px;margin-top:14px;padding:9px 13px;border-radius:3px;background:var(--glass);font-size:15px;line-height:20px}
#start-screen{position:absolute;left:clamp(18px,4vw,60px);bottom:clamp(20px,5.5cqh,52px);width:min(560px,calc(100% - 36px))}
.scr-spots{display:flex;flex-direction:column;align-items:flex-start}
.scr .scr-spot{display:block;text-align:left;min-height:44px;line-height:1;opacity:.74;transition:opacity .15s}
.scr .scr-spot:hover{opacity:1}
.scr .scr-spot b{display:block;font-stretch:122%;font-weight:700;letter-spacing:-.018em;font-size:clamp(23px,3.1cqw,33px);padding:5px 0;transition:font-size .22s cubic-bezier(.2,.8,.3,1)}
.scr .scr-spot[aria-checked=true]{opacity:1}
.scr .scr-spot[aria-checked=true] b{font-size:clamp(42px,6.4cqw,78px);padding:4px 0 0}
.scr-spot span{display:none}
.scr .scr-spot[aria-checked=true] span{display:block;font-size:clamp(15px,1.5cqw,18px);line-height:1.35;margin:7px 0 14px}
.scr-spot span em{display:block;font-style:normal;opacity:.85}
.scr-spot span i{font-style:normal;font-weight:700;margin-right:12px}
.scr .scr-start{height:58px;padding:0 34px;font-size:22px;margin-top:14px;text-align:left}
.scr .scr-start kbd{margin-left:18px;font:inherit;font-size:15px;font-weight:600;font-stretch:88%;opacity:.85}
.scr-card{position:absolute;left:clamp(18px,4vw,60px);bottom:clamp(20px,5.5cqh,52px);width:min(620px,calc(100% - 36px));animation:scr-rise .28s cubic-bezier(.2,.8,.3,1)}
/* the side he reads on goes dark, so words hold up over foam and sand */
.scr-card::before{content:"";position:fixed;z-index:-1;left:0;top:0;bottom:0;width:min(820px,100%);background:linear-gradient(90deg,rgba(4,22,34,.66),rgba(4,22,34,.50) 45%,transparent);pointer-events:none}@container (max-width:700px){.scr-card::before{background:linear-gradient(to top,rgba(4,22,34,.80),rgba(4,22,34,.52) 60%,transparent)}}
.scr-card h2{font-size:clamp(28px,4.4cqw,52px);line-height:1;font-weight:700;font-stretch:120%;letter-spacing:-.02em;text-wrap:balance;overflow-wrap:anywhere}
.scr-card p{margin-top:12px;font-size:clamp(16px,1.6cqw,19px);max-width:33em;text-wrap:pretty}
.scr-card dl{display:flex;flex-wrap:wrap;gap:4px clamp(16px,2.2cqw,30px);margin-top:14px}.scr-card dl div{display:flex;flex-direction:column-reverse}.scr-card dd{font-size:clamp(22px,2.5cqw,30px);line-height:1.1;font-weight:700;font-stretch:112%;font-variant-numeric:tabular-nums}.scr-card dt{font-size:15px;font-weight:500}.scr-card dl[hidden]{display:none}
.scr-card ul{list-style:none;padding:0;margin-top:14px;font-size:17px;line-height:25px;font-weight:600}.scr-card li span{color:var(--gold);margin-left:10px;white-space:nowrap;font-weight:700}.scr-card li.x{color:var(--ok)}
/* what the judges saw: five bars that fill one after the other, then the score lands */
.scr-judge{display:flex;align-items:flex-end;gap:clamp(18px,2.6cqw,34px);margin-top:14px;font-variant-numeric:tabular-nums}
.scr-judge>b{display:block;min-width:1.5em;font-size:clamp(58px,8.4cqw,104px);line-height:.8;font-weight:700;font-stretch:118%;letter-spacing:-.04em;transform-origin:0 100%;animation:scr-stamp .46s cubic-bezier(.2,.8,.3,1) 1.05s both}
.scr-judge>b small{display:block;margin-top:12px;font-size:17px;line-height:20px;letter-spacing:0;font-weight:600;font-stretch:88%}
.scr-judge.scr-top>b{color:var(--gold)}
.scr-judge ol{display:flex;gap:clamp(10px,1.5cqw,18px);list-style:none;margin:0;padding:0}
.scr-judge li{width:66px;font-size:14px;line-height:18px;font-weight:600}
.scr-judge li i{display:block;position:relative;width:11px;height:62px;margin-bottom:7px;background:rgba(255,255,255,.3)}.scr-judge li i u{position:absolute;inset:0;background:#fff;transform-origin:50% 100%;transform:scaleY(var(--v));animation:scr-fill .42s cubic-bezier(.2,.8,.3,1) calc(.22s + .15s*var(--i)) both}
.scr-judge .scr-low{color:var(--warn)}.scr-judge .scr-low i u{background:var(--hot)}
/* with the score on it, everything else on the card steps back a size */
.scr-card:has(.scr-judge:not([hidden])) h2{font-size:clamp(23px,2.9cqw,36px)}.scr-card .scr-judge:not([hidden])~dl{margin-top:16px}.scr-card .scr-judge:not([hidden])~dl dd{font-size:clamp(17px,1.7cqw,21px)}.scr-card .scr-judge:not([hidden])~dl dt{font-size:14px}.scr-card .scr-judge:not([hidden])~p{font-size:clamp(15px,1.4cqw,17px)}.scr-card .scr-judge:not([hidden])~ul{font-size:16px;line-height:23px;margin-top:12px}
@container (max-height:640px){.scr-judge{margin-top:10px}.scr-judge>b{font-size:56px}.scr-judge>b small{margin-top:8px;font-size:15px;line-height:18px}.scr-judge li i{height:34px;margin-bottom:5px}.scr-card .scr-judge:not([hidden])~dl{margin-top:10px}.scr-card .scr-near{margin-top:9px}.scr-card .scr-judge:not([hidden])~ul,.scr-card .scr-judge:not([hidden])~p{margin-top:8px}.scr-act{margin-top:12px}}
@container (max-width:560px){.scr-judge{gap:14px}.scr-judge>b{font-size:60px;min-width:1.35em}.scr-judge ol{gap:4px}.scr-judge li{width:auto;flex:1 1 0;min-width:44px;font-size:12px;line-height:16px}.scr-judge li i{height:44px}}
@keyframes scr-fill{from{transform:scaleY(0)}}@keyframes scr-stamp{0%{transform:scale(1.5);opacity:0}60%{transform:scale(.97);opacity:1}}
/* the one thing he came closest to */
.scr-card .scr-near{display:grid;grid-template-columns:auto 1fr;align-items:baseline;gap:0 12px;width:max-content;max-width:100%;margin-top:13px;font-size:16px;line-height:21px;font-weight:600}.scr-near b{font-size:20px;font-weight:700;color:var(--gold);white-space:nowrap}
.scr-near i{grid-column:1/-1;height:4px;margin-top:5px;background:rgba(255,255,255,.28)}.scr-near i u{display:block;height:100%;background:var(--gold);transform-origin:0 50%;transform:scaleX(var(--v));animation:scr-reach .6s cubic-bezier(.2,.8,.3,1) 1.3s both}@keyframes scr-reach{from{transform:scaleX(0)}}
.scr-act{display:flex;flex-wrap:wrap;align-items:center;gap:8px 26px;margin-top:18px}
.scr-act .scr-go{padding:0 24px;height:52px;font-size:19px;white-space:nowrap}
.scr-act .scr-go kbd{margin-left:14px;font:inherit;font-size:14px;font-weight:600;font-stretch:88%;opacity:.85}
.scr-act .scr-next{order:-1;padding:0 22px;height:52px;border-radius:3px;background:rgba(4,18,26,.34);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.75);font-weight:700;font-size:19px;font-stretch:112%;white-space:nowrap}.scr-act .scr-next:hover{box-shadow:inset 0 0 0 2.5px #fff}.scr-act .scr-next kbd{margin-left:14px;font:inherit;font-size:14px;font-weight:600;font-stretch:88%;opacity:.85}
.scr-act .scr-go{order:-2}
.scr-act .scr-kit{font-weight:600;font-size:17px;white-space:nowrap;text-decoration:underline;text-decoration-color:rgba(255,255,255,.45);text-underline-offset:6px;text-decoration-thickness:1.5px}
.scr-act .scr-kit:hover{text-decoration-color:#fff}
.scr-cue{position:absolute;left:50%;bottom:30px;transform:translateX(-50%);font-size:clamp(17px,1.9cqw,23px);font-weight:600;font-stretch:100%;white-space:nowrap}
.scr-cue kbd{margin-right:12px;padding:3px 12px 4px;border-radius:3px;background:var(--hot,#ff5c2b);text-shadow:none;font:inherit;font-weight:700}
@media (max-width:640px){.scr-cue{bottom:calc(clamp(64px,17vh,140px) + 118px)}}
.touch .scr-cue{bottom:auto;top:70px;font-size:17px;white-space:normal;text-align:center;width:min(400px,calc(100% - 150px))}.touch .scr-cue kbd,.touch .scr-keys{display:none}
@media (max-width:480px){.touch .scr-cue{top:200px;width:calc(100% - 32px)}}
/* names pinned to things out on the water */
.scr-mark{position:absolute;left:0;top:0;font-size:14px;font-weight:600;line-height:1.1;white-space:nowrap;text-align:center;will-change:transform;text-shadow:0 0 3px rgba(4,20,30,.75),0 1px 10px rgba(4,20,30,.75),0 0 26px rgba(4,20,30,.6)}
.scr-mark b{display:block;font-size:24px;font-stretch:112%;font-weight:700;letter-spacing:-.01em}
.scr-mark::after{content:"";position:absolute;left:50%;top:calc(100% + 3px);width:1px;height:20px;background:rgba(255,255,255,.9)}
.scr-mark.scr-goal b{font-size:16px}
.scr-mark.scr-goal::after{width:0;height:0;margin-left:-7px;top:calc(100% + 5px);background:none;border:7px solid transparent;border-top:11px solid var(--hot,#ff5c2b);border-bottom:0}
.scr-err{bottom:auto;top:30%}
.scr-thumbs{display:none}
@container (max-width:560px){.scr-row{right:16px;gap:14px}.scr .scr-home{left:14px}.scr-act{gap:4px 20px}.scr-act .scr-go{padding:0 20px}}
@container (max-height:430px){#start-screen{bottom:14px}.scr .scr-spot[aria-checked=true] b{font-size:34px}.scr .scr-spot[aria-checked=true] span{margin:4px 0 6px}.scr .scr-spot b{font-size:20px;padding:3px 0}.scr .scr-spot{min-height:36px}.scr .scr-start{height:46px;margin-top:6px;font-size:19px}.scr-card h2{font-size:28px}.scr-card dl{margin-top:8px;gap:2px 22px}.scr-card dd{font-size:20px}.scr-card p{margin-top:6px}.scr-act{margin-top:10px}}
@keyframes scr-rise{from{transform:translateY(18px);opacity:0}}
@media (prefers-reduced-motion:reduce){.scr *,.scr *::after{animation:none!important;transition:none!important}}`;

  const HTML = `
<div class="scr-row" role="group" aria-label="Options">
 <button type="button" class="scr-sw" id="start-riders">Riders</button>
 <button type="button" class="scr-sw" id="start-locker">Locker</button>
 <button type="button" class="scr-sw scr-gear" id="gear" aria-label="Settings" title="Settings"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.4 13.5a7.7 7.7 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.7 7.7 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.7 7.7 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.7 7.7 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.7 7.7 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.7 7.7 0 0 0 2.6-1.5l2.4 1 2-3.4z"/><circle cx="12" cy="12" r="3.1"/></svg></button>
</div>
<button type="button" class="scr-sw scr-home" id="home" aria-label="Home" title="Home (H)" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11.2 12 4l8.5 7.2M6 9.6V19.5h4.4v-5h3.2v5H18V9.6"/></svg></button>
<div id="marks" aria-hidden="true"></div>
<section id="start-screen" aria-label="Home" hidden><div class="scr-spots" role="radiogroup" aria-label="Surf spot"></div><button type="button" class="scr-go scr-start" id="start">Ready<kbd class="scr-keys">Space</kbd></button></section>
<div class="scr-cue" id="cue" role="status" hidden></div>
<div aria-live="polite"><section class="scr-card" id="down-card" hidden>
 <h2 id="down-why"></h2><div class="scr-judge" id="down-judge" hidden></div><dl id="down-ride" hidden></dl><p class="scr-near" id="down-near" hidden></p><ul id="down-got" hidden></ul><p id="down-tip"></p>
 <div class="scr-act"><button type="button" class="scr-next" id="down-next" hidden>Next wave<kbd class="scr-keys">N</kbd></button><button type="button" class="scr-kit" id="down-locker">Locker</button><button type="button" class="scr-kit" id="restart">Start over</button><button type="button" class="scr-kit" id="down-home" hidden>Missions</button><button type="button" class="scr-go" id="pickup">Pick him up<kbd class="scr-keys">Space</kbd></button></div>
</section></div>
<section class="scr-card scr-err" id="error-card" role="alert" hidden>
 <h2>The game stopped</h2><p id="error-msg"></p>
 <div class="scr-act"><span></span><button type="button" class="scr-go" id="reload">Reload</button></div>
</section>`;

  function create(host, cb) {
    cb = cb || {};
    const doc = host.ownerDocument || document, win = doc.defaultView || window;
    const style = doc.createElement('style'); style.textContent = CSS;
    const el = doc.createElement('div'); el.className = 'scr'; el.innerHTML = HTML;
    host.appendChild(style); host.appendChild(el);
    const $ = id => el.querySelector('#' + id);
    // Which wave to ride
    const spots = el.querySelector('.scr-spots'), list = cb.spots || [];
    spots.innerHTML = list.map(s => `<button type="button" class="scr-spot" role="radio" id="spot-${s.id}" data-id="${s.id}"><b>${s.name}</b><span><i>${s.size}</i>${s.note}<em></em></span></button>`).join('');
    const best = (id, text) => { const e = el.querySelector('#spot-' + id + ' em'); if (e) e.textContent = text || ''; };
    const setSpot = id => { for (const b of spots.children) { const on = b.dataset.id === id; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; } };
    const choose = b => { setSpot(b.dataset.id); call('spot', b.dataset.id); };
    spots.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !blocked) { choose(b); if (e.detail) b.blur(); } });
    spots.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const n = spots.children[([...spots.children].indexOf(doc.activeElement) + d + spots.children.length) % spots.children.length]; choose(n); n.focus(); });
    const start = $('start-screen'), down = $('down-card'), err = $('error-card'), home = $('home'), gear = $('gear');
    const kits = [$('start-locker'), $('down-locker')], who = $('start-riders');
    let downAt = 0, blocked = false, wait = 250;
    const call = (name, v) => { if (typeof cb[name] === 'function') cb[name](v); };

    const showStart = () => { hideDown(); start.hidden = false; kits[0].hidden = who.hidden = false; home.hidden = true; };
    const hideStart = () => { start.hidden = true; kits[0].hidden = who.hidden = true; home.hidden = false; };
    const body = doc.body, hideDown = () => { down.hidden = true; body.classList.remove('is-down'); };
    // facts: [[number, what it is]] about the ride just finished
    // o: {head, got: [html lines], only: one button with these words and nothing else to choose, home: show the way back to the missions}
    function showDown(why, wasRide, tip, facts, o) {
      o = o || {}; const got = $('down-got'); got.hidden = !(o.got && o.got.length); got.innerHTML = got.hidden ? '' : o.got.map(h => `<li>${h}</li>`).join(''); $('pickup').firstChild.textContent = o.only || 'Pick him up'; $('restart').hidden = !!(o.only || o.keep); $('down-next').hidden = !!o.only || !o.next; wait = o.only ? 700 : 250; kits[1].hidden = !!(o.bare || o.only); $('down-home').hidden = !o.home || !!o.last; $('down-home').textContent = o.home || '';
      const R = $('down-ride'); R.hidden = !(facts && facts.length); R.innerHTML = R.hidden ? '' : facts.map(f => `<div><dt>${f[1]}</dt><dd>${f[0]}</dd></div>`).join('');
      const J = $('down-judge'), j = o.judge; J.hidden = !j; J.className = 'scr-judge' + (j && j.score >= 6 ? ' scr-top' : ''); J.innerHTML = j ? `<b aria-label="Wave score ${j.score.toFixed(1)}, ${j.word}">${j.score.toFixed(1)}<small>${j.word[0].toUpperCase() + j.word.slice(1)}</small></b><ol aria-label="What the judges look for">${j.parts.map((p, i) => `<li class="${p.low ? 'scr-low' : ''}" style="--i:${i};--v:${Math.max(0.03, Math.min(1, p.v)).toFixed(3)}"><i><u></u></i>${p.name}</li>`).join('')}</ol>` : '';
      // near: {now, text, share}: what he only just missed, and how far he got with it
      const N = $('down-near'), n = o.near; N.hidden = !n; N.innerHTML = n ? `<b>${n.now}</b><span>${n.text}</span>${n.share ? `<i style="--v:${n.share.toFixed(3)}"><u></u></i>` : ''}` : '';
      const d = describe(why, wasRide, tip);
      $('down-why').textContent = o.head || d.head; $('down-tip').textContent = d.tip;
      if (down.hidden) downAt = win.performance.now();
      down.hidden = false; body.classList.add('is-down');
    }
    function showError(msg) {
      hideStart(); hideDown();
      $('error-msg').textContent = String((msg && msg.message) || msg || 'Something went wrong. Reload to try again.');
      err.hidden = false;
    }
    // Each hides its own screen first, so one press can only fire once.
    const begin = () => { if (!start.hidden) { hideStart(); call('start'); } };
    const again = () => { if (!down.hidden) { hideDown(); call('restart'); } };
    const pick = () => { if (!down.hidden) { hideDown(); call('rescue'); } };

    // While the locker is open every screen but the error card is out of sight and its keys are off.
    const setBlocked = b => { blocked = !!b; el.classList.toggle('scr-blocked', blocked); if (!blocked) downAt = win.performance.now(); };

    for (const b of kits) b.addEventListener('click', () => { if (!blocked) call('locker'); });
    who.addEventListener('click', () => { if (!blocked) call('riders'); });
    $('start').addEventListener('click', begin);
    $('restart').addEventListener('click', again); $('down-home').addEventListener('click', () => { if (!down.hidden) { hideDown(); call('home'); } }); $('pickup').addEventListener('click', pick); $('down-next').addEventListener('click', () => { if (!down.hidden) call('next'); });
    $('reload').addEventListener('click', () => win.location.reload());
    gear.addEventListener('click', e => { if (!blocked) { if (e.detail) gear.blur(); call('settings'); } });
    home.addEventListener('click', () => { if (!blocked) { home.blur(); call('home'); } });

    win.addEventListener('keydown', e => {
      if (blocked) return;
      const space = e.code === 'Space' || e.key === ' ', enter = e.key === 'Enter';
      if (!(space || enter) || e.ctrlKey || e.metaKey || e.altKey) return;
      const f = doc.activeElement;
      if (f === gear || f === home || f === $('reload') || f === $('restart') || f === $('down-next') || f === $('down-home') || f === who || kits.includes(f) || f && f.dataset && f.dataset.own !== undefined) { e.stopImmediatePropagation(); return; }   // the focused button handles it
      if (start.hidden && down.hidden) return;                                                          // in play: the game's key
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      if (!start.hidden) begin();
      else if (win.performance.now() - downAt > wait) pick();      // a late "let go" press must not skip the card
    }, true);

    showStart();
    let cueNow = '';
    // One short line at the bottom while driving the ski to him and back out. key: the key to press, if there is one.
    const cue = (text, key) => { const s = (key || '') + '|' + (text || ''); if (s === cueNow) return; cueNow = s; const c = $('cue'); c.hidden = !text; c.innerHTML = ''; if (key) { const k = doc.createElement('kbd'); k.textContent = key; c.appendChild(k); } c.appendChild(doc.createTextNode(text || '')); };
    // Labels pinned to things out on the water. list: [{ id, text, sub, goal, x, y }] in pixels
    const pins = {}; const marks = list => {
      const seen = new Set(); for (const m of list) { seen.add(m.id); let e = pins[m.id]; if (!e) { e = pins[m.id] = doc.createElement('div'); e.className = 'scr-mark' + (m.goal ? ' scr-goal' : ''); $('marks').appendChild(e); } const h = `<b>${m.text}</b>${m.sub || ''}`; if (e.dataset.h !== h) { e.dataset.h = h; e.innerHTML = h; } e.hidden = false; e.style.transform = `translate(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px) translate(-50%,calc(-100% - 24px))`; }
      for (const id in pins) if (!seen.has(id)) pins[id].hidden = true; };
    // through the dark and back: for every jump from one place to another
    const veil = () => { const v = doc.getElementById('veil'); if (!v) return; v.classList.remove('on'); void v.offsetWidth; v.classList.add('on'); };
    const slow = () => { if (start.querySelector('.scr-slow')) return; const p = doc.createElement('p'); p.className = 'scr-slow'; p.textContent = 'Your browser is running this without your graphics card, so it will be slow. Turn on graphics acceleration in the browser\u2019s settings, then restart the browser.'; start.appendChild(p); };
    return { slow, veil, showStart, hideStart, showDown, hideDown, showError, setBlocked, setSpot, cue, marks, best };
  }

  const API = { create, TIPS, describe };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).screens = API;
})(typeof window !== 'undefined' ? window : globalThis);
