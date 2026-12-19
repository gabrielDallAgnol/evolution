// npm run play -- "?cave" run=scripts/runs/cave-walk.js   Walks the hero out of the cave as a player would: from where he wakes,
// along the cave's line, through the mouth and the falls into the upper pool. Says how far he got and where he stuck.
const { CAVE, WAKE, faceZ } = await import('/src/game/world/outcropPlace.ts');
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const route = [...CAVE].reverse().map((p) => ({ x: p.x, z: p.z }));
route.push({ x: CAVE[0].x, z: CAVE[0].z + 4 }); // out through the falls, into the pool
const log = [];
g.teleport(WAKE.x, 0, WAKE.z); go(0.4);
let stuck = null;
for (const [i, t] of route.entries()) {
  const start = performance.now();
  let close = false;
  for (let f = 0; f < 600; f++) {
    const [dx, dz] = [t.x - g.body.x, t.z - g.body.z];
    if (Math.hypot(dx, dz) < 0.9) { close = true; break; }
    g.setCamera(Math.atan2(-dx, -dz), 0.25);
    key('KeyW', true);
    go(1 / 30);
  }
  key('KeyW', false);
  log.push(`${i}: to (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) ${close ? 'reached' : 'NOT reached'} at (${g.body.x.toFixed(2)}, ${g.body.z.toFixed(2)}) · ${document.querySelector('#hud-place')?.textContent}`);
  if (!close) { stuck = i; break; }
}
const out = g.body.z > faceZ(g.body.x) + 1;
await shot('cave_walk_end');
return { out, stuck, log };
