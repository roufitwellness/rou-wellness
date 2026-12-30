// 代謝健康 EP4 飯後散步：文字、畫面、動作都在這裡。每段一個函式，時間表在 SC。
const W=1080,H=1920,DUR=48,cv=document.getElementById('c'),ctx=cv.getContext('2d');
const C={bg:'#FBF4EB',card:'#F5E3D5',peach:'#FCE8D1',line:'#E9CDB9',ink:'#5B3D2E',acc:'#CB5A35',mut:'#8F7060',pill:'#F1DEC8',white:'#FFFBF5',g:'#7E9A6B'};
const F='"Huninn"';
const cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,io=t=>{t=cl(t);return t*t*(3-2*t)},eo=t=>1-Math.pow(1-cl(t),3),back=t=>{t=cl(t);return 1+2.4*Math.pow(t-1,3)+1.4*Math.pow(t-1,2)},pr=(t,a,d)=>cl((t-a)/d);
const rr=(x,y,w,h,r)=>{const p=new Path2D();p.roundRect(x,y,w,h,r);return p};
function T(s,x,y,sz,o={}){ctx.save();ctx.globalAlpha*=o.a??1;ctx.font=`${sz}px ${F}`;ctx.textAlign=o.al||'center';ctx.textBaseline='middle';ctx.fillStyle=ctx.strokeStyle=o.c||C.ink;ctx.lineJoin='round';if(o.b){ctx.lineWidth=sz*.026*o.b;ctx.strokeText(s,x,y)}ctx.fillText(s,x,y);const w=ctx.measureText(s).width;ctx.restore();return w}
function rise(p,fn,d=30){if(p<=0)return;ctx.save();ctx.globalAlpha*=eo(p);ctx.translate(0,(1-eo(p))*d);fn();ctx.restore()}
const title=(a,b,t,c1=C.acc,c2=C.acc)=>{rise(pr(t,.1,.5),()=>T(a,W/2,b?345:395,78,{c:c1,b:1}));if(b)rise(pr(t,.3,.5),()=>T(b,W/2,447,78,{c:c2,b:1}))};
function box(y,h,t,a=.3){rise(pr(t,a,.45),()=>{ctx.fillStyle=C.white;ctx.fill(rr(100,y,880,h,40));ctx.strokeStyle=C.line;ctx.lineWidth=3;ctx.stroke(rr(100,y,880,h,40))})}
const src=(s,t,a=1)=>rise(pr(t,a,.4),()=>T(s,W/2,1604,27,{c:C.mut}),10);
// ---------- 插畫局部變形：每個 warp = [中心x,y, 半徑, 支點x,y, 角度, 位移x,y]（圖片像素）
const gc=document.createElement('canvas'),gl=gc.getContext('webgl',{preserveDrawingBuffer:true,premultipliedAlpha:false});
const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o};
const pg=gl.createProgram();gl.attachShader(pg,sh(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0,1);}'));
gl.attachShader(pg,sh(gl.FRAGMENT_SHADER,`precision highp float;varying vec2 v;uniform sampler2D s;uniform vec4 cr;uniform vec2 sz;uniform vec3 a[4];uniform vec2 pv[4];uniform vec3 m[4];
void main(){vec2 p=cr.xy+v*cr.zw,q=p;for(int i=0;i<4;i++){vec2 d=p-a[i].xy;float r=length(d)/a[i].z,k=1.-smoothstep(.35,1.,r);float g=-m[i].x*k;vec2 e=p-pv[i];q+=vec2(cos(g)*e.x-sin(g)*e.y,sin(g)*e.x+cos(g)*e.y)-e-m[i].yz*k;}gl_FragColor=texture2D(s,q/sz);}`));
gl.linkProgram(pg);gl.useProgram(pg);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.bindAttribLocation(pg,0,'p');gl.vertexAttribPointer(gl.getAttribLocation(pg,'p'),2,gl.FLOAT,false,0,0);
const U=n=>gl.getUniformLocation(pg,n),IM={};
function pic(n,x,y,w,h,cr,ws,r=44){const I=IM[n];gc.width=w;gc.height=h;gl.viewport(0,0,w,h);gl.bindTexture(gl.TEXTURE_2D,I.tx);gl.uniform4f(U('cr'),...cr);gl.uniform2f(U('sz'),I.w,I.h);
 const A=[],P=[],M=[];for(let i=0;i<4;i++){const q=ws[i]||[-9999,-9999,1,0,0,0,0,0];A.push(q[0],q[1],q[2]);P.push(q[3],q[4]);M.push(q[5],q[6],q[7])}gl.uniform3fv(U('a'),A);gl.uniform2fv(U('pv'),P);gl.uniform3fv(U('m'),M);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 ctx.save();ctx.clip(rr(x,y,w,h,r));ctx.drawImage(gc,x,y);ctx.restore()}
