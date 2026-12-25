# lighting of the light mesh: one tiny upward-facing speck per vertex is baked, the mesh itself only throws shadows
import bpy,pickle,numpy as np,time,sys
g=pickle.load(open('w/geo.pkl','rb')); spp=int(sys.argv[1]) if len(sys.argv)>1 else 48
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
with bpy.data.libraries.load('w/scene.blend') as (a,b): b.worlds=list(a.worlds)[:1]; b.lights=list(a.lights); b.objects=[o for o in a.objects if o in ('a','a.001','a.002')]
sc.world=b.worlds[0]; n=0
for o in b.objects:
    if o and o.type=='LIGHT': sc.collection.objects.link(o); n+=1; print('LINE light',o.name,o.data.energy)
assert n==3,n
mats=[]
def mt_(c,e=0):
    m=bpy.data.materials.new('m'); m.use_nodes=True; p=m.node_tree.nodes.get('Principled BSDF'); p.inputs['Base Color'].default_value=(*[min(.85,x) for x in c],1); p.inputs['Roughness'].default_value=.7; p.inputs['Specular IOR Level'].default_value=.2; return m
def obj(V,T,mi=None):
    me=bpy.data.meshes.new('o'); me.vertices.add(len(V)); me.vertices.foreach_set('co',np.asarray(V,'f4').ravel()); me.loops.add(len(T)*3); me.loops.foreach_set('vertex_index',np.asarray(T,'i4').ravel()); me.polygons.add(len(T)); me.polygons.foreach_set('loop_start',np.arange(len(T),dtype='i4')*3)
    if mi is not None: [me.materials.append(m) for m in mats]; me.polygons.foreach_set('material_index',np.asarray(mi,'i4'))
    me.update(); o=bpy.data.objects.new('o',me); sc.collection.objects.link(o); return o
for m in g['MATS']: mats.append(mt_(m['c']))
mats+=[mt_((.12,.2,.07)),mt_((.05,.05,.055))]; F=len(mats)-2
skip={i for i,m in enumerate(g['MATS']) if m['n'] in('film','glass','win','waterj')}
V=[];T=[];K=[];b=0
def add(P,t,k):
    global b
    ok=~np.isin(k,list(skip)); V.append(P); T.append(t[ok]+b); K.append(k[ok]); b+=len(P)
for q in g['S']: add(q['P'],q['T'],q['K'][q['T'][:,0]])
pts=[];nor=[];ref=[]
def samp(P,N,C): 
    d=C-P; l=np.linalg.norm(d,axis=1,keepdims=True); return P+d*np.minimum(.14,.25/np.maximum(l,1e-6))+N*.012
for i,q in enumerate(g['S']): pts.append(samp(q['P'],q['N'],q['C'])); nor.append(q['N']); ref.append(('s',i,len(q['P'])))
for i,q in enumerate(g['grp']):
    M=[m for m,o in zip(q['M'],q['own']) if o==-1]
    for m in M: add(q['P']@m[:3,:3].T+m[:3,3],q['T'],q['K'][q['T'][:,0]])
    for m in(M[len(M)//6::max(1,len(M)//3)][:3] if M else[]): R=m[:3,:3]; pts.append(samp(q['P'],q['N'],q['C'])@R.T+m[:3,3]); nn=q['N']@R.T; nor.append(nn/np.linalg.norm(nn,axis=1,keepdims=True)); ref.append(('g',i,len(q['P'])))
W,H=482,334; x=(-24+(np.arange(W)+.5)/2); y=(-50+(np.arange(H)+.5)/2); gx,gy=np.meshgrid(x,y); LP=np.stack([gx.ravel(),gy.ravel(),np.full(W*H,1.5)],1); pts.append(LP); nor.append(np.tile([0,0,1.],(W*H,1))); ref.append(('l',0,W*H))
QK=[];qp=[];qn=[]
for k,L in g['QQ'].items():
    for f in L: f=np.array(f); nn=np.cross(f[1]-f[0],f[3]-f[0]); nn/=max(np.linalg.norm(nn),1e-9); qp.append(f.mean(0)+nn*.02); qn.append(nn)
pts.append(np.array(qp)); nor.append(np.array(qn)); ref.append(('q',0,len(qp)))
V,T,K=map(np.concatenate,(V,T,K)); V=np.concatenate([V,[(-8,-33,0),(201,-33,0),(201,113,0),(-8,113,0),(-24,-50,-.27),(217,-50,-.27),(217,117,-.27),(-24,117,-.27)]]); n=len(V)-8; T=np.concatenate([T,[(n,n+1,n+2),(n,n+2,n+3),(n+4,n+5,n+6),(n+4,n+6,n+7)]]); K=np.concatenate([K,[F,F,F+1,F+1]]); occl=obj(V,T,K); print('LINE occluder',len(T))
P=np.concatenate(pts); N=np.concatenate(nor); u=np.cross(N,np.where(np.abs(N[:,2:3])<.9,[[0,0,1.]],[[1.,0,0]])); u/=np.linalg.norm(u,axis=1,keepdims=True); w=np.cross(N,u); e=.004; nP=len(P)
Q=np.stack([P+u*e,P-u*e*.5+w*e*.87,P-u*e*.5-w*e*.87],1).reshape(-1,3); print('LINE specks',nP)
import os
sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=spp; cy.use_denoising=False; cy.max_bounces=4; cy.diffuse_bounces=3; cy.glossy_bounces=0; cy.sample_clamp_indirect=6; cy.use_adaptive_sampling=False; sc.render.use_persistent_data=True; sc.render.bake.target='VERTEX_COLORS'; sc.render.bake.use_clear=True
wm=mt_((1,1,1)); out=np.zeros(nP,'f4'); step=700000; t0=time.time()
for a in range(0,nP,step):
    q=Q[a*3:(a+step)*3]; o=obj(q,np.arange(len(q)).reshape(-1,3)); o.data.materials.append(wm)
    for k in('visible_diffuse','visible_glossy','visible_shadow','visible_transmission','visible_camera'): setattr(o,k,k=='visible_camera')
    c=o.data.color_attributes.new('b','FLOAT_COLOR','CORNER'); o.data.color_attributes.active_color=c
    for s in list(bpy.context.selected_objects): s.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'})
    r=np.empty(len(q)*4,'f4'); o.data.color_attributes['b'].data.foreach_get('color',r); out[a:a+step]=(r.reshape(-1,3,4)[:,:,:3]@np.array([.3,.55,.15])).mean(1); bpy.data.objects.remove(o); print('LINE baked',a+step,round(time.time()-t0),flush=True)
pickle.dump((out,ref,W,H),open('w/light.pkl','wb')); print('LINE stat',np.percentile(out,[1,10,50,90,99,99.9]).round(3)); 
