// 飯後散步（一鏡到底）：場景是一條接起來的長圖，人物是可動部件，鏡頭跟著她走。
const W=1080,H=1920,DUR=47,cv=document.getElementById('c'),ctx=cv.getContext('2d');
const C={ink:'#5A3726',acc:'#C94F2B',cream:'#FFF8EC',mut:'#7A5542',wood:'#C98F55',woodD:'#9A6535'};
const cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,io=t=>{t=cl(t);return t*t*(3-2*t)},eo=t=>1-Math.pow(1-cl(t),3),pr=(t,a,d)=>cl((t-a)/d),back=t=>{t=cl(t);return 1+2.7*Math.pow(t-1,3)+1.7*Math.pow(t-1,2)},win=(t,a,b,i=.3,o=.3)=>Math.min(pr(t,a,i),pr(b-t,0,o)),S=Math.sin,TAU=Math.PI*2;
const rr=(x,y,w,h,r)=>{const p=new Path2D();p.roundRect(x,y,w,h,r);return p};
const IMG={},TEX={};let G=1505;
// ---------- 部件網格（WebGL）
const gc=document.createElement('canvas');gc.width=W;gc.height=H;const gl=gc.getContext('webgl2',{preserveDrawingBuffer:true,premultipliedAlpha:true,antialias:true});
const mk=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o};
const pg=gl.createProgram();gl.attachShader(pg,mk(gl.VERTEX_SHADER,'attribute vec4 p;varying vec2 v;void main(){v=p.zw;gl_Position=vec4(p.x/540.-1.,1.-p.y/960.,0,1);}'));gl.attachShader(pg,mk(gl.FRAGMENT_SHADER,'precision highp float;varying vec2 v;uniform sampler2D s;uniform vec3 c;void main(){vec4 q=texture2D(s,v,-.6);gl_FragColor=vec4(q.rgb*c,q.a);}'));gl.linkProgram(pg);gl.useProgram(pg);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());const ap=gl.getAttribLocation(pg,'p');gl.enableVertexAttribArray(ap);gl.vertexAttribPointer(ap,4,gl.FLOAT,false,0,0);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);const uc=gl.getUniformLocation(pg,'c');
const clear=()=>{gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)};
function mesh(n,v,tint=[1,1,1]){gl.bindTexture(gl.TEXTURE_2D,TEX[n]);gl.uniform3fv(uc,tint);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STREAM_DRAW);gl.drawArrays(gl.TRIANGLES,0,v.length/4)}
// 整片圖用格子變形：fn(圖片座標) → 畫面座標
function sheet(n,fn,nx=16,ny=24,tint){const w=IMG[n].width,h=IMG[n].height,P=[];for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){const u=i/nx,v=j/ny,q=fn(u*w,v*h);P.push([q[0],q[1],u,v])}const o=[];for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i;for(const k of[a,a+1,a+nx+1,a+1,a+nx+2,a+nx+1])o.push(...P[k])}mesh(n,o,tint)}
// 手腳：沿著骨頭彎的長條，ang(y) 是每個高度的角度（正＝往前）
function limb(n,cx,py,x,y,s,ang,tint){const w=IMG[n].width,h=IMG[n].height,N=70,row=[],d=h/N;const ks=Math.floor(py/d);let px=x,q=y;const at=(yy,X,Y)=>{const a=ang(yy),c=Math.cos(a),z=S(a);return[X-cx*s*c,Y+cx*s*z,X+(w-cx)*s*c,Y-(w-cx)*s*z,yy/h]};
 const a0=ang(py);for(let k=0;k<=ks;k++){const yy=k*d,e=(yy-py)*s;row.push(at(yy,x+S(a0)*e,y+Math.cos(a0)*e))}let yy=py;for(let k=ks+1;k<=N;k++){const ny=k*d,a=ang((yy+ny)/2);px+=S(a)*(ny-yy)*s;q+=Math.cos(a)*(ny-yy)*s;yy=ny;row.push(at(yy,px,q))}
 const o=[];for(let k=0;k<row.length-1;k++){const a=row[k],b=row[k+1];o.push(a[0],a[1],0,a[4],a[2],a[3],1,a[4],b[0],b[1],0,b[4],a[2],a[3],1,a[4],b[2],b[3],1,b[4],b[0],b[1],0,b[4])}mesh(n,o,tint)}
