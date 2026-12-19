// npm run play -- "?trials" run=scripts/stress/posture-map.js
// What each amount of squat and bend gives the hero, standing still: where his shoulders are (so how low and how
// far ahead a wrist can go, the arm 0.36 m to the wrist), how far the trunk is tipped, how much skin is crushed and
// whether a limb is in the body. The numbers planPosture (src/game/hero/interaction.ts) is built on.
const { SkinStrain } = await import('/src/game/labs/skinStrain.ts');
const { BodyProbe, LIMB_NAMES } = await import('/src/game/labs/verify.ts');
const V = g.camera.position.constructor;
const log = g.level.usables.find((u) => u.label === 'log');
g.teleport(log.x + 4, 0, log.z + 3); go(0.5);
const skin = new SkinStrain(SkinStrain.bodyOf(g.heroModel));
const body = new BodyProbe(g.heroModel);
const bones = {}; g.heroModel.traverse((o) => { if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] ??= o; });
const p = (n) => bones[n].getWorldPosition(new V());
const rows = [];
const v = new V();
for (const crouch of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
  for (const lean of [0, 0.3, 0.6, 0.9, 1.2]) {
    g.tryPosture = { crouch, lean };
    go(0.6);
    g.heroModel.updateMatrixWorld(true);
    body.update();
    let inside = 0, what = '';
    for (let limb = 1; limb <= 4; limb++) for (const i of body.limbSamples[limb]) { const cm = body.depth(body.vertex(i, v), limb) * 100; if (cm > inside) [inside, what] = [cm, `${LIMB_NAMES[limb]} in ${body.lastBone}`]; }
    const hips = p('Hips'), sh = p('LeftArm').add(p('RightArm')).multiplyScalar(0.5), toes = p('LeftToeBase'), neck = p('Neck');
    const feet = g.heroModel.getWorldPosition(new V());
    // Ahead: along the way the hero faces, from his feet.
    const ahead = (q) => { const d = q.clone().sub(feet); const f = new V(0, 0, 1).applyQuaternion(g.heroModel.getWorldQuaternion(new g.camera.quaternion.constructor())); return d.x * f.x + d.z * f.z; };
    const sp = neck.clone().sub(hips);
    rows.push({ crouch, lean, hips: +(hips.y - feet.y).toFixed(2), shoulderUp: +(sh.y - feet.y).toFixed(2), shoulderAhead: +ahead(sh).toFixed(2), toesAhead: +ahead(toes).toFixed(2), kneeAhead: +Math.max(ahead(p('LeftLeg')), ahead(p('RightLeg'))).toFixed(2), kneeUp: +(p('LeftLeg').y - feet.y).toFixed(2), kneesApart: +p('LeftLeg').distanceTo(p('RightLeg')).toFixed(2), trunk: +(Math.atan2(Math.hypot(sp.x, sp.z), sp.y) * 57.3).toFixed(0), crushed: skin.sample().crushed, inside: +inside.toFixed(1), what });
  }
}
g.tryPosture = null;
saves['scratch/stress/posture-map.json'] = JSON.stringify(rows, null, 1);
window.postureRows = rows;
return rows.map((r) => `squat ${r.crouch.toFixed(1)} bend ${r.lean.toFixed(1)}: hips ${r.hips} shoulders ${r.shoulderUp} up ${r.shoulderAhead} ahead, trunk ${r.trunk}°, skin ${r.crushed}, inside ${r.inside} ${r.what}; knees ${r.kneeAhead} ahead ${r.kneeUp} up ${r.kneesApart} apart, toes ${r.toesAhead}`);
