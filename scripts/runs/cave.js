// npm run play -- run=scripts/runs/cave.js   Inside the cave: the waking chamber under the crack, the low passage, the wet chamber, the mouth from inside, and the hill from outside.
const { CAVE, WAKE } = await import('/src/game/world/outcropPlace.ts');
const at = (i) => CAVE[i];
const shots = {
  wake: [at(7).x + 2, 1.7, at(7).z - 1.5, WAKE.x, 1.0, WAKE.z + 1],
  wake_up: [at(6).x + 2.5, 1.4, at(6).z + 3, at(6).x - 0.5, 3.5, at(6).z - 1.5],
  low: [at(5).x - 0.5, 1.5, at(5).z - 2.5, at(4).x, 1.0, at(4).z + 1],
  wet: [at(3).x, 1.8, at(3).z - 2, at(1).x, 1.2, at(1).z],
  mouth: [at(2).x - 0.5, 1.5, at(2).z - 1, at(0).x, 1.2, at(0).z + 3],
  hill: [-175.5 + 22, 9, -41.2 + 22, -175.5, 5, -41.2 - 12],
};
for (const [name, v] of Object.entries(shots)) {
  g.teleport(v[0] + (v[0] - v[3]) * 0.15, 0, v[2] + (v[2] - v[5]) * 0.15); go(0.6);
  window.view = v;
  await shot('cave_' + name);
}
window.view = null;
g.teleport(WAKE.x, 0, WAKE.z); go(0.4);
return { place: document.querySelector('#hud-place')?.textContent, body: [g.body.x.toFixed(2), g.body.z.toFixed(2)] };
