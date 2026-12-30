import cv2,numpy as np
im=cv2.imread('../dl/assets.png').astype(np.float32)  # BGR
def cut(n,x0,y0,x1,y1):
    c=im[y0*2:y1*2,x0*2:x1*2];b,g,r=cv2.split(c)
    edge=np.concatenate([c[:6].reshape(-1,3),c[-6:].reshape(-1,3)]);bg=np.median(edge,0);K=bg[1]-(bg[0]+bg[2])/2
    k=g-(b+r)/2;a=1-np.clip((k-9)/(K*.86-9),0,1)
    a[a<.06]=0
    inn=cv2.erode((a>.3).astype(np.uint8),np.ones((7,7),np.uint8))>0;a[inn]=1
    A=np.maximum(a,.02)[...,None];f=np.clip((c-(1-A)*bg)/A,0,255)
    f[...,1]=np.minimum(f[...,1],np.maximum((f[...,0]+f[...,2])/2+2,0))   # 去綠邊
    # 內部顏色往外擴，避免縮放時出現邊
    m=(a>.5).astype(np.uint8);nn,cc,st,_=cv2.connectedComponentsWithStats((a>.1).astype(np.uint8))
    keep=np.isin(cc,[i for i in range(1,nn) if st[i,4]>400]);a=a*keep
    o=np.dstack([f,a*255]).clip(0,255).astype(np.uint8);cv2.imwrite(f'art/{n}.png',o);print(n,o.shape,K)
def fix(n,brow,eyes=None):
    p=cv2.imread(f'art/{n}.png',-1);c=p[...,:3].copy();m=np.zeros(c.shape[:2],np.uint8);cv2.line(m,brow[0],brow[1],255,17)
    c=cv2.inpaint(c,m,7,cv2.INPAINT_TELEA);p[...,:3]=c;cv2.imwrite(f'art/{n}.png',p)
    if eyes:
        q=c.copy()
        for(cx,cy,rx,ry)in eyes:
            m=np.zeros(c.shape[:2],np.uint8);cv2.ellipse(m,(cx,cy),(rx,ry),0,0,360,255,-1);sk=np.array([222,237,254],np.float32);m=cv2.GaussianBlur(m,(0,0),3)[...,None]/255.
            q=(q*(1-m)+sk*m).astype(np.uint8);cv2.ellipse(q,(cx,cy-4),(int(rx*.8),15),0,15,165,(38,52,78),6,cv2.LINE_AA)
        cv2.imwrite(f'art/{n}_blink.png',np.dstack([q,p[...,3]]))
cut('body',60,35,380,525);cut('arm',435,210,520,490);cut('leg',632,150,800,576)
cut('sit',960,60,1250,622);cut('wave',1435,25,1680,627)
fix('body',((412,334),(462,350)),[(296,428,46,42),(439,418,38,42)])
fix('sit',((326,233),(368,240)))
fix('wave',((284,250),(322,263)))
p=cv2.imread('art/sit.png',-1);f=p.astype(int);b,g,r=f[...,0],f[...,1],f[...,2]
m=((r-b)>45)&(g>135)&(g<222)&(r-g>18)&(r-g<75)&(p[...,3]>120);yy,xx=np.mgrid[:p.shape[0],:p.shape[1]]
m&=((xx<112)&(yy>592)&(yy<1040))|((yy>700)&(yy<1090)&(xx<300)&((yy>735)|(xx<150)))
m=cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((9,9),np.uint8));m=cv2.dilate(m,np.ones((5,5),np.uint8))
o=np.zeros_like(p);W1=(138,190,226,255);W2=(112,166,206,255);L=(66,100,140,255)
def poly(q,c):q=np.array(q,np.int32);cv2.fillPoly(o,[q],c,cv2.LINE_AA);cv2.polylines(o,[q],True,L,4,cv2.LINE_AA)
poly([(266,770),(296,770),(300,985),(276,985)],W2);poly([(28,460),(98,470),(106,560),(98,585),(36,572),(26,540)],W1)
poly([(76,730),(120,712),(318,738),(300,768),(194,772)],W1);poly([(76,732),(194,770),(304,764),(304,790),(194,800),(76,760)],W2)
n=cv2.connectedComponentsWithStats(m);
o=np.where((m*(p[...,3]>60))[...,None]>0,p,o);cv2.imwrite('art/chair.png',o)
def bg(n,x0,y0,w):
    s=im[y0:y0+895,x0:x0+w].astype(np.uint8);s=s[3:-3,3:-3];s=cv2.resize(s,None,fx=1.7,fy=1.7,interpolation=cv2.INTER_CUBIC)
    b=cv2.GaussianBlur(s,(0,0),1.6);s=cv2.addWeighted(s,1.45,b,-.45,0);return s
def place(s,ground,G=1420):   # ground = 地面線在圖裡的 y；上下補滿到 1920
    top=int(G-ground);H=1920;o=np.zeros((H,s.shape[1],3),np.uint8);h=s.shape[0]
    y0=max(0,top);y1=min(H,top+h);o[y0:y1]=s[y0-top:y1-top]
    if top>0:
        e=s[:260][::-1];e=cv2.GaussianBlur(e,(0,0),40);base=cv2.GaussianBlur(s,(0,0),3)
        t=cv2.resize(e,(s.shape[1],top));o[:top]=t
        n=90;f=np.linspace(0,1,n)[:,None,None];ref=cv2.GaussianBlur(s[:n],(0,0),40);o[top:top+n]=(ref*(1-f)+s[:n]*f)
    if top+h<H:
        n=H-top-h;e=s[-n:][::-1];o[top+h:]=e
        k=o[top+h-30:top+h+30].copy();o[top+h-30:top+h+30]=cv2.GaussianBlur(k,(0,0),6)
    return o
room=place(bg('room',0,1347,1440),1420-400+0)
street=place(bg('street',1776,1347,1776),.812*1521);park=place(bg('park',0,2268,1776),.735*1521)
print(room.shape,street.shape,park.shape)
n=520;f=np.linspace(0,1,n)[None,:,None];f=f*f*(3-2*f)
W=room.shape[1]+street.shape[1]+park.shape[1]-n;w=np.zeros((1920,W,3),np.uint8);a=room.shape[1];b=a+street.shape[1]
w[:,:a]=room;w[:,a:b]=street;w[:,b-n:b]=street[:,-n:]*(1-f)+park[:,:n]*f;w[:,b:]=park[:,n:];print('world',W,a,b-n)
for i in range(0,W,2000):cv2.imwrite(f'art/w{i//2000}.jpg',w[:,i:i+2000],[1,94])
cv2.imwrite('wv.jpg',cv2.resize(w,None,fx=.3,fy=.3,interpolation=3))
v=np.full((1210,3200,3),(200,120,120),np.uint8);x=0
for n in('body_blink','body','chair','sit','wave'):
    p=cv2.imread(f'art/{n}.png',-1);A=p[...,3:]/255.;h=min(1200,p.shape[0]);v[:h,x:x+p.shape[1]]=v[:h,x:x+p.shape[1]]*(1-A[:h])+p[:h,:,:3]*A[:h];x+=p.shape[1]
cv2.imwrite('pv.jpg',v)
