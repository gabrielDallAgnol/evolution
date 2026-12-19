// npm run play -- run=scripts/runs/wade.js   Wades into the middle of the pool and stands: contact sheet (scratch/shots/wade_sheet.jpg)
// and how deep the water is and how high each hand is over it.
const { depthAt, WATER_Y } = await import('/src/game/world/land.ts');
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const V = g.camera.position.constructor;
g.teleport(-160.6, 0, 2.2);
g.setCamera(Math.PI / 2, 0.2, 4);
go(0.3);
key('KeyW', true);
const rows = [];
for (let f = 0; f < 240; f++) {
  if (f === 150) key('KeyW', false);
  go(1 / 60);
  if (f % 20 === 0) {
    const b = g.body;
    const over = (h) => +(g.animator.handBone(h).getWorldPosition(new V()).y - WATER_Y).toFixed(2);
    rows.push(`${f} deep ${depthAt(b.x, b.z).toFixed(2)} hands over water L ${over('left')} R ${over('right')}`);
    window.view = [b.x - 0.4, 1.3, b.z + 2.6, b.x, 0.6, b.z];
    await shot(`wade${String(f).padStart(3, '0')}`);
    window.view = null;
  }
}
await sheet('wade', 6, 0.6);
return rows;
