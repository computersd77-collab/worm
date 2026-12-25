const {test}=require('node:test'),assert=require('node:assert/strict');
const {prepareBodyAngles}=require('../tools/renderer-angles.cjs');
test('deferred body orientations retain every native Float32 angle and position',()=>{
  let seed=2718;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let length=3;length<=200;length++){
    const source=Float32Array.from({length:3*(4*length-3)},()=>random()*800-400);
    const expected=source.slice(),actual=source.slice(),i=expected,u=length;
    for(var z=1,O=4*u-4;z<O;z++)i[3*z+2]=Math.atan2(i[3*z-2]-i[3*z+4],i[3*z-3]-i[3*z+3]);i[12*u-10]=Math.atan2(i[12*u-14]-i[12*u-11],i[12*u-15]-i[12*u-12]);
    prepareBodyAngles({P:actual,ja:length});assert.deepEqual(actual,expected);
  }
});
