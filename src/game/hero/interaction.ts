/**
 * Interactions: how the hero takes, holds and uses a thing, as data.
 *
 * Until now every use (eating, drinking, lifting) was a hand-written curve in game.ts, and every low thing was
 * reached with the same deep squat whatever it weighed. Here an interaction is
 *
 * - **what the thing is to the hands**: its mass, how many hands it needs (`massOf`, `handsFor`);
 * - **what that asks of the body**: the effort, mass over the hero's strength, decides how the body goes down
 *   to it (`planPosture`): a light thing low is reached with a bend at the hips and the knees part bent, a heavy
 *   one with the legs and a straight back; and how long it takes (`useSeconds`);
 * - **a short list of key poses for the hand** (`InteractionDef`), each placed on the thing, at the mouth, or
 *   where the clips have the hand at rest, with the way the palm faces and the shape of the fingers. Between
 *   keys the hand goes along an arc, at the pace a hand moves (minimum jerk: it starts and stops gently and is
 *   quickest in the middle), never along a straight line at an even speed.
 *
 * A new thing to take or use is a new definition, not new code. The checks that every one of them is held to
 * are the animation check's (`?verify`): joints in range, nothing through the body, hands that arrive, and the
 * skin not crushed (skinStrain.ts).
 */
import * as THREE from 'three';
import { ARM_REACH, kneesAhead, shouldersAt } from './bodyModel';
import type { Hand, HandPoseName } from './heroAnimator';

// ----- Weight and strength -----

/**
 * What the hero lifts from the ground with both hands without straining, in kilograms. A young man not used to
 * work; a guess, to be set against how play feels. Effort 1 is this much.
 */
export const HERO_STRENGTH = 30;

/** A thing's mass, in kilograms, where the thing itself does not say. */
export const MASS: Record<string, number> = {
  fruit: 0.05,
  /** Two cupped hands of water. */
  water: 0.15,
  item: 0.4,
  notice: 0,
  work: 0,
  /** A dry pine log 0.62 m long and 0.22 across: 0.024 m³ at about 340 kg/m³ (the owner's 5 to 10 kg; it was oak, 16). */
  log: 8,
  branch: 3,
  /** A dry stick 0.9 m long and 5 cm across. */
  stick: 1.2,
  /** Split at the workbench (docs/house-building.md): a log split along, a half log split again, a rail cut in half. */
  half_log: 8,
  rail: 3,
  short_rail: 1.5,
  door: 18,
  ladder: 9,
};

export interface Weighed {
  kind: string;
  material?: string;
  /** Its own mass, when it is known. */
  mass?: number;
}

export const massOf = (thing: Weighed): number => thing.mass ?? MASS[thing.kind === 'carry' ? thing.material ?? 'log' : thing.kind] ?? MASS.item;

/** Two hands for anything over a few kilograms. */
export const handsFor = (mass: number): 1 | 2 => (mass > 4 ? 2 : 1);

/** How hard it is for the hero, 0 (nothing) .. 1 (as much as he lifts comfortably) and on. One hand is a little over half as strong as two. */
export const effort = (mass: number, hands: 1 | 2 = handsFor(mass)): number => mass / (HERO_STRENGTH * (hands === 2 ? 1 : 0.55));

/**
 * How fast he goes with a thing in his arms, beside the carrying stance's own pace (heroBehaviour.ts: made for a log
 * of 8 kg). Only a thing that says its own mass differs (one the gift of size has changed, or a thing built small:
 * docs/size-gift.md): a little faster with a light one (1.12 with nothing to speak of), slower with a heavy one
 * (0.55 at 60 kg, the most he lifts). Every other thing is carried as before: exactly 1. In hundredths, so that the
 * stance is not set again for every gram. The numbers are guesses.
 */
export function carryPace(thing: { mass?: number }): number {
  if (thing.mass === undefined || !Number.isFinite(thing.mass)) return 1;
  const pace = thing.mass <= 8 ? 1 + 0.12 * (1 - Math.max(0, thing.mass) / 8) : 1 - 0.45 * Math.min(1, (thing.mass - 8) / 52);
  return Math.round(pace * 100) / 100;
}

// ----- Posture -----

export type Stance = 'stand' | 'stoop' | 'squat';

export interface Posture {
  stance: Stance;
  /** 0 standing .. 1 fully down on the heels: the knees bend. */
  crouch: number;
  /** Forward bend at the hips, radians. */
  lean: number;
}

