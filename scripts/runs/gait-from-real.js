// His walk and run made from real people's (docs/gait-reference.md): npm run play -- "?pose" run=scripts/runs/gait-from-real.js
// The recordings check:gait compares with are converted onto his skeleton, cut into steps, turned to face the way he
// does, and averaged bone by bone (gaitReference.ts averageGait); set on the ground, made his size in time (a step
// scales with the square root of the leg), and baked through the pose lab's rules like any move. The fingers, toes and
// whatever the recordings do not have are kept from his old stride. Writes public/assets/hero/moves/walk.json (and run.json
// with "&gaits=walk,run": the run is not made so yet, its reference being thin, docs/gait-reference.md).
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const { retargetBvh, CMU_TO_HERO } = await import('/src/game/clipRetarget.ts');
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const { loadBakedMove } = await import('/src/game/bakedMoves.ts');
const { measureGait, averageGait } = await import('/src/game/gaitReference.ts');
const { clone } = await import('/node_modules/.vite/deps/three_examples_jsm_utils_SkeletonUtils__js.js').catch(() => import('/node_modules/three/examples/jsm/utils/SkeletonUtils.js'));
const q = new URLSearchParams(location.search);
const RECORDINGS = {
  walk: (q.get('walk') ?? '02_01,02_02,05_01,06_01,07_01,07_02,08_01,08_02,08_03,12_01,16_15,16_16,16_31,16_32,35_01,35_02,35_03,35_04').split(','),
  run: (q.get('run') ?? '02_03,09_01,09_02,09_03,09_04,09_05,09_06,09_07,09_08,09_09,09_10,09_11,16_35,16_36,16_45,16_46,16_55,16_56').split(','),
};
const CAP = { walk: 0.7, run: 0.8 };
/** A grown man's leg, hip to ankle: theirs, to make their steps his size. */
const THEIR_LEG = 0.9;
const gltf = await createGlbLoader().loadAsync('/assets/hero/hero_master.glb');
const bind = gltf.scene;
const model = clone(bind);
const short = (n) => n.replace(/^mixamorig:?/, '');
const recorded = new Set(Object.keys(CMU_TO_HERO)); // (its keys are his bones; its values the recordings')
const leg = (() => { const b = {}; bind.updateMatrixWorld(true); bind.traverse((o) => { if (o.isBone) b[short(o.name)] = o.getWorldPosition(new (o.position.constructor)()); }); return b.LeftUpLeg.distanceTo(b.LeftLeg) + b.LeftLeg.distanceTo(b.LeftFoot); })();
const index = await (await fetch('/assets/hero/moves/index.json')).json();
const out = {};
for (const [gait, ids] of Object.entries(RECORDINGS).filter(([g]) => (q.get('gaits') ?? 'walk').split(',').includes(g))) {
  const cycles = [];
  for (const id of ids) {
    const res = await fetch(`/evolution-3d/cmu/data/${id.split('_')[0].padStart(3, '0')}/${id}.bvh`);
    if (!res.ok) continue;
    const clip = retargetBvh(await res.text(), bind, { name: `ref_${id}`, fps: 60, travel: false });
    const all = measureGait(clip, model);
    for (const c of all.length >= 4 ? all.slice(1, -1) : all) cycles.push({ clip, from: c._from[0], to: c._to[0] });
  }
  const avg = averageGait(cycles, model, 60);
  // What the recordings do not move (fingers, toes, the top of the head) as in his old stride.
  const old = await loadBakedMove(gait);
  for (let k = 0; k < avg.bones.length; k++) {
    if (recorded.has(short(avg.bones[k])) || /Hips$/.test(avg.bones[k])) continue;
    const j = old?.bones.indexOf(avg.bones[k]) ?? -1;
    if (j < 0) continue;
    for (const f of avg.frames) for (let c = 0; c < 4; c++) f[3 + k * 4 + c] = old.frames[0][3 + j * 4 + c];
  }
  // The arms a little out from his sides: his waist is fuller than the walkers', and the forearms grazed it by
  // 0.1 to 0.3 cm in the swing. (`&arms=` degrees; positive is out.)
  const out_ = (Number(q.get('arms') ?? 3) * Math.PI) / 180;
  for (const [side, sign] of [['LeftArm', 1], ['RightArm', -1]]) {
    const k = avg.bones.findIndex((n) => short(n) === side);
    const turn = new (bind.quaternion.constructor)().setFromAxisAngle(new (bind.position.constructor)(0, 0, 1), sign * out_);
    for (const f of avg.frames) {
      const qq = new (bind.quaternion.constructor)().fromArray(f, 3 + k * 4).premultiply(turn);
      qq.toArray(f, 3 + k * 4);
    }
  }
  // Their step made his size in time (a step scales with the square root of the leg); then, for the walk, a little
  // quicker so that it goes at the game's walking pace, 1.25 m/s (the owner's), rather than the game stretching it.
  // (`&pace=` m/s; 0 keeps it at its own size.)
  const own = avg.seconds * Math.sqrt(leg / THEIR_LEG);
  const pace = gait === 'walk' ? Number(q.get('pace') ?? 1.25) : 0;
  const duration = pace > 0 ? (avg.speed * avg.seconds) / pace : own;
  const speed = (avg.speed * avg.seconds) / duration;
  // (The elbows rolled back to where his point, within 15°: converted, they pointed 50 to 60° off. poseRig elbowsHome.)
  // Toward the drawing (public/assets/reference/hero_clean/gait/walk_sheet.jpg; scratch/gait/sheet_walk.png sets them
  // side by side): the back leaned a little, the head kept level, the arms swinging further, past his back. ("&lean=",
  // "&head=", "&armScale=", "&armBack=", "&armOut=". Enlarged about hanging straight down, the swing went back 22°
  // on average; armBack -18 brings it round to even, as drawn.)
  const style = { lean: Number(q.get('lean') ?? 5), head: Number(q.get('head') ?? 5), armScale: Number(q.get('armScale') ?? 1.7), armBack: Number(q.get('armBack') ?? -18), armOut: Number(q.get('armOut') ?? 4) };
  const b = P.bakeFrom(gait, { bones: avg.bones, frames: avg.frames, duration, speed, cap: CAP[gait], elbowsHome: 15, style });
  const c = b.check;
  index[gait] = { ...index[gait], file: `${gait}.json`, duration: +b.duration.toFixed(3), loop: true, speed: +speed.toFixed(2), cap: b.cap, framesBroken: c.brokeIn, frames: c.frames, mostStress: c.mostStress, mostAt: c.mostAt, skinCm: c.skinCm, rules: c.byRule, from: `${cycles.length} steps of real people (CMU), averaged` };
  saves[`public/assets/hero/moves/${gait}.json`] = JSON.stringify({ ...b, speed: +speed.toFixed(3) });
  out[gait] = `${cycles.length} steps averaged; a stride ${duration.toFixed(2)} s (theirs ${avg.seconds.toFixed(2)}), ${speed.toFixed(2)} m/s, ${(60 * 2 / duration).toFixed(0)} steps a minute; cap ${Math.round(b.cap * 100)}%, most ${Math.round(c.mostStress * 100)}% (${c.mostAt}), broken ${c.brokeIn}/${c.frames} ${JSON.stringify(c.byRule)} ${c.first}; skin ${c.skinCm} cm`;
}
saves['public/assets/hero/moves/index.json'] = JSON.stringify(index, null, 1);
return out;
