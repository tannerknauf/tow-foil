# Builds one rider in Blender and writes it to mod/rider-<id>.js for the game.
#   blender -b --factory-startup --python blender/build.py -- <grayson|tanner|caitlin> <human_base_meshes_bundle.blend> [folder for renders]
# The bodies start from Blender's own Human Base Meshes bundle: https://www.blender.org/download/demo-files/ (Asset bundles).
# Blender axes here: x his left, z up, he faces -y. The game wants x left, y up, z forward.
import bpy, sys, os, math, json, base64, random
import sys; sys.dont_write_bytecode = True
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from people import PEOPLE

ID, BUNDLE, *REST = sys.argv[sys.argv.index('--') + 1:]
OUT = REST[0] if REST else ''
C = PEOPLE[ID]; HERE = os.path.dirname(os.path.abspath(__file__)); rnd = random.Random(C.get('seed', 7)); np.random.seed(C.get('seed', 7))
SKIN, SUIT, VEST, WEB, HAIR, CAP, EYE, GLASS, CLOTH, LEATHER, PLATE, PAINT = range(12)
A = np.array
def unit(v): v = A(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def step(a, b, v): k = np.clip((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)

# ---------- the base body, read at full detail ----------
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
name = 'GEO-body_%s_realistic' % C['base']
with bpy.data.libraries.load(BUNDLE) as (a, b): b.objects = [name]
src = b.objects[0]; bpy.context.scene.collection.objects.link(src); src.location = (0, 0, 0)
n0 = len(src.data.vertices); F = [tuple(p.vertices) for p in src.data.polygons]
src.modifiers[0].levels = 2; dg = bpy.context.evaluated_depsgraph_get(); ev = src.evaluated_get(dg); me = ev.to_mesh()
co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); V = co.reshape(-1, 3)[:n0].copy()      # a subdivided mesh keeps its first corners first
ev.to_mesh_clear(); bpy.data.objects.remove(src)
V[:, 2] -= V[:, 2].min(); BASE = 1.69 if C['base'] == 'male' else 1.639; Z = lambda z: z            # landmarks below are in the base's own metres
S = 1.78 / BASE
nb = [set() for _ in range(n0)]
for f in F:
    for i in range(len(f)): nb[f[i]].add(f[i - 1]); nb[f[i - 1]].add(f[i])
nb = [np.fromiter(s, int) for s in nb]
E = A([(i, j) for i in range(n0) for j in nb[i]]); deg = np.bincount(E[:, 0], minlength=n0)[:, None]
def smooth(P, w, it, k=0.5):
    P = P.copy()
    for _ in range(it):
        q = np.zeros_like(P); np.add.at(q, E[:, 0], P[E[:, 1]]); P += (q / deg - P) * k * w[:, None]
    return P
def normals(P, F):
    N = np.zeros_like(P); T = A([(f[0], f[i], f[i + 1]) for f in F for i in range(1, len(f) - 1)]); c = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for i in range(3): np.add.at(N, T[:, i], c)
    return unit(N)

# ---------- likeness: soft pushes at places on the face, the same on both sides ----------
fem = C['base'] == 'female'; LM = dict(eye=(.033, -.1215, 1.5325), mouth=(0, -.146, 1.4636), chin=(0, -.134, 1.435), nose=(0, -.170, 1.502), jaw=(.056, -.080, 1.462), brow=(.034, -.135, 1.548), cheek=(.050, -.112, 1.500), skull=(0, -.030, 1.550)) if fem else dict(eye=(.033, -.1218, 1.5797), mouth=(0, -.150, 1.5077), chin=(0, -.140, 1.474), nose=(0, -.176, 1.545), jaw=(.058, -.085, 1.496), brow=(.034, -.138, 1.592), cheek=(.052, -.115, 1.544), skull=(0, -.035, 1.597))
head_w = step(LM['chin'][2] - .055, LM['chin'][2] + .0, V[:, 2]) * (np.abs(V[:, 0]) < .13); hc = A(LM['skull'])
if not os.path.exists(os.path.join(HERE, 'faces.json')): sys.exit('faces.json is missing. It holds measurements of real faces, so it is not in this repo. Ask Grayson for it.')
# faces.json: 478 places on the base's face and how far each sits from there on the real one, measured on photos: x, z, then the move x, y, z, in millimetres
FACES = {k: A(v) / 1000 for k, v in json.load(open(os.path.join(HERE, 'faces.json'))).items()}; FL = FACES[ID]; FD = FL[:, 2:].copy()
if not fem: mean_ = (FACES['grayson'][:, 2:] + FACES['tanner'][:, 2:]) / 2; FD = mean_ + (FD - mean_) * C.get('more', 1.5)            # brothers: lean on what differs
BB = BVHTree.FromPolygons([Vector(p) for p in V], F); FP = []
for q in FL: h = BB.ray_cast(Vector((q[0], -.5, q[1])), Vector((0, 1, 0)), .6); FP.append(A(h[0]) if h[0] and h[0][1] < -.03 else A([q[0], np.nan, q[1]]))
FP = A(FP); ok_ = ~np.isnan(FP[:, 1]) & (np.arange(478) < 468); FC = FP[ok_]
kern = lambda P, Q, l=.055: (lambda r: (1 + r) * np.exp(-r))(np.linalg.norm(P[:, None] - Q[None], axis=2) * 1.732 / l)
RW = np.linalg.solve(kern(FC, FC) + np.eye(len(FC)) * .03, FD[ok_])
def deform(P, exact=None):                                           # the whole head follows its measured places, then a few soft pushes, then head size
    P = np.atleast_2d(A(P, float)).copy(); w = step(LM['chin'][2] - .055, LM['chin'][2], P[:, 2]) * (np.abs(P[:, 0]) < .13); D = kern(P, FC) @ RW if exact is None else exact; P += D * w[:, None]
    for where, off, r, push in C['face']:
        q = P.copy(); q[:, 0] = np.abs(q[:, 0]); d = np.linalg.norm((q - A(LM[where]) - A(off)) / A(r if isinstance(r, tuple) else (r,) * 3), axis=1); k = np.exp(-d * d * 1.6) * w; p = A(push, float)
        P[:, 0] += k * p[0] * np.sign(P[:, 0]) * np.clip(np.abs(P[:, 0]) / .008, 0, 1); P[:, 1] += k * p[1]; P[:, 2] += k * p[2]
    return P + (P - hc) * (A(C['head']) - 1) * w[:, None]
MK = deform(np.where(np.isnan(FP), 0, FP), FD); V = deform(V); lm = {k: deform(v)[0] for k, v in LM.items()}

# ---------- joints ----------
def arm_axis():
    m = (V[:, 0] > .30) & (V[:, 2] > .62); q = V[m]; tip = q[np.argmin(q[:, 2] - q[:, 0] * .4)]; sh = A([.153, .012, 1.312]) if fem else A([.166, .010, 1.340]); return sh, tip
sh, tip = arm_axis(); d = unit(tip - sh); Lm = V[(V[:, 0] > .15) & (V[:, 2] > .78)]; t = (Lm - sh) @ d; total = np.linalg.norm(tip - sh)
def slab(u, h=.012):
    q = Lm[(np.abs(t - u) < h)]; q = q[np.linalg.norm(q - (sh + d * u), axis=1) < .11]; c = q.mean(0); return c, np.linalg.norm(q - c, axis=1).mean()
us = np.linspace(total - .197, total - .170, 10) if fem else np.linspace(total * .62, total * .80, 16); wr_u = us[int(np.argmin([slab(u)[1] for u in us]))]; wr = slab(wr_u)[0]; el_u = wr_u * .53; el = slab(el_u)[0] + A([0, .006, 0])
hd = unit(tip - wr)
leg = lambda z: V[(np.abs(V[:, 2] - z) < .02) & (V[:, 0] > .02) & (V[:, 0] < .26)].mean(0)
kz, az = (.462, .078) if not fem else (.455, .076); kn = leg(kz); an = V[(np.abs(V[:, 2] - az) < .012) & (V[:, 0] > .02) & (V[:, 0] < .26) & (V[:, 1] > -.01)].mean(0); hip = A([.086 if not fem else .084, .000, .888 if not fem else .872])
ft = V[(V[:, 2] < .05) & (V[:, 0] > .02)]; toe_tip = ft[np.argmin(ft[:, 1])]; fd = unit((toe_tip - an) * A([1, 1, 0]))
SP = A([0, .012, 0]); J = dict(P=A([0, hip[1], hip[2]]), s1=A([0, .008, hip[2] + .135]), s2=A([0, .010, hip[2] + .275]), nk=A([0, .010, 1.400 if not fem else 1.365]), hb=A([0, -.012, LM['chin'][2] + .035]), hc=A([0, -.030, LM['chin'][2] + .115]), sh=sh, el=el, wr=wr, hip=hip, kn=kn, an=an)

# girth: thicker or leaner, limb by limb
g = C.get('girth', {});
def swell(a, b, k, sel):
    ax = b - a; u = np.clip(((V - a) @ ax) / (ax @ ax), 0, 1)[:, None]; c = a + ax * u; V[sel] += ((V - c) * k)[sel]
for sd in (1, -1):
    m = lambda p: p * A([sd, 1, 1]); on = V[:, 0] * sd > 0
    armz = on & (np.abs(V[:, 0]) > .19) & (V[:, 2] > .8); swell(m(sh), m(wr), g.get('arm', 0), armz & (((V - m(sh)) @ (d * A([sd, 1, 1]))) < wr_u - .01)); swell(m(hip), m(kn), g.get('leg', 0), on & (V[:, 2] < hip[2] - .12) & (V[:, 2] > kz) & (np.abs(V[:, 0]) < .25)); swell(m(kn), m(an), g.get('leg', 0), on & (V[:, 2] <= kz) & (V[:, 2] > az + .02))
tw = step(hip[2] - .10, hip[2] + .05, V[:, 2]) * (1 - step(J['nk'][2] - .10, J['nk'][2] - .02, V[:, 2])) * (np.abs(V[:, 0]) < .19); V[:, 0] *= 1 + g.get('trunk', 0) * tw; V[:, 1] += (V[:, 1] - .0) * g.get('trunk', 0) * tw

# ---------- skeleton weights ----------
NB = 23; W = np.zeros((n0, NB)); x, y, z = V.T; ax_ = np.abs(x)
def along(p, a, b): q = b - a; return ((p - a) @ q) / np.linalg.norm(q)
def seg(p, a, b): q = b - a; u = np.clip(((p - a) @ q) / (q @ q), 0, 1)[:, None]; return np.linalg.norm(p - a - q * u, axis=1)
a1 = step(J['s1'][2] - .06, J['s1'][2] + .06, z); a2 = step(J['s2'][2] - .07, J['s2'][2] + .07, z); a3 = step(J['nk'][2] - .015, J['nk'][2] + .055, z); a4 = step(J['hb'][2] - .035, J['hb'][2] + .030, z + (-y - .03) * .35)
tr = np.stack([1 - a1, a1 * (1 - a2), a2 * (1 - a3), a3 * (1 - a4), a4], 1)
M = V * A([1, 1, 1]); M[:, 0] = ax_; ad = unit(el - sh)
near_arm = np.minimum(np.minimum(seg(M, sh, el), seg(M, el, wr)), seg(M, wr, wr + hd * .20) * .58); inarm = (ax_ > .10) & (z > .62) & (z < J['nk'][2] + .02) & ((near_arm < .072) | (z > sh[2] - .13))
ua = along(M, sh, sh + ad); arm = step(-.050, .055, ua + (sh[2] - z) * .10) * inarm * step(.115, .150, ax_ + (z - sh[2] + .16) * .12 * 0)
arm[(z < sh[2] - .10) & (ax_ < .185) & (near_arm > .050)] = 0; arm[(z < sh[2] - .22) & (near_arm < .072) & (ax_ > .19)] = 1; ah = np.linalg.norm((M - (sh + A([.020, 0, -.045]))) / A([.075, .110, .098]), axis=1); nx = normals(V, F)[:, 0] * np.sign(x); axx = sh[0] + (sh[2] - z) * ad[0] / -ad[2]; low = (z < sh[2] - .085) & (z > el[2] + .035) & (ax_ < axx - .004); arm[low & (nx > .1) & (near_arm > .052)] = 0; arm[low & (nx < -.1) & (near_arm < .072)] = 1; arm = smooth(np.repeat(arm[:, None], 3, 1), ((z > 1.12) & (z < J['nk'][2] + .03) & (ax_ > .08) & (ax_ < .27)).astype(float), 6)[:, 0]
uf = along(M, el, wr); fore = step(-.035, .035, uf); uh = (M - wr) @ hd; hand = step(-.018, .014, uh)
lu = step(hip[2] + .055, hip[2] - .075, z + (ax_ - .09) * -.35 + np.clip(y, 0, .1) * .5) * (1 - arm); mid = step(0, .03, ax_)
shin = step(kz + .045, kz - .045, z); foot = step(az + .035, az - .015, z)
# fingers: everything beyond the knuckles that is not the thumb
reach = uh[(x > .2) & (z > .62) & (z < sh[2])].max()
def lumps(k):
    fs = set(np.where((x > .2) & (uh > k * reach) & (z > .62) & (z < sh[2]))[0].tolist()); out = []
    while fs:
        st = [fs.pop()]; comp = [st[0]]
        while st:
            for j in nb[st.pop()]:
                if j in fs: fs.discard(j); st.append(j); comp.append(j)
        out.append(comp)
    return [c for c in out if len(c) > 8]
two = sorted(lumps(.447), key=lambda c: uh[c].max()); thumb = two[0] if len(two) > 1 and uh[two[0]].max() < .8 * reach else []; fing = [c for c in lumps(.60) if uh[c].max() > .74 * reach]
print('INFO', ID, 'jawcheck', round(float(V[(ax_ < .01) & (y < -.05) & (z > J['nk'][2] + .03)][:, 2].min()), 3), 'hand', round(reach, 3), 'thumb', len(thumb), 'fingers', [len(c) for c in fing])
cent = [V[c].mean(0) for c in fing]; hinge = unit(cent[0] - cent[-1]) if len(cent) > 1 else A([0, 1, 0]); far2 = max(((i, j) for i in range(len(cent)) for j in range(len(cent))), key=lambda q: np.linalg.norm(cent[q[0]] - cent[q[1]])) if len(cent) > 1 else (0, 0); hinge = unit(cent[far2[0]] - cent[far2[1]])
hinge = unit(hinge - hd * (hinge @ hd)); palm = unit(np.cross(hd, hinge)); th_c = V[thumb].mean(0) if len(thumb) else wr
inward = A([-1, 0, -.2]); palm = palm if palm @ inward > 0 else -palm; hinge = unit(np.cross(palm, hd))
K1, K2 = .44 * reach, .64 * reach; f1 = np.zeros(n0); f2 = np.zeros(n0); tset = np.zeros(n0, bool); tset[thumb] = True
near_t = np.zeros(n0); near_t[thumb] = 1
f1 = step(K1 - .012, K1 + .014, uh) * (ax_ > .2) * (z > .62); f2 = step(K2 - .010, K2 + .012, uh) * (ax_ > .2) * (z > .62)
mirror_t = {tuple(np.round(V[i] * A([-1, 1, 1]), 3)) for i in thumb}
isT = tset | A([tuple(np.round(v, 3)) in mirror_t for v in V]); tc = V[thumb].mean(0) if len(thumb) else None
if tc is not None:                                               # keep the root of the thumb still as well
    rt = np.linalg.norm(M - (tc - hd * .03), axis=1); side = (M - wr) @ unit(tc - wr - hd * ((tc - wr) @ hd)); f1 *= 1 - np.maximum(isT, step(.030, .042, side) * (uh < .52 * reach)); f2 *= 1 - isT
for s, (ab, lb, fb) in ((1, (5, 11, 17)), (-1, (8, 14, 19))):
    on = (x * s > 0) | (ax_ < 1e-5); hf = .5 if s == 1 else .5; k = np.where(ax_ < .03, .5 + .5 * np.sign(x) * s * step(0, .03, ax_), (x * s > 0).astype(float)); L_ = lu * k; R_ = arm * (x * s > 0)
    W[:, ab] = R_ * (1 - fore); W[:, ab + 1] = R_ * fore * (1 - hand); h_ = R_ * fore * hand; W[:, ab + 2] = h_ * (1 - f1); W[:, fb] = h_ * f1 * (1 - f2); W[:, fb + 1] = h_ * f1 * f2
    W[:, lb] = L_ * (1 - shin); W[:, lb + 1] = L_ * shin * (1 - foot); W[:, lb + 2] = L_ * shin * foot
W[:, :5] = tr * np.clip(1 - W[:, 5:].sum(1), 0, 1)[:, None]; W /= W.sum(1, keepdims=True)

# ---------- pieces: each is points, faces, weights, colour (linear light), kind ----------
parts = []; GROUP = ['head']                                       # which outfit pieces belong to: see OUTFITS in mod/people.js
def piece(P, F, w, col, kind, N=None, m=(.5, 0, 0), occ=None):
    P = A(P, float); col = np.broadcast_to(A(col, float), (len(P), 3))
    if N is not None: N = A(N, float); F = [f if np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]) @ N[list(f)].sum(0) >= 0 else tuple(f)[::-1] for f in F]      # corners run the same way round as the normals say
    w = np.broadcast_to(w, (len(P), NB)); parts.append(dict(P=P, F=F, W=A(w), C=A(col), K=kind, N=normals(P, F) if N is None else N, M=np.broadcast_to(A(m, float), (len(P), 3)), O=occ, G=GROUP[0]))
