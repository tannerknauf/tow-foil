// Adaptive quality: picks render scale + detail tier to hold 60 fps, and builds the ocean mesh.
(function (root) {
  'use strict';
  const TIERS = [
    { gridN: 140, particleMax: 400 },
    { gridN: 180, particleMax: 900 },
    { gridN: 220, particleMax: 1600 },
    { gridN: 300, particleMax: 2600 },
  ];
  // Cheapest to richest: [tier, render scale]. Scales are capped to the screen, duplicates dropped.
  const LADDER = [[0, 0.38], [0, 0.5], [0, 0.75], [1, 0.75], [1, 1], [2, 1], [2, 1.25], [2, 1.5], [3, 1.5]];
  const WIN = 45, EVERY = 15, GAP = 120, WARM = 1000, SETTLE = 12, F60 = 1000 / 60;
  const UP_FIRST = 4000, UP_WAIT = 8000, RETRY = 120000, TRIAL = 4000, MAX_FAILS = 2, MAX_CAPS = 3;

  // opts: {dpr, start (ladder position 0..1)}
  function create(opts) {
    opts = opts || {};
    const HOPELESS = 45, dpr = opts.dpr || root.devicePixelRatio || 1, cap = Math.max(0.5, Math.min(dpr, 1.5));   // with smoothed edges, 1.5 looks the same as 2 here and is 44% fewer pixels
    const L = [];
    for (const [tier, s] of LADDER) {
      const scale = Math.min(s, cap), p = L[L.length - 1];
      if (!p || p.tier !== tier || p.scale !== scale) L.push({ tier, scale, fails: 0, retry: 0, out: false });
    }
    const buf = new Float64Array(WIN), srt = new Float64Array(WIN);
    const startF = opts.start >= 0 && opts.start <= 1 ? opts.start : 0.5;
    let lv = Math.round(startF * (L.length - 1));
    let n = 0, w = 0, tick = 0, settle = 0, clock = 0, bad = 0, goodSince = -1, gaps = 0, wait = UP_FIRST;
    let target = F60, tol = 0.3, climbed = -1e9, caps = 0, falls = 0;
    let run = null; // an unbroken descent {from, med, late, hit levels}: shows when lower quality does not help

    const q = { scale: 1, tier: 0, gridN: 0, particleMax: 0, changed: false, median: F60, late: 0, frame, set };
    let fixed = false;
    apply();
    return q;

    // 'auto' watches the frame rate; 'fast' and 'high' stay put
    function set(m) { fixed = m !== 'auto'; if (fixed) go(m === 'fast' ? Math.min(1, L.length - 1) : L.length - 1); else reset(); }
    function apply() {
      q.tier = L[lv].tier; q.scale = L[lv].scale;
      q.gridN = TIERS[q.tier].gridN; q.particleMax = TIERS[q.tier].particleMax;
    }
    function reset() { n = w = tick = bad = 0; goodSince = -1; settle = SETTLE; }
    function go(to) { lv = to; apply(); reset(); q.changed = true; }

    function frame(ms) {
      if (fixed) { const c = q.changed; q.changed = false; q.fresh = c; return c; }
      q.changed = false;
      if (!(ms > 0) || ms === Infinity) return false;
      const gap = ms > GAP;
      clock += gap && ms >= 1000 ? GAP : ms;
      if (clock < WARM) return false;
      // One long gap is a tab switch or a hitch; six in a row under a second each is a very slow machine.
      if (gap) { gaps = ms < 1000 ? gaps + 1 : 0; if (gaps < 6) { settle = Math.max(settle, 3); return false; } }
      else gaps = 0;
      if (settle > 0) { settle--; return false; }
      buf[w] = ms; w = (w + 1) % WIN; if (n < WIN) n++;
      // Hopeless frame rates need no full window.
      if (gaps >= 6 ? n < 6 : ++tick < EVERY || n < WIN) return false;
      tick = 0; judge();
      return q.changed;
    }

    function judge() {
      srt.fill(Infinity); let late = 0;
      for (let i = 0; i < n; i++) { srt[i] = buf[i]; if (buf[i] > target * 1.5) late++; }
      srt.sort();
      const med = q.median = srt[n >> 1]; late = q.late = late / n;
      // A capped display (battery saver) that sped up again: aim for 60 once more.
      if (target > F60 && med < target * 0.85) { target = F60; reset(); return; }

      const slow = med > target * 1.11;
      if (slow || late > tol) {
        goodSince = -1;
        const severe = med > target * 1.6;
        if (!severe && ++bad < (slow ? 2 : 3)) return;
        if (!run) { run = { from: lv, med, late, hit: [] }; wait = falls++ ? wait * 1.5 : UP_WAIT; }
        if (lv > 0) {
          // Too slow straight after a climb: that level is out for good, and the one below is known to work.
          // Too slow after running well: something else was busy, so allow one more try later.
          const trial = clock - climbed < TRIAL;
          L[lv].fails++; if (trial) L[lv].out = true; L[lv].retry = clock + RETRY; run.hit.push(lv);
          go(med > 70 ? 0 : Math.max(0, lv - (severe && !trial ? 2 : 1)));      // under 14 frames a second: straight to the lightest, no working down
        } else if (caps < MAX_CAPS && run.from > 0 && med < HOPELESS) {      // slower than about 22 a second is never a capped screen, so the quality stays down
          // All the way down and no better: a capped display or a busy processor, not the graphics load.
          // Accept that rate and give the quality back.
          const flat = slow && med > run.med * 0.92 && srt[n * 0.8 | 0] < med * 1.15;
          const spiky = !slow && late > run.late * 0.75;
          if (!flat && !spiky) return;
          caps++;
          if (flat) target = med; else tol = Math.min(0.75, Math.max(late, run.late) + 0.25);
          const to = run.from;
          for (const i of run.hit) { L[i].fails--; L[i].retry = 0; }
          run = null;
          go(to);
        }
        return;
      }
      bad = 0;
      if (med > target * 1.06 || late > Math.max(0.08, tol - 0.25)) { goodSince = -1; return; } // in between: stay put
      run = null;
      if (goodSince < 0) goodSince = clock;
      const up = L[lv + 1];
      if (up && !up.out && up.fails < MAX_FAILS && clock >= up.retry && clock - goodSince >= (med < target * 0.7 ? wait / 2 : wait)) { climbed = clock; go(lv + 1); }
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
