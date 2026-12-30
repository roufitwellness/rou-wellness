import cv2,numpy as np,sys,os
from functools import lru_cache
P=os.environ.get('ART','/tmp/claude-0/s/587648442726/scratchpad/art/');cv2.setNumThreads(1)
f32=np.float32
def ss(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
io=lambda t:float(ss(0,1,t))
pr=lambda t,a,d:min(1,max(0,(t-a)/d))
def mix(a,b,t):return a+(b-a)*t
HOLE={k:[(395,740,470,870),(600,740,680,870),(440,930,620,1400),(585,920,700,1370),(380,920,480,1370)] for k in('A','B','shrug')};HOLE['sideX']=[(320,740,660,950)]
@lru_cache(None)
def load(n):
    im=cv2.imread(P+n+'.png');h,w=im.shape[:2]
    if n in('wN','wX'):bg=np.median(im[:200,:200].reshape(-1,3),0)
    else:bg=np.median(np.concatenate([im[:40].reshape(-1,3),im[:,:25].reshape(-1,3)]),0)
    d=np.abs(cv2.GaussianBlur(im,(3,3),0).astype(f32)-bg).max(2)
    thr=np.full((h,1),9.);thr[{'k':900,'s':1090 if n=='shrug' else 1180,'A':1090,'B':1090,'o':1250,'w':9999,'t':9999}[n[0]]:]=34;bl=cv2.GaussianBlur(im,(3,3),0).astype(f32);rb=bl[...,2]-bl[...,0]-(bg[2]-bg[0]);near=((d<9)|((d<thr)&(rb<11)&(bl[...,2]>=bl[...,1]-1))).astype(np.uint8)
    c,l,s,_=cv2.connectedComponentsWithStats(near,connectivity=4)
    bgm=np.zeros((h,w),bool)
    edge=set(l[0])|set(l[:,0])|set(l[:,-1])|set(l[-1])
    md=np.bincount(l.ravel(),d.ravel(),c)/np.bincount(l.ravel(),minlength=c)
    mrb=np.bincount(l.ravel(),rb.ravel(),c)/np.bincount(l.ravel(),minlength=c)
    for i in range(1,c):
        if i in edge or(not(n[0] in'ABso' and s[i,1]>1180) and s[i,4]>350 and (md[i]<3.6 or(n[0] not in'wt' and md[i]<16 and mrb[i]<11 and any(x0<=s[i,0] and s[i,0]+s[i,2]<=x1 and y0<=s[i,1] and s[i,1]+s[i,3]<=y1 for x0,y0,x1,y1 in HOLE.get(n,[]))))):bgm|=l==i
    a=(~bgm).astype(np.uint8)
    # drop specks
    c,l,s,_=cv2.connectedComponentsWithStats(a,connectivity=8)
    for i in range(1,c):
        if s[i,4]<1500:a[l==i]=0
    a=cv2.GaussianBlur(cv2.erode(a*255,np.ones((2,2),np.uint8)),(3,3),0)/255.
    return np.dstack([im.astype(f32),a.astype(f32)])
def poly(shape,p,f=3):
    m=np.zeros(shape[:2],np.uint8);cv2.fillPoly(m,[np.array(p,np.int32)],255);return cv2.GaussianBlur(m,(f,f),0).astype(f32)/255
def mul(im,m):o=im.copy();o[...,3]*=m;return o
def premul(im):o=im.copy();o[...,:3]*=o[...,3:];return o
def over(b,t):# premultiplied
    return t+b*(1-t[...,3:])
def lerp(a,b,k):return a*(1-k)+b*k
def grid(h,w):return np.meshgrid(np.arange(w,dtype=f32),np.arange(h,dtype=f32))
def remap(im,x,y):return cv2.remap(im,x.astype(f32),y.astype(f32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)
def u(a):return np.array([np.cos(a),np.sin(a)])
class Sk:
    def __init__(s,S,E,W,near=None):
        s.S,s.E,s.W=[np.array(v,float) for v in(S,E,W)]
        d=s.E-s.S;s.l1=np.hypot(*d);s.a1=np.arctan2(d[1],d[0]);d=s.W-s.E;s.l2=np.hypot(*d);s.a2=np.arctan2(d[1],d[0])
def sk_mix(A,B,k,way=0,shrink=0):
    b1=B.a1
    if way>0 and b1<A.a1:b1+=2*np.pi
    if way<0 and b1>A.a1:b1-=2*np.pi
    b2=A.a2+(B.a2-A.a2+np.pi)%(2*np.pi)-np.pi
    S=mix(A.S,B.S,k);l1=mix(A.l1,B.l1,k)*(1-shrink*np.sin(np.pi*k));E=S+u(mix(A.a1,b1,k))*l1;return Sk(S,E,E+u(mix(A.a2,b2,k))*mix(A.l2,B.l2,k))
def warp_arm(im,src,dst,r=34,t0=-15,t1=60,lim=(72,52,100)):
    X,Y=grid(*im.shape[:2]);
    def bone(o_d,a_d,l_d,o_s,a_s,l_s):
        d=u(a_d);p=np.array([-d[1],d[0]]);x=X-o_d[0];y=Y-o_d[1];U=x*d[0]+y*d[1];V=x*p[0]+y*p[1]
        q=l_s/l_d;U2=np.where(U<0,U,np.where(U>l_d,l_s+U-l_d,U*q));e=u(a_s);g=np.array([-e[1],e[0]])
        return o_s[0]+e[0]*U2+g[0]*V,o_s[1]+e[1]*U2+g[1]*V,U,V
    x1,y1,U1,V1=bone(dst.S,dst.a1,dst.l1,src.S,src.a1,src.l1);x2,y2,U_,V_=bone(dst.E,dst.a2,dst.l2,src.E,src.a2,src.l2)
    n=u(dst.a1)+u(dst.a2);n/=np.hypot(*n)+1e-6
    wf=ss(-r,r,(X-dst.E[0])*n[0]+(Y-dst.E[1])*n[1]);wt=(1-ss(t0,t1,U1))*(1-wf);wu=1-wf-wt
    x0=X-dst.S[0]+src.S[0];y0=Y-dst.S[1]+src.S[1]
    o=remap(im,x0*wt+x1*wu+x2*wf,y0*wt+y1*wu+y2*wf)
    if lim:
        r1,r2,r3=lim;d2=u(dst.a2)
        def sg(a,b):
            v=b-a;t=np.clip(((X-a[0])*v[0]+(Y-a[1])*v[1])/(v@v),0,1);return np.hypot(X-a[0]-t*v[0],Y-a[1]-t*v[1])
        q=np.maximum(1-ss(r1,r1+10,sg(dst.S,dst.E)),1-ss(r2,r2+8,sg(dst.E,dst.W)))
        if r3:q=np.maximum(q,1-ss(r3,r3+8,np.hypot(X-dst.W[0]-d2[0]*45,Y-dst.W[1]-d2[1]*45)))
        o=o*q[...,None].astype(f32)
    return o
def glow(im,sk,g):
    X,Y=grid(*im.shape[:2]);c=sk.S+u(sk.a1)*sk.l1*.25;d=u(sk.a1);x=X-c[0];y=Y-c[1];U=x*d[0]+y*d[1];V=-x*d[1]+y*d[0]
    w=(np.exp(-(U/58)**2-(V/30)**2)*g)[...,None];t=np.array([111,105,224],f32)
    o=im.copy();o[...,:3]=im[...,:3]*(1-w)+t*im[...,3:]*w;return o
def fill(a,ma,b,mb,keep=None):# a outside its arm mask; inside use b outside its own
    mb=cv2.dilate(mb,np.ones((5,5)));m=ma[...,None];bb=premul(b);aa=premul(a);return aa*(1-m)+bb*(1-(mb if keep is None else mb*(1-keep))[...,None])*m
class Press:
    def __init__(s,a,b,arms,disp=None,keep=None,bf=(.44,.12)):
        s.bf=bf
        s.a,s.b=load(a),load(b);s.arms=arms;sh=s.a.shape
        s.mA=[poly(sh,x['pa']) for x in arms];s.mB=[poly(sh,x['pb']) for x in arms]
        ma=np.max(s.mA,0);mb=np.max(s.mB,0)
        s.pA=fill(s.a,cv2.dilate(ma,np.ones((9,9))),s.b,mb,keep);s.pB=fill(s.b,cv2.dilate(mb,np.ones((9,9))),s.a,ma)
        s.LA=[premul(mul(s.a,m)) for m in s.mA];s.LB=[premul(mul(s.b,m)) for m in s.mB];s.disp=disp
    def body(s,k):
        A,B=s.pA,s.pB
        if s.disp:
            X,Y=grid(*A.shape[:2]);ys,ds=s.disp;dA=np.interp(Y[:,0],[y+d*k for y,d in zip(ys,ds)],ds).astype(f32)[:,None]
            A=remap(A,X,Y-dA*k);dB=np.interp(Y[:,0],[y+d*k for y,d in zip(ys,ds)],ds).astype(f32)[:,None];B=remap(B,X,Y+dB*(1-k))
        return lerp(A,B,io(pr(k,*s.bf)))
    def __call__(s,ks,g=0):
        if np.isscalar(ks):ks=[ks]*len(s.arms)
        o=s.body(max(ks));m=0
        for x,k,la,lb in zip(s.arms,ks,s.LA,s.LB):
            d=sk_mix(x['a'],x['b'],k,x['way'],x.get('sh',0));c=x.get('cf',(.44,.12));m=io(pr(k,*c))
            L=0
            if m<1:L=warp_arm(la,x['a'],d)*(1-m)
            if m>0:L=L+warp_arm(lb,x['b'],d)*m
            if g:L=glow(L,d,g)
            o=over(o,L)
        return o
mir=lambda p,c:[(2*c-x,y) for x,y in p]
def front():
    pa=[(180,330),(400,330),(400,490),(442,505),(432,606),(384,627),(340,665),(180,690)]
    pb=[(300,40),(490,40),(490,145),(432,160),(430,300),(442,420),(462,462),(479,494),(437,606),(405,600),(360,500),(300,300)]
    par=[(890,330),(665,330),(662,480),(636,500),(630,515),(636,606),(681,627),(730,665),(890,690)]
    pbr=[(770,40),(590,40),(590,145),(638,160),(645,300),(640,415),(612,470),(601,497),(637,606),(668,600),(715,500),(770,300)]
    return Press('A','B',[dict(pa=pa,pb=pb,a=Sk((428,560),(278,612),(290,450)),b=Sk((432,540),(388,330),(393,145)),way=1),
      dict(pa=par,pb=pbr,a=Sk((638,560),(793,612),(790,450)),b=Sk((640,540),(682,330),(692,145)),way=-1)],([0,470,512,585,728,762,840],[0,0,-14,-16,-10,0,0]))
def stand(one=False):
    pa=[(230,250),(400,250),(405,395),(446,412),(437,498),(390,532),(340,565),(230,580)]
    pb=[(300,20),(480,20),(480,105),(420,130),(425,250),(446,340),(470,385),(482,405),(441,508),(405,480),(360,400),(300,250)]
    par=[(850,250),(665,250),(662,385),(640,404),(622,414),(632,498),(678,532),(730,565),(850,580)]
    pbr=[(770,20),(590,20),(590,105),(650,130),(650,250),(640,335),(612,385),(596,404),(628,508),(660,480),(710,400),(770,250)]
    L=dict(pa=pa,pb=pb,a=Sk((430,460),(300,508),(308,360)),b=Sk((436,445),(383,270),(383,110)),way=1);R=dict(pa=par,pb=pbr,a=Sk((632,460),(775,508),(765,360)),b=Sk((632,445),(684,270),(694,110)),way=-1)
    p=Press('stB','stT',[L,R],([0,2000],[0,0]))
    if one:
        o=load('oneB');m=poly(o.shape,par);p.pA=p.pB=fill(o,cv2.dilate(m,np.ones((9,9))),load('stT'),poly(o.shape,pbr));p.arms=[R];p.LA=[p.LA[1]];p.LB=[p.LB[1]]
    return p
def sidep(plate=False):
    pa=[(362,560),(368,505),(385,484),(402,478),(432,488),(460,518),(472,560),(459,628),(487,548),(468,522),(462,455),(555,455),(555,530),(528,540),(511,620),(504,690),(480,742),(462,754),(440,747),(413,715),(393,660),(384,605)]
    pb=[(360,50),(420,58),(443,90),(445,115),(431,141),(429,180),(441,262),(440,300),(438,400),(433,440),(446,480),(465,520),(465,550),(442,582),(415,594),(390,582),(368,540),(363,500),(376,400),(387,300),(383,160),(362,135),(352,100)]
    pf=[(425,55),(505,55),(505,145),(470,170),(468,266),(441,266),(429,180),(431,141),(445,116),(443,88)]
    sb=Sk((408,535),(418,320),(412,150));sh=load('sideB').shape
    X,Y=grid(*sh[:2]);keep=1-ss(48,62,np.hypot(X-412,Y-528))
    p=Press('sideB','sideT',[dict(pa=pa,pb=pb,a=Sk((405,530),(455,712),(500,545)),b=sb,way=-1,sh=.5)],([0,2000],[0,0]),keep,(.02,.08))
    T=load('sideT');mf=poly(sh,pf);far=premul(mul(T,mf));m2=cv2.dilate(np.maximum(mf,p.mB[0]),np.ones((3,3)));p.pB=fill(T,m2,load('sideB'),p.mA[0]);p.pA=fill(load('sideB'),cv2.dilate(p.mA[0],np.ones((3,3))),T,np.maximum(mf,p.mB[0]),keep)
    if plate:return p.pB
    A=p.arms[0]
    def f(k,g=0):
        o=p.body(k);d=sk_mix(A['a'],A['b'],k,-1,.5);fa=io(pr(k,.86,.13))
        if fa>0:o=over(o,warp_arm(far,sb,d,lim=None)*fa)
        m=io(pr(k,.08,.14));L=0
        if m<1:L=warp_arm(p.LA[0],A['a'],d)*(1-m)
        if m>0:L=L+warp_arm(p.LB[0],sb,d)*m
        return over(o,L)
    return f
sidep.plates=lambda:sidep(True)
def tps(src,dst):
    src=np.array(src,float);dst=np.array(dst,float);n=len(src);K=lambda r2:np.where(r2>0,r2*np.log(r2+1e-9),0)
    d=((src[:,None]-src[None])**2).sum(2);Pm=np.c_[np.ones(n),src];A=np.zeros((n+3,n+3));A[:n,:n]=K(d)+np.eye(n)*50;A[:n,n:]=Pm;A[n:,:n]=Pm.T
    c=np.linalg.solve(A,np.r_[dst,np.zeros((3,2))])
    def f(h,w):
        s=8;X,Y=grid(h//s+2,w//s+2);X=X*s;Y=Y*s;o=[c[n,i]+c[n+1,i]*X+c[n+2,i]*Y for i in(0,1)]
        for j in range(n):
            k=K((X-src[j,0])**2+(Y-src[j,1])**2);o=[o[i]+c[j,i]*k for i in(0,1)]
        gx,gy=grid(h,w);return[cv2.remap(v.astype(f32),gx/s,gy/s,cv2.INTER_LINEAR) for v in o]
    return f
def morph(A,B,pa,pb,t,m=None):
    if t<=.002:return A
    pa=np.array(pa,float);pb=np.array(pb,float);pt=mix(pa,pb,t);m=io(pr(t,.44,.12)) if m is None else m;o=0
    if m<1:o=remap(A,*tps(pt,pa)(*A.shape[:2]))*(1-m)
    if m>0:o=o+remap(B,*tps(pt,pb)(*A.shape[:2]))*m
    return o
FIX=[(0,0),(1087,0),(0,1455),(1087,1455)]
SA=[(470,512),(595,512),(530,585),(430,605),(636,605),(248,640),(825,640),(290,410),(785,410),(530,728),(455,728),(612,728),(530,762),(530,468),(500,390),(560,390),(530,260),(395,900),(670,900),(530,1000),(450,1360),(610,1360),(395,1000),(675,1000)]
SB=[(477,472),(590,472),(530,550),(430,558),(636,558),(255,600),(825,598),(295,378),(783,375),(530,688),(455,683),(612,683),(530,735),(530,468),(500,390),(560,390),(530,260)]+SA[17:]
XT=[(412,725),(523,725),(412,683),(535,680),(550,590),(415,592),(450,450),(487,437),(508,380),(445,262),(408,105),(455,110),(418,320),(330,540),(320,350),(376,853),(776,850),(560,810),(330,580),(330,700),(340,900),(340,1250),(620,1250),(800,1200),(850,1265),(620,930)]
XX=[(478,685),(560,715),(477,658),(590,630),(597,550),(455,575),(480,455),(522,425),(537,378),(455,253),(340,118),(437,108),(390,320),(350,545),(345,350),(392,800),(776,866),(565,805)]+XT[18:]
_a=[i for i,(x,y) in enumerate(XT) if y>400]
XT2=[XT[i] for i in _a]+[(470,360),(400,260),(300,460),(508,400),(350,925),(480,930),(620,930),(780,935)]+FIX;XX2=[XX[i] for i in _a]+[(500,358),(430,258),(322,462),(537,398),(350,925),(480,930),(620,930),(780,935)]+FIX
class Top:
    def __init__(s):
        im=load('top');s.L=[(poly(im.shape,[(80,440),(535,440),(556,457),(574,470),(576,640),(520,612),(80,600)]),(585,535),1,np.pi),(poly(im.shape,[(1376,440),(925,440),(903,457),(884,470),(882,640),(938,612),(1376,600)]),(872,535),-1,0)]
        s.b=premul(mul(im,1-np.maximum(s.L[0][0],s.L[1][0])));s.im=im
    def __call__(s,k):
        o=0
        for m,S,sg,a in s.L:
            S=np.array(S,float);A=Sk(S,S+u(a)*200,S+u(a)*400);D=Sk(S,S+u(a+sg*np.radians(30)*k)*200,S+u(a+sg*np.radians(30)*k)*400);o=o+warp_arm(premul(mul(s.im,m)),A,D,t0=25,t1=120,lim=None)
        return over(o,s.b)
class Wrist:
    def __init__(s):s.im=premul(load('wN'))
    def __call__(s,k):
        a=-np.pi/2;J=np.array([612.,560.]);S=J+(0,400);return warp_arm(s.im,Sk(S,J,J-(0,200)),Sk(S,J,J+u(a-np.radians(52)*k)*200),r=75,t0=-9999,t1=-9998,lim=None)
class Kneel:
    piv=np.array([1282.,856.]);pa=np.array([1272.,859.]);pb=np.array([1292.,852.]);A0,B0=np.radians([37.2,54.8])
    def __init__(s):
        A,B=load('kB'),load('kT');sh=A.shape
        s.ha=poly(sh,[(538,288),(640,288),(705,318),(720,365),(1306,828),(1262,876),(660,442),(608,424),(603,377),(565,376),(548,335)]);s.hb=poly(sh,[(722,105),(800,108),(892,138),(902,200),(1318,836),(1268,866),(850,266),(790,270),(782,226),(745,192)])
        s.aa=poly(sh,[(560,368),(612,368),(614,480),(600,534),(526,534),(526,508),(548,482),(556,440)]);s.ab=poly(sh,[(474,350),(500,328),(560,308),(610,282),(650,246),(752,178),(800,205),(782,232),(700,288),(640,313),(519,404)])
        s.pA=fill(A,cv2.dilate(np.maximum(s.ha,s.aa),np.ones((13,13))),B,cv2.dilate(np.maximum(s.hb,s.ab),np.ones((13,13))));s.pB=fill(B,cv2.dilate(np.maximum(s.hb,s.ab),np.ones((13,13))),A,cv2.dilate(np.maximum(s.ha,s.aa),np.ones((13,13))))
        s.LA=premul(mul(A,s.aa));s.LB=premul(mul(B,s.ab));s.HA=premul(mul(A,s.ha));s.HB=premul(mul(B,s.hb))
        s.a=Sk((480,380),(588,512),(590,365));s.b=Sk((500,365),(640,284),(760,190))
        bp=poly(sh,[(1258,868),(1262,848),(1306,848),(1310,870),(1390,890),(1390,970),(1220,970),(1220,905),(1258,905)]);s.B=[premul(mul(q,bp)) for q in(A,B)]
    def bar(s,im,p,r,pd):
        X,Y=grid(*im.shape[:2]);x=X-pd[0];y=Y-pd[1];c,n=np.cos(-r),np.sin(-r);return remap(im,p[0]+c*x-n*y,p[1]+n*x+c*y)
    def __call__(s,k):
        th=mix(s.A0,s.B0,k);pd=mix(s.pa,s.pb,k);W=pd-u(th)*866+mix(np.array([9.,30.]),np.array([-34.,44.]),k)
        S=mix(s.a.S,s.b.S,k);l1,l2=s.b.l1,s.b.l2;d=W-S;L=min(np.hypot(*d),l1+l2-1)
        g=np.arctan2(d[1],d[0]);c=np.arccos(np.clip((l1*l1+L*L-l2*l2)/(2*l1*L),-1,1));D=Sk(S,S+u(g+c)*l1,W);m=io(pr(k,.06,.1));o=0
        if m<1:o=warp_arm(s.LA,s.a,Sk(S,mix(s.a.E,D.E,io(pr(k,0,.2))),W),lim=None)*(1-m)
        if m>0:o=o+warp_arm(s.LB,s.b,D,t0=-60,t1=-20,lim=(44,38,0))*m
        m=io(pr(k,.44,.12));o=over(o,s.pA*(1-m)+s.pB*m);h=0
        if m<1:h=s.bar(s.HA,s.pa,th-s.A0,pd)*(1-m)
        if m>0:h=h+s.bar(s.HB,s.pb,th-s.B0,pd)*m
        return over(over(o,h),s.B[0]*(1-m)+s.B[1]*m)
# ---- v3: one fixed body plate per scene; the arm is one continuous painted shape, hand + weight is one rigid sprite
SK=np.array([225,239,251],f32);PE=np.array([199,222,250],f32);OL=np.array([104,131,154],f32)
_r=np.random.RandomState(3);NZ=cv2.GaussianBlur(_r.randn(1456,1456).astype(f32),(0,0),7);NZ=NZ/NZ.std()*.8+_r.randn(1456,1456).astype(f32)*.7
def seg(X,Y,a,b):
    d=b-a;l=np.hypot(*d);d=d/l;x=X-a[0];y=Y-a[1];return x*d[0]+y*d[1],-x*d[1]+y*d[0],l
def smin(a,b,k):h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
def tube(X,Y,a,b,wp,wn):
    U,V,l=seg(X,Y,a,b);t=np.linspace(0,1,len(wp));u_=np.clip(U/l,0,1);tt=u_*(len(wp)-1)
    # smooth interpolation of the width profile, different on both sides
    def P(w):
        i=np.minimum(tt.astype(int),len(w)-2);f=tt-i;w=np.array([2*w[0]-w[1]]+list(w)+[2*w[-1]-w[-2]],f32);p0,p1,p2,p3=w[i],w[i+1],w[i+2],w[i+3]
        return p1+.5*f*(p2-p0+f*(2*p0-5*p1+4*p2-p3+f*(3*(p1-p2)+p3-p0)))
    w=np.where(V>0,P(wp),P(wn));o=np.maximum(np.maximum(-U,U-l),0);return np.hypot(o,V)-w,U,V,l
def arm(shape,S,E,W,side,sc=1,pit=None,cap=1,g=0,ww=18.8,up=None,fo=None,shade=1):
    """side=+1/-1: which side of the upper arm (in its own frame) is the underside"""
    S,E,W=[np.array(v,float) for v in(S,E,W)];h,w=shape[:2];P=np.array([S,E,W]+([pit] if pit is not None else []));m=70
    x0,y0=np.maximum(P.min(0)-m,0).astype(int);x1,y1=np.minimum(P.max(0)+m,[w,h]).astype(int)
    X,Y=np.meshgrid(np.arange(x0,x1,dtype=f32),np.arange(y0,y1,dtype=f32))
    top,bot=up or((37,38,33,29,27),(38,35,34,31,29));top=np.array(top)*sc;bot=np.array(bot)*sc
    d1,U,V,l=tube(X,Y,S,E,bot if side>0 else top,top if side>0 else bot)
    ins,out=fo or((25,25,23,20.5,ww/sc),(30,29,24,20.5,ww/sc));ins=np.array(ins)*sc;out=np.array(out)*sc
    a=u(np.arctan2(*(E-S)[::-1]));b=u(np.arctan2(*(W-E)[::-1]));cr=a[0]*b[1]-a[1]*b[0];fl=float(np.clip(1-(a@b),0,1.2))
    d2,U2,V2,l2=tube(X,Y,E,W,ins if cr>0 else out,out if cr>0 else ins)
    n=(a-b);n=n/(np.hypot(*n)+1e-6);oc=E+n*13*sc*fl;d3=np.hypot(X-oc[0],Y-oc[1])-19*sc
    d=smin(smin(d1,d2,5),d3,12+22*fl)
    if pit is not None:
        pn=np.array([-a[1],a[0]])*side;inw=np.array([side*-1.,0])*sc;q=[S+a*l*.13+pn*33*sc,np.array(pit,float),np.array(pit,float)+inw*25,S+inw*22];c=sum(q)/4;dt=np.full(X.shape,-1e9,f32)
        for i in range(4):
            p,r=q[i],q[(i+1)%4];e=r-p;N=np.array([e[1],-e[0]])/np.hypot(*e);N=N if N@(c-p)<0 else -N;dt=np.maximum(dt,(X-p[0])*N[0]+(Y-p[1])*N[1])
        d=smin(d,dt,9)
    al=np.clip(.5-d,0,1);dw=np.hypot(X-W[0],Y-W[1]);ew=u(np.arctan2(*(W-E)[::-1]));al=al*(1-ss(7,11,(X-W[0])*ew[0]+(Y-W[1])*ew[1]))
    un=ss(-2,34*sc,V*side)*(1-ss(l*.5,l*.95,U))*ss(-20,10,U);el=np.exp(-((X-oc[0])**2+(Y-oc[1])**2)/(24*sc)**2)
    pe=np.clip(.62*un+.45*el+.25*np.exp(-(d/9)**2),0,1)*shade
    c=SK+(PE-SK)*pe[...,None]+NZ[:X.shape[0],:X.shape[1]][...,None]
    li=np.exp(-((d+1.3)/1.5)**2)*.92
    if cap<1:li*=1-(1-cap)*(1-ss(2,22,U))*(d2>6)
    # elbow crease continues the inside line of the forearm
    if fl>.25:
        s2=1 if cr>0 else -1;cv=np.abs(V2*s2-(ins[0]-3*sc)-(U2/(30*sc))*0+((U2-14*sc)/(26*sc))**2*5*sc);li=np.maximum(li,np.exp(-(cv/1.3)**2)*.7*ss(-22*sc,-4*sc,U2)*(1-ss(14*sc,24*sc,U2))*(d1<2)*min(1,(fl-.25)*2.5))
    c=c+(OL-c)*li[...,None]
    if g:
        gw=np.exp(-((U-l*.27)/(58*sc))**2-((V)/(27*sc))**2)*g*(1-li);c=c+(np.array([111,105,224],f32)-c)*gw[...,None]
    o=np.zeros((h,w,4),f32);o[y0:y1,x0:x1,:3]=c*al[...,None];o[y0:y1,x0:x1,3]=al;return o
def shift(im,dx,dy):return cv2.warpAffine(im,np.array([[1,0,dx],[0,1,dy]],f32),(im.shape[1],im.shape[0]),flags=cv2.INTER_CUBIC)
def cut(im,p):return mul(im,1-poly(im.shape,p))
def hand(im,p,yw):
    m=poly(im.shape,p)*(1-ss(yw+1,yw+10,grid(*im.shape[:2])[1]));return premul(mul(im,m))
class Pair:
    """front views"""
    def __init__(s,img,edges,hands,wr,S,poses,pit,sc,one=False):
        im=load(img);h=load(hands[0]);s.sh=im.shape;c=im
        for e in edges:c=cut(c,e)
        s.b=premul(c);s.H=[hand(h,p,y[1]) for p,y in zip(hands[1],wr)];s.wr=wr;s.S=[np.array(q,float)-[0,3] for q in S];s.P=poses;s.pit=pit;s.sc=sc;s.one=one
    def __call__(s,k,g=0,up=0,plate=None,lean=0):
        o=np.zeros(s.sh,f32);c=[]
        for i in((1,) if s.one else(0,1)):
            S=np.array(s.S[i],float);p,q=s.P[i];D=sk_mix(Sk(S,*p),Sk(S,*q),k,1 if i==0 else -1);v=np.array([0,-up]);W=D.W+v*.72;S=S+v+[0,-5*k]
            E=D.E+v*.85+[0,-5*k];th=lean*(-1 if i==0 else 1);cs,sn=np.cos(th),np.sin(th);r=W-E;W=E+[cs*r[0]-sn*r[1],sn*r[0]+cs*r[1]] if th else W;o=over(o,arm(s.sh,S,E,W,-1 if i==0 else 1,s.sc,np.array(s.pit[i])+v*.8,1,g));w0=s.wr[i];c.append(cv2.warpAffine(s.H[i],np.array([[cs,-sn,W[0]-cs*w0[0]+sn*w0[1]],[sn,cs,W[1]-sn*w0[0]-cs*w0[1]]],f32),(s.sh[1],s.sh[0]),flags=cv2.INTER_CUBIC))
        o=over(o,s.b if plate is None else plate)
        for q in c:o=over(o,q)
        return o
def seat():
    e1=[(459,509),(451,545),(445,575),(438,600),(431,619),(388,619),(388,700),(180,700),(180,330),(440,330),(451,500)]
    e2=[(605,514),(611,550),(618,580),(625,600),(632,619),(678,619),(684,700),(900,700),(900,330),(690,330),(650,420),(640,480),(632,507),(618,517)]
    h=[[(215,360),(390,360),(390,470),(215,470)],[(700,360),(880,360),(880,470),(700,470)]]
    return Pair('A',[e1,e2],('A',h),[(289.5,456),(795.5,456)],[(443,551),(620,551)],[(((273,611)),(289.5,456)),((389,342),(394,150))],None,1)
def seat2():
    p=seat.__wrapped__() if hasattr(seat,'__wrapped__') else seat();p.P=[(((272,564),(277,408)),((389,340),(394,150))),(((791,564),(786,408)),((680,340),(690,150)))];p.pit=[(431,614),(633,614)];return p
def stand2(one=False):
    e1=[(467,414),(460,455),(453,477),(446,496),(441,510),(400,530),(260,570),(230,560),(230,250),(440,250),(459,404)]
    e2=[(602,417),(607,460),(613,480),(619,494),(625,510),(690,530),(800,570),(850,560),(850,250),(690,250),(650,330),(640,390),(630,410),(616,419)]
    h=[[(240,270),(410,270),(410,376),(240,376)],[(670,270),(840,270),(840,376),(670,376)]]
    return Pair('oneB' if one else 'stB',[e2] if one else [e1,e2],('stB',h),[(311.5,363),(762.5,363)],[(451,453),(616,453)],
      [(((296,464),(301,322)),((388,272),(388,112))),(((771,464),(766,322)),((678,272),(688,112)))],[(442,506),(625,506)],.92,one)
class Side:
    def __init__(s):
        pl=sidep.plates();T=load('sideT');sh=s.sh=T.shape;b=pl.copy()
        X,Y=grid(*sh[:2]);e=np.hypot((X-416)/52,(Y-538)/np.where(Y>538,59,51));q=(e-1)*54
        F=np.dstack([SK+(PE-SK)*(np.exp(-(q/14)**2)*.35)[...,None],np.ones(sh[:2],f32)]);low=ss(498,506,Y)
        b=over(F*poly(sh,[(372,484),(395,476),(425,477),(450,494),(462,515),(462,560),(372,560),(367,520)])[...,None],b);b=over(b,F*(np.clip(.5-q,0,1)*low)[...,None])
        l=np.exp(-(q/1.5)**2)*.9*low;b=over(b,np.dstack([OL*l[...,None],l]))
        cb=poly(sh,[(300,565),(369,565),(375,600),(380,660),(388,700),(396,738),(388,772),(379,800),(374,825),(372,850),(372,905),(300,905)]);X_=load('sideX');s.c=premul(mul(X_,poly(sh,[(300,565),(371,565),(376,650),(381,740),(384,850),(384,907),(300,907)])));s.b0=b;s.b=b*(1-cb[...,None])
        s.h=hand(T,[(360,50),(420,58),(443,90),(445,115),(428,138),(426,170),(360,170)],143);s.w=np.array([407.,152.])
    def __call__(s,k,a=0,g=0):
        b=s.b
        if a<=0:b=s.b0
        if a>0:pa=np.array(XT2,float);b=remap(b,*tps(mix(pa,np.array(XX2,float),a),pa)(*b.shape[:2]))
        S=mix(np.array([415.,533.]),np.array([453.,520.]),a);D=sk_mix(Sk((415,533),(522,566),(527,412)),Sk((415,533),(420,332),(410,152)),k,-1,-.12)
        v=S-[415,533];E=D.E+v*mix(1,-.1,a)*(a>0);W=D.W+np.array([-58,6])*a;far=np.array([42.,4.])*io(pr(k,.55,.45))+np.array([30.,0])*a
        up=((45,40,34,30,28),(45,41,35,31,28));o=arm(s.sh,S+far*.7,E+far*.9,W+far,1,1,None,1,0,17,up);o=over(o,shift(s.h,*(W+far-s.w)));o=over(over(o,s.c),b) if a>0 else over(o,b)
        o=over(o,arm(s.sh,S,E,W,1,1,None,0,g,17,up));return over(o,shift(s.h,*(W-s.w)))
class Kneel2:
    def __init__(s):
        A=load('kB');sh=s.sh=A.shape
        ha=poly(sh,[(538,288),(640,288),(705,318),(720,365),(1306,828),(1262,876),(660,442),(618,420),(616,386),(609,369),(565,364),(548,335)])
        s.b=premul(cut(mul(A,1-cv2.dilate(ha,np.ones((9,9)))),[(640,280),(640,560),(545,560),(535,512),(546,499),(555,484),(559,468),(559,452),(552,438),(545,360),(530,350),(530,280)]))
        X,Y=grid(*sh[:2]);J=np.array([696.,405.]);d=u(np.radians(38.7));q=(X-J[0])*d[0]+(Y-J[1])*d[1];im=mul(A,ha);s.J=J;s.r0=np.radians(6.2)
        fr=premul(mul(im,1-ss(-1,1,q+4)));c,n=np.cos(-s.r0),np.sin(-s.r0);x=X-J[0];y=Y-J[1];fr=remap(fr,J[0]+c*x-n*y,J[1]+n*x+c*y)
        base=poly(sh,[(1258,868),(1262,848),(1306,848),(1310,870),(1390,890),(1390,970),(1220,970),(1220,905),(1258,905)]);s.base=premul(mul(A,base))
        s.bar=over(premul(mul(im,ss(-1,1,q+4)*(1-base))),fr);s.pv=np.array([1276.,868.]);v=np.array([584.,371.])-J;c,n=np.cos(s.r0),np.sin(s.r0);s.w=J+[c*v[0]-n*v[1],n*v[0]+c*v[1]]
        s.b=mul(s.b,1);s.b=s.b*(1-base[...,None])
    def __call__(s,k):
        r=np.radians(17.6)*k;X,Y=grid(*s.sh[:2]);x=X-s.pv[0];y=Y-s.pv[1];c,n=np.cos(-r),np.sin(-r);bar=remap(s.bar,s.pv[0]+c*x-n*y,s.pv[1]+n*x+c*y)
        v=s.w-s.pv;c,n=np.cos(r),np.sin(r);W=s.pv+[c*v[0]-n*v[1],n*v[0]+c*v[1]];S=np.array([492.,392.]);l1,l2=166.,160.;d=W-S;L=min(np.hypot(*d),l1+l2-2)
        g=np.arctan2(d[1],d[0]);q=np.arccos(np.clip((l1*l1+L*L-l2*l2)/(2*l1*L),-1,1));E=S+u(g+q)*l1
        o=arm(s.sh,S,E,W,1,.88,None,1,0,16.5);o=over(o,s.b);return over(over(o,bar),s.base)
EY={'A':[(494,386),(560,386)],'st':[(500,298),(559,298)],'side':[]}
def lids(im,kind,c):
    im=im.copy()
    for ex,ey in EY[kind]:
        x0,y0=ex-26,ey-24;R=im[y0:y0+48,x0:x0+52];n=4;sk=im[ey-1:ey+8,526:534,:3].reshape(-1,3).mean(0)
        X,Y=grid(48,52);X=X-26;Y=Y-24;edge=mix(-11,9,c)-(X/17)**2*3*(2*c-1)*-1*-1
        m=(1-ss(.8,1.08,np.sqrt((X/18.5)**2+((Y)/14.5)**2)))*(1-ss(-1,1,Y-edge))
        l=np.exp(-((Y-edge)/1.5)**2)*(1-ss(14,18,np.abs(X)))*.85
        for w,col in((m,sk),(l,np.array([62,78,98],f32))):R[...,:3]=R[...,:3]*(1-w[...,None])+col.astype(f32)*w[...,None]
    return im
def life(im,t,kind,br=1):
    """breathing + hair sway + blink"""
    h,w=im.shape[:2];X,Y=grid(h,w);sx=np.zeros_like(X);sy=np.zeros_like(X)
    if kind in('A','st'):
        c=(530,620) if kind=='A' else (535,520);g=np.exp(-((X-c[0])/90)**2-((Y-c[1])/75)**2);b=np.sin(t*2.1)*br;sx-=(X-c[0])*.014*b*g;sy+=1.6*b*g
        p=(600,430) if kind=='A' else (600,340);g=np.exp(-((X-p[0]-10)/28)**2-((Y-p[1]-20)/45)**2);sx+=np.sin(t*1.9)*2.2*g
    if kind=='side':
        g=np.exp(-((X-290)/50)**2-((Y-470)/90)**2);sx+=np.sin(t*1.9)*5*g
    bl=(t+.6)%3.3;q=1-abs(bl-.1)/.1 if bl<.2 else 0
    if q>0 and EY[kind]:im=lids(im,kind,min(1,q*1.5))
    return remap(im,X+sx,Y+sy)
def rep(t,p=3):
    q=(t%p)/p;return io(q/.42) if q<.42 else 1 if q<.52 else 1-io((q-.52)/.43) if q<.95 else 0
@lru_cache(None)
def M(n):return dict(front=seat2,stand=stand2,one=lambda:stand2(True),side=Side,top=Top,wrist=Wrist,kneel=Kneel2)[n]()
def figure(T):
    if T<4:t=T;return life(M('front')(rep(t+.1,2.9),.5*io(pr(t,.9,.7))),T,'A')
    if T<8.5:return life(M('side')(0),T,'side')
    if T<13:t=T-8.5;return M('top')(io(pr(t,1.7,.9)))
    if T<17.5:t=T-13;k=io(pr(t,.7,1.7));return life(M('front')(k,.15+.4*k),T,'A',0 if .5<t<2.6 else .6)
    if T<22:t=T-17.5;k=1-io(pr(t,.6,2.7));return life(M('front')(k,.15+.3*k),T,'A',.5)
    if T<27:
        t=(T-22)*1.2;k=io(pr(t,.2,1.1));a=io(pr(t,1.2,.9))*(1-io(pr(t,3.1,.8)))
        if t>4.2:k=1-io(pr(t,4.2,1.4))
        return life(M('side')(k,a),T,'side')
    if T<32:
        t=(T-27)*1.2;w=io(pr(t,.4,.7))*(1-io(pr(t,3.1,.8)));k=io(pr(t,4.2,1.4))
        p=M('front')
        if w>0:
            sh=p.sh;X,Y=grid(*sh[:2]);f=(1-ss(.8,1.05,np.hypot((X-530)/62,(Y-402)/60)))*ss(.2,.8,w);q=p.b*(1-f[...,None])+premul(load('shrug'))*f[...,None]
            q0=q;hd=poly(sh,[(420,220),(670,220),(670,400),(640,520),(598,512),(592,440),(578,430),(564,450),(545,464),(530,469),(515,464),(497,450),(482,430),(482,466),(455,466),(420,400)]);i=[j for j,(x,y) in enumerate(SA) if 425<x<640 or y>880];pa=np.array([SA[j] for j in i]+FIX,float);pb=np.array([SB[j] for j in i]+FIX,float);q=remap(q,*tps(mix(pa,pb,w),pa)(*sh[:2]))
            q=over(q,q0*hd[...,None])
            return life(p(0,0,42*w,q),T,'A',0)
        return life(p(k),T,'A',.5*io(pr(t,3.9,.8)))
    if T<37:t=(T-32)*1.2;return life(M('front')(0,.15,lean=.46*io(pr(t,.4,.8))*(1-io(pr(t,3.1,.8)))),T,'A',.5)
    if T<42:t=(T-37)*1.2;return M('wrist')(io(pr(t,.4,.8))*(1-io(pr(t,3.1,.8))))
    if T<45.5:return M('kneel')(rep(T-42,3.2))
    if T<49:return life(M('front')(rep(T-45.5,3.1)),T,'A',.4)
    if T<52.5:return life(M('stand')(rep(T-49,3.1)),T,'st',.4)
    if T<56:return life(M('one')(rep(T-52.5,3.1)),T,'st',.4)
    return life(M('front')(rep(T-56+.2,3)),T,'A',.4)
def out(T,fn,q=92):
    p=np.clip(figure(T),0,255);a=np.clip(p[...,3:],0,1);c=np.where(a>.004,p[...,:3]/np.maximum(a,.004),0);cv2.imwrite(fn,np.dstack([np.clip(c,0,255),a*255]).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,q])
if __name__=='__main__':
    if sys.argv[1]=='t':
        for x in sys.argv[2:]:
            p=figure(float(x));a=p[...,3:];o=p[...,:3]+np.array([225,220,240])*(1-a);cv2.imwrite(P+f't_{x}.jpg',np.clip(o,0,255)[:1420,:])
    else:
        import multiprocessing as mp
        D=sys.argv[2];os.makedirs(D,exist_ok=True);fr=eval(sys.argv[3])
        with mp.Pool(4) as pool:pool.starmap(out,[(i/30,f'{D}/{i:04d}.webp') for i in fr],chunksize=15)
