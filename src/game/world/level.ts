import * as THREE from 'three';
import { forRays } from './raySplit';
import type { Fruit } from './food';
import { depthAt, landHeight, onWaterPath, POOL, shoreAt, WET_LAND } from './land';
import { inOutcrop, onCaveView } from './outcropPlace';

/**
 * The first part of the game: an old house in a clearing, and the woods round it (X and Z across
 * the ground, Y up). An overgrown track leads away from the yard and is lost among the trees;
 * past the thicket at the woods' edge there is nowhere to go yet. The house itself is built in
 * house.ts and the woods are drawn by forest.ts.
 */

/** A walkable rectangle. Flat when y0 === y1, otherwise a ramp rising along X from x0 to x1. */
export interface Surface {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Height at x0 and at x1. */
  y0: number;
  y1: number;
  /** Solid underneath (a stair built up from the floor): cannot be walked under or into from the side. */
  solid?: boolean;
  /** The land itself: level, but for the stream and the pool, whose bed it follows (see land.ts). */
  land?: boolean;
}

/** Something that stops the hero: a wall, a trunk, a boulder. */
export interface Blocker {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
  /** Round (a trunk, a stump, a boulder): this far from the middle of the box. A body slides off it instead of catching on a corner. */
  round?: number;
  /** Where a hand meets it, when that is nearer the middle than where feet are stopped (a trunk above its roots). */
  surface?: number;
}

/** Something the hero can walk up to and use. What happens depends on its kind and what is in hand. */
export interface Usable {
  kind: 'item' | 'notice' | 'carry' | 'work' | 'fruit' | 'water' | 'book';
  label: string;
  x: number;
  z: number;
  /** How far its solid part reaches from its centre: the hero stands outside this. */
  radius: number;
  /** Height above the ground of the point the hand or tool goes to. */
  height: number;
  /** For an item or something carried: the object that is picked up. */
  object?: THREE.Object3D;
  taken?: boolean;
  /** For a log: the tree it came from. */
  species?: LogSpecies;
  /** What it is to a builder: a log unless it says otherwise. */
  material?: Material;
  /** For fruit on a bush: which. */
  fruit?: Fruit;
  /** Picked up, it is this tool (an id in PLACEHOLDER_TOOLS). */
  tool?: string;
  /** For a book: which (an id in BOOKS, builds.ts). */
  book?: string;
  /**
   * Its own mass in kilograms, when it is not what its kind weighs (`massOf`, hero/interaction.ts, reads it): set by
   * the hero's gift while a thing is not its normal size, and taken away again (gift/sizeable.ts).
   */
  mass?: number;
  /** Times its normal size now, by the hero's gift; left out at normal size. The baked moves fit a thing at its normal size only. */
  scale?: number;
}

/**
 * `half_log`, `rail` and `short_rail` are made at the workbench (docs/house-building.md); nothing makes them yet.
 * `made`: a whole thing made small, to be carried and grown (gift/smallBuild.ts). No plan and no step of the house takes one.
 */
export type Material = 'log' | 'branch' | 'door' | 'ladder' | 'stick' | 'half_log' | 'rail' | 'short_rail' | 'made';

export type LogSpecies = 'oak' | 'pine' | 'birch' | 'dead';

export type TreeKind = 'tree_oak_a' | 'tree_oak_b' | 'tree_pine_a' | 'tree_pine_b' | 'tree_birch_a' | 'tree_dead_a';

/** A standing tree, as planted. It is drawn by forest.ts and cut by woodcutting.ts. */
export interface TreeInstance {
  kind: TreeKind;
  x: number;
  z: number;
  scale: number;
  yaw: number;
  /** Thickness of the trunk where it is struck. */
  radius: number;
  /** Shown only when the tree's model is missing. Its first child, the trunk, stops the camera. */
  placeholder: THREE.Group;
  blocker: Blocker;
  /**
   * Times its planted size now, by the hero's gift (gift/landGift.ts, which also sets `scale`, `radius` and the blocker
   * to match); left out at its planted size. woodcutting.ts goes by it: strokes to fell by its square, timbers by it.
   */
  sized?: number;
  /** It has been felled (woodcutting.ts): what stands is its stump, and it keeps the size it fell at. */
  felled?: boolean;
  /**
   * Asked by woodcutting.ts just before it falls: whoever is changing its size (gift/landGift.ts) gives it, at once, the
   * size it was on its way to, so that a tree felled in the middle of a pop is not left at a size between two for good.
   */
  settle?: () => void;
}

