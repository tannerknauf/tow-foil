# Everything there is to wear. Run from build.py. Each garment is the body smoothed out, puffed up by a few millimetres and cut along clean lines.
OUTFITS = dict(                                                      # which pieces make each outfit; the game reads this list from the rider files
    classic=['head', 'hands', 'feet', 'suit', 'vest'],
    blackout=['head', 'suit', 'under', 'armor', 'guards', 'gloves', 'boots'],
    outlaw=['head', 'nape', 'hands', 'tee', 'jacket', 'jeans', 'boots'],
    ronin=['head', 'hands', 'suit', 'under', 'ronin', 'guards2', 'boots'],
    street=['head', 'nape', 'hands', 'hoodie', 'cargos', 'kicks'])
def front(x_, z_):                                                    # the front of the body at (x, z); steps aside if a ray slips between two faces
    for e in (0, .0013, -.0017, .004, -.005, .009):
        for g_ in (0, .0021, -.0027):
            h = SB.ray_cast(Vector((x_ + e, -.4, z_ + g_)), Vector((0, 1, 0)), .6)
            if h[0]: return h
    return Vector((x_, -.08, z_)), Vector((0, -1, 0)), 0, 0
ROW = np.arange(NB); BIG = 9.; vary = lambda P, f=1.: (np.sin(P[:, 0] * 47 * f + P[:, 2] * 31 * f) * np.sin(P[:, 1] * 41 * f - P[:, 2] * 23 * f + 1.1) + .6 * np.sin(P[:, 2] * 71 * f + P[:, 0] * 39 * f + 2.) * np.sin(P[:, 1] * 29 * f + .5)) / 1.6
skinless = (~neck).astype(float)
def clip(P, Fs, X, f):                                               # keep the part where f > 0, cut exactly along f = 0
    P = list(P); X = list(X); f = list(f); em = {}; out = []
    for fc in Fs:
        if all(f[i] >= 0 for i in fc): out.append(tuple(fc)); continue
        if all(f[i] < 0 for i in fc): continue
        q = []
        for a, b_ in zip(fc, fc[1:] + fc[:1]):
            if f[a] >= 0: q.append(a)
            if (f[a] >= 0) != (f[b_] >= 0):
                k = (min(a, b_), max(a, b_))
                if k not in em: u = f[k[0]] / (f[k[0]] - f[k[1]]); em[k] = len(P); P.append(P[k[0]] + (P[k[1]] - P[k[0]]) * u); X.append(X[k[0]] + (X[k[1]] - X[k[0]]) * u); f.append(0.)
                q.append(em[k])
        if len(q) > 2: out.append(tuple(q))
    used = sorted({i for t_ in out for i in t_}); at = {v: i for i, v in enumerate(used)}; return A([P[i] for i in used]), [tuple(at[i] for i in t_) for t_ in out], A([X[i] for i in used]), A([f[i] for i in used])
class Spot:                                                          # what a cutting line may ask about each point
    def __init__(s, P, X):
        s.P = P; s.x, s.y, s.z = P.T; s.ax = np.abs(s.x); s.sg = np.where(s.x < 0, -1., 1.); s.M = P * A([1, 1, 1]); s.M[:, 0] = s.ax; w = X[:, 3:]; s.arm = w[:, 5:11].sum(1) + w[:, 17:21].sum(1); s.leg = w[:, 11:17].sum(1); s.uh = (s.M - wr) @ hd; s.isarm = (s.arm > .5) | ((s.ax > .24) & (s.z > .62))
    def limb(s, a, b_, front):                                       # along a limb, and round it from `front`, in metres
        ax = unit(b_ - a); q = s.M - a; t_ = q @ ax; q = q - t_[:, None] * ax; fr_ = unit(A(front) - ax * (A(front) @ ax)); sd = np.cross(ax, fr_); return t_, np.arctan2(q @ sd, q @ fr_), np.linalg.norm(q, axis=1)
    neckline = property(lambda s: J['nk'][2] + .052 + (s.y + .05) * .42 - s.z)
    armhole = property(lambda s: np.linalg.norm((s.M - (sh + A([.020, 0, -.045]))) / A([.075, .110, .098]), axis=1) - 1)
    neckhole = property(lambda s: np.linalg.norm((s.P - A([0, -.030, J['nk'][2] + .03])) / A([.078, .098, .085]), axis=1) - 1)
