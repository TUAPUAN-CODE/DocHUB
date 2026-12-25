# every sign, paper, sticker, spill and steam picture -> w/s/*.png (needs the Thai font package fonts-tlwg-loma-otf)
import numpy as np, math, random, os
from PIL import Image,ImageDraw,ImageFont,ImageFilter
os.makedirs('w/s',exist_ok=True); R=random.Random(4); N=np.random.RandomState(4)
def fnt(z,b=1): return ImageFont.truetype('/usr/share/fonts/opentype/tlwg/Loma-Bold.otf' if b else '/usr/share/fonts/opentype/tlwg/Loma.otf',z)
def ct(d,x,y,t,z,c,b=1,mw=None):
    f=fnt(z,b)
    while mw and d.textlength(t,f)>mw: z-=2; f=fnt(z,b)
    d.text((x,y),t,c,f,anchor='mm')
def age(im,k=.12):
    a=np.asarray(im.convert('RGB'),float); h,w=a.shape[:2]; n=np.asarray(Image.fromarray((N.rand(9,9)*255).astype('uint8')).resize((w,h),3),float)/255; n2=np.asarray(Image.fromarray((N.rand(h//6+1,w//6+1)*255).astype('uint8')).resize((w,h),3),float)/255
    a*=(1-k*n*1.6)[...,None]; a*=(1-.25*(n2>.93))[...,None]; a[...,2]*=1-k*.5; return Image.fromarray(np.clip(a,0,255).astype('uint8'))
def save(im,n,k=.12): age(im,k).save(f'w/s/{n}.png')
def warn(n,t,sub,c='#F5C400',ic='!'):
    im=Image.new('RGB',(420,560),c); d=ImageDraw.Draw(im); d.rectangle((8,8,411,551),outline='#111',width=8); d.polygon([(210,50),(70,290),(350,290)],fill='#111'); d.polygon([(210,92),(106,270),(314,270)],fill=c); ct(d,210,205,ic,120,'#111'); d.rectangle((24,320,396,536),fill='#fff'); ct(d,210,385,t,60,'#111',mw=350); ct(d,210,470,sub,36,'#333',0,350); save(im,n)
warn('w_slip','ระวังพื้นลื่น','Wet Floor'); warn('w_hot','ระวังผิวร้อน','Hot Surface',ic='!'); warn('w_steam','ระวังไอน้ำร้อน','Hot Steam',ic='♨' if 0 else '!'); warn('w_elec','อันตรายไฟฟ้า','High Voltage',ic='ϟ' if 0 else 'V'); warn('w_hand','ระวังเครื่องหนีบมือ','Pinch Point'); warn('w_press','ภาชนะรับแรงดัน','Pressure Vessel',ic='P'); warn('w_nh3','ระวังสารทำความเย็น','Refrigerant',ic='R')
def must(n,t,sub,c):
    im=Image.new('RGB',(420,560),'#fff'); d=ImageDraw.Draw(im); d.rounded_rectangle((8,8,411,551),20,outline=c,width=10); d.ellipse((90,40,330,280),fill=c)
    if c=='#C8201E': d.ellipse((120,70,300,250),fill='#fff'); d.line((140,90,280,230),fill=c,width=26)
    else: d.ellipse((165,90,255,180),fill='#fff'); d.rounded_rectangle((140,190,280,250),20,fill='#fff'); d.rectangle((160,140,260,165),fill=c)
    ct(d,210,370,t,58,'#111',mw=370); ct(d,210,460,sub,34,'#444',0,370); save(im,n)
must('m_mask','สวมหน้ากาก','Wear Mask','#0B5CAD'); must('m_glove','สวมถุงมือ','Wear Gloves','#0B5CAD'); must('m_wash','ล้างมือก่อนเข้า','Wash Hands','#0B5CAD'); must('m_ear','สวมที่ครอบหู','Ear Protection','#0B5CAD'); must('n_smoke','ห้ามสูบบุหรี่','No Smoking','#C8201E'); must('n_food','ห้ามนำอาหารเข้า','No Food or Drink','#C8201E'); must('n_entry','ห้ามเข้า','Authorised Only','#C8201E')
im=Image.new('RGB',(640,260),'#0A8A45'); d=ImageDraw.Draw(im); ct(d,390,100,'ทางออก',90,'#fff'); ct(d,390,200,'EXIT',64,'#fff'); d.polygon([(40,130),(130,50),(130,100),(210,100),(210,160),(130,160),(130,210)],fill='#fff'); save(im,'exit',.05)
def paper(n,t,k,land=0,c='#1F4E8C'):
    w,h=(840,600) if land else(600,840); im=Image.new('RGB',(w,h),'#F6F5EF'); d=ImageDraw.Draw(im); d.rectangle((0,0,w,80),fill=c); ct(d,w//2,40,t,40,'#fff',mw=w-40); y=110
    if k=='txt':
        while y<h-60: d.line((40,y,R.randint(w//2,w-40),y),fill='#555',width=5); y+=24
        d.rectangle((w-220,h-120,w-40,h-40),outline='#333',width=3); d.line([(w-200+i*12,h-80+R.randint(-20,20)) for i in range(13)],fill='#173A9A',width=4)
    if k=='tab':
        for i in range(14): d.line((30,110+i*((h-150)//13),w-30,110+i*((h-150)//13)),fill='#777',width=2)
        for i in range(8): d.line((30+i*(w-60)//7,110,30+i*(w-60)//7,110+13*((h-150)//13)),fill='#777',width=2)
        for i in range(60): x,y=30+R.randint(0,6)*(w-60)//7+22,118+R.randint(1,9)*((h-150)//13)+18; d.line([(x,y),(x+10,y+9),(x+26,y-10)],fill=R.choice(['#1B3FA8','#1B3FA8','#B3221E']),width=4)
    if k=='pic':
        for i in range(2):
            for j in range(3): x,y=40+i*(w-60)//2,110+j*(h-140)//3; c2=R.choice(['#8FA9B5','#7FA06A','#A9A08C','#B7887A']); d.rectangle((x,y,x+(w-110)//2,y+(h-140)//3-60),fill=c2); d.rectangle((x+40,y+50,x+130,y+130),fill='#D8DEE0'); d.line((x,y+(h-140)//3-40,x+180,y+(h-140)//3-40),fill='#444',width=6)
    save(im,n,.16)
paper('p_wi','วิธีการปฏิบัติงาน (WI)','pic'); paper('p_check','ใบตรวจเช็คประจำวัน','tab',1); paper('p_clean','ตารางทำความสะอาด','tab',c='#2F7D4F'); paper('p_note','ประกาศ','txt',c='#A32A25'); paper('p_temp','บันทึกอุณหภูมิ','tab',c='#4A4F57'); paper('p_ccp','จุดควบคุมวิกฤต CCP','txt',c='#C0541B')
# training matrix / 5S boards
im=Image.new('RGB',(1400,900),'#EDEFF0'); d=ImageDraw.Draw(im); d.rectangle((0,0,1400,110),fill='#15508F'); ct(d,700,55,'ตารางทักษะและการอบรมพนักงาน  Skill Matrix',58,'#fff')
for i in range(10):
    y=190+i*68; d.ellipse((40,y-26,92,y+26),fill='#B98F70'); d.pieslice((40,y-26,92,y+26),180,360,fill='#F4F4F2'); d.line((110,y,300,y),fill='#444',width=7)
    for j in range(11): x=360+j*94; d.ellipse((x-24,y-24,x+24,y+24),outline='#333',width=3,fill='#fff'); d.pieslice((x-24,y-24,x+24,y+24),-90,-90+90*R.randint(0,4),fill='#1F8A4C')
save(im,'b_train',.08)
im=Image.new('RGB',(1400,900),'#F4F2EA'); d=ImageDraw.Draw(im); d.rectangle((0,0,1400,110),fill='#1E7B46'); ct(d,700,55,'บอร์ดกิจกรรม 5ส และความปลอดภัย',60,'#fff')
for i,c in enumerate(('#C9302C','#E28B1C','#E6C71E','#2F8F4E','#2C6CB0')): d.rectangle((40+i*270,140,290+i*270,210),fill=c); ct(d,165+i*270,175,('สะสาง','สะดวก','สะอาด','สุขลักษณะ','สร้างนิสัย')[i],40,'#fff',mw=230)
for i in range(4):
    x=40+i*340; d.rectangle((x,250,x+300,850),fill='#fff',outline='#999',width=3)
    if i%2: [d.rectangle((x+25+k*45,820-R.randint(60,400),x+55+k*45,820),fill='#2C6CB0') for k in range(6)]
    else: [d.line((x+25,290+k*30,x+R.randint(140,275),290+k*30),fill='#666',width=6) for k in range(18)]
save(im,'b_5s',.1)
im=Image.new('RGB',(900,620),'#5B4634'); d=ImageDraw.Draw(im); d.rectangle((18,18,882,602),fill='#B88A57')
for i in range(15): x,y=R.randint(30,720),R.randint(30,440); q=Image.new('RGB',(130,170),R.choice(['#fff','#fff','#FCF3B0','#D8ECF7','#F8D7D2'])); e=ImageDraw.Draw(q); [e.line((12,24+k*17,R.randint(60,118),24+k*17),fill='#666',width=4) for k in range(8)]; q=q.convert('RGBA').rotate(R.randint(-9,9),expand=1); im.paste(q,(x,y),q); d.ellipse((x+62,y+6,x+76,y+20),fill='#C22')
save(im,'b_cork',.1)
for i,(c,t) in enumerate((('RT','หม้อฆ่าเชื้อ'),('CV','สายพานลำเลียง'),('GR','เครื่องโม่'),('MX','เครื่องผสม'),('PK','เครื่องบรรจุ'),('CU','ชุดความเย็น'),('MD','เครื่องตรวจโลหะ'),('BL','หม้อไอน้ำ'),('PM','ปั๊มน้ำ'))):
    for k in range(3 if i<5 else 1): im=Image.new('RGB',(480,260),'#E9ECEE'); d=ImageDraw.Draw(im); d.rectangle((6,6,473,253),outline='#1B4F8F',width=8); d.rectangle((6,6,473,70),fill='#1B4F8F'); ct(d,240,38,'ASSET / ทรัพย์สิน',36,'#fff'); ct(d,240,125,f'{c}-{R.randint(1,48):02d}',84,'#111'); ct(d,170,210,t,38,'#333',mw=280); [d.rectangle((330+q*9,180,330+q*9+R.randint(2,6),240),fill='#111') for q in range(14)]; save(im,f'a_{c}{k}',.1)
for n,t,c in(('t_raw','วัตถุดิบ รอใช้','#2C6CB0'),('t_ok','ผ่าน QC','#1F8A4C'),('t_hold','กักกัน HOLD','#C9302C'),('t_clean','ภาชนะสะอาด','#1F8A4C'),('t_dirty','ภาชนะรอล้าง','#E28B1C'),('t_waste','ขยะเปียก','#5B5F62')): im=Image.new('RGB',(600,260),c); d=ImageDraw.Draw(im); d.rectangle((12,12,587,247),outline='#fff',width=6); ct(d,300,130,t,96,'#fff',mw=540); save(im,n,.1)
# ---- transparent decals
def noise(h,w,s):
    o=np.zeros((h,w)); a=1
    for k in range(5): g=N.rand(int(h/s*2**k)+2,int(w/s*2**k)+2); o+=a*np.asarray(Image.fromarray((g*255).astype('uint8')).resize((w,h),3),float)/255; a*=.55
    return (o-o.min())/(np.ptp(o)+1e-9)
def dec(n,rgb,al): im=np.zeros(al.shape+(4,)); im[...,:3]=rgb if np.ndim(rgb)==3 else np.array(rgb); im[...,3]=np.clip(al,0,1)*255; Image.fromarray(im.astype('uint8')).save(f'w/s/{n}.png')
yy,xx=np.mgrid[0:512,0:512]/511.
for i in range(3):                       # run-down drip stains
    a=np.zeros((512,512)); 
    for k in range(16): x=N.randint(40,470); L=N.randint(120,500); w=N.uniform(2,9); a=np.maximum(a,np.exp(-((xx*511-x-4*np.sin(yy*9+k))/w)**2)*np.clip(1-yy*511/L,0,1)**.6*N.uniform(.3,.9))
    dec(f'd_drip{i}',(70,56,36) if i<2 else (128,66,26),a*(.4+.7*noise(512,512,60)))
    m=np.exp(-(((xx-.5)/.3)**2+((yy-.5)/.3)**2)*1.2); dec(f'd_stain{i}',((58,52,38),(92,64,40),(70,74,52))[i],np.clip((m*1.4+noise(512,512,140)-1.15)*2.6,0,.75))
    s=noise(512,512,300); a=np.zeros((512,512))
    for k in range(22): y0=N.uniform(.35,.65); x0,x1=sorted(N.rand(2)); a=np.maximum(a,(np.abs(yy-y0-(xx-x0)*N.uniform(-.06,.06))<N.uniform(.002,.012))*(xx>x0)*(xx<x1)*N.uniform(.4,.95))
    dec(f'd_scuff{i}',(38,36,34),a*(noise(512,512,20)>.35))
def crack(n):
    im=Image.new('L',(1024,1024)); d=ImageDraw.Draw(im)
    def go(x,y,a,L,w):
        for _ in range(int(L)): a+=R.uniform(-.45,.45); x2,y2=x+12*math.cos(a),y+12*math.sin(a); d.line((x,y,x2,y2),fill=255,width=max(1,int(w*R.uniform(.5,1.3)))); x,y=x2,y2; (R.random()<.07 and w>2) and go(x,y,a+R.choice((-1,1))*R.uniform(.6,1.2),L*.45,w*.55)
    go(80,R.randint(300,700),R.uniform(-.3,.3),68,7); a=np.asarray(im.filter(ImageFilter.GaussianBlur(1)),float)/255; dec(n,(30,28,25),a*.9)
crack('d_crack0'); crack('d_crack1')
m=noise(512,512,150)+.9*np.exp(-(((xx-.5)/.32)**2+((yy-.5)/.32)**2)*1.3); e=(m>1.12); ed=np.asarray(Image.fromarray((e*255).astype('uint8')).filter(ImageFilter.GaussianBlur(5)),float)/255; g=120+70*noise(512,512,60); dec('d_peel',np.stack([g*(.55+.45*ed),g*.98*(.55+.45*ed),g*.92*(.55+.45*ed)],2),(ed>.45)*1.)
# hand prints
im=Image.new('L',(512,512))
for k in range(5):
    q=Image.new('L',(160,200)); d=ImageDraw.Draw(q); d.ellipse((45,95,115,175),fill=200); [d.rounded_rectangle((40+i*20,30+abs(i-1.6)*13,54+i*20,110),7,fill=190) for i in range(4)]; d.line((112,130,140,95),fill=180,width=15); q=q.rotate(R.randint(-50,50)); im.paste(q,(R.randint(0,340),R.randint(0,300)),q)
dec('d_hand',(74,58,42),np.asarray(im.filter(ImageFilter.GaussianBlur(3)),float)/255*(noise(512,512,16))*.9)
# pen / marker doodles
for n in range(4):
    im=Image.new('L',(1024,768)); d=ImageDraw.Draw(im); j=lambda v:v+R.randint(-7,7)
    def ln(p,w=6): d.line([(j(x),j(y)) for x,y in p],fill=230,width=w,joint='curve')
    circ=lambda x,y,r:[(x+r*math.cos(t/9),y+r*math.sin(t/9)*.95) for t in range(60)]
    if n==0:
        ln(circ(250,240,130)); ln(circ(205,210,14)); ln(circ(295,210,14)); ln([(180,290),(220,330),(280,330),(320,285)]); ln([(250,370),(250,600)]); ln([(150,450),(350,430)]); ln([(250,600),(170,730)]); ln([(250,600),(340,725)]); ln([(560,300),(700,180),(880,300),(700,420),(560,300),(500,230)]); ln([(560,300),(500,380)]); ln(circ(800,275,10))
    if n==1:
        for g_ in range(5): [ln([(80+g_*180+i*28,150),(76+g_*180+i*28,330)]) for i in range(4)]; ln([(60+g_*180,300),(200+g_*180,180)])
        d.text((90,430),'เหลืออีก 3 วัน!!',230,fnt(110,0)); ln([(90,590),(700,570)])
    if n==2:
        ln([(150,380),(260,160),(300,260),(420,250),(470,150),(560,380),(480,540),(230,540),(150,380)]); ln(circ(290,370,22)); ln(circ(430,370,22)); ln([(340,440),(360,460),(385,440)]); [ln([(250,440+k*22),(90,420+k*40)],4) for k in range(3)]; [ln([(460,440+k*22),(630,420+k*40)],4) for k in range(3)]; d.text((680,300),'แมวกะดึก',230,fnt(80,0))
    if n==3:
        for k in range(9): a=[(R.randint(80,900),R.randint(80,650)) for _ in range(2)]; ln([a[0],((a[0][0]+a[1][0])//2+R.randint(-90,90),(a[0][1]+a[1][1])//2+R.randint(-90,90)),a[1]],R.randint(3,9))
        ln([(300+90*math.cos(t*.5)*(1+t/40),350+90*math.sin(t*.5)*(1+t/40)) for t in range(60)])
    dec(f'd_doodle{n}',((24,30,96),(150,24,20),(20,20,22),(30,28,28))[n],np.asarray(im.filter(ImageFilter.GaussianBlur(1.2)),float)/255*(.55+.45*noise(768,1024,30))*.9)
# steam plumes + haze
for i in range(5):
    h,w=768,512; yy2,xx2=np.mgrid[0:h,0:w].astype(float); n1,n2=noise(h,w,220),noise(h,w,150); X=(xx2-w/2)/w+(n1-.5)*.34*(1-yy2/h); up=1-yy2/h; wd=.035+.24*up**.8; b=np.exp(-(X/wd)**2)
    a=noise(h,w,110); ix=np.clip(yy2+(n2-.5)*130,0,h-1).astype(int),np.clip(xx2+(n1-.5)*130,0,w-1).astype(int); a=a[ix]; al=b*np.clip((a-.28)*1.9,0,1)*np.clip(1.15-up*1.2,0,1)**.8*np.clip((1-up)*0+up*14,0,1); al*=np.clip((xx2/w)*8,0,1)*np.clip((1-xx2/w)*8,0,1); dec(f'f_plume{i}',(255,255,255),np.clip(al,0,1)**.68)
for i in range(3): m=np.exp(-(((xx-.5)/.27)**2+((yy-.55)/.2)**2)); dec(f'f_haze{i}',(255,255,255),m*(.25+noise(512,512,200))*.7*np.clip(np.minimum.reduce([xx,1-xx,yy,1-yy])*8,0,1))
f=sorted(os.listdir('w/s')); W=Image.new('RGB',(10*170,((len(f)+9)//10)*170),'#7f8a7a')
for i,p in enumerate(f): q=Image.open('w/s/'+p).convert('RGBA'); q.thumbnail((164,164)); W.paste(q,(i%10*170,i//10*170),q)
W.save('w/signs-sheet.png'); print(len(f))