const bend=(a,b,y0,w)=>y=>mix(a,b,io((y-y0+w)/(2*w)));
// ---------- 走路
const SC=.51,LS=.377,AS=.352,L=348*LS,ANK=96*LS,STR=172,CYC=STR/.6;
function foot(u,amp){u=((u%1)+1)%1;let x,l=0,p;if(u<.6){const q=u/.6;x=mix(.5,-.5,q)*STR;p=q<.2?mix(.32,0,io(q/.2)):q>.62?mix(0,-.62,io((q-.62)/.38)):0}else{const q=(u-.6)/.4;x=mix(-.5,.5,q-S(TAU*q)/TAU*.55)*STR;l=30*S(Math.PI*q);p=q<.55?mix(-.62,.1,io(q/.55)):mix(.1,.32,io((q-.55)/.45))}p*=amp;return{x:x*amp,y:l*amp+(p<0?58*S(-p)*.95:30*S(p)),p}}
// o: 腳底中心 x、步伐相位 u、走路幅度 amp、骨盆往後 back、下降 drop、點頭 nod、手 arm
function girl(o){const{x,u,amp,t}=o,far=foot(u+.5,amp),near=foot(u,amp),y0=o.y??G,hipH=ANK+mix(260.5,250-6*Math.cos(2*TAU*(u-.05)),amp)-(o.drop||0),hx=x-(o.back||0),hy=y0-hipH,lean=(o.lean||0)+.025*amp;
 const leg=(f,dx,tint)=>{const ax=x+f.x+dx,ay=y0-ANK-f.y,X=hx+dx,dxx=ax-X,dy=ay-hy,D=Math.min(Math.hypot(dxx,dy),2*L-.3),b=Math.atan2(dxx,dy),k=Math.acos(D/(2*L)),a1=b+k,a2=b-k,kn=bend(a1,a2,388,90);limb('leg',124,40,X,hy,LS,y=>y<690?kn(y):mix(a2,f.p,io((y-725)/45)),tint)};
 const sw=S(TAU*u+.35),bx=(px,py)=>{const c=Math.cos(lean),s=S(lean),dx=(px-324)*SC,dy=(py-890)*SC;return[hx+dx*c-dy*s,hy+dx*s+dy*c]};
 const arm=(px,py,a,e,tint)=>{const q=bx(px,py);limb('arm',84,62,q[0],q[1],AS,bend(a+.02,a+e,290,80),tint)};
 const A=o.arm||0,aa=.46*amp;arm(452,632,aa*S(TAU*u)*1+.05+A,.12+.22*amp+A*.5,[.93,.91,.89]);leg(far,22,[.86,.84,.84]);leg(near,-20);
 const nod=(o.nod||0)+.022*amp*S(2*TAU*u+.6)+.012*S(t*1.7),hs=amp*7*S(2*TAU*u-1)+3*S(t*2.1),br=1+.004*S(t*2.4);
 const bl=(t%3.7<.13||(t%7.4>5.2&&t%7.4<5.32))&&!o.nb;
 sheet(bl?'body_blink':'body',(px,py)=>{const k=1-io((py-470)/110),a=nod*k,dx=px-324,dy=py-550,c=Math.cos(a),s=S(a);let X=324+dx*c-dy*s,Y=550+dx*s+dy*c;const h=io((py-330)/420)*io((Math.abs(dx)-120)/140);X+=(-hs*2.4-amp*10)*h;Y+=hs*.9*h*Math.sign(dx);return bx(X,890+(Y-890)*br)},18,28);
 arm(212,640,-aa*S(TAU*u)+.02+A,.14+.24*amp+A*.6)}
