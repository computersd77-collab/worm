const {test,expect}=require('@playwright/test');
test('leaderboard mass updates during growth and retains all digits in large values',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const draw=CanvasRenderingContext2D.prototype.fillText;
    window.drawnLargeScores=[];
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){
      if(/^\d{5,}$/.test(String(text))){window.drawnLargeScores.push(String(text));if(window.drawnLargeScores.length>100)window.drawnLargeScores.shift();}
      return draw.call(this,text,...args);
    };
  });
  await page.goto('/');await expect(page.locator('#play')).toBeEnabled();
  await page.locator('#play').click();await expect(page.locator('#menu')).toBeHidden();
  await page.keyboard.press('F2');await page.locator('#admin-god').check();
  for(const score of [10000,20000]){
    await page.evaluate(()=>window.drawnLargeScores.length=0);
    await page.locator('#admin-score').fill(String(score));await page.locator('#admin-set-score').click();
    await expect.poll(()=>page.evaluate(score=>window.drawnLargeScores.some(text=>Number(text)>=score),score)).toBe(true);
  }
  const huge=999999999999999;
  // Supply the boundary value immediately before HUD drawing, so concurrent
  // real server packets cannot replace the test value before it is rendered.
  await page.evaluate(score=>{window.wormateObserveFrame=()=>window.wormateSetLeaderboard({online:1,rank:1,rows:[{id:0,name:'Large score',skin:0,score}]});},huge);
  await expect.poll(()=>page.evaluate(score=>window.drawnLargeScores.includes(String(score)),huge)).toBe(true);
  await page.evaluate(()=>delete window.wormateObserveFrame);
  expect(errors).toEqual([]);
});
