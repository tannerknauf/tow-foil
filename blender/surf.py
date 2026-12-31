# The surf outfits, cut from the wetsuit that build.py makes. Needs only Python and numpy, not Blender. Run it after build.py:
#   python3 blender/surf.py
# It reads mod/rider-*.js, cuts the new pieces, drops every garment no outfit uses, and writes the files back.
# Everyone keeps a top on: the riders are real people.
import json, re, base64, sys, os
import numpy as np
FITS = dict(
    classic=['head', 'hands', 'feet', 'suit', 'vest'],
    shorty=['head', 'hands', 'feet', 'limbs', 'shorty', 'vest'],
    boards=['head', 'hands', 'feet', 'limbs', 'tee', 'trunks'],
    rash=['head', 'hands', 'feet', 'limbs', 'rash', 'trunks'])
OTHER = dict(caitlin=dict(rash=['head', 'hands', 'feet', 'limbs', 'rash', 'neo']))          # hers: neoprene shorts under the rash guard
NAVY, PLAIN = (.010, .024, .105), (.9, .9, .9)                                               # PLAIN is painted in the colour picked in the locker
SKIN, NEOPRENE, CLOTH, PAINT = 0, 1, 8, 11
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mod')
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
byte = lambda c: np.clip(np.round(np.asarray(c, float) * 255), 0, 255)
paint = lambda c: byte(np.sqrt(np.asarray(c, float)))                                       # colours are kept as square roots
class Mesh:
    def __init__(s, P, N, X, F): s.P, s.N, s.X, s.F = P, N, X, F                             # place, normal, the other 16 bytes (bones, weights, colour + crevice, surface + kind), triangles
    def copy(s): return Mesh(s.P.copy(), s.N.copy(), s.X.copy(), s.F.copy())
def pick(V, I, g):
    a, k, b = g; q = I[a:a + k].astype(int) + b; used, F = np.unique(q, return_inverse=True); v = V[used]
    return Mesh(v[:, :6].copy().view('<i2') / 16000., v[:, 8:11].copy().view(np.int8) / 127., v[:, 12:28].astype(float), F.reshape(-1, 3))
def cut(m, f, rim=.0028):                                                                    # keep where f > 0, cut exactly along the line, and give the edge a thickness
    P, N, X, f = list(m.P), list(m.N), list(m.X), list(f); new = {}; out = []; edge = []
    for t in m.F:
        q = []; e = []
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            if f[a] >= 0: q.append(a)
            if (f[a] >= 0) != (f[b] >= 0):
                k = (min(a, b), max(a, b))
                if k not in new:
                    u = f[k[0]] / (f[k[0]] - f[k[1]]); w = X[k[0]] if u < .5 else X[k[1]]; x = w.copy(); x[8:15] = X[k[0]][8:15] * (1 - u) + X[k[1]][8:15] * u
                    new[k] = len(P); P.append(P[k[0]] * (1 - u) + P[k[1]] * u); N.append(unit(N[k[0]] * (1 - u) + N[k[1]] * u)); X.append(x); f.append(0.)
                q.append(new[k]); e.append(new[k])
        for i in range(1, len(q) - 1): out.append((q[0], q[i], q[i + 1]))
        if len(e) == 2:
            i, j = q.index(e[0]), q.index(e[1]); edge.append((e[0], e[1]) if (i + 1) % len(q) == j else (e[1], e[0]))
    inner = {}
    for a, b in edge if rim else ():
        for i in (a, b):
            if i not in inner: inner[i] = len(P); P.append(P[i] - N[i] * rim); N.append(N[i]); X.append(X[i])
        out += [(b, a, inner[a]), (b, inner[a], inner[b])]
    F = np.array(out, int); used, F = np.unique(F, return_inverse=True); return Mesh(np.array(P)[used], np.array(N)[used], np.array(X)[used], F.reshape(-1, 3))
def two(m, f, a, b):                                                                         # one piece in two colours with a clean line between: a where f > 0, b elsewhere
    A, B = cut(m, f, 0), cut(m, -f, 0); A.X[:, 8:11] = paint(a); B.X[:, 8:11] = paint(b); return join(A, B)
def join(A, B): return Mesh(np.vstack([A.P, B.P]), np.vstack([A.N, B.N]), np.vstack([A.X, B.X]), np.vstack([A.F, B.F + len(A.P)]))
def look(m, colour, kind, rough, sheen=0., gloss=0.):
    if colour is not None: m.X[:, 8:11] = paint(colour)
    m.X[:, 12] = byte(rough); m.X[:, 13] = byte(sheen); m.X[:, 14] = byte(gloss); m.X[:, 15] = kind; return m
def spots(m, R):                                                                             # where each point is on the body
    arm = (m.X[:, 4:8] * ((m.X[:, :4] >= 5) & (m.X[:, :4] <= 10) | (m.X[:, :4] >= 17) & (m.X[:, :4] <= 20))).sum(1) > 100; q = m.P * [1, 1, 1]; q[:, 0] = np.abs(q[:, 0]); sh, el, wr = (np.array(R[k]) for k in ('sh', 'el', 'wr'))
    up = np.linalg.norm(el - sh); fore = np.linalg.norm(wr - el); t = (q - sh) @ unit(el - sh); u = (q - el) @ unit(wr - el); along = np.where(t < up, t, up + np.maximum(u, 0)); return arm, along, up, up + fore