const shadow=(x,w,a=.26,y=G)=>{ctx.save();ctx.filter='blur(7px)';ctx.fillStyle=`rgba(110,60,30,${a})`;ctx.beginPath();ctx.ellipse(x,y+2,w,w*.13,0,0,7);ctx.fill();ctx.restore()};
const flush=()=>ctx.drawImage(gc,0,0);
// ---------- 時間表
const V=245,X0=905,WALK=[[9,30.6,1],[36.4,41.05,1.36]];
const dist=t=>{let d=0;for(const[a,b,sp]of WALK){const r=.55,T=cl(t,a,b)-a,D=b-a;const f=z=>z<r?z*z/(2*r):z<D-r?z-r/2:D-r-Math.pow(D-z,2)/(2*r);d+=f(T)*sp}return d*V};
const amp=t=>Math.max(...WALK.map(([a,b])=>Math.min(io((t-a+.12)/.5),io((b+.1-t)/.5))));
const gx=t=>mix(mix(430,390,io((t-9)/3)),mix(270,540,io((t-36.4)/4.2)),io((t-28.6)/2));
// ---------- 文字：一個字一個字跳出來，米白描邊，不用底框
function kin(s,x,y,sz,t,a,b,c=C.ink,st=.045){const o=pr(b-t,0,.28);if(t<a||o<=0)return;ctx.save();ctx.font=`${sz}px "Huninn"`;ctx.textBaseline='middle';ctx.lineJoin='round';ctx.textAlign='center';const ws=[...s].map(q=>ctx.measureText(q).width),tw=ws.reduce((p,q)=>p+q,0);let X=x-tw/2;const L=[];[...s].forEach((q,i)=>{const p=pr(t,a+i*st,.32);if(p>0)L.push([q,X+ws[i]/2,p]);X+=ws[i]});
 for(const pass of[0,1])for(const[q,qx,p]of L){ctx.save();ctx.globalAlpha=Math.min(1,p*2.5)*o;ctx.translate(qx,y+(1-eo(p))*30-(1-o)*16);const k=mix(.5,1,back(p));ctx.scale(k,k);if(!pass){ctx.lineWidth=sz*.27;ctx.strokeStyle=C.cream;ctx.strokeText(q,0,0)}else{ctx.lineWidth=sz*.028;ctx.fillStyle=ctx.strokeStyle=c;ctx.fillText(q,0,0);ctx.strokeText(q,0,0)}ctx.restore()}ctx.restore()}
function txt(s,x,y,sz,c=C.ink,al='center',a=1,ol=.24){ctx.save();ctx.globalAlpha*=a;ctx.font=`${sz}px "Huninn"`;ctx.textBaseline='middle';ctx.textAlign=al;ctx.lineJoin='round';if(ol){ctx.lineWidth=sz*ol;ctx.strokeStyle=C.cream;ctx.strokeText(s,x,y)}ctx.fillStyle=c;ctx.fillText(s,x,y);ctx.restore()}
const note=(a,b,t,s,e)=>{const p=win(t,s,e);if(p>0){txt(a,W/2,1592,27,C.mut,'center',p);if(b)txt(b,W/2,1630,27,C.mut,'center',p)}};
// ---------- 血糖氣球
const LV=[[715,'一直坐著'],[850,'站起來'],[965,'走一走']];
function balloon(t){const a=pr(t,1.7,.5);if(a<=0||t>17.4)return;let y=mix(1130,LV[0][0],io((t-1.7)/2.2));y=mix(y,LV[1][0],io((t-5.7)/1.5));y=mix(y,LV[2][0],io((t-10.2)/2));const fade=pr(17.2-t,0,.45),sw=S(t*1.5),x=770+8*sw-12*amp(t);y+=6*S(t*1.9);
 LV.forEach(([ly,s],i)=>{const p=win(t,[3.7,7,12][i],16.4,.4,.4);if(p<=0)return;ctx.save();ctx.globalAlpha=p;ctx.setLineDash([4,15]);ctx.lineCap='round';for(const[w,c]of[[11,C.cream],[6,i==2?C.acc:C.ink]]){ctx.lineWidth=w;ctx.strokeStyle=c;ctx.beginPath();ctx.moveTo(640,ly);ctx.lineTo(640+385*eo(p),ly);ctx.stroke()}ctx.restore();txt(s,1025,ly-32,36,i==2?C.acc:C.ink,'right',p)});
 ctx.save();ctx.globalAlpha=Math.min(1,a*2)*fade;ctx.translate(x,y);const k=back(a)*mix(1.35,1,fade);ctx.scale(k,k);ctx.rotate(.05*sw-.1*amp(t));
 ctx.strokeStyle='#8A5A3C';ctx.lineWidth=3.5;ctx.beginPath();ctx.moveTo(0,98);ctx.bezierCurveTo(12*sw,140,-16*sw-14*amp(t),170,8*sw-26*amp(t),215);ctx.stroke();
 const g=ctx.createRadialGradient(-28,-34,8,0,0,104);g.addColorStop(0,'#F7A98A');g.addColorStop(.55,'#E57A55');g.addColorStop(1,'#D3603B');ctx.fillStyle=g;ctx.strokeStyle='#A8482A';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(0,92);ctx.bezierCurveTo(-52,70,-82,30,-82,-12);ctx.bezierCurveTo(-82,-62,-46,-92,0,-92);ctx.bezierCurveTo(46,-92,82,-62,82,-12);ctx.bezierCurveTo(82,30,52,70,0,92);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(-11,102);ctx.lineTo(0,90);ctx.lineTo(11,102);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle='rgba(255,255,255,.5)';ctx.beginPath();ctx.ellipse(-40,-46,11,21,.6,0,7);ctx.fill();ctx.restore();txt('血糖',x,y-2,50,'#fff','center',Math.min(1,a*2)*fade,0)}
