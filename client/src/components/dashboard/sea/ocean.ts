/**
 * The sea of the dashboard background: a model, not a picture. Waves with the spectrum of a wind sea move by the laws of water waves (deep water: long waves run
 * faster), and the light is followed through them as it is in nature: seen from below, a ray leaves the water only where it meets the surface steeply enough
 * (then the sky and the sun are seen, bent by the wave), everywhere else the surface is a mirror for the dark deep. The same waves gather the sunlight into shafts.
 * This file knows nothing about the page. It also holds the painter for the processor (run by ocean.worker.ts); the graphics card (gpu.ts) uses the same waves, light
 * and formulas, so both show the same sea. No import here: the test (scripts/sea.test.mjs) and the worker read it as it is.
 */
export const N = 128; // the waves are worked out on tiles of N x N points
const TAU = Math.PI * 2, H = N >> 1;

/**
 * The view. All lengths of the picture are in parts of the width of the frame (16:9, laid over the window by SeaBackdrop): f = focal length (a very wide lens),
 * HOR = the horizon below the top of the frame, SUN = where the sun is. DEPTH = metres of water above the camera.
 */
export const F = .235, HOR = .300, SUN = .53, SUN_Y = .034, DEPTH = 4;
/** direction to the sun as (x, y, 1) of the picture, and in the air above the water (unit vector): bent by a flat surface */
export const SX = (SUN - .5) / F, SY = (HOR - SUN_Y) / F, ETA = 1.333;
const sl = ETA / Math.hypot(SX, SY, 1); export const AIR: [number, number, number] = [SX * sl, Math.sqrt(1 - (SX * sl) ** 2 - sl * sl), sl];

/* ---- waves ---- */
const cosT = new Float32Array(H), sinT = new Float32Array(H), rev = new Uint8Array(N);
for (let i = 0; i < H; i++) { cosT[i] = Math.cos(TAU * i / N); sinT[i] = Math.sin(TAU * i / N); }
for (let i = 0; i < N; i++) { let r = 0; for (let b = 1, c = N >> 1; c; b <<= 1, c >>= 1) if (i & b) r |= c; rev[i] = r; }
/** inverse Fourier transform of N x N complex numbers, in place */
export function fft2(re: Float32Array, im: Float32Array) {
  // columns first: whole rows are combined, so the memory is read in order
  for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) for (let x = 0, p = i * N, q = j * N; x < N; x++, p++, q++) { const a = re[p], b = im[p]; re[p] = re[q]; im[p] = im[q]; re[q] = a; im[q] = b; } }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1, step = N / size;
    for (let a = 0; a < N; a += size) for (let k = 0; k < half; k++) { const c = cosT[k * step], s = sinT[k * step]; for (let x = 0, p = (a + k) * N, q = p + half * N; x < N; x++, p++, q++) { const u = re[q] * c - im[q] * s, v = re[q] * s + im[q] * c; re[q] = re[p] - u; im[q] = im[p] - v; re[p] += u; im[p] += v; } }
  }
  for (let y = 0; y < N * N; y += N) {
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { const p = y + i, q = y + j, a = re[p], b = im[p]; re[p] = re[q]; im[p] = im[q]; re[q] = a; im[q] = b; } }
    for (let size = 2; size <= N; size <<= 1) { const half = size >> 1, step = N / size; for (let k = 0; k < half; k++) { const c = cosT[k * step], s = sinT[k * step]; for (let p = y + k; p < y + N; p += size) { const q = p + half, u = re[q] * c - im[q] * s, v = re[q] * s + im[q] * c; re[q] = re[p] - u; im[q] = im[p] - v; re[p] += u; im[p] += v; } } }
  }
}

/** one tile of waves: L metres wide. mss = its mean square slope, s = N x N pairs: slope to the right, slope away from the viewer */
export interface Band { L: number; mss: number; s: Float32Array }
/** three tiles whose sizes have no common measure (so no pattern repeats): swell, waves, ripples. slope = how rough each is */
const BANDS = [{ L: 17.3, from: 0, to: 5.2, slope: .044, along: 2.2, mean: 2.6, wind: 1.45 }, { L: 5.9, from: 5.2, to: 18, slope: .0065, along: 22, mean: 9, wind: 1.42 }, { L: 2.1, from: 18, to: 80, slope: .0075, along: 48, mean: 40, wind: .86 }];
const PEAK = 2.0, SPEED = .55, CREST = .9; // longest waves (radians per metre), slow motion, how sharp the crests are. wind = where they run to (radians, 0 = to the right, half pi = away)

