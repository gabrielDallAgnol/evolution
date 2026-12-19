import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Rocks made in code, with real depth: a ball cut by a few planes (the faces where the stone split, flat and
 * sharp-edged), worn by noise, layered in some kinds, carved with cracks, and flat underneath where it sits.
 * What a rock looks like close up is in its shape, so it stays a rock whatever paint goes on it
 * (rockMaterial.ts: the game's own now, a painted Gemini skin later). See docs/rocks.md.
 *
 * Each vertex carries in its colour how deep it lies in a hollow or a crack (1 out in the open, less in
 * the hollows), which the material darkens by, as dirt and shade gather there.
 */

export type RockKind = 'boulder' | 'slab' | 'stone' | 'pillar' | 'ledge';

interface Recipe {
  /** Width, height, depth in metres before the cuts. */
  size: [number, number, number];
  /** How finely the ball is divided: triangles are about 20 × (detail + 1)². */
  detail: number;
  /** How many split faces, and how deep they cut (0 none .. 1 to the middle). */
  cuts: number;
  cutDepth: [number, number];
  /** Bumps as a share of the size, large and small. */
  lumps: number;
  grain: number;
  /** Layers of stone: how many across the height, and how deep each step is (share of size). */
  layers: number;
  layerStep: number;
  /** Cracks: how many, and how deep (metres). */
  cracks: number;
  crackDepth: number;
  /** How much of the bottom is cut flat, from the middle down (0.5: the lower half). */
  base: number;
}

const RECIPES: Record<RockKind, Recipe> = {
  // A big chunky stone on the forest floor, about chest high.
  boulder: { size: [2.2, 1.35, 1.8], detail: 22, cuts: 12, cutDepth: [0.42, 0.74], lumps: 0.05, grain: 0.012, layers: 0, layerStep: 0, cracks: 0.8, crackDepth: 0.035, base: 0.28 },
  // Flat and wide, in layers: the stone by a stream, or a step.
  slab: { size: [2.4, 0.6, 1.7], detail: 22, cuts: 8, cutDepth: [0.55, 0.85], lumps: 0.02, grain: 0.01, layers: 3, layerStep: 0.045, cracks: 0.6, crackDepth: 0.025, base: 0.4 },
  // Small, worn round: what lies about, knee high or less.
  stone: { size: [0.65, 0.42, 0.55], detail: 12, cuts: 5, cutDepth: [0.62, 0.88], lumps: 0.06, grain: 0.015, layers: 0, layerStep: 0, cracks: 0.3, crackDepth: 0.012, base: 0.3 },
  // Tall and broken: stands up out of the ground, for the outcrop's foot and the cave's mouth.
  pillar: { size: [1.3, 3.2, 1.2], detail: 22, cuts: 9, cutDepth: [0.5, 0.8], lumps: 0.04, grain: 0.01, layers: 5, layerStep: 0.03, cracks: 1, crackDepth: 0.04, base: 0.2 },
  // A wide piece of wall, in beds: the outcrop and the inside of the cave are built of these.
  ledge: { size: [4, 2.2, 1.8], detail: 26, cuts: 14, cutDepth: [0.42, 0.72], lumps: 0.014, grain: 0.008, layers: 4, layerStep: 0.07, cracks: 1, crackDepth: 0.045, base: 0.25 },
};

export const ROCK_KINDS = Object.keys(RECIPES) as RockKind[];

// ----- Noise: value noise in 3D, from a seed, so each rock is its own and the same every time -----

function hash3(x: number, y: number, z: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 144665) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function noise3(x: number, y: number, z: number, seed: number): number {
  const [xi, yi, zi] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [xf, yf, zf] = [x - xi, y - yi, z - zi];
  const [u, v, w] = [xf * xf * (3 - 2 * xf), yf * yf * (3 - 2 * yf), zf * zf * (3 - 2 * zf)];
  const c = (i: number, j: number, k: number) => hash3(xi + i, yi + j, zi + k, seed);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v),
    w
  );
}

/** Noise in layers, -0.5 .. 0.5 roughly. */
function fbm(x: number, y: number, z: number, seed: number, octaves = 4): number {
  let [sum, amp, f] = [0, 0.5, 1];
  for (let o = 0; o < octaves; o++) {
    sum += amp * (noise3(x * f, y * f, z * f, seed + o * 17) - 0.5);
    amp *= 0.5;
    f *= 2.03;
  }
  return sum;
}

/** A rand from the seed, for the cuts. */
function luck(seed: number): () => number {
  let s = (seed * 9301 + 49297) % 233280 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** A softened minimum: where two cuts meet, the edge is a little worn and not a knife. */
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
  return b + (a - b) * h - k * h * (1 - h);
};

export interface RockOptions {
  /** Each seed is a different rock of the kind. */
  seed?: number;
  /** Scale over the kind's own size. */
  scale?: number;
  /** Fewer triangles, for far or small ones: 1 is the kind's own, 0.5 about a quarter of them. */
  fineness?: number;
}

/**
 * One rock, sitting on y = 0 (its flat base a little below, so it does not look set down on the ground),
 * centred on x and z. Triangles: about 20 × (detail + 1)²; a boulder about 10,500.
 */
