import * as THREE from 'three';

/** land.json, written with the pictures by scripts/layout3d/land.py. Things: [x, y, w, d, turn, height, colour], trees: [x, y, width] */
export interface Land { a: number[]; b: number[]; m: number[]; c: number[]; road: number[][]; tree: number[][]; house: number[][]; hall: number[][] }
export interface LandFiles { a: ImageBitmap | HTMLImageElement; b: ImageBitmap | HTMLImageElement; m: ImageBitmap | HTMLImageElement; c: ImageBitmap | HTMLImageElement; info: Land }

/**
 * The land round the factory: the neighbourhood, Songkhla, the peninsula and the region as satellite maps inside each other, with trees, houses and halls that stand up near the
 * factory. Roads, canal and villages are where the owner's maps have them; single houses and trees are not surveyed. The factory and its own road
 * (the plate x −23.9..216.9, y −49.9..116.9) come from the model and are not touched.
 */
const PLATE = [-23.9, -49.9, 216.9, 116.9], Z0 = -.32, TAU = Math.PI * 2;

const HAZE = 'vec3 haze(vec3 c, vec3 p) { vec3 v = cameraPosition - p; float d = length(v); return mix(c, vec3(.74, .84, .92), .96 * smoothstep(500., 3400., d) * smoothstep(.62, .16, v.z / d)); }';
const SHADE = 'const vec3 SUN = vec3(-.55, -.3, .78); float lit(vec3 n) { return .5 + .22 * n.z + .55 * max(0., dot(n, normalize(SUN))); }';
const NOISE = `float h21(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }`;

