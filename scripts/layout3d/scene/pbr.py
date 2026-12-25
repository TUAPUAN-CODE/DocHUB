# ===== photo-scanned surfaces (Poly Haven, CC0) projected in world space =====
ST=json.load(open('src/texture-stats.json')); IM={}
def bimg(t,f,sc_,sp,rot=(0,0,0)):
    N,L=t.nodes.new,t.links.new; g=N('ShaderNodeNewGeometry'); mp=N('ShaderNodeMapping'); mp.inputs['Scale'].default_value=[1/s for s in(sc_ if isinstance(sc_,tuple) else(sc_,)*3)]; mp.inputs['Rotation'].default_value=rot
    L(g.outputs['Position'],mp.inputs[0]); i=N('ShaderNodeTexImage'); k=(f,sp)
    if k not in IM: IM[k]=bpy.data.images.load(f'{ROOT}/assets/ph/t/{f}.jpg',check_existing=False); IM[k].colorspace_settings.name=sp
    i.image=IM[k]; i.projection='BOX'; i.projection_blend=.15; L(mp.outputs[0],i.inputs[0]); return i.outputs[0]
def tmat(n,col,tx,size=2,con=.6,r=(.3,.5),metal=0,bump=.3,dist=.004,isl=.08,coat=0,rtx=None,base=None,rot=(0,0,0),rs=None):
    """col x photographed luminance, photographed roughness and height"""
    m=mat(n,col,sum(r)/2,metal,coat=coat); t=m.node_tree; N,L=t.nodes.new,t.links.new; P=next(x for x in t.nodes if x.type=='BSDF_PRINCIPLED'); rtx=rtx or tx; rs=rs or size
    bw=N('ShaderNodeRGBToBW'); L(bimg(t,tx+'_d',size,'sRGB',rot),bw.inputs[0]); mu=ST[tx+'_d'][0]
    q=N('ShaderNodeMath'); q.operation='MULTIPLY_ADD'; q.inputs[1].default_value=con/mu; q.inputs[2].default_value=1-con; L(bw.outputs[0],q.inputs[0])
    g=N('ShaderNodeNewGeometry'); ir=N('ShaderNodeMapRange'); ir.inputs[3].default_value=1-isl; ir.inputs[4].default_value=1+isl; L(g.outputs['Random Per Island'],ir.inputs[0]); q2=N('ShaderNodeMath'); q2.operation='MULTIPLY'; L(q.outputs[0],q2.inputs[0]); L(ir.outputs[0],q2.inputs[1])
    hs=N('ShaderNodeHueSaturation'); L(q2.outputs[0],hs.inputs['Value'])
    if base: L(base(t),hs.inputs['Color'])
    else: hs.inputs['Color'].default_value=lin(col)
    L(hs.outputs[0],P.inputs['Base Color'])
    s_=ST[rtx+'_r']; mr=N('ShaderNodeMapRange'); mr.inputs[1].default_value=s_[1]; mr.inputs[2].default_value=max(s_[2],s_[1]+.05); mr.inputs[3].default_value,mr.inputs[4].default_value=r; rb=N('ShaderNodeRGBToBW'); L(bimg(t,rtx+'_r',rs,'Non-Color',rot),rb.inputs[0]); L(rb.outputs[0],mr.inputs[0]); L(mr.outputs[0],P.inputs['Roughness'])
    if bump:
        hb=N('ShaderNodeRGBToBW'); L(bimg(t,tx+'_h',size,'Non-Color',rot),hb.inputs[0]); b=N('ShaderNodeBump'); b.inputs['Strength'].default_value=bump; b.inputs['Distance'].default_value=dist; L(hb.outputs[0],b.inputs['Height']); L(b.outputs[0],P.inputs['Normal'])
        if coat: L(b.outputs[0],P.inputs['Coat Normal'])
    return m
