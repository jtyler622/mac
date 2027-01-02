"""Draws Sheila, the 8-bit turtle buddy, from scratch as a sprite sheet to match Dougy (draw_dougy.py).
Run: python3 scripts/buddies/draw_sheila.py OUT_DIR
Every frame is an 80x80 pixel grid. She is a small 3D model drawn with four flat shades and an ink outline, so her
shell pattern stays the same from every side while she turns. On the ground her feet stand on y=GROUND. In the water
the page is the surface: anything below it is cut off, and her shell sits in the middle of the picture."""
import sys, json, math
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image

N, GROUND, SS = 80, 77, 3
def rgb(h): return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
INK = rgb('14100f')
SHELL = [rgb(c) for c in ('0d3f4a', '135f66', '1d8583', '35a89b')]
LINE = [rgb(c) for c in ('b98f55', 'e2bd7c', 'f7e2ae', 'fff4d2')]
RIM = [rgb(c) for c in ('7d4a22', 'ab6b2c', 'd8963c', 'f2bd5c')]
SKIN = [rgb(c) for c in ('3c6b35', '5b9440', '86bd55', 'b2dc7a')]
BELLY = [rgb(c) for c in ('a5803f', 'cda75c', 'e8cb86', 'f6e3ae')]
LENS = [rgb(c) for c in ('0b0a12', '14121f', '1d1a30', '2c2850')]
FOAM = rgb('8fd3e8')
SHINE = rgb('7f9cc4')
RAMPS = [SHELL, LINE, RIM, SKIN, BELLY, LENS]
sh_, li_, ri_, sk_, be_, le_ = range(6)
LIGHT = np.array([-.5, .72, .48]); LIGHT /= np.linalg.norm(LIGHT)

# ---- Her shell pattern: her own mix of island-style curls, teeth and waves
def curl(x, y, r, turns, spin, start, w):
    """A spiral line in a circle of radius r."""
    d = np.hypot(x, y); a = np.arctan2(y, x) * spin - start
    k = d / r * turns
    f = (k - a / (2 * math.pi)) % 1
    return (d < r) & (np.abs(f - .5) < w / 2)

def pattern(p):
    """p: points on the dome in shell units. True where the light line is."""
    x, y, z = p[:, 0], p[:, 1], np.clip(p[:, 2], 0, 1)
    rho = np.arccos(np.clip(z, 0, 1)) / (math.pi / 2)          # 0 at the top, 1 at the rim
    az = np.arctan2(x, y)
    u, v = rho * np.sin(az), rho * np.cos(az)
    m = curl(u, v, .40, 1.75, 1, .4, .46)
    m |= np.abs(rho - .445) < .028
    k = 6
    sector = np.round(az / (2 * math.pi) * k) % k
    ca = sector * 2 * math.pi / k
    cu, cv = .69 * np.sin(ca), .69 * np.cos(ca)
    du, dv = u - cu, v - cv
    rx = du * np.cos(ca) - dv * np.sin(ca); ry = du * np.sin(ca) + dv * np.cos(ca)
    side = np.where(sector % 2 == 0, 1, -1)
    m |= curl(rx * side, ry, .215, 1.3, 1, 2.6, .47)
    # teeth between the curls, pointing at the middle
    t = ((az / (2 * math.pi) * k + .5) % 1 - .5) * 2           # -1..1 across a sector
    e = 1 - np.abs(t)
    m |= (rho > .5) & (rho < .86) & (e < (rho - .5) * .62)
    return m

# ---- Shapes
def ell(p, c, r):
    q = (p - c) / r; k = np.linalg.norm(q, axis=1)
    g = np.linalg.norm(q / r, axis=1) + 1e-9
    return k * (k - 1) / g

def cap(p, a, b, r0, r1, flat=None):
    """A limb from a to b. flat: squashes it along this direction (for flippers)."""
    a, b = np.array(a, float), np.array(b, float); d = b - a
    t = np.clip(((p - a) @ d) / (d @ d + 1e-9), 0, 1)
    o = p - a - t[:, None] * d
    if flat is not None: o = o + (o @ np.array(flat))[:, None] * np.array(flat) * 1.1
    return (np.linalg.norm(o, axis=1) - (r0 + (r1 - r0) * t)) * (.6 if flat is not None else 1)

