import * as THREE from 'three';

/**
 * How a tool turns over between the way it is held for use and the way it hangs on the body, as
 * the hand puts it away or takes it (docs/hero-moves.md, "Changing tools").
 *
 * The tool's own turn is planned, in the space of the hero's trunk: from how the arm at rest
 * would have it, to how it hangs, all one way round. The hand only brings its fist into line with
 * the handle, by the shorter way, and what is left over is made up in the fingers in the same
 * frame, after the arm has been posed. (Planned the other way about, the hand turned as far as the
 * wrist let it and the fingers made up the rest from where the hand had been one frame before: every
 * start and stop of the wrist showed in the blade, up to 26 degrees in one frame, and 115 at a run
 * where the two ways round came out equal.)
 */

/** Turned further over than this (radians), either way round will do, and the way whose blade passes clear of the body is taken. */
const EITHER_WAY = 1.9;
const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();

export class ToolTurn {
  /** How the tool lies on the hand, held for use. */
  private readonly grip = new THREE.Quaternion();
  /** How the tool hangs, and how the arm at rest would have it, both in the trunk's space. */
  private readonly hung = new THREE.Quaternion();
  private readonly atRest = new THREE.Quaternion();
  /** How the arm at rest had the hand when it set off. */
  private readonly setOff = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();
  private leaving = false;
  /** Taken blade up or blade down: whichever is nearer when the reach begins, and the same to its end. */
  private sense = 0;
  /** How far over the tool is (0 as held, 1 as it hangs), and how far that is the plan's and not the hand's. */
  over = 0;
  planned = 0;

  /** Forget the last change. */
  reset(): void {
    this.sense = 0;
    this.over = this.planned = 0;
    this.axis.set(0, 0, 0);
  }

  /**
   * How the hand is to be turned at the tool, in the trunk's space, into `out`: as the arm at rest has
   * it (`rest`), brought round only as far as the fist needs to lie along the handle. How the arm has it is
   * noted when the hand sets off and when it comes away (`leaving`), and not followed between: an arm
   * swings through half a circle at a run, and the shorter way round for the tool changed in the middle of the
   * turn (112 degrees in a frame).
   */
  hand(hung: THREE.Quaternion, rest: THREE.Quaternion, grip: THREE.Quaternion, leaving: boolean, out: THREE.Quaternion): THREE.Quaternion {
    this.hung.copy(hung);
    this.grip.copy(grip);
    if (this.sense === 0) this.setOff.copy(rest);
    if (this.sense === 0 || leaving !== this.leaving) {
      // (The hand keeps the turn it took hold with till it has let go of it: noted afresh as it came away, it went
      // round by 50 degrees in the frame the tool changed hands.)
      this.atRest.copy(rest).multiply(grip);
      this.leaving = leaving;
      this.axis.set(0, 0, 0);
    }
    const fist = _v.copy(UP).applyQuaternion(_q.copy(this.setOff).multiply(grip));
    const handle = _v2.copy(UP).applyQuaternion(hung);
    if (this.sense === 0) this.sense = fist.dot(handle) < 0 ? -1 : 1;
    return out.setFromUnitVectors(fist, handle.multiplyScalar(this.sense)).multiply(this.setOff);
  }

  /**
   * The tool's turn in the world, into `out`, with the hand posed: `trunk` and `hand` are how those two
   * are turned in the world this frame.
   */
  tool(trunk: THREE.Quaternion, hand: THREE.Quaternion, out: THREE.Quaternion): THREE.Quaternion {
    this.turnOver(_q);
    _q.premultiply(trunk);
    return out.copy(_q2.copy(hand).multiply(this.grip)).slerp(_q3.copy(_q), this.planned);
  }

  /** How the tool lies at `over`, by the plan alone, in the trunk's space. */
  private turnOver(out: THREE.Quaternion): void {
    _q2.copy(this.hung).multiply(_q3.copy(this.atRest).invert());
    if (_q2.w < 0) _q2.set(-_q2.x, -_q2.y, -_q2.z, -_q2.w);
    const sin = Math.sqrt(Math.max(1e-10, 1 - _q2.w * _q2.w));
    let angle = 2 * Math.acos(Math.min(1, _q2.w));
    _v.set(_q2.x / sin, _q2.y / sin, _q2.z / sin);
    if (this.axis.lengthSq() < 0.5) {
      // Which way round is settled once: turned right over, the blade could as well swing in through the trunk as out
      // past the hip, and it swung in for some moments of a stride (10 cm of it in the back).
      this.axis.copy(_v);
      if (angle > EITHER_WAY && this.outward(_v, angle / 2) < this.outward(_v, angle / 2 - Math.PI)) this.axis.negate();
    }
    if (_v.dot(this.axis) < 0) {
      _v.negate();
      angle = 2 * Math.PI - angle;
    }
    this.axis.copy(_v);
    out.setFromAxisAngle(_v, angle * this.over).multiply(this.atRest);
  }

  /** How far out to his right, and ahead, the blade points when turned so far about an axis. */
  private outward(axis: THREE.Vector3, angle: number): number {
    _v2.copy(UP).applyQuaternion(this.atRest).applyAxisAngle(axis, angle);
    return -_v2.x + 0.4 * _v2.z;
  }
}
