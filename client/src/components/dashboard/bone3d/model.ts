// @ts-nocheck — the bone geometry is one block of measured numbers (points on the anatomy picture); kept as compact as it was tuned
/**
 * The fish skeleton of the bone check F3QCPF51, modelled in code (no model file to download): every bone is a tapered tube or a curved plate
 * built from points measured on the anatomy picture. Bones are merged per part number, so a part can be coloured, lit and clicked as one:
 * 1-10 = No.1-No.10 of the form, 0 = bones that are not counted (skull, fins, tail fin …).
 */
import * as THREE from 'three';

/* ---- skeleton: every bone is built from points measured on the original picture (1080 x 240 px, head at the left) ---- */
// px -> world. The picture is squeezed vertically, so y is stretched back to a tuna's proportions.
const YS=1.35,w3=(x,y,z=0)=>[(x-540)/100,(118-y)*YS/100,z/100];
const geo={};// region number (0 = not counted) -> buffers
const buf=n=>geo[n]||(geo[n]={p:[],c:[],i:[]});
const rnd=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(7);
const noise=(x,y,z)=>Math.sin(x*7.1+y*3.3)*Math.sin(y*8.7+z*4.1)*Math.sin(z*6.3+x*2.9);
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cro=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nor=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)};
const curve=(P,n)=>{if(P.length<3){const o=[];for(let i=0;i<=n;i++)o.push(P[0].map((v,k)=>v+(P[1][k]-v)*i/n));return o}const c=new THREE.CatmullRomCurve3(P.map(p=>new THREE.Vector3(...p)));return c.getPoints(n).map(v=>[v.x,v.y,v.z])};
// tapered bone along points; r(s) = radius, wide / thick = section (thick is towards z), knob = swollen ends
const bone=(n,P,r0,r1,{seg=9,rad=7,wide=1,thick=1,knob=0,dark=.12}={})=>{seg=Math.round(seg*1.5);rad=Math.round(rad*1.6);const b=buf(n),C=curve(P,seg),o=b.p.length/3,m=C.length,ph=rnd()*6;
 C.forEach((c,i)=>{const s=i/(m-1),t=nor(sub(C[Math.min(m-1,i+1)],C[Math.max(0,i-1)]));let a=cro(t,Math.abs(t[2])>.9?[0,1,0]:[0,0,1]);a=nor(a);const d=nor(cro(t,a));
  let r=r0+(r1-r0)*s;r*=1+knob*(Math.exp(-s*s*90)+Math.exp(-(1-s)*(1-s)*90));r*=1+.05*Math.sin(s*9+ph)+.03*Math.sin(s*23+ph*2);if(i===0||i===m-1)r*=.35;
  const sh=1-dark*Math.exp(-s*7)-.05*rnd();
  for(let k=0;k<rad;k++){const f=k/rad*Math.PI*2,u=Math.cos(f)*r*wide,v=Math.sin(f)*r*thick;b.p.push(c[0]+a[0]*u+d[0]*v,c[1]+a[1]*u+d[1]*v,c[2]+a[2]*u+d[2]*v);b.c.push(sh,sh,sh)}});
 for(let i=0;i<m-1;i++)for(let k=0;k<rad;k++){const a=o+i*rad+k,c=o+i*rad+(k+1)%rad;b.i.push(a,c,a+rad,c,c+rad,a+rad)}
 for(const e of[0,m-1])for(let k=1;k<rad-1;k++)e?b.i.push(o+e*rad,o+e*rad+k,o+e*rad+k+1):b.i.push(o,o+k+1,o+k)};
