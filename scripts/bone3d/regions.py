"""The skeleton picture cut into its bones: which px belongs to which piece. Coordinates are px of skeleton.webp."""
import cv2, numpy as np
from scipy import ndimage as nd
from boomerang import OUTLINE

W, H = 1774, 887
# piece: number in the label map, part of the form (0 = not counted)
PIECES = {'head': (1, 0), 'boom': (2, 8), 'cheek': (3, 5), 'girdle': (4, 0), 'pect': (5, 0), 'pelv': (6, 0), 'pre': (7, 0), 'rib': (8, 3), 'up': (9, 1), 'spine': (10, 10), 'low': (11, 2),
          'd1': (12, 9), 'd2': (13, 0), 'd2base': (14, 4), 'chain': (15, 6), 'anal': (16, 0), 'tail': (17, 0), 'tailbase': (18, 7), 'veil': (19, 9)}
ID = {k: v[0] for k, v in PIECES.items()}
PART = {v[0]: v[1] for v in PIECES.values()}

# upper and lower edge of the back bone, with the arches and knobs of its vertebrae: only what stands out beyond them is a spine
TOP = [(560, 421), (600, 419), (700, 419), (800, 423), (850, 427), (900, 431), (1000, 439), (1100, 447), (1200, 457), (1300, 464), (1400, 469), (1520, 474)]
BOT = [(560, 476), (640, 472), (750, 475), (850, 480), (950, 489), (1000, 496), (1100, 506), (1200, 509), (1300, 511), (1400, 510), (1520, 509)]
top = lambda u: np.interp(u, *zip(*TOP))
bot = lambda u: np.interp(u, *zip(*BOT))
HEAD = [(0, 300), (437, 318), (424, 336), (430, 352), (458, 368), (492, 391), (512, 407), (540, 417), (562, 430), (582, 452), (596, 480), (613, 512), (628, 548), (664, 583), (650, 600), (674, 622), (662, 640), (715, 722), (640, 722), (575, 645), (505, 690), (437, 714), (330, 712), (0, 640)]
GIRDLE = [(628, 548), (664, 583), (650, 600), (674, 622), (662, 640), (715, 722), (640, 722), (572, 640), (592, 625), (597, 600), (603, 572), (612, 552)]
PECT = [(664, 580), (650, 600), (674, 622), (662, 640), (760, 705), (852, 660), (852, 620), (815, 610), (760, 598), (690, 587)]
PELV = [(430, 714), (437, 712), (505, 690), (530, 690), (900, 760), (900, 887), (400, 887)]
CHEEK = [(428, 412), (470, 440), (540, 460), (568, 490), (583, 520), (611, 545), (604, 565), (560, 610), (520, 650), (470, 662), (432, 660), (447, 625), (461, 590), (464, 545), (458, 490), (445, 450), (425, 425)]
PRE = [(437, 270), (587, 270), (587, 312), (580, 330), (575, 440), (562, 430), (540, 417), (512, 407), (492, 391), (458, 368), (430, 352), (424, 336), (437, 318)]
D1 = [(588, 60), (780, 60), (985, 215), (985, 238), (975, 250), (955, 262), (940, 272), (900, 270), (850, 280), (800, 290), (750, 299), (700, 304), (640, 307), (588, 312)]
D2 = [(985, 238), (960, 215), (1100, 60), (1200, 60), (1200, 120), (1095, 236), (1075, 250), (1040, 249), (985, 247), (975, 250)]
D2BASE = [(975, 250), (985, 247), (1040, 249), (1075, 250), (1064, 278), (1040, 306), (1000, 322), (962, 316), (945, 303), (943, 280), (940, 272), (955, 262)]
ANAL = [(1143, 594), (1160, 592), (1190, 588), (1230, 582), (1275, 578), (1340, 552), (1430, 528), (1440, 540), (1375, 600), (1375, 820), (1140, 820)]
TAIL = [(1508, 400), (1774, 200), (1774, 800), (1508, 540)]
TAILBASE = [(1508, 440), (1538, 428), (1566, 440), (1588, 470), (1592, 500), (1580, 530), (1553, 547), (1508, 512)]
# the outline of the whole body, for its width: closed on the back and on the belly, open where bones end
HULL = [(18, 572), (60, 455), (200, 396), (300, 354), (437, 323), (590, 284), (800, 262), (1080, 262), (1300, 385), (1530, 440), (1590, 490), (1530, 545), (1300, 625), (1150, 700), (900, 765), (700, 785), (545, 768), (437, 716), (325, 699), (40, 606)]

