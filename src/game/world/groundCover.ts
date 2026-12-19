import * as THREE from 'three';
import { Foliage, v } from './foliage';
import type { Item } from './forest';
import { onWaterPath, shoreAt } from './land';
import { FOREST, HOME_X, HOUSE, TRACK, type Level } from './level';

/**
 * What grows and lies on the ground between the grass, the ferns and the bushes of forest.ts: clover
 * and moss, short turf, drifts of flowers, toadstools by the trunks, twigs, pebbles and leaves.
 *
 * Nothing is strewn evenly. Each kind has places it likes (`likes`), from slow waves across the land,
 * so there are beds of it and gaps between; a floor with the same of everything everywhere reads as a
 * carpet, and not as ground. See docs/ground.md.
 */

const colour = (hex: number) => new THREE.Color(hex);

/** Short turf: many low blades in a tuft, for the bare ground between the tall ones. */
function turfGeometry(rand: () => number): THREE.BufferGeometry {
  const f = new Foliage();
  const [root, tip] = [colour(0x4a5530), colour(0x86964c)];
  for (let i = 0; i < 12; i++) {
    const [a, r] = [rand() * 6.3, Math.sqrt(rand()) * 0.27];
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const [h, t, lean] = [0.045 + rand() * 0.075, rand() * 6.3, (rand() - 0.5) * 0.08];
    const [wx, wz] = [Math.cos(t) * 0.011, Math.sin(t) * 0.011];
    f.tri(v(x - wx, 0, z - wz), v(x + wx, 0, z + wz), v(x + lean, h, z + lean * 0.6), root, root, tip);
  }
  return f.build();
}

/** Clover: three round leaves to a stalk, held flat at a finger's height. */
function cloverGeometry(rand: () => number): THREE.BufferGeometry {
  const f = new Foliage();
  const [dark, light, pale] = [colour(0x3d5429), colour(0x5f7b3a), colour(0x7d9552)];
  for (let i = 0; i < 9; i++) {
    const [a, r] = [rand() * 6.3, Math.sqrt(rand()) * 0.28];
    const [x, z, y] = [Math.cos(a) * r, Math.sin(a) * r, 0.03 + rand() * 0.045];
    const turn = rand() * 6.3;
    const size = 0.026 + rand() * 0.014;
    const tone = dark.clone().lerp(light, rand());
    for (let k = 0; k < 3; k++) {
      const b = turn + (k * Math.PI * 2) / 3;
      const p = (out: number, aside: number, up: number) => v(x + Math.cos(b) * out * size - Math.sin(b) * aside * size, y + up, z + Math.sin(b) * out * size + Math.cos(b) * aside * size);
      const [l, e, rr] = [p(1.1, 0.75, 0.004), p(1.75, 0, 0.002), p(1.1, -0.75, 0.004)];
      f.tri(v(x, y, z), l, e, pale, tone, tone);
      f.tri(v(x, y, z), e, rr, pale, tone, tone);
    }
  }
  return f.build();
}

/** A cushion of moss: a low dome of small dabs, lighter on top. */
function mossGeometry(rand: () => number): THREE.BufferGeometry {
  const f = new Foliage();
  const [dark, light] = [colour(0x33401f), colour(0x5f6d31)];
  const rim = 9;
  for (let c = 0; c < 3; c++) {
    const [cx, cz, r, h] = [(rand() - 0.5) * 0.34, (rand() - 0.5) * 0.34, 0.09 + rand() * 0.1, 0.014 + rand() * 0.018];
    const ring = (k: number, i: number) => {
      const a = (i / rim) * 6.2832;
      const wide = r * k * (1 + 0.16 * Math.sin(i * 2.4 + c));
      return v(cx + Math.cos(a) * wide, h * (1 - k * k) + 0.004, cz + Math.sin(a) * wide);
    };
    for (let i = 0; i < rim; i++) {
      const [m, n] = [dark.clone().lerp(light, 0.45 + rand() * 0.2), light.clone().multiplyScalar(0.9 + rand() * 0.2)];
      f.tri(v(cx, h, cz), ring(0.55, i + 1), ring(0.55, i), n);
      f.tri(ring(0.55, i), ring(0.55, i + 1), ring(1, i + 1), m, m, dark);
      f.tri(ring(0.55, i), ring(1, i + 1), ring(1, i), m, dark, dark);
    }
  }
  return f.build();
}

