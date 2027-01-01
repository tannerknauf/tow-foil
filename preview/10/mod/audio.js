// Game sound, all synthesized, nothing loaded. create() -> {start, update(g,dt,push,health), home(g,dt,indoors), event(name,how), setMuted(b), muted, setMusic(b), stats}
// world (surf, wind, foil, ski, splashes) -> duck -> head (goes dull under water) \
// screen sounds, heartbeat, music ----------------------------------------------- > master -> limiter -> soft ceiling -> out
// Every layer is built once and only turned up or down. One-shots are counted and capped, and let go of when they end.
(function (root) {
  const P = typeof module !== 'undefined' ? require('../physics.js') : root.Phys;
  const { clamp, step, mix, W } = P;
  const { abs, exp, hypot, max, min, sin, cos, pow, floor, random, PI } = Math;
  const MASTER = 0.5, MAXV = 26, CEIL = 0.86;                       // CEIL: nothing ever leaves louder than this (-1.3 dBFS)
  const num = (v, d) => typeof v === 'number' && isFinite(v) ? v : d;

  // How loud and close the breaking water is, and which side it is on, for a listener at x,z facing psi.
  // Adds up the three nearest crests, so nothing jumps when parts() switches from one wave to the next.
  // tall: how high the loudest of them stands; big[i]: how far each crest has broken, for the boom when one goes
  function surf(x, z, psi, t, out) {
    const side = x > 0 ? -1 : 1;                                    // the break is towards the peak
    let lev = 0, pan = 0, near = 999, tall = 0; const big = out && out.big;
    for (let i = -1; i < 2; i++) {
      const p = P.parts(x, z + i * W.L, t); if (big) { const b = big[i + 1]; b.id = p.id; b.br = p.br; }
      if (p.br < 0.001) continue;
      const dx = max(0, p.d) * side, dz = i * W.L - p.s, d = hypot(dx, dz);
      const l = p.br / (1 + pow(d / (13 * W.k), 1.7)) * (0.7 + 0.35 * min(2, p.H / 4)), pn = (-cos(psi) * dx + sin(psi) * dz) / (d + 6);
      if (big) { const b = big[i + 1]; b.d = d; b.pan = pn; b.H = p.H; b.hol = p.hol; }
      lev += l; tall += l * p.H; near = min(near, d / W.k + 60 * (1 - p.br)); pan += l * pn;
    }
    const o = out || {}; o.tall = lev > 1e-4 ? tall / lev : 0; o.lev = min(lev, 1.3); o.pan = lev > 1e-4 ? clamp(pan / lev, -1, 1) : 0; o.near = near; return o;
  }

  /* ---- loops worked out once at the start: plain hiss, a deep uneven rumble, fine fizz and low bubbles ---- */
  function bake(ctx) {
    const sr = ctx.sampleRate, make = (secs, fill, peak) => {
      const n = floor(sr * secs), b = ctx.createBuffer(2, n, sr);
      for (let c = 0; c < 2; c++) { const a = b.getChannelData(c); fill(a, n, c); if (peak) { let e = 0; for (let i = 0; i < n; i++) e += a[i] * a[i]; const k = peak / Math.sqrt(e / n + 1e-12); for (let i = 0; i < n; i++) a[i] = clamp(a[i] * k, -1, 1); } }
      return b;
    };
    // a bubble rings and dies away; its note climbs a little as it closes. Written round the end of the loop, so there is no seam
    const pops = (a, n, count, f0, f1, tau, climb, top) => { for (let i = 0; i < count; i++) {
      let j = floor(random() * n), f = f0 * pow(f1 / f0, random()), A = top * pow(random(), 3), ph = random() * 6.28; const T = tau * (0.5 + random()) * sr, len = floor(T * 5), k = exp(-1 / T), up = 1 + climb / T; let w = 6.283 * f / sr, on = 0;
      for (let q = 0; q < len; q++) { on = min(1, on + 0.04); a[j] += A * on * sin(ph); ph += w; w *= up; A *= k; if (++j === n) j = 0; }
    } };
    return {
      hiss: make(7, (a, n) => { for (let i = 0; i < n; i++) a[i] = random() * 2 - 1; }),
      deep: make(11, (a, n, c) => {
        const src = new Float32Array(n); for (let i = 0; i < n; i++) src[i] = random() * 2 - 1; let y = 0, z = 0;
        for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { y += (src[i] - y) * 0.03; z += (y - z) * 0.05; a[i] = z; }      // twice round, so the end meets the beginning
        for (let i = 0; i < n; i++) { const u = 6.28318 * i / n; a[i] *= 1 + 0.3 * sin(7 * u + c) + 0.25 * sin(17 * u + 2) + 0.2 * sin(41 * u + 3 * c); }
      }, 0.22),
      fizz: make(5, (a, n) => pops(a, n, 5200, 1400, 6500, 0.0011, 0, 1), 0.12),
      glug: make(9, (a, n) => pops(a, n, 260, 210, 950, 0.014, 0.3, 1), 0.12),
    };
  }

  function build(ctx) {
    const now = ctx.currentTime, n = { ctx, top: ctx.sampleRate * 0.45, nodes: 0 };
    const add = a => { n.nodes++; return a; };
    const gain = (v, to) => { const a = add(ctx.createGain()); a.gain.value = v; if (to) a.connect(to); return a; };
    const filt = (type, f, q, to, db) => { const b = add(ctx.createBiquadFilter()); b.type = type; b.frequency.value = f; b.Q.value = q; if (db !== undefined) b.gain.value = db; b.connect(to); return b; };
    const osc = (type, f, to) => { const o = add(ctx.createOscillator()); if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type); o.frequency.value = f; o.connect(to); o.start(now); return o; };
    const panner = to => { if (!ctx.createStereoPanner) return null; const p = add(ctx.createStereoPanner()); p.connect(to); return p; };
    const shape = (f, to) => { const s = add(ctx.createWaveShaper()), c = new Float32Array(2049); for (let i = 0; i < 2049; i++) c[i] = f(i / 1024 - 1); s.curve = c; s.connect(to); return s; };
    const delay = (secs, to) => { const d = add(ctx.createDelay(1)); d.delayTime.value = secs; d.connect(to); return d; };
    const buf = n.buf = bake(ctx), loop = (b, off, rate, to) => { const s = add(ctx.createBufferSource()); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(now, off); return s; };

    // the way out. The ceiling is straight up to 0.6 and bends over above it, so even a pile-up of sounds rounds off instead of clipping
    const lid = shape(x => { const a = abs(x), K = 0.6, S = CEIL - K; return Math.sign(x) * (a < K ? a : K + S * (1 - exp(-(a - K) / S))); }, ctx.destination);
    const comp = add(ctx.createDynamicsCompressor()); comp.threshold.value = -9; comp.knee.value = 8; comp.ratio.value = 10; comp.attack.value = 0.003; comp.release.value = 0.22; comp.connect(lid);
    n.master = gain(0, filt('highpass', 28, 0.6, filt('highshelf', 6500, 0.7, comp, -4)));
    n.ui = gain(1.45, n.master);
    // a far-off echo for the things that carry: the hooter, a goal, a gull, a big wave going over
    { const wet = gain(0.5, n.master), lp = filt('lowpass', 1500, 0.5, wet), a = delay(0.27, lp), b = delay(0.41, lp), f = gain(0.28); lp.connect(f); f.connect(b); n.far = gain(1, a); n.far.connect(b); }
    n.head = filt('lowpass', 19000, 0.5, n.master); n.duck = gain(1, n.head);
    n.bed = gain(0, n.duck); n.fx = gain(1, n.duck);

    // inside the barrel: two short echoes off the walls that ring into each other, and the note of the hollow itself
    { const out = gain(0, n.bed), hp = filt('highpass', 90, 0.6, out), lp = filt('lowpass', 1150, 0.7, hp), a = delay(0.0173, lp), b = delay(0.0249, lp), f = gain(0.36); lp.connect(f); f.connect(a); f.connect(b); n.tubeG = out; n.tubeIn = gain(1, a); n.tubeIn.connect(b); }
    n.hollowG = gain(0, n.bed); n.hollowF = filt('bandpass', 170, 2.2, n.hollowG); loop(buf.deep, 3, 1.9, n.hollowF);

    // jet ski: four cylinders as one wave shape, driven harder with the throttle, with wet exhaust and pump noise around it
    const re = new Float32Array(29), im = new Float32Array(29); [0, .07, .30, .09, 1, .08, .30, .07, .62, .05, .2, .05, .45, .04, .13, .03, .3, .03, .09, .02, .2, 0, .06, 0, .13, 0, .04, 0, .08].forEach((v, i) => { re[i] = v * cos(i * i * 1.7); im[i] = v * sin(i * i * 1.7); });
    n.engPan = panner(n.bed); n.engG = gain(0, n.engPan || n.bed); n.engG.connect(n.tubeIn);
    n.cut = gain(1, n.engG); n.cutD = gain(0, n.cut.gain); osc('sine', 12.7, n.cutD);         // the rev limiter chopping when the pump spins free
    n.engLP = filt('lowpass', 300, 0.8, n.cut); const pipe = filt('peaking', 330, 1, n.engLP, 5), bent = shape(x => Math.tanh(1.8 * x) * 0.62, pipe);
    n.drive = gain(0.5, bent); n.eng = osc(ctx.createPeriodicWave(re, im), 12, n.drive); { const j = gain(150, n.eng.detune); loop(buf.deep, 1, 0.5, j); }      // no engine holds a perfect note
    n.engN = gain(0.1, n.engLP); { const chop = gain(0.2, n.engN); const am = gain(0.6, chop.gain); n.eng.connect(am); loop(buf.hiss, 0.1, 0.83, chop); }                                          // exhaust breath, chopped by the firing
    n.wetG = gain(0, n.engG); loop(buf.glug, 0.5, 0.8, n.wetG);                                 // burble of the exhaust at the waterline
    n.jetG = gain(0, n.engPan || n.bed); n.jetF = filt('bandpass', 900, 0.7, n.jetG); loop(buf.hiss, 2.2, 0.9, n.jetF);

    // water along the hull or the board, and the hiss of a hard carve
    n.rushG = gain(0, n.bed); n.rushF = filt('bandpass', 700, 0.5, filt('lowpass', 1900, 0.5, n.rushG)); loop(buf.hiss, 0.7, 1, n.rushF);
    n.lapG = gain(0, n.bed); loop(buf.glug, 4, 1, filt('lowpass', 1600, 0.5, n.lapG));
    n.carveG = gain(0, n.bed); n.carveF = filt('bandpass', 2300, 0.8, n.carveG); loop(buf.hiss, 3.1, 0.97, n.carveF);

    // wind: a body and a thin edge, different in each ear
    n.windG = gain(0, n.bed); n.windF = filt('lowpass', 420, 0.8, n.windG); loop(buf.hiss, 5, 0.6, n.windF);
    n.edgeG = gain(0, n.bed); n.edgeF = filt('bandpass', 1100, 1.6, n.edgeG); loop(buf.hiss, 1.9, 1.05, n.edgeF);

    // foil: mostly breath tuned to a note, a little pure tone inside it, and a thin whistle when it is really moving. All of it shakes before a speed wobble
    n.foil = gain(1, n.bed); n.shakeD = gain(0, n.foil.gain); n.shake = osc('sine', 10, n.shakeD);
    n.humG = gain(0, n.foil); n.hum = osc('sine', 250, n.humG); n.octG = gain(0, n.foil); n.oct = osc('sine', 500, n.octG);
    { const j = gain(260, n.hum.detune); j.connect(n.oct.detune); loop(buf.deep, 6, 0.35, j); }
    n.airG = gain(0, n.foil); n.airF = filt('bandpass', 500, 7, n.airG); loop(buf.hiss, 1.3, 0.94, n.airF);
    n.whisG = gain(0, n.foil); n.whisF = filt('bandpass', 1900, 14, n.whisG); loop(buf.hiss, 4.4, 1.02, n.whisF);

    // breaking wave: the weight of it, the roar, the tear of the lip, and foam fizzing
    n.surfPan = panner(n.bed); const so = gain(1, n.surfPan || n.bed); so.connect(n.tubeIn);
    n.deepG = gain(0, n.bed); n.deepF = filt('lowpass', 95, 0.7, n.deepG); loop(buf.deep, 0, 1, n.deepF);      // too low to have a side
    n.roarG = gain(0, so); n.room = filt('peaking', 300, 1, n.roarG, 0); n.roarF = filt('lowpass', 300, 0.4, n.room); loop(buf.hiss, 0.4, 0.71, n.roarF);   // room: a dip at the hum's note
    n.foamG = gain(0, so); n.foamF = filt('bandpass', 2300, 0.5, n.foamG); loop(buf.hiss, 1.7, 1.07, n.foamF);
    n.fizzG = gain(0, so); loop(buf.fizz, 0, 0.9, n.fizzG);

    // music, only ever heard on the dock
    n.musG = gain(0, n.master); n.musF = filt('lowpass', 850, 0.4, n.musG); { const s = gain(0.5, n.musG); n.musEcho = delay(0.62, s); const f = gain(0.4); n.musEcho.connect(f); f.connect(n.musEcho); n.musF.connect(n.musEcho); }
    { const h = [0, 1, .55, .5, .3, .24, .12, .08]; n.brass = ctx.createPeriodicWave(new Float32Array(8), new Float32Array(h)); }
    return n;
  }

  function create() {
    let n = null, muted = false, voices = 0, peakV = 0, made = 0, lastG = null, lastUp = -1, lastDo = -1, bedOn = false, timer = null, music = false;
    let armed = false, skiAir = false, fallV = 0, fellAt = -9, tSlap = 0, tThump = 0, rev = 0, bog = 0, ropeT = 0, tCreak = 0, tTick = 0, tBeat = 0, tCrack = 0, tGull = 0, tBar = 0, bar = 0, tubeWas = false, tubeT = 0, tSpit = 0, under = false, held = 0;
    const tEv = {}, seen = new Map(), S = { big: [{}, {}, {}] }, broke = new Map();

    // glide a parameter to v; bad numbers are dropped, tiny changes skipped
    function to(p, v, lo, hi, tau) {
      if (!p || !isFinite(v)) return; v = clamp(v, lo, hi);
      const old = seen.get(p); if (old !== undefined && abs(v - old) <= 0.004 * abs(old) + 1e-5) return;
      seen.set(p, v); p.setTargetAtTime(v, n.ctx.currentTime, tau);
    }
    const live = () => n && n.ctx.state === 'running', rnd = (a, b) => a + (b - a) * random();

    // One-shot: noise (type = filter type) or a tone, sliding f0 -> f1. o: { q, bus, pan, far: share sent to the echo, wave, hold, low: gives way when a lot is going on }
    function shot(type, f0, f1, peak, att, tau, wait, o) {
      o = o || 0; if (voices >= (o.low ? MAXV - 10 : MAXV)) return;
      const c = n.ctx, t = c.currentTime + 0.005 + (wait || 0), hold = o.hold || 0, end = t + att + hold + 7.5 * tau, g = c.createGain(), all = [g];
      peak = clamp(num(peak, 0), 0, 1.5); f0 = clamp(f0, 25, n.top); f1 = clamp(f1, 25, n.top); att = max(att, 0.002);
      g.gain.value = 0; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.setTargetAtTime(0, t + att + hold, tau);
      let last = g; if (o.pan && c.createStereoPanner) { last = c.createStereoPanner(); last.pan.value = clamp(o.pan, -0.9, 0.9); g.connect(last); all.push(last); }
      last.connect(o.bus || n.fx); if (o.far) { const s = c.createGain(); s.gain.value = o.far; last.connect(s); s.connect(n.far); all.push(s); }
      let s, fp;
      if (type === 'tone') { s = c.createOscillator(); if (o.wave && o.wave !== 'triangle') s.setPeriodicWave(o.wave); else s.type = o.wave || 'sine'; fp = s.frequency; s.connect(g); s.start(t); }
      else {
        s = c.createBufferSource(); s.buffer = n.buf.hiss; s.loop = true;
        const f = c.createBiquadFilter(); f.type = type; f.Q.value = o.q || 0.7; fp = f.frequency; s.connect(f); f.connect(g); all.push(f); s.start(t, random() * 6);
      }
      fp.value = f0; fp.setValueAtTime(f0, t); fp.exponentialRampToValueAtTime(f1, t + att + hold + 3 * tau);
      s.stop(end); voices++; made++; peakV = max(peakV, voices);
      s.onended = () => { voices--; s.disconnect(); for (const a of all) a.disconnect(); };
    }
    // the world steps back for a moment, so what matters is heard
    function duck(to, hold) { const t = n.ctx.currentTime, p = n.duck.gain; if (p.cancelScheduledValues) p.cancelScheduledValues(t); p.setTargetAtTime(to, t, 0.04); p.setTargetAtTime(1, t + 0.08 + hold, 0.35); }

    const wood = (f, a, wait, far) => { const o = { bus: n.ui, far: far || 0 }; shot('tone', f, f, a, 0.004, 0.11, wait, o); shot('tone', f * 3.93, f * 3.9, a * 0.16, 0.002, 0.022, wait, { bus: n.ui, low: true }); };      // a soft wooden bar being struck
    // flat board or hull on water, a: 0..1
    function smack(a, pan) {
      a = clamp(a, 0, 1); const o = { pan };
      shot('bandpass', 900 + 900 * a, 420, 0.25 + 0.6 * a, 0.004, 0.03 + 0.03 * a, 0, { pan, q: 0.8 }); shot('tone', 130 - 25 * a, 52, 0.18 + 0.6 * a, 0.005, 0.05 + 0.06 * a, 0, o);
      if (a > 0.3) shot('lowpass', 1500 + 1500 * a, 300, 0.55 * a, 0.012, 0.10 + 0.12 * a, 0.012, o);
      if (a > 0.45) shot('highpass', 2000, 3200, 0.13 * a, 0.08, 0.16 + 0.2 * a, 0.06, { pan, low: true });      // spray coming back down
    }
    const plop = (k, wait) => { for (let i = 0; i < k; i++) { const f = rnd(330, 800); shot('tone', f, f * 1.6, 0.05, 0.008, 0.022, wait + i * 0.12 + random() * 0.09, { pan: rnd(-0.5, 0.5), low: true }); } };
    // the lip coming down somewhere over there: a crack, then the thump of it, later the further away it is
    function crack(a, pan, d, H) {
      const late = min(0.5, d / 340), far = exp(-d / 55);
      shot('tone', 74, 34, min(1, 0.85 * a), 0.012, 0.16 + 0.02 * H, late, { pan: pan * 0.5 }); shot('lowpass', 500 + 2300 * far, 160, 0.8 * a, 0.008, 0.16, late, { pan, far: 0.35 });
      if (far > 0.25) shot('bandpass', 2100, 900, 0.5 * a * far, 0.003, 0.035, late, { pan, q: 0.6, low: true });
    }
    function gull(a) {
      const pan = rnd(-0.8, 0.8), f = rnd(900, 1120); let t = 0; const k = 2 + floor(random() * 4);
      for (let i = 0; i < k; i++) { const e = a * (1 - 0.13 * i), up = i ? 1 : 1.12; shot('tone', f * 1.42 * up, f * 0.86, e, 0.045, 0.055, t, { pan, far: 0.6, wave: 'triangle', hold: i ? 0.06 : 0.16, low: true }); shot('bandpass', f * 2.9 * up, f * 1.8, e * 0.8, 0.05, 0.05, t, { pan, far: 0.4, q: 9, hold: i ? 0.05 : 0.14, low: true }); t += i ? rnd(0.24, 0.31) : 0.5; }
    }
    const EV = {
      release() { shot('bandpass', 2100, 480, 0.42, 0.012, 0.10, 0, { q: 1 }); shot('tone', 300, 120, 0.2, 0.004, 0.035); shot('bandpass', 500, 900, 0.2, 0.12, 0.18, 0.05, { q: 0.6 }); },      // the handle snaps away, and it goes quiet
      splash(a) {
        a = clamp(num(a, 1), 0.2, 1); smack(0.55 + 0.45 * a); shot('lowpass', 2800, 240, 0.7 * a, 0.02, 0.26, 0.02); shot('highpass', 1900, 3300, 0.16 * a, 0.14, 0.32, 0.1, { low: true }); plop(5, 0.45);
      },
      jump() { shot('bandpass', 480, 1900, 0.32, 0.06, 0.11, 0, { q: 0.8 }); plop(2, 0.12); },
      land(a) { const v = lastDo - fellAt < 0.4 ? fallV : 2.5; smack(num(a, 0.2 + 0.8 * step(0.8, 7, v))); if (v > 5) duck(0.6, 0.12); },      // as hard as he came down
      slam(a) { smack(0.45 + 0.55 * clamp(num(a, 0.5), 0, 1)); },
      pump() { shot('bandpass', 300, 900, 0.22, 0.10, 0.08, 0, { q: 0.9 }); shot('tone', 82, 58, 0.14, 0.03, 0.06); },
      trick(m) { const f = 392 * pow(2, floor(min(9, max(0, num(m, 1) - 1) * 2)) / 6); wood(f, 0.13); wood(f * 1.5, 0.09, 0.06); },                                                                // climbs with the multiplier
      bank() { [392, 494, 587].forEach((f, i) => wood(f, 0.13, i * 0.075, 0.2)); duck(0.72, 0.2); },
      goal() { [392, 494, 587, 784].forEach((f, i) => wood(f, 0.17, i * 0.095, 0.4)); shot('tone', 196, 196, 0.1, 0.05, 0.4, 0.28, { bus: n.ui }); duck(0.55, 0.5); },
      title() { [294, 370, 440, 587, 740, 880].forEach((f, i) => wood(f, 0.17, i * 0.11, 0.5)); [147, 220, 294, 370].forEach(f => shot('tone', f, f, 0.07, 0.3, 0.7, 0.5, { bus: n.ui, wave: 'triangle' })); duck(0.45, 1.4); },
      buy() { wood(587, 0.14); wood(880, 0.14, 0.08, 0.25); shot('highpass', 3000, 2400, 0.03, 0.004, 0.03, 0.08, { bus: n.ui }); },
      // shells dropping into the hand, more of them for more pay, quicker as they go
      shells(k) { k = clamp(floor(num(k, 5)), 2, 11); let t = 0.3; for (let i = 0; i < k; i++) { const f = 1050 + 95 * i + rnd(-30, 30); shot('tone', f, f * 0.985, 0.05, 0.002, 0.028, t, { bus: n.ui }); shot('bandpass', f * 2.1, f * 2, 0.07, 0.002, 0.012, t, { bus: n.ui, q: 4 }); t += 0.1 - 0.0045 * i; } },
      tap() { shot('tone', 520, 470, 0.06, 0.002, 0.018, 0, { bus: n.ui }); shot('bandpass', 1500, 1300, 0.05, 0.002, 0.009, 0, { bus: n.ui, q: 1.5 }); },
      tick() { wood(988, 0.10); },
      horn(k) { for (let i = 0; i < num(k, 1); i++) for (const [f, a] of [[277, 0.13], [349, 0.11], [277.9, 0.07]]) shot('tone', f * 0.985, f, a, 0.045, 0.09, i * 1.25, { bus: n.ui, wave: n.brass, hold: 0.62, far: 0.5 }); duck(0.5, 0.7 + 1.25 * (num(k, 1) - 1)); },      // the hooter that starts and ends a heat
      up() { wood(294, 0.13); wood(440, 0.12, 0.1); },
      warn() { shot('tone', 208, 196, 0.15, 0.014, 0.05, 0, { bus: n.ui, wave: 'triangle' }); shot('tone', 208, 196, 0.15, 0.014, 0.06, 0.16, { bus: n.ui, wave: 'triangle' }); },
      spit(a) { a = num(a, 1); shot('bandpass', 380, 1700, 0.75 * a, 0.10, 0.17, 0, { q: 0.5 }); shot('highpass', 2600, 1500, 0.2 * a, 0.16, 0.34, 0.05); shot('tone', 95, 40, 0.5 * a, 0.03, 0.12); },      // trapped air blown out of the barrel
    };
    const GAP = { warn: 1.5, trick: 0.12, tap: 0.04, tick: 0.2, buy: 0.15, land: 0.18 };

    function start() {                                             // call from a click; later calls just wake it up
      try {
        if (!n) {
          const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return false;
          const ctx = new AC(); try { n = build(ctx); } catch (e) { if (ctx.close) { const q = ctx.close(); if (q && q.catch) q.catch(() => {}); } throw e; }
          tGull = ctx.currentTime + 4; tBar = 0;
          to(n.master.gain, muted ? 0 : MASTER, 0, 1, 0.15);
          // paused game or hidden tab: no updates arrive, so let the beds die away instead of droning on
          timer = setInterval(() => { if (bedOn && n.ctx.currentTime - lastUp > 0.4) quiet(); }, 200); if (timer && timer.unref) timer.unref();
        }
        if (n.ctx.state !== 'running' && n.ctx.resume) { const q = n.ctx.resume(); if (q && q.catch) q.catch(() => {}); }
        return true;
      } catch (e) { n = null; return false; }
    }
    function quiet() { bedOn = false; try { to(n.bed.gain, 0, 0, 1, 0.12); to(n.musG.gain, 0, 0, 1, 0.3); } catch (e) { /* closed */ } }
    // slow wander, -1..1, so no layer sits still
    const sway = (now, a, b) => 0.6 * sin(now * a) + 0.4 * sin(now * b + 1);
    // true at most every 25 ms: ears do not need more, and it halves the work
    function due(now) { lastUp = now; if (!bedOn) { bedOn = true; to(n.bed.gain, 1, 0, 1, 0.1); } if (now - lastDo < 0.025 && now >= lastDo) return 0; const d = lastDo < 0 ? 0.03 : min(0.1, now - lastDo); lastDo = now; return d; }

    // The waves, for anyone listening from x,z. far: how much of the top is lost on the way (0 right there .. 1 across the bay)
    function sea(me, t, now, loud, far, fo, tube, wetHead) {
      const s = surf(num(me.x, 0), num(me.z, 0), num(me.psi, 0), num(t, 0), S), close = exp(-s.near / 14) * (1 - far), size = clamp((s.tall - 1) / 6, 0, 1), surge = 1 + 0.2 * sway(now, 1.1, 1.9), tau = 0.16;      // the break comes in pulses
      to(n.deepG.gain, (s.lev * (0.28 + 1.0 * size) + 0.25 * fo) * surge * loud, 0, 1.3, 0.22); to(n.deepF.frequency, 75 + 60 * close + 40 * size, 40, 300, 0.3);
      to(n.roarG.gain, (0.62 * s.lev * (0.75 + 0.5 * size) + 0.32 * fo) * surge * loud * (1 - 0.35 * tube), 0, 2.4, tau); to(n.roarF.frequency, (260 + 620 * close + 380 * fo) * (1 - 0.4 * far), 80, 3000, 0.2);
      to(n.foamG.gain, wetHead ? 0 : (0.27 * s.lev * close + 0.17 * fo) * surge * loud * (1 - 0.6 * tube), 0, 0.6, tau); to(n.foamF.frequency, 2000 + 500 * sway(now, 0.6, 1.3) - 500 * size, 800, 4000, 0.3);
      to(n.fizzG.gain, wetHead ? 0 : (0.55 * s.lev * close + 0.7 * fo) * loud * (1 - 0.6 * tube), 0, 1, tau);
      if (n.surfPan) to(n.surfPan.pan, s.pan * 0.8 * (1 - 0.7 * fo) * (1 - 0.7 * tube), -0.8, 0.8, 0.2);
      // a wave going over for the first time is one great thump; after that the lip keeps landing further along
      let best = null; for (const b of s.big) {
        const was = broke.get(b.id); broke.set(b.id, b.br); if (b.br < 0.02) continue; if (!best || b.d < best.d) best = b;
        if (was !== undefined && was < 0.5 && b.br >= 0.5 && b.d < 260 * W.k) { const a = loud * (0.3 + 0.7 * clamp(b.H / 6, 0, 1)) / (1 + b.d / (55 * W.k)); if (a > 0.05 && now - tCrack > 0.5) { tCrack = now + 0.6; crack(0.8 * a, b.pan, b.d, b.H); } }
      }
      if (best && now > tCrack && best.d < 90 * W.k) { tCrack = now + rnd(0.7, 1.9); const a = loud * (0.4 + 0.6 * best.hol) * clamp(best.H / 5, 0.15, 1) * (0.35 + 0.65 * random()) / (1 + pow(best.d / (22 * W.k), 1.4)); if (a > 0.04) crack(0.5 * a, best.pan, best.d, best.H); }
      return s;
    }

    function engine(k, now, dt, onSki, towing, d, pan, hush) {
      const V = clamp(num(k.V, 0), 0, 25), thr = clamp(abs(num(k.thr, 0)), 0, 1), air = clamp(num(k.air, 0), 0, 1), dead = k.flip ? 1 : 0, wash = clamp(num(k.wash, 0), 0, 1);
      // revs: the pump loads the engine in the water, and lets go of it in the air
      const load = 0.09 + 0.56 * pow(thr, 0.75) + 0.24 * min(1, V / 15), free = min(1.08, load * 1.15 + 0.42 * thr), want = mix(load, free, air) * (1 - 0.22 * bog) * (1 + 0.035 * wash * sway(now, 23, 31));
      rev += (want - rev) * (1 - exp(-dt / (want > rev ? (air > 0.4 ? 0.07 : 0.16) : 0.26))); bog = max(0, bog - dt / 0.35);
      const near = onSki && !towing ? 1 : 1 / (1 + pow(max(0, d - 2) / 11, 1.7)), dull = onSki ? towing ? 0.52 : 1 : 0.25 + 0.4 * near, lev = (0.13 + 0.15 * thr + 0.05 * min(1, V / 12) + 0.03 * air) * (towing ? 1.25 : 1) * near * hush * (1 - dead), tau = 0.07;
      to(n.eng.frequency, 11.5 + 53 * rev + 0.25 * sway(now, 3.1, 7.3) * (1 - thr), 8, 90, 0.045); to(n.drive.gain, 0.28 + 0.6 * thr + 0.15 * air, 0, 1.4, tau);
      to(n.engG.gain, lev, 0, 1, 0.09); to(n.engLP.frequency, (330 + 1500 * thr * (1 - 0.35 * bog) + 700 * rev + 500 * air * thr) * dull, 90, 3600, tau); to(n.engN.gain, 0.35 + 0.6 * thr + 0.4 * wash, 0, 1.5, tau);
      to(n.cutD.gain, 0.38 * step(0.9, 1.0, rev), 0, 0.45, 0.05); to(n.wetG.gain, (1.5 * (1 - thr) * (1 - step(3, 9, V)) + 0.6 * wash) * (1 - air), 0, 2, 0.15);
      to(n.jetG.gain, (0.015 + 0.10 * thr * min(1, 0.3 + V / 12) + 0.05 * wash) * near * hush * (1 - 0.85 * air) * (1 - dead) * (towing ? 0.7 : 1), 0, 0.4, 0.08); to(n.jetF.frequency, (650 + 45 * V + 500 * thr) * (0.5 + 0.5 * dull), 200, 3000, 0.1);
      if (n.engPan) to(n.engPan.pan, pan, -0.7, 0.7, 0.15);
    }

    function frame(g, push, life) {
      const now = n.ctx.currentTime, k = g.ski, r = g.rider, mode = g.mode, ride = mode === 'ride', down = mode === 'down' || mode === 'rescue';
      const flying = !!(r.air || r.fall); if (flying && ride) { fallV = max(0, -num(r.clrv, 0)); fellAt = now; }      // seen every frame: how fast he is coming down
      const dt = due(now); if (!dt) return;
      if (g !== lastG) { lastG = g; armed = skiAir = tubeWas = false; ropeT = 0; broke.clear(); held = 0; }
      const towing = !!g.on, swim = mode === 'down' && g.wasRide !== false, onSki = towing || mode === 'rescue' || mode === 'solo' || (down && !swim), me = onSki ? k : swim && g.swim ? { x: g.swim[0], z: g.swim[1], psi: r.psi } : r;
      const over = max(0, num(g.over, 0)), hush = ride ? 1 - 0.45 * exp(-over / 1.3) : 1;      // he lets go, and the world comes back slowly
      const kV = clamp(num(k.V, 0), 0, 25), rV = clamp(num(r.V, 0), 0, 22), wet = clamp(num(r.wet, 0), 0, 1), air = clamp(num(k.air, 0), 0, 1), skiUp = !!(k.fly && k.fly.on), up = (ride && flying ? 1 : 0) || (onSki && !towing && (skiUp || air > 0.9) ? 0.8 : 0);

      // held under: the world goes dull and low, and he hears his own heart
      const sunk = mode === 'down' && !!g.held && swim; if (sunk !== under) { under = sunk; if (!sunk && mode === 'down') { shot('highpass', 1300, 2600, 0.2, 0.05, 0.16); plop(4, 0.05); } }
      held += ((sunk ? 1 : 0) - held) * (1 - exp(-dt / 0.12)); to(n.head.frequency, 19000 * pow(330 / 19000, held), 200, 20000, 0.04);
      const hp = clamp(num(life, 1), 0, 1), weak = down && !g.ended ? step(0.62, 0.12, hp) : 0, heart = max(weak, sunk ? 0.45 : 0) * (mode === 'rescue' ? 0.4 : 1);
      if (heart > 0.05 && hp > 0 && now > tBeat) { const gap = mix(0.98, 0.52, weak); tBeat = now + gap; const a = 0.55 * heart; shot('tone', 74, 46, a, 0.012, 0.05, 0, { bus: n.ui }); shot('tone', 62, 40, a * 0.7, 0.012, 0.055, gap * 0.3, { bus: n.ui }); shot('lowpass', 210, 120, a * 0.35, 0.008, 0.03, 0, { bus: n.ui }); }

      // the wave. In the air it drops away under him; in the barrel it is all around
      const fo = clamp(num(onSki ? P.foam(k.x, k.z, g.t) : swim ? P.foam(me.x, me.z, g.t) : r.foam, 0), 0, 1), tube = ride && g.inTube ? 0.55 + 0.45 * clamp(num(g.tubeDeep, 0), 0, 1) : 0;
      const s = sea(me, g.t, now, hush * (1 - 0.5 * up), 0.35 * up, fo * (1 - up), tube, false);
      to(n.tubeG.gain, 0.8 * tube, 0, 1, tube ? 0.12 : 0.3); to(n.hollowG.gain, 1.5 * tube * (1 + 0.25 * sway(now, 2.3, 3.7)), 0, 2, 0.15); to(n.hollowF.frequency, 185 - 50 * tube + 14 * sway(now, 1.3, 2.9), 90, 400, 0.2);
      if (tube) { tubeT = num(g.tubeNow, 0); if (tubeT > 1.6 && g.tubeDeep > 0.45 && now > tSpit) { tSpit = now + rnd(3.5, 6); EV.spit(0.55); } }
      else if (tubeWas && ride && tubeT > 0.7) { tSpit = now + 3; EV.spit(0.6 + 0.4 * min(1, tubeT / 3)); } tubeWas = !!tube;

      // wind: with speed, with height above the sea, and all there is in the air
      const v = onSki ? kV : swim ? 0 : rV, high = clamp((num(me.y, 0) - 1) / 9, 0, 1), blow = clamp(v / 14, 0, 1.5), gust = 1 + 0.22 * sway(now, 0.47, 1.23);
      to(n.windG.gain, (0.05 + 0.34 * blow * blow + 0.10 * high + 0.32 * up) * gust * (1 - 0.6 * tube) * (down && !onSki ? 0.6 : 1), 0, 1.2, up ? 0.12 : 0.25); to(n.windF.frequency, 260 + 420 * blow + 260 * up + 120 * high, 150, 1600, 0.25);
      to(n.edgeG.gain, (0.05 * blow * blow * blow + 0.07 * up * min(1, 0.4 + blow)) * gust * (1 - 0.6 * tube), 0, 0.3, 0.2); to(n.edgeF.frequency, 700 + 520 * blow + 260 * up + 110 * sway(now, 0.8, 1.7), 400, 2400, 0.25);

      // jet ski
      const dx = num(k.x - me.x, 50), dz = num(k.z - me.z, 50), d = towing ? num(g.rope && g.rope.d, 11) : onSki ? 0 : hypot(dx, dz), ps = num(me.psi, 0);
      engine(k, now, dt, onSki, towing, d, onSki ? 0 : 0.7 * (-cos(ps) * dx + sin(ps) * dz) / (d + 5), onSki ? 1 : ride ? 0.35 + 0.65 * exp(-over / 1.2) : 0.7);

      // water: only what is touching it makes a noise
      const q = min(1.6, (v / 8) * (v / 8)), hull = onSki ? (towing ? 0.13 : 0.2) * q * (1 - air) + (towing ? 0.13 * wet * min(1, rV / 5) : 0) : swim ? 0 : 0.42 * q * wet * (flying ? 0 : 1);
      to(n.rushG.gain, hull * hush, 0, 0.9, flying ? 0.03 : 0.08); to(n.rushF.frequency, 380 + 75 * v, 200, 2000, 0.15);
      to(n.lapG.gain, swim ? 0.5 + 0.7 * held : onSki ? 0.45 * (1 - step(1, 5, kV)) : 0, 0, 1.4, 0.2);
      const lean = clamp((abs(num(r.ph, 0)) - 0.28) / 0.5, 0, 1), carve = ride && !flying ? 0.11 * lean * clamp((rV - 4) / 5, 0, 1) + 0.12 * clamp(num(r.skid, 0) * 2, 0, 1) : onSki && !towing && !skiUp ? 0.09 * clamp(abs(num(k.rate, 0)) * kV / 11, 0, 1) * (1 - air) : 0;
      to(n.carveG.gain, carve, 0, 0.3, 0.08); to(n.carveF.frequency, 1700 + 60 * rV, 900, 3500, 0.15);

      // foil: steady = safe depth, breathy = the wing is nearly out of the water, shaking = too fast
      const dep = num(r.dep, 0.8), breath = 1 - step(0.03, 0.21, dep), wing = !down && !flying && mode !== 'solo' ? step(2.6, 5, rV) * (1 - step(0.1, 0.9, wet)) * (towing ? 0.3 : 1 - 0.4 * exp(-over / 1.5)) : 0;
      const hf = 230 * pow(max(rV, 2) / 8.7, 1.1), fast = clamp(rV / 8.7, 0.4, 1.7), vw = num(P.F && P.F.VWOB, 11.2), drive = clamp(num(push, 0), 0, 1.3), warn = ride ? clamp(max(0.35 * step(0.9 * vw, 1.05 * vw, rV), num(r.wb, 0) * 1.1), 0, 1) : 0, body = (1 + 0.14 * sway(now, 0.7, 0.43)) * (0.75 + 0.25 * clamp(num(r.load, 1), 0.4, 1.8)), ht = flying ? 0.03 : 0.07;
      to(n.hum.frequency, hf, 60, 900, 0.07); to(n.oct.frequency, hf * 2, 60, 1800, 0.07); to(n.airF.frequency, hf * 2, 60, 2600, 0.07); to(n.whisF.frequency, 1150 + 95 * rV + 40 * sway(now, 1.7, 2.9), 900, 2900, 0.12);
      to(n.humG.gain, 0.034 * body * (1 + 0.5 * s.lev) * wing * (1 - 0.88 * breath), 0, 0.2, ht); to(n.octG.gain, wing * (0.006 + 0.010 * drive) * body * (1 - breath), 0, 0.1, ht);
      to(n.airG.gain, wing * (0.30 * fast * fast + 0.6 * breath), 0, 1.4, ht); to(n.whisG.gain, wing * 0.34 * step(7.5, 14, rV) * (1 - breath) * (1 + 0.3 * sway(now, 0.9, 2.1)), 0, 0.6, 0.12);
      to(n.shakeD.gain, 0.6 * warn, 0, 0.65, 0.08); to(n.shake.frequency, 8 + 6 * warn, 5, 16, 0.1); to(n.room.frequency, hf, 60, 1200, 0.1); to(n.room.gain, -7 * wing, -10, 0, 0.2);

      // rope: ticks as it comes tight, creaks while it is worked hard
      if (towing) {
        const T = num(g.rope && g.rope.T, 0); ropeT += (T - ropeT) * (1 - exp(-dt / 0.12));
        if (T > 140 && ropeT < 70 && now > tTick) { tTick = now + 1.2; const a = 0.4 + 0.6 * clamp(T / 900, 0, 1); shot('bandpass', 2300, 1500, 0.22 * a, 0.002, 0.012, 0, { q: 1.5 }); shot('tone', 210, 150, 0.16 * a, 0.003, 0.05); }
        if (ropeT > 260 && now > tCreak) { const a = clamp((ropeT - 260) / 700, 0, 1); tCreak = now + rnd(0.5, 1.5) * (1.5 - a); const f = rnd(300, 460); for (let i = 0; i < 4; i++) shot('bandpass', f * (1 + 0.09 * i), f * (1.05 + 0.09 * i), (0.22 + 0.4 * a) * (1 - 0.12 * i), 0.004, 0.012, i * rnd(0.022, 0.04), { q: 11, low: true }); }
      }

      // touch-downs of the board: armed once clear of the water, fired as it gets wet again. A real landing from the air has its own sound
      if (wet < 0.05) armed = !down; else if (armed && wet > 0.25) { armed = false; if (!down && !flying && now - tSlap > 0.16 && now - fellAt > 0.3) { tSlap = now; smack(clamp(0.12 + 0.22 * abs(num(r.clrv, 0)), 0.12, 0.7) * (onSki ? 0.4 : 1)); } }
      if (air > 0.6) skiAir = true; else if (skiAir && air < 0.1) { skiAir = false; bog = 1; if (onSki && now - tThump > 0.25) { tThump = now; shot('tone', 98, 44, 0.42, 0.006, 0.075); shot('lowpass', 1300, 280, 0.42, 0.008, 0.09); } }
    }

    // The dock: the same waves, a long way off, water under the boards, a breeze, a gull now and then
    function dock(g, indoors) {
      const now = n.ctx.currentTime, dt = due(now); if (!dt) return; const r = g && g.rider || { x: -118 * W.k, z: 34 * W.k, psi: 2.4 }; lastG = null; if (under) under = false; held = 0; rev = 0.09;
      const soft = indoors ? 0.5 : 1; to(n.head.frequency, indoors ? 2600 : 19000, 200, 20000, 0.4);
      sea(r, num(g && g.t, now), now, 0.5 * soft, 0.7, 0, 0, false);
      const wave = 0.5 + 0.5 * sin(now * 0.45 + 0.8 * sin(now * 0.11));                             // the swell on a beach somewhere, in and out
      to(n.foamG.gain, (0.008 + 0.02 * wave * wave) * soft, 0, 1, 0.4); to(n.windG.gain, 0.05 * (1 + 0.5 * sway(now, 0.31, 0.77)) * soft, 0, 1, 0.5); to(n.windF.frequency, 340 + 90 * sway(now, 0.23, 0.6), 100, 1000, 0.6);
      to(n.lapG.gain, (0.15 + 0.11 * sway(now, 0.8, 1.27)) * soft, 0, 1, 0.3);
      for (const p of ['tubeG', 'hollowG', 'edgeG', 'engG', 'jetG', 'rushG', 'carveG', 'humG', 'octG', 'airG', 'whisG']) to(n[p].gain, 0, 0, 1, 0.15);
      if (now > tGull) { tGull = now + rnd(14, 38); if (!indoors) gull(rnd(0.022, 0.05)); }
      to(n.musG.gain, music ? 0.55 : 0, 0, 1, music ? 1.2 : 0.4); if (music) tune(now);
    }
    // Slow soft chords and a few loose notes over them, never quite the same twice
    const CH = [[147, 220, 277.2, 329.6], [123.5, 185, 220, 293.7], [98, 196, 246.9, 293.7], [110, 164.8, 246.9, 277.2]], SC = [440, 493.9, 587.3, 659.3, 740, 880];
    function tune(now) {
      if (now < tBar) return; const c = CH[bar++ % 4], len = 8; tBar = max(now, tBar) + len; if (tBar < now + 1) tBar = now + len;
      c.forEach((f, i) => shot('tone', f, f, [0.085, 0.06, 0.045, 0.04][i], 2.6, 1.5, i * 0.12, { bus: n.musF, wave: 'triangle', hold: 3.6, pan: [0, -0.4, 0.4, 0.1][i] }));
      let last = floor(random() * 6); for (let i = 0; i < 4; i++) if (random() < 0.6) { last = clamp(last + floor(rnd(-2, 3)), 0, 5); shot('tone', SC[last], SC[last], rnd(0.03, 0.055), 0.012, 0.55, 1 + i * 1.75 + rnd(-0.05, 0.1), { bus: n.musF, pan: rnd(-0.5, 0.5) }); }
    }

    return {
      start,
      update(g, dt, push, life) { if (!live() || !g || !g.ski || !g.rider) return; try { to(n.musG.gain, 0, 0, 1, 0.5); frame(g, push === undefined ? P.push(g.rider) : push, life); } catch (e) { /* sound must never stop the game */ } },
      home(g, dt, indoors) { if (!live()) return; try { dock(g, !!indoors); } catch (e) { /* the same */ } },
      event(name, how) {
        if (!live() || !Object.prototype.hasOwnProperty.call(EV, name)) return;
        const t = n.ctx.currentTime; if (t - num(tEv[name], -9) < (GAP[name] || 0.3)) return; tEv[name] = t;      // safe to call every frame
        try { EV[name](how); } catch (e) { /* ignore */ }
      },
      setMuted(b) { muted = !!b; if (n) try { to(n.master.gain, muted ? 0 : MASTER, 0, 1, 0.04); } catch (e) { /* ignore */ } },
      get muted() { return muted; }, setMusic(b) { music = !!b; }, get stats() { return { fixed: n ? n.nodes : 0, voices, peak: peakV, made }; },
    };
  }

  const API = { create, surf };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).audio = API;
})(typeof window !== 'undefined' ? window : globalThis);
