/** Colour themes of the 3D cat (CatScene). Colours are sRGB hex.
 *  A patch is an ellipse painted on a sphere's texture: [colour, u, v, radius u, radius v, rotation?]
 *  (u: 0 = the cat's right side seen from the front, .25 = front, .5 = its left side, .75 = back; v: 0 = top, 1 = bottom). */
export type CatPatch = [string, number, number, number, number, number?];

export interface CatTheme {
  key: string;
  label: string;
  base: string; // main fur colour
  head?: CatPatch[];
  body?: CatPatch[];
  arm?: CatPatch[];
  tail: string; // tail colour
  tailBands?: [number, number, string][]; // bands along the tail: from, to (0..1), colour
  tip: string; // tail tip
  earL: string;
  earR: string;
  accent: string; // ear rings, antenna stem (and the collar unless `collar` is set)
  collar?: string;
  face: string; // the screen
  feature?: string; // eyes / mouth; omitted = they follow the emotion colour
}

const stripes = (col: string, us: number[], v: number, rv: number, w = 0.018): CatPatch[] => us.map((u) => [col, u, v, w, rv]);

/** tiger stripes: tapered bars at each centre u and height v, tilted down toward the front on the right-hand side and mirrored on the left */
const tiger = (col: string, us: number[], vs: number[], ru: number, rv: number, tilt: number): CatPatch[] =>
  us.flatMap((u) => vs.flatMap((v, i): CatPatch[] => {
    const t = u < 0.25 ? -tilt : u > 0.25 && u < 0.5 ? tilt : 0, du = (i % 2 ? 0.012 : -0.012);
    return [[col, u + du, v, ru, rv, t], [col, u + du + (u < 0.25 ? 0.05 : -0.05), v + rv * 1.6, ru * 0.45, rv * 0.6, t]];
  }));
const TIGER = '#1f242c';

const CAL_O = '#c0661c', CAL_B = '#141011';

