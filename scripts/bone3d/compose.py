"""skeleton.webp = the owner's first picture with the belly bones (No.3) of the second one (owner's request 2026-12-26):
    python3 scripts/bone3d/compose.py first.png second.png"""
import os, sys
import cv2, numpy as np
from PIL import Image
from scipy import ndimage as nd
from regions import *

a, b = (np.array(Image.open(p).convert('RGB')) for p in sys.argv[1:3]); uu, vv = np.meshgrid(np.arange(W), np.arange(H)); L, M, *_ = cut(a)
BOT2 = [(600, 475), (650, 476), (700, 479), (750, 483), (800, 488), (850, 492), (900, 499), (950, 504), (1000, 509), (1200, 516)]  # under side of the back bone in the second picture
bot2 = lambda u: np.interp(u, *zip(*BOT2))
soft = cv2.GaussianBlur(b.max(2).astype(np.float32), (0, 0), .6); fins = np.zeros((H, W), np.uint8); cv2.fillPoly(fins, [np.array([(560, 560), (612, 512), (650, 585), (700, 589), (760, 597), (812, 610), (845, 622), (845, 760), (560, 760)], np.int32)], 1)
low, n = nd.label((soft > 34) & (vv > bot2(uu) + 1) & (uu > 612) & (uu < 1140) & (vv < 660) & (fins == 0), np.ones((3, 3))); take = np.zeros((H, W), bool); kept = []
for i in range(1, n + 1):
    q = low == i; r = q & (vv < bot2(uu) + 5)
    if q.sum() > 150 and r.any() and uu[r].mean() < 985: take |= q; kept.append((round(float(uu[r].mean())), int(uu[q].max()), int(vv[q].max())))
print('belly bones taken (root u, tip u, tip v):', kept)
# moved up or down with the back bone of the first picture, roots a little into it
mv = np.float32(vv + bot2(uu) - bot(uu)); mu = np.float32(uu); ink = nd.binary_dilation(take, iterations=2) & ((fins == 0) | take); ink |= nd.binary_dilation(take & (vv < bot2(uu) + 6), iterations=7) & (vv <= bot2(uu) + 1) & (vv > bot2(uu) - 6)
w = cv2.remap(cv2.GaussianBlur(ink.astype(np.float32), (0, 0), .8), mu, mv, cv2.INTER_LINEAR)[..., None]; c = cv2.remap(b, mu, mv, cv2.INTER_CUBIC).astype(np.float32)
old = nd.binary_dilation(L == ID['rib'], iterations=4) & ((L == 0) | (L == ID['rib'])) & (vv > bot(uu)); out = a.astype(np.float32); out[old] = 0
w *= (~np.isin(L, [ID[k] for k in ('head', 'girdle', 'pect', 'cheek')]))[..., None]; out = out * (1 - w) + np.maximum(c, out * (vv <= bot(uu) + 1)[..., None]) * w
Image.fromarray(out.clip(0, 255).astype(np.uint8)).save(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'skeleton.webp'), quality=95, method=6)
