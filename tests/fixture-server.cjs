process.env.BOTS ||= '50';
process.env.PORT = '3101';
// An isolated real server for reproducible browser tests. No cheat HTTP routes.
const { server, world } = require("../server.cjs");
world.worms.clear();
world.food.clear();
world.balance.foodCount = 0;
for (let id = 0; id < 8; id++)
  world.addFood({ x: 1.5 + id * 2, y: 0 }, 0.65, 81 + id, 0);
let killerId = null,
  target = null,
  activatedAt = null;
const step = world.step;
world.step = () => {
  step();
  const player = [...world.worms.values()].find(
    (w) => !w.bot && w.name !== "Target",
  );
  if (player && !killerId) {
    killerId = player.id;
    target = world.spawn("Target", 0, false, { x: 30, y: 30, mass: 3 });
  }
  if (player && world.has(player, 5) && activatedAt === null)
    activatedAt = world.ticks;
  if (activatedAt !== null && world.ticks === activatedAt + 10 && target) {
    world.kill(target, player, true);
    target = null;
  }
};
server.listen(3101, "127.0.0.1");