CACHE = {}
def body_at(it, sub):
    if (it, sub) not in CACHE:
        P = smooth(V, skinless * np.where((ax_ > .2) & (uh > -.01) & (z > .62), .25, .85), it) if it else V; m_ = ~neck | grow(neck, 2); ids, fs = cut(m_); X = np.hstack([normals(P, F)[ids], W[ids]]); P = P[ids]
        if sub: P, fs, X = refine(P, fs, X)
        CACHE[it, sub] = P, fs, X
    return CACHE[it, sub]
def shell(group, field, off, col, kind, it=6, sub=0, thick=.003, bone=None, m=(.6, 0, 0), curl=0.):
    P, fs, X = body_at(it, min(sub, 1))
    for more in range(sub, 0, -1):                                   # small pieces get a finer grid, only where they lie
        s = Spot(P, X); f = np.broadcast_to(field(s), (len(P),)).astype(float); sel = f > -.020
        if more > 1: fs = [t_ for t_ in fs if any(sel[i] for i in t_)]; ids = sorted({i for t_ in fs for i in t_}); at = {v: i for i, v in enumerate(ids)}; P, fs, X = refine(P[ids], [tuple(at[i] for i in t_) for t_ in fs], X[ids])
    s = Spot(P, X); f = np.broadcast_to(field(s), (len(P),)).astype(float); fs = [t_ for t_ in fs if any(f[i] > 0 for i in t_)]
    if not fs: print('INFO', ID, 'EMPTY', group); return
    P, fs, X, f = clip(P, fs, X, f); s = Spot(P, X); n_ = unit(X[:, :3]); o_ = np.broadcast_to(off(s, f) if callable(off) else off, (len(P),)).astype(float); w = np.clip(X[:, 3:], 0, 1)
    if bone is not None: w = bone(s) if callable(bone) else np.tile(only(bone), (len(P), 1))
    w = w / w.sum(1, keepdims=True); re_ = rim_of(fs); Q = P + n_ * o_[:, None]; Q[:, 2] = np.maximum(Q[:, 2], -.012); k = len(P); ri = sorted({i for e in re_ for i in e}); at = {v: k + i for i, v in enumerate(ri)}; Pi = P[ri] + n_[ri] * np.maximum(o_[ri] - thick, .0008)[:, None]
    GROUP[0] = group; c_ = col(s, f) if callable(col) else np.tile(A(col, float), (k, 1)); c_ = np.broadcast_to(c_, (k, 3)); piece(np.vstack([Q, Pi]), fs + [(b_, a, at[a], at[b_]) for a, b_ in re_], np.vstack([w, w[ri]]), np.vstack([c_, c_[ri] * .6]), kind, None, m)
sided = lambda l, r: (lambda s: np.where(s.x[:, None] > 0, only(l)[None], only(r)[None]))
both = lambda *bs: (lambda s: sum(np.where(s.x[:, None] > 0, only(l)[None], only(r)[None]) * k for l, r, k in bs))
def pad(t_, u, a, b_, p=3.): return (1 - (np.abs(u) / a) ** p - (np.abs(t_) / b_) ** p) * min(a, b_) * .5       # a plate with rounded corners; about metres from its edge
bev = lambda h, r=.007, base=.004: (lambda s, f: base + h * np.sqrt(np.clip(f / r, 0, 1) * (2 - np.clip(f / r, 0, 1))))
def sheet(group, fn, nu, nv, w, col, kind, thick=.003, m=(.4, 0, 0)):  # a free-standing panel: fn(u, v) gives a point and the way it faces
    P = []; Nn = []
    for i in range(nu):
        for j in range(nv): p, n_ = fn(i / (nu - 1), j / (nv - 1)); P.append(A(p, float)); Nn.append(unit(A(n_, float)))
    P = A(P); Nn = A(Nn); Fs = [(i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j + 1, i * nv + j + 1) for i in range(nu - 1) for j in range(nv - 1)]
    if np.mean([np.cross(P[f[1]] - P[f[0]], P[f[3]] - P[f[0]]) @ Nn[f[0]] for f in Fs]) < 0: Fs = [f[::-1] for f in Fs]
    k = len(P); GROUP[0] = group; c_ = A([col(i / (nu - 1), j / (nv - 1)) if callable(col) else col for i in range(nu) for j in range(nv)], float); piece(np.vstack([P, P - Nn * thick]), Fs + [tuple(i + k for i in f[::-1]) for f in Fs] + [(b_, a, a + k, b_ + k) for a, b_ in rim_of(Fs)], w, np.vstack([c_, c_ * .5]), kind, None, m)
