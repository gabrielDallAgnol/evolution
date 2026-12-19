/**
 * A body that is put in a pose by hand, under rules: what the pose lab (`?pose`, poseLab.ts) moves.
 *
 * Nothing here is an animation. A pose is a handful of wishes (where the hips are, how far the trunk leans, where
 * each hand and foot is, which way each elbow and knee points); `solve` puts the bones there, and `measure` says
 * what that costs the body and which rules it breaks:
 *
 *  - **range**: each joint inside what a joint does (RANGE), some of them depending on another joint;
 *  - **fold**: no elbow or knee folded tighter than flesh allows (BODY_LIMITS.foldDeg);
 *  - **reach**: a planted foot, or a hand held in place, still where it was put;
 *  - **inside**: no hand, elbow, knee or foot inside the trunk, the head or a leg, or under the ground;
 *  - **balance**: the centre of mass, with what is carried, over what stands on the ground;
 *  - **strength**: no joint asked for more turning force than it has (STRENGTH);
 *  - **stress**: no joint under more stress than `cap` allows, when that is set under 1.
 *
 * Stress, joint by joint, is the larger of two shares: the turning force gravity asks of it over its strength, and
 * how far it is from where that joint is at ease in a person standing or working (AXES), toward the end of its
 * range. `tryMove` goes from one pose toward another only as far as no rule breaks.
 *
 * The masses and strengths are book values for a grown man, not measured on the hero; the ranges are round numbers
 * from anatomy. The shapes a limb may not enter are measured on the body's own skin, bone by bone.
 */
import * as THREE from 'three';
import { BODY_LIMITS } from '../hero/bodyModel';

const DEG = THREE.MathUtils.RAD2DEG;
const RAD = THREE.MathUtils.DEG2RAD;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const G = 9.81;

/** The hero's mass, in kilograms. A guess: nothing in the game weighs him. */
export const BODY_MASS = 70;

/** Each part's share of the body's mass (de Leva 1996, rounded; the trunk in three). They add up to 1. */
export const MASS_SHARE = {
  head: 0.081,
  chest: 0.216,
  belly: 0.139,
  pelvis: 0.142,
  upperArm: 0.028,
  foreArm: 0.016,
  hand: 0.006,
  thigh: 0.1,
  shin: 0.0465,
  foot: 0.0145,
} as const;

/** The most turning force each joint holds still, in newton metres. */
export const STRENGTH = { neck: 40, back: 240, shoulder: 80, elbow: 70, wrist: 20, hip: 220, knee: 220, ankle: 140 } as const;

/**
 * Each way a joint turns, in degrees: the least it goes, the band in which it is at ease, and the most it goes.
 * Inside the band the joint is somewhere a person holds it with no strain of its own (sitting counts: a hip or a
 * knee at a right angle is at ease), and costs nothing; from the band to either end its stress goes from 0 to 1.
 * What makes a bent knee hard standing is the turning force on it, which is counted apart. The ends are round
 * numbers from anatomy. (The bands were first those of standing at work, after RULA and REBA: a squat then read
 * 87% and sitting 65%, and a cap of 40% forbade both.)
 */
export const AXES = {
  /** (The nod down was -50: Mixamo's heavy lift looks down at -56.) */
  headNod: [-60, -5, 15, 45],
  headTilt: [-35, -5, 5, 35],
  headTurn: [-70, -20, 20, 70],
  /** The back by itself; the rest of a lean is the pelvis turning on the hips. */
  /**
   * Set from people (docs/mixamo-keys.md): Mixamo's heavy lift rounds the back to 86° and Push to 60; the bend was
   * capped at 50, the side bend at 30 (a person's is about 35-40).
   */
  spineBend: [-20, -3, 20, 90],
  spineSide: [-40, -4, 4, 40],
  spineTwist: [-40, -8, 8, 40],
  /** The upper arm away from hanging. It goes all the way up: its most is set past that, so overhead is hard and not refused. */
  shoulderLift: [0, 0, 45, 300],
  /** The upper arm behind the body (less far when raised) and across it (less far behind the body). */
  shoulderBack: [0, 0, 15, 50],
  shoulderAcross: [0, 0, 12, 45],
  /**
   * The whole arm turned about its own length: how far the elbow points from where it points by itself (behind and
   * a little out with the arm hanging, down and out with it forward). Toward out and up is the easy way; the other
   * way the elbow goes behind the back.
   */
  shoulderTurn: [-70, -10, 25, 90],
  /** The shoulder itself brought forward toward what the hand reaches for, in centimetres: the last of a long reach. */
  shoulderReach: [0, 0, 2, 6],
  elbowBend: [0, 0, 110, 180 - BODY_LIMITS.foldDeg],
  /** (Was BODY_LIMITS.wristDeg, 72: a palm pushed flat on a wall bends it to 85, Mixamo's Push.) */
  wristBend: [0, 0, 15, 85],
  /**
   * The forearm rolled about its own line, from where it lies standing. Measured on the hero with the hand held
   * out ahead: palm up is -117°, thumb up -33°, palm down +62°. It goes a little past palm up and a little past
   * palm down; palm out (+158°) it does not do.
   */
  forearmRoll: [-135, -80, 25, 80],
  /**
   * The thigh forward of the pelvis. The hamstrings stop it at `hipForwardStraight` with the knee straight. Behind
   * the pelvis it goes to 35° (it was 20; the clinical norm is about 30, and Mixamo's run reaches 32 at push-off).
   */
  hipForward: [-35, -5, 95, 125],
  hipOut: [-25, -4, 14, 45],
  /** The whole leg turned out about its own length, at the hip. (Turned in: -25, now -35, a person's 35-45.) */
  hipTurn: [-35, -6, 14, 50],
  kneeBend: [0, 0, 110, 180 - BODY_LIMITS.foldDeg],
  /**
   * The foot turned out from where the knee points: the little a knee and ankle twist. A bent knee twists further
   * (to 40° at a right angle: people in Mixamo's lifts reach 36); a straight one hardly (see `flexed`).
   */
  kneeTwist: [-20, -6, 8, 20],
  /** The shin over the foot (what stops a squat with the heels down), and the foot pointed. */
  ankleUp: [-45, -10, 15, 30],
  /** The heel raised off the ground, the foot turning on the joint of the toes. */
  heelUp: [0, 0, 20, 65],
} as const;
type Axis = readonly [number, number, number, number];

/**
 * The ranges the lab's search may choose from, narrower than what a person can do (`AXES`). `AXES` was widened to what
 * Mixamo's people do (docs/mixamo-keys.md), which is right for judging a recording; but given that room, the search
 * chose it: sitting down went from 122% to 286% (an arm back over his head as he rocks back) and the log lift off
 * balance (a deeper stoop). So the search, and every move made by it, keeps the ranges it was made under, and
 * recordings, and moves bent from them, are judged against a person's (`PoseRig.ranges`).
 */
export const SEARCH_AXES: Record<keyof typeof AXES, Axis> = {
  ...AXES,
  headNod: [-50, -5, 15, 45],
  spineBend: [-20, -3, 20, 50],
  spineSide: [-30, -4, 4, 30],
  shoulderTurn: [-35, -10, 25, 90],
  wristBend: [0, 0, 15, BODY_LIMITS.wristDeg],
  hipForward: [-20, -5, 95, 125],
  hipTurn: [-25, -6, 14, 50],
  heelUp: [0, 0, 20, 60],
};

/** How far the back takes its share of a lean, either way, in degrees: how a lean is split, not a limit. */
const BACK_SHARE = [-20, 50] as const;

export const RANGE = { shoulderBackRaised: 15, shoulderAcrossBehind: 10, hipForwardStraight: 90 } as const;

/** How far from at ease a turn is: 0 in the band, 1 at the end of the range, more past it. */
/**
 * A range that widens as the joint beside it bends: its two ends moved out by `more` (degrees: [least, most]) at
 * `t` = 1. Real ranges do this: a hip flexed opens and turns further, a bent knee twists further, a bent knee lets the
 * shin come further over the foot. Set from Mixamo's people on his body (docs/mixamo-keys.md).
 */
function flexed([least, easeLow, easeHigh, most]: Axis, t: number, [moreLeast, moreMost]: [number, number]): Axis {
  const k = clamp(t, 0, 1);
  return [least - moreLeast * k, easeLow, easeHigh, most + moreMost * k] as const;
}

function away(value: number, [least, easeLow, easeHigh, most]: Axis, mostNow = most): number {
  const high = Math.min(easeHigh, mostNow * 0.75);
  if (value > high) return (value - high) / (mostNow - high);
  if (value < easeLow && easeLow > least) return (easeLow - value) / (easeLow - least);
  return 0;
}

/** The fingers, from the thumb. */
const FINGER_NAMES = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const;
/** How a hand lies when it holds nothing: a little curled. And the most each joint curls. */
export const FINGERS_AT_REST = [0.1, 0.15, 0.15, 0.25, 0.35, 0.25, 0.28, 0.38, 0.27, 0.32, 0.42, 0.3, 0.36, 0.45, 0.32];
/** A finger kept out of the way of a thing taken in the fingertips: curled in, not clenched. */
const FINGERS_TUCKED = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.95, 1.05, 0.7, 1.0, 1.1, 0.75];
const THUMB_ROUND_AT_REST = 0.15;
const THUMB_ROUND_MOST = 1.3;
const FINGERS_MOST = [0.7, 0.8, 0.9, 1.4, 1.6, 1.1, 1.4, 1.6, 1.1, 1.4, 1.6, 1.1, 1.4, 1.6, 1.1];

/** Which way each elbow points by itself, from the chest: behind, below and a little out. */
const ELBOW_WAY = [new THREE.Vector3(0.5, -0.6, -1), new THREE.Vector3(-0.5, -0.6, -1)] as const;

/** A seat's front edge, behind his heels, and how far under the hip bone the skin he sits on is, in metres. */
/** How far a hand laid on his own body may be into the shape of the part it rests on, in metres (see `Pose.rests`). */
const REST_GIVE = 0.02;
export const SEAT_FRONT = -0.1;
export const SEAT_UNDER = 0.09;

/** Of a lean, how much the back takes (the pelvis takes the rest), forward and to the side. */
const SPINE_SHARE = 0.45;
const SPINE_SIDE_SHARE = 0.75;

type V3 = THREE.Vector3;
/** Left, then right. */
type Pair<T> = [T, T];
const SIDES = ['Left', 'Right'] as const;
/** Which way is out from the body on each side, along x. */
const OUT = [1, -1] as const;

export interface Pose {
  /** Where the hip bone is. */
  hips: V3;
  /** The trunk leaning forward, to his left, and turned to his left, in radians. */
  lean: number;
  side: number;
  twist: number;
  /** The back rounded forward by itself, the pelvis staying as it is, in radians (negative: arched). */
  curl: number;
  /** The head forward, to his left, and turned to his left. */
  nod: number;
  tilt: number;
  turn: number;
  /** Each wrist: from the chest (it goes with the body), and in the world (it stays where it is). */
  hand: Pair<V3>;
  handWorld: Pair<V3>;
  /** Which of the two the hands keep to. */
  pinned: boolean;
  /** A hand nobody has placed hangs from its shoulder by its own weight, however the trunk leans. */
  hang: Pair<boolean>;
  /** Which way each elbow points, from the chest. */
  elbow: Pair<V3>;
  /** Each ankle, and which way each knee points. */
  foot: Pair<V3>;
  knee: Pair<V3>;
  /** Each foot turned on the ground, to his left, in radians. */
  footTurn: Pair<number>;
  /** Each heel raised off the ground, in radians: the foot stands on its toes. */
  heel: Pair<number>;
  /** Which way each hand points, from its forearm. */
  palm: Pair<V3>;
  /**
   * A hand aimed at a grip: its palm (the middle of it, on its skin) is put at `palmAt`, facing `palmN`, the
   * fingers pointing along `palmF`, all in the world, and the arm and forearm do what that takes. A hand not
   * aimed goes where its wrist is sent and its palm follows the forearm; these three are then where its palm is.
   */
  aim: Pair<boolean>;
  /** How far each joint of each finger is curled, in radians: thumb, index, middle, ring, little, three joints each. */
  fingers: Pair<number[]>;
  /** Each thumb brought round in front of the palm to face the fingers, in radians. */
  thumbRound: Pair<number>;
  palmAt: Pair<V3>;
  palmF: Pair<V3>;
  palmN: Pair<V3>;
  /** What is carried, in kilograms, and in which hands. */
  load: number;
  loadIn: 'both' | 'left' | 'right';
  /**
   * In motion only (a stride): the pelvis turned to his left about the upright, in radians, the trunk turning with
   * it unless `twist` takes it back; and a lifted foot's pitch, in radians (toes down positive, as a heel raised),
   * so that it can strike with the heel and leave from the toes. A foot with a pitch is in the air.
   */
  yaw?: number;
  pitch?: Pair<number | null>;
  /**
   * A hand laid on a part of his own body (a hand on its knee) rests on it: that hand may be this far into those
   * parts' shapes, which are only ovals round the skin, and clothes and flesh give. The names are the bones whose
   * slices it rests on. Every other limb is kept out as before.
   */
  rests?: Pair<string[] | null>;
  /**
   * Each collarbone turned from where it stands, as an axis times its angle in radians, in its parent's frame: a
   * shoulder lifted, dropped or brought forward. Read from a recording (`readPose`); a pose without it has the
   * collarbones as they stand.
   */
  collar?: Pair<V3>;
  /** The back bent to his left by itself, the pelvis staying as it is, in radians (as `curl` is forward). */
  sideCurl?: number;
}

