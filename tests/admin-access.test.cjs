const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const {createAdminAccess}=require('../admin-access.cjs');
test('remote administration needs a private signed session, rejects tampering and expires after a day',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wormate-admin-'));
  let now=100000;
  const file=path.join(dir,'key.txt'),auth=createAdminAccess(file,{now:()=>now});
  const key=fs.readFileSync(file,'utf8').trim();
  const server=http.createServer((req,res)=>{if(!auth.handle(req,res,new URL(req.url,'http://localhost'))){res.writeHead(404);res.end();}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url=`http://127.0.0.1:${server.address().port}`;
  const headers={'Content-Type':'application/json','x-forwarded-for':'203.0.113.1'};
  try{
    assert.equal((await (await fetch(url+'/api/access',{headers})).json()).admin,false);
    assert.equal((await fetch(url+'/api/admin/login',{method:'POST',headers,body:JSON.stringify({key:'wrong'})})).status,401);
    const response=await fetch(url+'/api/admin/login',{method:'POST',headers,body:JSON.stringify({key})});
    assert.equal(response.status,200);
    assert.match(response.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
    const {adminToken}=await response.json();
    assert.equal(auth.valid(adminToken),true);
    assert.equal(auth.valid(adminToken+'x'),false);
    const cookie=response.headers.get('set-cookie').split(';')[0];
    assert.equal((await (await fetch(url+'/api/access',{headers:{...headers,cookie}})).json()).admin,true);
    const reloaded=createAdminAccess(file,{now:()=>now});assert.equal(reloaded.valid(adminToken),true);
    now+=86400001;assert.equal(auth.valid(adminToken),false);
    assert.equal((await (await fetch(url+'/api/access',{headers:{...headers,cookie}})).json()).admin,false);
  }finally{await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});