// ---------- 10 分鐘計時
function timer(t){const p=win(t,19.4,21.8,.45,.3);if(p<=0)return;ctx.save();ctx.translate(800,850+5*S(t*2));const k=back(p);ctx.scale(k,k);ctx.rotate(.04*S(t*2.6));ctx.strokeStyle=C.woodD;ctx.fillStyle=C.acc;ctx.lineWidth=5;ctx.fill(rr(-16,-148,32,30,8));ctx.stroke(rr(-16,-148,32,30,8));ctx.fillStyle=C.cream;ctx.beginPath();ctx.arc(0,0,122,0,7);ctx.fill();ctx.stroke();const q=io((t-19.6)/1.5);ctx.fillStyle='#F2B08F';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,106,-Math.PI/2,-Math.PI/2+TAU*q);ctx.fill();ctx.restore();txt(String(Math.max(1,Math.round(10*q))),800,838,92,C.acc,'center',p,.1);txt('分鐘',800,905,34,C.ink,'center',p,.1)}
// ---------- 小圖示泡泡
function icon(i,t){ctx.lineWidth=5;ctx.lineCap=ctx.lineJoin='round';ctx.strokeStyle=C.woodD;if(i==0){ctx.fillStyle='#CFE3E4';const l=mix(20,-14,.5+.5*S(t*2));ctx.beginPath();ctx.moveTo(-21,l);ctx.lineTo(21,l);ctx.lineTo(17,32);ctx.lineTo(-17,32);ctx.fill();ctx.beginPath();ctx.moveTo(-25,-32);ctx.lineTo(-18,33);ctx.lineTo(18,33);ctx.lineTo(25,-32);ctx.stroke()}
 else if(i==1){ctx.rotate(.13*S(t*13)*(S(t*2.2)>0));ctx.fillStyle='#E57A55';ctx.fill(rr(-19,-35,38,70,9));ctx.stroke(rr(-19,-35,38,70,9));ctx.fillStyle=C.cream;ctx.fill(rr(-12,-25,24,42,3))}
 else{ctx.fillStyle='#E57A55';ctx.beginPath();ctx.arc(0,2,31,0,Math.PI);ctx.closePath();ctx.fill();ctx.stroke();for(const q of[-11,2,15]){ctx.beginPath();ctx.moveTo(q,-9);ctx.quadraticCurveTo(q-7+3*S(t*3+q),-20,q,-30);ctx.stroke()}}}
function tips(t){[['倒水時','多走一圈'],['講電話','邊走邊講'],['聚餐後','走一段再回家']].forEach(([a,b],i)=>{const s=22.7+i*1.25,p=win(t,s,27.4,.5,.35);if(p<=0)return;const x=600,y=505+i*0;const k=back(p),Y=[560,700,840][i]+5*S(t*1.8+i),X=[700,755,800][i];ctx.save();ctx.globalAlpha=Math.min(1,p*2);ctx.translate(X-150,Y);ctx.scale(k*1.08,k*1.08);ctx.fillStyle=C.cream;ctx.beginPath();ctx.arc(0,0,58,0,7);ctx.fill();icon(i,t);ctx.restore();
 ctx.save();ctx.font='42px "Huninn"';txt(a,X-72,Y-27,44,C.ink,'left',Math.min(1,p*2));txt(b,X-72,Y+28,50,C.acc,'left',Math.min(1,p*2));ctx.restore()})}
