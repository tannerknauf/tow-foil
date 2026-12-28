# Eyes, lids, lashes, brows and hair. Run from build.py.
HB = BVHTree.FromPolygons([Vector(p) for p in V], F); H = only(4); face = lambda x_, z_, up=0.: onface(x_, z_, up, HB)
eye_c = lm['eye'].copy(); er = .0121 * C['head'][0]; ir = A(C['iris'])
def ball(c, r, rings, ns, m, kind=EYE, w=None, up=None):              # rings: (angle off the front, colour or a rule for it)
    P = []; Cc = []; Fe = []
    for a, q in rings:
        for i in range(ns): b_ = 2 * math.pi * i / ns; dr = A([math.sin(a) * math.cos(b_), -math.cos(a), math.sin(a) * math.sin(b_)]); P.append(c + r * dr); Cc.append(q(dr, i) if callable(q) else q)
    for j in range(len(rings) - 1):
        for i in range(ns): k = (i + 1) % ns; Fe.append((j * ns + i, j * ns + k, j * ns + ns + k, j * ns + ns + i))
    piece(P, Fe, H if w is None else w, Cc, kind, unit(A(P) - c), m)
for s in (1, -1):
    c = eye_c * A([s, 1, 1]); ray = lambda k: (lambda dr, i: ir * k * (1.25 if i % 3 else .75) * (1.25 - .9 * dr[2] * 2.2)); white = lambda k: (lambda dr, i: A([.66, .62, .60]) * k * (1 - .62 * float(step(.05, .42, dr[2]))))
    ball(c, er, [(0, (.004,) * 3), (.21, (.004,) * 3), (.235, ray(.6)), (.38, ray(1.15)), (.50, ray(.8)), (.56, ir * .12), (.61, white(.75)), (.75, white(1.)), (1.0, white(.9)), (1.45, A([.42, .26, .24]))], 24, (.08, 0, .8))
    g_ = c + er * 1.012 * unit(A([-.20, -1, .22])); piece([g_ + A([math.cos(a), 0, math.sin(a)]) * .00125 for a in np.linspace(0, 2 * math.pi, 7)[:-1]], [(0, 1, 2, 3, 4, 5)], H, (1., 1., 1.), EYE, np.tile(A([0, -1., .5]), (6, 1)), (.3, 0, .0))      # a glint
    # the lid that comes down for a blink: it waits up behind the brow and turns about the eye (bone 22)
    P = []; n1, n2 = 13, 9
    for j in range(n2):
        el_ = math.radians(38 + 74 * j / (n2 - 1))
        for i in range(n1): az_ = math.radians(-78 + 156 * i / (n1 - 1)); P.append(c + er * 1.045 * A([math.sin(az_) * math.cos(el_), -math.cos(az_) * math.cos(el_), math.sin(el_)]))
    Fl = [(j * n1 + i, j * n1 + i + 1, (j + 1) * n1 + i + 1, (j + 1) * n1 + i) for j in range(n2 - 1) for i in range(n1 - 1)]; piece(P, Fl, only(22), [sk * (.30 if j == 0 else .92) for j in range(n2) for i in range(n1)], SKIN, unit(A(P) - c), (.46, 0, 0))

# a strip of hair: rows across, ends fading out. m carries (which strip, place across, place along) for the strands drawn by mod/people.js
def strip(lines, cols, fade, seed, nrm=None, w=None, m_=None):
    k, n = len(lines), len(lines[0]); P = A(lines).reshape(-1, 3); Fs = [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in range(k - 1) for i in range(n - 1)]; m = A([(seed, r / (k - 1), fade(i / (n - 1))) for r in range(k) for i in range(n)])
    piece(P, Fs, H if w is None else w, A([cols(i / (n - 1), r / (k - 1)) for r in range(k) for i in range(n)]), HAIR, nrm if nrm is not None else np.tile(A([0, -1., .2]), (len(P), 1)), m)
