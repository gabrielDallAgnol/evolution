import * as THREE from 'three';
import { SUN_OFFSET } from './daylight';

/** The sky as the dome, the pool and the puddles all see it. weather.ts moves the values. */
export const skyUniforms = {
  uSkyLow: { value: new THREE.Color(0x8a93a6) },
  uSkyHigh: { value: new THREE.Color(0x5f7fb0) },
  uCloud: { value: new THREE.Color(0xe9e6e0) },
  /** 0 a few clouds .. 1 covered. */
  uOvercast: { value: 0.25 },
  uSkyTime: { value: 0 },
  /** 0 by day .. 1 in the depth of the night (daytime.ts): stars come out. */
  uNight: { value: 0 },
  /** Where the light comes from, lower than the sun that casts the shadows: a low sun is what makes water glitter. */
  uGleam: { value: new THREE.Vector3(SUN_OFFSET.x, 8.5, SUN_OFFSET.z).normalize() },
};

/** `skyAt(direction)`: the sky's colour as it is shown (linear, and not to be tone mapped). */
export const SKY_PARS = /* glsl */ `
uniform vec3 uSkyLow;
uniform vec3 uSkyHigh;
uniform vec3 uCloud;
uniform float uOvercast;
uniform float uSkyTime;
uniform float uNight;
uniform vec3 uGleam;
float skyHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float skyNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), f.x), mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + 1.0), f.x), f.y);
}
vec3 skyAt(vec3 d) {
  float up = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uSkyLow, uSkyHigh, pow(up, 0.6));
  float toward = max(dot(d, uGleam), 0.0);
  c += vec3(1.0, 0.86, 0.62) * (0.22 * pow(toward, 6.0) + 0.35 * pow(toward, 60.0)) * (1.0 - uOvercast * 0.95) * (1.0 - uNight);
  if (uNight > 0.0) {
    // Stars: a few to a patch of sky, twinkling, gone behind cloud and low down in the air.
    vec2 sp = d.xz / (up + 0.35) * 160.0;
    vec2 cell = floor(sp);
    float h = skyHash(cell);
    float star = step(0.985, h) * (1.0 - smoothstep(0.06, 0.2, length(sp - cell - 0.5)));
    star *= 0.6 + 0.4 * sin(uSkyTime * 3.0 + h * 90.0);
    c += vec3(0.85, 0.9, 1.0) * star * uNight * uNight * smoothstep(0.04, 0.3, d.y) * (1.0 - uOvercast);
  }
  vec2 p = d.xz / (up + 0.18) * 1.5 + uSkyTime * vec2(0.012, 0.007);
  float n = 0.5 * skyNoise(p) + 0.27 * skyNoise(p * 2.1 + 7.0) + 0.15 * skyNoise(p * 4.3 + 3.0) + 0.08 * skyNoise(p * 8.7);
  float cover = smoothstep(0.66 - 0.5 * uOvercast, 0.86 - 0.3 * uOvercast, n + 0.12);
  // Lit from above and thick underneath: the thicker, the darker.
  vec3 cloud = uCloud * (1.0 - 0.3 * smoothstep(0.5, 0.85, n)) + vec3(0.12, 0.09, 0.04) * pow(toward, 4.0) * (1.0 - uOvercast);
  return mix(c, cloud, cover * smoothstep(0.02, 0.25, d.y) * 0.9);
}
`;

/** Rings from raindrops, and the waves every sheet of water shares. `uRipple` holds slopes and height, repeating. */
export const RIPPLE_PARS = /* glsl */ `
uniform sampler2D uRipple;
uniform float uRain;
vec3 ringHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
/** The slope of the rings that rain makes: a drop to a cell, each in its own time. */
vec2 rainSlope(vec2 p, float t) {
  vec2 sum = vec2(0.0);
  for (int k = 0; k < 3; k++) {
    float size = 0.34 + 0.15 * float(k);
    vec2 q = p / size + float(k) * 17.3;
    vec2 cell = floor(q);
    float own = ringHash(cell + 3.7 * float(k)).x;
    float clock = t * (1.25 - 0.2 * float(k)) + own * 9.0;
    vec3 h = ringHash(cell + floor(clock) * 1.37);
    if (h.z > uRain) continue;
    float age = fract(clock);
    vec2 d = q - cell - (0.32 + 0.36 * h.xy);
    float r = length(d);
    float front = age * 0.34;
    float x = (r - front) * 34.0;
    sum += d / max(r, 0.02) * sin(x) * exp(-x * x * 0.09) * (1.0 - age) * (1.0 - age) * smoothstep(0.5, 0.36, r);
  }
  return sum;
}
`;
