const {test,expect}=require('@playwright/test');
test('native HUD shows exactly 16 after reset, including float32 mass rounding',async({page,request})=>{
  await page.addInitScript(()=>{window.wormateObserveFrame=frame=>window.latestSpawnFrame=frame;});
  await page.goto('http://127.0.0.1:3104');
  await expect(page.locator('#play')).toBeEnabled();
  await page.locator('#nickname').fill('Spawn tester');await page.locator('#play').click();
  await expect(page.locator('#menu')).toBeHidden();await page.keyboard.press('F2');
  await expect(page.locator('#admin-message')).toContainText('Playing');
  await page.getByText('View & reset',{exact:true}).click();
  await page.locator('#admin-reset-player').click();
  await expect.poll(async()=>{
    const state=await (await request.get('http://127.0.0.1:3104/api/state')).json();
    return state.players.find(p=>p.name==='Spawn tester')?.score;
  }).toBe(16);
  await expect.poll(()=>page.evaluate(()=>window.latestSpawnFrame?.score)).toBe(16);
});
