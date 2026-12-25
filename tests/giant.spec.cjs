const {test,expect}=require('@playwright/test');
test('giant worms keep finite body prediction while moving and boosting above 80m',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    window.giantFrames=[];
    window.wormateObserveFrame=frame=>window.giantFrames.push(frame);
  });
  await page.goto('http://127.0.0.1:3105');
  await expect(page.locator('#play')).toBeEnabled();await page.locator('#play').click();
  await expect(page.locator('#menu')).toBeHidden();
  await page.keyboard.press('F2');
  await page.locator('#admin-score').fill('80000000');await page.locator('#admin-set-score').click();
  await expect(page.locator('#admin-message')).toContainText('80,000,000');
  await page.keyboard.press('F2');await page.mouse.move(1100,400);
  await page.mouse.down();await page.waitForTimeout(2000);await page.mouse.up();
  await page.mouse.move(640,100);await page.waitForTimeout(2000);
  await page.locator('#game').screenshot({path:'test-results/giant-80m.png'});
  const frames=await page.evaluate(()=>window.giantFrames.filter(f=>f.score>79000000));
  expect(frames.length).toBeGreaterThan(30);
  expect(frames.every(f=>[f.x,f.y,f.angle,f.radius].every(Number.isFinite))).toBe(true);
  expect(errors).toEqual([]);
});
