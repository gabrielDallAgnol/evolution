// npm run play -- "?fair&blind" run=scripts/runs/slime-lunge.js size=160x100
// A slime's lunge that lands on him (docs/slime-model.md), three times: the moment of the lunge its blow lands (it leaves
// the ground at 0.62 s), its height then (cm), how near its middle comes to his (m), how far off it is half a second
// after, and its height (1 is at rest) every fourth frame from the blow: flattened on him, then sprung back.
go(3);
const slime = g.slimes.list[0];
const b = g.body;
const out = [];
for (const far of [0.7, 1.1, 1.6]) {
  Object.assign(b, { x: slime.body.x + 30, z: slime.body.z, vx: 0, vz: 0 });
  go(6);
  g.combat.health = 100;
  const yaw = slime.yaw;
  Object.assign(b, { x: slime.body.x + Math.sin(yaw) * (far + 0.4), z: slime.body.z + Math.cos(yaw) * (far + 0.4), vx: 0, vz: 0 });
  g.slimes.strike(slime, { x: 0, y: 0 }, 0.01); // (angry, and not moved)
  const one = { far, blowAt: null };
  let [last, since, nearest] = [100, -1, 9];
  const tall = [];
  for (let i = 0; i < 360 && since < 40; i++) {
    if (slime.act !== 'lunge' && since < 0) Object.assign(b, { x: slime.body.x + Math.sin(yaw) * far, z: slime.body.z + Math.cos(yaw) * far, vx: 0, vz: 0 });
    g.step(1 / 60, false);
    const d = Math.hypot(b.x - slime.body.x, b.z - slime.body.z);
    if (g.combat.health < last - 1 && since < 0) {
      Object.assign(one, { blowAt: +slime.time.toFixed(2), air: +(100 * slime.air).toFixed(0) });
      since = 0;
    }
    last = g.combat.health;
    if (since < 0) continue;
    if (since++ % 4 === 0) tall.push(slime.tall.at.toFixed(2));
    nearest = Math.min(nearest, d);
    if (since === 30) one.after = +d.toFixed(2);
  }
  out.push({ ...one, nearest: +nearest.toFixed(2), tall: tall.join(' ') });
}
return out;
