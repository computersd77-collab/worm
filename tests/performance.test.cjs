const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const {Packet}=require('../packet.cjs'),{Packet:ReferencePacket}=require('./packet-reference.cjs');
const {FoodMap}=require('../food-map.cjs');
const {createWorld,BALANCE}=require('../simulation.cjs');
test('allocation-efficient packets are byte-for-byte identical to the original encoder',()=>{
  const encoded=Type=>{
    const p=new Type(1);
    for(const n of [0,1,127,128,16383,16384,2097151,2097152,0xffffffff])p.count(n);
    for(const n of [-Infinity,-10000,-42.125,0,.32,400,9999,10000,Infinity,NaN])p.coord(n);
    p.text('Hi\u0000\ud83d\ude00\u9ad8').i16(-32768).i16(32767).i32(-2147483648).i32(2147483647);
    for(let i=0;i<2000;i++)p.i32(i).f32(i*.32).u8(i);
    let result;p.send({readyState:1,send:buffer=>{result=Buffer.from(buffer);}});return result;
  };
  assert.deepEqual(encoded(Packet),encoded(ReferencePacket));
});
test('food visibility and tick grids retain exact Map order through replacements, deletions and clears',()=>{
  const indexed=new FoodMap(),reference=new Map();let seed=123;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<1500;i++){
    const id=Math.floor(random()*200);
    if(i%223===222){indexed.clear();reference.clear();}
    else if(i%3===0){indexed.delete(id);reference.delete(id);}
    else{const food={id,x:(random()-.5)*800,y:(random()-.5)*800};indexed.set(id,food);reference.set(id,food);}
    if(i%10)continue;
    const x=(random()-.5)*800,y=(random()-.5)*800,reach=i%20?500:50;
    assert.deepEqual(indexed.querySquare(x,y,reach),[...reference.values()].filter(f=>Math.abs(f.x-x)<reach&&Math.abs(f.y-y)<reach));
    const grid=new Map();for(const f of reference.values()){const key=`${Math.floor(f.x/16)},${Math.floor(f.y/16)}`;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(f);}
    assert.deepEqual([...indexed.snapshotGrid()],[...grid]);
  }
});
const file=path.resolve(__dirname,'../simulation-before-performance.cjs');
const baseline=new Module(file,module);baseline.filename=file;baseline.paths=module.paths;
baseline._compile(require('./spawn-policy-reference.cjs')(fs.readFileSync(path.join(__dirname,'simulation-reference.cjs'),'utf8')),file);
test('performance optimizations preserve full seeded simulation state, AI, pickups and deaths',()=>{
  const snapshot=w=>JSON.stringify({worms:[...w.worms.values()].map(w=>({...w,abilities:[...w.abilities]})),food:[...w.food],eaten:[...w.eaten],kills:w.kills,records:[...w.botRecords]});
  for(const seed of [185,826,6789]){
    const make=fn=>{let state=seed;return fn({random:()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296),balance:{...BALANCE,radius:150,foodCount:800,powerupCount:20,bots:12,localFoodTarget:20}});};
    const worlds=[make(baseline.exports.createWorld),make(createWorld)];
    const players=worlds.map(w=>w.spawn('Performance parity',0,false,{invincible:true}));
    for(let tick=0;tick<300;tick++){
      for(let i=0;i<worlds.length;i++){
        const world=worlds[i],player=players[i];player.target=Math.sin(tick/17)*Math.PI;player.boost=tick%50<15;
        if(tick===70)world.setWormMass(player,1600000);
        if(tick%60===0){const f=world.addFood({x:player.x+.05,y:player.y},.65,81+tick/60,0);if(f)world.consume(player,f);}
        if(tick===200){const bot=[...world.worms.values()].find(w=>w.bot);if(bot){world.kill(bot);world.spawnBot(bot.name,bot.skin);}}
        world.step();
      }
      if(tick%5===0)assert.equal(snapshot(worlds[1]),snapshot(worlds[0]),`seed ${seed}, tick ${tick}`);
    }
  }
});
