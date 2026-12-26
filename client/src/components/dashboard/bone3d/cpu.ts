/**
 * The skeleton drawn by the processor, for browsers that give no WebGL (graphics acceleration off, remote desktop, blocked graphics driver).
 * Same mesh, same picture and the same formulas as the shaders of model.ts, with a reduced list of triangles (tuna-lite.bin). It runs in a worker
 * (cpu.worker.ts), so the page stays quick; two or three workers each draw a band of the picture. 2 x 2 samples per pixel give smooth edges.
 * No import of three here: the worker would carry it along.
 */
export type V3 = [number, number, number];
export type Draw = Record<'head' | 'sym' | 'fin' | 'one' | 'veil', [number, number]>;
export interface Points { n: number; pivot: V3[]; farShift: [number, number]; pos: Int16Array; nrm: Int8Array; uv: Uint16Array; glow: Uint8Array }
/** one picture: plain numbers. w, h = samples (2 per pixel); this painter draws the rows from..to (samples, multiples of 4); view = 3 rows of the view matrix; fins = breast fin near / far, belly fins, fin 3 (rows); edge = soft border in samples; heat, tint = how much each part number (0-10) is pointed at and its colour (as bright as white: red x .35 + green x .45 + blue x .2 = 1), hotK = how far the other bones step back */
export interface Shot { w: number; h: number; from: number; to: number; t: number; amp: number; turn: number; near: number; cam: number[]; view: number[]; fx: number; fy: number; sun: number[]; fins: number[][]; heat: number[]; tint: number[][]; hotK: number; edge: number }

/** the camera of the home view, from which the model looks like the picture it was made from: 18 degrees towards the head, 20 units away */
export const A0 = -18 * Math.PI / 180, D = 20, SA = Math.sin(A0), CA = Math.cos(A0), FOG: V3 = [.030, .150, .215];
/** the colour of bone, measured on the picture (as bright as white) */
export const BONE: V3 = [1.02, 1.015, .93];
/** a part that is pointed at, the same numbers for both painters. The bone takes the colour of its card: `deep` of it in its shadows, `pale` less where the bone is bright (from .. to); brightness = its own x gain + lift.
 * The light in the water around it is only a thin edge: `aura` at most, from its shape blurred close (near) and wider (wide); beat = how much both breathe */
export const LIT = { gain: .97, lift: .035, deep: .74, pale: .36, from: .34, to: 1.02, beat: .015, aura: .26, near: 1.1, wide: .30, breath: .06 };
/* ---- swimming: a wave runs through the body to the tail (the same formula here and in the shader) ---- */
export const SW = { head: .035, tail: .50, k: .56, w: 2.7 };
export const sway = (x: number, t: number, amp: number) => { const s = Math.max(0, (x + 5.6) / 11.2); return amp * (SW.head + SW.tail * s * s) * Math.sin(x * SW.k - t * SW.w); };

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (x: number, y: number, z: number) => { x = x * .3183 + .1; y = y * .3183 + .1; z = z * .3183 + .1; x = (x - Math.floor(x)) * 17; y = (y - Math.floor(y)) * 17; z = (z - Math.floor(z)) * 17; const v = x * y * z * (x + y + z); return v - Math.floor(v); };
const noise = (x: number, y: number, z: number) => {
  const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z); let f = x - a, g = y - b, h = z - c; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); h = h * h * (3 - 2 * h);
  const side = (k: number) => mix(mix(hash(a, b, k), hash(a + 1, b, k), f), mix(hash(a, b + 1, k), hash(a + 1, b + 1, k), f), g); return mix(side(c), side(c + 1), h);
};

