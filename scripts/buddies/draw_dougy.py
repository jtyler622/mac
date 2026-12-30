"""Draws Dougy, the 8-bit orangutan buddy, from scratch as a sprite sheet.
Run: python3 scripts/buddies/draw_dougy.py OUT_DIR
Every frame is an 80x80 pixel grid. He faces right; the site mirrors him to face left.
Feet stand on y=GROUND, and when climbing his hands and feet hold a wall at x=WALL."""
import sys, json, math
import numpy as np
from PIL import Image

N, GROUND, WALL = 80, 77, 62
STEP = 3  # pixels he travels per frame, so planted hands and feet never slide
RUN_STEP = 5  # the same when he runs on all fours
ACROSS_STEP = 10  # and hand over hand under a cloud
def rgb(h): return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
INK = rgb('14100f')
FUR = [rgb(c) for c in ('9c4120', 'bd5a2a', 'dd7434', 'ee9150')]
FAR = [rgb(c) for c in ('86361b', '9c4120', 'bd5a2a', 'cb6830')]
SKIN = [rgb(c) for c in ('7d655b', '9d8073', 'b8998b', 'c9ae a1'.replace(' ', ''))]
HAT = [rgb(c) for c in ('231d4a', '2b3a7c', '2f63b4', '49a6e6')]
BAND, GOLD = [rgb('6f1a35'), rgb('a32a48')], rgb('f5bd3a')
Y, X = np.mgrid[0:N, 0:N].astype(float)

def noise(a, b, s=0):
    v = np.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453
    return v - np.floor(v)

def grow(m):
    g = m.copy()
    g[1:] |= m[:-1]; g[:-1] |= m[1:]; g[:, 1:] |= m[:, :-1]; g[:, :-1] |= m[:, 1:]
    return g

