PALI=[]; TRK_DOCK=[(46.5,-38.4,-math.pi/2,'blue'),(126,-38.4,-math.pi/2,'white'),(180,-38.4,-math.pi/2,'red'),(121,106.4,math.pi/2,'blue')]
REC=[]
vmat('fish','A9B7C0','6F8290',.18,.45,30,.3,.004,.15,coat=.4); vmat('v7','E6BFA0','D69482',.3,0,14,.6,.015,.14,sss=.2)
# ---------- process equipment ----------
def fr(mt,R,x,y,z0,z1,a0,b0,a1,b1):     # open frustum hopper
    v=[(x-a0,y-b0,z0),(x+a0,y-b0,z0),(x+a0,y+b0,z0),(x-a0,y+b0,z0),(x-a1,y-b1,z1),(x+a1,y-b1,z1),(x+a1,y+b1,z1),(x-a1,y+b1,z1)]
    B.add(mt,[tuple(R@Vector(p)) for p in v],[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(3,2,1,0)])
def LR(x,y,rz=0): return Matrix.Translation((x,y,0))@Matrix.Rotation(rz,4,'Z')
def legs(bb,x0,y0,x1,y1,z,t=.04):
    for x in(x0,x1):
        for y in(y0,y1): bb('steel',x-t,y-t,0,x+t,y+t,z)
def panel(R,x,y,z=0):
    z<.3 and REC.append(('panel',R.copy(),x,y))
    bb=lambda m,*a:B.box(m,*a,R); bb('foam_b',x-.3,y-.17,z,x+.3,y+.17,z+.1); bb('steel',x-.35,y-.2,z+.1,x+.35,y+.2,z+1.85); bb('dsteel',x-.31,y-.206,z+.16,x+.31,y-.2,z+1.8)
    bb('black',x-.22,y-.22,z+1.28,x+.22,y-.206,z+1.62); bb('screen',x-.19,y-.224,z+1.31,x+.19,y-.22,z+1.59); bb('yel',x+.06,y-.215,z+.98,x+.2,y-.206,z+1.12); B.cyl('red',P3(R,x+.13,y-.215,z+1.05),P3(R,x+.13,y-.26,z+1.05),.042,14)
    B.cyl('led',P3(R,x-.15,y-.206,z+1.05),P3(R,x-.15,y-.225,z+1.05),.022,10); B.cyl('black',P3(R,x-.05,y-.206,z+1.05),P3(R,x-.05,y-.23,z+1.05),.026,10); bb('black',x+.26,y-.225,z+.6,x+.29,y-.206,z+.8)
    for q_ in(.3,1.6): bb('gal',x-.355,y-.215,z+q_,x-.31,y-.19,z+q_+.1)
    for q_ in range(5): bb('black',x-.16,y-.21,z+.3+q_*.045,x+.16,y-.205,z+.32+q_*.045)
def motor(R,x,y,z,L=.42,r=.13):                 # ribbed gear motor along local y
    B.cyl('blue',P3(R,x,y,z),P3(R,x,y+L,z),r,20); [B.cyl('blue',P3(R,x,y+.05+k*.06,z),P3(R,x,y+.065+k*.06,z),r+.022,20) for k in range(int((L-.1)/.06))]; B.cyl('black',P3(R,x,y+L,z),P3(R,x,y+L+.05,z),r*.95,18); B.box('black',x-.06,y+.12,z+r,x+.06,y+.26,z+r+.08,R)
def conv(R,x0,x1,y,w=.6,z=.95,mt='blue',z2=None):
    REC.append(('conv',R.copy(),x0,x1,y,w,z))
    bb=lambda m,*a:B.box(m,*a,R); z2=z if z2 is None else z2; n=max(1,round((x1-x0)/1.6)); L=math.hypot(x1-x0,z2-z); S=R@Matrix.Translation((x0,y,z))@Matrix.Rotation(-math.atan2(z2-z,x1-x0),4,'Y')
    if mt=='roller':
        for k in range(int(L/.13)): B.cyl('yel',P3(S,.06+k*.13,-w/2,-.03),P3(S,.06+k*.13,w/2,-.03),.045,12)
        z-=0
    else:
        LOX.BELT.append(([tuple(r) for r in S],L,w,mt)); LOX.nl+=1; B.box('belt' if mt=='blue' else mt,0,-w/2,-.03,L,w/2,.012,S)
        if mt=='blue': [B.box('belt2',.05+k*.16,-w/2,.012,.066+k*.16,w/2,.0135,S) for k in range(int(L/.16))]; [B.box('belt_g',0,s*(w/2-.03),.012,L,s*w/2,.05,S) for s in(-1,1)]
        LOX.nl-=1
    motor(S,L-.25,w/2+.05,-.12)
    for s in(-1,1): B.box('steel',0,s*w/2,-.12,L,s*(w/2+.05),.06,S)
    for i in range(n+1):
        t=.04+.92*i/n; x=x0+(x1-x0)*t; q=z+(z2-z)*t
        for s in(-1,1): bb('steel',x-.03,y+s*w/2-.03,0,x+.03,y+s*w/2+.03,q-.08)
        bb('steel',x-.02,y-w/2,.3,x+.02,y+w/2,.34)
def platform(R,x0,y0,x1,y1,z):
    bb=lambda m,*a:B.box(m,*a,R); bb('dsteel',x0,y0,z-.06,x1,y1,z); legs(bb,x0+.06,y0+.06,x1-.06,y1-.06,z-.05)
    for zz in(.5,1.0):
        for a,b in(((x0,y1),(x1,y1)),((x0,y0),(x0,y1)),((x1,y0),(x1,y1))): B.cyl('yel',P3(R,*a,z+zz),P3(R,*b,z+zz),.025,8)
    for p in((x0,y0),(x1,y0),(x0,y1),(x1,y1)): B.cyl('yel',P3(R,*p,z),P3(R,*p,z+1),.025,8)
    k=round(z/.22)
    for i in range(k): bb('dsteel',x0+.1,y0-.26*(k-i),(i+1)*z/k-.04,x0+.9,y0-.26*(k-i)+.27,(i+1)*z/k)
def grinder(x,y,rz=0):
    R=LR(x,y,rz); bb=lambda m,*a:B.box(m,*a,R); bb('steel',-1.1,-.6,.25,1.0,.6,1.35); legs(bb,-1,-.5,.9,.5,.25,.06)
    fr('steel',R,-.1,0,1.35,2.15,.45,.35,1.05,.85); fr('food3',R,-.1,0,1.7,1.95,.6,.5,.8,.65); heap('food3',R,-.95,-.68,.75,.68,1.97,.2)
    B.cyl('dsteel',P3(R,1.0,0,1.0),P3(R,1.75,0,1.0),.3,28); B.cyl('steel',P3(R,1.7,0,1.0),P3(R,1.88,0,1.0),.36,28); B.cyl('black',P3(R,1.88,0,1.0),P3(R,1.89,0,1.0),.27,28)
    for k in range(7): B.cyl('food3',P3(R,1.88,-.16+k*.055,.95+(k%3)*.06),P3(R,2.12,-.16+k*.055,.68),.03,8)
    bb('blue',-1.65,-.4,.4,-1.1,.4,1.1); panel(R,-1.3,.95); buggy(*(R@Vector((2.25,0,0)))[:2],rz)
