const { test, expect } = require("@playwright/test");
test("archived client displays pickup timers and eaten packets with silent kill events", async ({
  page,
  request,
}) => {
  const errors = [],
    packetTypes = [],
    eaten = [],
    timerSamples = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("websocket", (socket) =>
    socket.on("framereceived", (frame) => {
      const data = Buffer.from(frame.payload);
      packetTypes.push(data[0]);
      if (data[0] !== 1) return;
      let pos = 3;
      const count = () => {
        let result = 0,
          byte;
        do {
          byte = data[pos++];
          result = (result << 7) | (byte & 127);
        } while (byte & 128);
        return result;
      };
      const added = count();
      pos += added * 8;
      const removed = count();
      pos += removed * 4;
      const consumed = count();
      for (let i = 0; i < consumed; i++) {
        eaten.push({
          food: data.readInt32BE(pos),
          worm: data.readInt16BE(pos + 4),
        });
        pos += 6;
      }
      const joined = count();
      for (let i = 0; i < joined; i++) {
        pos += 3;
        const length = data[pos++];
        pos += 2 * length;
      }
      const gone = count();
      pos += gone * 2;
      const bodies = count();
      for (let i = 0; i < bodies; i++) {
        pos += 6;
        const points = count();
        pos += points * 6;
      }
      const hidden = count();
      pos += hidden * 2;
      function position() {
        const flags = data[pos++];
        if (flags & 2) pos += 4;
        pos += 6;
        const effects = [];
        const length = count();
        for (let i = 0; i < length; i++) {
          effects.push({ id: data[pos++], elapsed: data[pos++] });
        }
        return effects;
      }
      const updated = count();
      for (let i = 0; i < updated; i++) {
        pos += 2;
        position();
      }
      const effects = position();
      if (effects.length) timerSamples.push(effects);
    }),
  );
  await page.goto("http://127.0.0.1:3101");
  await expect(page.locator("#play")).toBeEnabled();
  await page.locator("#nickname").fill("Power test");
  await page.locator("#play").click();
  await expect(page.locator("#menu")).toBeHidden();
  await page.mouse.move(1201, 400);
  const state = () =>
    request.get("http://127.0.0.1:3101/api/state").then((r) => r.json());
  await expect
    .poll(
      async () => {
        const p = (await state()).players.find((p) => p.name === "Power test");
        return p?.abilities.map((a) => a.id);
      },
      { timeout: 10000 },
    )
    .toEqual([0, 1, 2, 3, 4, 5, 6]);
  await page.screenshot({ path: "test-results/powerups.png" });
  const first = (await state()).players.find((p) => p.name === "Power test");
  expect(first.score).toBeGreaterThanOrEqual(66);
  expect(first.abilities.every((a) => a.fraction > 0 && a.fraction <= 1)).toBe(
    true,
  );
  await expect.poll(()=>packetTypes.includes(6),{timeout:5000}).toBe(true);
  await expect(page.locator("#combat-announcement")).toHaveCount(0);
  expect(packetTypes).toContain(6);
  expect(eaten.length).toBeGreaterThan(0);
  expect(eaten.some((e) => e.worm === first.id)).toBe(true);
  const speedProgress = timerSamples
    .flat()
    .filter((a) => a.id === 0)
    .map((a) => a.elapsed);
  expect(speedProgress[0]).toBeLessThan(10);
  expect(speedProgress.at(-1)).toBeGreaterThan(speedProgress[0]);
  expect(errors).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.locator("#menu")).toBeHidden();
});
