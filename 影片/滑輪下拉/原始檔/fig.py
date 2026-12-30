"""滑輪下拉：每一格的人物。figure(T) 回傳 (premultiplied BGRA, 關節座標)。rig_base.py 是啞鈴肩推的共用函式。"""
import json
from rig_base import *
from rig_base import P as ART
GREY=np.array([150,152,152],f32);GL=np.array([98,104,110],f32)
def cutout(n,arms=(),soft=1180,holes=()):
    """去背。先把手臂、器材填成背景，再從邊緣找背景。"""
    im=cv2.imread(ART+n+'.png');h,w=im.shape[:2];bg=np.median(np.concatenate([im[250:290].reshape(-1,3)[:200],im[300:900,:60].reshape(-1,3)]),0)
    bl=cv2.GaussianBlur(im,(3,3),0).astype(f32);d=np.abs(bl-bg).max(2);m=np.zeros((h,w),np.uint8)
    for a in arms:cv2.fillPoly(m,[np.array(a,np.int32)],1)
    d[m>0]=0
    thr=np.full((h,1),9.);thr[soft:]=34;rb=bl[...,2]-bl[...,0]-(bg[2]-bg[0]);near=((d<9)|((d<thr)&(rb<11)&(bl[...,2]>=bl[...,1]-1))|(m>0)).astype(np.uint8)
    c,l,s,_=cv2.connectedComponentsWithStats(near,connectivity=4);e=set(l[0])|set(l[-1])|set(l[:,0])|set(l[:,-1])|set(np.unique(l[m>0]));e.discard(0)
    for x,y in holes:
        q=np.unique(l[y-3:y+4,x-3:x+4]);e|=set(q[q>0])
    a=(~np.isin(l,list(e))).astype(np.uint8);c,l,s,_=cv2.connectedComponentsWithStats(a,connectivity=8)
    for i in range(1,c):
        if s[i,4]<1500:a[l==i]=0
    a=cv2.GaussianBlur(cv2.erode(a*255,np.ones((2,2),np.uint8)),(3,3),0)/255.
    return np.dstack([im.astype(f32),a.astype(f32)])
def sprite(n,p,fade=None):
    """手：多邊形內去背，手腕處淡出"""
    im=cv2.imread(ART+n+'.png').astype(f32);bg=np.median(im[300:900,:60].reshape(-1,3),0);d=np.abs(cv2.GaussianBlur(im,(3,3),0)-bg).max(2)
    m=np.zeros(im.shape[:2],np.uint8);cv2.fillPoly(m,[np.array(p,np.int32)],1);near=((d<9)|(m==0)).astype(np.uint8)
    c,l,s,_=cv2.connectedComponentsWithStats(near,connectivity=4);a=(l!=l[0,0]).astype(np.uint8)
    a=cv2.GaussianBlur(cv2.erode(a*255,np.ones((2,2),np.uint8)),(3,3),0)/255.
    if fade:a=a*(1-ss(fade,fade+9,grid(*a.shape)[1]))
    return premul(np.dstack([im,a.astype(f32)]))
def ik(S,W,l1,l2,sg,tau=0):
    """sg=+1/-1：手肘在哪一側"""
    d=W-S;L=min(np.hypot(*d),l1+l2-.5) if not tau else l1+l2-.5-tau*float(np.logaddexp(0,(l1+l2-.5-np.hypot(*d))/tau));u_=d/np.hypot(*d);a=(l1*l1-l2*l2+L*L)/(2*L);h=np.sqrt(max(l1*l1-a*a,0));return S+u_*a+np.array([u_[1],-u_[0]])*h*sg