def buggy(x,y,rz=0,f='food3'):
    R=LR(x,y,rz); fr('steel',R,0,0,.18,.78,.3,.3,.4,.4); heap(f,R,-.375,-.375,.375,.375,.7,.13)
    for sx in(-1,1):
        for sy in(-1,1): B.cyl('caster',P3(R,sx*.26-.025,sy*.26,.08),P3(R,sx*.26+.025,sy*.26,.08),.08,14)
        B.cyl('steel',P3(R,sx*.44,-.38,.76),P3(R,sx*.44,.38,.76),.018,8)
def mixer(x,y,rz=0):
    R=LR(x,y,rz); bb=lambda m,*a:B.box(m,*a,R); n=14; v=[];rr=.8
    pr=[(-rr,2.05)]+[(-rr*math.cos(pi*i/n),1.35-rr*math.sin(pi*i/n)) for i in range(n+1)]+[(rr,2.05)]; m=len(pr)
    for X_ in(-1.25,1.25): v+=[tuple(R@Vector((X_,a,b))) for a,b in pr]
    B.add('steel',v,[(i,i+1,m+i+1,m+i) for i in range(m-1)]+[tuple(range(m)),tuple(range(m,2*m))[::-1]],False)
    heap('food2',R,-1.24,-.78,1.24,.78,1.64,.12,16)
    for s in(-.34,.34):
        B.cyl('dsteel',P3(R,-1.3,s,1.66),P3(R,1.3,s,1.66),.05)
        for k in range(8): B.box('steel',-.04,-.05,-.3,.04,.05,.3,R@Matrix.Translation((-1.05+k*.3,s,1.66))@Matrix.Rotation(k*.8,4,'X')@Matrix.Rotation(.5,4,'Z'))
    legs(bb,-1.15,-.65,1.15,.65,1.0,.06); bb('steel',1.25,-.7,.5,1.95,.7,2.0); bb('blue',1.95,-.3,.7,2.3,.3,1.2)
    for s in(-1,1): bb('steel',-1.3,s*.8-.03,2.03,1.3,s*.8+.03,2.08)
    platform(R,-1.2,1.0,1.2,1.9,.9); panel(R,1.7,-1.05)
def bowl(x,y,rz=0):
    R=LR(x,y,rz); bb=lambda m,*a:B.box(m,*a,R); bb('steel',-1.2,-.9,.12,1.3,.9,.85); B.cyl('dsteel',P3(R,-.3,0,.85),P3(R,-.3,0,1.2),1.0,48); B.cyl('food2',P3(R,-.3,0,1.16),P3(R,-.3,0,1.17),.93,48); [B.torus('food2',(0,0,0),q_,.035,48,6,R@Matrix.Translation((-.3,0,1.165))@Matrix.Rotation(H2,4,'X')) for q_ in(.38,.5,.62,.74,.86)]; B.torus('steel',(0,0,0),.98,.05,48,8,R@Matrix.Translation((-.3,0,1.2))@Matrix.Rotation(H2,4,'X'))
    B.cyl('steel',P3(R,-.3,0,1.1),P3(R,-.3,0,1.4),.25,24); bb('steel',-.2,.05,1.2,.95,.95,1.75); bb('steel',.7,-.9,.85,1.3,.9,1.5); panel(R,1.7,-.4)
def mdmline(x,y,L=19.5):        # large chunk/loaf line: deboner, feed, forming, steam tunnel, cutter
    R=LR(x,y)@Matrix.Diagonal((1,1.55,1.2,1)); bb=lambda m,*a:B.box(m,*a,R)
    fr('steel',R,1.3,0,1.9,3.0,.5,.5,1.3,1.3); heap('food',R,.12,-1.18,2.48,1.18,2.84,.25,14); bb('steel',.2,-1.0,.3,2.9,1.0,1.9); legs(bb,.3,-.9,2.8,.9,.3,.07); bb('blue',-.7,-.5,.4,.2,.5,1.3); [bb('black',-.708,-.4,.5+k*.07,-.7,.4,.53+k*.07) for k in range(10)]; [bb('dsteel',-.72,q-.03,.4,.2,q+.03,1.315) for q in(-.47,.47)]; bb('gal',-.5,-.56,1.0,-.2,-.5,1.22)
    B.cyl('dsteel',P3(R,2.9,0,1.3),P3(R,4.8,0,1.3),.42,30); [B.cyl('steel',P3(R,q,0,1.3),P3(R,q+.1,0,1.3),.52,30) for q in(2.9,3.8,4.7)]
    bb('steel',4.8,-1.1,.35,6.6,1.1,2.3); bb('win',5.1,-1.115,1.2,6.3,-1.1,2.0); bb('dsteel',4.75,-1.15,2.3,6.65,1.15,2.38)
    for s in(-.5,0,.5): B.cyl('steel',P3(R,6.6,s,1.25),P3(R,7.4,s,1.25),.11)
    x0,x1=7.2,15.2; bb('steel',x0,-1.35,.75,x1,1.35,2.15); n=5
    v=[tuple(R@Vector(p)) for X_ in(x0,x1) for p in((X_,-1.35,2.15),(X_,-.8,2.6),(X_,.8,2.6),(X_,1.35,2.15))]; B.add('steel',v,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,2,1,0),(4,5,6,7)])
    for i in range(n):
        a=x0+(x1-x0)*i/n; bb('dsteel',a-.02,-1.38,.72,a+.05,1.38,2.17); [(B.cyl('dsteel',P3(R,a+u_,-1.35,1.5),P3(R,a+u_,-1.375,1.5),.17,24),B.cyl('win',P3(R,a+u_,-1.375,1.5),P3(R,a+u_,-1.385,1.5),.13,24)) for u_ in(.45,1.1)]; bb('dsteel',a+.72,-1.42,1.9,a+.9,-1.35,2.0)
        for s in(-1.2,1.2): bb('steel',a+.1,s-.06,0,a+.22,s+.06,.75)
    for q in(8.6,11.2,13.8): B.cyl('clad',P3(R,q,0,2.55),P3(R,q,0,3.35),.2,24); B.cyl('gal',P3(R,q,0,3.35),P3(R,q,0,3.42),.3,24)
    B.cyl('clad',P3(R,7.4,1.62,2.35),P3(R,15,1.62,2.35),.08); [B.cyl('clad',P3(R,q,1.62,2.35),P3(R,q,1.3,2.1),.05) for q in(8,10,12,14)]
    conv(R,15.2,L,0,1.7,1.05); bb('steel',16.4,-1.15,.9,17.6,1.15,2.2); bb('win',16.55,-1.165,1.35,17.45,-1.15,1.95)
    LOX.start(R,15.4,L-.05,.2)
    for i in range(12):
        for j in range(5): q=17.75+i*.145; bb('loaf',q,-.68+j*.29,1.065,q+.1,-.5+j*.29,1.15)
    LOX.stop(); panel(R,5.7,-1.75); panel(R,12.0,-2.0); platform(R,.2,1.5,2.6,2.5,1.4)
