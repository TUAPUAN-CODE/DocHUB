# d.pkl + vat.pkl -> geo.pkl : static mesh, instanced groups, movers, people with their walking routes, bake points
import pickle,numpy as np,math,collections,json
D=pickle.load(open('w/d.pkl','rb')); VT=pickle.load(open('w/vat.pkl','rb')); rs=np.random.RandomState(7)
LOD,COL=D['LOD'],D['COL']; X0,Y0,CS=-9.,-34.,.1
def lin(h): c=np.array([int(h[i:i+2],16)/255 for i in(0,2,4)]); return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
MATS=[]; MI={}
def mid(n,col=None):
    if n not in MI:
        q=COL.get(n,('9A9C9C',.6,0,0)) if col is None else (col,.6,0,0); c=lin(q[0]) if isinstance(q[0],str) else np.array(q[0]); MI[n]=len(MATS); MATS.append(dict(n=n,c=[round(float(x),4) for x in c],r=round(q[1],2),m=round(q[2],2),e=round(q[3],2)))
    return MI[n]
def island(nv,T):                                  # connected pieces of a triangle soup
    p=np.arange(nv)
    def f(i):
        while p[i]!=i: p[i]=p[p[i]]; i=p[i]
        return i
    for a,b,c in T.tolist(): r=f(a); p[f(b)]=r; p[f(c)]=r
    return np.array([f(i) for i in range(nv)])
def tris(V,F): return np.array([(f[0],f[i],f[i+1]) for f in F for i in range(1,len(f)-1)],int).reshape(-1,3)
def corner(parts):
    """parts: (mat, V, F, S) -> deduplicated verts (pos, normal, mat) and triangles"""
    P=[];N=[];K=[];T=[];C=[];b=0
    for mt,V,F,S in parts:
        V=np.asarray(V,float); fl=[f for f,s in zip(F,S) if not s]; sm=[f for f,s in zip(F,S) if s]
        for fs,s in((fl,0),(sm,1)):
            if not fs: continue
            t=tris(V,fs); q=V[t]; n=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]); a=np.linalg.norm(n,axis=1); ok=a>1e-8; t,q,n,a=t[ok],q[ok],n[ok],a[ok]
            if not len(t): continue
            if s:
                _,inv=np.unique(np.round(V*4000).astype(np.int64),axis=0,return_inverse=True); inv=inv.ravel(); A=np.zeros((inv.max()+1,3)); [np.add.at(A,inv[t[:,k]],n) for k in range(3)]; nn=A[inv[t]]; nn/=np.maximum(np.linalg.norm(nn,axis=2,keepdims=True),1e-12)
                un=n/a[:,None]; bad=(nn*un[:,None]).sum(2)<.35; nn[bad]=np.repeat(un[:,None],3,1)[bad]
            else: nn=np.repeat((n/a[:,None])[:,None],3,1)
            P.append(q.reshape(-1,3)); N.append(nn.reshape(-1,3)); K.append(np.full(len(q)*3,mt)); C.append(np.repeat(q.mean(1),3,0))
    P,N,K,C=map(np.concatenate,(P,N,K,C)); key=np.concatenate([np.round(P*2000),np.round(N*60),K[:,None]],1).astype(np.int64); _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel()
    c=np.zeros((len(ix),3)); np.add.at(c,inv,C); c/=np.bincount(inv)[:,None]
    # vertices in first-use order: compresses far better
    T=inv.reshape(-1,3); o=np.full(len(ix),-1); fl=T.ravel(); _,fi=np.unique(fl,return_index=True); od=fl[np.sort(fi)]; o[od]=np.arange(len(od)); T=o[T]
    return dict(P=P[ix][od],N=N[ix][od],K=K[ix][od],C=c[od],T=T)
