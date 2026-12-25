import bpy, math, random, json, sys, os
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view as w2c
A=dict(a.split('=',1) for a in sys.argv[1:]); RX=int(A.get('w',1280)); SP=int(A.get('s',48)); OUT=A.get('o','out/t.png')
ROOT=os.getcwd(); random.seed(7); pi=math.pi; H2=pi/2
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
T=.15; h=T/2; HW=3.0
X=[12,18.2,24.4,30.6,36.8]; YA,YC,YB=5.5,14.5,17.7; XI=-8; YI=11.6; FY=-33; FM=-19; XM=8.5; XW=15.5; YP=-9; XC=40.3; XE=62.0; YM,YK,YT=25.0,31.0,53.0; YR=66.0; YS=-33.0; XK=24.4; XG,XP,XQ,XZ=84.0,88.0,99.0,110.0; YG,YU,Y4,Y5=12.0,15.0,40.0,45.0; XJ=93.0; Y8=80.0; A1,A2,A3,A4,A5=62.0,93.0,110.0,120.0,132.5; B1,B2,B3=145.0,165.5,201.0; N0,N1,N2,N3,N4=63.5,81.5,90.5,101.0,111.5; SC=-14.5
# openings: axis, fixed coordinate, centre, width, kind
OPX=[('x',YA,7.0,2.0,'s',.75,1),('x',YA,14.3,1.7,'s',0,1),('x',YA,20.5,1.7,'s',.8,1),('x',YA,26.7,1.7,'s',0,1),('x',YA,32.9,1.7,'s',0,1),
 ('x',YC,22.3,1.5,'s',.85,-1),('x',YC,28.5,1.5,'s',0,-1),('x',YC,34.7,1.5,'s',.7,-1),('y',12,16.05,1.6,'s',.8,1),('y',30.6,9.2,1.6,'s',.65,1),('y',0,8.2,2.6,'r',.5,0),('y',0,14.2,2.6,'r',.45,0),
 ('x',0,3.2,1.8,'s',.7,1),('x',0,10.9,1.8,'s',.85,1),('x',YP,3.2,1.8,'s',.8,1),('y',X[4],16.1,3.05,'o',0,0),('y',X[4],-8.0,2.0,'s',.8,1),('y',X[4],21.5,1.6,'s',.7,1),('y',X[4],28,1.5,'s',.7,1),('x',YK,38.55,1.8,'s',.7,1),
 ('y',XC,9.0,2.8,'r',.6,0),('y',XC,36.5,2.0,'s',.7,1),('x',0,51,3.0,'r',.55,0),('x',YM,8.2,32.2,'o',0,0),('x',0,-4,1.6,'s',.7,1),('y',0,40,1.6,'s',.7,1),('x',YT,3.6,1.8,'s',.8,1),('x',YR,27,3.4,'r',.55,0),('x',YR,50,3.4,'r',.4,0),('y',XC,-9.5,18.85,'o',0,0),
 ('x',FM,75,25.85,'o',0,0),('x',0,75,25.85,'o',0,0),('x',YG,75,25.85,'o',0,0),('x',FM,51.5,2.6,'s',.8,1),('x',YS,46.5,3.4,'r',.7,0),('x',YS,55.5,3.4,'r',.35,0),('y',XE,-6,2.4,'s',.8,1),
 ('y',XE,9,3.0,'r',.6,0),('y',XE,49,1.8,'s',.7,1),('y',XP,42.5,2.2,'s',.75,1),('x',Y5,90.5,1.9,'s',.8,1),('x',Y4,90.5,1.9,'s',.8,1),('y',A4,42.5,2.0,'s',.7,1),
 ('x',YU,91.5,2.8,'r',.5,0),('x',YU,102.5,2.8,'r',.6,0),('x',0,96,3.2,'r',.6,0),('y',XP,-9,2.4,'s',.7,1),('y',XC,-26,2.2,'s',.7,1),
 ('x',Y8,20,3.4,'r',.5,0),('x',N2,27,3.2,'r',.5,0),('y',XI,101,3.4,'r',.4,0),('y',A1,96,1.8,'s',.8,1),('x',N2,90.5,1.7,'s',.8,-1),('x',N1,90.5,1.7,'s',.8,-1),('x',YT,86.5,1.8,'s',.8,1),
 ('y',A2,97,1.8,'s',.7,1),('y',A2,86,1.8,'s',.7,1),('y',A2,72,2.6,'r',.5,0),('y',A3,82,3.2,'r',.5,0),('x',N3,121,3.6,'r',.5,0),('x',N2,138.7,1.6,'s',.8,1),('x',N0,138.7,1.8,'s',.8,1),('y',B1,96,1.5,'s',.7,1),('x',N3,173,2.0,'s',.7,1),
 ('y',B1,38,2.2,'s',.7,1),('y',B2,38,3.0,'r',.5,0),('x',YU,155,2.0,'s',.8,1),('x',SC,155,3.0,'r',.6,0),('x',YU,183,3.4,'r',.6,0),('y',B2,-24,3.0,'r',.5,0),('x',YS,126,3.6,'r',.6,0),('x',YS,180,3.6,'r',.4,0),('x',YS,190,3.6,'r',.7,0),('x',Y5,132.5,24.85,'o',0,0)]