/**
 * How the body goes down to a point `height` above the ground under the feet, for a thing of this effort.
 *
 * People pick a light thing off the floor with a bend at the hips and the knees part bent, and lift a heavy one
 * with the legs, back straight, close in. That also keeps the skin from being folded at the hips and the knees
 * both at once (see docs/character-checks.md): a full squat with the back bent too is what looked like clay.
 * The animator bends further by itself if the hand still cannot reach (`followReach` in heroAnimator.ts), so
 * these are where the body goes, not hard limits.
 */
export function planPosture(height: number, work: number): Posture {
  const low = THREE.MathUtils.clamp((0.85 - height) / 0.7, 0, 1);
  const e = THREE.MathUtils.clamp(work, 0, 1);
  // A little forward bend even at waist height: the hero's arms are short.
  const waist = height < 1.2 ? 0.22 : 0;
  const crouch = low * (LIGHT.crouch + (HEAVY.crouch - LIGHT.crouch) * e);
  const lean = waist * (1 - 0.5 * e) + low * (LIGHT.lean + (HEAVY.lean - LIGHT.lean) * e);
  const stance: Stance = low < 0.05 ? 'stand' : crouch > 0.7 ? 'squat' : 'stoop';
  return { stance, crouch, lean };
}

export interface ReachPlan {
  crouch: number;
  lean: number;
  /** How far ahead of the feet the thing's middle is: where to stand. */
  ahead: number;
  /** How far the wrist still is from where it must go, past what the arm reaches, in metres (0 when it reaches). */
  short: number;
}

/**
 * The squat and the bend that bring the hands to a thing, and where to stand for it, worked out from where the
 * hero's shoulders really are at each (POSTURE_MAP in bodyModel.ts), not from a slope by height.
 *
 * The slope it replaces bent the back first: for a log at his knees he went as far down and as far over as for one
 * on the ground (the trunk at 63°; 76° at the ground: docs/interaction-stress.md). Here every squat and bend is
 * tried, standing as near as the knees allow, and of those from which the wrists reach, the easiest is taken: a
 * bend costs by its square, and so does a squat, less for a heavy thing (lifted with the legs) than for a light one
 * (stooped for).
 *
 * (Tried: making the full squat, where he is down on his knees, a last resort. It did not keep the forearms out of
 * the legs, 2.8 to 4.6 cm against 2.3 to 3.8, and tipped him 9° more at knee height.)
 *
 * `wristUp` is how high the wrist must go, over the feet. `depth` is how far the thing reaches toward him from
 * its middle. `ahead`, given, is where he stands if his knees have room there; `before` is how far what it lies on
 * (a stump, a shelf's post) comes toward him from the same middle: he stands back from that by his knees.
 */
export function planReach(wristUp: number, depth: number, work: number, opts: { wristBeyond?: number; aside?: number; ahead?: number; kneesFree?: boolean; before?: number } = {}): ReachPlan {
  const e = THREE.MathUtils.clamp(work, 0, 1);
  const squatCost = 1 - 0.5 * e;
  const bendCost = 0.8 + 0.3 * e;
  // (A hand out to the side of its shoulder has that much less reach ahead and down.)
  const reach = Math.sqrt(Math.max(0.01, ARM_REACH * ARM_REACH - (opts.aside ?? 0) ** 2));
  let best: ReachPlan | null = null;
  let bestCost = Infinity;
  for (let crouch = 0; crouch <= 1.0001; crouch += 0.05) {
    // As near as the knees and the toes allow.
    const ahead = Math.max(opts.ahead ?? Math.max(0.12, kneesAhead(crouch)) + depth + 0.04, opts.before === undefined ? 0 : opts.before + kneesAhead(crouch) + 0.03);
    // Standing where he is told to, a squat whose knees would be in the thing is not one he can make (planned
    // without this, his shin was 23 cm in the stump he was picking something off). `kneesFree`: the thing is beside
    // his foot, not before his knees.
    const kneesIn = opts.ahead === undefined || opts.kneesFree ? 0 : Math.max(0, kneesAhead(crouch) - (ahead - depth - 0.02));
    for (let lean = 0; lean <= 1.2001; lean += 0.05) {
      const s = shouldersAt(crouch, lean);
      const far = Math.hypot(ahead + (opts.wristBeyond ?? 0) - s.ahead, wristUp - s.up);
      const short = Math.max(0, far - reach);
      // Out of reach costs most of all; so does a hand jammed up under its own shoulder.
      const cost = bendCost * lean * lean + squatCost * crouch * crouch + (kneesIn * 60) ** 2 + (short * 40) ** 2 + (Math.max(0, 0.17 - far) * 12) ** 2;
      if (cost < bestCost) [best, bestCost] = [{ crouch, lean, ahead, short }, cost];
    }
  }
  return best!;
}

