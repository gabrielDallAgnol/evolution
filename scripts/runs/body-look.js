// npm run play -- "?lab&body=hero_base" run=scripts/runs/body-look.js size=700x700
// A body on its skeleton (docs/character-checks.md, "A body of other proportions"): where its joints stand, as
// shares of its height, and pictures of it standing (front, side) and through a walk and a run, from the side.
// Sheets: scratch/shots/body_stand_sheet.jpg, body_walk_sheet.jpg, body_run_sheet.jpg.
const press = (label) => [...document.querySelectorAll('#lab-bar button')].find((b) => b.textContent === label)?.click();
for (let i = 0; i < 100 && !g.heroModel?.getObjectByName('mixamorigHips'); i++) go(0.1);
go(1);
const model = g.heroModel;
const V = g.camera.position.constructor;
const at = (name) => model.getObjectByName(`mixamorig${name}`)?.getWorldPosition(new V());
const feet = Math.min(at('LeftToe_End')?.y ?? 0, at('LeftFoot').y - 0.08);
const top = at('HeadTop_End').y;
const H = top - feet;
const share = (name) => +((at(name).y - feet) / H).toFixed(3);
const joints = Object.fromEntries(['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand'].map((n) => [n, share(n)]));
const hips = at('Hips');
const lookFrom = (dx, dz, y = 0.85) => (window.view = [hips.x + dx, y, hips.z + dz, hips.x, y, hips.z]);
lookFrom(0, 3.2); await shot('body_stand_front');
lookFrom(3.2, 0); await shot('body_stand_side');
window.view = null;
await sheet('body_stand_', 2, 1);
for (const [what, label] of [['walk', 'walk'], ['run', 'run']]) {
  press(label);
  go(1.5);
  for (let f = 0; f < 12; f++) {
    const h = at('Hips');
    window.view = [h.x + 3.2, 0.85, h.z, h.x, 0.85, h.z];
    await shot(`body_${what}_${String(f).padStart(2, '0')}`);
    go(what === 'walk' ? 0.09 : 0.06);
  }
  window.view = null;
  press('stand still');
  go(1.5);
  await sheet(`body_${what}_`, 6, 1);
}
return { height: +H.toFixed(3), joints };
