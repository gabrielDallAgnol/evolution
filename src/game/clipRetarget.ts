/**
 * Recorded motion onto the hero: a BVH (the CMU motion capture set, docs/animation-pipeline.md) turned into a clip
 * for the hero's own skeleton.
 *
 * Both skeletons stand in a T-pose to begin with (the CMU conversion adds one as its first frame; the hero's bind
 * pose is one). For each joint the hero has, the turn the recorded joint makes away from its T-pose, in the world,
 * is made by the hero's joint away from its own:
 *
 *     hero(t) = A · recorded(t) · recorded(T)⁻¹ · A⁻¹ · hero(T)          (world turns)
 *
 * where A turns the recording to face the way the hero faces where the clip starts. Joints the hero does not have (the recording's lower
 * back, a second neck joint) are carried by those it has, since the turns are taken in the world. The hips' travel
 * is scaled by how much taller the hero's hips are than the actor's. Fingers are left to the hero's hand poses.
 */
import * as THREE from 'three';
import { BVHLoader } from 'three/examples/jsm/loaders/BVHLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

/** The hero's joint (without the rig's prefix) and the recording's joint that drives it. */
export const CMU_TO_HERO: Record<string, string> = {
  Hips: 'Hips',
  LeftUpLeg: 'LeftUpLeg',
  LeftLeg: 'LeftLeg',
  LeftFoot: 'LeftFoot',
  LeftToeBase: 'LeftToeBase',
  RightUpLeg: 'RightUpLeg',
  RightLeg: 'RightLeg',
  RightFoot: 'RightFoot',
  RightToeBase: 'RightToeBase',
  Spine: 'LowerBack',
  Spine1: 'Spine',
  Spine2: 'Spine1',
  Neck: 'Neck',
  Head: 'Head',
  LeftShoulder: 'LeftShoulder',
  LeftArm: 'LeftArm',
  LeftForeArm: 'LeftForeArm',
  LeftHand: 'LeftHand',
  RightShoulder: 'RightShoulder',
  RightArm: 'RightArm',
  RightForeArm: 'RightForeArm',
  RightHand: 'RightHand',
};

export interface RetargetOptions {
  /** Clip name. */
  name: string;
  /** Seconds into the recording to start and end (after its T-pose frame). */
  from?: number;
  to?: number;
  /** Frames a second in the clip made (the recording is 120). */
  fps?: number;
  /** Keep the hips' travel over the ground (true), or keep the body over where it started (false: the game moves it). */
  travel?: boolean;
  /** Played this much faster than recorded (an actor who looked about for the thing before taking it). Default 1. */
  speed?: number;
  /** Played backwards: a thing set down as it was taken up. */
  reverse?: boolean;
}

const short = (n: string) => n.replace(/^mixamorig:?/, '');

/**
 * `hero` must be the hero's model in its bind pose and at the origin, unmoved by any animation (a fresh load of
 * hero_master.glb).
 */
export function retargetBvh(text: string, hero: THREE.Object3D, opts: RetargetOptions): THREE.AnimationClip {
  const bvh = new BVHLoader().parse(text);
  const source = bvh.skeleton;
  const srcRoot = source.bones[0];
  const srcGroup = new THREE.Group();
  srcGroup.add(srcRoot);
  const mixer = new THREE.AnimationMixer(srcRoot);
  mixer.clipAction(bvh.clip).play();
  const frameTime = bvh.clip.tracks[0].times[1] - bvh.clip.tracks[0].times[0];
  return retargetFrom(
    {
      bones: new Map(source.bones.map((b) => [b.name, b as THREE.Object3D])),
      map: CMU_TO_HERO,
      // The CMU conversion's first frame is the T-pose; the motion starts on the next.
      rest: () => {
        mixer.setTime(0);
        srcGroup.updateMatrixWorld(true);
      },
      pose: (t) => {
        mixer.setTime(t);
        srcGroup.updateMatrixWorld(true);
      },
      first: frameTime,
      duration: bvh.clip.duration,
    },
    hero,
    opts,
  );
}

/**
 * A Mixamo FBX (downloaded without skin onto the hero's own rig, docs/animation-pipeline.md) onto the hero. Its
 * skeleton's own rest pose, as the file has it before the clip is played, is the T-pose the turns are taken from.
 */
