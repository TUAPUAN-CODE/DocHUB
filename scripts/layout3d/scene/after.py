# ===== fittings added on top of the locked layout =====
STO=[(XP,YS,B1,0),(XI,YR,XE,Y8),(XI,Y8,A1,N2),(A3,N0,A5,N3),(B2,YS,B3,YU)]
for x0,y0,x1,y1 in STO:
    n=round((x1-x0)/6); [B.box('foam_b',x0+(x1-x0)*i/n-.012,y0+h,0,x0+(x1-x0)*i/n+.012,y1-h,.002) for i in range(1,n)]
    n=max(1,round((y1-y0)/6)); [B.box('foam_b',x0+h,y0+(y1-y0)*i/n-.012,0,x1-h,y0+(y1-y0)*i/n+.012,.002) for i in range(1,n)]
    e=.85
    for q in((x0+e,y0+e,x1-e,y0+e+.09),(x0+e,y1-e-.09,x1-e,y1-e),(x0+e,y0+e,x0+e+.09,y1-e),(x1-e-.09,y0+e,x1-e,y1-e)): B.box('yel',q[0],q[1],.002,q[2],q[3],.004)
def ribbon(p,w_=.16,z=.005):
    v=[]
    for i,a in enumerate(p):
        d=(Vector(p[min(i+1,len(p)-1)])-Vector(p[max(i-1,0)])).normalized(); v+=[(a[0]-d.y*w_/2,a[1]+d.x*w_/2,z),(a[0]+d.y*w_/2,a[1]-d.x*w_/2,z)]
    B.add('tyre',v,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(p)-1)])
def tracks(x,y,dx,dy,z=.005,L=9,n=4):
    for k in range(n):
        o_=rx.uniform(-.7,.7); c_=rx.uniform(-.09,.09)
        for s in(-.45,.45): ribbon([(x+(o_+s+c_*t_*t_)*dy+t_*dx,y+(o_+s+c_*t_*t_)*dx+t_*dy) for t_ in [L*i/14 for i in range(15)]],.15,z+k*.0004)
for ax,f,c,w_,k,*_ in OPX:                      # forklift turning marks at every warehouse shutter
    if k!='r': continue
    for s in(-1,1):
        px_,py_=(c,f+s*1) if ax=='x' else(f+s*1,c)
        if any(a<px_<c_ and b<py_<d for a,b,c_,d in STO): tracks(px_-(0 if ax=='x' else s*.8),py_-(s*.8 if ax=='x' else 0),0 if ax=='x' else s,s if ax=='x' else 0)
for x,y,dx,dy in((46.5,-33.6,0,-1),(126,-33.6,0,-1),(180,-33.6,0,-1),(121,101.4,0,1),(-8.6,101,-1,0)): tracks(x,y,dx,dy,ZB+.063,8,3)
for ax,f,s in(('x',YS,-1),('x',N3,1),('y',XI,-1)):   # dock shelters
    for A_,F_,c,w_,k,*_ in OPX:
        if A_==ax and F_==f and k=='r':
            bx=W(ax,f)
            for q in(-1,1): bx('foam_b',c+q*(w_/2+.27),c+q*(w_/2+.62),s*h,s*(h+.6),-.1,DH+.55); bx('yel',c+q*(w_/2+.4),c+q*(w_/2+.48),s*(h+.6),s*(h+.606),-.1,DH+.2)
            bx('foam_b',c-w_/2-.62,c+w_/2+.62,s*h,s*(h+.6),DH+.52,DH+.62)
for i,(ax,f,c,w_,k,o_,d) in enumerate(OPX):
    if k=='o': continue
    M_=LM(ax,f,c); B.box('exitg',-.2,h,DH+.2,.2,h+.05,DH+.4,M_)
    if i in(0,2,5,7,8,9,12,13): [B.box('film',-w_/2+.02+j*.17,-.03+(j%2)*.012,.04,-w_/2+.21+j*.17,-.026+(j%2)*.012,DH-.02,M_) for j in range(int(w_/.17))]
    for s in(-1,1): B.box('steel',s*(w_/2+.1),h,.1,s*(w_/2+.62),h+.006,.62,M_)      # kick plates
def ext(ax,f,u,s=-1):
    P_=lambda a,b,z:(u+a,f+s*(h+b),z) if ax=='x' else(f+s*(h+b),u+a,z)
    B.cyl('red',P_(0,.12,.75),P_(0,.12,1.22),.085,18); B.cyl('black',P_(0,.12,1.22),P_(0,.12,1.32),.03,10); B.cyl('black',P_(.02,.14,1.3),P_(.13,.14,.9),.012,6); W(ax,f)('gal',u-.05,u+.05,*sorted((s*h,s*(h+.04))),.8,1.15)
for a in((('x',YT,30)),('x',YB,50.6),('x',Y5,75),('x',N0,120),('x',N0,155),('x',N3,79),('x',N4,17),('x',N4,52),('x',N0,184),('x',YU,190),('x',0,130),('x',0,103),('x',YR,14),('x',Y8,40),('x',N2,8),('x',SC,148.5),('x',0,24.4),('x',FM,48.5)): ext(*a)
def hose(x,y,z,r=.22,mt='white'):               # coiled wash-down hose on the wall face (looking to -y)
    for k in range(4): B.torus(mt,(x,y-.05-k*.03,z),r-.012*k,.016,24,6)
    B.cyl('gal',(x,y,z+r-.03),(x,y-.2,z+r-.03),.02,8); B.cyl('blue',(x+r,y-.08,z),(x+r+.02,y-.1,z-.42),.022,8)
for x,y in((18,-h),(25,-h),(33.4,-h),(49,-h-.02),(54,-19-h),(72,Y5-h),(112,N0-h),(134,N0-h),(158.5,YU-h),(12,N4-h),(48,N4-h)): hose(x,y,1.45)
# cable tray above the switchgear, cables down to every cabinet
B.box('gal',12.9,30.35,2.62,23.0,30.6,2.65); B.box('gal',12.9,30.35,2.65,23.0,30.36,2.72); B.box('gal',12.9,30.59,2.65,23.0,30.6,2.72)
for j in range(6): B.cyl('pipeb',(13,30.385+j*.036,2.67),(22.9,30.385+j*.036,2.67),.016,6)
for i in range(12): [B.cyl('pipeb',(13.25+i*.82+a,30.45,2.14),(13.25+i*.82+a,30.45,2.67),.018,6) for a in(0,.08,.16)]
# machined base plate under the whole site
bp=G(); bp.box('baseplate',-25.5,-50,ZB-1.1,218.5,117,ZB-.012)
for o_ in bp.objs('bp',.12): sc.collection.objects.link(o_)
