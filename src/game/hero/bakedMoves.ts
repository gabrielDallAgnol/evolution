/**
 * The hero's moves baked in the pose lab (moveBook.ts, poseLab.ts `bake`), as clips the game plays: every bone's
 * turn in every frame, judged by the lab's rules before it was kept. See docs/hero-moves.md.
 *
 * The files are in public/assets/hero/moves, with index.json saying how each came out of the rules. A body of other
 * proportions has its own, baked on it, in moves/<body>/ (`?body=hero_base`); a move it has none of is the old body's.
 */
import * as THREE from 'three';
import { fetchAsset } from '../assets';
import { BASE_BODY } from './bodySkeleton';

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
  /** Where each thing is in each frame (x, y, z, then its turn), in his own frame; an empty row when it is not out. */
  props?: Record<string, number[][]>;
  /** How far his eyes are shut in each frame, 0 open to 1 shut (a written act: docs/acts.md); he blinks as ever besides. */
  eyes?: number[];
  /** Set as it is loaded: baked on the body now worn (moves/<body>/), so its hips need no fitting (bodySkeleton.ts fitClip). */
  ownBody?: boolean;
}

/** Moves the game plays in place of the clips in the hero's file, by the name the game knows them by. */
export const GAME_MOVES: Record<string, string> = {
  walk: 'walk',
  run: 'run',
  // (His idle stood up straighter, scripts/motion/upright-idle.mjs: the owner's choice of 20 December 2026 over the idle as
  // baked, which stood with the knees and elbows bent and the head forward. `?stand=idle` gives the old one back.)
  stand: 'idle upright',
  // (Mixed into his standing near an angry animal: bearing.ts.)
  ready: 'axe ready',
  lift: 'pick up the log',
  put_down: 'put the log down',
  lift_slime: 'pick up the slime',
  put_slime: 'put the slime down',
  // Fighting: Mixamo's axe pack and roll on his own body (docs/animation-library.md), each trimmed so that it is as long as
  // the clip it replaces (the first hero's, hero_master.glb) and its blow lands where the game lands it (CONTACT, 42% in),
  // and in place (the game moves him): scripts/runs/library-moves.json, bake-library.js.
  attack1: 'combat strike 1',
  attack2: 'combat strike 2',
  attack3: 'combat strike 3',
  roll: 'combat roll',
  hit: 'combat hit',
  // (A blow from the side: which one plays is chosen as the blow lands, game.ts `takeBlow`.)
  hit_left: 'hit from the left',
  hit_right: 'hit from the right',
  block: 'combat block',
};

/**
 * A use the game plays as a baked move, and how it is begun: **he is put where and how the move was made, then the
 * move plays as made**, held at its moment of contact until the game has judged his hands there. This is the one rule
 * for every baked use (docs/baked-uses.md). He walks to his spot (all the way, giving up only when he makes no
 * headway), is eased onto it exactly and turned as the move has him, and only then does the move go on.
 *
 * - `clip`: the move's name in the game (GAME_MOVES).
 * - `prop`: the thing as the move has it (its `props` row), from which his spot is read: how far ahead of his feet and
 *   to his side the thing is at the moment of contact.
 * - `facing`: `square` for a long thing taken across his front (a log: either side of it will do, the nearer with
 *   room); `face` for a thing he turns to face.
 */
export interface BakedUse {
  /** The game's action it is (what E does to such a thing). */
  action: string;
  clip: string;
  prop: string;
  facing: 'square' | 'face';
  /** The move that undoes it (putting it down), played where he stands, and the held last pose for carrying. */
  back?: string;
}
/** The baked uses. A new one is a line here, a move baked in the pose lab, and its check (npm run check:uses). */
export const BAKED_USES: BakedUse[] = [
  // (`back`: its last pose is kept as 'lift:held', the arms he carries the log with while his legs walk or run. Without it
  // the walk's and run's arms swung under hands held on the log: the elbows went 10 to 17 cm about at each step.)
  { action: 'lift', clip: 'lift', prop: 'log', facing: 'square', back: 'put_down' },
  // A young slime only: the move was made for one 33 cm across (a grown one is 54).
  { action: 'lift', clip: 'lift_slime', prop: 'slime', facing: 'face', back: 'put_slime' },
];

/** Where he stands for a baked use, read from the move: the thing's middle at contact, ahead of his feet and aside (to his left). */
export interface UseSpot {
  ahead: number;
  aside: number;
  /** The share of the move at which he takes hold (or lets go). */
  contact: number;
}
export function useSpot(move: BakedMove, prop: string): UseSpot | null {
  const contact = logContact(move, prop);
  const rows = move.props?.[prop];
  if (contact === null || !rows?.length) return null;
  const row = rows[Math.round(contact * (rows.length - 1))];
  if (!row?.length) return null;
  return { ahead: row[2], aside: row[0], contact };
}