def xf(M,V): return np.asarray(V)@M[:3,:3].T+M[:3,3]
def box(mt,x0,y0,z0,x1,y1,z1): return (mid(mt),[(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],[0]*6)
def cyl(mt,x,y,z0,z1,r0,r1,n,cap=True): v=[(x+r*math.cos(k*math.tau/n),y+r*math.sin(k*math.tau/n),z) for z,r in((z0,r0),(z1,r1)) for k in range(n)]; return (mid(mt),v,[(k,(k+1)%n,n+(k+1)%n,n+k) for k in range(n)]+([tuple(range(n,2*n))] if cap else []),[1]*n+[0]*cap)
SP={'prcan':[box('can',-.57,-.47,.14,.57,.43,.52)]+[cyl('can',-.52+i*.115,-.42+j*.115,.53,.645,.052,.052,5) for i in range(10) for j in range(8)],
    'prcone':[box('cone',-.17,-.17,0,.17,.17,.025),cyl('cone',0,0,.025,.2,.125,.098,8,False),cyl('paperw',0,0,.2,.32,.0985,.076,8,False),cyl('cone',0,0,.32,.6,.076,.03,8)]}
# scanned props: drop crumbs, reduce their colours to a shared palette
allc=[];pp={}
for n,(V,T,C) in D['props'].items():
    if len(T)>160:
        r=island(len(V),T)[T[:,0]]; ids=np.unique(r); sz={i:np.linalg.norm(np.ptp(V[T[r==i].ravel()],axis=0)) for i in ids}; keep=[];k=0
        for i in sorted(ids,key=lambda i:-sz[i]):
            m=(r==i).sum()
            if k and (k+m>420 or sz[i]<.03): continue
            keep.append(i); k+=m
        s=np.isin(r,keep); T,C=T[s],C[s]
        cell=np.linalg.norm(np.ptp(V,axis=0))/40
        while len(T)>330:                          # weld to a coarser grid until light enough
            g=np.round(V/cell).astype(np.int64); _,fi,inv=np.unique(g,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); W=np.zeros((len(fi),3)); np.add.at(W,inv,V); W/=np.bincount(inv)[:,None]; t=inv[T]; ok=(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2]); t,c=t[ok],C[ok]; _,u=np.unique(np.sort(t,1),axis=0,return_index=True); cell*=1.12
            if len(u)<=330: V,T,C=W,t[u],c[u]
            elif cell>1: break
    pp[n]=(V,T,C); allc.append(C)
A=np.concatenate(allc); s=np.sqrt(np.clip(A,0,1)); cen=s[rs.choice(len(s),64,False)]
for _ in range(20): a=((s[:,None]-cen[None])**2).sum(2).argmin(1); cen=np.array([s[a==i].mean(0) if (a==i).any() else cen[i] for i in range(len(cen))])
def pal_(C): return ((np.sqrt(np.clip(C,0,1))[:,None]-cen[None])**2).sum(2).argmin(1)
PRP={}
for n,(V,T,C) in pp.items():
    a=pal_(C); PRP[n]=[(mid('prop%02d'%i,tuple(cen[i]**2)),V,[tuple(t) for t in T[a==i]],[0]*int((a==i).sum())) for i in np.unique(a)]
def parts(n):
    if n[0]=='~': return PRP[n[1:]]
    if n in SP: return SP[n]
    k,(V,F,S)=LOD[n]; return [(mid(k.split('.')[0]),V,F,S)]
# instances with the same placement become one group
by=collections.OrderedDict(); done=set()
for n,M,a in D['inst']:
    if 'can' in n and n.startswith('prcan') and n!='prcan': pass
    by.setdefault(n,[]).append((np.array(M),a))
G={}
for n,L in by.items():
    if LOD.get(n,(0,))[0] in('film','glass','win','waterj','tyre','ctA','ctB') and n[0]!='~' : pass
    k=(len(L),tuple(np.round(L[0][0][:3,3],3)),tuple(np.round(L[-1][0][:3,3],3)),tuple(a for _,a in L)); G.setdefault(k,[]).append((n,L))
sta=[];grp=[]
FL={'floor','fgrey','asph','ftile','ground','slab','line','ctA','ctB','tyre','plate','waterj','baseplate'}
for k,q in G.items():
    n0,L0=q[0]; I0=np.linalg.inv(L0[0][0]); ps=[]
    for n,L in q:
        rel=I0@L[0][0]
        for mt,V,F,S in parts(n): ps.append((mt,xf(rel,V) if len(V) else V,F,S))
    nt=sum(len(f)-2 for p in ps for f in p[2])
    if not nt: continue
    if L0[0][1]>=0 or (len(L0)>3 and nt*len(L0)>1500): grp.append(dict(n=n0,parts=ps,M=np.array([m for m,_ in L0]),own=np.array([a for _,a in L0])))
    else:
        for M,_ in L0: sta+=[(mt,xf(M,V),F,S) for mt,V,F,S in ps]
