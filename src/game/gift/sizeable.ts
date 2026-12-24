import * as THREE from 'three';
import type { Critter } from '../creatures/herd';
import { massOf } from '../hero/interaction';
import type { Usable } from '../world/level';
import { massFactor, paceFactor, toughFactor, type Gift, type Size, type SizeClass } from './sizing';

/**
 * What a thing must offer for the hero's gift to change its size (sizing.ts has the rules): its object, its
 * class, whether it is alive, and how its solid part and its mass follow its size. The gift decides the scale
 * each frame; `setScale` is all a thing has to do about it.
 *
 * Three ready-made kinds: a plain object, a thing of the level that can be used (a log), and a creature.
 * See docs/size-gift.md.
 */
export interface Sizeable {
  /** Its name to the gift: no two things at once may share one. */
  readonly id: string;
  readonly object: THREE.Object3D;
  readonly klass: SizeClass;
  /** Alive: it resists, more the stronger it is (0 a thing, 1 a slime, 1.5 a rabbit, 4 a boar). */
  readonly living: boolean;
  readonly strength: number;
  /** Its scale now, as a multiple of its normal size. */
  readonly scale: number;
  /** Kilograms now: its normal mass by the cube of its scale. */
  readonly mass: number;
  /** How far its solid part reaches from its middle now, in metres. */
  readonly radius: number;
  /** How tall it is now, in metres. */
  readonly height: number;
  /** The rate its own time runs at now: under 1 big (slow), over 1 small (quick). A creature that has `sized` (slime, boar, rabbit) keeps to it by itself; any other is given `dt * pace` by whoever updates it. */
  readonly pace: number;
  /** What it bears now beside what it bears at normal size: small is fragile. */
  readonly tough: number;
  /** Draw it at this multiple of its normal size, and bring its solid part and mass with it. */
  setScale(k: number): void;
  /** Called when it has reached a size, and when it is normal again. */
  onSize?: (size: Size, scale: number) => void;
  /** It takes no place among the things he holds (sizing.ts `Change.apart`): the house, a room. */
  readonly apart?: boolean;
}

export interface Shape {
  klass: SizeClass;
  /** Kilograms at normal size. */
  mass: number;
  /** Its solid part at normal size, in metres. */
  radius: number;
  height: number;
  /**
   * How high its origin is above what it stands on, at normal size (a log is hung from its middle: its radius).
   * While `grounded` it is kept standing as it grows, and never sinks in or floats.
   */
  rest?: number;
  /**
   * Long, and lying along its own x (a log): its solid part is then `radius` to each end and half its `height` to
   * each side, and not a round of `radius`. Read by solid.ts.
   */
  lies?: boolean;
  onSize?: Sizeable['onSize'];
}

/** A plain object. Its scale as found is its normal scale. Set `grounded` false while something else places it (carried, thrown). */
export function sizeableObject(id: string, object: THREE.Object3D, shape: Shape): Sizeable & { grounded: boolean } {
  const normal = object.scale.clone();
  const rest = shape.rest ?? 0;
  let k = 1;
  return {
    id,
    object,
    klass: shape.klass,
    living: false,
    strength: 0,
    grounded: true,
    onSize: shape.onSize,
    get scale() {
      return k;
    },
    get mass() {
      return shape.mass * massFactor(k);
    },
    get radius() {
      return shape.radius * k;
    },
    get height() {
      return shape.height * k;
    },
    get pace() {
      return paceFactor(k);
    },
    get tough() {
      return toughFactor(k);
    },
    setScale(to: number) {
      if (!(to > 0) || !Number.isFinite(to)) return; // (never a size that is no size)
      if (this.grounded) object.position.y += rest * (to - k);
      k = to;
      object.scale.copy(normal).multiplyScalar(k);
    },
  };
}

/**
 * A thing of the level that the hero can walk up to (a log). As the object above, and what the hero's body
 * goes by follows it too: how far he stands from it (`radius`) and how high his hand goes (`height`).
 *
 * Its mass follows as well, by the game's own table (`massOf`, hero/interaction.ts) and not by `shape.mass`, so
 * that what the gift says a thing weighs is what his arms find. While it is not its normal size the thing says
 * its own `mass` and `scale`; at normal size both are taken away and it is as it was. The game reads them where
 * it takes and carries (game.ts): effort, posture and seconds go by `massOf`; a thing with a `scale` is not
 * taken by a baked move, which fits it at its normal size only; one of over twice his strength is not offered.
 */
export function sizeableUsable(id: string, usable: Usable, shape: Shape): Sizeable & { grounded: boolean; usable: Usable } {
  if (!usable.object) throw new Error(`"${usable.label}" has no object to change the size of`);
  const [radius, height] = [usable.radius, usable.height];
  const normal = massOf({ kind: usable.kind, material: usable.material });
  const inner = sizeableObject(id, usable.object, { ...shape, mass: normal });
  const setScale = inner.setScale;
  return Object.assign(inner, {
    usable,
    setScale(this: Sizeable & { grounded: boolean }, k: number) {
      setScale.call(this, k);
      usable.radius = radius * this.scale;
      usable.height = height * this.scale;
      if (this.scale === 1) {
        delete usable.mass;
        delete usable.scale;
      } else {
        usable.mass = this.mass;
        usable.scale = this.scale;
      }
    },
  });
}

