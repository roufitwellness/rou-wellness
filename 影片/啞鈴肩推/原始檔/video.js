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
function view(cx,cy,U,fn){ctx.save();ctx.translate(cx,cy);ctx.scale(U,U);fn();ctx.restore()}
function stamps(pts,rs,add=0,dx=0,dy=0,k=1){const p=new Path2D();for(let i=0;i<pts.length-1;i++)for(let j=0;j<=26;j++){const t=j/26,x=mix(pts[i][0],pts[i+1][0],t)+dx,y=mix(pts[i][1],pts[i+1][1],t)+dy,r=mix(rs[i],rs[i+1],t)*k+add;p.moveTo(x+r,y);p.arc(x,y,r,0,7)}return p}
function tube(pts,rs,col,lt){ctx.fillStyle=C.out;ctx.fill(stamps(pts,rs,OW));const b=stamps(pts,rs);ctx.fillStyle=col;ctx.fill(b);ctx.save();ctx.clip(b);ctx.filter='blur(5px)';ctx.fillStyle=lt;ctx.fill(stamps(pts,rs,0,-.05,-.03,.68));ctx.restore()}
function shp(p,col,lt,o=1){ctx.lineJoin='round';if(o){ctx.strokeStyle=C.out;ctx.lineWidth=OW*2;ctx.stroke(p)}ctx.fillStyle=col;ctx.fill(p);if(lt){ctx.save();ctx.clip(p);ctx.filter='blur(12px)';ctx.translate(-.06,-.04);ctx.scale(.93,.96);ctx.fillStyle=lt;ctx.fill(p);ctx.restore()}}
function smooth(pts,rs,n=10){const P=[],R=[],g=i=>pts[cl(i,0,pts.length-1)];for(let i=0;i<pts.length-1;i++)for(let j=0;j<n;j++){const t=j/n,a=g(i-1),b=g(i),c=g(i+1),d=g(i+2),f=k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t);P.push([f(0),f(1)]);R.push(mix(rs[i],rs[i+1],io(t)))}P.push(pts.at(-1));R.push(rs.at(-1));return[P,R]}
function ln(pts,col,w,a=1){ctx.save();ctx.globalAlpha*=a;ctx.strokeStyle=col;ctx.lineWidth=w;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();ctx.restore()}
function crv(a,b,c,col,w){ctx.strokeStyle=col;ctx.lineWidth=w;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(...a);ctx.quadraticCurveTo(...b,...c);ctx.stroke()}
const rr=(x,y,w,h,r)=>{const p=new Path2D();p.roundRect(x,y,w,h,r);return p};
const ell=(x,y,a,b,r=0)=>{const p=new Path2D();p.ellipse(x,y,a,b,r,0,7);return p};
function shadow(x,y,a,b=.16){ctx.fillStyle='rgba(120,110,95,.22)';ctx.fill(ell(x,y,a,b))}
// ---------- 3D arm: k 0=bottom 1=top ; phi = forward angle
const LU=1.22,LF=1.02;
function arm(k,phi=.55){const th=mix(.82,3.0,k),el=[Math.sin(th)*Math.cos(phi)*LU,Math.cos(th)*LU,Math.sin(th)*Math.sin(phi)*LU];const inn=mix(.02,-.03,k),fw=mix(0,-.12,k);
 const d=[inn,-1,fw],m=Math.hypot(...d);return{e:el,w:[el[0]+d[0]/m*LF,el[1]+d[1]/m*LF,el[2]+d[2]/m*LF]}}
// ---------- dumbbells
function dbFront(x,y,rot=0,s=1){ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.scale(s,s);shp(rr(-.36,-.05,.72,.1,.04),'#CFC4BC','#EFE8E2');for(const q of[-1,1]){shp(rr(q*.4-.13,-.25,.26,.5,.08),C.db,C.dbL);shp(rr(q*.57-.05,-.17,.1,.34,.04),C.dbD)}ctx.restore()}
function dbEnd(x,y,s=1){shp(ell(x,y,.27*s,.27*s),C.db,C.dbL);shp(ell(x,y,.15*s,.15*s),C.dbD);ctx.fillStyle='#E9DAD5';ctx.fill(ell(x,y,.05*s,.05*s))}
function fist(x,y,m=1){ctx.save();ctx.translate(x,y);ctx.scale(m,1);shp(rr(-.145,-.12,.29,.25,.09),C.skin,C.skinL);for(const i of[-.07,0,.07])ln([[i,-.08],[i,.03]],C.out,.014,.55);crv([-.13,.05],[0,.12],[.08,.04],C.out,.018);ctx.restore()}
// ---------- head
function headFront(y,blink,sway=0){ctx.save();ctx.translate(0,y);
 // ponytail
 const pt=new Path2D();pt.moveTo(.1,-.45);pt.bezierCurveTo(.75,-.7,.78+sway,.1,.62+sway,.62);pt.bezierCurveTo(.6+sway,.3,.42,.2,.3,-.1);pt.closePath();shp(pt,C.hair,C.hairL);
 shp(ell(0,-.08,.47,.52),C.hair,null);
 for(const q of[-1,1])shp(ell(q*.42,.06,.07,.1),C.skin,C.skinL);
 const f=new Path2D();f.moveTo(-.41,-.1);f.bezierCurveTo(-.43,.25,-.2,.48,0,.49);f.bezierCurveTo(.2,.48,.43,.25,.41,-.1);f.bezierCurveTo(.38,-.5,-.38,-.5,-.41,-.1);shp(f,C.skin,C.skinL);
 ctx.fillStyle='rgba(233,140,130,.3)';ctx.save();ctx.filter='blur(4px)';ctx.fill(ell(-.24,.2,.1,.065));ctx.fill(ell(.24,.2,.1,.065));ctx.restore();
 for(const q of[-1,1]){if(blink)crv([q*.17-.05,.07],[q*.17,.1],[q*.17+.05,.07],C.hair,.022);else{ctx.fillStyle=C.hair;ctx.fill(ell(q*.17,.06,.036,.052));ctx.fillStyle='#fff';ctx.fill(ell(q*.17+.012,.042,.012,.014))}crv([q*.17-.06,-.06],[q*.17,-.095],[q*.17+.06,-.06],C.hair,.018)}
 crv([-.012,.17],[.012,.2],[.022,.17],C.out,.014);crv([-.075,.3],[0,.355],[.075,.3],'#B4605C',.022);
 // bangs
 const b=new Path2D();b.moveTo(-.46,.02);b.bezierCurveTo(-.52,-.62,.52,-.62,.46,.02);b.bezierCurveTo(.42,-.1,.38,-.18,.33,-.24);b.quadraticCurveTo(.24,-.1,.12,-.09);b.quadraticCurveTo(.12,-.16,.09,-.2);b.quadraticCurveTo(-.02,-.07,-.17,-.09);b.quadraticCurveTo(-.17,-.16,-.19,-.2);b.quadraticCurveTo(-.3,-.12,-.36,-.12);b.quadraticCurveTo(-.42,-.08,-.46,.02);shp(b,C.hair,C.hairL);
 crv([-.2,-.42],[-.28,-.32],[-.28,-.2],C.out,.012);crv([.12,-.44],[.22,-.34],[.23,-.2],C.out,.012);ctx.restore()}
