"""Makes the 3D fish of the dashboards from one picture of a skeleton (skeleton.webp from compose.py, seen from the side, black behind it):
    python3 scripts/bone3d/build.py            -> client/public/bone3d/tuna.bin, tuna.webp, tuna-s.webp   (pip install numpy scipy opencv-python scikit-image triangle pillow)
    node scripts/bone3d/lite.mjs               -> tuna-lite.bin   (npm i meshoptimizer)
then a new still picture (tuna-still.webp) and VER in parts.ts, see docs/BONE.md.
regions.py cuts the picture into bones. Every bone becomes a closed body: its outline comes from the picture, its thickness from how wide it is there, and its place across the
body from the width of the fish. The points lie on the rays of the camera of the home view, so there the model looks like the picture."""
import json, os, struct, sys
import cv2, numpy as np, triangle
from PIL import Image
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
from skimage.morphology import skeletonize
from regions import *
from ribs import ribs

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../client/public/bone3d')
rgb = np.array(Image.open(os.path.join(HERE, 'skeleton.webp')).convert('RGB')); L, M, VEIL, V0 = cut(rgb)
from boomerang import paint
rgb = paint(rgb); V = rgb.max(2).astype(np.float32)
A0, D = -18 * np.pi / 180, 20; SA, CA = np.sin(A0), np.cos(A0)
K, U0, W0 = .00645, 886, 468        # units per px of the picture; the px in the middle of the view
uu, vv = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
blur = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)

# ---- half the width of the body at every px: an inflated outline (Poisson), round towards back and belly
def body():
    q = 4; h, w = H // q, W // q; m = np.zeros((h, w), np.uint8); cv2.fillPoly(m, [(np.array(HULL) / q).astype(np.int32)], 1)
    n = np.full((h, w), -1); ys, xs = np.nonzero(m); n[ys, xs] = np.arange(len(ys)); r, c, d = [], [], []
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        k = n[ys + dy, xs + dx]; ok = k >= 0; r += [np.nonzero(ok)[0]]; c += [k[ok]]; d += [np.full(ok.sum(), -1.)]
    N = len(ys); r += [np.arange(N)]; c += [np.arange(N)]; d += [np.full(N, 4.)]
    f = np.zeros((h, w), np.float32); f[ys, xs] = spsolve(coo_matrix((np.concatenate(d), (np.concatenate(r), np.concatenate(c))), (N, N)).tocsr(), np.ones(N))
    return np.sqrt(cv2.resize(f / f.max(), (W, H), interpolation=cv2.INTER_CUBIC).clip(0)) * .90
F = body()

# ---- thickness (px): round bones are as thick as they are wide, plates have round edges
CAP = dict(head=9, boom=9, cheek=6, girdle=7, pect=2.6, pelv=4, pre=5, rib=9, up=8, spine=27, low=8, d1=7, d2=4, d2base=8, chain=11, anal=7, tail=3.6, tailbase=13)
cap = np.zeros((H, W), np.float32)
for k, c in CAP.items(): cap[L == ID[k]] = c
at = nd.distance_transform_edt(L == 0, return_distances=False, return_indices=True); near = L[at[0], at[1]]; cap = cap[at[0], at[1]]; cap = blur(cap, 4)
# bones that grow into each other are measured together, so the joint is as thick as they are; the others end round
BODY = [('head cheek girdle', 'boom'), ('boom', ''), ('pect', ''), ('pelv', ''), ('spine tailbase tail', ''), ('up', 'spine d1 pre'), ('rib low', 'spine anal'), ('pre d1 d2 d2base chain anal', 'up low')]
dist = nd.distance_transform_edt(M | VEIL); T = {}
for own, more in BODY:
    m = np.isin(L, [ID[k] for k in (own + ' ' + more).split()]) | (VEIL if 'veil' in more else False); d = nd.distance_transform_edt(m); R = np.zeros((H, W), np.float32)
    for r in np.arange(1, 27, 1.): R[nd.distance_transform_edt(d < r) < r] = r
    r = np.minimum(blur(R, 2.5), cap).clip(.8); dd = np.minimum(d, r)
    for k in own.split(): T[k] = np.sqrt(np.maximum(r * r - (r - dd) ** 2, 0)) * K
# relief: dark furrows lie a little deeper
g = blur(V, 1.6) - blur(V, 13); relief = np.clip(g / 60, -1, .7) * .022 * smooth(3, 9, dist)