/** tex = the picture as RGBA words. paint() fills out (the band: one word per pixel, colour not multiplied by alpha) and ids (one byte per 2 x 2 pixels: part number + 1, 0 = nothing there; + 16 for the thin skin between the fin rays) */
export function createCpuPainter(m: Points, idx: Uint16Array, draw: Draw, tex: Uint32Array, TW: number, TH: number) {
  /* ---- fixed tables: only the points in use, in the order of use; what never changes is worked out once per point and per triangle ---- */
  const map = new Int32Array(m.n).fill(-1), order: number[] = [], ix = new Uint16Array(idx.length), cut = {} as Draw; let o_ = 0;
  for (const k of ['head', 'sym', 'one', 'fin', 'veil'] as const) { const [a, c] = draw[k]; cut[k] = [o_ / 3, (o_ + c) / 3]; for (let i = a; i < a + c; i++) { const v = idx[i]; if (map[v] < 0) { map[v] = order.length; order.push(v); } ix[o_++] = map[v]; } }
  const range = (k: keyof Draw) => { let a = 1e9, b = 0; for (let i = cut[k][0] * 3; i < cut[k][1] * 3; i++) { a = Math.min(a, ix[i]); b = Math.max(b, ix[i] + 1); } return [a, b]; };
  const n = order.length, F = () => new Float32Array(n), both = Math.max(range('head')[1], range('sym')[1]), finR = range('fin'); // points drawn on both sides
  const px = F(), py = F(), pz = F(), nx = F(), ny = F(), nz = F(), em = F(), ins = F(), l0 = F(), home = F(), calm = F(), grain = F(), tu = F(), tv = F(), grp = new Uint8Array(n), part = new Uint8Array(n), hot = F(), shade = new Float32Array(n * 3); // hot, shade: how much a point is lit by the parts that are pointed at, and the colour of that light
  order.forEach((s, i) => {
    const x = px[i] = m.pos[s * 4] / 3200, y = py[i] = m.pos[s * 4 + 1] / 3200, z = pz[i] = m.pos[s * 4 + 2] / 3200, w = m.pos[s * 4 + 3] & 0xffff; ins[i] = (w & 255) / 255; em[i] = (w >> 8) / 255;
    let a = m.nrm[s * 4], b = m.nrm[s * 4 + 1], c = m.nrm[s * 4 + 2]; const l = Math.hypot(a, b, c) || 1, q = m.nrm[s * 4 + 3]; nx[i] = a /= l; ny[i] = b /= l; nz[i] = c /= l; grp[i] = q >> 4; part[i] = q & 15;
    tu[i] = m.uv[s * 2] / 65535 * TW; tv[i] = m.uv[s * 2 + 1] / 65535 * TH;
    const gz = a * SA + c * CA; if (gz < 0) { a -= 2 * gz * SA; c -= 2 * gz * CA; } l0[i] = 1 / Math.max(.16, .92 + .5 * b + .53 * c); // light in the picture
    calm[i] = (1 - smooth(.08, .30, Math.abs(gz))) * (1 - em[i]) * .8; home[i] = -(x - D * SA) * SA - (z - D * CA) * CA;
    grain[i] = .8 + .4 * (noise(x * 9, y * 9, z * 9) * .5 + noise(x * 23, y * 23, z * 23) * .3 + noise(x * 61, y * 61, z * 61) * .2);
  });
  const TN = ix.length / 3, TC = new Float32Array(TN * 8), tp = new Uint8Array(TN);
  for (let t = 0; t < TN; t++) { const i = ix[t * 3], j = ix[t * 3 + 1], k = ix[t * 3 + 2]; TC.set([tu[i], tu[j] - tu[i], tu[k] - tu[i], tv[i], tv[j] - tv[i], tv[k] - tv[i], (calm[i] + calm[j] + calm[k]) / 3, (grain[i] + grain[j] + grain[k]) / 3], t * 8); tp[t] = part[i]; }
  const full = new Float32Array(512); for (let i = 0; i < 512; i++) full[i] = LIT.deep - LIT.pale * smooth(LIT.from, LIT.to, i / 255); // how much of the colour of its card a lit bone takes
  // the fine lines of the picture a little stronger: it is shown without the filters of a graphics card
  { const src = tex.slice(), up = (c: number, b: number) => { const v = c + (c - b) * .55; return v < 0 ? 0 : v > 255 ? 255 : v; }; for (let y = 2; y < TH - 2; y++) for (let p = y * TW + 2, e = p + TW - 4; p < e; p++) { const c = src[p], a = src[p - 2], b = src[p + 2], d = src[p - 2 * TW], f = src[p + 2 * TW]; tex[p] = up(c & 255, ((a & 255) + (b & 255) + (d & 255) + (f & 255)) / 4) | up(c >> 8 & 255, ((a >> 8 & 255) + (b >> 8 & 255) + (d >> 8 & 255) + (f >> 8 & 255)) / 4) << 8 | up(c >> 16 & 255, ((a >> 16 & 255) + (b >> 16 & 255) + (d >> 16 & 255) + (f >> 16 & 255)) / 4) << 16 | c & 0xff000000; } }
  // a blurred copy of the picture, for bones seen from where the picture has no detail
  const BW = TW >> 3, BH = TH >> 3, blur = new Uint32Array(BW * BH);
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) { let r = 0, g = 0, b = 0; for (let j = 0; j < 8; j += 2) for (let i = 0; i < 8; i += 2) { const c = tex[(y * 8 + j) * TW + x * 8 + i]; r += c & 255; g += c >> 8 & 255; b += c >> 16 & 255; } blur[y * BW + x] = r >> 4 | (g >> 4) << 8 | (b >> 4) << 16; }

  /* ---- one picture ---- */
  const V = [new Float32Array(n * 8), new Float32Array(n * 8)]; // per point: x, y, 1 / distance, light, darkening of the inner side, fog, side seen, facing the viewer
  const LN = 1024, wave = new Float32Array(LN + 2), slope = new Float32Array(LN + 2), CX = 96, CY = 40, caustic = new Float32Array(CX * CY);
  let W = 0, H = 0, top = 0, end = 0, col = new Uint32Array(0), zb = new Float32Array(0), own = new Uint8Array(0), ux0 = 0, ux1 = 0, uy0 = 0, uy1 = 0, x0 = 0, x1 = 0, y0 = 0, y1 = 0;

  function points(side: number, s: Shot, from: number, to: number) {
    const O = V[side], M = side ? -1 : 1, [c0, c1, c2] = s.cam, [R0, R1, R2, R3, R4, R5, R6, R7, R8, R9, R10, R11] = s.view, [a3, a4] = s.sun, cx = W / 2, cy = H / 2;
    for (let i = from, o = from * 8; i < to; i++, o += 8) {
      let x = px[i], y = py[i], z = pz[i], a = nx[i], b = ny[i], c = nz[i]; const g = grp[i];
      if (g && g !== 3) { // a fin that beats
        const q = s.fins[g === 1 ? side : g === 2 ? 2 : 3], p = m.pivot[g === 1 ? 0 : g === 2 ? 1 : 2], dx = x - p[0], dy = y - p[1], dz = z - p[2], far = g === 1 && side ? 1 : 0, e = a, f = b, h = c;
        x = p[0] + far * m.farShift[0] + q[0] * dx + q[1] * dy + q[2] * dz; y = p[1] + far * m.farShift[1] + q[3] * dx + q[4] * dy + q[5] * dz; z = p[2] + q[6] * dx + q[7] * dy + q[8] * dz;
        a = q[0] * e + q[1] * f + q[2] * h; b = q[3] * e + q[4] * f + q[5] * h; c = q[6] * e + q[7] * f + q[8] * h;
      }
      z *= M; c *= M;
      const u = (x + 7) * (LN / 14), j = u | 0, w = u - j, sn = slope[j] + (slope[j + 1] - slope[j]) * w, cs = 1 - sn * sn * (.5 + sn * sn * .125);
      const X = x - sn * z, Z = wave[j] + (wave[j + 1] - wave[j]) * w + cs * z, NX = cs * a - sn * c, NZ = sn * a + cs * c;
      const vz = -(R8 * X + R9 * y + R10 * Z + R11), iz = 1 / vz, sx = cx + s.fx * (R0 * X + R1 * y + R2 * Z + R3) * iz, sy = cy - s.fy * (R4 * X + R5 * y + R6 * Z + R7) * iz;
      O[o] = sx; O[o + 1] = sy; O[o + 2] = iz; if (sx < ux0) ux0 = sx; if (sx > ux1) ux1 = sx; if (sy < uy0) uy0 = sy; if (sy > uy1) uy1 = sy;
      const ex = c0 - X, ey = c1 - y, ez = c2 - Z, il = 1 / Math.sqrt(ex * ex + ey * ey + ez * ez), seen = (-sn * ex + cs * ez) * il * (g > 2 ? -1 : M), e = em[i];
      let r = clamp(Math.max(.16, .92 + .5 * b + .53 * (a3 * NX + a4 * NZ)) * l0[i], .34, 2.3); r += (1 - r) * e;
      const up = clamp((b + .35) * .8, 0, 1); // light dancing on what faces up
      if (up > 0) r *= 1 + (caustic[clamp(((X * 1.25 + y * .45 + 9.6) * 5) | 0, 0, CX - 1) + CX * clamp(((Z * 1.25 + y * .2 + 4) * 5) | 0, 0, CY - 1)] - .5) * .2 * up * up * (3 - 2 * up) * (1 - e);
      const q = clamp((.05 - seen) / .7, 0, 1), far = (vz - home[i]) * .058;
      O[o + 3] = r; O[o + 4] = q * q * (3 - 2 * q) * ins[i]; O[o + 5] = far > 0 ? (far - far * far * .5 + far * far * far * .1667) * (1 - .5 * e) : 0; O[o + 6] = seen; O[o + 7] = (NX * ex + b * ey + NZ * ez) * il;
    }
  }

  /** the light of the parts that are pointed at, at every point (see glow.ts) */
  function lights(s: Shot) {
    for (let i = 0; i < n; i++) {
      const q = order[i] * 4, G = m.glow, a = G[q + 1] & 15, b = G[q + 1] >> 4, k = part[i], x = s.heat[k] * G[q], y = s.heat[a] * G[q + 2], z = s.heat[b] * G[q + 3], v = x + y + z, T = s.tint; hot[i] = v > 255 ? 1 : v / 255;
      if (v > .5) for (let c = 0; c < 3; c++) shade[i * 3 + c] = (T[k][c] * x + T[a][c] * y + T[b][c] * z) / v; else shade[i * 3] = shade[i * 3 + 1] = shade[i * 3 + 2] = 1;
    }
  }

  /** mode 0 = solid, 1 = veil, 2 = the pair of breast fins (both see-through). The loops are written out: this runs 60,000 times per picture */
  function triangles([from, to]: [number, number], side: number, mode: 0 | 1 | 2, inside: boolean, s: Shot) {
    const O = V[side], flip = side ? -1 : 1, FR = FOG[0] * 255, FG = FOG[1] * 255, FB = FOG[2] * 255, K = s.hotK, LG = LIT.gain, LL = LIT.lift * 255, WW = W, T0 = top, T1 = end, C = col, Z = zb, I = own, beat = 1 + LIT.beat * Math.sin(s.t * 2.2), covers = mode === 1 || side === s.near;
    for (let t = from; t < to; t++) {
      const i = ix[t * 3] * 8, j = ix[t * 3 + 1] * 8, k = ix[t * 3 + 2] * 8, ax = O[i], ay = O[i + 1], bx = O[j] - ax, by = O[j + 1] - ay, qx = O[k] - ax, qy = O[k + 1] - ay, area = bx * qy - by * qx, front = area * flip < 0;
      if ((!front && !inside) || area === 0) continue;
      let l = bx < qx ? bx : qx, h = bx > qx ? bx : qx; if (l > 0) l = 0; if (h < 0) h = 0; let X0 = Math.ceil(ax + l - .5), X1 = Math.floor(ax + h - .5); if (X0 > X1) continue;
      l = by < qy ? by : qy; h = by > qy ? by : qy; if (l > 0) l = 0; if (h < 0) h = 0; let Y0 = Math.ceil(ay + l - .5), Y1 = Math.floor(ay + h - .5);
      if (X0 < 0) X0 = 0; if (X1 >= WW) X1 = WW - 1; if (Y0 < T0) Y0 = T0; if (Y1 >= T1) Y1 = T1 - 1; if (X0 > X1 || Y0 > Y1) continue;
      const ia = 1 / area, e1x = qy * ia, e1y = -qx * ia, e2x = -by * ia, e2y = bx * ia, z0 = O[i + 2], z1 = O[j + 2] - z0, z2 = O[k + 2] - z0, o = t * 8, u0 = TC[o], u1 = TC[o + 1], u2 = TC[o + 2], v0 = TC[o + 3], v1 = TC[o + 4], v2 = TC[o + 5], id = tp[t];
      // colour of the triangle: picture x M + A
      const light = (O[i + 3] + O[j + 3] + O[k + 3]) / 3, dark = (O[i + 4] + O[j + 4] + O[k + 4]) / 3, fog = (O[i + 5] + O[j + 5] + O[k + 5]) / 3; let mR = light, mG = light, mB = light, al = 1, pw = 1;
      if (front || mode === 2) { mR *= 1 - .40 * dark; mG *= 1 - .425 * dark; mB *= 1 - .45 * dark; }
      else if (!mode) { const deep = smooth(.15, .60, -(O[i + 7] + O[j + 7] + O[k + 7]) / 3); mR += (.36 - mR) * deep; mG += (.325 - mG) * deep; mB += (.285 - mB) * deep; } // inside the skull
      if (mode === 2) { const b = (O[i + 6] + O[j + 6] + O[k + 6]) / 3; if (id) al = smooth(-.93, -.70, b); else { const q = smooth(.1, -.7, b), w = 1 + .95 * q; mR *= w; mG *= w; mB *= w; pw = 1 - .45 * q; } }
      const tone = K > .005, A = i >> 3, B = j >> 3, E = k >> 3, h0 = tone ? hot[A] : 0, h1 = tone ? hot[B] - h0 : 0, h2 = tone ? hot[E] - h0 : 0, lead = !tone ? A : hot[A] >= hot[B] && hot[A] >= hot[E] ? A : hot[B] >= hot[E] ? B : E, H0 = shade[lead * 3] - BONE[0], H1 = shade[lead * 3 + 1] - BONE[1], H2 = shade[lead * 3 + 2] - BONE[2];
      const keep = 1 - fog, aR = FR * fog, aG = FG * fog, aB = FB * fog;
      mR *= keep; mG *= keep; mB *= keep;
      const cm = mode ? 0 : TC[o + 6] * s.turn, gr = cm > .04 ? TC[o + 7] * cm : 0, sharp = cm > .04 ? 1 - cm : 1;
      for (let y = Y0, dx = X0 + .5 - ax, dy = Y0 + .5 - ay; y <= Y1; y++, dy++) {
        let w1 = dx * e1x + dy * e1y, w2 = dx * e2x + dy * e2y;
        for (let p = (y - T0) * WW + X0, pe = (y - T0) * WW + X1; p <= pe; p++, w1 += e1x, w2 += e2x) {
          if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
          const z = z0 + w1 * z1 + w2 * z2; if (z <= Z[p]) continue;
          const u = (u0 + w1 * u1 + w2 * u2) | 0, v = (v0 + w1 * v1 + w2 * v2) | 0, c = tex[v * TW + u]; let r = c & 255, g = c >> 8 & 255, b = c >> 16 & 255;
          if (gr > 0) { const q = blur[(v >> 3) * BW + (u >> 3)]; r = r * sharp + (q & 255) * gr; g = g * sharp + (q >> 8 & 255) * gr; b = b * sharp + (q >> 16 & 255) * gr; }
          r = r * mR + aR; g = g * mG + aG; b = b * mB + aB;
          if (tone) { // lit like the bones with painted lights / steps back a little (the same formula as the shader)
            const m = r * .35 + g * .45 + b * .2, he = h0 + w1 * h1 + w2 * h2, a = K * he * (m * LG + LL) * beat, d = K * (1 - he) * .86, e = d * .25 + 1 - K, f = d * .75 * m, q = full[m > 511 ? 511 : m | 0];
            r = r * e + f * BONE[0] + (BONE[0] + H0 * q) * a; g = g * e + f * BONE[1] + (BONE[1] + H1 * q) * a; b = b * e + f * BONE[2] + (BONE[2] + H2 * q) * a;
          }
          if (r > 255) r = 255; if (g > 255) g = 255; if (b > 255) b = 255;
          if (mode === 0) { Z[p] = z; C[p] = r | g << 8 | b << 16 | 0xff000000; I[p] = id + 1; continue; }
          let a = (c >>> 24) / 255; if (pw !== 1) a = Math.pow(a, pw); a *= al; if (a < .004) continue;
          const e = C[p], q = 1 - a; C[p] = (r * a + (e & 255) * q) | (g * a + (e >> 8 & 255) * q) << 8 | (b * a + (e >> 16 & 255) * q) << 16 | (255 * a + (e >>> 24) * q) << 24; if (covers && (mode === 1 || a > .5)) I[p] = mode === 1 ? id + 17 : id + 1; // the fin on the side of the viewer covers what is behind it
        }
      }
    }
  }

  /** 2 x 2 samples -> one pixel; enlarged, the fish fades out towards the edge of its window */
  function resolve(out: Uint32Array, ids: Uint8Array, edge: number) {
    const w = W >> 1, h = H >> 1, iw = w >> 1, C = col, soft = edge > 0 ? 2 / edge : 0; out.fill(0); ids.fill(0);
    for (let y = y0 >> 1, first = top >> 1; y < (y1 + 1) >> 1; y++) for (let x = x0 >> 1, o = (y - first) * w + x, p = (y - first) * 2 * W + x * 2, q = p + W, e = (x1 + 1) >> 1; x < e; x++, o++, p += 2, q += 2) {
      const a = C[p], b = C[p + 1], c = C[q], d = C[q + 1]; if ((a | b | c | d) === 0) continue;
      const A = (a >>> 24) + (b >>> 24) + (c >>> 24) + (d >>> 24), r = (a & 255) + (b & 255) + (c & 255) + (d & 255), g = (a >> 8 & 255) + (b >> 8 & 255) + (c >> 8 & 255) + (d >> 8 & 255), l = (a >> 16 & 255) + (b >> 16 & 255) + (c >> 16 & 255) + (d >> 16 & 255);
      if (A === 1020) out[o] = r >> 2 | (g >> 2) << 8 | (l >> 2) << 16 | 0xff000000; else if (A) { const k = 255 / A; out[o] = (r * k) | (g * k) << 8 | (l * k) << 16 | (A >> 2) << 24; }
      if (soft) { const k = Math.min(x, y, w - x, h - y) * soft; if (k < 1) { const s = k * k * (3 - 2 * k), v = out[o]; out[o] = (v & 0xffffff) | ((v >>> 24) * s) << 24; } }
      if (!(x & 1 || y & 1)) ids[((y - first) >> 1) * iw + (x >> 1)] = own[p];
    }
  }

  return {
    paint(s: Shot, out: Uint32Array, ids: Uint8Array) {
      const size = s.w * (s.to - s.from);
      if (s.w !== W || col.length < size) { col = new Uint32Array(size + s.w * 40); zb = new Float32Array(col.length); own = new Uint8Array(col.length); }
      else for (let y = y0 - top; y < y1 - top; y++) { const a = y * W + x0, b = y * W + x1; col.fill(0, a, b); zb.fill(0, a, b); own.fill(0, a, b); }
      W = s.w; H = s.h; top = s.from; end = s.to;
      for (let i = 0; i <= LN + 1; i++) { const x = i * 14 / LN - 7, g = (sway(x + .05, s.t, s.amp) - sway(x - .05, s.t, s.amp)) / .1; wave[i] = sway(x, s.t, s.amp); slope[i] = g / Math.sqrt(1 + g * g); }
      for (let y = 0, q = s.t * .5; y < CY; y++) for (let x = 0; x < CX; x++) { const kx = (x + .5) / 5 - 9.6, ky = (y + .5) / 5 - 4, c = Math.sin(kx * 1.3 + Math.sin(ky * 1.9 + q * 1.2) * 1.1 + q) + Math.sin(ky * 2 + Math.sin(kx * 1.2 - q) * 1.3 - q * .8); caustic[y * CX + x] = 1 / (1 + c * c * 2.2); }
      ux0 = uy0 = 1e9; ux1 = uy1 = -1e9; points(0, s, 0, n); points(1, s, 0, both); points(1, s, finR[0], finR[1]); if (s.hotK > .005) lights(s);
      x0 = clamp(Math.floor(ux0), 0, W); x1 = clamp(Math.ceil(ux1) + 1, 0, W); y0 = clamp(Math.floor(uy0), top, end); y1 = clamp(Math.ceil(uy1) + 1, y0, end);
      const near = s.near, far = 1 - near; // near side first: what it hides is skipped
      triangles(cut.head, near, 0, true, s); triangles(cut.sym, near, 0, false, s); triangles(cut.one, 0, 0, false, s); triangles(cut.head, far, 0, true, s); triangles(cut.sym, far, 0, false, s);
      triangles(cut.fin, far, 2, false, s); triangles(cut.veil, 0, 1, true, s); triangles(cut.fin, near, 2, false, s);
      resolve(out, ids, s.edge);
    },
  };
}
