const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createWorld, ABILITIES, PICKUPS,shape } = require("../simulation.cjs");
function arena() {
  return createWorld({ populate: false, balance: { foodCount: 0, bots: 0 } });
}
function advance(world, seconds) {
  for (let i = 0; i < Math.ceil(seconds / world.balance.step); i++)
    world.step();
}
function pickup(world, w, id) {
  const a = ABILITIES[id];
  const f = world.addFood({ x: w.x + 0.03, y: w.y }, 0.65, a.kind, 0);
  world.consume(w, f);
}
test('bottles expire first, sweets next, and death food follows its own timer without awarding food',()=>{
  const world=createWorld({populate:false,random:()=>.5,balance:{foodCount:0,bots:0,foodLifetime:.12,powerupLifetime:.06,deathFoodLifetime:.18}});
  const source=world.spawn('Drops',0,false,{mass:20});world.food.clear();world.kill(source);
  const dead=[...world.food.values()];
  const sweet=world.addFood({x:200,y:0},.3,0,.1);
  const bottle=world.addFood({x:200,y:10},.65,81,0);
  advance(world,.075);
  assert.equal(world.food.has(bottle.id),false);assert.equal(world.food.has(sweet.id),true);
  assert.ok(dead.every(f=>world.food.has(f.id)));assert.equal(world.eaten.size,0);
  advance(world,.075);
  assert.equal(world.food.has(sweet.id),false);assert.ok(dead.every(f=>world.food.has(f.id)));
  advance(world,.075);
  assert.equal(world.food.size,0);assert.equal(world.eaten.size,0);
});
test('expired arena supplies are replaced with fresh sweets and bottles',()=>{
  let seed=192;
  const world=createWorld({balance:{bots:0,foodCount:300,powerupCount:6,foodLifetime:.15,powerupLifetime:.15},random:()=>{
    seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;
  }});
  const original=new Set(world.food.values());
  advance(world,1);
  const fresh=[...world.food.values()];
  assert.equal(fresh.filter(f=>f.kind<81).length,300);
  assert.equal(fresh.filter(f=>f.kind>=81).length,6);
  assert.ok(fresh.every(f=>!original.has(f)&&f.expiresAt>world.time));
});

test('startup bots have varied scores while players, added bots and respawns start at 16',()=>{
  const world=createWorld({random:seededRandom(),balance:{foodCount:0,powerupCount:0,bots:16}});
  assert.equal(world.worms.size,16);
  const bots=[...world.worms.values()];
  assert.ok(bots.every(w=>w.mass*50>=16&&w.mass*50<=250000));
  assert.ok(bots.some(w=>w.mass*50>16));
  for(const w of bots){
    const row=world.botRecords.get(w.name);
    assert.equal(row.highScore,Math.floor(w.mass*50));
    assert.equal(row.earnedScore,0,'initial mass is not earned XP or coins');
    assert.ok(w.body.length>=3);
  }
  assert.equal(world.spawn('Player',0).mass*50,16);
  const added=world.spawnBot();assert.equal(added.mass*50,16);
  added.mass=100;world.kill(added);
  assert.equal(world.spawnBot(added.name,added.skin).mass*50,16);
});

