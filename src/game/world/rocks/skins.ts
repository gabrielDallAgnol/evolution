import * as THREE from 'three';
import { loadTexture } from '../../assets';
import { paintedStone } from './paintedStone';
import { setRockSkin, type SkinLook } from './rockMaterial';

/**
 * The stone of each kind of rock. Its paint is made here, from a picture: Gemini's drawings (docs/gemini-art-brief.md)
 * are surface only, the grain and the colour of a stone; how it is laid on the rock is code. With `stone` set, the
 * surface is cut into irregular stones of that size, each showing its own piece of the picture, turned and toned a
 * little, with ink in the cracks: so one picture makes a wall of any size and never repeats. Lightness, tint and
 * contrast are numbers. A look that is wrong is fixed here, by a number, not by drawing again.
 *
 * Until a file is set, the stone wears the skin drawn in code (paintedStone.ts) with the seed given, as drawn.
 * Try a look live in the rock lab: `__ROCK__.look({ file, stone: 1.2, ink: 0.8, light: 1.2 })`.
 */
export interface StoneSkin extends SkinLook {
  /** The picture, from `public/`; null for the one drawn in code. */
  file: string | null;
  /** Metres one copy of the picture covers. */
  metres: number;
  /** The seed of the skin drawn in code, while there is no picture. */
  fallback: number;
}

export const STONE_SKINS: Record<'cliff' | 'cave' | 'wet' | 'boulder', StoneSkin> = {
  // The outcrop's face and the big rocks on it: weathered bedded stone, warm grey, in stones wider than tall.
  // (From the boulders' granite, warmed: Gemini's own cliff drawing is a built wall of even blocks, and a picture of
  // blocks cut into stones still shows its blocks. Kept as rock_cliff.png, unused.)
  cliff: { file: 'assets/land/textures/rock_boulder.png', metres: 5, fallback: 2, stone: 2.2, wide: 2.0, ink: 0.4, vary: 0.14, tint: [1.08, 0.98, 0.84], light: 0.95, contrast: 0.85 },
  // The inside of the cave: water-worn limestone, cooler and darker. (Rounded already: as drawn.)
  cave: { file: 'assets/land/textures/rock_cave.png', metres: 3.5, fallback: 3 },
  // The stones round the falls and the pools, and along the stream: damp, mossy; lighter than drawn, which reads black.
  wet: { file: 'assets/land/textures/rock_wet.png', metres: 3.2, fallback: 1, stone: 0.9, wide: 1.2, ink: 0.45, vary: 0.12, light: 1.35, contrast: 0.9 },
  // The boulders in the woods: old rounded stones under the trees.
  boulder: { file: 'assets/land/textures/rock_boulder.png', metres: 2.5, fallback: 4 },
};

const loaded = new Map<string, Promise<THREE.Texture | null>>();

/**
 * Put the skin for `kind` on a rock material: the drawn one if its file is set, else the one drawn in code. The code's
 * goes on at once; a drawing replaces it when it has loaded (and if it fails to load, the code's stays, with a warning).
 */
export function wearStoneSkin(material: THREE.MeshToonMaterial, kind: keyof typeof STONE_SKINS, metres?: number): void {
  const skin = STONE_SKINS[kind];
  setRockSkin(material, paintedStone(skin.fallback), metres ?? skin.metres);
  if (!skin.file) return;
  const file = skin.file;
  let wait = loaded.get(file);
  if (!wait) {
    // (Its packed copy if `npm run assets` has made one: an eighth of the download and of the chip's memory.)
    wait = loadTexture(file.replace(/^\/*assets\//, '')).then((t) => {
      if (t) t.anisotropy = 4;
      else console.warn(`stone skin ${file} did not load; the one drawn in code stays`);
      return t;
    });
    loaded.set(file, wait);
  }
  void wait.then((tex) => tex && setRockSkin(material, tex, metres ?? skin.metres, skin));
}
