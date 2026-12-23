import { RefObject, useEffect, useRef } from 'react';
import { seaCam } from './bone3d/seaCam';

/**
 * Dashboard background "ทะเล" (background.theme = 'sea'): one sea behind the whole page that belongs to the content, not to the window.
 * Scrolling is diving: sky and the surface at the top, the reef where the 3D fish swims ([data-bone3d]), then over the edge of the reef
 * into the deep sea down to the sea floor at the end of the page. The top waterline sits just above the first widget that is not text
 * ([data-surface]). Drawn by one WebGL shader at half resolution (30 fps) plus a light 2D layer for plants, fish, jellyfish and bubbles.
 * No WebGL → a plain gradient (CSS .dash-sea-bg). Reduced motion → redrawn only while scrolling.
 */
const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision highp float;
uniform vec2 R;uniform float t,cx,cy,lens,wl,edge,bot,px;uniform vec3 O,X,Y,Z;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return n(p)*.55+n(p*2.1+7.)*.28+n(p*4.3+3.)*.17;}
float ca(vec2 u,float T){vec2 p=mod(u*6.2832,6.2832)-250.,i=p;float c=1.;for(int k=0;k<4;k++){float q=T*(1.-3.5/float(k+1));i=p+vec2(cos(q-i.x)+sin(q+i.y),sin(q-i.y)+cos(q+i.x));c+=1./length(vec2(p.x/(sin(i.x+q)/.005),p.y/(cos(i.y+q)/.005)));}c=1.17-pow(c/4.,1.4);return pow(abs(c),8.);}
// the water around the fish: surface above, reef on the horizon, sand below; seen through the fish's own camera
vec3 reef(vec2 u,float jt){
 vec3 d=normalize(u.x*X+u.y*Y+1.73*Z),S=normalize(vec3(-.42,.86,-.5));float up=d.y,sun=max(dot(d,S),0.);
 vec3 far=mix(vec3(.01,.24,.44),vec3(.02,.50,.70),smoothstep(-.3,.12,up));far=mix(far,vec3(.22,.86,.92),smoothstep(.08,.75,up));far+=vec3(.60,.95,.80)*pow(sun,5.)*.75;
 vec3 col=far;
 if(up>.02){float k=(5.-O.y)/up;vec2 q=O.xz+d.xz*k;float c=ca(q*.05,t*.45)+.5*ca(q*.023+.3,t*.3);col+=vec3(.75,1.,.95)*c*exp(-k*.045)*1.5;}
 float az=atan(d.z,d.x);vec2 r=vec2(cos(az),sin(az));
 if(up<.3)for(int j=0;j<3;j++){float f=float(j),e=-.035-f*.035+(.24-.05*f)*pow(fb(r*(2.6+f*1.5)+f*9.),1.7)+.018*n(r*(26.+f*14.)+f)+.008*n(r*90.);
  vec3 rc=mix(far,vec3(.005,.15,.29),.34+.2*f);rc+=vec3(.05,.13,.12)*n(r*40.+vec2(up*50.,f))*.5;col=mix(rc,col,smoothstep(-.006,.006,up-e));}
 if(up<-.02){float k=(-2.75-O.y)/up;vec2 q=O.xz+d.xz*k;float w=fb(q*.55),rip=sin(q.x*3.2+q.y*1.1+w*7.)*.5+.5;
  vec3 sd=mix(vec3(.42,.62,.60),vec3(.86,.92,.74),w)*(.80+.2*rip);sd*=.92+.12*n(q*22.);
  float st=smoothstep(.70,.76,n(q*1.3+4.));sd=mix(sd,vec3(.08,.22,.27)*(1.+.6*n(q*9.)),st*.28);
  sd+=vec3(.75,1.,.9)*(ca(q*.21,t*.5)*.95+.4*ca(q*.083+.5,t*.35))*exp(-k*.05);
  vec2 z=vec2(q.x-1.2,q.y-1.4-.45*sin(q.x*.45-t*3.)*smoothstep(-5.,5.,q.x));float sh=exp(-pow(abs(z.x)/4.8,4.)-z.y*z.y*1.4/max(.3,.9-.13*z.x));sd*=1.-.55*sh;
  col=mix(col,sd*vec3(.60,.90,.98),exp(-k*.06)*smoothstep(-.02,-.07,up));}
 float a=0.;for(int j=0;j<14;j++){float s=(float(j)+jt*.8)*1.1+1.;vec3 q=O+d*s;if(q.y<-2.75||q.y>6.)continue;vec2 l=q.xz-S.xz/S.y*q.y;float m=n(l*.75+vec2(t*.06,0.))*n(l*1.9-vec2(0.,t*.09));a+=smoothstep(.27,.60,m)*smoothstep(-4.5,6.,q.y);}
 col+=vec3(.42,.86,.84)*a*.095;return col/(1.+.18*col);}
