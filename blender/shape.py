# Makes the riders look like athletes, not mannequins. Needs only Python, numpy and scipy, not Blender. Run it last, after surf.py, dress.py and vest.py:
#   python3 blender/shape.py
# Slimmer arms, muscle under the cloth, skin that meets at the ankles and wrists, hair combed into locks, eyebrows made of hairs, and soft shade in every fold.
# One rule moves every point by where it is on the resting body, so skin, outfits and vest all move together and nothing pokes through.
import json, re, base64, sys, os
import numpy as np
from scipy.spatial import cKDTree
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mod'); SKIN, HAIR, EYE, BROW, DONE = 0, 4, 6, 12, 1
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); A = lambda *v: np.array(v, float)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); bump = lambda x, w: np.exp(-(x / w) ** 2)
BUILD = dict(grayson=(1., 1.), tanner=(1., 1.), caitlin=(.45, .40))                # how much to slim the arms, how much muscle to show
def read(name):
    s = open(os.path.join(HERE, 'rider-%s.js' % name)).read(); i = s.index('.add(') + 5; meta, e = json.JSONDecoder().raw_decode(s, i); v, x = re.findall(r'"([A-Za-z0-9+/=]{100,})"', s[e:])
    V = np.frombuffer(base64.b64decode(v), np.uint8).reshape(-1, 28).copy(); I = np.frombuffer(base64.b64decode(x), '<u2'); out = {}
    for g, (a, k, b) in meta['groups'].items(): u, f = np.unique(I[a:a + k].astype(int) + b, return_inverse=True); out[g] = [V[u], f.reshape(-1, 3)]
    return s, i, meta, out
place = lambda V: V[:, :6].copy().view('<i2').reshape(-1, 3) / 16000.
def put(V, P): V[:, :6] = np.round(P * 16000).astype('<i2').view(np.uint8).reshape(-1, 6)
facing = lambda V: unit(V[:, 8:11].copy().view(np.int8).astype(float))
def face(V, N): V[:, 8:11] = np.round(unit(N) * 127).astype(np.int8).view(np.uint8).reshape(-1, 3)
def along(V, T):                                                     # which way a strand runs, folded into the two spare bytes after the place; engine.js unfolds it
    T = T / np.maximum(np.abs(T).sum(1, keepdims=True), 1e-9); lo = T[:, 2] < 0; q = T[:, :2].copy(); q[lo] = (1 - np.abs(T[lo][:, 1::-1])) * np.where(T[lo][:, :2] >= 0, 1, -1); V[:, 6:8] = np.round(q * 127).astype(np.int8).view(np.uint8)
def pieces(n, F):
    l = np.arange(n)
    while True:
        m = l.copy()
        for a, b in ((0, 1), (1, 2), (2, 0)): np.minimum.at(m, F[:, a], m[F[:, b]]); np.minimum.at(m, F[:, b], m[F[:, a]])
        m = m[m]
        if (m == l).all(): return l
        l = m
def weld(P): return np.unique(np.round(P * 8000).astype(int), axis=0, return_inverse=True)[1].reshape(-1)
def normals(P, F, w): n = np.zeros((w.max() + 1, 3)); c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); [np.add.at(n, w[F[:, i]], c) for i in range(3)]; return unit(n)[w]
def share(V, bones): return (V[:, 16:20] / 255. * np.isin(V[:, 12:16], bones)).sum(1)

