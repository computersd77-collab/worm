function interpolationFraction(elapsed, predictionTime, now) {
  // Date.now can return the same timestamp for adjacent frames. In that case
  // the native blend becomes 0/0 and permanently poisons the canvas coordinates.
  if (!(elapsed > 0)) return 0;
  return Math.min(.5, elapsed / Math.max(elapsed, predictionTime - now + elapsed));
}
module.exports = { interpolationFraction };
