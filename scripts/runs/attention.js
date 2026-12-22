// What he looks at (src/game/hero/attention.ts; docs/hero-moves.md), with the animals' own minds running:
//   npm run play -- "?fair&blind" run=scripts/runs/attention.js size=160x100   (`&bearing=0`: as before)
//  - each angry animal struck once and then left to come at him while he stands: how long until his face is on it (within
//    20°), the share of the time after that it is, the head's top speed on its springs, and how ready he was;
//  - the same at 30, 60 and 120 frames a second for the ready share a moment after an animal turns angry;
//  - past the things in the yard and the woods at a walk: how many glances, how long, and the head's top speed.
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const head = bone('Head');
const V = head.position.constructor;
const turned = (a) => Math.atan2(Math.sin(a), Math.cos(a));
for (let i = 0; i < 200 && !(g.boars.list.length && g.slimes.list.length); i++) await new Promise((r) => setTimeout(r, 50));
const face = () => { g.heroModel.updateMatrixWorld(true); const f = g.animator.faceAhead.clone().transformDirection(head.matrixWorld); return Math.atan2(f.x, f.z); };
const out = {};
const others = (one) => { for (const h of [g.boars, g.slimes, g.rabbits]) for (const o of h.list) if (o !== one) o.placeAt?.(o.body.x + 900, o.body.z); };
const boar = g.boars.list[0];
const slime = g.slimes.list.find((s) => s.scale > 0.7) ?? g.slimes.list[0];
others(null);
const X = g.level.spawn.x + 6, Z = -1.5;
for (const [name, herd, one, far] of [['boar', g.boars, boar, 4.5], ['slime', g.slimes, slime, 2.6]]) {
  const rows = [];
  for (let n = 0; n < 6; n++) {
    g.combat.health = 100;
    g.teleport(X, 0, Z);
    go(1);
    const yaw = g.heroYaw + (n - 2.5) * 0.45;
    one.placeAt(X + Math.sin(yaw) * far, Z + Math.cos(yaw) * far, yaw + Math.PI);
    go(0.1);
    herd.strike(one, { x: Math.sin(yaw), y: Math.cos(yaw) }, 0.2);
    let on = 0, seen = 0, frames = 0, fast = 0, ready = 0, last = g.animator.look.yaw.x;
    for (let i = 0; i < 60 * 6 && !g.combat.down && g.controller.state !== 'hit'; i++) {
      g.combat.health = 100;
      go(1 / 60);
      const off = Math.abs(turned(Math.atan2(one.body.x - g.body.x, one.body.z - g.body.z) - face())) * 57.3;
      if (off < 20 && !seen) seen = (i + 1) / 60;
      if (seen) { frames++; if (off < 20) on++; }
      fast = Math.max(fast, Math.abs(g.animator.look.yaw.x - last) * 60 * 57.3);
      last = g.animator.look.yaw.x;
      ready = Math.max(ready, g.bearing?.ready ?? 0);
    }
    rows.push({ seen, share: frames ? on / frames : 0, fast, ready });
    for (let i = 0; i < 500 && (g.combat.down || g.controller.state !== 'idle'); i++) go(1 / 60);
    one.placeAt(X + 500, Z);
    go(1);
  }
  out[`angry ${name}`] = `face on it after ${rows.map((r) => (r.seen ? r.seen.toFixed(2) : 'never')).join(' ')} s; then on it ${rows.map((r) => (r.share * 100).toFixed(0)).join(' ')} % of the time; head's top speed ${Math.max(...rows.map((r) => r.fast)).toFixed(0)}°/s; ready ${rows.map((r) => r.ready.toFixed(2)).join(' ')}`;
}
others(null);
g.boars.update = g.slimes.update = () => {};
const at = [];
for (const fps of [30, 60, 120]) {
  g.teleport(X, 0, Z);
  boar.mood = 'calm';
  for (let i = 0; i < 4 * fps; i++) g.step(1 / fps, false);
  boar.placeAt(X + Math.sin(g.heroYaw + 0.6) * 4, Z + Math.cos(g.heroYaw + 0.6) * 4, 0);
  boar.object.visible = true;
  boar.mood = 'angry';
  const seen = [];
  for (let i = 1; i <= fps; i++) { g.step(1 / fps, false); if (i % (fps / 10) === 0 && i <= 0.6 * fps) seen.push((g.bearing?.ready ?? 0).toFixed(2)); }
  at.push(`${fps}: ${seen.join(' ')}, turned to ${(turned(Math.atan2(boar.body.x - g.body.x, boar.body.z - g.body.z) - g.heroYaw) * 57.3).toFixed(1)}°`);
  boar.placeAt(X + 500, Z);
}
out['ready each tenth of a second, by frame rate'] = at;
// ----- a walk past things -----
if (g.attention) {
  const glances = [];
  let was = null, began = 0, fast = 0, t = 0, last = g.animator.look.yaw.x;
  const spots = g.level.usables.filter((u) => !u.taken).slice(0, 10);
  for (const u of spots) {
    g.teleport(u.x - 7, 0, u.z + 2);
    g.setCamera(-Math.PI / 2, 0.2);
    go(0.3);
    last = g.animator.look.yaw.x;
    key('KeyW', true);
    for (let i = 0; i < 60 * 7; i++) {
      go(1 / 60); t += 1 / 60;
      fast = Math.max(fast, Math.abs(g.animator.look.yaw.x - last) * 60 * 57.3);
      last = g.animator.look.yaw.x;
      const p = g.attention.passing;
      if (p && !was) began = t;
      if (!p && was) glances.push(t - began);
      was = p;
    }
    key('KeyW', false);
  }
  out['a walk past things'] = `${glances.length} glances in ${t.toFixed(0)} s, each ${glances.map((s) => s.toFixed(1)).join(' ')} s; head's top speed ${fast.toFixed(0)}°/s`;
}
return out;
