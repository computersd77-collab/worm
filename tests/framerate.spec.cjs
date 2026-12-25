const {test,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path');
const reference=require('./renderer-reference.cjs');

test('measure real animation-frame throughput with original and optimized drawing',async({page})=>{
  test.setTimeout(120000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const source=fs.readFileSync(path.join(__dirname,'../public/original-game.js'),'utf8').replaceAll('if(this===Wt||window.localHitboxes)','if(this===Wt||window.localHitboxes||window._fpsBaseline)');
  await page.route('**/original-game.js',route=>route.fulfill({contentType:'text/javascript',body:source.replace('function V(t){',reference.replace('function V(t){','function VBefore(t){')+'function V(t){if(window._fpsBaseline)return VBefore(t);')}));
  await page.goto('http://127.0.0.1:3106');
  await expect(page.locator('#play')).toBeEnabled();await page.locator('#play').click();
  await expect(page.locator('#menu')).toBeHidden();
  await page.keyboard.press('F2');await page.locator('#admin-score').fill('10000');
  await page.locator('#admin-set-score').click();await expect(page.locator('#admin-message')).toContainText('10,000');await page.keyboard.press('F2');
  const results=[];
  for(const baseline of [true,false,true,false]){
    const sample=await page.evaluate(async baseline=>{
      window._fpsBaseline=baseline;
      const times=[];let previous;
      await new Promise(resolve=>{
        let count=0;
        function frame(t){if(previous!==undefined&&count>4)times.push(t-previous);previous=t;if(++count>=25)resolve();else requestAnimationFrame(frame);}
        requestAnimationFrame(frame);
      });
      const sorted=times.slice().sort((a,b)=>a-b);
      return {baseline,frames:times.length,meanFrameMs:times.reduce((a,b)=>a+b)/times.length,medianFrameMs:sorted[Math.floor(sorted.length/2)]};
    },baseline);
    results.push({...sample,fps:1000/sample.meanFrameMs});
  }
  fs.writeFileSync('test-results/framerate-performance.json',JSON.stringify(results,null,2));
  expect(results.every(r=>Number.isFinite(r.fps)&&r.fps>0)).toBe(true);
  expect(errors).toEqual([]);
});
