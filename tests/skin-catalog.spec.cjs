const {test,expect}=require('@playwright/test');
const {ids}=require('../public/skin-catalog.js');
test('selector contains only originals and classics and handles a removed saved skin',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('skin','75'));
  await page.goto('/');await expect(page.locator('#play')).toBeEnabled();
  expect(await page.evaluate(()=>game[0]())).toEqual(ids);
  expect(await page.evaluate(()=>game[1]())).toBe(0);
  for(const id of ids){
    expect(await page.evaluate(id=>{game[2](id);return game[1]();},id)).toBe(id);
  }
  await page.locator('#previous').click();
  expect(await page.evaluate(()=>game[1]())).toBe(0);
  await page.locator('#next').click();
  expect(await page.evaluate(()=>game[1]())).toBe(38);
  expect(errors).toEqual([]);
});
