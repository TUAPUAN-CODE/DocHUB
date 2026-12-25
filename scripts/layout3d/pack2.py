# geo.pkl + light.pkl + signs + floor picture -> layout.bin.gz, floor.webp, floor-m.webp, signs.webp, steam.webp
import pickle,numpy as np,json,gzip,os,math,sys
from PIL import Image
OUT='w/out'; os.makedirs(OUT,exist_ok=True); g=pickle.load(open('w/geo.pkl','rb')); VT=g['VT']; Image.MAX_IMAGE_PIXELS=None
LT=pickle.load(open('w/light.pkl','rb')) if os.path.exists('w/light.pkl') else None
buf=[];views={};off=0
def put(name,a,t):
    global off
    a=np.ascontiguousarray(a,t); b=a.tobytes(); pad=-off%4; buf.append(b'\0'*pad); off+=pad; views[name]=[off,t,a.size]; buf.append(b); off+=len(b)
def planar16(a): a=a.astype(np.uint16); return np.concatenate([(a&255).astype('u1'),(a>>8).astype('u1')])          # low bytes, then high bytes
def oct_(n):
    n=n/np.maximum(np.abs(n).sum(1,keepdims=True),1e-9); x,y=n[:,0].copy(),n[:,1].copy(); m=n[:,2]<0; a=(1-abs(y))*np.where(x>=0,1,-1); b=(1-abs(x))*np.where(y>=0,1,-1); x[m],y[m]=a[m],b[m]; return np.clip(np.round((np.stack([x,y],1)*.5+.5)*254),0,254).astype('u1')
LM=3.0; enc=lambda l:np.clip(np.round(np.sqrt(np.maximum(l,0)/LM)*255),0,255).astype('u1')
def mesh(name,P,N,K,L,T):
    lo=P.min(0); sc=np.maximum((P.max(0)-lo),1e-6); q=np.round((P-lo)/sc*65535).astype(np.int64); d=np.diff(q,axis=0,prepend=0)%65536; d=((d+32768)%65536-32768); z=np.where(d<0,-2*d-1,2*d)
    put(name+'.p',planar16(z.T.ravel()),'u1'); o=oct_(N); put(name+'.a',np.concatenate([o[:,0],o[:,1],K.astype('u1'),L]),'u1')
    t=T.ravel(); hw=np.concatenate([[0],np.maximum.accumulate(t)[:-1]+1]); put(name+'.i',planar16(hw-t),'u1'); return dict(n=len(P),t=len(T)*3,lo=np.round(lo,4).tolist(),s=np.round(sc,4).tolist())
# light per vertex
W,H=482,334
if LT:
    out,ref,W,H=LT; o=0; SL={};GL={};LG=None;QL=None
    for k,i,n in ref:
        a=out[o:o+n]; o+=n
        if k=='s': SL[i]=a
        elif k=='g': GL.setdefault(i,[]).append(a)
        elif k=='l': LG=a.reshape(H,W)
        else: QL=a
    S0=float(np.percentile(np.concatenate(list(SL.values())),92)); print('white level',S0)
    # cells inside a machine, wall or pallet are black: they take the light of the free cells around them
    lg=LG/S0
    def around(a,fn,r): p=np.pad(a,r,mode='edge'); return fn([p[r+dy:r+dy+H,r+dx:r+dx+W] for dy in range(-r,r+1) for dx in range(-r,r+1)],0)
    ok=lg>.45*around(lg,np.max,4)
    for _ in range(12):
        n=around(ok.astype(float),np.sum,1); v=around(np.where(ok,lg,0),np.sum,1); new=~ok&(n>0); lg=np.where(new,v/np.maximum(n,1),lg); ok|=new
    # corners hidden inside another part: the light of their neighbours
    def heal(a,T):
        a=a.copy()
        for _ in range(3):
            dark=a<.06*S0
            if not dark.any(): break
            n=np.zeros(len(a)); v=np.zeros(len(a))
            for p,q in((0,1),(1,2),(2,0),(1,0),(2,1),(0,2)): w=~dark[T[:,q]]; np.add.at(n,T[w,p],1); np.add.at(v,T[w,p],a[T[w,q]])
            h=dark&(n>0); a[h]=.75*v[h]/n[h]
        return a
    SL={i:heal(a,g['S'][i]['T']) for i,a in SL.items()}; GL={i:[heal(a,g['grp'][i]['T']) for a in L] for i,L in GL.items()}
    look=lambda x,y:lg[np.clip(((y+50)*2).astype(int),0,H-1),np.clip(((x+24)*2).astype(int),0,W-1)]
    # grooves and strips between panels stay dark lines, not black ones
    SL={i:np.maximum(a,(.12+.33*np.isin(g['S'][i]['K'],[k for k,m in enumerate(g['MATS']) if m['n'] in('seam','cap')]))*S0*look(g['S'][i]['P'][:,0],g['S'][i]['P'][:,1])) for i,a in SL.items()}
