// Every baked use, tried as a player does it (docs/baked-uses.md): npm run check:uses
// For each thing a baked use is for, many walk-ups from random places (seeded, so two runs are the same): from 0.8 to
// 3 m off, any side, the thing turned any way, walking or running; he is let go of and E pressed at once, on the way;
// every frame 16 to 50 ms, as in a real browser. It says how many were taken, and for each that was not, why (the
// game's own words). `&seed=7` another set; `&tries=40` more or fewer.
const q = new URLSearchParams(location.search);
let seed = Number(q.get('seed') ?? 1);
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const tries = Number(q.get('tries') ?? 24);
const warns = [];
const warn = console.warn;
console.warn = (...a) => { warns.push(a.join(' ')); warn(...a); };
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: { KeyE: 'e', KeyW: 'w', ShiftLeft: 'Shift' }[code] }));
const frame = () => g.step(0.016 + rand() * 0.034);
let hips = null;
g.heroModel.traverse((o) => { if (!hips && o.isBone && /Hips$/.test(o.name)) hips = o; });
const at = () => hips.getWorldPosition(g.camera.position.clone());
const report = {};
for (const [action, use] of Object.entries(g.bakedUses)) {
  const thing = g.level.usables.find((u) => u.label === use.prop);
  if (!thing?.object) { report[action] = `no ${use.prop} in this level (run with "?trials")`; continue; }
  const home = { x: thing.x, z: thing.z, p: thing.object.position.clone(), q: thing.object.quaternion.clone() };
  const failed = [];
  let taken = 0, other = 0;
  for (let n = 0; n < tries; n++) {
    // The thing back where it was, turned some way.
    g.level.group.attach(thing.object);
    thing.object.position.copy(home.p);
    thing.object.quaternion.copy(home.q);
    thing.object.rotateY(rand() * Math.PI * 2);
    thing.object.visible = true;
    Object.assign(thing, { x: home.x, z: home.z, taken: false });
    // Somewhere round it, walked or run toward it, E pressed on the way.
    const [angle, far, run] = [rand() * Math.PI * 2, 1.2 + rand() * 2, rand() < 0.5];
    const pressAt = 0.6 + rand() * Math.min(1.8, far - 0.5);
    g.teleport(home.x + Math.sin(angle) * far, 0, home.z + Math.cos(angle) * far);
    for (let i = 0; i < 10; i++) frame();
    g.setCamera(angle, 0.3);
    for (let i = 0; i < 5; i++) frame();
    key('KeyW', true); if (run) key('ShiftLeft', true);
    for (let i = 0; i < 200 && Math.hypot(at().x - home.x, at().z - home.z) > pressAt; i++) frame();
    key('KeyW', false); key('ShiftLeft', false);
    key('KeyE', true); frame(); key('KeyE', false);
    const what = g.task?.usable?.label;
    const w0 = warns.length;
    for (let i = 0; i < 600; i++) { frame(); if (!g.task && i > 3) break; }
    const said = `${run ? 'ran' : 'walked'} from ${far.toFixed(1)} m, E at ${pressAt.toFixed(1)} m`;
    if (what && what !== use.prop) other++;
    else if (thing.taken) taken++;
    else failed.push(`${said}: ${what ? warns.slice(w0).join(' | ') || 'not taken, and nothing said why' : 'E started nothing'}`);
    // Put it down again.
    if (g.carried) { key('KeyE', true); frame(); key('KeyE', false); for (let i = 0; i < 400 && (g.task || g.carried); i++) frame(); }
  }
  report[action] = { thing: use.prop, tried: tries - other, taken, wentToSomethingNearer: other, failed };
}
console.warn = warn;
return report;
