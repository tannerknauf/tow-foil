# The vest: slims the foam tow vest that build.py makes into an inflatable one, the kind big-wave surfers wear. Needs only Python and numpy, not Blender. Run it last:
#   python3 blender/build.py ... , python3 blender/surf.py, python3 blender/vest.py
# Thin neoprene that follows the body, flat air bladders on the chest and back, a gas bottle low on each side, and two red handles to pull. Colours are in person() in mod/people.js.
import json, re, base64, sys, os, heapq, math
import numpy as np
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mod'); FOAM, WEB = 2, 3
A = lambda *v: np.array(v, float); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def normals(P, F): n = np.zeros_like(P); c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); [np.add.at(n, F[:, i], c) for i in range(3)]; return unit(n)
# soft-edged panels, in metres on the resting body: +1 well inside, 0 on the edge. The same shapes are painted in mod/people.js
def panels(P, nk):
    ax, y, z = np.abs(P[:, 0]), P[:, 1] - nk, P[:, 2]; box = lambda x, y, cx, cy, hx, hy, r: r - np.hypot(np.maximum(np.abs(x - cx) - hx + r, 0), np.maximum(np.abs(y - cy) - hy + r, 0))
    chest = np.where(z > .01, box(ax, y, .074, -.165, .048, .105, .030), -1); back = np.where(z < -.01, box(ax, y, 0, -.135, .112, .125, .045), -1); return chest, back
