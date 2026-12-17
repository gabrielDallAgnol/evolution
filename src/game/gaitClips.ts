/**
 * The walk and run from real people (CMU recordings, docs/animation-pipeline.md), as loops for the hero: `?gait`.
 *
 * `?gait` takes the default recordings; `?gait=16_15@2,16_35@1` names them (walk, run), each with the second
 * to look for its stride from. A recording is converted onto the hero's skeleton as it stands (after a body of
 * other proportions has moved its joints, bodySkeleton.ts), so the stride is that body's: the hips' travel is
 * scaled by its hip height. From it one stride is cut, where the pose at its end is closest to the pose at its
 * start; the travel is taken out (the game moves him) and what is left of the difference is spread over the
 * stride, so it loops. It is started where the left foot is furthest ahead, a quarter of the way in, where the
 * game's own clips put the left foot down (heroAnimator.ts sounds a step there).
 *
 * The ground speed at which the planted foot stands still is the stride's travel over its time: that is
 * `GAIT_SPEED`, which the animator uses in place of CLIP_SPEED for these clips.
 */
import * as THREE from 'three';
import { createGlbLoader } from '../engine3d/glbLoader';
import type { ImportedGlbCharacter } from '../engine3d/glbLoader';
import { BASE_BODY, refitSkeleton } from './bodySkeleton';
import { retargetBvh } from './clipRetarget';
import { fetchAsset } from './assets';

const PARAM = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('gait') : null;
export const GAIT_WANTED = PARAM !== null;

/**
 * m/s at which the planted foot of each loop stands still, by clip name, measured on the body now worn: the loops made
 * here, and moves baked on this body (bakedMoves.ts). The animator does not stretch these for longer legs.
 */
export const GAIT_SPEED: Record<string, number> = {};

/**
 * Whether the walk and run are the body's own, made in Mixamo on it (loadBodyClips): then they take the place of the
 * baked walk and run, and are played as made, arms and lean included (heroBehaviour.ts, locomotionFor).
 */
export const BODY_GAIT = { own: false };

/** Recording, the second to search from, and the shortest and longest a stride may be, in seconds. */
// (The run was 16_35, a jog: its stride never closed (gap 5.1, against 1.2 to 2 for others), and closing it by force
// kept the left foot within 19 cm of the ground while the right rose 36: a limp. 09_01 closes at 1.2 and lifts both feet
// as the actor did, 46 and 39 cm.)
const DEFAULTS = { walk: '16_15@1', run: '09_01@0.3' };
/** A stride whose end is further than this from its start (sum of joint angles, radians) does not loop: said in the console. */
const GAP_LIMIT = 3;
const PERIOD = { walk: [0.85, 1.4], run: [0.55, 0.95] } as const;

const short = (n: string) => n.replace(/^mixamorig:?/, '');
const LEGS = ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot', 'Spine', 'LeftArm', 'RightArm'];

export interface GaitMade {
  name: string;
  source: string;
  seconds: number;
  speed: number;
  /** How far the pose at the stride's end was from its start before it was closed (sum of joint angles, radians). */
  gap: number;
}

/** Make the loops and give them to the animator under the names it walks and runs by. */
export async function loadGait(buffer: ArrayBuffer, add: (clip: THREE.AnimationClip) => void): Promise<GaitMade[]> {
  const fresh = await createGlbLoader().parseAsync(buffer.slice(0), '');
  const hero = fresh.scene;
  await refitSkeleton({ root: hero, clips: [] } as unknown as ImportedGlbCharacter);
  hero.updateMatrixWorld(true);
  const picked = (PARAM ?? '').split(',').filter(Boolean);
  const made: GaitMade[] = [];
  for (const [i, name] of (['walk', 'run'] as const).entries()) {
    const spec = picked[i] ?? DEFAULTS[name];
    const [id, at] = spec.split('@');
    const from = Number(at ?? 0);
    const text = await (await fetch(`/evolution-3d/cmu/data/${id.split('_')[0].padStart(3, '0')}/${id}.bvh`)).text();
    const raw = retargetBvh(text, hero, { name, from, to: from + 2 * PERIOD[name][1] + 0.4, fps: 60 });
    const loop = makeLoop(raw, hero, PERIOD[name]);
    loop.clip.name = name;
    GAIT_SPEED[name] = loop.speed;
    add(loop.clip);
    made.push({ name, source: spec, seconds: loop.clip.duration, speed: loop.speed, gap: loop.gap });
    if (!(loop.gap <= GAP_LIMIT)) console.warn(`gait: the ${name} from ${spec} does not close into a loop (gap ${loop.gap.toFixed(2)}, limit ${GAP_LIMIT}): the cut will distort it; pick another recording or second`);
  }
  return made;
}

