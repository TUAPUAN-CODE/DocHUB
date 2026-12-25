# ===== building services: every run = pipe + elbows + flanges + clamps + supports + valves =====
V=Vector
def rnd(pts,R):                                  # polyline with swept elbows; returns [points], elbow index pairs
    P_=[V(p) for p in pts]; out=[P_[0]]; el=[]
    for a,b,c in zip(P_,P_[1:],P_[2:]):
        u,w_=(a-b).normalized(),(c-b).normalized(); k=min(R,(a-b).length*.49,(c-b).length*.49); s,e=b+u*k,b+w_*k; i0=len(out)
        for i in range(9): t_=i/8; out.append(s*(1-t_)**2+b*2*t_*(1-t_)+e*t_**2)
        el.append((s,u,e,w_))
    out.append(P_[-1]); return out,el
def sweep(mt,pts,r,n=20,cap=True):
    v=[];N_=len(pts); up=None
    for i,p in enumerate(pts):
        d=(pts[min(i+1,N_-1)]-pts[max(i-1,0)]).normalized()
        if up is None: up=d.orthogonal().normalized()
        up=(up-d*up.dot(d)).normalized(); w_=d.cross(up); v+=[tuple(p+(up*math.cos(k*math.tau/n)+w_*math.sin(k*math.tau/n))*r) for k in range(n)]
    B.lat(mt,v,N_,n)
def ring(mt,c,d,r,L=.05,n=20): d=d.normalized(); B.cyl(mt,c-d*L/2,c+d*L/2,r,n)
def flange(c,d,r):
    d=d.normalized(); u=d.orthogonal().normalized(); w_=d.cross(u)
    for s in(-1,1): ring('dsteel',c+d*s*.022,d,r*1.55+.02,.034,24)
    ring('foam_b',c,d,r*1.45+.015,.012,24)
    for k in range(8): a=k*pi/4; q=c+(u*math.cos(a)+w_*math.sin(a))*(r*1.3+.012); B.cyl('steel',q-d*.06,q+d*.06,.011,6)
def pipe(pts,r,mt='steel',joint=3.0,ins=False,fl=0,code=None,R=None):
    pts=[V(p) for p in pts]; sm,el=rnd(pts,R or max(r*3,.12)); sweep(mt,sm,r)
    for a,b in zip(pts,pts[1:]):
        L=(b-a).length; d=(b-a)/max(L,1e-6)
        if L<.5: continue
        n=max(1,int(L/(1.0 if ins else joint)))
        for i in range(1,n+(0 if L<1.2 else 1)):
            c=a+d*(L*i/(n+.5)); ring('gal' if ins else mt,c,d,r+(.005 if ins else .007),.03)        # lap joint / weld or coupling
            if ins: q=d.orthogonal().normalized(); B.box('dsteel',-.02,-.012,-.02,.02,.012,.02,Matrix.Translation(c+V((0,0,r+.006))))
        if fl and L>fl: [flange(a+d*(L*(i+.5)/int(L/fl)),d,r) for i in range(int(L/fl))]
        if code and L>3: [ring(code,a+d*(L*(i+.35)/max(1,int(L/8))),d,r+.009,.32) for i in range(max(1,int(L/8)))]
    if ins:
        for s,u,e,w_ in el: ring('gal',s,u,r+.006,.03); ring('gal',e,w_,r+.006,.03)
def gate(c,d,r,mt='red',up=(0,0,1)):              # flanged valve: body, bonnet, stem, hand wheel
    c,d,up=V(c),V(d).normalized(),V(up); [flange(c+d*s*(r*1.9+.05),d,r) for s in(-1,1)]; sweep('cast',[c-d*(r*1.9),c-d*r*.6,c+d*r*.6,c+d*(r*1.9)],r*1.25); ball('cast',tuple(c),r*1.55)
    B.cyl('cast',c,c+up*(r*2.6),r*.85,14); ring('dsteel',c+up*r*2.6,up,r*1.35,.04); B.cyl('steel',c+up*r*2.6,c+up*(r*4.2+.12),.016,8); h_=c+up*(r*4.2+.1); q=up.to_track_quat('Y','Z').to_matrix().to_4x4(); M_=Matrix.Translation(h_)@q; B.torus(mt,(0,0,0),r*1.5+.03,.014,24,7,M_); [B.cyl(mt,(0,0,0),((r*1.5+.03)*math.cos(k*pi/2),0,(r*1.5+.03)*math.sin(k*pi/2)),.009,6,M_) for k in range(4)]