def dist_layer(sh,f,col=GREY,line=GL,box=None):
    h,w=sh[:2];x0,y0,x1,y1=box or(0,0,w,h);X,Y=np.meshgrid(np.arange(x0,x1,dtype=f32),np.arange(y0,y1,dtype=f32));d=f(X,Y);al=np.clip(.5-d,0,1);li=np.exp(-((d+1.3)/1.4)**2)*.85
    c=col+np.vstack([NZ,NZ])[:X.shape[0],:X.shape[1]][...,None]*1.6;c=c+(line-c)*li[...,None];o=np.zeros((h,w,4),f32);o[y0:y1,x0:x1,:3]=c*al[...,None];o[y0:y1,x0:x1,3]=al;return o
def rect(x0,y0,x1,y1,r=3):
    return lambda X,Y:np.hypot(np.maximum(np.abs(X-(x0+x1)/2)-(x1-x0)/2+r,0),np.maximum(np.abs(Y-(y0+y1)/2)-(y1-y0)/2+r,0))+np.minimum(np.maximum(np.abs(X-(x0+x1)/2)-(x1-x0)/2+r,np.abs(Y-(y0+y1)/2)-(y1-y0)/2+r),0)-r
def pulley(sh,x):
    o=dist_layer(sh,rect(x-120,4,x+120,20),box=(int(x)-130,0,int(x)+130,30));o=over(o,dist_layer(sh,rect(x-9,16,x+9,46),box=(int(x)-20,10,int(x)+20,56)))
    o=over(o,dist_layer(sh,lambda X,Y:np.hypot(X-x,Y-48)-20,col=GREY+22,box=(int(x)-30,20,int(x)+30,78)));return over(o,dist_layer(sh,lambda X,Y:np.hypot(X-x,Y-48)-5,col=GREY-30,box=(int(x)-30,20,int(x)+30,78)))
def cable(sh,a,b):
    a=np.array(a,float);b=np.array(b,float)
    def f(X,Y):U,V,l=seg(X,Y,a,b);return np.maximum(np.abs(V)-2.8,np.maximum(-U,U-l))
    return dist_layer(sh,f,box=(int(min(a[0],b[0]))-8,int(min(a[1],b[1])),int(max(a[0],b[0]))+9,int(max(a[1],b[1]))+1))
def tw(im,src,dst,lim=(700,742)):
    """TPS 變形，lim 以下完全不動，器材和腿不會跟著變形"""
    X,Y=grid(*im.shape[:2]);x,y=tps(dst,src)(*im.shape[:2]);w=1-ss(*lim,Y);return remap(im,X+(x-X)*w,Y+(y-Y)*w)
