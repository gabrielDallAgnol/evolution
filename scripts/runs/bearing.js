// How he stands by himself (src/game/hero/bearing.ts, attention.ts, restless.ts; docs/hero-moves.md):
//   npm run play -- "?fair&blind&restless" run=scripts/runs/bearing.js size=160x100     (`&bearing=0`: as before, to compare)
//   npm run play -- "?fair&blind&restless&pics" run=scripts/runs/bearing.js size=360x480 (pictures only: scratch/shots/bearing_*)
// An angry boar is stood 4 m off (its mind stopped), and from many moments he strikes, rolls, walks and runs, with
// fists and with the axe; then the same with no boar; badly hurt; then out of an act of his own.
//  - kink: the most a part's change of movement in one frame stands out from the frames round it (cm), as joins.js;
//  - answer: frames from the press to the strike or roll begun, or to going 0.3 m/s;
//  - changing tool, struck, E (add `&trials`): the kink of what begins with no change of state, or by a blow;
//  - hands: how deep the hands are in the body's shapes standing ready (cm, 0: clear).
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
const q = new URLSearchParams(location.search);
const down = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code }));
const up = (code) => window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code }));
const NAMES = ['Hips', 'Spine2', 'Head', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'];
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const parts = NAMES.map(bone);
const Vec = parts[0].position.constructor;
for (let i = 0; i < 200 && !g.boars.list.length; i++) await new Promise((r) => setTimeout(r, 50));
for (const h of [g.boars, g.rabbits, g.slimes, g.birds]) if (h) { h.update = () => {}; for (const one of h.list) one.placeAt?.(one.body.x + 500, one.body.z); }
const boar = g.boars.list[0];
const X = g.level.spawn.x + 6, Z = -1.5;
/** He stands on open ground, still; the boar `far` off, `round` from ahead of him (radians), angry; or no boar. */
const stand = (angry, round = 0, far = 4) => {
  for (const k of ['KeyW', 'ShiftLeft', 'KeyJ', 'Space']) up(k);
  g.teleport(X, 0, Z);
  g.setCamera(-Math.PI / 2, 0.2);
  const yaw = g.heroYaw + round;
  boar.placeAt(angry ? X + Math.sin(yaw) * far : X + 500, angry ? Z + Math.cos(yaw) * far : Z, yaw + Math.PI);
  boar.object.visible = true;
  boar.mood = angry ? 'angry' : 'calm';
};
const axe = (want) => {
  if (want && !g.equipment.carried.includes('axe')) { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); }
  for (let k = 0; k < 6 && (g.equipment.held === 'axe') !== want; k++) { down('KeyQ'); go(1 / 60); up('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
};
const out = {};
const view = (turn, far = 3, high = 0.1) => {
  const h = parts[0].getWorldPosition(new Vec());
  const a = g.heroYaw + turn;
  window.view = [h.x + Math.sin(a) * far, h.y + high, h.z + Math.cos(a) * far, h.x, h.y + 0.02, h.z];
};
if (q.has('pics')) {
  const both = async (name) => { for (const [v, a] of [['front', 0.35], ['back', Math.PI - 0.5], ['side', Math.PI / 2], ['left', -Math.PI / 2]]) { view(a); await shot(`bearing_${name}_${v}`); } };
  for (const armed of q.has('bare') ? [false] : [false, true]) {
    const who = armed ? 'axe' : 'bare';
    stand(false); axe(armed); go(2); await both(`${who}_0_calm`);
    stand(true); go(2.5); await both(`${who}_1_ready`);
    stand(false); g.combat.health = 15; go(2.5); g.combat.health = 15; await both(`${who}_2_hurt`); g.combat.health = 100;
  }
  await sheet('bearing_', 4, 1);
  return 'scratch/shots/bearing__sheet.jpg';
}
let rows = [];
/** While `watch`: the deepest a hand has been in the shapes of the rest of him (cm), as he comes out of something. */
let watch = false, deepest = 0;
const frame = () => { go(1 / 60); g.heroModel.updateMatrixWorld(true); rows.push(parts.map((p) => g.heroModel.worldToLocal(p.getWorldPosition(new Vec()))));
  if (watch) { g.animator.collider.update(); for (const [, rig] of g.animator.hands) deepest = Math.max(deepest, g.animator.collider.probe(rig.limb.end.getWorldPosition(new Vec()), 0.03, rig.own) * 100); }
};
/** The worst kink from frame `from` on, and the part. */
const kink = (from) => {
  const jolt = rows.map((r, i) => (i < 2 ? null : r.map((p, k) => p.clone().sub(rows[i - 1][k]).sub(rows[i - 1][k].clone().sub(rows[i - 2][k])).length() * 100)));
  let worst = 0, part = '';
  for (let i = Math.max(from, 5); i < rows.length - 3; i++)
    for (let k = 0; k < parts.length; k++) {
      const near = [-3, -2, -1, 1, 2, 3].map((d) => jolt[i + d][k]).sort((a, b) => a - b);
      const s = jolt[i][k] - near[3];
      if (s > worst) { worst = s; part = NAMES[k]; }
    }
  return [worst, part];
};
const mid = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
const say = (all) => `kink ${mid(all.map((r) => r.k)).toFixed(1)} usual, ${Math.max(...all.map((r) => r.k)).toFixed(1)} most (${all.reduce((a, b) => (b.k > a.k ? b : a)).p}); answer ${[...new Set(all.map((r) => r.n))].sort((a, b) => a - b).join('/')} frames`;
const WAYS = { strike: ['KeyJ'], roll: ['Space'], walk: ['KeyW'], run: ['KeyW', 'ShiftLeft'] };
const began = { strike: () => g.controller.state === 'attack', roll: () => g.controller.state === 'dodge', walk: () => Math.hypot(g.body.vx, g.body.vz) > 0.3, run: () => Math.hypot(g.body.vx, g.body.vz) > 0.3 };
const leave = (way, frames = 24) => {
  rows = [];
  for (let i = 0; i < 5; i++) frame();
  let n = 0;
  const held = way === 'walk' || way === 'run';
  WAYS[way].forEach(down);
  for (let i = 0; i < frames; i++) { frame(); if (i === 0 && !held) WAYS[way].forEach(up); if (!n && began[way]()) n = i + 1; }
  WAYS[way].forEach(up);
  const [k, p] = kink(5);
  return { k, p, n };
};
for (const armed of q.has('acts') ? [] : [false, true]) {
  stand(false); axe(armed);
  const who = armed ? 'axe' : 'fists';
  for (const angry of [true, false])
    for (const way of ['strike', 'roll', 'walk', 'run']) {
      const all = [];
      for (let i = 0; i < 8; i++) { stand(angry); go(1.2 + i * 0.23); all.push(leave(way)); go(0.8); }
      out[`${who}, ${angry ? 'boar' : 'alone'}, ${way}`] = say(all);
    }
  // Badly hurt, and standing ready again after a strike.
  for (const way of ['strike', 'walk']) {
    const all = [];
    for (let i = 0; i < 6; i++) { stand(false); g.combat.health = 15; go(2 + i * 0.23); g.combat.health = 15; all.push(leave(way)); go(0.8); }
    out[`${who}, hurt, ${way}`] = say(all);
  }
  g.combat.health = 100;
  for (const angry of [true, false]) {
    const all = [];
    for (let i = 0; i < 6; i++) { stand(angry); go(1.2 + i * 0.23); all.push(leave('strike', 90)); }
    out[`${who}, ${angry ? 'boar' : 'alone'}, a strike and back to standing`] = say(all);
  }
  // Making ready and letting it go.
  const [on, off, deep] = [[], [], []];
  for (let i = 0; i < 6; i++) {
    stand(false); go(3 + i * 0.37);
    rows = []; for (let j = 0; j < 5; j++) frame();
    stand(true, 0.6 * (i - 2.5) / 2.5); for (let j = 0; j < 90; j++) frame();
    on.push(kink(5));
    g.animator.collider.update();
    for (const [h, rig] of g.animator.hands) { const p = rig.limb.end.getWorldPosition(new Vec()); deep.push(g.animator.collider.probe(p, 0.03, rig.own) * 100); }
    rows = []; for (let j = 0; j < 5; j++) frame();
    boar.mood = 'calm'; for (let j = 0; j < 200; j++) frame();
    off.push(kink(5));
  }
  for (const [n, v] of [['made ready', on], ['let go', off]]) out[`${who}, ${n}`] = `kink ${mid(v.map((x) => x[0])).toFixed(1)} usual, ${Math.max(...v.map((x) => x[0])).toFixed(1)} most`;
  out[`${who}, hands in the body`] = `${Math.max(0, ...deep).toFixed(1)} cm`;
}
// ----- what begins with no change of state, a blow, and a roll with no way pressed -----
for (const [who, armed] of q.has('acts') ? [] : [['fists', false], ['axe', true]]) for (const angry of [true, false]) {
  const [tool, hurt] = [[], []];
  for (let i = 0; i < 4; i++) {
    stand(false); axe(armed); stand(angry); go(1.2 + i * 0.23);
    rows = []; for (let j = 0; j < 5; j++) frame();
    down('KeyQ'); frame(); up('KeyQ'); for (let j = 0; j < 100; j++) frame();
    tool.push(kink(5));
    stand(false); axe(armed); stand(angry); go(1.2 + i * 0.23);
    rows = []; for (let j = 0; j < 5; j++) frame();
    g.combat.hurt(5, false, g.heroYaw); for (let j = 0; j < 40; j++) if (g.controller.hitstopTimer > 0) go(1 / 60); else frame();
    hurt.push(kink(5)); g.combat.health = 100;
  }
  for (const [n, v] of [['changing tool', tool], ['struck', hurt]]) { const w = v.reduce((a, b) => (b[0] > a[0] ? b : a)); out[`${who}, ${angry ? 'boar' : 'alone'}, ${n}`] = `kink ${mid(v.map((x) => x[0])).toFixed(1)} usual, ${w[0].toFixed(1)} most (${w[1]})`; }
}
{
  stand(false); axe(false);
  const far = [];
  for (const round of [0, 0.8, 1.6, 2.4, 3.1]) { stand(true, round); go(1.6); down('Space'); go(1 / 60); up('Space'); go(0.9); far.push(Math.hypot(boar.body.x - g.body.x, boar.body.z - g.body.z).toFixed(1)); }
  out['a roll with no way pressed, the boar 4 m off'] = `ends ${far.join(', ')} m from it`;
  // Something used while ready (only where there is something: `?trials`).
  const used = {};
  for (const u of g.level.usables.filter((u) => ['mushroom', 'apple', 'jar', 'log'].some((n) => u.label?.includes(n))).slice(0, 5)) {
    stand(false); g.teleport(u.x - 1.0, 0, u.z); go(0.5);
    boar.placeAt(u.x + 4, u.z, -Math.PI / 2); boar.mood = 'angry'; go(1.6);
    rows = []; for (let j = 0; j < 5; j++) frame();
    down('KeyE'); frame(); up('KeyE'); const did = g.task?.usable?.label ?? 'nothing'; for (let j = 0; j < 20; j++) frame();
    const [k, p] = kink(5); used[u.label] = `${did}: ${k.toFixed(1)} (${p})`; go(5); if (g.carried) { down('KeyE'); go(1 / 60); up('KeyE'); go(5); }
  }
  if (Object.keys(used).length) out['E pressed while ready'] = used;
}
// ----- acts of his own -----
stand(false); axe(false);
if (g.ownAct !== undefined && q.has('restless')) {
  const acts = [];
  const until = (test, most) => { let t = 0; while (!test() && t < most) { go(1 / 30); t += 1 / 30; } return t; };
  stand(false);
  for (let i = 0; i < 4; i++) { const t = until(() => g.ownAct, 90); acts.push(`${g.animator.performance?.name} after ${t.toFixed(0)} s`); until(() => !g.ownAct, 9); }
  out['his own acts'] = acts;
  // Broken off at many moments of each, by each press.
  const { Restless, OWN_ACTS } = await import('/src/game/hero/restless.ts');
  const tell = Restless.prototype.update;
  let ask = null;
  Restless.prototype.update = () => { const a = ask; ask = null; return a; };
  // (All through each: the arms are at their highest late in some. `&acts=stretch,think`: these alone, and nothing else is checked.)
  for (const act of q.get('acts')?.split(',') ?? OWN_ACTS)
    for (const way of ['walk', 'strike', 'roll']) {
      const long = (await (await fetch(`/assets/hero/moves/hero_base/${act.replace(/ /g, '_')}.json`)).json()).duration;
      const all = [];
      deepest = 0;
      for (let i = 0; i < 8; i++) { stand(false); go(1); ask = act; go(1 / 60); if (!g.ownAct) throw new Error('the act did not begin'); go(0.3 + (i * (long - 0.9)) / 7); watch = true; all.push(leave(way, 40)); watch = false; if (g.ownAct) throw new Error('the act went on'); go(0.8); }
      out[`${act}, ${way}`] = `${say(all)}; hands ${deepest.toFixed(1)} cm in him`;
    }
  // A move asked for by a try-key in the middle of one plays, and he is not held with nothing playing.
  stand(false); go(1); ask = 'stretch'; go(1 / 60); go(1); down('KeyU'); go(1 / 60); up('KeyU'); go(0.2);
  out['a try-key in the middle of one'] = g.animator.performance?.name ?? 'NOTHING PLAYS';
  go(9);
  Restless.prototype.update = tell;
}
return out;
