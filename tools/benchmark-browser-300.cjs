const {chromium}=require('@playwright/test'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..');
(async()=>{
  const captured=process.env.BENCH_CAPTURED==='1',origin=captured?'http://127.0.0.1:3118':'http://127.0.0.1:3117';
  const child=spawn(process.execPath,[captured?'tests/captured-server.cjs':'tests/live-300-server.cjs'],{cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let browser,log='';child.stderr.on('data',d=>log+=d);child.stdout.on('data',d=>log+=d);
  try{
    for(let i=0;i<300;i++){
      try{if((await fetch(origin+'/api/state')).ok)break;}catch{}
      if(child.exitCode!==null)throw Error(log);await new Promise(r=>setTimeout(r,100));
    }
    browser=await chromium.launch({channel:'chrome',headless:true});
    const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));let bytes=0;
    page.on('websocket',ws=>ws.on('framereceived',f=>bytes+=Buffer.byteLength(f.payload)));
    await page.goto(origin+'/');await page.locator('#play').waitFor();
    await page.locator('#nickname').fill('2017 performance tester');await page.locator('#play').click();await page.locator('#menu').waitFor({state:'hidden'});
    const score=Number(process.env.BENCH_SCORE||1000000);
    if(score>16){await page.keyboard.press('F2');await page.locator('#admin-score').fill(String(score));await page.locator('#admin-set-score').click();await page.keyboard.press('F2');}
    await page.waitForTimeout(3000);bytes=0;
    const before=await fetch(origin+'/api/state').then(r=>r.json()),wall=Date.now();
    let profiler;if(process.env.PROFILE_CLIENT==='1'){profiler=await page.context().newCDPSession(page);await profiler.send('Profiler.enable');await profiler.send('Profiler.start');}
    const result=await page.evaluate(()=>new Promise(resolve=>{
      let previous=performance.now(),start=previous;const frames=[],tasks=[];
      const observer=new PerformanceObserver(list=>tasks.push(...list.getEntries().map(e=>e.duration)));observer.observe({entryTypes:['longtask']});
      function frame(now){frames.push(now-previous);previous=now;if(now-start<20000){requestAnimationFrame(frame);return;}
        observer.disconnect();frames.sort((a,b)=>a-b);resolve({seconds:(now-start)/1000,fps:frames.length*1000/(now-start),p95FrameMs:frames[Math.floor(frames.length*.95)],framesOver50ms:frames.filter(t=>t>50).length,longTasks:tasks.length,longestTaskMs:Math.max(0,...tasks)});
      }requestAnimationFrame(frame);
    }));
    const after=await fetch(origin+'/api/state').then(r=>r.json());
    const measuredMs=Date.now()-wall;
    result.score=score;
    result.serverTicksPerSecond=(after.ticks-before.ticks)*1000/measuredMs;result.bots=after.bots;
    if(profiler){const {profile}=await profiler.send('Profiler.stop');fs.writeFileSync(path.join(root,'.runtime/performance-300/client.cpuprofile'),JSON.stringify(profile));}
    result.server=await fetch(origin+'/api/performance').then(r=>r.json());
    result.bytesPerSecond=bytes/result.seconds;result.errors=errors;
    const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
    result.heapMB=(await cdp.send('Performance.getMetrics')).metrics.find(m=>m.name==='JSHeapUsedSize')?.value/1048576;
    const report=captured?path.join(root,`.runtime/slow-profile/captured-browser-${process.env.BENCH_CAPTURED_BEFORE==='1'?'before':'after'}`):path.join(root,'.runtime/performance-300/browser-after');
    fs.writeFileSync(report+'.json',JSON.stringify(result,null,2));
    if(!captured)fs.writeFileSync(path.join(root,`.runtime/performance-300/browser-score-${score}.json`),JSON.stringify(result,null,2));
    await page.screenshot({path:report+'.png'});console.log(JSON.stringify(result,null,2));
  }finally{if(browser)await browser.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