def make(name):
    path = os.path.join(HERE, 'rider-%s.js' % name); s = open(path).read(); i = s.index('.add(') + 5; meta, e = json.JSONDecoder().raw_decode(s, i); v, x = re.findall(r'"([A-Za-z0-9+/=]{100,})"', s[e:])
    if meta.get('vest') == 'slim': print(name, 'is already done'); return
    V = np.frombuffer(base64.b64decode(v), np.uint8).reshape(-1, 28); I = np.frombuffer(base64.b64decode(x), '<u2'); G = meta['groups']; nk = meta['rest']['nk'][1]; a, k, b = G['vest']; T = (I[a:a + k].astype(int) + b).reshape(-1, 3)
    T = T[np.all(V[T][:, :, 27] == FOAM, 1)]; used, T = np.unique(T, return_inverse=True); T = T.reshape(-1, 3); v = V[used]; P = v[:, :6].copy().view('<i2') / 16000.; X = v[:, 12:28].astype(float)
    _, first, weld = np.unique(np.round(P * 8000).astype(int), axis=0, return_index=True, return_inverse=True); weld = weld.reshape(-1); P = P[first]; X = X[first]; F = weld[T]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; n = len(P)
    count = {}; near = [[] for _ in range(n)]
    for f in F:
        for p, q in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): key = (min(p, q), max(p, q)); count[key] = count.get(key, 0) + 1
    for p, q in count: near[p].append(q); near[q].append(p)
    inner = np.zeros(n, bool)                                        # the hidden edge that turns in towards the body
    for (p, q), c in count.items():
        if c == 1: inner[p] = inner[q] = True
    rim = np.array([not inner[p] and any(inner[q] for q in near[p]) for p in range(n)]); dist = np.where(rim | inner, 0, 9.); heap = [(0., p) for p in range(n) if rim[p]]
    while heap:
        d, p = heapq.heappop(heap)
        if d > dist[p]: continue
        for q in near[p]:
            w = d + np.linalg.norm(P[p] - P[q])
            if w < dist[q]: dist[q] = w; heapq.heappush(heap, (w, q))
    N = normals(P, F[~inner[F].any(1)]); t = np.clip(dist / .030, 0, 1); foam = .006 + .020 * np.sqrt(t * (2 - t)); body = P - N * foam[:, None] * ~inner[:, None]        # what was foam comes off
    smooth = [np.array(q) if q else np.array([p]) for p, q in enumerate(near)]; free = ~(rim | inner)
    for _ in range(3): m = np.array([body[q].mean(0) for q in smooth]); body[free] += (m - body)[free] * .5                                                               # and the grooves with it
    chest, back = panels(body, nk); y = body[:, 1] - nk; ax = np.abs(body[:, 0]); bottle = np.where(body[:, 2] > .01, .020 - np.hypot(ax - .098, np.maximum(np.abs(y + .315) - .030, 0)), -1)
    off = .0045 + .0080 * step(0, .022, np.maximum(chest, back)) + .0105 * step(-.004, .014, bottle); off = np.where(rim, .0042, off); Q = np.where(inner[:, None], P, body + N * off[:, None]); M = normals(Q, F); M[inner] = N[rim][0] if False else M[inner]
    X[:, 11] = np.clip(255 * (1 - .22 * np.exp(-(np.maximum(chest, back) / .006) ** 2) - .18 * np.exp(-(np.where(bottle > -1, bottle, 1) / .006) ** 2)), 0, 255); X[:, 12] = 255 * .70; X[:, 13] = 0; X[:, 14] = 0; X[:, 15] = FOAM
    PP, NN, XX, FF = [Q], [M], [X], [F]; count_ = [n]
    def add(p, q, x, f): PP.append(p); NN.append(q); XX.append(x); FF.append(f + count_[0]); count_[0] += len(p)
    front = np.where((M[:, 2] > .3) & ~inner)[0]
    def at(px, py): d = np.hypot(Q[front, 0] - px, Q[front, 1] - py); o = np.argsort(d)[:4]; w = 1 / (d[o] + 1e-4); w /= w.sum(); j = front[o]; return (Q[j] * w[:, None]).sum(0) * A(0, 0, 1) + A(px, py, 0), unit((M[j] * w[:, None]).sum(0)), X[j[0]].copy()
    def tube(pts, rad, col, rough=.45, metal=0., sides=8, flat=1.):   # a cord, a handle or a bottle: round, capped, moving with the piece of vest it sits on
        pts = np.array(pts); m = len(pts); p = []; nn = []; xs = []; f = []; base = at(pts[m // 2][0], pts[m // 2][1])[2]; base[8:11] = np.sqrt(np.array(col)) * 255; base[11] = 255; base[12] = rough * 255; base[13] = metal * 255; base[14] = 0; base[15] = WEB
        r_ = np.broadcast_to(np.array(rad, float), (m,))
        for j in range(m):
            d = unit(pts[min(j + 1, m - 1)] - pts[max(j - 1, 0)]); u = unit(np.cross(d, A(0, 0, 1)) if abs(d[2]) < .9 else np.cross(d, A(0, 1, 0))); w = np.cross(d, u)
            for h in range(sides): g = 2 * math.pi * h / sides; o = u * math.cos(g) + w * math.sin(g) * flat; p.append(pts[j] + o * r_[j]); nn.append(unit(u * math.cos(g) * flat + w * math.sin(g))); xs.append(base)
        for j in range(m - 1):
            for h in range(sides): a0, a1 = j * sides + h, j * sides + (h + 1) % sides; f += [(a0, a1, a1 + sides), (a0, a1 + sides, a0 + sides)]
        for j, s_ in ((0, -1), (m - 1, 1)):
            d = unit(pts[min(j + 1, m - 1)] - pts[max(j - 1, 0)]) * s_; c = len(p); p.append(pts[j] + d * r_[j] * .35); nn.append(d); xs.append(base)
            for h in range(sides): a0, a1 = j * sides + h, j * sides + (h + 1) % sides; f.append((c, a0, a1) if s_ < 0 else (c, a1, a0))
        p = np.array(p); f = np.array(f); c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); mid = p[f].mean(1); wrong = (c * (np.array(nn)[f].mean(1))).sum(1) < 0; f[wrong] = f[wrong][:, ::-1]; add(p, np.array(nn), np.array(xs), f)
    RED, BLACK = (.62, .022, .016), (.018, .019, .021)
    for sg in (1, -1):                                                # each side: a cord out of the bladder down to a red handle, over the bottle
        line = []
        for u in np.linspace(0, 1, 6): p, q, _ = at(sg * (.066 + .010 * u), nk - .232 - .055 * u); line.append(p + q * (.0045 + .003 * math.sin(math.pi * u)))
        tube(line, .0024, BLACK, .6)
        c, q, _ = at(sg * .076, nk - .293); tube([c + q * .008 + A(-.021, .003 * sg, 0), c + q * .0105, c + q * .008 + A(.021, -.003 * sg, 0)], (.0056, .0066, .0056), RED, .42)
        lo = [at(sg * .076, nk - .293 + d)[0] + q * .006 for d in (.012, .004)]; tube(lo, .0062, RED, .42)
    p, q, _ = at(.052, nk - .092); tube([p + q * .000, p + q * .009], (.0085, .0075), BLACK, .35, sides=12)                                          # the valve to top it up by mouth
    c = [];
    for d in np.linspace(0, 1, 5): p, q, _ = at(0, nk - .098 - .024 * d); c.append(p + q * .0045)
    tube(c, (.0028, .0034, .0034, .0034, .0030), RED, .45, flat=.6)                                                                                 # the pull on the zip
    P2, N2, X2, F2 = np.vstack(PP), np.vstack(NN), np.vstack(XX), np.vstack(FF); bb = np.zeros((len(P2), 28), np.uint8); bb[:, :6] = np.round(P2 * 16000).astype('<i2').view(np.uint8).reshape(-1, 6); bb[:, 8:11] = np.round(unit(N2) * 127).astype(np.int8).view(np.uint8).reshape(-1, 3); bb[:, 12:28] = np.clip(np.round(X2), 0, 255)
    vs, ix, groups, nv, ni = [], [], {}, 0, 0
    for g in G:
        if g == 'vest': b_, f = bb, F2.reshape(-1)
        else: a, k, o = G[g]; q = I[a:a + k].astype(int) + o; u_, f = np.unique(q, return_inverse=True); b_ = V[u_]; f = f.reshape(-1)
        groups[g] = [ni, len(f), nv]; vs.append(b_); ix.append(f.astype('<u2')); nv += len(b_); ni += len(f)
    meta.update(n=nv, t=ni // 3, groups=groups, vest='slim'); enc = lambda q: json.dumps(base64.b64encode(q.tobytes()).decode()); out = s[:i] + json.dumps(meta) + ', ' + enc(np.vstack(vs)) + ', ' + enc(np.concatenate(ix)) + s[s.rindex(')'):]
    open(path, 'w').write(out); print(name, 'vest', len(P2), 'points,', len(F2), 'triangles, rim', int(rim.sum()), 'inner', int(inner.sum()), 'thickness off', np.round(np.percentile(np.linalg.norm(Q - P, axis=1)[free], [5, 50, 95]), 4), 'depth', np.round(P[:, 2].max(), 3), '->', np.round(Q[:, 2].max(), 3))
for who in sys.argv[1:] or ('grayson', 'tanner', 'caitlin'): make(who)
