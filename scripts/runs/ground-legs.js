// Keep his feet out of the ground in a move, one leg at a time: in each frame, each foot whose skin is under the
// ground has its ankle raised by that much and its thigh and shin solved to it (the knee bends), and the body is left
// where the move has it. For a move brought from another body, whose legs are not his: lifting the whole body by the
// lowest point (ground-lift.js) floats him by as much as one foot was under (20 cm in a deep lunge on the toes).
//   npm run play -- "?stage&moves=genshin main strike 1,genshin main strike 2&save=1" run=scripts/runs/ground-legs.js
for (let i = 0; i < 300 && !window.__STAGE__; i++) await new Promise((r) => setTimeout(r, 100));
const S = window.__STAGE__;
const { Limb } = await import('/src/game/hero/ik.ts');
const q = new URLSearchParams(location.search);
const mesh = S.skin();
const bones = mesh.skeleton.bones;
const V = bones[0].position.constructor;
const pos = mesh.geometry.attributes.position, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
const legs = ['Left', 'Right'].map((side) => {
  const [up, shin, foot] = ['UpLeg', 'Leg', 'Foot'].map((n) => S.bone(side + n));
  const own = new Set(bones.map((b, i) => (new RegExp(`${side}(Foot|ToeBase|Toe_End)`).test(b.name) ? i : -1)).filter((i) => i >= 0));
  // The vertices that go mostly with this foot or its toes.
  const verts = [];
  for (let i = 0; i < pos.count; i++) { let w = 0; for (const [gi, gw] of [[si.getX(i), sw.getX(i)], [si.getY(i), sw.getY(i)], [si.getZ(i), sw.getZ(i)], [si.getW(i), sw.getW(i)]]) if (own.has(gi)) w += gw; if (w > 0.5) verts.push(i); }
  return { side, up, shin, foot, limb: new Limb(up, shin, foot), verts };
});
const lowest = (leg) => { const v = new V(); let low = Infinity; for (const i of leg.verts) { v.fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld); if (v.y < low) low = v.y; } return low; };
const out = [];
for (const name of q.get('moves').split(',')) {
  const file = name.replace(/ /g, '_');
  const move = await (await fetch(`/assets/hero/moves/hero_base/${file}.json`, { cache: 'no-store' })).json();
  let most = 0, left = 0;
  for (let f = 0; f < move.frames.length; f++) {
    await S.poseMove(name, f / move.fps);
    for (const leg of legs) {
      for (let pass = 0; pass < 3; pass++) {
        mesh.skeleton.update();
        const under = -lowest(leg);
        if (pass === 0) most = Math.max(most, under);
        if (under < 0.002) break;
        const keep = leg.foot.getWorldQuaternion(new leg.foot.quaternion.constructor());
        leg.limb.reach(leg.foot.getWorldPosition(new V()).add(new V(0, under, 0)), 1);
        // (The foot turned as it was: the shin under it has turned.)
        leg.foot.parent.updateWorldMatrix(true, false);
        leg.foot.quaternion.copy(leg.foot.parent.getWorldQuaternion(new leg.foot.quaternion.constructor()).invert().multiply(keep));
        leg.up.updateWorldMatrix(true, true);
      }
      mesh.skeleton.update();
      left = Math.max(left, -lowest(leg));
      for (const b of [leg.up, leg.shin, leg.foot]) { const k = move.bones.indexOf(b.name); if (k >= 0) b.quaternion.toArray().forEach((v, j) => { move.frames[f][3 + k * 4 + j] = +v.toFixed(5); }); }
    }
  }
  if (q.has('save')) saves[`public/assets/hero/moves/hero_base/${file}.json`] = JSON.stringify(move);
  out.push(`${name}: a foot up to ${(most * 100).toFixed(1)} cm under; now ${(Math.max(0, left) * 100).toFixed(1)} cm at most`);
}
return out;
