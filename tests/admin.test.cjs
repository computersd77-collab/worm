const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createWorld } = require("../simulation.cjs");
const { applyAdmin } = require("../admin.cjs");

test('admin accepts counts and grants beyond the previous caps, with random bot names',()=>{
  const world=createWorld({populate:false,balance:{foodCount:0,bots:0}}),w=world.spawn('Admin',0);
  applyAdmin(world,w,{action:'score',value:10000000});
  applyAdmin(world,w,{action:'add-score',value:2000000});
  assert.equal(w.mass*50,12000000);
  applyAdmin(world,w,{action:'power',id:0,duration:3600});
  assert.equal(w.abilities.get(0),3600);
  applyAdmin(world,w,{action:'add-bots',count:65});
  const bots=[...world.worms.values()].filter(p=>p.bot);
  assert.equal(bots.length,65);assert.ok(bots.every(p=>!p.name.startsWith('Practice ')));
  world.food.clear();
  applyAdmin(world,w,{action:'spawn-food',count:13000});
  const before=world.food.size;assert.ok(before>12000);
  applyAdmin(world,w,{action:'spawn-food',count:250});
  assert.ok(world.food.size>before);
  applyAdmin(world,w,{action:'spawn-bottles',count:120});
  const bottles=[...world.food.values()].filter(f=>f.kind>=81);
  assert.equal(bottles.length,120);assert.ok(bottles.every(f=>f.kind<=88));
  applyAdmin(world,w,{action:'clear-bots'});
  assert.ok(world.botRecords.size>=65);
  assert.throws(()=>applyAdmin(world,w,{action:'add-bots',count:Infinity}));
  assert.throws(()=>applyAdmin(world,w,{action:'spawn-food',count:1.5}));
});
test("admin validates numbers, stacks multipliers and shifts the entire body on teleport", () => {
  const world = createWorld({ populate: false, balance: { foodCount: 0 } }),
    w = world.spawn("Admin", 0);
  assert.throws(() => applyAdmin(world, w, { action: "score", value: NaN }));
  assert.throws(() =>
    applyAdmin(world, w, { action: "teleport", x: world.balance.radius, y: world.balance.radius }),
  );
  applyAdmin(world, w, { action: "power", id: 3, duration: 60 });
  applyAdmin(world, w, { action: "power", id: 4, duration: 30 });
  applyAdmin(world, w, { action: "power", id: 5, duration: 10 });
  assert.deepEqual(world.abilityState(w).map((a) => a.id), [3, 4, 5]);
  const before = w.mass;
  world.consume(w, world.addFood({x:w.x + 0.1,y:w.y}, 0.3, 0, 0.1));
  assert.ok(Math.abs(w.mass - before - 10) < 1e-9);
  assert.deepEqual([3, 4, 5].map((id) => w.abilities.get(id)), [60, 30, 10]);
  applyAdmin(world, w, { action: "power", id: "all", duration: 60 });
  assert.deepEqual(
    world.abilityState(w).map((a) => a.id),
    [0, 1, 2, 3, 4, 5, 6],
  );
  const relative = w.body.map((p) => ({ x: p.x - w.x, y: p.y - w.y }));
  applyAdmin(world, w, { action: "teleport", x: 10, y: 10 });
  w.body.forEach((p, i) => {
    assert.ok(Math.abs(p.x - w.x - relative[i].x) < 1e-9);
    assert.ok(Math.abs(p.y - w.y - relative[i].y) < 1e-9);
  });
  const pathBefore=w.body.map(p=>({...p})), tailBefore={...w.body.at(-1)};
  applyAdmin(world, w, { action: "score", value: 25000 });
  assert.equal(w.mass, 500);
  assert.deepEqual(w.body.slice(0,pathBefore.length),pathBefore);
  assert.deepEqual(w.body.at(-1),tailBefore);
});
test('large admin mass grants keep the current curve and position instead of creating a circle',()=>{
  const world=createWorld({populate:false,balance:{foodCount:0,bots:0}});
  const w=world.spawn('Growing admin',0,false,{mass:20,x:300,y:40,angle:.7});
  w.body=w.body.map((_,i)=>({x:w.x-i*.15,y:w.y+Math.sin(i*.1)}));
  const position={x:w.x,y:w.y,angle:w.angle,target:w.target};
  const old=w.body.map(p=>({...p})),tail={...old.at(-1)};
  applyAdmin(world,w,{action:'add-score',value:5000000});
  assert.equal(w.mass*50,5001000);
  assert.deepEqual({x:w.x,y:w.y,angle:w.angle,target:w.target},position);
  assert.deepEqual(w.body[0],old[0]);assert.deepEqual(w.body.at(-1),tail);
  assert.ok(w.body.every(p=>p.x>=tail.x&&p.x<=w.x&&Math.abs(p.y-w.y)<=1));
  applyAdmin(world,w,{action:'score',value:16});
  assert.deepEqual({x:w.x,y:w.y,angle:w.angle,target:w.target},position);
  assert.deepEqual(w.body[0],old[0]);
});
test("open panel keeps the worm moving; protection requires the invincibility option", () => {
  const world = createWorld({ populate: false, balance: { foodCount: 0 } }),
    w = world.spawn("Admin", 0);
  world.food.clear();
  applyAdmin(world, w, { action: "panel", open: true });
  const x = w.x;
  for (let i = 0; i < 150; i++) world.step();
  assert.ok(w.x > x + 10);
  assert.equal(w.adminPaused,false);
  assert.ok(world.worms.has(w.id));
  applyAdmin(world, w, { action: "invincible", enabled: true });
  applyAdmin(world, w, { action: "panel", open: false });
  w.x = world.balance.radius;
  world.step();
  assert.ok(world.worms.has(w.id));
  assert.ok(w.x < world.balance.radius);
  applyAdmin(world,w,{action:'invincible',enabled:false});
  applyAdmin(world,w,{action:'panel',open:true});
  w.x=world.balance.radius;world.step();
  assert.ok(!world.worms.has(w.id));
});
test("practice tools freeze and remove bots, spawn supplies, and enable free boost independently of agility", () => {
  const world = createWorld({ populate: false, balance: { foodCount: 0 } }),
    w = world.spawn("Admin", 0);
  world.food.clear();
  applyAdmin(world, w, { action: "add-bots", count: 5 });
  assert.equal([...world.worms.values()].filter((p) => p.bot).length, 5);
  applyAdmin(world, w, { action: "freeze-bots", enabled: true });
  const bot = [...world.worms.values()].find((p) => p.bot),
    position = { x: bot.x, y: bot.y };
  world.step();
  assert.equal(bot.x, position.x);
  assert.equal(bot.y, position.y);
  applyAdmin(world, w, { action: "spawn-food" });
  assert.equal(world.food.size, 60);
  applyAdmin(world, w, { action: "spawn-bottles" });
  assert.deepEqual([...world.food.values()].filter(f=>f.kind>=81).map(f=>f.kind).sort(),[81,82,83,84,85,86,87,88]);
  applyAdmin(world, w, { action: "clear-food" });
  assert.equal(world.food.size, 0);
  applyAdmin(world, w, { action: "infinite-boost", enabled: true });
  w.boost = true;
  const mass = w.mass;
  world.step();
  assert.equal(w.accelerating, true);
  assert.equal(w.mass, mass);
  applyAdmin(world, w, { action: "clear-bots" });
  assert.equal([...world.worms.values()].filter((p) => p.bot).length, 0);
  assert.equal(world.controls.botsEnabled, false);
  applyAdmin(world, w, { action: "reset" });
  assert.equal(w.mass, world.balance.startingMass);
  assert.equal(w.infiniteBoost, false);
  assert.equal(w.x, 0);
  assert.equal(w.y, 0);
});
