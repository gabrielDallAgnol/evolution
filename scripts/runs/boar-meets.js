// npm run play -- "?fair&blind" run=scripts/runs/boar-meets.js size=160x100     (about 20 s)
// The boar and the man it hits, in the real game, at 60 frames a second (docs/animal-combat.md):
//   charge   it charges him from 6 m and he stands: how far (m) its line from snout to rump comes to his hips from the
//            blow on, the frames it spends inside him (nearer than 0.25), how far it runs on, and its acts after the
//            blow with their times: it should not go for him while he is on the ground.
//   missed   he steps out of its way at the last moment: how far it runs on past. It should not pull up short.
//   gore     he is put 1.2, 1.4, 1.5, 1.6 and 2 m from it as the swing begins: whether it hits, and how far the snout
//            is from his hips at that moment. A hit should be one he saw.
//   off      the same with him to one side of its nose, 0.2 to 0.45 rad, standing still: it should turn and hit.
go(3);
const V = g.camera.position.constructor;
const b = g.body;
const boar = g.boars.list[0];
// (Every try from the same spot, and with no slime to join in.)
const home = { x: boar.body.x, z: boar.body.z };
for (const s of g.slimes.list) s.placeAt(home.x - 60, home.z);
let hips = null;
g.heroModel.traverse((o) => {
  if (!hips && o.isBone && o.name.replace(/^mixamorig:?/, '') === 'Hips') hips = o;
});
const open = (yaw, far) =>
  g.level.trees.every((t) => {
    const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)];
    const k = Math.max(0, Math.min(far + 4, (t.x - boar.body.x) * dx + (t.z - boar.body.z) * dz));
    return Math.hypot(boar.body.x + dx * k - t.x, boar.body.z + dz * k - t.z) > t.radius + 0.7;
  });
const run = (far, seconds, each = () => {}) => {
  Object.assign(b, { x: boar.body.x + 40, z: boar.body.z, vx: 0, vz: 0 });
  go(5);
  boar.play('idle');
  boar.placeAt(home.x, home.z, 0);
  g.combat.health = 100;
  for (let i = 0; i < 40; i++) {
    const yaw = boar.yaw + i * 0.16;
    if (!open(yaw, far)) continue;
    Object.assign(b, { x: boar.body.x + Math.sin(yaw) * far, z: boar.body.z + Math.cos(yaw) * far, vx: 0, vz: 0 });
    boar.yaw = boar.heading = yaw;
    break;
  }
  g.boars.strike(boar, { x: -Math.sin(boar.yaw), y: -Math.cos(boar.yaw) }, 0.9);
  const out = { blowAt: null, harm: 0, snoutToHips: null, nearest: 9, inside: 0, ranOn: 0, acts: [] };
  let last = 100;
  for (let i = 0; i < seconds * 60; i++) {
    each(out.blowAt);
    const [x, z] = [boar.body.x, boar.body.z];
    g.step(1 / 60, false);
    const m = boar.mouth();
    const h = hips.getWorldPosition(new V());
    if (g.combat.health < last - 0.01 && out.blowAt === null) {
      out.blowAt = i / 60;
      out.harm = Math.round(last - g.combat.health);
      out.snoutToHips = +Math.hypot(m.x - h.x, m.z - h.z).toFixed(2);
    }
    last = g.combat.health;
    if (out.blowAt === null) continue;
    const since = i / 60 - out.blowAt;
    if (out.acts.at(-1)?.split(' ')[0] !== boar.act) out.acts.push(`${boar.act} ${since.toFixed(1)}`);
    if (since > 1.5) continue;
    const [rx, rz] = [boar.body.x - Math.sin(boar.yaw) * 0.45, boar.body.z - Math.cos(boar.yaw) * 0.45];
    const [dx, dz] = [m.x - rx, m.z - rz];
    const k = Math.max(0, Math.min(1, ((h.x - rx) * dx + (h.z - rz) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(rx + dx * k - h.x, rz + dz * k - h.z);
    out.nearest = Math.min(out.nearest, d);
    if (d < 0.25) out.inside++;
    out.ranOn += Math.hypot(boar.body.x - x, boar.body.z - z);
  }
  out.blowAt = out.blowAt === null ? null : +out.blowAt.toFixed(2);
  out.nearest = +out.nearest.toFixed(2);
  out.ranOn = +out.ranOn.toFixed(2);
  out.acts = out.acts.join(', ');
  return out;
};
const out = {};
for (const n of [1, 2, 3]) out[`charge ${n}`] = run(6, 9);
{
  let from = null;
  let gone = 0;
  const all = run(6, 6, () => {
    if (!from && boar.act === 'charge' && boar.pace > 4 && Math.hypot(b.x - boar.body.x, b.z - boar.body.z) < 2.2) {
      from = { x: boar.body.x, z: boar.body.z };
      b.x += Math.cos(boar.yaw) * 1.6;
      b.z -= Math.sin(boar.yaw) * 1.6;
    }
    if (from && boar.act === 'charge') gone = Math.hypot(boar.body.x - from.x, boar.body.z - from.z);
  });
  out.missed = { blowAt: all.blowAt, ranOn: +gone.toFixed(2) };
}
for (const far of [1.2, 1.4, 1.5, 1.6, 2]) {
  let set = false;
  const { blowAt, harm, snoutToHips, nearest, inside } = run(1.4, 2.2, () => {
    if (boar.act !== 'gore' || set) return;
    set = true;
    b.x = boar.body.x + Math.sin(boar.yaw) * far;
    b.z = boar.body.z + Math.cos(boar.yaw) * far;
  });
  out[`gore from ${far}`] = set ? { hit: blowAt !== null, harm, snoutToHips, nearest, inside } : 'it did not swing';
}
// (He stands to one side of its nose as it begins, and stays there.)
const off = [];
for (const far of [1, 1.3, 1.6]) for (const side of [-0.45, -0.2, 0.2, 0.45]) {
  let set = false;
  const { blowAt } = run(1.4, 2.2, () => {
    if (boar.act !== 'gore' || set) return;
    set = true;
    b.x = boar.body.x + Math.sin(boar.yaw + side) * far;
    b.z = boar.body.z + Math.cos(boar.yaw + side) * far;
  });
  off.push({ far, side, hit: set ? blowAt !== null : 'it did not swing' });
}
out.off = { hits: `${off.filter((o) => o.hit === true).length} of ${off.length}`, others: off.filter((o) => o.hit !== true) };
return out;
