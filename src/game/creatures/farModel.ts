import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

/**
 * Simpler versions of models for when they are far off, made as each model loads, so anything
 * new that is planted gets one without anybody drawing or building it.
 */

/**
 * How far the surface may move, in metres. Far versions are first used 24 m away, where a pixel of
 * a 1300-pixel-high window covers 1.7 cm of what is seen: this is about one pixel and a half.
 */
const SHIFT = 0.025;

/** Ready to be used. (`farModel` gives the model back as it is until then.) */
export const farModelsReady: Promise<void> = MeshoptSimplifier.supported ? MeshoptSimplifier.ready : Promise.resolve();

/** The same model with fewer triangles: it keeps the first one's points and only joins them up differently. */
export function farModel(full: THREE.BufferGeometry, scale = 1): THREE.BufferGeometry {
  const { index } = full;
  const position = full.getAttribute('position');
  // Leaf cards are two triangles each already.
  if (!index || !MeshoptSimplifier.supported || full.hasAttribute('_center') || !(position instanceof THREE.BufferAttribute)) return full;
  const [joined] = MeshoptSimplifier.simplify(new Uint32Array(index.array), new Float32Array(position.array), 3, 0, SHIFT / scale, ['ErrorAbsolute', 'Prune']);
  if (joined.length < 3 || joined.length > index.count * 0.85) return full;
  const far = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(full.attributes)) far.setAttribute(name, attribute);
  far.setIndex(new THREE.BufferAttribute(position.count < 65536 ? new Uint16Array(joined) : joined, 1));
  far.boundingBox = full.boundingBox;
  far.boundingSphere = full.boundingSphere;
  return far;
}
