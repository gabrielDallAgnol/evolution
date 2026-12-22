// Is all of him there? Every act begun from standing perfectly still, and every bone asked each frame whether it has a
// place. A bone whose place is no number is not drawn, nor what hangs on it, and it stays so: he lost both legs getting
// up from a throw that found him standing still, and no measure of depth or distance saw it.
//   npm run play -- "?fair&blind" run=scripts/runs/whole-body.js size=160x100          (&fps=30; about 20 s)
const FPS = +(new URLSearchParams(location.search).get('fps') ?? 60);
const send = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, key: c }));
const A = g.animator, bones = [];
g.heroModel.traverse((o) => { if (o.isBone) bones.push(o); });
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};
const p = g.level.spawn;
const key = (code, hold = 0.1) => [() => send(code, true), hold, () => send(code, false)];
const ACTS = {
  thrown: [() => g.combat.hurt(1, true, 1.5)], 'thrown from behind': [() => g.combat.hurt(1, true, Math.PI)], struck: [() => g.combat.hurt(1, false, 1.5)],
  walk: key('KeyW', 0.8), back: key('KeyS', 0.4), roll: key('Space'), strike: key('KeyJ'), tool: key('KeyQ'), 'strike with the tool': key('KeyJ'),
  'thrown with the tool': [() => g.combat.hurt(1, true, 1.5)], block: key('KeyK', 0.6), 'tool away': key('KeyQ'),
};
const out = {};
for (const [name, [begin, hold = 0, end]] of Object.entries(ACTS)) {
  g.combat.health = 100;
  g.teleport(p.x + 6, 0, -1.5);
  for (let i = 0; i < FPS; i++) g.step(1 / FPS, false);
  A.speed = 0; // (as before he has ever walked: easing out, it is never quite nothing)
  begin();
  let lost = null;
  for (let i = 0; i < 4.5 * FPS && !lost; i++) {
    if (end && i === Math.round(hold * FPS)) end();
    g.step(1 / FPS, false);
    const gone = bones.filter((b) => !Number.isFinite(b.quaternion.x + b.position.x + b.scale.x));
    if (gone.length) lost = `LOST at ${(i / FPS).toFixed(2)} s: ${gone.map((b) => b.name.replace('mixamorig', '')).join(', ')}`;
  }
  out[name] = lost ?? 'whole';
  if (lost) break; // (it does not come back: nothing after it would mean anything)
}
return out;
