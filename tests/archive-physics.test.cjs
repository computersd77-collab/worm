const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createWorld,shape}=require('../simulation.cjs');
const {visibleSpine}=require('../geometry.cjs');
const source=fs.readFileSync(path.join(__dirname,'../Wormate.io Adventures Non-Stop_files/game.js.Download'),'utf8');
function archivedMethod(marker, sourceCode=source){
  const source=sourceCode;
  const at=source.indexOf(marker);assert.ok(at>=0,'Archived method anchor exists');
  const start=source.indexOf('function',at),body=source.indexOf('{',start);
  let depth=1,end=body+1;
  for(;depth&&end<source.length;end++){if(source[end]==='{')depth++;else if(source[end]==='}')depth--;}
  // Only the isolated, inspected maths functions run; no archive application shell.
  return Function('c','n','window',`return (${source.slice(start,end)});`)(200,(lo,hi,value)=>Math.max(lo,Math.min(hi,value)),{wormateStackTail:require('../public/tail-growth.js').stackTail});
}
const size=archivedMethod('t.prototype.A=function(t){var e=this.ja;');
const follow=archivedMethod('t.prototype.xa=function(t,e,n,a)');
const draw=archivedMethod('t.prototype.na=function(t,e){var a=n(.1,1,e/400);');
test('patched renderer and authoritative body agree during rapid growth at the segment cap',()=>{
  const generated=fs.readFileSync(path.join(__dirname,'../public/original-game.js'),'utf8');
  const grow=archivedMethod('t.prototype.A=function(t){var oldRadius=',generated);
  const world=createWorld({populate:false,balance:{foodCount:0}});
  const w=world.spawn('Growing',0,false,{mass:10000});world.food.clear();
  const native={ja:0,ga:0};grow.call(native,w.mass);
  for(const key of ['ta','ua','va'])native[key]=new Float64Array(w.body.flatMap(p=>[p.x,p.y]));
  for(const value of [1000,20000,100000]){
    const f=world.addFood({x:w.x,y:w.y},1,0,value);f.source='death';
    world.consume(w,f);grow.call(native,w.mass);
    for(const key of ['ta','ua','va'])w.body.forEach((p,i)=>{
      assert.ok(Math.abs(p.x-native[key][2*i])<1e-8);
      assert.ok(Math.abs(p.y-native[key][2*i+1])<1e-8);
    });
  }
});
test('custom thickness preserves archived length, body following and collision centerlines',()=>{
  const generated=fs.readFileSync(path.join(__dirname,'../public/original-game.js'),'utf8');
  const currentSize=archivedMethod('t.prototype.A=function(t){var oldRadius=',generated);
  for(const mass of [.32,.8,2,20,1000,100000,100000000]){
    const world=createWorld({populate:false,balance:{foodCount:0,bots:0,boostLossPerSecond:0,growthPerFood:0}});
    const w=world.spawn('Archive comparison',0,false,{mass});
    const native={ja:0};size.call(native,mass);
    const local=shape(mass);
    const factor=Math.pow(Math.max(1,mass/.32),.012);
    assert.ok(Math.abs(native.ga*factor-local.radius)<1e-9);
    const rendered={ja:0,ga:0};currentSize.call(rendered,mass);
    assert.ok(Math.abs(rendered.ga-local.radius)<1e-9);
    if(mass===.32)assert.equal(factor,1);
    if(mass===100000)assert.ok(factor>1&&factor<1.2);
    native.ga*=factor;
    assert.equal(native.ja,local.length);assert.ok(Math.abs(native.wa-local.fraction)<1e-9);
    const body=new Float64Array(w.body.flatMap(p=>[p.x,p.y]));
    for(let tick=0;tick<100;tick++){
      w.target=Math.sin(tick/13)*2.7;w.boost=tick%30<12;
      world.step();assert.ok(world.worms.has(w.id));
      follow.call(native,w.x,w.y,native.ja,body);
      for(let i=0;i<w.body.length;i++){
        assert.ok(Math.abs(w.body[i].x-body[2*i])<1e-8);
        assert.ok(Math.abs(w.body[i].y-body[2*i+1])<1e-8);
      }
    }
    Object.assign(native,{z:true,J:true,sa:0,ia:1,ha:0,ua:body,va:body,P:new Float64Array(3*(4*native.ja-3))});
    draw.call(native,1000,16);
    const spine=visibleSpine(w.body);
    assert.equal(spine.length*3,native.P.length);
    spine.forEach((p,i)=>{
      assert.ok(Math.abs(p.x-native.P[3*i])<1e-8);
      assert.ok(Math.abs(p.y-native.P[3*i+1])<1e-8);
    });
  }
});