OP=[q[:5] for q in OPX]
RM=[('CSR.3',0,YA,12,YB),('CHILL 2',X[0],YA,X[1],YC),('CHILL 5',X[1],YA,X[2],YC),('CHILL 4',X[2],YA,X[3],YC),('CHILL 3',X[3],YA,X[4],YC),
    ('ทางเดิน',X[0],YC,X[4],YB),('RAW MATERIAL\nRECEIVING & DISPATCH 1',XI,YI,0,YB),('RAW MATERIAL\nRECEIVING & DISPATCH 2',XI,YA,0,YI),('ANTE 1B',XI,0,X[4],YA),
    ('ROOM 4C',0,YP,XM,0),('ห้องเตรียมผักผลไม้',XI,FY,XM,YP),('ห้องคอม ',XI,YP,0,0),('CHILL 6',XM,FY,XW,0),
    ('ทางเดิน ',X[4],FY,XC,YK),('NOMA',XW,FY,X[4],0),('CHUNK LOAF MDM PREP',XC,FM,XE,0),('ลานเขียว',XC,0,XE,YB),('ห้องเครื่อง',XI,YB,X[4],YM),('ทางเดิน  ',XI,YM,XK,YK),('ห้องคอม',XK,YM,X[4],YK),('LINE SPOUT',0,YK,XC,YT),('ห้องเปลี่ยนชุด',XI,YK,0,YT),
    ('LINE CUP',XC,YB,XE,YT),('RETORT',XI,YT,XE,YR),('STORE ',XI,YR,XE,Y8),('LINE CUP 11',XE,Y5,XJ,YT),('ลานเขียว (โล่ง)',XE,YG,XP,Y5),('ลานสเปรย์',XE,0,XP,YG),('หม้ออบ',XE,FM,XP,0),('พื้นที่หน้าหม้ออบ',XC,YS,XP,FM),
    ('สี่แยก',XP,Y4,A4,Y5),('LINE CUP 12 & 13',XP,YU,A4,Y4),('RETORT ',XP,0,B1,YU),('STORE',XP,FY,B1,0),
    ('STORE  ',XI,Y8,A1,N2),('เตรียม ROCK STAR CHUNK',XI,N2,A1,N4),('LINE VS',A1,N2,A2,N3),('LINE CUP ',A1,N1,A2,N2),('LINE SACHET',A1,YT,A2,N1),('RETORT  ',A2,N0,A3,N3),('STORE   ',A3,N0,A5,N3),
    ('เปลี่ยนชุด',A5,N2,B1,N3),('ล้างมือ',A5,N0,B1,N2),('OFFICE',B1,N0,B3,N3),('ไก่ปลา PREP',A2,Y5,B1,N0),('ไก่ปลา PREP ',A4,YU,B1,Y5),('LINE AUTO BCD',B1,YU,B2,N0),('RETORT   ',B2,YU,B3,N0),
    ('LINE CAN',B1,SC,B2,YU),('RETORT    ',B1,YS,B2,SC),('STORE    ',B2,YS,B3,YU)]
WL=[('x',YB,XI,X[4]),('x',YC,X[0],X[4]),('x',YI,XI,0),('x',YA,XI,X[4]),('x',0,XI,X[4]),('x',0,XC,XE),('x',0,XP,B1),('x',YP,XI,XM),('x',YS,XI,B3),('x',FM,XC,XE),('x',YB,XC,XE),('x',YM,XK,X[4]),('x',YK,XI,XC),
    ('x',YT,XI,XJ),('x',YR,XI,XE),('x',Y8,XI,XE),('x',Y5,XE,A4),('x',Y4,XP,A4),('x',YU,XP,B3),('x',N2,XI,A2),('x',N2,A5,B1),('x',N4,XI,A1),('x',N3,A1,B3),('x',N1,A1,A2),('x',N0,A2,B3),('x',SC,B1,B2),
    ('y',XI,YS,N4),('y',0,YP,0),('y',0,YA,YB),('y',0,YK,YT),('y',12,YA,YB),('y',X[1],YA,YC),('y',X[2],YA,YC),('y',X[3],YA,YC),('y',X[4],YS,YC),('y',X[4],YB,YK),('y',XK,YM,YK),('y',XC,0,YT),('y',XC,YS,FM),('y',XE,FM,N4),
    ('y',XM,YS,0),('y',XW,YS,0),('y',XP,YS,Y5),('y',A2,Y5,N3),('y',A4,YU,Y5),('y',A3,N0,N3),('y',A5,N0,N3),('y',B1,YS,N3),('y',B2,YS,N0),('y',B3,YS,N3)]
DR=[(7,6.3,16.8)]+[(c,6.3,13.7) for c in(14.3,20.5,26.7,32.9)]+[(-4,12.3,17),(-4,6.2,11),(3.2,-8.2,-.8),(4.6,-32.2,-9.9),(-3.4,-32.2,-9.9),(6,32.5,46),(-4,32,52),(4,54,58),(12,-32.2,-.8),(23.9,-32.2,-.8),(31.4,-9,-.8),(31.4,-32,-20),(46,1.5,6.5),(56,1.5,6.5),(17,32.5,46),(28,32.5,46),(37.6,32.5,46),(46,19,52),(56,19,52),
    (20,54,58),(33,54,58),(46,54,58),(59,54,58),(76,46,52),(68,14,43),(76,14,43),(84,14,43),(66,1,11),(74,1,11),(82,1,11),(65,-32,-20),(75,-32,-20),(85,-32,-20),(51,-32,-20),(100.5,16,39),(109,16,39),(99,1,14),(115,1,14),(131,1,14),(10,91.5,110.5),(40,91.5,110.5),(77,91.5,100),(73,54,80),(83,54,80),(101.5,64.5,100),(107,46,62),(126,46,62),(132,16,44),(147.6,16,62),(158,16,62),(174,16,62),(192,16,62),(155,-13,13)]