def only(b): w = np.zeros(NB); w[b] = 1; return w
def cut(mask):                                                    # faces whose corners are all in the mask, with their own numbering
    fs = [f for f in F if all(mask[i] for i in f)]; ids = sorted({i for f in fs for i in f}); at = {v: i for i, v in enumerate(ids)}; return A(ids), [tuple(at[i] for i in f) for f in fs]
collar = J['nk'][2] + .052 + (y + .05) * .42; neck = (z > collar) & (ax_ < .12)
cuff_a = (uh > -.030) & (ax_ > .2) & (z < sh[2]) & (z > .62); cuff_l = z < az + .045
def grow(m, it=1):
    m = m.copy()
    for _ in range(it): m[E[m[E[:, 0]], 1]] = True
    return m

def rim_of(Fs):
    c = {}
    for f in Fs:
        for a, b in zip(f, f[1:] + f[:1]): k = (min(a, b), max(a, b)); c[k] = c.get(k, 0) + 1
    return [(a, b) for f in Fs for a, b in zip(f, f[1:] + f[:1]) if c[(min(a, b), max(a, b))] == 1]
# skin
N0 = normals(V, F); sk = A(C['skin']); col = np.tile(sk, (n0, 1))
def tint(c, r, to, k, sym=True):
    global col
    q = V.copy(); q[:, 0] = ax_ if sym else x; dd = np.linalg.norm((q - A(c)) / A(r), axis=1); w = (np.exp(-dd * dd * 1.4) * k)[:, None]; col = col * (1 - w) + A(to) * w