def body(V, R, thin, firm, g):                                        # where every point goes
    P = place(V); N = facing(V); s = np.where(P[:, 0] < 0, -1., 1.); q = P * [1, 1, 1]; q[:, 0] = np.abs(P[:, 0]); M = N.copy(); M[:, 0] *= s; D = np.zeros_like(P); sh, el, wr, kn, an, hip = (np.array(R[k]) for k in ('sh', 'el', 'wr', 'kn', 'an', 'hip')); nk = R['nk'][1]
    # arms: the upper arm loses the most, the wrist nothing
    for a, b, bones, at, k in ((sh, el, (5, 8), (-.25, 0, .15, .32, .50, .66, .82, 1.), (0, .07, .13, .17, .19, .15, .13, .08)), (el, wr, (6, 9), (0, .04, .13, .26, .45, .75, .95), (.08, .02, -.12, .02, .07, .05, 0))):
        d = b - a; L = np.linalg.norm(d); d = d / L; t = (q - a) @ d / L; o = q - a - ((q - a) @ d)[:, None] * d; D -= o * (np.interp(t, at, k) * share(V, bones) * thin)[:, None]
    x, y, z = q[:, 0], q[:, 1], q[:, 2]; h = y - nk; arm = share(V, (5, 6, 7, 8, 9, 10, 17, 18, 19, 20)); trunk = 1 - arm; front = step(-.1, .5, M[:, 2]) * trunk; back = step(-.1, .5, -M[:, 2]) * trunk
    D[:, 0] -= x * trunk * .045 * thin * bump(h + .40, .085)           # a waist
    if firm > .7:                                                     # chest and stomach of an athletic man, gently
        pec = bump(x - .082, .052) * step(-.275, -.225, h) * (1 - step(-.16, -.05, h)); D += M * (front * (.0075 * pec - .0030 * bump(x, .016) * step(-.30, -.24, h) * (1 - step(-.12, -.06, h)) - .0030 * bump(h + .275, .020) * bump(x - .07, .07) - .0020 * bump(x, .014) * step(-.46, -.42, h) * (1 - step(-.32, -.28, h)) + .0022 * bump(x - .040, .026) * step(-.44, -.36, h) * (1 - step(-.32, -.28, h))))[:, None]
    D += M * (firm * back * (-.0065 * bump(x, .018) * step(-.50, -.42, h) * (1 - step(-.10, -.02, h)) + .0040 * bump(x - .042, .026) * step(-.50, -.44, h) * (1 - step(-.28, -.18, h)) + .0055 * bump(x - .085, .036) * bump(h + .140, .060) - .0030 * bump(x - .085, .05) * bump(h + .235, .026)))[:, None]      # spine, the long muscles beside it, shoulder blades
    leg = share(V, (11, 12, 14, 15)); f = (y - an[1]) / (kn[1] - an[1]); knee = y - kn[1]
    if g != 'trunks':
        D += M * (leg * firm ** .5 * (step(0, .7, -M[:, 2]) * (.0060 * bump(f - .70, .16) - .0025 * bump(f - .28, .13) - .0030 * bump(knee, .030)) + step(.1, .8, M[:, 2]) * (.0032 * bump(knee - .006, .024) - .0030 * bump(knee + .044, .018) - .0022 * bump(knee - .050, .020) + .0035 * bump(knee - .16, .07))))[:, None]      # calf, hollow of the knee, kneecap, the front of the thigh
        t = (q - sh) @ unit(el - sh) / np.linalg.norm(el - sh); u = unit(np.cross(unit(el - sh), [0, 0, 1.])); u = u * np.sign(u[0]); out = M @ u; up = share(V, (5, 8)); D += M * (up * firm * (.0035 * bump(t - .20, .13) * step(.2, .9, out) - .0035 * bump(t - .47, .07) * step(.1, .8, np.abs(out)) + .0030 * bump(t - .62, .13) * step(.3, .9, M[:, 2]) + .0025 * bump(t - .45, .16) * step(.3, .9, -M[:, 2])))[:, None]      # shoulder, biceps, triceps
    if g == 'limbs': D -= M * (.0035 * share(V, (5, 8)) * (1 - step(.615, .69, (q - sh) @ unit(el - sh) / np.linalg.norm(el - sh))))[:, None]      # what a sleeve or a leg covers sits deeper, so it never shows through
    if g == 'legs': D -= M * (.0035 * step(.070, .092, knee))[:, None]
    D[:, 0] *= s; return P + D
