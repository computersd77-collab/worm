process.env.BOTS ||= '50';
process.env.PORT = '3103';
const { server, world } = require("../server.cjs");
world.worms.clear();
world.food.clear();
world.balance.foodCount = 0;
world.balance.normalSpeed = 0; // Keep the stacked tail inside the screenshot.
const step = world.step;
let start = null,
  created = false;
world.step = () => {
  step();
  const player = [...world.worms.values()].find(
    (w) => w.name === "Food viewer",
  );
  if (!player) return;
  if (start === null) {
    start = world.time;
    world.resizeWorm(player, 40);
    player.invincible = true;
    world.food.clear();
  }
  if (!created && world.time - start > 1) {
    const dead = world.spawn("Reference victim", 0, false, {
      x: player.x + 7,
      y: player.y + 3,
      mass: 250,
    });
    const tailIndex = Math.floor(dead.body.length * .45);
    dead.body = dead.body.map((_, i) => {
      const segment = Math.min(i, tailIndex);
      return {
        x: player.x + 8 - segment * 0.18,
        y: player.y + 3 + Math.sin(segment * 0.06) * 1.2,
      };
    });
    world.kill(dead);
    created = true;
  }
};
server.listen(3103, "127.0.0.1");