/** All the way down for a light thing and for a heavy one: how far the knees go, and the extra bend at the hips. */
export const LIGHT = { crouch: 0.62, lean: 0.48 };
export const HEAVY = { crouch: 0.95, lean: 0.45 };

/**
 * How long a use takes, from how long it takes with nothing in it: heavier is slower, past what is easy. A thing
 * at the hero's strength takes 60% longer, one at twice it, 2.2 times as long.
 */
export const useSeconds = (seconds: number, work: number): number => seconds * (1 + 0.6 * THREE.MathUtils.clamp(work, 0, 2));

// ----- Movement of a hand -----

/** Minimum-jerk progress: how far along, 0..1, a hand is at time `t` 0..1 of a movement. */
export const minJerk = (t: number): number => {
  const s = THREE.MathUtils.clamp(t, 0, 1);
  return s * s * s * (10 + s * (-15 + 6 * s));
};

const _mid = new THREE.Vector3();
/**
 * A point `s` of the way along an arc from `a` to `b`, bowed by `bow` (in metres per metre of the way)
 * toward `toward`: a hand does not go straight from the knee to the mouth, it swings out round the body.
 */
export function arc(a: THREE.Vector3, b: THREE.Vector3, s: number, bow: number, out: THREE.Vector3, toward: THREE.Vector3): THREE.Vector3 {
  const far = a.distanceTo(b);
  _mid.addVectors(a, b).multiplyScalar(0.5).addScaledVector(toward, bow * far);
  // Quadratic: (1-s)² a + 2s(1-s) mid + s² b.
  const u = 1 - s;
  return out.copy(a).multiplyScalar(u * u).addScaledVector(_mid, 2 * s * u).addScaledVector(b, s * s);
}

// ----- Interactions as key poses -----

/** Where a key pose is placed: on the thing, at the mouth, or where the clips have the hand (weight 0 there). */
export type Anchor = 'thing' | 'mouth' | 'rest';

/** A direction or an offset in the hero's own frame as he faces the thing: ahead, up, and to the side of the hand in use. */
export type Frame3 = readonly [ahead: number, up: number, out: number];

export interface HandKey {
  /** When, 0..1 of the use. */
  at: number;
  anchor: Anchor;
  /** From the anchor, metres. */
  offset?: Frame3;
  /** The way the palm faces. Omit to leave the hand turned as the clip has it. */
  palm?: Frame3;
  /** With `palm`: the way the fingers point. Omit for up along the palm (see `ReachSpec.fingers`). */
  fingers?: Frame3;
  pose: HandPoseName;
  /** How far the reach has hold of the hand, 0..1. */
  weight: number;
  /** How far the way to this key bows out, per metre, if not the interaction's own `bow`. */
  bow?: number;
  /**
   * How much of the hand's turn this key sets, 0..1 (default 1 when it gives a palm, 0 when not). 0 lets the
   * hand take the angle the clips give it: at rest, where a turn asked for bent the wrist down.
   */
  turn?: number;
}

export interface PostureKey {
  at: number;
  /** How much of the planned posture (`planPosture`) the body is in: 0 standing, 1 all the way down. */
  down: number;
  /** How much of the planned forward bend is kept, 0..1. Default 1. */
  bend?: number;
}

export interface InteractionDef {
  /** Seconds it takes with nothing in it. */
  seconds: number;
  /** When the hand takes or touches the thing, 0..1. */
  contact: number;
  hand: HandKey[];
  posture: PostureKey[];
  /** How far a hand's path bows up and out between keys, per metre of the way. */
  bow: number;
  /** Things that happen at a moment: a swallow, a splash. Reported once each as `p` passes them. */
  events?: Array<{ at: number; name: string }>;
}

export interface Anchors {
  thing: THREE.Vector3;
  mouth: THREE.Vector3;
  /** Where the clips have this hand now. */
  rest: THREE.Vector3;
  /** Which way the hero faces the thing (level, unit). */
  ahead: THREE.Vector3;
  hand: Hand;
}