export function retargetFbx(buffer: ArrayBuffer, hero: THREE.Object3D, opts: RetargetOptions): THREE.AnimationClip {
  const root = new FBXLoader().parse(buffer, '');
  const clip = root.animations[0];
  const bones = new Map<string, THREE.Object3D>();
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone && !bones.has(short(o.name))) bones.set(short(o.name), o);
  });
  const restPose: Array<[THREE.Object3D, THREE.Vector3, THREE.Quaternion]> = [];
  root.traverse((o) => restPose.push([o, o.position.clone(), o.quaternion.clone()]));
  const mixer = new THREE.AnimationMixer(root);
  mixer.clipAction(clip).play();
  const same = Object.fromEntries(Object.keys(CMU_TO_HERO).map((k) => [k, k]));
  return retargetFrom(
    {
      bones,
      map: same,
      rest: () => {
        for (const [o, p, q] of restPose) {
          o.position.copy(p);
          o.quaternion.copy(q);
        }
        root.updateMatrixWorld(true);
      },
      pose: (t) => {
        mixer.setTime(t);
        root.updateMatrixWorld(true);
      },
      first: 0,
      duration: clip.duration,
    },
    hero,
    opts,
  );
}

/** A recording to convert, whatever file it came from. */
interface Source {
  /** Its joints, by name. */
  bones: Map<string, THREE.Object3D>;
  /** The hero's joint → the recording's joint that drives it. */
  map: Record<string, string>;
  /** Put it in its T-pose. */
  rest: () => void;
  /** Put it as it is `t` seconds in. */
  pose: (t: number) => void;
  /** Seconds in where its motion starts. */
  first: number;
  duration: number;
}

function retargetFrom(src: Source, hero: THREE.Object3D, opts: RetargetOptions): THREE.AnimationClip {
  const srcBone = src.bones;

  hero.updateMatrixWorld(true);
  const heroBone = new Map<string, THREE.Bone>();
  hero.traverse((o) => {
    if ((o as THREE.Bone).isBone && !heroBone.has(short(o.name))) heroBone.set(short(o.name), o as THREE.Bone);
  });
  const pairs = Object.entries(src.map)
    .map(([h, s]) => ({ hero: heroBone.get(h), src: srcBone.get(s) }))
    .filter((p): p is { hero: THREE.Bone; src: THREE.Object3D } => !!p.hero && !!p.src);

  const pose = src.pose;
  const worldQ = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion());
  const worldP = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

  const first = src.first;
  // The T-poses.
  src.rest();
  const srcRest = new Map(pairs.map((p) => [p.src, worldQ(p.src)]));
  const heroRest = new Map(pairs.map((p) => [p.hero, worldQ(p.hero)]));
  // Which way each faces: from the right thigh to the left, and up.
  const facing = (left: THREE.Vector3, right: THREE.Vector3) => {
    const across = left.clone().sub(right).setY(0).normalize();
    // (across, up, across × up) is a turn; with the last one negated it was a mirror, which is no turn at all.
    const ahead = new THREE.Vector3().crossVectors(across, new THREE.Vector3(0, 1, 0));
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, new THREE.Vector3(0, 1, 0), ahead));
  };
  const srcFace = facing(worldP(srcBone.get('LeftUpLeg')!), worldP(srcBone.get('RightUpLeg')!));
  const heroFace = facing(worldP(heroBone.get('LeftUpLeg')!), worldP(heroBone.get('RightUpLeg')!));
  // A_T lines the two T-poses up; the recording is then turned so that, where the clip starts, the actor faces the
  // way the hero faces (he may have turned since his T-pose: in 115_06 he has turned 90° by the first frame).
  const AT = heroFace.clone().multiply(srcFace.clone().invert());
  const Ainv = AT.clone().invert();
  // Heights of the hips above the feet, for the travel: read in the T-poses. (Read after going to where the clip
  // starts, a clip that starts in a squat took the squat for standing, and its actor rose 1.5 m into the air.)
  const footY = (bones: Map<string, THREE.Object3D>) => Math.min(worldP(bones.get('LeftFoot')!).y, worldP(bones.get('RightFoot')!).y);
  const srcHips = srcBone.get('Hips')!;
  const hHips = heroBone.get('Hips')!;
  const srcHipsRest = worldP(srcHips);
  const heroHipsRest = worldP(hHips);
  const scale = (heroHipsRest.y - footY(heroBone)) / Math.max(1e-6, srcHipsRest.y - footY(srcBone));
  const hipsParentInv = hHips.parent!.matrixWorld.clone().invert();
  // (Backwards, the clip starts where the recording's part ends.)
  pose(opts.reverse ? Math.min(src.duration, first + (opts.to ?? src.duration)) : first + (opts.from ?? 0));
  const srcStart = facing(worldP(srcBone.get('LeftUpLeg')!), worldP(srcBone.get('RightUpLeg')!));
  const A = AT.clone().multiply(srcStart.multiply(srcFace.clone().invert()).invert());

  const from = first + (opts.from ?? 0);
  const to = Math.min(src.duration, first + (opts.to ?? src.duration));
  const step = 1 / (opts.fps ?? 30);
  const times: number[] = [];
  const speed = opts.speed ?? 1;
  for (let t = from; t <= to + 1e-6; t += step * speed) times.push((t - from) / speed);

  const qValues = new Map(pairs.map((p) => [p.hero, [] as number[]]));
  const pValues: number[] = [];
  const at = (t: number) => (opts.reverse ? to - t * speed : from + t * speed);
  const startHips = (() => {
    pose(at(0));
    return worldP(srcHips);
  })();
  const _q = new THREE.Quaternion();
  const _pw = new THREE.Quaternion();
  const heroWorld = new Map<THREE.Bone, THREE.Quaternion>();
  for (const t of times) {
    pose(at(t));
    heroWorld.clear();
    for (const p of pairs) {
      // hero(t) = A · src(t) · src(T)⁻¹ · A_T⁻¹ · hero(T)
      const w = A.clone().multiply(worldQ(p.src)).multiply(srcRest.get(p.src)!.clone().invert()).multiply(Ainv).multiply(heroRest.get(p.hero)!);
      heroWorld.set(p.hero, w);
    }
    for (const p of pairs) {
      // Local = (parent's world)⁻¹ · world, the parent's world as this clip has it (or as it stands, for what the clip does not move).
      // (Every driven joint's parent is driven too, but for the hips, whose parent is the armature.)
      const parent = p.hero.parent;
      const pw = parent && heroWorld.has(parent as THREE.Bone) ? _pw.copy(heroWorld.get(parent as THREE.Bone)!) : parent ? parent.getWorldQuaternion(_pw) : _pw.identity();
      _q.copy(pw).invert().multiply(heroWorld.get(p.hero)!);
      qValues.get(p.hero)!.push(_q.x, _q.y, _q.z, _q.w);
    }
    // The hips: the recorded travel from where it started, turned and scaled.
    const d = worldP(srcHips).sub(opts.travel ? srcHipsRest : startHips).applyQuaternion(A).multiplyScalar(scale);
    if (!opts.travel) d.y += (startHips.y - srcHipsRest.y) * scale; // height is kept: a crouch is in it
    const world = heroHipsRest.clone().add(d);
    world.applyMatrix4(hipsParentInv);
    pValues.push(world.x, world.y, world.z);
  }

  const tracks: THREE.KeyframeTrack[] = [];
  for (const p of pairs) tracks.push(new THREE.QuaternionKeyframeTrack(`${p.hero.name}.quaternion`, times, qValues.get(p.hero)!));
  tracks.push(new THREE.VectorKeyframeTrack(`${hHips.name}.position`, times, pValues));
  return new THREE.AnimationClip(opts.name, times[times.length - 1], tracks);
}

