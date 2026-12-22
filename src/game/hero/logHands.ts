/**
 * Each hand on its own end of a log, for the baked lift and set-down (docs/baked-uses.md, "Each hand to its own end").
 *
 * The lift was made with one log lying just so. A log that lies higher, a little askew, or is some centimetres longer or
 * shorter than that one had both hands moved by one amount, which mends where it lies and not how long it is or which way
 * it points: the palms stood 3.0 to 3.8 cm off its ends by the game's measure, on a limit of 4, and a log 4 cm shorter
 * was refused at 5.2 with him exactly on his spot. Here each palm is sent to its own end: where the move has it round the
 * log, and out along the log to where its skin just presses on the end.
 */
import * as THREE from 'three';
import type { BakedMove } from './bakedMoves';

export type Side = 'left' | 'right';
export interface HandPair {
  left: THREE.Vector3;
  right: THREE.Vector3;
}

/**
 * How far out from an end face the middle of the hand is (as `palmGaps` in game.ts measures it) when his skin is on it,
 * pressed in a little under a centimetre: at 3.0 the skin is 1.5 cm in the wood, at 4.4 it only touches
 * (scripts/runs/log-hands.js).
 */
export const PALM_OUT = 0.034;

const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _up = new THREE.Vector3();
const _near = new THREE.Vector3();
const _face = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Where a baked move has the middle of each palm at a share of it, from his feet (left, up, ahead). Read by putting his
 * own bones in that frame for a moment and back; asked for once a move.
 */
export function palmsInMove(move: BakedMove, share: number, root: THREE.Object3D, bone: (name: string) => THREE.Object3D | null): HandPair | null {
  const hands = { left: bone('LeftHand'), right: bone('RightHand') };
  const knuckles = { left: bone('LeftHandMiddle1'), right: bone('RightHandMiddle1') };
  if (!hands.left || !hands.right || !knuckles.left || !knuckles.right) return null;
  const bones = move.bones.map((name) => bone(name.replace(/^mixamorig:?/, '')));
  const kept = bones.map((b) => b && { p: b.position.clone(), q: b.quaternion.clone() });
  const row = move.frames[Math.round(THREE.MathUtils.clamp(share, 0, 1) * (move.frames.length - 1))];
  bones.forEach((b, k) => {
    if (!b) return;
    if (/Hips$/.test(move.bones[k])) b.position.fromArray(row, 0);
    b.quaternion.fromArray(row, 3 + k * 4);
  });
  root.updateMatrixWorld(true);
  _m.copy(root.matrixWorld).invert();
  const palm = (side: Side) => hands[side]!.getWorldPosition(new THREE.Vector3()).lerp(knuckles[side]!.getWorldPosition(_v), 0.6).applyMatrix4(_m);
  const out = { left: palm('left'), right: palm('right') };
  bones.forEach((b, k) => {
    if (!b) return;
    b.position.copy(kept[k]!.p);
    b.quaternion.copy(kept[k]!.q);
  });
  root.updateMatrixWorld(true);
  return out;
}

/** A long thing's ends along its own x, and the middle of its end faces, in its own frame. */
export interface Ends {
  lo: number;
  hi: number;
  radius: number;
  cy: number;
  cz: number;
}

/**
 * Where the middle of each palm belongs, in the world, on this log as it lies. `palms` and `log`: the palms, and the
 * log's middle, as the move has them (from his feet), for whereabouts round the end each hand is. `yaw`: his.
 * (It was how far to move each hand from where the *move* has it, but the breath and his footing move him a little from
 * the move: the hands came down 0.8 cm to one side by which way he faced, and one log in three was refused at 4.2.)
 */
export function placesOn(object: THREE.Object3D, ends: Ends, palms: HandPair, log: THREE.Vector3, yaw: number, out: HandPair): HandPair {
  object.updateWorldMatrix(true, false);
  // The log's own directions as he stands to it: along it to his left, up, and across it, away from him.
  _axis.set(1, 0, 0).transformDirection(object.matrixWorld);
  const flip = _axis.x * Math.cos(yaw) - _axis.z * Math.sin(yaw) < 0 ? -1 : 1;
  _axis.multiplyScalar(flip);
  _up.copy(UP).addScaledVector(_axis, -_axis.y).normalize();
  _near.crossVectors(_axis, _up);
  for (const side of ['left', 'right'] as const) {
    const made = palms[side];
    const end = (side === 'left' ? 1 : -1) * flip;
    _face.set(end > 0 ? ends.hi : ends.lo, ends.cy, ends.cz).applyMatrix4(object.matrixWorld);
    // Round the end face as the move has it, no further out than the face goes.
    let [up, across] = [made.y - log.y, made.z - log.z];
    const round = Math.hypot(up, across);
    const most = ends.radius * 0.85;
    if (round > most) [up, across] = [(up * most) / round, (across * most) / round];
    out[side].copy(_face).addScaledVector(_axis, side === 'left' ? PALM_OUT : -PALM_OUT).addScaledVector(_up, up).addScaledVector(_near, across);
  }
  return out;
}

/** The part of a shift that is along the log (or, `rest`, all but that part), scaled: `out` may be `shift`. */
export function shareOf(shift: THREE.Vector3, yaw: number, along: number, rest: number, out: THREE.Vector3): THREE.Vector3 {
  _axis.set(Math.cos(yaw), 0, -Math.sin(yaw));
  const a = shift.dot(_axis);
  return out.copy(shift).multiplyScalar(rest).addScaledVector(_axis, a * (along - rest));
}