UPF=((37,37,33,29,26),(38,35,33,30,27))
class Front:
    CX=542.;BY=181.;WY=217.
    def __init__(s):
        e1=[(477,505),(467,531),(456,556),(447,580),(439,603),(425,620),(180,620),(180,140),(440,140),(462,440),(474,496)]
        e2=[(609,508),(618,531),(629,556),(638,580),(647,603),(660,620),(910,620),(910,140),(655,140),(655,418),(637,424),(627,462),(617,480),(611,493),(609,505)]
        top=[(150,0),(940,0),(940,205),(720,215),(660,250),(420,250),(360,215),(150,205)]
        A=cutout('F',[e1,e2,top]);s.sh=A.shape;s.b=premul(A);s.pull=pulley(s.sh,s.CX)
        im=cv2.imread(ART+'F.png').astype(f32);o=np.zeros(s.sh,f32);hd=sprite('F',[(190,168),(300,168),(300,196),(190,196)]);
        # 握把：整根同一條，手遮住的地方用旁邊的桿子補上
        bar=np.zeros(s.sh,f32)
        for q in([(188,168),(306,168),(306,194),(188,194)],[(376,168),(522,168),(522,194),(376,194)],[(562,168),(716,168),(716,194),(562,194)],[(786,168),(900,168),(900,194),(786,194)],[(518,128),(566,128),(566,196),(518,196)]):bar=over(bar,sprite('F',q))
        for x0,x1,sx in((302,380,385),(712,790,630)):bar[165:197,x0:x1]=bar[165:197,sx:sx+x1-x0]
        s.bar=bar;s.pin=s.bar[100:136].copy()*0
        s.H=[sprite('F',[(306,155),(372,155),(372,205),(362,236),(300,236),(306,205)],WY0) for WY0 in(217,)]+[sprite('F',[(720,155),(786,155),(786,236),(722,236),(716,200)],217)]
        s.hx=[337.,754.]
        sr=premul(cutout('shrug',soft=1090));M=np.array([[.864,0,538.5-530*.864],[0,.864,396-386*.864]],f32);sr=cv2.warpAffine(sr,M,(s.sh[1],s.sh[0]),flags=cv2.INTER_AREA)
        X,Y=grid(*s.sh[:2]);f=(1-ss(.72,1.02,np.hypot((X-539.5)/33,(Y-436)/19)))[...,None];s.strain=lambda k:s.b*(1-f*k)+sr*f*k
        s.head=poly(s.sh,[(440,255),(660,255),(660,420),(640,470),(607,509),(583,504),(569,490),(569,459),(556,468),(541,474),(526,468),(511,458),(503,452),(492,470),(465,460),(440,400)])[...,None]
    def pose(s,k,w=208.,D=344.,lift=0.,straight=False):
        dy=k*D;q=io(min(1,k*1.0));J={}
        for i,sg in((0,-1),(1,1)):
            S=np.array([s.CX+sg*mix(97,93,q),mix(538,549,q)-lift]);W=np.array([s.CX+sg*w,s.WY+dy]);reach=340.3
            J[i]=[S,W]
        S,W=J[0];need=np.sqrt(max(reach**2-(S[0]-W[0])**2,0));m=S[1]-need-s.WY
        tau=13.*min(1.,max(0.,(w-208)/94))
        if straight:dy=m
        elif tau>.5:dy=m+tau*float(np.logaddexp(0,(dy-m)/tau))   # 寬握：手臂從全直到彎曲要漸進，手肘才不會跳
        elif dy<m:dy=m
        for i,sg in((0,-1),(1,1)):
            S,W=J[i];W=np.array([W[0],s.WY+dy]);E=ik(S,W,171.,169.7,1 if i==0 else -1);J[i]=[S,E,W]
        return J,dy
    def __call__(s,k,w=208.,D=344.,lift=0.,strain=0.,straight=False,g=0):
        J,dy=s.pose(k,w,D,lift,straight);o=np.zeros(s.sh,f32);b=s.b
        if strain>0:b=s.strain(strain)
        pt=[(484,521-lift),(601,521-lift)];pit=[(444,602-lift*.9),(642,602-lift*.9)]
        if abs(lift)>.3:
            src=[(481,507),(605,508),(497,504),(590,504),(500,572),(585,572),(543,574),(443,603),(642,603),(462,700),(622,700),(543,703),(465,738),(622,738),(543,740),(400,900),(690,900),(543,900)]+FIX
            f=[1,1,1,1,.88,.88,.88,.9,.9,.3,.3,.3,0,0,0,0,0,0]+[0]*4;dst=[(x,y-lift*q) for (x,y),q in zip(src,f)];b=over(tw(b*(1-s.head),src,dst),b*s.head)
        for i in(0,1):
            S,E,W=J[i];sd=-1 if i==0 else 1;o=over(o,arm(s.sh,S,E,W,sd,.93,np.array(pit[i],float),1,g,17.2,None,None,1,(pt[i],12)))
        c=np.zeros(s.sh,f32);c=over(cable(s.sh,(s.CX,66),(s.CX,132+dy)),s.pull);o=over(c,o)
        o=over(o,b);bar=shift(s.bar,0,dy);bar[:128+int(dy)]=0;o=over(o,over(cable(s.sh,(s.CX,66),(s.CX,134+dy))*(1 if dy>90 else 0),bar))
        for i in(0,1):o=over(o,shift(s.H[i],J[i][2][0]-s.hx[i],dy))
        return o,dict(SL=J[0][0],EL=J[0][1],WL=J[0][2],SR=J[1][0],ER=J[1][1],WR=J[1][2],bar=np.array([s.CX,s.BY+dy]))
