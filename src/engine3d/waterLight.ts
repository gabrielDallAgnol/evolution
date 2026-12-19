import * as THREE from 'three';

/**
 * What the water and the weather do to everything else: the light thrown up by the water on trunks,
 * leaves and people near it, and the wet. The values are shared by every toon material, and stay at
 * "no water, dry" until src/game/world/water.ts and weather.ts set them, so the studio and the labs are as before.
 */

const nothing = new THREE.DataTexture(new Float32Array([50, 0, 0, 0]), 1, 1, THREE.RGBAFormat, THREE.FloatType);
nothing.needsUpdate = true;

export const waterUniforms = {
  /** The survey of land.ts: metres to the waterline, height, flow. */
  uLand: { value: nothing as THREE.Texture },
  /** The corner it starts at, and one over its size. */
  uLandRect: { value: new THREE.Vector4(0, 0, 1e-6, 1e-6) },
  uWaterTime: { value: 0 },
  /** How strongly sunlight plays off the water, 0 under thick cloud. */
  uWaterGlow: { value: 0 },
  /** 0 dry .. 1 soaked: the world under the open sky. */
  uWet: { value: 0 },
  /** The rain map: height of what stops the rain, and of leaves (see src/game/world/rainMap.ts). */
  uCover: { value: nothing as THREE.Texture },
  /** The corner it starts at, one over its size, and 1 once there is one. */
  uCoverRect: { value: new THREE.Vector4(0, 0, 1, 0) },
};

/**
 * `plain` is the lighter way (light quality, src/game/quality.ts sets it before any shader is made): one net of light
 * thrown up by the water in place of two laid over each other, and the same on the water's own bed. Each net is four
 * turns of sines and a square root for every point within reach of the water.
 */
export const waterLook = { plain: false };
/** The line to put first in a fragment shader that holds WATER_LIGHT. */
export const waterDefines = (): string => (waterLook.plain ? '#define WATER_PLAIN\n' : '');

export const WATER_LIGHT_PARS = /* glsl */ `
uniform highp sampler2D uLand;
uniform vec4 uLandRect;
uniform float uWaterTime;
uniform float uWaterGlow;
uniform float uWet;
uniform highp sampler2D uCover;
uniform vec4 uCoverRect;
/** Height of the first thing that stops the rain over a place, and of the first leaf. */
vec2 coverAt(vec2 p) {
  vec2 q = (p - uCoverRect.xy) * uCoverRect.z;
  if (uCoverRect.w < 0.5 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return vec2(-100.0);
  return texture2D(uCover, vec2(q.x, 1.0 - q.y)).rg;
}
/** Beyond the map all is open. */
bool mapped(vec2 p) {
  vec2 q = abs((p - uCoverRect.xy) * uCoverRect.z - 0.5);
  return uCoverRect.w > 0.5 && max(q.x, q.y) < 0.5;
}
/** How much of the rain reaches a point: 1 in the open, less under leaves, 0 under cover. */
float openAt(vec3 at) {
  if (!mapped(at.xz)) return 1.0;
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 c = coverAt(at.xz + (vec2(float(i / 2), mod(float(i), 2.0)) - 0.5) * 0.24);
    sum += step(c.x, at.y + 0.2) * (c.y > at.y + 0.2 ? 0.75 : 1.0);
  }
  return sum * 0.25;
}
vec4 landAt(vec2 p) { return texture2D(uLand, clamp((p - uLandRect.xy) * uLandRect.zw, 0.0, 1.0)); }
/** The net of bright lines that sunlight makes through moving water. About 0..1, mostly low. */
float caustic(vec2 p, float t) {
  vec2 q = mod(p * 6.2831853, 6.2831853) - 250.0;
  vec2 i = q;
  float c = 1.0;
  for (int n = 1; n < 5; n++) {
    float s = t * (1.0 - 3.5 / float(n));
    i = q + vec2(cos(s - i.x) + sin(s + i.y), sin(s - i.y) + cos(s + i.x));
    c += 1.0 / length(vec2(q.x / (sin(i.x + s) / 0.005), q.y / (cos(i.y + s) / 0.005)));
  }
  c = 1.17 - pow(c / 4.0, 1.4);
  return min(pow(abs(c), 8.0), 1.6);
}
`;

/** In a lit toon fragment, just before the colour is written. */
export const WATER_LIGHT = /* glsl */ `
if (uWaterGlow > 0.0 || uWet > 0.0 || uSoak.x > 0.0 || uDip.x > 0.0) {
  mat3 toWorld = transpose(mat3(viewMatrix));
  vec3 at = cameraPosition - toWorld * vViewPosition;
  vec3 facesTo = toWorld * normalize(vNormal);
  // What moves about carries its own wetness; what stands still reads it off the rain map, a hand's breadth out from its skin.
  float soaked = 0.0;
  float darker = uStuff.x;
  if (uSoak.w > 0.5) {
    float high = at.y - uSoak.y;
    soaked = smoothstep(0.0, 1.0, uSoak.x * 1.7 - (1.0 - clamp(high / uSoak.z, 0.0, 1.0)) * 0.7);
    soaked = max(soaked, uDip.x * (1.0 - smoothstep(uDip.y - 0.03, uDip.y + 0.04, high + 0.02 * sin(at.x * 41.0) * cos(at.z * 37.0))));
    #ifdef USE_SKINNING
      darker *= 1.0 - 0.85 * vBare;
    #endif
  } else if (uWet > 0.0) soaked = uWet * openAt(at + facesTo * 0.14);
  if (soaked > 0.0) {
    float grey = dot(outgoingLight, vec3(0.3, 0.59, 0.11));
    outgoingLight = max(mix(vec3(grey), outgoingLight, 1.0 + 0.3 * soaked * step(0.01, darker)), 0.0) * (1.0 - darker * soaked);
    float edge = 1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0);
    outgoingLight += vec3(0.5, 0.56, 0.62) * uStuff.y * soaked * (0.12 * max(facesTo.y, 0.0) + pow(edge, 2.5));
  }
  float shore = landAt(at.xz).r;
  if (uWaterGlow > 0.0 && shore < 4.5 && at.y < 6.0) {
    // Thrown up from the water, so it falls on what faces the water, or faces down.
    vec2 to = -vec2(landAt(at.xz + vec2(0.5, 0.0)).r - shore, landAt(at.xz + vec2(0.0, 0.5)).r - shore) * 2.0;
    vec3 n = facesTo;
    float faces = clamp(dot(n, normalize(vec3(to.x, -0.45, to.y))) * 0.9 + 0.25, 0.0, 1.0);
    float reach = (1.0 - smoothstep(0.3, 4.5, shore)) * (1.0 - smoothstep(1.2, 6.0, at.y));
    // (The net is the dear part: not worked out where none of it would show.)
    if (faces * reach > 0.002) {
      vec2 sheet = vec2(at.x - at.z, at.y * 1.2 + (at.x + at.z) * 0.35);
      #ifdef WATER_PLAIN
        float dance = 1.35 * caustic(sheet * 0.5, uWaterTime * 0.9);
      #else
        float dance = caustic(sheet * 0.5, uWaterTime * 0.9) + 0.6 * caustic(sheet * 0.31 + 0.4, uWaterTime * 0.7 + 4.0);
      #endif
      outgoingLight += (diffuseColor.rgb + 0.07) * vec3(1.0, 0.95, 0.78) * dance * faces * reach * uWaterGlow * 5.0;
    }
  }
}
`;
