// His skin with one set of weights beside another, in the same poses (kept by skin-poses.js) and from the same places:
// for each pose a row, before on the left of each pair.
//   npm run play -- "?stage&poses=trials:Roll:0.3,stage:run:0.35" run=scripts/runs/skin-look.js size=420x420
//   (&fits=fitted,fittedB: files in scratch/skin/ set beside the weights the poses were taken with; &close for near views,
//   &two for two of them)
for (let i = 0; i < 300 && !window.__STAGE__; i++) await new Promise((r) => setTimeout(r, 100));
const S = window.__STAGE__;
const q = new URLSearchParams(location.search);
await S.look('idle', 0);
const mesh = S.skin();
const geo = mesh.geometry;
const get = async (f) => await (await fetch(`/scratch/skin/${f}.json`, { cache: 'no-store' })).json();
const un = (s) => new Float32Array(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
const body = await get('body');
const fits = [{ name: 'before', bones: un(body.skinIndex), weights: un(body.skinWeight) }];
for (const f of (q.get('fits') ?? 'fitted').split(',')) fits.push({ name: f, ...(await get(f)) });
const M = mesh.matrixWorld.constructor;
const [m, bindBack] = [new M(), new M().copy(mesh.bindMatrix).invert()];
const meshes = [];
mesh.parent.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
const sets = {};
const wear = (fit) => {
  for (const one of meshes) {
    const g = one.geometry;
    if (g.attributes.position.count !== geo.attributes.position.count) continue;
    for (let i = 0; i < geo.attributes.position.count; i++) for (let k = 0; k < 4; k++) { g.attributes.skinIndex.setComponent(i, k, fit.bones[i * 4 + k]); g.attributes.skinWeight.setComponent(i, k, fit.weights[i * 4 + k]); }
    g.attributes.skinIndex.needsUpdate = g.attributes.skinWeight.needsUpdate = true;
  }
};
const count = body.bones.length;
const put = (matrices, k) => {
  for (const sk of new Set(meshes.map((o) => o.skeleton))) {
    if (!sk.boneTexture) sk.computeBoneTexture();
    for (let b = 0; b < count; b++) {
      const e = m.elements, o = (k * count + b) * 12;
      for (let c = 0; c < 4; c++) { for (let r = 0; r < 3; r++) e[c * 4 + r] = matrices[o + c * 3 + r]; e[c * 4 + 3] = c === 3 ? 1 : 0; }
      m.premultiply(mesh.matrixWorld).multiply(bindBack).toArray(sk.boneMatrices, b * 16);
    }
    sk.update = () => { sk.boneTexture.needsUpdate = true; };
  }
};
const made = [];
const [near, views] = q.has('close') ? [1.0, q.has('two') ? [[-1.1, 0.35, 0.6], [0.4, 0.5, -1.05]] : [[0.75, 0.55, 0.9], [-1.15, 0.2, 0.35], [0.4, 0.5, -1.05]]] : [2.7, [[0.9, 0.35, 1.0], [-1.25, 0.1, 0.25], [0.3, 0.5, -1.2]]];
let n = 0;
for (const want of (q.get('poses') ?? 'trials:Roll:0.3').split(',')) {
  const [which, name, at] = want.split(':');
  const set = (sets[which] ??= await get(`poses-${which}`).then((p) => ({ poses: p.poses, matrices: un(p.matrices) })));
  let k = -1;
  set.poses.forEach(([a, t], i) => { if (a === name && (k < 0 || Math.abs(t - at) < Math.abs(set.poses[k][1] - at))) k = i; });
  if (k < 0) { made.push(`no pose ${want}`); continue; }
  put(set.matrices, k);
  // Where his middle is: the hips' joint as posed.
  const h = body.joints[0], o = k * count * 12, P = set.matrices;
  const v = mesh.position.clone().set(...[0, 1, 2].map((r) => P[o + r] * h[0] + P[o + 3 + r] * h[1] + P[o + 6 + r] * h[2] + P[o + 9 + r])).applyMatrix4(mesh.matrixWorld);
  const to = [v.x, v.y + 0.1, v.z];
  for (const [i, from] of views.entries()) for (const [f, fit] of fits.entries()) {
    wear(fit);
    S.view(from.map((x, a) => to[a] + x * near), to);
    await shot(`skin_${String(n).padStart(2, '0')}_${i}${f}_${fit.name}`);
  }
  n++;
}
await sheet('skin_', views.length * fits.length, 0.9);
return made.join('\n') || 'scratch/shots/skin__sheet.jpg';
