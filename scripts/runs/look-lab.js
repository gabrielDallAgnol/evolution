// npm run play -- "?lab" run=scripts/runs/look-lab.js size=600x600
// The hero's face in the lab (the game itself, at noon) with each eye colour and each skin tone, from the front and from
// three-quarters, and the whole of him in the darkest and lightest skin: to see that eyes and skin change and nothing
// else does (clothes, hair). docs/character-creation.md. Sheets: scratch/shots/look_eyes__sheet.jpg, look_skin__sheet.jpg.
for (let i = 0; i < 200 && !(g.heroModel?.getObjectByName('mixamorigHead') && g.equipment?.hairMesh); i++) go(0.1);
go(1);
const V = g.camera.position.constructor;
const p = await __APPEARANCE__.palette();
const base = await __APPEARANCE__.current();
const head = g.heroModel.getObjectByName('mixamorigHead');
const hips = g.heroModel.getObjectByName('mixamorigHips');
const at = (o) => o.getWorldPosition(new V());
// Which way he faces: from his hips' own forward (+z), level.
const ahead = new V(0, 0, 1).applyQuaternion(hips.getWorldQuaternion(new g.camera.quaternion.constructor()));
ahead.y = 0;
ahead.normalize();
const side = new V(ahead.z, 0, -ahead.x);
const face = (turn, far = 0.62) => {
  const h = at(head).add(new V(0, 0.07, 0));
  const from = h.clone().addScaledVector(ahead, Math.cos(turn) * far).addScaledVector(side, Math.sin(turn) * far);
  window.view = [from.x, from.y, from.z, h.x, h.y, h.z];
};
const whole = () => {
  const h = at(hips);
  const from = h.clone().addScaledVector(ahead, 3.2).addScaledVector(side, 1.2);
  window.view = [from.x, h.y + 0.05, from.z, h.x, h.y, h.z];
};
const wear = async (pick) => {
  await __APPEARANCE__.show({ ...base, ...pick });
  go(0.05);
};
for (const e of p.eyes.colours) {
  await wear({ eyes: e.name });
  face(0); await shot(`look_eyes_${e.name}_front`);
  face(0.65); await shot(`look_eyes_${e.name}_34`);
}
await sheet('look_eyes_', 4, 1);
for (const s of p.skin.colours) {
  await wear({ skin: s.name });
  face(0); await shot(`look_skin_${s.name}_1front`);
  face(0.65); await shot(`look_skin_${s.name}_2_34`);
  if (s === p.skin.colours[1] || s === p.skin.colours.at(-1)) { whole(); await shot(`look_skin_${s.name}_3whole`); }
}
await sheet('look_skin_', 4, 1);
await wear(base);
window.view = null;
return { look: base };
