/**
 * The clip fitter: a recording, refitted to the hero's own body (docs/clip-workshop.md).
 *
 * A recording put on the hero joint for joint (clipRetarget.ts) keeps the actor's turns, not where his hands were:
 * on a body with shorter arms and thicker legs the hands end up somewhere else, a forearm in a shin, the skin of the
 * hips folded into itself. Mending that while the game plays (a reach, the chest following it, the arms kept clear)
 * meant three things correcting one another, frame by frame.
 *
 * Here it is done once, before the game, the way a recording is put on a robot of another build: the body is
 * described (bodyModel.ts), the movement is given marks (both wrists on the log's ends when it is taken; the log at
 * the chest when he stands), and a search finds the movement nearest the recording that keeps every limit, measured
 * on the hero's real skin by the animation check's own probes. The whole movement is solved at once, so the hands
 * go by one smooth path (least jerk, which is how a person's hand goes) and not by a pull each frame.
 *
 * What is searched is small on purpose: how much of the recorded squat to take, how much more to bend the back,
 * how far off to stand, how far the hands bow outward on the way down, and how far the elbows swing out. A fit that
 * needs much of any of them says the recording is the wrong one, in numbers.
 */
import * as THREE from 'three';
import { BODY_LIMITS, TWO_HAND_HOLD } from './bodyModel';
import { rotateBoneWorld, setBoneWorldQuaternion, solveTwoBone } from './ik';
import { SkinStrain } from '../labs/skinStrain';
import { BodyProbe, JointProbe, LIMB_NAMES } from '../labs/verify';

const short = (n: string) => n.replace(/^mixamorig:?/, '');
const { clamp, lerp, smoothstep } = THREE.MathUtils;
/** Least jerk: how far along a hand is, `u` of the way through a reach. */
const leastJerk = (u: number) => {
  const x = clamp(u, 0, 1);
  return x * x * x * (10 - 15 * x + 6 * x * x);
};

/** What the search may change. */
export interface LiftFit {
  /** Share of the recorded squat taken, the rest standing, 0..1. */
  squat: number;
  /** More bend of the back than the recording's, about the taking, in radians. */
  lean: number;
  /** How far ahead of the feet the thing's middle lies, in metres: where he stands. */
  ahead: number;
  /** How far the hands bow outward on their way down, in metres. */
  bow: number;
  /** How far the elbows swing outward about the line from shoulder to wrist, in radians. */
  swivel: number;
  /** The hips lower than the recording has them, and further back, about the taking, in metres: the feet stay where they are. */
  drop: number;
  back: number;
  /** The whole trunk tipped forward at the hips, in radians. */
  pitch: number;
  /** The shoulders carried down and forward on the collar bones, in radians. */
  collar: number;
  /** The knees swung outward about the line from hip to ankle, the feet staying where they are, in radians. */
  knees: number;
  /** The heels lifted, the weight on the balls of the feet, 0..1: the knees then come forward and down. */
  heels: number;
}

export interface PoseMeasure {
  /** Deepest a limb is inside the body, in centimetres, which limb, and into what. */
  insideCm: number;
  part: string;
  into: string;
  /** Skin triangles crushed. */
  crushed: number;
  /** Worst joint past its range, in degrees. */
  pastDeg: number;
  /** How far a wrist is from where it was sent, in centimetres. */
  shortCm: number;
  /** How far the neck is ahead of the toes, in metres: past about 0.25 he would fall on his face. */
  overToes: number;
  /** How far the trunk is tipped from upright, hips to neck, in degrees. */
  trunkDeg: number;
}

export interface FitReport {
  fit: LiftFit;
  cost: number;
  tried: number;
  /** The worst of each measure over every frame of the fitted clip, and when. */
  insideCm: number;
  insideWhat: string;
  insideAt: number;
  crushed: number;
  crushedAt: number;
  /** Where the crushed skin is then, by bone, most first. */
  crushedWhere: string;
  pastDeg: number;
  shortCm: number;
  /** The flattest the trunk goes, in degrees from upright. */
  trunkDeg: number;
  /** The same for the recording as it was, to set beside. */
  before: { insideCm: number; insideWhat: string; crushed: number; pastDeg: number };
  /** Furthest a wrist moves from one frame to the next, in centimetres, and the greatest change in that. */
  handStepCm: number;
  handJoltCm: number;
}

