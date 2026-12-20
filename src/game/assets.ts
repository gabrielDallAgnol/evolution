import * as THREE from 'three';
import { createGlbLoader, parseKtx2, setBasisPath } from '../engine3d/glbLoader';
import { attachInkOutline, createToonMaterial } from '../engine3d/toonMaterial';
import { OUTFIT_BODY, wearLook } from './hero/heroLook';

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

/**
 * The copies made for the graphics chip by `npm run assets` (scripts/assets.mjs), in assets/_packed/: source path to
 * the copy's. A model in the list is fetched from there in place of its source (same name, same shapes, its pictures
 * as KTX2); a picture is asked for through `loadTexture`. `?packed=0` loads every source, to compare.
 */
// (Only in a real page: `npm run check:creatures` loads the models in Node, with no graphics chip to read KTX2 for.)
const usePacked =
  typeof document !== 'undefined' && typeof document.createElement === 'function' && typeof Worker !== 'undefined' && new URLSearchParams(location.search).get('packed') !== '0';
type Packed = Record<string, { to: string | null } | undefined>;
let packedList: Promise<Packed> | null = null;
function packed(): Promise<Packed> {
  packedList ??= !usePacked
    ? Promise.resolve({})
    : fetchSource('_packed/index.json')
        .then((buf) => (buf ? (JSON.parse(new TextDecoder().decode(buf)).files as Packed) : {}))
        .catch(() => ({}));
  return packedList;
}
if (typeof document !== 'undefined') setBasisPath(assetUrl('_packed/basis/'));

async function fetchOne(path: string): Promise<ArrayBuffer | null> {
  if (path.endsWith('.glb')) {
    const copy = (await packed())[path];
    const buf = copy?.to ? await fetchSource(`_packed/${copy.to}`) : null;
    if (buf) return buf;
  }
  return fetchSource(path);
}

/**
 * A picture under assets/ as a texture: its packed copy if there is one, else the PNG or JPEG itself. `colour` says
 * it is colour and not numbers (a mask); `flipY` is the page's way up (false is glTF's, as a body's own texture).
 * Null when the file is missing or cannot be read.
 */
export async function loadTexture(path: string, { colour = true, flipY = true } = {}): Promise<THREE.Texture | null> {
  const copy = (await packed())[path];
  if (copy?.to) {
    try {
      const buf = await fetchAsset(`_packed/${copy.to}`);
      if (buf) {
        // Which way up and which colour space were settled when the copy was made (RULES in scripts/assets.mjs).
        const tex = await parseKtx2(new Uint8Array(buf));
        tex.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        return tex;
      }
    } catch (err) {
      console.warn(`packed copy of ${path} could not be read; loading the source`, err);
    }
  }
  const buf = await fetchAsset(path);
  if (!buf) return null;
  const url = URL.createObjectURL(new Blob([buf], { type: path.endsWith('.png') ? 'image/png' : 'image/jpeg' }));
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`could not decode ${path}`));
      el.src = url;
    });
    const tex = new THREE.Texture(img);
    tex.flipY = flipY;
    tex.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  } catch (err) {
    console.warn(err);
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function fetchSource(path: string): Promise<ArrayBuffer | null> {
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

/**
 * Load a whole body for the hero: a skinned mesh on the hero's own skeleton (tools/blender/build_tier.py),
 * toon-shaded like the hero. Its ink outline is added once it is bound to the hero's bones.
 * The body the outfits are painted on (hero_base) wears the hero's look: his outfit's atlas in place of its own, and
 * his skin and eye colours (heroLook.ts; `?outfit=<name>` to try another outfit).
 * Returns null when the file does not exist or holds no skinned mesh.
 */
export async function loadBodyGlb(path: string): Promise<THREE.Group | null> {
  const buffer = await fetchAsset(path);
  if (!buffer) return null;
  try {
    const gltf = await createGlbLoader().parseAsync(buffer, '');
    const root = gltf.scene;
    root.name = path;
    let skinned = false;
    const dressed: Promise<void>[] = [];
    root.traverse((obj) => {
      const m = obj as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      skinned = true;
      const orig = m.material as THREE.MeshStandardMaterial;
      if (Array.isArray(orig)) return;
      const toon = createToonMaterial({
        color: orig?.color ? orig.color.clone() : 0xffffff,
        map: orig?.map ?? undefined,
        transparent: orig?.transparent,
        alphaTest: orig?.alphaTest,
        side: orig?.side,
        rimColor: 0xffe9c8,
        rimStrength: 0.16,
      });
      m.material = toon;
      if (path === `armour/set_${OUTFIT_BODY}.glb` && toon.map) dressed.push(wearLook(toon));
    });
    await Promise.all(dressed);
    return skinned ? root : null;
  } catch (err) {
    console.warn(`Body ${path} could not be read; keeping the hero's own`, err);
    return null;
  }
}
