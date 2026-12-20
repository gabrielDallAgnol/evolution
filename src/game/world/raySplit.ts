import * as THREE from 'three';
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh';

/**
 * A mesh only rays are cast at, cut into tiles of `cell` metres (by where each triangle's middle lies, across x and z),
 * each its own invisible mesh with the same place and turn as the whole. A ray tests a mesh's triangles only when it
 * passes its bounding sphere: one mesh over the whole land had every triangle tested by every ray, and the camera's
 * five rays a frame went through 8,400 triangles each, a quarter of a frame's work (docs/playing-on-a-phone.md).
 */
export function splitForRays(mesh: THREE.Mesh, cell: number): THREE.Mesh[] {
  const source = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const p = source.attributes.position;
  const tiles = new Map<string, number[]>();
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const key = `${Math.floor(cx / cell)},${Math.floor(cz / cell)}`;
    let list = tiles.get(key);
    if (!list) tiles.set(key, (list = []));
    for (let k = 0; k < 3; k++) list.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
  }
  if (source !== mesh.geometry) source.dispose();
  return [...tiles.entries()].map(([key, positions]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeBoundingSphere();
    const tile = new THREE.Mesh(geometry, mesh.material);
    tile.name = `${mesh.name}_${key}`;
    tile.visible = false;
    tile.position.copy(mesh.position);
    tile.quaternion.copy(mesh.quaternion);
    tile.scale.copy(mesh.scale);
    return tile;
  });
}

/** `?raytiles`: the camera's solids cut into tiles, as before 20 December 2026, to compare (scripts/runs/camera-walls.js). */
const TILES = typeof location !== 'undefined' && new URLSearchParams(location.search).has('raytiles');

/**
 * A mesh made ready for rays only (the camera's, five a frame): an invisible copy of its shape with a tree of boxes
 * over its triangles (three-mesh-bvh), so that a ray tests the few triangles near it and not all of them. It hits
 * what a plain ray hits, the same triangles at the same distances. `cell` is the size of the tiles `?raytiles` cuts
 * instead. Returns the meshes to add to the scene and to the camera's solids.
 */
export function forRays(mesh: THREE.Mesh, cell: number): THREE.Mesh[] {
  if (TILES) return splitForRays(mesh, cell);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', mesh.geometry.attributes.position.clone());
  if (mesh.geometry.index) geometry.setIndex(mesh.geometry.index.clone());
  geometry.boundsTree = new MeshBVH(geometry);
  const whole = new THREE.Mesh(geometry, mesh.material);
  whole.raycast = acceleratedRaycast;
  whole.name = `${mesh.name}_Rays`;
  whole.visible = false;
  whole.position.copy(mesh.position);
  whole.quaternion.copy(mesh.quaternion);
  whole.scale.copy(mesh.scale);
  return [whole];
}