export interface FittedClip {
  clip: THREE.AnimationClip;
  /** When the hands take, in seconds. */
  contact: number;
  /** The thing's middle over the clip, in the hero's frame: [seconds, x, y, z] a frame. */
  thing: number[][];
  report: FitReport;
}

interface Spec {
  /** How high the thing's middle is, lying on the ground. */
  groundHeight: number;
  /** When the recording's hands take, in seconds. */
  contact: number;
}

export class LiftFitter {
  private bones = new Map<string, THREE.Object3D>();
  private mixer: THREE.AnimationMixer;
  private tracked: THREE.Object3D[] = [];
  private body: BodyProbe;
  private skin: SkinStrain | null;
  private joints: JointProbe;
  private stand = new Map<THREE.Object3D, THREE.Quaternion>();
  private standHips = new THREE.Vector3();
  private origin = new THREE.Vector3();
  private turn = new THREE.Quaternion();
  private unturn = new THREE.Quaternion();
  private left = new THREE.Vector3();
  private readonly seconds: number;
  private readonly reachFrom: number;
  private readonly holdFor = 0.1;
  private readonly settle = 0.3;
  private lastShort = 0;
  tried = 0;

  constructor(
    private root: THREE.Object3D,
    private base: THREE.AnimationClip,
    private spec: Spec,
  ) {
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone && !this.bones.has(short(o.name))) this.bones.set(short(o.name), o);
    });
    this.mixer = new THREE.AnimationMixer(root);
    this.mixer.clipAction(base).play();
    for (const t of base.tracks) {
      const bone = [...this.bones.values()].find((b) => b.name === t.name.split('.')[0]);
      if (bone && !this.tracked.includes(bone)) this.tracked.push(bone);
    }
    this.body = new BodyProbe(root);
    const mesh = SkinStrain.bodyOf(root);
    this.skin = mesh ? new SkinStrain(mesh) : null;
    this.joints = new JointProbe(root);
    this.seconds = base.duration;
    this.reachFrom = spec.contact * 0.25;
    // The hero's own frame: where the model stands and which way it faces.
    root.updateMatrixWorld(true);
    root.getWorldPosition(this.origin);
    root.getWorldQuaternion(this.turn);
    this.unturn.copy(this.turn).invert();
    this.left.set(1, 0, 0).applyQuaternion(this.turn);
    // Standing: the recording's first frame.
    this.poseBase(0);
    for (const b of this.tracked) this.stand.set(b, b.quaternion.clone());
    this.standHips.copy(this.bone('Hips').position);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
  }

  private bone(name: string): THREE.Object3D {
    return this.bones.get(name)!;
  }

  private toWorld(v: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(v).applyQuaternion(this.turn).add(this.origin);
  }

  private toHero(v: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(v).sub(this.origin).applyQuaternion(this.unturn);
  }

  private poseBase(t: number): void {
    this.mixer.setTime(clamp(t, 0, this.seconds - 1e-4));
    this.root.updateMatrixWorld(true);
  }

  /** How much the taking shapes the body at `t`: up over the going down, held, and off over the first of the rise. */
  private about(t: number): number {
    const c = this.spec.contact;
    return smoothstep(t, c * 0.2, c * 0.95) * (1 - smoothstep(t, c + 0.15, c + 0.9));
  }

  /** Where the thing's middle is at `t`, in the hero's frame, and how far up into the arms it is, 0..1. */
  thingAt(t: number, fit: LiftFit, out = new THREE.Vector3()): { at: THREE.Vector3; up: number } {
    const from = this.spec.contact + this.holdFor;
    const u = leastJerk((t - from) / Math.max(0.1, this.seconds - this.settle - from));
    out.set(0, lerp(this.spec.groundHeight, TWO_HAND_HOLD.carried.y, u), lerp(fit.ahead, TWO_HAND_HOLD.carried.z, u));
    // (Out round the knees as it comes up, not straight through where they are.)
    out.z += 0.09 * Math.sin(Math.PI * u);
    return { at: out, up: u };
  }

  /** Where a wrist is sent at `t`, in the hero's frame; null while the recording still has the arm. */
  private wristAt(side: 1 | -1, t: number, fit: LiftFit, from: THREE.Vector3): THREE.Vector3 | null {
    if (t <= this.reachFrom) return null;
    const { at, up } = this.thingAt(t, fit, _thing);
    const grip = _grip.copy(TWO_HAND_HOLD.wristOnGround).lerp(TWO_HAND_HOLD.wristCarried, up);
    const on = _on.set(at.x + side * grip.x, at.y + grip.y, at.z + grip.z);
    if (t >= this.spec.contact) return on;
    const u = (t - this.reachFrom) / (this.spec.contact - this.reachFrom);
    const w = leastJerk(u);
    on.set(lerp(from.x, on.x, w), lerp(from.y, on.y, w), lerp(from.z, on.z, w));
    on.x += side * fit.bow * Math.sin(Math.PI * u);
    return on;
  }

  /** Put the body as the fit has it at `t`. */
  pose(t: number, fit: LiftFit): void {
    this.poseBase(t);
    const hips = this.bone('Hips');
    // The body: so much of the recorded squat, the rest standing. (The arms are the recording's until they reach.)
    for (const b of this.tracked) {
      if (/(Shoulder|Arm|Hand)$/.test(short(b.name))) continue;
      _q.copy(this.stand.get(b)!).slerp(b.quaternion, fit.squat);
      b.quaternion.copy(_q);
    }
    hips.position.lerpVectors(this.standHips, hips.position, fit.squat);
    this.root.updateMatrixWorld(true);
    // The hips lower, further back and tipped forward about the taking, the feet kept where the recording has them.
    const about = this.about(t);
    if (about > 1e-4 && (fit.drop || fit.back || fit.pitch || fit.knees || fit.heels)) {
      const feet = (['Left', 'Right'] as const).map((side) => {
        const foot = this.bone(`${side}Foot`);
        return { side, at: foot.getWorldPosition(new THREE.Vector3()), turn: foot.getWorldQuaternion(new THREE.Quaternion()) };
      });
      const to = hips.getWorldPosition(_v).add(_from.set(0, -fit.drop * about, -fit.back * about).applyQuaternion(this.turn));
      hips.position.copy(hips.parent!.worldToLocal(to));
      hips.updateWorldMatrix(false, true);
      rotateBoneWorld(hips, _q.setFromAxisAngle(this.left, fit.pitch * about));
      hips.updateWorldMatrix(false, true);
      for (const { side, at, turn } of feet) {
        const thigh = this.bone(`${side}UpLeg`);
        // On the balls of the feet: the ankle up and a little forward, about the toes, the foot tipped with it.
        const lift = fit.heels * about;
        if (lift > 1e-4) {
          const toe = this.bone(`${side}ToeBase`).getWorldPosition(_on);
          const tip = _q2.setFromAxisAngle(this.left, lift * 0.75);
          at.sub(toe).applyQuaternion(tip).add(toe);
          turn.premultiply(tip);
        }
        solveTwoBone(thigh, this.bone(`${side}Leg`), this.bone(`${side}Foot`), at);
        // (The knee out about the line from hip to ankle: the foot stays where it is.)
        if (fit.knees) rotateBoneWorld(thigh, _q.setFromAxisAngle(_axis.subVectors(at, thigh.getWorldPosition(_v)).normalize(), (side === 'Left' ? -1 : 1) * fit.knees * about));
        thigh.updateWorldMatrix(false, true);
        setBoneWorldQuaternion(this.bone(`${side}Foot`), turn);
      }
      this.root.updateMatrixWorld(true);
    }
    if (about > 1e-4 && fit.collar) {
      for (const side of [1, -1] as const) {
        const collar = this.bone(side === 1 ? 'LeftShoulder' : 'RightShoulder');
        rotateBoneWorld(collar, _q.setFromAxisAngle(_axis.set(0, 0, 1).applyQuaternion(this.turn), -side * fit.collar * about * 0.7));
        rotateBoneWorld(collar, _q.setFromAxisAngle(_axis.set(0, 1, 0), -side * fit.collar * about * 0.7));
      }
      this.root.updateMatrixWorld(true);
    }
    // More bend of the back, shared along it; the neck gives half of it back, so he still looks at the thing.
    const bend = fit.lean * about;
    if (Math.abs(bend) > 1e-4) {
      for (const [name, share] of [['Spine', 0.5], ['Spine1', 0.3], ['Spine2', 0.2], ['Neck', -0.5]] as const) {
        rotateBoneWorld(this.bone(name), _q.setFromAxisAngle(this.left, bend * share));
      }
      this.root.updateMatrixWorld(true);
    }
    // The arms.
    this.lastShort = 0;
    const reaching = smoothstep(t, this.reachFrom, this.spec.contact);
    for (const side of [1, -1] as const) {
      const name = side === 1 ? 'Left' : 'Right';
      const [arm, fore, hand] = [this.bone(`${name}Arm`), this.bone(`${name}ForeArm`), this.bone(`${name}Hand`)];
      const from = this.toHero(hand.getWorldPosition(_v), _from);
      const to = this.wristAt(side, t, fit, from);
      if (!to) continue;
      const target = this.toWorld(to, _target);
      solveTwoBone(arm, fore, hand, target);
      // The elbow out about the line from shoulder to wrist: the hand stays where it is.
      const axis = _axis.subVectors(target, arm.getWorldPosition(_v)).normalize();
      // (Only for the taking: carried, the elbows are where the recorded carrying pose has them.)
      rotateBoneWorld(arm, _q.setFromAxisAngle(axis, -side * fit.swivel * reaching * (1 - this.thingAt(t, fit, _thing).up)));
      // A straight wrist, eased into: the game turns the palm to the thing as it plays.
      hand.quaternion.slerp(this.stand.get(hand)!, reaching * 0.8);
      arm.updateWorldMatrix(false, true);
      this.lastShort = Math.max(this.lastShort, hand.getWorldPosition(_v).distanceTo(target) * 100);
    }
    this.root.updateMatrixWorld(true);
  }

  /** Measure the body as it is posed now. */
  measure(): PoseMeasure {
    const m: PoseMeasure = { insideCm: 0, part: '', into: '', crushed: 0, pastDeg: 0, shortCm: this.lastShort, overToes: 0, trunkDeg: 0 };
    this.body.update();
    for (let limb = 1; limb <= 4; limb++) {
      for (const i of this.body.limbSamples[limb]) {
        const cm = this.body.depth(this.body.vertex(i, _v), limb) * 100;
        if (cm > m.insideCm) [m.insideCm, m.part, m.into] = [cm, LIMB_NAMES[limb], this.body.lastBone];
      }
    }
    m.crushed = this.skin?.sample().crushed ?? 0;
    this.joints.each((_, deg) => (m.pastDeg = Math.max(m.pastDeg, deg)));
    const neck = this.toHero(this.bone('Neck').getWorldPosition(_v), _from).z;
    const toes = Math.max(this.toHero(this.bone('LeftToeBase').getWorldPosition(_v), _from).z, this.toHero(this.bone('RightToeBase').getWorldPosition(_v), _on).z);
    m.overToes = neck - toes;
    const spine = this.bone('Neck').getWorldPosition(_v).sub(this.bone('Hips').getWorldPosition(_on));
    m.trunkDeg = THREE.MathUtils.radToDeg(Math.atan2(Math.hypot(spine.x, spine.z), spine.y));
    return m;
  }

  /** How bad a fit is: how far from the recording, and every limit it breaks, at the moments that matter. */
  cost(fit: LiftFit): number {
    this.tried++;
    const c = this.spec.contact;
    const end = this.seconds - this.settle;
    // Far from the recording costs a little; a broken limit costs a lot.
    let cost = 3 * (1 - fit.squat) ** 2 + 3 * fit.lean ** 2 + 1 * fit.swivel ** 2 + 2 * fit.bow ** 2 + 3 * fit.drop ** 2 + 8 * fit.back ** 2 + 0.8 * fit.pitch ** 2 + fit.collar ** 2 + 0.6 * fit.knees ** 2 + 0.5 * fit.heels ** 2;
    for (const t of [lerp(this.reachFrom, c, 0.5), lerp(this.reachFrom, c, 0.8), c, c + 0.25, lerp(c, end, 0.5), lerp(c, end, 0.8), this.seconds - 0.05]) {
      this.pose(t, fit);
      const m = this.measure();
      cost += Math.max(0, m.insideCm - 1) ** 2;
      cost += (Math.max(0, m.crushed - (BODY_LIMITS.skinCrushed - 60)) / 40) ** 2;
      cost += (m.pastDeg / 3) ** 2;
      cost += (m.shortCm / 1.5) ** 2;
      cost += (Math.max(0, m.overToes - 0.22) / 0.03) ** 2;
      // Looking like a person: the trunk no flatter than 50° (flatter, his face is on the thing).
      cost += (Math.max(0, m.trunkDeg - TRUNK_MOST_DEG) / 4) ** 2;
    }
    return cost;
  }

  /**
   * The best fit found. From each starting posture: every number tried a step either way in turn, then two hundred
   * steps of all of them at once, by chance (the same chance every time), the steps growing smaller. One at a time
   * alone stopped where a deeper knee bend only helped together with a straighter back.
   */
  search(starts: LiftFit[], say: (text: string) => void = () => {}): { fit: LiftFit; cost: number } {
    const keys = Object.keys(BOUNDS) as Array<keyof LiftFit>;
    let seed = 12345;
    const chance = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
    const bell = () => (chance() + chance() + chance() - 1.5) * 1.15;
    let overall: { fit: LiftFit; cost: number } | null = null;
    for (const [n, start] of starts.entries()) {
      let fit = { ...start };
      let best = this.cost(fit);
      for (let round = 0; round < 2; round++) {
        for (const key of keys) {
          const [low, high, step] = BOUNDS[key];
          for (const way of [1, -1]) {
            for (let again = 0; again < 3; again++) {
              const next = { ...fit, [key]: clamp(fit[key] + way * step * 0.5 ** round, low, high) };
              if (next[key] === fit[key]) break;
              const c = this.cost(next);
              if (c >= best - 1e-6) break;
              [fit, best] = [next, c];
            }
          }
        }
      }
      for (let k = 0; k < 200; k++) {
        const size = 0.6 * 0.985 ** k;
        const next = { ...fit };
        for (const key of keys) if (chance() < 0.5) next[key] = clamp(fit[key] + bell() * BOUNDS[key][2] * size, BOUNDS[key][0], BOUNDS[key][1]);
        const c = this.cost(next);
        if (c < best) [fit, best] = [next, c];
      }
      say(`from posture ${n + 1}: cost ${best.toFixed(2)} at ${JSON.stringify(fit, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v))}`);
      if (!overall || best < overall.cost) overall = { fit, cost: best };
    }
    return overall!;
  }

  /** The fitted clip, a frame every 1/30 s, with its report. */
  bake(fit: LiftFit, cost: number, name: string): FittedClip {
    const times: number[] = [];
    for (let t = 0; t <= this.seconds + 1e-6; t += 1 / 30) times.push(Math.min(t, this.seconds));
    const hips = this.bone('Hips');
    const turns = new Map(this.tracked.map((b) => [b, [] as number[]]));
    const travel: number[] = [];
    const thing: number[][] = [];
    const report: FitReport = { fit, cost, tried: this.tried, insideCm: 0, insideWhat: '', insideAt: 0, crushed: 0, crushedAt: 0, crushedWhere: '', pastDeg: 0, shortCm: 0, trunkDeg: 0, before: { insideCm: 0, insideWhat: '', crushed: 0, pastDeg: 0 }, handStepCm: 0, handJoltCm: 0 };
    const wrist = { last: null as THREE.Vector3 | null, step: 0 };
    for (const t of times) {
      // The recording as it was, to set beside.
      this.poseBase(t);
      this.lastShort = 0;
      const was = this.measure();
      if (was.insideCm > report.before.insideCm) [report.before.insideCm, report.before.insideWhat] = [was.insideCm, `${was.part} in ${was.into}`];
      report.before.crushed = Math.max(report.before.crushed, was.crushed);
      report.before.pastDeg = Math.max(report.before.pastDeg, was.pastDeg);

      this.pose(t, fit);
      const m = this.measure();
      if (m.insideCm > report.insideCm) [report.insideCm, report.insideWhat, report.insideAt] = [m.insideCm, `${m.part} in ${m.into}`, t];
      if (m.crushed > report.crushed) {
        [report.crushed, report.crushedAt] = [m.crushed, t];
        report.crushedWhere = Object.entries(this.skin!.sample().byBone).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([b, n]) => `${b} ${n}`).join(', ');
      }
      report.pastDeg = Math.max(report.pastDeg, m.pastDeg);
      report.shortCm = Math.max(report.shortCm, m.shortCm);
      report.trunkDeg = Math.max(report.trunkDeg, m.trunkDeg);
      const at = this.bone('RightHand').getWorldPosition(new THREE.Vector3());
      if (wrist.last) {
        const step = at.distanceTo(wrist.last) * 100;
        report.handStepCm = Math.max(report.handStepCm, step);
        report.handJoltCm = Math.max(report.handJoltCm, Math.abs(step - wrist.step));
        wrist.step = step;
      }
      wrist.last = at;
      for (const b of this.tracked) turns.get(b)!.push(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      travel.push(hips.position.x, hips.position.y, hips.position.z);
      const { at: where } = this.thingAt(t, fit, new THREE.Vector3());
      thing.push([+t.toFixed(4), +where.x.toFixed(4), +where.y.toFixed(4), +where.z.toFixed(4)]);
    }
    const tracks: THREE.KeyframeTrack[] = this.tracked.map((b) => new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, turns.get(b)!));
    tracks.push(new THREE.VectorKeyframeTrack(`${hips.name}.position`, times, travel));
    return { clip: new THREE.AnimationClip(name, this.seconds, tracks), contact: this.spec.contact, thing, report };
  }
}

