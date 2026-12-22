/**
 * Joining one animation to the next by inertia (David Bollo, "Inertialization", GDC 2018), in place of a cross-fade.
 *
 * At a join the new animation plays whole from its first frame. What is kept of the old one is only how far each bone
 * was from where the new one has it, and how fast it was going: that difference is laid over the new animation and
 * taken away along a curve that starts with the bone's own speed and ends at rest (a fifth-degree curve, with no jump
 * of speed or of push at either end). So the body carries on from the pose and the speed it had, and no frame is a
 * mixture of two moves.
 *
 * The speed that counts is the body's less the new animation's own, and the new animation's speed is not known until it
 * has played two frames. So on the frame of the join the body goes on for one frame as it was going, and the difference
 * is measured on the next.
 *
 * Use: each frame, after the animations have written the bones, call `apply(dt)`; call `begin(seconds)` before it on a
 * frame where the animations changed at once (their weights were not faded). docs/hero-moves.md.
 */
import * as THREE from 'three';

const _q = new THREE.Quaternion();
const _inv = new THREE.Quaternion();
const _back = new THREE.Quaternion();
const _axis = new THREE.Vector3();
const _v = new THREE.Vector3();

/** One number's way to nothing: from `x0` (never negative) going at `v0`, at rest by `seconds`. */
interface Curve {
  x0: number;
  v0: number;
  a0: number;
  A: number;
  B: number;
  C: number;
  t1: number;
}
const still = (): Curve => ({ x0: 0, v0: 0, a0: 0, A: 0, B: 0, C: 0, t1: 0 });

/**
 * How far past its place at the join a part may be carried by the speed it had, before it comes back (radians). The hips
 * are not carried so: it changed no kink, and going down as he lay, they took him 4 cm into the ground as he got up.
 */
const CARRY = 0.3;
/** A curve begun with nothing to make up at one unit a second goes this far off at its furthest, for each second it lasts. */
const CARRY_SHARE = 0.196;

function setCurve(c: Curve, x0: number, v0: number, seconds: number, carry: number): void {
  // Going away from where it is wanted, it goes on for a moment, slows and comes back, no further off than `carry`.
  // (Stopped dead there, a foot in mid-swing changed its step by 24 cm from one frame to the next as a roll began.)
  if (v0 > 0) v0 = Math.min(v0, carry / (CARRY_SHARE * Math.max(seconds, 1e-3)));
  let t1 = seconds;
  // And coming in fast, it arrives sooner, so that it does not go past.
  if (v0 < 0) t1 = Math.min(t1, (-5 * x0) / v0);
  if ((x0 < 1e-6 && v0 <= 0) || t1 < 1e-4) {
    c.t1 = 0;
    return;
  }
  const a0 = Math.max(0, (-8 * v0 * t1 - 20 * x0) / (t1 * t1));
  const t2 = t1 * t1;
  c.x0 = x0;
  c.v0 = v0;
  c.a0 = a0;
  c.A = -(a0 * t2 + 6 * v0 * t1 + 12 * x0) / (2 * t2 * t2 * t1);
  c.B = (3 * a0 * t2 + 16 * v0 * t1 + 30 * x0) / (2 * t2 * t2);
  c.C = -(3 * a0 * t2 + 12 * v0 * t1 + 20 * x0) / (2 * t2 * t1);
  c.t1 = t1;
}
const curveAt = (c: Curve, t: number): number => (t >= c.t1 ? 0 : ((((c.A * t + c.B) * t + c.C) * t + c.a0 / 2) * t + c.v0) * t + c.x0);

export class InertialBlend {
  /** The bones' turns as they were shown last frame and the frame before (x, y, z, w each). */
  private shown: Float32Array;
  private before: Float32Array;
  private axes: Float32Array;
  /** The new animation's pose on the frame of the join, kept for the frame after (and its hips). */
  private first: Float32Array;
  private hipsFirst = new THREE.Vector3();
  /** Seconds the join asked on the last frame is to take, measured on this one; 0 when none. */
  private pending = 0;
  private curves: Curve[];
  private hipsShown = new THREE.Vector3();
  private hipsBefore = new THREE.Vector3();
  private hipsWay = new THREE.Vector3();
  private hipsCurve = still();
  /** Frames of what was shown that are kept (two are needed to know a speed). */
  private kept = 0;
  private lastDt = 1 / 60;
  /** Seconds since the join, and the longest any bone takes; nothing is laid over once past it. */
  private t = 0;
  private longest = 0;
  private wanted = 0;
  /** The least each bone is to take over the next join, in seconds; 0 for as long as the rest. */
  private own: Float32Array;

  constructor(private bones: THREE.Bone[], private hips: THREE.Bone | null) {
    this.shown = new Float32Array(bones.length * 4);
    this.before = new Float32Array(bones.length * 4);
    this.axes = new Float32Array(bones.length * 3);
    this.first = new Float32Array(bones.length * 4);
    this.curves = bones.map(still);
    this.own = new Float32Array(bones.length);
  }

  /** On a frame of a join: these bones are given longer for it than the rest (an arm in the middle of a stroke, as he rolls out of it). */
  linger(bones: ReadonlySet<THREE.Object3D>, seconds: number): void {
    for (let i = 0; i < this.bones.length; i++) if (bones.has(this.bones[i])) this.own[i] = Math.max(this.own[i], seconds);
  }

  /** The bones were moved again after `apply`: this is what is shown, and what a join goes on from. */
  note(): void {
    for (let i = 0; i < this.bones.length; i++) this.bones[i].quaternion.toArray(this.shown, i * 4);
  }