def tomra(x,y):
    R=LR(x,y); bb=lambda m,*a:B.box(m,*a,R); conv(R,-7.5,-1.6,0,1.3,1.0,'blue',1.55)
    bb('white',-1.9,-1.25,.45,2.1,1.25,2.35); legs(bb,-1.7,-1.05,1.9,1.05,.45,.09)
    v=[tuple(R@Vector(p)) for Y_ in(-1.25,1.25) for p in((-1.9,Y_,2.35),(-1.0,Y_,3.05),(1.0,Y_,3.05),(2.1,Y_,2.35))]; B.add('white',v,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(0,3,2,1),(4,5,6,7)])
    bb('blue',-1.92,-1.27,2.0,2.12,1.27,2.2); bb('black',.8,-1.29,1.15,1.6,-1.25,1.75); bb('dsteel',-1.5,-1.275,.7,.4,-1.25,1.85); ltext('TOMRA',R,(-.55,-1.285,1.35),.5,'blue')
    bb('fan',-1.93,-.75,1.45,-1.89,.75,1.85); B.cyl('beacon',P3(R,0,0,3.05),P3(R,0,0,3.3),.08)
    conv(R,2.1,8.0,.35,.8,1.15); conv(R,2.1,5.2,-.7,.5,.75,'cratey')
    LOX.start(R,-7.3,-1.7,.25,.0196/.21)
    for i in range(26): bb('food' if i%3 else 'food2',-7.2+i*.21,-.5+random.random()*.8,1.05+i*.0196,-7.05+i*.21,-.3+random.random()*.8,1.1+i*.0196)
    LOX.start(R,2.3,7.9,.25)
    for i in range(20): q=2.4+i*.27; bb('food',q,.1+random.random()*.3,1.16,q+.17,.25+random.random()*.35,1.21)
    LOX.stop(); buggy(*(R@Vector((5.7,-.7,0)))[:2],0,'food2'); panel(R,-2.6,-1.6); platform(R,-1.6,1.5,1.6,2.4,1.1)
def spout(x,y,rz=0):            # rotary spout-pouch filler/capper in a guarded frame
    R=LR(x,y,rz); bb=lambda m,*a:B.box(m,*a,R); bb('steel',-1.7,-1.5,.15,1.7,1.5,.9); legs(bb,-1.55,-1.35,1.55,1.35,.15,.07); B.cyl('dsteel',P3(R,0,0,.9),P3(R,0,0,1.05),1.2,48); B.cyl('steel',P3(R,0,0,1.05),P3(R,0,0,2.1),.35,28); B.cyl('steel',P3(R,0,0,1.95),P3(R,0,0,2.1),1.0,48)
    for k in range(20):
        LOX.start(R,0,1,.35,0,(0,0)); a=k*math.tau/20; S=R@Matrix.Rotation(a,4,'Z'); B.box('foil',1.0,-.07,1.06,1.05,.07,1.32,S); B.cyl('white',P3(S,1.025,0,1.32),P3(S,1.025,0,1.37),.022,8); B.cyl('steel',P3(S,.9,0,1.45),P3(S,.9,0,1.98),.025,8)
    LOX.stop()
    for sx in(-1.7,1.7):
        for sy in(-1.5,1.5): bb('steel',sx-.04,sy-.04,.9,sx+.04,sy+.04,2.45)
    for s in(-1.5,1.5): bb('steel',-1.7,s-.04,2.4,1.7,s+.04,2.48); bb('glass',-1.66,s-.006,.95,1.66,s+.006,2.4)
    for s in(-1.7,1.7): bb('steel',s-.04,-1.5,2.4,s+.04,1.5,2.48)
    fr('steel',R,0,0,2.1,2.75,.2,.2,.5,.5); conv(R,-.7,3.5,-2.15,.5,1.0); bb('steel',-.5,-1.95,.96,.3,-1.45,1.0); 
    LOX.start(R,-.6,3.45,.25)
    for i in range(15): bb('foil',-.5+i*.27,-2.22,1.02,-.44+i*.27,-2.08,1.27)
    LOX.stop(); bb('steel',-3.1,-.6,.2,-1.7,.6,1.35); B.cyl('steel',P3(R,-2.4,0,1.35),P3(R,-2.4,0,1.62),.42,32); heap('white',R,-2.62,-.22,-2.18,.22,1.63,.06); panel(R,-2.4,-1.3)
def cup(x,y,L=17,rz=0):
    R=LR(x,y,rz); bb=lambda m,*a:B.box(m,*a,R); bb('steel',0,-.75,.35,L-5,.75,1.0); [bb('steel',q-.06,s-.06,0,q+.06,s+.06,.35) for q in(.3,3,6,9,L-5.3) for s in(-.6,.6)]
    bb('dsteel',0,-.65,1.0,L-5,.65,1.03); conv(R,L-5,L,0,.9,1.0,'roller')
    LOX.CUPS.append(([tuple(r) for r in R],L)); LOX.nl+=1; i=0; q=.35
    while q<L-.2:
        for j in range(4): B.cyl('white',P3(R,q,-.33+j*.22,1.02),P3(R,q,-.33+j*.22,1.12),.085,14); B.cyl('foil' if q>7.6 else 'gravy' if q>3.4 else 'dsteel',P3(R,q,-.33+j*.22,1.12),P3(R,q,-.33+j*.22,1.124),.087 if q>7.6 else .073,14); 
        q+=.3
    LOX.nl-=1
    for c,k in((.8,'mag'),(3.2,'fill'),(5.2,'fill'),(7.6,'seal'),(9.8,'seal')):
        for s in(-.7,.7): bb('steel',c-.45,s-.05,1.0,c+.45,s+.05,2.0)
        bb('steel',c-.5,-.8,1.75,c+.5,.8,2.1)
        if k=='mag': [B.cyl('white',P3(R,c-.2+a*.4,-.33+j*.22,2.1),P3(R,c-.2+a*.4,-.33+j*.22,2.75),.08,14) for j in range(4) for a in(0,1)]
        elif k=='fill': fr('steel',R,c,0,2.1,2.8,.2,.25,.6,.7); heap('gravy',R,c-.52,-.62,c+.52,.62,2.71,.08)
        else: B.cyl('foil',P3(R,c,-.6,2.4),P3(R,c,.6,2.4),.26,28); B.cyl('dsteel',P3(R,c,-.72,2.4),P3(R,c,.72,2.4),.05,12); bb('steel',c-.3,-.78,2.1,c+.3,-.72,2.5); bb('steel',c-.3,.72,2.1,c+.3,.78,2.5)
    panel(R,6.4,-1.4); bb('steel',L-7.1,-.62,1.0,L-6.1,.62,1.5); bb('black',L-7.0,-.45,1.03,L-6.2,.45,1.06); [B.cyl('gal',P3(R,q_,-.752,z_),P3(R,q_,-.765,z_),.016,6) for q_ in [.4+k*.7 for k in range(int((L-5.6)/.7))] for z_ in(.45,.92)]; [bb('dsteel',q_,-.756,.4,q_+.012,-.75,.96) for q_ in [1.1+k*1.4 for k in range(int((L-6.5)/1.4))]]
# NOMA
for a in((20.5,-4.2),(20.5,-8.2)): grinder(*a)
for a in((27.3,-4.6),(27.3,-9.6)): mixer(*a)
grinder(20.5,-20.6); grinder(20.5,-24.8); mixer(27.3,-21); mixer(27.3,-26); bowl(20.2,-29.4); bowl(27,-30.4)
for x,y in((33.2,-21),(33.2,-22.2),(34.3,-21),(33.6,-28),(33.6,-29.2),(34.7,-28)): buggy(x,y,random.uniform(-.2,.2),random.choice(['food3','food2','food']))
conv(LR(30.9,-31,H2),0,9,0,.7,.95)
bowl(20.2,-12.6); bowl(20.2,-16); grinder(27,-15.2)
for x,y in((32.4,-3.2),(33.4,-3.2),(32.4,-4.3),(33.6,-12.2),(33.6,-13.3),(24.2,-17.2),(32.5,-17.2),(33.6,-17.2),(24.2,-6.3)): buggy(x,y,random.uniform(-.2,.2),random.choice(['food3','food2','food']))
conv(LR(30.9,-16.4,H2),0,6.5,0,.7,.95)
# CHUNK LOAF MDM, green yard, SPOUT x3, CUP
mdmline(41.7,-5.6); mdmline(41.7,-14.4)
tomra(51,10.5)
for x,y in((43,15.8),(44.1,15.8),(45.2,15.8),(59.8,3),(59.8,4.1),(59.8,5.2),(58.7,3)): put(x,y,0 if y>12 else H2)
for x,y in((58,14.6),(59.4,14.6),(58,16.1),(59.4,16.1)):
    B.box('blue',x-.55,y-.55,.02,x+.55,y+.55,.15); [crate(x+a,y+b,.15+k*.205,'crateg',None) for a in(-.3,.3) for b in(-.22,.22) for k in range(4)]
