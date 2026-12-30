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
const GF=[534,1350,330],GS=[600,1262,330],GT=[534,1362,230];
// ---------- text
function T(s,x,y,sz,o={}){ctx.save();ctx.globalAlpha*=o.a??1;ctx.font=`${o.st||''} ${o.w||500} ${sz}px ${o.f||SANS}`;ctx.fillStyle=o.c||C.ink;ctx.textAlign=o.al||'center';ctx.textBaseline='middle';ctx.letterSpacing=(o.ls||0)+'px';ctx.fillText(s,x+(o.al=='left'?0:(o.ls||0)/2),y);const w=ctx.measureText(s).width;ctx.restore();return w}
function rise(p,fn,d=36){if(p<=0)return;ctx.save();ctx.globalAlpha*=eo(p);ctx.translate(0,(1-eo(p))*d);fn();ctx.restore()}
function pill(x,y,w,h,col,stroke){ctx.fillStyle=col;ctx.fill(rr(x,y,w,h,h/2));if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2.5;ctx.stroke(rr(x,y,w,h,h/2))}}
function mark(x,y,r,ok,p){if(p<=0)return;ctx.save();ctx.translate(x,y);const s=back(p);ctx.scale(s,s);ctx.fillStyle=ok?C.ok:C.bad;ctx.fill(ell(0,0,r,r));const q=pr(p,.35,.65);ctx.strokeStyle='#fff';ctx.lineWidth=r*.2;ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash([r*2,r*4]);ctx.lineDashOffset=r*2*(1-q);ctx.beginPath();if(ok){ctx.moveTo(-r*.42,0);ctx.lineTo(-r*.1,r*.34);ctx.lineTo(r*.45,-r*.32)}else{ctx.moveTo(-r*.34,-r*.34);ctx.lineTo(r*.34,r*.34);ctx.moveTo(r*.34,-r*.34);ctx.lineTo(-r*.34,r*.34)}ctx.stroke();ctx.restore()}
function arrow(pts,col,w,p){if(p<=0)return;const n=pts.length-1,m=Math.max(1,Math.round(n*p)),q=pts.slice(0,m+1);ln(q,col,w);const a=q[m],b=q[Math.max(0,m-2)],an=Math.atan2(a[1]-b[1],a[0]-b[0]),h=w*3;ln([[a[0]-Math.cos(an-.6)*h,a[1]-Math.sin(an-.6)*h],a,[a[0]-Math.cos(an+.6)*h,a[1]-Math.sin(an+.6)*h]],col,w)}
const seg=(a,b,n=20)=>Array.from({length:n+1},(_,i)=>mp(a,b,i/n));
const arcp=(x,y,r,a,b,n=24)=>Array.from({length:n+1},(_,i)=>{const t=mix(a,b,i/n);return[x+Math.cos(t)*r,y+Math.sin(t)*r]});
// ---------- common chrome
const CH=[['正確動作',4,22],['常見錯誤',22,42],['退階・進階',42,56]];
function chips(t){const a=pr(t,3.9,.5)*(1-pr(t,55.7,.4));if(a<=0)return;ctx.save();ctx.globalAlpha=a;const w=270,g=18,x0=(W-3*w-2*g)/2;CH.forEach((c,i)=>{const on=t>=c[1]&&t<c[2],x=x0+i*(w+g);pill(x,200,w,66,on?C.acc:'#FFFDF9',on?C.acc:C.line);T(c[0],x+w/2,234,32,{c:on?'#fff':C.mut,w:500});const p=cl((t-c[1])/(c[2]-c[1]));ctx.fillStyle=C.line;ctx.fill(rr(x+20,282,w-40,6,3));if(p>0){ctx.fillStyle=C.acc;ctx.fill(rr(x+20,282,Math.max(6,(w-40)*p),6,3))}});ctx.restore()}
function stage(col='#F3E3DC'){ctx.save();ctx.filter='blur(2px)';ctx.globalAlpha*=.75;ctx.fillStyle=col;ctx.fill(ell(W/2,930,430,430));ctx.restore();ctx.save();ctx.globalAlpha*=.6;ctx.strokeStyle=C.rose;ctx.lineWidth=3;ctx.setLineDash([4,14]);ctx.lineCap='round';ctx.stroke(ell(W/2,930,462,462));ctx.restore()}
function stepHead(n,title,t){rise(pr(t,.15,.5),()=>{ctx.font=`600 72px ${SERIF}`;const w=ctx.measureText(title).width,x=(W-w-100)/2;ctx.fillStyle=C.acc;ctx.fill(ell(x+38,390,40,40));T(n,x+38,392,46,{c:'#fff',f:SERIF,w:600});T(title,x+100,392,72,{f:SERIF,w:600,al:'left'})})}
function two(a,b,t,t1=.6,t2=1.4){rise(pr(t,t1,.5),()=>T(a,W/2,1455,46,{w:500}));rise(pr(t,t2,.5),()=>T(b,W/2,1532,46,{w:500,c:C.acc}))}
// ---------- scenes (t local)
function sTitle(t){stage('#F6DFE0');fig(220,566,.6,GF);
 rise(pr(t,-.2,.5),()=>T('60 秒看懂',W/2,275,46,{c:C.acc,ls:8}));rise(pr(t,-.1,.5),()=>T('啞鈴肩推',W/2,390,132,{f:SERIF,w:600,ls:10}));
 ['正確動作','常見錯誤','退階・進階'].forEach((s,i)=>rise(pr(t,.9+i*.25,.45),()=>{const w=280,x=(W-3*w-40)/2+i*(w+20);pill(x,1435,w,76,'#FFFDF9',C.rose);T(s,x+w/2,1474,38,{c:C.acc})}))}
