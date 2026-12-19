// Lift baked moves out of the ground: each frame the lowest point of his real skin is found and the whole body raised by
// what is under, eased over a quarter of a second either side, so that nothing pops (as bake-library.js does as it
// bakes). For moves made otherwise (the warp: warp-seiza.js, warp-stool.js) after they are saved.
//   npm run play -- "?pose&body=hero_base&moves=sit on his heels,stand up from his heels&save=1" run=scripts/runs/ground-lift.js
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const rig = P.rig;
const q = new URLSearchParams(location.search);
const THREE = await import('/node_modules/.vite/deps/three.js');
const dir = 'public/assets/hero/moves/hero_base';
const out = [];
for (const name of q.get('moves').split(',')) {
  const file = name.replace(/ /g, '_');
  const move = await (await fetch(`/assets/hero/moves/hero_base/${file}.json`, { cache: 'no-store' })).json();
  const mesh = rig.mesh;
  const pos = mesh.geometry.attributes.position;
  const step = Math.max(1, Math.floor(pos.count / 1200));
  const v = new THREE.Vector3();
  const lowest = (f) => {
    rig.putFrame(move.bones, f);
    mesh.updateMatrixWorld(true);
    let low = Infinity;
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i);
      mesh.applyBoneTransform(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      low = Math.min(low, v.y);
    }
    return low;
  };
  const under = move.frames.map((f) => Math.max(0, -lowest(f)));
  const w = Math.round(move.fps / 4);
  const most = under.map((_, n) => Math.max(...under.slice(Math.max(0, n - w), n + w + 1)));
  const lift = most.map((_, n) => { const near = most.slice(Math.max(0, n - w), n + w + 1); return near.reduce((a, b) => a + b, 0) / near.length; });
  rig.putFrame(move.bones, move.frames[0]);
  const base = rig.at('Hips');
  const cols = [0, 1, 2].map((c) => { const p = [...move.frames[0]]; p[c] += 0.01; rig.putFrame(move.bones, p); return rig.at('Hips').sub(base).multiplyScalar(100); });
  const up = new THREE.Vector3(0, 1, 0).applyMatrix3(new THREE.Matrix3().set(cols[0].x, cols[1].x, cols[2].x, cols[0].y, cols[1].y, cols[2].y, cols[0].z, cols[1].z, cols[2].z).invert());
  move.frames.forEach((f, n) => { for (let c = 0; c < 3; c++) f[c] = +(f[c] + up.getComponent(c) * lift[n]).toFixed(5); });
  const after = Math.max(...move.frames.map((f) => Math.max(0, -lowest(f))));
  out.push(`${name}: lifted up to ${(Math.max(...lift) * 100).toFixed(1)} cm; now ${(after * 100).toFixed(1)} cm under at most`);
  if (q.get('save') === '1') saves[`${dir}/${file}.json`] = JSON.stringify(move);
}
return out.join('\n');
