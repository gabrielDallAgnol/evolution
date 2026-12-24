import * as THREE from 'three';
import { toWarm } from '../warmup';
import { createToonMaterial } from '../../engine3d/toonMaterial';
import { loadStaticGlb } from '../assets';
import type { Forest } from '../world/forest';
import type { Blocker, Level, LogSpecies, TreeInstance, TreeKind } from '../world/level';
import { restHeight } from '../world/land';
import { makeStick, STICK } from './sticks';

/**
 * Wood, from tree to log. Anything swung at it does damage; the right tool does far more.
 *
 *   standing tree  ->  falls whole and lies there  ->  breaks into timbers  ->  each splits into two logs
 *
 * Damage stays where it was done, so a tree can be started now and finished later.
 */

/** What one hit takes off, in axe blows. `empty` is bare hands. */
const POWER: Record<string, number> = { axe: 1, sword: 0.5, pick: 0.34, hammer: 0.34, empty: 0.2 };
/** How far from the middle of the body a swing bites, in metres. */
const REACH: Record<string, number> = { sword: 1.3, axe: 1.1, pick: 1.1, hammer: 1.1, empty: 0.95 };

type Species = LogSpecies;

/** `blows` fell it with an axe. `length` is the trunk above the cut, and `radius` its thickness at the cut, at scale 1. */
const WOOD: Record<TreeKind, { species: Species; blows: number; length: number; radius: number; timbers: number }> = {
  tree_oak_a: { species: 'oak', blows: 4, length: 2.9, radius: 0.32, timbers: 2 },
  tree_oak_b: { species: 'oak', blows: 4, length: 3.3, radius: 0.27, timbers: 2 },
  tree_pine_a: { species: 'pine', blows: 3, length: 5.0, radius: 0.25, timbers: 3 },
  tree_pine_b: { species: 'pine', blows: 3, length: 5.0, radius: 0.25, timbers: 3 },
  tree_birch_a: { species: 'birch', blows: 2, length: 3.6, radius: 0.18, timbers: 2 },
  tree_dead_a: { species: 'dead', blows: 2, length: 3.6, radius: 0.29, timbers: 2 },
};
const LOG_LABEL: Record<Species, string> = { oak: 'log', pine: 'pine log', birch: 'birch log', dead: 'dry log' };
const LEAF_COLORS: Record<Species, number[]> = { oak: [0x7f9440, 0x5c7434, 0xa98b45], pine: [0x4f6b40, 0x3c5a3c], birch: [0xb3b85a, 0x93a04a], dead: [] };
/** The log model's own size. */
const LOG = { length: 0.66, radius: 0.112 };
/** Height of the cut, at scale 1. */
const CUT = 0.65;
const GRAVITY = 9.8;

/** A piece of wood that can be hit: an upright trunk is a point (a = b), a lying one a line. */
export interface WoodTarget {
  kind: 'tree' | 'trunk' | 'timber';
  species: Species;
  /** Axe blows left. */
  hp: number;
  a: THREE.Vector2;
  b: THREE.Vector2;
  radius: number;
  /** Height a blow lands at. */
  height: number;
  object: THREE.Object3D | null;
  blockers: Blocker[];
  tree?: TreeInstance;
  scale: number;
  /** A trunk or a timber of a tree the gift had changed when it fell: times its planted size (1 or left out: as planted). */
  sized?: number;
  /**
   * Logs it will give in all (a standing tree as cut so far, a trunk), or that this timber gives: each blow at a
   * standing tree adds its share of the cutting times the logs a tree of the size it then was gives (`woodOf`). So a
   * tree cut nearly through and only then made big gives little more than it would have. Left out: by `sized` alone.
   */
  gives?: number;
}

