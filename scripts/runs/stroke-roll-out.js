// A roll out of an aimed axe stroke at a slime, asked for at 14 moments of the stroke and in turn four ways to roll: the
// worst jolt (how far a part's movement in one frame stands out from the frames either side, cm, in his own frame, the
// freezes left out) of the edge, the right hand and the feet from the frame before the roll to 0.4 s after it, and, to set
// beside it, the worst in the stroke before. The strokes draw on chance and the pose he leaves is never the same: one
// run of one moment read 32 to 109 cm from the same build. Run it after any change to how a stroke is let go of
// (chop.ts `end`, engine3d/inertialBlend.ts).
//   npm run play -- "?fair&blind" run=scripts/runs/stroke-roll-out.js size=160x100       (&trace=<n>: case n frame by frame)
const V = g.camera.position.constructor;
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
const { CUT_EDGE } = await import('/src/game/hero/chop.ts');
const Q = new URLSearchParams(location.search);
const trace = Q.get('trace');
const key = (code, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code, key: code }));
const fr = () => g.step(1 / 60, false);
const wait = (s) => { for (let i = 0; i < s * 60; i++) fr(); };
const NAMES = ['RightHand', 'LeftHand', 'LeftFoot', 'RightFoot', 'Head'];
const parts = NAMES.map((n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; });
wait(3);
g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe'));
g.animator.setObstacles(g.equipment.obstacles());
for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { key('KeyQ', true); fr(); key('KeyQ', false); for (let i = 0; i < 400 && g.toolSwitch; i++) fr(); wait(0.3); }
for (const h of [g.boars, g.rabbits]) if (h) h.update = () => {};
const s = g.slimes.list[0];
const spot = { x: s.body.x, y: s.body.y, z: s.body.z };
const all = ['edge', ...NAMES];
const rows = [];
const jolts = (r, from, to) => {
  const worst = all.map(() => 0);
  for (let i = Math.max(2, from); i < Math.min(r.length - 1, to); i++) all.forEach((_, k) => {
    const d = (j) => r[j].at[k].clone().sub(r[j - 1].at[k]);
    worst[k] = Math.max(worst[k], d(i).sub(d(i - 1).add(d(i + 1)).multiplyScalar(0.5)).length() * 100);
  });
  return worst;
};
const out = { cases: [] };
const before = [];
for (let n = 0; n < 28; n++) {
  if (trace !== null && +trace !== n) continue;
  for (let i = 0; i < 400 && (g.controller.state !== 'idle' || g.chop.active); i++) fr();
  g.combat.health = 100;
  Object.assign(s.body, spot, { vx: 0, vz: 0 });
  g.teleport(spot.x, g.body.y, spot.z - s.body.radius - 0.7); g.setCamera(Math.PI, 0.2, 4);
  key('KeyW', true); wait(0.05); key('KeyW', false); wait(0.4);
  const at = 0.44 + (n % 14) * 0.035;
  const way = [null, 'KeyA', 'KeyS', 'KeyD'][n % 4];
  const r = [];
  let left = -1;
  for (let i = 0; i < 150 && (left < 0 || i < left + 30); i++) {
    if (i === 0) key('KeyJ', true);
    // (He does not fight back while this is measured: a lunge ends the stroke.)
    if (left < 0 && g.controller.state === 'attack' && g.controller.time > at) { if (way) key(way, true); key('Space', true); left = i; }
    fr(); key('KeyJ', false); key('Space', false);
    g.heroModel.updateMatrixWorld(true);
    const e = g.equipment.heldObject();
    if (!(g.controller.hitstopTimer > 0)) r.push({ st: g.controller.state, t: g.controller.time, at: [e.localToWorld(CUT_EDGE.clone()), ...parts.map((p) => p.getWorldPosition(new V()))].map((v) => g.heroModel.worldToLocal(v)) });
  }
  if (way) key(way, false);
  const roll = r.findIndex((x) => x.st === 'dodge');
  if (roll < 0) { out.cases.push(`${n} at ${at.toFixed(2)}: no roll (${r.at(-1)?.st})`); continue; }
  const j = jolts(r, roll - 1, roll + 24);
  before.push(jolts(r, 2, roll - 1));
  rows.push(j);
  out.cases.push(`${n} left at ${(r[roll - 1].t).toFixed(2)} ${way ?? 'on'}: ${all.map((a, k) => `${a} ${j[k].toFixed(0)}`).join(', ')}`);
  if (trace !== null) out.trace = r.slice(Math.max(0, roll - 5), roll + 24).map((x) => `${x.st} ${x.t.toFixed(2)} edge ${x.at[0].toArray().map((v) => Math.round(v * 100))} hand ${x.at[1].toArray().map((v) => Math.round(v * 100))}`);
}
const said = (set) => Object.fromEntries(all.map((a, k) => { const v = set.map((q) => q[k]).sort((x, y) => x - y); return [a, `mean ${(v.reduce((p, q) => p + q, 0) / v.length).toFixed(0)}, worst ${v.at(-1)?.toFixed(0)}, over 30: ${v.filter((x) => x > 30).length} of ${v.length}`]; }));
if (rows.length) Object.assign(out, { 'leaving by a roll (cm)': said(rows), 'in the stroke before (cm)': said(before) });
return out;
