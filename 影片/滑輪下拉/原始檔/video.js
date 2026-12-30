const W=1080,H=1920,cv=document.getElementById('c'),ctx=cv.getContext('2d');
const C={bg:'#FAF4EC',ink:'#554F49',mut:'#736861',acc:'#A25D69',rose:'#EBCAD0',tint:'#F8E5E9',line:'#EBD7D9',ok:'#2F6F5E',okbg:'#E4EEE8',bad:'#B0492A',badbg:'#F7E3D9',
 skin:'#F6D9C7',skinL:'#FDEBDF',hair:'#5D4A40',hairL:'#7C655A',bra:'#F7EFD9',braL:'#FFFBEF',leg:'#6C829B',legL:'#8BA0B6',db:'#B9737E',dbL:'#D596A0',dbD:'#8E4B58',out:'#6B5348',wood:'#E9D8C2',woodL:'#F5E9D9'};
const SANS='"Noto Sans TC"',SERIF='"Noto Serif TC"',SCRIPT='"Cormorant Garamond"';
const cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,mp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
const io=t=>{t=cl(t);return t*t*(3-2*t)},eo=t=>1-Math.pow(1-cl(t),3),back=t=>{t=cl(t);const c=1.4;return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2)};
const pr=(t,a,d)=>cl((t-a)/d);
// ---------- paper
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const paper=document.createElement('canvas');paper.width=W;paper.height=H;{
 const p=paper.getContext('2d');p.fillStyle=C.bg;p.fillRect(0,0,W,H);
 const n=document.createElement('canvas');n.width=W/2;n.height=H/2;const q=n.getContext('2d'),d=q.createImageData(W/2,H/2);
 for(let i=0;i<d.data.length;i+=4){d.data[i]=130;d.data[i+1]=100;d.data[i+2]=70;d.data[i+3]=rnd()*20}q.putImageData(d,0,0);p.filter='blur(1px)';p.drawImage(n,0,0,W,H);p.filter='none';
 p.strokeStyle='rgba(120,95,70,.16)';p.lineWidth=1.2;for(let i=0;i<150;i++){const x=rnd()*W,y=rnd()*H,a=rnd()*6.3,l=6+rnd()*14;p.beginPath();p.moveTo(x,y);p.quadraticCurveTo(x+Math.cos(a)*l,y+Math.sin(a)*l,x+Math.cos(a+.7)*l*1.5,y+Math.sin(a+.7)*l*1.5);p.stroke()}}