def turned(q, up):
    """Points around her head, with the face straight ahead even when she looks up at us."""
    x, y, z = q.T
    if up == 'back':                                           # swimming away: we see the top and back of her head
        return np.c_[x, y * .93 - z * .37, y * .37 + z * .93]
    if up: return np.c_[x, z * .95 - y * .3, y * .95 + z * .3]
    if up is None: return q
    c, s = math.cos(LOOK), math.sin(LOOK)                      # on the ground she looks a little our way
    return np.c_[x * c - y * s, x * s + y * c, z]

LOOK = math.radians(16)
WINGS = np.array([(0, 5.6), (13.4, 11.6), (13.8, 9), (11.2, 2.8), (7.2, -1.8), (5.6, -1.7), (2, 2), (0, 2.3)]) * .87 + [0, .5]
def wings(q):
    """Her sunglasses: one dark, pointed lens that sweeps up past both sides of her head."""
    x, z = np.abs(q[:, 0]), q[:, 2]; d = np.full(len(q), 1e9); inside = np.zeros(len(q), bool)
    for (x0, z0), (x1, z1) in zip(WINGS, np.roll(WINGS, -1, 0)):
        dx, dz = x1 - x0, z1 - z0
        if x0 or x1:
            t = np.clip(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0, 1)
            d = np.minimum(d, np.hypot(x - x0 - t * dx, z - z0 - t * dz))
        inside ^= ((z0 > z) != (z1 > z)) & (x < dx * (z - z0) / (dz or 1e-9) + x0)
    d = np.where(inside, -d, d)
    return np.maximum(d, np.abs(q[:, 1] - 10.2 + x * x * .016) - .9) * .8

class Pose:
    head = 0.      # 0 hidden, 1 out
    legs = 0.      # 0 hidden, 1 out
    gait = None    # 0..1 while shuffling round
    fins = 0.      # 0 hidden, 1 out
    stroke = 0.    # angle of the front fins, from ahead (+) to behind (-)
    kick = 0.
    up = 0.        # head turned up to look at us (when swimming)
    glint = None   # where the shine is on the shades, 0..1
    tail = 1.
    mouth = 0.     # open while she speaks
    alone = False  # only her face, looking straight at us
    def __init__(self, **k): self.__dict__.update(k)

S = np.array([20.5, 23.5, 18.])   # the dome: half width, half length, height

def model(P):
    """Returns the parts as (distance function, material)."""
    out = [('dome', lambda p: np.maximum(ell(p, 0, S), -p[:, 2] - .5)),
           ('rim', lambda p: ell(p, np.array([0, 0, -.6]), np.array([23., 26., 3.4]))),
           ('belly', lambda p: ell(p, np.array([0, 0, -2.4]), np.array([18.5, 20.5, 4.2])))]
    skin = []
    if P.alone:
        P.hc = np.zeros(3)
        return [('head', lambda p: ell(p, 0, np.array([9.8, 9.8, 9.]))), ('shades', lambda p: wings(p))]
    if P.head > .02:
        h = P.head; e = 1 if P.up == 'back' else P.up
        c = np.array([0, 17 + 15 * h + 3 * h * (1 - e), 1 + 14 * h * (1 - e) + 9 * h * e]) - ([0, 8 * h, -6 * h] if P.up == 'back' else 0)
        skin.append(lambda p: cap(p, (0, 13, 0), c - [0, 2, 1.5], 5, 4.6))
        def head(p):
            d = ell(p, c, np.array([9.8, 9.8, 9.]))
            if P.up != 'back': return d
            # seen from behind, the tip of her snout sticks out past the shades, so her nostrils show
            return np.minimum(d, ell(turned(p - c, P.up), np.array([0, 11., 1.]), np.array([5.8, 9., 4.6])))
        out.append(('head', head))
        def shades(p):
            q = turned(p - c, P.up)
            if P.up != 'back': return wings(q)
            d = wings(q + [0, 2, 0])
            q[:, 0] = np.abs(q[:, 0])                          # the arms of the glasses, hooked over the sides of her head
            return np.minimum(d, cap(q, (9.2, 7, 5), (8.6, 0, 4.5), .7, .5))
        out.append(('shades', shades))
        P.hc = c
    if P.legs > .02:
        l = P.legs
        for sx in (-1, 1):
            for sy, ph in ((1, 0), (-1, .5)):
                q = 0 if P.gait is None else (P.gait + ph + (0 if sx > 0 else .5)) % 1
                lift = max(0, math.sin(2 * math.pi * q)) * 3.2 if P.gait is not None else 0
                sw = math.cos(2 * math.pi * q) * 3 if P.gait is not None else 0
                a = (sx * 12, sy * 12, -2)
                f = (sx * (12 + 5 * l), sy * (12 + 3.5 * l) + sw * sx, -2 - 7.2 * l + lift)
                skin.append(lambda p, a=a, f=f: cap(p, a, f, 5, 4.4))
    if P.fins > .02:
        l = P.fins
        for sx in (-1, 1):
            s = P.stroke
            a = np.array([sx * 13, 13, -2.])
            m = a + l * 11 * np.array([sx * math.cos(s * .5 + .35), math.sin(s * .5 + .35), .12])
            t = m + l * 13.5 * np.array([sx * math.cos(s - .25), math.sin(s - .25), .1])
            skin.append(lambda p, a=a, m=m: cap(p, a, m, 5.4, 5.6, (0, 0, 1)))
            skin.append(lambda p, m=m, t=t: cap(p, m, t, 5.6, 1.8, (0, 0, 1)))
            b = np.array([sx * 10, -16, -2.]); k = P.kick * sx
            g = b + l * 12 * np.array([sx * math.sin(.75 + k * .5), -math.cos(.75 + k * .5), 0])
            skin.append(lambda p, b=b, g=g: cap(p, b, g, 4.6, 3.6, (0, 0, 1)))
    if P.tail > .02:
        w = P.kick * 2
        skin.append(lambda p: cap(p, (0, -20, -1.5), (w, -20 - 11 * P.tail, -2 + 1.5 * P.tail), 3.4, 1.1))
    if skin: out.append(('skin', lambda p: np.min([f(p) for f in skin], axis=0)))
    return out

