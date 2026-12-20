// His legs through strikes, and through a strike left by starting to move: in each frame, are his knees or his ankles
// crossed (the left one to the right of the right one, across the way his hips face), and how near together they
// come. Also how many frames after a tap to move the strike gives way. Cases: a strike at nothing whole; one left by
// a tap of W a third of the way in; the same two at a slime (the aimed stroke); and three strikes in a row at a slime.
//   npm run play -- "?fair" run=scripts/runs/strike-legs.js
const THREE = await import('/node_modules/.vite/deps/three.js');
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const tap = (code) => { key(code, true); go(1 / 60); key(code, false); };
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const B = Object.fromEntries(['Hips', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'].map((n) => [n, bone(n)]));
const P = (b) => b.getWorldPosition(new THREE.Vector3());
g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles());
for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { tap('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
const home = { x: g.body.x, y: g.body.y, z: g.body.z };
const slime = () => [...g.slimes.list].sort((a, b) => Math.hypot(a.body.x - g.body.x, a.body.z - g.body.z) - Math.hypot(b.body.x - g.body.x, b.body.z - g.body.z))[0];
const out = {};
let shots = 0;
const run = async (name, { atSlime, moveAt, strikes = 1 }) => {
  for (let i = 0; i < 240 && g.controller.state === 'attack'; i++) go(1 / 60);
  if (atSlime) { const one = slime(); g.teleport(one.body.x, g.body.y, one.body.z - one.body.radius - 0.6); g.setCamera(Math.PI, 0.2, 4); go(0.2); key('KeyW', true); go(0.06); key('KeyW', false); go(0.5); }
  else { g.teleport(home.x, home.y, home.z); go(0.8); }
  tap('KeyJ');
  let crossedKnees = 0, crossedAnkles = 0, nearKnees = Infinity, nearAnkles = Infinity, frames = 0, n = 1, gaveWay = null, tappedAt = -1, worst = null;
  for (let i = 0; i < 260; i++) {
    if (moveAt !== undefined && tappedAt < 0 && g.controller.state === 'attack' && g.controller.time >= moveAt) { key('KeyW', true); tappedAt = i; }
    if (tappedAt >= 0 && i === tappedAt + 30) key('KeyW', false);
    go(1 / 60);
    if (tappedAt >= 0 && gaveWay === null && g.controller.state !== 'attack') gaveWay = i - tappedAt + 1;
    if (g.controller.state === 'attack' && n < strikes && g.controller.time > 0.5) { tap('KeyJ'); n++; }
    if (g.controller.state !== 'attack' && (tappedAt < 0 || i > tappedAt + 45) && i > 20) break;
    // Across the way his hips face.
    const across = new THREE.Vector3(1, 0, 0).applyQuaternion(B.Hips.getWorldQuaternion(new THREE.Quaternion())); across.y = 0; across.normalize();
    const knees = P(B.LeftLeg).sub(P(B.RightLeg)).dot(across), ankles = P(B.LeftFoot).sub(P(B.RightFoot)).dot(across);
    frames++;
    if (knees < 0) crossedKnees++;
    if (ankles < 0) crossedAnkles++;
    if (knees < nearKnees) { nearKnees = knees; worst = i; }
    nearAnkles = Math.min(nearAnkles, ankles);
    if (new URLSearchParams(location.search).get('shots') === name && i % 6 === 0 && shots < 16) { g.setCamera(g.heroYaw, 0.1, 2.6, 0.7); await shot(`legs_${String(shots++).padStart(2, '0')}`); }
  }
  key('KeyW', false);
  out[name] = `frames ${frames}; knees crossed ${crossedKnees}, nearest ${(nearKnees * 100).toFixed(0)} cm; ankles crossed ${crossedAnkles}, nearest ${(nearAnkles * 100).toFixed(0)} cm` + (moveAt !== undefined ? `; the strike gave way ${gaveWay} frames after the tap` : '');
};
await run('at nothing, whole', {});
await run('at nothing, W tapped at a third', { moveAt: 0.33 });
await run('at nothing, three in a row', { strikes: 3 });
await run('at a slime, whole', { atSlime: true });
await run('at a slime, W tapped at a third', { atSlime: true, moveAt: 0.33 });
await run('at a slime, three in a row', { atSlime: true, strikes: 3 });
if (shots) await sheet('legs_', 8);
return out;
