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
def sidep():
    pa=[(362,560),(368,505),(385,484),(402,478),(432,488),(460,518),(472,560),(459,628),(487,548),(468,522),(462,455),(555,455),(555,530),(528,540),(511,620),(504,690),(480,742),(462,754),(440,747),(413,715),(393,660),(384,605)]
    pb=[(360,50),(420,58),(443,90),(445,115),(431,141),(429,180),(441,262),(440,300),(438,400),(433,440),(446,480),(465,520),(465,550),(442,582),(415,594),(390,582),(368,540),(363,500),(376,400),(387,300),(383,160),(362,135),(352,100)]
    pf=[(425,55),(505,55),(505,145),(470,170),(468,266),(441,266),(429,180),(431,141),(445,116),(443,88)]
    sb=Sk((408,535),(418,320),(412,150));sh=load('sideB').shape
    X,Y=grid(*sh[:2]);keep=1-ss(48,62,np.hypot(X-412,Y-528))
    p=Press('sideB','sideT',[dict(pa=pa,pb=pb,a=Sk((405,530),(455,712),(500,545)),b=sb,way=-1,sh=.5)],([0,2000],[0,0]),keep,(.02,.08))
    T=load('sideT');mf=poly(sh,pf);far=premul(mul(T,mf));m2=cv2.dilate(np.maximum(mf,p.mB[0]),np.ones((3,3)));p.pB=fill(T,m2,load('sideB'),p.mA[0]);p.pA=fill(load('sideB'),cv2.dilate(p.mA[0],np.ones((3,3))),T,np.maximum(mf,p.mB[0]),keep)
    A=p.arms[0]
    def f(k,g=0):
        o=p.body(k);d=sk_mix(A['a'],A['b'],k,-1,.5);fa=io(pr(k,.86,.13))
        if fa>0:o=over(o,warp_arm(far,sb,d,lim=None)*fa)
        m=io(pr(k,.08,.14));L=0
        if m<1:L=warp_arm(p.LA[0],A['a'],d)*(1-m)
        if m>0:L=L+warp_arm(p.LB[0],sb,d)*m
        return over(o,L)
    return f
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
def M(n):return dict(front=front,stand=stand,one=lambda:stand(True),side=sidep,top=Top,wrist=Wrist,kneel=Kneel)[n]()
def figure(T):
    if T<4:t=T;return life(M('front')(rep(t+.1,2.9),.5*io(pr(t,.9,.7))),T,'A')
    if T<8.5:t=T-4;return life(M('side')(0),T,'side')
    if T<13:t=T-8.5;return M('top')(io(pr(t,1.7,.9)))
    if T<17.5:t=T-13;k=io(pr(t,.7,1.7));return life(M('front')(k,.15+.4*k),T,'A',0 if .5<t<2.6 else .6)
    if T<22:t=T-17.5;k=1-io(pr(t,.6,2.7));return life(M('front')(k,.15+.3*k),T,'A',.5)
    if T<28:
        t=T-22;k=io(pr(t,.2,1.1));a=io(pr(t,1.2,.9))*(1-io(pr(t,3.1,.8)))
        if t>4.2:k=1-io(pr(t,4.2,1.4))
        if a<=0:return life(M('side')(k),T,'side')
        A=M('side')(k);return morph(A,premul(load('sideX')),XT+FIX,XX+FIX,a,io(pr(a,.44,.12))*io(pr(k,.9,.1)))
    if T<34:
        t=T-28;w=io(pr(t,.4,.7))*(1-io(pr(t,3.1,.8)));k=io(pr(t,4.2,1.4))
        if w>0:return life(morph(premul(load('A')),premul(load('shrug')),SA+FIX,SB+FIX,w),T,'A',0)
        return life(M('front')(k),T,'A',.5)
    if T<40:t=T-34;return M('wrist')(io(pr(t,.4,.8))*(1-io(pr(t,3.1,.8))))
    if T<43.5:return M('kneel')(rep(T-40,3.2))
    if T<47:return life(M('front')(rep(T-43.5,3.1)),T,'A',.4)
    if T<50.5:return life(M('stand')(rep(T-47,3.1)),T,'st',.4)
    if T<54:return life(M('one')(rep(T-50.5,3.1)),T,'st',.4)
    return life(M('front')(rep(T-54+.2,3)),T,'A',.4)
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