OK='oak_veneer_01'; BC='brushed_concrete'
tmat('steel','CDD0D2',OK,1.1,.10,(.2,.42),1,.05,.0008,.07,rtx=BC,rs=2.2); tmat('steelc','C3CCD4',OK,1.1,.10,(.2,.42),1,.05,.0008,.07,rtx=BC,rs=2.2)
tmat('dsteel','B4B8BB',OK,.8,.14,(.28,.5),1,.05,.0008,.08,rtx=BC,rs=1.6); tmat('gal','A9AFB2','brushed_concrete_2',.8,.35,(.34,.55),.9,.05,.001,.08)
tmat('clad','D6D9DA',BC,2.5,.08,(.14,.34),1,.12,.004,.04); tmat('duct','CDD2D4','brushed_concrete_2',.9,.4,(.32,.55),.8,.06,.001,.06); tmat('copper','B06A42',BC,.6,.4,(.18,.42),1,.1,.001,.08)
tmat('fgrey','83868A',BC,5,.85,(.22,.5),0,.35,.004,0,coat=.15); tmat('asph','3E4144','asphalt_04',4,.7,(.7,.95),0,.8,.012,0); tmat('curb','A3A4A0','brushed_concrete_2',2,.8,(.7,.9),0,.5,.006,.06)
tmat('wood','B08F66','raw_plank_wall',2.4,.8,(.6,.85),0,.5,.005,.15); tmat('oak','C2A27A',OK,1.6,.8,(.35,.55),0,.1,.001,.03)
tmat('cart1','A47D54','plywood',1.4,.45,(.72,.92),0,.3,.0015,.14); tmat('cart2','AE8A62','plywood',1.4,.45,(.72,.92),0,.3,.0015,.14)
tmat('blue','2B5C94','blue_metal_plate',2.2,.35,(.28,.5),0,.2,.002,.06,rtx=BC,coat=.2); tmat('red','9B231B',BC,1.5,.35,(.25,.48),0,.1,.001,.05,coat=.25); tmat('yel','D9A21A',BC,1.5,.4,(.3,.52),0,.1,.001,.05,coat=.15); tmat('greenp','2F7A4A',BC,1.5,.35,(.28,.5),0,.1,.001,.05,coat=.2)
tmat('evap','DDE0E0',BC,2.5,.14,(.3,.5),.0,.08,.001,.03); tmat('white','E9EAE8',BC,2,.12,(.28,.48),0,.08,.001,.03); tmat('ftile','DADDDC',BC,3,.15,(.1,.3),0,.1,.001,0,coat=.3); tmat('cap','C9CDCF',BC,1.5,.15,(.25,.45),.95,.05,.001,.05)
tmat('lock','6D859C',BC,1.5,.25,(.3,.5),.1,.05,.001,.05); tmat('pipeb','1D1F21','clean_asphalt',.6,.6,(.7,.92),0,.5,.004,.06); tmat('foam_b','191A1C','clean_asphalt',.6,.6,(.75,.95),0,.5,.004,.05); tmat('brass','B08A3C',BC,.5,.4,(.2,.42),1,.05,.001,.06); tmat('cast','4F5558','clean_asphalt',.4,.7,(.5,.7),.4,.6,.003,.06)
# resin floor: painted wear map x scanned trowelled concrete under a clear coat
def fb(t):
    N,L=t.nodes.new,t.links.new; g=N('ShaderNodeNewGeometry'); mp=N('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1/212,1/149,1); mp.inputs['Location'].default_value=(9/212,34/149,0); i=N('ShaderNodeTexImage'); i.image=bpy.data.images.load(f'{ROOT}/src/floor-wear.jpg'); L(g.outputs['Position'],mp.inputs[0]); L(mp.outputs[0],i.inputs[0])
    h_=N('ShaderNodeHueSaturation'); h_.inputs['Saturation'].default_value=.8; h_.inputs['Value'].default_value=.72; L(i.outputs[0],h_.inputs['Color']); return h_.outputs[0]
m=tmat('floor','4E7A38',BC,4.5,.8,(.16,.5),0,.3,.0025,0,coat=.45,base=fb); P=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'); P.inputs['Coat Roughness'].default_value=.09; P.inputs['Coat IOR'].default_value=1.5
# joined wall panels keep their profile, add scanned smudges to the gloss
for n in('pa','pb','pc'):
    t=M[n].node_tree; P=next(x for x in t.nodes if x.type=='BSDF_PRINCIPLED'); s_=ST[BC+'_r']; mr=t.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value,mr.inputs[2].default_value,mr.inputs[3].default_value,mr.inputs[4].default_value=s_[1],s_[2],.2,.46; t.links.new(bimg(t,BC+'_r',3,'Non-Color'),mr.inputs[0]); t.links.new(mr.outputs[0],P.inputs['Roughness'])
vmat('food','A65A48','6E2C22',.3,0,38,.9,.012,.3,sss=.12); vmat('food2','A67358','7A4633',.34,0,38,.9,.012,.3,sss=.1); vmat('fat','D9B3A2','B98472',.3,0,30,.6,.01,.2,sss=.2)
_heap=heap; ry=random.Random(5)
def heap(mt,R,x0,y0,x1,y1,z,amp=.12,n=9):
    """product pile; mince gets real extruded strands lying over the pile"""
    if mt not in('food','food2','food3'): return _heap(mt,R,x0,y0,x1,y1,z,amp,n)
    _heap(mt,R,x0,y0,x1,y1,z,amp,n); A_=(x1-x0)*(y1-y0)
    for _ in range(min(2600,int(A_*(520 if A_>1 else 900)))):
        u,v_=ry.random(),ry.random(); x=x0+.05+(x1-x0-.1)*u; y=y0+.05+(y1-y0-.1)*v_; zz=z+amp*(.9*math.sin(pi*u)*math.sin(pi*v_)+ry.uniform(-.05,.3)); a=ry.random()*6.28; L=ry.uniform(.07,.19)*(1 if A_>1 else .5); r=.017 if A_>1 else .011; pts=[]
        for k in range(5): pts.append((x,y,zz)); a+=ry.uniform(-.8,.8); x=min(x1-.03,max(x0+.03,x+math.cos(a)*L/4)); y=min(y1-.03,max(y0+.03,y+math.sin(a)*L/4)); zz+=ry.uniform(-.02,.012)
        P_=[R@Vector(p) for p in pts]; vs=[];m_=6
        for i,p in enumerate(P_):
            d=(P_[min(i+1,4)]-P_[max(i-1,0)]).normalized(); w1=d.cross(Vector((0,0,1))).normalized(); w2=d.cross(w1); q=r*(.55 if i in(0,4) else 1); vs+=[tuple(p+(w1*math.cos(k*math.tau/m_)+w2*math.sin(k*math.tau/m_))*q) for k in range(m_)]
        B.hid('fat' if ry.random()<.16 else mt,vs,[(i*m_+k,i*m_+(k+1)%m_,(i+1)*m_+(k+1)%m_,(i+1)*m_+k) for i in range(4) for k in range(m_)]+[tuple(range(m_)),tuple(range(4*m_,5*m_))],True)
