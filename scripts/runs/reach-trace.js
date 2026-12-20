//   npm run play -- "?trials&thing=apple" run=scripts/runs/reach-trace.js
// One reach, traced: where the hand is against where it is sent, every frame.
const q = new URLSearchParams(location.search);
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: { KeyE: 'e' }[code] }));
const thing = g.useThings(q.get('thing') ?? 'the old axe')[0];
const angle = Number(q.get('angle') ?? 0);
g.teleport(thing.x + Math.sin(angle) * 1.5, 0, thing.z + Math.cos(angle) * 1.5);
for (let i = 0; i < 10; i++) g.step(1 / 30);
key('KeyE', true); g.step(1 / 30); key('KeyE', false);
const V = g.camera.position.constructor;
const rows = [];
const t0 = g.takes.length;
for (let i = 0; i < 300 && g.task; i++) {
  g.animator.trace = [];
  g.step(1 / 30);
  const tr = g.animator.trace.filter((x) => x.startsWith(g.task?.hand ?? 'x')).slice(0, 4).join(', ');
  const t = g.task;
  if (!t || t.phase === 'approach') continue;
  const f = new V(t.toward.x, 0, t.toward.y);
  const target = t.point.clone().addScaledVector(f, -0.09); target.y += 0.05;
  const hand = g.animator.handPoint(t.hand, null, new V());
  const d = hand.clone().sub(target);
  const wrist = g.animator.handBone(t.hand).getWorldPosition(new V());
  const wd = (wrist.distanceTo(target)*100).toFixed(1);
  const sh = g.animator.bone(t.hand==='right'?'RightArm':'LeftArm'); const sd = sh ? (sh.getWorldPosition(new V()).distanceTo(target)*100).toFixed(1) : '?';
  const side = new V(-f.z, 0, f.x);
  rows.push(`wrist ${wd} shoulder ${sd} ${t.phase} ${t.time.toFixed(2)}/${t.seconds.toFixed(2)} ${t.hand} off ${(d.length() * 100).toFixed(1)}cm: fwd ${(d.dot(f) * 100).toFixed(1)} up ${(d.y * 100).toFixed(1)} side ${(d.dot(side) * 100).toFixed(1)} | ${tr}`);
}
return { take: g.takes.slice(t0), rows: rows.filter((_, i) => i % 3 === 0) };
