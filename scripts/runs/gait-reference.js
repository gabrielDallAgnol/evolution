// His walk and run beside real people's (docs/gait-reference.md): npm run check:gait
// Real walks and runs from the CMU set are converted onto his skeleton, his baked strides posed on the same skeleton,
// and both measured the same way over one step cycle. Prints, for each gait, every measure worst first (how far his is
// from theirs, as a multiple of how far they are from one another), and draws scratch/gait/<gait>.svg.
// "&walk=02_01,07_01" or "&run=16_35" to choose the recordings; "&his=file.json" a baked stride from a file instead.
const { retargetBvh } = await import('/src/game/hero/clipRetarget.ts');
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const { bakedClip, loadBakedMove } = await import('/src/game/hero/bakedMoves.ts');
const { measureGait, meanOf, compare, gaitSvg } = await import('/src/game/hero/gaitReference.ts');
const { clone } = await import('/node_modules/.vite/deps/three_examples_jsm_utils_SkeletonUtils__js.js').catch(() => import('three/examples/jsm/utils/SkeletonUtils.js'));
const q = new URLSearchParams(location.search);
const RECORDINGS = {
  // Straight walks and runs at an even pace, of several people (cmu-mocap-index-text.txt).
  walk: (q.get('walk') ?? '02_01,02_02,05_01,06_01,07_01,07_02,08_01,08_02,08_03,12_01,16_15,16_16,16_31,16_32,35_01,35_02,35_03,35_04').split(','),
  run: (q.get('run') ?? '02_03,09_01,09_02,09_03,09_04,09_05,09_06,09_07,09_08,09_09,09_10,09_11,16_35,16_36,16_45,16_46,16_55,16_56').split(','),
};
const HIS = { walk: 'walk', run: 'run' };
const gltf = await createGlbLoader().loadAsync('/assets/hero/hero_master.glb');
const bind = gltf.scene;
const model = clone(bind);
const has = (bone) => !!bind.getObjectByName(bone);
const legOf = (m) => { const b = {}; m.updateMatrixWorld(true); m.traverse((o) => { if (o.isBone) b[o.name.replace(/^mixamorig:?/, '')] = o.getWorldPosition(new (o.position.constructor)()); }); return b.LeftUpLeg.distanceTo(b.LeftLeg) + b.LeftLeg.distanceTo(b.LeftFoot); };
const out = {};
for (const [gait, ids] of Object.entries(RECORDINGS)) {
  const cycles = [];
  const used = [];
  for (const id of ids) {
    const res = await fetch(`/evolution-3d/cmu/data/${id.split('_')[0].padStart(3, '0')}/${id}.bvh`);
    if (!res.ok) { used.push(`${id}: missing`); continue; }
    const clip = retargetBvh(await res.text(), bind, { name: `ref_${id}`, fps: 60, travel: false });
    const all = measureGait(clip, model);
    // (Not the first step or the last, getting going and slowing down, when there are enough to spare.)
    const steady = all.length >= 4 ? all.slice(1, -1) : all;
    cycles.push(...steady);
    used.push(`${id}: ${steady.length} steps of ${(steady.reduce((s, c) => s + c._seconds[0], 0) / Math.max(1, steady.length)).toFixed(2)} s`);
  }
  const move = await loadBakedMove(HIS[gait]);
  const clip = bakedClip(move, `his_${gait}`, has);
  const his = measureGait(clip, model, 0, clip.duration * 3);
  const real = meanOf(cycles);
  const hisMean = meanOf(his).mean;
  const rows = compare(real, hisMean);
  saves[`scratch/gait/${gait}.svg`] = gaitSvg(gait === 'walk' ? 'Walk' : 'Run', real, hisMean, rows);
  saves[`scratch/gait/${gait}.json`] = JSON.stringify({ used, real, his: hisMean, rows }, null, 1);
  out[gait] = {
    recordings: `${cycles.length} steps from ${used.filter((u) => !/ 0 steps|missing/.test(u)).length} of ${used.length} recordings`,
    // (A step of theirs, made his size: a walk scales with the square root of the leg, at the same Froude number. Their
    // legs taken as a grown man's, 0.9 m from hip to ankle; his is measured.)
    step: `his ${hisMean._seconds[0].toFixed(2)} s, the foot down ${hisMean._stance[0].toFixed(0)}% of it; theirs ${real.mean._seconds[0].toFixed(2)} s (${(real.mean._seconds[0] * Math.sqrt(legOf(bind) / 0.9)).toFixed(2)} s at his size), the foot down ${real.mean._stance[0].toFixed(0)}%`,
    measures: rows.map((r) => `${r.z > 2 ? '!! ' : '   '}${r.what.padEnd(32)} off ${String(r.off).padStart(5)}${r.unit}  ${String(r.z).padStart(4)} sd   range his ${r.hisRange} / theirs ${r.realRange}   mean his ${r.hisMean} / theirs ${r.realMean}`),
  };
}
return out;
