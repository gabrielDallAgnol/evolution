// npm run play -- run=scripts/runs/axe-stow-sheet.js   Putting the axe away while running, every other frame: scratch/shots/stow_sheet.jpg
const tap = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code })); go(1 / 60); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code })); };
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
if (!g.equipment.carried.includes('axe')) { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); }
g.teleport(-122, 0, -1.5);
g.setCamera(-Math.PI / 2, 0.2, 4);
go(0.3);
for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { tap('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
const held = g.equipment.held;
key('KeyW', true); key('ShiftLeft', true);
go(1);
tap('KeyQ');
const log = [];
for (let i = 0; i < 14; i++) {
  go(2 / 60);
  const b = g.body;
  window.view = [b.x + 0.6, 1.3, b.z + 1.7, b.x, 0.9, b.z];
  log.push(g.toolSwitch ? `${g.toolSwitch.phase} ${g.toolSwitch.time.toFixed(2)}` : 'none');
  await shot(`stow${String(i).padStart(2, '0')}`);
}
key('KeyW', false); key('ShiftLeft', false);
await sheet('stow', 5, 0.55);
return { held, log };
