# ===== a working day: dirt, damage, signs, tools, spills, steam and people (own random stream) =====
import numpy as np
from PIL import Image as PI, ImageDraw as PD_, ImageFilter as PF
rl=random.Random(2024); NR=np.random.RandomState(2024); OX,OY,CS=-9.,-34.,.1; NX,NY=2120,1490; T0=time.time() if 'time' in globals() else 0
occ=np.zeros((NX,NY),bool)
SKIP={'floor','fgrey','asph','tile','ftile','ground','slab','baseplate','ctA','ctB','drain','yline','wline','rubber_mark'}
for k,(V_,F_,S_) in list(B.d.items())+list(BP.d.items() if 0 else []):
    a=np.array(V_,'f4'); 
    if k in SKIP or not len(a): continue
    m=(a[:,2]>.04)&(a[:,2]<2.0); q=a[m]; i=((q[:,0]-OX)/CS).astype(int); j=((q[:,1]-OY)/CS).astype(int); g=(i>=0)&(i<NX)&(j>=0)&(j<NY); occ[i[g],j[g]]=1
    fl_=np.array([(f[0],f[1],f[2],f[3] if len(f)>3 else f[0]) for f in F_],'i4'); p=a[fl_]; lo,hi=p.min(1),p.max(1); s_=hi-lo; big=((s_[:,0]>.1)|(s_[:,1]>.1))&(hi[:,2]>.06)&(lo[:,2]<1.9)&(s_[:,0]*s_[:,1]<30)
    for (x0,y0,z0),(x1,y1,z1) in zip(lo[big],hi[big]): occ[max(0,int((x0-OX)/CS)):int((x1-OX)/CS)+1,max(0,int((y0-OY)/CS)):int((y1-OY)/CS)+1]=1
for o_ in sc.objects:
    x,y,z=o_.location
    if o_.name.startswith('pl'): r_=.7
    elif o_.type=='MESH' and (x or y): r_=.5
    else: continue
    occ[max(0,int((x-r_-OX)/CS)):int((x+r_-OX)/CS)+1,max(0,int((y-r_-OY)/CS)):int((y+r_-OY)/CS)+1]=1
occ0=occ.copy()
def free(x,y,rx_=.3,ry_=None):
    ry_=ry_ or rx_; i0,i1,j0,j1=int((x-rx_-OX)/CS),int((x+rx_-OX)/CS)+1,int((y-ry_-OY)/CS),int((y+ry_-OY)/CS)+1
    return i0>=0 and j0>=0 and i1<NX and j1<NY and not occ[i0:i1,j0:j1].any()
def take(x,y,rx_=.3,ry_=None): ry_=ry_ or rx_; occ[max(0,int((x-rx_-OX)/CS)):int((x+rx_-OX)/CS)+1,max(0,int((y-ry_-OY)/CS)):int((y+ry_-OY)/CS)+1]=1
DOORS=[(c,f) if a=='x' else(f,c) for a,f,c,w,k in OP]
def neardoor(x,y,r=1.5): return any(abs(x-a)<r and abs(y-b)<r for a,b in DOORS)
def kind(n):
    n=n.strip().replace('\n',' ')
    if 'STORE' in n or n in('คลัง',): return 'store'
    if 'OFFICE' in n.upper() or 'ออฟฟิศ' in n or 'ห้องคอม' in n: return 'office'
    if 'เปลี่ยนชุด' in n: return 'change'
    if 'ล้างมือ' in n: return 'wash'
    if 'เครื่อง' in n: return 'plant'
    if 'RETORT' in n.upper() or 'อบ' in n: return 'hot'
    if 'CHILL' in n or 'ANTE' in n or 'CSR' in n or 'ISO' in n or 'RAW' in n: return 'cold'
    if 'NOMA' in n or 'ROCK' in n or 'PREP' in n.upper() or 'ไก่' in n or 'ปลา' in n or 'สเปรย์' in n or 'ผัก' in n: return 'raw'
    return 'line'
ROOM=[(kind(n),n,x0,y0,x1,y1,rl.random()) for n,x0,y0,x1,y1 in RM]
def room(x,y):
    c=[r for r in ROOM if r[2]<=x<=r[4] and r[3]<=y<=r[5]]; return min(c,key=lambda r:(r[4]-r[2])*(r[5]-r[3])) if c else('line','',0,0,0,0,.5)
def spot(r,rx_=.4,ry_=None,tr=40,wall=False):
    for _ in range(tr):
        x,y=rl.uniform(r[2]+.5,r[4]-.5),rl.uniform(r[3]+.5,r[5]-.5)
        if wall:
            if rl.random()<.6: y=r[5]-(ry_ or rx_)-.42
            else: x=r[4]-rx_-.42
        if free(x,y,rx_,ry_) and not neardoor(x,y): return x,y
# ---------- textured quads ----------
QM={}
def qmat(n,alpha=0):
    if n in QM: return QM[n]
    m=mat('q_'+n,'FFFFFF',.55); t=m.node_tree; P=next(x for x in t.nodes if x.type=='BSDF_PRINCIPLED'); i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(f'{ROOT}/w/s/{n}.png'); uv=t.nodes.new('ShaderNodeUVMap'); uv.uv_map='UVMap'; t.links.new(uv.outputs[0],i.inputs[0]); t.links.new(i.outputs[0],P.inputs['Base Color'])
    if n[:2]=='d_': t.links.new(i.outputs[1],P.inputs['Alpha']); P.inputs['Roughness'].default_value=.75; i.extension='CLIP'
    if n[:2]=='f_':
        i.extension='CLIP'; o_=next(x for x in t.nodes if x.type=='OUTPUT_MATERIAL'); mx=t.nodes.new('ShaderNodeMixShader'); tr=t.nodes.new('ShaderNodeBsdfTransparent'); em=t.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value=(.86,.9,.94,1); em.inputs[1].default_value=.95; mu=t.nodes.new('ShaderNodeMath'); mu.operation='MULTIPLY'; mu.inputs[1].default_value=alpha or 1; t.links.new(i.outputs[1],mu.inputs[0]); t.links.new(mu.outputs[0],mx.inputs[0]); t.links.new(tr.outputs[0],mx.inputs[1]); t.links.new(em.outputs[0],mx.inputs[2]); t.links.new(mx.outputs[0],o_.inputs[0])
    QM[n]=(m,i.image.size[0]/i.image.size[1]); return QM[n]
QQ={}
def quad(n,c,u,v,w,hh=None,alpha=0):              # centre, right vector, up vector
    m,ar=qmat(n,alpha); hh=hh or w/ar; c,u,v=Vector(c),Vector(u).normalized()*w/2,Vector(v).normalized()*hh/2; QQ.setdefault(n,[]).append([tuple(c-u-v),tuple(c+u-v),tuple(c+u+v),tuple(c-u+v)])
