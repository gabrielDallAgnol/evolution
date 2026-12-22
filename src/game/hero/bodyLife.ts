import * as THREE from 'three';

/**
 * What a body does by itself, laid over standing, walking and running (docs/hero-moves.md, "Breath and weight"):
 *
 *  - **breath**: the chest opens, the shoulders rise, the head keeps level a little late. Slower and shallower rested,
 *    quicker and deeper the harder he has worked (`exertion`, the game's one measure of it). His standing move holds
 *    almost none: the chest turned by a degree and the shoulders by 0.1.
 *  - **weight**: chest, head and arms each hang on a damped spring that the body's changes of speed pull at. Without
 *    it everything stopped on the same frame; with it a stop from a run sends the hands on 10 cm, back 4, and home
 *    in about a second.
 *
 * It goes on before the reaches, so whatever a hand is holding the reaches put it back on.
 *
 * It is dropped **at once** when another move takes the whole body (a strike, a roll, a blow, a baked move): the
 * inertial join of that move then takes up what it was adding. Faded out instead, over an eighth of a second, it went
 * on moving the arms under the new move and doubled the kink of a strike (6.0 cm for 2.1, scripts/runs/joins.js).
 */

const DEG = Math.PI / 180;
/** Breaths a second at rest, and how many more when winded. */
const RATE = { rest: 0.27, winded: 0.55 };
/** How much deeper than at rest when winded. */
const DEEPER = 3.2;
/** Badly hurt: this much deeper again than at rest, and slower by this share. */
const HURT = { deeper: 1.1, slower: 0.25 };
/** The most a body's speed is taken to change, in m/s²: a roll or being put somewhere else is not a push. */
const HARDEST_PUSH = 25;
/** A change of speed in one frame past this (m/s) is no movement of his at all. */
const PUT_ELSEWHERE = 9;
/** How fast it comes back once he stands, walks or runs again, and how fast it gives way to a swing worked out by reaches. Per second. */
const COME_IN = 8;
const GIVE_WAY = 18;

/** A mass on a damped spring: `hz` swings a second, `damping` 0..1, `gain` how fast 1 m/s of change sets it going (rad/s). */
class Swing {
  /** How far it is from rest, in radians, and how fast it goes. */
  x = 0;
  private v = 0;
  private readonly w: number;
  private readonly d: number;
  constructor(hz: number, private readonly damping: number, private readonly gain: number) {
    this.w = 2 * Math.PI * hz;
    this.d = this.w * Math.sqrt(1 - damping * damping);
  }

  /** The body's speed changed by `change` m/s this frame. A push, so it is not divided by the frame's length. */
  push(change: number): void {
    this.v -= this.gain * change;
  }

  /** Moved on by exactly `dt` (solved, not stepped, so 30 and 120 frames a second agree). */
  step(dt: number): void {
    const { w, d, damping } = this;
    const e = Math.exp(-damping * w * dt);
    const c = Math.cos(d * dt);
    const s = Math.sin(d * dt);
    const k = (this.v + damping * w * this.x) / d;
    const x = e * (this.x * c + k * s);
    this.v = e * (this.v * c - (damping * w * k + d * this.x) * s);
    this.x = x;
  }

  still(): void {
    this.x = this.v = 0;
  }
}

export interface LifeFrame {
  dt: number;
  yaw: number;
  /** Horizontal velocity in the world. */
  velocity: THREE.Vector3;
  /** 0 rested .. 1 winded. */
  exertion: number;
  /** 0 whole .. 1 badly hurt. */
  hurt?: number;
  /** He stands, walks, runs or guards, and nothing else has the body. */
  steady: boolean;
  /** Something is being swung by reaches: this gives way over a few frames (there is no join to take it up). */
  swinging: boolean;
  /** Something is held in, or strapped to, that arm: it swings half as far. */
  loaded: { left: boolean; right: boolean };
}

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _parent = new THREE.Quaternion();
const _left = new THREE.Vector3();
const _ahead = new THREE.Vector3();
const _change = new THREE.Vector3();

export class BodyLife {
  /** The breath now, -1 out .. 1 in. Whatever else heaves with it reads it here, so that he has one breath. */
  breath = 0;
  /** Off only for comparing. */
  on = true;
  private weight = 0;
  private phase = 0;
  private lastVelocity = new THREE.Vector3();
  /** What is still to come of a change of speed too sharp for one frame (HARDEST_PUSH). */
  private owed = new THREE.Vector3();
  private chest = new Swing(1.5, 0.45, 0.9);
  private head = new Swing(1.9, 0.4, 0.9);
  private arms = new Swing(1.25, 0.32, 1.6);
  private side = new Swing(1.4, 0.45, 0.45);

  constructor(private bones: Map<string, THREE.Bone>) {}