function blob(x,y,r,col,a){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(.6,col+'aa');g.addColorStop(1,col+'00');ctx.globalAlpha=a;ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);ctx.globalAlpha=1}
// ---------- shapes (unit space)
const OW=.022;
function ln(pts,col,w,a=1){ctx.save();ctx.globalAlpha*=a;ctx.strokeStyle=col;ctx.lineWidth=w;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();ctx.restore()}
const rr=(x,y,w,h,r)=>{const p=new Path2D();p.roundRect(x,y,w,h,r);return p};
const ell=(x,y,a,b,r=0)=>{const p=new Path2D();p.ellipse(x,y,a,b,r,0,7);return p};
// figure frame prepared by fig.py: x,y = top-left on stage, s = scale; g = [centre x, ground y, half width] in figure pixels for the floor shadow
let FIG=null;function fig(x,y,s,g){if(g){ctx.save();ctx.filter='blur(5px)';ctx.fillStyle='rgba(120,110,95,.20)';ctx.fill(ell(x+g[0]*s,y+g[1]*s,g[2]*s,g[2]*s*.11));ctx.restore()}if(FIG)ctx.drawImage(FIG,x,y,FIG.width*s,FIG.height*s)}
const GF=[542,1345,300],GS=[600,1262,330];
// ---------- text
function T(s,x,y,sz,o={}){ctx.save();ctx.globalAlpha*=o.a??1;ctx.font=`${o.st||''} ${o.w||500} ${sz}px ${o.f||SANS}`;ctx.fillStyle=o.c||C.ink;ctx.textAlign=o.al||'center';ctx.textBaseline='middle';ctx.letterSpacing=(o.ls||0)+'px';ctx.fillText(s,x+(o.al=='left'?0:(o.ls||0)/2),y);const w=ctx.measureText(s).width;ctx.restore();return w}
function rise(p,fn,d=36){if(p<=0)return;ctx.save();ctx.globalAlpha*=eo(p);ctx.translate(0,(1-eo(p))*d);fn();ctx.restore()}
function pill(x,y,w,h,col,stroke){ctx.fillStyle=col;ctx.fill(rr(x,y,w,h,h/2));if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2.5;ctx.stroke(rr(x,y,w,h,h/2))}}
function mark(x,y,r,ok,p){if(p<=0)return;ctx.save();ctx.translate(x,y);const s=back(p);ctx.scale(s,s);ctx.fillStyle=ok?C.ok:C.bad;ctx.fill(ell(0,0,r,r));const q=pr(p,.35,.65);ctx.strokeStyle='#fff';ctx.lineWidth=r*.2;ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash([r*2,r*4]);ctx.lineDashOffset=r*2*(1-q);ctx.beginPath();if(ok){ctx.moveTo(-r*.42,0);ctx.lineTo(-r*.1,r*.34);ctx.lineTo(r*.45,-r*.32)}else{ctx.moveTo(-r*.34,-r*.34);ctx.lineTo(r*.34,r*.34);ctx.moveTo(r*.34,-r*.34);ctx.lineTo(-r*.34,r*.34)}ctx.stroke();ctx.restore()}
function arrow(pts,col,w,p){if(p<=0)return;const n=pts.length-1,f=Math.min(1,p)*n,m=Math.min(n-1,Math.floor(f)),a=mp(pts[m],pts[m+1],f-m),q=pts.slice(0,m+1).concat([a]),b=pts[Math.max(0,m-2)],an=Math.atan2(pts[m+1][1]-b[1],pts[m+1][0]-b[0]),L=Math.hypot(a[0]-pts[0][0],a[1]-pts[0][1]),h=w*3*Math.min(1,L/(w*4));ln(q,col,w);ln([[a[0]-Math.cos(an-.6)*h,a[1]-Math.sin(an-.6)*h],a,[a[0]-Math.cos(an+.6)*h,a[1]-Math.sin(an+.6)*h]],col,w)}
const seg=(a,b,n=20)=>Array.from({length:n+1},(_,i)=>mp(a,b,i/n));
const arcp=(x,y,r,a,b,n=24)=>Array.from({length:n+1},(_,i)=>{const t=mix(a,b,i/n);return[x+Math.cos(t)*r,y+Math.sin(t)*r]});
// ---------- common chrome
const CH=[['正確動作',4,22],['常見錯誤',22,40],['退階・進階',40,54]];
function chips(t){const a=pr(t,3.9,.5)*(1-pr(t,53.7,.4));if(a<=0)return;ctx.save();ctx.globalAlpha=a;const w=270,g=18,x0=(W-3*w-2*g)/2;CH.forEach((c,i)=>{const on=t>=c[1]&&t<c[2],x=x0+i*(w+g);pill(x,200,w,66,on?C.acc:'#FFFDF9',on?C.acc:C.line);T(c[0],x+w/2,234,32,{c:on?'#fff':C.mut,w:500});const p=cl((t-c[1])/(c[2]-c[1]));ctx.fillStyle=C.line;ctx.fill(rr(x+20,282,w-40,6,3));if(p>0){ctx.fillStyle=C.acc;ctx.fill(rr(x+20,282,Math.max(6,(w-40)*p),6,3))}});ctx.restore()}
function stage(col='#F3E3DC'){ctx.save();ctx.filter='blur(2px)';ctx.globalAlpha*=.75;ctx.fillStyle=col;ctx.fill(ell(W/2,930,430,430));ctx.restore();ctx.save();ctx.globalAlpha*=.6;ctx.strokeStyle=C.rose;ctx.lineWidth=3;ctx.setLineDash([4,14]);ctx.lineCap='round';ctx.stroke(ell(W/2,930,462,462));ctx.restore()}
function stepHead(n,title,t){rise(pr(t,.15,.5),()=>{ctx.font=`600 72px ${SERIF}`;const w=ctx.measureText(title).width,x=(W-w-100)/2;ctx.fillStyle=C.acc;ctx.fill(ell(x+38,390,40,40));T(n,x+38,392,46,{c:'#fff',f:SERIF,w:600});T(title,x+100,392,72,{f:SERIF,w:600,al:'left'})})}
function two(a,b,t,t1=.6,t2=1.4){rise(pr(t,t1,.5),()=>T(a,W/2,1455,46,{w:500}));rise(pr(t,t2,.5),()=>T(b,W/2,1532,46,{w:500,c:C.acc}))}
// ---------- scenes (t local)。J = fig.py 算出的關節座標（人物圖的像素），P() 換成畫面座標，線和箭頭都用它
let J={},V=[0,0,1];const P=k=>[V[0]+J[k][0]*V[2],V[1]+J[k][1]*V[2]];
const put=(x,y,s,g)=>{V=[x,y,s];fig(x,y,s,g)},FX=542,SX=575;
const tag=(s,x,y,tx,ty,p,al)=>{if(p<=0)return;ctx.save();ctx.globalAlpha*=eo(p);ln([[x,y],mp([x,y],[tx,ty],eo(p))],C.acc,3);ctx.fillStyle=C.acc;ctx.fill(ell(x,y,9,9));ctx.font=`500 38px ${SANS}`;const w=ctx.measureText(s).width+48,bx=al=='r'?tx:tx-w;pill(bx,ty-34,w,68,'#FFFDF9',C.rose);T(s,bx+w/2,ty+2,38);ctx.restore()};
const dash=(a,b,col,w,p)=>{if(p<=0)return;ctx.save();ctx.globalAlpha*=p;ctx.setLineDash([12,12]);ln([a,b],col,w);ctx.restore()};
function sTitle(t){stage('#F6DFE0');put(W/2-FX*.6,545,.6,GF);
 rise(pr(t,-.2,.5),()=>T('60 秒看懂',W/2,275,46,{c:C.acc,ls:8}));rise(pr(t,-.1,.5),()=>T('滑輪下拉',W/2,390,132,{f:SERIF,w:600,ls:10}));
 ['正確動作','常見錯誤','退階・進階'].forEach((s,i)=>rise(pr(t,.9+i*.25,.45),()=>{const w=280,x=(W-3*w-40)/2+i*(w+20);pill(x,1435,w,76,'#FFFDF9',C.rose);T(s,x+w/2,1474,38,{c:C.acc})}))}