// curved plate from f(u,v) -> world point, with a little thickness
const plate=(n,f,nu=26,nv=18,th=.03,shade=()=>1)=>{const b=buf(n),o=b.p.length/3,q=[];for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++)q.push(f(i/nu,j/nv));
 const at=(i,j)=>q[Math.min(nu,Math.max(0,i))*(nv+1)+Math.min(nv,Math.max(0,j))],N=q.length;
 for(const s of[1,-1])for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){const p=at(i,j),m=nor(cro(sub(at(i+1,j),at(i-1,j)),sub(at(i,j+1),at(i,j-1)))),e=Math.min(1,Math.min(i,nu-i,j,nv-j)/2),h=s*th*.5*(.25+.75*e);b.p.push(p[0]+m[0]*h,p[1]+m[1]*h,p[2]+m[2]*h);const c=(.86+.14*e)*shade(i/nu,j/nv);b.c.push(c,c,c)}
 const id=(s,i,j)=>o+(s?N:0)+i*(nv+1)+j;
 for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){b.i.push(id(0,i,j),id(0,i+1,j),id(0,i,j+1),id(0,i+1,j),id(0,i+1,j+1),id(0,i,j+1));b.i.push(id(1,i,j),id(1,i,j+1),id(1,i+1,j),id(1,i+1,j),id(1,i,j+1),id(1,i+1,j+1))}
 const rim=[];for(let i=0;i<nu;i++)rim.push([i,0]);for(let j=0;j<nv;j++)rim.push([nu,j]);for(let i=nu;i>0;i--)rim.push([i,nv]);for(let j=nv;j>0;j--)rim.push([0,j]);
 rim.forEach((a,k)=>{const c=rim[(k+1)%rim.length];b.i.push(id(0,...a),id(0,...c),id(1,...a),id(0,...c),id(1,...c),id(1,...a))})};
