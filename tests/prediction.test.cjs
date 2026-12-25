const {test}=require('node:test'),assert=require('node:assert/strict');
const {predictedHead}=require('../tools/renderer-prediction.cjs');
const {moveWorm,turnRate}=require('../movement.cjs');
const {interpolationFraction}=require('../tools/renderer-interpolation.cjs');

test('same-millisecond frames keep native worm coordinates finite and subsequent motion renders',()=>{
  const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/original-game.js'),'utf8');
  const start=source.indexOf('prototype.na=function'),end=source.indexOf('},t}(),ht=',start);
  assert.ok(start>0&&end>start);
  const update=require('node:vm').runInNewContext('('+source.slice(start+'prototype.na='.length,end+1)+')',{
    n:(a,b,x)=>Math.min(b,Math.max(a,x)),window:{},Wt:{},Ht:0,Math,
    _interpolationFraction:interpolationFraction,
    _predictedHead:()=>({x:10.1,y:0})
  });
  const worm={ia:1,ha:0,z:true,J:true,qa:false,sa:100,ja:3,ua:new Float32Array([10,0,9,0,8,0]),va:new Float32Array([10,0,9,0,8,0]),P:new Float32Array(30),xa(){this.ua[0]=10.1;}};
  for(const [time,elapsed] of [[100,0],[100,0],[101,1],[125,24]]){
    update.call(worm,time,elapsed);
    assert.ok([...worm.va,...worm.P].every(Number.isFinite));
  }
  assert.ok(worm.P[0]>10);
});
test('restored prediction moves immediately without a snapshot buffer and keeps stacked points finite',()=>{
  const w={ua:[0,0,-1,0],qa:false};
  assert.equal(predictedHead(w,0,0,25).x,.1);
  w.qa=true;assert.equal(predictedHead(w,0,0,25).x,.2);
  w.ua.fill(0);assert.deepEqual(predictedHead(w,2,3,25),{x:2,y:3});
});
test('boosting widens the turning circle instead of keeping the normal radius',()=>{
  const balance={normalSpeed:4,maxTurnPerSecond:6};
  const normal=turnRate(1,4,balance,false,100),boost=turnRate(1,8,balance,false,100);
  assert.ok(Math.abs((8/boost)/(4/normal)-1.65)<1e-12);
  const potionBoost=turnRate(1,10,balance,false,100);
  assert.ok(10/potionBoost>8/boost,'extra boost speed widens the arc further');
});
