def rack(name,fill,seed,foods=('food','food','food2','food3'),st='steel'):
    rn=random.Random(seed); g=G(); w,d,H=.74,.62,1.86
    for x in(-w/2,w/2):
        for y in(-d/2,d/2): g.box(st,x-.015,y-.015,.14,x+.015,y+.015,H)
    for z in(.15,H): 
        for y in(-d/2,d/2): g.box(st,-w/2,y-.015,z-.015,w/2,y+.015,z+.015)
        for x in(-w/2,w/2): g.box(st,x-.015,-d/2,z-.015,x+.015,d/2,z+.015)
    g.box(st,-.012,-d/2,H-.012,.012,d/2,H+.012)
    for x in(-w/2,w/2):
        for y in(-d/2,d/2): g.cyl('caster',(x-.02,y,.065),(x+.02,y,.065),.065,18); g.box('dsteel',x-.028,y-.03,.09,x+.028,y+.03,.145)
        g.cyl(st,(x*1.1,-d/2,1.0),(x*1.1,d/2,1.0),.013,8)
    for i in range(10):
        z=.27+i*.158
        LOX.nl+=1
        for y in(-d/2+.02,d/2-.02): g.box(st,-w/2,y-.012,z-.012,w/2,y+.012,z)
        for x in(-w/2+.02,w/2-.02): g.box(st,x-.012,-d/2,z-.012,x+.012,d/2,z)
        LOX.nl-=1
        if rn.random()>fill: continue
        a,b,t=w/2-.035,d/2-.03,.085
        g.l('dsteel',[(-a,-b,z),(a,-b,z),(a,b,z),(-a,b,z),(-a,-b,z+t),(a,-b,z+t),(a,b,z+t),(-a,b,z+t)],BF[2:],False); LOX.nl+=1; g.box('dsteel',-a,-b,z,a,b,z+.006)
        for q in((-a,-b,-a+.006,b),(a-.006,-b,a,b),(-a,-b,a,-b+.006),(-a,b-.006,a,b)): g.box(st,q[0],q[1],z,q[2],q[3],z+t)
        for q in((-a-.012,-b-.012,-a,b+.012),(a,-b-.012,a+.012,b+.012),(-a,-b-.012,a,-b),(-a,b,a,b+.012)): g.box(st,q[0],q[1],z+t-.006,q[2],q[3],z+t)
        LOX.nl-=1
        if rn.random()<.88:
            LOF=rn; n,m_=16,13; v=[(-a+.01+(2*a-.02)*i/n,-b+.01+(2*b-.02)*j/m_,z+.055+rn.random()*.035-(.02 if i in(0,n) or j in(0,m_) else 0)) for i in range(n+1) for j in range(m_+1)]
            fo_=rn.choice(foods); g.hid(fo_,v,[(i*(m_+1)+j,(i+1)*(m_+1)+j,(i+1)*(m_+1)+j+1,i*(m_+1)+j+1) for i in range(n) for j in range(m_)],True); g.l(fo_,[(-a,-b,z+.07),(a,-b,z+.07),(a,b,z+.07),(-a,b,z+.07)],[(0,1,2,3)],False)
    if seed%2 and 0: g.box('yel',-.02,-d/2-.018,1.3,.06,-d/2-.016,1.42)
    return g.objs(name,0)
TH={k:[rack(f'{k}{i}',f,i,fo,st) for i,f in enumerate((.95,1,.85,.6,.9))] for k,fo,st in(('mix',('chick','fillet','red_m','food'),'steel'),('red',('red_m','red_m','food3'),'steelc'),('fish',('fillet',),'steelc'),('chick',('chick','chick','food'),'steelc'),('mince',('food2','food3','food'),'steelc'))}; RV=TH['mix']
def put(x,y,rot=0,v=None):
    i_=v if v is not None else random.choice(range(5)); k_='mix'
    if YA<y<YC:
        for a_,b_ in zip(('red','fish','chick','mince'),range(4)):
            if X[b_]<x<X[b_+1]: k_=a_
    for o in TH[k_][i_]:
        n=bpy.data.objects.new('rk',o.data); n.location=(x+random.uniform(-.03,.03),y+random.uniform(-.03,.03),0); n.rotation_euler=(0,0,rot+random.uniform(-.035,.035)); sc.collection.objects.link(n)
H2=math.pi/2
