// The log taken in the game, measured (docs/hero-moves.md, the log in the game): how far each palm is from its end of
// the log when it is taken, how far the log jumps then, and how deep his skin (hands, and the rest of him) is in the
// log while he lifts and carries it. npm run play -- "?trials" run=scripts/runs/log-contact.js
const V = (x = 0, y = 0, z = 0) => new (g.camera.position.constructor)(x, y, z);
const log = g.level.usables.find((u) => u.label === 'log');
const obj = log.object;
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
let mesh = null;
g.heroModel.traverse((o) => { if (!mesh && o.isSkinnedMesh && o.visible) mesh = o; });
const names = mesh.skeleton.bones.map((b) => b.name.replace(/^mixamorig:?/, ''));
const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, pos = mesh.geometry.attributes.position;
const owner = [];
for (let i = 0; i < pos.count; i++) { let b = 0, m = -1; for (let c = 0; c < 4; c++) if (sw.getComponent(i, c) > m) [m, b] = [sw.getComponent(i, c), si.getComponent(i, c)]; owner.push(names[b]); }
const palm = (s) => bone(`${s}Hand`).getWorldPosition(V()).lerp(bone(`${s}HandMiddle1`).getWorldPosition(V()), 0.6);
// The log as it is: its half length and radius from its own shape along its long axis (x).
let [lo, hi, R] = [Infinity, -Infinity, 0];
obj.updateWorldMatrix(true, true);
const inv = obj.matrixWorld.clone().invert();
obj.traverse((m) => { if (!m.isMesh) return; m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld).applyMatrix4(inv); lo = Math.min(lo, b.min.x); hi = Math.max(hi, b.max.x); R = Math.max(R, (b.max.z - b.min.z) / 2); });
const HALF = (hi - lo) / 2;
const MID = (hi + lo) / 2;
let [ylo, yhi, zlo, zhi] = [Infinity, -Infinity, Infinity, -Infinity];
obj.traverse((m) => { if (!m.isMesh) return; const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld).applyMatrix4(inv); ylo = Math.min(ylo, b.min.y); yhi = Math.max(yhi, b.max.y); zlo = Math.min(zlo, b.min.z); zhi = Math.max(zhi, b.max.z); });
const ends = () => {
  obj.updateWorldMatrix(true, false);
  const c = obj.getWorldPosition(V());
  const ax = V(1, 0, 0).transformDirection(obj.matrixWorld);
  return { c, ax };
};
/** How deep the skin is in the log: the hands', and the rest of him. */
const inLog = () => {
  const { c, ax } = ends();
  let hands = 0, body = 0, where = '';
  const v = V();
  for (let i = 0; i < pos.count; i += 2) {
    v.fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld);
    // In the log's own frame: the middle of its length and of its round part (the round part only: not a stub on it).
    const l = v.clone().applyMatrix4(obj.matrixWorld.clone().invert());
    if (Math.abs(l.x - MID) > HALF) continue;
    // How deep: to the nearer of its round side and its end face.
    const depth = Math.min(R - Math.hypot(l.y, l.z - (zhi + zlo) / 2), HALF - Math.abs(l.x - MID));
    if (depth <= 0) continue;
    if (/Hand/.test(owner[i])) hands = Math.max(hands, depth);
    else if (depth > body) [body, where] = [depth, owner[i]];
  }
  return { hands: +(hands * 100).toFixed(1), body: +(body * 100).toFixed(1), where };
};
g.teleport(log.x - 0.25, 0, log.z - 1.5); go(0.4);
window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' })); go(0.03);
window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' }));
const out = { log: `${(HALF * 200).toFixed(0)} cm long, ${(R * 200).toFixed(0)} across`, beforeTaking: [], takenAt: null, jumpCm: 0, inLog: [] };
let wasCarried = false, last = ends().c;
// (And how far a hand jumps in one frame, from the press to well after he stands with it: 59 cm once, as the lift ended.)
const hands = ['Left', 'Right'].map((s) => bone(`${s}Hand`)); let [h1, h2] = [null, null]; out.handJolt = 'none past 6 cm'; let most = 6;
for (let f = 0; f < 60 * 7; f++) {
  go(1 / 60);
  const e = ends();
  const h = hands.map((b) => b.getWorldPosition(V()));
  if (h2) h.forEach((p, i) => { const j = p.clone().add(h2[i]).addScaledVector(h1[i], -2).length() * 50; if (j > most) { most = j; out.handJolt = `${j.toFixed(0)} cm at ${(f / 60).toFixed(2)} s`; } });
  [h2, h1] = [h1, h];
  const carried = !!g.task && log.taken;
  const off = window.__PALMS_OFF__(obj) * 100;
  if (!wasCarried) out.beforeTaking.push(`${(f / 60).toFixed(2)} s: the further palm ${off.toFixed(1)} cm from its end face`);
  if (log.taken && !wasCarried) { out.takenAt = `${(f / 60).toFixed(2)} s, the further palm ${off.toFixed(1)} cm from its end face`; out.jumpCm = +(e.c.distanceTo(last) * 100).toFixed(1); }
  if (f % 10 === 0 && (log.taken || out.beforeTaking.length > 60)) out.inLog.push(`${(f / 60).toFixed(2)} s${log.taken ? '' : ' (not taken)'}: ${JSON.stringify(inLog())}`);
  wasCarried = log.taken; last = e.c;
}
out.beforeTaking = out.beforeTaking.filter((_, i, a) => i > a.length - 6);
return out;
