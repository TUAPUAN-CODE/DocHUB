"""No.8, the boomerang bone, after the photo in which the owner circled it (2026-12-26): the bone between the cheek and the gill cover, a thick ridge in front, a wide thin wing behind, its tip bent forwards.
    python3 scripts/bone3d/boomerang.py photo.jpg     -> boomerang.webp: its surface, turned round, in the place and the colours of skeleton.webp
build.py lays it on the skull as a bone of its own."""
import os, sys
import cv2, numpy as np
from PIL import Image
from scipy.interpolate import splev, splprep

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'boomerang.webp')
# its outline in the mirrored photo: ridge from the joint at the top to the tip in front, then back along the lower edge and the wing
EDGE = np.array([(391, 199), (398, 213), (411, 236), (423, 258), (430, 282), (431.5, 304), (427, 325), (419, 345), (400, 356), (376, 375), (350, 391), (326, 403), (303, 411), (326, 417.5), (360, 419.5), (400, 420), (440, 416.5),
                 (475, 406.5), (504, 391), (524, 374), (530, 359), (528, 338), (523, 318), (517, 301), (507, 286), (493, 271), (470, 259), (446, 247), (426, 233), (412, 216), (402, 201)], float)
A = np.array([[.95, 0, 398 - .95 * 393], [0, 1.12, 413 - 1.12 * 203]])  # photo -> skeleton.webp
at = lambda p: p @ A[:, :2].T + A[:, 2]
def outline():
    out = []
    for a, b in ((0, 12), (12, len(EDGE) - 1)): out.append(np.array(splev(np.linspace(0, 1, 140), splprep(EDGE[a:b + 1].T, s=6)[0])).T)  # two smooth lines, the tip stays sharp
    return at(np.concatenate(out))
OUTLINE = outline()

def cover(W, H):
    m = np.zeros((H * 4, W * 4), np.uint8); cv2.fillPoly(m, [np.round((OUTLINE + .5) * 4).astype(np.int32)], 255); return cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255

def paint(rgb):
    H, W = rgb.shape[:2]; m = cover(W, H); c = np.array(Image.open(FILE).convert('RGB')).astype(np.float32); shade = cv2.GaussianBlur(np.roll(m, (3, 2), (0, 1)), (0, 0), 4)[..., None] * .62  # its shadow on what lies under it
    line = np.zeros((H * 4, W * 4), np.uint8); cv2.polylines(line, [np.round((OUTLINE[8:134] + (-1.8, -.6) + .5) * 4).astype(np.int32)], False, 255, 13, cv2.LINE_AA); line = cv2.GaussianBlur(cv2.resize(line, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255, (0, 0), .9)[..., None]
    rgb = rgb * (1 - line * np.array([.62, .67, .74], np.float32))  # the dark furrow in front of its ridge
    run = np.zeros((H, W), np.uint8); cv2.polylines(run, [np.round(OUTLINE[8:134] + (5.5, 1.5)).astype(np.int32)], False, 255, 5, cv2.LINE_AA); run = cv2.GaussianBlur(run.astype(np.float32) / 255, (0, 0), 2.2)[..., None]; c = c * (1 - run * np.array([.20, .24, .30], np.float32))  # the ridge turns away from the viewer: seen from the front it would be a white band
    m = m[..., None]; return (rgb * (1 - shade * (1 - m)) * (1 - m) + c * m).clip(0, 255).astype(np.uint8)

if __name__ == '__main__':
    base = np.array(Image.open(os.path.join(os.path.dirname(FILE), 'skeleton.webp')).convert('RGB')); H, W = base.shape[:2]; p = np.array(Image.open(sys.argv[1]).convert('RGB'))[:, ::-1]
    q = cv2.warpAffine(p, A, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT); m = cover(W, H) > .5; inn = cv2.erode(m.astype(np.uint8), np.ones((5, 5))) > 0
    lab = cv2.cvtColor(q.astype(np.float32) / 255, cv2.COLOR_RGB2LAB); own = cv2.cvtColor(base.astype(np.float32) / 255, cv2.COLOR_RGB2LAB); ref = np.zeros((H, W), bool); ref[440:640, 330:590] = True; ref &= own[..., 0] > 55
    l = lab[..., 0]; wide = cv2.GaussianBlur(l * inn, (0, 0), 28) / (cv2.GaussianBlur(inn.astype(np.float32), (0, 0), 28) + 1e-3)
    fine = l - wide; l = own[..., 0][ref].mean() - 4 + (wide - wide[inn].mean()) * .50 + fine * 1.25; l = l + (l - cv2.GaussianBlur(l, (0, 0), 1.6)) * .9   # its own light and dark, as bright as the bones around it
    a, b = (own[..., k][ref].mean() + (lab[..., k] - lab[..., k][inn].mean()) * .12 for k in (1, 2))
    dark = (76 - l).clip(0, 40); a, b = a + dark * .10, b + dark * .30  # shade on bone is brown
    c = cv2.cvtColor(np.dstack([l.clip(12, 96), a, b]).astype(np.float32), cv2.COLOR_LAB2RGB).clip(0, 1) * 255
    at_ = __import__('scipy.ndimage').ndimage.distance_transform_edt(~inn, return_distances=False, return_indices=True); c = c[at_[0], at_[1]]; far = cv2.dilate(m.astype(np.uint8), np.ones((15, 15))) == 0; c[far] = 0
    Image.fromarray(c.astype(np.uint8)).save(FILE, quality=93, method=6)