function headSide(x,y,tilt=0,blink=0){ctx.save();ctx.translate(x,y);ctx.rotate(tilt);
 const pt=new Path2D();pt.moveTo(-.3,-.38);pt.bezierCurveTo(-.95,-.6,-.98,.2,-.74,.85);pt.bezierCurveTo(-.7,.5,-.5,.2,-.36,-.05);pt.closePath();shp(pt,C.hair,C.hairL);
 const f=new Path2D();f.moveTo(-.3,.1);f.bezierCurveTo(-.3,-.5,.34,-.55,.38,-.12);f.quadraticCurveTo(.39,-.02,.4,.03);f.quadraticCurveTo(.47,.11,.47,.14);f.quadraticCurveTo(.44,.18,.4,.18);f.quadraticCurveTo(.43,.25,.39,.29);f.quadraticCurveTo(.4,.36,.35,.41);f.bezierCurveTo(.24,.48,.06,.42,-.06,.3);f.closePath();shp(f,C.skin,C.skinL);
 ctx.fillStyle='rgba(233,140,130,.3)';ctx.save();ctx.filter='blur(4px)';ctx.fill(ell(.2,.2,.09,.065));ctx.restore();
 if(blink)crv([.24,.06],[.28,.09],[.32,.06],C.hair,.022);else{ctx.fillStyle=C.hair;ctx.fill(ell(.28,.05,.028,.052))}crv([.22,-.07],[.28,-.1],[.34,-.06],C.hair,.018);crv([.32,.29],[.36,.3],[.39,.285],'#B4605C',.02);
 const h=new Path2D();h.moveTo(.4,-.06);h.bezierCurveTo(.5,-.62,-.4,-.72,-.47,-.1);h.bezierCurveTo(-.48,.12,-.32,.28,-.16,.26);h.quadraticCurveTo(-.04,.18,-.02,0);h.quadraticCurveTo(.06,-.02,.14,-.12);h.quadraticCurveTo(.2,-.06,.24,-.05);h.quadraticCurveTo(.26,-.12,.27,-.16);h.quadraticCurveTo(.34,-.1,.4,-.06);shp(h,C.hair,C.hairL);
 shp(ell(-.06,.08,.065,.1),C.skin,C.skinL);ctx.restore()}
