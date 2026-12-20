// Picking up the young slime by the house and carrying it: whether it is taken, what is said when not, and where the
// slime is against his hands while carried (a picture: scratch/shots/slime_carry.jpg).
//   npm run play -- run=scripts/runs/slime-carry.js size=600x700
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: { KeyE: 'e', KeyW: 'w' }[code] }));
const warns = [];
const warn = console.warn;
console.warn = (...a) => { warns.push(a.join(' ')); };
for (let i = 0; i < 300 && !g.useThings('slime').length; i++) g.step(1 / 30);
const slime = g.useThings('slime')[0];
const out = [];
for (const angle of [0, 1.6, 3.1, 4.7]) {
  slime.place(slime.x, slime.z, angle + Math.PI);
  g.teleport(slime.x + Math.sin(angle) * 1.4, 0, slime.z + Math.cos(angle) * 1.4);
  for (let i = 0; i < 5; i++) g.step(1 / 30);
  const w0 = warns.length;
  key('KeyE', true); g.step(1 / 30); key('KeyE', false);
  const what = g.task ? g.task.usable.label : 'nothing';
  for (let i = 0; i < 400; i++) { g.step(1 / 30); if (!g.task && i > 3) break; }
  for (let i = 0; i < 20; i++) g.step(1 / 30);
  const hands = ['left', 'right'].map((h) => g.animator.handBone(h).getWorldPosition(g.camera.position.clone()));
  const mid = hands[0].clone().add(hands[1]).multiplyScalar(0.5);
  out.push(`${angle}: E→${what}, ${slime.taken ? 'carried' : 'not taken'}; hands ${(hands[0].distanceTo(hands[1]) * 100).toFixed(0)} cm apart, middle ${(mid.y * 100).toFixed(0)} cm up; ${warns.slice(w0).join(' | ').slice(0, 200)}`);
  if (slime.taken) {
    g.setCamera(angle + Math.PI, 0.2, 2.6);
    for (let i = 0; i < 3; i++) g.step(1 / 30);
    await shot(`slime_carry_${out.length}`);
    key('KeyE', true); g.step(1 / 30); key('KeyE', false);
    for (let i = 0; i < 300 && (g.task || slime.taken); i++) g.step(1 / 30);
  }
}
console.warn = warn;
return out;