  /**
   * The animations changed at once this frame: come to the new one over this long. The shortest asked in a frame counts:
   * a blow that takes the whole body in 0.06 s with a change of stance under it (0.3 s) is the blow's. (With the longest,
   * a knock-down's arm took 0.3 s to come round and went 10 cm through the chest on its way.)
   */
  begin(seconds: number): void {
    this.wanted = this.wanted > 0 ? Math.min(this.wanted, seconds) : seconds;
  }

  /** Forget what was shown (he was put somewhere else, or his body changed): the next frames are shown as the animations have them. */
  reset(): void {
    this.kept = 0;
    this.longest = 0;
    this.wanted = 0;
    this.pending = 0;
    this.own.fill(0);
  }

  /** True while a join is still being come out of. */
  get busy(): boolean {
    return this.t < this.longest;
  }

  /**
   * After the animations have written the bones: lay over them what is left of the last join, and keep what is shown.
   * True when it moved a bone (their places in the world are then out of date).
   */
  apply(dt: number): boolean {
    if (dt <= 1e-5) return false;
    let moved = false;
    if (this.wanted > 0 && this.kept >= 2) {
      // The frame of the join: keep the new animation's pose, and show the body gone on one frame as it was going.
      const far = dt / this.lastDt;
      this.bones.forEach((bone, i) => {
        bone.quaternion.toArray(this.first, i * 4);
        _q.fromArray(this.shown, i * 4);
        _back.fromArray(this.before, i * 4).invert().premultiply(_q);
        bone.quaternion.identity().slerp(_back, far).multiply(_q);
      });
      if (this.hips) {
        this.hipsFirst.copy(this.hips.position);
        this.hips.position.copy(this.hipsShown).addScaledVector(_v.subVectors(this.hipsShown, this.hipsBefore), far);
      }
      this.pending = this.wanted;
      this.longest = 0;
      moved = true;
    } else if (this.pending > 0) {
      this.join(this.pending);
      this.pending = 0;
      this.own.fill(0);
    }
    this.wanted = 0;
    if (this.t < this.longest) {
      moved = true;
      this.t += dt;
      const t = this.t;
      this.bones.forEach((bone, i) => {
        const x = curveAt(this.curves[i], t);
        if (x <= 0) return;
        _axis.fromArray(this.axes, i * 3);
        bone.quaternion.premultiply(_q.setFromAxisAngle(_axis, x));
      });
      const x = curveAt(this.hipsCurve, t);
      if (this.hips && x > 0) this.hips.position.addScaledVector(this.hipsWay, x);
    }
    this.before.set(this.shown);
    this.bones.forEach((bone, i) => bone.quaternion.toArray(this.shown, i * 4));
    if (this.hips) {
      this.hipsBefore.copy(this.hipsShown);
      this.hipsShown.copy(this.hips.position);
    }
    this.lastDt = dt;
    this.kept = Math.min(2, this.kept + 1);
    return moved;
  }

  /**
   * The frame after a join. Measure, bone by bone, how far what was shown on the frame of the join is from what the new
   * animation had then, and how fast that was closing: against the new animation a frame earlier still, which is taken
   * to be as far behind its first frame as its second is ahead.
   */
  private join(seconds: number): void {
    const dt = this.lastDt;
    this.longest = 0;
    this.t = 0;
    this.bones.forEach((bone, i) => {
      const c = this.curves[i];
      // The turn from the new animation's first pose to the one shown: about `axis`, by `x0`.
      _inv.fromArray(this.first, i * 4).invert();
      _q.fromArray(this.shown, i * 4).multiply(_inv);
      if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
      const sin = Math.hypot(_q.x, _q.y, _q.z);
      const x0 = 2 * Math.atan2(sin, _q.w);
      if (sin < 1e-6) {
        c.t1 = 0;
        return;
      }
      _axis.set(_q.x / sin, _q.y / sin, _q.z / sin);
      _axis.toArray(this.axes, i * 3);
      // The same a frame earlier, about the same axis: the difference is its speed.
      _back.fromArray(this.first, i * 4).multiply(_q.copy(bone.quaternion).invert()).multiply(_inv.invert()).invert();
      _q.fromArray(this.before, i * 4).multiply(_back);
      let earlier = 2 * Math.atan2(_q.x * _axis.x + _q.y * _axis.y + _q.z * _axis.z, _q.w);
      if (earlier > Math.PI) earlier -= 2 * Math.PI;
      else if (earlier < -Math.PI) earlier += 2 * Math.PI;
      setCurve(c, x0, (x0 - earlier) / dt, Math.max(seconds, this.own[i]), CARRY);
      this.longest = Math.max(this.longest, c.t1);
    });
    if (this.hips) {
      _v.subVectors(this.hipsShown, this.hipsFirst);
      const x0 = _v.length();
      if (x0 < 1e-6) this.hipsCurve.t1 = 0;
      else {
        this.hipsWay.copy(_v).divideScalar(x0);
        // (The new animation's hips a frame before its first: first - (now - first).)
        const earlier = _v.copy(this.hipsBefore).sub(this.hipsFirst).add(this.hips.position).sub(this.hipsFirst).dot(this.hipsWay);
        setCurve(this.hipsCurve, x0, (x0 - earlier) / dt, seconds, 0);
        this.longest = Math.max(this.longest, this.hipsCurve.t1);
      }
    }
  }
}