function s1(t){stage();stepHead('1','坐穩、抓握把',t);const U=.6,X=W/2-FX*U,Y=545;put(X,Y,U,GF);
 tag('大腿墊壓穩',X+660*U,Y+822*U,790,960,pr(t,1,.5),'r');tag('雙腳踩穩',X+430*U,Y+1300*U,300,1230,pr(t,1.6,.5),'l');
{const q=P('WL');tag('掌心朝前',q[0]-4,q[1]-14,270,800,pr(t,2.2,.5),'l')}
 two('器材：滑輪下拉機，先調好大腿墊','手肘彎 90 度舉起，再往上伸直握住',t,.6,2)}
function s2(t){stage();stepHead('2','身體微微後傾',t);const U=.61,X=W/2-SX*U,Y=545;put(X,Y,U,GS);
 const h=P('hip'),s=P('S'),L=222,p=pr(t,.6,.4),a=Math.atan2(s[1]-h[1],s[0]-h[0]);
 // 肋骨和骨盆：兩個框跟著身體整塊動，上下疊在同一條線上
 const box=(k,w,hh,lab,pp)=>{if(pp<=0)return;const c=P(k);ctx.save();ctx.globalAlpha*=eo(pp);ctx.translate(...c);ctx.rotate(a+Math.PI/2);ctx.fillStyle='rgba(47,111,94,.20)';ctx.fill(rr(-w/2,-hh/2,w,hh,20));ctx.strokeStyle=C.ok;ctx.lineWidth=4;ctx.stroke(rr(-w/2,-hh/2,w,hh,20));ctx.restore()};
 box('rib',88,74,'',pr(t,.5,.4));box('pel',88,60,'',pr(t,.7,.4));
 dash(h,[h[0],h[1]-L],C.mut,4,p);const e=[h[0]+Math.cos(a)*L,h[1]+Math.sin(a)*L];ctx.save();ctx.globalAlpha*=p;ln([h,e],C.ok,6);ctx.fillStyle=C.ok;ctx.fill(ell(h[0],h[1],9,9));ctx.fill(ell(s[0],s[1],9,9));ctx.restore();
 {const b=P('rib'),q=P('pel');tag('肋骨',b[0]+34,b[1],760,b[1]-20,pr(t,.7,.4),'r');tag('骨盆',q[0]-34,q[1],300,q[1]+40,pr(t,.9,.4),'l')}
 rise(pr(t,2,.4),()=>{pill(112,820,206,64,'#FFFDF9',C.ok);T('10–15 度',215,853,38,{c:C.ok})},14);
 two('從髖部往後傾約 10–15 度','肋骨對齊骨盆、不拱腰，核心收緊',t,.5,1.6)}