class SideV:
    PV=np.array([475.,850.]);S0=np.array([428.,540.]);A0=np.degrees(np.arctan2(475-428,850-540))
    def __init__(s):
        a=cutout('S2',[[(462,480),(900,470),(900,590),(560,572),(522,569),(500,569),(484,569),(480,540)]],1200);s.sh=a.shape;b=premul(a)
        t=premul(cutout('S',[],1200));t=shift(t,3,-3);m=poly(s.sh,[(479,519),(497,524),(515,535),(540,555),(556,585),(556,612),(530,606),(500,600),(482,592),(486,570),(482,548),(475,532),(471,524)])[...,None]
        sk=np.dstack([np.broadcast_to(SK,(*s.sh[:2],3)),np.ones(s.sh[:2],f32)]).astype(f32)
        fl=poly(s.sh,[(440,500),(462,499),(476,512),(479,530),(484,545),(487,570),(484,592),(470,600),(445,590)],5)[...,None];b=b*(1-fl)+sk*fl;b=b*(1-m)+t*m;b=b*(1-poly(s.sh,[(442,495),(462,506),(479,517),(492,529),(540,520),(540,470),(442,470)])[...,None])
        # 脖子到胸前的線
        X,Y=grid(*s.sh[:2]);p=[np.array(q,float) for q in((440,496),(452,502),(465,509),(479,518),(488,526))];d=np.min([np.hypot(X-x-np.clip(((X-x)*(x2-x)+(Y-y)*(y2-y))/((x2-x)**2+(y2-y)**2),0,1)*(x2-x),Y-y-np.clip(((X-x)*(x2-x)+(Y-y)*(y2-y))/((x2-x)**2+(y2-y)**2),0,1)*(y2-y)) for (x,y),(x2,y2) in zip(p,p[1:])],0);l=(np.exp(-(d/1.5)**2)*.85).astype(f32)
        # 馬尾和脖子中間的底色去掉，露出背景
        lo=b[...,:3].min(2);sat=b[...,:3].max(2)-lo;kb=poly(s.sh,[(350,430),(384,449),(386,470),(385,500),(381,512),(377,530),(372,600),(340,600)],1)*ss(170,225,lo)*(1-ss(20,34,sat));b=b*(1-kb[...,None])
        tl=lambda y:poly(s.sh,[(200,y),(384,y),(381,480),(374,520),(368,640),(200,640)],1)[...,None];s.tail=tl(434);s.tcut=tl(443)
        s.b=over(b,np.dstack([OL*l[...,None],l]));s.pull=pulley(s.sh,568.)
        s.h=sprite('S',[(530,118),(600,118),(600,185),(584,214),(530,214)],196);s.hw=np.array([554.,196.]);s.hb=np.array([572.,162.]);s.fa=np.arctan2(196-378,554-513)
    # 三段骨架：骨盆繞髖關節、肋骨繞腰、頭繞脖子。肋骨先轉回骨盆正上方（BEND），再整塊一起後傾，腰才不會拱
    HP=np.array([475.,862.]);K=np.array([487.,722.]);NK=np.array([414.,486.]);BEND=20.
    @staticmethod
    def R(p,c,a):
        a=np.radians(a);x=p[0]-c[0];y=p[1]-c[1];return c[0]+np.cos(a)*x+np.sin(a)*y,c[1]-np.sin(a)*x+np.cos(a)*y
    def fwd(s,p,phi,hd):
        X,Y=p;mk=1-ss(552,590,X)*ss(715,755,Y);wr=(1-ss(640,800,Y))*mk;wh=1-ss(445,505,Y);fr=ss(430,535,X);y0=815-48*fr;wp=(1-ss(0,1,(Y-y0)/(100-28*fr)))*mk
        q=s.R(p,s.NK,(hd+s.BEND-phi)*wh);q=s.R(q,s.K,-s.BEND*wr);return s.R(q,s.HP,phi*wp)
    def skin(s,b,phi,hd):
        h,w=b.shape[:2];X,Y=np.meshgrid(np.arange(0,w+4,4,dtype=f32),np.arange(0,h+4,4,dtype=f32));px,py=X.copy(),Y.copy()
        for _ in range(40):
            fx,fy=s.fwd((px,py),phi,hd);px=px+.7*(X-fx);py=py+.7*(Y-fy)
        gx,gy=grid(h,w);up=lambda m:cv2.remap(m.astype(f32),(gx/4).astype(f32),(gy/4).astype(f32),cv2.INTER_CUBIC);o=remap(b*(1-s.tcut),up(px),up(py))
        # 馬尾跟著頭，整塊轉
        fx,fy=[],[];A=np.array([[0,0],[100,0],[0,100]],float);D=[]
        for p in A:
            q=s.R(p,s.NK,hd+s.BEND-phi);q=s.R(q,s.K,-s.BEND);D.append(s.R(q,s.HP,phi))
        M=cv2.getAffineTransform(A.astype(f32),np.array(D,f32));t=cv2.warpAffine(b*s.tail,M,(w,h),flags=cv2.INTER_CUBIC);s.M=M
        return over(t,o)
    def rot(s,p,a):
        a=np.radians(a);v=np.array(p,float)-s.PV;return s.PV+[np.cos(a)*v[0]+np.sin(a)*v[1],-np.sin(a)*v[0]+np.cos(a)*v[1]]
    def __call__(s,lean=12.,bar=(572,162),roll=0.,g=0):
        """lean=軀幹離垂直線幾度；bar=握把中心；roll=肩膀前捲 0..1"""
        b=s.b;S=s.S0.copy();a=lean-s.A0
        if roll>0:
            src=[(428,540),(378,545),(376,520),(385,590),(402,630),(436,698),(445,730),(538,722),(539,680),(547,602),(538,570),(478,520),(441,496),(385,492),(487,570),(442,627),(300,330),(400,303),(480,340),(488,408),(470,460),(330,560),(360,440)]+[(470,850),(405,860),(545,805),(700,800),(760,900)]+FIX
            dv=[(26,12),(2,8),(8,8),(-9,8),(-9,6),(-3,1),(0,0),(0,0),(-3,4),(-13,22),(-10,24),(10,22),(27,14),(16,10),(4,18),(6,12),(40,20),(41,18),(41,20),(40,22),(39,20),(26,16),(38,18)]+[(0,0)]*9
            b=tw(b,src,[(x+dx*roll,y+dy*roll) for (x,y),(dx,dy) in zip(src,dv)]);S=S+np.array([26.,12.])*roll
        q=s.fwd(tuple(s.S0),0.,0.);phi=lean-np.degrees(np.arctan2(s.HP[0]-q[0],s.HP[1]-q[1]));hd=lean*.25
        b=s.skin(b,phi,hd);S=np.array(s.fwd(tuple(S),phi,hd));rib=np.array(s.fwd((478.,632.),phi,hd));pel=np.array(s.fwd((478.,800.),phi,hd));B=np.array(bar,float);l1,l2=188.,187.;off=s.hw-s.hb;W=B+off
        for _ in range(6):
            E=ik(S,W,l1,l2,-1,1.5);fa=np.arctan2(*(W-E)[::-1]);r=((fa-s.fa+np.pi)%(2*np.pi)-np.pi)*.8;c,n=np.cos(r),np.sin(r);W=B+[c*off[0]-n*off[1],n*off[0]+c*off[1]]
        E=ik(S,W,l1,l2,-1,1.5);up=((44,42,35,30,27),(45,41,35,31,27))
        M=cv2.getRotationMatrix2D((float(s.hb[0]),float(s.hb[1])),-np.degrees(r),1);M[:,2]+=B-s.hb;h=cv2.warpAffine(s.h,M.astype(f32),(s.sh[1],s.sh[0]),flags=cv2.INTER_CUBIC)
        o=over(cable(s.sh,(568,66),(B[0]-2,B[1]-38)),s.pull);f=np.array([11.,-2.]);uu=1-float(ss(-90,20,E[1]-S[1]));o=over(o,arm(s.sh,S+f*2.4*uu+np.array([-10.,8.])*(1-uu),E+f*1.2,W+f*.3,1,1,None,1,0,17,up));o=over(o,b)
        o=over(o,arm(s.sh,S,E,W,1,1,None,0,g,17.5,up));o=over(o,h)
        hip=s.HP;return o,dict(S=S,E=E,W=W,bar=B,hip=hip,rib=rib,pel=pel,tail=s.M@[340.,520.,1.])