def moved(V, F, Q): P = place(V); w = weld(P); n = normals(Q, F, w) - normals(P, F, w); N = facing(V) + n; put(V, Q); face(V, N)

def cover(V, F, res=.0035, C=None):                                           # points spread thickly over a piece, with the way each one faces and its paint
    P, N, C = place(V)[F], facing(V)[F], (V[:, 20:24].astype(float) if C is None else C)[F]; big = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1); m = np.clip(np.ceil(np.sqrt(big) / res), 1, 12).astype(int); out = []
    for k in np.unique(m): i, j = np.meshgrid(np.arange(k + 1), np.arange(k + 1)); o = (i + j) <= k; i, j = i[o] / k, j[o] / k; w = np.stack([1 - i - j, i, j]); out.append([np.einsum('kq,nkc->nqc', w, a[m == k]).reshape(-1, a.shape[2]) for a in (P, N, C)])
    P, N, C = (np.vstack(a) for a in zip(*out)); return P, unit(N), C
def onto(P, m, T, NT, want, k):                                       # pulls the points m to `want` above the nearest place on another piece, by k
    o = cKDTree(T).query(P[m])[1]; P[m] += ((T[o] + NT[o] * want[:, None]) - P[m]) * k[:, None]; return o
def meet(limb, end, a, b):                                            # the open end of a bare arm or leg runs into the hand or foot, so no edge shows
    V, F = limb; E, EF = end; P, N = place(V), facing(V); w = weld(place(E)); NE = normals(place(E), EF, w); E2 = E.copy(); face(E2, NE); T, NT, CT = cover(E2, EF); Q = place(E); NF = facing(E)
    for sg in (1, -1):
        d = unit((b - a) * [sg, 1, 1]); m = np.where(P[:, 0] * sg > 0)[0]; far = (P[m] @ d).max() - P[m] @ d; m, far = m[far < .06], far[far < .06]; k = 1 - step(.024, .06, far); t = T[:, 0] * sg > 0; o = onto(P, m, T[t], NT[t], -.0018 + .0028 * step(.002, .022, far), k)
        N[m] = unit(N[m] * (1 - k[:, None]) + NT[t][o] * k[:, None]); V[m, 20:24] = np.round(V[m, 20:24] * (1 - k[:, None]) + CT[t][o] * k[:, None])
        e = np.where(Q[:, 0] * sg > 0)[0]; h = Q[e] @ d; own = 1 - step(.03, .055, h - h.min()); NF[e] = unit(NF[e] * (1 - own[:, None]) + NE[e] * own[:, None]); Q[e] -= NE[e] * (.0030 * (1 - step(0, .016, h - h.min())))[:, None]      # and the hidden edge of the hand or foot sinks under it
    put(V, P); face(V, N); put(E, Q); face(E, NF)
def calm(V, F, nk):                                                   # irons out the dents round the collar bones, where the vest used to press
    P = place(V); w = weld(P); n = w.max() + 1; e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.vstack([e, e[:, ::-1]]); a, b = w[e[:, 0]], w[e[:, 1]]; deg = np.maximum(np.bincount(a, minlength=n), 1)[:, None]; Q = np.zeros((n, 3)); Q[w] = P; h = Q[:, 1] - nk; k = (step(-.17, -.10, h) * (1 - step(.055, .062, h)) * (1 - step(.15, .20, np.abs(Q[:, 0]))))[:, None]
    for f in (.55, -.57) * 9: Q += k * f * (np.stack([np.bincount(a, Q[b, i], n) for i in range(3)], 1) / deg - Q)
    return Q[w]
