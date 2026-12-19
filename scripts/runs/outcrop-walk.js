// npm run play -- run=scripts/runs/outcrop-walk.js   Walks the hero at the outcrop's face from three places: where he stops against its line, and the wall's triangles.
const { faceZ } = await import('/src/game/world/outcropPlace.ts');
const out = [];
for (const x of [-183, -167.5, -186]) {
  g.teleport(x, 0, -33); g.setCamera(0, 0.3); go(0.3);
  hold('KeyW', 9);
  out.push({ x, stoppedZ: +g.body.z.toFixed(2), face: +faceZ(g.body.x).toFixed(2), place: document.querySelector('#hud-place')?.textContent });
}
const wall = g.scene.getObjectByName('Outcrop_Wall');
out.push({ wallTriangles: wall.geometry.index.count / 3 });
return out;