class Hang:
    PAD=150;GW=192.
    def __init__(s):
        e1=[(482,400),(473,424),(463,449),(452,474),(442,496),(430,512),(300,512),(300,0),(440,0),(462,325),(480,362),(491,392),(488,399)]
        e2=[(600,401),(607,424),(616,449),(625,474),(635,497),(648,512),(800,512),(800,0),(640,0),(640,330),(617,350),(608,376),(604,394)]
        a=cutout('H',[e1,e2,[(0,0),(1088,0),(1088,150),(0,150)]],9999,[(538,900),(538,1150),(539,1255),(539,1275),(539,1295)]);s.sh=(a.shape[0]+s.PAD,a.shape[1],4);pad=lambda q:np.vstack([np.zeros((s.PAD,q.shape[1],4),f32),q])
        s.b=pad(premul(a));im=cv2.imread(ART+'H.png').astype(f32);bar=np.zeros(a.shape,f32);col=im[52:78,150:350];d=np.abs(col-np.median(im[300:900,:60].reshape(-1,3),0)).max(2);al=np.clip((cv2.GaussianBlur(d,(3,3),0)-14)/22,0,1)
        for x in range(60,1028,200):n=min(200,1028-x);bar[52:78,x:x+n,:3]=col[:,:n]*al[:,:n,None];bar[52:78,x:x+n,3]=al[:,:n]
        e=np.clip(np.minimum(np.arange(1088)-59.5,1028.5-np.arange(1088)),0,1);s.bar=pad(bar*e[None,:,None].astype(f32))
        # 握法和滑輪下拉一樣是正握：直接用 F 的手，握距也比照
        s.W=[np.array([538.5+q*s.GW,101.+s.PAD]) for q in(-1,1)];A,B=Q('F').H
        s.H=[pad(shift(A,s.W[0][0]-Q('F').hx[0],-116)),pad(shift(B,s.W[1][0]-Q('F').hx[1],-116))]
        s.kn=pad(sprite('HB',[(616,46),(662,46),(662,82),(616,82)]));s.X,s.Y=grid(*s.sh[:2])
    def __call__(s,k,band=False,g=0):
        q=io(k);R=318*k;o=np.zeros(s.sh,f32);J=[]
        for i,sg in((0,-1),(1,1)):
            S=np.array([538.5+sg*mix(88,86,q),mix(440,452,q)-R+s.PAD]);W=s.W[i];sh=1-.17*np.sin(np.pi*min(1,k))**1.5;l1,l2=172*sh,174*sh
            d=np.hypot(*(W-S))
            r=(d+.5+7*float(np.logaddexp(0,(l1+l2-d-1)/7)))/(l1+l2);l1*=r;l2*=r   # 從全直到彎曲要漸進
            E=ik(S,W,l1,l2,1 if i==0 else -1);J.append((S,E,W));pit=np.array([538.5+sg*92.5,496-R+s.PAD]);pt=(538.5+sg*52,415-R+s.PAD)
            o=over(o,arm(s.sh,S,E,W,sg,.9,pit,1,g,16.5,None,None,1,(pt,11)))
        b=shift(s.b,0,-R);o=over(o,b)
        if band:
            oy=s.PAD-R;A=np.array([638.,75.+s.PAD]);F=np.array([606.,1130.+oy]);col=np.array([172,176,226],f32);ln=np.array([112,112,160],f32)
            th=mix(10.5,12.5,k);bx=(500,0,680,s.sh[0])
            main=lambda X,Y:(lambda U,V,l:np.maximum(np.abs(V)-th,np.maximum(-U,U-l)))(*seg(X,Y,A,F))
            # 下端分成兩股，從腳的兩側繞到腳底
            def strand(p):
                p=[np.array(q,float) for q in p]
                return lambda X,Y:np.min([(lambda U,V,l:np.hypot(np.maximum(np.maximum(-U,U-l),0),V)-5.6)(*seg(X,Y,a,b)) for a,b in zip(p,p[1:])],0)
            ou=strand([(606,1105+oy),(603,1225+oy),(602,1300+oy),(596,1330+oy)]);inn=strand([(604,1105+oy),(566,1200+oy),(546,1255+oy),(540,1300+oy),(545,1330+oy)])
            un=strand([(545,1330+oy),(558,1341+oy),(582,1341+oy),(596,1330+oy)])
            ft=b*poly(s.sh,[(537,1270+oy),(600,1270+oy),(612,1400+oy),(537,1400+oy)],9)[...,None]
            back=dist_layer(s.sh,lambda X,Y:np.minimum(np.minimum(ou(X,Y),inn(X,Y)),un(X,Y)),col*.95,ln,bx)
            o=over(o,back);o=over(o,ft);o=over(o,dist_layer(s.sh,lambda X,Y:smin(main(X,Y),np.minimum(ou(X,Y),inn(X,Y)),7),col,ln,bx)*(1-ss(1262+oy,1274+oy,s.Y))[...,None]);o=over(o,s.kn)
        o=over(o,s.bar);
        if band:o=over(o,s.kn)
        for h in s.H:o=over(o,h)
        return o,dict(SL=J[0][0],EL=J[0][1],WL=J[0][2],SR=J[1][0],ER=J[1][1],WR=J[1][2],rise=np.array([R,0]))
