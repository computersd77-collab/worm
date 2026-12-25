const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createBotScores}=require('../bot-scores.cjs');
test('worker saves changed profiles without scanning history on the game thread, and preserves edits and full resets',{timeout:15000},async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wormate-worker-save-')),file=path.join(dir,'scores.json');
  fs.writeFileSync(file,JSON.stringify(Array.from({length:12000},(_,i)=>({name:'History '+i,highScore:i,xp:i}))));
  const errors=[],store=createBotScores(file,{worker:true,onError:e=>errors.push(e.message)});
  try{
    const values=store.records.values;
    store.records.values=()=>{throw Error('Incremental save must not enumerate the full history on the caller thread');};
    const firstRow={name:'New player',highScore:100,xp:0};store.records.set(firstRow.name,firstRow);store.markDirty(firstRow);
    const first=store.flushAsync();assert.equal(store.flushAsync(),first);
    const latest={...firstRow,highScore:500};store.records.set(latest.name,latest);store.markDirty(latest);
    await first;await store.settle();
    const saved=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(saved.length,12001);assert.equal(saved.find(r=>r.name==='History 11999').highScore,11999);assert.equal(saved.find(r=>r.name==='New player').highScore,500);
    store.records.values=values;store.records.clear();store.markDirty();await store.settle();
    assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),[]);assert.deepEqual(errors,[]);
  }finally{await store.close();for(const target of [file,file+'.tmp'])if(fs.existsSync(target))fs.unlinkSync(target);fs.rmdirSync(dir);}
});

test('a damaged leaderboard loads the last checkpoint and can save again',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wormate-score-recovery-'));
  const file=path.join(dir,'scores.json');
  try{
    const store=createBotScores(file,{backup:true});
    store.records.set('Recovered bot',{name:'Recovered bot',highScore:1200,xp:500});
    store.markDirty();
    assert.equal(store.flush(),true);
    fs.writeFileSync(file,Buffer.alloc(4096));
    const recovered=createBotScores(file,{backup:true});
    assert.equal(recovered.records.get('Recovered bot').highScore,1200);
    assert.equal(recovered.flush(),true);
    assert.equal(createBotScores(file).records.get('Recovered bot').highScore,1200);
  }finally{
    for(const name of ['scores.json','scores.json.tmp','scores.json.bak','scores.json.bak.tmp']){
      const target=path.join(dir,name);
      if(fs.existsSync(target))fs.unlinkSync(target);
    }
    fs.rmdirSync(dir);
  }
});
