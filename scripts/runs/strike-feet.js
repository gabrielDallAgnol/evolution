// His feet through a strike: how far each foot's ball moves along the ground while it is down (within 3 cm of its
// lowest), in cm, for a strike at nothing with fists and with the axe, and for an aimed strike at three heights. A
// foot that steps is lifted and does not count; a foot that slides does. Also how far his body was moved.
//   npm run play -- "?fair" run=scripts/runs/strike-feet.js
const THREE = await import('/node_modules/.vite/deps/three.js');
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
const tap = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); go(1 / 60); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const feet = { left: bone('LeftToeBase'), right: bone('RightToeBase') };
const home = { x: g.body.x, y: g.body.y, z: g.body.z };
const out = {};
const one = (name, target, strikes = 1) => {
  g.strikeTarget = null;
  for (let i = 0; i < 240 && g.controller.state === 'attack'; i++) go(1 / 60);
  g.teleport(home.x, home.y, home.z); go(0.8);
  const yaw = g.heroYaw, fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  if (target) g.strikeTarget = { point: new THREE.Vector3(g.body.x, g.body.y + target, g.body.z).addScaledVector(fwd, 0.85), normal: fwd.clone().negate() };
  const at = [g.body.x, g.body.z];
  const track = { left: [], right: [] };
  tap('KeyJ');
  let n = 1;
  for (let i = 0; i < 200; i++) {
    go(1 / 60);
    if (g.controller.state !== 'attack') break;
    if (n < strikes && g.controller.time > 0.7) { tap('KeyJ'); n++; }
    for (const s of ['left', 'right']) track[s].push(feet[s].getWorldPosition(new THREE.Vector3()));
  }
  const slide = (list) => { const low = Math.min(...list.map((p) => p.y)); let cm = 0, most = 0; for (let i = 1; i < list.length; i++) if (list[i].y < low + 0.03 && list[i - 1].y < low + 0.03) { const d = Math.hypot(list[i].x - list[i - 1].x, list[i].z - list[i - 1].z) * 100; cm += d; most = Math.max(most, d); } return `${cm.toFixed(1)} (most in a frame ${most.toFixed(1)})`; };
  out[name] = { 'left foot slid (cm)': slide(track.left), 'right foot slid (cm)': slide(track.right), 'body moved (cm)': +(Math.hypot(g.body.x - at[0], g.body.z - at[1]) * 100).toFixed(0) };
};
one('fists, at nothing');
g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles());
for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { tap('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
one('axe, at nothing');
one('axe, at nothing, three in a row', 0, 3);
for (const h of [0.4, 0.9, 1.4]) one(`axe, aimed at ${h} m`, h);
g.strikeTarget = null;
return out;