export interface InteractionPose {
  target: THREE.Vector3;
  palm: THREE.Vector3 | null;
  fingers: THREE.Vector3 | null;
  /** How much of the hand's turn is set by the palm and fingers, 0..1; the rest is the clips'. */
  turn: number;
  weight: number;
  pose: HandPoseName;
  /** 0..1 of the planned posture, and of its bend. */
  down: number;
  bend: number;
  /** How near the hand is to the mouth, 0..1: for the head to come to meet it. */
  atMouth: number;
}

const _side = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _pa = new THREE.Vector3();
const _pb = new THREE.Vector3();
const _bowDir = new THREE.Vector3();

/** A key's place in the world. */
function place(key: HandKey, at: Anchors, out: THREE.Vector3): THREE.Vector3 {
  out.copy(key.anchor === 'thing' ? at.thing : key.anchor === 'mouth' ? at.mouth : at.rest);
  if (key.offset) {
    _side.set(at.ahead.z, 0, -at.ahead.x).multiplyScalar(at.hand === 'left' ? 1 : -1); // toward the hand's own side
    out.addScaledVector(at.ahead, key.offset[0]).addScaledVector(THREE.Object3D.DEFAULT_UP, key.offset[1]).addScaledVector(_side, key.offset[2]);
  }
  return out;
}

function facingOf(f: Frame3, at: Anchors, out: THREE.Vector3): THREE.Vector3 {
  _side.set(at.ahead.z, 0, -at.ahead.x).multiplyScalar(at.hand === 'left' ? 1 : -1);
  return out.set(0, 0, 0).addScaledVector(at.ahead, f[0]).addScaledVector(THREE.Object3D.DEFAULT_UP, f[1]).addScaledVector(_side, f[2]).normalize();
}

/**
 * The two keys `p` lies between, how far from the first to the second at minimum-jerk pace, and how far by
 * the clock.
 */
function between<K extends { at: number }>(keys: K[], p: number): [K, K, number, number] {
  if (p <= keys[0].at) return [keys[0], keys[0], 0, 0];
  for (let i = 1; i < keys.length; i++) {
    if (p <= keys[i].at) {
      const raw = (p - keys[i - 1].at) / Math.max(1e-6, keys[i].at - keys[i - 1].at);
      return [keys[i - 1], keys[i], minJerk(raw), raw];
    }
  }
  const last = keys[keys.length - 1];
  return [last, last, 0, 0];
}

/**
 * How far the hand's turn and the head have gone from one key to the next: early in the way, not at the hand's
 * pace. Going at the hand's pace, which is slow to start, the head was still bowed over a hand that had begun
 * to go down, and the face came down over it; and the hand went down half turned, held out palm up.
 */
const early = (raw: number) => THREE.MathUtils.smoothstep(raw, 0, 0.35);

/** Where the hand and the body are at `p` (0..1) of an interaction. */
export function poseAt(def: InteractionDef, p: number, at: Anchors, out: InteractionPose): InteractionPose {
  const [k0, k1, s, raw] = between(def.hand, p);
  place(k0, at, _a);
  place(k1, at, _b);
  // Bow out to the hand's own side and forward, away from the trunk. (Bowed up, a hand going from the hip to
  // something low passed through the belly as the body bent over it: 6 cm, in the animation check.)
  _side.set(at.ahead.z, 0, -at.ahead.x).multiplyScalar(at.hand === 'left' ? 1 : -1);
  _bowDir.copy(_side).addScaledVector(at.ahead, 0.6).normalize();
  arc(_a, _b, s, k0 === k1 ? 0 : k1.bow ?? def.bow, out.target, _bowDir);
  out.weight = THREE.MathUtils.lerp(k0.weight, k1.weight, s);
  out.pose = s < 0.5 ? k0.pose : k1.pose;
  if (k0.palm || k1.palm) {
    facingOf(k0.palm ?? k1.palm!, at, _pa);
    facingOf(k1.palm ?? k0.palm!, at, _pb);
    out.palm = (out.palm ?? new THREE.Vector3()).copy(_pa).lerp(_pb, s).normalize();
  } else out.palm = null;
  if (k0.fingers || k1.fingers) {
    facingOf(k0.fingers ?? k1.fingers!, at, _pa);
    facingOf(k1.fingers ?? k0.fingers!, at, _pb);
    out.fingers = (out.fingers ?? new THREE.Vector3()).copy(_pa).lerp(_pb, s).normalize();
  } else out.fingers = null;
  const turnOf = (k: HandKey) => k.turn ?? (k.palm ? 1 : 0);
  out.turn = THREE.MathUtils.lerp(turnOf(k0), turnOf(k1), early(raw));
  const mouthNow = (k: HandKey) => (k.anchor === 'mouth' ? 1 : 0);
  out.atMouth = THREE.MathUtils.lerp(mouthNow(k0), mouthNow(k1), early(raw));
  const [q0, q1, t] = between(def.posture, p);
  out.down = THREE.MathUtils.lerp(q0.down, q1.down, t);
  out.bend = THREE.MathUtils.lerp(q0.bend ?? 1, q1.bend ?? 1, t);
  return out;
}

