/**
 * Moves that are not made of a few solved key poses but run on, in a loop: a stride and a standing at rest. Each is
 * a pose for every moment, written as wishes (where each foot is, how high the hips are, which way the pelvis
 * turns) from the measures of the body, with nothing said of how a joint is turned: the rig's solver places the
 * bones and its rules judge every frame, as for the pose lab's actions. See docs/hero-moves.md.
 *
 * The numbers for a stride are from the study of human gait (stance share, cadence, how far the hips rise and turn,
 * how far the heel and toes pitch); each is named in `WALK` and `RUN`, so that it can be changed and measured.
 */
import * as THREE from 'three';
import { clonePose, FINGERS_AT_REST, type Pose, type PoseRig } from './poseRig';

const TAU = Math.PI * 2;
const smooth = (u: number) => {
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Gait {
  name: string;
  /** Metres a second the ground goes by under him, and seconds for a whole stride (two steps). */
  speed: number;
  period: number;
  /** Of a stride, the share a foot is on the ground: over a half when walking, under it when running. */
  duty: number;
  /** Where along the ground (from under the standing ankle, forward) the middle of a foot's time on the ground is. */
  centre: number;
  /** The feet's distance from the middle line, as a share of standing. */
  narrow: number;
  /** The hips: lower than standing by `drop`; up and down by `bob` (highest over the foot when walking, lowest when running). */
  drop: number;
  bob: number;
  /** Side to side, over the foot on the ground, and the pelvis turned and listed, in metres and radians. */
  sway: number;
  yaw: number;
  list: number;
  /** The trunk's lean forward, and how far the shoulders turn back against the pelvis (1 is as far). */
  lean: number;
  counter: number;
  /** The foot's pitch at the strike (toes up), the share of stance it rolls down over, and the heel at leaving (toes down). */
  strike: number;
  rocker: number;
  push: number;
  /** The most the shin may lean over the foot late in stance, in degrees: past it the heel rises. */
  shinMost: number;
  /** The share of stance after which the heel lifts by itself. */
  heelFrom: number;
  /** The heel kept off the ground all through stance (on the ball of the foot, as a runner), in radians. */
  heelMin: number;
  /** The most the thigh may be behind upright, against the pelvis, in degrees: the back heel rises to keep it there. */
  hipBack: number;
  /** The swinging foot: how high its ankle rises, and how far behind it goes first and ahead before it comes down. */
  lift: number;
  back: number;
  reach: number;
  /** The arms: how far each swings about its shoulder (radians), the elbow's bend (0 hanging, 1 a right angle), and the fingers' curl. */
  swing: number;
  bend: number;
  fist: number;
}

/**
 * (16 December 2026, the owner: "just the knees move up and down; a person walking moves more of the body". Measured
 * with scripts/runs/gait-fidelity.js, the walk had the hips bobbing 8 cm on knees never straighter than 31°, and the
 * shoulders turning 3°. Now: hips at standing height, the foot coming down under him, bob 6 cm, the standing knee
 * 10°, the pelvis turning 14° and the shoulders 15° against it, the hands swinging 31 cm: a person's ranges.)
 *
 * A brisk walk for his build. His legs are short for his height (hip joint 0.66 m up, thigh and shin about 0.28 m
 * each): a man's easy 1.4 m/s is 1.2 m/s for him (the same Froude number, speed squared over leg length times g, of
 * about 0.2). The game walks him at 1.6 m/s, so the walk is made brisk, 1.5 m/s at 162 steps a minute, and the game
 * stretches it less (stretched from 1.2, the feet slid 5.3 cm a step in `check=moves`).
 */
export const WALK: Gait = {
  name: 'walk',
  speed: 1.5,
  period: 0.68,
  duty: 0.6,
  centre: 0,
  narrow: 0.75,
  drop: 0,
  bob: 0.006,
  sway: 0.02,
  yaw: 0.12,
  list: 0.035,
  lean: 0.04,
  counter: 2.1,
  strike: 0.28,
  rocker: 0.15,
  push: 0.45,
  heelFrom: 0.62,
  shinMost: 21,
  heelMin: 0,
  hipBack: -11,
  lift: 0.05,
  back: 0.01,
  reach: 0.04,
  swing: 0.45,
  bend: 0.18,
  fist: 0.15,
};

/** A run for his build: 3.0 m/s, 188 steps a minute, landing on the middle of the foot. */
export const RUN: Gait = {
  name: 'run',
  speed: 3.0,
  period: 0.64,
  duty: 0.31,
  centre: -0.05,
  narrow: 0.5,
  drop: 0.0,
  bob: 0.022,
  sway: 0.012,
  yaw: 0.16,
  list: 0.04,
  lean: 0.16,
  counter: 2,
  strike: 0.06,
  rocker: 0.12,
  push: 0.6,
  heelFrom: 0.5,
  shinMost: 24,
  heelMin: 0.18,
  hipBack: -14,
  lift: 0.3,
  back: 0.03,
  reach: 0.12,
  swing: 0.65,
  bend: 1,
  fist: 0.7,
};

/** What a stride needs to know of the body, measured once. */
interface Measures {
  stand: Pose;
  ankle: number;
  /** From the ankle to the joint of the toes, and to the back of the heel on the ground, flat and facing ahead. */
  toes: [THREE.Vector3, THREE.Vector3];
  heels: [THREE.Vector3, THREE.Vector3];
  /** Each hip joint from the hips, and the lengths of thigh and shin. */
  hip: [THREE.Vector3, THREE.Vector3];
  thigh: number;
  shin: number;
  /** In the chest's own frame: a step forward, up and toward the middle line (for each hand); each shoulder; the arm's lengths. */
  ahead: THREE.Vector3;
  up: THREE.Vector3;
  inward: [THREE.Vector3, THREE.Vector3];
  shoulder: [THREE.Vector3, THREE.Vector3];
  /** Which way each arm hangs from its shoulder when he stands, in the chest's frame. */
  hang: [THREE.Vector3, THREE.Vector3];
  upper: number;
  fore: number;
}

/** Thigh and shin of the body WALK and RUN were written for (hero_clean), in metres. */
export const LEGS_WRITTEN_FOR = 0.577;

/**
 * A gait written for the old body, for the body the rig has. Two bodies walk alike when their speeds squared over
 * leg length are alike (the Froude number): lengths grow with the leg, times and speeds with its square root.
 * Written in metres for legs of 0.577 m, the walk on hero_base's 0.75 m was a quick shuffle on a 5 cm lift, and the
 * ball of the longer foot dragged 30 to 40 cm along the ground at each push-off (docs/character-checks.md).
 */
export function gaitForBody(rig: PoseRig, g: Gait): Gait {
  const m = measure(rig);
  const k = (m.thigh + m.shin) / LEGS_WRITTEN_FOR;
  if (Math.abs(k - 1) < 0.02) return g;
  const r = Math.sqrt(k);
  return { ...g, speed: g.speed * r, period: g.period * r, centre: g.centre * k, drop: g.drop * k, bob: g.bob * k, sway: g.sway * k, lift: g.lift * k, back: g.back * k, reach: g.reach * k };
}

const measured = new WeakMap<PoseRig, Measures>();
function measure(rig: PoseRig): Measures {
  let m = measured.get(rig);
  if (m) return m;
  const stand = clonePose(rig.standing);
  rig.solve(stand);
  const chest = rig.bone('Spine2');
  const local = (v: THREE.Vector3) => chest.worldToLocal(v.clone());
  const zero = local(new THREE.Vector3());
  const axis = (v: THREE.Vector3) => local(v).sub(zero);
  const heels = [0, 1].map((k) => new THREE.Vector3(0, -rig.ankleUp, rig.sole[k][2])) as [THREE.Vector3, THREE.Vector3];
  const shoulder = [local(rig.at('LeftArm')), local(rig.at('RightArm'))] as [THREE.Vector3, THREE.Vector3];
  m = {
    stand,
    ankle: rig.ankleUp,
    toes: [rig.toeFrom[0].clone(), rig.toeFrom[1].clone()],
    heels,
    hip: [rig.at('LeftUpLeg').sub(stand.hips), rig.at('RightUpLeg').sub(stand.hips)],
    thigh: rig.at('LeftUpLeg').distanceTo(rig.at('LeftLeg')),
    shin: rig.at('LeftLeg').distanceTo(rig.at('LeftFoot')),
    ahead: axis(new THREE.Vector3(0, 0, 1)).normalize(),
    up: axis(new THREE.Vector3(0, 1, 0)).normalize(),
    inward: [axis(new THREE.Vector3(-1, 0, 0)).normalize(), axis(new THREE.Vector3(1, 0, 0)).normalize()],
    shoulder,
    hang: [local(stand.handWorld[0]).sub(shoulder[0]).normalize(), local(stand.handWorld[1]).sub(shoulder[1]).normalize()],
    upper: rig.at('LeftArm').distanceTo(rig.at('LeftForeArm')),
    fore: rig.at('LeftForeArm').distanceTo(rig.at('LeftHand')),
  };
  measured.set(rig, m);
  return m;
}

/** A vector turned about the left-right line by `pitch` (toes down positive). */
const pitched = (v: THREE.Vector3, pitch: number) => v.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), pitch);

