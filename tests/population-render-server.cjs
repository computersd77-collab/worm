process.env.BOTS ||= '50';
process.env.PORT='3107';
const originalRandom=Math.random;let seed=571;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const {server,world}=require('../server.cjs');
world.worms.clear();seed=571;
world.food.clear();world.balance.foodCount=5000;world.balance.powerupCount=30;
world.controls.botsFrozen=true;
while(world.worms.size<150)world.spawnBot();
for(const worm of world.worms.values()){worm.invincible=true;world.resizeWorm(worm,1000);}
Math.random=originalRandom;
const step=world.step;
world.step=()=>{for(const worm of world.worms.values())worm.invincible=true;step();};
server.listen(3107,'127.0.0.1');