def sign(n,c,face,w,tilt=0,board=True):            # face '-y' or '-x' : plate, 4 screws
    u,nv=(Vector((1,0,0)),Vector((0,-1,0))) if face=='-y' else(Vector((0,-1,0)),Vector((-1,0,0))); up=Vector((0,0,1)); 
    if tilt: q=Matrix.Rotation(tilt,3,nv); u,up=q@u,q@up
    hh=w/qmat(n)[1]; c=Vector(c)
    if board:
        R=Matrix((( *(u),0),( *(nv),0),( *(up),0),(0,0,0,1))).transposed(); R.translation=c; B.box('white',-w/2-.004,-.002,-hh/2-.004,w/2+.004,.006,hh/2+.004,R); quad(n,c+nv*.0085,u,up,w)
        if w>.22: [B.cyl('steel',tuple(c+u*a*(w/2-.02)+up*b*(hh/2-.02)+nv*.006),tuple(c+u*a*(w/2-.02)+up*b*(hh/2-.02)+nv*.0125),.007,6) for a in(-1,1) for b in(-1,1)]
    else: quad(n,c+nv*.003,u,up,w)
def fdec(n,x,y,w,a,z=.006): quad(n,(x,y,z+rl.random()*.002),(math.cos(a),math.sin(a),0),(-math.sin(a),math.cos(a),0),w)
# ---------- scanned props ----------
PRP={}
def prop(n):
    if n in PRP: return PRP[n]
    a=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{ROOT}/assets/ph/m/{n}/{n}.gltf'); new=[o for o in bpy.data.objects if o not in a]; bpy.context.view_layer.update(); L_=[(o.data,o.matrix_world.copy()) for o in new if o.type=='MESH']; ps=[W_@Vector(c) for (me,W_),o in zip(L_,[o for o in new if o.type=='MESH']) for c in o.bound_box]
    c=Vector(((min(p.x for p in ps)+max(p.x for p in ps))/2,(min(p.y for p in ps)+max(p.y for p in ps))/2,min(p.z for p in ps))); [o.hide_set(True) if 0 else None for o in new]
    for o in new: bpy.data.objects.remove(o)
    PRP[n]=[(me,Matrix.Translation(-c)@W_) for me,W_ in L_]; return PRP[n]
def pl(n,x,y,z=0,rz=None,s=1,tilt=0,tx=0,tk=0):
    s*=dict(office_notepads=.32,binder_notebook=.6,stationery_supplies=.8).get(n,1)
    R=Matrix.Translation((x,y,z))@Matrix.Rotation(rl.random()*6.28 if rz is None else rz,4,'Z')@Matrix.Rotation(tilt,4,'X')@Matrix.Rotation(tx,4,'Y')@Matrix.Scale(s,4)
    for me,W_ in prop(n): o=bpy.data.objects.new('pp',me); o.matrix_world=R@W_; sc.collection.objects.link(o)
    if tk: take(x,y,tk)
def inst(me,x,y,rz=0,z=0,s=1): o=bpy.data.objects.new('hh',me); o.location=(x,y,z); o.rotation_euler=(0,0,rz); o.scale=(s,s,s); sc.collection.objects.link(o); return o
def proto(fn,*a):                                   # procedural prop -> reusable meshes
    global B; k=B; B=G(); fn(*a); L_=[o.data for o in B.objs('pr')]; B=k; return L_
def puts(L_,x,y,rz=0,z=0): [inst(m,x,y,rz,z) for m in L_]
# ---------- procedural props ----------
mat('cone','E8521A',.5); mat('mop','C9C3B2',.9); mat('bucket','E3B50E',.4); mat('blueL','6F8CFF',.3,em=7); mat('board','DDE1E3',.4); mat('kraft','9C7A52',.85); mat('paperw','F2F1EA',.8); mat('hose','2F6FC0',.35); mat('pouch1','8E2430',.25,.3); mat('pouch2','24508F',.25,.3); mat('pouch3','C99A2C',.25,.3); mat('can','C9CDD0',.22,1); mat('waterj','DCEFF6',.03); mat('trayw','E6E8E6',.35)
q_=next(x for x in M['waterj'].node_tree.nodes if x.type=='BSDF_PRINCIPLED'); q_.inputs['Transmission Weight'].default_value=.9; q_.inputs['IOR'].default_value=1.33
def cone_():
    B.box('cone',-.17,-.17,0,.17,.17,.025); n=24; pr=[(0.025,.125),(.2,.098),(.2,.0985),(.32,.076),(.44,.0555),(.6,.03),(.6,.0)]; mt=['cone','cone','paperw','cone','paperw' if 0 else 'cone','cone']
    for (z0,r0),(z1,r1),m in zip(pr,pr[1:],mt): v=[(r*math.cos(k*math.tau/n),r*math.sin(k*math.tau/n),z) for z,r in((z0,r0),(z1,r1)) for k in range(n)]; B.add(m,v,[(k,(k+1)%n,n+(k+1)%n,n+k) for k in range(n)],True)
def mopset():
    B.box('bucket',-.28,-.19,.09,.28,.19,.42); B.box('foam_b',-.25,-.16,.40,.25,.16,.421); B.box('bucket',.02,-.17,.42,.27,.17,.6); [B.cyl('caster',(a,b-.02,.045),(a,b+.02,.045),.045,12) for a in(-.22,.22) for b in(-.15,.15)]; B.cyl('blue',(-.1,0,.2),(.24,.12,1.45),.013,10); [B.cyl('mop',(-.1,0,.42),(-.1+.13*math.cos(k*.42),.1*math.sin(k*.42),.22),.012,6) for k in range(15)]
def hosepile():
    for k in range(4): pts=[(( .34+.03*k+.02*math.sin(3*t+k))*math.cos(t),(.3+.03*k)*math.sin(t),.016+.028*k) for t in [i*math.tau/40 for i in range(41)]]; sweep('hose',[Vector(p) for p in pts],.014,8)
def shadow():                                      # colour-coded cleaning station
    B.box('board',-.75,-.02,.55,.75,.0,2.05); B.box('blue',-.75,-.022,1.92,.75,-.018,2.05); B.box('steel',-.72,-.05,1.78,.72,-.02,1.81)
    for i,c in enumerate(('blue','red','yel','greenp','blue')):
        x=-.58+i*.29; B.cyl(c,(x,-.055,.62 if i%2 else .75),(x,-.055,1.86),.013,10); B.box(c,x-.12,-.08,.55 if i%2 else .68,x+.12,-.03,.62 if i%2 else .75); [B.box('mop',x-.11+k*.028,-.075,.47 if i%2 else .6,x-.1+k*.028,-.035,.55 if i%2 else .68) for k in range(8)] if i%2==0 else B.box('rub',x-.12,-.06,.53,x+.12,-.05,.56)
def ilt():                                         # insect light trap
    B.box('steel',-.33,-.11,0,.33,0,.32); [B.cyl('blueL',(-.27,-.125,z),(.27,-.125,z),.013,10) for z in(.1,.22)]; [B.box('dsteel',-.3+k*.05,-.15,.03,-.296+k*.05,-.145,.29) for k in range(13)]; B.box('white',-.31,-.1,.32,.31,-.01,.325)
def coats():                                       # PPE hooks with coats, caps
    B.box('steel',-.9,-.03,1.75,.9,0,1.83)
    for i,c in enumerate(('cwhite','cblue','cwhite','corange','cwhite','cblue')):
        x=-.75+i*.3; B.cyl('steel',(x,-.03,1.78),(x,-.09,1.8),.008,6)
        if i==3: continue
        n=14; v=[]
        for j,(z,w,d_) in enumerate(((1.76,.03,.02),(1.68,.14,.045),(1.45,.15,.06),(1.1,.15,.075),(.78,.165,.08))): v+=[(x+w*math.cos(k*math.tau/n)*(1+.1*math.sin(4*k+j+i)),-.09+d_*math.sin(k*math.tau/n)*(1+.35*math.sin(3*k+i)),z) for k in range(n)]
        B.add(c,v,[(j*n+k,(j+1)*n+k,(j+1)*n+(k+1)%n,j*n+(k+1)%n) for j in range(4) for k in range(n)],True)