void main(){
 float x=gl_FragCoord.x*px,y=(R.y-gl_FragCoord.y)*px,jt=h(gl_FragCoord.xy);vec2 W=R*px;vec3 col;
 float wave=wl+sin(x*.011+t*.9)*4.+sin(x*.027-t*1.3)*2.2+sin(x*.061+t*2.1)*1.;
 float lip=edge+34.*(fb(vec2(x*.006,3.))-.5)*2.+7.*n(vec2(x*.05,1.));
 float D=max(1.,bot-edge),k=clamp((y-lip)/D,0.,1.);
 if(y<wave){// sky
  float s=clamp((wave-y)/260.,0.,1.);col=mix(vec3(.93,.98,1.),vec3(.62,.84,.98),s);float c=fb(vec2(x*.0045+t*.012,y*.014-wl*.014));col=mix(col,vec3(1.),smoothstep(.45,.75,c)*.7);
 }else{
  if(y<lip+2.)col=reef(vec2(x-cx,cy-y)/lens,jt);else col=vec3(0.);
  // just below the surface: bright, clear water
  float q=y-wave;col=mix(vec3(.62,.96,.97),col,smoothstep(0.,150.,q)*.75+.25);col+=vec3(.9,1.,1.)*exp(-q*.35)*.8;
  if(y>lip-2.){// over the edge: open deep water between two rock walls
   vec3 dp=mix(vec3(.012,.27,.46),vec3(.008,.15,.33),smoothstep(0.,.45,k));dp=mix(dp,vec3(.010,.085,.225),smoothstep(.4,1.,k));
   float sl=x+(y-edge)*.32,ray=n(vec2(sl/95.,t*.07))*n(vec2(sl/37.+9.,t*.11));dp+=vec3(.10,.42,.52)*smoothstep(.25,.7,ray)*exp(-k*2.6)*.6;
   dp+=vec3(.0,.05,.08)*(fb(vec2(x*.0016+t*.01,(y-edge)*.0021))-.45);
   for(int j=0;j<2;j++){float f=float(j),o=(y-edge)*(.0042+.002*f)+f*5.;float side=min(x,W.x-x)+(x>W.x*.5?31.:0.);float wd=W.x*(.05+.035*f)+W.x*.10*fb(vec2(o,x>W.x*.5?7.+f:2.+f))+16.*n(vec2(o*9.,f))-W.x*.05*f*f;
    float in_=smoothstep(3.,-3.,min(x,W.x-x)-wd*(1.-.45*f));vec3 rk=mix(vec3(.014,.16,.26),vec3(.008,.068,.165),smoothstep(0.,.6,k))*(.65+.6*fb(vec2(side*.03,(y-edge)*.022)))*(1.-.35*f);dp=mix(dp,rk,in_*.9);}
   // the rock face right under the reef's edge
   float dr=y-lip,face=exp(-dr/95.);vec3 rock=mix(vec3(.02,.15,.22),vec3(.13,.33,.36),fb(vec2(x*.022,dr*.035)))*(.55+.45*n(vec2(x*.09,dr*.05)));dp=mix(dp,rock,face*.95);dp+=vec3(.35,.72,.66)*exp(-dr*.22)*.5;
   // sea floor
   float fl=bot-120.-46.*fb(vec2(x*.0032,9.))-9.*sin(x*.013);if(y>fl){float g=(y-fl)/120.;vec3 sd=mix(vec3(.04,.22,.34),vec3(.08,.32,.40),n(vec2(x*.02,g*7.)))*(.7+.3*sin(x*.05+g*26.+fb(vec2(x*.01,g*3.))*8.));dp=mix(dp,sd,smoothstep(0.,.10,g));dp+=vec3(.05,.24,.30)*exp(-g*14.)*.6;}
   col=mix(col,dp,smoothstep(lip-2.,lip+2.,y));}
 }
 gl_FragColor=vec4(col+(jt-.5)/160.,1.);}`;

const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** a cluster of coral, sponges and kelp; drawn once, W px wide, its foot at the bottom of the canvas (mirrored for the right side) */
function coral(size: number, dark: number, seed: number) {
  const c = document.createElement('canvas'), k = 2; c.width = size * k; c.height = size * 1.3 * k;
  const x = c.getContext('2d')!, r = rng(seed), b = size * 1.3; x.scale(k, k); x.lineCap = 'round';
  const top = (q: number) => b - size * .62 * (1 - Math.pow(q / size, 1.6)) * (.78 + .12 * Math.sin(q * .07));
  const branch = (px: number, py: number, an: number, len: number, w: number, col: string, n: number) => {
    const ex = px + Math.cos(an) * len, ey = py - Math.sin(an) * len; x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(px, py);
    x.quadraticCurveTo(px + Math.cos(an + .25) * len * .5, py - Math.sin(an + .25) * len * .5, ex, ey); x.stroke();
    if (n) for (const q of n % 2 ? [-.5, .08, .55] : [-.38, .42]) branch(ex, ey, an + q + r() * .2 - .1, len * (.68 + r() * .16), w * .68, col, n - 1);
  };
  const fan = (q: number, col: string, z: number) => branch(q, top(q) + 6, Math.PI / 2 + (r() - .5) * .3, z, z * .2, col, 4);
  fan(size * .16, '#7d3f63', size * .17); fan(size * .62, '#9c5a4a', size * .12);
  const g = x.createLinearGradient(0, b - size * .7, 0, b); g.addColorStop(0, '#15506a'); g.addColorStop(.4, '#0a3650'); g.addColorStop(1, '#052238'); x.fillStyle = g;
  x.beginPath(); x.moveTo(-2, b); for (let q = 0; q <= size; q += 3) x.lineTo(q, top(q) + Math.sin(q * .31) * 2.5); x.lineTo(size, b); x.fill();
  fan(size * .42, '#c0647a', size * .13);
  for (let i = 0; i < 5; i++) {
    const q = size * (.05 + .17 * i + r() * .05), y = top(q) + size * .05, s = size * (.05 + r() * .045), z = x.createRadialGradient(q - s * .3, y - s * .5, s * .1, q, y, s), col = [['#e0a05c', '#7b4a3c'], ['#5fb8a8', '#1c5a66'], ['#d9798d', '#6b3355']][i % 3];
    z.addColorStop(0, col[0]); z.addColorStop(1, col[1]); x.fillStyle = z; x.beginPath(); x.arc(q, y, s, 0, 7); x.fill();
  }
  if (dark) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(3,28,56,${dark})`; x.fillRect(0, 0, size, b); }
  return { c, size, h: b, top };
}

