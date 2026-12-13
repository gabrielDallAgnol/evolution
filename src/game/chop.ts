import * as THREE from 'three';
import type { Equipment } from './equipment';
import type { HeroAnimator, ReachSpec } from './heroAnimator';

/**
 * Chopping with a hatchet, in one hand.
 *
 * There is no recorded clip for it, so the stroke is built the way an arm makes it. The whole swing
 * lies in one plane through the shoulder, tipped over by `roll`: 0 comes straight down, more comes
 * round from the right. In that plane the arm turns about the shoulder while the elbow opens, and
 * the axe turns about the hand. Everything is timed from the ground up: the hips go first, then the
 * chest, the arm, and last the axe, which trails behind and whips through as it lands. That is where
 * the blow gets its weight. The axe never leaves the line the fist holds it in: the wrist only cocks
 * and uncocks.
 *
 * Time runs 0..1 over a stroke. The blade lands at CONTACT.
 */

/** How long a whole stroke takes, in seconds (more or less: see `tempo`). */
export const CHOP_SECONDS = 1.0;
export const CONTACT = 0.42;
/** When the arm stops drawing back and comes down. */
export const STRIKE = 0.3;
/** The axe is out of the wood; another stroke may begin. */
export const FREE = 0.66;
/** Where everything is at one moment. Angles are in the plane of the swing, from straight up (0) over the front (90). */
interface Moment {
  /** The arm, shoulder to hand, and how long it is reached out (metres). */
  arm: number;
  reach: number;
  /** The handle. */
  axe: number;
  /** Turn of the chest (left is positive), bend, crouch, and the hips' way forward. */
  twist: number;
  lean: number;
  crouch: number;
  hips: number;
  /** Turn of the hips (left is positive) and how they and the chest are tipped (to the right is positive). */
  hipTurn: number;
  hipTilt: number;
  tilt: number;
  /** The free hand: right, up, forward from between the feet. */
  left: [number, number, number];
}

interface Stroke {
  roll: number;
  /** How far the plane tips down ahead. */
  fall: number;
  back: Moment;
  bite: Moment;
  past: Moment;
}

const across = (roll: number): Stroke => ({
  roll,
  fall: 17,
  back: { arm: 14, reach: 0.31, axe: -46, twist: -0.78, lean: -0.16, crouch: -0.01, hips: -0.1, hipTurn: -0.36, hipTilt: 0.1, tilt: -0.22, left: [-0.2, 1.02, 0.34] },
  bite: { arm: 108, reach: 0.42, axe: 44, twist: 0.42, lean: 0.44, crouch: 0.25, hips: 0.11, hipTurn: 0.26, hipTilt: -0.12, tilt: 0.24, left: [-0.32, 0.86, -0.06] },
  past: { arm: 158, reach: 0.42, axe: 108, twist: 0.78, lean: 0.3, crouch: 0.22, hips: 0.13, hipTurn: 0.42, hipTilt: -0.12, tilt: 0.3, left: [-0.34, 0.9, -0.12] },
});
/**
 * Round from the right and a little down, then flatter, by turns. An axe's edge runs along its handle,
 * so the cut it leaves lies the way the swing does: the rounder the swing, the more level the cut.
 */
const STANDING = [across(50), across(66)];
/** Straight down on something lying. */
const LYING: Stroke = {
  roll: 8,
  fall: 26,
  back: { arm: 8, reach: 0.33, axe: -46, twist: -0.46, lean: -0.22, crouch: -0.02, hips: -0.08, hipTurn: -0.2, hipTilt: 0.06, tilt: -0.14, left: [-0.2, 1.0, 0.34] },
  bite: { arm: 112, reach: 0.42, axe: 64, twist: 0.24, lean: 0.5, crouch: 0.52, hips: 0.06, hipTurn: 0.12, hipTilt: -0.06, tilt: 0.14, left: [-0.27, 0.66, 0.16] },
  past: { arm: 136, reach: 0.4, axe: 88, twist: 0.34, lean: 0.56, crouch: 0.56, hips: 0.06, hipTurn: 0.16, hipTilt: -0.06, tilt: 0.16, left: [-0.28, 0.7, 0.1] },
};

