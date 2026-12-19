// npm run play -- run=scripts/runs/drink-sheet.js   Drinking at the pool with the axe in the other hand: hand jumps printed, and scratch/shots/dr_sheet.jpg
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
const tap = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code })); go(1 / 60); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code })); };
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
if (!g.equipment.carried.includes('axe')) { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); }
for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { tap('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
g.teleport(-160.6, 0, 2.2);
g.setCamera(Math.PI / 2, 0.2);
key('KeyW', true); go(0.5); key('KeyW', false); go(0.33);
tap('KeyE');
window.sheetEvery = 12;
const root = g.heroModel;
const V = g.camera.position.constructor;
const rows = [];
const last = {}, step = {};
for (let f = 0; f < 300 && (f < 3 || g.task); f++) {
  go(1 / 60);
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  for (const hand of ['left', 'right']) {
    const p = g.animator.handBone(hand).getWorldPosition(new V()).applyMatrix4(inv);
    if (last[hand]) { const s = p.clone().sub(last[hand]); if (step[hand]) { const j = s.distanceTo(step[hand]) * 100; if (j > 3) rows.push(`${f} ${hand} ${j.toFixed(1)}cm ${g.task ? g.task.action + ' ' + g.task.phase + ' ' + g.task.time.toFixed(2) : 'none'}`); } step[hand] = s; }
    last[hand] = p;
  }
  if (window.sheetEvery && f % window.sheetEvery === 0) { const b = g.body; window.view = [b.x - 0.9, 0.9, b.z - 1.6, b.x - 0.2, 0.5, b.z]; await shot(`dr${String(f).padStart(3, '0')}`); }
}
if (window.sheetEvery) await sheet('dr', 5, 0.6);
return { held: g.equipment.held, rows };