const crop=(cx,cy,h,w,ht)=>{const cw=h*w/ht;return[cx-cw/2,cy-h/2,cw,h]};
function frameCard(x,y,w,h){ctx.fillStyle=C.card;ctx.fill(rr(x-18,y-18,w+36,h+36,56))}
function motes(t,x,y,w,h,n=16,col='255,250,225'){ctx.save();ctx.clip(rr(x,y,w,h,44));for(let i=0;i<n;i++){const a=(i*.618)%1,b=(i*.387+t*.03*(1+a))%1,px=x+w*((a+.02*Math.sin(t*.8+i))%1),py=y+h*(1-b),r=3+5*((i*.77)%1);ctx.fillStyle=`rgba(${col},${.6*Math.sin(b*Math.PI)*(.6+.4*Math.sin(t*2+i))})`;ctx.beginPath();ctx.arc(px,py,r,0,7);ctx.fill()}ctx.restore()}
// 走路的節奏：一步一次上下，兩步一次左右
const st=(t,f=1.7)=>({up:-Math.abs(Math.sin(t*Math.PI*f)),sw:Math.sin(t*Math.PI*f)});
const CX=110,CW=860;
// ---------- 各段
function s0(t){const s=st(t),z=mix(1560,1490,io(t/4.2));title('吃飽先別急著坐','起來走一走吧',t+1,C.ink,C.acc);frameCard(CX,560,CW,860);
 pic('r1',CX,560,CW,860,crop(825,42+z/2,z,CW,860),[[800,380,420,850,560,.035*s.sw,0,0],[830,820,900,830,1480,.008*s.sw,0,12*s.up]]);
 rise(pr(t,.5,.5),()=>{ctx.fillStyle=C.acc;ctx.fill(rr(W/2-265,1475,530,84,42));T('跟你的飯後血糖有關',W/2,1518,40,{c:'#fff'})})}
function s1(t){const s=st(t),k=io(t/6);title('坐久了，起來走走','血糖會有差嗎？',t);frameCard(CX,560,CW,690);
 pic('r2',CX,560,CW,690,crop(mix(760,700,k),48+mix(800,740,k)/2,mix(800,740,k),CW,690),[[640,240,250,640,320,.04*s.sw,0,0],[640,420,470,620,760,.012*s.sw,0,9*s.up]]);
 box(1300,236,t,.5);rise(pr(t,.9,.45),()=>T('研究比較了兩種情況',W/2,1372,46));
 rise(pr(t,1.8,.45),()=>{T('一直坐著',330,1462,50,{c:C.mut,b:1})});rise(pr(t,2.3,.45),()=>T('和',W/2-30,1462,40,{c:C.mut}));rise(pr(t,2.7,.45),()=>T('中途起來走走',735,1462,50,{c:C.acc,b:1}))}
function s2(t){title('飯後血糖，哪個比較低？','',t);
 ctx.fillStyle=C.peach;ctx.fill(rr(70,478,940,868,56));
 const D=[['一直坐著',[150,44,430,852],230,1,.5,C.mut],['站起來',[610,44,420,852],540,.72,2.3,'#E0A06F'],['走一走',[1080,44,430,852],848,.5,4.1,C.acc]],base=1262;
 D.forEach(([n,c,x,v,a,col],i)=>{rise(pr(t,a,.5),()=>{const s=st(t),h=580,w=h*c[2]/c[3],y=498;ctx.save();ctx.translate(x,y+h);if(i==2){ctx.translate(0,8*s.up);ctx.rotate(.028*s.sw)}else{const b=1+.006*Math.sin(t*2.2+i);ctx.scale(1,b);ctx.rotate(.007*Math.sin(t*1.3+i*2))}ctx.drawImage(CUT[i],-w/2,-h,w,h);ctx.restore()});
  const p=eo(pr(t,a+.4,.8)),bh=158*v*p;if(p>0){ctx.fillStyle=col;ctx.fill(rr(x-62,base-bh,124,bh,[20,20,6,6]))}
  rise(pr(t,a+.2,.4),()=>T(n,x,base+42,42,{b:.7,c:i==2?C.acc:C.ink}))});
 rise(pr(t,.6,.4),()=>{ctx.strokeStyle=C.line;ctx.lineWidth=4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(110,base+2);ctx.lineTo(970,base+2);ctx.stroke()});
 rise(pr(t,.9,.4),()=>T('長條＝飯後血糖（示意圖，不是實際數值）',W/2,1380,28,{c:C.mut}),8);
 rise(pr(t,5.5,.5),()=>T('站起來有幫助，走一走幫助更大',W/2,1446,54,{c:C.acc,b:1}));
 rise(pr(t,6.6,.5),()=>T('慢慢走就可以，不用走很快',W/2,1513,42));
 rise(pr(t,1.2,.4),()=>{T('7 篇研究，只看一天的變化，參加者多半體重過重',W/2,1580,27,{c:C.mut});T('來源：Buffey et al., Sports Med, 2022',W/2,1618,27,{c:C.mut})},8)}