function s1(t){stage();stepHead('1','坐穩、準備',t);const X=174,Y=540,U=.62;fig(X,Y,U,GS);
 const p1=pr(t,1,.5),p2=pr(t,1.7,.5),p3=pr(t,2.4,.5);
 const tag=(s,x,y,tx,ty,p,al)=>{if(p<=0)return;ctx.save();ctx.globalAlpha*=eo(p);ln([[x,y],mp([x,y],[tx,ty],eo(p))],C.acc,3);ctx.fillStyle=C.acc;ctx.fill(ell(x,y,9,9));ctx.font=`500 38px ${SANS}`;const w=ctx.measureText(s).width+48,bx=al=='r'?tx:tx-w;pill(bx,ty-34,w,68,'#FFFDF9',C.rose);T(s,bx+w/2,ty+2,38);ctx.restore()};
 tag('手腕打直',X+533*U,Y+418*U,745,700,p2,'r');tag('背靠椅背',X+366*U,Y+760*U,300,1110,p1,'l');tag('雙腳踩穩',X+830*U,Y+1225*U,800,1200,p3,'r');
 two('背靠椅背，雙腳踩穩地板','啞鈴舉到肩膀前側，手腕打直',t,.6,1.7)}
function s2(t){stage();stepHead('2','手肘往前收一點',t);const m=io(pr(t,1.7,.9)),X=16,Y=590,U=.72,sy=Y+535*U;
 for(const q of[-1,1]){const sx=q<0?X+585*U:X+872*U;ctx.save();ctx.setLineDash([12,14]);ln([[sx+q*60,sy],[sx+q*395,sy]],C.bad,5,.75*(.35+.65*m));ctx.restore();
  if(m>.02){ctx.save();ctx.globalAlpha*=m;const p=new Path2D(),a=Math.PI/6*m;p.moveTo(sx,sy);p.arc(sx,sy,330,q>0?0:Math.PI,q>0?-a:Math.PI+a,q>0);p.closePath();ctx.fillStyle='rgba(47,111,94,.18)';ctx.fill(p);ctx.restore()}}
 fig(X,Y,U);
 rise(pr(t,.3,.4),()=>{pill(W/2-125,540,250,62,'#FFFDF9',C.rose);T('從頭頂往下看',W/2,572,34,{c:C.mut})});
 rise(pr(t,.5,.4),()=>{T('前方',W/2,668,36,{c:C.mut});arrow(seg([W/2,765],[W/2,705]),C.mut,5,1)});
 ctx.save();ctx.globalAlpha*=m;for(const x of[150,930])T('約 30 度',x,sy+55,42,{c:C.ok});ctx.restore();ctx.save();ctx.globalAlpha*=(1-m)*pr(t,.6,.4);for(const x of[150,930])T('正側邊',x,sy+85,42,{c:C.bad});ctx.restore();
 mark(W/2,1318,44,m>.5,m>.5?pr(t,2.3,.5):pr(t,.8,.5));
 two('手肘不用硬開到正側邊','放在身體稍微前方，大約 30 度',t,.5,2)}
