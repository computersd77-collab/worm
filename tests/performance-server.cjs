process.env.BOTS ||= '50';
process.env.PORT='3106';
const {server,world}=require('../server.cjs');
// Keep this visual reference fixture independent of the production bot count.
for(const worm of [...world.worms.values()].slice(50))world.worms.delete(worm.id);
world.food.clear();world.balance.foodCount=5000;world.balance.powerupCount=30;
world.controls.botsFrozen=true;
for(const w of world.worms.values()){w.invincible=true;world.resizeWorm(w,1000);}
const step=world.step;
world.step=()=>{for(const w of world.worms.values())w.invincible=true;step();};
server.listen(3106,'127.0.0.1');