class Frame:
    def __init__(self): self.a = np.zeros((N, N, 4), np.uint8)
    def px(self, x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < N and 0 <= y < N: self.a[y, x] = (*c, 255)
    def part(self, mask, level, ramp, skip=None):
        """Fill mask using a 0-3 shade map, then ink its edge (except where skip is set)."""
        edge = grow(mask) & ~mask
        if skip is not None: edge &= ~skip
        self.a[edge] = (*INK, 255)
        lv = np.clip(level, 0, 3).astype(int)
        self.a[mask] = np.c_[np.array(ramp, np.uint8)[lv[mask]], np.full(mask.sum(), 255, np.uint8)]

def along(pts):
    """Nearest point on a bent line: distance, how far along it, which side, and direction."""
    best = np.full((N, N), 1e9); T = np.zeros((N, N)); U = np.zeros((N, N)); acc = 0
    total = sum(math.dist(p, q) for p, q in zip(pts, pts[1:]))
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        dx, dy = x1 - x0, y1 - y0; L = math.hypot(dx, dy) or 1e-6
        t = np.clip(((X - x0) * dx + (Y - y0) * dy) / L**2, 0, 1)
        d = np.hypot(X - x0 - t * dx, Y - y0 - t * dy)
        side = ((X - x0) * dy - (Y - y0) * dx) / L
        n = d < best
        best = np.where(n, d, best); T = np.where(n, acc + t * L, T); U = np.where(n, side, U); acc += L
    return best, T, U, total

def bend(a, b, l1, l2, way):
    """Elbow or knee position for a limb from a to b."""
    dx, dy = b[0] - a[0], b[1] - a[1]; d = math.hypot(dx, dy)
    d2 = min(max(d, abs(l1 - l2) + .1), l1 + l2 - .1)
    ux, uy = dx / (d or 1), dy / (d or 1)
    k = (l1**2 - l2**2 + d2**2) / (2 * d2); h = math.sqrt(max(l1**2 - k**2, 0)) * way
    return (a[0] + ux * k - uy * h, a[1] + uy * k + ux * h), (a[0] + ux * d2, a[1] + uy * d2)

def short(pts, by=2.5):
    """Stops the fur just before the hand, so no fur pokes out past the fingers."""
    (ax, ay), (bx, by_) = pts[-2:]; k = 1 - by / max(math.hypot(bx - ax, by_ - ay), by + .1)
    return [*pts[:-1], (ax + (bx - ax) * k, ay + (by_ - ay) * k)]

def limb(f, pts, r0, r1, seed, ramp, tuft=1.5, free=.28, gap=6.5):
    d, T, U, L = along(pts)
    r = r0 + (r1 - r0) * T / L
    saw = ((T + seed) % gap) / gap                       # shaggy locks that point down the limb
    out = np.where(U > 0, saw, ((T + seed + gap / 2) % gap) / gap)
    r = r + tuft * (out - .45)
    mask = d <= r
    lit = U / np.maximum(r, 1)
    # which side faces the light (upper left)
    dx, dy = pts[-1][0] - pts[0][0], pts[-1][1] - pts[0][1]
    s = 1 if (dy * -0.8 + -dx * -0.6) > 0 else -1
    v = 1.75 + lit * s * 1.1 + (noise(np.floor(T / 2.6), np.floor(U / 1.6), seed) - .5) * 1.5
    f.part(mask, np.round(v), ramp, skip=(T < L * free) & (f.a[..., 3] > 0))
    return mask

def blob(cx, cy, rx, ry): return ((X - cx) / rx)**2 + ((Y - cy) / ry)**2 <= 1

def hand(f, x, y, ramp, grip=False):
    m = blob(x, y, 3.4, 3.6) if not grip else blob(x, y, 3.2, 3.4)
    f.part(m, np.where(Y < y - .5, 2, 1) + (X < x), ramp)
    if grip:
        for k in (-2, 0, 2): f.px(x + 2, y + k, INK); f.px(x + 1, y + k, INK) if k == 0 else None
    else:
        for k in (-1, 1): f.px(x + k, y + 2, INK); f.px(x + k, y + 3, INK)

def foot(f, x, y, ramp, grip=False):
    if grip:
        m = blob(x, y, 2.9, 2.6); f.part(m, 1 + (Y < y), ramp); f.px(x + 2, y - 1, INK); f.px(x + 2, y + 1, INK)
    else:
        m = blob(x + 1.5, y, 4.4, 2.5) & (Y <= y + 1.2)
        f.part(m, 1 + (Y < y), ramp); f.px(x + 2, y + 1, INK); f.px(x + 4, y + 1, INK)

def torso(f, cx, cy, belly=True):
    a = np.arctan2(Y - cy, X - cx)
    shag = 1.3 * ((a * 3.2 + 9) % 1 - .4)
    q = np.hypot((X - cx) / (11.5 + .14 * (cy - Y)), (Y - cy) / 15.5) * 13
    m = q <= 13 + shag
    v = 1.6 - (X - cx) / 11 * .9 - (Y - cy) / 16 * .7 + (noise(np.floor((X - cx) / 2), np.floor((Y - cy) / 3), 5) - .5) * 1.3
    f.part(m, np.round(v), FUR)
    if belly:
        b = blob(cx + 5, cy + 3, 6.8, 9.2) & m
        w = np.full((N, N), 2); w[Y > cy + 8.5] = 1; w[X > cx + 9.5] = 1; w[blob(cx + 3, cy, 2.5, 3)] = 3
        f.a[b] = np.c_[np.array(SKIN, np.uint8)[w[b]], np.full(b.sum(), 255, np.uint8)]
        f.px(cx + 6, cy + 7, SKIN[0])

HAPPY = False  # draws his eyes closed in two happy curves, for when he hands over a Joint Point

def head(f, cx, cy, blink=False, look=0, hat=True, smile=False):
    cx, cy = round(cx), round(cy)
    # hair behind the face
    m = blob(cx - 1, cy - 2, 9, 8.5)
    f.part(m, np.round(2 - (X - cx) / 9 + (noise(np.floor(X / 2), np.floor(Y / 2)) - .5)), FUR, skip=Y > cy + 3)
    # big cheek pads
    m = blob(cx + 1, cy + 1, 10, 5.6) | blob(cx + 2, cy - 2, 5, 5)
    w = np.full((N, N), 2); w[blob(cx - 3.5, cy + 1.5, 3.2, 3.4)] = 1; w[blob(cx + 7.5, cy + 1.5, 2.4, 3.4)] = 1
    w[Y > cy + 4] = 1; w[(X < cx - 6) & (Y < cy)] = 3
    f.part(m, w, SKIN)
    # muzzle and beard
    d = Y - (cy + 3)
    edge = 5.4 - np.maximum(d - 2, 0) * .62 + ((Y.astype(int) % 3) == 1)
    b = (np.abs(X - cx - 2.5) <= edge) & (d >= 0) & (d <= 9)
    f.part(b, np.round(2.3 - d * .1 + (noise(X, np.floor(Y / 2), 3) - .5) * 1.7), FUR, skip=Y < cy + 5)
    for k in range(-2, 4): f.px(cx + 2 + k, cy + 5, INK)
    if smile or HAPPY: f.px(cx - 1, cy + 4, INK); f.px(cx + 6, cy + 4, INK)
    # eyes and nose
    for ex, lash in ((cx - 2, -1), (cx + 4, 4)) if HAPPY else ():
        for k, up in ((0, 0), (1, 1), (2, 1), (3, 0)): f.px(ex + k, cy - up, INK)
        f.px(ex + lash, cy - 1, INK)
    for ex in () if HAPPY else (cx, cx + 5):
        if blink: f.px(ex, cy, SKIN[0]); f.px(ex + 1, cy, SKIN[0])
        else:
            f.px(ex + look, cy - 1, INK); f.px(ex + look, cy, INK)
    f.px(cx + 2, cy + 2, INK); f.px(cx + 4, cy + 2, INK)
    if hat: wizard_hat(f, cx + 1, cy - 5)
    else:
        for k, h in ((-6, 2), (-3, 3), (0, 4), (3, 2)): f.px(cx + k, cy - 10 - h // 2, INK)

def wizard_hat(f, cx, y):
    # floppy cone that folds back, then the brim over it
    spine = [(cx, y - 1), (cx - 1, y - 8), (cx - 5, y - 13.5), (cx - 10.5, y - 13), (cx - 12.5, y - 9.5)]
    d, T, U, L = along(spine)
    m = (d <= 7.4 * (1 - T / L)**.8 + .5) & (Y <= y)
    v = 1.7 + (X - (cx - 1 - (y - Y) * .35)) / 4.5 * -.9 + (noise(np.floor(X / 2), np.floor(Y / 2), 9) - .5) * .9
    f.part(m, np.round(v), HAT)
    band = m & (Y >= y - 4) & (Y <= y - 2)
    f.a[band] = np.where((X[band] > cx + 1)[:, None], (*BAND[0], 255), (*BAND[1], 255))
    for sx, sy in ((cx - 1, y - 8), (cx - 6, y - 12)):
        f.px(sx, sy, GOLD)
    for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1)): f.px(cx - 1 + ox, y - 8 + oy, GOLD)
    b = np.abs(Y - (y + .3 + ((X - cx) / 9)**2 * -1.2)) <= 1.4
    b &= np.abs(X - cx) <= 12
    f.part(b, np.round(2.4 - (X - cx) / 9 - (Y - y) * .5), HAT)

