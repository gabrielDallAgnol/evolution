import type { FeatureDef } from '../features';
import { Sizeables } from './sizeable';
import { Gift } from './sizing';

/**
 * The hero's gift in the game: what he has trained, kept in the browser (`spire.gift.v1`), and every thing
 * that can be changed in size, moved on each frame. Nothing in the world is offered to it yet, and no key
 * asks for a change: this is the place both will be wired to (docs/size-gift.md). Scripts reach it as
 * `__GAME__.features.gift`: `.gift` (sizing.ts) and `.sizeables` (sizeable.ts).
 */
export const giftFeature: FeatureDef = {
  name: 'gift',
  create: () => {
    const gift = new Gift({ store: typeof localStorage === 'undefined' ? null : localStorage });
    const sizeables = new Sizeables(gift);
    return {
      update: ({ dt, hitstop }) => {
        if (!hitstop) sizeables.update(dt);
      },
      api: { gift, sizeables },
    };
  },
};