blush = sk * A([1.12, .80, .74]); front = y < -.08
tint(lm['cheek'] + A([-.006, -.012, .002]), (.024, .03, .018), blush, C.get('blush', .5)); tint(lm['nose'], (.014, .02, .013), blush, C.get('blush', .5) * .9)
tint(lm['eye'] + A([0, -.012, -.012]), (.018, .012, .007), sk * A([.82, .72, .74]), .5)
ear = (ax_ > .072) & (z > lm['eye'][2] - .06) & (z < lm['eye'][2] + .03); col[ear] = col[ear] * .6 + blush * .4
nails = (uh > .90 * reach) & (ax_ > .2) & ((N0 @ -palm > .5) | ((N0 * A([-1, 1, 1])) @ -palm > .5)); col[nails] = col[nails] * A([1.12, .96, .95])
pm = ((N0 @ palm > .3) & (x > 0) | ((N0 * A([-1, 1, 1])) @ palm > .3) & (x < 0)) & (uh > 0) & (ax_ > .2); col[pm] = col[pm] * .6 + blush * A([1.1, 1, 1]) * .4
LU, LI, LJ, LO = [[61,185,40,39,37,0,267,269,270,409,291], [78,191,80,81,82,13,312,311,310,415,308], [78,95,88,178,87,14,317,402,318,324,308], [61,146,91,181,84,17,314,405,321,375,291]]
def curve(ids, n, end=None):                                         # a smooth line through measured places, left to right
    P = MK[ids][:, [0, 2]].copy(); P = P[np.argsort(P[:, 0])]; t_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t_ /= t_[-1]; u = np.linspace(0, 1, n); q = np.stack([np.interp(u, t_, P[:, i]) for i in (0, 1)], 1)
    for _ in range(3): q[1:-1] = q[1:-1] * .5 + (q[2:] + q[:-2]) * .25
    return q
