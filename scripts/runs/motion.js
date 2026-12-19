// npm run play -- "?trials" run=scripts/runs/motion.js   How economical eating from a bush is: the hand's path, its pushes,
// the joints' turning and how together they start (src/game/labs/motionMeasure.ts), and a contact sheet from the side
// (scratch/shots/motion_sheet.jpg). Set window.motionUse = 'drink' before, or edit the line below, for drinking.
const { MotionMeasure } = await import('/src/game/labs/motionMeasure.ts');
const use = window.motionUse ?? 'eat';
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { key(code, true); go(1 / 60); key(code, false); };
if (use === 'eat') {
  const home = g.level.spawn;
  const bush = [...g.forest.fruitBushes].sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z))[0];
  g.teleport(bush.x, 0, bush.z - 1.3); g.setCamera(Math.PI, 0.2); go(0.33); key('KeyW', true); go(0.25); key('KeyW', false); go(0.42);
} else {
  g.teleport(-160.6, 0, 2.2); g.setCamera(Math.PI / 2, 0.2); go(0.33); key('KeyW', true); go(0.5); key('KeyW', false); go(0.33);
}
tap('KeyE');
let m = null, t = 0;
// From the side of the hand at work, a little ahead of the hero.
const view = () => { const b = g.body; const w = g.task?.toward ?? { x: 0, y: 1 }; const s = g.task?.hand === 'left' ? 1 : -1; return [b.x + s * 2.3 * w.y + 0.6 * w.x, 1.3, b.z - s * 2.3 * w.x + 0.6 * w.y, b.x + 0.2 * w.x, 0.95, b.z + 0.2 * w.y]; };
for (let f = 0; f < 600 && (f < 5 || g.task); f++) {
  go(1 / 60);
  if (g.task?.phase !== 'act') continue;
  m ??= new MotionMeasure(g.heroModel, g.task.hand);
  m.add(t);
  if (Math.round(t * 60) % 10 === 0) { window.view = view(); await shot(`motion${String(Math.round(t * 60)).padStart(3, '0')}`); window.view = null; }
  t += 1 / 60;
}
await sheet('motion', 6, 0.7);
const r = m?.report();
if (!r) return 'the use did not begin';
const top = Object.entries(r.turnedDeg).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([b, d]) => `${b} ${d}`).join(', ');
return [`${use}: ${r.seconds} s, hand path ${r.pathCm} cm in ${r.pushes} pushes (curvature ${r.curvature.join(' ')}), peak ${r.peakSpeed} m/s`,
  `joints turned ${r.turnedTotalDeg}° in all: ${top}`,
  `joints start apart by ${r.spreadS.join(' ')} s; free hand moved ${r.freeHandCm} cm`,
  `speed |${r.speed}|`];