export interface Level {
  group: THREE.Group;
  surfaces: Surface[];
  blockers: Blocker[];
  spawn: { x: number; y: number; z: number };
  /** Meshes the third-person camera must not pass through. */
  cameraSolids: THREE.Object3D[];
  /** Things the hero can use. */
  usables: Usable[];
  /** Cuttable trees across the woods. */
  trees: TreeInstance[];
  /** Metres to the waterline (below 0 in the water), where there is water at all. */
  shore?: (x: number, z: number) => number;
  /** Name of the place at a position, for the HUD. */
  placeName: (x: number, z: number) => string;
  /** Places past the thicket at the woods' edge where a body may still go (the cave in the hill: outcrop.ts). */
  beyond?: (x: number, z: number) => boolean;
}

/** The middle of the yard, across. */
export const HOME_X = -150;
/** The first house: the middle of its floor, half its size wall to wall, and half its doorway (toward +z). Built in house.ts. */
export const HOUSE = { x: HOME_X, z: -6, halfX: 2.21, halfZ: 1.64, door: 0.49 };
/**
 * Where the house stands now: the middle of its floor. It starts on HOUSE, and the hero's gift can fold it up and set it
 * down elsewhere (gift/houseGift.ts, home/house.ts). `away`: folded up, standing nowhere. What goes with the house reads
 * this; what belongs to the yard it was first built in (the clearing, the old fence, the animals' homes) keeps to HOUSE.
 * `turn`: quarter turns from how it was built (`turnedBy`): only a house whose repairs are all done is ever turned.
 */
export const HOUSE_AT = { x: HOUSE.x, z: HOUSE.z, away: false, turn: 0 };
/**
 * A place in the house's own space (x east, z south, as it was first built) turned by `q` quarter turns about its
 * middle, as `rotation.y = q * PI / 2` turns it: with 1 its door, to the south as built, is to the east; 2, the north;
 * 3, the west. `HOUSE_AT.turn` is how the house stands now. To undo a turn, turn by `4 - q`.
 */
export const turnedBy = (q: number, x: number, z: number): [number, number] => {
  switch (((Math.round(q) % 4) + 4) % 4) {
    case 1:
      return [z, -x];
    case 2:
      return [-x, -z];
    case 3:
      return [-z, x];
    default:
      return [x, z];
  }
};
/** A place of the world in the house's own space, as it stands now (`HOUSE_AT`). */
export const inHouse = (x: number, z: number): [number, number] => turnedBy(4 - HOUSE_AT.turn, x - HOUSE_AT.x, z - HOUSE_AT.z);
/** The thick woods around home: a circle centred on the yard. */
export const FOREST = { x: HOME_X, z: -4, radius: 60 };
/** How far from the middle of the woods the hero can go: up to the thicket, not through it. */
const WOODS_EDGE = 51;
/** What is left of the road that once led here: it runs along +x from the yard, and the trees have closed over the rest. */
export const TRACK = { z: -1.5, end: HOME_X + 42 };

const PALETTE = {
  ground: 0x5f6649,
  house: 0x6b5a4a,
};

function makeLabel(text: string, height = 0.55): THREE.Sprite {
  const pad = 24;
  const font = '600 64px ui-sans-serif, system-ui, sans-serif';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
  canvas.width = w;
  canvas.height = 96;
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(12, 14, 18, 0.55)';
  ctx.fillRect(0, 0, w, 96);
  ctx.fillStyle = '#efe7d6';
  ctx.fillText(text, pad, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, fog: false }));
  sprite.scale.set((w / 96) * height, height, 1);
  return sprite;
}

/**
 * The ground round the woods as a sheet, `half` metres each way from their middle: fine where the land
 * is shaped, and coarser elsewhere. Each column of points runs north to south; two columns need not
 * have the same points, as they are zipped together.
 */
