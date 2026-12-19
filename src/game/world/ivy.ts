import * as THREE from 'three';
import { loadStaticGlb } from '../assets';

/**
 * Ivy on stone: the same plant that grows over the house (the `_ivy` meshes of home/house_shack.glb, three painted
 * clumps side by side in one texture), laid on any surface in patches. The house's own material is used, so it is
 * the same leaf in the same light. Used by the outcrop (outcrop.ts); anything else of stone can take it.
 */

let shared: Promise<THREE.Material | null> | null = null;

/** The house's ivy material, once (the house loads the same file: it is fetched once, assets.ts). */
export function ivyMaterial(): Promise<THREE.Material | null> {
  shared ??= loadStaticGlb('home/house_shack.glb').then((house) => {
    let found: THREE.Material | null = null;
    house?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!found && m.isMesh && /_ivy$/.test(m.name)) found = (m.material as THREE.Material).clone();
    });
    if (found) {
      // (The house's cards carry a colour per point; these do not.)
      (found as THREE.MeshToonMaterial).vertexColors = false;
      (found as THREE.Material).side = THREE.DoubleSide;
    }
    return found;
  });
  return shared;
}

export interface IvyOptions {
  /** How many clumps to try for: fewer are kept, by the patches. */
  tries: number;
  seed?: number;
  /** Size of a clump, in metres, smallest and largest. */
  size?: [number, number];
  /** How big the patches are (smaller: bigger patches), and how much of the stone they cover, 0..1. */
  patchScale?: number;
  cover?: number;
  /** The way the surface faces, as its normal's height: only between these (no ivy on the underside of anything). */
  facing?: [number, number];
  /** Only where this says yes (in a cave: where the daylight comes in). */
  where?: (at: THREE.Vector3) => boolean;
}

/** Clumps of ivy over the surfaces of `on` (their geometry as placed now), in patches. */
export function growIvy(on: THREE.Mesh[], material: THREE.Material, options: IvyOptions): THREE.Group {
  const { tries, seed = 1, size = [0.35, 0.75], patchScale = 0.32, cover = 0.4, facing = [-0.25, 0.97], where } = options;
  let s = seed * 9973 + 7;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // Every triangle of every surface, in the world, by area, so clumps fall evenly over them.
  const tris: Array<{ a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; n: THREE.Vector3; area: number }> = [];
  for (const mesh of on) {
    mesh.updateMatrixWorld(true);
    const pos = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index;
    const count = index ? index.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      const [ia, ib, ic] = index ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)] : [i, i + 1, i + 2];
      const a = new THREE.Vector3().fromBufferAttribute(pos, ia).applyMatrix4(mesh.matrixWorld);
      const b = new THREE.Vector3().fromBufferAttribute(pos, ib).applyMatrix4(mesh.matrixWorld);
      const c = new THREE.Vector3().fromBufferAttribute(pos, ic).applyMatrix4(mesh.matrixWorld);
      const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      const area = n.length() / 2;
      if (area < 1e-5) continue;
      n.normalize();
      if (n.y < facing[0] || n.y > facing[1]) continue;
      tris.push({ a, b, c, n, area });
    }
  }
  const total = tris.reduce((t, x) => t + x.area, 0);
  const cumulative: number[] = [];
  let run = 0;
  for (const t of tris) cumulative.push((run += t.area));
  // Patches: a smooth field over the world; ivy where it is high.
  const field = (p: THREE.Vector3) =>
    Math.sin(p.x * patchScale * 1.7 + Math.sin(p.z * patchScale * 1.3) * 2) * 0.5 +
    Math.sin(p.z * patchScale * 1.9 + p.y * patchScale * 1.1 + Math.sin(p.x * patchScale) * 2) * 0.5;

  const group = new THREE.Group();
  group.name = 'Ivy';
  if (!tris.length) return group;
  // Three cards, one per clump painted in the texture.
  const cards = [0, 1, 2].map((k) => {
    const g = new THREE.PlaneGeometry(1, 1);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / 3);
    return g;
  });
  const placed: THREE.Matrix4[][] = [[], [], []];
  const q = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < tries; i++) {
    const pick = rand() * total;
    let lo = 0;
    let hi = cumulative.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] < pick) lo = mid + 1;
      else hi = mid;
    }
    const t = tris[lo];
    let [u, v] = [rand(), rand()];
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    at.copy(t.a).addScaledVector(new THREE.Vector3().subVectors(t.b, t.a), u).addScaledVector(new THREE.Vector3().subVectors(t.c, t.a), v);
    if (field(at) < 1 - 2 * cover) continue;
    if (where && !where(at)) continue;
    // Flat on the stone, a little off it, turned any way about its normal.
    q.setFromUnitVectors(Z, t.n);
    spin.setFromAxisAngle(Z, rand() * Math.PI * 2);
    q.multiply(spin);
    const k = Math.floor(rand() * 3);
    const sz = size[0] + rand() * (size[1] - size[0]);
    placed[k].push(new THREE.Matrix4().compose(at.clone().addScaledVector(t.n, 0.03 + rand() * 0.04), q.clone(), new THREE.Vector3(sz, sz, sz)));
  }
  cards.forEach((geometry, k) => {
    if (!placed[k].length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, placed[k].length);
    placed[k].forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `Ivy_${k}`;
    group.add(mesh);
  });
  return group;
}
