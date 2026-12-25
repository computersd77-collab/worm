const {test,expect}=require('@playwright/test'),fs=require('node:fs'),path=require('node:path');
test('2017 native hidden-body packets and re-entry resync preserve a growing remote worm',async({page,context,request})=>{
  const errors=[],source=fs.readFileSync(path.join(__dirname,'../public/original-game.js'),'utf8').replace('function V(t){','function V(t){window._streamingDebug={own:Wt,peers:Xt};');
  await page.route('**/original-game.js',r=>r.fulfill({contentType:'text/javascript',body:source}));
  async function join(p,name){
    p.on('pageerror',e=>errors.push(e.message));await p.goto('/');await expect(p.locator('#play')).toBeEnabled();
    await p.locator('#nickname').fill(name);await p.locator('#play').click();await expect(p.locator('#menu')).toBeHidden();await p.keyboard.press('F2');await p.locator('#admin-god').check();
  }
  await join(page,'Streaming host');const second=await context.newPage();await join(second,'Streaming peer');
  const host=(await (await request.get('/api/state')).json()).players.find(p=>p.name==='Streaming host');
  await second.locator('#admin-x').fill(String(host.x+10));await second.locator('#admin-y').fill(String(host.y+10));await second.locator('#admin-teleport').click();
  const state=()=>page.evaluate(()=>{const w=Object.values(window._streamingDebug?.peers||{}).find(w=>w.U()==='Streaming peer');return w?{visible:w.J,length:w.ja,x:w.P[0],y:w.P[1]}:null;});
  await expect.poll(async()=>(await state())?.visible).toBe(true);
  await second.locator('#admin-x').fill('300');await second.locator('#admin-y').fill('0');await second.locator('#admin-teleport').click();
  await expect.poll(async()=>(await state())?.visible).toBe(false);
  await second.locator('#admin-score').fill('1000000');await second.locator('#admin-set-score').click();
  // Random central spawns need not be within viewing range of (0,0).
  // Return to the actual viewer to exercise re-entry independently of its spawn.
  const viewer=(await (await request.get('/api/state')).json()).players.find(p=>p.name==='Streaming host');
  await second.locator('#admin-x').fill(String(viewer.x+10));await second.locator('#admin-y').fill(String(viewer.y+10));await second.locator('#admin-teleport').click();
  await expect.poll(async()=>(await state())?.visible).toBe(true);
  await expect.poll(async()=>(await state())?.length).toBe(200);
  await expect.poll(async()=>Math.abs(((await state())?.x??Infinity)-(viewer.x+10))).toBeLessThan(60);
  expect(errors).toEqual([]);await second.close();
});
