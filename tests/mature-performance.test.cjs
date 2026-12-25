const {test}=require('node:test'),assert=require('node:assert/strict');
const {visibleSpine,sweptBodyBlocks,touchesBody}=require('../geometry.cjs');
const {FoodMap}=require('../food-map.cjs');
const {stackTail}=require('../public/tail-growth.js');
const random=(()=>{let seed=738;return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);})();
test('reused spline buffers retain every coordinate through growth and shrinkage without aliasing bodies',()=>{
  const output=[];
  for(const length of [1,2,3,30,200,70,200,2]){
    const body=Array.from({length},(_,i)=>({x:i*.3+random(),y:Math.sin(i*.15)*5}));
    const expected=visibleSpine(body),first=output[0];
    assert.equal(visibleSpine(body,output),output);assert.deepEqual(output,expected);
    if(first)assert.equal(output[0],first);
    const x=body[0].x;output[0].x++;assert.equal(body[0].x,x);
  }
});
test('long-body block rejection preserves swept contacts, stacked tails and unequal spine lengths',()=>{
  for(let scene=0;scene<160;scene++){
    const count=scene%3?200:30;
    const before=Array.from({length:count},(_,i)=>({x:i*.3,y:Math.sin(i*.1)*5}));
    const after=Array.from({length:200},(_,i)=>{const p=before[Math.min(i,count-1)];return {x:p.x+(random()-.5)*2,y:p.y+(random()-.5)*2};});
    const old=visibleSpine(before),spine=visibleSpine(after),blocks=sweptBodyBlocks(spine,old);
    const from={x:random()*70-5,y:random()*14-7},to={x:from.x+(random()-.5)*10,y:from.y+(random()-.5)*10};
    const reach=.05+random()*1.5;
    assert.equal(touchesBody(from,to,spine,reach,old,blocks),touchesBody(from,to,spine,reach,old));
  }
});
test('in-place tail stacking matches copying all source points, for arrays and typed buffers',()=>{
  for(const typed of [false,true]){
    let actual=Array.from({length:400},()=>random()*20-10);if(typed)actual=Float64Array.from(actual);
    const expected=Array.from(actual);let radius=10;
    for(let growth=0;growth<40;growth++){
      const next=radius*(1+random()*.1),stretch=next/radius,old=expected.slice();
      for(let i=1;i<200;i++){const at=Math.min(199,i*stretch),a=Math.floor(at),b=Math.min(199,a+1),f=at-a;for(let c=0;c<2;c++)expected[2*i+c]=old[2*a+c]+(old[2*b+c]-old[2*a+c])*f;}
      stackTail(actual,200,radius,next);assert.deepEqual(Array.from(actual),expected);radius=next;
    }
  }
});
test('bulk removal of an old food pile preserves global cell and entry order',()=>{
  const food=new FoodMap();
  for(let id=0;id<3000;id++)food.set(id,{id,x:id%3?1:20,y:1});
  food.snapshotGrid();
  for(let id=0;id<2900;id++)food.delete(id);
  food.set(4000,{id:4000,x:40,y:1});food.set(3000,{id:3000,x:1,y:1});
  const expected=new Map();for(const f of food.values()){const key=`${Math.floor(f.x/16)},0`;if(!expected.has(key))expected.set(key,[]);expected.get(key).push(f.id);}
  assert.deepEqual([...food.snapshotGrid()].map(([key,cell])=>[key,cell.map(f=>f.id)]),[...expected]);
});
test('crowded mature-worm spawning keeps the exact exhaustive-search positions and random sequence',()=>{
  const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
  const {createWorld,BALANCE}=require('../simulation.cjs');
  const file=path.resolve(__dirname,'../mature-spawn-reference.cjs'),reference=new Module(file,module);reference.filename=file;reference.paths=module.paths;
  reference._compile(require('./spawn-policy-reference.cjs')(fs.readFileSync(path.join(__dirname,'simulation-reference.cjs'),'utf8')),file);
  const make=factory=>{let seed=532;return factory({populate:false,random:()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),balance:{...BALANCE,foodCount:0,bots:0,radius:180}});};
  const current=make(createWorld),old=make(reference.exports.createWorld);
  for(const world of [current,old])for(let i=0;i<24;i++)world.spawn('Crowd '+i,0,true,{x:(i%6-3)*24,y:(Math.floor(i/6)-2)*24,mass:1000+i*70});
  for(let i=0;i<10;i++){
    const actual=current.spawnBot('Probe '+i,0,100000),expected=old.spawnBot('Probe '+i,0,100000);
    assert.equal(actual.x,expected.x);assert.equal(actual.y,expected.y);assert.equal(actual.angle,expected.angle);assert.deepEqual(actual.body,expected.body);
  }
});