export function createWaves(seed = 11) {
  let r = seed; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(TAU * rnd());
  const SIN = new Float32Array(4096 + 1024); for (let i = 0; i < SIN.length; i++) SIN[i] = Math.sin(TAU * i / 4096);
  const tiles = BANDS.map(({ L, from, to, slope, along, mean, wind }) => {
    const n = N * N, kx = new Float32Array(n), kz = new Float32Array(n), w = new Float32Array(n), a = new Float32Array(n * 4), hr = new Float32Array(n), hi = new Float32Array(n); let sum = 0;
    for (let j = 0, p = 0; j < N; j++) for (let i = 0; i < N; i++, p++) {
      const x = kx[p] = TAU / L * (i < H ? i : i - N), z = kz[p] = TAU / L * (j < H ? j : j - N), k = Math.hypot(x, z); if (k < .01 || k < from || k >= to) continue;
      const turn = Math.cos((Math.atan2(z, x) - wind) / 2) ** 2, v = Math.exp(-1.25 * (PEAK / k) ** 2) / (k * k) * (.01 + turn ** along); // as much slope in every octave, most of it with the wind
      const q = Math.sqrt(v) / k; hr[p] = gauss() * q; hi[p] = gauss() * q; w[p] = Math.sqrt(9.81 * k * (1 + (k / 370) ** 2)) * SPEED * 4096 / TAU; sum += 2 * k * k * (hr[p] * hr[p] + hi[p] * hi[p]);
    }
    const even = Math.sqrt(slope / sum);
    for (let j = 0, p = 0; j < N; j++) for (let i = 0; i < N; i++, p++) { // a wave and the one that runs against it together are a real surface
      const m = ((N - j) % N) * N + (N - i) % N, ar = hr[p] * even, ai = hi[p] * even, br = hr[m] * even, bi = -hi[m] * even; a[p * 4] = ar + br; a[p * 4 + 1] = bi - ai; a[p * 4 + 2] = ai + bi; a[p * 4 + 3] = ar - br;
    }
    const re = new Float32Array(n), im = new Float32Array(n), band: Band = { L, mss: slope, s: new Float32Array(n * 2) };
    return { band, step(t: number) {
      for (let p = 0, q = 0; p < n; p++, q += 4) {
        const x = kx[p], z = kz[p]; if (a[q] === 0 && a[q + 2] === 0) { re[p] = im[p] = 0; continue; }
        const f = (w[p] * t) & 4095, s = SIN[f], c = SIN[f + 1024], u = a[q] * c + a[q + 1] * s, v = a[q + 2] * c + a[q + 3] * s;
        re[p] = -x * v - z * u; im[p] = x * u - z * v; // slope to the right + i x slope away from the viewer: two real tiles in one transform
      }
      fft2(re, im);
      // water crowds together in the crests: they get sharp, the troughs wide (the slopes are carried along by themselves)
      const q = CREST / mean * N / L / 2, s = band.s;
      for (let j = 0, p = 0; j < N; j++) for (let i = 0, up = (j + 127 & 127) * N, dn = (j + 1 & 127) * N; i < N; i++, p++) { const l = j * N + (i + 127 & 127), r = j * N + (i + 1 & 127), a = re[p] * q, b = im[p] * q; s[p * 2] = re[p] - a * (re[r] - re[l]) - b * (re[dn + i] - re[up + i]); s[p * 2 + 1] = im[p] - a * (im[r] - im[l]) - b * (im[dn + i] - im[up + i]); }
    } };
  });
  return { bands: tiles.map((x) => x.band), step(t: number) { for (const x of tiles) x.step(t); } };
}

/* ---- light ---- */
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const table = (n: number, f: (i: number) => number) => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = f(i); return t; };

/** how much light passes the surface from the air into the eye, for the cosine between ray and wave (0..1 in LC steps) and for LS degrees of roughness (0..ROUGH: waves too small to be seen one by one) */
export const LC = 512, LS = 16, ROUGH = .24;
export const pass = (() => {
  const sharp = table(LC * 2, (i) => { const c = (i - LC / 2) / LC, q = 1 - ETA * ETA * (1 - c * c); if (c <= 0 || q <= 0) return 0; const t = Math.sqrt(q), a = (ETA * c - t) / (ETA * c + t), b = (c - ETA * t) / (c + ETA * t); return 1 - .5 * (a * a + b * b); }), out = new Float32Array(LC * LS);
  for (let s = 0; s < LS; s++) for (let i = 0, w = Math.max(.6, ROUGH * s / (LS - 1) * LC), r = Math.ceil(w * 2.6); i < LC; i++) { let v = 0, n = 0; for (let d = -r; d <= r; d++) { const e = Math.exp(-.5 * (d / w) ** 2); v += e * sharp[clamp(i + d + LC / 2, 0, LC * 2 - 1)]; n += e; } out[s * LC + i] = v / n; }
  return out;
})();
/** the sun and its glow, by the distance (squared, 0...5) between the slope of a wave and the slope that would show the sun at this place */
export const SUNS: [number, number][] = [[40, .0016], [4.5, .010], [.60, .08]];
/** the water below as the surface mirrors it, by the height of the mirrored ray (-1 = straight down .. 1): bright towards the horizon, dark below. Green, blue */
export const deep = (() => { const t = new Float32Array(1026 * 2); for (let i = 0; i <= 1025; i++) { const y = Math.min(0, i / 512 - 1), v = (HOR - F * y / Math.sqrt(Math.max(.04, 1 - y * y))) / .5625, a = Math.exp(-.312 * Math.log(1 + Math.exp((v - .60) / .03))); t[i * 2] = .062 * a; t[i * 2 + 1] = .092 * a ** .77; } return t; })();
/** how bright the whole picture is (1 = as the light is worked out). A little less: the figures of the dashboard stand straight on the water */
export const BRIGHT = .68;
/** how much of red, green and blue a metre of water takes away */
export const CLEAR = [.066, .038, .032];
/** the part of the light in the water that lies behind the surface, where the surface is near */
export const HAZE = .56;
/** colour of the sky (light) by its direction from the sun, sideways: white around the sun, blue away from it. x = place in the picture as in SX */
export const sky = (x: number): [number, number, number] => { const a = Math.atan(x) - Math.atan(SX), k = Math.exp(-a * a * 1.7); return [.12 + .80 * k, .33 + .73 * k, .68 + .54 * k]; };
/** how far the light under the sun reaches to the sides (u = part of the width) */
export const side = (u: number) => Math.exp(-((u - SUN) ** 2) * 9);
/** thin clouds: a tile of CN x CN, 0.7...1.25 */
export const CN = 64, clouds = (() => { let r = 77; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, w = Array.from({ length: 26 }, () => { const x = Math.floor(rnd() * 11) - 5, y = Math.floor(rnd() * 11) - 5; return [x, y, rnd() * TAU, 1 / Math.max(1, Math.hypot(x, y)) ** 1.1]; }); return table(CN * CN, (p) => { let v = 0; for (const [x, y, f, a] of w) v += a * Math.sin(TAU * (x * (p % CN) + y * (p / CN | 0)) / CN + f); return .98 + .36 * Math.tanh(v * .6); }); })();