function breath(t,out,p){ctx.save();for(let i=0;i<3;i++){const u=(t*.55+i/3)%1,r=out?mix(60,170,u):mix(170,60,u);ctx.globalAlpha=.55*Math.sin(u*Math.PI)*p;ctx.strokeStyle=out?C.acc:C.leg;ctx.lineWidth=5;ctx.stroke(ell(150,590,r*.6,r*.6))}ctx.globalAlpha=eo(p);ctx.fillStyle=out?C.acc:C.leg;ctx.fill(ell(150,590,58,58));T(out?'吐氣':'吸氣',150,592,38,{c:'#fff'});ctx.restore()}
function s3(t){stage();stepHead('3','吐氣，往上推',t);fig(220,558,.6,GF);
 breath(t,1,pr(t,.4,.4));const p=pr(t,.8,1.3);for(const x of[150,930])arrow(seg([x,1000],[x,800]),C.acc,8,p*(t>.8));
 two('推到手臂伸直，肋骨不往前頂','肩胛骨會自然跟著往上轉',t,.6,2)}
function s4(t){stage('#E9EDF1');stepHead('4','吸氣，慢慢放',t);const Y=558+400*.6;fig(220,558,.6,GF);breath(t,0,pr(t,.4,.4));
 for(const x of[150,930])arrow(seg([x,935],[x,1120]),C.leg,8,pr(t,.7,2.2)*(t>.7));
 const p=pr(t,2.4,.5);ctx.save();ctx.setLineDash([12,12]);ln([[W/2-330*eo(p),558+561*.6],[W/2+330*eo(p),558+561*.6]],C.ok,p>0?4:0.001,p);ctx.restore();ctx.save();ctx.globalAlpha*=p;T('肩膀高度',905,558+561*.6-32,36,{c:C.ok});ctx.restore();
 two('慢慢放到手肘約肩膀高度','手肘彎曲略小於 90 度',t,.6,1.7)}
function rows(t,a){const y0=1318,L=['怎麼看','為什麼','怎麼改'],tt=[.5,1.5,3.1];a.forEach((s,i)=>rise(pr(t,tt[i],.45),()=>{const y=y0+i*92,ok=i==2;ctx.fillStyle=ok?C.okbg:'#FFFDF9';ctx.globalAlpha*=.96;ctx.fill(rr(100,y,880,80,24));if(ok){ctx.strokeStyle=C.ok;ctx.lineWidth=2.5;ctx.stroke(rr(100,y,880,80,24))}pill(118,y+13,136,54,ok?C.ok:i?C.mut:C.bad);T(L[i],186,y+42,33,{c:'#fff'});T(s,276,y+42,38,{al:'left'})}))}
function mHead(n,title,t){rise(pr(t,.1,.45),()=>{T('錯誤 '+n,W/2,345,36,{c:C.bad,ls:4});T(title,W/2,418,70,{f:SERIF,w:600})})}
function mState(t){const w=1-io(pr(t,3.1,.8));mark(870,590,52,w<.5,w<.5?pr(t,3.7,.5):pr(t,.5,.5));return w}
const stageM=w=>{ctx.save();ctx.filter='blur(2px)';ctx.globalAlpha*=.8;ctx.fillStyle=w>.5?'#F8E2D8':'#E4EEE6';ctx.fill(ell(W/2,890,390,390));ctx.restore()};
function m1(t){const w0=1-io(pr(t,3.1,.8));stageM(w0);mHead('1','腰往後拱',t);const a=io(pr(t,1.2,.9))*(1-io(pr(t,3.1,.8))),X=232,Y=578,U=.55;fig(X,Y,U,GS);mState(t);
 ctx.save();ctx.globalAlpha*=a;ctx.save();ctx.globalAlpha*=.75+.25*Math.sin(t*6);ln(arcp(X+300*U,Y+700*U,150*U,-.75,.75),C.bad,9);ctx.restore();arrow(seg([X+625*U,Y+560*U],[X+735*U,Y+530*U]),C.bad,8,1);T('肋骨往前頂',X+900*U+20,Y+525*U,36,{c:C.bad});ctx.restore();
 rows(t,['腰越來越拱、肋骨往前頂','重量可能太重，身體在借腰的力','先減輕重量，吐氣時收回肋骨'])}