def colour(name, p, P):
    """Material for each point of a part."""
    m = np.full(len(p), {'dome': sh_, 'rim': ri_, 'belly': be_, 'head': sk_, 'shades': le_, 'skin': sk_}[name])
    glint = np.zeros(len(p), bool); ink = np.zeros(len(p), bool)
    if name == 'dome': m[pattern(p / S)] = li_
    if name == 'rim':
        a = np.arctan2(p[:, 0], p[:, 1]) / (2 * math.pi) * 24
        ink |= np.abs(a % 1 - .5) < .07
    if name in ('head', 'shades'): q = turned(p - P.hc, None if P.alone else P.up)
    if name == 'shades':
        g = -14 + 28 * (.45 if P.glint is None else P.glint)
        s = q[:, 0] + q[:, 2] * .55
        for c, w in ((0, 1.5), (4.2, .75)): glint |= np.abs(s - g - c) < w
        glint |= np.abs(s + 9.5) < 1.1
    if name == 'head':
        d = q / np.linalg.norm(q, axis=1)[:, None]
        a = np.degrees(np.arctan2(d[:, 0], d[:, 1])); b = np.degrees(np.arcsin(np.clip(d[:, 2], -1, 1))); aa = np.abs(a)
        m[(b > 14) & (b < 25) & (aa > 60) & (aa < 118)] = le_
        ink |= (np.abs(b + 36 - (aa / 34)**2 * 13) < 5) & (aa < 42)
        if P.alone:                                            # bigger, so finer lines and a mouth that opens
            ink[:] = False; smile = -36 + (aa / 34)**2 * 11
            ink |= (np.abs(b - smile) < 2.7) & (aa < 40)
            if P.mouth: ink |= (b < smile) & (b > smile - 17 * P.mouth * np.sqrt(np.clip(1 - (aa / 24)**2, 0, 1))) & (aa < 24)
            ink |= (np.abs(b + 14) < 3.6) & (np.abs(aa - 8.5) < 3.4)
            return m, glint, ink
        if P.up == 'back': ink[:] = np.hypot(np.abs(q[:, 0]) - 2.5, q[:, 1] - 14.8) < 1.15   # two small nostrils on top of her snout
        else: ink |= (np.abs(b + 12) < 4) & (np.abs(aa - 9) < 3.5)
    return m, glint, ink

def noise(a, b, s=0):
    v = np.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453
    return v - np.floor(v)

def rot(ax, t):
    c, s = math.cos(t), math.sin(t)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])

