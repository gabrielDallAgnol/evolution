import type { LeafThroughObject } from 'leafthrough';

/**
 * A page that bends toward the hand both ways (docs/house-building.md, "The book in 3D").
 *
 * LeafThrough's open book (its spread engine) bends a turning page by its direction: which way the
 * curl leads, +1 turning on, -1 turning back. A flight sets it, so a page sent back with ← mid-air
 * curls the other way, smoothly (LeafThrough eases the change over 0.4 s). But a drag keeps the
 * direction it had when the page was taken, so pulling the hand back ran the turn backwards, the
 * curl still leading the old way, as a film run in reverse.
 *
 * Here, while a page is held, its direction follows the hand: pulled back, it is -1, and the curl
 * comes round to lead toward the hand as it would with the key. And a page let go is given the
 * direction it really goes in, so one let go early falls back curled the right way.
 *
 * And a page that was really dragged is let go as a drag, wherever it is let go. LeafThrough asks
 * only whether the pointer is let go more than a few pixels from where it was pressed, and if not it
 * takes it for a click, and a click turns the page: so a page dragged over and brought back to where
 * it was taken turned over anyway.
 *
 * And a page let go goes to the side of the book it is over: past the middle it finishes its turn,
 * short of it it falls back, unless it is flicked hard the other way. LeafThrough turned it if the
 * hand had travelled a fifth of a turn since taking it, whatever the page had done since, and always
 * put it back when the browser cancelled the press: either could send back a page already past the
 * middle (asked by the owner, 17 December 2026).
 *
 * It reaches into LeafThrough's engine, which is private: written against leafthrough 0.1.8.
 */

/** Turn per second the hand must move one way before the page's curl follows it, so a tremor does not flip it. */
const FOLLOW_SPEED = 0.2;
/** Seconds over which the hand's speed is smoothed. */
const HAND_TIME = 0.06;
/** How far a page must have been turned, at any time while held, for letting it go to count as a drag and not a click. */
const DRAGGED = 0.03;
/** Turns per second of the hand, let go, that carry a page to the other side whichever side it is over: a flick. */
const FLICK = 1.6;

interface Sheet {
  progress: number;
  direction: number;
}
interface Drag {
  index: number;
  progress: number;
  base: number;
  /** It was turned far enough, at some time while held, to be a drag. */
  __dragged?: boolean;
  __hand?: { at: number; progress: number; speed: number };
}
interface Flight {
  index: number;
  from: number;
  to: number;
  direction: number;
  start: number;
  duration: number;
  launch?: number;
}
interface SpreadEngine {
  drag: Drag | null;
  sheets: Sheet[];
  flights: Flight[];
  update: (now: number) => boolean;
  release: (e: PointerEvent) => void;
  moved: (e: PointerEvent, slop?: number) => boolean;
  commit: (index: number, toProgress: number) => void;
  seconds: (time: number) => number;
  __dragged?: boolean;
}

/** Puts it on LeafThrough's spread engine (on its class, so every book from now on). Returns false if the engine is not there yet. */
export function trailTheHand(book: LeafThroughObject): boolean {
  const engine = (book as unknown as { view?: { engine?: SpreadEngine } }).view?.engine;
  if (!engine) return false;
  const proto = Object.getPrototypeOf(engine) as SpreadEngine & { __trail?: boolean };
  if (proto.__trail) return true;
  if (typeof proto.update !== 'function' || typeof proto.release !== 'function' || typeof proto.moved !== 'function' || !('flights' in engine) || !('sheets' in engine)) return false;
  proto.__trail = true;

  const update = proto.update;
  proto.update = function (this: SpreadEngine, now) {
    const drag = this.drag;
    if (drag) {
      // Where the hand is taking the page, and how fast: the drag's own target moves with the pointer.
      const hand = (drag.__hand ??= { at: now, progress: drag.progress, speed: 0 });
      const dt = (now - hand.at) / 1000;
      if (dt > 0) {
        const speed = (drag.progress - hand.progress) / dt;
        hand.speed += (speed - hand.speed) * (1 - Math.exp(-dt / HAND_TIME));
        hand.at = now;
        hand.progress = drag.progress;
      }
      const sheet = this.sheets[drag.index];
      if (sheet && Math.abs(hand.speed) > FOLLOW_SPEED) sheet.direction = Math.sign(hand.speed);
      if (Math.abs(drag.progress - drag.base) > DRAGGED) drag.__dragged = true;
    }
    return update.call(this, now);
  };

  // (Asked once, by release, whether the pointer moved: a page that was dragged has.)
  const moved = proto.moved;
  proto.moved = function (this: SpreadEngine, e, slop) {
    return this.__dragged === true || moved.call(this, e, slop);
  };
  const release = proto.release;
  proto.release = function (this: SpreadEngine, e) {
    const drag = this.drag;
    const index = drag?.index;
    this.__dragged = drag?.__dragged === true;
    try {
      release.call(this, e);
    } finally {
      this.__dragged = false;
    }
    const flight = index === undefined ? undefined : this.flights.find((f) => f.index === index);
    if (!flight || index === undefined) return;
    // A page that was dragged goes to the side it is over, or the way it is flicked. (A click is left to turn it.)
    if (drag?.__dragged) {
      const sheet = this.sheets[index];
      const speed = drag.__hand?.speed ?? 0;
      const to = Math.abs(speed) > FLICK ? (speed > 0 ? 1 : 0) : sheet.progress >= 0.5 ? 1 : 0;
      if (to !== flight.to) {
        this.commit(index, to);
        const remaining = Math.max(Math.abs(to - sheet.progress), 1e-3);
        // (LeafThrough's own fall: a second for a whole turn, less for less, as the square root.)
        Object.assign(flight, { from: sheet.progress, to, start: performance.now(), duration: 1000 * this.seconds(1) * Math.sqrt(remaining), launch: 0 });
      }
    }
    // The page now falls one way or the other: its curl leads the way it goes, not the way it was first taken.
    if (flight.to !== flight.from) flight.direction = Math.sign(flight.to - flight.from);
  };
  return true;
}
