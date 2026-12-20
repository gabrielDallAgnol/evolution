// Do the sun's shadows crawl as he moves? The camera is fixed on a patch of ground he is not on, time stands still
// (no wind), and he is moved off-screen in 40 small steps; the shadow map follows him. Every point of the picture that
// changes between two steps is a shadow edge that moved though nothing did.
// **It does not yet separate shadows from the rest:** trees and grass change their detail as he moves, and that is
// most of what it counts (1,800 points a step of 518,400, whatever the shadows do). To be of use it needs those held still.
//   npm run play -- "?fair&quality=low" size=960x540 run=scripts/runs/shadow-crawl.js
const c = document.createElement('canvas');
c.width = g.renderer.domElement.width; c.height = g.renderer.domElement.height;
const d = c.getContext('2d', { willReadFrequently: true });
g.daytime.running = false;
g.teleport(-145, 0, 0); go(1);
window.view = [-150, 9, 6, -152, 0, -3];
let last = null, changed = 0, most = 0;
for (let i = 0; i < 40; i++) {
  g.teleport(-140 + i * 0.137, 0, 3 + i * 0.071);
  g.step(0, true);
  g.camera.position.set(view[0], view[1], view[2]); g.camera.lookAt(view[3], view[4], view[5]); g.camera.updateMatrixWorld();
  g.draw();
  d.drawImage(g.renderer.domElement, 0, 0);
  const now = d.getImageData(0, 0, c.width, c.height).data;
  if (last) { let n = 0; for (let k = 0; k < now.length; k += 4) if (Math.abs(now[k] - last[k]) + Math.abs(now[k + 1] - last[k + 1]) + Math.abs(now[k + 2] - last[k + 2]) > 36) n++; changed += n; most = Math.max(most, n); }
  last = now;
}
window.view = null;
return { pointsInPicture: c.width * c.height, changedAStepOnAverage: Math.round(changed / 39), mostInOneStep: most };