def cvalve(c,d,r,up=(0,0,1)):                     # pneumatic control valve: yoke + diaphragm actuator + positioner
    c,d,up=V(c),V(d).normalized(),V(up); [flange(c+d*s*(r*1.9+.05),d,r) for s in(-1,1)]; ball('steel',tuple(c),r*1.6); sweep('steel',[c-d*r*1.9,c,c+d*r*1.9],r*1.1); s_=d.cross(up).normalized()
    for k in(-1,1): B.cyl('steel',c+up*r*1.3+s_*k*r*.7,c+up*(r*1.3+.24)+s_*k*r*.7,.014,8)
    q=c+up*(r*1.3+.24); B.cyl('blue',q,q+up*.05,r*1.4+.09,28); ring('dsteel',q+up*.06,up,r*1.4+.115,.025,28); B.cyl('blue',q+up*.07,q+up*.12,r*1.4+.08,28); B.cyl('blue',q+up*.12,q+up*.2,.045,14); B.box('black',-.05,-.04,-.07,.05,.04,.07,Matrix.Translation(c+up*(r*1.3+.12)+s_*(r*.7+.07)))
def gauge(c,out=(0,-1,0),r=.07):
    c,o_=V(c),V(out).normalized(); B.cyl('brass',c,c+V((0,0,.12)),.012,8); q=c+V((0,0,.12+r)); B.cyl('black',q-o_*.02,q+o_*.02,r,24); B.cyl('white',q+o_*.02,q+o_*.022,r*.88,24); B.cyl('red',q+o_*.024,q+o_*.024+V((r*.5,0,r*.5)),.004,5)
def trap(c,d):                                    # strainer (Y) + thermodynamic steam trap + sight glass
    c,d=V(c),V(d).normalized(); ball('cast',tuple(c),.055); B.cyl('cast',c,c+d*.1+V((0,0,-.14)),.036,12); ring('dsteel',c+d*.1+V((0,0,-.14)),d*.1+V((0,0,-.14)),.045,.02); e=c+d*.3; B.cyl('cast',e-V((0,0,.05)),e+V((0,0,.05)),.055,16); ring('dsteel',e+V((0,0,.06)),V((0,0,1)),.045,.03); g_=c+d*.5; ring('brass',g_,d,.05,.12); B.cyl('win',g_-V((0,.054,0)),g_+V((0,.054,0)),.028,12)
def pump(x,y,rz=0):                                # end-suction pump, motor, base frame, suction + discharge
    R=LR(x,y,rz); bb=lambda m,*a:B.box(m,*a,R); bb('cast',-.55,-.2,0,.6,.2,.1); B.cyl('blue',P3(R,-.35,-.11,.36),P3(R,-.35,.11,.36),.2,26); ring('dsteel',V(P3(R,-.35,-.12,.36)),V(P3(R,0,1,0))-V(P3(R,0,0,0)),.12,.03); B.cyl('cast',P3(R,-.25,0,.36),P3(R,.02,0,.36),.07,14); B.cyl('blue',P3(R,.02,0,.36),P3(R,.5,0,.36),.15,24)
    for k in range(12): a=k*pi/6; B.box('blue',.05,-.008,.14,.46,.008,.175,R@Matrix.Translation((0,0,.36))@Matrix.Rotation(a,4,'X'))
    B.cyl('black',P3(R,.5,0,.36),P3(R,.58,0,.36),.145,20); bb('gal',.15,-.08,.5,.35,.08,.6); return V(P3(R,-.35,0,.56))
def phe(x,y,rz=0):                                 # gasketed plate heat exchanger
    R=LR(x,y,rz); bb=lambda m,*a:B.box(m,*a,R); bb('blue',-.4,-.24,.08,-.35,.24,1.25); bb('blue',.32,-.24,.08,.37,.24,1.25)
    for k in range(26): bb('steel' if k%2 else 'rub',-.35+k*.025,-.21,.14,-.35+k*.025+.02,.21,1.18)
    for s in(-1,1): [B.cyl('steel',P3(R,-.45,s*.225,z),P3(R,.45,s*.225,z),.012,8) for z in(.25,.6,.95)]; [flange(V(P3(R,-.44,s*.12,z)),V(P3(R,1,0,0))-V(P3(R,0,0,0)),.04) for z in(.3,1.05)]
    B.cyl('steel',P3(R,-.45,0,1.28),P3(R,.7,0,1.28),.025,10); bb('dsteel',.66,-.03,0,.72,.03,1.3)