gone = np.zeros(n0, bool); nl_ = 27; lu, li, lj, lo = [curve(i, nl_) for i in (LU, LI, LJ, LO)]; smile = C.get('teeth')
if not smile: li = lj = (li + lj) / 2
else: q_ = (li + lj) / 2; k_ = C.get('open', 1.); u_ = np.linspace(-1, 1, nl_) ** 4; l0, l1 = li, lj; li, lj = q_ + (li - q_) * k_, q_ + (lj - q_) * k_; lu, lo = lu + (li - l0) * .15, lo + (lj - l1) * .8; [v_.__setitem__((slice(None), 1), v_[:, 1] + .0014 * u_) for v_ in (lu, li, lj, lo)]
mc_ = (lu.mean(0) + lo.mean(0)) / 2; mr_ = A([np.ptp(lu[:, 0]) / 2 + .004, max(.010, np.ptp(np.vstack([lu, lo])[:, 1]) / 2 + .002)])
mouth_w = np.exp(-(((V[:, [0, 2]] - mc_) / mr_) ** 2).sum(1) ** 2) * (V[:, 1] < -.08)
V = smooth(V, mouth_w * (.95 if smile else .55), 30 if smile else 5); LS = BVHTree.FromPolygons([Vector(p) for p in V], F)      # the lips are laid over a calm surface
def onface(x_, z_, up=0., T=None):                                    # the point of the face straight behind (x, z); across the open mouth it runs from lip to lip
    T = T or LS; hit = lambda q: (lambda h: h[0][1] if h[0] and h[0][1] < -.105 else None)(T.ray_cast(Vector((x_, -.35, q)), Vector((0, 1, 0)), .4)); y_ = hit(z_)
    if y_ is None:
        a, b_ = [next(((k * .0008, v) for k in range(1, 30) for v in [hit(z_ + s_ * k * .0008)] if v is not None), (9., None)) for s_ in (1, -1)]
        y_ = -.11 if a[1] is None and b_[1] is None else a[1] if b_[1] is None else b_[1] if a[1] is None else (a[1] * b_[0] + b_[1] * a[0]) / (a[0] + b_[0])
    return A([x_, y_ - up, z_])
lipP = []; lipC = []; lipM = []; lc = A(C['lip']); full = C.get('full', 1.)
rows = [(0, .0000, 0.), (.10, .0004, .55), (.34, .0011, 1.), (.66, .0015, 1.), (.90, .0010, .92), (1., -.0026 if smile else .0001, .7)]
for a, b_, sgn in ((lu, li, 1), (lo, lj, -1)):
    for t_, up, k in rows:
        for i in range(nl_):
            e = abs(math.sin(math.pi * i / (nl_ - 1))) ** .6; q = a[i] * (1 - t_) + b_[i] * t_; lipP.append(onface(q[0], q[1], up * full * e + .00025)); kk = k * (.25 + .75 * e); base_ = lc * (1.0 if sgn < 0 else .86) * (1 if t_ < 1 else .42); lipC.append(sk * (1 - kk) + base_ * kk); lipM.append((.46 - .16 * kk, 0, 0))
lipF = []
for s_, o_ in ((1, 0), (-1, len(rows) * nl_)):
    for r in range(len(rows) - 1):
        for i in range(nl_ - 1): f = (o_ + r * nl_ + i, o_ + r * nl_ + i + 1, o_ + (r + 1) * nl_ + i + 1, o_ + (r + 1) * nl_ + i); lipF.append(f[::-1] if s_ > 0 else f)
