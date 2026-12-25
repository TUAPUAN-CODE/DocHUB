"""
The land round the factory, painted by this script at three scales (docs/layout.md):
  land-a.webp  the neighbourhood, 3.1 x 2.0 km     land-b.webp  Songkhla, 24.5 x 15.9 km     land-c.webp  the region, 9000 x 9000 km     land.json  trees and houses near the factory
Roads, canal, woods and villages stand where the owner's maps show them, traced by hand as points; the picture itself is drawn here (no satellite photo is used).
Region: coastlines of Natural Earth (public domain, src/coast.json).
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

# ---------------------------------------------------------------- Songkhla
B = lambda ls: [[XB(p) for p in q] for q in ls]
SEA = [(1040, -40), (1080, 60), (1130, 110), (1165, 145), (1200, 220), (1260, 330), (1330, 430), (1400, 520), (1470, 610), (1540, 710), (1660, 850), (1700, -60), (1040, -60)]
LAKE = [(-60, 285), (30, 292), (70, 310), (100, 370), (170, 430), (200, 480), (300, 465), (470, 455), (620, 430), (690, 400), (715, 365), (765, 350), (790, 290), (880, 260), (930, 230), (948, 160), (930, 80), (915, -60), (-60, -60)]
ISLE = [[(585, 122), (612, 150), (620, 220), (650, 260), (698, 290), (690, 322), (620, 350), (570, 372), (510, 345), (500, 310), (545, 290), (560, 200)], [(622, -60), (640, 20), (700, 45), (750, 82), (800, 60), (862, 42), (850, -60)]]
CANAL = [[(705, 372), (728, 425), (700, 470), (690, 540), (695, 600), (704, 625), (735, 660)], [(704, 625), (670, 636), (640, 630), (605, 645)], [(0, 640), (60, 720), (125, 830), (110, 960), (130, 1080)]]
HILL = [[(950, 420), (1040, 400), (1130, 440), (1190, 560), (1215, 700), (1130, 790), (1010, 790), (965, 660), (900, 500)], [(1010, 880), (1200, 900), (1160, 1060), (1000, 1060)], [(560, 260), (600, 200), (620, 320), (560, 350)], [(300, 820), (440, 760), (470, 860), (360, 920)], [(1100, 170), (1130, 180), (1120, 240), (1095, 230)]]
CITY = [[(930, -20), (1060, 30), (1160, 170), (1110, 260), (960, 330), (935, 230)], [(850, 440), (960, 330), (1040, 270), (1060, 350), (900, 520)], [(740, 380), (850, 430), (850, 500), (760, 540), (720, 460)], [(790, 590), (850, 600), (800, 700), (760, 690)], [(640, 260), (700, 285), (690, 320), (640, 310)], [(400, 960), (500, 930), (500, 1040), (400, 1040)], [(1180, 330), (1300, 440), (1280, 470), (1180, 400)]]
MARSH = [[(155, 480), (340, 490), (345, 600), (250, 690), (160, 640), (120, 560)]]
ROADS_B = [[(1145, 150), (1100, 165), (1040, 290), (990, 350), (910, 430), (850, 497), (810, 600), (775, 700), (740, 770), (650, 860), (570, 930), (450, 990), (320, 1050)], [(665, -20), (645, 40), (600, 130), (615, 200), (650, 260), (700, 300), (740, 390), (850, 497), (900, 540), (915, 600), (975, 680), (985, 750), (1030, 820), (1100, 812), (1250, 840), (1262, 930), (1360, 1050)], [(850, 497), (750, 555), (510, 580), (480, 660), (440, 685), (370, 700), (290, 840), (230, 920), (150, 1050)], [(1095, 165), (1110, 250), (1170, 380), (1230, 530), (1235, 700), (1255, 840)]]
ROADS_B2 = [[(1130, 130), (1200, 250), (1330, 460), (1460, 640), (1600, 850)], [(745, 770), (760, 900), (770, 1050)], [(770, 755), (900, 790), (970, 830), (1020, 900), (1130, 980), (1300, 1020)], [(0, 560), (150, 490), (320, 490), (420, 500), (470, 590)], [(790, 300), (800, 380), (740, 440)], [(60, 640), (90, 720), (180, 850), (290, 850)], [(560, 700), (640, 760), (740, 770)], [(1235, 700), (1400, 690), (1500, 700)]]

def songkhla():
    m = Map(*XB((0, 1038)), *XB((1600, 0)), 4096); m.c = green(m, 260)
    f = fbm(m.w, m.h, 34, 3); g = (np.floor(m.gx / 17 + s_noise(m, 40) * 2) * 7 + np.floor(m.gy / 23 + s_noise(m, 60) * 2) * 13).astype(np.int64); r = np.random.default_rng(3).random(4096)[g % 4096].astype(np.float32)  # small plots of land
    m.c *= (.86 + .3 * r)[..., None]; m.put((r > .78) * np.clip(f * 2 - .5, 0, 1), (150, 132, 96), .6); m.put((r < .3) * 1., (62, 88, 46), .5)
    m.put(m.area(B(HILL), 260, 60), (38, 70, 34), .92); m.c *= (1 - .3 * m.area(B(HILL), 260, 60) * (fbm(m.w, m.h, 60) > .5))[..., None]; m.put(m.area(B(MARSH), 90, 25), (52, 62, 50), .8)
    k = m.area(B(CITY), 200, 70); d = fbm(m.w, m.h, 3, 2); m.put(k * np.clip(d * 1.6 - .2, 0, 1), (176, 168, 158), .9); m.put(k * (d < .38), (120, 98, 82), .7)
    sea = m.area(B([curve(SEA[:11], 5) + SEA[11:]]), 25); lake = m.area(B([curve(LAKE[:19], 5) + LAKE[19:]]), 40) * (1 - m.area(B([curve(q + q[:1], 5) for q in ISLE]), 40))
    shore = cv2.GaussianBlur(sea, (0, 0), 14) * (1 - sea); m.put(np.clip(shore * 3, 0, 1), (214, 200, 164), .9)
    t = np.clip(cv2.GaussianBlur(sea, (0, 0), 260) * 1.9 - .95, 0, 1); m.c = m.c * (1 - sea[..., None]) + mix((92, 146, 142), (44, 84, 138), t) * sea[..., None]
    w = fbm(m.w, m.h, 300, 4); m.c = m.c * (1 - lake[..., None]) + mix((92, 122, 108), (132, 146, 122), np.clip(w * 2.4 - .7, 0, 1)) * lake[..., None]
    m.put(m.lines(B([curve(q) for q in CANAL]), 90), (28, 50, 58)); m.put(m.lines(B([curve(q, 4) for q in ROADS_B2]), 13), (176, 172, 160), .9); m.put(m.lines(B([curve(q) for q in ROADS_B]), 40), (166, 166, 162)); return m
def s_noise(m, c): return fbm(m.w, m.h, c * 3, 2)

def region():
    F = 4.5e6; m = Map(185 - F, 33 - F, 185 + F, 33 + F, 3072); la, lo, k = math.radians(7.12067), 100.57209, 6378137 * math.cos(math.radians(7.12067)); y0 = math.log(math.tan(math.pi / 4 + la / 2))
    P = lambda r: [(185 + math.radians(r[i] - lo) * k, 33 + (math.log(math.tan(math.pi / 4 + math.radians(r[i + 1]) / 2)) - y0) * k) for i in range(0, len(r), 2)]
    land = np.zeros((m.h, m.w), np.uint8)
    for q in json.load(open(os.path.join(HERE, 'src/coast.json'))):
        cv2.fillPoly(land, [m.ip(P(q[0]))], 255, cv2.LINE_AA, 4)
        for h in q[1:]: cv2.fillPoly(land, [m.ip(P(h))], 0, cv2.LINE_AA, 4)
    L = land.astype(np.float32) / 255; shelf = np.clip(cv2.GaussianBlur(L, (0, 0), 70) * 2.6 + (fbm(m.w, m.h, 300) - .5) * 1.1 - .1, 0, 1); near = np.clip(cv2.GaussianBlur(L, (0, 0), 7) * 2, 0, 1)
    sea = mix((16, 42, 92), (52, 96, 150), shelf); sea = mix(sea, (84, 140, 172), near * .55) * (.9 + .2 * fbm(m.w, m.h, 40))[..., None]
    n, d = fbm(m.w, m.h, 200), fbm(m.w, m.h, 26, 5); lon = np.degrees((m.gx * m.m - F) / k) + lo; dry = np.clip((92 - lon) / 12, 0, 1) * .85 + np.clip((n - .5) * 2.5, 0, .5) * np.clip((lon - 97) / 3, 0, 1) * (m.gy < m.h * .47); north = np.clip((m.h * .22 - m.gy) / (m.h * .16), 0, 1)
    g = mix((40, 72, 38), (74, 100, 54), d); g = mix(g, (142, 126, 88), np.clip(dry + north * .6, 0, .9) * (.65 + .5 * d)); m.c = sea * (1 - L[..., None]) + g * (.8 + .4 * fbm(m.w, m.h, 12, 4))[..., None] * L[..., None]; return m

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
    print({k: len(v) for k, v in near.items()}); m.c *= (.95 + .1 * fbm(m.w, m.h, 4, 2))[..., None]; return m, near

if __name__ == '__main__':
    a, near = neighbourhood(); a.save('land-a.webp', 80); b = songkhla(); b.save('land-b.webp', 72); c = region(); c.save('land-c.webp', 76)
    r1 = lambda q: [round(v) for v in q]; json.dump({'a': r1(a.box), 'b': r1(b.box), 'c': r1(c.box), 'road': [[round(v, 1) for p in q for v in p] for q in (road407, road414)], **near}, open(os.path.join(OUT, 'land.json'), 'w'), separators=(',', ':')); print(os.path.getsize(os.path.join(OUT, 'land.json')) // 1024, 'kB')
    if len(sys.argv) > 1:
        for n, m in (('a', a), ('b', b), ('c', c)): cv2.imwrite(f'{sys.argv[1]}/land-{n}.jpg', cv2.resize(np.clip(m.c[..., ::-1], 0, 255).astype(np.uint8), (1500, round(1500 * m.h / m.w)), interpolation=cv2.INTER_AREA))
