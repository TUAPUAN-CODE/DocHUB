"""No.3, the belly bones, after the photos of a real tuna skeleton (owner's request 2026-12-26): nine pairs of slender ribs from the sides of the back bone round the belly. The first ones are long
and steep, towards the tail they get shorter and sweep backwards. They are bent rods in space, not cut out of the picture: they pass behind the breast fin. Their surface is that of the ribs in the picture."""
import numpy as np
from scipy import ndimage as nd

# root on the back bone (u px of skeleton.webp), how far the tip lies behind and below it (px), how much it sweeps
RIBS = [(626, 58, 236, .05), (666, 74, 248, .12), (706, 96, 242, .22), (748, 116, 222, .34), (790, 128, 196, .48), (833, 134, 172, .62), (879, 134, 150, .76), (926, 130, 134, .88), (972, 122, 122, 1.0)]
THICK = [(0, 3.0), (.06, 4.5), (.25, 4.3), (.55, 3.1), (.85, 1.7), (.97, .8), (1, .35)]  # half its width, px
SIDES, STEPS = 9, 30

def strips(rib):
    """the middle line and half width of every rib in the picture, for its surface"""
    lab, n = nd.label(rib, np.ones((3, 3))); out = []
    for i in range(1, n + 1):
        y, x = np.nonzero(lab == i)
        if len(y) < 400: continue
        v = np.arange(y.min() + 7, y.max() - 14); mid = np.array([x[y == a].mean() for a in v]); wide = np.array([np.ptp(x[y == a]) + 1 for a in v]); t = np.gradient(nd.gaussian_filter1d(mid, 6))
        out.append((nd.gaussian_filter1d(mid, 4), v, t, wide * .5 / np.hypot(1, t)))
    return sorted(out, key=lambda s: s[0][0])

def ribs(ray, F, bot, K, rib):
    """points, triangles and picture places of all nine on the side that is stored; the other side is drawn mirrored"""
    skin = strips(rib); P, T, UV, lines, n = [], [], [], [], 0; s = np.linspace(0, 1, STEPS)
    for j, (u, du, dv, sweep) in enumerate(RIBS):
        a = np.array([u, bot(u) - 13.]); d = a + (du, dv); c = a + (du * (.50 - .24 * sweep), dv * (.50 + .16 * sweep)); q = s[:, None]
        p = (1 - q) ** 2 * a + 2 * q * (1 - q) * c + q * q * d; w = nd.map_coordinates(F, [p[:, 1], p[:, 0]], order=1)
        z = .10 + (np.minimum(w * .78, .62 - .02 * j) - .10).clip(.05) * np.sin(np.pi * np.clip(s * .74, 0, 1)) ** .85  # out over the belly, in again at the tip
        L = ray(p[:, 0], p[:, 1], z); t = np.gradient(L, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); out = np.cross(t, np.cross([0, 0, 1.], t)); out /= np.linalg.norm(out, axis=1, keepdims=True); side = np.cross(out, t)
        r = np.interp(s, *zip(*THICK)) * K * (1 - .025 * j); mid, v, sl, hw = skin[j % len(skin)]; k = s * (len(v) - 1); f = lambda x: np.interp(k, np.arange(len(v)), x)
        for i in range(SIDES):
            g = 2 * np.pi * i / SIDES; P.append(L + (np.cos(g) * out * .8 + np.sin(g) * side) * r[:, None]); x = np.sin(g) * .72 * f(hw); m = np.hypot(1, f(sl)); UV.append(np.c_[f(mid) - x / m, f(v) + x * f(sl) / m])
        ring = lambda i, e: n + (i % SIDES) * STEPS + e
        for i in range(SIDES):
            for e in range(STEPS - 1): T += [(ring(i, e), ring(i, e + 1), ring(i + 1, e)), (ring(i + 1, e), ring(i, e + 1), ring(i + 1, e + 1))]
        for e, turn in ((0, 1), (STEPS - 1, -1)):
            for i in range(1, SIDES - 1): T.append((ring(0, e), ring(i, e), ring(i + 1, e))[::turn])
        n += SIDES * STEPS; lines.append(L + out * r[:, None])
    return np.concatenate(P), np.array(T), np.concatenate(UV), lines
