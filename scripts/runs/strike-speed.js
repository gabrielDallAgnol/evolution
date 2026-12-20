// How the speed of an aimed strike rises and falls: the right hand's turning (degrees a second) and the axe's edge
// (metres a second), every frame of one strike at a point 0.9 m up straight ahead, as a row of numbers and as a few
// measures to set beside a reference (scratch/genshin/study.cjs, docs/strike-aim.md): how many times its usual
// speed the hand reaches, how long it is above half its top speed, how still it is at the top of the wind-up and after
// the blow.
//   npm run play -- "?fair" run=scripts/runs/strike-speed.js        (&h=0.5 for another height)
const THREE = await import('/node_modules/.vite/deps/three.js');
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
const { CUT_EDGE } = await import('/src/game/hero/chop.ts');
const q = new URLSearchParams(location.search);
const tap = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); go(1 / 60); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
if (!g.equipment.carried.includes('axe')) { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); }
for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { tap('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
go(1);
const yaw = g.heroYaw, fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
g.strikeTarget = { point: new THREE.Vector3(g.body.x, g.body.y + +(q.get('h') ?? 0.9), g.body.z).addScaledVector(fwd, 0.85), normal: fwd.clone().negate() };
const hand = g.animator.handBone('right');
tap('KeyJ');
const turn = [], edge = [];
let lastQ = null, lastE = null, blow = -1, seconds = 0;
for (let i = 0; i < 120; i++) {
  go(1 / 60);
  if (g.controller.state !== 'attack') break;
  seconds += 1 / 60;
  const axe = g.equipment.heldObject();
  const Q = hand.getWorldQuaternion(new THREE.Quaternion()), E = axe.localToWorld(CUT_EDGE.clone());
  if (lastQ) { turn.push(Math.round(THREE.MathUtils.radToDeg(Q.angleTo(lastQ)) * 60)); edge.push(+(E.distanceTo(lastE) * 60).toFixed(1)); }
  if (blow < 0 && E.distanceTo(g.strikeTarget.point) < 0.03) blow = turn.length;
  lastQ = Q; lastE = E;
}
g.strikeTarget = null;
const top = Math.max(...edge.slice(0, blow + 1)), usual = edge.reduce((a, b) => a + b, 0) / edge.length;
const before = edge.slice(0, Math.max(1, blow));
const slowest = Math.min(...before.slice(6));
return {
  'strike (s)': +seconds.toFixed(2),
  'blow at (s)': +(blow / 60).toFixed(2),
  "edge's top speed before the blow (m/s)": top,
  'top over usual': +(top / usual).toFixed(1),
  'time above half the top speed, before the blow (s)': +(before.filter((v) => v > top / 2).length / 60).toFixed(2),
  'slowest in the wind-up, after the first tenth of a second (m/s), and when (s)': `${slowest}, ${((before.indexOf(slowest, 6)) / 60).toFixed(2)}`,
  'edge in the 0.15 s after the blow, most (m/s)': Math.max(...edge.slice(blow + 1, blow + 10)),
  'edge, m/s each frame': edge.map((v) => Math.round(v)).join(' '),
  'hand, deg/s each frame (hundreds)': turn.map((v) => Math.round(v / 100)).join(' '),
};
