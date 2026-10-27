// Render native canvas icons from the embedded game font and the original M24 face.
// Essential 7/face/M24 artwork stays inside the central maskable safe circle.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
(async()=>{const root=path.resolve(__dirname,'..'),browser=await chromium.launch();try{
 const page=await browser.newPage();await page.goto(pathToFileURL(path.join(root,'index.html')).href);await page.evaluate(()=>document.fonts.ready);
 const icons=await page.evaluate(async faceSrc=>{
  const face=new Image();face.src=faceSrc;await face.decode();
  const master=document.createElement('canvas');master.width=master.height=512;const g=master.getContext('2d');
  const bg=g.createLinearGradient(0,0,512,512);bg.addColorStop(0,'#343338');bg.addColorStop(.4,'#121317');bg.addColorStop(1,'#080a0e');g.fillStyle=bg;g.fillRect(0,0,512,512);
  g.strokeStyle='#ffffff08';g.lineWidth=1;for(let y=1;y<512;y+=4){g.beginPath();g.moveTo(0,y);g.lineTo(512,y);g.stroke();}
  g.fillStyle='#741a28';g.beginPath();g.moveTo(0,380);g.lineTo(512,65);g.lineTo(512,144);g.lineTo(0,453);g.fill();
  const gold=g.createLinearGradient(50,40,465,480);gold.addColorStop(0,'#fff0b0');gold.addColorStop(.25,'#ac7834');gold.addColorStop(.47,'#ffe49c');gold.addColorStop(.7,'#7d5627');gold.addColorStop(1,'#edc16a');
  g.beginPath();g.arc(256,256,215,0,Math.PI*2);g.fillStyle='#0d0e13';g.fill();g.strokeStyle=gold;g.lineWidth=10;g.stroke();
  for(let r=202;r>50;r-=9){g.beginPath();g.arc(256,256,r,0,Math.PI*2);g.strokeStyle='#d8b3690d';g.lineWidth=1;g.stroke();}
  g.fillStyle='#802331';g.beginPath();g.moveTo(78,286);g.lineTo(402,125);g.lineTo(431,194);g.lineTo(99,361);g.closePath();g.fill();
  g.lineJoin='round';g.font='400 288px Bungee';g.textAlign='center';g.textBaseline='alphabetic';
  g.strokeStyle='#050609';g.lineWidth=20;g.strokeText('7',199,354);g.fillStyle=gold;g.fillText('7',203,361);
  g.strokeStyle='#050609';g.lineWidth=9;g.strokeText('7',199,350);g.fillStyle='#f2eddd';g.fillText('7',199,350);
  g.save();g.shadowColor='#e6b45b';g.shadowBlur=4;g.drawImage(face,235,108,220,220);g.restore();
  g.beginPath();g.moveTo(148,129);g.lineTo(138,103);g.lineTo(168,115);g.lineTo(185,86);g.lineTo(201,113);g.lineTo(229,101);g.lineTo(218,128);g.closePath();g.fillStyle=gold;g.fill();g.strokeStyle='#08090c';g.lineWidth=4;g.stroke();
  g.fillStyle='#0c0d11';g.beginPath();g.roundRect(150,348,212,65,10);g.fill();g.strokeStyle='#b08545';g.lineWidth=2;g.stroke();
  g.font='400 58px Bungee';g.textBaseline='middle';const wm=g.measureText('M').width,wn=g.measureText('24').width,left=256-(wm+wn)/2;
  g.textAlign='left';g.fillStyle='#f7f3e8';g.fillText('M',left,383);g.fillStyle='#e67842';g.fillText('24',left+wm,383);
  g.textAlign='center';g.textBaseline='alphabetic';g.font='400 17px Bungee';g.fillStyle='#c4a268';g.fillText('B R O N X',256,436);
  const results={};for(const size of [180,192,512]){const c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(master,0,0,size,size);results[size]=c.toDataURL('image/png').split(',')[1];}
  return results;
 },'data:image/png;base64,'+fs.readFileSync(path.join(root,'assets/logoFace.png')).toString('base64'));
 for(const[size,data]of Object.entries(icons))fs.writeFileSync(path.join(root,'assets',`icon-${size}.png`),Buffer.from(data,'base64'));
 fs.mkdirSync(path.join(root,'output/pwa-icons'),{recursive:true});
 await page.setViewportSize({width:840,height:330});await page.setContent('<body style="background:#17171c;color:#e9dfcd;font:14px sans-serif;padding:20px;display:flex;gap:28px">'+[['Square','0'],['Rounded','24%'],['Circle','50%']].map(([label,r])=>'<div>'+label+'<img style="display:block;margin-top:10px;width:224px;height:224px;border-radius:'+r+'" src="data:image/png;base64,'+icons[512]+'"></div>').join('')+'</body>');await page.screenshot({path:path.join(root,'output/pwa-icons/preview.png')});
 console.log('Bronx 7 / original M24 face icons rendered: 180, 192, 512 px; opaque, maskable-safe.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