/** Feet this near to where they belong stay put. */
const STAY = 0.13;
/** How much further out to the side than the shoulder the axe is drawn back, clear of the head. */
const WIDE = 0.09;
/** Height a standing tree is cut at. */
const CUT_AT = 0.7;
/** From the hand to the axe's head, and from there to its edge. */
const HEAD = { along: 0.335, edge: 0.147 };
/** The middle of the edge, in the axe's own space. */
export const CUT_EDGE = new THREE.Vector3(HEAD.edge, HEAD.along, 0);
/** The right shoulder, standing straight. */
const SHOULDER = { right: 0.155, up: 1.13 };
/** How far a crouch takes the shoulders down, and a bend takes them forward. */
const CROUCH_DROP = 0.44;
const BEND = 0.36;

/** The parts of the body that move with weight of their own: they run on past where they are going, and come back. */
const BODY = ['twist', 'lean', 'crouch', 'hips', 'hipTurn', 'hipTilt', 'tilt'] as const;
type BodyPart = (typeof BODY)[number];
/** How tightly each is held (per second), and how soon it stops swinging (1: without swinging at all). */
const HELD: Record<BodyPart, [number, number]> = {
  hips: [26, 0.6],
  hipTurn: [26, 0.5],
  hipTilt: [22, 0.45],
  crouch: [24, 0.5],
  twist: [27, 0.5],
  tilt: [21, 0.42],
  lean: [24, 0.48],
};

const rad = THREE.MathUtils.degToRad;
const lerp = THREE.MathUtils.lerp;
const ramp = (t: number, a: number, b: number) => THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);

interface Placed {
  hand: THREE.Vector3;
  /** The axe's own turn: handle along Y, edge toward X. */
  turn: THREE.Quaternion;
  edge: THREE.Vector3;
}

export interface ChopFrame {
  reaches: ReachSpec[];
  feet: { left: THREE.Vector3; right: THREE.Vector3; weight: number };
  hipShift: THREE.Vector3;
  twist: number;
  lean: number;
  crouch: number;
  trunk: { hipTurn: number; hipTilt: number; tilt: number; nod: number };
}

export class Chop {
  /** This stroke's own pace: no two are quite alike. */
  tempo = 1;
  private body: Record<BodyPart, number> = { twist: 0, lean: 0, crouch: 0, hips: 0, hipTurn: 0, hipTilt: 0, tilt: 0 };
  private speed: Record<BodyPart, number> = { ...this.body };
  private left = new THREE.Vector3(-0.24, 0.78, 0.08);
  private leftSpeed = new THREE.Vector3();
  private nod = { at: 0, speed: 0 };
  private struck = false;
  /** Where the axe is wanted now, in the world. */
  readonly at = { hand: new THREE.Vector3(), turn: new THREE.Quaternion() };
  private stroke: Stroke = STANDING[0];
  private bites = false;
  private weight = 0;
  private time = 0;
  private swinging = false;
  private started = false;
  /** How things stood when the stroke began. */
  private from: Moment & { hand: THREE.Vector3; turn: THREE.Quaternion } = { ...STANDING[0].back, hand: new THREE.Vector3(), turn: new THREE.Quaternion() };
  private now: Moment = { ...STANDING[0].back };
  private chained = false;
  private feetFrom = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  private feetTo = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  private feet = { left: new THREE.Vector3(), right: new THREE.Vector3(), weight: 0 };
  private hipShift = new THREE.Vector3();
  /** What the arm makes up so that the feet need not move. */
  private shift = new THREE.Vector3();
  private right = new THREE.Vector3();
  private fwd = new THREE.Vector3();
  private placed: Placed = { hand: new THREE.Vector3(), turn: new THREE.Quaternion(), edge: new THREE.Vector3() };
  private grip = new THREE.Quaternion();
  private gripAt = new THREE.Vector3();
  private leftAt = new THREE.Vector3();

