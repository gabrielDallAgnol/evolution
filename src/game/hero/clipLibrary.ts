/**
 * The tryout of recorded motion for the hero's uses (docs/animation-pipeline.md): `?clips` in the address.
 *
 * Each use is made of parts of CMU recordings, converted onto the hero as the game loads (clipRetarget.ts) and
 * added to the animator under the name the game already asks for (`lift`, `put_down`, `eat`, `drink`: see ACTIONS
 * in heroBehaviour.ts), so the game plays them in place of the movement it computes. Parts are joined with a
 * short cross-fade; a part can give only the arms, chest and head, the legs keeping where the part before left them.
 *
 * Where the hand takes is found from the motion itself (the lowest the hands go in the part named for it), and so is
 * how far out the hand is then, which says where to stand. Nothing is tuned by hand but which seconds to take.
 *
 * The recordings are read from evolution-3d/cmu (not shipped): this is for trying, while the game is developed.
 */
import * as THREE from 'three';
import { retargetBvh, retargetFbx, sampleClip } from './clipRetarget';

export const CLIPS_WANTED = typeof location !== 'undefined' && new URLSearchParams(location.search).has('clips');
/** `?clips&uthana`: the uses Uthana made (text to motion on the hero's own rig, docs/animation-pipeline.md) in place of the Mixamo ones. */
const UTHANA = typeof location !== 'undefined' && new URLSearchParams(location.search).has('uthana');

interface Part {
  /** CMU recording, `subject_trial`; or, with `mx`, a Mixamo download in evolution-3d/mixamo/try. */
  cmu?: string;
  /** A Mixamo download's name in evolution-3d/mixamo/try (made on the hero's own rig: see docs/animation-pipeline.md). */
  mx?: string;
  from: number;
  to: number;
  /** Only the arms, chest and head of this part; the legs hold as the part before left them. */
  upper?: boolean;
  /** The hand takes in this part, at its lowest (or, in a `reach`, where the right hand is furthest from where it began). */
  contact?: boolean;
  /** Played this much faster than recorded. */
  speed?: number;
  /** Played backwards. */
  reverse?: boolean;
  /** Then held still where it ends, for this many seconds (as long as the hands take over the use). */
  hold?: number;
}

interface UseClip {
  name: string;
  parts: Part[];
  /**
   * The hand at work is moved by the use's key poses (EAT, DRINK in interaction.ts), not by the recording: the
   * recording gives the body. Joining an arm movement from another recording (a sandwich, a glass of water) made
   * the hand do what that recording did: a hand pressed to the face at the water, where it should be cupped.
   */
  handsByKeys?: boolean;
  /**
   * The recording moves the hand until it takes the thing, and the use's key poses from then on: the reach is the
   * actor's, the bringing to the mouth is the hero's own (no recording here eats).
   */
  keysAfterContact?: boolean;
  /**
   * One hand reaches out and takes (fruit off a bush): it takes where the right hand is furthest from where it was
   * when the part began. (The lowest hand, as for a lift, was the left one hanging at his side: the moment of taking
   * a fruit at eye level was then wherever that hand happened to swing lowest.)
   */
  reach?: boolean;
  /** Seconds each join cross-fades over. */
  blend?: number;
  /**
   * The arms hold as Mixamo's "Box Idle" does (something carried at the chest): from the start of part `in` on,
   * eased into; or from the clip's start until part `out`, eased out of.
   */
  carry?: { in?: number; out?: number };
}

/**
 * Uthana text-to-motion takes (model 3.0, 10 s, made on the uploaded hero), saved as evolution-3d/mixamo/try/ut_*.fbx.
 * The recording does the whole use, hands included: they cup and come to the mouth, so no key poses take over.
 */
const UTHANA_USES: Record<string, UseClip> = {
  // "A person standing kneels down on one knee at the edge of a stream, leans forward, cups both hands together low
  // near the ground to scoop water, brings the cupped hands up to the mouth and drinks, does it a second time, then
  // stands back up calmly." The first scoop is at its lowest about 2.5 s in; the part split there names it.
  drink: { name: 'drink', parts: [{ mx: new URLSearchParams(location.search).get('take') ?? 'ut_drink2', from: 0, to: 9.97, contact: true }] },
};