/** Grass gone to seed: a few tall bending stalks with pale heads. */
function seedGrassGeometry(rand: () => number): THREE.BufferGeometry {
  const f = new Foliage();
  const [low, high, head] = [colour(0x55632f), colour(0xa3a35a), colour(0xcdb87a)];
  for (let i = 0; i < 8; i++) {
    const [a, out, tall, lean] = [rand() * 6.3, rand() * 0.1, 0.4 + rand() * 0.28, 0.1 + rand() * 0.16];
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const at = (t: number, s: number) => v(dx * (out + lean * t * t) - dz * 0.006 * s, tall * t, dz * (out + lean * t * t) + dx * 0.006 * s);
    f.tri(at(0, -1), at(0, 1), at(0.55, 0.8), low, low, high);
    f.tri(at(0.55, -0.8), at(0.55, 0.8), at(0.95, 0), high, high, high);
    const wide = (t: number, s: number) => v(dx * (out + lean * t * t) - dz * 0.015 * s, tall * t, dz * (out + lean * t * t) + dx * 0.015 * s);
    f.tri(at(0.76, 0), wide(0.9, 1), at(1.12, 0), head);
    f.tri(at(0.76, 0), at(1.12, 0), wide(0.9, -1), head);
  }
  return f.build();
}

/** Bells on a bent stalk, hanging to one side. The petals take the copy's own colour. */
function bellGeometry(rand: () => number): THREE.BufferGeometry {
  const f = new Foliage();
  const [stem, leaf, petal, shade] = [colour(0x55703c), colour(0x66803f), colour(0xffffff), colour(0xc8c8d8)];
  for (let i = 0; i < 4; i++) {
    const [x, z, a] = [(rand() - 0.5) * 0.24, (rand() - 0.5) * 0.24, rand() * 6.3];
    const [dx, dz, tall] = [Math.cos(a), Math.sin(a), 0.22 + rand() * 0.13];
    const at = (t: number) => v(x + dx * 0.1 * t * t, tall * (t - 0.18 * t * t * t), z + dz * 0.1 * t * t);
    for (let k = 0; k < 3; k++) {
      const [p, q] = [at(k / 3), at((k + 1) / 3)];
      f.tri(v(p.x - dz * 0.005, p.y, p.z + dx * 0.005), v(p.x + dz * 0.005, p.y, p.z - dx * 0.005), q, stem);
    }
    f.tri(v(x, 0, z), v(x + dz * 0.03, 0.1, z - dx * 0.03), v(x - dx * 0.05, 0.19, z - dz * 0.05), leaf);
    for (let k = 0; k < 5; k++) {
      const p = at(0.55 + k * 0.11);
      const size = 0.026 * (1 - k * 0.08);
      const c = v(p.x + dx * 0.015, p.y - 0.008, p.z + dz * 0.015);
      for (let j = 0; j < 4; j++) {
        const [b, d] = [(j / 4) * 6.2832, ((j + 1) / 4) * 6.2832];
        f.tri(c, v(c.x + Math.cos(b) * size * 0.7, c.y - size * 1.5, c.z + Math.sin(b) * size * 0.7), v(c.x + Math.cos(d) * size * 0.7, c.y - size * 1.5, c.z + Math.sin(d) * size * 0.7), petal, shade, shade);
      }
    }
  }
  return f.build();
}

/** Low open flowers with a yellow eye, close together. */
function starFlowerGeometry(rand: () => number): THREE.BufferGeometry {
  const f = new Foliage();
  const [stem, petal, eye] = [colour(0x5a7038), colour(0xffffff), colour(0xe2b13c)];
  for (let i = 0; i < 7; i++) {
    const [x, z, h, turn] = [(rand() - 0.5) * 0.42, (rand() - 0.5) * 0.42, 0.07 + rand() * 0.08, rand() * 6.3];
    f.tri(v(x - 0.004, 0, z), v(x + 0.004, 0, z), v(x, h, z), stem);
    for (let k = 0; k < 5; k++) {
      const a = turn + (k / 5) * 6.2832;
      const p = (r: number, da: number, y: number) => v(x + Math.cos(a + da) * r, h + y, z + Math.sin(a + da) * r);
      f.tri(v(x, h, z), p(0.03, -0.45, 0.008), p(0.03, 0.45, 0.008), petal);
    }
    f.tri(v(x + 0.009, h + 0.011, z), v(x - 0.006, h + 0.011, z + 0.009), v(x - 0.006, h + 0.011, z - 0.009), eye);
  }
  return f.build();
}

