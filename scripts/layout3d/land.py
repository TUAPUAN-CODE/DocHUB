"""
The land round the factory at seven scales (docs/layout.md), from free satellite pictures (src/sat/README.md: Sentinel-2 cloudless 2016 CC BY 4.0, NASA Blue Marble):
  land-a.webp the neighbourhood 3.1 km wide, -n the town round it 9.6 km, -b Songkhla 24.5 km, -k the lake and Hat Yai 110 km, -m the peninsula 600 km, -l 2400 km, -c the region 9000 km
  land.json    trees and houses near the factory
The satellite sees 10 m per pixel: for the neighbourhood its colours are laid over a drawing with sharp roads, roofs and trees, traced by hand as points from the owner's maps.
Coastlines: Natural Earth (public domain, src/coast.json).
  python3 scripts/layout3d/land.py            needs numpy, opencv-python
"""
import json, math, os, sys
import cv2, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../server/assets/layout3d'); rng = np.random.default_rng(7)
PLATE = (-23.9, -49.9, 216.9, 116.9)  # the factory's own ground (model metres), never painted over
KA, KB = 1.91, 15.3                    # metres per unit of the traced points, neighbourhood / Songkhla map
XA = lambda p: (185 + (p[0] - 874) * KA, 33 - (p[1] - 567) * KA)
XB = lambda p: (185 + (p[0] - 801) * KB, 33 - (p[1] - 577) * KB)

def fbm(w, h, cell, oct=5):
    o = np.zeros((h, w), np.float32); a = 1.; s = 0.
    for _ in range(oct):
        g = rng.random((max(2, int(h / cell) + 3), max(2, int(w / cell) + 3)), dtype=np.float32); o += a * cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC); s += a; a *= .5; cell = max(1.5, cell / 2)
    return np.clip(o / s, 0, 1)
