import * as THREE from 'three';
import { createGlbLoader } from '../engine3d/glbLoader';
import { attachInkOutline, createToonMaterial } from '../engine3d/toonMaterial';

function baseWithTrailingSlash(): string {
  const u = new URL(document.baseURI);
  // If opened behind a proxy at e.g. /proxy/5173 (without trailing slash), append '/'
  // so relative asset paths stay inside the app prefix instead of escaping up one segment.
  if (!u.pathname.endsWith('/') && !/\.[a-z0-9]+$/i.test(u.pathname)) {
    u.pathname += '/';
  }
  return u.href;
}

/** URL of a file under public/assets/ (paths as listed in docs/demo-plan.md). */
export const assetUrl = (path: string) => new URL(`assets/${path}`, baseWithTrailingSlash()).href;

function candidateAssetUrls(path: string): string[] {
  // A host that stores the models elsewhere lists where each one is (path -> URL) in the page.
  const hosted = (window as unknown as { __ASSET_URLS__?: Record<string, string> }).__ASSET_URLS__;
  if (hosted) return hosted[path] ? [hosted[path]] : [];
  const urls = new Set<string>();
  // In Vite dev mode, import.meta.url is <prefix>/src/game/assets.ts -> ../../assets/<path>
  // always preserves any reverse-proxy subpath prefix regardless of document.baseURI.
  try {
    const mod = new URL(import.meta.url);
    if (mod.pathname.includes('/src/game/')) {
      urls.add(new URL(`../../assets/${path}`, mod).href);
    } else if (mod.pathname.includes('/assets/')) {
      urls.add(new URL(`../assets/${path}`, mod).href);
    }
  } catch {
    // ignore
  }
  urls.add(assetUrl(path));
  urls.add(new URL(`assets/${path}`, document.baseURI).href);
  urls.add(`/assets/${path}`);
  return [...urls];
}

/**
 * How many files are on their way (`count`), how many have been asked for and have come, and each one's size
 * and time, for the loading screen and for `__LOAD__` (docs/loading.md).
 */
export const loading = {
  count: 0,
  started: 0,
  done: 0,
  files: [] as Array<{ path: string; bytes: number; ms: number; from: number }>,
};

/**
 * Fetch an asset that may not exist yet. Returns null when the file is missing, so the caller
 * keeps its grey placeholder. (The dev server answers unknown paths with index.html, hence the
 * content-type check.)
 */
export async function fetchAsset(path: string): Promise<ArrayBuffer | null> {
  // Asked for again while on its way, or just after it came, a file is not fetched again (at the start the trees and
  // logs were each fetched two or three times: docs/loading.md). Each caller gets a copy of its own to parse.
  let shared = recent.get(path);
  if (!shared) {
    shared = fetchCounted(path);
    recent.set(path, shared);
    void shared.finally(() => setTimeout(() => recent.delete(path), KEEP_MS));
  }
  const buf = await shared;
  return buf ? buf.slice(0) : null;
}

/** Files on their way or just come, kept this long after they came for whoever asks next. */
const recent = new Map<string, Promise<ArrayBuffer | null>>();
const KEEP_MS = 20_000;

async function fetchCounted(path: string): Promise<ArrayBuffer | null> {
  loading.count++;
  loading.started++;
  const from = performance.now();
  let bytes = 0;
  try {
    const buf = await fetchOne(path);
    bytes = buf?.byteLength ?? 0;
    return buf;
  } finally {
    loading.count--;
    loading.done++;
    loading.files.push({ path, bytes, ms: Math.round(performance.now() - from), from: Math.round(from) });
  }
}

async function fetchOne(path: string): Promise<ArrayBuffer | null> {
  const isGlb = /\.glb$/i.test(path);
  for (const url of candidateAssetUrls(path)) {
    const ac = new AbortController();
    const timer = window.setTimeout(() => ac.abort(), 8000);
    try {
      const res = await fetch(url, { credentials: 'same-origin', signal: ac.signal });
      if (!res.ok) continue;
      if ((res.headers.get('content-type') ?? '').includes('text/html')) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength < 4) continue;
      // Guard against proxy HTML/text fallback pages that omit text/html content-type
      if (isGlb) {
        const hdr = new Uint8Array(buf, 0, 4);
        if (hdr[0] !== 0x67 || hdr[1] !== 0x6c || hdr[2] !== 0x54 || hdr[3] !== 0x46) continue;
      }
      return buf;
    } catch {
      // try next candidate URL
    } finally {
      window.clearTimeout(timer);
    }
  }
  return null;
}

/**
 * Load a static prop or kit piece at its authored size (1 unit = 1 m, origin as authored) and
 * give it the engine's toon ramp and ink outline. Returns null when the file is missing.
 */
