// npm run play -- "?trials" run=scripts/motion/try-clip.js   with window.tryClip = { id: '115_06', from, to }
// Converts a CMU motion onto the hero, plays it, films it from the side (scratch/shots/clip_sheet.jpg), and prints
// the hands' height and the feet over time.
const { retargetBvh, retargetFbx } = await import('/src/game/hero/clipRetarget.ts');
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const q = new URLSearchParams(location.search);
const want = window.tryClip ?? { id: q.get('clip') ?? '115_06', from: q.has('from') ? +q.get('from') : undefined, to: q.has('to') ? +q.get('to') : undefined };
const gltf = await createGlbLoader().loadAsync('/assets/hero/hero_master.glb');
// A CMU number (69_75) or a Mixamo download's name in evolution-3d/mixamo/try (lift_heavy).
const clip = /^\d+_\d+$/.test(want.id)
  ? retargetBvh(await (await fetch(`/evolution-3d/cmu/data/${want.id.split('_')[0].padStart(3, '0')}/${want.id}.bvh`)).text(), gltf.scene, { name: `cmu_${want.id}`, from: want.from, to: want.to, fps: 30 })
  : retargetFbx(await (await fetch(`/evolution-3d/mixamo/try/${want.id}.fbx`)).arrayBuffer(), gltf.scene, { name: `mx_${want.id}`, from: want.from, to: want.to, fps: 30 });
g.animator.addClip(clip);
g.teleport(g.level.spawn.x + 28, 0, -1.5); go(0.5);
g.animator.perform(clip.name);
const V = g.camera.position.constructor;
const rows = [];
const a = g.animator;
let f = 0;
const every = Math.max(1, Math.round(clip.duration * 60 / 18));
while (a.performing !== null && f < 60 * 30) {
  go(1 / 60);
  if (f % every === 0) {
    const b = g.body;
    window.view = q.has('front') ? [b.x + 1.6, 0.9, b.z + 1.9, b.x, 0.5, b.z] : [b.x + 2.4, 1.2, b.z + 1.2, b.x, 0.8, b.z];
    await shot(`clip${String(f).padStart(4, '0')}`);
    window.view = null;
    const r = a.handBone('right').getWorldPosition(new V()), l = a.handBone('left').getWorldPosition(new V());
    rows.push(`${(f / 60).toFixed(1)}s hands ${(l.y - b.y).toFixed(2)} ${(r.y - b.y).toFixed(2)}`);
  }
  f++;
}
await sheet('clip', 6, 0.8);
await (async () => {})();
return { clip: clip.name, seconds: +clip.duration.toFixed(2), rows };
