/**
 * The hero's moves baked in the pose lab (moveBook.ts, poseLab.ts `bake`), as clips the game plays: every bone's
 * turn in every frame, judged by the lab's rules before it was kept. See docs/hero-moves.md.
 *
 * The files are in public/assets/hero/moves, with index.json saying how each came out of the rules.
 */
import * as THREE from 'three';
import { fetchAsset } from './assets';

export interface BakedMove {
  name: string;
  fps: number;
  duration: number;
  loop: boolean;
  /** Metres a second the ground goes by under him, for a stride (0 for anything else). */
  speed: number;
  /** The bones' names, in the order their turns are kept in each frame. */
  bones: string[];
  /** Each frame: the hips' place (x, y, z), then each bone's turn (x, y, z, w). */
  frames: number[][];
}

/** Moves the game plays in place of the clips in the hero's file, by the name the game knows them by. */
export const GAME_MOVES: Record<string, string> = { walk: 'walk', run: 'run', stand: 'idle' };

/** Through the game's own asset fetch, so that the checks wait for it as for any model (repeatable.ts). */
export async function loadBakedMove(file: string): Promise<BakedMove | null> {
  const bytes = await fetchAsset(`hero/moves/${file.replace(/ /g, '_')}.json`);
  if (!bytes) return null;
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as BakedMove;
  } catch {
    return null;
  }
}

/**
 * A baked move as a clip for these bones. A loop is closed by its first frame at its end, so that it goes round
 * with no hitch. Bones the move names that the skeleton has not are left out.
 */
export function bakedClip(move: BakedMove, name: string, has: (bone: string) => boolean): THREE.AnimationClip {
  const count = move.frames.length;
  const keys = move.loop ? count + 1 : count;
  const times = new Float32Array(keys);
  for (let i = 0; i < keys; i++) times[i] = i / move.fps;
  const row = (i: number) => move.frames[i % count];
  const tracks: THREE.KeyframeTrack[] = [];
  const hips = move.bones.find((b) => /Hips$/.test(b));
  if (hips && has(hips)) {
    const values = new Float32Array(keys * 3);
    for (let i = 0; i < keys; i++) values.set(row(i).slice(0, 3), i * 3);
    tracks.push(new THREE.VectorKeyframeTrack(`${hips}.position`, times, values));
  }
  move.bones.forEach((bone, k) => {
    if (!has(bone)) return;
    const values = new Float32Array(keys * 4);
    for (let i = 0; i < keys; i++) values.set(row(i).slice(3 + k * 4, 7 + k * 4), i * 4);
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values));
  });
  return new THREE.AnimationClip(name, move.loop ? count / move.fps : (count - 1) / move.fps, tracks);
}
