const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createWorld, shape, deathFoodReach } = require("../simulation.cjs");

test('low-score deaths leave smaller faint-glow sweets without reducing their food value',()=>{
  for(const score of [10,16,100,500,501,2000]){
    let seed=123;
    const world=createWorld({populate:false,balance:{foodCount:0},random:()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)});
    const w=world.spawn('Small victim',0,false,{mass:score/50});
    world.food.clear();world.kill(w);
    const drops=[...world.food.values()];
    assert.ok(drops.length>0);
    assert.ok(drops.reduce((sum,f)=>sum+f.value,0)>=score/50*.55-1e-8 && drops.reduce((sum,f)=>sum+f.value,0)<=score/50*.70+1e-8);
    if(score<=501){
      assert.ok(drops.every(f=>f.size>=.2&&f.size<.44),'small candy size also limits native glow');
      assert.ok(drops.every(f=>f.collectRadius>=.3&&f.collectRadius<.32),'tiny remains have almost no extra attraction');
    }
    if(score===2000)assert.ok(drops.every(f=>f.size>.68),'larger remains retain the existing glow');
  }
});
test('worms collect their nearest part of a trail without random distant sharing or iteration-order priority',()=>{
  function trial(reverse){
    let seed=291;
    const world=createWorld({populate:false,balance:{foodCount:0,bots:0,normalSpeed:0},random:()=>{
      seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;
    }});
    const near=world.spawn('Near',0,false,{x:2,y:0});
    const far=world.spawn('Far',0,false,{x:5,y:0});
    const outside=world.spawn('Outside',0,false,{x:30,y:0});
    const frozen=world.spawn('Frozen',0,true,{x:1,y:0});world.controls.botsFrozen=true;
    world.food.clear();
    for(let i=0;i<400;i++){
      const f=world.addFood({x:(i<200?0:6)+(i%20)*.04,y:Math.floor((i%200)/20)*.04},1,0,.001);
      f.source='death';f.collectRadius=10;
    }
    if(reverse){world.worms.delete(near.id);world.worms.set(near.id,near);}
    world.step();
    const winners=[...world.eaten.values()];
    assert.equal(winners.length,400);
    const nearCount=winners.filter(id=>id===near.id).length;
    assert.equal(nearCount,200);
    assert.ok(winners.slice(0,200).every(id=>id===near.id));
    assert.ok(winners.slice(200).every(id=>id===far.id));
    assert.ok(winners.every(id=>id!==outside.id&&id!==frozen.id));
    assert.ok(Math.abs(near.mass+far.mass-.64-.4)<1e-9);
    return winners;
  }
  assert.deepEqual(trial(false),trial(true));
});
test('magnet strengthens nearby attraction but cannot steal food being touched by another worm',()=>{
  function winner(nearX,magnet){
    const world=createWorld({populate:false,balance:{foodCount:0,bots:0,normalSpeed:0}});
    const near=world.spawn('Near',0,false,{x:nearX,y:0});
    const other=world.spawn('Magnet',0,false,{x:2.8,y:0});
    if(magnet)other.abilities.set(2,10);
    world.food.clear();
    const f=world.addFood({x:0,y:0},1,0,.1);f.source='death';f.collectRadius=10;
    world.step();return world.eaten.get(f.id)===near.id?'near':'other';
  }
  assert.equal(winner(2,false),'near');
  assert.equal(winner(2,true),'other');
  assert.equal(winner(.4,true),'near');
});
test('death food keeps the stacked tail share instead of redistributing it along the stretched body', () => {
  function trial(stacked) {
    let seed=123;
    const world=createWorld({populate:false,balance:{foodCount:0},random:()=>{
      seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;
    }});
    const w=world.spawn('Stacked victim',0,false,{x:0,y:0,mass:1000});
    const radius=shape(w.mass).radius, tailIndex=Math.floor(w.body.length*.3);
    w.body=w.body.map((_,i)=>({x:-Math.min(i,stacked?tailIndex:Infinity)*radius*2,y:0}));
    const tail={...w.body.at(-1)};
    world.food.clear();world.kill(w);
    const drops=[...world.food.values()];
    return {drops,nearTail:drops.filter(f=>Math.hypot(f.x-tail.x,f.y-tail.y)<radius*1.2),mass:w.mass};
  }
  const stacked=trial(true),stretched=trial(false);
  assert.ok(stacked.drops.length>500,'collapsed segments still produce drops');
  assert.ok(stacked.nearTail.length/stacked.drops.length>.55,'most of the food stays in the stacked tail');
  assert.ok(stretched.nearTail.length/stretched.drops.length<.05,'an ordinary tail does not acquire a fake pile');
  assert.ok(new Set(stacked.nearTail.map(f=>f.id)).size>200,'tail food survives coordinate quantization');
  const share=stacked.drops.reduce((sum,f)=>sum+f.value,0)/stacked.mass;assert.ok(share>=.55-1e-8 && share<=.70+1e-8);
});
test('a fully overlapping worm drops its food at its body, even when that is away from the head position',()=>{
  const world=createWorld({populate:false,balance:{foodCount:0}});
  const w=world.spawn('Overlapping',0,false,{mass:1000});
  w.body=w.body.map(()=>({x:20,y:30}));
  world.food.clear();world.kill(w);
  const radius=shape(w.mass).radius,drops=[...world.food.values()];
  assert.ok(drops.length>100);
  assert.ok(drops.every(f=>Math.hypot(f.x-20,f.y-30)<radius*1.2));
});
test('rapid dead-food growth stacks at the existing tail below and above the segment cap', () => {
  for (const mass of [1, 10000]) {
    const world = createWorld({populate:false,balance:{foodCount:0}});
    const w = world.spawn('Growing',0,false,{mass});
    world.food.clear();
    const before = w.body.map(p=>({...p})), tail = {...before.at(-1)};
    const oldOverlaps = before.filter(p=>Math.hypot(p.x-tail.x,p.y-tail.y)<1e-8).length;
    const f = world.addFood({x:w.x,y:w.y},1,0,mass*3);
    f.source='death';
    world.consume(w,f);
    assert.equal(w.mass,mass*4);
    assert.equal(w.body.length,shape(w.mass).length);
    assert.deepEqual(w.body[0],before[0]);
    assert.deepEqual(w.body.at(-1),tail);
    const overlaps = w.body.filter(p=>Math.hypot(p.x-tail.x,p.y-tail.y)<1e-8).length;
    assert.ok(overlaps>oldOverlaps+5, 'new growth overlaps the old tail');
    w.invincible=true;
    for(let tick=0;tick<80;tick++)world.step();
    assert.ok(w.body.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
    assert.ok(Math.hypot(w.body.at(-1).x-tail.x,w.body.at(-1).y-tail.y)>0, 'tail pulls out as the worm moves');
  }
});
test("death leaves a varied glowing ribbon across the drawn body, conserving mass", () => {
  let seed = 12345;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const world = createWorld({
    populate: false,
    random,
    balance: { foodCount: 0 },
  });
  const w = world.spawn("Victim", 0, false, { x: 0, y: 0, mass: 60 });
  world.food.clear();
  const previousCount = Math.ceil(w.body.length / 2);
  world.kill(w);
  const drops = [...world.food.values()];
  assert.ok(drops.length > previousCount * 2);
  assert.ok(
    drops.every((f) => f.source === "death" && f.kind < 28 && f.size > 0.65),
  );
  assert.ok(new Set(drops.map((f) => f.kind)).size > 10);
  const share=drops.reduce((s,f)=>s+f.value,0)/60;assert.ok(share>=.55-1e-9 && share<=.70+1e-9);
  assert.ok(drops.some((f) => f.y > 0) && drops.some((f) => f.y < 0));
});
test("huge deaths have a bounded number of drops and stay inside the arena", () => {
  const world = createWorld({ populate: false, balance: { foodCount: 0 } }),
    w = world.spawn("Giant", 0, false, { mass: 100000 });
  world.food.clear();
  world.kill(w);
  assert.ok(world.food.size <= 1000 && world.food.size > 100);
  assert.ok(
    [...world.food.values()].every(
      (f) => Math.hypot(f.x, f.y) < world.balance.radius,
    ),
  );
});
test("old death food expires and repeated deaths stay within the drop budget", () => {
  const world = createWorld({
    populate: false,
    balance: { foodCount: 0, deathFoodLifetime: 0.1, deathFoodBudget: 50 },
  });
  const w = world.spawn("Victim", 0, false, { mass: 60 });
  world.food.clear();
  world.kill(w);
  assert.ok(world.food.size <= 50);
  for (let i = 0; i < 5; i++) world.step();
  assert.equal(
    [...world.food.values()].filter((f) => f.source === "death").length,
    0,
  );
});
function collectionTrial(sourceMass,magnet=false,distance=2){
  const world=createWorld({populate:false,balance:{foodCount:0,normalSpeed:0}});
  const source=world.spawn('Source',0,false,{mass:sourceMass});world.food.clear();world.kill(source);
  const food=[...world.food.values()][0];
  const eater=world.spawn('Eater',0,false,{x:food.x,y:food.y-distance});
  world.food.clear();world.food.set(food.id,food);
  if(magnet)eater.abilities.set(2,world.time+10);
  const before=eater.mass;world.step();
  return{eaten:!world.food.has(food.id),range:food.collectRadius,growth:eater.mass-before,expected:food.value,eater:world.eaten.get(food.id),id:eater.id};
}
test('the same small eater collects giant-worm remains farther away than small-worm remains',()=>{
  const small=collectionTrial(.25),large=collectionTrial(10000);
  assert.ok(large.range>small.range);assert.equal(small.eaten,false);assert.equal(large.eaten,true);
  assert.ok(Math.abs(large.growth-large.expected)<1e-9);assert.equal(large.eater,large.id);
});
test('magnet adds reach to dead food and giant sources exceed the former cap',()=>{
  const small=collectionTrial(.25,true),giant=collectionTrial(100000);
  assert.equal(small.eaten,true);assert.ok(giant.range>6);
});

test('large remains can be eaten beyond the old cap while small remains stay local',()=>{
  assert.equal(collectionTrial(100000,false,4.8).eaten,true);
  assert.equal(collectionTrial(.25,false,4.8).eaten,false);
  assert.equal(collectionTrial(100000,false,5.5).eaten,true);
  assert.equal(collectionTrial(100000,false,6.5).eaten,true);
});
test('medium remains also gain a little reach',()=>{
  const oldReach=.3+shape(1000).radius*1.5;
  const distance=oldReach+shape(.32).radius+.1;
  assert.equal(collectionTrial(1000,false,distance).eaten,true);
  assert.equal(collectionTrial(.25,false,distance).eaten,false);
});
test('dead-food reach keeps increasing for bigger worms and distant drops remain collectible',()=>{
  let previous=0;
  for(const mass of [10000,100000,1000000,10000000]){
    const reach=deathFoodReach(mass);
    const inside=collectionTrial(mass,false,reach*.9);
    assert.ok(inside.range>previous);assert.equal(inside.eaten,true);
    assert.ok(Math.abs(inside.growth-inside.expected)<1e-7);
    assert.equal(collectionTrial(mass,false,reach+shape(.32).radius+.1).eaten,false);
    previous=inside.range;
  }
});
test('rich remains can now be collected beyond the previous uncapped reach',()=>{
  const mass=10000, previousReach=.3+shape(mass).radius*1.8;
  const distance=previousReach+shape(.32).radius+.2;
  assert.equal(collectionTrial(mass,false,distance).eaten,true);
  assert.equal(collectionTrial(.25,false,distance).eaten,false);
});
test('ten-million-score remains have useful local reach rather than vacuuming a quarter of the arena',()=>{
  const mass=10000000/50;
  const inside=collectionTrial(mass,false,55);
  assert.ok(inside.range>55&&inside.range<65);assert.equal(inside.eaten,true);
  assert.equal(collectionTrial(mass,false,75).eaten,false);
  assert.equal(collectionTrial(mass,false,495).eaten,false);
  assert.equal(collectionTrial(mass/2,false,245).eaten,false);
  const larger=collectionTrial(mass*2,false,80);
  assert.ok(larger.range>inside.range);assert.equal(larger.eaten,true);
});
