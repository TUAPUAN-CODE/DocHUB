# low-poly people: one topology, every pose and walk frame as a row of a vertex-animation texture
import sys,os,runpy,numpy as np,pickle,json
import bpy
os.makedirs('w',exist_ok=True)
g=runpy.run_path('people.py',run_name='lib'); PO,arms,legs,X,Y,Z=(g[k] for k in('PO','arms','legs','X','Y','Z')); person=g['person']; ST=g['ST']; FB=g['FB']
N=8
def walk(t,push=False,mv='walk'):
    a=2*np.pi*t; th=lambda q:25*np.sin(q)+3; kn=lambda q:6+44*max(0,np.cos(q))**1.5
    d={**(arms(34,34,42,42,6,4) if push else arms(-24*np.sin(a)+2,24*np.sin(a)+2,20+8*max(0,-np.sin(a)),20+8*max(0,np.sin(a)))),**legs(th(a),th(a+np.pi),kn(a),kn(a+np.pi)),'spine_03':[(Z,6*np.sin(a))]}
    if push: d.update({'spine_01':[(X,10)],'spine_02':[(X,6)],'neck_01':[(X,-8)]})
    return d
def work(t):
    a=2*np.pi*t; s,c=np.sin(a),np.cos(a); return {**arms(22+10*s,18+12*c,60-16*s,66-18*c,8+4*c,16),**ST,'neck_01':[(X,18+2*s)],'head':[(X,14),(Z,7*c)],'spine_02':[(X,7+2*s)]}
def reach(t):
    a=2*np.pi*t; s,c=np.sin(a),np.cos(a); return {**arms(46+16*s,34-16*s,18+12*c,36+12*s,8,10),**ST,'neck_01':[(X,14)],'head':[(X,12),(Z,8*s)],'spine_01':[(X,14+4*s)],'spine_02':[(X,10)]}
def mop(t):
    a=2*np.pi*t; s,c=np.sin(a),np.cos(a); return {**arms(24+9*s,44+12*s,60-6*s,44-10*s,8,28),'spine_01':[(X,14+3*s),(Z,9*c)],'neck_01':[(X,16)],**legs(16,-12,10,8)}
def talk(t):
    a=2*np.pi*t; s,c=np.sin(a),np.cos(a); return {**arms(12+4*s,30+14*s,64+8*c,82-16*c,8,28),**ST,'head':[(Z,18+8*c),(X,4*s)]}
def sway(p,k=1):
    def f(t):
        a=2*np.pi*t; s,c=np.sin(a),np.cos(a); d={**PO[p]}; A=[list(q) for q in d['ARM']]; A[1][2]+=5*k*s; A[1][3]+=7*k*c; A[0][3]+=4*k*s; d['ARM']=tuple(tuple(q) for q in A); d['head']=list(d.get('head',[]))+[(Z,9*k*c)]; return d
    return f
CL=dict(walk=(N,walk),push=(N,lambda t:walk(t,True)),work=(6,work),reach=(6,reach),mop=(6,mop),talk=(6,talk),stand=(4,sway('stand')),write=(4,sway('write',.8)),panel=(6,sway('panel',1.3)),carry=(4,sway('carry',.5)),sit=(4,sway('sit',.9)),squat=(4,sway('squat',.8)),point=(4,sway('point',.8)))
G_=person.__globals__; fr=[];meta={}
for n,(k,f) in CL.items():
    meta[n]=(len(fr),k)
    for i in range(k): G_['PO'][n+str(i)]=f(i/k); q=person('male',n+str(i)) if n not in('sit','squat') else None
    if n in('sit','squat'):
        for i in range(k): PO[n]=f(i/k); fr.append(person('male',n))
    else:
        for i in range(k): fr.append(person('male',n+str(i)))
# decimate the standing body and carry the choice of vertices to every frame
base=person('male','stand'); v0=base['v']; lab=base['lab']; F=[tuple(f) for f in FB]
me=bpy.data.meshes.new('p'); me.from_pydata(v0.tolist(),[],F)
for i in range(8): me.materials.append(bpy.data.materials.new(str(i)))
me.polygons.foreach_set('material_index',lab); o=bpy.data.objects.new('p',me); bpy.context.scene.collection.objects.link(o)
vg=o.vertex_groups.new(name='w'); hz=v0[:,2]; hands=np.unique([i for f,l in zip(F,lab) if l==4 for i in f]); vg.add([int(i) for i in hands],1,'REPLACE')
m=o.modifiers.new('d','DECIMATE'); m.ratio=.024; m.use_collapse_triangulate=True; m.delimit={'MATERIAL'} if hasattr(m,'delimit') and 0 else m.delimit
ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m2=ev.to_mesh(); V=np.array([v.co[:] for v in m2.vertices]); T=np.array([p.vertices[:] for p in m2.polygons]); ML=np.array([p.material_index for p in m2.polygons])
from mathutils.kdtree import KDTree
kd=KDTree(len(v0)); [kd.insert(p,i) for i,p in enumerate(v0.tolist())]; kd.balance(); near=np.array([kd.find(p)[1] for p in V.tolist()]); print('body tris',len(T),'verts',len(V))
# skirt: 9x40 lattice -> 4x10; vertices split per colour slot
sk=[i*40+k for i in(0,3,6,8) for k in range(0,40,5)]; nk=8; SF=[(i*nk+k,(i+1)*nk+k,(i+1)*nk+(k+1)%nk,i*nk+(k+1)%nk) for i in range(3) for k in range(nk)]
vid={};tris=[];src=[];slot=[]
def vv(kind,i,l):
    k=(kind,i,l)
    if k not in vid: vid[k]=len(src); src.append((kind,i)); slot.append(l)
    return vid[k]
for t,l in zip(T,ML): tris.append([vv(0,int(near[i]),int(l)) for i in t])
for a,b,c,d in SF: tris+=[[vv(1,sk[a],1),vv(1,sk[b],1),vv(1,sk[c],1)],[vv(1,sk[a],1),vv(1,sk[c],1),vv(1,sk[d],1)]]
tris=np.array(tris); P=[]
for q in fr:
    c=q['v'][np.abs(q['v'][:,2]-1.0)<.05].mean(0); P.append([q['v'][i] if k==0 else (q['skirt'][0][i] if q['skirt'] is not None else np.r_[c[:2],.9 if q['v'][:,2].max()>1.2 else .5]) for k,i in src])
P=np.array(P,'f4'); print('frames',P.shape,'tris',len(tris),P.min((0,1)),P.max((0,1)))
def nrm(p):
    n=np.cross(p[tris[:,1]]-p[tris[:,0]],p[tris[:,2]]-p[tris[:,0]]); o=np.zeros_like(p); key=np.round(p*2000).astype(int); _,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.ravel(); a=np.zeros((inv.max()+1,3)); [np.add.at(a,inv[tris[:,k]],n) for k in range(3)]; o=a[inv]; return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-9)
NM=np.array([nrm(p) for p in P]); pickle.dump(dict(P=P,N=NM.astype('f4'),tris=tris,slot=np.array(slot),meta=meta),open('w/vat.pkl','wb')); print(meta)
