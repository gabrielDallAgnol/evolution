// The hero's walk and run as the game plays them, measured (docs/hero-moves.md, the gait comparison).
// How a gait moves, measured on the bones the same way wherever they are (the game, the stage): ranges over a
// stretch of strides of what makes a walk look like a person's. `bone(name)` gives a bone, `yaw` which way he faces.
const gaitMeasure = (bone, yaw, frames, step) => {
  const V = (o) => o.getWorldPosition(new (o.position.constructor)());
  // (Which way he goes is read again each frame: read once, a run that curved was measured across itself.)
  const fwd = { x: 0, z: 1 };
  const along = (v) => v.x * fwd.x + v.z * fwd.z;
  const across = (v) => v.x * fwd.z - v.z * fwd.x;
  const deg = (r) => (r * 180) / Math.PI;
  const rows = {};
  const note = (k, v) => ((rows[k] ??= []).push(v));
  for (let i = 0; i < frames; i++) {
    step();
    { const y = yaw(); fwd.x = Math.sin(y); fwd.z = Math.cos(y); }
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

// In the game: he walks, then runs, straight on, and each is measured over two seconds of strides.
// npm run play -- run=scripts/runs/gait-fidelity.js
const bone = (n) => { let found = null; g.heroModel.traverse((o) => { if (!found && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) found = o; }); return found; };
const yaw = () => Math.atan2(g.body.vx, g.body.vz);
const out = {};
for (const [name, keys] of [['walk', ['KeyW']], ['run', ['KeyW', 'ShiftLeft']]]) {
  for (const k of keys) window.dispatchEvent(new KeyboardEvent('keydown', { code: k, key: k }));
  go(1.5);
  out[name] = gaitMeasure(bone, yaw, 120, () => go(1 / 60));
  for (const k of keys) window.dispatchEvent(new KeyboardEvent('keyup', { code: k, key: k }));
  go(1.5);
}
return out;