def follow(V, F, suit):                                                # every piece bends exactly as the wetsuit it was cut from does
    S, SF = suit; W = np.zeros((len(S), 23)); [np.add.at(W, (np.arange(len(S)), S[:, 12 + i]), S[:, 16 + i] / 255.) for i in range(4)]; T, _, C = cover(S, SF, .005, W); P = place(V)
    o = cKDTree(T).query(P)[1]; W = C[o]; b = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, b, 1); w = np.round(w / w.sum(1, keepdims=True) * 255); w[:, 0] += 255 - w.sum(1); b[w == 0] = 0; V[:, 12:16] = b; V[:, 16:20] = w
def loosen(V, R):                                                     # the top of each arm hangs on a bone that does not twist (23 and 24 in mod/people.js), handing over to the real one towards the elbow
    P = place(V) * [1, 1, 1]; P[:, 0] = np.abs(P[:, 0]); sh, el = np.array(R['sh']), np.array(R['el']); t = (P - sh) @ unit(el - sh) / np.linalg.norm(el - sh); f = step(.10, .92, t); g = step(.62, .90, t); W = np.zeros((len(V), 25)); [np.add.at(W, (np.arange(len(V)), V[:, 12 + i]), V[:, 16 + i] / 255.) for i in range(4)]
    of = W[:, 5:11].sum(1) + W[:, 17:21].sum(1); clear = step(.42, .60, t) * (of > .5); W[:, :5] *= (1 - clear)[:, None]; W[:, 5:11] *= (1 - step(.55, .75, t) * (of <= .5) * (of > 0))[:, None]; W /= np.maximum(W.sum(1, keepdims=True), 1e-6)      # below the armpit the arm and the chest let go of each other
    for a, b in ((5, 6), (8, 9)): W[:, a] += W[:, b] * (1 - g); W[:, b] *= g      # and a bent elbow does not drag the sleeve down with it
    for a, b in ((5, 23), (8, 24)): W[:, b] = W[:, a] * (1 - f); W[:, a] *= f
    m = of > 0; b = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, b, 1); w = np.round(w / w.sum(1, keepdims=True) * 255); w[:, 0] += 255 - w.sum(1); b[w == 0] = 0; V[m, 12:16] = b[m]; V[m, 16:20] = w[m]
def tuck(V, vest):                                                    # the suit sinks a little where the vest lies on it
    P = place(V); N = facing(V); T, NT, _ = cover(*vest); o = cKDTree(T).query(P)[1]; d = T[o] - P; h = (d * N).sum(1); side = np.linalg.norm(d - N * h[:, None], axis=1); near = cKDTree(P); on = (h > -.012) & (h < .03) & (side < .0045); deep = np.array([on[q].mean() for q in near.query(P, 7)[1]]); put(V, P - N * (on * (.0030 + .0045 * deep))[:, None])
def above(P, suit): T, N, _ = suit; o = cKDTree(T).query(P)[1]; return ((P - T[o]) * N[o]).sum(1), N[o]      # how far a point is off the cloth under it
def collar(V, neck, nk):                                              # a neoprene or lycra collar sits close round the neck
    P = place(V); h = P[:, 1] - nk; m = np.where((h > .012) & (np.abs(P[:, 0]) < .09))[0]; T, NT, _ = neck; k = step(.012, .040, h[m]); Q = P.copy(); onto(Q, m, T, NT, np.full(len(m), .0042), k); Q[m, 1] = P[m, 1]; put(V, Q)

