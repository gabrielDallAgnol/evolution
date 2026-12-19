// The axe swung at nothing (not wood): three strikes in a combo, the recorded ones (bakedMoves.ts GAME_MOVES,
// combat strike 1-3), filmed from his side, with the largest sudden change of a joint's speed between frames.
//   npm run play -- "?fair" run=scripts/runs/strike-film.js size=520x520
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
const tap = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); go(1 / 60); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
if (!g.equipment.carried.includes('axe')) { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); }
for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { tap('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
go(0.5);
const side = () => g.setCamera(g.heroYaw + Math.PI / 2, 0.08, 3.6, 1.0);
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const parts = ['Hips', 'Head', 'LeftHand', 'RightHand'].map(bone);
const V = (o) => o.getWorldPosition(new (o.position.constructor)());
let last = null, lastMove = null, worst = { cm: 0, t: 0 }, t = 0;
const big = [];
const states = [];
let shotN = 0;
for (let i = 0; i < 260; i++) {
  if (i === 0 || i === +(new URLSearchParams(location.search).get("gap") ?? 40) || i === 2 * +(new URLSearchParams(location.search).get("gap") ?? 40)) tap("KeyJ");
  go(1 / 60);
  t += 1 / 60;
  const at = parts.map(V);
  const move = last ? at.map((p, k) => p.clone().sub(last[k])) : null;
  if (move && lastMove) move.forEach((m, k) => { const cm = m.distanceTo(lastMove[k]) * 100; if (cm > worst.cm) worst = { cm: +cm.toFixed(1), t: +t.toFixed(2), part: ['Hips', 'Head', 'LeftHand', 'RightHand'][k] }; if (cm > 8) big.push(`${t.toFixed(2)} ${['Hips', 'Head', 'LeftHand', 'RightHand'][k]} ${cm.toFixed(0)} ${g.controller.state} ${g.controller.time.toFixed(2)}`); });
  [last, lastMove] = [at, move];
  if (i % 10 === 0) states.push(`${t.toFixed(2)} ${g.controller.state}${g.controller.state === 'attack' ? g.controller.comboStep : ''} ${g.controller.time.toFixed(2)}`);
  if (i % 16 === 0 && shotN < 16) { side(); await shot(`strike_${String(shotN++).padStart(2, '0')}`); }
}
await sheet('strike_', 8);
return { big: big.slice(0, 20), worst, held: g.equipment.held, states: states.join(' | ') };
