import * as THREE from 'three';
import { getToonGradientMap } from '../../../engine3d/toonMaterial';

/**
 * The paint on a rock: the game's toon light in bands, over a colour that comes from where the surface is in
 * the world (blotches a metre or two across, darker grain, a few lighter flecks), so two rocks side by side
 * never show a seam and a big one never shows a repeat. Hollows and cracks are darker (rockShape.ts puts their
 * depth in the vertex colour), moss grows on what faces up, and stone near the water is darker and wet.
 *
 * The skin: `skin` takes a painted tiling texture (the Gemini prompts in docs/episodes-one-and-two.md: cave wall
 * stone, wet stone). It is laid on from three sides by world position (triplanar), so it needs no UVs and
 * follows any shape; the hollows, the moss and the light still go over it. With no skin, the colour is made
 * here. See docs/rocks.md.
 */

export interface RockPaint {
  /** The stone's own colour. */
  color?: THREE.ColorRepresentation;
  /** How much moss on what faces up: 0 none .. 1 a lot. */
  moss?: number;
  /** A painted tiling texture to use for the stone's colour (or null). */
  skin?: THREE.Texture | null;
  /** Metres one copy of the skin covers. */
  skinMetres?: number;
  /** Below this height the stone is wet (by water), in metres; -Infinity for none. */
  wetBelow?: number;
  /**
   * Inside a cave: how dark the stone is where no daylight comes in (0 black .. 1 as outside), and up to four places
   * daylight does come in (a mouth, a crack in the roof), each with how far it reaches and how strong it is.
   */
  cave?: { dark: number; lights: Array<{ at: THREE.Vector3; reach: number; strength: number }> };
}

const PARS = /* glsl */ `
varying vec3 vRockWorld;
varying vec3 vRockNormal;
uniform vec3 uMossColor;
uniform float uMoss;
uniform sampler2D uSkin;
uniform float uSkinOn;
uniform float uSkinMetres;
uniform float uWetBelow;
uniform float uCaveOn;
uniform float uCaveDark;
uniform vec4 uCaveLights[4];
uniform float uCaveStrength[4];
float rockHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rockNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rockHash(i), rockHash(i + vec3(1, 0, 0)), f.x), mix(rockHash(i + vec3(0, 1, 0)), rockHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(rockHash(i + vec3(0, 0, 1)), rockHash(i + vec3(1, 0, 1)), f.x), mix(rockHash(i + vec3(0, 1, 1)), rockHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
/** The skin from three sides, blended by which way the surface faces. */
vec3 rockSkin(vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(4.0));
  w /= (w.x + w.y + w.z);
  vec2 s = vec2(1.0 / uSkinMetres);
  return texture2D(uSkin, p.zy * s).rgb * w.x + texture2D(uSkin, p.xz * s).rgb * w.y + texture2D(uSkin, p.xy * s).rgb * w.z;
}
`;

const COLOUR = /* glsl */ `
  {
    vec3 p = vRockWorld;
    vec3 n = normalize(vRockNormal);
    if (uSkinOn > 0.5) {
      diffuseColor.rgb *= rockSkin(p, n);
    } else {
      // Blotches a metre or two across, then the grain, then a few pale flecks.
      float blotch = 0.82 + 0.26 * rockNoise(p * 0.8) + 0.1 * rockNoise(p * 3.1);
      // Warmer and cooler stones side by side, as lichen and iron stain them.
      diffuseColor.rgb *= mix(vec3(0.94, 0.97, 1.03), vec3(1.06, 1.0, 0.92), rockNoise(p * 0.35 + 2.0));
      float grain = 0.93 + 0.07 * rockNoise(p * 11.0);
      float fleck = smoothstep(0.9, 0.97, rockNoise(p * 9.0 + 3.0)) * 0.05;
      // Streaks where rain runs down.
      float streak = 1.0 - 0.14 * smoothstep(0.55, 0.8, rockNoise(vec3(p.x * 3.0, p.y * 0.25, p.z * 3.0) + 9.0));
      diffuseColor.rgb *= blotch * grain * streak;
      diffuseColor.rgb += fleck;
    }
    // Hollows and cracks: dirt and shade gather in them (the vertex colour, from rockShape.ts).
    diffuseColor.rgb *= mix(0.45, 1.0, vColor.r * vColor.r);
    // Moss on what faces up, in patches, and not in the hollows' bottoms only: on the tops.
    // (A painted edge, not a blur: moss is there or it is not, with a short soft rim.)
    float up = smoothstep(0.45, 0.75, n.y);
    float mossField = rockNoise(p * 1.6 + 5.0) * 0.65 + rockNoise(p * 5.0) * 0.35 + up * 0.45 - (1.0 - uMoss) * 0.6;
    float moss = smoothstep(0.66, 0.7, mossField) * step(0.01, uMoss);
    vec3 mossTone = uMossColor * (0.85 + 0.3 * rockNoise(p * 6.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, mossTone, clamp(moss, 0.0, 1.0));
    // Wet by the water: darker.
    float wet = 1.0 - smoothstep(uWetBelow, uWetBelow + 0.25, p.y);
    diffuseColor.rgb *= 1.0 - 0.32 * wet;
    // In a cave: dark, but for the daylight that comes in at a mouth or a crack.
    if (uCaveOn > 0.5) {
      float day = uCaveDark;
      for (int i = 0; i < 4; i++) {
        float near = 1.0 - smoothstep(0.0, uCaveLights[i].w, distance(p, uCaveLights[i].xyz));
        day += uCaveStrength[i] * near * near;
      }
      diffuseColor.rgb *= min(day, 1.15);
    }
  }
`;

