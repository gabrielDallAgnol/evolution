import * as THREE from 'three';
import { loadTexture } from '../../assets';
import { paintedStone } from './paintedStone';
import { setRockSkin } from './rockMaterial';

/**
 * The painted stone skins: tiling textures drawn by Gemini (docs/gemini-art-brief.md), each for one kind of stone.
 * Until a file is set here, the stone wears the skin drawn in code (paintedStone.ts) with the seed given. To use a
 * drawing: save it at the path in the brief and set `file` to that path (from `public/`), nothing else.
 */
export const STONE_SKINS: Record<'cliff' | 'cave' | 'wet' | 'boulder', { file: string | null; metres: number; fallback: number }> = {
  // The outcrop's face and the big rocks on it: weathered bedded stone, warm grey.
  cliff: { file: 'assets/land/textures/rock_cliff.png', metres: 7, fallback: 2 },
  // The inside of the cave: water-worn limestone, cooler and darker.
  cave: { file: 'assets/land/textures/rock_cave.png', metres: 3.5, fallback: 3 },
  // The stones round the falls and the pools, and along the stream: dark, damp, mossy.
  wet: { file: 'assets/land/textures/rock_wet.png', metres: 3.2, fallback: 1 },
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
  void wait.then((tex) => tex && setRockSkin(material, tex, metres ?? skin.metres));
}