BASE = np.array([[1, 0, 0], [0, 0, 1], [0, 1, 0.]])            # her right, ahead, up -> facing us and standing
BASE[0, 0] = -1
def ground(yaw, elev=17, pitch=0): return rot('x', math.radians(elev)) @ rot('y', math.radians(yaw)) @ BASE @ rot('x', math.radians(pitch))
def water(heading, tilt=14): return rot('x', math.radians(-tilt)) @ rot('z', -math.radians(heading))

def render(P, M, cx, cy, size=1., cut=None):
    """M: her axes to the screen's (right, up, towards us). cut: hides what's deeper than this."""
    n = N * SS
    g = (np.arange(n) + .5) / SS
    X, Y = np.meshgrid(g, g)
    o = np.c_[(X.ravel() - cx) / size, (cy - Y.ravel()) / size, np.full(n * n, 60.)]
    parts = model(P); z = o[:, 2].copy(); live = np.hypot(o[:, 0], o[:, 1]) < 52
    hit = np.zeros(n * n, bool); who = np.full(n * n, -1)
    lim = -60 if cut is None else cut
    for _ in range(70):
        i = np.flatnonzero(live)
        if not len(i): break
        p = np.c_[o[i, :2], z[i]] @ M
        ds = np.array([f(p) for _, f in parts]); w = ds.argmin(0); d = ds[w, np.arange(len(i))]
        h = d < .06
        hit[i[h]] = True; who[i[h]] = w[h]; live[i[h]] = False
        z[i[~h]] -= np.maximum(d[~h] * .85, .05)
        live[i[z[i] < lim]] = False
    mat = np.full(n * n, -1); lev = np.zeros(n * n); gl = np.zeros(n * n, bool); ik = np.zeros(n * n, bool)
    for k, (name, f) in enumerate(parts):
        i = np.flatnonzero(hit & (who == k))
        if not len(i): continue
        p = np.c_[o[i, :2], z[i]] @ M; e = .15
        nr = np.stack([f(p + e * np.eye(3)[a]) - f(p - e * np.eye(3)[a]) for a in range(3)], 1) @ M.T
        nr /= np.linalg.norm(nr, axis=1)[:, None] + 1e-9
        mat[i], gl[i], ik[i] = colour(name, p, P)
        v = .55 + 2.5 * np.clip(nr @ LIGHT, -.2, 1)
        if name not in ('head', 'shades'): v += (noise(np.floor(p[:, 0] / 2.6), np.floor(p[:, 1] / 2.6), 3) - .5) * (.55 if name == 'dome' else .8)
        if name == 'head': v += .7
        lev[i] = v
    # down to 80x80: the most common part and colour in each pixel
    def shift(a, dy, dx, fill): b = np.roll(a, (dy, dx), (0, 1)); b[[0] if dy > 0 else [-1] if dy < 0 else []] = fill; b[:, [0] if dx > 0 else [-1] if dx < 0 else []] = fill; return b
    def cells(a): return a.reshape(N, SS, N, SS).transpose(0, 2, 1, 3).reshape(N, N, SS * SS)
    H, W, MT, LV, GL, IK, Z = map(cells, (hit, who, mat, lev, gl, ik, z))
    solid = H.sum(2) >= 5
    img = np.zeros((N, N, 4), np.uint8)
    cnt = np.stack([(MT == k).sum(2) for k in range(6)], 2); mt = cnt.argmax(2)
    lv = np.clip(np.round((LV * H).sum(2) / np.maximum(H.sum(2), 1)), 0, 3).astype(int)
    ramps = np.array(RAMPS, np.uint8)
    img[solid] = np.c_[ramps[mt[solid], lv[solid]], np.full(solid.sum(), 255)]
    img[solid & (IK.sum(2) >= 4)] = (*INK, 255)
    img[solid & (GL.sum(2) >= 4)] = (*SHINE, 255)
    # ink around her, and between a part and one well behind it
    zz = np.where(solid, (Z * H).sum(2) / np.maximum(H.sum(2), 1), -99)
    ww = np.where(solid, np.where(H, W, 0).max(2), -1)
    outer = np.zeros((N, N), bool); inner = np.zeros((N, N), bool)
    for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        s2, z2, w2 = shift(solid, dy, dx, False), shift(zz, dy, dx, -99), shift(ww, dy, dx, -1)
        outer |= s2 & ~solid
        inner |= solid & s2 & (((w2 != ww) & (z2 > zz + 1.6)) | (z2 > zz + 6))
    img[inner] = (*INK, 255)
    img[outer] = (*INK, 255)
    if cut is not None:                                        # foam where the water touches her
        near = np.zeros((N, N), bool)
        low = solid & (zz < cut + 1.7)
        for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)): near |= shift(low, dy, dx, False)
        img[outer & near] = (*FOAM, 255)
    return img