export function landGeometry(half: number): THREE.BufferGeometry {
  const [left, right, north] = [FOREST.x - half, FOREST.x + half, FOREST.z - half];
  const near = (a: number, b: number, middle: number, reach: number) => a < middle + reach && b > middle - reach;
  /** Where the columns stand: 0.4 m apart over the water, 1 m across the woods, wider beyond. */
  const xs: number[] = [];
  for (let x = left; x < right; ) {
    xs.push(x);
    x += x >= WET_LAND.x0 - 0.4 && x < WET_LAND.x1 ? 0.4 : Math.abs(x - FOREST.x) < 75 ? 1 : 4;
  }
  xs.push(right);
  const wet = (x: number) => x >= WET_LAND.x0 && x <= WET_LAND.x1;
  const column = (x: number): number[] => {
    const edge = FOREST.z + half;
    const zs: number[] = [];
    for (let z = north; z < edge - 0.05; ) {
      zs.push(z);
      const step = wet(x) && z >= WET_LAND.z0 - 0.4 && z < WET_LAND.z1 ? 0.4 : near(z, z, FOREST.z, 75) ? (edge - z < 8 ? 0.5 : 1) : 4;
      z = Math.min(z + step, Math.max(z + 0.05, edge - 0.05));
      if (z >= edge - 0.05) break;
    }
    zs.push(edge);
    return zs;
  };
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const point = (x: number, z: number) => {
    position.push(x, landHeight(x, z), z);
    uv.push((x - FOREST.x) / (2 * half) + 0.5, 0.5 - (z - FOREST.z) / (2 * half));
    return position.length / 3 - 1;
  };
  let before = column(xs[0]);
  let first = before.map((z) => point(xs[0], z));
  for (let c = 1; c < xs.length; c++) {
    const zs = column(xs[c]);
    const ids = zs.map((z) => point(xs[c], z));
    // Zip the two columns together, always taking the nearer next point, so that they need not match.
    let [i, j] = [0, 0];
    while (i < before.length - 1 || j < zs.length - 1) {
      const takeLeft = j >= zs.length - 1 || (i < before.length - 1 && before[i + 1] <= zs[j + 1]);
      if (takeLeft) {
        index.push(first[i], first[i + 1], ids[j]);
        i++;
      } else {
        index.push(first[i], ids[j + 1], ids[j]);
        j++;
      }
    }
    [before, first] = [zs, ids];
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** `trials` sets out the things the animation checks are run on. */
export function buildLevel({ trials = false } = {}): Level {
  const group = new THREE.Group();
  group.name = 'Level';
  const surfaces: Surface[] = [];
  const blockers: Blocker[] = [];
  const cameraSolids: THREE.Object3D[] = [];
  const usables: Usable[] = [];
  const trees: TreeInstance[] = [];

  const materials = new Map<number, THREE.MeshStandardMaterial>();
  const mat = (color: number) => {
    let m = materials.get(color);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0.02 });
      materials.set(color, m);
    }
    return m;
  };

  /** A visible box. */
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat(color));
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    cameraSolids.push(mesh);
    return mesh;
  };

  /** A visible box that also stops the hero. */
  const blockBox = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number) => {
    const mesh = box(x0, x1, y0, y1, z0, z1, color);
    const blocker: Blocker = { x0, x1, z0, z1, y0, y1 };
    blockers.push(blocker);
    return { mesh, blocker };
  };

  const flat = (x0: number, x1: number, z0: number, z1: number, y: number) =>
    surfaces.push({ x0, x1, z0, z1, y0: y, y1: y });

  const label = (text: string, x: number, y: number, z: number, height?: number) => {
    const s = makeLabel(text, height);
    s.position.set(x, y, z);
    group.add(s);
  };

  // ----- The land -----
  // (The box only keeps the camera above ground, and above the water. What is seen is the shaped land.)
  {
    const under = new THREE.Mesh(new THREE.BoxGeometry(440, 3, 440).translate(FOREST.x, -1.5, FOREST.z), mat(PALETTE.ground));
    under.name = 'Under_Top';
    // (In tiles, so the camera's rays test only the few they cross: raySplit.ts.)
    for (const tile of forRays(under, 24)) {
      group.add(tile);
      cameraSolids.push(tile);
    }
    under.geometry.dispose();
  }
  const ground = new THREE.Mesh(landGeometry(220), new THREE.MeshStandardMaterial({ color: PALETTE.ground, roughness: 0.92, metalness: 0.02 })); // (its wet and its bed: game.ts)
  ground.name = 'Ground';
  ground.receiveShadow = true;
  group.add(ground);
  flat(FOREST.x - 80, FOREST.x + 80, FOREST.z - 80, FOREST.z + 80, 0);
  surfaces[surfaces.length - 1].land = true;

  const hx = HOME_X;
  // Things to try the hero's reach on, at ground, waist and overhead height, and one to inspect.
  if (trials) {
    const itemMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.6 });
    const item = (x: number, y: number, z: number, text: string, radius: number) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), itemMat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      group.add(mesh);
      usables.push({ kind: 'item', label: text, x, z, radius, height: y, object: mesh });
    };
    // On the ground.
    item(hx + 3, 0.1, 2.6, 'mushroom', 0);
    // On a stump, at waist height.
    // (As wide as the oak stump drawn in its place, game.ts: given 15 cm, he stood with his shins in it.)
    const testStump = blockBox(hx + 4.6, hx + 5.4, 0, 0.65, 2.6, 3.4, 0x6b5a4a);
    testStump.mesh.name = 'Test_Stump';
    item(hx + 5, 0.74, 3, 'apple', 0.4);
    // On a shelf, overhead.
    blockBox(hx + 6.9, hx + 7.1, 0, 1.4, 2.9, 3.1, PALETTE.house);
    box(hx + 6.7, hx + 7.3, 1.36, 1.4, 2.75, 3.25, PALETTE.house);
    item(hx + 7, 1.49, 3, 'jar', 0.25);
    // A notice board to look at closely.
    blockBox(hx + 8.9, hx + 9.1, 0, 1.1, 2.9, 3.1, PALETTE.house);
    box(hx + 8.55, hx + 9.45, 1.1, 1.65, 2.94, 3.06, 0xb8a888);
    usables.push({ kind: 'notice', label: 'notice', x: hx + 9, z: 3, radius: 0.12, height: 1.35 });
    // A log, heavy enough to need both arms. It lies along X; its ends are where the hands go.
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.62, 12), mat(0x7a5a3a));
    log.name = 'Test_Log';
    log.geometry.rotateZ(Math.PI / 2);
    log.position.set(hx + 11, 0.11, 3);
    log.castShadow = true;
    group.add(log);
    usables.push({ kind: 'carry', label: 'log', x: hx + 11, z: 3, radius: 0, height: 0.11, object: log });
    label('TRY: E', hx + 7, 2.5, 3, 0.35);
  }

  // Trees: thick all round the house, clear of the yard and the track. Drawn by forest.ts; the
  // cones here only show when a land/tree_*.glb is missing.
  {
    const trunkMat = mat(0x4f3f30);
    const leafMat = mat(0x3f5a3a);
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const ROOT_SPREAD = 1.6;
    const TRUNK_RADIUS: Record<TreeKind, number> = { tree_oak_a: 0.34, tree_oak_b: 0.29, tree_pine_a: 0.27, tree_pine_b: 0.27, tree_birch_a: 0.2, tree_dead_a: 0.3 };
    /** Each kind grows in stands: slow waves across the land decide which one a spot favours. */
    const stand = (x: number, z: number) => Math.sin(x * 0.11 + 1.3) + Math.sin(z * 0.13 - 0.4) + Math.sin((x + z) * 0.07);
    const pickSpecies = (x: number, z: number): TreeKind => {
      const r = rand();
      if (r < 0.03) return 'tree_dead_a';
      const s = stand(x, z) + (rand() - 0.5) * 1.6;
      if (s > 0.75) return r < 0.6 ? 'tree_pine_a' : 'tree_pine_b';
      if (s < -1.25) return r < 0.75 ? 'tree_birch_a' : 'tree_oak_b';
      return r < 0.5 ? 'tree_oak_a' : r < 0.88 ? 'tree_oak_b' : 'tree_birch_a';
    };
    const addTree = (x: number, z: number, scale: number, kind: TreeKind, yaw: number) => {
      const r = TRUNK_RADIUS[kind] * scale;
      const placeholder = new THREE.Group();
      placeholder.position.set(x, 0, z);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 1.15, 2.4 * scale, 8), trunkMat);
      trunk.position.set(0, 1.2 * scale, 0);
      const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.7 * scale, 4.6 * scale, 9), leafMat);
      leaves.position.set(0, 4.3 * scale, 0);
      for (const m of [trunk, leaves]) {
        m.castShadow = true;
        m.receiveShadow = true;
        placeholder.add(m);
      }
      // Kept out of the scene, where hundreds of hidden objects would cost time every frame. The trunk
      // still stops the camera; forest.ts adds the placeholder if the tree's model is missing.
      placeholder.updateMatrixWorld(true);
      // Feet are stopped at the roots, which flare out to 1.6 times the trunk a hand's breadth above the ground
      // (measured on the models: the animation check found feet 11 to 22 cm in them when stopped at the bark).
      const roots = r * ROOT_SPREAD;
      const blocker: Blocker = { x0: x - roots, x1: x + roots, z0: z - roots, z1: z + roots, y0: 0, y1: 2.6 * scale, round: roots, surface: r };
      blockers.push(blocker);
      trees.push({ kind, x, z, scale, yaw, radius: r, placeholder, blocker });
    };

    /** Ground that stays clear: the yard, the things to try, and the track, which narrows until the trees have it. */
    const keptClear = (x: number, z: number) =>
      Math.hypot(x - HOME_X, z + 4) < 9.5 ||
      (x > HOME_X && x < HOME_X + 14 && z > -7 && z < 7) ||
      (x > HOME_X && x < TRACK.end && Math.abs(z - TRACK.z) < 4.6 - ((x - HOME_X) / (TRACK.end - HOME_X)) * 1.6);
    const crowded = (x: number, z: number, gap: number) => trees.some((t) => Math.hypot(t.x - x, t.z - z) < gap);

    // The forest around home. Trees at the edge of the yard are younger; the old ones stand deeper in.
    for (let tries = 0, placed = 0; placed < 560 && tries < 12000; tries++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * FOREST.radius;
      const x = FOREST.x + Math.cos(a) * r;
      const z = FOREST.z + Math.sin(a) * r;
      const depth = Math.min(1, Math.max(0, (r - 10) / 18));
      const scale = 0.82 + rand() * (0.3 + 0.4 * depth);
      if (keptClear(x, z) || crowded(x, z, 2.5 + scale * 0.8)) continue;
      addTree(x, z, scale, pickSpecies(x, z), rand() * Math.PI * 2);
      placed++;
    }
    // None in the water or on its banks, nor between the yard and the pool. (Taken out afterwards, so that the rest of the woods stand as they did.)
    for (let i = trees.length - 1; i >= 0; i--) {
      const t = trees[i];
      // (Nor in the outcrop's rock, or so near its face that the crown would be in it.)
      if (shoreAt(t.x, t.z) > 1.1 + t.radius && !onWaterPath(t.x, t.z) && !inOutcrop(t.x, t.z, 1.5 + t.radius) && !onCaveView(t.x, t.z, t.radius)) continue;
      blockers.splice(blockers.indexOf(t.blocker), 1);
      trees.splice(i, 1);
    }
  }

  const placeName = (x: number, z: number) => {
    if (Math.hypot(x - FOREST.x, z - FOREST.z) > WOODS_EDGE - 1.5) return 'The woods are too thick to go on';
    if (shoreAt(x, z) < 1.5) return Math.hypot(x - POOL.x, z - POOL.z) < 11 ? 'The pool' : 'The stream';
    return Math.hypot(x - HOME_X, z + 4) < 14 ? 'Home' : 'The woods';
  };

  return {
    group,
    surfaces,
    blockers,
    spawn: { x: HOME_X + 6, y: 0, z: -1.5 },
    cameraSolids,
    usables,
    trees,
    shore: shoreAt,
    placeName,
  };
}

