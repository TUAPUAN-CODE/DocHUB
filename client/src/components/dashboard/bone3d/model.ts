/**
 * The tuna skeleton of the bone check F3QCPF51. Every bone is a real 3D mesh (public/bone3d/tuna.bin) shaped from the anatomy picture, with the surface
 * of that picture on it (tuna.webp). The home view is the camera the picture was made with, so there the model looks like the picture; turned, the light
 * is worked out again for every point. One half of the skeleton is stored, the other is drawn mirrored. Part numbers are kept per point:
 * 1-10 = No.1-No.10 of the form, 0 = bones that are not counted (skull, fins, tail fin …).
 * Two painters draw the same scene: the graphics card (gpuPainter, WebGL) and the processor (cpuPainter -> cpu.ts) for browsers that give no WebGL.
 */
import * as THREE from 'three';
import { A0, BONE, CA, D, FOG, LIT, SA, SW, sway, type Draw, type Shot, type V3 } from './cpu';
import { glowTable } from './glow';
import { VER } from './parts';

interface Head { n: number; i: number; wide: boolean; draw: Draw; pivot: V3[]; far: number[][]; farShift: [number, number]; spot: Record<string, V3> }
interface Mesh { head: Head; pos: Int16Array; nrm: Int8Array; uv: Uint16Array; idx: Uint16Array | Uint32Array; glow?: Uint8Array }

/** 1 unit = 100 px of the anatomy picture, middle at px 685, 390 */
const VIEW_W = 12.2, VIEW_H = 6.02;
const unproject = (u: number, v: number): V3 => { const x = (u - 685) / 100, y = (v - 390) / 100, t = D * CA / (D * CA + x * SA); return [D * SA + t * (x * CA - D * SA), -t * y, 0]; };
export const VIEWS: Record<string, [number, number]> = { tilt: [A0, 0], side: [0, 0], top: [0, 1.5], front: [-1.36, .10] };

/* ---- files (read once, shared by every copy on the page) ---- */
let mesh: Promise<Mesh> | null = null;
const loadMesh = () => (mesh ??= fetch(`/bone3d/tuna.bin${VER}`).then((r) => { if (!r.ok) throw new Error(`tuna.bin ${r.status}`); return r.arrayBuffer(); }).then((b) => {
  const len = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, len))) as Head, n = head.n;
  let o = 4 + len; const take = (bytes: number) => { const at = o; o += Math.ceil(bytes / 4) * 4; return at; };
  return { head, pos: new Int16Array(b, take(n * 8), n * 4), nrm: new Int8Array(b, take(n * 4), n * 4), uv: new Uint16Array(b, take(n * 4), n * 2), idx: head.wide ? new Uint32Array(b, take(head.i * 4), head.i) : new Uint16Array(b, take(head.i * 2), head.i) };
}).catch((e) => { mesh = null; throw e; }));
const loadPicture = (url: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(`${url} not loaded`)); i.src = url; });

/** the reduced list of triangles for the processor: same points, about a third of the triangles */
let lite: Promise<{ draw: Draw; idx: Uint16Array }> | null = null;
const loadLite = () => (lite ??= fetch(`/bone3d/tuna-lite.bin${VER}`).then((r) => { if (!r.ok) throw new Error(`tuna-lite.bin ${r.status}`); return r.arrayBuffer(); }).then((b) => {
  const len = new DataView(b).getUint32(0, true); return { draw: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, len))).draw as Draw, idx: new Uint16Array(b, 4 + len) };
}).catch((e) => { lite = null; throw e; }));