if smile:                                                            # an open smile: the mouth goes in, teeth stand a little behind the lips
    TP = []; TC = []; nt = 9
    for r in range(nt):
        v_ = r / (nt - 1)
        for i in range(nl_): q = li[i] * (1 - v_) + lj[i] * v_; u = i / (nl_ - 1) * 2 - 1; g_ = abs((q[0] / .0072 + 50.5) % 1 - .5); gap_ = 1 - .16 * max(0, 1 - (.5 - g_) / .10); q = (li[i] + lj[i]) / 2 + (q - (li[i] + lj[i]) / 2) * 1.25 + A([0, .0006 * (1 - abs(2 * v_ - 1))]); TP.append(onface(q[0], q[1], -.0030 - .005 * u * u)); w_ = (1 - .80 * max(0, abs(u) - .55) / .45) * (1 - .55 * max(0, .16 - v_) / .16) * gap_ * (1 if v_ < .80 else .30); TC.append(A([.66, .63, .58]) * w_ + A([.10, .02, .02]) * (1 - w_) * .5)
    TF = [(r * nl_ + i, (r + 1) * nl_ + i, (r + 1) * nl_ + i + 1, r * nl_ + i + 1) for r in range(nt - 1) for i in range(nl_ - 1)]
    for i in np.where((np.abs(V[:, 0] - mc_[0]) < mr_[0]) & (V[:, 1] < -.08) & (np.abs(V[:, 2] - mc_[1]) < .02))[0]:
        x_ = V[i, 0]; a, b_ = np.interp(x_, li[:, 0], li[:, 1]), np.interp(x_, lj[:, 0], lj[:, 1]); d_ = min(a - V[i, 2], V[i, 2] - b_) if li[0, 0] < x_ < li[-1, 0] else -1
        gone[i] = d_ > -.0010
        if -.005 < d_ <= -.0010: V[i, 1] += .0010
N0 = normals(V, F)
nape = (z > J['nk'][2] - .035) & (ax_ < .135) & ~neck
for g_, m_, deep in (('head', neck, 3), ('hands', cuff_a, 3), ('feet', cuff_l, 3), ('nape', nape, 1)):
    GROUP[0] = g_; ids, fs = cut(grow(m_, deep) & ~gone); piece(V[ids] - N0[ids] * (.004 * ~m_[ids] * (g_ != 'nape') + .0006 * (g_ == 'nape'))[:, None], fs, W[ids], col[ids], SKIN, N0[ids], np.full((len(ids), 3), (.46, 0, 0)))
GROUP[0] = 'head'; lipP = A(lipP); lipF = [f if np.cross(lipP[f[1]] - lipP[f[0]], lipP[f[2]] - lipP[f[0]])[1] <= 0 else f[::-1] for f in lipF]; piece(lipP, lipF, only(4), lipC, SKIN, None, lipM)
if smile: piece(TP, TF, only(4), TC, SKIN, np.tile(A([0, -1., .12]), (len(TP), 1)), (.22, 0, 0))
GROUP[0] = 'suit'

# wetsuit: the body smoothed out under neoprene, a few millimetres thick
body = ~(neck | cuff_a | cuff_l); sw = body.astype(float); trunk = (ax_ < .17) & (z > hip[2] - .12) & (z < J['nk'][2]) ; Vs = smooth(V, sw * .8, 3); Vs = smooth(Vs, sw * trunk * .9, 26 if fem else 16)
Ns = normals(Vs, F); Vs = Vs + Ns * (.0035 + .003 * (trunk & (np.abs(z - hip[2]) < .14)))[:, None]; m2 = grow(body, 1); ids, fs = cut(m2); Ps = Vs[ids].copy(); re_ = rim_of(fs); ri = np.unique(A(re_)); SB = BVHTree.FromPolygons([Vector(p) for p in V], F); hdm = lambda q: hd * A([math.copysign(1, q), 1, 1])
for i in ri:                                                      # every opening is cut along one clean line
    q = Ps[i]; g_ = ids[i]
    if ax_[g_] < .13 and q[2] > 1.2:
        for _ in range(4): q[2] = J['nk'][2] + .052 + (q[1] + .05) * .42; h = SB.find_nearest(Vector(q)); q = A(h[0]) + A(h[1]) * .0045
    elif ax_[g_] > .2 and q[2] > .6: q += hdm(q[0]) * (-.030 - uh[g_])
    else: q[2] = az + .045
    Ps[i] = q + Ns[g_] * .0012
tuck_ = (ah > 1.04) & (z > hip[2] + .165) & (z < J['nk'][2] - .03) & (np.linalg.norm((V - A([0, -.030, J['nk'][2] + .03])) / A([.078, .098, .085]), axis=1) > 1.10) & (W[:, 5] + W[:, 8] < .5); Ps -= (Ns * (.010 * tuck_)[:, None])[ids]      # nothing pokes through the vest
k = len(Ps); lip_at = {v: k + n for n, v in enumerate(ri)}; Pl = A([Ps[i] - Ns[ids[i]] * .0055 for i in ri])
piece(np.vstack([Ps, Pl]), fs + [(b_, a, lip_at[a], lip_at[b_]) for a, b_ in re_], np.vstack([W[ids], W[ids][ri]]), (.0135, .015, .0175), SUIT, None, (.72, 0, 0))

GROUP[0] = 'vest'
# tow vest: foam over the trunk, rounded off at its edges, held by the trunk alone so arms never tear it
zw = hip[2] + .150; zt = J['nk'][2] - .012; Pm = smooth(V, trunk.astype(float), 40 if fem else 24); Mm = Pm * 1; Mm[:, 0] = np.abs(Mm[:, 0]); armhole = np.linalg.norm((Mm - (sh + A([.020, 0, -.045]))) / A([.075, .110, .098]), axis=1); neckh = np.linalg.norm((Pm - A([0, -.030, J['nk'][2] + .03])) / A([.078, .098, .085]), axis=1)
vm = (Pm[:, 2] > zw) & (z < zt + .06) & (ax_ < .172) & (armhole > 1) & (neckh > 1) & body
ids, fs = cut(vm); Fv = fs; Pv = Pm[ids]; nn = len(ids)
def refine(P, F, X):                                              # split every face in four; X rides along
    em = {}; P = list(P); X = list(X); out = []
    def midp(a, b):
        k = (min(a, b), max(a, b))
        if k not in em: em[k] = len(P); P.append((P[a] + P[b]) / 2); X.append((X[a] + X[b]) / 2)
        return em[k]
    for f in F:
        c = len(P); P.append(sum(P[i] for i in f) / len(f)); X.append(sum(X[i] for i in f) / len(f)); e = [midp(f[i], f[(i + 1) % len(f)]) for i in range(len(f))]
        for i in range(len(f)): out.append((f[i], e[i], c, e[i - 1]))
    return A(P), out, A(X)
Pv, Fv, Wv = refine(Pv, Fv, W[ids]); cnt = {}
for f in Fv:
    for i in range(4): k = (min(f[i], f[i - 1]), max(f[i], f[i - 1])); cnt[k] = cnt.get(k, 0) + 1
