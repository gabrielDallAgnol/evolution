/**
 * Small things made in code for the gift to be tried on: a pebble and a turnip. The size lab stands one of
 * each on its floor, and the game scatters a few near home, so that there is something to train on from the
 * first minute (sizeGift.ts). See docs/size-gift.md.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../engine3d/toonMaterial';
import type { Shape } from './sizeable';

/** What each is to the gift: its class, mass and solid part at normal size. */
export const PEBBLE: Shape = { klass: 'pebble', mass: 0.25, radius: 0.05, height: 0.056, rest: 0.028 };
export const TURNIP: Shape = { klass: 'hand', mass: 0.2, radius: 0.045, height: 0.21 };

/** A pebble: a lump of stone 9 cm across, lying on its flat side. */
export function makePebble(): THREE.Mesh {
  const shape = new THREE.IcosahedronGeometry(0.045, 2);
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const lump = 1 + 0.16 * Math.sin(x * 70 + 1) * Math.sin(y * 55 + 2) + 0.1 * Math.sin(z * 90);
    at.setXYZ(i, x * lump * 1.15, y * lump * 0.62, z * lump * 0.9);
  }
  shape.computeVertexNormals();
  const pebble = new THREE.Mesh(shape, createToonMaterial({ color: 0x8d8a84 }));
  pebble.name = 'Pebble';
  return pebble;
}

/** A turnip: a white root with a purple shoulder, and three leaves. 9 cm across, 21 cm with its leaves. Its origin is under it. */
export function makeTurnip(): THREE.Group {
  const turnip = new THREE.Group();
  turnip.name = 'Turnip';
  const outline = [[0, 0], [0.012, 0.004], [0.03, 0.03], [0.043, 0.06], [0.045, 0.078], [0.036, 0.098], [0.016, 0.108], [0, 0.11]].map(([r, y]) => new THREE.Vector2(r, y));
  const root = new THREE.LatheGeometry(outline, 16);
  const colours = new Float32Array(root.getAttribute('position').count * 3);
  const [white, purple, c] = [new THREE.Color(0xf1ead8), new THREE.Color(0x8d4a8a), new THREE.Color()];
  for (let i = 0; i < colours.length / 3; i++) {
    const y = root.getAttribute('position').getY(i);
    c.lerpColors(white, purple, THREE.MathUtils.smoothstep(y, 0.055, 0.09)).toArray(colours, i * 3);
  }
  root.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const skin = createToonMaterial({ color: 0xffffff });
  skin.vertexColors = true;
  turnip.add(new THREE.Mesh(root, skin));
  const green = createToonMaterial({ color: 0x4f8a3c });
  green.side = THREE.DoubleSide;
  for (let i = 0; i < 3; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6).scale(0.55, 1.9, 0.18).translate(0, 0.055, 0), green);
    leaf.position.y = 0.1;
    leaf.rotation.set(0.5, (i * Math.PI * 2) / 3 + 0.4, 0, 'YXZ');
    turnip.add(leaf);
  }
  return turnip;
}
