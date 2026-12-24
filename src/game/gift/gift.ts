import type { FeatureDef } from '../features';
import { Sizeables } from './sizeable';
import { Gift, type GiftEvent } from './sizing';

/** The player's gift as the game holds it: what he has trained, every thing that can be sized, and what happened to them this frame. */
export interface HeldGift {
  gift: Gift;
  sizeables: Sizeables;
  /** This frame's events (a thing reached its size, began to go back, is normal again). */
  events: readonly GiftEvent[];
}

const NO_EVENTS: readonly GiftEvent[] = [];
let held: HeldGift | null = null;
/** The gift of the game now running, for the part that puts it in play (sizeGift.ts); null where there is no game. */
export const heldGift = (): HeldGift | null => held;

/**
 * The hero's gift in the game: what he has trained, kept in the browser (`spire.gift.v1`), and every thing
 * that can be changed in size, moved on each frame. What is offered to it, the keys and the marks are in
 * sizeGift.ts, the feature after this one (docs/size-gift.md). Scripts reach it as `__GAME__.features.gift`:
 * `.gift` (sizing.ts) and `.sizeables` (sizeable.ts).
 */
export const giftFeature: FeatureDef = {
  name: 'gift',
  create: () => {
    const gift = new Gift({ store: typeof localStorage === 'undefined' ? null : localStorage });
    const sizeables = new Sizeables(gift);
    const mine: HeldGift = { gift, sizeables, events: NO_EVENTS };
    held = mine;
    return {
      update: ({ dt, hitstop }) => {
        mine.events = hitstop ? NO_EVENTS : sizeables.update(dt);
      },
      api: mine,
    };
  },
};