// linear table lookup
const tab=(t,x)=>{for(let i=1;i<t.length;i++)if(x<=t[i][0]){const[a,b]=[t[i-1],t[i]],k=(x-a[0])/(b[0]-a[0]);const e=k*k*(3-2*k);return a[1]+(b[1]-a[1])*e}return t[t.length-1][1]};
const spineY=x=>tab([[320,105],[500,109],[700,114],[850,119],[945,124]],x),spineR=x=>tab([[330,.135],[600,.13],[800,.09],[945,.05]],x);
const build=()=>{
 /* back bone: 38 hourglass vertebrae (No.10; the last 3, at the root of the tail, are No.7) */
 const nV=38,x0=332,x1=940,dx=(x1-x0)/nV,vx=i=>x0+dx*(i+.5);
 for(let i=0;i<nV;i++){const b=buf(i>=nV-3?7:10),o=b.p.length/3,x=vx(i),R=spineR(x),K=12,rad=26,l=dx*.95;for(let a=0;a<=K;a++){const s=a/K,px=x-l/2+l*s,e=Math.abs(s-.5)*2,r=R*(.62+.38*Math.pow(e,2.2))*(a===0||a===K?.8:1),c=w3(px,spineY(px));for(let k=0;k<rad;k++){const f=k/rad*Math.PI*2,rr=r*(1+.045*Math.sin(f*8+i));b.p.push(c[0],c[1]+Math.cos(f)*rr*1.08,Math.sin(f)*rr);const sh=.72+.28*e;b.c.push(sh,sh,sh)}}
  for(let a=0;a<K;a++)for(let k=0;k<rad;k++){const p=o+a*rad+k,q=o+a*rad+(k+1)%rad;b.i.push(p,q,p+rad,q,q+rad,p+rad)}
  for(let k=1;k<rad-1;k++)b.i.push(o,o+k,o+k+1,o+K*rad,o+K*rad+k+1,o+K*rad+k)}
 /* No.1 pin bones: a nail with a head, on both sides of the spine, swept back */
 for(let i=1;i<28;i++){const x=vx(i),y=spineY(x),R=spineR(x)*100,L=tab([[340,34],[450,52],[620,46],[800,22]],x);for(const z of[1,-1])bone(1,[w3(x,y-2,z*R*.85),w3(x+L*.35,y-5,z*(R+L*.45)),w3(x+L,y-11+rnd()*3,z*(R+L*.8))],.027,.008,{seg:8,rad:6,knob:1.3})}
 /* neural spines above the back bone */
 for(let i=0;i<35;i++){const x=vx(i),y=spineY(x),R=spineR(x)*74,top=tab([[330,84],[400,76],[520,70],[640,80],[720,94],[840,108],[900,114]],x),L=(y-R-top),lean=L*tab([[330,.7],[450,1.9],[620,1.7],[800,2],[900,2]],x);
  for(const z of[2.2,-2.2])bone(0,[w3(x-3,y-R*.8,z*1.6),w3(x+3,y-R-5,z*.4)],.022,.02,{seg:4,rad:6});
  bone(0,[w3(x+2,y-R-3),w3(x+lean*.42,y-R-L*.62),w3(x+lean,top)],.023,.007,{seg:9,rad:6})}
 /* No.3: curved ribs in pairs around the belly · No.2: the bones behind them, along the side of the body */
 for(let i=1;i<27;i++){const x=vx(i),y=spineY(x),R=spineR(x)*74;if(x<585){const L=tab([[340,40],[430,50],[510,42],[585,34]],x),out=tab([[340,36],[450,38],[585,16]],x);for(const z of[1,-1])bone(x<512?3:2,[w3(x,y+R*.6,z*7),w3(x+L*.18,y+R+L*.18,z*out*.8),w3(x+L*.5,y+R+L*.62,z*out),w3(x+L*.95,y+R+L,z*out*.55)],x<512?.03:.024,.008,{seg:11,rad:6,knob:.5})}
  else{const L=tab([[585,30],[660,34],[770,24]],x);for(const z of[1.8,-1.8])bone(2,[w3(x-2,y+R*.8,z*1.6),w3(x+4,y+R+6,z*.3)],.02,.018,{seg:4,rad:6});bone(2,[w3(x+3,y+R+4),w3(x+L*.8,y+R+L*.5),w3(x+L*1.9,y+R+L)],.024,.007,{seg:9,rad:6})}}
 for(let i=27;i<36;i++){const x=vx(i),y=spineY(x),R=spineR(x)*74,L=tab([[770,20],[900,6]],x);bone(0,[w3(x,y+R*.8),w3(x+L*.9,y+R+L*.55),w3(x+L*1.8,y+R+L)],.018,.006,{seg:7,rad:6})}
 /* fan of rays: base line a-b, tips c-d */
 const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
 const fan=(n,a,b,tips,m,r0,r1,o={})=>{for(let i=0;i<m;i++){const k=i/(m-1),A=mix(a,b,k),f=k*(tips.length-1),j=Math.min(tips.length-2,Math.floor(f)),C=mix(tips[j],tips[j+1],f-j),M=mix(A,C,.5);const bow=(o.bow||0)*(o.flip?1-k:1);bone(n,[w3(...A),w3(M[0]+bow,M[1]-(o.lift||0),M[2]+(o.out||0)),w3(...C)],r0*(o.lead&&i===0?1.7:1),r1,{seg:9,rad:6,wide:o.wide||1,thick:o.thick||.5,knob:o.knob||.3})}};
 /* No.9 first dorsal fin: tall front spines, bases inside the back */
 for(let i=0;i<17;i++){const k=i/16,x=345+k*190,yb=tab([[340,66],[430,58],[540,50]],x),h=tab([[345,14],[375,34],[405,42],[440,28],[535,8]],x),l=tab([[345,14],[400,34],[535,10]],x);
  bone(9,[w3(x,yb),w3(x+l*.45,yb-h*.6),w3(x+l*1.1,yb-h)],.026,.008,{seg:9,rad:6,knob:.5});
  bone(9,[w3(x+1,yb),w3(x-9,yb+7),w3(x-22,yb+15)],.034,.012,{seg:7,rad:6,wide:1.5,thick:.6})}
 bone(9,[w3(318,76),w3(400,62),w3(470,56),w3(545,50)],.03,.018,{seg:24,rad:7,wide:1.1});
 /* No.4 second dorsal fin and its bases */
 fan(4,[575,48,0],[622,51,0],[[668,3,0],[662,12,0],[646,26,0],[632,42,0]],13,.036,.012,{wide:1.35,thick:.55,lead:1,bow:-6});
 for(let i=0;i<13;i++){const k=i/12,x=548+k*78;bone(4,[w3(x,50),w3(x-10,60),w3(x-20+k*6,72-k*6)],.036,.012,{seg:7,rad:6,wide:1.5,thick:.6})}
 bone(4,[w3(540,51),w3(585,48),w3(630,52)],.03,.024,{seg:12});
 /* No.6 rear dorsal row with finlets */
 const topY=x=>tab([[630,52],[690,73],[780,86],[850,99],[905,111]],x);bone(6,[630,665,700,750,800,850,905].map(x=>w3(x,topY(x))),.03,.014,{seg:40,rad:7,wide:1.1});
 for(let i=0;i<9;i++){const x=652+i*28,y=topY(x);bone(6,[w3(x,y),w3(x+10,y-6),w3(x+22,y-8)],.026,.006,{seg:8,rad:6,wide:1.4,thick:.5});bone(6,[w3(x,y),w3(x-6,y+6),w3(x-15,y+10)],.026,.009,{seg:6,rad:6,wide:1.3,thick:.6})}
 /* anal fin and lower row (not counted) */
 fan(0,[632,151,0],[700,161,0],[[768,202,0],[752,196,0],[728,184,0],[712,170,0]],14,.036,.012,{wide:1.35,thick:.55,lead:1});
 for(let i=0;i<11;i++){const x=632+i*7;bone(0,[w3(x,152+i*.9),w3(x-6,144+i),w3(x-8,135+i*.6)],.03,.012,{seg:6,rad:6,wide:1.4,thick:.6})}
 const lowY=x=>tab([[700,160],[780,150],[850,138],[905,130]],x);bone(0,[700,740,780,820,860,905].map(x=>w3(x,lowY(x))),.026,.012,{seg:30,rad:7});for(let i=0;i<7;i++){const x=722+i*27,y=lowY(x);bone(0,[w3(x,y),w3(x+10,y+5),w3(x+22,y+7)],.024,.006,{seg:7,rad:6,wide:1.4,thick:.5})}
 /* tail fin rays (not counted) on the plate that ends the back bone (No.7) */
 fan(0,[944,119,0],[950,124,0],[[1043,47,0],[1030,60,0],[1006,86,0],[986,108,0],[980,119,0]],20,.036,.011,{wide:1.4,thick:.6,lead:1,bow:-7});
 fan(0,[944,129,0],[950,124,0],[[1040,205,0],[1026,190,0],[1004,163,0],[986,140,0],[980,129,0]],20,.036,.011,{wide:1.4,thick:.6,lead:1,bow:-7});
 plate(7,(u,v)=>w3(930+u*(30-10*Math.pow(v*2-1,2)),124+(v-.5)*(9+u*24),0),16,16,.13,(u,v)=>.9+.1*Math.sin(v*30));
 /* breast fins with their base (not counted): set low so the ribs behind stay visible */
 for(const z of[1,-1]){fan(0,[348,158,z*32],[352,176,z*26],[[474,200,z*60],[444,202,z*56],[412,202,z*48],[384,198,z*40]],13,.034,.009,{wide:1.35,thick:.55,lead:1,out:z*7});
  for(let i=0;i<4;i++)bone(0,[w3(322,152+i*7,z*31),w3(349,157+i*6,z*(33-i*2))],.045,.04,{seg:6,rad:7,knob:.3});
  /* shoulder girdle (not counted); the belly fins are left out on purpose */
  bone(0,[w3(300,80,z*14),w3(316,102,z*30),w3(319,132,z*35),w3(304,164,z*27),w3(262,186,z*6)],.06,.045,{seg:30,rad:10,wide:2.1,thick:.6});}
 /* head: plates laid on a head-shaped body */
 const top=x=>tab([[66,84],[110,76],[170,70],[230,67],[290,74],[335,88]],x),bot=x=>tab([[66,92],[120,118],[180,150],[240,176],[300,168],[335,140]],x),wid=x=>tab([[66,3],[110,16],[170,33],[240,43],[300,38],[335,24]],x);
 const skin=(x,a,d=0)=>{const t=top(x),b=bot(x),c=(t+b)/2+(t-b)*.06,h=(b-t)/2,s=Math.sin(a),k=Math.cos(a);return w3(x,c-k*(h+d*.7),Math.sign(s)*Math.pow(Math.abs(s),.85)*(wid(x)+d))};
 const ridge=(u,v)=>.95+.05*Math.sin(v*30+u*9);
 plate(0,(u,v)=>{const x=66+u*262,a=(v-.5)*2*tab([[66,1.25],[120,.92],[180,.8],[250,1.02],[328,.9]],x);const p=skin(x,a,1.5);p[1]+=.05*Math.exp(-Math.pow((v-.5)*13,2))*u+.012*noise(p[0]*2,p[1]*3,p[2]*3);return p},60,34,.05,ridge);
 for(const z of[1,-1]){
  /* side of the head at picture point (x,y): how far out the bone lies */
  const zz=(x,y,d=0)=>{const t=top(x),b=bot(x),q=(y-(t+b)/2)/((b-t)/2+6);return z*((wid(x)+d)*Math.sqrt(Math.max(.05,1-q*q*.8)))};
  const disc=(n,cx,cy,rx,ry,d,rel,f=60)=>plate(n,(u,v)=>{const a=u*2-1,b=v*2-1,p=a*Math.sqrt(1-b*b/2),q=b*Math.sqrt(1-a*a/2),x=cx+p*rx,y=cy+q*ry,r=Math.hypot(p,q);const w=w3(x,y,zz(x,y,d+3*(1-r*r)));w[2]+=z*(rel*Math.sin(Math.hypot(p+1,(q+.55)*.8)*f/4)+.003*noise(w[0]*1.5,w[1]*2,2));return w},36,36,.045,(u,v)=>.93+.07*Math.sin(Math.hypot(u,v*.7)*34));
  /* No.5 cheek: gill cover, the plate below it, the plate in front */
  disc(5,238,146,54,40,6,.005);disc(5,232,172,50,16,3,.004);disc(5,178,143,33,30,4,.005);
  /* eye socket and the bones around it */
  const E=(rx,ry,d)=>{const o=[];for(let i=0;i<=48;i++){const f=i/48*Math.PI*2,x=154+Math.cos(f)*rx,y=97+Math.sin(f)*ry;o.push(w3(x,y,zz(x,y,d)))}return o};
  bone(0,E(24,14.5,3),.06,.06,{seg:52,rad:8,wide:1.1,dark:0});bone(0,E(14,9,1),.024,.024,{seg:44,rad:6,dark:0});
  disc(0,154,97,12,7.6,-9,0);
  plate(0,(u,v)=>{const x=178+u*128,y=80+v*(26+6*Math.sin(u*3.1))+u*4;return w3(x,y,zz(x,y,3+2*Math.sin(v*3.1)))},24,12,.05);
  plate(0,(u,v)=>{const x=74+u*62,y=tab([[74,84],[136,82]],x)+v*(5+u*16);return w3(x,y,zz(x,y,1.5))},18,10,.045);
  bone(0,[w3(120,112,zz(120,106,2)),w3(150,116,zz(150,116,3)),w3(182,112,zz(182,112,4))],.045,.05,{seg:14,rad:8,wide:1.4});
  /* No.8 mouth: upper jaw blade, lower jaw hinged under the cheek */
  bone(8,[w3(72,90,z*4),w3(94,99,z*13),w3(118,110,z*24),w3(142,125,z*33)],.03,.075,{seg:20,rad:9,wide:1.7,thick:.6});
  const jt=x=>tab([[26,127],[70,122],[118,123],[166,130]],x),jb=x=>tab([[26,133],[70,146],[125,158],[166,150]],x),jw=x=>tab([[26,1.5],[62,12],[110,24],[166,34]],x);
  plate(8,(u,v)=>{const x=26+u*(140-16*Math.pow(v-.35,2)*4),y=jt(x)+(jb(x)-jt(x))*v;return w3(x,y,z*(jw(x)*(1-.35*v*v)+2.5*Math.sin(v*3.1)))},36,14,.06,(u,v)=>.93+.07*Math.sin(u*22+v*5));
  bone(8,[26,60,95,130,166].map(x=>w3(x,jt(x),z*jw(x))),.028,.045,{seg:26,rad:8});bone(8,[26,60,95,130,162].map(x=>w3(x,jb(x),z*jw(x)*.65)),.028,.035,{seg:26,rad:7});
  for(let i=0;i<14;i++){const x=36+i*6.5;bone(8,[w3(x,jt(x)-1,z*jw(x)),w3(x+1.5,jt(x)-6,z*jw(x))],.012,.003,{seg:3,rad:5})}
  /* gill arches seen through the gap */
  for(let i=0;i<4;i++)bone(0,[w3(228+i*14,100,z*8),w3(244+i*13,126,z*(24-i)),w3(232+i*12,152,z*16),w3(206+i*12,162,z*3)],.028,.02,{seg:18,rad:6})}
 /* brain case */
 plate(0,(u,v)=>{const x=170+u*165,a=v*Math.PI*2,r=tab([[170,9],[230,19],[290,17],[335,11]],x);return w3(x,tab([[170,92],[335,104]],x)-Math.cos(a)*r*.9,Math.sin(a)*r)},22,20,.03,()=>.7);
};
let built = false;
export const geometry = () => { if (!built) { build(); built = true; } return geo; };

