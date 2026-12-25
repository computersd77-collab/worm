// Centerline samples used by the January client's st.na renderer, before its
// temporal interpolation. Collision tests follow the solid body, not its glow.
function visibleSpine(body) {
  if (body.length < 3) return body.map((p) => ({ ...p }));
  const points = [{ ...body[0] }];
  function sample(start, weights) {
    points.push({
      x: weights.reduce((s, w, i) => s + w * body[start + i].x, 0),
      y: weights.reduce((s, w, i) => s + w * body[start + i].y, 0),
    });
  }
  sample(0, [0.7265625, 0.296875, -0.0234375]);
  sample(0, [0.4375, 0.625, -0.0625]);
  sample(0, [0.1796875, 0.890625, -0.0703125]);
  for (let i = 0; i < body.length - 3; i++) {
    points.push({ ...body[i + 1] });
    sample(i, [-0.0703125, 0.8671875, 0.2265625, -0.0234375]);
    sample(i, [-0.0625, 0.5625, 0.5625, -0.0625]);
    sample(i, [-0.0234375, 0.2265625, 0.8671875, -0.0703125]);
  }
  const i = body.length - 3;
  points.push({ ...body[i + 1] });
  sample(i, [-0.0703125, 0.890625, 0.1796875]);
  sample(i, [-0.0625, 0.625, 0.4375]);
  sample(i, [-0.0234375, 0.296875, 0.7265625]);
  points.push({ ...body.at(-1) });
  return points;
}
function pointDistanceSquared(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    length = dx * dx + dy * dy;
  const t = length
    ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length))
    : 0;
  return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2;
}
function segmentDistanceSquared(a, b, c, d) {
  const cross = (p, q, r) =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const abC = cross(a, b, c),
    abD = cross(a, b, d),
    cdA = cross(c, d, a),
    cdB = cross(c, d, b);
  // Non-collinear intersections; collinear/zero-length edges use distances.
  if (
    abC * abD <= 0 &&
    cdA * cdB <= 0 &&
    (abC !== 0 || abD !== 0) &&
    (cdA !== 0 || cdB !== 0)
  )
    return 0;
  return Math.min(
    pointDistanceSquared(a, c, d),
    pointDistanceSquared(b, c, d),
    pointDistanceSquared(c, a, b),
    pointDistanceSquared(d, a, b),
  );
}
function unitRoots(coefficients) {
  const c=[...coefficients],scale=Math.max(...c.map(Math.abs));
  if(!scale)return [];
  while(c.length>1&&Math.abs(c.at(-1))<scale*1e-14)c.pop();
  if(c.length===1)return [];
  const value=t=>c.reduceRight((sum,n)=>sum*t+n,0);
  const critical=unitRoots(c.slice(1).map((n,i)=>n*(i+1)));
  const knots=[0,...critical.filter(t=>t>0&&t<1),1].sort((a,b)=>a-b),roots=[];
  for(const t of knots)if(Math.abs(value(t))<scale*1e-12)roots.push(t);
  for(let i=1;i<knots.length;i++){
    let lo=knots[i-1],hi=knots[i],left=value(lo),right=value(hi);
    if(left*right>=0)continue;
    for(let j=0;j<48;j++){
      const mid=(lo+hi)/2,at=value(mid);
      if((left<0)===(at<0)){lo=mid;left=at;}else hi=mid;
    }
    roots.push((lo+hi)/2);
  }
  return roots;
}
// Minimum distance over one shared time interval, with the head and both
// segment endpoints moving linearly between physics snapshots. Testing a
// spatial sweep against only the final body confuses contacts at different times.
function movingPointSegmentDistanceSquared(p0,p1,a0,b0,a1,b1){
  const rx=a0.x-p0.x,ry=a0.y-p0.y,
    vx=a1.x-p1.x-rx,vy=a1.y-p1.y-ry,
    sx=b0.x-a0.x,sy=b0.y-a0.y,
    ux=b1.x-a1.x-sx,uy=b1.y-a1.y-sy;
  const c0=rx*sy-ry*sx,c1=vx*sy-vy*sx+rx*uy-ry*ux,c2=vx*uy-vy*ux;
  const d0=sx*sx+sy*sy,d1=2*(sx*ux+sy*uy),d2=ux*ux+uy*uy;
  const times=[0,1,...unitRoots([c0,c1,c2]),...unitRoots([
    2*c1*d0-c0*d1,
    4*c2*d0+c1*d1-2*c0*d2,
    3*c2*d1,
    2*c2*d2,
  ])];
  for(const [x,y,dx,dy] of [[rx,ry,vx,vy],[rx+sx,ry+sy,vx+ux,vy+uy]]){
    const length=dx*dx+dy*dy;
    if(length)times.push(Math.max(0,Math.min(1,-(x*dx+y*dy)/length)));
  }
  let minimum=Infinity;
  for(const t of times){
    const r={x:rx+vx*t,y:ry+vy*t},s={x:r.x+sx+ux*t,y:r.y+sy+uy*t};
    minimum=Math.min(minimum,pointDistanceSquared({x:0,y:0},r,s));
  }
  return minimum;
}
function touchesBody(from, to, spine, reach, previousSpine = spine) {
  const minX = Math.min(from.x, to.x) - reach,
    maxX = Math.max(from.x, to.x) + reach;
  const minY = Math.min(from.y, to.y) - reach,
    maxY = Math.max(from.y, to.y) + reach;
  // The first three subsegments belong to the separately tested head.
  for (let i = 3; i < Math.max(spine.length,previousSpine.length); i++) {
    const a = spine[Math.min(i-1,spine.length-1)],
      b = spine[Math.min(i,spine.length-1)],
      oldA = previousSpine[Math.min(i-1,previousSpine.length-1)],
      oldB = previousSpine[Math.min(i,previousSpine.length-1)];
    if (
      Math.max(a.x, b.x, oldA.x, oldB.x) < minX ||
      Math.min(a.x, b.x, oldA.x, oldB.x) > maxX ||
      Math.max(a.y, b.y, oldA.y, oldB.y) < minY ||
      Math.min(a.y, b.y, oldA.y, oldB.y) > maxY
    )
      continue;
    const stationary=a.x===oldA.x&&a.y===oldA.y&&b.x===oldB.x&&b.y===oldB.y;
    const distance=stationary?segmentDistanceSquared(from,to,a,b):movingPointSegmentDistanceSquared(from,to,oldA,oldB,a,b);
    if (distance < reach * reach) return true;
  }
  return false;
}
module.exports = {
  visibleSpine,
  pointDistanceSquared,
  segmentDistanceSquared,
  touchesBody,
  movingPointSegmentDistanceSquared,
};
