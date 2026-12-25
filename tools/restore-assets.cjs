// Recover only same-site assets. The user's downloaded archive stays untouched.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const out = path.join(root, "public");
const har = JSON.parse(
  fs.readFileSync(path.join(root, "web.archive.org.har"), "utf8"),
);
let count = 0;
for (const entry of har.log.entries) {
  const match = entry.request.url.match(
    /^https:\/\/web\.archive\.org\/web\/\d+[^/]*\/https?:\/\/wormate\.io(\/[^?#]*)/,
  );
  if (!match || entry.response.status !== 200 || !entry.response.content.text)
    continue;
  const name = match[1];
  if (!/^\/(textures|images|fonts|css)\//.test(name)) continue;
  const target = path.resolve(out, "." + name);
  if (!target.startsWith(out + path.sep)) throw new Error("Unsafe asset path");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const content = entry.response.content;
  let data =
    content.encoding === "base64"
      ? Buffer.from(content.text, "base64")
      : content.text;
  if (name.endsWith(".css"))
    data = String(data).replace(
      /https?:\/\/web\.archive\.org\/web\/\d+[^/]*\/https?:\/\/wormate\.io/g,
      "",
    );
  fs.writeFileSync(target, data);
  count++;
}
// Keep the original renderer, texture dictionary, interpolation and input protocol.
// Omit the old account, advertising and social-network application shell.
const source = fs.readFileSync(
  path.join(root, "Wormate.io Adventures Non-Stop_files/game.js.Download"),
  "utf8",
);
const start = source.indexOf('"use strict"');
const end = source.indexOf("}(window),");
if (start < 0 || end < start)
  throw new Error("Unexpected archived client format");
let engine = source.slice(start, end) + "}(window);\n";
function patch(before, after) {
  if (!engine.includes(before))
    throw new Error("Archived patch anchor missing: " + before.slice(0, 70));
  engine = engine.replace(before, after);
}
// Plain-colour sprites already exist in the recovered atlas. Register four
// additional skins so the native preview, selector and renderer all use them.
const sheetSkins=require('../public/skin-catalog.js').skins;
// Use the supplied artwork directly; existing candy and six potion sprites stay native.
fs.copyFileSync(path.join(root,'100700_portions.png'),path.join(out,'textures','portions-extra.png'));
fs.copyFileSync(path.join(root,'100700_abilities.png'),path.join(out,'textures','abilities-extra.png'));
patch('textureDict:{','textureDict:{TAbilitiesExtra:{url:"/textures/abilities-extra.png"},');
patch('regionDict:{','regionDict:{ZoomAbility:{texture:"TAbilitiesExtra",x:0,y:64,w:64,h:64},');
patch('textureDict:{','textureDict:{TExtra:{url:"/textures/portions-extra.png"},');
patch('regionDict:{','regionDict:{ZoomBottle:{texture:"TExtra",x:158,y:302,w:40,h:58},MassBottle:{texture:"TExtra",x:242,y:290,w:50,h:64},');
// Packed source rectangles have different aspect ratios. Place each bottle on
// a transparent square so native square drawing does not stretch its artwork.
patch('i(s.portionDict,function(t,n){', '["ZoomBottle","MassBottle"].forEach(function(name){var r=e[name],c=h.createElement("canvas");c.width=c.height=64;var height=58,width=height*r.e/r.f;c.getContext("2d").drawImage(r.b,r.c,r.d,r.e,r.f,(64-width)/2,3,width,height);e[name]={b:c,c:0,d:0,e:64,f:64}});i(s.portionDict,function(t,n){');
patch('87:{base:"P087",glow:"PG1"}', '87:{base:"MassBottle",glow:"PG1"},88:{base:"ZoomBottle",glow:"PG1"}');
patch('5:{base:"A05"}', '5:{base:"A05"},6:{base:"ZoomAbility"}');
patch('textureDict:{','textureDict:{TSheet:{url:"/textures/skins-expanded.png"},');
const sheetCells=[...new Set([434,...sheetSkins.flatMap(s=>[...(s.face===undefined?[]:[s.face]),...s.frames.flatMap(f=>typeof f==='number'?[f]:[f.cell,f.background])])])];
patch('regionDict:{','regionDict:{'+sheetCells.map(i=>`Sheet${i}:{texture:"TSheet",x:${i%30*68},y:${Math.floor(i/30)*68},w:64,h:64},`).join(''));
patch('}},portionUnknown:{base:"PUNK",glow:"PG0"}',
  '},35:{prime:"26c6da",base:["B7"],glow:["G7"]},36:{prime:"fc714a",base:["Bb"],glow:["Gb"]},37:{prime:"feec64",base:["Bc"],glow:["Gc"]},38:{prime:"83c13b",base:["B5"],glow:["G5"]}},portionUnknown:{base:"PUNK",glow:"PG0"}');
patch('T.l(function(t,e){return t-e})', 'window.wormateFlagSkins&&window.wormateFlagSkins(e,T),T.l(function(t,e){return t-e})');
// A plain flag-skin face must not erase the corresponding body-pattern phase.
patch('f=l[0],jt.drawImage', 'f=h.face||l[0],jt.drawImage');
patch('var k=b[C/3%b.length];', 'var k=0===C&&m.face?m.face:b[C/3%b.length];');
// Keep the original silent kill-event parser: no KILL/HEADSHOT text is shown.
// Large leaderboard scores exceed the column width. The native truncation
// helper called substring on numeric scores, throwing once every render frame.
// Exact integer scores also avoid float32 rounding at large masses. Use the
// existing text-message transport so leaderboard updates do not wait behind
// the native body packet queue.
patch('function W(t,e){', 'window.wormateSetLeaderboard=function(board){Kt=board.online;Ft=board.rank;for(var a=0;a<10;a++){var row=board.rows[a],entry=At[a];entry.R=!!row;if(row){entry.S=row.id===Wt.s;entry.T=row.name;entry.G=row.score;entry.V=o(row.skin).i}}};function W(t,e){');
patch('function J(t){function e(t,e,n,a,o){o||(o=u);',
  'function J(t){function e(t,e,n,a,o){o||(o=u);if(typeof t==="number"&&a>0){var text=String(t),width=Ct.measureText(text).width;Ct.save();Ct.textAlign=o===c?"right":o===h?"center":"left";Ct.fillText(text,e+(o===c?a:o===h?a/2:0),n,a);Ct.restore();return Math.min(a,width)}t=String(t);');
// Slightly larger candy artwork, including death drops, with matching glow.
// Bottle artwork and food values/reach use their existing sizes.
patch('var n=e?.6:Math.min(.5,t.ma)', 'var n=e?.6:1.15*Math.min(.5,t.ma)');
patch('var n=(e?.65:1)*Math.min(4,t.ka)', 'var n=(e?.65:1.15)*Math.min(4,t.ka)');
// Drain multiple packets per frame. The old switch returned after one packet,
// causing long backlogs in background tabs and behind bursts of food updates.
patch(
  "for(var t=void 0,e=0;e<10;e++){if(!(t=dt.shift()))return;",
  "for(var t=void 0,e=0;e<128;e++){if(!(t=dt.shift()))return;",
);
engine = engine.replace(
  /case ([0-6]):return void ([A-Za-z]+)\(t,1\);/g,
  "case $1:$2(t,1);break;",
);
patch("dt.push(e)}}}", "dt.push(e);document.hidden&&X()}}}");
// The local server runs at 40 Hz. Match its prediction horizon and sample input
// every frame instead of retaining the old 100 ms polling delay.
patch('var s=95;', 'var s=25;');
// Keep receiving and drawing the arena after death until Continue is pressed.
// The old death handler otherwise closes the transport after five seconds.
patch('zt=St;var t=It;setTimeout(function(){t==It&&null!=t&&(It.close(),It=null)},5e3),Tt(!0,[Math.floor(Wt.G),Ft])',
  'zt=Ut;Tt(!0,[Math.floor(Wt.G),Ft])');
// Menu transitions must release the old connection and match state immediately,
// rather than depending on an asynchronous close event or the five-second death timer.
patch('return $(),[tt,et,nt,at,ot,rt,it,ut]',
  'return $(),[tt,et,nt,at,ot,rt,it,ut,function(){var old=It;It=null;zt=St;dt.length=0;Xt={};Zt={};Wt.z=true;Wt.J=false;Wt.A(.25);ce=4+12.5*Wt.ga;he=.5*ne/ce;Wt.C={};Wt.ia=1;Wt.ha=0;Wt.ta.fill(0);Wt.ua.fill(0);Wt.va.fill(0);Wt.P.fill(0);Vt=300;Qt=new ct;At.forEach(function(row){row.R=false});if(old&&old.readyState<2)old.close()}]');
patch('n.safeSend=function(t){n&&1===n.readyState?n.send(t):setTimeout(function(){n.safeSend(t)},100)}',
  'n.safeSend=function(t){if(n&&n.readyState===1)n.send(t);else if(n&&n.readyState===0)setTimeout(function(){n.safeSend(t)},100)}');
// The stage is display:none on the menu. Its zero offset dimensions must not
// collapse the menu background/HUD buffers when resizing or returning from death.
engine=engine.replaceAll('w.offsetWidth','(w.offsetWidth||t.innerWidth)').replaceAll('w.offsetHeight','(w.offsetHeight||t.innerHeight)');
patch('}})},100),_(),t.addEventListener', '}})},16),_(),t.addEventListener');
// Keep legacy one-byte controls compatible on the server, while this local
// client sends precise angles instead of quantizing every turn to 2.8 degrees.
patch('if(It&&Vt!=r){var i=new ArrayBuffer(1),u=new DataView(i);u.setInt8(0,r),It.safeSend(i),Ht=t,Jt=n,Vt=r}',
  'if(It&&(Vt===300||Math.abs(Math.atan2(Math.sin(t-Ht),Math.cos(t-Ht)))>.0005||Jt!==n)){var i=new ArrayBuffer(6),u=new DataView(i);u.setUint8(0,130);u.setFloat32(1,t);u.setUint8(5,n?1:0);It.safeSend(i);Ht=t;Jt=n;Vt=r}');
patch('(.5*ne/ce-he)', '(.5*ne/ce*(window.localCameraZoom||1)*(Wt.z&&Wt.C[6]&&Wt.C[6].D?.7:1)-he)');
patch('he=n(5,200,', 'he=n(Wt.z&&Wt.C[6]&&Wt.C[6].D?3.5:5,200,');
const {interpolationFraction}=require('./renderer-interpolation.cjs');
patch('function V(t){',interpolationFraction.toString().replace('function interpolationFraction(', 'function _interpolationFraction(')+'function V(t){');
patch('Math.min(.5,1*e/(this.sa-t+e))', '_interpolationFraction(e,this.sa,t)');
patch('jt.setTransform(1,0,0,1,0,0),jt.drawImage(Gt,0,0,te,ee)',
  'window.wormateDrawDebug&&window.wormateDrawDebug(jt,[Wt].concat(Object.keys(Xt).map(function(id){return Xt[id]}))),jt.setTransform(1,0,0,1,0,0),jt.drawImage(Gt,0,0,te,ee)');
// Restore the earlier straight-line head prediction without a buffered display delay.
const predictionSource=require('./renderer-prediction.cjs').predictedHead.toString().replace('function predictedHead(', 'function _predictedHead(');
patch('function V(t){',predictionSource+'function V(t){');
patch('var h=o[0]-o[2],c=o[1]-o[3],l=Math.hypot(h,c),g=o[0]+h/l*(this.qa?8:4)*s/1e3,f=o[1]+c/l*(this.qa?8:4)*s/1e3;',
  'var predicted=_predictedHead(this,o[0],o[1],s),g=predicted.x,f=predicted.y;');
// Optional read-only observation for browser regression tests/developer tools.
// Match server tail growth above the native control-count cap. Apply to all
// interpolation buffers so prediction cannot instantly undo the overlap.
patch('t.prototype.A=function(t){var e=this.ja;', 't.prototype.A=function(t){var oldRadius=this.ga,e=this.ja;');
patch('},t.prototype.I=function(t,e){this.sa=vt,this.ja=e;', ';if(window.wormateStackTail){window.wormateStackTail(this.ta,this.ja,oldRadius,this.ga);window.wormateStackTail(this.ua,this.ja,oldRadius,this.ga);window.wormateStackTail(this.va,this.ja,oldRadius,this.ga)}},t.prototype.I=function(t,e){this.sa=vt,this.ja=e;');
// All worms start at 16 score, including the pre-handshake/reset frame.
// Match the server's slightly faster thickness growth, not its length.
patch('this.ga=.025*(5+.9*n);', 'this.ga=.025*(5+.9*n)*Math.pow(Math.max(1,t/.32),.012);');
engine=engine.replaceAll('.A(.25)', '.A(.32)');
// Float32(0.32) is slightly below 0.32. Remove only tiny near-integer roundoff
// so the native floor-based HUD does not show 15 for a score-16 spawn.
patch('this.G=50*t;', 'this.G=50*t;var roundedScore=Math.round(this.G);if(Math.abs(this.G-roundedScore)<.0001)this.G=roundedScore;');
patch('function V(t){', 'function V(t){if(typeof window.wormateObserveFrame==="function")window.wormateObserveFrame({x:Wt.P[0],y:Wt.P[1],radius:Wt.ga,angle:Wt.P[2],score:Math.floor(Wt.G),zoom:he});');
// Cull only drawing work outside the canvas. All interpolation, input, world
// updates, effects and simulation still run at their existing rates.
patch('function V(t){','function V(t){function _inView(x,y,r){if(!Number.isFinite(x+y+r))return true;r=Math.abs(r)+2/h;return x+r>=viewL&&x-r<=viewR&&y+r>=viewT&&y-r<=viewB}');
patch('var h=he*qt;jt.save()', 'var h=he*qt,viewL=u-ae/h,viewR=u+(te-ae)/h,viewT=s-oe/h,viewB=s+(ee-oe)/h;jt.save()');
// Test visibility in the actual canvas transform, retaining a wide margin for
// sprite rotation, facial artwork and glow. Never change body interpolation.
const visibilitySource=require('./renderer-visibility.cjs').wormVisible.toString().replace('function wormVisible(', 'function _wormVisible(');
patch('function V(t){','function V(t){'+visibilitySource);
patch('function e(e){if(e){var n=e.ga','function e(e){if(e&&_wormVisible(e,jt.getTransform(),te,ee)){var n=e.ga');
// Keep native position prediction and the head angle for every worm. Body
// angles are needed only for sprites: calculate them when a remote worm draws.
const {prepareSpline,nativeSpline}=require('./renderer-spline.cjs');
patch(nativeSpline,'if(this===Wt||window.localHitboxes){'+nativeSpline+';this._splineDeferred=false}else{i[0]=r[0];i[1]=r[1];i[3]=.7265625*r[0]+.296875*r[2]-.0234375*r[4];i[4]=.7265625*r[1]+.296875*r[3]-.0234375*r[5];i[2]=Math.atan2(i[1]-i[4],i[0]-i[3]);this._splineDeferred=true}');
patch('function V(t){',prepareSpline.toString().replace('function prepareSpline(', 'function _prepareSpline(')+'function V(t){');
const nativeBodyAngles='for(var z=1,O=4*u-4;z<O;z++)i[3*z+2]=Math.atan2(i[3*z-2]-i[3*z+4],i[3*z-3]-i[3*z+3]);i[12*u-10]=Math.atan2(i[12*u-14]-i[12*u-11],i[12*u-15]-i[12*u-12])';
patch(nativeBodyAngles,'if(this===Wt||window.localHitboxes){'+nativeBodyAngles+'}');
const angleSource=require('./renderer-angles.cjs').prepareBodyAngles.toString().replace('function prepareBodyAngles(', 'function _prepareBodyAngles(');
patch('function V(t){',angleSource+'function V(t){');
patch('if(e&&_wormVisible(e,jt.getTransform(),te,ee)){var n=e.ga','if(e&&_wormVisible(e,jt.getTransform(),te,ee)){if(e._splineDeferred)_prepareSpline(e);else if(e!==Wt)_prepareBodyAngles(e);var n=e.ga');
// Both food passes share a canvas save/restore. Track their alpha in JS and
// update the canvas only when a sprite is visible. Invalid alpha assignments
// must retain the preceding valid value, just as Canvas2D does.
patch('jt.save(),jt.globalCompositeOperation="lighter";for(var f in Zt)',
  'jt.save(),jt.globalCompositeOperation="lighter";var foodAlpha=jt.globalAlpha;for(var f in Zt)');
patch('jt.globalAlpha=(e?.9:.3)*t.ia,jt.drawImage(a.b,a.c,a.d,a.e,a.f,o-n,i-n,2*n,2*n)',
  'drawVisibleFood(t,e,n,o,i,true)');
patch('jt.globalAlpha=t.ia,jt.drawImage(a.b,a.c,a.d,a.e,a.f,o-n,i-n,2*n,2*n)',
  'drawVisibleFood(t,e,n,o,i,false)');
patch('function V(t){',`function V(t){
  function drawVisibleFood(food,bottle,radius,x,y,glow){
    var alpha=glow?(bottle?.9:.3)*food.ia:food.ia;
    if(alpha>=0&&alpha<=1)foodAlpha=alpha;
    if(!_inView(x,y,radius))return;
    var artwork=r(food.Q()),sprite=glow?artwork.k:artwork.j;
    jt.globalAlpha=foodAlpha;
    jt.drawImage(sprite.b,sprite.c,sprite.d,sprite.e,sprite.f,x-radius,y-radius,2*radius,2*radius);
  }
`);
patch('a=r(t.Q()).k,o=t.la.x,i=t.la.y;t.ma>.05&&(', 'o=t.la.x,i=t.la.y;t.ma>.05&&(');
patch('a=r(t.Q()).j,o=t.la.x,i=t.la.y;drawVisibleFood', 'o=t.la.x,i=t.la.y;drawVisibleFood');
// A long worm may cross the canvas with most of its body off screen. Retain
// every native sample, but omit off-canvas glow draws and body transforms.
const glowDraw='jt.drawImage(f.b,f.c,f.d,f.e,f.f,T-y,w-y,2*y,2*y)';
if(engine.split(glowDraw).length!==3)throw Error('Missing two native worm glow draws');
engine=engine.replaceAll(glowDraw,'_inView(T,w,y)&&'+glowDraw);
patch('d=e.P[3*p+2],jt.save(),jt.translate(T,w),jt.rotate(d),f=l[p%l.length],jt.drawImage(f.b,f.c,f.d,f.e,f.f,-n,-n,a,a),jt.restore()',
  'd=e.P[3*p+2],_inView(T,w,Math.SQRT2*n)&&(jt.save(),jt.translate(T,w),jt.rotate(d),f=l[p%l.length],jt.drawImage(f.b,f.c,f.d,f.e,f.f,-n,-n,a,a),jt.restore())');
patch('window.wormateDrawDebug&&window.wormateDrawDebug(jt,', 'window.localHitboxes&&window.wormateDrawDebug&&window.wormateDrawDebug(jt,');
fs.writeFileSync(
  path.join(out, "original-game.js"),
  "// Recovered Wormate.io client, archived January 5, 2017.\n// Local compatibility patches are documented in tools/restore-assets.cjs.\n" +
    engine,
);
console.log(`Recovered ${count} assets and the original game engine.`);
