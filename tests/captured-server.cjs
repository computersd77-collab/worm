// Isolated real-client replay of the aged arena; production profiles stay untouched.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),{performance}=require('node:perf_hooks');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'.runtime/slow-profile'),scene=JSON.parse(fs.readFileSync(path.join(dir,'live-world.json'),'utf8'));
const baseline=process.env.BENCH_CAPTURED_BEFORE==='1';
process.env.PORT='3118';process.env.BOTS='0';process.env.WORMATE_BOT_SCORES=path.join(dir,baseline?'captured-before-scores.json':'captured-after-scores.json');
fs.writeFileSync(process.env.WORMATE_BOT_SCORES,JSON.stringify(scene.records.map(([,row])=>row)));
function compile(name,source,overrides={}){const file=path.join(root,name),mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;mod.require=id=>overrides[id]||Module.prototype.require.call(mod,id);mod._compile(source,file);return mod.exports;}
let overrides={};
if(baseline){
  const food=compile('captured-food-before.cjs',fs.readFileSync(path.join(dir,'food-map-before.cjs'),'utf8'));
  const simulation=compile('captured-sim-before.cjs',fs.readFileSync(path.join(dir,'simulation-before.cjs'),'utf8'),{'./food-map.cjs':food});
  const scores=compile('captured-scores-before.cjs',fs.readFileSync(path.join(dir,'bot-scores-before.cjs'),'utf8'));
  overrides={'./simulation.cjs':simulation,'./bot-scores.cjs':scores};
}
let source=fs.readFileSync(path.join(root,'server.cjs'),'utf8');
if(baseline)source=source.replace(',{worker:true,backup:true});',');').replace('onBotRecord:row=>botScores.markDirty(row)','onBotRecord:()=>botScores.markDirty()').replace('void botScores.close();','void botScores.settle();').replace('ticks%Math.round(5/STEP)===0','ticks%10===0');
source=source.replace('const world = createWorld({balance:{bots:','let capturedSeed=873;const capturedRandom=()=>((capturedSeed=(Math.imul(capturedSeed,1664525)+1013904223)>>>0)/4294967296);const world=createWorld({random:capturedRandom,balance:{foodCount:0,powerupCount:0,bots:');
const {server,world,clients}=compile('captured-game-server.cjs',source,overrides);
Object.assign(world.balance,scene.balance);Object.assign(world.controls,scene.controls);
for(const row of scene.worms){
  const data={...row,abilities:new Map(row.abilities.map(([id,time])=>[id,time-scene.time]))};
  for(const key of ['botThinkAt','botBoostAt','botBoostUntil'])if(Number.isFinite(data[key]))data[key]-=scene.time;
  if(data.botGoal)data.botGoal={...data.botGoal,until:data.botGoal.until-scene.time,phase:data.botGoal.phase+scene.time*.23};
  const w=world.spawn(row.name,row.skin,row.bot,data);w.body=row.body.map(p=>({...p}));
}
world.food.clear();for(const row of scene.food){const data={...row,createdAt:row.createdAt-scene.time,expiresAt:row.expiresAt-scene.time};world.food.set(data.id,world.food.create?world.food.create(data):data);}
const step=world.step,samples=[],updates=[];
world.step=()=>{for(const w of world.worms.values())if(!w.bot)w.invincible=true;const start=performance.now();step();samples.push(performance.now()-start);queueMicrotask(()=>updates.push(performance.now()-start));};
const original=server.listeners('request')[0];server.removeAllListeners('request');
server.on('request',(req,res)=>{
  if(req.url!=='/api/performance')return original(req,res);
  const stats=data=>{const a=data.slice(-400).sort((a,b)=>a-b);return {medianMs:a[Math.floor(a.length*.5)],p95Ms:a[Math.floor(a.length*.95)],maxMs:a.at(-1),over25:a.filter(x=>x>25).length,samples:a.length};};
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({step:stats(samples),update:stats(updates),known:[...clients].map(c=>c.known.size),streamed:[...clients].map(c=>c.active.size)}));
});
server.listen(3118,'127.0.0.1');
