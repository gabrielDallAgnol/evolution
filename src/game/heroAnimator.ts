import * as THREE from 'three';
import type { AnimState } from '../engine/types';
import { clipNameForState, type ImportedGlbCharacter } from '../engine3d/glbLoader';
import { bodyPenetrationPush, clearance } from './bodyShape';
import { Limb, rotateBoneWorld, setBoneWorldQuaternion } from './ik';

/**
 * Animates the hero model directly, in five passes each frame:
 *
 *  1. **Movement** blends a stance's idle, walk and run by speed, with walk and run kept in
 *     step so feet do not slide. Changing stance cross-fades from one set of clips to another.
 *  2. **Actions & tool holds** fade in over movement. The body is split at the waist: a full-body
 *     action takes both halves, an upper-body one (block, hold_axe, etc.) leaves the legs walking.
 *  3. **Posture** on top of the clips: lean into turns, a crouch, a forward lean, falling
 *     over, feet placed on and aligned to the ground they are over, the head turned to look.
 *  4. **Reaching & body clearance**: hands brought to world/torso targets, smooth elbow steering,
 *     and a gentle arm/tool clearance pass so larger hands, shields and swinging tools glide clear
 *     of the body.
 *  5. **Hands**: cascading five-finger poses with thumb opposition and per-tool grip scaling.
 *
 * Passes 3–5 are computed, so they work with any clip and any two-legged character on the
 * same skeleton. Which clips to use is decided outside, in heroBehaviour.ts.
 */

const UPPER_BODY = /(Spine|Neck|Head|Shoulder|Arm|Hand)/;
const UPPER_ONLY_STATES = new Set(['block']);
const STATE_CLIPS = ['attack1', 'attack2', 'attack3', 'roll', 'hit', 'block'];
const FADE_SECONDS: Record<string, number> = { attack1: 0.07, attack2: 0.07, attack3: 0.07, hit: 0.06, roll: 0.1, block: 0.14 };
/** How far the hips come down at a full crouch, in metres. */
const CROUCH_DEPTH = 0.44;
const STANCE_FADE_SECONDS = 0.3;
/** Fastest the elbow swings round the shoulder-wrist line, in radians per second. */
const ELBOW_SWING_SPEED = 5.5;
/** Natural per-phalanx curl ratios (proximal -> medial -> distal). */
const PHALANX_WEIGHT = [1.0, 0.92, 0.72] as const;

/** The clips and speeds a stance moves with. Names must exist on the animator (see `has`). */
export interface LocomotionSet {
  idle: string;
  walk: string;
  run: string;
  /** Ground speed the walk and run clips look right at, in m/s. */
  walkSpeed: number;
  runSpeed: number;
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
  /** 0 upright .. 1 flat on the back. */
  fall: number;
  /** Optional procedural working-tool hold posture when no `hold_<tool>` clip exists yet. */
  holdStyle?: HoldStyle;
  /** Optional world-space sample points along the currently held tool, kept clear of the torso. */
  heldToolPoints?: THREE.Vector3[];
  /** Optional world-space sample points on the forearm-mounted shield, kept clear of the ribs. */
  shieldArmPoints?: THREE.Vector3[];
  /** 0..1 strength for tool/arm clearance on each hand (lowered near exact stow-grip contact). */
  clearWeight?: { left: number; right: number };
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
}

interface HandRig {
  limb: Limb;
  /** Which way the fingers and the palm point, in the hand bone's own frame (from the T-pose). */
  fingers: THREE.Vector3;
  palm: THREE.Vector3;
}

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _yawQ = new THREE.Quaternion();
const _leanQ = new THREE.Quaternion();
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
const _push = new THREE.Vector3();
const _maxPush = new THREE.Vector3();
const _footPos = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

