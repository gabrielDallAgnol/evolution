import type { FeatureDef } from './features';
import { horizonFeature } from './world/horizon';
import { smallLifeFeature } from './world/smallLife';
import { outcropFeature } from './world/outcrop';
import { caveFeature } from './world/cave';
import { firefliesFeature } from './world/fireflies';
import { impactWordsFeature } from './combat/impactWords';
import { readerFeature } from './reader/reader';
import { pictureFeature } from './picture';
import { giftFeature } from './gift/gift';
import { sizeGiftFeature } from './gift/sizeGift';
import { smallBuildFeature } from './gift/smallBuild';
import { landGiftFeature } from './gift/landGift';
import { houseGiftFeature } from './gift/houseGift';
import { roomGiftFeature } from './gift/roomGift';
import { journeyFeature } from './gift/journey';
import { visitorFeature } from './people/visitor';
import { tradeFeature } from './people/trade';

/**
 * Every feature in the game, in the order they are made and updated each frame (features.ts).
 * A new part of the game is one line here. Keep one line per feature, so that two sessions adding two
 * features touch different lines of this file and nothing else they share. See docs/adding-a-feature.md.
 */
export const FEATURES: readonly FeatureDef[] = [
  horizonFeature,
  smallLifeFeature,
  impactWordsFeature,
  readerFeature,
  // (The cave before the outcrop: inside the cave it is "The cave", not "The falls".)
  caveFeature,
  outcropFeature,
  firefliesFeature,
  giftFeature,
  sizeGiftFeature,
  smallBuildFeature,
  landGiftFeature,
  houseGiftFeature,
  roomGiftFeature,
  journeyFeature,
  visitorFeature,
  tradeFeature,
  pictureFeature,
];
