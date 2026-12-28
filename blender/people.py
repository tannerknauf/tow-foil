# What makes each rider look like themselves. Colours are in linear light, sizes in metres.
# head: how wide, deep and tall the head is against the base. face: (place, nudge from it, how far it spreads, push), done on both sides.
import numpy as np
A = np.array
def mop(q, p, eye, out):                                             # falls away from the crown on every side
    k = max(.18, min(1, (q[2] - eye + .035) / .075))
    return out * k + A([0, 0, -1.1 * max(.15, min(1, (1.09 * eye + .02 - q[2]) / .10))])
def swept(q, p, eye, out):                                           # back off the face, then down on both sides
    t = max(0., min(1., (q[2] - eye - .030) / .045), min(1., (-.088 - q[1]) / .015)); s = np.tanh((q[0] - .008) / .022)
    return A([.62 * s, .85, -.15]) * t + A([.10 * s, .10 if p[1] > -.03 else -.12, -1.]) * (1 - t)

PEOPLE = {
    'grayson': dict(
        name='Grayson', base='male', tall=1.01, seed=11, skin=(.545, .290, .185), lip=(.470, .200, .165), blush=.40, iris=(.060, .110, .150), brow=(.105, .062, .034), brow_w=1.05, brow_z=-.003, arch=.0025,
        head=(.965, .985, 1.015), girth=dict(arm=-.03, leg=-.03, trunk=-.03), mouth_w=.026,
        face=[('nose', (0, .010, .012), .016, (0, -.0035, -.001)), ('nose', (.012, .012, -.004), .012, (-.0015, 0, 0)), ('jaw', (0, 0, 0), .030, (-.0015, 0, -.002)), ('chin', (0, 0, 0), .022, (0, -.002, -.003)), ('mouth', (0, 0, 0), (.03, .02, .010), (0, .0025, 0)), ('cheek', (0, 0, 0), .022, (-.001, .001, 0)), ('brow', (0, 0, 0), .018, (0, .001, -.001))],
        cap=(.500, .085, .070), quilt=(.09, .185, .255),
        hair=dict(dark=(0.061, 0.034, 0.018), light=(0.366, 0.220, 0.104), n=260, seg=6, len=lambda ph, h: .046 + .026 * min(1, ph / 2.4), vol=.006, layer=.007, flick=lambda ph, h: .016, freq=70, wave=.0048, width=.0046, thick=.0013, mess=.45, flow=mop)),
    'tanner': dict(
        name='Tanner', base='male', tall=.99, seed=5, skin=(.570, .305, .195), lip=(.500, .225, .190), blush=.35, iris=(.085, .135, .160), brow=(.170, .105, .058), brow_w=.95, brow_z=-.002, arch=.002, brow_in=.0014,
        head=(1.0, .985, .985), girth=dict(arm=.05, leg=.05, trunk=.04), mouth_w=.025,
        face=[('jaw', (0, 0, .004), .034, (.0035, 0, -.001)), ('cheek', (0, 0, -.012), .026, (.0030, -.002, 0)), ('nose', (0, 0, 0), .014, (0, .0030, .0015)), ('nose', (.010, .008, -.003), .012, (.0008, 0, 0)), ('chin', (0, 0, 0), .024, (0, .0015, 0)), ('mouth', (0, 0, 0), (.03, .02, .010), (0, .0010, 0)), ('brow', (0, 0, 0), .020, (0, .0025, 0))],
        quilt=(.09, .185, .255),
        hair=dict(dark=(0.104, 0.059, 0.027), light=(0.573, 0.378, 0.171), n=640, seg=6, len=lambda ph, h: .066 + .012 * min(1, ph / 2.4) - .012 * (1 - max(0, h)), vol=.013, layer=.012, flick=lambda ph, h: .006 + .014 * (ph > 1.9), freq=62, wave=.0060, width=.0050, thick=.0014, mess=.60, mixp=.9, cowlick=.022, flow=mop)),
    'caitlin': dict(
        name='Caitlin', base='female', tall=.94, seed=3, skin=(.600, .325, .215), lip=(.560, .215, .200), blush=.75, mouth_w=.0235, iris=(.105, .110, .065), brow=(.150, .092, .050), brow_w=.82, arch=.0028, brow_in=.0012, lash=1.5,
        head=(1.015, 1.0, .985), girth=dict(), quilt=(.09, .180, .245),
        face=[('cheek', (0, 0, -.006), .024, (.0025, -.0030, .001)), ('jaw', (0, 0, 0), .028, (.0015, 0, .001)), ('mouth', (.026, .012, .001), (.024, .026, .016), (.0014, .0006, .0036)), ('mouth', (0, 0, 0), (.026, .02, .010), (0, .0020, 0)), ('nose', (0, 0, 0), .013, (0, .0020, .0015))],
        shades=True,
        hair=dict(dark=(0.134, 0.076, 0.035), light=(0.610, 0.403, 0.189), n=430, seg=15, len=lambda ph, h: .36 + .05 * h, vol=.013, layer=.016, drape=.022, flick=lambda ph, h: .004, freq=66, wave=.0110, width=.0072, thick=.0020, mess=.16, mixp=.9, line=-.013, long=True, flow=swept)),
}