else: lg=np.ones((H,W)); S0=1; look=lambda x,y:np.ones(len(np.atleast_1d(x)))
put('lmap',enc(lg),'u1')
st=[]
for i,q in enumerate(g['S']): m=mesh('s%d'%i,q['P'],q['N'],q['K'],enc(SL[i]/S0) if LT else enc(np.ones(len(q['P']))),q['T']); m['small']=int(q['key']>=100); st.append(m)
gr=[]
for i,q in enumerate(g['grp']):
    sh=np.ones(len(q['P']))
    if LT and i in GL:
        M=[m for m,o in zip(q['M'],q['own']) if o==-1]; M=M[len(M)//6::max(1,len(M)//3)][:3]; sh=np.mean([a/S0/max(.12,float(look(np.array([m[0,3]]),np.array([m[1,3]]))[0])) for a,m in zip(GL[i],M)],0); sh=np.clip(sh,.05,2.2)
    else: sh=.45+.55*np.maximum(0,q['N'][:,2])
    m=mesh('g%d'%i,q['P'],q['N'],q['K'],enc(sh),q['T']); size=float(np.linalg.norm(np.ptp(q['P'],axis=0))); m.update(name=q['n'],c=len(q['M']),size=round(size,2)); put('g%d.m'%i,q['M'][:,:3].reshape(-1,12),'f4'); put('g%d.o'%i,q['own'],'i4'); gr.append(m)
# goods on belts, fans, belts, steam
mv=g['mv']; put('mv.m',np.array([m[2] for m in mv]),'f4'); put('mv.d',np.array([[*m[3],m[4]] for m in mv]),'f4'); put('mv.l',np.array([[m[5],m[6],m[0],m[1]] for m in mv]),'f4')
put('fan',np.array([np.r_[np.array(M)[:3].ravel(),r] for M,r in g['FAN']]),'f4'); put('belt',np.array([np.r_[np.array(M)[:3].ravel(),L,w,0 if mt=='blue' else 1] for M,L,w,mt in g['BELT']]),'f4')
fi={'f_plume%d'%i:i for i in range(5)}; fi.update({'f_haze%d'%i:5+i for i in range(3)}); put('fog',np.array([[x,y,z,w,h,a,fi[n]] for n,x,y,z,w,h,a in g['FOG']]),'f4')
# people
P,N=VT['P'],VT['N']; put('vat.p',np.round(P*10000),'i2'); put('vat.n',np.round(N*127),'i1'); put('vat.t',VT['tris'],'u2'); put('vat.s',VT['slot'],'u1')
pp=g['ppl']; put('ppl',np.array([[p['x'],p['y'],p['rz'],p['s'],p['c'],p['ph'],p['still'],0] for p in pp]),'f4'); put('ppl.m',np.array([p['m']+[0] for p in pp]),'u1')
rt=[[i,p['r']] for i,p in enumerate(pp) if p['r']]
# signs atlas and quads (marks lying on the floor are in the floor picture)
names=sorted(g['QQ']); im={n:Image.open(f'w/s/{n}.png').convert('RGBA') for n in names}; sz={}
for n in names: w,h=im[n].size; k=(200 if n[0]=='a' else 420 if n[0]=='b' else 150 if n[:2]=='d_' and 'doodle' not in n else 300 if 'doodle' in n else 230)/max(w,h); sz[n]=(round(w*k),round(h*k))
AW=2048; x=y=rowh=0; at={}
for n in sorted(names,key=lambda n:-sz[n][1]):
    w,h=sz[n]
    if x+w+4>AW: x=0; y+=rowh+4; rowh=0
    at[n]=(x,y); x+=w+4; rowh=max(rowh,h)
AH=1024 if y+rowh<=1024 else 2048; print('atlas',y+rowh); A=Image.new('RGBA',(AW,AH))
for n in names:
    q=np.asarray(im[n].resize(sz[n],3)).copy(); a=q[...,3:]>8
    if n[0]!='d': q[...,3]=255
    A.paste(Image.fromarray(q),at[n])
A.save(f'{OUT}/signs.webp',quality=82,method=6); QP=[];QU=[];QN=[];Lq=[];j=0
for k,L in g['QQ'].items():
    for f in L:
        f=np.array(f); l=float(QL[j])/S0 if LT else 1; j+=1; nn=np.cross(f[1]-f[0],f[3]-f[0]); nn/=max(1e-9,np.linalg.norm(nn))
        if k[0]=='d' and abs(nn[2])>.7 and f[:,2].max()<.06: continue
        x,y=at[k]; w,h=sz[k]; u0,u1,v0,v1=(x+.5)/AW,(x+w-.5)/AW,(y+.5)/AH,(y+h-.5)/AH; QP.append(f+nn*.006); QU.append([[u0,v1],[u1,v1],[u1,v0],[u0,v0]]); Lq.append([l]*4)
put('q.p',np.array(QP),'f4'); put('q.u',np.round(np.array(QU)*65535),'u2'); put('q.l',enc(np.array(Lq)),'u1'); print('signs',len(QP))
fw,fh=256,384; F=Image.new('L',(fw*4,fh*2))
for n,i in fi.items(): F.paste(Image.open(f'w/s/{n}.png').convert('RGBA').split()[3].resize((fw-8,fh-8),3),(i%4*fw+4,i//4*fh+4))
F.convert('RGB').save(f'{OUT}/steam.webp',quality=70,method=6)
ROOMS=[[n.replace('\n',' ').strip(),*[round(float(v),2) for v in r]] for n,*r in g['RM']]
cn={}; RN=[]
for n,*r in ROOMS: cn[n]=cn.get(n,0)+1; RN.append([n if sum(q[0]==n for q in ROOMS)==1 else f'{n} ({cn[n]})',*r])
H_=dict(v=1,mats=g['MATS'],static=st,groups=gr,routes=rt,vat=dict(frames=len(P),verts=P.shape[1],clips=[[c,*VT['meta'][c]] for c in g['cid']]),movers=len(mv),people=len(pp),lmap=[W,H,LM],rz=g['RZ'],rooms=RN,views=views)
h=json.dumps(H_,separators=(',',':')).encode(); h+=b' '*(-(len(h)+8)%4); raw=b'LAY1'+np.uint32(len(h)).tobytes()+h+b''.join(buf); open(f'{OUT}/layout.bin','wb').write(raw); open(f'{OUT}/layout.bin.gz','wb').write(gzip.compress(raw,9)); print('raw',len(raw)/1e6,'gz',os.path.getsize(f'{OUT}/layout.bin.gz')/1e6)
# floor picture
fs=[f'w/fl{i}.png' for i in range(4)]
if all(map(os.path.exists,fs)) and 'nofloor' not in sys.argv:
    FW=6144; FH=round(FW*167/241); big=Image.new('RGB',(FW,FH))
    for i,f in enumerate(fs): a=max(0,i/4-.004); q=Image.open(f).convert('RGB'); c=round(FW*.004) if i else 0; big.paste(q.crop((c,0,q.width,q.height)),(round(FW*a)+c,0))
    big.save(f'{OUT}/floor.webp',quality=74,method=6); big.resize((3072,round(3072*FH/FW)),3).save(f'{OUT}/floor-m.webp',quality=72,method=6)
os.system(f'ls -la {OUT}')
