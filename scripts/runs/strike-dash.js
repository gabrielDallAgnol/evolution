// The dash to where a strike at an animal is made from (game.ts `beginDash`, chop.ts `perfectStand`): he is put at
// several distances from a slime and on four sides of it, attack is pressed once, and for each: did he dash and how
// far, how long from the press to the strike beginning, how far he then stands from the slime's middle (the ring: it
// should be the same from everywhere), what the arm had left to make up, how far the wrist was left short, and how
// far the edge is from the point aimed at when the blow lands. A picture of each at the blow from his side.
//   npm run play -- "?fair" run=scripts/runs/strike-dash.js size=300x300
const THREE = await import('/node_modules/.vite/deps/three.js');
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
const { CONTACT, CUT_EDGE } = await import('/src/game/hero/chop.ts');
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const tap = (code) => { key(code, true); go(1 / 60); key(code, false); };
g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles());
for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { tap('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
const rows = [];
let n = 0;
for (const [side, cam] of [['south', Math.PI], ['east', -Math.PI / 2], ['north', 0], ['west', Math.PI / 2]]) for (const gap of [0.1, 0.6, 1.2, 2.0]) {
  for (let i = 0; i < 300 && g.controller.state !== 'idle'; i++) go(1 / 60);
  const one = [...g.slimes.list].sort((a, b) => Math.hypot(a.body.x - g.body.x, a.body.z - g.body.z) - Math.hypot(b.body.x - g.body.x, b.body.z - g.body.z))[0];
  const dir = { south: [0, -1], north: [0, 1], east: [-1, 0], west: [1, 0] }[side];
  g.teleport(one.body.x + dir[0] * (one.body.radius + gap + 0.3), g.body.y, one.body.z + dir[1] * (one.body.radius + gap + 0.3));
  // (Turned to face it: a short step toward it with the camera behind him.)
  g.setCamera(cam, 0.2, 4); go(0.2); key('KeyW', true); go(0.05); key('KeyW', false); go(0.6);
  const start = new THREE.Vector2(g.body.x, g.body.z), far0 = Math.hypot(one.body.x - g.body.x, one.body.z - g.body.z);
  tap('KeyJ');
  let bent = '', began = -1, at = null, ring = 0, moved = 0, slime0 = null;
  for (let i = 0; i < 150; i++) {
    go(1 / 60);
    if (began < 0 && g.controller.state === 'attack') { began = i + 1; ring = Math.hypot(one.body.x - g.body.x, one.body.z - g.body.z); moved = Math.hypot(g.body.x - start.x, g.body.y - start.y) && Math.hypot(g.body.x - start.x, g.body.z - start.y); slime0 = [one.body.x, one.body.z]; }
    if (began >= 0 && !at && g.controller.state === 'attack' && g.controller.time >= (window.__STRIKE__?.[g.controller.comboStep % 3]?.contact ?? CONTACT)) {
      const axe = g.equipment.heldObject(); axe.updateWorldMatrix(true, false);
      const edge = axe.localToWorld(CUT_EDGE.clone());
      // (The point aimed at, as the game works it out for a slime, where the slime was when the strike began.)
      const [nx, nz] = [g.body.x - slime0[0], g.body.z - slime0[1]], nl = Math.hypot(nx, nz) || 1, r = one.body.radius;
      const aimedAt = new THREE.Vector3(slime0[0] + (nx / nl) * 0.82 * r * 0.5, one.object.position.y + r * 1.3 + 0.57 * r * 0.5, slime0[1] + (nz / nl) * 0.82 * r * 0.5);
      bent = g.strikeAim.last.share > 0 ? `bent ${g.strikeAim.last.movedCm.toFixed(0)} cm and ${g.strikeAim.last.turnedDeg.toFixed(0)}°, edge ${(edge.distanceTo(aimedAt) * 100).toFixed(1)} cm from the point` : '';
      at = { plan: g.chop.plan, wrist: Math.round(g.animator.wristShort.right * 57.3), edgeFromSlimeTop: Math.hypot(edge.x - one.body.x, edge.z - one.body.z), up: edge.y - g.body.y };
      g.setCamera(g.heroYaw + Math.PI / 2, 0.1, 3, 0.8); await shot(`dash_${String(n++).padStart(2, '0')}_${side}_${Math.round(gap * 100)}`);
      break;
    }
  }
  rows.push(`${side} ${gap.toFixed(1)} m | from its middle at the press ${far0.toFixed(2)} | dashed ${(moved * 100).toFixed(0)} cm | strike began after ${began} frames | then ${ring.toFixed(2)} m from its middle | ` + (at ? `crouch ${at.plan.crouch}, arm makes up ${at.plan.shiftCm} cm (right, up, ahead: ${at.plan.shift}), wrist short ${at.wrist}°, edge ${(at.edgeFromSlimeTop * 100).toFixed(0)} cm from its middle and ${(at.up * 100).toFixed(0)} cm up${bent ? '; ' + bent : ''}` : 'no blow'));
}
await sheet('dash_', 4);
return rows;