def standing(bob=0, near=(26, 69), far=(52, 68), nfoot=(32, 75), ffoot=(42, 75), hat=True, elbow=1, **face):
    f = Frame(); b = bob - 6
    limb(f, short([(46, 46 + b), *bend((46, 46 + b), far, 15, 15, -1)], 4), 4, 3.6, 2, FAR); hand(f, far[0], far[1], SKIN[:3] + SKIN[2:3])
    for hip, ft, ramp, s in (((43, 62 + b), ffoot, FAR, 1), ((34, 62 + b), nfoot, FUR, 4)):
        k, e = bend(hip, (ft[0], ft[1] - 2), 10, 10, -1)
        limb(f, [hip, k, e], 3.8, 2.3, s, ramp, tuft=1, free=0, gap=5)
        foot(f, *ft, SKIN)
    torso(f, 38, 51 + b)
    head(f, 43, 39 + b, hat=hat, **face)
    sh = (30, 45 + b); k, e = bend(sh, near, 15.5, 15.5, elbow)
    limb(f, short([sh, k, e], 4), 5.2, 4.2, 0, FUR); hand(f, *e, SKIN)
    return f.a

def walk(i, hat):
    def leg(p):  # p in frames 0-7: planted for 4, swinging for 4
        p %= 8
        if p < 4: return 6 - p * STEP, 0
        q = (p - 3) / 5
        return -3 + 9 * q, -4 * math.sin(math.pi * q)
    (ax, ay), (bx, by) = leg(i), leg(i + 4)
    bob = [0, 0, -1, -1][i % 4]
    sw = math.cos(i / 8 * 2 * math.pi)
    return standing(bob, near=(27 - sw * 7, 68 + bob - abs(sw) * 1.5), far=(50 + sw * 6, 67 + bob - abs(sw)),
                    nfoot=(34 + ax - 1, 75 + ay), ffoot=(41 + bx - 1, 75 + by), hat=hat)