UL = [263,466,388,387,386,385,384,398,362]; LL = [263,249,390,373,374,380,381,382,362]; BU = [300,293,334,296,336]; BD = [276,283,282,295,285]
bc = A(C['brow']); up_l = curve(UL, 13); lo_l = curve(LL, 13); bu = curve(BU, 15); bd = curve(BD, 15); bw = C.get('brow_w', 1.); bz = C.get('brow_z', 0)
for s in (1, -1):
    sx = A([s, 1, 1]); m_ = (bu + bd) / 2; hf = (bu - bd) / 2 * bw * 1.2; u_ = np.linspace(0, 1, 15); taper = np.interp(u_, [0, .18, .55, 1], [.85, 1, .85, .30])        # u: from the nose outwards
    for lay in range(2):
        lines = [[face(x_, z_ + bz + q * h_ * t_ * (1.15 if lay == 0 else .8), .0004 + .0011 * (1 - q * q) + .0006 * lay) * sx for x_, z_, h_, t_ in zip(m_[:, 0], m_[:, 1], hf[:, 1], taper)] for q in (-1, -.33, .33, 1)]
        strip(lines, lambda u, r: bc * (1.05 - .25 * u), lambda u: .10 + .55 * max(0, u - .60) / .40 + .60 * max(0, .20 - u) / .20, .37 + .25 * lay)
    ln = C.get('lash', .0016); e_c = eye_c * sx                       # upper lashes: a dark edge that lifts off the lid
    rim_ = []; out_ = []
    for i, (x_, z_) in enumerate(up_l):
        u = i / 12; dr = unit(A([x_, -.03, z_]) - A([eye_c[0], 0, eye_c[2] - .002])); p = face(x_, z_ + .0002, .0010); w_ = math.sin(math.pi * (.08 + .84 * u)) ** .5 * (.7 + .6 * u); rim_.append(p * sx); out_.append((p + A([.30 * (u - .35) * ln, -ln * .75, ln * .75 * w_])) * sx)
    in_ = np.clip(np.linspace(0, 1, 13) * 3.2 - .15, 0, 1)[:, None]; out_ = list(A(rim_) + (A(out_) - A(rim_)) * in_ + A([0, 0, -.0003]) * (1 - in_)); P = A(rim_ + [(a * .4 + b_ * .6) + A([0, -.0002, -.0003]) for a, b_ in zip(rim_, out_)] + out_); n = 13; piece(P, [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in range(2) for i in range(12)], H, (.010, .006, .005), CAP, np.tile(A([0, -1., .3]), (len(P), 1)), (.7, 0, 0))
    P = A([face(x_, z_ + o_, .0005) * sx for o_ in (.0003, -.0011) for x_, z_ in lo_l]); lt_ = C.get('liner', .5); piece(P, [(i, i + 1, 13 + i + 1, 13 + i) for i in range(12)], H, np.vstack([np.tile(sk * (1 - lt_) * .6, (13, 1)), np.tile(sk * .92, (13, 1))]), SKIN, np.tile(A([0, -1., .1]), (26, 1)), (.5, 0, 0))

