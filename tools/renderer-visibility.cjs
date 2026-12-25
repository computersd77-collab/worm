// Included inline in the archived renderer by restore-assets.cjs. Use the
// active canvas transform rather than assuming a camera transform here.
function wormVisible(worm, matrix, width, height) {
  // DOMMatrix components are native getters. Read them once, rather than
  // crossing into the browser six times for every control/display point.
  const {a,b,c,d,e,f}=matrix;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const deferred=worm._splineDeferred;
  const source=deferred?worm.va:worm.P,stride=deferred?2:3;
  const count = deferred?worm.ja:4 * worm.ja - 3;
  if (count < 1) return true;
  for (let point = 0; point < count; point++) {
    const x = source[stride * point], y = source[stride * point + 1];
    const screenX = a * x + c * y + e;
    const screenY = b * x + d * y + f;
    if (!Number.isFinite(screenX + screenY)) return true;
    minX = Math.min(minX, screenX); minY = Math.min(minY, screenY);
    maxX = Math.max(maxX, screenX); maxY = Math.max(maxY, screenY);
  }
  // Three radii cover rotated body sprites, face artwork and native glow.
  // Row sums also conservatively cover rotated or skewed canvas transforms.
  const radius = 3 * Math.abs(worm.ga);
  const padX = radius * (Math.abs(a) + Math.abs(c)) + 8 + (deferred?(maxX-minX)/8:0);
  const padY = radius * (Math.abs(b) + Math.abs(d)) + 8 + (deferred?(maxY-minY)/8:0);
  if (!Number.isFinite(padX + padY)) return true;
  return maxX + padX >= 0 && minX - padX <= width &&
    maxY + padY >= 0 && minY - padY <= height;
}
module.exports = {wormVisible};
