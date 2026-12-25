process.env.BOTS ||= '50';
process.env.PORT = '3104';
const{server,world}=require('../server.cjs');
world.worms.clear();world.food.clear();world.balance.foodCount=0;
const step=world.step,starts=new Map(),generations=new Map();
world.step=()=>{
  if([...world.worms.values()].some(w=>w.name==='Spawn tester'))world.food.clear();
  step();const player=[...world.worms.values()].find(w=>['Menu tester','Profile tester','Death timing'].includes(w.name));
  if(!player)return;
  if(!starts.has(player.id)){const generation=(generations.get(player.name)||0)+1;generations.set(player.name,generation);starts.set(player.id,{time:world.time,generation});}
  const start=starts.get(player.id);
  const timing=player.name==='Death timing';
  if(start.generation<=(timing?1:3)&&world.time-start.time>(timing?1:start.generation===1?3:1))world.kill(player);
};
server.listen(3104,'127.0.0.1');
