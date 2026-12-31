// Keyboard, trackpad and touch input. create(el, cb) returns a live state object: call update(dt, mode) once a frame, then read it.
(function (root) {
  'use strict';
  const JUMP = 150, RAMP = 0.15, TOW_DRAG = 0.35;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), num = (v) => (Number.isFinite(v) ? v : 0);
  const toward = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));
  // lean: half slope near the centre, exactly 0.5 at 0.5 (mellow) and 1 at 1 (hard)
  const leanCurve = (x) => { const a = Math.abs(x); return Math.sign(x) * (a + a * (a - 0.5) * (1 - a)); };
  const fwdCurve = (y) => y * (0.65 + 0.35 * y * y);
  const MOVE = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  };
  const UI = 'button,a,input,select,textarea,label,[data-ui]';

  function create(el, cb) {
    cb = cb || {};
    const doc = el.ownerDocument || root.document, win = (doc && doc.defaultView) || root;
    const held = new Set();
    const off = [];
    let mode = 'tow', modeT = 1, lockT = 0, range = 230, dead = false;
    let x = 0, y = 0;         // finger stick (stored in a full square)
    let lx = null, ly = null, ox = null, oy = null, touch = null;

    const on = (t, type, fn, opt) => { if (t && t.addEventListener) { t.addEventListener(type, fn, opt); off.push(() => t.removeEventListener(type, fn, opt)); } };
    const call = (name) => { if (typeof cb[name] === 'function') cb[name](); };
    const isUI = (e) => !!(e.target && e.target !== el && e.target.closest && e.target.closest(UI));
    const down = (dir) => { for (const k of held) if (MOVE[k] === dir) return 1; return 0; };

    const api = {
      gas: 0, steer: 0, fwd: 0, lean: 0, dot: { x: 0, y: 0 }, locked: false,
      get range() { return range; },
      set range(v) { if (Number.isFinite(v)) range = clamp(v, 60, 800); },
      centre() { x = y = 0; lx = ly = ox = oy = null; api.fwd = api.lean = api.dot.x = api.dot.y = 0; },
      // call only from inside a click or keydown handler
      lock() {
        if (dead || api.locked || !el.requestPointerLock) return;
        try { const p = el.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* refused: cursor fallback */ }
      },
      unlock() {
        try { if (doc.pointerLockElement === el && doc.exitPointerLock) doc.exitPointerLock(); } catch (e) { /* already free */ }
      },
      update(dt, m) {
        dt = clamp(num(dt), 0, 0.1); modeT += dt;
        if (m && m !== mode) {
          mode = m; modeT = 0; api.centre();
          if (touch) { touch.x0 = touch.x; touch.y0 = touch.y; }
          if (m === 'down') api.unlock();            // hand the cursor back so "Go again" can be clicked
          if (el.style) el.style.cursor = m === 'ride' ? 'none' : '';
        }
        // Space before he is up does not let go, so do not keep the cursor either
        if ((mode === 'tow' || mode === 'rescue') && api.locked && (lockT += dt) > 0.5) api.unlock();
        const tow = mode === 'tow' || mode === 'rescue', ride = mode === 'ride';
        let gas = 0, st = 0;
        if (tow) {
          gas = down('up') - down('down'); st = down('right') - down('left');
          if (touch) {
            const full = range * TOW_DRAG, soft = (v) => Math.sign(v) * clamp((Math.abs(v) / full - 0.08) / 0.92, 0, 1);
            st = clamp(st + soft(touch.x - touch.x0), -1, 1); gas = clamp(gas + soft(touch.y0 - touch.y), -1, 1);
          }
        }
        api.gas = gas;
        api.steer = tow ? toward(api.steer, st, dt / RAMP * (st * api.steer < 0 ? 2 : 1)) : 0;
        if (!ride) { api.fwd = api.lean = api.dot.x = api.dot.y = 0; return api; }
        // Round the corners on the way out only, so pushing along one edge never eats the other axis.
        const px = x, py = y;                                    // the arrow keys belong to the ski: they never move the foiler
        const n = Math.max(1, Math.pow(Math.pow(px, 6) + Math.pow(py, 6), 1 / 6));
        api.dot.x = px / n; api.dot.y = py / n;
        api.lean = leanCurve(api.dot.x); api.fwd = fwdCurve(api.dot.y);
        return api;
      },
      dispose() {
        if (dead) return;
        api.unlock(); dead = true; api.locked = false;
        off.forEach((f) => f()); held.clear(); touch = null;
        if (el.style) el.style.touchAction = oldTouch;
      },
    };

    const move = (dx, dy) => {
      dx = num(dx); dy = num(dy);
      if (mode !== 'ride' || Math.abs(dx) > 4 * JUMP || Math.abs(dy) > 4 * JUMP) return;
      x = clamp(x + dx / range, -1, 1); y = clamp(y - dy / range, -1, 1);
    };
    const letGo = () => { held.clear(); touch = null; lx = ly = null; };

    on(win, 'keydown', (e) => {
      const code = MOVE[e.code] || e.code === 'Space' ? e.code : MOVE[e.key] ? e.key : e.key === ' ' ? 'Space' : '';
      if (code === 'Space' || code.startsWith('Arrow')) e.preventDefault();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (MOVE[code]) { held.add(code); return; }
      if (e.repeat) return;
      if (code === 'Space') {
        if (mode === 'tow') { api.lock(); call('release'); }
        else if (mode === 'ride' && modeT > 0.35) call('pump');
        else if (mode === 'down' && modeT > 0.3) call('rescue');   // a late pump press must not skip the fall
        else if (mode === 'rescue' && modeT > 0.4) call('drop');
        return;
      }
      const key = String(e.key || '').toLowerCase();
      if (key === 'r') call('restart');
      else if (key === 'h') call('home');
      else if (key === 'n') call('next');
      else if (key === 'v') call('view');
      else if (key === 'm') call('mute');
      else if (key === 'l') call('assist');
      else if (key === 'p') call('pause');
      else if (key === 'c') api.centre();
      else if (key === '[' || e.code === 'BracketLeft') api.range = range * 0.9;
      else if (key === ']' || e.code === 'BracketRight') api.range = range * 1.1;
    });
    on(win, 'keyup', (e) => {
      if (e.key === 'Meta') { held.clear(); return; } // macOS swallows key-ups while Cmd is down
      for (const k of [e.code, e.key]) held.delete(k);
    });
    on(win, 'blur', letGo);
    on(doc, 'visibilitychange', () => { if (doc.hidden) letGo(); });

    // Mouse and trackpad
    on(win, 'mousemove', (e) => {
      if (api.locked) return move(e.movementX, e.movementY);
      if (lx !== null && mode === 'ride') {      // no pointer lock: near a pane edge the shorter side gets a shorter throw
        if (ox === null) { ox = lx; oy = ly; }
        const w = win.innerWidth, h = win.innerHeight, px = e.clientX - ox, py = e.clientY - oy;
        x = clamp(px / clamp((px < 0 ? ox : w - ox) - 6, 30, range), -1, 1); y = clamp(-py / clamp((py < 0 ? oy : h - oy) - 6, 30, range), -1, 1);
      }
      lx = e.clientX; ly = e.clientY;
    });
    on(doc, 'mouseleave', () => { lx = ly = null; });
    on(doc, 'pointerlockchange', () => { api.locked = doc.pointerLockElement === el; lockT = 0; lx = ly = null; });
    on(doc, 'pointerlockerror', () => { api.locked = doc.pointerLockElement === el; });

    // Click (mouse) and drag (touch, pen)
    const oldTouch = el.style ? el.style.touchAction || '' : '';
    if (el.style) el.style.touchAction = 'none';
    on(el, 'pointerdown', (e) => {
      if (isUI(e)) return;
      if (!e.pointerType || e.pointerType === 'mouse') { if (!e.button && mode === 'ride') { api.centre(); api.lock(); } return; }
      e.preventDefault(); // no emulated mouse events
      if (!touch) touch = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: 0, t: num(e.timeStamp) };
    }, { passive: false });
    on(win, 'pointermove', (e) => {
      if (!touch || e.pointerId !== touch.id) return;
      move(e.clientX - touch.x, e.clientY - touch.y);
      touch.x = e.clientX; touch.y = e.clientY;
      touch.far = Math.max(touch.far, Math.hypot(touch.x - touch.x0, touch.y - touch.y0));
    });
    const end = (e) => {
      if (!touch || e.pointerId !== touch.id) return;
      if (e.type === 'pointerup' && touch.far < 8 && num(e.timeStamp) - touch.t < 220) api.centre(); // a tap is a click
      touch = null;
    };
    on(win, 'pointerup', end); on(win, 'pointercancel', end);
    return api;
  }

  const API = { create, leanCurve, fwdCurve };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).input = API;
})(typeof window !== 'undefined' ? window : globalThis);
