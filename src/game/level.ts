import * as THREE from 'three';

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
}

/** Something the hero can walk up to and use. What happens depends on its kind and what is in hand. */
export interface Usable {
  kind: 'item' | 'notice' | 'carry' | 'work';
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
  /** Picked up, it is this tool (an id in PLACEHOLDER_TOOLS). */
  tool?: string;
}

export type Material = 'log' | 'branch' | 'door' | 'ladder';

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
  /** Name of the place at a position, for the HUD. */
  placeName: (x: number, z: number) => string;
}

/** The middle of the yard, across. */
export const HOME_X = -150;
/** The first house: the middle of its floor, half its size wall to wall, and half its doorway (toward +z). Built in house.ts. */
export const HOUSE = { x: HOME_X, z: -6, halfX: 2.21, halfZ: 1.64, door: 0.49 };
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
  box(FOREST.x - 220, FOREST.x + 220, -3, 0, FOREST.z - 220, FOREST.z + 220, PALETTE.ground);
  flat(FOREST.x - 80, FOREST.x + 80, FOREST.z - 80, FOREST.z + 80, 0);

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
    const testStump = blockBox(hx + 4.85, hx + 5.15, 0, 0.65, 2.85, 3.15, 0x6b5a4a);
    testStump.mesh.name = 'Test_Stump';
    item(hx + 5, 0.74, 3, 'apple', 0.15);
    // On a shelf, overhead.
    blockBox(hx + 6.9, hx + 7.1, 0, 1.4, 2.9, 3.1, PALETTE.house);
    box(hx + 6.7, hx + 7.3, 1.36, 1.4, 2.75, 3.25, PALETTE.house);
    item(hx + 7, 1.49, 3, 'jar', 0.1);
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
      const blocker: Blocker = { x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0: 0, y1: 2.6 * scale, round: r };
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
  }

  const placeName = (x: number, z: number) => {
    if (Math.hypot(x - FOREST.x, z - FOREST.z) > WOODS_EDGE - 1.5) return 'The woods are too thick to go on';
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
}

/** Tallest change in ground height taken in one move; ramps stay well under it. */
const STEP = 0.35;

const heightAt = (s: Surface, x: number) =>
  s.y0 === s.y1 ? s.y0 : s.y0 + ((s.y1 - s.y0) * (x - s.x0)) / (s.x1 - s.x0);

/**
 * The ground a body standing at height `y` would be on at (x, z), or null when it cannot be
 * there: no floor within a step (an edge, the side of a stair), or something overhead in the way.
 */
function groundAt(level: Level, x: number, z: number, y: number, height: number): number | null {
  let best: number | null = null;
  for (const s of level.surfaces) {
    if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
    const h = heightAt(s, x);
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
    const h = heightAt(s, x);
    if (h <= y + 0.6 && (best === null || h > best)) best = h;
  }
  return best;
}

/** True when something solid is in the way of a body standing at (x, z). */
export function blocked(level: Level, x: number, z: number, y: number, body: Body, rounds = true): boolean {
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
 * Move a body by its velocity for `dt`, one axis at a time so it slides along walls. The body
 * always stays on a walkable surface: it follows ramps and never steps off an edge.
 */
export function moveBody(body: Body, level: Level, dt: number): void {
  const tryMove = (nx: number, nz: number): boolean => {
    const ground = groundAt(level, nx, nz, body.y, body.height);
    if (ground === null || blocked(level, nx, nz, ground, body, false)) return false;
    body.x = nx;
    body.z = nz;
    body.y = ground;
    return true;
  };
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
  if (out > WOODS_EDGE) {
    const [nx, nz] = [ox / out, oz / out];
    tryMove(FOREST.x + nx * WOODS_EDGE, FOREST.z + nz * WOODS_EDGE);
    const away = body.vx * nx + body.vz * nz;
    if (away > 0) {
      body.vx -= nx * away;
      body.vz -= nz * away;
    }
  }
}
