// The body as it stands in play, for fit_vrm_hair.py to grow the hair against (HAIR_REST=<this file>): his skinned skin a
// moment into standing still, in the hair's own frame, and the body shapes the hair keeps out of (hair frame -> unit
// sphere) at that moment, which the game takes as the hair's rest. Hair grown against the bind pose (a T-pose) went up to
// 54 mm into the shoulders once the arms were down.
// npm run play -- "?body=hero_base" run=scripts/runs/hair-rest-pose.js   -> scratch/hairfit/<body>_rest_pose.json
let hm = null;
for (let i = 0; i < 150 && !(hm = window.__HAIRMESH__?.()); i++) go(0.1);
if (!hm) return 'no hair mesh';
const check = window.__HAIRCHECK__();
hm.length = 1; go(2.5);
const body = check.body;
body.updateMatrixWorld(true); hm.mesh.updateWorldMatrix(true, false);
const pos = body.geometry.getAttribute('position');
const v = new hm.mesh.position.constructor();
const P = new Array(pos.count * 3);
for (let i = 0; i < pos.count; i++) {
  v.fromBufferAttribute(pos, i); body.applyBoneTransform(i, v); v.applyMatrix4(body.matrixWorld); hm.mesh.worldToLocal(v);
  P[3 * i] = +v.x.toFixed(5); P[3 * i + 1] = +v.y.toFixed(5); P[3 * i + 2] = +v.z.toFixed(5);
}
const idx = body.geometry.index ? Array.from(body.geometry.index.array) : [...Array(pos.count).keys()];
const body_id = new URLSearchParams(location.search).get('body') ?? 'hero_base';
saves[`scratch/hairfit/${body_id}_rest_pose.json`] = JSON.stringify({
  note: 'scripts/runs/hair-rest-pose.js: the skin standing still, in the hair frame (glTF axes); shapes: hair frame -> unit sphere, column-major',
  positions: P, triangles: idx,
  shapes: hm.shapes.map((s) => s?.name ?? null),
  restShapes: hm.u.uShapeNow.value.map((m) => m.elements.map((x) => +x.toFixed(6))),
});
return `${pos.count} points, ${idx.length / 3} triangles, shapes ${hm.shapes.filter(Boolean).length}`;
