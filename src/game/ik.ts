import * as THREE from 'three';

/**
 * Small inverse-kinematics helpers that work in world space, so they do not care how the
 * skeleton is scaled or oriented inside its file. Call them after the animation has posed the
 * bones for the frame.
 */

const _parentQ = new THREE.Quaternion();
const _boneQ = new THREE.Quaternion();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _ab = new THREE.Vector3();
const _ac = new THREE.Vector3();
const _at = new THREE.Vector3();
const _cb = new THREE.Vector3();
const _axis0 = new THREE.Vector3();
const _axis1 = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** Turn a bone by a rotation given in world space, about its own joint. */
export function rotateBoneWorld(bone: THREE.Object3D, worldRotation: THREE.Quaternion): void {
  bone.parent!.getWorldQuaternion(_parentQ);
  bone.getWorldQuaternion(_boneQ);
  // local = parent^-1 * (delta * world)
  bone.quaternion.copy(_parentQ.invert()).multiply(_q.copy(worldRotation).multiply(_boneQ));
  bone.updateWorldMatrix(false, true);
}

/** Set a bone's orientation in world space. */
export function setBoneWorldQuaternion(bone: THREE.Object3D, world: THREE.Quaternion): void {
  bone.parent!.getWorldQuaternion(_parentQ);
  bone.quaternion.copy(_parentQ.invert()).multiply(world);
  bone.updateWorldMatrix(false, true);
}

const clampUnit = (v: number) => Math.min(1, Math.max(-1, v));

/**
 * Two-bone IK: bend the chain root -> mid -> end (hip-knee-ankle, shoulder-elbow-wrist) so the
 * end lands on `target`. The joint keeps bending the way the animation already bends it, so
 * knees and elbows never flip. A target out of reach is approached as far as the chain allows.
 */
export function solveTwoBone(root: THREE.Object3D, mid: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3): void {
  root.getWorldPosition(_a);
  mid.getWorldPosition(_b);
  end.getWorldPosition(_c);

  const lab = _ab.subVectors(_b, _a).length();
  const lcb = _cb.subVectors(_b, _c).length();
  const reach = (lab + lcb) * 0.999;
  _at.subVectors(target, _a);
  const lat = Math.min(Math.max(_at.length(), Math.abs(lab - lcb) * 1.001 + 1e-5), reach);

  _ac.subVectors(_c, _a);
  const acN = _ac.clone().normalize();
  const abN = _ab.clone().normalize();
  const atN = _at.clone().normalize();
  const baN = abN.clone().negate();
  const bcN = _cb.clone().negate().normalize();

  // Current and wanted interior angles.
  const acAb0 = Math.acos(clampUnit(acN.dot(abN)));
  const baBc0 = Math.acos(clampUnit(baN.dot(bcN)));
  const acAb1 = Math.acos(clampUnit((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat)));
  const baBc1 = Math.acos(clampUnit((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb)));

  // Bend in the plane the limb is already in. A dead-straight limb has no plane: skip the bend.
  _axis0.crossVectors(_ac, _ab);
  if (_axis0.lengthSq() > 1e-10) {
    _axis0.normalize();
    rotateBoneWorld(root, _q.setFromAxisAngle(_axis0, acAb1 - acAb0));
    rotateBoneWorld(mid, _q.setFromAxisAngle(_axis0, baBc1 - baBc0));
  }

  // Swing the whole limb so the end points at the target.
  end.getWorldPosition(_c);
  _ac.subVectors(_c, _a).normalize();
  _axis1.crossVectors(_ac, atN);
  if (_axis1.lengthSq() > 1e-10) {
    const angle = Math.acos(clampUnit(_ac.dot(atN)));
    rotateBoneWorld(root, _q.setFromAxisAngle(_axis1.normalize(), angle));
  }
}

/** A chain of three bones with the animated pose remembered, so IK can be blended in by weight. */
export class Limb {
  private rootQ = new THREE.Quaternion();
  private midQ = new THREE.Quaternion();
  private endWorldQ = new THREE.Quaternion();

  constructor(
    readonly root: THREE.Object3D,
    readonly mid: THREE.Object3D,
    readonly end: THREE.Object3D
  ) {}

  /**
   * Move the end toward `target` by `weight` (0..1). With `keepEndRotation` the end bone keeps
   * the world orientation the animation gave it (a foot stays flat, a hand keeps its grip angle).
   */
  reach(target: THREE.Vector3, weight: number, keepEndRotation = true): void {
    if (weight <= 0.001) return;
    this.rootQ.copy(this.root.quaternion);
    this.midQ.copy(this.mid.quaternion);
    if (keepEndRotation) this.end.getWorldQuaternion(this.endWorldQ);

    solveTwoBone(this.root, this.mid, this.end, target);

    if (weight < 0.999) {
      this.root.quaternion.copy(this.rootQ.slerp(this.root.quaternion, weight));
      this.mid.quaternion.copy(this.midQ.slerp(this.mid.quaternion, weight));
      this.root.updateWorldMatrix(false, true);
    }
    if (keepEndRotation) setBoneWorldQuaternion(this.end, this.endWorldQ);
  }
}