// ---------- front figure. origin = shoulder line centre
function front(o){const{k=0,k2=o.k,stand=0,shrug=0,blink=0,bench=0,hangR=0,glow=0,sway=0}=o;const g=stand?6.0:4.62;
 shadow(0,g,stand?1.5:1.9);
 if(bench){for(const q of[-1,1])shp(rr(q*.62-.06,2.7,.12,1.85,.04),C.wood,C.woodL);shp(rr(-.82,-.1,1.64,2.7,.2),C.wood,C.woodL);shp(rr(-.98,2.42,1.96,.36,.14),C.wood,C.woodL)}
 const legs=()=>{for(const q of[-1,1]){const p=stand?[[q*.34,2.2],[q*.4,4.0],[q*.44,5.6]]:[[q*.36,2.25],[q*.7,2.78],[q*.76,4.25]],an=p[2];
  const ft=new Path2D(),x=an[0],y=an[1];ft.moveTo(x-.12,y);ft.quadraticCurveTo(x-.2+q*.06,y+.36,x+q*.08,y+.38);ft.quadraticCurveTo(x+.24+q*.06,y+.36,x+.12,y);ft.closePath();
  tube([[x,y-.1],[x,y+.12]],[.11,.11],C.skin,C.skinL);shp(ft,C.skin,C.skinL);for(const i of[-.06,.01,.08])ln([[x+q*.06+i,y+.28],[x+q*.06+i,y+.34]],C.out,.012,.6);
  tube(p,stand?[.36,.25,.15]:[.36,.35,.18],C.leg,C.legL)}};
 if(stand)legs();
 const sL=-(shrug*.34),lift=j=>sL-.1*j;
 // neck
 tube([[0,-.62],[0,-.1]],[.165,.18],C.skin,C.skinL);
 const y1=lift(k),y2=lift(k2);const t=new Path2D();t.moveTo(0,-.38+sL*.55);t.lineTo(.17,-.4+sL*.6);t.quadraticCurveTo(.26,-.24+y1*.7,.66,-.19+y1);t.quadraticCurveTo(.86,-.1+y1,.74,.32);t.bezierCurveTo(.68,.75,.56,1.1,.5,1.42);t.bezierCurveTo(.5,1.7,.72,1.95,.71,2.3);t.quadraticCurveTo(.6,2.62,0,2.62);t.quadraticCurveTo(-.6,2.62,-.71,2.3);t.bezierCurveTo(-.72,1.95,-.5,1.7,-.5,1.42);t.bezierCurveTo(-.56,1.1,-.68,.75,-.74,.32);t.quadraticCurveTo(-.86,-.1+y2,-.66,-.19+y2);t.quadraticCurveTo(-.26,-.24+y2*.7,-.17,-.4+sL*.6);t.closePath();
 shp(t,C.skin,C.skinL);ctx.save();ctx.clip(t);
 const b=new Path2D();b.moveTo(-.5,-.4+y2);b.lineTo(-.36,-.4+y2);b.bezierCurveTo(-.34,.3,-.2,.42,0,.42);b.bezierCurveTo(.2,.42,.34,.3,.36,-.4+y1);b.lineTo(.5,-.4+y1);b.quadraticCurveTo(.52,.2,.8,.4);b.lineTo(.8,1.02);b.quadraticCurveTo(0,1.12,-.8,1.02);b.lineTo(-.8,.4);b.quadraticCurveTo(-.52,.2,-.5,-.4+y2);shp(b,C.bra,C.braL);crv([-.7,.93],[0,1.03],[.7,.93],C.out,.012);
 const l=new Path2D();l.moveTo(-.9,1.62);l.quadraticCurveTo(0,1.74,.9,1.62);l.lineTo(.9,2.8);l.lineTo(-.9,2.8);l.closePath();shp(l,C.leg,C.legL);crv([-.8,1.82],[0,1.94],[.8,1.82],C.out,.012);ctx.restore();
 crv([0,1.36],[.015,1.4],[0,1.44],C.out,.016);crv([-.28,-.12+sL*.8],[-.14,-.06+sL*.8],[-.06,-.05+sL*.6],C.out,.013);crv([.28,-.12+sL*.8],[.14,-.06+sL*.8],[.06,-.05+sL*.6],C.out,.013);
 if(!stand)legs();else{ctx.save();ctx.filter='blur(3px)';ctx.fillStyle=C.legL;for(const q of[-1,1])ctx.fill(stamps([[q*.345,2.3],[q*.37,3.0]],[.27,.235]));ctx.restore();crv([0,2.42],[0,2.5],[0,2.6],C.out,.02)}
 headFront(-1.03,blink,sway);
 const A=(q,j)=>{const a=arm(j,o.phi??.55),s=[q*.7,.03+lift(j)],e=[s[0]+q*a.e[0],s[1]+a.e[1]],w=[s[0]+q*a.w[0],s[1]+a.w[1]];tube([s,e,w],[.2,.145,.1],C.skin,C.skinL);
  if(glow){ctx.save();ctx.clip(stamps([s,e],[.2,.145]));ctx.filter='blur(7px)';ctx.globalAlpha*=glow*.75;ctx.fillStyle='#E0696F';ctx.fill(stamps([s,mp(s,e,.42)],[.17,.1]));ctx.restore()}
  dbFront(w[0],w[1]-.13);fist(w[0],w[1]-.12,q);return w};
 const w1=A(1,k);let w2;if(hangR){const s=[-.7,.03+lift(0)*.5],e=[-1.12,1.05],w=[-.66,1.78];tube([s,e,w],[.2,.145,.1],C.skin,C.skinL);shp(ell(-.63,1.83,.14,.11,.5),C.skin,C.skinL)}else w2=A(-1,k2);return{w1,w2}}