/** Toadstools, a few together. The caps take the copy's own colour; `spots` on the red ones. */
function toadstoolGeometry(rand: () => number, spots: boolean): THREE.BufferGeometry {
  const f = new Foliage();
  const [stalk, under, cap, dark, spot] = [colour(0xd9cdb0), colour(0x9c8a6c), colour(0xffffff), colour(0x9a9a9a), colour(0xf6efdc)];
  const around = 7;
  for (let i = 0; i < 4; i++) {
    const [x, z] = [(rand() - 0.5) * 0.24, (rand() - 0.5) * 0.24];
    const [h, r] = [0.05 + rand() * 0.07, 0.028 + rand() * 0.026];
    const p = (a: number, rr: number, y: number) => v(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr);
    for (let k = 0; k < around; k++) {
      const [a, b] = [(k / around) * 6.2832, ((k + 1) / around) * 6.2832];
      if (k % 2 === 0) f.tri(p(a, 0.3 * r, 0), p(b + 0.5, 0.3 * r, 0), p((a + b) / 2, 0.22 * r, h), stalk);
      f.tri(p(a, r, h), p(b, r, h), p(b, r * 0.72, h + r * 0.52), dark, dark, cap);
      f.tri(p(a, r, h), p(b, r * 0.72, h + r * 0.52), p(a, r * 0.72, h + r * 0.52), dark, cap, cap);
      f.tri(p(a, r * 0.72, h + r * 0.52), p(b, r * 0.72, h + r * 0.52), v(x, h + r * 0.78, z), cap);
      f.tri(p(a, r, h), p(b, r, h), v(x, h + r * 0.1, z), under);
    }
    if (!spots) continue;
    for (let k = 0; k < 4; k++) {
      const a = rand() * 6.3;
      const c = p(a, r * 0.62, h + r * 0.66);
      const s = r * 0.17;
      f.tri(v(c.x - s, c.y, c.z - s), v(c.x + s, c.y, c.z - s * 0.6), v(c.x, c.y + s * 0.5, c.z + s), spot);
    }
  }
  return f.build();
}

/** A fallen stick or two, with a fork. */
function twigGeometry(rand: () => number): THREE.BufferGeometry {
  const f = new Foliage();
  const [dark, light] = [colour(0x4a382a), colour(0x8d7151)];
  const stick = (x0: number, z0: number, a: number, long: number, r: number) => {
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const bow = (rand() - 0.5) * 0.12;
    const at = (t: number, aside: number, up: number) => v(x0 + dx * long * t - dz * (aside + bow * Math.sin(t * 3.1)), up, z0 + dz * long * t + dx * (aside + bow * Math.sin(t * 3.1)));
    for (let k = 0; k < 3; k++) {
      const [t0, t1] = [k / 3, (k + 1) / 3];
      const [r0, r1] = [r * (1 - t0 * 0.6), r * (1 - t1 * 0.6)];
      for (const s of [1, -1]) {
        f.tri(at(t0, r0 * s, 0.002), at(t1, r1 * s, 0.002), at(t0, 0, r0 * 1.7), dark, dark, light);
        f.tri(at(t1, r1 * s, 0.002), at(t1, 0, r1 * 1.7), at(t0, 0, r0 * 1.7), dark, light, light);
      }
    }
    return at(0.5, 0, 0);
  };
  const a = rand() * 6.3;
  const fork = stick(0, 0, a, 0.4 + rand() * 0.3, 0.013);
  stick(fork.x, fork.z, a + 0.6 + rand() * 0.3, 0.2 + rand() * 0.14, 0.008);
  return f.build();
}

