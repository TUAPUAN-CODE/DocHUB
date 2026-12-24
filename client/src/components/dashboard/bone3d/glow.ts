import type { Draw } from './cpu';

/**
 * How the light of a part spreads over the skeleton, worked out once from the mesh. A part that is pointed at shines like the lights painted on the anatomy picture:
 * brightest where the part has most bone, softer towards its tips, and a little of it falls on the bones beside it.
 * 4 bytes per point: how much it shines with its own part; the numbers of two other parts near it (first + 16 x second); how much light it gets from each.
 */
export function glowTable(n: number, pos: Int16Array, nrm: Int8Array, idx: ArrayLike<number>, draw: Draw): Uint8Array {
  const CELL = 1 / .14, X0 = -7, Y0 = -3.6, Z0 = -3.1, NX = 100, NY = 54, NZ = 46, STEP = idx.length > 2e5 ? 9 : 3, R = 2, out = new Uint8Array(n * 4), at = (a: Int16Array, i: number) => a[i] / 3200, part = new Uint8Array(n);
  for (let i = 0; i < n; i++) part[i] = nrm[i * 4 + 3] & 15;
  // the bone of every part, by its surface, in boxes of .14 units. Half of the skeleton is stored: the other half is put beside it
  const src = Array.from({ length: 11 }, () => ({ list: [] as number[], lo: [NX, NY, NZ], hi: [0, 0, 0] }));
  for (const key of ['head', 'sym', 'one', 'fin', 'veil'] as const) for (let t = draw[key][0], e = t + draw[key][1]; t < e; t += STEP) { // a third of a big mesh is enough
    const a = idx[t] * 4, b = idx[t + 1] * 4, c = idx[t + 2] * 4; const k = part[a / 4]; if (!k) continue;
    const ax = at(pos, a), ay = at(pos, a + 1), az = at(pos, a + 2), ux = at(pos, b) - ax, uy = at(pos, b + 1) - ay, uz = at(pos, b + 2) - az, vx = at(pos, c) - ax, vy = at(pos, c + 1) - ay, vz = at(pos, c + 2) - az, p = uy * vz - uz * vy, q = uz * vx - ux * vz, r = ux * vy - uy * vx, area = Math.sqrt(p * p + q * q + r * r);
    const x = ((ax + (ux + vx) / 3 - X0) * CELL) | 0, y = ((ay + (uy + vy) / 3 - Y0) * CELL) | 0, z = az + (uz + vz) / 3, s = src[k];
    for (const side of key === 'one' || key === 'veil' ? [1] : [1, -1]) { const w = ((z * side - Z0) * CELL) | 0; s.list.push(x, y, w, area); [x, y, w].forEach((v, i) => { s.lo[i] = Math.min(s.lo[i], v); s.hi[i] = Math.max(s.hi[i], v); }); }
  }
  const best = new Float32Array(n * 2);
  for (let k = 1; k < 11; k++) {
    const { list, lo, hi } = src[k]; if (!list.length) continue; const M = R * 3 + 1, [x0, y0, z0] = lo.map((v) => v - M), [w, h, d] = hi.map((v, i) => v - lo[i] + 1 + 2 * M), size = [w, h, d], step = [1, w, w * h]; let f = new Float32Array(w * h * d), g = new Float32Array(f.length);
    for (let i = 0; i < list.length; i += 4) f[(list[i] - x0) + w * ((list[i + 1] - y0) + h * (list[i + 2] - z0))] += list[i + 3];
    for (let axis = 0; axis < 3; axis++) for (let turn = 0; turn < 3; turn++) { // three times the mean of 5 = nearly a bell curve
      const L = size[axis], s = step[axis], o1 = (axis + 1) % 3, o2 = (axis + 2) % 3;
      for (let a = 0; a < size[o1]; a++) for (let b = 0; b < size[o2]; b++) { const p = a * step[o1] + b * step[o2]; let v = 0; for (let i = -R; i < L; i++) { if (i + R < L) v += f[p + (i + R) * s]; if (i - R - 1 >= 0) v -= f[p + (i - R - 1) * s]; if (i >= 0) g[p + i * s] = v; } }
      [f, g] = [g, f];
    }
    const light = (i: number) => {
      const x = (at(pos, i * 4) - X0) * CELL - .5 - x0, y = (at(pos, i * 4 + 1) - Y0) * CELL - .5 - y0, z = (at(pos, i * 4 + 2) - Z0) * CELL - .5 - z0, a = Math.floor(x), b = Math.floor(y), c = Math.floor(z); if (a < 0 || b < 0 || c < 0 || a >= w - 1 || b >= h - 1 || c >= d - 1) return 0;
      const p = a + w * (b + h * c), u = x - a, v = y - b, q = z - c, row = (o: number) => f[o] + (f[o + 1] - f[o]) * u, face = (o: number) => { const r = row(o); return r + (row(o + w) - r) * v; }, r = face(p); return r + (face(p + w * h) - r) * q;
    };
    const mine: number[] = []; for (let i = 0; i < n; i += 3) if (part[i] === k) mine.push(light(i)); mine.sort((a, b) => a - b); const full = 1 / (mine[Math.floor(mine.length * .8)] || 1), soft = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let i = 0; i < n; i++) {
      const v = light(i) * full; if (part[i] === k) { out[i * 4] = 255 * (.42 + .58 * soft(.08, .95, v)); continue; }
      const e = .24 * soft(.10, .95, v), o = i * 4, m = i * 2; if (e < .02) continue;
      if (e > best[m]) { best[m + 1] = best[m]; out[o + 3] = out[o + 2]; best[m] = e; out[o + 2] = 255 * e; out[o + 1] = k | (out[o + 1] & 15) << 4; } else if (e > best[m + 1]) { best[m + 1] = e; out[o + 3] = 255 * e; out[o + 1] = out[o + 1] & 15 | k << 4; }
    }
  }
  return out;
}