for x in(10,22,34):
    spout(x,YT-h-3.4,H2); x0_=x
    for s in(-1,1):                    # yellow product hatch through the wall
        q=YT+s*h; x=x0_+2.15; B.box('black',x-.4,q,.9,x+.4,q+s*.012,1.5); B.box('yel',x-.55,q,.75,x-.4,q+s*.07,1.65); B.box('yel',x+.4,q,.75,x+.55,q+s*.07,1.65); B.box('yel',x-.55,q,1.5,x+.55,q+s*.07,1.65); B.box('yel',x-.55,q,.75,x+.55,q+s*.07,.9)
cup(42.3,48.4); cup(42.3,39.2); cup(42.3,30.0); cup(65,49,22); cup(95.5,17.8,18.5,H2); cup(104.5,17.8,18.5,H2)
conv(LR(6,YT+1.1),0,54,0,.6,.95)
OPV=[]
def vessel(x,y,L,r,col='steel',op=False):
    op and OPV.append((x,y))
    return vessel_(x,y,L,r,col,op)
def vessel_(x,y,L,r,col='steel',op=False):        # clad autoclave, door towards -y
    z=r+.45; n=max(4,round(L/.95)); cy_=lambda m_,a,b,rr,k=44:B.cyl(m_,(x,y+a,z),(x,y+b,z),rr,k)
    for k in range(n):
        a,b=.32+(L-.32)*k/n,.32+(L-.32)*(k+1)/n; cy_('clad',a+.012,b-.012,r+rx.uniform(0,.006)); cy_('gal',b-.03,b+.03,r+.014)
        for q in range(7): a_=.35+q*.4; B.cyl('dsteel',(x+(r+.012)*math.cos(a_),y+b-.055,z+(r+.012)*math.sin(a_)),(x+(r+.022)*math.cos(a_),y+b-.055,z+(r+.022)*math.sin(a_)),.013,6)
    lathe('clad',x,y+L,z,[(.45*math.sin(k*pi/16),r*math.cos(k*pi/16)) for k in range(8)]+[(.45,.001)]); cy_('steel',0,.32,r+.05)
    for q in(.7,L-.8):
        B.box('gal',x-r*.82,y+q-.13,0,x+r*.82,y+q+.13,.05); B.box('dsteel',x-r*.8,y+q-.05,.05,x+r*.8,y+q+.05,z-r*.62); [B.box('dsteel',x+s_*r*.62-.03,y+q-.13,.05,x+s_*r*.62+.03,y+q+.13,z-r*.72) for s_ in(-1,1)]
    for k in range(16): a=k*pi/8; ca,sa=math.cos(a),math.sin(a); B.cyl('dsteel',(x+(r+.06)*ca,y-.06,z+(r+.06)*sa),(x+(r+.06)*ca,y+.12,z+(r+.06)*sa),.055,8)
    cy_('foam_b',-.012,.0,r*.93)
    def door(M_,yy_):                            # domed door leaf
        B.cyl('steel',P3(M_,0,yy_,z),P3(M_,0,yy_-.1,z),r+.03,44)
        pr=[(.1+.2*math.sin(k*pi/14),r*.9*math.cos(k*pi/14)) for k in range(7)]+[(.3,.001)]; n_=40; v=[P3(M_,rr*math.cos(k*math.tau/n_),yy_-q,z+rr*math.sin(k*math.tau/n_)) for q,rr in pr for k in range(n_)]
        B.add('steel',v,[(i*n_+k,i*n_+(k+1)%n_,(i+1)*n_+(k+1)%n_,(i+1)*n_+k) for i in range(len(pr)-1) for k in range(n_)],True); B.torus('dsteel',(0,yy_-.36,z),.2,.018,24,6,M_); B.cyl('dsteel',P3(M_,0,yy_-.3,z),P3(M_,0,yy_-.38,z),.03,10)
    if op:
        door(LR(x-r-.05,y-.1,-1.35)@Matrix.Translation((r,0,0)),0)
        B.box('dsteel',x-r*.55,y-1.4,.5,x+r*.55,y+.4,.56)
        for k in range(4): B.box('steel',x-r*.52,y-1.32,.58+k*.28,x+r*.52,y+.32,.6+k*.28); [B.box('foil',x-r*.48+i_*r*.193,y-1.28+j_*.32,.6+k*.28,x-r*.48+i_*r*.193+r*.16,y-1.0+j_*.32,.76+k*.28) for i_ in range(5) for j_ in range(5)]
    else: door(LR(x,y),0)
    for s_ in(-1,1): B.box('steel',x+s_*r*.45-.025,y-2.3,0,x+s_*r*.45+.025,y-.15,.02)                  # cart rails
    zt_=z+r; ym=y+L*.5
    for q in(L*.25,L*.55,L*.8): B.cyl('clad',(x,y+q,zt_-.03),(x,y+q,zt_+.5),.065,16); B.cyl('gal',(x,y+q,zt_+.16),(x,y+q,zt_+.2),.12,16); B.cyl('gal',(x,y+q,zt_+.205),(x,y+q,zt_+.245),.12,16); ball('clad',(x,y+q,zt_+.5),.07)
    B.cyl('clad',(x,y+L*.25,zt_+.5),(x,y+L*.8,zt_+.5),.07,16)
    B.box('blue',x-.09,y+L*.55-.09,zt_+.26,x+.09,y+L*.55+.09,zt_+.42); B.cyl('red',(x+.09,y+L*.55,zt_+.34),(x+.13,y+L*.55,zt_+.34),.09,14)
    B.cyl('copper',(x,y+L*.4,zt_-.02),(x,y+L*.4,zt_+.28),.035,10); B.cyl('copper',(x,y+L*.4,zt_+.2),(x+.14,y+L*.4,zt_+.2),.03,10)      # safety valve
    B.cyl('steel',(x,y+L*.12,zt_),(x,y+L*.12,zt_+.18),.015,8); B.cyl('black',(x,y+L*.12+.02,zt_+.26),(x,y+L*.12-.02,zt_+.26),.09,20); B.cyl('white',(x,y+L*.12-.02,zt_+.26),(x,y+L*.12-.025,zt_+.26),.078,20)
    panel(LR(x+r+.5,y+.35),0,0)
def cart(x,y,f='food2'):
    B.box('steel',x-.5,y-.5,.16,x+.5,y+.5,.2); [B.cyl('caster',(x+a-.03,y+b,.08),(x+a+.03,y+b,.08),.08,12) for a in(-.4,.4) for b in(-.4,.4)]
    for k in range(5): B.box('dsteel',x-.5,y-.5,.22+k*.2,x+.5,y+.5,.24+k*.2); [B.box('foil' if k%2 else 'fw',x-.45+i_*.225,y-.45+j_*.3,.24+k*.2,x-.25+i_*.225,y-.18+j_*.3,.36+k*.2) for i_ in range(4) for j_ in range(3)]
