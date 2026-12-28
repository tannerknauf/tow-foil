# Builds the jet ski. Run:  blender -b --factory-startup --python blender/ski.py -- [folder for pictures]
# Writes mod/ski.js. Same frame as the game: +z nose, +y up, +x left, metres, origin at the waterline in the middle of the ski.
# The body is drawn as lines running from tail to nose, with skin stretched between neighbouring lines. Move a line to change the shape.
import bpy, sys, os, math, json, base64
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = (sys.argv[sys.argv.index('--') + 1:] or [None])[0] if '--' in sys.argv else None
A = np.array
BODY, HULL, TRIM, SEAT, PANEL, MAT, METAL, RUBBER, ACCENT, GLASS, DARK, SCREEN = range(12)      # what each face is made of; the colours are in mod/jetski.js
parts = []                                                             # group, points, faces, what each face is made of

def spline(pts, t):                                                    # smooth line through (t, a, b, ..) without overshooting
    p = A(sorted(pts), float); X, Y = p[:, 0], p[:, 1:]; t = np.clip(t, X[0], X[-1]); h = np.diff(X); d = np.diff(Y, axis=0) / h[:, None]; m = np.zeros_like(Y); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X) - 1):
        w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; ok = d[i - 1] * d[i] > 0; m[i] = np.where(ok, (w1 + w2) / (w1 / np.where(ok, d[i - 1], 1) + w2 / np.where(ok, d[i], 1)), 0)
    i = np.clip(np.searchsorted(X, t, 'right') - 1, 0, len(h) - 1); H = h[i][:, None]; u = ((t - X[i]) / h[i])[:, None]
    return (2 * u ** 3 - 3 * u ** 2 + 1) * Y[i] + (u ** 3 - 2 * u ** 2 + u) * H * m[i] + (3 * u ** 2 - 2 * u ** 3) * Y[i + 1] + (u ** 3 - u ** 2) * H * m[i + 1]

def add(group, P, F, K, mirror=False):
    P = A(P, float); K = list(K) if hasattr(K, '__len__') else [K] * len(F); parts.append((group, P, [tuple(f) for f in F], K))
    if mirror: parts.append((group, P * A([-1, 1, 1]), [tuple(f[::-1]) for f in F], K))

def grid(rows, kind, close=False):                                     # rows of points -> faces
    n = len(rows[0]); F = []; K = []
    for i in range(len(rows) - 1):
        for j in range(n if close else n - 1):
            k = (j + 1) % n; F.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j)); K.append(kind(i, j) if callable(kind) else kind)
    return F, K

def loft(group, rings, kind, caps=True, mirror=False, flip=False):     # closed rings, one after another
    n = len(rings[0]); P = [p for r in rings for p in r]; F, K = grid(rings, kind, True)
    if caps:
        for r, o in ((0, 1), (len(rings) - 1, 0)):
            c = len(P); P.append(np.mean(rings[r], 0)); b = r * n
            for j in range(n): f = (c, b + j, b + (j + 1) % n); F.append(f[::-1] if o else f); K.append(kind(min(r, len(rings) - 2), j) if callable(kind) else kind)
    # face outwards: compare with the middle of the ring
    P = A(P); s = 0.
    for f in F[:n * (len(rings) - 1)]:
        q = P[list(f)]; m = np.mean(rings[f[0] // n], 0); s += np.dot(np.cross(q[1] - q[0], q[2] - q[0]), q.mean(0) - m)
    if (s < 0) != flip: F = [f[::-1] for f in F]
    add(group, P, F, K, mirror)

def tube(group, path, r, kind, n=10, close=False, mirror=False, soft=0):
    path = [A(p, float) for p in path]
    if soft:                                                           # round the corners
        for _ in range(soft):
            q = [] if close else [path[0]]; m = len(path)
            for i in range(m if close else m - 1): a, b = path[i], path[(i + 1) % m]; q += [a * .75 + b * .25, a * .25 + b * .75]
            path = q + ([] if close else [path[-1]])
    m = len(path); R = np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(r)), r) if hasattr(r, '__len__') else [r] * m; rings = []; u = None
    for i in range(m):
        d = path[(i + 1) % m if close else min(m - 1, i + 1)] - path[(i - 1) % m if close else max(0, i - 1)]; d /= np.linalg.norm(d); u = np.cross(d, A([.1, .2, 1.]) if abs(d[2]) < .9 else A([0, 1., .1])) if u is None else u - d * np.dot(u, d); u /= np.linalg.norm(u); v = np.cross(d, u)
        rings.append([path[i] + (u * math.cos(a) + v * math.sin(a)) * R[i] for a in np.arange(n) * 2 * math.pi / n])
    if close: rings.append(rings[0])
    loft(group, rings, kind, not close, mirror)

