const {test}=require('node:test'),assert=require('node:assert/strict');
const {prepareSpline,nativeSpline}=require('../tools/renderer-spline.cjs');
const {wormVisible}=require('../tools/renderer-visibility.cjs');
const native=new Function('worm','var r=worm.va,i=worm.P,u=worm.ja;'+nativeSpline);
test('deferred display reconstruction exactly matches native positions, head angle and body angles',()=>{
  let seed=941;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let length=3;length<=200;length++){
    const controls=Float32Array.from({length:length*2},()=>random()*800-400);
    const expected={va:controls,ja:length,P:new Float32Array(3*(4*length-3))},actual={...expected,P:expected.P.slice(),_splineDeferred:true};
    native(expected);prepareSpline(actual);assert.deepEqual(actual.P,expected.P);assert.equal(actual._splineDeferred,false);
    const head=new Float32Array(5);head[0]=controls[0];head[1]=controls[1];head[3]=.7265625*controls[0]+.296875*controls[2]-.0234375*controls[4];head[4]=.7265625*controls[1]+.296875*controls[3]-.0234375*controls[5];head[2]=Math.atan2(head[1]-head[4],head[0]-head[3]);
    assert.deepEqual(head,expected.P.slice(0,5));
  }
});
test('pending display bounds retain every visible native sprite after scale, rotation and skew',()=>{
  let seed=311;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let sample=0;sample<1000;sample++){
    const length=3+sample%198,worm={ja:length,ga:random()*3,va:Float32Array.from({length:length*2},()=>random()*300-150),P:new Float32Array(3*(4*length-3)),_splineDeferred:true};
    const matrix={a:random()*4-2,b:random()*4-2,c:random()*4-2,d:random()*4-2,e:random()*300-100,f:random()*300-100};
    native(worm);
    for(let point=0;point<4*length-3;point++){
      const x=worm.P[point*3],y=worm.P[point*3+1],sx=matrix.a*x+matrix.c*y+matrix.e,sy=matrix.b*x+matrix.d*y+matrix.f;
      if(sx>=0&&sx<=100&&sy>=0&&sy<=100){assert.equal(wormVisible(worm,matrix,100,100),true);break;}
    }
  }
});
