// Optimize the supplied background without changing its artwork or proportions.
const {chromium}=require('playwright'),fs=require('node:fs'),crypto=require('node:crypto');
(async()=>{const bytes=fs.readFileSync('assets/source/background.png'),browser=await chromium.launch();try{
 const page=await browser.newPage();
 const result=await page.evaluate(async src=>{
  const im=new Image();im.src=src;await im.decode();
  const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;
  c.getContext('2d').drawImage(im,0,0);
  return{width:c.width,height:c.height,data:c.toDataURL('image/webp',.82).split(',')[1]};
 },'data:image/png;base64,'+bytes.toString('base64'));
 fs.mkdirSync('assets',{recursive:true});const optimized=Buffer.from(result.data,'base64');
 fs.writeFileSync('assets/background-bronx.webp',optimized);
 fs.writeFileSync('assets/background-bronx.json',JSON.stringify({source:'assets/source/background.png',sourceSha256:crypto.createHash('sha256').update(bytes).digest('hex'),width:result.width,height:result.height,format:'webp',quality:.82,originalBytes:bytes.length,optimizedBytes:optimized.length},null,2)+'\n');
 console.log(`${result.width}×${result.height}: ${bytes.length} → ${optimized.length} bytes (${(100-optimized.length/bytes.length*100).toFixed(1)}% smaller)`);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
