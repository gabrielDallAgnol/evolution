import { BODY_LIMITS } from '../hero/bodyModel';
import * as THREE from 'three';
import { SkinStrain } from './skinStrain';
import type { Equipment } from '../hero/equipment';
import type { HeroAnimator } from '../hero/heroAnimator';
import type { House } from '../home/house';
import type { Level } from '../world/level';
import { fixChance, seedOf } from '../repeatable';

/**
 * Animation verification: plays the hero through every stance, action and tool change and
 * measures, on the real meshes, whether anything is inside the body. Open the game with
 * `?verify` to run it; the report appears on screen and in `window.__VERIFY__`.
 *
 * What is measured, each sampled frame:
 *  - **Gear in the body:** points on every visible tool, the shield, and anything else rigid
 *    that rides on the hero, tested against the skinned body mesh as it is posed that frame.
 *  - **Limbs in the body:** points on each forearm and hand, and each shin and foot, tested
 *    against the rest of the body. The limb's own skin is left out, upper arm or thigh
 *    included, so a bent elbow or knee folding on itself does not count.
 *
 *  - **Joints past their range:** each elbow and knee folded tighter than flesh allows, and
 *    each wrist bent further from the forearm's line than a wrist goes.
 *  - **A tool through the shield:** how much of the length of what is in the hand lies inside
 *    the shield on the other arm.
 *  - **Feet too wide:** while moving, how much further apart the feet are, side to side, than
 *    the hip joints. Feet land nearly under the body; a straddling walk or run is wrong.
 *  - **A tool that jumps:** every frame, how much the turn of what is in the hand changes from
 *    one frame to the next. A hand carries a tool smoothly; a jump of many degrees in a
 *    sixtieth of a second is a flicker. Measured when standing, walking, running, carrying
 *    and changing tools.
 *  - **A hand that jumps:** every frame, how much each wrist's movement changes from one frame
 *    to the next, in the hero's own frame. A reach is quick but smooth; a wrist that is in one
 *    place, then 20 cm away, then back, is a flicker. Not measured in swings, rolls and hits,
 *    which are fast by design.
 *  - **Hands that missed:** every time the hero takes, puts away, picks up or lifts something,
 *    how far the hand was from it. A hand that is not there takes nothing.
 *  - **Into the world:** points on each forearm and hand, and each shin and foot, tested against
 *    the solid things near the hero (walls, logs, trunks, the bench, stones, the ladder): how
 *    far inside one a point went. A hand on bark or a foot on a log touches; one through it is
 *    wrong. Leaves, grass, water, the ground and what is being carried do not count.
 *
 * "Inside" is decided by the winding number of the body's surface around the point, which
 * holds up on a mesh with holes and loose shells (as image-to-3D output has). How deep is the
 * distance from the point to the nearest body vertex.
 */

/** The part of the game the verification drives. */
export interface VerifyTarget {
  manual: boolean;
  step: (dt: number, render?: boolean) => void;
  setScreen: (screen: 'title' | 'playing' | 'paused') => void;
  teleport: (x: number, y: number, z?: number) => void;
  setCamera: (yaw: number, pitch: number) => void;
  readonly body: { x: number; y: number; z: number };
  readonly level: Level;
  readonly house: House;
  readonly equipment: Equipment | null;
  readonly animator: HeroAnimator | null;
  readonly heroModel: THREE.Object3D | null;
  readonly task: unknown;
  /** The bushes, for eating from one. */
  readonly forest?: { fruitBushes: Array<{ x: number; z: number }> };
  readonly toolSwitch: unknown;
  readonly carried: unknown;
  readonly stance?: string;
  /** The whole scene, to test the hero's limbs against what is solid in it. */
  readonly scene?: THREE.Scene;
  /** Every time a hand went to take or leave something: what, how far off it was, and whether that was near enough. */
  readonly takes: Array<{ what: string; cm: number; ok: boolean }>;
}

export interface VerifyRow {
  scenario: string;
  /** What was deepest inside the body, or null when nothing was. */
  part: string | null;
  /** How deep, in centimetres. */
  depthCm: number;
  /** Seconds into the scenario when that happened. */
  at: number;
  /** Every part that went in, with its own deepest. */
  parts: Record<string, number>;
  /** For each of those, the bone of the body it was deepest in. */
  into: Record<string, string>;
  /** Joints that went past their range, with how far past in degrees. */
  joints: Record<string, number>;
  /** Takes and put-aways in this scenario where the hand was not near enough, with how far off in centimetres. */
  missed: string[];
  /** How many times a hand took or left something in this scenario. */
  takes: number;
  /** Most of the held tool's length that was inside the shield, in centimetres. */
  throughShield: number;
  /** Furthest the feet were apart beyond the width of the hips while moving, in centimetres. */
  feetWide: number;
  /** Biggest change, from one frame to the next, in how fast the held tool is turning, in degrees. */
  toolJump: number;
  /** Seconds into the scenario of the worst of each jump, and which hand jumped. */
  toolJumpAt?: number;
  handJumpAt?: number;
  handJumped?: string;
  /** What the hero was in the middle of at the worst hand jump: the task, its phase and how far in. */
  handJumpDoing?: string;
  /** Biggest change, from one frame to the next, in how far a wrist moves in a frame, in centimetres. */
  handJump: number;
  /** Deepest a limb went into something solid of the world, in centimetres, what into, and when. */
  worldCm: number;
  worldPart?: string;
  worldAt?: number;
  /** Most triangles of the skin crushed to under half their area at once (see skinStrain.ts), and when. */
  skinCrushed: number;
  skinAt?: number;
  samples: number;
}

/** Deeper than this counts as a failure; shallower is surfaces touching. */
export const TOLERANCE_CM = BODY_LIMITS.insideCm;
/** A joint this many degrees past its range counts as a failure. */
export const JOINT_TOLERANCE_DEG = BODY_LIMITS.jointPastDeg;
/** Tightest an elbow or knee folds (the angle left between the two bones), and furthest a wrist bends, in degrees. */
const FOLD_LIMIT_DEG = BODY_LIMITS.foldDeg;
const WRIST_LIMIT_DEG = BODY_LIMITS.wristDeg;
/**
 * More skin triangles than this crushed at once counts as a failure: the clay look. Standing, the clean hero has
 * about 110; with its weights tidied (skinWeights.ts), 455 eating from a bush and 397 drinking. As Blender made
 * them they were 628 and 803. See docs/character-checks.md.
 */
export const SKIN_CRUSHED_LIMIT = BODY_LIMITS.skinCrushed;

/** True when a row has anything wrong in it. */
export const failed = (r: VerifyRow) =>
  r.depthCm > TOLERANCE_CM ||
  r.throughShield > TOLERANCE_CM ||
  r.feetWide > FEET_TOLERANCE_CM ||
  r.toolJump > (/change/i.test(r.scenario) ? CHANGE_JUMP_TOLERANCE_DEG : JUMP_TOLERANCE_DEG) ||
  r.handJump > HAND_JUMP_TOLERANCE_CM ||
  r.missed.length > 0 ||
  r.worldCm > TOLERANCE_CM ||
  r.skinCrushed > SKIN_CRUSHED_LIMIT ||
  Object.values(r.joints).some((deg) => deg > JOINT_TOLERANCE_DEG);