  constructor(
    private equipment: Equipment,
    private animator: HeroAnimator
  ) {}

  /** The arm is still busy with it, if only letting go. */
  get active(): boolean {
    return this.swinging || this.weight > 0.01;
  }

  /**
   * Begin a stroke at some wood (`hit` is the near side of it, `round` its radius if it is a standing
   * trunk), facing `yaw`. Returns where the feet belong, which is only ever nearer or further, never off
   * to a side: the blade bites a round trunk wherever it meets it. Near enough already, the feet stay
   * where they are and the arm makes up the difference, so one stroke after another is made from one spot.
   * `lowAt` is the top of something lying on the ground.
   */
  begin(hit: THREE.Vector3 | null, round: number, body: THREE.Vector3, yaw: number, step: number, lowAt: number | null): THREE.Vector2 {
    this.chained = this.active;
    this.stroke = structuredClone(lowAt !== null ? LYING : STANDING[step % 2]);
    // Nobody swings twice the same: a little higher or flatter, wound up more or less, quicker or slower.
    const give = (by: number) => (Math.random() - 0.5) * 2 * by;
    this.tempo = 1 + give(0.07);
    this.stroke.roll += give(5);
    this.stroke.back.arm += give(7);
    this.stroke.back.axe += give(8);
    const wind = 1 + give(0.16);
    for (const part of ['twist', 'hipTurn', 'tilt'] as const) this.stroke.back[part] *= wind;
    this.struck = false;
    this.bites = hit !== null;
    this.setFrame(yaw);

    // Work back from the edge: it must come to the wood, so that says where to stand and how low to go.
    const { bite } = this.stroke;
    const origin = new THREE.Vector3();
    const edge = this.place(bite, origin).edge;
    const wanted = lowAt ?? CUT_AT;
    for (let i = 0; i < 4; i++) {
      bite.crouch = THREE.MathUtils.clamp(bite.crouch + (edge.y - wanted) / CROUCH_DROP, 0.1, lowAt !== null ? 0.95 : 0.3);
      this.place(bite, origin);
    }
    const stand = new THREE.Vector2(body.x, body.z);
    this.shift.set(0, 0, 0);
    if (hit) {
      const sunk = 0;
      const out = edge.dot(this.fwd);
      const side = edge.dot(this.right);
      // How much further back the bark is where the blade meets it than in the middle of the trunk.
      const bend = round > 0 ? round - Math.sqrt(Math.max(0, round * round - Math.min(Math.abs(side), round * 0.7) ** 2)) : 0;
      const near = _v.set(hit.x - body.x, 0, hit.z - body.z).dot(this.fwd);
      const step = near + bend + sunk - out;
      if (Math.abs(step) > STAY) stand.addScaledVector(_w.set(this.fwd.x, this.fwd.z), step);
      else this.shift.copy(this.fwd).multiplyScalar(step);
      // Too far round a thin trunk, the arm brings it in.
      if (round > 0 && Math.abs(side) > round * 0.7) this.shift.addScaledVector(this.right, Math.sign(side) * round * 0.7 - side);
    }

    const held = this.equipment.heldObject();
    if (held) {
      held.updateWorldMatrix(true, false);
      held.getWorldPosition(this.from.hand).sub(body);
      held.getWorldQuaternion(this.from.turn);
    }
    Object.assign(this.from, this.chained ? this.now : { ...this.stroke.back, twist: 0, lean: 0, crouch: 0, hips: 0, hipTurn: 0, hipTilt: 0, tilt: 0, left: [-0.24, 0.78, 0.08] });
    if (!this.chained) {
      for (const part of BODY) this.body[part] = this.speed[part] = 0;
      this.left.set(-0.24, 0.78, 0.08);
      this.leftSpeed.set(0, 0, 0);
      this.nod.at = this.nod.speed = 0;
    }
    this.started = true;
    this.swinging = true;
    this.time = 0;
    // The way of the axe is given here, clear of the body; only the arms are kept out of it.
    this.animator.setRider('right', null);

    // Left foot ahead, right foot back: something to swing from.
    const spread = lowAt !== null ? { left: [-0.15, 0.1], right: [0.16, -0.13] } : { left: [-0.12, 0.19], right: [0.14, -0.16] };
    for (const side of ['left', 'right'] as const) {
      this.animator.anklePoint(side, this.feetFrom[side]);
      const [r, f] = spread[side];
      this.feetTo[side].set(stand.x, body.y + 0.085, stand.y).addScaledVector(this.right, r).addScaledVector(this.fwd, f);
    }
    return stand;
  }

