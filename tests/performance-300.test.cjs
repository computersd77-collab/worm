const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const {SpatialGrid}=require('../spatial-grid.cjs'),{wormBounds,inNetworkView}=require('../network-view.cjs');
const {createWorld,BALANCE}=require('../simulation.cjs');
const {FoodMap}=require('../food-map.cjs');
const {createMinimapWorker}=require('../minimap-worker.cjs');
const {minimapPacket}=require('../minimap.cjs'),{shape}=require('../simulation.cjs');

test('incremental food-cell snapshots update modified cells and preserve untouched arrays',()=>{
  const food=new FoodMap(),a={id:1,x:0,y:0},b={id:2,x:32,y:0};
  food.set(1,a);food.set(2,b);
  const grid=food.snapshotQueryGrid(),unchanged=grid.get('2,0'),oldCell=grid.get('0,0');
  food.set(3,{id:3,x:1,y:0});
  assert.deepEqual(oldCell,[a],'a tick snapshot must remain stable until refreshed');
  assert.equal(food.snapshotQueryGrid(),grid);
  assert.equal(grid.get('2,0'),unchanged);
  assert.equal(grid.get('0,0').length,2);
  food.delete(2);food.snapshotQueryGrid();assert.equal(grid.has('2,0'),false);
  food.clear();assert.equal(food.snapshotQueryGrid().size,0);
});

test('food delta queries preserve exactly the original visibility and insertion order',()=>{
  const food=new FoodMap();
  for(let i=0;i<1000;i++)food.set(i,{id:i,x:i%40-20,y:Math.floor(i/40)-12});
  const known=new Set(Array.from({length:1000},(_,i)=>i).filter(i=>i%7));
  for(const reach of [2,15,100])assert.deepEqual(food.querySquare(0,0,reach,known),food.querySquare(0,0,reach).filter(f=>!known.has(f.id)));
});

test('fine pickup grid retains coarse-cell and insertion order after replacements and deletion',()=>{
  const food=new FoodMap();
  for(let i=0;i<500;i++)food.set(i,{id:i,x:(i%25-12)*.7,y:(Math.floor(i/25)-10)*.7});
  food.delete(10);food.set(20,{id:20,x:.2,y:.3});
  const expected=[...food.values()].filter(f=>Math.floor(f.x/16)>=-1&&Math.floor(f.x/16)<=0&&Math.floor(f.y/16)>=-1&&Math.floor(f.y/16)<=0&&Math.floor(f.x/2)>=-2&&Math.floor(f.x/2)<=1&&Math.floor(f.y/2)>=-2&&Math.floor(f.y/2)<=1);
  const order=new Map([...food.keys()].map((id,i)=>[id,i]));
  expected.sort((a,b)=>Math.floor(a.x/16)-Math.floor(b.x/16)||Math.floor(a.y/16)-Math.floor(b.y/16)||order.get(a.id)-order.get(b.id));
  assert.deepEqual(food.queryPickups(0,0,.7,3),expected);
  food.clear();assert.deepEqual(food.queryPickups(0,0,.7,3),[]);
});

test('collecting a magnet still extends collection immediately within the same tick',()=>{
  const world=createWorld({populate:false,balance:{bots:0,foodCount:0,powerupCount:0}});
  const w=world.spawn('Magnet collector',0,false,{x:0,y:0,invincible:true});world.food.clear();
  for(let i=0;i<20;i++)world.addFood({x:i*20-200,y:100+(i%3)*50},.3,0,.1);
  world.addFood({x:.2,y:0},.65,83,0);
  const sweet=world.addFood({x:2.4,y:0},.3,0,.2);
  world.step();assert.equal(world.eaten.get(sweet.id),w.id);
});

