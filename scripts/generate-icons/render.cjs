const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{const b=await chromium.launch();
async function png(svgFile,size,out){const p=await b.newPage({viewport:{width:size,height:size}});
 const s=fs.readFileSync(svgFile,'utf8').replace('<svg ',`<svg width="${size}" height="${size}" `);
 await p.setContent(`<html><body style="margin:0;background:transparent">${s}</body></html>`);
 await p.screenshot({path:out,omitBackground:true,clip:{x:0,y:0,width:size,height:size}});await p.close();}
const jobs=JSON.parse(process.argv[2]); for(const [f,s,o] of jobs) await png(f,s,o);
// preview sheet
if(process.argv[3]){const p=await b.newPage({viewport:{width:1000,height:560},deviceScaleFactor:Number(process.argv[4]||1)});
 await p.goto('file://'+process.argv[3]); await p.screenshot({path:process.argv[3].replace('.html','.png'),fullPage:true});}
await b.close();})();
