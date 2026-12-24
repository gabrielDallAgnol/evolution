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
 * has to go where it will not be written over, and where its steps follow:
 *
 * - `all`: its own `scale` both draws it and sets how far it goes (the slime: its squash is its scale times
 *   the act's, and a hop's length and height are multiples of it). The gift writes that one number.
 * - `steps`: its own `scale` sets its steps but it was drawn at that scale once, when made (the boar: `walker.ts`
 *   plants each hoof by it every frame). The gift writes it, and draws by the scale of `object`, which the
 *   creature never touches.
 * - `none`: it has no such number. Only `object` is scaled: it is drawn right, standing, and its feet slide
 *   when it walks (the boar done this way slid 71 to 78 cm a second: docs/size-gift.md).
 *
 * `scale` is marked `readonly` on Slime and Boar, which only keeps other code from writing it by accident;
 * nothing in them keeps a copy. A creature that does keep one should offer a method instead.
 */
export type OwnScale = 'all' | 'steps' | 'none';

/** A creature. Its body, which the level and the hero collide with, follows its size. */
/** `paces`: it slows and quickens its own time by its size (it has `sized`), so whoever updates it gives it the plain `dt`. */
export function sizeableCritter(id: string, critter: Critter, shape: Omit<Shape, 'radius' | 'height' | 'rest' | 'lies'> & { strength: number; own: OwnScale }): Sizeable & { critter: Critter; readonly paces: boolean } {
  const normal = critter.object.scale.clone();
  const [radius, height] = [critter.body.radius, critter.body.height];
  const scaled = critter as unknown as { scale: number; sized?: number };
  const own = shape.own !== 'none' && typeof scaled.scale === 'number' ? shape.own : 'none';
  const made = own === 'none' ? 1 : scaled.scale;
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
      return typeof scaled.sized === 'number';
    },
    setScale(to: number) {
      if (!(to > 0) || !Number.isFinite(to)) return;
      k = to;
      if (own !== 'none') scaled.scale = made * k;
      // What it does about its size (its pace, how far a blow sends it, how hard it hits) is in its own file, by this.
      if (typeof scaled.sized === 'number') scaled.sized = k;
      if (own !== 'all') critter.object.scale.copy(normal).multiplyScalar(k);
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
    return thing ? this.gift.ask(id, thing.klass, size, thing.living, thing.strength) : null;
  }

  update(dt: number) {
    const events = this.gift.update(dt);
    for (const thing of this.things.values()) {
      const k = this.gift.scaleOf(thing.id);
      if (k !== thing.scale) thing.setScale(k);
    }
    for (const e of events) {
      const thing = this.things.get(e.id);
      if (e.what === 'out') thing?.onSize?.(this.gift.sizeOf(e.id), thing.scale);
      if (e.what === 'normal') thing?.onSize?.('normal', 1);
    }
    return events;
  }
}
