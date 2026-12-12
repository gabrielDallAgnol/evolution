import * as THREE from 'three';

/**
 * The Spire as one continuous world seen from above and in front (X across, Z toward the
 * camera, Y up). Each floor is a wide, deep room with its front wall cut away; the hero moves
 * freely across it. Home sits on the ground beside the tower's foot and the floors stack above
 * it, so going home is the same view scrolled down. Everything here is grey-box: boxes stand
 * in for the kit pieces listed in docs/demo-plan.md.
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

/** Something that stops the hero: a wall, a pillar, a crate, a gate. */
export interface Blocker {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
  /** Set on gate doors; an open gate does not block. */
  gate?: Gate;
}

export interface Gate {
  /** The floor whose bell opens it (1-based). */
  floor: number;
  open: boolean;
  mesh: THREE.Mesh;
}

export interface FloorInfo {
  /** 1-based floor number. */
  n: number;
  /** Height of the walking surface. */
  y: number;
  /** Where the floor's bell hangs. */
  bell: THREE.Vector3;
}

/** Something the hero can walk up to and use. What happens depends on its kind and what is in hand. */
export interface Usable {
  kind: 'tree' | 'item' | 'notice' | 'carry';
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
}

export interface Level {
  group: THREE.Group;
  surfaces: Surface[];
  blockers: Blocker[];
  gates: Gate[];
  floors: FloorInfo[];
  spawn: { x: number; y: number; z: number };
  /** Meshes the third-person camera must not pass through. */
  cameraSolids: THREE.Object3D[];
  /** Things the hero can use. */
  usables: Usable[];
  /** Name of the place at a position, for the HUD. */
  placeName: (x: number, y: number) => string;
  setGateOpen: (gate: Gate, open: boolean) => void;
}

export const TOWER_W = 48;
/** Home is a walk away from the tower, which stands on the horizon from the house. */
export const HOME_X = -150;
export const STOREY_H = 9;
export const FLOOR1_Y = 5;
/** A room runs from its back wall to its open front edge. */
export const Z_BACK = -8;
export const Z_FRONT = 4;
const SLAB = 1;
const STAIRWELL_W = 9;
const WALL = 0.6;

/** Walking-surface height of floor n (1-based). */
export const floorY = (n: number) => FLOOR1_Y + (n - 1) * STOREY_H;

/** One storey's layout, written left-to-right from the floor's start to its gate; even floors are mirrored. */
interface StoreyPlan {
  /** Things in the way: x/z of the near-left corner, width, depth, height. */
  obstacles: Array<{ x: number; z: number; w: number; d: number; h: number }>;
  bell: { x: number; z: number };
}

const PLANS: Record<number, StoreyPlan> = {
  1: {
    obstacles: [
      { x: 8, z: -6.5, w: 1.2, d: 1.2, h: 7.5 },
      { x: 8, z: -1.5, w: 2.4, d: 1.4, h: 1.0 },
      { x: 15, z: -3.5, w: 1.6, d: 3.2, h: 1.1 },
      { x: 20, z: -6.5, w: 1.2, d: 1.2, h: 7.5 },
      { x: 23, z: 1.2, w: 3, d: 1.2, h: 0.9 },
      { x: 28, z: -4, w: 1.4, d: 1.4, h: 1.3 },
    ],
    bell: { x: 34, z: -3 },
  },
  2: {
    obstacles: [
      { x: 9, z: -6.5, w: 1.2, d: 1.2, h: 7.5 },
      { x: 12, z: -2, w: 1.2, d: 6, h: 1.4 },
      { x: 17, z: -8, w: 1.2, d: 5, h: 1.4 },
      { x: 22, z: -6.5, w: 1.2, d: 1.2, h: 7.5 },
      { x: 24, z: -1, w: 2.6, d: 2.6, h: 0.8 },
      { x: 29, z: -5.5, w: 1.4, d: 1.4, h: 1.3 },
    ],
    bell: { x: 34, z: -3 },
  },
};