class Map:
    """a picture of x0..x1, y0..y1 metres, m metres per pixel; paints polygons and lines given in metres"""
    def __init__(s, x0, y0, x1, y1, w):
        s.x0, s.y1, s.m = x0, y1, (x1 - x0) / w; s.w, s.h = w, round((y1 - y0) / s.m); s.box = (x0, y0, x1, y1); s.c = np.zeros((s.h, s.w, 3), np.float32)
        n = fbm(s.w, s.h, 26), fbm(s.w, s.h, 26); gy, gx = np.mgrid[0:s.h, 0:s.w].astype(np.float32); s.gx, s.gy, s.n = gx, gy, n
    def px(s, p): return ((p[0] - s.x0) / s.m, (s.y1 - p[1]) / s.m)
    def ip(s, ps): return np.array([[int(round(a * 16)) for a in s.px(p)] for p in ps], np.int32)
    def area(s, polys, rough=0., soft=0.):
        k = np.zeros((s.h, s.w), np.uint8)
        for q in polys: cv2.fillPoly(k, [s.ip(q)], 255, cv2.LINE_AA, 4)
        k = k.astype(np.float32) / 255
        if rough: r = rough / s.m; k = cv2.remap(k, s.gx + (s.n[0] - .5) * r * 4, s.gy + (s.n[1] - .5) * r * 4, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        if soft: k = cv2.GaussianBlur(k, (0, 0), soft / s.m)
        return k
    def lines(s, ls, width):
        k = np.zeros((s.h, s.w), np.uint8)
        for q in ls: cv2.polylines(k, [s.ip(q)], False, 255, max(1, int(round(width / s.m))), cv2.LINE_AA, 4)
        return k.astype(np.float32) / 255
    def put(s, k, col, a=1.): k = (k * a)[..., None]; s.c = s.c * (1 - k) + np.asarray(col, np.float32) * k
    def save(s, name, q): cv2.imwrite(os.path.join(OUT, name), np.clip(s.c[..., ::-1], 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q]); print(name, s.w, s.h, os.path.getsize(os.path.join(OUT, name)) // 1024, 'kB', [round(v) for v in s.box])
def curve(ps, n=6):
    p = np.array([ps[0]] + list(ps) + [ps[-1]], float); o = []
    for i in range(1, len(p) - 2):
        for t in np.linspace(0, 1, n, endpoint=False): o.append(tuple(.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t * t + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3)))
    return o + [tuple(p[-2])]
def mix(a, b, t): return np.asarray(a, np.float32) * (1 - t[..., None]) + np.asarray(b, np.float32) * t[..., None]
def green(m, big=90):
    n, f, d = fbm(m.w, m.h, big), fbm(m.w, m.h, 14), fbm(m.w, m.h, 5, 2); c = mix((70, 92, 48), (112, 122, 70), np.clip((n - .35) * 2.4, 0, 1)); c = mix(c, (146, 128, 88), np.clip((f * .5 + n * .5 - .56) * 5, 0, .75)); return c * (.86 + .28 * d)[..., None]

# ---------------------------------------------------------------- traced points (neighbourhood)
R407 = [(1290, -130), (1180, -40), (1062, 50), (1035, 130), (1012, 215), (985, 290), (960, 360), (938, 430), (915, 520), (905, 575), (893, 650), (876, 717), (862, 790), (845, 860), (830, 910), (812, 990), (796, 1060)]
R414 = [(-20, 479), (180, 462), (340, 448), (470, 432), (530, 408), (620, 355), (720, 297), (830, 232), (930, 170), (1010, 120), (1080, 65), (1150, 22), (1230, -30)]
R408 = [(1230, -80), (1300, -20), (1400, 60), (1500, 140), (1620, 228)]
MINOR = [[(290, 435), (300, 490), (310, 550), (200, 558), (198, 640), (215, 720), (245, 800), (248, 855)], [(55, 775), (100, 883), (250, 860), (400, 832), (520, 795), (640, 772)], [(350, 870), (352, 940), (500, 938), (640, 934), (830, 950)], [(385, 715), (400, 832)], [(440, 740), (462, 800)],
  [(660, 705), (760, 715), (870, 722), (990, 730), (1112, 745), (1150, 670), (1190, 690), (1140, 760), (1112, 745)], [(870, 770), (1000, 780)], [(640, 830), (750, 870)], [(495, 880), (700, 885), (830, 900), (1080, 905)], [(835, 860), (960, 872), (1090, 880)], [(910, 600), (1010, 605), (1130, 600)], [(915, 530), (1010, 525), (1095, 515)],
  [(1120, 300), (1105, 400), (1100, 500), (1122, 560), (1150, 640)], [(1040, 250), (1115, 290), (1230, 285), (1390, 300)], [(1250, 100), (1262, 190), (1300, 330), (1340, 430), (1300, 515), (1330, 590), (1390, 660), (1430, 760), (1455, 870), (1455, 1060)], [(1610, 100), (1500, 220), (1400, 340), (1340, 430), (1400, 500), (1480, 580), (1520, 640), (1620, 700)],
  [(560, 60), (600, 130), (640, 250), (680, 350), (705, 420)], [(520, -10), (545, 100), (600, 150), (620, 240)], [(770, -10), (800, 70), (850, 150), (940, 110)], [(200, 90), (200, 190), (330, 195)], [(340, -5), (200, 85), (110, 125), (40, 180), (30, 240), (85, 360), (95, 440)], [(860, 470), (880, 440), (940, 430)], [(1040, 200), (1130, 180), (1260, 190), (1400, 200), (1500, 220)], [(1130, 40), (1150, 180), (1160, 285)], [(1330, 30), (1320, 110), (1330, 200), (1360, 300)],
  [(1010, 870), (1000, 960), (1020, 1050)], [(930, 870), (925, 960), (930, 1050)], [(815, 990), (960, 1000), (1060, 1010)], [(1080, 785), (1040, 860), (1020, 905)], [(1480, 130), (1540, 230), (1620, 290)], [(1360, 785), (1420, 850), (1455, 862)]]
RIVER = [[(-30, 455), (55, 480), (62, 520), (50, 560), (25, 620), (12, 680), (15, 750), (30, 830), (50, 890), (90, 920), (130, 940), (180, 945), (245, 975), (230, 1010), (200, 1070), (-60, 1070), (-60, 455)], [(150, -40), (135, 0), (112, 60), (75, 130), (40, 178), (15, 187), (-40, 187), (-40, -40)], [(-40, 170), (20, 180), (22, 300), (30, 440), (55, 485), (-40, 490)]]
WOOD = [[(60, 500), (300, 470), (470, 455), (560, 500), (640, 560), (690, 640), (640, 668), (460, 700), (450, 760), (400, 810), (240, 850), (120, 790), (40, 740), (30, 660), (60, 580)], [(330, 60), (500, 60), (480, 230), (330, 200)], [(1130, 470), (1290, 420), (1310, 560), (1420, 700), (1450, 860), (1440, 1060), (1090, 1060), (1100, 830), (1200, 720), (1240, 600), (1150, 560)], [(1350, 450), (1480, 470), (1620, 560), (1620, 1060), (1465, 1060), (1460, 840), (1400, 640), (1320, 540)], [(800, 310), (930, 330), (900, 420), (810, 470), (790, 390)], [(1500, 240), (1620, 320), (1620, 500), (1440, 440)], [(500, 860), (620, 840), (760, 900), (640, 930), (520, 925)], [(230, 880), (350, 880), (350, 1000), (420, 1060), (260, 1060)], [(330, -20), (520, -20), (500, 50), (400, 60)]]
TOWN = [[(1040, 90), (1150, 40), (1400, 90), (1560, 200), (1600, 330), (1430, 400), (1330, 400), (1240, 330), (1130, 310), (1005, 310)], [(850, 850), (1090, 870), (1070, 1060), (780, 1060)], [(925, 330), (1100, 330), (1090, 520), (925, 560)], [(885, 740), (1070, 770), (1040, 830), (865, 840)], [(540, -20), (690, 240), (690, 400), (650, 340), (600, 250), (520, 60)], [(700, -20), (1040, -20), (960, 110), (840, 160), (740, 150)], [(1420, -40), (1620, -40), (1620, 170), (1500, 110)], [(120, 0), (330, -20), (230, 80), (130, 110)], [(740, 330), (810, 380), (800, 470), (720, 460)], [(480, 960), (780, 960), (780, 1060), (480, 1060)], [(925, 620), (1010, 620), (1010, 690), (905, 700)]]
SAND = [[(460, 700), (655, 655), (655, 735), (560, 752), (470, 725)], [(150, 270), (325, 275), (325, 395), (180, 380)], [(740, 175), (790, 170), (800, 215), (760, 245)], [(890, 680), (1100, 700), (1220, 610), (1190, 605), (1080, 670), (900, 662)], [(1110, 740), (1150, 678), (1185, 692), (1140, 752)], [(560, 460), (690, 480), (670, 540), (580, 560)], [(390, 330), (450, 330), (440, 385), (390, 390)], [(30, 830), (90, 840), (95, 905), (50, 885)]]
FARM = [[(1230, 900), (1440, 870), (1450, 960), (1240, 985)], [(655, 765), (790, 755), (795, 815), (660, 825)], [(40, 660), (150, 665), (190, 760), (60, 770)], [(270, 770), (330, 770), (330, 850), (280, 850)], [(490, 260), (640, 260), (600, 330), (530, 390), (470, 400)], [(1200, 760), (1330, 790), (1330, 880), (1210, 870)]]
POND = [[(478, 732), (525, 728), (526, 756), (480, 760)], [(350, 512), (372, 510), (374, 528), (352, 530)], [(818, 148), (845, 146), (848, 168), (820, 170)]]
# large roofs: x, y, w, h, turn (degrees), colour (0 white, 1 grey violet, 2 blue)
ROOF = [(715, 530, 70, 60, 20, 1), (755, 575, 55, 50, 20, 1), (715, 588, 52, 34, 20, 1), (822, 505, 26, 62, 32, 0), (730, 650, 130, 20, 4, 1), (1070, 589, 118, 22, 3, 1), (263, 582, 42, 17, 2, 0), (307, 582, 18, 20, 2, 2), (640, 185, 24, 40, 28, 0), (735, 140, 60, 16, 30, 0), (745, 520, 14, 14, 0, 0), (760, 390, 16, 50, 5, 0), (790, 425, 14, 45, 5, 0), (500, 865, 24, 26, 0, 0), (900, 830, 46, 18, 8, 1), (150, 240, 220, 8, -3, 0), (150, 256, 200, 8, -3, 0), (890, 62, 26, 44, 30, 0), (980, 440, 26, 16, 10, 0), (1008, 560, 60, 10, 4, 0), (545, 465, 24, 16, 5, 0), (375, 380, 30, 14, 20, 0)]
A = lambda ls: [[XA(p) for p in q] for q in ls]
road407, road414, road408 = [curve([XA(p) for p in q]) for q in (R407, R414, R408)]; minor = [curve([XA(p) for p in q], 4) for q in MINOR]
gate = [[(216, 60), (246, 60)], [(216, 10), (240, 10)]]  # from the factory's own road to Kanjanavanich Road

# ---------------------------------------------------------------- satellite pictures
CROP = {'a': (156, 1371), 'b': (156, 1371)}  # the other pictures are cut already
def photo(k, rows, cols):
    """the pictures of one map put together, RGB 0..255"""
    x0, x1 = CROP.get(k, (0, 1520)); r = [np.hstack([cv2.imread(os.path.join(HERE, f'src/sat/{k}{j}{i}.jpg'))[:789, x0:x1, ::-1] for i in range(cols)]) for j in range(rows)]; c = np.vstack(r)
    if k not in CROP:  # the outermost pixels of a screenshot are mixed with its frame
        for j in range(rows): a, b = j * 784, j * 784 + 783; c[a:a + 2] = c[a + 2]; c[b - 1:b + 1] = c[b - 2]
        for i in range(cols): a, b = i * 1520, i * 1520 + 1519; c[:, a:a + 2] = c[:, a + 2:a + 3]; c[:, b - 1:b + 1] = c[:, b - 2:b - 1]
    return c.astype(np.float32)
def tone(c, gamma, sat=1., gain=1.):
    c = 255 * (np.clip(c, 0, 255) / 255) ** gamma * gain; g = c.mean(2, keepdims=True); return g + (c - g) * sat
def water(c, soft): r, g, b = c[..., 0], c[..., 1], c[..., 2]; k = ((np.minimum(g, b) > r + 14) & (b > g * .82)).astype(np.float32); return np.clip(cv2.GaussianBlur(cv2.morphologyEx(k, cv2.MORPH_OPEN, np.ones((5, 5))), (0, 0), soft) * 1.6 - .3, 0, 1)[..., None]
def picture(box, c, w):
    m = Map.__new__(Map); m.x0, m.y1, m.m, m.box = box[0], box[3], (box[2] - box[0]) / w, box; m.w, m.h = w, round((box[3] - box[1]) / m.m); m.c = cv2.resize(c, (w, m.h), interpolation=cv2.INTER_CUBIC); m.gy, m.gx = np.mgrid[0:m.h, 0:m.w].astype(np.float32); return m
def coast(m, soft):
    """1 on land, fading out over the sea within soft metres"""
    la, lo, k = math.radians(7.12067), 100.57209, 6378137 * math.cos(math.radians(7.12067)); y0 = math.log(math.tan(math.pi / 4 + la / 2)); P = lambda r: [(185 + math.radians(r[i] - lo) * k, 33 + (math.log(math.tan(math.pi / 4 + math.radians(r[i + 1]) / 2)) - y0) * k) for i in range(0, len(r), 2)]
    land = np.zeros((m.h, m.w), np.uint8); clip = lambda ps: np.clip(np.array([m.px(p) for p in ps]) * 16, -4e5, 4e5).astype(np.int32)
    for q in json.load(open(os.path.join(HERE, 'src/coast.json'))): cv2.fillPoly(land, [clip(P(q[0]))], 255, cv2.LINE_AA, 4)
    d = cv2.distanceTransform((land < 128).astype(np.uint8), cv2.DIST_L2, 5) * m.m; t = np.clip(1 - d / soft, 0, 1); return (t * t * (3 - 2 * t))[..., None]
def sharp(c, s, k): return c + (c - cv2.GaussianBlur(c, (0, 0), s)) * k

def cut(m, box, w, h):
    """a rectangle of a map in w x h pixels"""
    k = m.m; u, v = (box[0] - m.x0) / k, (m.y1 - box[3]) / k; su, sv = w * k / (box[2] - box[0]), h * k / (box[3] - box[1]); return cv2.warpAffine(m.c, np.array([[su, 0, (.5 - u) * su - .5], [0, sv, (.5 - v) * sv - .5]], np.float32), (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
def level(k, hw, rows): hh = hw * rows * 784 / 3040; return (185 - hw, 33 - hh, 185 + hw, 33 + hh)
def marble(k, hw, rows):
    c = tone(photo(k, rows, 2), .72, .92, 1.04); c = c + np.array([10, 12, 16], np.float32) * (1 - c.mean(2, keepdims=True) / 255); return picture(level(k, hw, rows), sharp(c, 1.1, .45), 3040)
def calm(c, soft):
    """water without the patches where two satellite pictures meet"""
    k = water(c, 2.); s = cv2.GaussianBlur(cv2.medianBlur(np.clip(c, 0, 255).astype(np.uint8), 31).astype(np.float32), (0, 0), soft); return k, s
def sentinel(k, hw, out, fade, match):
    """a Sentinel map; far from the coast it is the sea of the larger map, and towards its edge the land takes the colours of that map"""
    c = tone(photo(k, 3, 2), .74, .95, 1.04); w, s = calm(c, 12); c = sharp(c, 1.1, .55); c = c * (1 - w * .85) + s * w * .85; m = picture(level(k, hw, 3), c, 3040); big = cut(out, m.box, m.w, m.h); land = coast(m, m.m * 6)
    q = lambda c: cv2.resize(cv2.GaussianBlur(cv2.resize(c * land, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), (0, 0), 11) / np.maximum(.05, cv2.GaussianBlur(cv2.resize(land, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), (0, 0), 11))[..., None], (m.w, m.h))
    if match: r = np.maximum(np.abs(m.gx / m.w - .5), np.abs(m.gy / m.h - .5))[..., None] * 2; e = np.clip((r - .3) / .55, 0, 1); m.c = m.c * (1 + (np.clip(q(big) / np.maximum(20, q(m.c)), .5, 1.8) - 1) * e * land)
    f = coast(m, fade); m.c = m.c * f + cv2.GaussianBlur(big, (0, 0), 3) * (1 - f); return m
def songkhla():
    c = tone(photo('b', 2, 2), .74, .90, 1.05); k, s = calm(c, 9); c = sharp(c, 1.2, .7); c = c * (1 - k * .85) + s * k * .85; return picture((*XB((0, 1038)), *XB((1600, 0))), c, 3888)
def town(b):
    """9.6 x 6.2 km round the factory at 2.4 m: the satellite picture with crowns of trees, roofs and furrows where its colours show woods, villages and fields (single ones are not surveyed)"""
    box = (185 - 4800, 33 - 3112, 185 + 4800, 33 + 3112); w, h = 4000, 2593; c = cut(b, box, w, h); c = sharp(c, 3.2, .8); m = picture(box, c, w); s = cv2.GaussianBlur(c, (0, 0), 5); R, G, B = s[..., 0], s[..., 1], s[..., 2]; l = s.mean(2)
    wet = cv2.GaussianBlur(water(c, 3.)[..., 0], (0, 0), 2); wood = np.clip((G - R) / 16, 0, 1) * np.clip((118 - l) / 40, 0, 1) * (1 - wet); built = np.clip((l - 96) / 45, 0, 1) * np.clip(1.15 - np.abs(R - B - 14) / 42, 0, 1) * np.clip((R - G + 16) / 12, 0, 1) * (1 - wet); field = np.clip(1 - wood - built, 0, 1) * (1 - wet)
    n = np.zeros((h, w), np.float32); r = np.random.default_rng(3)  # crowns, lit from the upper left
    for size, count, power in ((3.4, 420000, 1.), (2.2, 520000, .8)):
        X, Y = (r.random(count) * w).astype(int), (r.random(count) * h).astype(int); k = np.zeros((h, w), np.float32); np.add.at(k, (Y, X), .6 + r.random(count)); n += power * cv2.GaussianBlur(k, (0, 0), size / 2) * size * size
    n = (n - n.mean()) / n.std(); light = n - cv2.warpAffine(n, np.float32([[1, 0, 1.3], [0, 1, 1.3]]), (w, h)); m.c *= (1 + wood * np.clip(n * .10 + light * .16, -.34, .4) + field * np.clip(n * .05 + light * .04, -.2, .2))[..., None]
    PAL = [(172, 98, 72), (150, 84, 66), (206, 200, 192), (170, 166, 162), (126, 118, 112), (120, 142, 168), (186, 128, 92), (226, 226, 224)]
    X, Y = r.random(60000) * w, r.random(60000) * h; used = np.zeros((h, w), np.uint8)
    for x, y in zip(X, Y):  # roofs
        i, j = int(x), int(y)
        if r.random() > built[j, i] * 1.25 or used[j, i]: continue
        big = 1 if r.random() < .93 else 2.6; a, W, D = (np.floor(x / 160) * 37 + np.floor(y / 130) * 17) % 7 * .22 + (r.random() < .5) * math.pi / 2, (3.2 + r.random() * 2.6) * big, (2.6 + r.random() * 1.6) * big; u, v = math.cos(a), math.sin(a); q = np.array([(x + p * u - o * v, y + p * v + o * u) for p, o in ((-W / 2, -D / 2), (W / 2, -D / 2), (W / 2, D / 2), (-W / 2, D / 2))]); g = .72 + .42 * min(1.2, l[j, i] / 140); col = [float(min(250, z * g)) for z in PAL[int(r.integers(len(PAL)))]]; P = lambda q: np.int32(np.round(q * 16))
        cv2.fillConvexPoly(m.c, P(q + (1.2, 1.2)), [z * .42 for z in s[j, i].tolist()], cv2.LINE_AA, 4); cv2.fillConvexPoly(m.c, P(q), col, cv2.LINE_AA, 4); cv2.fillConvexPoly(m.c, P(np.array([q[0], q[1], (q[1] + q[2]) / 2, (q[0] + q[3]) / 2])), [min(255, z * 1.13) for z in col], cv2.LINE_AA, 4); cv2.fillConvexPoly(used, np.int32(np.round((q - (x, y)) * 1.5 + (x, y))), 1)
    return m
def blend(a, n):
    """away from the factory the neighbourhood takes the colours of the town map, so that no frame is seen round it"""
    f = lambda c: cv2.resize(cv2.GaussianBlur(cv2.resize(c, None, fx=.125, fy=.125, interpolation=cv2.INTER_AREA), (0, 0), 9), (a.w, a.h)); q = np.clip(f(cut(n, a.box, a.w, a.h)) / np.maximum(12, f(a.c)), .5, 1.7)
    X, Y = a.x0 + a.gx * a.m, a.y1 - a.gy * a.m; o = np.hypot(np.maximum(0, np.maximum(PLATE[0] - X, X - PLATE[2])), np.maximum(0, np.maximum(PLATE[1] - Y, Y - PLATE[3]))); a.c *= 1 + (q - 1) * (np.clip((o - 250) / 450, 0, 1) * .92)[..., None]
def s_noise(m, c): return fbm(m.w, m.h, c * 3, 2)

# ---------------------------------------------------------------- the neighbourhood
def neighbourhood():
    m = Map(*XA((0, 1038)), *XA((1600, 0)), 3072); near = {'tree': [], 'house': [], 'hall': []}; m.c = green(m, 170)
    plots = (np.floor(m.gx / 90 + s_noise(m, 60) * 1.6) * 7 + np.floor(m.gy / 70 + s_noise(m, 70) * 1.6) * 13).astype(np.int64); r = np.random.default_rng(5).random(4096)[plots % 4096].astype(np.float32); m.c *= (.88 + .24 * r)[..., None]; m.put((r > .8) * 1., (140, 124, 86), .4)
    wood, town, river = m.area(A(WOOD), 9), m.area(A(TOWN), 8), m.area(A([curve(q + q[:1], 5) for q in RIVER]), 3); m.put(wood, (40, 62, 34), .95); m.put(town, (150, 138, 118), .62)
    farm = m.area(A(FARM), 5); m.put(farm, (150, 118, 88), .9); m.put(farm * (np.sin(m.gy * 1.1 + m.gx * .25) > .5), (112, 100, 66), .5)
    sand = m.area(A(SAND), 5); m.put(sand, (214, 194, 150)); m.c *= (1 - .12 * sand * fbm(m.w, m.h, 20))[..., None]; m.put(m.area(A(POND), 2), (92, 128, 104))
    bank = np.clip(cv2.GaussianBlur(river, (0, 0), 5) * 2, 0, 1); m.put(bank, (62, 70, 44), .8); m.c = m.c * (1 - river[..., None]) + mix((20, 40, 50), (34, 60, 66), fbm(m.w, m.h, 120)) * river[..., None]
    halls = [(*XA((x, y)), w * KA, h * KA, -math.radians(a), c) for x, y, w, h, a, c in ROOF]
    # roads
    big = [road407, road414, road408]; m.put(m.lines(big, 46), (150, 140, 116)); m.put(m.lines(minor, 9), (134, 124, 100), .7); m.put(m.lines(minor, 5.6), (150, 148, 142)); m.put(m.lines(gate, 13), (150, 146, 134))
    m.put(m.lines(big, 34), (112, 113, 115)); m.put(m.lines(gate, 9), (112, 113, 115)); m.put(m.lines([road407, road414], 3.2), (92, 110, 66))
    for q in (road407, road414, road408):
        for off in (-8.5, 8.5):
            for i in range(len(q) - 1):
                (ax, ay), (bx, by) = q[i], q[i + 1]; l = math.hypot(bx - ax, by - ay); u, v = (bx - ax) / l, (by - ay) / l
                for t in np.arange(0, l, 12): cv2.line(m.c, *[tuple(int(round(a * 16)) for a in m.px((ax + u * t1 - v * off, ay + v * t1 + u * off))) for t1 in (t, t + 5)], (205, 205, 200), 1, cv2.LINE_AA, 4)
    road = np.maximum(m.lines(big, 52), np.maximum(m.lines(minor, 13), m.lines(gate, 18))); at = lambda k, x, y: k[min(m.h - 1, max(0, int((m.y1 - y) / m.m))), min(m.w - 1, max(0, int((x - m.x0) / m.m)))]
    plate = lambda x, y, r: PLATE[0] - r < x < PLATE[2] + r and PLATE[1] - r < y < PLATE[3] + r
    away = lambda x, y: math.hypot(max(PLATE[0] - x, 0, x - PLATE[2]), max(PLATE[1] - y, 0, y - PLATE[3])); used = np.zeros((m.h, m.w), np.uint8)
    def box(x, y, w, d, a, col, h, group, code):
        q = np.array([[w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2], [w / 2, -d / 2]]); c, s = math.cos(a), math.sin(a); q = [(x + u * c - v * s, y + u * s + v * c) for u, v in q]; cv2.fillPoly(used, [m.ip(q)], 255, 8, 4)
        if away(x, y) < 420: near[group].append([round(x, 1), round(y, 1), round(w, 1), round(d, 1), round(a, 2), round(h, 1), code]); return
        cv2.fillConvexPoly(m.c, m.ip([(u + h * .6, v + h * .35) for u, v in q]), (52, 56, 44), cv2.LINE_AA, 4); cv2.fillConvexPoly(m.c, m.ip(q), col, cv2.LINE_AA, 4); mid = [((q[0][0] + q[3][0]) / 2, (q[0][1] + q[3][1]) / 2), ((q[1][0] + q[2][0]) / 2, (q[1][1] + q[2][1]) / 2)]; cv2.fillConvexPoly(m.c, m.ip([q[0], q[1], mid[1], mid[0]]), [min(255, v * 1.14) for v in col], cv2.LINE_AA, 4)
    for x, y, w, d, a, c in halls:
        if plate(x, y, max(w, d) * .45 + 8): continue
        box(x, y, w, d, a, [(222, 224, 226), (160, 156, 172), (112, 146, 186)][c], 9, 'hall', c)
    ROOFS = [(172, 98, 72), (150, 84, 66), (196, 190, 182), (164, 160, 156), (126, 118, 112), (120, 142, 168), (186, 128, 92)]
    lots = [(q, 13, 9) for q in minor] + [(road407, 32, 13), (road414, 32, 14), (road408, 32, 12)]
    for q, off, size in lots:  # houses along the roads
        for i in range(len(q) - 1):
            (ax, ay), (bx, by) = q[i], q[i + 1]; l = math.hypot(bx - ax, by - ay) + 1e-6; u, v = (bx - ax) / l, (by - ay) / l
            for t in np.arange(rng.random() * 9, l, 15 if size < 10 else 19):
                for sd in (-1, 1):
                    for row in range(3):
                        w, d = size * (.8 + rng.random() * .7), size * (.7 + rng.random() * .5); o = off + d / 2 + row * 19 + rng.random() * 4; x, y = ax + u * t - v * o * sd, ay + v * t + u * o * sd; dense = at(town, x, y)
                        if rng.random() > (.86 if dense > .4 else .24 if row == 0 else .04) or at(road, x, y) > .1 or at(river, x, y) > .02 or at(sand, x, y) > .3 or at(farm, x, y) > .3 or at(wood, x, y) > .5 or at(used, x, y) or plate(x, y, 14): continue
                        k = int(rng.integers(len(ROOFS))); box(x, y, w, d, math.atan2(v, u) + rng.normal() * .04, ROOFS[k], 3.6 + rng.random() * 3, 'house', k)
    for _ in range(9000):  # the villages behind them
        x, y = m.box[0] + rng.random() * (m.box[2] - m.box[0]), m.box[1] + rng.random() * (m.box[3] - m.box[1])
        if at(town, x, y) < .5 or at(road, x, y) > .05 or at(river, x, y) > .02 or at(used, x + 7, y) or at(used, x - 7, y) or at(used, x, y + 7) or at(used, x, y - 7) or at(used, x, y) or plate(x, y, 14): continue
        k = int(rng.integers(len(ROOFS))); box(x, y, 9 + rng.random() * 7, 8 + rng.random() * 5, rng.random() * 1.2 - .3, ROOFS[k], 3.6 + rng.random() * 3, 'house', k)
    used = cv2.dilate(used, np.ones((5, 5), np.uint8)); blobs = []
    def tree(x, y, r):
        if at(road, x, y) > .1 or at(river, x, y) > .1 or at(sand, x, y) > .35 or at(used, x, y) or plate(x, y, r + 6): return
        if away(x, y) < 300: near['tree'].append([round(x, 1), round(y, 1), round(r * 2, 1)])
        else: blobs.append((y, x, r))
    s = 7.2  # canopy of the woods
    for gy in np.arange(m.box[1], m.box[3], s):
        for gx in np.arange(m.box[0], m.box[2], s):
            x, y = gx + rng.random() * s, gy + rng.random() * s; w = at(wood, x, y); p = .93 if w > .5 else .16 if at(farm, x, y) < .3 else .05
            if w > .5 and away(x, y) < 300: p = .52
            if rng.random() < p: tree(x, y, 2.8 + rng.random() * 2.8)
    for y, x, r in sorted(blobs, reverse=True):
        q = tuple(int(round(a * 16)) for a in m.px((x, y))); R = int(r / m.m * 16); g = .75 + rng.random() * .5; cv2.circle(m.c, (q[0] + int(R * .6), q[1] - int(R * .4)), R, (24, 38, 22), -1, cv2.LINE_AA, 4); cv2.circle(m.c, q, R, (50 * g, 80 * g, 40 * g), -1, cv2.LINE_AA, 4); cv2.circle(m.c, (q[0] - int(R * .25), q[1] + int(R * .2)), int(R * .55), (72 * g, 106 * g, 54 * g), -1, cv2.LINE_AA, 4)
    for q in near['tree']: p = tuple(int(round(a * 16)) for a in m.px((q[0] + 1.6, q[1] + .9))); cv2.circle(m.c, p, int(q[2] * .62 / m.m * 16), (44, 58, 34), -1, cv2.LINE_AA, 4)  # their shade
    # the colours of the satellite picture over the drawing: large areas follow the real ones, edges and details stay sharp
    real = cv2.resize(tone(photo('a', 1, 1), .74, .90, 1.05), (m.w, m.h), interpolation=cv2.INTER_CUBIC); g = lambda c: cv2.GaussianBlur(c, (0, 0), 13 / m.m); lum = lambda c: c.mean(2, keepdims=True); R, P = g(real), g(m.c); q = np.clip(lum(R) / np.maximum(12, lum(P)), .55, 1.7) ** .6
    w = (1 - .85 * np.maximum(cv2.GaussianBlur(sand, (0, 0), 4), river))[..., None]; X, Y = m.x0 + m.gx * m.m, m.y1 - m.gy * m.m; o = np.hypot(np.maximum(0, np.maximum(PLATE[0] - X, X - PLATE[2])), np.maximum(0, np.maximum(PLATE[1] - Y, Y - PLATE[3]))); w = w * np.clip((o - 130) / 260, 0, 1)[..., None]  # the roofs of the real factory do not colour the lawn round the model
    m.c = m.c * (1 - w) + (m.c * q + (R - P * q) * .5) * w; l = lum(m.c); m.c = l + (m.c - l) * .84
    print({k: len(v) for k, v in near.items()}); m.c *= (.95 + .1 * fbm(m.w, m.h, 4, 2))[..., None]; return m, near

if __name__ == '__main__':
    c = marble('c', 4.5e6, 3); l = marble('l', 1.2e6, 2); m = sentinel('m', 3e5, l, 17000, True); k = sentinel('k', 55000, m, 14000, False); b = songkhla(); n = town(b); a, near = neighbourhood(); blend(a, n); maps = dict(a=a, n=n, b=b, k=k, m=m, l=l, c=c)
    for q, v in maps.items(): v.save(f'land-{q}.webp', 82 if q == 'a' else 80)
    json.dump({**{q: [round(z) for z in v.box] for q, v in maps.items()}, 'road': [[round(v, 1) for p in q for v in p] for q in (road407, road414)], **near}, open(os.path.join(OUT, 'land.json'), 'w'), separators=(',', ':')); print(os.path.getsize(os.path.join(OUT, 'land.json')) // 1024, 'kB')
    if len(sys.argv) > 1:
        for n, q in maps.items(): cv2.imwrite(f'{sys.argv[1]}/land-{n}.jpg', cv2.resize(np.clip(q.c[..., ::-1], 0, 255).astype(np.uint8), (1200, round(1200 * q.h / q.w)), interpolation=cv2.INTER_AREA))