/* ---- the scene ---- */
const AMP=[.04,.62];// how far the head and the tail swing sideways
const swim=(x,t)=>{const u=(x+5.4)/10.8;return(AMP[0]+AMP[1]*u*u)*Math.sin(u*4.6-t*3)};
const GL=`uniform float uT;varying vec3 vW;float sw(float x){float u=(x+5.4)/10.8;return(${AMP[0].toFixed(3)}+${AMP[1].toFixed(3)}*u*u)*sin(u*4.6-uT*3.);}
vec3 bend(vec3 p,out float a){a=atan((sw(p.x+.05)-sw(p.x-.05))/.1);return vec3(p.x-sin(a)*p.z,p.y,sw(p.x)+cos(a)*p.z);}\n`;

/** where the leader line of each part touches the model (picture px, depth) */
const ANCHOR = { 8: [100, 140, 22], 9: [425, 36, 0], 4: [640, 20, 0], 6: [765, 83, 0], 7: [938, 124, 3], 5: [232, 146, 49], 3: [424, 146, 37], 2: [548, 139, 22], 1: [560, 104, 40], 10: [850, 119, 8] };
export const VIEWS = { side: [0, .05, 1], top: [0, 1, .02], front: [-1, .12, .12], tilt: [.62, .20, 1] };
const HOME = [.62, .20, 1];

