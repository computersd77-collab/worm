// Capture the native menu preview so the list shows the same artwork as the game.
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('@playwright/test');
const catalog=require('../public/skin-catalog.js');
const root=path.resolve(__dirname,'..');
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://localhost:3000/');
    await page.waitForFunction(()=>!document.getElementById('play').disabled);
    const names=new Map(catalog.skins.map(s=>[s.id,s.name]));
    for(const [id,name] of [[35,'Classic cyan blue'],[36,'Classic coral red'],[37,'Classic yellow'],[38,'Classic green']])names.set(id,name);
    const rows=[];
    for(const id of catalog.ids){
      const preview=await page.evaluate(async id=>{
        game[2](id);
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        return {id:game[1](),image:document.getElementById('preview').toDataURL('image/png')};
      },id);
      if(preview.id!==id)throw Error(`Skin ${id} selected ${preview.id}`);
      rows.push({id,name:names.get(id)||`Original skin ${id}`,image:preview.image});
    }
    if(errors.length)throw Error(errors.join('\n'));
    const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
    const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>2017 skin list</title>
<style>body{margin:0;padding:28px;background:#17222e;color:#f5f8fa;font:16px system-ui,sans-serif}main{max-width:1400px;margin:auto}h1{margin:0 0 8px;font-size:28px}p{color:#b8c8d8;margin:0 0 24px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px}article{background:#243343;border:1px solid #405469;border-radius:10px;padding:12px;break-inside:avoid}img{width:100%;height:64px;object-fit:contain}strong{color:#ffc35c}span{display:block;margin-top:4px}a{color:#7dd7ff}</style>
<main><h1>2017 skins — ${rows.length} available</h1><p>Tell me the IDs to remove, for example “remove #12, #48 and #105”. Numbers are the saved skin IDs; gaps belong to skins already removed. Original skins without known names use their IDs. Added names are descriptive labels. <a href="/">Back to game</a></p><div class="grid">${rows.map(s=>`<article data-skin-id="${s.id}"><strong>#${s.id}</strong><span>${escape(s.name)}</span><img alt="Skin ${s.id}: ${escape(s.name)}" src="${s.image}"></article>`).join('')}</div></main></html>`;
    fs.writeFileSync(path.join(root,'public/skin-list.html'),html);
    fs.writeFileSync(path.join(root,'SKINS.md'),'# 2017 skin list\n\nVisual previews: http://localhost:3000/skin-list.html\n\nUse these saved IDs when requesting removals. Gaps are skins already removed; original names are not known.\n\n'+rows.map(s=>`- **#${s.id}** — ${s.name}`).join('\n')+'\n');
    await page.goto('http://localhost:3000/skin-list.html');
    await page.locator('article img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
    await page.screenshot({path:path.join(root,'skin-list.png'),fullPage:true});
    console.log(`Saved ${rows.length} native previews, SKINS.md and skin-list.png`);
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
