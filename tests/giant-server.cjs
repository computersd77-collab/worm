process.env.BOTS ||= '50';
process.env.PORT='3105';
const {server,world}=require('../server.cjs');
world.worms.clear();world.food.clear();world.balance.foodCount=0;world.balance.powerupCount=0;
const giant=world.spawn('Giant reference',0,true,{x:80,y:0,mass:2400000,invincible:true});
const original=world.step;
world.step=()=>{
  for(const w of world.worms.values())w.invincible=true;
  original();
};
server.listen(3105,'127.0.0.1');
