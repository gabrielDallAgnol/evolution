// A fit must depend only on its arguments: the same __POSE__.warp(..., onlyFit) twice in a row, and once more after
// a different fit, must give the same note and score to the last digit.
//   npm run play -- "?pose&body=hero_base" run=scripts/runs/fit-twice.js
// `&reset=way,stand,things,letgo,arm` tries a suspect (what is put back before every fit); `&others=0.9,0.05` the fits in between.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const rig = P.rig;
const q = new URLSearchParams(location.search);
const body = q.get('body') ?? 'hero_base';
const file = q.get('file') ?? 'lift_light';
const k = 1;
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const gltf = await createGlbLoader().parseAsync(await (await fetch(`/evolution-3d/mixamo/${body}/${file}.glb`)).arrayBuffer(), '');
const clip = gltf.animations[0];
const to = Math.min(clip.duration, +(q.get('to') ?? 3.2));
const fps = 30;
const turns = clip.tracks.filter((t) => t.name.endsWith('.quaternion'));
const place = clip.tracks.find((t) => /Hips\.position$/.test(t.name));
const bones = turns.map((t) => t.name.split('.')[0]);
const ip = [place, ...turns].map((t) => t.createInterpolant());
const frames = [];
for (let n = 0; n * (1 / fps) <= to + 1e-6; n++) frames.push(ip.flatMap((i) => [...i.evaluate(n / fps)].map((v) => +v.toFixed(5))));
const rec = { bones, frames, duration: (frames.length - 1) / fps, cap: 0.7 };
const skeleton = rig.mesh.skeleton.bones;
const slot = bones.map((n) => skeleton.find((b) => b.name === n));
const hips = skeleton.find((b) => /Hips$/.test(b.name));
const tKey = +(q.get('t') ?? 1.5);
const setBones = (n) => {
  const f = frames[n];
  // As warp's own read does (PoseRig.putFrame); `&asbefore` leaves the last solve's shoulders, to see the leak in the read.
  if (!q.has('asbefore')) return rig.putFrame(bones, f);
  hips.position.set(f[0], f[1], f[2]);
  slot.forEach((b, i) => b && b.quaternion.fromArray(f, 3 + i * 4));
  rig.root.updateMatrixWorld(true);
};
// The recording read as a pose, as warp's `recorded` reads it, said as text: to tell a read that differs from a search that does.
const readAt = (n) => (setBones(n), JSON.stringify(rig.readPose()));
const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return (h >>> 0).toString(16); };
const diff = (a, b) => {
  const [x, y] = [JSON.parse(a), JSON.parse(b)];
  return Object.keys(x).filter((f) => JSON.stringify(x[f]) !== JSON.stringify(y[f])).map((f) => `${f}: ${JSON.stringify(x[f])} -> ${JSON.stringify(y[f])}`);
};
const nKey = Math.round(tKey * fps);
setBones(nKey);
rig.wayFromBones();
const there = rig.palm(k).at.clone();
const resets = (q.get('reset') ?? '').split(',').filter(Boolean);
const before = () => {
  if (resets.includes('stand')) P.preset('stand');
  if (resets.includes('letgo')) P.letGo();
  if (resets.includes('things')) rig.things = [];
  if (resets.includes('way')) for (const limb of [...rig.legs, ...rig.arms]) limb.way.set(0, 0, 1);
  if (resets.includes('arm')) for (const { bone, p } of rig.bind) bone.position.copy(p);
};
// How far each upper arm's bone is from its bind place: a solve brings a shoulder forward for a long reach, and only a solve puts it back.
const armOff = () => ['LeftArm', 'RightArm'].map((n) => { const b = rig.bind.find((x) => x.bone === rig.bone(n)); return `${n} ${(b.bone.position.distanceTo(b.p) * 100).toFixed(2)} cm`; }).join(', ');
const others = (q.get('others') ?? '0.9').split(',').map(Number);
const out = { at: `t ${tKey} s, palm x ${there.x.toFixed(3)} z ${there.z.toFixed(3)}`, straight: [], reads: [], fits: [] };
// How straight each limb is at the key: the joint's distance from the line between the limb's ends (under 4 mm, wayFromBones keeps the last way).
setBones(nKey);
for (const [name, limb] of [['left leg', rig.legs[0]], ['right leg', rig.legs[1]], ['left arm', rig.arms[0]], ['right arm', rig.arms[1]]]) {
  const [a, b, c] = [limb.a, limb.b, limb.c].map((o) => o.getWorldPosition(new o.position.constructor()));
  const line = c.clone().sub(a).normalize();
  const o = b.clone().sub(a);
  o.addScaledVector(line, -o.dot(line));
  out.straight.push(`${name} ${(o.length() * 1000).toFixed(1)} mm`);
}
out.unnamed = skeleton.filter((b) => !bones.includes(b.name)).map((b) => b.name).join(' ') || 'none: every bone of the skeleton is in the recording';
out.armOff = [];
const fit = (label, h) => {
  out.armOff.push(`before ${label}: ${armOff()}`);
  before();
  const read = readAt(nKey);
  before();
  const f = P.warp('a', rec, [{ t: tKey, palms: [[k, [there.x, h, there.z]]] }], fps, true);
  out.reads.push({ label, hash: hash(read), read });
  out.fits.push(`${label}: ${f.fits[0]} | score ${f.score[0]}`);
};
fit('first', 0.3);
fit('again', 0.3);
for (const h of others) fit(`other ${h}`, h);
fit('after others', 0.3);
const same = (i, j) => out.fits[i].split(': ').slice(1).join(': ') === out.fits[j].split(': ').slice(1).join(': ');
const last = out.fits.length - 1;
out.same = `first=again ${same(0, 1)}, first=after others ${same(0, last)}`;
out.readDiffs = { again: diff(out.reads[0].read, out.reads[1].read), afterOthers: diff(out.reads[0].read, out.reads[last].read) };
out.reads = out.reads.map((r) => `${r.label} ${r.hash}`);
return JSON.stringify(out, null, 1);
