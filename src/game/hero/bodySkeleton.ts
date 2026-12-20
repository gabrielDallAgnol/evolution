/**
 * A body of other proportions on the hero's skeleton (docs/character-checks.md, "A body of other proportions").
 *
 * The hero's skeleton, clips and sockets are in hero_master.glb, and every body is bound to that one skeleton.
 * Its joints were placed for the old hero, whose legs and arms were 70% of a person's. A body built with
 * `build_tier.py --fit-skeleton` comes with set_<id>.joints.json: where each of its joints is, in the body's
 * own space. Here the skeleton's joints are moved there, before anything measures the skeleton:
 *
 * - each bone keeps the orientation it had (only its place under its parent changes), because the clips
 *   turn bones in their own frames;
 * - a bone the file does not name (the fingers) keeps its place under its parent, so it moves with it;
 * - the clips carry a position for every bone, the old one: those become the new ones, and the hips'
 *   travel is scaled by how much higher the hips now stand.
 *
 * `?body=<id>` picks the body (set_<id>.glb); `?body=file` keeps the one in the hero's own file.
 */
import * as THREE from 'three';
import type { ImportedGlbCharacter } from '../../engine3d/glbLoader';

const BODY_PARAM = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('body') : null;

/**
 * The hero's body: public/assets/armour/set_<this>.glb, at a person's proportions (docs/character-checks.md), with its
 * joints file, its own moves (public/assets/hero/moves/<this>/) and the VRoid hair (docs/vroid-hair.md). `?body=<id>`
 * tries another built the same way.
 * (The first body, hero_clean, 3.5 heads tall, was removed on 18 December 2026 with its moves and gear.)
 */
export const BASE_BODY = BODY_PARAM && /^\w+$/.test(BODY_PARAM) ? BODY_PARAM : 'hero_base';

/**
 * How much longer the legs are than those the clips were recorded on (1: the hero's own). A recorded stride
 * covers that much more ground, so the speeds at which its planted foot stands still (CLIP_SPEED in
 * heroAnimator.ts) grow by as much.
 */
/**
 * `?build=<0 to 1>`: how far his build is moved toward the Traveler's of Genshin Impact (docs/genshin-reference.md, the
 * two bodies measured, 20 December 2026): each length times this at 1. The trunk (hip joint to shoulder) is 28% of
 * his height and 21% of theirs; the arm (shoulder to wrist) 31% and 23%. The collarbone is taken less far than the
 * measure (shoulders 23% and 14%): the chest's skin does not narrow with it.
 */
const BUILD = Math.min(1, Math.max(0, Number((typeof location !== 'undefined' ? new URLSearchParams(location.search).get('build') : null) ?? 0) || 0));
const BUILD_TOWARD = { trunk: 0.76, arm: 0.76, collarbone: 0.75, hand: 0.8 };
/**
 * His hips and belly are made narrower (`?slim=<0 to 1>`, 0.6 as he is played), side to side and front to back, by that share of SLIM_TOWARD.
 * The hips' and the lower back's bones are scaled across, and the bones after them scaled back, so that legs, chest,
 * arms and head keep their size; the hip joints come in with the hips. A trial like `?build=`: the skin is squeezed,
 * not redrawn, and a leg swung far under scaled hips is a little sheared.
 */
const SLIM_ASKED = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('slim') : null;
/** (0.6 unless asked otherwise: the owner's choice of 20 December 2026, from pictures at 0, 0.6 and 1. `?slim=0` is the body as built.) */
const SLIM = SLIM_ASKED === null ? 0.6 : Math.min(1, Math.max(0, Number(SLIM_ASKED) || 0));
const SLIM_TOWARD = { hips: 0.82, belly: 0.8 };
/** Whether his build is being tried otherwise (`?build=`, `?slim=`): then a clip must not put the joints back where it has them. */
export const BUILD_TRIED = BUILD > 0 || SLIM > 0;