/** the light in the open water, on a grid laid over the frame (u = 0..1, v = 0..VMAX of its height) */
export const GW = 256, GH = 176, VMAX = 1.2;
/** shafts: brightness along a line that runs from the sun outwards. TA angles, TK reaches (how far the eye sees along the line) */
const TA = 512, TR = 44, TK = 12, KMIN = .05, KSTEP = 1.6, ANGLE = 2.2, TF = 14, FW = 150, FH = 72, F0 = 60; // FW x FH = the part of the grid (from column F0) where the sun can glitter

export function createLight(bands: Band[]) {
  const n = GW * GH, base = new Float32Array(n * 3), ray = new Float32Array(n * 3), at = new Float32Array(n * 2), grid = new Float32Array(n * 3), beam = new Float32Array(N * N), fan = new Float32Array((TA + 1) * TK), thin = new Float32Array(TA + 1), rays = new Float32Array(TA + 1), close = new Float32Array(n), spot = new Float32Array(FW * FH * 9), flare = [new Float32Array(n), new Float32Array(n)], glint = new Float32Array(n);
  for (let j = 0, p = 0; j < GH; j++) for (let i = 0; i < GW; i++, p++) {
    const u = i / (GW - 1), v = j / (GH - 1) * VMAX, d = u - SUN, x = (u - .5) / F, y = (HOR - v * .5625) / F;
    // the colour of the water: turquoise under the sun, navy to the sides, near black in the deep; under the sun bright with mist
    const a = Math.exp(-(14 - 5 * smooth(.6, .95, v)) * d * d - .312 * Math.log(1 + Math.exp((v - .645) / .03))), rho = Math.hypot(d, v * .5625 - SUN_Y), glow = .060 * Math.exp(-rho * rho / .045), mist = .070 * Math.exp(-d * d * 22) * Math.exp(-(((v - .34) / .16) ** 2));
    base[p * 3] = .002 * a + glow * .34 * Math.exp(-d * d * 8) + mist * .74; base[p * 3 + 1] = .104 * a + glow * .85 + mist; base[p * 3 + 2] = .172 * a ** .77 + glow + mist;
    // shafts are seen from under the surface down to where the light ends: white above, turquoise below
    const veil = [[.572, .02, .024, .070], [.625, .035, .020, .034], [.30, -.05, .026, .024]].reduce((m, [x, lean, wide, b]) => { const k = (v * .5625 - .20) / .30; return m + b * Math.exp(-(((u - x - lean * k) / wide) ** 2)) * smooth(-.08, .22, k) * (1 - smooth(.35, 1.1, k)); }, 0);
    const wx = (x * SY - y * SX) / SY, wz = (SY - y) / SY, w = Math.hypot(wx, wz) + 1e-4, turn = Math.atan2(wx, wz), len = Math.hypot(x, y, 1), k = Math.max(.12 * len + .16 * Math.max(0, -y), y / DEPTH * 1.2) / w;
    const s = a * smooth(-.05, .14, v) * (1 - .85 * smooth(1.05, 1.65, Math.abs(turn))) * (1 + .9 * Math.exp(-(((v - .20) / .12) ** 2) - d * d * 30)), white = Math.exp(-(((v - .24) / .25) ** 2)) * Math.exp(-d * d * 20); ray[p * 3] = .098 * s * white + veil * (.12 + .62 * white); ray[p * 3 + 1] = (.086 + .046 * white) * s + veil; ray[p * 3 + 2] = (.100 + .036 * white) * s + veil * .98;
    close[p] = .46 * smooth(.015, .08, rho) * Math.exp(-((rho / .23) ** 2)) * smooth(-.02, .10, v) * Math.exp(-d * d * 14) * (1 - smooth(1.05, 1.65, Math.abs(Math.atan2(x * SY - y * SX, SY - y)))); // and fine rays right under the sun
    at[p * 2] = clamp((turn / ANGLE * .5 + .5) * TA, 0, TA - .001); at[p * 2 + 1] = clamp(Math.log(k / KMIN) / Math.log(KSTEP), 0, TK - 1.001);
  }
  for (let j = 0, p = 0; j < FH; j++) for (let i = 0; i < FW; i++, p += 9) { // the places where the glitter of the sun is measured
    const x = ((i + F0) / (GW - 1) - .5) / F, y = (HOR - (j + .5) / (GH - 1) * VMAX * .5625) / F, len = Math.hypot(x, y, 1), z = DEPTH / y, k = ETA / len, ny = Math.max(.02, k * y - AIR[1]);
    spot.set([x, y, 1 / len, (AIR[0] - k * x) / ny, (AIR[2] - k) / ny, (z * x / bands[0].L + 64) * N, (z / bands[0].L + 64) * N, (z * x / bands[1].L + 64) * N, (z / bands[1].L + 64) * N], p);
  }
  const R = Array.from({ length: TR }, (_, i) => .12 * (1.155 ** i - 1)), W = new Float32Array(TR * TK), dir = Array.from({ length: TA + 1 }, (_, i) => { const a = (i / TA * 2 - 1) * ANGLE; return [Math.sin(a), Math.cos(a)]; });
  for (let k = 0; k < TK; k++) { const q = KMIN * KSTEP ** k; let sum = 0; for (let i = 0; i < TR; i++) sum += W[k * TR + i] = Math.exp(-q * R[i]) * ((R[Math.min(TR - 1, i + 1)] - R[Math.max(0, i - 1)]) / 2); for (let i = 0; i < TR; i++) W[k * TR + i] /= sum; }
  /** spreads the glitter like a lens does: each pass runs to and fro along rows and columns */
  const spread = (src: Float32Array, out: Float32Array, keep: number) => {
    const g = 1 - keep, rows = GH >> 1; for (let j = 0; j < rows; j++) { let v = 0; for (let p = j * GW, e = p + GW; p < e; p++) out[p] = v = v * keep + src[p] * g; v = 0; for (let p = j * GW + GW - 1; p >= j * GW; p--) { out[p] += v; v = (v + src[p] * g) * keep; } }
    for (let p = GW, e = rows * GW; p < e; p++) out[p] = out[p] * g + out[p - GW] * keep; for (let p = (rows - 1) * GW - 1; p >= 0; p--) out[p] = out[p] * g + out[p + GW] * keep;
  };
  let started = false;
  return { grid, step() {
    // a wave is a lens: where the surface curves down the light is gathered, beside it is shade
    const { s: S, L } = bands[0], g = N / L * .426, q = N / L; let mean = 0;
    for (let j = 0, p = 0; j < N; j++) for (let i = 0, up = (j + 126 & 127) * N, dn = (j + 2 & 127) * N; i < N; i++, p++) { const b = Math.exp(-g * (S[(j * N + (i + 2 & 127)) * 2] - S[(j * N + (i + 126 & 127)) * 2] + S[(dn + i) * 2 + 1] - S[(up + i) * 2 + 1])); mean += beam[p] = b > 6 ? 6 : b; }
    mean = N * N / mean; const ox = DEPTH * SX / SY * q + N * 64, oz = DEPTH / SY * q + N * 64; fan.fill(0);
    for (let a = 0; a <= TA; a++) {
      const [dx, dz] = dir[a];
      for (let i = 0; i < TR; i++) {
        const x = ox + dx * R[i] * q, z = oz + dz * R[i] * q, xi = x | 0, zi = z | 0, fx = x - xi, fz = z - zi, x0 = xi & 127, x1 = xi + 1 & 127, z0 = (zi & 127) * N, z1 = (zi + 1 & 127) * N;
        const b = ((beam[z0 + x0] * (1 - fx) + beam[z0 + x1] * fx) * (1 - fz) + (beam[z1 + x0] * (1 - fx) + beam[z1 + x1] * fx) * fz) * mean; for (let k = 0, o = a * TK, w = i; k < TK; k++, w += TR) fan[o + k] += W[w] * b;
      }
    }
    // the smaller waves draw finer rays, close to the sun
    { const { s: S, L } = bands[1], g = N / L * .20, q = N / L, ox = DEPTH * SX / SY * q + N * 64, oz = DEPTH / SY * q + N * 64; let sum = 0;
      for (let a = 0; a <= TA; a++) { let v = 0; for (let i = 1; i <= TF; i++) { const d = i * .11 * q, x = ox + dir[a][0] * d & 127, z = (oz + dir[a][1] * d & 127) * N, l = z + (x + 126 & 127), r = z + (x + 2 & 127), up = (z + N * 126 & N * N - 1) + x, dn = (z + N * 2 & N * N - 1) + x; v += Math.exp(-g * (S[r * 2] - S[l * 2] + S[dn * 2 + 1] - S[up * 2 + 1])); } sum += thin[a] = v; }
      const k = (TA + 1) / sum; for (let a = 0; a <= TA; a++) { let v = 0; for (let d = -3; d <= 3; d++) v += thin[clamp(a + d, 0, TA)] * (4 - Math.abs(d)); v = v / 16 * k - .75; rays[a] = started ? rays[a] * .7 + v * .3 : v; } }
    // where the waves show the sun just now
    const A = bands[0].s, B = bands[1].s, soft = 5 * LC;
    for (let j = 0, p = 0; j < FH; j++) for (let i = 0, o = j * GW + F0; i < FW; i++, p += 9, o++) {
      const a = ((spot[p + 6] & 127) * N + (spot[p + 5] & 127)) * 2, b = ((spot[p + 8] & 127) * N + (spot[p + 7] & 127)) * 2, hx = A[a] + B[b], hz = A[a + 1] + B[b + 1], c = (spot[p + 1] - hx * spot[p] - hz) * spot[p + 2] / Math.sqrt(1 + hx * hx + hz * hz), T = c > 0 ? pass[soft + ((c * 511) | 0)] : 0, ex = hx - spot[p + 3], ez = hz - spot[p + 4], v = T * Math.exp(-(ex * ex + ez * ez) * 95);
      glint[o] = started ? glint[o] * .55 + v * .45 : v;
    }
    started = true; spread(glint, flare[0], .55); spread(glint, flare[1], .885); const [near, far] = flare, half = (GH >> 1) * GW;
    for (let p = 0, o = 0; p < n; p++, o += 3) {
      const a = at[p * 2], k = at[p * 2 + 1], ai = a | 0, ki = k | 0, fa = a - ai, fk = k - ki, t = ai * TK + ki, s = (fan[t] * (1 - fk) + fan[t + 1] * fk) * (1 - fa) + (fan[t + TK] * (1 - fk) + fan[t + TK + 1] * fk) * fa, d = s - .42, l = .62 + .38 * s, e = p < half ? near[p] * 7 : 0, m = (p < half ? far[p] * 3.4 : 0) + close[p] * (rays[ai] * (1 - fa) + rays[ai + 1] * fa);
      const r = base[o] * l + ray[o] * d + e * .96 + m * .66, y = base[o + 1] * l + ray[o + 1] * d + e + m * .97, b = base[o + 2] * l + ray[o + 2] * d + e * .97 + m; grid[o] = r > 0 ? r : 0; grid[o + 1] = y > 0 ? y : 0; grid[o + 2] = b > 0 ? b : 0;
    }
  } };
}

