# Tidies the outfits and takes Grayson's cap off. Needs only Python and numpy, not Blender. Run it after surf.py, before or after vest.py:
#   python3 blender/dress.py
# The rash guard and the board shorts become one piece each, and their colours are painted by person() in mod/people.js, so the lines stay clean at any distance.
# What a long sleeve hides is left out, so no skin shows through it. Everyone keeps a top on: the riders are real people.
# Grayson gets Tanner's cut of hair in his own brown, shorter and the other way round, because the hair under his cap was never made.
import json, re, base64, sys, os
import numpy as np
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mod'); HAIR, CAP, PAINT = 4, 5, 11; RASH, TRUNKS = .30, .60      # the marks person() looks for
FITS = dict(classic=['head', 'hands', 'feet', 'suit', 'vest'], shorty=['head', 'hands', 'feet', 'limbs', 'legs', 'shorty', 'vest'], rash=['head', 'hands', 'feet', 'legs', 'rash', 'trunks'])
OTHER = dict(caitlin=dict(rash=['head', 'hands', 'feet', 'legs', 'rash', 'neo']))
def read(name):
    s = open(os.path.join(HERE, 'rider-%s.js' % name)).read(); i = s.index('.add(') + 5; meta, e = json.JSONDecoder().raw_decode(s, i); v, x = re.findall(r'"([A-Za-z0-9+/=]{100,})"', s[e:])
    V = np.frombuffer(base64.b64decode(v), np.uint8).reshape(-1, 28).copy(); I = np.frombuffer(base64.b64decode(x), '<u2'); out = {}
    for g, (a, k, b) in meta['groups'].items(): u, f = np.unique(I[a:a + k].astype(int) + b, return_inverse=True); out[g] = [V[u], f.reshape(-1, 3)]
    return s, i, meta, out
def only(V, F): u, f = np.unique(F, return_inverse=True); return [V[u], f.reshape(-1, 3)]
place = lambda V: V[:, :6].copy().view('<i2').reshape(-1, 3) / 16000.
def put(V, P): V[:, :6] = np.round(P * 16000).astype('<i2').view(np.uint8).reshape(-1, 6)
def pieces(n, F):                                                    # which loose piece each point belongs to
    l = np.arange(n)
    while True:
        m = l.copy()
        for a, b in ((0, 1), (1, 2), (2, 0)): np.minimum.at(m, F[:, a], m[F[:, b]]); np.minimum.at(m, F[:, b], m[F[:, a]])
        m = m[m]
        if (m == l).all(): return l
        l = m
def split(V, F): l = pieces(len(V), F); u, l, c = np.unique(l, return_inverse=True, return_counts=True); return l, c
def haircut(G, meta):
    V, F = G['head']; kind = V[:, 27]; P = place(V); l, c = split(V, F); size = c[l]; dark = V[:, 20:23].astype(float).max(1) < 40
    keep = ~(kind == HAIR) & ~(kind == CAP) | (kind == HAIR) & (size == 60) | (kind == CAP) & dark & (P[:, 1] < 1.68) & (P[:, 2] > .10)      # skin, eyes, eyebrows and lashes stay
    head = only(V, F[keep[F].all(1)]); _, _, tm, T = read('tanner'); V, F = T['head']; F = F[(V[F][:, :, 27] == HAIR).all(1)]; V, F = only(V, F); l, c = split(V, F); size = c[l]; take = size != 60; V, F = only(V, F[take[F].all(1)]); l, c = split(V, F); P = place(V); along = V[:, 26] / 255.; o = np.array(tm['rest']['hc']); q = np.array(meta['rest']['hc'])
    for k in np.where(c < 60)[0]: m = np.where(l == k)[0]; root = P[m[along[m] <= along[m].min() + .01]].mean(0); P[m] = root + (P[m] - root) * .80      # a bit off every lock
    P = (P - o) * [-.965, 1.02 / .985, 1.] + q; put(V, P); N = V[:, 8:11].copy().view(np.int8); N[:, 0] = np.clip(-N[:, 0].astype(int), -127, 127); V[:, 8:11] = N.view(np.uint8); F = F[:, ::-1]
    V[:, 20:23] = np.clip(V[:, 20:23] * np.sqrt(np.array([.60, .56, .52])), 0, 255); G['head'] = [np.vstack([head[0], V]), np.vstack([head[1], F + len(head[0])])]
def make(name):
    s, i, meta, G = read(name)
    if meta.get('dress') == 2: print(name, 'is already done'); return
    V, F = G['limbs']; arm = (V[:, 16:20] * ((V[:, 12:16] >= 5) & (V[:, 12:16] <= 10) | (V[:, 12:16] >= 17) & (V[:, 12:16] <= 20))).astype(int).sum(1) > 100; a = arm[F].sum(1) > 1; G['limbs'], G['legs'] = only(V, F[a]), only(V, F[~a])
    for g, mark, rough in (('rash', RASH, .78), ('trunks', TRUNKS, .86)):
        V = G[g][0]; V[:, 20:23] = 255; V[:, 24] = round(rough * 255); V[:, 25] = round(mark * 255); V[:, 26] = 0; V[:, 27] = PAINT
    if name == 'grayson': haircut(G, meta)
    fits = {**FITS, **OTHER.get(name, {})}; order = [g for g in ['head', 'hands', 'feet', 'suit', 'vest', 'limbs', 'legs', 'shorty', 'rash', 'trunks', 'neo'] if any(g in f for f in fits.values())]; vs, ix, groups, nv, ni = [], [], {}, 0, 0
    for g in order: b, f = G[g]; assert len(b) < 65536; groups[g] = [ni, f.size, nv]; vs.append(b); ix.append(f.reshape(-1).astype('<u2')); nv += len(b); ni += f.size
    meta.update(n=nv, t=ni // 3, groups=groups, fits=fits, dress=2); enc = lambda q: json.dumps(base64.b64encode(q.tobytes()).decode()); out = s[:i] + json.dumps(meta) + ', ' + enc(np.vstack(vs)) + ', ' + enc(np.concatenate(ix)) + s[s.rindex(')'):]
    open(os.path.join(HERE, 'rider-%s.js' % name), 'w').write(out); print(name, '%.1f MB -> %.1f MB' % (len(s) / 1e6, len(out) / 1e6), {g: groups[g][1] // 3 for g in groups})
for who in sys.argv[1:] or ('grayson', 'tanner', 'caitlin'): make(who)
