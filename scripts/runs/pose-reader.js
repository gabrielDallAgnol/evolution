// How near the pose lab can say a recording's poses: each frame of a clip is set on the bones, read as a lab pose
// (PoseRig.readPose), solved back, and the body compared with the recording (docs/mixamo-keys.md).
//   npm run play -- "?pose&body=hero_base&file=lift_heavy" run=scripts/runs/pose-reader.js
// `file` is in evolution-3d/mixamo/<body>/ (or `gait=run`, `gait=walk` for the body's own walk and run); `clip=`
// picks one of its clips. Prints the worst and typical miss of each bone's turn (degrees) and the hands' and feet's
// places (cm), over every frame, at 10 a second.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const rig = P.rig;
const q = new URLSearchParams(location.search);
const body = q.get('body') ?? 'hero_base';
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const url = q.has('gait') ? `/assets/hero/clips/${body}.glb` : `/evolution-3d/mixamo/${body}/${q.get('file')}.glb`;
const gltf = await createGlbLoader().parseAsync(await (await fetch(url)).arrayBuffer(), '');
const clip = gltf.animations.find((a) => a.name === (q.get('clip') ?? q.get('gait'))) ?? gltf.animations[0];
const skeleton = rig.mesh.skeleton.bones;
const byName = (n) => skeleton.find((b) => b.name === n || b.name.replace(/^mixamorig:?/, '') === n.replace(/^mixamorig:?/, ''));
const tracks = clip.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name.endsWith('Hips.position'));
const bound = tracks.map((t) => [byName(t.name.split('.')[0]), t.name.endsWith('.position'), t.createInterpolant()]);
// The hips' place in the recording is on the body's rest: keep the rig's ground under it as bakeFrom does.
const set = (t) => {
  rig.solve(rig.standing); // (every bone back where it stands: the solve before moved the shoulders, and this frame would be read with them there)
  for (const [bone, isPos, f] of bound) {
    if (!bone) continue;
    const v = f.evaluate(t);
    if (isPos) bone.position.set(v[0], v[1], v[2]);
    else bone.quaternion.set(v[0], v[1], v[2], v[3]);
  }
  rig.root.updateMatrixWorld(true);
};
const SKIP = /Shoulder|Hand(Thumb|Index|Middle|Ring|Pinky)|ToeBase_End|HeadTop|_end/;
const watched = skeleton.filter((b) => !SKIP.test(b.name));
const ends = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'Head'];
const V = (b) => b.getWorldPosition(new b.position.constructor());
// A bone's line: from it to its first child bone. Its miss is how far the limb points elsewhere, its roll left out.
const child = (b) => b.children.find((c) => c.isBone);
const take = () => ({
  line: watched.map((b) => (child(b) ? V(child(b)).sub(V(b)).normalize() : null)),
  turn: watched.map((b) => b.getWorldQuaternion(new b.quaternion.constructor())),
  at: ends.map((n) => { const b = byName(n); return b.getWorldPosition(new b.position.constructor()); }),
});
const miss = {};
const note = (k, v) => ((miss[k] ??= []).push(v));
let worstFrame = { t: 0, deg: 0, bone: '' };
const bad = [];
for (let t = 0; t <= clip.duration + 1e-6; t += 0.1) {
  set(t);
  const was = take();
  const pose = rig.readPose();
  rig.solve(pose);
  const now = take();
  watched.forEach((b, i) => {
    const d = (was.turn[i].angleTo(now.turn[i]) * 180) / Math.PI;
    note(b.name.replace(/^mixamorig:?/, ''), d);
    if (was.line[i]) note(`${b.name.replace(/^mixamorig:?/, '')} line`, (was.line[i].angleTo(now.line[i]) * 180) / Math.PI);
    if (d > worstFrame.deg) worstFrame = { t: +t.toFixed(1), deg: +d.toFixed(1), bone: b.name };
  });
  const lineOf = (n) => { const i = watched.findIndex((b) => b.name.endsWith(n)); return was.line[i] ? (was.line[i].angleTo(now.line[i]) * 180) / Math.PI : 0; };
  const worst = Math.max(...['Hips', 'Spine', 'Spine2', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'].map(lineOf));
  if (worst > 12) bad.push(`${t.toFixed(1)}s ${worst.toFixed(0)}° lean ${(pose.lean * 57.3).toFixed(0)} curl ${(pose.curl * 57.3).toFixed(0)} side ${(pose.side * 57.3).toFixed(0)} twist ${(pose.twist * 57.3).toFixed(0)} yaw ${(pose.yaw * 57.3).toFixed(0)} nod ${(pose.nod * 57.3).toFixed(0)}`);
  ends.forEach((n, i) => note(`${n} place (cm)`, was.at[i].distanceTo(now.at[i]) * 100));
}
const out = {};
for (const [k, v] of Object.entries(miss)) {
  const s = [...v].sort((a, b) => a - b);
  out[k] = `worst ${s[s.length - 1].toFixed(1)}, middle ${s[Math.floor(s.length / 2)].toFixed(1)}`;
}
return { bad: bad.slice(0, 30), badCount: `${bad.length} frames with a line 12° off`, clip: `${clip.name} ${clip.duration.toFixed(2)} s`, worstFrame, misses: out };