/** The events `def` has between `from` (not included) and `to`. */
export const eventsBetween = (def: InteractionDef, from: number, to: number): string[] => (def.events ?? []).filter((e) => e.at > from && e.at <= to).map((e) => e.name);

export const newPose = (): InteractionPose => ({ target: new THREE.Vector3(), palm: null, fingers: null, turn: 0, weight: 0, pose: 'relaxed', down: 0, bend: 1, atMouth: 0 });

// ----- The interactions -----

/** How far back from the point the wrist stops, so that the hand, not the wrist, arrives on it. */
const WRIST_BACK = 0.07;
/**
 * A thing in front of the body is taken from the hand's own side of it: the wrist that far out from it. Taken
 * square from in front, the line from shoulder to hand crossed the chest, and the elbow went 13 cm into it before
 * the arm was pushed clear, late, which made the hand wobble (the trace in docs/interactions.md).
 */
const SIDE = 0.1;

/**
 * A fruit off a bush and up to the mouth, chewed and swallowed: one movement, as little of it as will do.
 *
 * Measured the first way it was written (scripts/runs/motion.js): the hand went 183 cm in 2.9 s, the hand bone
 * turned 878° (the palm was asked to face four ways), the reach went 2.25 times the straight line, the joints
 * started up to half a second apart, and the hand dropped back to the side at 3 m/s. Now the hand is held from
 * start to end (weight 1 at the hip too, where it is already, so the hold never fades in over a moving hand), the
 * palm turns as a person's does (down and in to pick, round toward the face to eat, and no more), the paths are
 * nearly straight, the body leans in with the reach and comes to meet the hand at the mouth, and the hand goes
 * down while he chews, slowly, to where it hangs.
 */
export const EAT: InteractionDef = {
  seconds: 3,
  contact: 0.27,
  bow: 0.06,
  hand: [
    // (At rest the hand keeps the angle the clips give it: `turn` 0.)
    { at: 0, anchor: 'rest', palm: [0.1, -0.8, -0.6], fingers: [1, -0.25, -0.2], turn: 0, pose: 'relaxed', weight: 1 },
    // To the fruit: fingers toward it and open, palm down and in, thumb toward the body.
    { at: 0.24, anchor: 'thing', offset: [-WRIST_BACK, 0.03, SIDE], palm: [0.1, -0.8, -0.6], fingers: [1, -0.25, -0.2], pose: 'open', weight: 1 },
    // Finger and thumb close on it, and a little tug.
    { at: 0.29, anchor: 'thing', offset: [-WRIST_BACK - 0.02, 0.04, SIDE], palm: [0.1, -0.8, -0.6], fingers: [1, -0.25, -0.2], pose: 'pinch', weight: 1 },
    // To the mouth, from below and to the side, the palm turned up and in, the hand under the chin; the head
    // and the body come down to meet it (game.ts: the head looks down at the hand). Placing the point between
    // finger and thumb at the lips instead was tried: the fingers cannot be turned up that far at the wrist,
    // so the wrist was sent inside the head and ended 44 cm from where it was sent.
    { at: 0.47, anchor: 'mouth', offset: [0.11, -0.12, 0.075], palm: [-0.2, 0.6, -0.75], fingers: [-0.3, 0.75, -0.6], pose: 'pinch', weight: 1 },
    { at: 0.55, anchor: 'mouth', offset: [0.1, -0.12, 0.075], palm: [-0.2, 0.6, -0.75], fingers: [-0.3, 0.75, -0.6], pose: 'pinch', weight: 1 },
    // Down again while he chews, unhurried, to where it hangs, the hand letting go of its turn as it goes.
    // (Swung out and forward on the way, the forearm was held level across the body; given a turn at rest,
    // the wrist hung bent.)
    { at: 0.95, anchor: 'rest', palm: [-0.2, 0.6, -0.75], fingers: [-0.3, 0.75, -0.6], turn: 0, pose: 'relaxed', weight: 1, bow: 0.25 },
  ],
  // Leaning in with the reach, at the same pace as the hand; at the mouth a little forward still, to meet the hand.
  posture: [
    { at: 0, down: 0 },
    { at: 0.24, down: 1 },
    { at: 0.29, down: 1 },
    { at: 0.47, down: 0.45 },
    { at: 0.57, down: 0.45 },
    { at: 0.95, down: 0 },
  ],
  events: [
    { at: 0.55, name: 'swallow' },
    { at: 0.9, name: 'gulp' },
  ],
};