const VERT = `attribute vec4 aP,aN,aG;attribute vec2 aU;
uniform float uT,uAmp,uM,uHeat[11];uniform vec3 uTint[11];uniform mat3 uF1,uF2,uF3;uniform vec3 uP1,uP2,uP3,uS1;
varying vec3 vN0,vN,vW,vO,vS;varying vec2 vU;varying float vPart,vIns,vEm,vHot,vFar;varying vec3 vHotC;
float sw(float x){float s=max(0.,(x+5.6)/11.2);return uAmp*(${SW.head.toFixed(3)}+${SW.tail.toFixed(3)}*s*s)*sin(x*${SW.k.toFixed(3)}-uT*${SW.w.toFixed(3)});}
void main(){
 vec3 p=aP.xyz/3200.,n=normalize(aN.xyz);vO=p;vN0=n;vU=aU;
 float w=aP.w<0.?aP.w+65536.:aP.w;vEm=floor(w/256.);vIns=(w-vEm*256.)/255.;vEm/=255.;
 float g=floor(aN.w/16.+.01);vPart=aN.w-16.*g;int part=int(clamp(vPart+.5,0.,10.));
 // how much the point is lit by the parts that are pointed at: its own and two beside it (glow.ts)
 int ga=int(mod(aG.y,16.)+.5),gb=int(floor(aG.y/16.)+.5);vec3 q=vec3(uHeat[part]*aG.x,uHeat[ga]*aG.z,uHeat[gb]*aG.w)/255.;float qs=q.x+q.y+q.z;vHot=min(1.,qs);vHotC=qs>.002?(uTint[part]*q.x+uTint[ga]*q.y+uTint[gb]*q.z)/qs:vec3(1.);
 float home=dot(p-vec3(${(D * SA).toFixed(5)},0.,${(D * CA).toFixed(5)}),vec3(${(-SA).toFixed(6)},0.,${(-CA).toFixed(6)}));
 if(g>3.5){p=uP3+uF3*(p-uP3);n=uF3*n;}else if(g>1.5&&g<2.5){p=uP2+uF2*(p-uP2);n=uF2*n;}else if(g>.5&&g<1.5){p=uP1+uS1+uF1*(p-uP1);n=uF1*n;}
 p.z*=uM;n.z*=uM;
 float a=atan((sw(p.x+.05)-sw(p.x-.05))/.1),c=cos(a),s=sin(a);
 vW=vec3(p.x-s*p.z,p.y,sw(p.x)+c*p.z);vN=vec3(c*n.x-s*n.z,n.y,s*n.x+c*n.z);vS=vec3(-s,0.,c)*(g>2.5?-1.:uM);
 vec4 m=viewMatrix*vec4(vW,1.);vFar=max(0.,-m.z-home);gl_Position=projectionMatrix*m;
}`;
/* the light of the picture, measured on its bones: from above and from the side of the viewer. Colour = picture x light now / light in the picture */
const FRAG = `uniform sampler2D uMap;uniform mat3 uAz;uniform vec3 uCam,uFog;uniform float uT,uHotK,uMode,uDetail,uTurn;uniform vec3 uEdge;
varying vec3 vN0,vN,vW,vO,vS,vHotC;varying vec2 vU;varying float vPart,vIns,vEm,vHot,vFar;
float hs(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
float lit(vec3 n){return max(.16,.92+.50*n.y+.53*n.z);}
void main(){
 const vec3 E=vec3(${SA.toFixed(5)},0.,${CA.toFixed(5)});vec4 tx=texture2D(uMap,vU);vec3 N=normalize(vN),N0=normalize(vN0),V=normalize(uCam-vW),c;bool in_=!gl_FrontFacing;
 // the picture is shown smaller than it is: take it a little finer than the card would, and lift the fine lines out of it
 tx.rgb=texture2D(uMap,vU,-.75).rgb;tx.rgb=clamp(tx.rgb+(tx.rgb-texture2D(uMap,vU,1.7).rgb)*.60*(1.-vEm),0.,1.);tx.rgb=mix(tx.rgb,tx.rgb*tx.rgb*(3.-2.*tx.rgb),.22*(1.-vEm));c=tx.rgb;
 float gz=dot(N0,E);if(gz<0.)N0-=2.*gz*E; // the surface was lit from the side of the viewer
 // where the picture looks along the surface it has no detail: calm colour with the grain of bone
 float g=(1.-smoothstep(.08,.30,abs(gz)))*step(uMode,.5)*(1.-vEm)*uTurn;
 if(g>.01){float q=ns(vO*9.)*.5+ns(vO*23.)*.3+ns(vO*61.)*.2;c=mix(c,texture2D(uMap,vU,3.).rgb*(.80+.40*q),g*.8);}
 if(uDetail>.01){float q=ns(vO*70.)*.6+ns(vO*150.)*.4;c*=1.+(q-.5)*.22*uDetail*(1.-vEm);}
 float deep=in_&&uMode<.5?smoothstep(.15,.60,-dot(N,V)):0.; // how far inside the skull: its rim still has the colour of the outer side
 if(in_&&uMode<1.5&&(uMode>.5||deep>.5))N=-N;
 vec3 H=uAz*N;float r=clamp(lit(H)/lit(N0),.34,2.3);r=mix(r,1.,vEm);
 float side=smoothstep(.05,-.65,dot(normalize(vS),V))*vIns;
 c*=r*mix(vec3(1.),vec3(.60,.575,.55),side);
 if(deep>0.)c=mix(c,tx.rgb*vec3(.36,.325,.285)*mix(.7,1.25,H.y*.5+.5),deep);
 // light dancing on what faces up
 vec2 k=vW.xz*1.25+vec2(vW.y*.45,vW.y*.2);float t=uT*.5,ca=sin(k.x*1.3+sin(k.y*1.9+t*1.2)*1.1+t)+sin(k.y*2.0+sin(k.x*1.2-t)*1.3-t*.8);
 ca=1./(1.+ca*ca*2.2);c*=1.+(ca-.5)*.20*smoothstep(-.35,.9,N.y)*(1.-vEm);
 c=mix(c,uFog,(1.-exp(-vFar*.058))*(1.-.5*vEm));
 // a part that is pointed at is lit like the bones with painted lights: its shadows fill with the colour of its card, what is bright stays nearly white, the grain is kept. The other bones keep their colour and step back a little
 if(uHotK>.005){const vec3 bone=vec3(${BONE.map((x) => x.toFixed(3)).join()});float l=dot(c,vec3(.35,.45,.2));vec3 h=(l*${LIT.gain.toFixed(3)}+${LIT.lift.toFixed(3)})*(1.+${LIT.beat.toFixed(3)}*sin(uT*2.2))*mix(bone,vHotC,${LIT.deep.toFixed(3)}-${LIT.pale.toFixed(3)}*smoothstep(${LIT.from.toFixed(3)},${LIT.to.toFixed(3)},l));
  c=mix(c,mix(mix(c,l*bone,.75)*.86,h,vHot),uHotK);}
 float al=uMode<.5?1.:tx.a;if(uMode>1.5){float b=dot(normalize(vS),V);if(vPart>.5)al*=smoothstep(-.93,-.70,b);else{float q=smoothstep(.1,-.7,b);c=min(c*(1.+.95*q),mix(vec3(1.),vec3(.70,.72,.74),q));al=pow(al,1.-.45*q);}} // the pair of fins on the far side; teeth of the far jaw only when they can be seen
 // enlarged, the fish fades out towards the edge of its window instead of being cut off
 float ed=1.;if(uEdge.z>0.){vec2 e=min(gl_FragCoord.xy,uEdge.xy-gl_FragCoord.xy);ed=smoothstep(0.,uEdge.z,min(e.x,e.y));}
 gl_FragColor=uMode<.5?vec4(c*ed,ed):vec4(c,al*ed);
}`;
/** the breast fin covers what is behind it, for the pointer too */
const PICK = 'uniform sampler2D uMap;uniform float uMode;varying vec2 vU;varying float vPart;void main(){if(uMode>1.5&&texture2D(uMap,vU).a<.5)discard;float n=floor(vPart+.5);if(abs(vPart-n)>.004)discard;gl_FragColor=vec4((n+1.)/255.,0.,0.,1.);}';
/** what shines, for the light in the water behind it: the colour of the parts that are pointed at, deeper than on the bone; black for everything that covers them */
const SHINE = 'uniform sampler2D uMap;uniform float uMode;varying float vHot;varying vec3 vHotC;varying vec2 vU;void main(){if(uMode>.5&&(uMode<1.5||texture2D(uMap,vU).a<.5))discard;gl_FragColor=vec4(pow(vHotC/max(vHotC.r,max(vHotC.g,vHotC.b)),vec3(1.5))*vHot*vHot,1.);}';
const FLAT = 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const BLUR = 'uniform sampler2D m;uniform vec2 d;varying vec2 u;void main(){vec3 c=texture2D(m,u).rgb*.1964;c+=(texture2D(m,u+d*1.411).rgb+texture2D(m,u-d*1.411).rgb)*.2969;c+=(texture2D(m,u+d*3.294).rgb+texture2D(m,u-d*3.294).rgb)*.0945;c+=(texture2D(m,u+d*5.176).rgb+texture2D(m,u-d*5.176).rgb)*.0104;gl_FragColor=vec4(c,1.);}';
/** soft lights around the coloured bones: px of the picture, radius px, colour */
const GLOWS: [number, number, number, V3, number][] = [
  [503, 298, 46, [.10, .62, .66], .30], [478, 515, 44, [.12, .60, .66], .26], [690, 330, 92, [.75, .42, .12], .16], [935, 376, 84, [.80, .16, .18], .20],
  [915, 289, 26, [.18, .75, .80], .40], [946, 301, 26, [.85, .55, .16], .40], [977, 314, 25, [.86, .42, .16], .36], [1006, 329, 25, [.26, .26, .95], .42], [1035, 339, 19, [.24, .26, .75], .28], [1063, 349, 16, [.28, .30, .55], .18],
  [948, 462, 30, [.95, .25, .20], .42], [979, 447, 25, [.80, .24, .20], .28], [1008, 433, 25, [.26, .24, .95], .42], [1036, 420, 18, [.24, .26, .66], .22],
];
/** thin measuring arcs around the skeleton (px of the picture): curve, ticks at both ends and between, a crossing line with a light where they meet */
const ARCS: { c: [number, number][]; x: [number, number][]; at: [number, number]; end: number; ticks?: number }[] = [
  { c: [[122, 361], [149, 344], [174, 328], [199, 313], [225, 299], [251, 286], [278, 273], [305, 260.5], [333, 249], [360, 239], [388, 230], [420, 220], [443, 214], [470, 207], [501, 202]], x: [[302, 224], [318, 255]], at: [318, 255], end: 7, ticks: 12 },
  { c: [[906.7, 252.7], [940, 265], [970, 279], [996.5, 292.5], [1030, 309], [1073, 322.5], [1097, 327.7]], x: [[1012.7, 261.5], [996.5, 292.5]], at: [996.5, 292.5], end: 6 },
  { c: [[938, 500.7], [973, 483.3], [1010.7, 463.3], [1046.7, 446.7], [1073, 436.7], [1098, 431]], x: [[1027, 495], [1010.7, 463.3]], at: [1010.7, 463.3], end: 6 },
  { c: [[620, 576], [667, 568.3], [700, 561.7], [743, 549.3], [783, 534], [812, 522.3]], x: [[725.5, 507.8], [733.3, 526.7], [743.3, 549.3], [757.7, 579]], at: [743.3, 549.3], end: 7 },
];