def climbing(hands, feet, dx=0, dy=0, hat=True, **face):
    f = Frame()
    cx, cy = 35 + dx, 52 + dy
    (nh, fh), (nf, ff) = hands, feet
    def leg(hip, ft, ramp, s):
        k, e = bend(hip, (ft[0] - 2, ft[1]), 11, 11, -1)
        limb(f, [hip, k, e], 4, 2.9, s, ramp, tuft=1, free=.2, gap=5); foot(f, *ft, SKIN, grip=True)
    def arm(sh, hd, ramp, s):
        l = min(17, math.dist(sh, hd) * .53 + .8)  # keeps elbows on his side of the wall
        k, e = bend(sh, hd, l, l, 1)
        limb(f, short([sh, k, e]), 4.8, 3.6, s, ramp, free=.3); hand(f, *e, SKIN, grip=True)
    arm((cx + 6, cy - 7), fh, FAR, 2)
    leg((cx + 4, cy + 11), ff, FAR, 1)
    torso(f, cx, cy, belly=True)
    leg((cx - 2, cy + 11), nf, FUR, 4)
    arm((cx - 4, cy - 4), nh, FUR, 0)
    head(f, cx + 4, cy - 12, hat=hat, **face)
    return f.a

def climb(i, hat):
    def hold(p, top, reach):  # planted for 4 frames while the body rises, then lets go and reaches up
        p %= 8
        if p < 4: return WALL - 3, top + p * STEP
        q = (p - 3) / 5
        return WALL - 3 - 5 * math.sin(math.pi * q), top + 9 - 9 * q
    sway = [0, 0, 1, 1, 0, 0, -1, -1][i % 8]
    return climbing((hold(i, 37, 0), hold(i + 4, 27, 0)), (hold(i + 4, 63, 0), hold(i, 57, 0)), dx=sway * .5, hat=hat)

def hang(i, hat):
    s = [0, 1, 0, -1][i % 4]
    return climbing(((WALL - 3, 34), (WALL - 3, 25)), ((WALL - 3, 71), (WALL - 3, 63)), dx=-1, dy=s * .5 + .5, hat=hat,
                    look=-1 if i in (4, 5, 6) else 0, blink=i == 2)

def wave(i, hat):
    return standing(0, near=[(17, 13), (12, 16), (17, 13), (22, 11)][i % 4], hat=hat, elbow=-1, smile=True)

def leap(i, hat):
    """0 crouch, 1 and 2 in the air reaching up, 3 falling with his arms out."""
    if i == 0: return standing(5, near=(22, 71), far=(55, 70), hat=hat)
    if i == 3: return standing(-1, near=(11, 32), far=(66, 31), nfoot=(31, 74), ffoot=(45, 73), hat=hat, elbow=-1)
    return standing(-2, near=(20, 12 + i), far=(62, 12 + i), nfoot=(30, 73), ffoot=(41, 71 + i), hat=hat, elbow=-1, smile=True)