def slab(group, at, half, kind, p=5, mirror=False, turn=None, n=20, m=8):     # a box with soft edges; turn: (about x, about y, about z)
    P = []; F = []; R = np.eye(3)
    if turn:
        a, b, c = turn; R = A([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]]) @ A([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]]) @ A([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    g = lambda v: math.copysign(abs(v) ** (2 / p), v); rings = []
    for i in range(m + 1):
        t = (i / m - .5) * math.pi * .998; rings.append([A(at) + R @ (A(half) * A([g(math.cos(t)) * g(math.cos(a)), g(math.sin(t)), g(math.cos(t)) * g(math.sin(a))])) for a in np.arange(n) * 2 * math.pi / n])
    loft(group, rings, kind, True, mirror)

# ---------- the lines of the body, right half: (z, x, y) ----------
N = 96; s_ = np.linspace(0, 1, N); V = np.where(s_ < .55, s_ / .55 * .62, .62 + .38 * (1 - (1 - (s_ - .55) / .45) ** 1.75))     # closer together towards the nose
def line(pts): z0, z1 = pts[0][0], pts[-1][0]; z = z0 + (z1 - z0) * V; q = spline(pts, z); return np.stack([q[:, 0], q[:, 1], z], 1)
keel = line([(-1.62, 0, -.235), (-1.2, 0, -.25), (.4, 0, -.25), (.8, 0, -.225), (1.10, 0, -.155), (1.36, 0, -.055), (1.56, 0, .040), (1.67, 0, .095)])
strake = line([(-1.62, .235, -.160), (-1.2, .25, -.170), (.4, .245, -.165), (.8, .21, -.130), (1.10, .15, -.070), (1.36, .08, .015), (1.56, .030, .062), (1.68, 0, .102)])
chine = line([(-1.64, .455, -.075), (-1.0, .485, -.08), (0, .495, -.07), (.45, .480, -.045), (.8, .425, -.005), (1.10, .325, .040), (1.36, .215, .075), (1.56, .105, .098), (1.70, 0, .112)])
edge = line([(-1.72, .500, .105), (-1.3, .555, .120), (-.6, .590, .130), (.2, .598, .130), (.65, .580, .140), (1.0, .530, .145), (1.3, .425, .140), (1.52, .300, .130), (1.67, .175, .122), (1.735, .085, .118), (1.760, 0, .117)])
rim = edge + np.stack([.022 * np.clip(edge[:, 0] / .1, 0, 1), np.full(N, .012), .010 * (V > .9)], 1)
rim2 = rim + A([0, .045, 0])
gun = line([(-1.735, .490, .190), (-1.3, .550, .225), (-.8, .580, .235), (-.1, .585, .225), (.30, .580, .250), (.62, .558, .300), (.95, .510, .322), (1.25, .420, .312), (1.50, .300, .282), (1.67, .175, .245), (1.745, .085, .226), (1.772, 0, .218)])
lip = line([(-1.735, .435, .205), (-1.45, .440, .270), (-1.15, .445, .335), (-.8, .455, .325), (-.35, .470, .285), (.05, .470, .275), (.32, .455, .335), (.55, .425, .435), (.85, .370, .484), (1.15, .295, .456), (1.45, .185, .372), (1.65, .090, .285), (1.765, 0, .224)])
fl_o = line([(-1.735, .410, .195), (-1.45, .405, .205), (-1.16, .400, .205), (-1.06, .425, .165), (-.95, .435, .095), (.18, .425, .085), (.32, .405, .180), (.44, .370, .430), (.60, .345, .530), (.85, .300, .558), (1.15, .228, .522), (1.45, .140, .416), (1.65, .068, .312), (1.767, 0, .228)])
fl_i = line([(-1.735, .270, .200), (-1.45, .270, .208), (-1.16, .270, .208), (-1.06, .255, .170), (-.95, .240, .095), (.18, .225, .085), (.32, .235, .200), (.44, .250, .480), (.60, .250, .600), (.85, .220, .624), (1.15, .165, .572), (1.45, .102, .444), (1.65, .050, .324), (1.768, 0, .230)])
ped = line([(-1.735, .230, .202), (-1.45, .230, .210), (-1.22, .232, .215), (-1.10, .240, .330), (-.95, .238, .420), (-.6, .220, .420), (0, .185, .405), (.22, .185, .470), (.40, .195, .590), (.60, .190, .655), (.85, .160, .664), (1.15, .116, .598), (1.45, .072, .460), (1.65, .034, .332), (1.769, 0, .231)])
top = line([(-1.735, 0, .204), (-1.45, 0, .212), (-1.22, 0, .218), (-1.10, 0, .335), (-.95, 0, .428), (-.6, 0, .428), (0, 0, .415), (.22, 0, .485), (.40, 0, .610), (.60, 0, .680), (.85, 0, .684), (1.15, 0, .612), (1.45, 0, .470), (1.65, 0, .338), (1.770, 0, .232)])
Z = gun[:, 2]
def skin(a, b, kind, bow=0., n=4):                                     # bow: how far the skin bulges out between the two lines
    P = []; d = b - a; nx = np.stack([d[:, 1], -d[:, 0], np.zeros(N)], 1); l = np.linalg.norm(nx, axis=1)[:, None] + 1e-9; w = np.broadcast_to(A(bow), (N,)) if np.ndim(bow) == 0 else bow
    rows = [[a[i] + d[i] * q + nx[i] / l[i] * w[i] * 4 * q * (1 - q) * min(1, l[i][0] / .12) for q in np.linspace(0, 1, n + 1)] for i in range(N)]
    F, K = grid(rows, lambda i, j: kind(Z[i]) if callable(kind) else kind); add('base', [p for r in rows for p in r], F, K, True)
rear = lambda z: z < -1.10
skin(keel, strake, HULL, 0, 3); skin(strake, chine, HULL, -.006, 4); skin(chine, edge, BODY, -.016, 7)
skin(edge, rim, RUBBER, 0, 1); skin(rim, rim2, RUBBER, .008, 4); skin(rim2, gun, lambda z: RUBBER if z > .45 else BODY, .006, 4)
skin(gun, lip, BODY, np.interp(Z, [-1.7, -1.2, -.4, .3, .8, 1.5], [.004, .014, .010, .012, .022, .010]), 6)
skin(lip, fl_o, lambda z: MAT if z < -1.10 else TRIM if z < .36 else BODY, np.interp(Z, [.3, .6, 1.5], [0, -.010, -.004]), 4)
skin(fl_o, fl_i, lambda z: MAT if z < .36 else BODY, np.interp(Z, [.4, .7, 1.5], [0, .010, .006]), 4)
skin(fl_i, ped, lambda z: MAT if rear(z) else TRIM if z < .44 else BODY, 0, 4)
skin(ped, top, lambda z: MAT if z < -1.24 else BODY, .004, 4)
# transom, closed across the back
back = [l[0] for l in (keel, strake, chine, edge, rim, rim2, gun, lip, fl_o, fl_i, ped, top)]; add('base', back + [A([0, .0, -1.70])], [(i + 1, i, 12) for i in range(11)], [RUBBER] * 11, True)

tree = lambda: BVHTree.FromPolygons([Vector(p) for g, P, F, K in parts if g == 'base' for p in P], [tuple(i + o for i in f) for (g, P, F, K), o in zip([q for q in parts if q[0] == 'base'], np.cumsum([0] + [len(q[1]) for q in parts if q[0] == 'base'])) for f in F])
SKIN = tree()
def drop(x, z):
    h = SKIN.ray_cast(Vector((x, 2, z)), Vector((0, -1, 0))); return h[0][1] if h[0] else .19

# ---------- front bumper, wrapped round the nose ----------
zs = np.concatenate([np.linspace(.30, 1.3, 30), 1.3 + .485 * (1 - (1 - np.linspace(0, 1, 26)[1:]) ** 1.9)]); q = spline([(.30, .600, .165, .008), (.42, .606, .175, .040), (.62, .598, .200, .085), (.85, .560, .215, .092), (1.10, .495, .222, .092), (1.35, .392, .212, .090), (1.55, .268, .194, .086), (1.68, .160, .180, .082), (1.755, .075, .172, .080), (1.782, 0, .170, .079)], zs); rows = []; dx = np.gradient(q[:, 0]); dz = np.gradient(zs); ln = np.hypot(dx, dz); nX, nZ = dz / ln, -dx / ln; nX[-1], nZ[-1] = 0, 1
for z, (x, y, h), a, b in zip(zs, q, nX, nZ):
    o = .021 * min(1, h / .05); rows.append([A([max(0, x - .06), y - h * 1.0, z - .06]), A([x + .004 * a, y - h * .98, z + .004 * b]), A([x + o * a, y - h * .35, z + o * b]), A([x + o * 1.15 * a, y + h * .28, z + o * 1.15 * b]), A([x, y + h * .92, z]), A([max(0, x - .035), y + h * 1.02, z - .030]), A([max(0, x - .08), y + h * .8, z - .07])])
F, K = grid(rows, TRIM); add('base', [p for r in rows for p in r], F, K, True)
for z in (.62, .84, 1.12): x, y, h = spline([(.30, .600, .165, .008), (.62, .598, .200, .085), (.85, .560, .215, .092), (1.10, .495, .222, .092), (1.35, .392, .212, .090)], A([z]))[0]; slab('base', (x + .021, y + .0, z + .01), (.006, .010, .010), DARK, 2.4, True, n=10, m=5)

# ---------- hood: a lower nose panel and the shield over it, both with pointed ends ----------
def cover(z0, z1, w, lift, chev, kind, edge_k, thick=.018, nu=17, nv=26, tail=0.):       # w, lift: along the panel, 0 tail end .. 1 nose end
    t = np.linspace(0, 1, nv); W = np.interp(t, np.linspace(0, 1, len(w)), w); L = np.interp(t, np.linspace(0, 1, len(lift)), lift); rows = []
    for i in range(nv):
        r = []
        for u in np.linspace(-1, 1, nu):
            a = abs(u); z = z0 + (z1 - z0) * t[i] + chev * (1 - a) * t[i] + tail * (1 - a) * (1 - t[i]); x = u * W[i]; r.append(A([x, drop(x, z) + L[i] * (1 - .28 * a ** 3), z]))
        rows.append(r)
    P = [p for r in rows for p in r]; F, K = grid(rows, kind); m = len(P); rimI = [j for j in range(nu)] + [i * nu + nu - 1 for i in range(1, nv)] + [(nv - 1) * nu + j for j in range(nu - 2, -1, -1)] + [i * nu for i in range(nv - 2, 0, -1)]
    n = A([0., 1., 0]); low = [P[i] - A([0, L[i // nu] + thick, 0]) + A([.010 * np.sign(P[i][0]), 0, 0]) for i in rimI]; F = [f[::-1] for f in F]; c = len(rimI); F += [(rimI[j], rimI[(j + 1) % c], m + (j + 1) % c, m + j) for j in range(c)]; K += [edge_k] * c; add('base', P + low, F, K)
cover(1.02, 1.50, [.150, .160, .140, .100, .060], [.020, .022, .020, .018, .014], .085, BODY, DARK)
cover(.705, 1.17, [.115, .165, .178, .165, .118], [.165, .125, .085, .055, .040], .110, TRIM, DARK, tail=-.02)
cover(.735, 1.00, [.085, .125, .125, .070], [.186, .146, .105, .080], .080, BODY, DARK, tail=-.015)
slab('base', (0, .425, 1.462), (.021, .021, .006), METAL, 2, turn=(-.85, 0, 0), n=20, m=6)      # a round badge on the nose
# steering tower's foot, glove box lid, and the screen the driver reads
loft('base', [[A([x * w, y, z]) for x, z in ((1, -.5), (1, .35), (.62, .5), (-.62, .5), (-1, .35), (-1, -.5), (-.7, -.62), (.7, -.62)) for z in (zc + z * d,)] for y, w, d, zc in ((.52, .150, .26, .43), (.655, .135, .22, .46), (.715, .100, .15, .455), (.745, .070, .10, .445))], TRIM)
slab('base', (0, .800, .660), (.092, .010, .058), SCREEN, 6, turn=(-.95, 0, 0)); slab('base', (0, .790, .672), (.108, .012, .072), DARK, 6, turn=(-.95, 0, 0))
# mirrors, standing off the shield on both sides
def ring8(cx, cy, z, w, h, sl=0., cut=.35): return [A([cx + a * w, cy + b * h + a * sl, z - a * w * .30]) for a, b in ((-1, -1 + cut), (-1 + cut, -1), (1 - cut, -1), (1, -1 + cut * 1.4), (1, 1 - cut), (1 - cut, 1), (-1 + cut, 1), (-1, 1 - cut))]
mr = [ring8(.235, .620, 1.060, .030, .012, .004), ring8(.250, .636, 1.000, .062, .026, .004), ring8(.280, .664, .880, .098, .044, .002), ring8(.300, .686, .770, .118, .056, .0), ring8(.302, .690, .705, .118, .056, .0)]
loft('base', mr, TRIM, mirror=True); loft('base', [ring8(.302, .690, .7035, .108, .047), ring8(.302, .690, .7015, .104, .044)], GLASS, mirror=True); tube('base', [(.13, .640, .82), (.20, .655, .82), (.27, .680, .82)], [.034, .028, .026], TRIM, 10, mirror=True)
# pods low on the flanks, and the vented plates behind them
slab('base', (.452, .395, .800), (.062, .070, .125), TRIM, 3.4, True, (.10, .42, -.12), 26, 12); slab('base', (.480, .398, .815), (.052, .045, .085), RUBBER, 3.6, True, (.10, .42, -.12), 22, 10)
def plate(x, y0, y1, z0, z1, kind, t=.014, lean=.0, slant=.09):
    P = [A([x + lean * (y - y0) + o, y, z]) for o in (0, t) for y, z in ((y0, z0), (y0, z1), (y1, z1 + slant), (y1, z0 + slant * .55))]; add('base', P, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], kind, True)
plate(.205, .20, .375, -.12, .20, TRIM, .020); [plate(.224, .235 + .042 * i, .252 + .042 * i, -.07 + .022 * i, .165 + .022 * i, DARK, .006, slant=.008) for i in range(3)]

# ---------- seat: three steps, the last with a backrest ----------
def seat(group, prof, z0, z1, n, base):
    t = np.linspace(z0, z1, n); q = spline(prof, t); rings = []
    for z, (y, w, dish, lo) in zip(t, q):
        e = min(1, (z1 - z) / .05, (z - z0) / .03 + .35); h = y - lo; W = w * (.86 + .14 * e); full = [(0, y - dish), (W * .38, y - dish * .7), (W * .62, y - dish * .1), (W * .80, y - h * .05), (W * .95, y - h * .20), (W * 1.04, y - h * .42), (W * 1.09, y - h * .68), (W * 1.10, lo + h * .10), (W * 1.03, lo)]; c = 2.7 + .95 * math.cos((z - base) * 9.5); s = np.concatenate([np.linspace(0, c, 5), np.linspace(c, 6.1, 5)[1:], [7, 8]]); half = [tuple(np.interp(v, range(9), A(full)[:, o]) for o in (0, 1)) for v in s]
        rings.append([A([x, yy, z]) for x, yy in half] + [A([-x, yy, z]) for x, yy in half[:0:-1]])
    m = len(rings[0]); nh = 11
    def kind(i, j):
        k = j if j < nh - 1 else m - 1 - j; return SEAT if k < 4 else PANEL if k < 8 else SEAT
    loft(group, rings, kind)
seat('base', [(-.70, .640, .205, .012, .425), (-.56, .642, .205, .014, .420), (-.44, .645, .200, .012, .415), (-.36, .628, .195, .010, .412), (-.29, .560, .190, .014, .410), (-.20, .532, .186, .018, .408), (-.05, .528, .180, .018, .410), (.10, .545, .165, .012, .430), (.22, .578, .135, .004, .480), (.31, .612, .095, 0, .550)], -.70, .31, 74, -.42)
seat('cruise', [(-1.17, .800, .165, .010, .560), (-1.11, .815, .185, .012, .480), (-1.05, .770, .198, .014, .440), (-.985, .706, .205, .016, .430), (-.90, .694, .208, .018, .428), (-.76, .700, .208, .016, .428), (-.695, .690, .205, .010, .428), (-.655, .640, .200, .006, .430)], -1.17, -.655, 44, -.92)
# the frame that carries the backrest, its handle, and the tail pieces either side of the deck
for s in (1,):
    arm = [(-.62, .395, .470), (-.80, .425, .500), (-.98, .470, .560), (-1.10, .545, .660), (-1.19, .640, .765), (-1.225, .735, .800)]; t = np.linspace(-1.225, -.62, 26); q = spline(arm, t); loft('cruise', [[A([x, y, z]) for x, y in ((.218, a), (.246, a), (.252, (a + b) / 2), (.240, b), (.205, b))] for z, (a, b) in zip(t, q)], TRIM, mirror=True)
loft('cruise', [[A([x, y, z + dz]) for y, dz in ((.56, .030), (.56, -.012), (.70, -.045), (.81, -.040), (.825, -.018), (.80, .010))] for x, z in zip(np.linspace(-.235, .235, 21), -1.18 - .040 * np.cos(np.linspace(-1.35, 1.35, 21)))], TRIM)
tube('cruise', [(.17, .600, -1.205), (.15, .610, -1.275), (.08, .612, -1.300), (-.08, .612, -1.300), (-.15, .610, -1.275), (-.17, .600, -1.205)], .015, RUBBER, 10, soft=2)
t = np.linspace(-1.36, -.82, 26); q = spline([(-1.36, .225, .252, .245, .300), (-1.22, .225, .330, .240, .325), (-1.10, .235, .410, .240, .345), (-.95, .250, .455, .232, .345), (-.82, .250, .430, .222, .335)], t); loft('base', [[A([x, y, z]) for x, y in ((.02, a - .02), (d, a - .02), (d + .055, a), (d + .040, (a + b) / 2 + .02), (c, b), (.02, b + .004))] for z, (a, b, c, d) in zip(t, q)], lambda i, j: TRIM if j in (2, 3) else BODY, mirror=True)
# sport: a short tail over the last step, with two fins
loft('sport', [[A([x * w, y0 + (y1 - y0) * f, z]) for x, f in ((1.06, 0), (1.05, .5), (.92, .88), (.5, 1), (0, 1.03), (-.5, 1), (-.92, .88), (-1.05, .5), (-1.06, 0))] for z, w, y0, y1 in ((-1.30, .150, .21, .330), (-1.22, .185, .21, .430), (-1.05, .205, .40, .545), (-.85, .212, .42, .585), (-.72, .208, .42, .600), (-.68, .200, .42, .590))], lambda i, j: TRIM if j in (0, 7, 8) else BODY)
loft('sport', [[A([x, y, z]) for x, y in ((.395 + o, .30), (.425 + o, .30), (.418 + o * 1.4, .30 + h), (.404 + o * 1.4, .30 + h))] for z, h, o in ((-.92, .010, 0), (-1.10, .110, .004), (-1.32, .190, .010), (-1.40, .185, .012))], ACCENT, mirror=True)

# ---------- hull fittings ----------
loft('base', [[A([x, y, z]) for x, y in ((.44, -.075 - h * .3), (.545 + .035 * g, -.055 - h * .45), (.560 + .050 * g, -.020), (.560 + .040 * g, .020 + h * .4), (.50, .040 + h * .3))] for z, g, h in ((-1.46, 0, .0), (-1.41, .8, .03), (-1.30, 1, .045), (-.90, 1, .045), (-.80, .8, .03), (-.70, 0, .0))], TRIM, mirror=True)
for z in (-1.34, -1.17, -1.00, -.86): slab('base', (.606, .002, z), (.006, .011, .011), DARK, 2.4, True, n=10, m=5)
tube('base', [(.46, .150, -1.70), (.42, .150, -1.775), (.30, .150, -1.79), (-.30, .150, -1.79), (-.42, .150, -1.775), (-.46, .150, -1.70)], .036, RUBBER, 12, soft=2)      # stern bumper
tube('base', [(.20, .115, -1.70), (.19, .010, -1.80), (.16, -.030, -1.82), (-.16, -.030, -1.82), (-.19, .010, -1.80), (-.20, .115, -1.70)], .014, METAL, 10, soft=2)        # boarding step
slab('base', (0, -.225, -1.58), (.30, .012, .17), METAL, 6)                                                                            # ride plate
tube('base', [(0, .030, 1.520), (.026, .006, 1.570), (.024, -.030, 1.560), (0, -.046, 1.505), (-.024, -.030, 1.560), (-.026, .006, 1.570)], .009, METAL, 8, close=True, soft=2)     # bow eye
def ringz(z, r, n=22): return [A([math.cos(a) * r, -.095 + math.sin(a) * r, z]) for a in np.arange(n) * 2 * math.pi / n]
loft('base', [ringz(-1.55, .125), ringz(-1.66, .120), ringz(-1.665, .092), ringz(-1.76, .080), ringz(-1.76, .060), ringz(-1.68, .050)], lambda i, j: RUBBER if i < 1 else METAL if i < 4 else DARK, True)
# tow pole: the rope is tied at (0, .75, -1.3)
tube('base', [(0, .20, -1.42), (0, .225, -1.42)], [.075, .070], TRIM, 18); tube('base', [(0, .22, -1.42), (0, .60, -1.36), (0, .712, -1.312)], [.024, .021, .020], TRIM, 12, soft=1)
for s in (1, -1): tube('base', [(s * .15, .21, -1.56), (0, .50, -1.378)], .011, METAL, 8)
loft('base', [[A([math.cos(a) * r, y, -1.3 + math.sin(a) * r]) for a in np.arange(18) * 2 * math.pi / 18] for y, r in ((.700, .020), (.704, .044), (.722, .044), (.728, .018), (.768, .018), (.774, .040), (.788, .036), (.790, .010))], lambda i, j: METAL if 2 < i < 5 else ACCENT)
# rescue: bumper round the nose, rails for getting people aboard, a whip with a light
tube('rescue', [(.56, .295, .55), (.555, .350, .72), (.50, .385, .98), (.40, .380, 1.24), (.25, .335, 1.50), (.10, .285, 1.70), (0, .270, 1.76), (-.10, .285, 1.70), (-.25, .335, 1.50), (-.40, .380, 1.24), (-.50, .385, .98), (-.555, .350, .72), (-.56, .295, .55)], .042, ACCENT, 12, soft=2)
tube('rescue', [(.475, .20, -1.66), (.485, .50, -1.60), (.485, .50, -1.14), (.470, .28, -1.02)], .018, METAL, 10, soft=3, mirror=True)
tube('rescue', [(-.40, .20, -1.62), (-.42, .9, -1.68), (-.44, 1.72, -1.80)], [.014, .011, .007], RUBBER, 8); slab('rescue', (-.441, 1.755, -1.803), (.034, .048, .034), ACCENT, 2.4)

# ---------- handlebars: their own model, turning about the pivot. Local frame: origin at the pivot ----------
PIV = A([0, .850, .400])
loft('bars', [[A([x * w, y, zc + z * d]) for x, z in ((1, -.6), (1, .4), (.55, 1), (-.55, 1), (-1, .4), (-1, -.6), (-.6, -1), (.6, -1))] for y, w, d, zc in ((-.150, .098, .085, .052), (-.09, .080, .080, .038), (-.03, .088, .080, .016), (.010, .112, .080, .002), (.040, .118, .074, -.004), (.060, .096, .060, -.008), (.072, .060, .044, -.010))], TRIM)
loft('bars', [[A([x * w, .064 + dy, -.012 + z * d]) for x, z in ((1, -.7), (.7, .9), (-.7, .9), (-1, -.7))] for dy, w, d in ((.008, .050, .036), (.013, .044, .031))], ACCENT)
arm = [(.02, .012, .010, .052, .044), (.10, .022, .004, .046, .038), (.17, .036, -.022, .032, .027), (.23, .042, -.058, .020, .019)]; t = np.linspace(.02, .23, 14); q = spline(arm, t); loft('bars', [[A([x, y + math.sin(a) * h, z + math.cos(a) * d]) for a in np.arange(12) * 2 * math.pi / 12] for x, (y, z, d, h) in zip(t, q)], TRIM, mirror=True)
tube('bars', [(.225, .045, -.062), (.24, .045, -.070), (.30, .045, -.098), (.36, .045, -.127), (.425, .045, -.158), (.432, .045, -.161), (.450, .045, -.170)], [.0180, .0205, .0185, .0195, .0180, .0245, .0225], RUBBER, 14, mirror=True)
tube('bars', [(.205, .046, -.022), (.27, .044, -.030), (.36, .040, -.066), (.405, .038, -.096)], [.008, .007, .006, .007], METAL, 8, soft=1, mirror=True); slab('bars', (.205, .047, -.040), (.026, .024, .030), DARK, 3.2, True, (0, .42, 0), 14, 6)

# ---------- smooth where it curves, sharp where it is creased; then shade the corners ----------
PT = np.vstack([p[1] for p in parts]); off = np.cumsum([0] + [len(p[1]) for p in parts]); FA = [tuple(i + o for i in f) for p, o in zip(parts, off) for f in p[2]]; FK = [k for p in parts for k in p[3]]; FG = [p[0] for p in parts for _ in p[2]]
TR = []; TK = []; TG = []
for f, k, g in zip(FA, FK, FG):
    for i in range(1, len(f) - 1):
        t = (f[0], f[i], f[i + 1]); ar = np.linalg.norm(np.cross(PT[t[1]] - PT[t[0]], PT[t[2]] - PT[t[0]]))
        if ar > 1e-8: TR.append(t); TK.append(k); TG.append(g)
TR = A(TR); TN = np.cross(PT[TR[:, 1]] - PT[TR[:, 0]], PT[TR[:, 2]] - PT[TR[:, 0]]); UN = TN / np.linalg.norm(TN, axis=1)[:, None]
key = {}; at = np.zeros(len(PT), int)
for i, p in enumerate(np.round(PT * 5000).astype(int)): at[i] = key.setdefault((p[0], p[1], p[2]), len(key))
near = [[] for _ in key]
for i, t in enumerate(TR):
    for v in set(at[list(t)]): near[v].append(i)
order = ['base', 'cruise', 'sport', 'rescue', 'bars']; verts = {}; VP = []; VN = []; VK = []; idx = {g: [] for g in order}
for i, t in enumerate(TR):
    for v in t:
        q = near[at[v]]; n = TN[[j for j in q if UN[j] @ UN[i] > .80 and TG[j] == TG[i]]].sum(0); n /= np.linalg.norm(n) + 1e-12; k = (TG[i], at[v], TK[i], *np.round(n * 40).astype(int))
        if k not in verts: verts[k] = len(VP); VP.append(PT[v]); VN.append(n); VK.append(TK[i])
        idx[TG[i]].append(verts[k])
VP, VN, VK = A(VP), A(VN), A(VK); VG = [k[0] for k in verts]; occ = np.ones(len(VP)); np.random.seed(3); dirs = np.random.normal(size=(28, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]
for g in order:
    seen = {'base': ('base', 'cruise'), 'cruise': ('base', 'cruise'), 'sport': ('base', 'sport'), 'rescue': ('base', 'rescue', 'cruise'), 'bars': ('bars',)}[g]; tr = BVHTree.FromPolygons([Vector(p) for p in PT], [tuple(map(int, t)) for t, q in zip(TR, TG) if q in seen])
    for i in [i for i, q in enumerate(VG) if q == g]:
        o = Vector(VP[i] + VN[i] * .006); s = 0.
        for d in dirs: v = d + VN[i] * 1.05; h = tr.ray_cast(o, Vector(v / np.linalg.norm(v)), .30); s += 1 if h[0] is None else min(1, h[3] / .30)
        occ[i] = .20 + .80 * (s / len(dirs)) ** .9
buf = np.zeros(len(VP), dtype=[('p', '<i2', 3), ('n', 'i1', 3), ('k', 'u1'), ('o', 'u1'), ('x', 'u1')]); buf['p'] = np.round(VP * 12000); buf['n'] = np.round(VN * 127); buf['k'] = VK; buf['o'] = np.round(occ * 255)
flat = []; groups = {}
for g in order: groups[g] = [len(flat), len(idx[g])]; flat += idx[g]
assert len(VP) < 65536
meta = dict(n=len(VP), groups=groups, pivot=[round(float(v), 4) for v in PIV])
with open(os.path.join(HERE, '..', 'mod', 'ski.js'), 'w') as f:
    f.write('// The jet ski, modelled in Blender by blender/ski.py. Do not edit by hand.\n(window.Foil = window.Foil || {}).skiShape = [%s, "%s", "%s"];\n' % (json.dumps(meta), base64.b64encode(buf.tobytes()).decode(), base64.b64encode(A(flat, '<u2').tobytes()).decode()))
print('INFO ski points', len(VP), 'triangles', len(TR), {g: v[1] // 3 for g, v in groups.items()})

# ---------- pictures ----------
if OUT:
    os.makedirs(OUT, exist_ok=True); sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.view_settings.view_transform = 'Standard'
    for o in list(sc.objects): bpy.data.objects.remove(o)
    COL = {BODY: ((.006, .006, .007), .10, 0), HULL: ((.012, .012, .013), .35, 0), TRIM: ((.022, .022, .024), .55, 0), SEAT: ((.018, .018, .02), .6, 0), PANEL: ((.16, .16, .17), .55, 0), MAT: ((.02, .02, .021), .9, 0), METAL: ((.6, .6, .62), .25, 1), RUBBER: ((.014, .014, .015), .7, 0), ACCENT: ((.62, .38, .06), .35, 0), GLASS: ((.6, .65, .7), .03, 1), DARK: ((.004, .004, .004), .6, 0), SCREEN: ((.01, .03, .05), .08, 0)}
    mats = []
    for k in range(12): m = bpy.data.materials.new(str(k)); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; c, r, me_ = COL[k]; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = me_; mats.append(m)
    B3 = lambda p: (float(p[0]), float(-p[2]), float(p[1])); obs = {}
    for g in order:
        me = bpy.data.meshes.new(g); ix = A(idx[g]).reshape(-1, 3); used, inv = np.unique(ix, return_inverse=True); me.from_pydata([B3(VP[i] + (PIV if g == 'bars' else 0)) for i in used], [], inv.reshape(-1, 3).tolist()); [me.materials.append(m) for m in mats]
        me.polygons.foreach_set('material_index', VK[ix[:, 0]].astype(np.int32)); me.polygons.foreach_set('use_smooth', [True] * len(ix)); me.update(); ob = bpy.data.objects.new(g, me); sc.collection.objects.link(ob); obs[g] = ob
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.8, .85, .9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55; [setattr(m, 'use_backface_culling', True) for m in mats]      # a face turned inside out shows up as a hole here, as it would in the game
    for loc, e, sz in (((-3, -3, 4), 420, 3), ((4, -2, 3), 260, 2.5), ((1, 5, 3.5), 260, 3)): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = sz; lo = bpy.data.objects.new('l', l); lo.location = loc; lo.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(lo)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 70
    def shot(name, at, yaw, dist, up, show, rx=1200, ry=720):
        for g, o in obs.items(): o.hide_render = g not in show
        a = math.radians(yaw); c = Vector(B3(at)); cam.location = c + Vector((math.sin(a) * dist, -math.cos(a) * dist, up)); cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.resolution_x, sc.render.resolution_y = rx, ry; sc.render.filepath = os.path.join(OUT, 'ski-' + name + '.png'); bpy.ops.render.render(write_still=True)
    T = ('base', 'cruise', 'bars'); m = (0, .28, 0); shot('side', m, 90, 7.6, .3, T); shot('front', (0, .35, .6), 0, 6.0, .9, T); shot('quarter', m, 42, 7.2, 2.6, T); shot('rear', m, 148, 7.2, 2.6, T); shot('top', m, 90, .01, 7.6, T); shot('sport', m, 42, 7.2, 2.2, ('base', 'sport', 'bars')); shot('rescue', m, 130, 7.6, 2.2, ('base', 'cruise', 'rescue', 'bars'))
