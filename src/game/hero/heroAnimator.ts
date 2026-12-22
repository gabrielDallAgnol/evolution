import * as THREE from 'three';
import { GAIT_SPEED } from './gaitClips';
import { BUILD_TRIED, applyBuild } from './bodySkeleton';
import { skeletonFit } from './bodySkeleton';
import type { AnimState } from '../../engine/types';
import { clipNameForState, type ImportedGlbCharacter } from '../../engine3d/glbLoader';
import { BackBend } from './backBend';
import { ARM, BodyCollider, PART, discOf, samplePoints, shown, type Contact, type Disc } from './bodyCollider';
import { BodyLife } from './bodyLife';
import { InertialBlend } from '../../engine3d/inertialBlend';
import { Limb, limitSwingTwist, rotateBoneWorld, setBoneWorldQuaternion, type JointMemory } from './ik';

/**
 * Animates the hero model directly, in six passes each frame:
 *
 *  1. **Movement** blends a stance's idle, walk and run by speed, with walk and run kept in
 *     step so feet do not slide. Changing stance cross-fades from one set of clips to another.
 *  2. **Actions & tool holds** fade in over movement. The body is split at the waist: a full-body
 *     action takes both halves, an upper-body one (block, hold_axe, etc.) leaves the legs walking.
 *  3. **Posture** on top of the clips: lean into turns, a crouch, a forward lean, falling
 *     over, feet placed on and aligned to the ground they are over, the head turned to look.
 *  4. **Reaching**: either hand brought to a point in the world or on the body, with the palm
 *     turned to face it; the body goes after what the arm alone cannot reach.
 *  5. **Keeping clear**: the arms, whatever a hand holds and the shield on the arm are moved
 *     out of the body and off the things hanging on it. The wrist turns only as far as a wrist can.
 *  6. **Hands**: cascading five-finger poses with thumb opposition and per-tool grip scaling.
 *
 * Passes 3–6 are computed, so they work with any clip and any two-legged character on the
 * same skeleton. Which clips to use is decided outside, in heroBehaviour.ts.
 */

const UPPER_BODY = /(Spine|Neck|Head|Shoulder|Arm|Hand)/;
const UPPER_ONLY_STATES = new Set(['block']);
const STATE_CLIPS = ['attack1', 'attack2', 'attack3', 'roll', 'hit', 'hit_left', 'hit_right', 'knockdown', 'get_up', 'block'];
// (The strikes 0.18: they are recorded, about a second each, and a combo goes from one's follow-through into the next one's
// wind-up; at 0.07 the hands crossed a metre in two frames. bakedMoves.ts GAME_MOVES, scripts/runs/strike-film.js.)
//
// Into an action and out of it are two different things: a blow takes him in 0.06 s, but he does not stand up straight
// again in 0.06 s. With one number for both, a blow ended with the head up 16 cm in two frames and both feet scooting
// under him at 9 to 10 m/s (docs/hero-moves.md, "Struck, thrown and rolling").
const FADE_IN: Record<string, number> = { attack1: 0.18, attack2: 0.18, attack3: 0.18, hit: 0.06, hit_left: 0.06, hit_right: 0.06, knockdown: 0.08, get_up: 0.3, roll: 0.1, block: 0.14 };
const FADE_OUT: Record<string, number> = { attack1: 0.18, attack2: 0.18, attack3: 0.18, hit: 0.28, hit_left: 0.28, hit_right: 0.28, knockdown: 0.3, get_up: 0.35, roll: 0.22, block: 0.14 };
/** How far the hips come down at a full crouch, in metres. */
const CROUCH_DEPTH = 0.53;
const STANCE_FADE_SECONDS = 0.3;
/** A move played once comes in over this long (and goes out over its `fadeOut`, 0.16 s if it has none). */
const PERFORM_IN_SECONDS = 0.1;
/**
 * How one move is joined to the next (docs/hero-moves.md, scripts/runs/joins.js):
 * - `inertial` (as it is): the new move plays whole at once, and the body comes to it from the pose and speed it had
 *   (engine3d/inertialBlend.ts). It is laid over the finished pose, after the layers and the reaches, so that a layer
 *   coming on or going off at a join (a baked move's, a thrown body's) is taken up as well: over the clips alone, a hand
 *   still went 9.5 cm in a frame when a move tried by key began and ended;
 * - `eased` (`?joins=eased`): the two are mixed for a while, the mixture eased in and out;
 * - `crossfade` (`?joins=crossfade`): mixed, going evenly from one to the other, as before 20 December 2026.
 */
type Joins = 'inertial' | 'eased' | 'crossfade';
const JOINS: Joins = ((): Joins => {
  const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('joins');
  return asked === 'eased' || asked === 'crossfade' ? asked : 'inertial';
})();
const INERTIAL = JOINS === 'inertial';
/** A join by inertia takes this many times as long as the cross-fade it stands in for. */
const INERTIA_SECONDS = 1;
/** Into a roll the legs take longer than the rest (0.1 s): in mid-stride a thigh may be 60 degrees from where the roll has it. */
const LEGS_INTO_ROLL = 0.13;
/**
 * Struck in the middle of a stride, his legs come round to the stagger over this long, the rest of him in 0.06 s: with
 * him, they swapped over in three frames, a foot going 45 cm in one. (0.3 and 0.42 s were no better: docs/hero-moves.md.)
 */
const LEGS_INTO_HIT = 0.2;
/** Lying still for this long (s), his arms have come to rest against him and stay as they are. */
const LAIN_STILL = 0.25;
/** A weight that goes evenly from 0 to 1, as the share of the pose it stands for. */
const share = JOINS === 'eased' ? (w: number) => w * w * (3 - 2 * w) : (w: number) => w;
/**
 * The ground speed at which the feet of the recorded walk and run stand still, in m/s (measured
 * on the planted foot). The hero moves faster than either: the stride is drawn out and the
 * steps quickened, between them by exactly as much as it takes for a planted foot not to slide.
 */
const CLIP_SPEED: Record<string, number> = { walk: 1.1, run: 3.0 };
/** A baked stride says itself how fast it goes (its file's `speed`): the game plays it faster or slower from there. */
export function setClipSpeed(name: string, speed: number): void {
  if (speed > 0) CLIP_SPEED[name] = speed;
}
/** How much of that comes from longer strides rather than quicker steps, 0..1. Runners lengthen; walkers quicken. */
const STRIDE_SHARE = { walk: 0.42, run: 0.62 };
/** Fastest the elbow swings round the shoulder-wrist line, in radians per second. */
const ELBOW_SWING_SPEED = 5.5;
/** Natural per-phalanx curl ratios (proximal -> medial -> distal). */
const PHALANX_WEIGHT = [1.0, 0.92, 0.72] as const;
/** How far a wrist bends away from the forearm's line, and how far the forearm turns it, in radians. */
const WRIST_SWING = 1.05;
const WRIST_TWIST = 1.5;
/** How far the forearm rolls by itself, from the elbow down, in radians. */
const FOREARM_ROLL = 1.15;
/** How far the wrist may turn in one frame to carry a held thing clear of the body, in radians. */
const WRIST_DEFLECT = 0.7;
/** The fastest a wrist turns to or from a grip on something, in radians a second. */
const WRIST_PACE = 11;
/**
 * Where along the arm it is tested against the body: on the upper arm (how far down it from
 * the shoulder), on the forearm (how far down it from the elbow), and on the hand (the wrist,
 * then the knuckles and the fingers this far along, in metres).
 */
const ARM_POINTS = [
  { on: 'upper', at: 0.6 },
  { on: 'fore', at: 0 },
  { on: 'fore', at: 0.35 },
  { on: 'fore', at: 0.7 },
  { on: 'hand', at: 0 },
  { on: 'hand', at: 0.07 },
  { on: 'hand', at: 0.13 },
] as const;
/** How thick a hand is, palm to back, in metres. */
const HAND_THICK = 0.034;
/**
 * How far apart the feet land, as a share of the distance between the hip joints: walking,
 * and running. Feet land nearly under the body, closer the faster it goes; the recorded
 * walk and run straddle a line wider than the hips.
 */
const STEP_WIDTH = { walk: 0.95, run: 0.8 };
/** Most a correction to an arm bone may change in one frame, in radians (about 5°: an arm can still be moved 300° a second). */
const FIX_STEP = 0.09;
/** The share of the way a correction goes toward what is wanted each frame, at each of its two stages of easing. */
const FIX_EASE = 0.35;
/** Furthest a held tool is moved out of the shield in one frame, in metres. */
const SHIELD_STEP = 0.03;
/** Gap kept between a held tool and the face of the shield, in metres. */
const SHIELD_GAP = 0.035;
/** How quickly a correction lets go once nothing is in the way, per second. */
const RELEASE_RATE = 10;
/** How far from upright the arms hang at rest, in radians, and the bend kept in the elbow. */
const ARM_HANG = 0.33;
const ELBOW_REST = 0.28;

/** A foot this near its standing height is on the ground, in metres. */
const FOOT_DOWN = 0.04;
/** How far the clips may carry a held foot away before it takes a small step to catch up, in metres: standing or turning on the spot, and moving. */
const FOOT_STRETCH = { still: 0.14, moving: 0.24 };
/** How fast (m/s) the ground under a foot may seem to go down and up, at the edge of a step. */
const GROUND_FALLS = 2.6;
const GROUND_RISES = 4;
/** A hold further than this (m) from where the clips have the foot is no hold: it is forgotten. */
const FOOT_LOST = 0.7;
/** How long that step takes, in seconds. */
const FOOT_STEP_SECONDS = 0.16;
/** How far the body may turn over a held foot before the foot steps round after it, in radians. */
const FOOT_TWIST = 0.7;
/** The furthest a held foot is ever shown turned from under him, in radians. */
const FOOT_TWIST_MOST = 0.95;
/** How high the heel is lifted as a foot goes round on its ball (metres), and the tip of the foot that keeps the ball down (radians). */
const HEEL_UP = 0.03;
const HEEL_TIP = 0.22;
/** A foot the clips carry this many times faster than he goes is being swung forward, wherever its height. */
const SWUNG = 1.5;
/** How high the toes are kept over their standing height as the foot swings past, in metres. */
const TOE_CLEAR = 0.034;
/** How near the line under his middle a held foot may come as he goes sideways, in metres. */
const FOOT_SIDE = 0.05;
/** Where in the stride he sets off: the right foot under him and the left passing it, the moment of a walk nearest to standing. */
const SET_OFF_STRIDE = 0.04;

/** The clips and speeds a stance moves with. Names must exist on the animator (see `has`). */
export interface LocomotionSet {
  idle: string;
  walk: string;
  run: string;
  /** Ground speed the walk and run clips look right at, in m/s. */
  walkSpeed: number;
  runSpeed: number;
  /**
   * `swing`: the arms hang and swing against the legs, worked out each frame, for a stance
   * whose clips were recorded with the arms doing something else (a guard). Default: the clips' arms.
   */
  arms?: 'clip' | 'swing';
  /**
   * How much of the clips' forward lean to take out, 0..1, walking and running. The plain walk
   * and run were recorded as a fighter's advance and charge: 16° forward at a walk, 40° at a
   * run. Someone walking leans a few degrees; someone running with nothing in hand, a little more.
   */
  upright?: { walk: number; run: number };
}

export type Hand = 'left' | 'right';
type FingerPart = 'index' | 'middle' | 'ring' | 'pinky' | 'thumb';

/** How far each finger of a hand is closed, in radians at the base joint. */
export interface HandPose {
  index: number;
  middle: number;
  ring: number;
  pinky: number;
  thumb: number;
  /** How far the thumb swings in across the palm, toward the fingers. */
  thumbIn: number;
  /** Axial opposition roll of the thumb pad toward the fingers. */
  thumbOppose: number;
}

export const HAND_POSES = {
  open: { index: 0.06, middle: 0.08, ring: 0.1, pinky: 0.12, thumb: 0.05, thumbIn: 0.05, thumbOppose: 0.05 },
  /** Natural anatomical cascade: pinky curls slightly more than index. */
  relaxed: { index: 0.28, middle: 0.36, ring: 0.44, pinky: 0.52, thumb: 0.18, thumbIn: 0.28, thumbOppose: 0.25 },
  /** Under something thick and round that lies on the palm. */
  cradle: { index: 0.42, middle: 0.46, ring: 0.5, pinky: 0.52, thumb: 0.12, thumbIn: 0.05, thumbOppose: 0.1 },
  /** Wrapped firmly round a tool handle. */
  grip: { index: 1.08, middle: 1.15, ring: 1.2, pinky: 1.24, thumb: 0.52, thumbIn: 0.92, thumbOppose: 0.55 },
  fist: { index: 1.32, middle: 1.38, ring: 1.42, pinky: 1.45, thumb: 0.68, thumbIn: 0.8, thumbOppose: 0.5 },
  /** Thumb and index closed on something small, the rest tucked gracefully. */
  pinch: { index: 0.72, middle: 1.08, ring: 1.18, pinky: 1.26, thumb: 0.48, thumbIn: 1.02, thumbOppose: 0.62 },
} satisfies Record<string, HandPose>;
export type HandPoseName = keyof typeof HAND_POSES;

/** One finger joint: its bone, its resting rotation, and the axes it closes about, in its own frame. */
interface FingerJoint {
  bone: THREE.Bone;
  rest: THREE.Quaternion;
  curl: THREE.Vector3;
  /** Only the thumb's first joint swings in across the palm and rolls into opposition. */
  swing: THREE.Vector3 | null;
  oppose: THREE.Vector3 | null;
  part: FingerPart;
  phalanx: 0 | 1 | 2;
}

export interface ReachSpec {
  hand: Hand;
  /** Where the wrist should go. */
  target: THREE.Vector3;
  /**
   * What `target` is measured in. `world` (the default) for things out in the world; `torso`
   * for places on or around the hero's own body, which then stay right however the hero
   * leans, crouches or moves this frame.
   */
  space?: 'world' | 'torso';
  /** 0..1 */
  weight: number;
  /** Direction the palm should face, in the world (or torso space when `space === 'torso'`). Omit to keep the clip's hand angle. */
  palm?: THREE.Vector3;
  /**
   * With `palm`: which way the fingers point, in the same space (only its part square to the palm counts).
   * Omit for fingers up along the palm, or ahead when the palm faces up or down. A hand taking something
   * small points its fingers at it; left to point up, a hand picking a berry from the side stood upright,
   * palm out, like a sign to stop.
   */
  fingers?: THREE.Vector3;
  /**
   * How the hand itself should be turned (the hand bone's orientation), in the same space as
   * `target`: to line a held tool up with where it hangs. The wrist goes as far as it can.
   */
  grip?: THREE.Quaternion;
  /** 0..1: how much of `grip` to take. Default 1. */
  gripWeight?: number;
  /**
   * False for a target that rides on the hero's own body (a thing carried against the chest):
   * the chest and back do not go after it, since turning them moves it. Default true. A number, 0..1, is how much
   * of their range they may use: for going from one to the other over a moment, not in a frame.
   */
  follow?: boolean | number;
  /**
   * A hand only resting somewhere (on a knee, on the ground beside it): the body does not go after it
   * and it does not count as a second reach for placing the body, so it can come and go without the
   * other arm moving. Default false.
   */
  resting?: boolean;
  /**
   * A hand taking hold of something: keeping the arm out of the body may move the elbow and shoulder but not the
   * hand, which is put back on `target` afterwards. (Turned away at the shoulder, a hand going for an axe at waist
   * height grazed the ribs with the upper arm and was carried 17 cm off it, so it was never taken: 20 December 2026.)
   * A real upper arm presses a little into the side; it does not pull the hand off what it is taking. Default false.
   */
  firm?: boolean;
  /**
   * For a baked move (`asBaked`), the only reach it takes: the hand moved from where the move has it by this much, in
   * the world, by `weight` (`target` is not used). So that a lift made for a log lying just so takes a log lying a
   * little higher, lower or to one side. Its turn is kept as the move has it.
   */
  shift?: THREE.Vector3;
  /**
   * With `shift`: where the middle of the palm is to be, in the world. The shift is then worked out here, from where the
   * palm is in this frame with everything else done to him, and written into `shift` (no longer than `most`), and the hand
   * goes `share` of it.
   */
  palmTo?: { at: THREE.Vector3; most: number; share: number };
  /**
   * Taken during a baked move as well (`asBaked`): the wrist drawn from where the move has it toward `target` by
   * `weight`, its turn kept as the move has it. For a hand that must arrive on a thing the move did not quite reach.
   */
  baked?: boolean;
  /**
   * The point of the hand that is to arrive on `target`, in the hand bone's own space: where
   * the palm holds a handle. Omit for the wrist.
   */
  at?: THREE.Vector3;
  /**
   * With `grip` and `at`: the hand is turned exactly as the grip says and its point put exactly on the target, in this
   * frame, the elbow placed and the forearm rolled for whatever asks least of the wrist, with nothing eased. For a
   * tool that must arrive just so in a fast swing (strikeAim.ts): the usual way seeks comfort and comes late. The
   * wrist's range still holds: what it cannot give is left short (`wristShort`).
   */
  exact?: boolean;
  /**
   * 0..1: how nearly what the hand holds is in the place it is being put, or still in the
   * place it is being taken from. A tool sliding into its loop lies against the body, so it
   * is kept out of the body less and less as it goes home.
   */
  seat?: number;
}

export type HoldStyle = 'none' | 'axe' | 'pick' | 'hammer';

export interface AnimatorFrame {
  dt: number;
  state: AnimState;
  comboStep: number;
  /** Progress through the current combat action, 0..1 (from the game's state machine). */
  time01: number;
  /** Where the hero stands (drawn position) and faces. */
  position: THREE.Vector3;
  yaw: number;
  /** Horizontal velocity in the world. */
  velocity: THREE.Vector3;
  /** Height of the walkable ground at a world point near the hero's feet, or null off the edge. */
  groundAt: (x: number, z: number) => number | null;
  /** World point to look at, or null to look straight ahead. */
  lookAt: THREE.Vector3 | null;
  /**
   * True when the hero is attending to that point (something being used): the head turns fully.
   * False for idle glancing (where the camera looks): the head turns part of the way, and only
   * for things roughly ahead.
   */
  lookFocused: boolean;
  reaches: ReachSpec[];
  /** 0 standing .. 1 fully crouched. The feet stay where they are and the knees bend. */
  crouch: number;
  /** Forward bend at the waist, in radians. */
  leanForward: number;
  /** Turn of the chest about the upright axis, in radians; positive turns toward the hero's left. */
  twist: number;
  /** Which reaction to a blow plays while `state` is 'hit' (by the side it came from); 'hit' when left out or not loaded. */
  hitClip?: 'hit' | 'hit_left' | 'hit_right';
  /** 0 upright .. 1 flat on the back. */
  fall: number;
  /**
   * Knocked down by the recordings: which of the two is on and how far through it he is, 0..1. The whole body is the
   * recording's (nothing is laid over it). Without it, `fall` tips him over backward about his heels.
   */
  down?: { clip: 'knockdown' | 'get_up'; time01: number } | null;
  /** Where each ankle goes, in the world, when the feet are on something other than the ground (a ladder), or held to it by what he does. With `holds` (`set` when they stand there, `coming` on their way), his own hold on the ground has them from there afterwards. */
  feet?: { left: THREE.Vector3; right: THREE.Vector3; weight: number; holds?: 'set' | 'coming'; turns?: { left: THREE.Quaternion; right: THREE.Quaternion } };
  /** With `feet`: how far the hips are moved over them, in the world. */
  hipShift?: THREE.Vector3;
  /**
   * The whole trunk at work, in radians: how the hips are turned (left is positive) and tipped, how the
   * chest is tipped (to the hero's right is positive), and a nod. `twist` is then the chest's turn as it
   * ends up, hips and all, and the head keeps looking where it was looking however the body goes.
   */
  trunk?: { hipTurn: number; hipTilt: number; tilt: number; nod: number };
  /** A tool is being swung by reaches: what must get out of the way does so fast. */
  swinging?: boolean;
  /** How hard he is breathing from what he has just done, 0 rested .. 1 winded. */
  exertion?: number;
  /** How badly hurt, 0..1: the breath is slower and deeper for it. */
  hurt?: number;
  /** How much of his standing is the clip `ready` (bearing.ts), above and below the waist, 0..1. */
  ready?: { upper: number; lower: number };
  /** Optional procedural working-tool hold posture when no `hold_<tool>` clip exists yet. */
  holdStyle?: HoldStyle;
  /** Called right when a foot plants during walk/run, with the planted foot's world position and 0..1 speed. */
  onFootstep?: (footPos: THREE.Vector3, speed01: number, foot: Hand) => void;
}