# ---- the middle of every bone across the body (0 = middle of the fish)
Z = {k: np.zeros((H, W), np.float32) for k in ID}
eye = np.hypot(uu - 287, vv - 452); skull = np.maximum(F - .055, 0) - .20 * (1 - smooth(30, 56, eye)) * (F > .1)
for k in ('head', 'cheek'): Z[k] = skull
Z['boom'] = skull + .062  # lies on the skull
# upper jaw bone lies on the outside, teeth and the bone behind the jaws inside
side = np.maximum(F - .055, 0); Z['girdle'] = side * (1 - .10 * smooth(600, 660, uu)) + .02
s = np.hypot(uu - 655, vv - 603) / 200; Z['pect'] = side[603, 655] * .9 + .02 + .50 * np.clip(s, 0, 1.2) ** 1.15
s = np.hypot((uu - 540).clip(0), (vv - 738).clip(0)) / 250; Z['pelv'] = .06 + .10 * smooth(440, 540, uu) + .42 * s
SPLIT = {'head', 'boom', 'cheek', 'girdle', 'pect', 'pelv', 'rib'}  # left and right: one is stored, the other mirrored
GROUP = {'pect': 1, 'pelv': 2}

def ray(u, v, z):
    x, y = (u - U0) * K, (v - W0) * K; t = D * CA / (D * CA + x * SA); X, Y = D * SA + t * (x * CA - D * SA), -t * y; q = z / (D * CA)
    return np.stack([X + (D * SA - X) * q, Y * (1 - q), z], -1)
pick = lambda a, p: nd.map_coordinates(a, [p[:, 1], p[:, 0]], order=1, mode='nearest')

def mesh(mask, step, inner):
    """triangles over a mask: outline, middle line of thin bones, even points on wide ones"""
    q = 3; big = cv2.resize(blur(mask * 255., .7), (W * q, H * q), interpolation=cv2.INTER_CUBIC); b = (big > 118).astype(np.uint8)
    cs, hier = cv2.findContours(b, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE); pts, seg, holes = [], [], []; n = 0
    for c, h in zip(cs, hier[0] if hier is not None else []):
        c = c[:, 0].astype(np.float32)
        if len(c) < 24: continue
        a = abs(cv2.contourArea(c)) / q / q
        if a < (14 if h[3] < 0 else 9): continue
        p = nd.uniform_filter1d(c, 7, axis=0, mode='wrap'); keep = cv2.approxPolyDP(p[:, None], 1.05, True)[:, 0]
        # long straight pieces are cut into steps
        o = []
        for x, y in zip(keep, np.roll(keep, -1, 0)): m = max(1, int(np.hypot(*(y - x)) / q / step)); o += [x + (y - x) * i / m for i in range(m)]
        o = np.array(o)
        if len(o) < 3: continue
        pts.append(o / q + (.5 / q - .5)); i = np.arange(len(o)) + n; seg.append(np.c_[i, np.roll(i, -1)]); n += len(o)
        if h[3] >= 0:
            z = np.zeros((int(np.ptp(c[:, 1])) + 3, int(np.ptp(c[:, 0])) + 3), np.uint8); lo = c.min(0) - 1; cv2.fillPoly(z, [(c - lo).astype(np.int32)], 1); e = cv2.distanceTransform(z, cv2.DIST_L2, 5); y, x = np.unravel_index(e.argmax(), e.shape); holes.append((np.array([x, y]) + lo) / q)
    P = np.concatenate(pts); own = nd.distance_transform_edt(b) / q
    sk = skeletonize(b > 0) & (own > .9) & (own < 8); y, x = np.nonzero(sk); c1 = np.c_[x, y] / q + (.5 / q - .5); d1 = own[y, x]
    gx, gy = np.meshgrid(np.arange(0., W, inner), np.arange(0., H, inner * .87)); gx[1::2] += inner / 2; c2 = np.c_[gx.ravel(), gy.ravel()]; d2 = pick(cv2.resize(own.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA), c2); ok = d2 > 2.6; c2, d2 = c2[ok], d2[ok]
    # greedy: keep the points apart from each other and from the outline
    cell = {}; key = lambda p: (int(p[0] // 4), int(p[1] // 4)); out = []
    def free(p, r): i, j = key(p); return all((p[0] - a) ** 2 + (p[1] - c) ** 2 >= r * r for I in range(i - 2, i + 3) for J in range(j - 2, j + 3) for a, c in cell.get((I, J), ()))
    for p, d in [*zip(c1, d1), *zip(c2, d2)]:
        if free(p, inner * .8 if d > 2.6 else step * .8): cell.setdefault(key(p), []).append(p); out.append(p)
    data = dict(vertices=np.concatenate([P, np.array(out).reshape(-1, 2)]), segments=np.concatenate(seg))
    if holes: data['holes'] = np.array(holes)
    t = triangle.triangulate(data, 'pQ'); return t['vertices'], t['triangles'], t['segments'] if 'segments' in t else np.concatenate(seg)

def solid(k, mask, step=4.2, inner=5.2, shift=(0, 0), end=None):
    """front and back of a bone, joined at the outline (or by a wall where it was cut off from its neighbour)"""
    p, t, _ = mesh(mask, step, inner); th = pick(T[k], p) * (1 if end is None else np.sqrt(smooth(end, end + 26, p[:, 0]))); th[th < .0035] = 0; z = pick(Z[k], p); rel = pick(relief, p); n = len(p)
    a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]; w = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); t = np.where(w[:, None] > 0, t[:, ::-1], t)  # seen from the front: counterclockwise (v points down)
    zf, zb = z + th + rel * (th > 0), z - th
    if k in SPLIT: zf = np.maximum(zf, 0); zb = np.clip(zb, 0, zf)
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); ue, cnt = np.unique(e, axis=0, return_counts=True); rim = {tuple(x) for x in ue[cnt == 1]}
    onrim = np.zeros(n, bool); onrim[ue[cnt == 1].ravel()] = True; join = onrim & (zf - zb < .006)
    q = p + shift; f, bk = ray(q[:, 0], q[:, 1], zf), ray(q[:, 0], q[:, 1], zb); idx = np.arange(n) + n; idx[join] = np.nonzero(join)[0]
    wall = [(i, j) for x in t for i, j in ((x[0], x[1]), (x[1], x[2]), (x[2], x[0])) if (min(i, j), max(i, j)) in rim]
    tw = [x for i, j in wall for x in ((j, i, idx[i]), (j, idx[i], idx[j])) if len(set(x)) == 3]
    tri = np.concatenate([t, idx[t[:, ::-1]]] + ([np.array(tw)] if tw else [])); tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    P = np.concatenate([f, bk]); uv = np.concatenate([p, p]); used = np.unique(tri); m = np.full(len(P), -1); m[used] = np.arange(len(used))
    return finish(P[used], m[tri], uv[used], k)