// ---------------------------------------------------------------------------------------------
// Movement against the level
// ---------------------------------------------------------------------------------------------

export interface Body {
  /** Feet position. */
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  height: number;
  /** The deepest water it will walk into. Left out, it keeps out of the water and off its edge. */
  wades?: number;
}

/** How near the waterline anything that does not wade will go. */
const DRY = 0.45;

/** Tallest change in ground height taken in one move; ramps stay well under it. */
const STEP = 0.35;

const heightAt = (s: Surface, x: number, z: number) =>
  s.land ? landHeight(x, z) : s.y0 === s.y1 ? s.y0 : s.y0 + ((s.y1 - s.y0) * (x - s.x0)) / (s.x1 - s.x0);

/**
 * The ground a body standing at height `y` would be on at (x, z), or null when it cannot be
 * there: no floor within a step (an edge, the side of a stair), or something overhead in the way.
 */
function groundAt(level: Level, x: number, z: number, body: Body): number | null {
  const { y, height } = body;
  if (level.shore && tooWet(level, x, z, body) && wetness(level, x, z, body) > wetness(level, body.x, body.z, body)) return null;
  let best: number | null = null;
  for (const s of level.surfaces) {
    if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
    const h = heightAt(s, x, z);
    if (h <= y + STEP) {
      if (best === null || h > best) best = h;
    } else if (s.solid || h - 0.4 < y + height) {
      return null;
    }
  }
  return best !== null && best >= y - STEP ? best : null;
}