def canopy():                                      # work table with roof, light, shelf
    B.box('steel',-1.0,-.4,.86,1.0,.4,.9); B.box('steel',-.95,-.35,.3,.95,.35,.33); [B.box('steel',a-.025,b-.025,0,a+.025,b+.025,2.15 if b>0 else .88) for a in(-.96,.96) for b in(-.36,.36)]; [B.box('steel',a-.02,-.38,2.1,a+.02,.38,2.14) for a in(-.96,.96)]
    v=[(-1.1,-.55,2.1),(1.1,-.55,2.1),(1.1,.5,2.28),(-1.1,.5,2.28)]; B.add('box' if 'box' in M else 'blue',v+[(a,b,c+.02) for a,b,c in v],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]); B.box('tube',-.6,-.03,2.09,.6,.03,2.12); B.box('steel',-.95,.1,1.45,.95,.38,1.47)
    B.box('white',.45,-.2,.9,.75,.1,.97); B.box('steel',.44,-.21,.97,.76,.11,.98); B.box('black',.5,.14,.9,.7,.18,1.12); [B.box('trayw',-.85+k*.32,-.25,.9,-.57+k*.32,.15,.94+.03*(k%2)) for k in range(3)]; [B.cyl('white',(-.8+k*.22,.24,1.47),(-.8+k*.22,.24,1.62),.05,14) for k in range(5)]
def metaldet():                                    # metal detector on its own belt with reject bin
    R=Matrix.Identity(4); conv(R,-1.3,1.3,0,.45,.9); B.box('white',-.28,-.52,.62,.28,.52,1.55); B.box('black',-.285,-.27,.91,.285,.27,1.2); B.box('belt',-.29,-.22,.9,.29,.22,.914); B.box('steel',-.2,-.58,1.2,.2,-.52,1.48); B.box('screen',-.12,-.585,1.32,.12,-.58,1.43); [B.cyl(c,(-.1+k*.1,-.58,1.26),(-.1+k*.1,-.592,1.26),.015,10) for k,c in enumerate(('greenp','red','yel'))]; B.box('red',.55,.3,.35,1.0,.62,.75); B.cyl('beacon',(0,0,1.55),(0,0,1.7),.04,14); [B.box('pouch1',q-.07,-.1,.915,q+.07,.1,.945) for q in(-1.1,-.75,.5,.85)]
def drawers():
    B.box('gal',-.3,-.25,0,.3,.25,1.05); [(B.box('dsteel',-.28,-.256,.06+k*.24,.28,-.25,.27+k*.24),B.box('black',-.09,-.275,.17+k*.24,.09,-.256,.19+k*.24)) for k in range(4)]
def pjack():                                       # hand pallet truck
    [B.box('yel',s-.08,-1.15,.06,s+.08,0,.12) for s in(-.19,.19)]; B.box('yel',-.26,0,.08,.26,.2,.42); B.cyl('rub',(-.09,.2,.1),(.09,.2,.1),.09,16); B.cyl('dsteel',(0,.12,.4),(0,.12,.62),.05,14); B.cyl('yel',(0,.16,.55),(0,.62,1.12),.02,10); B.torus('black',(0,0,0),.1,.016,20,6,Matrix.Translation((0,.68,1.18))@Matrix.Rotation(-.8,4,'X')@Matrix.Rotation(H2,4,'X') if 0 else Matrix.Translation((0,.67,1.18))@Matrix.Rotation(.6,4,'X')); [B.cyl('rub',(s-.04,-1.05,.045),(s+.04,-1.05,.045),.042,12) for s in(-.19,.19)]
def rolls(c):
    B.box('wood',-.6,-.5,0,.6,.5,.13); [(B.cyl(c,(a,b,.13+k*.36),(a,b,.47+k*.36),.24,28),B.cyl('kraft',(a,b,.47+k*.36),(a,b,.474+k*.36),.05,16)) for a in(-.3,.3) for b in(-.24,.24) for k in range(2)]
def canspal():
    B.box('wood',-.6,-.5,0,.6,.5,.13); [B.cyl('can',(-.52+i*.115,-.42+j*.115,.14+k*.13),(-.52+i*.115,-.42+j*.115,.255+k*.13),.052,12) for i in range(10) for j in range(8) for k in range(4) if k==3 or i in(0,9) or j in(0,7)]; [B.box('kraft',-.58,-.48,.257+k*.13,.58,.44,.263+k*.13) for k in range(4)]
def flats():
    B.box('wood',-.6,-.5,0,.6,.5,.13); [B.box('kraft',-.55+rl.uniform(-.02,.02),-.45+rl.uniform(-.02,.02),.13+k*.018,.55,.45,.143+k*.018) for k in range(rl.randint(18,42))]
def traystack(c='blue'):
    B.box('steel',-.36,-.26,.12,.36,.26,.15); [B.cyl('caster',(a,b-.02,.06),(a,b+.02,.06),.06,12) for a in(-.28,.28) for b in(-.2,.2)]
    for k in range(7): z=.16+k*.15; [B.box(c,*q) for q in((-.32,-.22,z,.32,-.2,z+.13),(-.32,.2,z,.32,.22,z+.13),(-.32,-.2,z,-.3,.2,z+.13),(.3,-.2,z,.32,.2,z+.13),(-.3,-.2,z,.3,.2,z+.015))]
    heap('food3',Matrix.Identity(4),-.28,-.18,.28,.18,1.16,.06,6)
def bin_(c): 
    B.box(c,-.28,-.3,.1,.28,.3,.92); B.box(c,-.31,-.33,.92,.31,.34,.99); B.cyl('rub',(-.3,.26,.1),(.3,.26,.1),.1,16); B.box('black',-.2,-.305,.55,.2,-.3,.72)
