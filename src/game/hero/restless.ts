import { ownChance } from './bodyLife';

/**
 * Left standing with nothing to do, he now and then does some small thing of his own: moves already baked, one of them
 * after 20 to 35 seconds and then more rarely (docs/hero-moves.md). The game says when he may (`free`) and plays it; any
 * press, or anything happening to him, ends it at once.
 */

/** Off (false) and he only stands. */
const ON = true;
/** Baked moves that ask for nothing but himself, all written in one style (docs/acts.md; game.ts loads each by these names). */
export const OWN_ACTS = ['stretch', 'look at his hand', 'look far', 'think', 'rub his neck', 'hands on his hips', 'swing his arms'] as const;
/** Seconds of standing before the first, and between one and the next. */
const FIRST = { least: 20, most: 35 };
const LATER = { least: 35, most: 70 };

export class Restless {
  private stood = 0;
  private chance = ownChance(20261224);
  private wait = this.draw(FIRST);
  private last = '';

  private draw(t: { least: number; most: number }): number {
    return t.least + this.chance() * (t.most - t.least);
  }

  /** Once a frame. The name of the act to begin now, or null. `free`: nothing is pressed and nothing is going on. */
  update(dt: number, free: boolean): string | null {
    if (!ON || !free) {
      if (this.stood > 0) this.wait = this.draw(FIRST);
      this.stood = 0;
      return null;
    }
    this.stood += dt;
    if (this.stood < this.wait) return null;
    this.stood = 0;
    this.wait = this.draw(LATER);
    // (Any but the last.)
    const others = OWN_ACTS.filter((a) => a !== this.last);
    return (this.last = others[Math.floor(this.chance() * others.length)]);
  }
}