const smooth = (current: number, target: number, rate: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-rate * dt));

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
  private idleClock = 0;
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
  private legs: { foot: THREE.Bone; limb: Limb }[] = [];
  private hands = new Map<Hand, HandRig>();
  private hips: THREE.Bone | null = null;

  /** The torso's own space: world from torso, and back. */
  private torsoMatrix = new THREE.Matrix4();
  private torsoInverse = new THREE.Matrix4();
  /** Height of the hip joint above the feet when standing straight (from the T-pose). */
  private hipHeight = 0.68;
  private frame = 0;
  private elbowFrame = new Map<Hand, number>();
  private fingers = new Map<Hand, FingerJoint[]>();
  private handTarget = new Map<Hand, HandPose>();
  private handNow = new Map<Hand, HandPose>();
  private handGripScale = new Map<Hand, number>();
  /** Off only for comparing against the plain solve. */
  steerElbows = true;
  /** Which way each elbow pointed from its shoulder-wrist line last frame, in the hero's space. */
  private elbowDir = new Map<Hand, THREE.Vector3>();
  /** Smoothed per-hand outward push (in torso space) to keep arms/tools from entering the torso. */
  private armClearPush: Record<Hand, THREE.Vector3> = { left: new THREE.Vector3(), right: new THREE.Vector3() };

  private lean = new THREE.Vector2();
  private lastYaw = 0;
  private lastVelocity = new THREE.Vector3();
  private lookYaw = 0;
  private lookPitch = 0;
  private lookWeight = 0;
  private footWeight = 1;
  private slopeDrop = 0;

  constructor(private glb: ImportedGlbCharacter) {
    glb.mixer.stopAllAction();
    glb.root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) this.bones.set(obj.name.replace(/^mixamorig:?/, ''), obj as THREE.Bone);
    });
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
      if (up && leg && foot) this.legs.push({ foot, limb: new Limb(up, leg, foot) });
    }

    // In the T-pose the arms run along X and the palms face the ground: read the hand axes there.
    this.inBindPose(() => {
      if (this.hips) this.hipHeight = this.hips.getWorldPosition(new THREE.Vector3()).y;
      for (const side of ['Left', 'Right'] as const) {
        const [arm, fore, hand] = [bone(`${side}Arm`), bone(`${side}ForeArm`), bone(`${side}Hand`)];
        if (!arm || !fore || !hand) continue;
        const inverse = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
        this.hands.set(side === 'Left' ? 'left' : 'right', {
          limb: new Limb(arm, fore, hand),
          fingers: new THREE.Vector3(side === 'Left' ? 1 : -1, 0, 0).applyQuaternion(inverse),
          palm: new THREE.Vector3(0, -1, 0).applyQuaternion(inverse),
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
    });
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
    const upper = clip.tracks.filter((t) => UPPER_BODY.test(t.name.split('.')[0]));
    const lower = clip.tracks.filter((t) => !UPPER_BODY.test(t.name.split('.')[0]));
    const make = (suffix: string, tracks: THREE.KeyframeTrack[]) => {
      const action = this.glb.mixer.clipAction(new THREE.AnimationClip(`${clip.name}:${suffix}`, clip.duration, tracks));
      action.timeScale = 0; // time is set by hand each frame
      action.setEffectiveWeight(0);
      action.play();
      return action;
    };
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
      const turn = (boneName: string, axis: THREE.Vector3, angle: number) => {
        const b = this.bones.get(boneName);
        if (b) rotateBoneWorld(b, _q.setFromAxisAngle(axis, angle));
      };
      const forward = new THREE.Vector3(0, 0, 1);
      const side = new THREE.Vector3(1, 0, 0);
      const up = new THREE.Vector3(0, 1, 0);

      // Natural relaxed base posture: arms lowered clear of hips, subtle elbow flex, light stance.
      turn('LeftArm', forward, -1.12);
      turn('RightArm', forward, 1.12);
      turn('LeftArm', up, -0.08);
      turn('RightArm', up, 0.08);
      turn('LeftForeArm', side, -0.34);
      turn('RightForeArm', side, -0.32);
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
    if (!same) {
      this.previousSet = this.set;
      this.setBlend = 0;
    }
    this.set = next;
  }

  /** Set an optional upper-body hold clip (e.g. `hold_axe`) layered over locomotion when present. */
  setHoldClip(name: string | null): void {
    this.holdClip = name && this.clips.has(name) ? name : null;
  }

  /** Play a clip once by name, over movement. Returns false when no such clip exists. */
  perform(name: string, opts: { upperOnly?: boolean; seconds?: number } = {}): boolean {
    const clip = this.clips.get(name);
    if (!clip) return false;
    this.performance = { name, t: 0, duration: opts.seconds ?? clip.duration, upperOnly: opts.upperOnly ?? false, weight: 0 };
    return true;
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
    this.glb.root.updateMatrixWorld(true);

    const thrown = f.state === 'dodge' || f.state === 'hit' || f.fall > 0.05;
    this.placeFeet(f, thrown ? 0 : 1);
    if (f.leanForward > 0.001) {
      const spine = this.bones.get('Spine');
      // Bend about the hero's own left-right axis.
      if (spine) rotateBoneWorld(spine, _q.setFromAxisAngle(_v.set(Math.cos(f.yaw), 0, -Math.sin(f.yaw)), f.leanForward));
    }
    if (Math.abs(f.twist) > 0.001) {
      const chest = this.bones.get('Spine1');
      if (chest) rotateBoneWorld(chest, _q.setFromAxisAngle(UP, f.twist));
    }
    this.applyHoldStyle(f, thrown);
    this.turnHead(f, thrown || f.state === 'attack' ? 0 : 1);
    this.measureTorso();
    for (const reach of f.reaches) this.reachWith(reach, f);
    if (f.fall < 0.05) this.clearArmsAndGear(f);
    this.shapeHands(f.dt);

    this.lastYaw = f.yaw;
    this.lastVelocity.copy(f.velocity);
  }

  // ----- where the body is, how it leans, whether it has fallen -----
  private placeRoot(f: AnimatorFrame): void {
    const dt = Math.max(f.dt, 1e-4);
    // Bank into turns; tip forward when speeding up and back when stopping.
    let turn = f.yaw - this.lastYaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn)) / dt;
    const forward = _v.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    const accel = _v2.subVectors(f.velocity, this.lastVelocity).divideScalar(dt).dot(forward);
    const moving = Math.min(1, f.velocity.length() / Math.max(this.set.runSpeed, 0.1));
    const steady = f.state === 'idle' || f.state === 'walk' || f.state === 'run' || f.state === 'block';
    const bank = steady ? THREE.MathUtils.clamp(-turn * 0.035 * moving, -0.16, 0.16) : 0;
    const pitch = steady ? THREE.MathUtils.clamp(accel * 0.012, -0.1, 0.12) : 0;
    this.lean.x = smooth(this.lean.x, bank, 9, dt);
    this.lean.y = smooth(this.lean.y, pitch, 7, dt);

    // If a recorded knockdown/down_idle clip exists, let the clip lay the hero down; otherwise
    // fall back to tipping the root backward about the heels.
    const hasKnockdownClip = this.clips.has('knockdown') || this.clips.has('down_idle');
    const fallen = hasKnockdownClip ? 0 : THREE.MathUtils.smoothstep(f.fall, 0, 1) * -1.5;
    _yawQ.setFromAxisAngle(UP, f.yaw);
    _leanQ.setFromEuler(_euler.set(this.lean.y + fallen, 0, this.lean.x));
    this.glb.root.position.copy(f.position);
    if (!hasKnockdownClip) this.glb.root.position.y += 0.12 * THREE.MathUtils.smoothstep(f.fall, 0.5, 1);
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
    const current = f.state === 'attack' || f.state === 'dodge' || f.state === 'hit' || f.state === 'block' ? clipNameForState(f.state, f.comboStep) : null;
    for (const name of STATE_CLIPS) {
      const clip = this.clips.get(name);
      if (!clip) continue;
      const target = name === current ? 1 : 0;
      let w = this.stateWeight.get(name)!;
      w = THREE.MathUtils.clamp(w + (Math.sign(target - w) * dt) / FADE_SECONDS[name], 0, 1);
      this.stateWeight.set(name, w);
      // Each keeps its own clock so a swing that is fading out finishes where it was.
      if (name === current) this.stateTime.set(name, THREE.MathUtils.clamp(f.time01, 0, 0.9999) * clip.duration);
      if (w <= 0) continue;
      const upperHalf = UPPER_ONLY_STATES.has(name);
      add(name, w, upperHalf ? 0 : w, this.stateTime.get(name)!);
      if (upperHalf) upperOnly += w;
      else fullBody += w;
    }

    const p = this.performance;
    if (p) {
      const clip = this.clips.get(p.name)!;
      p.t = Math.min(1, p.t + dt / p.duration);
      p.weight = THREE.MathUtils.clamp(p.weight + (p.t < 1 ? dt / 0.1 : -dt / 0.16), 0, 1);
      if (p.weight > 0) {
        add(p.name, p.weight, p.upperOnly ? 0 : p.weight, Math.min(p.t, 0.9999) * clip.duration);
        if (p.upperOnly) upperOnly += p.weight;
        else fullBody += p.weight;
      } else if (p.t >= 1) {
        this.performance = null;
      }
    }

    // Optional upper-body tool hold clip (e.g. `hold_axe`), layered when not busy acting.
    const wantHold = this.holdClip !== null && fullBody < 0.05 && upperOnly < 0.05 && f.reaches.length === 0 ? 1 : 0;
    this.holdClipWeight = smooth(this.holdClipWeight, wantHold, 10, dt);
    if (this.holdClip && this.holdClipWeight > 0.01) {
      const hClip = this.clips.get(this.holdClip);
      if (hClip) {
        const w = Math.min(this.holdClipWeight, Math.max(0, 1 - fullBody - upperOnly));
        add(this.holdClip, w, 0, this.idleClock % hClip.duration);
        upperOnly += w;
      }
    }

    // --- Movement fills the rest ---
    const lowerMove = Math.max(0, 1 - fullBody);
    const upperMove = Math.max(0, 1 - fullBody - upperOnly);
    this.setBlend = Math.min(1, this.setBlend + dt / STANCE_FADE_SECONDS);
    if (this.setBlend >= 1) this.previousSet = null;

    const runT = THREE.MathUtils.clamp((this.speed - this.set.walkSpeed) / Math.max(this.set.runSpeed - this.set.walkSpeed, 0.01), 0, 1);
    const walk = this.clips.get(this.set.walk);
    const run = this.clips.get(this.set.run);
    this.prevStride = this.stride;
    if (walk && run) {
      // Walk and run share one stride phase and play faster or slower to match the ground speed.
      const cycle = THREE.MathUtils.lerp(walk.duration, run.duration, runT);
      const natural = THREE.MathUtils.lerp(this.set.walkSpeed, this.set.runSpeed, runT);
      this.stride = (this.stride + (dt * THREE.MathUtils.clamp(this.speed / natural, 0.55, 1.35)) / cycle) % 1;
    }
    this.idleClock += dt;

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
      const idleW = 1 - THREE.MathUtils.clamp(this.speed / (set.walkSpeed * 0.7), 0, 1);
      const t = THREE.MathUtils.clamp((this.speed - set.walkSpeed) / Math.max(set.runSpeed - set.walkSpeed, 0.01), 0, 1);
      const part = (name: string, weight: number, phase: number | null) => {
        const clip = this.clips.get(name);
        if (!clip || weight <= 0) return;
        const time = phase === null ? this.idleClock % clip.duration : phase * clip.duration;
        add(name, weight * share * upperMove, weight * share * lowerMove, time);
      };
      part(set.idle, idleW, null);
      part(set.walk, (1 - idleW) * (1 - t), this.stride);
      part(set.run, (1 - idleW) * t, this.stride);
    };
    addSet(this.set, this.setBlend);
    if (this.previousSet) addSet(this.previousSet, 1 - this.setBlend);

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
    this.holdStyleWeight = smooth(this.holdStyleWeight, active ? 1 : 0, 9, f.dt);
    if (this.holdStyleWeight < 0.01 || !f.holdStyle || f.holdStyle === 'none') return;

    const arm = this.bones.get('RightArm');
    const fore = this.bones.get('RightForeArm');
    if (!arm || !fore) return;
    const w = this.holdStyleWeight * (1 - 0.45 * THREE.MathUtils.clamp(this.speed / Math.max(this.set.runSpeed, 0.1), 0, 1));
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
    this.footWeight = smooth(this.footWeight, wanted, 10, f.dt);
    if (!this.hips || this.legs.length < 2 || this.footWeight < 0.01) return;

    // How far the ground under each foot is above or below the ground the body stands on.
    const baseY = f.position.y;
    const eps = 0.09;
    const targets = this.legs.map(({ foot }) => {
      foot.getWorldPosition(_v);
      const ground = f.groundAt(_v.x, _v.z);
      const offset = ground === null ? 0 : THREE.MathUtils.clamp(ground - baseY, -0.32, 0.32);
      // Estimate local slope normal so the foot sole tilts flat onto ramps.
      let normal: THREE.Vector3 | null = null;
      if (ground !== null) {
        const gx0 = f.groundAt(_v.x - eps, _v.z);
        const gx1 = f.groundAt(_v.x + eps, _v.z);
        const gz0 = f.groundAt(_v.x, _v.z - eps);
        const gz1 = f.groundAt(_v.x, _v.z + eps);
        if (gx0 !== null && gx1 !== null && gz0 !== null && gz1 !== null) {
          const sx = (gx1 - gx0) / (2 * eps);
          const sz = (gz1 - gz0) / (2 * eps);
          // Ignore sheer stair steps (only align on smooth ramps/slopes).
          if (Math.abs(sx) < 0.85 && Math.abs(sz) < 0.85 && (Math.abs(sx) > 0.03 || Math.abs(sz) > 0.03)) {
            normal = new THREE.Vector3(-sx, 1, -sz).normalize();
          }
        }
      }
      return { position: _v.clone(), offset, normal };
    });

    // On a slope the hips come part of the way down toward the lower foot (the downhill leg
    // straightens for the rest, as a person's does). A crouch lowers them further.
    const lowest = Math.min(0, ...targets.map((t) => t.offset)) * 0.6;
    this.slopeDrop = smooth(this.slopeDrop, lowest, 14, f.dt);
    const drop = (this.slopeDrop - f.crouch * CROUCH_DEPTH) * this.footWeight;
    if (Math.abs(drop) > 0.001) {
      this.hips.getWorldPosition(_v2).y += drop;
      this.hips.parent!.worldToLocal(_v2);
      this.hips.position.copy(_v2);
      this.hips.updateWorldMatrix(false, true);
    }
    this.legs.forEach(({ foot, limb }, i) => {
      const t = targets[i];
      if (Math.abs(t.offset) >= 0.005 || Math.abs(drop) >= 0.005) {
        t.position.y += t.offset;
        limb.reach(t.position, this.footWeight);
      }
      if (t.normal) {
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
    this.lookWeight = smooth(this.lookWeight, weight * wanted, 6, f.dt);
    // With nothing to look at the angles ease back to centre, never across to the other side.
    this.lookYaw = smooth(this.lookYaw, yaw, 5, f.dt);
    this.lookPitch = smooth(this.lookPitch, pitch, 5, f.dt);
    if (this.lookWeight < 0.01) return;

    // Turn the neck part of the way and the head the rest, in the body's own frame.
    const turn = (bone: THREE.Bone, share: number) => {
      _yawQ.setFromAxisAngle(UP, f.yaw);
      _q.setFromEuler(_euler.set(-this.lookPitch * share * this.lookWeight, this.lookYaw * share * this.lookWeight, 0, 'YXZ'));
      // world delta = bodyYaw * local turn * bodyYaw^-1
      _q2.copy(_yawQ).multiply(_q).multiply(_yawQ.invert());
      rotateBoneWorld(bone, _q2);
    };
    if (neck) turn(neck, 0.35);
    turn(head, neck ? 0.65 : 1);
  }

  // ----- a hand to a point, palm turned to face it -----
  private reachWith(reach: ReachSpec, f: AnimatorFrame): void {
    const rig = this.hands.get(reach.hand);
    if (!rig || reach.weight <= 0.001) return;
    const target = reach.space === 'torso' ? this.torsoToWorld(reach.target, _target) : reach.target;
    rig.limb.reach(target, reach.weight);
    if (this.steerElbows) this.steerElbow(rig, reach.hand, reach.weight, f.dt);
    if (!reach.palm) return;

    // Fingers point up along the surface the palm faces; for a palm facing the ground or the
    // sky, they point the way the hero faces.
    const palm = _v.copy(reach.palm);
    if (reach.space === 'torso') palm.transformDirection(this.torsoMatrix);
    palm.normalize();
    const fingers = _v2.copy(UP).addScaledVector(palm, -UP.dot(palm));
    if (fingers.lengthSq() < 0.1) {
      fingers.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
      fingers.addScaledVector(palm, -fingers.dot(palm));
    }
    fingers.normalize();

    // The rotation that carries the hand's own finger and palm axes onto those directions.
    _m.makeBasis(fingers, palm, _v3.crossVectors(fingers, palm));
    _m2.makeBasis(rig.fingers, rig.palm, _v3.crossVectors(rig.fingers, rig.palm));
    _q.setFromRotationMatrix(_m).multiply(_q2.setFromRotationMatrix(_m2).invert());

    const hand = rig.limb.end;
    hand.getWorldQuaternion(_q2);
    setBoneWorldQuaternion(hand, _q2.slerp(_q, reach.weight));
  }

  /**
   * Keeps hands, forearms, held tools and the arm-mounted shield clear of the torso/head envelope.
   * Mixamo clips are authored for slender bodies, while this hero has chunky proportions and
   * five-fingered hands; nudging penetrating points smoothly outward eliminates chest/rib clipping
   * in runs, swings, rolls and tool changes without disturbing exact grip arrivals.
   */
  private clearArmsAndGear(f: AnimatorFrame): void {
    const activeMotion = f.state === 'attack' || f.state === 'dodge' || f.reaches.length > 0 || this.speed > 1.8;
    for (const hand of ['left', 'right'] as const) {
      const rig = this.hands.get(hand);
      if (!rig) continue;
      const side = hand === 'left' ? 1 : -1;
      const cw = activeMotion ? (f.clearWeight ? f.clearWeight[hand] : 1) : 0;
      _maxPush.set(0, 0, 0);

      if (cw > 0.01) {
        const { mid, end } = rig.limb;
        mid.getWorldPosition(_b);
        end.getWorldPosition(_c);
        // Check wrist, knuckle-end of the hand, and mid-forearm against the contoured body.
        const wristLocal = this.worldToTorso(_c, _a);
        const handTip = _v.copy(rig.fingers).transformDirection(end.matrixWorld).multiplyScalar(0.11).add(_c);
        const tipLocal = this.worldToTorso(handTip, _v2);
        const midForeLocal = this.worldToTorso(_v3.lerpVectors(_b, _c, 0.55), _v3);

        const limbMargin = f.state === 'dodge' ? 1.06 : 1.16;
        for (const pt of [wristLocal, tipLocal, midForeLocal]) {
          if (bodyPenetrationPush(pt, side, limbMargin, _push)) {
            // Never push a wrist across the midline toward the opposite side: steer forward and out to its own side instead.
            if (_push.x * side < 0 && pt.z > -0.05) {
              _push.z = Math.max(_push.z, Math.abs(_push.x) * 0.85 + 0.03);
              _push.x = side * 0.04;
            }
            if (_push.lengthSq() > _maxPush.lengthSq()) _maxPush.copy(_push);
          }
        }

        // Check held tool sample points (right hand) or shield/handover tool points (left hand)
        // during active motions (swings, switches, running) so calm idle stances stay untouched.
        const gearPoints = hand === 'right' ? f.heldToolPoints : f.shieldArmPoints;
        if (activeMotion && gearPoints && gearPoints.length > 0) {
          const gearMargin = f.state === 'attack' ? 1.22 : 1.16;
          for (const worldPt of gearPoints) {
            this.worldToTorso(worldPt, _p);
            if (bodyPenetrationPush(_p, side, gearMargin, _push)) {
              // If a long tool blade/head crosses in front of the opposite side of the torso, pull
              // the wrist forward (+Z) and toward its own side rather than pushing further across the chest.
              if (_push.x * side < 0 && _p.z > -0.05) {
                _push.z = Math.max(_push.z, Math.abs(_push.x) * 0.95 + 0.04);
                _push.x = side * 0.05;
              }
              if (_push.lengthSq() > _maxPush.lengthSq()) _maxPush.copy(_push);
            }
          }
        }

        // Cap maximum single-frame outward correction so the arm stays natural.
        const len = _maxPush.length();
        if (len > 0.3) _maxPush.multiplyScalar(0.3 / len);
        _maxPush.multiplyScalar(cw);
      }

      // Fast response when clearing penetration, smooth release when returning to the clip pose.
      const prev = this.armClearPush[hand];
      const rate = _maxPush.lengthSq() > prev.lengthSq() ? 32 : 12;
      const k = 1 - Math.exp(-rate * Math.max(f.dt, 1e-4));
      prev.lerp(_maxPush, k);

      if (prev.lengthSq() > 1e-5) {
        const { end } = rig.limb;
        end.getWorldPosition(_c);
        const desiredLocal = this.worldToTorso(_c, _a).add(prev);
        this.torsoToWorld(desiredLocal, _target);
        rig.limb.reach(_target, 1, true);
        if (this.steerElbows) this.steerElbow(rig, hand, 1, f.dt);
      }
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
  private steerElbow(rig: HandRig, hand: Hand, weight: number, dt: number): void {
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

    // Everything is judged in the torso's own space, so it holds when the hero leans or crouches.
    const toHero = (world: THREE.Vector3, out: THREE.Vector3) => this.worldToTorso(world, out);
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
      let clear = clearance(toHero(elbow, _p));
      clear = Math.min(clear, clearance(toHero(_p.lerpVectors(elbow, c, 0.5), _p)));
      clear = Math.min(clear, clearance(toHero(_p.lerpVectors(a, elbow, 0.5), _p)));
      const dir = dirToHero(offset, _p).divideScalar(radius);
      // Being clear matters most, up to comfortably clear; higher continuity prevents elbow flicks.
      const score = 3.2 * Math.min(clear, 1.75) + 0.55 * dir.dot(natural) + 1.65 * dir.dot(previous);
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
    root.position.copy(position);
    root.quaternion.copy(quaternion);
    root.updateMatrixWorld(true);
  }
}