def finish(P, tri, uv, k):
    a, b, c = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]; fn = np.cross(b - a, c - a); N = np.zeros_like(P)
    for i in range(3): np.add.at(N, tri[:, i], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    return dict(k=k, P=P, N=N, tri=tri, uv=uv)

parts = []
for k in ID:
    if k == 'veil': continue
    if k == 'rib':
        P, t, uv, RIB = ribs(ray, F, bot, K, L == ID['rib']); q = finish(P, t, uv, k); out = q['P'] - np.repeat(np.stack([P.reshape(-1, 9, 30, 3)[i].mean(0) for i in range(len(P) // 270)]), 9, 0).reshape(-1, 3)
        parts.append(q if (q['N'] * out).sum() > 0 else finish(P, t[:, ::-1], uv, k)); continue
    m = L == ID[k]
    if k in ('up', 'low', 'rib'): m = m | (nd.binary_dilation(m, iterations=9) & (L == ID['spine']) & (np.abs(vv - (top(uu) if k == 'up' else bot(uu))) < 9))  # their roots sit in the back bone
    elif k in ('pre', 'boom'): pass
    elif k in ('head', 'cheek'): m = nd.binary_dilation(m, iterations=1) & (M | VEIL) | (L == ID['boom']) & (poly(CHEEK) == (k == 'cheek'))  # the skull goes on under the boomerang bone
    else: m = nd.binary_dilation(m, iterations=1) & (M | VEIL)
    parts.append(solid(k, m, *((5, 6.2) if k in ('head', 'cheek') else (4, 4) if k == 'boom' else (5, 5.6) if k in ('tail', 'd2', 'anal', 'pelv', 'pect') else (4.2, 5.2))))
# the back bone goes on into the skull: the first vertebrae once more
m = (L == ID['spine']) & (uu > 600) & (uu < 712); parts.append(solid('spine', m, 5, 6, (-112, -2), 602))
p, t, _ = mesh(nd.binary_dilation(VEIL, iterations=3) & (M | VEIL), 6, 8); a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]; w = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
parts.append(finish(ray(p[:, 0], p[:, 1], np.zeros(len(p))), np.where(w[:, None] > 0, t[:, ::-1], t), p, 'veil'))

draw, order, off = {}, [], 0
for name, keep in (('head', lambda k: False), ('sym', lambda k: k in SPLIT), ('fin', lambda k: False), ('one', lambda k: k not in SPLIT and k != 'veil'), ('veil', lambda k: k == 'veil')):
    s = [q for q in parts if keep(q['k'])]; c = sum(q['tri'].size for q in s); draw[name] = [off, c]; off += c; order += s
base = 0; I, PO, NO, UV = [], [], [], []
for q in order:
    n = len(q['P']); I.append(q['tri'].ravel() + base); base += n; part = PART[ID[q['k']]]; g = GROUP.get(q['k'], 0); ins = 255 if q['k'] in SPLIT else 0
    PO.append(np.c_[(q['P'] * 3200).round(), np.full(n, ins)].astype(np.int16)); NO.append(np.c_[(q['N'] * 127).round(), np.full(n, g * 16 + part)].astype(np.int8)); UV.append((np.c_[(q['uv'][:, 0] + .5) / W, (q['uv'][:, 1] + .5) / H].clip(0, 1) * 65535).round().astype(np.uint16))
I = np.concatenate(I); PO = np.concatenate(PO); NO = np.concatenate(NO); UV = np.concatenate(UV); assert base < 65536, base

SPOT = {8: (437, 548), 9: (742, 268), 4: (1012, 272), 6: (1215, 352), 7: (1552, 482), 5: (556, 520), 3: (792, 540), 2: (1172, 548), 1: (1100, 405), 10: (1330, 487)}
spot = {}
for n, (u, v) in SPOT.items():
    c = np.argwhere(np.isin(L, [k for k, p in PART.items() if p == n and k != ID['veil']]) & (dist > 1.5)); v, u = c[np.hypot(c[:, 1] - u, c[:, 0] - v).argmin()]; k = next(a for a, b in ID.items() if b == L[v, u]); spot[str(n)] = [round(float(x), 3) for x in ray(np.float64(u), np.float64(v), np.float64(Z[k][v, u] + T[k][v, u]))]
spot['3'] = [round(float(x), 3) for x in RIB[3][15]]
piv = [[round(float(x), 4) for x in ray(np.float64(u), np.float64(v), np.float64(Z[k][v, u]))] for k, u, v in (('pect', 655, 603), ('pelv', 545, 738), ('pelv', 545, 738))]
one = [1, 0, 0, 0, 1, 0, 0, 0, 1]
head = json.dumps(dict(spot=spot, farShift=[0, 0], n=base, i=len(I), wide=False, draw=draw, pivot=piv, far=[one, one])).encode(); head += b' ' * (-len(head) % 4)
pad = lambda b: b + b'\0' * (-len(b) % 4)
open(os.path.join(OUT, 'tuna.bin'), 'wb').write(struct.pack('<I', len(head)) + head + pad(PO.tobytes()) + pad(NO.tobytes()) + pad(UV.tobytes()) + pad(I.astype(np.uint16).tobytes()))

# ---- the surface: the picture, the colour of the bones carried on over their edges so that no black shows there; the skin between the fin rays is see-through
sure = (blur(V0, .7) > 78) & (nd.distance_transform_edt(M) > 1.3) | (nd.distance_transform_edt(M) > 3.2); at = nd.distance_transform_edt(~sure, return_distances=False, return_indices=True); fill = blur(rgb[at[0], at[1]].astype(np.float32), 1.1); a = blur(sure, .7)[..., None]
tex = rgb * a + fill * (1 - a)
# the skin of the fin: one even, pale, see-through sheet with only a hint of its own lines
skin = nd.binary_dilation(VEIL, iterations=2); own = blur(V, .8) - blur(V, 6); hue = np.array([1.0, .985, .95]); sk = (168 + np.clip(own, -30, 45) * .9)[..., None] * hue; q = blur(skin & ~np.isin(L, [k for k in ID.values()]), .6)[..., None]; tex = tex * (1 - q) + sk * q; al = 255 - 172 * blur(VEIL, 1.0)
big = lambda x, i: cv2.resize(x, (4096, 2048), interpolation=i)
t4 = np.dstack([big(tex.astype(np.float32), cv2.INTER_LANCZOS4), big(al.astype(np.float32), cv2.INTER_LINEAR)]).clip(0, 255).astype(np.uint8); im = Image.fromarray(t4, 'RGBA')
im.save(os.path.join(OUT, 'tuna.webp'), quality=84, method=6, exact=True); im.resize((2048, 1024), Image.LANCZOS).save(os.path.join(OUT, 'tuna-s.webp'), quality=84, method=6, exact=True)
print('points', base, 'triangles', len(I) // 3, {k: v[1] // 3 for k, v in draw.items()}, {q['k']: len(q['P']) for q in parts}); print(spot)