def bumper(): [B.cyl('yel',(s*.9,0,0),(s*.9,0,.42),.045,16) for s in(-1,0,1)]; [B.cyl('yel',(-.95,0,z),(.95,0,z),.05,18) for z in(.2,.42)]; [B.cyl('black',(s*.5-.09,0,.42),(s*.5+.09,0,.42),.0505,18) for s in(-1,0,1)]; [B.box('dsteel',s*.9-.1,-.1,0,s*.9+.1,.1,.012) for s in(-1,0,1)]
def lights(): B.box('evap',-.65,-.09,0,.65,.09,.08); B.cyl('tube',(-.6,0,-.015),(.6,0,-.015),.03,12)
PC={n:proto(f,*a) for n,f,a in(('cone',cone_,()),('mop',mopset,()),('hose',hosepile,()),('shadow',shadow,()),('ilt',ilt,()),('coats',coats,()),('canopy',canopy,()),('md',metaldet,()),('drawers',drawers,()),('pjack',pjack,()),('roll1',rolls,('fw',)),('roll2',rolls,('fr',)),('roll3',rolls,('fb',)),('cans',canspal,()),('flats',flats,()),('ts1',traystack,('crateb',)),('ts2',traystack,('cratey',)),('ts3',traystack,('red',)),('bin1',bin_,('greenp',)),('bin2',bin_,('yel',)),('bin3',bin_,('blue',)),('bumper',bumper,()))}
# ---------- people ----------
FIT=dict(raw=[('cwhite','cpants','boot','glb','hoodw','maskb','apr'),('cwhite','cpants','boot','glb','hoodw','maskb',None),('cgreen','cgreen','boot','glb','hoodb','maskb','apr')],line=[('cwhite','cpants','boot','glb','hoodw','maskb',None),('cblue','cblue','boot','glb','hoodb','maskb',None),('cpink','cpants','boot','glb','hoodw','maskb',None)],hot=[('cblue','cnavy','bootk','glb','hoodb','maskb',None),('cgrey','cdark','bootk','glb','hoodw','maskb',None)],cold=[('cnavy','cnavy','bootk','glb','hoodb','maskb',None),('cwhite','cpants','boot','glb','hoodw','maskb',None)],store=[('vest','cnavy','bootk','cgrey','helm','skin2',None),('corange','cdark','bootk','cgrey','helm','skin3',None)],plant=[('cgrey','cgrey','bootk','cgrey','helm','skin2',None),('corange','cnavy','bootk','cgrey','helm','skin1',None)],office=[(c,p,'bootk',None,'hair',None,None) for c,p in(('cshirt','cdark'),('cbeige','cnavy'),('cwhite','cdark'),('cpink','cdark'))])
FIT['wash']=FIT['change']=FIT['line']; NP=[0]; PPL=[]
def who(k,ps,x,y,rz,chk=.24):
    if chk and not free(x,y,chk): return None
    f=rl.choice(FIT[k]); sk=rl.choice(('skin1','skin2','skin3')); f=(f[0],f[1],f[2],f[3] or sk,f[4],f[5] if f[5] and f[5][:4]!='skin' else sk,sk,f[6]); s=rl.uniform(.96,1.05); o=inst(human(rl.choice(('male','female','male')) if k in('store','plant') else rl.choice(('male','female')),ps,f,f[4]!='hair'),x,y,rz,0,s); take(x,y,.24); NP[0]+=1; LOX.PEOPLE.append(dict(x=x,y=y,rz=rz,s=s,f=f,ps=ps,k=k,ob=o.name)); PPL.append((round(x,1),round(y,1),ps,k)); return o
def hand(o,k,p): return o.matrix_basis@Vector(p) if 0 else Matrix.Translation(o.location)@Matrix.Rotation(o.rotation_euler.z,4,'Z')@Vector(p)
def face(dx,dy): return math.atan2(dx,-dy)          # yaw so that the body (-y) looks along (dx,dy)
try: REC
except NameError: REC=[]
for it in REC:                                      # operators at their stations
    if it[0]=='panel':
        R,x,y=it[1:]; p=R@Vector((x,y-.72,0)); r=room(p.x,p.y); d=(R.to_3x3()@Vector((0,1,0))).normalized()
        sign(rl.choice([n for n in('a_RT0','a_RT1','a_RT2')] if r[0]=='hot' else('a_CV0','a_CV1','a_GR0','a_MX1','a_PK0','a_PK1','a_GR2') if r[0]!='plant' else('a_CU0','a_PM0','a_BL0')),R@Vector((x-.17,y-.209,.93)),'-y',.17,0,False) if abs(d.y-1)<.02 else None
        sign('w_elec',R@Vector((x+.2,y-.209,.45)),'-y',.13,0,False) if abs(d.y-1)<.02 else None
        if rl.random()<(.42 if r[0]!='hot' else .3): 
            ps=rl.choice(('panel','panel','write','stand','point')); o=who(r[0],ps,p.x,p.y,face(d.x,d.y)+rl.uniform(-.15,.15))
            if o and ps=='write': q=hand(o,0,(0,-.33,1.12)); pl('clipboard',q.x,q.y,q.z,o.rotation_euler.z,1,.5)
    if it[0]=='conv':
        R,x0,x1,y,w,z=it[1:]
        if x1-x0<2.4 or not .7<z<1.1: continue
        for s in(-1,1):
            q=x0+.7+rl.random()
            while q<x1-.4:
                p=R@Vector((q,y+s*(w/2+.36),0)); d=R.to_3x3()@Vector((0,-s,0)); r=room(p.x,p.y)
                if rl.random()<.5: who(r[0],rl.choice(('work','work','reach')),p.x,p.y,face(d.x,d.y)+rl.uniform(-.2,.2),.2)
                q+=rl.uniform(1.0,1.9)
    if it[0]=='table':
        x,y,w,d,rz=it[1:]; R=Matrix.Translation((x,y,0))@Matrix.Rotation(rz,4,'Z')
        for q in(-.25,.25):
            for s in(-1,1):
                if rl.random()<.45: p=R@Vector((q*w,s*(d/2+.3),0)); e=R.to_3x3()@Vector((0,-s,0)); who(room(p.x,p.y)[0],'work',p.x,p.y,face(e.x,e.y)+rl.uniform(-.25,.25),.2)
    if it[0]=='desk' and rl.random()<.62: x,y=it[1:]; who('office','sit',x,y-.72,pi+rl.uniform(-.12,.12),0); rl.random()<.7 and pl(rl.choice(('clipboard','stationery_supplies','office_notepads','binder_notebook')),x+rl.choice((-.55,.55)),y-.12,.76,None,.6)
