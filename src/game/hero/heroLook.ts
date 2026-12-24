/**
 * How the hero looks: the outfit he wears, and the colour of his hair, eyes and skin. Chosen on the creation screen
 * (`?create`, creationScreen.ts), kept with the game's save, and laid on his body wherever it loads (play, ?lab, ?stage,
 * ?pose). See docs/character-creation.md.
 *
 * - Every colour comes from public/assets/palettes.json, the one list of colours a person can have.
 * - The outfit is a painted atlas (tools/paint_outfit.py); beside it, a mask: r, the skin that shows in that outfit;
 *   g, the irises. Skin and eyes are recoloured through it in the body's shader, keeping the drawn shading. With no mask,
 *   the body shows as painted.
 * - The hair is coloured in its own shader (heroHairMesh.ts): a pattern times the colours of the palette's hair.
 *
 * `?outfit=<name>` overrides the outfit, for testing (any painted outfit, offered or not).
 */
import * as THREE from 'three';
import { fetchAsset, loadTexture } from '../assets';
import { eyelids, LID, lidShader } from './eyelids';

export interface HeroLook {
  outfit: string;
  hair: string;
  eyes: string;
  skin: string;
}

export interface HairColour {
  name: string;
  root: string;
  tip: string;
  shine: string;
}
export interface Swatch {
  name: string;
  colour: string;
}
export interface Palette {
  hair: HairColour[];
  eyes: { painted: string; colours: Swatch[] };
  skin: { painted: string; colours: Swatch[] };
  cloth: Swatch[];
}

/**
 * The outfits offered when the hero is made: what a man who starts with nothing could wake in (the owner, 19 December
 * 2026). The others (hero_everyday, woodcutter, farmer) are for later in play, and can be tried with `?outfit=`.
 */
export const OUTFITS: Array<{ id: string; name: string }> = [
  { id: 'hero_start', name: 'Worn linen' },
  { id: 'villager_a', name: 'Blue smock' },
  { id: 'villager_b', name: 'Red waistcoat' },
  { id: 'hero_hoodie', name: 'Hoodie' },
  { id: 'hero_hoodie_dirty', name: 'Hoodie, after the cave' },
];

/** The body the outfits are painted on: they use its UVs, so they are laid on no other. */
export const OUTFIT_BODY = 'hero_base';

const SAVE_KEY = 'spire.hero.v1';

const query = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const OUTFIT_PARAM = query.get('outfit');
const OUTFIT_OVERRIDE = OUTFIT_PARAM && /^\w+$/.test(OUTFIT_PARAM) ? OUTFIT_PARAM : null;

// ----- The palette -----

let palette: Promise<Palette> | null = null;
/** The palette (public/assets/palettes.json), read once. */
export function loadPalette(): Promise<Palette> {
  if (!palette)
    palette = fetchAsset('palettes.json').then((buf) => {
      if (!buf) throw new Error('public/assets/palettes.json is missing');
      return JSON.parse(new TextDecoder().decode(buf)) as Palette;
    });
  return palette;
}

/** The look when nothing has been chosen: the first of every list. */
export function defaultLook(p: Palette): HeroLook {
  return { outfit: OUTFITS[0].id, hair: p.hair[0].name, eyes: p.eyes.colours[0].name, skin: p.skin.colours[0].name };
}

// ----- The save -----

/** The look the player chose, or null when no hero has been made yet. */
export function savedLook(): HeroLook | null {
  try {
    const kept = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Partial<HeroLook> | null;
    if (!kept || typeof kept.outfit !== 'string') return null;
    return { outfit: kept.outfit, hair: kept.hair ?? '', eyes: kept.eyes ?? '', skin: kept.skin ?? '' };
  } catch {
    return null;
  }
}

export function saveLook(look: HeroLook): void {
  const { outfit, hair, eyes, skin } = look;
  localStorage.setItem(SAVE_KEY, JSON.stringify({ outfit, hair, eyes, skin }));
}


/**
 * The look now worn: the one being chosen on the creation screen, else the saved one, else the default; `?outfit=`
 * over any of them. Names not in the palette fall back to its first.
 */
export async function currentLook(): Promise<HeroLook> {
  const p = await loadPalette();
  const base = defaultLook(p);
  const chosen = live ?? savedLook() ?? base;
  const known = <T extends { name: string }>(list: T[], name: string, fallback: string) => (list.some((c) => c.name === name) ? name : fallback);
  return {
    outfit: OUTFIT_OVERRIDE ?? (/^\w+$/.test(chosen.outfit) ? chosen.outfit : base.outfit),
    hair: known(p.hair, chosen.hair, base.hair),
    eyes: known(p.eyes.colours, chosen.eyes, base.eyes),
    skin: known(p.skin.colours, chosen.skin, base.skin),
  };
}

// ----- Laying it on the body and hair -----

