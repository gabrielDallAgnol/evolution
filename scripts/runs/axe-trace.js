// npm run play -- run=scripts/runs/axe-trace.js   (window.mode = "stow" in a line before, or edit, to trace putting it away)
// Frame by frame through taking the axe from the hip while running: where the hand jumps and the tool turns.
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
const tap = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code })); go(1 / 60); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code })); };
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
if (!g.equipment.carried.includes('axe')) { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); }
g.teleport(-122, 0, -1.5);
g.setCamera(-Math.PI / 2, 0.2, 4);
go(0.3);
const mode = window.mode ?? "draw";
if (mode === 'stow') { for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { tap('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); } }
key('KeyW', true); key('ShiftLeft', true);
go(1);
tap('KeyQ');
const root = g.heroModel;
const V = g.camera.position.constructor, Q = g.camera.quaternion.constructor;
const rows = [];
let last, step, before, turning;
for (let f = 0; f < 80 && (f < 3 || g.toolSwitch); f++) {
  go(1 / 60);
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const p = g.animator.handBone('right').getWorldPosition(new V()).applyMatrix4(inv);
  let note = '';
  if (last) { const s = p.clone().sub(last); if (step) { const j = s.distanceTo(step) * 100; if (j > 4) note += ` hand ${j.toFixed(1)}cm`; } step = s; }
  last = p;
  const tool = g.equipment.heldObject?.();
  if (tool) {
    const now = new V(0, 1, 0).applyQuaternion(tool.getWorldQuaternion(new Q())).applyQuaternion(root.getWorldQuaternion(new Q()).invert());
    if (before) { const turn = before.angleTo(now); if (turning !== undefined && Math.abs(turn - turning) * 57.3 > 8) note += ` tool ${(Math.abs(turn - turning) * 57.3).toFixed(0)}°`; turning = turn; }
    before = now;
  } else { before = undefined; turning = undefined; }
  if (note) rows.push(`${f} ${g.toolSwitch ? g.toolSwitch.phase + ' u=' + (g.toolSwitch.time / g.toolSwitch.seconds).toFixed(2) : '-'}${note}`);
}
key('KeyW', false); key('ShiftLeft', false);
return rows;
