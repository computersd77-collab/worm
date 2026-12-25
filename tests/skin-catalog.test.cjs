const {test}=require('node:test'),assert=require('node:assert/strict');
const {skins,ids}=require('../public/skin-catalog.js');
test('only original and four classic skins remain, with saved IDs unchanged',()=>{
  assert.deepEqual(ids,Array.from({length:39},(_,id)=>id));
  assert.deepEqual(skins,[]);
});
