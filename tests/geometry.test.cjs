const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  visibleSpine,
  touchesBody,
  segmentDistanceSquared,
  movingPointSegmentDistanceSquared,
  pointDistanceSquared,
} = require("../geometry.cjs");

test('worms moving alongside each other do not collide just because their paths overlap at different times',()=>{
  const before=[-5,-4,-2,2,4].map(y=>({x:-1,y})),after=before.map(p=>({x:p.x+10,y:p.y}));
  assert.equal(touchesBody({x:0,y:0},{x:10,y:0},after,0.5),true);
  assert.equal(touchesBody({x:0,y:0},{x:10,y:0},after,0.5,before),false);
});
test('a body crossing a stationary head is detected even when its final position misses',()=>{
  const before=[-5,-4,-2,2,4].map(y=>({x:-1,y})),after=before.map(p=>({x:1,y:p.y}));
  assert.equal(touchesBody({x:0,y:0},{x:0,y:0},after,0.1),false);
  assert.equal(touchesBody({x:0,y:0},{x:0,y:0},after,0.1,before),true);
});
test('continuous moving-segment distances agree with densely sampled independent geometry',()=>{
  let seed=17431;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)*6-3;
  const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  for(let trial=0;trial<100;trial++){
    const [p0,p1,a0,b0,a1,b1]=Array.from({length:6},()=>({x:random(),y:random()}));
    const exact=movingPointSegmentDistanceSquared(p0,p1,a0,b0,a1,b1);
    let sampled=Infinity;
    for(let i=0;i<=2000;i++)sampled=Math.min(sampled,pointDistanceSquared(mix(p0,p1,i/2000),mix(a0,a1,i/2000),mix(b0,b1,i/2000)));
    assert.ok(exact<=sampled+1e-8);
    assert.ok(sampled-exact<0.001);
  }
});
test("spine retains renderer endpoints and draws four subdivisions per control interval", () => {
  const body = [
    { x: 0, y: 0 },
    { x: -1, y: 0 },
    { x: -1, y: 1 },
    { x: -2, y: 1 },
  ];
  const curve = visibleSpine(body);
  assert.equal(curve.length, 4 * body.length - 3);
  assert.deepEqual(curve[0], body[0]);
  assert.deepEqual(curve.at(-1), body.at(-1));
  assert.ok(Math.abs(curve[1].x - (-0.296875 + 0.0234375)) < 1e-12);
});
test("capsules detect the gaps between sparse body samples without expanding into the glow", () => {
  const body = [
    { x: 0, y: -5 },
    { x: 0, y: -4 },
    { x: 0, y: -2 },
    { x: 0, y: 2 },
    { x: 0, y: 4 },
  ];
  assert.equal(touchesBody({ x: -2, y: 0 }, { x: 2, y: 0 }, body, 0.5), true);
  assert.equal(
    touchesBody({ x: 0.6, y: -1 }, { x: 0.6, y: 1 }, body, 0.5),
    false,
  );
  assert.equal(
    touchesBody({ x: 0.4, y: -1 }, { x: 0.4, y: 1 }, body, 0.5),
    true,
  );
});
test("edge distances handle crossed, collinear and degenerate body segments", () => {
  assert.equal(
    segmentDistanceSquared(
      { x: -1, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: -1 },
      { x: 0, y: 1 },
    ),
    0,
  );
  assert.equal(
    segmentDistanceSquared(
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
    ),
    1,
  );
  assert.equal(
    segmentDistanceSquared(
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 0 },
    ),
    1,
  );
});