/** Small stones lying together, flat facets lit from above. */
function pebbleGeometry(rand: () => number): THREE.BufferGeometry {
  const f = new Foliage();
  for (let i = 0; i < 5; i++) {
    const [x, z, r] = [(rand() - 0.5) * 0.4, (rand() - 0.5) * 0.4, 0.018 + rand() ** 2 * 0.05];
    const tone = colour(0x8d897a).multiplyScalar(0.75 + rand() * 0.45);
    const dark = tone.clone().multiplyScalar(0.5);
    const n = 6;
    const turn = rand() * 6.3;
    const p = (k: number, rr: number, y: number) => v(x + Math.cos(turn + (k / n) * 6.2832) * rr * 1.25, y, z + Math.sin(turn + (k / n) * 6.2832) * rr);
    for (let k = 0; k < n; k++) {
      const facet = tone.clone().multiplyScalar(0.85 + 0.3 * ((k * 0.37) % 1));
      f.tri(p(k, r, 0), p(k + 1, r, 0), p(k + 1, r * 0.66, r * 0.6), dark, dark, facet);
      f.tri(p(k, r, 0), p(k + 1, r * 0.66, r * 0.6), p(k, r * 0.66, r * 0.6), dark, facet, facet);
      f.tri(p(k, r * 0.66, r * 0.6), p(k + 1, r * 0.66, r * 0.6), v(x, r * 0.68, z), tone);
    }
  }
  return f.build();
}

/** Broad fallen leaves with a fold down the middle, where they gather under a tree. */
function driftGeometry(rand: () => number): THREE.BufferGeometry {
  const f = new Foliage();
  for (let i = 0; i < 8; i++) {
    const [b, r, a] = [rand() * 6.3, Math.sqrt(rand()) * 0.5, rand() * 6.3];
    const [x, z, l, y] = [Math.cos(b) * r, Math.sin(b) * r, 0.05 + rand() * 0.035, 0.008 + rand() * 0.016];
    const [dx, dz] = [Math.cos(a) * l, Math.sin(a) * l];
    const [edge, rib] = [new THREE.Color(1, 1, 1).multiplyScalar(0.6 + rand() * 0.45), new THREE.Color(1, 1, 1).multiplyScalar(0.5)];
    const [head, tail] = [v(x + dx, y, z + dz), v(x - dx, y, z - dz)];
    for (const s of [1, -1]) {
      const near = v(x - dx * 0.35 - dz * 0.5 * s, y + 0.014, z - dz * 0.35 + dx * 0.5 * s);
      const far = v(x + dx * 0.4 - dz * 0.42 * s, y + 0.016, z + dz * 0.4 + dx * 0.42 * s);
      f.tri(tail, near, head, rib, edge, rib);
      f.tri(near, far, head, edge, edge, rib);
    }
  }
  return f.build();
}

interface Soil {
  level: Level;
  soft: (geometry: THREE.BufferGeometry, sway: number, range: number, items: Item[]) => void;
  item: (x: number, z: number, yaw: number, scale: number, tint?: THREE.Color, squash?: number) => Item;
  trodden: (x: number, z: number) => boolean;
  clearing: (x: number, z: number) => boolean;
}

/** Slow waves across the land: above 0 where a kind is at home. `k` makes each kind's own. */
const likes = (x: number, z: number, k: number, size = 1) =>
  Math.sin((x * 0.42) / size + k * 1.7) + Math.sin((z * 0.47) / size - k * 2.3) + 0.8 * Math.sin(((x + z) * 0.31) / size + k * 0.9) + 0.5 * Math.sin(((x - z) * 0.9) / size + k * 3.1);