/** Which recordings make each use. (The survey and the films that chose them: scripts/motion/.) */
export const USE_CLIPS: UseClip[] = [
  // Mixamo "Lifting Object" (a heavy object with both hands). The actor squats, takes it, heaves it half up, holds,
  // sets it down again and stands up with nothing: he never stands with it. So the lift is his squat and take, and
  // then his own standing up from the end of the recording, the arms going meanwhile to how Mixamo's "Box Idle"
  // holds a box at the chest. (Before, the lift ended in the half squat, held for 1.4 s. With his heave to the half
  // squat kept between the two, he came half up, went down again and then stood: the standing up starts at the bottom.)
  {
    name: 'lift',
    parts: [{ mx: 'lift_heavy', from: 0.6, to: 1.7, contact: true }, { mx: 'lift_heavy', from: 7.9, to: 9.4 }],
    blend: 0.35,
    carry: { in: 1 },
  },
  // Putting it down: his first going down (the arms still holding as Box Idle does), then his lowering it from the
  // half squat to the ground, letting go, and standing up. (Before, it began in the half squat, and folded him double.)
  {
    name: 'put_down',
    parts: [{ mx: 'lift_heavy', from: 0.6, to: 1.3 }, { mx: 'lift_heavy', from: 6.9, to: 9.5, contact: true }],
    blend: 0.35,
    carry: { out: 1 },
  },
  // The lift from one knee, for the fitter (clipFit.ts, docs/clip-workshop.md): Mixamo "Kneeling Down" and "Standing"
  // up from it, half as fast again. Measured on the hero, the kneel crushes 428 skin triangles where the squat of
  // "Lifting Object" crushes 611 (the limit is 550), with nothing inside the body and the shoulders 15 cm behind the toes.
  {
    name: 'lift_kneel',
    parts: [{ mx: 'kneel_down', from: 0, to: 2.3, contact: true, speed: 1.5 }, { mx: 'kneel_up', from: 0, to: 2.5, speed: 1.5 }],
    blend: 0.35,
    carry: { in: 1 },
  },
  // Mixamo "Pick Fruit" at eye level, for fruit at the chest and above; standing on while the berry goes to the mouth.
  { name: 'eat_high', parts: [{ mx: 'pick_fruit_eye', from: 0.2, to: 1.8, contact: true, hold: 1.6 }], keysAfterContact: true, reach: true },
  // Mixamo "Pick Fruit" from the ground, for fruit low on the bush: down, pick, and up again.
  { name: 'eat_low', parts: [{ mx: 'pick_fruit_ground', from: 0.8, to: 2.4, contact: true }, { mx: 'pick_fruit_ground', from: 5.6, to: 6.8, hold: 1.2 }], blend: 0.35, keysAfterContact: true, reach: true },
  // Mixamo "Kneeling Down", "Kneeling" (one knee) and "Standing" up from it, for the body; the hands go by DRINK.
  {
    name: 'drink',
    parts: [
      { mx: 'kneel_down', from: 0, to: 2.3, contact: true },
      { mx: 'kneel_idle', from: 0.3, to: 3.3, hold: 3.2 },
      { mx: 'kneel_up', from: 0, to: 2.5 },
    ],
    blend: 0.35,
    handsByKeys: true,
  },
].map((use) => (UTHANA && UTHANA_USES[use.name]) || use);

export interface UseClipInfo {
  /** When the hand takes, 0..1 of the clip. */
  contact: number;
  /** How far out from the hips the hand is then, across the ground, in metres. */
  reach: number;
  /** How high above the feet it is then. */
  height: number;
  /** How long the clip is, in seconds. */
  seconds: number;
  /** How much the thing is carried at the chest (1) or is in the hands at the ground (0), `t` seconds in. */
  carried?: (t: number) => number;
}

export const useClipInfo = new Map<string, UseClipInfo>();
/** The uses whose working hand is moved by key poses (`handsByKeys`). */
export const handsByKeys = new Set(USE_CLIPS.filter((u) => u.handsByKeys).map((u) => u.name));
/** The uses whose hand is the recording's until it takes, and the key poses' after (`keysAfterContact`). */
export const keysAfterContact = new Set(USE_CLIPS.filter((u) => u.keysAfterContact).map((u) => u.name));

const UPPER = /(Spine|Neck|Head|Shoulder|Arm|Hand)/;
const ARMS = /(Shoulder|Arm|ForeArm|Hand)$/;

/** The clip, then its last pose held still for `seconds`. */
function withHold(clip: THREE.AnimationClip, seconds: number): THREE.AnimationClip {
  if (seconds <= 0) return clip;
  const end = clip.duration + seconds;
  const tracks = clip.tracks.map((t) => {
    const size = t.getValueSize();
    const last = Array.from(t.values.slice(t.values.length - size));
    const Track = t.constructor as new (name: string, times: number[], values: number[]) => THREE.KeyframeTrack;
    return new Track(t.name, [...Array.from(t.times), end], [...Array.from(t.values), ...last]);
  });
  return new THREE.AnimationClip(clip.name, end, tracks);
}