/** A held tool whose turning changes by more than this in one frame, outside swings and changes, counts as a failure. */
export const JUMP_TOLERANCE_DEG = 8;
/** A wrist whose movement changes by more than this in one frame counts as a failure (a quick, smooth reach is about 1.5 cm; arms pumping at a run, about 3). */
export const HAND_JUMP_TOLERANCE_CM = 6;
/** In a tool change the hand turns the tool fast on purpose; a change in its turning of more than this in one frame still counts. */
export const CHANGE_JUMP_TOLERANCE_DEG = 15;
/** Feet this much further apart than the hip joints, while moving, count as a failure. */
export const FEET_TOLERANCE_CM = 4;

const _ray = new THREE.Raycaster();
const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _box = new THREE.Box3();

/**
 * How much of a long thing's length lies inside another thing, in metres: the thing's middle
 * line is walked from end to end, and the other's surfaces crossed on the way are counted.
 */
function lengthInside(tool: THREE.Object3D, other: THREE.Object3D): number {
  // The tool's middle line, along its longest side, in the world.
  _box.makeEmpty();
  const inverse = new THREE.Matrix4().copy(tool.matrixWorld).invert();
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  tool.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.name.endsWith('_outline')) return;
    m.multiplyMatrices(inverse, mesh.matrixWorld);
    const position = mesh.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) _box.expandByPoint(p.fromBufferAttribute(position, i).applyMatrix4(m));
  });
  if (_box.isEmpty()) return 0;
  const size = _box.getSize(new THREE.Vector3());
  const axis = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
  _box.getCenter(_from);
  _to.copy(_from);
  _from[axis] = _box.min[axis];
  _to[axis] = _box.max[axis];
  _from.applyMatrix4(tool.matrixWorld);
  _to.applyMatrix4(tool.matrixWorld);
  const length = _from.distanceTo(_to);
  if (length < 1e-4) return 0;

  const meshes: THREE.Object3D[] = [];
  other.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && !obj.name.endsWith('_outline')) meshes.push(obj);
  });
  // Every surface crossed, from each end: between the first crossing going in and the first coming back is inside.
  _ray.set(_from, _dir.subVectors(_to, _from).normalize());
  _ray.far = length;
  const forward = _ray.intersectObjects(meshes, false);
  if (forward.length === 0) return 0;
  _ray.set(_to, _dir.negate());
  const backward = _ray.intersectObjects(meshes, false);
  if (backward.length === 0) return 0;
  return Math.max(0, length - forward[0].distance - backward[0].distance);
}

/** The elbows, knees and wrists, as triples of bones, to measure joint angles on. */
export class JointProbe {
  private chains: Array<{ name: string; a: THREE.Object3D; b: THREE.Object3D; c: THREE.Object3D; kind: 'fold' | 'wrist' }> = [];
  private pa = new THREE.Vector3();
  private pb = new THREE.Vector3();
  private pc = new THREE.Vector3();

  constructor(root: THREE.Object3D) {
    const bones = new Map<string, THREE.Object3D>();
    root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) bones.set(obj.name.replace(/^mixamorig:?/, ''), obj);
    });
    const add = (name: string, kind: 'fold' | 'wrist', ...names: string[]) => {
      const [a, b, c] = names.map((n) => bones.get(n));
      if (a && b && c) this.chains.push({ name, a, b, c, kind });
    };
    for (const side of ['Left', 'Right']) {
      const label = side.toLowerCase();
      add(`${label} elbow`, 'fold', `${side}Arm`, `${side}ForeArm`, `${side}Hand`);
      add(`${label} knee`, 'fold', `${side}UpLeg`, `${side}Leg`, `${side}Foot`);
      add(`${label} wrist`, 'wrist', `${side}ForeArm`, `${side}Hand`, `${side}HandMiddle1`);
    }
  }

  /** Call `visit` with each joint that is past its range and by how many degrees. */
  each(visit: (name: string, degrees: number) => void): void {
    for (const { name, a, b, c, kind } of this.chains) {
      a.getWorldPosition(this.pa);
      b.getWorldPosition(this.pb);
      c.getWorldPosition(this.pc);
      const inner = THREE.MathUtils.radToDeg(this.pa.sub(this.pb).angleTo(this.pc.sub(this.pb)));
      // A fold is the angle left between the bones; a wrist's bend is how far from straight.
      const past = kind === 'fold' ? FOLD_LIMIT_DEG - inner : 180 - inner - WRIST_LIMIT_DEG;
      if (past > 0) visit(name, past);
    }
  }
}

export const LIMB = { none: 0, leftArm: 1, rightArm: 2, leftLeg: 3, rightLeg: 4 } as const;
export const LIMB_NAMES = ['', 'left forearm and hand', 'right forearm and hand', 'left shin and foot', 'right shin and foot'];

/** The skinned body, posed, as plain triangles; answers "is this point inside?". */
export class BodyProbe {
  private mesh: THREE.SkinnedMesh;
  private index: ArrayLike<number>;
  private vertexCount: number;
  /** World position of every vertex this frame. */
  private positions: Float32Array;
  /** Which limb each vertex and each triangle belongs to (LIMB.*). */
  private vertexLimb: Uint8Array;
  private triangleLimb: Uint8Array;
  /** The bone that pulls each vertex hardest, by name. */
  private vertexBone: string[] = [];
  /** The vertex `nearest` last found. */
  private nearestVertex = 0;
  /** A spread of vertices on each limb's outer part, to test against the rest of the body. */
  readonly limbSamples: number[][] = [[], [], [], [], []];
  private v = new THREE.Vector3();

