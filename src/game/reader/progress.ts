import { bookById, CATALOGUE } from './catalogue';

/**
 * Experience, levels and points, and the books owned (docs/reader.md; the plan is "Levels and points" in
 * docs/episodes-one-and-two.md). No page, no world: only the numbers, so it can be tried from the console.
 *
 * - Experience comes from doing. Each kind of thing (its `key`) gives less each time it is done again: the first
 *   time in full, then `REPEAT` of what it gave the last time, never less than 1.
 * - A level wants a little more experience than the one before (`toNext`).
 * - Each level brings `POINTS_PER_LEVEL` points, spent on books. Rare finds can bring points too (`addPoints`).
 * - Levels make the hero no stronger: strength comes from doing (docs/story-and-world.md).
 */

/** What a repeat gives, of what the last one gave. */
export const REPEAT = 0.6;
/** Points that come with each level. */
export const POINTS_PER_LEVEL = 3;
/** Experience from level `level` to the next: 100, 150, 200... */
export const toNext = (level: number): number => 100 + 50 * (level - 1);

/** Experience given, by what was done (the first time; repeats give less). */
export const EXPERIENCE = {
  /** A step of the house (walls, door, roof...). */
  houseStep: 60,
  /** A thing made from a book. */
  build: 40,
  /** A tool found. */
  tool: 25,
  /** A food eaten. */
  ate: 20,
  /** A creature beaten. */
  defeated: 30,
  /** Anything else done for the first time. */
  first: 15,
} as const;

export interface Saved {
  version: 1;
  experience: number;
  level: number;
  points: number;
  owned: string[];
  /** How many times each kind of thing has given experience. */
  done: Record<string, number>;
  /** What has been counted already, so a reload does not count it again: house steps, things made by plan, tools. */
  counted: { steps: string[]; made: Record<string, number>; tools: string[] };
  /** The reader has been opened at least once. */
  opened: boolean;
}

export const fresh = (): Saved => ({
  version: 1,
  experience: 0,
  level: 1,
  points: 0,
  owned: CATALOGUE.filter((b) => b.owned).map((b) => b.id),
  done: {},
  counted: { steps: [], made: {}, tools: [] },
  opened: false,
});

export interface Gained {
  amount: number;
  why: string;
  /** Levels reached by it (none, usually). */
  levels: number[];
}

export interface Progress {
  readonly state: Readonly<Saved>;
  /** Experience into the present level, and how much the level wants. */
  readonly into: { have: number; want: number };
  /** Give experience for `why`. `key` names the kind of thing (repeats of a key give less); it is `why` when left out. */
  gain(amount: number, why: string, key?: string): Gained;
  addPoints(amount: number, why: string): void;
  owns(id: string): boolean;
  /** Why it cannot be bought now, or null if it can. */
  cannotBuy(id: string): string | null;
  buy(id: string): string | null;
  /** Mark something counted (see `Saved.counted`); true if it was not before. */
  count(kind: 'steps' | 'tools', id: string): boolean;
  /** How many of a plan have been counted; set it. */
  made(plan: string, n?: number): number;
  markOpened(): void;
}

export function createProgress(saved: Saved | null, onChange: (s: Saved) => void): Progress {
  const s: Saved = saved ?? fresh();
  // A book that was owned from the start but added to the catalogue later is owned too.
  for (const b of CATALOGUE) if (b.owned && !s.owned.includes(b.id)) s.owned.push(b.id);
  const changed = () => onChange(s);

  const gain: Progress['gain'] = (amount, why, key = why) => {
    const times = s.done[key] ?? 0;
    const given = amount > 0 ? Math.max(1, Math.round(amount * REPEAT ** times)) : 0;
    s.done[key] = times + 1;
    s.experience += given;
    const levels: number[] = [];
    let spent = 0;
    for (let l = 1; l < s.level; l++) spent += toNext(l);
    while (s.experience - spent >= toNext(s.level)) {
      spent += toNext(s.level);
      s.level += 1;
      s.points += POINTS_PER_LEVEL;
      levels.push(s.level);
    }
    changed();
    return { amount: given, why, levels };
  };

  const cannotBuy = (id: string) => {
    const book = bookById(id);
    if (!book) return 'No such book.';
    if (s.owned.includes(id)) return 'Already in your library.';
    if (book.placeholder) return 'Not out yet.';
    if (s.level < book.level) return `Needs level ${book.level}.`;
    if (s.points < book.price) return `Needs ${book.price} points; you have ${s.points}.`;
    return null;
  };

  return {
    get state() {
      return s;
    },
    get into() {
      let spent = 0;
      for (let l = 1; l < s.level; l++) spent += toNext(l);
      return { have: s.experience - spent, want: toNext(s.level) };
    },
    gain,
    addPoints(amount) {
      s.points += amount;
      changed();
    },
    owns: (id) => s.owned.includes(id),
    cannotBuy,
    buy(id) {
      const no = cannotBuy(id);
      if (no) return no;
      s.points -= bookById(id)!.price;
      s.owned.push(id);
      changed();
      return null;
    },
    count(kind, id) {
      if (s.counted[kind].includes(id)) return false;
      s.counted[kind].push(id);
      changed();
      return true;
    },
    made(plan, n) {
      if (n !== undefined && n !== s.counted.made[plan]) {
        s.counted.made[plan] = n;
        changed();
      }
      return s.counted.made[plan] ?? 0;
    },
    markOpened() {
      if (s.opened) return;
      s.opened = true;
      changed();
    },
  };
}
