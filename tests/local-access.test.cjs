const {test}=require('node:test'),assert=require('node:assert/strict');
const {isLocalAdmin}=require('../local-access.cjs');
const req=(host,headers={},remoteAddress='127.0.0.1')=>({headers:{host,...headers},socket:{remoteAddress}});
test('only direct localhost connections can administer the public game',()=>{
  assert.equal(isLocalAdmin(req('localhost:3000')),true);
  assert.equal(isLocalAdmin(req('127.0.0.1:3100')),true);
  assert.equal(isLocalAdmin(req('public.trycloudflare.com')),false);
  assert.equal(isLocalAdmin(req('localhost:3000',{'cf-connecting-ip':'203.0.113.10'})),false);
  assert.equal(isLocalAdmin(req('localhost:3000',{'x-forwarded-for':'127.0.0.1'})),false);
  assert.equal(isLocalAdmin(req('localhost:3000',{forwarded:'for=127.0.0.1'})),false);
  assert.equal(isLocalAdmin(req('localhost:3000',{},'192.168.1.5')),false);
});