  constructor(root: THREE.Object3D) {
    let found: THREE.SkinnedMesh | null = null;
    root.traverse((obj) => {
      const m = obj as THREE.SkinnedMesh;
      if (!found && m.isSkinnedMesh && !m.name.endsWith('_outline')) found = m;
    });
    if (!found) throw new Error('verification: the hero has no skinned mesh');
    this.mesh = found;
    const geometry = this.mesh.geometry;
    this.vertexCount = geometry.attributes.position.count;
    this.index = geometry.index ? geometry.index.array : Array.from({ length: this.vertexCount }, (_, i) => i);
    this.positions = new Float32Array(this.vertexCount * 3);

    // Each vertex goes with the bone that pulls it hardest.
    const skinIndex = geometry.attributes.skinIndex;
    const skinWeight = geometry.attributes.skinWeight;
    const bones = this.mesh.skeleton.bones;
    this.vertexLimb = new Uint8Array(this.vertexCount);
    const outer: number[][] = [[], [], [], [], []];
    for (let i = 0; i < this.vertexCount; i++) {
      let best = 0;
      let bestWeight = -1;
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k);
        if (w > bestWeight) {
          bestWeight = w;
          best = skinIndex.getComponent(i, k);
        }
      }
      const name = bones[best]?.name ?? '';
      this.vertexBone.push(name.replace(/^mixamorig:?/, ''));
      const side = /Left/.test(name) ? 'left' : /Right/.test(name) ? 'right' : '';
      let limb: number = LIMB.none;
      if (side && /(ForeArm|Hand)/.test(name)) limb = side === 'left' ? LIMB.leftArm : LIMB.rightArm;
      else if (side && /(Arm)$/.test(name)) limb = side === 'left' ? LIMB.leftArm : LIMB.rightArm;
      else if (side && /(Leg|Foot|ToeBase)$/.test(name)) limb = side === 'left' ? LIMB.leftLeg : LIMB.rightLeg;
      this.vertexLimb[i] = limb;
      // Only the far part of a limb is tested, against everything but its own limb: an upper
      // arm lies against the body by nature, and a bent knee presses calf to thigh.
      if (limb && !/(Left|Right)Arm$/.test(name) && !/UpLeg$/.test(name)) outer[limb].push(i);
    }
    for (let limb = 1; limb <= 4; limb++) {
      const list = outer[limb];
      const stride = Math.max(1, Math.floor(list.length / 120));
      for (let i = 0; i < list.length; i += stride) this.limbSamples[limb].push(list[i]);
    }
    const triangles = this.index.length / 3;
    this.triangleLimb = new Uint8Array(triangles);
    for (let t = 0; t < triangles; t++) {
      const a = this.vertexLimb[this.index[t * 3]];
      const b = this.vertexLimb[this.index[t * 3 + 1]];
      const c = this.vertexLimb[this.index[t * 3 + 2]];
      this.triangleLimb[t] = a === b || a === c ? a : b === c ? b : a;
    }
  }

  /** World-space AABB of the body (and core without arms) this frame, for fast exact outside rejection. */
  private boundsAll = [0, 0, 0, 0, 0, 0];
  private boundsNoLeftArm = [0, 0, 0, 0, 0, 0];
  private boundsNoRightArm = [0, 0, 0, 0, 0, 0];

  /** Read the body as it is posed right now. */
  update(): void {
    this.mesh.updateWorldMatrix(true, false);
    const world = this.mesh.matrixWorld;
    let a0 = Infinity, a1 = Infinity, a2 = Infinity, a3 = -Infinity, a4 = -Infinity, a5 = -Infinity;
    let l0 = Infinity, l1 = Infinity, l2 = Infinity, l3 = -Infinity, l4 = -Infinity, l5 = -Infinity;
    let r0 = Infinity, r1 = Infinity, r2 = Infinity, r3 = -Infinity, r4 = -Infinity, r5 = -Infinity;
    for (let i = 0; i < this.vertexCount; i++) {
      this.mesh.getVertexPosition(i, this.v).applyMatrix4(world);
      const x = this.v.x, y = this.v.y, z = this.v.z;
      this.positions[i * 3] = x;
      this.positions[i * 3 + 1] = y;
      this.positions[i * 3 + 2] = z;
      if (x < a0) a0 = x; if (y < a1) a1 = y; if (z < a2) a2 = z;
      if (x > a3) a3 = x; if (y > a4) a4 = y; if (z > a5) a5 = z;
      const limb = this.vertexLimb[i];
      if (limb !== LIMB.leftArm) {
        if (x < l0) l0 = x; if (y < l1) l1 = y; if (z < l2) l2 = z;
        if (x > l3) l3 = x; if (y > l4) l4 = y; if (z > l5) l5 = z;
      }
      if (limb !== LIMB.rightArm) {
        if (x < r0) r0 = x; if (y < r1) r1 = y; if (z < r2) r2 = z;
        if (x > r3) r3 = x; if (y > r4) r4 = y; if (z > r5) r5 = z;
      }
    }
    this.boundsAll = [a0, a1, a2, a3, a4, a5];
    this.boundsNoLeftArm = [l0, l1, l2, l3, l4, l5];
    this.boundsNoRightArm = [r0, r1, r2, r3, r4, r5];
  }

  vertex(i: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.positions[i * 3], this.positions[i * 3 + 1], this.positions[i * 3 + 2]);
  }

  /**
   * How many times the body's surface wraps round a point: about 0 outside, about 1 inside.
   * Triangles of `skipLimb` are left out.
   */
  winding(px: number, py: number, pz: number, skipLimb: number): number {
    const p = this.positions;
    const index = this.index;
    let total = 0;
    for (let t = 0, n = this.triangleLimb.length; t < n; t++) {
      if (skipLimb && this.triangleLimb[t] === skipLimb) continue;
      const ia = index[t * 3] * 3;
      const ib = index[t * 3 + 1] * 3;
      const ic = index[t * 3 + 2] * 3;
      const ax = p[ia] - px, ay = p[ia + 1] - py, az = p[ia + 2] - pz;
      const bx = p[ib] - px, by = p[ib + 1] - py, bz = p[ib + 2] - pz;
      const cx = p[ic] - px, cy = p[ic + 1] - py, cz = p[ic + 2] - pz;
      const la = Math.sqrt(ax * ax + ay * ay + az * az);
      const lb = Math.sqrt(bx * bx + by * by + bz * bz);
      const lc = Math.sqrt(cx * cx + cy * cy + cz * cz);
      const triple = ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
      const denom = la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb;
      total += Math.atan2(triple, denom);
    }
    return total / (2 * Math.PI);
  }

  /** Distance from a point to the nearest body vertex, leaving out `skipLimb`. */
  nearest(px: number, py: number, pz: number, skipLimb: number): number {
    const p = this.positions;
    let best = Infinity;
    for (let i = 0; i < this.vertexCount; i++) {
      if (skipLimb && this.vertexLimb[i] === skipLimb) continue;
      const dx = p[i * 3] - px, dy = p[i * 3 + 1] - py, dz = p[i * 3 + 2] - pz;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best) {
        best = d;
        this.nearestVertex = i;
      }
    }
    return Math.sqrt(best);
  }

  /** The bone of the body nearest the point `depth` was last asked about. */
  get lastBone(): string {
    return this.vertexBone[this.nearestVertex] ?? '';
  }

  /** How deep inside the body a point is, in metres; 0 when it is outside. */
  depth(point: THREE.Vector3, skipLimb: number): number {
    const b =
      skipLimb === LIMB.leftArm
        ? this.boundsNoLeftArm
        : skipLimb === LIMB.rightArm
          ? this.boundsNoRightArm
          : this.boundsAll;
    if (point.x < b[0] || point.x > b[3] || point.y < b[1] || point.y > b[4] || point.z < b[2] || point.z > b[5]) {
      return 0;
    }
    if (Math.abs(this.winding(point.x, point.y, point.z, skipLimb)) < 0.5) return 0;
    return this.nearest(point.x, point.y, point.z, skipLimb);
  }
}

/** Points on the rigid things riding on the hero: tools in hand and stowed, the shield. */
export class GearProbe {
  private samples = new WeakMap<THREE.BufferGeometry, Float32Array>();
  private v = new THREE.Vector3();

  constructor(private root: THREE.Object3D) {}