json.dump(dict(doors=[(c,f,-1,'x') if a=='x' else (f,c,-1,'y') for a,f,c,w,k in OP],drains=DR),open('src/doors.json','w'))
if A.get('plan'): sys.exit()
exec(open('scene/lib.py').read())
# ---------- realistic wall panel: micro-ribs, tint per panel, grime near the floor ----------
def panelmat(n,col):
    m=mat(n,col,.34); t=m.node_tree; N=t.nodes.new; L=t.links.new; P=next(x for x in t.nodes if x.type=='BSDF_PRINCIPLED')
    g=N('ShaderNodeNewGeometry'); sp=N('ShaderNodeSeparateXYZ'); L(g.outputs['Position'],sp.inputs[0])
    def ma(op,a,b=None,c=None):
        q=N('ShaderNodeMath'); q.operation=op
        for i,v in enumerate((a,b,c)):
            if v is None: continue
            if isinstance(v,(int,float)): q.inputs[i].default_value=v
            else: L(v,q.inputs[i])
        return q.outputs[0]
    u=ma('ADD',sp.outputs[0],sp.outputs[1]); rib=ma('POWER',ma('ABSOLUTE',ma('SINE',ma('MULTIPLY',u,pi/.115))),.35)
    b=N('ShaderNodeBump'); b.inputs['Strength'].default_value=.55; b.inputs['Distance'].default_value=.006; L(rib,b.inputs['Height']); L(b.outputs[0],P.inputs['Normal'])
    def noise(sx,sy,sz):
        mp=N('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(sx,sy,sz); L(g.outputs['Position'],mp.inputs[0]); q=N('ShaderNodeTexNoise'); q.inputs['Scale'].default_value=1; q.inputs['Detail'].default_value=5; L(mp.outputs[0],q.inputs['Vector']); return q.outputs[0]
    low=ma('SUBTRACT',1,ma('DIVIDE',sp.outputs[2],.9)); low=ma('MAXIMUM',low,0)
    gr=ma('MULTIPLY',ma('POWER',low,1.6),noise(1.6,1.6,2.5)); st=ma('MAXIMUM',ma('SUBTRACT',noise(5,5,.35),.56),0)
    f=ma('MINIMUM',ma('ADD',ma('MULTIPLY',gr,.9),ma('MULTIPLY',st,.35)),.6)
    mx=N('ShaderNodeMix'); mx.data_type='RGBA'; L(f,mx.inputs[0]); mx.inputs[6].default_value=lin(col); mx.inputs[7].default_value=lin('8C8F82'); L(mx.outputs[2],P.inputs['Base Color'])
    L(ma('ADD',.3,ma('MULTIPLY',noise(3,3,3),.2)),P.inputs['Roughness'])
for n,c in(('pa','F2F4F4'),('pb','EAEDED'),('pc','EFF0EC')): panelmat(n,c)
mat('cap','C4C9CC',.36,.7); mat('copper','B8734A',.3,.9); mat('curt','E7A51E',.42); mat('win','BFD4DA',.12);  0
for n,c in(('v1','4E8A2E'),('v2','E0822B'),('v3','C23A25'),('v4','E6C445'),('v5','87B34A'),('v6','6A3F78')): mat(n,c,.45,noise=(9,9,9),bump=.5)
mat('crateb','2A62B0',.45); mat('crateg','2F8C55',.45); mat('cratey','E2B52A',.45)
exec(open('scene/extra.py').read())
exec(open('scene/pbr.py').read())
B=G()
def ball(mt,p,r):
    v=[];f=[];n=10;m=6
    for i in range(m+1):
        for j in range(n): a=pi*i/m;b=j*math.tau/n; v.append((p[0]+r*math.sin(a)*math.cos(b),p[1]+r*math.sin(a)*math.sin(b),p[2]+r*math.cos(a)))
    for i in range(m):
        for j in range(n): f.append((i*n+j,(i+1)*n+j,(i+1)*n+(j+1)%n,i*n+(j+1)%n))
    B.hid(mt,v,f,True)
    if r>=.022:
        n,m=(4,2) if r<.06 else (6,3) if r<.2 else (14,7); w=[(p[0],p[1],p[2]+r)]+[(p[0]+r*math.sin(pi*i/m)*math.cos(j*math.tau/n),p[1]+r*math.sin(pi*i/m)*math.sin(j*math.tau/n),p[2]+r*math.cos(pi*i/m)) for i in range(1,m) for j in range(n)]+[(p[0],p[1],p[2]-r)]; e=len(w)-1
        B.l(mt,w,[(0,1+j,1+(j+1)%n) for j in range(n)]+[(1+i*n+j,1+(i+1)*n+j,1+(i+1)*n+(j+1)%n,1+i*n+(j+1)%n) for i in range(m-2) for j in range(n)]+[(e,1+(m-2)*n+(j+1)%n,1+(m-2)*n+j) for j in range(n)],True)
def ops(a,f): return sorted((c,w) for A_,F,c,w,k in OP if A_==a and F==f)
DH=2.35
def solid(a,b,o,m=0):
    cur=a; s=[]
    for c,w in o:
        if c+w/2<=a or c-w/2>=b: continue
        s.append((cur,c-w/2-m)); cur=c+w/2+m
    s.append((cur,b)); return [(p,q) for p,q in s if q-p>.02]
def W(ax,f):
    return lambda mt,u0,u1,w0,w1,z0,z1: B.box(mt,*((u0,f+w0,z0,u1,f+w1,z1) if ax=='x' else (f+w0,u0,z0,f+w1,u1,z1)))
def wall(ax,f,a,b):
    bx=W(ax,f); o=ops(ax,f); a-=h; b+=h
    if ax=='y': a+=T*.999; b-=T*.999      # x walls run through the corners
    for u0,u1 in solid(a,b,o):
        n=max(1,round((u1-u0)/1.15))
        for i in range(n):
            p,q=u0+(u1-u0)*i/n,u0+(u1-u0)*(i+1)/n; bx(random.choice(['pa','pa','pb','pc']),p+.004,q-.004,-h,h,0,HW)
            if i:
                bx('seam',p-.012,p+.012,-h+.004,h-.004,0,HW-.002)
                for z in(.75,1.55,2.4):
                    for s in(-1,1):
                        P=[(p+.07,f+s*h,z),(p+.07,f+s*(h+.005),z)]
                        if ax=='y': P=[(y,x,k) for x,y,k in P]
                        B.cyl('gal',P[0],P[1],.02,10)
    for A_,F_,c,w,k in OP:
        if A_!=ax or F_!=f or k=='o' or not a<c<b: continue
        bx('pa',c-w/2,c+w/2,-h,h,DH,HW)
    # aluminium channel cap in 3 m lengths, foam line visible at the joints
    n=max(1,round((b-a)/3)); 
    for i in range(n):
        p,q=a+(b-a)*i/n,a+(b-a)*(i+1)/n; bx('cap',p+.006,q-.006,-h-.012,h+.012,HW-.001,HW+.012); 
        for s in(-1,1): bx('cap',p+.006,q-.006,s*h,s*(h+.012),HW-.06,HW)
for w in WL: wall(*w)
# ---------- floors ----------
def fl(x0,y0,x1,y1): B.add('floor',[(x0,y0,0),(x1,y0,0),(x1,y1,0),(x0,y1,0)],[(0,1,2,3)])
fl(XI,0,X[4],YB); fl(XI,YS,0,YP); fl(0,YS,XP,0); fl(X[4],0,XZ,Y5); fl(X[4],Y5,XJ,YT); fl(0,YK,X[4],YT); fl(XI,YT,XE,YR)
mat('ftile','C3C8CA',.3,coat=.4)
def ff(m,x0,y0,x1,y1): B.add(m,[(x0,y0,0),(x1,y0,0),(x1,y1,0),(x0,y1,0)],[(0,1,2,3)])
def tl(x0,y0,x1,y1,d=.6):
    ff('ftile',x0,y0,x1,y1)
    for i in range(1,int((x1-x0)/d)+1): B.box('seam',x0+i*d-.004,y0,0,x0+i*d+.004,y1,.001)
    for i in range(1,int((y1-y0)/d)+1): B.box('seam',x0,y0+i*d-.004,0,x1,y0+i*d+.004,.001)
ff('fgrey',XI,YB,X[4],YM); ff('fgrey',XI,YM,XK,YK); ff('fgrey',XI,YR,XE,Y8); tl(XK,YM,X[4],YK); tl(XI,YP,0,0); tl(XI,YK,0,YT)
ff('fgrey',XP,YS,B1,0); ff('fgrey',XI,Y8,A1,N2); ff('fgrey',A3,N0,A5,N3); ff('fgrey',B2,YS,B3,YU); tl(A5,N0,B1,N3); mat('carpet','5E7387',.8); [ff('ctA' if (i+j)%2 else 'ctB',B1+i,N0+j*1.0,min(B1+i+1,B3),min(N0+j+1,N3)) for i in range(56) for j in range(38)]
for q in((XI,N2,A1,N4),(A1,Y5+8,A2,N3),(A2,Y5,A3,N3),(A3,Y5,B1,N0),(XZ,0,B1,Y5),(B1,YU,B3,N0),(B1,YS,B2,YU)): fl(*q)
pass
ZB=-.32; o=.2
for i,(x0,y0,x1,y1) in enumerate(((XI-o,YA-o,X[4]+o,YB+o),(XI-o,YS-o,XZ+o,YB),(XI-o,YA,XZ+o,Y5+o),(XI-o,Y5,XJ+o,YT+o),(XI-o,YT,XE+o,N4+o),(XE-o,Y5,B3+o,N3+o),(XP,YS-o,B3+o,Y5+1))):
    B.box('slab',x0,y0,ZB+i*.001,x1,y1,-.004-i*.001); B.box('gal',x0-.012,y0-.012,-.07-i*.001,x1+.012,y1+.012,-.006-i*.001)
for x,y0,y1 in DR:
    B.add('plate',[(x-.15,y0,.006),(x+.15,y0,.006),(x+.15,y1,.006),(x-.15,y1,.006)],[(0,1,2,3)])
    for a in(-.175,.15): B.box('steel',x+a,y0,0,x+a+.025,y1,.01)
    B.box('black',x-.035,y0+.03,.005,x+.035,y1-.03,.0075); n=round((y1-y0)/1.1)
    for i in range(n+1): yy=y0+(y1-y0)*i/n; B.box('rub',x-.15,yy-.007,.005,x+.15,yy+.007,.009)
B.add('plate',[(-7,2.6,.006),(35.8,2.6,.006),(35.8,2.9,.006),(-7,2.9,.006)],[(0,1,2,3)])
for yy in(2.575,2.9): B.box('steel',-7,yy,0,35.8,yy+.025,.01)
# ---------- per-room: cove + bumper rail on all four sides ----------
def edges(r):
    _,x0,y0,x1,y1=r; return [('x',y1,-1,x0+h,x1-h),('x',y0,1,x0+h,x1-h),('y',x1,-1,y0+h,y1-h),('y',x0,1,y0+h,y1-h)]
for r in RM:
    for ax,f,s,a,b in edges(r):
        bx=W(ax,f); oo=ops(ax,f)
        for u0,u1 in solid(a,b,oo):
            k=[(0,.12),(.014,.06),(.045,.022),(.11,.002),(0,.002)]; v=[]
            for u in(u0,u1):
                for d,z in k: v.append((u,f+s*(h+d),z) if ax=='x' else (f+s*(h+d),u,z))
            B.add('cove',v,[(i,(i+1)%5,5+(i+1)%5,5+i) for i in range(5)]+[(0,1,2,3,4),(9,8,7,6,5)])
        for u0,u1 in solid(a+.2,b-.2,oo,.16):
            if u1-u0<.35: continue
            pt=lambda u,d,z:(u,f+s*(h+d),z) if ax=='x' else (f+s*(h+d),u,z)
            for z,rr in((.36,.034),(.17,.026)): B.cyl('steel',pt(u0,.2,z),pt(u1,.2,z),rr,12); [ball('steel',pt(q_,.2,z),rr*1.05) for q_ in(u0,u1)]
            n=max(1,round((u1-u0)/1.3))
            for i in range(n+1):
                u=u0+.04+(u1-u0-.08)*i/n; B.cyl('steel',pt(u,.2,0),pt(u,.2,.37),.028,10); B.cyl('dsteel',pt(u,.2,0),pt(u,.2,.014),.065,12)
# ---------- doors (local frame: opening centred on origin, leaf on the -y side) ----------
def LM(ax,f,c): return Matrix.Translation((c,f,0)) if ax=='x' else Matrix.Translation((f,c,0))@Matrix.Rotation(-H2,4,'Z')
def frame(M_,w):
    bb=lambda mt,*a:B.box(mt,*a,M_); q=w/2
    for s in(-1,1):
        bb('dsteel',-q-.1,s*h,0,-q,s*(h+.03),DH+.1); bb('dsteel',q,s*h,0,q+.1,s*(h+.03),DH+.1); bb('dsteel',-q,s*h,DH,q,s*(h+.03),DH+.1)
    bb('dsteel',-q,-h,0,-q+.02,h,DH); bb('dsteel',q-.02,-h,0,q,h,DH); bb('dsteel',-q,-h,DH-.02,q,h,DH); bb('dsteel',-q,-h,0,q,h,.007)
    return bb
def slide(M_,w,op,d=1):
    bb=frame(M_,w); q=w/2; y=-h-.05; sh=d*op*(w+.05); a,b=-q-.09+sh,q+.09+sh
    bb('rub',a,y,.015,b,y-.02,DH+.07); bb('steel',a+.015,y-.02,.03,b-.015,y-.11,DH+.055)
    for z in(.03,DH+.015): bb('dsteel',a+.015,y-.108,z,b-.015,y-.116,z+.04)
    for u in(a+.015,b-.055): bb('dsteel',u,y-.108,.03,u+.04,y-.116,DH+.055)
    bb('dsteel',a+.08,y-.11,.12,b-.08,y-.117,.5)
    bb('rub',a+w*.62 if d<0 else a+w*.2,y-.108,1.45,(a+w*.62 if d<0 else a+w*.2)+.42,y-.118,1.95); u=(a+w*.62 if d<0 else a+w*.2)+.03; bb('win',u,y-.112,1.48,u+.36,y-.121,1.92)
    t0,t1=(-q-.15,q+.15+w) if d>0 else (-q-.15-w,q+.15)
    bb('gal',t0,-h,DH+.17,t1,-h-.2,DH+.2); bb('clad',t0,y-.09,DH+.15,t1,y-.15,DH+.29)         # track cover
    for u in(a+.25,b-.33): bb('dsteel',u,y-.112,DH-.12,u+.08,y-.135,DH+.24); B.cyl('rub',tuple(M_@Vector((u+.04,y-.1,DH+.21))),tuple(M_@Vector((u+.04,y-.16,DH+.21))),.045,14)
    e=b-.16 if d<0 else a+.16; e=a+.16 if d>0 else b-.16
    P=lambda *p:tuple(M_@Vector(p))
    B.cyl('steel',P(e,y-.18,.85),P(e,y-.18,1.5),.02); [B.cyl('dsteel',P(e,y-.11,z),P(e,y-.18,z),.014,8) for z in(.92,1.43)]
    for u in(a+.1,b-.1): bb('gal',u-.05,y-.03,0,u+.05,y-.1,.05)
def shutter(M_,w,op):
    bb=frame(M_,w); q=w/2; z0=.03+op*2.0
    for s in(-1,1): bb('gal',s*(q+.02),-h-.02,0,s*(q+.24),-h-.2,DH+.12)
    B.cyl('clad',tuple(M_@Vector((-q-.3,-h-.24,DH+.3))),tuple(M_@Vector((q+.3,-h-.24,DH+.3))),.225,28); [bb('gal',s*(q+.3),-h-.01,DH+.06,s*(q+.33),-h-.47,DH+.53) for s in(-1,1)]; bb('dsteel',q+.3,-h-.08,DH+.12,q+.56,-h-.36,DH+.42)
    y=-h-.11; bb('gal',-q,y,z0,q,y-.012,DH+.06)
    for k in range(int((DH+.05-z0)/.085)): z=z0+k*.085; bb('cap',-q,y-.012,z+.006,q,y-.026,z+.079)
    bb('rub',-q,y+.02,z0-.03,q,y-.045,z0+.08)
    for k in range(6): bb('yel' if k%2 else 'rub',-q-.23,-h-.2,.1+k*.2,-q-.04,-h-.205,.3+k*.2); bb('yel' if k%2 else 'rub',q+.04,-h-.2,.1+k*.2,q+.23,-h-.205,.3+k*.2)
    bb('black',-q-.75,-h,1.2,-q-.5,-h-.12,1.6); B.cyl('red',tuple(M_@Vector((-q-.62,-h-.12,1.3))),tuple(M_@Vector((-q-.62,-h-.15,1.3))),.04)
    B.cyl('led',tuple(M_@Vector((-q-.62,-h-.12,1.48))),tuple(M_@Vector((-q-.62,-h-.145,1.48))),.03)
def disp(M_,u,v,nm):
    bb=lambda mt,*a:B.box(mt,*a,M_); f=-h
    bb('dsteel',u-.27,f,1.5,u+.27,f-.03,1.8); bb('black',u-.25,f-.03,1.52,u+.25,f-.06,1.78); ltext(v+'°C',M_,(u,f-.063,1.65),.16,'led')
    bb('white',u-.34,f,1.92,u+.34,f-.01,2.16); ltext(nm,M_,(u,f-.013,2.04),.14,'black')
for ax,f,c,w,k,o_,d in [q for q in OPX if q[4]!='o']:
    M_=LM(ax,f,c); slide(M_,w,o_,d) if k=='s' else shutter(M_,w,o_)
for i,(v,n) in enumerate(zip(('8.0','0.4','7.6','6.1','1.9'),('CSR.3','CHILL 2','CHILL 5','CHILL 4','CHILL 3'))): disp(LM('x',YA,OP[i][2]),-OP[i][3]/2-.55,v,n)
# ---------- evaporators (local frame: wall face at y=0 looking to -y) ----------
P3=lambda M_,*p:tuple(M_@Vector(p))
def evap(ax,f,c,w):     # returns world drop point on the wall line
    M_=LM(ax,f,c)@Matrix.Translation((0,-h,0)); bb=lambda mt,*a:B.box(mt,*a,M_); z0,z1=2.1,2.78; y1,y0=-.22,-.85
    bb('evap',-w/2,y0,z0,w/2,y1,z1); bb('dsteel',-w/2-.02,y0-.02,z0-.06,w/2+.02,y1,z0)
    for s in(-1,1):
        bb('gal',s*w/2,y0+.02,z0,s*(w/2+.04),y1-.02,z1)
        for y in(y0+.1,y1-.1): B.cyl('steel',P3(M_,s*(w/2-.12),y,z1),P3(M_,s*(w/2-.12),y,HW+.1),.013,8)
        bb('gal',s*(w/2-.12)-.025,y0,HW+.05,s*(w/2-.12)+.025,h*2,HW+.09)
    r=min(.27,w/6-.035)
    for i in(-1,0,1):
        cx,cz=i*w/3,(z0+z1)/2; B.cyl('fan',P3(M_,cx,y0,cz),P3(M_,cx,y0-.012,cz),r,32); B.torus('dsteel',(cx,y0-.03,cz),r,.02,R=M_)
        for k in(.35,.55,.75): B.torus('dsteel',(cx,y0-.055,cz),r*k,.0045,24,4,R=M_)
        LOX.FAN.append(([tuple(q_) for q_ in M_@Matrix.Translation((cx,y0-.024,cz))],r)); LOX.nl+=1
        for k in range(5): B.box('slab',-.06,-.003,.04,.06,.003,r*.88,M_@Matrix.Translation((cx,y0-.024,cz))@Matrix.Rotation(k*math.tau/5+i,4,'Y')@Matrix.Rotation(.35,4,'X'))
        LOX.nl-=1
        for k in range(4): B.cyl('dsteel',(0,0,-r),(0,0,r),.005,6,M_@Matrix.Translation((cx,y0-.055,cz))@Matrix.Rotation(k*pi/4,4,'Y'))
        B.cyl('black',P3(M_,cx,y0-.01,cz),P3(M_,cx,y0-.06,cz),.055,16)
    # suction (insulated), liquid (copper), solenoid + expansion valve, drain
    u=w/2+.24
    for d,rr,mt,z in((0,.06,'pipeb',2.3),(.17,.026,'copper',2.55)):
        B.cyl(mt,P3(M_,w/2,-.5,z),P3(M_,u+d,-.5,z),rr); B.cyl(mt,P3(M_,u+d,-.5,z),P3(M_,u+d,-.5,HW+.3),rr); ball(mt,P3(M_,u+d,-.5,z),rr); ball(mt,P3(M_,u+d,-.5,HW+.3),rr); B.cyl(mt,P3(M_,u+d,-.5,HW+.3),P3(M_,u+d,h,HW+.3),rr)
    B.box('blue',u+.12,-.55,2.72,u+.22,-.45,2.86,M_); B.cyl('red',P3(M_,u,-.6,2.75),P3(M_,u,-.66,2.75),.07); B.cyl('dsteel',P3(M_,u,-.5,2.75),P3(M_,u,-.62,2.75),.02)
    B.cyl('white',P3(M_,-w/2+.1,-.5,2.05),P3(M_,-w/2-.15,-.06,1.98),.024); B.cyl('white',P3(M_,-w/2-.15,-.06,1.98),P3(M_,-w/2-.15,-.06,.05),.024)
evap('x',YB,5.2,3.2)
for c in(14.9,20.2,26.4,32.6): evap('x',YC,c,2.3)
evap('x',YB,-4,2.7); evap('x',YI,-4,2.7); evap('x',0,6.5,2.2); evap('x',0,13.6,2.0); evap('x',YP,6.6,2.2); evap('y',X[4],2.7,2.6); evap('x',YA,11.0,2.0)
for c in(20,28.5): evap('x',0,c,3.0)
for c in(45.2,56.6): evap('x',0,c,3.2); evap('x',YB,c,3.2)
evap('x',YP,-4.6,2.4)
for y,cs in((N4,(8,26,44)),(N3,(69,82)),(N2,(68,80)),(N1,(68,80)),(N0,(100,114,128,150,160)),(YU,(148.8,161))): [evap('x',y,c,2.8) for c in cs]
for c in(9.4,21.4,33.4,46,56): evap('x',YT,c,2.8)
for c in(68.5,80): evap('x',Y5,c,3.0); evap('x',YT,c,2.8)
for c in(97,105.5): evap('x',Y4,c,2.8)
for c in(45.6,57.5): evap('x',FM,c,3.0)
# ---------- refrigeration mains on trapeze supports above the walls ----------
def main(pts,z,off,mats):
    for r,mt,dy,dz in mats:
        q=[Vector((x+off[0]*dy,y+off[1]*dy,z+dz)) for x,y in pts]
        for a,b in zip(q,q[1:]):
            B.cyl(mt,a,b,r,18); L=(b-a).length; d=(b-a)/L
            if mt=='clad':
                n=int(L/1.0)
                for i in range(1,n+1): c=a+d*(L*i/(n+1)); B.cyl('gal',c-d*.02,c+d*.02,r+.006,18)
        for c in q: ball(mt,c,r*1.04)
MS=((.11,'clad',-.2,.0),(.085,'pipeb',.03,-.01),(.04,'copper',.19,-.05),(.03,'white',.29,-.06))
zt=HW+.32; XR=40.0
main([(34,21),(34,YC),(12,YC)],zt,(0,1),MS); main([(34,YC),(X[4],YC)],zt,(0,1),MS[1:]); main([(12,YC),(12,YB)],zt+.02,(1,0),MS); main([(12,YB),(-4,YB)],zt,(0,1),MS); main([(0,YB),(0,YP)],zt+.02,(1,0),MS[1:])
main([(0,YP),(-3.0,YP)],zt,(0,1),MS[1:]); main([(0,YP),(7.9,YP)],zt,(0,1),MS[1:]); main([(0,0),(14.8,0)],zt,(0,1),MS[1:]); main([(0,YI),(-2.4,YI)],zt,(0,1),MS[1:]); main([(X[4],YC),(X[4],0)],zt+.02,(1,0),MS[1:]); main([(12.2,YC),(12.2,YA)],zt+.02,(1,0),MS[2:])
main([(21.8,0),(XE,0),(XE,FM),(47.4,FM)],zt,(0,1),MS[1:]); main([(34,21),(XC,21)],zt,(0,1),MS); main([(XC,YB),(XC,YT)],zt+.02,(1,0),MS); main([(XC,YB),(58.6,YB)],zt,(0,1),MS[1:])
main([(XE,YT),(XE,N4),(9.8,N4)],zt,(0,1),MS[1:]); main([(XE,N3),(84,N3)],zt,(0,1),MS[1:]); main([(XE,N2),(82,N2)],zt,(0,1),MS[1:]); main([(XE,N1),(82,N1)],zt,(0,1),MS[1:]); main([(81.8,YT),(A2,YT),(A2,N0),(161.8,N0)],zt,(0,1),MS[1:]); main([(B1,N0),(B1,YU),(162.8,YU)],zt,(0,1),MS[1:]); main([(11,YT),(81.8,YT)],zt,(0,1),MS[1:]); main([(XE,YT),(XE,Y5)],zt+.02,(1,0),MS[1:]); main([(XE,Y5),(XP,Y5)],zt,(0,1),MS[1:]); main([(XP,Y5),(XP,Y4)],zt+.02,(1,0),MS[1:]); main([(XP,Y4),(107.3,Y4)],zt,(0,1),MS[1:])
main([(0,YP),(-3.0,YP)],zt,(0,1),MS[1:]); main([(0,YP),(7.9,YP)],zt,(0,1),MS[1:]); main([(0,0),(14.8,0)],zt,(0,1),MS[1:]); main([(0,YI),(-2.4,YI)],zt,(0,1),MS[1:]); main([(X[4],YC),(X[4],1.2)],zt+.02,(1,0),MS[1:]); main([(12.2,YC),(12.2,YA)],zt+.02,(1,0),MS[2:])
def sup(ax,f,a,b):
    bx=W(ax,f); u=a
    while u<b:
        bx('gal',u-.025,u+.025,-.36,.38,HW+.13,HW+.17)
        for w in(-.05,.05): bx('gal',u-.02,u+.02,w-.012,w+.012,HW,HW+.14)
        u+=1.9
for s_ in(('x',YC,12.6,X[4]),('x',YB,-3.8,12),('y',0,YP+.5,-.3),('y',0,YA+.3,YB),('x',YP,.6,8),('x',0,.6,14.8),('y',X[4],1.3,YC),('y',12,YA+.5,YB),('x',0,16.5,58.5),('x',YB,XC+.6,58.4),('x',Y5,63,87),('x',Y4,89,107),('x',FM,47.5,61.5),('y',XE,FM+.5,-.5),('y',XC,YB+.5,YT),('x',YT,11.5,81.5),('x',N4,10,61),('x',N3,63,84),('x',N2,63,82),('x',N1,63,82),('x',N0,94,161),('y',B1,YU+.5,N0),('y',XE,YT+.5,N4)): sup(*s_)
# main uprights inside CSR.3 for the header crossing the room
for x in(4,8): 
    for y in(YC-.36,YC+.38): pass
# ---------- emergency alarm in every room, lights ----------
def alarm(ax,f,u):
    M_=LM(ax,f,u)@Matrix.Translation((0,-h,0)); bb=lambda mt,*a:B.box(mt,*a,M_)
    bb('yel',-.2,0,1.2,.2,-.012,1.78); bb('white',-.15,-.012,1.25,.15,-.09,1.5); B.cyl('red',P3(M_,0,-.09,1.375),P3(M_,0,-.15,1.375),.075,20); ltext('ALARM',M_,(0,-.014,1.65),.115,'black')
    bb('white',-.1,0,2.12,.1,-.13,2.18); B.cyl('beacon',P3(M_,0,-.075,2.18),P3(M_,0,-.075,2.36),.07,16); B.cyl('red',P3(M_,0,-.075,2.36),P3(M_,0,-.075,2.38),.075,16); B.cyl('white',P3(M_,0,-.02,1.78),P3(M_,0,-.02,2.12),.012,8)
for a in(('x',YB,8.6),('x',YC,12.6),('x',YC,18.75),('x',YC,24.95),('x',YC,31.15),('x',YB,24.4),('x',YB,-1.2),('x',YI,-1.2),('x',YA,16.35),('x',YA,30.0),('x',0,.75),('x',YP,.75),('x',0,8.95),('x',0,34.6),('x',0,60.6),('x',YB,60.6),('x',YK,13.2),('x',YK,25.3),('x',YT,1.3),('x',YT,-7.2),('x',Y8,-7),('x',0,-1.2),('x',YT,60.6),('y',XC,24),('x',YR,-7),('x',YT,63.4),('x',Y5,86.5),('y',XP,6),('y',XP,-15),('x',FM,60.6),('x',Y4,93.2),('x',YU,109),('x',0,109),('x',Y5,94.2),('x',N2,-7),('x',N4,-7),('x',N3,63.3),('x',N2,63.3),('x',N1,63.3),('x',N3,94.2),('x',N3,111.2),('x',N3,133.8),('x',N2,133.8),('x',N3,146.5),('x',N0,94.3),('x',N0,146.3),('x',N0,167),('x',YU,146.2),('x',SC,146.5),('x',YU,167)): alarm(*a)
def tube(ax,f,s,u,z=2.62,L=1.3):
    bx=W(ax,f+s*h) if False else W(ax,f); d=lambda k:s*(h+k)
    bx('evap',u-L/2,u+L/2,d(0),d(.05),z-.06,z+.06); bx('tube',u-L/2+.05,u+L/2-.05,d(.05),d(.1),z-.042,z+.042)
    for e in(-1,1): bx('evap',u+e*L/2,u+e*(L/2-.05),d(0),d(.105),z-.062,z+.062)
for n,x0,y0,x1,y1 in RM:
    if n=='ANTE 1B':
        for u in(9.6,12.7,17.7,24.0,30.2-1.0,35.6): tube('x',YA,-1,u)
        for u in(2,6,18,22,26,30,34): tube('x',0,1,u)
    elif n=='ทางเดิน':
        for u in(14,18,22,26.5,30.5,35): tube('x',YB,-1,u); tube('x',YC,1,u-1.2 if u<20 else u-2)
    else:
        n_=max(2,round((y1-y0)/3.2))
        for i in range(n_):
            y=y0+(y1-y0)*(i+.5)/n_
            for ax,s,xx in(('y',-1,x1),('y',1,x0)):
                if not any(abs(y-c)<w/2+1.0 for c,w in ops('y',xx)): tube('y',xx,s,y)
# ---------- electrical panel ----------
f=YB-h
B.box('dsteel',.6,f,1.05,1.5,f-.25,2.2); B.box('steel',.63,f-.25,1.08,1.47,f-.265,2.17); B.box('black',.8,f-.265,1.8,1.3,f-.27,2.02)
for i,c in enumerate(('red','led','yel')): B.cyl(c,(.87+i*.17,f-.265,1.62),(.87+i*.17,f-.3,1.62),.035)
for i in range(3): B.cyl('pipe',(.8+i*.22,f-.12,2.2),(.8+i*.22,f-.12,HW+.1),.02)
# ---------- racks ----------
exec(open('scene/racks.py').read())
def marks(xx,ys):
    return
    for i,y in enumerate(ys): B.box('white',xx-h,y-.2,2.02,xx-h-.007,y+.2,2.42); 0
def col(x,ys,s,skip=()):
    for i,y in enumerate(ys):
        if i not in skip: put(x+s*(h+.72),y,s*H2)
yy=lambda top,n,d=1.0:[top-i*d for i in range(n)]
col(0,yy(12.3,3),1); col(12,yy(14.2,7),-1,{5}); col(0,yy(17.0,2),1); 
for i in range(5): put(4.4,14.2-i*1.0,H2); 
for i in range(4): put(9.0,14.2-i*1.0,H2)
marks(12,yy(14.2,5))
col(X[1],yy(13.4,4),-1); col(X[0],yy(12.4,2),1)
col(X[1],yy(12.6,6),1); col(X[2],yy(12.6,6),-1,{4}); col(X[2],yy(12.6,5),1); col(X[3],yy(13.4,3),-1); col(X[3],yy(13.0,3),1); col(X[4],yy(12.6,5),-1,{3})
for ys,x0,x1 in((yy(16.6,4),XI,0),(yy(10.4,4),XI,0)): col(x0,ys,1); 
for i in range(2): put(-5.6,16.4-i*1.0,H2); put(-5.6,10.2-i*1.0,H2)
col(XM,yy(-1.6,6,1.1),-1); col(0,yy(-2.6,5,1.1),1,{3}); marks(XM,yy(-1.6,5,1.1))
col(XW,yy(-1.8,26,1.15),-1,{5,11,18}); col(XM,yy(-3.0,24,1.15),1,{4,8,9,17}); marks(XW,yy(-1.8,5,1.15))
put(23.4,1.2,0); put(24.4,1.25,0); put(28.6,1.2,0)
# ---------- vegetable & fruit preparation ----------
def crate(x,y,z,c,v,rz=0):
    R=Matrix.Translation((x,y,z))@Matrix.Rotation(rz,4,'Z'); a,b,t,e=.3,.2,.2,.014
    for q in((-a,-b,0,a,b,.012),(-a,-b,0,-a+e,b,t),(a-e,-b,0,a,b,t),(-a,-b,0,a,-b+e,t),(-a,b-e,0,a,b,t)): B.box(c,*q,R)
    if v:
        for i in range(6):
            for j in range(4): LOX.nl+=1; p=R@Vector((-.235+i*.094+random.uniform(-.015,.015),-.135+j*.09+random.uniform(-.015,.015),.15+random.uniform(0,.05))); ball(v,p,random.uniform(.045,.06)); LOX.nl-=1
        B.l(v,[tuple(R@Vector(p)) for p in((-.28,-.18,.15),(.28,-.18,.15),(.28,.18,.15),(-.28,.18,.15),(0,0,.24))],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],False)
