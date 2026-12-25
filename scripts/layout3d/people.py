# builds posed, clothed workers from the CC0 MakeHuman base mesh -> w/people.pkl
import numpy as np, json, gzip, pickle
D='assets/people/anny/data/mpfb2/'
V=[];F=[];G={};g=None
for l in open(D+'3dobjs/base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): g=l.split()[1]; G[g]=[]
    elif l.startswith('f '): f=[int(x.split('/')[0])-1 for x in l.split()[1:]]; G[g].append(f)
V0=np.array(V); FB=[f for f in G['body']]; NB=max(max(f) for f in FB)+1
def tgt(p,w):
    d=np.zeros_like(V0)
    for l in gzip.open(D+'targets/'+p+'.target.gz','rt'):
        q=l.split()
        if len(q)==4 and q[0].isdigit(): d[int(q[0])]=[float(x) for x in q[1:]]
    return d*w
def base(sex):
    v=V0+tgt(f'macrodetails/asian-{sex}-young',1)+tgt(f'macrodetails/universal-{sex}-young-averagemuscle-averageweight',1)
    return np.stack([v[:,0],-v[:,2],v[:,1]],1)*.1
rig=json.load(open(D+'rigs/standard/rig.game_engine.json')); rig=rig.get('bones',rig); wt=json.load(open(D+'rigs/standard/weights.game_engine.json'))['weights']
BN=list(rig); W=np.zeros((len(V0),len(BN)))
for i,b in enumerate(BN):
    for k,w in wt.get(b,[]): W[k,i]=w
W[:NB][W[:NB].sum(1)==0,BN.index('spine_03')]=1; W/=np.maximum(W.sum(1,keepdims=True),1e-9); DOM=W.argmax(1)
def rot(ax,a):
    a=np.radians(a); ax=np.array(ax,float); ax/=np.linalg.norm(ax); K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
def joint(v,c):
    ix=sorted({i for f in G[c] for i in f}); return v[ix].mean(0)
def pose(v,P):
    """P: bone -> [(axis,deg)..] in body axes (x left, -y forward, z up)"""
    T={}; AB={}
    J=lambda n:joint(v,'joint-'+n)
    for s,sg,f,e,out,inn in P['ARM']:
        a0,a1,a2=J(s+'-shoulder'),J(s+'-elbow'),J(s+'-hand'); U=rot(X,-f)@rot(Y,-sg*out)@align(a1-a0); Lw=rot(Z,-sg*inn)@rot(X,-(f+e))@align(a2-a1); AB['upperarm_'+s]=U; AB['lowerarm_'+s]=U.T@Lw
    for s,th,kn in P['LEG']:
        a0,a1,a2=J(s+'-upper-leg'),J(s+'-knee'),J(s+'-ankle'); sg=1 if s=='l' else -1; U=rot(X,-th)@rot(Y,-sg*3)@align(a1-a0); Lw=rot(X,-th+kn)@align(a2-a1); AB['thigh_'+s]=U; AB['calf_'+s]=U.T@Lw; AB['foot_'+s]=Lw.T@rot(X,(-th+kn)*.45 if abs(-th+kn)<60 else -th+kn)
    def tr(b):
        if b in T: return T[b]
        p=rig[b].get('parent') or None; Rp,tp=tr(p) if p in rig else(np.eye(3),np.zeros(3)); h=rig[b]['head']; hd=joint(v,h['cube_name']) if h.get('cube_name') in G else np.array(h['default_position'])
        R=np.eye(3)
        for ax,a in P.get(b,[]): R=rot(ax,a)@R
        if b in AB: R=AB[b]
        T[b]=(Rp@R,Rp@(hd-R@hd)+tp); return T[b]
    M=[tr(b) for b in BN]; o=np.zeros((NB,3))
    for i,(R,t) in enumerate(M):
        w=W[:NB,i:i+1]; k=w[:,0]>0; o[k]+=w[k]*(v[:NB][k]@R.T+t)
    return o,T
X,Y,Z=(1,0,0),(0,1,0),(0,0,1)
def arms(fl,fr,el,er,out=7,inn=0):
    d={'ARM':(('l',1,fl,el,out,inn),('r',-1,fr,er,out,inn))}
    for s,sg in(('l',1),('r',-1)):
        for q in('index','middle','ring','pinky'): d[q+'_01_'+s]=[(Y,sg*24)]; d[q+'_02_'+s]=[(Y,sg*30)]
    return d
def legs(l,r,kl=0,kr=0): return {'LEG':(('l',l,kl),('r',r,kr))}
ST=legs(1,-1,1,3)
PO=dict(stand={**arms(4,8,14,22),**ST},
 work={**arms(22,18,60,66,8,16),**ST,'neck_01':[(X,18)],'head':[(X,14)],'spine_02':[(X,7)]},
 reach={**arms(46,34,18,36,8,10),**ST,'neck_01':[(X,14)],'head':[(X,12)],'spine_01':[(X,14)],'spine_02':[(X,10)]},
 walk={**arms(-22,24,18,30),**legs(24,-18,6,26),'spine_03':[(Z,6)]},
 push={**arms(34,34,42,42,6,4),**legs(26,-22,14,18),'spine_01':[(X,10)],'spine_02':[(X,6)],'neck_01':[(X,-8)]},
 write={**arms(18,24,84,80,8,38),**ST,'neck_01':[(X,22)],'head':[(X,12)]},
 panel={**arms(4,58,14,40,6,4),**ST,'head':[(X,6)]},
 carry={**arms(24,24,64,64,10,8),'spine_01':[(X,-4)],**legs(12,-10,4,14)},
 mop={**arms(24,44,60,44,8,28),'spine_01':[(X,14)],'neck_01':[(X,16)],**legs(16,-12,10,8)},
 sit={**arms(28,30,52,54,8,14),**legs(86,84,84,82),'head':[(X,8)],'neck_01':[(X,8)]},
 squat={**arms(58,44,14,34,8,8),**legs(100,64,125,128),'spine_01':[(X,24)],'spine_02':[(X,10)],'neck_01':[(X,6)]},
 talk={**arms(12,30,64,82,8,28),**ST,'head':[(Z,18)]},
 point={**arms(4,84,16,8,8,0),**ST,'head':[(Z,-12)]})
def align(d,t=(0,0,-1)):
    d=d/np.linalg.norm(d); t=np.array(t,float); c=np.cross(d,t); s_=np.linalg.norm(c); return np.eye(3) if s_<1e-6 else rot(c,np.degrees(np.arctan2(s_,d@t)))
E_=set()
for f in FB:
    for a,b in zip(f,f[1:]+f[:1]): E_.add((min(a,b),max(a,b)))
E_=np.array(sorted(E_)); deg=np.bincount(E_.ravel(),minlength=NB)[:,None]
def smooth(v,mask,n):
    v=v.copy()
    for _ in range(n):
        s=np.zeros_like(v); np.add.at(s,E_[:,0],v[E_[:,1]]); np.add.at(s,E_[:,1],v[E_[:,0]]); v[mask]=(v*.4+.6*s/np.maximum(deg,1))[mask]
    return v
TR=np.array([[f[0],f[i],f[i+1]] for f in FB for i in range(1,len(f)-1)])
def norms(v):
    n=np.cross(v[TR[:,1]]-v[TR[:,0]],v[TR[:,2]]-v[TR[:,0]]); o=np.zeros_like(v); [np.add.at(o,TR[:,k],n) for k in range(3)]; return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-12)