export function SeaBackdrop({ scroller }: { scroller: RefObject<HTMLElement> }) {
  const water = useRef<HTMLCanvasElement>(null), life = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = water.current!, lf = life.current!, g = lf.getContext('2d')!;
    const c = cv.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    const U: Record<string, WebGLUniformLocation | null> = {};
    let ok = !!c;
    if (c) {
      const prog = c.createProgram()!;
      for (const [k, s] of [[c.VERTEX_SHADER, VERT], [c.FRAGMENT_SHADER, FRAG]] as const) { const o = c.createShader(k)!; c.shaderSource(o, s); c.compileShader(o); if (!c.getShaderParameter(o, c.COMPILE_STATUS)) console.error('sea shader:', c.getShaderInfoLog(o)); c.attachShader(prog, o); }
      c.linkProgram(prog); ok = !!c.getProgramParameter(prog, c.LINK_STATUS);
      if (ok) {
        c.useProgram(prog); c.bindBuffer(c.ARRAY_BUFFER, c.createBuffer()); c.bufferData(c.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), c.STATIC_DRAW);
        const l = c.getAttribLocation(prog, 'p'); c.enableVertexAttribArray(l); c.vertexAttribPointer(l, 2, c.FLOAT, false, 0, 0);
        for (const k of ['R', 't', 'cx', 'cy', 'lens', 'wl', 'edge', 'bot', 'px', 'O', 'X', 'Y', 'Z']) U[k] = c.getUniformLocation(prog, k);
      }
    }
    if (!ok) cv.style.display = 'none';
    const still = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, q = .5, raf = 0, last = 0, t = 3, slow = 0, sig = '', reefL: ReturnType<typeof coral> | null = null, deepL: ReturnType<typeof coral> | null = null;
    const size = () => {
      W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.max(1, Math.round(W * q)); cv.height = Math.max(1, Math.round(H * q));
      const d = Math.min(1.5, window.devicePixelRatio || 1); lf.width = Math.round(W * d); lf.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0);
      const s = Math.round(Math.max(90, Math.min(230, W * .15))); if (reefL?.size !== s) { reefL = coral(s, 0, 23); deepL = coral(s, .5, 77); } sig = '';
    };
    const ro = new ResizeObserver(size); ro.observe(cv); size();
    const r = rng(41);
    const school = Array.from({ length: 30 }, (_, i) => ({ a: r() * .22 + (i < 17 ? 0 : .52), y: r(), s: .7 + r() * .6, p: r() * 6, k: i < 17 ? 1 : -1 }));
    const hunters = Array.from({ length: 7 }, (_, i) => ({ a: r(), y: .1 + i * .125, s: 1.5 + r() * 1.3, p: r() * 6, k: i % 2 ? 1 : -1 }));
    const jelly = Array.from({ length: 9 }, (_, i) => ({ x: i % 2 ? .02 + r() * .08 : .9 + r() * .08, y: .16 + i * .085, s: .7 + r() * .7, p: r() * 6, c: ['#8be9ff', '#ff9fe0', '#c3a6ff'][i % 3] }));
    const snow = Array.from({ length: 90 }, () => [r(), r(), .3 + r() * .7]), bub = Array.from({ length: 22 }, () => ({ x: r(), o: r(), v: .035 + r() * .04, r: 2 + r() * r() * 7, p: r() * 6 }));
    const fish = (x: number, y: number, L: number, k: number, wag: number, body: string, belly: string, alpha: number) => {
      g.save(); g.translate(x, y); g.scale(k, 1); g.globalAlpha = alpha; const z = wag * L * .12;
      g.fillStyle = body; g.beginPath(); g.moveTo(L, 0); g.quadraticCurveTo(L * .2, -L * .44, -L * .7, z * .4); g.lineTo(-L * 1.15, -L * .3 + z); g.lineTo(-L, z); g.lineTo(-L * 1.15, L * .3 + z); g.lineTo(-L * .7, z * .4); g.quadraticCurveTo(L * .2, L * .44, L, 0); g.fill();
      g.fillStyle = belly; g.globalAlpha = alpha * .5; g.beginPath(); g.moveTo(L * .9, L * .02); g.quadraticCurveTo(L * .2, L * .4, -L * .6, z * .4); g.quadraticCurveTo(L * .1, L * .16, L * .9, L * .02); g.fill(); g.restore();
    };
    const kelp = (set: ReturnType<typeof coral>, foot: number, cols: string[]) => {
      for (const side of [0, 1]) for (let i = 0; i < 6; i++) {
        const u = set.size * (.03 + i * .13), bx = side ? W - u : u, by = foot - set.h + set.top(u) + 6, hh = set.size * (.75 + .55 * Math.sin(i * 2.4 + side) ** 2) * (1.1 - i * .1), lw = set.size * .02, N = 11; let ox = bx, oy = by;
        g.strokeStyle = g.fillStyle = cols[i % cols.length]; g.lineWidth = Math.max(1.2, lw * .4);
        for (let j = 1; j <= N; j++) {
          const s = j / N, x = bx + Math.sin(t * .9 + i * 1.7 - s * 2.6) * hh * .13 * s, y = by - hh * s, a = Math.atan2(y - oy, x - ox) + (j === N ? 0 : (j % 2 ? .72 : -.72)), l = lw * 3.6 * (1.15 - s * .7), ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l, nx = -Math.sin(a) * lw * .6, ny = Math.cos(a) * lw * .6;
          g.beginPath(); g.moveTo(ox, oy); g.lineTo(x, y); g.stroke(); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + ex) / 2 + nx, (y + ey) / 2 + ny, ex, ey); g.quadraticCurveTo((x + ex) / 2 - nx, (y + ey) / 2 - ny, x, y); g.fill(); ox = x; oy = y;
        }
      }
      for (const side of [0, 1]) { g.save(); if (side) { g.translate(W, 0); g.scale(-1, 1); } g.drawImage(set.c, 0, foot - set.h, set.size, set.h); g.restore(); }
    };
    const creatures = (wl: number, edge: number, bot: number) => {
      g.clearRect(0, 0, W, H);
      const seen = (y: number, m = 60) => y > -m && y < H + m, sc = Math.max(.6, Math.min(1.3, W / 1300));
      const mid = edge - wl; // surface → reef
      for (const f of school) { const span = W + 400, x = ((f.a * span + t * 26 * f.k) % span + span) % span - 200, y = wl + mid * (f.k > 0 ? .24 + f.y * .10 : .50 + f.y * .10) + Math.sin(t * .6 + f.p) * 7; if (seen(y)) fish(x, y, 13 * f.s * sc, f.k, Math.sin(t * 9 + f.p), f.k > 0 ? '#1d7f9e' : '#0c6488', '#d5faf6', .8); }
      const deepH = bot - edge;
      for (const f of hunters) { const span = W + 700, x = ((f.a * span + t * 17 * f.k) % span + span) % span - 350, y = edge + deepH * f.y + Math.sin(t * .4 + f.p) * 14; if (seen(y)) fish(x, y, 34 * f.s * sc, f.k, Math.sin(t * 3 + f.p), '#04203f', '#2f7fa6', .75); }
      for (const j of jelly) {
        const y = edge + deepH * j.y + Math.sin(t * .35 + j.p) * 34, x = W * j.x + Math.sin(t * .2 + j.p) * 12, s = 24 * j.s * sc; if (!seen(y, 140)) continue;
        const pu = 1 + Math.sin(t * 1.8 + j.p) * .1, glow = g.createRadialGradient(x, y, 0, x, y, s * 3.4); glow.addColorStop(0, `${j.c}55`); glow.addColorStop(1, `${j.c}00`); g.globalAlpha = 1; g.fillStyle = glow; g.fillRect(x - s * 3.4, y - s * 3.4, s * 6.8, s * 6.8);
        g.strokeStyle = j.c; g.lineWidth = 1.3; g.globalAlpha = .5; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(x + i * s * .25, y); for (let k = 1; k <= 6; k++) g.lineTo(x + i * s * .25 + Math.sin(t * 1.6 + k * .8 + i + j.p) * k * 1.7, y + k * s * .5); g.stroke(); }
        const b = g.createLinearGradient(0, y - s, 0, y + s * .2); b.addColorStop(0, `${j.c}dd`); b.addColorStop(1, `${j.c}44`); g.fillStyle = b; g.globalAlpha = .85; g.beginPath(); g.ellipse(x, y, s * pu, s * .95 / pu, 0, Math.PI, 0); g.quadraticCurveTo(x + s * .5, y + s * .22, x, y + s * .06); g.quadraticCurveTo(x - s * .5, y + s * .22, x - s * pu, y); g.fill();
      }
      g.fillStyle = '#e8fffb'; for (const s of snow) { const y = ((s[1] * H + t * 9 * s[2] + (wl * .6) * s[2]) % H + H) % H; if (y < wl + 8) continue; g.globalAlpha = .34 * s[2]; g.beginPath(); g.arc(s[0] * W + Math.sin(t * .4 + s[1] * 9) * 8, y, 1.7 * s[2], 0, 7); g.fill(); }
      for (const b of bub) { const k = (b.o + t * b.v) % 1, y = H + 20 - k * (H + 40), x = b.x * W + Math.sin(t * 1.6 + b.p) * 7; if (y < wl + b.r + 4) continue; const e = g.createRadialGradient(x - b.r * .35, y - b.r * .4, b.r * .05, x, y, b.r); e.addColorStop(0, 'rgba(255,255,255,.85)'); e.addColorStop(.3, 'rgba(210,250,255,.12)'); e.addColorStop(.8, 'rgba(190,245,255,.1)'); e.addColorStop(1, 'rgba(225,253,255,.7)'); g.globalAlpha = .8; g.fillStyle = e; g.beginPath(); g.arc(x, y, b.r, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      if (reefL && edge + 40 > 0 && edge - reefL.h * 1.6 < H) kelp(reefL, edge + 34, ['#2c8468', '#1b6a62', '#4a9a5c', '#15565a']);
      if (deepL && bot - deepL.h * 1.9 < H) kelp(deepL, bot, ['#14506a', '#0f3f5c', '#1b6a72', '#0c3450']);
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const el = scroller.current; if (!el || !W || now - last < 30) return; // ~30 fps is enough for water
      const raw = Math.min(1, (now - last) / 1000); last = now; if (!still) t += Math.min(.1, raw);
      if (raw < 1) { slow = slow * .95 + raw * .05; if (slow > .075 && q > .26) { q = Math.max(.25, q * .7); slow = 0; size(); cv.closest<HTMLElement>('.dash-sea')?.setAttribute('data-lite', ''); } } // weak machine: fewer pixels
      const b = cv.getBoundingClientRect(), s = el.getBoundingClientRect(), top = s.top - b.top - el.scrollTop, fishEl = el.querySelector('[data-bone3d]'), surf = el.querySelector('[data-surface]');
      const f = fishEl?.getBoundingClientRect(), wl = surf ? surf.getBoundingClientRect().top - b.top - 7 : top + 60, bot = Math.max(top + el.scrollHeight, H);
      const fy = f ? f.top - b.top + f.height / 2 : wl + 520, fh = f ? f.height : 600, cx = f ? f.left - b.left + f.width / 2 : W / 2;
      const edge = Math.min(fy + fh / 2 + 26, bot - 200);
      const now_ = `${wl}|${fy}|${bot}|${seaCam.z}`; if (still && now_ === sig) return; sig = now_;
      if (c && ok) {
        const lens = fh * .75, zoom = f ? f.height / Math.max(1, (fishEl as HTMLElement).clientHeight) : 1, unit = seaCam.unit ? seaCam.unit * zoom : 90, D = Math.min(15, Math.max(3.4, (lens * 1.73) / unit)), z = seaCam.z;
        c.viewport(0, 0, cv.width, cv.height); c.uniform2f(U.R, cv.width, cv.height); c.uniform1f(U.px, W / cv.width); c.uniform1f(U.t, t); c.uniform1f(U.cx, cx); c.uniform1f(U.cy, fy); c.uniform1f(U.lens, lens); c.uniform1f(U.wl, wl); c.uniform1f(U.edge, edge); c.uniform1f(U.bot, bot);
        c.uniform3f(U.O, z[0] * D, Math.max(-2.3, z[1] * D), z[2] * D); c.uniform3f(U.X, seaCam.x[0], seaCam.x[1], seaCam.x[2]); c.uniform3f(U.Y, seaCam.y[0], seaCam.y[1], seaCam.y[2]); c.uniform3f(U.Z, -z[0], -z[1], -z[2]); c.drawArrays(c.TRIANGLES, 0, 3);
      }
      creatures(wl, edge, bot);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); c?.getExtension('WEBGL_lose_context')?.loseContext(); };
  }, [scroller]);
  return <div className="dash-sea-bg" aria-hidden><canvas ref={water} /><canvas ref={life} /></div>;
}