/**
 * What the gift of size does to wood (docs/size-gift.md, "Parts of the land"), through what was counted already.
 * `sized` is how many times its planted size a tree is (0.4 small, 2.2 big).
 * - Strokes to fell it go by its trunk's cross-section, the square: 0.16 small, 4.84 big.
 * - Its trunk breaks into timbers by its length: as many times as many, one at least.
 * - A timber of a tree felled big is thick, and splits into four logs, not two.
 */
export const SIZED_WOOD = {
  strokes: (sized: number) => sized * sized,
  timbers: (timbers: number, sized: number) => Math.max(1, Math.round(timbers * sized)),
  logs: (sized: number) => (sized > 1.5 ? 4 : 2),
};
/** What a tree of this kind gives at a size, by those rules: strokes of an axe to fell it, timbers, and logs. */
/**
 * How many timbers a trunk breaks into: by its length (`sized`), but never more than the logs it gives; and how many
 * logs each of them then gives, the logs shared out along it.
 */
export function timbersOf(kind: TreeKind, sized: number, gives?: number): number[] {
  const byLength = SIZED_WOOD.timbers(WOOD[kind].timbers, sized);
  if (gives === undefined) return Array<number>(byLength).fill(SIZED_WOOD.logs(sized));
  const logs = Math.max(1, Math.round(gives - 1e-6));
  const timbers = Math.max(1, Math.min(byLength, Math.floor(logs / 2) || 1));
  return Array.from({ length: timbers }, (_, i) => Math.floor(((i + 1) * logs) / timbers) - Math.floor((i * logs) / timbers));
}
export function woodOf(kind: TreeKind, sized = 1): { strokes: number; timbers: number; logs: number } {
  const timbers = SIZED_WOOD.timbers(WOOD[kind].timbers, sized);
  return { strokes: Math.ceil(WOOD[kind].blows * SIZED_WOOD.strokes(sized) - 1e-3), timbers, logs: timbers * SIZED_WOOD.logs(sized) };
}

export interface WoodHit {
  target: WoodTarget;
  /** Where the blow lands, on the bark. */
  point: THREE.Vector3;
  /** How the edge lies on the bark, in radians from level: the cut it leaves lies the same way. */
  slant?: number;
}

export interface WoodEffects {
  chips: (point: THREE.Vector3, count: number) => void;
  leaves: (point: THREE.Vector3, count: number, spread: number, colors: number[]) => void;
  /** A trunk reaches the ground. `weight` is 0..1. */
  thud: (point: THREE.Vector3, weight: number) => void;
  crack: () => void;
  /** A trunk has come down along this line. */
  crush: (a: THREE.Vector2, b: THREE.Vector2, radius: number) => void;
}

export interface Woodcutting {
  /** The nearest wood a swing from here would bite into, or null. */
  find: (x: number, z: number, facing: THREE.Vector2, tool: string | null) => WoodHit | null;
  /** Land a blow. Returns true when the piece gives way. */
  strike: (hit: WoodHit, tool: string | null, direction: THREE.Vector2) => boolean;
  update: (dt: number) => void;
  targets: WoodTarget[];
}

interface Falling {
  tree: TreeInstance;
  upper: THREE.Object3D;
  from: THREE.Vector3;
  to: THREE.Vector3;
  start: THREE.Quaternion;
  axis: THREE.Vector3;
  direction: THREE.Vector2;
  angle: number;
  speed: number;
  bounced: boolean;
  /** Its size when it fell, and how many times its planted size that was: it keeps both, whatever becomes of the tree. */
  scale: number;
  sized: number;
  /** Logs it will give (`WoodTarget.gives`). */
  gives?: number;
}

interface Wobble {
  object: THREE.Object3D;
  rest: THREE.Quaternion;
  axis: THREE.Vector3;
  angle: number;
  speed: number;
}

/** A log model hung from its middle, which is where it is held and set down by (it is modelled from its underside). */
export function makeLog(model: THREE.Object3D): THREE.Group {
  const log = new THREE.Group();
  const copy = model.clone();
  copy.position.y = -LOG.radius;
  log.add(copy);
  return log;
}

