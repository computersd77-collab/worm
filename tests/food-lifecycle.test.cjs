const {test}=require('node:test'),assert=require('node:assert/strict');
const {FoodMap}=require('../food-map.cjs');
test('expiry heap and death index match full scans through edits, replacement and deletion',()=>{
  const food=new FoodMap({lifecycle:true}),reference=new Map();let seed=349,time=0;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let step=0;step<3000;step++){
    const id=Math.floor(random()*150),action=Math.floor(random()*5);
    if(action===0||!food.has(id)){
      const data={id,x:id%20,y:Math.floor(id/20),size:.3,kind:0,value:.1,createdAt:time,expiresAt:time+random()*10};
      food.set(id,food.create(data));reference.set(id,{...data});
    }else if(action===1){const expiry=random()<.1?Infinity:time-1+random()*20;food.get(id).expiresAt=expiry;reference.get(id).expiresAt=expiry;}
    else if(action===2){const source=random()<.5?'death':undefined;food.get(id).source=source;reference.get(id).source=source;}
    else if(action===3){food.delete(id);reference.delete(id);}
    time+=.03;
    food.expire(time);for(const [key,f] of reference)if(f.expiresAt<=time)reference.delete(key);
    assert.deepEqual([...food.keys()],[...reference.keys()]);
    assert.deepEqual(food.deathSnapshot().map(f=>f.id),[...reference.values()].filter(f=>f.source==='death').map(f=>f.id));
    assert.ok(food.expiryHeap.length<=food.size,'deleted entries cannot accumulate in the heap');
  }
  const stale=food.values().next().value;food.clear();stale.expiresAt=0;stale.source='death';food.expire(time);
  assert.equal(food.size,0);assert.equal(food.expiryHeap.length,0);assert.deepEqual(food.deathSnapshot(),[]);
});
test('external plain food edits and immediate negative-infinity expiry retain scan behaviour',()=>{
  const food=new FoodMap({lifecycle:true});
  const f={id:1,x:0,y:0,expiresAt:100};food.set(1,f);food.expire(1);
  f.source='death';f.expiresAt=2;assert.deepEqual(food.deathSnapshot(),[f]);food.expire(2);assert.equal(food.size,0);
  const special=food.create({id:2,x:0,y:0,expiresAt:-Infinity});food.set(2,special);food.expire(0);assert.equal(food.size,0);
});