/** fine strings that join the small finlets above and below the tail stalk */
const STRINGS: [number, number][][] = [
  [[896, 284], [905, 287.5], [921, 293.5], [938, 300.5], [954, 307], [969, 313.5], [985, 320], [998, 325.5], [1013, 331.5], [1028, 337], [1042, 342.5], [1056, 347.5], [1072, 352.5], [1098, 359.5]],
  [[930, 465], [945, 461.5], [957, 457.5], [972, 451.5], [988, 445], [1003, 438], [1018, 431], [1033, 423.5], [1045, 417.5], [1056, 411.5], [1068, 405], [1085, 401], [1098, 400]],
];

const rotation = (x: number, y: number, z: number) => new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z, 'ZYX')));

/** the moving parts of the scene, shared by both painters. The names are those of the shaders above */
const makeState = (h: Head) => ({
  uT: { value: 1.2 }, uAmp: { value: 0 }, uHeat: { value: new Array<number>(11).fill(0) }, uTint: { value: Array.from({ length: 11 }, () => new THREE.Color('#fff')) }, uHotK: { value: 0 }, uFog: { value: new THREE.Color(...FOG) },
  uCam: { value: new THREE.Vector3() }, uAz: { value: new THREE.Matrix3() }, uDetail: { value: 0 }, uTurn: { value: 0 }, uEdge: { value: new THREE.Vector3() },
  uP1: { value: new THREE.Vector3(...h.pivot[0]) }, uP2: { value: new THREE.Vector3(...h.pivot[1]) }, uP3: { value: new THREE.Vector3(...h.pivot[2]) }, uF2: { value: new THREE.Matrix3() }, uF3: { value: new THREE.Matrix3() },
});
type State = ReturnType<typeof makeState>;
type Fins = { uF1: { value: THREE.Matrix3 }; uS1: { value: THREE.Vector3 } }[];
interface Painter {
  size(w: number, h: number, ratio: number): void; ratio(): number;
  /** still working on the last picture: the scene has to wait, so that lines and rings stay on the bones that are shown */
  busy(): boolean;
  /** a picture that was asked for earlier has come to the page (processor only) */
  shown(): boolean;
  paint(W: number, H: number): void;
  /** part number + 1 around a point: calls see(id, distance squared) and gives the id at the point itself (0 = nothing) */
  look(x: number, y: number, W: number, H: number, see: (id: number, d: number) => void): number;
  dispose(): void;
}
const glow = (i: number, t: number, hotK: number) => GLOWS[i][4] * (1 + .22 * Math.sin(t * 1.7 + i * 1.9)) * (1 - .85 * hotK);

/** throws when the browser gives no WebGL, or only emulates it (then the processor painter is quicker) */
function openGpu(canvas: HTMLCanvasElement) {
  const want: WebGLContextAttributes = { alpha: true, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true };
  const context = (canvas.getContext('webgl2', want) ?? canvas.getContext('webgl', want)) as WebGLRenderingContext | null; if (!context) throw new Error('no WebGL');
  return new THREE.WebGLRenderer({ canvas, context, alpha: true });
}