def goal(p,ax,w_,z1,arms):                          # free-standing portal with base plates and gussets
    x,y=p
    for s in(-1,1):
        q=(x+s*w_/2,y) if ax=='x' else(x,y+s*w_/2); B.box('gal',q[0]-.05,q[1]-.05,0,q[0]+.05,q[1]+.05,z1); B.box('dsteel',q[0]-.13,q[1]-.13,0,q[0]+.13,q[1]+.13,.02); [B.cyl('steel',(q[0]+a,q[1]+b,.02),(q[0]+a,q[1]+b,.05),.014,6) for a in(-.09,.09) for b in(-.09,.09)]
    for z in arms: B.box('gal',*( (x-w_/2-.1,y-.04,z-.08,x+w_/2+.1,y+.04,z) if ax=='x' else(x-.04,y-w_/2-.1,z-.08,x+.04,y+w_/2+.1,z)))
def clamp(c,d,r):                                  # U-bolt clamp on its shoe
    c,d=V(c),V(d); ring('steel',c,d,r+.012,.035); B.box('gal',-.05,-.05,-r-.03,.05,.05,-r+.01,Matrix.Translation(c))
# ---------- utilities rack behind each retort row ----------
def retorts(xs,y,L,r,ends=True):
    yb=y+L+.95; z=r+.45; zs,zc,zw,za=3.62,3.2,3.2,3.62; x0,x1=xs[0]-r-.5,xs[-1]+r+1.5
    pipe([(x0-.4,yb-.18,0.0),(x0-.4,yb-.18,zs),(x1,yb-.18,zs)] if ends else [(x0,yb-.18,zs),(x1,yb-.18,zs)],.17,'clad',ins=True,code='yel'); pipe([(x0,yb+.2,zs-.05),(x1,yb+.2,zs-.05)],.085,'clad',ins=True)
    pipe([(x0,yb-.24,zw),(x1,yb-.24,zw)],.09,'greenp',fl=6); pipe([(x0,yb,zw),(x1,yb,zw)],.09,'greenp',fl=6); pipe([(x0,yb+.22,zw-.03),(x1,yb+.22,zw-.03)],.045,'blue',2)
    ring('dsteel',V((x1,yb-.18,zs)),V((1,0,0)),.2,.05); [ring('dsteel',V((x1,yy_,zw)),V((1,0,0)),.14,.04) for yy_ in(yb-.24,yb)]
    k=[xs[0]-r-.2]+[(a+b)/2+.0 for a,b in zip(xs,xs[1:])]+[xs[-1]+r+1.2]
    for q in k:
        goal((q,yb),'y',.8,zs-.17,(zs-.17,zw-.09)); clamp((q,yb-.18,zs),(1,0,0),.17); [clamp((q,yy_,zw),(1,0,0),.09) for yy_ in(yb-.24,yb)]
    gate((x0+.35,yb-.18,zs),(1,0,0),.15); gauge((x0+.95,yb-.18,zs+.17)); trap((x0+.3,yb+.2,zc-.55),(1,0,0)); pipe([(x0+.05,yb+.2,zs-.05),(x0+.05,yb+.2,zc-.55),(x0+1.0,yb+.2,zc-.55),(x0+1.0,yb+.2,.1)],.03,'steel')
    for x in xs:
        yt=y+L*.8; pipe([(x-.3,yb-.18,zs),(x-.3,yt+.0,zs),(x-.3,yt,z+r*.86)],.07,'clad',ins=True); cvalve((x-.3,(yb-.18+yt)/2+.1,zs),(0,1,0),.055); gate((x-.3,yt,z+r+.45),(0,0,1),.05,'red',(-1,0,0))
        X_=x+r+.95; Y_=y+L-1.5
        if ends:
            q=pump(X_-.05,Y_-1.1,H2); phe(X_,Y_+.1,H2); pipe([q,(q.x,q.y,1.5),(q.x,Y_+.55,1.5),(X_-.12,Y_+.55,1.05)],.045,'steel'); gate((q.x,q.y,1.0),(0,0,1),.04,'blue',(1,0,0)); gauge((q.x,q.y+.25,1.54))
            pipe([(X_+.12,yb-.24,zw),(X_+.12,yb-.24,2.4),(X_+.12,Y_+.58,2.4),(X_+.12,Y_+.58,1.05)],.045,'greenp'); pipe([(X_-.12,yb,zw),(X_-.12,yb,.3),(X_-.12,Y_+.62,.3)],.045,'greenp'); gate((X_+.12,yb-.24,2.75),(0,0,1),.045,'greenp',(0,-1,0))
        pipe([(x+.3,yb+.22,zw),(x+.3,y+L*.62,zw),(x+.3,y+L*.62,z+r*.92)],.028,'blue'); ball('brass',(x+.3,y+L*.62,z+r+.25),.05); B.box('blue',x+.29,y+L*.62-.12,z+r+.3,x+.31,y+L*.62+.02,z+r+.32)
        pipe([(x,y+L*.5,z-r*.95),(x,y+L*.5,.16),(x-r-.25,y+L*.5,.16)],.06,'steel'); gate((x-r-.02,y+L*.5,.16),(1,0,0),.045)       # drain
        pipe([(x+.02,y+L*.25,z+r+.3),(x+.02,y+L*.25,z+r+1.35)],.05,'clad'); B.cyl('clad',(x+.02,y+L*.25,z+r+1.42),(x+.02,y+L*.25,z+r+1.5),.11,16); [B.cyl('steel',(x+.02+a,y+L*.25,z+r+1.33),(x+.02+a,y+L*.25,z+r+1.45),.006,5) for a in(-.05,.05)]
