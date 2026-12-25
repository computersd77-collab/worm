const { test, expect } = require("@playwright/test");
const {BALANCE}=require('../simulation.cjs');
test("speed potion is visible, client stays aligned, and agility responds promptly", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.wormateObserveFrame = (frame) => (window.latestWormFrame = frame);
  });
  await page.goto("http://127.0.0.1:3102");
  await expect(page.locator("#play")).toBeEnabled();
  await page.locator("#nickname").fill("Movement test");
  await page.locator("#play").click();
  await expect(page.locator("#menu")).toBeHidden();
  await page.mouse.move(1201, 400);
  // A small movement of the pointer must not jump to the legacy 2.8° step.
  await page.mouse.move(1201, 398);
  const sample = () =>
    page.evaluate(async () => {
      const state = await fetch("/api/state").then((r) => r.json());
      return {
        player: state.players.find((p) => p.name === "Movement test"),
        frame: window.latestWormFrame,
      };
    });
  await expect
    .poll(async () => (await sample()).player?.abilities.map((a) => a.id), {
      timeout: 6000,
    })
    .toEqual([0, 1]);
  await expect
    .poll(
      async () => Math.abs((await sample()).player.angle - Math.atan2(-2, 561)),
      { timeout: 1000 },
    )
    .toBeLessThan(0.002);
  await page.mouse.move(1201, 400);
  const samples = [];
  for (let i = 0; i < 12; i++) {
    samples.push(await sample());
    await page.waitForTimeout(40);
  }
  expect(samples.every((s) => s.player.speed === BALANCE.normalSpeed)).toBe(true);
  expect(
    Math.max(
      ...samples.map((s) =>
        Math.hypot(s.player.x - s.frame.x, s.player.y - s.frame.y),
      ),
    ),
  ).toBeLessThan(0.5);
  await page.mouse.down();
  await expect.poll(async () => (await sample()).player.speed).toBe(BALANCE.boostSpeed*1.25);
  const boosted=[];
  for(let i=0;i<8;i++){boosted.push(await sample());await page.waitForTimeout(40);}
  expect(Math.max(...boosted.map(s=>Math.hypot(s.player.x-s.frame.x,s.player.y-s.frame.y)))).toBeLessThan(0.5);
  await page.mouse.up();
  await expect.poll(async () => (await sample()).player.speed).toBe(BALANCE.normalSpeed);
  // A quarter turn must start promptly instead of waiting for a 100 ms input poll.
  await page.mouse.move(640, 10);
  await expect
    .poll(async () => (await sample()).player.angle, {
      timeout: 500,
      intervals: [25],
    })
    .toBeLessThan(-0.5);
  await page.screenshot({ path: "test-results/movement.png" });
  await page.mouse.move(640, 400);
  const angle = (await sample()).player.angle;
  await page.waitForTimeout(300);
  expect(Math.abs((await sample()).player.angle - angle)).toBeLessThan(1.5);
  expect(errors).toEqual([]);
  await page.keyboard.press("Escape");
});
