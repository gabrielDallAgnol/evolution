// npm run play -- run=scripts/runs/edge-approach.js   Runs at the cliff's edge in front of the house, then stands there:
// speed and distance to the lip every few frames, and a contact sheet (scratch/shots/edge_sheet.jpg) seen from the side.
const { toEdge } = await import('/src/game/hill.ts');
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
g.teleport(-146, 0, 8);
g.setCamera(Math.PI, 0.2, 5);
go(0.3);
key('KeyW', true); key('ShiftLeft', true);
const rows = [];
for (let f = 0; f < 300; f++) {
  if (f === 200) { key('KeyW', false); key('ShiftLeft', false); }
  go(1 / 60);
  const b = g.body;
  if (f % 10 === 0) rows.push(`${f} speed ${Math.hypot(b.vx, b.vz).toFixed(2)} to lip ${toEdge(b.x, b.z).toFixed(2)}`);
  if (f % 15 === 0 && f > 60) { window.view = [b.x + 3.2, 1.6, b.z - 0.6, b.x, 0.9, b.z + 0.3]; await shot(`edge${String(f).padStart(3, '0')}`); window.view = null; }
}
await sheet('edge', 5, 0.55);
return rows;
