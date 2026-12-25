const { test } = require("node:test");
const assert = require("node:assert/strict");
const { moveWorm, turnRate } = require("../movement.cjs");

test('extra turning weight increases smoothly above 500k while lower-score handling stays unchanged',()=>{
  const balance={normalSpeed:4,maxTurnPerSecond:6};
  const rate=score=>turnRate(2,4,balance,false,score/50);
  const base=turnRate(2,4,balance);
  assert.equal(rate(16),base);
  assert.equal(rate(499999),base);
  assert.equal(rate(500000),base);
  assert.ok(Math.abs(rate(500001)/base-1)<0.000002);
  assert.ok(rate(750000)<rate(500000));
  assert.ok(Math.abs(rate(1000000)*1.4-base)<1e-10);
  assert.ok(Math.abs(rate(2000000)*1.8-base)<1e-10);
  assert.ok(Math.abs(turnRate(2,8,balance,false,40000)-rate(2000000)*2/1.65)<1e-12);
  assert.equal(turnRate(2,4,balance,true,40000),rate(2000000)*2);
  // At 5M+ the extra penalty is softer than the previous logarithmic curve.
  for(const score of [5000000,10000000]){
    const previous=base/(1+0.4*Math.log2(score/500000));
    assert.ok(rate(score)>previous*1.1);
    assert.ok(rate(score)<rate(2000000));
  }
});

test('a reversed aim changes turn direction immediately without drifting the old way',()=>{
  const w={x:0,y:0,angle:0,target:Math.PI/2};
  moveWorm(w,4,6,0.025);
  const angle=w.angle;
  w.target=-Math.PI/2;
  moveWorm(w,4,6,0.025);
  assert.ok(w.angle<angle&&w.turnVelocity<0);
  w.target=w.angle+0.001;
  moveWorm(w,4,6,0.025);
  assert.ok(Math.abs(w.angle-w.target)<1e-10);
});

test('larger worms remain playable with gentle size scaling and wider boosted turns',()=>{
  const balance={normalSpeed:4,maxTurnPerSecond:6};
  const medium=turnRate(1,4,balance),large=turnRate(2,4,balance);
  assert.ok(Math.abs(large*Math.SQRT2-medium)<1e-10);
  // Even a large radius-2 worm completes a half-turn in under three seconds.
  assert.ok(Math.PI/large<3);
  assert.ok(Math.abs(turnRate(2,8,balance)-large*2/1.65)<1e-12);
  assert.equal(turnRate(2,4,balance,true),large*2);
});
test("sub-degree steering converges without quantization or overshoot", () => {
  const w = { x: 0, y: 0, angle: 0, target: 0.005 };
  let previous = 0;
  for (let i = 0; i < 80; i++) {
    moveWorm(w, 4, 6, 0.025);
    assert.ok(w.angle >= previous - 1e-10 && w.angle <= w.target + 1e-10);
    previous = w.angle;
  }
  assert.ok(Math.abs(w.angle - 0.005) < 0.00002);
});
test("steering follows the short path across the angle wrap", () => {
  const w = { x: 0, y: 0, angle: Math.PI - 0.02, target: -Math.PI + 0.02 };
  moveWorm(w, 4, 6, 0.025);
  assert.ok(w.turnVelocity > 0);
  for (let i = 0; i < 40; i++) moveWorm(w, 4, 6, 0.025);
  assert.ok(Math.abs(w.angle - w.target) < 0.00002);
});
test("pointer jitter behind the head does not reverse an established U-turn", () => {
  const w = { x: 0, y: 0, angle: 0, target: Math.PI - 0.001, turnVelocity: 3 };
  moveWorm(w, 4, 6, 0.025);
  w.target = w.angle - Math.PI + 0.001;
  moveWorm(w, 4, 6, 0.025);
  assert.ok(w.turnVelocity > 0);
});
test("movement follows an arc and its radius matches the supplied angular limit", () => {
  const slow = { x: 0, y: 0, angle: 0, target: Math.PI / 2 },
    fast = { ...slow };
  moveWorm(slow, 4, 6, 0.025);
  moveWorm(fast, 8, 12, 0.025);
  assert.ok(slow.y > 0 && slow.x < 0.1);
  assert.ok(Math.abs(4 / slow.turnVelocity - 8 / fast.turnVelocity) < 1e-9);
});
