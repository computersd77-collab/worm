const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {NAMES,botName,botHeading,initialBotScore}=require('../bots.cjs');
const {createWorld}=require('../simulation.cjs');
const {createBotScores}=require('../bot-scores.cjs');

test('background score writes preserve changes arriving during a save and serialize atomic writes',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wormate-async-scores-')),file=path.join(dir,'scores.json');
  let unblock,started;
  const gate=new Promise(resolve=>unblock=resolve),writing=new Promise(resolve=>started=resolve);
  const io={...fs,promises:{...fs.promises,async writeFile(target,data){started();await gate;return fs.promises.writeFile(target,data);}}};
  const store=createBotScores(file,{io});
  try{
    store.records.set('Bot',{name:'Bot',highScore:100});store.markDirty();
    const first=store.flushAsync();await writing;
    store.records.set('Bot',{name:'Bot',highScore:200});store.markDirty();
    assert.equal(store.flush(),false);
    assert.equal(store.flushAsync(),first,'only one atomic save may run at once');
    unblock();await first;
    assert.equal(createBotScores(file).records.get('Bot').highScore,100);
    await store.flushAsync();await store.settle();
    assert.equal(createBotScores(file).records.get('Bot').highScore,200);
  }finally{
    unblock();await store.settle();
    for(const name of [file,file+'.tmp'])if(fs.existsSync(name))fs.unlinkSync(name);fs.rmdirSync(dir);
  }
});

test('startup scores are mostly 16–1000, with fewer large worms and rare giants',()=>{
  let seed=572;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  let common=0,medium=0,large=0,giant=0,fresh=0;
  for(let i=0;i<100000;i++){
    const score=initialBotScore(random);
    assert.ok(Number.isInteger(score)&&score>=16&&score<=250000);
    if(score<=1000)common++;else if(score<=10000)medium++;else large++;
    if(score>50000)giant++;
    if(score===16)fresh++;
  }
  assert.ok(common>94000&&common<96000);
  assert.ok(medium>3500&&medium<4500);
  assert.ok(large>750&&large<1250);
  assert.ok(giant>50&&giant<150);
  assert.ok(fresh>50000&&fresh<55000);
  const rolls=[.999999,.999999];
  assert.equal(initialBotScore(()=>rolls.shift()),250000);
});

test('random bot names stay varied and unique beyond the base name list',()=>{
  const used=[];
  for(let i=0;i<NAMES.length+80;i++)used.push(botName(()=>0.2,used,i));
  assert.equal(new Set(used).size,used.length);
  assert.ok(used.every(name=>name.length<=32&&!name.startsWith('Practice ')));
});
test('bots choose varied destinations, mostly central with occasional outer trips',()=>{
  const headings=[];
  for(const r of [0.1,0.3,0.5,0.7,0.9]){
    const w={x:400,y:0};
    const heading=botHeading(w,{x:410,y:0},0,500,()=>r);
    assert.ok(Number.isFinite(heading));
    if(r>0.7)assert.ok(Math.hypot(w.botGoal.x,w.botGoal.y)>500*0.8);
    headings.push(heading);
    const first=w.botGoal;
    botHeading(w,null,first.until+1,500,()=>r);
    assert.notEqual(w.botGoal,first);
  }
  assert.ok(new Set(headings).size>=4);
});
test('central goals are preferred without locking bots inside a central zone',()=>{
  let seed=185;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  let central=0,outer=0;
  for(let i=0;i<1000;i++){
    const w={x:350,y:0};botHeading(w,null,0,500,random);
    const r=Math.hypot(w.botGoal.x,w.botGoal.y);
    if(r<=210)central++;if(r>400)outer++;
  }
  assert.ok(central>880&&central<980);assert.ok(outer>15);
});
test('grown bots seek multipliers and dead food while fresh bots focus on ordinary sweets',()=>{
  for(const kind of [84,85,86,'death']){
   for(const mass of [.32,1000]){
    const world=createWorld({populate:false,random:()=>.5,balance:{foodCount:0,bots:0}});
    const bot=world.spawn('Forager',0,true,{x:0,y:0,angle:0,mass,invincible:true});
    bot.botGoal={x:-100,y:0,until:100,phase:0,foodInterest:.5};world.food.clear();
    world.addFood({x:0,y:3},.3,0,.01);
    const prized=world.addFood({x:20,y:0},.7,kind==='death'?0:kind,1);
    if(kind==='death'){prized.source='death';prized.collectRadius=.3;}
    world.step();
    if(mass===.32)assert.ok(Math.sin(bot.target)>.8,`fresh bot pursues ordinary food instead of ${kind}`);
    else assert.ok(Math.cos(bot.target)>.9,`grown bot pursues ${kind}`);
   }
  }
});

