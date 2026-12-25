# ---------- materials ----------
def lin(h):
    v=[int(h[i:i+2],16)/255 for i in(0,2,4)]; return [((c+.055)/1.055)**2.4 if c>.04045 else c/12.92 for c in v]+[1]
M={}
COL={}
def mat(n,col,rough=.4,metal=0,em=0,coat=0,noise=None,bump=0):
    COL[n]=(col,rough,metal,em)
    m=bpy.data.materials.new(n); 
    try: m.use_nodes=True
    except Exception: pass
    t=m.node_tree; p=next(x for x in t.nodes if x.type=='BSDF_PRINCIPLED'); I=p.inputs
    I['Base Color'].default_value=lin(col); I['Roughness'].default_value=rough; I['Metallic'].default_value=metal
    if coat: I['Coat Weight'].default_value=coat; I['Coat Roughness'].default_value=.06
    if em: I['Emission Color'].default_value=lin(col); I['Emission Strength'].default_value=em
    if noise:
        g=t.nodes.new('ShaderNodeNewGeometry'); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=noise
        nz=t.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=1; nz.inputs['Detail'].default_value=4
        t.links.new(g.outputs['Position'],mp.inputs[0]); t.links.new(mp.outputs[0],nz.inputs['Vector'])
        r=t.nodes.new('ShaderNodeMapRange'); r.inputs[3].default_value=rough-.12; r.inputs[4].default_value=rough+.14
        t.links.new(nz.outputs[0],r.inputs[0]); t.links.new(r.outputs[0],I['Roughness'])
        b=t.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=bump; b.inputs['Distance'].default_value=.004
        t.links.new(nz.outputs[0],b.inputs['Height']); t.links.new(b.outputs[0],I['Normal'])
    M[n]=m; return m
mat('panel','F3F5F5',.36,noise=(3,3,3),bump=.25); mat('seam','8E9697',.6); mat('foam','E3CF9A',.9)
mat('steel','DDE1E4',.38,.8,noise=(3,3,90),bump=.08); mat('dsteel','B4B9BD',.4,.8,noise=(4,4,60),bump=.08)
mat('rub','151617',.6); mat('black','0C0D0F',.25); mat('evap','DDE1E1',.4); mat('fan','23272A',.5)
mat('pipe','D9DCDC',.5); mat('pipeb','24282B',.6); mat('white','F4F6F6',.4); mat('red','B3201C',.4); mat('blue','2B5FA8',.4); mat('yel','E4B21C',.4)
mat('tube','EAF4FF',.3,em=float(A.get('tube',14))); mat('led','38FF6A',.3,em=5); mat('slab','3A3D40',.6); mat('caster','C9CBCB',.5)
mat('food','C79A82',.6,noise=(45,45,45),bump=1); mat('food2','D9BC9B',.6,noise=(45,45,45),bump=1); mat('food3','A9705C',.55,noise=(45,45,45),bump=1); mat('plaque','20262C',.4)
mat('cove','6B9640',.22,coat=.4)
g=mat('glass','DCEBEA',.03); q=next(x for x in g.node_tree.nodes if x.type=='BSDF_PRINCIPLED'); q.inputs['Alpha'].default_value=.22
def img(m,f,scale,off,space='sRGB'):
    t=m.node_tree; g=t.nodes.new('ShaderNodeNewGeometry'); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=scale; mp.inputs['Location'].default_value=off
    i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(f'{ROOT}/src/{f}'); i.image.colorspace_settings.name=space
    t.links.new(g.outputs['Position'],mp.inputs[0]); t.links.new(mp.outputs[0],i.inputs[0]); return i
m=mat('floor','5E9A45',.2,coat=1); P=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'); P.inputs['Coat IOR'].default_value=1.75; P.inputs['Coat Roughness'].default_value=.07; s=(1/212,1/149,1); o=(9/212,34/149,0)
m.node_tree.links.new(img(m,'floor-wear.jpg',s,o).outputs[0],P.inputs['Base Color']); r=img(m,'floor-rough.jpg',s,o,'Non-Color'); m.node_tree.links.new(r.outputs[0],P.inputs['Roughness'])
m=mat('plate','CDD2D5',.36,.8); P=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'); i=img(m,'floor-plate.jpg',(2.4,2.4,1),(0,0,0),'Non-Color')
b=m.node_tree.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=.9; b.inputs['Distance'].default_value=.03; m.node_tree.links.new(i.outputs[0],b.inputs['Height']); mx=m.node_tree.nodes.new('ShaderNodeMapRange'); mx.inputs[3].default_value=.32; mx.inputs[4].default_value=.85; m.node_tree.links.new(i.outputs[0],mx.inputs[0]); m.node_tree.links.new(mx.outputs[0],P.inputs['Base Color']); m.node_tree.links.new(b.outputs[0],P.inputs['Normal'])
m=mat('ground',A.get('bg','17181A'),.2)
# ---------- geometry collector ----------