for i in range(13): vessel(-4.8+i*5.2,59.3,5,1.0,op=i in(2,6,10)); cart(-2.3+i*5.2,57.2)
for i in range(5): vessel(65.2+i*4.9,-17.2,7.5,1.3,op=i in(1,4))                 # ovens
for i in range(10): vessel(91+i*5.1,8.2,4.8,1.0,op=i in(2,7)); cart(93.4+i*5.1,5.0)
for i in range(7): put(66+i*1.05,-23.6,0); put(78+i*1.05,-22.8,0) if i<6 else None
for i in range(5): put(67+i*1.05,-28.4,0); cart(80+i*1.4,-28.6)
# spray yard: rinse arches over trolleys, hose reels, water main
for x in(68,75,82):
    for y in(4.4,6.2,8.0):
        for s in(-1,1): B.cyl('steel',(x+s*.95,y,0),(x+s*.95,y,2.5),.04); [B.cyl('blue',(x+s*.95,y,z),(x+s*.78,y,z),.028,8) for z in(.5,.95,1.4,1.85,2.25)]
        B.cyl('steel',(x-.95,y,2.5),(x+.95,y,2.5),.04); [B.cyl('blue',(x+a,y,2.5),(x+a,y,2.33),.028,8) for a in(-.5,0,.5)]
    for s in(-1,1): B.cyl('blue',(x+s*.95,4.4,2.5),(x+s*.95,8,2.5),.035); B.box('glass',x+s*1.0,4.3,.25,x+s*1.015,8.1,2.2)
    B.cyl('blue',(x,8,2.5),(x,9.2,2.5),.045); put(x,5.2,0); put(x,7.2,0); put(x+2.4,3.6,H2)
    B.cyl('steel',(x+1.8,9.2,0),(x+1.8,9.2,2.55),.05); B.cyl('blue',(x+1.8,9.1,1.5),(x+1.8,8.85,1.5),.32,24); B.cyl('dsteel',(x+1.8,9.12,1.5),(x+1.8,8.8,1.5),.1,16)
B.cyl('blue',(62.1,9.2,2.5),(84,9.2,2.5),.06)
# chicken and fish preparation belts, receiving pallets
for y,f in((-23.2,'c'),(-28.2,'f')):
    R=LR(42.2,y); conv(R,0,17.5,0,1.1,.95)
    LOX.start(R,.1,17.4,.2)
    for i in range(80):
        q=.3+i*.212; v=random.uniform(-.38,.38)
        if f=='c': lump(rx.choice(('v7','chick','fillet')),P3(R,q,v,1.02),random.uniform(.075,.115))
        else:
            S=R@Matrix.Translation((q,v,1.0))@Matrix.Rotation(random.uniform(-.5,.5)+H2,4,'Z'); fishy(S)
    LOX.stop()
    for i in range(5):
        x=44+i*3.4; B.box('steel',x-.7,y+.62,.86,x+.7,y+1.15,.9); [B.box('steel',x+a,y+1.08,0,x+a+.04,y+1.12,.86) for a in(-.65,.6)]; crate(x-.3,y+.9,.9,'cratey' if f=='c' else 'crateb','v7' if f=='c' else None)
    panel(R,18.2,-.2)
for x,y in((44,-31.2),(49.6,-31.2),(53,-31.2),(58.6,-31.2),(60.2,-31.2)):
    B.box('blue',x-.55,y-.55,.02,x+.55,y+.55,.15); [crate(x+a,y+b,.15+k*.205,random.choice(['crateb','cratey']),None if k<3 else 'v7') for a in(-.3,.3) for b in(-.22,.22) for k in range(4)]
# store: palletised cartons
for i in range(8):
    for j in range(10):
        x,y=90+i*2.5+(.0 if i<4 else .6),-31+j*3.0
        if (i,j) in((2,1),(5,3),(3,4),(7,4),(0,3),(4,7),(1,8),(6,6)): continue
        LOX.nl+=1; B.box('wood',x-.6,y-.5,.02,x+.6,y+.5,.15); n=random.randint(3,6)
        for k in range(n):
            for a in(-.3,.3):
                for b in(-.25,.25): B.box(random.choice(['cart1','cart1','cart2']),x+a-.29,y+b-.24,.15+k*.29,x+a+.29,y+b+.24,.43+k*.29)
        for a in(-.3,.3):
            for b in(-.25,.25): z_=.15+n*.29; B.box('tape',x+a-.29,y+b-.025,z_-.01,x+a+.29,y+b+.025,z_-.007)
        if (i*7+j*3)%5==0: B.box('film',x-.6,y-.5,.12,x+.6,y+.5,.155+n*.29)
        LOX.nl-=1; PALI.append((x,y,n))
# engine room: compressor packs, receivers, pump skid, switchgear
def comp(x,y):
    R=LR(x,y); bb=lambda m,*a:B.box(m,*a,R); bb('foam_b',-1.7,-.75,0,1.7,.75,.12); bb('blue',-1.6,-.6,.12,1.6,.6,.24); B.cyl('blue',P3(R,-1.5,.25,.62),P3(R,1.5,.25,.62),.32,28); [ball('blue',P3(R,s*1.5,.25,.62),.32) for s in(-1,1)]
    for q in(-1,0,1): B.cyl('blue',P3(R,q-.35,-.25,1.2),P3(R,q+.25,-.25,1.2),.24,24); B.cyl('gal',P3(R,q+.25,-.25,1.2),P3(R,q+.42,-.25,1.2),.19,24); bb('blue',q-.2,-.45,1.35,q+.12,-.05,1.55); B.cyl('copper',P3(R,q,-.25,1.5),P3(R,q,-.25,2.0),.04); B.cyl('pipeb',P3(R,q-.25,-.25,1.4),P3(R,q-.25,.2,2.15),.06); bb('gal',q-.4,-.5,.24,q+.35,0,.96)
    B.cyl('copper',P3(R,-1.4,-.25,2.0),P3(R,1.4,-.25,2.0),.055); B.cyl('pipeb',P3(R,-1.6,.2,2.15),P3(R,1.6,.2,2.15),.09); panel(R,2.1,0)
for x in(-4.5,1.5,7.5,16.5,22.5,28.5): comp(x,21.2)
for x in(32.6,33.8): B.cyl('white',(x,23.3,.35),(x,23.3,2.3),.42,32); ball('white',(x,23.3,2.3),.42); ball('white',(x,23.3,.4),.42)
for i in range(12): x=13+i*.82; B.box('evap',x,30.0,.1,x+.8,30.7,2.15); B.box('black',x+.25,29.985,1.6,x+.55,30.0,1.8); B.cyl('led',(x+.3,30.0,1.45),(x+.3,29.97,1.45),.025,10); B.cyl('red',(x+.45,30.0,1.45),(x+.45,29.97,1.45),.025,10)
for x in(-5.8,-3.4,-1.0,3,5.4): B.cyl('white' if x<2 else 'blue',(x,28.8,.35),(x,28.8,2.4),.75,36); ball('white' if x<2 else 'blue',(x,28.8,2.4),.75); B.cyl('gal',(x,28.8,0),(x,28.8,.4),.5,24)
B.cyl('pipe',(-5.8,28.8,3.25),(5.4,28.8,3.25),.07); [B.cyl('pipe',(x,28.8,3.0),(x,28.8,3.25),.06) for x in(-5.8,-3.4,-1.0,3,5.4)]
for (r,mt,dy,dz) in MS[:3]: B.cyl(mt,(34,21+dy,zt+dz),(34,21+dy,2.2),r); B.cyl(mt,(34,21+dy,2.2),(-5,21+dy,2.2),r); ball(mt,(34,21+dy,2.2),r)
# computer room: servers, operator desks
def server(x,y):
    B.box('black',x,y,.05,x+.7,y+1.05,2.1)
    for k in range(11): B.box('fan',x+.05,y-.015,.2+k*.17,x+.65,y,.32+k*.17); B.box('led' if (k+int(x*3))%3 else 'yel',x+.52,y-.022,.24+k*.17,x+.57,y-.014,.27+k*.17)
