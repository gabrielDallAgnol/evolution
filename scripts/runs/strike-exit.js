// Jolts through a strike and on leaving one: how far a part's movement in one frame stands out from the frames either
// side (cm, in his own frame, the freezes left out), the five worst of each case, with the change of state and the frame
// it fell in. Strikes at nothing, at a slime and at a tree: whole, two or three in a row, left by a tap to move or a roll.
// `strike-legs.js` counts crossings, `joins.js` the changes between moves; neither sees a stroke let go of badly.
//   npm run play -- "?fair&blind&who=axe" run=scripts/runs/strike-exit.js size=160x100          (&who=fist)
const V = g.camera.position.constructor;
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
const { CUT_EDGE } = await import('/src/game/hero/chop.ts');
const Q = new URLSearchParams(location.search);
const key = (code, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code, key: code }));
const fr = () => g.step(1 / 60, false);
const wait = (s) => { for (let i = 0; i < s * 60; i++) fr(); };
const NAMES = ['Hips', 'Spine2', 'Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftLeg', 'RightLeg'];
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const parts = NAMES.map(bone);
const armed = () => { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { key('KeyQ', true); fr(); key('KeyQ', false); for (let i = 0; i < 400 && g.toolSwitch; i++) fr(); wait(0.3); } };
const home = { ...g.body }; const out = {};
const slime = () => g.slimes.list[0];
const near = [...g.wood.targets].filter((t) => t.kind === 'tree').sort((a, b) => Math.hypot(a.a.x - home.x, a.a.y - home.z) - Math.hypot(b.a.x - home.x, b.a.y - home.z))[0];
const face = (x, z, gap) => { g.teleport(x, g.body.y, z - gap); g.setCamera(Math.PI, 0.2, 4); key('KeyW', true); wait(0.05); key('KeyW', false); wait(0.4); };
const places = { nothing: () => { g.teleport(home.x, home.y, home.z); wait(0.8); }, slime: () => { g.combat.health = 100; const s = slime(); face(s.body.x, s.body.z, s.body.radius + 0.7); }, tree: () => face(near.a.x, near.a.y, near.radius + 0.7) };
const run = (name, where, presses, leave) => {
  for (let i = 0; i < 400 && (g.controller.state !== 'idle' || g.chop.active); i++) fr();
  places[where]();
  const rows = []; let n = 0, t = 0, left = -1;
  for (let i = 0; i < 170; i++) {
    if (n < presses.length && i / 60 >= presses[n]) { key('KeyJ', true); n++; }
    if (leave && left < 0 && g.controller.state === 'attack' && g.controller.time > leave.at) { key(leave.key, true); left = i; }
    if (left >= 0 && i === left + 30) key(leave.key, false);
    fr(); key('KeyJ', false); g.heroModel.updateMatrixWorld(true);
    const e = g.equipment.heldObject();
    const at = parts.map((p) => g.heroModel.worldToLocal(p.getWorldPosition(new V())));
    at.push(e ? g.heroModel.worldToLocal(e.localToWorld(CUT_EDGE.clone())) : at[4].clone());
    rows.push({ st: g.controller.state + (g.controller.state === 'attack' ? g.controller.comboStep + 1 : ''), hs: g.controller.hitstopTimer, at });
  }
  key(leave?.key ?? 'KeyW', false);
  const N = [...NAMES, 'edge'];
  const jolts = [];
  // frames in hitstop dropped
  const r = rows.filter((x, i) => !(x.hs > 0 ));
  const d = (i, k) => r[i].at[k].clone().sub(r[i - 1].at[k]);
  for (let i = 2; i < r.length - 1; i++) for (let k = 0; k < N.length; k++) {
    const v = d(i, k), b = d(i - 1, k), a = d(i + 1, k);
    const j = v.clone().sub(b.add(a).multiplyScalar(0.5)).length() * 100;
    if (j > 3.5) jolts.push({ i, j, s: `${r[i - 1].st}>${r[i].st} f${i} ${N[k]} ${j.toFixed(1)}cm` });
  }
  jolts.sort((a, b) => b.j - a.j);
  out[name] = jolts.slice(0, 5).map((x) => x.s);
  // when did the state change after the key
};
wait(3);
const axe = Q.get('who') === 'axe'; if (axe) armed();
run('nothing whole', 'nothing', [0]);
run('nothing x3', 'nothing', [0, 0.5, 1.1]);
run('nothing left by W', 'nothing', [0], { key: 'KeyW', at: 0.2 });
run('slime whole', 'slime', [0]);
run('slime x3', 'slime', [0, 0.5, 1.1]);
run('slime left by W', 'slime', [0], { key: 'KeyW', at: 0.2 });
run('tree whole', 'tree', [0]);
run('tree x2', 'tree', [0, 0.6]);
run('tree left by W', 'tree', [0], { key: 'KeyS', at: 0.2 });
run('slime roll out', 'slime', [0], { key: 'Space', at: 0.45 });
return out;