  /** Call `visit` with each sample point, the thing it belongs to, and the limb that holds it. */
  each(visit: (point: THREE.Vector3, label: string, heldBy: number) => void): void {
    const walk = (obj: THREE.Object3D, label: string) => {
      if (!obj.visible) return;
      if (/^(held|stowed|shield|armour):/.test(obj.name)) label = obj.name;
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh && !mesh.name.endsWith('_outline') && label) {
        // The hand that holds a thing wraps round it, so that hand's own skin does not count.
        const heldBy = label.startsWith('held:') ? LIMB.rightArm : label === 'shield:arm' || label === 'shield:hand' ? LIMB.leftArm : LIMB.none;
        const points = this.pointsOf(mesh.geometry);
        for (let i = 0; i < points.length; i += 3) {
          visit(this.v.set(points[i], points[i + 1], points[i + 2]).applyMatrix4(mesh.matrixWorld), label, heldBy);
        }
      }
      for (const child of obj.children) walk(child, label);
    };
    walk(this.root, '');
  }

  /** Up to 20 vertices spread over a geometry, in its own space. */
  private pointsOf(geometry: THREE.BufferGeometry): Float32Array {
    let points = this.samples.get(geometry);
    if (!points) {
      const position = geometry.attributes.position;
      const stride = Math.max(1, Math.floor(position.count / 20));
      const list: number[] = [];
      for (let i = 0; i < position.count; i += stride) list.push(position.getX(i), position.getY(i), position.getZ(i));
      // A handle or a blade has vertices only at its ends: add points down its middle.
      geometry.computeBoundingBox();
      const box = geometry.boundingBox!;
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      const axis = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
      const steps = Math.max(2, Math.min(12, Math.round(size[axis] / 0.08)));
      for (let i = 0; i <= steps; i++) {
        centre[axis] = box.min[axis] + (size[axis] * i) / steps;
        list.push(centre.x, centre.y, centre.z);
      }
      points = new Float32Array(list);
      this.samples.set(geometry, points);
    }
    return points;
  }
}

/**
 * The solid things of the world near the hero, and how deep a point is inside one. A point is
 * inside when rays from it in the six directions of the axes leave through the back of a surface,
 * every one that meets anything at all (and at least four do). How deep is the nearest of those.
 * Leaves, grass, water, ground and sky are left out; so are the hero and whatever is carried.
 */
class WorldProbe {
  /** Each solid thing near the hero, one copy of an instanced batch at a time, with the ball round it. */
  private solids: Array<{ mesh: THREE.Mesh; sphere: THREE.Sphere; name: string }> = [];
  private near: THREE.Mesh[] = [];
  private sides = new Map<THREE.Material, THREE.Side>();
  private where = new THREE.Vector3(Infinity, 0, 0);
  private ray = new THREE.Raycaster();
  private hits: THREE.Intersection[] = [];
  private normal = new THREE.Vector3();
  private normalMatrix = new THREE.Matrix3();
  private static readonly AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)];

  constructor(
    private scene: THREE.Object3D,
    private hero: THREE.Object3D
  ) {}

  /** What is solid within reach of `at`. Gathered again when the hero has moved on. */
  gather(at: THREE.Vector3, held: THREE.Object3D[], again = false): void {
    if (!again && at.distanceTo(this.where) < 1.5) return;
    this.where.copy(at);
    this.solids = [];
    const skip = new Set<THREE.Object3D>([this.hero, ...held]);
    const instance = new THREE.Matrix4();
    const keep = (geometry: THREE.BufferGeometry, material: THREE.Material, matrix: THREE.Matrix4, name: string) => {
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const sphere = geometry.boundingSphere!.clone().applyMatrix4(matrix);
      // (Ground, floors and the cliff are as wide as a field: rays through all their triangles for every
      // point would take minutes, and a hand is never inside them. Nothing a hand meets is that big.)
      if (sphere.distanceToPoint(at) > 4 || sphere.radius > 8) return;
      // A copy that stands where this one does, to put rays to.
      const mesh = new THREE.Mesh(geometry, material);
      mesh.matrixAutoUpdate = false;
      mesh.matrixWorld.copy(matrix);
      this.solids.push({ mesh, sphere, name });
    };
    const walk = (obj: THREE.Object3D) => {
      if (!obj.visible || skip.has(obj) || obj.name === 'Vista' || /^(Under_|Ground|Forest_Floor|Water|Rain|Sky|Floor_Paint)/.test(obj.name)) return;
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh && !mesh.name.endsWith('_outline') && !Array.isArray(mesh.material) && this.solid(mesh.material)) {
        const batch = mesh as THREE.InstancedMesh;
        if (batch.isInstancedMesh) {
          for (let i = 0; i < batch.count; i++) {
            batch.getMatrixAt(i, instance);
            keep(batch.geometry, batch.material as THREE.Material, instance.premultiply(batch.matrixWorld).clone(), `${nameOf(batch)} ${(batch.material as THREE.Material).type}/${batch.geometry.getAttribute('position').count}`);
          }
        } else keep(mesh.geometry, mesh.material, mesh.matrixWorld.clone(), `${nameOf(mesh)} ${mesh.material.type}/${mesh.geometry.getAttribute('position').count}`);
      }
      for (const child of obj.children) walk(child);
    };
    walk(this.scene);
  }

  /** Something that a hand cannot go through: drawn solid, not cut out, not see-through. */
  private solid(m: THREE.Material): boolean {
    // (An ink outline is a shell drawn round a thing from behind, a little outside it; grass and ferns are walked through.)
    return !!m && m.alphaTest === 0 && !m.transparent && m.depthWrite && m.visible && m.side !== THREE.BackSide && !m.userData.walkedThrough;
  }

  /** Around the questions: surfaces must answer from behind as well, so a ray from inside meets them. */
  begin(): void {
    for (const { mesh } of this.solids) {
      const m = mesh.material as THREE.Material;
      if (!this.sides.has(m)) this.sides.set(m, m.side);
      m.side = THREE.DoubleSide;
    }
  }

  end(): void {
    for (const [m, side] of this.sides) m.side = side;
    this.sides.clear();
  }

  /** How deep a point is inside something solid, in metres, and what it is in; 0 when it is outside. */
  depth(point: THREE.Vector3): { depth: number; what: string } {
    // Only what the point is within the ball of can have the point inside it.
    this.near.length = 0;
    const names = new Map<THREE.Mesh, string>();
    for (const s of this.solids) {
      if (s.sphere.containsPoint(point)) {
        this.near.push(s.mesh);
        names.set(s.mesh, s.name);
      }
    }
    if (this.near.length === 0) return { depth: 0, what: '' };
    let met = 0;
    let deepest = Infinity;
    let what = '';
    for (const axis of WorldProbe.AXES) {
      this.ray.set(point, axis);
      this.ray.far = 3;
      this.hits.length = 0;
      this.ray.intersectObjects(this.near, false, this.hits);
      const first = this.hits[0];
      if (!first?.face) continue;
      met++;
      // Which way the surface met faces, in the world: from inside, it faces away along the ray.
      this.normal.copy(first.face.normal).applyMatrix3(this.normalMatrix.getNormalMatrix(first.object.matrixWorld)).normalize();
      if (this.normal.dot(axis) <= 0) return { depth: 0, what: '' };
      if (first.distance < deepest) [deepest, what] = [first.distance, names.get(first.object as THREE.Mesh) ?? 'something'];
    }
    return met >= 4 ? { depth: deepest, what } : { depth: 0, what: '' };
  }
}

