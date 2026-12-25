import * as THREE from 'three';

/**
 * The land round the factory: grass, roads, a car park, trees and other halls up to the horizon. Scenery only: it is made up here, not a survey of the real
 * neighbourhood. The factory itself and its own road (the plate x −23.9..216.9, y −49.9..116.9) come from the model and are not touched.
 */
const PLATE = [-23.9, -49.9, 216.9, 116.9], Z0 = -.32, TAU = Math.PI * 2;
/** roads: [x0, y0, x1, y1, width]; the ones to the factory end at its own road */
const ROADS = [[-3000, -150, 3000, -150, 15], [30, -150, 30, -46, 9], [-3000, 250, 3000, 250, 10], [330, -150, 330, 250, 10], [-210, -150, -210, 250, 10], [215, 60, 330, 60, 9]] as const;
/** car park [x0, y0, x1, y1] */
const PARK = [-125, -20, -45, 84];

const HAZE = 'vec3 haze(vec3 c, vec3 p) { float d = distance(cameraPosition.xy, p.xy); return mix(c, vec3(.74, .84, .92), .96 * smoothstep(420., 2300., d)); }';
const SHADE = 'const vec3 SUN = vec3(-.55, -.3, .78); float lit(vec3 n) { return .5 + .22 * n.z + .55 * max(0., dot(n, normalize(SUN))); }';
const NOISE = `float h21(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }`;

