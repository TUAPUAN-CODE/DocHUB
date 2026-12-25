# everything the web version needs, as plain data
import pickle
T_=lambda M:[list(r) for r in M]
bpy.context.view_layer.update()
def cap(fn,*a):
    k=LOX.tgt; n=LOX.nl; LOX.nl=0; LOX.tgt={}; fn(*a); r=LOX.tgt; LOX.tgt=k; LOX.nl=n; return r
RZ0=RZ; RZ=0
trk={c:cap(truck,0,0,0,c) for c in{t[3] for t in LOX.TRUCK}}; RZ=RZ0
cartlo=cap(cart,0,0)
att={q:i for i,p in enumerate(LOX.PEOPLE) for q in p.get('att',())}
inst_=[]; stat=[]; props={}
for o in sc.objects:
    if o.type!='MESH': continue
    n=o.data.name
    if o.name[:3]=='hum' or n[:3]=='hum' or n[:3]=='fog' or o.name[:1]=='q' and n[:1]=='q': continue
    M=o.matrix_world
    if n in LOD: 
        if LOD[n][1]: inst_.append((n,T_(M),att.get(o.name,-1)))
    elif n[:2]!='st': props.setdefault(n,o.data); inst_.append(('~'+n,T_(M),att.get(o.name,-1)))
print('LINE inst',len(inst_),'props',len(props),'movers',len(LOX.MV),'fans',len(LOX.FAN),'belts',len(LOX.BELT),'cups',len(LOX.CUPS))
tri=lambda q:sum(len(f)-2 for f in q[1])
import collections
c_=collections.Counter(n for n,_,_ in inst_); big=sorted(((tri(LOD[n][1])*c_[n],n,c_[n]) for n in c_ if n in LOD),reverse=True); print('LINE lo tris',sum(b[0] for b in big)); [print('LINE',*b) for b in big[:45]]
print('LINE left',[(k,tri(q[1])) for k,q in LOD.items() if k[0]=='+' and q[1]][:20])
# scanned props: few triangles, colour from the picture
def imgpix(m):
    if not m or not m.node_tree: return None,(.6,.6,.6)
    P=next((x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'),None)
    if not P: return None,(.6,.6,.6)
    I=P.inputs['Base Color']; seen=[I.links[0].from_node] if I.links else []
    while seen:
        n=seen.pop()
        if n.type=='TEX_IMAGE' and n.image: return n.image,None
        seen+=[l.from_node for i in n.inputs for l in i.links]
    return None,tuple(I.default_value[:3])
PX={}
def px_(im):
    if im.name not in PX: w,h_=im.size; a=np.empty(w*h_*4,'f4'); im.pixels.foreach_get(a); PX[im.name]=a.reshape(h_,w,4)[::max(1,h_//256),::max(1,w//256),:3].copy()
    return PX[im.name]
PO_={}
for n,me in props.items():
    o=bpy.data.objects.new('dec',me); sc.collection.objects.link(o); d=np.array(o.dimensions); nt=sum(len(p.vertices)-2 for p in me.polygons); sz=max(c.length for c in[Vector(b) for b in o.bound_box]); 
    want=min(nt,int(24+150*min(1,float(d.max())/1.0)))
    if nt>want: q=o.modifiers.new('w','WELD'); q.merge_threshold=.0015; q=o.modifiers.new('d','DECIMATE'); q.ratio=want/nt; q.use_collapse_triangulate=True
    ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m2=ev.to_mesh(); m2.calc_loop_triangles(); uv=m2.uv_layers.active; V_=np.array([v.co[:] for v in m2.vertices]); T=[];C_=[]
    for t in m2.loop_triangles:
        mt=me.materials[t.material_index] if len(me.materials) else None; im,c=imgpix(mt)
        if im and uv: u=np.mean([uv.data[l].uv[:] for l in t.loops],0)%1; a=px_(im); c=tuple(a[int(u[1]*(a.shape[0]-1)),int(u[0]*(a.shape[1]-1))])
        T.append(tuple(t.vertices)); C_.append(tuple(float(x) for x in (c or(.6,.6,.6))))
    PO_[n]=(V_,np.array(T),np.array(C_)); bpy.data.objects.remove(o)
print('LINE prop tris',sum(len(PO_[n[1:]][1]) for n,_,_ in inst_ if n[0]=='~'),'unique',sum(len(p[1]) for p in PO_.values()))
pickle.dump(dict(COL=COL,LOD={k:v for k,v in LOD.items() if v[1]},inst=inst_,props=PO_,MV=LOX.MV,FAN=LOX.FAN,BELT=LOX.BELT,CUPS=LOX.CUPS,TRUCK=LOX.TRUCK,trk=trk,cart=cartlo,PEOPLE=LOX.PEOPLE,PALI=PALI,FOG=FOG,QQ=QQ,RM=RM,WL=WL,OPX=OPX,WET=WET,WL_=WL_,ROOM=ROOM,occ=occ,RZ=RZ,ZB=ZB),open('w/d.pkl','wb'))
# lamps and world for bake.py
bpy.data.libraries.write('w/scene.blend',{sc.world,*[o for o in sc.objects if o.type=='LIGHT']})
