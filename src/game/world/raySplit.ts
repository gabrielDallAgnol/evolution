import * as THREE from 'three';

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