function m2(t){const w0=1-io(pr(t,3.1,.8));stageM(w0);mHead('2','還沒推就先聳肩',t);const w=io(pr(t,.4,.7))*(1-io(pr(t,3.1,.8))),z=io(pr(t,3.4,.8)),U=mix(.8,.545,z),X=W/2-534*U,Y=mix(405,520,z);
 ctx.save();ctx.beginPath();ctx.rect(0,470,W,420);ctx.arc(W/2,890,390,0,Math.PI);ctx.clip();fig(X,Y,U,GF);ctx.restore();mState(t);
 ctx.save();ctx.globalAlpha*=w*(.65+.35*Math.sin(t*7));for(const x of[407,668])arrow(seg([X+x*U,Y+462*U],[X+x*U,Y+375*U]),C.bad,9,1);ctx.restore();
 ctx.save();ctx.globalAlpha*=pr(t,3.7,.3)*(1-pr(t,4.3,.3));for(const x of[407,668])arrow(seg([X+x*U,Y+390*U],[X+x*U,Y+485*U]),C.ok,8,pr(t,3.7,.4));ctx.restore();
 rows(t,['啞鈴還沒動，肩膀就靠近耳朵','脖子和肩膀上緣容易搶著出力','先把脖子拉長、肩膀放鬆再推'])}
function m3(t){const w0=1-io(pr(t,3.1,.8));stageM(w0);mHead('3','前臂沒有垂直地面',t);const w=io(pr(t,.4,.8))*(1-io(pr(t,3.1,.8))),U=.72,X=W/2-534*U,Y=487,b=.46*w;
 ctx.save();ctx.beginPath();ctx.rect(0,470,W,420);ctx.arc(W/2,890,390,0,Math.PI);ctx.clip();fig(X,Y,U,GF);ctx.restore();
 for(const[ex,d]of[[274.5,-1],[788.5,1]]){const x=X+ex*U,y=Y+564*U,p=pr(t,.3,.5);ctx.save();ctx.setLineDash([12,13]);ln([[x,y],[x,y-260*eo(p)]],w>.4?C.mut:C.ok,5,.85*(p>0));ctx.restore();
  if(w>.05){ln([[x,y],[x+d*Math.sin(b)*235,y-Math.cos(b)*235]],C.bad,6,w);ctx.save();ctx.globalAlpha*=w;arrow(arcp(x,y,215,-Math.PI/2,-Math.PI/2+d*.36),C.bad,7,pr(t,.8,.6));ctx.restore()}
  ctx.fillStyle=w>.4?C.bad:C.ok;ctx.globalAlpha*=1;if(p>0)ctx.fill(ell(x,y,9,9))}
 mState(t);ctx.save();ctx.globalAlpha*=pr(t,3.8,.4);T('垂直',X+788.5*U+88,Y+490*U,40,{c:C.ok});ctx.restore();
 rows(t,['從正面看，手腕不在手肘正上方','前臂歪了，手肘和肩膀要多出力穩住','手腕疊在手肘上方，前臂垂直地面'])}