/** From `at` seconds on, over `over`, the clip's arm tracks go to the first pose of `stand`'s. */
function easeArmsTo(clip: THREE.AnimationClip, stand: THREE.AnimationClip, at: number, over: number): void {
  const _a = new THREE.Quaternion();
  const _b = new THREE.Quaternion();
  for (const t of clip.tracks) {
    if (!ARMS.test(t.name.split('.')[0]) || !t.name.endsWith('.quaternion')) continue;
    const st = stand.tracks.find((x) => x.name === t.name);
    if (!st) continue;
    _b.fromArray(Array.from(st.values.slice(0, 4)));
    for (let i = 0; i < t.times.length; i++) {
      const k = THREE.MathUtils.smoothstep(t.times[i], at, at + over);
      if (k <= 0) continue;
      _a.fromArray(Array.from(t.values.slice(i * 4, i * 4 + 4)));
      if (_a.dot(_b) < 0) _a.set(-_a.x, -_a.y, -_a.z, -_a.w);
      _a.slerp(_b, k);
      t.values.set([_a.x, _a.y, _a.z, _a.w], i * 4);
    }
  }
}

/** The clip's arm tracks go to the first pose of `pose`'s, by `weight(t)` of the way (0: as recorded; 1: the pose). */
function armsToward(clip: THREE.AnimationClip, pose: THREE.AnimationClip, weight: (t: number) => number): void {
  const _a = new THREE.Quaternion();
  const _b = new THREE.Quaternion();
  for (const t of clip.tracks) {
    if (!ARMS.test(t.name.split('.')[0]) || !t.name.endsWith('.quaternion')) continue;
    const st = pose.tracks.find((x) => x.name === t.name);
    if (!st) continue;
    _b.fromArray(Array.from(st.values.slice(0, 4)));
    for (let i = 0; i < t.times.length; i++) {
      const k = weight(t.times[i]);
      if (k <= 0) continue;
      _a.fromArray(Array.from(t.values.slice(i * 4, i * 4 + 4)));
      if (_a.dot(_b) < 0) _a.set(-_a.x, -_a.y, -_a.z, -_a.w);
      _a.slerp(_b, k);
      t.values.set([_a.x, _a.y, _a.z, _a.w], i * 4);
    }
  }
}