// ---------- side figure, facing right
function side(o){const{k=0,arch=0,pose='seat',blink=0,bench=1,hand=null,noArm=0}=o;const gy=pose=='seat'?4.45:4.12;const px=arch*.2;
 shadow(pose=='seat'?.8:.5,gy,pose=='seat'?2.1:2.1);
 if(pose=='seat'&&bench){shp(rr(-.62,2.9,.13,1.55,.04),C.wood,C.woodL);shp(rr(1.02,2.9,.13,1.55,.04),C.wood,C.woodL);shp(rr(-.86,.05,.3,2.72,.13),C.wood,C.woodL);shp(rr(-.86,2.64,2.2,.32,.14),C.wood,C.woodL)}
 const foot=(x,y,r=0)=>{ctx.save();ctx.translate(x,y);ctx.rotate(r);const f=new Path2D();f.moveTo(-.13,-.2);f.quadraticCurveTo(-.22,.16,-.08,.18);f.lineTo(.5,.18);f.quadraticCurveTo(.58,.1,.44,.04);f.quadraticCurveTo(.2,-.02,.12,-.2);f.closePath();shp(f,C.skin,C.skinL);ln([[.42,.1],[.5,.11]],C.out,.012);ctx.restore()};
 if(pose=='kneel'){foot(-1.5,3.92,0.35);tube([[0,2.2],[-.12,3.8],[-1.45,3.85]],[.38,.25,.14],C.leg,'#7F94AB')}
 const neck=[.02-arch*.12,-.2],P=[[px,2.2],[.03+arch*.36,1.42],[.04+arch*.3,.78],[-.02-arch*.02,.2],neck],R=[.42,.33,.38,.31,.17];const[sp,sr]=smooth(P,R);
 tube([neck,[neck[0]+.05-arch*.05,-.62]],[.17,.16],C.skin,C.skinL);
 ctx.fillStyle=C.out;ctx.fill(stamps(sp,sr,OW));const body=stamps(sp,sr);ctx.fillStyle=C.skin;ctx.fill(body);ctx.save();ctx.clip(body);ctx.save();ctx.filter='blur(6px)';ctx.fillStyle=C.skinL;ctx.fill(stamps(sp,sr,0,.03,0,.65));ctx.restore();
 const cx=P[2][0];const b=new Path2D();b.moveTo(-1,.3);b.quadraticCurveTo(-.2,.3,-.14,-.03);b.lineTo(.04,-.03);b.quadraticCurveTo(.1,.25,1.2,.28);b.lineTo(1.2,1.06);b.lineTo(-1,1.0);b.closePath();shp(b,C.bra,C.braL);
 const lg=new Path2D();lg.moveTo(-1.2,1.68);lg.lineTo(1.4,1.62);lg.lineTo(1.4,3);lg.lineTo(-1.2,3);lg.closePath();shp(lg,C.leg,C.legL);ln([[-1.2,1.9],[1.4,1.84]],C.out,.012);ctx.restore();
 if(pose=='seat'){foot(1.72,4.22);tube([[px,2.22],[1.68,2.3],[1.68,4.02]],[.41,.29,.15],C.leg,C.legL)}
 if(pose=='kneel'){foot(1.6,3.9);tube([[0,2.2],[1.58,2.3],[1.58,3.7]],[.4,.28,.15],C.leg,C.legL)}
 headSide(neck[0]+.12-arch*.08,-1.0,-arch*.12,blink);
 const s=[P[3][0],.06-.1*k];if(hand){const d=[hand[0]-s[0],hand[1]-s[1]],L=Math.min(Math.hypot(...d),LU+LF-.02),b=Math.atan2(d[1],d[0]),c=Math.acos(cl((LU*LU+L*L-LF*LF)/(2*LU*L),-1,1)),e=[s[0]+Math.cos(b+c)*LU,s[1]+Math.sin(b+c)*LU];tube([s,e,hand],[.2,.145,.1],C.skin,C.skinL);shp(ell(hand[0],hand[1],.15,.14),C.skin,C.skinL);return{s,e,w:hand}}
 const a=arm(k),e=[s[0]+a.e[2]-arch*k*.05,s[1]+a.e[1]],w=[s[0]+a.w[2]-arch*k*.16,s[1]+a.w[1]];tube([s,e,w],[.2,.145,.1],C.skin,C.skinL);fist(w[0],w[1]-.1);dbEnd(w[0],w[1]-.13);return{s,e,w}}
// ---------- text
function T(s,x,y,sz,o={}){ctx.save();ctx.globalAlpha*=o.a??1;ctx.font=`${o.st||''} ${o.w||500} ${sz}px ${o.f||SANS}`;ctx.fillStyle=o.c||C.ink;ctx.textAlign=o.al||'center';ctx.textBaseline='middle';ctx.letterSpacing=(o.ls||0)+'px';ctx.fillText(s,x+(o.al=='left'?0:(o.ls||0)/2),y);const w=ctx.measureText(s).width;ctx.restore();return w}
function rise(p,fn,d=36){if(p<=0)return;ctx.save();ctx.globalAlpha*=eo(p);ctx.translate(0,(1-eo(p))*d);fn();ctx.restore()}
function pill(x,y,w,h,col,stroke){ctx.fillStyle=col;ctx.fill(rr(x,y,w,h,h/2));if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2.5;ctx.stroke(rr(x,y,w,h,h/2))}}
function mark(x,y,r,ok,p){if(p<=0)return;ctx.save();ctx.translate(x,y);const s=back(p);ctx.scale(s,s);ctx.fillStyle=ok?C.ok:C.bad;ctx.fill(ell(0,0,r,r));const q=pr(p,.35,.65);ctx.strokeStyle='#fff';ctx.lineWidth=r*.2;ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash([r*2,r*4]);ctx.lineDashOffset=r*2*(1-q);ctx.beginPath();if(ok){ctx.moveTo(-r*.42,0);ctx.lineTo(-r*.1,r*.34);ctx.lineTo(r*.45,-r*.32)}else{ctx.moveTo(-r*.34,-r*.34);ctx.lineTo(r*.34,r*.34);ctx.moveTo(r*.34,-r*.34);ctx.lineTo(-r*.34,r*.34)}ctx.stroke();ctx.restore()}
function arrow(pts,col,w,p){if(p<=0)return;const n=pts.length-1,m=Math.max(1,Math.round(n*p)),q=pts.slice(0,m+1);ln(q,col,w);const a=q[m],b=q[Math.max(0,m-2)],an=Math.atan2(a[1]-b[1],a[0]-b[0]),h=w*3;ln([[a[0]-Math.cos(an-.6)*h,a[1]-Math.sin(an-.6)*h],a,[a[0]-Math.cos(an+.6)*h,a[1]-Math.sin(an+.6)*h]],col,w)}
const seg=(a,b,n=20)=>Array.from({length:n+1},(_,i)=>mp(a,b,i/n));
const arcp=(x,y,r,a,b,n=24)=>Array.from({length:n+1},(_,i)=>{const t=mix(a,b,i/n);return[x+Math.cos(t)*r,y+Math.sin(t)*r]});
// ---------- common chrome
const CH=[['正確動作',4,22],['常見錯誤',22,40],['退階・進階',40,54]];
function chips(t){const a=pr(t,3.9,.5)*(1-pr(t,53.7,.4));if(a<=0)return;ctx.save();ctx.globalAlpha=a;const w=270,g=18,x0=(W-3*w-2*g)/2;CH.forEach((c,i)=>{const on=t>=c[1]&&t<c[2],x=x0+i*(w+g);pill(x,200,w,66,on?C.acc:'#FFFDF9',on?C.acc:C.line);T(c[0],x+w/2,234,32,{c:on?'#fff':C.mut,w:500});const p=cl((t-c[1])/(c[2]-c[1]));ctx.fillStyle=C.line;ctx.fill(rr(x+20,282,w-40,6,3));if(p>0){ctx.fillStyle=C.acc;ctx.fill(rr(x+20,282,Math.max(6,(w-40)*p),6,3))}});ctx.restore()}
function stage(col='#F3E3DC'){ctx.save();ctx.filter='blur(2px)';ctx.globalAlpha*=.75;ctx.fillStyle=col;ctx.fill(ell(W/2,930,430,430));ctx.restore();ctx.save();ctx.globalAlpha*=.6;ctx.strokeStyle=C.rose;ctx.lineWidth=3;ctx.setLineDash([4,14]);ctx.lineCap='round';ctx.stroke(ell(W/2,930,462,462));ctx.restore()}
const blinkAt=t=>(t%3.1)>2.96;
function stepHead(n,title,t){rise(pr(t,.15,.5),()=>{ctx.font=`600 72px ${SERIF}`;const w=ctx.measureText(title).width,x=(W-w-100)/2;ctx.fillStyle=C.acc;ctx.fill(ell(x+38,390,40,40));T(n,x+38,392,46,{c:'#fff',f:SERIF,w:600});T(title,x+100,392,72,{f:SERIF,w:600,al:'left'})})}
function two(a,b,t,t1=.6,t2=1.4){rise(pr(t,t1,.5),()=>T(a,W/2,1455,46,{w:500}));rise(pr(t,t2,.5),()=>T(b,W/2,1532,46,{w:500,c:C.acc}))}
// ---------- scenes (t local)
const rep=(t,p=3)=>{const u=(t%p)/p;return u<.42?io(u/.42):u<.52?1:u<.95?1-io((u-.52)/.43):0};
function sTitle(t){stage('#F6DFE0');view(W/2,868,110,()=>front({k:rep(t+.1,2.9),bench:1,blink:blinkAt(t),glow:io(pr(t,.9,.7)),sway:Math.sin(t*2)*.03}));
 rise(pr(t,-.2,.5),()=>T('60 秒看懂',W/2,275,46,{c:C.acc,ls:8}));rise(pr(t,-.1,.5),()=>T('啞鈴肩推',W/2,390,132,{f:SERIF,w:600,ls:10}));
 ['正確動作','常見錯誤','退階・進階'].forEach((s,i)=>rise(pr(t,.9+i*.25,.45),()=>{const w=280,x=(W-3*w-40)/2+i*(w+20);pill(x,1435,w,76,'#FFFDF9',C.rose);T(s,x+w/2,1474,38,{c:C.acc})}))}