interface Half {
  upper: THREE.AnimationAction;
  lower: THREE.AnimationAction;
  duration: number;
}

interface Performance {
  name: string;
  /** Progress 0..1 */
  t: number;
  duration: number;
  upperOnly: boolean;
  weight: number;
  /** 0..1: how much of the pose is the clip's, the rest the movement's (standing): a recorded bend made shallower. */
  strength: number;
  /** Seconds it fades out over at its end. Default 0.16. */
  fadeOut?: number;
  /** How fast it goes on: 1 as made, 0 held where it is (a hand settling on a thing before taking its weight). */
  rate: number;
  /** A share of it that it goes no further than until let go (`stopAt(null)`): a moment the game must see as it is. */
  until?: number;
}

/**
 * A foot's hold on the ground. What is kept is how far the foot is shown from where the clips have it (`off`), never a
 * share of the way to a fixed place: so taking hold, letting go and stepping all begin from the foot as it is seen,
 * and none of them can move it in one frame.
 */
interface FootHold {
  /** Held where it is, at `pos` in the world, turned to `heading`. */
  active: boolean;
  pos: THREE.Vector3;
  heading: number;
  /** How far the foot is shown from the clips' foot, along the ground, and how far it is turned from it (radians). */
  off: THREE.Vector3;
  twist: number;
  /** A small step home, 0..1, or -1 when none, and what it started from. */
  step: number;
  from: THREE.Vector3;
  twistFrom: number;
  /** Raised by this much, eased, so that a foot on its way past does not brush the ground. */
  lift: number;
  /** How much it is up on its ball, going round on it, 0..1. */
  spin: number;
  /** Given to this hold by a strike (`feet.holds`), last frame. */
  handed: boolean;
  /** Where the clips had the foot last frame, to know how fast they are carrying it. */
  raw: THREE.Vector3;
}
const footHold = (): FootHold => ({
  active: false,
  pos: new THREE.Vector3(),
  heading: 0,
  off: new THREE.Vector3(),
  twist: 0,
  step: -1,
  from: new THREE.Vector3(),
  twistFrom: 0,
  lift: 0,
  spin: 0,
  handed: false,
  raw: new THREE.Vector3(),
});

interface HandRig {
  limb: Limb;
  /** Which way the fingers and the palm point, in the hand bone's own frame (from the T-pose). */
  fingers: THREE.Vector3;
  palm: THREE.Vector3;
  /** The hand's rotation on the forearm with the wrist straight (from the T-pose). */
  rest: THREE.Quaternion;
  /** The arm's parts of the body, to leave out when testing the arm against the body. */
  own: number;
  /** The same and the shoulder it hangs from: left out for the upper arm and forearm, which join it. */
  whole: number;
  /** How thick the arm is at each of ARM_POINTS, measured from the mesh, in metres. */
  radii: number[];
  /**
   * How deep the body's shapes say each of ARM_POINTS is with the arm hanging at rest, where
   * the real mesh has it clear: the shapes are ovals round clothes that are not oval, and
   * they are widest just where the arm hangs. That much is taken off what they say.
   */
  slack: number[];
  /** Shoulder to wrist with the arm straight, in metres. */
  length: number;
  /** How the wrist last turned and bent, so it keeps going the same way round. */
  wrist: JointMemory;
  /** The collar bone, which carries the shoulder joint. */
  collar: THREE.Bone | null;
}

/** Something rigid riding on an arm: a tool in the hand, a shield on the forearm. */
interface Rider {
  object: THREE.Object3D;
  /** Points spread over it, in its own space. */
  points: Float32Array;
  /** Held in the hand, so the wrist can turn it; otherwise strapped to the forearm. */
  inHand: boolean;
  /** A thing strapped to the forearm is flat: its disc, which what the other hand holds must stay on one side of. */
  disc: Disc | null;
}

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _yawQ = new THREE.Quaternion();
const _leanQ = new THREE.Quaternion();
const _strideDir = new THREE.Vector3();
const _euler = new THREE.Euler();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _p = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _centre = new THREE.Vector3();
const _radial = new THREE.Vector3();
const _offset = new THREE.Vector3();
const _elbow = new THREE.Vector3();
const _natural = new THREE.Vector3();
const _target = new THREE.Vector3();
const _footPos = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q3 = new THREE.Quaternion();
const _q4 = new THREE.Quaternion();
const _w = new THREE.Vector3();
const _s = new THREE.Vector3();
const _n = new THREE.Vector3();
const _hit = new THREE.Vector3();
const _arm = new THREE.Vector3();
const _identityQ = new THREE.Quaternion();
const _contact: Contact = { depth: 0, normal: new THREE.Vector3(), bone: '' };
const _contact2: Contact = { depth: 0, normal: new THREE.Vector3(), bone: '' };
const UP = new THREE.Vector3(0, 1, 0);
const _clipArm = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];

const smooth = (current: number, target: number, rate: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-rate * dt));

/** Something on its way to where it is wanted, with the speed it has kept. */
interface Glide {
  x: number;
  v: number;
}
const glide = (): Glide => ({ x: 0, v: 0 });
const isMiddleKnuckle = (o: THREE.Object3D) => /Middle1$/.test(o.name);

/**
 * Move it on by `dt` toward `target`: a critically damped spring, solved and not stepped. It starts from the speed it
 * has, where `smooth` is at its fastest on the first frame: the head went from still to 90° a second in one frame for a
 * glance, and to 277° for a thing being used, and then crept the rest of the way.
 */
function glideTo(g: Glide, target: number, rate: number, dt: number): void {
  const e = Math.exp(-rate * dt);
  const off = g.x - target;
  const t = (g.v + rate * off) * dt;
  g.x = target + (off + t) * e;
  g.v = (g.v - rate * t) * e;
}

export class HeroAnimator {
  private clips = new Map<string, Half>();
  private stateWeight = new Map<string, number>();
  private stateTime = new Map<string, number>();
  private performance: Performance | null = null;

  private set: LocomotionSet;
  private previousSet: LocomotionSet | null = null;
  private setBlend = 1;
  private holdClip: string | null = null;
  private holdClipWeight = 0;
  private holdStyleWeight = 0;
  /** The time of the standing move, which does not run evenly, and of anything else that loops, which does. */
  private idleClock = 0;
  private loopClock = 0;
  /** Shared phase of the walk and run cycles, 0..1. */
  private stride = 0;
  private prevStride = 0;
  private speed = 0;

  private bones = new Map<string, THREE.Bone>();
  /** The pose the clips produced this frame, before any adjustment: every bone's rotation, and the hips' position. */
  private boneList: THREE.Bone[] = [];
  private clipPose = new Float32Array(0);
  private clipHips = new THREE.Vector3();
  private hasClipPose = false;
  /** What is left of the last join, laid over the clips (JOINS). */
  private inertia: InertialBlend | null = null;
  private legs: { foot: THREE.Bone; toe: THREE.Bone | null; limb: Limb }[] = [];
  private hands = new Map<Hand, HandRig>();
  private hips: THREE.Bone | null = null;

