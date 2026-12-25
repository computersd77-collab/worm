const fs=require('node:fs'),path=require('node:path');
const {performance}=require('node:perf_hooks');
const {createWorld:currentWorld,BALANCE}=require('../simulation.cjs');
let createWorld=currentWorld;
if(process.argv[2]==='before'){
  const Module=require('node:module'),file=path.resolve(__dirname,'../simulation-before-performance.cjs'),reference=new Module(file,module);
  reference.filename=file;reference.paths=module.paths;
  reference._compile(fs.readFileSync(path.join(__dirname,'../tests/simulation-reference.cjs'),'utf8'),file);createWorld=reference.exports.createWorld;
}
const packetPath=path.join(__dirname,'../packet.cjs');
const {Packet}=require(process.argv[2]!=='before'&&fs.existsSync(packetPath)?packetPath:'../tests/packet-reference.cjs');
let seed=185;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const world=createWorld({random,balance:BALANCE});
for(const w of world.worms.values())w.invincible=true;
const player=world.spawn('Benchmark',0,false,{mass:40,invincible:true});
const times=[];
for(let i=0;i<150;i++){const start=performance.now();world.step();if(i>=30)times.push(performance.now()-start);}
times.sort((a,b)=>a-b);
let start=performance.now(),queryCount=0;
for(let i=0;i<1000;i++){
  const x=(random()-.5)*700,y=(random()-.5)*700;
  const visible=world.food.querySquare?world.food.querySquare(x,y,50):[...world.food.values()].filter(f=>Math.abs(f.x-x)<50&&Math.abs(f.y-y)<50);
  queryCount+=visible.length;
}
const queryMs=performance.now()-start;
const foods=[...world.food.values()].slice(0,200);
const sink={readyState:1,send(data){this.bytes=(this.bytes||0)+data.length;}};
start=performance.now();
for(let i=0;i<1000;i++){
  const packet=new Packet(1).i16(0).count(foods.length);
  for(const f of foods)packet.i32(f.id).coord(f.size).u8(f.kind);
  for(const w of world.worms.values())packet.i16(w.id).f32(w.mass).coord(w.x).coord(w.y);
  packet.send(sink);
}
const result={label:process.argv[2]||'current',food:world.food.size,worms:world.worms.size,tickMedianMs:times[Math.floor(times.length*.5)],tickP95Ms:times[Math.floor(times.length*.95)],foodQueriesMs:queryMs,queryCount,packetEncodingMs:performance.now()-start,packetBytes:sink.bytes};
const output=path.join(__dirname,'../research/performance');fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(path.join(output,result.label+'.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