function s1(t){stage();stepHead('1','坐穩、準備',t);const k=0,U=122,X=480,Y=838;let r;view(X,Y,U,()=>{const y=mix(1.7,0,io(pr(t,.5,1.2)));r=side({k:0,blink:blinkAt(t),noArm:0})});
 const p1=pr(t,1,.5),p2=pr(t,1.7,.5),p3=pr(t,2.4,.5);
 const tag=(s,x,y,tx,ty,p,al)=>{if(p<=0)return;ctx.save();ctx.globalAlpha*=eo(p);ln([[x,y],mp([x,y],[tx,ty],eo(p))],C.acc,3);ctx.fillStyle=C.acc;ctx.fill(ell(x,y,9,9));ctx.font=`500 38px ${SANS}`;const w=ctx.measureText(s).width+48,bx=al=='r'?tx:tx-w;pill(bx,ty-34,w,68,'#FFFDF9',C.rose);T(s,bx+w/2,ty+2,38);ctx.restore()};
 tag('手腕打直',X+r.w[0]*U+6,Y+(r.w[1]+.12)*U,720,650,p2,'r');tag('背靠椅背',X-.5*U,Y+1.3*U,300,1130,p1,'l');tag('雙腳踩穩',X+1.85*U,Y+4.2*U,740,1250,p3,'r');
 two('背靠椅背，雙腳踩穩地板','啞鈴舉到肩膀高度，手腕打直',t,.6,1.7)}
