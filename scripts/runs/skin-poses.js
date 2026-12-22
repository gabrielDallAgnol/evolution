// Every pose the animation check plays him through, kept as the matrices his skin is drawn with, so that a change to his
// skin's weights can be tried on all of them in seconds outside the browser: node scripts/skin/strain.mjs.
//   npm run play -- "?trials&blind" run=scripts/runs/skin-poses.js size=160x100    (some 2 minutes; run it in the background)
//   npm run play -- "?stage&body" run=scripts/runs/skin-poses.js size=160x100      (the baked moves of STAGE below, and the skin)
//   (&only=roll,knocked for some of the check's scenarios; &every=3 frames)
// Writes scratch/skin/poses-<trials|stage>.json and, with &body, scratch/skin/body.json (the skin and the
// weights it has now: for a new fit, take off the last with `node scripts/skin/fit.mjs off` first).
const q = new URLSearchParams(location.search);
const every = Number(q.get('every') ?? 3);
const STAGE = ['idle', 'walk', 'run', 'crouch', 'sit on his heels', 'stand up from his heels', 'sit on the stool', 'sit on the floor', 'sit on a seat of 30 cm', 'sit on a seat of 46 cm', 'kneel and work', 'lash a joint kneeling', 'pick fruit low', 'eat a low berry', 'pick up the log', 'pick up the slime', 'put the log down', 'plant a plant', 'pull a plant', 'dodge roll', 'hard landing', 'climb onto a step', 'dig and plant seeds'];
const S = q.has('stage') ? await (async () => { for (let i = 0; i < 300 && !window.__STAGE__; i++) await new Promise((r) => setTimeout(r, 100)); return window.__STAGE__; })() : null;
if (S) await S.poseMove('idle', 0);
const { SkinStrain } = await import('/src/game/labs/skinStrain.ts');
const mesh = S ? S.skin() : SkinStrain.bodyOf(g.heroModel);
const bones = mesh.skeleton.bones;
const M = mesh.matrixWorld.constructor;
const [m, inv] = [new M(), new M()];
const b64 = (array) => { const bytes = new Uint8Array(array.buffer); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
const poses = [];
const keep = [];
const take = (name, seconds) => {
  mesh.updateMatrixWorld(true);
  inv.copy(mesh.matrixWorld).invert();
  const out = new Float32Array(bones.length * 12);
  bones.forEach((bone, i) => {
    m.multiplyMatrices(inv, bone.matrixWorld).multiply(mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) out[i * 12 + c * 3 + r] = m.elements[c * 4 + r];
  });
  poses.push([name, +seconds.toFixed(3)]);
  keep.push(out);
};
if (S) {
  const index = await (await fetch('/assets/hero/moves/hero_base/index.json', { cache: 'no-store' })).json();
  for (const name of STAGE) {
    if (!index[name]) continue;
    await S.poseMove(name, 0);
    for (let t = 0; t <= index[name].duration + 1e-6; t += every / 60) { S.poseNow(name, t); take(name, t); }
  }
} else {
  const { runVerification } = await import('/src/game/labs/verify.ts');
  await runVerification(g, () => {}, q.get('only') ?? '', (name, frame) => { if (frame % every === 0) take(name, frame / 60); });
}
const all = new Float32Array(keep.length * bones.length * 12);
keep.forEach((k, i) => all.set(k, i * bones.length * 12));
saves[`scratch/skin/poses-${S ? 'stage' : q.has('trials') ? 'trials' : 'fair'}.json`] = JSON.stringify({ poses, matrices: b64(all) });
if (q.has('body')) {
  const geo = mesh.geometry;
  const float = (a, n) => { const o = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) o[i * n + k] = a.getComponent(i, k); return o; };
  const parent = bones.map((b) => bones.indexOf(b.parent));
  saves['scratch/skin/body.json'] = JSON.stringify({ tidied: !!geo.userData.weightsTidied, bones: bones.map((b) => b.name.replace(/^mixamorig:?/, '')), parent,
    joints: bones.map((_, i) => { m.copy(mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix).invert(); return [m.elements[12], m.elements[13], m.elements[14]]; }),
    position: b64(float(geo.attributes.position, 3)), normal: b64(float(geo.attributes.normal, 3)), uv: b64(float(geo.attributes.uv, 2)), index: b64(Uint32Array.from(geo.index.array)),
    skinIndex: b64(float(geo.attributes.skinIndex, 4)), skinWeight: b64(float(geo.attributes.skinWeight, 4)) });
}
return `${poses.length} poses`;