/* the look: bones lit from inside, like an X-ray in dark water. The body colour is dark, edges facing away from the eye glow (fresnel), corners stay
   dark (baked shade) and fine fibres run along the bone. No scene lights are needed. */
const BONE_VERT = `attribute float ao;attribute vec3 color;varying float vAO;varying vec3 vO;varying vec3 vN;varying vec3 vP;varying vec3 vC;
void main(){float a;vec3 q=bend(position,a);vW=q;vO=position;vAO=ao;vC=color;vN=normalMatrix*vec3(cos(a)*normal.x-sin(a)*normal.z,normal.y,sin(a)*normal.x+cos(a)*normal.z);vec4 m=modelViewMatrix*vec4(q,1.);vP=m.xyz;gl_Position=projectionMatrix*m;}`;
const BONE_FRAG = `uniform vec3 uC;uniform float uD,uK,uG;varying vec3 vO;varying float vAO;varying vec3 vN;varying vec3 vP;varying vec3 vC;
float bh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float bn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){
 vec3 N=normalize(vN),V=normalize(-vP);if(dot(N,V)<0.)N=-N;
 vec3 L=normalize((viewMatrix*vec4(-.25,1.,.45,0.)).xyz);float d=.5+.5*dot(N,L),nv=max(dot(N,V),0.),fr=pow(1.-nv,2.1),sp=pow(max(dot(N,normalize(L+V)),0.),38.);
 float near_=smoothstep(.05,.012,length(fwidth(vO))),fib=mix(.5,bn(vO*vec3(7.,24.,24.))*.6+bn(vO*vec3(22.,55.,55.))*.4,near_),big=bn(vO*1.7+3.);
 float ao=vAO*vAO;vec3 c=uC*vC;
 vec3 o=c*(.13+.52*d*d)*mix(.22,1.,ao)*(.74+.52*fib)*(.80+.40*big)+c*fr*1.05*mix(.35,1.,ao)+mix(c,vec3(.85,1.,1.),.6)*sp*.42*vAO;
 o*=clamp(1.-(length(vP)-uD)*.045,.50,1.25);
 gl_FragColor=vec4(o*uK+c*uG*(.35+fr),1.);}`;