def hair(V, F, name):
    l = pieces(len(V), F); u, c = np.unique(l, return_counts=True); P = place(V); N = facing(V); mid = A(0, 1.67, .03); T = np.tile(A(0, -1, 0), (len(V), 1)); kind = V[:, 27]; long_ = name == 'caitlin'; S = []
    for k, n in zip(u, c):
        m = np.where(l == k)[0]
        if kind[m[0]] == HAIR and n in (18, 34): S.append(m)
        elif kind[m[0]] == HAIR and n == 60:                          # an eyebrow, four rows of fifteen from the nose out: cut into single hairs by person()
            V[m, 27] = BROW; V[m, 25] = np.repeat(np.arange(4), 15) * 85; V[m, 26] = np.tile(np.round(np.linspace(0, 255, 15)), 4)
        elif kind[m[0]] == EYE and n == 6: o = P[m].mean(0); P[m] = o + (P[m] - o) * .62
    S = np.array(S); C = P[S].reshape(len(S), -1, 2, 3); mid_ = C.mean(2); wide = np.linalg.norm(C[:, :, 0] - C[:, :, 1], axis=2); side = C[:, :, 1] - C[:, :, 0]; up = unit(N[S].reshape(len(S), -1, 2, 3).mean(2)); r = mid_.shape[1]; v = np.linspace(0, 1, r)
    for _ in range(3 if long_ else 5): mid_[:, 1:-1] = mid_[:, 1:-1] * .5 + .25 * (mid_[:, 2:] + mid_[:, :-2])      # the kinks come out
    lead = mid_[np.arange(0, len(S), 6 if long_ else 5)]; root = lead[:, 1]; q = np.argmin(np.linalg.norm(mid_[:, None, 1] - root[None], axis=2), 1)                                                    # locks: each strip leans to a leader nearby, more towards its tip
    mid_ += (lead[q] - mid_) * ((.50 if long_ else .62) * v ** 1.6)[None, :, None] * (np.linalg.norm(lead[q] - mid_, axis=2) < (.10 if long_ else .035))[:, :, None]
    t = unit(np.gradient(mid_, axis=1)); sd = unit(np.cross(t, up)); sd *= np.where((sd * side).sum(2, keepdims=True).mean(1, keepdims=True) < 0, -1, 1); sd = unit(sd + .22 * unit(side)); w = wide * np.interp(v, [0, .15, .6, 1], [.80, 1.05, 1.0, .75]); up = unit(up - t * (up * t).sum(2, keepdims=True))
    for j, g_ in ((0, -.5), (1, .5)): P[S[:, j::2]] = mid_ + sd * (w * g_)[:, :, None]; N[S[:, j::2]] = unit(up + sd * g_ * .9); T[S[:, j::2]] = t
    cap = np.isin(l, u[c > 2000]) & (kind == HAIR); g_ = unit(P - mid); T[cap] = unit(A(0, -1, -.25) - g_ * (g_ @ A(0, -1, -.25))[:, None])[cap]
    put(V, P); face(V, N); along(V, T)

def head(V, F, R, name):
    kind = V[:, 27]; l = pieces(len(V), F); _, back, c = np.unique(l, return_inverse=True, return_counts=True); skin = (kind == SKIN) & (c[back] > 3000); P = place(V); w = weld(P); n = w.max() + 1
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = e[skin[e].all(1)]; e = np.vstack([e, e[:, ::-1]]); a, b = w[e[:, 0]], w[e[:, 1]]; deg = np.maximum(np.bincount(a, minlength=n), 1); occ = np.zeros(n); occ[w] = V[:, 23]; own = occ.copy()
    for _ in range(4): occ = .4 * occ + .6 * np.bincount(a, occ[b], n) / deg      # shade left in blotches by single strips of hair
    k = step(1.668, 1.70, P[:, 1]); V[skin, 23] = np.clip(occ[w] * k + own[w] * (1 - k), 0, 255)[skin]
    f = V[:, 20:23].astype(float) ** 2 / 65025; tone = f[:, 0] / np.maximum(f[:, 1], 1e-4); eye = np.array(R['eye']); lip = (kind == SKIN) & (np.abs(P[:, 0]) < .036) & (P[:, 1] > eye[1] - .092) & (P[:, 1] < eye[1] - .050) & (P[:, 2] > .125)
    base = np.median(tone[skin]); k = np.where(lip, step(base * 1.05, base * 1.17, tone), 0); f = f * (1 - k[:, None] * [.13, .34, .30]); V[:, 20:23] = np.where(k[:, None] > .01, np.clip(np.sqrt(f) * 255, 0, 255), V[:, 20:23]); V[:, 24] = np.where(lip, np.minimum(V[:, 24], 117 - k * 32), V[:, 24])      # lips: a shade deeper and softer than the skin round them
    return int((k > .5).sum())