/**
 * A walk and run made for this body in Mixamo (tools/blender/body_clips.py writes public/assets/hero/clips/<body>.glb),
 * cut into loops the same way as the recordings above and given to the animator in place of the hero's own.
 * Null: the body has no such file, nothing changed.
 */
export async function loadBodyClips(buffer: ArrayBuffer, add: (clip: THREE.AnimationClip) => void, stand: THREE.AnimationClip | null = null, body = BASE_BODY): Promise<GaitMade[] | null> {
  if (body === 'none') return null;
  const file = await fetchAsset(`hero/clips/${body}.glb`);
  if (!file) return null;
  const clips = (await createGlbLoader().parseAsync(file, '')).animations;
  const fresh = await createGlbLoader().parseAsync(buffer.slice(0), '');
  const hero = fresh.scene;
  await refitSkeleton({ root: hero, clips: [] } as unknown as ImportedGlbCharacter, body);
  hero.updateMatrixWorld(true);
  const made: GaitMade[] = [];
  // For scripts and the console: the speeds the loops stand still at.
  (globalThis as unknown as Record<string, unknown>).__GAIT__ = GAIT_SPEED;
  for (const name of ['walk', 'run'] as const) {
    const source = clips.find((c) => c.name === name);
    if (!source) continue;
    // Mixamo's clips loop exactly: the walk is two strides (2.8 s), the run one (0.7 s). A stride is cut at exactly that
    // length. (Searched for, as in a recording, the run came out a frame short, 0.683 s: the hands skipped where the loop
    // joined, 4.5 cm in a frame against a usual 1.1, and the animation check found the right hand jumping 6.7 cm.)
    const even = resample(source, 60);
    const stride = even.duration / MIXAMO_STRIDES[name];
    const loop = makeLoop(even, hero, [stride, stride]);
    loop.clip.name = name;
    if (stand) shouldersAsStanding(loop.clip, stand);
    GAIT_SPEED[name] = SPEED_SET[name] ?? SPEED_FOUND[body]?.[name] ?? loop.speed;
    add(loop.clip);
    made.push({ name, source: `${body}.glb`, seconds: loop.clip.duration, speed: loop.speed, gap: loop.gap });
    BODY_GAIT.own = true;
    if (!(loop.gap <= GAP_LIMIT)) console.warn(`body clips: the ${name} of ${body}.glb does not close into a loop (gap ${loop.gap.toFixed(2)})`);
  }
  return made;
}
/**
 * The collarbones of a body fitted to a drawing slope down (29 degrees on hero_base), and Mixamo animates from there:
 * its walk holds them at 34 degrees down and its run at 31, where the standing pose has them at 14. So each time he set
 * off his shoulders dropped. Each collarbone's turn is kept as the clip moves it, but about where the standing pose
 * holds it: q' = stand · mean⁻¹ · q.
 */
function shouldersAsStanding(clip: THREE.AnimationClip, stand: THREE.AnimationClip): void {
  for (const track of clip.tracks) {
    const bone = track.name.split('.')[0];
    if (!/Shoulder$/.test(short(bone)) || !track.name.endsWith('.quaternion')) continue;
    const from = stand.tracks.find((t) => t.name === track.name);
    if (!from) continue;
    const v = track.values;
    const q = new THREE.Quaternion();
    const first = new THREE.Quaternion().fromArray(v, 0);
    const sum = new THREE.Vector4();
    for (let i = 0; i < v.length; i += 4) {
      q.fromArray(v, i);
      const sign = q.dot(first) < 0 ? -1 : 1;
      sum.x += sign * q.x; sum.y += sign * q.y; sum.z += sign * q.z; sum.w += sign * q.w;
    }
    const mean = new THREE.Quaternion(sum.x, sum.y, sum.z, sum.w).normalize();
    const fix = new THREE.Quaternion().fromArray(from.values, 0).multiply(mean.invert());
    for (let i = 0; i < v.length; i += 4) q.fromArray(v, i).premultiply(fix).toArray(v, i);
  }
}