  /** Another move has the body: gone at once, and nothing of an old swing comes back after it. */
  drop(f: { velocity: THREE.Vector3 }): void {
    this.weight = 0;
    this.chest.still();
    this.head.still();
    this.arms.still();
    this.side.still();
    this.owed.set(0, 0, 0);
    this.lastVelocity.copy(f.velocity);
  }

  update(f: LifeFrame): void {
    const { dt } = f;
    if (dt <= 0) return;
    const p = (this.phase = (this.phase + dt * 2 * Math.PI * (RATE.rest + RATE.winded * f.exertion) * (1 - HURT.slower * (f.hurt ?? 0))) % (2 * Math.PI));
    // (In a little quicker than out.)
    const breath = (this.breath = Math.sin(p + 0.4 * Math.sin(p)));
    const late = Math.sin(p - 0.5 + 0.4 * Math.sin(p - 0.5));
    if (!f.steady || !this.on) {
      this.drop(f);
      return;
    }
    this.weight += f.swinging ? -this.weight * (1 - Math.exp(-GIVE_WAY * dt)) : (1 - this.weight) * (1 - Math.exp(-COME_IN * dt));
    const w = this.weight;

    _ahead.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    _left.set(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
    _change.subVectors(f.velocity, this.lastVelocity);
    this.lastVelocity.copy(f.velocity);
    if (w > 0.8 && !f.swinging) {
      // A stop in one frame (a run into a wall) comes on over the next few, at the same pace whatever a frame's length:
      // cut to one frame's worth, his arms swung 9° at 30 frames a second, 2° at 60 and 1.7 at 120.
      if (_change.length() > PUT_ELSEWHERE) _change.set(0, 0, 0);
      this.owed.add(_change);
      _change.copy(this.owed).clampLength(0, HARDEST_PUSH * dt);
      this.owed.sub(_change);
      const along = _change.dot(_ahead);
      this.chest.push(along);
      this.head.push(along);
      this.arms.push(along);
      this.side.push(_change.dot(_left));
    } else this.owed.set(0, 0, 0);
    this.chest.step(dt);
    this.head.step(dt);
    this.arms.step(dt);
    this.side.step(dt);

    // A start leaves the chest behind and a stop throws it on; the head gives most of that back and nods by itself.
    const c = this.chest.x * w;
    const h = this.head.x * w;
    const a = this.arms.x * w;
    // (Walking and running breathe under the stride.)
    const deep = DEG * w * (1 + DEEPER * f.exertion + HURT.deeper * (f.hurt ?? 0)) * (1 - 0.7 * Math.min(1, f.velocity.length() / 1.5));
    const b = breath * deep;
    const l = late * deep;
    this.turn('Spine1', 0.45 * c - 1.0 * b, 0);
    this.turn('Spine2', 0.55 * c - 1.4 * b, -0.6 * this.side.x * w);
    this.turn('LeftShoulder', 0, 2.2 * l);
    this.turn('RightShoulder', 0, -2.2 * l);
    this.turn('Neck', -0.5 * c + 0.4 * h + 1.3 * l, 0);
    this.turn('Head', -0.4 * c + 0.5 * h + 0.8 * l, 0);
    // The breath under them is given back at the upper arms: they hang, and a rising shoulder would swing both hands
    // 3 cm out from the sides. As the body stops they swing on.
    const back = 2.4 * 0.8 * b - c;
    const out = 2.2 * 0.85 * l;
    const left = a * (f.loaded.left ? 0.5 : 1);
    const right = 0.85 * a * (f.loaded.right ? 0.5 : 1);
    this.turn('LeftArm', back - left, -out);
    this.turn('RightArm', back - right, out);
    this.turn('LeftForeArm', -0.5 * Math.max(0, left), 0);
    this.turn('RightForeArm', -0.5 * Math.max(0, right), 0);
    // (Everything above the hips once, and not after each: `turn` reads only what is above the bone it turns.)
    this.bones.get('Spine1')?.updateWorldMatrix(false, true);
  }

  /**
   * Turn a bone about his own left (positive tips it forward) and then about the way he faces, in radians.
   *
   * The turn is brought into the bone's own frame and laid on the rotation it has. `rotateBoneWorld` reads the bone's
   * turn in the world and puts it back: under his scaled hips and chest that is not quite the same turn, and a breath of
   * a hundredth of a degree moved the upper arm by up to 4.8°, and the axe in his hand into his thigh and out again.
   */
  private turn(name: string, forward: number, over: number): void {
    const bone = this.bones.get(name);
    if (!bone || Math.abs(forward) + Math.abs(over) < 1e-5) return;
    _q.setFromAxisAngle(_left, forward);
    if (over !== 0) _q.premultiply(_q2.setFromAxisAngle(_ahead, over));
    bone.parent!.getWorldQuaternion(_parent).normalize();
    bone.quaternion.premultiply(_q.multiply(_parent)).premultiply(_parent.invert()).normalize();
  }
}

/** A stream of chance of its own (0..1), the same every time the game starts, so that a check comes out the same. */
export function ownChance(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