  /** Let go: the arm goes back to whatever else it was doing. */
  end(): void {
    this.swinging = false;
  }

  private setFrame(yaw: number): void {
    this.right.set(-Math.cos(yaw), 0, Math.sin(yaw));
    this.fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
  }

  /** The hand and the axe at a moment, for someone standing at `position`. */
  private place(m: Moment, position: THREE.Vector3): Placed {
    const { right, fwd, placed, stroke } = this;
    // The shoulder goes with the chest.
    const shoulder = _a
      .copy(position)
      .addScaledVector(right, SHOULDER.right * Math.cos(m.twist) + BEND * Math.sin(m.tilt))
      .addScaledVector(fwd, SHOULDER.right * Math.sin(m.twist) + BEND * Math.sin(m.lean) + m.hips);
    shoulder.y += SHOULDER.up - m.crouch * CROUCH_DROP - BEND * (1 - Math.cos(m.lean)) + SHOULDER.right * Math.sin(m.tilt);
    // The plane of the swing: where it starts from (up and over to the right) and where it goes (ahead and down).
    const roll = rad(stroke.roll);
    const fall = rad(stroke.fall);
    const ahead = _b.copy(fwd).multiplyScalar(Math.cos(fall)).addScaledVector(_UP, -Math.sin(fall));
    const over = _c.copy(_UP).multiplyScalar(Math.cos(roll)).addScaledVector(right, Math.sin(roll));
    over.addScaledVector(ahead, -over.dot(ahead)).normalize();
    const at = (angle: number, out: THREE.Vector3) => out.copy(over).multiplyScalar(Math.cos(rad(angle))).addScaledVector(ahead, Math.sin(rad(angle)));

    placed.hand.copy(shoulder).addScaledVector(at(m.arm, _v), m.reach);
    const handle = at(m.axe, _y);
    const edge = at(m.axe + 90, _x);
    placed.turn.setFromRotationMatrix(_m.makeBasis(edge, handle, _z.crossVectors(edge, handle)));
    placed.edge.copy(placed.hand).addScaledVector(handle, HEAD.along).addScaledVector(edge, HEAD.edge);
    return placed;
  }

  /** Between two moments, each part going at its own pace: the hips first, the axe last. */
  private between(a: Moment, b: Moment, k: { hips: number; chest: number; arm: number; axe: number }): Moment {
    const n = this.now;
    n.hips = lerp(a.hips, b.hips, k.hips);
    n.crouch = lerp(a.crouch, b.crouch, k.hips);
    n.hipTurn = lerp(a.hipTurn, b.hipTurn, k.hips);
    n.hipTilt = lerp(a.hipTilt, b.hipTilt, k.hips);
    n.tilt = lerp(a.tilt, b.tilt, k.chest);
    n.twist = lerp(a.twist, b.twist, k.chest);
    n.lean = lerp(a.lean, b.lean, k.chest);
    n.arm = lerp(a.arm, b.arm, k.arm);
    n.reach = lerp(a.reach, b.reach, k.arm);
    n.axe = lerp(a.axe, b.axe, k.axe);
    n.left = [0, 1, 2].map((i) => lerp(a.left[i], b.left[i], k.chest)) as [number, number, number];
    return n;
  }