/**
 * `?gaitspeed=walk:0.9,run:3.5` sets the speed at which a body's own walk or run stands its planted foot still, in place
 * of the one measured from the clip: for finding the right one with the movement check, a row of speeds at a time
 * (`npm run play -- "?body=hero_base&gaitspeed=run:3.5" check=moves`, and see docs/character-checks.md).
 */
const SPEED_SET: Record<string, number> = Object.fromEntries(
  (typeof location !== 'undefined' ? (new URLSearchParams(location.search).get('gaitspeed') ?? '') : '')
    .split(',')
    .filter(Boolean)
    .map((p) => p.split(':'))
    .map(([k, v]) => [k, Number(v)]),
);

/**
 * Speeds found with the movement check (`?gaitspeed=` and check=moves, 18 December 2026), where they beat the one
 * measured from the clip. hero_base's Mixamo run, usual slide in cm (limit 4) at running / walk, run, walk / about turn:
 * measured 3.94 m/s: 6.4 / 4.4 / 6.2; 3.5: 9.6 / 8.6 / 8.9; 4.1: 3.7 / 6.5 / 2.2; 4.3: 2.2 / 2.9 / 2.3; 4.45: 2.1 / 3.8 /
 * 6.2; 4.7: 5 / 6.2 / 5.6. (An in-place clip's speed is read from its planted foot creeping back, and the game's own
 * foot placing changes the foot after: docs/character-checks.md.) Its walk, measured at 0.88, slid 3.5; at 0.8, 4.9.
 */
const SPEED_FOUND: Record<string, Record<string, number>> = { hero_base: { run: 4.3 } };

/** How many strides each of Mixamo's looping clips holds. */
const MIXAMO_STRIDES = { walk: 2, run: 1 } as const;

/**
 * Every bone's turn, and the hips' place, on one even row of times (the exporter leaves out keys it can, and
 * makeLoop reads frame k of every track). Other bones' places are left out: the body's own joints hold them.
 */
