/**
 * How much the game draws. Light on a touch screen (a phone, where the first report gave 6-12 frames a second,
 * docs/playing-on-a-phone.md), full elsewhere; `?quality=low` or `?quality=high` says which, on any device.
 */
import { waterLook } from '../engine3d/waterLight';
import { wantsTouchControls } from './touchControls';

const asked = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('quality') : null;
export const LIGHT = asked === 'low' || (asked !== 'high' && typeof window !== 'undefined' && wantsTouchControls());

export const QUALITY = LIGHT
  ? {
      name: 'light',
      /** Most pixels drawn per point of the screen at the start (it comes down by itself from there). */
      // (1.25 until 19 December 2026: the phone brought it down to 1 by itself within seconds of every game, and with
      // the limit on frames below it would no longer, and would spend on pixels the rest the limit gives.)
      sharpness: 1,
      shadowSize: 1024,
      softShadows: false,
      /** The pool's mirror, which draws the world a second time. */
      mirror: false,
      /** How far grass, litter and the small things on the ground are drawn, against full. */
      groundReach: 0.6,
      /** How far trees, stumps and logs have their ink outline and cast shadow, against full. */
      detailReach: 0.6,
      /** How finely the outcrop's rocks are divided, against full (triangles go by its square: rockShape.ts). */
      rockFineness: 0.65,
      /** Whether the rocks' painted stone is cut into stones with cracks (rocks/skins.ts), or laid as drawn. */
      stoneCells: false,
      /** Most frames drawn a second (0: as many as the screen shows). A phone drawing all it can gets hot. */
      framesPerSecond: 30,
    }
  : { name: 'full', sharpness: 2, shadowSize: 2048, softShadows: true, mirror: true, groundReach: 1, detailReach: 1, rockFineness: 1, stoneCells: true, framesPerSecond: 0 };

// The water's light on everything near it, and its bed: the lighter way (waterLight.ts). Set here, before any shader is made.
waterLook.plain = LIGHT;

/** `?fps=60` (or any number; 0 for no limit) says how many frames a second are drawn, whatever the quality. */
const askedFps = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('fps') : null;
export const FRAMES_PER_SECOND = askedFps !== null && Number.isFinite(Number(askedFps)) ? Math.max(0, Number(askedFps)) : QUALITY.framesPerSecond;
