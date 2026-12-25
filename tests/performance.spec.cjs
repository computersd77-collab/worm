const {test,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path');
const reference=require('./population-renderer-reference.cjs');
test('deferred display curves preserve the previous production canvas in normal, giant and zoomed scenes',async({page})=>{
  test.setTimeout(120000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const engine=fs.readFileSync(path.join(__dirname,'../public/original-game.js'),'utf8');
  // Both renderers must be siblings in the game scope. Creating the reference
  // inside a live frame would capture that frame's shadowing local variables.
  const prepare='function VPrepare(t){window._displaySnapshots=[];for(var id in Xt){var worm=Xt[id],deferred=worm._splineDeferred;if(deferred){_prepareSpline(worm);worm._splineDeferred=true}else _prepareBodyAngles(worm);window._displaySnapshots.push({worm:worm,points:worm.P.slice()})}var count=0;for(var id in Zt){var food=Zt[id];food.ma=food.Ea;food.ka=(1.5+.3*Math.cos(food.X+t/200))*food.Ea;food.ia=food.Da;if(count++<3){food.ma=.3;food.ka=-.3}}}';
  await page.route('**/original-game.js',route=>route.fulfill({contentType:'text/javascript',body:engine.replace('function V(t){',reference.replace('function V(t){','function VBefore(t){')+prepare+'function V(t){if(!window._renderPair)window._renderPair={before:VBefore,after:function(t){window._pauseRender=false;try{V(t)}finally{window._pauseRender=true}},prepare:VPrepare};if(window._pauseRender)return;')}));
  await page.addInitScript(()=>{
    // Pin the comparison canvas to one backend. Chrome can otherwise switch
    // GPU->CPU after readbacks, introducing unrelated one-channel rounding.
    const getContext=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,options){return Reflect.apply(getContext,this,[type,this.id==='game'&&type==='2d'?{...options,willReadFrequently:true}:options]);};
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    window._drawCalls=0;
    CanvasRenderingContext2D.prototype.drawImage=function(...args){if(this.canvas.id==='game')window._drawCalls++;return Reflect.apply(draw,this,args);};
  });
  await page.goto('http://127.0.0.1:3106');await expect(page.locator('#play')).toBeEnabled();await page.locator('#play').click();await expect(page.locator('#menu')).toBeHidden();
  // Avoid rendering expensive software frames between benchmark snapshots.
  // Network handling and interpolation continue, and both measured functions
  // still render the exact same live state below.
  await page.evaluate(()=>window._pauseRender=true);
  const results=[];
  for(const [score,boost,zoom] of [[10000,false,1],[80000000,true,1],[10000,false,1.5],[10000,false,.5],[80000000,true,.5]]){
    await page.keyboard.press('F2');await page.locator('#admin-score').fill(String(score));await page.locator('#admin-set-score').click({force:true});
    await expect(page.locator('#admin-message')).toContainText(score.toLocaleString('en-US'));await page.keyboard.press('F2');
    await page.evaluate(zoom=>window.localCameraZoom=zoom,zoom);await page.mouse.move(850,200);if(boost)await page.mouse.down();
    await page.waitForTimeout(700);
    const result=await page.evaluate(()=>{
      const canvas=document.getElementById('game'),ctx=canvas.getContext('2d'),pair=window._renderPair,t=123456;
      const pixelCopy=()=>ctx.getImageData(0,0,canvas.width,canvas.height).data;
      // Benchmark a settled snapshot rather than animation overshoot caused
      // by deliberately blocking the browser for the preceding benchmark.
      // Include negative-scale legacy food frames to cover that edge case.
      pair.prepare(t);
      pair.before(t);const first=pixelCopy();pair.before(t);const before=pixelCopy(),beforeImage=canvas.toDataURL();pair.after(t);const after=pixelCopy(),afterImage=canvas.toDataURL();
      let geometryDifferences=0;for(const {worm,points} of window._displaySnapshots)for(let i=0;i<points.length;i++)if(!Object.is(worm.P[i],points[i]))geometryDifferences++;
      let baselineDifferences=0;for(let i=0;i<first.length;i++)if(first[i]!==before[i])baselineDifferences++;
      let differences=0;const changed=[];for(let i=0;i<before.length;i++)if(before[i]!==after[i]){differences++;if(changed.length<15)changed.push({x:Math.floor(i/4)%canvas.width,y:Math.floor(i/4/canvas.width),channel:i%4,before:before[i],after:after[i]});}
      function measure(render){
        const samples=[];window._drawCalls=0;
        for(let i=0;i<3;i++){const start=performance.now();render(t);ctx.getImageData(0,0,1,1);samples.push(performance.now()-start);}
        samples.sort((a,b)=>a-b);return {medianMs:samples[1],drawsPerFrame:window._drawCalls/3};
      }
      return {differences,baselineDifferences,geometryDifferences,changed,beforeImage,afterImage,before:differences?{}:measure(pair.before),after:differences?{}:measure(pair.after)};
    });
    if(boost)await page.mouse.up();
    if(result.differences){
      fs.writeFileSync('test-results/render-before.png',Buffer.from(result.beforeImage.split(',')[1],'base64'));fs.writeFileSync('test-results/render-after.png',Buffer.from(result.afterImage.split(',')[1],'base64'));
      fs.writeFileSync('test-results/render-diff.json',JSON.stringify({score,zoom,...result,beforeImage:undefined,afterImage:undefined},null,2));
    }
    delete result.beforeImage;delete result.afterImage;
    expect(result.baselineDifferences).toBe(0);
    expect(result.geometryDifferences).toBe(0);
    expect(result.differences).toBe(0);
    results.push({score,boost,zoom,...result});
  }
  fs.writeFileSync('test-results/render-performance.json',JSON.stringify(results,null,2));expect(errors).toEqual([]);
});
