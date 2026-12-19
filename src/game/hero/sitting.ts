/**
 * Sitting down where there is something to sit on, at its height; on the floor where there is not (docs/sitting.md).
 *
 * - **Which seat**: `chooseSeat` takes what has been made that can be sat on (`Builds.seats`) and the hero's place, and
 *   gives the nearest within reach, where on it his hips go (along a bench, the nearest place to him) and which way he
 *   faces once sat (away from it, on the side he is on).
 * - **At its height**: the sit and the stand-up are baked at a few seat heights (`SEAT_HEIGHTS`), all bent from the same
 *   recording (Mixamo's chair sit and stand, scripts/runs/warp-stool.js), so they keep the same timing frame for frame.
 *   `blendForHeight` makes the pair for any height between them by blending the two nearest, frame by frame.
 * - **Where he stands to sit**: each baked sit keeps where his hips end, in his own frame (`seat.hips`); `standSpot` puts
 *   his feet so that they end over the seat.
 */
import * as THREE from 'three';
import type { BakedMove } from './bakedMoves';
import type { Seat } from '../home/builds';

/** The seat heights (the top of the seat, in metres) the sit and the stand-up are baked at. */
export const SEAT_HEIGHTS = [0.3, 0.38, 0.46, 0.55] as const;
export const sitMoveName = (height: number) => `sit on a seat of ${Math.round(height * 100)} cm`;
export const standMoveName = (height: number) => `stand up from a seat of ${Math.round(height * 100)} cm`;

/** How far from the hero a seat may be, its edge from his feet, in metres, to be sat on rather than the floor. */
export const SEAT_REACH = 1.4;
/** How far from either end of a seat his hips keep, in metres: he sits on it, not off its end. */
const END_MARGIN = 0.18;

/** A baked sit or stand-up, as baked at a seat height: where his hips are on the seat, in his own frame. */
export interface SeatedMove extends BakedMove {
  seat?: { height: number; hips: [number, number, number] };
}

export interface SeatChoice {
  seat: Seat;
  /** Where his hips go: over the seat, in the world, at the height of its top. */
  hips: THREE.Vector3;
  /** The way he faces once sat (a yaw: 0 faces +z), away from the seat on the side he came from. */
  facing: number;
  /** How far he is from it now, in metres (from his feet to the nearest point of its edge). */
  distance: number;
}

/** The seat to sit on from where he is (x, z), or null: sit on the floor. */
export function chooseSeat(seats: readonly Seat[], x: number, z: number, reach = SEAT_REACH): SeatChoice | null {
  let best: SeatChoice | null = null;
  for (const seat of seats) {
    // Him in the seat's own frame: its length along x, its sides at ±half.z.
    const [c, s] = [Math.cos(seat.yaw), Math.sin(seat.yaw)];
    const [dx, dz] = [x - seat.x, z - seat.z];
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const along = THREE.MathUtils.clamp(lx, -Math.max(0, seat.half.x - END_MARGIN), Math.max(0, seat.half.x - END_MARGIN));
    const side = lz >= 0 ? 1 : -1;
    const edgeX = THREE.MathUtils.clamp(lx, -seat.half.x, seat.half.x);
    const distance = Math.hypot(lx - edgeX, Math.max(0, Math.abs(lz) - seat.half.z));
    if (distance > reach || (best && distance >= best.distance)) continue;
    // Back to world: the point along its length, in the middle of its depth.
    const hips = new THREE.Vector3(seat.x + along * c, seat.height, seat.z - along * s);
    best = { seat, hips, facing: seat.yaw + (side > 0 ? 0 : Math.PI), distance };
  }
  return best;
}

/**
 * Where his feet stand (the move's origin), and which way, for a sit whose hips end at `move.seat.hips` in his own
 * frame, so that they end over `choice.hips`.
 */
export function standSpot(choice: SeatChoice, move: SeatedMove): { x: number; z: number; yaw: number } {
  const [hx, , hz] = move.seat?.hips ?? [0, 0, -0.4];
  const yaw = choice.facing;
  // His own frame to the world, turned by his yaw (x to his left, z ahead).
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return { x: choice.hips.x - (hx * c + hz * s), z: choice.hips.z - (-hx * s + hz * c), yaw };
}

/**
 * A sit or a stand-up for a seat of any height, from those baked at `SEAT_HEIGHTS` (`baked`, by height): the two nearest
 * blended frame by frame (the hips' place in a straight line, each bone's turn along the shortest way). Outside the
 * heights baked, the nearest as it is. They are bent from one recording, so their frames are the same moments.
 */
export function blendForHeight(baked: ReadonlyArray<{ height: number; move: SeatedMove }>, height: number, name: string): SeatedMove | null {
  const all = [...baked].sort((a, b) => a.height - b.height);
  if (!all.length) return null;
  if (height <= all[0].height) return { ...all[0].move, name };
  if (height >= all[all.length - 1].height) return { ...all[all.length - 1].move, name };
  let i = 0;
  while (all[i + 1].height < height) i++;
  const [a, b] = [all[i], all[i + 1]];
  const u = (height - a.height) / (b.height - a.height);
  const count = Math.min(a.move.frames.length, b.move.frames.length);
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const frames: number[][] = [];
  for (let n = 0; n < count; n++) {
    const [fa, fb] = [a.move.frames[n], b.move.frames[n]];
    const f = new Array<number>(fa.length);
    for (let c = 0; c < 3; c++) f[c] = fa[c] + (fb[c] - fa[c]) * u;
    for (let c = 3; c + 3 < fa.length; c += 4) {
      qa.fromArray(fa, c);
      qb.fromArray(fb, c);
      qa.slerp(qb, u).toArray(f, c);
    }
    frames.push(f);
  }
  const [ha, hb] = [a.move.seat?.hips, b.move.seat?.hips];
  const seat = ha && hb ? { height, hips: ha.map((v, k) => v + (hb[k] - v) * u) as [number, number, number] } : undefined;
  return { ...a.move, name, frames, duration: (count - 1) / a.move.fps, seat };
}
