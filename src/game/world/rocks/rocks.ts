import * as THREE from 'three';
import { attachInkOutline } from '../../../engine3d/toonMaterial';
import { makeRockGeometry, type RockKind, type RockOptions } from './rockShape';

/**
 * A rock ready to put in the world: its shape (rockShape.ts), its paint (rockMaterial.ts), the game's ink
 * line round it, and shadows cast and taken. See docs/rocks.md.
 */
export function makeRock(kind: RockKind, material: THREE.Material, options: RockOptions = {}): THREE.Mesh {
  const mesh = new THREE.Mesh(makeRockGeometry(kind, options), material);
  mesh.name = `Rock_${kind}_${options.seed ?? 1}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // (Thicker for the big ones, as the trees' line is: drawn by the same hand at their size. A centimetre, as first
  // tried, is under a pixel from the game's camera 7 m off: the rocks had no line in play.)
  const size = mesh.geometry.boundingSphere?.radius ?? 1;
  attachInkOutline(mesh, THREE.MathUtils.clamp(0.02 * size, 0.012, 0.045), 0x1b1612);
  return mesh;
}