  update(dt: number, time: number, position: THREE.Vector3, yaw: number): ChopFrame | null {
    if (!this.started) return null;
    this.weight = THREE.MathUtils.clamp(this.weight + (this.swinging && time < 0.8 ? dt / 0.09 : -dt / 0.28), 0, 1);
    if (this.swinging) this.time = time;
    else if (this.weight <= 0) {
      this.started = false;
      this.animator.setRider('right', this.equipment.heldObject());
      return null;
    }
    this.setFrame(yaw);
    const { stroke, from, at } = this;
    const { back, bite, past } = stroke;
    const t = this.time;
    const same = (k: number) => ({ hips: k, chest: k, arm: k, axe: k });

    if (t < STRIKE) {
      // Drawn back: off quickly, slowing to the top. The axe swings back past the hand and hangs there.
      const k = 1 - (1 - ramp(t, 0, STRIKE)) ** 2.2;
      this.between(from, back, { hips: ramp(t, 0, 0.2) ** 0.8, chest: k, arm: k, axe: THREE.MathUtils.smootherstep(t, 0.02, STRIKE) });
      // A dip first, to push up from.
      this.now.crouch += Math.sin(Math.PI * ramp(t, 0, 0.17)) * 0.11;
      this.place(this.now, position);
      if (!this.chained) {
        // From wherever the arm had it, onto the line of the swing.
        at.hand.copy(from.hand).add(position).lerp(this.placed.hand, k);
        at.turn.copy(from.turn).slerp(this.placed.turn, k);
      } else {
        at.hand.copy(this.placed.hand);
        at.turn.copy(this.placed.turn);
      }
      // Round the outside of the head, not past the ear.
      at.hand.addScaledVector(this.right, WIDE * k + 0.13 * Math.sin(Math.PI * k));
    } else {
      if (t < CONTACT) {
        // Each sets off a little after the one below it, and each is fastest as it arrives.
        const go = (start: number, power: number) => ramp(t, start, CONTACT) ** power;
        this.between(back, bite, {
          hips: Math.sin((ramp(t, STRIKE - 0.03, CONTACT - 0.04) * Math.PI) / 2),
          chest: THREE.MathUtils.smoothstep(t, STRIKE - 0.02, CONTACT - 0.01),
          arm: go(STRIKE, 1.7),
          axe: go(STRIKE + 0.03, 2.5),
        });
      } else if (this.bites) {
        // Stopped dead in the wood while the body still settles onto it, then levered out and drawn back.
        const settle = Math.exp(-(t - CONTACT) * 26);
        const out = THREE.MathUtils.smoothstep(t, 0.52, 0.78);
        this.between(bite, back, { hips: out * 0.5, chest: out * 0.55, arm: out * 0.5, axe: out * 0.42 });
        this.now.crouch += (1 - settle) * 0.05 * (1 - out);
        this.now.axe += Math.sin((t - CONTACT) * 230) * settle * 3 - Math.sin(ramp(t, 0.49, 0.58) * Math.PI) * 9;
      } else {
        // Nothing in the way: the weight of it carries the arm on round and the body after it.
        const on = 1 - (1 - ramp(t, CONTACT, 0.6)) ** 2.4;
        this.between(bite, past, same(on));
        if (t > 0.6) this.between(past, back, same(THREE.MathUtils.smoothstep(t, 0.6, 0.9) * 0.55));
      }
      this.place(this.now, position);
      at.hand.copy(this.placed.hand);
      at.turn.copy(this.placed.turn);
      const landing = t < CONTACT ? THREE.MathUtils.smoothstep(t, STRIKE, CONTACT) : 1 - THREE.MathUtils.smoothstep(t, 0.52, 0.78);
      at.hand.addScaledVector(this.shift, landing);
      if (t < CONTACT) at.hand.addScaledVector(this.right, WIDE * (1 - THREE.MathUtils.smoothstep(t, STRIKE, CONTACT - 0.01)));
    }

    const w = THREE.MathUtils.smoothstep(this.weight, 0, 1);
    // ----- Feet: one steps to its place, then the other, and there they stay -----
    for (const [side, start] of [['left', 0.02], ['right', 0.1]] as const) {
      const k = THREE.MathUtils.smoothstep(t, start, start + 0.16);
      const far = this.feetFrom[side].distanceTo(this.feetTo[side]);
      this.feet[side].lerpVectors(this.feetFrom[side], this.feetTo[side], k);
      this.feet[side].y += Math.sin(Math.PI * k) * Math.min(0.07, far * 0.4);
    }
    this.follow(dt, t);
    const { body } = this;
    // Up on the toes at the top of the swing, and the back heel off the ground as the weight leaves it.
    const top = Math.max(0, Math.sin(Math.PI * ramp(t, 0.12, 0.36)));
    this.feet.left.y += 0.035 * top;
    this.feet.right.y += 0.06 * ramp(body.hips, 0.01, 0.1) + 0.015 * top;
    this.feet.weight = w;
    this.hipShift.copy(this.fwd).multiplyScalar(body.hips);

    return {
      reaches: this.hands(w, position),
      feet: this.feet,
      hipShift: this.hipShift,
      twist: body.twist * w,
      lean: body.lean * w,
      crouch: body.crouch * w,
      trunk: { hipTurn: body.hipTurn, hipTilt: body.hipTilt, tilt: body.tilt * w, nod: this.nod.at * w },
    };
  }

