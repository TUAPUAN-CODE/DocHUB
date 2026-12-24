import { AIR, BRIGHT, CLEAR, CN, DEPTH, ETA, F, GH, GW, HAZE, HOR, LC, LS, N, ROUGH, SUN, SUNS, SX, VMAX, clouds, createDrift, createLight, createWaves, pass, type View } from './ocean';

/** The sea of ocean.ts drawn by the graphics card: the waves, the light in the water and the specks are worked out there, this is the same formula per pixel as the processor painter uses */
const f = (x: number) => x.toFixed(5), v3 = (a: readonly number[]) => `vec3(${a.map(f).join()})`;
const VERT = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAG = `#version 300 es
precision highp float;
uniform vec2 R;uniform vec3 B,L,M;uniform float T;uniform highp sampler2D w0,w1,w2,G,P,C;out vec4 o;
float grain(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){
 vec2 q=(vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)-B.xy)/B.z;float x=(q.x-.5)/${f(F)},y=(${f(HOR)}-q.y)/${f(F)};
 vec3 c=texture(G,vec2((clamp(q.x,0.,1.)*${f(GW - 1)}+.5)/${f(GW)},(clamp(q.y/${f(.5625 * VMAX)},0.,1.)*${f(GH - 1)}+.5)/${f(GH)})).rgb;
 if(y>.012){
  // the surface from below: the wave that is met here, seen through or as a mirror
  float Z=${f(DEPTH)}/y,px=Z/(B.z*${f(F)}),dz=px*Z/${f(DEPTH)},len=1./sqrt(1.+x*x+y*y);vec2 s=vec2(Z*x,Z),gx=vec2(px,0.),gy=vec2(x*dz,dz);
  vec2 h=textureGrad(w0,s/L.x,gx/L.x,gy/L.x).xy+textureGrad(w1,s/L.y,gx/L.y,gy/L.y).xy+textureGrad(w2,s/L.z,gx/L.z,gy/L.z).xy;
  vec3 small=vec3(2.4,.55,.12),keep=1./(1.+px*px*4.84/(small*small)+dz*dz*.49/(small*small));float rough=sqrt(dot(M,1.-keep)*.5+.00002)*sqrt(1.+x*x)*len/${f(ROUGH)};
  float n=inversesqrt(1.+dot(h,h)),lean=y-h.x*x-h.y,k=lean*len*n,back=min(0.,(y-2.*lean*n*n)*len);vec3 far=exp(-${v3(CLEAR)}*Z/len);
  float t=k>0.?texture(P,vec2((k*${f(LC - 1)}+.5)/${f(LC)},(clamp(rough,0.,1.)*${f(LS - 1)}+.5)/${f(LS)})).r:0.;c*=1.-far*${f(HAZE)};
  float d=pow(1.+exp(((${f(HOR)}-${f(F)}*back/sqrt(max(.04,1.-back*back)))/.5625-.60)/.03),-.312),e=exp(-(q.x-${f(SUN)})*(q.x-${f(SUN)})*9.);
  c+=(1.-t)*vec3(0.,.062*d*e,.092*pow(d*e,.77))*far;
  if(t>.001){
   float w=sqrt(max(0.,1.-${f(ETA * ETA)}*(1.-k*k)))-${f(ETA)}*k,a=atan(x)-${f(Math.atan(SX))},g=exp(-a*a*1.7);vec2 up=${f(ETA)}*len*vec2(x,1.)-w*n*h;
   vec3 need=${f(ETA)}*len*vec3(x,y,1.)-${v3(AIR)};vec2 off=h+need.xz/max(.02,need.y);float m=dot(off,off);
   c+=t*far*((vec3(.12,.33,.68)+vec3(.80,.73,.54)*g)*texture(C,(up*21.+vec2(T*.21,T*.35))/${f(CN)}).r+vec3(1.,.96,.90)*(${SUNS.map(([a, b]) => `${f(a)}*exp(-m/${f(b)})`).join('+')}));
  }
 }
 c*=${f(BRIGHT)};c=pow(c/pow(1.+pow(max(c,0.),vec3(2.4)),vec3(1./2.4)),vec3(1./2.2));o=vec4(c+(grain(gl_FragCoord.xy+fract(T))-.5)/255.,1.);
}`;
const DOTS = `#version 300 es
in vec4 a;in float k;uniform vec2 R;uniform vec3 B;out float r,l,b;void main(){float q=a.z*B.z;r=max(.7,q);l=a.w*min(1.,pow(q/.7,1.5));b=k;vec2 p=(a.xy*B.z+B.xy)/R*2.-1.;gl_Position=vec4(p.x,-p.y,0.,l<.02?-2.:1.);gl_PointSize=2.*r+2.;}`;
const DOT = `#version 300 es
precision highp float;in float r,l,b;out vec4 o;void main(){vec2 p=(gl_PointCoord-.5)*(2.*r+2.)/r;if(b<0.)p.y/=-b;float d=length(p),s=clamp((1.-d)*r+.5,0.,1.);
 float v=b>.5?s*(.10+.80*smoothstep(.45,.95,d)*(.55-.45*p.y)+1.3*(1.-smoothstep(.1,.5,length(p+vec2(.28,.42))))):r>3.&&b>-.01?s*(.8+.2*d):s*(1.-.55*d);o=vec4(.925,.988,1.,clamp(v*l,0.,1.));}`;

