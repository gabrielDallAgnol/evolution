import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { attachInkOutline, createToonMaterial } from '../engine3d/toonMaterial';

/** URL of a file under public/assets/ (paths as listed in docs/demo-plan.md). */
export const assetUrl = (path: string) => new URL(`assets/${path}`, document.baseURI).href;

/**
 * Fetch an asset that may not exist yet. Returns null when the file is missing, so the caller
 * keeps its grey placeholder. (The dev server answers unknown paths with index.html, hence the
 * content-type check.)
 */
export async function fetchAsset(path: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(assetUrl(path));
    if (!res.ok) return null;
    if ((res.headers.get('content-type') ?? '').includes('text/html')) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

/**
 * Load a static prop or kit piece at its authored size (1 unit = 1 m, origin as authored) and
 * give it the engine's toon ramp and ink outline. Returns null when the file is missing.
 */
export async function loadStaticGlb(path: string): Promise<THREE.Group | null> {
  const buffer = await fetchAsset(path);
  if (!buffer) return null;
  try {
    const gltf = await new GLTFLoader().parseAsync(buffer, '');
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
      m.material = createToonMaterial({
        color: orig.color ? orig.color.clone() : 0xffffff,
        map: orig.map ?? undefined,
        transparent: orig.transparent,
        alphaTest: orig.alphaTest,
        side: orig.side,
      });
      attachInkOutline(m, 0.018);
    }
    return root;
  } catch (err) {
    console.warn(`Asset ${path} could not be read; keeping the placeholder`, err);
    return null;
  }
}
