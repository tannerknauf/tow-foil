// Adaptive quality: picks render scale + detail tier to hold 60 fps, and builds the ocean mesh.
(function (root) {
  'use strict';
  const TIERS = [
    { gridN: 140, particleMax: 400 },
    { gridN: 180, particleMax: 900 },
    { gridN: 220, particleMax: 1600 },
    { gridN: 300, particleMax: 2600 },
  ];
  // Cheapest to richest: [tier, render scale]. Scales are capped to the screen, duplicates dropped. The first is only for computers with no graphics card.
  const LADDER = [[0, 0.6], [0, 0.75], [1, 0.85], [1, 1], [2, 1], [2, 1.25], [2, 1.5], [3, 1.5]], WORK = [0.62, 0.8, 1, 1.15], DECENT = 2, FAST = 3;
  const WIN = 45, EVERY = 15, WARM = 1200, SMOOTH = 14.5, OK30 = 30, CLIMB = 13.5;      // ms

  // Sharpness is only ever changed after timing how long one picture really takes to draw. A slow moment with any other cause (a busy
  // computer, the page loading, another tab) leaves it alone. When `probe` is true, draw the same frame again, time it, and call report(ms).
  // opts: {dpr, software: no graphics card}
  function create(opts) {
    opts = opts || {};
    const dpr = opts.dpr || root.devicePixelRatio || 1, cap = Math.max(1, Math.min(dpr, 1.5));      // with smoothed edges, 1.5 looks the same as 2 here and is 44% fewer pixels
    const L = [];
    for (const [tier, s] of LADDER) { const scale = Math.min(s, cap), p = L[L.length - 1]; if (!p || p.tier !== tier || p.scale !== scale) L.push({ tier, scale, work: scale * scale * WORK[tier], fails: 0, retry: 0 }); }
    const buf = new Float64Array(WIN), srt = new Float64Array(WIN);
    let lv = 5, top = L.length - 1, n = 0, w = 0, tick = 0, clock = 0, why = 'start', next = WARM, hold = 5000, smooth = 0, fixed = false;
    if (lv > top) lv = top;
    const q = { scale: 1, tier: 0, gridN: 0, particleMax: 0, changed: false, median: 1000 / 60, late: 0, cost: 0, probe: false, frame, set, report };
    apply(); return q;

    // 'auto' watches the frame rate. 'fast' does too, but goes no higher than plain full sharpness. 'high' stays at the top
    function set(m) { fixed = m === 'high'; top = m === 'fast' ? Math.min(FAST, L.length - 1) : L.length - 1; for (const l of L) l.fails = l.retry = 0; why = 'start'; next = clock + 400; go(fixed ? top : Math.min(m === 'fast' ? FAST : 5, top)); }
    function apply() { q.tier = L[lv].tier; q.scale = L[lv].scale; q.gridN = TIERS[q.tier].gridN; q.particleMax = TIERS[q.tier].particleMax; }
    function go(to) { if (to === lv && n) return; lv = to; apply(); n = w = tick = smooth = 0; q.changed = q.fresh = true; }
    function guess(c, i) { return c * (0.2 + 0.8 * L[i].work / L[lv].work); }                       // how long the picture would take at another level
    // The sharpest level that keeps 60 a second. If even a decent picture cannot, 30 a second and sharp beats 60 and blurry.
    function best(c) {
      let b = 0; for (let i = 0; i <= top; i++) if (guess(c, i) <= SMOOTH && !(L[i].fails > 1) && clock >= L[i].retry) b = i;
      const d = Math.min(DECENT, top); if (b >= d) return b;
      return guess(c, d) <= OK30 ? d : opts.software && guess(c, 1) > 60 ? 0 : 1;
    }

    function report(c) {
      q.probe = false; q.cost = c; const was = why; why = ''; if (fixed || !(c > 0)) return;
      if (was === 'start') { next = clock + 2500; return go(best(c)); }
      if (was === 'slow') {
        if (c > SMOOTH - 1.5 && lv > 0) { const b = Math.min(best(c), lv - 1); if (b >= 1 || opts.software) { if (b < lv) { L[lv].fails++; L[lv].retry = clock + 45000; } next = clock + 2500; hold = 5000; return go(b); } }
        next = clock + hold; hold = Math.min(40000, hold * 2); return;      // drawing is quick enough: something else is slowing the page, so the picture stays as it is
      }
      if (was === 'climb') { if (guess(c, lv + 1) <= CLIMB) { next = clock + 2500; go(lv + 1); } else { smooth = 0; next = clock + 20000; } }
    }

    function frame(ms) {
      const c = q.changed; q.changed = false;
      if (fixed || !(ms > 0) || ms > 1500) return c;
      clock += ms; if (clock < next && why === 'start') return c;
      if (why) { q.probe = true; return c; }
      buf[w] = ms; w = (w + 1) % WIN; if (n < WIN) n++; smooth += ms;
      if (++tick < EVERY || n < WIN && !(n >= 12 && ms > 60)) return c; tick = 0;
      srt.fill(Infinity); let late = 0; for (let i = 0; i < n; i++) { srt[i] = buf[i]; if (buf[i] > 25) late++; } srt.sort();
      const med = q.median = srt[n >> 1]; q.late = late / n;
      if (med > 20 || q.late > 0.35) { smooth = 0; if (clock >= next) why = 'slow'; }
      else if (med < 18 && q.late < 0.1) { if (smooth > 6000 && clock >= next && lv < top && L[lv + 1].fails < 2 && clock >= L[lv + 1].retry) why = 'climb'; }
      else smooth = 0;
      return c;
    }
  }

  // Ocean mesh. Constant fine spacing for the inner 61% of the cells (40 m), then exponential growth.
  // spacing(u) is continuous and rises monotonically; warp is odd, so the four quadrants match.
  const A = 0.073, U0 = 0.61, K = 12, B = (1 - A) / (Math.exp(K * (1 - U0)) - 1 - K * (1 - U0));
  function warp(u) {
    const a = Math.abs(u), t = K * (a - U0);
    const f = a >= 1 ? 1 : A * a + (t > 0 ? B * (Math.exp(t) - 1 - t) : 0);
    return u < 0 ? -f : f;
  }
  // n = cells per side (made even so a vertex sits at the centre): (n+1)^2 vertices, 2n^2 triangles.
  // The index list runs in square blocks: block k is first..first+count, box x0,z0,x1,z1 (same units as xy). Small blocks
  // let the engine skip what is off screen, and keep neighbouring triangles together so vertices are not worked out twice.
  // step = spacing of the constant core; move the mesh in multiples of step * R so near waves do not swim.
  function makeGrid(n) {
    n = Math.max(2, Math.round((+n || 220) / 2) * 2);
    const m = n + 1, line = new Float32Array(m), xy = new Float32Array(m * m * 2), index = new Uint32Array(n * n * 6);
    for (let i = 0; i < m; i++) line[i] = warp((2 * i - n) / n);
    for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < m; i++) { xy[k++] = line[i]; xy[k++] = line[j]; }
    const blocks = [], B = 20; let k = 0;
    for (let bj = 0; bj < n; bj += B) for (let bi = 0; bi < n; bi += B) {
      const ei = Math.min(n, bi + B), ej = Math.min(n, bj + B), first = k;
      for (let j = bj; j < ej; j++) for (let i = bi; i < ei; i++) {
        const a = j * m + i, b = a + 1, c = a + m, d = c + 1;
        // z then x gives +y. Diagonals alternate so the surface has no grain.
        if ((i + j) & 1) { index[k++] = a; index[k++] = c; index[k++] = b; index[k++] = b; index[k++] = c; index[k++] = d; }
        else { index[k++] = a; index[k++] = c; index[k++] = d; index[k++] = a; index[k++] = d; index[k++] = b; }
      }
      blocks.push({ first, count: k - first, x0: line[bi], z0: line[bj], x1: line[ei], z1: line[ej] });
    }
    return { xy, index, blocks, n, step: warp(2 / n) };
  }

  const API = { create, makeGrid, warp, TIERS, LADDER };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).quality = API;
})(typeof window !== 'undefined' ? window : globalThis);