/** The game plays a stride with the left foot coming down a quarter of the way through it (heroAnimator's footsteps). */
const LEFT_DOWN = 0.25;

class Stride {
  constructor(readonly m: Measures, readonly g: Gait) {}
  /** How far a foot goes along the ground while it is on it. */
  get d() {
    return this.g.speed * this.g.duty * this.g.period;
  }
  /** Each foot's own phase (0 is its heel striking) at a phase of the stride. */
  legPhase(phase: number, k: number) {
    return (((phase - LEFT_DOWN - k * 0.5) % 1) + 1) % 1;
  }
  /** Where a flat foot's ankle is at a share `s` of its time on the ground. */
  flat(k: number, s: number) {
    return new THREE.Vector3(this.m.stand.foot[k].x * this.g.narrow, this.m.ankle, this.m.stand.foot[k].z + this.g.centre + this.d / 2 - s * this.d);
  }
  onHeel(k: number, s: number, pitch: number) {
    return this.flat(k, s).add(this.m.heels[k]).sub(pitched(this.m.heels[k], pitch));
  }
  onToes(k: number, s: number, pitch: number) {
    return this.flat(k, s).add(this.m.toes[k]).sub(pitched(this.m.toes[k], pitch));
  }
  /** The hips as the stride wants them, before the legs are asked whether they reach. */
  wantedHips(phase: number) {
    const g = this.g;
    const mid = this.legPhase(phase, 0) - g.duty / 2;
    const sign = g.duty > 0.5 ? 1 : -1;
    return new THREE.Vector3(this.m.stand.hips.x + g.sway * Math.cos(TAU * mid), this.m.stand.hips.y - g.drop + sign * g.bob * Math.cos(2 * TAU * mid), this.m.stand.hips.z);
  }
  /** The heel's rise in late stance, before the hip is asked. */
  rise(s: number) {
    return Math.max(this.g.heelMin, this.g.push * Math.pow(smooth((s - this.g.heelFrom) / (1 - this.g.heelFrom)), 1.3));
  }
  /** Of a foot on the ground early in its stance (heel or flat), where its ankle is. */
  early(k: number, s: number) {
    const g = this.g;
    if (s < g.rocker) return this.onHeel(k, s, -g.strike * (1 - smooth(s / g.rocker)) + g.heelMin * smooth(s / g.rocker));
    return g.heelMin > 0 ? this.onToes(k, s, g.heelMin) : this.flat(k, s);
  }
  /** How high the hips can be with this ankle still reached by its leg, a little bent. */
  reachHeight(k: number, hips: THREE.Vector3, ankle: THREE.Vector3) {
    const hip = hips.clone().add(this.m.hip[k]);
    const most = (this.m.thigh + this.m.shin) * 0.965;
    const flat = Math.hypot(hip.x - ankle.x, hip.z - ankle.z);
    return ankle.y + Math.sqrt(Math.max(0, most * most - flat * flat)) - this.m.hip[k].y;
  }
  /** The hips: as wanted, but no higher than lets a foot early in its stance be reached. */
  hips(phase: number) {
    const at = this.wantedHips(phase);
    for (const k of [0, 1]) {
      const u = this.legPhase(phase, k);
      if (u < this.g.duty * 0.5) at.y = Math.min(at.y, this.reachHeight(k, at, this.early(k, u / this.g.duty)));
      // And the foot about to strike, in the last of its swing: the hips come down to it over that time.
      if (u > 0.8) at.y = lerp(at.y, Math.min(at.y, this.reachHeight(k, at, this.early(k, 0))), smooth((u - 0.8) / 0.2));
    }
    return at;
  }
  /** The thigh's angle behind upright (negative), against the pelvis, with the ankle at a place and the knee forward. */
  thighAngle(k: number, hips: THREE.Vector3, ankle: THREE.Vector3) {
    const hip = hips.clone().add(this.m.hip[k]);
    const [lt, ls] = [this.m.thigh, this.m.shin];
    const dist = Math.min(hip.distanceTo(ankle), lt + ls - 1e-4);
    const line = Math.atan2(ankle.z - hip.z, hip.y - ankle.y);
    const bend = Math.acos(Math.min(1, (lt * lt + dist * dist - ls * ls) / (2 * lt * dist)));
    const pelvis = this.g.lean * 0.55;
    return (line + bend - pelvis) * (180 / Math.PI);
  }
  /** How far the shin leans forward over the foot (degrees), with the ankle at a place, the knee forward, the heel up by `heel`. */
  shinOver(k: number, hips: THREE.Vector3, ankle: THREE.Vector3, heel: number) {
    const hip = hips.clone().add(this.m.hip[k]);
    const [lt, ls] = [this.m.thigh, this.m.shin];
    const dist = Math.min(hip.distanceTo(ankle), lt + ls - 1e-4);
    const line = Math.atan2(hip.z - ankle.z, hip.y - ankle.y);
    const bend = Math.acos(Math.min(1, (ls * ls + dist * dist - lt * lt) / (2 * ls * dist)));
    return (line + bend - heel) * (180 / Math.PI);
  }
  /**
   * The heel late in stance: as it rises by itself, or higher if that is what keeps the hip in its range and the
   * shin from leaning too far over the foot (an ankle at ease to about 15°).
   */
  heel(k: number, s: number, phase: number) {
    let heel = this.rise(s);
    const hips = this.hips(phase);
    const over = (h: number) => this.onToes(k, s, h);
    while (heel < 1.0 && (this.thighAngle(k, hips, over(heel)) < this.g.hipBack || (s > 0.4 && this.shinOver(k, hips, over(heel), heel) > this.g.shinMost))) heel += 0.01;
    return heel;
  }
  /** One foot at a phase of the stride. */
  foot(k: number, phase: number): { ankle: THREE.Vector3; heel: number; pitch: number | null; swing?: number } {
    const g = this.g;
    const u = this.legPhase(phase, k);
    if (u < g.duty) {
      const s = u / g.duty;
      if (s < g.rocker) {
        const pitch = -g.strike * (1 - smooth(s / g.rocker)) + g.heelMin * smooth(s / g.rocker);
        return { ankle: this.onHeel(k, s, pitch), heel: 0, pitch };
      }
      if (s > 0.5 || g.heelMin > 0) {
        const heel = s > 0.5 ? this.heel(k, s, phase) : g.heelMin;
        if (heel <= 0) return { ankle: this.flat(k, s), heel: 0, pitch: null };
        return { ankle: this.onToes(k, s, heel), heel, pitch: null };
      }
      return { ankle: this.flat(k, s), heel: 0, pitch: null };
    }
    // In the air: from where the toes left to where the heel will strike, by a curve up, back and then ahead.
    const w = (u - g.duty) / (1 - g.duty);
    const leftAt = phase - (u - g.duty);
    const push = this.heel(k, 1, leftAt);
    const from = this.onToes(k, 1, push);
    const to = this.onHeel(k, 0, -g.strike);
    const c1 = from.clone().add(new THREE.Vector3(0, g.lift * 1.25, -g.back));
    const c2 = to.clone().add(new THREE.Vector3(0, g.lift * 0.75, g.reach));
    const v = 1 - w;
    const ankle = from.clone().multiplyScalar(v * v * v).addScaledVector(c1, 3 * v * v * w).addScaledVector(c2, 3 * v * w * w).addScaledVector(to, w * w * w);
    return { ankle, heel: push, pitch: NaN, swing: w };
  }
}