# the first dorsal fin (No.9): its rays from tip to root, traced by hand; what lies between them is thin see-through skin
RAYS = [[(764, 138), (750, 150), (730, 167), (710, 188), (692, 212), (676, 240), (664, 270), (660, 287)], [(786, 167), (768, 174), (748, 187), (730, 205), (714, 228), (702, 250), (692, 275), (689, 283)], [(817, 163), (800, 174), (780, 192), (762, 212), (748, 234), (738, 254), (729, 273), (726, 280)],
        [(848, 171), (830, 184), (812, 202), (796, 220), (784, 240), (776, 258), (771, 272)], [(875, 188), (858, 198), (840, 211), (826, 228), (816, 248), (810, 264)], [(911, 199), (890, 207), (870, 221), (858, 237), (851, 256)],
        [(944, 205), (925, 213), (905, 225), (892, 238), (885, 252)], [(973, 216), (955, 222), (937, 231), (926, 243), (918, 254)]]
FAN = [(560, 300), (560, 60), (775, 80), (757, 119), (738, 138), (718, 159), (698, 183), (676, 213), (655, 246), (638, 282)]  # the rays in front stand close together: one piece
BEAM = [(560, 288), (640, 281), (690, 275), (740, 267), (800, 257), (850, 251), (900, 246), (990, 238), (990, 340), (560, 340)]  # the bones they stand on

def rays(v):
    """the rays as even, tapering strokes; every point is moved to the brightest line near it"""
    from scipy.interpolate import splev, splprep
    b = cv2.GaussianBlur(v, (0, 0), 1.7); out = np.zeros((H * 4, W * 4), np.uint8)
    for p in RAYS:
        t = np.linspace(0, 1, 60); c, _ = splprep(np.array(p, float).T, s=2); q = np.array(splev(t, c)).T; d = np.gradient(q, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); nn = np.c_[-d[:, 1], d[:, 0]]; o = np.linspace(-4, 4, 33)
        lit = np.stack([nd.map_coordinates(b, [q[:, 1] + k * nn[:, 1], q[:, 0] + k * nn[:, 0]], order=1) - abs(k) * 5 for k in o], 1); q = q + nd.gaussian_filter1d(o[lit.argmax(1)], 5)[:, None] * nn
        w = np.interp(t, [0, .12, .35, 1], [1.0, 2.6, 4.6, 7.2]); edge = np.concatenate([q + nn * w[:, None] / 2, (q - nn * w[:, None] / 2)[::-1]]); cv2.fillPoly(out, [np.round((edge + .5) * 4).astype(np.int32)], 255)
    return cv2.resize(out, (W, H), interpolation=cv2.INTER_AREA) > 110

def poly(p):
    m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [np.array(p, np.int32)], 1); return m > 0