EY.update(F=[(510,396),(567,396)],H=[(509,304),(561,304)],SV=[])
def life2(im,t,kind,oy=0):
    h,w=im.shape[:2];X,Y=grid(h,w);sx=np.zeros_like(X);sy=np.zeros_like(X)
    if kind!='SV':
        p={'F':(612,440),'H':(606,345)}[kind];g_=np.exp(-((X-p[0])/26)**2-((Y-p[1]-oy)/42)**2);sx+=np.sin(t*1.9)*1.8*g_
        bl=(t+.6)%3.3;q=1-abs(bl-.1)/.1 if bl<.2 else 0
        if q>0:im=lids2(im,kind,min(1,q*1.5),oy)
    else:
        g_=np.exp(-((X-oy)/46)**2-((Y-520)/75)**2);sx+=np.sin(t*1.9)*4*g_
    return remap(im,X+sx,Y+sy)
def lids2(im,kind,c,oy):
    im=im.copy();oy=int(round(oy))
    for ex,ey in EY[kind]:
        ey=ey+oy;x0,y0=ex-22,ey-22
        if y0<0:continue
        R=im[y0:y0+44,x0:x0+44];sk=im[ey+18:ey+24,ex-4:ex+4,:3].reshape(-1,3).mean(0);X,Y=grid(44,44);X=X-22;Y=Y-22;edge=mix(-11,8,c)-(X/15)**2*3*(2*c-1)
        m=(1-ss(.8,1.08,np.sqrt((X/16)**2+(Y/13.5)**2)))*(1-ss(-1,1,Y-edge));l=np.exp(-((Y-edge)/1.4)**2)*(1-ss(12,15.5,np.abs(X)))*.85
        for q,col in((m,sk),(l,np.array([62,78,98],f32))):R[...,:3]=R[...,:3]*(1-q[...,None])+col.astype(f32)*q[...,None]
    return im