def table(x,y,w,d,rz=0):
    R=Matrix.Translation((x,y,0))@Matrix.Rotation(rz,4,'Z'); bb=lambda mt,*a:B.box(mt,*a,R)
    bb('steel',-w/2,-d/2,.86,w/2,d/2,.9); bb('steel',-w/2+.06,-d/2+.06,.28,w/2-.06,d/2-.06,.3)
    for sx in(-1,1):
        for sy in(-1,1): bb('steel',sx*(w/2-.07)-.02,sy*(d/2-.07)-.02,0,sx*(w/2-.07)+.02,sy*(d/2-.07)+.02,.86)
    return R
CR=['crateb','crateg','cratey']; VG=['v1','v2','v3','v4','v5','v6']
for y in(-11.6,-14.4,-17.2,-20.0,-22.8,-25.6,-28.4):
    [table(x,y,w,.95) for x,w in((-5.4,2.2),(-1.5,2.0),(2.3,2.2),(6.3,1.9))]
    for x,w in((-5.4,2.2),(-1.5,2.0),(2.3,2.2),(6.3,1.9)):
        B.box('white',x-.32,y-.22,.9,x+.18,y+.2,.92)
        v=random.choice(VG)
        for k in range(16): ball(v,(x-.07+random.gauss(0,.12),y+random.gauss(0,.09),.945),random.uniform(.02,.035))
        crate(x-w/2+.36,y,.9,random.choice(CR),random.choice(VG),random.uniform(-.1,.1)); crate(x+w/2-.36,y,.9,random.choice(CR),random.choice(VG),random.uniform(-.1,.1)); crate(x,y,.3,random.choice(CR),random.choice(VG))
