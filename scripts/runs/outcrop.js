// npm run play -- run=scripts/runs/outcrop.js   The outcrop and its falls from four places (scratch/shots/outcrop_*.jpg), and the place name at the pool.
const { OUTCROP: O } = await import('/src/game/world/outcropPlace.ts');
const views = {
  approach: [O.x + 3, 2.0, O.z + 16, O.x, 2.6, O.z],
  pool: [O.x + 2.5, 1.6, O.z + 8, O.x, 2.2, O.z],
  side: [O.x + 13, 3.5, O.z + 8, O.x, 2.5, O.z - 2],
  wide: [O.x + 10, 6, O.z + 26, O.x, 2.5, O.z],
};
const out = {};
for (const [name, v] of Object.entries(views)) {
  // (The hero just behind the camera: what stands between the camera and the hero is drawn see-through.)
  g.teleport(v[0] + (v[0] - v[3]) * 0.15, 0, v[2] + (v[2] - v[5]) * 0.15); go(0.6);
  window.view = v;
  await shot('outcrop_' + name);
}
window.view = null;
out.place = (() => { g.teleport(O.x + 1.5, 0, O.z + 7); go(0.3); return document.querySelector('#hud-place')?.textContent; })();
return out;