@lru_cache(None)
def Q(n):return dict(F=Front,S=SideV,H=Hang)[n]()
def fr(T,*a,**k):o,J=Q('F')(*a,**k);return life2(o,T,'F'),J
def rep2(t,p):
    """拉 → 停一下 → 慢慢回"""
    q=(t%p)/p;return io((q-.04)/.34) if q<.38 else 1 if q<.5 else 1-io((q-.5)/.46) if q<.96 else 0
UP=(572,162)
def figure(T):
    if T<4:return fr(T,rep2(T+.05,3.95))
    if T<8.5:return fr(T,0)
    if T<13:
        t=T-8.5;o,J=Q('S')(mix(1.,12.,io(pr(t,1.0,1.1))),UP);return life2(o,T,'SV',J['tail'][0]),J
    if T<17.5:return fr(T,io(pr(T-13,.8,1.8)))
    if T<22:return fr(T,1-io(pr(T-17.5,.7,2.7)))
    if T<28:
        t=T-22;k=io(pr(t,.2,1.1))*(1-io(pr(t,3.0,.7)));w=mix(302.,208.,io(pr(t,3.45,.5)));D=290.
        if t>3.9:k=io(pr(t,3.95,1.1));D=344.
        return fr(T,k,w,D)
    if T<34:
        t=T-28;w=io(pr(t,.4,.7))*(1-io(pr(t,3.1,.8)));k=.22*io(pr(t,.6,.9));k=mix(k,1,io(pr(t,4.1,1.2)));return fr(T,k,lift=40*w,strain=io(pr(w,.2,.6)))
    if T<40:
        t=T-34;p=io(pr(t,.2,1.25));p=p*p*(2-p);z=io(pr(t,3.1,.9));up=np.array(UP,float);bad=np.array([548.,604.]);ok=np.array([540.,527.]);B=mix(mix(up,bad,p),ok,z);o,J=Q('S')(12.,B,roll=io(pr(t,.5,1.))*(1-z));return life2(o,T,'SV',J['tail'][0]),J
    if T<43.5:
        k=rep2(T-40+.05,1.72);return fr(T,0,lift=mix(26,-4,k),straight=True)
    if T<47:return fr(T,rep2(T-43.5+.05,3.45))
    if T<50.5:
        k=rep2(T-47+.05,3.45);o,J=Q('H')(k,True);return life2(o,T,'H',150-J['rise'][0]),J
    if T<54:
        k=rep2(T-50.5+.05,3.45);o,J=Q('H')(k);return life2(o,T,'H',150-J['rise'][0]),J
    return fr(T,rep2(T-54+.05,3.0))
def out(i,D,q=92):
    p,J=figure(i/30);p=np.clip(p,0,255);a=np.clip(p[...,3:],0,1);c=np.where(a>.004,p[...,:3]/np.maximum(a,.004),0);cv2.imwrite(f'{D}/{i:04d}.webp',np.dstack([np.clip(c,0,255),a*255]).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,q])
    json.dump({k:[round(float(x),1) for x in v] for k,v in J.items()},open(f'{D}/{i:04d}.json','w'))
if __name__=='__main__':
    if sys.argv[1]=='t':
        import multiprocessing as mp
        global one
        def one(x):
            p,J=figure(float(x));a=p[...,3:];o=p[...,:3]+np.array([225,220,240])*(1-a);o=np.clip(o,0,255).astype(np.uint8).copy();cv2.putText(o,x,(10,40),0,1.2,(0,0,200),2);cv2.imwrite(f'out/t_{x}.png',o)
        with mp.get_context('fork').Pool(4) as pool:pool.map(one,sys.argv[2:],1)
    else:
        import multiprocessing as mp
        D=sys.argv[2];os.makedirs(D,exist_ok=True)
        with mp.Pool(4) as pool:pool.starmap(out,[(i,D) for i in eval(sys.argv[3])],chunksize=15)