export function makeRockGeometry(kind: RockKind, { seed = 1, scale = 1, fineness = 1 }: RockOptions = {}): THREE.BufferGeometry {
  const r = RECIPES[kind];
  const rand = luck(seed * 31 + ROCK_KINDS.indexOf(kind) * 1000);
  // Each rock its own proportions within the kind's.
  const size = r.size.map((s) => s * scale * (0.85 + rand() * 0.3)) as [number, number, number];
  // The split faces: mostly on the sides and the top, few underneath (that is in the ground).
  const cuts: Array<{ n: THREE.Vector3; h: number }> = [];
  for (let i = 0; i < r.cuts; i++) {
    const a = rand() * Math.PI * 2;
    const up = -0.25 + rand() * 0.95; // (more of them on the sides: a dome is what a rock seen from the side must not be)
    const n = new THREE.Vector3(Math.cos(a), up, Math.sin(a)).normalize();
    cuts.push({ n, h: r.cutDepth[0] + rand() * (r.cutDepth[1] - r.cutDepth[0]) });
  }
  const tilt = (rand() - 0.5) * 0.5; // (layers not quite level)
  const detail = Math.max(4, Math.round(r.detail * fineness));
  let geometry: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  geometry = mergeVertices(geometry);
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const shade = new Float32Array(position.count * 3);
  const d = new THREE.Vector3();
  const minY = -1 + r.base * 2; // (in the unit ball: the base plane, `base` of the height up from the bottom)
  for (let i = 0; i < position.count; i++) {
    d.fromBufferAttribute(position, i).normalize();
    // How far out the surface is this way: the ball, cut by each plane it reaches.
    let reach = 1;
    for (const { n, h } of cuts) {
      const along = d.dot(n);
      if (along > 0.02) reach = smin(reach, h / along, 0.02);
    }
    const open = reach; // (before the wear: to know how deep a hollow is)
    // Worn: big lumps, then the grain of the stone. A split face is newer and flatter than the old rounded
    // skin of the stone: the lumps stay off it, so the cuts read as planes with edges.
    const split = THREE.MathUtils.smoothstep(1 - open, 0.0, 0.06);
    const [px, py, pz] = [d.x * 1.7, d.y * 1.7, d.z * 1.7];
    reach += fbm(px, py, pz, seed) * r.lumps * 4 * (1 - 0.85 * split) + fbm(px * 5, py * 5, pz * 5, seed + 7, 3) * r.grain * 2 * (1 - 0.7 * split);
    // (The grain is kept small: in the toon light a fine ripple crosses a band's edge back and forth and draws stripes.)
    // Layers: steps across the height, each bed standing a little out from the one below.
    let layerShade = 1;
    if (r.layers > 0) {
      const y = (d.y + d.x * tilt) * r.layers * 0.5 + fbm(px * 0.6, 0, pz * 0.6, seed + 3, 2) * 0.8;
      const f = y - Math.floor(y);
      const step = Math.min(1, f / 0.08); // (a short drop into the joint, then the face of the next bed)
      reach -= r.layerStep * (1 - step) * 2;
      layerShade = 0.7 + 0.3 * step;
    }
    // Cracks: thin grooves where a noise crosses its middle, only over part of the stone.
    let crackShade = 1;
    if (r.cracks > 0) {
      const line = Math.abs(noise3(px * 2.2, py * 2.2, pz * 2.2, seed + 11) - 0.5);
      const here = noise3(px * 0.9 + 4, py * 0.9, pz * 0.9, seed + 13) > 1 - 0.45 * r.cracks ? 1 : 0;
      const groove = here * (1 - Math.min(1, line / 0.035));
      reach -= groove * (r.crackDepth / Math.max(...size)) * 2;
      crackShade = 1 - 0.55 * groove;
    }
    let [x, y, z] = [d.x * reach * size[0] * 0.5, d.y * reach * size[1] * 0.5, d.z * reach * size[2] * 0.5];
    // Flat underneath, where it rests.
    const floorY = minY * size[1] * 0.5;
    if (y < floorY) y = floorY + (y - floorY) * 0.08;
    position.setXYZ(i, x, y - floorY - size[1] * 0.06, z);
    // Hollows: where the wear went in from the cut surface, and the joints and cracks.
    const hollow = THREE.MathUtils.clamp(1 - Math.max(0, open - reach) * 6, 0.55, 1);
    const s = hollow * layerShade * crackShade;
    shade[i * 3] = shade[i * 3 + 1] = shade[i * 3 + 2] = s;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  geometry.computeVertexNormals();
  // Sharp where the stone split, smooth where it is worn.
  // (Indexed again afterwards, the points along a crease kept apart: the far versions of a model need an index, farModel.ts.)
  const creased = mergeVertices(toCreasedNormals(geometry, THREE.MathUtils.degToRad(38)));
  creased.computeBoundingBox();
  creased.computeBoundingSphere();
  creased.name = `rock_${kind}_${seed}`;
  return creased;
}

/** Triangles in a geometry. */
export const triangles = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
