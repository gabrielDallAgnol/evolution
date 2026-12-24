import type * as THREE from 'three';
import { blocked, type Body, type Level } from '../world/level';
import type { Needs } from './needs';

/** What every small creature has in common, for the game and for the creature lab. */
export interface Critter {
  readonly object: THREE.Object3D;
  readonly body: Body;
  /** The way it faces. */
  yaw: number;
  /** Height off the ground. */
  air: number;
  /** Struck from this direction (a unit vector the way the blow goes). */
  struck(x: number, z: number, strength?: number): void;
  /** Shoved aside by something walking into it. */
  nudge(x: number, z: number, dt: number): void;
  update(dt: number, level: Level): void;
  /** Where its feet (or its base) really are in the world, as drawn, and which of them are holding the ground. */
  contacts(): Contact[];
  /** Off the ground or out of the water, with nothing but gravity acting on it. Left out: whenever no foot is down. */
  falling?(): boolean;
  /** For what swims or flies: the end of what it pushes with, as drawn, seen from its body. Without a stroke of it there is no new speed. */
  pushes?(): THREE.Vector3;
  /** For what swims: it means to leave the water. */
  leaving?(): boolean;
  /**
   * The hero's gift (docs/size-gift.md): be `k` times the size it was made. A creature that has this keeps its own
   * steps, body and drawing in step with it, and says how many times by `sized`. One without it (the fish, the bird)
   * is not offered to the gift.
   */
  resize?(k: number): void;
  readonly sized?: number;
}

export interface Contact {
  name: string;
  at: THREE.Vector3;
  down: boolean;
}

type Hero = { x: number; y: number; z: number; vx: number; vz: number; radius: number };

/** All the creatures of one kind, and the mind that moves them. */
export interface Herd<T extends Critter = Critter> {
  list: T[];
  /** Where the ones near enough to see are, nearest first. */
  inSight: Array<{ x: number; z: number; radius: number }>;
  update: (dt: number, hero: Hero) => void;
  /** The nearest one a swing from here would meet. */
  find: (x: number, z: number, facing: THREE.Vector2, reach: number) => T | null;
  strike: (one: T, direction: THREE.Vector2, strength: number) => void;
  /** The thirst and hunger of one of these, if it has any. */
  needsOf?: (one: Critter) => Needs | null;
  /**
   * Held for the hero: `waiting`, it keeps still and watches him while he comes to take it; `carried`, it is in his
   * arms and the game places it; null, it is itself again.
   */
  hold?: (one: T, state: 'waiting' | 'carried' | null) => void;
}

/**
 * The hero's gift (docs/size-gift.md): how far a creature he has made `sized` times its size goes at each step or
 * leap, beside what legs that much longer or shorter would give it. Its own time runs at `1 / sqrt(sized)` (slime.ts,
 * boar.ts, rabbit.ts `update`), and with strides to its size a big one would cover more ground than a normal one
 * (by the square root), which is not what was agreed: big is slow, small is quick. With this it goes over the
 * ground at `sized ** -0.25` of its normal speed: 0.82 big, 1.26 small. The cost is a stride that is short for a
 * big body and long for a small one; what that does to its feet is measured by scripts/runs/size-does.js.
 * Exactly 1 at its made size.
 */
export const strideBy = (sized: number): number => sized ** -0.75;

/** The shortest turn from one heading to another, in radians. */
export const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function meet<T extends Critter>(list: T[], x: number, z: number, facing: THREE.Vector2, reach: number): T | null {
  let best: T | null = null;
  let nearest = Infinity;
  for (const one of list) {
    const [dx, dz] = [one.body.x - x, one.body.z - z];
    const distance = Math.hypot(dx, dz);
    if (distance - one.body.radius > reach || distance >= nearest) continue;
    if (distance > 0.05 && (dx * facing.x + dz * facing.y) / distance < 0.5) continue;
    best = one;
    nearest = distance;
  }
  return best;
}

/** Walked into, it gives way. */
export function giveWay(one: Critter, hero: Hero, level: Level, dt: number): void {
  const [dx, dz] = [one.body.x - hero.x, one.body.z - hero.z];
  const distance = Math.hypot(dx, dz);
  const gap = distance - hero.radius - one.body.radius;
  if (gap >= 0 || one.air >= 0.2 || distance <= 1e-3) return;
  const [nx, nz] = [dx / distance, dz / distance];
  const out = Math.min(-gap, 4 * dt);
  const x = one.body.x + nx * out;
  const z = one.body.z + nz * out;
  if (!blocked(level, x, z, one.body.y, one.body)) {
    one.body.x = x;
    one.body.z = z;
  }
  one.nudge(nx, nz, dt);
}

export function placesOf(list: Critter[], hero: { x: number; z: number }, into: Herd['inSight']): void {
  const far = (one: Critter) => Math.hypot(one.body.x - hero.x, one.body.z - hero.z);
  into.length = 0;
  for (const one of list.filter((c) => c.object.visible).sort((p, q) => far(p) - far(q))) into.push({ x: one.body.x, z: one.body.z, radius: one.body.radius });
}

/** The spot itself, or the nearest one round it with room to stand. */
export function roomAt(level: Level, x: number, z: number, body: Body): { x: number; z: number } {
  for (let i = 0; i < 60; i++) {
    const out = 0.4 * Math.sqrt(i);
    const [tx, tz] = [x + Math.cos(i * 2.4) * out, z + Math.sin(i * 2.4) * out];
    if (!blocked(level, tx, tz, 0, body)) return { x: tx, z: tz };
  }
  return { x, z };
}
