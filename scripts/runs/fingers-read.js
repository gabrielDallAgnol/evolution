// The fingers of a recording read as lab curls (PoseRig.readPose, readFingers) and set back (curlFingers): each
// frame of a clip is set on the bones, read as a lab pose and solved back, twice: with the fingers as read, and
// with the standing pose's fingers (what readPose gave before 19 December 2026). How far each finger's last two
// bones (Hand<Finger>3 and, where the rig has it, Hand<Finger>4) are from where the recording had them, measured
// from the hand bone (in the hand's own space, so that a wrist the arm could not bring back is not counted), in
// cm, over every 0.1 s; what of each joint's turn the curls cannot say (a spread or a roll), in degrees; and the
// same reading with no range kept (`no range`), which says how much of a miss is the range and how much the spread,
// with how far past the range each joint of the recording goes (`past the range`, degrees).
//   npm run play -- "?pose&body=hero_base&file=lift_light" run=scripts/runs/fingers-read.js
// `file` is in evolution-3d/mixamo/<body>/; `clip=` picks one of its clips. Done when every finger's worst is
// under 1 cm with the fingers as read.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const rig = P.rig;
const q = new URLSearchParams(location.search);
const body = q.get('body') ?? 'hero_base';
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const gltf = await createGlbLoader().parseAsync(await (await fetch(`/evolution-3d/mixamo/${body}/${q.get('file') ?? 'lift_light'}.glb`)).arrayBuffer(), '');
const clip = gltf.animations.find((a) => a.name === q.get('clip')) ?? gltf.animations[0];
const skeleton = rig.mesh.skeleton.bones;
const bare = (n) => n.replace(/^mixamorig:?/, '');
const byName = (n) => skeleton.find((b) => bare(b.name) === bare(n));
const tracks = clip.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name.endsWith('Hips.position'));
const bound = tracks.map((t) => [byName(t.name.split('.')[0]), t.name.endsWith('.position'), t.createInterpolant()]);
const set = (t) => {
  for (const [bone, isPos, f] of bound) {
    if (!bone) continue;
    const v = f.evaluate(t);
    if (isPos) bone.position.set(v[0], v[1], v[2]);
    else bone.quaternion.set(v[0], v[1], v[2], v[3]);
  }
  rig.root.updateMatrixWorld(true);
};
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
const SIDES = ['Left', 'Right'];
const fingerTracks = tracks.filter((t) => /Hand(Thumb|Index|Middle|Ring|Pinky)\d/.test(t.name)).length;
// A finger bone's place from its hand, in the hand's own space.
const inHand = (side, name) => {
  const [hand, bone] = [byName(`${side}Hand`), byName(name)];
  return bone ? hand.worldToLocal(bone.getWorldPosition(new bone.position.constructor())) : null;
};
const tips = () => SIDES.map((s) => FINGERS.map((f) => [3, 4].map((n) => inHand(s, `${s}Hand${f}${n}`))));
const turns = () => SIDES.map((s) => FINGERS.map((f) => [1, 2, 3].map((n) => byName(`${s}Hand${f}${n}`).quaternion.clone())));
const miss = { read: {}, standing: {}, lost: {}, free: {}, past: {} };
// readFingers with no range kept, on the bones as they are (the rig's own joints, rest turns and axes).
const unranged = (k) => {
  const about = (q, axis) => {
    const a = 2 * Math.atan2(q.x * axis.x + q.y * axis.y + q.z * axis.z, q.w);
    return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a;
  };
  const by = (axis, angle) => new rig.root.quaternion.constructor().setFromAxisAngle(axis, angle);
  const curled = new Array(15).fill(0);
  let round = 0;
  rig.fingerBones[k].forEach((finger, f) => finger.forEach((joint, j) => {
    const i = f * 3 + j;
    const turned = joint.rest.clone().invert().multiply(joint.bone.quaternion);
    if (f === 0 && j === 0) for (let n = 0; n < 12; n++) {
      round = about(turned.clone().multiply(by(joint.axis, -curled[i])), rig.thumbLine[k]);
      curled[i] = about(by(rig.thumbLine[k], -round).multiply(turned), joint.axis);
    } else curled[i] = about(turned, joint.axis);
  }));
  return { curled, round };
};
const note = (into, k, v) => ((into[k] ??= []).push(v));
const worstAt = {};
let frames = 0;
const curls = { most: [new Array(15).fill(-9), new Array(15).fill(-9)], least: [new Array(15).fill(9), new Array(15).fill(9)], round: [[9, -9], [9, -9]] };
for (let t = 0; t <= clip.duration + 1e-6; t += 0.1) {
  frames++;
  set(t);
  const [was, wasTurn] = [tips(), turns()];
  const free = [unranged(0), unranged(1)];
  const pose = rig.readPose();
  SIDES.forEach((s, k) => {
    free[k].curled.forEach((c, i) => note(miss.past, `${s} ${FINGERS[Math.floor(i / 3)]}${(i % 3) + 1}`, (Math.abs(c - pose.fingers[k][i]) * 180) / Math.PI));
    note(miss.past, `${s} thumb round`, (Math.abs(free[k].round - pose.thumbRound[k]) * 180) / Math.PI);
  });
  pose.fingers.forEach((hand, k) => {
    hand.forEach((c, i) => { curls.most[k][i] = Math.max(curls.most[k][i], c); curls.least[k][i] = Math.min(curls.least[k][i], c); });
    curls.round[k] = [Math.min(curls.round[k][0], pose.thumbRound[k]), Math.max(curls.round[k][1], pose.thumbRound[k])];
  });
  const compare = (into, lost) => {
    const [now, nowTurn] = [tips(), turns()];
    SIDES.forEach((s, k) => FINGERS.forEach((f, i) => {
      const d = Math.max(...[0, 1].map((n) => (was[k][i][n] ? was[k][i][n].distanceTo(now[k][i][n]) * 100 : 0)));
      note(into, `${s} ${f}`, d);
      if (lost) {
        [0, 1, 2].forEach((j) => note(miss.lost, `${s} ${f}${j + 1}`, (wasTurn[k][i][j].angleTo(nowTurn[k][i][j]) * 180) / Math.PI));
        if (d > (worstAt[`${s} ${f}`]?.cm ?? 0)) worstAt[`${s} ${f}`] = { cm: +d.toFixed(2), t: +t.toFixed(1) };
      }
    }));
  };
  rig.solve(pose);
  compare(miss.read, true);
  // With no range kept.
  const wide = rig.readPose();
  wide.fingers = [free[0].curled, free[1].curled];
  wide.thumbRound = [free[0].round, free[1].round];
  set(t);
  rig.solve(wide);
  compare(miss.free, false);
  // As before: the standing pose's fingers.
  const before = rig.readPose();
  before.fingers = [[...rig.standing.fingers[0]], [...rig.standing.fingers[1]]];
  before.thumbRound = [...rig.standing.thumbRound];
  set(t);
  rig.solve(before);
  compare(miss.standing, false);
}
const said = (into, digits = 2) => {
  const out = {};
  for (const [k, v] of Object.entries(into)) {
    const s = [...v].sort((a, b) => a - b);
    out[k] = `worst ${s[s.length - 1].toFixed(digits)}, middle ${s[Math.floor(s.length / 2)].toFixed(digits)}`;
  }
  return out;
};
const all = (into) => Math.max(...Object.values(into).flat());
return {
  clip: `${clip.name} ${clip.duration.toFixed(2)} s, ${frames} frames, ${fingerTracks} finger tracks`,
  done: all(miss.read) < 1 ? `yes: worst ${all(miss.read).toFixed(2)} cm (standing fingers: ${all(miss.standing).toFixed(2)} cm)` : `NO: worst ${all(miss.read).toFixed(2)} cm (standing fingers: ${all(miss.standing).toFixed(2)} cm)`,
  'tips, fingers as read (cm)': said(miss.read),
  'tips, standing fingers (cm)': said(miss.standing),
  'tips, no range (cm)': said(miss.free),
  'past the range (degrees)': Object.fromEntries(Object.entries(said(miss.past, 1)).filter(([, v]) => !v.startsWith('worst 0.0'))),
  'worst at': worstAt,
  'turn the curls cannot say (degrees)': said(miss.lost, 1),
  curls: { left: curls.least[0].map((l, i) => `${l.toFixed(2)}..${curls.most[0][i].toFixed(2)}`).join(' '), right: curls.least[1].map((l, i) => `${l.toFixed(2)}..${curls.most[1][i].toFixed(2)}`).join(' '), round: curls.round.map((r) => r.map((x) => +x.toFixed(2))) },
};