function seededRandom() {
  let seed=12345;
  return () => (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
}

test("populated arena keeps all eight bottles with rarer x5 and x10 supplies", () => {
  const world=createWorld({random:seededRandom(),balance:{bots:0}});
  const sweets=[...world.food.values()].filter(f=>f.kind<81);
  assert.equal(sweets.length,world.balance.foodCount);
  const counts=PICKUPS.map(a=>[...world.food.values()].filter(f=>f.kind===a.kind).length);
  assert.equal(counts.reduce((sum,count)=>sum+count,0),world.balance.powerupCount);
  assert.ok(counts.every(count=>count>0));
  for(const common of counts.slice(0,4)){
    assert.ok(Math.abs(counts[4]/common-.35)<.05);
    assert.ok(Math.abs(counts[5]/common-.15)<.05);
  }
  assert.ok([...world.food.values()].every(f=>Math.hypot(f.x,f.y)<world.balance.radius));
});

test("local spawning restores depleted supplies without guaranteeing every rare bottle or accumulating unlimited items", () => {
  const world=createWorld({populate:false,random:seededRandom(),balance:{foodCount:100,bots:0,powerupCount:12,step:1}});
  const w=world.spawn('Supply test',0);w.adminPaused=true;
  for(let i=0;i<5;i++)world.step();
  const localSweets=()=>[...world.food.values()].filter(f=>f.kind<81&&Math.hypot(f.x-w.x,f.y-w.y)<35);
  const localBottles=()=>[...world.food.values()].filter(f=>f.kind>=81&&Math.hypot(f.x-w.x,f.y-w.y)<45);
  assert.ok(localSweets().length>=280);
  assert.ok(localBottles().length>=world.balance.localPowerupTarget);
  assert.ok(localBottles().length<6,'nearby players no longer replenish six bottles');
  assert.ok(localBottles().every(f=>Math.hypot(f.x-w.x,f.y-w.y)>shape(w.mass).radius+3));
  for(const f of localSweets())world.food.delete(f.id);
  const removed=localBottles()[0];world.food.delete(removed.id);
  for(let i=0;i<5;i++)world.step();
  assert.ok(localSweets().length>=280);
  assert.ok(localBottles().length>=world.balance.localPowerupTarget);
  const count=world.food.size;
  for(let i=0;i<60;i++)world.step();
  assert.equal(world.food.size,count);
  assert.ok(count<=100+2000+12+20);
});

test("death drops and bottles do not count toward the ordinary food supply", () => {
  const world=createWorld({populate:false,random:seededRandom(),balance:{foodCount:100,powerupCount:0,step:1,bots:0}});
  for(let i=0;i<120;i++){
    const f=world.addFood(world.point(),0.3,0,0.1);
    f.source='death';f.expiresAt=100;
  }
  world.step();
  assert.equal([...world.food.values()].filter(f=>f.source!=='death'&&f.kind<81).length,100);
});

test("all six archived pickups activate and expire; duplicates refresh", () => {
  const world = arena(),
    w = world.spawn("Player", 0);
  for (const id of [0, 1, 2]) pickup(world, w, id);
  assert.deepEqual(
    world.abilityState(w).map((a) => a.id),
    [0, 1, 2],
  );
  advance(world, 1);
  const old = w.abilities.get(0);
  pickup(world, w, 0);
  assert.ok(w.abilities.get(0) > old);
  // Stop motion for timer testing; a world boundary must not end the fixture.
  world.balance.normalSpeed = 0;
  advance(world, Math.max(...ABILITIES.slice(0,3).map(a=>a.duration))+1);
  assert.deepEqual(world.abilityState(w), []);
});
test("distinct multipliers stack to 100x food growth without adding pickup mass", () => {
  const world = arena(),
    w = world.spawn("Player", 0);
  let multiplier = 1;
  for (const id of [3, 4, 5]) {
    multiplier *= ABILITIES[id].multiplier;
    const before = w.mass;
    pickup(world, w, id);
    assert.equal(w.mass, before);
    const f = world.addFood({ x: w.x + 0.1, y: w.y }, 0.3, 0, 0.1);
    world.consume(w, f);
    assert.ok(
      Math.abs(w.mass - before - multiplier * 0.1) < 1e-9,
    );
    assert.equal(world.abilityState(w).filter((a) => a.id >= 3).length, id - 2);
  }
});

test("stacked multipliers expire independently and duplicate bottles only refresh their own timer", () => {
  const world = arena(), w = world.spawn("Player", 0);
  world.balance.normalSpeed = 0;
  for (const id of [3, 4, 5]) pickup(world, w, id);
  const eat = (multiplier) => {
    const before = w.mass;
    world.consume(w, world.addFood({x:w.x + 0.1,y:w.y}, 0.3, 0, 0.1));
    assert.ok(Math.abs(w.mass - before - multiplier * 0.1) < 1e-9);
  };
  eat(100);
  advance(world, 1);
  const otherTimers = [w.abilities.get(4), w.abilities.get(5)];
  pickup(world, w, 3);
  assert.equal(w.abilities.get(3), world.time + ABILITIES[3].duration);
  assert.deepEqual([w.abilities.get(4), w.abilities.get(5)], otherTimers);
  eat(100);
  advance(world, ABILITIES[5].duration+0.1-world.time);
  eat(10);
  advance(world, ABILITIES[4].duration+0.1-world.time);
  eat(2);
  advance(world, w.abilities.get(3)+0.1-world.time);
  eat(1);
  assert.deepEqual(world.abilityState(w), []);
});
test("speed pickup adds 25% only while boosting; agility tightens turning without free boost", () => {
  const world = arena(),
    w = world.spawn("Player", 0, false, { mass: 2 });
  world.food.clear();
  w.boost = true;
  const before = w.mass,
    x = w.x;
  world.step();
  assert.equal(w.accelerating, true);
  assert.ok(w.mass < before);
  assert.ok(
    Math.abs(w.x - x - world.balance.boostSpeed * world.balance.step) < 1e-9,
  );
  pickup(world, w, 0);
  const fastX = w.x;
  world.step();
  assert.ok(
    Math.abs(
      w.x - fastX - world.balance.boostSpeed * 1.25 * world.balance.step,
    ) < 1e-9,
  );
  w.boost = false;
  const normalX = w.x;
  world.step();
  assert.equal(w.speed, world.balance.normalSpeed);
  assert.ok(Math.abs(w.x-normalX-world.balance.normalSpeed*world.balance.step)<1e-9);
  w.mass = world.balance.boostFloor;
  w.boost = true;
  world.step();
  assert.ok(!w.accelerating);
  assert.equal(w.speed,world.balance.normalSpeed);
  const plain = arena(),
    agile = arena();
  const a = plain.spawn("Plain", 0, false, { mass: 20 }),
    b = agile.spawn("Agile", 0, false, { mass: 20 });
  plain.food.clear();
  agile.food.clear();
  a.target = b.target = Math.PI / 2;
  pickup(agile, b, 1);
  plain.step();
  agile.step();
  assert.ok(Math.abs(b.angle - 2 * a.angle) < 1e-9);
  b.boost = true;
  const mass = b.mass;
  agile.step();
  assert.ok(b.mass < mass);
});
test("magnet collects distant food and eater attribution survives until broadcast", () => {
  const world = arena(),
    w = world.spawn("Player", 0);
  world.food.clear();
  const f = world.addFood({ x: w.x + 0.4, y: w.y + 2 }, 0.3, 0, 0.5);
  world.step();
  assert.ok(world.food.has(f.id));
  pickup(world, w, 2);
  world.step();
  assert.ok(!world.food.has(f.id));
  assert.equal(world.eaten.get(f.id), w.id);
  assert.equal(w.mass, world.balance.startingMass + 0.5);
});

test('zoom expires independently; mass is instant, preserves the tail and ignores food multipliers',()=>{
  const world=arena(),w=world.spawn('New bottles',0);world.food.clear();
  world.balance.normalSpeed=0;
  pickup(world,w,6);
  assert.equal(world.has(w,6),true);
  for(const id of [3,4,5])pickup(world,w,id);
  const mass=w.mass,body=w.body.map(p=>({...p}));
  world.consume(w,world.addFood({x:w.x+.2,y:w.y},.65,87,0));
  const gained=(w.mass-mass)*50;
  assert.ok(gained>=50&&gained<=200);
  assert.ok(Math.abs(gained-Math.round(gained))<1e-8);
  assert.deepEqual(w.body.slice(0,body.length),body);
  assert.deepEqual(w.body.at(-1),body.at(-1));
  assert.equal(world.abilityState(w).some(a=>a.name==='Mass'),false);
  advance(world,30.1);
  assert.equal(world.has(w,6),false);
  assert.equal(world.has(w,3),true);
});

test('reduced magnet range still attracts nearby food but leaves the old outer fringe alone',()=>{
  const world=arena(),w=world.spawn('Magnet range',0);world.food.clear();
  world.balance.normalSpeed=0;pickup(world,w,2);
  const radius=shape(w.mass).radius;
  const near=world.addFood({x:w.x,y:w.y+radius+.3+2.1},.3,0,.01);
  const far=world.addFood({x:w.x,y:w.y+radius+.3+2.5},.3,0,.01);
  world.step();
  assert.equal(world.food.has(near.id),false);
  assert.equal(world.food.has(far.id),true);
});

test('mass bottles can award both ends of the 50–200 score range',()=>{
  for(const [roll,score] of [[0,50],[.999999,200]]){
    const world=createWorld({populate:false,random:()=>roll,balance:{foodCount:0,bots:0}});
    const w=world.spawn('Mass endpoints',0),before=w.mass;
    world.food.clear();
    world.consume(w,world.addFood({x:w.x+.2,y:w.y},.65,87,0));
    assert.ok(Math.abs((w.mass-before)*50-score)<1e-8);
  }
});
test("head-on collisions resolve from one snapshot and do not depend on iteration order", () => {
  for (const reverse of [false, true]) {
    const world = arena();
    const a = world.spawn("A", 0, false, {
      x: -0.1,
      y: 0,
      angle: 0,
      age: 4,
      mass: 1,
    });
    const b = world.spawn("B", 0, false, {
      x: 0.1,
      y: 0,
      angle: Math.PI,
      age: 4,
      mass: 1,
    });
    world.food.clear();
    if (reverse) {
      world.worms.delete(a.id);
      world.worms.set(a.id, a);
    }
    world.step();
    assert.equal(world.worms.size, 0);
    assert.equal(world.kills.length, 2);
  }
});
test('headshots favour the worm nearer the border regardless of size or iteration order',()=>{
  for(const side of [-1,1])for(const reverse of [false,true]){
    const world=arena();
    const outer=world.spawn('Outer',0,false,{x:side*10.15,y:0,angle:side>0?Math.PI:0,age:4,mass:1});
    const inner=world.spawn('Inner',0,false,{x:side*9.85,y:0,angle:side>0?0:Math.PI,age:4,mass:5});
    world.food.clear();
    if(reverse){world.worms.delete(outer.id);world.worms.set(outer.id,outer);}
    world.step();
    assert.ok(world.worms.has(outer.id));assert.ok(!world.worms.has(inner.id));
    assert.equal(world.kills.find(k=>k.victim===inner.id)?.killer,outer.id);
    assert.equal(world.kills.find(k=>k.victim===inner.id)?.headshot,true);
  }
});
test('approaching head-on worms reach the headshot contact before body collisions',()=>{
  const world=arena();
  const outer=world.spawn('Outer',0,false,{x:12,y:0,angle:Math.PI,age:4,mass:1});
  const inner=world.spawn('Inner',0,false,{x:8,y:0,angle:0,age:4,mass:1});
  world.food.clear();
  for(let i=0;i<40&&world.worms.size===2;i++)world.step();
  assert.ok(world.worms.has(outer.id));assert.ok(!world.worms.has(inner.id));
  assert.equal(world.kills.find(k=>k.victim===inner.id)?.headshot,true);
});
test('fast headshots use border distance at first contact rather than after heads swap places',()=>{
  const world=createWorld({populate:false,balance:{foodCount:0,bots:0,normalSpeed:40}});
  const outer=world.spawn('Outer',0,false,{x:10.5,y:0,angle:Math.PI,age:4,mass:1});
  const inner=world.spawn('Inner',0,false,{x:9.5,y:0,angle:0,age:4,mass:1});
  world.food.clear();world.step();
  assert.ok(outer.x<inner.x,'heads crossed during the tick');
  assert.ok(world.worms.has(outer.id));assert.ok(!world.worms.has(inner.id));
  assert.equal(world.kills.find(k=>k.victim===inner.id)?.killer,outer.id);
});
test("death drops conserve the configured mass share and report kill attribution", () => {
  const world = arena(),
    w = world.spawn("Victim", 0, false, { mass: 20 }),
    killer = world.spawn("Killer", 1);
  world.food.clear();
  world.kill(w, killer, true);
  const value = [...world.food.values()].reduce((sum, f) => sum + f.value, 0);
  assert.ok(value>=20*.55-1e-9 && value<=20*.70+1e-9);
  assert.equal(killer.kills, 1);
  assert.equal(world.kills[0].killer, killer.id);
  assert.equal(world.kills[0].headshot, true);
});
test("boost input cannot skip food between consecutive positions", () => {
  const world = arena(),
    w = world.spawn("Player", 0, false, { mass: 2 });
  world.food.clear();
  world.balance.boostSpeed = 100;
  w.boost = true;
  const f = world.addFood({ x: 1.25, y: 0 }, 0.2, 0, 0.1);
  world.step();
  assert.ok(!world.food.has(f.id));
  assert.equal(world.eaten.get(f.id), w.id);
});
test('near misses outside the solid body survive; crossing its fitted edge kills',()=>{
  const world=arena();world.balance.normalSpeed=0;
  const player=world.spawn('Near miss',0,false,{x:.65,y:0,mass:20,age:5,angle:Math.PI/2});
  const obstacle=world.spawn('Obstacle',0,false,{x:0,y:10,mass:20,age:5});
  world.food.clear();
  obstacle.body=Array.from({length:shape(obstacle.mass).length},(_,i)=>({x:0,y:10-i*.7}));
  world.step();assert.ok(world.worms.has(player.id));
  player.x=.3;player.body[0].x=.3;
  world.step();assert.ok(!world.worms.has(player.id));
  assert.equal(world.kills.find(k=>k.victim===player.id).killer,obstacle.id);
});
test('the thinner body hitbox allows a close pass that the previous thickness would hit',()=>{
  const world=arena();world.balance.normalSpeed=0;
  const radius=shape(20).radius, gap=radius*(world.balance.headHitRadius+(.56+.60)/2);
  const player=world.spawn('Close pass',0,false,{x:gap,y:0,mass:20,age:5,angle:Math.PI/2});
  const obstacle=world.spawn('Body',0,false,{x:0,y:10,mass:20,age:5,invincible:true});
  obstacle.body=obstacle.body.map((_,i)=>({x:0,y:10-i*.7}));world.food.clear();
  world.step();assert.ok(world.worms.has(player.id));
  player.x=radius*(world.balance.headHitRadius+.56)*.98;player.body[0].x=player.x;
  world.step();assert.ok(!world.worms.has(player.id));
});
test('head collision sits ahead of the face and follows the worm heading',()=>{
  for(const [angle,shouldHit] of [[0,true],[Math.PI,false]]){
    const world=arena();world.balance.normalSpeed=0;
    const radius=shape(20).radius;
    const player=world.spawn('Face',0,false,{x:0,y:0,mass:20,age:5,angle});
    const obstacle=world.spawn('Body',0,false,{x:radius*1.1,y:10,mass:20,age:5,invincible:true,adminPaused:true});
    obstacle.body=obstacle.body.map((_,i)=>({x:obstacle.x,y:10-i*.7}));
    world.food.clear();world.step();
    assert.equal(!world.worms.has(player.id),shouldHit);
  }
});
test('the slightly wider head catches contact beyond its previous side edge',()=>{
  const world=arena();world.balance.normalSpeed=0;
  const radius=shape(20).radius;
  const player=world.spawn('Face edge',0,false,{x:radius*.98,y:0,mass:20,age:5,angle:Math.PI/2});
  const obstacle=world.spawn('Body',0,false,{x:0,y:10,mass:20,age:5,invincible:true,adminPaused:true});
  obstacle.body=obstacle.body.map((_,i)=>({x:0,y:10-i*.7}));
  world.food.clear();world.step();assert.ok(!world.worms.has(player.id));
});

test('enlarged head catches a body contact outside the previous 0.56-radius head',()=>{
  const world=arena();world.balance.normalSpeed=0;
  const radius=shape(20).radius,gap=radius*((.56+world.balance.headHitRadius)/2+world.balance.bodyHitRadius);
  const player=world.spawn('Larger head',0,false,{x:gap,y:0,mass:20,age:5,angle:Math.PI/2});
  const obstacle=world.spawn('Body',0,false,{x:0,y:10,mass:20,age:5,invincible:true,adminPaused:true});
  obstacle.body=obstacle.body.map((_,i)=>({x:0,y:10-i*.7}));world.food.clear();world.step();
  assert.ok(!world.worms.has(player.id));assert.equal(world.kills.find(k=>k.victim===player.id)?.killer,obstacle.id);
});
