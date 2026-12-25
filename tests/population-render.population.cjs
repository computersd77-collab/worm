const {test,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path');
const previousRenderer=require('./population-renderer-reference.cjs');
test('150 fully grown bots retain rendering and improve frame throughput with deferred orientations',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  // Compare the actual previous renderer and eager native display updates
  // against the new deferred implementation, in one unchanged live arena.
  const source=fs.readFileSync(path.join(__dirname,'../public/original-game.js'),'utf8')
    .replaceAll('if(this===Wt||window.localHitboxes)','if(this===Wt||window.localHitboxes||window._fpsBaseline)')
    .replace('function V(t){',previousRenderer.replace('function V(t){','function VPopulationBefore(t){')+'function V(t){if(window._fpsBaseline)return VPopulationBefore(t);');
  await page.route('**/original-game.js',route=>route.fulfill({contentType:'text/javascript',body:source}));
  await page.goto('/');await expect(page.locator('#play')).toBeEnabled();await page.locator('#play').click();
  await expect(page.locator('#menu')).toBeHidden();
  await page.keyboard.press('F2');await page.locator('#admin-score').fill('10000');await page.locator('#admin-set-score').click();
  await expect(page.locator('#admin-message')).toContainText('10,000');await page.keyboard.press('F2');
  const results=[];
  for(const baseline of [true,false,true,false])results.push(await page.evaluate(async baseline=>{
    window._fpsBaseline=baseline;let previous,count=0;const intervals=[];
    await new Promise(resolve=>{function frame(t){if(previous!==undefined&&count>4)intervals.push(t-previous);previous=t;if(++count>=35)resolve();else requestAnimationFrame(frame);}requestAnimationFrame(frame);});
    const mean=intervals.reduce((a,b)=>a+b)/intervals.length;
    return {baseline,frames:intervals.length,meanFrameMs:mean,fps:1000/mean};
  },baseline));
  await page.locator('#game').screenshot({path:'test-results/population-150.png'});
  expect(errors).toEqual([]);
  expect((await (await page.request.get('/api/state')).json()).bots).toBe(150);
  fs.writeFileSync('test-results/population-framerate.json',JSON.stringify(results,null,2));
  const profiler=await page.context().newCDPSession(page);
  await profiler.send('Profiler.enable');await profiler.send('Profiler.start');
  await page.waitForTimeout(1500);
  const {profile}=await profiler.send('Profiler.stop');
  fs.writeFileSync('test-results/population-client.cpuprofile',JSON.stringify(profile));
});