Ev = A([k for k in cnt]); Ev = np.vstack([Ev, Ev[:, ::-1]]); dv = np.maximum(np.bincount(Ev[:, 0], minlength=len(Pv)), 1)[:, None]; rim = np.zeros(len(Pv), bool)
for (a, b_), c in cnt.items():
    if c == 1: rim[a] = rim[b_] = True
TV = BVHTree.FromPolygons([Vector(p) for p in Pv], Fv); ca_ = sh + A([.020, 0, -.045]); cn_ = A([0, -.030, J['nk'][2] + .03]); ra_ = A([.075, .110, .098]); rn_ = A([.078, .098, .085])
for i in np.where(rim)[0]:                                        # armholes, neck and hem follow clean curves
    q = Pv[i]; sg_ = math.copysign(1, q[0]); c1 = ca_ * A([sg_, 1, 1]); e1 = np.linalg.norm((q - c1) / ra_); e2 = np.linalg.norm((q - cn_) / rn_); k = int(np.argmin([abs(e1 - 1), abs(e2 - 1), abs(q[2] - zw) / .09])); t_ = c1 + (q - c1) / e1 if k == 0 else cn_ + (q - cn_) / e2 if k == 1 else A([q[0], q[1], zw]); h = TV.find_nearest(Vector(t_)); Pv[i] = A(h[0]) if k < 2 else A([h[0][0], h[0][1], zw])
for it in range(16):                                               # rims run smooth, not in steps
    be = A([k for k, c in cnt.items() if c == 1]); be = np.vstack([be, be[:, ::-1]]); q = np.zeros_like(Pv); np.add.at(q, be[:, 0], Pv[be[:, 1]]); nbd = np.bincount(be[:, 0], minlength=len(Pv)); r_ = rim & (nbd > 0); Pv[r_] += (q[r_] / nbd[r_][:, None] - Pv[r_]) * .5
    q = np.zeros_like(Pv); np.add.at(q, Ev[:, 0], Pv[Ev[:, 1]]); Pv[~rim] += (q / dv - Pv)[~rim] * .4
dist = np.where(rim, 0, 9.0)
for _ in range(14): np.minimum.at(dist, Ev[:, 0], dist[Ev[:, 1]] + np.linalg.norm(Pv[Ev[:, 0]] - Pv[Ev[:, 1]], axis=1))
Nv = normals(Pv, Fv); th = .006 + .020 * np.sqrt(np.clip(dist / .030, 0, 1) * (2 - np.clip(dist / .030, 0, 1))); zz = Pv[:, 2]
for lz in C['quilt']: th -= .0055 * np.exp(-((zz - zw - lz) / .0065) ** 2)
th -= .006 * np.exp(-(Pv[:, 0] / .006) ** 2) * (Pv[:, 1] < 0)
Wt = Wv.copy(); Wt[:, 5:] = 0; Wt[Wt.sum(1) < 1e-4, 2] = 1; Wt /= Wt.sum(1, keepdims=True)
Po = Pv + Nv * th[:, None]; inner = Pv + Nv * .001; k = len(Pv); ring = [(a, b_) for f in Fv for a, b_ in zip(f, f[1:] + f[:1]) if cnt[(min(a, b_), max(a, b_))] == 1]
piece(np.vstack([Po, inner]), Fv + [(b_, a, a + k, b_ + k) for a, b_ in ring], np.vstack([Wt, Wt]), (.6, .1, .04), VEST, None, (.66, 0, 0)); VT = BVHTree.FromPolygons([Vector(p) for p in Po], Fv)

# webbing and buckles, laid on the vest
def band(zc, h, kind=WEB):
    P = []; Fb = []; n = 72
    for i in range(n):
        a = 2 * math.pi * i / n; dr = Vector((math.sin(a), -math.cos(a), 0)); hit = [VT.ray_cast(Vector((0, .0, zc + q * h)) + dr * .5, -dr, .5) for q in (-1, 1)]
        for q, hh in zip((-1, 1), hit): p = hh[0] if hh[0] else VT.find_nearest(dr * .14 + Vector((0, 0, zc + q * h)))[0]; P.append(A(p) + A(dr) * .0032)
    P = A(P); P2 = P.reshape(n, 2, 3); P2[:, :, :2] = (np.roll(P2, 1, 0) + P2 * 2 + np.roll(P2, -1, 0))[:, :, :2] / 4 + unit(P2[:, :, :2] - 0) * .001; P = P2.reshape(-1, 3)
    for i in range(n): j = (i + 1) % n; Fb.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
    w = np.zeros(NB); u = step(J['s2'][2] - .07, J['s2'][2] + .07, zc); u1 = step(J['s1'][2] - .06, J['s1'][2] + .06, zc); w[0] = 1 - u1; w[1] = u1 * (1 - u); w[2] = u; piece(P, Fb, w, (.016, .016, .018), WEB, None, (.62, 0, 0)); return P, w
def box(c, r, X, Y, Zz, w, col, kind=WEB, m=(.3, 0, 0), bev=.25):
    P = []; Fs = []
    for face, (u, v, nrm) in enumerate(((X, Y, Zz), (Y, X, -Zz), (Y, Zz, X), (Zz, Y, -X), (Zz, X, Y), (X, Zz, -Y))):
        ru, rv, rn = [r[[0, 1, 2][[abs(q @ X) > .9, abs(q @ Y) > .9, abs(q @ Zz) > .9].index(True)]] for q in (u, v, nrm)]; i = len(P)
        P += [c + nrm * rn - u * ru - v * rv, c + nrm * rn + u * ru - v * rv, c + nrm * rn + u * ru + v * rv, c + nrm * rn - u * ru + v * rv]; Fs.append((i, i + 1, i + 2, i + 3))
    piece(P, Fs, w, col, kind, None, m)
for lz in (.045, .135):
    P, w = band(zw + lz, .012); f = P[0:2].mean(0); box(f + A([0, -.005, 0]), (.021, .005, .016), A([1., 0, 0]), A([0, 1., 0]), A([0, 0, 1.]), w, (.03, .03, .033))

GROUP[0] = 'head'
exec(open(os.path.join(HERE, 'head.py')).read())

