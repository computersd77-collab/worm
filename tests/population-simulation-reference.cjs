const { visibleSpine, touchesBody } = require("./geometry.cjs");
const { deathFoodPositions } = require("./death-food.cjs");
const { moveWorm, turnRate } = require("./movement.cjs");
const { botName, botHeading, botBoost, botFoodScore, initialBotScore } = require("./bots.cjs");
const { levelInfo } = require("./public/progression.js");
const { stackTail } = require("./public/tail-growth.js");
const { ids:SKIN_IDS } = require('./public/skin-catalog.js');
const {FoodMap}=require('./food-map.cjs');
function boundsOf(...paths){
  const box={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
  for(const path of paths)for(const p of path){box.minX=Math.min(box.minX,p.x);box.minY=Math.min(box.minY,p.y);box.maxX=Math.max(box.maxX,p.x);box.maxY=Math.max(box.maxY,p.y);}
  if(!Object.values(box).every(Number.isFinite))return {minX:-Infinity,minY:-Infinity,maxX:Infinity,maxY:Infinity};
  return box;
}
function pathNearBox(a,b,box,reach){
  const pad=reach+1e-8;
  return Math.max(a.x,b.x)>=box.minX-pad&&Math.min(a.x,b.x)<=box.maxX+pad&&Math.max(a.y,b.y)>=box.minY-pad&&Math.min(a.y,b.y)<=box.maxY+pad;
}
// The renderer/protocol are recovered; server balance below is reconstruction.
const BALANCE = Object.freeze({
  // The recovered January client initializes its arena radius (yt) to 500.
  radius: 400,
  step: 0.025,
  foodCount: 55000,
  powerupCount: 150,
  localFoodTarget: 280,
  localPowerupTarget: 2,
  bots: 50,
  startingMass: 16 / 50,
  normalSpeed: 4.25,
  boostSpeed: 8.25,
  boostFloor: 0.25,
  boostLossPerSecond: 0.12,
  growthPerFood: 0.15,
  dropFraction: 0.55,
  foodLifetime: 360,
  powerupLifetime: 90,
  deathFoodLifetime: 150,
  deathFoodBudget: 6000,
  maxTurnPerSecond: 6,
  headHitRadius: 0.44,
  headHitForward: 0.15,
  bodyHitRadius: 0.56,
});
// Portion IDs and HUD indices come from the January texture dictionary.
// Effects are inferred from the icons. Durations/strengths are estimates.
const {ABILITIES,PICKUPS}=require("./simulation.cjs");
// Relative natural spawn rates; admin grants still choose the requested type.
const BOTTLE_WEIGHTS = Object.freeze([1, 1, 1, 1, 0.35, 0.15, 0.8, 0.8]);
function shape(mass) {
  const n = Math.sqrt(4 * Math.pow(5 * mass, Math.SQRT1_2) + 25),
    length = Math.min(200, Math.max(3, 5 * (n - 5) + 1));
  return {
    // Tiny reduction in thickness growth; spawn size and length stay intact.
    radius: 0.025 * (5 + 0.9 * n) * Math.pow(Math.max(1, mass / .32), -.003),
    length: Math.floor(length),
    fraction: length - Math.floor(length),
  };
}
function deathFoodReach(mass) {
  // Richer remains attract from farther away, but avoid the old quadratic
  // explosion. Roughly 60 units at 10m score, with smooth uncapped growth.
  return .3+shape(mass).radius*2.4+45*Math.log2(1+mass/200000);
}
function createWorld(options = {}) {
  const balance = { ...BALANCE, ...options.balance },
    random = options.random || Math.random;
  const worms = new Map(),
    food = new FoodMap(),
    eaten = new Map(),
    kills = [];
  const controls = { botsFrozen: false, botsEnabled: true };
  const botRecords = options.botRecords || new Map();
  let botSequence = 0;
  function recordBot(w) {
    if(!w.bot)return;
    const old=botRecords.get(w.name);
    const score=Math.floor(w.mass*50), peak=w.progressPeakScore ?? 16;
    const earnedScore=(old?.earnedScore||0)+Math.max(0,score-peak);
    const timeXP=Math.floor(w.age/10),survivalXP=(old?.survivalXP||0)+Math.max(0,timeXP-(w.progressTimeXP||0));
    w.progressPeakScore=Math.max(score,peak);w.progressTimeXP=timeXP;
    const xp=Math.floor(earnedScore/1000)+survivalXP;
    const row={name:w.name,highScore:Math.max(old?.highScore||0,w.ignoreLeaderboard?0:score),kills:Math.max(old?.kills||0,w.ignoreLeaderboard?0:w.kills),headshots:Math.max(old?.headshots||0,w.ignoreLeaderboard?0:w.headshots||0),earnedScore,survivalXP,xp,coins:Math.floor(earnedScore/2500),level:levelInfo(xp).level,bot:true};
    if(!old || Object.keys(row).some(key=>row[key]!==old[key])) {
      botRecords.set(w.name,row);options.onBotRecord?.(row);
    }
  }
  function resetBotProfiles(all=false){
    for(const [name,old] of botRecords){
      botRecords.set(name,all?{name,highScore:0,kills:0,headshots:0,earnedScore:0,survivalXP:0,xp:0,coins:0,level:1,bot:true}:{...old,highScore:0,kills:0,headshots:0});
    }
    for(const w of worms.values()){
      w.ignoreLeaderboard=true;
      if(all&&w.bot){w.progressPeakScore=Math.floor(w.mass*50);w.progressTimeXP=Math.floor(w.age/10);}
    }
    options.onBotRecord?.();
  }
  function spawnBot(name, skin, startingScore) {
    const overrides=startingScore===undefined?{}:{mass:startingScore/50,progressPeakScore:startingScore};
    return spawn(name || botName(random,[...worms.values()].map(w=>w.name),++botSequence),skin ?? SKIN_IDS[Math.floor(random()*SKIN_IDS.length)],true,overrides);
  }
  // Rebuild once per tick so direct admin/test edits to the food map stay valid.
  // Nearby queries keep the larger archived arena within the 25 ms tick budget.
  let foodGrid = new Map();
  function nearbyFood(x, y, reach) {
    const result = [];
    const minX=Math.floor((x-reach)/16),maxX=Math.floor((x+reach)/16),
      minY=Math.floor((y-reach)/16),maxY=Math.floor((y+reach)/16);
    // Uncapped rich-food reach can cover the arena. Visit occupied cells
    // instead of walking an arbitrarily large rectangle of empty space.
    if((maxX-minX+1)*(maxY-minY+1)>foodGrid.size){
      for(const [key,cell] of foodGrid){
        const [gx,gy]=key.split(',').map(Number);
        if(gx>=minX&&gx<=maxX&&gy>=minY&&gy<=maxY)result.push(...cell);
      }
      return result;
    }
    for (let gx = minX; gx <= maxX; gx++)
      for (let gy = minY; gy <= maxY; gy++) {
        const cell = foodGrid.get(`${gx},${gy}`);
        if (cell) result.push(...cell);
      }
    return result;
  }
  let nextId = 1,
    ticks = 0,
    time = 0;
  const point = (radius = balance.radius - 3) => {
    const a = random() * Math.PI * 2,
      r = Math.sqrt(random()) * radius;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  };
  function addFood(
    p = point(),
    size = 0.2 + random() * 0.25,
    kind = Math.floor(random() * 28),
    value = size * balance.growthPerFood,
  ) {
    const q = (v) =>
      Math.max(
        0,
        Math.min(65535, Math.round((v / (1.02 * balance.radius) + 1) * 32768)),
      );
    const id = (q(p.y) << 16) | q(p.x) | 0;
    if (food.has(id)) return;
    const f = {
      id,
      x: ((id & 65535) / 32768 - 1) * 1.02 * balance.radius,
      y: (((id >>> 16) & 65535) / 32768 - 1) * 1.02 * balance.radius,
      size,
      kind,
      value,
      createdAt: time,
      // Stagger expiry so the initial arena never disappears all at once.
      expiresAt: time + (kind >= 81 && kind <= 88 ? balance.powerupLifetime : balance.foodLifetime) * (5 / 6 + random() / 3),
    };
    food.set(id, f);
    return f;
  }
  function spawnPosition(center, inner = 0, outer = 4) {
    const angle = random() * Math.PI * 2,
      distance = Math.sqrt(inner * inner + random() * (outer * outer - inner * inner));
    const p = {x:center.x + Math.cos(angle)*distance, y:center.y + Math.sin(angle)*distance};
    return Math.hypot(p.x,p.y) < balance.radius - 2 ? p : null;
  }
  function seedSweets(count) {
    let cluster = point(), added = 0;
    const attempts = count * 3;
    // A scattered baseline plus small patches avoids both a rigid grid and
    // uniformly isolated sweets. Attempts are bounded even if IDs coincide.
    for (let i = 0; i < attempts && added < count; i++) {
      if (i % 8 === 0) cluster = point();
      const p = random() < 0.55 ? point() : spawnPosition(cluster);
      if (p && addFood(p)) added++;
    }
    return added;
  }
  function replenish(initial = false) {
    if (balance.foodCount <= 0) return;
    let sweets = 0;
    const bottles = [], counts = PICKUPS.map(() => 0);
    for (const f of food.values()) {
      if (f.kind >= 81 && f.kind <= 88) {bottles.push(f);counts[PICKUPS.findIndex(a=>a.kind===f.kind)]++;}
      else if (f.source !== 'death') sweets++;
    }
    sweets += seedSweets(Math.min(Math.max(0,balance.foodCount-sweets),initial ? balance.foodCount : 512));
    function bottle(center, local = false) {
      if (balance.powerupCount <= 0) return false;
      let id = 0;
      if(local){
        // Nearby supplies must not guarantee a rare multiplier in every set.
        let roll=random()*BOTTLE_WEIGHTS.reduce((sum,weight)=>sum+weight,0);
        for(;id<BOTTLE_WEIGHTS.length-1;id++){
          roll-=BOTTLE_WEIGHTS[id];if(roll<0)break;
        }
      }else{
        // Maintain the weighted arena mix as bottles are eaten or expire.
        const need=counts.map((count,i)=>(count+1)/BOTTLE_WEIGHTS[i]);
        id=need.indexOf(Math.min(...need));
      }
      for (let attempt=0;attempt<20;attempt++) {
        const p = local ? spawnPosition(center,8+shape(center.mass).radius,38+shape(center.mass).radius) : point();
        if (!p || bottles.some(f=>Math.hypot(f.x-p.x,f.y-p.y)<5)) continue;
        // New bottles appear ahead of play, never directly inside a worm head.
        if ([...worms.values()].some(w=>Math.hypot(w.x-p.x,w.y-p.y)<shape(w.mass).radius+3)) continue;
        const f=addFood(p,0.65,PICKUPS[id].kind,0);
        if(f){bottles.push(f);counts[id]++;return true;}
      }
      return false;
    }
    for(let i=0, missing=Math.min(Math.max(0,balance.powerupCount-bottles.length),initial?balance.powerupCount:12);i<missing;i++) bottle();
    if (initial) return;
    const players=[...worms.values()].filter(w=>!w.bot);
    const sweetCap=balance.foodCount+Math.min(8000,Math.max(2000,players.length*400));
    const bottleCap=balance.powerupCount+20;
    for(const w of players) {
      let nearby=nearbyFood(w.x,w.y,35).filter(f=>f.kind<81&&f.source!=='death'&&food.has(f.id)&&Math.hypot(f.x-w.x,f.y-w.y)<35).length;
      const amount=Math.min(80,Math.max(0,balance.localFoodTarget-nearby),sweetCap-sweets);
      for(let i=0;i<amount;i++) {
        const p=spawnPosition(w,5+shape(w.mass).radius,34);
        if(p&&addFood(p)) sweets++;
      }
      const nearBottles=bottles.filter(f=>Math.hypot(f.x-w.x,f.y-w.y)<45).length;
      const amountBottles=Math.min(2,Math.max(0,balance.localPowerupTarget-nearBottles),bottleCap-bottles.length);
      for(let i=0;i<amountBottles;i++) bottle(w,true);
    }
  }
  function spawn(name, skin, bot = false, overrides = {}) {
    // Prefer space away from existing bodies, including the player's start lane.
    let p, bestClearance=-Infinity;
    for (let attempt = 0; attempt < 100; attempt++) {
      const candidate=point(balance.radius*(attempt<70&&random()<.85?.48:.94));
      let clearance=Infinity;
      for(const other of worms.values()){
        const radius=shape(other.mass).radius;
        for(const b of other.body)clearance=Math.min(clearance,Math.hypot(b.x-candidate.x,b.y-candidate.y)-radius);
      }
      if(clearance>bestClearance){bestClearance=clearance;p=candidate;}
      if(clearance>12){p=candidate;break;}
    }
    const firstPlayer = !bot && ![...worms.values()].some((w) => !w.bot);
    if (
      firstPlayer &&
      [...worms.values()].every((w) =>
        w.body.every((b) => Math.hypot(b.x, b.y) > shape(w.mass).radius+12),
      )
    )
      p = { x: 0, y: 0 };
    if(worms.size>=30000)throw new Error('The archived protocol has no free worm IDs.');
    while (worms.has(nextId)) {
      nextId = (nextId % 30000) + 1;
    }
    const id = nextId;
    nextId = (nextId % 30000) + 1;
    const w = {
      id,
      name: name.slice(0, 32) || "Guest",
      skin,
      bot,
      ...p,
      mass: balance.startingMass,
      angle: bot ? random() * Math.PI * 2 : 0,
      target: 0,
      boost: false,
      accelerating: false,
      age: 0,
      abilities: new Map(),
      kills: 0,
      ...overrides,
    };
    w.target = w.angle;
    w.body = initialBody(w);
    worms.set(w.id, w);
    recordBot(w);
    if (firstPlayer) {
      for (let i = 1; i < 19; i++) addFood({ x: w.x + i * 0.9, y: w.y }, 0.35);
    }
    return w;
  }
  function initialBody(w) {
    const s = shape(w.mass);
    if (s.length * s.radius * 2 < 25)
      return Array.from({ length: s.length }, (_, i) => ({
        x: w.x - Math.cos(w.angle) * s.radius * i * 2,
        y: w.y - Math.sin(w.angle) * s.radius * i * 2,
      }));
    const r = Math.min(20, Math.max(4, (s.length * s.radius) / Math.PI)),
      limit = balance.radius - 2 * r - 5;
    const distance = Math.hypot(w.x, w.y);
    if (distance > limit) {
      w.x *= limit / distance;
      w.y *= limit / distance;
    }
    const cx = w.x - Math.sin(w.angle) * r,
      cy = w.y + Math.cos(w.angle) * r;
    return Array.from({ length: s.length }, (_, i) => ({
      x: cx + Math.sin(w.angle - (i * 2 * s.radius) / r) * r,
      y: cy - Math.cos(w.angle - (i * 2 * s.radius) / r) * r,
    }));
  }
  function has(w, id) {
    return (w.abilities.get(id) || 0) > time;
  }
  function abilityState(w) {
    return ABILITIES.filter((a) => has(w, a.id)).map((a) => ({
      id: a.id,
      name: a.name,
      remaining: w.abilities.get(a.id) - time,
      fraction: Math.min(1, (w.abilities.get(a.id) - time) / a.duration),
    }));
  }
  function changeMass(w, mass) {
    const oldShape=shape(w.mass);
    w.mass=mass;
    const grown=shape(mass);
    // Grow from the current tail, keeping the existing path and head position.
    while(w.body.length<grown.length)w.body.push({...w.body.at(-1)});
    w.body.length=grown.length;
    if(grown.length===200&&grown.radius>oldShape.radius){
      const points=w.body.flatMap(p=>[p.x,p.y]);
      stackTail(points,grown.length,oldShape.radius,grown.radius);
      w.body.forEach((p,i)=>{p.x=points[2*i];p.y=points[2*i+1];});
    }
  }
  function consume(w, f) {
    if (!food.delete(f.id)) return;
    eaten.set(f.id, w.id);
    const ability = ABILITIES.find((a) => a.kind === f.kind);
    if(f.kind===87){const score=balance.massPickupScoreMin+Math.floor(random()*(balance.massPickupScoreMax-balance.massPickupScoreMin+1));changeMass(w,w.mass+score/50);} else if (ability) {
      // Refresh only this effect; distinct multipliers stack independently.
      w.abilities.set(ability.id, time + ability.duration);
    } else {
      const multiplier =
        ABILITIES.reduce(
          (product, a) => product * (a.multiplier && has(w, a.id) ? a.multiplier : 1),
          1,
        );
      changeMass(w,w.mass+f.value*multiplier);
    }
  }
  function kill(w, killer = null, headshot = false) {
    recordBot(w);
    if (!worms.delete(w.id)) return;
    const drops = deathFoodPositions(w, shape(w.mass).radius, random),
      added = [];
    for (const position of drops) {
      // Quantized food IDs can coincide. Retry nearby positions so a death in
      // an existing food pile does not silently lose the dropped mass.
      for (let attempt = 0; attempt < 8; attempt++) {
        const angle = (added.length + attempt) * 2.399963229728653,
          offset = attempt * 0.015;
        let x = position.x + Math.cos(angle) * offset,
          y = position.y + Math.sin(angle) * offset;
        const d = Math.hypot(x, y),
          limit = balance.radius - 0.35;
        if (d > limit) {
          x *= limit / d;
          y *= limit / d;
        }
        const food = addFood({ x, y }, 1, Math.floor(random() * 28), 0);
        if (food) {
          food.source = "death";
          food.expiresAt = time + balance.deathFoodLifetime * (0.8 + random() * 0.4);
          added.push(food);
          break;
        }
      }
    }
    // Preserve total nourishment independently of how many sweets are drawn.
    const value = (w.mass * balance.dropFraction) / Math.max(1, added.length);
    const score=w.mass*50;
    // Small deaths leave modest sweets and a faint halo, easing into rich
    // remains above 500 score rather than abruptly changing at the threshold.
    const smallDropSize=.24+.14*Math.min(1,score/500);
    const richBlend=Math.max(0,Math.min(1,(score-500)/1500));
    for (const food of added) {
      food.value = value;
      // The archived client caps the candy sprite at 0.5, but uses the size
      // field to give rich drops the large orange/white star glow in footage.
      const richSize=Math.min(3, 0.8 + Math.sqrt(value) * 0.7);
      food.size = (smallDropSize+(richSize-smallDropSize)*richBlend) * (0.85 + random() * 0.3);
      // Tiny pieces need close contact. Only visually substantial remains get
      // the source worm's full attraction, with a smooth size-based transition.
      const attraction=Math.pow(Math.max(0,Math.min(1,(food.size-.4)/.45)),2);
      food.collectRadius=.3+(deathFoodReach(w.mass)-.3)*attraction;
    }
    const oldDrops = [...food.values()].filter((f) => f.source === "death");
    for (let i = 0; i < oldDrops.length - balance.deathFoodBudget; i++)
      food.delete(oldDrops[i].id);
    if (killer && worms.has(killer.id)) {
      killer.kills++;
      if (headshot) killer.headshots = (killer.headshots || 0) + 1;
    }
    kills.push({
      victim: w.id,
      killer: killer?.id,
      headshot,
      score: Math.floor(w.mass * 50),
      rank: 1 + [...worms.values()].filter((other) => other.mass > w.mass).length,
      bot: w.bot,
      name: w.name,
      skin: w.skin,
      worm: w,
    });
  }
  function moveBody(w, x, y) {
    const s = shape(w.mass);
    while (w.body.length < s.length) w.body.push({ ...w.body.at(-1) });
    w.body.length = s.length;
    let old = { ...w.body[0] };
    const distance = Math.hypot(old.x - x, old.y - y);
    if (!distance) return;
    const h = s.radius / (s.radius + distance);
    w.body[0] = { x, y };
    for (let i = 1; i < w.body.length; i++) {
      const previous = { ...w.body[i] };
      // The archived client's final point uses its fractional segment length.
      const tail = i === w.body.length - 1;
      const f = tail
        ? (s.fraction * s.radius) / (s.fraction * s.radius + distance)
        : h;
      w.body[i] = {
        x: w.body[i - 1].x * (1 - 2 * f) + (previous.x + old.x) * f,
        y: w.body[i - 1].y * (1 - 2 * f) + (previous.y + old.y) * f,
      };
      old = previous;
    }
  }
  let controlBounds=new Map();
  function steerBot(w) {
    // Short, varied reaction delays make bots less precise without changing
    // their movement limits or restricting where they can roam.
    if(time < (w.botThinkAt || 0)) return;
    w.botThinkAt = time + 0.16 + random() * 0.12;
    let nearest,
      bestScore = -Infinity;
    for (const f of nearbyFood(w.x, w.y, 64)) {
      if(!food.has(f.id)||Math.hypot(f.x-w.x,f.y-w.y)>64)continue;
      const score=botFoodScore(w,f);
      if (score > bestScore) {
        bestScore = score;
        nearest = f;
      }
    }
    w.target = botHeading(w,nearest,time,balance.radius,random);
    if (Math.hypot(w.x, w.y) > balance.radius - 10)
      w.target = Math.atan2(-w.y, -w.x);
    for (const other of worms.values()) {
      if (other.id === w.id) continue;
      const safe = shape(w.mass).radius + shape(other.mass).radius + 1.1;
      if(!pathNearBox(w,w,controlBounds.get(other.id),safe))continue;
      const near = other.body.find(
        (p) => Math.hypot(p.x - w.x, p.y - w.y) < safe,
      );
      if (near) {
        w.target = Math.atan2(w.y - near.y, w.x - near.x);
        break;
      }
    }
  }
  function step() {
    ticks++;
    time = ticks * balance.step;
    eaten.clear();
    kills.length = 0;
    const deathFood = [];
    for (const f of food.values()) {
      if(f.expiresAt<=time)food.delete(f.id);
      else if(f.source==='death')deathFood.push(f);
    }
    foodGrid=food.snapshotGrid();
    controlBounds=new Map([...worms.values()].map(w=>[w.id,boundsOf(w.body)]));
    const previous = new Map(
      [...worms].map(([id, w]) => [id, { x: w.x, y: w.y, angle:w.angle, mass:w.mass, spine:visibleSpine(w.body) }]),
    );
    for (const w of worms.values()) {
      w.age += balance.step;
      for (const [id, expiry] of w.abilities)
        if (expiry <= time) w.abilities.delete(id);
      if (w.adminPaused || (w.bot && controls.botsFrozen)) {
        w.speed = 0;
        w.accelerating = false;
        w.turnVelocity = 0;
        continue;
      }
      if (w.bot) {
        w.boost=botBoost(w,time,balance,random);
        steerBot(w);
      }
      w.accelerating =
        w.boost && (w.mass > balance.boostFloor || w.infiniteBoost);
      w.speed =
        (w.accelerating ? balance.boostSpeed : balance.normalSpeed) *
        (w.accelerating && has(w, 0) ? 1.25 : 1);
      if (w.accelerating && !w.infiniteBoost)
        w.mass = Math.max(
          balance.boostFloor,
          w.mass - balance.boostLossPerSecond * balance.step,
        );
      const turn = turnRate(shape(w.mass).radius, w.speed, balance, has(w, 1), w.mass);
      moveWorm(w, w.speed, turn, balance.step);
      moveBody(w, w.x, w.y);
      controlBounds.set(w.id,boundsOf(w.body));
      const radius = shape(w.mass).radius;
      // Ordinary pickups stay local. Resolve contested remains after all
      // movement so player order cannot decide who gets the whole trail.
      const nearby=nearbyFood(w.x,w.y,radius+0.3+(has(w,2)?balance.magnetRange:0)+w.speed*balance.step);
      for (const f of nearby) {
        if(f.source==='death')continue;
        if(!food.has(f.id))continue;
        // Sweep the head movement so boost cannot skip a pickup between ticks.
        const foodReach = f.source === "death" ? f.collectRadius || 0.3 : 0.3;
        const reach = radius + foodReach + (has(w, 2) ? balance.magnetRange : 0);
        if (distanceToSegment(f, previous.get(w.id), w) < reach) consume(w, f);
      }
    }
    const collectors=[...worms.values()]
      .filter(w=>!w.adminPaused&&!(w.bot&&controls.botsFrozen))
      .map(w=>({w,radius:shape(w.mass).radius,magnet:has(w,2)}));
    for(const f of deathFood){
      if(!food.has(f.id))continue;
      const eligible=[];
      for(const {w,radius,magnet} of collectors){
        const distance=distanceToSegment(f,previous.get(w.id),w);
        const gap=Math.max(0,distance-radius);
        if(gap<(f.collectRadius||.3)+(magnet?balance.magnetRange:0)){
          // Contact with the body takes priority over remote attraction.
          // Otherwise compare surface distance, with stronger magnet pull.
          eligible.push({w,distance,contact:gap<=.3,priority:gap/(magnet?1.6:1)});
        }
      }
      if(!eligible.length)continue;
      eligible.sort((a,b)=>Number(b.contact)-Number(a.contact)||a.priority-b.priority||a.distance-b.distance||a.w.id-b.w.id);
      const winner=eligible[0];
      consume(winner.w,f);
    }
    // Decide deaths from the same snapshot, then apply them simultaneously.
    const deaths = new Map(),
      list = [...worms.values()];
    const spines = new Map(list.map((w) => [w.id, visibleSpine(w.body)]));
    const collisionBounds=new Map(list.map(w=>[w.id,boundsOf(previous.get(w.id).spine,spines.get(w.id))]));
    const heads=new Map(list.map(w=>[w.id,{
      from:headHitCenter(previous.get(w.id),balance),to:headHitCenter(w,balance),
    }]));
    for (const w of list) {
      if (w.adminPaused) continue;
      if (Math.hypot(w.x, w.y) > balance.radius - shape(w.mass).radius) {
        if (w.invincible) {
          const limit = balance.radius - shape(w.mass).radius - 0.1,
            d = Math.hypot(w.x, w.y);
          const x = (w.x * limit) / d,
            y = (w.y * limit) / d,
            dx = x - w.x,
            dy = y - w.y;
          w.body.forEach((p) => {
            p.x += dx;
            p.y += dy;
          });
          w.x = x;
          w.y = y;
          w.angle = w.target = Math.atan2(-y, -x);
          w.adminRevision = (w.adminRevision || 0) + 1;
          continue;
        }
        deaths.set(w.id, { w });
        continue;
      }
      if (w.age < 3 || w.invincible) continue;
      for (const other of list) {
        if (w.id === other.id || other.age < 3) continue;
        const headRadius = shape(w.mass).radius * balance.headHitRadius;
        const reach =
          headRadius + shape(other.mass).radius * balance.bodyHitRadius;
        const headReach =
          headRadius + shape(other.mass).radius * balance.headHitRadius;
        const head=heads.get(w.id),otherHead=heads.get(other.id);
        const headDistance = movingHeadDistance(head.from,head.to,otherHead.from,otherHead.to);
        if (headDistance < headReach) {
          // Resolve border priority at first contact, before fast heads cross
          // and swap places. Equal radial positions retain the size tie-break.
          const borderAdvantage = headBorderAdvantage(head.from,head.to,otherHead.from,otherHead.to,headReach);
          const ratio = w.mass / other.mass;
          if (borderAdvantage < -1e-6 || (Math.abs(borderAdvantage) <= 1e-6 && ratio <= 1.1))
            deaths.set(w.id, {
              w,
              killer: borderAdvantage < -1e-6 || ratio < 1 / 1.1 ? other : null,
              headshot: true,
            });
          continue;
        }
        if (pathNearBox(head.from,head.to,collisionBounds.get(other.id),reach)&&touchesBody(head.from,head.to,spines.get(other.id),reach,previous.get(other.id).spine)) {
          deaths.set(w.id, { w, killer: other });
        }
        if (deaths.has(w.id)) break;
      }
    }
    for (const d of deaths.values()) kill(d.w, d.killer, d.headshot);
    for (const w of worms.values()) recordBot(w);
    if (ticks % Math.max(1,Math.round(1 / balance.step)) === 0) replenish();
  }
  if (options.populate !== false) {
    replenish(true);
    for (let i = 0; i < balance.bots; i++) spawnBot(undefined,undefined,initialBotScore(random));
  }
  return {
    balance,
    worms,
    food,
    eaten,
    kills,
    spawn,
    spawnBot,
    botRecords,
    recordBot,
    resetBotProfiles,
    addFood,
    consume,
    kill,
    step,
    has,
    abilityState,
    controls,
    setWormMass(w,mass){
      changeMass(w,mass);
      w.adminRevision=(w.adminRevision||0)+1;
    },
    resizeWorm(w, mass) {
      w.mass = mass;
      w.body = initialBody(w);
      w.adminRevision = (w.adminRevision || 0) + 1;
    },
    point,
    get ticks() {
      return ticks;
    },
    get time() {
      return time;
    },
  };
}
function distanceToSegment(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    length = dx * dx + dy * dy;
  const t = length
    ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length))
    : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
function movingHeadDistance(a, b, c, d) {
  return distanceToSegment(
    { x: 0, y: 0 },
    { x: a.x - c.x, y: a.y - c.y },
    { x: b.x - d.x, y: b.y - d.y },
  );
}
function headHitCenter(w,balance) {
  const forward=shape(w.mass).radius*balance.headHitForward;
  return {x:w.x+Math.cos(w.angle)*forward,y:w.y+Math.sin(w.angle)*forward};
}
function headBorderAdvantage(a,b,c,d,reach) {
  const x=a.x-c.x,y=a.y-c.y,
    dx=(b.x-a.x)-(d.x-c.x),dy=(b.y-a.y)-(d.y-c.y),
    aa=dx*dx+dy*dy,bb=2*(x*dx+y*dy),cc=x*x+y*y-reach*reach;
  const t=cc<=0||aa===0 ? 0 : Math.max(0,Math.min(1,(-bb-Math.sqrt(Math.max(0,bb*bb-4*aa*cc)))/(2*aa)));
  return Math.hypot(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t)-Math.hypot(c.x+(d.x-c.x)*t,c.y+(d.y-c.y)*t);
}
module.exports = { BALANCE, ABILITIES, shape, deathFoodReach, createWorld };
