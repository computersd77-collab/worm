const fs=require('node:fs'),path=require('node:path'),{performance}=require('node:perf_hooks');
const label=process.argv[2]||'after',root=path.resolve(__dirname,'..');
let {createWorld}=require('../simulation.cjs');
if(label==='before'){
  const Module=require('node:module'),file=path.join(root,'simulation-300-reference.cjs'),reference=new Module(file,module);
  reference.filename=file;reference.paths=module.paths;
  reference._compile(fs.readFileSync(path.join(root,'.runtime/performance-300/simulation-before.cjs'),'utf8'),file);createWorld=reference.exports.createWorld;
}
if(process.env.BENCH_MATURE_BASELINE==='1'){
  const Module=require('node:module'),dir=path.join(root,'.runtime/mature-performance'),cache=new Map();
  const sources={'./geometry.cjs':'geometry-before.cjs','./spatial-grid.cjs':'spatial-grid-before.cjs','./food-map.cjs':'food-map-before.cjs','./public/tail-growth.js':'tail-growth-before.js'};
  function load(file){
    if(cache.has(file))return cache.get(file).exports;
    const mod=new Module(path.join(root,'mature-reference-'+file),module);cache.set(file,mod);mod.filename=path.join(root,'mature-reference-'+file);mod.paths=module.paths;
    mod.require=name=>sources[name]?load(sources[name]):Module.prototype.require.call(mod,name);
    mod._compile(fs.readFileSync(path.join(dir,file),'utf8'),mod.filename);return mod.exports;
  }
  createWorld=load('simulation-before.cjs').createWorld;
}
const results=[];
if(process.env.BENCH_SLOW_BASELINE==='1'){
  const Module=require('node:module'),dir=path.join(root,'.runtime/slow-profile');
  const mapFile=path.join(root,'slow-food-reference.cjs'),mapModule=new Module(mapFile,module);mapModule.filename=mapFile;mapModule.paths=module.paths;mapModule._compile(fs.readFileSync(path.join(dir,'food-map-before.cjs'),'utf8'),mapFile);
  const file=path.join(root,'slow-simulation-reference.cjs'),mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;
  mod.require=name=>name==='./food-map.cjs'?mapModule.exports:Module.prototype.require.call(mod,name);
  mod._compile(fs.readFileSync(path.join(dir,'simulation-before.cjs'),'utf8'),file);createWorld=mod.exports.createWorld;
}
for(const scenario of (process.env.BENCH_SCENARIOS||'fresh,grown').split(',')){
  let seed=185;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const world=createWorld({random,balance:{bots:300}}),pending=[],samples=[];let deaths=0;
  if(scenario==='grown')for(const w of world.worms.values())world.resizeWorm(w,20+random()*80);
  if(scenario==='mature')for(const w of world.worms.values())world.resizeWorm(w,200+random()*3800);
  world.spawn('Performance player',0,false,{invincible:true});
  for(let tick=0;tick<240;tick++){
    const start=performance.now();world.step();
    for(const event of world.kills)if(event.bot){pending.push({tick:tick+72,name:event.name,skin:event.skin});deaths++;}
    while(pending.length&&pending[0].tick<=tick){const next=pending.shift();world.spawnBot(next.name,next.skin);}
    if(tick>=60)samples.push(performance.now()-start);
  }
  samples.sort((a,b)=>a-b);
  results.push({scenario,bots:300,active:world.worms.size,food:world.food.size,deaths,medianMs:samples[Math.floor(samples.length*.5)],p95Ms:samples[Math.floor(samples.length*.95)],maxMs:samples.at(-1),over25ms:samples.filter(t=>t>25).length,samples:samples.length});
}
fs.writeFileSync(path.join(root,'.runtime/performance-300',label+'.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