/** The pose at a time through a stride, in place (the ground goes by under him at the gait's speed). */
export function stride(rig: PoseRig, g: Gait, t: number): Pose {
  const m = measure(rig);
  const st = new Stride(m, g);
  const p = clonePose(m.stand);
  const phase = (((t / g.period) % 1) + 1) % 1;
  p.pitch = [null, null];
  const swinging: Array<{ w: number; push: number } | undefined> = [];
  for (const k of [0, 1]) {
    const f = st.foot(k, phase);
    p.foot[k].copy(f.ankle);
    p.heel[k] = f.swing === undefined ? f.heel : 0;
    p.pitch[k] = f.swing === undefined ? f.pitch : null;
    swinging[k] = f.swing === undefined ? undefined : { w: f.swing, push: f.heel };
    p.footTurn[k] = 0;
    // A leg swinging through has its knee ahead and down, not up as a leg laid along the ground.
    if (f.swing !== undefined) p.knee[k].set(0, -1.2, 1);
  }
  p.hips.copy(st.hips(phase));
  const left = st.legPhase(phase, 0);
  const mid = left - g.duty / 2;
  // The pelvis turns with the leg that swings ahead, lists away from the foot on the ground, and the shoulders turn back.
  p.yaw = -g.yaw * Math.cos(TAU * left);
  p.twist = -p.yaw * g.counter;
  p.side = g.list * Math.cos(TAU * mid);
  p.lean = g.lean + 0.012 * Math.cos(2 * TAU * mid);
  // The head keeps the eyes level and ahead.
  p.nod = -p.lean * 0.75;
  p.turn = -(p.yaw + p.twist) * 0.9;
  p.tilt = -p.side * 0.6;
  // The arms swing against the legs about the shoulders, the left forward as the right foot strikes; the elbow bends
  // more on the way forward, as an arm's swing does.
  for (const k of [0, 1]) {
    const a = -Math.cos(TAU * st.legPhase(phase, k));
    p.hang[k] = false;
    p.pinned = false;
    const forward = a > 0 ? a : a * 0.75;
    const hang = m.hang[k];
    const across = new THREE.Vector3().crossVectors(hang, m.ahead).normalize();
    const elbowAngle = g.bend * (Math.PI / 2) * 0.95 + 0.15 + 0.15 * Math.max(0, forward);
    const foreWay = hang.clone().applyAxisAngle(across, elbowAngle).addScaledVector(m.inward[k], 0.12 * g.bend).normalize();
    const fromShoulder = hang.clone().multiplyScalar(m.upper).addScaledVector(foreWay, m.fore);
    fromShoulder.applyAxisAngle(across, g.swing * forward);
    p.hand[k].copy(m.shoulder[k]).add(fromShoulder);
    p.fingers[k] = FINGERS_AT_REST.map((x) => lerp(x, Math.min(1.3, x + 0.9), g.fist));
  }
  // A foot in the air goes as its shin takes it, a little pointed early, and levels to strike with the heel.
  if (swinging.some((u) => u !== undefined)) {
    rig.solve(p);
    for (const k of [0, 1]) {
      const sw = swinging[k];
      if (!sw) continue;
      const toes = rig.at(k ? 'RightToeBase' : 'LeftToeBase').sub(rig.at(k ? 'RightFoot' : 'LeftFoot'));
      const flatAngle = Math.atan2(-m.toes[k].y, m.toes[k].z);
      const shinWay = Math.atan2(-toes.y, toes.z) - flatAngle;
      const own = shinWay + 0.1 * (1 - smooth(sw.w / 0.6));
      const start = lerp(sw.push, own, smooth(sw.w / 0.3));
      p.pitch![k] = lerp(start, -g.strike, smooth((sw.w - 0.55) / 0.45));
    }
  }
  return p;
}