/** The flattest the trunk may go, from upright, before a fit is charged for it. A search without this folded him into a ball. */
const TRUNK_MOST_DEG = 50;

/** For each number of a fit: the least and the most it may be, and a step worth trying. */
const BOUNDS: Record<keyof LiftFit, [number, number, number]> = {
  squat: [0.3, 1, 0.12],
  lean: [-0.25, 0.7, 0.16],
  ahead: [0.2, 0.6, 0.06],
  bow: [0, 0.2, 0.05],
  swivel: [-0.9, 0.9, 0.3],
  drop: [-0.12, 0.42, 0.06],
  back: [-0.05, 0.2, 0.05],
  pitch: [-0.3, 1.15, 0.15],
  collar: [0, 0.38, 0.12],
  knees: [-0.4, 0.8, 0.2],
  heels: [0, 1, 0.25],
};

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _from = new THREE.Vector3();
const _on = new THREE.Vector3();
const _thing = new THREE.Vector3();
const _grip = new THREE.Vector3();
const _target = new THREE.Vector3();
const _axis = new THREE.Vector3();

/** What is kept in public/assets/hero/clips/<use>.json. */
export interface FittedFile {
  name: string;
  made: string;
  contact: number;
  seconds: number;
  /** How far ahead of the feet the thing lies when it is taken: where to stand. */
  ahead: number;
  groundHeight: number;
  thing: number[][];
  report: FitReport;
  clip: unknown;
}

export const fittedFile = (f: FittedClip, groundHeight: number, made: string): FittedFile => ({
  name: f.clip.name,
  made,
  contact: f.contact,
  seconds: f.clip.duration,
  ahead: f.report.fit.ahead,
  groundHeight,
  thing: f.thing,
  report: f.report,
  clip: THREE.AnimationClip.toJSON(f.clip),
});
