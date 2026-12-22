/**
 * The hero's body, described once: what it may not do, and how big its parts are.
 *
 * Everything that plans or judges a movement reads this: the animation check (verify.ts), the clip fitter
 * (clipFit.ts), and whatever comes after (docs/clip-workshop.md). A character of another build has a description
 * of its own; one of the same build shares this one, and every clip fitted to it.
 *
 * The limits are those the animation check has always used; they were set there one by one, each on a fault the
 * owner saw (docs/character-checks.md, docs/hero-spec.md). The shapes are not here as boxes or capsules: the body's
 * own skin is what is tested (BodyProbe in verify.ts, SkinStrain), since a capsule cannot say that the skin of a
 * hip has folded into itself, which is what reads as clay.
 */
import * as THREE from 'three';

export const BODY_LIMITS = {
  /** A limb deeper than this inside the body is a fault, in centimetres; shallower is surfaces touching. */
  insideCm: 2,
  /** Tightest an elbow or a knee folds: the angle left between the two bones, in degrees. */
  foldDeg: 27,
  /** Furthest a wrist bends from straight, in degrees. */
  wristDeg: 72,
  /** A joint this many degrees past its range is a fault. */
  jointPastDeg: 5,
  /**
   * More skin triangles than this crushed to under half their area at once is a fault: the clay look. Standing,
   * the clean hero has about 110.
   */
  skinCrushed: 550,
} as const;

/**
 * Where a thing held in both arms is, and where the wrists are on it, in the hero's own frame (x to his left, y up,
 * z ahead, from between his feet), in metres. The same numbers the game holds a log by (holdWithBothHands, CARRIED_AT
 * in game.ts): a clip fitted to them ends where the carrying begins.
 */
export const TWO_HAND_HOLD = {
  /** Its middle, carried at the chest. */
  carried: new THREE.Vector3(0, 1.03, 0.31),
  /**
   * Each wrist from its middle, lying on the ground: over its ends, a little beyond its middle line, the fingers
   * going down round the end. (The game sends the wrist to 2 cm under the middle; that low, a fitted lift was 14 cm
   * short of it with every joint at the end of its range.)
   */
  wristOnGround: new THREE.Vector3(0.235, 0.05, 0.02),
  /** And carried: under it, nearer the body, the forearms forward. */
  wristCarried: new THREE.Vector3(0.17, -0.135, -0.075),
} as const;

export interface BodySegments {
  /** Shoulder to elbow, elbow to wrist, hip to knee, knee to ankle, in metres. */
  upperArm: number;
  foreArm: number;
  thigh: number;
  shin: number;
  /** Height of the hip joints and of the shoulders above the feet, standing. */
  hips: number;
  shoulders: number;
  /** Between the two shoulders, and between the two hip joints. */
  shoulderWidth: number;
  hipWidth: number;
}

/** Measure a body standing in its bind pose (a fresh load of the hero's file). */
export function measureSegments(root: THREE.Object3D): BodySegments {
  root.updateMatrixWorld(true);
  const bones = new Map<string, THREE.Object3D>();
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(o.name.replace(/^mixamorig:?/, ''), o);
  });
  const at = (n: string) => bones.get(n)!.getWorldPosition(new THREE.Vector3());
  const d = (a: string, b: string) => at(a).distanceTo(at(b));
  const floor = Math.min(at('LeftToeBase').y, at('RightToeBase').y);
  return {
    upperArm: d('LeftArm', 'LeftForeArm'),
    foreArm: d('LeftForeArm', 'LeftHand'),
    thigh: d('LeftUpLeg', 'LeftLeg'),
    shin: d('LeftLeg', 'LeftFoot'),
    hips: at('LeftUpLeg').y - floor,
    shoulders: at('LeftArm').y - floor,
    shoulderWidth: d('LeftArm', 'RightArm'),
    hipWidth: d('LeftUpLeg', 'RightUpLeg'),
  };
}

/**
 * What each amount of squat and bend gives the hero, measured on him standing still (scripts/stress/posture-map.js,
 * 22 December 2026, on hero_base): rows are the squat (`crouch` 0, 0.2 .. 1), columns the bend of the back (`lean`
 * 0, 0.3 .. 1.2 radians), as the animator takes them. Measure it again for a body of other proportions: until then
 * these were the numbers of the hero before this one, 3.5 heads tall, whose shoulders were 15 cm lower and whose
 * knees went 13 cm less far ahead, and every stand was planned for his legs.
 *
 * What it says: the squat alone brings the shoulders straight down, to 0.75 m with the trunk upright, and the knees
 * 0.44 m ahead of the feet. Bending tips the trunk about 13° for each 0.3 and carries the shoulders forward.
 */
export const POSTURE_MAP = {
  crouch: [0, 0.2, 0.4, 0.6, 0.8, 1],
  lean: [0, 0.3, 0.6, 0.9, 1.2],
  /** Height of the shoulders above the feet, and how far ahead of the feet they are, in metres. */
  shoulderUp: [
    [1.29, 1.28, 1.24, 1.19, 1.12],
    [1.18, 1.18, 1.14, 1.08, 1.0],
    [1.07, 1.07, 1.04, 0.98, 0.89],
    [0.96, 0.96, 0.94, 0.88, 0.79],
    [0.86, 0.85, 0.82, 0.77, 0.7],
    [0.75, 0.75, 0.71, 0.66, 0.59],
  ],
  shoulderAhead: [-0.02, 0.08, 0.18, 0.26, 0.32],
  /** How far ahead of the feet the knee joints are, by squat; the knee itself reaches 6 cm further. */
  kneeAhead: [0.09, 0.23, 0.29, 0.33, 0.36, 0.38],
  /** How far the trunk is tipped from upright, by bend, in degrees. */
  trunkDeg: [4, 10, 24, 38, 51],
} as const;

const between = (list: readonly number[], x: number): [number, number] => {
  const top = list.length - 1;
  const at = THREE.MathUtils.clamp(x, list[0], list[top]);
  let i = 0;
  while (i < top - 1 && list[i + 1] <= at) i++;
  return [i, (at - list[i]) / (list[i + 1] - list[i])];
};
const along = (values: readonly number[], i: number, k: number) => values[i] + (values[i + 1] - values[i]) * k;

/** Where the shoulders are at this much squat and bend: metres above the feet, and ahead of them. */
export function shouldersAt(crouch: number, lean: number): { up: number; ahead: number } {
  const [ci, ck] = between(POSTURE_MAP.crouch, crouch);
  const [li, lk] = between(POSTURE_MAP.lean, lean);
  const up = along(POSTURE_MAP.shoulderUp[ci], li, lk) * (1 - ck) + along(POSTURE_MAP.shoulderUp[ci + 1], li, lk) * ck;
  return { up, ahead: along(POSTURE_MAP.shoulderAhead, li, lk) };
}

/** How far ahead of the feet the front of the knees is at this much squat. */
export function kneesAhead(crouch: number): number {
  const [ci, ck] = between(POSTURE_MAP.crouch, crouch);
  return along(POSTURE_MAP.kneeAhead, ci, ck) + 0.06;
}

/** Shoulder to wrist, a little short of straight: as far as a hand goes comfortably. */
export const ARM_REACH = 0.47;