test('cached food priorities refresh when an existing food changes kind, source or value',()=>{
  const world=createWorld({populate:false,random:()=>.5,balance:{foodCount:0,bots:0,normalSpeed:0}});
  const bot=world.spawn('Metadata forager',0,true,{x:0,y:0,angle:0,mass:1000,invincible:true});
  bot.botGoal={x:-100,y:0,until:100,phase:0,foodInterest:.5};world.food.clear();
  world.addFood({x:0,y:4},.3,0,.01);const other=world.addFood({x:20,y:0},.7,0,.01);
  const think=()=>{bot.botThinkAt=0;world.step();};
  think();assert.ok(Math.sin(bot.target)>.8);
  other.kind=85;think();assert.ok(Math.cos(bot.target)>.9);
  other.kind=0;other.source='death';other.value=100;other.collectRadius=.3;think();assert.ok(Math.cos(bot.target)>.9);
  other.source=undefined;other.value=.01;think();assert.ok(Math.sin(bot.target)>.8);
});
test('players and bots spawn mostly centrally with breathing room between bodies',()=>{
  let seed=871;
  const world=createWorld({populate:false,balance:{foodCount:0,bots:0},random:()=>{
    seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;
  }});
  const all=[];
  for(let i=0;i<80;i++)all.push(world.spawn('Spawn '+i,0,i<50));
  assert.ok(all.filter(w=>Math.hypot(w.x,w.y)<=world.balance.radius*.48).length>56);
  const separations=all.map(w=>Math.min(...all.filter(other=>other!==w).map(other=>Math.hypot(w.x-other.x,w.y-other.y)))).sort((a,b)=>a-b);
  assert.ok(separations[0]>11);assert.ok(separations[40]>20);
});
test('bots in the outer arena can continue outward instead of being forced to the center',()=>{
  const w={x:300,y:0,botGoal:{x:475,y:0,until:100,phase:0,foodInterest:0.5}};
  assert.ok(Math.cos(botHeading(w,{x:310,y:0},0,500,()=>0.5))>0.9);
});
test('bots take a short time to react to a newly appearing body, then steer away',()=>{
  const world=createWorld({populate:false,random:()=>.5,balance:{foodCount:0,bots:0}});
  const bot=world.spawn('Reaction bot',0,true,{x:0,y:0,angle:0,invincible:true});
  bot.botGoal={x:100,y:0,until:100,phase:0,foodInterest:0};world.food.clear();
  world.step();const before=bot.target;
  const obstacle=world.spawn('New obstacle',0,false,{x:50,y:0,adminPaused:true});
  obstacle.body=obstacle.body.map(()=>({x:1.4,y:0}));world.food.clear();
  for(let i=0;i<3;i++)world.step();
  assert.equal(bot.target,before,'bot does not dodge instantly');
  for(let i=0;i<9;i++)world.step();
  assert.ok(Math.cos(bot.target)<-.9,'bot still notices and avoids danger after its reaction delay');
});