# ---- Her moves
ease = lambda t: t * t * (3 - 2 * t)
FRONT, BACK = 32, 180
def stand(P, yaw, lift, **k):
    """On the ground: feet (or belly) on the floor. lift: 0 lying on her shell, 1 up on her legs."""
    return render(P, ground(yaw), 40, GROUND - 9 - 7.8 * lift, **k)
def shell(i): return stand(Pose(tail=0), FRONT, 0)
def wiggle(i):
    M = rot('z', math.radians([0, 4, 0, -4][i % 4])) @ ground(FRONT)
    return render(Pose(tail=0), M, 40, GROUND - 9)
def peek(i): return stand(Pose(head=ease((i + 1) / 8), tail=0, glint=0), FRONT, 0)
def cool(i): return render(Pose(head=1, tail=0, glint=[0, 0, 0, .25, .5, .75, 1, 1][i]), ground(FRONT), 40, GROUND - 9)
def legs(i): t = ease((i + 1) / 6); return stand(Pose(legs=t, tail=t), FRONT, t)
def turn(i):
    return stand(Pose(legs=1, gait=(i / 4) % 1, kick=math.sin(i * 1.6) * .6), FRONT + (BACK - FRONT) * (i + 1) / 16, 1)
def wag(i): return stand(Pose(legs=1, kick=[0, 1, 0, -1][i % 4]), BACK, 1)
def dive(i):
    """Into the page: a crouch, a hop, then everything past the page's surface is gone."""
    if i < 2: return stand(Pose(legs=1), BACK, [.6, .3][i])
    t = (i - 1) / 9
    return render(Pose(legs=1, kick=0), ground(BACK, 17, 10 * math.sin(math.pi * t)), 40, GROUND - 16.8 - 13 * math.sin(math.pi * min(1, t * .62)),
                  size=1 - .1 * t, cut=-34 + 68 * t)
def out(i):
    """Back out of the page at the bottom, front first."""
    t = .82 * (1 - (i + 1) / 8)
    return render(Pose(legs=1, tail=1), ground(FRONT), 40, GROUND - 16.8 - 8 * t, size=1 - .06 * t, cut=-34 + 64 * t)
def surface(i): return render(Pose(tail=0), water(0), 40, 42, cut=18 - 18.5 * ease((i + 1) / 8))
def bob(i): return render(Pose(tail=0), water(0), 40, 42, cut=-.5 + 2.5 * math.sin(i / 8 * 2 * math.pi))
def stroke(i, n=8):
    q = i / n                                                  # a slow reach ahead, then a quick pull
    s = -.95 + 1.75 * ease(q / .6) if q < .6 else .8 - 1.75 * ease((q - .6) / .4)
    return s, math.sin(q * 2 * math.pi)
def afloat(heading, t=1):
    """Where her shell goes in the picture, leaving room for her head."""
    h = math.radians(heading); return 40 - 6 * t * math.sin(h), 42 + 5 * t * math.cos(h)
def swim(i, heading):
    s, k = stroke(i)
    return render(Pose(fins=1, stroke=s, kick=k, head=1, up='back'), water(heading), *afloat(heading), cut=-4.6 + 1.6 * math.cos(i / 8 * 2 * math.pi))
def rise(i):
    t = ease((i + 1) / 6); return render(Pose(fins=t, stroke=-.95 * t, tail=t, head=t, up='back'), water(0), *afloat(0, t), cut=-.5 - 2.5 * t)


SEA = np.array([rgb(c) for c in ('1f6f92', '2f8fb0', '5bb4cc', 'a5dcea')], np.uint8)
def deep(i, heading):
    """Under the page: the same strokes in see-through blues, so words on the page stay readable."""
    s, k = stroke(i); h = math.radians(heading)
    a = render(Pose(fins=1, stroke=s, kick=k), water(heading), 40 - 2 * math.sin(h), 41 + 3 * math.cos(h), size=.86)
    on = a[..., 3] > 0; lum = a[..., :3] @ np.array([.3, .59, .11])
    a[on, :3] = SEA[np.digitize(lum[on], [45, 110, 190])]
    a[on, 3] = 120
    return a