def desk(x,y):
    REC.append(('desk',x,y))
    B.box('oak',x-.8,y-.4,.72,x+.8,y+.4,.76); [B.box('gal',x+s*.72-.03,y-.35,0,x+s*.72+.03,y+.35,.72) for s in(-1,1)]
    for s in(-.36,.36): B.box('black',x+s-.32,y+.12,.92,x+s+.32,y+.16,1.32); B.box('screen',x+s-.29,y+.112,.95,x+s+.29,y+.12,1.29); B.box('black',x+s-.04,y+.13,.76,x+s+.04,y+.18,.95)
    B.box('black',x-.22,y-.22,.76,x+.22,y-.06,.785); B.cyl('black',(x,y-.75,.05),(x,y-.75,.46),.04); B.box('fan',x-.24,y-.98,.46,x+.24,y-.52,.54); B.box('fan',x-.22,y-1.02,.6,x+.22,y-.97,1.1); [(B.box('black',0,-.02,.05,.3,.02,.085,LR(x,y-.75,k*math.tau/5)),ball('black',P3(LR(x,y-.75,k*math.tau/5),.29,0,.03),.03)) for k in range(5)]; B.box('black',x+.3,y-.2,.76,x+.36,y-.1,.785)
for i in range(4): server(25.4+i*.72,29.4)
for x in(29.9,32.2,34.5): desk(x,28.6)
for i in range(3): server(-7.4+i*.72,-1.75)
for x,y in((-6.4,-4.4),(-3.9,-4.4),(-1.4,-4.4)): desk(x,y)
# changing room: lockers, benches, hand-wash
for i in range(38):
    y=32.2+i*.5
    for x0,x1,f in((XI+h+.02,XI+h+.52,1),(-h-.52,-h-.02,-1)):
        if f<0 and 38.6<y<41.4: continue
        B.box('lock',x0,y,.1,x1,y+.48,1.95); q=x1 if f>0 else x0; B.box('black',q,y+.38,1.0,q+f*.012,y+.42,1.12); B.box('dsteel',q,y+.02,1.02,q+f*.006,y+.46,1.04); [B.box('fan',q,y+.12,1.65+k*.06,q+f*.006,y+.34,1.67+k*.06) for k in range(3)]
for y in(34,37.4,43.6,47):
    for x in(-5.2,-2.8): B.box('wood',x-.2,y-1.1,.42,x+.2,y+1.1,.47); [B.box('gal',x-.17,y+a-.03,0,x+.17,y+a+.03,.42) for a in(-.9,.9)]
B.box('steel',-6.6,52.2,.75,-1.6,52.8,.92); [B.cyl('steel',(-6.1+i*1.0,52.7,.92),(-6.1+i*1.0,52.7,1.25),.02) for i in range(5)]; [B.box('win',-6.4+i*1.0,52.88,1.4,-5.75+i*1.0,52.915,2.1) for i in range(5)]
# store above the retorts
for i in range(25):
    for j in range(4):
        x,y=-6+i*2.7,68.4+j*2.9
        if random.random()<.1 or(25<x<29 and j<2) or(48<x<52 and j<2): continue
        B.box('wood',x-.6,y-.5,.02,x+.6,y+.5,.15); n=random.randint(3,6)
        for k in range(n):
            for a in(-.3,.3):
                for b in(-.25,.25): B.box(random.choice(['cart1','cart1','cart2']),x+a-.29,y+b-.24,.15+k*.29,x+a+.29,y+b+.24,.43+k*.29)
        for a in(-.3,.3):
            for b in(-.25,.25): z_=.15+n*.29; B.box('tape',x+a-.29,y+b-.025,z_-.01,x+a+.29,y+b+.025,z_-.007)
        if (i*7+j*3)%5==0: B.box('film',x-.6,y-.5,.12,x+.6,y+.5,.155+n*.29)

# ================= rooms from the marked-up plan =================
cup(113.6,17.8,18.5,H2)
def lopal(k,x=0,y=0,cs=None):
    B.l('wood',[(x+a,y+b,z) for z in(.02,.15) for a,b in((-.6,-.5),(.6,-.5),(.6,.5),(-.6,.5))],BF[1:],False)
    for z in range(k):
        for a in(-1,1):
            for b in(-1,1):
                c=('cart1','cart2')[(z*3+a+b*2+k)%3==0]; x0,x1=sorted((a*.01,a*.59)); y0,y1=sorted((b*.01,b*.49)); z0=.15+z*.29; v=[(x+p,y+q,r) for r in(z0,z0+.28) for p,q in((x0,y0),(x1,y0),(x1,y1),(x0,y1))]
                f=[BF[3] if a>0 else BF[5],BF[4] if b>0 else BF[2]]+([BF[1]] if z==k-1 else []); B.l(c,v,f,False)
    B.l('tape',[(x+p,y+q,.153+k*.29) for p,q in((-.59,-.275),(.59,-.275),(.59,-.225),(-.59,-.225),(-.59,.225),(.59,.225),(.59,.275),(-.59,.275))],[(0,1,2,3),(4,5,6,7)],False)
def palv(k):
    global B
    keep=B; B=G(); LOX.nl+=1; B.box('wood',-.6,-.5,.02,.6,.5,.15)
    for z in range(k):
        for a in(-.3,.3):
            for b in(-.25,.25): B.box(random.choice(['cart1','cart1','cart2']),a-.29,b-.24,.15+z*.29,a+.29,b+.24,.43+z*.29)
    for a in(-.3,.3):
        for b in(-.25,.25): z_=.15+k*.29; B.box('tape',a-.29,b-.025,z_-.01,a+.29,b+.025,z_-.007); [B.box('tape',a+s_*.291,b-.025,z_-.09,a+s_*.2925,b+.025,z_-.007) for s_ in(-1,1)]
    if k in(4,6): B.box('film',-.6,-.5,.12,.6,.5,.155+k*.29)
    LOX.nl-=1; lopal(k); L=B.objs('pal%d'%k); B=keep; return L
PV=[palv(k) for k in(3,4,5,6)]
def pallets(x0,y0,x1,y1,gap=(),dx=2.7,dy=2.9):
    nx,ny=int((x1-x0)/dx),int((y1-y0)/dy)
    for i in range(nx+1):
        for j in range(ny+1):
            x,y=x0+i*dx,y0+j*dy
            if random.random()<.1 or any(a<x<c and b<y<d for a,b,c,d in gap): continue
            for o in random.choice(PV): n=bpy.data.objects.new('pl',o.data); n.location=(x,y,0); n.rotation_euler=(0,0,random.uniform(-.03,.03)); sc.collection.objects.link(n)