# ---------- walls: boards, warnings, stations, stains, damage, doodles ----------
def onwall(ax,f,u,z,out=.0): return (u,f-h-out,z) if ax=='x' else(f-h-out,u,z)
for ax,f,a,b in WL:
    fc='-y' if ax=='x' else '-x'; rz=0 if ax=='x' else -H2; u=a+rl.uniform(.8,1.6)
    cr=[g for x2,g,a2,b2 in WL if x2!=ax and a2-.1<=f<=b2+.1]; op=[(c,w) for a2,f2,c,w,k in OP if a2==ax and f2==f]
    for c,w in op:                                  # door-side signs
        if not room(*((c,f-1) if ax=='x' else(f-1,c)))[1]: continue
        r=room(*( (c,f-1) if ax=='x' else(f-1,c))); L_=dict(raw=('m_wash','m_mask','m_glove','n_food'),line=('m_wash','m_mask','n_entry','w_hand'),hot=('w_hot','w_steam','m_ear'),cold=('w_nh3','m_glove','n_entry','t_raw'),store=('n_smoke','t_ok','t_hold'),plant=('w_elec','m_ear','w_nh3'),office=('n_smoke',),change=('m_wash','n_food'),wash=('m_wash','m_mask'))[r[0]]
        for i,n in enumerate(rl.sample(L_,min(len(L_),rl.randint(1,2)))):
            q=c+rl.choice((-1,1))*(w/2+.42+i*.42)
            if a+.3<q<b-.3 and all(abs(q-k)>.4 for k in cr) and all(abs(q-k)>v/2+.3 for k,v in op): sign(n,onwall(ax,f,q,1.62,.004),fc,.3 if n[0]!='t' else .5,rl.uniform(-.03,.03) if rl.random()<.3 else 0)
        rl.random()<.6 and sign('exit',onwall(ax,f,c,2.66,.004),fc,.52)
        for s in(-1,1):
            q=c+s*(w/2+rl.uniform(.15,.5)); a<q<b and quad(rl.choice(('d_scuff0','d_scuff1','d_hand','d_scuff2')),onwall(ax,f,q,rl.uniform(.5,1.2),.0035),(1,0,0) if ax=='x' else(0,-1,0),(0,0,1),rl.uniform(.5,1.0))
    while u<b-.8:
        x,y,_=onwall(ax,f,u,0,.35); r=room(x,y); k=r[0]; ok=all(abs(u-c)>.55 for c in cr) and all(abs(u-c)>w/2+1.5 for c,w in op); P0=lambda z,o=.004:onwall(ax,f,u,z,o); v=rl.random(); U_=(1,0,0) if ax=='x' else(0,-1,0)
        if ok and r[1]:
            clear=free(x,y,.55 if ax=='x' else .22,.22 if ax=='x' else .55)
            if v<.10: sign(rl.choice(('b_train','b_5s','b_cork')),P0(1.62),fc,rl.uniform(1.0,1.35))
            elif v<.24: 
                for i in range(rl.randint(2,4)): n=rl.choice(('p_wi','p_check','p_clean','p_note','p_temp','p_ccp')); sign(n,onwall(ax,f,u-.5+i*.34,rl.uniform(1.5,1.66),.002),fc,.21 if n!='p_check' else .29,rl.uniform(-.09,.09),False)
            elif v<.32 and k not in('office',): sign(rl.choice(('w_slip','w_hand','w_elec','w_hot','m_mask','m_glove','n_food','n_smoke')),P0(1.6),fc,.3)
            elif v<.42 and clear and k!='office': puts(PC['shadow'],*P0(0,.03)[:2],rz); take(x,y,.6,.6); u+=.8
            elif v<.47 and k in('raw','line','change','cold','wash'): puts(PC['ilt'],*P0(0,.01)[:2],rz,2.05)
            elif v<.53 and clear and k in('raw','line','change','cold','hot'): puts(PC['coats'],*P0(0,.02)[:2],rz); pl('rubber_boots',*P0(0,.22)[:2],0,rz+rl.uniform(-.1,.1)); take(x,y,.7,.7); u+=.8
            elif v<.58 and k in('raw','hot','line','cold'): pl('garden_hose_wall_mounted_01',*P0(0,.12)[:2],.75,rz); fdec('d_stain2',*P0(0,.5)[:2],1.2,rl.random()*6)
            elif v<.61: pl('wall_clock',*P0(0,.03)[:2],2.25,rz)
            elif v<.64: pl('security_camera_01',*P0(0,.28)[:2],2.45,rz)
            elif v<.70 and clear: puts(PC['drawers'],*P0(0,.29)[:2],rz); rl.random()<.7 and pl(rl.choice(('clipboard','metal_toolbox','plastic_thermos','office_notepads','garden_gloves_01')),*P0(0,.29)[:2],1.05,None,.8 if 1 else 1); take(x,y,.4)
            elif v<.74 and clear and k in('store','raw','line','hot'): puts(PC['bumper'],*P0(0,.45)[:2],rz); take(x,y,1.0 if ax=='x' else .3,.3 if ax=='x' else 1.0); u+=1
        if ok and k!='office':                      # wear on the panels themselves
            old=r[6]; w_=rl.random()
            if w_<.25+.35*old: quad(rl.choice(('d_drip0','d_drip1','d_drip2')),onwall(ax,f,u+rl.uniform(-.5,.5),rl.uniform(1.8,2.35),.003),U_,(0,0,1),rl.uniform(.7,1.3),1.2)
            if rl.random()<.2+.35*old: quad(rl.choice(('d_stain0','d_stain1','d_stain2','d_hand')),onwall(ax,f,u+rl.uniform(-.5,.5),rl.uniform(.3,1.5),.0032),U_,(0,0,1),rl.uniform(.4,1.1))
            if rl.random()<.10+.2*old: quad(rl.choice(('d_crack0','d_crack1')),onwall(ax,f,u+rl.uniform(-.5,.5),rl.uniform(.4,1.6),.0034),U_,(rl.uniform(-.5,.5) if ax=='x' else 0,0 if ax=='x' else rl.uniform(-.5,.5),1),rl.uniform(.5,1.1))
            if rl.random()<.05+.16*old: quad('d_peel',onwall(ax,f,u+rl.uniform(-.4,.4),rl.uniform(.15,.9),.0033),U_,(0,0,1),rl.uniform(.35,.8))
            if rl.random()<.075: quad(rl.choice(('d_doodle0','d_doodle1','d_doodle2','d_doodle3')),onwall(ax,f,u+rl.uniform(-.3,.3),rl.uniform(1.0,1.5),.0036),U_,(0,0,1),rl.uniform(.5,.9))
        u+=rl.uniform(1.5,3.0)
# ---------- floor dressing ----------
WET=[]; WL_=[]                                       # puddles (x,y,r) and streams (points,width)
def puddle(x,y,r): WET.append((x,y,r))
near=lambda x,y,r:(x+rl.uniform(-r,r),y+rl.uniform(-r,r))
def bits(mt,x,y,n,r,s=(.012,.04)):
    for _ in range(n): d=r*rl.random()**1.4; t=rl.random()*6.28; lump(mt,(x+d*math.cos(t),y+d*math.sin(t),.012),rl.uniform(*s),6,4)
def drain_of(x,y): c=min(DR,key=lambda d:(d[0]-x)**2+max(0,d[1]-y,y-d[2])**2); return (c[0],min(max(y,c[1]),c[2]))
def stream(x,y,w=.16):
    X_,Y_=drain_of(x,y)
    if math.hypot(X_-x,Y_-y)>7: X_,Y_=x+rl.uniform(-1.5,1.5),y-rl.uniform(1.5,3)
    n=14; WL_.append(([(x+(X_-x)*i/n+.16*math.sin(i*.9+x)*min(i,n-i)/4,y+(Y_-y)*i/n+.14*math.cos(i*1.1+y)*min(i,n-i)/4) for i in range(n+1)],w))
AREA=lambda r:(r[4]-r[2])*(r[5]-r[3])
def cart_p(x,y,rz,k):
    n0=len(LOX.PEOPLE); a0=set(sc.objects.keys()); LOX.nl+=1; cart_p_(x,y,rz,k); LOX.nl-=1
    if len(LOX.PEOPLE)>n0: pn=LOX.PEOPLE[n0]; pn['att']=[q for q in sc.objects.keys() if q not in a0 and q!=pn['ob']]; pn['cart']=k=='hot'
def cart_p_(x,y,rz,k):                               # someone pushing a trolley
    d=Vector((math.sin(rz),-math.cos(rz),0)); c=Vector((x,y,0))+d*.98
    if not free(c.x,c.y,.45) : return
    o=who(k,'push',x,y,rz,.25)
    if not o: return
    if k=='store':
        puts(PC['pjack'],x+d.x*.72,y+d.y*.72,rz+pi if 0 else rz); q=Vector((x,y,0))+d*1.35
        for w_ in rl.choice(PV): n=bpy.data.objects.new('pl',w_.data); n.location=(q.x,q.y,.06); n.rotation_euler=(0,0,rz+H2); sc.collection.objects.link(n)
        take(q.x,q.y,.75)
    elif k in('hot',): cart(c.x,c.y); take(c.x,c.y,.55)
    else: puts(PC[rl.choice(('ts1','ts2','ts3'))],c.x,c.y,rz+H2) if rl.random()<.6 else put(c.x,c.y,rz); take(c.x,c.y,.5)
