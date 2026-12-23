import { RefObject, useEffect, useRef } from 'react';

/**
 * Dashboard background "ทะเล" (background.theme = 'sea'): the deep, dark sea behind the whole page. It belongs to the content, not to the window: at the top
 * the surface shimmers and shafts of light come down, further down it gets darker. The colours are those of the water in the anatomy picture; kept dark and quiet so the figures and the 3D fish stand out.
 * One small shader (about 30 fps) + a 2D layer with drifting specks and a few bubbles.
 * No WebGL (graphics acceleration off in the browser) → the same water worked out by the processor with few pixels (cpuWater). Reduced motion → redrawn only while scrolling.
 */
const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision highp float;
uniform vec2 R;uniform float t,top,len,px;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return n(p)*.55+n(p*2.1+7.)*.28+n(p*4.3+3.)*.17;}
void main(){
 float u=clamp(R.x*px/1184.,1.,2.);vec2 W=R*px/u;float x=gl_FragCoord.x*px/u,y=((R.y-gl_FragCoord.y)*px-top)/u,k=clamp(y*u/len,0.,1.),mx=(x-W.x*.5)/max(W.x,900.); // a wider window shows the same picture, larger
 vec3 c=mix(vec3(.030,.175,.240),vec3(.025,.118,.176),smoothstep(0.,400.,y));c=mix(c,vec3(.019,.074,.122),smoothstep(380.,900.,y));c=mix(c,vec3(.013,.050,.090),smoothstep(.3,1.,k));
 c*=1.-.40*smoothstep(.12,.62,abs(mx));
 // the surface seen from below
 vec2 s=vec2(x*.010/(1.+y*.012),y*.055/(1.+y*.02));float w=fb(s*vec2(1.,1.6)+vec2(t*.10,t*.05)),w2=fb(s*vec2(2.1,2.6)-vec2(t*.13,-t*.04)+5.);
 c+=vec3(.10,.42,.48)*pow(clamp(1.-abs(w-w2)*3.2,0.,1.),5.)*exp(-y/85.)*.60;
 // shafts of light fan out from a point above the page
 vec2 o=vec2(x-W.x*.5,y+620.);float a=o.x/o.y,r=.5+.17*sin(a*17.+t*.11+1.)+.14*sin(a*29.-t*.09)+.10*sin(a*47.+t*.13+2.)+.07*sin(a*83.-t*.17);
 c+=vec3(.05,.23,.30)*smoothstep(.26,1.05,r)*exp(-max(y,0.)/560.)*exp(-a*a*9.)*1.10;
 float dy=max(y,0.)/600.;c+=vec3(.068,.190,.220)*exp(-a*a*8.)*exp(-dy*dy);
 // slow haze, so the deep is not a flat colour
 c+=vec3(.008,.030,.044)*(fb(vec2(x*.0022+t*.012,y*.0026-t*.008))-.38)*1.6;
 gl_FragColor=vec4(max(c,0.)+(h(gl_FragCoord.xy+fract(t))-.5)/170.,1.);}`;

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x: number, y: number) => { x *= 123.34; y *= 456.21; x -= Math.floor(x); y -= Math.floor(y); const d = x * (x + 45.32) + y * (y + 45.32); x = (x + d) * (y + d); return x - Math.floor(x); };
const noise = (x: number, y: number) => { const a = Math.floor(x), b = Math.floor(y); let f = x - a, g = y - b; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const p = hash(a, b), q = hash(a, b + 1); return (p + (hash(a + 1, b) - p) * f) * (1 - g) + (q + (hash(a + 1, b + 1) - q) * f) * g; };
const cloud = (x: number, y: number) => noise(x, y) * .55 + noise(x * 2.1 + 7, y * 2.1 + 7) * .28 + noise(x * 4.3 + 3, y * 4.3 + 3) * .17;
/** the formulas of FRAG for one small picture that is then drawn enlarged: water has no hard edges. What depends only on the row, the column or the angle is worked out once */
function cpuWater(d: ImageData, W: number, H: number, t: number, top: number, len: number) {
  const { width: w, height: h, data: o } = d, u = clamp(W / 1184, 1, 2), X = W / u, sx = X / w, sy = H / u / h, N = 512, ray = new Float32Array(N), glow = new Float32Array(N), side = new Float32Array(w);
  for (let i = 0; i < N; i++) { const a = (i / (N - 1) - .5) * 2.4; ray[i] = smooth(.26, 1.05, .5 + .17 * Math.sin(a * 17 + t * .11 + 1) + .14 * Math.sin(a * 29 - t * .09) + .10 * Math.sin(a * 47 + t * .13 + 2) + .07 * Math.sin(a * 83 - t * .17)) * Math.exp(-a * a * 9) * 1.1; glow[i] = Math.exp(-a * a * 8); }
  for (let i = 0; i < w; i++) side[i] = 1 - .40 * smooth(.12, .62, Math.abs(((i + .5) * sx - X / 2) / Math.max(X, 900)));
  // the haze is broad: worked out every 4th point and stretched between them
  const gw = (w >> 2) + 3, gh = (h >> 2) + 3, haze = new Float32Array(gw * gh); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) haze[j * gw + i] = (cloud((i * 4 + .5) * sx * .0022 + t * .012, ((j * 4 + .5) * sy - top / u) * .0026 - t * .008) - .38) * 1.6;
  let seed = 7; const deep = (y: number, k: number, a: number, b: number, c: number, e: number) => { let v = a + (b - a) * smooth(0, 400, y); v += (c - v) * smooth(380, 900, y); return v + (e - v) * smooth(.3, 1, k); };
  for (let j = 0, p = 0; j < h; j++) {
    const y = (j + .5) * sy - top / u, k = clamp(y * u / len, 0, 1), r0 = deep(y, k, .030, .025, .019, .013), g0 = deep(y, k, .175, .118, .074, .050), b0 = deep(y, k, .240, .176, .122, .090), down = Math.max(y, 0), e1 = Math.exp(-down / 560), e2 = Math.exp(-((down / 600) ** 2)), e3 = Math.exp(-y / 85) * .6;
    const gj = (j >> 2) * gw, fj = (j & 3) / 4;
    for (let i = 0; i < w; i++, p += 4) {
      const gi = gj + (i >> 2), fi = (i & 3) / 4, z = (haze[gi] * (1 - fi) + haze[gi + 1] * fi) * (1 - fj) + (haze[gi + gw] * (1 - fi) + haze[gi + gw + 1] * fi) * fj;
      const x = (i + .5) * sx, a = clamp(((x - X / 2) / (y + 620) / 2.4 + .5) * (N - 1), 0, N - 1) | 0, R = ray[a] * e1, G = glow[a] * e2, v = side[i]; let S = 0;
      if (e3 > .004) { const qx = x * .010 / (1 + y * .012), qy = y * .055 / (1 + y * .02), c = clamp(1 - Math.abs(cloud(qx + t * .10, qy * 1.6 + t * .05) - cloud(qx * 2.1 - t * .13 + 5, qy * 2.6 + t * .04 + 5)) * 3.2, 0, 1); S = c * c * c * c * c * e3; }
      seed = (seed * 16807) % 2147483647; const n = (seed / 2147483647 - .5) * 1.6;
      o[p] = (r0 * v + .05 * R + .068 * G + .008 * z + .10 * S) * 255 + n; o[p + 1] = (g0 * v + .23 * R + .190 * G + .030 * z + .42 * S) * 255 + n; o[p + 2] = (b0 * v + .30 * R + .220 * G + .044 * z + .48 * S) * 255 + n; o[p + 3] = 255;
    }
  }
}

const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export function SeaBackdrop({ scroller }: { scroller: RefObject<HTMLElement> }) {
  const water = useRef<HTMLCanvasElement>(null), life = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = water.current!, lf = life.current!, g = lf.getContext('2d')!;
    // a context that is only emulated by the processor is not taken: the small picture below is quicker
    const c = cv.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
    const U: Record<string, WebGLUniformLocation | null> = {};
    let ok = false;
    const start = () => {
      ok = false; if (!c || c.isContextLost()) return;
      const prog = c.createProgram()!;
      for (const [k, s] of [[c.VERTEX_SHADER, VERT], [c.FRAGMENT_SHADER, FRAG]] as const) { const o = c.createShader(k)!; c.shaderSource(o, s); c.compileShader(o); if (!c.getShaderParameter(o, c.COMPILE_STATUS)) console.error('sea shader:', c.getShaderInfoLog(o)); c.attachShader(prog, o); }
      c.linkProgram(prog); ok = !!c.getProgramParameter(prog, c.LINK_STATUS); if (!ok) return;
      c.useProgram(prog); c.bindBuffer(c.ARRAY_BUFFER, c.createBuffer()); c.bufferData(c.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), c.STATIC_DRAW);
      const l = c.getAttribLocation(prog, 'p'); c.enableVertexAttribArray(l); c.vertexAttribPointer(l, 2, c.FLOAT, false, 0, 0);
      for (const k of ['R', 't', 'top', 'len', 'px']) U[k] = c.getUniformLocation(prog, k);
    };
    const lost = (e: Event) => { e.preventDefault(); ok = false; }; // the graphics driver was reset: the processor draws until the context is back
    cv.addEventListener('webglcontextlost', lost); cv.addEventListener('webglcontextrestored', start); start();
    const small = document.createElement('canvas'), sg = small.getContext('2d')!; let pic: ImageData | null = null, sq = .2, drawn = 0, cost = 0, made = 0;
    const still = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, q = .6, raf = 0, last = 0, t = 3, slow = 0, sig = '', shift = NaN;
    const size = () => {
      W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.max(1, Math.round(W * q)); cv.height = Math.max(1, Math.round(H * q));
      small.width = Math.max(1, Math.round(W * sq)); small.height = Math.max(1, Math.round(H * sq)); pic = null; drawn = 0;
      const d = ok ? Math.min(1.5, window.devicePixelRatio || 1) : 1; lf.width = Math.round(W * d); lf.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0);
      sig = '';
    };
    const ro = new ResizeObserver(size); ro.observe(cv); size();
    const r = rng(41);
    // specks in three depths (near ones are larger, softer and move more with the page) and a few bubbles
    const dot = document.createElement('canvas'); dot.width = dot.height = 32; { const x = dot.getContext('2d')!, e = x.createRadialGradient(16, 16, 0, 16, 16, 16); e.addColorStop(0, 'rgba(190,245,255,1)'); e.addColorStop(.35, 'rgba(130,215,235,.45)'); e.addColorStop(1, 'rgba(90,190,220,0)'); x.fillStyle = e; x.fillRect(0, 0, 32, 32); }
    const specks = Array.from({ length: 110 }, () => { const z = r(); return { x: r(), y: r(), z, s: 1.4 + z * z * z * 7, a: .16 + .34 * r(), p: r() * 6 }; });
    const bub = Array.from({ length: 9 }, () => ({ x: r(), o: r(), v: .03 + r() * .03, r: 1.5 + r() * 2.5, p: r() * 6 }));
    const drift = (top: number) => {
      if (ok) g.clearRect(0, 0, W, H); else g.drawImage(small, 0, 0, W, H);
      for (const s of specks) { const y = ((s.y * (H + 40) + t * 5 * (.4 + s.z) + top * (.25 + .5 * s.z)) % (H + 40) + H + 40) % (H + 40) - 20, x = s.x * W + Math.sin(t * .25 + s.p) * 14; g.globalAlpha = s.a * (.7 + .3 * Math.sin(t * .8 + s.p)); g.drawImage(dot, x - s.s, y - s.s, s.s * 2, s.s * 2); }
      g.strokeStyle = '#a9ecf7'; g.lineWidth = 1; for (const b of bub) { const k = (b.o + t * b.v) % 1; g.globalAlpha = .34 * Math.sin(k * Math.PI); g.beginPath(); g.arc(b.x * W + Math.sin(t * 1.4 + b.p) * 6, H + 10 - k * (H + 20), b.r, 0, 7); g.stroke(); }
      g.globalAlpha = 1;
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const el = scroller.current; if (!el || !W || now - last < (ok ? 30 : 60)) return; // ~30 fps is enough for water
      const raw = Math.min(1, (now - last) / 1000); last = now; if (!still) t += Math.min(.1, raw);
      if (raw < 1 && ok) { slow = slow * .95 + raw * .05; if (slow > .07 && q > .26) { q = Math.max(.25, q * .7); slow = 0; size(); } } // weak machine: fewer pixels
      const top = el.getBoundingClientRect().top - cv.getBoundingClientRect().top - el.scrollTop;
      const now_ = `${top}|${el.scrollHeight}`; if (still && now_ === sig) return; sig = now_;
      cv.style.visibility = ok ? '' : 'hidden';
      if (!ok) { // the water itself moves slowly: 8 pictures a second, at once while scrolling
        if (!pic) pic = sg.createImageData(small.width, small.height);
        if (now - drawn > 125 || shift !== top) { const b = performance.now(); cpuWater(pic, W, H, t, top, Math.max(H, el.scrollHeight)); sg.putImageData(pic, 0, 0); drawn = now; shift = top; if (++made > 12) cost = cost * .9 + (performance.now() - b) * .1; if (cost > 9 && sq > .09) { sq *= .75; cost = made = 0; size(); } }
      } else if (c) {
        c.viewport(0, 0, cv.width, cv.height); c.uniform2f(U.R, cv.width, cv.height); c.uniform1f(U.px, W / cv.width); c.uniform1f(U.t, t); c.uniform1f(U.top, top); c.uniform1f(U.len, Math.max(H, el.scrollHeight));
        c.drawArrays(c.TRIANGLES, 0, 3);
      }
      drift(top);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); cv.removeEventListener('webglcontextlost', lost); cv.removeEventListener('webglcontextrestored', start);
      setTimeout(() => { if (!cv.isConnected) c?.getExtension('WEBGL_lose_context')?.loseContext(); }); // gives the graphics memory back; not when React mounts the same canvas again (dev)
    };
  }, [scroller]);
  return <div className="dash-sea-bg" aria-hidden><canvas ref={water} /><canvas ref={life} /></div>;
}