const PALETTE = {
  ground: 0x5f6649,
  path: 0x5d5646,
  house: 0x6b5a4a,
  roof: 0x4d3f38,
  towerOuter: 0x565a64,
  backWall: [0x5a554e, 0x66615d, 0x6c686a],
  slab: [0x6a6258, 0x77726c, 0x7f7c7c],
  obstacle: [0x7a6f60, 0x8a847c, 0x8e8c8c],
  stair: 0x8d8778,
  gate: 0xb0563c,
  gateOpen: 0x4f7a5a,
  bell: 0xc9a44a,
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

export function buildLevel(): Level {
  const group = new THREE.Group();
  group.name = 'Level';
  const surfaces: Surface[] = [];
  const blockers: Blocker[] = [];
  const gates: Gate[] = [];
  const floors: FloorInfo[] = [];
  const cameraSolids: THREE.Object3D[] = [];
  const usables: Usable[] = [];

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

  // ----- The land: ground, the house among trees, the path to the tower -----
  box(HOME_X - 140, TOWER_W + 140, -3, 0, -160, 160, PALETTE.ground);
  flat(HOME_X - 80, TOWER_W + 70, -70, 70, 0);
  box(HOME_X + 8, -10, 0, 0.04, -2.6, -0.4, PALETTE.path); // trodden path from the door to the tower

  // The ruined house (placeholder for home/house_base.glb): walls and half a roof.
  const hx = HOME_X;
  blockBox(hx - 3.5, hx + 3.5, 0, 2.6, -9, -4, PALETTE.house);
  const roof = box(hx - 3.9, hx + 0.4, 2.6, 2.9, -9.3, -3.7, PALETTE.roof);
  roof.rotation.z = -0.5;
  roof.position.set(hx - 1.8, 3.6, -6.5);
  label('HOME', hx, 5.4, -6.5, 0.7);

  // Things to try the hero's reach on, at ground, waist and overhead height, and one to inspect.
  {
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
    blockBox(hx + 4.85, hx + 5.15, 0, 0.75, 2.85, 3.15, 0x6b5a4a);
    item(hx + 5, 0.84, 3, 'apple', 0.15);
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
    log.geometry.rotateZ(Math.PI / 2);
    log.position.set(hx + 11, 0.11, 3);
    log.castShadow = true;
    group.add(log);
    usables.push({ kind: 'carry', label: 'log', x: hx + 11, z: 3, radius: 0, height: 0.11, object: log });
    label('TRY: E', hx + 7, 2.5, 3, 0.35);
  }

  // Trees (placeholders): thick around the house, thinner along the way, clear of the path
  // and of the line of sight from the door to the tower.
  {
    const trunkMat = mat(0x4f3f30);
    const leafMat = mat(0x3f5a3a);
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const tree = (x: number, z: number, size: number) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * size, 0.3 * size, 2.4 * size, 8), trunkMat);
      trunk.position.set(x, 1.2 * size, z);
      const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.9 * size, 5.2 * size, 9), leafMat);
      leaves.position.set(x, 4.6 * size, z);
      for (const m of [trunk, leaves]) {
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
      }
      cameraSolids.push(trunk);
      usables.push({ kind: 'tree', label: 'tree', x, z, radius: 0.26 * size, height: 1.05 });
      blockers.push({ x0: x - 0.26 * size, x1: x + 0.26 * size, z0: z - 0.26 * size, z1: z + 0.26 * size, y0: 0, y1: 2.4 * size });
    };
    let placed = 0;
    while (placed < 150) {
      const x = HOME_X - 60 + rand() * (TOWER_W + 110 - HOME_X);
      const z = -65 + rand() * 130;
      const nearHome = Math.hypot(x - HOME_X, z + 4) < 45;
      if (!nearHome && rand() > 0.35) continue; // the woods thin out away from the house
      if (Math.hypot(x - HOME_X, z + 4) < 9) continue; // the yard
      if (x > HOME_X && Math.abs(z + 1.5) < 5 + (x - HOME_X) * 0.05) continue; // the path and the view along it
      if (x > -25 && x < TOWER_W + 12 && z > -22 && z < 16) continue; // the tower's foot
      tree(x, z, 0.8 + rand() * 0.7);
      placed++;
    }
  }

  // Entrance stair: a solid ramp from the ground up to floor 1's doorway.
  const ENTRY = { x0: -10, x1: 0, z0: -3, z1: 0 };
  surfaces.push({ ...ENTRY, y0: 0, y1: FLOOR1_Y, solid: true });
  {
    const steps = 20;
    const run = (ENTRY.x1 - ENTRY.x0) / steps;
    for (let i = 0; i < steps; i++) {
      const x0 = ENTRY.x0 + i * run;
      box(x0, x0 + run, 0, ((i + 1) * FLOOR1_Y) / steps, ENTRY.z0, ENTRY.z1, PALETTE.stair);
    }
  }

  // ----- The tower shell -----
  const top = floorY(4);
  blockBox(0, TOWER_W, 0, top, Z_BACK - 0.3, Z_BACK, PALETTE.backWall[0]); // back wall, full height
  blockBox(TOWER_W, TOWER_W + WALL, 0, top, Z_BACK, Z_FRONT, PALETTE.towerOuter); // right outer wall
  // The rest of the Spire, rising out of reach: what you see from home.
  for (let i = 0; i < 6; i++) {
    const inset = i * 3.2;
    const spire = box(inset, TOWER_W - inset, top + i * 16, top + (i + 1) * 16, Z_BACK - 0.3 + inset * 0.2, Z_FRONT - inset * 0.2, PALETTE.towerOuter);
    spire.castShadow = false;
  }
  // Left outer wall, with floor 1's doorway where the entrance stair arrives.
  box(-WALL, 0, FLOOR1_Y, top, Z_BACK, ENTRY.z0, PALETTE.towerOuter);
  box(-WALL, 0, FLOOR1_Y, top, ENTRY.z1, Z_FRONT, PALETTE.towerOuter);
  box(-WALL, 0, FLOOR1_Y + 3, top, ENTRY.z0, ENTRY.z1, PALETTE.towerOuter);
  // Undercroft pillars: the foot of the tower, open to the marsh.
  for (const px of [1, 12.5, 24, 35.5, TOWER_W - 1]) {
    for (const pz of [Z_BACK + 1, Z_FRONT - 1]) {
      blockBox(px - 0.5, px + 0.5, 0, FLOOR1_Y - SLAB, pz - 0.5, pz + 0.5, PALETTE.towerOuter);
    }
  }
  label('TOWER FOOT', 6.5, 2.8, Z_FRONT, 0.5);

  // ----- Storeys -----
  const builtStoreys = 3; // floors 1 and 2 are playable; floor 3 is visible, behind a shut gate
  for (let n = 1; n <= builtStoreys; n++) {
    const y = floorY(n);
    const tint = Math.min(n - 1, 2);
    const mirrored = n % 2 === 0;
    /** Plan coordinates run from the floor's start to its gate; even floors run right-to-left. */
    const span = (a: number, b: number): [number, number] => (mirrored ? [TOWER_W - b, TOWER_W - a] : [a, b]);
    const at = (x: number) => (mirrored ? TOWER_W - x : x);
    /** A ramp between two plan X positions with the heights at each. */
    const ramp = (xa: number, xb: number, ya: number, yb: number, z0: number, z1: number, solid: boolean) => {
      const [ra, rb] = [at(xa), at(xb)];
      if (ra < rb) surfaces.push({ x0: ra, x1: rb, z0, z1, y0: ya, y1: yb, solid });
      else surfaces.push({ x0: rb, x1: ra, z0, z1, y0: yb, y1: ya, solid });
    };

    box(0, TOWER_W, y, y + STOREY_H, Z_BACK - 0.3, Z_BACK, PALETTE.backWall[tint]);

    // Floor slab. Above floor 1 it stops short of the shaft where the stair from below arrives.
    const [s0, s1] = n === 1 ? [0, TOWER_W] : span(STAIRWELL_W - WALL, TOWER_W);
    box(s0, s1, y - SLAB, y, Z_BACK, Z_FRONT, PALETTE.slab[tint]);
    flat(s0, s1, Z_BACK, Z_FRONT, y);

    const plan = PLANS[n];
    if (!plan) {
      label(`FLOOR ${n}`, TOWER_W / 2, y + 4, Z_BACK + 0.5, 0.9);
      continue;
    }

    // ----- Stairwell at the gate end: a wall with the gate in it, then a switchback stair -----
    const wellStart = TOWER_W - STAIRWELL_W; // plan x where the stairwell begins
    // The lower flight is the front one, so neither flight hides the hero from the camera.
    const flightA = { z0: -4, z1: -1 }; // in front, rising toward the outer wall
    const flightB = { z0: -7.5, z1: -4.5 }; // behind it, coming back up to the next floor
    const [g0, g1] = span(wellStart, wellStart + WALL);
    const door = blockBox(g0, g1, y, y + 3, flightA.z0, flightA.z1, PALETTE.gate);
    const gate: Gate = { floor: n, open: false, mesh: door.mesh };
    door.blocker.gate = gate;
    door.mesh.material = new THREE.MeshStandardMaterial({ color: PALETTE.gate, roughness: 0.8 });
    gates.push(gate);
    box(g0, g1, y + 3, y + STOREY_H - SLAB, flightA.z0, flightA.z1, PALETTE.towerOuter); // lintel
    blockBox(g0, g1, y, y + STOREY_H - SLAB, Z_BACK, flightA.z0, PALETTE.towerOuter);
    blockBox(g0, g1, y, y + STOREY_H - SLAB, flightA.z1, Z_FRONT, PALETTE.towerOuter);
    label(`GATE ${n} → ${n + 1}`, at(wellStart - 0.6), y + 3.6, flightA.z1, 0.4);

    const steps = 18;
    const half = STOREY_H / 2;
    const flightStart = wellStart + WALL;
    const flightEnd = flightStart + 7.2;
    const run = (flightEnd - flightStart) / steps;
    ramp(flightStart, flightEnd, y, y + half, flightA.z0, flightA.z1, true);
    ramp(flightEnd, flightStart, y + half, y + STOREY_H, flightB.z0, flightB.z1, false);
    for (let i = 0; i < steps; i++) {
      const a = span(flightStart + i * run, flightStart + (i + 1) * run);
      box(a[0], a[1], y, y + ((i + 1) * half) / steps, flightA.z0, flightA.z1, PALETTE.stair);
      const b = span(flightEnd - (i + 1) * run, flightEnd - i * run);
      const by = y + half + ((i + 1) * half) / steps;
      box(b[0], b[1], by - 0.3, by, flightB.z0, flightB.z1, PALETTE.stair);
    }
    const [l0, l1] = span(flightEnd, TOWER_W);
    box(l0, l1, y + half - 0.3, y + half, flightB.z0, flightA.z1, PALETTE.stair);
    flat(l0, l1, flightB.z0, flightA.z1, y + half);

    // ----- Things in the way -----
    for (const o of plan.obstacles) {
      const [x0, x1] = span(o.x, o.x + o.w);
      blockBox(x0, x1, y, y + o.h, o.z, o.z + o.d, PALETTE.obstacle[tint]);
    }

    // ----- The bell (placeholder for props/bell.glb): two posts, a beam, the bell hanging -----
    const bx = at(plan.bell.x);
    const bz = plan.bell.z;
    blockBox(bx - 1.4, bx - 1.1, y, y + 4.2, bz - 0.15, bz + 0.15, PALETTE.towerOuter);
    blockBox(bx + 1.1, bx + 1.4, y, y + 4.2, bz - 0.15, bz + 0.15, PALETTE.towerOuter);
    box(bx - 1.6, bx + 1.6, y + 4.2, y + 4.5, bz - 0.25, bz + 0.25, PALETTE.towerOuter);
    const bell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.78, 1.3, 20, 1, true),
      new THREE.MeshStandardMaterial({ color: PALETTE.bell, roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide })
    );
    bell.name = `Bell_${n}`;
    bell.position.set(bx, y + 3.4, bz);
    bell.castShadow = true;
    group.add(bell);
    label(`BELL ${n}`, bx, y + 5.0, bz, 0.4);
    floors.push({ n, y, bell: bell.position.clone() });

    label(`FLOOR ${n}`, at(4.5), y + 4.2, Z_BACK + 0.5, 0.9);
  }

  // Cap above the last built storey.
  box(0, TOWER_W, floorY(builtStoreys + 1) - SLAB, floorY(builtStoreys + 1), Z_BACK, Z_FRONT, PALETTE.slab[2]);

  const setGateOpen = (gate: Gate, open: boolean) => {
    gate.open = open;
    const m = gate.mesh.material as THREE.MeshStandardMaterial;
    m.color.setHex(open ? PALETTE.gateOpen : PALETTE.gate);
    m.transparent = open;
    m.opacity = open ? 0.25 : 1;
    gate.mesh.castShadow = !open;
  };

  const placeName = (x: number, y: number) => {
    if (y >= FLOOR1_Y - 0.5) return `The Spire · Floor ${Math.floor((y + 0.6 - FLOOR1_Y) / STOREY_H) + 1}`;
    if (x > -25) return 'The foot of the Spire';
    return x < HOME_X + 45 ? 'Home' : 'The path to the Spire';
  };

  return {
    group,
    surfaces,
    blockers,
    gates,
    floors,
    spawn: { x: HOME_X + 6, y: 0, z: -1.5 },
    cameraSolids,
    usables,
    placeName,
    setGateOpen,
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

function blocked(level: Level, x: number, z: number, y: number, body: Body): boolean {
  for (const b of level.blockers) {
    if (b.gate?.open) continue;
    if (x + body.radius <= b.x0 || x - body.radius >= b.x1) continue;
    if (z + body.radius <= b.z0 || z - body.radius >= b.z1) continue;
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
    if (ground === null || blocked(level, nx, nz, ground, body)) return false;
    body.x = nx;
    body.z = nz;
    body.y = ground;
    return true;
  };
  if (body.vx !== 0 && !tryMove(body.x + body.vx * dt, body.z)) body.vx = 0;
  if (body.vz !== 0 && !tryMove(body.x, body.z + body.vz * dt)) body.vz = 0;
}
