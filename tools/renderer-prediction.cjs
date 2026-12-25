function predictedHead(worm,x,y,milliseconds){
  const speed=worm.qa?8:4;
  const dx=worm.ua[0]-worm.ua[2],dy=worm.ua[1]-worm.ua[3],distance=Math.hypot(dx,dy);
  return distance?{x:x+dx/distance*speed*milliseconds/1000,y:y+dy/distance*speed*milliseconds/1000}:{x,y};
}
module.exports={predictedHead};