export function plantGround({ level, soft, item, trodden, clearing }: Soil): void {
  let seed = 90217;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tint = (hexes: number[], vary: number) => colour(hexes[Math.floor(rand() * hexes.length)]).multiplyScalar(1 - vary + rand() * vary * 2);
  const greens = [0xffffff, 0xf2f0d0, 0xdcecc8, 0xfff0c4];

  // The trees by squares of 4 m, to ask quickly how near one is.
  const squares = new Map<string, Level['trees']>();
  for (const t of level.trees) {
    const key = `${Math.floor(t.x / 4)},${Math.floor(t.z / 4)}`;
    squares.set(key, [...(squares.get(key) ?? []), t]);
  }
  const toTree = (x: number, z: number): number => {
    let best = 9;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of squares.get(`${Math.floor(x / 4) + i},${Math.floor(z / 4) + j}`) ?? []) best = Math.min(best, Math.hypot(t.x - x, t.z - z) - t.radius);
    return best;
  };
  const indoors = (x: number, z: number) => Math.abs(x - HOUSE.x) < HOUSE.halfX + 0.1 && Math.abs(z - HOUSE.z) < HOUSE.halfZ + 0.1;
  const onTrack = (x: number, z: number) => x > HOME_X + 3 && x < TRACK.end && Math.abs(z - TRACK.z) < 2.4;

  /** Try so many places, keep those that suit: nearer home, where most of the time is spent, they are tried oftener. */
  const sow = (tries: number, ok: (x: number, z: number) => boolean): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    for (let i = 0; i < tries; i++) {
      const [a, r] = [rand() * 6.2832, rand() ** 0.62 * (FOREST.radius - 4)];
      const [x, z] = [FOREST.x - 3 + Math.cos(a) * r, FOREST.z + Math.sin(a) * r];
      if (shoreAt(x, z) > 0.45 && !indoors(x, z) && ok(x, z)) out.push([x, z]);
    }
    return out;
  };
  const at = (where: Array<[number, number]>, size: [number, number], tints: number[], vary = 0.12) => where.map(([x, z]) => item(x, z, rand() * 6.3, size[0] + rand() * (size[1] - size[0]), tint(tints, vary)));

  const grassy = (x: number, z: number) => !trodden(x, z) && !onWaterPath(x, z);
  for (let i = 0; i < 2; i++) soft(turfGeometry(rand), 0.5, 15, at(sow(17000, (x, z) => grassy(x, z) && likes(x, z, 1 + i) > -1.1), [0.8, 1.5], greens));
  soft(cloverGeometry(rand), 0.2, 17, at(sow(12000, (x, z) => !trodden(x, z) && likes(x, z, 3) > 0.75), [0.9, 1.5], greens));
  soft(mossGeometry(rand), 0, 20, at(sow(9000, (x, z) => !onTrack(x, z) && (toTree(x, z) < 0.75 || likes(x, z, 4) > 1.9)), [0.7, 1.5], [0xffffff, 0xeeeac0, 0xd8dcc0]));
  soft(seedGrassGeometry(rand), 0.14, 26, at(sow(9000, (x, z) => grassy(x, z) && toTree(x, z) > 1 && likes(x, z, 5) > 1.35), [0.75, 1.25], [0xffffff, 0xf4e6b4, 0xe6ecc0]));
  soft(bellGeometry(rand), 0.2, 26, at(sow(12000, (x, z) => !trodden(x, z) && !clearing(x, z) && likes(x, z, 6) > 1.95), [0.8, 1.25], [0x7f8fe0, 0x9a86d8, 0x8aa2ea], 0.08));
  soft(starFlowerGeometry(rand), 0.2, 22, at(sow(9000, (x, z) => !trodden(x, z) && likes(x, z, 7) > 1.7), [0.8, 1.3], [0xf6f0e0, 0xf2d45a, 0xf0b9c4], 0.06));
  const byTrunks = (x: number, z: number) => toTree(x, z) < 0.55 && !clearing(x, z);
  soft(toadstoolGeometry(rand, true), 0, 22, at(sow(5200, (x, z) => byTrunks(x, z) && likes(x, z, 8) > 0.9), [0.9, 1.5], [0xc9412c, 0xd2552f], 0.08));
  soft(toadstoolGeometry(rand, false), 0, 22, at(sow(7000, (x, z) => byTrunks(x, z) && likes(x, z, 9) > 0.4), [0.8, 1.5], [0xb98552, 0xd9b27a, 0x9c6a42], 0.1));
  for (let i = 0; i < 2; i++) soft(twigGeometry(rand), 0, 20, at(sow(2600, (x, z) => toTree(x, z) < 2.6 && !onTrack(x, z)), [0.7, 1.4], [0xffffff, 0xd8cdbc, 0xe8dcd0]));
  soft(pebbleGeometry(rand), 0, 20, at(sow(9000, (x, z) => onTrack(x, z) || trodden(x, z) || (likes(x, z, 10) > 1.8 && toTree(x, z) > 0.6)), [0.7, 1.5], [0xffffff, 0xe8e0d0, 0xd6dcdc]));
  soft(driftGeometry(rand), 0, 18, at(sow(14000, (x, z) => !clearing(x, z) && !trodden(x, z) && toTree(x, z) < 2.2 && likes(x, z, 11) > -0.5), [0.8, 1.35], [0xb8742f, 0x96602c, 0xc79a42, 0x7d5d30, 0xa85a2c], 0.16));
}

