// Game sound, all synthesised. create() -> {start, update(g,dt,push), event(name), setMuted(b), muted}
// sources -> bed (beds fade if update() stops) / fx (one-shots) -> master 0.35 -> compressor -> out
(function (root) {
  const P = typeof module !== 'undefined' ? require('../physics.js') : root.Phys;
  const { clamp, step, W } = P;
  const { abs, exp, hypot, max, min, sin, cos, pow } = Math;
  const MASTER = 0.35;
  const num = (v, d) => typeof v === 'number' && isFinite(v) ? v : d;
  const mod = (a, n) => a - n * Math.floor(a / n);

  // How loud and close the breaking water is, and which side it is on, for a listener at x,z facing psi.
  // Adds up the three nearest crests, so nothing jumps when parts() switches from one wave to the next.
  function surf(x, z, psi, t) {
    const side = x > 0 ? -1 : 1;  // the break is towards the peak
    let lev = 0, pan = 0, near = 999;
    for (let i = -1; i < 2; i++) {
      const p = P.parts(x, z + i * W.L, t);
      if (p.br < 0.001) continue;
      const dx = max(0, p.d) * side, dz = i * W.L - p.s, d = hypot(dx, dz);
      const l = p.br / (1 + pow(d / (13 * W.k), 1.7)) * (0.7 + 0.35 * min(2, p.H / 4));
      lev += l; near = min(near, d / W.k + 60 * (1 - p.br));
      pan += l * (-cos(psi) * dx + sin(psi) * dz) / (d + 6);
    }
    return { lev: min(lev, 1.3), pan: lev > 1e-4 ? clamp(pan / lev, -1, 1) : 0, near };
  }

  function build(ctx) {
    const now = ctx.currentTime, top = ctx.sampleRate * 0.45;
    const n = { ctx, top };
    const gain = (v, to) => { const a = ctx.createGain(); a.gain.value = v; a.connect(to); return a; };
    const filt = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
    const osc = (type, f, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(now); return o; };
    const panner = to => { if (!ctx.createStereoPanner) return null; const p = ctx.createStereoPanner(); p.connect(to); return p; };

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 10; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.2;
    comp.connect(ctx.destination);
    n.master = gain(0, comp); n.bed = gain(0, n.master); n.fx = gain(1, n.master);

    // one shared noise loop, long enough that the repeat is not heard; each layer reads it at its own offset and rate
    const len = Math.floor(ctx.sampleRate * 7), buf = n.noise = ctx.createBuffer(1, len, ctx.sampleRate), a = buf.getChannelData(0);
    for (let i = 0; i < len; i++) a[i] = Math.random() * 2 - 1;
    const hiss = (off, rate, to) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(now, off); };

    // jet ski
    n.engPan = panner(n.bed); n.engG = gain(0, n.engPan || n.bed);
    n.engLP = filt('lowpass', 300, 1.2, n.engG);
    const saws = gain(0.5, n.engLP);                               // the second saw is quieter, so the pair throbs but never cancels
    n.saw1 = osc('sawtooth', 55, saws); n.saw2 = osc('sawtooth', 55.7, gain(0.2, saws));
    n.engN = gain(0.1, n.engLP); hiss(0.1, 0.83, n.engN);
    // water rushing past
    n.rushG = gain(0, n.bed); n.rushF = filt('bandpass', 700, 0.5, filt('lowpass', 1700, 0.5, n.rushG)); hiss(0.7, 1, n.rushF);
    // foil: a sine with a soft octave, plus breath tuned to the same note
    n.humG = gain(0, n.bed); n.hum = osc('sine', 250, n.humG);
    n.octG = gain(0, n.bed); n.oct = osc('sine', 500, n.octG);
    const vib = gain(1, n.hum.detune); vib.connect(n.oct.detune);     // cents: a faint vibrato on a slow drift, shared so the two never beat
    osc('sine', 4.3, gain(4, vib)); osc('sine', 0.13, gain(9, vib)); osc('sine', 0.31, gain(5, vib));
    n.airG = gain(0, n.bed); n.airF = filt('bandpass', 500, 3, n.airG); hiss(1.3, 0.94, n.airF);
    // breaking wave: rumble + hiss
    n.surfPan = panner(n.bed); const so = n.surfPan || n.bed;
    n.roarG = gain(0, so); n.duck = filt('peaking', 300, 1, n.roarG); n.roarF = filt('lowpass', 300, 0.4, n.duck); hiss(0.4, 0.71, n.roarF);   // duck: a dip at the hum's note
    n.foamG = gain(0, so); n.foamF = filt('bandpass', 2600, 0.5, n.foamG); hiss(1.7, 1.07, n.foamF);
    return n;
  }

  function create() {
    let n = null, muted = false, voices = 0, lastG = null, lastUp = -1, bedOn = false, timer = null;
    let armed = false, skiAir = false, tSlap = 0, tThump = 0;
    const tEv = {}, seen = new Map();

    // glide a parameter to v; bad numbers are dropped, tiny changes skipped
    function to(p, v, lo, hi, tau) {
      if (!p || !isFinite(v)) return;
      v = clamp(v, lo, hi);
      const old = seen.get(p);
      if (old !== undefined && abs(v - old) <= 0.002 * abs(old) + 1e-6) return;
      seen.set(p, v); p.setTargetAtTime(v, n.ctx.currentTime, tau);
    }
    const live = () => n && n.ctx.state === 'running';

    // one-shot: noise (type = filter type) or tone (type = 'tone') sliding f0 -> f1
    function shot(type, f0, f1, peak, att, tau, wait, q) {
      if (voices > 14) return;
      const c = n.ctx, t = c.currentTime + 0.005 + (wait || 0), end = t + att + 7 * tau, g = c.createGain();
      peak = clamp(num(peak, 0), 0, 1.5); f0 = clamp(f0, 25, n.top); f1 = clamp(f1, 25, n.top);
      g.gain.value = 0; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.setTargetAtTime(0, t + att, tau);
      g.connect(n.fx);
      let s, f = null, fp;
      if (type === 'tone') { s = c.createOscillator(); s.type = 'sine'; fp = s.frequency; s.connect(g); s.start(t); }
      else {
        s = c.createBufferSource(); s.buffer = n.noise; s.loop = true;
        f = c.createBiquadFilter(); f.type = type; f.Q.value = q || 0.7; fp = f.frequency;
        s.connect(f); f.connect(g); s.start(t, Math.random() * 1.9);
      }
      fp.value = f0; fp.setValueAtTime(f0, t); fp.exponentialRampToValueAtTime(f1, t + att + 3 * tau);
      s.stop(end); voices++;
      s.onended = () => { voices--; s.disconnect(); if (f) f.disconnect(); g.disconnect(); };
    }
    const slap = a => {                                            // flat board on water: a crack and a low knock
      shot('bandpass', 1500, 500, 0.75 * a, 0.006, 0.035, 0, 0.8);
      shot('tone', 150, 65, 0.5 * a, 0.005, 0.045);
    };
    const EV = {
      release() { shot('bandpass', 1900, 420, 0.5, 0.03, 0.13, 0, 1.1); shot('tone', 420, 180, 0.12, 0.004, 0.03); },
      splash() {
        shot('lowpass', 2600, 260, 0.82, 0.012, 0.22); shot('tone', 120, 42, 0.5, 0.008, 0.09);
        shot('highpass', 2200, 3800, 0.28, 0.12, 0.3, 0.08);
        for (let i = 0; i < 4; i++) { const f = 380 + Math.random() * 500; shot('tone', f, f * 1.7, 0.07, 0.01, 0.025, 0.4 + i * 0.13 + Math.random() * 0.08); }
      },
      jump() { shot('bandpass', 500, 2200, 0.5, 0.05, 0.12, 0, 0.8); shot('tone', 150, 320, 0.14, 0.02, 0.06); },
      land() { shot('lowpass', 1500, 260, 0.8, 0.006, 0.14); shot('tone', 95, 48, 0.4, 0.006, 0.07); },
      pump() { shot('bandpass', 420, 1300, 0.3, 0.09, 0.07, 0, 0.9); shot('tone', 95, 60, 0.16, 0.01, 0.05); },
      trick(m) { const f = 392 * Math.pow(2, Math.min(10, Math.max(0, (m || 1) - 1) * 1.6) / 12); shot('tone', f, f * 1.005, 0.13, 0.006, 0.07); shot('tone', f * 1.5, f * 1.5, 0.09, 0.006, 0.10, 0.05); },      // climbs with the multiplier
      bank() { for (let i = 0; i < 3; i++) shot('tone', [392, 494, 587][i], [392, 494, 587][i], 0.13, 0.008, 0.09, i * 0.07); },
      goal() { for (let i = 0; i < 4; i++) shot('tone', [392, 494, 587, 784][i], [392, 494, 587, 784][i], 0.15, 0.01, 0.16, i * 0.09); },
      buy() { shot('tone', 660, 660, 0.12, 0.004, 0.05); shot('tone', 990, 990, 0.12, 0.004, 0.12, 0.07); },
      tick() { shot('tone', 1250, 1240, 0.10, 0.002, 0.05); },
      horn(n) { for (let k = 0; k < (n || 1); k++) for (const [f, a] of [[311, 0.16], [392, 0.14], [622, 0.07], [784, 0.05], [1176, 0.03]]) shot('tone', f, f * 0.993, a, 0.05, 0.28, k * 1.5); },      // the hooter that starts and ends a heat
      up() { shot('tone', 294, 296, 0.16, 0.05, 0.16); shot('tone', 440, 443, 0.14, 0.05, 0.22, 0.11); },
      warn() { shot('tone', 233, 220, 0.24, 0.012, 0.05); shot('tone', 233, 220, 0.24, 0.012, 0.05, 0.16); },
    };

    function start() {                                             // call from a click; later calls just wake it up
      try {
        if (!n) {
          const AC = root.AudioContext || root.webkitAudioContext;
          if (!AC) return false;
          const ctx = new AC();
          try { n = build(ctx); } catch (e) { if (ctx.close) { const q = ctx.close(); if (q && q.catch) q.catch(() => {}); } throw e; }
          to(n.master.gain, muted ? 0 : MASTER, 0, 1, 0.15);
          // paused game or hidden tab: no updates arrive, so let the beds die away instead of droning on
          timer = setInterval(() => { if (bedOn && Date.now() - lastUp > 400) { bedOn = false; try { to(n.bed.gain, 0, 0, 1, 0.12); } catch (e) { /* closed */ } } }, 200);
          if (timer && timer.unref) timer.unref();
        }
        if (n.ctx.state !== 'running' && n.ctx.resume) { const q = n.ctx.resume(); if (q && q.catch) q.catch(() => {}); }
        return true;
      } catch (e) { n = null; return false; }
    }

    function frame(g, push) {
      const k = g.ski, r = g.rider, now = n.ctx.currentTime, ride = g.mode === 'ride', down = g.mode === 'down' || g.mode === 'rescue';
      const onSki = !!g.on || g.mode === 'rescue' || g.mode === 'solo' || (down && !g.wasRide), me = onSki ? k : r;
      const over = max(0, num(g.over, 0)), hush = onSki ? 1 : 1 - 0.55 * exp(-over / 1.4);   // the world comes back slowly
      const kV = clamp(num(k.V, 0), 0, 25), rV = clamp(num(r.V, 0), 0, 20), wet = clamp(num(r.wet, 0), 0, 1);
      lastUp = Date.now(); bedOn = true; to(n.bed.gain, 1, 0, 1, 0.08);
      if (g !== lastG) { lastG = g; armed = skiAir = false; }
      const sway = (a, b) => 0.6 * sin(now * a) + 0.4 * sin(now * b + 1);  // slow wander, -1..1, so no layer sits still

      // engine: revs jump when the pump sucks air
      const thr = clamp(num(k.thr, 0), 0, 1), air = clamp(num(k.air, 0), 0, 1), flare = air * (0.12 + 0.5 * thr);
      const f = (46 + 74 * thr + 5.2 * min(kV, 14)) * (1 + flare) * (1 + 0.012 * sway(0.9, 2.3)), ft = air > 0.05 ? 0.05 : 0.11;
      to(n.saw1.frequency, f, 25, 400, ft); to(n.saw2.frequency, f * 1.008 + 0.3, 25, 400, ft);
      let lev = 0.44 + 1.7 * min(thr, 0.3) + 0.1 * flare, dull = 1, ep = 0;
      if (!onSki) {
        const dx = num(k.x - r.x, 50), dz = num(k.z - r.z, 50), d = hypot(dx, dz), near = 1 / (1 + pow(d / 9, 1.6));
        lev *= near * (0.12 + 0.88 * exp(-over / 0.5)); dull = 0.3 + 0.7 * near;
        ep = (-cos(r.psi) * dx + sin(r.psi) * dz) / (d + 4);
      }
      to(n.engG.gain, lev, 0, 1.1, onSki ? 0.09 : 0.16);
      to(n.engLP.frequency, (260 + 1500 * thr + 42 * kV + 900 * flare) * dull, 80, 4000, 0.09);
      to(n.engN.gain, 0.12 + 0.35 * thr + 0.3 * flare, 0, 1, 0.09);
      if (n.engPan) to(n.engPan.pan, ep * 0.7, -0.7, 0.7, 0.15);

      // water rush: the ski hull is loud, a flying foil almost silent
      const v = onSki ? kV : rV, q = min(1.6, (v / 8) * (v / 8));
      const rush = onSki ? 0.3 * q * (1 - 0.6 * air) : down ? 0 : q * (0.075 + 0.4 * wet);
      to(n.rushG.gain, (rush + (ride ? 0.32 * clamp((abs(num(r.ph, 0)) - 0.3) / 0.45, 0, 1) * clamp((num(r.V, 0) - 4) / 5, 0, 1) : 0)) * hush, 0, 1.2, 0.12); to(n.rushF.frequency, 380 + 75 * v, 200, 2000, 0.15);

      // how near the break is; the hum lifts with it, and is given room in it, so the balance cue is never buried
      const s = surf(num(me.x, 0), num(me.z, 0), num(me.psi, 0), num(g.t, 0));
      // foil hum: steady note = safe depth, breathy = wing nearly out of the water
      const dep = num(r.dep, 0.8), breath = 1 - step(0.03, 0.21, dep), fly = 1 - step(0.1, 0.9, wet);
      const sing = down ? 0 : step(2.6, 5, rV) * fly * (ride ? 1 - 0.5 * exp(-over / 1.5) : 0.3), hf = 300 * pow(max(rV, 2) / 8.7, 1.15);  // D4 at cruising speed
      const drive = clamp(num(push, 0), 0, 1.3);                   // wave push brings in the octave
      const ht = down ? 0.05 : 0.07;
      to(n.hum.frequency, hf, 60, 1200, 0.06); to(n.oct.frequency, hf * 2, 60, 2400, 0.06); to(n.airF.frequency, hf * 2.2, 60, 4000, 0.06);
      const fast = clamp(rV / 8.7, 0.5, 1.6), body = (1 + 0.16 * sway(0.7, 0.43)) * (0.75 + 0.25 * clamp(num(r.load, 1), 0.4, 1.8));
      to(n.duck.frequency, hf, 60, 1200, 0.1); to(n.duck.gain, -10 * sing, -10, 0, 0.2);
      to(n.humG.gain, 0.07 * body * (1 + 0.6 * s.lev) * sing * (1 - 0.88 * breath), 0, 0.3, ht);
      to(n.octG.gain, sing * (0.010 + 0.014 * drive) * (1 + 0.35 * sway(0.29, 0.53)) * (1 - breath), 0, 0.15, ht);
      to(n.airG.gain, sing * (0.09 * fast * fast + 0.75 * breath), 0, 2, ht);

      // breaking wave
      const fo = clamp(num(onSki ? P.foam(k.x, k.z, g.t) : r.foam, 0), 0, 1), close = exp(-s.near / 14);
      const under = down && !onSki && g.t - num(g.downT, -9) < 0.8;  // head under for a moment
      const surge = 1 + 0.2 * sway(1.1, 1.9);                     // the break comes in pulses
      to(n.roarG.gain, (1.9 * s.lev + 0.6 * fo) * surge * hush, 0, 4, 0.18);
      to(n.roarF.frequency, under ? 170 : 240 + 520 * close + 350 * fo, 80, 3000, under ? 0.05 : 0.2);
      to(n.foamG.gain, under ? 0 : (0.45 * s.lev * close + 0.25 * fo) * surge * hush, 0, 1, under ? 0.05 : 0.15);
      if (n.surfPan) to(n.surfPan.pan, s.pan * 0.75 * (1 - 0.7 * fo), -0.75, 0.75, 0.2);

      // touch-downs: armed once clear of the water, fired as it gets wet again
      if (wet < 0.05) armed = !down;
      else if (armed && wet > 0.25) {
        armed = false;
        if (!down && now - tSlap > 0.14) { tSlap = now; slap(clamp(0.25 + 0.45 * abs(num(r.clrv, 0)), 0.25, 1) * (onSki ? 0.3 : 1)); }
      }
      if (air > 0.6) skiAir = true;
      else if (skiAir && air < 0.1) {
        skiAir = false;
        if (onSki && now - tThump > 0.25) { tThump = now; shot('tone', 105, 45, 0.6, 0.006, 0.07); shot('lowpass', 1300, 300, 0.6, 0.008, 0.09); }
      }
    }

    return {
      start,
      update(g, dt, push) {
        if (!live() || !g || !g.ski || !g.rider) return;
        try { frame(g, push === undefined ? P.push(g.rider) : push); } catch (e) { /* sound must never stop the game */ }
      },
      event(name, how) {
        if (!live() || !Object.prototype.hasOwnProperty.call(EV, name)) return;
        const t = n.ctx.currentTime;                                // safe to call every frame
        if (t - num(tEv[name], -9) < (name === 'warn' ? 0.7 : 0.3)) return;
        tEv[name] = t;
        try { EV[name](how); } catch (e) { /* ignore */ }
      },
      setMuted(b) { muted = !!b; if (n) try { to(n.master.gain, muted ? 0 : MASTER, 0, 1, 0.04); } catch (e) { /* ignore */ } },
      get muted() { return muted; },
    };
  }

  const API = { create, surf };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).audio = API;
})(typeof window !== 'undefined' ? window : globalThis);
