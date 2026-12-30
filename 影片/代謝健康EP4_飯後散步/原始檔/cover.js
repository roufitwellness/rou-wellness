// 封面：借用散步到湖邊的畫面，換上標題
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({args:['--allow-file-access-from-files']}),p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log(e.message));await p.goto('file://'+__dirname+'/video.html');await p.evaluate(()=>window.ready);
await p.evaluate(()=>{const k=kin;kin=()=>{};note=()=>{};tips=()=>{};board=()=>{};frame(39.45);txt('代謝健康 EP4',W/2,330,50,C.acc);k('吃飽先別急著坐',W/2,455,124,9,0,99);k('飯後走一走',W/2,605,124,9,0,99,C.acc)});
await p.screenshot({path:'cover.jpg',type:'jpeg',quality:93});await b.close()})()