function breath(t,out,p){ctx.save();for(let i=0;i<3;i++){const u=(t*.55+i/3)%1,r=out?mix(60,170,u):mix(170,60,u);ctx.globalAlpha=.55*Math.sin(u*Math.PI)*p;ctx.strokeStyle=out?C.acc:C.leg;ctx.lineWidth=5;ctx.stroke(ell(150,590,r*.6,r*.6))}ctx.globalAlpha=eo(p);ctx.fillStyle=out?C.acc:C.leg;ctx.fill(ell(150,590,58,58));T(out?'吐氣':'吸氣',150,592,38,{c:'#fff'});ctx.restore()}
function s3(t){stage();stepHead('3','吐氣，往下拉',t);const U=.6,X=W/2-FX*U,Y=545;const p=pr(t,.5,.5),cy=Y+525*U;dash([215,cy],[865,cy],C.ok,4,p);put(X,Y,U,GF);ctx.save();ctx.globalAlpha*=p;T('鎖骨高度',905,cy+38,36,{c:C.ok});ctx.restore();
 breath(t,1,pr(t,.4,.4));for(const x of[150,930])arrow(seg([x,935],[x,1135]),C.acc,8,io(pr(t,.8,1.8)));
 two('握把往鎖骨靠近','手肘朝下，上臂靠近身體',t,.6,2)}
function s4(t){stage('#E9EDF1');stepHead('4','吸氣，慢慢回',t);put(W/2-FX*.6,545,.6,GF);breath(t,0,pr(t,.4,.4));
 for(const x of[150,930])arrow(seg([x,1120],[x,920]),C.leg,8,io(pr(t,.7,2.7)));
 two('慢慢回到手臂伸直','肩胛骨自然跟著往上',t,.6,1.7)}