export async function loadStaticGlb(path: string): Promise<THREE.Group | null> {
  const buffer = await fetchAsset(path);
  if (!buffer) return null;
  try {
    const gltf = await createGlbLoader().parseAsync(buffer, '');
    const root = gltf.scene;
    root.name = path;
    const meshes: THREE.Mesh[] = [];
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
    });
    for (const m of meshes) {
      m.castShadow = true;
      m.receiveShadow = true;
      const orig = m.material as THREE.MeshStandardMaterial;
      if (Array.isArray(orig) || (orig as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial) continue;
      const cutOut = orig.alphaTest > 0; // leaves: painted with their own ink edge and shade
      const toon = createToonMaterial({
        color: orig.color ? orig.color.clone() : 0xffffff,
        map: orig.map ?? undefined,
        transparent: orig.transparent,
        alphaTest: orig.alphaTest,
        side: orig.side,
        rimStrength: cutOut ? 0 : undefined,
      });
      toon.vertexColors = orig.vertexColors;
      m.material = toon;
      if (cutOut) m.receiveShadow = false;
      else attachInkOutline(m, 0.014);
    }
    return root;
  } catch (err) {
    console.warn(`Asset ${path} could not be read; keeping the placeholder`, err);
    return null;
  }
}

/**
 * Load a rigid or skinned armour/gear GLB from public/assets/, toon-shaded and ink-outlined.
 * Returns `{ root, skinned }` or null when the file does not exist yet.
 */
export async function loadWearableGlb(path: string): Promise<{ root: THREE.Group; skinned: boolean } | null> {
  const buffer = await fetchAsset(path);
  if (!buffer) return null;
  try {
    const gltf = await createGlbLoader().parseAsync(buffer, '');
    const root = gltf.scene;
    root.name = path;
    let skinned = false;
    const meshes: Array<THREE.Mesh | THREE.SkinnedMesh> = [];
    root.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) skinned = true;
      if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh | THREE.SkinnedMesh);
    });
    for (const m of meshes) {
      m.castShadow = true;
      m.receiveShadow = true;
      const orig = m.material as THREE.MeshStandardMaterial;
      if (Array.isArray(orig) || (orig as unknown as THREE.MeshBasicMaterial)?.isMeshBasicMaterial) continue;
      m.material = createToonMaterial({
        color: orig?.color ? orig.color.clone() : 0xffffff,
        map: orig?.map ?? undefined,
        transparent: orig?.transparent,
        alphaTest: orig?.alphaTest,
        side: orig?.side,
        rimColor: 0xffe9c8,
        rimStrength: 0.16,
      });
      attachInkOutline(m, 0.011, 0x161112, 0.025);
    }
    return { root, skinned };
  } catch (err) {
    console.warn(`Wearable GLB ${path} could not be read; keeping procedural piece`, err);
    return null;
  }
}

const OUTFIT_PARAM =
  typeof location !== 'undefined' ? new URLSearchParams(location.search).get('outfit') : null;

/** Active painted outfit from `?outfit=<name>` (`public/assets/outfits/<name>/atlas_2k.jpg`), or null for the base body. */
export const OUTFIT_ID = OUTFIT_PARAM && /^\w+$/.test(OUTFIT_PARAM) ? OUTFIT_PARAM : null;

/** Load a painted 2K outfit atlas (`tools/paint_outfit.py`) as a glTF-oriented sRGB texture, or null if missing. */
export async function loadOutfitAtlas(outfit: string): Promise<THREE.Texture | null> {
  const buf = await fetchAsset(`outfits/${outfit}/atlas_2k.jpg`);
  if (!buf) return null;
  const url = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' }));
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Failed to decode outfits/${outfit}/atlas_2k.jpg`));
      el.src = url;
    });
    const tex = new THREE.Texture(img);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  } catch (err) {
    console.warn(`Outfit atlas outfits/${outfit}/atlas_2k.jpg could not be decoded`, err);
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Load a whole body for the hero: a skinned mesh on the hero's own skeleton (tools/blender/build_tier.py),
 * toon-shaded like the hero. Its ink outline is added once it is bound to the hero's bones.
 * When `?outfit=<name>` is set, swaps its diffuse atlas for `public/assets/outfits/<name>/atlas_2k.jpg`.
 * Returns null when the file does not exist or holds no skinned mesh.
 */
export async function loadBodyGlb(path: string): Promise<THREE.Group | null> {
  const [buffer, outfitMap] = await Promise.all([
    fetchAsset(path),
    OUTFIT_ID ? loadOutfitAtlas(OUTFIT_ID) : Promise.resolve(null),
  ]);
  if (!buffer) return null;
  if (OUTFIT_ID && !outfitMap) {
    console.warn(`Outfit "${OUTFIT_ID}" not found at outfits/${OUTFIT_ID}/atlas_2k.jpg; keeping base body`);
  }
  try {
    const gltf = await createGlbLoader().parseAsync(buffer, '');
    const root = gltf.scene;
    root.name = path;
    let skinned = false;
    root.traverse((obj) => {
      const m = obj as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      skinned = true;
      const orig = m.material as THREE.MeshStandardMaterial;
      if (Array.isArray(orig)) return;
      if (outfitMap && orig?.map) {
        outfitMap.wrapS = orig.map.wrapS;
        outfitMap.wrapT = orig.map.wrapT;
      }
      m.material = createToonMaterial({
        color: orig?.color ? orig.color.clone() : 0xffffff,
        map: outfitMap ?? orig?.map ?? undefined,
        transparent: orig?.transparent,
        alphaTest: orig?.alphaTest,
        side: orig?.side,
        rimColor: 0xffe9c8,
        rimStrength: 0.16,
      });
    });
    return skinned ? root : null;
  } catch (err) {
    console.warn(`Body ${path} could not be read; keeping the hero's own`, err);
    return null;
  }
}
