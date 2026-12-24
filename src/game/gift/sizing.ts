/**
 * The hero's gift: he can make a thing bigger or smaller. These are its rules, with no game in them (no
 * Three.js, no page), so they can be tried alone: the sizes, how large a thing he can change, for how long,
 * how many at once, what happens when he asks for more than he has trained, and how use trains him.
 *
 * A thing is known here only by a name, its class and whether it is alive. What is done to its object,
 * its solid part and its mass is in sizeable.ts. See docs/size-gift.md.
 */

/** Three sizes, and no slider. */
export type Size = 'small' | 'normal' | 'big';
export const SIZES: readonly Size[] = ['small', 'normal', 'big'];

/**
 * How many times its normal length a thing is at each size.
 *
 * Big, 2.2: a log (0.66 m) becomes a beam of 1.45 m, a stool (0.43 m) a table, a slime waist high, and a boar
 * (0.85 m at the back) stands 1.87 m, just over the hero's head: a monster, and still one he can see over a
 * hill. Its weight goes by the cube, 10.6 times: a log of 16 kg is 170 kg, which nobody carries. Small, 0.4:
 * a sixteenth of the weight (0.064): a log is a stick of 26 cm and 1 kg, a boar the size of a rabbit, and a
 * stool 17 cm high stands on a table, to be built there and grown. Small to normal is 2.5 times, normal to
 * big 2.2: nearly the same step, so the two pops look alike.
 */
export const SCALE: Record<Size, number> = { small: 0.4, normal: 1, big: 2.2 };

/** What a thing is, for REACH: each is harder than the one before. */
export const CLASSES = ['pebble', 'hand', 'furniture', 'creature', 'land', 'room', 'house'] as const;
export type SizeClass = (typeof CLASSES)[number];
export const classRank = (c: SizeClass): number => CLASSES.indexOf(c);

/** What he has trained. Each is a number with a fraction: the whole part is what he can do, the rest is the way to the next. */
export interface Training {
  /** 0..6: the rank of the largest class he changes with no trouble (0 a pebble, 6 the house). */
  reach: number;
  /** 0..HOLD_TOP: how long a change stays (`holdSeconds`). At the top, until he lets go. */
  hold: number;
  /** 1..COUNT_TOP: how many things changed at once. */
  count: number;
}

export const REACH_TOP = CLASSES.length - 1;
export const HOLD_TOP = 10;
export const COUNT_TOP = 6;
export const START: Training = { reach: 0, hold: 0, count: 1 };

/** Seconds a pop takes, out and back. */
export const POP_SECONDS = 0.35;
export const BACK_SECONDS = 0.24;
/** A change about to end trembles for this long first: the mark that it is going. */
export const TREMBLE_SECONDS = 0.6;

/** Seconds a change holds, on a thing that is not alive. 6 s untrained, nearly half as long again each level (9, 13, 18 ... 170), four minutes just under the top, and for ever at it. */
export function holdSeconds(hold: number): number {
  if (hold >= HOLD_TOP) return Infinity;
  return 6 * 1.45 ** Math.max(0, hold);
}

/** A living thing never holds for ever: at the top of HOLD it is as if the change held this long. */
const LIVING_CAP = 240;
/** No change is shorter than this: the pop has to be seen. */
const SHORTEST = 0.9;

/**
 * How long a change holds on this thing. A living thing resists: half as long to begin with, and less the
 * stronger it is (`strength`: 0 a thing, 1 a slime, 1.5 a rabbit, 4 a boar): a slime a quarter, a boar a tenth.
 */
export function holdFor(training: Training, living: boolean, strength = 0): number {
  const base = holdSeconds(training.hold);
  if (!living) return base;
  return Math.max(SHORTEST, (Math.min(base, LIVING_CAP) * 0.5) / (1 + Math.max(0, strength)));
}

/**
 * The land is rooted and holds a change a third as long as a loose thing: 2 s untrained, 13 s at HOLD 5, 39 s at
 * HOLD 8, and until he lets go at the top. A guess. (A room and the house will want shares of their own.)
 */