export interface JointReading {
  name: string;
  at: V3;
  /** Turning force asked of it, in newton metres, and that over its strength. */
  torque: number;
  effort: number;
  /** How far it is from at ease toward the end of its range: 0 at ease, 1 at the end. */
  used: number;
  /** The larger of effort and `used`, 0 to 1 (and past 1 when a rule is broken). */
  stress: number;
  /** What the range number is of. */
  note: string;
}

export interface Broken {
  rule: 'range' | 'fold' | 'reach' | 'inside' | 'ground' | 'balance' | 'strength' | 'stress';
  text: string;
  /** How far past, as a share: what a search has to bring to nothing. */
  excess: number;
}

export interface Reading {
  joints: JointReading[];
  broken: Broken[];
  /** The centre of mass, with what is carried. */
  com: V3;
  /** What stands on the ground, as a ring of points (x, z). */
  support: THREE.Vector2[];
  /** How far inside that ring the centre of mass is, in metres; negative is outside. */
  margin: number;
  /** A hand or a knee is on the ground: the turning forces of the legs and back are then too high. */
  propped: boolean;
}

export const badness = (r: Reading) => r.broken.reduce((sum, b) => sum + b.excess, 0);

export function clonePose(p: Pose): Pose {
  const two = (v: Pair<V3>): Pair<V3> => [v[0].clone(), v[1].clone()];
  return { ...p, hips: p.hips.clone(), hand: two(p.hand), handWorld: two(p.handWorld), elbow: two(p.elbow), foot: two(p.foot), knee: two(p.knee), footTurn: [p.footTurn[0], p.footTurn[1]], heel: [p.heel[0], p.heel[1]], palm: two(p.palm), aim: [p.aim[0], p.aim[1]], fingers: [[...p.fingers[0]], [...p.fingers[1]]], thumbRound: [p.thumbRound[0], p.thumbRound[1]], palmAt: two(p.palmAt), palmF: two(p.palmF), palmN: two(p.palmN), hang: [p.hang[0], p.hang[1]], pitch: p.pitch ? [p.pitch[0], p.pitch[1]] : undefined, rests: p.rests ? [p.rests[0], p.rests[1]] : undefined, collar: p.collar ? two(p.collar) : undefined };
}

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const two = (x: Pair<V3>, y: Pair<V3>): Pair<V3> => [x[0].clone().lerp(y[0], t), x[1].clone().lerp(y[1], t)];
  return {
    hips: a.hips.clone().lerp(b.hips, t),
    lean: lerp(a.lean, b.lean, t),
    side: lerp(a.side, b.side, t),
    twist: lerp(a.twist, b.twist, t),
    curl: lerp(a.curl, b.curl, t),
    nod: lerp(a.nod, b.nod, t),
    tilt: lerp(a.tilt, b.tilt, t),
    turn: lerp(a.turn, b.turn, t),
    hand: two(a.hand, b.hand),
    handWorld: two(a.handWorld, b.handWorld),
    pinned: b.pinned,
    hang: [b.hang[0], b.hang[1]],
    elbow: two(a.elbow, b.elbow),
    foot: two(a.foot, b.foot),
    knee: two(a.knee, b.knee),
    footTurn: [lerp(a.footTurn[0], b.footTurn[0], t), lerp(a.footTurn[1], b.footTurn[1], t)],
    heel: [lerp(a.heel[0], b.heel[0], t), lerp(a.heel[1], b.heel[1], t)],
    palm: [a.palm[0].clone().lerp(b.palm[0], t).normalize(), a.palm[1].clone().lerp(b.palm[1], t).normalize()],
    // Between a hand that is aimed and one that is not, it is aimed: from where the one palm was to where the other is.
    aim: [a.aim[0] || b.aim[0], a.aim[1] || b.aim[1]],
    thumbRound: [lerp(a.thumbRound[0], b.thumbRound[0], t), lerp(a.thumbRound[1], b.thumbRound[1], t)],
    fingers: [a.fingers[0].map((x, i) => lerp(x, b.fingers[0][i], t)), a.fingers[1].map((x, i) => lerp(x, b.fingers[1][i], t))],
    palmAt: two(a.palmAt, b.palmAt),
    palmF: [a.palmF[0].clone().lerp(b.palmF[0], t).normalize(), a.palmF[1].clone().lerp(b.palmF[1], t).normalize()],
    palmN: [a.palmN[0].clone().lerp(b.palmN[0], t).normalize(), a.palmN[1].clone().lerp(b.palmN[1], t).normalize()],
    load: lerp(a.load, b.load, t),
    loadIn: b.loadIn,
    yaw: a.yaw === undefined && b.yaw === undefined ? undefined : lerp(a.yaw ?? 0, b.yaw ?? 0, t),
    rests: b.rests ?? a.rests,
    sideCurl: a.sideCurl === undefined && b.sideCurl === undefined ? undefined : lerp(a.sideCurl ?? 0, b.sideCurl ?? 0, t),
    collar: a.collar || b.collar ? two(a.collar ?? [new THREE.Vector3(), new THREE.Vector3()], b.collar ?? [new THREE.Vector3(), new THREE.Vector3()]) : undefined,
    pitch: a.pitch || b.pitch ? ([0, 1].map((k) => (a.pitch?.[k] == null && b.pitch?.[k] == null ? null : lerp(a.pitch?.[k] ?? 0, b.pitch?.[k] ?? 0, t))) as Pair<number | null>) : undefined,
  };
}

/**
 * Which way a knee points, from the way it was asked to point along the ground: with the leg under him that is the
 * same thing, and with the leg laid out ahead of him the knee points up.
 */
const kneeWay = (along: V3) => along.clone().normalize().add(new THREE.Vector3(0, 0.6, 0));

/** A bone's own slice of the body, as its skin has it: an oval tube along the bone. */
interface Volume {
  name: string;
  bone: THREE.Object3D;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  y0: number;
  y1: number;
}

interface LimbChain {
  a: THREE.Object3D;
  b: THREE.Object3D;
  c: THREE.Object3D;
  l1: number;
  l2: number;
  /** World turns of the two bones standing in the bind pose, and the frames they had there. */
  wa: THREE.Quaternion;
  wb: THREE.Quaternion;
  fa: THREE.Quaternion;
  fb: THREE.Quaternion;
  /** After the last solve: the world turn of the second bone, and the way the joint between them points. */
  nowB: THREE.Quaternion;
  way: V3;

  /** And the world turn of the first bone, and the line of the second. */
  nowA: THREE.Quaternion;
  axisB: V3;
}

const _m = new THREE.Matrix4();
/** The turn of a frame whose first axis is `u` and second `n` (at right angles to it). */
function frame(u: V3, n: V3): THREE.Quaternion {
  const z = new THREE.Vector3().crossVectors(u, n);
  return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(u, n, z));
}

const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)))];

/** The ring round a set of points on the ground, anticlockwise. */
function ringOf(points: THREE.Vector2[]): THREE.Vector2[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: THREE.Vector2[]) => {
    const out: THREE.Vector2[] = [];
    for (const q of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}

/** How far inside a ring a point is; negative is outside. */
function insideRing(ring: THREE.Vector2[], q: THREE.Vector2): number {
  if (ring.length === 0) return -1;
  if (ring.length < 3) {
    const a = ring[0];
    const b = ring[ring.length - 1];
    const ab = b.clone().sub(a);
    const t = ab.lengthSq() > 0 ? clamp(q.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1) : 0;
    return -a.clone().addScaledVector(ab, t).distanceTo(q);
  }
  let least = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const len = a.distanceTo(b);
    if (len < 1e-6) continue;
    least = Math.min(least, ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / len);
  }
  return least;
}

export class PoseRig {
  readonly mesh: THREE.SkinnedMesh;
  private readonly bones = new Map<string, THREE.Object3D>();
  private readonly bind: Array<{ bone: THREE.Object3D; p: V3; q: THREE.Quaternion }> = [];
  /** Each thigh's turn from the pelvis in the bind pose, and its line there in the pelvis's frame (for the hip's turn). */
  /**
   * Which ranges the rules judge by: 'search' (SEARCH_AXES, the default: the lab's search and the moves it makes) or
   * 'person' (AXES: a recording, and a move bent from one).
   */
  ranges: 'search' | 'person' = 'search';
  private readonly thighBind: Array<{ rel: THREE.Quaternion; line: V3 }> = [];
  /** The pelvis's turn in the world in the bind pose: the frame (x his left, y up, z ahead) the hip's angles are read in. */
  private pelvisBind = new THREE.Quaternion();
  private readonly arms: Pair<LimbChain>;
  private readonly legs: Pair<LimbChain>;
  readonly footFlat: Pair<THREE.Quaternion>;
  /** Standing: the turn of each toe bone in the world, and the joint of the toes from the ankle. */
  private readonly toeFlat: Pair<THREE.Quaternion>;
  readonly toeFrom: Pair<V3>;
  /** A seat behind him, as the height of its top in metres, or none. Its front edge is at SEAT_FRONT. */
  seat: number | null = null;
  private readonly volumes: Volume[] = [];
  /** Each sole, from its ankle: x0, x1, z0, z1. */
  readonly sole: Pair<[number, number, number, number]>;
  /** How high an ankle is with the foot on the ground, and the angle between shin and foot standing. */
  readonly ankleUp: number;
  private readonly ankleRest: Pair<number>;
  /** Standing: which way each foot points on the ground (as an angle to his left), and each hand from its forearm. */
  readonly footWay: Pair<number>;
  private readonly palmRest: Pair<V3>;
  private readonly handRest: Pair<THREE.Quaternion>;
  /**
   * The palm, in the hand bone's own frame: the middle of it on its skin, the frame of fingers-and-facing, and that
   * frame turned back (to make a hand's turn from where its palm is asked to face).
   */
  private readonly palmIn: Pair<{ at: V3; f: V3; n: V3; back: THREE.Quaternion }>;
  /** After the last solve: how far each forearm is rolled and each wrist bent, in radians. */
  /** Each finger's three bones, and the line each one curls about, in the bone's own frame. */
  private readonly fingerBones: Pair<Array<Array<{ bone: THREE.Object3D; rest: THREE.Quaternion; axis: V3 }>>>;
  /** The line each thumb comes round the palm about, in its first bone's own frame. */
  private readonly thumbLine: Pair<V3>;
  /** Where thumb and first finger meet in a pinch, from the palm: along the fingers, off the palm, across. */
  readonly pinchIn: Pair<V3>;
  private readonly rolled = [0, 0];
  private readonly bent = [0, 0];
  /** Standing: each wrist from its shoulder. */
  private hangs: Pair<V3> = [new THREE.Vector3(), new THREE.Vector3()];
  /** How far each planted foot or held hand is from where it was put, after the last solve. */
  private readonly miss = { hand: [0, 0], foot: [0, 0] };
  /** After the last solve: a foot on the ground with its leg laid out rests on its heel, toes up, and is not flat. */
  private readonly onHeel = [false, false];
  /** After the last solve: how far each shoulder came forward to lengthen a reach, in metres. */
  private readonly reached = [0, 0];
  private last: Pose;
  /**
   * Measuring for a search, a rule counts as broken a hair before its limit; measuring a pose that was taken, a hair
   * after. So a pose the search stopped at is never read back as broken by the last digit of a number.
   */
  private hair = 0.002;
  /** The most stress any joint may be under, as a rule of its own: 1 leaves it to the ranges and strengths. */
  cap = 1;
  /**
   * The things in his hands or under them, each as how far a place is from its surface (negative inside): no part of
   * an arm may go into one, only the fingers closing on it (16 December 2026: a forearm went 10 cm into the log as he
   * lifted it, and nothing measured it). Set by whoever poses him with a thing (poseLab.ts).
   */
  things: Array<{ name: string; away: (at: V3) => number }> = [];
  readonly standing: Pose;

