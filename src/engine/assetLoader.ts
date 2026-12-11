import type { SpriteAssetInfo, SpriteAtlas } from './types';

export interface LoadedAssets {
  atlas: SpriteAtlas;
  manifest: Record<string, SpriteAssetInfo>;
  walkReference: HTMLImageElement;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

export async function loadCharacterAssets(): Promise<LoadedAssets> {
  const res = await fetch('./assets/manifest.json');
  if (!res.ok) {
    throw new Error(`Failed to load asset manifest (${res.status})`);
  }
  const manifest = (await res.json()) as Record<string, SpriteAssetInfo>;
  const entries = Object.entries(manifest);

  const [walkReference, ...images] = await Promise.all([
    loadImage('./assets/reference/walk_sheet.png'),
    ...entries.map(([, info]) => loadImage(`./${info.file}`)),
  ]);

  const atlas: SpriteAtlas = {};
  entries.forEach(([key], idx) => {
    atlas[key] = images[idx];
  });

  return { atlas, manifest, walkReference };
}