  /** The torso's own space: world from torso, and back. */
  private torsoMatrix = new THREE.Matrix4();
  private torsoInverse = new THREE.Matrix4();
  /** Height of the hip joint above the feet when standing straight (from the T-pose). */
  private hipHeight = 0.68;
  /** Distance between the two hip joints (from the T-pose). */
  private hipWidth = 0.2;
  /** Which side of the shield what the other hand holds was last kept to. */
  private shieldSide = 0;
  private frame = 0;
  private elbowFrame = new Map<Hand, number>();
  private fingers = new Map<Hand, FingerJoint[]>();
  private handTarget = new Map<Hand, HandPose>();
  private handNow = new Map<Hand, HandPose>();
  private handGripScale = new Map<Hand, number>();
  /** Off only for comparing against the plain solve. */
  steerElbows = true;
  /** For checks: what keeping clear did this frame. */
  debug = { side: 0, restored: { left: false, right: false }, raw: { left: 0, right: 0 }, after: { left: 0, right: 0 } };
  /** How a tool is turned at the wrist when carried on the move beside a shield, in radians: over to the right, and forward and down. */
  carry = { tilt: 0.6, drop: 0 };
  private carryShare = 0;
  /** Off only for comparing: the held tool is not kept out of the shield. */
  keepClearOfShield = true;
  /** For checks: set to an array to have every contact found while keeping clear written into it. */
  trace: string[] | null = null;
  /** Where a firm reach (ReachSpec.firm) has each hand this frame, and how much. */
  private firm = { left: { target: new THREE.Vector3(), weight: 0 }, right: { target: new THREE.Vector3(), weight: 0 } };
  /** Off only for comparing: leaves arms and held things wherever the clips and reaches put them. */
  keepClearOfBody = true;
  /**
   * A baked move is playing (bakedMoves.ts): its pose is kept as the pose lab made it, every bone and finger, and the
   * layers made for the recorded clips (straightening the back, the game's lean and twist, the head's turn, a tool's
   * carry, clearing the arms, the hand shapes) are not laid over it. Each of them moved the arms or fingers the lab
   * had kept out of the log (scripts/runs/log-contact.js).
   */
  asBaked = false;
  /**
   * `?gait=<name>` (game.ts): a walk and run put on him to be seen as made. While he only stands, walks or runs, with
   * no hand reaching, nothing is laid over the clips: no narrowing or lengthening of the step, no look of the head, no
   * way of carrying, no keeping the arms clear, no shaping of the fingers, no fitting of the feet to the ground, no
   * leaning of the whole body into a turn or a start. scripts/runs/gait-layers.js measures what is left. `?plain`
   * does the same for his own walk and run.
   */
  gaitAsMade = false;
  /** `?strike=<name>` (game.ts): strikes put on him to be seen as made: nothing is laid over a strike while it plays. */
  strikeAsMade = false;
  private plainGait = false;
  /** How far a wrist bends away from the forearm's line, and how far the forearm turns it, in radians. */
  wrist = { swing: WRIST_SWING, twist: WRIST_TWIST };
  /** For checks: how far short of the wanted turn the wrist stopped on each hand's last reach, in radians. */
  wristShort = { left: 0, right: 0 };
  /** The body as solid shapes, measured from the mesh; things hanging on the hero rest against it. */
  collider!: BodyCollider;
  private torsoQ = new THREE.Quaternion();
  private riders = new Map<Hand, Rider>();
  private obstacles: Rider[] = [];
  private ignored = new Map<Hand, THREE.Object3D>();
  /** How far each hand is into a reach that ends with the hand on something, 0..1, this frame. */
  private touching = { left: 0, right: 0 };
  private clipHandAt = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  /** How each wrist was turned the last time it held to a grip, and in which update. */
  private wristWas = { left: { turn: new THREE.Quaternion(), frame: -9 }, right: { turn: new THREE.Quaternion(), frame: -9 } };
  /** Where a palm was before a baked move's hand is sent to its place (ReachSpec.palmTo). */
  private readonly palmWas = new THREE.Vector3();
  private clipHandWay = { left: new THREE.Quaternion(), right: new THREE.Quaternion() };
  /** How the clips have each hand turned on its forearm, before anything reaches. */
  private clipHandTurn = { left: new THREE.Quaternion(), right: new THREE.Quaternion() };
  /** The point of each hand that a reach is landing on something this frame (in the hand bone's own space), if any. */
  private landing: { left: THREE.Vector3 | null; right: THREE.Vector3 | null } = { left: null, right: null };
  private seated = { left: 0, right: 0 };
  /** For checks: how far beyond the arm's comfortable reach each hand's target still was, in metres. */
  reachLack = { left: 0, right: 0 };
  /** Off only for comparing: the arm alone goes after what is reached for. */
  followReaches = true;
  /** What keeping clear added to each arm bone last frame, so it lets go gradually. */
  private armFix = new Map<Hand, [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion]>();
  private rawDepth = { left: 0, right: 0 };
  private armSoft = {
    left: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()],
    right: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()],
  };
  private armBefore = {
    left: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()],
    right: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()],
  };
  /** The arm bones' rotations with the arms hanging at the sides, per side: shoulder, arm, forearm, hand. */
  private armHang = new Map<Hand, Array<{ bone: THREE.Bone; hang: THREE.Quaternion }>>();
  private armSwing = 0;
  /** The share of the clips' forward lean being taken out now, and how much of the legs is walking or running. */
  private upright = 0;
  /** How much longer than the clips' the strides are. */
  private reachOut = 1;
  /** The lean the clips give each length of the back, hips to head, evened out over a few strides. */
  private backLean: number[] | null = null;
  private moveLower = 1;
  private moveShare = 1;
  private runShare = 0;
  private load = new Map<Hand, number>();
  private loadNow = { left: 0, right: 0 };
  /** Which way each elbow pointed from its shoulder-wrist line last frame, in the hero's space. */
  private elbowDir = new Map<Hand, THREE.Vector3>();

  private lean = new THREE.Vector2();
  private lastYaw = 0;
  private turnRate = 0;
  private lastVelocity = new THREE.Vector3();
  private lastPos = new THREE.Vector3();
  /** Where the head and the neck are turned to look, in radians, and how much of it is laid on: each on its own spring. */
  private look = { yaw: glide(), pitch: glide(), neckYaw: glide(), neckPitch: glide(), weight: glide() };
  /** Which way the face points, in the head bone's own frame (from the T-pose). */
  private faceAhead = new THREE.Vector3(0, 0, 1);
  /** Breath, and the swing of chest, head and arms as he starts and stops. */
  readonly life: BodyLife;
  private footWeight = 1;
  private slopeDrop = 0;
  /** Standing ankle height above the ground, measured in bind pose, to keep running soles from sinking under the floor. */
  private footRestY = 0.08;
  /** The same for the joint at the root of the toes. */
  private toeRestY = 0.025;
  /** How each foot is turned standing flat, for someone facing down +z. */
  private flatFeet: THREE.Quaternion[] = [];
  /** Each foot's hold on the ground while he stands, walks and runs (`holdFoot`). */
  private footLock: FootHold[] = [footHold(), footHold()];
  /** Where the clips have each foot this frame, and the ground under it (`placeFeet`). */
  private footTargets = [0, 1].map(() => ({ position: new THREE.Vector3(), offset: 0, sloped: false, normal: new THREE.Vector3() }));
  /** He has set off and his stride has been put to its first step: not again until he has stopped. */
  private setOff = false;

  constructor(private glb: ImportedGlbCharacter) {
    glb.mixer.stopAllAction();
    glb.root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) this.bones.set(obj.name.replace(/^mixamorig:?/, ''), obj as THREE.Bone);
    });
    this.life = new BodyLife(this.bones);
    this.boneList = [...this.bones.values()];
    this.clipPose = new Float32Array(this.boneList.length * 4);
    for (const clip of glb.clips) this.addClip(clip);
    for (const name of STATE_CLIPS) {
      this.stateWeight.set(name, 0);
      this.stateTime.set(name, 0);
    }
    this.set = { idle: 'idle', walk: 'walk', run: 'run', walkSpeed: 1.8, runSpeed: 4.6 };

    const bone = (name: string) => this.bones.get(name) ?? null;
    this.hips = bone('Hips');
    for (const side of ['Left', 'Right']) {
      const [up, leg, foot] = [bone(`${side}UpLeg`), bone(`${side}Leg`), bone(`${side}Foot`)];
      if (up && leg && foot) this.legs.push({ foot, toe: bone(`${side}ToeBase`), limb: new Limb(up, leg, foot) });
    }

    // In the T-pose the arms run along X and the palms face the ground: read the hand axes there.
    this.inBindPose(() => {
      if (this.hips) this.hipHeight = this.hips.getWorldPosition(new THREE.Vector3()).y;
      if (this.legs.length === 2) {
        this.hipWidth = this.legs[0].limb.root.getWorldPosition(new THREE.Vector3()).distanceTo(this.legs[1].limb.root.getWorldPosition(new THREE.Vector3()));
        this.footRestY = 0.5 * (this.legs[0].foot.getWorldPosition(new THREE.Vector3()).y + this.legs[1].foot.getWorldPosition(new THREE.Vector3()).y);
        const toes = this.legs.flatMap(({ toe }) => (toe ? [toe.getWorldPosition(new THREE.Vector3()).y] : []));
        const head = bone('Head');
        if (head) this.faceAhead.applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()).invert());
        for (const { foot, limb } of this.legs) this.legBones.add(limb.root).add(limb.mid).add(foot);
        const facing = this.glb.root.getWorldQuaternion(new THREE.Quaternion()).invert();
        this.flatFeet = this.legs.map(({ foot }) => foot.getWorldQuaternion(new THREE.Quaternion()).premultiply(facing));
        if (toes.length) this.toeRestY = toes.reduce((sum, y) => sum + y, 0) / toes.length;
      }
      for (const side of ['Left', 'Right'] as const) {
        const [arm, fore, hand] = [bone(`${side}Arm`), bone(`${side}ForeArm`), bone(`${side}Hand`)];
        if (!arm || !fore || !hand) continue;
        const inverse = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
        this.hands.set(side === 'Left' ? 'left' : 'right', {
          limb: new Limb(arm, fore, hand),
          fingers: new THREE.Vector3(side === 'Left' ? 1 : -1, 0, 0).applyQuaternion(inverse),
          palm: new THREE.Vector3(0, -1, 0).applyQuaternion(inverse),
          rest: hand.quaternion.clone(),
          own: side === 'Left' ? ARM.left : ARM.right,
          whole: side === 'Left' ? ARM.leftWhole : ARM.rightWhole,
          radii: [],
          slack: [],
          wrist: { way: 0, bend: new THREE.Vector3() },
          length: 0.4,
          collar: null,
        });

        // Finger joints, when the hands have them. Each closes toward the palm, about the axis
        // that lies across the finger; the thumb's first joint also swings and rolls into opposition.
        const palmNormal = new THREE.Vector3(0, -1, 0);
        const along = new THREE.Vector3(side === 'Left' ? 1 : -1, 0, 0);
        const joints: FingerJoint[] = [];
        const FINGERS: Array<[string, FingerPart]> = [
          ['Index', 'index'],
          ['Middle', 'middle'],
          ['Ring', 'ring'],
          ['Pinky', 'pinky'],
          ['Thumb', 'thumb'],
        ];
        for (const [finger, part] of FINGERS) {
          const chain = [1, 2, 3].map((i) => bone(`${side}Hand${finger}${i}`)).filter((b): b is THREE.Bone => b !== null);
          const direction = new THREE.Vector3();
          chain.forEach((b, i) => {
            const here = b.getWorldPosition(new THREE.Vector3());
            if (chain[i + 1]) direction.subVectors(chain[i + 1].getWorldPosition(new THREE.Vector3()), here).normalize();
            const toLocal = b.getWorldQuaternion(new THREE.Quaternion()).invert();
            const curl = new THREE.Vector3().crossVectors(direction, palmNormal).normalize().applyQuaternion(toLocal);
            let swing: THREE.Vector3 | null = null;
            let oppose: THREE.Vector3 | null = null;
            if (part === 'thumb' && i === 0) {
              // About the palm's normal, in whichever sense carries the thumb toward the fingers.
              const sense = Math.sign(new THREE.Vector3().crossVectors(palmNormal, direction).dot(along)) || 1;
              swing = palmNormal.clone().multiplyScalar(sense).applyQuaternion(toLocal);
              // Roll around the thumb's own shaft so the thumb pad turns to face the index/middle fingers.
              oppose = direction.clone().multiplyScalar(-sense).applyQuaternion(toLocal);
            }
            joints.push({ bone: b, rest: b.quaternion.clone(), curl, swing, oppose, part, phalanx: Math.min(2, i) as 0 | 1 | 2 });
          });
        }
        if (joints.length) this.fingers.set(side === 'Left' ? 'left' : 'right', joints);
      }
      this.measureShapes();
    });
    // The arms hanging at the sides, for the standing pose and for arms that swing by themselves.
    this.inBindPose(() => {
      this.lowerArms();
      this.measureSlack();
      for (const side of ['Left', 'Right'] as const) {
        const chain = [`${side}Shoulder`, `${side}Arm`, `${side}ForeArm`, `${side}Hand`].map(bone).filter((b): b is THREE.Bone => b !== null);
        this.armHang.set(side === 'Left' ? 'left' : 'right', chain.map((b) => ({ bone: b, hang: b.quaternion.clone() })));
      }
      const [hips, spine, spine1, spine2, left, right] = ['Hips', 'Spine', 'Spine1', 'Spine2', 'LeftUpLeg', 'RightUpLeg'].map(bone);
      if (hips && spine && spine1 && spine2 && left && right) this.backBend = new BackBend(hips, spine, spine1, spine2, [left, right]);
    });
  }

  /** In the bind pose: fit the body's shapes to the mesh that is on now, and size the arms' test points from them. */
  private measureShapes(): void {
    this.collider = new BodyCollider(this.glb.root, this.bones);
    for (const [hand, rig] of this.hands) {
      const side = hand === 'left' ? 'Left' : 'Right';
      // The upper arm lies against the chest by nature (and its sleeve is wide): only its
      // core is kept out of the body. The forearm is tested at nearly its full thickness.
      rig.radii = ARM_POINTS.map((p) =>
        p.on === 'hand' ? HAND_THICK : p.on === 'upper' ? this.collider.thickness(`${side}Arm`, p.at) * 0.4 : this.collider.thickness(`${side}ForeArm`, p.at) * 0.85
      );
      const [a, b, c] = [rig.limb.root, rig.limb.mid, rig.limb.end].map((joint) => joint.getWorldPosition(new THREE.Vector3()));
      rig.length = a.distanceTo(b) + b.distanceTo(c);
      rig.collar = this.bones.get(`${side}Shoulder`) ?? null;
    }
  }

  /** With the arms hanging at the sides: what the shapes report there is their own error, at each point of the arm. */
  private measureSlack(most = 0.045): void {
    // In this pose the arms are clear of the real body (checked on the mesh).
    this.collider.update();
    for (const rig of this.hands.values()) {
      const { root, mid, end } = rig.limb;
      const [shoulder, elbow, wrist] = [root, mid, end].map((joint) => joint.getWorldPosition(new THREE.Vector3()));
      rig.slack = ARM_POINTS.map(({ on, at }, i) => {
        if (on === 'upper') _p.lerpVectors(shoulder, elbow, at);
        else if (on === 'fore') _p.lerpVectors(elbow, wrist, at);
        else _p.copy(rig.fingers).transformDirection(end.matrixWorld).multiplyScalar(at).add(wrist);
        // (Less is taken off for the hand: it is the hand that goes into a thigh in a swing.)
        return Math.min(this.collider.probe(_p, rig.radii[i], on === 'hand' ? rig.own : rig.whole) + 0.004, on === 'hand' ? 0.03 : most);
      });
    }
  }

  /**
   * The body has changed (a gear tier put another body in the hero's place): fit the shapes
   * that keep arms and gear out of it to the new one. The skeleton is the same, so nothing else moves.
   */
  remeasureBody(): void {
    this.inBindPose(() => this.measureShapes());
    this.inBindPose(() => {
      this.lowerArms();
      // Armour stands off the body and its sleeves and plates are read as part of the trunk: the error is larger.
      this.measureSlack(0.11);
    });
  }

  /** From the T-pose: bring both arms down to hang at the sides, elbows a little bent. */
  private lowerArms(): void {
    const turn = (boneName: string, axis: THREE.Vector3, angle: number) => {
      const b = this.bones.get(boneName);
      if (b) rotateBoneWorld(b, _q.setFromAxisAngle(axis, angle));
    };
    const forward = _v.set(0, 0, 1);
    const side = _v2.set(1, 0, 0);
    turn('LeftArm', forward, -(Math.PI / 2 - ARM_HANG));
    turn('RightArm', forward, Math.PI / 2 - ARM_HANG);
    turn('LeftForeArm', side, -ELBOW_REST);
    turn('RightForeArm', side, -ELBOW_REST);
  }

  /** Say what rides on an arm (a tool in the right hand, a shield on the left forearm), or null for nothing. */
  setRider(hand: Hand, object: THREE.Object3D | null, inHand = true): void {
    if (!object) this.riders.delete(hand);
    else if (this.riders.get(hand)?.object !== object) {
      const points = samplePoints(object, 16);
      this.riders.set(hand, { object, points, inHand, disc: inHand ? null : discOf(points) });
    }
  }

  /** What rides on an arm now, to put back after something else has been in that hand. */
  riderOf(hand: Hand): THREE.Object3D | null {
    return this.riders.get(hand)?.object ?? null;
  }

  /** The rigid things hanging on the body, which the arms go round. Hidden ones are skipped. */
  setObstacles(objects: THREE.Object3D[]): void {
    this.obstacles = objects.map((object) => ({ object, points: samplePoints(object, 8), inHand: false, disc: null }));
  }

  /** A hand on its way to take hold of a hanging thing is allowed to touch it. */
  allowTouch(hand: Hand, object: THREE.Object3D | null): void {
    if (object) this.ignored.set(hand, object);
    else this.ignored.delete(hand);
  }

  /** How heavy the thing in a hand is, in kilograms: a loaded arm swings less. */
  setLoad(hand: Hand, kilograms: number): void {
    this.load.set(hand, kilograms);
  }

  // ---------------------------------------------------------------------------------------
  // Clips
  // ---------------------------------------------------------------------------------------

  /** True when a clip of this name is loaded or was added. */
  has(name: string): boolean {
    return this.clips.has(name);
  }

  /** Register a clip (from a file or made in code), split at the waist so its halves mix separately. */
  addClip(clip: THREE.AnimationClip): void {
    // Exported clips have their first pose a frame in, not at nought. Played from nought, a loop
    // stands still for that frame every time round: a hitch in each stride.
    const start = Math.min(...clip.tracks.map((track) => track.times[0]));
    if (start > 1e-4) {
      clip = clip.clone();
      for (const track of clip.tracks) track.shift(-start);
      clip.duration -= start;
    }
    // (`?build=`, bodySkeleton.ts: a clip that carries every joint's place would put his arms and trunk back as built.)
    const kept = BUILD_TRIED ? clip.tracks.filter((t) => !t.name.endsWith('.scale') && (!t.name.endsWith('.position') || /Hips\.position$/.test(t.name))) : clip.tracks;
    const upper = kept.filter((t) => UPPER_BODY.test(t.name.split('.')[0]));
    const lower = kept.filter((t) => !UPPER_BODY.test(t.name.split('.')[0]));
    const make = (suffix: string, tracks: THREE.KeyframeTrack[]) => {
      const action = this.glb.mixer.clipAction(new THREE.AnimationClip(`${clip.name}:${suffix}`, clip.duration, tracks));
      action.timeScale = 0; // time is set by hand each frame
      action.setEffectiveWeight(0);
      action.play();
      return action;
    };
    // A clip of this name already there is taken out of the mixer first. Left in, it stayed at whatever weight it had
    // when it was replaced, frozen, and was mixed into every pose from then on: a roll replaced by its baked move while
    // it was playing left a crouch laid half and half over everything (found in the owner's browser, 20 December 2026,
    // where the baked moves arrive after play has begun; from a command they arrive before the first frame).
    const old = this.clips.get(clip.name);
    if (old) {
      for (const action of [old.upper, old.lower]) {
        action.stop();
        this.glb.mixer.uncacheAction(action.getClip());
      }
    }
    this.clips.set(clip.name, { upper: make('upper', upper), lower: make('lower', lower), duration: clip.duration });
  }

  /**
   * A calm standing pose made from the T-pose: arms lowered naturally, subtle breathing,
   * shoulder rise, gentle hip weight shift and head micro-motion. Stands in for `idle_calm`
   * until a recorded clip exists.
   */
  makeStandClip(name: string, seconds = 3.6): THREE.AnimationClip {
    const tracks: THREE.KeyframeTrack[] = [];
    this.inBindPose(() => {
      const side = new THREE.Vector3(1, 0, 0);
      const forward = new THREE.Vector3(0, 0, 1);
      const up = new THREE.Vector3(0, 1, 0);
      const turn = (boneName: string, axis: THREE.Vector3, angle: number) => {
        const b = this.bones.get(boneName);
        if (b) rotateBoneWorld(b, _q.setFromAxisAngle(axis, angle));
      };

      // Arms hanging at the sides. Keeping clear moves them out wherever the clothes or a tool
      // on the hip are in the way, so the pose itself need not hold them off the body.
      this.lowerArms();
      turn('Spine', side, 0.03);
      turn('Head', side, 0.03);

      const baseQuats = new Map<THREE.Bone, THREE.Quaternion>();
      for (const b of this.bones.values()) baseQuats.set(b, b.quaternion.clone());
      const baseHips = this.hips ? this.hips.position.clone() : null;

      // Four-phase organic idle cycle: neutral -> inhale/shift right -> mid -> exhale/shift left -> neutral.
      const phases = [0, 0.25, 0.5, 0.75, 1];
      const times = phases.map((p) => p * seconds);
      const perBone = new Map<THREE.Bone, number[]>();
      for (const b of this.bones.values()) perBone.set(b, []);
      const hipsValues: number[] = [];

      for (const p of phases) {
        for (const [b, q] of baseQuats) b.quaternion.copy(q);
        if (this.hips && baseHips) this.hips.position.copy(baseHips);
        this.glb.root.updateMatrixWorld(true);

        const breath = Math.sin(p * Math.PI * 2);
        const shift = Math.sin(p * Math.PI * 2 - 0.8);
        turn('Spine', side, -0.028 * breath);
        turn('Spine1', side, -0.018 * breath);
        turn('Spine', forward, 0.018 * shift);
        turn('LeftShoulder', forward, 0.026 * breath);
        turn('RightShoulder', forward, -0.026 * breath);
        turn('LeftArm', forward, -0.03 * breath);
        turn('RightArm', forward, 0.03 * breath);
        turn('Head', side, 0.022 * breath);
        turn('Head', up, 0.035 * shift);

        for (const b of this.bones.values()) {
          const arr = perBone.get(b)!;
          arr.push(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
        }
        if (this.hips && baseHips) {
          hipsValues.push(baseHips.x + 0.008 * shift, baseHips.y + 0.005 * breath, baseHips.z);
        }
      }

      for (const [b, values] of perBone) {
        tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, values));
      }
      if (this.hips && hipsValues.length) {
        tracks.push(new THREE.VectorKeyframeTrack(`${this.hips.name}.position`, times, hipsValues));
      }
    });
    return new THREE.AnimationClip(name, seconds, tracks);
  }

  /** Change the clips and speeds the hero moves with; the old set fades out. */
  setLocomotion(next: LocomotionSet): void {
    const same = next.idle === this.set.idle && next.walk === this.set.walk && next.run === this.set.run;
    if (!same && INERTIAL) this.inertia?.begin(STANCE_FADE_SECONDS * INERTIA_SECONDS);
    else if (!same) {
      this.previousSet = this.set;
      this.setBlend = 0;
    }
    this.set = next;
  }

  /** Set an optional upper-body hold clip (e.g. `hold_axe`) layered over locomotion when present. */
  setHoldClip(name: string | null, opts: { underReaches?: boolean } = {}): void {
    this.holdClip = name && this.clips.has(name) ? name : null;
    this.holdUnderReaches = !!opts.underReaches;
  }
  /** The hold clip stays while hands reach (onto something carried in both arms): the reach then corrects a pose already near. */
  private holdUnderReaches = false;

  /** Play a clip once by name, over movement. Returns false when no such clip exists. */
  perform(name: string, opts: { upperOnly?: boolean; seconds?: number; strength?: number; fadeOut?: number; keep?: boolean } = {}): boolean {
    const clip = this.clips.get(name);
    if (!clip) return false;
    // `keep`: a clip that goes on from where the one playing ends takes its weight over, with no dip to the stance between.
    const weight = opts.keep && this.performance ? this.performance.weight : 0;
    this.performance = { name, t: 0, duration: opts.seconds ?? clip.duration, upperOnly: opts.upperOnly ?? false, weight, strength: opts.strength ?? 1, fadeOut: opts.fadeOut, rate: 1 };
    return true;
  }

  /** How much of the pose the clip being performed has, 0..1, from now on (see `Performance.strength`). */
  setPerformanceStrength(strength: number): void {
    if (this.performance) this.performance.strength = THREE.MathUtils.clamp(strength, 0, 1);
  }

  /** How fast the clip being performed goes on: 1 as made, 0 holds it where it is, between slows it. */
  setPerformanceRate(rate: number): void {
    if (this.performance) this.performance.rate = Math.max(0, rate);
  }

  /**
   * Let the clip being performed go no further than this share of it until told otherwise (null). The game holds a
   * lift at the moment it takes hold, so that it judges the hands where they are then: on a slow frame the clip went
   * on past it, and the hands were 11 cm up off the log, rising, when they were judged.
   */
  stopAt(share: number | null): void {
    if (this.performance) this.performance.until = share ?? undefined;
  }

  /** Break off the clip being performed, now: the body comes to what he does next over this long, by inertia. */
  giveUp(seconds: number): void {
    if (!this.performance) return;
    this.performance = null;
    this.inertia?.begin(seconds * INERTIA_SECONDS);
    this.givenUp = seconds;
  }
  /** Seconds the join out of a move broken off is to take, until it is made (0 for none). */
  private givenUp = 0;

  /** A clip by name, as added. */
  clipNamed(name: string): THREE.AnimationClip | null {
    const half = this.clips.get(name);
    if (!half) return null;
    return new THREE.AnimationClip(name, half.duration, [...half.upper.getClip().tracks, ...half.lower.getClip().tracks]);
  }

  /** Progress 0..1 of the clip started with `perform`, or null when none is playing. */
  get performing(): number | null {
    return this.performance && this.performance.t < 1 ? this.performance.t : null;
  }

  /**
   * Work out the torso's own space from the bones as they are now: up runs from the hips to
   * the neck, left from the right shoulder to the left. Its origin is where the feet would be
   * if the hero stood straight, so for an upright hero it matches the hero's standing space.
   */
  private measureTorso(): void {
    const neck = this.bones.get('Neck');
    const left = this.hands.get('left')?.limb.root;
    const right = this.hands.get('right')?.limb.root;
    if (!this.hips || !neck || !left || !right) return;
    const hips = this.hips.getWorldPosition(_a);
    const up = _b.subVectors(neck.getWorldPosition(_c), hips).normalize();
    const across = _centre.subVectors(left.getWorldPosition(_radial), right.getWorldPosition(_offset));
    across.addScaledVector(up, -across.dot(up)).normalize();
    const forward = _elbow.crossVectors(across, up);
    this.torsoMatrix.makeBasis(across, up, forward).setPosition(hips.addScaledVector(up, -this.hipHeight));
    this.torsoInverse.copy(this.torsoMatrix).invert();
    this.torsoQ.setFromRotationMatrix(this.torsoMatrix);
  }

  /** An orientation in the torso's own space, in the world, as of the last update. */
  torsoToWorldQuaternion(local: THREE.Quaternion, out: THREE.Quaternion): THREE.Quaternion {
    return out.copy(this.torsoQ).multiply(local);
  }

  /** An orientation in the world, in the torso's own space, as of the last update. */
  worldToTorsoQuaternion(world: THREE.Quaternion, out: THREE.Quaternion): THREE.Quaternion {
    return out.copy(this.torsoQ).invert().multiply(world);
  }

  /** A point in the world, in the torso's own space (see `measureTorso`), as of the last update. */
  worldToTorso(world: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(world).applyMatrix4(this.torsoInverse);
  }

  torsoToWorld(local: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(local).applyMatrix4(this.torsoMatrix);
  }

  /** Where a shoulder joint is right now, in the world. */
  shoulderPosition(hand: Hand, out: THREE.Vector3): THREE.Vector3 | null {
    const shoulder = this.hands.get(hand)?.limb.root;
    return shoulder ? shoulder.getWorldPosition(out) : null;
  }

  /** True when the hero's hands have finger bones to pose. */
  get hasFingers(): boolean {
    return this.fingers.size > 0;
  }

  /** Shape a hand: it eases there over a few frames. Optional `gripScale` adjusts grip closure for thicker/thinner handles. */
  setHandPose(hand: Hand, pose: HandPoseName, gripScale = 1): void {
    this.handTarget.set(hand, HAND_POSES[pose]);
    this.handGripScale.set(hand, gripScale);
  }

  /** Where a point of a hand (in the hand bone's own space) is in the world right now. */
  handPoint(hand: Hand, at: THREE.Vector3 | null, out: THREE.Vector3): THREE.Vector3 | null {
    const bone = this.hands.get(hand)?.limb.end;
    if (!bone) return null;
    return at ? out.copy(at).applyMatrix4(bone.matrixWorld) : bone.getWorldPosition(out);
  }

  /**
   * Where the clips alone have a hand (its wrist), in the torso's own space, as of the last
   * update: the place a hand returns to after a reach, whatever stance it left from.
   */
  clipHand(hand: Hand, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.clipHandAt[hand]);
  }

  /** How the clips alone have a hand turned, in the torso's own space, as of the last update. */
  clipHandFacing(hand: Hand, out: THREE.Quaternion): THREE.Quaternion {
    return out.copy(this.clipHandWay[hand]);
  }

  /** The hand bone, for putting something in it. */
  handBone(hand: Hand): THREE.Bone | null {
    return (this.hands.get(hand)?.limb.end as THREE.Bone) ?? null;
  }

  /** A named bone (without mixamorig prefix), e.g. for attaching secondary cloth or anchors. */
  bone(name: string): THREE.Bone | null {
    return this.bones.get(name) ?? null;
  }

  // ---------------------------------------------------------------------------------------
  // Per frame
  // ---------------------------------------------------------------------------------------

  update(f: AnimatorFrame): void {
    this.frame++;
    this.placeRoot(f);
    this.playClips(f);
    // The mixer only writes a bone when its blended value changes. Everything after this point
    // adjusts bones on top of the clips, so each frame must start again from the clip pose, or
    // an adjustment to a bone the clips hold still (a standing pose) would pile up frame on frame.
    this.restoreClipPose();
    this.glb.mixer.update(0);
    this.rememberClipPose();
    const plain =
      (this.gaitAsMade && (f.state === 'idle' || f.state === 'walk' || f.state === 'run') && f.fall < 0.05 && !f.reaches.some((r) => r.weight > 0.001)) ||
      (this.strikeAsMade && f.state === 'attack' && !f.swinging);
    this.plainGait = plain;
    const baked = this.asBaked || !!f.down;
    // (How far a baked move's hand is moved is no place to reach for. In the frame a lift ended it was taken for one, both
    // arms went for the middle of the world, and the join carried an arm over his head for 0.1 s from there.)
    if (!baked) for (let k = f.reaches.length - 1; k >= 0; k--) if (f.reaches[k].shift) f.reaches.splice(k, 1);
    if (INERTIAL) {
      this.inertia ??= new InertialBlend(this.boneList, this.hips ?? null);
      // (A baked move's layers go off and come on at once.)
      // (Out of a knock-down the layers come back over the same time as the recording gives way: the shortest join asked
      // for in a frame is the one made, and 0.16 s here cut it to that.)
      if ((baked || plain) !== this.wasBaked) this.inertia.begin((f.down ? FADE_IN[f.down.clip] : this.wasDown ? FADE_OUT.get_up : this.givenUp || 0.16) * INERTIA_SECONDS);
      this.givenUp = 0;
      this.wasBaked = baked || plain;
      this.wasDown = !!f.down;
    }
    this.glb.root.updateMatrixWorld(true);

    const thrown = f.state === 'dodge' || f.state === 'hit' || f.fall > 0.05 || !!f.down;
    // (Struck and still on his feet, they hold the ground and step: a stagger slid each of them 90 to 115 cm over it.)
    const reeling = f.state === 'hit' && f.fall <= 0.05 && !f.down;
    this.placeFeet(f, thrown && !reeling ? 0 : 1);
    this.wasReeling = reeling;
    if (baked || plain) {
      this.life.drop(f);
      // A baked move's hands moved by what the game asks (ReachSpec.shift), the arm bent for it, the hand turned as the
      // move has it.
      for (const reach of f.reaches) {
        const rig = (reach.shift || reach.baked) && reach.weight > 0.001 ? this.hands.get(reach.hand) : null;
        if (!rig) continue;
        const end = rig.limb.end;
        end.getWorldQuaternion(_q2);
        if (reach.shift && reach.palmTo) {
          // (Three times: this body's arm bones are a little longer than they are wide, so a hand given back its turn
          // under a bent arm comes back up to 4 degrees off it, and the palm swings by as much as 0.8 cm.)
          const knuckle = end.children.find(isMiddleKnuckle) ?? end;
          reach.shift.set(0, 0, 0);
          _q3.copy(_q2);
          for (let pass = 0; pass < 3; pass++) {
            end.getWorldPosition(_v);
            const middle = _v2.copy(_v).lerp(knuckle.getWorldPosition(_v3), 0.6);
            if (pass === 0) this.palmWas.copy(middle);
            // Where it was, and the share of the way from there to its place.
            const to = _v3.subVectors(reach.palmTo.at, this.palmWas).clampLength(0, reach.palmTo.most);
            if (pass === 0) reach.shift.copy(to);
            rig.limb.reach(_v.add(to.multiplyScalar(reach.palmTo.share).add(this.palmWas).sub(middle)), 1);
            setBoneWorldQuaternion(end, _q3);
          }
          continue;
        }
        rig.limb.reach(reach.shift ? end.getWorldPosition(_v).add(reach.shift) : reach.target, reach.weight);
        setBoneWorldQuaternion(end, _q2);
      }
      this.measureTorso();
      for (const [hand, rig] of this.hands) {
        this.worldToTorso(rig.limb.end.getWorldPosition(_v), this.clipHandAt[hand]);
        this.clipHandTurn[hand].copy(rig.limb.end.quaternion);
      }
      this.lastYaw = f.yaw;
      this.lastVelocity.copy(f.velocity);
      this.lastPos.copy(f.position);
      // (Knocked down with a tool in his hand, the fingers stay round it.)
      if (f.down) this.shapeHands(f.dt);
      this.join(f.dt);
      if (f.down) {
        // And his arms out of him: sitting up, the recording has a forearm 6 cm inside this body's thigh. Over the
        // join and not under it: from lying to getting up it is the join that takes the arm through his legs.
        this.measureTorso();
        this.touching.left = this.touching.right = this.seated.left = this.seated.right = 0;
        this.firm.left.weight = this.firm.right.weight = 0;
        this.landing.left = this.landing.right = null;
        // (Given up again over the middle of getting up: on his feet it has nothing to do but hold the wrists in their
        // range, and left out all at once at the end it dropped a hand 15 cm in a frame.)
        const share = f.down.clip === 'knockdown' ? 1 : 1 - THREE.MathUtils.smoothstep(f.down.time01, 0.3, 0.7);
        if (share > 0) {
          for (const [hand, { limb }] of this.hands) [limb.root, limb.mid, limb.end].forEach((bone, i) => this.armAsMade[hand][i].copy(bone.quaternion));
          // (Lying still, what holds his arms off him stays as it is: with a forearm and its hand both against his hip, each
          // was put right in turn, and the arm trembled by 2 to 4 mm a frame until he rose.)
          this.lainFor = f.down.clip === 'knockdown' && f.down.time01 >= 0.999 ? this.lainFor + f.dt : 0;
          const settled = this.lainFor > LAIN_STILL + f.dt;
          for (const [hand, { limb }] of this.hands) if (settled) [limb.root, limb.mid, limb.end].forEach((bone, i) => bone.quaternion.copy(this.armLain[hand][i]));
          if (settled) this.glb.root.updateMatrixWorld(true);
          else if (this.keepClearOfBody) this.keepClear(f.dt, true);
          for (const [hand, { limb }] of this.hands) [limb.root, limb.mid, limb.end].forEach((bone, i) => this.armLain[hand][i].copy(bone.quaternion));
          this.handsOffGround(f);
          for (const [hand, { limb }] of this.hands) [limb.root, limb.mid, limb.end].forEach((bone, i) => bone.quaternion.slerpQuaternions(this.armAsMade[hand][i], _q.copy(bone.quaternion), share));
        }
        this.glb.root.updateMatrixWorld(true);
      }
      // (A move seen as made still takes a reach that must be exact: a strike's edge onto its target, strikeAim.ts.)
      let exact = false;
      for (const reach of f.reaches)
        if (reach.exact && reach.weight > 0.001) {
          this.reachWith(reach, f);
          exact = true;
        }
      if (exact) this.glb.root.updateMatrixWorld(true);
      return;
    }
    this.straighten(f);
    if (Math.abs(f.leanForward) > 0.001) {
      const spine = this.bones.get('Spine');
      // Bend about the hero's own left-right axis.
      if (spine) rotateBoneWorld(spine, _q.setFromAxisAngle(_v.set(Math.cos(f.yaw), 0, -Math.sin(f.yaw)), f.leanForward));
    }
    const hipTurn = f.trunk && f.feet ? f.trunk.hipTurn * f.feet.weight : 0;
    if (Math.abs(f.twist - hipTurn) > 0.001) {
      const chest = this.bones.get('Spine1');
      if (chest) rotateBoneWorld(chest, _q.setFromAxisAngle(UP, f.twist - hipTurn));
    }
    if (f.trunk) {
      const forward = _v.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
      const left = _v2.set(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
      // Shared by the back, so it bends and does not break.
      for (const [name, share] of [['Spine', 0.45], ['Spine2', 0.55]] as const) {
        const bone = this.bones.get(name);
        if (bone) rotateBoneWorld(bone, _q.setFromAxisAngle(forward, f.trunk.tilt * share));
      }
      // The eyes stay on the work: the neck gives back most of what the trunk does, and a little late.
      const neck = this.bones.get('Neck');
      if (neck) {
        rotateBoneWorld(neck, _q.setFromAxisAngle(UP, -f.twist * 0.8));
        rotateBoneWorld(neck, _q.setFromAxisAngle(forward, -f.trunk.tilt * 0.55));
        rotateBoneWorld(neck, _q.setFromAxisAngle(left, -f.leanForward * 0.45 + f.trunk.nod));
      }
    }
    this.turnHead(f, thrown || f.state === 'attack' ? 0 : 1);
    this.swingArms(f);
    // (After the arms are hung: the way a working tool is carried is a bias on the hanging arm.)
    this.applyHoldStyle(f, thrown);
    this.carryClear(f);
    // (After the layers, before the reaches: they put a hand that holds something back on it.)
    this.breathe.dt = f.dt;
    this.breathe.yaw = f.yaw;
    this.breathe.velocity = f.velocity;
    this.breathe.exertion = f.exertion ?? 0;
    this.breathe.hurt = f.hurt ?? 0;
    this.breathe.steady = !thrown && f.state !== 'attack';
    this.breathe.swinging = f.swinging === true;
    this.breathe.loaded.left = this.riders.has('left');
    this.breathe.loaded.right = this.riders.has('right');
    this.life.update(this.breathe);
    this.measureTorso();
    // Where the clips have each hand, before anything reaches: a hand coming back from a reach comes back to this.
    for (const [hand, rig] of this.hands) {
      this.worldToTorso(rig.limb.end.getWorldPosition(_v), this.clipHandAt[hand]);
      this.clipHandTurn[hand].copy(rig.limb.end.quaternion);
      this.worldToTorsoQuaternion(rig.limb.end.getWorldQuaternion(_q), this.clipHandWay[hand]);
    }
    this.touching.left = this.touching.right = 0;
    this.firm.left.weight = this.firm.right.weight = 0;
    this.landing.left = this.landing.right = null;
    this.seated.left = this.seated.right = 0;
    this.collider.update();
    // The body goes after what is reached for first, for every hand, and only then are the
    // arms placed: with both hands reaching, one hand's turn of the chest must not carry the
    // other shoulder away after its arm has been set.
    if (this.followReaches) {
      for (let round = 0; round < 2; round++) {
        for (const reach of f.reaches) {
          const rig = this.hands.get(reach.hand);
          if (!rig || reach.weight <= 0.001 || reach.resting) continue;
          const target = reach.space === 'torso' ? this.torsoToWorld(reach.target, _target) : reach.target;
          // A place on the hero's own body moves with the chest, so only the shoulder goes after it.
          this.reachLack[reach.hand] = this.followReach(rig, target, reach.weight, f.yaw, reach.space !== 'torso' && reach.follow !== false && reach.follow !== 0, round === 0 ? 1 : 0.5, typeof reach.follow === 'number' ? reach.follow : 1);
        }
        if (f.reaches.filter((r) => !r.resting).length < 2) break;
      }
    }
    // (Before the arms are placed: they make up for what the shoulders move.)
    this.backBend?.apply();
    for (const reach of f.reaches) this.reachWith(reach, f);
    // A swing is over in a few frames: a correction eased in at the usual pace arrives after
    // the tool has already been through the head, so in a swing it comes in fast. (Not in a
    // roll: there it drove the blade further into the shield.)
    if (this.keepClearOfBody) this.keepClear(f.dt, f.state === 'attack' || f.swinging === true);
    if (f.state === 'dodge') this.handsOffGround(f);
    this.shapeHands(f.dt);

    this.lastYaw = f.yaw;
    this.lastVelocity.copy(f.velocity);
    this.lastPos.copy(f.position);
    this.join(f.dt);
    // A reach that must be exact is made again last of all: what is left of a join, the keeping clear of the body and
    // the shaping of the hand all come after the reaches and each moved a tool sent just so by a few centimetres.
    let again = false;
    for (const reach of f.reaches)
      if (reach.exact && reach.weight > 0.001) {
        this.reachWith(reach, f);
        again = true;
      }
    if (again) {
      this.glb.root.updateMatrixWorld(true);
      this.inertia?.note(); // (what the next join goes on from)
    }
  }

  private wasReeling = false;
  private readonly legBones = new Set<THREE.Object3D>();
  private armBones: Set<THREE.Object3D> | null = null;
  /**
   * What was holding the arms is dropped this frame, all at once: the join of this frame takes them on from where they
   * are and as fast as they were going, over so many seconds (longer than the body is given). False when moves are not
   * joined so (`?joins=`), and the arms must be given back some other way.
   */
  letArmsGo(seconds: number): boolean {
    if (!this.inertia) return false;
    if (!this.armBones) {
      this.armBones = new Set();
      for (const { collar, limb } of this.hands.values()) for (const bone of [collar, limb.root, limb.mid, limb.end]) if (bone) this.armBones.add(bone);
    }
    this.inertia.begin(seconds);
    this.inertia.linger(this.armBones, seconds);
    return true;
  }

  /** A deep fold at the waist shared with the hips and the back (backBend.ts). */
  private backBend: BackBend | null = null;
  private wasBaked = false;
  /** The height of the ground under each foot, as it is followed (GROUND_FALLS). */
  private readonly footGround = [NaN, NaN];
  private wasDown = false;
  /** Each arm's joints as the recording has them, while he is knocked down (see `update`). */
  private readonly armAsMade: Record<Hand, THREE.Quaternion[]> = { left: [0, 1, 2].map(() => new THREE.Quaternion()), right: [0, 1, 2].map(() => new THREE.Quaternion()) };
  private readonly armLain: Record<Hand, THREE.Quaternion[]> = { left: [0, 1, 2].map(() => new THREE.Quaternion()), right: [0, 1, 2].map(() => new THREE.Quaternion()) };
  /** How long he has lain still (s). */
  private lainFor = 0;
  /** What `life` is told each frame. */
  private breathe = { dt: 0, yaw: 0, velocity: new THREE.Vector3(), exertion: 0, hurt: 0, steady: true, swinging: false, loaded: { left: false, right: false } };
  /** What is left of the last join, laid over the finished pose (JOINS). The last thing in a frame. */
  private join(dt: number): void {
    if (!this.inertia) return;
    if (this.inertia.busy && this.footPins.some((pin) => !pin.on && pin.out !== Infinity)) this.inertia.begin(0.13);
    // (Its bones' places in the world are read after this, by what hangs on him and by the checks.)
    this.legs.forEach(({ foot, limb }, i) => {
      const pin = this.footPins[i];
      if (!pin.on) return;
      foot.getWorldQuaternion(pin.turn);
      pin.thigh.copy(limb.root.quaternion);
      pin.shin.copy(limb.mid.quaternion);
      limb.bentToward(pin.knee);
    });
    const moved = this.inertia.apply(dt);
    if (moved) this.glb.root.updateMatrixWorld(true);
    // What is left of a join is laid over the turns of the bones, and carried a foot standing on the ground up to 15 cm
    // about on it. Such a foot is put back: it may be as far from its place as it was when it was set down, less and less.
    // The leg is then the one it had before the join, swung to there, the knee coming round to that leg's from where it
    // was shown. (Bent from the joined leg, which passes through straight, the knee went backward and came round 17 cm in
    // a frame as he struck from standing.)
    // (With no join on as well: the lean and the breath, laid over after the feet were placed, move them by a centimetre or two.)
    let again = false;
    this.legs.forEach(({ foot, limb }, i) => {
      const pin = this.footPins[i];
      if (!pin.on) {
        pin.out = Infinity;
        foot.getWorldQuaternion(pin.shown);
        limb.bentToward(pin.way);
        return;
      }
      const out = _v.subVectors(foot.getWorldPosition(_v2), pin.at);
      const far = out.length();
      pin.out = Math.min(far, pin.out * Math.exp(-10 * dt));
      pin.way.lerp(pin.knee, 1 - Math.exp(-15 * dt)).normalize();
      // (And turned no further from how it is to stand than it was: held by the ankle alone, its toes still swung.)
      foot.getWorldQuaternion(_q2);
      const off = _q2.angleTo(pin.turn);
      const left = pin.shown.angleTo(pin.turn) * Math.exp(-10 * dt);
      if (off > left + 1e-4) _q2.slerp(pin.turn, 1 - left / off);
      pin.shown.copy(_q2);
      limb.root.quaternion.copy(pin.thigh);
      limb.mid.quaternion.copy(pin.shin);
      limb.root.updateWorldMatrix(false, true);
      limb.place(_v2.copy(pin.at).addScaledVector(out, far > 1e-5 ? pin.out / far : 0), pin.way, _q2);
      again = true;
    });
    if (again) {
      this.glb.root.updateMatrixWorld(true);
      this.inertia.note();
    }
  }
  /**
   * Where a foot standing on the ground is to be, and how far from there the last frame showed it (`join`); and the leg
   * as it is before a join is laid over it: its bones' turns, its knee's way out (`knee`), and the way the knee is shown.
   */
  private readonly footPins = [0, 1].map(() => ({ on: false, at: new THREE.Vector3(), out: Infinity, turn: new THREE.Quaternion(), shown: new THREE.Quaternion(), thigh: new THREE.Quaternion(), shin: new THREE.Quaternion(), knee: new THREE.Vector3(0, 0, 1), way: new THREE.Vector3(0, 0, 1) }));

  // ----- where the body is, how it leans, whether it has fallen -----
  private placeRoot(f: AnimatorFrame): void {
    const dt = Math.max(f.dt, 1e-4);
    // Bank into turns; tip forward when speeding up and back when stopping. (He pushes off at 15 m/s² to walk and 27 to
    // run, and the push is over in 0.15 s: the lean must tell the two apart and be there while it lasts. At 0.012 a
    // m/s², stopped at 0.12 and eased at 7 a second, a run began with little more lean than a stroll, and late.)
    let turn = f.yaw - this.lastYaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn)) / dt;
    this.turnRate = smooth(this.turnRate, Math.abs(turn), 14, dt);
    const forward = _v.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    const accel = _v2.subVectors(f.velocity, this.lastVelocity).divideScalar(dt).dot(forward);
    const moving = Math.min(1, f.velocity.length() / Math.max(this.set.runSpeed, 0.1));
    const steady = f.state === 'idle' || f.state === 'walk' || f.state === 'run' || f.state === 'block';
    // (Not with a gait to be seen as made, `gaitAsMade`: the whole body leaning into a turn or a start is laid over it too.)
    const bank = steady && !this.plainGait ? THREE.MathUtils.clamp(-turn * 0.035 * moving, -0.16, 0.16) : 0;
    const pitch = steady && !this.plainGait ? THREE.MathUtils.clamp(accel * 0.007, -0.13, 0.16) : 0;
    this.lean.x = smooth(this.lean.x, bank, 9, dt);
    this.lean.y = smooth(this.lean.y, pitch, 10, dt);

    // The recorded fall lays him down by itself (`down`); without it (its files not there) the whole of him is tipped
    // over backward about his heels.
    const tipped = f.down ? 0 : f.fall;
    const fallen = THREE.MathUtils.smoothstep(tipped, 0, 1) * -1.5;
    _yawQ.setFromAxisAngle(UP, f.yaw);
    _leanQ.setFromEuler(_euler.set(this.lean.y + fallen, 0, this.lean.x));
    this.glb.root.position.copy(f.position);
    this.glb.root.position.y += 0.12 * THREE.MathUtils.smoothstep(tipped, 0.5, 1);
    this.glb.root.quaternion.copy(_yawQ).multiply(_leanQ);
  }

  // ----- clip weights and times -----
  private playClips(f: AnimatorFrame): void {
    const dt = f.dt;
    this.speed = smooth(this.speed, f.velocity.length(), 12, dt);

    /** What each clip should weigh this frame: upper half, lower half, and its time. */
    const mix = new Map<string, { upper: number; lower: number; time: number }>();
    const add = (name: string, upper: number, lower: number, time: number) => {
      const entry = mix.get(name);
      if (entry) {
        entry.upper += upper;
        entry.lower += lower;
      } else {
        mix.set(name, { upper, lower, time });
      }
    };

    // --- Actions first, to know how much of each half is left for movement ---
    let fullBody = 0;
    let upperOnly = 0;
    const current = f.down
      ? f.down.clip
      : f.state === 'hit'
        ? f.hitClip && this.clips.has(f.hitClip) ? f.hitClip : 'hit'
        : f.state === 'attack' || f.state === 'dodge' || f.state === 'block' ? clipNameForState(f.state, f.comboStep) : null;
    const through = f.down ? f.down.time01 : f.time01;
    for (const name of STATE_CLIPS) {
      const clip = this.clips.get(name);
      if (!clip) continue;
      const target = name === current ? 1 : 0;
      let w = this.stateWeight.get(name)!;
      if (INERTIAL) {
        if (w !== target) {
          this.inertia?.begin((target ? FADE_IN[name] : FADE_OUT[name]) * INERTIA_SECONDS);
          if (target && name === 'roll') this.inertia?.linger(this.legBones, LEGS_INTO_ROLL);
          if (target && /^hit/.test(name)) this.inertia?.linger(this.legBones, LEGS_INTO_HIT);
        }
        w = target;
      } else w = THREE.MathUtils.clamp(w + (Math.sign(target - w) * dt) / (target ? FADE_IN[name] : FADE_OUT[name]), 0, 1);
      this.stateWeight.set(name, w);
      // The same one begun again before it was over (a roll out of a roll, a blow on a blow): a join like any other.
      if (INERTIAL && name === current && THREE.MathUtils.clamp(through, 0, 0.9999) * clip.duration < this.stateTime.get(name)! - 0.1 * clip.duration) this.inertia?.begin(FADE_IN[name] * INERTIA_SECONDS);
      // Each keeps its own clock so a swing that is fading out finishes where it was.
      if (name === current) this.stateTime.set(name, THREE.MathUtils.clamp(through, 0, 0.9999) * clip.duration);
      if (w <= 0) continue;
      const upperHalf = UPPER_ONLY_STATES.has(name);
      w = share(w);
      add(name, w, upperHalf ? 0 : w, this.stateTime.get(name)!);
      if (upperHalf) upperOnly += w;
      else fullBody += w;
    }

    // Thrown down in the middle of a move (lifting a log, a stretch, a seat), the fall has the whole body: mixed half and
    // half with the move he was in, he fell to 50 cm off the ground and lay there. (The fall's own join covers the change.)
    // (So has a roll, a strike or a blow. A roll begun as he let go of a log was mixed half and half with the crouch of
    // letting go, and as the roll passed upside down the mixture of the two went over the other way: all of him turned
    // about in one frame, the feet by 1.3 m. Found by random play: docs/hero-moves.md.)
    if (f.down || (current && !UPPER_ONLY_STATES.has(current))) this.performance = null;
    const p = this.performance;
    if (p) {
      const clip = this.clips.get(p.name)!;
      p.t = Math.min(p.until ?? 1, p.t + (dt * p.rate) / p.duration);
      if (INERTIAL) {
        const next = p.t < 1 ? 1 : 0;
        if (p.weight !== next) this.inertia?.begin((next ? PERFORM_IN_SECONDS : p.fadeOut ?? 0.16) * INERTIA_SECONDS);
        p.weight = next;
      } else p.weight = THREE.MathUtils.clamp(p.weight + (p.t < 1 ? dt / PERFORM_IN_SECONDS : -dt / (p.fadeOut ?? 0.16)), 0, 1);
      if (p.weight > 0) {
        const w = share(p.weight) * p.strength;
        add(p.name, w, p.upperOnly ? 0 : w, Math.min(p.t, 0.9999) * clip.duration);
        if (p.upperOnly) upperOnly += w;
        else fullBody += w;
      } else if (p.t >= 1) {
        this.performance = null;
      }
    }

    // Optional upper-body tool hold clip (e.g. `hold_axe`), layered when not busy acting.
    const wantHold = this.holdClip !== null && fullBody < 0.05 && upperOnly < 0.05 && (f.reaches.length === 0 || this.holdUnderReaches) ? 1 : 0;
    this.holdClipWeight = smooth(this.holdClipWeight, wantHold, 10, dt);
    if (this.holdClip && this.holdClipWeight > 0.01) {
      const hClip = this.clips.get(this.holdClip);
      if (hClip) {
        const w = Math.min(this.holdClipWeight, Math.max(0, 1 - fullBody - upperOnly));
        add(this.holdClip, w, 0, this.loopClock % hClip.duration);
        upperOnly += w;
      }
    }

    // --- Movement fills the rest ---
    const lowerMove = Math.max(0, 1 - fullBody);
    const upperMove = Math.max(0, 1 - fullBody - upperOnly);
    this.moveShare = upperMove;
    this.moveLower = lowerMove;
    this.armSwing = smooth(this.armSwing, this.set.arms === 'swing' ? 1 : 0, 1 / STANCE_FADE_SECONDS * 3, dt);
    this.setBlend = Math.min(1, this.setBlend + dt / STANCE_FADE_SECONDS);
    if (this.setBlend >= 1) this.previousSet = null;

    // (Turning on the spot is left to the feet, which step round one after the other as the body turns over them:
    // `holdFoot`. Some of the walk used to be mixed in for it, a stride forward while he went nowhere: it threw a foot
    // 33 cm out in front of him and dragged it back.)
    const gaitSpeed = this.speed;
    const runT = THREE.MathUtils.clamp((this.speed - this.set.walkSpeed) / Math.max(this.set.runSpeed - this.set.walkSpeed, 0.01), 0, 1);
    this.runShare = runT * THREE.MathUtils.clamp(this.speed / Math.max(this.set.walkSpeed * 0.7, 0.01), 0, 1);
    const walk = this.clips.get(this.set.walk);
    const run = this.clips.get(this.set.run);
    // Every walk or run begins on the same step. The stride's clock goes on while he stands, so each start fell on
    // whatever moment of a step it had come to, and some dragged both feet: the toes slid 46 cm in the worst of six
    // starts to walk and 56 to run, 17 and 12 from this one. Once for each time he sets off, not for as long as he is
    // slow: a stick barely pushed would hold the stride still.
    const pace = f.velocity.length();
    if (pace < 0.1) this.setOff = false;
    else if (pace > 0.12 && !this.setOff) {
      if (this.speed < 0.15) this.stride = SET_OFF_STRIDE;
      this.setOff = true;
    }
    this.prevStride = this.stride;
    if (walk && run) {
      // Walk and run share one stride phase and play faster or slower to match the ground speed.
      const cycle = THREE.MathUtils.lerp(walk.duration, run.duration, runT);
      // A loop from real people's walk (`?gait`, gaitClips.ts) is measured on the body as it is; a clip made for the
      // old skeleton covers more ground on longer legs (bodySkeleton.ts).
      const stride = (name: string, fallback: number) => GAIT_SPEED[name] ?? (CLIP_SPEED[name] ? CLIP_SPEED[name] * skeletonFit.legs : fallback);
      const natural = THREE.MathUtils.lerp(stride(this.set.walk, this.set.walkSpeed), stride(this.set.run, this.set.runSpeed), runT);
      // (Struck down, he has standing for his walk and his run, which cover no ground: standing still, that was nothing over
      // nothing, and what is no number went into both legs by way of the feet, and they were gone from the picture.)
      const faster = natural > 1e-3 ? THREE.MathUtils.clamp(gaitSpeed / natural, 0.45, 2) : 1;
      this.reachOut = Math.max(0.8, Math.pow(faster, THREE.MathUtils.lerp(STRIDE_SHARE.walk, STRIDE_SHARE.run, runT)));
      this.stride = (this.stride + (dt * faster) / this.reachOut / cycle) % 1;
    }
    this.loopClock += dt;
    // Standing, the same shift of weight came round every 8 seconds like a clock. Its pace wanders (0.65 to 1.35 of
    // even, never back), so no two shifts take the same time.
    this.idleClock += dt * (1 + 0.22 * Math.sin(0.37 * this.loopClock) + 0.13 * Math.sin(0.83 * this.loopClock + 1.3));

    // Emit stride-synced footstep events exactly when the GLB walk/run cycle plants a foot.
    if (f.onFootstep && lowerMove > 0.5 && this.speed > 0.35 && f.fall < 0.05) {
      const crossed = (mark: number) =>
        this.prevStride <= this.stride
          ? this.prevStride < mark && this.stride >= mark
          : this.prevStride < mark || this.stride >= mark;
      const speed01 = THREE.MathUtils.clamp(this.speed / Math.max(this.set.runSpeed, 0.1), 0, 1);
      if (crossed(0.25)) {
        const foot = this.bones.get('LeftFoot');
        if (foot) f.onFootstep(foot.getWorldPosition(_footPos), speed01, 'left');
      } else if (crossed(0.75)) {
        const foot = this.bones.get('RightFoot');
        if (foot) f.onFootstep(foot.getWorldPosition(_footPos), speed01, 'right');
      }
    }

    const addSet = (set: LocomotionSet, share: number) => {
      if (share <= 0) return;
      const idleW = 1 - THREE.MathUtils.clamp(gaitSpeed / (set.walkSpeed * 0.7), 0, 1);
      const t = THREE.MathUtils.clamp((this.speed - set.walkSpeed) / Math.max(set.runSpeed - set.walkSpeed, 0.01), 0, 1);
      const part = (name: string, weight: number, phase: number | null) => {
        const clip = this.clips.get(name);
        if (!clip || weight <= 0) return;
        const time = phase === null ? this.idleClock % clip.duration : phase * clip.duration;
        add(name, weight * share * upperMove, weight * share * lowerMove, time);
      };
      // (Near an angry animal, part of his standing is the ready stance.)
      const ready = f.ready && (f.ready.upper > 0.001 || f.ready.lower > 0.001) ? this.clips.get('ready') : null;
      if (ready && idleW > 0) {
        const { upper, lower } = f.ready!;
        const idle = this.clips.get(set.idle);
        if (idle) add(set.idle, idleW * share * upperMove * (1 - upper), idleW * share * lowerMove * (1 - lower), this.idleClock % idle.duration);
        add('ready', idleW * share * upperMove * upper, idleW * share * lowerMove * lower, this.loopClock % ready.duration);
      } else part(set.idle, idleW, null);
      part(set.walk, (1 - idleW) * (1 - t), this.stride);
      part(set.run, (1 - idleW) * t, this.stride);
    };
    addSet(this.set, share(this.setBlend));
    if (this.previousSet) addSet(this.previousSet, 1 - share(this.setBlend));

    for (const [name, clip] of this.clips) {
      const entry = mix.get(name);
      clip.upper.setEffectiveWeight(entry?.upper ?? 0);
      clip.lower.setEffectiveWeight(entry?.lower ?? 0);
      if (entry) {
        clip.upper.time = entry.time;
        clip.lower.time = entry.time;
      }
    }
  }

  // ----- procedural working-tool hold bias (when no `hold_<tool>` clip exists yet) -----
  private applyHoldStyle(f: AnimatorFrame, thrown: boolean): void {
    const rightBusy = f.reaches.some((r) => r.hand === 'right' && r.weight > 0.05);
    const active =
      !thrown &&
      !this.holdClip &&
      f.state !== 'attack' &&
      f.state !== 'block' &&
      !this.performance &&
      !rightBusy &&
      f.holdStyle &&
      f.holdStyle !== 'none';
    // (Let go of quickly when a swing begins: carried into the swing, it puts the tool through the head.)
    this.holdStyleWeight = smooth(this.holdStyleWeight, active ? 1 : 0, active ? 9 : f.state === 'attack' ? 40 : 14, f.dt);
    if (this.holdStyleWeight < 0.01 || !f.holdStyle || f.holdStyle === 'none') return;

    const arm = this.bones.get('RightArm');
    const fore = this.bones.get('RightForeArm');
    if (!arm || !fore) return;
    // (The ready stance has its own way with a tool.)
    const w = this.holdStyleWeight * (1 - (f.ready?.upper ?? 0)) * (1 - 0.45 * THREE.MathUtils.clamp(this.speed / Math.max(this.set.runSpeed, 0.1), 0, 1));
    // Distinct carrying posture per working tool: heavier pick/axe ride slightly bent & out, hammer ready at side.
    const armOut = f.holdStyle === 'pick' ? 0.16 : f.holdStyle === 'axe' ? 0.14 : 0.09;
    const elbowBend = f.holdStyle === 'pick' ? -0.32 : f.holdStyle === 'axe' ? -0.24 : -0.18;
    const forwardAxis = _v.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    const sideAxis = _v2.set(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
    rotateBoneWorld(arm, _q.setFromAxisAngle(forwardAxis, -armOut * w));
    rotateBoneWorld(fore, _q.setFromAxisAngle(sideAxis, elbowBend * w));
  }

  // ----- feet on the ground they are over, tilted to match slopes; knees bend for a crouch -----
  private placeFeet(f: AnimatorFrame, wanted: number): void {
    this.footPins[0].on = this.footPins[1].on = false;
    // (A gait to be seen as made is not fitted to the ground at all: on a slope his feet are where the move has them.)
    if (this.plainGait) {
      this.footWeight = 0;
      // (And their holds on the ground are let go: kept, one was taken up again when the move was over, and a foot was
      // dragged 10 to 48 cm back to where it had stood before a strike.)
      for (const lock of this.footLock) this.letGo(lock, 0);
      return;
    }
    this.footWeight = smooth(this.footWeight, wanted, 10, f.dt);
    if (!this.hips || this.legs.length < 2 || this.footWeight < 0.01) return;
    if (f.feet) {
      // The feet stay planted; the hips go down with a crouch and over from one to the other.
      this.hips.getWorldPosition(_v2).y -= f.crouch * CROUCH_DEPTH * this.footWeight;
      if (f.hipShift) _v2.addScaledVector(f.hipShift, f.feet.weight);
      this.hips.parent!.worldToLocal(_v2);
      this.hips.position.copy(_v2);
      this.hips.updateWorldMatrix(false, true);
      if (f.trunk) {
        rotateBoneWorld(this.hips, _q.setFromAxisAngle(UP, f.trunk.hipTurn * f.feet.weight));
        rotateBoneWorld(this.hips, _q.setFromAxisAngle(_v.set(Math.sin(f.yaw), 0, Math.cos(f.yaw)), f.trunk.hipTilt * f.feet.weight));
      }
      // What is left of their own hold on the ground goes away under it: let go in one frame, a foot jumped 20 cm as an
      // aimed strike began, and kept for afterwards it was put back where it had stood before the strike.
      this.legs.forEach(({ foot, limb }, i) => {
        const lock = this.footLock[i];
        const wanted = i === 0 ? f.feet!.left : f.feet!.right;
        foot.getWorldPosition(_v3);
        lock.raw.copy(_v3);
        this.letGo(lock, Math.exp(-16 * f.dt));
        if (lock.off.lengthSq() === 0) limb.reach(wanted, f.feet!.weight);
        else limb.reach(_v3.add(lock.off).lerp(wanted, f.feet!.weight), 1);
      });
      // (And each foot turned as given, in the world: an ankle held in its place while the leg above it turns still
      // swings the toes round it, 12 cm across the ground in a recorded strike.)
      const turns = f.feet.turns;
      if (turns)
        this.legs.forEach(({ foot }, i) => {
          foot.getWorldQuaternion(_q2);
          setBoneWorldQuaternion(foot, _q2.slerp(i === 0 ? turns.left : turns.right, f.feet!.weight));
        });
      this.legs.forEach(({ foot, toe }, i) => {
        if (!f.feet!.holds || !toe) return;
        const pin = this.footPins[i];
        pin.at.copy(i === 0 ? f.feet!.left : f.feet!.right);
        pin.on = f.feet!.holds === 'set';
        // His own hold takes them from here when this is over, and steps them home one at a time.
        const lock = this.footLock[i];
        toe.getWorldPosition(_a);
        lock.active = lock.handed = true;
        lock.pos.copy(pin.at);
        lock.heading = Math.atan2(_a.x - pin.at.x, _a.z - pin.at.z);
        lock.off.set(0, 0, 0);
        lock.twist = 0;
      });
      return;
    }

    // How far the ground under each foot is above or below the ground the body stands on.
    const baseY = f.position.y;
    const eps = 0.09;
    const targets = this.footTargets;
    this.legs.forEach(({ foot }, i) => {
      const t = targets[i];
      foot.getWorldPosition(t.position);
      const { x, z } = t.position;
      const ground = f.groundAt(x, z);
      // (Over the edge of a step the ground under a foot in the air is somewhere else at once, and the foot went with it,
      // 19 cm in a frame at the mouth of the cave. It goes there in a few frames; no slope he runs on is as fast.)
      const seen = this.footGround[i];
      const found = ground ?? baseY;
      this.footGround[i] = Math.abs(found - seen) > 0.6 || !Number.isFinite(seen) ? found : THREE.MathUtils.clamp(found, seen - GROUND_FALLS * f.dt, seen + GROUND_RISES * f.dt);
      t.offset = ground === null ? 0 : THREE.MathUtils.clamp(this.footGround[i] - baseY, -0.32, 0.32);
      // Estimate local slope normal so the foot sole tilts flat onto ramps.
      t.sloped = false;
      if (ground === null) return;
      const gx0 = f.groundAt(x - eps, z);
      const gx1 = f.groundAt(x + eps, z);
      const gz0 = f.groundAt(x, z - eps);
      const gz1 = f.groundAt(x, z + eps);
      if (gx0 === null || gx1 === null || gz0 === null || gz1 === null) return;
      const sx = (gx1 - gx0) / (2 * eps);
      const sz = (gz1 - gz0) / (2 * eps);
      // Ignore sheer stair steps (only align on smooth ramps/slopes).
      if (Math.abs(sx) < 0.85 && Math.abs(sz) < 0.85 && (Math.abs(sx) > 0.03 || Math.abs(sz) > 0.03)) {
        t.normal.set(-sx, 1, -sz).normalize();
        t.sloped = true;
      }
    });

    // On a slope the hips come part of the way down toward the lower foot (the downhill leg
    // straightens for the rest, as a person's does). A crouch lowers them further.
    const lowest = Math.min(0, targets[0].offset, targets[1].offset) * 0.6;
    this.slopeDrop = smooth(this.slopeDrop, lowest, 14, f.dt);
    const moving = THREE.MathUtils.clamp(this.speed / Math.max(this.set.walkSpeed * 0.6, 0.01), 0, 1);
    const longer = (this.reachOut - 1) * moving * this.moveLower;
    // (A longer stride is taken from a little lower down.)
    const drop = (this.slopeDrop - f.crouch * CROUCH_DEPTH - (this.plainGait ? 0 : Math.max(0, longer) * 0.09)) * this.footWeight;
    if (Math.abs(drop) > 0.001) {
      this.hips.getWorldPosition(_v2).y += drop;
      this.hips.parent!.worldToLocal(_v2);
      this.hips.position.copy(_v2);
      this.hips.updateWorldMatrix(false, true);
    }
    // Moving, each foot is brought in toward the line the body travels along: a foot that
    // would land wider than a stride's width is carried most of the way back in.
    const half = (this.hipWidth * THREE.MathUtils.lerp(STEP_WIDTH.walk, STEP_WIDTH.run, this.runShare)) / 2;
    const left = _axis.set(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
    const middle = this.hips.getWorldPosition(_v2);
    const ahead = _strideDir.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    const teleported = this.frame > 1 && f.position.distanceToSquared(this.lastPos) > 0.25;
    const reeling = f.state === 'hit' && !f.down;
    const canLock = !this.asBaked && !teleported && (reeling || (this.moveLower > 0.7 && (f.state === 'idle' || f.state === 'walk' || f.state === 'run'))) && f.fall < 0.05;
    this.legs.forEach(({ foot, limb }, i) => {
      const t = targets[i];
      const rawY = t.position.y;
      // (Only a foot on or near the ground need keep pace with it. A leg swinging through is left
      // mostly as it was recorded: drawn out too, the knee comes up into the shield arm.)
      const swinging = THREE.MathUtils.smoothstep(rawY - baseY, 0.12, 0.34) * this.runShare;
      const further = this.plainGait ? 0 : _v3.subVectors(t.position, middle).dot(ahead) * longer * (1 - 0.85 * swinging);
      const out = _v3.subVectors(t.position, middle).dot(left) * (i === 0 ? 1 : -1); // how far to its own side
      const narrow = out > half && !this.plainGait ? (half + (out - half) * 0.2 - out) * moving : 0;
      t.position.y += t.offset;
      t.position.addScaledVector(ahead, further);
      t.position.addScaledVector(left, narrow * (i === 0 ? 1 : -1));
      // Keep running and stepping soles from sinking under the floor.
      let lifted = false;
      if (!this.asBaked && (this.moveLower > 0.5 || reeling)) {
        const minFootY = baseY + t.offset + this.footRestY - 0.004;
        if (t.position.y < minFootY) {
          t.position.y = minFootY;
          lifted = true;
        }
      }
      const lock = this.footLock[i];
      const aboveGround = rawY - (baseY + t.offset + this.footRestY);
      this.holdFoot(i, f, t, aboveGround, canLock, teleported);
      // Going sideways fast (the dash to a strike, 9 m/s) he would leave a held foot behind on the other foot's side,
      // and begin the strike with his ankles crossed.
      const sideways = THREE.MathUtils.smoothstep(Math.abs(f.velocity.dot(left)), 1, 2.5);
      const side = i === 0 ? 1 : -1;
      const strayed = -lock.off.dot(left) * side; // how far toward the other side it is held
      const over = FOOT_SIDE - _v3.subVectors(t.position, middle).dot(left) * side;
      if (sideways > 0 && over > 0 && strayed > 0) {
        const back = Math.min(over, strayed) * side * sideways;
        t.position.addScaledVector(left, back);
        lock.off.addScaledVector(left, back);
        lock.pos.addScaledVector(left, back);
      }
      const locked = lock.off.lengthSq() > 0 || lock.lift > 0 || lock.step >= 0;
      if (lifted || locked || Math.abs(t.offset) >= 0.005 || Math.abs(drop) >= 0.005 || Math.abs(narrow) >= 0.003 || Math.abs(further) >= 0.003) {
        limb.reach(t.position, this.footWeight);
      }
      if (Math.abs(lock.twist) > 0.002) rotateBoneWorld(foot, _q.setFromAxisAngle(UP, lock.twist * this.footWeight));
      // (Going round on its ball: the heel is up, and the toes are tipped down to where they were.)
      if (lock.spin > 0) rotateBoneWorld(foot, _q.setFromAxisAngle(_v3.set(Math.cos(lock.heading), 0, -Math.sin(lock.heading)), HEEL_TIP * lock.spin * this.footWeight));
      const pin = this.footPins[i];
      pin.on = canLock && lock.active && this.footWeight > 0.95;
      pin.at.copy(t.position);
      if (t.sloped) {
        // Align foot sole gently toward the slope normal (clamped to avoid awkward ankle hyperextension).
        _q.setFromUnitVectors(UP, t.normal);
        const angle = 2 * Math.acos(THREE.MathUtils.clamp(_q.w, -1, 1));
        const maxAngle = 0.4;
        const blend = angle > 1e-3 ? Math.min(1, maxAngle / angle) * this.footWeight * 0.85 : 0;
        if (blend > 0.01) {
          _q2.identity().slerp(_q, blend);
          rotateBoneWorld(foot, _q2);
        }
      }
    });
  }

  /**
   * One foot held to the ground: `t.position`, where the clips would have it this frame, is moved to where it is shown.
   *
   * A foot takes hold only once the clips have really set it down (they carry it no faster than he goes: under 4 cm up
   * but still swinging, it stopped a boot's length short and then jumped there, 20 to 32 cm in a frame, at every start
   * and on ordinary steps). Held, it stays where it is in the world while the body goes over it. Let go, it goes back
   * to the clips over a tenth of a second. Left too far behind, or still out when he has come to rest, it takes a small
   * step home, one foot at a time, where both used to slide there. docs/gait-reference.md, scripts/runs/gait-suite.js.
   */
  private holdFoot(i: number, f: AnimatorFrame, t: { position: THREE.Vector3; offset: number }, aboveGround: number, canLock: boolean, teleported: boolean): void {
    const lock = this.footLock[i];
    const { foot, toe } = this.legs[i];
    const dt = Math.max(f.dt, 1e-4);
    // How fast the clips are carrying the foot over the ground.
    const byX = t.position.x - lock.raw.x;
    const byZ = t.position.z - lock.raw.z;
    const raw = Math.hypot(byX, byZ) / dt;
    lock.raw.copy(t.position);
    // (No hold is as long as a leg's stride: one that is was taken before he was moved some other way.)
    // (Not in the middle of a step: `pos` is then where it stood before, and is left behind.)
    if (lock.active && lock.step < 0 && Math.hypot(lock.pos.x - t.position.x, lock.pos.z - t.position.z) > FOOT_LOST) this.letGo(lock, 0);
    if (!canLock) {
      this.letGo(lock, teleported ? 0 : Math.exp(-16 * f.dt));
      t.position.add(lock.off);
      return;
    }
    // (Walking or running off from a strike, the feet are the walk's at once, and the join takes them there: held to where
    // the strike had them they had to catch up, 8 cm of a frame's step.)
    if (lock.handed && f.state !== 'hit' && f.velocity.length() > 0.3) this.letGo(lock, 0);
    lock.handed = false;
    const other = this.footLock[1 - i];
    const near = aboveGround < FOOT_DOWN;
    const reeling = f.state === 'hit';
    const resting = !reeling && f.velocity.length() < 0.15 && this.turnRate < 3;
    // Which way the clips have the toes pointing, over the ground.
    let heading = f.yaw;
    let toeClear = 1;
    let sole = 0; // from the ankle to the ball of the foot, over the ground
    if (toe) {
      toe.getWorldPosition(_a);
      foot.getWorldPosition(_b);
      // (Its height over the ankle, from where the ankle is to be: the hips may have been lowered since.)
      toeClear = t.position.y + _a.y - _b.y - f.position.y - t.offset - this.toeRestY;
      heading = Math.atan2(_a.x - _b.x, _a.z - _b.z);
      sole = Math.hypot(_a.x - _b.x, _a.z - _b.z);
    }
    if (reeling && !this.wasReeling && lock.step >= 0) this.letGo(lock, 0);
    let lift = 0;
    let spun = 0;
    if (lock.step >= 0) {
      if (this.wasReeling && !reeling) {
        lock.from.copy(lock.off);
        lock.from.x -= byX;
        lock.from.z -= byZ;
        lock.twistFrom = lock.twist;
        lock.step = 0;
      }
      lock.step += f.dt / FOOT_STEP_SECONDS;
      const s = Math.min(1, lock.step);
      const left = 1 - THREE.MathUtils.smoothstep(s, 0, 1);
      // (A blow's recording throws a foot back 36 cm in two frames: the step takes that up over its own time.)
      if (reeling) {
        lock.from.x -= byX;
        lock.from.z -= byZ;
      }
      lock.off.copy(lock.from).multiplyScalar(left);
      lock.twist = lock.twistFrom * left;
      lift = Math.min(0.07, 0.35 * lock.from.length() + 0.05 * Math.abs(lock.twistFrom)) * Math.sin(Math.PI * s);
      if (s >= 1) {
        lock.step = -1;
        lock.active = near;
        lock.pos.copy(t.position);
        lock.heading = heading;
        lock.off.set(0, 0, 0);
        lock.twist = 0;
      }
    } else if (lock.active) {
      // (No further than an ankle and a hip turn: a quick turn about, with the other foot in the air, takes it round.
      // It goes round on its ball then, heel off the ground, as a foot does: turned about the ankle, the toes swept 16 cm
      // over the ground.)
      const asked = Math.atan2(Math.sin(lock.heading - heading), Math.cos(lock.heading - heading));
      const over = asked - THREE.MathUtils.clamp(asked, -FOOT_TWIST_MOST, FOOT_TWIST_MOST);
      lock.twist = asked - THREE.MathUtils.clamp(over, -20 * dt, 20 * dt);
      if (asked !== lock.twist) {
        const round = heading + lock.twist;
        lock.pos.x += sole * (Math.sin(lock.heading) - Math.sin(round));
        lock.pos.z += sole * (Math.cos(lock.heading) - Math.cos(round));
        lock.heading = round;
        spun = 1;
      }
      lock.off.set(lock.pos.x - t.position.x, 0, lock.pos.z - t.position.z);
      const far = lock.off.length();
      const round = Math.abs(lock.twist);
      // (Setting off, the clips swing it away while the standing pose still keeps it low: it goes with them then. Held
      // till it had been left 24 cm behind, it had to catch up 9 cm in a frame, and the knee with it.)
      const pace = f.velocity.length();
      const swung = this.turnRate < 3 && pace > Math.max(0.3, this.speed) && raw > Math.max(0.8, SWUNG * pace);
      if (!near || swung) lock.active = false;
      else if (
        (far > (this.speed < 0.6 && !reeling ? FOOT_STRETCH.still : FOOT_STRETCH.moving) || round > FOOT_TWIST || (resting && (far > 0.03 || round > 0.12))) &&
        (other.step < 0 || far > 0.4)
      ) {
        lock.step = 0;
        lock.from.copy(lock.off);
        lock.twistFrom = lock.twist;
      }
    } else {
      const left = Math.exp(-14 * f.dt);
      lock.off.multiplyScalar(left);
      lock.twist *= left;
      if (near && raw < Math.max(0.5, this.speed)) {
        lock.active = true;
        lock.pos.copy(t.position).add(lock.off);
        lock.heading = heading + lock.twist;
      }
    }
    // On its way past, a foot is kept off the ground: the walk on this body carries the toes within 1.2 cm of it, and
    // the standing pose mixed in at a start or a stop lowers a foot that is still travelling.
    let clear = 0;
    if (!lock.active && lock.step < 0) {
      if (aboveGround < 0.09 && f.velocity.length() < this.set.walkSpeed * 0.6) clear = THREE.MathUtils.clamp((raw - 0.3) * 0.05, 0, 0.05);
      if (raw > 1) clear = Math.max(clear, THREE.MathUtils.clamp(TOE_CLEAR - toeClear, 0, TOE_CLEAR + 0.013) * Math.min(1, raw - 1));
    }
    lock.lift = smooth(lock.lift, clear, 25, f.dt);
    if (lock.lift < 0.0005 && clear === 0) lock.lift = 0;
    lock.spin = smooth(lock.spin, spun, 25, f.dt);
    if (lock.spin < 0.01) lock.spin = 0;
    t.position.add(lock.off);
    t.position.y += lift + lock.lift + HEEL_UP * lock.spin;
  }

  /** Something else has the foot: it holds the ground no longer, and this share of how far off it was shown is left. */
  private letGo(lock: FootHold, left: number): void {
    lock.active = lock.handed = false;
    lock.step = -1;
    lock.lift = 0;
    lock.spin *= left;
    lock.twist *= left;
    lock.off.multiplyScalar(left);
    if (lock.off.lengthSq() < 4e-6) lock.off.set(0, 0, 0);
  }

  // ----- head toward what the hero is looking at -----
  private turnHead(f: AnimatorFrame, wanted: number): void {
    const head = this.bones.get('Head');
    const neck = this.bones.get('Neck');
    if (!head) return;

    let yaw = 0;
    let pitch = 0;
    let weight = 0;
    if (f.lookAt && wanted > 0) {
      head.getWorldPosition(_v);
      _v2.subVectors(f.lookAt, _v);
      // Angles of the target relative to where the body faces.
      const rel = Math.atan2(_v2.x, _v2.z) - f.yaw;
      const off = Math.atan2(Math.sin(rel), Math.cos(rel));
      // The further round the target is, the less the head follows, down to nothing well
      // before it is behind. So when a target passes behind the hero the head is already
      // facing forward, and it never swings from one shoulder across to the other.
      const [fadeFrom, fadeTo, reach, share] = f.lookFocused ? [1.5, 2.2, 1.15, 1] : [0.7, 1.35, 0.8, 0.55];
      weight = 1 - THREE.MathUtils.smoothstep(Math.abs(off), fadeFrom, fadeTo);
      if (weight > 0.02) {
        yaw = THREE.MathUtils.clamp(off, -reach, reach) * share;
        pitch = THREE.MathUtils.clamp(Math.atan2(_v2.y, Math.hypot(_v2.x, _v2.z)), -0.6, 0.5) * share;
      }
    }
    // Each on a spring, the neck a little slower than the head: the head goes first, and neither starts at full speed.
    const { look } = this;
    const rate = f.lookFocused ? 12 : 9;
    glideTo(look.weight, weight * wanted, 10, f.dt);
    // With nothing to look at the angles ease back to centre, never across to the other side.
    glideTo(look.yaw, yaw, rate, f.dt);
    glideTo(look.pitch, pitch, rate, f.dt);
    glideTo(look.neckYaw, yaw, rate * 0.75, f.dt);
    glideTo(look.neckPitch, pitch, rate * 0.75, f.dt);
    if (look.weight.x < 0.005) return;

    // The standing move looks round by itself. While he looks at something that is taken off, or the two add up and the
    // head goes past what he looks at.
    const { yaw: headYaw } = look;
    const idle = 1 - Math.min(1, this.speed / Math.max(this.set.walkSpeed * 0.7, 0.01));
    let own = 0;
    if (idle > 0) {
      const face = _v3.copy(this.faceAhead).transformDirection(head.matrixWorld);
      own = Math.atan2(face.x, face.z) - f.yaw;
      own = Math.atan2(Math.sin(own), Math.cos(own)) * idle * this.moveShare * THREE.MathUtils.smoothstep(Math.abs(headYaw.x), 0.08, 0.3);
    }
    // Turn the neck part of the way and the head the rest, in the body's own frame.
    if (neck) this.turnToLook(neck, f.yaw, look.neckYaw.x - own, look.neckPitch.x, 0.35 * look.weight.x);
    this.turnToLook(head, f.yaw, headYaw.x - own, look.pitch.x, (neck ? 0.65 : 1) * look.weight.x);
  }

  /** Turn a bone by a share of a look (left and up are positive), in the body's own frame. */
  private turnToLook(bone: THREE.Bone, bodyYaw: number, yaw: number, pitch: number, share: number): void {
    _yawQ.setFromAxisAngle(UP, bodyYaw);
    _q.setFromEuler(_euler.set(-pitch * share, yaw * share, 0, 'YXZ'));
    // world delta = bodyYaw * local turn * bodyYaw^-1
    _q2.copy(_yawQ).multiply(_q).multiply(_yawQ.invert());
    rotateBoneWorld(bone, _q2);
  }

  // ----- a hand to a point, palm turned to face it -----
  private reachWith(reach: ReachSpec, f: AnimatorFrame): void {
    const rig = this.hands.get(reach.hand);
    if (!rig || reach.weight <= 0.001) return;
    const target = reach.space === 'torso' ? this.torsoToWorld(reach.target, _target) : reach.target;
    const hand = rig.limb.end;
    if (reach.at || reach.palm) this.touching[reach.hand] = Math.max(this.touching[reach.hand], reach.weight);
    if (reach.at) this.landing[reach.hand] = reach.at;
    if (reach.firm && !reach.at) {
      this.firm[reach.hand].target.copy(target);
      this.firm[reach.hand].weight = reach.weight;
    }
    this.seated[reach.hand] = Math.max(this.seated[reach.hand], (reach.seat ?? 0) * reach.weight);
    // With a point of the hand named, that point is what arrives: this far of the way there.
    const wanted = _hit;
    if (reach.at) wanted.copy(reach.at).applyMatrix4(hand.matrixWorld).lerp(target, reach.weight);
    /** Move the wrist so the named point of the hand lands where it is wanted. */
    const land = () => {
      const off = _w.copy(reach.at!).applyMatrix4(hand.matrixWorld).sub(wanted);
      rig.limb.reach(hand.getWorldPosition(_s).sub(off), 1);
      return off.length();
    };
    if (reach.exact && reach.grip && reach.at) {
      this.reachExactly(rig, reach.hand, reach.grip, target, reach.at, reach.weight);
      return;
    }
    if (reach.at) land();
    else rig.limb.reach(target, reach.weight);
    // How the hand is to be turned, if the reach says: the elbow is placed with that in mind.
    let grip: THREE.Quaternion | null = null;
    const gripWeight = reach.weight * (reach.gripWeight ?? 1);
    // (Even at no weight at all: a reach that turns the hand at the wrist does so from start
    // to finish, so nothing changes at the moment the turn fades out.)
    if (reach.grip) {
      grip = _q4.copy(reach.grip);
      if (reach.space === 'torso') grip.premultiply(this.torsoQ);
    }
    // A palm and fingers both given say all of how the hand is turned: that is a grip, and goes the grip's
    // way, with the forearm rolling and the elbow placed for it. (Turned by the wrist alone, a hand bringing
    // food to the mouth could not get its fingers up toward the lips: the berry stopped 18 cm short.)
    const fromPalm = !grip && !!reach.palm && !!reach.fingers;
    if (fromPalm) {
      const palm = _v.copy(reach.palm!);
      const fingers = _v2.copy(reach.fingers!);
      if (reach.space === 'torso') {
        palm.transformDirection(this.torsoMatrix);
        fingers.transformDirection(this.torsoMatrix);
      }
      palm.normalize();
      fingers.addScaledVector(palm, -fingers.dot(palm));
      if (fingers.lengthSq() > 1e-4) {
        fingers.normalize();
        _m.makeBasis(fingers, palm, _v3.crossVectors(fingers, palm));
        _m2.makeBasis(rig.fingers, rig.palm, _v3.crossVectors(rig.fingers, rig.palm));
        grip = _q4.setFromRotationMatrix(_m).multiply(_q.setFromRotationMatrix(_m2).invert());
      }
    }
    if (this.steerElbows) this.steerElbow(rig, reach.hand, reach.weight, f.dt, grip, gripWeight);
    if (grip && (f.swinging || fromPalm)) this.rollForearm(rig, reach.hand, grip, gripWeight, f.dt);
    if (grip) {
      // The turn is made at the wrist, as a wrist makes it: from how the clips have the hand
      // on the forearm, toward the nearest the wrist can get to the grip's own turn, by the
      // share asked for. Both of those are turns within a wrist's range, so going from one to
      // the other is a short and settled way. (Blending the hand's turn in the world, between
      // where the clips point it and where the grip wants it, is neither: those can be half a
      // circle apart, with no one shortest way round, and the tool flips over between frames.)
      const clipTurn = this.clipHandTurn[reach.hand];
      let swing = this.wrist.swing;
      for (let pass = 0; pass < 4; pass++) {
        this.turnHand(rig, _q2.copy(grip), swing);
        hand.quaternion.copy(_q.copy(clipTurn).slerp(hand.quaternion, gripWeight));
        hand.updateWorldMatrix(false, true);
        if (!reach.at) break;
        // Getting the point of the hand that holds onto its target comes first: the further
        // short it still is, the more of its turn the wrist gives back. (A smooth measure, the
        // same number of times every frame, so the answer does not change from frame to frame.)
        swing *= 1 - 0.5 * THREE.MathUtils.smoothstep(land(), 0.004, 0.04);
      }
      // (How much of its turn a wrist gives back for the last centimetres can change from all to nothing between two
      // frames with the arm swinging at a run: the hand went round 30 degrees and back, and moved 8 cm by it.)
      if (reach.at) {
        const was = this.wristWas[reach.hand];
        if (was.frame === this.frame - 1) {
          hand.quaternion.copy(was.turn.rotateTowards(hand.quaternion, WRIST_PACE * f.dt));
          hand.updateWorldMatrix(false, true);
          land();
        } else was.turn.copy(hand.quaternion);
        was.frame = this.frame;
      }
    }
    if (!reach.palm || fromPalm) return;

    // Fingers point up along the surface the palm faces; for a palm facing the ground or the
    // sky, they point the way the hero faces.
    const palm = _v.copy(reach.palm);
    if (reach.space === 'torso') palm.transformDirection(this.torsoMatrix);
    palm.normalize();
    const fingers = _v2.copy(UP).addScaledVector(palm, -UP.dot(palm));
    if (reach.fingers) {
      fingers.copy(reach.fingers);
      if (reach.space === 'torso') fingers.transformDirection(this.torsoMatrix);
      fingers.addScaledVector(palm, -fingers.dot(palm));
    }
    if (fingers.lengthSq() < 0.1) {
      fingers.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
      fingers.addScaledVector(palm, -fingers.dot(palm));
    }
    fingers.normalize();

    // The rotation that carries the hand's own finger and palm axes onto those directions.
    _m.makeBasis(fingers, palm, _v3.crossVectors(fingers, palm));
    _m2.makeBasis(rig.fingers, rig.palm, _v3.crossVectors(rig.fingers, rig.palm));
    _q.setFromRotationMatrix(_m).multiply(_q2.setFromRotationMatrix(_m2).invert());

    hand.getWorldQuaternion(_q2);
    this.turnHand(rig, _q2.slerp(_q, reach.weight));
  }

  /**
   * A reach is made with more than the arm. When the target is further than the arm is long,
   * the body goes after it the way a body does: the shoulder is carried toward it on the
   * collar bone, the chest turns to bring that shoulder round, and the back bends toward it.
   * Each does only as much as is still needed, within its own range.
   */
  private followReach(rig: HandRig, target: THREE.Vector3, weight: number, yaw: number, wholeBody: boolean, range = 1, body = 1): number {
    const shoulder = rig.limb.root;
    // The arm reaches comfortably to a little short of straight.
    const comfortable = rig.length * 0.94;
    const short = () => shoulder.getWorldPosition(_a).distanceTo(target) - comfortable;
    let lack = short();
    if (lack <= 0) return lack;

    /** Turn `bone` about its own joint so the shoulder moves toward the target, by what is lacking, up to `limit`. Returns the turn used. */
    const toward = (bone: THREE.Object3D, limit: number, axisOnly: THREE.Vector3 | null) => {
      const lever = _b.subVectors(_a, bone.getWorldPosition(_v));
      const pull = _c.subVectors(target, _a);
      const axis = _axis.crossVectors(lever, pull);
      // How much a turn about the one axis allowed would help, -1..1: nothing when the target
      // is square to it. (Not just which way: a turn that is all one way or all the other
      // flips the whole chest over the moment the target crosses in front of the shoulder.)
      let use = 1;
      if (axisOnly) {
        use = THREE.MathUtils.clamp((3 * axis.dot(axisOnly)) / Math.max(lever.length() * pull.length(), 1e-6), -1, 1);
        axis.copy(axisOnly);
      }
      const arm = axisOnly ? lever.addScaledVector(axisOnly, -lever.dot(axisOnly)).length() : lever.length();
      if (limit <= 0.001 || axis.lengthSq() < 1e-8 || arm < 0.03) return 0;
      const angle = Math.min(limit, lack / arm) * weight * use;
      rotateBoneWorld(bone, _q.setFromAxisAngle(axis.normalize(), angle));
      lack = short();
      return Math.abs(angle);
    };

    // Each joint has its range; a turn moves the shoulder along an arc, so go round a few times.
    const chest = wholeBody ? this.bones.get('Spine1') : null;
    const spine = wholeBody ? this.bones.get('Spine') : null;
    const sideways = _v2.set(Math.cos(yaw), 0, -Math.sin(yaw));
    let collarLeft = 0.38 * range;
    let chestLeft = 0.5 * range * body;
    let spineLeft = 0.6 * range * body;
    for (let round = 0; round < 3 && lack > 0.002; round++) {
      // The collar bone lifts or carries the shoulder forward; the chest turns about the
      // upright axis; the back bends about the hero's own left-right axis.
      if (rig.collar) collarLeft -= toward(rig.collar, collarLeft, null);
      if (lack > 0 && chest) chestLeft -= toward(chest, chestLeft, UP);
      if (lack > 0 && spine) spineLeft -= toward(spine, spineLeft, sideways);
    }
    return lack;
  }

  /** How far each forearm is rolled now. */
  private forearmRoll = { left: 0, right: 0 };
  /**
   * Palm up or palm down is not done by the wrist: the two bones of the forearm roll round each other,
   * all the way from the elbow. So before the wrist turns to a grip, the forearm takes most of the roll.
   */
  private rollForearm(rig: HandRig, hand: Hand, grip: THREE.Quaternion, weight: number, dt: number): void {
    const { mid, end } = rig.limb;
    const axis = _axis.subVectors(end.getWorldPosition(_a), mid.getWorldPosition(_b)).normalize();
    // The turn from a straight wrist to the grip, and how much of it is about the forearm's own line.
    const need = _q.copy(mid.getWorldQuaternion(_q2)).multiply(rig.rest).invert().premultiply(grip);
    let roll = 2 * Math.atan2(need.x * axis.x + need.y * axis.y + need.z * axis.z, need.w);
    // Of the two ways round, the one that goes on from where it was.
    const was = this.forearmRoll[hand];
    while (roll - was > Math.PI) roll -= Math.PI * 2;
    while (roll - was < -Math.PI) roll += Math.PI * 2;
    const wanted = THREE.MathUtils.clamp(roll * 0.62, -FOREARM_ROLL, FOREARM_ROLL);
    const most = 16 * Math.max(dt, 1e-3);
    this.forearmRoll[hand] = was + THREE.MathUtils.clamp(wanted - was, -most, most);
    rotateBoneWorld(mid, _q.setFromAxisAngle(axis, this.forearmRoll[hand] * weight));
  }

  /**
   * A hand turned exactly as `grip` (in the world) with its point `at` on `target`, all in this frame (ReachSpec.exact).
   * Three rounds of: the hand turned and its point landed; the elbow swung round the line from shoulder to wrist to
   * where the wrist is bent least (staying where it is while the wrist is within half a radian, so that it does not
   * flick); the forearm rolled about its own length by what is left of the turn about it. Last, the wrist's range is
   * kept. `weight` under 1 goes that share of the way from the arm as it was.
   */
  private reachExactly(rig: HandRig, side: Hand, grip: THREE.Quaternion, target: THREE.Vector3, at: THREE.Vector3, weight: number): void {
    const { root, mid, end: hand } = rig.limb;
    const before = [root.quaternion.clone(), mid.quaternion.clone(), hand.quaternion.clone()];
    const land = () => {
      const off = _w.copy(at).applyMatrix4(hand.matrixWorld).sub(target);
      rig.limb.reach(hand.getWorldPosition(_s).sub(off), 1);
      setBoneWorldQuaternion(hand, grip);
      hand.updateWorldMatrix(false, true);
      return off.length();
    };
    setBoneWorldQuaternion(hand, grip);
    hand.updateWorldMatrix(false, true);
    land();
    land();
    // The elbow, round the line from shoulder to wrist, and with it the forearm's roll about its own length: each
    // place of the elbow is judged by what the wrist would still be short of the grip there, within its real range.
    const a = root.getWorldPosition(_a);
    const axis = _axis.subVectors(hand.getWorldPosition(_c), a);
    if (axis.length() > 0.02) {
      axis.normalize();
      const foreQ = mid.getWorldQuaternion(new THREE.Quaternion());
      const along0 = _v.subVectors(hand.getWorldPosition(_c), mid.getWorldPosition(_b)).normalize().clone();
      const turn = new THREE.Quaternion();
      const fore = new THREE.Quaternion();
      const along = new THREE.Vector3();
      const bend = new THREE.Quaternion();
      const kept = new THREE.Quaternion();
      let best = { cost: Infinity, angle: 0, roll: 0 };
      for (let step = -18; step < 18; step++) {
        const angle = (step / 18) * Math.PI;
        turn.setFromAxisAngle(axis, angle);
        fore.copy(turn).multiply(foreQ);
        along.copy(along0).applyQuaternion(turn);
        const need = _q.copy(fore).multiply(rig.rest).invert().premultiply(grip);
        let roll = 2 * Math.atan2(need.x * along.x + need.y * along.y + need.z * along.z, need.w);
        if (roll > Math.PI) roll -= Math.PI * 2;
        if (roll < -Math.PI) roll += Math.PI * 2;
        roll = THREE.MathUtils.clamp(roll, -FOREARM_ROLL, FOREARM_ROLL);
        fore.premultiply(_q2.setFromAxisAngle(along, roll));
        bend.copy(fore).multiply(rig.rest).invert().multiply(grip);
        limitSwingTwist(kept.copy(bend), rig.fingers, this.wrist.swing, this.wrist.twist);
        // (Staying where the elbow is counts a little, so that it does not flick between two places as good.)
        const cost = kept.angleTo(bend) + 0.04 * Math.abs(angle) + 0.02 * Math.abs(roll);
        if (cost < best.cost) best = { cost, angle, roll };
      }
      if (Math.abs(best.angle) > 1e-3) rotateBoneWorld(root, _q.setFromAxisAngle(axis, best.angle));
      if (Math.abs(best.roll) > 1e-3) {
        const now = _axis.subVectors(hand.getWorldPosition(_a), mid.getWorldPosition(_b)).normalize();
        rotateBoneWorld(mid, _q.setFromAxisAngle(now, best.roll));
      }
      setBoneWorldQuaternion(hand, grip);
      hand.updateWorldMatrix(false, true);
    }
    // What a wrist can give, and the point back on its target with the hand so.
    this.turnHand(rig, _q4.copy(grip));
    for (let pass = 0; pass < 2; pass++) {
      const off = _w.copy(at).applyMatrix4(hand.matrixWorld).sub(target);
      hand.getWorldQuaternion(_q2);
      rig.limb.reach(hand.getWorldPosition(_s).sub(off), 1);
      setBoneWorldQuaternion(hand, _q2);
      hand.updateWorldMatrix(false, true);
    }
    this.forearmRoll[side] = 0;
    if (weight < 0.999) {
      [root, mid, hand].forEach((bone, i) => bone.quaternion.copy(before[i].slerp(bone.quaternion, weight)));
      root.updateWorldMatrix(false, true);
    }
  }

  /** Where the body's root was last put (the game's place for him as of the last update). */
  get rootPosition(): THREE.Vector3 {
    return this.glb.root.position;
  }

  /** Where a knee is now, in the world: the joint between thigh and shin. */
  kneePoint(side: Hand, out: THREE.Vector3): THREE.Vector3 | null {
    const leg = this.legs[side === 'left' ? 0 : 1];
    return leg ? leg.limb.mid.getWorldPosition(out) : null;
  }

  /** How a foot is turned now, in the world. */
  footTurn(side: Hand, out: THREE.Quaternion): THREE.Quaternion | null {
    const leg = this.legs[side === 'left' ? 0 : 1];
    return leg ? leg.foot.getWorldQuaternion(out) : null;
  }

  /** How high an ankle is over the ground with the foot flat on it. */
  get ankleHeight(): number {
    return this.footRestY;
  }

  /** How a foot is turned, in the world, flat on the ground under someone facing `yaw`, toes a little out. */
  flatFoot(side: Hand, yaw: number, out: THREE.Quaternion): THREE.Quaternion {
    return out.setFromAxisAngle(UP, yaw + (side === 'left' ? 0.14 : -0.14)).multiply(this.flatFeet[side === 'left' ? 0 : 1] ?? _identityQ);
  }

  /** Where an ankle is now, in the world. */
  anklePoint(side: Hand, out: THREE.Vector3): THREE.Vector3 | null {
    const leg = this.legs[side === 'left' ? 0 : 1];
    return leg ? leg.foot.getWorldPosition(out) : null;
  }

  /** Turn a hand to an orientation in the world, as far as the wrist goes. */
  private turnHand(rig: HandRig, world: THREE.Quaternion, swing = this.wrist.swing): void {
    const hand = rig.limb.end;
    hand.parent!.getWorldQuaternion(_q3);
    // The turn away from a straight wrist, in the hand's own frame, kept within the wrist's range.
    const bend = _q3.invert().multiply(world).premultiply(_q.copy(rig.rest).invert());
    limitSwingTwist(bend, rig.fingers, swing, this.wrist.twist, rig.wrist);
    hand.quaternion.copy(rig.rest).multiply(bend);
    hand.updateWorldMatrix(false, true);
    this.wristShort[rig.own === ARM.left ? 'left' : 'right'] = hand.getWorldQuaternion(_q3).angleTo(world);
  }

  // ----- standing up straighter than the clips do -----
  /**
   * Take out a share of the forward lean the walk and run clips have (see `upright`), bringing
   * the pelvis, the back and the neck onto one line that leans a little the way the hero is going.
   */
  private straighten(f: AnimatorFrame): void {
    const up = this.set.upright;
    const moving = THREE.MathUtils.clamp(this.speed / Math.max(this.set.walkSpeed * 0.6, 0.01), 0, 1);
    // Reaching for a tool on the body at a run, the back gives a little, or the hand falls short of the hip.
    const busy = f.reaches.some((r) => r.space === 'torso') ? 1 - 0.5 * this.runShare : 1;
    const wanted = up ? THREE.MathUtils.lerp(up.walk, up.run, this.runShare) * moving * this.moveLower * busy : 0;
    // Straightening up, or going down into a charge, takes most of a second, as it does (and
    // a sword being drawn or put away at a run is over the shoulder just when the stance changes).
    this.upright = smooth(this.upright, wanted, 3, f.dt);
    const chain = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'].map((name) => this.bones.get(name));
    if (this.upright < 0.01 || this.legs.length < 2 || chain.some((bone) => !bone)) {
      this.backLean = null;
      return;
    }
    const forward = _v.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    const side = _v2.set(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
    /** How far each length of the back, from the hips to the head, tips forward now. */
    const leans = chain.slice(0, 5).map((bone, i) => {
      const along = chain[i + 1]!.getWorldPosition(_a).sub(bone!.getWorldPosition(_b));
      return Math.atan2(along.dot(forward), along.y);
    });
    // Corrected by what the lean is over a few strides, so the back keeps its give from step to step.
    if (!this.backLean) this.backLean = leans;
    else leans.forEach((lean, i) => (this.backLean![i] = smooth(this.backLean![i], lean, 4, f.dt)));
    // The whole back goes onto one line, pelvis and all: straightened only above the waist, the
    // hips stay tipped forward and the shoulders are thrown back over them.
    const line = THREE.MathUtils.lerp(0.035, 0.15, this.runShare);
    const thighs = this.legs.map(({ limb }) => limb.root.getWorldQuaternion(new THREE.Quaternion()));
    let turned = 0;
    for (let i = 0; i < 5; i++) {
      const wanted = i === 4 ? line + 0.1 : line;
      const correction = (wanted - this.backLean[i]) * this.upright;
      rotateBoneWorld(chain[i]!, _q.setFromAxisAngle(side, correction - turned));
      turned = correction;
      // The legs stay as the clips have them under the straighter pelvis.
      if (i === 0) {
        this.legs.forEach(({ limb }, k) => {
          limb.root.quaternion.copy(limb.root.parent!.getWorldQuaternion(_q).invert().multiply(thighs[k]));
          limb.root.updateWorldMatrix(false, true);
        });
      }
    }
    // The clips hold the head up to look ahead over a leaning body: most of that comes out too.
    rotateBoneWorld(chain[5]!, _q.setFromAxisAngle(side, -turned * 0.7));
  }

  // ----- arms that hang and swing by themselves -----
  /**
   * For a stance whose clips have the arms up in a guard: let them hang, and swing each one
   * against the leg on its side, as arms do. The swing is read from where the feet are, so it
   * stays in step at any speed. A loaded arm swings less; running bends the elbows.
   */
  private swingArms(f: AnimatorFrame): void {
    const share = this.armSwing * this.moveShare;
    if (share < 0.01 || !this.hips || this.legs.length < 2) return;
    const forward = _v.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    const hips = this.hips.getWorldPosition(_a);
    const ahead = this.legs.map(({ foot }) => foot.getWorldPosition(_b).sub(hips).dot(forward));
    // Left foot ahead of the right swings the right arm forward.
    const stride = THREE.MathUtils.clamp((ahead[0] - ahead[1]) / (2 * this.hipHeight), -0.5, 0.5);
    const side = _axis.set(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
    for (const hand of ['left', 'right'] as const) {
      const chain = this.armHang.get(hand);
      if (!chain || chain.length < 4) continue;
      const [, arm, fore] = chain;
      // (The weight comes on and off the arm over a moment: a tool that leaves the hand does
      // not change how the arm hangs in one frame.)
      this.loadNow[hand] = smooth(this.loadNow[hand], this.load.get(hand) ?? 0, 7, f.dt);
      const light = 1 / (1 + this.loadNow[hand] / 1.5);
      // Walking, the hand swings from just behind the hip to just ahead of it; running, the
      // elbow bends toward a right angle and the hand comes up to the chest, no higher.
      const swing = (hand === 'right' ? stride : -stride) * (1.0 + 0.25 * this.runShare) * light;
      const bend = (1.0 * this.runShare + 0.35 * Math.max(0, swing)) * (0.4 + 0.6 * light) + (1 - light) * 0.35;
      // Where the clips have the arm, to blend from.
      const clip = chain.map(({ bone }) => _clipArm[chain.findIndex((c) => c.bone === bone)].copy(bone.quaternion));
      for (const { bone, hang } of chain) bone.quaternion.copy(hang);
      chain[0].bone.updateWorldMatrix(false, true);
      // An arm hangs from the shoulder by its own weight, whichever way the chest is tipped:
      // straight down and a little out, not along a leaning body.
      const down = _b.subVectors(fore.bone.getWorldPosition(_b), arm.bone.getWorldPosition(_c)).normalize();
      // (Moving, the elbows come in to the sides. What is hung at the hip pushes them out again, if it has to.)
      const outward = THREE.MathUtils.lerp(ARM_HANG * 0.8, 0.17, this.runShare);
      const plumb = _c.copy(side).multiplyScalar((hand === 'left' ? 1 : -1) * Math.sin(outward));
      plumb.y = -Math.cos(outward);
      rotateBoneWorld(arm.bone, _q.setFromUnitVectors(down, plumb));
      rotateBoneWorld(arm.bone, _q.setFromAxisAngle(side, -swing));
      rotateBoneWorld(fore.bone, _q.setFromAxisAngle(side, -bend));
      // The bent forearm points in toward the middle of the chest, not straight ahead or out.
      // (One with a tool in its hand goes straight, so the tool is not swung across the body.)
      rotateBoneWorld(arm.bone, _q.setFromAxisAngle(UP, (hand === 'left' ? -1 : 1) * (0.08 + 0.16 * this.runShare) * Math.max(0, 1 - this.loadNow[hand])));
      chain.forEach(({ bone }, i) => bone.quaternion.copy(clip[i].slerp(bone.quaternion, share)));
      chain[0].bone.updateWorldMatrix(false, true);
    }
  }

  // ----- a long tool carried clear of the shield -----
  /**
   * The walk and run were recorded with a smaller shield: with this one, the blade crosses
   * the shield's face for part of every stride. Moving with a tool in one hand and a shield
   * on the other arm, the tool is carried turned a little away from the shield, the same
   * amount all through the stride, so there is nothing for the two to meet over.
   */
  private carryClear(f: AnimatorFrame): void {
    const tool = this.riders.get('right');
    const shield = this.riders.get('left');
    const rig = this.hands.get('right');
    const wanted = tool?.inHand && shield?.disc && shown(tool.object) && shown(shield.object) ? THREE.MathUtils.clamp(this.speed / Math.max(this.set.walkSpeed * 0.6, 0.01), 0, 1) * this.moveShare : 0;
    this.carryShare = smooth(this.carryShare, wanted, 8, f.dt);
    if (!rig || this.carryShare < 0.01) return;
    const forward = _v.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    const side = _v2.set(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
    // Tip the blade over toward the hero's right, and forward and down.
    rotateBoneWorld(rig.limb.end, _q.setFromAxisAngle(forward, this.carry.tilt * this.carryShare));
    rotateBoneWorld(rig.limb.end, _q.setFromAxisAngle(side, this.carry.drop * this.carryShare));
  }

  // ----- nothing inside the body -----
  /**
   * Move each arm, and what rides on it, out of the body and off the things hanging on the
   * body. Whatever is deepest is dealt with first, a few times over:
   *  - a tool in the hand turns at the wrist, as far as a wrist turns;
   *  - the elbow swings round the shoulder-wrist line, which leaves the hand where it is;
   *  - the hand is drawn back along the way out, bending the elbow;
   *  - otherwise the whole arm turns at the shoulder.
   * What was added last frame is let go of gradually, so an arm does not snap back the moment it is clear.
   */
  private keepClear(dt: number, fast = false): void {
    const ease = fast ? 0.8 : FIX_EASE;
    const step = fast ? FIX_STEP * 5 : FIX_STEP;
    const release = Math.exp(-RELEASE_RATE * Math.max(dt, 1e-3));
    const found = { depth: 0, index: -1, ridden: false };
    // Twice round: an arm moved out of the way of one thing may have moved into the other arm's.
    for (let round = 0; round < 2; round++) {
      for (const [hand, rig] of this.hands) {
        this.collider.update();
        const { root, mid, end } = rig.limb;
        const bones = [root, mid, end] as const;
        let fix = this.armFix.get(hand);
        if (!fix) this.armFix.set(hand, (fix = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()]));
        const rider = this.riders.get(hand);
        const riding = rider && shown(rider.object) ? rider : null;
        const allowed = this.ignored.get(hand) ?? null;
        // A hand that is reaching for something on the body is meant to end up against it: its
        // own thickness stops counting as the reach completes, and it may press in a little.
        const thin = 1 - this.touching[hand];
        const shoulder = _a;
        const elbow = _b;
        const wrist = _c;

        /** The deepest thing in the way of the arm or of what rides on it, as it is posed now. */
        const deepest = () => {
          root.getWorldPosition(shoulder);
          mid.getWorldPosition(elbow);
          end.getWorldPosition(wrist);
          found.depth = 0;
          found.index = -1;
          found.ridden = false;
          for (let i = 0; i < ARM_POINTS.length; i++) {
            const { on, at } = ARM_POINTS[i];
            if (on === 'upper') _p.lerpVectors(shoulder, elbow, at);
            else if (on === 'fore') _p.lerpVectors(elbow, wrist, at);
            else _p.copy(rig.fingers).transformDirection(end.matrixWorld).multiplyScalar(at).add(wrist);
            const isHand = on === 'hand';
            const radius = rig.radii[i] * (isHand ? thin : 1);
            // The hand can come down on its own shoulder; the rest of the arm grows out of it.
            let d = this.collider.probe(_p, radius, isHand ? rig.own : rig.whole, _contact) - rig.slack[i] - (isHand ? 0.02 * (1 - thin) : 0);
            if (this.trace && d > 0.002) this.trace.push(`${hand} ${on}@${at} ${(d * 100).toFixed(1)}cm in ${_contact.bone}`);
            if (d > found.depth) {
              found.depth = d;
              found.index = i;
              _n.copy(_contact.normal);
              _hit.copy(_p);
            }
            for (const thing of this.obstacles) {
              // Not what this arm itself carries, and the hand may touch what it is going for.
              // (and the forearm behind that hand comes in beside it).
              if (!shown(thing.object) || thing.object === rider?.object || (thing.object === allowed && (isHand || (on === 'fore' && at >= 0.5)))) continue;
              for (let k = 0; k < thing.points.length; k += 3) {
                _w.set(thing.points[k], thing.points[k + 1], thing.points[k + 2]).applyMatrix4(thing.object.matrixWorld);
                const gap = _w.distanceTo(_p);
                // Against a hard thing the upper arm counts at its full thickness, sleeve and all.
                d = (on === 'upper' ? rig.radii[i] * 2.2 : radius) + 0.03 - gap;
                if (this.trace && d > 0.002) this.trace.push(`${hand} ${on}@${at} ${(d * 100).toFixed(1)}cm on ${thing.object.name}`);
                if (d > found.depth && gap > 1e-4) {
                  found.depth = d;
                  found.index = i;
                  _n.subVectors(_p, _w).divideScalar(gap);
                  _hit.copy(_p);
                }
              }
            }
          }
          if (riding) {
            const skip = rig.own | ARM.hands;
            // A shield is wide and the body under it is only roughly known: keep it a little further off.
            const margin = (riding.inHand ? 0.012 : 0.025) * thin;
            for (let k = 0; k < riding.points.length; k += 3) {
              _w.set(riding.points[k], riding.points[k + 1], riding.points[k + 2]).applyMatrix4(riding.object.matrixWorld);
              // Hair stands out past the head's measured shape: a thing in the hand is kept further off the head.
              const body = this.collider.probe(_w, margin, skip, _contact);
              const hair = riding.inHand ? this.collider.probe(_w, margin + 0.045, ~PART.head, _contact2) : 0;
              if (hair > body) {
                _contact.normal.copy(_contact2.normal);
                _contact.bone = _contact2.bone;
              }
              const d = Math.max(body, hair) * (1 - this.seated[hand]);
              if (this.trace && d > 0.002) this.trace.push(`${hand} rider ${(d * 100).toFixed(1)}cm in ${_contact.bone}`);
              if (d > found.depth) {
                found.depth = d;
                found.ridden = true;
                _n.copy(_contact.normal);
                _hit.copy(_w);
              }
            }
            // A thing in this hand stays on one side of the shield strapped to the other arm.
            const shield = riding.inHand ? this.riders.get(hand === 'left' ? 'right' : 'left') : null;
            if (shield?.disc && shown(shield.object) && this.keepClearOfShield) {
              const { centre, axis, radius, half } = shield.disc;
              _m.copy(shield.object.matrixWorld).invert();
              // How far each side's face is past the worst point within the shield's rim, and
              // whether the thing is in or through the shield at all.
              let front = 0;
              let back = 0;
              let frontAt = -1;
              let backAt = -1;
              let inside = false;
              let ahead = false;
              let behind = false;
              for (let k = 0; k < riding.points.length; k += 3) {
                _w.set(riding.points[k], riding.points[k + 1], riding.points[k + 2]).applyMatrix4(riding.object.matrixWorld).applyMatrix4(_m).sub(centre);
                const along = _w.dot(axis);
                if (_w.addScaledVector(axis, -along).length() > radius + SHIELD_GAP) continue;
                if (Math.abs(along) < half) inside = true;
                if (along > 0) ahead = true;
                else behind = true;
                if (half + SHIELD_GAP - along > front) {
                  front = half + SHIELD_GAP - along;
                  frontAt = k;
                }
                if (half + SHIELD_GAP + along > back) {
                  back = half + SHIELD_GAP + along;
                  backAt = k;
                }
              }
              if (inside || (ahead && behind)) {
                // Keep to the side that takes the smaller move, and do not change sides lightly.
                let side = front <= back ? 1 : -1;
                if (this.shieldSide !== 0 && (this.shieldSide > 0 ? front : back) < (this.shieldSide > 0 ? back : front) + 0.03) side = this.shieldSide;
                this.shieldSide = side;
                // Only so much a frame: the tool is eased out of the shield over a few frames, not
                // thrown clear in one, which reads as a flicker. (What is added carries over.)
                const d = Math.min(side > 0 ? front : back, SHIELD_STEP);
                const at = side > 0 ? frontAt : backAt;
                if (this.trace && d > 0.002) this.trace.push(`${hand} rider ${(d * 100).toFixed(1)}cm through the shield`);
                if (d > found.depth && at >= 0) {
                  found.depth = d;
                  found.ridden = true;
                  _n.copy(axis).multiplyScalar(side).transformDirection(shield.object.matrixWorld);
                  _hit.set(riding.points[at], riding.points[at + 1], riding.points[at + 2]).applyMatrix4(riding.object.matrixWorld);
                }
              } else {
                this.shieldSide = 0;
              }
            }
          }
          return found.depth;
        };
        /** Turn `bone` about its joint at `pivot` to carry the point that is in the way out of it. */
        const turnOut = (bone: THREE.Object3D, pivot: THREE.Vector3, most: number): boolean => {
          const lever = _arm.subVectors(_hit, pivot);
          const length = lever.length();
          const axis = _s.crossVectors(lever, _n);
          const square = axis.length() / Math.max(length, 1e-6); // 1 when the way out is square to the lever
          if (length < 0.08 || square < 0.35) return false;
          rotateBoneWorld(bone, _q.setFromAxisAngle(axis.normalize(), Math.min(found.depth / (length * square), most)));
          return true;
        };

        const before = this.armBefore[hand];
        const soft = this.armSoft[hand];
        if (round === 0) {
          bones.forEach((b, i) => before[i].copy(b.quaternion));
          this.rawDepth[hand] = deepest();
          // Start from a fading share of last frame's correction.
          bones.forEach((b, i) => b.quaternion.premultiply(_q.copy(_identityQ).slerp(fix![i], release)));
          root.updateWorldMatrix(false, true);
        }

        let wristLeft = WRIST_DEFLECT;
        for (let pass = 0; pass < 10; pass++) {
          const depth = deepest();
          if (depth < 0.002) break;
          const point = found.ridden ? null : ARM_POINTS[found.index];

          if (found.ridden && riding!.inHand) {
            // A thing in the hand: turn the wrist, while it has turn left.
            const fromWrist = _arm.subVectors(_hit, wrist);
            const axis = _s.crossVectors(fromWrist, _n);
            if (wristLeft > 0.01 && fromWrist.length() > 0.1 && axis.lengthSq() > 1e-8) {
              const angle = Math.min(depth / fromWrist.length() / Math.max(axis.length() / fromWrist.length(), 0.3), wristLeft, 0.3);
              wristLeft -= angle;
              rotateBoneWorld(end, _q.setFromAxisAngle(axis.normalize(), angle));
              continue;
            }
          } else if (found.ridden) {
            // A thing strapped to the forearm: open or close the elbow, or else turn the shoulder.
            if (pass % 2 === 0 ? turnOut(mid, elbow, 0.15) || turnOut(root, shoulder, 0.15) : turnOut(root, shoulder, 0.15) || turnOut(mid, elbow, 0.15)) continue;
            break;
          }
          // The upper arm or forearm: swing the elbow round the shoulder-wrist line.
          if (point && point.on !== 'hand') {
            const line = _s.subVectors(wrist, shoulder);
            const span = line.length();
            if (span > 0.02) {
              line.divideScalar(span);
              const radial = _w.subVectors(elbow, shoulder);
              radial.addScaledVector(line, -radial.dot(line));
              const radius = radial.length();
              const tangent = _p.crossVectors(line, radial).normalize();
              const along = _n.dot(tangent);
              const lever = radius * (point.on === 'upper' ? point.at : 1 - point.at);
              if (lever > 0.02 && Math.abs(along) > 0.3) {
                const angle = THREE.MathUtils.clamp(depth / (lever * along), -0.3, 0.3);
                end.getWorldQuaternion(_q2);
                rotateBoneWorld(root, _q.setFromAxisAngle(line, angle));
                setBoneWorldQuaternion(end, _q2);
                continue;
              }
            }
          }
          // The hand: draw it back the way out.
          if (point && point.on === 'hand') {
            rig.limb.reach(_w.copy(wrist).addScaledVector(_n, depth), 1);
            continue;
          }
          // Anything else: the whole arm turns at the shoulder.
          if (!turnOut(root, shoulder, 0.2)) break;
        }

        if (round === 1) {
          // A wrist bends only so far, whatever put the hand where it is.
          end.getWorldQuaternion(_q2);
          this.turnHand(rig, _q2);
          // First, do no harm: has all this left more in the way than the clips had?
          const after = deepest();
          this.debug.raw[hand] = this.rawDepth[hand];
          this.debug.after[hand] = after;
          this.debug.side = this.shieldSide;
          this.debug.restored[hand] = after > this.rawDepth[hand] + 0.004;
          const harm = after > this.rawDepth[hand] + 0.004;
          // What was added on top of the pose it started from changes only so fast from one
          // frame to the next: a correction eases in over a few frames and never snaps, in or
          // out. An arm thrown clear in one frame reads as a flicker, which is worse than the
          // moment of overlap it avoids. The same limit holds for an arm in the middle of a reach.
          bones.forEach((b, i) => {
            // Harm done: what was added stays as it was this frame (going back and forth
            // between two answers on alternate frames is itself a flicker).
            // Eased twice over (toward a value that is itself eased), so a correction starts
            // gently as well as stopping gently, and never faster than the limit.
            if (!harm) {
              soft[i].slerp(_q.copy(b.quaternion).multiply(_q3.copy(before[i]).invert()), ease);
              _q.copy(fix![i]).slerp(soft[i], ease);
              fix![i].rotateTowards(_q, step);
            }
            b.quaternion.copy(fix![i]).multiply(before[i]);
          });
          root.updateWorldMatrix(false, true);
          // The wrist's range is not eased: a wrist is never past it, even for a frame. Turning
          // the hand back into range moves the point of it that was landing on a grip: the
          // wrist is carried the same way back, so the palm stays where it had got to.
          const at = this.landing[hand];
          if (at) _hit.copy(at).applyMatrix4(end.matrixWorld);
          end.getWorldQuaternion(_q2);
          this.turnHand(rig, _q2);
          if (at) {
            const moved = _w.copy(at).applyMatrix4(end.matrixWorld).sub(_hit);
            rig.limb.reach(end.getWorldPosition(_s).sub(moved), 1);
          }
          // A firm reach: the hand back on what it is taking, the arm as the correction left it otherwise.
          const firm = this.firm[hand];
          if (firm.weight > 0.001) {
            end.getWorldQuaternion(_q2);
            rig.limb.reach(firm.target, firm.weight);
            setBoneWorldQuaternion(end, _q2);
            this.turnHand(rig, _q2);
          }
        }
      }
    }
  }

  /**
   * On the ground himself (a roll, a fall), a hand kept out of his body went into the ground instead: pushed off his
   * thighs in the tuck of a roll, 10 cm deep. It comes up as far as it must, its own turn kept.
   */
  private handsOffGround(f: AnimatorFrame): void {
    for (const rig of this.hands.values()) {
      const { end } = rig.limb;
      const wrist = end.getWorldPosition(_a);
      const tip = _b.copy(rig.fingers).transformDirection(end.matrixWorld).multiplyScalar(0.13);
      const under = f.position.y + 0.025 - (wrist.y + Math.min(0, tip.y));
      if (under <= 0) continue;
      end.getWorldQuaternion(_q2);
      wrist.y += under;
      rig.limb.reach(wrist, 1);
      setBoneWorldQuaternion(end, _q2);
    }
  }

  private rememberClipPose(): void {
    let i = 0;
    for (const bone of this.boneList) {
      bone.quaternion.toArray(this.clipPose, i);
      i += 4;
    }
    if (this.hips) this.clipHips.copy(this.hips.position);
    this.hasClipPose = true;
  }

  private restoreClipPose(): void {
    if (!this.hasClipPose) return;
    let i = 0;
    for (const bone of this.boneList) {
      bone.quaternion.fromArray(this.clipPose, i);
      i += 4;
    }
    if (this.hips) this.hips.position.copy(this.clipHips);
  }

  /** Close each finger joint with natural cascading curls and thumb opposition. */
  private shapeHands(dt: number): void {
    const keys: Array<keyof HandPose> = ['index', 'middle', 'ring', 'pinky', 'thumb', 'thumbIn', 'thumbOppose'];
    for (const [hand, joints] of this.fingers) {
      const base = this.handTarget.get(hand) ?? HAND_POSES.relaxed;
      const gripScale = this.handGripScale.get(hand) ?? 1;
      let now = this.handNow.get(hand);
      if (!now) {
        now = { ...base };
        this.handNow.set(hand, now);
      }
      for (const key of keys) {
        const scaled = key === 'thumbIn' || key === 'thumbOppose' ? base[key] : base[key] * (base === HAND_POSES.grip ? 1 / Math.max(0.75, gripScale) : 1);
        now[key] = smooth(now[key], scaled, 16, dt);
      }
      for (const joint of joints) {
        joint.bone.quaternion.copy(joint.rest);
        if (joint.swing) joint.bone.quaternion.multiply(_q.setFromAxisAngle(joint.swing, now.thumbIn));
        if (joint.oppose) joint.bone.quaternion.multiply(_q.setFromAxisAngle(joint.oppose, now.thumbOppose));
        const curlAngle = now[joint.part] * PHALANX_WEIGHT[joint.phalanx];
        joint.bone.quaternion.multiply(_q.setFromAxisAngle(joint.curl, curlAngle));
      }
    }
  }

  /**
   * With the hand where it has to be, the elbow is still free to swing round the line from
   * shoulder to wrist. Pick the position on that circle that keeps the whole arm clearest of
   * the body, leaning toward a natural one (out and down) and toward where it was last frame.
   */
  private steerElbow(rig: HandRig, hand: Hand, weight: number, dt: number, grip: THREE.Quaternion | null = null, gripWeight = 0): void {
    const { root, mid, end } = rig.limb;
    const a = root.getWorldPosition(_a);
    const b = mid.getWorldPosition(_b);
    const c = end.getWorldPosition(_c);
    const axis = _axis.subVectors(c, a);
    const span = axis.length();
    if (span < 0.02) return;
    axis.divideScalar(span);

    // The elbow's circle: its centre on the shoulder-wrist line, and the elbow's offset from it.
    const along = _v.subVectors(b, a).dot(axis);
    const centre = _centre.copy(a).addScaledVector(axis, along);
    const radial = _radial.subVectors(b, centre);
    const radius = radial.length();
    if (radius < 0.01) return; // arm dead straight: nothing to swing

    // Directions are kept in the torso's own space, so they hold when the hero leans or crouches.
    // How clear a point is of the body: 1.7 at a hand's breadth or more, 0.7 touching, less inside.
    const clearOf = (world: THREE.Vector3) => 1.7 - Math.min(this.collider.probe(world, 0.1, rig.whole), 0.2) / 0.1;
    const foreQ = mid.getWorldQuaternion(_q3);
    const dirToHero = (world: THREE.Vector3, out: THREE.Vector3) => out.copy(world).transformDirection(this.torsoInverse);

    const natural = _natural.set(hand === 'left' ? 0.65 : -0.65, -0.52, -0.28).normalize();
    // A reach that is just starting begins from where the clip has the elbow, not from where
    // some earlier reach left it.
    let previous = this.elbowDir.get(hand);
    if (!previous) {
      previous = new THREE.Vector3();
      this.elbowDir.set(hand, previous);
    }
    if (this.elbowFrame.get(hand) !== this.frame - 1) dirToHero(radial, previous).divideScalar(radius);
    this.elbowFrame.set(hand, this.frame);
    let bestScore = -Infinity;
    let bestAngle = 0;
    const STEPS = 24;
    for (let step = 0; step < STEPS; step++) {
      const angle = (step / STEPS) * Math.PI * 2 - Math.PI;
      const offset = _offset.copy(radial).applyAxisAngle(axis, angle);
      const elbow = _elbow.copy(centre).add(offset);
      // Clear at the elbow and halfway along each bone.
      let clear = clearOf(elbow);
      clear = Math.min(clear, clearOf(_p.lerpVectors(elbow, c, 0.5)));
      clear = Math.min(clear, clearOf(_p.lerpVectors(a, elbow, 0.5)));
      const dir = dirToHero(offset, _p).divideScalar(radius);
      // Being clear matters most, up to comfortably clear; past that it is no better; staying near where it was keeps the elbow from flicking.
      let score = 3.2 * Math.min(clear, 1.75) + 0.55 * dir.dot(natural) + 1.65 * dir.dot(previous);
      if (grip) {
        // With the hand to be turned a set way, prefer the elbow that asks least of the wrist.
        const fore = _q.setFromAxisAngle(axis, angle).multiply(foreQ);
        const bend = fore.invert().multiply(grip).premultiply(_q2.copy(rig.rest).invert());
        score -= 1.6 * gripWeight * Math.max(0, 2 * Math.acos(Math.min(1, Math.abs(bend.w))) - this.wrist.swing);
      }
      if (score > bestScore) {
        bestScore = score;
        bestAngle = angle;
      }
    }

    // Ease toward the chosen direction so the elbow glides instead of hopping between steps.
    const wanted = dirToHero(_offset.copy(radial).applyAxisAngle(axis, bestAngle), _p).divideScalar(radius);
    // The elbow swings toward the chosen direction at a limited speed, so it never whips round.
    const gap = previous.angleTo(wanted);
    const most = ELBOW_SWING_SPEED * Math.max(dt, 1e-3);
    if (gap > most) wanted.lerpVectors(previous, wanted, most / gap).normalize();
    previous.copy(wanted);

    // Back to the world, flattened onto the elbow's circle, and the signed turn that gets there.
    const target = _offset.copy(wanted).transformDirection(this.torsoMatrix);
    target.addScaledVector(axis, -target.dot(axis));
    if (target.lengthSq() < 1e-6) return;
    target.normalize();
    const from = _elbow.copy(radial).divideScalar(radius);
    const turn = Math.atan2(_p.crossVectors(from, target).dot(axis), from.dot(target)) * weight;
    if (Math.abs(turn) < 1e-3) return;

    end.getWorldQuaternion(_q2);
    rotateBoneWorld(root, _q.setFromAxisAngle(axis, turn));
    setBoneWorldQuaternion(end, _q2); // the hand keeps its own angle
  }

  /** Run `work` with the hero at the origin in its bind (T-) pose; the next update re-poses it. */
  private inBindPose(work: () => void): void {
    const root = this.glb.root;
    const position = root.position.clone();
    const quaternion = root.quaternion.clone();
    root.position.set(0, 0, 0);
    root.quaternion.identity();
    root.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) (obj as THREE.SkinnedMesh).skeleton.pose();
    });
    root.updateMatrixWorld(true);
    work();
    applyBuild(root);
    root.position.copy(position);
    root.quaternion.copy(quaternion);
    root.updateMatrixWorld(true);
  }
}
