const {test}=require('node:test'),assert=require('node:assert/strict');
const {createWorld,shape}=require('../simulation.cjs');
test('border contact uses the forward head circle and leaves no death food',()=>{
  for(const angle of [0,Math.PI]){
    const world=createWorld({populate:false,balance:{foodCount:0,bots:0,normalSpeed:0}});
    const r=shape(20).radius;
    const edge=world.balance.radius-r*(world.balance.headHitRadius+Math.cos(angle)*world.balance.headHitForward);
    const w=world.spawn('Border',0,false,{x:edge-.001,y:0,mass:20,angle});
    world.food.clear();world.step();assert.ok(world.worms.has(w.id),'head circle just inside survives');
    w.x=edge+.001;w.body[0].x=w.x;
    world.step();assert.ok(!world.worms.has(w.id),'touching with the head circle kills even during spawn grace');
    assert.equal(world.kills[0].victim,w.id);assert.equal(world.food.size,0,'border death gives no food');
  }
});
test('initial sweets, bottles, local refills and death food respect the 30-unit border gap',()=>{
  let seed=54;
  const world=createWorld({random:()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),balance:{bots:0,foodCount:1000,powerupCount:20}});
  const check=()=>{assert.ok(world.food.size>0);for(const f of world.food.values())assert.ok(Math.hypot(f.x,f.y)<=world.balance.radius-30);};
  check();
  assert.equal(world.addFood({x:world.balance.radius-15,y:0}),undefined);
  const w=world.spawn('Edge supplies',0,false,{x:world.balance.radius-10,y:0,mass:20,invincible:true});
  world.food.clear();for(let i=0;i<40;i++)world.step();check();
  world.kill(w);check();assert.ok([...world.food.values()].some(f=>f.source==='death'),'normal kills still drop food');
});
