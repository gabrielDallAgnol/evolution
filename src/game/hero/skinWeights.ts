/**
 * Tidying a built body's skin weights as it loads, so that it folds without turning to clay.
 *
 * The bodies are weighted by Blender's bone heat on a single scanned shell (`skin()` in
 * tools/blender/rig_for_mixamo.py). Measured on the clean hero in the game's own eating and drinking poses
 * (docs/character-checks.md, "The skin in a crouch"), two things in those weights make a crouch crush the skin:
 *
 * 1. **A leg pulling the other side of the body.** The trousers are one closed shell across the crotch, so the
 *    heat from each thigh runs over to the other side: much of the skin round the hips followed the left thigh,
 *    the pelvis and the right thigh at once. In a squat the thighs turn apart and tear that skin between them.
 *    A leg bone's weight on the far side of the body's middle (past SIDE_BAND) goes to the near thigh.
 * 2. **Blends that are too broad.** Bone heat spreads each bone a long way, and a linear blend over a wide band
 *    loses volume as the joint folds. Each weight is raised to SHARPEN and the four renormalised, which narrows
 *    the bands without making any one hard.
 *
 * Together they took the distorted triangles in the crouching poses from 4,419 to 3,431, and standing from 422
 * to 282. Smoothing (wider bands), dual-quaternion skinning and half-joint helper bones were all measured as
 * well, and all made it no better or worse: the numbers are in the doc.
 *
 * **The hero's body (hero_base) is not tidied here any more**: its file holds weights fitted to his own poses, beginning
 * from the tidied ones (scripts/skin/fit.mjs), and says so (`weightsFitted`). This is for a body newly built, which has not
 * been fitted yet.
 */
import * as THREE from 'three';

/** Metres either side of the body's middle over which a leg's weight on the far side is let go. */
export const SIDE_BAND = 0.01;
/** Each weight is raised to this before the four are made to add up to one again. */
export const SHARPEN = 1.5;

const LEG = /(UpLeg|Leg|Foot|ToeBase|Toe_End)$/;
const short = (b: THREE.Bone) => b.name.replace(/^mixamorig:?/, '');

/**
 * Tidy the weights of a skinned mesh's geometry in place, once (a geometry shared by several meshes is
 * tidied once). Must run before anything copies the weights, such as the ink outline.
 */
export function tidySkinWeights(mesh: THREE.SkinnedMesh): boolean {
  const geo = mesh.geometry;
  if (geo.userData.weightsTidied || geo.userData.weightsFitted) return false;
  const si = geo.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const sw = geo.attributes.skinWeight as THREE.BufferAttribute | undefined;
  const pos = geo.attributes.position;
  if (!si || !sw) return false;
  const bones = mesh.skeleton.bones;
  const inverses = mesh.skeleton.boneInverses;
  const find = (name: string) => bones.findIndex((b) => short(b) === name);
  const left = find('LeftUpLeg');
  const right = find('RightUpLeg');
  if (left < 0 || right < 0) return false;
  // Which way across is the body's left, and where its middle is, in the space the vertices are in:
  // from where the two thighs start in the bind pose.
  const at = (i: number) => new THREE.Vector3().setFromMatrixPosition(inverses[i].clone().invert()).applyMatrix4(mesh.bindMatrixInverse);
  const l = at(left);
  const r = at(right);
  const across = l.clone().sub(r).normalize();
  const middle = l.clone().add(r).multiplyScalar(0.5);
  const side = bones.map((b) => (!LEG.test(short(b)) ? 0 : /^Left/.test(short(b)) ? 1 : /^Right/.test(short(b)) ? -1 : 0));

  const v = new THREE.Vector3();
  const w = [0, 0, 0, 0];
  const b = [0, 0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    const x = v.fromBufferAttribute(pos, i).sub(middle).dot(across); // > 0 on the body's left
    let moved = 0;
    for (let k = 0; k < 4; k++) {
      b[k] = si.getComponent(i, k);
      w[k] = sw.getComponent(i, k);
      const s = side[b[k]];
      if (!s || w[k] <= 0) continue;
      const keep = THREE.MathUtils.clamp((s * x + SIDE_BAND) / (2 * SIDE_BAND), 0, 1);
      moved += w[k] * (1 - keep);
      w[k] *= keep;
    }
    if (moved > 0) {
      const own = x >= 0 ? left : right;
      const slot = b.indexOf(own);
      if (slot >= 0) w[slot] += moved;
      else {
        // Into the slot with the least weight left in it.
        const least = w.indexOf(Math.min(...w));
        b[least] = own;
        w[least] = moved;
      }
    }
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += w[k] = Math.pow(w[k], SHARPEN);
    if (sum <= 0) continue;
    for (let k = 0; k < 4; k++) {
      si.setComponent(i, k, b[k]);
      sw.setComponent(i, k, w[k] / sum);
    }
  }
  si.needsUpdate = true;
  sw.needsUpdate = true;
  geo.userData.weightsTidied = true;
  return true;
}
