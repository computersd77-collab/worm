process.env.PORT='3117';process.env.BOTS='300';
const path=require('node:path'),{performance}=require('node:perf_hooks');
process.env.WORMATE_BOT_SCORES=path.join(__dirname,'../.runtime/performance-300/test-bot-scores.json');
const {server,world,clients}=require('../server.cjs');
let matureSeed=843;const matureMass=()=>200+((matureSeed=(Math.imul(matureSeed,1664525)+1013904223)>>>0)/4294967296)*3800;
if(process.env.BENCH_MATURE==='1')for(const w of world.worms.values())if(w.bot)world.resizeWorm(w,matureMass());
const step=world.step,samples=[],frames=[];world.controls.botsEnabled=false;
world.step=()=>{
  for(const w of world.worms.values())if(!w.bot)w.invincible=true;
  const start=performance.now();step();
  // Test-only immediate replacements maintain all 300 active collision targets.
  for(const event of world.kills)if(event.bot)world.spawnBot(event.name,event.skin,process.env.BENCH_MATURE==='1'?matureMass()*50:undefined);
  samples.push(performance.now()-start);queueMicrotask(()=>frames.push(performance.now()-start));
};
const original=server.listeners('request')[0];server.removeAllListeners('request');
server.on('request',(req,res)=>{
  if(req.url!=='/api/performance')return original(req,res);
  const stats=data=>{const a=data.slice(-400).sort((a,b)=>a-b);return {medianMs:a[Math.floor(a.length*.5)],p95Ms:a[Math.floor(a.length*.95)],maxMs:a.at(-1),over25:a.filter(x=>x>25).length,samples:a.length};};
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({step:stats(samples),update:stats(frames),known:[...clients].map(c=>c.known.size),streamed:[...clients].map(c=>c.active.size)}));
});
server.listen(3117,'127.0.0.1');
