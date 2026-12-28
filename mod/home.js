// Homepage: the surfer standing on a dock with his board, next to the jet ski.
// dock() -> mesh; stand(o) -> limbs/balls of him standing easy, facing +z, feet at y = 0, board in his right hand.
(function (root) {
  const { sin, cos, PI, sqrt, max, min } = Math;
  const INK = [0.106, 0.169, 0.2], INK2 = [0.15, 0.225, 0.262], SKIN = [0.788, 0.553, 0.388], SKIN2 = [0.72, 0.48, 0.33], HAIR = [0.36, 0.22, 0.12];
  // where things stand on the deck: right (as seen by the camera), depth away from it, turn
  const SPOT = { surfer: [-1.15, -0.55, 0.14], board: [-1.78, -0.5], ski: [1.0, 0.35, -0.86] };

  function dock() {
    const p = [], c = [];
    const tri = (a, b, d, col) => { p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) c.push(...col); };
    const quad = (a, b, d, e, col) => { tri(a, b, d, col); tri(a, d, e, col); };
    const box = (x0, x1, y0, y1, z0, z1, col) => {
      const v = (x, y, z) => [x, y, z];
      quad(v(x0, y1, z0), v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), col); quad(v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1), col);
      quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), col); quad(v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), v(x1, y0, z0), col);
      quad(v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), v(x1, y0, z1), col); quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), col);
    };
    const wood = k => { const s = 0.9 + 0.16 * ((sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1; return [0.80 * s, 0.63 * s, 0.44 * s]; };
    for (let i = 0; i < 17; i++) { const z = -1.95 + i * 0.255; box(-3.3, 3.3, -0.06, 0, z, z + 0.235, wood(i + 1)); }
    for (const z of [-1.8, 0.2, 2.1]) box(-3.2, 3.2, -0.24, -0.06, z, z + 0.14, [0.47, 0.35, 0.25]);
    for (const x of [-3.12, 3.12]) for (const z of [-1.72, 2.12]) {
      const n = 9, R = 0.13; for (let i = 0; i < n; i++) {
        const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, q = (t, y) => [x + R * cos(t), y, z + R * sin(t)];
        quad(q(a, -9), q(a, 0.42), q(b, 0.42), q(b, -9), [0.5, 0.38, 0.28]); tri([x, 0.44, z], q(b, 0.42), q(a, 0.42), [0.96, 0.95, 0.9]);
      }
    }
    return { p, c };
  }

  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const len = a => sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
  function joint(a, b, l1, l2, pole) {                               // elbow or knee; bones keep their length
    const v = add(b, a, -1), d = min(len(v), (l1 + l2) * 0.998), n = v.map(q => q / (len(v) || 1));
    const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = sqrt(max(0, l1 * l1 - k * k)), t = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2];
    const q = add(pole, n, -t), m = len(q) || 1; return add(add(a, n, k), q, h / m);
  }
  function stand(o) {
    const t = o.t || 0, suit = o.suit || [1, 0.353, 0.235], limb = (a, b, r0, r1, c) => ({ a, b, r0, r1, c });
    const br = 0.006 * sin(t * 1.7), sway = 0.012 * sin(t * 0.6), look = 0.16 * sin(t * 0.37) + 0.1;
    // weight on his right leg (-x), the other one loose; hips and shoulders tilt opposite ways
    const P = [-0.035 + sway, 0.915, 0], hipL = [P[0] + 0.095, 0.9, 0], hipR = [P[0] - 0.095, 0.932, 0];
    const anL = [0.2, 0.085, 0.09], anR = [-0.12, 0.085, -0.03];
    const knL = joint(hipL, anL, 0.43, 0.42, [0.35, 0, 1]), knR = joint(hipR, anR, 0.43, 0.42, [-0.15, 0, 1]);
    const waist = [P[0] + 0.005, 1.08, 0.012], chest = [P[0] * 0.4 + 0.004, 1.3 + br, 0.014], nk = [sway * 0.5, 1.475 + br, 0.0];
    const shL = [nk[0] + 0.185, 1.425 + br, -0.005], shR = [nk[0] - 0.185, 1.41 + br, -0.005];
    const haR = o.hand || [-0.56, 1.12, 0.05], wrR = add(haR, [0.05, -0.01, -0.01]), elR = joint(shR, wrR, 0.29, 0.26, [-0.35, -1, -0.45]);
    const hR = add(wrR, (d => d.map(v => v * 0.075 / len(d)))([0, 1, 2].map(i => wrR[i] - elR[i])));
    const wrL = [P[0] + 0.205, 0.985, 0.035], haL = [P[0] + 0.15, 0.95, 0.085], elL = joint(shL, wrL, 0.29, 0.26, [1, -0.1, -0.5]);
    // head, turning slowly to look around
    const hc = [nk[0] + 0.004, 1.64 + br, 0.012], f = [sin(look), -0.03, cos(look)], e = [cos(look), 0, -sin(look)];
    const at = (z, y, x) => add(add(add(hc, f, z), [0, 1, 0], y), e, x || 0);
    const foot = (a, x) => limb(add(a, [0, -0.047, -0.03]), add(a, [x, -0.055, 0.165]), 0.037, 0.03, SKIN);
    const j = { P: [P[0], 0.945, 0], nk: [nk[0], 1.462 + br, -0.015], hc: [hc[0], 1.632 + br, hc[2]], hu: [0, 1, 0.02], look: f, Lh: [1, -0.16, 0], Lc: [1, 0.06, 0], hipL, knL, anL, toeL: add(anL, [0.09, -0.052, 0.17]), hipR, knR, anR, toeR: add(anR, [-0.07, -0.052, 0.18]), shL, elL, wrL, haL, shR, elR, wrR, haR: hR };
    return {
      j, grip: 0.12, fingers: [],
      limbs: [
        limb(hipL, knL, 0.09, 0.06, INK), limb(knL, anL, 0.058, 0.038, INK2), limb(hipR, knR, 0.09, 0.06, INK), limb(knR, anR, 0.058, 0.038, INK2), foot(anL, 0.08), foot(anR, -0.05),
        limb(add(P, [0.055, 0, -0.01]), add(P, [-0.055, 0.012, -0.01]), 0.104, 0.104, INK), limb(P, waist, 0.112, 0.1, INK),
        limb(add(waist, [0.02, 0, 0]), add(chest, [0.085, 0.02, 0]), 0.092, 0.1, INK), limb(add(waist, [-0.02, 0, 0]), add(chest, [-0.085, 0.02, 0]), 0.092, 0.1, INK),
        limb(add(waist, [0, 0.05, 0.016]), add(chest, [0, 0.03, 0.02]), 0.1, 0.113, suit), limb(add(shL, [-0.03, 0, 0]), add(shR, [0.03, 0, 0]), 0.071, 0.071, INK2),
        limb([nk[0], 1.44, -0.005], at(-0.01, -0.07), 0.06, 0.052, SKIN2),
        limb(shL, elL, 0.063, 0.045, INK), limb(elL, wrL, 0.045, 0.031, INK2), limb(wrL, haL, 0.032, 0.034, SKIN),
        limb(shR, elR, 0.063, 0.045, INK), limb(elR, wrR, 0.045, 0.031, INK2), limb(wrR, haR, 0.032, 0.034, SKIN),
        limb(at(0.026, -0.058), at(0.012, 0.03), 0.064, 0.092, SKIN), limb(at(-0.004, 0.058), at(-0.04, 0), 0.096, 0.09, HAIR),
        limb(at(0.083, 0.012, 0.04), at(0.083, 0.012, 0.036), 0.029, 0.029, [0.05, 0.09, 0.11]), limb(at(0.083, 0.012, -0.04), at(0.083, 0.012, -0.036), 0.029, 0.029, [0.05, 0.09, 0.11]),
        limb(at(0.092, 0.02, 0.03), at(0.092, 0.02, -0.03), 0.013, 0.013, [0.05, 0.09, 0.11]), limb(at(0.06, 0.018, 0.08), at(-0.01, 0.014, 0.096), 0.009, 0.009, [0.05, 0.09, 0.11]), limb(at(0.06, 0.018, -0.08), at(-0.01, 0.014, -0.096), 0.009, 0.009, [0.05, 0.09, 0.11]),
        limb(at(0.086, -0.064, 0.012), at(0.084, -0.055, -0.026), 0.007, 0.006, [0.62, 0.32, 0.26]),
      ],
      balls: [{ p: at(0.108, -0.02), r: 0.017, c: SKIN2 }, { p: at(0, -0.012, 0.094), r: 0.021, c: SKIN2 }, { p: at(0, -0.012, -0.094), r: 0.021, c: SKIN2 },
        { p: at(0.052, 0.086, 0.03), r: 0.05, c: HAIR }, { p: at(0.046, 0.09, -0.035), r: 0.046, c: HAIR }, { p: knL, r: 0.061, c: INK2 }, { p: knR, r: 0.061, c: INK2 }],
    };
  }
  const API = { dock, stand, joint, SPOT };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).home = API;
})(typeof window !== 'undefined' ? window : globalThis);