def trunk(f, hip, sh, r0=10.5, r1=12, belly=1):
    """His body along a slanted line, for when he isn't upright. belly: which side of the line his chest is on (0 = hidden)."""
    d, T, U, L = along([hip, sh])
    r = r0 + (r1 - r0) * T / L
    m = d <= r + 1.3 * (((T + 3 * np.sign(U)) % 5) / 5 - .4)
    v = 1.7 - (X - (hip[0] + sh[0]) / 2) / 16 * .8 - (Y - (hip[1] + sh[1]) / 2) / 14 * .9 + (noise(np.floor(T / 3), np.floor(U / 2), 5) - .5) * 1.3
    f.part(m, np.round(v), FUR)
    if belly:
        b = m & (np.hypot((T - L * .5) / (L * .5 + 3), (U * belly - r * .45) / (r * .5)) <= 1) & (d < r - 1)
        w = np.where(U * belly > r * .7, 1, 2)
        f.a[b] = np.c_[np.array(SKIN, np.uint8)[w[b]], np.full(b.sum(), 255, np.uint8)]

def run(i, hat):
    """Fast: on all fours, knuckles on the ground."""
    def step(p, home, high):  # planted for 4 frames, swinging forward for 4
        p %= 8
        if p < 4: return home + 8 - p * RUN_STEP, 0
        q = (p - 3) / 5
        return home - 7 + 15 * q, -high * math.sin(math.pi * q)
    f = Frame(); b = [0, 1, 1, 0][i % 4]; rock = [0, 1, 0, -1][i // 2]
    hip, sh = (24, 58 + b - rock * .5), (43, 49 + b + rock * .5)
    def arm(at, p, ramp, s):
        x, dy = step(p, 52, 5); k, e = bend(at, (x, 74 + dy), 14, 14, -1 if ramp is FAR else 1)
        limb(f, short([at, k, e], 3), 5, 4, s, ramp, free=.3); hand(f, *e, SKIN)
    def leg(at, p, ramp, s):
        x, dy = step(p, 24, 4); k, e = bend(at, (x, 73 + dy), 10.5, 10.5, -1)
        limb(f, [at, k, e], 5.2, 3, s, ramp, tuft=1, free=.2, gap=5); foot(f, e[0], e[1] + 2, SKIN)
    arm((sh[0] + 5, sh[1] + 5), i + 4, FAR, 2)
    leg((hip[0] + 4, hip[1] + 3), i, FAR, 1)
    trunk(f, hip, sh, belly=0)
    leg((hip[0], hip[1] + 3), i + 4, FUR, 4)
    head(f, 54, 43 + b + rock * .5, hat=hat)
    arm((sh[0] - 1, sh[1] + 3), i, FUR, 0)
    return f.a

def spread(hip, sh, near, far, nfoot, ffoot, at, hat, l=16.5, **face):
    """Off the ground: arms and legs reaching anywhere."""
    f = Frame()
    def arm(a, b, ramp, s, way):
        n = min(l, math.dist(a, b) * .51 + .6); k, e = bend(a, b, n, n, way)
        limb(f, short([a, k, e]), 4.8, 3.7, s, ramp, free=.25); hand(f, *e, SKIN, grip=True)
    def leg(a, b, ramp, s):
        k, e = bend(a, b, 11, 11, -1); limb(f, [a, k, e], 4.3, 2.9, s, ramp, tuft=1, free=.15, gap=5); foot(f, *e, SKIN, grip=True)
    arm((sh[0] + 5, sh[1]), far, FAR, 2, 1)
    leg((hip[0] + 4, hip[1] + 2), ffoot, FAR, 1)
    trunk(f, hip, sh, belly=-1)
    leg((hip[0] - 3, hip[1] + 2), nfoot, FUR, 4)
    arm((sh[0] - 5, sh[1] + 2), near, FUR, 0, -1)
    head(f, *at, hat=hat, **face)
    return f.a

def swing(i, hat):
    """From cloud to cloud, like between two vines: he lets go behind, stretches out, then reaches ahead."""
    q = i / 7; lean = -9 + 20 * q                          # his hips trail behind, then swing through
    sh = (38, 40 + 2 * math.sin(math.pi * q)); hip = (sh[0] + lean * .8, sh[1] + 19 - abs(lean) * .12)
    near = (13 - 3 * math.sin(math.pi * q), 21 + 22 * max(0, q - .35))
    far = (62 + 7 * math.sin(math.pi * min(1, q * 1.4)), 33 - 13 * min(1, q * 1.6))
    return spread(hip, sh, near, far, (hip[0] - 13 + 9 * q, hip[1] + 15), (hip[0] + 9 + 7 * q, hip[1] + 14 - 6 * q),
                  (sh[0] + 5, sh[1] - 9), hat, smile=True)

def dangle(i, hat):
    """Holding on with one hand and swinging under it. That hand stays on x=WALL-3."""
    th = math.radians(-13 + 13 * math.sin(i / 8 * 2 * math.pi)); hold = (WALL - 3, 11)
    def at(r, side=0): return hold[0] + math.sin(th) * r + math.cos(th) * side, hold[1] + math.cos(th) * r - math.sin(th) * side
    sh, hip = at(31, -7), at(49, -8); kick = 3 * math.cos(i / 8 * 2 * math.pi)
    f_near = at(47, -28)
    return spread(hip, sh, (f_near[0], f_near[1] + kick * .6), hold, (hip[0] - 9 - kick, min(76, hip[1] + 14)), (hip[0] + 5 - kick, min(76, hip[1] + 15)),
                  (at(27, -8)[0], at(27, -8)[1] - 2), hat, smile=True, blink=i == 6)

def across(i, hat):
    """Hand over hand along the bottom of a cloud. The hand that holds on stays on y=11, like in dangle."""
    def hold(p):  # holding for 4 frames while his body passes under it, then reaching ahead
        p %= 8
        if p < 4: return WALL - p * ACROSS_STEP, 11
        q = (p - 3) / 5
        return 32 + 30 * q, 11 + 9 * math.sin(math.pi * q)
    a = i / 8 * 2 * math.pi; sw = 3 * math.sin(2 * a); b = abs(math.sin(a)) * 1.5
    sh = (43, 42 + b); hip = (41 - sw * 1.4, 60 + b)
    return spread(hip, sh, hold(i), hold(i + 4), (hip[0] - 9 - sw, hip[1] + 14), (hip[0] + 9 - sw, hip[1] + 12),
                  (sh[0] + 4, sh[1] - 3), hat, smile=True)

def sit(i, hat):
    """A break: sitting with his hands on his feet, breathing slowly, then nodding off."""
    f = Frame(); b = [0, 0, 1, 1, 1, 1, 0, 0][i]
    limb(f, short([(47, 52 + b), (56, 62), (50, 70)], 3), 4.6, 4, 2, FAR)
    torso(f, 38, 59 + b * .5)
    for hx, kx, fx, ramp, s in ((44, 55, 47, FAR, 1), (32, 21, 29, FUR, 4)):
        limb(f, [(hx, 70), (kx, 69), (fx, 74)], 4.6, 3, s, ramp, tuft=1, free=.2, gap=5); foot(f, fx, 75, SKIN)
    hand(f, 50, 71, SKIN)
    limb(f, short([(29, 53 + b), (21, 63), (30, 70)], 3), 5.2, 4.2, 0, FUR); hand(f, 30, 71, SKIN)
    head(f, 42, 46 + b, hat=hat, blink=i in (3, 4, 5))
    return f.a

def scratch(i, hat):
    """Sitting on the floor with his legs out to the sides, one hand by his foot, scratching his head with the other."""
    f = Frame(); b = [0, 0, 0, 0, 0, 0, 1, 1][i]; rub = [0, 1, 0, 1, 0, 1, 0, 0][i]
    torso(f, 39, 58 + b * .5)
    f.a[(f.a[..., 3] > 0) & (Y > 74)] = 0
    for hx, kx, ky, fx, ramp, s in ((47, 63, 65, 56, FAR, 1), (31, 14, 65, 21, FUR, 4)):  # knees wide apart
        limb(f, [(hx, 69), (kx, ky), (fx, 73)], 6, 3.6, s, ramp, tuft=1.4, free=.25, gap=5)
        m = blob(fx, 74, 5.2, 3.2) & (Y <= 77); f.part(m, 1 + (Y < 74), SKIN)
        for k in (-2, 0, 2): f.px(fx + k, 76, INK); f.px(fx + k, 77, INK)
    limb(f, short([(52, 55 + b), (70, 45 - rub), (56 - rub * 2, 31 - rub * 2)], 3), 6.2, 4.2, 2, FUR, tuft=1.9)
    head(f, 41, 45 + b, hat=hat, blink=i == 7, smile=True)
    limb(f, short([(29, 51 + b), (18, 60 + b * .5), (30, 71)], 3), 6.4, 4.6, 0, FUR, tuft=1.9); hand(f, 31, 72, SKIN)
    hx, hy = 53 - rub * 2, 30 - rub * 2
    f.part(blob(hx, hy, 4.2, 3.2), np.where(Y < hy - .5, 2, 1), SKIN)
    for k in (-1, 1): f.px(hx - 2, hy + k, INK); f.px(hx - 3, hy + k, INK)
    return f.a

ANIMS = {
    'idle': (8, 5, lambda i, h: standing([0, 0, 0, 1, 1, 1, 1, 0][i], hat=h, blink=i == 5)),
    'walk': (8, 9, walk), 'climb': (8, 8, climb), 'hang': (8, 4, hang), 'wave': (4, 7, wave), 'leap': (4, 9, leap),
    'run': (8, 14, run), 'swing': (8, 12, swing), 'dangle': (8, 6, dangle), 'sit': (8, 3, sit), 'scratch': (8, 5, scratch), 'across': (8, 5, across),
}

def portrait():
    """The Points Place profile picture: his face and hat in a circle."""
    R = 24; y, x = np.mgrid[0:2 * R, 0:2 * R] + .5; d = np.hypot(x - R, y - R)
    a = np.zeros((2 * R, 2 * R, 4), np.uint8)
    a[d <= R] = (*rgb('fbe3b0'), 255); a[(d <= R) & (y + x * .35 > 38)] = (*rgb('f8cf86'), 255)
    him = standing(smile=True)[7:7 + 2 * R, 17:17 + 2 * R]
    m = (him[..., 3] > 0) & (d <= R); a[m] = him[m]
    a[(d <= R) & (d > R - 1.6)] = (*INK, 255)
    return Image.fromarray(a).resize((480, 480), 0)

if __name__ == '__main__':
    out = sys.argv[1]
    portrait().save(f'{out}/dougy-portrait.png', optimize=True)
    for hat in (True, False):
        sheet = Image.new('RGBA', (N * 8, N * len(ANIMS)))
        meta = {'size': N, 'ground': GROUND, 'wall': WALL, 'step': STEP, 'runStep': RUN_STEP, 'anims': {}}
        for r, (name, (n, fps, fn)) in enumerate(ANIMS.items()):
            meta['anims'][name] = {'row': r, 'frames': n, 'fps': fps}
            for i in range(n): sheet.paste(Image.fromarray(fn(i, hat)), (i * N, r * N))
        sheet.save(f"{out}/dougy{'' if hat else '-no-hat'}.png", optimize=True)
    HAPPY = True
    sheet = Image.new('RGBA', (N * 8, N * len(ANIMS)))
    for r, (n, fps, fn) in enumerate(ANIMS.values()):
        for i in range(n): sheet.paste(Image.fromarray(fn(i, True)), (i * N, r * N))
    sheet.save(f'{out}/dougy-happy.png', optimize=True)
    json.dump(meta, open(f'{out}/dougy.json', 'w'))