/* ---- what drifts in the water ---- */
/** specks (they shine where a shaft of light meets them; a few close to the lens are large and soft), a veil of the finest bubbles under the sun, air bubbles that rise in
 * loose chains and flecks of foam on the surface. list: x, y, radius (parts of the frame's width), light, kind: 0 speck, 1 bubble, below 0 = a fleck, how flat it lies */
export function createDrift(seed = 41) {
  let r = seed; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, bell = () => (rnd() + rnd() + rnd() + rnd() - 2) * .87, S = 560, V = 620, K = 40, E = 330, list = new Float32Array((S + V + K + E) * 5), chains = [[-.35, 2.6], [.55, 3.4], [-1.6, 4.2], [1.9, 3.6]], turn = (x: number) => x - Math.floor(x);
  const specks = Array.from({ length: S }, (_, i) => { const near = i < 16, z = near ? .30 + .25 * rnd() : .9 + 7 * rnd() ** 1.3; return { z, x: i % 3 ? (rnd() - .5) * 4.6 : SX + bell() * .8, y: rnd(), v: .010 + .025 * rnd(), p: rnd() * TAU, r: near ? .0016 + .0016 * rnd() : .0011 + .0042 * rnd() ** 4, a: near ? .07 + .08 * rnd() : .55 + .9 * rnd() }; });
  const veil = Array.from({ length: V }, (_, i) => { const c = i % 5 < 3 ? 0 : i % 5 < 4 ? 1 : 2; return { x: [.572, .625, .30][c] + bell() * [.026, .024, .030][c], y: rnd(), lean: [.02, .035, -.05][c], v: .006 + .010 * rnd(), p: rnd() * TAU, r: .00042 + .00050 * rnd() ** 2, a: .45 + .85 * rnd() }; });
  const bubbles = Array.from({ length: K }, (_, i) => { const [x, z] = chains[i % 4]; return { z: z * (.9 + .2 * rnd()), x: x / z + (rnd() - .5) * .10, o: rnd(), v: .030 + .026 * rnd(), r: .003 + .007 * rnd() ** 2.5, p: rnd() * TAU }; });
  const foam = Array.from({ length: E }, (_, i) => { const z = 5.2 + 17 * rnd() ** 1.5; return { z, x: (i % 4 ? SX + bell() * .62 : (rnd() - .5) * 3.4) * z, p: rnd() * TAU, r: .010 + .034 * rnd() ** 3, a: .5 + .9 * rnd() }; });
  return { list, step(t: number, grid: Float32Array) {
    const lit = (x: number, y: number) => { const i = clamp(Math.round(x * (GW - 1)), 0, GW - 1), j = clamp(Math.round(y / .5625 / VMAX * (GH - 1)), 0, GH - 1); return grid[(j * GW + i) * 3 + 1]; }; let o = 0; const put = (x: number, y: number, r: number, a: number, k: number) => { list[o] = x; list[o + 1] = y; list[o + 2] = r; list[o + 3] = a; list[o + 4] = k; o += 5; };
    for (const s of specks) { const u = turn((.5 + F * (s.x + .035 * Math.sin(t * .21 + s.p) + .012 * t / s.z) + .08) / 1.16) * 1.16 - .08, y = .74 * turn(s.y - t * s.v / s.z * .4) - .03; put(u, y, s.r / s.z * F * 1.9, s.a * (.05 + 5.5 * lit(u, y)) * (.75 + .25 * Math.sin(t * 1.3 + s.p * 3)), 0); } // a slow current carries them along
    for (const s of veil) { const k = turn(s.y - t * s.v), y = .20 + .30 * k, u = s.x + s.lean * k + .004 * Math.sin(t * .5 + s.p) + .003 * Math.sin(t * .23 + k * 9); put(u, y, s.r, s.a * Math.min(1, k * 5, (1 - k) * 3) * (.10 + 5 * lit(u, y)) * (.6 + .4 * Math.sin(t * 2.2 + s.p * 5)), 0); }
    for (const b of bubbles) { const k = turn(b.o + t * b.v), y = .66 - k * .62, u = .5 + F * (b.x + .02 * Math.sin(t * 2.1 + b.p + k * 30) / b.z); put(u, y, b.r * (.7 + .5 * k) / b.z * F, Math.min(1, k * 8, (1 - k) * 6) * (.10 + 3.2 * lit(u, y)), 1); }
    for (const e of foam) { const z = e.z + .10 * Math.sin(t * .8 + e.p), y = DEPTH / z, u = .5 + F * (e.x + .12 * Math.sin(t * .6 + e.p * 2)) / z, v = HOR - F * (y + .10 * Math.sin(t * .9 + e.x * 1.7 + z) / z), w = Math.sin(t * 1.7 + e.p * 7); put(u, v, e.r / z * F, e.a * Math.max(0, .35 + .65 * w) * Math.exp(-z * .055) * (.35 + 6 * lit(u, v)), -Math.max(.30, y * .9)); }
  } };
}

