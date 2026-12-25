const{test,expect}=require('@playwright/test');
test('death resets the menu and immediate replays survive stale close events and timers',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:3104');await expect(page.locator('#play')).toBeEnabled();
  await expect.poll(()=>page.locator('#background').evaluate(el=>el.width)).toBeGreaterThan(0);
  await expect(page.locator('#leave, #admin-shortcut')).toHaveCount(0);
  await page.locator('#nickname').fill('Menu tester');await page.locator('#play').click();
  await expect(page.locator('#menu')).toBeHidden();
  await page.keyboard.press('F2');await page.locator('#admin-score').fill('25000');await page.locator('#admin-set-score').click();
  await expect(page.locator('#admin-message')).toContainText('25,000');await page.keyboard.press('F2');
  for(let i=0;i<3;i++){
    await expect(page.locator('#result')).toBeVisible({timeout:10000});
    await page.keyboard.press('Escape');await expect(page.locator('#result')).toBeVisible();
    await page.locator('#again').click();
    await expect(page.locator('#menu')).toBeVisible();await expect(page.locator('#result')).toBeHidden();
    await expect(page.locator('#admin-panel')).toBeHidden();await expect(page.locator('#nickname')).toHaveValue('Menu tester');
    await expect(page.locator('#play')).toBeEnabled();
    if(i===2){await page.setViewportSize({width:950,height:700});await page.screenshot({path:'test-results/menu-after-death.png'});}
    await page.locator('#play').click();await expect(page.locator('#menu')).toBeHidden();
  }
  // The old death handler had a delayed five-second socket cleanup.
  await page.waitForTimeout(5500);await expect(page.locator('#menu')).toBeHidden();await expect(page.locator('#result')).toBeHidden();
  await page.keyboard.press('Escape');await expect(page.locator('#menu')).toBeHidden();
  await page.keyboard.press('F2');await expect(page.locator('#admin-panel')).toBeVisible();
  await page.keyboard.press('Escape');await expect(page.locator('#admin-panel')).toBeHidden();
  await expect(page.locator('#menu')).toBeHidden();
  expect(errors).toEqual([]);
});
