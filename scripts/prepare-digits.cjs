// Extract the supplied numeral atlas without redrawing its artwork.
// Only edge-connected white paper is removed; enclosed highlights stay opaque.
const {chromium}=require('playwright');const fs=require('node:fs');const crypto=require('node:crypto');
const columns=[[37,252],[254,465],[467,692],[694,919],[921,1146],[1148,1374],[1376,1600],[1602,1825],[1827,2049],[2051,2272]];
const boxes=Object.fromEntries(columns.map(([left,right],i)=>[String(i),[left,539,right-left,459]]));
Object.assign(boxes,{'.':[2275,539,106,459],',':[2381,539,113,459],':':[2610,539,104,459]});
const names={'.':'dot',',':'comma',':':'colon'};
(async()=>{fs.mkdirSync('assets/source/archive/digits',{recursive:true});fs.mkdirSync('output/digits',{recursive:true});const browser=await chromium.launch();try{
 const page=await browser.newPage(),bytes=fs.readFileSync('assets/source/ziffernsatz.jpg');
 const result=await page.evaluate(async({src,boxes})=>{
  const image=new Image();image.src=src;await image.decode();const glyphs={},report=[];
  for(const [char,box] of Object.entries(boxes)){
   const [x,y,w,h]=box,c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.drawImage(image,x,y,w,h,0,0,w,h);
   const pixels=g.getImageData(0,0,w,h),d=pixels.data,seen=new Uint8Array(w*h),queue=new Int32Array(w*h);let first=0,last=0;
   function visit(index){if(index<0||index>=seen.length||seen[index])return;seen[index]=1;const i=index*4;if(Math.min(d[i],d[i+1],d[i+2])>230&&Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])<35){queue[last++]=index;d[i+3]=0;}}
   for(let xx=0;xx<w;xx++){visit(xx);visit((h-1)*w+xx);}for(let yy=0;yy<h;yy++){visit(yy*w);visit(yy*w+w-1);}
   while(first<last){const index=queue[first++],xx=index%w;visit(index-w);visit(index+w);if(xx>0)visit(index-1);if(xx<w-1)visit(index+1);}
   // JPEG antialiasing leaves fragments of the table at cell edges.
   for(let xx=0;xx<w;xx++)if(xx<7||xx>w-8){
    let line=0;for(let yy=0;yy<h;yy++){const i=(yy*w+xx)*4;if(d[i+3]&&Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])<25)line++;}
    if(line>h*.12)for(let yy=0;yy<h;yy++){
     const i=(yy*w+xx)*4;if(Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])>=25)continue;
     let colored=false;
     for(let nx=Math.max(0,xx-7);nx<=Math.min(w-1,xx+7);nx++){const j=(yy*w+nx)*4;if(d[j+3]&&Math.max(d[j],d[j+1],d[j+2])-Math.min(d[j],d[j+1],d[j+2])>40)colored=true;}
     if(!colored)d[i+3]=0;
    }
   }
   for(let yy=0;yy<h;yy++)if(yy<4||yy>h-5){
    let line=0;for(let xx=0;xx<w;xx++)if(d[(yy*w+xx)*4+3])line++;
    if(line>w*.85)for(let xx=0;xx<w;xx++)d[(yy*w+xx)*4+3]=0;
   }
   // Remove isolated thin, neutral grid fragments, retaining the larger artwork.
   const components=new Uint8Array(w*h);
   for(let seed=0;seed<w*h;seed++)if(d[seed*4+3]&&!components[seed]){
    const points=[seed];components[seed]=1;let minX=w,maxX=0,minY=h,maxY=0,color=false;
    for(let head=0;head<points.length;head++){
     const at=points[head],xx=at%w,yy=Math.floor(at/w),i=at*4;
     minX=Math.min(minX,xx);maxX=Math.max(maxX,xx);minY=Math.min(minY,yy);maxY=Math.max(maxY,yy);
     if(Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])>35)color=true;
     for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const nx=xx+dx,ny=yy+dy,n=ny*w+nx;
      if(nx>=0&&nx<w&&ny>=0&&ny<h&&!components[n]&&d[n*4+3]){components[n]=1;points.push(n);}
     }
    }
    if(!color&&maxX-minX<5&&(minX<8||maxX>w-9))for(const at of points)d[at*4+3]=0;
   }
   g.putImageData(pixels,0,0);
   const out=document.createElement('canvas');out.width=/[0-9]/.test(char)?192:94;out.height=384;
   const ctx=out.getContext('2d');ctx.imageSmoothingQuality='high';const scale=384/459;ctx.drawImage(c,(out.width-w*scale)/2,0,w*scale,384);
   glyphs[char]={width:out.width,src:out.toDataURL('image/webp',.96)};report.push({char,sourceBox:box,width:out.width,height:384,transparentPixels:last});
  }
  return {glyphs,report};
 },{src:'data:image/jpeg;base64,'+bytes.toString('base64'),boxes});
 for(const [char,glyph] of Object.entries(result.glyphs))fs.writeFileSync('assets/source/archive/digits/'+(names[char]||char)+'.webp',Buffer.from(glyph.src.split(',')[1],'base64'));
 fs.writeFileSync('assets/source/archive/digits/manifest.json',JSON.stringify({source:'assets/source/ziffernsatz.jpg',sha256:crypto.createHash('sha256').update(bytes).digest('hex'),colonVariant:'orange (right pair)',glyphs:result.report},null,2)+'\n');
 const atlas={height:384,glyphs:result.glyphs};fs.writeFileSync('output/digits/atlas.json',JSON.stringify(atlas));
 await page.setViewportSize({width:1300,height:540});await page.setContent('<body style="background:#151219;color:white;font:16px sans-serif;margin:24px"><p>Extrahierter Ziffernsatz</p><div style="display:flex;gap:8px">'+Object.entries(result.glyphs).map(([char,glyph])=>'<div style="text-align:center">'+char+'<img style="display:block;height:200px" src="'+glyph.src+'"></div>').join('')+'</div></body>');await page.screenshot({path:'output/digits/atlas-preview.png'});
 console.log('13 glyphs extracted; grid lines and external paper excluded; orange colon selected.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