for i in range(4):                                   # crate stacks on pallets along the right wall
    y=-10.6-i*.0; 
for x,y in((7.6,-10.2),(7.6,-12.7),(7.6,-15.0),(7.6,-18.6),(7.6,-21.4),(7.6,-24.2),(7.6,-27),(7.6,-31),(1.0,-31.4),(2.0,-31.4),(3.0,-31.4),(-7,-31.4),(-6,-31.4),(-2.6,-31.4)):
    B.box('crateb',x-.42,y-.5,.02,x+.42,y+.5,.14)
    for sy in(-.24,.24):
        n=random.randint(3,6); c=random.choice(CR)
        for k in range(n): crate(x,y+sy,.14+k*.205,c,random.choice(VG) if k==n-1 else None)
R=table(-7.25,-12.8,2.2,.8,H2)                          # wash sinks, left wall
for s in(-.5,.5): B.box('black',s-.38,-.28,.895,s+.38,.28,.904,R); B.cyl('steel',tuple(R@Vector((s,.33,.9))),tuple(R@Vector((s,.33,1.25))),.02); B.cyl('steel',tuple(R@Vector((s,.33,1.25))),tuple(R@Vector((s,.08,1.2))),.017)
exec(open('scene/mach.py').read())
exec(open('scene/after.py').read())
BM=B; B=G()
exec(open('scene/mep.py').read())
BP,B=B,BM
exec(open('scene/hum.py').read())
for XS_ in RR: OPN[(round(XS_[0][0],1),round(XS_[1],1))]=[i for i,q in enumerate(XS_[0]) if any(abs(q-a)<.1 and abs(XS_[1]-b)<.1 for a,b in OPV)]
exec(open('scene/life.py').read())
for o_ in BP.objs('p'): sc.collection.objects.link(o_)
for o_ in B.objs('b',.004): sc.collection.objects.link(o_)
gr=G(); gr.add('ground',[(-1200,-1200,ZB-1.1),(1200,-1200,ZB-1.1),(1200,1200,ZB-1.1),(-1200,1200,ZB-1.1)],[(0,1,2,3)])
for o_ in gr.objs('g'): sc.collection.objects.link(o_)
# ---------- light rig, camera, render ----------
def area(p,t,size,e,cl):
    l=bpy.data.lights.new('a','AREA'); l.energy=e; l.size=size; l.color=cl; q=bpy.data.objects.new('a',l); q.location=p; q.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler(); q.visible_glossy=False; sc.collection.objects.link(q)
