// Every baked use, tried as a player does it (docs/baked-uses.md): npm run check:uses
// For each thing a baked use is for, many walk-ups from random places (seeded, so two runs are the same): from 0.8 to
// 3 m off, any side, the thing turned any way, walking or running; he is let go of and E pressed at once, on the way;
// every frame 16 to 50 ms, as in a real browser. It says how many were taken, and for each that was not, why (the
// game's own words). `&seed=7` another set; `&tries=40` more or fewer.
// `&still`: the animals are kept from moving, so that a boar's charge is not counted as a use refused. `&species=pine`
// (birch, dead, oak): the log is that tree's, as the woods give it, and not the test log.
const q = new URLSearchParams(location.search);
if (q.has('still')) for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};
if (q.has('species')) {
  const [{ loadStaticGlb }, { makeLog }] = await Promise.all([import('/src/game/assets.ts'), import('/src/game/home/woodcutting.ts')]);
  const log = g.level.usables.find((u) => u.label === 'log'), model = makeLog(await loadStaticGlb(`land/log_${q.get('species')}.glb`));
  model.position.copy(log.object.position);
  log.object.removeFromParent();
  g.level.group.add(model);
  Object.assign(log, { object: model, label: `${q.get('species')} log`, species: q.get('species') });
}
let seed = Number(q.get('seed') ?? 1);
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const tries = Number(q.get('tries') ?? 24);
const warns = [];
const warn = console.warn;
console.warn = (...a) => { warns.push(a.join(' ')); warn(...a); };
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: { KeyE: 'e', KeyW: 'w', ShiftLeft: 'Shift' }[code] }));
// ("?blind": nothing drawn, for a machine with no graphics chip.)
const frame = () => g.step(0.016 + rand() * 0.034, !q.has('blind'));
let hips = null;
g.heroModel.traverse((o) => { if (!hips && o.isBone && /Hips$/.test(o.name)) hips = o; });
const at = () => hips.getWorldPosition(g.camera.position.clone());
const report = {};
for (const use of g.bakedUses) {
  const action = `${use.action} ${use.prop}`;
  for (let i = 0; i < 300 && !g.useThings(use.prop).length; i++) g.step(1 / 30, !q.has('blind')); // (a slime comes in its own time)
  const thing = g.useThings(use.prop)[0];
  if (!thing) { report[action] = `no ${use.prop} here (the log is in "?trials"; a young slime lives by the house)`; continue; }
  const home = { x: thing.x, z: thing.z };
  const failed = [];
  let taken = 0, other = 0;
  for (let n = 0; n < tries; n++) {
    // The thing back where it was, turned some way.
    thing.place(home.x, home.z, rand() * Math.PI * 2);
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
    const what = g.task?.usable && (g.task.baked ? use.prop : g.task.usable.label);
    const w0 = warns.length;
    for (let i = 0; i < 600; i++) { frame(); if (!g.task && i > 3) break; }
    const said = `${run ? 'ran' : 'walked'} from ${far.toFixed(1)} m, E at ${pressAt.toFixed(1)} m`;
    if (what && what !== use.prop) other++;
    else if (!what && use.prop === 'slime' && Math.hypot(thing.x - home.x, thing.z - home.z) > 0.3) other++; // (it hopped away before E: a slime keeps its distance)
    else if (thing.taken) taken++;
    else failed.push(`${said}: ${what ? warns.slice(w0).join(' | ') || 'not taken, and nothing said why' : 'E started nothing'}`);
    // Put it down again.
    if (g.carried || thing.taken) { key('KeyE', true); frame(); key('KeyE', false); for (let i = 0; i < 400 && (g.task || g.carried || thing.taken); i++) frame(); }
    if (thing.taken) failed.push(`${said}: taken, but could not be put down again`);
  }
  report[action] = { thing: use.prop, tried: tries - other, taken, wentToSomethingElse: other, failed };
}
console.warn = warn;
return report;
