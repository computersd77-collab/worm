const {test}=require('node:test');
const assert=require('node:assert/strict');
const {minimapPacket,OFFSETS}=require('../minimap.cjs');
const {shape}=require('../simulation.cjs');
function pixels(packet){
  const cells=new Set();let bit=0;
  assert.equal(packet.length,629);assert.equal(packet[0],2);
  for(let y=0;y<80;y++)for(let x=OFFSETS[y];x<80-OFFSETS[y];x++){
    if(packet[1+(bit>>3)]&(1<<(bit&7)))cells.add(`${x},${y}`);
    bit++;
  }
  return cells;
}
test('minimap shows larger body thickness on the same continuous path',()=>{
  const body=[{x:-100,y:0},{x:0,y:0},{x:100,y:0}];
  const small=pixels(minimapPacket([{body,mass:.32}],500,shape));
  const big=pixels(minimapPacket([{body,mass:2000000}],500,shape));
  assert.ok(big.size>small.size);
  assert.ok(big.has('40,41'));assert.ok(!small.has('40,41'));
  for(let x=32;x<=48;x++)assert.ok(small.has(`${x},40`),'no gaps between samples');
});
test('tiny worms stay visible and out-of-arena bodies do not wrap across the map',()=>{
  const tiny=pixels(minimapPacket([{mass:.32,body:[{x:0,y:0},{x:-.5,y:0},{x:-1,y:0}]}],500,shape));
  assert.ok(tiny.has('40,40'));
  const outside=pixels(minimapPacket([{mass:.32,body:[{x:2000,y:0}]}],500,shape));
  assert.equal(outside.size,0);
  assert.equal(pixels(minimapPacket([],500,shape)).size,0);
});
