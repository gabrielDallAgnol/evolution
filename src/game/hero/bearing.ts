import * as THREE from 'three';
import type { ReachSpec } from './heroAnimator';

/**
 * How he bears himself standing: ready while an angry animal is near, and lower and breathing deeper when badly hurt
 * (docs/hero-moves.md, "Standing: ready, hurt, and with nothing to do").
 *
 *  - **ready**: the legs, back and shoulders go part of the way from his standing to the recorded "axe ready", a wide,
 *    low stance (all of it is a lunge, and he stands upright: the owner). With bare hands the arms come up in front of
 *    him by two resting reaches, in the body's own space, so that they breathe and turn with it.
 *  - **hurt**: from the last half of his health on, a little lower and bent, and the breath deeper and slower.
 *
 * All of it belongs to standing. Going off on foot it eases away with the stand; a strike, a roll or a blow takes it off
 * in the frame it begins, and the join of that move (inertialBlend.ts) carries the body on from where it was.
 */

/** `?bearing=0`: standing as before 22 December 2026. */
const ON = typeof location === 'undefined' || new URLSearchParams(location.search).get('bearing') !== '0';

/** How much of the recorded stance he takes, 0..1: legs, and all above the waist. */
export const READY = { legs: 0.42, axe: 0.6, bare: 0.3 };
/** How fast he makes ready and lets it go again (per second, a critically damped spring), and how long he stays so after the animal is calm or gone (s). */
const PACE = { on: 8, off: 3, moving: 9, own: 10, taken: 18 };
const STAYS = 1.2;
/** Where bare hands are held: left (x), up, ahead, in the torso's space, in metres; which way palm and fingers go; and how firmly. */
const GUARD = {
  left: { at: new THREE.Vector3(0.2, 1.1, 0.31), palm: new THREE.Vector3(-0.95, -0.2, 0).normalize(), fingers: new THREE.Vector3(-0.2, 0.5, 0.85).normalize() },
  right: { at: new THREE.Vector3(-0.19, 1.04, 0.23), palm: new THREE.Vector3(0.95, -0.2, 0).normalize(), fingers: new THREE.Vector3(0.2, 0.5, 0.85).normalize() },
};
const GUARD_WEIGHT = 0.9;
/** Turning to face the animal: begins when it is this far round, ends within this (radians), at this speed (rad/s). */
const TURN = { from: 0.35, to: 0.06, speed: 4 };
/** Hurt: from this share of his health down to that one; how much lower (crouch), and how far bent (radians). */
const HURT = { from: 0.55, to: 0.15, crouch: 0.05, lean: 0.075, pace: 1.5 };

/** Moved toward `target` by a critically damped spring, solved: starts gently and reads alike at every frame rate. */
class Ease {
  x = 0;
  private v = 0;
  to(target: number, rate: number, dt: number): number {
    const e = Math.exp(-rate * dt);
    const off = this.x - target;
    const t = (this.v + rate * off) * dt;
    this.x = target + (off + t) * e;
    this.v = (this.v - rate * t) * e;
    if (Math.abs(this.x - target) < 5e-4 && Math.abs(this.v) < 5e-3) this.x = target, this.v = 0;
    return this.x;
  }
  stop(): void {
    this.x = this.v = 0;
  }
}

export interface BearingFrame {
  dt: number;
  /** He stands or goes on foot with nothing else in hand to do: the only time he bears himself at all. */
  free: boolean;
  /** A strike or a roll has him, or he is thrown down: all of it is off in this frame, and the join of that move carries him on. */
  cut: boolean;
  /** Something is in his right hand. */
  armed: boolean;
  speed: number;
  /** Where the angry animal is, or null. */
  threat: { x: number; z: number } | null;
  /** 0..1 */
  health: number;
}

export class Bearing {
  /** Shares of the ready stance this frame, for the animator. */
  upper = 0;
  lower = 0;
  /** What being hurt adds: to the crouch, to the lean, and to the breath (0..1). */
  crouch = 0;
  lean = 0;
  hurt = 0;
  /** His bare hands are up: loosely closed (the game shapes them). */
  handsUp = false;
  /** How ready he is, 0..1, whether or not it can be seen now. */
  get ready(): number {
    return this.alert.x;
  }
  private alert = new Ease();
  private standing = new Ease();
  private weak = new Ease();
  /** How far he is his own to bear, 0..1. */
  private own = new Ease();
  private stays = 0;
  private turning = false;
  private guard: ReachSpec[] = (['left', 'right'] as const).map((hand) => ({ hand, target: GUARD[hand].at, palm: GUARD[hand].palm, fingers: GUARD[hand].fingers, space: 'torso', weight: 0, resting: true, follow: false }));

  update(f: BearingFrame, reaches: ReachSpec[]): void {
    this.upper = this.lower = this.crouch = this.lean = 0;
    this.handsUp = false;
    if (!ON) return;
    this.stays = f.threat ? STAYS : Math.max(0, this.stays - f.dt);
    const wanted = this.stays > 0 ? 1 : 0;
    this.alert.to(wanted, wanted ? PACE.on : PACE.off, f.dt);
    this.hurt = this.weak.to(1 - THREE.MathUtils.smoothstep(f.health, HURT.to, HURT.from), HURT.pace, f.dt);
    // (Eased as well: a tool changed or a thing used while his fists were up begins with no change of state, so no join is
    // made, and the hands went 45 cm in that frame. A blow that staggers him lets the fists down over the same moment.)
    if (f.cut) this.own.stop();
    const own = this.own.to(f.free ? 1 : 0, f.free ? PACE.own : PACE.taken, f.dt);
    if (own === 0) return;
    const standing = this.standing.to(f.speed < 0.25 ? 1 : 0, PACE.moving, f.dt);
    this.crouch = HURT.crouch * this.hurt * standing * own;
    this.lean = HURT.lean * this.hurt * standing * own;
    // (The recorded stance goes with his standing by the animator's own mixture of standing and walking.)
    this.lower = READY.legs * this.alert.x * own;
    this.upper = (f.armed ? READY.axe : READY.bare) * this.alert.x * own;
    const hands = f.armed ? 0 : GUARD_WEIGHT * this.alert.x * standing * own;
    if (hands < 0.004) return;
    this.handsUp = hands > 0.4;
    for (const g of this.guard) {
      g.weight = hands;
      reaches.push(g);
    }
  }

  /** How far to turn this frame to face the animal (radians), standing ready: `off` is how far round it is. */
  turn(off: number, dt: number): number {
    if (!ON || this.alert.x < 0.15) return (this.turning = false), 0;
    if (Math.abs(off) > TURN.from) this.turning = true;
    else if (Math.abs(off) < TURN.to) this.turning = false;
    return this.turning ? THREE.MathUtils.clamp(off, -TURN.speed * dt, TURN.speed * dt) : 0;
  }
}
