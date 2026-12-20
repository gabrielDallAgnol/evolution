// npm run play -- "?pose&body=hero_base" run=scripts/runs/strike-size.js
// How big each recorded axe attack is: the hand's path, the wind-up, the hips' drop and travel, the chest's turn.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const THREE = await import('/node_modules/.vite/deps/three.js');
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const anims = (await createGlbLoader().parseAsync(await (await fetch('/evolution-3d/mixamo/hero_base/axe_pack.glb')).arrayBuffer(), '')).animations;
const rig = P.rig;
const bone = (n) => rig.bones.get(n);
const out = {};
const cuts = { 'now 1': ['standing_melee_combo_attack_ver_2', 0.492, 1.7], 'now 2': ['standing_melee_combo_attack_ver_2', 1.229, 2.59], 'now 3': ['standing_melee_combo_attack_ver_2', 2.154, 3.45] };
for (const a of anims) if (/attack/.test(a.name) && !/kick|run_jump/.test(a.name)) cuts[a.name] = [a.name, 0, a.duration];
for (const [label, [name, from, to]] of Object.entries(cuts)) {
  const clip = anims.find((a) => a.name === name);
  const turns = clip.tracks.filter((t) => t.name.endsWith('.quaternion'));
  const names = turns.map((t) => t.name.split('.')[0]);
  const ip = [clip.tracks.find((t) => /Hips\.position$/.test(t.name)), ...turns].map((t) => t.createInterpolant());
  const rows = [];
  for (let t = from; t <= to + 1e-6; t += 1 / 30) {
    rig.putFrame(names, ip.flatMap((i) => [...i.evaluate(t)]));
    const v = (n) => bone(n).getWorldPosition(new THREE.Vector3());
    const hips = v('Hips'), head = v('Head'), hand = v('RightHand');
    const chest = new THREE.Vector3(1, 0, 0).applyQuaternion(bone('Spine2').getWorldQuaternion(new THREE.Quaternion()));
    rows.push({ t, hips, head, hand, yaw: Math.atan2(chest.z, chest.x) * 57.3 });
  }
  const r0 = rows[0];
  const max = (f) => Math.max(...rows.map(f)), min = (f) => Math.min(...rows.map(f));
  let path = 0, peak = 0;
  for (let i = 1; i < rows.length; i++) { const d = rows[i].hand.distanceTo(rows[i - 1].hand); path += d; peak = Math.max(peak, d * 30); }
  out[label] = `${(to - from).toFixed(2)} s | hand path ${(path * 100).toFixed(0)} cm, top speed ${peak.toFixed(1)} m/s, highest ${((max((r) => r.hand.y - r.head.y)) * 100).toFixed(0)} cm over head | hips drop ${((r0.hips.y - min((r) => r.hips.y)) * 100).toFixed(0)} cm, travel ${((max((r) => Math.hypot(r.hips.x - r0.hips.x, r.hips.z - r0.hips.z))) * 100).toFixed(0)} cm | chest turn ${(max((r) => r.yaw) - min((r) => r.yaw)).toFixed(0)}°`;
}
return out;