/** What a thing of the world is called, from its own name or the nearest named above it. */
const nameOf = (obj: THREE.Object3D): string => {
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) if (o.name && !/^(mesh|group|Scene)?\d*$/i.test(o.name)) return o.name;
  return 'something';
};

const pretty = (label: string) => {
  const [kind, name] = label.split(':');
  if (kind === 'held') return `${name} in hand`;
  if (kind === 'stowed') return `${name} hanging`;
  if (kind === 'shield') return name === 'arm' ? 'shield on the arm' : name === 'hand' ? 'shield in the hand' : 'shield on the back';
  return label;
};

/**
 * Play the hero through every scenario and measure each. With `only` (words separated by
 * commas), just the scenarios whose names contain one of them are measured; the rest are still
 * played, since each leaves the hero as the next expects. `onFrame` is told of every frame measured, for a run that
 * wants to measure something else of the same play (scripts/runs/skin-poses.js).
 */
export async function runVerification(game: VerifyTarget, onProgress: (text: string) => void, only = '', onFrame?: (scenario: string, frame: number) => void): Promise<VerifyRow[]> {
  const wanted = only
    .toLowerCase()
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean);
  const root = game.heroModel!;
  const equipment = game.equipment!;
  const body = new BodyProbe(root);
  const skinMesh = SkinStrain.bodyOf(root);
  const skin = skinMesh ? new SkinStrain(skinMesh) : null;
  const gear = new GearProbe(root);
  const joints = new JointProbe(root);
  const world = game.scene ? new WorldProbe(game.scene, root) : null;
  const rows: VerifyRow[] = [];
  const point = new THREE.Vector3();

  game.manual = true;
  game.setScreen('playing');

  const key = (code: string, down: boolean) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
  const tap = (code: string) => {
    key(code, true);
    game.step(1 / 60, false);
    key(code, false);
  };
  const skip = (frames: number) => {
    for (let i = 0; i < frames; i++) game.step(1 / 60, false);
  };

  /** Measure the pose as it stands, into a row. */
  const sample = (row: VerifyRow, seconds: number) => {
    root.updateMatrixWorld(true);
    body.update();
    row.samples++;
    const note = (label: string, depth: number) => {
      if (depth <= 0) return;
      const cm = depth * 100;
      if (cm > (row.parts[label] ?? 0)) {
        row.parts[label] = cm;
        row.into[label] = body.lastBone;
      }
      if (cm > row.depthCm) {
        row.depthCm = cm;
        row.part = label;
        row.at = seconds;
      }
    };
    gear.each((p, label, heldBy) => note(pretty(label), body.depth(p, heldBy)));
    for (let limb = 1; limb <= 4; limb++) {
      for (const i of body.limbSamples[limb]) note(LIMB_NAMES[limb], body.depth(body.vertex(i, point), limb));
    }
    joints.each((name, degrees) => (row.joints[name] = Math.max(row.joints[name] ?? 0, degrees)));

    // The limbs against the solid things round about.
    if (world) {
      // What is carried, and whatever can be taken up, is held: a hand round it is not in it.
      const held = [(game.carried as { object?: THREE.Object3D } | null)?.object, ...game.level.usables.map((u) => u.object)].filter((o): o is THREE.Object3D => !!o);
      world.gather(point.set(game.body.x, game.body.y, game.body.z), held, row.samples % 30 === 1);
      world.begin();
      for (let limb = 1; limb <= 4; limb++) {
        for (const i of body.limbSamples[limb]) {
          const { depth, what } = world.depth(body.vertex(i, point));
          if (depth * 100 > row.worldCm) [row.worldCm, row.worldPart, row.worldAt] = [depth * 100, `${LIMB_NAMES[limb]} in ${what}`, seconds];
        }
      }
      world.end();
    }

    // What is in the right hand against the shield on the left arm.
    let tool: THREE.Object3D | null = null;
    let shield: THREE.Object3D | null = null;
    root.traverse((obj) => {
      if (!visibleAll(obj)) return;
      if (obj.name.startsWith('held:')) tool = obj;
      else if (obj.name === 'shield:arm') shield = obj;
    });
    if (tool && shield) row.throughShield = Math.max(row.throughShield, lengthInside(tool, shield) * 100);

    // How far apart the feet are, side to side, against the hips, while the hero is moving.
    // (The first sample of a scenario has nothing to measure speed from.)
    const moved = last.t < 0 ? 0 : Math.hypot(game.body.x - last.x, game.body.z - last.z) / Math.max(seconds - last.t, 1e-3);
    last.x = game.body.x;
    last.z = game.body.z;
    last.t = seconds;
    // Only in plain walking and running: a fighting lunge or a guard stands side-on by design.
    // And only once under way: the first steps out of a wide standing guard are a blend of the two.
    if (moved > 1.2 && seconds > 0.5 && feet && plainGait) {
      const side = point.set(1, 0, 0).transformDirection(root.matrixWorld);
      const apart = Math.abs(feet.left.getWorldPosition(footA).sub(feet.right.getWorldPosition(footB)).dot(side));
      const hips = Math.abs(feet.leftHip.getWorldPosition(footA).sub(feet.rightHip.getWorldPosition(footB)).dot(side));
      row.feetWide = Math.max(row.feetWide, (apart - hips) * 100);
    }
  };
  const last = { x: game.body.x, z: game.body.z, t: 0 };
  let plainGait = false;
  const footA = new THREE.Vector3();
  const footB = new THREE.Vector3();
  const named = (name: string) => {
    let found: THREE.Object3D | null = null;
    root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone && obj.name.replace(/^mixamorig:?/, '') === name) found = obj;
    });
    return found as THREE.Object3D | null;
  };
  const [left, right, leftHip, rightHip] = ['LeftFoot', 'RightFoot', 'LeftUpLeg', 'RightUpLeg'].map(named);
  const feet = left && right && leftHip && rightHip ? { left, right, leftHip, rightHip } : null;
  const toRoot = new THREE.Matrix4();
  const wristStep = new THREE.Vector3();
  const hands = ['LeftHand', 'RightHand'].map(named).filter((b): b is THREE.Object3D => b !== null);
  const toolDir = new THREE.Vector3();
  const toolQ = new THREE.Quaternion();
  const heldTool = () => {
    let tool: THREE.Object3D | null = null;
    root.traverse((obj) => {
      if (obj.name.startsWith('held:') && visibleAll(obj)) tool = obj;
    });
    return tool as THREE.Object3D | null;
  };
  const visibleAll = (obj: THREE.Object3D) => {
    for (let o: THREE.Object3D | null = obj; o; o = o.parent) if (!o.visible) return false;
    return true;
  };

  /** What stood in the way of a use that never began: what he was at, had in his arms, stood as, and where. */
  const inTheWay = () => {
    const doing = game.task as { action?: string; phase?: string } | null;
    const arms = game.carried as { label?: string } | null;
    return [doing ? `he was at: ${doing.action} ${doing.phase}` : '', arms ? `in his arms: ${arms.label}` : '', game.toolSwitch ? 'changing tools' : '', game.stance ? `stance ${game.stance}` : '', `at ${game.body.x.toFixed(1)}, ${game.body.z.toFixed(1)}`].filter(Boolean).join('; ');
  };
  /** Run a scenario: step the game, sampling every fourth frame, until `done` or `maxFrames`. */
  const wants = (name: string) => wanted.length === 0 || wanted.some((w) => name.toLowerCase().includes(w));
  const scenario = async (name: string, maxFrames: number, done?: () => boolean, each?: (frame: number) => void, keep = false) => {
    const row: VerifyRow = { scenario: name, part: null, depthCm: 0, at: 0, parts: {}, into: {}, joints: {}, missed: [], takes: 0, throughShield: 0, feetWide: 0, toolJump: 0, handJump: 0, worldCm: 0, skinCrushed: 0, samples: 0 };
    last.t = -1;
    plainGait = /walking|running|carrying/i.test(name) && !/blocking/i.test(name);
    const takesBefore = game.takes.length;
    const measured = wants(name);
    // Asked for only some, the rest are not played, which takes the check from minutes to seconds. Each sets
    // itself up, except where `keep` says a wanted one needs what this one leaves (the log in the arms).
    // (So a few may come out a little differently than in the whole check, which is still the judge.)
    if (!measured && !keep) return;
    onProgress(name);
    fixChance(seedOf(name));
    await new Promise((resolve) => setTimeout(resolve)); // let the page draw the progress line
    // The held tool's direction every frame, in the hero's own frame, to catch it jumping.
    const steady = /standing|walking|running|carrying|change/i.test(name);
    let before: THREE.Vector3 | null = null;
    let turning = 0;
    let seenTool = 0;
    let lastTool: THREE.Object3D | null = null;
    const smooth = !/combo|roll|hit|knocked|swinging|chopping|punching|striking/i.test(name);
    const allBones: THREE.Object3D[] = [];
    root.traverse((o) => { if ((o as THREE.Bone).isBone) allBones.push(o); });
    let lasted = 0;
    const wrists = hands.map(() => ({ last: new THREE.Vector3(), step: new THREE.Vector3(), seen: 0 }));
    for (let frame = 0; frame < maxFrames; frame++) {
      each?.(frame);
      game.step(1 / 60, frame === 0);
      // (What is no number is deeper than nothing and jumps no distance: a body with no legs passed every measure.)
      if (!row.missed.length) {
        const lost = allBones.find((b) => !Number.isFinite(b.quaternion.x + b.position.x + b.scale.x));
        if (lost) row.missed.push(`${lost.name} has no place at ${(frame / 60).toFixed(2)} s: part of him is not drawn`);
      }
      const tool = measured && steady ? heldTool() : null;
      if (tool && tool !== lastTool) seenTool = 0; // a different thing in the hand: start again
      lastTool = tool;
      if (tool) {
        const now = toolDir.set(0, 1, 0).applyQuaternion(tool.getWorldQuaternion(toolQ)).applyQuaternion(root.getWorldQuaternion(toolQ).invert()).clone();
        if (before && seenTool >= 1) {
          const turn = before.angleTo(now);
          // (Two frames of turning are needed before one can be compared with the last.)
          const jump = THREE.MathUtils.radToDeg(Math.abs(turn - turning));
          if (frame > 12 && seenTool >= 2 && jump > row.toolJump) [row.toolJump, row.toolJumpAt] = [jump, frame / 60];
          turning = turn;
        }
        before = now;
        seenTool++;
      } else {
        seenTool = 0;
      }
      if (measured && smooth) {
        root.updateMatrixWorld(true);
        toRoot.copy(root.matrixWorld).invert();
        hands.forEach((hand, i) => {
          const w = wrists[i];
          const now = hand.getWorldPosition(toolDir).applyMatrix4(toRoot);
          const step = wristStep.subVectors(now, w.last);
          const jump = step.distanceTo(w.step) * 100;
          if (w.seen >= 2 && frame > 3 && jump > row.handJump) {
            [row.handJump, row.handJumpAt, row.handJumped] = [jump, frame / 60, i === 0 ? 'left' : 'right'];
            const doing = game.task as { action?: string; phase?: string; time?: number } | null;
            row.handJumpDoing = doing ? `${doing.action} ${doing.phase} ${(doing.time ?? 0).toFixed(2)} s` : game.toolSwitch ? 'changing tools' : undefined;
          }
          w.step.copy(step);
          w.last.copy(now);
          w.seen++;
        });
      }
      if (measured) onFrame?.(name, frame);
      if (measured && frame % 4 === 0) sample(row, frame / 60);
      if (measured && skin && frame % 12 === 0) {
        const crushed = skin.sample().crushed;
        if (crushed > row.skinCrushed) [row.skinCrushed, row.skinAt] = [crushed, frame / 60];
      }
      if (done?.() && frame > 2) {
        lasted = frame;
        break;
      }
    }
    const took = game.takes.slice(takesBefore);
    row.takes = took.length;
    row.missed = took.filter((t) => !t.ok).map((t) => `${t.what} (${t.cm.toFixed(0)} cm off)`);
    // A use that does not end is a fault, and every scenario after it would begin in it.
    // And one that is over in the fourth frame never began.
    if (lasted === 3 && !row.missed.length) row.missed.push(`did not begin (${inTheWay()})`);
    if (done && !done()) row.missed.push(`not over after ${(maxFrames / 60).toFixed(1)} s (${inTheWay()})`);
    if (measured) rows.push(row);
  };

  const idleSwitch = () => !game.toolSwitch;
  const hold = async (id: string | null) => {
    for (let guard = 0; guard < 8 && equipment.held !== id; guard++) {
      tap('KeyQ');
      for (let i = 0; i < 400 && game.toolSwitch; i++) game.step(1 / 60, false);
      skip(20);
    }
  };

  // Open ground on the track, clear of trees.
  const open = { x: game.level.spawn.x + 28, z: -1.5 };
  const toOpen = () => {
    game.teleport(open.x, 0, open.z);
    game.setCamera(-Math.PI / 2, 0.2);
    skip(30);
  };

  // ----- Fighting stance (only with `?verify&armed`: the hero has no sword or shield for now) -----
  const armed = equipment.carried.includes('sword');
  toOpen();
  if (armed) {
    await hold('sword');
    await scenario('Fighting stance: standing', 90);
    // The hero walks; holding Shift runs.
    key('KeyW', true);
    await scenario('Fighting stance: walking', 120);
    key('ShiftLeft', true);
    await scenario('Fighting stance: running', 120);
    await scenario('Fighting stance: running in a circle', 180, undefined, (f) => game.setCamera(-Math.PI / 2 + f * 0.04, 0.2));
    key('ShiftLeft', false);
    key('KeyW', false);
    toOpen();
    key('KeyK', true);
    key('KeyW', true);
    await scenario('Blocking while walking', 90);
    key('KeyK', false);
    key('KeyW', false);
    skip(30);
  }
  await scenario('Three-hit combo', 110, undefined, (f) => {
    if (f === 0 || f === 22 || f === 44) tap('KeyJ');
  });
  skip(30);
  await scenario('Roll', 50, undefined, (f) => {
    if (f === 0) tap('Space');
  });
  skip(30);
  await scenario('Taking a hit', 45, undefined, (f) => {
    if (f === 0) tap('KeyH');
  });
  skip(20);
  await scenario('Knocked down and getting up', 190, undefined, (f) => {
    if (f === 0) tap('KeyN');
  });
  skip(30);

  // ----- Every tool: changing to it standing and running, holding it, swinging it -----
  toOpen();
  for (const moving of [false, true]) {
    if (moving) {
      key('ShiftLeft', true);
      key('KeyW', true);
    }
    skip(30);
    for (let i = 0; i < equipment.carried.length + 1; i++) {
      const from = equipment.held ?? 'empty hands';
      const to = equipment.nextTool() ?? 'empty hands';
      await scenario(`Change ${from} to ${to}${moving ? ', running' : ''}`, 400, idleSwitch, (f) => {
        if (f === 0) tap('KeyQ');
      });
      skip(15);
      if (moving) {
        await scenario(`Running with ${to}`, 90);
      } else {
        await scenario(`Standing with ${to}`, 60);
        if (equipment.held) {
          await scenario(`Swinging the ${to}`, 55, undefined, (f) => {
            if (f === 0) tap('KeyJ');
          });
          skip(20);
        }
      }
    }
    if (moving) {
      key('KeyW', false);
      key('ShiftLeft', false);
    }
    toOpen();
  }

  // ----- Using things -----
  const use = async (name: string, find: () => { x: number; z: number } | undefined, before?: () => Promise<void>, tool?: string, keep = false) => {
    const thing = find();
    // A scenario for a tool the hero does not carry is left out.
    if (!thing || (tool && !equipment.carried.includes(tool))) return;
    await before?.();
    game.teleport(thing.x - 0.25, 0, thing.z - 1.5);
    skip(20);
    await scenario(name, 500, () => !game.task, (f) => {
      if (f === 0) tap('KeyE');
    }, keep);
    skip(30);
  };
  const usable = (label: string) => () => game.level.usables.find((u) => u.label === label && !u.taken);
  // Trees are hit with ordinary swings, with whatever is in the hand.
  const hitTree = async (name: string, tool: string | null) => {
    if (tool && !equipment.carried.includes(tool)) return;
    const home = game.level.spawn;
    const tree = [...game.level.trees].sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z))[0];
    await hold(tool);
    game.teleport(tree.x - 0.25, 0, tree.z - tree.radius - 0.75);
    game.setCamera(Math.PI, 0.2);
    key('KeyW', true);
    skip(6);
    key('KeyW', false);
    skip(20);
    await scenario(name, 55, undefined, (f) => {
      if (f === 0) tap('KeyJ');
    });
    skip(20);
  };
  await hitTree('Punching a tree', null);
  await hitTree('Chopping a tree with the axe', 'axe');
  await hitTree('Striking a tree with the sword', 'sword');
  await use('Picking up from the ground', usable('mushroom'), () => hold(null));
  await use('Picking up from waist height, tool in the other hand', usable('apple'), () => hold('axe'), 'axe');
  await use('Picking up from overhead', usable('jar'), () => hold(null));
  await use('Inspecting', usable('notice'));
  // Everything after the lift, to the end of the house, starts with the log taken up and put down again.
  const afterLift = ['Carrying a log', 'Running with a log', 'Putting the log down', 'Placing a log in the wall', 'Placing a log high in the wall', 'Hanging the door', 'Climbing the ladder to lay branches', 'Putting a log on the workbench', 'Working at the bench', 'Laying a log on the fire'];
  const lifted = wanted.length > 0 && afterLift.some((n) => wanted.some((w) => n.toLowerCase().includes(w)));
  await use('Lifting a log', usable('log'), undefined, undefined, lifted);
  if (game.carried) {
    key('KeyW', true);
    await scenario('Carrying a log', 120);
    key('ShiftLeft', true);
    await scenario('Running with a log', 90);
    key('ShiftLeft', false);
    key('KeyW', false);
    skip(20);
    await scenario('Putting the log down', 300, () => !game.task, (f) => {
      if (f === 0) tap('KeyE');
    }, lifted);
    skip(20);
    // Things for the house, each brought and put in its place: at waist height, above the shoulder, at the feet, up the ladder, on the bench, and the door.
    const bring = async (name: string, step: 'wall' | 'door' | 'bench' | 'roof' | 'fire', filled: number, from: [number, number], alsoFor = '') => {
      // (It takes the thing up before its scenario: not wanted, it must not, or the next finds the arms full.)
      if (!wants(name) && !(alsoFor && wants(alsoFor))) return;
      const slots = game.house.slots.filter((s) => s.step === step);
      const slot = slots[filled];
      if (!slot) return;
      for (const below of slots.slice(0, filled)) if (!below.species) game.house.place(below, 1, 'oak');
      skip(60);
      let thing = game.level.usables.find((u) => u.kind === 'carry' && !u.taken && (u.material ?? 'log') === slot.material);
      if (!thing) {
        const { x, z } = { x: game.level.spawn.x + 5, z: 3 };
        // (A thing with a shape: an empty group stood here, and the baked lift, which judges the palms against the ends of
        // the log as it is, waited for ever for a hand to come on it. Every scenario after it began in that lift: the
        // house was never built, and he "did not begin" to drink or eat. 22 December 2026.)
        const object = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.62, 12).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7a5a3a }));
        object.position.set(x, 0.11, z);
        game.level.group.add(object);
        thing = { kind: 'carry', label: slot.material, material: slot.material, species: 'oak', x, z, radius: 0, height: 0.11, object };
        game.level.usables.push(thing);
      }
      game.teleport(thing.x - 0.1, 0, thing.z + 1);
      skip(20);
      tap('KeyE');
      // (A tool in his hand is put away first, and the lift begins some frames after.)
      for (let f = 0, idle = 0; f < 700 && idle < 30; f++, idle = game.task || game.toolSwitch ? 0 : idle + 1) skip(1);
      if (!game.carried) {
        // (Said, not passed over: nine scenarios were once left out without a word.)
        await scenario(name, 1);
        rows.find((r) => r.scenario === name)?.missed.push(`could not take up the ${thing.label} to bring it (${inTheWay()})`);
        return;
      }
      game.teleport(slot.at.x + from[0], 0, slot.at.z + from[1]);
      skip(30);
      await scenario(name, 500, () => !game.task, (f) => {
        if (f === 0) tap('KeyE');
      }, !!alsoFor && wants(alsoFor));
      skip(40);
    };
    await bring('Placing a log in the wall', 'wall', 0, [1, 0.2]);
    await bring('Placing a log high in the wall', 'wall', 4, [1, 0.2]);
    await bring('Hanging the door', 'door', 0, [0.1, 0.9]);
    for (const slot of game.house.slots) if (slot.step === 'ladder') game.house.place(slot, 1, 'oak');
    skip(60);
    await bring('Climbing the ladder to lay branches', 'roof', 0, [0.1, 0.8]);
    await bring('Putting a log on the workbench', 'bench', 1, [-0.9, 0.1], 'Working at the bench');
    skip(40);
    const work = game.level.usables.find((u) => u.kind === 'work');
    if (work) {
      await hold('axe');
      game.teleport(work.x - 0.9, 0, work.z);
      skip(30);
      await scenario('Working at the bench', 500, () => !game.task, (f) => {
        if (f === 0) tap('KeyE');
      });
      skip(20);
    }
    await bring('Laying a log on the fire', 'fire', 0, [0.2, 0.7]);
  }
  // (Last, so that the scenarios before them start as they always have.)
  // Drinking from the pool, from its east bank: down on the heels, a hand cupped in the water to the mouth, the other beside its knee.
  const drinkAt = async (name: string, tool: string | null) => {
    if (tool && !equipment.carried.includes(tool)) return;
    await hold(tool);
    game.teleport(-160.6, 0, 2.2);
    game.setCamera(Math.PI / 2, 0.2);
    key('KeyW', true);
    skip(30);
    key('KeyW', false);
    skip(20);
    let began = false;
    let why = '';
    await scenario(name, 400, () => !game.task, (f) => {
      if (f === 0) tap('KeyE');
      if (f === 3) began = (game.task as { action?: string } | null)?.action === 'drink';
      if (f === 3) why = inTheWay();
    });
    // (A drink that never began has nothing wrong in it: say so.)
    if (!began) rows.find((r) => r.scenario === name)?.missed.push(`did not begin to drink (${why})`);
    skip(20);
  };
  await drinkAt('Drinking from the pool', null);
  await drinkAt('Drinking from the pool, axe in hand', 'axe');

  // Walking into a tree and pushing on: a hand goes out flat against the trunk, and must not go into it.
  {
    await hold(null);
    const home = game.level.spawn;
    const tree = [...game.level.trees].sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z))[0];
    game.teleport(tree.x, 0, tree.z - tree.radius - 1.6);
    game.setCamera(Math.PI, 0.2);
    skip(20);
    key('KeyW', true);
    await scenario('Walking into a tree', 150, undefined, (f) => {
      if (f === 110) key('KeyW', false);
    });
    key('KeyW', false);
    skip(20);
  }
  // Wading into the middle of the pool: the hands are held over the water.
  {
    game.teleport(-160.6, 0, 2.2);
    game.setCamera(Math.PI / 2, 0.2);
    skip(20);
    key('KeyW', true);
    await scenario('Wading deep', 240, undefined, (f) => {
      if (f === 150) key('KeyW', false);
    });
    key('KeyW', false);
    skip(20);
  }

  // Eating a fruit off the bush nearest home: a reach down to it, up to the mouth, and back (interaction.ts).
  // (Last, after the wading: the scenarios before start as they always have.)
  {
    const home = game.level.spawn;
    const bush = [...(game.forest?.fruitBushes ?? [])].sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z))[0];
    if (bush) {
      await hold(null);
      game.teleport(bush.x, 0, bush.z - 1.3);
      game.setCamera(Math.PI, 0.2);
      skip(20);
      key('KeyW', true);
      skip(15);
      key('KeyW', false);
      skip(25);
      let began = false;
      let why = '';
      await scenario('Eating from a bush', 400, () => !game.task, (f) => {
        if (f === 0) tap('KeyE');
        if (f === 3) began = (game.task as { action?: string } | null)?.action === 'eat';
        if (f === 3) why = inTheWay();
      });
      if (!began) rows.find((r) => r.scenario === 'Eating from a bush')?.missed.push(`did not begin to eat (${why})`);
    }
  }

  game.manual = false;
  return rows;
}

