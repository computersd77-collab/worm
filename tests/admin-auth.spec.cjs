const {test,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path');
test('only the signed-in remote browser can use admin commands, including after reconnecting',async({browser})=>{
  const context=await browser.newContext({extraHTTPHeaders:{'x-forwarded-for':'203.0.113.10'}});
  const stranger=await browser.newContext({extraHTTPHeaders:{'x-forwarded-for':'203.0.113.11'}});
  const owner=await context.newPage(),guest=await stranger.newPage();
  const errors=[];owner.on('pageerror',e=>errors.push(e.message));guest.on('pageerror',e=>errors.push(e.message));
  try{
    await owner.goto('http://127.0.0.1:3100');await expect(owner.locator('#play')).toBeEnabled();
    await owner.keyboard.press('F2');await expect(owner.locator('#admin-login')).toBeVisible();
    await owner.locator('#admin-key').fill('incorrect');await owner.locator('#admin-sign-in').click();
    await expect(owner.locator('#admin-login-message')).toHaveText('Incorrect admin key.');
    const key=fs.readFileSync(path.join(__dirname,'../.data/admin-key-3100.txt'),'utf8').trim();
    await owner.locator('#admin-key').fill(key);await owner.locator('#admin-sign-in').click();
    await expect(owner.locator('#admin-panel')).toBeVisible();await owner.keyboard.press('F2');
    await owner.locator('#nickname').fill('Remote owner');await owner.locator('#play').click();
    await expect(owner.locator('#menu')).toBeHidden();await owner.keyboard.press('F2');
    await owner.locator('#admin-god').check();await owner.locator('#admin-score').fill('54321');await owner.locator('#admin-set-score').click();
    await expect(owner.locator('#admin-message')).toContainText('54,321');
    await guest.goto('http://127.0.0.1:3100');await expect(guest.locator('#play')).toBeEnabled();
    await guest.locator('#nickname').fill('Remote guest');await guest.locator('#play').click();await expect(guest.locator('#menu')).toBeHidden();
    const denied=await guest.evaluate(()=>new Promise(resolve=>{
      addEventListener('wormate:admin',e=>resolve(e.detail),{once:true});
      socket.send(JSON.stringify({type:'admin',action:'score',value:999999,adminToken:'forged'}));
    }));
    expect(denied.ok).toBe(false);expect(denied.error).toContain('private admin key');
    await guest.keyboard.press('F2');await expect(guest.locator('#admin-login')).toBeVisible();await expect(guest.locator('#admin-panel')).toBeHidden();
    const access=await (await stranger.request.get('http://127.0.0.1:3100/api/access')).json();expect(access).toEqual({admin:false});
    await owner.reload();await expect(owner.locator('#play')).toBeEnabled();await owner.keyboard.press('F2');
    await expect(owner.locator('#admin-panel')).toBeVisible();await expect(owner.locator('#admin-login')).not.toBeVisible();
    expect(errors).toEqual([]);
  }finally{await context.close();await stranger.close();}
});