/**
 * Down at the water's edge, and two handfuls up to the mouth. The hand comes up cupped, palm up and tipped toward
 * the lips, to just under the chin, and the head bows to it. (It used to come up palm back at the face: the
 * cupped hand then covered the face.)
 */
export const DRINK: InteractionDef = (() => {
  const scoop = (start: number): HandKey[] => [
    // Over the water, cupped, palm up. (From the mouth down again takes half a second: in a third, the hand left it
    // with a jolt of 9 cm.)
    { at: start, anchor: 'thing', offset: [-0.06, 0.05, 0], palm: [0, 1, 0], pose: 'cradle', weight: 1 },
    // In, and along a little as it fills.
    { at: start + 0.05, anchor: 'thing', offset: [-0.04, 0, 0], palm: [0, 1, 0], pose: 'cradle', weight: 1 },
    { at: start + 0.11, anchor: 'thing', offset: [0, 0.01, 0], palm: [0, 1, 0], pose: 'cradle', weight: 1 },
    // Up under the chin, tipped toward the lips. (In toward him on the way: bowed out ahead, it went past his reach, his
    // back went after it, and both came back with a jolt.)
    { at: start + 0.25, anchor: 'mouth', offset: [0.11, -0.12, 0.02], palm: [-0.35, 1, 0], pose: 'cradle', weight: 1, bow: -0.15 },
    { at: start + 0.3, anchor: 'mouth', offset: [0.1, -0.1, 0.02], palm: [-0.6, 1, 0], pose: 'cradle', weight: 1 },
  ];
  return {
    seconds: 5.2,
    contact: 0.2,
    bow: 0.18,
    hand: [
      { at: 0, anchor: 'rest', pose: 'relaxed', weight: 0 },
      // Out ahead over the knee before it is up: left at his side, the thigh came up through the forearm, 6 cm.
      { at: 0.07, anchor: 'thing', offset: [-0.12, 0.66, 0.34], palm: [0, -0.2, -1], pose: 'relaxed', weight: 1, turn: 0.4 },
      ...scoop(0.15),
      ...scoop(0.55),
      { at: 0.98, anchor: 'rest', pose: 'relaxed', weight: 0, bow: 0.35 },
    ],
    // Down, the back straightening a little each time the hand comes up; up again at the end. (The hand leads:
    // with the back up first, the arm was drawn out straight after the water and let go of it with a jolt of 8 cm.)
    posture: [
      // (The hand sets off first: gone down with at once, the thigh was in the forearm before it was away.)
      { at: 0.035, down: 0 },
      { at: 0.19, down: 1 },
      { at: 0.3, down: 1 },
      { at: 0.41, down: 0.9, bend: 0.45 },
      { at: 0.45, down: 0.9, bend: 0.45 },
      { at: 0.55, down: 1 },
      { at: 0.7, down: 1 },
      { at: 0.8, down: 0.9, bend: 0.45 },
      { at: 0.84, down: 0.9, bend: 0.45 },
      { at: 1, down: 0 },
    ],
    events: [
      { at: 0.2, name: 'dip' },
      { at: 0.27, name: 'lift' },
      { at: 0.42, name: 'gulp' },
      { at: 0.59, name: 'dip' },
      { at: 0.66, name: 'lift' },
      { at: 0.81, name: 'gulp' },
    ],
  };
})();