/** A standing at rest that loops: breathing, the weight from one foot to the other, a look round. */
export function rest(rig: PoseRig, t: number, period = 8): Pose {
  const m = measure(rig);
  const p = clonePose(m.stand);
  const u = (((t / period) % 1) + 1) % 1;
  // The weight goes onto the left foot and stays, then onto the right and stays.
  const shift = Math.sin(TAU * u) * 0.8 + Math.sin(3 * TAU * u) * 0.12;
  p.hips.x = m.stand.hips.x + 0.035 * shift;
  p.hips.y = m.stand.hips.y - 0.012 - 0.006 * Math.abs(shift);
  p.side = -0.04 * shift;
  p.yaw = 0.04 * shift;
  p.twist = -0.03 * shift;
  // The foot that bears less has its knee eased forward: its heel comes up a little.
  for (const k of [0, 1]) {
    const easy = Math.max(0, k === 0 ? -shift : shift);
    p.heel[k] = 0.12 * easy;
    p.foot[k].x = m.stand.foot[k].x;
  }
  // Breathing, four breaths a loop, the trunk rising and opening a little; and a slow look round.
  const breath = Math.sin(4 * TAU * u);
  p.lean = -0.012 * breath;
  p.nod = 0.03 + 0.02 * breath + 0.05 * Math.sin(TAU * u * 2 + 1);
  p.turn = 0.25 * Math.sin(TAU * u + 0.7) * smooth(Math.abs(Math.sin(TAU * u + 0.7)));
  return p;
}