/**
 * Put the joints where `?build=` has them: each named bone's place under its parent, as the body was built, times its
 * share. Shorter arms and trunk, narrower shoulders; the legs and the hips' height are kept, so every clip and baked
 * move still stands him on the ground. Called once the skin is bound (refitSkeleton), and again after anything has
 * put the skeleton back in its bound pose (the two `inBindPose`), which undoes it. What is measured in the bound pose
 * (the arms' length, for reaching) is still of the body as built: a trial of proportions, not a body.
 */
export function applyBuild(root: THREE.Object3D): void {
  if (SLIM > 0) {
    const hips = 1 + (SLIM_TOWARD.hips - 1) * SLIM, belly = 1 + (SLIM_TOWARD.belly - 1) * SLIM;
    // Each bone's own scale, so that across it the hips are `hips`, the lower back `belly`, and all the rest 1.
    // The hips are narrowed side to side only. Narrowed front to back as well, a thigh swung forward was shortened with
    // them (a scale across and a turn about the side-to-side axis do not go in either order), each step reached 11%
    // less and his feet slid 5.9 cm walking where the limit is 4. Side to side alone, the swing of a leg is untouched.
    const across: Record<string, [number, number]> = { Hips: [hips, 1], Spine: [belly / hips, belly], Spine1: [1, 1], Spine2: [1 / belly, 1 / belly], LeftUpLeg: [1 / hips, 1], RightUpLeg: [1 / hips, 1] };
    root.traverse((obj) => {
      const by = (obj as THREE.Bone).isBone ? across[obj.name.replace(/^mixamorig:?/, '')] : undefined;
      if (by !== undefined) obj.scale.set(by[0], 1, by[1]);
    });
    root.updateMatrixWorld(true);
  }
  if (BUILD <= 0) return;
  const by: Record<string, number> = {};
  for (const n of ['Spine', 'Spine1', 'Spine2', 'Neck', 'LeftShoulder', 'RightShoulder']) by[n] = BUILD_TOWARD.trunk;
  for (const n of ['LeftArm', 'RightArm']) by[n] = BUILD_TOWARD.collarbone;
  for (const n of ['LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand']) by[n] = BUILD_TOWARD.arm;
  root.traverse((obj) => {
    const share = (obj as THREE.Bone).isBone ? by[obj.name.replace(/^mixamorig:?/, '')] : undefined;
    if (share === undefined) return;
    const built = ((obj.userData.asBuilt as THREE.Vector3 | undefined) ??= obj.position.clone());
    obj.position.copy(built).multiplyScalar(1 + (share - 1) * BUILD);
  });
  // The hands, smaller as a whole (his are 14 cm from wrist to knuckle, large beside theirs).
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && /^(Left|Right)Hand$/.test(obj.name.replace(/^mixamorig:?/, ''))) obj.scale.setScalar(1 + (BUILD_TOWARD.hand - 1) * BUILD);
  });
  root.updateMatrixWorld(true);
}

export const skeletonFit = {
  legs: 1,
  /** The hips' place at rest before the refit and after, and how much higher they stand. */
  hipsBone: '',
  hipsOld: new THREE.Vector3(),
  hipsNow: new THREE.Vector3(),
  hips: 1,
};

export interface Refit {
  body: string;
  /** Bones moved to a joint of the file. */
  moved: number;
  /** How much higher the hips stand than before (new / old). */
  hips: number;
  /** How much longer the legs are (new / old). */
  legs: number;
}