function s2(t){stage();stepHead('2','手肘往前收一點',t);const m=io(pr(t,1.7,.9)),phi=mix(0,.55,m),U=185;
 view(W/2,1000,U,()=>{for(const q of[-1,1]){const d=[q*Math.cos(phi),-Math.sin(phi)],s=[q*.72,0],e=[s[0]+d[0]*1.15,s[1]+d[1]*1.15];
   // ghost side line
   ctx.save();ctx.setLineDash([.06,.09]);ln([[q*.75,0],[q*2.35,0]],C.bad,.03,.8);ctx.restore();
   if(m>.02){ctx.save();ctx.globalAlpha*=m;const pp=new Path2D();pp.moveTo(...s);pp.arc(s[0],s[1],1.5,q>0?0:Math.PI,q>0?-phi:Math.PI+phi,q>0);pp.closePath();ctx.fillStyle='rgba(47,111,94,.2)';ctx.fill(pp);ctx.restore()}
   tube([s,e],[.22,.17],C.skin,C.skinL);ctx.save();ctx.translate(...e);ctx.rotate(q>0?-phi:phi);ctx.translate(-e[0],-e[1]);dbFront(e[0],e[1],0,1.05);fist(e[0],e[1],q);ctx.restore()}
  const b=new Path2D();b.moveTo(-.78,-.2);b.bezierCurveTo(-.4,-.42,.4,-.42,.78,-.2);b.bezierCurveTo(.98,0,.9,.28,.6,.32);b.bezierCurveTo(.3,.4,-.3,.4,-.6,.32);b.bezierCurveTo(-.9,.28,-.98,0,-.78,-.2);shp(b,C.skin,C.skinL);
  ctx.save();ctx.clip(b);for(const q of[-1,1])shp(rr(q*.45-.09,-.6,.18,1.2,.02),C.bra,C.braL);ctx.restore();
  const pt=new Path2D();pt.moveTo(-.14,.3);pt.bezierCurveTo(-.32,.7,-.2,1.0,.02,1.2);pt.bezierCurveTo(.24,1,.3,.7,.14,.3);pt.closePath();shp(pt,C.hair,C.hairL);
  ctx.fillStyle=C.skin;shp(ell(0,-.44,.07,.08),C.skin,C.skinL);shp(ell(0,-.02,.41,.47),C.hair,C.hairL);crv([0,-.46],[.03,-.2],[0,.1],C.out,.014);crv([-.22,-.3],[-.3,0],[-.1,.3],C.out,.01);crv([.22,-.3],[.3,0],[.1,.3],C.out,.01);shp(ell(0,.34,.11,.06),C.acc)});
 rise(pr(t,.3,.4),()=>{pill(W/2-125,560,250,62,'#FFFDF9',C.rose);T('從頭頂往下看',W/2,592,34,{c:C.mut})});
 rise(pr(t,.5,.4),()=>{T('前方',W/2,700,36,{c:C.mut});arrow(seg([W/2,790],[W/2,735]),C.mut,5,1)});
 ctx.save();ctx.globalAlpha*=m;T('約 30 度',905,1062,42,{c:C.ok,w:500});T('約 30 度',175,1062,42,{c:C.ok,w:500});ctx.restore();ctx.save();ctx.globalAlpha*=(1-m)*pr(t,.6,.4);T('正側邊',905,1100,42,{c:C.bad});T('正側邊',175,1100,42,{c:C.bad});ctx.restore();
 mark(W/2,1270,46,m>.5,m>.5?pr(t,2.3,.5):pr(t,.8,.5));
 two('手肘不用硬開到正側邊','放在身體稍微前方，大約 30 度',t,.5,2)}
function breath(t,out,p){ctx.save();for(let i=0;i<3;i++){const u=(t*.55+i/3)%1,r=out?mix(60,170,u):mix(170,60,u);ctx.globalAlpha=.55*Math.sin(u*Math.PI)*p;ctx.strokeStyle=out?C.acc:C.leg;ctx.lineWidth=5;ctx.stroke(ell(150,590,r*.6,r*.6))}ctx.globalAlpha=eo(p);ctx.fillStyle=out?C.acc:C.leg;ctx.fill(ell(150,590,58,58));T(out?'吐氣':'吸氣',150,592,38,{c:'#fff'});ctx.restore()}
function s3(t){stage();stepHead('3','吐氣，往上推',t);const u=t%2.35,k=t<.7?0:io(pr(t,.7,1.7));const Y=862,U=110;view(W/2,Y,U,()=>front({k,bench:1,blink:blinkAt(t),glow:.35+.65*k,sway:0}));
 breath(t,1,pr(t,.4,.4));const p=pr(t,.8,1.3);for(const x of[230,850])arrow(seg([x,850],[x,650]),C.acc,8,p*(t>.8));
 two('推到手臂伸直，肋骨不往前頂','肩胛骨會自然跟著往上轉',t,.6,2)}
function s4(t){stage('#E9EDF1');stepHead('4','吸氣，慢慢放',t);const k=1-io(pr(t,.6,2.7)),Y=862,U=110;view(W/2,Y,U,()=>front({k,bench:1,blink:blinkAt(t),glow:.35+.4*k}));breath(t,0,pr(t,.4,.4));
 for(const x of[230,850])arrow(seg([x,690],[x,890]),C.leg,8,pr(t,.7,2.2)*(t>.7));
 const p=pr(t,2.4,.5);ctx.save();ctx.setLineDash([12,12]);ln([[W/2-360*eo(p),Y-50],[W/2+360*eo(p),Y-50]],C.ok,p>0?4:0.001,p);ctx.restore();ctx.save();ctx.globalAlpha*=p;T('肩膀高度',900,Y+82,36,{c:C.ok});ctx.restore();
 two('控制著回到肩膀高度','不要讓重量直接掉下來',t,.6,1.7)}
