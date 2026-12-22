// npm run play -- "?fair&blind" run=scripts/runs/animals-struck.js size=160x100
// What a struck animal does, frame by frame at 60 a second, each alone on bare ground (docs/creature-checks.md):
//   held     how far (cm) its furthest point has moved in the two updates the game gives it before the hit freeze:
//            this is the picture the freeze holds. 0 means it looks untouched while everything stands still.
//   slime    its height, struck standing (1 is at rest: down, up past 1, and settled); and struck at the top of a hop
//            and of a lunge, how high it is (cm), how far it is thrown, and how often it says that it has landed.
//   rabbit   the tip of an ear (cm off the ground: one smooth rise and fall, no dive), and how far it is thrown.
//   boar     how far its snout goes (cm, in its own frame) struck from in front, behind and each side, and to which side.
const { CREATURES } = await import('/src/game/creatures/creatures.ts');
const V = g.camera.position.constructor;
const dt = 1 / 60;
const level = { surfaces: [{ x0: -90, x1: 90, z0: -90, z1: 90, y0: 0, y1: 0 }], blockers: [], cameraSolids: [], usables: [], trees: [], spawn: { x: 0, y: 0, z: 0 }, placeName: () => '' };
const settle = (one) => {
  one.play('idle');
  one.placeAt(0, 0, 0);
  one.yaw = one.heading = 0;
  for (let i = 0; i < 90; i++) one.update(dt, level);
};
/** Points on it: its bones, or the corners of its box when it has none. */
const points = (one) => {
  one.object.updateMatrixWorld(true);
  const at = [];
  one.object.traverse((o) => o.isBone && at.push(o.getWorldPosition(new V())));
  if (!at.length) {
    const m = one.flesh.matrixWorld;
    for (const [x, y, z] of [[0, 0.4, 0], [0.28, 0.15, 0], [-0.28, 0.15, 0], [0, 0.15, 0.28], [0, 0.15, -0.28]]) at.push(new V(x, y, z).applyMatrix4(m));
  }
  return at;
};
const held = (one) => {
  settle(one);
  const before = points(one);
  one.struck(0, -1, 0.9);
  for (let i = 0; i < 2; i++) one.update(dt, level);
  return +(100 * Math.max(...points(one).map((p, i) => p.distanceTo(before[i])))).toFixed(1);
};
const row = (list, digits = 0) => list.map((v) => v.toFixed(digits)).join(' ');
const out = { held: {} };

let landed = 0;
const { Slime } = await import('/src/game/creatures/slime.ts');
const slime = await Slime.make(1, { land: () => landed++ });
out.held.slime = held(slime);
settle(slime);
slime.struck(0, -1, 0.9);
const tall = [];
for (let i = 0; i < 54; i++) {
  slime.update(dt, level);
  tall.push(slime.tall.at);
}
out.slime = { standing: `least ${Math.min(...tall).toFixed(2)}, most ${Math.max(...tall).toFixed(2)}: ${row(tall.filter((_, i) => i % 3 === 0), 2)}` };
for (const act of ['hop', 'lunge']) {
  settle(slime);
  slime.play(act);
  for (let i = 0; i < 90 && !(slime.air > 0.15); i++) slime.update(dt, level);
  landed = 0;
  slime.struck(0, -1, 0.9);
  const [air, z] = [[100 * slime.air], slime.body.z];
  let down = -1;
  for (let i = 0; i < 60; i++) {
    slime.update(dt, level);
    if (down < 0) air.push(100 * slime.air);
    if (slime.air <= 0 && down < 0) down = i + 1;
  }
  out.slime[act] = `${row(air)}: down after ${down} frames, thrown ${(z - slime.body.z).toFixed(2)} m, landed ${landed} time(s)`;
}

const rabbit = await CREATURES.horned_rabbit.make();
out.held.rabbit = held(rabbit);
for (const during of ['idle', 'happy', 'run']) {
  settle(rabbit);
  rabbit.play(during);
  for (let i = 0; i < 24; i++) rabbit.update(dt, level);
  rabbit.struck(0, -1, 0.9);
  const [ear, air, z] = [[], [], rabbit.body.z];
  let tip = null;
  rabbit.object.traverse((o) => o.name === 'ear_tip_l' && (tip = o));
  for (let i = 0; i < 40; i++) {
    rabbit.update(dt, level);
    rabbit.object.updateMatrixWorld(true);
    ear.push(100 * tip.getWorldPosition(new V()).y);
    air.push(100 * rabbit.air);
  }
  out[`rabbit, struck in ${during}`] = { ear: row(ear.slice(0, 26)), air: row(air.slice(0, 26)), most: +Math.max(...ear.map((v, i) => (i ? Math.abs(v - ear[i - 1]) : 0))).toFixed(1), thrown: +(z - rabbit.body.z).toFixed(2) };
}

const boar = await CREATURES.boar.make();
out.held.boar = held(boar);
out.boar = {};
for (const [name, x, z] of [['in front', 0, -1], ['behind', 0, 1], ['its right', 1, 0], ['its left', -1, 0]]) {
  settle(boar);
  const snout = () => boar.mouth().sub(new V(boar.body.x, 0, boar.body.z));
  const back = () => (boar.object.updateMatrixWorld(true), boar.walker.carried('chest', new V(0, 0.6, 0.15)).sub(new V(boar.body.x, 0, boar.body.z)));
  const [from, was] = [snout(), back()];
  boar.struck(x, z, 0.9);
  const far = [];
  let [at, top] = [null, null];
  for (let i = 0; i < 40; i++) {
    boar.update(dt, level);
    far.push(100 * snout().distanceTo(from));
    if (i === 4) [at, top] = [snout().sub(from).multiplyScalar(100), back().sub(was).multiplyScalar(100)];
  }
  const most = Math.max(...far);
  out.boar[`struck from ${name}`] = `most ${most.toFixed(0)} at frame ${far.indexOf(most) + 1}: ${row(far.filter((_, i) => i % 2 === 0))}; at frame 5 to its left ${at.x.toFixed(0)}, up ${at.y.toFixed(0)}, ahead ${at.z.toFixed(0)}; its withers to its left ${top.x.toFixed(0)}`;
}
return out;