export const HOLD_SHARE: Partial<Record<SizeClass, number>> = { land: 1 / 3 };

/**
 * Uses at his edge that take REACH from this level to the next: 6 pebbles, then 150, 240, 384, 614, 983. The first
 * step is meant for the first minute of play and the second (to furniture) for an evening: both are guesses, and
 * scripts/runs/size-ends.js prints what they come to in seconds for a patient player and a busy one.
 */
export const reachNeeds = (level: number): number => (level + 1e-9 < 1 ? 6 : 150 * 1.6 ** (Math.floor(level + 1e-9) - 1));
/**
 * A thing that has taught him teaches again only when the hold it would have had within his reach is over (and
 * never later than this many seconds): pressing bigger, smaller, bigger on one pebble is one use, not three.
 * Another thing teaches at once.
 */
export const REST_MOST = 30;
/** Whole holds that take HOLD from this level to the next: 4, then 5.4, 7.3 ... 60 for the last. */
export const holdNeeds = (level: number): number => 4 * 1.35 ** Math.floor(level);
/** Changes made at his limit that take COUNT from this level to the next: 8, 12, 18, 27, 40. */
export const countNeeds = (level: number): number => 8 * 1.5 ** (Math.floor(level) - 1);

/** What asking for more than he has trained costs him: seconds staggered. */
export const STAGGER = { overreach: 0.5, refused: 0.9, crowded: 0.4 };

/**
 * The pop: 0 at the start, 1 at the end, past 1 on the way (18% at a little over half way) and settled by the
 * end with no speed left. `u` is the share of the pop's time gone, 0..1.
 */
export function popEase(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return 1 - (1 - u) ** 2 * Math.cos(u * 1.5 * Math.PI);
}

/** From one scale to another by the pop. Between them by ratio, so growing and shrinking overshoot alike. */
export const popBetween = (from: number, to: number, u: number): number => from * (to / from) ** popEase(u);

/** Big is heavy: mass goes by the cube of length. */
export const massFactor = (k: number): number => k ** 3;
/** Big is slow: a body k times as long takes sqrt(k) times as long over each step and swing (as a pendulum does). Its time runs at this rate. */
export const paceFactor = (k: number): number => 1 / Math.sqrt(k);
/** Small is fragile: what a thing can bear goes by its cross-section, the square. */
export const toughFactor = (k: number): number => k ** 2;

/** One thing changed, from the asking to the end of the way back. */
export interface Change {
  id: string;
  size: Size;
  /** `out`: popping to its new size. `held`: there. `back`: on its way to normal. */
  phase: 'out' | 'held' | 'back';
  /** Its scale when this phase began, and where the phase takes it. */
  from: number;
  to: number;
  /** Seconds into this phase. */
  time: number;
  /** Seconds it holds once out (Infinity: until let go), and how many are left. */
  holds: number;
  left: number;
  /** Asked past what he has trained: it holds only a moment. */
  overreach: boolean;
  living: boolean;
  /** Why it went back, once it has: its time ran out, he let go, he took on one too many, or it never held. */
  ended: null | 'time' | 'let go' | 'crowded' | 'refused';
  /** How far this change's hold counted towards HOLD has been told. */
  order: number;
  /** It takes no place among the things he holds (the house, a room: folded, they are their own): COUNT is not asked, and nothing is let go of for it. */
  apart?: boolean;
}

export interface Asked {
  /**
   * `done`: it will hold its time. `overreach`: one class past his reach; it changes, holds a moment and staggers him.
   * `refused`: further past; it swells a little and snaps back, and staggers him more. `same`: it is that size already.
   * `released`: it was asked to be normal, and is on its way.
   */
  kind: 'done' | 'overreach' | 'refused' | 'same' | 'released';
  /** Seconds it will hold (0 when refused). */
  holds: number;
  /** Seconds he staggers. */
  stagger: number;
  /** Things let go of to make room, when he had as many as he can hold: the oldest first. */
  dropped: string[];
}