RR=[([-4.8+i*5.2 for i in range(13)],59.3,5,1.0),([65.2+i*4.9 for i in range(5)],-17.2,7.5,1.3),([91+i*5.1 for i in range(10)],8.2,4.8,1.0),([169+i*5.5 for i in range(6)],53,7,1.25),([169+i*5.5 for i in range(6)],31,7,1.25),([148.8+i*5.6 for i in range(3)],-25,6.5,1.1)]+[([96.3+i*4.9 for i in range(3)],q,5,1.0) for q in(93,81,69)]
for a in RR: retorts(*a)
# ---------- spiral duct ----------
def spiral(pts,r,mt='duct',R=None):
    pts=[V(p) for p in pts]; sm,el=rnd(pts,R or r*2.4); sweep(mt,sm,r,32)
    for a,b in zip(pts,pts[1:]):
        L=(b-a).length; d=(b-a)/L; n=int(L/.14); u=d.orthogonal().normalized(); w_=d.cross(u)
        if L<.6: continue
        cut=r*2.4; m0=cut if a!=pts[0] else 0; m1=L-(cut if b!=pts[-1] else 0); st=8
        v=[]                                         # raised lock seam running round the duct
        for i in range(int((m1-m0)/.14)*st+1):
            s=m0+i*.14/st; an=i*math.tau/st; e=u*math.cos(an)+w_*math.sin(an); v+=[tuple(a+d*(s-.009)+e*(r+.001)),tuple(a+d*s+e*(r+.008)),tuple(a+d*(s+.009)+e*(r+.001))]
        k=len(v)//3; B.hid('gal',v,[(3*i+j,3*i+j+1,3*i+j+4,3*i+j+3) for i in range(k-1) for j in(0,1)],True)
        for i in range(1,max(2,int(L/3))): c=a+d*(L*i/max(2,int(L/3))); [ring('dsteel',c+d*s*.02,d,r+.045,.018,32) for s in(-1,1)]; [B.cyl('steel',c-d*.05+(u*math.cos(q*pi/5)+w_*math.sin(q*pi/5))*(r+.03),c+d*.05+(u*math.cos(q*pi/5)+w_*math.sin(q*pi/5))*(r+.03),.008,5) for q in range(10)]
    for s,u,e,w_ in el: ring('dsteel',s,u,r+.03,.04,32); ring('dsteel',e,w_,r+.03,.04,32)
def damper(c,d,r): c,d=V(c),V(d); ring('gal',c,d,r+.025,.22,32); s_=d.cross(V((0,0,1))).normalized(); B.cyl('steel',c-s_*(r+.1),c+s_*(r+.1),.012,8); B.box('blue',-.09,-.06,-.07,.09,.06,.07,Matrix.Translation(c+s_*(r+.14)))
def fan(x,y,z,r):                                    # exhaust fan: scroll, flexible collar, motor, frame, weather stack
    B.cyl('duct',(x,y-.28,z),(x,y+.28,z),r*1.75,40); [ring('dsteel',V((x,y+s*.28,z)),V((0,1,0)),r*1.8,.025,40) for s in(-1,1)]; B.cyl('blue',(x,y+.3,z),(x,y+.85,z),.2,24); [ring('blue',V((x,y+.4+k*.07,z)),V((0,1,0)),.23,.015,24) for k in range(6)]; ring('black',V((x-r*1.7,y,z)),V((1,0,0)),r+.03,.22,32)
    spiral([(x,y,z+r),(x,y,z+3.0)],r*.95); B.cyl('duct',(x,y,z+3.12),(x,y,z+3.2),r*1.5,32); lathe('duct',x,y,z,[],3) if 0 else None; [B.cyl('steel',(x+a,y+b,z+2.95),(x+a,y+b,z+3.14),.01,6) for a in(-r*.8,r*.8) for b in(-r*.4,r*.4)]
    for s in(-1,1): B.box('gal',x+s*r*1.3-.05,y-.3,0,x+s*r*1.3+.05,y-.2,z-r*.9); B.box('gal',x+s*r*1.3-.05,y+.2,0,x+s*r*1.3+.05,y+.3,z-r*.9)
    B.box('gal',x-r*1.6,y-.32,z-r*1.85,x+r*1.6,y+.9,z-r*1.78)