# ---------- cap, worn backwards ----------
if C.get('cap'):
    cc = A(C['cap']); T_ = math.atan(.30); cen = A([0, hc[1], dzE + .030]); fw_ = A([0, -math.cos(T_), math.sin(T_)]); up_ = A([0, math.sin(T_), math.cos(T_)]); nu, nv = 72, 18
    def dome(a, e, o_=.0100):
        dr = A([1., 0, 0]) * math.sin(a) * math.cos(e) + fw_ * math.cos(a) * math.cos(e) + up_ * math.sin(e); h = HT.ray_cast(Vector(cen + dr * .3), Vector(-dr), .3); p = A(h[0]) if h[0] else cen + dr * .09; return p + dr * (o_ + .007 * math.sin(e) ** 2 + .003 * (1 - math.cos(a)) * .5)
    jb = 4; G_ = np.zeros((nv + 1, nu)); P = np.zeros((nv + 1, nu, 3))          # the opening above the strap, cut on a clean arch
    for j in range(nv + 1):
        for i in range(nu):
            a = ((i + nu // 2) % nu - nu // 2) * 2 * math.pi / nu; jj = float(j); r_ = math.hypot(a / .56, (j - jb) / 6.6) if j >= jb else 9
            if .80 < r_ < 1.24: a /= r_; jj = jb + (j - jb) / r_; r_ = 1.
            G_[j, i] = r_; P[j, i] = dome(a, (jj / nv) ** .92 * math.pi / 2 * .995)
    edge_ = np.abs(G_ - 1) < 1e-6
    for _ in range(3): q = P[1:-1] * .4 + .15 * (np.roll(P, 1, 1) + np.roll(P, -1, 1) + np.roll(P, 1, 0) + np.roll(P, -1, 0))[1:-1]; P[1:-1] = np.where(edge_[1:-1, :, None], P[1:-1], q)
    quad = lambda j, i: ((j, i), (j, (i + 1) % nu), (j + 1, (i + 1) % nu), (j + 1, i)); Fc = [tuple(b_ * nu + a for b_, a in quad(j, i)) for j in range(nv) for i in range(nu) if not all(G_[c] <= 1.0001 for c in quad(j, i))]; G_ = G_.reshape(-1); P = P.reshape(-1, 3)
    def corner(f): o_ = [n for n in range(4) if G_[f[n]] > 1.0001]; return f if len(o_) != 1 else (f[o_[0] - 1], f[o_[0]], f[(o_[0] + 1) % 4])
    Fc = [corner(f) for f in Fc]
    Cc = np.tile(cc, (len(P), 1)) * (1 - .12 * (np.abs(((np.arange(len(P)) % nu) * 6 / nu + .5) % 1 - .5) < .05))[:, None]; NC = normals(P, Fc); k = len(P); cnt = {}
    for f in Fc:
        for a, b_ in zip(f, f[1:] + f[:1]): cnt[(min(a, b_), max(a, b_))] = cnt.get((min(a, b_), max(a, b_)), 0) + 1
    rim_ = [(a, b_) for f in Fc for a, b_ in zip(f, f[1:] + f[:1]) if cnt[(min(a, b_), max(a, b_))] == 1]
    piece(np.vstack([P, P - NC * .003]), Fc + [tuple(i + k for i in f[::-1]) for f in Fc] + [(b_, a, a + k, b_ + k) for a, b_ in rim_], H, np.vstack([Cc, Cc * .35]), CAP, None, (.88, 0, 0))
    B = []; nb_, nr_ = 21, 7                                          # the peak, down the back of his neck
    for i in range(nb_):
        u = i / (nb_ - 1) * 2 - 1; a = math.pi + u * .98; p0 = dome(a, .02, .0105); reach = .070 * (1 - abs(u) ** 3.2) ** .7 + .001
        for j in range(nr_): q = j / (nr_ - 1); B.append(p0 + A([math.sin(a) * .25, 1, 0]) / 1.03 * reach * q * .62 + A([0, 0, -1]) * (reach * q * (.66 + .18 * q) + .010 * u * u * q))
    B = A(B); Fb = [(i * nr_ + j, i * nr_ + j + 1, (i + 1) * nr_ + j + 1, (i + 1) * nr_ + j) for i in range(nb_ - 1) for j in range(nr_ - 1)]; Nb = normals(B, Fb); Nb *= np.sign(Nb[:, 1] + Nb[:, 2] * .5 + 1e-9)[:, None]
    if (normals(B, Fb)[:, 1] < 0).mean() > .5: Fb = [f[::-1] for f in Fb]
    k = len(B); rj = [i * nr_ + nr_ - 1 for i in range(nb_)]; piece(np.vstack([B + Nb * .0016, B - Nb * .0016]), Fb + [tuple(i + k for i in f[::-1]) for f in Fb] + [(a, b_, b_ + k, a + k) for a, b_ in zip(rj, rj[1:])], H, np.vstack([np.tile(cc * .95, (k, 1)), np.tile(cc * .5, (k, 1))]), CAP, None, (.88, 0, 0))
    pt = []; Fp = []                                                    # a plain cloth patch
    for j in range(5):
        for i in range(7): pt.append(dome(math.pi + (i / 6 - .5) * .52, .20 + j / 4 * .40, .0122))
    piece(pt, [(j * 7 + i, j * 7 + i + 1, j * 7 + i + 8, j * 7 + i + 7) for j in range(4) for i in range(6)], H, (.60, .60, .56), CAP, None, (.9, 0, 0))

# ---------- sunglasses pushed up on the head ----------
if C.get('shades'):
    def tube(path, r, col, close=False, m=(.18, 0, 1)):
        P = []; Ft = []; n = len(path); ns = 6
        for i in range(n):
            t_ = unit(path[(i + 1) % n if close else min(n - 1, i + 1)] - path[(i - 1) % n if close else max(0, i - 1)]); a = unit(np.cross(t_, A([.13, .3, 1.]))); b_ = np.cross(t_, a)
            for q in range(ns): c = 2 * math.pi * q / ns; P.append(path[i] + (a * math.cos(c) + b_ * math.sin(c)) * r)
        for i in range(n if close else n - 1):
            for q in range(ns): j = (i + 1) % n; Ft.append((i * ns + q, i * ns + (q + 1) % ns, j * ns + (q + 1) % ns, j * ns + q))
        piece(P, Ft, H, col, GLASS, None, m)
    o_ = A([0, hc[1] - .060, top + .010]); up_ = unit(A([0, .62, 1.])); fw = unit(A([0, -1., .62])); blk = (.010, .008, .008)
    for s in (1, -1):
        c = o_ + A([s * .035, .003, 0]); loop = [c + A([1, 0, 0]) * .0285 * math.copysign(abs(math.cos(a)) ** .75, math.cos(a)) + up_ * .0215 * math.copysign(abs(math.sin(a)) ** .75, math.sin(a)) * (1 + .12 * s * math.cos(a)) + fw * -.006 * (math.cos(a) * s + 1) * .8 for a in np.linspace(0, 2 * math.pi, 24, False)]; tube(loop, .0024, blk, True)
        piece([c + fw * .001] + loop, [(0, i + 1, (i + 1) % 24 + 1) for i in range(24)], H, (.030, .014, .008), GLASS, np.tile(fw, (25, 1)), (.06, 0, 1))
        tube([c + A([s * .029, .004, 0]) + up_ * .010, A([s * .078 * C['head'][0], hc[1] - .025, top - .022]), A([s * .088 * C['head'][0], hc[1] + .015, dzE + .035]), A([s * .084 * C['head'][0], hc[1] + .035, dzE + .012])], .0022, blk)
    tube([o_ + A([-.008, 0, 0]), o_ + A([0, -.002, .002]), o_ + A([.008, 0, 0])], .0022, blk)

# ---------- shading in the creases, then pack ----------
GROUP[0] = ''; exec(open(os.path.join(HERE, 'clothes.py')).read())
order_ = ['head', 'hands', 'feet', 'nape'] + sorted({p['G'] for p in parts} - {'head', 'hands', 'feet', 'nape'}); parts.sort(key=lambda p: order_.index(p['G']))
P = np.vstack([p['P'] for p in parts]); off = np.cumsum([0] + [len(p['P']) for p in parts]); FA = [tuple(i + o_ for i in f) for p, o_ in zip(parts, off) for f in p['F']]; FG = [p['G'] for p in parts for f in p['F']]; N = np.vstack([p['N'] for p in parts]); WA = np.vstack([p['W'] for p in parts]); CA = np.vstack([p['C'] for p in parts]); KA = np.concatenate([np.full(len(p['P']), p['K']) for p in parts]); MA = np.vstack([p['M'] for p in parts]); PG = np.concatenate([np.full(len(p['P']), p['G'], object) for p in parts])
occ = np.full(len(P), -1.); dirs = unit(np.random.normal(size=(18, 3))); PV = [Vector(p) for p in P]
for fit, gs in OUTFITS.items():                                      # each piece is shaded by the outfit it is worn with
    todo = np.where((occ < 0) & np.isin(PG, gs))[0]
    if not len(todo): continue
    tree = BVHTree.FromPolygons(PV, [f for f, g_ in zip(FA, FG) if g_ in gs])
    for i in todo:
        n_ = N[i]; o_ = Vector(P[i] + n_ * .003); s_ = 0.
        for q in dirs:
            h = tree.ray_cast(o_, Vector(unit(q + n_ * 1.05)), .16); s_ += 1 if h[0] is None else min(1, h[3] / .16)
        occ[i] = s_ / len(dirs)
occ = np.where(occ < 0, 1, occ)
occ = np.clip(.22 + .78 * occ ** .8, 0, 1)
lip_ = np.exp(-((P[:, 0] / (mr_[0] * 1.15)) ** 4 + ((P[:, 2] - mc_[1] - .003) / .016) ** 4)) * (P[:, 1] < -.10) * (KA == SKIN); occ = occ + (np.maximum(occ, .90) - occ) * lip_      # the lips lie on the skin: without this their edge casts a dark line
P *= S; g3 = lambda p: [round(float(p[0]), 4), round(float(p[2]), 4), round(float(-p[1]), 4)]; toe = an * S + fd * .185 + A([0, 0, -.052])
rest = {k: g3(v * S) for k, v in J.items()}; rest['toe'] = g3(toe); rest['eye'] = g3(eye_c * S); rest['ha'] = g3((wr + hd * .066) * S); rest['k1'] = g3((wr + hd * K1) * S); rest['k2'] = g3((wr + hd * K2) * S); rest['palm'] = g3(palm); rest['hinge'] = g3(hinge)
T = A([(f[0], f[i], f[i + 1]) for f in FA for i in range(1, len(f) - 1)]); TG = [g_ for f, g_ in zip(FA, FG) for i in range(1, len(f) - 1)]; PB = {g_: int(np.argmax(PG == g_)) for g_ in dict.fromkeys(PG)}; groups = {g_: [TG.index(g_) * 3, TG.count(g_) * 3, PB[g_]] for g_ in dict.fromkeys(TG)};      # per group: first corner, how many, which point its numbers count from
print('INFO', ID, 'points', len(P), 'triangles', len(T), 'by kind', np.bincount(KA).tolist(), 'joints', json.dumps(rest))
order = np.argsort(-WA, 1)[:, :4]; w4 = np.take_along_axis(WA, order, 1); w4 /= w4.sum(1, keepdims=True); wi = np.floor(w4 * 255 + .5).astype(int); wi[:, 0] += 255 - wi.sum(1)
buf = np.zeros(len(P), dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('b', 'u1', 4), ('w', 'u1', 4), ('c', 'u1', 4), ('m', 'u1', 4)]); G3 = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
buf['p'][:, :3] = np.round(G3(P) * 16000); buf['n'][:, :3] = np.round(G3(unit(N)) * 127); buf['b'] = order; buf['w'] = wi; buf['c'][:, :3] = np.round(np.sqrt(np.clip(CA, 0, 1)) * 255); buf['c'][:, 3] = np.round(occ * 255); buf['m'][:, :3] = np.round(np.clip(MA, 0, 1) * 255); buf['m'][:, 3] = KA
meta = dict(id=ID, name=C['name'], tall=C['tall'], n=len(P), t=len(T), groups=groups, fits=OUTFITS, rest=rest)
with open(os.path.join(HERE, '..', 'mod', 'rider-%s.js' % ID), 'w') as f:
    f.write('// %s, modelled in Blender by blender/build.py. Do not edit by hand.\n' % C['name']); f.write('(window.Foil = window.Foil || {}).people.add(%s, "%s", "%s");\n' % (json.dumps(meta), base64.b64encode(buf.tobytes()).decode(), base64.b64encode((T - np.repeat([PB[g_] for g_ in TG], 3).reshape(-1, 3)).astype('<u2').tobytes()).decode()))

# ---------- pictures ----------
if OUT:
    exec(open(os.path.join(HERE, 'render.py')).read())