function m4(t){const w0=1-io(pr(t,3.1,.8));stageM(w0);mHead('4','手腕往後折',t);const w=io(pr(t,.4,.8))*(1-io(pr(t,3.1,.8))),U=.62,X=170,Y=490,jx=X+612*U,jy=Y+560*U,b=.91*w;
 ctx.save();ctx.beginPath();ctx.rect(0,470,W,420);ctx.arc(W/2,890,390,0,Math.PI);ctx.clip();fig(X,Y,U);
 ctx.save();ctx.setLineDash([13,13]);ln([[jx,1270],[jx,510]],w>.5?C.mut:C.ok,5,.8);ctx.restore();ctx.restore();
 if(w>.05)ln([[jx,jy],[jx-Math.sin(b)*330,jy-Math.cos(b)*330]],C.bad,7,w);mState(t);
 ctx.save();ctx.globalAlpha*=w;arrow(arcp(jx,jy,295,-Math.PI/2,-Math.PI/2-.8),C.bad,8,pr(t,.7,.6));ctx.restore();
 ctx.save();ctx.globalAlpha*=pr(t,3.8,.4);T('一直線',jx+165,jy+190,40,{c:C.ok});ctx.restore();
 rows(t,['啞鈴跑到手腕的後方','重量沒有疊在前臂上，手腕要硬撐','手腕和前臂保持一直線'])}
const PL=[['退階','半跪姿地雷管推'],['標準','坐姿雙手推'],['進階 1','站姿雙手推'],['進階 2','站姿單手推']];
function ladder(T0){const i=cl(Math.floor(T0/3.5),0,3),f=T0-i*3.5,pos=i+(i<3?0:0);const x=j=>210+j*220,y=j=>1330-j*16;ln([[x(0),y(0)],[x(3),y(3)]],C.line,8);const cur=mix(Math.max(0,i-1),i,io(pr(f,0,.5)));ln([[x(0),y(0)],[x(cur),y(cur)]],C.acc,8);PL.forEach((p,j)=>{const on=j==i,r=on?mix(15,24,back(pr(f,.1,.5))):15;ctx.fillStyle=j<=i?C.acc:'#FFFDF9';ctx.fill(ell(x(j),y(j),r,r));ctx.strokeStyle=j<=i?C.acc:C.rose;ctx.lineWidth=4;ctx.stroke(ell(x(j),y(j),r,r));T(p[0],x(j),y(j)+54,on?36:32,{c:on?C.acc:C.mut})})}
function pHead(i,t){rise(pr(t,.05,.4),()=>{const p=PL[i];T(p[0],W/2,345,38,{c:i==0?C.ok:C.acc,ls:4});T(p[1],W/2,420,74,{f:SERIF,w:600})})}
const stP=c=>{ctx.save();ctx.filter='blur(2px)';ctx.globalAlpha*=.75;ctx.fillStyle=c;ctx.fill(ell(W/2,880,385,385));ctx.restore()};
function p1(t){stP('#E6EEE8');pHead(0,t);fig(33,560,.72,[480,972,470]);
 two('槓子走斜線，不用直直推過頭','沒有器材，就用較輕的啞鈴坐著推',t,.4,1.1)}
function p2(t){stP('#F3E3DC');pHead(1,t);fig(W/2-534*.53,528,.53,GF);two('有椅背支撐','先把每一下做得一樣穩',t,.4,1.1)}
function p3(t){stP('#F6DFE0');pHead(2,t);fig(W/2-534*.54,505,.54,GT);two('少了椅背，更需要全身穩定','重量先減一點，腰一樣不後拱',t,.4,1.1)}
function p4(t){stP('#F2D9DC');pHead(3,t);fig(W/2-534*.54,505,.54,GT);two('一次一手，身體不歪向一邊','兩邊次數一樣，左右都練到',t,.4,1.1)}
function sEnd(t){ctx.save();ctx.globalAlpha*=.8;stage('#F6DFE0');ctx.restore();rise(pr(t,.05,.5),()=>{T('動作做穩了',W/2,285,84,{f:SERIF,w:600,ls:4});T('再加重量',W/2,400,84,{f:SERIF,w:600,ls:4,c:C.acc})});
 fig(W/2-534*.53,558,.53,GF);
 rise(pr(t,.4,.4),()=>{ctx.fillStyle='#FFFDF9';ctx.fill(rr(110,1305,860,138,30));ctx.strokeStyle=C.rose;ctx.lineWidth=2.5;ctx.stroke(rr(110,1305,860,138,30));T('練習時如果疼痛、手麻或無力，先停下來',W/2,1348,38);T('找醫師或治療師評估',W/2,1402,38,{c:C.acc})});
 rise(pr(t,.7,.4),()=>{T('Rou Wellness',W/2,1502,62,{f:SCRIPT,st:'italic',c:C.acc});T('柔柔老師',W/2,1562,34,{c:C.mut})});
 rise(pr(t,.9,.4),()=>T('一般運動資訊，不能取代醫療診斷或治療',W/2,1622,28,{c:C.mut,w:400}))}