export interface GiftEvent {
  id: string;
  /** `out`: reached its size. `back`: began to go back (`why`). `normal`: is normal again. */
  what: 'out' | 'back' | 'normal';
  why?: Change['ended'];
}

const NO_EVENTS: readonly GiftEvent[] = [];

/** Where training is kept: the browser's localStorage, or anything like it. */
export type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };
export const GIFT_KEY = 'spire.gift.v1';

const finite = (n: unknown, low: number, high: number, or: number): number => (typeof n === 'number' && Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : or);
export const cleanTraining = (t: Partial<Training> | null | undefined): Training => ({
  reach: finite(t?.reach, 0, REACH_TOP, START.reach),
  hold: finite(t?.hold, 0, HOLD_TOP, START.hold),
  count: finite(t?.count, 1, COUNT_TOP, START.count),
});

export function loadTraining(store: Store | null, key = GIFT_KEY): Training {
  try {
    const kept = store?.getItem(key);
    return cleanTraining(kept ? (JSON.parse(kept) as Partial<Training>) : null);
  } catch {
    return { ...START };
  }
}
export function saveTraining(store: Store | null, training: Training, key = GIFT_KEY): void {
  try {
    store?.setItem(key, JSON.stringify(cleanTraining(training)));
  } catch {
    // (A browser that will not keep it: he trains again next time.)
  }
}

/**
 * The gift as he has it now: what he has trained and every thing he has changed. `ask` to change a thing,
 * `update` each frame, `scaleOf` for what to draw.
 */
export class Gift {
  training: Training;
  private readonly changes = new Map<string, Change>();
  private order = 0;
  /** Seconds of the gift's own time gone by (`update`), and for each thing that has taught him, when it will again. */
  private clock = 0;
  private readonly rests = new Map<string, number>();
  private readonly store: Store | null;
  private readonly key: string;

  constructor(options: { store?: Store | null; key?: string; training?: Training } = {}) {
    this.store = options.store ?? null;
    this.key = options.key ?? GIFT_KEY;
    this.training = options.training ? cleanTraining(options.training) : loadTraining(this.store, this.key);
  }

  /** How many things he can hold changed, and how many he does (those on their way back are let go of already). */
  get most(): number {
    return Math.floor(this.training.count + 1e-9);
  }
  get held(): Change[] {
    return [...this.changes.values()].filter((c) => c.phase !== 'back').sort((a, b) => a.order - b.order);
  }
  get all(): Change[] {
    return [...this.changes.values()];
  }
  changeOf(id: string): Change | null {
    return this.changes.get(id) ?? null;
  }
  /** How many things are changed now, on their way back included, and their ids: for whoever keeps things in step, with nothing made. */
  get changing(): number {
    return this.changes.size;
  }
  changed(): IterableIterator<string> {
    return this.changes.keys();
  }

  /** The largest class he changes with no trouble. */
  get reachClass(): SizeClass {
    return CLASSES[Math.min(REACH_TOP, Math.floor(this.training.reach + 1e-9))];
  }

  /** The size a thing is, or is going to. */
  sizeOf(id: string): Size {
    const c = this.changes.get(id);
    return c && c.phase !== 'back' ? c.size : 'normal';
  }

  /** The scale to draw a thing at now, as a multiple of its normal size. */
  scaleOf(id: string): number {
    const c = this.changes.get(id);
    if (!c) return 1;
    if (c.phase === 'held') {
      // About to go: it trembles, more as the end comes.
      if (c.left < TREMBLE_SECONDS) return c.to * (1 + 0.035 * (1 - c.left / TREMBLE_SECONDS) * Math.sin(c.time * 46));
      return c.to;
    }
    return popBetween(c.from, c.to, c.time / (c.phase === 'out' ? POP_SECONDS : BACK_SECONDS));
  }

