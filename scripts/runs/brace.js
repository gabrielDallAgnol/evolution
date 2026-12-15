// npm run play -- run=scripts/runs/brace.js   Walks into the tree nearest the yard and pushes on: a hand should go out flat
// against the trunk. Prints how far each hand is from the bark; contact sheet in scratch/shots/brace_sheet.jpg.
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const home = g.level.spawn;
const tree = [...g.level.trees].sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z))[0];
const V = g.camera.position.constructor;
g.teleport(tree.x, 0, tree.z - tree.radius - 1.6);
g.setCamera(Math.PI, 0.2, 4);
go(0.3);
key('KeyW', true);
const rows = [];
for (let f = 0; f < 150; f++) {
  if (f === 110) key('KeyW', false);
  go(1 / 60);
  const b = g.body;
  if (f % 15 === 0) {
    const gap = (hand) => { const p = g.animator.handBone(hand).getWorldPosition(new V()); return +(Math.hypot(p.x - tree.x, p.z - tree.z) - tree.radius).toFixed(2); };
    rows.push(`${f} hero ${(Math.hypot(b.x - tree.x, b.z - tree.z) - tree.radius).toFixed(2)} m from bark, hands L ${gap('left')} R ${gap('right')}`);
    window.view = [b.x + 1.6, 1.6, b.z - 1.6, (b.x + tree.x) / 2, 1.0, (b.z + tree.z) / 2];
    await shot(`brace${String(f).padStart(3, '0')}`);
    window.view = null;
  }
}
await sheet('brace', 5, 0.6);
return rows;