def cut(rgb):
    """label map and the soft mask of the bones"""
    v = rgb.max(2).astype(np.float32); soft = cv2.GaussianBlur(v, (0, 0), .6); m = soft > 46; m[:4] = m[-4:] = False; m[:, :4] = m[:, -4:] = False
    lab, n = nd.label(~m); a = nd.sum(~m, lab, range(1, n + 1))
    for i, s in enumerate(a, 1):
        if s < 60: m[lab == i] = True
    x0, y0, x1, y1 = 195, 495, 320, 640  # shaded bone behind the jaws belongs to the skull
    m[y0:y1, x0:x1] |= soft[y0:y1, x0:x1] > 24
    lab, n = nd.label(m, np.ones((3, 3))); a = nd.sum(m, lab, range(1, n + 1)); m &= ~np.isin(lab, 1 + np.where(a < 45)[0])
    L = np.zeros((H, W), np.uint8); uu, vv = np.meshgrid(np.arange(W), np.arange(H))
    spine = (uu >= 562) & (uu <= 1515) & (vv >= top(uu)) & (vv <= bot(uu))
    rest = m.copy()
    def put(k, area):
        nonlocal rest; q = area & rest; L[q] = ID[k]; rest &= ~q
    put('girdle', poly(GIRDLE)); hd = poly(HEAD); put('boom', poly(OUTLINE.round()) & hd); put('cheek', poly(CHEEK) & hd); put('head', hd); put('pect', poly(PECT)); put('pelv', poly(PELV)); put('pre', poly(PRE))
    put('spine', spine); put('tailbase', poly(TAILBASE)); put('tail', poly(TAIL) & (uu > 1515))
    d1 = poly(D1); fin = d1 & ~poly(BEAM); solid = fin & m & poly(FAN) | rays(v); m |= solid; rest |= solid
    veil = cv2.morphologyEx((fin & m).astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))) > 0
    veil = cv2.morphologyEx((veil & ~poly(FAN)).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))) > 0
    for u0, u1, y in ((640, 676, 262), (676, 706, 258), (706, 742, 256), (742, 784, 254), (784, 820, 250), (820, 856, 246), (856, 990, 243)): veil[y:, u0:u1] = False  # no scraps of skin round the roots
    veil &= ~solid & fin; crumbs = fin & m & ~veil & ~solid; m &= ~crumbs; rest &= ~crumbs
    rest &= ~veil  # the skin between the fin rays is a piece of its own (No.9), it must not be taken for a spine
    put('d1', d1 & ~veil); put('d2base', poly(D2BASE)); put('d2', poly(D2))
    lo, n = nd.label(rest & (vv > bot(uu)) & (uu > 575), np.ones((3, 3))); an = poly(ANAL)
    for i in range(1, n + 1):
        q = lo == i; share = (q & an).sum() / q.sum()
        near = nd.binary_dilation(q, iterations=3) & spine; u = uu[near].min() if near.any() else 0
        L[q] = ID['anal'] if not u and uu[q].mean() > 1000 else ID['rib'] if u < 985 else ID['low']
        if share > .3: L[q & an] = ID['anal']
    hi, n = nd.label(rest & (vv < top(uu)) & (uu > 560), np.ones((3, 3)))
    for i in range(1, n + 1):
        q = hi == i; d = nd.binary_dilation(q, iterations=3); L[q] = ID['up'] if (d & spine).any() or uu[q].mean() < 1010 else ID['chain']
    web = np.zeros((H, W), np.uint8); cv2.fillPoly(web, [np.array([(596, 303), (690, 303), (640, 345), (596, 372)], np.int32)], 1); up = L == ID['up']  # the skin between the first spines under the fin is not No.1
    L[(web > 0) & up & (cv2.morphologyEx(up.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))) > 0)] = ID['pre']
    left = m & (L == 0) & ~veil; at = nd.distance_transform_edt(L == 0, return_distances=False, return_indices=True); L[left] = L[at[0][left], at[1][left]] # crumbs at the borders
    return L, m, veil, v
if __name__ == '__main__':
    import sys
    rgb = cv2.cvtColor(cv2.imread(sys.argv[1]), cv2.COLOR_BGR2RGB); L, m, veil, v = cut(rgb); rng = np.random.default_rng(5); pal = rng.integers(70, 255, (20, 3)); pal[0] = 0
    o = pal[L]; o[veil] = (90, 90, 160); o[m & (L == 0) & ~veil] = (255, 0, 0); o = (o * (.45 + .55 * v[..., None] / 255)).astype(np.uint8); cv2.imwrite(sys.argv[2], cv2.cvtColor(o, cv2.COLOR_RGB2BGR))
