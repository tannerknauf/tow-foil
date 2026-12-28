// Small top-down map: where is the wave? Travel direction (+z) is up, world -x is right (as seen looking along +z).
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

  function draw(c, v, g, push) {
    const r = g.rider, k = g.ski, size = v.w / 130;
    sample(v.rx, v.rz, r.V, g.t, v.zoom || 1);
    c.clearRect(0, 0, v.w, v.h);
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
    const P = phys(), W = P.W, text = (word, x, y, al) => { c.textAlign = al || 'left'; c.lineWidth = 2.5; c.strokeStyle = 'rgba(4,24,34,.7)'; c.strokeText(word, x, y); c.fillStyle = '#fff'; c.fillText(word, x, y); };
    c.font = '600 11px Archivo, "Helvetica Neue", Arial, sans-serif'; c.lineJoin = 'round';
    // how big each wave is, out at the left edge where it clears the foiler
    for (q = 0; q < S.n; q++) { const Y = py(v, S.cz[q]) + 4, A = P.SIZE[P.waveId(S.cz[q], g.t)]; if (Y > 14 && Y < v.h - 4) { const R = v.w / 2, dy = Y - 4 - R, x = R - Math.sqrt(Math.max(0, R * R - dy * dy)) + 7; if (Math.abs(dy) < R * 0.86) text(A < 0.76 ? 'S' : A < 1.1 ? 'M' : A < 1.75 ? 'L' : 'XL', x, Y); } }
    if (g.mode !== 'ride' && g.mode !== 'down') {                            // where the waves break: they peel out from this peak in an A
      const X0 = W.XP * Math.round(r.x / W.XP), Z0 = W.B0 + W.P * Math.round((r.z - 90 * W.k) / W.P), ax = px(v, X0), ay = py(v, Z0), tx = px(v, X0 - 150 * W.k * W.PEEL / W.C), ty = py(v, Z0 + 150 * W.k);
      c.setLineDash([5, 4]); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.moveTo(tx, ty); c.lineTo(ax, ay); if (W.both) c.lineTo(2 * ax - tx, ty); c.stroke(); c.setLineDash([]);
    }
    if (g.boat) { const X = px(v, g.boat.x), Y = py(v, g.boat.z); if (X > -10 && X < v.w + 10 && Y > -10 && Y < v.h + 10) shape(c, X, Y, g.boat.psi, size * 0.95, HULL, ['#9fb6c0', INK]); }
    const mx = px(v, r.x), my = py(v, r.z);
    if (isFinite(k.x + k.z + k.psi)) {
      const kx = px(v, k.x), ky = py(v, k.z);
      if (g.on) {
        c.beginPath(); c.moveTo(kx, ky); c.lineTo(mx, my);
        c.strokeStyle = INK; c.lineWidth = 3.4; c.stroke(); c.strokeStyle = g.pull > 420 ? CORAL : '#fff'; c.lineWidth = 1.6; c.stroke();
      }
      shape(c, kx, ky, k.psi, size * 0.85, SKI, ['#ffffff', INK]);
    }
    if (g.mode === 'rescue') {
      if (g.phase === 'fetch') { const q = 5 + 2 * Math.sin(g.t * 6); c.beginPath(); c.arc(mx, my, (q + 3) * size, 0, 7); c.strokeStyle = SUN; c.lineWidth = 2; c.stroke(); c.beginPath(); c.arc(mx, my, 4 * size, 0, 7); c.fillStyle = CORAL; c.strokeStyle = '#fff'; c.fill(); c.stroke(); }
      else {                                                 // the line he has to be behind before he can be dropped in
        const z0 = W.P * Math.round(r.z / W.P) + W.B0 - 34 * W.k, y = clampY(py(v, z0), v.h); c.setLineDash([3, 4]); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, y); c.lineTo(v.w, y); c.stroke(); c.setLineDash([]);
      }
      return;
    }
    if (g.mode === 'down') { c.beginPath(); c.arc(mx, my, 4 * size, 0, 7); c.fillStyle = CORAL; c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.fill(); c.stroke(); return; }
    shape(c, mx, my, (r.air ? r.air.go : r.psi) || 0, size * 0.88, MAN, [INK, '#fff']);
  }

  const CSS = `.rad-map{position:absolute;right:clamp(16px,2.6vw,38px);bottom:clamp(14px,3.4vh,30px);width:146px;height:146px;border-radius:50%;overflow:hidden;pointer-events:none;box-shadow:0 0 0 1.5px rgba(255,255,255,.75),0 4px 24px rgba(4,16,24,.35);background:rgba(5,30,42,.55)}.rad-map canvas{display:block;width:100%;height:100%}
@media (max-width:600px){.rad-map{width:108px;height:108px;right:16px;bottom:14px}}
.touch .rad-map{width:104px;height:104px;right:14px;top:66px;bottom:auto}
@media (min-width:560px) and (max-height:430px){.touch .rad-map{top:62px;right:18px;width:92px;height:92px}}
@media (max-width:1040px){.is-down .rad-map{visibility:hidden}}`;

  function create(host) {
    const doc = document;
    if (!doc.getElementById('rad-style')) { const s = doc.createElement('style'); s.id = 'rad-style'; s.textContent = CSS; doc.head.appendChild(s); }
    const box = doc.createElement('div'), cv = doc.createElement('canvas'), c = cv.getContext('2d');
    box.className = 'rad-map'; box.setAttribute('aria-hidden', 'true'); box.appendChild(cv); host.appendChild(box);
    const v = view(146, 146, 0, 0); let dpr = 0, stale = true, game = null, zoom = 1, last = -1e9, shown = true;
    root.addEventListener('resize', () => { stale = true; });
    root.addEventListener('pointerdown', () => { stale = true; });   // first touch moves and shrinks the map
    function fit() {
      dpr = root.devicePixelRatio || 1; stale = false;
      v.w = box.clientWidth || 146; v.h = box.clientHeight || 146; v.k = v.w / WIDE;
      const d = Math.min(3, dpr); cv.width = Math.round(v.w * d); cv.height = Math.round(v.h * d); c.setTransform(cv.width / v.w, 0, 0, cv.height / v.h, 0, 0);
    }
    return {
      update(g, push) {
        const now = performance.now();
        if (!shown || !c || !g || now - last < 64) return;   // 15 a second
        const r = g.rider; if (!r || !isFinite(r.x + r.z + g.t)) return;
        last = now; if (stale || dpr !== (root.devicePixelRatio || 1)) fit();
        const to = g.zoom || (g.mode === 'tow' || g.mode === 'rescue' ? 2.4 : 1.35); if (g !== game) { game = g; zoom = to; } zoom += (to - zoom) * 0.09;   // wide while you look for a wave, close once you ride
        v.zoom = zoom; v.k = v.w / (WIDE * zoom * phys().W.k); { const f = g.mode === 'rescue' ? g.ski : r; v.rx = r.air ? r.air.c[0] : f.x; v.rz = r.air ? r.air.c[2] : f.z; } if (g.look0) { v.rx = g.look0[0]; v.rz = g.look0[1]; } draw(c, v, g, push);
      },
      setVisible(b) { shown = !!b; box.style.display = shown ? '' : 'none'; last = -1e9; },
    };
  }

  const API = { create, sample, band, view, px, py, draw, ROWS, NX, DX, runs: { xs, lo, hi } };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).radar = API;
})(typeof window !== 'undefined' ? window : globalThis);