/**
 * How a creature takes a size. Every creature sets its own pose each frame, so a size given to it from outside
 * has to go where it will not be written over, and where its steps follow. So the creature does it itself:
 * `resize(k)` (herd.ts `Critter`; slime.ts, boar.ts, rabbit.ts). The slime draws and hops by its own `scale`; the
 * boar and the rabbit plant their feet by theirs each frame and are drawn by the scale of `object`, which they
 * never write otherwise. Each keeps its body, its pace and its blows in step (`sized`).
 *
 * - `own` (anything but `none`): by the creature's `resize`.
 * - `none`, or a creature with no `resize`: only `object` is scaled. It is drawn right, standing, and its feet
 *   slide when it walks (the boar done this way slid 71 to 78 cm a second: docs/size-gift.md). Kept for the lab
 *   (`?size&own=none`), to show why.
 */
export type OwnScale = 'all' | 'steps' | 'none';

/** A creature. Its body, which the level and the hero collide with, follows its size. */
/** `paces`: it slows and quickens its own time by its size (it has `sized`), so whoever updates it gives it the plain `dt`. */
export function sizeableCritter(id: string, critter: Critter, shape: Omit<Shape, 'radius' | 'height' | 'rest' | 'lies'> & { strength: number; own: OwnScale }): Sizeable & { critter: Critter; readonly paces: boolean } {
  const normal = critter.object.scale.clone();
  const [radius, height] = [critter.body.radius, critter.body.height];
  const own = shape.own !== 'none' && typeof critter.resize === 'function';
  let k = 1;
  return {
    id,
    critter,
    object: critter.object,
    klass: shape.klass,
    living: true,
    strength: shape.strength,
    onSize: shape.onSize,
    get scale() {
      return k;
    },
    get mass() {
      return shape.mass * massFactor(k);
    },
    get radius() {
      return critter.body.radius;
    },
    get height() {
      return critter.body.height;
    },
    get pace() {
      return paceFactor(k);
    },
    get tough() {
      return toughFactor(k);
    },
    get paces() {
      return own && typeof critter.sized === 'number';
    },
    setScale(to: number) {
      if (!(to > 0) || !Number.isFinite(to)) return;
      k = to;
      // What it does about its size (its steps, its pace, how far a blow sends it, how hard it hits) is in its own file.
      if (own) return critter.resize!(k);
      critter.object.scale.copy(normal).multiplyScalar(k);
      critter.body.radius = radius * k;
      critter.body.height = height * k;
    },
  };
}

/**
 * Every thing the gift can change in one place, kept in step with it: `update(dt)` once a frame moves the
 * gift on, sets every thing's scale, and tells each when it has reached a size or is normal again.
 */
export class Sizeables {
  private readonly things = new Map<string, Sizeable>();
  constructor(readonly gift: Gift) {}

  add<T extends Sizeable>(thing: T): T {
    if (this.things.has(thing.id)) throw new Error(`two sizeable things are called "${thing.id}"`);
    this.things.set(thing.id, thing);
    return thing;
  }
  remove(id: string): void {
    this.things.get(id)?.setScale(1);
    this.things.delete(id);
    this.active.delete(id);
    this.gift.release(id);
  }
  get(id: string): Sizeable | null {
    return this.things.get(id) ?? null;
  }
  get list(): Sizeable[] {
    return [...this.things.values()];
  }

  /** He asks a thing to be a size: the gift's answer (sizing.ts `ask`), or null when there is no such thing. */
  ask(id: string, size: Size) {
    const thing = this.things.get(id);
    return thing ? this.gift.ask(id, thing.klass, size, thing.living, thing.strength, thing.apart === true) : null;
  }

  /** The things the gift has changed, and those it has just let go of that are still to be made normal: the only ones looked at each frame. */
  private readonly active = new Set<string>();
  /** How many times a thing's size was set, since the start: for a check of what a frame costs (scripts/runs/size-cost.js). */
  sized = 0;

  update(dt: number) {
    const events = this.gift.update(dt);
    // (Nothing changed, which is nearly every frame of play: no thing is asked anything, however many are offered.
    // Until round 3 every thing was asked its scale every frame: 550 look-ups with the land.)
    if (this.gift.changing > 0) for (const id of this.gift.changed()) this.active.add(id);
    if (this.active.size > 0) {
      for (const id of this.active) {
        const thing = this.things.get(id);
        const k = this.gift.scaleOf(id);
        if (thing && k !== thing.scale) {
          thing.setScale(k);
          this.sized++;
        }
        // (Let go of: it was told to be normal just now, once. One that will not be, a felled tree, is left as it is.)
        if (!thing || !this.gift.changeOf(id)) this.active.delete(id);
      }
    }
    for (const e of events) {
      const thing = this.things.get(e.id);
      if (e.what === 'out') thing?.onSize?.(this.gift.sizeOf(e.id), thing.scale);
      if (e.what === 'normal') thing?.onSize?.('normal', 1);
    }
    return events;
  }
}