function rows(t,a){const y0=1318,L=['怎麼看','為什麼','怎麼改'],tt=[.5,1.5,3.1];a.forEach((s,i)=>rise(pr(t,tt[i],.45),()=>{const y=y0+i*92,ok=i==2;ctx.fillStyle=ok?C.okbg:'#FFFDF9';ctx.globalAlpha*=.96;ctx.fill(rr(100,y,880,80,24));if(ok){ctx.strokeStyle=C.ok;ctx.lineWidth=2.5;ctx.stroke(rr(100,y,880,80,24))}pill(118,y+13,136,54,ok?C.ok:i?C.mut:C.bad);T(L[i],186,y+42,33,{c:'#fff'});T(s,276,y+42,38,{al:'left'})}))}
function mHead(n,title,t){rise(pr(t,.1,.45),()=>{T('錯誤 '+n,W/2,345,36,{c:C.bad,ls:4});T(title,W/2,418,70,{f:SERIF,w:600})})}
function mState(t,t0=3.1){const w=1-io(pr(t,t0,.8));mark(890,590,52,w<.5,w<.5?pr(t,t0+.6,.5):pr(t,.5,.5));return w}
const stageM=w=>{ctx.save();ctx.filter='blur(2px)';ctx.globalAlpha*=.8;ctx.fillStyle=w>.5?'#F8E2D8':'#E4EEE6';ctx.fill(ell(W/2,890,390,390));ctx.restore()};
const gap=(k,sd,col,p)=>{if(p<=0)return;const e=P(k),x=V[0]+(FX+sd*92)*V[2],r=e[0]+(-sd)*30*V[2];ctx.save();ctx.globalAlpha*=p;arrow(seg([(x+r)/2,e[1]],[x,e[1]],8),col,7,1);arrow(seg([(x+r)/2,e[1]],[r,e[1]],8),col,7,1);ctx.restore()};
function m1(t){stageM(1-io(pr(t,3.3,.8)));mHead('1','握太寬',t);const U=.54;put(W/2-FX*U,552,U,GF);mState(t,3.3);
 const p=pr(t,1.35,.3)*(1-pr(t,2.85,.2));gap('EL',-1,C.bad,p);gap('ER',1,C.bad,p);ctx.save();ctx.globalAlpha*=p;for(const[k,s]of[['EL',-1],['ER',1]])T('離身體遠',P(k)[0]+s*112,P(k)[1]+14,34,{c:C.bad});ctx.restore();
 ctx.save();ctx.globalAlpha*=pr(t,3.4,.2)*(1-pr(t,4.05,.2));for(const[k,s]of[['WL',-1],['WR',1]]){const w=P(k);arrow(seg([w[0]+s*70,w[1]-70],[w[0]+s*10,w[1]-70],8),C.ok,8,1)}ctx.restore();
 ctx.save();ctx.globalAlpha*=pr(t,5,.3);for(const[k,s]of[['EL',-1],['ER',1]])T('靠近身體',P(k)[0]+s*118,P(k)[1]+14,34,{c:C.ok});ctx.restore();
 rows(t,['拉到底，上臂還離身體很遠','上臂靠不過來，背部活動範圍變小','握窄一點，讓上臂能靠近身體'])}
function m2(t){stageM(1-io(pr(t,3.1,.8)));mHead('2','聳肩',t);const w=io(pr(t,.4,.7))*(1-io(pr(t,3.1,.8))),z=io(pr(t,3.3,.8)),U=mix(.74,.54,z),X=W/2-FX*U,Y=mix(500,552,z);
 ctx.save();ctx.beginPath();ctx.rect(0,470,W,420);ctx.arc(W/2,890,mix(390,430,z),0,Math.PI);ctx.clip();put(X,Y,U,GF);ctx.restore();mState(t);
 const at=(d0,d1,col,p,a)=>{if(p<=0||a<=0)return;ctx.save();ctx.globalAlpha*=a;for(const[k,s]of[['SL',-1],['SR',1]]){const q=P(k),x=q[0]+s*28*V[2];arrow(seg([x,q[1]+d0*V[2]],[x,q[1]+d1*V[2]]),col,9,p)}ctx.restore()};
 at(-50,-128,C.bad,1,w*(.65+.35*Math.sin(t*7)));at(-128,-50,C.ok,pr(t,3.6,.4),pr(t,3.6,.3)*(1-pr(t,4.1,.3)));
 rows(t,['一開始拉，肩膀就靠近耳朵','脖子和肩膀上緣容易搶著出力','先減輕重量，肩膀放鬆再拉'])}
function m3(t){stageM(1-io(pr(t,3.1,.8)));mHead('3','肩膀往前捲',t);const U=.58,X=W/2-SX*U;put(X,548,U,GS);mState(t);
 const a=pr(t,1.35,.35)*(1-pr(t,3.05,.25)),s=P('S'),e=P('E');ctx.save();ctx.globalAlpha*=a;arrow(seg([s[0]-52,s[1]-2],[s[0]+18,s[1]+4]),C.bad,8,1);T('肩膀往前',s[0]-165,s[1]-14,36,{c:C.bad});arrow(seg([e[0]-34,e[1]-14],[e[0]-104,e[1]-34]),C.bad,8,1);T('手肘往後翹',e[0]-175,e[1]+25,36,{c:C.bad});ctx.restore();
 ctx.save();ctx.globalAlpha*=pr(t,4.1,.35);arrow(seg([e[0],e[1]+38],[e[0],e[1]+108]),C.ok,8,pr(t,4.1,.4));T('手肘朝下',e[0]-150,e[1]+30,36,{c:C.ok});ctx.restore();
 rows(t,['拉到底，手肘往後翹、肩膀往前','肩膀往內轉，肩關節壓力可能變大','胸口打開，手肘朝下'])}