/** Move the skeleton's joints to the body's, if the body has a joints file. Null: it has none, nothing changed. */
export async function refitSkeleton(glb: ImportedGlbCharacter, body = BASE_BODY): Promise<Refit | null> {
  let joints: Record<string, [number, number, number]>;
  try {
    const res = await fetch(`/assets/armour/set_${body}.joints.json`);
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
    joints = (await res.json()).joints;
  } catch {
    return null;
  }

  const root = glb.root;
  // A clip already played has the joints' places as they were, kept to give back wherever the clips playing
  // do not set them: a stand with no positions in it then had the old legs, 20 cm short, and he stood that far
  // off the ground. Those kept places are let go first (stopping gives them back, so before anything moves).
  if (glb.mixer) {
    glb.mixer.stopAllAction();
    glb.mixer.uncacheRoot(root);
  }
  const position = root.position.clone();
  const quaternion = root.quaternion.clone();
  const scale = root.scale.clone();
  root.position.set(0, 0, 0);
  root.quaternion.identity();
  root.scale.set(1, 1, 1);

  const skeletons = new Set<THREE.Skeleton>();
  let space: THREE.SkinnedMesh | null = null;
  root.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    skeletons.add(mesh.skeleton);
    // The body's space is the hero's own body mesh's (Equipment.setBody stands a body exactly where it is).
    if (!mesh.name.endsWith('_outline') && (!space || mesh.skeleton.bones.length > space.skeleton.bones.length)) space = mesh;
  });
  if (!space) {
    root.position.copy(position);
    root.quaternion.copy(quaternion);
    root.scale.copy(scale);
    return null;
  }
  for (const skeleton of skeletons) skeleton.pose();
  root.updateMatrixWorld(true);
  const toWorld = (space as THREE.SkinnedMesh).matrixWorld.clone();

  const bones: THREE.Bone[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) bones.push(obj as THREE.Bone);
  });

  const short = (b: THREE.Object3D) => b.name.replace(/^mixamorig:?/, '');
  const oldRest = new Map(bones.map((b) => [b.name, b.position.clone()]));

  let moved = 0;
  const place = (bone: THREE.Bone) => {
    const at = joints[short(bone)];
    if (at && bone.parent) {
      bone.parent.updateMatrixWorld(true);
      const world = new THREE.Vector3(...at).applyMatrix4(toWorld);
      bone.position.copy(bone.parent.worldToLocal(world));
      moved++;
    }
    bone.updateMatrixWorld(true);
    for (const child of bone.children) if ((child as THREE.Bone).isBone) place(child as THREE.Bone);
  };
  for (const bone of bones) if (!(bone.parent as THREE.Bone | null)?.isBone) place(bone);
  for (const skeleton of skeletons) skeleton.calculateInverses();
  // `?build=`: his build moved part of the way to another's, after the skin is bound, so that the skin goes with the joints.
  applyBuild(root);
  const legLength = (pos: (b: THREE.Bone) => THREE.Vector3) => {
    const [leg, foot] = ['LeftLeg', 'LeftFoot'].map((n) => bones.find((b) => short(b) === n));
    return leg && foot ? pos(leg).length() + pos(foot).length() : 1;
  };
  skeletonFit.legs = legLength((b) => b.position) / Math.max(1e-6, legLength((b) => oldRest.get(b.name)!));

  // The clips: every bone's position track to its new place; the hips' travel scaled to their new height.
  const hipsBone = bones.find((b) => short(b) === 'Hips');
  const hipsRatio = hipsBone ? hipsBone.position.length() / Math.max(1e-6, oldRest.get(hipsBone.name)!.length()) : 1;
  if (hipsBone) {
    skeletonFit.hipsBone = hipsBone.name;
    skeletonFit.hipsOld.copy(oldRest.get(hipsBone.name)!);
    skeletonFit.hipsNow.copy(hipsBone.position);
    skeletonFit.hips = hipsRatio;
  }
  for (const clip of glb.clips) {
    for (const track of clip.tracks) {
      if (!track.name.endsWith('.position')) continue;
      const name = track.name.slice(0, -'.position'.length);
      const old = oldRest.get(name);
      const bone = bones.find((b) => b.name === name);
      if (!old || !bone) continue;
      const now = bone.position;
      const v = track.values;
      for (let i = 0; i < v.length; i += 3) {
        if (bone === hipsBone) {
          v[i] = now.x + (v[i] - old.x) * hipsRatio;
          v[i + 1] = now.y + (v[i + 1] - old.y) * hipsRatio;
          v[i + 2] = now.z + (v[i + 2] - old.z) * hipsRatio;
        } else {
          v[i] = now.x + (v[i] - old.x);
          v[i + 1] = now.y + (v[i + 1] - old.y);
          v[i + 2] = now.z + (v[i + 2] - old.z);
        }
      }
    }
  }

  root.position.copy(position);
  root.quaternion.copy(quaternion);
  root.scale.copy(scale);
  root.updateMatrixWorld(true);
  return { body, moved, hips: hipsRatio, legs: skeletonFit.legs };
}