/** the graphics card */
function gpuPainter(ren: THREE.WebGLRenderer, img: HTMLImageElement, S: State, fins: Fins, cam: THREE.PerspectiveCamera, m: Mesh, onLost: () => void): Painter {
  const canvas = ren.domElement, map = new THREE.Texture(img); map.flipY = false; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = Math.min(8, ren.capabilities.getMaxAnisotropy()); map.needsUpdate = true;
  const U = { ...S, uMap: { value: map } };
  const geo = (part: keyof Head['draw']) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('aP', aP); g.setAttribute('aN', aN); g.setAttribute('aU', aU); g.setAttribute('aG', aG); g.setIndex(index); g.setDrawRange(m.head.draw[part][0], m.head.draw[part][1]); return g;
  };
  const aP = new THREE.BufferAttribute(m.pos, 4), aN = new THREE.BufferAttribute(m.nrm, 4), aU = new THREE.BufferAttribute(m.uv, 2, true), aG = new THREE.BufferAttribute(m.glow ??= glowTable(m.head.n, m.pos, m.nrm, m.idx, m.head.draw), 4), index = new THREE.BufferAttribute(m.idx, 1);
  const trash: { dispose(): void }[] = [map];
  const body = new THREE.Scene(), pick = new THREE.Scene(), shine = new THREE.Scene();
  const make = (part: keyof Head['draw'], side: 0 | 1, mode: number) => {
    const g = geo(part), own = { uM: { value: side ? -1 : 1 }, uMode: { value: mode }, ...fins[side] };
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: part === 'head' || part === 'veil' ? THREE.DoubleSide : THREE.FrontSide, uniforms: { ...U, ...own }, transparent: mode > 0, depthWrite: mode === 0 });
    const o = new THREE.Mesh(g, mat); o.frustumCulled = false; o.scale.z = side ? -1 : 1; body.add(o); trash.push(g, mat); // scale only tells three which way round the triangles are
    const twin = (to: THREE.Scene, frag: string, face: THREE.Side) => { const tm = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, side: face, uniforms: { ...U, ...own }, depthWrite: mode !== 1 }), q = new THREE.Mesh(g, tm); q.frustumCulled = false; q.scale.z = o.scale.z; q.renderOrder = mode; to.add(q); trash.push(tm); return q; };
    return { o, seen: [twin(pick, PICK, THREE.DoubleSide), twin(shine, SHINE, mat.side)] };
  };
  for (const side of [0, 1] as const) { make('head', side, 0); make('sym', side, 0); } make('one', 0, 0);
  const veil = make('veil', 0, 1).o, fin = [make('fin', 0, 2), make('fin', 1, 2)];
  body.children.forEach((o) => { o.renderOrder = o === veil ? 3 : 1; });
  // lights around the coloured bones: added to the water behind the skeleton
  const gg = new THREE.PlaneGeometry(2, 2), sprites = GLOWS.map(([u, v, r, c, k]) => {
    const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { c: { value: new THREE.Color(...c) }, k: { value: k }, p: { value: new THREE.Vector3(...unproject(u, v)) }, r: { value: r / 100 } },
      vertexShader: 'uniform vec3 p;uniform float r;varying vec2 u;void main(){u=position.xy;vec4 m=viewMatrix*vec4(p,1.);m.xy+=position.xy*r;gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform vec3 c;uniform float k;varying vec2 u;void main(){float d=length(u),a=max(0.,1.-d);a=a*a*(.6+.4*a);gl_FragColor=vec4(c*k*a,0.);}' });
    const o = new THREE.Mesh(gg, mat); o.frustumCulled = false; o.renderOrder = -1; body.add(o); trash.push(mat); return { mat, k, p: unproject(u, v) };
  }); trash.push(gg);

  // the light of a part that is pointed at in the water behind it: its shape, small, blurred twice (close and wide). The skeleton is drawn over it, so whatever is in front covers it
  const halo = [3, 3, 3, 9, 9, 3].map((div) => ({ div, t: new THREE.WebGLRenderTarget(4, 4, { generateMipmaps: false }) })); halo.forEach((x) => trash.push(x.t));
  const quad = (frag: string, uniforms: Record<string, THREE.IUniform>, add = false) => { const mat = new THREE.ShaderMaterial({ vertexShader: FLAT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...(add ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } : { blending: THREE.NoBlending }) }), o = new THREE.Mesh(gg, mat), sc = new THREE.Scene(); o.frustumCulled = false; sc.add(o); trash.push(mat); return sc; };
  const bu = { m: { value: null as THREE.Texture | null }, d: { value: new THREE.Vector2() } }, blur = quad(BLUR, bu);
  const lay = quad(`uniform sampler2D a,b;uniform vec3 uEdge;uniform float uT;varying vec2 u;void main(){float ed=1.;if(uEdge.z>0.){vec2 e=min(gl_FragCoord.xy,uEdge.xy-gl_FragCoord.xy);ed=smoothstep(0.,uEdge.z,min(e.x,e.y));}vec3 h=texture2D(a,u).rgb*${LIT.near.toFixed(3)}+texture2D(b,u).rgb*${LIT.wide.toFixed(3)};float m=max(h.r,max(h.g,h.b));gl_FragColor=vec4(h*(m>.001?${LIT.aura.toFixed(3)}*(1.-exp(-1.5*m))/m:0.)*ed*(1.+${LIT.breath.toFixed(3)}*sin(uT*2.2)),0.);}`, { a: { value: halo[0].t.texture }, b: { value: halo[4].t.texture }, uEdge: S.uEdge, uT: S.uT }, true);
  const pass = (from: number, to: number, x: number, y: number) => { const t = halo[to].t; bu.m.value = halo[from].t.texture; bu.d.value.set(x / halo[from].t.width, y / halo[from].t.height); ren.setRenderTarget(t); ren.render(blur, cam); };

  const RT = 15, rt = new THREE.WebGLRenderTarget(RT, RT), px = new Uint8Array(RT * RT * 4); trash.push(rt);
  // the driver was reset: three starts again by itself when the browser gives the context back; if it does not, the processor takes over
  const gl = ren.getContext(); let wait = 0, over = false;
  canvas.addEventListener('webglcontextlost', () => { if (!over) wait = window.setTimeout(() => { if (!over && gl.isContextLost()) onLost(); }, 2500); });
  return {
    size(w, h, r) { ren.setPixelRatio(r); ren.setSize(w, h, false); for (const x of halo) x.t.setSize(Math.max(4, Math.round(w * Math.min(r, 1.5) / x.div)), Math.max(4, Math.round(h * Math.min(r, 1.5) / x.div))); }, ratio: () => ren.getPixelRatio(), busy: () => false, shown: () => false,
    paint() {
      const front = cam.position.z >= 0 ? 0 : 1, t = S.uT.value, lit = S.uHotK.value >= .005; fin[front].o.renderOrder = 4; fin[1 - front].o.renderOrder = 2; fin.forEach((f, i) => f.seen.forEach((q) => { q.visible = i === front; }));
      sprites.forEach((s, i) => { s.mat.uniforms.k.value = glow(i, t, S.uHotK.value); s.mat.uniforms.p.value.set(s.p[0], s.p[1], sway(s.p[0], t, S.uAmp.value)); });
      if (lit) { ren.setRenderTarget(halo[5].t); ren.setClearColor(0, 1); ren.render(shine, cam); pass(5, 1, 1, 0); pass(1, 2, 0, 1); pass(2, 3, 2, 0); pass(3, 4, 0, 1.4); pass(4, 3, 1.4, 0); pass(3, 4, 0, 1); pass(2, 1, 1, 0); pass(1, 0, 0, 1); }
      ren.setRenderTarget(null); ren.setClearColor(0, 0); if (lit) { ren.render(lay, cam); ren.autoClear = false; } ren.render(body, cam); ren.autoClear = true;
    },
    look(x, y, W, H, see) { // ids are drawn into a 15 x 15 window around the point
      const h = RT >> 1; cam.setViewOffset(W, H, x - h, y - h, RT, RT); ren.setRenderTarget(rt); ren.setClearColor(0, 0); ren.clear(); ren.render(pick, cam); ren.readRenderTargetPixels(rt, 0, 0, RT, RT, px); ren.setRenderTarget(null); cam.clearViewOffset();
      for (let i = 0; i < RT * RT; i++) see(px[i * 4], (i % RT - h) ** 2 + ((i / RT | 0) - h) ** 2);
      return px[(h * RT + h) * 4];
    },
    dispose() { over = true; clearTimeout(wait); trash.forEach((x) => x.dispose()); ren.dispose(); if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext(); }, // gives the graphics memory back at once
  };
}

