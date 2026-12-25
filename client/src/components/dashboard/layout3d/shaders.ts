/** GLSL of the factory model. Light is baked (per vertex, or per place for things that move); only the sheen on metal follows the camera. z is up. */
export const COMMON_V = /* glsl */`
precision highp float; precision highp int;
uniform sampler2D tLight; uniform float uT, uLM;
varying vec3 vP, vN; varying float vL; flat varying float vK;
float place(vec2 p) { float v = texture2D(tLight, (p + vec2(24., 50.)) / vec2(241., 167.)).r; return v * v * uLM; }
vec3 oct(vec2 e) { e = e / 127. - 1.; vec3 v = vec3(e, 1. - abs(e.x) - abs(e.y)); if (v.z < 0.) v.xy = (1. - abs(v.yx)) * vec2(v.x >= 0. ? 1. : -1., v.y >= 0. ? 1. : -1.); return normalize(v); }
float soft(vec3 n) { return .42 + .46 * max(0., n.z) + .24 * max(0., dot(n, normalize(vec3(-.55, -.3, .5)))); }
`;
/** fixed parts and repeated objects: four 16-bit positions, then normal (2) + material + light */
export const MESH_V = COMMON_V + /* glsl */`
uniform vec3 uLo, uS; attribute vec4 at;
void main() {
  vec3 p = uLo + position / 65535. * uS, n = oct(at.xy); float l = at.w / 255.; l *= l * uLM; vK = at.z;
  #ifdef USE_INSTANCING
    p = (instanceMatrix * vec4(p, 1.)).xyz; n = normalize(mat3(instanceMatrix) * n); l *= place(instanceMatrix[3].xy);
  #endif
  vP = p; vN = n; vL = l; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
/** goods on belts (slide and wrap round) and on turning tables */
export const GOODS_V = COMMON_V + /* glsl */`
attribute vec4 m0, m1, m2, d, l; attribute float top;
void main() {
  vec3 p = position, n = normal; float run = l.x, k = l.w, e = 1., s = 0.;
  mat3 R = mat3(m0.x, m1.x, m2.x, m0.y, m1.y, m2.y, m0.z, m1.z, m2.z); vec3 o = vec3(m0.w, m1.w, m2.w);
  if (run > 0.) { s = mod(d.w + l.y * uT, run); e = smoothstep(0., .15, s) * smoothstep(0., .15, run - s); }
  p = R * (p * e) + o; n = normalize(R * (n / max(vec3(1e-6), vec3(dot(R[0], R[0]), dot(R[1], R[1]), dot(R[2], R[2])))));
  if (run > 0.) p += d.xyz * (s - d.w);
  else { float a = l.y * uT, c = cos(a), q = sin(a); mat2 T = mat2(c, q, -q, c); p.xy = d.xy + T * (p.xy - d.xy); n.xy = T * n.xy; }
  #ifdef CUP
    if (top > .5) k = s > 7.4 ? KFOIL : s > 3.2 ? KGRAVY : KDARK;
  #endif
  vP = p; vN = n; vK = k; vL = place(p.xy) * soft(n); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
/** evaporator fan blades (turn about y) */
export const FAN_V = COMMON_V + /* glsl */`
attribute vec4 m0, m1, m2; attribute float r;
void main() {
  float a = uT * 11. + m0.w * 3. + m2.w, c = cos(a), s = sin(a); vec3 p = position * r; p.xz = mat2(c, s, -s, c) * p.xz; mat3 R = mat3(m0.x, m1.x, m2.x, m0.y, m1.y, m2.y, m0.z, m1.z, m2.z);
  p = R * p + vec3(m0.w, m1.w, m2.w); vP = p; vN = R * vec3(0., -1., 0.); vK = KFAN; vL = place(p.xy) * .8; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
/** people: every pose and step is a row of a texture; two rows are blended */
export const PEOPLE_V = COMMON_V + /* glsl */`
uniform highp sampler2D tPose; attribute float slot; attribute vec4 a, b, k0, k1;
vec3 row(float f, float o) { return texelFetch(tPose, ivec2(gl_VertexID, int(f + o)), 0).xyz; }
void main() {
  float t = fract(b.z + uT * b.w) * b.y, i = floor(t), j = mod(i + 1., b.y), f = t - i;
  vec3 p = mix(row(b.x + i, 0.), row(b.x + j, 0.), f), n = mix(row(b.x + i, FRAMES), row(b.x + j, FRAMES), f); float h = p.z;
  float c = cos(a.z), s = sin(a.z); mat2 R = mat2(c, s, -s, c); p *= a.w; p.xy = R * p.xy + a.xy; n.xy = R * n.xy; n = normalize(n);
  vK = slot < .5 ? k0.x : slot < 1.5 ? k0.y : slot < 2.5 ? k0.z : slot < 3.5 ? k0.w : slot < 4.5 ? k1.x : slot < 5.5 ? k1.y : k1.z;
  vP = p; vN = n; vL = place(p.xy) * soft(n) * (.62 + .38 * smoothstep(0., 1.1, h)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
export const MAIN_F = /* glsl */`
precision highp float; precision highp int;
uniform sampler2D tPal; uniform float uT, uExp; varying vec3 vP, vN; varying float vL; flat varying float vK;
float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 room(vec3 r) { vec3 c = mix(vec3(.05, .06, .07), vec3(.55, .59, .63), smoothstep(-.35, .85, r.z)); c += vec3(1.9, 1.85, 1.75) * smoothstep(.72, .95, dot(r, normalize(vec3(-.55, -.3, .78)))); return c + vec3(.35, .4, .46) * smoothstep(.8, .97, dot(r, normalize(vec3(.6, .55, .5)))); }
vec3 show(vec3 c) { c *= uExp; float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p > .76) { float q = 1. - .0576 / (p - .52); c *= q / p; c = mix(c, vec3(q), 1. - 1. / (.15 * (p - q) + 1.)); } return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(.41666)) - .055, step(.0031308, c)); }
void main() {
  int k = int(vK + .5); vec4 q = texelFetch(tPal, ivec2(k, 0), 0), w = texelFetch(tPal, ivec2(k, 1), 0); vec3 n = normalize(vN), v = normalize(cameraPosition - vP); if (dot(n, v) < 0.) n = -n;
  float rough = q.a, metal = w.r, glow = w.g * 8., g = 1.;
  #ifndef LOW
    g = .90 + .20 * noise(vP * 2.3); if (vP.z < 1.1 && metal < .5) g *= 1. - .22 * (1.1 - vP.z) * smoothstep(.35, .8, noise(vP * vec3(1.7, 1.7, 5.)));
  #endif
  vec3 c = q.rgb * g, r = reflect(-v, n), e = room(r); float f = pow(1. - max(0., dot(n, v)), 5.); float gl = 1. - rough;
  vec3 dif = c * vL * (1. - .78 * metal), spec = mix(vec3(.04 + .5 * f * gl) * gl, c * (.62 + .3 * gl), metal) * e * (.22 + .78 * min(1.4, vL));
  vec3 o = dif + spec; if (w.b > .5) o += q.rgb * 3. * step(.5, fract(uT * 1.1 + floor(vP.x * .3) * .37)); else o += q.rgb * glow;
  gl_FragColor = vec4(show(o), 1.);
}`;
export const FLOOR_V = `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
/** the floor picture already contains light, dirt, signs on the ground and shadows */
export const FLOOR_F = /* glsl */`
precision highp float; uniform sampler2D tFloor; uniform vec4 uRoom; uniform float uHot, uT; varying vec3 vP;
void main() {
  vec3 c = texture2D(tFloor, vec2(vP.x + 24., 117. - vP.y) / vec2(241., 167.)).rgb, v = normalize(cameraPosition - vP), r = vec3(-v.xy, v.z);
  float f = pow(1. - v.z, 4.), s = smoothstep(.9, .995, dot(r, normalize(vec3(-.55, -.3, .78)))) * exp(-distance(cameraPosition, vP) / 45.); /* the shine is for close views */ if (vP.z > -.1) c += (vec3(.5, .55, .6) * f + .10 * s) * .35;
  vec2 a = vP.xy - uRoom.xy, b = uRoom.zw - vP.xy; float i = min(min(a.x, a.y), min(b.x, b.y));
  if (i > 0. && uHot > 0.) c = mix(c, vec3(.15, .85, 1.), uHot * (.10 + .55 * smoothstep(.75, .15, i) * (.75 + .25 * sin(uT * 3.))));
  gl_FragColor = vec4(c, 1.);
}`;
export const BELT_V = `attribute vec4 m0, m1, m2; attribute vec3 b; varying vec3 vB; varying float vL; uniform sampler2D tLight; uniform float uLM;
void main() { vec3 p = vec3(position.x * b.x, position.y * b.y, .014); vB = vec3(p.x, position.y, b.z); p = vec3(dot(m0, vec4(p, 1.)), dot(m1, vec4(p, 1.)), dot(m2, vec4(p, 1.))); float v = texture2D(tLight, (p.xy + vec2(24., 50.)) / vec2(241., 167.)).r; vL = v * v * uLM; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
export const BELT_F = `precision highp float; varying vec3 vB; varying float vL; uniform float uT;
void main() { float s = fract((vB.x - uT * .2) / .32), w = fwidth(vB.x / .32), k = (1. - smoothstep(.05, .05 + w, abs(s - .5))) * clamp(1.5 - w * 2., 0., 1.); vec3 c = vB.z < .5 ? mix(vec3(.10, .26, .55), vec3(.045, .13, .33), k) : mix(vec3(.52, .54, .55), vec3(.25), k); gl_FragColor = vec4(pow(c * min(1.25, vL + .1), vec3(.62)) , 1.); }`;
export const STEAM_V = `attribute vec4 a; attribute vec4 b; varying vec2 vU; varying float vA; varying vec2 vC; uniform float uT, uPuff;
void main() {
  float ph = fract(sin(dot(a.xy, vec2(12.9, 78.2))) * 43758.5), plume = step(b.z, 4.5), k = fract(uT * mix(.05, .16, plume) + ph + b.w * .5), g = mix(1., .72 + .55 * k, plume);
  vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) + vec3(0., 0., .6 * plume));
  vec3 p = a.xyz + vec3(0., 0., b.x * (.5 + plume * .34 * k)); p.x += sin(uT * .5 + ph * 9.) * .25 * (1. - plume + k);
  p += (r * position.x * a.w + u * position.y * b.x) * g; vU = position.xy + .5; vC = vec2(mod(b.z, 4.), floor(b.z / 4.)); vA = b.y * sin(3.14159 * k) * uPuff; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
export const STEAM_F = `precision highp float; uniform sampler2D tSteam; uniform float uT; varying vec2 vU, vC; varying float vA;
void main() { vec2 u = vU; u.x += .035 * sin(u.y * 9. - uT * 1.7) * u.y; u = clamp(u, 0., 1.); float d = texture2D(tSteam, (vC + vec2(u.x, 1. - u.y)) * vec2(.25, .5)).r; gl_FragColor = vec4(vec3(.93, .95, .96), d * vA * .85); }`;
export const SIGN_V = `attribute vec2 uv2_; attribute float l; varying vec2 vU; varying float vL; uniform float uLM; void main() { vU = uv2_; vL = l * l * uLM; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
export const SIGN_F = `precision highp float; uniform sampler2D tSign; varying vec2 vU; varying float vL; void main() { vec4 c = texture2D(tSign, vU); if (c.a < .04) discard; gl_FragColor = vec4(c.rgb * min(1.05, pow(vL * .85, .45)), c.a); }`;
export const BLOB_V = `attribute vec4 a; varying vec2 vU; void main() { vU = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(a.xy + position.xy * a.z, .016, 1.); }`;
export const BLOB_F = `precision highp float; varying vec2 vU; void main() { float d = 1. - length(vU); if (d <= 0.) discard; gl_FragColor = vec4(0., .01, 0., .5 * d * d * (3. - 2. * d)); }`;
/** the sky: blue above, pale at the horizon, where the land fades into it */
export const SKY_V = `varying vec3 vD; void main() { vec4 q = inverse(projectionMatrix) * vec4(position.xy, 1., 1.); vD = mat3(inverse(viewMatrix)) * (q.xyz / q.w); gl_Position = vec4(position.xy, 1., 1.); }`;
export const SKY_F = `precision highp float; varying vec3 vD;
void main() { float h = normalize(vD).z; gl_FragColor = vec4(mix(vec3(.74, .84, .92), vec3(.22, .50, .84), smoothstep(-.02, .5, h)), 1.); }`;
/**
 * clouds: soft pictures that face the camera. a = centre, size; b = turn, thickness, layer (0 = far round the factory, 1 = low over it, 2 = high over it), drift;
 * c = width : height, picture (0 = puff, 1 = streaks of ice), shade (0 = white, 1 = grey rain cloud)
 */
export const CLOUD_V = `attribute vec4 a; attribute vec4 b; attribute vec3 c; varying vec2 vU, vK; varying float vA, vS; uniform float uT, uSky, uHigh;
void main() {
  vec3 p = a.xyz; float up = step(.5, b.z), big = step(1.5, b.z), w = mix(mix(2200., 420., up), 1700., big); p.x = mod(p.x - 96. + uT * b.w + w, 2. * w) - w; float e = smoothstep(w, w * .8, abs(p.x));
  float mid = smoothstep(.3, 1., length(vec2(p.x, p.y - 33.) / (vec2(125., 88.) * mix(1., 2.3, big)))); e *= mix(1., mix(.10, 1., mid), up); p.x += 96.; // thinner over the factory, wherever the wind has taken them
  vec4 v = viewMatrix * vec4(p, 1.), n = projectionMatrix * v; float edge = .85 * smoothstep(.72, 1.05, length(n.xy / max(n.w, 1.))); // those at the edge of the picture stay when the others make way
  float s = sin(b.x), k = cos(b.x), far = length(cameraPosition); v.xy += mat2(k, s, -s, k) * (position.xy * vec2(c.x, 1.)) * a.w; vU = position.xy + .5; vS = position.y * k + position.x * s; vK = c.yz;
  vA = b.y * e * smoothstep(14000., 6000., far) * mix(smoothstep(60., 260., -v.z), uSky * max(uHigh, edge) * smoothstep(30., mix(190., 420., big), -v.z), up); gl_Position = projectionMatrix * v;
}`;
const CLOUD_LOOK = `
  vec3 t = texture2D(tCloud, vU).rgb; float a = mix(t.r, t.b, vK.x) * vA; if (a < .004) discard; float l = clamp(.55 + vS * .7 + (t.g - .5) * .9, 0., 1.);
  vec3 col = mix(mix(vec3(.70, .79, .90), vec3(1.), max(l, vK.x * .9)), mix(vec3(.36, .42, .50), vec3(.74, .79, .84), l), vK.y);`;
export const CLOUD_F = `precision highp float; uniform sampler2D tCloud; varying vec2 vU, vK; varying float vA, vS; void main() { ${CLOUD_LOOK} gl_FragColor = vec4(col, a); }`;
/** the clouds the camera falls through: they come towards it in step with the change of its height (uFall), whatever the scale. a = direction, place in the fall, size, turn */
export const FALL_V = `attribute vec4 a; varying vec2 vU, vK; varying float vA, vS; uniform float uFall, uThrough, uWide;
void main() {
  float u = fract(a.y + uFall), g = exp((u - 1.) * 3.1), r = (.30 + 1.5 * fract(a.y * 7.31)) * g * 1.9, s = sin(a.w + u), k = cos(a.w + u); vec2 p = position.xy * a.z * g * 2.6; p = vec2(k * p.x - s * p.y, s * p.x + k * p.y) + vec2(cos(a.x), sin(a.x)) * r;
  vU = position.xy + .5; vS = position.y * k + position.x * s; vK = vec2(0., 0.); vA = uThrough * smoothstep(0., .35, u) * smoothstep(1., .72, u); gl_Position = vec4(p.x / uWide, p.y, 0., 1.);
}`;
/** sunlight: beams from a corner through the gaps of the clouds, a warm glow, a halo as under cirrostratus, and the ghosts of a lens. Added to the picture */
export const FLARE_V = `varying vec2 vU; uniform float uWide; void main() { vU = position.xy * vec2(uWide, 1.); gl_Position = vec4(position.xy, 0., 1.); }`;
export const FLARE_F = `precision highp float; varying vec2 vU; uniform float uFlare, uT, uWide; uniform vec2 uSun;
float h(float n) { return fract(sin(n * 91.7) * 43758.5); } float n1(float x) { float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.), f * f * (3. - 2. * f)); }
float ghost(vec2 p, vec2 c, float r, float e) { float d = length(p - c); return smoothstep(r, r - e, d) * (.45 + .55 * smoothstep(r * .5, r, d)); }
void main() {
  vec2 s = uSun * vec2(uWide, 1.), q = vU - s; float d = length(q), t = atan(q.y, q.x);
  float beam = pow(n1(t * 9. + uT * .10) * .6 + n1(t * 23. - uT * .16 + 7.) * .4, 2.6) * 1.9 * exp(-d * .62) * smoothstep(.02, .5, d);
  vec3 c = vec3(1., .90, .70) * beam * .62 + vec3(1., .86, .62) * (.055 / (d * d + .055)) * .75 + vec3(1., .95, .85) * exp(-d * 1.5) * .20;
  c += (vec3(.9, .35, .2) * smoothstep(.05, 0., abs(d - .86)) + vec3(.3, .8, .4) * smoothstep(.05, 0., abs(d - .90)) + vec3(.25, .45, 1.) * smoothstep(.05, 0., abs(d - .94))) * .07;
  c += vec3(.45, .75, 1.) * ghost(vU, s * .42, .085, .02) * .10 + vec3(1., .7, .35) * ghost(vU, s * .1, .045, .015) * .12 + vec3(.5, 1., .7) * ghost(vU, -s * .24, .12, .03) * .06 + vec3(1., .55, .5) * ghost(vU, -s * .52, .20, .05) * .055 + vec3(.6, .7, 1.) * ghost(vU, -s * .8, .07, .02) * .10;
  c += vec3(1., .92, .8) * .28 * exp(-abs(q.y) * 46.) * exp(-abs(q.x) * 1.7);
  gl_FragColor = vec4(c * uFlare, 1.);
}`;