/* glow: the picture at a quarter of the size, blurred twice and added on top */
const QUAD = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const BLUR = 'varying vec2 u;uniform sampler2D m;uniform vec2 d;void main(){vec4 c=texture2D(m,u)*.227;c+=(texture2D(m,u+d*1.385)+texture2D(m,u-d*1.385))*.316;c+=(texture2D(m,u+d*3.231)+texture2D(m,u-d*3.231))*.0703;gl_FragColor=c;}';
const GLOW = 'varying vec2 u;uniform sampler2D m;uniform float k;void main(){gl_FragColor=vec4(texture2D(m,u).rgb*k,0.);}';
/** how deep in a corner every point of the skeleton lies (0-255, baked beforehand; public/bone3d/ao.bin, one byte per vertex in the order of the regions) */
const loadAO = () => fetch('/bone3d/ao.bin').then((r) => { if (!r.ok) throw new Error(`ao ${r.status}`); return r.arrayBuffer(); }).then((b) => new Uint8Array(b));

export function createBoneScene(canvas, colors) {
  const ren = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  const cam = new THREE.PerspectiveCamera(34, 1, .1, 100), scene = new THREE.Scene(), pickScene = new THREE.Scene(), U = { t: { value: 1.2 }, d: { value: 20 } }, mats = {}, trash = [], aos = [];
  const G = geometry();
  for (const n in G) {
    const g = new THREE.BufferGeometry(), q = G[n];
    g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(q.c, 3)); g.setIndex(q.i); g.computeVertexNormals();
    const ao = new THREE.BufferAttribute(new Uint8Array(q.p.length / 3).fill(255), 1, true); g.setAttribute('ao', ao); aos.push(ao);
    const col = new THREE.Color(colors[n] ?? '#7fe9e0');
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, extensions: { derivatives: true }, uniforms: { uT: U.t, uD: U.d, uC: { value: col }, uK: { value: 1 }, uG: { value: 0 } }, vertexShader: GL + BONE_VERT, fragmentShader: BONE_FRAG });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh); mats[n] = m;
    const idm = new THREE.ShaderMaterial({ uniforms: { uT: U.t, id: { value: (+n + 1) / 255 } }, side: THREE.DoubleSide, vertexShader: GL + 'void main(){float a;vec3 q=bend(position,a);vW=q;gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}', fragmentShader: 'uniform float id;void main(){gl_FragColor=vec4(id,0.,0.,1.);}' });
    const pm = new THREE.Mesh(g, idm); pm.frustumCulled = false; pickScene.add(pm); trash.push(g, m, idm);
  }
  // corners of the skeleton get their shade once the file is here (a file that does not fit this skeleton is ignored)
  void loadAO().then((b) => { if (b.length !== aos.reduce((t, a) => t + a.count, 0)) throw new Error('ao.bin does not fit the model'); let o = 0; for (const a of aos) { a.array.set(b.subarray(o, o + a.count)); a.needsUpdate = true; o += a.count; } }).catch((e) => console.warn('3D fish without baked shade:', e));
  ren.autoClear = false;
  const ga = new THREE.WebGLRenderTarget(4, 4), gb = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), flat = new THREE.Scene(), fcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blur = new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: BLUR, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { m: { value: null }, d: { value: new THREE.Vector2() } } });
  const glow = new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: GLOW, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { m: { value: null }, k: { value: 1 } } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur); quad.frustumCulled = false; flat.add(quad);
  let W = 1, H = 1, pr = 1, dist = 20, zoom = 1, fly = null, spin = false;
  const v = new THREE.Vector3(), dir = new THREE.Vector3(...HOME).normalize();
  // direction of the camera: az around the fish, el above it; vaz / vel = the turn left over after letting go
  let az = Math.atan2(dir.x, dir.z), el = Math.asin(dir.y), vaz = 0, vel = 0;
  const place = () => { el = Math.max(-.2, Math.min(1.55, el)); cam.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist / zoom); cam.up.set(0, 1, 0); const near = Math.sin(az) * Math.cos(el); v.set(near * 1.5, 0, 0); cam.position.add(v); cam.lookAt(v); /* the end that comes nearer looks longer: aim a little towards it, so the fish stays in the middle */ };
  const RT = 15, rt = new THREE.WebGLRenderTarget(RT, RT), px = new Uint8Array(RT * RT * 4);
  return {
    setSize(w, h, ratio) {
      W = Math.max(1, w); H = Math.max(1, h); pr = ratio; ren.setPixelRatio(pr); ren.setSize(W, H, false); { const k = Math.min(1, 420 / H); ga.setSize(Math.max(4, Math.round(W * k)), Math.max(4, Math.round(H * k))); gb.setSize(ga.width, ga.height); } cam.aspect = W / H;
      const f = Math.tan(cam.fov * Math.PI / 360); dist = Math.max(11.4 / (2 * f * cam.aspect), 4.5 / (2 * f)); cam.updateProjectionMatrix();
    },
    /** drag by px (screen) */
    drag(dx, dy) { fly = null; vaz = -dx * .0055; vel = dy * .0055; az += vaz; el += vel; },
    view(name) { const [x, y, z] = VIEWS[name]; const l = Math.hypot(x, y, z); let to = Math.atan2(x, z); while (to - az > Math.PI) to -= 2 * Math.PI; while (to - az < -Math.PI) to += 2 * Math.PI; fly = { k: 0, a: [az, el], b: [to, Math.asin(y / l)] }; vaz = vel = 0; spin = false; },
    zoomBy(k) { zoom = Math.max(.8, Math.min(3.2, zoom * k)); },
    setSpin(on) { spin = on; fly = null; },
    /** the point of the model a leader line goes to, in px of the canvas */
    spot(n) { const q = w3(...ANCHOR[n]), t = U.t.value, a = Math.atan((swim(q[0] + .05, t) - swim(q[0] - .05, t)) / .1); v.set(q[0] - Math.sin(a) * q[2], q[1], swim(q[0], t) + Math.cos(a) * q[2]).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; },
    /** the part under a point (px of the canvas): ids are drawn into a 15 x 15 window around it and the nearest one wins, so thin bones are easy to hit */
    hit(x, y) {
      const h = RT >> 1; cam.setViewOffset(W, H, x - h, y - h, RT, RT); ren.setRenderTarget(rt); ren.setClearColor(0, 0); ren.clear(); ren.render(pickScene, cam); ren.readRenderTargetPixels(rt, 0, 0, RT, RT, px); ren.setRenderTarget(null); cam.clearViewOffset();
      let best = null, bd = 1e9; for (let i = 0; i < RT * RT; i++) { const n = px[i * 4] - 1; if (n < 1) continue; const d = (i % RT - h) ** 2 + ((i / RT | 0) - h) ** 2; if (d < bd) { bd = d; best = n; } }
      return px[(h * RT + h) * 4] - 1 === 0 && bd > 9 ? null : best;
    },
    render(t, dt, hot) {
      U.t.value = t;
      if (fly) { const k = Math.min(1, (fly.k += dt * 1.6)), e = k * k * (3 - 2 * k); az = fly.a[0] + (fly.b[0] - fly.a[0]) * e; el = fly.a[1] + (fly.b[1] - fly.a[1]) * e; if (k >= 1) fly = null; }
      else { az += vaz * .9 + (spin ? dt * .2 : 0); el += vel * .9; vaz *= .88; vel *= .88; }
      place(); U.d.value = dist / zoom;
      for (const n in mats) { const u = mats[n].uniforms; u.uK.value += ((!hot || hot == n ? 1 : .22) - u.uK.value) * .2; u.uG.value += ((hot == n ? .55 : 0) - u.uG.value) * .2; }
      ren.setRenderTarget(null); ren.setClearColor(0, 0); ren.clear(); ren.render(scene, cam);
      ren.setRenderTarget(ga); ren.clear(); ren.render(scene, cam);
      for (const [step, k] of [[1, .38], [2.6, .55]]) {
        for (const [from, to, x, y] of [[ga, gb, step, 0], [gb, ga, 0, step]]) { blur.uniforms.m.value = from.texture; blur.uniforms.d.value.set(x / ga.width, y / ga.height); quad.material = blur; ren.setRenderTarget(to); ren.render(flat, fcam); }
        glow.uniforms.m.value = ga.texture; glow.uniforms.k.value = k; quad.material = glow; ren.setRenderTarget(null); ren.render(flat, fcam);
      }
    },
    dispose() { trash.forEach((x) => x.dispose()); rt.dispose(); ga.dispose(); gb.dispose(); quad.geometry.dispose(); blur.dispose(); glow.dispose(); ren.dispose(); },
  };
}