function rows(t,a){const y0=1318,L=['怎麼看','為什麼','怎麼改'],tt=[.5,1.5,3.1];a.forEach((s,i)=>rise(pr(t,tt[i],.45),()=>{const y=y0+i*92,ok=i==2;ctx.fillStyle=ok?C.okbg:'#FFFDF9';ctx.globalAlpha*=.96;ctx.fill(rr(100,y,880,80,24));if(ok){ctx.strokeStyle=C.ok;ctx.lineWidth=2.5;ctx.stroke(rr(100,y,880,80,24))}pill(118,y+13,136,54,ok?C.ok:i?C.mut:C.bad);T(L[i],186,y+42,33,{c:'#fff'});T(s,276,y+42,38,{al:'left'})}))}
function mHead(n,title,t){rise(pr(t,.1,.45),()=>{T('錯誤 '+n,W/2,345,36,{c:C.bad,ls:4});T(title,W/2,418,70,{f:SERIF,w:600})})}
function mState(t){const w=1-io(pr(t,3.1,.8));mark(870,590,52,w<.5,w<.5?pr(t,3.7,.5):pr(t,.5,.5));return w}
const stageM=w=>{ctx.save();ctx.filter='blur(2px)';ctx.globalAlpha*=.8;ctx.fillStyle=w>.5?'#F8E2D8':'#E4EEE6';ctx.fill(ell(W/2,890,390,390));ctx.restore()};
function m1(t){const w0=1-io(pr(t,3.1,.8));stageM(w0);mHead('1','腰往後拱',t);const k=t<3.1?mix(.0,1,io(pr(t,.3,1.4))):t<4?1-io(pr(t,3.1,.8)):io(pr(t,4,1.5));const w=w0*io(pr(t,.4,1.2)),U=101,X=440,Y=838;view(X,Y,U,()=>side({k,arch:w,blink:blinkAt(t)}));mState(t);
 ctx.save();ctx.globalAlpha*=w;const c=[X+.02*U,Y+1.45*U];ctx.save();ctx.globalAlpha*=.8+.2*Math.sin(t*6);ln(arcp(X-1.12*U,Y+1.42*U,1.06*U,-.6,.6),C.bad,9);ctx.restore();arrow(seg([X+.85*U,Y+.8*U],[X+1.5*U,Y+.65*U]),C.bad,8,1);T('肋骨往前頂',X+2.65*U+10,Y+.62*U,36,{c:C.bad});ctx.restore();
 rows(t,['腰越來越拱、肋骨往前頂','重量可能太重，身體在借腰的力','先減輕重量，吐氣時收回肋骨'])}
function m2(t){const w0=1-io(pr(t,3.1,.8));stageM(w0);mHead('2','還沒推就先聳肩',t);const k=t<4?0:io(pr(t,4.1,1.5)),w=w0*io(pr(t,.4,.8)),U=128,X=W/2,Y=900;
 ctx.save();ctx.beginPath();ctx.rect(0,470,W,420);ctx.arc(W/2,890,390,0,Math.PI);ctx.clip();view(X,Y,mix(U,104,io(pr(t,3.4,.8))),()=>front({k,shrug:w,bench:1,blink:blinkAt(t)}));ctx.restore();mState(t);
 ctx.save();ctx.globalAlpha*=w*(.65+.35*Math.sin(t*7));for(const q of[-1,1])arrow(seg([X+q*92,Y+35],[X+q*92,Y-95]),C.bad,9,1);ctx.restore();
 ctx.save();ctx.globalAlpha*=pr(t,3.7,.4)*(1-pr(t,4.15,.3));for(const q of[-1,1])arrow(seg([X+q*88,Y-40],[X+q*88,Y+30]),C.ok,8,pr(t,3.7,.5));ctx.restore();
 rows(t,['啞鈴還沒動，肩膀就靠近耳朵','脖子和肩膀上緣容易搶著出力','先把脖子拉長、肩膀放鬆再推'])}
function m3(t){const w0=1-io(pr(t,3.1,.8));stageM(w0);mHead('3','手腕往後折',t);const w=w0*io(pr(t,.4,.8)),b=mix(0,-1.02,w),U=250,X=560,Y=1010;
 ctx.save();ctx.beginPath();ctx.rect(0,470,W,420);ctx.arc(W/2,890,390,0,Math.PI);ctx.clip();view(X,Y,U,()=>{
  const hx=Math.sin(b),hy=-Math.cos(b),c=[hx*.42+.05*Math.cos(b),hy*.42];
  // far plate & handle
  shp(ell(c[0],c[1],.5,.5),C.db,C.dbL);shp(ell(c[0],c[1],.36,.36),'#C88791',null);
  // forearm
  const pm=new Path2D();pm.moveTo(-.17,.04);pm.bezierCurveTo(-.23,-.2,-.25,-.5,-.17,-.64);pm.bezierCurveTo(-.08,-.76,.2,-.74,.29,-.6);pm.bezierCurveTo(.38,-.46,.33,-.27,.2,-.26);pm.bezierCurveTo(.17,-.12,.17,-.05,.17,.04);pm.closePath();const fa=[[.06,1.7],[0,.75],[0,.02]],fr=[.36,.32,.175];
  ctx.fillStyle=C.out;ctx.fill(stamps(fa,fr,OW));ctx.save();ctx.rotate(b);ctx.strokeStyle=C.out;ctx.lineWidth=OW*2;ctx.stroke(pm);ctx.restore();
  ctx.fillStyle=C.skinL;ctx.fill(stamps(fa,fr));ctx.save();ctx.rotate(b);ctx.fill(pm);ctx.restore();
  ctx.save();ctx.clip(stamps(fa,fr));ctx.filter='blur(9px)';ln([[.46,1.7],[.33,.75],[.24,.2]],C.skin,.2);ctx.restore();
  ctx.save();ctx.rotate(b);
  shp(ell(.06,-.43,.115,.115),'#CFC4BC','#EFE8E2');crv([-.1,-.62],[.05,-.68],[.2,-.6],C.out,.014);
  const th=new Path2D();th.ellipse(.17,-.3,.15,.07,-.5,0,7);shp(th,C.skin,C.skinL);ctx.restore();
  // guide lines
  ctx.save();ctx.setLineDash([.05,.05]);ln([[0,1.05],[0,-1.5]],w>.5?C.mut:C.ok,.022,.85);ctx.restore();
  if(w>.05)ln([[0,0],[Math.sin(b)*1.25,-Math.cos(b)*1.25]],C.bad,.032,w)});ctx.restore();
 mState(t);ctx.save();ctx.globalAlpha*=w;arrow(arcp(X,Y,280,-Math.PI/2,-Math.PI/2-.98),C.bad,8,pr(t,.7,.6));ctx.restore();
 ctx.save();ctx.globalAlpha*=pr(t,3.8,.4);T('一直線',X+190,Y+110,40,{c:C.ok});ctx.restore();
 rows(t,['啞鈴跑到手腕的後方','重量沒有疊在前臂上，手腕要硬撐','手腕和前臂保持一直線'])}