pallets(112.5,-31,143,-2,[(123,-33,129,-22)]); pallets(-6,82,60,89,[(17,80,23,90),(24.5,80,29.5,92)],dy=3.2)
pallets(112.5,66,131,98,[(118,92,124,101),(110,79,114.5,85)]); pallets(168,-30.5,199,13,[(177,-33,193,-22),(180,8,186,15),(165,-27,170,-21)])
# Rock star chunk preparation
mdmline(-4,102.4); mdmline(27,102.4)
for x in(52,57): mixer(x,107.2)
for x in(51.5,57): grinder(x,102.6)
for x,y in((20,97),(21.2,97),(22.4,97),(48.5,96),(49.7,96),(58,97),(59,97)): buggy(x,y,random.uniform(-.2,.2),random.choice(['food3','food2','food']))
for x in(-3,2,7,12): table(x,94.6,2.2,.95); crate(x-.6,94.6,.9,'crateb','v7'); crate(x+.6,94.6,.9,'cratey','v7')
# VFFS / sachet machines
def vffs(x,y,rz=0,c='fw'):
    R=LR(x,y,rz); bb=lambda k,*a:B.box(k,*a,R); bb('steel',-.7,-.6,.1,.7,.6,1.9); bb('win',-.5,-.615,.9,.5,-.6,1.7); B.cyl('dsteel',P3(R,.05,-.66,1.45),P3(R,.05,-.66,1.7),.14,20); bb(c,-.06,-.7,.95,.16,-.63,1.45); [bb('steel',-.25,-.72,z_,.35,-.62,z_+.07) for z_ in(.95,1.2)]; [B.cyl('steel',P3(R,-.95+k*.12,-.4,1.8+k*.09),P3(R,-.95+k*.12,.4,1.8+k*.09),.03,10) for k in range(3)]; B.add(c,[tuple(R@Vector(p)) for p in((-1.05,-.36,1.72),(-1.05,.36,1.72),(-.7,.36,2.02),(-.7,-.36,2.02))],[(0,1,2,3)]); fr('steel',R,0,0,1.9,2.75,.18,.18,.6,.6); heap('gravy',R,-.52,-.52,.52,.52,2.63,.08)
    B.cyl(c,P3(R,-1.15,-.4,1.35),P3(R,-1.15,.4,1.35),.38,28); bb('steel',-1.2,-.5,.1,-1.1,-.42,1.4); bb('steel',-1.2,.42,.1,-1.1,.5,1.4); panel(R,.4,-1.1); conv(R,.7,4.2,0,.5,.8)
    LOX.start(R,.8,4.1,.3)
    for i in range(12): bb(c,.9+i*.27,-.13,.82,1.07+i*.27,.13,.87)
    LOX.stop()
for i in range(4): vffs(66+i*6,95.4)
cup(65,86,20)
for j in range(4):
    for i in range(4): vffs(66+i*6.2,58+j*5.6,0,('fw','fy','fb','fr')[j])
# retort halls
for j,y in enumerate((93,81,69)):
    for i in range(3): vessel(96.3+i*4.9,y,5,1.0,op=(i+j)%4==1); cart(98.7+i*4.9,y-2.2)
for y in(53,31):
    for i in range(6): vessel(169+i*5.5,y,7,1.25,op=i in(1,4)); cart(171.8+i*5.5,y-2.6)
for y in(44,22):
    for i in range(9): cart(170+i*3.3,y)
for i in range(3): vessel(148.8+i*5.6,-25,6.5,1.1,op=i==1); cart(151.4+i*5.6,-28.5)
# changing room 2, hand-wash hall, office
def locker(x,y,f):
    x1=x+f*.5; B.box('lock',x,y,.1,x1,y+.48,1.95); B.box('black',x1,y+.38,1.0,x1+f*.012,y+.42,1.12); [B.box('fan',x1,y+.12,1.65+k*.06,x1+f*.006,y+.34,1.67+k*.06) for k in range(3)]
for i in range(17):
    y=91.6+i*.5; locker(A5+h+.02,y,1)
    if not 94.4<y<97.4: locker(B1-h-.02,y,-1)
for x in(137,140.5): B.box('wood',x-.2,93.6,.42,x+.2,98.4,.47); [B.box('gal',x-.17,y,0,x+.17,y+.06,.42) for y in(93.8,96,98.1)]
for y in(86.5,82,77.5,73,68.5):
    for x0,x1 in((133.3,137.2),(140.2,144.1)):
        B.box('steel',x0,y-.35,.6,x1,y+.35,.88); B.box('basin',x0+.08,y-.27,.882,x1-.08,y+.27,.886); B.box('steel',x0,y+.35,0,x1,y+.42,1.5)
        for i in range(5): q_=x0+.4+i*.77; B.cyl('dsteel',(q_,y+.35,1.15),(q_,y+.1,1.1),.02); B.box('blue',q_+.22,y+.27,1.2,q_+.36,y+.35,1.42)
B.box('blue',137.4,64.6,.0,140,66.8,.05)
for i in range(9):
    for j in range(5):
        x,y=150+i*3.6,70+j*5
        for k in(0,1): desk(x,y+k*.0) if k==0 else None
        B.box('gal',x-1.0,y+.5,.0,x+1.0,y+.54,1.25)
for x,y in((190,73),(190,83)):
    B.box('oak',x-3,y-1,.72,x+3,y+1,.78); B.box('gal',x-2,y-.3,0,x+2,y+.3,.72)
    for i in range(5):
        for s_ in(-1,1): B.box('fan',x-2.6+i*1.2,y+s_*1.4-.24,.44,x-2.1+i*1.2,y+s_*1.4+.24,.52); B.box('fan',x-2.6+i*1.2,y+s_*1.66-.03,.55,x-2.1+i*1.2,y+s_*1.66+.03,1.05)
for x0,y0,x1,y1 in((184.5,68.5,184.56,97),(184.5,78,200.8,78.06),(184.5,88,200.8,88.06)): B.box('glass',x0,y0,.05,x1,y1,2.4); B.box('dsteel',x0-.02,y0-.02,2.4,x1+.02,y1+.02,2.46)
B.box('lock',186,96,0,199,96.6,1.9); B.box('blue',188,91,.25,194,92,.5); B.box('blue',188,92,.25,194,92.3,.95)
# chicken / fish preparation
def belt(x,y,L,f,rz=0):
    R=LR(x,y,rz); conv(R,0,L,0,1.1,.95)
    LOX.start(R,.1,L-.1,.2)
    for i in range(int(L*4.5)):
        q_=.3+i*(L-.5)/(L*4.5); v=random.uniform(-.38,.38)
        if f=='c': lump(rx.choice(('v7','chick','fillet')),P3(R,q_,v,1.02),random.uniform(.075,.115))
        else:
            S=R@Matrix.Translation((q_,v,1.0))@Matrix.Rotation(random.uniform(-.5,.5)+H2,4,'Z'); fishy(S)
    LOX.stop()
    for i in range(int(L/3.4)):
        for a,b,c,d in((1.3+i*3.4,.62,2.7+i*3.4,1.15),): B.box('steel',a,b,.86,c,d,.9,R); B.box('steel',a+.1,b+.1,0,a+.16,b+.16,.86,R); B.box('steel',c-.16,b+.1,0,c-.1,b+.16,.86,R); p=R@Vector((a+.4,.9,0)); crate(p.x,p.y,.9,'cratey' if f=='c' else 'crateb','v7' if f=='c' else None,rz)
    panel(R,L+.8,-.2)