def make(name):
    path = os.path.join(HERE, 'rider-%s.js' % name); s = open(path).read(); i = s.index('.add(') + 5; meta, e = json.JSONDecoder().raw_decode(s, i); v, x = re.findall(r'"([A-Za-z0-9+/=]{100,})"', s[e:])
    V = np.frombuffer(base64.b64decode(v), np.uint8).reshape(-1, 28); I = np.frombuffer(base64.b64decode(x), '<u2'); G = meta['groups']; R = meta['rest']
    if 'jeans' not in G: print(name, 'is already done'); return
    hip, kn, nk = R['P'][1], R['kn'][1], R['nk'][1]; W = {g: pick(V, I, G[g]) for g in ('suit', 'jeans', 'hands', 'feet')}; suit = W['suit']; arm, along, up, reach = spots(suit, R); y, z = suit.P[:, 1], suit.P[:, 2]; BIG = 9.
    neck = lambda top: nk + top - y - .22 * np.maximum(z, -.02)
    legs = lambda low: np.where(arm, BIG, y - low); sleeve = lambda t: np.where(arm, t - along, BIG); least = lambda *a: np.minimum.reduce(a)
    new = {}
    # arms and legs, the part no top or shorts will ever leave bare is not made at all
    limbs = suit.copy(); limbs.P -= limbs.N * .0027; limbs = cut(limbs, np.where(arm, along - up * .34, kn + .22 - y), 0); la = spots(limbs, R)[0]
    tone = lambda m, near: m.X[near(m.P[:, 1]), 8:11].mean(0); hc = tone(W['hands'], lambda h: h > h.max() - .03); fc = tone(W['feet'], lambda h: h > h.max() - .03); limbs = look(limbs, None, SKIN, .46); limbs.X[:, 8:11] = np.where(la[:, None], hc, fc); new['limbs'] = limbs
    new['shorty'] = cut(suit, least(sleeve(up * .64), legs(kn + .085)))
    def top(off, f): m = suit.copy(); m.P += m.N * off; return cut(m, f)
    tee = look(top(.0045, least(sleeve(up * .66), neck(.050), np.where(arm, BIG, y - hip - .02))), (.9, .9, .9), PAINT, .92); new['tee'] = tee
    rash = look(top(.0012, least(sleeve(reach - .020), neck(.066), np.where(arm, BIG, y - hip - .01))), (.9, .9, .9), PAINT, .78)
    new['rash'] = two(rash, np.abs(rash.P[:, 0]) - .80 * R['sh'][0], NAVY, PLAIN)              # dark sleeves and sides, the front in the colour from the locker
    j = W['jeans']; keep = np.all(j.X[j.F][:, :, 15] == CLOTH, 1); j = Mesh(j.P, j.N, j.X, j.F[keep]); hem = kn + .055; h = j.P[:, 1]; loose = np.clip((hip - .03 - h) / (hip - hem), 0, 1.2); j.P = j.P + j.N * (.004 + .017 * loose)[:, None]
    tr = look(cut(j, j.P[:, 1] - hem, .004), NAVY, PAINT, .86); th = tr.P[:, 1]; new['trunks'] = two(tr, np.minimum(hem + .062 - th, th - hem - .026), PLAIN, NAVY)      # a stripe round each leg
    if name in OTHER: m = suit.copy(); m.P += m.N * .0020; new['neo'] = cut(m, np.where(arm, -BIG, np.minimum(y - kn - .165, hip + .075 - y)))
    fits = {**FITS, **OTHER.get(name, {})}; order = [g for g in ['head', 'hands', 'feet', 'suit', 'vest', *new] if any(g in f for f in fits.values())]; vs = []; ix = []; groups = {}; n = t = 0
    for g in order:
        if g in new:
            m = new[g]; b = np.zeros((len(m.P), 28), np.uint8); b[:, :6] = np.round(m.P * 16000).astype('<i2').view(np.uint8).reshape(-1, 6); b[:, 8:11] = np.round(unit(m.N) * 127).astype(np.int8).view(np.uint8).reshape(-1, 3); b[:, 12:28] = np.clip(np.round(m.X), 0, 255); f = m.F.reshape(-1)
        else: a, k, o = G[g]; q = I[a:a + k].astype(int) + o; used, f = np.unique(q, return_inverse=True); b = V[used]; f = f.reshape(-1)
        assert len(b) < 65536; groups[g] = [t, len(f), n]; vs.append(b); ix.append(f.astype('<u2')); n += len(b); t += len(f)
    meta.update(n=n, t=t // 3, groups=groups, fits=fits); enc = lambda a: json.dumps(base64.b64encode(a.tobytes()).decode()); out = s[:i] + json.dumps(meta) + ', ' + enc(np.vstack(vs)) + ', ' + enc(np.concatenate(ix)) + s[s.rindex(')'):]
    open(path, 'w').write(out); print(name, '%.1f MB -> %.1f MB' % (len(s) / 1e6, len(out) / 1e6), {g: groups[g][1] // 3 for g in new})
for who in sys.argv[1:] or ('grayson', 'tanner', 'caitlin'): make(who)
