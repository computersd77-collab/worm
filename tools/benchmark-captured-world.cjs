const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),{performance}=require('node:perf_hooks'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'.runtime/slow-profile'),scene=JSON.parse(fs.readFileSync(path.join(dir,'live-world.json'),'utf8'));
const mapFile=path.join(root,'captured-map-reference.cjs'),mapModule=new Module(mapFile,module);mapModule.filename=mapFile;mapModule.paths=module.paths;mapModule._compile(fs.readFileSync(path.join(dir,'food-map-before.cjs'),'utf8'),mapFile);
const file=path.join(root,'captured-world-reference.cjs'),before=new Module(file,module);before.filename=file;before.paths=module.paths;before.require=name=>name==='./food-map.cjs'?mapModule.exports:Module.prototype.require.call(before,name);before._compile(fs.readFileSync(path.join(dir,'simulation-before.cjs'),'utf8'),file);
function restore(factory){
  let seed=873;const world=factory({populate:false,random:()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),balance:scene.balance,botRecords:new Map(scene.records)});
  Object.assign(world.controls,scene.controls);
  for(const row of scene.worms){
    const data={...row,abilities:new Map(row.abilities.map(([id,time])=>[id,time-scene.time]))};
    for(const key of ['botThinkAt','botBoostAt','botBoostUntil'])if(Number.isFinite(data[key]))data[key]-=scene.time;
    if(data.botGoal)data.botGoal={...data.botGoal,until:data.botGoal.until-scene.time,phase:data.botGoal.phase+scene.time*.23};
    const w=world.spawn(row.name,row.skin,row.bot,data);w.body=row.body.map(p=>({...p}));
  }
  world.food.clear();for(const row of scene.food){const data={...row,createdAt:row.createdAt-scene.time,expiresAt:row.expiresAt-scene.time};world.food.set(data.id,world.food.create?world.food.create(data):data);}
  return world;
}
const results=[];
for(const [name,factory] of [['before',before.exports.createWorld],['after',require('../simulation.cjs').createWorld]]){
  const world=restore(factory),samples=[],pending=[];let deaths=0;
  for(let tick=0;tick<200;tick++){
    const start=performance.now();world.step();for(const event of world.kills)if(event.bot){pending.push({at:tick+72,name:event.name,skin:event.skin});deaths++;}
    while(pending.length&&pending[0].at<=tick){const event=pending.shift();world.respawnBot(event.name,event.skin);}
    if(tick>=20)samples.push(performance.now()-start);
  }
  samples.sort((a,b)=>a-b);
  const hash=crypto.createHash('sha256').update(JSON.stringify({worms:[...world.worms.values()].map(w=>({...w,abilities:[...w.abilities]})),food:[...world.food],records:[...world.botRecords]})).digest('hex');
  results.push({name,initialBots:scene.worms.filter(w=>w.bot).length,active:world.worms.size,food:world.food.size,deaths,medianMs:samples[90],p95Ms:samples[171],maxMs:samples.at(-1),over25:samples.filter(x=>x>25).length,hash});
}
fs.writeFileSync(path.join(dir,'captured-results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
if(results[0].hash!==results[1].hash)process.exitCode=1;