def cord(group, path, r, w, col, kind, ns=6, m=(.6, 0, 0)):
    path = A(path); P = []; Fs = []; n = len(path); tn = unit(np.gradient(path, axis=0)); GROUP[0] = group
    for i in range(n): a = unit(np.cross(tn[i], A([.21, .33, .92]))); b_ = np.cross(tn[i], a); P += [path[i] + (a * math.cos(q) + b_ * math.sin(q)) * r for q in np.linspace(0, 2 * math.pi, ns + 1)[:-1]]
    for i in range(n - 1): Fs += [(i * ns + q, i * ns + (q + 1) % ns, (i + 1) * ns + (q + 1) % ns, (i + 1) * ns + q) for q in range(ns)]
    piece(P, Fs, w, col, kind, None, m)
trunk_w = lambda zc: (lambda u1, u2: only(0) * (1 - u1) + only(1) * u1 * (1 - u2) + only(2) * u2)(step(J['s1'][2] - .06, J['s1'][2] + .06, zc), step(J['s2'][2] - .07, J['s2'][2] + .07, zc))
torso_at = lambda path: np.repeat(np.vstack([trunk_w(p[2]) for p in path]), 5, 0)
def torso(s): u1 = step(J['s1'][2] - .06, J['s1'][2] + .06, s.z)[:, None]; u2 = step(J['s2'][2] - .07, J['s2'][2] + .07, s.z)[:, None]; return only(0) * (1 - u1) + only(1) * u1 * (1 - u2) + only(2) * u2
HZ, NZ, SZ = hip[2], J['nk'][2], sh[2]; COAL, INK_, GUN, STEEL = (.020, .021, .024), (.010, .011, .013), (.045, .050, .056), (.42, .43, .45); FR, OUTW = (0, -1, 0), (1, 0, .25); ABOVE = lambda s, v: np.where(s.isarm, BIG, v)
arc = lambda ang, r: ang * r