test('background minimap rasterization preserves the exact bitmap and thickness',async()=>{
  const worms=[{mass:.32,body:[{x:0,y:0},{x:-1,y:1},{x:-2,y:0}]},{mass:20000,body:[{x:30,y:20},{x:10,y:20},{x:-20,y:-20}]}];
  let service;
  try{
    const actual=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('Minimap worker timed out')),5000);
      service=createMinimapWorker(packet=>{clearTimeout(timeout);resolve(packet);});
      service.request(worms,500);
    });
    assert.deepEqual(actual,minimapPacket(worms,500,shape));
  }finally{await service?.close();}
});

const geometryBaseline=path.resolve(__dirname,'../.runtime/performance-300/geometry-before.cjs');
test('allocation reductions preserve every spline coordinate exactly',{skip:!fs.existsSync(geometryBaseline)},()=>{
  const old=require(geometryBaseline),current=require('../geometry.cjs');
  let seed=81;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(const length of [1,2,3,10,50,180]){
    const body=Array.from({length},()=>({x:random()*1000-500,y:random()*1000-500}));
    assert.deepEqual(current.visibleSpine(body),old.visibleSpine(body));
  }
});

test('spatial broad phase includes boundary contacts, swept paths and oversized bodies in stable order',()=>{
  const grid=new SpatialGrid();
  grid.insert(0,{minX:11.9,maxX:12.1,minY:0,maxY:3},.5);
  grid.insert(1,{minX:100,maxX:101,minY:100,maxY:101});
  grid.insert(2,{minX:-1e6,maxX:1e6,minY:-1e6,maxY:1e6});
  assert.deepEqual(grid.query({minX:11,maxX:11,minY:0,maxY:0},.5),[0,2]);
  assert.deepEqual(grid.query({minX:101,maxX:101,minY:101,maxY:101}),[1,2]);
});

test('network visibility includes long tails, zoom and exit hysteresis',()=>{
  const viewer={x:0,y:0,mass:.32};
  assert.equal(inNetworkView(viewer,wormBounds({mass:1,body:[{x:100,y:0},{x:0,y:0}]})),true);
  const box={minX:40,maxX:41,minY:0,maxY:1};
  assert.equal(inNetworkView(viewer,box),false);
  assert.equal(inNetworkView(viewer,box,false,true),true);
  assert.equal(inNetworkView(viewer,box,true),true);
  assert.equal(inNetworkView(viewer,{minX:200,maxX:201,minY:200,maxY:201},true),false);
});

const baseline=path.resolve(__dirname,'../.runtime/performance-300/simulation-before.cjs');
test('optimization preserves exact movement, collision outcomes, food winners and bot choices', {skip:!fs.existsSync(baseline)},()=>{
  const file=path.resolve(__dirname,'../simulation-performance-reference.cjs'),reference=new Module(file,module);
  reference.filename=file;reference.paths=module.paths;reference._compile(require('./spawn-policy-reference.cjs')(fs.readFileSync(baseline,'utf8')),file);
  const make=factory=>{let seed=812;return factory({random:()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),balance:{...BALANCE,bots:55,foodCount:2000,powerupCount:40}});};
  const old=make(reference.exports.createWorld),current=make(createWorld);
  for(const world of [old,current]){
    let i=0;for(const w of world.worms.values())world.resizeWorm(w,1+(i++%8)*5);
    world.spawn('Parity player',32,false,{invincible:true});
  }
  for(let tick=0;tick<440;tick++){
    old.step();current.step();
    const state=world=>[...world.worms.values()].map(w=>({id:w.id,x:w.x,y:w.y,mass:w.mass,target:w.target,body:w.body,kills:w.kills}));
    assert.deepEqual(state(current),state(old),'world at tick '+tick);
    assert.deepEqual([...current.eaten],[...old.eaten],'food winners at tick '+tick);
    assert.deepEqual(current.kills.map(e=>e.victim),old.kills.map(e=>e.victim));
    assert.deepEqual([...current.botRecords],[...old.botRecords],'bot progression at tick '+tick);
    if(tick===240)for(const world of [old,current])world.resetBotProfiles(true);
    if(tick%40===0)for(const world of [old,current])world.spawnBot('Respawn '+tick,32);
  }
});