  /** The share of its hold a thing has left, 1 to 0 (1 for one that holds until let go), or null for a thing not held. */
  shareLeft(id: string): number | null {
    const c = this.changes.get(id);
    if (!c || c.phase === 'back') return null;
    return Number.isFinite(c.holds) ? Math.max(0, c.left / c.holds) : 1;
  }

  /**
   * He asks a thing to be a size. `klass` is what it is; `living` and `strength` make it resist. `apart`: it is not
   * one of the things he holds (the house, a room), so COUNT is neither asked nor trained by it.
   * Nothing here moves him: the caller staggers him for `stagger` seconds.
   */
  ask(id: string, klass: SizeClass, size: Size, living = false, strength = 0, apart = false): Asked {
    const now = this.changes.get(id);
    const at = this.scaleOf(id);
    if (size === 'normal') {
      if (!now || now.phase === 'back') return { kind: 'same', holds: 0, stagger: 0, dropped: [] };
      this.back(now, 'let go');
      return { kind: 'released', holds: 0, stagger: 0, dropped: [] };
    }
    if (now && now.phase !== 'back' && now.size === size) return { kind: 'same', holds: now.holds, stagger: 0, dropped: [] };

    const over = classRank(klass) - Math.floor(this.training.reach + 1e-9);
    const base = holdFor(this.training, living, strength) * (HOLD_SHARE[klass] ?? 1);
    // An honest use: this thing has not taught him since its last hold would have run out.
    const fresh = this.teaches(id);
    if (fresh) this.rests.set(id, this.clock + POP_SECONDS + Math.min(REST_MOST, Math.max(SHORTEST, base)));
    const change: Change = { id, size, phase: 'out', from: at, to: SCALE[size], time: 0, holds: base, left: base, overreach: over > 0, living, ended: null, order: this.order++, ...(apart ? { apart } : {}) };
    let kind: Asked['kind'] = 'done';
    let stagger = 0;
    if (over >= 2) {
      // Far past his reach: it swells or shrinks a fifth of the way and snaps back.
      kind = 'refused';
      stagger = STAGGER.refused;
      change.to = at * (SCALE[size] / at) ** 0.2;
      change.holds = change.left = 0;
      // (A tenth of a use: he learns little from what is far beyond him.)
      if (fresh) this.gain('reach', 0.1 / reachNeeds(this.training.reach));
    } else if (over === 1) {
      // One class past: it goes, and holds a seventh of the time (never less than the shortest, never more than 4 s).
      kind = 'overreach';
      stagger = STAGGER.overreach;
      change.holds = change.left = Math.min(4, Math.max(SHORTEST, Math.min(base, LIVING_CAP) / 7));
      // (Failing teaches: half as much again as a use at his edge.)
      if (fresh) this.gain('reach', 1.5 / reachNeeds(this.training.reach));
    } else if (fresh) {
      // At his edge it teaches a whole use, one class under a quarter, further under nothing.
      this.gain('reach', (over === 0 ? 1 : over === -1 ? 0.25 : 0) / reachNeeds(this.training.reach));
    }

    // Room for it: a thing changed again keeps its place; a new one past his count drops the oldest.
    const dropped: string[] = [];
    // (A thing that is `apart` asks for no room, and takes none from the others.)
    if (kind !== 'refused' && !apart) {
      const others = this.held.filter((c) => c.id !== id && !c.apart);
      // COUNT is trained by holding one thing beside another: a change made while something else is held, at his limit.
      if (fresh && others.length >= 1 && others.length + 1 >= this.most) this.gain('count', (others.length + 1 > this.most ? 1.5 : 1) / countNeeds(this.training.count));
      while (others.length + 1 > this.most) {
        const oldest = others.shift()!;
        this.back(oldest, 'crowded');
        dropped.push(oldest.id);
        stagger = Math.max(stagger, STAGGER.crowded);
      }
    }
    this.changes.set(id, change);
    this.save();
    return { kind, holds: change.holds, stagger, dropped };
  }