for r in ROOM:
    k,n_,x0,y0,x1,y1,old=r; A_=AREA(r)
    if A_<25: continue
    D=lambda per,lo=0:max(lo,int(round(A_/per*rl.uniform(.7,1.3))))
    if k=='office':
        for _ in range(D(130)):
            q=spot(r,.3); q and who('office',rl.choice(('walk','talk','stand')),*q,rl.random()*6.28)
        for _ in range(D(170)): q=spot(r,.3); q and pl('cardboard_box_01',*q,0,tk=.3)
        continue
    wet=k in('raw','hot','line','cold')
    for _ in range(D(210 if k!='store' else 330,1)): q=spot(r,.75); q and cart_p(*q,rl.choice((0,H2,pi,-H2))+rl.uniform(-.2,.2),k)
    for _ in range(D(230)): q=spot(r,.35); q and who(k,rl.choice(('walk','walk','carry','talk','point','write')),*q,rl.random()*6.28)
    for _ in range(D(480)):                          # two people talking
        q=spot(r,.6)
        if q: a_=rl.random()*6.28; dx,dy=math.cos(a_)*.42,math.sin(a_)*.42; who(k,'talk',q[0]+dx,q[1]+dy,face(-dx,-dy)); who(k,rl.choice(('stand','write','talk')),q[0]-dx,q[1]-dy,face(dx,dy))
    if wet:
        for _ in range(D(200,1)):                    # cleaning in progress: mopper, bucket, wet patch, cone
            q=spot(r,.7)
            if q:
                x,y=q; a_=rl.random()*6.28; o=who(k,'mop',x,y,a_) if rl.random()<.6 else None; puddle(x+math.sin(a_)*.8,y-math.cos(a_)*.8,rl.uniform(.5,1.1)); p=(x+.75,y+.35); puts(PC['mop'],*p,rl.random()*6); take(*p,.3)
                if o: h1,h2=hand(o,0,(.01,-.41,.93)),hand(o,0,(-.01,-.49,1.02)); e=hand(o,0,(.12,-1.0,.04)); B.cyl('blue',tuple(e),tuple(e+(h2-e)*1.28),.013,10); [B.cyl('mop',tuple(e),(e.x+.17*math.cos(i*.4),e.y+.13*math.sin(i*.4),.012),.013,6) for i in range(16)]
                c=near(x,y,1.3); free(*c,.2) and (pl('WetFloorSign_01',*c,0,rl.uniform(-.6,.6)) if rl.random()<.6 else puts(PC['cone'],*c)); take(*c,.2)
        for _ in range(D(75,1)):
            q=spot(r,.25)
            if q: puddle(*q,rl.uniform(.25,1.0)); rl.random()<.35 and stream(*q)
        for _ in range(D(280)):                      # hose left running
            q=spot(r,.55,wall=True)
            if q: puts(PC['hose'],*q,rl.random()*6); e=near(*q,1.1); pts=[Vector((q[0]+.34,q[1],.015))]+[Vector((q[0]+.34+(e[0]-q[0])*i/8+.15*math.sin(i*1.3),q[1]+(e[1]-q[1])*i/8+.15*math.cos(i),.015)) for i in range(1,9)]; sweep('hose',pts,.014,8); puddle(pts[-1].x,pts[-1].y,.6); stream(pts[-1].x,pts[-1].y,.2); take(*q,.5)
    # loose equipment
    pool=dict(raw=['ts1','ts2','ts3','canopy','md','bin1','bin2','ts1','plastic_crate_02','plastic_container'],line=['roll1','roll2','roll3','canopy','md','flats','ts1','bin3','bin2','cans','plastic_crate_01'],hot=['cans','ts2','bin1','hand_truck','tool_cart','plastic_crate_02'],cold=['ts1','ts3','bin1','plastic_crate_02'],store=['flats','roll1','pjack','hand_truck','roll3','bin3','cardboard_box_01','trashbag','wooden_ladder'],plant=['tool_cart','Barrel_02','metal_tool_chest','wooden_ladder','bin3','plastic_jerrycan','Barrel_02'],change=['bin1','trashbag'],wash=['bin1','bin2'])[k]
    for _ in range(D(42 if k!='store' else 110,1)):
        n=rl.choice(pool); sz=dict(canopy=(1.15,.6),md=(1.35,.75),roll1=.65,roll2=.65,roll3=.65,flats=.65,cans=.65,tool_cart=.7,plastic_container=.55).get(n,.42); sz=sz if isinstance(sz,tuple) else(sz,sz); q=spot(r,*sz,wall=rl.random()<.6)
        if not q: continue
        a_=rl.uniform(-.12,.12) if n in('canopy','md') else rl.uniform(-.35,.35)
        if n in PC: puts(PC[n],*q,a_)
        else: pl(n,*q,0,a_)
        take(*q,*sz)
        if n=='canopy':
            for s in(-.45,.45): rl.random()<.7 and who(k,'work',q[0]+s,q[1]-.68,pi,.2)
            pl('clipboard',q[0]-.1,q[1]-.2,.9,.4,.8); pl('stationery_supplies',q[0]+.2,q[1]-.25,.9,None,.5); pl('metal_stool_02',q[0]+1.3,q[1]-.4,0); quad('p_check',(q[0]-.3,q[1]-.22,.905),(1,.1,0),(-.1,1,0),.28)
        if n=='md': sign('a_MD0',(q[0]-.02,q[1]-.53,1.02),'-y',.24,0,False); rl.random()<.8 and who(k,'panel',q[0],q[1]-1.0,pi,.2)
        if n in('ts1','ts2','ts3'): sign(rl.choice(('t_raw','t_ok','t_hold','t_dirty','t_clean')),(q[0],q[1]-.27,.8),'-y',.3,0,False) if abs(a_)<.05 else None
    # personal things and tools left around
    for _ in range(D(34,1)):
        n=rl.choice(('garden_gloves_01','rubber_boots','plastic_broom','dustpan','all_purpose_cleaner','bleach_bottle','multi_cleaner_5_litre','multi_cleaner_bottle','clipboard','metal_toolbox','adjustable_wrench','pipe_wrench','plastic_thermos','drain_cleaner','metal_stool_01','plastic_monobloc_chair_01','plastic_bottle_gallon','plastic_jerrycan','lubricant_spray','plastic_crate_03','trashbag','office_notepads')); w_=n in('plastic_broom','rubber_boots','metal_stool_01','plastic_monobloc_chair_01','trashbag','multi_cleaner_5_litre','plastic_jerrycan','plastic_crate_03'); q=spot(r,.3,wall=w_ or rl.random()<.4)
        if q: pl(n,*q,0,None if n!='plastic_broom' else rl.uniform(-.3,.3),1,-.14 if n=='plastic_broom' else 0,tk=.25); n in('all_purpose_cleaner','bleach_bottle') and pl('multi_cleaner_bottle',q[0]+.18,q[1]+.06)
    for _ in range(D(150)): q=spot(r,.2); q and puts(PC['cone'],*q,rl.random()); q and take(*q,.2)
    for _ in range(D(20,2)):                         # litter
        q=spot(r,.12)
        if not q: continue
        x,y=q; v=rl.random()
        if k in('raw','cold') : bits(rl.choice(('food3','fillet','chick','food2')),x,y,rl.randint(4,16),rl.uniform(.2,.7)); fdec(rl.choice(('d_stain1','d_stain0')),x,y,rl.uniform(.6,1.5),rl.random()*6)
        elif k=='line' and v<.6: [B.box(rl.choice(('pouch1','pouch2','pouch3')),-.05,-.07,.004,.05,.07,.016,LR(*near(x,y,.6),rl.random()*6)) for _ in range(rl.randint(2,7))]
        elif k=='hot' and v<.5: [B.cyl('can',(a_,b_,.036),(a_+.09*math.cos(t),b_+.09*math.sin(t),.036),.036,14) for a_,b_,t in[(*near(x,y,.7),rl.random()*6) for _ in range(rl.randint(1,5))]]
        elif v<.8: [quad(rl.choice(('p_note','p_check','p_temp')),(*near(x,y,.4),.004+i*.002),(math.cos(t),math.sin(t),0),(-math.sin(t),math.cos(t),0),.21) for i,t in enumerate([rl.random()*6 for _ in range(rl.randint(1,3))])]
        else: B.box('kraft',-.3,-.2,.003,.3,.2,.012,LR(x,y,rl.random()*6))
    for _ in range(D(60)): fdec(rl.choice(('d_stain0','d_stain2','d_peel','d_crack0','d_crack1','d_peel','d_scuff1')),rl.uniform(x0+.6,x1-.6),rl.uniform(y0+.6,y1-.6),rl.uniform(.6,1.9),rl.random()*6)
    if k=='store' and rl.random()<.95:               # burst carton
        q=spot(r,.5); q and ([B.box('kraft',-.2,-.15,0,.2,.15,.28,LR(*near(*q,.5),rl.random()*6)) for _ in range(2)],[B.box(rl.choice(('pouch1','pouch2')),-.05,-.07,.004,.05,.07,.018,LR(*near(*q,.9),rl.random()*6)) for _ in range(14)],who('store','squat',q[0]+.7,q[1],face(-1,0)))
