const {test,expect}=require('@playwright/test');

for(const [skin,nation] of [[35,'classic-blue'],[36,'classic-red'],[37,'classic-yellow'],[38,'classic-green']]){
test(`${nation} skin appears in the native preview and joins with the correct skin`,async({page,request})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');await expect(page.locator('#play')).toBeEnabled();
  const selected=await page.evaluate(id=>{game[2](id);return {id:game[1](),ids:game[0]()};},skin);
  expect(selected.id).toBe(skin);expect(selected.ids).toContain(skin);
  await page.waitForTimeout(300);
  await page.locator('#preview').screenshot({path:`test-results/skin-${nation}-preview.png`});
  await page.locator('#nickname').fill('Flag skin check');await page.locator('#play').click();
  await expect(page.locator('#menu')).toBeHidden();
  await expect.poll(async()=>{
    const state=await (await request.get('/api/state')).json();
    return state.players.find(w=>w.name==='Flag skin check')?.skin;
  }).toBe(skin);
  await page.keyboard.press('F2');await page.locator('#admin-god').check();
  await page.locator('#admin-score').fill('50000');await page.locator('#admin-set-score').click();
  await expect(page.locator('#admin-message')).toContainText('50,000');
  await page.keyboard.press('F2');await page.mouse.move(640,100);
  await page.waitForTimeout(1600);
  await page.screenshot({path:`test-results/skin-${nation}-game.png`});
  expect(errors).toEqual([]);
});
}

