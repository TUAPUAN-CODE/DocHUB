# ===== realism layer: materials and helpers (own random stream, so the layout stays identical) =====
rx=random.Random(99)
def nodes(m): t=m.node_tree; return t,t.nodes.new,t.links.new,next(x for x in t.nodes if x.type=='BSDF_PRINCIPLED')
def vmat(n,c1,c2,rough=.5,metal=0,scale=8,bump=.3,dist=.006,isl=.25,coat=0,stretch=(1,1,1),rv=.12,sss=0):
    """two-tone noise colour + brightness per mesh island + bump"""
    m=mat(n,c1,rough,metal,coat=coat); t,N,L,P=nodes(m); g=N('ShaderNodeNewGeometry'); mp=N('ShaderNodeMapping'); mp.inputs['Scale'].default_value=[scale*k for k in stretch]
    L(g.outputs['Position'],mp.inputs[0]); nz=N('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=1; nz.inputs['Detail'].default_value=6; L(mp.outputs[0],nz.inputs['Vector'])
    ra=N('ShaderNodeMapRange'); ra.inputs[1].default_value=.3; ra.inputs[2].default_value=.7; L(nz.outputs[0],ra.inputs[0])
    mx=N('ShaderNodeMix'); mx.data_type='RGBA'; L(ra.outputs[0],mx.inputs[0]); mx.inputs[6].default_value=lin(c1); mx.inputs[7].default_value=lin(c2)
    hs=N('ShaderNodeHueSaturation'); r=N('ShaderNodeMapRange'); r.inputs[3].default_value=1-isl; r.inputs[4].default_value=1+isl; L(g.outputs['Random Per Island'],r.inputs[0]); L(r.outputs[0],hs.inputs['Value']); L(mx.outputs[2],hs.inputs['Color']); L(hs.outputs[0],P.inputs['Base Color'])
    q=N('ShaderNodeMapRange'); q.inputs[3].default_value=max(.02,rough-rv); q.inputs[4].default_value=rough+rv; L(nz.outputs[0],q.inputs[0]); L(q.outputs[0],P.inputs['Roughness'])
    b=N('ShaderNodeBump'); b.inputs['Strength'].default_value=bump; b.inputs['Distance'].default_value=dist; L(nz.outputs[0],b.inputs['Height']); L(b.outputs[0],P.inputs['Normal'])
    if sss: P.inputs['Subsurface Weight'].default_value=sss; P.inputs['Subsurface Radius'].default_value=(.02,.008,.004)
    return m
vmat('steel','D6DADC','C6CBCE',.33,.82,3,.05,.003,.1,stretch=(1,1,26),rv=.1); vmat('steelc','C4D0DB','B5C2CF',.33,.82,3,.05,.003,.1,stretch=(1,1,26),rv=.1)
vmat('dsteel','AEB3B7','9EA4A8',.4,.8,4,.05,.003,.12,stretch=(1,1,16)); vmat('gal','A3A9AC','8C9295',.45,.9,9,.05,.003,.1); vmat('clad','D3D7D9','C9CED1',.3,.85,.8,.0,.001,.05,rv=.04)
vmat('food','C08474','96564A',.32,0,26,.9,.02,.15,sss=.15); vmat('food2','C09A82','A07560',.38,0,30,1,.02,.12,sss=.1); vmat('food3','7E2F28','561A16',.3,0,34,1,.025,.15,sss=.12)
vmat('red_m','74231F','4C1210',.28,0,22,.8,.02,.18,sss=.15); vmat('fillet','E2CFC2','C99E8E',.25,0,16,.5,.015,.1,sss=.2); vmat('chick','E6BFA0','D69482',.3,0,14,.7,.02,.14,sss=.2)
vmat('loaf','8A5A3B','5F3A25',.5,0,40,1,.01,.12); vmat('gravy','5E3C24','402817',.12,0,60,1,.01,.2)
vmat('cart1','A08058','8E7049',.82,0,5,.12,.004,.16); vmat('cart2','AB8B63','987A52',.82,0,5,.12,.004,.16); vmat('wood','B79A70','8C6E48',.75,0,3,.4,.006,.18,stretch=(1,9,6))
vmat('fgrey','777C7E','62686B',.34,0,.5,.12,.004,0,coat=.25,rv=.14); vmat('asph','33363A','25282B',.88,0,14,.8,.02,0); vmat('curb','9A9C9A','838684',.85,0,6,.4,.01,.08)
vmat('belt','234D86','1E4376',.42,0,3,.1,.003,.04); mat('belt2','173A68',.5); vmat('blue','2A5790','244C80',.38,0,5,.1,.003,.08); vmat('red','9E2A24','8A211C',.42,0,5,.1,.003,.06); vmat('yel','D3A21F','BF9018',.42,0,5,.1,.003,.06)
vmat('lock','7089A0','647C92',.4,.2,4,.08,.003,.1); mat('tape','CDB98C',.2,coat=.5); mat('film','F2F7FA',.12); mat('foil','D5D8DB',.22,.9); mat('exitg','1E9A55',.4,em=.5); mat('foam_b','16171A',.95); mat('tyre','0E0E0F',.7); mat('belt_g','F0F2F0',.45)
for n,c in(('fw','E9EAE6'),('fy','D8B545'),('fb','3C6496'),('fr','9C3A33')): vmat(n,c,c,.35,.15,18,.7,.012,.08)
mat('tube','F4F7F8',.35,em=.35); mat('led','3BE07A',.3,em=1.1); mat('beacon','B01C14',.12,coat=.6); mat('screen','B4C8D6',.2,em=.8); mat('baseplate','1B1E22',.42,.3); mat('ground','14171B',.62); vmat('ctA','4E5D6B','465563',.95,0,60,.5,.01,.03); vmat('ctB','566674','4D5D6B',.95,0,60,.5,.01,.03); mat('basin','8B9195',.25,1)
for n,a in(('film',.07),('tyre',.13)): next(x for x in M[n].node_tree.nodes if x.type=='BSDF_PRINCIPLED').inputs['Alpha'].default_value=a
# floor: muted resin + orange-peel grain, still using the painted wear map
t,N,L,P=nodes(M['floor']); src=P.inputs['Base Color'].links[0].from_socket; hs=N('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value=.95; hs.inputs['Value'].default_value=.62; L(src,hs.inputs['Color']); L(hs.outputs[0],P.inputs['Base Color'])
g=N('ShaderNodeNewGeometry'); nz=N('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=7; nz.inputs['Detail'].default_value=7; L(g.outputs['Position'],nz.inputs['Vector']); b=N('ShaderNodeBump'); b.inputs['Strength'].default_value=.1; b.inputs['Distance'].default_value=.006; L(nz.outputs[0],b.inputs['Height']); L(b.outputs[0],P.inputs['Normal']); L(b.outputs[0],P.inputs['Coat Normal']); P.inputs['Coat IOR'].default_value=1.5; P.inputs['Coat Roughness'].default_value=.12
mat('cove','4E7336',.25,coat=.5)
def text(*a,**k): pass                       # no lettering anywhere in the picture
def ltext(*a,**k): pass
def heap(mt,R,x0,y0,x1,y1,z,amp=.12,n=9):      # lumpy pile of product
    k=[[rx.random() for _ in range(n+1)] for _ in range(n+1)]
    v=[tuple(R@Vector((x0+(x1-x0)*i/n,y0+(y1-y0)*j/n,z+amp*(k[i][j]*.7+.9*math.sin(pi*i/n)*math.sin(pi*j/n)-.35)))) for i in range(n+1) for j in range(n+1)]
    B.hid(mt,v,[(i*(n+1)+j,(i+1)*(n+1)+j,(i+1)*(n+1)+j+1,i*(n+1)+j+1) for i in range(n) for j in range(n)],True)
    m=6 if (x1-x0)>1 else 4; w=[tuple(R@Vector((x0+(x1-x0)*i/m,y0+(y1-y0)*j/m,z+amp*(.9*math.sin(pi*i/m)*math.sin(pi*j/m)+.12*math.sin(i*5.1+j*3.7))))) for i in range(m+1) for j in range(m+1)]
    B.l(mt,w,[(i*(m+1)+j,(i+1)*(m+1)+j,(i+1)*(m+1)+j+1,i*(m+1)+j+1) for i in range(m) for j in range(m)],True)
def lathe(mt,x,y,z,pr,n=40,d=1):               # surface of revolution around a y axis
    m_=len(pr); v=[(x+r*math.cos(k*math.tau/n),y+d*q,z+r*math.sin(k*math.tau/n)) for q,r in pr for k in range(n)]
    B.lat(mt,v,m_,n)
def lump(mt,p,r,n=8,m=5):                       # irregular piece of meat
    sx,sy,sz=rx.uniform(1.0,1.7),rx.uniform(.7,1.1),rx.uniform(.5,.75); a0=rx.random()*6.3; v=[];f=[]
    for i in range(m+1):
        for j in range(n):
            a=pi*i/m; b=j*math.tau/n; q=r*(rx.uniform(.78,1.15) if 0<i<m else 1); X_,Y_=q*sx*math.sin(a)*math.cos(b),q*sy*math.sin(a)*math.sin(b)
            v.append((p[0]+X_*math.cos(a0)-Y_*math.sin(a0),p[1]+X_*math.sin(a0)+Y_*math.cos(a0),p[2]+q*sz*math.cos(a)))
    for i in range(m):
        for j in range(n): f.append((i*n+j,(i+1)*n+j,(i+1)*n+(j+1)%n,i*n+(j+1)%n))
    B.hid(mt,v,f,True)
    if LOX.mv: M=Matrix.Translation(p)@Matrix.Rotation(a0,4,'Z')@Matrix.Diagonal((r*sx,r*sy,r*sz,1)); LOX.rec('lump',mt,M,p)
    elif r>.022: w=[(p[0]+(X_*math.cos(a0)-Y_*math.sin(a0)),p[1]+(X_*math.sin(a0)+Y_*math.cos(a0)),p[2]+Z_) for X_,Y_,Z_ in((r*sx,0,0),(0,r*sy,0),(-r*sx,0,0),(0,-r*sy,0),(0,0,r*sz))]; B.l(mt,w,[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],True)
def fishy(S):                                   # tapered body, tail, dorsal fin, eyes
    if LOX.mv: LOX.rec('fish','fish',S.copy(),S.translation); LOX.nl+=1; k_=LOX.mv; LOX.mv=None; fishy_(S); LOX.nl-=1; LOX.mv=k_; return
    fishy_(S)
def fishy_(S):
    pr=((-.27,.004,.004),(-.23,.03,.032),(-.14,.05,.058),(0,.052,.06),(.12,.034,.038),(.2,.012,.018)); n=8
    v=[tuple(S@Vector((x,a*math.cos(k*math.tau/n),.055+b_*math.sin(k*math.tau/n)))) for x,a,b_ in pr for k in range(n)]
    B.add('fish',v,[(i*n+k,(i+1)*n+k,(i+1)*n+(k+1)%n,i*n+(k+1)%n)[::-1] for i in range(5) for k in range(n)],True)
    B.add('fish',[tuple(S@Vector(p)) for p in((.19,-.01,.05),(.31,-.08,.045),(.27,0,.05),(.31,.08,.045),(.19,.01,.05),(-.05,.05,.07),(.05,.1,.05),(.07,.045,.065))],[(0,1,2),(2,3,4),(0,2,4),(5,6,7)])
    for s in(-1,1): ball('black',tuple(S@Vector((-.215,s*.028,.066))),.007)