function s3(t){const k=io(pr(t,.9,2.4)),b=Math.sin(t*2);title('什麼時候走？','吃飽後比吃飯前好',t);frameCard(CX,560,CW,690);
 pic('r4',CX,560,CW,690,crop(mix(960,555,k),447,mix(790,780,k),CW,690),[[586,250,250,586,350,.022*b,0,0],[560,560,230,560,560,0,0,4*Math.sin(t*5)]]);
 // 10 分鐘計時圈
 const q=pr(t,3.6,.5);if(q>0){ctx.save();ctx.translate(840,700);const s=back(q);ctx.scale(s,s);ctx.fillStyle=C.white;ctx.beginPath();ctx.arc(0,0,98,0,7);ctx.fill();ctx.lineCap='round';ctx.lineWidth=14;ctx.strokeStyle=C.pill;ctx.beginPath();ctx.arc(0,0,78,0,7);ctx.stroke();ctx.strokeStyle=C.acc;ctx.beginPath();ctx.arc(0,0,78,-Math.PI/2,-Math.PI/2+Math.max(.01,io(pr(t,4,1.6))*Math.PI*2));ctx.stroke();T(String(Math.max(1,Math.round(io(pr(t,4,1.6))*10))),0,-12,68,{c:C.acc,b:1});T('分鐘',0,38,28,{c:C.mut});ctx.restore()}
 box(1300,236,t,.6);rise(pr(t,1,.45),()=>T('比起飯前先動，血糖升得比較少',W/2,1372,46));rise(pr(t,3.6,.45),()=>T('一開始先走 10 分鐘，舒服就好',W/2,1462,48,{c:C.acc,b:.8}));
 rise(pr(t,1.2,.4),()=>{T('來源：Engeroff et al., Sports Med, 2023',W/2,1584,27,{c:C.mut});T('Reynolds et al., Diabetologia, 2016',W/2,1622,27,{c:C.mut})},8)}
const PN=[['起來倒水時','多走一圈'],['講電話時','邊走邊講'],['聚餐吃完','走一段再回家']];
function s4(t){title('每天多走一點點','',t);rise(pr(t,.3,.4),()=>T('不用換衣服，也不用準備器材',W/2,488,40,{c:C.ink}));frameCard(CX,560,CW,860);
 const g=t<2.6?0:t<5.1?1:2,l=t-[0,2.6,5.1][g],pan=(i,l,dx)=>{const s=st(l+i,1.7);const P=[[[640,400,480,640,620,.03*Math.sin(l*2.2),0,0]],[[620,420,430,620,640,.04*s.sw,0,0],[620,700,900,620,1200,.01*s.sw,0,12*s.up]],[[600,620,800,600,1200,.014*s.sw,0,10*s.up]]][i];const z=mix(1196,1130,io(l/2.8));pic('p'+i,CX,560,CW,860,crop(600,2+z/2,z,CW,860),P)};
 const sl=g>0?io(pr(l,0,.45)):1;ctx.save();ctx.clip(rr(CX,560,CW,860,44));if(sl<1){ctx.save();ctx.translate(-CW*sl,0);pan(g-1,2.5+l,0);ctx.restore();ctx.translate(CW*(1-sl),0)}pan(g,l,0);ctx.restore();
 rise(pr(l,.25,.4),()=>T(PN[g][0]+'，'+PN[g][1],W/2,1500,58,{c:C.acc,b:1}));
 for(let i=0;i<3;i++){ctx.fillStyle=i==g?C.acc:C.line;ctx.fill(rr(W/2-62+i*44+(i>g?20:0)-10,1572,i==g?40:20,20,10))}}
