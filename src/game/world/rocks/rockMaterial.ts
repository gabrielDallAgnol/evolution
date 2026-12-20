import { QUALITY } from '../../quality';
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
// How the skin is laid: x metres across one stone (0: the picture as drawn, tiled), y how much wider than tall,
// z how dark the cracks between stones are, w how much one stone differs from the next.
uniform vec4 uCells;
// The skin's tone: tint (times), then x lightness, y contrast.
uniform vec3 uTint;
uniform vec2 uTone;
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
vec2 rockHash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
/**
 * The skin on one side (q: metres across that side). With no stones, the picture as drawn. With stones, the side is
 * cut into irregular stones (a Voronoi pattern, wider than tall for beds), and each stone shows its own piece of the
 * picture, turned a little and shifted, a little lighter or darker, warmer or cooler: so the picture never repeats
 * as a pattern, and a drawing of any stone can make a wall of any size. \`toEdge\` is metres to the nearest crack.
 */
vec3 rockSide(vec2 q, float side, out float toEdge) {
  vec2 s = q / uSkinMetres;
  vec2 dx = dFdx(s), dy = dFdy(s);
  toEdge = 1e3;
  if (uCells.x <= 0.0) return textureGrad(uSkin, s, dx, dy).rgb;
  vec2 size = vec2(uCells.x * uCells.y, uCells.x);
  vec2 g = q / size;
  vec2 i = floor(g), f = fract(g);
  vec2 mg = vec2(0.0), mr = vec2(0.0);
  float md = 8.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) {
    vec2 o = vec2(float(j), float(k));
    vec2 r = o + 0.1 + 0.8 * rockHash2(i + o + side * 31.0) - f;
    float d = dot(r * size, r * size);
    if (d < md) { md = d; mr = r; mg = o; }
  }
  // The distance to the nearest crack, in metres (the stones' borders, measured in the side's own metres).
  float ed = 8.0;
  // (Only the stones round the nearest: nine, not twenty-five. Now and then a crack is placed a little off where a
  // stone two away would have bent it; nobody sees it, and it costs a third.)
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) {
    vec2 o = mg + vec2(float(j), float(k));
    vec2 r = o + 0.1 + 0.8 * rockHash2(i + o + side * 31.0) - f;
    vec2 a = mr * size, b = r * size;
    if (dot(a - b, a - b) > 1e-6) ed = min(ed, dot(0.5 * (a + b), normalize(b - a)));
  }
  toEdge = ed;
  vec2 h = rockHash2(i + mg + side * 31.0 + 7.3);
  float ang = (h.x - 0.5) * 0.9;
  mat2 R = mat2(cos(ang), sin(ang), -sin(ang), cos(ang));
  vec3 c = textureGrad(uSkin, R * s + h * 11.0, R * dx, R * dy).rgb;
  c *= 1.0 + uCells.w * (h.y * 2.0 - 1.0);
  c *= mix(vec3(0.97, 0.99, 1.03), vec3(1.03, 1.0, 0.95), h.x);
  // Near a crack the stone turns down into it: a little darker.
  c *= mix(0.78, 1.0, smoothstep(0.0, 0.14, ed));
  return c;
}
float rockSkinEdge;
/** The skin from three sides, blended by which way the surface faces; sets rockSkinEdge (metres to a crack). */
vec3 rockSkin(vec3 p, vec3 n) {
  // (Sharper blending when cut into stones: each side is a search, and most of the surface then needs one.)
  vec3 w = pow(abs(n), vec3(uCells.x > 0.0 ? 8.0 : 4.0));
  w /= (w.x + w.y + w.z);
  float cut = uCells.x > 0.0 ? 0.12 : 0.02;
  vec3 c = vec3(0.0);
  float ex = 1e3, ey = 1e3, ez = 1e3;
  if (w.x > cut) c += rockSide(p.zy, 1.0, ex) * w.x;
  if (w.y > cut) c += rockSide(p.xz, 2.0, ey) * w.y;
  if (w.z > cut) c += rockSide(p.xy, 3.0, ez) * w.z;
  c /= max(w.x * step(cut, w.x) + w.y * step(cut, w.y) + w.z * step(cut, w.z), 1e-3);
  // (The crack of whichever side shows most.)
  rockSkinEdge = w.x > w.y && w.x > w.z ? ex : (w.y > w.z ? ey : ez);
  // Big soft patches, so a wall of one stone is not one even colour.
  c *= 0.9 + 0.2 * rockNoise(p * 0.3 + 4.0);
  c = (c - 0.5) * uTone.y + 0.5;
  return max(c, 0.0) * uTint * uTone.x;
}
`;

const COLOUR = /* glsl */ `
  {
    vec3 p = vRockWorld;
    vec3 n = normalize(vRockNormal);
    float skinLum = 0.55;
    rockSkinEdge = 1e3;
    if (uSkinOn > 0.5) {
      vec3 sk = rockSkin(p, n);
      skinLum = dot(sk, vec3(0.3, 0.55, 0.15));
      diffuseColor.rgb *= sk;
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
    // (The moss takes the painted stone's light and shade, so it reads as growing on it and not as a flat sticker;
    // and it is a little darker at its rim.)
    vec3 mossTone = uMossColor * (0.85 + 0.3 * rockNoise(p * 6.0)) * clamp(0.55 + 0.8 * skinLum, 0.6, 1.25);
    mossTone *= mix(0.72, 1.0, smoothstep(0.66, 0.74, mossField));
    diffuseColor.rgb = mix(diffuseColor.rgb, mossTone, clamp(moss, 0.0, 1.0));
    // The cracks between the stones: ink, over the moss too. Thin, and fading with distance rather than thickening.
    float edgeW = fwidth(rockSkinEdge);
    float crack = (1.0 - smoothstep(0.016, 0.016 + edgeW * 1.5, rockSkinEdge)) * clamp(0.025 / max(edgeW, 1e-4), 0.0, 1.0);
    diffuseColor.rgb *= 1.0 - uCells.z * crack;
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
    uCells: { value: new THREE.Vector4(0, 1, 0, 0) },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uTone: { value: new THREE.Vector2(1, 1) },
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

/** How a skin is laid on the stone and toned: rocks/skins.ts. Every field has a default that leaves the picture as drawn. */
export interface SkinLook {
  /** Metres across one stone, when the skin is cut into stones (0 or none: the picture tiled as drawn). */
  stone?: number;
  /** How much wider than tall a stone is (beds: 2). */
  wide?: number;
  /** How dark the cracks between stones are, 0..1. */
  ink?: number;
  /** How much one stone differs in lightness from the next, 0..0.4. */
  vary?: number;
  /** Times the colour, as red, green, blue. */
  tint?: [number, number, number];
  /** Lightness, times (1: as drawn). */
  light?: number;
  /** Contrast about the middle grey (1: as drawn). */
  contrast?: number;
}

/** Put a painted skin on (or take it off) a rock material, live: for the rock lab and the Gemini textures. */
export function setRockSkin(material: THREE.MeshToonMaterial, skin: THREE.Texture | null, metres?: number, look: SkinLook = {}): void {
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
  // (On a phone, light quality: the picture as drawn, only toned: cutting it into stones is three searches a pixel.)
  u.uCells.value.set(QUALITY.stoneCells ? look.stone ?? 0 : 0, look.wide ?? 1, look.ink ?? 0, look.vary ?? 0);
  u.uTint.value.setRGB(...(look.tint ?? [1, 1, 1]));
  u.uTone.value.set(look.light ?? 1, look.contrast ?? 1);
}