  constructor(readonly root: THREE.Object3D) {
    let found: THREE.SkinnedMesh | null = null;
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.bones.set(o.name.replace(/^mixamorig:?/, ''), o);
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh && !found) found = m;
    });
    if (!found) throw new Error('pose rig: no skinned mesh');
    this.mesh = found;
    const mesh = this.mesh;
    root.updateMatrixWorld(true);

    // The skin, standing: its lowest point is the ground, and each vertex goes with the bone that pulls it most.
    const pos = mesh.geometry.attributes.position;
    const si = mesh.geometry.attributes.skinIndex;
    const sw = mesh.geometry.attributes.skinWeight;
    const names = mesh.skeleton.bones.map((b) => b.name.replace(/^mixamorig:?/, ''));
    const world: V3[] = [];
    const owner: string[] = [];
    let low = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, i);
      mesh.applyBoneTransform(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      world.push(v);
      low = Math.min(low, v.y);
      let best = 0;
      let most = -1;
      for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > most) [most, best] = [sw.getComponent(i, k), si.getComponent(i, k)];
      owner.push(names[best] ?? '');
    }
    root.position.y -= low;
    for (const v of world) v.y -= low;
    root.updateMatrixWorld(true);
    for (const bone of this.bones.values()) this.bind.push({ bone, p: bone.position.clone(), q: bone.quaternion.clone() });
    {
      const pelvisBack = this.bones.get('Hips')!.getWorldQuaternion(new THREE.Quaternion()).invert();
      this.pelvisBind.copy(pelvisBack).invert();
      for (const s of SIDES) {
        const thigh = this.bones.get(`${s}UpLeg`)!;
        const line = this.at(`${s}Leg`).sub(this.at(`${s}UpLeg`)).normalize().applyQuaternion(pelvisBack);
        this.thighBind.push({ rel: pelvisBack.clone().multiply(thigh.getWorldQuaternion(new THREE.Quaternion())), line });
      }
    }

    // What a limb may not enter: the trunk, the head and the legs. Each is the slice of skin along one bone, as an
    // oval tube; the trunk's slices take all the trunk's skin at that height, whichever bone moves it.
    const TRUNK = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'LeftShoulder', 'RightShoulder'];
    const slices: Array<[string, string[], string | null, number]> = [
      ['Hips', [...TRUNK, 'LeftUpLeg', 'RightUpLeg'], 'Spine', -0.1],
      ['Spine', TRUNK, 'Spine1', 0],
      ['Spine1', TRUNK, 'Spine2', 0],
      ['Spine2', TRUNK, 'Neck', 0],
      ['Neck', ['Neck', 'Head'], 'Head', 0],
      ['Head', ['Head'], 'HeadTop_End', 0],
      ['LeftUpLeg', ['LeftUpLeg'], 'LeftLeg', 0.05],
      ['RightUpLeg', ['RightUpLeg'], 'RightLeg', 0.05],
      ['LeftLeg', ['LeftLeg'], 'LeftFoot', 0],
      ['RightLeg', ['RightLeg'], 'RightFoot', 0],
      ['LeftFoot', ['LeftFoot', 'LeftToeBase'], 'LeftToeBase', -0.04],
      ['RightFoot', ['RightFoot', 'RightToeBase'], 'RightToeBase', -0.04],
    ];
    for (const [name, owners, next, from] of slices) {
      const bone = this.bones.get(name);
      const child = next && this.bones.get(next);
      if (!bone || !child) continue;
      // (A foot's slice runs on past the joint of the toes, to their tips.)
      const to = bone.worldToLocal(child.getWorldPosition(new THREE.Vector3())).y + (/Foot$/.test(name) ? 0.07 : 0);
      const xs: number[] = [];
      const zs: number[] = [];
      world.forEach((v, i) => {
        if (!owners.includes(owner[i])) return;
        const l = bone.worldToLocal(v.clone());
        if (l.y < from || l.y > to) return;
        xs.push(l.x);
        zs.push(l.z);
      });
      if (xs.length < 12) continue;
      xs.sort((a, b) => a - b);
      zs.sort((a, b) => a - b);
      const [x0, x1, z0, z1] = [pct(xs, 0.03), pct(xs, 0.97), pct(zs, 0.03), pct(zs, 0.97)];
      this.volumes.push({ name, bone, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, rx: (x1 - x0) / 2, rz: (z1 - z0) / 2, y0: from, y1: to });
    }

    const chain = (a: string, b: string, c: string, pokes: V3): LimbChain => {
      const [ba, bb, bc] = [a, b, c].map((n) => this.bones.get(n)!);
      const [pa, pb, pc] = [ba, bb, bc].map((o) => o.getWorldPosition(new THREE.Vector3()));
      const u1 = pb.clone().sub(pa).normalize();
      const u2 = pc.clone().sub(pb).normalize();
      return {
        a: ba,
        b: bb,
        c: bc,
        l1: pa.distanceTo(pb),
        l2: pb.distanceTo(pc),
        wa: ba.getWorldQuaternion(new THREE.Quaternion()),
        wb: bb.getWorldQuaternion(new THREE.Quaternion()),
        fa: frame(u1, new THREE.Vector3().crossVectors(u1, pokes).normalize()),
        fb: frame(u2, new THREE.Vector3().crossVectors(u2, pokes).normalize()),
        nowB: new THREE.Quaternion(),
        way: pokes.clone(),
        nowA: new THREE.Quaternion(),
        axisB: u2.clone(),
      };
    };
    // Standing, an elbow points behind him and a knee ahead: that is the way each folds.
    this.arms = SIDES.map((s) => chain(`${s}Arm`, `${s}ForeArm`, `${s}Hand`, new THREE.Vector3(0, 0, -1))) as Pair<LimbChain>;
    this.legs = SIDES.map((s) => chain(`${s}UpLeg`, `${s}Leg`, `${s}Foot`, new THREE.Vector3(0, 0, 1))) as Pair<LimbChain>;
    this.footFlat = SIDES.map((s) => this.bones.get(`${s}Foot`)!.getWorldQuaternion(new THREE.Quaternion())) as Pair<THREE.Quaternion>;

    const ankles = SIDES.map((s) => this.at(`${s}Foot`));
    this.toeFlat = SIDES.map((s) => this.bones.get(`${s}ToeBase`)!.getWorldQuaternion(new THREE.Quaternion())) as Pair<THREE.Quaternion>;
    this.toeFrom = SIDES.map((s, k) => this.at(`${s}ToeBase`).sub(ankles[k])) as Pair<V3>;
    this.ankleUp = (ankles[0].y + ankles[1].y) / 2;
    this.sole = SIDES.map((s, k) => {
      const box: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity];
      world.forEach((v, i) => {
        if (owner[i] !== `${s}Foot` && owner[i] !== `${s}ToeBase`) return;
        if (v.y > 0.03) return;
        box[0] = Math.min(box[0], v.x - ankles[k].x);
        box[1] = Math.max(box[1], v.x - ankles[k].x);
        box[2] = Math.min(box[2], v.z - ankles[k].z);
        box[3] = Math.max(box[3], v.z - ankles[k].z);
      });
      return Number.isFinite(box[0]) ? box : [-0.04, 0.04, -0.06, 0.16];
    }) as Pair<[number, number, number, number]>;
    this.ankleRest = SIDES.map((s) => this.shinToFoot(s)) as Pair<number>;
    this.footWay = SIDES.map((s, k) => {
      const toes = this.at(`${s}ToeBase`).sub(ankles[k]);
      return Math.atan2(toes.x, toes.z);
    }) as Pair<number>;
    this.palmRest = SIDES.map((s) => {
      const forearm = this.bones.get(`${s}ForeArm`)!.getWorldQuaternion(new THREE.Quaternion());
      return this.at(`${s}HandMiddle1`).sub(this.at(`${s}Hand`)).normalize().applyQuaternion(forearm.invert());
    }) as Pair<V3>;
    this.handRest = SIDES.map((s) => this.bones.get(`${s}Hand`)!.quaternion.clone()) as Pair<THREE.Quaternion>;
    this.palmIn = SIDES.map((s, k) => {
      const hand = this.bones.get(`${s}Hand`)!;
      const turn = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
      const wrist = this.at(`${s}Hand`);
      const f = this.at(`${s}HandMiddle1`).sub(wrist).normalize();
      // The palm faces across the fingers and the line of the knuckles; of the two ways, the one toward the body
      // and the ground, standing with the arms a little out.
      const n = new THREE.Vector3().crossVectors(f, this.at(`${s}HandIndex1`).sub(this.at(`${s}HandPinky1`))).normalize();
      if (n.dot(new THREE.Vector3(-OUT[k], -1, 0)) < 0) n.negate();
      const middle = wrist.clone().lerp(this.at(`${s}HandMiddle1`), 0.8).addScaledVector(n, 0.02);
      const [fIn, nIn] = [f.applyQuaternion(turn), n.applyQuaternion(turn)];
      return { at: middle.sub(wrist).applyQuaternion(turn), f: fIn, n: nIn, back: frame(fIn, nIn).invert() };
    }) as Pair<{ at: V3; f: V3; n: V3; back: THREE.Quaternion }>;

    // The fingers: each joint curls about the line across its finger and the palm's facing, toward the palm; the
    // thumb's about a line that brings it across the palm toward the other fingers.
    this.fingerBones = SIDES.map((s, k) => {
      const hand = this.bones.get(`${s}Hand`)!;
      const handTurn = hand.getWorldQuaternion(new THREE.Quaternion());
      const facing = this.palmIn[k].n.clone().applyQuaternion(handTurn);
      const toLittle = this.at(`${s}HandPinky1`).sub(this.at(`${s}HandIndex1`)).normalize();
      return FINGER_NAMES.map((name) => {
        const three = [1, 2, 3].map((i) => this.bones.get(`${s}Hand${name}${i}`)!);
        const along = this.at(`${s}Hand${name}3`).sub(this.at(`${s}Hand${name}1`)).normalize();
        const toward = name === 'Thumb' ? facing.clone().multiplyScalar(0.6).addScaledVector(toLittle, 0.8).normalize() : facing;
        const line = new THREE.Vector3().crossVectors(along, toward).normalize();
        // Of the two ways round that line, the one that takes the fingertip toward the palm.
        const tip = () => new THREE.Vector3().setFromMatrixPosition(three[2].matrixWorld);
        const made = three.map((bone) => ({ bone, rest: bone.quaternion.clone(), axis: line.clone().applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert()) }));
        const before = tip();
        made[0].bone.quaternion.copy(made[0].rest).multiply(new THREE.Quaternion().setFromAxisAngle(made[0].axis, 0.3));
        made[0].bone.updateMatrixWorld(true);
        const wrongWay = tip().sub(before).dot(toward) < 0;
        made[0].bone.quaternion.copy(made[0].rest);
        made[0].bone.updateMatrixWorld(true);
        if (wrongWay) for (const joint of made) joint.axis.negate();
        return made;
      });
    }) as Pair<Array<Array<{ bone: THREE.Object3D; rest: THREE.Quaternion; axis: V3 }>>>;

    // The thumb comes round in front of the palm about the line the fingers point along, the way that takes its tip
    // toward where the palm faces.
    this.thumbLine = SIDES.map((s, k) => {
      const first = this.fingerBones[k][0][0];
      const hand = this.bones.get(`${s}Hand`)!.getWorldQuaternion(new THREE.Quaternion());
      const along = this.palmIn[k].f.clone().applyQuaternion(hand);
      const facing = this.palmIn[k].n.clone().applyQuaternion(hand);
      const line = along.applyQuaternion(first.bone.getWorldQuaternion(new THREE.Quaternion()).invert());
      const tip = () => new THREE.Vector3().setFromMatrixPosition(this.fingerBones[k][0][2].bone.matrixWorld);
      const before = tip();
      first.bone.quaternion.copy(first.rest).multiply(new THREE.Quaternion().setFromAxisAngle(line, 0.3));
      first.bone.updateMatrixWorld(true);
      if (tip().sub(before).dot(facing) < 0) line.negate();
      first.bone.quaternion.copy(first.rest);
      first.bone.updateMatrixWorld(true);
      return line;
    }) as Pair<V3>;

    // Where the tips of the thumb and the first finger meet when they pinch, from the middle of the palm: along
    // the fingers, off the palm the way it faces, and across. Found by pinching, on this hand.
    this.pinchIn = SIDES.map((s, k) => {
      const pinched = [...FINGERS_AT_REST];
      [pinched[0], pinched[1], pinched[2], pinched[3], pinched[4], pinched[5]] = [0.35, 0.3, 0.25, 0.95, 0.75, 0.35];
      this.curlFingers(k, pinched, 0.9);
      this.bones.get(`${s}Hand`)!.updateMatrixWorld(true);
      const tip = (name: string) => {
        const [two, three] = [this.at(`${s}Hand${name}2`), this.at(`${s}Hand${name}3`)];
        return three.clone().add(three.clone().sub(two).normalize().multiplyScalar(0.028));
      };
      const palm = this.palm(k);
      const from = tip('Thumb').add(tip('Index')).multiplyScalar(0.5).sub(palm.at);
      const here = new THREE.Vector3(from.dot(palm.fingers), from.dot(palm.facing), from.dot(new THREE.Vector3().crossVectors(palm.fingers, palm.facing)));
      this.curlFingers(k, new Array<number>(15).fill(0), 0);
      this.bones.get(`${s}Hand`)!.updateMatrixWorld(true);
      return here;
    }) as Pair<V3>;

    this.standing = this.makeStanding();
    this.hangs = SIDES.map((s, k) => this.standing.handWorld[k].clone().sub(this.at(`${s}Arm`))) as Pair<V3>;
    this.last = clonePose(this.standing);
    this.solve(this.standing);
    this.settle(this.standing);
    this.last = clonePose(this.standing);
  }

  /**
   * For a body whose bones were set by hand (a move given as the bones' turns, poseLab bakeFrom): the way each knee
   * and elbow points, from where the joint is, which a solve writes down and nothing else does. Measured
   * against the way left from the last solve, a foot was read as turned 35° out from its knee.
   */
  wayFromBones(): void {
    for (const limb of [...this.legs, ...this.arms]) {
      // Where the joint is, away from the straight line between the ends of the limb: exact while it bends at all.
      const [a, b, c] = [limb.a, limb.b, limb.c].map((o) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld));
      const line = c.clone().sub(a).normalize();
      const out = b.clone().sub(a);
      out.addScaledVector(line, -out.dot(line));
      // (Straight, it has no way of its own: the last one is kept.)
      if (out.length() > 0.004) limb.way.copy(out.normalize());
    }
    // And each wrist's bend and the forearm's roll, as a solve writes them down for a hand it aims: from where the
    // hand would lie on a forearm with no roll of its own to where it is. (Not done, a recording's wrists read 0.)
    this.arms.forEach((limb, k) => {
      const [sh, el, wr] = [limb.a, limb.b, limb.c].map((o) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld));
      const dir = wr.clone().sub(sh).normalize();
      const side = limb.way.clone().addScaledVector(dir, -limb.way.dot(dir));
      if (side.lengthSq() < 1e-8) return;
      const n = new THREE.Vector3().crossVectors(dir, side.normalize()).normalize();
      const u2 = wr.clone().sub(el).normalize();
      const forearm = frame(u2, n).multiply(limb.fb.clone().invert()).multiply(limb.wb);
      limb.nowB.copy(forearm);
      limb.axisB.copy(u2);
      const hand = limb.c.getWorldQuaternion(new THREE.Quaternion());
      const turn = hand.multiply(forearm.multiply(this.handRest[k]).invert());
      const along = turn.x * u2.x + turn.y * u2.y + turn.z * u2.z;
      const sign = turn.w < 0 ? -1 : 1;
      const roll = 2 * Math.atan2(along * sign, turn.w * sign);
      this.rolled[k] = roll;
      this.bent[k] = 2 * Math.acos(Math.min(1, Math.abs(turn.multiply(new THREE.Quaternion().setFromAxisAngle(u2, roll).invert()).w)));
    });
  }

  bone(name: string): THREE.Object3D {
    return this.bones.get(name)!;
  }

  /**
   * Put a frame of a recording on the bones: the one way to do it. `frame` (and `next`, blended by `u`) is as a bake
   * keeps it: the hips' place, then each of `names`' turns. Every bone is first put back where it stands, or a bone
   * the recording does not turn, and the shoulders a solve moves toward a far hand (up to 6 cm), stay where the last
   * pose left them: four places set bones by hand, and all four had that leak (a fit gave three answers; the round trip
   * read Lifting's hand 5.7 cm off). Then the ways the joints point and the wrists are read (`wayFromBones`).
   */
  putFrame(names: readonly string[], frame: readonly number[], next: readonly number[] = frame, u = 0): void {
    this.solve(this.standing);
    const hips = this.bones.get('Hips')!;
    hips.position.set(frame[0] + (next[0] - frame[0]) * u, frame[1] + (next[1] - frame[1]) * u, frame[2] + (next[2] - frame[2]) * u);
    const qa = new THREE.Quaternion();
    const qb = new THREE.Quaternion();
    names.forEach((name, k) => {
      const bone = this.bones.get(name.replace(/^mixamorig:?/, ''));
      if (!bone) return;
      qa.fromArray(frame, 3 + k * 4);
      qb.fromArray(next, 3 + k * 4);
      bone.quaternion.copy(qa).slerp(qb, u);
    });
    this.root.updateMatrixWorld(true);
    this.wayFromBones();
  }

  /**
   * The pose the bones are in now, said the lab's way: for a body whose bones were set by hand (a frame of a
   * recording from Mixamo). `solve` of what this returns puts the body back as it was, but for what a pose cannot
   * say (the collarbones, the turn of the hand on a hanging foot, a finger spread or rolled: only its curl is read).
   * `npm run play -- "?pose&body=hero_base" run=scripts/runs/pose-reader.js` measures how near (docs/mixamo-keys.md).
   */
  readPose(): Pose {
    const p = clonePose(this.standing);
    this.root.updateMatrixWorld(true);
    const bindOf = (name: string) => this.bind.find((b) => b.bone === this.bones.get(name))!.q;
    const euler = (q: THREE.Quaternion) => new THREE.Euler().setFromQuaternion(q, 'YXZ');
    // The pelvis: its turn over its bind turn, premultiplied (solve: hips.q = turn * bind).
    const hips = this.bones.get('Hips')!;
    const pel = euler(hips.quaternion.clone().multiply(bindOf('Hips').clone().invert()));
    // The back: each of its three bones turned on its bind turn (solve: bone.q = bind * turn), all three together.
    const back = new THREE.Quaternion();
    for (const name of ['Spine', 'Spine1', 'Spine2']) back.multiply(bindOf(name).clone().invert().multiply(this.bones.get(name)!.quaternion));
    // The lab gives each of the three the same turn: the one that, taken three times, is the whole back's.
    const third = euler(new THREE.Quaternion().slerp(back, 1 / 3));
    const sp = { x: third.x * 3, y: third.y * 3, z: third.z * 3 };
    const head = new THREE.Quaternion();
    for (const name of ['Neck', 'Head']) head.multiply(bindOf(name).clone().invert().multiply(this.bones.get(name)!.quaternion));
    const half = euler(new THREE.Quaternion().slerp(head, 1 / 2));
    const hd = { x: half.x * 2, y: half.y * 2, z: half.z * 2 };
    p.hips = hips.getWorldPosition(new THREE.Vector3());
    p.yaw = pel.y;
    p.twist = sp.y;
    // The pelvis's side bend is its share of `side`; what the back adds beyond its own share is `sideCurl`.
    p.side = -pel.z / (1 - SPINE_SIDE_SHARE);
    p.sideCurl = -sp.z - p.side * SPINE_SIDE_SHARE;
    // pelvis forward = lean - shared, back forward = shared + curl, shared = clamp(lean * SPINE_SHARE).
    let lean = pel.x / (1 - SPINE_SHARE);
    for (let n = 0; n < 4; n++) lean = pel.x + clamp(lean * SPINE_SHARE, BACK_SHARE[0] * RAD, BACK_SHARE[1] * RAD);
    p.lean = lean;
    p.curl = sp.x - clamp(lean * SPINE_SHARE, BACK_SHARE[0] * RAD, BACK_SHARE[1] * RAD);
    p.turn = hd.y;
    p.nod = hd.x;
    p.tilt = -hd.z;
    p.collar = SIDES.map((s) => {
      const d = this.bones.get(`${s}Shoulder`)!.quaternion.clone().multiply(bindOf(`${s}Shoulder`).clone().invert());
      if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
      const angle = 2 * Math.acos(Math.min(1, d.w));
      const sin = Math.sqrt(Math.max(1e-12, 1 - d.w * d.w));
      return new THREE.Vector3(d.x / sin, d.y / sin, d.z / sin).multiplyScalar(angle);
    }) as Pair<V3>;

    this.wayFromBones();
    const chest = this.bones.get('Spine2')!;
    const chestBack = chest.getWorldQuaternion(new THREE.Quaternion()).invert();
    const Y = new THREE.Vector3(0, 1, 0);
    for (let k = 0; k < 2; k++) {
      const s = SIDES[k];
      // The hand, aimed: where its palm is and which way it faces.
      const wrist = this.at(`${s}Hand`);
      p.handWorld[k].copy(wrist);
      p.hand[k].copy(chest.worldToLocal(wrist.clone()));
      p.pinned = true;
      p.hang[k] = false;
      p.aim[k] = true;
      const palm = this.palm(k);
      p.palmAt[k].copy(palm.at);
      p.palmF[k].copy(palm.fingers);
      p.palmN[k].copy(palm.facing);
      p.elbow[k].copy(this.arms[k].way).applyQuaternion(chestBack);
      const read = this.readFingers(k);
      p.fingers[k] = read.curled;
      p.thumbRound[k] = read.round;
      // A hand at his side lies against his own hip and thigh, as a person's does (the 2 cm a hand on its knee has).
      p.rests ??= [null, null];
      p.rests[k] = ['Hips', `${s}UpLeg`];
      // The knee's way: kneeWay(n) adds 0.6 up to n; a unit n whose sum, off the line of the leg, is the way it is.
      const leg = this.legs[k];
      const hip = new THREE.Vector3().setFromMatrixPosition(leg.a.matrixWorld);
      const ankle = new THREE.Vector3().setFromMatrixPosition(leg.c.matrixWorld);
      const dir = ankle.clone().sub(hip).normalize();
      const w = leg.way.clone();
      const yOff = Y.clone().addScaledVector(dir, -Y.dot(dir)).multiplyScalar(-0.6);
      const b = w.dot(yOff);
      const sw = -b + Math.sqrt(Math.max(0, b * b - (yOff.lengthSq() - 1)));
      p.knee[k].copy(w.multiplyScalar(sw).add(yOff));
      // The foot: its turn on the ground and its pitch, from its turn over the standing foot's.
      const foot = this.bones.get(`${s}Foot`)!;
      const fe = euler(foot.getWorldQuaternion(new THREE.Quaternion()).multiply(this.footFlat[k].clone().invert()));
      p.footTurn[k] = fe.y;
      const toes = this.at(`${s}ToeBase`);
      const yawOnly = new THREE.Quaternion().setFromAxisAngle(Y, fe.y);
      const flatAnkle = toes.clone().sub(this.toeFrom[k].clone().applyQuaternion(yawOnly));
      if (flatAnkle.y < this.ankleUp + 0.015 && fe.x >= -0.05) {
        // On the ground: flat, or on its toes with the heel raised.
        p.foot[k].copy(flatAnkle);
        p.foot[k].y = Math.min(p.foot[k].y, this.ankleUp);
        p.heel[k] = Math.max(0, fe.x);
        if (p.pitch) p.pitch[k] = null;
      } else {
        // In the air: where the ankle is, held at its pitch.
        p.foot[k].copy(ankle);
        p.heel[k] = 0;
        p.pitch ??= [null, null];
        p.pitch[k] = fe.x;
      }
    }
    return p;
  }

  /** How deep a ball at a point is in the body as it is posed now (its slices), in metres, and in which part. */
  inBody(point: V3, radius: number): { depth: number; into: string } {
    let best = { depth: 0, into: '' };
    const local = new THREE.Vector3();
    for (const v of this.volumes) {
      local.copy(point);
      v.bone.worldToLocal(local);
      if (local.y < v.y0 - radius || local.y > v.y1 + radius) continue;
      const s = Math.hypot((local.x - v.cx) / (v.rx + radius), (local.z - v.cz) / (v.rz + radius));
      const depth = s < 1 ? (1 - s) * (Math.min(v.rx, v.rz) + radius) : 0;
      if (depth > best.depth) best = { depth, into: VOLUME_NAMES[v.name] ?? v.name };
    }
    return best;
  }

  /**
   * The point on the outside of a bone's slice of the body (its oval, as the skin has it), `along` of the way down
   * the slice, in the direction `way` from its middle: where a hand laid on that part of him goes.
   */
  onSurface(name: string, along: number, way: V3): V3 {
    const v = this.volumes.find((x) => x.name === name)!;
    const q = v.bone.getWorldQuaternion(new THREE.Quaternion()).invert();
    const d = way.clone().applyQuaternion(q);
    const t = 1 / Math.max(1e-6, Math.hypot(d.x / v.rx, d.z / v.rz));
    const local = new THREE.Vector3(v.cx + d.x * t, lerp(v.y0, v.y1, along), v.cz + d.z * t);
    return v.bone.localToWorld(local);
  }

  /** Where a bone is now. */
  at(name: string): V3 {
    return new THREE.Vector3().setFromMatrixPosition(this.bones.get(name)!.matrixWorld);
  }

  private shinToFoot(side: string): number {
    const ankle = this.at(`${side}Foot`);
    return this.at(`${side}Leg`).sub(ankle).angleTo(this.at(`${side}ToeBase`).sub(ankle)) * DEG;
  }

  private makeStanding(): Pose {
    const chest = this.bones.get('Spine2')!;
    const hand = SIDES.map((s, k) => {
      const shoulder = this.at(`${s}Arm`);
      const reach = (this.arms[k].l1 + this.arms[k].l2) * 0.97;
      const thigh = this.volumes.find((v) => v.name === `${s}UpLeg`);
      const out = Math.max(Math.abs(shoulder.x), Math.abs(this.at(`${s}UpLeg`).x) + (thigh ? thigh.rx / 0.8 : 0.08) + 0.07);
      const dx = out - Math.abs(shoulder.x);
      return new THREE.Vector3(OUT[k] * out, shoulder.y - Math.sqrt(Math.max(0, reach * reach - dx * dx - 0.0009)), shoulder.z + 0.03);
    }) as Pair<V3>;
    return {
      hips: this.at('Hips'),
      lean: 0,
      side: 0,
      twist: 0,
      curl: 0,
      nod: 0,
      tilt: 0,
      turn: 0,
      hand: hand.map((h) => chest.worldToLocal(h.clone())) as Pair<V3>,
      handWorld: hand,
      pinned: false,
      hang: [true, true],
      elbow: [ELBOW_WAY[0].clone(), ELBOW_WAY[1].clone()],
      foot: SIDES.map((s) => this.at(`${s}Foot`)) as Pair<V3>,
      knee: this.footWay.map((a) => new THREE.Vector3(Math.sin(a), 0, Math.cos(a))) as Pair<V3>,
      footTurn: [0, 0],
      heel: [0, 0],
      palm: [this.palmRest[0].clone(), this.palmRest[1].clone()],
      aim: [false, false],
      fingers: [[...FINGERS_AT_REST], [...FINGERS_AT_REST]],
      thumbRound: [THUMB_ROUND_AT_REST, THUMB_ROUND_AT_REST],
      palmAt: [new THREE.Vector3(), new THREE.Vector3()],
      palmF: [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -1, 0)],
      palmN: [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(1, 0, 0)],
      load: 0,
      loadIn: 'both',
    };
  }

  /** The pose the body was last left in. */
  get pose(): Pose {
    return clonePose(this.last);
  }

  /** A foot is planted when its ankle is no higher than a standing ankle. */
  planted(p: Pose, k: number): boolean {
    if (p.pitch?.[k] != null) return false;
    return p.foot[k].y < this.ankleUp + 0.015;
  }

  /** Put the bones where this pose asks. */
  solve(p: Pose, hold?: Pair<V3 | null>): void {
    for (const { bone, p: at, q } of this.bind) {
      bone.position.copy(at);
      bone.quaternion.copy(q);
    }
    const X = new THREE.Vector3(1, 0, 0);
    const Y = new THREE.Vector3(0, 1, 0);
    const Z = new THREE.Vector3(0, 0, 1);
    const turn = (y: number, x: number, z: number) =>
      new THREE.Quaternion().setFromAxisAngle(Y, y).multiply(new THREE.Quaternion().setFromAxisAngle(X, x)).multiply(new THREE.Quaternion().setFromAxisAngle(Z, -z));
    // Of a lean the back takes its share and the pelvis the rest; the back can round further by itself (`curl`).
    const shared = clamp(p.lean * SPINE_SHARE, BACK_SHARE[0] * RAD, BACK_SHARE[1] * RAD);
    const spineLean = shared + p.curl;
    const hips = this.bones.get('Hips')!;
    hips.position.copy(hips.parent!.worldToLocal(p.hips.clone()));
    hips.quaternion.premultiply(turn(p.yaw ?? 0, p.lean - shared, p.side * (1 - SPINE_SIDE_SHARE)));
    for (const name of ['Spine', 'Spine1', 'Spine2']) this.bones.get(name)!.quaternion.multiply(turn(p.twist / 3, spineLean / 3, (p.side * SPINE_SIDE_SHARE + (p.sideCurl ?? 0)) / 3));
    for (const name of ['Neck', 'Head']) this.bones.get(name)!.quaternion.multiply(turn(p.turn / 2, p.nod / 2, p.tilt / 2));
    if (p.collar)
      SIDES.forEach((s, k) => {
        const v = p.collar![k];
        const a = v.length();
        if (a > 1e-6) this.bones.get(`${s}Shoulder`)!.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(v.clone().divideScalar(a), a));
      });
    this.root.updateMatrixWorld(true);

    const chest = this.bones.get('Spine2')!;
    const chestTurn = chest.getWorldQuaternion(new THREE.Quaternion());
    for (let k = 0; k < 2; k++) {
      // An aimed hand: the turn its palm asks of it, and from that where its wrist has to be.
      const aimed = p.aim[k] && !hold?.[k];
      let handTurn: THREE.Quaternion | null = null;
      if (aimed) {
        const f = p.palmF[k].clone().normalize();
        const n = p.palmN[k].clone().addScaledVector(f, -p.palmN[k].dot(f)).normalize();
        handTurn = frame(f, n).multiply(this.palmIn[k].back);
      }
      const target = handTurn
        ? p.palmAt[k].clone().sub(this.palmIn[k].at.clone().applyQuaternion(handTurn))
        : (hold?.[k] ?? (p.hang[k] ? this.hangsAt(k) : p.pinned ? p.handWorld[k] : chest.localToWorld(p.hand[k].clone())));
      this.curlFingers(k, p.fingers[k], p.thumbRound[k]);
      // A reach past the arm's length is met by the shoulder coming forward, up to 6 cm.
      const arm = this.arms[k].a;
      const from = new THREE.Vector3().setFromMatrixPosition(arm.matrixWorld);
      const far = from.distanceTo(target) - (this.arms[k].l1 + this.arms[k].l2) * 0.985;
      this.reached[k] = clamp(far, 0, AXES.shoulderReach[3] / 100);
      if (this.reached[k] > 0) {
        const moved = from.clone().add(target.clone().sub(from).normalize().multiplyScalar(this.reached[k]));
        arm.position.add(arm.parent!.worldToLocal(moved).sub(arm.parent!.worldToLocal(from.clone())));
        arm.updateMatrixWorld(true);
      }
      this.miss.hand[k] = this.twoBone(this.arms[k], target, p.elbow[k].clone().applyQuaternion(chestTurn));
      const forearm = this.arms[k].nowB;
      const rest = forearm.clone().multiply(this.handRest[k]);
      if (handTurn) {
        // From where the hand lies on the forearm to where it is asked to be: a roll about the forearm's own line
        // (the forearm takes half of it, as its two bones do) and a bend at the wrist.
        const line = this.arms[k].axisB;
        const turn = handTurn.clone().multiply(rest.clone().invert());
        const along = turn.x * line.x + turn.y * line.y + turn.z * line.z;
        const sign = turn.w < 0 ? -1 : 1;
        const roll = 2 * Math.atan2(along * sign, turn.w * sign);
        const rollOnly = new THREE.Quaternion().setFromAxisAngle(line, roll);
        this.rolled[k] = roll;
        this.bent[k] = 2 * Math.acos(Math.min(1, Math.abs(turn.clone().multiply(rollOnly.clone().invert()).w)));
        const half = new THREE.Quaternion().setFromAxisAngle(line, roll / 2).multiply(forearm);
        this.arms[k].b.quaternion.copy(this.arms[k].nowA.clone().invert().multiply(half));
        this.arms[k].c.quaternion.copy(half.invert().multiply(handTurn));
      } else {
        // The hand, turned at the wrist to point where it is asked to.
        const bend = new THREE.Quaternion().setFromUnitVectors(this.palmRest[k].clone().applyQuaternion(forearm), p.palm[k].clone().normalize().applyQuaternion(forearm));
        this.arms[k].c.quaternion.copy(forearm.clone().invert().multiply(bend).multiply(rest));
        this.rolled[k] = 0;
        this.bent[k] = p.palm[k].angleTo(this.palmRest[k]);
      }
      // A planted foot is flat, turned on the ground; a lifted one hangs from its shin as it does standing.
      this.onHeel[k] = false;
      const pitch = p.pitch?.[k];
      if (pitch != null) {
        // A foot in a stride: held at its pitch (the heel down to strike, the toes down as they leave the ground).
        const yaw = new THREE.Quaternion().setFromAxisAngle(Y, p.footTurn[k]);
        const held = yaw.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, pitch));
        const footTurn = held.clone().multiply(this.footFlat[k]);
        this.miss.foot[k] = this.twoBone(this.legs[k], p.foot[k], kneeWay(p.knee[k]), footTurn);
        this.bones.get(`${SIDES[k]}ToeBase`)!.quaternion.copy(footTurn.invert().multiply(held.multiply(this.toeFlat[k])));
        continue;
      }
      if (!this.planted(p, k)) {
        this.miss.foot[k] = this.twoBone(this.legs[k], p.foot[k], kneeWay(p.knee[k]));
        continue;
      }
      // With the heel raised the foot turns about the joint of its toes, which stay on the ground.
      const yaw = new THREE.Quaternion().setFromAxisAngle(Y, p.footTurn[k]);
      const lift = yaw.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, Math.max(0, p.heel[k])));
      const toes = p.foot[k].clone().add(this.toeFrom[k].clone().applyQuaternion(yaw));
      const ankle = toes.clone().sub(this.toeFrom[k].clone().applyQuaternion(lift));
      const footTurn = lift.clone().multiply(this.footFlat[k]);
      // A leg laid out along the ground (the shin more than 55° from upright) has its foot on its heel, hanging from
      // the shin as it does standing: a flat foot there would be bent further than an ankle goes.
      const hip = new THREE.Vector3().setFromMatrixPosition(this.legs[k].a.matrixWorld);
      const along = Math.hypot(p.foot[k].x - hip.x, p.foot[k].z - hip.z);
      this.onHeel[k] = hip.y < 0.3 && along > 0.3;
      if (this.onHeel[k]) {
        this.miss.foot[k] = this.twoBone(this.legs[k], p.foot[k], kneeWay(p.knee[k]));
        continue;
      }
      this.miss.foot[k] = this.twoBone(this.legs[k], ankle, kneeWay(p.knee[k]), footTurn);
      this.bones.get(`${SIDES[k]}ToeBase`)!.quaternion.copy(footTurn.invert().multiply(yaw.multiply(this.toeFlat[k])));
    }
    this.root.updateMatrixWorld(true);
  }

  /** Where a hand nobody placed hangs: under its shoulder, and no lower than lets the fingers clear the ground. */
  private hangsAt(k: number): V3 {
    const at = this.at(`${SIDES[k]}Arm`).add(this.hangs[k]);
    at.y = Math.max(at.y, 0.2);
    return at;
  }

  /** Two bones to a place, the joint between them pointing `poke`'s way. Returns how far short it fell. */
  private twoBone(limb: LimbChain, target: V3, poke: V3, endTurn?: THREE.Quaternion): number {
    const { a, b, c, l1, l2 } = limb;
    const pa = new THREE.Vector3().setFromMatrixPosition(a.matrixWorld);
    const to = target.clone().sub(pa);
    const want = to.length();
    const d = clamp(want, Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);
    const dir = want > 1e-6 ? to.divideScalar(want) : new THREE.Vector3(0, -1, 0);
    const side = poke.clone().addScaledVector(dir, -poke.dot(dir));
    if (side.lengthSq() < 1e-8) side.set(0, 0, 1).addScaledVector(dir, -dir.z);
    side.normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const u1 = dir.clone().multiplyScalar(x).addScaledVector(side, h).normalize();
    const u2 = dir.clone().multiplyScalar(d).addScaledVector(u1, -l1).normalize();
    const n = new THREE.Vector3().crossVectors(dir, side).normalize();
    const wa = frame(u1, n).multiply(limb.fa.clone().invert()).multiply(limb.wa);
    const wb = frame(u2, n).multiply(limb.fb.clone().invert()).multiply(limb.wb);
    const parent = a.parent!.getWorldQuaternion(new THREE.Quaternion());
    a.quaternion.copy(parent.invert().multiply(wa));
    b.quaternion.copy(wa.clone().invert().multiply(wb));
    if (endTurn) c.quaternion.copy(wb.clone().invert().multiply(endTurn));
    limb.nowB.copy(wb);
    limb.way.copy(side);
    limb.nowA.copy(wa);
    limb.axisB.copy(u2);
    return Math.abs(want - d);
  }

  /** After a pose is taken: the hands are where the arms could bring them, in both ways of saying it. */
  private settle(p: Pose): void {
    const chest = this.bones.get('Spine2')!;
    SIDES.forEach((s, k) => {
      const wrist = this.at(`${s}Hand`);
      p.handWorld[k].copy(wrist);
      p.hand[k].copy(chest.worldToLocal(wrist.clone()));
      const palm = this.palm(k);
      p.palmAt[k].copy(palm.at);
      p.palmF[k].copy(palm.fingers);
      p.palmN[k].copy(palm.facing);
    });
  }

  /**
   * The fingers as the bones have them, said as `curlFingers` takes them: its inverse. Each joint is
   * `rest * (thumb's first only: a turn about thumbLine, round) * (a turn about its axis, curl)`, so a joint's curl
   * is how far it is turned about its axis from its rest turn (the twist; a turn about any other line, a finger
   * spread or rolled, cannot be said and is left out), and the thumb's first joint is told apart into its two turns,
   * each the twist of what the other leaves. Kept to what a hand closes within (`closeHand`): a knuckle opens back
   * 0.3, the thumb's 0.7, the joints beyond not at all, none past FINGERS_MOST; the thumb round from -0.6 to
   * THUMB_ROUND_MOST. `scripts/runs/fingers-read.js` measures how near the fingertips come back.
   */
  private readFingers(k: number): { curled: number[]; round: number } {
    const about = (q: THREE.Quaternion, axis: V3) => {
      const a = 2 * Math.atan2(q.x * axis.x + q.y * axis.y + q.z * axis.z, q.w);
      return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a;
    };
    const by = (axis: V3, angle: number) => new THREE.Quaternion().setFromAxisAngle(axis, angle);
    const curled = new Array<number>(15).fill(0);
    let round = 0;
    this.fingerBones[k].forEach((finger, f) =>
      finger.forEach((joint, j) => {
        const i = f * 3 + j;
        const least = j > 0 ? 0 : f === 0 ? -0.7 : -0.3;
        const turned = joint.rest.clone().invert().multiply(joint.bone.quaternion);
        if (f === 0 && j === 0) {
          const line = this.thumbLine[k];
          for (let n = 0; n < 12; n++) {
            round = clamp(about(turned.clone().multiply(by(joint.axis, -curled[i])), line), -0.6, THUMB_ROUND_MOST);
            curled[i] = clamp(about(by(line, -round).multiply(turned), joint.axis), least, FINGERS_MOST[i]);
          }
        } else curled[i] = clamp(about(turned, joint.axis), least, FINGERS_MOST[i]);
      })
    );
    return { curled, round };
  }

  private curlFingers(k: number, curled: number[], round: number): void {
    this.fingerBones[k].forEach((finger, f) =>
      finger.forEach((joint, j) => {
        joint.bone.quaternion.copy(joint.rest);
        if (f === 0 && j === 0) joint.bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(this.thumbLine[k], round));
        joint.bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(joint.axis, curled[f * 3 + j]));
      })
    );
  }

  /**
   * Close a hand on a thing, in the pose the body is in. `away` is how far a place is from the thing's surface, in
   * metres (negative inside it); `blocked`, the same for whatever else is there (a shelf, the ground), which a
   * finger stops at and does not hold. `tips` is for a thing taken in the fingertips: thumb, index and middle take
   * it and the other two curl in out of the way.
   *
   * Each finger curls joint by joint from its knuckle, each joint until the bone beyond it touches something or it
   * has curled as far as it goes. **A fingertip ends straight or turned toward the thing, never away from it**:
   * only a knuckle may open back, and only a little, to lift its finger off what it lies in; the two joints beyond
   * never bend back. A finger that does not reach the thing is not left clenched on air, nor laid out past it: it
   * takes the curl, up to half way, that brings its tip nearest the thing. The thumb is tried at several places
   * round the palm and kept where it touches the thing furthest from the fingers that touch it, which is across
   * the thing from them; a thumb that touches nowhere is kept where its tip is nearest.
   *
   * Writes the curls into the pose. Returns how many fingers ended on the thing and whether the thumb did, and
   * the faults a grip can have: fingers that take part and are not on the thing (`onAir`), fingertips bent and
   * turned away from the thing (`astray`), and how deep the deepest finger is in the thing and in what else is there.
   */
  closeHand(p: Pose, k: number, away: (at: V3) => number, blocked: ((at: V3) => number) | null = null, tips = false, thick = 0.009): { on: number; thumb: boolean; onAir: number; astray: number; deepCm: number; inOtherCm: number } {
    const hand = this.bones.get(`${SIDES[k]}Hand`)!;
    const curled = new Array<number>(15).fill(0);
    this.curlFingers(k, curled, 0);
    hand.updateMatrixWorld(true);
    const at = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
    const fingers = this.fingerBones[k];
    /** The ends of the bone beyond joint `j` of a finger: the next joint, or past the last one, the fingertip. */
    const beyond = (f: number, j: number): [V3, V3] => {
      const from = at(fingers[f][j].bone);
      if (j < 2) return [from, at(fingers[f][j + 1].bone)];
      return [from, from.clone().add(from.clone().sub(at(fingers[f][1].bone)).normalize().multiplyScalar(0.028))];
    };
    const nearest = (f: number, j: number, to: (at: V3) => number) => {
      const [a, b] = beyond(f, j);
      return Math.min(to(a.clone().lerp(b, 0.5)), to(b));
    };
    const set = (f: number, j: number, to: number, round = 0) => {
      const joint = fingers[f][j];
      joint.bone.quaternion.copy(joint.rest);
      if (f === 0 && j === 0) joint.bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(this.thumbLine[k], round));
      joint.bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(joint.axis, to));
      joint.bone.updateMatrixWorld(true);
    };
    const pose = (f: number, angles: number[], round = 0) => angles.forEach((a, j) => set(f, j, a, round));
    /** How a finger lies as it is: its tip, how near the thing that is, and how deep it is in the thing and in what else is there. */
    const lies = (f: number) => {
      const tip = beyond(f, 2)[1];
      const inThing = Math.max(0, ...[0, 1, 2].map((j) => -nearest(f, j, away)));
      const inOther = blocked ? Math.max(0, ...[0, 1, 2].map((j) => -nearest(f, j, blocked))) : 0;
      return { tip, near: away(tip), inThing, inOther };
    };
    /**
     * Curl one finger onto the thing. `round` is for the thumb. Leaves the bones as it ends.
     *
     * The knuckle is tried at every angle it has. At each, the two joints beyond curl forward from straight, each
     * until the bone beyond it touches something; they never bend back. An angle at which any bone of the finger
     * would lie in the thing is passed over: so a knuckle is never turned down so far that the bones beyond it,
     * unable to bend back, run on into the thing. Of the angles left, the one kept puts the finger on the thing
     * if any does, and its tip nearest the thing.
     */
    const close = (f: number, most: number[], round = 0) => {
      let best: { angles: number[]; touched: boolean; score: number } | null = null;
      for (let first = f === 0 ? -0.7 : -0.3; first <= most[0] + 1e-6; first += 0.06) {
        const angles = [Math.min(first, most[0]), 0, 0];
        set(f, 0, angles[0], round);
        for (let j = 1; j < 3; j++) {
          const stops = () => nearest(f, j, away) < thick || (blocked !== null && nearest(f, j, blocked) < thick);
          let angle = 0;
          set(f, j, 0);
          while (!stops() && angle < most[j]) {
            const next = Math.min(most[j], angle + 0.06);
            set(f, j, next);
            if (stops()) break;
            angle = next;
          }
          set(f, j, angle);
          angles[j] = angle;
        }
        const got = lies(f);
        if (got.inThing > 0.003 || got.inOther > 0.003) continue;
        const touched = [0, 1, 2].some((j) => nearest(f, j, away) < thick + 0.004);
        const score = (touched ? 0 : 1) + Math.max(0, got.near);
        if (!best || score <= best.score) best = { angles, touched, score };
      }
      // (Nowhere clear of things: opened as far back as it goes.)
      const kept = best ?? { angles: [f === 0 ? -0.7 : -0.3, 0, 0], touched: false, score: 9 };
      pose(f, kept.angles, round);
      return { angles: kept.angles, touched: kept.touched, ...lies(f) };
    };
    /** A finger that does not reach the thing lies as `close` left it, its tip as near as it comes; far from the thing altogether, as a hand at rest. */
    const toward = (f: number, round = 0) => {
      const got = close(f, [0, 1, 2].map((j) => FINGERS_MOST[f * 3 + j] * 0.5), round);
      if (got.near <= 0.07) return got;
      const rest = [0, 1, 2].map((j) => FINGERS_AT_REST[f * 3 + j]);
      pose(f, rest, round);
      const lying = lies(f);
      if (lying.inThing > 0.003 || lying.inOther > 0.003) {
        pose(f, got.angles, round);
        return got;
      }
      return { angles: rest, touched: false, ...lying };
    };
    const write = (f: number, angles: number[]) => angles.forEach((a, j) => (curled[f * 3 + j] = a));
    let on = 0;
    let onAir = 0;
    let astray = 0;
    let deep = 0;
    let inOther = 0;
    const touching: V3[] = [];
    /** A fingertip bent and turned away from the thing. */
    const turnedAway = (f: number, angles: number[]) => {
      if (angles[1] < 0.15 && angles[2] < 0.15) return false;
      const [from, tip] = beyond(f, 2);
      const e = 0.004;
      const slope = new THREE.Vector3(away(tip.clone().setX(tip.x + e)) - away(tip.clone().setX(tip.x - e)), away(tip.clone().setY(tip.y + e)) - away(tip.clone().setY(tip.y - e)), away(tip.clone().setZ(tip.z + e)) - away(tip.clone().setZ(tip.z - e)));
      return slope.lengthSq() > 0 && tip.clone().sub(from).normalize().dot(slope.normalize()) > 0.35;
    };
    /** A fingertip left bent and turned away from the thing is laid straight from its knuckle, if that puts it in nothing. */
    const straightened = <T extends { angles: number[]; touched: boolean }>(f: number, got: T, round = 0) => {
      if (!turnedAway(f, got.angles)) return got;
      const flat = [got.angles[0], 0, 0];
      pose(f, flat, round);
      const lying = lies(f);
      if (lying.inThing > 0.003 || lying.inOther > 0.003) {
        pose(f, got.angles, round);
        return got;
      }
      return { ...got, angles: flat, ...lying };
    };
    for (let f = 1; f < 5; f++) {
      const tucked = tips && f >= 3;
      const most = [0, 1, 2].map((j) => (tucked ? FINGERS_TUCKED : FINGERS_MOST)[f * 3 + j]);
      let got = close(f, most);
      if (!tucked) {
        if (got.touched) {
          on++;
          touching.push(got.tip);
        } else {
          got = toward(f);
          onAir++;
        }
        got = straightened(f, got);
        if (turnedAway(f, got.angles)) astray++;
      }
      write(f, got.angles);
      deep = Math.max(deep, got.inThing);
      inOther = Math.max(inOther, got.inOther);
    }
    // The thumb: round the palm to where it meets the thing across from the fingers.
    const most = [0, 1, 2].map((j) => FINGERS_MOST[j]);
    const middle = touching.reduce((sum, t) => sum.addScaledVector(t, 1 / Math.max(1, touching.length)), new THREE.Vector3());
    let best: { round: number; far: number } | null = null;
    let closest = { round: THUMB_ROUND_AT_REST, near: Infinity };
    // (From a little behind the palm, where a thumb lies beside a thing held under the palm, to well round in front of it.)
    for (let round = -0.6; round <= THUMB_ROUND_MOST + 1e-6; round += (THUMB_ROUND_MOST + 0.6) / 9) {
      const got = close(0, most, round);
      const far = touching.length ? got.tip.distanceTo(middle) : -round;
      if (got.touched && got.inThing < 0.004 && got.inOther < 0.004 && (!best || far > best.far)) best = { round, far };
      const reach = toward(0, round);
      const clearOf = Math.max(reach.inThing, reach.inOther) < 0.003;
      if (clearOf && reach.near < closest.near - 0.002) closest = { round, near: reach.near };
    }
    const thumbRound = best ? best.round : closest.round;
    const thumb = straightened(0, best ? close(0, most, thumbRound) : toward(0, thumbRound), thumbRound);
    if (!best) onAir++;
    if (turnedAway(0, thumb.angles)) astray++;
    write(0, thumb.angles);
    deep = Math.max(deep, thumb.inThing);
    inOther = Math.max(inOther, thumb.inOther);
    p.fingers[k] = curled;
    p.thumbRound[k] = thumbRound;
    return { on: on + (best ? 1 : 0), thumb: best !== null, onAir, astray, deepCm: deep * 100, inOtherCm: inOther * 100 };
  }

  /** Where a palm is now: the middle of it, which way its fingers point and which way it faces. */
  palm(k: number): { at: V3; fingers: V3; facing: V3 } {
    const hand = this.bones.get(`${SIDES[k]}Hand`)!;
    const turn = hand.getWorldQuaternion(new THREE.Quaternion());
    const { at, f, n } = this.palmIn[k];
    return { at: this.at(`${SIDES[k]}Hand`).add(at.clone().applyQuaternion(turn)), fingers: f.clone().applyQuaternion(turn), facing: n.clone().applyQuaternion(turn) };
  }

  /** What the pose the body is in costs it, and what it breaks. `p` is the pose that was solved. */
  measure(p: Pose): Reading {
    const hair = this.hair;
    const broken: Broken[] = [];
    const joints: JointReading[] = [];
    const at = (n: string) => this.at(n);
    const mid = (a: V3, b: V3, t = 0.5) => a.clone().lerp(b, t);

    // ----- Where the mass is -----
    type Lump = { at: V3; kg: number };
    const lump = (where: V3, share: number): Lump => ({ at: where, kg: share * BODY_MASS });
    const head = lump(mid(at('Neck'), at('HeadTop_End')), MASS_SHARE.head);
    const chest = lump(mid(at('Spine2'), at('Neck')), MASS_SHARE.chest);
    const belly = lump(mid(at('Spine'), at('Spine2')), MASS_SHARE.belly);
    const pelvis = lump(mid(at('Hips'), mid(at('LeftUpLeg'), at('RightUpLeg'))), MASS_SHARE.pelvis);
    const arm = SIDES.map((s, k) => {
      const carried = p.loadIn === 'both' ? p.load / 2 : (p.loadIn === 'left') === (k === 0) ? p.load : 0;
      return {
        upper: lump(mid(at(`${s}Arm`), at(`${s}ForeArm`), 0.436), MASS_SHARE.upperArm),
        fore: lump(mid(at(`${s}ForeArm`), at(`${s}Hand`), 0.43), MASS_SHARE.foreArm),
        hand: lump(at(`${s}HandMiddle1`), MASS_SHARE.hand),
        // What is carried is gripped in the palm, nearer the wrist than the knuckles.
        load: { at: mid(at(`${s}Hand`), at(`${s}HandMiddle1`), 0.4), kg: carried },
      };
    });
    const leg = SIDES.map((s) => ({
      thigh: lump(mid(at(`${s}UpLeg`), at(`${s}Leg`), 0.433), MASS_SHARE.thigh),
      shin: lump(mid(at(`${s}Leg`), at(`${s}Foot`), 0.433), MASS_SHARE.shin),
      foot: lump(mid(at(`${s}Foot`), at(`${s}ToeBase`)), MASS_SHARE.foot),
    }));
    const armLumps = (k: number) => [arm[k].upper, arm[k].fore, arm[k].hand, arm[k].load];
    const all = [head, chest, belly, pelvis, ...armLumps(0), ...armLumps(1), ...Object.values(leg[0]), ...Object.values(leg[1])];
    const total = all.reduce((s, l) => s + l.kg, 0);
    const com = all.reduce((s, l) => s.addScaledVector(l.at, l.kg / total), new THREE.Vector3());
    /** The turning force gravity puts on a joint through these lumps. */
    const pull = (joint: V3, lumps: Lump[]) => G * Math.hypot(lumps.reduce((s, l) => s + l.kg * (l.at.x - joint.x), 0), lumps.reduce((s, l) => s + l.kg * (l.at.z - joint.z), 0));

    // ----- What stands on the ground -----
    const flat = (v: V3) => new THREE.Vector2(v.x, v.z);
    const comFlat = flat(com);
    const points: THREE.Vector2[] = [];
    const press: Array<THREE.Vector2 | null> = [null, null];
    const middle: Array<THREE.Vector2 | null> = [null, null];
    /** Each knee, when it is on the ground, and what share of the weight it and the foot of that leg carry. */
    const kneeDown: Array<THREE.Vector2 | null> = [null, null];
    SIDES.forEach((s, k) => {
      if (!this.planted(p, k)) return;
      const ankle = p.foot[k];
      if (this.onHeel[k]) {
        // On its heel it touches the ground at one place.
        middle[k] = press[k] = flat(ankle);
        points.push(press[k]!);
        return;
      }
      const [x0, x1, z0full, z1] = this.sole[k];
      // On its toes only the front of the sole is on the ground. (The back edge is brought forward over the first
      // 10° of the heel's rise and not all at once, so that a search can find its way onto the toes by small steps.)
      const z0 = lerp(z0full, this.toeFrom[k].z - 0.02, clamp(p.heel[k] / 0.17, 0, 1));
      // The sole turns with the foot.
      const [sin, cos] = [Math.sin(p.footTurn[k]), Math.cos(p.footTurn[k])];
      const out = (x: number, z: number) => new THREE.Vector2(ankle.x + x * cos + z * sin, ankle.z - x * sin + z * cos);
      for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) points.push(out(x, z));
      middle[k] = out((x0 + x1) / 2, (z0 + z1) / 2);
      // The ground pushes up through the sole as near under the centre of mass as the sole goes.
      const [dx, dz] = [com.x - ankle.x, com.z - ankle.z];
      press[k] = out(clamp(dx * cos - dz * sin, x0, x1), clamp(dx * sin + dz * cos, z0, z1));
    });
    let propped = false;
    SIDES.forEach((s, k) => {
      const hand = at(`${s}Hand`);
      if (hand.y < 0.06) {
        points.push(flat(hand));
        propped = true;
      }
      const knee = at(`${s}Leg`);
      if (knee.y < 0.09) {
        kneeDown[k] = flat(knee);
        points.push(kneeDown[k]!);
      }
    });
    // Sitting: the seat carries him under the hips and along the thighs as far as its edge.
    const hipsAt = at('Hips');
    const onSeat = this.seat !== null && hipsAt.z < SEAT_FRONT && hipsAt.y < this.seat + SEAT_UNDER + 0.015;
    const onGround = hipsAt.y < SEAT_UNDER + 0.015;
    const seated = onSeat || onGround;
    const sat: THREE.Vector2[] = [];
    if (seated) {
      for (const s of SIDES) {
        const hip = at(`${s}UpLeg`);
        const knee = at(`${s}Leg`);
        // Under the hips, and along the thigh: to the seat's edge, or on the ground as far as the thigh lies on it.
        const reach = onSeat ? Math.min(SEAT_FRONT, knee.z) - hip.z : knee.y < 0.14 ? (knee.z - hip.z) * 0.8 : 0.04;
        sat.push(new THREE.Vector2(hip.x, hip.z - 0.1), new THREE.Vector2(hip.x, hip.z + reach));
      }
      points.push(...sat);
    }
    const support = ringOf(points);
    const margin = insideRing(support, comFlat);
    if (margin < -hair) {
      const way = support.length === 0 ? 'nothing is on the ground' : `the centre of mass would go outside what he stands on (${(-margin * 100).toFixed(1)} cm)`;
      broken.push({ rule: 'balance', text: `balance: ${way}`, excess: 0.2 + -margin / 0.05 });
    }
    // How the weight is shared. Between two feet and nothing else: by where the centre of mass is between the middles
    // of the soles. With a knee down or a seat under him: each thing that carries takes more the nearer under the
    // centre of mass it is.
    const weight = total * G;
    const share = [0, 0];
    const kneeShare = [0, 0];
    if (!seated && !kneeDown[0] && !kneeDown[1]) {
      if (middle[0] && middle[1]) {
        const ab = middle[1].clone().sub(middle[0]);
        const t = ab.lengthSq() > 1e-8 ? clamp(comFlat.clone().sub(middle[0]).dot(ab) / ab.lengthSq(), 0, 1) : 0.5;
        share[0] = 1 - t;
        share[1] = t;
      } else if (press[0]) share[0] = 1;
      else if (press[1]) share[1] = 1;
    } else {
      const near = (q: THREE.Vector2 | null) => (q ? 1 / (q.distanceTo(comFlat) + 0.05) ** 2 : 0);
      const all = [near(press[0]), near(press[1]), near(kneeDown[0]), near(kneeDown[1]), sat.reduce((sum, q) => sum + near(q), 0)];
      const sum = all.reduce((a, b) => a + b, 0) || 1;
      [share[0], share[1], kneeShare[0], kneeShare[1]] = all.map((w) => w / sum);
    }

    // ----- Joint by joint -----
    const capped: JointReading[] = [];
    /** One way a joint turns: its name, where it is, and the most it goes now (when that depends on another joint). */
    type Turn = [string, number, Axis, number?];
    const add = (name: string, where: V3, torque: number, strength: number, turns: Turn[]) => {
      const each = turns
        .map(([label, value, axis, most = axis[3]]) => ({ label, value, most: value < axis[1] && away(value, axis, most) > 0 ? axis[0] : most, used: away(value, axis, most) }))
        .sort((a, b) => b.used - a.used);
      const used = each[0].used;
      const note = each.map((t) => `${t.label} ${t.value.toFixed(0)}° (most ${t.most.toFixed(0)}°)`).join(', ');
      const effort = torque / strength;
      joints.push({ name, at: where, torque, effort, used, stress: Math.max(effort, used), note });
      capped.push(joints[joints.length - 1]);
      if (effort > 1 + hair) broken.push({ rule: 'strength', text: `strength: the ${name} is asked for ${torque.toFixed(0)} N·m and has ${strength}`, excess: effort - 1 + 0.05 });
      for (const t of each) if (t.used > 1 + hair) broken.push({ rule: 'range', text: `range: the ${name} is past its range: ${t.label} ${t.value.toFixed(0)}°, most ${t.most.toFixed(0)}°`, excess: t.used - 1 + 0.05 });
    };
    /** The angle from `a` to `b` about `axis`, all three in the world. */
    const about = (axis: V3, a: V3, b: V3) => {
      const flatA = a.clone().addScaledVector(axis, -a.dot(axis));
      const flatB = b.clone().addScaledVector(axis, -b.dot(axis));
      if (flatA.lengthSq() < 1e-8 || flatB.lengthSq() < 1e-8) return 0;
      return Math.atan2(axis.dot(new THREE.Vector3().crossVectors(flatA, flatB)), flatA.dot(flatB)) * DEG;
    };

    const AX = this.ranges === 'person' ? AXES : SEARCH_AXES;
    // (A person's ranges widen with the joint beside them; the search's do not: see SEARCH_AXES.)
    const widen = this.ranges === 'person' ? 1 : 0;
    add('neck', at('Neck'), pull(at('Neck'), [head]), STRENGTH.neck, [
      ['nod', p.nod * DEG, AX.headNod],
      ['tilt', p.tilt * DEG, AX.headTilt],
      ['turn', p.turn * DEG, AX.headTurn],
    ]);
    const spineLean = (clamp(p.lean * SPINE_SHARE, BACK_SHARE[0] * RAD, BACK_SHARE[1] * RAD) + p.curl) * DEG;
    add('back', at('Spine'), pull(at('Spine'), [belly, chest, head, ...armLumps(0), ...armLumps(1)]), STRENGTH.back, [
      ['bent', spineLean, AX.spineBend],
      ['to the side', (p.side * SPINE_SIDE_SHARE + (p.sideCurl ?? 0)) * DEG, AX.spineSide],
      ['twisted', p.twist * DEG, AX.spineTwist],
    ]);

    const chestBack = this.bones.get('Spine2')!.getWorldQuaternion(new THREE.Quaternion()).invert();
    const pelvisTurn = this.bones.get('Hips')!.getWorldQuaternion(new THREE.Quaternion());
    const pelvisBack = pelvisTurn.clone().invert();
    const inner = (a: V3, b: V3, c: V3) => a.clone().sub(b).angleTo(c.clone().sub(b)) * DEG;
    SIDES.forEach((s, k) => {
      const side = s.toLowerCase();
      const [shoulder, elbow, wrist] = [at(`${s}Arm`), at(`${s}ForeArm`), at(`${s}Hand`)];
      // Shoulder: which way the upper arm points, from the chest.
      const d = elbow.clone().sub(shoulder).normalize().applyQuaternion(chestBack);
      const out = d.x * OUT[k];
      const back = d.z < 0 ? Math.asin(clamp(-d.z, 0, 1)) * DEG : 0;
      const across = out < 0 ? Math.asin(clamp(-out, 0, 1)) * DEG : 0;
      // How far the elbow points from where it points by itself, about the line from shoulder to wrist.
      const reach = wrist.clone().sub(shoulder).normalize();
      const byItself = ELBOW_WAY[k].clone().applyQuaternion(chestBack.clone().invert());
      // A straight arm has no way of its own to point (the way kept is the last bent one, or noise): its turn fades
      // out as the elbow straightens, and shows as the forearm's roll instead. (Mixamo's arms hanging at rest read
      // -37° here, past the -35° allowed, with the elbows 6° bent.)
      const elbowBent = 180 - inner(shoulder, elbow, wrist);
      const turnedArm = about(reach, byItself, this.arms[k].way) * OUT[k] * clamp((elbowBent - 5) / 20, 0, 1);
      add(`${side} shoulder`, shoulder, pull(shoulder, armLumps(k)), STRENGTH.shoulder, [
        ['elbow turned out', turnedArm, AX.shoulderTurn],
        ['reached forward (cm)', this.reached[k] * 100, AX.shoulderReach],
        ['lifted', Math.acos(clamp(-d.y, -1, 1)) * DEG, AX.shoulderLift, 180],
        ['back', back, AX.shoulderBack, lerp(AX.shoulderBack[3], RANGE.shoulderBackRaised, clamp(d.y, 0, 1))],
        ['across', across, AX.shoulderAcross, lerp(RANGE.shoulderAcrossBehind, AX.shoulderAcross[3], clamp(d.z / 0.3, 0, 1))],
      ]);
      // (The lift is scored against a range set past straight up, so that overhead is hard and not refused.)
      const lifted = joints[joints.length - 1];
      lifted.used = Math.max(away(Math.acos(clamp(-d.y, -1, 1)) * DEG, AX.shoulderLift), away(back, AX.shoulderBack, lerp(AX.shoulderBack[3], RANGE.shoulderBackRaised, clamp(d.y, 0, 1))), away(across, AX.shoulderAcross, lerp(RANGE.shoulderAcrossBehind, AX.shoulderAcross[3], clamp(d.z / 0.3, 0, 1))), away(turnedArm, AX.shoulderTurn), away(this.reached[k] * 100, AX.shoulderReach));
      lifted.stress = Math.max(lifted.effort, lifted.used);

      add(`${side} elbow`, elbow, pull(elbow, [arm[k].fore, arm[k].hand, arm[k].load]), STRENGTH.elbow, [['bent', 180 - inner(shoulder, elbow, wrist), AX.elbowBend]]);
      add(`${side} wrist`, wrist, pull(wrist, [arm[k].hand, arm[k].load]), STRENGTH.wrist, [
        ['bent', this.bent[k] * DEG, AX.wristBend],
        ['forearm rolled', this.rolled[k] * DEG * OUT[k], AX.forearmRoll],
      ]);
      if (p.pinned && !p.hang[k] && this.miss.hand[k] > 0.008 + hair / 2) broken.push({ rule: 'reach', text: `reach: the ${side} hand cannot stay where it is held (${(this.miss.hand[k] * 100).toFixed(0)} cm short)`, excess: 0.1 + this.miss.hand[k] / 0.05 });

      const [hip, knee, ankle] = [at(`${s}UpLeg`), at(`${s}Leg`), at(`${s}Foot`)];
      const bent = 180 - inner(hip, knee, ankle);
      const planted = this.planted(p, k);
      const force = weight * share[k];
      const lever = (joint: V3) => (press[k] ? Math.hypot(press[k]!.x - joint.x, press[k]!.y - joint.z) : 0);
      // What the ground does to the hip: through the foot, and through the knee when that is down.
      const carried = planted || kneeDown[k] !== null;
      const onHip = Math.hypot(
        (press[k] ? force * (press[k]!.x - hip.x) : 0) + (kneeDown[k] ? weight * kneeShare[k] * (kneeDown[k]!.x - hip.x) : 0),
        (press[k] ? force * (press[k]!.y - hip.z) : 0) + (kneeDown[k] ? weight * kneeShare[k] * (kneeDown[k]!.y - hip.z) : 0)
      );
      // Hip: which way the thigh points, from the pelvis (the hamstrings let it further forward as the knee bends), and
      // how far the whole leg is turned about its own length from where the pelvis faces.
      const t = knee.clone().sub(hip).normalize().applyQuaternion(pelvisBack);
      const down = ankle.clone().sub(hip).normalize();
      // How far the thigh is turned about its own length from where it is in the bind pose, in the pelvis's frame
      // (its twist, the swing taken out). Measured from the way the knee points, against a way ahead, it was noise
      // with the knee straight (Mixamo's walk: "turned out 94°" at 3° of bend) and with the thigh swung behind and the
      // knee bent (the run: 78°), where the knee's way and that way ahead are nearly in line with the leg.
      // Read as a clinician reads a hip (Grood and Suntay; ISB): forward about the pelvis's side to side, then out
      // about its front to back, then turned about the thigh's own length; a twist taken against the standing line
      // drifted in a deep squat (Mixamo's heavy lift: 90° with the thigh 118° forward and 74° out).
      const rel = pelvisBack.clone().multiply(this.bones.get(`${s}UpLeg`)!.getWorldQuaternion(new THREE.Quaternion())).multiply(this.thighBind[k].rel.clone().invert());
      const inFront = this.pelvisBind.clone().multiply(rel).multiply(this.pelvisBind.clone().invert());
      const turned = new THREE.Euler().setFromQuaternion(inFront, 'XZY').y * DEG * OUT[k];
      const hipFlex = Math.atan2(t.z, -t.y) * DEG;
      add(`${side} hip`, hip, carried ? onHip : pull(hip, Object.values(leg[k])), STRENGTH.hip, [
        ['forward', Math.atan2(t.z, -t.y) * DEG, AX.hipForward, lerp(RANGE.hipForwardStraight, AX.hipForward[3], clamp(bent / 60, 0, 1))],
        ['out', Math.asin(clamp(t.x * OUT[k], -1, 1)) * DEG, flexed(AX.hipOut, widen * (hipFlex / 90), [0, 30])],
        ['turned out', turned, flexed(AX.hipTurn, widen * (hipFlex / 90), [15, 20])],
      ]);
      // Knee: how far it folds, and how far the foot is turned from where the knee points.
      const shin = ankle.clone().sub(knee).normalize();
      // How far the foot is turned from where the knee points: the turn about the shin from the knee's hinge to the
      // ankle's, either way round (a hinge's axis has no front). Measured from the toes against the knee's way, it
      // flipped to 171° whenever the ankle bent past square (kneeling on tucked toes, seiza), and meant nothing with the
      // foot pointed along the shin. Fades out as the knee straightens (its hinge is then not known) and as the foot
      // lies along the shin (the ankle's is not).
      const thigh = knee.clone().sub(hip);
      const toeOut = at(`${s}ToeBase`).sub(ankle);
      const kneeHinge = new THREE.Vector3().crossVectors(thigh, shin);
      const ankleHinge = new THREE.Vector3().crossVectors(shin, toeOut);
      let twist = kneeHinge.lengthSq() > 1e-8 && ankleHinge.lengthSq() > 1e-8 ? about(shin, kneeHinge.normalize(), ankleHinge.normalize()) : 0;
      if (twist > 90) twist -= 180;
      if (twist < -90) twist += 180;
      const offShin = Math.sqrt(Math.max(0, 1 - toeOut.normalize().dot(shin) ** 2));
      twist *= -OUT[k] * clamp((bent - 5) / 20, 0, 1) * clamp((offShin - 0.35) / 0.3, 0, 1);
      add(`${side} knee`, knee, planted ? force * lever(knee) : kneeDown[k] ? 0 : pull(knee, [leg[k].shin, leg[k].foot]), STRENGTH.knee, [
        ['bent', bent, AX.kneeBend],
        ['foot turned out from the knee', twist, flexed(AX.kneeTwist, widen * (bent / 90), [20, 20])],
      ]);
      // Ankle: the shin over the foot.
      add(`${side} ankle`, ankle, planted ? force * lever(ankle) : pull(ankle, [leg[k].foot]), STRENGTH.ankle, [
        ['shin over the foot', this.ankleRest[k] - this.shinToFoot(s), flexed(AX.ankleUp, widen * (bent / 60), [0, 10])],
        ['heel raised', planted ? Math.max(0, p.heel[k]) * DEG : 0, AX.heelUp],
      ]);
      if (this.miss.foot[k] > 0.008 + hair / 2) broken.push({ rule: 'reach', text: `reach: the ${side} leg is at full stretch, its foot ${(this.miss.foot[k] * 100).toFixed(0)} cm from where it stands`, excess: 0.1 + this.miss.foot[k] / 0.05 });
    });

    // No joint under more stress than is allowed (read here, after the shoulders' lift is scored).
    if (this.cap < 1) for (const j of capped) if (j.stress > this.cap + hair) broken.push({ rule: 'stress', text: `stress: the ${j.name} would be at ${(j.stress * 100).toFixed(0)}%, over the ${(this.cap * 100).toFixed(0)}% allowed`, excess: j.stress - this.cap + 0.02 });

    // ----- A limb inside the body, or under the ground -----
    const local = new THREE.Vector3();
    /** How deep a ball of this radius at this point is in a slice of the body. */
    const depthIn = (v: Volume, point: V3, radius: number): number => {
      local.copy(point);
      v.bone.worldToLocal(local);
      if (local.y < v.y0 - radius || local.y > v.y1 + radius) return 0;
      const s = Math.hypot((local.x - v.cx) / (v.rx + radius), (local.z - v.cz) / (v.rz + radius));
      return s < 1 ? (1 - s) * (Math.min(v.rx, v.rz) + radius) : 0;
    };
    const test = (what: string, point: V3, radius: number, skip: RegExp, rests: string[] | null = null) => {
      for (const v of this.volumes) {
        if (skip.test(v.name)) continue;
        const deep = depthIn(v, point, radius);
        if (rests && rests.includes(v.name) && deep < REST_GIVE) continue;
        if (deep > Math.max(0, hair / 2)) broken.push({ rule: 'inside', text: `inside: the ${what} is ${(deep * 100).toFixed(1)} cm inside the ${VOLUME_NAMES[v.name] ?? v.name}`, excess: 0.2 + deep / 0.03 });
      }
    };
    const under = (what: string, point: V3, least: number) => {
      if (point.y < least - hair / 2) broken.push({ rule: 'ground', text: `ground: the ${what} is ${((least - point.y) * 100).toFixed(0)} cm into the ground`, excess: 0.2 + (least - point.y) / 0.03 });
    };
    SIDES.forEach((s, k) => {
      const side = s.toLowerCase();
      const other = SIDES[1 - k];
      const none = /^$/;
      const rests = p.rests?.[k] ?? null;
      test(`${side} wrist`, at(`${s}Hand`), 0.03, none, rests);
      test(`${side} hand`, at(`${s}HandMiddle1`), 0.035, none, rests);
      test(`${side} fingers`, at(`${s}HandMiddle3`), 0.025, none, rests);
      test(`${side} fingers`, at(`${s}HandPinky2`), 0.02, none, rests);
      test(`${side} thumb`, at(`${s}HandThumb3`), 0.02, none, rests);
      // The forearm along its length, and not only at its ends.
      for (const along of [0.25, 0.5, 0.75]) test(`${side} forearm`, mid(at(`${s}ForeArm`), at(`${s}Hand`), along), 0.035, none, rests);
      // (The elbow hangs against the side of the body by nature: only its middle is kept out.)
      test(`${side} elbow`, at(`${s}ForeArm`), 0, /UpLeg|Leg|Foot/);
      const notOwn = new RegExp(`^(${s}UpLeg|${s}Leg|${s}Foot|Hips|Spine)$`);
      test(`${side} ankle`, at(`${s}Foot`), 0.035, notOwn);
      test(`${side} toes`, at(`${s}ToeBase`), 0.03, notOwn);
      for (const along of [0.2, 0.4, 0.6, 0.8]) test(`${side} shin`, mid(at(`${s}Leg`), at(`${s}Foot`), along), 0.055, notOwn);
      test(`${side} knee`, at(`${s}Leg`), 0.03, new RegExp(`^(${s}UpLeg|${s}Leg|${s}Foot|Hips|Spine|Spine1|${other}UpLeg)$`));
      under(`${side} wrist`, at(`${s}Hand`), 0.03);
      under(`${side} fingers`, at(`${s}HandMiddle3`), 0.01);
      under(`${side} elbow`, at(`${s}ForeArm`), 0.03);
      under(`${side} knee`, at(`${s}Leg`), 0.05);
    });
    under('hips', at('Hips'), SEAT_UNDER);
    // Over the seat, its top is the ground.
    if (this.seat !== null) {
      const top = this.seat;
      const over = (what: string, point: V3, above: number) => {
        if (point.z < SEAT_FRONT && point.y < top + above - hair / 2) broken.push({ rule: 'ground', text: `ground: the ${what} is ${((top + above - point.y) * 100).toFixed(0)} cm into the seat`, excess: 0.2 + (top + above - point.y) / 0.03 });
      };
      over('hips', at('Hips'), SEAT_UNDER);
      for (const s of SIDES) {
        over(`${s.toLowerCase()} knee`, at(`${s}Leg`), 0.05);
        over(`${s.toLowerCase()} wrist`, at(`${s}Hand`), 0.03);
        over(`${s.toLowerCase()} ankle`, at(`${s}Foot`), 0.04);
      }
    }
    under('head', at('Head'), 0.1);
    // ----- An arm inside a thing he holds -----
    for (const thing of this.things) {
      SIDES.forEach((s) => {
        const side = s.toLowerCase();
        const points: Array<[string, V3, number]> = [
          [`${side} upper arm`, mid(at(`${s}Arm`), at(`${s}ForeArm`)), 0.04],
          [`${side} elbow`, at(`${s}ForeArm`), 0.035],
          ...[0.25, 0.5, 0.75].map((t): [string, V3, number] => [`${side} forearm`, mid(at(`${s}ForeArm`), at(`${s}Hand`), t), 0.03]),
          [`${side} wrist`, at(`${s}Hand`), 0.025],
          // The middle of the palm is on the surface when it holds: only its back half is kept out.
          [`${side} hand`, mid(at(`${s}Hand`), at(`${s}HandMiddle1`), 0.6), 0.008],
        ];
        for (const [what, point, radius] of points) {
          const deep = radius - thing.away(point);
          if (deep > Math.max(0.004, hair / 2)) broken.push({ rule: 'inside', text: `inside: the ${what} is ${(deep * 100).toFixed(1)} cm inside the ${thing.name}`, excess: 0.2 + deep / 0.03 });
        }
      });
    }

    return { joints, broken, com, support, margin, propped };
  }

  /**
   * Go from one pose toward another, as far as no rule breaks (or all the way, with `enforce` off). From a pose
   * that already breaks a rule, a move is taken only if it breaks less.
   */
  tryMove(from: Pose, to: Pose, enforce: boolean): { pose: Pose; reading: Reading; stopped: Broken[] } {
    const take = (p: Pose, stopped: Broken[]) => ({ pose: p, reading: this.adopt(p), stopped });
    if (!enforce) return take(to, []);
    // What the pose he is in already breaks, if anything, is what a move may not add to. (It used to be that from
    // a pose breaking a rule only a move that broke less was taken: one joint a hair past its range, and every
    // other dot was refused.)
    const base = badness(this.read(from)) + 1e-6;
    const wanted = this.read(to);
    if (badness(wanted) <= base) return take(to, []);
    const had = new Set(this.read(from).broken.map((b) => b.text));
    let lo = 0;
    let hi = 1;
    let stopped = wanted.broken;
    for (let i = 0; i < 7; i++) {
      const t = (lo + hi) / 2;
      const r = this.read(lerpPose(from, to, t));
      if (badness(r) <= base) lo = t;
      else [hi, stopped] = [t, r.broken];
    }
    return take(lo > 0 ? lerpPose(from, to, lo) : from, stopped.filter((b) => !had.has(b.text)));
  }

  /** Measure a pose for a search (a rule counts a hair before its limit). `hold` keeps a hand at a place in the world. */
  read(p: Pose, hold?: Pair<V3 | null>): Reading {
    this.solve(p, hold);
    this.hair = -0.002;
    const reading = this.measure(p);
    this.hair = 0.002;
    return reading;
  }

  /** Take a pose: the body is left in it, and its hands are written down where the arms brought them. */
  adopt(p: Pose, hold?: Pair<V3 | null>): Reading {
    this.solve(p, hold);
    const reading = this.measure(p);
    this.settle(p);
    this.last = clonePose(p);
    return reading;
  }

  /** How far a hand held at a place fell short of it in the last solve, in metres. */
  handShort(k: number): number {
    return this.miss.hand[k];
  }

  /**
   * A pose to go to, by name, as the moves that lead to it in order (the weight goes over a foot before the other
   * is lifted). Each is only a wish: `tryMove` takes the body as far toward it as the rules let.
   */
  preset(name: string): Pose[] {
    const p = clonePose(this.standing);
    const chest = this.bones.get('Spine2')!;
    const handsAt = (world: (k: number, shoulder: V3) => V3) => {
      this.solve(p);
      SIDES.forEach((s, k) => {
        const w = world(k, this.at(`${s}Arm`));
        p.handWorld[k].copy(w);
        p.hand[k].copy(chest.worldToLocal(w.clone()));
        p.hang[k] = false;
      });
    };
    const reach = this.arms[0].l1 + this.arms[0].l2;
    if (name === 'squat') {
      p.hips.y -= 0.3;
      p.hips.z -= 0.17;
      p.lean = 0.75;
      handsAt((k, s) => new THREE.Vector3(OUT[k] * 0.14, s.y - 0.05, s.z + reach * 0.8));
    } else if (name === 'bend') {
      p.hips.z -= 0.12;
      p.hips.y -= 0.02;
      p.lean = 1.35;
      handsAt((k, s) => new THREE.Vector3(OUT[k] * 0.15, s.y - reach * 0.93, s.z + 0.05));
    } else if (name === 'reach up') {
      // Forward first, then up: straight up from hanging would take the hands through the chest.
      handsAt((k, s) => new THREE.Vector3(OUT[k] * 0.2, s.y - 0.05, s.z + reach * 0.8));
      const ahead = clonePose(p);
      handsAt((k, s) => new THREE.Vector3(OUT[k] * 0.23, s.y + reach * 0.9, s.z + 0.08));
      this.solve(this.last);
      return [ahead, p];
    } else if (name === 'reach forward') {
      handsAt((k, s) => new THREE.Vector3(OUT[k] * 0.15, s.y - 0.02, s.z + reach * 0.92));
    } else if (name === 'one leg') {
      p.hips.x = p.foot[0].x;
      p.hips.y -= 0.04;
      const lifted = clonePose(p);
      lifted.foot[1].y += 0.22;
      lifted.foot[1].z += 0.12;
      this.solve(this.last);
      return [p, lifted];
    }
    this.solve(this.last);
    return [p];
  }
}

const VOLUME_NAMES: Record<string, string> = {
  Hips: 'pelvis',
  Spine: 'belly',
  Spine1: 'waist',
  Spine2: 'chest',
  Neck: 'neck',
  Head: 'head',
  LeftUpLeg: 'left thigh',
  RightUpLeg: 'right thigh',
  LeftLeg: 'left shin',
  RightLeg: 'right shin',
  LeftFoot: 'left foot',
  RightFoot: 'right foot',
};