/**
 * When in a baked lift or set-down the log leaves the ground or comes to rest on it, as a share of the move: the
 * game's moment of contact (it is taken, or let go of).
 */
export function logContact(move: BakedMove, prop = 'log'): number | null {
  const rows = move.props?.[prop];
  if (!rows?.length || !rows[0].length) return null;
  const ground = Math.min(...rows.filter((r) => r.length).map((r) => r[1]));
  const off = (r: number[]) => r.length > 0 && r[1] > ground + 0.004;
  const lifting = !off(rows[0]);
  const at = lifting ? rows.findIndex(off) : rows.findIndex((r) => !off(r));
  return at < 0 ? null : at / (rows.length - 1);
}

/**
 * Parts of longer moves the game plays: seconds from and to. `still`: the hips kept over his feet's place, and the way
 * they went given back (`path`) for the game to move his body by, so that a wall stops him and he gets up where he fell.
 *
 * Knocked down, he falls and gets up by two recordings (docs/hero-moves.md, "Knocked down and getting up"): the fall from
 * its blow to flat on his back, and the rise from the moment he starts to curl up to when he has his feet. The rest of
 * them (4.97 and 8.37 s whole) is standing, lying and standing.
 */
export const MOVE_CUTS: Record<string, { move: string; from: number; to: number; still?: boolean }> = {
  knockdown: { move: 'knocked out onto his back', from: 1.1, to: 2.7, still: true },
  get_up: { move: 'get up from his back', from: 4.3, to: 5.9, still: true },
};

/** A part of a move (MOVE_CUTS), and where its hips went over the ground from their first place: [to his left, ahead] by frame. */
export function cutMove(move: BakedMove, cut: { from: number; to: number; still?: boolean }): { move: BakedMove; path: Array<[number, number]> } {
  const frames = move.frames.slice(Math.round(cut.from * move.fps), Math.round(cut.to * move.fps) + 1).map((row) => [...row]);
  const [x, z] = [frames[0][0], frames[0][2]];
  const path = frames.map((row): [number, number] => [row[0] - x, row[2] - z]);
  if (cut.still) for (const row of frames) row[0] = row[2] = 0;
  return { move: { ...move, frames, loop: false, duration: (frames.length - 1) / move.fps }, path };
}

/** Through the game's own asset fetch, so that the checks wait for it as for any model (repeatable.ts). */
export async function loadBakedMove(file: string): Promise<BakedMove | null> {
  const name = file.replace(/ /g, '_');
  const bytes = await fetchAsset(`hero/moves/${BASE_BODY}/${name}.json`);
  if (!bytes) return null;
  try {
    return { ...(JSON.parse(new TextDecoder().decode(bytes)) as BakedMove), ownBody: true };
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

/** A move's last pose held for as long as is wanted, as a clip: to stay sitting, or holding the slime, until asked to stop. */
export function bakedHold(move: BakedMove, name: string, has: (bone: string) => boolean, seconds = 3600): THREE.AnimationClip {
  const last = move.frames[move.frames.length - 1];
  return bakedClip({ ...move, loop: false, fps: 1 / seconds, frames: [last, last] }, name, has);
}

/**
 * The moves that can be tried in the game where he stands, by key (docs/hero-moves.md): a key plays its move; a
 * move with `back` stays in its last pose, and the same key again plays `back` to come out of it.
 */
export const TRY_KEYS: Record<string, { move: string; back?: string }> = {
  Digit6: { move: 'eat a berry' },
  Digit7: { move: 'eat a low berry' },
  Digit8: { move: 'eat a high berry' },
  Digit9: { move: 'draw the axe', back: 'put the axe back' },
  // The floor sit: kneeling, sat back on the heels, upright (Mixamo's kneel bent by the warp: scripts/runs/warp-seiza.js,
  // docs/sitting.md). It was the pose lab's sit on the floor, knees up (kept, as 'sit on the floor').
  Digit0: { move: 'sit on his heels', back: 'stand up from his heels' },
  // Knocked out onto his back, and B again to get up (Mixamo, the library: docs/animation-library.md): the faint in a
  // fight, and the waking in the cave.
  KeyB: { move: 'knocked out onto his back', back: 'get up from his back' },
  // From Mixamo's chair sit and stand, bent onto the stool's seat (43 cm): back up to a stool and press G, G again to
  // stand (scripts/runs/warp-stool.js, docs/mixamo-keys.md).
  KeyG: { move: 'sit on the stool', back: 'stand up from the stool' },
  KeyY: { move: 'pick up the slime', back: 'put the slime down' },
  KeyU: { move: 'feed the rabbit' },
  KeyI: { move: 'stretch' },
  KeyO: { move: 'look at his hand' },
};