const PL=[['退階','手肘不彎，只拉第一段'],['標準','滑輪下拉'],['進階 1','彈力繩輔助引體向上'],['進階 2','引體向上']];
function ladder(T0){const i=cl(Math.floor(T0/3.5),0,3),f=T0-i*3.5,pos=i+(i<3?0:0);const x=j=>210+j*220,y=j=>1330-j*16;ln([[x(0),y(0)],[x(3),y(3)]],C.line,8);const cur=mix(Math.max(0,i-1),i,io(pr(f,0,.5)));ln([[x(0),y(0)],[x(cur),y(cur)]],C.acc,8);PL.forEach((p,j)=>{const on=j==i,r=on?mix(15,24,back(pr(f,.1,.5))):15;ctx.fillStyle=j<=i?C.acc:'#FFFDF9';ctx.fill(ell(x(j),y(j),r,r));ctx.strokeStyle=j<=i?C.acc:C.rose;ctx.lineWidth=4;ctx.stroke(ell(x(j),y(j),r,r));T(p[0],x(j),y(j)+54,on?36:32,{c:on?C.acc:C.mut})})}
function pHead(i,t){rise(pr(t,.05,.4),()=>{const p=PL[i];T(p[0],W/2,345,38,{c:i==0?C.ok:C.acc,ls:4});T(p[1],W/2,420,74,{f:SERIF,w:600})})}
const stP=c=>{ctx.save();ctx.filter='blur(2px)';ctx.globalAlpha*=.75;ctx.fillStyle=c;ctx.fill(ell(W/2,880,385,385));ctx.restore()};
function p1(t){stP('#E6EEE8');pHead(0,t);const U=.53;put(W/2-FX*U,522,U,GF);ctx.save();ctx.globalAlpha*=pr(t,.4,.3)*(.7+.3*Math.sin(t*5));for(const[k,s]of[['SL',-1],['SR',1]]){const q=P(k);arrow(seg([q[0]+s*78,q[1]+4],[q[0]+s*78,q[1]+74]),C.ok,8,1)}ctx.restore();
 two('手臂伸直，只練肩胛骨往下穩住','沒有器材：彈力帶固定在高處往下拉',t,.4,1.1)}
function p2(t){stP('#F3E3DC');pHead(1,t);put(W/2-FX*.53,522,.53,GF);two('身體不跟著往後倒','先把每一下做得一樣穩',t,.4,1.1)}
const GH=[538,1572,170];
function p3(t){stP('#F6DFE0');pHead(2,t);put(W/2-538.5*.48,498,.48,GH);two('彈力繩幫忙撐一部分體重','沒有單槓：繼續練滑輪或彈力帶下拉',t,.4,1.1)}
function p4(t){stP('#F2D9DC');pHead(3,t);put(W/2-538.5*.48,498,.48,GH);two('和滑輪下拉一樣正握，掌心朝前','身體不晃，手肘往身體靠近',t,.4,1.1)}
function sEnd(t){ctx.save();ctx.globalAlpha*=.8;stage('#F6DFE0');ctx.restore();rise(pr(t,.05,.5),()=>{T('動作做穩了',W/2,285,84,{f:SERIF,w:600,ls:4});T('再加重量',W/2,400,84,{f:SERIF,w:600,ls:4,c:C.acc})});
 put(W/2-FX*.53,548,.53,GF);
 rise(pr(t,.8,.5),()=>{ctx.fillStyle='#FFFDF9';ctx.fill(rr(110,1305,860,138,30));ctx.strokeStyle=C.rose;ctx.lineWidth=2.5;ctx.stroke(rr(110,1305,860,138,30));T('練習時如果疼痛、手麻或無力，先停下來',W/2,1348,38);T('找醫師或物理治療師評估',W/2,1402,38,{c:C.acc})});
 rise(pr(t,1.4,.5),()=>{T('Rou Wellness',W/2,1502,62,{f:SCRIPT,st:'italic',c:C.acc});T('柔柔老師',W/2,1562,34,{c:C.mut})});
 rise(pr(t,1.7,.5),()=>T('一般運動資訊，不能取代醫療診斷或治療',W/2,1622,28,{c:C.mut,w:400}))}