// ---------- 公園告示牌（畫在場景裡）
const BX=5868;
function board(cam,t){const x=BX-cam;if(x>1200||x<-1100)return;ctx.save();ctx.translate(x,0);ctx.lineWidth=6;ctx.strokeStyle='#8B5A30';const w=930;for(const px of[95,w-135]){const g=ctx.createLinearGradient(px,0,px+40,0);g.addColorStop(0,'#D09A60');g.addColorStop(1,'#A8713D');ctx.fillStyle=g;ctx.fill(rr(px,700,40,752,6));ctx.stroke(rr(px,700,40,752,6))}
 ctx.fillStyle='#C98F55';ctx.fill(rr(0,262,w,560,30));ctx.stroke(rr(0,262,w,560,30));ctx.fillStyle='#FFF6E6';ctx.fill(rr(26,288,w-52,508,16));ctx.save();ctx.globalAlpha=.35;ctx.lineWidth=3;for(const y of[272,812]){ctx.beginPath();ctx.moveTo(40,y);ctx.lineTo(w-60,y+2);ctx.stroke()}ctx.restore();
 txt('這些人，先問過醫師',w/2,360,66,C.acc,'center',1,.03);['正在吃降血糖藥或打胰島素','有糖尿病，血糖忽高忽低','擔心自己的血糖有問題'].forEach((s,i)=>{const y=462+i*76,q=pr(t,31.3+i*.95,.4);ctx.lineWidth=5;ctx.strokeStyle=C.acc;ctx.stroke(rr(110,y-22,44,44,9));if(q>0){ctx.save();ctx.lineWidth=9;ctx.lineCap=ctx.lineJoin='round';ctx.setLineDash([70,99]);ctx.lineDashOffset=70*(1-io(q));ctx.beginPath();ctx.moveTo(119,y);ctx.lineTo(130,y+12);ctx.lineTo(152,y-18);ctx.stroke();ctx.restore()}txt(s,182,y+2,48,C.ink,'left',1,0)});
 const p=pr(t,34.3,.4);txt('有任何一項，先問醫師怎麼走比較適合',w/2,728,43,C.acc,'center',p,0);ctx.restore()}
