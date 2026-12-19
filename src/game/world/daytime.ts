import * as THREE from 'three';
import { waterUniforms } from '../../engine3d/waterLight';
import { skyUniforms } from './skyLight';

/**
 * The time of day. A day goes by in `DAY_SECONDS` of play: morning, a long bright middle, a warm
 * evening, a blue night with stars and the village's windows lit, and dawn. The weather sets the
 * light for the sky it has; this then takes it down for the hour, after the weather each frame.
 *
 * The sun keeps its place in the sky (the shadows are made for it, see daylight.ts): what changes is
 * how strong and what colour its light is, the sky and the air. At night the "sun" is the moon.
 *
 * `?hour=21` starts at that hour. The checks (`?verify`, `?moves`, `?lab`, `?look`) stand
 * at noon with the clock stopped, so the light they are measured in never changes.
 */

/** Seconds of play in a day, were it all light: with the night's pace, about 21 minutes, six of them dark. */
export const DAY_SECONDS = 30 * 60;
/** How much faster the hours go by in the dark. */
const NIGHT_PACE = 2.5;
/** Where a new game starts. */
const START_HOUR = 9.5;

export interface Daytime {
  /** 0 to 24. */
  hour: number;
  /** How light it is: 1 by day, 0 in the depth of the night. */
  readonly light: number;
  /** Whether the clock goes on by itself. */
  running: boolean;
  update(dt: number): void;
  /** After the weather has set the light for its sky: take it down for the hour. */
  apply(): void;
}

const NIGHT = { low: new THREE.Color(0x141a2a), high: new THREE.Color(0x070b18), cloud: new THREE.Color(0x232836), moon: new THREE.Color(0x8aa0d0), sky: new THREE.Color(0x34406a) };
const DUSK = { low: new THREE.Color(0xd98a5a), sun: new THREE.Color(0xff9a52) };

/** How bright what no light falls on is drawn (far pictures, smoke, falling water: see `hazed` in horizon.ts). */
export const unlitLight = { value: 1 };

/** How high the sun is for the hour: -1 at midnight, 0 at six morning and evening, 1 at noon. */
export const sunHeight = (hour: number): number => Math.sin(((hour - 6) / 12) * Math.PI);

export function createDaytime(scene: THREE.Scene, sun: THREE.DirectionalLight, query: URLSearchParams): Daytime {
  const ambient = scene.children.find((o): o is THREE.HemisphereLight => (o as THREE.HemisphereLight).isHemisphereLight)!;
  const fog = scene.fog as THREE.Fog;
  const checking = ['verify', 'moves', 'lab', 'look'].some((mode) => query.has(mode));
  const asked = Number(query.get('hour'));
  let light = 1;
  const _c = new THREE.Color();
  const daytime: Daytime = {
    hour: checking ? 12 : query.has('hour') && Number.isFinite(asked) ? ((asked % 24) + 24) % 24 : START_HOUR,
    running: !checking,
    get light() {
      return light;
    },
    update(dt) {
      // The night goes by faster than the day: a few minutes of dark, most of play in the light.
      if (this.running) this.hour = (this.hour + ((dt * 24) / DAY_SECONDS) * (light < 0.5 ? NIGHT_PACE : 1)) % 24;
    },
    apply() {
      const up = sunHeight(this.hour);
      // Full light from a little after sunrise; the night's own from a little after sunset.
      light = THREE.MathUtils.smoothstep(up, -0.22, 0.28);
      const dark = 1 - light;
      // Evening and morning: warm low down, while the sun is near the hills.
      const glow = Math.max(0, 1 - Math.abs(up - 0.02) / 0.24) * (1 - skyUniforms.uOvercast.value * 0.8);
      sun.intensity *= THREE.MathUtils.lerp(0.16, 1, light);
      sun.color.lerp(DUSK.sun, glow * 0.7).lerp(NIGHT.moon, dark);
      ambient.intensity *= THREE.MathUtils.lerp(0.38, 1, light);
      ambient.color.lerp(NIGHT.sky, dark * 0.85);
      skyUniforms.uSkyLow.value.lerp(DUSK.low, glow * 0.55).lerp(NIGHT.low, dark);
      skyUniforms.uSkyHigh.value.lerp(NIGHT.high, dark);
      skyUniforms.uCloud.value.lerp(_c.copy(DUSK.low).multiplyScalar(1.1), glow * 0.4).lerp(NIGHT.cloud, dark);
      skyUniforms.uNight.value = dark;
      fog.color.copy(skyUniforms.uSkyLow.value);
      waterUniforms.uWaterGlow.value *= light;
      unlitLight.value = THREE.MathUtils.lerp(0.13, 1, light);
    },
  };
  return daytime;
}
