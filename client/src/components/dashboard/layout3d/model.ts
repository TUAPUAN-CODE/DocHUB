import * as THREE from 'three';
import { createEye } from './camera';
import { openLayout, type MeshInfo } from './data';
import * as S from './shaders';
import type { LandFiles } from './maps';
import { addSurroundings } from './surroundings';

/** [name, x0, y0, x1, y1] in metres; x to the right and y up on the floor plan */
export type Room = readonly [string, number, number, number, number];
export interface View { x: number; y: number; z: number; az: number; el: number; d: number; /** the camera leans to one side (only on the way between two places) */ roll?: number }
export interface LayoutFiles { model: ArrayBuffer; floor: ImageBitmap | HTMLImageElement; signs: ImageBitmap | HTMLImageElement; steam: ImageBitmap | HTMLImageElement; land: LandFiles }

const TAU = Math.PI * 2;

/** a route = closed (or open) polyline walked by distance */
function track(pts: number[][], closed: boolean) {
  const p = closed ? [...pts, pts[0]] : pts, acc = [0];
  for (let i = 1; i < p.length; i++) acc.push(acc[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const len = acc[acc.length - 1];
  const at = (s: number): [number, number] => {
    s = closed ? ((s % len) + len) % len : Math.min(len, Math.max(0, s)); let a = 0, b = p.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (acc[m] <= s) a = m; else b = m - 1; }
    const f = (s - acc[a]) / Math.max(1e-6, acc[a + 1] - acc[a]); return [p[a][0] + (p[a + 1][0] - p[a][0]) * f, p[a][1] + (p[a + 1][1] - p[a][1]) * f];
  };
  return { len, at };
}
/** the road round the factory, corners rounded; the lane keeps clear of the lorries standing at the docks */
function road() {
  const c = [[-18.2, 109], [-18.2, -44.85], [211.2, -44.85], [211.2, 109.6], [133, 109.6]], R = 7, out: number[][] = [c[0]];
  for (let i = 1; i < c.length - 1; i++) {
    const u = (a: number[], b: number[]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, p = u(c[i], c[i - 1]), q = u(c[i], c[i + 1]);
    for (let k = 0; k <= 10; k++) { const t = k / 10 * Math.PI / 2; out.push([c[i][0] + p[0] * R * (1 - Math.sin(t)) + q[0] * R * (1 - Math.cos(t)), c[i][1] + p[1] * R * (1 - Math.sin(t)) + q[1] * R * (1 - Math.cos(t))]); }
  }
  out.push(c[c.length - 1]); return track(out, false);
}

export function createLayoutScene(canvas: HTMLCanvasElement, files: LayoutFiles, low: boolean) {
  const { h, arr, mesh } = openLayout(files.model);
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  if (!gl.capabilities.isWebGL2) { gl.dispose(); throw new Error('WebGL2 is not available'); }
  gl.setClearColor(0x0d131b, 1); gl.sortObjects = true;
  const scene = new THREE.Scene();
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T) => { trash.push(o); return o; };
  const K = Object.fromEntries(h.mats.map((m, i) => [m.n, i])) as Record<string, number>, num = (n: string) => `${K[n] ?? 0}.`;

  // ---- textures
  const picture = (img: any, aniso = 1) => { const t = keep(new THREE.Texture(img)); t.flipY = false; t.anisotropy = Math.min(aniso, gl.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
  const raw = (d: any, w: number, hh: number, f: THREE.PixelFormat, ty: THREE.TextureDataType, lin: boolean) => { const t = keep(new THREE.DataTexture(d, w, hh, f, ty)); t.minFilter = t.magFilter = lin ? THREE.LinearFilter : THREE.NearestFilter; t.needsUpdate = true; return t; };
  const pal = new Float32Array(256 * 2 * 4); h.mats.forEach((m, i) => { pal.set([...m.c, m.r], i * 4); pal.set([m.m, m.e / 8, m.n === 'beacon' ? 1 : 0, 0], (256 + i) * 4); });
  const [lw, lh, LM] = h.lmap, lm = arr<Uint8Array>('lmap'), l4 = new Uint8Array(lw * lh * 4); for (let i = 0; i < lm.length; i++) l4[i * 4] = lm[i];
  const { frames, verts } = h.vat, vp = arr<Int16Array>('vat.p'), vn = arr<Int8Array>('vat.n'), pose = new Float32Array(verts * frames * 8);
  for (let i = 0; i < verts * frames; i++) for (let c = 0; c < 3; c++) { pose[i * 4 + c] = vp[i * 3 + c] / 10000; pose[(verts * frames + i) * 4 + c] = vn[i * 3 + c] / 127; }
  const U = {
    tPal: { value: raw(pal, 256, 2, THREE.RGBAFormat, THREE.FloatType, false) }, tLight: { value: raw(l4, lw, lh, THREE.RGBAFormat, THREE.UnsignedByteType, true) }, tPose: { value: raw(pose, verts, frames * 2, THREE.RGBAFormat, THREE.FloatType, false) },
    tFloor: { value: picture(files.floor, low ? 4 : 12) }, tSign: { value: picture(files.signs, 8) }, tSteam: { value: picture(files.steam) }, uT: { value: 0 }, uLM: { value: LM }, uExp: { value: .92 }, uRoom: { value: new THREE.Vector4() }, uHot: { value: 0 }, uSky: { value: 0 }, uHigh: { value: 0 }, uFall: { value: 0 }, uThrough: { value: 0 }, uFlare: { value: 0 }, uWide: { value: 1 }, uSun: { value: new THREE.Vector2(-.78, .8) }, uPuff: { value: 1 },
  };
  const defs: Record<string, any> = { FRAMES: `${frames}.`, KFAN: num('slab'), KFOIL: num('foil'), KGRAVY: num('gravy'), KDARK: num('dsteel'), ...(low ? { LOW: 1 } : {}) };
  const mat = (v: string, f: string, o: THREE.ShaderMaterialParameters = {}, more: Record<string, any> = {}, d: Record<string, any> = {}) => keep(new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: { ...U, ...more }, defines: { ...defs, ...d }, side: THREE.DoubleSide, ...o }));
  const add = (g: THREE.BufferGeometry, m: THREE.Material, order = 0) => { const o = new THREE.Mesh(keep(g), m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order; scene.add(o); return o; };
  const at = (g: THREE.BufferGeometry, n: string, d: any, k: number, inst = false) => g.setAttribute(n, inst ? new THREE.InstancedBufferAttribute(d, k) : new THREE.BufferAttribute(d, k));
  /** columns c0..c0+n of a table with w columns */
  const cols = (d: Float32Array, w: number, c0: number, n: number) => { const c = d.length / w, o = new Float32Array(c * n); for (let i = 0; i < c; i++) for (let k = 0; k < n; k++) o[i * n + k] = d[i * w + c0 + k]; return o; };
  const inst = (g: THREE.BufferGeometry, n: number) => { const q = new THREE.InstancedBufferGeometry(); q.index = g.index; Object.assign(q.attributes, g.attributes); q.instanceCount = n; return q; };

  // ---- fixed parts and repeated objects
  const solid = (name: string, m: MeshInfo) => { const d = mesh(name, m), g = new THREE.BufferGeometry(); at(g, 'position', d.pos, 4); at(g, 'at', d.at, 4); g.setIndex(new THREE.BufferAttribute(d.idx, 1)); return { g, mt: mat(S.MESH_V, S.MAIN_F, {}, { uLo: { value: m.lo }, uS: { value: m.s } }) }; };
  const tiles = h.static.map((m, i) => { const { g, mt } = solid(`s${i}`, m), o = add(g, mt), c = new THREE.Vector3(m.lo[0] + m.s[0] / 2, m.lo[1] + m.s[1] / 2, m.lo[2] + m.s[2] / 2); return { o, small: !!m.small, s: new THREE.Sphere(c, Math.hypot(...m.s) / 2) }; });
  const M4 = new THREE.Matrix4(), OWN: { mesh: THREE.InstancedMesh; i: number; own: number; m: THREE.Matrix4 }[] = [];
  const things = h.groups.map((m, i) => {
    const { g, mt } = solid(`g${i}`, m), n = m.c!, a = arr<Float32Array>(`g${i}.m`), own = arr<Int32Array>(`g${i}.o`), o = new THREE.InstancedMesh(keep(g), mt, n);
    for (let k = 0; k < n; k++) { const r = a.subarray(k * 12, k * 12 + 12); M4.set(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], 0, 0, 0, 1); o.setMatrixAt(k, M4); if (own[k] !== -1) OWN.push({ mesh: o, i: k, own: own[k], m: M4.clone() }); }
    o.frustumCulled = false; o.matrixAutoUpdate = false; scene.add(o); keep(o as any); return { o, size: m.size! };
  });

  // ---- floor, road, base plate
  { const v: number[] = [], q = (x0: number, y0: number, x1: number, y1: number, z: number) => v.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z); q(-23.9, -49.9, 216.9, 116.9, h.rz); q(-8.15, -33.15, 62.3, 111.65, 0); q(62.3, -33.15, 201.15, 101.15, 0); const g = new THREE.BufferGeometry(); at(g, 'position', new Float32Array(v), 3); add(g, mat(S.FLOOR_V, S.FLOOR_F)); }
  { const g = new THREE.BufferGeometry(), p: number[] = [], e = (a: number[], b: number[], z0: number, z1: number) => p.push(a[0], a[1], z0, b[0], b[1], z0, b[0], b[1], z1, a[0], a[1], z0, b[0], b[1], z1, a[0], a[1], z1), ring = (c: number[][], z0: number, z1: number) => c.forEach((a, i) => e(a, c[(i + 1) % c.length], z0, z1));
    ring([[-23.9, -49.9], [216.9, -49.9], [216.9, 116.9], [-23.9, 116.9]], h.rz - 1.1, h.rz); ring([[-8.15, -33.15], [201.15, -33.15], [201.15, 101.15], [62.3, 101.15], [62.3, 111.65], [-8.15, 111.65]], h.rz, 0); at(g, 'position', new Float32Array(p), 3);
    add(g, mat('void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', 'void main() { gl_FragColor = vec4(.16, .18, .2, 1.); }')); }

  // ---- goods on belts: box, tin, lump, fish, cup
  const flat = (tri: number[][]) => { const p = new Float32Array(tri.length * 3), n = new Float32Array(tri.length * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); tri.forEach((v, i) => p.set(v, i * 3)); for (let i = 0; i < tri.length; i += 3) { a.fromArray(tri[i]); b.fromArray(tri[i + 1]).sub(a); c.fromArray(tri[i + 2]).sub(a); b.cross(c).normalize(); for (let k = 0; k < 3; k++) b.toArray(n, (i + k) * 3); } return { p, n }; };
  const tube = (rows: number[][][]) => { const t: number[][] = []; for (let i = 1; i < rows.length; i++) { const A = rows[i - 1], B = rows[i], m = A.length; for (let k = 0; k < m; k++) { const j = (k + 1) % m; t.push(A[k], A[j], B[j], A[k], B[j], B[k]); } } return t; };
  const circle = (n: number, r: number, z: number) => Array.from({ length: n }, (_, k) => [r * Math.cos(k * TAU / n), r * Math.sin(k * TAU / n), z]);
  const cap = (c: number[][]) => c.slice(2).flatMap((q, i) => [c[0], c[i + 1], q]);
  const boxT = () => { const c = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]], a = c.map(([x, y]) => [x, y, -.5]), b = c.map(([x, y]) => [x, y, .5]); return [...tube([a, b]), ...cap(b)]; };
  const fishT = () => { const pr = [[-.27, .004, .004], [-.22, .034, .036], [-.1, .053, .06], [.03, .05, .056], [.13, .03, .034], [.2, .01, .016]], t = tube(pr.map(([x, a, b]) => Array.from({ length: 6 }, (_, k) => [x, a * Math.cos(k * TAU / 6), .055 + b * Math.sin(k * TAU / 6)]))); t.push([.19, 0, .05], [.31, -.08, .045], [.27, 0, .05], [.27, 0, .05], [.31, .08, .045], [.19, 0, .05]); return t; };
  const lumpT = () => { const e = [[0, 0, -1], [0, 0, 1]], r = circle(6, .93, .1), s = circle(6, .62, .72); return [...tube([r, s]), ...s.flatMap((q, i) => [q, s[(i + 1) % 6], e[1]])]; };
  const cylN = low ? 6 : 9, shapes = [boxT(), [...tube([circle(cylN, 1, 0), circle(cylN, 1, 1)]), ...cap(circle(cylN, 1, 1))], lumpT(), fishT(), [...tube([circle(cylN, .78, 0), circle(cylN, 1, 1)])]];
  const cupTop = shapes[4].length; shapes[4].push(...cap(circle(cylN, 1, 1)));
  const gm = arr<Float32Array>('mv.m'), gd = arr<Float32Array>('mv.d'), gk = arr<Float32Array>('mv.l');
  shapes.forEach((t, s) => {
    const ix: number[] = []; for (let i = 0; i < h.movers; i++) if (gk[i * 4 + 2] === s) ix.push(i); if (!ix.length) return;
    const pick = (d: Float32Array, w: number, c: number) => { const o = new Float32Array(ix.length * 4); ix.forEach((i, j) => { for (let k = 0; k < 4; k++) o[j * 4 + k] = d[i * w + c + k]; }); return o; };
    const { p, n } = flat(t), b = new THREE.BufferGeometry(); at(b, 'position', p, 3); at(b, 'normal', n, 3); at(b, 'top', new Float32Array(t.length).map((_, i) => (s === 4 && i >= cupTop ? 1 : 0)), 1);
    const g = inst(b, ix.length); [0, 1, 2].forEach((k) => at(g, `m${k}`, pick(gm, 12, k * 4), 4, true)); at(g, 'd', pick(gd, 4, 0), 4, true); at(g, 'l', pick(gk, 4, 0), 4, true); add(g, mat(S.GOODS_V, S.MAIN_F, {}, {}, s === 4 ? { CUP: 1 } : {}));
  });
  const fans = arr<Float32Array>('fan'), belts = arr<Float32Array>('belt'); let fanMesh: THREE.Mesh;
  { const t: number[][] = []; for (let k = 0; k < 5; k++) { const a = k * TAU / 5, d = .42, P = (r: number, q: number, y: number) => [r * Math.cos(q), y, r * Math.sin(q)]; t.push(P(.16, a, 0), P(.95, a - d * .55, -.05), P(.95, a + d * .55, .05), P(.16, a, 0), P(.95, a + d * .55, .05), P(.5, a + d * .9, .04)); }
    const b = new THREE.BufferGeometry(); at(b, 'position', new Float32Array(t.flat()), 3); const g = inst(b, fans.length / 13); [0, 1, 2].forEach((k) => at(g, `m${k}`, cols(fans, 13, k * 4, 4), 4, true)); at(g, 'r', cols(fans, 13, 12, 1), 1, true); fanMesh = add(g, mat(S.FAN_V, S.MAIN_F)); }
  const quad = (x0: number, y0: number, x1: number, y1: number) => { const b = new THREE.BufferGeometry(); at(b, 'position', new Float32Array([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0]), 3); return b; };
  { const g = inst(quad(0, -.5, 1, .5), belts.length / 15); [0, 1, 2].forEach((k) => at(g, `m${k}`, cols(belts, 15, k * 4, 4), 4, true)); at(g, 'b', cols(belts, 15, 12, 3), 3, true); add(g, mat(S.BELT_V, S.BELT_F)); }

  // ---- people: those with a route walk (and push their trolley), the others work on the spot
  const pt = arr<Float32Array>('ppl'), pk = arr<Uint8Array>('ppl.m'), N = h.people, A = new Float32Array(N * 4), B = new Float32Array(N * 4), clip = h.vat.clips, RATE: Record<string, number> = { work: .42, reach: .3, mop: .5, talk: .22, stand: .1, write: .25, panel: .22, carry: 0, sit: .16, squat: .2, point: .12 };
  for (let i = 0; i < N; i++) { const [x, y, rz, s, c, ph, still] = pt.subarray(i * 8, i * 8 + 8), [name, f0, n] = clip[c]; A.set([x, y, rz, s], i * 4); B.set([f0, n, still ? .12 : ph, still ? 0 : (RATE[name] ?? 0) * (.8 + .4 * ph)], i * 4); }
  const walkers = h.routes.map(([i, p]) => { const push = clip[pt[i * 8 + 4]][0] === 'push', ph = pt[i * 8 + 5], t = track(p, true); B[i * 4 + 3] = 0; return { i, t, push, v: (push ? .85 : 1.15) * (.88 + .24 * ph), s0: ph * t.len }; });
  const blob = new Float32Array(N * 4); for (let i = 0; i < N; i++) blob.set([A[i * 4], A[i * 4 + 1], .5, 0], i * 4);
  let aA: THREE.InstancedBufferAttribute, aB: THREE.InstancedBufferAttribute, aS: THREE.InstancedBufferAttribute;
  { const b = new THREE.BufferGeometry(), sl = arr<Uint8Array>('vat.s'); at(b, 'position', new Float32Array(verts * 3), 3); at(b, 'slot', Float32Array.from(sl), 1); b.setIndex(new THREE.BufferAttribute(arr<Uint16Array>('vat.t').slice(), 1)); const g = inst(b, N);
    at(g, 'a', A, 4, true); at(g, 'b', B, 4, true); aA = g.attributes.a as any; aB = g.attributes.b as any; const c = (o: number) => { const q = new Float32Array(N * 4); for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) q[i * 4 + k] = pk[i * 8 + o + k]; return q; }; at(g, 'k0', c(0), 4, true); at(g, 'k1', c(4), 4, true); add(g, mat(S.PEOPLE_V, S.MAIN_F));
    const s = inst(quad(-1, -1, 1, 1), N); at(s, 'a', blob, 4, true); aS = s.attributes.a as any; add(s, mat(S.BLOB_V, S.BLOB_F, { transparent: true, depthWrite: false }), 1); }
  aA.setUsage(THREE.DynamicDrawUsage); aB.setUsage(THREE.DynamicDrawUsage); aS.setUsage(THREE.DynamicDrawUsage);
  const rd = road(), trucks = OWN.filter((o) => o.own < -1), carts = new Map<number, typeof OWN>(); for (const o of OWN) if (o.own >= 0) carts.set(o.own, [...(carts.get(o.own) ?? []), o]);
  const moving = new Set(OWN.map((o) => o.mesh)), P4 = new THREE.Matrix4(), Q4 = new THREE.Matrix4(), S4 = new THREE.Matrix4();

  // ---- signs, marks on the walls, steam
  { const g = new THREE.BufferGeometry(), p = arr<Float32Array>('q.p'), n = p.length / 12, ix = new Uint16Array(n * 6); for (let i = 0; i < n; i++) ix.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6); at(g, 'position', p.slice(), 3); g.setAttribute('uv2_', new THREE.BufferAttribute(arr<Uint16Array>('q.u').slice(), 2, true)); g.setAttribute('l', new THREE.BufferAttribute(arr<Uint8Array>('q.l').slice(), 1, true)); g.setIndex(new THREE.BufferAttribute(ix, 1)); add(g, mat(S.SIGN_V, S.SIGN_F, { transparent: true, depthWrite: false }), 2); }
  const fog = arr<Float32Array>('fog'); let steam: THREE.Mesh;
  { const n = fog.length / 7, a = new Float32Array(n * 8), b = new Float32Array(n * 8); for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const f = fog.subarray(i * 7, i * 7 + 7); a.set([f[0], f[1], f[2], f[3]], (i * 2 + k) * 4); b.set([f[4], f[5], f[6], k], (i * 2 + k) * 4); } const g = inst(quad(-.5, -.5, .5, .5), n * 2); at(g, 'a', a, 4, true); at(g, 'b', b, 4, true); steam = add(g, mat(S.STEAM_V, S.STEAM_F, { transparent: true, depthWrite: false }), 3); }

  const landAt = addSurroundings(scene, files.land, U, picture, keep, low);
  let fall: THREE.Mesh, flare: THREE.Mesh;
  // ---- sky, and clouds above the land (seen when the camera is far away)
  { const g = new THREE.BufferGeometry(); at(g, 'position', new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3); add(g, mat(S.SKY_V, S.SKY_F, { depthTest: false, depthWrite: false }), -10); }
  {
    let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, Z = 128, px = new Uint8Array(Z * Z * 4), G = 32, grid = Array.from({ length: G * G }, rnd);
    const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), s = (t: number) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), q = (a: number, b: number) => grid[(((b % G) + G) % G) * G + (((a % G) + G) % G)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
    const fbm = (x: number, y: number) => noise(x, y) * .5 + noise(x * 2.1, y * 2.1) * .27 + noise(x * 4.3, y * 4.3) * .15 + noise(x * 8.7, y * 8.7) * .08;
    /** thin lines along x, bent a little, open at the ends */
    const streak = (x: number, y: number) => { const q = y + .16 * Math.sin(x * 2.4), n = noise(x * 1.6 + 9, q * 11) * .55 + noise(x * 3.1, q * 23 + 5) * .45, m = noise(x * 2.2 + 3, y * 2.5); return Math.min(1, Math.max(0, n * 1.5 - .5 + (m - .5) * .7)) * Math.max(0, 1 - x * x) * Math.max(0, 1 - y * y) ** 1.4; };
    for (let j = 0; j < Z; j++) for (let i = 0; i < Z; i++) { const x = (i + .5) / Z * 2 - 1, y = (j + .5) / Z * 2 - 1, n = fbm(i / Z * 5, j / Z * 5), r = Math.hypot(x, y), a = Math.min(1, Math.max(0, (1 - r) * 1.7 - (1 - n) * .95 + .12)) * Math.min(1, Math.max(0, 1 - r) * 5); px.set([a * a * (3 - 2 * a) * 255, n * 255, streak(x, y) * 255, 255], (j * Z + i) * 4); }
    const a: number[] = [], b: number[] = [], c: number[] = [], few = low ? .5 : 1, X = 96, Y = 33;
    const one = (x: number, y: number, z: number, size: number, turn: number, thick: number, high: number, drift: number, wide = 1, kind = 0, grey = 0) => { a.push(x, y, z, size); b.push(turn, thick, high, drift); c.push(wide, kind, grey); };
    const wind = (L: number) => [2.4, 4.5, 11][L] * (.8 + rnd() * .4);
    // The ten kinds. L = layer: 0 far round the factory, 1 low over it, 2 high over it (metres here are not real heights: everything is brought nearer)
    /** 9 cumulus: a white heap of n puffs, w wide */
    const cumulus = (x: number, y: number, z: number, w: number, L: number, n: number, thick: number, grey = 0) => { const v = wind(L); for (let k = 0; k < n; k++) { const q = rnd() * TAU, r = Math.sqrt(rnd()) * w; one(x + Math.cos(q) * r, y + Math.sin(q) * r * .62, z + (rnd() - .5) * w * .3 + (1 - r / w) * w * .25, w * (.7 + rnd() * .7), (rnd() - .5) * 1.6, thick * (.7 + rnd() * .3), L, v, 1, 0, grey); } };
    /** rows of tufts: 3 cirrocumulus (small, white, thin: fish scales), 4 altocumulus (larger, partly grey), 7 stratocumulus (large rolls side by side) */
    const rows = (kind: 'cc' | 'ac' | 'sc', x: number, y: number, z: number, L: number, nx: number, ny: number, gap: number) => { const v = wind(L), q = rnd() * .8, s = Math.sin(q), k = Math.cos(q), K = { cc: [.18, .62, .75, 1.2], ac: [.16, .8, .95, 1.35], sc: [.08, .92, 1.45, 1.7] }[kind]; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { if (rnd() < K[0]) continue; const u = (i - nx / 2 + rnd() * .6) * gap * (kind === 'sc' ? 1.3 : 1), w = (j - ny / 2 + rnd() * .5) * gap * .8; one(x + u * k - w * s, y + u * s + w * k, z + rnd() * gap * .4, gap * K[2] * (.8 + rnd() * .5), kind === 'cc' ? rnd() * 3 : q + (rnd() - .5) * .5, K[1], L, v, K[3], 0, kind === 'cc' ? 0 : rnd() * (kind === 'ac' ? .35 : .5)); } };
    /** 1 cirrus: long thin feathers of ice */
    const cirrus = (x: number, y: number, z: number, size: number, L: number, n: number) => { const v = wind(L) * 1.6, q = (rnd() - .5) * .7; for (let k = 0; k < n; k++) one(x + (rnd() - .5) * size * 2, y + (rnd() - .5) * size, z + rnd() * 20, size * (.6 + rnd() * .6), q + (rnd() - .5) * .25, .85, L, v, 3.2, 1); };
    /** wide sheets: 2 cirrostratus (white veil), 5 altostratus (grey veil), 6 stratus (low mist), 8 nimbostratus (thick and dark) */
    const sheet = (kind: 'cs' | 'as' | 'st' | 'ns', x: number, y: number, z: number, size: number, L: number, n: number) => { const [thick, grey] = { cs: [.22, 0], as: [.42, .45], st: [.36, .12], ns: [.9, .85] }[kind], v = wind(L) * .7; for (let k = 0; k < n; k++) one(x + (rnd() - .5) * size * 1.6, y + (rnd() - .5) * size * .7, z + rnd() * 12, size * (.6 + rnd() * .5), (rnd() - .5) * .5, thick, L, v, 2.4, 0, grey); };
    /** 10 cumulonimbus: a tower with a dark foot and a flat top of ice */
    const cumulonimbus = (x: number, y: number, w: number, h: number, L = 0, z0 = 60) => { const v = L ? wind(L) * .6 : 1.2, n = Math.round(34 * few); for (let k = 0; k < n; k++) { const u = k / n, r = w * (.62 - .25 * Math.sin(u * Math.PI)), q = rnd() * TAU; one(x + Math.cos(q) * r * rnd(), y + Math.sin(q) * r * rnd(), z0 + u * h, w * (.55 + rnd() * .5), (rnd() - .5) * 1.4, .95, L, v, 1, 0, Math.max(0, .8 - u * 1.7)); } for (let k = 0; k < 6; k++) one(x + (rnd() - .5) * w * 1.5, y + (rnd() - .5) * w * .5, z0 + h * (1 + rnd() * .06), w * (.7 + rnd() * .3), (rnd() - .5) * .2, .7, L, v, 2.6); };
    /** a place on a ring round the factory, r in metres */
    const ring = (k: number, n: number, near: number, deep: number): [number, number] => { const q = k / n * TAU * 1.618 * n + rnd() * .4, r = near + rnd() * deep; return [X + Math.cos(q) * r * 1.4, Y + Math.sin(q) * r * .95]; };

    // low over the factory: seen on the way down and round the edge of the view of the whole factory
    for (let k = 0; k < 44; k++) cumulus(...ring(k, 44, 120, 170), 110 + rnd() * 210, 26 + rnd() * 34, 1, Math.round((9 + rnd() * 6) * few), 1, rnd() < .16 ? .45 : 0);
    for (let k = 0; k < 6; k++) sheet('st', ...ring(k, 6, 190, 90), 70 + rnd() * 30, 80, 1, 4);
    for (let k = 0; k < 4; k++) rows('sc', ...ring(k, 4, 200, 60), 190 + rnd() * 50, 1, low ? 4 : 5, 3, 30);
    // high over it: the sky of the opening picture, more and more open towards the factory
    for (let k = 0; k < 58; k++) cumulus(...ring(k, 58, 330, 900), 420 + rnd() * 520, 60 + rnd() * 95, 2, Math.round((11 + rnd() * 6) * few), 1, rnd() < .14 ? .4 : 0);
    for (let k = 0; k < 9; k++) rows('sc', ...ring(k, 9, 480, 700), 620 + rnd() * 200, 2, low ? 5 : 7, low ? 3 : 4, 74);
    for (let k = 0; k < 4; k++) sheet('ns', ...ring(k + .4, 4, 850, 350), 480 + rnd() * 120, 330, 2, Math.round(9 * few));
    for (let k = 0; k < 3; k++) { const [x, y] = ring(k + .7, 3, 800, 250); cumulonimbus(x, y, 170, 520, 2, 420); }
    for (let k = 0; k < 8; k++) rows('ac', ...ring(k, 8, 360, 700), 1000 + rnd() * 200, 2, low ? 6 : 9, low ? 4 : 6, 40);
    for (let k = 0; k < 5; k++) sheet('as', ...ring(k, 5, 600, 500), 1050 + rnd() * 150, 300, 2, 4);
    for (let k = 0; k < 9; k++) rows('cc', ...ring(k, 9, 260, 700), 1350 + rnd() * 200, 2, low ? 8 : 13, low ? 5 : 8, 19);
    for (let k = 0; k < 13; k++) cirrus(...ring(k, 13, 150, 850), 1500 + rnd() * 250, 190 + rnd() * 130, 2, Math.round(6 * few));
    for (let k = 0; k < 4; k++) sheet('cs', ...ring(k, 4, 300, 500), 1650 + rnd() * 100, 520, 2, 3);
    // far round the factory, up to the horizon
    const out = (k: number, near: number, deep: number) => Y + (k % 3 ? -1 : 1) * (near + rnd() * deep); // most of them where the camera looks on its way down
    for (let k = 0; k < 60; k++) cumulus(X + (rnd() - .5) * 4200, out(k, 1150, 1100), 70 + rnd() * 110, 60 + rnd() * 90, 0, Math.round(11 * few), .9, rnd() < .2 ? .35 : 0);
    for (let k = 0; k < 9; k++) cumulonimbus(X + (k - 4) * 480 + (rnd() - .5) * 200, out(k, 1900, 500), 170 + rnd() * 120, 200 + rnd() * 240);
    for (let k = 0; k < 14; k++) cirrus(X + (rnd() - .5) * 4000, out(k, 1500, 900), 230 + rnd() * 330, 200 + rnd() * 140, 0, Math.round(5 * few));
    for (let k = 0; k < 8; k++) rows('ac', X + (rnd() - .5) * 3600, out(k, 1100, 500), 170 + rnd() * 120, 0, low ? 6 : 10, 5, 32);
    for (let k = 0; k < 10; k++) sheet(k % 2 ? 'as' : 'st', X + (k - 4.5) * 440, out(k, 2000, 500), 60 + rnd() * 70, 300, 0, 4);
    const t = raw(px, Z, Z, THREE.RGBAFormat, THREE.UnsignedByteType, true), g = inst(quad(-.5, -.5, .5, .5), a.length / 4); at(g, 'a', new Float32Array(a), 4, true); at(g, 'b', new Float32Array(b), 4, true); at(g, 'c', new Float32Array(c), 3, true);
    add(g, mat(S.CLOUD_V, S.CLOUD_F, { transparent: true, depthWrite: false }, { tCloud: { value: t } }), 5);
    // the clouds the camera falls through, and the sunlight over everything
    const n = low ? 26 : 54, fa = new Float32Array(n * 4); for (let i = 0; i < n; i++) fa.set([i * 2.39996 + rnd() * .5, (i + rnd()) / n, .55 + rnd() * .75, rnd() * TAU], i * 4);
    const fg = inst(quad(-.5, -.5, .5, .5), n); at(fg, 'a', fa, 4, true); fall = add(fg, mat(S.FALL_V, S.CLOUD_F, { transparent: true, depthWrite: false, depthTest: false }, { tCloud: { value: t } }), 8);
    const lg = new THREE.BufferGeometry(); at(lg, 'position', new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3); flare = add(lg, mat(S.FLARE_V, S.FLARE_F, { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor }), 9);
  }

  /** puts everything that walks or drives where it is at time t (seconds) */
  const move = (t: number) => {
    U.uT.value = t;
    for (const w of walkers) {
      const s = w.s0 + w.v * t, [x, y] = w.t.at(s), [x1, y1] = w.t.at(s + .18), [x0, y0] = w.t.at(s - .18), rz = Math.atan2(x1 - x0, -(y1 - y0)), k = w.i * 4;
      A[k] = x; A[k + 1] = y; A[k + 2] = rz; B[k + 2] = (s / 1.35) % 1; blob[k] = x; blob[k + 1] = y; const c = carts.get(w.i); if (c) { P4.makeRotationZ(rz).setPosition(x, y, 0); for (const o of c) o.mesh.setMatrixAt(o.i, Q4.multiplyMatrices(P4, o.m)); }
    }
    trucks.forEach((o, k) => { const s = (t * 5.5 + k * rd.len / trucks.length) % rd.len, [x, y] = rd.at(s), [x1, y1] = rd.at(Math.min(rd.len, s + 2.6)), [x0, y0] = rd.at(Math.max(0, s - 2.6)), e = Math.max(.001, Math.min(1, s / 5, (rd.len - s) / 5)); P4.makeRotationZ(Math.atan2(y1 - y0, x1 - x0)).setPosition(x, y, h.rz); o.mesh.setMatrixAt(o.i, P4.multiply(S4.makeScale(e, e, e))); });
    aA.needsUpdate = aB.needsUpdate = aS.needsUpdate = true; moving.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  };

  // ---- camera
  const view: View = { x: 96, y: 33, z: 0, az: .38, el: .84, d: 420 }, eye = createEye(view), { cam, aim, ground, project, frame } = eye, frustum = new THREE.Frustum();
  const near = low ? 70 : 150;
  const render = () => {
    aim(); { const k = Math.min(1, Math.max(0, (view.d - 150) / 190)); U.uSky.value = k * k * (3 - 2 * k); U.uFall.value = -Math.log(view.d) * .62; U.uWide.value = cam.aspect; fall.visible = U.uThrough.value > .01; flare.visible = U.uFlare.value > .01; landAt(view.d); }
    const high = view.d > 9000; // the factory is smaller than a pixel
    frustum.setFromProjectionMatrix(P4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const t of tiles) t.o.visible = !high && (!t.small || cam.position.distanceTo(t.s.center) - t.s.radius < near) && frustum.intersectsSphere(t.s);
    for (const g of things) g.o.visible = !high && (g.size > 1.6 || view.d < near * 1.4); fanMesh.visible = view.d < near * 1.6;
    gl.render(scene, cam);
  };
  return {
    view, render, move, ground, project, frame, rooms: h.rooms,
    /** 0..1: the clouds between the camera and the factory, those it falls through, the sunlight */
    setClouds(k: number, through = 0, light = 0) { U.uHigh.value = k; U.uThrough.value = through; U.uFlare.value = light; },
    /** the whole site */
    home(): View { const v = frame(['', -10, -35, 203, 113], .84, .38); return { ...v, d: v.d * .9 }; },
    setSize(w: number, hh: number, dpr: number) { gl.setPixelRatio(dpr); gl.setSize(Math.max(1, w), Math.max(1, hh), false); eye.size(w, hh); },
    highlight(r: Room | null) { U.uHot.value = r ? 1 : 0; if (r) U.uRoom.value.set(r[1], r[2], r[3], r[4]); },
    setSteam(on: boolean) { steam.visible = on; },
    info: () => ({ ...gl.info.render }),
    dispose() { trash.forEach((o) => o.dispose()); gl.dispose(); },
  };
}
export type LayoutScene = ReturnType<typeof createLayoutScene>;