function door(cam){const x=2438-cam;if(x>1200||x<-300)return;ctx.save();ctx.translate(x,0);const w=78;ctx.fillStyle='rgba(120,70,35,.16)';ctx.fillRect(w,0,26,1410);const g=ctx.createLinearGradient(0,0,w,0);g.addColorStop(0,'#B98250');g.addColorStop(.5,'#D3A06B');g.addColorStop(1,'#A8713F');ctx.fillStyle=g;ctx.fillRect(0,-5,w,1430);ctx.strokeStyle='#8B5A30';ctx.lineWidth=5;ctx.strokeRect(0,-5,w,1430);ctx.fillStyle='#A4683A';ctx.fill(rr(-14,1410,w+28,30,6));ctx.stroke(rr(-14,1410,w+28,30,6));ctx.restore()}
function leaves(t,cam){const a=io((t-23)/6);if(a<=0)return;for(let i=0;i<13;i++){const q=(i*.618+t*(.05+.03*((i*.37)%1)))%1,x=((i*397+t*-46-cam*.25)%1300+1300)%1300-100+40*S(t*1.3+i),y=mix(180,1480,q);ctx.save();ctx.globalAlpha=a*.85*Math.min(1,(1-q)*6,q*6);ctx.translate(x,y);ctx.rotate(t*1.4+i);ctx.scale(1,.45+.4*S(t*2.2+i));ctx.fillStyle=['#E08A4A','#D9A441','#B9803C'][i%3];ctx.beginPath();ctx.moveTo(-15,0);ctx.quadraticCurveTo(0,-14,15,0);ctx.quadraticCurveTo(0,14,-15,0);ctx.fill();ctx.restore()}}
function birds(t,cam){const x0=3300-cam*.9+1100-t*22;for(let i=0;i<4;i++){const x=x0+i*62+(i%2)*20,y=690+(i%3)*34+8*S(t+i),f=S(t*7+i*1.7)*13;if(x<-50||x>1130)continue;ctx.strokeStyle='#8A5A45';ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-22,y-f);ctx.quadraticCurveTo(x-9,y-8,x,y);ctx.quadraticCurveTo(x+9,y-8,x+22,y-f);ctx.stroke()}}
// 空椅子（座標和坐姿圖相同，起身後留在原地）
function chair(x,y,s){ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.lineWidth=5;ctx.strokeStyle='#9A6E45';ctx.lineJoin='round';const P=(q,a,b,c)=>{const g=ctx.createLinearGradient(...c);g.addColorStop(0,a);g.addColorStop(1,b);ctx.fillStyle=g;const p=new Path2D(),n=q.length;for(let i=0;i<n;i++){const A=q[i],B=q[(i+1)%n],r=A[2]??6,Z=q[(i+n-1)%n],u=(m,k)=>{const d=Math.hypot(m[0]-A[0],m[1]-A[1]);return[A[0]+(m[0]-A[0])*k/d,A[1]+(m[1]-A[1])*k/d]},a1=u(Z,r),b1=u(B,r);i?p.lineTo(...a1):p.moveTo(...a1);p.quadraticCurveTo(A[0],A[1],...b1)}p.closePath();ctx.fill(p);ctx.stroke(p)};
 P([[272,775],[302,775],[312,990,12],[286,990,12]],'#C99C69','#B98A58',[0,770,0,990]);P([[128,720],[150,720],[166,900,10],[146,900,10]],'#C99C69','#B98A58',[0,720,0,900]);
 P([[42,565],[66,565],[104,735],[80,735]],'#D9AE7C','#CDA06C',[0,565,0,735]);
 P([[26,470,26],[96,458,26],[122,560,26],[104,588,18],[42,580,26]],'#E6C294','#D8AE7C',[30,460,110,590]);
 P([[90,765],[122,765],[58,1022,14],[30,1022,14]],'#DDB381','#CDA06C',[0,765,0,1020]);
 P([[74,728,12],[128,712,12],[318,738,14],[318,772,10],[196,802,12],[76,762,12]],'#D3A873','#C99B66',[0,740,0,800]);P([[74,728,12],[128,712,12],[318,738,14],[194,772,12]],'#EBCB9F','#DDB583',[80,712,300,770]);
 P([[190,796],[224,790],[218,1082,14],[192,1082,14]],'#DDB381','#CDA06C',[0,790,0,1080]);ctx.restore()}
