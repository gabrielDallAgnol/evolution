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
import type { ImportedGlbCharacter } from '../engine3d/glbLoader';

const BODY_PARAM = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('body') : null;

/**
 * The body the hero has with no gear on: public/assets/armour/set_<this>.glb ('none': the hero's own file's). The body at a
 * person's proportions, hero_base, is the default since 18 December 2026, with the VRoid hair (docs/vroid-hair.md);
 * `?body=hero_clean` gives the body before it.
 */
export const BASE_BODY = BODY_PARAM === 'file' ? 'none' : BODY_PARAM && /^\w+$/.test(BODY_PARAM) ? BODY_PARAM : 'hero_base';

/**
 * How much longer the legs are than those the clips were recorded on (1: the hero's own). A recorded stride
 * covers that much more ground, so the speeds at which its planted foot stands still (CLIP_SPEED in
 * heroAnimator.ts) grow by as much.
 */
export const skeletonFit = {
  legs: 1,
  /** The hips' place at rest before the refit and after, and how much higher they stand: for clips made later (fitClip). */
  hipsBone: '',
  hipsOld: new THREE.Vector3(),
  hipsNow: new THREE.Vector3(),
  hips: 1,
};

/**
 * A clip made for the old skeleton, added after the refit (a move baked in the pose lab): its hips' travel scaled as
 * the file's own clips were, about where the hips now stand. Nothing else in it is moved: its turns stay as made.
 */
export function fitClip(clip: THREE.AnimationClip): THREE.AnimationClip {
  if (!skeletonFit.hipsBone || skeletonFit.hips === 1) return clip;
  const { hipsOld: old, hipsNow: now, hips } = skeletonFit;
  for (const track of clip.tracks) {
    if (track.name !== `${skeletonFit.hipsBone}.position`) continue;
    const v = track.values;
    for (let i = 0; i < v.length; i += 3) {
      v[i] = now.x + (v[i] - old.x) * hips;
      v[i + 1] = now.y + (v[i + 1] - old.y) * hips;
      v[i + 2] = now.z + (v[i + 2] - old.z) * hips;
    }
  }
  return clip;
}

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
  if (body === 'none') return null;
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