/** Height of the walkable ground at (x, z) for something standing near height `y`, or null off any surface. */
export function groundHeight(level: Level, x: number, z: number, y: number): number | null {
  let best: number | null = null;
  for (const s of level.surfaces) {
    if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
    const h = heightAt(s, x, z);
    if (h <= y + 0.6 && (best === null || h > best)) best = h;
  }
  return best;
}

/** How much too wet a place is for a body: above 0 where it will not go. */
const wetness = (level: Level, x: number, z: number, body: Body) => (body.wades === undefined ? DRY + body.radius - level.shore!(x, z) : depthAt(x, z) - body.wades);
const tooWet = (level: Level, x: number, z: number, body: Body) => wetness(level, x, z, body) > 0;

/** True when something solid is in the way of a body standing at (x, z). */
export function blocked(level: Level, x: number, z: number, y: number, body: Body, rounds = true): boolean {
  // (Only for asking whether there is room, as with round things: a moving body is stopped by `groundAt`.)
  if (rounds && level.shore && tooWet(level, x, z, body)) return true;
  for (const b of level.blockers) {
    if (b.round !== undefined) {
      // (Only for asking whether there is room: a moving body is put off round things in `moveBody`.)
      if (rounds && Math.hypot(x - (b.x0 + b.x1) / 2, z - (b.z0 + b.z1) / 2) < b.round + body.radius && y + body.height > b.y0 && y + 0.05 < b.y1) return true;
      continue;
    }
    if (x + body.radius <= b.x0 || x - body.radius >= b.x1) continue;
    if (z + body.radius <= b.z0 || z - body.radius >= b.z1) continue;
    // Already inside it (a trunk came down here): let the body walk out, but no deeper in.
    if (body.x + body.radius > b.x0 && body.x - body.radius < b.x1 && body.z + body.radius > b.z0 && body.z - body.radius < b.z1) {
      const [cx, cz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
      if (Math.hypot(x - cx, z - cz) >= Math.hypot(body.x - cx, body.z - cz)) continue;
    }
    if (y + body.height > b.y0 && y + 0.05 < b.y1) return true;
  }
  return false;
}

/**
 * How far what a thing at (x, z) lies on comes toward a hero standing on the side (-ax, -az) of it, at the height of his
 * shins and knees: what his legs must stand clear of when he takes it. 0 if it lies on nothing that stops him. (Only
 * what is under the thing itself: a wall behind him is no reason to stand further back.)
 */
export function solidBefore(level: Level, x: number, z: number, ax: number, az: number, y: number): number {
  const HALF = 0.16; // (his legs are a hip's width apart)
  const solid = (along: number) => {
    for (const b of level.blockers) {
      if (b.y0 > y + 0.6 || b.y1 < y + 0.12) continue;
      for (let side = -HALF; side <= HALF; side += HALF) {
        const px = x - ax * along + az * side;
        const pz = z - az * along - ax * side;
        if (b.round !== undefined ? Math.hypot(px - (b.x0 + b.x1) / 2, pz - (b.z0 + b.z1) / 2) < b.round : px > b.x0 && px < b.x1 && pz > b.z0 && pz < b.z1) return true;
      }
    }
    return false;
  };
  let along = 0;
  while (along < 1 && solid(along)) along += 0.02;
  return along;
}

/**
 * Move a body by its velocity for `dt`, one axis at a time so it slides along walls. The body
 * always stays on a walkable surface: it follows ramps and never steps off an edge.
 */
export function moveBody(body: Body, level: Level, dt: number): void {
  const tryMove = (nx: number, nz: number): boolean => {
    const ground = groundAt(level, nx, nz, body);
    if (ground === null || blocked(level, nx, nz, ground, body, false)) return false;
    body.x = nx;
    body.z = nz;
    body.y = ground;
    return true;
  };
  // Where the water gets too deep (or begins, for what keeps out of it) a body goes along the edge of it.
  if (level.shore && (body.vx !== 0 || body.vz !== 0)) {
    const [x, z] = [body.x + body.vx * dt, body.z + body.vz * dt];
    const wet = wetness(level, x, z, body);
    if (wet > 0) {
      const [gx, gz] = [wetness(level, x + 0.25, z, body) - wet, wetness(level, x, z + 0.25, body) - wet];
      const g = Math.hypot(gx, gz);
      const into = g > 1e-5 ? (body.vx * gx + body.vz * gz) / g : 0;
      if (into > 0) {
        // (A touch more than all of it, so that it does not creep in round a bend.)
        body.vx -= (gx / g) * into * 1.02;
        body.vz -= (gz / g) * into * 1.02;
      }
    }
  }
  if (body.vx !== 0 && !tryMove(body.x + body.vx * dt, body.z)) body.vx = 0;
  if (body.vz !== 0 && !tryMove(body.x, body.z + body.vz * dt)) body.vz = 0;

  // Off anything round that was walked into: straight out from its middle, which carries the
  // body on round it. What is left of the speed is what goes past.
  for (const b of level.blockers) {
    if (b.round === undefined || body.y + body.height <= b.y0 || body.y + 0.05 >= b.y1) continue;
    let dx = body.x - (b.x0 + b.x1) / 2;
    let dz = body.z - (b.z0 + b.z1) / 2;
    const reach = b.round + body.radius;
    const distance = Math.hypot(dx, dz);
    if (distance >= reach) continue;
    if (distance < 1e-4) dx = 1;
    const k = 1 / Math.max(distance, 1e-4);
    dx *= k;
    dz *= k;
    // (No faster than a brisk step: something that came down on the hero eases them out.)
    const out = Math.min(reach - distance, Math.max(Math.hypot(body.vx, body.vz), 2.5) * dt * 1.2);
    tryMove(body.x + dx * out, body.z + dz * out);
    const into = body.vx * dx + body.vz * dz;
    if (into < 0) {
      body.vx -= dx * into;
      body.vz -= dz * into;
    }
  }

  // The thicket at the edge of the woods: a body goes round along it, not through.
  const [ox, oz] = [body.x - FOREST.x, body.z - FOREST.z];
  const out = Math.hypot(ox, oz);
  if (out > WOODS_EDGE && !level.beyond?.(body.x, body.z)) {
    const [nx, nz] = [ox / out, oz / out];
    tryMove(FOREST.x + nx * WOODS_EDGE, FOREST.z + nz * WOODS_EDGE);
    const away = body.vx * nx + body.vz * nz;
    if (away > 0) {
      body.vx -= nx * away;
      body.vz -= nz * away;
    }
  }
}