const SC=[[0,4,sTitle],[4,8.5,s1],[8.5,13,s2],[13,17.5,s3],[17.5,22,s4],[22,27,t=>m1(t*1.2)],[27,32,t=>m2(t*1.2)],[32,37,t=>m3(t*1.2)],[37,42,t=>m4(t*1.2)],[42,45.5,p1],[45.5,49,p2],[49,52.5,p3],[52.5,56,p4],[56,60,sEnd]];
const big=[4,22,42,56];
function frame(t){ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.drawImage(paper,0,0);
 blob(140+40*Math.sin(t*.25),330+30*Math.cos(t*.2),420,'#F3D3D6',.42);blob(960+40*Math.cos(t*.22),1560+40*Math.sin(t*.18),480,'#F0DFC8',.6);blob(80+30*Math.cos(t*.2),1750,380,'#D9E2EA',.5);
 const i=SC.findIndex(s=>t<s[1]),s=SC[i<0?SC.length-1:i];
 const inn=s[0]==0?1:io((t-s[0])/.28),out=s[1]==60?1:io((s[1]-t)/.2);ctx.save();ctx.globalAlpha=Math.min(inn,out);
 // group alpha via offscreen
 const main=ctx.globalAlpha;ctx.globalAlpha=1;if(main<1)grp(()=>s[2](t-s[0]),main);else s[2](t-s[0]);ctx.restore();
 if(t>=42&&t<56){ctx.save();ctx.globalAlpha=Math.min(1,pr(t,42.1,.3),pr(56-t,0,.2));ladder(t-42);ctx.restore()}
 chips(t);
 for(const b of big){const u=(t-b+.6)/1.2;if(u>0&&u<1){const v=2*u-1,x=1750*Math.sign(v)*Math.pow(Math.abs(v),2.4);ctx.save();for(const[c,o,a]of[[C.tint,-190,1],[C.rose,0,1]]){ctx.fillStyle=c;const p=new Path2D(),l=x+o-150,r=x+o+1080+150;p.moveTo(l+70,-10);p.bezierCurveTo(l-60,500,l+150,1200,l,1930);p.lineTo(r,1930);p.bezierCurveTo(r+130,1300,r-90,600,r+60,-10);p.closePath();ctx.fill(p)}
   const lab={4:'正確動作',22:'常見錯誤',42:'退階・進階',56:'最後記住'}[b];if(lab)T(lab,x+W/2,930,110,{f:SERIF,w:600,c:C.acc,ls:8});ctx.restore()}}
}
const off=document.createElement('canvas');off.width=W;off.height=H;const octx=off.getContext('2d');
function grp(fn,a){const keep=document.createElement('canvas');keep.width=W;keep.height=H;const kc=keep.getContext('2d');kc.drawImage(cv,0,0);fn();ctx.setTransform(1,0,0,1,0,0);octx.clearRect(0,0,W,H);octx.drawImage(cv,0,0);ctx.globalAlpha=1;ctx.drawImage(keep,0,0);ctx.globalAlpha=a;ctx.drawImage(off,0,0);ctx.globalAlpha=1}
window.draw=async(i,src)=>{const im=new Image();im.src=src;await im.decode();FIG=im;frame(i/30)};
window.ready=(async()=>{const tx=frame.toString()+[sTitle,s1,s2,s3,s4,m1,m2,m3,m4,p1,p2,p3,p4,sEnd,rows,mHead,ladder,breath].map(String).join('')+JSON.stringify(PL)+JSON.stringify(CH)+'最後記住60秒看懂錯誤1234';for(const f of[`400 40px ${SANS}`,`500 40px ${SANS}`,`600 40px ${SERIF}`,`italic 500 40px ${SCRIPT}`])await document.fonts.load(f,tx);await document.fonts.ready;frame(0)})();