print('static parts',len(sta),'groups',len(grp))
# flat floor faces are in the floor picture: leave them out
bas={MI[k] for k in FL if k in MI}; s2=[]
for mt,V,F,S in sta:
    if mt in bas: continue
    s2.append((mt,V,F,S))
ID=np.eye(4)
def T3(x,y,rz,z=0,s=1): c,s_=math.cos(rz)*s,math.sin(rz)*s; return np.array([[c,-s_,0,x],[s_,c,0,y],[0,0,s,z],[0,0,0,1]])
lp=lambda d:[(mid(k),V,F,S) for k,(V,F,S) in d.items()]
PE=D['PEOPLE']; ct=[i for i,p in enumerate(PE) if p.get('cart')]
if ct: M=[]; [M.append(T3(PE[i]['x']+.98*math.sin(PE[i]['rz']),PE[i]['y']-.98*math.cos(PE[i]['rz']),0)) for i in ct]; grp.append(dict(n='cart',parts=lp(D['cart']),M=np.array(M),own=np.array(ct)))
# belts keep their side strips
for M,L,w,mt in D['BELT']:
    if mt=='blue': s2+=[(m,xf(np.array(M),V),F,S) for s in(-1,1) for m,V,F,S in[box('belt_g',0,min(s*(w/2-.03),s*w/2),.012,L,max(s*(w/2-.03),s*w/2),.05)]]
# pallets in the big store (outer shell only)
def shell(k):
    P=[box('wood',-.6,-.5,.02,.6,.5,.15)]
    for z in range(k):
        for a in(-1,1):
            for b in(-1,1): x0,x1=sorted((a*.01,a*.59)); y0,y1=sorted((b*.01,b*.49)); m,V,F,S=box(('cart1','cart2')[(z*3+a+b*2+k)%3==0],x0,y0,.15+z*.29,x1,y1,.43+z*.29); P.append((m,V,[F[3] if a>0 else F[5],F[4] if b>0 else F[2]]+([F[1]] if z==k-1 else []),[0]*(3 if z==k-1 else 2)))
    z=.153+k*.29; P.append((mid('tape'),[(-.59,-.275,z),(.59,-.275,z),(.59,-.225,z),(-.59,-.225,z),(-.59,.225,z),(.59,.225,z),(.59,.275,z),(-.59,.275,z)],[(0,1,2,3),(4,5,6,7)],[0,0])); return P
for k in sorted({n for *_,n in D['PALI']}): grp.append(dict(n='store%d'%k,parts=shell(k),M=np.array([T3(x,y,0) for x,y,n in D['PALI'] if n==k]),own=np.array([-1 for x,y,n in D['PALI'] if n==k])))
# trucks: four at the docks, the rest drive round the factory
dock=[t for t in D['TRUCK'][:4]]; RZ=D['RZ']; TR=[]
for c in('white','red','blue'):
    q=[t for t in dock if t[3]==c]; nd={'white':3,'red':1,'blue':2}[c]; M=[T3(t[0],t[1],t[2],RZ) for t in q]+[T3(0,0,0,RZ)]*nd; own=[-1]*len(q)+[-2-len(TR)-i for i in range(nd)]; TR+=[c]*nd; grp.append(dict(n='truck_'+c,parts=lp(D['trk'][c]),M=np.array(M),own=np.array(own)))
print('trucks',TR)
# tiles x (big / small) so that far or hidden parts cost nothing
NXT,NYT=6,4; bk=collections.defaultdict(list)
for mt,V,F,Sm in s2:
    V=np.asarray(V,float); T1=np.array([(f[0],f[1],f[2]) for f in F]); 
    if not len(T1): continue
    # faces with more than 3 corners stay whole: union over all their corners
    p=list(range(len(V)))
    def fd(i):
        while p[i]!=i: p[i]=p[p[i]]; i=p[i]
        return i
    for f in F:
        a=fd(f[0])
        for q in f[1:]:
            b=fd(q)
            if b!=a: p[b]=a
    rt_=np.array([fd(i) for i in range(len(V))]); lo=np.full((len(V),3),1e9); hi=-lo; np.minimum.at(lo,rt_,V); np.maximum.at(hi,rt_,V); fr_=rt_[[f[0] for f in F]]; dg=np.linalg.norm(hi-lo,axis=1)[fr_]; ce=((hi+lo)/2)[fr_]
    tx=np.clip(((ce[:,0]+24)/241*NXT).astype(int),0,NXT-1); ty=np.clip(((ce[:,1]+50)/167*NYT).astype(int),0,NYT-1); key=(dg<.62).astype(int)*100+tx*10+ty
    for k in np.unique(key): ix=np.nonzero(key==k)[0]; bk[int(k)].append((mt,V,[F[i] for i in ix],[Sm[i] for i in ix]))