  /** The body goes after where it is sent like the heavy thing it is, and is shaken when the axe stops. */
  private follow(dt: number, t: number): void {
    const step = Math.min(dt, 1 / 30);
    if (!this.struck && t >= CONTACT) {
      this.struck = true;
      if (this.bites) {
        // The axe has stopped and the body has not: it folds over the blow, and is thrown back by it.
        this.speed.twist -= 4.2;
        this.speed.lean += 2.6;
        this.speed.crouch += 2.4;
        this.speed.tilt += 1.6;
        this.speed.hipTurn -= 1.4;
        this.nod.speed += 4.5;
        this.leftSpeed.add(_v.set(-0.6, 0.9, -0.8));
      }
    }
    for (const part of BODY) {
      const [held, settle] = HELD[part];
      this.speed[part] += ((this.now[part] - this.body[part]) * held * held - 2 * settle * held * this.speed[part]) * step;
      this.body[part] += this.speed[part] * step;
    }
    this.nod.speed += (-this.nod.at * 20 * 20 - 2 * 0.4 * 20 * this.nod.speed) * step;
    this.nod.at += this.nod.speed * step;
    // The free arm is loose: it trails the chest and swings on after it.
    _a.set(...this.now.left).sub(this.left).multiplyScalar(15 * 15).addScaledVector(this.leftSpeed, -2 * 0.42 * 15);
    this.leftSpeed.addScaledVector(_a, step);
    this.left.addScaledVector(this.leftSpeed, step);
  }

  private hands(weight: number, position: THREE.Vector3): ReachSpec[] {
    const held = this.equipment.heldObject();
    const hand = this.animator.handBone('right');
    if (!held || !hand) return [];
    // How the hand must be turned for the axe in it to lie as wanted: the axe itself stays in the fist.
    hand.updateWorldMatrix(true, false);
    held.updateWorldMatrix(true, false);
    held.getWorldQuaternion(this.grip);
    hand.getWorldQuaternion(_q);
    this.grip.invert().multiply(_q).premultiply(this.at.turn);
    hand.worldToLocal(held.getWorldPosition(this.gripAt));
    const { left, body } = this;
    this.leftAt.copy(position).addScaledVector(this.right, left.x).addScaledVector(this.fwd, left.z + body.hips);
    this.leftAt.y += left.y - body.crouch * CROUCH_DROP;
    return [
      { hand: 'right', target: this.at.hand, weight, grip: this.grip, at: this.gripAt, follow: false },
      { hand: 'left', target: this.leftAt, weight: weight * 0.85, follow: false },
    ];
  }
}

const _UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _w = new THREE.Vector2();
const _v = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
