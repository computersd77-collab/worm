const { test, expect } = require("@playwright/test");
test("F2 panel controls its own moving player and closes with Escape", async ({
  page,
  context,
  request,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator("#play")).toBeEnabled();
  await page.keyboard.press("F2");
  await expect(
    page.getByRole("dialog", { name: "Admin panel", exact:true }),
  ).toBeVisible();
  await expect(page.locator("#admin-set-score")).toBeDisabled();
  await page.keyboard.press("F2");
  await expect(page.locator("#admin-panel")).toBeHidden();
  await page.locator("#nickname").fill("Admin tester");
  await page.locator("#play").click();
  await expect(page.locator("#menu")).toBeHidden();
  await page.keyboard.press("F2");
  await expect(page.locator("#admin-message")).toContainText("Playing");
  await page.locator("#admin-god").check();
  await expect(page.locator("#admin-message")).toContainText("Playing");
  await page.locator("#admin-score").fill("25000");
  await page.locator("#admin-set-score").click();
  await expect(page.locator("#admin-message")).toContainText("25,000");
  await page.locator("#admin-give-power").click();
  await expect(page.locator("#admin-effects")).toContainText("Magnet");
  await expect(page.locator("#admin-effects")).toContainText("×10");
  const state = () => request.get("/api/state").then((r) => r.json());
  let own = (await state()).players.find((p) => p.name === "Admin tester");
  expect(own.score).toBeGreaterThanOrEqual(25000);
  expect(own.abilities.map((a) => a.id)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  await page.locator("#admin-x").fill("10");
  await page.locator("#admin-y").fill("10");
  await page.locator("#admin-teleport").click();
  await expect
    .poll(async () => {
      const p = (await state()).players.find((p) => p.name === "Admin tester");
      return p.x >= 10 && Math.abs(p.y-10)<0.3;
    })
    .toBe(true);
  await page.waitForTimeout(200);
  own = (await state()).players.find((p) => p.name === "Admin tester");
  expect(own.x).toBeGreaterThan(10);
  await page.screenshot({ path: "test-results/admin-panel.png" });
  await page.locator("#admin-clear-power").click();
  await expect(page.locator("#admin-effects")).toHaveText("No active powers");
  await page.locator("#admin-score").fill("-1");
  await page.locator("#admin-set-score").click();
  await expect(page.locator("#admin-message")).toContainText("Enter a number");
  expect(
    (await state()).players.find((p) => p.name === "Admin tester").score,
  ).toBeGreaterThanOrEqual(25000);
  const second = await context.newPage();
  second.on("pageerror", (e) => errors.push(e.message));
  await second.goto("/");
  await expect(second.locator("#play")).toBeEnabled();
  await second.locator("#nickname").fill("Second admin");
  await second.locator("#play").click();
  await expect(second.locator("#menu")).toBeHidden();
  await second.keyboard.press("F2");
  await expect(second.locator("#admin-message")).toContainText("Playing");
  await second.locator("#admin-score").fill("1000");
  await second.locator("#admin-set-score").click();
  await expect(second.locator("#admin-message")).toContainText("1,000");
  expect(
    (await state()).players.find((p) => p.name === "Admin tester").score,
  ).toBeGreaterThanOrEqual(25000);
  await page.bringToFront();
  await page.keyboard.press("Escape");
  await expect(page.locator("#admin-panel")).toBeHidden();
  await expect(page.locator("#menu")).toBeHidden();
  await expect
    .poll(async () => {
      const p = (await state()).players.find((p) => p.name === "Admin tester");
      return Math.hypot(p.x - 10, p.y - 10);
    })
    .toBeGreaterThan(0.2);
  await page.keyboard.press("Escape");
  await expect(page.locator("#menu")).toBeHidden();
  await second.close();
  expect(errors).toEqual([]);
});
test('practice panel manages supplies, bots, infinite boost, and view controls',async({page,request})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');await expect(page.locator('#play')).toBeEnabled();
  await page.locator('#nickname').fill('Practice admin');await page.locator('#play').click();await expect(page.locator('#menu')).toBeHidden();
  await page.keyboard.press('F2');await expect(page.locator('#admin-message')).toContainText('Playing');
  await page.locator('#admin-infinite-boost').check();
  const state=()=>request.get('/api/state').then(r=>r.json());
  await expect.poll(async()=>(await state()).players.find(p=>p.name==='Practice admin')?.infiniteBoost).toBe(true);
  await page.getByText('Arena & practice',{exact:true}).click();
  await page.locator('#admin-freeze-bots').check();await expect.poll(async()=>(await state()).botsFrozen).toBe(true);
  await page.locator('#admin-clear-bots').click();await expect.poll(async()=>(await state()).bots).toBe(0);
  await page.locator('#admin-bot-count').fill('65');
  expect(await page.locator('#admin-bot-count').getAttribute('max')).toBeNull();
  await page.locator('#admin-add-bots').click();await expect.poll(async()=>(await state()).bots).toBe(65);
  const before=(await state()).food;
  await page.locator('#admin-food-count').fill('250');
  await page.locator('#admin-spawn-food').click();await expect.poll(async()=>(await state()).food).toBeGreaterThan(before);
  const bottles=(await state()).pickups;
  await page.locator('#admin-spawn-bottles').click();await expect.poll(async()=>(await state()).pickups).toBeGreaterThan(bottles);
  await page.getByText('View & reset',{exact:true}).click();
  await page.locator('#admin-hitboxes').check();await page.locator('#admin-zoom').press('Home');
  await expect(page.locator('#admin-zoom-value')).toHaveText('50%');
  await page.screenshot({path:'test-results/admin-practice.png'});
  await page.locator('#admin-reset-view').click();await expect(page.locator('#admin-zoom-value')).toHaveText('100%');
  await expect(page.locator('#admin-hitboxes')).not.toBeChecked();
  await page.locator('#admin-reset-player').click();await expect.poll(async()=>(await state()).players.find(p=>p.name==='Practice admin')?.infiniteBoost).toBe(false);
  const saved=(await state()).leaderboard.filter(row=>row.bot);
  await page.locator('#admin-clear-bots').click();await expect.poll(async()=>(await state()).bots).toBe(0);
  const archived=(await state()).leaderboard.filter(row=>row.bot);
  expect(archived).toEqual(expect.arrayContaining(saved));
  await page.keyboard.press('F2');await page.keyboard.press('Escape');expect(errors).toEqual([]);
});