// ---------------------------------------------------------------------------------------------
// The painted ground, close up
// ---------------------------------------------------------------------------------------------

/** How many metres one tile covers. */
export const TILE = 2.6;
const PX = 1024;

/** Three tiles that repeat, painted by hand as the drawings are: 0.5 grey on the whole, since they are laid over the ground's own colour. */
export function groundTiles(): { turf: THREE.Texture; earth: THREE.Texture; mould: THREE.Texture } {
  let seed = 5521;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tile = (draw: (g: CanvasRenderingContext2D, each: (count: number, reach: number, one: (g: CanvasRenderingContext2D) => void) => void) => void): THREE.Texture => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PX;
    const g = canvas.getContext('2d')!;
    /** Draw so many, each somewhere on the tile and again across its edges. */
    const each = (count: number, reach: number, one: (g: CanvasRenderingContext2D) => void) => {
      for (let i = 0; i < count; i++) {
        const [x, y, turn, kept] = [rand() * PX, rand() * PX, rand() * 6.2832, seed];
        for (const ox of [0, x < reach ? PX : x > PX - reach ? -PX : 0]) {
          for (const oy of [0, y < reach ? PX : y > PX - reach ? -PX : 0]) {
            if ((ox === 0 && x < -reach) || (oy === 0 && y < -reach)) continue;
            seed = kept; // (the same one each time)
            g.save();
            g.translate(x + ox, y + oy);
            g.rotate(turn);
            one(g);
            g.restore();
          }
        }
      }
    };
    draw(g, each);
    // Brought to the middle, so that the tile changes nothing from far off.
    // (By tables of the 256 values a channel can have: the same numbers as working each pixel out, at a fraction of
    // the time. Worked out per pixel it was 0.7 s of the game's start: docs/loading.md.)
    const image = g.getImageData(0, 0, PX, PX);
    const linear = new Float64Array(256).map((_, v) => (v / 255) ** 2.2);
    const mean = [0, 0, 0];
    for (let i = 0; i < image.data.length; i += 4) for (let c = 0; c < 3; c++) mean[c] += linear[image.data[i + c]];
    const lift = mean.map((m) => (0.5 ** 2.2 * 1) / (m / (PX * PX)));
    const out = [0, 1, 2].map((c) => {
      const k = 0.4 * lift[c] + 0.2 * (lift[0] + lift[1] + lift[2]);
      return new Uint8ClampedArray(256).map((_, v) => Math.min(255, (linear[v] * k) ** (1 / 2.2) * 255));
    });
    for (let i = 0; i < image.data.length; i += 4) for (let c = 0; c < 3; c++) image.data[i + c] = out[c][image.data[i + c]];
    g.putImageData(image, 0, 0);
    const map = new THREE.CanvasTexture(canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  };
  const pick = (list: string[]) => list[Math.floor(rand() * list.length)];
  const blob = (g: CanvasRenderingContext2D, r: number, squash: number, fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    for (let k = 0; k <= 9; k++) {
      const a = (k / 9) * 6.2832;
      const rr = r * (0.82 + 0.3 * rand());
      g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr * squash);
    }
    g.fill();
  };
  const leafShape = (g: CanvasRenderingContext2D, l: number, w: number) => {
    g.beginPath();
    g.moveTo(-l, 0);
    g.quadraticCurveTo(-l * 0.1, -w * 1.6, l, 0);
    g.quadraticCurveTo(-l * 0.1, w * 1.6, -l, 0);
  };

  // Turf: soft clumps, and short strokes of the brush all ways, light over dark.
  const turf = tile((g, each) => {
    g.fillStyle = 'rgb(112,122,84)';
    g.fillRect(0, 0, PX, PX);
    each(260, 130, (c) => blob(c, 40 + rand() * 70, 0.8, pick(['rgba(84,98,60,.4)', 'rgba(138,146,94,.35)', 'rgba(122,116,78,.35)'])));
    for (const [count, tones] of [[2600, ['rgba(70,84,48,.75)', 'rgba(84,94,56,.7)']], [3200, ['rgba(120,134,80,.8)', 'rgba(134,140,84,.75)']], [1500, ['rgba(164,172,108,.85)', 'rgba(176,170,108,.7)']]] as const) {
      each(count, 40, (c) => {
        const [l, b, w] = [12 + rand() * 22, (rand() - 0.5) * 14, 1.4 + rand() * 1.8];
        c.fillStyle = pick(tones as unknown as string[]);
        c.beginPath();
        c.moveTo(0, -w);
        c.quadraticCurveTo(l * 0.5, b - w, l, b * 1.6);
        c.quadraticCurveTo(l * 0.5, b + w, 0, w);
        c.fill();
      });
    }
  });
  // Earth: dry crust in flat dabs, with stones set in it, each with its line of ink below.
  const earth = tile((g, each) => {
    g.fillStyle = 'rgb(128,112,88)';
    g.fillRect(0, 0, PX, PX);
    each(420, 110, (c) => blob(c, 16 + rand() * 60, 0.65, pick(['rgba(100,84,64,.4)', 'rgba(152,134,104,.4)', 'rgba(118,104,84,.45)'])));
    each(700, 30, (c) => blob(c, 3 + rand() * 8, 0.6, pick(['rgba(88,72,54,.6)', 'rgba(168,150,118,.6)'])));
    each(60, 60, (c) => {
      c.strokeStyle = 'rgba(70,56,42,.5)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-40, 0);
      c.lineTo(-12, 6 - rand() * 12);
      c.lineTo(10, 4 - rand() * 8);
      c.lineTo(40, 10 - rand() * 20);
      c.stroke();
    });
    each(210, 40, (c) => {
      const r = 5 + rand() ** 2 * 20;
      c.rotate(-0.0);
      blob(c, r * 1.14, 0.76, 'rgba(58,48,38,.75)');
      blob(c, r, 0.72, pick(['rgb(142,136,122)', 'rgb(120,116,104)', 'rgb(160,150,130)']));
      c.translate(-r * 0.15, -r * 0.16);
      blob(c, r * 0.6, 0.6, 'rgba(192,184,164,.7)');
    });
  });
  // Leaf mould: leaves over leaves, going brown into the ground, and needles.
  const mould = tile((g, each) => {
    g.fillStyle = 'rgb(88,76,56)';
    g.fillRect(0, 0, PX, PX);
    each(300, 100, (c) => blob(c, 20 + rand() * 60, 0.7, pick(['rgba(66,58,42,.5)', 'rgba(106,92,62,.4)', 'rgba(80,84,52,.4)'])));
    for (const [count, tones, alpha] of [[700, ['96,74,48', '84,68,46', '110,86,54'], 0.75], [420, ['134,96,54', '150,116,62', '116,82,50', '124,112,66'], 0.95]] as const) {
      each(count, 46, (c) => {
        const [l, w] = [15 + rand() * 18, 5 + rand() * 6];
        leafShape(c, l + 1.6, w + 1.6);
        c.fillStyle = `rgba(42,32,22,${alpha * 0.8})`;
        c.fill();
        leafShape(c, l, w);
        c.fillStyle = `rgba(${pick(tones as unknown as string[])},${alpha})`;
        c.fill();
        c.strokeStyle = 'rgba(60,44,28,.6)';
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(-l * 1.2, 0);
        c.lineTo(l * 0.8, 0);
        c.stroke();
      });
    }
    each(900, 24, (c) => {
      c.strokeStyle = pick(['rgba(52,42,30,.7)', 'rgba(160,128,80,.6)']);
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(10 + rand() * 12, rand() * 4);
      c.stroke();
    });
  });
  return { turf, earth, mould };
}
