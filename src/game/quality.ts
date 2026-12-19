/**
 * How much the game draws. Light on a touch screen (a phone, where the first report gave 6-12 frames a second,
 * docs/playing-on-a-phone.md), full elsewhere; `?quality=low` or `?quality=high` says which, on any device.
 */
import { wantsTouchControls } from './touchControls';

const asked = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('quality') : null;
export const LIGHT = asked === 'low' || (asked !== 'high' && typeof window !== 'undefined' && wantsTouchControls());

export const QUALITY = LIGHT
  ? {
      name: 'light',
      /** Most pixels drawn per point of the screen at the start (it comes down by itself from there). */
      sharpness: 1.25,
      shadowSize: 1024,
      softShadows: false,
      /** The pool's mirror, which draws the world a second time. */
      mirror: false,
      /** How far grass, litter and the small things on the ground are drawn, against full. */
      groundReach: 0.6,
      /** How far trees, stumps and logs have their ink outline and cast shadow, against full. */
      detailReach: 0.6,
    }
  : { name: 'full', sharpness: 2, shadowSize: 2048, softShadows: true, mirror: true, groundReach: 1, detailReach: 1 };