BF=[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
LOD={}
class LOX_:
    nl=0; tgt=None; mv=None; MV=[]; FAN=[]; BELT=[]; CUPS=[]; TRUCK=[]; ATT=[]; PEOPLE=[]
    def start(s,R,x0,x1,v=.2,slope=0,rot=None): s.mv=dict(d=tuple(R.to_3x3()@Vector((1,0,slope))),R=R.copy(),x0=x0,x1=x1,v=v,rot=rot)
    def stop(s): s.mv=None
    def rec(s,kind,mt,M,p):
        m=s.mv; q=m['R'].inverted()@Vector(p); s.MV.append((kind,mt,[tuple(r) for r in M],m['d'],q.x-m['x0'],m['x1']-m['x0'],m['v'],m['rot'])); return True
    def mvbox(s,mt,b,R):
        if s.mv is None: return False
        c=Vector(((b[0]+b[3])/2,(b[1]+b[4])/2,(b[2]+b[5])/2)); M=(R or Matrix.Identity(4))@Matrix.Translation(c)@Matrix.Diagonal((b[3]-b[0],b[4]-b[1],b[5]-b[2],1)); return s.rec('box',mt,M,M.translation)
    def mvcyl(s,mt,p,q,r,R):
        if s.mv is None: return False
        L=(q-p).length
        if r<.03 or L<.03: return True
        z=(q-p).normalized(); u=z.orthogonal().normalized(); w=z.cross(u); M=Matrix((u*r,w*r,q-p)).transposed().to_4x4(); M.translation=p; M=(R or Matrix.Identity(4))@M; return s.rec('cyl',mt,M,M.translation)
LOX=LOX_()
class G:
    def __init__(s): s.d={}; s.lo={}
    def add(s,mt,vs,fs,smooth=False):
        V,F,S=s.d.setdefault(mt,([],[],[])); n=len(V); V+=vs; F+=[tuple(i+n for i in f) for f in fs]; S+=[smooth]*len(fs); s.l(mt,vs,fs,smooth)
    def hid(s,mt,vs,fs,smooth=False):
        V,F,S=s.d.setdefault(mt,([],[],[])); n=len(V); V+=vs; F+=[tuple(i+n for i in f) for f in fs]; S+=[smooth]*len(fs)
    def l(s,mt,vs,fs,smooth):
        if LOX.nl: return
        t=LOX.tgt if LOX.tgt is not None else s.lo; V,F,S=t.setdefault(mt,([],[],[])); n=len(V); V+=[tuple(p) for p in vs]; F+=[tuple(i+n for i in f) for f in fs]; S+=[smooth]*len(fs)
    def lat(s,mt,v,N_,n,close=True):               # tube lattice: N_ rings of n points, thinned out
        s.hid(mt,v,[(i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k) for i in range(N_-1) for k in range(n)],True)
        P=[Vector(p) for p in v]; ce=[sum(P[i*n:(i+1)*n],Vector())/n for i in range(N_)]; r=(P[0]-ce[0]).length if N_ else 0; r=max((P[i*n]-ce[i]).length for i in range(N_))
        if r<.0125: return
        keep=[0]
        for i in range(1,N_-1):
            a,b=ce[i]-ce[keep[-1]],ce[i+1]-ce[i]
            if a.length>1e-6 and b.length>1e-6 and a.angle(b)>.32 or abs((P[i*n]-ce[i]).length-(P[keep[-1]*n]-ce[keep[-1]]).length)>.12*r: keep.append(i)
        keep.append(N_-1); m=3 if r<.025 else 4 if r<.05 else 6 if r<.09 else 8 if r<.16 else 12 if r<.45 else 26; m=min(m,n); ix=[round(k*n/m)%n for k in range(m)]
        s.l(mt,[v[i*n+k] for i in keep for k in ix],[(i*m+k,i*m+(k+1)%m,(i+1)*m+(k+1)%m,(i+1)*m+k) for i in range(len(keep)-1) for k in range(m)],True)
    def box(s,mt,x0,y0,z0,x1,y1,z1,R=None):
        x0,x1=sorted((x0,x1));y0,y1=sorted((y0,y1));z0,z1=sorted((z0,z1))
        v=[(x,y,z) for z in(z0,z1) for x,y in((x0,y0),(x1,y0),(x1,y1),(x0,y1))]
        if R: v=[tuple(R@Vector(p)) for p in v]
        
        e=sorted((x1-x0,y1-y0,z1-z0));
        if LOX.mvbox(mt,(x0,y0,z0,x1,y1,z1),R): s.hid(mt,v,BF); return
        if e[1]<.035 or e[2]<.09 or (e[1]<.06 and e[2]<.3): s.hid(mt,v,BF)
        else: s.hid(mt,v,BF); s.l(mt,v,BF if (R or z0>.6) else BF[1:],False)
    def cyl(s,mt,p,q,r,n=16,R=None):
        p,q=Vector(p),Vector(q); a=(q-p).normalized(); u=a.orthogonal().normalized(); w=a.cross(u)
        v=[c+(u*math.cos(k*math.tau/n)+w*math.sin(k*math.tau/n))*r for c in(p,q) for k in range(n)]
        if R: v=[R@c for c in v]
        v=[tuple(c) for c in v]

        s.hid(mt,v,[(k,(k+1)%n,n+(k+1)%n,n+k) for k in range(n)],True); s.hid(mt,v,[tuple(range(n))[::-1],tuple(range(n,2*n))])
        L=(q-p).length
        if LOX.mvcyl(mt,p,q,r,R): return
        if r<.0125 or (L<.05 and r<.13) or (r<.03 and L<.5) or (r<.02 and L<1.2) or L*r<.004: return
        m=3 if r<.025 else 4 if r<.05 else 5 if r<.09 else 7 if r<.16 else 10 if r<.45 else 16 if r<.9 else 24; m=min(m,n)
        w1=[c+(u*math.cos(k*math.tau/m)+w*math.sin(k*math.tau/m))*r for c in(p,q) for k in range(m)]
        if R: w1=[R@c for c in w1]
        w1=[tuple(c) for c in w1]; s.l(mt,w1,[(k,(k+1)%m,m+(k+1)%m,m+k) for k in range(m)],True)
        if r>.06: s.l(mt,w1,[tuple(range(m))[::-1],tuple(range(m,2*m))],False)
    def torus(s,mt,c,R0,r,n=28,m=6,R=None): # axis y
        v=[];f=[]
        for i in range(n):
            a=i*math.tau/n
            for j in range(m):
                b=j*math.tau/m; k=R0+r*math.cos(b); v.append((c[0]+k*math.cos(a),c[1]+r*math.sin(b),c[2]+k*math.sin(a)))
                f.append((i*m+j,i*m+(j+1)%m,((i+1)%n)*m+(j+1)%m,((i+1)%n)*m+j))
        if R: v=[tuple(R@Vector(p)) for p in v]
        s.hid(mt,v,f,True)
        if r<.0165: return
        a=min(n,10 if R0<.4 else 20); w=[]; f2=[]
        for i in range(a):
            q=i*math.tau/a
            for j in range(3): b=j*math.tau/3; k=R0+r*math.cos(b); w.append((c[0]+k*math.cos(q),c[1]+r*math.sin(b),c[2]+k*math.sin(q))); f2.append((i*3+j,i*3+(j+1)%3,((i+1)%a)*3+(j+1)%3,((i+1)%a)*3+j))
        s.l(mt,[tuple(R@Vector(p)) for p in w] if R else w,f2,True)
    def objs(s,name,bev=0):
        L=[]; lo=s.lo; s.lo={}
        for k in list(s.d):
            V,F,S=s.d.pop(k); print('MESH',name+k,len(V)//1000,'k',flush=True) if len(V)>200000 else None
            me=bpy.data.meshes.new(name+k); LOD[me.name]=(k,lo.pop(k,None)); me.from_pydata(V,[],F); me.polygons.foreach_set('use_smooth',S); me.materials.append(M[k]); me.update()
            o=bpy.data.objects.new(name+k,me); L.append(o)
            if bev and k not in('tube','glass','floor','ground','cove','food','food2','food3','fat','black','led'):
                b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=2; b.limit_method='ANGLE'; b.angle_limit=.9
        for k,q in lo.items(): LOD['+%s%d'%(name,len(LOD))]=(k,q)
        return L
B=G()
def text(s,p,size,mt,rot,align='CENTER',ex=.004,font='/usr/share/fonts/opentype/inter/Inter-Bold.otf'):
    c=bpy.data.curves.new('t','FONT'); c.body=s; c.size=size; c.extrude=ex; c.align_x=align; c.align_y='CENTER'; c.font=bpy.data.fonts.load(font,check_existing=True); c.materials.append(M[mt])
    o=bpy.data.objects.new('t',c); o.location=p; o.rotation_euler=rot; sc.collection.objects.link(o)
R_S=(math.pi/2,0,0); R_W=(math.pi/2,0,-math.pi/2)