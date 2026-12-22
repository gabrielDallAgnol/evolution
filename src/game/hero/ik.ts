import * as THREE from 'three';

/**
 * Small inverse-kinematics helpers that work in world space, so they do not care how the
 * skeleton is scaled or oriented inside its file. Call them after the animation has posed the
 * bones for the frame.
 */

const _parentQ = new THREE.Quaternion();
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

/**
 * Turn a bone by a rotation given in world space, about its own joint.
 *
 * The turn is brought into the bone's own frame and laid on the rotation it has. (It was the bone's turn read in the
 * world, turned, and put back. His hips and chest are scaled, so what hangs under them is skewed in the world, and a turn
 * read there is not quite the one that was put in: a turn of nothing moved an upper arm by up to 4.8 degrees.)
 */
export function rotateBoneWorld(bone: THREE.Object3D, worldRotation: THREE.Quaternion): void {
  bone.parent!.getWorldQuaternion(_parentQ);
  // local = (parent^-1 * delta * parent) * local
  bone.quaternion.premultiply(_q.copy(worldRotation).multiply(_parentQ)).premultiply(_parentQ.invert()).normalize();
  bone.updateWorldMatrix(false, true);
}

/** Set a bone's orientation in world space. */
export function setBoneWorldQuaternion(bone: THREE.Object3D, world: THREE.Quaternion): void {
  bone.parent!.getWorldQuaternion(_parentQ);
  bone.quaternion.copy(_parentQ.invert()).multiply(world);
  bone.updateWorldMatrix(false, true);
}

const clampUnit = (v: number) => Math.min(1, Math.max(-1, v));
/** The smallest angle left between the two bones of a fully bent elbow or knee, in radians. */
export const MIN_JOINT_ANGLE = 0.52;

const _twist = new THREE.Quaternion();
const _swing = new THREE.Quaternion();
const _still = new THREE.Quaternion();

/** Shorten a rotation to at most `limit` radians, keeping its axis. */
function limitAngle(q: THREE.Quaternion, limit: number): void {
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  const angle = 2 * Math.acos(clampUnit(q.w));
  if (angle > limit) q.copy(_still.identity().slerp(q, limit / angle));
}

/** What a joint did last time it was brought into its range: which way it turned, and the axis it bent about. */
export interface JointMemory {
  /** +1 or -1: the way round it last turned about its own length (0: not yet). */
  way: number;
  /** The axis it last bent about, away from its own length (all zero: not yet). */
  bend: THREE.Vector3;
}

/**
 * Keep a rotation within a joint's range: at most `twistLimit` radians of turning about
 * `axis` (the bone's own length) and at most `swingLimit` radians of bending away from it.
 * `q` and `axis` are in the same frame; `q` is changed in place.
 *
 * A turn or a bend of nearly half a circle can be made either way round, and which way is
 * shorter can change from one frame to the next, which would throw the joint from one end of
 * its range to the other. `memory` (what it did last time) settles it: it keeps going the
 * way it went. It is brought up to date.
 */
export function limitSwingTwist(q: THREE.Quaternion, axis: THREE.Vector3, swingLimit: number, twistLimit: number, memory?: JointMemory): void {
  const along = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  _twist.set(axis.x * along, axis.y * along, axis.z * along, q.w);
  if (_twist.lengthSq() < 1e-10) _twist.identity();
  else _twist.normalize();
  _swing.copy(q).multiply(_still.copy(_twist).invert());

  // The bend, as an angle about an axis; near half a circle, about the axis it bent about before.
  if (_swing.w < 0) _swing.set(-_swing.x, -_swing.y, -_swing.z, -_swing.w);
  const sin = Math.sqrt(Math.max(0, 1 - _swing.w * _swing.w));
  if (sin > 1e-5) {
    let bend = 2 * Math.acos(clampUnit(_swing.w));
    _bendAxis.set(_swing.x / sin, _swing.y / sin, _swing.z / sin);
    if (memory && memory.bend.lengthSq() > 0.5 && bend > AMBIGUOUS_TURN && _bendAxis.dot(memory.bend) < 0) {
      _bendAxis.negate();
      bend = 2 * Math.PI - bend;
    }
    memory?.bend.copy(_bendAxis);
    _swing.setFromAxisAngle(_bendAxis, Math.min(bend, swingLimit));
  }

  // The turn about the axis, as an angle with a sign, between -pi and pi.
  let turn = 2 * Math.atan2(_twist.x * axis.x + _twist.y * axis.y + _twist.z * axis.z, _twist.w);
  if (turn > Math.PI) turn -= 2 * Math.PI;
  if (turn < -Math.PI) turn += 2 * Math.PI;
  // Near half a circle, go the way it went before.
  const way = memory?.way ?? 0;
  if (way !== 0 && Math.abs(turn) > AMBIGUOUS_TURN && Math.sign(turn) !== way) turn += way * 2 * Math.PI;
  if (memory) memory.way = Math.sign(turn) || way;
  turn = Math.min(twistLimit, Math.max(-twistLimit, turn));
  _twist.setFromAxisAngle(axis, turn);
  q.copy(_swing).multiply(_twist);
}
const _bendAxis = new THREE.Vector3();
/** Beyond this much turn (radians), which way round is the shorter is too close to call from frame to frame. */
const AMBIGUOUS_TURN = 2.2;