function resample(clip: THREE.AnimationClip, fps: number): THREE.AnimationClip {
  // From its first key to its last: exported clips begin a frame in (at 1/30 s), and counted from nought a loop of 0.7 s
  // read as 0.733 and began with a frame made up before its first.
  const start = Math.min(...clip.tracks.map((t) => t.times[0]));
  const end = Math.max(...clip.tracks.map((t) => t.times[t.times.length - 1]));
  const n = Math.round((end - start) * fps) + 1;
  const times = Array.from({ length: n }, (_, k) => Math.min(end - start, k / fps));
  const tracks: THREE.KeyframeTrack[] = [];
  const keep = clip.tracks.filter((t) => t.name.endsWith('.quaternion') || (t.name.endsWith('.position') && short(t.name.split('.')[0]) === 'Hips'));
  // The hips' place first: makeLoop takes the first place it finds for the hips.
  keep.sort((a, b) => Number(b.name.endsWith('.position')) - Number(a.name.endsWith('.position')));
  for (const t of keep) {
    const size = t.getValueSize();
    const at = (t as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant();
    const values: number[] = [];
    for (const time of times) values.push(...Array.from(at.evaluate(start + time) as ArrayLike<number>));
    const Track = size === 4 ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
    tracks.push(new Track(t.name, times, values.slice(0, n * size)));
  }
  return new THREE.AnimationClip(clip.name, end - start, tracks);
}

export function makeLoop(clip: THREE.AnimationClip, hero: THREE.Object3D, period: readonly [number, number]) {
  const tracks = clip.tracks;
  const times = tracks[0].times;
  const n = times.length;
  const dt = times[1] - times[0];
  const quat = tracks.filter((t) => t.name.endsWith('.quaternion'));
  const hipsPos = tracks.find((t) => t.name.endsWith('.position'))!;
  const weigh = quat.map((t) => (LEGS.includes(short(t.name.split('.')[0])) ? 1 : 0.3));
  const _a = new THREE.Quaternion();
  const _b = new THREE.Quaternion();
  const angle = (t: THREE.KeyframeTrack, i: number, j: number) => {
    _a.fromArray(t.values, i * 4);
    _b.fromArray(t.values, j * 4);
    return 2 * Math.acos(Math.min(1, Math.abs(_a.dot(_b))));
  };
  const gapOf = (i: number, j: number) => {
    let s = 0;
    // The pose, and where it is going (a frame on).
    for (let k = 0; k < quat.length; k++) s += weigh[k] * (angle(quat[k], i, j) + 0.5 * angle(quat[k], Math.min(n - 1, i + 3), Math.min(n - 1, j + 3)));
    const y = (k: number) => hipsPos.values[k * 3 + 1];
    return s + 4 * Math.abs(y(i) - y(j));
  };
  // The stride whose end is most like its start.
  let best = { i: 0, j: 1, gap: Infinity };
  const lo = Math.round(period[0] / dt);
  const hi = Math.round(period[1] / dt);
  // A clip that already loops (Mixamo's) is given its stride exactly: from its first frame, one stride on.
  if (period[0] === period[1] && lo <= n - 1) best = { i: 0, j: lo, gap: gapOf(0, lo) };
  else
    for (let i = 0; i < Math.min(n - lo - 4, Math.round(0.5 / dt)); i++)
      for (let j = i + lo; j <= Math.min(n - 4, i + hi); j++) {
        const g = gapOf(i, j);
        if (g < best.gap) best = { i, j, gap: g };
      }
  const { i: i0, j: j0 } = best;
  const frames = j0 - i0;
  const seconds = frames * dt;

  // The travel, in the hips' parent's space and in the world, to take out.
  const parent = hero.getObjectByName(hipsPos.name.split('.')[0])!.parent!;
  const toWorld = parent.matrixWorld;
  const p = (k: number) => new THREE.Vector3().fromArray(hipsPos.values, k * 3);
  const travelWorld = p(j0).applyMatrix4(toWorld).sub(p(i0).applyMatrix4(toWorld));
  const travelSpeed = Math.hypot(travelWorld.x, travelWorld.z) / seconds;

  // Where the left foot is furthest ahead of the hips: there the loop is a quarter in.
  const mixer = new THREE.AnimationMixer(hero);
  const action = mixer.clipAction(clip);
  action.play();
  const foot = hero.getObjectByName('mixamorigLeftFoot') ?? hero.getObjectByName('mixamorig:LeftFoot');
  const hips = hero.getObjectByName(hipsPos.name.split('.')[0])!;
  // A clip made in place (Mixamo's run) has no travel: it goes the way the hero faces.
  const inPlace = Math.hypot(travelWorld.x, travelWorld.z) < 0.05;
  const ahead = inPlace ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(travelWorld.x, 0, travelWorld.z).normalize();
  let lead = 0;
  let most = -Infinity;
  // Each foot over the ground (the ankle and the ball, halfway), to find how fast a planted foot creeps: on this
  // body's legs the actor's planted foot need not stand still, and the stride's travel alone then misjudged the
  // speed (walks of other actors slid 3 to 15 cm).
  const ends = (['Left', 'Right'] as const).map((side) => ['Foot', 'ToeBase'].map((n) => hero.getObjectByName(`mixamorig${side}${n}`)!));
  const track = ends.map(() => [] as THREE.Vector3[]);
  for (let k = 0; k <= frames; k++) {
    mixer.setTime(times[i0 + k]);
    hero.updateMatrixWorld(true);
    ends.forEach(([a, b], s) => track[s].push(a.getWorldPosition(new THREE.Vector3()).add(b.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5)));
    if (k === frames) break;
    const d = foot!.getWorldPosition(new THREE.Vector3()).sub(hips.getWorldPosition(new THREE.Vector3())).dot(ahead);
    if (d > most) {
      most = d;
      lead = k;
    }
  }
  // Planted: the lower foot, within 3 cm of its lowest. Its creep forward over the ground, in m/s.
  let creep = 0;
  let planted = 0;
  for (let k = 0; k < frames; k++) {
    const s = track[0][k].y < track[1][k].y ? 0 : 1;
    const low = Math.min(...track[s].map((v) => v.y));
    if (track[s][k].y > low + 0.03) continue;
    creep += track[s][k + 1].clone().sub(track[s][k]).dot(ahead) / dt;
    planted++;
  }
  // (Taking the creep off the travel was tried: the walk slid more, 8.9 cm against 3.6, and other actors' walks
  // no better. The game's own foot placing changes the planted foot after this; the travel is kept.)
  // In place, the planted foot goes back under the hips as fast as the ground would go by: that is the speed.
  const speed = inPlace && planted > 0 ? Math.max(0.1, -creep / planted) : travelSpeed;
  action.stop();
  mixer.uncacheRoot(hero);
  hero.traverse((o) => {
    // Back to the bind pose for whoever converts next.
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.pose();
  });
  hero.updateMatrixWorld(true);
  const shift = (lead - Math.round(frames / 4) + frames) % frames;

  // Turn the stride to go straight ahead where the hero faces (the actor may have veered a little).
  const facing = new THREE.Vector3(0, 0, 1);
  const yaw = Math.atan2(facing.x, facing.z) - Math.atan2(ahead.x, ahead.z);
  const R = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const P = parent.getWorldQuaternion(new THREE.Quaternion());
  const Rlocal = P.clone().invert().multiply(R).multiply(P);
  const toLocal = toWorld.clone().invert();
  // Where the stride starts, over the ground, and where the hips stand at rest: the loop is put back over the latter.
  const centre = p(i0).applyMatrix4(toWorld);
  const rest = hips.position.clone().applyMatrix4(toWorld);

  const out: THREE.KeyframeTrack[] = [];
  const newTimes = Array.from({ length: frames + 1 }, (_, k) => k * dt);
  const src = (k: number) => i0 + ((k + shift) % frames);
  // How far round the stride each frame is from where the source was cut (for spreading what does not close).
  const cut = (k: number) => ((k + shift) % frames) / frames;
  for (const t of quat) {
    const isHips = short(t.name.split('.')[0]) === 'Hips';
    const v: number[] = [];
    const end = new THREE.Quaternion().fromArray(t.values, j0 * 4);
    const start = new THREE.Quaternion().fromArray(t.values, i0 * 4);
    if (end.dot(start) < 0) end.set(-end.x, -end.y, -end.z, -end.w);
    // start = fix · end: the turn that closes the loop, spread over the stride.
    const fix = start.clone().multiply(end.clone().invert());
    const prev = new THREE.Quaternion();
    for (let k = 0; k <= frames; k++) {
      const q = new THREE.Quaternion().fromArray(t.values, src(k % frames) * 4);
      const part = new THREE.Quaternion().slerp(fix, cut(k % frames));
      q.premultiply(part);
      if (isHips) q.premultiply(Rlocal);
      if (k > 0 && q.dot(prev) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      prev.copy(q);
      v.push(q.x, q.y, q.z, q.w);
    }
    out.push(new THREE.QuaternionKeyframeTrack(t.name, newTimes, v));
  }
  {
    const v: number[] = [];
    const rise = p(j0).applyMatrix4(toWorld).y - p(i0).applyMatrix4(toWorld).y;
    for (let k = 0; k <= frames; k++) {
      const s = src(k % frames);
      // In place: the straight travel out, the sway left; then turned straight ahead about where it started.
      const w = p(s).applyMatrix4(toWorld).sub(travelWorld.clone().setY(rise).multiplyScalar((s - i0) / frames));
      w.sub(centre).applyQuaternion(R);
      w.x += rest.x;
      w.z += rest.z;
      w.y += centre.y;
      w.applyMatrix4(toLocal);
      v.push(w.x, w.y, w.z);
    }
    out.push(new THREE.VectorKeyframeTrack(hipsPos.name, newTimes, v));
  }
  return { clip: new THREE.AnimationClip('loop', seconds, out), speed, gap: best.gap };
}