S=[dict(key=k,**corner(bk[k])) for k in sorted(bk)]; print('static',sum(len(q['P']) for q in S),'verts',sum(len(q['T']) for q in S),'tris; small',sum(len(q['T']) for q in S if q['key']>=100),'max verts',max(len(q['P']) for q in S))
for g in grp: g.update(corner(g.pop('parts')))
print('groups tris',sum(len(g['T'])*len(g['M']) for g in grp),'unique',sum(len(g['T']) for g in grp)); print(sorted(((len(g['T'])*len(g['M']),g['n'],len(g['M'])) for g in grp),reverse=True)[:14])
c=np.bincount(np.concatenate([q['K'][q['T'][:,0]] for q in S])); print('static by mat',[(MATS[i]['n'],int(c[i])) for i in np.argsort(-c)[:22]])
# ---- moving goods: unit shapes, one instance each
mv=[];MV=D['MV']; i=0; cenr={}
for a,m in enumerate(MV):
    if m[7] is not None: cenr.setdefault(m[7],[]).append(a)
ctr={}
for k,ix in cenr.items():
    per=16 if k!=(0,0) else 20
    for j in range(0,len(ix),per):
        q=ix[j:j+per]; c=np.mean([np.array(MV[a][2])[:2,3] for a in q],0); ctr.update({a:c for a in q})
SH={'box':0,'cyl':1,'lump':2,'fish':3}
for a,(kd,mt,M,d,s0,L,v,rot) in enumerate(MV):
    M=np.array(M); c=ctr.get(a); mv.append((SH[kd],mid(mt),M[:3].ravel(),(c[0],c[1],0) if c is not None else tuple(np.array(d)*1.),0 if c is not None else s0,L if c is None else 0,v if c is None else v/1.))
for M,L in D['CUPS']:
    M=np.array(M); q=.35
    while q<L-.2:
        for j in range(4):
            Z=M@np.array([[.085,0,0,q],[0,.085,0,-.33+j*.22],[0,0,.1,1.02],[0,0,0,1]]); mv.append((4,mid('white'),Z[:3].ravel(),tuple(M[:3,0]),q-.2,L-.4,.18))
        q+=.3
print('movers',len(mv))
# ---- routes for the walkers through free floor
occ=np.asarray(D['occ']).copy(); NX,NY=occ.shape; cl=lambda x,y:(int((x-X0)/CS),int((y-Y0)/CS))
rooms=[r[1:] for r in D['RM']]; inroom=lambda x,y:next((r for r in rooms if r[0]<x<r[2] and r[1]<y<r[3]),None)
for x0,y0,x1,y1 in rooms:                                 # stay off the walls
    for a,b,c,d in((x0,y0,x0,y1),(x1,y0,x1,y1),(x0,y0,x1,y0),(x0,y1,x1,y1)): i,j=cl(a-.25,b-.25); k,l=cl(c+.25,d+.25); occ[max(0,i):k+1,max(0,j):l+1]=1
def clear(x,y,r): i,j=cl(x,y); q=int(r/CS); occ[max(0,i-q):i+q+1,max(0,j-q):j+q+1]=0
def rfree(x,y,r): i,j=cl(x,y); q=int(math.ceil(r/CS)); return i>=q and j>=q and i+q<NX and j+q<NY and not occ[i-q:i+q+1,j-q:j+q+1].any()
def block(P,r):
    for x,y in P: i,j=cl(x,y); q=int(r/CS); occ[max(0,i-q):i+q+1,max(0,j-q):j+q+1]=1
def lane(x,y,a,w,mx):                                    # free length ahead in direction a
    d=0
    while d<mx and rfree(x+math.sin(a)*(d+.25),y-math.cos(a)*(d+.25),w): d+=.25
    return d