for X_,Y_ in((41.7,-5.6),(41.7,-14.4),(-4,102.4),(27,102.4)):       # steam extraction over the four cooking tunnels
    z=4.85; spiral([(X_+7.9,Y_,z),(X_+16.0,Y_,z)],.36); ring('dsteel',V((X_+7.9,Y_,z)),V((1,0,0)),.38,.03,32); damper((X_+14.9,Y_,z),(1,0,0),.36); fan(X_+16.6,Y_,z,.36)
    for q in(8.6,11.2,13.8): spiral([(X_+q,Y_,4.05),(X_+q,Y_,z)],.235); damper((X_+q,Y_,4.3),(0,0,1),.235)
    for q in(7.95,12.5): goal((X_+q,Y_),'y',4.6,z-.42,(z-.36,)); ring('steel',V((X_+q,Y_,z)),V((1,0,0)),.375,.06,32)
    pipe([(X_+15,Y_+2.5,3.35),(X_+5.6,Y_+2.5,3.35),(X_+5.6,Y_+2.5,0)],.12,'clad',ins=True,code='yel'); [cvalve((X_+q,Y_+2.5,3.35),(1,0,0),.09) for q in(7.0,)]; gate((X_+6.4,Y_+2.5,3.35),(1,0,0),.1); gauge((X_+9,Y_+2.5,3.47))
# ---------- rectangular supply duct with diffusers along the hall walls ----------
def rduct(x0,x1,y,z=3.75,w_=.9,hh=.5,s=-1,step=3.0):
    y0=y+s*.55; y1=y0+s*w_; a,b=sorted((y0,y1)); B.box('duct',x0,a,z,x1,b,z+hh); n=max(1,round((x1-x0)/1.5))
    for i in range(n+1):
        x=x0+(x1-x0)*i/n
        B.box('gal',x-.02,a-.035,z-.035,x+.02,b+.035,z+hh+.035); B.box('foam_b',x-.004,a-.037,z-.037,x+.004,b+.037,z+hh+.037)
        for c in((a-.02,z-.02),(b+.02,z-.02),(a-.02,z+hh+.02),(b+.02,z+hh+.02)): B.cyl('steel',(x-.045,*c),(x+.045,*c),.012,6)
        if i<n:                                        # cross-broken stiffening on the top sheet
            xe=x+(x1-x0)/n; xm=(x+xe)/2; ym=(a+b)/2; v=[(x+.03,a+.02,z+hh+.001),(xe-.03,a+.02,z+hh+.001),(xe-.03,b-.02,z+hh+.001),(x+.03,b-.02,z+hh+.001),(xm,ym,z+hh+.022)]; B.add('duct',v,[(0,1,4),(1,2,4),(2,3,4),(3,0,4)])
        if i%2==0:                                     # bracket off the wall head
            B.box('gal',x+.1,min(y,y1),z-.08,x+.15,max(y,y1),z-.035); B.box('gal',x+.1,y-.04,HW-.02,x+.15,y+.04,z-.035); B.cyl('steel',(x+.125,y,HW+.02),(x+.125,y1-s*.05,z-.06),.016,8)
    for i in range(int((x1-x0)/step)):
        x=x0+step*(i+.5); B.box('duct',x-.2,a+.2,z-.22,x+.2,b-.2,z); B.box('white',x-.32,a+.1,z-.28,x+.32,b-.1,z-.22); [B.box('fan',x-.27+k*.09,a+.14,z-.284,x-.24+k*.09,b-.14,z-.279) for k in range(6)]
    B.box('gal',x0+.5,a-.02,z-.02,x0+.8,b+.02,z+hh+.02); B.box('blue',x0+.55,b if s<0 else a-.16,z+.12,x0+.75,b+.16 if s<0 else a,z+.34)
    # inline air-handling section: filter box, coil, fan motor
    B.box('evap',x1,a-.25,z-.3,x1+2.0,b+.25,z+hh+.35); [B.box('gal',x1+k*.66-.012,a-.262,z-.31,x1+k*.66+.012,b+.262,z+hh+.362) for k in range(4)]; [B.box('fan',x1+.12+k*.09,a-.262,z-.1,x1+.16+k*.09,a-.25,z+hh+.15) for k in range(5)]; [B.box('black',x1+q,a-.28,z+.2,x1+q+.04,a-.25,z+.34) for q in(.8,1.45)]; [B.box('gal',x1+q,min(y,a)-.1,z-.38,x1+q+.08,max(y,b)+.1,z-.3) for q in(.2,1.7)]