export const LAND_V = `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
export const LAND_F = /* glsl */`precision highp float; varying vec3 vP; uniform float uT, uSky;
${NOISE}
${HAZE}
float box(vec2 p, vec4 r) { vec2 d = max(r.xy - p, p - r.zw); return max(d.x, d.y); }
/** distance to the middle of a road; along it in l */
float way(vec2 p, vec2 a, vec2 b, out float l) { vec2 d = normalize(b - a), q = p - a; l = dot(q, d); return max(abs(dot(q, vec2(-d.y, d.x))), max(-l, l - distance(a, b))); }
void main() {
  vec2 p = vP.xy; float far = distance(cameraPosition, vP), fine = smoothstep(420., 90., far), big = ns(p / 90.) * .6 + ns(p / 31.) * .4;
  vec3 c = mix(vec3(.265, .365, .150), vec3(.415, .480, .225), big); c *= .93 + .14 * mix(.5, ns(p / 2.3) * .6 + ns(p * 1.9) * .4, fine) + .10 * ns(p / 9.) - .05; c = mix(c, vec3(.50, .47, .29), .45 * smoothstep(.62, .85, ns(p / 24. + 9.) * .6 + ns(p / 7.) * .4)); // dry patches
  float e = box(p, vec4(${PLATE.map((v) => v.toFixed(1)).join(', ')}));
  { // fields farther out
    vec2 q = mat2(.98, .19, -.19, .98) * p, g = vec2(190., 130.), i = floor(q / g), f = (fract(q / g) - .5) * g; float k = h21(i + 3.7), w = smoothstep(330., 520., e);
    vec3 a = k < .3 ? vec3(.33, .42, .17) : k < .55 ? vec3(.47, .46, .24) : k < .78 ? vec3(.24, .34, .15) : vec3(.42, .36, .23);
    a *= .92 + .1 * sin((k > .5 ? f.x : f.y) * 1.1) * smoothstep(900., 300., far) + .1 * big; float b = min(g.x * .5 - abs(f.x), g.y * .5 - abs(f.y)); a = mix(vec3(.15, .22, .10), a, smoothstep(2., 5., b)); c = mix(c, a, w);
  }
  c = mix(c, vec3(.47, .47, .45) * (.94 + .1 * ns(p / 3.)), smoothstep(1.4, 1.1, e)); // a kerb of concrete round the road of the factory
  { float b = box(p, vec4(${PARK.map((v) => v.toFixed(1)).join(', ')})); vec3 a = vec3(.27, .28, .29) * (.95 + .08 * ns(p / 4.)); // car park, rows of 20 m
    float y = mod(p.y - ${PARK[1].toFixed(1)}, 20.8), x = mod(p.x - ${PARK[0].toFixed(1)}, 2.7), m = step(abs(x - 1.35), .07) * (step(y, 5.4) + step(15.4, y)); a = mix(a, vec3(.85), m * smoothstep(420., 160., far) * step(b, -1.5)); c = mix(c, a, smoothstep(.4, 0., b)); }
  float l, d; vec3 tar = vec3(.205, .212, .222) * (.94 + .1 * ns(p / 5.));
  ${ROADS.map(([x0, y0, x1, y1, w]) => `d = way(p, vec2(${x0}., ${y0}.), vec2(${x1}., ${y1}.), l); c = mix(c, vec3(.44, .43, .38), smoothstep(${(w / 2 + 2.2).toFixed(1)}, ${(w / 2 + .8).toFixed(1)}, d)); { vec3 r = tar; float s = smoothstep(700., 250., far); r = mix(r, vec3(.82), s * smoothstep(.22, .12, abs(d - ${(w / 2 - .7).toFixed(1)}))); r = mix(r, vec3(.86, .84, .72), s * smoothstep(.2, .1, d) * step(fract(l / 9.), .5)); c = mix(c, r, smoothstep(${(w / 2 + .15).toFixed(2)}, ${(w / 2 - .15).toFixed(2)}, d)); }`).join('\n  ')}
  float s = ns(p / 210. + vec2(uT * .012, 0.)) * .65 + ns(p / 80. + vec2(uT * .03, 4.)) * .35; c *= 1. - .30 * uSky * smoothstep(.52, .72, s) * smoothstep(20., 90., e); // shadows of clouds, not on the factory
  gl_FragColor = vec4(haze(c, vP), 1.);
}`;

/** trees, halls and cars: a = place, size; b = turn, height, colour, kind */
const THING_V = `attribute vec4 a; attribute vec4 b; attribute float part; varying vec3 vN, vP, vL; varying float vK, vC, vPart; varying vec2 vS;
void main() { float s = sin(b.x), c = cos(b.x); mat2 r = mat2(c, s, -s, c); vec3 q = position * vec3(a.zw, b.y); vP = vec3(r * q.xy + a.xy, q.z + ${Z0.toFixed(2)}); vN = normalize(vec3(r * (normal.xy / a.zw), normal.z / b.y)); vL = position; vC = b.z; vK = b.w; vPart = part; vS = a.zw; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const TREE_F = `precision highp float; varying vec3 vN, vP, vL; varying float vC, vPart; ${SHADE} ${HAZE}
void main() { vec3 c = vPart > .5 ? vec3(.30, .23, .16) : mix(vec3(.13, .24, .09), vec3(.30, .38, .14), vC); c *= lit(normalize(vN)) * (vPart > .5 ? 1. : .62 + .5 * vL.z); gl_FragColor = vec4(haze(c, vP), 1.); }`;
const HALL_F = `precision highp float; varying vec3 vN, vP, vL; varying float vC, vPart; varying vec2 vS; ${SHADE} ${HAZE}
void main() {
  vec3 n = normalize(vN), c = vC < .3 ? vec3(.80, .82, .83) : vC < .55 ? vec3(.42, .53, .64) : vC < .8 ? vec3(.66, .69, .70) : vec3(.60, .42, .34); float far = distance(cameraPosition, vP);
  if (vPart < .5) { c = mix(c, vec3(.86, .87, .87), .55); float w = abs(vL.x * n.y) > abs(vL.y * n.x) ? vL.x * vS.x : vL.y * vS.y, h = vP.z; c *= 1. - .10 * step(fract(w / 1.2), .12) * smoothstep(300., 120., far); if (h > 4.6 && h < 5.7 && fract(w / 6.) > .25) c = vec3(.25, .34, .42); if (h < 3.9 && fract(w / 17.) > .8) c = vec3(.45, .50, .55); }
  else { c *= 1. - .08 * step(fract(vL.x * vS.x / 1.6), .16) * smoothstep(500., 200., far); if (fract(vL.x * vS.x / 14.) < .09 && abs(vL.y) < .4 && abs(vL.y) > .08) c = mix(c, vec3(.90, .95, .97), .7); }
  gl_FragColor = vec4(haze(c * lit(n), vP), 1.);
}`;
const CAR_F = `precision highp float; varying vec3 vN, vP; varying float vC, vPart; ${SHADE} ${HAZE}
void main() { vec3 c = vPart > .5 ? vec3(.10, .13, .16) : vC < .4 ? vec3(.84) : vC < .6 ? vec3(.55, .57, .59) : vC < .75 ? vec3(.13) : vC < .88 ? vec3(.62, .12, .11) : vec3(.14, .27, .50); gl_FragColor = vec4(haze(c * lit(normalize(vN)), vP), 1.); }`;
/** soft shadows on the ground */
const DARK_V = `attribute vec4 a; attribute vec4 b; varying vec2 vU, vE; varying vec3 vP; void main() { float s = sin(b.x), c = cos(b.x); vE = a.zw; vU = position.xy * a.zw; vP = vec3(mat2(c, s, -s, c) * vU + a.xy, ${(Z0 + .05).toFixed(2)}); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const DARK_F = `precision highp float; varying vec2 vU, vE; varying vec3 vP; uniform float uRound;
void main() { vec2 h = vE * .5; float d = uRound > .5 ? smoothstep(1., .45, length(vU / h)) : smoothstep(0., 2.5, min(h.x - abs(vU.x), h.y - abs(vU.y))); gl_FragColor = vec4(.02, .05, .05, d * .42 * smoothstep(1500., 500., distance(cameraPosition.xy, vP.xy))); }`;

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

export function addSurroundings(scene: THREE.Scene, uniforms: Record<string, THREE.IUniform>, keep: <T extends { dispose(): void }>(o: T) => T, low: boolean) {
  let seed = 77; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const add = (g: THREE.BufferGeometry, v: string, f: string, order: number, o: THREE.ShaderMaterialParameters = {}, more: Record<string, THREE.IUniform> = {}) => { const m = new THREE.Mesh(keep(g), keep(new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: { ...uniforms, ...more }, ...o }))); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; scene.add(m); };
  const at = (g: THREE.BufferGeometry, n: string, d: number[] | Float32Array, k: number, inst = false) => g.setAttribute(n, inst ? new THREE.InstancedBufferAttribute(new Float32Array(d), k) : new THREE.BufferAttribute(new Float32Array(d), k));
  const many = (s: ReturnType<typeof shape>, a: number[], b: number[], f: string) => { const g = new THREE.InstancedBufferGeometry(); at(g, 'position', s.p, 3); at(g, 'normal', s.n, 3); at(g, 'part', s.k, 1); at(g, 'a', a, 4, true); at(g, 'b', b, 4, true); g.instanceCount = a.length / 4; add(g, THING_V, f, 0); };
  const dark = (a: number[], b: number[], round: number) => { const g = new THREE.InstancedBufferGeometry(); at(g, 'position', [-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3); at(g, 'a', a, 4, true); at(g, 'b', b, 4, true); g.instanceCount = a.length / 4; add(g, DARK_V, DARK_F, 1, { transparent: true, depthWrite: false }, { uRound: { value: round } }); };

  // ---- the ground: a ring of large plates with a hole under the factory, so nothing lies on top of each other there
  { const g = new THREE.BufferGeometry(), F = 3200, [x0, y0, x1, y1] = PLATE, v: number[] = [], q = (a: number, b: number, c: number, d: number, z = Z0) => v.push(a, b, z, c, b, z, c, d, z, a, b, z, c, d, z, a, d, z), k = -.235; q(-F, -F, F, y0); q(-F, y1, F, F); q(-F, y0, x0, y1); q(x1, y0, F, y1);
    q(x0, y0, x1, -46.1, k); q(x0, 113.1, x1, y1, k); q(x0, -46.1, -21.7, 113.1, k); q(214.6, -46.1, x1, 113.1, k); /* over the empty edge of the floor picture, up to the white line of the road */ at(g, 'position', v, 3); add(g, LAND_V, LAND_F, -5); }

  // ---- other halls along the roads
  const halls: number[][] = [], hit = (x: number, y: number, r: number) => halls.some(([a, b, w, d]) => Math.abs(x - a) < w / 2 + r && Math.abs(y - b) < d / 2 + r), a: number[] = [], b: number[] = [], sa: number[] = [], sb: number[] = [];
  const row = (y: number, x0: number, x1: number, dmin: number, dmax: number) => { for (let x = x0; x < x1;) { const w = 45 + rnd() * 70, d = dmin + rnd() * (dmax - dmin); if (rnd() > .24) halls.push([x + w / 2, y + (rnd() - .5) * 10, w, d]); x += w + 18 + rnd() * 30; } };
  row(-215, -560, 760, 40, 75); row(-318, -480, 640, 35, 70); row(310, -560, 760, 40, 75); row(415, -420, 620, 35, 65); for (const [x, y] of [[-290, -70], [-300, 40], [-290, 160], [-400, 100], [-405, -30], [410, -70], [405, 40], [415, 165], [530, 100], [525, -40], [268, 190], [268, -95], [-120, 178]]) halls.push([x, y, 55 + rnd() * 45, 45 + rnd() * 35]);
  for (const [x, y, w, d] of halls) { const h = 8 + rnd() * 6; a.push(x, y, w, d); b.push(0, h, rnd(), 0); sa.push(x + h * .35, y + h * .19, w + h * .7, d + h * .38); sb.push(0, 0, 0, 0); }
  many(shape([{ t: block(-.5, -.5, 0, .5, .5, 1).slice(2), part: 0 }, { t: [[[-.5, -.5, 1], [.5, -.5, 1], [.5, 0, 1.12]], [[-.5, -.5, 1], [.5, 0, 1.12], [-.5, 0, 1.12]], [[-.5, 0, 1.12], [.5, 0, 1.12], [.5, .5, 1]], [[-.5, 0, 1.12], [.5, .5, 1], [-.5, .5, 1]]], part: 1 }, { t: [[[.5, -.5, 1], [.5, .5, 1], [.5, 0, 1.12]], [[-.5, .5, 1], [-.5, -.5, 1], [-.5, 0, 1.12]]], part: 0 }]), a, b, HALL_F); dark(sa, sb, 0);

  { const v: number[] = [], z = Z0 + .025; for (const [x, y, w, d] of halls) { const a0 = x - w / 2 - 7, b0 = y - d / 2 - 7, a1 = x + w / 2 + 7, b1 = y + d / 2 + 7; v.push(a0, b0, z, a1, b0, z, a1, b1, z, a0, b0, z, a1, b1, z, a0, b1, z); } const g = new THREE.BufferGeometry(); at(g, 'position', v, 3); add(g, LAND_V, `precision highp float; varying vec3 vP; ${NOISE} ${HAZE} void main() { gl_FragColor = vec4(haze(vec3(.50, .50, .48) * (.92 + .12 * ns(vP.xy / 4.)), vP), 1.); }`, -4); } // concrete yards

  // ---- cars in the car park and on the roads
  { const ca: number[] = [], cb: number[] = [], da: number[] = [], db: number[] = [], car = (x: number, y: number, r: number) => { ca.push(x, y, 1.85, 4.4); cb.push(r, 1.5, rnd(), 0); da.push(x + .3, y + .2, 2.5, 5.1); db.push(r, 0, 0, 0); };
    for (let y = PARK[1]; y + 20.8 <= PARK[3] + 1; y += 20.8) for (let x = PARK[0] + 2.7; x < PARK[2] - 3; x += 2.7) { if (rnd() < .68) car(x, y + 2.9, 0); if (rnd() < .68) car(x, y + 18, 0); }
    for (let k = 0; k < 34; k++) { const e = rnd() < .5; car(-650 + rnd() * 1500, -150 + (e ? -3.4 : 3.4), Math.PI / 2 + (e ? Math.PI : 0)); } for (let k = 0; k < 10; k++) car(332.4, -130 + rnd() * 360, 0);
    many(shape([{ t: block(-.5, -.5, .16, .5, .5, .62, .02), part: 0 }, { t: block(-.44, -.3, .62, .44, .22, 1, .08), part: 1 }]), ca, cb, CAR_F); dark(da, db, 0); }

  // ---- trees: along the factory and the roads, and in groups
  { const ta: number[] = [], tb: number[] = [], da: number[] = [], db: number[] = [];
    const clear = (x: number, y: number, r: number) => x > PLATE[0] - r - 5 && x < PLATE[2] + r + 5 && y > PLATE[1] - r - 5 && y < PLATE[3] + r + 5 || x > PARK[0] - r && x < PARK[2] + r && y > PARK[1] - r && y < PARK[3] + r || hit(x, y, r + 2) || ROADS.some(([a0, b0, a1, b1, w]) => x > Math.min(a0, a1) - w / 2 - r - 1 && x < Math.max(a0, a1) + w / 2 + r + 1 && y > Math.min(b0, b1) - w / 2 - r - 1 && y < Math.max(b0, b1) + w / 2 + r + 1);
    const tree = (x: number, y: number, k = 1) => { const w = (4.2 + rnd() * 3) * k, h = (6 + rnd() * 3.6) * k; if (clear(x, y, w * .45)) return; ta.push(x, y, w, w); tb.push(rnd() * TAU, h, rnd(), 0); da.push(x + h * .33, y + h * .18, w * 1.35, w * 1.1); db.push(.5, 0, 0, 0); };
    const line = (x0: number, y0: number, x1: number, y1: number, gap: number) => { const n = Math.floor(Math.hypot(x1 - x0, y1 - y0) / gap); for (let i = 0; i <= n; i++) if (rnd() > .08) tree(x0 + (x1 - x0) * i / n + rnd() * 1.6, y0 + (y1 - y0) * i / n + rnd() * 1.6, .85); };
    const [x0, y0, x1, y1] = PLATE; line(x0 - 10, y0 - 10, x1 + 10, y0 - 10, 9); line(x0 - 10, y1 + 10, x1 + 10, y1 + 10, 9); line(x0 - 10, y0 - 10, x0 - 10, y1 + 10, 9); line(x1 + 10, y0 - 10, x1 + 10, y1 + 10, 9);
    line(-600, -138, 800, -138, low ? 26 : 15); line(-600, -163, 800, -163, low ? 30 : 17); line(-600, 240, 800, 240, low ? 28 : 16);
    for (let k = 0; k < (low ? 90 : 230); k++) { const q = rnd() * TAU, r = 170 + Math.sqrt(rnd()) * 760, cx = 96 + Math.cos(q) * r * 1.15, cy = 33 + Math.sin(q) * r, w = 12 + rnd() * 34; for (let i = 0; i < 4 + rnd() * 9; i++) tree(cx + (rnd() - .5) * w * 2, cy + (rnd() - .5) * w * 2, 1.1); }
    for (let k = 0; k < (low ? 16 : 40); k++) { const cx = 96 + (rnd() - .5) * 420, cy = 45 + (rnd() - .5) * 380; for (let i = 0; i < 3 + rnd() * 6; i++) tree(cx + (rnd() - .5) * 26, cy + (rnd() - .5) * 26); }
    many(shape([{ t: ball(.5, .62, .36, low ? 6 : 8), part: 0, round: [0, 0, .55] }, { t: ball(.34, .86, .2, low ? 5 : 7), part: 0, round: [0, 0, .75] }, { t: block(-.05, -.05, 0, .05, .05, .4), part: 1 }]), ta, tb, TREE_F); dark(da, db, 1); }
}
