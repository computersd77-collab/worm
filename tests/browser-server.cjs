process.env.BOTS ||= '50';
process.env.PORT='3100';
const {server,world}=require('../server.cjs');
// UI tests share a quiet real arena. Random bot deaths otherwise interrupt
// unrelated form interactions; simulation/AI equivalence has its own tests.
world.worms.clear();
server.listen(3100,'127.0.0.1');
