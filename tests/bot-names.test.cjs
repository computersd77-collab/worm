const {test}=require('node:test'),assert=require('node:assert/strict');
const {NAME_COUNT,nameAt,botName,returningBotName}=require('../bot-names.cjs');
const {createWorld}=require('../simulation.cjs');
test('the pool contains 100,000 distinct protocol-safe player-style names',()=>{
  const seen=new Set();
  for(let i=0;i<NAME_COUNT;i++){
    const name=nameAt(i);assert.ok(name.length>0&&name.length<=32);assert.ok(!/[\r\n\x00-\x1f]/.test(name));
    assert.ok(!seen.has(name),`duplicate name ${name}`);seen.add(name);
  }
  assert.equal(seen.size,100000);
  assert.ok([...seen].some(n=>/^\[BR\]/.test(n)));assert.ok(seen.has('Alex'));assert.ok(seen.has('alex'));assert.ok(seen.has('NobleTurtle'));
});
test('selection excludes active humans, active bots and saved retired identities, with a bounded full-pool fallback',()=>{
  const active=new Set([nameAt(0)]),history=new Set([nameAt(7919)]);
  const selected=botName(()=>0,active,3,history);assert.notEqual(selected,nameAt(0));assert.notEqual(selected,nameAt(7919));
  const retired=new Set(Array.from({length:NAME_COUNT},(_,i)=>nameAt(i)));
  const fallback=botName(()=>0,active,100000,retired);assert.ok(!retired.has(fallback));assert.ok(fallback.length<=32);
  assert.equal(returningBotName(()=>.01,'Taken',new Set(['Taken'])),undefined,'return chance cannot duplicate a live name');
});
test('dead bot identities rarely return, keep their saved leaderboard record and usually become a new player',()=>{
  let seed=471;
  const world=createWorld({populate:false,random:()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),balance:{foodCount:0,bots:0}});
  let w=world.spawnBot('Original player',0,5000),returns=0;
  const seen=new Set([w.name]);
  for(let i=0;i<4000;i++){
    const departed=w.name;world.kill(w,null,false,false);
    const saved=world.botRecords.get(departed).highScore;
    w=world.respawnBot(departed,0);
    assert.equal(w.mass*50,16);assert.ok(world.botRecords.has(departed));assert.equal(world.botRecords.get(departed).highScore,saved);
    if(w.name===departed)returns++;
    else{assert.ok(!seen.has(w.name),'a different retired identity cannot reappear accidentally');seen.add(w.name);}
  }
  assert.ok(returns>70&&returns<180,`expected a roughly 3% return rate, got ${returns/40}%`);
  assert.equal(world.botRecords.get('Original player').highScore,5000);
});
