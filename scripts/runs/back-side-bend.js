// The back's side bend as the rules read it, beside what the body shows: each frame of a recording is put on the
// bones (as rules-vs-people.js does), read the lab's way (PoseRig.readPose) and measured; and the same frame's angle
// between the line through both shoulders and the line through both hips, seen from the front of the pelvis (both
// lines with their part along the way the pelvis faces dropped). Three more beside them, to say where a difference
// comes from: the same angle with the chest's own line across in place of the shoulder joints (the collarbones'
// shrug left out), the three back bones' own side bends added up, and how far the chest's long line leans out of the
// pelvis's own fore-and-aft plane (docs/mixamo-keys.md).
//   npm run play -- "?pose&body=hero_base" run=scripts/runs/back-side-bend.js
// `&files=lift_heavy,lift_light` are the default (in evolution-3d/mixamo/<body>/); `&all=1` prints every frame, not
// only those bent 15° or where the rule and the body are 5° apart.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const rig = window.__POSE__.rig;
const q = new URLSearchParams(location.search);
const body = q.get('body') ?? 'hero_base';
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const load = async (url) => (await createGlbLoader().parseAsync(await (await fetch(url)).arrayBuffer(), '')).animations;
const skeleton = rig.mesh.skeleton.bones;
const byName = (n) => skeleton.find((b) => b.name.replace(/^mixamorig:?/, '') === n.replace(/^mixamorig:?/, ''));
const V3 = rig.root.position.constructor;
const Quat = rig.root.quaternion.constructor;
const Euler = rig.root.rotation.constructor;
const DEG = 180 / Math.PI;
const at = (n) => byName(n).getWorldPosition(new V3());
const turnOf = (n) => byName(n).getWorldQuaternion(new Quat());
const flat = (v, n) => v.clone().addScaledVector(n, -v.dot(n));
// The angle from the hips' line to line `b`, about `n`: positive the way the rule's side bend is.
const seen = (hips, b, n) => {
  const [h, s] = [flat(hips, n), flat(b, n)];
  return -Math.atan2(n.dot(new V3().crossVectors(h, s)), h.dot(s)) * DEG;
};
// Each back bone's turn at rest, to read its own side bend from: the back solved with nothing asked of it.
const rest = {};
rig.solve({ ...rig.pose, lean: 0, curl: 0, side: 0, sideCurl: 0, twist: 0 });
for (const n of ['Spine', 'Spine1', 'Spine2']) rest[n] = byName(n).quaternion.clone();
const out = [];
const all = q.has('all');
for (const f of (q.get('files') ?? 'lift_heavy,lift_light').split(',')) {
  let clip;
  try { clip = (await load(`/evolution-3d/mixamo/${body}/${f}.glb`))[0]; } catch { out.push(`${f}: not there`); continue; }
  const bound = clip.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name.endsWith('Hips.position')).map((t) => [byName(t.name.split('.')[0]), t.name.endsWith('.position'), t.createInterpolant()]);
  const worst = { joints: { d: 0, at: '' }, chest: { d: 0, at: '' } };
  let most = { rule: 0, row: '' };
  const rows = [];
  for (let t = 0; t <= clip.duration + 1e-6; t += 0.1) {
    for (const [bone, isPos, fn] of bound) {
      if (!bone) continue;
      const v = fn.evaluate(t);
      if (isPos) bone.position.set(v[0], v[1], v[2]); else bone.quaternion.set(v[0], v[1], v[2], v[3]);
    }
    rig.root.updateMatrixWorld(true);
    rig.wayFromBones();
    const pose = rig.readPose();
    const note = rig.measure(pose).joints.find((j) => j.name === 'back').note;
    const rule = +(note.match(/to the side (-?[\d.]+)°/)?.[1] ?? NaN);
    const bent = +(note.match(/bent (-?[\d.]+)°/)?.[1] ?? NaN);
    const twisted = +(note.match(/twisted (-?[\d.]+)°/)?.[1] ?? NaN);
    const hips = at('LeftUpLeg').sub(at('RightUpLeg'));
    // (The pelvis and chest bones stand square to the world at rest: +z is the way he faces, +x his left, +y up.)
    const pelvis = turnOf('Hips');
    const faces = new V3(0, 0, 1).applyQuaternion(pelvis);
    const joints = seen(hips, at('LeftArm').sub(at('RightArm')), faces);
    const chestTurn = turnOf('Spine2');
    const chest = seen(hips, new V3(1, 0, 0).applyQuaternion(chestTurn), faces);
    let own = 0;
    for (const n of ['Spine', 'Spine1', 'Spine2']) own += -new Euler().setFromQuaternion(rest[n].clone().invert().multiply(byName(n).quaternion), 'YXZ').z * DEG;
    const long = new V3(0, 1, 0).applyQuaternion(pelvis.clone().invert().multiply(chestTurn));
    const lean = Math.asin(Math.max(-1, Math.min(1, long.x))) * DEG;
    const level = (v) => Math.asin(v.clone().normalize().y) * DEG;
    const row = `${f} ${t.toFixed(1).padStart(4)} s  rule ${rule.toFixed(0).padStart(3)}°  shoulders over hips ${joints.toFixed(0).padStart(3)}°  chest over hips ${chest.toFixed(0).padStart(3)}°  bones' own ${own.toFixed(0).padStart(3)}°  chest's line out ${lean.toFixed(0).padStart(3)}°  | back bent ${bent.toFixed(0)}° twisted ${twisted.toFixed(0)}°, hips' line ${level(hips).toFixed(0)}° and shoulders' ${level(at('LeftArm').sub(at('RightArm'))).toFixed(0)}° off level`;
    if (all || Math.abs(rule) >= 15 || Math.abs(joints) >= 15 || Math.abs(rule - joints) > 5) rows.push(row);
    if (Math.abs(rule) > Math.abs(most.rule)) most = { rule, row };
    if (Math.abs(rule - joints) > worst.joints.d) worst.joints = { d: Math.abs(rule - joints), at: `${t.toFixed(1)} s (rule ${rule.toFixed(0)}°, body ${joints.toFixed(0)}°)` };
    if (Math.abs(rule - chest) > worst.chest.d) worst.chest = { d: Math.abs(rule - chest), at: `${t.toFixed(1)} s (rule ${rule.toFixed(0)}°, body ${chest.toFixed(0)}°)` };
  }
  out.push(`${f} (${clip.duration.toFixed(1)} s): the rule's most ${most.rule.toFixed(0)}°`);
  out.push(`  at its most: ${most.row}`);
  out.push(`  worst apart, rule and shoulders over hips: ${worst.joints.d.toFixed(0)}° at ${worst.joints.at}`);
  out.push(`  worst apart, rule and chest over hips:     ${worst.chest.d.toFixed(0)}° at ${worst.chest.at}`);
  out.push(...rows);
}
return out.join('\n');
