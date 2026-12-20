// The joins between his moves, measured: at each change from one move to another (stand to strike, run to roll, a
// strike's end, a block, a hit, a move tried by key), how suddenly the body's parts change speed, in his own frame
// (so that going along the ground does not count, only the pose). A join that jolts shows as a peak here.
//   npm run play -- "?fair" run=scripts/runs/joins.js
//   npm run play -- "?fair&joins=crossfade" run=scripts/runs/joins.js   (as before 20 December 2026; `joins=eased` the third way)
// For each join, over the quarter second after it:
// - kink: the most that a part's change of movement in one frame stands out from the frames either side of it (cm, at
//   60 frames a second). A move's own motion, however violent, changes over several frames; a join that jolts is one frame.
// - peak: the largest change of a part's movement from one frame to the next, the move's own motion included.
// docs/hero-moves.md.
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
const down = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code }));
const up = (code) => window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code }));
const NAMES = ['Hips', 'Spine2', 'Head', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'];
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const parts = NAMES.map(bone);
const Vec = parts[0].position.constructor;

if (!g.equipment.carried.includes('axe')) { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); }
for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { down('KeyQ'); go(1 / 60); up('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
go(0.5);

/** Every frame: what he is doing, and where each part is in his own frame. */
const rows = [];
let label = '';
const frame = () => {
  go(1 / 60);
  g.heroModel.updateMatrixWorld(true);
  const doing = `${g.controller.state}${g.controller.state === 'attack' ? g.controller.comboStep : ''}${g.animator.performing !== null ? `+${g.animator.performance.name}` : ''}`;
  rows.push({ label, doing, at: parts.map((p) => g.heroModel.worldToLocal(p.getWorldPosition(new Vec()))) });
};
const run = (name, seconds, keys = []) => { label = name; keys.forEach(down); for (let i = 0; i < Math.round(seconds * 60); i++) frame(); keys.forEach(up); };
const tap = (name, code, seconds) => { label = name; down(code); frame(); up(code); for (let i = 1; i < Math.round(seconds * 60); i++) frame(); };

run('stand', 0.6);
tap('strike from standing', 'KeyJ', 1.6);
run('walk', 1.2, ['KeyW']);
down('KeyW'); tap('strike from a walk', 'KeyJ', 1.6); up('KeyW');
run('stand', 0.6);
down('KeyW'); down('ShiftLeft'); run('run', 1.2); tap('roll from a run', 'Space', 1.4); tap('strike from a run', 'KeyJ', 1.6); up('KeyW'); up('ShiftLeft');
run('stop', 0.8);
label = 'block'; down('KeyK'); for (let i = 0; i < 40; i++) frame(); up('KeyK'); for (let i = 0; i < 40; i++) frame();
tap('struck', 'KeyH', 1.2);
tap('stretch (a move by key)', 'KeyI', 0.5);
for (let i = 0; i < 600 && g.animator.performing !== null; i++) frame();
run('after the stretch', 0.6);
run('stand', 0.6);

// The change of each part's movement between frames, and the joins: the frames where what he is doing changes.
const jolt = rows.map((r, i) => (i < 2 ? null : r.at.map((p, k) => p.clone().sub(rows[i - 1].at[k]).sub(rows[i - 1].at[k].clone().sub(rows[i - 2].at[k])).length() * 100)));
const median = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
/** How far frame i's change stands out from the three frames either side, for part k. */
const kinkAt = (i, k) => {
  const near = [];
  for (let j = i - 3; j <= i + 3; j++) if (j !== i && jolt[j]) near.push(jolt[j][k]);
  return near.length ? Math.max(0, jolt[i][k] - median(near)) : 0;
};
const joins = [];
for (let i = 3; i < rows.length - 1; i++) {
  if (rows[i].doing === rows[i - 1].doing) continue;
  let peak = 0, kink = 0, part = '';
  for (let j = i - 1; j < Math.min(rows.length, i + 15); j++) jolt[j].forEach((cm, k) => { peak = Math.max(peak, cm); const s = kinkAt(j, k); if (s > kink) { kink = s; part = NAMES[k]; } });
  joins.push({ t: +(i / 60).toFixed(2), during: rows[i].label, join: `${rows[i - 1].doing} > ${rows[i].doing}`, kink: +kink.toFixed(1), part, peak: +peak.toFixed(1) });
}
const table = joins.map((j) => `${String(j.t).padStart(6)}  ${j.join.padEnd(40)} kink ${String(j.kink).padStart(5)} cm ${j.part.padEnd(13)} peak ${String(j.peak).padStart(5)}  (${j.during})`);
saves['scratch/joins.json'] = JSON.stringify({ joins, jolt: jolt.map((r) => r && r.map((v) => +v.toFixed(2))), doing: rows.map((r) => r.doing) });
return {
  joins: table,
  'worst kink (cm)': Math.max(...joins.map((j) => j.kink)),
  'mean kink (cm)': +(joins.reduce((a, j) => a + j.kink, 0) / joins.length).toFixed(2),
};