const SC=[[0,4,sTitle],[4,8.5,s1],[8.5,13,s2],[13,17.5,s3],[17.5,22,s4],[22,28,m1],[28,34,m2],[34,40,m3],[40,43.5,p1],[43.5,47,p2],[47,50.5,p3],[50.5,54,p4],[54,60,sEnd]];
const big=[4,22,40,54];
function frame(t){ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.drawImage(paper,0,0);
 blob(140+40*Math.sin(t*.25),330+30*Math.cos(t*.2),420,'#F3D3D6',.42);blob(960+40*Math.cos(t*.22),1560+40*Math.sin(t*.18),480,'#F0DFC8',.6);blob(80+30*Math.cos(t*.2),1750,380,'#D9E2EA',.5);
 const i=SC.findIndex(s=>t<s[1]),s=SC[i<0?SC.length-1:i];
 const inn=s[0]==0?1:io((t-s[0])/.28),out=s[1]==60?1:io((s[1]-t)/.2);ctx.save();ctx.globalAlpha=Math.min(inn,out);
 // group alpha via offscreen
 const main=ctx.globalAlpha;ctx.globalAlpha=1;if(main<1)grp(()=>s[2](t-s[0]),main);else s[2](t-s[0]);ctx.restore();
 if(t>=40&&t<54){ctx.save();ctx.globalAlpha=Math.min(1,pr(t,40.1,.3),pr(54-t,0,.2));ladder(t-40);ctx.restore()}
 chips(t);
 for(const b of big){const u=(t-b+.6)/1.2;if(u>0&&u<1){const v=2*u-1,x=1750*Math.sign(v)*Math.pow(Math.abs(v),2.4);ctx.save();for(const[c,o,a]of[[C.tint,-190,1],[C.rose,0,1]]){ctx.fillStyle=c;const p=new Path2D(),l=x+o-150,r=x+o+1080+150;p.moveTo(l+70,-10);p.bezierCurveTo(l-60,500,l+150,1200,l,1930);p.lineTo(r,1930);p.bezierCurveTo(r+130,1300,r-90,600,r+60,-10);p.closePath();ctx.fill(p)}
   const lab={4:'正確動作',22:'常見錯誤',40:'退階・進階',54:'最後記住'}[b];if(lab)T(lab,x+W/2,930,110,{f:SERIF,w:600,c:C.acc,ls:8});ctx.restore()}}
}
const off=document.createElement('canvas');off.width=W;off.height=H;const octx=off.getContext('2d');
function grp(fn,a){const keep=document.createElement('canvas');keep.width=W;keep.height=H;const kc=keep.getContext('2d');kc.drawImage(cv,0,0);fn();ctx.setTransform(1,0,0,1,0,0);octx.clearRect(0,0,W,H);octx.drawImage(cv,0,0);ctx.globalAlpha=1;ctx.drawImage(keep,0,0);ctx.globalAlpha=a;ctx.drawImage(off,0,0);ctx.globalAlpha=1}
window.draw=async(i,src,j)=>{J=j;const im=new Image();im.src=src;await im.decode();FIG=im;frame(i/30)};
window.ready=(async()=>{const tx=frame.toString()+[sTitle,s1,s2,s3,s4,m1,m2,m3,p1,p2,p3,p4,sEnd,rows,mHead,ladder,breath].map(String).join('')+JSON.stringify(PL)+JSON.stringify(CH)+T.toString()+s2.toString()+'坐穩抓握把滑輪下拉最後記住60秒看懂錯誤1234';for(const f of[`400 40px ${SANS}`,`500 40px ${SANS}`,`600 40px ${SERIF}`,`italic 500 40px ${SCRIPT}`])await document.fonts.load(f,tx);await document.fonts.ready})();
