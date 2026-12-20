// Taking a thing (the old axe by default; &thing=apple, jar, mushroom in "?trials"), walked up from many sides, E pressed: taken or not, and how far the hand was at the taking.
//   npm run play -- "?trials&thing=apple" run=scripts/runs/take-check.js
const q = new URLSearchParams(location.search);
let seed = Number(q.get('seed') ?? 1);
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const tries = Number(q.get('tries') ?? 16);
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: { KeyE: 'e', KeyW: 'w', ShiftLeft: 'Shift' }[code] }));
const frame = () => g.step(0.016 + rand() * 0.034);
const thing = g.useThings(q.get('thing') ?? 'the old axe')[0];
if (!thing) return 'no axe';
const home = { x: thing.x, z: thing.z };
const out = [];
for (let n = 0; n < tries; n++) {
  thing.place(home.x, home.z, 0);
  const [angle, far] = [rand() * Math.PI * 2, 1.2 + rand() * 1.8];
  g.teleport(home.x + Math.sin(angle) * far, 0, home.z + Math.cos(angle) * far);
  for (let i = 0; i < 10; i++) frame();
  g.setCamera(angle, 0.3);
  for (let i = 0; i < 5; i++) frame();
  const t0 = g.takes.length;
  key('KeyE', true); frame(); key('KeyE', false);
  const what = g.task?.usable?.label;
  let frames = 0;
  for (let i = 0; i < 600; i++) { frame(); frames++; if (!g.task && i > 3) break; }
  const tk = g.takes.slice(t0).map((t) => `${t.what} ${t.cm.toFixed(1)}cm`).join('; ');
  out.push(`${(angle * 57.3).toFixed(0)}° ${far.toFixed(1)}m: ${what ?? 'nothing'} → ${thing.taken ? 'TAKEN' : 'missed'} (${frames} fr) ${tk}`);
  // drop it again: put it back by hand
  if (thing.taken) thing.place(home.x, home.z, 0);
}
return out;
