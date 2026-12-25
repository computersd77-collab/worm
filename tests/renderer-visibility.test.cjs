const {test}=require('node:test'),assert=require('node:assert/strict');
const {wormVisible}=require('../tools/renderer-visibility.cjs');
const worm=(points,radius=2)=>({ja:2,ga:radius,P:Float32Array.from(points.flatMap(([x,y])=>[x,y,0]))});
const repeat=(x,y)=>Array.from({length:5},()=>[x,y]);
const identity={a:1,b:0,c:0,d:1,e:0,f:0};

test('viewport rejection retains edge glows, crossing bodies and invalid geometry',()=>{
  for(const point of [[-5,50],[105,50],[50,-5],[50,105]])assert.equal(wormVisible(worm(repeat(...point)),identity,100,100),true);
  for(const point of [[-30,50],[130,50],[50,-30],[50,130]])assert.equal(wormVisible(worm(repeat(...point)),identity,100,100),false);
  assert.equal(wormVisible(worm([[-100,50],[-50,50],[50,50],[150,50],[200,50]]),identity,100,100),true);
  assert.equal(wormVisible(worm(repeat(NaN,0)),identity,100,100),true);
  assert.equal(wormVisible(worm(repeat(0,0),Infinity),identity,100,100),true);
});

test('actual transformed sprite bounds are never rejected across scales, offsets, rotations and skew',()=>{
  let seed=13579;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<10000;i++){
    const m={a:(random()-.5)*10,b:(random()-.5)*10,c:(random()-.5)*10,d:(random()-.5)*10,e:random()*300-100,f:random()*300-100};
    const points=Array.from({length:5},()=>[(random()-.5)*200,(random()-.5)*200]);
    const w=worm(points,random()*20+.1);
    // Every native sprite is contained by this transformed two-radius square.
    for(let p=0;p<5;p++){
      const x=w.P[p*3],y=w.P[p*3+1],extent=2*w.ga;
      const sx=m.a*x+m.c*y+m.e,sy=m.b*x+m.d*y+m.f;
      const ex=extent*(Math.abs(m.a)+Math.abs(m.c)),ey=extent*(Math.abs(m.b)+Math.abs(m.d));
      if(sx+ex>=0&&sx-ex<=100&&sy+ey>=0&&sy-ey<=100)assert.equal(wormVisible(w,m,100,100),true);
    }
  }
});
