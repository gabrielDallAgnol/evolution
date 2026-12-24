/**
 * Animals that fight back: what each kind does when the hero comes near or strikes it, and the one way a creature
 * lands a blow on the hero. See docs/animal-combat.md.
 *
 * A creature's mind (boar.ts, slime.ts, rabbit.ts) keeps a `Temper` and asks it whether it is angry or afraid; when it
 * lands a blow it calls `hitHero`, and the game (game.ts, `setVictim`) decides what the blow does to him: a stagger, a
 * fall, or a faint. Creatures never touch the hero themselves, so the creature lab, which has no hero, is unchanged.
 */

/** A blow from a creature. */
export interface Blow {
  /** Which kind of creature, as in creatures.ts (for the word, and the report). */
  from: string;
  /** Where it struck, in the world, and which way the blow goes (a unit vector). */
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
  /** How much of the hero's health it takes (he has 100). */
  harm: number;
  /** Strong enough to put him on the ground, and not only to stagger him. */
  throws: boolean;
  /**
   * Not a hurt: he reels, and that is all. No red at the edges of the screen, no drawn word, no sound of a blow, and
   * his health does not wait to mend (the gift of size striking back at an overreach: docs/size-gift.md). Only for
   * a blow that takes no health and does not throw him.
   */
  quiet?: boolean;
}

/** What became of a blow: it landed, he rolled out of it, or there was nobody there to take it. */
export type Landed = 'hit' | 'dodged' | 'no';

let victim: ((blow: Blow) => Landed) | null = null;
let shouter: ((at: { x: number; y: number; z: number }, word: string | null) => void) | null = null;

/** The game says who takes the blows (the hero), and how a creature's anger is shown (the impact words). */
export function setVictim(take: ((blow: Blow) => Landed) | null, shout: typeof shouter = null): void {
  victim = take;
  shouter = shout;
}

/** A creature's blow meets the hero, if there is a hero. */
export function hitHero(blow: Blow): Landed {
  return victim ? victim(blow) : 'no';
}

/** A creature lets the hero know it is angry: a drawn word over its head (GRRR!). Null takes the next of the kind. */
export function showAnger(at: { x: number; y: number; z: number }, word: string | null = null): void {
  shouter?.(at, word);
}

// ---------------------------------------------------------------------------------------------
// Temper: what a kind does when the hero comes near, and when he strikes it
// ---------------------------------------------------------------------------------------------

export interface TemperKind {
  /** Struck: it fights back, or it runs. */
  struck: 'fight' | 'flee';
  /** Seconds it stays angry (or afraid) after being struck, and again after each blow it lands. */
  holds: number;
  /** It gives up sooner once the hero is this far off. */
  lets: number;
}

/**
 * Every kind's temper. Birds and fish have none: they fly or swim off, as before.
 * Trust is kept for feeding, which is not built: a fed animal will gain trust, and trust will take anger away.
 */
export const TEMPERS = {
  boar: { struck: 'fight', holds: 22, lets: 26 },
  slime: { struck: 'fight', holds: 12, lets: 13 },
  horned_rabbit: { struck: 'flee', holds: 30, lets: Infinity },
} satisfies Record<string, TemperKind>;

export class Temper {
  /** Seconds of anger left. */
  anger = 0;
  /** Seconds of fear left. */
  fear = 0;
  /** Not used yet: what feeding will build (docs/animal-combat.md). */
  trust = 0;

  constructor(readonly kind: TemperKind) {}

  get angry(): boolean {
    return this.anger > 0;
  }

  get afraid(): boolean {
    return this.fear > 0;
  }

  /** Struck. True when this is what made it angry, so the mind can show it once. */
  provoke(): boolean {
    if (this.kind.struck === 'flee') {
      this.fear = this.kind.holds;
      return false;
    }
    const was = this.angry;
    this.anger = this.kind.holds;
    return !was;
  }

  /** Angry of its own accord (the boar, when the hero stays after its warning). */
  rouse(seconds: number): boolean {
    const was = this.angry;
    this.anger = Math.max(this.anger, seconds);
    return !was;
  }

  /** It landed a blow: satisfied, it stays angry a little less long. */
  landed(): void {
    this.anger = Math.min(this.anger, this.kind.holds * 0.5);
  }

  tick(dt: number, distance: number): void {
    const faster = distance > this.kind.lets ? 4 : 1;
    this.anger = Math.max(0, this.anger - dt * faster);
    this.fear = Math.max(0, this.fear - dt);
  }
}