for a in RR:                                        # retorts: id plate, pressure sign, leaks, steam
    xs,y,L,r=a[:4]; z=r+.45
    for i,x in enumerate(xs):
        sign(f'a_RT{i%3}',(x-r*.62,y-.12,z-r*.98),'-y',.3); i%2 and sign('w_press',(x+r*.72,y-.12,z-r*.9),'-y',.2)
        fdec('d_stain0',x,y-.9,2.0,rl.random()*6); puddle(x-r-.25,y+L*.5,rl.uniform(.3,.8)); rl.random()<.6 and stream(x-r-.25,y+L*.5,.18)
        if rl.random()<.4: puddle(x,y-1.0,rl.uniform(.5,1.1)); stream(x,y-1.1,.2)
FOG=[]
def plume(x,y,z,w,hh,al):
    for k in range(3): FOG.append((f'f_plume{rl.randint(0,4)}',x+rl.uniform(-.08,.08)*w*k,y-.12*k,z,w*(1+.18*k),hh*(1+.12*k),min(1,al*1.15)))
for a in RR:
    xs,y,L,r=a[:4]; z=r+.45
    for i,x in enumerate(xs):
        v=rl.random()
        if v<.5: plume(x+.02,y+L*.25,z+r+1.45,rl.uniform(2.6,3.8),rl.uniform(3.4,5.0),1)
        if i in OPN.get((round(xs[0],1),round(y,1)),()): plume(x-.1,y-.3,.9,2.8,3.6,.75); FOG.append((f'f_haze{rl.randint(0,2)}',x,y-1.1,.1,4.2,2.2,.42))
        elif v>.8: plume(x+rl.uniform(-.3,.3),y+.1,z+r*.6,1.3,2.0,.55)
for X_,Y_ in((41.7,-5.6),(41.7,-14.4),(-4,102.4),(27,102.4)): plume(X_+16.6,Y_,8.0,3.2,5,.9); plume(X_+18.3,Y_-.3,1.3,2.6,2.8,.6); plume(X_+6.9,Y_,2.6,1.8,2.4,.5)
plume(19.6,26.95,5.4,2.6,4.2,.8); plume(17.6,26.75,4.3,1.0,1.8,.7)
for r in ROOM:
    if r[0] in('hot','raw','cold','line'):
        for _ in range(int(AREA(r)/(75 if r[0]=='hot' else 170))): FOG.append((f'f_haze{rl.randint(0,2)}',rl.uniform(r[2]+2,r[4]-2),rl.uniform(r[3]+2,r[5]-2),rl.uniform(0,1.2),rl.uniform(6,10),rl.uniform(2.2,3.6),.13 if r[0]=='hot' else .07))
# ---------- lamps over the pipe runs, condensate drops ----------
for ax,f,a,b in WL:
    if ax=='x' and b-a>8 and f>YS+1:
        for i in range(int((b-a)/6)): u=a+3+6*i; puts(PC.setdefault('lamp',proto(lights)),u,f-.62,0,2.86); B.box('gal',u-.5,f-.62,2.94,u-.46,f,2.97); B.box('gal',u+.46,f-.62,2.94,u+.5,f,2.97)
for _ in range(1500): x,y=rl.uniform(XI,B3),rl.uniform(YS,N4); r=room(x,y)[0]; r in('hot','cold') and lump('waterj',(x,y,.004),rl.uniform(.008,.03),7,4)
for n,L_ in QQ.items():
    me=bpy.data.meshes.new('q'+n); me.from_pydata([p for q in L_ for p in q],[],[(4*i,4*i+1,4*i+2,4*i+3) for i in range(len(L_))]); u=me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv',[c for _ in L_ for c in(0,0,1,0,1,1,0,1)]); me.materials.append(qmat(n)[0]); o=bpy.data.objects.new('q',me); o.visible_shadow=n[:2]!='d_'; sc.collection.objects.link(o)
FO=[]
FM_={}
for n,x,y,z,w,hh,al in FOG:
    key=(n,round(al*10)); 
    if key not in FM_: QM.pop(n,None); FM_[key]=qmat(n,round(al*10)/10 or .05)[0]
    me=bpy.data.meshes.new('fog'); me.from_pydata([(-w/2,0,0),(w/2,0,0),(w/2,0,hh),(-w/2,0,hh)],[],[(0,1,2,3)]); u=me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv',(0,0,1,0,1,1,0,1)); me.materials.append(FM_[key]); o=bpy.data.objects.new('fog',me); o.location=(x,y,z); o.visible_shadow=o.visible_diffuse=o.visible_glossy=False; sc.collection.objects.link(o); FO.append(o)
# ---------- wear map: R grime, G water, B worn-through resin ----------
S_=4; W_,H_=212*20,149*20                            # 5 cm per pixel
up=lambda g:np.asarray(PI.fromarray((np.clip(g,0,1)*255).astype('uint8')).resize((W_,H_),3),'f4')/255
nz=lambda c:up(NR.rand(int(149/c)+2,int(212/c)+2)); n1=.5*nz(6)+.3*nz(2.2)+.2*nz(.8); n2=.5*nz(3)+.3*nz(1)+.2*nz(.35); occi=PI.fromarray((occ0.T*255).astype('uint8')); prox=np.asarray(occi.filter(PF.GaussianBlur(5)).resize((W_,H_),2),'f4')/255; prox2=np.asarray(occi.filter(PF.GaussianBlur(14)).resize((W_,H_),2),'f4')/255
gr_=np.zeros((H_,W_),'f4')+.5; wr=np.zeros((H_,W_),'f4')
px=lambda x,y:(int((x+9)*20),int((y+34)*20))
for k,n_,x0,y0,x1,y1,old in sorted(ROOM,key=lambda r:-AREA(r)):
    a,b=px(x0,y0); c,d=px(x1,y1); s=(slice(b,d),slice(a,c)); base_=dict(office=.05,change=.3,wash=.35,store=.55,plant=.6).get(k,.45)+.5*old; gr_[s]=base_*(.25+.55*n1[s]+1.5*prox[s]*n2[s]); wr[s]=(.2+.8*old)*np.clip(n2[s]*1.1+prox2[s]*.35-.74,0,1)*(k!='office')
