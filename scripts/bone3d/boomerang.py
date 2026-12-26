"""No.8, the boomerang bone, after the drawing the owner sent (2026-12-26): the curved bone between the cheek and the gill cover, narrow at the top, bent forwards at its lower end,
with fibres along it, a dark hollow on its rear edge and a ragged lower edge. The photo shows only a thin rim there, so its surface is painted here and build.py lays it on the skull as a bone of its own."""
import cv2, numpy as np
from scipy.interpolate import LinearNDInterpolator, CubicSpline

INNER = [(398, 414), (402, 445), (410, 485), (413, 525), (406, 560), (388, 588), (360, 606), (330, 614), (306, 612)]
OUTER = [(420, 410), (438, 437), (454, 472), (465, 515), (468, 560), (460, 602), (438, 640), (396, 664), (340, 664)]
curve = lambda p, n=160: CubicSpline(np.linspace(0, 1, len(p)), np.array(p, float))(np.linspace(0, 1, n))
A, B = curve(INNER), curve(OUTER)
rng = np.random.default_rng(8)
def ragged():
    """teeth on the lower edge, where the bone turns forwards"""
    s = np.linspace(0, 1, 160); k = np.clip((s - .74) / .1, 0, 1); saw = (s * 26) % 1; return 1 - k * saw * .20
OUT = A + (B - A) * ragged()[:, None]
OUTLINE = np.concatenate([A, OUT[::-1]])

def coords(W, H):
    """for every px: s = along the bone (0 top, 1 front end), w = across it (0 cheek, 1 gill cover)"""
    n = 24; s = np.repeat(np.linspace(0, 1, 160), n); w = np.tile(np.linspace(-.12, 1.12, n), 160); P = np.repeat(A, n, 0) + (np.repeat(B, n, 0) - np.repeat(A, n, 0)) * w[:, None]
    uu, vv = np.meshgrid(np.arange(W), np.arange(H)); q = np.zeros((H, W, 2), np.float32); box = np.s_[395:680, 290:485]
    q[box] = np.nan_to_num(LinearNDInterpolator(P, np.c_[s, w])(uu[box], vv[box]), nan=-1); return q[..., 0], q[..., 1]

def paint(rgb):
    H, W = rgb.shape[:2]; s, w = coords(W, H); m = np.zeros((H * 4, W * 4), np.uint8); cv2.fillPoly(m, [np.round((OUTLINE + .5) * 4).astype(np.int32)], 255); m = cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    def fibres(across, along, seed):  # noise that is long along the bone
        r = np.random.default_rng(seed).random((along + 2, across + 2)).astype(np.float32); x, y = w.clip(0, 1) * across, s.clip(0, 1) * along + .8 * w.clip(0, 1); return cv2.remap(r, x.astype(np.float32), y.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    # real bone: the fan of the gill cover, whose lines run out from one point, laid along the bone
    th = np.radians(84 - 40 * w.clip(-.1, 1.1)); r = 52 + 150 * s.clip(0, 1); own = cv2.remap(rgb, (443 + r * np.cos(th)).astype(np.float32), (428 + r * np.sin(th)).astype(np.float32), cv2.INTER_CUBIC).astype(np.float32)
    own = own + (own - cv2.GaussianBlur(own, (0, 0), 2.2)) * 1.3; c = own * np.array([.97, .95, .90], np.float32)
    # furrows along it: thin, dark, each only for a part of the way
    light = np.ones((H, W), np.float32); wob = .035 * (fibres(3, 7, 6) - .5)
    for n, at in enumerate(np.array([.10, .19, .27, .36, .43, .51, .58, .66, .74, .82, .90])):
        a, b = rng.uniform(-.1, .35), rng.uniform(.6, 1.1); k = st(a, a + .12, s) * (1 - st(b - .12, b, s)); d = np.abs(w + wob - at - .02 * np.sin(s * 5 + n)); light *= 1 - k * rng.uniform(.30, .62) * np.exp(-(d / .013) ** 2); light *= 1 + k * .10 * np.exp(-((d - .028) / .014) ** 2)
    hollow = st(.60, .70, w + .16 * (fibres(4, 60, 4) - .5)) * (1 - st(.90, .97, w)) * st(.12, .34, s) * (1 - st(.70, .88, s)); light *= 1 - .70 * hollow     # the dark band beside the gill cover, with a frayed edge
    tips = st(.50, .95, w) * st(.70, .82, s); light *= 1 - .62 * tips * st(.48, .60, fibres(3, 60, 5))                                                    # dark gaps between the teeth below
    light *= 1 - .50 * (1 - st(.0, .05, w)); light *= .86 + .14 * st(.0, .12, s); c = c * light.clip(.12, 1.15)[..., None] ** np.array([.95, 1.0, 1.10])
    shade = cv2.GaussianBlur(m, (0, 0), 4)[..., None] * .42  # and it throws a little shadow on what lies under it
    out = rgb * (1 - shade * (1 - m[..., None])); return (out * (1 - m[..., None]) + c * m[..., None]).clip(0, 255).astype(np.uint8)
