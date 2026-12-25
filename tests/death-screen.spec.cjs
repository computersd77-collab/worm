const {test,expect}=require('@playwright/test');
test('death waits three seconds then fades in while the arena keeps rendering and streaming',async({page,request})=>{
  let packets=0,closed=false;
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('websocket',ws=>{ws.on('framereceived',()=>packets++);ws.on('close',()=>closed=true);});
  await page.addInitScript(()=>{
    window.arenaFrames=0;window.wormateObserveFrame=()=>window.arenaFrames++;
    addEventListener('wormate:session',e=>{if(e.detail.final)window.diedAt=performance.now();});
  });
  await page.goto('http://127.0.0.1:3104');await expect(page.locator('#play')).toBeEnabled();
  await page.locator('#nickname').fill('Death timing');await page.locator('#play').click();
  await expect.poll(()=>page.evaluate(()=>!!window.diedAt)).toBe(true);
  await page.waitForTimeout(2000);await expect(page.locator('#result')).toBeHidden();
  await expect(page.locator('#result')).toBeVisible({timeout:2500});
  const reveal=await page.evaluate(()=>({elapsed:performance.now()-window.diedAt,animation:getComputedStyle(document.getElementById('result')).animationName}));
  expect(reveal.elapsed).toBeGreaterThanOrEqual(2900);expect(reveal.animation).toBe('death-reveal');
  const frames=await page.evaluate(()=>window.arenaFrames),before=packets;
  const ticks=(await (await request.get('http://127.0.0.1:3104/api/state')).json()).ticks;
  await page.waitForTimeout(5500);
  expect(packets).toBeGreaterThan(before+20);expect(closed).toBe(false);
  expect(await page.evaluate(()=>window.arenaFrames)).toBeGreaterThan(frames+20);
  expect((await (await request.get('http://127.0.0.1:3104/api/state')).json()).ticks).toBeGreaterThan(ticks+40);
  await expect(page.locator('#result')).toHaveCSS('opacity','1');
  await page.screenshot({path:'test-results/live-death-screen.png'});
  await page.locator('#again').click();await expect(page.locator('#menu')).toBeVisible();
  await page.locator('#play').click();await expect(page.locator('#menu')).toBeHidden();
  await expect(page.locator('#result')).toBeHidden();expect(errors).toEqual([]);
});