/** One material per kind of paint; share it between rocks. */
export function rockMaterial(paint: RockPaint = {}): THREE.MeshToonMaterial {
  const material = new THREE.MeshToonMaterial({ color: paint.color ?? 0x6f685e, gradientMap: getToonGradientMap(), vertexColors: true });
  const uniforms = {
    uMossColor: { value: new THREE.Color(0x5d7038) },
    uMoss: { value: paint.moss ?? 0.6 },
    uSkin: { value: paint.skin ?? null },
    uSkinOn: { value: paint.skin ? 1 : 0 },
    uSkinMetres: { value: paint.skinMetres ?? 3 },
    uWetBelow: { value: paint.wetBelow ?? -1e6 },
    uCaveOn: { value: paint.cave ? 1 : 0 },
    uCaveDark: { value: paint.cave?.dark ?? 1 },
    uCaveLights: { value: [0, 1, 2, 3].map((i) => { const l = paint.cave?.lights[i]; return l ? new THREE.Vector4(l.at.x, l.at.y, l.at.z, l.reach) : new THREE.Vector4(0, -1000, 0, 1); }) },
    uCaveStrength: { value: [0, 1, 2, 3].map((i) => paint.cave?.lights[i]?.strength ?? 0) },
  };
  material.userData.rock = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vRockWorld;\nvarying vec3 vRockNormal;\nvoid main() {')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
  {
    // (Through the instance's own place first, when the rock is one of many drawn at once: the forest's.)
    mat4 rockM = modelMatrix;
    #ifdef USE_INSTANCING
      rockM = modelMatrix * instanceMatrix;
    #endif
    vRockWorld = (rockM * vec4(transformed, 1.0)).xyz;
    vRockNormal = normalize(mat3(rockM) * objectNormal);
  }`
      );
    // The sun's shadow is looked up a little further out along the surface than for other things (the light's own
    // normal bias, times 5): a big curved stone at a grazing angle to the sun otherwise shades itself in stripes
    // (shadow acne; the first boulders' dark side). Other things still cast their shadows on it as before.
    shader.vertexShader = shader.vertexShader.replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace('directionalLightShadows[ i ].shadowNormalBias', 'directionalLightShadows[ i ].shadowNormalBias * 5.0'));
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${PARS}\nvoid main() {`)
      // (In place of the vertex colour's own multiply: the colour here uses it as the depth of the hollows.)
      .replace('#include <color_fragment>', COLOUR);
  };
  // (The paint is in the shader: one program for every rock with the same switches.)
  material.customProgramCacheKey = () => 'rock';
  return material;
}

/** Put a painted skin on (or take it off) a rock material, live: for the rock lab and, later, the Gemini textures. */
export function setRockSkin(material: THREE.MeshToonMaterial, skin: THREE.Texture | null, metres?: number): void {
  const u = material.userData.rock;
  if (!u) return;
  if (skin) {
    skin.wrapS = skin.wrapT = THREE.RepeatWrapping;
    skin.colorSpace = THREE.SRGBColorSpace;
    // (A painted skin brings its own colour: the stone's tint goes white so it is not darkened twice.)
    material.color.set(0xffffff);
  }
  u.uSkin.value = skin;
  u.uSkinOn.value = skin ? 1 : 0;
  if (metres) u.uSkinMetres.value = metres;
}