  /** Would a use of this thing teach him now? Not while the hold it had when it last taught is still running (`REST_MOST`). */
  teaches(id: string): boolean {
    return (this.rests.get(id) ?? -Infinity) <= this.clock;
  }

  /** He lets go of a thing (or of everything): it goes back to normal. */
  release(id?: string): void {
    for (const c of this.all) if ((id === undefined || c.id === id) && c.phase !== 'back') this.back(c, 'let go');
  }

  /**
   * A thing is to stay as it is now, for good: its change is forgotten with no pop back, and whoever asked takes
   * the size it has as its normal size from here on (a thing built small and grown: smallBuild.ts). HOLD learns
   * nothing from it: nothing was held.
   */
  keep(id: string): void {
    this.changes.delete(id);
  }

  /** A frame goes by. Says what reached its size, what began to go back, and what is normal again. (Read what it returns; do not write to it.) */
  update(dt: number): readonly GiftEvent[] {
    this.clock += dt;
    // (Nothing changed, which is nearly every frame of play: nothing is made.)
    if (this.changes.size === 0) {
      // (Things that have long since rested are forgotten, so the list is never long.)
      if (this.rests.size > 48) for (const [id, at] of this.rests) if (at <= this.clock) this.rests.delete(id);
      return NO_EVENTS;
    }
    const events: GiftEvent[] = [];
    for (const c of this.changes.values()) {
      c.time += dt;
      if (c.phase === 'out' && c.time >= POP_SECONDS) {
        const spare = c.time - POP_SECONDS;
        c.phase = 'held';
        c.time = spare;
        c.left = c.holds - spare;
        events.push({ id: c.id, what: 'out' });
      } else if (c.phase === 'held') {
        c.left -= dt;
      }
      if (c.phase === 'held' && c.left <= 0) {
        this.back(c, c.holds === 0 ? 'refused' : 'time');
        events.push({ id: c.id, what: 'back', why: c.ended });
      } else if (c.phase === 'back' && c.time >= BACK_SECONDS) {
        this.changes.delete(c.id);
        events.push({ id: c.id, what: 'normal', why: c.ended });
      }
    }
    return events;
  }

  /** Forget every change at once, with no pop (a new place, a check starting over). */
  clear(): void {
    this.changes.clear();
    this.rests.clear();
  }

  /** Set what he has trained (a check, the lab), and keep it. */
  train(to: Partial<Training>): Training {
    this.training = cleanTraining({ ...this.training, ...to });
    this.save();
    return this.training;
  }

  /** Forget what he has trained. */
  forget(): void {
    this.training = { ...START };
    try {
      this.store?.removeItem(this.key);
    } catch {
      // (nothing kept, nothing to forget)
    }
  }

  private back(c: Change, why: Change['ended']): void {
    // HOLD is trained by holding: the share of its time a change was held, a quarter as much past his reach,
    // and nothing for one that never held or that holds for ever.
    if (c.phase !== 'back' && Number.isFinite(c.holds) && c.holds > 0) {
      const share = c.phase === 'held' ? Math.min(1, Math.max(0, 1 - c.left / c.holds)) : 0;
      this.gain('hold', (share * (c.overreach ? 0.25 : 1)) / holdNeeds(this.training.hold));
    }
    // (From where it is drawn now, the tremble included, so nothing jumps.)
    const at = this.scaleOf(c.id);
    Object.assign(c, { phase: 'back', from: at, to: 1, time: 0, left: 0, ended: why });
    this.save();
  }

  /** A share of a level gained. It stops at the next whole level for this use, so one use never gives two. */
  private gain(what: keyof Training, share: number): void {
    if (!(share > 0)) return;
    const top = what === 'reach' ? REACH_TOP : what === 'hold' ? HOLD_TOP : COUNT_TOP;
    const now = this.training[what];
    this.training[what] = Math.min(top, Math.floor(now + 1e-9) + 1, now + share);
  }

  private save(): void {
    saveTraining(this.store, this.training, this.key);
  }
}