export const LAND_V = `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
/** a map with the next larger one round it: tIn over the rectangle uIn (soft edge uSoft), tOut over uOut */
export const LAND_F = /* glsl */`precision highp float; varying vec3 vP; uniform float uT, uSky, uSoft, uNear; uniform sampler2D tIn, tOut; uniform vec4 uIn, uOut;
${NOISE}
${HAZE}
float box(vec2 p, vec4 r) { vec2 d = max(r.xy - p, p - r.zw); return max(d.x, d.y); }
vec3 at(sampler2D t, vec4 r, vec2 p) { return texture2D(t, vec2((p.x - r.x) / (r.z - r.x), (r.w - p.y) / (r.w - r.y))).rgb; }
void main() {
  vec2 p = vP.xy; float far = distance(cameraPosition, vP); vec3 c = mix(at(tOut, uOut, p), at(tIn, uIn, p), smoothstep(0., -uSoft, box(p, uIn)));
  if (uNear > .5) { // close views: grain, the kerb of the factory road, shadows of clouds
    float e = box(p, vec4(${PLATE.map((v) => v.toFixed(1)).join(', ')})); c *= 1. + (ns(p / 2.3) * .6 + ns(p * 1.9) * .4 - .5) * .34 * smoothstep(420., 90., far);
    c = mix(c, vec3(.47, .47, .45) * (.94 + .1 * ns(p / 3.)), smoothstep(1.4, 1.1, e));
    float s = ns(p / 260. + vec2(uT * .012, 0.)) * .65 + ns(p / 90. + vec2(uT * .03, 4.)) * .35; c *= 1. - .30 * uSky * smoothstep(.50, .70, s) * smoothstep(20., 90., e) * smoothstep(9000., 4000., far);
  }
  gl_FragColor = vec4(haze(c * 1.06, vP), 1.);
}`;

/** trees, halls and cars: a = place, size; b = turn, height, colour, kind */
const THING_V = `attribute vec4 a; attribute vec4 b; attribute float part; varying vec3 vN, vP, vL; varying float vK, vC, vPart; varying vec2 vS;
void main() { float s = sin(b.x), c = cos(b.x); mat2 r = mat2(c, s, -s, c); vec3 q = position * vec3(a.zw, b.y); vP = vec3(r * q.xy + a.xy, q.z + ${Z0.toFixed(2)}); vN = normalize(vec3(r * (normal.xy / a.zw), normal.z / b.y)); vL = position; vC = b.z; vK = b.w; vPart = part; vS = a.zw; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const TREE_F = `precision highp float; varying vec3 vN, vP, vL; varying float vC, vPart; ${SHADE} ${HAZE}
void main() { vec3 c = vPart > .5 ? vec3(.30, .23, .16) : mix(vec3(.13, .24, .09), vec3(.30, .38, .14), vC); c *= lit(normalize(vN)) * (vPart > .5 ? 1. : .62 + .5 * vL.z); gl_FragColor = vec4(haze(c, vP), 1.); }`;
const HALL_F = `precision highp float; varying vec3 vN, vP, vL; varying float vC, vPart; varying vec2 vS; ${SHADE} ${HAZE}
void main() {
  vec3 n = normalize(vN), c = vC < .5 ? vec3(.86, .87, .88) : vC < 1.5 ? vec3(.62, .60, .67) : vec3(.44, .57, .73); float far = distance(cameraPosition, vP);
  if (vPart < .5) { c = mix(c, vec3(.86, .87, .87), .55); float w = abs(vL.x * n.y) > abs(vL.y * n.x) ? vL.x * vS.x : vL.y * vS.y, h = vP.z; c *= 1. - .10 * step(fract(w / 1.2), .12) * smoothstep(300., 120., far); if (h > 4.6 && h < 5.7 && fract(w / 6.) > .25) c = vec3(.25, .34, .42); if (h < 3.9 && fract(w / 17.) > .8) c = vec3(.45, .50, .55); }
  else { c *= 1. - .08 * step(fract(vL.x * vS.x / 1.6), .16) * smoothstep(500., 200., far); if (fract(vL.x * vS.x / 14.) < .09 && abs(vL.y) < .4 && abs(vL.y) > .08) c = mix(c, vec3(.90, .95, .97), .7); }
  gl_FragColor = vec4(haze(c * lit(n), vP), 1.);
}`;
/** houses: a pitched roof of tiles or tin on pale walls */
const HOUSE_F = `precision highp float; varying vec3 vN, vP, vL; varying float vC, vPart; varying vec2 vS; ${SHADE} ${HAZE}
void main() {
  vec3 n = normalize(vN), c = vC < .5 ? vec3(.68, .38, .28) : vC < 1.5 ? vec3(.59, .33, .26) : vC < 2.5 ? vec3(.77, .75, .72) : vC < 3.5 ? vec3(.64, .63, .61) : vC < 4.5 ? vec3(.50, .46, .44) : vC < 5.5 ? vec3(.47, .56, .66) : vec3(.73, .50, .36);
  if (vPart < .5) { float w = abs(n.x * vS.x) > 0. && abs(vL.x) > .49 ? vL.y * vS.y : vL.x * vS.x; c = vec3(.84, .81, .74); if (vP.z > .7 && vP.z < 2. && fract(w / 3.2) > .62) c = vec3(.28, .33, .37); } else c *= .93 + .07 * step(.5, fract(vL.y * vS.y / .9));
  gl_FragColor = vec4(haze(c * lit(n), vP), 1.);
}`;
const CAR_F = `precision highp float; varying vec3 vN, vP; varying float vC, vPart; ${SHADE} ${HAZE}
void main() { vec3 c = vPart > .5 ? vec3(.10, .13, .16) : vC < .4 ? vec3(.84) : vC < .6 ? vec3(.55, .57, .59) : vC < .75 ? vec3(.13) : vC < .88 ? vec3(.62, .12, .11) : vec3(.14, .27, .50); gl_FragColor = vec4(haze(c * lit(normalize(vN)), vP), 1.); }`;
/** soft shadows on the ground */
const DARK_V = `attribute vec4 a; attribute vec4 b; varying vec2 vU, vE; varying vec3 vP; void main() { float s = sin(b.x), c = cos(b.x); vE = a.zw; vU = position.xy * a.zw; vP = vec3(mat2(c, s, -s, c) * vU + a.xy, ${(Z0 + .05).toFixed(2)}); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const DARK_F = `precision highp float; varying vec2 vU, vE; varying vec3 vP; uniform float uRound;
void main() { vec2 h = vE * .5; float d = uRound > .5 ? smoothstep(1., .45, length(vU / h)) : smoothstep(0., 2.5, min(h.x - abs(vU.x), h.y - abs(vU.y))); gl_FragColor = vec4(.02, .05, .05, d * .42 * smoothstep(6000., 2500., distance(cameraPosition, vP))); }`;

type Tri = number[][];
/** triangles → position, flat or round normals, part */
function shape(parts: { t: Tri[]; part: number; round?: number[] }[]) {
  const p: number[] = [], n: number[] = [], k: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const { t, part, round } of parts) for (const v of t) { a.fromArray(v[0]); b.fromArray(v[1]).sub(a); c.fromArray(v[2]).sub(a); b.cross(c).normalize(); for (const q of v) { p.push(...q); if (round) { a.set(q[0] - round[0], q[1] - round[1], q[2] - round[2]).normalize(); n.push(a.x, a.y, a.z); } else n.push(b.x, b.y, b.z); k.push(part); } }
  return { p: new Float32Array(p), n: new Float32Array(n), k: new Float32Array(k) };
}
const block = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, i = 0): Tri[] => {
  const A = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], B = [[x0 + i, y0 + i, z1], [x1 - i, y0 + i, z1], [x1 - i, y1 - i, z1], [x0 + i, y1 - i, z1]], t: Tri[] = [[B[0], B[1], B[2]], [B[0], B[2], B[3]]]; for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; t.push([A[k], A[j], B[j]], [A[k], B[j], B[k]]); } return t;
};
const ball = (r: number, z: number, h: number, seg: number): Tri[] => { const o = new THREE.SphereGeometry(1, seg, Math.max(4, seg - 2)).toNonIndexed().attributes.position, t: Tri[] = []; for (let i = 0; i < o.count; i += 3) t.push([0, 1, 2].map((k) => { const x = o.getX(i + k), y = o.getZ(i + k), q = o.getY(i + k), w = 1 + .16 * Math.sin(x * 5 + z * 9) * Math.cos(y * 4 + q * 3); return [x * r * w, -y * r * w, z + q * h * w]; })); return t; };

export function addSurroundings(scene: THREE.Scene, land: LandFiles, uniforms: Record<string, THREE.IUniform>, picture: (img: any, aniso?: number) => THREE.Texture, keep: <T extends { dispose(): void }>(o: T) => T, low: boolean) {
  let seed = 77; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const add = (g: THREE.BufferGeometry, v: string, f: string, order: number, o: THREE.ShaderMaterialParameters = {}, more: Record<string, THREE.IUniform> = {}) => { const m = new THREE.Mesh(keep(g), keep(new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: { ...uniforms, ...more }, ...o }))); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; scene.add(m); return m; };
  const at = (g: THREE.BufferGeometry, n: string, d: number[] | Float32Array, k: number, inst = false) => g.setAttribute(n, inst ? new THREE.InstancedBufferAttribute(new Float32Array(d), k) : new THREE.BufferAttribute(new Float32Array(d), k));
  const many = (s: ReturnType<typeof shape>, a: number[], b: number[], f: string) => { const g = new THREE.InstancedBufferGeometry(); at(g, 'position', s.p, 3); at(g, 'normal', s.n, 3); at(g, 'part', s.k, 1); at(g, 'a', a, 4, true); at(g, 'b', b, 4, true); g.instanceCount = a.length / 4; return add(g, THING_V, f, 0); };
  const dark = (a: number[], b: number[], round: number) => { const g = new THREE.InstancedBufferGeometry(); at(g, 'position', [-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3); at(g, 'a', a, 4, true); at(g, 'b', b, 4, true); g.instanceCount = a.length / 4; return add(g, DARK_V, DARK_F, 1, { transparent: true, depthWrite: false }, { uRound: { value: round } }); };

  // ---- the maps, the largest first; the last one is real ground with a hole under the factory
  const I = land.info, ta = picture(land.a, low ? 2 : 8), tb = picture(land.b, 4), tm = picture(land.m, 2), tc = picture(land.c, 2), V4 = (r: number[]) => ({ value: new THREE.Vector4(...(r as [number, number, number, number])) }), grow = (r: number[], k: number) => [r[0] - k, r[1] - k, r[2] + k, r[3] + k];
  const quad = (v: number[], a: number, b: number, c: number, d: number, z = Z0) => v.push(a, b, z, c, b, z, c, d, z, a, b, z, c, d, z, a, d, z);
  const map = (v: number[], order: number, tIn: THREE.Texture, uIn: number[], tOut: THREE.Texture, uOut: number[], soft: number, near: boolean) => { const g = new THREE.BufferGeometry(); at(g, 'position', v, 3); return add(g, LAND_V, LAND_F, order, near ? {} : { depthTest: false, depthWrite: false }, { tIn: { value: tIn }, uIn: V4(uIn), tOut: { value: tOut }, uOut: V4(uOut), uSoft: { value: soft }, uNear: { value: near ? 1 : 0 } }); };
  const world: number[] = [], half: number[] = [], around: number[] = [], ground: number[] = []; quad(world, I.c[0], I.c[1], I.c[2], I.c[3]); quad(half, I.m[0], I.m[1], I.m[2], I.m[3]); quad(around, I.b[0], I.b[1], I.b[2], I.b[3]);
  { const F = grow(I.a, 260), [x0, y0, x1, y1] = PLATE, k = -.235; quad(ground, F[0], F[1], F[2], y0); quad(ground, F[0], y1, F[2], F[3]); quad(ground, F[0], y0, x0, y1); quad(ground, x1, y0, F[2], y1);
    quad(ground, x0, y0, x1, -46.1, k); quad(ground, x0, 113.1, x1, y1, k); quad(ground, x0, -46.1, -21.7, 113.1, k); quad(ground, 214.6, -46.1, x1, 113.1, k); } // over the empty edge of the floor picture, up to the white line of the road
  map(world, -9, tm, I.m, tc, I.c, 90000, false); map(half, -8, tb, I.b, tm, I.m, 1800, false); map(around, -7, tb, I.b, tm, I.m, 1800, false);
  const close = [map(ground, -5, ta, I.a, tb, I.b, 160, true)];

  // ---- halls, houses, cars and trees near the factory
  const stand = (list: number[][], s: ReturnType<typeof shape>, f: string, h = 1) => { const a: number[] = [], b: number[] = [], sa: number[] = [], sb: number[] = []; for (const [x, y, w, d, r, t, c] of list) { a.push(x, y, w, d); b.push(r, t * h, c, 0); sa.push(x + t * .35, y + t * .19, w + t * .7, d + t * .38); sb.push(r, 0, 0, 0); } if (a.length) close.push(many(s, a, b, f), dark(sa, sb, 0)); };
  const gable = (rise: number, over: number) => { const o = .5 + over, r = 1 + rise; return shape([{ t: block(-.5, -.5, 0, .5, .5, 1).slice(2), part: 0 }, { t: [[[-o, -o, 1], [o, -o, 1], [o, 0, r]], [[-o, -o, 1], [o, 0, r], [-o, 0, r]], [[-o, 0, r], [o, 0, r], [o, o, 1]], [[-o, 0, r], [o, o, 1], [-o, o, 1]]], part: 1 }, { t: [[[.5, -.5, 1], [.5, .5, 1], [.5, 0, r]], [[-.5, .5, 1], [-.5, -.5, 1], [-.5, 0, r]]], part: 0 }]); };
  stand(I.hall, gable(.12, 0), HALL_F); stand(I.house, gable(.5, .06), HOUSE_F, .72);
  { const ca: number[] = [], cb: number[] = [], da: number[] = [], db: number[] = []; // on the two main roads, both ways
    for (const r of I.road) for (let i = 0; i + 3 < r.length; i += 2) { const ax = r[i], ay = r[i + 1], dx = r[i + 2] - ax, dy = r[i + 3] - ay, l = Math.hypot(dx, dy); for (let k = 0; k < l / (low ? 60 : 30); k++) { const q = rnd(), sd = rnd() < .5 ? 1 : -1, o = sd * (rnd() < .5 ? 6 : 10.5), x = ax + dx * q + dy / l * o, y = ay + dy * q - dx / l * o, t = Math.atan2(dy, dx) - Math.PI / 2, big = rnd() < .16; ca.push(x, y, big ? 2.5 : 1.85, big ? 9 : 4.4); cb.push(t, big ? 3 : 1.5, rnd(), 0); da.push(x + .4, y + .25, big ? 3.6 : 2.5, big ? 10 : 5.1); db.push(t, 0, 0, 0); } }
    close.push(many(shape([{ t: block(-.5, -.5, .16, .5, .5, .62, .02), part: 0 }, { t: block(-.44, -.3, .62, .44, .22, 1, .08), part: 1 }]), ca, cb, CAR_F), dark(da, db, 0)); }
  { const ta2: number[] = [], tb2: number[] = [], da: number[] = [], db: number[] = [], tree = (x: number, y: number, w: number) => { const h = w * (1.1 + rnd() * .5); ta2.push(x, y, w, w); tb2.push(rnd() * TAU, h, rnd(), 0); da.push(x + h * .33, y + h * .18, w * 1.35, w * 1.1); db.push(.5, 0, 0, 0); };
    I.tree.forEach(([x, y, w], i) => { if (!low || i % 2) tree(x, y, low ? w * 1.25 : w); });
    const [x0, y0, x1, y1] = PLATE, line = (ax: number, ay: number, bx: number, by: number) => { const n = Math.floor(Math.hypot(bx - ax, by - ay) / 9); for (let i = 0; i <= n; i++) if (rnd() > .1) tree(ax + (bx - ax) * i / n + rnd() * 1.6, ay + (by - ay) * i / n + rnd() * 1.6, 4.4 + rnd() * 1.6); };
    line(x0 - 8, y0 - 8, x1 - 4, y0 - 8); line(x0 - 8, y1 + 8, x1 - 4, y1 + 8); line(x0 - 8, y0, x0 - 8, y1);
    const s = low ? [6, 5] : [7, 6]; close.push(many(shape([{ t: ball(.5, .62, .36, s[0]), part: 0, round: [0, 0, .55] }, { t: ball(.34, .86, .2, s[1]), part: 0, round: [0, 0, .75] }, { t: block(-.05, -.05, 0, .05, .05, .4), part: 1 }]), ta2, tb2, TREE_F), dark(da, db, 1)); }
  /** d = distance of the camera: from very high the small things are not drawn */
  return (d: number) => { for (const m of close) m.visible = d < 16000; };
}
