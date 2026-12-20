// The baked walk and run alone, on the stage, measured as the game's are (gait-fidelity.js): set side by side, the two
// show what the game's own layers change. npm run play -- "?stage" run=scripts/runs/gait-baked.js
// How a gait moves, measured on the bones the same way wherever they are (the game, the stage): ranges over a
// stretch of strides of what makes a walk look like a person's. `bone(name)` gives a bone, `yaw` which way he faces.
const gaitMeasure = (bone, yaw, frames, step) => {
  const V = (o) => o.getWorldPosition(new (o.position.constructor)());
  const fwd = { x: Math.sin(yaw()), z: Math.cos(yaw()) };
  const along = (v) => v.x * fwd.x + v.z * fwd.z;
  const across = (v) => v.x * fwd.z - v.z * fwd.x;
  const deg = (r) => (r * 180) / Math.PI;
  const rows = {};
  const note = (k, v) => ((rows[k] ??= []).push(v));
  for (let i = 0; i < frames; i++) {
    step();
    const at = (n) => V(bone(n));
    const hips = at('Hips'), neck = at('Neck');
    note('hips up-down (cm)', hips.y * 100);
    note('hips side to side (cm)', across(hips) * 100);
    const lh = at('LeftUpLeg'), rh = at('RightUpLeg');
    note('pelvis turn (deg)', deg(Math.atan2(along({ x: lh.x - rh.x, z: lh.z - rh.z }), Math.abs(across({ x: lh.x - rh.x, z: lh.z - rh.z })))));
    const ls = at('LeftArm'), rs = at('RightArm');
    note('shoulders turn (deg)', deg(Math.atan2(along({ x: ls.x - rs.x, z: ls.z - rs.z }), Math.abs(across({ x: ls.x - rs.x, z: ls.z - rs.z })))));
    const t = { x: neck.x - hips.x, z: neck.z - hips.z };
    note('trunk lean (deg)', deg(Math.atan2(along(t), neck.y - hips.y)));
    for (const s of ['Left', 'Right']) {
      const hip = at(`${s}UpLeg`), knee = at(`${s}Leg`), ankle = at(`${s}Foot`), toe = at(`${s}ToeBase`);
      const a = { x: knee.x - hip.x, y: knee.y - hip.y, z: knee.z - hip.z }, b = { x: ankle.x - knee.x, y: ankle.y - knee.y, z: ankle.z - knee.z };
      note(`${s} thigh swing (deg)`, deg(Math.atan2(along(a), -a.y)));
      const dot = a.x * b.x + a.y * b.y + a.z * b.z, la = Math.hypot(a.x, a.y, a.z), lb = Math.hypot(b.x, b.y, b.z);
      note(`${s} knee bend (deg)`, deg(Math.acos(Math.min(1, dot / (la * lb)))));
      const f = { x: toe.x - ankle.x, y: toe.y - ankle.y, z: toe.z - ankle.z };
      note(`${s} foot pitch (deg)`, deg(Math.atan2(-f.y, Math.hypot(along(f), across(f)))));
      note(`${s} foot ahead (cm)`, along({ x: ankle.x - hips.x, z: ankle.z - hips.z }) * 100);
      const sh = at(`${s}Arm`), hand = at(`${s}Hand`);
      note(`${s} hand swing (cm)`, along({ x: hand.x - sh.x, z: hand.z - sh.z }) * 100);
      const el = at(`${s}ForeArm`);
      const u = { x: el.x - sh.x, y: el.y - sh.y, z: el.z - sh.z }, w = { x: hand.x - el.x, y: hand.y - el.y, z: hand.z - el.z };
      note(`${s} elbow bend (deg)`, deg(Math.acos(Math.min(1, (u.x * w.x + u.y * w.y + u.z * w.z) / (Math.hypot(u.x, u.y, u.z) * Math.hypot(w.x, w.y, w.z))))));
    }
  }
  const out = {};
  for (const [k, v] of Object.entries(rows)) {
    const lo = Math.min(...v), hi = Math.max(...v);
    out[k] = /lean|bend/.test(k) ? `${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(0)} (${lo.toFixed(0)} to ${hi.toFixed(0)})` : `range ${(hi - lo).toFixed(1)}`;
  }
  return out;
};

for (let i = 0; i < 200 && !window.__STAGE__; i++) await new Promise((r) => setTimeout(r, 100));
const S = window.__STAGE__;
const out = {};
// (`&moves=genshin walk,genshin run` measures other moves in their place.)
for (const name of (new URLSearchParams(location.search).get('moves') ?? 'walk,run').split(',')) {
  await S.poseMove(name, 0);
  let t = 0;
  out[name] = gaitMeasure(S.bone, () => 0, 120, () => S.poseNow(name, (t += 1 / 60)));
}
return out;
