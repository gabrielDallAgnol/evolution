// What his body does by itself (src/game/hero/bodyLife.ts, docs/hero-moves.md "Breath and weight"), in numbers:
//   npm run play -- "?fair&blind" run=scripts/runs/body-life.js size=160x100
//  - breath: how far chest, head, shoulder and hand go between full in and full out, rested and winded (cm);
//  - stop: from a run, how far ahead of his hips the hands and head are each tenth of a second after the key is let go
//    (cm), with the layer off and on, and on at 30 and 120 frames a second (the three should agree);
//  - winded: the game's breath after 8 s of running, and 5, 10 and 15 s later;
//  - look: the head's speed over the first frames of a glance and of a look at a thing in use (degrees a second);
//  - standing: how far the hips are from where they were 8 s (one round of the standing move) before (cm;
//    0 when it comes round like a clock).
const { life } = g.animator;
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const B = Object.fromEntries(['Hips', 'Spine2', 'Head', 'LeftArm', 'LeftHand', 'RightHand'].map((n) => [n, bone(n)]));
const V = B.Hips.position.constructor;
const at = (n) => { g.heroModel.updateMatrixWorld(true); return g.heroModel.worldToLocal(B[n].getWorldPosition(new V())); };
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {}; // (nothing alive to look at or be hit by)
const home = g.heroModel.position.clone();
const out = {};

const look = g.animator.turnHead;
g.animator.turnHead = () => {};
// ----- breath -----
go(1);
const breathe = g.animator.life.update.bind(life);
let exertion = 0;
life.update = (f) => breathe({ ...f, exertion });
for (const [name, winded] of [['rested', 0], ['winded 0.7', 0.7]]) {
  exertion = winded;
  const seen = {};
  for (const [way, phase] of [['in', Math.PI / 2], ['out', -Math.PI / 2]]) {
    go(1);
    life.phase = phase;
    g.animator.idleClock = 1;
    g.step(1 / 600, false);
    seen[way] = Object.fromEntries(['Spine2', 'Head', 'LeftArm', 'LeftHand'].map((n) => [n, at(n)]));
  }
  out[`breath, ${name}`] = Object.keys(seen.in).map((n) => `${n} ${(seen.in[n].distanceTo(seen.out[n]) * 100).toFixed(1)}`).join(', ');
}
exertion = 0;
// ----- a stop from a run -----
for (const [name, on, fps] of [['off', false, 60], ['on', true, 60], ['on, 30 fps', true, 30], ['on, 120 fps', true, 120]]) {
  life.on = on;
  // (On open ground: by the start he brushed something just before the stop, half his speed already gone.)
  g.teleport(g.level.spawn.x + 6, 0, -1.5);
  g.setCamera(-Math.PI / 2, 0.2);
  for (let i = 0; i < fps; i++) g.step(1 / fps, false);
  key('KeyW', true); key('ShiftLeft', true);
  for (let i = 0; i < fps * 1.5; i++) g.step(1 / fps, false);
  const pace = Math.hypot(g.body.vx, g.body.vz);
  key('KeyW', false); key('ShiftLeft', false);
  const rows = [];
  for (let i = 1; i <= fps * 1.4; i++) {
    g.step(1 / fps, false);
    if (Math.abs((i * 10) / fps - Math.round((i * 10) / fps)) > 1e-6) continue;
    const hips = at('Hips').z;
    rows.push(['LeftHand', 'RightHand', 'Head'].map((n) => ((at(n).z - hips) * 100).toFixed(0)));
  }
  out[`stop, ${name}`] = { 'from (m/s)': pace.toFixed(1), 'left hand': rows.map((r) => r[0]).join(' '), 'right hand': rows.map((r) => r[1]).join(' '), head: rows.map((r) => r[2]).join(' ') };
}
life.on = true;
// ----- a run into a wall: his speed gone in one frame (the most the arms swing on, degrees; the same at every rate) -----
{
  const most = [];
  const still = { yaw: 0, exertion: 0, steady: true, swinging: false, loaded: { left: false, right: false } };
  const tell = life.update;
  for (const fps of [30, 60, 120]) {
    go(1.5);
    for (let i = 0; i < fps * 1.5; i++) breathe({ ...still, dt: 1 / fps, velocity: new V(0, 0, 4.2) });
    let far = 0;
    for (let i = 0; i < fps; i++) { breathe({ ...still, dt: 1 / fps, velocity: new V(0, 0, 0) }); far = Math.max(far, Math.abs(life.arms.x) * 57.3); }
    most.push(`${fps}: ${far.toFixed(1)}`);
  }
  life.update = tell;
  out['speed gone in one frame, arms swing (degrees)'] = most.join(', ');
}
life.update = breathe;
// ----- winded -----
const seen = [];
let told = 0;
life.update = (f) => { told = f.exertion; breathe(f); };
key('KeyW', true); key('ShiftLeft', true); go(8); key('KeyW', false); key('ShiftLeft', false);
for (const wait of [0, 5, 5, 5]) { go(wait); seen.push(told.toFixed(2)); }
out['breath after 8 s of running, and 5, 10, 15 s later'] = seen.join(' ');
life.update = breathe;
g.animator.turnHead = look;
// ----- looks -----
g.teleport(home.x, home.y, home.z);
const update = g.animator.update.bind(g.animator);
let [off, focused] = [0, false];
g.animator.update = (f) => { const yaw = f.yaw + off; update({ ...f, lookFocused: focused, lookAt: new V(f.position.x + Math.sin(yaw) * 8, f.position.y + 1.45, f.position.z + Math.cos(yaw) * 8) }); };
const yawOf = () => { const l = g.animator.look; return l.yaw.x * l.weight.x * 57.3; };
go(2);
for (const [name, to, use] of [['a glance 37° round', 0.65, false], ['a thing in use 63° round', 1.1, true]]) {
  [off, focused] = [to, use];
  const y = [yawOf()];
  for (let i = 0; i < 60; i++) { go(1 / 60); y.push(yawOf()); }
  const v = y.slice(1).map((x, i) => (x - y[i]) * 60);
  out[`look, ${name}`] = `speed, frames 1 to 12: ${v.slice(0, 12).map((x) => x.toFixed(0)).join(' ')}; most ${Math.max(...v).toFixed(0)}; there (95%) in ${(y.findIndex((x) => x > 0.95 * y.at(-1)) / 60).toFixed(2)} s`;
  [off, focused] = [0, false];
  go(1.5);
}
g.animator.update = update;
// ----- standing -----
const hips = [];
for (let i = 0; i < 24 * 30; i++) { go(1 / 30); hips.push(at('Hips')); }
const round = hips.slice(8 * 30).map((h, i) => h.distanceTo(hips[i]) * 100);
out['standing: hips from where they were 8 s before'] = `usual ${(round.reduce((a, b) => a + b, 0) / round.length).toFixed(1)} cm, most ${Math.max(...round).toFixed(1)}`;
return out;