# ---------- hair: many wide, soft strips laid over the head in layers; the fine strands are cut out of each strip when it is drawn ----------
top = V[:, 2].max(); hh = C['hair']; dzE = lm['eye'][2]
line = [(0, .064), (.6, .062), (1.05, .046), (1.32, .0), (1.5, .004), (1.75, .022), (2.0, -.030), (2.5, -.072), (3.15, -.082)]
hairline = lambda q: dzE + np.interp(np.abs(np.arctan2(q[..., 0], -(q[..., 1] - hc[1]))), [p[0] for p in line], [p[1] + hh.get('line', 0) * (p[0] < 1.2) - hh.get('temple', 0) * (.9 < p[0] < 1.6) for p in line]) + hh.get('jag', .0015) * np.sin(q[..., 0] * 420) * np.sin(q[..., 0] * 173 + 1)
hz = hairline(V); isEar = (ax_ > .0805 * C['head'][0]) & (z < dzE + .035) & (z > dzE - .07) & (y > -.075) & (y < .01)
capz = lambda q: dzE + .030 - (q[1] - hc[1]) * .30; cap = C.get('cap')
soft = smooth(V, ((ax_ > .066) & (z > dzE - .075) & (z < dzE + .045) & (y > -.09) & (y < .04)).astype(float), 60); HT = BVHTree.FromPolygons([Vector(p) for p in soft], F); dk = A(hh['dark']); lt = A(hh['light']); crown = A(hh.get('crown', (.010, .030, 0))) + A([0, 0, top]); vol = hh['vol']; mid = hc + A([0, .012, .010])
wob = lambda q, f=1.: math.sin(q[0] * 61 * f + q[2] * 40 * f + 1.3) * .5 + math.sin(q[1] * 57 * f - q[0] * 33 * f + q[2] * 21 * f) * .5
def near(t_, q): h = t_.find_nearest(Vector(q)); return A(h[0]), A(h[1])
# the scalp under it, its edge thinning out into the skin
fringe = .010; hz = hz + (.024 * (np.abs(np.arctan2(x, -(y - hc[1]))) < 1.1) if cap else 0); scalp = (z > hz - fringe) & (z > lm['chin'][2]) & (ax_ < .11) & ~isEar; ids, fs = cut(scalp); Ph, fs, X = refine(V[ids], fs, np.column_stack([N0[ids]])); e_ = (Ph[:, 2] - hairline(Ph)) / fringe
lift = np.clip(e_, 0, 1) ** .5 * (.0035 if cap else hh.get('scalp', vol * .62)) + .0006; Pn = Ph + unit(X) * lift[:, None]; a_ = np.arctan2(Ph[:, 0] - crown[0], -(Ph[:, 1] - crown[1])) / (2 * math.pi) + .5
piece(Pn, fs, H, (dk * .75 + lt * hh.get('under', .06)) * (1 + .25 * A([wob(q, 2.) for q in Ph])[:, None]), HAIR, unit(Pn - mid), np.column_stack([np.full(len(Ph), .5), (np.abs(((a_ * 24) % 1) * 2 - 1)) * .7 + .15, np.clip(.85 - e_ * 1.3, 0, 1)]))
body_t = BVHTree.FromPolygons([Vector(p) for p in np.vstack([soft, Po])], F + [tuple(i + n0 for i in f) for f in Fv])
fr = [f for f in F if all((z[i] > hz[i] + .002) and scalp[i] for i in f)]; ar = A([np.linalg.norm(np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])) for f in fr]); LP = []; LF = []; LC = []; LN = []; LM_ = []; LW = []
thin = hh['width'] < .012; nc = 2 if thin else 3
def strand(p, lay):
    ph = abs(math.atan2(p[0], -(p[1] - hc[1]))); hgt = float(np.clip((p[2] - dzE) / (top - dzE), -1, 1)); L = hh['len'](ph, hgt) * rnd.uniform(.86, 1.12) * (1 - .22 * lay * (not hh.get('long'))); ns = hh['seg']; ds = L / ns; q = p.copy(); side = 1 if p[0] > hh.get('part', .008) else -1
    pth = []; ups = []; turn_ = hh.get('mess', .3) * (wob(p, .8) + rnd.uniform(-.55, .55)); long_ = hh.get('long'); touch = False; loc, nr = near(HT, q); high = vol * (.55 + .45 * lay) + lay * hh['layer'] * (.45 + .55 * max(0, hgt)); fallen = 0.
    for i in range(ns + 1):
        u = i / ns
        if i:
            d_ = hh['flow'](q, p, dzE, unit((q - crown) * A([1, 1, 0]) + A([0, 0, 1e-5]))); free = long_ and q[2] < lm['chin'][2] + .035
            if not free: d_ = d_ - nr * (d_ @ nr)
            elif touch and d_ @ nr < 0: d_ = d_ - nr * (d_ @ nr) * .92
            d_ = unit(d_); d_ = unit(d_ + np.cross(nr, d_) * turn_ * (1 - .5 * u)); q = q + d_ * ds
        if long_ and q[2] < lm['chin'][2] + .035:
            loc, nr = near(body_t, q); g_ = (q - loc) @ nr; want = .006 + .024 * lay
            touch = g_ < want + .006
            if g_ < want: q = q + nr * (want - g_)
            pth.append(q.copy()); ups.append(unit(nr * .6 + unit((q - A([0, .01, q[2]])) * A([1, 1, 0])) * .6))
        else:
            loc, nr = near(HT, q); o_ = high * min(1, hh.get('root', .35) + u * 3.2) * (1 - hh.get('tuck', .25) * u * u) + hh['flick'](ph, hgt) * max(0, u - .55) ** 2 * 5 * (.4 + .6 * lay) + hh.get('drape', 0) * u; pth.append(loc + nr * o_); ups.append(nr); q = loc + nr * (o_ if long_ else vol)
    pth = A(pth); up_ = A(ups)
    for _ in range(4): pth[1:-1] = pth[1:-1] * .5 + .25 * (pth[2:] + pth[:-2]); up_[1:-1] = unit(up_[1:-1] * .5 + .25 * (up_[2:] + up_[:-2]))
    tn = unit(np.gradient(pth, axis=0)); sd = unit(np.cross(tn, up_)); us_ = np.linspace(0, 1, ns + 1); a0 = wob(p, 1.6) * 2.4 + rnd.uniform(-.7, .7); fq = hh['freq'] * rnd.uniform(.85, 1.2); am = hh['wave'] * rnd.uniform(.6, 1.35) * np.clip(us_ * 1.6, 0, 1) ** .8; ph_ = a0 + us_ * L * fq
    pth = pth + sd * (np.sin(ph_) * am)[:, None] + up_ * ((np.cos(ph_) - math.cos(a0)) * am * .55)[:, None]
    for i in range(1, ns + 1):
        loc, nr = near(body_t, pth[i]); g_ = (pth[i] - loc) @ nr
        if g_ < .0035: pth[i] = pth[i] + nr * (.0035 - g_)
    for _ in range(2 if long_ else 1): pth[1:-1] = pth[1:-1] * .5 + .25 * (pth[2:] + pth[:-2])
    roll = rnd.uniform(-.35, .35) + .35 * np.sin(ph_); sd = sd * np.cos(roll)[:, None] + up_ * np.sin(roll)[:, None] if np.ndim(roll) else sd; wd = hh['width'] * rnd.uniform(.75, 1.3) * (.55 + .45 * np.clip(us_ * 4, 0, 1)) * (1 - .45 * np.clip((us_ - .6) / .4, 0, 1)); seed = rnd.random()
    bright = (.25 + .75 * lay) * rnd.uniform(.55, 1.) ** hh.get('mixp', 1.); base = dk * rnd.uniform(.85, 1.2); li_ = lt * rnd.uniform(.88, 1.10); k = len(LP)
    for i in range(ns + 1):
        u = us_[i]; t_ = bright * (.22 + .78 * u ** .8); cl = base * (1 - t_) + li_ * t_; w = np.zeros(NB); kk = float(1 - step(lm['chin'][2] - .10, lm['chin'][2] + .05, pth[i][2])) if long_ else 0; w[4] = 1 - kk; w[21] = kk; nn = unit(unit(pth[i] - (mid if pth[i][2] > lm['chin'][2] else A([0, .01, pth[i][2]]))) * .75 + up_[i] * .5)
        for j, c_ in enumerate((-1, 0, 1)[::2 if thin else 1]): LP.append(pth[i] + sd[i] * wd[i] * .5 * c_ + up_[i] * (wd[i] * .14 if c_ == 0 else 0)); LC.append(cl); LN.append(unit(nn + sd[i] * .38 * c_)); LM_.append((seed, (c_ + 1) / 2, u)); LW.append(w)
    for i in range(ns):
        for j in range(1 if thin else 2): a = k + i * nc + j; LF.append((a, a + 1, a + nc + 1, a + nc))
cum = np.cumsum(ar) / ar.sum(); want_ = hh['n']; made = 0; off_ = rnd.random(); PR = []
for i in range(want_ * 14):                                          # roots spread evenly, not in clumps
    f = fr[int(np.searchsorted(cum, rnd.random()))]; a, b_ = sorted((rnd.random(), rnd.random())); q = V[f[0]] * a + V[f[1]] * (b_ - a) + V[f[2]] * (1 - b_)
    if cap and not (capz(q) - .034 < q[2] < capz(q) + .002): continue
    PR.append(q)
PR = A(PR); keep = [0]; far = np.linalg.norm(PR - PR[0], axis=1)
while len(keep) < min(want_, len(PR)): i = int(np.argmax(far)); keep.append(i); far = np.minimum(far, np.linalg.norm(PR - PR[i], axis=1))
for n_, i in enumerate(keep): strand(PR[i], [0., .45, 1.][n_ % 3] if want_ > 30 else .5)
piece(LP, LF, A(LW), A(LC), HAIR, A(LN), A(LM_)); print('INFO', ID, 'hair strips', len(keep), 'points', len(LP))
