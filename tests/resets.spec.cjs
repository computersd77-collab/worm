const {test,expect}=require('@playwright/test');
test('F2 reset scopes preserve other profiles, keep levels on score reset, and reach offline profiles',async({page,browser,request})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const epochs=await (await request.get('/api/profile-epochs')).json();
  const seed=({epochs})=>{
    if(localStorage.getItem('test-profile-seeded'))return;
    localStorage.setItem('test-profile-seeded','yes');
    localStorage.setItem('wormate-profile-epochs',JSON.stringify(epochs));
    localStorage.setItem('wormate-local-profile-v1',JSON.stringify({coins:500,xp:12000,progressionVersion:2,highScore:400000,kills:12,headshots:2,games:20,totalTime:600,bestSurvival:100,registered:new Date().toISOString()}));
  };
  await page.addInitScript(seed,{epochs});
  const otherContext=await browser.newContext();await otherContext.addInitScript(seed,{epochs});
  let other=await otherContext.newPage();
  const profile=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('wormate-local-profile-v1')));
  try{
    await page.goto('/');await other.goto('http://127.0.0.1:3100');
    await expect(page.locator('#play')).toBeEnabled();await expect(other.locator('#play')).toBeEnabled();
    await page.locator('#nickname').fill('Reset tester');await page.locator('#play').click();
    await expect(page.locator('#menu')).toBeHidden();await page.keyboard.press('F2');
    await page.getByText('Arena & practice',{exact:true}).click();await page.locator('#admin-clear-bots').click();
    await page.getByText('Profiles & leaderboard',{exact:true}).click();
    await page.locator('#admin-reset-my-leaders').click();
    await expect(page.locator('#admin-message')).toContainText('Your leaderboard stats reset.');
    const personal=await profile(page),untouched=await profile(other);
    expect(personal.highScore).toBe(0);expect(personal.kills).toBe(0);expect(personal.headshots).toBe(0);
    expect(personal.xp).toBe(12000);expect(personal.coins).toBe(500);
    expect(untouched.highScore).toBe(400000);expect(untouched.kills).toBe(12);
    const ownState=await (await request.get('/api/state')).json();
    expect(ownState.leaderboard.find(row=>row.name==='Reset tester').highScore).toBe(0);
    await page.locator('#admin-reset-profile').click();
    await expect(page.locator('#admin-message')).toContainText('Your profile reset.');
    expect((await profile(page)).xp).toBe(0);expect((await profile(page)).coins).toBe(0);
    expect((await profile(other)).coins).toBe(500);
    await page.locator('#admin-reset-leaders').click();
    await expect(page.locator('#admin-message')).toContainText('Leaderboard scores reset.');
    await expect.poll(async()=>(await profile(other)).highScore,{timeout:10000}).toBe(0);
    expect((await profile(other)).xp).toBe(12000);expect((await profile(other)).coins).toBe(500);
    const state=await (await request.get('/api/state')).json();
    expect(state.leaderboard.every(row=>row.highScore===0)).toBe(true);
    await page.screenshot({path:'test-results/admin-profile-resets.png'});
    // This browser is disconnected during the all-profile reset.
    await other.close();
    await page.locator('#admin-reset-all-profiles').click();
    await expect(page.locator('#admin-message')).toContainText('All profiles reset.');
    const reset=await (await request.get('/api/state')).json();
    expect(reset.leaderboard.filter(row=>row.bot).every(row=>row.level===1&&row.xp===0)).toBe(true);
    other=await otherContext.newPage();await other.goto('http://127.0.0.1:3100');
    await expect.poll(async()=>(await profile(other)).xp).toBe(0);
    expect((await profile(other)).coins).toBe(0);expect((await profile(other)).games).toBe(0);
    // Finishing the pre-reset run must not put old rewards/stats back.
    await page.reload();await expect(page.locator('#play')).toBeEnabled();
    expect((await profile(page)).highScore).toBe(0);expect((await profile(page)).xp).toBe(0);
    expect(errors).toEqual([]);
  }finally{await otherContext.close();}
});