type Done = { out: ArrayBuffer; ids: ArrayBuffer; ms: number };
/** the processor: the picture is worked out in workers and put on the canvas when all bands are ready */
async function cpuPainter(canvas: HTMLCanvasElement, img: HTMLImageElement, l: { draw: Draw; idx: Uint16Array }, S: State, fins: Fins, cam: THREE.PerspectiveCamera, m: Mesh): Promise<Painter> {
  const g = canvas.getContext('2d'); if (!g || !window.Worker) throw new Error('no canvas or no worker');
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0); const tex = x.getImageData(0, 0, c.width, c.height).data.buffer;
  // several workers, each with its own band of rows; the bands are shifted until all need the same time
  const N = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) >> 1)), team = Array.from({ length: N }, () => ({ wk: new Worker(new URL('./cpu.worker.ts', import.meta.url), { type: 'module' }), done: null as Done | null, spare: [] as ArrayBuffer[] })), cuts = Array.from({ length: N + 1 }, (_, i) => i / N);
  let ids: Uint8Array[] = [], want = 1, ratio = 1, top = 1, fell = false, ms = 0, n = 0, left = 0, fresh = false, last = '', lights: [number, number, number, number][] = [], now: Shot[] = [];
  const stop = () => team.forEach((k) => { k.wk.onmessage = k.wk.onerror = null; k.wk.terminate(); });
  await Promise.all(team.map(({ wk }) => new Promise<void>((ok, no) => {
    wk.onmessage = () => ok(); wk.onerror = (e) => no(new Error(e.message || 'worker not started'));
    wk.postMessage({ points: { n: m.head.n, pivot: m.head.pivot, farShift: m.head.farShift, pos: m.pos, nrm: m.nrm, uv: m.uv }, idx: l.idx, draw: l.draw, tex, tw: c.width, th: c.height });
  }))).catch((e) => { stop(); throw e; });
  const halo = GLOWS.map(([, , , rgb]) => { const e = document.createElement('canvas'), q = e.getContext('2d')!, k = Math.max(...rgb), d = q.createRadialGradient(32, 32, 0, 32, 32, 32); e.width = e.height = 64; for (let i = 0; i <= 8; i++) { const a = 1 - i / 8; d.addColorStop(i / 8, `rgba(${rgb.map((v) => Math.round(v / k * 255)).join()},${(a * a * (.6 + .4 * a)).toFixed(3)})`); } q.fillStyle = d; q.fillRect(0, 0, 64, 64); return e; });
  // the light of a part that is pointed at in the water behind it, from the part numbers of the picture: its shape at a quarter of the size, blurred close and wide
  const aura = document.createElement('canvas'), ag = aura.getContext('2d')!;
  const soften = (a: Float32Array, w: number, h: number, r: number) => { const b = new Float32Array(a.length), k = 1 / (2 * r + 1); for (let n = 0; n < 3; n++) { for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { s += (x + r < w ? a[y * w + x + r] : 0) - (x - r - 1 >= 0 ? a[y * w + x - r - 1] : 0); if (x >= 0) b[y * w + x] = s * k; } } for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { s += (y + r < h ? b[(y + r) * w + x] : 0) - (y - r - 1 >= 0 ? b[(y - r - 1) * w + x] : 0); if (y >= 0) a[y * w + x] = s * k; } } } return a; };
  const shine = (w: number, h: number) => {
    const { heat, tint, hotK, t, w: sw, h: sh } = now[0]; if (hotK < .005) return; const iw = sw >> 2, aw = (iw >> 1) + 1, ah = (sh >> 3) + 1, a = new Float32Array(aw * ah), c = tint[heat.indexOf(Math.max(...heat))], most = Math.max(...c);
    now.forEach((s, i) => { const d = ids[i], y0 = s.from >> 2; for (let j = 0, p = 0; p + iw <= d.length; j++) for (let x = 0; x < iw; x++, p++) { const id = d[p]; if (id > 1 && id < 16) a[((y0 + j) >> 1) * aw + (x >> 1)] += heat[id - 1] * .25; } });
    const near = soften(a.slice(), aw, ah, Math.max(1, Math.round(aw / 260))), wide = soften(a.slice(), aw, ah, Math.max(2, Math.round(aw / 75))), pic = new ImageData(aw, ah), [R, G, B] = c.map((v) => (v / most) ** 1.5 * 255);
    for (let i = 0; i < aw * ah; i++) { pic.data[i * 4] = R; pic.data[i * 4 + 1] = G; pic.data[i * 4 + 2] = B; pic.data[i * 4 + 3] = LIT.aura * (1 - Math.exp(-1.5 * (near[i] * LIT.near + wide[i] * LIT.wide))) * (1 + LIT.breath * Math.sin(t * 2.2)) * 255; }
    aura.width = aw; aura.height = ah; ag.putImageData(pic, 0, 0); g.globalCompositeOperation = 'destination-over'; g.imageSmoothingQuality = 'high'; g.drawImage(aura, 0, 0, aw * 8 * w / sw, ah * 8 * h / sh); g.globalCompositeOperation = 'source-over';
  };
  const show = () => {
    const w = now[0].w / 2, h = now[0].h / 2; if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    team.forEach((k, i) => { const d = k.done!, r = (now[i].to - now[i].from) / 2; if (r) g.putImageData(new ImageData(new Uint8ClampedArray(d.out, 0, w * r * 4), w, r), 0, now[i].from / 2); ids[i] = new Uint8Array(d.ids).slice(0, (w >> 1) * (r >> 1)); k.spare = [d.out, d.ids]; });
    g.globalCompositeOperation = 'destination-over'; lights.forEach(([a, b, r, k], i) => { g.globalAlpha = Math.min(1, k * Math.max(...GLOWS[i][3])); g.drawImage(halo[i], a - r, b - r, r * 2, r * 2); }); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; shine(w, h);
    const took = team.map((k) => k.done!.ms), most = Math.max(...took); fresh = true;
    for (let i = 1; i < N; i++) cuts[i] = Math.max(cuts[i - 1] + .06, Math.min(1 - .06 * (N - i), cuts[i] + .04 * (took[i] - took[i - 1]) / (took[i] + took[i - 1] + .1)));
    // slow machine = fewer pixels, quick machine = as sharp as the screen
    ms = ++n < 15 ? most : ms * .9 + most * .1; const crawl = n > 7 && ms > 200; if ((crawl || (n > 35 && ms > (want > 1 ? 45 : 60))) && want > .6) { want = Math.max(.6, want * (crawl ? .6 : .82)); fell = true; n = 0; } else if (n > 35 && ms < 18 && !fell && want < top) { want = Math.min(top, want * 1.2); n = 0; } // the first pictures are slower: not counted
  };
  team.forEach((k) => { k.wk.onmessage = ({ data }: MessageEvent<Done>) => { k.done = data; if (!--left) show(); }; });
  const rows = ({ elements: e }: THREE.Matrix3) => [e[0], e[3], e[6], e[1], e[4], e[7], e[2], e[5], e[8]], v = new THREE.Vector3();
  return {
    size(_w, _h, r) { ratio = r; top = Math.min(1.5, r); if (n < 3 && !fell) want = top; if (want > top) want = top; }, ratio: () => ratio, busy: () => left > 0, shown: () => { const f = fresh; fresh = false; return f; },
    paint(W, H) {
      const w = Math.max(2, Math.round(W * want / 2) * 2), h = Math.max(8, Math.round(H * want / 2) * 2), e = cam.matrixWorldInverse.elements, p = cam.projectionMatrix.elements, t = S.uT.value, a = S.uAz.value.elements;
      const shot: Shot = { w: w * 2, h: h * 2, from: 0, to: h * 2, t, amp: S.uAmp.value, turn: S.uTurn.value, near: cam.position.z >= 0 ? 0 : 1, cam: cam.position.toArray(), view: [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]], fx: p[0] * w, fy: p[5] * h,
        sun: [a[2], a[8]], fins: [fins[0].uF1.value, fins[1].uF1.value, S.uF2.value, S.uF3.value].map(rows), heat: [...S.uHeat.value], tint: S.uTint.value.map((x) => x.toArray()), hotK: S.uHotK.value < .005 ? 0 : S.uHotK.value, edge: S.uEdge.value.z / ratio * want };
      const key = JSON.stringify(shot); if (key === last) return; last = key; // standing still: nothing to do
      lights = GLOWS.map(([gx, gy, r], i) => { const [X, Y] = unproject(gx, gy); v.set(X, Y, sway(X, t, S.uAmp.value)).project(cam); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h, p[5] * h / 2 / D * r / 100, glow(i, t, S.uHotK.value)]; });
      now = team.map((_, i) => ({ ...shot, from: Math.round(cuts[i] * h / 2) * 4, to: Math.round(cuts[i + 1] * h / 2) * 4 })); left = N;
      team.forEach((k, i) => { const r = (now[i].to - now[i].from) / 2, big = w * r * 4; let [out, id] = k.spare; if (!out || out.byteLength < big || out.byteLength > big * 2 + 9e5) { out = new ArrayBuffer(big + w * 160); id = new ArrayBuffer(out.byteLength >> 4); } k.spare = []; k.wk.postMessage({ shot: now[i], out, ids: id }, [out, id]); });
    },
    look(px, py, W, _H, see) {
      if (!now.length) return 0; const iw = now[0].w >> 2, k = iw / W, at = (dx: number, dy: number) => { const a = Math.round((px + dx) * k), b = Math.round((py + dy) * k), i = now.findIndex((s) => b * 4 >= s.from && b * 4 < s.to); return a < 0 || a >= iw || i < 0 ? 0 : (ids[i]?.[(b - now[i].from / 4) * iw + a] ?? 0) & 15; };
      for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) see(at(dx, dy), dx * dx + dy * dy); return at(0, 0);
    },
    dispose: stop,
  };
}

