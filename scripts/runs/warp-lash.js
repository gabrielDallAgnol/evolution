// Building by hand, the first try (docs/building-moves.md): lashing a joint with cord, kneeling. Mixamo's kneeling work
// (farming pack, "kneeling idle": a real body kneeling, hands busy) bent by exact warp keys so that both hands are on
// the joint, the right winding round it and the left holding: the hands where the work is to the centimetre, the body
// the recording's.  npm run play -- "?pose&body=hero_base" run=scripts/runs/warp-lash.js   (`&save=1`, `&at=0,0.25,0.35`)
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const rig = P.rig;
const q = new URLSearchParams(location.search);
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const fps = 30;
const clip = (await createGlbLoader().parseAsync(await (await fetch('/evolution-3d/mixamo/hero_base/farming_pack.glb')).arrayBuffer(), '')).animations.find((c) => c.name === 'kneeling_idle');
const turns = clip.tracks.filter((t) => t.name.endsWith('.quaternion'));
const ip = [clip.tracks.find((t) => /Hips\.position$/.test(t.name)), ...turns].map((t) => t.createInterpolant());
const frames = [];
for (let n = 0; n / fps <= clip.duration + 1e-6; n++) frames.push(ip.flatMap((i) => [...i.evaluate(n / fps)].map((v) => +v.toFixed(5))));
const rec = { bones: turns.map((t) => t.name.split('.')[0]), frames, duration: (frames.length - 1) / fps, cap: 0.8 };
// Where the joint is, from where he kneels: ahead of his knees.
rig.putFrame(rec.bones, frames[0]);
const knees = rig.at('LeftLeg').add(rig.at('RightLeg')).multiplyScalar(0.5);
const [ax, ay, az] = (q.get('at') ?? '0,0.25,0.3').split(',').map(Number);
const joint = [knees.x + ax, ay, knees.z + az];
// The right hand goes round the joint (a turn every 0.8 s, 4 cm out), the left holds it from the other side.
const keys = [];
for (let t = 0; t <= rec.duration + 1e-6; t += 0.2) {
  const a = (t / 0.8) * Math.PI * 2;
  keys.push({ t: Math.min(rec.duration, t), exact: { palmDown: true }, palms: [[0, [joint[0] + 0.06, joint[1] + 0.01, joint[2] - 0.02]], [1, [joint[0] - 0.05 + 0.04 * Math.cos(a), joint[1] + 0.04 * Math.sin(a) + 0.02, joint[2] + 0.03 * Math.cos(a)]]] });
}
const b = P.warp('lash a joint kneeling', rec, keys, fps);
const c = b.check;
const at = (t) => { P.showAt('lash a joint kneeling', t); return [0, 1].map((k) => rig.palm(k).at.distanceTo({ x: keys[Math.round(t / 0.2)].palms[k][1][0], y: keys[Math.round(t / 0.2)].palms[k][1][1], z: keys[Math.round(t / 0.2)].palms[k][1][2] }) * 100); };
const off = [0.4, 1.2, 2.0, 2.8].map((t) => at(t).map((v) => v.toFixed(1)).join('/'));
if (q.get('save') === '1') {
  const dir = 'public/assets/hero/moves/hero_base';
  const index = await (await fetch('/assets/hero/moves/hero_base/index.json', { cache: 'no-store' })).json();
  const { fits, score, cleared, ...move } = b;
  index['lash a joint kneeling'] = { file: 'lash_a_joint_kneeling.json', duration: +b.duration.toFixed(3), loop: false, speed: 0, cap: 0.8, framesBroken: c.brokeIn, frames: c.frames, mostStress: c.mostStress, mostAt: c.mostAt, skinCm: c.skinCm, thingCm: c.thingCm, thingIn: c.thingIn, rules: c.byRule, source: 'Mixamo farming_pack/kneeling_idle, warped: hands on a joint' };
  saves[`${dir}/lash_a_joint_kneeling.json`] = JSON.stringify(move);
  saves[`${dir}/index.json`] = JSON.stringify(index, null, 1);
}
return { joint: joint.map((v) => (v * 100).toFixed(0)), palmsOffAt: off, broken: `${c.brokeIn}/${c.frames} ${JSON.stringify(c.byRule)}`, most: `${Math.round(c.mostStress * 100)}% ${c.mostAt}`, skin: c.skinCm };