C=Vector((96,33,0)); K=float(A.get('key',800000)); az,el=math.radians(float(A.get('az',22))),math.radians(float(A.get('el',48)))
back=A.get('view')=='back'; sg=-1 if back else 1
area(C+Vector((-200,-60,250)),C,72,K*2.35,(1,.985,.96)); area(C+Vector((120,150,95)),C,46,K*.42,(.74,.85,1)); area(C+Vector((-28,-180,126)),C,86,K*.12,(1,.99,.97))
def strip(p,sx,sy,e):
    m=bpy.data.materials.new('st'); m.use_nodes=True; m.node_tree.nodes.clear(); em=m.node_tree.nodes.new('ShaderNodeEmission'); o_=m.node_tree.nodes.new('ShaderNodeOutputMaterial'); em.inputs[1].default_value=e; m.node_tree.links.new(em.outputs[0],o_.inputs[0])
    me=bpy.data.meshes.new('st'); me.from_pydata([(-sx,-sy,0),(sx,-sy,0),(sx,sy,0),(-sx,sy,0)],[],[(0,1,2,3)]); me.materials.append(m); q=bpy.data.objects.new('st',me); q.location=p; q.rotation_euler=(C-Vector(p)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(q)
    q.visible_camera=q.visible_diffuse=q.visible_shadow=q.visible_transmission=False
SG=float(A.get('sg',1.9))
for dx in(-70,0,70): strip(C+Vector((60+dx,150,165)),13,75,SG)
strip(C+Vector((-140,20,120)),30,60,SG*.8)
w=bpy.data.worlds.new('w'); sc.world=w
try: w.use_nodes=True
except Exception: pass
bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND'); ev_=w.node_tree.nodes.new('ShaderNodeTexEnvironment'); ev_.image=bpy.data.images.load(f"{ROOT}/assets/ph/h/{A.get('hdr','studio_small_09')}.hdr"); tc_=w.node_tree.nodes.new('ShaderNodeTexCoord'); mp_=w.node_tree.nodes.new('ShaderNodeMapping'); mp_.inputs['Rotation'].default_value=(0,0,math.radians(float(A.get('hr',60)))); w.node_tree.links.new(tc_.outputs['Generated'],mp_.inputs[0]); w.node_tree.links.new(mp_.outputs[0],ev_.inputs[0]); w.node_tree.links.new(ev_.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=float(A.get('amb',.2))
nt=w.node_tree; lp=nt.nodes.new('ShaderNodeLightPath'); mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs[3].default_value=float(A.get('amb',.22)); mr.inputs[4].default_value=float(A.get('gl',1.0)); nt.links.new(lp.outputs['Is Glossy Ray'],mr.inputs[0]); nt.links.new(mr.outputs[0],bg.inputs[1])

exec(open("scene/dump.py").read())
# floor picture only when asked: python run.py scene/main.py w=100 fw=6144 fs=20
if A.get('fw'): exec(open('scene/floor.py').read())
