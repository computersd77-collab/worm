const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const {performance}=require('node:perf_hooks');
const {BALANCE,createWorld:current}=require('../simulation.cjs');
const label=process.argv[2]||'after';
let createWorld=current;
if(label==='before'){
  const geometry=require('../tests/population-geometry-reference.cjs');
  const file=path.resolve(__dirname,'../population-reference.cjs'),reference=new Module(file,module);
  reference.filename=file;reference.paths=module.paths;
  const requireOriginal=reference.require.bind(reference);
  reference.require=id=>id==='./geometry.cjs'?geometry:requireOriginal(id);
  reference._compile(fs.readFileSync(path.join(__dirname,'../tests/population-simulation-reference.cjs'),'utf8'),file);
  createWorld=reference.exports.createWorld;
}
const results=[];
for(const bots of [100,150]){
  let seed=185;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const world=createWorld({random,balance:{...BALANCE,bots}}),respawns=[];
  world.spawn('Population benchmark',0,false,{invincible:true});
  const times=[];let deaths=0;
  for(let tick=0;tick<220;tick++){
    const start=performance.now();world.step();
    for(const event of world.kills)if(event.bot){respawns.push({tick:tick+72,name:event.name,skin:event.skin});deaths++;}
    while(respawns.length&&respawns[0].tick<=tick){const next=respawns.shift();world.spawnBot(next.name,next.skin);}
    if(tick>=40)times.push(performance.now()-start);
  }
  times.sort((a,b)=>a-b);
  results.push({bots,active:world.worms.size,food:world.food.size,deaths,tickMedianMs:times[Math.floor(times.length*.5)],tickP95Ms:times[Math.floor(times.length*.95)],tickMaxMs:times.at(-1),overBudget:times.filter(t=>t>25).length,samples:times.length});
}
const folder=path.join(__dirname,'../research/performance');fs.mkdirSync(folder,{recursive:true});
fs.writeFileSync(path.join(folder,`population-${label}.json`),JSON.stringify(results,null,2));
console.log(JSON.stringify(results,null,2));
