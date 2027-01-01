# The rash guard hangs over the waistband instead of being tucked in, and the board shorts lie closer to the legs. Also the outfit with the vest over the rash guard.
# Needs only Python and numpy, not Blender. Run it last, after surf.py, dress.py and vest.py:   python3 blender/hem.py
import json, re, base64, sys, os
import numpy as np
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mod'); step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
place = lambda V: V[:, :6].copy().view('<i2').reshape(-1, 3) / 16000.
def put(V, P, N, m): V[m, :6] = np.round(P[m] * 16000).astype('<i2').view(np.uint8).reshape(-1, 6); V[m, 8:11] = np.round(unit(N[m]) * 127).astype(np.int8).view(np.uint8).reshape(-1, 3)
def normals(P, F):                                                   # smooth, also across points that sit in the same place twice
    _, w = np.unique(np.round(P * 4000).astype(int), axis=0, return_inverse=True); w = w.reshape(-1); n = np.zeros((w.max() + 1, 3)); c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    for i in range(3): np.add.at(n, w[F[:, i]], c)
    return unit(n)[w]
def skin(P, S, N, k=4):                                              # the body under each point: where, which way is out, and the nearest point of it
    d = np.array([np.argsort(((S - p) ** 2).sum(1))[:k] for p in P]); w = 1 / (np.linalg.norm(S[d] - P[:, None], axis=2) + 1e-4); w /= w.sum(1, keepdims=True); n = unit((N[d] * w[..., None]).sum(1)); q = S[d]; high = (((P[:, None] - q) * N[d]).sum(2) * w).sum(1); return high, n, d[:, 0]
def make(name):
    path = os.path.join(HERE, 'rider-%s.js' % name); s = open(path).read(); i = s.index('.add(') + 5; meta, e = json.JSONDecoder().raw_decode(s, i); v, x = re.findall(r'"([A-Za-z0-9+/=]{100,})"', s[e:])
    if meta.get('hem'): print(name, 'is already done'); return
    V = np.frombuffer(base64.b64decode(v), np.uint8).reshape(-1, 28).copy(); I = np.frombuffer(base64.b64decode(x), '<u2'); G = meta['groups']; hip = meta['rest']['hip'][1]
    def part(g): a, k, b = G[g]; f = (I[a:a + k].astype(int) + b).reshape(-1, 3); u, f = np.unique(f, return_inverse=True); return u, f.reshape(-1, 3)
    u, _ = part('suit'); S = place(V[u]); N = V[u][:, 8:11].copy().view(np.int8) / 127.; suit = V[u]
    if 'trunks' in G:
        u, f = part('trunks'); P = place(V[u]); high, n, _ = skin(P, S, N); y = P[:, 1]; want = high * (.46 + .10 * step(hip - .30, hip - .10, y)); want = np.where(y > hip - .05, np.minimum(want, .0070 - .0042 * step(hip - .05, hip + .03, y)), want); want = np.maximum(want, .0028)
        P = P - n * (high - want)[:, None]; b = V[u]; put(b, P, normals(P, f), np.ones(len(P), bool)); V[u] = b; print(name, 'shorts: hem %.0f mm, thigh %.0f mm, waist %.0f mm off the body' % tuple(1000 * np.median(want[q]) for q in (y < y.min() + .03, abs(y - hip + .15) < .03, y > hip + .05)))
    u, f = part('rash'); P = place(V[u]); y = P[:, 1]; lo, hi = y.min(), hip + .10; arm = np.abs(P[:, 0]) > .20; m = (y < hi + .08) & ~arm; drop = (lo - (hip - .045)) * np.clip((hi - y) / (hi - lo), 0, 1) * ~arm; P[:, 1] -= drop
    high, n, j = skin(P, S, N); y = P[:, 1]; out = np.where('trunks' in G, .0095, .0060) * (1 - step(hip + .05, hi + .06, y)) + .0012 * step(hip + .05, hi + .06, y); out = out + .0030 * (1 - step(hip - .045, hip - .010, y)); flat = unit(n * [1, 0, 1]); lean = np.maximum(np.linalg.norm(n[:, [0, 2]], axis=1), .6); Q = np.where(m[:, None], P - flat * ((high - out) / lean)[:, None], P);      # in and out only, so the hem stays level
    b = V[u]; put(b, Q, normals(Q, f), m); low = m & (drop > .002); b[low, 12:20] = suit[j[low], 12:20]; V[u] = b
    fits = meta['fits']; fits['rashvest'] = [g for g in fits['rash']] + ['vest']; meta['hem'] = 1; out = s[:i] + json.dumps(meta) + ', ' + json.dumps(base64.b64encode(V.tobytes()).decode()) + ', ' + json.dumps(x) + s[s.rindex(')'):]; open(path, 'w').write(out); print(name, 'rash guard hem %.3f -> %.3f' % (lo, Q[:, 1][~arm].min()))
for who in sys.argv[1:] or ('grayson', 'tanner', 'caitlin'): make(who)
