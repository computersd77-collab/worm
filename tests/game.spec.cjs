const { test, expect } = require("@playwright/test");
test("original client loads, eats, boosts, shares the arena, dies and can rejoin", async ({
  page,
  context,
  request,
}) => {
  const errors = [],
    external = [],
    failed = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (
      !r.url().startsWith("http://127.0.0.1:3100") &&
      !r.url().startsWith("data:")
    )
      external.push(r.url());
  });
  page.on("response", (r) => {
    if (r.status() >= 400) failed.push(r.url());
  });
  await page.goto("/");
  await expect(page.locator("#play")).toBeEnabled();
  await page.screenshot({ path: "test-results/menu.png" });
  await page.locator("#next").click();
  await page.locator("#nickname").fill("Archive tester");
  await page.mouse.move(1200, 400);
  await page.locator("#play").click();
  await expect(page.locator("#menu")).toBeHidden();
  await page.mouse.move(1201, 400);
  const state = () => request.get("/api/state").then((r) => r.json());
  const player = async () =>
    (await state()).players.find((p) => p.name === "Archive tester");
  const first = await player();
  expect(first).toBeTruthy();
  await expect
    .poll(async () => (await player())?.x, { timeout: 6000 })
    .toBeGreaterThan(first.x + 2);
  await expect
    .poll(async () => (await player())?.score, { timeout: 6000 })
    .toBeGreaterThan(first.score);
  // Ensure the boost-duration check has enough mass regardless of nearby bots.
  await page.keyboard.press('F2');
  await page.locator('#admin-score').fill('1000');
  await page.locator('#admin-set-score').click();
  await expect(page.locator('#admin-message')).toContainText('1,000');
  await page.keyboard.press('F2');
  await page.mouse.move(1201,400);
  await page.mouse.down();
  await expect.poll(async () => (await player())?.boost).toBe(true);
  const startX = (await player()).x;
  await page.waitForTimeout(1000);
  expect((await player()).x - startX).toBeGreaterThan(5);
  await page.mouse.up();
  await expect.poll(async () => (await player())?.boost).toBe(false);
  const second = await context.newPage();
  second.on("pageerror", (e) => errors.push(e.message));
  await second.goto("/");
  await expect(second.locator("#play")).toBeEnabled();
  await second.locator("#nickname").fill("Second tab");
  await second.locator("#play").click();
  await expect(second.locator("#menu")).toBeHidden();
  await expect
    .poll(async () => (await state()).players.filter((p) => !p.dead).length)
    .toBe(2);
  await page.bringToFront();
  await page.screenshot({ path: "test-results/gameplay.png" });
  // Exercise the real wall without crossing the full arena.
  await page.keyboard.press('F2');
  const radius=(await state()).arenaRadius;
  await page.locator('#admin-x').fill(String(radius - 12));
  await page.locator('#admin-y').fill('0');
  await page.locator('#admin-teleport').click();
  await expect.poll(async () => (await player())?.x).toBeGreaterThan(radius - 13);
  await page.keyboard.press('F2');
  await page.mouse.move(1250, 400);
  await expect(page.locator("#result")).toBeVisible({ timeout: 25000 });
  await page.locator("#again").click();
  await expect(page.locator("#menu")).toBeVisible();
  await page.locator("#play").click();
  await expect(page.locator("#menu")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.locator("#menu")).toBeHidden();
  await second.close();
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
  expect(failed).toEqual([]);
});
