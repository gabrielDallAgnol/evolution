// npm run play -- run=scripts/runs/falls.js   The falls from the side close up, the side further off, the front and low in front (scratch/shots/falls_*.jpg).
const { OUTCROP: O } = await import('/src/game/world/outcropPlace.ts');
const views = {
  side_close: [O.x + 3.6, 1.3, O.z + 3.2, O.x, 1.6, O.z + 0.8],
  side_far: [O.x + 7.5, 2.0, O.z + 4.5, O.x, 2.4, O.z + 0.5],
  front: [O.x + 0.6, 1.6, O.z + 8, O.x, 2.3, O.z],
  low_front: [O.x + 1.2, 0.7, O.z + 4.6, O.x, 1.2, O.z + 1],
};
for (const [name, v] of Object.entries(views)) {
  g.teleport(v[0] + (v[0] - v[3]) * 0.2, 0, v[2] + (v[2] - v[5]) * 0.2); go(0.8);
  window.view = v;
  await shot('falls_' + name);
}
window.view = null;
return 1;
