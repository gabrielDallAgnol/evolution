import * as THREE from 'three';
import { createToonMaterial } from '../engine3d/toonMaterial';
import { loadStaticGlb } from './assets';
import type { Forest } from './forest';
import type { Blocker, Level, TreeInstance, TreeKind } from './level';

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

type Species = 'oak' | 'pine' | 'birch' | 'dead';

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
}

export interface WoodHit {
  target: WoodTarget;
  /** Where the blow lands, on the bark. */
  point: THREE.Vector3;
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
    return { kind: 'tree', species: wood.species, hp: wood.blows, a: at, b: at, radius: tree.radius, height: 0.95, object: null, blockers: [tree.blocker], tree, scale: tree.scale };
  });
  const falling: Falling[] = [];
  const wobbles: Wobble[] = [];
  const notches = new Map<WoodTarget, THREE.Mesh>();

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

  /** A pale bite in the bark that grows as the tree is cut. */
  const notch = (target: WoodTarget, parent: THREE.Object3D, point: THREE.Vector3) => {
    const total = WOOD[target.tree!.kind].blows;
    let mark = notches.get(target);
    if (!mark) {
      mark = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 6), createToonMaterial({ color: 0xd9b67c, rimStrength: 0 }));
      const edge = new THREE.Mesh(mark.geometry, new THREE.MeshBasicMaterial({ color: 0x2a1c12, side: THREE.BackSide }));
      edge.scale.set(1.12, 1.35, 1.02);
      mark.add(edge);
      const local = parent.worldToLocal(new THREE.Vector3(point.x, CUT * target.scale, point.z));
      const out = new THREE.Vector3(local.x, 0, local.z).normalize();
      mark.position.copy(out.clone().multiplyScalar(WOOD[target.tree!.kind].radius * 0.97)).setY(local.y);
      mark.rotation.y = Math.atan2(out.x, out.z);
      parent.add(mark);
      notches.set(target, mark);
    }
    const done = 1 - Math.max(0, target.hp) / total;
    const r = WOOD[target.tree!.kind].radius;
    mark.scale.set(r * (0.3 + 0.5 * done), r * (0.1 + 0.28 * done), r * (0.05 + 0.05 * done));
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
    const { upper } = forest.standAlone(tree);
    const k = wobbles.findIndex((w) => w.object === upper);
    if (k >= 0) {
      upper.quaternion.copy(wobbles[k].rest);
      wobbles.splice(k, 1);
    }
    const mark = notches.get(target);
    mark?.removeFromParent();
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
    });
    effects.crack();
  };

  const land = (f: Falling) => {
    const wood = WOOD[f.tree.kind];
    const scale = f.tree.scale;
    const a = new THREE.Vector2(f.to.x, f.to.z);
    const b = a.clone().addScaledVector(f.direction, wood.length * scale);
    const radius = wood.radius * scale;
    targets.push({ kind: 'trunk', species: wood.species, hp: wood.timbers, a, b, radius, height: radius * 1.3, object: f.upper, blockers: blockAlong(a, b, radius), scale, tree: f.tree });
  };

  /** Put down a length of trunk, lying level, as something that can be split. */
  const layTimber = (species: Species, center: THREE.Vector2, yaw: number, length: number, radius: number) => {
    const object = newLog(species);
    object.scale.set(length / LOG.length, radius / LOG.radius, radius / LOG.radius);
    object.position.set(center.x, radius, center.y);
    object.rotation.y = yaw;
    level.group.add(object);
    const reach = new THREE.Vector2(Math.cos(yaw), -Math.sin(yaw)).multiplyScalar(length / 2);
    const a = center.clone().sub(reach);
    const b = center.clone().add(reach);
    targets.push({ kind: 'timber', species, hp: 1.5, a, b, radius, height: radius * 1.5, object, blockers: blockAlong(a, b, radius), scale: 1 });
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
    const piece = target.a.distanceTo(target.b) / wood.timbers;
    for (let i = 0; i < wood.timbers; i++) {
      const center = target.a.clone().addScaledVector(direction, piece * (i + 0.5));
      const yaw = Math.atan2(-direction.y, direction.x) + (i % 2 ? 1 : -1) * 0.05;
      layTimber(target.species, center, yaw, piece * 0.92, target.radius * (0.92 - 0.14 * i));
    }
  };

  const splitTimber = (target: WoodTarget) => {
    target.object?.removeFromParent();
    const k = wobbles.findIndex((w) => w.object === target.object);
    if (k >= 0) wobbles.splice(k, 1);
    retire(target);
    const direction = along.subVectors(target.b, target.a).normalize();
    const yaw = Math.atan2(-direction.y, direction.x);
    for (const side of [-1, 1]) {
      const object = newLog(target.species);
      const reach = Math.max(0.4, target.a.distanceTo(target.b) * 0.26);
      const x = (target.a.x + target.b.x) / 2 + direction.x * reach * side;
      const z = (target.a.y + target.b.y) / 2 + direction.y * reach * side;
      object.position.set(x, LOG.radius, z);
      object.rotation.y = yaw + side * 0.22;
      level.group.add(object);
      level.usables.push({ kind: 'carry', label: LOG_LABEL[target.species], x, z, radius: 0, height: LOG.radius, object });
    }
  };

  const strike = (hit: WoodHit, tool: string | null, direction: THREE.Vector2): boolean => {
    const { target, point } = hit;
    const power = POWER[tool ?? 'empty'] ?? 0.34;
    target.hp -= power;
    effects.chips(point, 3 + Math.round(8 * power));
    const broke = target.hp <= 1e-3;
    if (target.kind === 'tree') {
      const { root, upper } = forest.standAlone(target.tree!);
      const colors = LEAF_COLORS[target.species];
      if (colors.length) effects.leaves(new THREE.Vector3(target.a.x, 3.2 * target.scale, target.a.y), 2 + Math.round(5 * power), 1.3 * target.scale, colors);
      if (broke) {
        fell(target, direction);
      } else {
        notch(target, root, point);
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
      const tall = (wood.length + 1.5) * f.tree.scale;
      // A rod tipping over about its foot.
      f.speed += ((1.5 * GRAVITY) / tall) * Math.sin(Math.max(f.angle, 0.06)) * dt;
      f.angle += f.speed * dt;
      let done = false;
      if (f.angle >= flat) {
        f.angle = flat;
        const tip = new THREE.Vector3(f.to.x + f.direction.x * wood.length * f.tree.scale, 0.2, f.to.z + f.direction.y * wood.length * f.tree.scale);
        if (!f.bounced) {
          f.bounced = true;
          f.speed *= -0.16;
          effects.thud(tip, 1);
          const foot = new THREE.Vector2(f.to.x, f.to.z);
          effects.crush(foot, foot.clone().addScaledVector(f.direction, wood.length * f.tree.scale), wood.radius * f.tree.scale);
          const colors = LEAF_COLORS[wood.species];
          if (colors.length) effects.leaves(tip.setY(0.9), 26, 2 * f.tree.scale, colors);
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