for a in((4,34,YT),(43,58,YT),(65,86,YT),(65,87,N1),(65,87,N2),(65,87,N3),(97,115,Y4),(97,139,N0),(147,160,N0),(147,160,YU),(150,194,N3),(44,57,YB)): rduct(*a)
def sock(x0,x1,y,s=-1):                              # round stainless duct for the wet preparation rooms
    Y_=y+s*1.05; z=3.95; spiral([(x0,Y_,z),(x1,Y_,z)],.32); [B.cyl('duct',(q-.01,Y_,z),(q+.01,Y_,z),.325,32) for q in(x0,x1)]; ring('dsteel',V((x0,Y_,z)),V((1,0,0)),.34,.03,32); [damper((x0+1,Y_,z),(1,0,0),.32)]; ring('dsteel',V((x1,Y_,z)),V((1,0,0)),.34,.03,32)
    for i in range(int((x1-x0)/2.6)): x=x0+2.6*(i+.6); B.box('dsteel',x-.35,Y_-.2,z-.36,x+.35,Y_+.2,z-.27); [B.box('fan',x-.3+k*.1,Y_-.16,z-.364,x-.26+k*.1,Y_+.16,z-.358) for k in range(6)]
    for i in range(int((x1-x0)/3)+1): x=x0+.3+3*i; B.box('gal',x-.03,min(y,Y_+s*.4),z-.42,x+.03,max(y,Y_+s*.4),z-.36); B.box('gal',x-.03,y-.04,HW-.02,x+.03,y+.04,z-.36); ring('steel',V((x,Y_,z)),V((1,0,0)),.335,.05,32)
sock(16.5,35.5,0); sock(-7,7.5,YP); sock(-6,59,N4); sock(42,59,FM)
# ---------- pipe bridge on the wall heads: steam, condensate, water, air, fire main, cable tray ----------
def bridge(ax,f,a,b,z=3.62):
    p=lambda u,o_,zz:(u,f+o_,zz) if ax=='x' else(f+o_,u,zz); d=(1,0,0) if ax=='x' else(0,1,0)
    pipe([p(a,-.42,z+.2),p(b,-.42,z+.2)],.15,'clad',ins=True,code='yel'); pipe([p(a,-.08,z+.12),p(b,-.08,z+.12)],.075,'clad',ins=True); pipe([p(a,.14,z+.12),p(b,.14,z+.12)],.07,'greenp',fl=6); pipe([p(a,.32,z+.09),p(b,.32,z+.09)],.04,'blue',2); pipe([p(a,.5,z+.13),p(b,.5,z+.13)],.08,'red',2.4)
    n=max(1,round((b-a)/2.6))
    for i in range(n+1):
        u=a+.05+(b-a-.1)*i/n; q0,q1=p(u-.035,-.65,z-.07),p(u+.035,1.15,z); B.box('gal',*[min(k) for k in zip(q0,q1)],*[max(k) for k in zip(q0,q1)]); q0,q1=p(u-.04,-.045,HW-.02),p(u+.04,.045,z-.07); B.box('gal',*[min(k) for k in zip(q0,q1)],*[max(k) for k in zip(q0,q1)])
        B.cyl('gal',p(u,0,HW+.1),p(u,-.5,z-.06),.02,8); B.cyl('gal',p(u,0,HW+.1),p(u,.8,z-.06),.02,8)
        for o_,zz,r in((-.42,.2,.15),(-.08,.12,.075),(.14,.12,.07),(.5,.13,.08)): clamp(p(u,o_,z+zz),d,r)
    for o_ in(.68,1.08): q0,q1=p(a,o_-.006,z),p(b,o_+.006,z+.1); B.box('gal',*[min(k) for k in zip(q0,q1)],*[max(k) for k in zip(q0,q1)])
    m_=int((b-a)/.3); [B.box('gal',*[min(k) for k in zip(p(a+i*.3-.012,.68,z+.01),p(a+i*.3+.012,1.08,z+.025))],*[max(k) for k in zip(p(a+i*.3-.012,.68,z+.01),p(a+i*.3+.012,1.08,z+.025))]) for i in range(1,m_)]
    for k in range(8): B.cyl(('pipeb','pipeb','cast','pipeb')[k%4],p(a,.73+k*.044,z+.05+(k%2)*.012),p(b,.73+k*.044,z+.05+(k%2)*.012),.018+.004*(k%3),8)
    gate(p(a+1.2,-.42,z+.2),d,.13); gate(p(a+1.4,.14,z+.12),d,.06,'greenp'); gate(p(a+1.8,.5,z+.13),d,.07); gauge(p(a+2.4,-.42,z+.35)); trap(p(a+3,-.08,z-.25),d)