test('larger bots notice hazards earlier and reconsider their route sooner',()=>{
  const {shape}=require('../simulation.cjs');
  const targets=[];
  for(const mass of [.32,1000]){
    const world=createWorld({populate:false,random:()=>.5,balance:{foodCount:0,bots:0}});
    const bot=world.spawn('Growing awareness',0,true,{x:0,y:0,angle:0,mass,invincible:true});
    bot.botGoal={x:100,y:0,until:100,phase:0,foodInterest:.5};
    const obstacle=world.spawn('Obstacle',0,false,{x:50,y:0,adminPaused:true});
    const distance=shape(1000).radius+shape(obstacle.mass).radius+2.1;
    obstacle.body=obstacle.body.map(()=>({x:distance,y:0}));
    world.food.clear();world.step();
    targets.push({heading:bot.target,delay:bot.botThinkAt-world.time});
  }
  assert.ok(Math.cos(targets[0].heading)>.9,'fresh bot has not noticed the distant hazard');
  assert.ok(Math.cos(targets[1].heading)<-.9,'grown bot avoids it before touching');
  assert.ok(targets[1].delay<targets[0].delay,'grown bot reacts more frequently');
});
test('bots use short occasional boosts, pay the normal mass cost, and still spend most time cruising',()=>{
  let seed=438;
  const world=createWorld({populate:false,balance:{foodCount:0,bots:0},random:()=>{
    seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;
  }});
  const bot=world.spawn('Casual sprinter',0,true,{x:0,y:0,mass:10,invincible:true});
  world.food.clear();let boosted=0,bursts=0,run=0,longest=0,wasBoosting=false;
  for(let i=0;i<1200;i++){
    world.step();
    if(bot.accelerating){
      boosted++;run++;if(!wasBoosting)bursts++;
      assert.equal(bot.speed,world.balance.boostSpeed);
    }else{longest=Math.max(longest,run);run=0;assert.equal(bot.speed,world.balance.normalSpeed);}
    wasBoosting=bot.accelerating;
  }
  longest=Math.max(longest,run);
  assert.ok(bursts>=2);assert.ok(boosted>0&&boosted<1200*.2);
  assert.ok(longest*world.balance.step<=1.025);
  assert.ok(Math.abs(bot.mass-(10-boosted*world.balance.boostLossPerSecond*world.balance.step))<1e-8);
  assert.ok(Number.isFinite(bot.target));
});
test('bot boosts respect low mass and the freeze-bots control',()=>{
  const world=createWorld({populate:false,balance:{foodCount:0,bots:0},random:()=>.5});
  const bot=world.spawn('Low mass',0,true,{x:0,y:0,mass:world.balance.boostFloor,invincible:true});
  world.food.clear();bot.botBoostAt=0;
  world.step();assert.equal(bot.accelerating,false);
  bot.mass=10;bot.botBoostAt=0;
  world.step();assert.equal(bot.accelerating,true);
  world.controls.botsFrozen=true;
  const before={x:bot.x,y:bot.y,mass:bot.mass};
  world.step();assert.equal(bot.accelerating,false);assert.equal(bot.speed,0);
  assert.deepEqual({x:bot.x,y:bot.y,mass:bot.mass},before);
});
test('bot high scores survive shrinking, death, clearing, and a new score-store instance',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wormate-bots-'));
  const file=path.join(dir,'scores.json');
  try{
    const store=createBotScores(file);
    const world=createWorld({populate:false,balance:{foodCount:0,bots:0},botRecords:store.records,onBotRecord:()=>store.markDirty()});
    const bot=world.spawnBot('Persistent bot',0);bot.adminPaused=true;
    bot.mass=500;world.step();store.flush();
    bot.mass=2;world.kill(bot);store.flush();
    assert.equal(world.botRecords.get(bot.name).highScore,25000);
    const restarted=createBotScores(file);
    assert.equal(restarted.records.get(bot.name).highScore,25000);
    const next=createWorld({populate:false,balance:{foodCount:0,bots:0},botRecords:restarted.records});
    next.spawnBot('Persistent bot',0);
    assert.equal(next.botRecords.get(bot.name).highScore,25000);
  }finally{if(fs.existsSync(file))fs.unlinkSync(file);fs.rmdirSync(dir);}
});

test('temporary Windows save locks preserve the last save and retry without blocking or crashing',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wormate-bot-lock-')),file=path.join(dir,'scores.json');
  try{
    fs.writeFileSync(file,JSON.stringify([{name:'Saved bot',highScore:100}]));
    let clock=1000,attempts=0,warnings=0;
    const io={...fs,renameSync(from,to){if(++attempts<3){const error=new Error('Temporary lock');error.code='EPERM';throw error;}fs.renameSync(from,to);}};
    const store=createBotScores(file,{io,now:()=>clock,onError:()=>warnings++});
    store.records.set('Saved bot',{name:'Saved bot',highScore:500});store.markDirty();
    assert.equal(store.flush(),false);assert.equal(attempts,1);
    assert.equal(createBotScores(file).records.get('Saved bot').highScore,100);
    for(let tick=0;tick<5;tick++)assert.equal(store.flush(),false);
    assert.equal(attempts,1);clock+=250;assert.equal(store.flush(),false);
    clock+=250;assert.equal(store.flush(),true);assert.equal(warnings,1);
    assert.equal(createBotScores(file).records.get('Saved bot').highScore,500);
  }finally{for(const name of [file,file+'.tmp'])if(fs.existsSync(name))fs.unlinkSync(name);fs.rmdirSync(dir);}
});