export const CAT_THEMES: CatTheme[] = [
  {
    key: 'calico', label: 'สามสี หน้าน้ำตาลเข้ม', base: '#fbf8f3',
    head: [[CAL_O, 0.1, 0.2, 0.16, 0.28, 0.2], [CAL_B, 0.41, 0.17, 0.15, 0.26, -0.2], [CAL_O, 0.74, 0.32, 0.17, 0.36], [CAL_B, 0.92, 0.12, 0.08, 0.16]],
    body: [[CAL_O, 0.06, 0.32, 0.12, 0.2, 0.3], [CAL_B, 0.47, 0.62, 0.11, 0.2, 0.4], [CAL_O, 0.47, 0.2, 0.08, 0.12], [CAL_O, 0.74, 0.45, 0.17, 0.4], [CAL_B, 0.66, 0.15, 0.08, 0.12]],
    arm: [[CAL_O, 0.25, 0.4, 0.15, 0.12], [CAL_O, 0.75, 0.35, 0.14, 0.14]],
    tail: CAL_O, tailBands: [[0.47, 0.6, CAL_B], [0.77, 0.86, CAL_B]], tip: CAL_B,
    earL: '#b85d18', earR: CAL_B, accent: '#b85d18', collar: '#dc2626', face: '#3b2a20', feature: '#ffffff',
  },
  {
    key: 'orange', label: 'ส้มลายสลิด', base: '#e2781f',
    head: stripes('#9a4610', [0.2, 0.25, 0.3, 0.7, 0.75, 0.8], 0.06, 0.1),
    body: [['#fff3df', 0.25, 0.62, 0.11, 0.38], ...stripes('#9a4610', [0.0, 0.05, 0.1, 0.4, 0.45, 0.5, 0.62, 0.72, 0.82, 0.92], 0.3, 0.2, 0.014)],
    arm: [['#fff3df', 0.25, 0.92, 0.6, 0.16], ...stripes('#9a4610', [0.0, 0.1, 0.4, 0.5], 0.35, 0.07, 0.022)],
    tail: '#e2781f', tailBands: [[0.25, 0.32, '#9a4610'], [0.48, 0.55, '#9a4610'], [0.7, 0.77, '#9a4610']], tip: '#9a4610',
    earL: '#e2781f', earR: '#e2781f', accent: '#14b8a6', face: '#fff3e0', feature: '#4a2a14',
  },
  {
    key: 'black', label: 'แมวดำตาเหลือง', base: '#1f1c22',
    tail: '#1f1c22', tip: '#1f1c22', earL: '#1f1c22', earR: '#1f1c22', accent: '#e11d48', face: '#2e2a36', feature: '#fbbf24',
  },
  {
    key: 'siamese', label: 'วิเชียรมาศ', base: '#f3e6d0',
    head: [['#5a3e2e', 0.25, 0.0, 0.6, 0.1]],
    body: [['#e6d2b2', 0.75, 0.4, 0.2, 0.45]],
    arm: [['#4a3226', 0.25, 0.95, 0.6, 0.2]],
    tail: '#6b4a37', tailBands: [[0.0, 0.25, '#c9ab88']], tip: '#4a3226',
    earL: '#4a3226', earR: '#4a3226', accent: '#2563eb', face: '#3d2a22', feature: '#7dd3fc',
  },
  {
    key: 'korat', label: 'สีสวาด (เทาเงิน)', base: '#8e9bad',
    tail: '#8e9bad', tip: '#6b788a', earL: '#7b889a', earR: '#7b889a', accent: '#f472b6', face: '#e3e8ef', feature: '#166534',
  },
  {
    key: 'tuxedo', label: 'ทักซิโด้ ขาว-ดำ', base: '#1d1d22',
    body: [['#fafafa', 0.25, 0.55, 0.12, 0.45]],
    arm: [['#fafafa', 0.25, 0.9, 0.6, 0.22]],
    tail: '#1d1d22', tip: '#fafafa', earL: '#1d1d22', earR: '#1d1d22', accent: '#dc2626', face: '#f8f8f8', feature: '#111111',
  },
  {
    key: 'white', label: 'ขาวมณี ชมพู', base: '#fdfcfd',
    tail: '#fdfcfd', tip: '#f9a8d4', earL: '#fdfcfd', earR: '#fdfcfd', accent: '#f472b6', face: '#ffd6e5', feature: '#9d174d',
  },
  {
    key: 'silver', label: 'เทาลายเสือ', base: '#98a0ab',
    head: [...tiger(TIGER, [0.25, 0.75], [0.05, 0.15], 0.06, 0.03, 0), ...tiger(TIGER, [0.04, 0.46], [0.3, 0.44, 0.58], 0.07, 0.03, 0.25)],
    body: [['#eef0f3', 0.25, 0.66, 0.07, 0.3], ...tiger(TIGER, [0.07, 0.43], [0.2, 0.34, 0.48, 0.62, 0.76], 0.11, 0.036, 0.3), ...tiger(TIGER, [0.75], [0.12, 0.26, 0.4, 0.54, 0.68, 0.82], 0.16, 0.04, 0)],
    arm: tiger(TIGER, [0.25, 0.75], [0.2, 0.34, 0.48, 0.62], 0.22, 0.04, 0),
    tail: '#98a0ab', tailBands: [[0.12, 0.19, TIGER], [0.3, 0.37, TIGER], [0.48, 0.55, TIGER], [0.66, 0.73, TIGER], [0.84, 0.9, TIGER]], tip: TIGER,
    earL: '#9aa1ab', earR: '#9aa1ab', accent: '#dc2626', face: '#1f2a44',
  },
  {
    key: 'cream', label: 'ครีมคาราเมล', base: '#fff4e2',
    head: [['#d39a5c', 0.75, 0.3, 0.2, 0.4]],
    body: [['#d39a5c', 0.75, 0.3, 0.16, 0.3]],
    tail: '#d39a5c', tip: '#b87a3d', earL: '#d39a5c', earR: '#d39a5c', accent: '#8b5a2b', face: '#c98a4b', feature: '#fff7e8',
  },
  {
    key: 'mint', label: 'หุ่นยนต์มิ้นต์', base: '#c4f1e2',
    tail: '#c4f1e2', tip: '#a78bfa', earL: '#c4f1e2', earR: '#c4f1e2', accent: '#8b7ff5', face: '#1e1b4b',
  },
];

export const DEFAULT_CAT_THEME = 'calico';
export const catTheme = (key?: string | null) => CAT_THEMES.find((t) => t.key === key) ?? CAT_THEMES.find((t) => t.key === DEFAULT_CAT_THEME)!;