/** Show the report over the game. */
export function showReport(rows: VerifyRow[], host: HTMLElement): void {
  const bad = rows.filter(failed);
  const panel = document.createElement('div');
  panel.id = 'verify-report';
  const line = (r: VerifyRow) => {
    const others = Object.entries(r.parts)
      .filter(([part, cm]) => part !== r.part && cm > TOLERANCE_CM)
      .map(([part, cm]) => `${part} ${cm.toFixed(1)} (${r.into[part]})`)
      .join(', ');
    const bent = Object.entries(r.joints)
      .filter(([, deg]) => deg > JOINT_TOLERANCE_DEG)
      .map(([joint, deg]) => `${joint} ${deg.toFixed(0)}°`)
      .join(', ');
    return `<tr class="${failed(r) ? 'bad' : 'ok'}"><td>${r.scenario}</td><td>${r.part ? `${r.part} (in ${r.into[r.part]})` : 'nothing'}</td><td>${r.depthCm.toFixed(1)}</td><td>${r.part ? r.at.toFixed(2) : ''}</td><td>${others}</td><td>${bent}</td><td>${r.throughShield > TOLERANCE_CM ? r.throughShield.toFixed(0) : ''}</td><td>${r.feetWide > FEET_TOLERANCE_CM ? r.feetWide.toFixed(0) : ''}</td><td>${r.toolJump > (/change/i.test(r.scenario) ? CHANGE_JUMP_TOLERANCE_DEG : JUMP_TOLERANCE_DEG) ? r.toolJump.toFixed(0) : ''}</td><td>${r.handJump > HAND_JUMP_TOLERANCE_CM ? r.handJump.toFixed(0) : ''}</td><td>${r.missed.join(', ')}</td><td>${r.worldCm > TOLERANCE_CM ? `${r.worldPart} ${r.worldCm.toFixed(1)} at ${(r.worldAt ?? 0).toFixed(2)} s` : ''}</td><td>${r.skinCrushed > SKIN_CRUSHED_LIMIT ? `${r.skinCrushed} at ${(r.skinAt ?? 0).toFixed(2)} s` : ''}</td></tr>`;
  };
  panel.innerHTML = `
    <h2>Animation check: ${bad.length === 0 ? 'nothing wrong' : `${bad.length} of ${rows.length} scenarios have something wrong`}</h2>
    <p>Deepest point inside the body's mesh in each scenario (over ${TOLERANCE_CM} cm fails), joints more than ${JOINT_TOLERANCE_DEG}° past their range, the held tool's length inside the shield (over ${TOLERANCE_CM} cm fails), feet wider apart than the hips while moving (over ${FEET_TOLERANCE_CM} cm fails), hands that were not on what they went to take, and hands and feet that went into something solid of the world (over ${TOLERANCE_CM} cm fails).</p>
    <table><thead><tr><th>Scenario</th><th>Deepest</th><th>cm</th><th>at (s)</th><th>Also over ${TOLERANCE_CM} cm</th><th>Joints past range</th><th>Tool through shield (cm)</th><th>Feet wider than hips (cm)</th><th>Tool jumps (° in a frame)</th><th>Hand jumps (cm in a frame)</th><th>Hand missed</th><th>Into the world (cm)</th><th>Skin crushed (triangles)</th></tr></thead>
    <tbody>${rows.map(line).join('')}</tbody></table>`;
  host.appendChild(panel);
}