interface BodyUniforms {
  uLookMask: { value: THREE.Texture | null };
  uLookOn: { value: number };
  /** The chosen skin over the painted one, channel by channel (linear): the drawn shading is kept as a ratio. */
  uSkinTint: { value: THREE.Vector3 };
  /** The chosen skin (linear), the painted skin's lightness, and how far toward the chosen colour at the drawn lightness. */
  uSkinColour: { value: THREE.Color };
  uSkinLight: { value: number };
  uSkinFlat: { value: number };
  /** The chosen iris colour (linear) and the painted iris's lightness: the iris is its own lightness times the colour. */
  uIris: { value: THREE.Color };
  uIrisLight: { value: number };
}
interface HairUniforms {
  uRoot: { value: THREE.Color };
  uTip: { value: THREE.Color };
  uShine: { value: THREE.Color };
}

/** Everything now wearing the look, so the creation screen can change it live. */
const bodies = new Set<{ material: THREE.MeshToonMaterial; u: BodyUniforms }>();
const hairs = new Set<HairUniforms>();
/** The look being chosen on the creation screen (not yet saved). */
let live: HeroLook | null = null;

/**
 * How far a chosen skin is laid on as one colour at the drawn lightness, rather than as the drawn colour scaled: with the
 * scaling alone, the drawing's warm shading under the chin and on the chest went a deep red on darker skin (19 December
 * 2026, scratch picture in docs/character-creation.md).
 */
const SKIN_FLAT = 0.6;

const luminance = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** The skin and the irises recoloured, with the eyelids (eyelids.ts) laid over the paint first, so they are skin like the rest. */
const recolour = (lid: ReturnType<typeof lidShader>) => /* glsl */ `
  #include <map_fragment>
  #ifdef USE_MAP
  {
    vec2 lookMask = texture2D(uLookMask, vMapUv).rg * uLookOn;
    ${lid.paint}
    float light = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    // Skin: the drawn colour scaled to the chosen (keeps blush and lips), leaning toward the chosen colour at the drawn
    // lightness (one hue all over, so the drawn neck's shading does not go red on darker skin) by uSkinFlat.
    vec3 skin = mix(diffuseColor.rgb * uSkinTint, uSkinColour * light / uSkinLight, uSkinFlat);
    diffuseColor.rgb = mix(diffuseColor.rgb, skin, lookMask.r);
    diffuseColor.rgb = mix(diffuseColor.rgb, uIris * clamp(light / uIrisLight, 0.0, 3.0), lookMask.g);
    ${lid.lash}
  }
  #endif`;

