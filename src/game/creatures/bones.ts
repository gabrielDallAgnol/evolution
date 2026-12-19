import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { setFillLight } from '../../engine3d/glbLoader';
import { attachInkOutline, createToonMaterial } from '../../engine3d/toonMaterial';

/**
 * A small skeleton bent by code: the fish and the bird. (The rabbit and the boar have their own, made
 * for legs.) Turns are given about the model's own axes, nose toward +z and left toward +x: a pitch
 * above 0 brings the nose down, a yaw above 0 turns it left, a roll above 0 lifts the left side.
 */
interface Joint {
  bone: THREE.Bone;
  parent: Joint | null;
  /** At rest, in the model's own space. */
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  /** How far it has turned from rest with all that carries it, and how far it is moved out of its place. */
  now: THREE.Quaternion;
  shift: THREE.Vector3;
}

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();

export class Bones {
  private readonly joints = new Map<string, Joint>();

  constructor(root: THREE.Object3D) {
    root.updateMatrixWorld(true);
    const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const m = new THREE.Matrix4();
    root.traverse((o) => {
      if (!(o as THREE.Bone).isBone) return;
      const [at, turn] = [new THREE.Vector3(), new THREE.Quaternion()];
      m.multiplyMatrices(inverse, o.matrixWorld).decompose(at, turn, new THREE.Vector3());
      this.joints.set(o.name, { bone: o as THREE.Bone, parent: this.joints.get(o.parent?.name ?? '') ?? null, at, turn, now: new THREE.Quaternion(), shift: new THREE.Vector3() });
    });
  }

  get all(): THREE.Bone[] {
    return [...this.joints.values()].map((j) => j.bone);
  }

  /** Where a joint is at rest. */
  rest(name: string): THREE.Vector3 {
    return this.joints.get(name)!.at;
  }

  /** Turn a joint from how its parent holds it. Parents first. `shift` moves it, in its parent's directions. */
  bend(name: string, pitch: number, yaw = 0, roll = 0, shift?: THREE.Vector3): void {
    const j = this.joints.get(name)!;
    j.now.setFromAxisAngle(X, pitch);
    if (yaw) j.now.premultiply(_q.setFromAxisAngle(Y, yaw));
    if (roll) j.now.premultiply(_q.setFromAxisAngle(Z, roll));
    if (shift) j.shift.copy(shift);
    else j.shift.set(0, 0, 0);
    if (j.parent) j.now.premultiply(j.parent.now);
  }

  /** Undo what carries a joint, so that it is held as it is at rest with its middle at `at` (the model's space). */
  hold(name: string, at: THREE.Vector3): void {
    const j = this.joints.get(name)!;
    const p = j.parent!;
    j.now.identity();
    // (Only for what hangs on the first bone, which turns about its own place.)
    j.shift.copy(at).sub(p.at).sub(p.shift).applyQuaternion(_q.copy(p.now).invert()).add(p.at).sub(j.at);
  }

  apply(): void {
    for (const j of this.joints.values()) {
      const mine = j.now.clone().multiply(j.turn);
      if (j.parent) {
        j.bone.quaternion.copy(_q.copy(j.parent.now).multiply(j.parent.turn).invert()).multiply(mine);
        _v.copy(j.at).add(j.shift).sub(j.parent.at).applyQuaternion(_q.copy(j.parent.turn).invert());
        j.bone.position.copy(_v);
      } else {
        j.bone.quaternion.copy(mine);
        j.bone.position.copy(j.at).add(j.shift);
      }
    }
  }

  /** A point that rests at `rest` in the model's space, carried by this bone, in the world as drawn. */
  carried(name: string, rest: THREE.Vector3): THREE.Vector3 {
    const j = this.joints.get(name)!;
    return j.bone.localToWorld(rest.clone().sub(j.at).applyQuaternion(_q.copy(j.turn).invert()));
  }
}

/** A copy of a small animal's model, lit and inked as the others are (docs/slime-model.md). */
export function dressed(source: THREE.Group, part: string, look: { color: number; rim: number; fill: number; ink: number }): { root: THREE.Object3D; skin: THREE.SkinnedMesh; eyes: THREE.SkinnedMesh } {
  const root = clone(source);
  const meshes: THREE.SkinnedMesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
  });
  const skin = meshes.find((m) => m.name === `${part}_body`)!;
  skin.material = createToonMaterial({ color: look.color, map: (skin.material as THREE.MeshStandardMaterial).map ?? undefined, rimColor: look.rim, rimStrength: 0.14 });
  skin.castShadow = true;
  skin.receiveShadow = false;
  setFillLight(skin, look.fill);
  const line = attachInkOutline(skin, look.ink, 0x1b1412, 0.006);
  if (skin.morphTargetInfluences) {
    line.geometry.morphAttributes = skin.geometry.morphAttributes;
    line.geometry.morphTargetsRelative = skin.geometry.morphTargetsRelative;
    line.morphTargetInfluences = skin.morphTargetInfluences;
    line.morphTargetDictionary = skin.morphTargetDictionary;
  }
  const eyes = meshes.find((m) => m.name === `${part}_eyes`)!;
  const paint = createToonMaterial({ rimStrength: 0 });
  paint.vertexColors = true;
  paint.polygonOffset = true;
  paint.polygonOffsetFactor = paint.polygonOffsetUnits = -2;
  eyes.material = paint;
  setFillLight(eyes, 0.2);
  for (const m of [skin, eyes, line]) m.frustumCulled = false;
  return { root, skin, eyes };
}

/** The moments a longer one is worked out in, so that it comes out the same at any frame rate. */
export function* moments(dt: number, most = 1 / 120): Generator<number> {
  const n = Math.max(1, Math.ceil(dt / most - 1e-6));
  for (let i = 0; i < n; i++) yield dt / n;
}

/** Go from `now` toward `to`, no further than `most`. */
export const toward = (now: number, to: number, most: number) => now + Math.min(most, Math.max(-most, to - now));