export interface ClipSample {
  t: number;
  /** Heights above the feet, in metres, of the lower hand, each hand and the hips. */
  hand: number;
  left: THREE.Vector3;
  right: THREE.Vector3;
  hips: THREE.Vector3;
  /** How far the further hand is out from the hips, across the ground. */
  reach: number;
}

/** Pose `hero` (a fresh, unmoved model) by `clip` every `step` seconds and read where the hands and hips are. */
export function sampleClip(clip: THREE.AnimationClip, hero: THREE.Object3D, step = 0.25): ClipSample[] {
  // (Put back as it was afterwards: the model is the bind pose the next conversion starts from.)
  const kept: Array<[THREE.Object3D, THREE.Vector3, THREE.Quaternion]> = [];
  hero.traverse((o) => kept.push([o, o.position.clone(), o.quaternion.clone()]));
  const mixer = new THREE.AnimationMixer(hero);
  mixer.clipAction(clip).play();
  const bones: Record<string, THREE.Object3D> = {};
  hero.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones[short(o.name)] = o;
  });
  const p = (n: string) => bones[n].getWorldPosition(new THREE.Vector3());
  const out: ClipSample[] = [];
  for (let t = 0; t <= clip.duration + 1e-6; t += step) {
    mixer.setTime(t);
    hero.updateMatrixWorld(true);
    const feet = Math.min(p('LeftFoot').y, p('RightFoot').y) - 0.08;
    const left = p('LeftHand').setY(p('LeftHand').y - feet);
    const right = p('RightHand').setY(p('RightHand').y - feet);
    const hips = p('Hips').setY(p('Hips').y - feet);
    const flat = (v: THREE.Vector3) => Math.hypot(v.x - hips.x, v.z - hips.z);
    out.push({ t, hand: Math.min(left.y, right.y), left, right, hips, reach: Math.max(flat(left), flat(right)) });
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(hero);
  for (const [o, p, q] of kept) {
    o.position.copy(p);
    o.quaternion.copy(q);
  }
  hero.updateMatrixWorld(true);
  return out;
}
