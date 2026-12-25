// Body orientation is only consumed by sprite drawing. Remote worms still
// update their positions and head orientation on every original frame.
function prepareBodyAngles(worm) {
  const points=worm.P,length=worm.ja;
  for(let point=1,count=4*length-4;point<count;point++)
    points[3*point+2]=Math.atan2(points[3*point-2]-points[3*point+4],points[3*point-3]-points[3*point+3]);
  points[12*length-10]=Math.atan2(points[12*length-14]-points[12*length-11],points[12*length-15]-points[12*length-12]);
}
module.exports={prepareBodyAngles};