/** null = no WebGL 2 in this browser, or only one that is emulated by the processor (then the painter of ocean.ts is quicker) */
export function openSea(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true }); if (!g) return null;
  const waves = createWaves(), light = createLight(waves.bands), drift = createDrift(), sizes = [N, N / 2, N / 4, N / 8, N / 16], small = sizes.map((n) => new Float32Array(n * n * 2)); let ready = false, sea: WebGLProgram, dots: WebGLProgram, tiles: (WebGLTexture | null)[] = [], glow: WebGLTexture | null, tri: WebGLVertexArrayObject | null, many: WebGLVertexArrayObject | null, points: WebGLBuffer | null; const U: Record<string, WebGLUniformLocation | null> = {};
  const program = (vert: string, frag: string) => { const p = g.createProgram()!; for (const [k, s] of [[g.VERTEX_SHADER, vert], [g.FRAGMENT_SHADER, frag]] as const) { const o = g.createShader(k)!; g.shaderSource(o, s); g.compileShader(o); g.attachShader(p, o); if (!g.getShaderParameter(o, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(`sea shader: ${g.getShaderInfoLog(o)}`); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw new Error('sea shader not linked'); return p; };
  const texture = (wrap: number, min: number) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_WRAP_S, wrap], [g.TEXTURE_WRAP_T, wrap], [g.TEXTURE_MIN_FILTER, min], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v); return t; };
  const start = () => {
    sea = program(VERT, FRAG); dots = program(DOTS, DOT); const aniso = g.getExtension('EXT_texture_filter_anisotropic');
    tiles = waves.bands.map((_, i) => { g.activeTexture(g.TEXTURE0 + i); const t = texture(g.REPEAT, g.LINEAR_MIPMAP_LINEAR); g.texStorage2D(g.TEXTURE_2D, sizes.length, g.RG16F, N, N); if (aniso) g.texParameterf(g.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, g.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); return t; });
    g.activeTexture(g.TEXTURE3); glow = texture(g.CLAMP_TO_EDGE, g.LINEAR); g.texStorage2D(g.TEXTURE_2D, 1, g.RGB16F, GW, GH);
    g.activeTexture(g.TEXTURE4); texture(g.CLAMP_TO_EDGE, g.LINEAR); g.texImage2D(g.TEXTURE_2D, 0, g.R16F, LC, LS, 0, g.RED, g.FLOAT, pass); g.activeTexture(g.TEXTURE5); texture(g.REPEAT, g.LINEAR); g.texImage2D(g.TEXTURE_2D, 0, g.R16F, CN, CN, 0, g.RED, g.FLOAT, clouds);
    g.useProgram(sea); for (const k of ['R', 'B', 'L', 'M', 'T']) U[k] = g.getUniformLocation(sea, k); ['w0', 'w1', 'w2', 'G', 'P', 'C'].forEach((k, i) => g.uniform1i(g.getUniformLocation(sea, k), i)); g.uniform3f(U.L, ...(waves.bands.map((b) => b.L) as [number, number, number])); g.uniform3f(U.M, ...(waves.bands.map((b) => b.mss) as [number, number, number]));
    U.dR = g.getUniformLocation(dots, 'R'); U.dB = g.getUniformLocation(dots, 'B');
    tri = g.createVertexArray(); g.bindVertexArray(tri); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); let l = g.getAttribLocation(sea, 'p'); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0);
    many = g.createVertexArray(); g.bindVertexArray(many); points = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, points); g.bufferData(g.ARRAY_BUFFER, drift.list.byteLength, g.DYNAMIC_DRAW); l = g.getAttribLocation(dots, 'a'); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 4, g.FLOAT, false, 20, 0); l = g.getAttribLocation(dots, 'k'); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 1, g.FLOAT, false, 20, 16);
    g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); ready = !g.getError();
  };
  start();
  return {
    /** false while the graphics driver is being reset */
    ok: () => ready && !g.isContextLost(), lost() { ready = false; }, back: start,
    paint({ w, h, x, y, s, t }: View) {
      waves.step(t); light.step(); drift.step(t, light.grid);
      waves.bands.forEach((b, i) => { // the tile and its smaller copies, for the far water
        g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, tiles[i]); let from = b.s;
        sizes.forEach((n, l) => { if (l) { const to = small[l], m = n * 2; for (let j = 0, p = 0; j < n; j++) for (let q = j * 2 * m * 2, k = 0; k < n; k++, p += 2, q += 4) { to[p] = (from[q] + from[q + 2] + from[q + m * 2] + from[q + m * 2 + 2]) / 4; to[p + 1] = (from[q + 1] + from[q + 3] + from[q + m * 2 + 1] + from[q + m * 2 + 3]) / 4; } from = to; } g.texSubImage2D(g.TEXTURE_2D, l, 0, 0, n, n, g.RG, g.FLOAT, from); });
      });
      g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, glow); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, GW, GH, g.RGB, g.FLOAT, light.grid);
      g.viewport(0, 0, w, h); g.disable(g.BLEND); g.useProgram(sea); g.uniform2f(U.R, w, h); g.uniform3f(U.B, x, y, s); g.uniform1f(U.T, t); g.bindVertexArray(tri); g.drawArrays(g.TRIANGLES, 0, 3);
      g.enable(g.BLEND); g.useProgram(dots); g.uniform2f(U.dR, w, h); g.uniform3f(U.dB, x, y, s); g.bindVertexArray(many); g.bindBuffer(g.ARRAY_BUFFER, points); g.bufferSubData(g.ARRAY_BUFFER, 0, drift.list); g.drawArrays(g.POINTS, 0, drift.list.length / 5);
    },
    close() { g.getExtension('WEBGL_lose_context')?.loseContext(); }, // gives the graphics memory back
  };
}