belt(96,59.6,20,'c'); belt(120,59.6,16,'c'); belt(96,49.5,20,'f'); belt(120,49.5,18,'f'); belt(125.5,18,22,'c',H2); belt(130.5,18,22,'f',H2); belt(137,18,22,'c',H2)
for x,y in((142.6,20),(142.6,22),(142.6,28),(142.6,30),(122,20),(122,22),(95,54.6),(96.4,54.6)):
    B.box('blue',x-.55,y-.55,.02,x+.55,y+.55,.15); [crate(x+a,y+b,.15+k*.205,random.choice(['crateb','cratey']),None if k<3 else 'v7') for a in(-.3,.3) for b in(-.22,.22) for k in range(4)]
# LINE AUTO B, C, D
for x in(150.6,156.2,161.8): cup(x,18,42,H2)
# LINE CAN
def canline(x,y,L,rz):
    R=LR(x,y,rz); conv(R,0,L,0,.55,1.0,'fan')
    LOX.start(R,.05,L-.05,.45)
    for i in range(int(L/.17)): B.cyl('steel',P3(R,.1+i*.17,-.1,1.02),P3(R,.1+i*.17,-.1,1.16),.055,12); B.cyl('gal',P3(R,.1+i*.17,.09,1.02),P3(R,.1+i*.17,.09,1.16),.055,12)
    LOX.stop()
    for c,k in((5,'f'),(10,'s'),(15.5,'f')):
        B.box('steel',c-1.1,.35,.1,c+1.1,2.3,.95,R); B.cyl('dsteel',P3(R,c,1.3,.95),P3(R,c,1.3,1.15),.95,40); B.cyl('steel',P3(R,c,1.3,1.15),P3(R,c,1.3,2.0),.3,24); B.cyl('steel',P3(R,c,1.3,1.85),P3(R,c,1.3,2.05),.85,40)
        LOX.start(R,0,1,.8,0,(c,1.3))
        for j in range(16): a=j*pi/8; B.cyl('gal',P3(R,c+.8*math.cos(a),1.3+.8*math.sin(a),1.15),P3(R,c+.8*math.cos(a),1.3+.8*math.sin(a),1.3),.055,12)
        LOX.stop()
        if k=='f': fr('steel',R,c,1.3,2.05,2.7,.2,.2,.55,.55)
        else: B.box('blue',c-.6,.8,2.05,c+.6,1.8,2.5,R)
        panel(R,c+1.7,1.2)
for x in(151,160): canline(x,-12.5,24,H2)
# ================= perimeter road =================
mat('line','E8E8E2',.6);
RZ=ZB+.06
RD=((-21.5,-46,-8.3,111.5),(-8.3,-46,201.3,-33.3),(201.3,-46,214.5,113),(62.3,101.3,201.3,113))
for a,b,c,d in RD: B.box('asph',a,b,ZB+.01,c,d,RZ)
for a,b,c,d in((-21.8,-46.3,-21.5,111.8),(-21.8,-46.3,214.8,-46),(214.5,-46.3,214.8,113.3),(62.3,113,214.8,113.3),(-21.8,111.5,-8.3,111.8)): B.box('curb',a,b,ZB+.01,c,d,RZ+.14)
for i in range(37): y=-36+i*4; B.box('line',-15,y,RZ,-14.8,y+2.2,RZ+.006) if y<109 else None; B.box('line',207.8,y,RZ,208,y+2.2,RZ+.006) if y<109 else None
for i in range(52): x=-8+i*4; B.box('line',x,-39.8,RZ,x+2.2,-39.6,RZ+.006); B.box('line',x,107,RZ,x+2.2,107.2,RZ+.006) if x>63 and x<199 else None
def truck(x,y,rz,c='white'):
    R=Matrix.Translation((x,y,RZ))@Matrix.Rotation(rz,4,'Z'); bb=lambda k,*a:B.box(k,*a,R)
    bb('evap',-4.2,-1.22,1.0,2.6,1.22,3.55); [bb('gal',q_,s_*1.22,1.0,q_+.03,s_*1.232,3.55) for q_ in(-4.2,-2.9,-1.6,-.3,1.0,2.3) for s_ in(-1,1)]; bb('gal',-4.25,-1.25,.88,2.65,1.25,1.0); bb('gal',-4.23,-1.25,3.5,2.63,1.25,3.57)
    [bb('gal',-4.23,s_*.02,1.05,-4.2,s_*1.16,3.45) for s_ in(-1,1)]; [B.cyl('steel',P3(R,-4.26,s_*.25,1.05),P3(R,-4.26,s_*.25,3.45),.02,8) for s_ in(-1,1)]; [bb('red',-4.27,s_*.9,.72,-4.24,s_*1.15,.84) for s_ in(-1,1)]
    v=[P3(R,X_,Y_,Z_) for Y_ in(-1.15,1.15) for X_,Z_ in((3.0,.55),(5.05,.55),(5.05,1.45),(4.75,2.5),(4.3,2.72),(3.0,2.72))]; B.add(c,v,[(0,1,2,3,4,5),(11,10,9,8,7,6)]+[(k,k+6,(k+1)%6+6,(k+1)%6) for k in range(6)])
    v=[P3(R,X_+.012,Y_,Z_) for X_,Z_ in((5.03,1.52),(4.76,2.42)) for Y_ in(-1.02,1.02)]; B.add('black',v,[(0,1,3,2)])
    for s_ in(-1,1):
        bb('black',3.75,s_*1.15,1.55,4.6,s_*1.158,2.35); bb('black',3.62,s_*1.152,1.32,3.78,s_*1.17,1.36); bb('black',4.72,s_*1.2,1.6,4.8,s_*1.42,2.15); B.cyl('black',P3(R,4.7,s_*1.12,2.1),P3(R,4.76,s_*1.3,2.1),.02,8); bb('foil',5.05,s_*.68,.82,5.075,s_*1.05,1.02); bb('v2',5.05,s_*1.05,.82,5.07,s_*1.13,1.02)
        bb('fan',-1.2,s_*1.0,.42,2.4,s_*1.06,.85)
        for q_ in(-3.2,-2.1,3.85):
            B.cyl('rub',P3(R,q_,s_*.8,.5),P3(R,q_,s_*1.16,.5),.5,28); B.cyl('gal',P3(R,q_,s_*1.16,.5),P3(R,q_,s_*1.18,.5),.29,20); B.cyl('fan',P3(R,q_,s_*1.18,.5),P3(R,q_,s_*1.2,.5),.12,14); bb('fan',q_-.56,s_*.78,1.0 if q_<3 else 1.02,q_+.56,s_*1.19,1.06)
    bb('fan',5.0,-1.12,.42,5.12,1.12,.72); [bb('fan',5.04,-.8,.95+k*.12,5.066,.8,1.01+k*.12) for k in range(3)]; bb('fan',-4,-.5,.5,4.6,.5,.9)
    bb('evap',2.62,-.95,2.75,3.2,.95,3.5); [B.cyl('fan',P3(R,3.2,s_*.45,3.12),P3(R,3.215,s_*.45,3.12),.27,24) for s_ in(-1,1)]; [B.torus('dsteel',(0,0,0),.27-.07*k,.008,24,5,R@Matrix.Translation((3.225,s_*.45,3.12))@Matrix.Rotation(H2,4,'Z')) for s_ in(-1,1) for k in range(3)]
for t in((46.5,-38.4,-H2,'blue'),(126,-38.4,-H2,'white'),(180,-38.4,-H2,'red'),(121,106.4,H2,'blue'),(20,-43,pi,'white'),(95,-36.4,0,'red'),(-18.2,40,-H2,'white'),(-13.3,101,pi,'blue'),(211,60,H2,'white'),(160,109.8,pi,'white')): LOX.TRUCK.append(t); LOX.nl+=1; t in TRK_DOCK and truck(*t); LOX.nl-=1

OPN={}
