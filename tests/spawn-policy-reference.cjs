// Compare optimization logic under the same intentional gameplay policies.
// The saved pre-optimization source itself remains untouched.
module.exports=source=>source.replace(
  'attempt<70&&random()<.85?.48:.94',
  'attempt<70&&random()<(bot ? .9 : .85)?(bot ? .4 : .48):.94',
).replaceAll('mass / .32), -.003)', 'mass / .32), .012)').replace('dropFraction: 0.55,','dropFraction: 0.55,dropFractionMax: 0.70,').replace(
  'const value = (w.mass * balance.dropFraction) / Math.max(1, added.length);',
  'const dropFraction = balance.dropFraction + random() * (balance.dropFractionMax - balance.dropFraction);const value = (w.mass * dropFraction) / Math.max(1, added.length);',
).replace('initialBotScore }','initialBotScore, botSkill }').replace(
  'w.botThinkAt = time + 0.16 + random() * 0.12;',
  'const skill=botSkill(w),awareness=1.1+skill*(1.5+shape(w.mass).radius*.3);w.botThinkAt = time + 0.16 - skill*.06 + random() * (0.12-skill*.04);',
).replace('const priority=botFoodPriority(f);','const priority=botFoodPriority(f,w,skill);')
 .replace('wormShape(w).radius + wormShape(other).radius + 1.1','wormShape(w).radius + wormShape(other).radius + awareness')
 .replace('shape(w.mass).radius + shape(other.mass).radius + 1.1','shape(w.mass).radius + shape(other.mass).radius + awareness')
 .replace('radius = balance.radius - 3','radius = Math.max(0,balance.radius-balance.foodBorderMargin-.05)')
 .replace('food.set(id, f);','if(Math.hypot(f.x,f.y)>balance.radius-balance.foodBorderMargin)return;food.set(id, f);')
 .replace('balance.radius - 2 ? p : null','balance.radius - balance.foodBorderMargin - .05 ? p : null')
 .replace('function kill(w, killer = null, headshot = false)', 'function kill(w, killer = null, headshot = false, dropFood = true)')
 .replace(/const drops = deathFoodPositions\(w, (wormShape\(w\)|shape\(w.mass\))\.radius, random\),/, 'const drops = dropFood ? deathFoodPositions(w, $1.radius, random) : [],')
 .replace('limit = balance.radius - 0.35','limit = Math.max(0,balance.radius - balance.foodBorderMargin - .05)')
 .replace(/if \(Math.hypot\(w.x, w.y\) > balance.radius - (wormShape\(w\)|shape\(w.mass\))\.radius\) \{/, 'const headPath=heads.get(w.id),headRadius=shape(w.mass).radius*balance.headHitRadius;if(Math.max(Math.hypot(headPath.from.x,headPath.from.y),Math.hypot(headPath.to.x,headPath.to.y))+headRadius>=balance.radius){')
 .replace(/balance.radius - (wormShape\(w\)|shape\(w.mass\))\.radius - 0.1/, 'Math.max(0,balance.radius - shape(w.mass).radius*(balance.headHitRadius+balance.headHitForward) - .1)')
 .replace('deaths.set(w.id, { w });','deaths.set(w.id, { w, border:true });')
 .replace(/const head=heads.get\(w.id\),headRadius=(wormShape\(w\)|shape\(w.mass\))\.radius\*balance.headHitRadius;/,'const head=headPath;')
 .replace('kill(d.w, d.killer, d.headshot);','kill(d.w, d.killer, d.headshot, !d.border);')
 .replace('botName(random,[...worms.values()].map(w=>w.name),++botSequence)','botName(random,[...worms.values()].map(w=>w.name),++botSequence,botRecords)');
