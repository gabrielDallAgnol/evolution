import * as THREE from 'three';
import { createToonMaterial } from '../../engine3d/toonMaterial';

/**
 * A stick: a thin, slightly crooked length of branch, the second kind of wood after the log
 * (docs/house-building.md). Like a log it lies along its own x axis with its middle at the origin,
 * which is where it is held, carried and set down by.
 */
export const STICK = { length: 0.9, radius: 0.024 };

const BARK = [0x6b5236, 0x7a5f3e, 0x5e4a33];

let shape: THREE.BufferGeometry | null = null;
/** Four short lengths, each bent a little off the last: a branch is never straight. */
const stickShape = () => {
  if (shape) return shape;
  const points: THREE.Vector3[] = [];
  const bends = [0, 0.018, -0.012, 0.02, 0.004];
  for (let i = 0; i < bends.length; i++) points.push(new THREE.Vector3(-STICK.length / 2 + (STICK.length * i) / (bends.length - 1), bends[i], bends[(i + 2) % bends.length] * 0.6));
  const path = new THREE.CatmullRomCurve3(points);
  shape = new THREE.TubeGeometry(path, 12, STICK.radius, 6, false);
  return shape;
};

/** A new stick. `seed` picks its bark's shade, so a pile of them is not all one colour. */
export function makeStick(seed = 0): THREE.Group {
  const stick = new THREE.Group();
  stick.name = 'Stick';
  const mesh = new THREE.Mesh(stickShape(), createToonMaterial({ color: BARK[Math.abs(Math.round(seed)) % BARK.length] }));
  mesh.castShadow = true;
  stick.add(mesh);
  return stick;
}