nm=lambda *k:np.isin(DOM[:NB],[i for i,b in enumerate(BN) if any(b.startswith(q) for q in k)])
ARM=nm('upperarm','lowerarm','clavicle'); HAND=nm('hand','index','middle','ring','pinky','thumb'); LEG=nm('thigh','calf','pelvis','Root'); FOOT=nm('foot','ball'); TOR=nm('spine'); HEAD=nm('head','neck')
def person(sex,ps,hood=True):
    r=base(sex); z0=r[:NB,2].min(); H=r[:NB,2].max()-z0; bz=(r[:NB,2]-z0)/H; by=r[:NB,1]; bx=r[:NB,0]
    kz=(joint(r,'joint-l-knee')[2]-z0)/H; BOOT=(LEG|FOOT)&(bz<kz*.86)
    eye=joint(r,'joint-l-eye'); ez=(eye[2]-z0)/H; ey=eye[1]
    v,T=pose(r,PO[ps]); cloth=ARM|TOR|(LEG&~BOOT); v=smooth(v,ARM|TOR,16); v=smooth(v,cloth,8); v=smooth(v,BOOT,16); v=smooth(v,HEAD&(bz>ez+.035)|HEAD&(by>ey+.075),4)
    n=norms(v); rs=np.random.RandomState(3); w=np.zeros(NB)
    for _ in range(14): k=rs.normal(size=3)*np.array([30,30,55]); w+=np.sin(r[:NB]@k+rs.rand()*6.3)
    w/=14**.5; off=np.zeros(NB); off[ARM]=.022; off[TOR]=.028; off[LEG]=.016; off[BOOT]=.015; off[HAND]=.002; v2=v+n*(off+np.where(cloth,.0065*w,0))[:,None]
    # head parts
    fr=by<ey+.055; face=HEAD&fr&(bz>ez-.085)&(bz<ez+.026)&(abs(bx)<.062); mask=face&(bz<ez-.012)
    cap=HEAD&~face; v2[cap]+=n[cap]*(.012 if hood else .009); v2[mask]+=n[mask]*.007
    lab=np.full(NB,0); lab[ARM|TOR]=1; lab[LEG]=2; lab[BOOT]=3; lab[HAND]=4; lab[cap]=5; lab[face]=0; lab[mask]=6
    if not hood: nk=HEAD&~face&((bz<ez-.03)); lab[nk]=0; v2[nk]-=n[nk]*.009
    fl=np.array([np.bincount(lab[f]).argmax() for f in FB])
    # coat skirt: loft from hip to above the knee following the legs
    sk=None
    if ps not in('sit','squat'):
        R,t=T['pelvis']; hz=(joint(r,'joint-pelvis')[2]); L=[]; lz=np.linspace(hz+.10,(kz*H+z0)+.10,9); m=(LEG|TOR)
        for i,zz in enumerate(lz):
            q=v2[m&(abs(v2[:,2]-(zz+t[2]*0))<.03)]; c=(q.min(0)+q.max(0))/2; a=(q.max(0)-q.min(0))/2+.006+.016*i/8; L.append((c[0],c[1],zz,a[0],a[1]))
        L=np.array(L); L[1:,3:]=np.maximum.accumulate(L[1:,3:],0); N=40; pv=[]
        for i,(cx,cy,zz,a,b) in enumerate(L):
            for k in range(N): th=k*2*np.pi/N; rr=1+.022*i/8*np.sin(7*th+1)+.014*i/8*np.sin(11*th); c_,s_=np.cos(th),np.sin(th); pv.append((cx+a*rr*np.sign(c_)*abs(c_)**.86,cy+b*rr*np.sign(s_)*abs(s_)**.86,zz))
        sk=(np.array(pv),[(i*N+k,(i+1)*N+k,(i+1)*N+(k+1)%N,i*N+(k+1)%N) for i in range(8) for k in range(N)])
    g_=v2[:,2].min(); v2[:,2]-=g_
    if sk: sk[0][:,2]-=g_
    hands=[v2[HAND&(np.sign(bx)==s)].mean(0) for s in(1,-1)]
    ft=[v2[BOOT&(np.sign(bx)==s)&(bz<.052)] for s in(1,-1)]
    tor=v2[TOR|nm('pelvis','Root')]
    return dict(tor=tor.astype('f4'),feet=[f.astype('f4') for f in ft],v=v2.astype('f4'),lab=fl,skirt=sk,hands=hands)
if __name__=='__main__':
    O={}
    for s in('male','female'):
        for p in PO:
            for h in((True,) if p not in('sit','talk','stand','walk') else(True,False)): O[(s,p,h)]=person(s,p,h); print(s,p,h,O[(s,p,h)]['v'].max(0).round(2),np.round(O[(s,p,h)]['hands'],2).tolist())
    pickle.dump(dict(F=[tuple(f) for f in FB],P=O),open('w/people.pkl','wb'))