export function createWoodcutting(level: Level, forest: Forest, effects: WoodEffects): Woodcutting {
  const logs = new Map<Species, THREE.Object3D>();
  const loading = (['oak', 'pine', 'birch', 'dead'] as const).map(async (species) => {
    const model = await loadStaticGlb(`land/log_${species}.glb`);
    if (model) logs.set(species, model);
  });
  let boughs: THREE.Object3D | null = null;
  void loadStaticGlb('land/branches.glb').then((model) => (boughs = model));
  const plainLog = () => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(LOG.radius, LOG.radius, LOG.length, 10).rotateZ(Math.PI / 2), createToonMaterial({ color: 0x7a5a3a }));
    mesh.castShadow = true;
    return mesh;
  };
  const newLog = (species: Species) => {
    const model = logs.get(species) ?? logs.get('oak');
    return model ? makeLog(model) : plainLog();
  };

  const targets: WoodTarget[] = level.trees.map((tree) => {
    const wood = WOOD[tree.kind];
    const at = new THREE.Vector2(tree.x, tree.z);
    // (Its thickness, its size and the height of a blow are read from the tree each time: the gift of size changes them.)
    return {
      kind: 'tree', species: wood.species, hp: wood.blows, a: at, b: at, object: null, blockers: [tree.blocker], tree,
      get radius() {
        return tree.radius;
      },
      get scale() {
        return tree.scale;
      },
      get height() {
        return 0.95 * Math.min(1, Math.max(0.5, tree.sized ?? 1));
      },
    };
  });
  const falling: Falling[] = [];
  const wobbles: Wobble[] = [];
  /** The cuts in each standing tree: one on every side it has been struck from. */
  const notches = new Map<WoodTarget, THREE.Mesh[]>();

  const drop = <T>(list: T[], item: T) => {
    const i = list.indexOf(item);
    if (i >= 0) list.splice(i, 1);
  };
  const retire = (target: WoodTarget) => {
    drop(targets, target);
    for (const blocker of target.blockers) if (target.kind !== 'tree') drop(level.blockers, blocker);
  };
  /** Rounds along a lying trunk, close enough together to slide along. */
  const blockAlong = (a: THREE.Vector2, b: THREE.Vector2, radius: number): Blocker[] => {
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / (radius * 0.7)));
    const out: Blocker[] = [];
    for (let i = 0; i <= n; i++) {
      const x = THREE.MathUtils.lerp(a.x, b.x, i / n);
      const z = THREE.MathUtils.lerp(a.y, b.y, i / n);
      const r = radius * 0.92;
      out.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0: 0, y1: radius * 2, round: r });
    }
    level.blockers.push(...out);
    return out;
  };

  const closest = new THREE.Vector2();
  const along = new THREE.Vector2();
  const find = (x: number, z: number, facing: THREE.Vector2, tool: string | null): WoodHit | null => {
    const reach = REACH[tool ?? 'empty'] ?? 1.1;
    let best: WoodHit | null = null;
    let bestScore = Infinity;
    for (const target of targets) {
      along.subVectors(target.b, target.a);
      const length2 = along.lengthSq();
      // On a lying trunk the blow goes where the hero faces, not to the nearest bit of it.
      const aimX = x + facing.x * 0.45;
      const aimZ = z + facing.y * 0.45;
      const t = length2 > 0 ? THREE.MathUtils.clamp(((aimX - target.a.x) * along.x + (aimZ - target.a.y) * along.y) / length2, 0, 1) : 0;
      closest.copy(target.a).addScaledVector(along, t);
      const dx = closest.x - x;
      const dz = closest.y - z;
      const distance = Math.hypot(dx, dz);
      const gap = distance - target.radius;
      if (gap > reach) continue;
      const ahead = distance > 0.05 ? (dx * facing.x + dz * facing.y) / distance : 1;
      if (ahead < 0.45) continue;
      const score = gap + (1 - ahead);
      if (score >= bestScore) continue;
      bestScore = score;
      const k = distance > 0.05 ? target.radius / distance : 0;
      best = { target, point: new THREE.Vector3(closest.x - dx * k, target.height, closest.y - dz * k) };
    }
    return best;
  };

  const caster = new THREE.Raycaster();
  /** Blows landing within this of a cut, in radians round the trunk, go into it and not into one of their own. */
  const SAME_SIDE = 0.75;
  const notchMaterial = new THREE.MeshToonMaterial({ vertexColors: true }); // (one-sided: not seen through a trunk that has been faded out)
  {
    // Its shader made under the loading screen, not at the first blow (warmup.ts): a notch's attributes, on one triangle.
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) g.setAttribute(name, new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
    g.setIndex([0, 1, 2]);
    toWarm.add(new THREE.Mesh(g, notchMaterial));
  }
  /**
   * An axe cut, laid on the bark and following it: torn bark round the edge, pale split wood sloping
   * in from above and below, and the dark crease where the blade stopped. It grows with the cutting, and
   * lies the way the axe came. Struck from another side, the tree gets another cut there.
   */
  const notch = (target: WoodTarget, parent: THREE.Object3D, point: THREE.Vector3, power: number, slant: number) => {
    const wood = WOOD[target.tree!.kind];
    const from = Math.atan2(point.x - target.a.x, point.z - target.a.y);
    // Where the blade lands, but near enough to where the trunk will part.
    const height = THREE.MathUtils.clamp(point.y, CUT * target.scale - 0.02, CUT * target.scale + 0.2);
    const marks = notches.get(target) ?? [];
    notches.set(target, marks);
    const away = (m: THREE.Mesh) => Math.abs(Math.atan2(Math.sin(from - m.userData.facing), Math.cos(from - m.userData.facing)));
    let mark = marks.filter((m) => away(m) < SAME_SIDE).sort((a, b) => away(a) - away(b))[0];
    if (!mark) {
      mark = new THREE.Mesh(new THREE.BufferGeometry(), notchMaterial);
      mark.userData = { facing: from, depth: 0, slant, height, notch: true };
      parent.add(mark);
      marks.push(mark);
    }
    // This side's own share of the cutting; a blow a little to one side or at another slant draws it that way.
    const part = power / (mark.userData.depth + power);
    mark.userData.facing += Math.atan2(Math.sin(from - mark.userData.facing), Math.cos(from - mark.userData.facing)) * part;
    mark.userData.slant += (slant - mark.userData.slant) * part;
    mark.userData.height += (height - mark.userData.height) * part;
    mark.userData.depth += power;
    const done = Math.min(1, mark.userData.depth / wood.blows);
    const facing = mark.userData.facing as number;
    const [cos, sin] = [Math.cos(mark.userData.slant), Math.sin(mark.userData.slant)];
    const reach = wood.radius * target.scale;
    const half = 0.42 + 0.7 * done; // radians each way round the trunk
    const high = reach * (0.13 + 0.34 * done);
    const middle = mark.userData.height as number;
    // From the top edge down: bark and its torn lip; the cut's roof, in its own shade; the crease where
    // the blade stopped; and the floor, sloping out into the light.
    const rows: Array<[number, number]> = [
      [1.16, 0x1d140d],
      [1.0, 0x2e1e13],
      [0.94, 0x9c7147],
      [0.42, 0x6d4827],
      [0.3, 0x24150b],
      [0.2, 0x5f3d20],
      [0.08, 0xc2955a],
      [-0.5, 0xe9cb97],
      [-0.94, 0xdcb680],
      [-1.0, 0x2e1e13],
      [-1.14, 0x1d140d],
    ];
    const STEPS = 18;
    // The rays go only at the wood: not the leaves, the ink outlines or the notch itself. At the whole tree, the 209
    // rays of one blow took 0.7-0.9 s on a phone (docs/playing-on-a-phone.md).
    const woodMeshes: THREE.Object3D[] = [];
    parent.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.notch || m.name.endsWith('_outline')) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (mats.some((x) => x.alphaTest > 0 || x.transparent)) return;
      woodMeshes.push(m);
    });
    const position: number[] = [];
    const normal: number[] = [];
    const color: number[] = [];
    const index: number[] = [];
    const c = new THREE.Color();
    const origin = new THREE.Vector3();
    const inward = new THREE.Vector3();
    for (let i = 0; i <= STEPS; i++) {
      const u = (i / STEPS) * 2 - 1;
      const lens = Math.pow(1 - Math.abs(u), 0.8);
      for (const [r, [v, hex]] of rows.entries()) {
        const rim = Math.abs(v) > 0.95;
        // Splinters along the lips, the same each time for the same tree.
        const tear = rim ? 1 + 0.16 * Math.sin(i * 12.9898 + r * 4.1 + target.a.x) : 1;
        // Laid out flat, then turned to the slant of the blade, then wrapped round the trunk.
        const along = u * half * reach * (rim ? 1.07 : 1);
        const up = v * high * tear * (lens + (rim ? 0.05 : 0.02));
        const a = facing + (along * cos - up * sin) / reach;
        const y = middle + along * sin + up * cos;
        inward.set(-Math.sin(a), 0, -Math.cos(a));
        origin.set(target.a.x, y, target.a.y).addScaledVector(inward, -reach * 2.2);
        caster.set(origin, inward);
        caster.far = reach * 2.4;
        const hit = caster.intersectObjects(woodMeshes, false)[0];
        const at = hit ? hit.point : origin.addScaledVector(inward, reach * 1.2);
        at.addScaledVector(inward, -0.007);
        parent.worldToLocal(at);
        position.push(at.x, at.y, at.z);
        const [nx, nz] = [Math.sin(a - target.tree!.yaw), Math.cos(a - target.tree!.yaw)];
        normal.push(nx, 0.3, nz);
        c.setHex(hex);
        // Grain, running along the cut.
        if (!rim) c.multiplyScalar(0.86 + 0.2 * Math.abs(Math.sin(i * 2.3 + target.a.x)));
        color.push(c.r, c.g, c.b);
        if (i < STEPS && r < rows.length - 1) {
          const n = i * rows.length + r;
          index.push(n, n + 1, n + rows.length, n + 1, n + rows.length + 1, n + rows.length);
        }
      }
    }
    mark.geometry.dispose();
    mark.geometry = new THREE.BufferGeometry();
    mark.geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    mark.geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    mark.geometry.setIndex(index);
    mark.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  };

  const shudder = (object: THREE.Object3D, direction: THREE.Vector2, strength: number) => {
    let wobble = wobbles.find((w) => w.object === object);
    if (!wobble) wobbles.push((wobble = { object, rest: object.quaternion.clone(), axis: new THREE.Vector3(), angle: 0, speed: 0 }));
    // About the level line square to the blow, in the object's parent's space.
    wobble.axis.set(direction.y, 0, -direction.x).applyQuaternion(object.parent!.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
    wobble.speed = strength;
  };

  const fell = (target: WoodTarget, direction: THREE.Vector2) => {
    const tree = target.tree!;
    const wood = WOOD[tree.kind];
    tree.felled = true;
    const { upper } = forest.standAlone(tree);
    const k = wobbles.findIndex((w) => w.object === upper);
    if (k >= 0) {
      upper.quaternion.copy(wobbles[k].rest);
      wobbles.splice(k, 1);
    }
    for (const mark of notches.get(target) ?? []) {
      mark.removeFromParent();
      mark.geometry.dispose();
    }
    notches.delete(target);
    retire(target);
    // What is left to walk into is the stump.
    tree.blocker.y1 = CUT * tree.scale;
    level.group.attach(upper);
    const r = wood.radius * tree.scale;
    const dir = direction.clone().normalize();
    falling.push({
      tree,
      upper,
      from: upper.position.clone(),
      to: new THREE.Vector3(tree.x + dir.x * (r + 0.35), r * 0.92, tree.z + dir.y * (r + 0.35)),
      start: upper.quaternion.clone(),
      axis: new THREE.Vector3(dir.y, 0, -dir.x),
      direction: dir,
      angle: 0,
      speed: 0.3,
      bounced: false,
      scale: tree.scale,
      sized: tree.sized ?? 1,
      gives: target.gives,
    });
    effects.crack();
  };

  const land = (f: Falling) => {
    const wood = WOOD[f.tree.kind];
    const scale = f.scale;
    const a = new THREE.Vector2(f.to.x, f.to.z);
    const b = a.clone().addScaledVector(f.direction, wood.length * scale);
    const radius = wood.radius * scale;
    targets.push({ kind: 'trunk', species: wood.species, hp: timbersOf(f.tree.kind, f.sized, f.gives).length, a, b, radius, height: radius * 1.3, object: f.upper, blockers: blockAlong(a, b, radius), scale, tree: f.tree, sized: f.sized, gives: f.gives });
  };

  /** Put down a length of trunk, lying level, as something that can be split. */
  const layTimber = (species: Species, center: THREE.Vector2, yaw: number, length: number, radius: number, sized = 1, gives?: number) => {
    const object = newLog(species);
    object.scale.set(length / LOG.length, radius / LOG.radius, radius / LOG.radius);
    object.position.set(center.x, restHeight(center.x, center.y, radius), center.y);
    object.rotation.y = yaw;
    level.group.add(object);
    const reach = new THREE.Vector2(Math.cos(yaw), -Math.sin(yaw)).multiplyScalar(length / 2);
    const a = center.clone().sub(reach);
    const b = center.clone().add(reach);
    targets.push({ kind: 'timber', species, hp: 1.5, a, b, radius, height: radius * 1.5, object, blockers: blockAlong(a, b, radius), scale: 1, sized, gives });
  };
  void Promise.all(loading).then(() => {
    for (const f of forest.fallen) layTimber(f.species, new THREE.Vector2(f.x, f.z), f.yaw, f.length, f.radius);
  });

  const breakTrunk = (target: WoodTarget) => {
    const wood = WOOD[target.tree!.kind];
    const middle = new THREE.Vector3((target.a.x + target.b.x) / 2, 0.6, (target.a.y + target.b.y) / 2);
    const tip = new THREE.Vector3(target.b.x, 0.8, target.b.y);
    const colors = LEAF_COLORS[target.species];
    if (colors.length) {
      effects.leaves(tip, 46, 2.2 * target.scale, colors);
      effects.leaves(middle, 20, 1.6 * target.scale, colors);
    }
    const k = wobbles.findIndex((w) => w.object === target.object);
    if (k >= 0) wobbles.splice(k, 1);
    target.object?.removeFromParent();
    retire(target);
    const direction = along.subVectors(target.b, target.a).normalize().clone();
    // A spruce gives its boughs as well, an armful here and there along both sides.
    if (target.species === 'pine') {
      const length = target.a.distanceTo(target.b);
      for (let i = 0; i < 3; i++) {
        const side = i % 2 ? 1 : -1;
        const off = target.radius + 0.6;
        const x = target.a.x + direction.x * length * (0.4 + 0.22 * i) - direction.y * off * side;
        const z = target.a.y + direction.y * length * (0.4 + 0.22 * i) + direction.x * off * side;
        const object = boughs ? boughs.clone() : plainLog();
        object.position.set(x, restHeight(x, z, 0.11), z);
        object.rotation.y = Math.atan2(-direction.y, direction.x) + side * 0.35;
        level.group.add(object);
        level.usables.push({ kind: 'carry', label: 'spruce branches', x, z, radius: 0, height: 0.11, object, species: 'pine', material: 'branch' });
      }
    }
    // An oak or a birch leaves sticks from its crown, near the top of the trunk (docs/house-building.md).
    if (target.species === 'oak' || target.species === 'birch') {
      const length = target.a.distanceTo(target.b);
      for (let i = 0; i < 3; i++) {
        const side = i % 2 ? 1 : -1;
        const off = target.radius + 0.45 + 0.2 * i;
        const x = target.a.x + direction.x * length * (0.7 + 0.12 * i) - direction.y * off * side;
        const z = target.a.y + direction.y * length * (0.7 + 0.12 * i) + direction.x * off * side;
        const object = makeStick(i + (target.species === 'birch' ? 1 : 0));
        object.position.set(x, restHeight(x, z, STICK.radius), z);
        object.rotation.y = Math.atan2(-direction.y, direction.x) + side * (0.5 + 0.3 * i);
        level.group.add(object);
        level.usables.push({ kind: 'carry', label: 'stick', x, z, radius: 0, height: STICK.radius, object, species: target.species, material: 'stick' });
      }
    }
    // (A tree the gift had changed when it fell gives timbers by its length: woodOf.)
    // (And logs by how much of it was cut at which size: `gives`. An old fallen trunk has no tree: as it always was.)
    const shares = target.tree ? timbersOf(target.tree.kind, target.sized ?? 1, target.gives) : null;
    const timbers = shares?.length ?? SIZED_WOOD.timbers(wood.timbers, target.sized ?? 1);
    const piece = target.a.distanceTo(target.b) / timbers;
    for (let i = 0; i < timbers; i++) {
      const center = target.a.clone().addScaledVector(direction, piece * (i + 0.5));
      const yaw = Math.atan2(-direction.y, direction.x) + (i % 2 ? 1 : -1) * 0.05;
      // (Thinner toward the top, by as much over its whole length however many pieces it is in.)
      layTimber(target.species, center, yaw, piece * 0.92, target.radius * (0.92 - (0.14 * i * wood.timbers) / timbers), target.sized, shares?.[i]);
    }
  };

  const splitTimber = (target: WoodTarget) => {
    target.object?.removeFromParent();
    const k = wobbles.findIndex((w) => w.object === target.object);
    if (k >= 0) wobbles.splice(k, 1);
    retire(target);
    const direction = along.subVectors(target.b, target.a).normalize();
    const yaw = Math.atan2(-direction.y, direction.x);
    // (A thick timber, of a tree felled big, is quartered: two logs to each side of where it lay.)
    // (One, two, three or four logs, by what the tree was when it was cut: `gives`.)
    const logs = Math.min(4, Math.max(1, target.gives ?? SIZED_WOOD.logs(target.sized ?? 1)));
    const LAID = [[[0, 0]], [[-1, 0], [1, 0]], [[-1, -1], [1, -1], [0, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]]];
    for (const [side, across] of LAID[logs - 1]) {
      const object = newLog(target.species);
      const reach = Math.max(0.4, target.a.distanceTo(target.b) * 0.26);
      const off = across * Math.max(0.2, target.radius * 0.6);
      const x = (target.a.x + target.b.x) / 2 + direction.x * reach * side - direction.y * off;
      const z = (target.a.y + target.b.y) / 2 + direction.y * reach * side + direction.x * off;
      object.position.set(x, restHeight(x, z, LOG.radius), z);
      object.rotation.y = yaw + side * 0.22;
      level.group.add(object);
      level.usables.push({ kind: 'carry', label: LOG_LABEL[target.species], x, z, radius: 0, height: LOG.radius, object, species: target.species });
    }
  };

  const strike = (hit: WoodHit, tool: string | null, direction: THREE.Vector2): boolean => {
    const { target, point } = hit;
    const power = POWER[tool ?? 'empty'] ?? 0.34;
    // (A standing tree the gift has changed takes strokes by its trunk's cross-section; what was cut stays cut.)
    const bite = target.kind === 'tree' ? power / SIZED_WOOD.strokes(target.tree!.sized ?? 1) : power;
    const had = target.hp;
    target.hp -= bite;
    effects.chips(point, 3 + Math.round(8 * power));
    const broke = target.hp <= 1e-3;
    if (target.kind === 'tree') {
      const tree = target.tree!;
      // About to fall while its size is changing: it takes the size it was going to (level.ts `settle`).
      if (broke) tree.settle?.();
      // What it will give: this blow's share of the cutting, at the size it is.
      target.gives = (target.gives ?? 0) + ((had - Math.max(0, target.hp)) / WOOD[tree.kind].blows) * woodOf(tree.kind, tree.sized ?? 1).logs;
    }
    if (target.kind === 'tree') {
      const { root, upper } = forest.standAlone(target.tree!);
      const colors = LEAF_COLORS[target.species];
      if (colors.length) effects.leaves(new THREE.Vector3(target.a.x, 3.2 * target.scale, target.a.y), 2 + Math.round(5 * power), 1.3 * target.scale, colors);
      if (broke) {
        fell(target, direction);
      } else {
        notch(target, root, point, bite, hit.slant ?? 0);
        shudder(upper, direction, 0.35 + 0.75 * power);
      }
    } else if (broke) {
      effects.crack();
      if (target.kind === 'trunk') breakTrunk(target);
      else splitTimber(target);
    } else if (target.object) {
      shudder(target.object, direction, 0.25 + 0.3 * power);
    }
    return broke;
  };

  const turn = new THREE.Quaternion();
  const update = (dt: number) => {
    for (let i = wobbles.length - 1; i >= 0; i--) {
      const w = wobbles[i];
      w.speed += (-95 * w.angle - 11 * w.speed) * dt;
      w.angle += w.speed * dt;
      const still = Math.abs(w.angle) < 1e-4 && Math.abs(w.speed) < 1e-3;
      w.object.quaternion.copy(w.rest);
      if (still) wobbles.splice(i, 1);
      else w.object.quaternion.premultiply(turn.setFromAxisAngle(w.axis, w.angle));
    }
    const flat = Math.PI / 2 - 0.015;
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i];
      const wood = WOOD[f.tree.kind];
      const tall = (wood.length + 1.5) * f.scale;
      // A rod tipping over about its foot.
      f.speed += ((1.5 * GRAVITY) / tall) * Math.sin(Math.max(f.angle, 0.06)) * dt;
      f.angle += f.speed * dt;
      let done = false;
      if (f.angle >= flat) {
        f.angle = flat;
        const tip = new THREE.Vector3(f.to.x + f.direction.x * wood.length * f.scale, 0.2, f.to.z + f.direction.y * wood.length * f.scale);
        if (!f.bounced) {
          f.bounced = true;
          f.speed *= -0.16;
          effects.thud(tip, 1);
          const foot = new THREE.Vector2(f.to.x, f.to.z);
          effects.crush(foot, foot.clone().addScaledVector(f.direction, wood.length * f.scale), wood.radius * f.scale);
          const colors = LEAF_COLORS[wood.species];
          if (colors.length) effects.leaves(tip.setY(0.9), 26, 2 * f.scale, colors);
        } else {
          done = true;
        }
      }
      // The foot leaves the stump as the trunk comes down, and drops to the ground beside it.
      const slip = THREE.MathUtils.smoothstep(f.angle, 0.75, flat);
      f.upper.position.lerpVectors(f.from, f.to, slip);
      f.upper.position.y = THREE.MathUtils.lerp(f.from.y, f.to.y, slip * slip);
      f.upper.quaternion.copy(f.start).premultiply(turn.setFromAxisAngle(f.axis, f.angle));
      if (done) {
        falling.splice(i, 1);
        land(f);
      }
    }
  };

  return { find, strike, update, targets };
}