def face(cut, bob=0, **k):
    return render(Pose(alone=True, **k), ground(0, 4), 40, 42 + bob, size=1.75, cut=cut)
def pop(i): t = ease((i + 1) / 6); return face(12 - 14 * t, glint=0)
def look(i): return face(-2 + .8 * math.sin(i / 8 * 2 * math.pi), [0, 0, 1, 1, 1, 1, 0, 0][i], glint=[0, 0, 0, .25, .5, .75, 1, 1][i])
def talk(i): return face(-2, [0, 1, 0, 0, 1, 0, 0, 0][i], glint=.45, mouth=[.4, 1, .3, .8, 1, .2, .7, 0][i])

ANIMS = {
    'shell': (1, 1, shell), 'wiggle': (4, 8, wiggle), 'peek': (8, 12, peek), 'cool': (8, 6, cool), 'legs': (6, 9, legs),
    'turn': (16, 4, turn), 'wag': (4, 6, wag), 'dive': (10, 11, dive), 'out': (8, 10, out), 'surface': (8, 9, surface),
    'bob': (8, 5, bob), 'rise': (6, 9, rise), 'swim': (8, 7, lambda i: swim(i, 0)), 'swim45': (8, 7, lambda i: swim(i, 45)),
    'swim90': (8, 7, lambda i: swim(i, 90)), 'pop': (6, 14, pop), 'look': (8, 6, look), 'talk': (8, 8, talk),
    **{f'deep{h}': (8, 7, lambda i, h=h: deep(i, h)) for h in (0, 45, 90, 135, 180)},
}
def one(a): return ANIMS[a[0]][2](a[1])

def portrait():
    """The Points Place profile picture: her face in the shades over her shell pattern, in a circle."""
    R = 30; y, x = np.mgrid[0:2 * R, 0:2 * R] + .5; u, v = (x - R) / R, (y - R) / R
    d = np.hypot(u, v); rho = np.minimum(d, 1) * math.pi / 2; k = np.sin(rho) / np.maximum(d, 1e-9)
    p = np.stack([u * k, -v * k, np.cos(rho)], 2).reshape(-1, 3)
    line = pattern(p).reshape(2 * R, 2 * R)
    lv = np.clip(np.round(1.7 - u * .9 - v * .9), 0, 3).astype(int)
    a = np.zeros((2 * R, 2 * R, 4), np.uint8)
    a[..., :3] = np.where(line[..., None], np.array(LINE, np.uint8)[np.clip(lv, 1, 2)], np.array(SHELL, np.uint8)[np.clip(lv, 0, 2)])
    a[d > .93, :3] = RIM[2]; a[(d > .93) & (lv < 2), :3] = RIM[1]
    a[((d > .9) & (d <= .93)) | (d > .975), :3] = INK
    a[..., 3] = (d <= 1) * 255
    her = render(Pose(alone=True, glint=.45), ground(0, 4), 40, 41, size=1.55)[10:10 + 2 * R, 10:10 + 2 * R]
    m = (her[..., 3] > 0) & (d <= 1); a[m] = her[m]
    return Image.fromarray(a).resize((480, 480), 0)

if __name__ == '__main__':
    out_dir = sys.argv[1]; portrait().save(f'{out_dir}/sheila-portrait.png', optimize=True); only = sys.argv[2:] or list(ANIMS)
    jobs = [(a, i) for a in only for i in range(ANIMS[a][0])]
    with ProcessPoolExecutor() as ex: frames = dict(zip(jobs, ex.map(one, jobs)))
    sheet = Image.new('RGBA', (N * 16, N * len(only)))
    meta = {'size': N, 'ground': GROUND, 'anims': {}}
    for r, a in enumerate(only):
        meta['anims'][a] = {'row': r, 'frames': ANIMS[a][0], 'fps': ANIMS[a][1]}
        for i in range(ANIMS[a][0]): sheet.paste(Image.fromarray(frames[a, i]), (i * N, r * N))
    a = np.array(sheet); cols, idx = np.unique(a.reshape(-1, 4), axis=0, return_inverse=True)  # few colours, so a small file
    small = Image.fromarray(idx.reshape(a.shape[:2]).astype(np.uint8), 'P'); small.putpalette(cols[:, :3].tobytes())
    small.save(f'{out_dir}/sheila.png', optimize=True, transparency=bytes(cols[:, 3].tolist()))
    json.dump(meta, open(f'{out_dir}/sheila.json', 'w'))
