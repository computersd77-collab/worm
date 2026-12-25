const { test, expect } = require("@playwright/test");
test("archived renderer draws a dense glowing death-food trail", async ({
  page,
  request,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:3103");
  await expect(page.locator("#play")).toBeEnabled();
  await page.locator("#nickname").fill("Food viewer");
  await page.locator("#play").click();
  await expect(page.locator("#menu")).toBeHidden();
  await page.mouse.move(1201, 400);
  await page.keyboard.press("F2");
  await expect(page.locator("#admin-message")).toContainText("Playing");
  await expect
    .poll(
      async () =>
        request
          .get("http://127.0.0.1:3103/api/state")
          .then((r) => r.json())
          .then((s) => s.deathFood),
      { timeout: 5000 },
    )
    .toBeGreaterThan(100);
  // Allow the original food fade-in/glow interpolation to reach its visible size.
  await page.waitForTimeout(1000);
  await page
    .locator("#admin-panel")
    .evaluate((el) => (el.style.visibility = "hidden"));
  await page.screenshot({ path: "test-results/death-food.png" });
  expect(errors).toEqual([]);
});