for a in(('y',XC,1,YT-1),('y',A2,Y5+1,N3-1),('y',B1,1,N3-1),('y',XP,-18,YG+30),('y',XW,-32,-1),('y',B2,YS+1,N0-1),('y',XE,YT+1,N4-1)): bridge(*a)
for ax,f,a,b in(('x',Y8,XI+1,XE-1),('x',YR,XI+1,XE-1),('x',0,XP+1,B1-1),('x',N3,A3+1,A5-1)):   # sprinkler main with branch heads over the stores
    pipe([(a,f-.35,3.5),(b,f-.35,3.5)],.08,'red',2.4); gate((a+1,f-.35,3.5),(1,0,0),.07)
    for i in range(int((b-a)/3)): x=a+1.5+3*i; pipe([(x,f-.35,3.5),(x,f-1.5,3.5),(x,f-1.5,3.3)],.028,'red'); B.cyl('brass',(x,f-1.5,3.3),(x,f-1.5,3.2),.022,8); B.cyl('brass',(x,f-1.5,3.2),(x,f-1.5,3.19),.05,12); B.box('gal',x-.02,f-.4,HW,x+.02,f+.03,3.42)
# ---------- plant room: refrigerant vessels, pump sets, boiler, steam manifold, air station ----------
for i,x in enumerate((-5.8,-3.4,-1.0,3,5.4)):
    c_='white' if x<2 else 'blue'; Y_=28.8
    for z in(.75,2.0): ring('dsteel' if x>2 else 'gal',V((x,Y_,z)),V((0,0,1)),.757,.05,40)
    B.cyl('dsteel',(x+.32,Y_,3.1),(x+.32,Y_,3.3),.03,10); ball('brass',(x+.32,Y_,3.33),.05); B.cyl('brass',(x+.32,Y_,3.33),(x+.32,Y_,3.5),.03,10)          # relief valve
    B.cyl('win',(x-.35,Y_-.78,.9),(x-.35,Y_-.78,1.95),.025,10); [B.cyl('dsteel',(x-.35,Y_-.7,z),(x-.35,Y_-.84,z),.03,10) for z in(.9,1.95)]; gauge((x+.35,Y_-.78,1.6))   # level glass, gauge
    B.cyl('dsteel',(x,Y_-.7,1.25),(x,Y_-.86,1.25),.24,28); [B.cyl('steel',(x+.2*math.cos(k*pi/6),Y_-.86,1.25+.2*math.sin(k*pi/6)),(x+.2*math.cos(k*pi/6),Y_-.885,1.25+.2*math.sin(k*pi/6)),.014,6) for k in range(12)]    # manway
    for k in range(3): a=k*math.tau/3+.5; q=(x+.62*math.cos(a),Y_+.62*math.sin(a)); B.box('gal',q[0]-.05,q[1]-.05,0,q[0]+.05,q[1]+.05,.7); B.box('dsteel',q[0]-.12,q[1]-.12,0,q[0]+.12,q[1]+.12,.02)
    q=pump(x+.1,26.7,H2 if 0 else 0); pipe([(x,Y_-.5,.3),(x,27.4,.3),(x-.25,27.4,.3),(x-.25,26.85,.36)],.06,'foam_b' if x<2 else 'greenp'); gate((x,27.75,.3),(0,1,0),.05); pipe([q,(q.x,q.y,2.1),(q.x,24.9,2.1),(q.x,24.9,2.75)],.05,'foam_b' if x<2 else 'greenp'); gate((q.x,q.y,1.3),(0,0,1),.045,'red',(0,-1,0)); gauge((q.x,25.6,2.15))
