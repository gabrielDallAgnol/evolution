// The feet on sloping ground, over the edge of the cave's floor (6 cm) and at other frame rates:
//   npm run play -- "?fair&blind" run=scripts/runs/ground-slopes.js size=160x100
// He walks and runs a second and stops, up and down the steepest places near the start, on and off a floor's edge,
// and on the flat at 30 and 120 frames a second. For each: how far a foot's step in one frame stands out from the
// frames either side ("pop", cm: a foot put somewhere else at once), the deepest an ankle goes under its standing
// height over the ground beneath it (cm; a heel rolling up tips it), and the same for both feet once he has stopped.
const { groundHeight } = await import('/src/game/world/level.ts');
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const feet = [bone('LeftFoot'), bone('RightFoot')];
const V = feet[0].position.constructor;
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {}; // (nothing to knock him down)
const height = (x, z, y = 50) => groundHeight(g.level, x, z, y) ?? 0;
const { spawn } = g.level;
const slopes = [];
for (let x = spawn.x - 70; x < spawn.x + 70; x += 2) for (let z = spawn.z - 70; z < spawn.z + 70; z += 2) {
  const rise = (d) => (height(x + d, z) - height(x, z)) / d;
  const m = rise(1.5);
  if (Math.abs(m) > 0.12 && Math.abs(m) < 0.5 && [-1.5, 3, 4.5].every((d) => Math.abs(rise(d) - m) < 0.08)) slopes.push([x, z, m]);
}
slopes.sort((a, b) => Math.abs(b[2]) - Math.abs(a[2]));
const places = slopes.filter((_, i) => i % Math.max(1, Math.floor(slopes.length / 5)) === 0).slice(0, 5).map(([x, z, m]) => ({ name: `slope ${m.toFixed(2)}`, x, z, fps: 60 }));
// The edge of the cave's floor (6 cm, the only floor there is), over its mouth: out of the cave is toward greater z.
// (Taken as the middle of the floor's left side, it was inside the rock: he was put in a wall and never went over an edge.)
const mouth = g.level.surfaces.filter((s) => !s.land).sort((a, b) => b.z1 - a.z1)[0];
if (mouth) {
  const x = (mouth.x0 + mouth.x1) / 2;
  places.push({ name: 'onto the cave floor', x, z: mouth.z1 + 0.8, fps: 60, yaw: 0 }, { name: 'off the cave floor', x, z: mouth.z1 - 0.8, fps: 60, yaw: Math.PI });
}
for (const fps of [30, 60, 120]) places.push({ name: `flat, ${fps} fps`, x: spawn.x + 6, z: -1.5, fps });
const out = {};
for (const { name, x, z, fps, yaw } of places) for (const way of [1, -1]) for (const run of [false, true]) {
  if (!name.startsWith('slope') && way < 0) continue;
  g.teleport(x, height(x, z, yaw === undefined ? 50 : 1), z);
  g.setCamera(yaw ?? (way > 0 ? -Math.PI / 2 : Math.PI / 2), 0.2);
  const step = (seconds, each) => { for (let i = 0; i < Math.round(seconds * fps); i++) { g.step(1 / fps, false); each?.(); } };
  step(0.6);
  const from = [g.controller.pos.x, g.controller.pos.y, g.controller.pos.z];
  const rows = [];
  const note = () => { g.heroModel.updateMatrixWorld(true); rows.push(feet.map((f) => { const p = f.getWorldPosition(new V()); return { p, over: (p.y - height(p.x, p.z, p.y + 0.5) - g.animator.footRestY) * 100 }; })); };
  if (run) key('ShiftLeft', true);
  key('KeyW', true);
  step(1, note);
  key('KeyW', false);
  key('ShiftLeft', false);
  step(1, note);
  let [pop, under] = [0, 0];
  for (const i of [0, 1]) {
    const moved = rows.map((r, n) => (n ? r[i].p.distanceTo(rows[n - 1][i].p) * 100 : 0));
    for (let n = 2; n < rows.length - 1; n++) pop = Math.max(pop, moved[n] - Math.max(moved[n - 1], moved[n + 1]));
    for (const r of rows) under = Math.min(under, r[i].over);
  }
  const { pos } = g.controller;
  out[`${name}${way < 0 ? ', the other way' : ''}, ${run ? 'run' : 'walk'}`] = `pop ${pop.toFixed(1)}, deepest ${under.toFixed(1)}, at rest ${rows.at(-1).map((r) => r.over.toFixed(1)).join(' and ')}; went ${Math.hypot(pos.x - from[0], pos.z - from[2]).toFixed(1)} m, up ${((pos.y - from[1]) * 100).toFixed(0)} cm${/floor/.test(name) && Math.abs(pos.y - from[1]) < 0.03 ? ': HE NEVER WENT OVER THE EDGE' : ''}`;
}
return out;
