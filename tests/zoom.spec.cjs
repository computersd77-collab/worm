const {test,expect}=require('@playwright/test');

test('zoom widens the camera, expires and clears cleanly with repeated millisecond frame timestamps',async({page,request})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const now=Date.now.bind(Date);Date.now=()=>Math.floor(now()/50)*50;
    window.invalidFrames=0;
    window.wormateObserveFrame=frame=>{
      window.lastWormFrame=frame;
      if(![frame.x,frame.y,frame.radius,frame.angle,frame.zoom].every(Number.isFinite))window.invalidFrames++;
    };
  });
  await page.goto('http://127.0.0.1:3102');await expect(page.locator('#play')).toBeEnabled();
  await page.locator('#nickname').fill('Zoom camera test');await page.locator('#play').click();
  await expect(page.locator('#menu')).toBeHidden();await page.keyboard.press('F2');
  await page.locator('#admin-god').check();
  await page.locator('#admin-clear-power').click();
  await page.locator('#admin-score').fill('10000');await page.locator('#admin-set-score').click();
  await expect(page.locator('#admin-message')).toContainText('10,000');
  await page.waitForTimeout(3500);
  const before=await page.evaluate(()=>window.lastWormFrame.zoom);
  await page.locator('#admin-power').selectOption('6');await page.locator('#admin-duration').fill('3');
  await page.locator('#admin-give-power').click();
  await expect.poll(()=>page.evaluate(()=>window.lastWormFrame.zoom),{timeout:2800}).toBeLessThan(before*.85);
  const effects=()=>request.get('http://127.0.0.1:3102/api/state').then(r=>r.json()).then(s=>s.players.find(p=>p.name==='Zoom camera test')?.abilities||[]);
  await expect.poll(async()=>(await effects()).some(a=>a.id===6),{timeout:5000}).toBe(false);
  await expect.poll(()=>page.evaluate(()=>window.lastWormFrame.zoom),{timeout:6000}).toBeGreaterThan(before*.9);
  expect(await page.evaluate(()=>window.invalidFrames)).toBe(0);
  expect(errors).toEqual([]);
});