wi=PI.new('L',(W_,H_)); wd=PD_.Draw(wi)
for x,y,r in WET:
    for _ in range(7): a,b=px(x+rl.gauss(0,r*.38),y+rl.gauss(0,r*.38)); q=r*20*rl.uniform(.25,.62); wd.ellipse((a-q,b-q*.8,a+q,b+q*.8),fill=255)
for pts,w in WL_: P_=[px(*p) for p in pts]; [wd.ellipse((a-w*14,b-w*14,a+w*14,b+w*14),fill=255) for a,b in P_]; wd.line(P_,fill=255,width=max(3,int(w*26)))
for c,a,b in DR: p,q=px(c,a),px(c,b); wd.line((p,q),fill=150,width=14)
wm=np.asarray(wi.filter(PF.GaussianBlur(3)),'f4')/255*(.62+.75*n2)
dm=np.stack([np.clip(gr_,0,1),np.clip(wm,0,1),np.clip(wr*2.2,0,1)],2); PI.fromarray((dm*255).astype('uint8')[::-1]).save('w/dirt.png'); del dm,gr_,wr,wm,n1,n2,prox,prox2
di=bpy.data.images.load(f'{ROOT}/w/dirt.png'); di.colorspace_settings.name='Non-Color'
def dirty(n,strength=1,wet=1,worn=1,wall=0):
    t=M[n].node_tree; N,L=t.nodes.new,t.links.new; P=next(x for x in t.nodes if x.type=='BSDF_PRINCIPLED'); g=N('ShaderNodeNewGeometry'); mp=N('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1/212,1/149,0); mp.inputs['Location'].default_value=(9/212,34/149,0); L(g.outputs['Position'],mp.inputs[0]); i=N('ShaderNodeTexImage'); i.image=di; L(mp.outputs[0],i.inputs[0]); sp=N('ShaderNodeSeparateColor'); L(i.outputs[0],sp.inputs[0])
    def ma(op,a,b=None,c=None):
        q=N('ShaderNodeMath'); q.operation=op; q.use_clamp=op in('MULTIPLY_ADD',)
        for j,v in enumerate((a,b,c)):
            if v is None: continue
            if isinstance(v,(int,float)): q.inputs[j].default_value=v
            else: L(v,q.inputs[j])
        return q.outputs[0]
    def noise(sc_,d=6): m_=N('ShaderNodeMapping'); m_.inputs['Scale'].default_value=sc_; L(g.outputs['Position'],m_.inputs[0]); q=N('ShaderNodeTexNoise'); q.inputs['Scale'].default_value=1; q.inputs['Detail'].default_value=d; L(m_.outputs[0],q.inputs['Vector']); return q.outputs[0]
    def src(s): I=P.inputs[s]; return I.links[0].from_socket if I.links else None
    def mixc(f,a,b): mx=N('ShaderNodeMix'); mx.data_type='RGBA'; L(f,mx.inputs[0]); (L(a,mx.inputs[6]) if not isinstance(a,str) else setattr(mx.inputs[6],'default_value',lin(a))); mx.inputs[7].default_value=lin(b); return mx.outputs[2]
    col=src('Base Color') or '%02X%02X%02X'%tuple(int(255*min(1,c**(1/2.2))) for c in P.inputs['Base Color'].default_value[:3]); ro=src('Roughness') or P.inputs['Roughness'].default_value
    if wall:
        z=N('ShaderNodeSeparateXYZ'); L(g.outputs['Position'],z.inputs[0]); low=ma('POWER',ma('MAXIMUM',ma('SUBTRACT',1,ma('DIVIDE',z.outputs[2],1.1)),0),1.8); st=ma('MULTIPLY',ma('MAXIMUM',ma('SUBTRACT',noise((7,7,.4)),.5),0),2.2); bl=ma('MAXIMUM',ma('SUBTRACT',noise((1.1,1.1,1.3)),.46),0)
        f=ma('MULTIPLY_ADD',ma('ADD',ma('ADD',ma('MULTIPLY',low,noise((3,3,5))),ma('MULTIPLY',st,.55)),bl),ma('MULTIPLY',ma('ADD',sp.outputs[0],.22),strength),0); L(mixc(f,col,'5E5742'),P.inputs['Base Color']); L(ma('ADD',ro,ma('MULTIPLY',f,.35)),P.inputs['Roughness']); return
    nn=noise((9,9,9)); nf=noise((38,38,38),4)
    wn=ma('MULTIPLY_ADD',ma('SUBTRACT',ma('ADD',sp.outputs[2],ma('MULTIPLY',nn,.45)),.62),9*worn,0); c=mixc(wn,col,'8C8A80')
    gm=ma('MULTIPLY_ADD',sp.outputs[0],ma('MULTIPLY',ma('ADD',nn,ma('MULTIPLY',nf,.6)),.72*strength),0); c=mixc(gm,c,'2C2A1E')
    wt=ma('MULTIPLY_ADD',ma('SUBTRACT',ma('ADD',sp.outputs[1],ma('MULTIPLY',nn,.24)),.46),14*wet,0); wd_=ma('MULTIPLY',wt,.42); c=mixc(wd_,c,'10140E'); L(c,P.inputs['Base Color'])
    rr=ma('ADD',ro,ma('ADD',ma('MULTIPLY',gm,.3),ma('MULTIPLY',wn,.25))); inv=ma('SUBTRACT',1,wt); L(ma('ADD',ma('MULTIPLY',rr,inv),ma('MULTIPLY',wt,.03)),P.inputs['Roughness'])
    cw=P.inputs['Coat Weight'].default_value; L(ma('MAXIMUM',ma('MULTIPLY',ma('MULTIPLY',cw,ma('SUBTRACT',1,wn)),ma('SUBTRACT',1,gm)),wt),P.inputs['Coat Weight']); P.inputs['Coat Roughness'].default_value=.05
    for b in[x for x in t.nodes if x.type=='BUMP']: L(ma('MULTIPLY',inv,b.inputs['Strength'].default_value),b.inputs['Strength'])
dirty('floor',1.0); dirty('fgrey',.9); dirty('asph',.7,1,0)
for n in('tile','ftile','ctA','ctB'): n in M and dirty(n,.55,.6 if n[0]!='c' else 0,0)
for n in('pa','pb','pc'): dirty(n,1.0,wall=1)
for n in('evap','white','cap','gal','clad'): dirty(n,.7,wall=1)
print('PEOPLE',NP[0],'PROPS',len([o for o in sc.objects if o.name[:2]=='pp']),'SIGNS',sum(len(v) for n,v in QQ.items() if n[:2]!='d_'),'DECALS',sum(len(v) for n,v in QQ.items() if n[:2]=='d_'),'FOG',len(FO),'MESH',flush=True); json.dump(PPL,open('w/people.json','w'))