def shade(targets, solid, near=.10, n=int(os.environ.get('SIDES', 72)), res=.0045):                 # how much of the sky each point sees past the body within reach: worked out from n sides
    pts = []; 
    for V, F in solid:
        P = place(V)[F]; big = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1); m = np.clip(np.ceil(np.sqrt(big) / res * 1.1), 1, 14).astype(int)
        for k in np.unique(m):
            q = P[m == k]; i, j = np.meshgrid(np.arange(k + 1), np.arange(k + 1)); o = (i + j) <= k; i, j = i[o] / k, j[o] / k; pts.append((q[:, None, 0] * (1 - i - j)[None, :, None] + q[:, None, 1] * i[None, :, None] + q[:, None, 2] * j[None, :, None]).reshape(-1, 3))
    S = np.vstack(pts); i = np.arange(n) + .5; ph = np.arccos(1 - 2 * i / n); th = np.pi * (1 + 5 ** .5) * i; dirs = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1); T = [(place(V) + facing(V) * .004, facing(V)) for V in targets]; acc = [np.zeros(len(t[0])) for t in T]; tot = [np.zeros(len(t[0])) for t in T]
    for d in dirs:
        u = unit(np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0])); w = np.cross(d, u); W = 700; ij = lambda P: (np.clip((P @ u / res).round().astype(int) + W // 2, 0, W - 1), np.clip(((P - A(0, .9, 0)) @ w / res).round().astype(int) + W // 2, 0, W - 1)); a, b = ij(S); z = S @ d; key = a * W + b
        for q, (P, N) in enumerate(T):
            c = np.maximum(N @ d, 0); a, b = ij(P); zp = P @ d; order = None
            # the nearest thing between the point and the sky in this direction: look through depth layers one `near` thick
            lay = np.floor((z + 2) / near).astype(int); L = 40; top = getattr(shade, 'top', None)
            if top is None or top[0] is not d: t = np.full((L + 2) * W * W, -9., np.float32); o = np.argsort(z); t[(lay * W * W + key)[o]] = z[o]; low = np.full((L + 2) * W * W, 9., np.float32); o = o[::-1]; low[(lay * W * W + key)[o]] = z[o]; shade.top = top = (d, t, low)
            lp = np.floor((zp + 2) / near).astype(int); kp = a * W + b; hi = top[1][lp * W * W + kp]; nx = top[2][(lp + 1) * W * W + kp]; hit = np.where(hi > zp + .006, 1 - np.clip((hi - zp) / near, 0, 1) ** 2 * .6, 0); hit = np.maximum(hit, np.where(nx < zp + near, 1 - np.clip((nx - zp) / near, 0, 1) ** 2, 0)); acc[q] += c * (1 - hit); tot[q] += c
    return [a / np.maximum(b, 1e-6) for a, b in zip(acc, tot)]

def make(name):
    s, i, meta, G = read(name)
    if meta.get('shape') == DONE: print(name, 'is already done'); return
    R = meta['rest']; thin, firm = BUILD[name]; el, wr, kn, an = (np.array(R[k]) for k in ('el', 'wr', 'kn', 'an'))
    V, F = G['limbs']; P = place(V) * np.where(place(V)[:, :1] < 0, A(-1, 1, 1), A(1, 1, 1)); sh = np.array(R['sh']); t = (P - sh) @ unit(el - sh) / np.linalg.norm(el - sh); f = F[(t[F] > .54).any(1)]; u, f = np.unique(f, return_inverse=True); G['limbs'] = [V[u], f.reshape(-1, 3)]      # no skin where a sleeve always covers it
    V, F = G['head']; f = F[(V[F][:, :, 27] == SKIN).all(1) & (place(V)[F][:, :, 1] < 1.585).all(1)]; neck = cover(V, f); S = G['suit']; [follow(*G[g], S) for g in ('limbs', 'legs', 'shorty', 'rash', 'neo', 'vest') if g in G]; v = G['vest'][0]; foam = v[:, 27] == 2; d0, _ = above(place(v), cover(*S))
    for g, (V, F) in G.items():
        if g in ('head', 'hands', 'feet'): continue
        if g in ('suit', 'shorty', 'rash'): moved(V, F, calm(V, F, R['nk'][1])); W = V.copy(); collar(W, neck, R['nk'][1]); moved(V, F, place(W))
        moved(V, F, body(V, R, thin, firm, g))
    P = place(v); d1, n = above(P, cover(*S)); want = np.where((d0 > .002) & foam, np.maximum(d0, .0038), -9); P += n * np.maximum(want - d1, 0)[:, None]; moved(v, G['vest'][1], P)      # and the vest stays just off it
    fv = G['vest'][1]; fv = fv[foam[fv].all(1)]; [tuck(G[g][0], (v, fv)) for g in ('suit', 'shorty')]
    meet(G['legs'], G['feet'], kn, an); meet(G['limbs'], G['hands'], el, wr); hair(*G['head'], name); lips = head(*G['head'], R, name)
    flesh = [G['head'][0], G['head'][1][(G['head'][0][G['head'][1]][:, :, 27] == SKIN).all(1)]]; low = 'neo' if name == 'caitlin' else 'trunks'
    for fit, bake in ((['hands', 'feet', 'legs', 'rash', low], ('rash', low, 'legs')), (['hands', 'feet', 'limbs', 'legs', 'shorty'], ('limbs', 'shorty', 'hands', 'feet')), (['hands', 'feet', 'suit'], ('suit',))):
        for g, a in zip(bake, shade([G[g][0] for g in bake], [G[g] for g in fit] + [flesh])):
            V = G[g][0]; a = np.clip(.16 + .90 * a, 0, 1)
            if g in ('suit', 'shorty'): P = place(V); T = cover(*G['vest'], .006)[0]; a = a * (.55 + .45 * step(0, .030, cKDTree(T).query(P)[0]))      # a soft line of shade along the edge of the vest
            V[:, 23] = np.clip(a * 255 if g not in ('hands', 'feet') else np.minimum(V[:, 23], a * 127 + V[:, 23] * .5), 40, 255)
    for limb, end, a, b in (('legs', 'feet', kn, an), ('limbs', 'hands', el, wr)):      # the shade carries on over the join
        V, F = G[limb]; E = G[end][0]; T, _, C = cover(V, F); Q = place(E); d = unit(b - a); h = (Q * np.where(Q[:, :1] < 0, A(-1, 1, 1), A(1, 1, 1))) @ d; k = 1 - step(.034, .075, h - h.min()); E[:, 23] = E[:, 23] * (1 - k) + C[cKDTree(T).query(Q)[1], 3] * k
    [loosen(V, R) for V, _ in G.values()]
    vs, ix, groups, nv, ni = [], [], {}, 0, 0
    for g in G: b, f = G[g]; groups[g] = [ni, f.size, nv]; vs.append(b); ix.append(f.reshape(-1).astype('<u2')); nv += len(b); ni += f.size
    meta.update(n=nv, t=ni // 3, groups=groups, shape=DONE); enc = lambda q: json.dumps(base64.b64encode(q.tobytes()).decode()); out = s[:i] + json.dumps(meta) + ', ' + enc(np.vstack(vs)) + ', ' + enc(np.concatenate(ix)) + s[s.rindex(')'):]
    open(os.path.join(HERE, 'rider-%s.js' % name), 'w').write(out); print(name, '%.2f MB -> %.2f MB' % (len(s) / 1e6, len(out) / 1e6), 'lip points', lips)
for who in sys.argv[1:] or ('grayson', 'tanner', 'caitlin'): make(who)
