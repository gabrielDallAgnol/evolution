import * as THREE from 'three';
import { rotateBoneWorld } from './ik';

/**
 * A deep fold at the waist shared with the hips and the rest of the back (docs/character-checks.md, "The weights fitted
 * to his own poses").
 *
 * What bends him forward for a thing on the ground (the lean asked for, then the reach that goes after it) turned the
 * back's lowest joint and little else: 59 degrees in one place, and his belly folded flat along a line. A person tips the pelvis first and rounds the back. Here what is past DEEP in
 * that joint is given, HIPS of it to the pelvis, turning over the thighs, and the rest to the two joints above.
 *
 * His thighs, legs and feet stay where they were, and his chest and head as they were turned; the head and chest end
 * 5 to 6 cm from where they were, picking a thing off the ground. A bend under DEEP (standing, walking, running, a strike) is not touched. It has no memory
 * and no time in it: the same pose in gives the same pose out, at any number of frames a second.
 */
/** The most the lowest joint bends before it is shared, in radians. */
const DEEP = 0.44;
/** Over how much more it comes in, so that it starts with no corner. */
const EASE = 0.3;
/** Of what is past it: to the hips, to Spine1 and to Spine2. */
const HIPS = 0.58;
const MIDDLE = 0.3;
const UPPER = 0.12;

const _axis = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _hips = new THREE.Quaternion();
const _spine = new THREE.Quaternion();
const _mid = new THREE.Vector3();
const _to = new THREE.Vector3();

export class BackBend {
  /** The lowest joint's turn over the hips in the bind pose, and his left, in the hips' own frame. */
  private readonly rest = new THREE.Quaternion();
  private readonly left = new THREE.Vector3();

  /** Made in the bind pose, where the back is straight. */
  constructor(private readonly hips: THREE.Object3D, private readonly spine: THREE.Object3D, private readonly middle: THREE.Object3D, private readonly upper: THREE.Object3D, private readonly thighs: [left: THREE.Object3D, right: THREE.Object3D]) {
    this.rest.copy(spine.quaternion).invert();
    this.left.subVectors(thighs[0].getWorldPosition(_mid), thighs[1].getWorldPosition(_to)).normalize();
    this.left.applyQuaternion(hips.getWorldQuaternion(_hips).invert());
  }

  /** How far the lowest joint bends forward now, in radians. */
  bend(): number {
    _spine.multiplyQuaternions(this.spine.quaternion, this.rest);
    const about = _spine.x * this.left.x + _spine.y * this.left.y + _spine.z * this.left.z;
    return 2 * Math.atan2(_spine.w < 0 ? -about : about, Math.abs(_spine.w));
  }

  /** Share it. Returns how much was taken off the lowest joint, 0 when nothing was done. */
  apply(): number {
    const over = this.bend() - DEEP;
    if (over <= 0) return 0;
    const past = over < EASE ? (over * over) / (2 * EASE) : over - EASE / 2;
    const { hips, thighs } = this;
    _axis.copy(this.left).applyQuaternion(hips.getWorldQuaternion(_hips));
    this.between(_mid);
    rotateBoneWorld(hips, _q.setFromAxisAngle(_axis, past * HIPS));
    for (const thigh of thighs) rotateBoneWorld(thigh, _q.setFromAxisAngle(_axis, -past * HIPS));
    // The pelvis turns over the hip joints, not about its own place above them.
    this.between(_to);
    _to.subVectors(_mid, _to).add(hips.getWorldPosition(_mid));
    hips.position.copy(hips.parent!.worldToLocal(_to));
    hips.updateWorldMatrix(false, true);
    rotateBoneWorld(this.spine, _q.setFromAxisAngle(_axis, -past));
    rotateBoneWorld(this.middle, _q.setFromAxisAngle(_axis, past * MIDDLE));
    rotateBoneWorld(this.upper, _q.setFromAxisAngle(_axis, past * UPPER));
    return past;
  }

  /** Halfway between the two hip joints. */
  private between(out: THREE.Vector3): void {
    out.setFromMatrixPosition(this.thighs[0].matrixWorld);
    const m = this.thighs[1].matrixWorld.elements;
    out.x = (out.x + m[12]) / 2;
    out.y = (out.y + m[13]) / 2;
    out.z = (out.z + m[14]) / 2;
  }
}