pipe([(-7,24.9,2.8),(12,24.9,2.8),(12,22.1,2.8)],.12,'foam_b',code='orange' if 'orange' in M else 'yel'); pipe([(-7,24.55,2.8),(11.6,24.55,2.8),(11.6,22.1,2.8)],.06,'copper',2); [goal((x,24.72),'y',.8,2.66,(2.66,)) for x in(-6.4,-2.2,1.6,6.8,10.8)]
# fire-tube steam boiler
bx,by=14.6,26.4; B.cyl('clad',(bx,by,1.5),(bx+5.2,by,1.5),1.15,56); [ring('gal',V((bx+k*.87,by,1.5)),V((1,0,0)),1.156,.05,56) for k in range(7)]; [ring('blue',V((bx+s,by,1.5)),V((1,0,0)),1.19,.16,56) for s in(-.05,5.25)]
for k in range(16): a=k*pi/8; B.cyl('steel',(bx-.17,by+1.08*math.cos(a),1.5+1.08*math.sin(a)),(bx-.1,by+1.08*math.cos(a),1.5+1.08*math.sin(a)),.025,6)
[B.box('dsteel',bx+s-.1,by-.85,0,bx+s+.1,by+.85,.62) for s in(.9,4.3)]; [B.box('gal',bx-.1,by+s-.07,0,bx+5.3,by+s+.07,.14) for s in(-.8,.8)]
B.cyl('red',(bx-1.0,by,1.25),(bx-.12,by,1.25),.36,32); B.cyl('red',(bx-.75,by-.55,1.25),(bx-.75,by+.1,1.25),.42,32); B.cyl('black',(bx-.75,by-.62,1.25),(bx-.75,by-.55,1.25),.34,24); B.cyl('blue',(bx-.75,by-1.0,1.25),(bx-.75,by-.6,1.25),.2,20); ring('dsteel',V((bx-.13,by,1.25)),V((1,0,0)),.48,.05,32)
pipe([(bx-.95,by+.5,0.1),(bx-.95,by+.5,1.0),(bx-.95,by+.1,1.0)],.05,'yel'); gate((bx-.95,by+.5,.6),(0,0,1),.04,'yel',(-1,0,0))
spiral([(bx+5.0,by+.55,2.4),(bx+5.0,by+.55,5.4)],.3); ring('dsteel',V((bx+5.0,by+.55,5.45)),V((0,0,1)),.42,.05,32); ring('dsteel',V((bx+5.0,by+.55,2.6)),V((0,0,1)),.4,.05,32)
B.cyl('dsteel',(bx+2.0,by,2.6),(bx+2.0,by,2.85),.22,24); [(B.cyl('brass',(bx+s,by,2.6),(bx+s,by,3.05),.05,14),pipe([(bx+s,by,3.0),(bx+s,by+.35,3.0),(bx+s,by+.35,4.4)],.05,'steel')) for s in(3.0,3.6)]
B.cyl('win',(bx+1.2,by-1.14,1.4),(bx+1.2,by-1.14,2.1),.022,10); gauge((bx+1.7,by-1.1,1.9),r=.11); panel(LR(bx+2.6,by-1.75),0,0)
B.box('yel',bx+.3,by-1.2,3.35,bx+.34,by-1.16,3.4) if 0 else None
mx_,my_=21.6,27.3; pipe([(bx+1.0,by,2.6),(bx+1.0,by,3.2),(bx+6.4,by,3.2),(bx+6.4,by,1.5),(mx_-.6,by,1.5),(mx_-.6,my_,1.5)] if 0 else [(bx+1.0,by,2.6),(bx+1.0,by,3.3),(mx_+1,by,3.3),(mx_+1,my_,3.3),(mx_+1,my_,1.55)],.13,'clad',ins=True,code='yel'); gate((bx+2.2,by,3.3),(1,0,0),.12)
B.cyl('clad',(mx_-.9,my_,1.35),(mx_+1.9,my_,1.35),.26,36); [ball('clad',(q,my_,1.35),.26) for q in(mx_-.9,mx_+1.9)]; [B.box('gal',mx_+q-.05,my_-.25,0,mx_+q+.05,my_+.25,1.12) for q in(-.7,1.7)]; gauge((mx_+1.55,my_,1.6))
for q in(-.6,-.05,.5): pipe([(mx_+q,my_,1.55),(mx_+q,my_,3.4),(mx_+q,YK-.35,3.4)],.065,'clad',ins=True); gate((mx_+q,my_,2.1),(0,0,1),.06,'red',(0,-1,0))
trap((mx_-.3,my_,.55),(1,0,0)); pipe([(mx_-.7,my_,1.1),(mx_-.7,my_,.55),(mx_+.7,my_,.55),(mx_+.7,my_,.05)],.03,'steel')
# compressed-air station: screw compressor cabinets + dryer + filters
for x in(29.9,31.0) if 0 else(): pass
for x in(26.0,28.2,30.4): B.box('blue',x-.75,23.4,.08,x+.75,24.5,1.75); [B.box('black',x-.6+k*.1,23.39,.25,x-.56+k*.1,23.4,.8) for k in range(7)]; B.box('win',x+.25,23.385,1.2,x+.6,23.4,1.5); [B.box('fan',x-.5,23.55+k*.12,1.75,x+.5,23.6+k*.12,1.765) for k in range(6)]; pipe([(x-.55,24.2,1.7),(x-.55,24.2,2.6),(32.6,24.2,2.6)] if x<27 else [(x-.55,24.2,1.7),(x-.55,24.2,2.6)],.04,'blue'); ball('brass',(x-.55,24.2,2.1),.06)
