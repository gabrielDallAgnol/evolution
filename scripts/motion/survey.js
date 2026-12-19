// npm run play -- "?trials" run=scripts/motion/survey.js   with window.survey = ['69_70', '80_08', ...]
// For each CMU motion: how long it is, and the height of the lower hand and of the hips over time, as lines of
// characters (one per 0.25 s), with the moments the hands are lowest. For finding which seconds of a long
// recording hold the movement wanted, before converting just that part.
const { retargetBvh, retargetFbx, sampleClip } = await import('/src/game/hero/clipRetarget.ts');
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const gltf = await createGlbLoader().loadAsync('/assets/hero/hero_master.glb');
const marks = ' ▁▂▃▄▅▆▇█';
const out = [];
for (const id of window.survey ?? (new URLSearchParams(location.search).get('survey') ?? '69_70').split(',')) {
  // A CMU number (69_75) or a Mixamo download's name in evolution-3d/mixamo/try (lift_heavy).
  const clip = /^\d+_\d+$/.test(id)
    ? retargetBvh(await (await fetch(`/evolution-3d/cmu/data/${id.split('_')[0].padStart(3, '0')}/${id}.bvh`)).text(), gltf.scene, { name: id, fps: 4 })
    : retargetFbx(await (await fetch(`/evolution-3d/mixamo/try/${id}.fbx`)).arrayBuffer(), gltf.scene, { name: id, fps: 4 });
  const samples = sampleClip(clip, gltf.scene, 0.25);
  const hand = samples.map((x) => x.hand), hips = samples.map((x) => x.hips.y), reach = samples.map((x) => x.reach);
  const lh = samples.map((x) => x.left.y), rh = samples.map((x) => x.right.y);
  const line = (v, top) => v.map((x) => marks[Math.max(0, Math.min(8, Math.round((x / top) * 8)))]).join('');
  const lows = hand.map((v, i) => [v, i * 0.25]).filter(([v], i) => i > 0 && i < hand.length - 1 && v <= hand[i - 1] && v <= hand[i + 1] && v < 0.6).map(([v, t]) => `${t}s ${v.toFixed(2)}m`);
  out.push(`${id} ${clip.duration.toFixed(1)}s`, `  left  |${line(lh, 1.8)}|`, `  right |${line(rh, 1.8)}|`, `  hips  |${line(hips, 1.0)}|`, `  reach |${line(reach, 0.8)}|`, `  hands lowest: ${lows.join(', ') || 'none under 0.6 m'}`);
}
return out;