/** Give a body's material the recolouring (once): its uniforms start off, with no mask. */
function recolourable(material: THREE.MeshToonMaterial, lidOf: { value: number } = LID): BodyUniforms {
  const had = material.userData.look as BodyUniforms | undefined;
  if (had) return had;
  const u: BodyUniforms = {
    uLookMask: { value: null },
    uLookOn: { value: 0 },
    uSkinTint: { value: new THREE.Vector3(1, 1, 1) },
    uSkinColour: { value: new THREE.Color(1, 1, 1) },
    uSkinLight: { value: 1 },
    uSkinFlat: { value: 0 },
    uIris: { value: new THREE.Color(1, 1, 1) },
    uIrisLight: { value: 1 },
  };
  material.userData.look = u;
  const inner = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    inner.call(material, shader, renderer);
    Object.assign(shader.uniforms, u, { uLid: lidOf });
    const lid = lidShader(OUTFIT_BODY);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${lid.vertexPars}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${lid.vertex}`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uLookMask;
        uniform float uLookOn;
        uniform vec3 uSkinTint;
        uniform vec3 uSkinColour;
        uniform float uSkinLight;
        uniform float uSkinFlat;
        uniform vec3 uIris;
        uniform float uIrisLight;
        ${lid.pars}`
      )
      .replace('#include <map_fragment>', recolour(lid));
  };
  const key = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${key()}|look|lids`;
  return u;
}

const atlases = new Map<string, Promise<{ map: THREE.Texture | null; mask: THREE.Texture | null }>>();

/** glTF's way up, as the body's own texture. */
const loadImageTexture = (path: string, colour: boolean) => loadTexture(path, { colour, flipY: false });

/** An outfit's painted atlas and its mask (either may be missing: null). */
export function outfitTextures(outfit: string): Promise<{ map: THREE.Texture | null; mask: THREE.Texture | null }> {
  let got = atlases.get(outfit);
  if (!got) {
    got = Promise.all([loadImageTexture(`outfits/${outfit}/atlas_2k.jpg`, true), loadImageTexture(`outfits/${outfit}/mask_2k.png`, false)]).then(
      ([map, mask]) => {
        if (!map) console.warn(`Outfit "${outfit}" not found at outfits/${outfit}/atlas_2k.jpg; keeping the body as painted`);
        return { map, mask: map ? mask : null };
      }
    );
    atlases.set(outfit, got);
  }
  return got;
}

/** The colours of a look, as uniforms take them. */
async function colours(look: HeroLook) {
  const p = await loadPalette();
  const skin = new THREE.Color(p.skin.colours.find((c) => c.name === look.skin)?.colour ?? p.skin.painted);
  const painted = new THREE.Color(p.skin.painted);
  const eyes = new THREE.Color(p.eyes.colours.find((c) => c.name === look.eyes)?.colour ?? p.eyes.painted);
  const hair = p.hair.find((h) => h.name === look.hair) ?? p.hair[0];
  return {
    skinTint: new THREE.Vector3(skin.r / painted.r, skin.g / painted.g, skin.b / painted.b),
    skin,
    skinLight: luminance(painted),
    // None for the painted skin itself, which stays exactly as painted; SKIN_FLAT for a tone a little way off it.
    skinFlat: SKIN_FLAT * Math.min(1, Math.hypot(skin.r - painted.r, skin.g - painted.g, skin.b - painted.b) / 0.08),
    iris: eyes,
    irisLight: luminance(new THREE.Color(p.eyes.painted)),
    hair: { root: new THREE.Color(hair.root), tip: new THREE.Color(hair.tip), shine: new THREE.Color(hair.shine) },
  };
}

async function dress(body: { material: THREE.MeshToonMaterial; u: BodyUniforms }, look: HeroLook): Promise<void> {
  const [{ map, mask }, c] = await Promise.all([outfitTextures(look.outfit), colours(look)]);
  const { material, u } = body;
  if (map && material.map !== map) {
    if (material.map) {
      map.wrapS = material.map.wrapS;
      map.wrapT = material.map.wrapT;
    }
    material.map = map;
  }
  // The mask belongs to the paint it was made with: off when the atlas did not come.
  u.uLookMask.value = map ? mask : null;
  u.uLookOn.value = map && mask ? 1 : 0;
  u.uSkinTint.value.copy(c.skinTint);
  u.uSkinColour.value.copy(c.skin);
  u.uSkinLight.value = c.skinLight;
  u.uSkinFlat.value = c.skinFlat;
  u.uIris.value.copy(c.iris);
  u.uIrisLight.value = c.irisLight;
}

/**
 * Lay the look on a body's toon material, now and whenever it changes. Only the body the outfits are painted on
 * (`OUTFIT_BODY`) takes them; it resolves once the outfit's textures are on.
 */
export async function wearLook(material: THREE.MeshToonMaterial): Promise<void> {
  const body = { material, u: recolourable(material) };
  bodies.add(body);
  try {
    await dress(body, await currentLook());
  } catch (err) {
    console.warn('The hero\'s look could not be laid on; the body shows as painted', err);
  }
}

/**
 * Lay a look of its own on a body's toon material: another person (people/person.ts), who wears the same body with
 * another outfit and colours. It is not the hero's look and does not change with his (`showLook`). `lid`: that
 * person's own eyelids, 0 open to 1 shut, so that nobody blinks with the hero.
 */
export async function wearOwnLook(material: THREE.MeshToonMaterial, look: HeroLook, lid: { value: number }): Promise<void> {
  await dress({ material, u: recolourable(material, lid) }, look);
}

/** Colour a hair's uniforms as the look has it, now and whenever it changes. */
export async function wearHairColour(u: HairUniforms): Promise<void> {
  hairs.add(u);
  try {
    const c = await colours(await currentLook());
    u.uRoot.value.copy(c.hair.root);
    u.uTip.value.copy(c.hair.tip);
    u.uShine.value.copy(c.hair.shine);
  } catch (err) {
    console.warn('The hair\'s colour could not be read from the palette', err);
    u.uRoot.value.set(0x34241a);
    u.uTip.value.set(0x5a3e2c);
    u.uShine.value.set(0x76583f);
  }
}

/** Change the look on everything wearing it (the creation screen, while choosing). Not saved: see `saveLook`. */
export async function showLook(look: HeroLook): Promise<void> {
  live = look;
  const now = await currentLook();
  await Promise.all([...bodies].map((b) => dress(b, now)));
  const c = await colours(now);
  for (const u of hairs) {
    u.uRoot.value.copy(c.hair.root);
    u.uTip.value.copy(c.hair.tip);
    u.uShine.value.copy(c.hair.shine);
  }
}

/** Stop changing a body or hair that has gone (so the creation screen's are let go when the game starts). */
export function forgetWearers(): void {
  bodies.clear();
  hairs.clear();
}

// For scripts and the console, in play and every lab: `await __APPEARANCE__.show({ ...look, eyes: 'green' })`;
// `__APPEARANCE__.eyelids.pin(0.5)` holds his eyelids there (0 open, 1 shut), `pin(null)` lets them go.
if (typeof window !== 'undefined')
  (window as unknown as Record<string, unknown>).__APPEARANCE__ = { show: showLook, current: currentLook, palette: loadPalette, eyelids };
