// His recorded axe strike tried on a grid of targets (strikeAim.ts, docs/strike-aim.md): a point at each height, straight
// ahead and to each side, on a surface facing him (and, low down, one facing up). For each: at the game's moment of the
// blow, how far the middle of the axe's edge is from the point (cm) and how far the edge's direction is from straight
// into the surface (degrees); the nearest the edge came within a tenth of a second of it; and a picture from his side
// and from above at the blow, the target a red ball with its normal a red stick. `ok` is within 2 cm and 10 degrees.
//   npm run stress:strike                      (PLAY_PORT=5194 with another session playing)
//   npm run play -- "?fair&aim=0" run=scripts/runs/strike-aim.js size=420x420      (as recorded, aimed at nothing)
//   &kneel: he may go down onto a knee for it (work); without it he keeps a fighting stance, as against an animal
//   &ahead=0.8 (metres from where he stands at the start), &only=h090 (cases whose names begin so), &strikes=1,2,3
const THREE = await import('/node_modules/.vite/deps/three.js');
const q = new URLSearchParams(location.search);
const ahead = +(q.get('ahead') ?? 0.85), only = q.get('only'), aimOff = q.get('aim') === '0';
const strikes = (q.get('strikes') ?? '1,2,3').split(',').map(Number);
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
const { CUT_EDGE, CONTACT } = await import('/src/game/hero/chop.ts');
const tap = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); go(1 / 60); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
if (!g.equipment.carried.includes('axe')) { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); }
for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { tap('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
go(1);
const home = { x: g.body.x, y: g.body.y, z: g.body.z };
const ball = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
g.scene.add(ball, stick);
const cases = [];
for (const h of [0.3, 0.5, 0.7, 0.9, 1.1, 1.3, 1.6]) for (const [tag, side] of [['left', -0.35], ['mid', 0], ['right', 0.35]]) cases.push({ name: `h${String(Math.round(h * 100)).padStart(3, '0')}_${tag}`, h, side, face: 'front', strike: 1 });
for (const h of [0.3, 0.5, 0.7, 0.9]) cases.push({ name: `h${String(Math.round(h * 100)).padStart(3, '0')}_mid_top`, h, side: 0, face: 'top', strike: 1 });
for (const n of strikes.filter((n) => n > 1)) for (const h of [0.5, 0.9, 1.3]) cases.push({ name: `h${String(Math.round(h * 100)).padStart(3, '0')}_mid_strike${n}`, h, side: 0, face: 'front', strike: n });
const rows = [];
const held = () => g.equipment.heldObject();
for (const c of cases.filter((c) => !only || c.name.startsWith(only))) {
  g.strikeTarget = null;
  for (let i = 0; i < 240 && g.controller.state === 'attack'; i++) go(1 / 60);
  g.teleport(home.x, home.y, home.z);
  go(0.8);
  const yaw = g.heroYaw;
  const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), right = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
  const point = new THREE.Vector3(g.body.x, g.body.y + c.h, g.body.z).addScaledVector(fwd, ahead).addScaledVector(right, c.side);
  const normal = c.face === 'top' ? new THREE.Vector3(0, 1, 0) : fwd.clone().negate();
  ball.position.copy(point);
  stick.position.copy(point).addScaledVector(normal, 0.15);
  stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
  if (!aimOff) g.strikeTarget = { point, normal, kneel: q.has('kneel') };
  // The strikes before the one tried, each begun as soon as the game takes it.
  tap('KeyJ');
  for (let n = 1; n < c.strike; n++) { for (let i = 0; i < 200 && !(g.controller.state === 'attack' && g.controller.comboStep === n - 1 && g.controller.time > 0.7); i++) go(1 / 60); tap('KeyJ'); for (let i = 0; i < 30 && g.controller.comboStep !== n; i++) go(1 / 60); }
  const measure = () => {
    const axe = held();
    axe.updateWorldMatrix(true, false);
    const edge = axe.localToWorld(CUT_EDGE.clone());
    const into = new THREE.Vector3(1, 0, 0).transformDirection(axe.matrixWorld);
    return { cm: edge.distanceTo(point) * 100, deg: THREE.MathUtils.radToDeg(into.angleTo(normal.clone().negate())), off: edge.sub(point) };
  };
  let at = null, nearest = { cm: Infinity, frames: 0 }, was = 0, since = -1, state = '';
  for (let i = 0; i < 200; i++) {
    go(1 / 60);
    const t = g.controller.time;
    if (g.controller.state !== 'attack' || g.controller.comboStep !== c.strike - 1) { if (at) break; continue; }
    if (t < was) break;
    const m = measure();
    if (!at && t >= CONTACT) {
      at = m; since = 0;
      const bent = g.strikeAim.last, made = g.chop.plan;
      state = `wrist short ${(g.animator.wristShort.right * 57.3).toFixed(0)}°, ` + (bent.share > 0 ? `bent: moved ${bent.movedCm.toFixed(0)} cm, turned ${bent.turnedDeg.toFixed(0)}°` : `made: arm ${made.arm}°, reach ${made.reach}, down ${made.crouch}, arm makes up ${made.shiftCm} cm`);
      g.setCamera(yaw + Math.PI / 2, 0.08, 3.0, 0.95); await shot(`strikeaim_side_${c.name}`);
      g.setCamera(yaw + Math.PI, 1.2, 2.6, 0.95); await shot(`strikeaim_top_${c.name}`);
    }
    if (Math.abs(t - CONTACT) < 0.1 && m.cm < nearest.cm) nearest = { cm: m.cm, frames: at ? since : -Math.round((CONTACT - t) * 60) };
    if (at) since++;
    if (since > 8) break;
    was = t;
  }
  if (!at) { rows.push({ case: c.name, result: 'no blow measured' }); continue; }
  const o = at.off, r = (v) => +(v * 100).toFixed(1);
  // (How far the point is from his right shoulder as he stands: an arm and an axe reach about 0.95 m from it.)
  const shoulder = new THREE.Vector3(g.body.x, g.body.y + 1.3, g.body.z).addScaledVector(right, 0.18);
  rows.push({ case: c.name, result: at.cm <= 2 && at.deg <= 10 ? 'ok' : 'MISS', 'edge from point (cm)': +at.cm.toFixed(1), 'edge direction off (deg)': +at.deg.toFixed(1), 'nearest within 0.1 (cm)': +nearest.cm.toFixed(1), 'off: right, up, ahead (cm)': `${r(o.dot(right))}, ${r(o.y)}, ${r(o.dot(fwd))}`, 'from his shoulder (m)': +shoulder.distanceTo(point).toFixed(2), bend: state });
}
g.strikeTarget = null;
ball.removeFromParent(); stick.removeFromParent();
await sheet('strikeaim_side_', 7);
await sheet('strikeaim_top_', 7);
saves['scratch/stress/strike.json'] = JSON.stringify(rows, null, 1);
const ok = rows.filter((r) => r.result === 'ok').length;
return { summary: `${ok} of ${rows.length} within 2 cm and 10 degrees`, rows: rows.map((r) => Object.values(r).join(' | ')), sheets: ['scratch/shots/strikeaim_side__sheet.jpg', 'scratch/shots/strikeaim_top__sheet.jpg'] };
