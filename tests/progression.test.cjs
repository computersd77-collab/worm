const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {levelInfo,rewards,migrateProfile}=require('../public/progression.js');
const {createWorld}=require('../simulation.cjs');
const {createProfileResets}=require('../profile-resets.cjs');
test('coins and XP require substantial earned score, and levels have steeper thresholds',()=>{
  assert.deepEqual(rewards(16,0),{coins:0,xp:0});
  assert.deepEqual(rewards(2516,0),{coins:1,xp:2});
  assert.equal(rewards(1000016,0).xp,1000);
  assert.equal(levelInfo(2999).level,1);
  assert.deepEqual(levelInfo(3000),{level:2,current:0,required:6000});
  assert.deepEqual(levelInfo(9000),{level:3,current:0,required:9000});
  const migrated=migrateProfile({xp:300,coins:50});
  assert.equal(levelInfo(migrated.xp).level,2);assert.equal(migrated.coins,50);
  assert.deepEqual(migrateProfile(migrated),migrated);
});
test('bots retain earned levels across lives and reset scopes do not restore old scores or XP',()=>{
  const world=createWorld({populate:false,balance:{foodCount:0,bots:0}});
  const bot=world.spawnBot('Level test',0);bot.adminPaused=true;
  bot.mass=20000.32;world.step();
  const earned=world.botRecords.get(bot.name);assert.equal(earned.level,1);assert.equal(earned.xp,1000);
  world.resetBotProfiles(false);world.step();
  assert.equal(world.botRecords.get(bot.name).highScore,0);
  assert.equal(world.botRecords.get(bot.name).xp,1000);
  world.resetBotProfiles(true);world.step();
  assert.equal(world.botRecords.get(bot.name).highScore,0);
  assert.equal(world.botRecords.get(bot.name).xp,0);
  assert.equal(world.botRecords.get(bot.name).level,1);
  bot.mass+=1000;world.step();
  const nextXP=world.botRecords.get(bot.name).xp;assert.ok(nextXP>0);
  world.kill(bot);world.spawnBot(bot.name,0);world.step();
  assert.equal(world.botRecords.get(bot.name).xp,nextXP);
});
test('reset epochs survive restart so disconnected browser profiles can catch up',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wormate-resets-')),file=path.join(dir,'epochs.json');
  try{
    const store=createProfileResets(file);store.reset('leaders');store.reset('allProfiles');
    const reopened=createProfileResets(file);assert.deepEqual(reopened.epochs,store.epochs);
    const before=reopened.epochs.leaders;reopened.reset('leaders');assert.ok(reopened.epochs.leaders>before);
  }finally{fs.unlinkSync(file);fs.rmdirSync(dir);}
});