const PL=[['退階','半跪姿斜推'],['標準','坐姿雙手推'],['進階 1','站姿雙手推'],['進階 2','站姿單手推']];
function ladder(T0){const i=cl(Math.floor(T0/3.5),0,3),f=T0-i*3.5,pos=i+(i<3?0:0);const x=j=>210+j*220,y=j=>1330-j*16;ln([[x(0),y(0)],[x(3),y(3)]],C.line,8);const cur=mix(Math.max(0,i-1),i,io(pr(f,0,.5)));ln([[x(0),y(0)],[x(cur),y(cur)]],C.acc,8);PL.forEach((p,j)=>{const on=j==i,r=on?mix(15,24,back(pr(f,.1,.5))):15;ctx.fillStyle=j<=i?C.acc:'#FFFDF9';ctx.fill(ell(x(j),y(j),r,r));ctx.strokeStyle=j<=i?C.acc:C.rose;ctx.lineWidth=4;ctx.stroke(ell(x(j),y(j),r,r));T(p[0],x(j),y(j)+54,on?36:32,{c:on?C.acc:C.mut})})}
function pHead(i,t){rise(pr(t,.05,.4),()=>{const p=PL[i];T(p[0],W/2,345,38,{c:i==0?C.ok:C.acc,ls:4});T(p[1],W/2,420,74,{f:SERIF,w:600})})}
const stP=c=>{ctx.save();ctx.filter='blur(2px)';ctx.globalAlpha*=.75;ctx.fillStyle=c;ctx.fill(ell(W/2,880,385,385));ctx.restore()};
function p1(t){stP('#E6EEE8');pHead(0,t);const k=rep(t,3),U=108,X=370,Y=830;const G=4.12,ax=5.3;const h0=[.62,-.12],R=Math.hypot(ax-h0[0],G-h0[1]),a0=Math.atan2(h0[1]-G,h0[0]-ax),a=mix(a0,a0+.3,k),h=[ax+Math.cos(a)*R,G+Math.sin(a)*R];
 view(X,Y,U,()=>{shadow(ax-.1,G+.03,.4,.09);const d=[Math.cos(a),Math.sin(a)];const tip=[h[0]+d[0]*.3,h[1]+d[1]*.3];ln([[ax,G-.05],tip],C.out,.15);ln([[ax,G-.05],tip],'#B9B2AC',.105);side({pose:'kneel',hand:h,blink:blinkAt(t),k:k*.6});const pq=[h[0]-d[0]*.42,h[1]-d[1]*.42];ctx.save();ctx.translate(...pq);ctx.rotate(a);shp(rr(-.09,-.36,.18,.72,.06),C.db,C.dbL);ctx.restore();shp(rr(ax-.22,G-.2,.44,.24,.06),C.dbD)});
 two('槓子走斜線，不用直直推過頭','先練習身體穩住、不後仰',t,.4,1.1)}
function p2(t){stP('#F3E3DC');pHead(1,t);view(W/2,832,92,()=>front({k:rep(t,3),bench:1,blink:blinkAt(t)}));two('有椅背支撐','先把每一下做得一樣穩',t,.4,1.1)}
function p3(t){stP('#F6DFE0');pHead(2,t);view(W/2,775,83,()=>front({k:rep(t,3),stand:1,blink:blinkAt(t)}));two('少了椅背，更需要全身穩定','重量先減一點，腰一樣不後拱',t,.4,1.1)}
function p4(t){stP('#F2D9DC');pHead(3,t);view(W/2,775,83,()=>front({k:rep(t,3),stand:1,hangR:1,blink:blinkAt(t)}));ctx.save();ctx.setLineDash([10,12]);ln([[W/2,520],[W/2,1240]],C.ok,3,.0);ctx.restore();two('一次一手，身體不歪向一邊','兩邊次數一樣，左右都練到',t,.4,1.1)}
function sEnd(t){ctx.save();ctx.globalAlpha*=.8;stage('#F6DFE0');ctx.restore();rise(pr(t,.05,.5),()=>{T('動作做穩了',W/2,285,84,{f:SERIF,w:600,ls:4});T('再加重量',W/2,400,84,{f:SERIF,w:600,ls:4,c:C.acc})});
 view(W/2,850,92,()=>front({k:rep(t+.2,3),bench:1,blink:blinkAt(t),sway:Math.sin(t*2)*.03}));
 rise(pr(t,.8,.5),()=>{ctx.fillStyle='#FFFDF9';ctx.fill(rr(110,1305,860,138,30));ctx.strokeStyle=C.rose;ctx.lineWidth=2.5;ctx.stroke(rr(110,1305,860,138,30));T('練習時如果疼痛、手麻或無力，先停下來',W/2,1348,38);T('找醫師或物理治療師評估',W/2,1402,38,{c:C.acc})});
 rise(pr(t,1.4,.5),()=>{T('Rou Wellness',W/2,1502,62,{f:SCRIPT,st:'italic',c:C.acc});T('柔柔老師　@rou_wellness',W/2,1562,34,{c:C.mut})});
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
window.ready=(async()=>{const tx=frame.toString()+[sTitle,s1,s2,s3,s4,m1,m2,m3,p1,p2,p3,p4,sEnd,rows,mHead,ladder,breath].map(String).join('')+JSON.stringify(PL)+JSON.stringify(CH)+'最後記住60秒看懂錯誤1234';for(const f of[`400 40px ${SANS}`,`500 40px ${SANS}`,`600 40px ${SERIF}`,`italic 500 40px ${SCRIPT}`])await document.fonts.load(f,tx);await document.fonts.ready;frame(0)})();