/* ---- the processor painter ---- */
/** one picture: w x h px; x, y = the upper left corner of the frame and s = its width, in px of this picture; t = seconds */
export interface View { w: number; h: number; x: number; y: number; s: number; t: number }
const STEP = 8; // what changes slowly along a row is worked out every 8 px

export function createSeaPainter() {
  const waves = createWaves(), light = createLight(waves.bands), drift = createDrift(), B = waves.bands, G = light.grid, size = B.map((b) => N / b.L), sums = B.map(() => new Float32Array(N * (N + 1) * 2)), lines = B.map(() => new Float64Array((N + 1) * 2));
  const suns = table(2048, (i) => SUNS.reduce((v, [a, w]) => v + a * Math.exp(-i / 4096 / w), 0)), fog = CLEAR.map((c) => table(2049, (i) => Math.exp(-c * i / 16))), deepG = table(1026, (i) => deep[i * 2]), deepB = table(1026, (i) => deep[i * 2 + 1]);
  let q = 5; const noise = table(4096, () => (q = q * 16807 % 2147483647) / 2147483647), grainy = Int32Array.from(noise, (v) => v * 65536), wide = table(LC, (i) => { const c = i / (LC - 1); return Math.sqrt(Math.max(0, 1 - ETA * ETA * (1 - c * c))) - ETA * c; }); // how a ray turns on its way out
  const least = Array.from({ length: LS }, (_, s) => { let i = 0; while (pass[s * LC + i] < .004) i++; return i / LC; }); // steeper than this, light comes through
  const shown = table(4097, (i) => { const x = i / 1024, l = x * x * BRIGHT; return 255 * (l / (1 + l ** 2.4) ** (1 / 2.4)) ** (1 / 2.2); }), show = (v: number) => shown[Math.min(4096, Math.sqrt(v) * 1024 | 0)]; // light -> 0...255
  /** the slopes of a tile along one row of the picture: the mean over the strip of sea the row covers (in points of the tile), so far waves do not flicker and near ones stay sharp */
  const strip = (b: number, from: number, width: number) => {
    const l = lines[b], T = B[b].s, fa = Math.floor(from), ka = from - fa, ra = (fa & 127) * N * 2;
    if (width <= 1) for (let x = 0, r = (fa + 1 & 127) * N * 2, e = N * 2; x < e; x++) l[x] = T[ra + x] * (1 - ka) + T[r + x] * ka;
    else { const P = sums[b], to = from + width, fb = Math.floor(to), kb = to - fb, rb = (fb & 127) * N * 2, turns = (fb >> 7) - (fa >> 7), all = N * N * 2, w = 1 / width; for (let x = 0, e = N * 2; x < e; x++) l[x] = (P[rb + x] - P[ra + x] + kb * T[rb + x] - ka * T[ra + x] + turns * P[all + x]) * w; }
    l[N * 2] = l[0]; l[N * 2 + 1] = l[1];
  };
  // per 8 px along a row: place, its share of the grid, sky, light at the sides; and what is worked out for each row
  let key = '', cols = 0, W = 0, hx = new Float64Array(0), hz = new Float64Array(0); const col = Array.from({ length: 8 }, () => new Float64Array(0)), row = Array.from({ length: 20 }, () => new Float64Array(0));
  const columns = ({ w, x, s }: View) => {
    cols = Math.ceil(w / STEP) + 1; W = w; hx = new Float64Array(w + 8); hz = new Float64Array(w + 8); for (let i = 0; i < col.length; i++) col[i] = new Float64Array(cols); for (let i = 0; i < row.length; i++) row[i] = new Float64Array(cols + 1);
    for (let i = 0; i < cols; i++) { const u = (i * STEP + .5 - x) / s, X = (u - .5) / F; col[0][i] = X; col[1][i] = clamp(u * (GW - 1), 0, GW - 1.001); [col[2][i], col[3][i], col[4][i]] = sky(X); col[5][i] = side(u); col[6][i] = side(u) ** .77; col[7][i] = Math.sqrt(1 + X * X); }
  };
  /** adds the slopes of one tile to the row. Long waves change little from px to px: they are looked up every 2...8 px */
  const wave = (b: number, u: number, d: number, first: boolean) => {
    const l = lines[b], sx = hx, sz = hz, n = d * 8 < .9 ? 8 : d * 4 < .9 ? 4 : d * 2 < .9 ? 2 : 1, z = 1 / n, dn = d * n; let k = u | 0, f = u - k, a = (k & 127) << 1, x = l[a] + (l[a + 2] - l[a]) * f, y = l[a + 1] + (l[a + 3] - l[a + 1]) * f; if (first) { sx.fill(0); sz.fill(0); }
    if (n === 1) { for (let i = 0; i < W; i++, u += d) { k = u | 0; f = u - k; a = (k & 127) << 1; const p = l[a], q = l[a + 1]; sx[i] += p + (l[a + 2] - p) * f; sz[i] += q + (l[a + 3] - q) * f; } return; }
    for (let i = 0; i < W; i += n) { u += dn; k = u | 0; f = u - k; a = (k & 127) << 1; const p = l[a] + (l[a + 2] - l[a]) * f, q = l[a + 1] + (l[a + 3] - l[a + 1]) * f, dx = (p - x) * z, dy = (q - y) * z; for (let j = i, e = i + n; j < e; j++, x += dx, y += dy) { sx[j] += x; sz[j] += y; } x = p; y = q; }
  };
  /** a row of open water: only the light on the grid. The numbers run as 65536 per step of the screen */
  const water = (p: number, m: number, out: Uint32Array) => {
    const [DR, DG, DB] = row, K = 65536 / STEP, D = grainy;
    for (let c = 0, i = 0; i < W; c++) {
      let r = DR[c] * 65536 | 0, g = DG[c] * 65536 | 0, b = DB[c] * 65536 | 0; const e = i + STEP < W ? i + STEP : W, dr = (DR[c + 1] - DR[c]) * K | 0, dg = (DG[c + 1] - DG[c]) * K | 0, db = (DB[c + 1] - DB[c]) * K | 0;
      for (; i < e; i++, m++, r += dr, g += dg, b += db) { const d = D[m & 4095]; out[p + i] = r + d >> 16 | g + d >> 8 & 0xff00 | b + d & 0xff0000 | 0xff000000; }
    }
  };
  /** a row of the surface seen from below */
  const surface = (p: number, m: number, yy: number, shift: number, out: Uint32Array) => {
    const [DR, DG, DB, AR, AG, AB, HG, HB, LEN, RX, RZ, TR, TG, TB, RO, MG, MB, CR, CG, CB] = row, X = col[0], S0 = hx, S1 = hz, C = clouds, z = 1 / STEP;
    for (let c = 0, i = 0; i < W; c++) {
      const e = i + STEP < W ? i + STEP : W, first = i, ro = RO[c] | 0, lut = ro * LC, low = least[ro], len = (LEN[c] + LEN[c + 1]) * .5, l5 = len * 512, hg = HG[c], hb = HB[c], dx = (X[c + 1] - X[c]) * z, dr = (DR[c + 1] - DR[c]) * z, dg = (DG[c + 1] - DG[c]) * z, db = (DB[c + 1] - DB[c]) * z; let x = X[c], r = DR[c], g = DG[c], b = DB[c];
      for (; i < e; i++, m++, x += dx, r += dr, g += dg, b += db) {
        const sx = S0[i], sz = S1[i], s2 = sx * sx + sz * sz, n = 1 - s2 * (.5 - s2 * (.375 - s2 * .29)), lean = yy - sx * x - sz, k = lean * len * n, bk = (yy - 2 * lean * n * n) * l5 + 512, back = bk > 1025 ? 1025 : bk < 0 ? 0 : bk | 0, d = noise[m & 4095]; // a very steep wave can point past the end of the table: no green and blue there = a red dot
        if (k < low) { out[p + i] = r + d | (g + hg * deepG[back] + d | 0) << 8 | (b + hb * deepB[back] + d | 0) << 16 | 0xff000000; continue; } // a mirror for the deep
        // through the surface: sky, thin clouds and the sun
        const ki = k > .999 ? 511 : k * 511 | 0, T = pass[lut + ki], M = 1 - T, w = wide[ki] * n, ox = ETA * x * len - w * sx, oz = ETA * len - w * sz, cl = C[((oz * 21 + shift & 63) << 6) + (ox * 21 + shift * .6 & 63)] * T, j = (i - first) * z, ex = sx - RX[c] - (RX[c + 1] - RX[c]) * j, ez = sz - RZ[c] - (RZ[c + 1] - RZ[c]) * j, q = ex * ex + ez * ez, S = q < .5 ? suns[(q * 4096) | 0] * T : 0;
        const h = 1 - j, D = c + 1, R = Math.sqrt(AR[c] * h + AR[D] * j + (CR[c] * h + CR[D] * j) * cl + S * TR[c]) * 1024, P = Math.sqrt(AG[c] * h + AG[D] * j + (CG[c] * h + CG[D] * j) * cl + S * .96 * TG[c] + M * MG[c] * deepG[back]) * 1024, Q = Math.sqrt(AB[c] * h + AB[D] * j + (CB[c] * h + CB[D] * j) * cl + S * .90 * TB[c] + M * MB[c] * deepB[back]) * 1024;
        out[p + i] = shown[R > 4096 ? 4096 : R | 0] + d | (shown[P > 4096 ? 4096 : P | 0] + d | 0) << 8 | (shown[Q > 4096 ? 4096 : Q | 0] + d | 0) << 16 | 0xff000000;
      }
    }
  };
  /** specks and bubbles, on top */
  const dots = ({ w, h, x: X, y: Y, s }: View, out: Uint32Array) => {
    const D = drift.list;
    for (let o = 0; o < D.length; o += 5) {
      const cx = D[o] * s + X, cy = D[o + 1] * s + Y, r = Math.max(.7, D[o + 2] * s), a = D[o + 3] * Math.min(1, (D[o + 2] * s / .7) ** 1.5), kind = D[o + 4], flat = kind < 0 ? -kind : 1, x0 = Math.max(0, Math.floor(cx - r - 1)), x1 = Math.min(w - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r - 1)), y1 = Math.min(h - 1, Math.ceil(cy + r)); if (a < .02) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = (x + .5 - cx) / r, dy = (y + .5 - cy) / r / flat, d = Math.sqrt(dx * dx + dy * dy), soft = clamp((1 - d) * r + .5, 0, 1); if (soft <= 0) continue;
        let v = kind > .5 ? soft * (.10 + .80 * smooth(.45, .95, d) * (.55 - .45 * dy) + 1.3 * smooth(.5, .1, Math.hypot(dx + .28, dy + .42))) : r > 3 && flat === 1 ? soft * (.8 + .2 * d) : soft * (1 - .55 * d); v *= a; if (v < .01) continue; if (v > 1) v = 1;
        const p = y * w + x, c = out[p], R = c & 255, g = c >> 8 & 255, b = c >> 16 & 255; out[p] = (R + (236 - R) * v) | (g + (252 - g) * v) << 8 | (b + (255 - b) * v) << 16 | 0xff000000;
      }
    }
  };
  return { waves, light, drift, paint(o: View, out: Uint32Array) {
    const { w, h, x: X, y: Y, s, t } = o, k_ = `${w}|${X}|${s}`; if (k_ !== key) { key = k_; columns(o); } waves.step(t); light.step(); drift.step(t, G);
    B.forEach((b, i) => { const P = sums[i], T = b.s; for (let p = 0; p < N * N * 2; p++) P[p + N * 2] = P[p] + T[p]; });
    const gy = (GH - 1) / (s * .5625 * VMAX), [cx, ca, cr, cg, cb, cs, ct, cw] = col, [DR, DG, DB, AR, AG, AB, HG, HB, LEN, RX, RZ, TR, TG, TB, RO, MG, MB, CR, CG, CB] = row, [fr, fg, fb] = fog; let was = false;
    for (let j = 0; j < h; j++) {
      const py = j + .5 - Y, yy = (HOR - py / s) / F, gv = clamp(py * gy, 0, GH - 1.001), gj = gv | 0, gf = gv - gj, r0 = gj * GW * 3, r1 = r0 + GW * 3, start = (j * 1237) & 4095, open_ = yy < .012, Z = open_ ? 1 : DEPTH / yy;
      if (!(j & 1) || open_ !== was) for (let c = 0; c < cols; c++) { // the slow part: for every second row
        const a = ca[c], k = a | 0, f = a - k, u = r0 + k * 3, v = r1 + k * 3, m0 = (1 - f) * (1 - gf), m1 = f * (1 - gf), m2 = (1 - f) * gf, m3 = f * gf; let r = G[u] * m0 + G[u + 3] * m1 + G[v] * m2 + G[v + 3] * m3, g = G[u + 1] * m0 + G[u + 4] * m1 + G[v + 1] * m2 + G[v + 4] * m3, b = G[u + 2] * m0 + G[u + 5] * m1 + G[v + 2] * m2 + G[v + 5] * m3;
        if (!open_) {
          const x = cx[c], len = 1 / Math.sqrt(1 + x * x + yy * yy), path = Math.min(2047, Z / len * 16) | 0, k = ETA * len, ny = Math.max(.02, k * yy - AIR[1]), tr = fr[path], tg = fg[path], tb = fb[path]; r *= 1 - tr * HAZE; g *= 1 - tg * HAZE; b *= 1 - tb * HAZE;
          LEN[c] = len; RX[c] = (AIR[0] - k * x) / ny; RZ[c] = (AIR[2] - k) / ny; TR[c] = tr; TG[c] = tg; TB[c] = tb; CR[c] = cr[c] * tr; CG[c] = cg[c] * tg; CB[c] = cb[c] * tb; MG[c] = cs[c] * tg; MB[c] = ct[c] * tb; AR[c] = r; AG[c] = g; AB[c] = b; DR[c] = show(r); const G0 = DG[c] = show(g), B0 = DB[c] = show(b); HG[c] = (show(g + MG[c] * .04) - G0) * 25; HB[c] = (show(b + MB[c] * .06) - B0) * 16.7;
        } else { DR[c] = show(r); DG[c] = show(g); DB[c] = show(b); }
      }
      was = open_;
      if (open_) { water(j * w, start, out); continue; }
      // the surface: a strip of sea at one distance Z, za..zb wide
      const hp = .5 / s / F, za = DEPTH / (yy + hp), zb = DEPTH / Math.max(.004, yy - hp), px = Z / (s * F), mid = (za + zb) / 2; let lost = 0;
      for (let b = 0; b < 3; b++) { const small = b === 2 ? .12 : b === 1 ? .55 : 2.4, keep = 1 / (1 + (px * 2.2 / small) ** 2 + ((zb - za) * .7 / small) ** 2), d = size[b], width = Math.max(1, (zb - za) * d); lost += B[b].mss * (1 - keep); if (!b || keep > .08) { strip(b, mid * d + 64 * N - width / 2, width); wave(b, (.5 - X - s * .5) * px * d + 64 * N, px * d, !b); } }
      const rough = Math.sqrt(lost * .5 + .00002) / ROUGH * (LS - 1); for (let c = 0; c < cols; c++) RO[c] = Math.min(LS - 1, rough * cw[c] * LEN[c] + .5);
      surface(j * w, start, yy, t * .35, out);
    }
    dots(o, out);
  } };
}