/** Join clips end to start, cross-fading over `blend` seconds; `upper` parts take only the upper body's tracks. */
function join(clips: Array<{ clip: THREE.AnimationClip; upper: boolean }>, blend: number, name: string, fps = 30): { clip: THREE.AnimationClip; starts: number[] } {
  const starts: number[] = [];
  let at = 0;
  for (const [i, c] of clips.entries()) {
    starts.push(i === 0 ? 0 : at - blend);
    at = starts[i] + c.clip.duration;
  }
  const duration = at;
  const names = [...new Set(clips.flatMap((c) => c.clip.tracks.map((t) => t.name)))];
  const times: number[] = [];
  for (let t = 0; t <= duration + 1e-6; t += 1 / fps) times.push(t);
  const tracks: THREE.KeyframeTrack[] = [];
  const _a = new THREE.Quaternion();
  const _b = new THREE.Quaternion();
  for (const trackName of names) {
    const isQ = trackName.endsWith('.quaternion');
    const size = isQ ? 4 : 3;
    const upperTrack = UPPER.test(trackName.split('.')[0]);
    // The value of this track in part i at clip time t, or that of the nearest part before that has it.
    const valueIn = (i: number, t: number): number[] | null => {
      for (let k = i; k >= 0; k--) {
        const c = clips[k];
        if (c.upper && !upperTrack) continue;
        const track = c.clip.tracks.find((x) => x.name === trackName);
        if (!track) continue;
        const local = k === i ? t - starts[k] : c.clip.duration;
        return Array.from((track as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant().evaluate(THREE.MathUtils.clamp(local, 0, c.clip.duration)));
      }
      return null;
    };
    const values: number[] = [];
    for (const t of times) {
      let i = 0;
      while (i + 1 < clips.length && t >= starts[i + 1]) i++;
      const now = valueIn(i, t)!;
      // Fading in from the part before over its first `blend` seconds.
      const into = i > 0 ? THREE.MathUtils.smoothstep(t - starts[i], 0, blend) : 1;
      if (into < 1) {
        const before = valueIn(i - 1, Math.min(t, starts[i - 1] + clips[i - 1].clip.duration))!;
        if (isQ) {
          _a.fromArray(before);
          _b.fromArray(now);
          if (_a.dot(_b) < 0) _b.set(-_b.x, -_b.y, -_b.z, -_b.w);
          _a.slerp(_b, into);
          values.push(_a.x, _a.y, _a.z, _a.w);
        } else values.push(...before.map((v, k) => v + (now[k] - v) * into));
      } else values.push(...now);
    }
    tracks.push(isQ ? new THREE.QuaternionKeyframeTrack(trackName, times, values) : new THREE.VectorKeyframeTrack(trackName, times, values));
    void size;
  }
  return { clip: new THREE.AnimationClip(name, duration, tracks), starts };
}

/**
 * Convert and join every use's parts, and give them to the animator. `fresh` is the hero's model as loaded, in its
 * bind pose, unmoved by anything.
 */
export async function loadUseClips(fresh: THREE.Object3D, add: (clip: THREE.AnimationClip) => void, stand: THREE.AnimationClip | null = null): Promise<string[]> {
  const texts = new Map<string, string>();
  const read = async (id: string) => {
    if (!texts.has(id)) texts.set(id, await (await fetch(`/evolution-3d/cmu/data/${id.split('_')[0].padStart(3, '0')}/${id}.bvh`)).text());
    return texts.get(id)!;
  };
  const files = new Map<string, ArrayBuffer>();
  const readMx = async (id: string) => {
    if (!files.has(id)) files.set(id, await (await fetch(`/evolution-3d/mixamo/try/${id}.fbx`)).arrayBuffer());
    return files.get(id)!;
  };
  const made: string[] = [];
  for (const use of USE_CLIPS) {
    const parts: Array<{ clip: THREE.AnimationClip; upper: boolean; part: Part }> = [];
    for (const part of use.parts) parts.push({ clip: withHold(
          part.mx
            ? retargetFbx(await readMx(part.mx), fresh, { name: `${use.name}:${part.mx}`, from: part.from, to: part.to, speed: part.speed, reverse: part.reverse })
            : retargetBvh(await read(part.cmu!), fresh, { name: `${use.name}:${part.cmu}`, from: part.from, to: part.to, speed: part.speed, reverse: part.reverse }),
          part.hold ?? 0,
        ), upper: !!part.upper, part });
    const { clip, starts } = parts.length > 1 ? join(parts, use.blend ?? 0.4, use.name) : { clip: parts[0].clip, starts: [0] };
    clip.name = use.name;
    // With the hand moved by key poses, the arms are the standing pose's, not the recording's: the actor's arms did
    // what his own thing asked (holding out what he had picked up), which the hero's free arm then did too.
    if (use.handsByKeys && stand) {
      clip.tracks = clip.tracks.filter((t) => !ARMS.test(t.name.split('.')[0]));
      for (const t of stand.tracks) {
        if (!ARMS.test(t.name.split('.')[0]) || !t.name.endsWith('.quaternion')) continue;
        const first = Array.from(t.values.slice(0, 4));
        clip.tracks.push(new THREE.QuaternionKeyframeTrack(t.name, [0, clip.duration], [...first, ...first]));
      }
    }
    let carried: ((t: number) => number) | undefined;
    if (use.carry) {
      const hold = retargetFbx(await readMx('carry_idle'), fresh, { name: 'carry', from: 0, to: 0.2 });
      const { smoothstep } = THREE.MathUtils;
      const { in: into, out } = use.carry;
      carried = into !== undefined ? (t) => smoothstep(t, starts[into] + 0.3, starts[into] + 1.2) : (t) => 1 - smoothstep(t, starts[out!] - 0.1, starts[out!] + 0.45);
      armsToward(clip, hold, carried);
    }
    // Where the hand takes: the lowest the hands go in the part named for it.
    const k = parts.findIndex((p) => p.part.contact);
    const samples = sampleClip(clip, fresh, 1 / 30).filter((s) => k < 0 || (s.t >= starts[k] && s.t <= starts[k] + parts[k].clip.duration));
    const lowest = samples.reduce((a, b) => (b.hand < a.hand ? b : a), samples[0]);
    const flat = (s: (typeof samples)[number]) => Math.hypot(s.right.x - s.hips.x, s.right.z - s.hips.z);
    const furthest = samples.reduce((a, b) => (b.right.distanceTo(samples[0].right) > a.right.distanceTo(samples[0].right) ? b : a), samples[0]);
    const low = use.reach ? { t: furthest.t, reach: flat(furthest), hand: furthest.right.y } : lowest;
    // After it is taken, a use whose hand goes by key poses has the standing pose's arms, eased into just after the
    // taking: later, the key poses brought the hand back to where the actor's arm still pointed, straight ahead.
    if (use.keysAfterContact && stand) easeArmsTo(clip, stand, low.t + 0.15, 0.5);
    useClipInfo.set(use.name, { contact: low.t / clip.duration, reach: low.reach, height: low.hand, seconds: clip.duration, carried });
    add(clip);
    made.push(`${use.name} ${clip.duration.toFixed(1)} s, takes at ${(low.t / clip.duration).toFixed(2)}, hand ${low.reach.toFixed(2)} m out and ${low.hand.toFixed(2)} m up`);
  }
  return made;
}