const _delta = new THREE.Quaternion();
const _about = new THREE.Vector3();

/**
 * Turn `from` a share `t` of the way to `to`, into `out` (which may be `from`). Between two
 * orientations nearly half a turn apart, the shorter way round can switch from one frame to
 * the next, and a thing part of the way there jumps to the other side. So the turn keeps
 * going the way it went: `axis` holds the axis it last turned about (all zero for none yet)
 * and is brought up to date.
 */
export function turnToward(from: THREE.Quaternion, to: THREE.Quaternion, t: number, axis: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  _delta.copy(to).multiply(_still.copy(from).invert()); // to = delta * from
  if (_delta.w < 0) _delta.set(-_delta.x, -_delta.y, -_delta.z, -_delta.w);
  const sin = Math.sqrt(Math.max(0, 1 - _delta.w * _delta.w));
  if (sin < 1e-5) return out.copy(to);
  let angle = 2 * Math.acos(clampUnit(_delta.w));
  _about.set(_delta.x / sin, _delta.y / sin, _delta.z / sin);
  if (axis.lengthSq() > 0.5 && angle > AMBIGUOUS_TURN && _about.dot(axis) < 0) {
    _about.negate();
    angle = 2 * Math.PI - angle;
  }
  axis.copy(_about);
  _delta.setFromAxisAngle(_about, angle * t).multiply(from);
  return out.copy(_delta);
}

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
  // A joint folds only so far: flesh meets flesh with about half a radian still between the bones.
  const folded = Math.sqrt(lab * lab + lcb * lcb - 2 * lab * lcb * Math.cos(MIN_JOINT_ANGLE));
  const lat = Math.min(Math.max(_at.length(), folded), reach);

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

  /** Which way the middle joint is out from the line between the two ends, as a unit vector (left as it was for a straight limb). */
  bentToward(out: THREE.Vector3): THREE.Vector3 {
    this.root.getWorldPosition(_a);
    _ac.subVectors(this.end.getWorldPosition(_c), _a);
    _ab.subVectors(this.mid.getWorldPosition(_b), _a);
    _ab.addScaledVector(_ac, -_ab.dot(_ac) / Math.max(_ac.lengthSq(), 1e-8));
    if (_ab.lengthSq() > 1e-6) out.copy(_ab).normalize();
    return out;
  }

  /**
   * The end put on `target` (or as near as the limb goes) with the middle joint out toward `way`, whichever way it was
   * bent before: for a limb all but straight, whose own bend says nothing of which way it should go. Each bone is swung
   * there without being turned about its own length; the end is left turned as `turn`, in the world.
   */
  place(target: THREE.Vector3, way: THREE.Vector3, turn: THREE.Quaternion): void {
    const { root, mid, end } = this;
    // (Again, for what is left: his hips are scaled, so a thigh is not quite as long one way as another, and a turn in the
    // world not quite what it says. Once over missed by up to 2 cm.)
    for (let round = 0; round < 3; round++) {
      root.getWorldPosition(_a);
      mid.getWorldPosition(_b);
      end.getWorldPosition(_c);
      const upper = _ab.subVectors(_b, _a).length();
      const lower = _cb.subVectors(_c, _b).length();
      _at.subVectors(target, _a);
      const far = THREE.MathUtils.clamp(_at.length(), Math.abs(upper - lower) + 0.02, (upper + lower) * 0.999);
      _at.normalize();
      const along = (upper * upper - lower * lower + far * far) / (2 * far);
      _ac.copy(way).addScaledVector(_at, -way.dot(_at)).normalize();
      // Where the joint goes, from the root; then the end from there.
      _axis0.copy(_at).multiplyScalar(along).addScaledVector(_ac, Math.sqrt(Math.max(0, upper * upper - along * along)));
      _axis1.copy(_at).multiplyScalar(far).add(_a);
      rotateBoneWorld(root, _q.setFromUnitVectors(_ab.normalize(), _axis0.normalize()));
      mid.getWorldPosition(_b);
      _cb.subVectors(end.getWorldPosition(_c), _b).normalize();
      rotateBoneWorld(mid, _q.setFromUnitVectors(_cb, _axis1.sub(_b).normalize()));
      if (end.getWorldPosition(_c).distanceToSquared(target) < 1e-7) break;
    }
    setBoneWorldQuaternion(end, turn);
  }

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
