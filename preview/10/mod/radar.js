// Small map from above. On the ski: the whole place, with the reef, the break and the beach. On the foil: the wave you are on.
// Travel direction (+z) is up, world -x is right (as seen looking along +z).
(function (root) {
  const phys = () => root.Phys || (typeof module !== 'undefined' ? require('../physics.js') : null);
  const WIDE = 94, AHEAD = 53, BEHIND = 41;                 // metres shown
  // Rows are pinned to the crest and columns to the world, so shapes stay crisp and never shimmer. 24 x 14 x 2 crests = 24 x 28.
  const ROWS = [-18, -12, -8, -5, -2, 0, 1.2, 2.4, 3.6, 5, 7, 10, 14, 18], NR = ROWS.length, NX = 24, DX = 4.1;
  const MAXC = 4, N = NX * NR * MAXC, hgt = new Float32Array(N), sweet = new Float32Array(N), white = new Float32Array(N);
  const S = { R: ROWS, n: 0, x0: 0, dx: DX, cz: [0, 0, 0, 0], hgt, sweet, white }, probe = { w: 0, V: 0 };

  function sample(rx, rz, V, t, zoom) {
    const P = phys(), K = P.W.k; zoom = (zoom || 1) * K; if (S.k !== K) { S.k = K; S.R = ROWS.map(v => v * K); } const DX = S.dx = 4.1 * zoom, WIDE = 90 * zoom, AHEAD = 53 * zoom, BEHIND = 41 * zoom;
    const near = rz - P.parts(rx, rz, t).s;
    S.n = 0; S.x0 = Math.floor((rx - WIDE / 2) / DX) * DX;
    probe.V = Math.max(V || 0, P.W.C);                      // push once he is moving with the wave
    for (let q = -2; q <= 2 && S.n < MAXC; q++) {
      const cz = near + q * P.W.L;
      if (cz + 18 * K < rz - BEHIND || cz - 18 * K > rz + AHEAD) continue;
      for (let i = 0; i < NX; i++) {
        const x = S.x0 + i * DX, broken = P.parts(x, cz, t).inF > 0.01;
        for (let j = 0, o = (S.n * NX + i) * NR; j < NR; j++, o++) {
          const s = S.R[j], z = cz + s, f = white[o] = broken ? P.foam(x, z, t) : 0;
          if (s < 0) { hgt[o] = P.height(x, z, t); sweet[o] = 0; continue; }
          const wa = P.water(x, z, t);
          hgt[o] = wa.h; probe.w = wa.w; sweet[o] = P.push(probe) * (1 - f);
        }
      }
      S.cz[S.n++] = cz;
    }
    return S;
  }

  // Outline of the area where field >= th on crest c, as runs of columns: xs, lo, hi (s below / above), with pointed ends.
  const xs = new Float32Array(NX + 2), lo = new Float32Array(NX + 2), hi = new Float32Array(NX + 2);
  function band(f, c, th, cb) {
    const DX = S.dx, ROWS = S.R; let n = 0, was = false, m0 = 0, s0 = 0, tipA = false;
    for (let i = 0; i < NX; i++) {
      const o = (c * NX + i) * NR, x = S.x0 + i * DX;
      let j = 0; for (let k = 1; k < NR; k++) if (f[o + k] > f[o + j]) j = k;
      const m = f[o + j], s = ROWS[j], is = m >= th;
      if (i && is !== was) {
        const k = (th - m0) / (m - m0); xs[n] = x - DX + k * DX; lo[n] = hi[n] = s0 + (s - s0) * k; n++;
        if (is) tipA = true;
      }
      if (is) {
        let a = j, b = j; while (a > 0 && f[o + a - 1] >= th) a--; while (b < NR - 1 && f[o + b + 1] >= th) b++;
        xs[n] = x;
        lo[n] = a ? ROWS[a] - (ROWS[a] - ROWS[a - 1]) * (f[o + a] - th) / (f[o + a] - f[o + a - 1]) : ROWS[0];
        hi[n] = b < NR - 1 ? ROWS[b] + (ROWS[b + 1] - ROWS[b]) * (f[o + b] - th) / (f[o + b] - f[o + b + 1]) : ROWS[NR - 1];
        n++;
      } else if (was) { cb(n, tipA, true); n = 0; tipA = false; }
      was = is; m0 = m; s0 = s;
    }
    if (n) cb(n, tipA, false);
  }

  // World to map pixels. v = {w, h, k, rx, rz}
  const px = (v, x) => v.w / 2 - (x - v.rx) * v.k;
  const py = (v, z) => v.h * AHEAD / (AHEAD + BEHIND) - (z - v.rz) * v.k;
  const view = (w, h, rx, rz) => ({ w, h, k: w / WIDE, rx, rz });

  const SHADE = [[0.25, 'rgba(255,255,255,.10)'], [0.6, 'rgba(255,255,255,.13)'], [1.2, 'rgba(255,255,255,.16)']];
  const INK = '#06212e', CORAL = '#ff5c2b', SUN = '#ff5c2b', FOAM = '#ffffff';

  function shape(c, x, y, psi, k, pts, fill) {              // pts point up the map; the heading turns them
    c.save(); c.translate(x, y); c.rotate(-psi); c.scale(k, k); c.beginPath();
    for (let i = 0; i < pts.length; i += 2) i ? c.lineTo(pts[i], pts[i + 1]) : c.moveTo(pts[0], pts[1]);
    c.closePath(); c.lineJoin = 'round'; c.fillStyle = fill[0]; c.strokeStyle = fill[1]; c.lineWidth = 3; c.stroke(); c.fill();
    c.restore();
  }
  const clampY = (y, h) => Math.max(3, Math.min(h - 3, y));
  const HULL = [0, -10, 4, -3, 4, 8, -4, 8, -4, -3];
  const SKI = [0, -7, 3.2, -2.5, 3.2, 5, -3.2, 5, -3.2, -2.5], MAN = [0, -6.5, 4.6, 5, 0, 2.6, -4.6, 5];

  // Sand and land beyond the waterline, wherever the map is looking.
  const GREEN = { napali: '#3d6e4a', nazare: '#8d8560', peahi: '#55803c' }, SANDY = { napali: '#ecd6a4', nazare: '#efdcae', peahi: '#8f7a6c' };
  function beach(c, v, at) {
    const P = phys(), id = P.W.id, line = (off, col) => { c.beginPath(); for (let i = 0; i <= 24; i++) { const X = v.w * i / 24, x = v.rx + (v.w / 2 - X) / v.k; const Y = at(P.shoreZ(x) + off); i ? c.lineTo(X, Y) : c.moveTo(X, Y); } c.lineTo(v.w, -9); c.lineTo(0, -9); c.closePath(); c.fillStyle = col; c.fill(); };
    const wide = Math.max(46, 11 / v.k); line(0, SANDY[id]); line(wide, GREEN[id]); return at(P.W.ZS + wide / 2);
  }
  // The whole place at once, for finding your way: open sea, the reef the waves break on, the whitewater, the beach.
  function overview(c, v, g, text) {
    const P = phys(), W = P.W, K = W.k, at = z => v.h / 2 - (z - v.rz) * v.k, X = x => px(v, x), t = g.t, ends = z => { const run = Math.min(z - W.B0, 445 * K) / W.C; return [run * W.PEEL, W.both ? run * W.PEEL2 : Math.min(run * W.PEEL2, 0.8 * W.LIM2)]; };
    c.fillStyle = 'rgba(9,72,98,.72)'; c.fillRect(0, 0, v.w, v.h);
    // the reef: its outer edge is the line the waves break along
    c.beginPath(); const far = 300 * K, a = ends(W.B0 + far); c.moveTo(X(24 * K), at(W.B0 + 6 * K)); c.lineTo(X(0), at(W.B0 - 10 * K)); c.lineTo(X(-a[0]), at(W.B0 + far)); c.lineTo(X(-a[0] * 0.62), at(W.B0 + far + 60 * K)); c.lineTo(X(W.both ? a[1] * 0.62 : 0.8 * W.LIM2), at(W.B0 + far + 60 * K)); if (W.both) c.lineTo(X(a[1]), at(W.B0 + far)); else c.lineTo(X(0.8 * W.LIM2 + 8 * K), at(W.B0 + 90 * K)); c.closePath();
    c.fillStyle = 'rgba(94,214,206,.34)'; c.lineJoin = 'round'; c.fill();
    const seen = [];
    for (let i = Math.floor((v.rz - 0.5 * v.h / v.k - W.C * t) / W.L); ; i++) {
      const z = i * W.L + W.C * t, Y = at(z); if (z > W.ZS || Y < -4) break; const id = P.waveId(z, t), A = P.SIZE[id], big = clamp1((A - 0.55) / 1.1), swell = clamp1(1 - (z - 250 * K) / (90 * K));
      c.lineCap = 'round'; c.beginPath(); c.moveTo(0, Y); c.lineTo(v.w, Y); c.lineWidth = 1 + 1.8 * big; c.strokeStyle = 'rgba(255,255,255,' + (0.16 + 0.20 * big) * (0.35 + 0.65 * swell) + ')'; c.stroke();
      if (z > W.B0) { const e = ends(z), f = P.FAST[id]; c.beginPath(); c.moveTo(X(P.OFF[id] - e[0] * f), Y); c.lineTo(X(P.OFF[id] + e[1] * f), Y); c.lineWidth = (2 + 2.4 * big) * (0.45 + 0.55 * swell); c.strokeStyle = '#fff'; c.stroke(); }
      if (z < W.B0 + 40 * K && Y < v.h - 8) seen.push([Y + 4, A]);
    }
    // where to be when a wave picks him up: just off the outer tip of the reef
    if (g.mode === 'tow' && g.on) { const x = X(0), y = at(-95 * K), q = Math.max(7, 40 * K * v.k), here = Math.hypot(g.rider.x, g.rider.z + 95 * K) < 60 * K; c.beginPath(); c.arc(x, y, q, 0, 7); if (here) { c.fillStyle = 'rgba(255,217,160,.35)'; c.fill(); } c.setLineDash([3.2, 2.6]); c.lineWidth = 3.6; c.strokeStyle = 'rgba(4,24,34,.5)'; c.stroke(); c.lineWidth = 1.8; c.strokeStyle = '#ffd9a0'; c.stroke(); c.setLineDash([]); }
    const mid = beach(c, v, at); c.save(); c.textAlign = 'center'; c.fillStyle = W.id === 'peahi' ? '#fff' : '#5b4318'; c.font = '600 9px Archivo, "Helvetica Neue", Arial, sans-serif'; c.fillText('BEACH', v.w / 2, mid + 3); c.restore();
    for (const [Y, A] of seen) { const R = v.w / 2, dy = Y - 4 - R, x = R - Math.sqrt(Math.max(0, R * R - dy * dy)) + 7; if (Math.abs(dy) < R * 0.9) text(label(A), x, Y); }
    return at;
  }
  const clamp1 = a => a < 0 ? 0 : a > 1 ? 1 : a, label = A => A < 0.76 ? 'S' : A < 1.1 ? 'M' : A < 1.75 ? 'L' : 'XL';

  function draw(c, v, g, push) {
    const r = g.rider, k = g.ski, size = v.w / 130, P = phys(), W = P.W, text = (word, x, y, al) => { c.textAlign = al || 'left'; c.lineWidth = 2.5; c.strokeStyle = 'rgba(4,24,34,.7)'; c.strokeText(word, x, y); c.fillStyle = '#fff'; c.fillText(word, x, y); };
    c.clearRect(0, 0, v.w, v.h); c.font = '600 11px Archivo, "Helvetica Neue", Arial, sans-serif'; c.lineJoin = 'round';
    if (v.all) { const at = overview(c, v, g, text); return marks(c, v, g, at, size, text); }
    sample(v.rx, v.rz, r.V, g.t, v.zoom || 1);
    let q = 0;
    const path = n => {
      c.beginPath();
      for (let i = 0; i < n; i++) { const X = px(v, xs[i]), Y = py(v, S.cz[q] + hi[i]); i ? c.lineTo(X, Y) : c.moveTo(X, Y); }
      for (let i = n - 1; i >= 0; i--) c.lineTo(px(v, xs[i]), py(v, S.cz[q] + lo[i]));
      c.closePath(); c.fill();
    };
    for (q = 0; q < S.n; q++) {
      for (const [th, col] of SHADE) { c.fillStyle = col; band(hgt, q, th, path); }
      c.fillStyle = FOAM; c.globalAlpha = 0.45; band(white, q, 0.22, path);
      c.globalAlpha = 1; band(white, q, 0.5, path);
    }
    // how big each wave is, out at the left edge where it clears the foiler
    for (q = 0; q < S.n; q++) { const Y = py(v, S.cz[q]) + 4, A = P.SIZE[P.waveId(S.cz[q], g.t)]; if (Y > 14 && Y < v.h - 4) { const R = v.w / 2, dy = Y - 4 - R, x = R - Math.sqrt(Math.max(0, R * R - dy * dy)) + 7; if (Math.abs(dy) < R * 0.86) text(label(A), x, Y); } }
    const at = z => py(v, z), top = at(P.shoreZ(r.x)); beach(c, v, at);
    if (top < 6) text(Math.round((P.shoreZ(r.x) - r.z) * 0.3281) * 10 + (v.w < 130 ? ' ft' : ' ft to beach'), v.w / 2, 20, 'center');
    marks(c, v, g, at, size, text);
  }
  // The rim is the clock for letting go: it closes as the wave picks him up. Closed and lit is the moment; nearly closed is not yet.
  function rim(c, v, p, lit) {
    const R = v.w / 2, a = -Math.PI / 2; if (p < 0.03) return; c.save(); c.lineCap = 'butt'; c.lineWidth = 5; c.beginPath(); c.arc(R, R, R - 2.5, 0, 7); c.strokeStyle = 'rgba(4,24,34,.55)'; c.stroke();
    c.beginPath(); c.arc(R, R, R - 2.5, a, a + 2 * Math.PI * p); c.strokeStyle = lit ? CORAL : '#fff'; c.stroke(); c.restore();
  }
  // Boat, ski, rope and foiler. at: where a distance towards the beach falls on the map
  function marks(c, v, g, at, size, text) {
    const r = g.rider, k = g.ski, W = phys().W;
    if (g.boat) { const X = px(v, g.boat.x), Y = at(g.boat.z); if (X > -10 && X < v.w + 10 && Y > -10 && Y < v.h + 10) shape(c, X, Y, g.boat.psi, size * 0.95, HULL, ['#9fb6c0', INK]); }
    const mx = px(v, r.x), my = at(r.z);
    if (isFinite(k.x + k.z + k.psi)) {
      const kx = px(v, k.x), ky = at(k.z);
      if (g.on) {
        c.beginPath(); c.moveTo(kx, ky); c.lineTo(mx, my);
        c.strokeStyle = INK; c.lineWidth = 3.4; c.stroke(); c.strokeStyle = g.pull > 420 ? CORAL : '#fff'; c.lineWidth = 1.6; c.stroke();
      }
      if (g.mode === 'solo') return shape(c, kx, ky, k.psi, size * 0.95, MAN, [INK, '#fff']);      // you are here
      shape(c, kx, ky, k.psi, size * 0.85, SKI, ['#ffffff', INK]);
    }
    if (g.mode === 'rescue') {
      if (g.phase === 'fetch') { const q = 5 + 2 * Math.sin(g.t * 6); c.beginPath(); c.arc(mx, my, (q + 3) * size, 0, 7); c.strokeStyle = SUN; c.lineWidth = 2; c.stroke(); c.beginPath(); c.arc(mx, my, 4 * size, 0, 7); c.fillStyle = CORAL; c.strokeStyle = '#fff'; c.fill(); c.stroke(); }
      else {                                                 // the line he has to be behind before he can be dropped in
        const y = clampY(at(W.B0 - 34 * W.k), v.h); c.setLineDash([3, 4]); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, y); c.lineTo(v.w, y); c.stroke(); c.setLineDash([]);
      }
      return;
    }
    if (g.mode === 'down') { c.beginPath(); c.arc(mx, my, 4 * size, 0, 7); c.fillStyle = CORAL; c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.fill(); c.stroke(); return; }
    shape(c, mx, my, (r.air ? r.air.go : r.psi) || 0, size * 0.88, MAN, [INK, '#fff']);
  }

  const CSS = `.rad-map{position:absolute;right:clamp(16px,2.6vw,38px);bottom:clamp(14px,3.4vh,30px);width:168px;height:168px;border-radius:50%;overflow:hidden;pointer-events:none;box-shadow:0 0 0 1.5px rgba(255,255,255,.75),0 4px 24px rgba(4,16,24,.35);background:rgba(5,30,42,.55)}.rad-map canvas{display:block;width:100%;height:100%}
@media (max-width:600px){.rad-map{width:108px;height:108px;right:16px;bottom:14px}}
.touch .rad-map{width:104px;height:104px;right:14px;top:66px;bottom:auto}
@media (min-width:560px) and (max-height:430px){.touch .rad-map{top:62px;right:18px;width:92px;height:92px}}
@media (max-width:1040px){.is-down .rad-map{visibility:hidden}}`;

  function create(host) {
    const doc = document;
    if (!doc.getElementById('rad-style')) { const s = doc.createElement('style'); s.id = 'rad-style'; s.textContent = CSS; doc.head.appendChild(s); }
    const box = doc.createElement('div'), cv = doc.createElement('canvas'), c = cv.getContext('2d');
    box.className = 'rad-map'; box.setAttribute('aria-hidden', 'true'); box.appendChild(cv); host.appendChild(box);
    const v = view(168, 168, 0, 0); let dpr = 0, stale = true, last = -1e9, shown = true, ring = 0;
    root.addEventListener('resize', () => { stale = true; });
    root.addEventListener('pointerdown', () => { stale = true; });   // first touch moves and shrinks the map
    function fit() {
      dpr = root.devicePixelRatio || 1; stale = false;
      v.w = box.clientWidth || 168; v.h = box.clientHeight || 168; v.k = v.w / WIDE;
      const d = Math.min(3, dpr); cv.width = Math.round(v.w * d); cv.height = Math.round(v.h * d); c.setTransform(cv.width / v.w, 0, 0, cv.height / v.h, 0, 0);
    }
    return {
      update(g, push) {
        const now = performance.now();
        if (!shown || !c || !g || now - last < 64) return;   // 15 a second
        const r = g.rider; if (!r || !isFinite(r.x + r.z + g.t)) return;
        last = now; if (stale || dpr !== (root.devicePixelRatio || 1)) fit();
        const f = g.mode === 'rescue' ? g.ski : r, W = phys().W, K = W.k; v.all = g.mode !== 'ride' && !(g.mode === 'down' && g.wasRide && g.t - g.downT < 1.5);
        if (v.all) {                                         // the whole place, sliding along only when he gets near the edge
          v.k = v.w / (800 * K); const cx = W.both ? 0 : -70 * K, cz = 112 * K, dx = f.x - cx, dz = f.z - cz, d = Math.hypot(dx, dz), room = 345 * K, m = d > room ? (d - room) / d : 0; v.rx = cx + dx * m; v.rz = cz + dz * m;
        } else { v.zoom = 1.35; v.k = v.w / (WIDE * v.zoom * K); v.rx = r.air ? r.air.c[0] : f.x; v.rz = r.air ? r.air.c[2] : f.z; }
        draw(c, v, g, push); { const lit = host.classList.contains('go'), to = lit ? 1 : g.mode === 'tow' && g.up ? Math.min(0.94, Math.max(0, push || 0)) : 0; ring += (to - ring) * (lit ? 1 : 0.25); rim(c, v, ring, lit); }
      },
      setVisible(b) { shown = !!b; box.style.display = shown ? '' : 'none'; last = -1e9; },
    };
  }

  const API = { create, sample, band, view, px, py, draw, ROWS, NX, DX, runs: { xs, lo, hi } };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).radar = API;
})(typeof window !== 'undefined' ? window : globalThis);
