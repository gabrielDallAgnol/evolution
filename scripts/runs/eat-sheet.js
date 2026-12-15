// npm run play -- run=scripts/runs/eat-sheet.js   Walks up to the fruit bush nearest the house, picks and eats:
// a contact sheet from the side (scratch/shots/eat_sheet.jpg), and what the task was every half second.
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { key(code, true); go(1 / 60); key(code, false); };
const bush = [...g.forest.fruitBushes].sort((a, b) => Math.hypot(a.x + 150, a.z + 4) - Math.hypot(b.x + 150, b.z + 4))[0];
g.teleport(bush.x, 0, bush.z - 1.3);
g.setCamera(Math.PI, 0.2, 4);
go(0.3);
key('KeyW', true); go(0.25); key('KeyW', false); go(0.4);
tap('KeyE');
const log = [];
for (let f = 0; f < 330 && (f < 5 || g.task); f++) {
  go(1 / 60);
  if (f % 30 === 0) log.push(g.task ? `${g.task.action} ${g.task.phase} ${g.task.time.toFixed(2)}` : 'none');
  if (f % 18 === 0) { const b = g.body; window.view = [b.x + 1.7, 1.3, b.z + 0.5, b.x, 0.9, b.z + 0.4]; await shot(`eat${String(f).padStart(3, '0')}`); window.view = null; }
}
await sheet('eat', 5, 0.6);
return { bush: [bush.x, bush.z, bush.kind], log };
