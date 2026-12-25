const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const {visibleSpine,spineBounds}=require('../geometry.cjs');
const {createWorld,BALANCE}=require('../simulation.cjs');
test('cheap control bounds contain the precise spline including negative-weight overshoot',()=>{
  let seed=19;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let count=0;count<1000;count++){
    const body=Array.from({length:3+count%198},()=>({x:(random()-.5)*800,y:(random()-.5)*800})),box=spineBounds(body);
    for(const p of visibleSpine(body))assert.ok(p.x>=box.minX&&p.x<=box.maxX&&p.y>=box.minY&&p.y<=box.maxY);
  }
});
test('150-bot optimization retains exact AI decisions, pickups, movement, deaths and saved records',()=>{
  const file=path.resolve(__dirname,'../population-reference.cjs'),reference=new Module(file,module);
  reference.filename=file;reference.paths=module.paths;
  const originalRequire=reference.require.bind(reference);
  reference.require=id=>id==='./geometry.cjs'?require('./population-geometry-reference.cjs'):originalRequire(id);
  reference._compile(require('./spawn-policy-reference.cjs')(fs.readFileSync(path.join(__dirname,'population-simulation-reference.cjs'),'utf8')),file);
  const make=fn=>{let seed=671;return fn({random:()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),balance:{...BALANCE,bots:150,foodCount:5000,radius:120,localFoodTarget:20}});};
  const worlds=[make(reference.exports.createWorld),make(createWorld)];
  const snapshot=world=>JSON.stringify({worms:[...world.worms.values()].map(w=>({...w,abilities:[...w.abilities]})),food:[...world.food],eaten:[...world.eaten],kills:world.kills,records:[...world.botRecords]});
  for(let tick=0;tick<170;tick++){
    for(const world of worlds){
      if(tick===80){const w=[...world.worms.values()][0],dx=121-w.x;w.x+=dx;for(const p of w.body)p.x+=dx;w.invincible=true;}
      world.step();if(tick===120)world.spawnBot();
    }
    if(tick%20===0||tick===169)assert.equal(snapshot(worlds[1]),snapshot(worlds[0]),`tick ${tick}`);
  }
});
