# people as Blender meshes; colours chosen per outfit
import pickle
PD=pickle.load(open('w/people.pkl','rb')); PM={}; HK={}
def human(sex,ps,fit,hood=True):
    """fit=(coat,trousers,boots,gloves,hood,mask,skin,apron)"""
    k=(sex,ps,fit,hood)
    if k in PM: return PM[k]
    q=PD['P'].get((sex,ps,hood)) or PD['P'][(sex,ps,True)]; coat,tr,bt,gl,hd,mk,sk,ap=fit; v=q['v'].tolist(); f=list(PD['F']); lab=q['lab'].tolist(); mats=[sk,coat,tr,bt,gl,hd,mk,ap or coat]
    if q['skirt'] and hood:
        o=len(v); v+=q['skirt'][0].tolist(); sf=q['skirt'][1]; f+=[tuple(a+o for a in b) for b in sf]
        lab+=[1]*len(sf)
        if ap:
            c=q['skirt'][0]; n=len(v); cy=c[:,1].min(); zt=float(c[:,2].max())+.30; pts=[]
            for i in range(10):
                z=zt-(zt-.42)*i/9; w=(.13 if z>zt-.2 else .235); ring_=q['tor'][(abs(q['tor'][:,2]-z)<.04)&(abs(q['tor'][:,0])<.12)]; yb=min(float(ring_[:,1].min()) if len(ring_) else cy, cy if z<float(c[:,2].max()) else 9)-.018
                for j in range(9): a=-1+j/4; pts.append((a*w,yb+.09*a*a+.006*math.sin(j*2+i*.6),z))
            v+=pts; fa=[(n+i*9+j,n+(i+1)*9+j,n+(i+1)*9+j+1,n+i*9+j+1) for i in range(9) for j in range(8)]; f+=fa; lab+=[7]*len(fa)
    import bmesh
    for ft in q['feet']:                             # moulded boot foot + thick sole
        c=ft.mean(0); bm=bmesh.new(); [bm.verts.new((c[0]+(p[0]-c[0])*1.1,c[1]+(p[1]-c[1])*1.05,p[2]+.004)) for p in ft]; bmesh.ops.convex_hull(bm,input=bm.verts); lo=[x for x in bm.verts if not x.link_faces]; [bm.verts.remove(x) for x in lo]; bm.verts.index_update(); o=len(v); v+=[tuple(x.co) for x in bm.verts]; ff=[tuple(o+x.index for x in y.verts) for y in bm.faces]; f+=ff; lab+=[3]*len(ff); bm.free()
    me=bpy.data.meshes.new('hum'); me.from_pydata(v,[],f); [me.materials.append(M[m]) for m in mats]; me.polygons.foreach_set('material_index',lab); me.polygons.foreach_set('use_smooth',[True]*len(f)); me.update(); PM[k]=me; HK[me.name]=q['hands']; return me
for n,c in(('skin1','C08A66'),('skin2','A66F4C'),('skin3','D3A17E')): vmat(n,c,c,.45,0,30,.15,.002,.0,sss=.12)
CL='fabric_pattern_05'
def cloth(n,c,r=(.7,.9),dirt=.1): vmat(n,c,'%02X%02X%02X'%tuple(int(int(c[i:i+2],16)*(1-dirt)) for i in(0,2,4)),.8,0,9,.35,.004,.05,rv=.08)
for n,c in(('cwhite','E4E6E4'),('cblue','7FA3BF'),('cgreen','6E9A83'),('cgrey','7C858C'),('cnavy','26344E'),('cpants','DADDDC'),('cdark','2C3038'),('corange','D8652A'),('cshirt','B9C6D2'),('cbeige','C6B79C'),('cpink','C99AA0'),('hoodw','EDEFEE'),('hoodb','8DB4CF'),('maskb','9CC3D8'),('hair','17130F')): cloth(n,c)
vmat('vest','D6E02A','BFC81F',.6,0,10,.3,.004,.05); vmat('boot','E7E7E1','B9B7AA',.35,0,7,.3,.004,.08); vmat('bootk','202224','2E3032',.4,0,7,.3,.004,.08); vmat('glb','2F78B7','2A6BA5',.3,0,20,.2,.002,.05); vmat('apr','3C78A8','34699A',.28,0,5,.4,.006,.06); vmat('helm','F0C419','E3B512',.25,0,5,.05,.001,.05)
