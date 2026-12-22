/**
 * His feet through a recorded strike at nothing (docs/gait-reference.md, "Into a roll, into a strike").
 *
 * The recordings were made in place (the game moved him), so with no step into the strike their feet drifted 20 to 35 cm
 * each over the ground. Each foot is kept where and how it stood when the strike began, all through it; the legs bend for
 * whatever the hips do. (Kept only from a fifth of the way in, once the recording had stepped into its own wide stance, a
 * single strike still slid 34 to 38 cm: the step out to that stance and back from it is itself a shuffle along the ground.)
 *
 * Struck on the move, a foot was in the air, and was kept there: he struck with one foot 10 to 20 cm off the ground for
 * the whole of it. Now such a foot is set down, flat, under where he is coming to a stand, the leading one ahead of him
 * and the other behind, and is kept there. One that is on the ground and in reach stays where it is.
 */
import * as THREE from 'three';
import type { HeroAnimator } from './heroAnimator';

const SIDES = ['left', 'right'] as const;
type Side = (typeof SIDES)[number];
/** Seconds of his going there still are when a strike begins, as he is stopped for it. */
const STILL_GOES = 0.05;
/** How far ahead of where he stops the leading foot may be, and the other (metres; behind is less than nothing). */
const LEADING = [0.1, 0.32] as const;
const TRAILING = [-0.36, -0.06] as const;
/** How far to its own side each is. */
const ASIDE = [0.07, 0.17] as const;
/** A foot is set down in this long; and the second waits so long for the first, when both must be. */
const SET_DOWN = 0.13;
const WAITS = 0.07;
/** Slower than this (m/s) and with both feet this near the ground (m), he strikes from where he stands. */
const STANDS = { speed: 0.3, up: 0.03 };

const way = () => ({ from: new THREE.Vector3(), to: new THREE.Vector3(), turnFrom: new THREE.Quaternion(), turnTo: new THREE.Quaternion(), wait: 0, arc: 0 });

export class StrikePlant {
  /** What the animator is given (its `feet`). */
  readonly left = new THREE.Vector3();
  readonly right = new THREE.Vector3();
  readonly turns = { left: new THREE.Quaternion(), right: new THREE.Quaternion() };
  readonly weight = 1;
  /** When the strike is over the feet go on holding the ground from here (the animator's own hold takes them). */
  holds: 'set' | 'coming' = 'set';
  private set = false;
  private time = 0;
  private stepping = false;
  private readonly ways: Record<Side, ReturnType<typeof way>> = { left: way(), right: way() };

  constructor(private readonly groundAt: (x: number, z: number) => number | null) {}

  /** The strike is on. */
  hold(animator: HeroAnimator, dt: number, position: THREE.Vector3, velocity: THREE.Vector3, yaw: number): this {
    if (!this.set) {
      this.begin(animator, position, velocity, yaw);
      this.set = true;
    }
    if (this.stepping) {
      this.time += dt;
      let busy = false;
      for (const side of SIDES) {
        const w = this.ways[side];
        const r = THREE.MathUtils.clamp((this.time - w.wait) / SET_DOWN, 0, 1);
        if (r < 1) busy = true;
        const k = THREE.MathUtils.smoothstep(r, 0, 1);
        this[side].lerpVectors(w.from, w.to, k);
        this[side].y += w.arc * Math.sin(Math.PI * k);
        this.turns[side].slerpQuaternions(w.turnFrom, w.turnTo, k);
      }
      this.stepping = busy;
    }
    this.holds = this.stepping ? 'coming' : 'set';
    return this;
  }

  /** It is over. (Given back by weight over a quarter of a second, both feet slid home together.) */
  release(): undefined {
    this.set = this.stepping = false;
    return undefined;
  }

  private begin(animator: HeroAnimator, position: THREE.Vector3, velocity: THREE.Vector3, yaw: number): void {
    const [ax, az] = [Math.sin(yaw), Math.cos(yaw)];
    const [x, z] = [position.x + velocity.x * STILL_GOES, position.z + velocity.z * STILL_GOES];
    let up = 0;
    for (const side of SIDES) {
      const w = this.ways[side];
      animator.anklePoint(side, this[side]);
      animator.footTurn(side, this.turns[side]);
      w.from.copy(this[side]);
      w.turnFrom.copy(this.turns[side]);
      w.to.copy(w.from);
      up = Math.max(up, w.from.y - (this.groundAt(w.from.x, w.from.z) ?? position.y) - animator.ankleHeight);
    }
    this.time = 0;
    this.stepping = Math.hypot(velocity.x, velocity.z) > STANDS.speed || up > STANDS.up;
    if (!this.stepping) return;
    const ahead = (p: THREE.Vector3) => (p.x - x) * ax + (p.z - z) * az;
    const leading: Side = ahead(this.left) > ahead(this.right) ? 'left' : 'right';
    let first: Side = 'left';
    let highest = -Infinity;
    for (const side of SIDES) {
      const w = this.ways[side];
      const own = side === 'left' ? 1 : -1;
      const [least, most] = side === leading ? LEADING : TRAILING;
      const a = THREE.MathUtils.clamp(ahead(w.from), least, most);
      // (His left is (cos, -sin) of the way he faces.)
      const s = own * THREE.MathUtils.clamp(own * ((w.from.x - x) * az - (w.from.z - z) * ax), ASIDE[0], ASIDE[1]);
      w.to.set(x + ax * a + az * s, 0, z + az * a - ax * s);
      w.to.y = (this.groundAt(w.to.x, w.to.z) ?? position.y) + animator.ankleHeight;
      animator.flatFoot(side, yaw, w.turnTo);
      const over = w.from.y - w.to.y;
      w.arc = Math.min(0.06, 0.25 * Math.hypot(w.to.x - w.from.x, w.to.z - w.from.z)) * THREE.MathUtils.clamp(1 - over / 0.1, 0, 1);
      if (over > highest) [highest, first] = [over, side];
    }
    // The one that is in the air comes down first.
    for (const side of SIDES) this.ways[side].wait = side === first ? 0 : WAITS;
  }
}