/** middle and size (x, y) of what belongs to each part, seen from the side */
function partBoxes(m: Mesh) {
  const b = Array.from({ length: 11 }, () => [1e9, 1e9, -1e9, -1e9]);
  for (let i = 0; i < m.head.n; i++) { const q = b[m.nrm[i * 4 + 3] & 15], x = m.pos[i * 4] / 3200, y = m.pos[i * 4 + 1] / 3200; if (q) { q[0] = Math.min(q[0], x); q[1] = Math.min(q[1], y); q[2] = Math.max(q[2], x); q[3] = Math.max(q[3], y); } }
  return b.map(([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0]);
}

/** cpu = draw without WebGL. onLost: the graphics card has stopped working for this page, make the scene again with cpu */
export async function createBoneScene(canvas: HTMLCanvasElement, colors: Record<number, string>, cpu: boolean, onLost: () => void) {
  const ren = cpu ? null : openGpu(canvas); // before anything is fetched
  const small = !ren || ren.capabilities.maxTextureSize < 4096 || !!window.matchMedia?.('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) * Math.min(2, window.devicePixelRatio || 1) < 900; // phones; a small laptop screen gets the full picture
  const [m, img, few] = await Promise.all([loadMesh(), loadPicture(`/bone3d/tuna${small ? '-s' : ''}.webp${VER}`), ren ? null : loadLite()]).catch((e) => { ren?.dispose(); throw e; });
  const U = makeState(m.head), FAR = new THREE.Matrix3().fromArray(m.head.far[0]); // fromArray reads columns: the file holds the transpose
  const fins: Fins = [0, 1].map((k) => ({ uF1: { value: new THREE.Matrix3() }, uS1: { value: new THREE.Vector3(k * m.head.farShift[0], k * m.head.farShift[1], 0) } }));
  const cam = new THREE.PerspectiveCamera(17, 1, 4, 40), v = new THREE.Vector3();
  for (let i = 1; i < 11; i++) { const c = U.uTint.value[i].set(colors[i] ?? '#fff'); c.multiplyScalar(1 / (c.r * .35 + c.g * .45 + c.b * .2)); }
  let W = 1, H = 1, zoom = 1, spin = false, az = A0, el = 0, vaz = 0, vel = 0, amp = 0, lazy = -1, late = 0;
  let fly: { k: number; a: [number, number]; b: [number, number] } | null = null;
  // looking closely at one part (focus): seven values glide to their goals and arrive without a jolt (critically damped springs), also when the goal changes on the way:
  // 0 size (log) · 1-3 the point looked at · 4-5 where on the canvas it is held (-1 … 1) · 6 how close the look is (0 = whole fish)
  const S = new Float64Array(7), V_ = new Float64Array(7), GOAL = new Float64Array(7), quick = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 60 : 4.4;
  const glide = (dt: number) => { const e = Math.exp(-quick * dt); for (let i = 0; i < 7; i++) { const y = S[i] - GOAL[i], q = (V_[i] + quick * y) * dt; S[i] = GOAL[i] + (y + q) * e; V_[i] = (V_[i] - quick * q) * e; if (Math.abs(S[i] - GOAL[i]) < 2e-4 && Math.abs(V_[i]) < 2e-4) { S[i] = GOAL[i]; V_[i] = 0; } } };
  let near = 0, wide = 1, more = 1; // the part looked at · size of the whole fish chosen with + / − · the same for the part
  const box = partBoxes(m), right = new THREE.Vector3(), upw = new THREE.Vector3(), dir = new THREE.Vector3(), at = new THREE.Vector3();
  const lens = () => { const ratio = P.ratio(); U.uEdge.value.set(W * ratio, H * ratio, Math.max(0, Math.min(1, (zoom - 1.02) * 5)) * H * ratio * .07); U.uDetail.value = Math.max(0, Math.min(1, (zoom * ratio * W / 1150 - 1.1) / 1.6)); };
  const place = (t: number) => {
    el = Math.max(-1.1, Math.min(1.54, el)); const a = az + Math.max(0, lazy) * (1 - .8 * S[6]) * .040 * Math.sin(t * .33), e = Math.max(-1.2, Math.min(1.55, el + Math.max(0, lazy) * (1 - .8 * S[6]) * .016 * Math.sin(t * .27 + 1)));
    cam.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(D); const off = Math.min(1, Math.hypot(Math.atan2(Math.sin(a - A0), Math.cos(a - A0)), e) / .32), k = off * off * (3 - 2 * off); U.uTurn.value = k; v.set(.64 * k, 0, 0); cam.position.add(v); cam.up.set(0, 1, 0); cam.lookAt(v); cam.updateMatrixWorld();
    if (Math.abs(cam.zoom - zoom * (1 - .09 * k)) > 1e-4) { cam.zoom = zoom * (1 - .09 * k); cam.updateProjectionMatrix(); }
    if (S[6]) { // slide the camera sideways only (never nearer: the water between stays as it was) until the part, which swims, is where it is wanted
      const [, x, y, z, ox, oy, f] = S, b = Math.atan((sway(x + .05, t, amp) - sway(x - .05, t, amp)) / .1), side = Math.max(-1, Math.min(1, cam.position.z / D * 5));
      at.set(x - Math.sin(b) * z * side, y, sway(x, t, amp) * Math.min(1, f) + Math.cos(b) * z * side).addScaledVector(v, -f);
      cam.matrixWorld.extractBasis(right, upw, dir); const half = Math.tan(cam.fov * Math.PI / 360) / cam.zoom * (D - at.dot(dir));
      cam.position.addScaledVector(right, at.dot(right) - ox * half * cam.aspect).addScaledVector(upw, at.dot(upw) - oy * half); cam.updateMatrixWorld();
    }
    U.uCam.value.copy(cam.position); const q = a - A0, c = Math.cos(q), s = Math.sin(q); U.uAz.value.set(c, 0, -s, 0, 1, 0, s, 0, c); // the light turns with the viewer, so the fish is lit like in the picture from every side
  };
  /** px of the canvas of a point that swims with the body */
  const project = ([x, y, z]: V3, t: number, a_ = amp): [number, number] => { const a = Math.atan((sway(x + .05, t, a_) - sway(x - .05, t, a_)) / .1); v.set(x - Math.sin(a) * z, y, sway(x, t, a_) + Math.cos(a) * z).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
  place(1.2);
  const P = ren ? gpuPainter(ren, img, U, fins, cam, m, onLost) : await cpuPainter(canvas, img, few!, U, fins, cam, m);
  return {
    setSize(w: number, h: number, ratio: number) {
      W = Math.max(1, w); H = Math.max(1, h); P.size(W, H, ratio); cam.aspect = W / H;
      cam.fov = 2 * Math.atan(Math.max(VIEW_H / 2, VIEW_W / 2 / cam.aspect) / D) * 180 / Math.PI; cam.zoom = zoom; cam.updateProjectionMatrix(); lens();
    },
    /** drag by px (screen) */
    drag(dx: number, dy: number) { fly = null; vaz = -dx * .0055; vel = dy * .0055; az += vaz; el += vel; },
    view(name: string) { const [a, e] = VIEWS[name] ?? VIEWS.tilt; let to = a; while (to - az > Math.PI) to -= 2 * Math.PI; while (to - az < -Math.PI) to += 2 * Math.PI; fly = { k: 0, a: [az, el], b: [to, e] }; vaz = vel = 0; spin = false; },
    zoomBy(k: number) { if (near) more = Math.max(.4, Math.min(2.5, more * k)); else { wide = Math.max(.8, Math.min(4, wide * k)); GOAL[0] = Math.log(wide); } },
    /** glide to a part and hold it in the middle of the free piece of the canvas (0 … 1 from the top left corner); 0 = back to the whole fish. May be called again and again */
    focus(n: number, free = { x: 0, y: 0, w: 1, h: 1 }) {
      if (n !== near) { near = n; more = 1; if (n) { spin = false; if (Math.abs(Math.cos(az)) < .75 || Math.abs(el) > .6) this.view('tilt'); } }
      if (!n) { GOAL.fill(0); GOAL[0] = Math.log(wide); return; }
      const [x, y, w, h] = box[n], high = 2 * D * Math.tan(cam.fov * Math.PI / 360), fit = Math.min(free.w * high * cam.aspect / (w * 1.35), free.h * high / (h * 1.35));
      const [sx, sy] = m.head.spot[n], long = Math.max(0, 1 - fit / 2); // a part along the whole body does not fit at a size that shows it well: more towards the point of its line
      GOAL.set([Math.log(Math.min(5, Math.max(2, Math.min(3.4, fit)) * more)), x + (sx - x) * long, y + (sy - y) * long, m.head.spot[n][2], 2 * (free.x + free.w / 2) - 1, 1 - 2 * (free.y + free.h / 2), 1]);
    },
    /** 0 = the whole fish, 1 = close to one part */
    close() { return Math.min(1, Math.max(0, S[6])); },
    setSpin(on: boolean) { spin = on; fly = null; },
    /** 1 = seen from the side the cards are laid out for, 0 = turned round (the leader lines would cross) */
    facing() { return Math.max(0, Math.min(1, (Math.cos(az - A0 / 2) + .25) / .5)); },
    /** the point of the model a leader line goes to, in px of the canvas (paired bones: the one on the side of the viewer) */
    spot(n: number): [number, number] { const [x, y, z] = m.head.spot[n]; return project([x, y, cam.position.z < 0 ? -z : z], U.uT.value); },
    /** the measuring arcs in px of the canvas; k = how much they show (they lie flat, seen from the end they would be a line) */
    arcs() {
      const c = Math.abs(cam.position.z) / D, to = (p: [number, number]) => project(unproject(...p), 0, 0);
      return { k: Math.max(0, Math.min(1, (c - .45) / .4)), list: ARCS.map((a) => {
        const q = a.c.map(to), s = Math.hypot(to([700, 390])[0] - to([690, 390])[0], 0) / 10, tick = (i: number, len: number, up = 0) => { const p = q[i], b = q[Math.min(q.length - 1, i + 1)], f = q[Math.max(0, i - 1)], l = Math.hypot(b[0] - f[0], b[1] - f[1]) || 1, nx = (b[1] - f[1]) / l * len * s, ny = -(b[0] - f[0]) / l * len * s; return [[p[0] - nx * (1 - up), p[1] - ny * (1 - up)], [p[0] + nx, p[1] + ny]] as [number, number][]; };
        return { line: q, marks: [tick(0, a.end), tick(q.length - 1, a.end), ...(a.ticks ? q.slice(1, -1).map((_, i) => tick(i + 1, 8, 1)) : [])], cross: a.x.map(to), at: to(a.at) };
      }) };
    },
    /** the strings of the finlets in px of the canvas; they swim with the body */
    strings() { return STRINGS.map((l) => l.map((p) => project(unproject(...p), U.uT.value))); },
    /** the part under a point (px of the canvas): the nearest one within 7 px wins, so thin bones are easy to hit */
    hit(x: number, y: number): number | null {
      let best: number | null = null, bd = 1e9; const mid = P.look(x, y, W, H, (id, d) => { if (id > 1 && d < bd) { bd = d; best = id - 1; } });
      return mid === 1 && bd > 9 ? null : best;
    },
    /** onShown: a new picture is on the page; lines and rings drawn now fit it */
    render(t: number, dt: number, hot: number | null, still: boolean, onShown: () => void) {
      if (P.busy()) { late += dt; return; } dt = Math.min(.1, dt + late); late = 0; if (P.shown()) onShown();
      const to = still ? 0 : 1 - .5 * S[6], ease = (v: number, aim: number, k: number) => (Math.abs(aim - v) < .004 ? aim : v + (aim - v) * Math.min(1, k)); // arrives, so a fish at rest needs no new picture
      glide(dt); const z = Math.exp(S[0]); if (Math.abs(z - zoom) > 1e-5) { zoom = z; lens(); }
      U.uT.value = t; amp = ease(amp, to, dt * 1.5); U.uAmp.value = amp;
      if (fly) { const k = Math.min(1, (fly.k += dt * 1.5)), e = k * k * (3 - 2 * k); az = fly.a[0] + (fly.b[0] - fly.a[0]) * e; el = fly.a[1] + (fly.b[1] - fly.a[1]) * e; if (k >= 1) fly = null; }
      else { az += vaz * .9 + (spin ? dt * .3 : 0); el += vel * .9; vaz = Math.abs(vaz) < 1e-4 ? 0 : vaz * .88; vel = Math.abs(vel) < 1e-4 ? 0 : vel * .88; }
      lazy = lazy < 0 ? to : ease(lazy, still ? 0 : 1, dt); place(t);
      // the breast and belly fins beat slowly; the far pair stands a little differently, as in the picture
      const f1 = amp * Math.sin(t * 1.35), f2 = amp * Math.sin(t * 1.35 + .9);
      const up = .75 * Math.max(0, el - .3); // seen from above they spread out like the wings of a gliding tuna
      fins[0].uF1.value.copy(rotation(.10 * f1 + up, 0, .035 * f2)); fins[1].uF1.value.copy(rotation(.10 * f2 + up, 0, .035 * f1)).premultiply(FAR);
      U.uF2.value.copy(rotation(.05 * f2, 0, .05 * f1)); U.uF3.value.copy(rotation(-.05 * f1, 0, .05 * f2));
      // every part has its own heat, so going from one to the next one glow fades while the other comes
      const heat = U.uHeat.value; for (let i = 1; i < 11; i++) heat[i] = ease(heat[i], hot === i ? 1 : 0, dt * (hot === i ? 9 : 6) + .02); U.uHotK.value = ease(U.uHotK.value, hot ? 1 : 0, dt * 8 + .02);
      P.paint(W, H); if (ren) onShown();
    },
    dispose() { P.dispose(); },
  };
}
