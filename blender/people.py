# What makes each rider look like themselves. Colours are in linear light, sizes in metres.
# The shape of each face comes from faces.json. head: how wide, deep and tall the head is against the base. face: (place, nudge from it, how far it spreads, push), done on both sides.
import numpy as np
A = np.array
def mop(q, p, eye, out):                                             # falls away from the crown on every side
    k = max(.18, min(1, (q[2] - eye + .035) / .075))
    return out * k + A([0, 0, -1.1 * max(.15, min(1, (1.09 * eye + .02 - q[2]) / .10))])
def swept(q, p, eye, out):                                           # combed back off the forehead, over the ears, then loose down to the chest
    s = 1. if p[0] > .004 else -1.
    if abs(p[0]) > .040 and p[1] < -.022 and (p[0] * 977 + p[2] * 613) % 1 < .55: return A([.42 * s if q[2] > eye + .01 else .10 * s, .22 if q[2] > eye else -.10, -1.])      # locks left loose round the face
    back = max(0., min(1., (.030 - q[1]) / .075)) * max(0., min(1., (q[2] - eye - .012) / .035)); return unit_(A([max(-.62, min(.62, p[0] * 13)), 1.0, .30])) * back + A([.20 * s if q[2] > eye - .08 else .05 * s, -.16 if q[2] < eye else -.05, -1.]) * (1 - back)
def unit_(v): return v / np.linalg.norm(v)

LIDS = ('eye', (0, -.01, .0055), (.020, .03, .0055), (0, 0, -.0017))       # relaxed, not staring

PEOPLE = {
    'grayson': dict(
        name='Grayson', base='male', tall=1.01, seed=11, skin=(.560, .300, .195), lip=(.470, .200, .165), blush=.45, iris=(.075, .125, .160), brow=(.085, .050, .028), brow_w=1.10, lash=.0016, full=.8,
        head=(.965, .985, 1.02), girth=dict(arm=-.03, leg=-.03, trunk=-.03),
        face=[('nose', (0, .010, .012), .016, (0, -.0020, 0)), ('jaw', (0, 0, 0), .030, (-.0015, 0, 0)), LIDS],
        cap=(.500, .085, .070), quilt=(.09, .185, .255),
        hair=dict(dark=(.070, .040, .021), light=(.400, .250, .120), n=210, seg=7, len=lambda ph, h: .052 + .026 * min(1, ph / 2.4), vol=.006, layer=.010, flick=lambda ph, h: .016, freq=78, wave=.0052, width=.0125, mess=.5, flow=mop)),
    'tanner': dict(
        name='Tanner', base='male', tall=.99, seed=5, skin=(.590, .325, .215), lip=(.530, .245, .210), blush=.40, iris=(.100, .160, .185), brow=(.190, .118, .064), brow_w=.95, lash=.0016, full=1.,
        head=(1.0, .985, .985), girth=dict(arm=.05, leg=.05, trunk=.04),
        face=[('jaw', (0, 0, .004), .034, (.0015, 0, 0)), ('cheek', (0, 0, -.012), .026, (.0015, -.001, 0)), LIDS],
        quilt=(.09, .185, .255),
        hair=dict(dark=(.080, .047, .023), light=(.560, .375, .175), n=900, seg=8, len=lambda ph, h: .058 + .036 * max(0, h) - .012 * np.exp(-((ph - 1.5) / .35) ** 2) + .012 * min(1, max(0, ph - 1.9)), vol=.020, layer=.013, flick=lambda ph, h: .003 + .007 * (ph > 2.), freq=92, wave=.0062, width=.0098, mess=.42, tuck=.42, temple=.010, flow=mop)),
    'caitlin': dict(
        name='Caitlin', base='female', tall=.94, seed=3, skin=(.640, .365, .250), lip=(.560, .225, .195), blush=.70, iris=(.130, .150, .085), brow=(.150, .092, .050), brow_w=.74, brow_z=.0010, lash=.0048, liner=.85, open=.60, teeth=True, full=1.15,
        head=(1.0, 1.0, .970), girth=dict(), quilt=(.09, .180, .245),
        face=[('jaw', (0, 0, -.004), .028, (-.0040, 0, 0)), ('nose', (.012, .010, -.002), .012, (-.0032, 0, 0)), ('eye', (0, -.01, .0055), (.020, .03, .0055), (0, 0, .0008)), ('eye', (0, -.01, -.007), (.017, .03, .006), (0, 0, -.0011)), ('chin', (0, 0, 0), .024, (0, .001, .003))],
        shades=True,
        hair=dict(dark=(.125, .072, .035), light=(.680, .465, .235), n=780, seg=16, len=lambda ph, h: .33 + .05 * h, vol=.012, layer=.020, drape=.034, flick=lambda ph, h: 0, freq=58, wave=.0185, width=.0118, root=.40, scalp=.0010, mess=.16, mixp=.8, line=-.002, temple=.012, jag=.0040, tuck=0, under=.18, part=.012, long=True, flow=swept)),
}