function s5(t){title('這些人先問過醫師','',t);frameCard(CX,500,CW,600);const b=Math.sin(t*1.8);
 pic('r6',CX,500,CW,600,crop(mix(790,760,io(t/7)),43+mix(845,790,io(t/7))/2,mix(845,790,io(t/7)),CW,600),[[730,300,330,740,480,.022*b,0,0],[610,600,130,610,650,0,5*Math.sin(t*6),2*Math.sin(t*9)]]);
 box(1150,272,t,.4);['正在吃降血糖藥或打胰島素','有糖尿病，血糖忽高忽低','擔心自己的血糖有問題'].forEach((s,i)=>rise(pr(t,.8+i*.9,.4),()=>{const y=1212+i*76;ctx.strokeStyle=C.acc;ctx.lineWidth=4;ctx.stroke(rr(190,y-20,40,40,8));const q=pr(t,1.15+i*.9,.3);if(q>0){ctx.save();ctx.lineWidth=7;ctx.lineCap=ctx.lineJoin='round';ctx.setLineDash([60,99]);ctx.lineDashOffset=60*(1-q);ctx.beginPath();ctx.moveTo(199,y);ctx.lineTo(208,y+10);ctx.lineTo(225,y-13);ctx.stroke();ctx.restore()}T(s,262,y+2,46,{al:'left'})}));
 rise(pr(t,3.7,.45),()=>T('有任何一項，先問醫師怎麼走比較適合',W/2,1488,48,{c:C.acc,b:.8}));rise(pr(t,4.5,.45),()=>T('都沒有的話，照自己舒服的速度走',W/2,1562,40,{c:C.ink}))}
function s6(t){const s=st(t,1.5);title('今天吃飽後','一起去走走吧',t);frameCard(CX,560,CW,690);const k=io(t/6);
 pic('r7',CX,560,CW,690,crop(860,44+mix(900,830,k)/2,mix(900,830,k),CW,690),[[862,290,190,862,420,.045*s.sw,0,0],[970,400,95,945,470,.24*Math.sin(t*7),0,0],[860,620,480,860,880,.01*s.sw,0,10*s.up]]);motes(t,CX,560,CW,690,22,'255,225,160');
 rise(pr(t,.6,.45),()=>T('把這支存起來，下次聚餐揪朋友一起走',W/2,1335,46,{b:.5}));
 rise(pr(t,1,.45),()=>{T('Rou Wellness',W/2,1428,62,{c:C.acc,b:.7});T('柔柔老師',W/2,1494,38,{c:C.ink})});
 rise(pr(t,1.3,.45),()=>T('本內容為衛教分享，不取代醫療專業建議',W/2,1568,30,{c:C.mut}))}
const SC=[[0,4,s0],[4,10,s1],[10,20,s2],[20,27,s3],[27,35,s4],[35,42,s5],[42,48,s6]];
const BG=document.createElement('canvas');BG.width=W;BG.height=H;{const b=BG.getContext('2d');b.fillStyle=C.bg;b.fillRect(0,0,W,H);for(const[x,y,r,c]of[[120,200,520,'#F9E2CF'],[980,1650,620,'#F8E3C8'],[80,1800,420,'#EFEBD8']]){const g=b.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,c);g.addColorStop(1,c+'00');b.fillStyle=g;b.fillRect(0,0,W,H)}b.strokeStyle=C.line;b.lineWidth=3;b.beginPath();b.roundRect(32,32,W-64,H-64,48);b.stroke()}
function chrome(t){ctx.fillStyle=C.pill;ctx.fill(rr(W/2-205,176,410,70,35));T('代謝健康・飯後散步',W/2,212,36,{c:'#9A3F22',b:.6});SC.forEach((s,i)=>{const w=52,x=W/2-(7*w+6*8)/2+i*(w+8),p=pr(t,s[0],s[1]-s[0]);ctx.fillStyle=C.line;ctx.fill(rr(x,264,w,7,3.5));if(p>0){ctx.fillStyle=C.acc;ctx.fill(rr(x,264,Math.max(7,w*p),7,3.5))}})}
const lay=document.createElement('canvas');lay.width=W;lay.height=H;
function frame(t){ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;const i=Math.max(0,SC.findIndex(s=>t<s[1])),s=SC[t>=DUR?6:i],a=Math.min(s[0]?io((t-s[0]+.03)/.3):1,s[1]==DUR?1:io((s[1]-t)/.22));
 ctx.drawImage(BG,0,0);s[2](t-s[0]);if(a<1){ctx.globalAlpha=1-a;ctx.drawImage(BG,0,0);ctx.globalAlpha=1}chrome(t)}
const CUT=[];
window.draw=async i=>frame(i/30);
window.ready=(async()=>{const tx=[s0,s1,s2,s3,s4,s5,s6,chrome].map(String).join('')+JSON.stringify(PN)+'0123456789';await document.fonts.load(`40px ${F}`,tx);await document.fonts.ready;
 for(const n of['r1','r2','r4','r6','r7','p0','p1','p2']){const im=new Image();im.src='art/'+n+'.png';await im.decode();const tx=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tx);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);IM[n]={tx,w:im.width,h:im.height}}
 for(let i=0;i<3;i++){const im=new Image();im.src=`art/cut${i}.png`;await im.decode();CUT.push(im)}frame(0)})();