# ---------- shared: a close-fitting layer under the armour, gloves, boots ----------
shell('under', lambda s: np.minimum(np.minimum(s.armhole, s.neckhole) * .08 + .004, np.minimum(s.z - HZ - .135, NZ + .010 - s.z)) - s.isarm * BIG, .0045, COAL, CLOTH, it=16 if not fem else 24, sub=0, bone=torso, m=(.9, .3, 0))
shell('gloves', lambda s: np.where(s.isarm, s.uh + .055, -BIG), lambda s, f: .0020 + .0045 * step(-.012, -.05, s.uh), lambda s, f: np.where((s.uh > .045)[:, None], A([INK_]), A([GUN])), LEATHER, it=0, m=(.55, 0, 0))
def shoe(group, up_, sole, cap_, grow_, m, heel=0.):                 # a last built from the size of the foot, so no toes show
    q = V[(V[:, 0] > .02) & (V[:, 2] < az + .03) & (V[:, 0] < .3)]; sd_ = A([-fd[1], fd[0], 0]); sd_ = sd_ if sd_[0] > 0 else -sd_; l_ = (q - an) @ fd; w_ = (q - an) @ sd_; ts = np.linspace(l_.min() + .004, l_.max() - .004, 15); lo_, hi_, ht_ = [], [], []
    for t_ in ts: k = np.abs(l_ - t_) < .012; lo_.append(w_[k].min()); hi_.append(w_[k].max()); ht_.append(min(az + .022, q[k][:, 2].max()))
    lo_, hi_, ht_ = [np.convolve(np.pad(v_, 1, 'edge'), [.25, .5, .25], 'valid') for v_ in (lo_, hi_, ht_)]; ht_ = np.maximum(ht_, .030); P = []; Cc = []; nr_ = 20; ns_ = len(ts)
    for i, t_ in enumerate(ts):
        e = min(1, (1 - abs(2 * i / (ns_ - 1) - 1) ** 5) ** .5 + .28); c_ = (lo_[i] + hi_[i]) / 2; hw = ((hi_[i] - lo_[i]) / 2 + grow_) * e; top_ = (ht_[i] + grow_) * (.45 + .55 * e); tt = t_ + (grow_ * .9 if i == ns_ - 1 else -grow_ * .9 if i == 0 else 0)
        for a in np.linspace(0, 2 * math.pi, nr_, False):
            cx_, sz_ = math.cos(a), math.sin(a); cx_ = math.copysign(abs(cx_) ** .75, cx_); zz_ = .016 + (top_ - .016) * sz_ ** .85 if sz_ > 0 else .016 - .026 * abs(sz_) ** .4; wide = 1.07 if sz_ <= .001 else 1 - .30 * sz_ ** 2 * (1 if zz_ > .03 else .3); P.append(an * A([1, 1, 0]) + fd * tt + sd_ * (c_ + hw * cx_ * wide) + A([0, 0, zz_])); Cc.append(sole if sz_ <= .001 else cap_ if i > ns_ - 5 and cap_ is not None else up_)
    Fs = [(i * nr_ + a, i * nr_ + (a + 1) % nr_, (i + 1) * nr_ + (a + 1) % nr_, (i + 1) * nr_ + a) for i in range(ns_ - 1) for a in range(nr_)] + [tuple(range(nr_)), tuple(range((ns_ - 1) * nr_, ns_ * nr_))]; P = A(P); mid_ = P.reshape(ns_, nr_, 3).mean(1); GROUP[0] = group
    for sg_, b_ in ((1, 13), (-1, 16)):
        Q = P * A([sg_, 1, 1]); mm = Q.mean(0); F2 = []
        for n_, f in enumerate(Fs): c0 = Q[list(f)].mean(0); o_ = c0 - (mid_[min(n_ // nr_, ns_ - 1)] * A([sg_, 1, 1])) if n_ < len(Fs) - 2 else c0 - mm; F2.append(f if np.cross(Q[f[1]] - Q[f[0]], Q[f[2]] - Q[f[0]]) @ o_ > 0 else f[::-1])
        piece(Q, F2, only(b_), Cc, LEATHER, None, m)
shoe('boots', (.016, .014, .013), (.009, .009, .009), None, .011, (.42, 0, 0))
shell('boots', lambda s: np.where(s.isarm, -BIG, np.minimum(az + .125 - s.z, s.z - az + .030)), lambda s, f: .0115 + .003 * np.exp(-((s.z - az - .115) / .008) ** 2) + .0012 * vary(s.P, 2.), (.016, .014, .013), LEATHER, it=14, m=(.42, 0, 0))
for sd in (1, -1):
    for q in (.055, .078, .101):                                     # laces
        ring_ = [];
        for a in np.linspace(-.75, .75, 7): o_ = an * A([sd, 1, 1]) * A([1, 1, 0]) + A([0, 0, az + q]); dr = A([math.sin(a), -math.cos(a), 0]); h = SB.ray_cast(Vector(o_ + dr * .2), Vector(-dr), .2); ring_.append((A(h[0]) if h[0] else o_ + dr * .045) + dr * .0145)
        cord('boots', ring_, .0022, only(12 if sd > 0 else 15), (.10, .10, .10), CLOTH, 5)

# ---------- blackout: tactical armour with lit strips in your colour ----------
def chest(s): return np.where((s.y < .0) & ~s.isarm, pad(s.z - (SZ - .085), s.ax - .066, .058, .066, 4), -BIG)
shell('armor', chest, bev(.015, base=.006), GUN, PLATE, it=24, sub=1, bone=torso, m=(.42, .25, 0))
shell('armor', lambda s: np.where((s.y < 0) & ~s.isarm, np.abs(np.abs(s.z - (SZ - .100) - (s.ax - .02) * .35) - .0) * -1 + .0028, -BIG) - (np.abs(s.ax - .066) > .046) * BIG, .0225, (1, 1, 1), PAINT, it=24, sub=3, bone=torso, thick=.002, m=(.3, 1, 0))
for n_, zc in enumerate((SZ - .185, SZ - .228, SZ - .271)):
    shell('armor', lambda s: np.where((s.y < -.01) & ~s.isarm, pad(s.z - zc, s.ax - .040, .036 - .003 * n_, .019, 4), -BIG), bev(.010, .006, .006), GUN, PLATE, it=24, sub=1, bone=torso, m=(.42, .25, 0))
shell('armor', lambda s: np.where((s.y > .0) & ~s.isarm, pad(s.z - (SZ - .100), s.ax - .058, .054, .095, 4), -BIG), bev(.013, base=.006), GUN, PLATE, it=24, sub=1, bone=torso, m=(.42, .25, 0))
for k_ in range(5): shell('armor', lambda s: np.where((s.y > .0) & ~s.isarm, pad(s.z - (SZ - .02 - k_ * .044), s.x, .020, .018, 3), -BIG), bev(.015, .006, .006), COAL, PLATE, it=24, sub=1, bone=torso, m=(.35, .4, 0))
shell('armor', lambda s: np.where(~s.isarm, .022 - np.abs(s.z - HZ - .118), -BIG), .010, COAL, CLOTH, it=16, bone=torso, m=(.8, .3, 0))
for qx in (-.115, -.075, .075, .115):                                # pouches on the belt
    h = front(qx, HZ + .118)
    if h[0]: n_ = unit(A(h[1]) * A([1, 1, 0])); GROUP[0] = 'armor'; box(A(h[0]) + n_ * .020, (.017, .010, .024), np.cross(A([0, 0, 1.]), n_), n_, A([0, 0, 1.]), trunk_w(HZ + .118), (.030, .031, .033), CLOTH, (.85, .3, 0))
def limbpad(a, b_, front, tc, half, width, group='guards', h=.013, base=.006, col=GUN, kind=PLATE, bone=(0, 0), it=12, arm=True, m=(.42, .25, 0), p=4., trim=None):
    f = lambda s: (lambda t_, g_, r_: np.where((s.isarm if arm else (~s.isarm & (s.z < HZ - .02))) & (r_ < .17), pad(t_ - tc, g_ * np.minimum(r_, .09), width, half, p), -BIG))(*s.limb(a, b_, front)); shell(group, f, bev(h, base=base), col, kind, it=it, sub=1, bone=sided(*bone), m=m)
    if trim: g = lambda s: (lambda t_, g_, r_: np.where((s.isarm if arm else (~s.isarm & (s.z < HZ - .02))) & (r_ < .17), pad(t_ - tc, g_ * np.minimum(r_, .09), *trim, 4), -BIG))(*s.limb(a, b_, front)); shell(group, g, base + h + .0018, (1, 1, 1), PAINT, it=it, sub=3, bone=sided(*bone), thick=.002, m=(.3, 1, 0))
La, Lf = np.linalg.norm(el - sh), np.linalg.norm(wr - el); Lt, Ls = np.linalg.norm(kn - hip), np.linalg.norm(an - kn)
limbpad(sh, el, OUTW, .010, .058, .078, h=.017, base=.008, bone=(5, 8), trim=(.030, .0028)); limbpad(sh, el, OUTW, .092, .026, .050, h=.010, base=.007, bone=(5, 8), col=COAL)
limbpad(el, wr, (1, .5, .4), Lf * .52, Lf * .36, .040, h=.010, bone=(6, 9), trim=(.0028, Lf * .22)); limbpad(sh, el, (.3, 1, -.3), La - .004, .030, .030, h=.012, bone=(6, 9), col=COAL)
limbpad(hip, kn, (.45, -1, 0), Lt * .50, .085, .052, h=.011, bone=(11, 14), arm=False); limbpad(kn, an, FR, .000, .050, .046, h=.018, base=.007, bone=(12, 15), arm=False, col=COAL); limbpad(kn, an, FR, .185, .105, .040, h=.010, bone=(12, 15), arm=False, trim=(.0028, .070))

# ---------- outlaw: a biker jacket worn open, a tee, jeans ----------
CZ = lambda s: s.neckline - .034
shell('tee', lambda s: ABOVE(s, np.minimum(np.minimum(CZ(s) - .004, s.z - HZ - .035), np.minimum(.094 - s.ax, -.01 - s.y))) - s.isarm * 2 * BIG, .0050, (.60, .59, .57), CLOTH, it=14, m=(.95, 0, 0))
gap_ = lambda s: .014 + .046 * step(HZ + .20, NZ - .02, s.z)
def jac(s): return np.where(s.isarm, -.006 - s.uh, np.minimum(np.minimum(s.neckline - .004, s.z - HZ - .030), np.where(s.y < -.0, s.ax - gap_(s), BIG)))
shell('jacket', jac, lambda s, f: .0135 + .0035 * vary(s.P) + .004 * step(NZ - .03, NZ + .04, s.z) * ~s.isarm + .006 * np.exp(-((s.z - HZ - .045) / .016) ** 2) * ~s.isarm + .003 * step(-.06, -.01, s.uh) * s.isarm - .002 * step(SZ, SZ - .1, s.z) * s.isarm, (.017, .015, .015), LEATHER, it=12, sub=1, thick=.006, m=(.36, 0, 0))
for sg_ in (1, -1):                                                  # the zip down each edge, then lapels folded back
    pz = []
    for zq in np.linspace(HZ + .034, SZ - .125, 12): h = front(sg_ * (.014 + .046 * float(step(HZ + .20, NZ - .02, zq)) + .0035), zq); pz.append(A(h[0]) + A([0, -.0195, 0]))
    cord('jacket', pz, .0030, torso_at(pz), STEEL, PLATE, 5, (.3, 1, 0))
    def lap(u, v, sg_=sg_):
        zq = NZ + .012 - u * .165; x0 = .014 + .046 * float(step(HZ + .20, NZ - .02, zq)); wd = .052 * math.sin(math.pi * min(1, .16 + u * .92)) ** .8 + .004; xq = x0 + v * wd; h = front(sg_ * xq, zq + v * .012); p = A(h[0]) if h[0] else A([sg_ * xq, -.08, zq]); return p + A([0, -1, 0]) * (.0185 + .006 * math.sin(math.pi * v)), (sg_ * .15, -1, .1)
    sheet('jacket', lap, 12, 5, trunk_w(SZ), (.021, .019, .019), LEATHER, .003, (.34, 0, 0))
    a_, b_ = A([sg_ * .062, 0, HZ + .125]), A([sg_ * .115, 0, HZ + .165]); pz = []                                  # a slanted zip pocket
    for t_ in np.linspace(0, 1, 7): q = a_ + (b_ - a_) * t_; h = front(q[0], q[2]); pz.append(A(h[0]) + A(h[1]) * .0175)
    cord('jacket', pz, .0022, trunk_w(HZ + .14), STEEL, PLATE, 5, (.3, 1, 0))
low = lambda s, zb: np.where(s.isarm, -BIG, np.minimum(HZ + .085 - s.z, s.z - zb))
def jean_off(s, f): return .0085 + .0095 * step(HZ, kz + .06, s.z) + .0065 * step(kz, az + .05, s.z) + .0040 * vary(s.P, 1.2) * step(HZ + .05, HZ - .1, s.z) + .0030 * np.sin(s.z * 210 + s.x * 40) * np.exp(-((s.z - az - .085) / .035) ** 2)
shell('jeans', lambda s: low(s, az + .045), jean_off, lambda s, f: A([(.030, .046, .082)]) * (1 + .9 * np.exp(-((s.z - HZ + .17) / .10) ** 2) * (s.y < 0) + .5 * np.exp(-((s.z - kz) / .05) ** 2) * (s.y < 0))[:, None], CLOTH, it=10, thick=.004, m=(.9, .1, 0))
shell('jeans', lambda s: np.where(~s.isarm, .0165 - np.abs(s.z - HZ - .068), -BIG), .0150, (.050, .026, .014), LEATHER, it=10, m=(.4, 0, 0))
h = front(.0013, HZ + .068); GROUP[0] = 'jeans'; box(A(h[0]) + A([0, -.0170, 0]), (.024, .003, .017), A([1., 0, 0]), A([0, 1., 0]), A([0, 0, 1.]), trunk_w(HZ + .068), STEEL, PLATE, (.25, 1, 0))

# ---------- ronin: lacquered plates in your colour, laced in rows ----------
GOLD = (.62, .40, .13)
rowz = np.linspace(HZ + .125, SZ - .045, 6); rh = (rowz[1] - rowz[0])
for i, zc in enumerate(rowz):
    f = lambda s, zc=zc: np.where(s.isarm, -BIG, np.minimum(np.minimum(s.armhole, s.neckhole) * .08 + .001, np.minimum(rh * .60 - np.abs(s.z - zc), NZ - s.z)))
    shell('ronin', f, lambda s, f, zc=zc: .010 + .0075 * (zc + rh * .6 - s.z) / rh, lambda s, f, zc=zc: np.where(((s.z - zc < -rh * .60 + .0045) | (np.minimum(s.armhole, s.neckhole) * .08 < .003))[:, None], A([GOLD]), A([(.95, .95, .95)]) * (.72 + .28 * (np.abs(((np.arctan2(s.x, -s.y) * 11) % 1) - .5) > .07))[:, None]), PAINT, it=24, sub=1, bone=torso, thick=.004, m=(.26, 0, .7))
def lames(group, at_, w, wide, n_, lh, rows_=None):                  # a hanging panel of overlapping slats: at_(u, d) -> point, facing
    for r in range(n_):
        def fn(u, v, r=r):
            p, n__ = at_(u * 2 - 1, r * lh + v * lh * 1.22); n__ = unit(A(n__, float)); return A(p) + n__ * (.0055 * v + .001 * r), n__
        sheet(group, fn, 9, 4, w, lambda u, v: GOLD if v > .8 or u < .05 or u > .95 else A([.9, .9, .9]) * (.75 + .25 * (abs((u * 6) % 1 - .5) > .10)), PAINT, .003, (.26, 0, .7))
ad_ = unit(el - sh); ot = unit(A([1, 0, .0]) - ad_ * ad_[0]); bk = np.cross(ad_, ot)
for sd, b5 in ((1, 5), (-1, 8)):
    def sode(u, d, sd=sd): a = u * 1.05; c_ = sh + ad_ * (d - .052); r = .080 + .010 * abs(u); dr = ot * math.cos(a) + bk * math.sin(a); return (c_ + dr * r) * A([sd, 1, 1]), dr * A([sd, 1, 1])
    lames('ronin', sode, only(b5) * .75 + only(2) * .25, 0, 5, .030)
wx, wy = [np.ptp(V[(np.abs(z - HZ - .05) < .02) & (ax_ < .2)][:, i]) / 2 for i in (0, 1)]; wy0 = V[(np.abs(z - HZ - .05) < .02) & (ax_ < .2)][:, 1].mean()
for k_ in range(6):
    ac = (k_ + .5) * math.pi / 3; lb = 11 if math.sin(ac) > 0 else 14; mix_ = only(0) * .5 + only(lb) * .5
    def skirt(u, d, ac=ac): a = ac + u * .47; fl = .024 + d * .22; dr = A([math.sin(a), -math.cos(a), 0]); return A([math.sin(a) * (wx + fl), wy0 - math.cos(a) * (wy + fl), HZ + .088 - d]), dr + A([0, 0, -.2])
    lames('ronin', skirt, mix_, 0, 5, .032)
shell('ronin', lambda s: np.where(~s.isarm, .026 - np.abs(s.z - HZ - .108), -BIG), lambda s, f: .0215 + .002 * np.sin(s.z * 520), (.030, .028, .030), CLOTH, it=16, sub=1, bone=torso, m=(.9, 0, 0))
kx = front(.0013, HZ + .108); kp = A(kx[0]) + A([0, -.028, 0]); GROUP[0] = 'ronin'; box(kp, (.017, .009, .021), A([1., 0, 0]), A([0, 1., 0]), A([0, 0, 1.]), trunk_w(HZ + .108), (.05, .046, .05), CLOTH, (.9, 0, 0))
for sg_ in (1, -1): sheet('ronin', lambda u, v, sg_=sg_: (kp + A([sg_ * (.006 + u * .030) + (v - .5) * .024, -.004 - .010 * math.sin(u * 2.5), -.012 - u * .150]), (0, -1, 0)), 7, 3, only(0) * .6 + only(11 if sg_ > 0 else 14) * .4, (.045, .042, .045), CLOTH, .002, (.9, 0, 0))
shell('ronin', lambda s: low(s, kz - .13), lambda s, f: .010 + .016 * step(HZ, kz, s.z) - .018 * step(kz - .09, kz - .13, s.z) + .0045 * vary(s.P, 1.3) * step(HZ, HZ - .12, s.z), (.016, .017, .022), CLOTH, it=14, sub=0, thick=.004, m=(.95, .2, 0))
for g in (-1, 0, 1): limbpad(el, wr, unit(A([1, .5 + g * .85, .4])), Lf * .52, Lf * .36, .0125, 'guards2', .006, .005, (.9, .9, .9), PAINT, (6, 9), m=(.26, 0, .7)); limbpad(kn, an, (g * .75, -1, 0), .19, .115, .0135, 'guards2', .007, .008, (.9, .9, .9), PAINT, (12, 15), arm=False, m=(.26, 0, .7))
for q in (.30, .74): limbpad(el, wr, (1, .5, .4), Lf * q, .0055, .062, 'guards2', .003, .012, GOLD, PLATE, (6, 9), m=(.3, 1, 0), p=6)
for q in (.11, .27): limbpad(kn, an, FR, q, .0055, .062, 'guards2', .003, .015, GOLD, PLATE, (12, 15), arm=False, m=(.3, 1, 0), p=6)

# ---------- street: a big hoodie, cargo pants, sneakers ----------
HOOD = (.060, .062, .068)
def hoo(s): return np.where(s.isarm, .004 - s.uh, np.minimum(s.neckline - .020, s.z - HZ + .030))
def hoo_off(s, f): rib = step(-.050, -.030, s.uh) * s.isarm; hem = step(HZ + .025, HZ + .012, s.z) * ~s.isarm; return .0195 + .006 * vary(s.P, .8) + .007 * step(-.13, -.05, s.uh) * s.isarm * (1 - rib) - .015 * rib + .006 * step(HZ + .10, HZ + .03, s.z) * ~s.isarm * (1 - hem) - .008 * hem + .0008 * np.sin(np.arctan2(s.y, s.x) * 90) * hem
shell('hoodie', hoo, hoo_off, lambda s, f: A([HOOD]) * np.where(s.isarm & (s.uh > -.030) | ~s.isarm & (s.z < HZ + .010), .72, 1.)[:, None], CLOTH, it=22, thick=.006, m=(.95, 0, 0))
def pocket(s): return np.where((s.y < 0) & ~s.isarm, np.minimum(.036 - np.abs(s.z - HZ - .095), .108 - s.ax - .75 * np.maximum(0, s.z - HZ - .080)), -BIG)
shell('hoodie', pocket, lambda s, f: .0275 + .003 * step(0, .01, f), tuple(q * 1.05 for q in HOOD), CLOTH, it=22, sub=1, bone=torso, thick=.004, m=(.95, 0, 0))
def mark(s):                                                         # a lightning bolt on the chest, in your colour
    X_, Y_ = s.x / .034, (s.z - (SZ - .095)) / .050; a = np.minimum(np.minimum(.36 * (1 - Y_) - np.abs(X_ - .10 - Y_ * .30) * 1., Y_ + .12), 1 - Y_); b2 = np.minimum(np.minimum(.36 * (1 + Y_) - np.abs(X_ + .10 - Y_ * .30), .12 - Y_), 1 + Y_); return np.where((s.y < 0) & ~s.isarm, np.maximum(a, b2) * .02, -BIG)
shell('hoodie', mark, lambda s, f: .0195 + .006 * vary(s.P, .8) + .0022, (1, 1, 1), PAINT, it=22, sub=3, bone=torso, thick=.0012, m=(.7, 0, 0))
def hood(u, v):                                                      # the hood lying down round the neck
    a = (u - .5) * 2 * 2.55; k = math.cos(a / 2.55 * math.pi / 2) ** .7 if abs(a) < 2.55 else 0; rt = .017 + .026 * k; ps = -1.1 + v * 4.6; cz = NZ + .020 + .012 * k - .030 * (1 - k); R_ = .078 + .016 * k; dr = A([math.sin(a), math.cos(a), 0]); c_ = A([0, .004, cz]) + dr * R_ * A([1.03, 1.08, 1]); n_ = dr * math.cos(ps) + A([0, 0, 1.]) * math.sin(ps); return c_ + n_ * rt * A([1, 1, .85]), n_
sheet('hoodie', hood, 29, 11, only(2) * .85 + only(3) * .15, lambda u, v: A(HOOD) * (.55 if v > .8 else 1.05), CLOTH, .004, (.95, 0, 0))
for sg_ in (1, -1):
    pc = []
    for t_ in np.linspace(0, 1, 7): q = (sg_ * (.026 + .006 * t_), NZ - .018 - .115 * t_); h = front(q[0], q[1]); pc.append(A(h[0]) + A([0, -.030, 0]))
    cord('hoodie', pc, .0024, only(2), (.55, .55, .53), CLOTH, 6)
def cargo_off(s, f): return .0125 + .011 * step(HZ, kz + .05, s.z) + .004 * step(kz, az + .06, s.z) + .005 * vary(s.P, 1.1) * step(HZ, HZ - .12, s.z) - .013 * step(az + .062, az + .045, s.z) + .003 * np.sin(s.z * 190 + s.y * 50) * np.exp(-((s.z - az - .10) / .04) ** 2)
KHK = (.088, .080, .058)
shell('cargos', lambda s: low(s, az + .030), cargo_off, KHK, CLOTH, it=14, thick=.005, m=(.95, .2, 0))
for tc, hh2 in ((Lt * .62, .062), (Lt * .62 - .046, .018)): limbpad(hip, kn, (1, -.1, 0), tc, hh2, .052, 'cargos', .007 + .003 * (hh2 < .03), .0225, tuple(q * (1.06 if hh2 > .03 else .92) for q in KHK), CLOTH, (11, 14), it=14, arm=False, m=(.95, .2, 0), p=6)
shoe('kicks', (.030, .031, .034), (.78, .77, .74), (.70, .69, .67), .010, (.6, 0, 0))
shell('kicks', lambda s: np.where(s.isarm, -BIG, np.minimum(az + .034 - s.z, s.z - az + .030)), lambda s, f: .0105 + .003 * step(az + .005, az + .03, s.z), (.030, .031, .034), CLOTH, it=14, m=(.9, 0, 0))
shell('kicks', lambda s: np.where(s.isarm, -BIG, np.minimum(az + .034 - s.z, s.z - az - .018)), .0148, (1, 1, 1), PAINT, it=14, sub=2, thick=.002, m=(.5, 0, 0))
shell('kicks', lambda s: np.where(s.isarm, -BIG, np.minimum(az + .075 - s.z, s.z - az - .01)), .0030, (.70, .70, .68), CLOTH, it=8, m=(.95, 0, 0))
print('INFO', ID, 'clothes', {g: sum(len(p['P']) for p in parts if p['G'] == g) for g in dict.fromkeys(p['G'] for p in parts)})