// ---------- 整支影片
function frame(t){ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;const d=dist(t),wx=X0+d,a=amp(t),cam=Math.min(6852,wx-gx(t)),sx=wx-cam,u=.12+d/CYC;
 for(let i=0;i<4;i++){const x=i*2000-cam;if(x<W&&x>-2000)ctx.drawImage(IMG['w'+i],x,0)}
 if(cam<400){ctx.strokeStyle='#8A5A38';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(158-cam,0);ctx.lineTo(158-cam,460);ctx.stroke()}
 birds(t,cam);leaves(t,cam);door(cam);board(cam,t);
 // 椅子和起身
 const SS=.65,cx=X0-434*SS-cam,cy=G-1078*SS;if(t>=4.25&&cam<1000){shadow(cx+150,110,.18,G-16);chair(cx,cy,SS)}
 clear();
 if(t<4.25){shadow(sx-70,190,.22,G-8);const b=S(t*2),nd=-.03*S(t*1.05)+.09*io((t-3.85)/.35);sheet('sit',(x,y)=>{const k=1-io((y-370)/90),A=nd*k,dx=x-250,dy=y-410,c=Math.cos(A),s=S(A);let X=250+dx*c-dy*s,Y=410+dx*s+dy*c;const br=io((640-y)/300)*(x>90||y<400?1:0);Y-=3*b*br;return[cx+X*SS,cy+Y*SS]},16,28)}
 else if(t<41.2){const q=io((t-4.25)/.75),land=S(Math.PI*pr(t,5,.35))*7,st=1-q;const hop=t>5.6&&t<8.8?Math.max(0,S((t-5.6)*TAU*.95)):0;shadow(sx,mix(105,92,a));
  const pre=8*S(Math.PI*pr(t,8.7,.4)),tn=pr(t,41,.2);girl({x:sx,u,amp:a,t,back:148*st,drop:56*st+land+pre+7*(1-hop)*(t>5.6&&t<8.8?win(t,5.6,8.8):0),lean:.16*S(Math.PI*q)+.02*st,arm:.6*st,nod:(t>30.6&&t<36.4?-.07*win(t,30.8,36.3,.5,.5):0)-.05*win(t,5.4,8.8)});
  if(tn>0){flush();clear()}}
 if(t>=41.2){const p=pr(t,41.2,.35),q=t-41.2,hp=Math.abs(S(Math.PI*pr(t,41.2,.42)))*38,ws=.63,kx=mix(.55,1,back(p)),ky=1+.05*S(Math.PI*pr(t,41.6,.25))*-1;shadow(sx,100-hp*.6);const wv=.2*S(q*8.5)*win(t,41.55,99,.3);sheet('wave',(x,y)=>{const k=io((570-y)/90)*io((x-318)/50)*io((y+(x-360)-365)/33);const A=wv*k,dx=x-384,dy=y-545,c=Math.cos(A),s=S(A);let X=384+dx*c-dy*s,Y=545+dx*s+dy*c;const h=(1-io((y-370)/90))*(1-k),B=.035*S(q*2.1)*h,ex=X-226,ey=Y-400;X=226+ex*Math.cos(B)-ey*S(B);Y=400+ex*S(B)+ey*Math.cos(B);Y-=3*S(q*2.4)*io((680-y)/300);return[sx+(X-226)*ws*kx,G-hp+(Y-1186)*ws*ky]},24,40)}
 flush();
 balloon(t);timer(t);tips(t);
 // 上方淡淡提亮，讓字好讀
 kin('吃飽先別急著坐',W/2,330,122,t,.15,4.1);kin('吃飽後，血糖會慢慢上升',W/2,460,58,t,1.6,4.1,C.acc,.03);
 kin('站起來，就有幫助',W/2,330,112,t,4.7,8.9);kin('血糖會比一直坐著低一些',W/2,455,58,t,5.9,8.9,C.acc,.03);
 kin('走一走，幫助更大',W/2,330,112,t,9.4,16.2);kin('慢慢走就可以，不用走很快',W/2,455,58,t,11.2,16.2,C.acc,.03);
 kin('什麼時候走？',W/2,330,112,t,16.5,18);kin('吃飽後，比吃飯前好',W/2,330,104,t,18.2,22);kin('先走 10 分鐘，舒服就好',W/2,455,60,t,19.5,22,C.acc,.03);
 kin('每天多走一點點',W/2,330,116,t,22.2,27.5);
 kin('今天吃飽後',W/2,280,112,t,41.4,99);kin('一起去走走吧',W/2,415,112,t,41.8,99,C.acc);
 const e=pr(t,42.7,.5);if(e>0){txt('把這支存起來，下次聚餐揪朋友一起走',W/2,528,42,C.ink,'center',e);txt('Rou Wellness',W/2,612,60,C.acc,'center',pr(t,43.2,.5));txt('柔柔老師',W/2,672,36,C.ink,'center',pr(t,43.2,.5));txt('本內容為衛教分享，不取代醫療專業建議',W/2,1600,30,C.ink,'center',pr(t,43.6,.5))}
 note('來源：Buffey et al., Sports Med, 2022（7 篇研究，參加者多半體重過重）','只看一天的變化；氣球高低是示意，不是實際數值',t,5.4,16.3);
 note('來源：Engeroff et al., Sports Med, 2023','Reynolds et al., Diabetologia, 2016',t,18.4,22);
}
window.draw=async i=>frame(i/30);
window.ready=(async()=>{await document.fonts.load('40px "Huninn"',frame.toString()+tips+board+timer+balloon+JSON.stringify(LV)+'0123456789');await document.fonts.ready;
 for(const n of['w0','w1','w2','w3','body','body_blink','arm','leg','sit','wave']){const im=new Image();im.src='art/'+n+(n[0]=='w'&&n.length==2?'.jpg':'.png');await im.decode();IMG[n]=im;if(n.length>2){const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,x);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);TEX[n]=x}}frame(0)})();