def route(p,cart):
    x,y=p['x'],p['y']; w=.62 if cart else .34; R=.75 if cart else .32; clear(x,y,.5); cart and clear(x+math.sin(p['rz'])*1.05,y-math.cos(p['rz'])*1.05,.75); best=None
    for k in range(16):
        a=p['rz']+k*math.tau/16; f=lane(x,y,a,w,16); b=lane(x,y,a+math.pi,w,16); T=f+b
        if T<(4.5 if cart else 3): continue
        for sd in(1,-1):                               # way back runs beside it
            ox,oy=math.cos(a)*2*R*sd,math.sin(a)*2*R*sd; s=[-b+.25*i for i in range(int(T/.25)+1)]; ok=[rfree(x+math.sin(a)*q+ox,y-math.cos(a)*q+oy,w) for q in s]; run=bs=0;be=0
            for i,o in enumerate(ok+[0]):
                if o: run+=1
                else:
                    if run>be-bs: bs,be=i-run,i
                    run=0
            Ln=(be-bs-1)*.25
            if Ln<(4.5 if cart else 3): continue
            if best is None or Ln>best[0]: best=(Ln,a,s[bs],ox,oy,sd)
    if not best: return None
    Ln,a,s0,ox,oy,sd=best; u=np.array([math.sin(a),-math.cos(a)]); o=np.array([ox,oy]); p0=np.array([x,y])+u*(s0+R); p1=p0+u*max(.2,Ln-2*R); P=[p0,p1]
    c=(p1+o/2); P+=[c-o/2*math.cos(t)+u*R*math.sin(t) for t in np.linspace(0,math.pi,8)[1:-1]]; P+=[p1+o,p0+o]; c=p0+o/2; P+=[c+o/2*math.cos(t)-u*R*math.sin(t) for t in np.linspace(0,math.pi,8)[1:-1]]
    q=np.array(P); full=np.concatenate([q,q[:1]]); block([full[i]+(full[i+1]-full[i])*t for i in range(len(q)) for t in np.linspace(0,1,40)],w); return q
SLOT={'cloth':0}; ppl=[]; nr=0
hasc={a for g in grp for a in g['own'] if a>=0}
order=sorted(range(len(PE)),key=lambda i:PE[i]['ps'] not in('push','walk')); rt={}
for i in order:
    p=PE[i]
    if p['ps'] in('push','walk'): rt[i]=route(p,p['ps']=='push')
extra=[i for i in range(len(PE)) if PE[i]['ps'] in('stand','carry') and rs.rand()<.55]
for i in extra: 
    q=route(PE[i],False)
    if q is not None: rt[i]=q
cid=list(VT['meta'])
for i,p in enumerate(PE):
    f=p['f']; ps=p['ps']; r=rt.get(i)
    if r is not None and ps in('stand',): ps='walk'
    if r is None: ps={'walk':'talk'}.get(ps,ps)
    # slots: 0 face, 1 coat, 2 trousers, 3 boots, 4 gloves, 5 hood, 6 mask, 7 apron(-> coat front)
    face=f[6] if len(f)>6 and str(f[6]).startswith('skin') else 'skin1'; ppl.append(dict(x=p['x'],y=p['y'],rz=p['rz'],s=p['s'],c=cid.index(ps),still=int(ps in('push','carry') and r is None),m=[mid(face),mid(f[0]),mid(f[1]),mid(f[2]),mid(f[3] or face),mid(f[4]),mid(f[5] or face)],r=None if r is None else np.round(r,2).tolist(),ph=float(rs.rand())))
print('people',len(ppl),'on routes',sum(q['r'] is not None for q in ppl),'pushing',sum(q['r'] is not None and cid[q['c']]=='push' for q in ppl),'fits',PE[0]['f'])
# attachments relative to their person
for g in grp:
    for j,a in enumerate(g['own']):
        if a>=0: p=PE[a]; g['M'][j]=np.linalg.inv(T3(p['x'],p['y'],p['rz']))@g['M'][j]
        if a>=0 and ppl[a]['r'] is None: g['M'][j]=T3(PE[a]['x'],PE[a]['y'],PE[a]['rz'])@g['M'][j]; g['own'][j]=-1
print('mats',len(MATS)); assert len(MATS)<255
pickle.dump(dict(S=S,grp=grp,mv=mv,ppl=ppl,MATS=MATS,VT=VT,cid=cid,TR=TR,FAN=D['FAN'],BELT=D['BELT'],FOG=D['FOG'],QQ=D['QQ'],RM=D['RM'],RZ=RZ,occ=occ,PEN=[p['ps'] for p in PE]),open('w/geo.pkl','wb'))
