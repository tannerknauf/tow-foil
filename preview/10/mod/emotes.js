// Emotes for the riders page: wave, flex, dab, dance, surf, backflip. pose(id, t, clock) -> {j, grip}, feet at y = 0, facing +z, x to their left.
// Each move only says where hips, chest, hands and feet go; knees and elbows follow. t: seconds since it began.
(function (root) {
  const { sin, cos, PI, min, max, abs, hypot } = Math, home = typeof module !== 'undefined' ? require('./home.js') : root.Foil.home;
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], unit = a => { const l = hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const step = (a, b, v) => { const k = min(1, max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  // Standing easy. P hips, tw turn of hips / chest, tip lean forward / sideways, L R hands measured from the neck, eL eR where elbows point, aL aR ankles, fL fR where toes point, look, spin: a turn backwards about the middle, up: off the ground
  const easy = t => ({ P: [-0.03 + 0.010 * sin(t * 0.6), 0.937, 0], hip: 0, chest: 0.05 * sin(t * 0.37), tip: 0.02, side: 0.02, L: [0.250, -0.572 + 0.004 * sin(t * 1.7), 0.075 + 0.012 * sin(t * 0.8)], R: [-0.262, -0.575, 0.055 + 0.012 * sin(t * 0.7 + 1)], eL: [0.55, -0.1, -1], eR: [-0.55, -0.1, -1], aL: [0.17, 0.085, 0.05], aR: [-0.125, 0.085, -0.02], fL: 0.42, fR: -0.34, look: [0.16 * sin(t * 0.37), -0.02], tilt: 0, grip: 0.14, spin: 0, up: 0 });
  const MOVES = {
    wave: [2.6, (t, c) => { const s = sin(t * 11); return { ...c, side: -0.05, R: [-0.36 + 0.11 * s, 0.20 - 0.03 * abs(s), 0.12], eR: [-1, -0.9, 0.1], look: [-0.05, 0.03], tilt: 0.10, grip: 0 }; }],
    flex: [3.2, (t, c) => { const p = 0.5 - 0.5 * cos(t * 5.2), tw = 0.22 * sin(t * 2.6); return { ...c, chest: tw, hip: -tw * 0.4, tip: -0.04, L: [0.315 - 0.05 * p, 0.10 + 0.07 * p, 0.05], R: [-0.315 + 0.05 * p, 0.10 + 0.07 * p, 0.05], eL: [1, 0.05, -0.1], eR: [-1, 0.05, -0.1], aL: [0.21, 0.085, 0.03], aR: [-0.21, 0.085, 0.03], P: [0, 0.905, 0], look: [tw * 1.8, 0.02], grip: 1 }; }],
    dab: [2.0, (t, c) => { const k = 0.02 * sin(t * 16) * (t < 0.7); return { ...c, side: 0.16, tip: 0.10, chest: 0.18, P: [-0.02, 0.88 + k, 0], L: [0.565, 0.17, 0.10], eL: [0.3, -1, -0.3], R: [0.17, 0.045, 0.25], eR: [-0.7, 0.35, 0.9], aL: [0.23, 0.085, 0.05], aR: [-0.17, 0.085, -0.02], look: [-0.35, -0.75], tilt: 0.12, grip: 0.5 }; }],
    dance: [4.6, (t, c) => { const f = t * 8.2, s = sin(f), q = cos(f / 2) > 0 ? 1 : -1, z = 0.25 * q * min(1, abs(cos(f / 2)) * 3); return { ...c, P: [-0.085 * s, 0.895 - 0.018 * abs(s), 0], hip: 0.14 * s, chest: -0.05 * s, side: -0.07 * s, tip: 0.05, L: [0.30 * s + 0.06, -0.475 + 0.06 * abs(s), z], R: [0.30 * s - 0.06, -0.475 + 0.06 * abs(s), -z], eL: [1, 0, z > 0 ? 0.5 : -0.8], eR: [-1, 0, z < 0 ? 0.5 : -0.8], aL: [0.16, 0.085, 0.02], aR: [-0.16, 0.085, 0.02], fL: 0.3, fR: -0.3, look: [0.05 * s, 0], grip: 0.9 }; }],
    surf: [4.2, (t, c) => { const w = sin(t * 3.1), b = sin(t * 3.1 + 0.7), d = 0.05 * sin(t * 6.2); return { ...c, P: [0.07 + 0.03 * w, 0.72 + d, -0.05], hip: -1.02, chest: -0.72 + 0.26 * b, side: -0.10 - 0.10 * w, tip: 0.30 - 0.6 * d, L: [0.40, -0.27 + 0.10 * w, 0.26 + 0.06 * b], R: [-0.32, -0.31 - 0.12 * w, 0.04 - 0.05 * b], eL: [0.3, -1, -0.4], eR: [-0.4, -1, -0.5], aL: [0.27, 0.085, 0.02], aR: [-0.25, 0.085, -0.02], fL: -1.05, fR: -1.50, look: [0.42 - 0.25 * b, -0.04], tilt: -0.08 * w, grip: 0.1 }; }],
    backflip: [2.3, (t, c) => {
      const a = 0.42, b = 1.28, u = min(1, max(0, (t - a) / (b - a))), air = t > a && t < b, up = air ? 4 * 0.66 * u * (1 - u) : 0, tuck = air ? sin(PI * step(0.05, 0.95, u)) : 0, sq = t <= a ? step(0, 0.30, t) * (1 - step(0.32, a, t)) : t >= b ? (1 - step(b + 0.10, b + 0.50, t)) * step(b - 0.02, b + 0.10, t) : 0, th = t <= a ? step(0.24, a, t) : air ? 1 - u : 0;
      return { ...c, P: [0, 0.925 - 0.27 * sq, -0.05 * sq], tip: 0.55 * sq - 0.10 * th + 0.25 * tuck, side: 0, L: [0.21 + 0.03 * tuck, -0.46 + 0.62 * th * (1 - tuck) + 0.02 * tuck, 0.10 - 0.42 * sq + 0.30 * tuck], R: [-0.21 - 0.03 * tuck, -0.46 + 0.62 * th * (1 - tuck) + 0.02 * tuck, 0.10 - 0.42 * sq + 0.30 * tuck], eL: [1, 0, -0.5], eR: [-1, 0, -0.5], aL: [0.13, 0.085 + 0.50 * tuck, 0.02 + 0.22 * tuck], aR: [-0.13, 0.085 + 0.50 * tuck, 0.02 + 0.22 * tuck], fL: 0.2, fR: -0.2, look: [0, 0.10 * tuck], grip: 0.5, spin: air ? 2 * PI * step(-0.08, 1.04, u) : 0, up };
    }],
  };
  const mixed = (a, b, k) => { const o = {}; for (const n in a) o[n] = Array.isArray(a[n]) ? a[n].map((v, i) => v + (b[n][i] - v) * k) : a[n] + (b[n] - a[n]) * k; o.spin = b.spin; o.up = b.up; return o; };
  function build(c) {
    const lh = [cos(c.hip), 0, -sin(c.hip)], cc = cos(c.chest), sc = sin(c.chest), up = unit([c.side * cc + c.tip * sc, 1, c.tip * cc - c.side * sc]), lc = unit([cc, -c.side * 0.8, -sc]);
    const nk = add(c.P, up, 0.535), at = (h, s) => { const d = add(add([0, 0, 0], h), [0, 0, 0]); return add(nk, d); }, arm = (s, h, e) => { const sh = add(add(nk, lc, 0.185 * s), up, -0.045), el = home.joint(sh, at(h), 0.29, 0.26, e), v = add(at(h), el, -1), wr = add(el, unit(v), 0.26); return [sh, el, wr, add(wr, unit(v), 0.075)]; };
    const [shL, elL, wrL, haL] = arm(1, c.L, c.eL), [shR, elR, wrR, haR] = arm(-1, c.R, c.eR), leg = (s, a, f) => { const h = add(add(c.P, lh, 0.095 * s), [0, -0.012, 0]), fw = [sin(f), 0, cos(f)]; return [h, home.joint(h, a, 0.43, 0.42, add(fw, [0.04 * s, 0, 0])), a, add(a, [fw[0] * 0.185, -0.052, fw[2] * 0.185])]; };
    const [hipL, knL, anL, toeL] = leg(1, c.aL, c.fL), [hipR, knR, anR, toeR] = leg(-1, c.aR, c.fR), hu = unit(add(add(up, lc, -c.tilt * 1.6 + 0), [0, 0.6, 0])), yaw = c.look[0], look = unit([sin(yaw), c.look[1], cos(yaw)]);
    const j = { P: add(c.P, [0, 0.02, 0]), nk: add(nk, [0, 0, -0.012]), hc: add(add(nk, hu, 0.17), [0, 0, 0.012]), hu, look, Lh: lh, Lc: lc, hipL, knL, anL, toeL, hipR, knR, anR, toeR, shL, elL, wrL, haL, shR, elR, wrR, haR };
    if (c.spin || c.up) { const m = add(c.P, [0, 0.12, 0]), s = sin(-c.spin), q = cos(-c.spin), way = v => [v[0], v[1] * q - v[2] * s, v[1] * s + v[2] * q]; for (const n in j) j[n] = ['hu', 'look', 'Lh', 'Lc'].includes(n) ? way(j[n]) : add(add(way(add(j[n], m, -1)), m), [0, c.up, 0]); }
    return j;
  }
  function pose(id, t, clock) {
    let c = easy(clock); const m = MOVES[id];
    if (m && t < m[0]) c = mixed(c, m[1](t, c), step(0, 0.24, t) * (1 - step(m[0] - 0.35, m[0], t)));
    return { j: build(c), grip: c.grip };
  }
  const LIST = [['wave', 'Wave'], ['flex', 'Flex'], ['dab', 'Dab'], ['dance', 'Dance'], ['surf', 'Surf'], ['backflip', 'Backflip']].map(([id, name]) => ({ id, name, len: MOVES[id][0] }));
  const API = { LIST, pose };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).emotes = API;
})(typeof window !== 'undefined' ? window : globalThis);
