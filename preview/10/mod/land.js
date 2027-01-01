// The coast behind each spot as real ground: a height map, worn down by running water, then turned into a mesh seen from the sea.
// Local frame: x along the coast (+ = left when facing the shore), z inland, metres; the viewer sits near (0, -OFF).
(function (root) {
  const T = typeof module !== 'undefined' ? require('./tex.js') : root.Foil.tex;
  const { floor, min, max, sqrt, abs, sin, cos, exp, hypot, pow, PI, atan2 } = Math;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, step = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const G = (() => { const r = T.seeded(9), a = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = r(); return a; })();
  function noise(x, y) { const X = floor(x), Y = floor(y), f = x - X, g = y - Y, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10), a = (Y & 255) << 8, b = ((Y + 1) & 255) << 8, i = X & 255, j = (X + 1) & 255; return mix(mix(G[a + i], G[a + j], u), mix(G[b + i], G[b + j], u), v); }
  const ridge = (x, y) => 1 - abs(2 * noise(x, y) - 1);
  const fbm = (x, y, o) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, y); const q = 1.62 * x - 1.21 * y + 13.1; y = 1.21 * x + 1.62 * y + 7.7; x = q; a *= 0.5; } return s; };

  // W, D: size of the map. rills: width of the biggest gullies, how many sizes, how deep. reach: how far apart the slope is felt. soft: rounding. far: how far the ground is drawn
  const SPOT = {
    napali: { W: 13500, D: 9200, z0: -5600, OFF: 2150, far: 6500, rills: [260, 4, 0.25], reach: 34, soft: 2,
      h(x, z) {                                                      // knife-edged spurs, each with its own height, that step down to the sea; hanging valleys between them, a head wall behind
        const zc = 230 * noise(x / 900, 3.3) + 110 * noise(x / 330, 8.1) - (x > 0 ? 5000 * step(1900, 5900, x) : 2300 * step(1900, 5600, -x)), s = z - zc, w = x + 300 * (noise(x / 800, z / 700) - 0.5) + 110 * (noise(x / 230 + 7, z / 260) - 0.5), P = 640, k = floor(w / P);
        const at = i => (i + 0.5 + 0.56 * (G[i * 37 + 900 & 65535] - 0.5)) * P, lo = w < at(k) ? k - 1 : k, a = at(lo), b = at(lo + 1), u = (w - a) / (b - a), near = u < 0.5 ? lo : lo + 1, r = 1 - 2 * min(u, 1 - u), q = G[near * 91 + 300 & 65535], t = max(0, s - 260 * G[near * 53 + 77 & 65535] + 60);
        const back = 1010 + 260 * (noise(x / 1300, 6.6) - 0.5), top = mix(0.62, 1.06, q) * back, crest = min(top * (1 - exp(-t / mix(240, 520, G[near * 17 + 11 & 65535]))) * (0.90 + 0.20 * noise(s / 210, near * 3.7)) + 70 * (ridge(s / 330, near * 5.3 + 0.5) - 0.6) * step(80, 500, t) + 0.12 * max(0, s - 900), back + 60);
        const low = 0.17 * max(0, s) + 46 * noise(x / 260, z / 260) * step(0, 300, s), wall = step(1500 + 500 * noise(x / 600, 2.2), 2900, s), v = mix(low, back * (0.94 + 0.12 * noise(x / 420, z / 420)), wall);
        return max(-30, v + max(0, crest - v) * pow(r, 1.12) * step(-70, 30, s) - 14 + 24 * step(-20, 60, s));
      } },
    nazare: { W: 5600, D: 3000, OFF: 1150, far: 7000, rills: [74, 3, 0.20], reach: 13, soft: 1,
      h(x, z) {
        const px = x + 420, tip = -760, edge = 40 * noise(x / 90, z / 90) + 26 * noise(z / 38, 4.4);                                    // the headland: a flat-topped promontory pushed out towards the waves
        const front = tip + 0.9 * max(0, -px - 90) * 0.28, bite = px + edge * 0.6 - 0.10 * (z - tip), side = 0.86 * step(10, -20, bite) + 0.14 * step(70, -10, bite), out = step(front - 4, front + 26, z + edge * 0.7);
        const top = mix(40, 112, step(tip + 50, tip + 330, z - 0.45 * px)) + 12 * (fbm(x / 260, z / 260, 3) - 0.5), head = side * out * top;
        const beach = z < 0 ? -6 : 2.5 + z * 0.018, dune = step(120, 420, z) * (9 + 34 * fbm(x / 420, z / 380, 4)) + step(500, 2600, z) * 80 * fbm(x / 1500 + 4, z / 1200, 4);
        return max(head > 1 ? head + 2 : -30, beach + (z > 60 ? dune : 0));
      } },
    peahi: { W: 9000, D: 3200, OFF: 1250, far: 24000, rills: [118, 3, 0.26], reach: 18, soft: 2,
      h(x, z) {
        const zc = 150 * noise(x / 620, 2.2) + 70 * noise(x / 210, 7.4), s = z - zc, gulch = pow(ridge(x / 520 + 0.35 * noise(z / 500, 3), 3.1 + z / 7000), 5);
        const top = 78 + 34 * noise(x / 1500, 5) + 0.052 * max(0, s) + 16 * (fbm(x / 300, z / 300, 4) - 0.5);
        return max(-30, top * step(-6, 78, s) - gulch * (62 + 0.02 * max(0, s)) * step(-60, 200, s) * step(3000, 1500, s) - 3);
      },
      // the volcano, far behind: one long smooth dome
      beyond(x, z) { const r = hypot((x - 5200) / 1.35, z - 17500), v = 2900 * exp(-pow(r / 8800, 1.55)); return v * (0.94 + 0.12 * fbm(x / 2600, z / 2600, 4)) + 140; } },
  };

  // Gullies: water cuts grooves straight down whatever slope it finds, and every size of groove branches off the one before it. Sharp ribs, round beds.
  // Gives [height change, how deep in a groove 0..1]
  const CUT = [0, 0];
  function rills(x, z, gx, gz, [len, n, deep], fine) {
    let h = 0, sum = 0, tot = 0, f = 1 / len, a = len * deep; const g0 = hypot(gx, gz), on = step(0.18, 0.75, g0); CUT[0] = CUT[1] = 0; if (on <= 0) return CUT;
    for (let o = 0; o < n; o++, f *= 2.03, a *= 0.50) {
      const keep = step(3.0, 5.5, 1 / (f * fine)); if (keep <= 0) break; const g = hypot(gx, gz) + 1e-6, sx = -gz / g, sz = gx / g, u = x * f + o * 17.3, v = z * f + o * 9.1, X = floor(u), Z = floor(v); let c = 0, s = 0;
      for (let j = -1; j < 3; j++) for (let i = -1; i < 3; i++) { const q = ((Z + j & 255) << 8) + (X + i & 255), dx = u - X - i + 0.5 * G[q] - 0.25, dz = v - Z - j + 0.5 * G[q ^ 21845] - 0.25, d = 1 - (dx * dx + dz * dz) * 0.42; if (d <= 0) continue; const w = d * d * d, t = 6.2831853 * (dx * sx + dz * sz); c += w * cos(t); s += w * sin(t); }
      const l = hypot(c, s) + 0.02; c /= l; s /= l; const r = 1 - 2 * sqrt(max(0, (1 - c) / 2)), k = a * min(1.5, g0) * on * keep; h += k * (r - 1) * 0.5; sum += (1 - r) * 0.5 * a * keep; tot += a * keep;
      const e = -(s < 0 ? -1 : 1) * sqrt(max(0, (1 + c) / 2)) * k * 0.5 * 6.2831853 * f * 0.55; gx += e * sx; gz += e * sz;
    }
    CUT[0] = h; CUT[1] = tot ? on * sum / tot : 0; return CUT;
  }

  const done = {};
  function build(id, sun) {
    const key = id + sun[1].toFixed(3); if (done[key]) return done[key];
    const S = SPOT[id], nx = 512, nz = id === 'napali' ? 360 : 192, cx = S.W / nx, cz = S.D / nz, h = new Float32Array(nx * nz), z0 = S.z0 || (id === 'nazare' ? -900 : -120);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = S.h((i + 0.5) * cx - S.W / 2, (j + 0.5) * cz + z0);
    for (let p = 0; p < S.soft; p++) { const o = h.slice(); for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const q = j * nx + i, m = 0.25 * (o[q - 1] + o[q + 1] + o[q - nx] + o[q + nx]); h[q] = o[q] + (m - o[q]) * clamp(abs(m - o[q]) / (cx * 0.5), 0.15, 0.75); } }        // take the needle points off
    const H = (x, z) => {                                             // smooth lookup, metres in and out
      const u = clamp((x + S.W / 2) / cx - 0.5, 1, nx - 3), v = clamp((z - z0) / cz - 0.5, 1, nz - 3), X = floor(u), Z = floor(v), f = u - X, g = v - Z, c = (a, b, e, d, t) => b + 0.5 * t * (e - a + t * (2 * a - 5 * b + 4 * e - d + t * (3 * (b - e) + d - a)));
      const row = k => { const o = (Z + k) * nx + X; return c(h[o - 1], h[o], h[o + 1], h[o + 2], f); }; return c(row(-1), row(0), row(1), row(2), g);
    };
    // slope, sunlight and openness to the sky, baked over the map
    const tex = new Uint8Array(nx * nz * 4), sl = hypot(sun[0], sun[2]), sx = sun[0] / sl, sz = sun[2] / sl, st = sun[1] / sl;       // sun seen from the land: x left, z inland
    for (let j = 0, o = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = (i + 0.5) * cx - S.W / 2, z = (j + 0.5) * cz + z0, y = h[j * nx + i], L = h[j * nx + max(0, i - 1)], R = h[j * nx + min(nx - 1, i + 1)], D = h[max(0, j - 1) * nx + i], U = h[min(nz - 1, j + 1) * nx + i];
      const gx = (R - L) / (2 * cx), gz = (U - D) / (2 * cz), n = 1 / sqrt(1 + gx * gx + gz * gz); let lit = 1, open = 0;
      for (let k = 1; k < 26; k++) { const d = k * k * 1.6 + k * 14; const over = (H(x + sx * d, z + sz * d) - y - st * d) / (d * 0.10 + 6); if (over > -1) lit = min(lit, clamp(-over, 0, 1)); if (lit <= 0) break; }
      for (let a = 0; a < 8; a++) { const ca = cos(a * PI / 4), sa = sin(a * PI / 4); let m = 0; for (const d of [35, 110, 260]) m = max(m, (H(x + ca * d, z + sa * d) - y) / d); open += 1 - m / sqrt(1 + m * m); }
      tex[o++] = 127.5 + 127.5 * -gx * n; tex[o++] = 127.5 + 127.5 * -gz * n; tex[o++] = 255 * lit; tex[o++] = 255 * open / 8;
    }
    // the mesh fans out from the viewer: fine across the view, coarser with distance
    const A = id === 'napali' ? 2.5 : 1.95, NA = 900, rows = []; let d = S.OFF * (id === 'nazare' ? 0.30 : 0.80); while (d < S.far) { rows.push(d); d *= id === 'napali' ? 1.009 : d < S.OFF + 1500 ? 1.014 : 1.04; }          // close rows: a thin ridge between two far ones turns into a string of beads
    const NR = rows.length, pos = new Float32Array((NA + 1) * NR * 3), deep = new Float32Array((NA + 1) * NR), idx = new Uint32Array(NA * (NR - 1) * 6);
    for (let j = 0, o = 0; j < NR; j++) for (let i = 0; i <= NA; i++) {
      const a = (i / NA * 2 - 1) * A, x = rows[j] * sin(a), z = rows[j] * cos(a) - S.OFF; let y;
      const inside = min(step(S.W / 2, S.W / 2 - 700, abs(x)), step(z0 + S.D, z0 + S.D - 500, z)); y = z < z0 + 5 ? -30 : H(x, z);
      const b = S.beyond ? S.beyond(x, z) : id === 'nazare' ? 30 : 0; y = mix(b, y, inside);
      { const q = abs(a) + 0.10 * (noise(rows[j] / 1400, 5.5 + (a > 0 ? 9 : 0)) - 0.5) + 0.05 * (noise(rows[j] / 260, a * 9) - 0.5), k = step(A - 0.10, A - 0.62, q); y = mix(-30, y, pow(k, 0.8)); }      // the coast runs down to the sea at both ends
      let cut = 0;
      if (y > 12) { const k = min(1, y / 120) * inside, e = S.reach, gx = (H(x + e, z) - H(x - e, z)) / (2 * e), gz = (H(x, z + e) - H(x, z - e)) / (2 * e);
        const c = rills(x, z, gx, gz, S.rills, rows[j] * 2 * A / NA), m = id === 'napali' ? 1 : 0.4; y += k * (c[0] + (noise(x / 23, z / 23) - 0.5) * 9 * m + (noise(x / 9, z / 9) - 0.5) * 4 * m); cut = c[1] * k; }
      deep[j * (NA + 1) + i] = cut;
      pos[o++] = x; pos[o++] = y; pos[o++] = z;
    }
    // smooth normals, so the flat triangles do not show as a weave
    const nor = new Int8Array((NA + 1) * NR * 4), pt = (j, i, k) => pos[(min(NR - 1, max(0, j)) * (NA + 1) + min(NA, max(0, i))) * 3 + k];
    for (let j = 0, o = 0; j < NR; j++) for (let i = 0; i <= NA; i++, o += 4) {
      const ax = pt(j, i + 1, 0) - pt(j, i - 1, 0), ay = pt(j, i + 1, 1) - pt(j, i - 1, 1), az = pt(j, i + 1, 2) - pt(j, i - 1, 2), bx = pt(j + 1, i, 0) - pt(j - 1, i, 0), by = pt(j + 1, i, 1) - pt(j - 1, i, 1), bz = pt(j + 1, i, 2) - pt(j - 1, i, 2);
      let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = hypot(x, y, z) * (y < 0 ? -1 : 1) || 1; nor[o] = 127 * x / l; nor[o + 1] = 127 * y / l; nor[o + 2] = 127 * z / l; nor[o + 3] = 127 * (1 - 0.8 * deep[o >> 2]);
    }
    for (let j = 0, o = 0; j < NR - 1; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; idx[o++] = a; idx[o++] = b; idx[o++] = a + 1; idx[o++] = a + 1; idx[o++] = b; idx[o++] = b + 1; }
    return done[key] = { pos, nor, idx, tex, nx, nz, W: S.W, D: S.D, z0, OFF: S.OFF, H, h };
  }
  // Colours of the ground (linear light). bare: how flat it has to be before anything grows. band: rock laid down in layers
  const PAL = {
    napali: { low: [0.024, 0.052, 0.018], high: [0.090, 0.135, 0.036], dry: [0.150, 0.130, 0.055], rock: [0.235, 0.105, 0.055], rock2: [0.075, 0.052, 0.042], bare: [0.20, 0.52], band: 0.35, air: 21000 },
    nazare: { low: [0.050, 0.060, 0.026], high: [0.100, 0.100, 0.044], dry: [0.210, 0.175, 0.090], rock: [0.470, 0.300, 0.150], rock2: [0.250, 0.150, 0.080], bare: [0.52, 0.80], band: 1.0, air: 9500 },
    peahi: { low: [0.036, 0.080, 0.018], high: [0.115, 0.165, 0.042], dry: [0.190, 0.165, 0.065], rock: [0.185, 0.080, 0.044], rock2: [0.055, 0.036, 0.030], bare: [0.40, 0.70], band: 0.6, air: 12500 },
  };
  const vert = `layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; uniform mat4 uVP; uniform vec3 uAt; out vec3 P,Q; out vec4 N; void main(){ Q=aP; N=aN; P=aP+uAt; gl_Position=uVP*vec4(P,1.0); }`;
  // The shape of every gully is in the mesh, so the picture only adds what is smaller: ledges, stones, crowns of trees.
  const frag = (LK, V3, K) => `in vec3 P,Q; in vec4 N; uniform vec3 uCam,uSun,uSunC; uniform vec4 uMap; uniform sampler2D uLand,uFoam; uniform float uT; out vec4 o;
      vec3 tri(vec3 p, vec3 n, float f){ vec3 w=pow(abs(n),vec3(4.0)); w/=w.x+w.y+w.z; return texture(uFoam,p.zy*f).rba*w.x+texture(uFoam,p.xz*f).rba*w.y+texture(uFoam,p.xy*f).rba*w.z; }
      const mat3 T1=mat3(0.36,0.48,-0.80,-0.80,0.60,0.0,0.48,0.64,0.60), T2=mat3(0.60,0.0,0.80,0.64,0.60,-0.48,-0.48,0.80,0.36);          // each size of detail is turned its own way, so no repeat lines up
      void main(){ vec2 uv=vec2((Q.x+uMap.x*0.5)/uMap.x,(Q.z-uMap.z)/uMap.y), ed=min(uv,1.0-uv); float in1=smoothstep(0.0,0.06,min(ed.x,ed.y)); vec4 b=texture(uLand,uv);
        vec3 geo=normalize(N.xyz), n=geo; float rib=N.w;                // rib: 1 out on the edge between two gullies .. 0.2 in the bed of one
        float D=length(P-uCam), fine=1.0-smoothstep(1500.0,6000.0,D), near=1.0-smoothstep(900.0,3800.0,D); vec3 d0=tri(Q,n,1.0/420.0), d1=tri(T1*Q+31.0,T1*n,1.0/110.0), d2=tri(T2*Q+77.0,T2*n,1.0/29.0);
        float steep=smoothstep(0.84,0.45,geo.y); vec2 fall=normalize(geo.xz+1e-4); float along=dot(Q.xz,vec2(-fall.y,fall.x)), streak=texture(uFoam,vec2(along/61.0,Q.y/520.0)).b, ledge=texture(uFoam,vec2(along/900.0+0.3,Q.y/${K.band > 0.9 ? '46.0' : '150.0'}+0.04*d1.y)).b;      // water marks down the face, ledges across it
        float lay=(ledge-0.5)*${(2.6 * K.band).toFixed(3)}, wander=(d0.y-0.5)*0.40+(d1.y-0.5)*0.34+(d2.y-0.5)*0.18, damp=1.0-rib;
        float green=smoothstep(${K.bare[0].toFixed(3)},${K.bare[1].toFixed(3)},geo.y+wander+0.42*(damp-0.35)*steep-0.20*(streak-0.5)*steep-0.16*lay*steep);
        n=normalize(n+vec3(d1.y-0.5+0.8*(d2.y-0.5),0.35*(d0.z-0.5)+0.5*lay*steep,d1.z-0.5+0.8*(d2.z-0.5))*(0.30+0.42*fine)*mix(0.7,1.0,steep));
        vec3 rock=mix(${V3(K.rock2)},${V3(K.rock)},clamp(0.05+0.55*d1.y+0.45*rib*rib+0.65*(streak-0.5)+0.55*lay+0.45*(d2.x-0.5),0.0,1.0));
        // trees: round crowns with dark gaps between, big ones and small ones
        vec2 tp=Q.xz+vec2(0.0,0.8)*Q.y, te=vec2(1.6,0.0); float c0=1.0-texture(uFoam,tp/270.0).r, c1=1.0-texture(uFoam,(T1*vec3(tp,0.0)).xy/130.0).r, cx=1.0-texture(uFoam,(tp+te)/270.0).r, cz=1.0-texture(uFoam,(tp+te.yx)/270.0).r, crown=smoothstep(0.18,0.62,0.6*c0+0.4*c1);
        n=normalize(n-vec3(cx-c0,0.0,cz-c0)*2.6*green*near);
        float lush=clamp(1.3*(d0.y-0.30)+0.7*damp*steep+0.5*(d2.y-0.5),0.0,1.0); vec3 veg=mix(${V3(K.high)},${V3(K.low)},clamp(lush+0.25*(1.0-steep)*step(0.0,Q.y-6.0),0.0,1.0)); veg=mix(veg,${V3(K.dry)},clamp(rib*1.25-0.60+0.9*(d1.y-0.5),0.0,0.75)*steep);          // grass dries out on the ribs, trees fill the beds
        veg*=mix(0.66+0.68*d2.y,0.42+1.05*crown,(0.40+0.55*near)*(1.0-0.65*steep));
        vec3 c=mix(rock,veg,green); float shore=1.0-smoothstep(3.0+5.0*d1.y,10.0+9.0*d1.y,Q.y); c=mix(c,${V3(LK.sand)}*(0.75+0.4*d2.y),shore*smoothstep(0.55,0.9,geo.y)*in1); c*=mix(1.0,0.45,(1.0-smoothstep(0.5,4.0+3.0*d2.y,Q.y))*in1);       // wet at the foot
        float open=mix(0.9,b.w,in1), hole=mix(0.34,1.0,rib), sun1=mix(1.0,b.z,in1)*max(dot(n,uSun),0.0)*smoothstep(-0.10,0.16,dot(geo,uSun)), cloud=smoothstep(0.36,0.58,texture(uFoam,(Q.xz+vec2(1.0,0.4)*Q.y*1.3)/5200.0+uT*0.0006).b);
        vec3 l=c*(skyAmb(n.y)*open*open*hole*1.10+uSunC*0.42*sun1*mix(0.30,1.0,cloud)*mix(0.72,1.0,rib)+${V3(K.high)}*uSunC*0.16*hole*(1.0-abs(n.y)));
        float surfl=smoothstep(2.4,0.6,abs(Q.y-0.4-1.1*sin(uT*0.35+Q.x*0.011)))*step(0.30,d1.x)*in1; l=mix(l,uSunC*0.30+skyAmb(1.0)*0.5,0.75*surfl);          // shore break
        float f=exp(-pow(D/${K.air.toFixed(1)},1.15)*exp(-max(Q.y,0.0)/2600.0)); vec3 hz=skyFog(P-uCam); ${LK.blue ? `hz=mix(hz,vec3(0.12,0.33,0.74)*dot(hz,vec3(0.33))*1.08,${LK.blue.toFixed(2)}*exp(-D/16000.0));` : ''}
        o=vec4(mix(hz,l,f),1.0); }`;
  const API = { build, SPOT, PAL, vert, frag, noise, fbm };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).land = API;
})(typeof window !== 'undefined' ? window : globalThis);
