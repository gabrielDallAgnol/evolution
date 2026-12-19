// Try a stride's numbers in the pose lab: for each, its rules (bake) and how it moves (the gait measure). Set
// window.GAIT ('walk' or 'run') and window.TRIES (a list of changes) in a file run before this one.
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

for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const W = P.gaits[window.GAIT ?? 'walk'], base = { ...W };
const num = (s) => { const m = /range ([\d.]+)/.exec(s); if (m) return +m[1]; const n = /^(-?\d+) \((-?\d+) to (-?\d+)\)/.exec(s); return n ? [+n[1], +n[2], +n[3]] : s; };
const out = [];
for (const change of window.TRIES) {
  Object.assign(W, base, change);
  const c = P.bake(window.GAIT ?? 'walk').check;
  let t = 0;
  const g = gaitMeasure((n) => P.rig.bone(n), () => 0, 60, () => { P.showAt(window.GAIT ?? 'walk', (t += W.period / 60)); });
  const knee = num(g['Left knee bend (deg)']);
  out.push(`${JSON.stringify(change)}\n   rules: broke ${c.brokeIn}, most ${Math.round(c.mostStress * 100)}% (${c.mostAt}) | bob ${num(g['hips up-down (cm)'])} cm, knee ${knee[1]}-${knee[2]}, thigh ${num(g['Left thigh swing (deg)'])}, pelvis ${num(g['pelvis turn (deg)'])}, shoulders ${num(g['shoulders turn (deg)'])}, hand ${num(g['Left hand swing (cm)'])} cm, foot pitch ${num(g['Left foot pitch (deg)'])}`);
}
return out.join('\n');
