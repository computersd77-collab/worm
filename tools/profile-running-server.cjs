const fs=require('node:fs'),path=require('node:path'),WebSocket=require('ws');
(async()=>{
 const pid=Number(process.argv[2]);if(!Number.isSafeInteger(pid)||pid<1)throw Error('Pass the game server PID');
 process._debugProcess(pid);
 let target;for(let i=0;i<50;i++){try{target=(await fetch('http://127.0.0.1:9229/json/list').then(r=>r.json()))[0];if(target)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 if(!target)throw Error('Inspector did not open');
 const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);});
 let id=0;const pending=new Map();ws.on('message',data=>{const m=JSON.parse(data);if(m.id&&pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result);}});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));});
 const identity=await call('Runtime.evaluate',{expression:'process.pid',returnByValue:true});if(identity.result?.value!==pid){ws.close();throw Error('Inspector belongs to a different process; left it unchanged');}
 try{
  if(process.argv[3]==='snapshot'){
   const result=await call('Runtime.evaluate',{expression:"JSON.stringify((()=>{const w=process.mainModule.exports.world;return {balance:w.balance,time:w.time,controls:w.controls,worms:[...w.worms.values()].map(a=>({...a,abilities:[...a.abilities]})),food:[...w.food.values()],records:[...w.botRecords]};})())",returnByValue:true});
   if(result.exceptionDetails)throw Error('Could not capture world');
   fs.writeFileSync(path.join(__dirname,'../.runtime/slow-profile/live-world.json'),result.result.value);console.log('Saved the current aged arena snapshot');
  }else{await call('Profiler.enable');await call('Profiler.start');await new Promise(r=>setTimeout(r,10000));const result=await call('Profiler.stop');fs.writeFileSync(path.join(__dirname,'../.runtime/slow-profile/live.cpuprofile'),JSON.stringify(result.profile));console.log('Saved live 10-second CPU profile');}
 }
 finally{await call('Runtime.evaluate',{expression:"setTimeout(()=>process.mainModule.require('node:inspector').close(),250)"}).catch(()=>{});ws.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
