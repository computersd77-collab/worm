process.env.BOTS ||= '50';
process.env.PORT = '3102';
// Deterministic arena for checking server/render agreement, without test routes.
const { server, world } = require("../server.cjs");
world.worms.clear();
world.food.clear();
world.balance.foodCount = 0;
const original = world.step;
let playerId;
world.step = () => {
  original();
  const player = [...world.worms.values()].find((w) => !w.bot);
  if (player && player.id !== playerId) {
    playerId = player.id;
    world.food.clear();
    player.mass = 20;
    world.addFood({ x: player.x + 4, y: player.y }, 0.65, 81, 0);
    world.addFood({ x: player.x + 8, y: player.y }, 0.65, 82, 0);
  }
};
server.listen(3102, "127.0.0.1");
