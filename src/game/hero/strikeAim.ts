import * as THREE from 'three';
import type { BakedMove } from './bakedMoves';
import { CUT_EDGE } from './chop';
import type { Equipment } from './equipment';
import type { HeroAnimator, ReachSpec } from './heroAnimator';

/**
 * A recorded strike made to land where it must (docs/strike-aim.md).
 *
 * His strikes are recordings (bakedMoves.ts GAME_MOVES, attack1..3): each swings the axe through one path, whatever is
 * in front of him. Given a point and the surface it is on, this bends the recording, only around its blow, so that the
 * middle of the axe's cutting edge arrives on the point with the edge turned into the surface.
 *
 * How: the recording's own path of the axe is worked out from the move's frames (the bones from the hips to the right
 * hand, then the axe as the hand holds it), with nothing the game lays over it. At the blow the axe is wanted with its
 * edge (the tool's +X) against the surface's normal and its handle as near the recording's as that allows (the one
 * freedom left: turning about the normal). The difference between that and the recording's axe at the blow is laid
 * over the recording by a share that rises to all of it at the blow and falls away after: the timing stays the
 * recording's. The game gives the result to the animator as a reach of the right hand, which bends the arm for it and
 * lets the shoulder and trunk go after it.
 */
export interface StrikeTarget {
  /** Where the middle of the edge is to land, in the world. */
  point: THREE.Vector3;
  /** The surface's normal there, out of the thing (toward where the blow comes from). */
  normal: THREE.Vector3;
  /**
   * He may go right down for it, onto a knee: for work (something to be cut that will not hit back). Left out, he
   * keeps a fighting stance: on his feet, knees bent, the trunk and the arm going down for a low point instead.
   */
  kneel?: boolean;
}

/** The most a slash kept as recorded is moved toward its target (metres). */
const GENTLE = 0.3;
/** Seconds before the blow that the bending begins, and after it that it is held and then gone. */
const BEND = { before: 0.24, hold: 0.07, after: 0.32 };

export class StrikeAim {
  private moves = new Map<string, BakedMove>();
  private chain: THREE.Bone[] = [];
  /** The axe at the blow as it is wanted, and as the recording has it, for the strike now on. */
  private wanted = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
  private made = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
  private offset = new THREE.Quaternion();
  /** Where he stands this frame (the game's place for him, which the animator has not yet been given). */
  private stands = new THREE.Vector3();
  private out = { at: new THREE.Vector3(), turn: new THREE.Quaternion(), grip: new THREE.Quaternion(), gripAt: new THREE.Vector3() };
  /** What it did last, for a check to read: the share of the bend, and how far the blow was moved and turned. */
  readonly last = { share: 0, movedCm: 0, turnedDeg: 0, at: new THREE.Vector3(), turn: new THREE.Quaternion(), recordedAt: new THREE.Vector3(), recordedTurn: new THREE.Quaternion() };

  /** The axe as a strike's recording alone has it at a share of the strike, for a check to set beside the axe as played. */
  probe(clip: string, time01: number): boolean {
    const move = this.moves.get(clip);
    this.stands.copy(this.animator.rootPosition);
    return !!move && this.recorded(move, THREE.MathUtils.clamp(time01, 0, 0.9999) * move.duration, this.last.recordedAt, this.last.recordedTurn);
  }

  constructor(
    private equipment: Equipment,
    private animator: HeroAnimator
  ) {}

  /** A strike's recording, by the clip's name in the game (attack1..3). */
  setMove(clip: string, move: BakedMove): void {
    this.moves.set(clip, move);
  }

  has(clip: string): boolean {
    return this.moves.has(clip);
  }

  /**
   * Where he should stand, facing `yaw`, for a strike's recording to bring its edge over a point at its blow with
   * nothing across or ahead left to bend: the place from which the recording's own edge at the blow is straight above
   * or below the point. (Its height and its turn are what the bend is for.) `stands` and `yawNow` are where he is and
   * how he faces now. Null with no recording, axe or bones.
   */
  perfectStand(clip: string, contact01: number, point: THREE.Vector3, yaw: number, stands: THREE.Vector3, yawNow: number): THREE.Vector2 | null {
    const move = this.moves.get(clip);
    if (!move) return null;
    this.stands.copy(stands);
    if (!this.recorded(move, contact01 * move.duration, _v2, _q3)) return null;
    this.equipment.heldObject()!.getWorldScale(_s);
    // The edge from where he stands, as he faces now; then as he will face.
    const off = _v2.add(_x.copy(CUT_EDGE).multiply(_s).applyQuaternion(_q3)).sub(stands).applyAxisAngle(_UP, yaw - yawNow);
    return new THREE.Vector2(point.x - off.x, point.z - off.z);
  }

  /**
   * When in a stretch of a strike's recording (shares of it) its edge is furthest ahead of him, the way he faces: the
   * moment a blade swept across his front would meet what stands before him. For a recording whose marked blow is
   * the end of its swing (a sword's slash ends over the shoulder or out to the side, long past what it cut). Null with
   * no recording, axe or bones.
   */
  furthestAhead(clip: string, from01: number, to01: number, stands: THREE.Vector3, yawNow: number): number | null {
    const move = this.moves.get(clip);
    if (!move) return null;
    this.stands.copy(stands);
    let best: number | null = null;
    let most = -Infinity;
    for (let i = 0; i <= 24; i++) {
      const at = from01 + ((to01 - from01) * i) / 24;
      if (!this.recorded(move, at * move.duration, _v2, _q3)) return null;
      this.equipment.heldObject()!.getWorldScale(_s);
      _v2.add(_x.copy(CUT_EDGE).multiply(_s).applyQuaternion(_q3)).sub(stands);
      const ahead = _v2.x * Math.sin(yawNow) + _v2.z * Math.cos(yawNow);
      if (ahead > most) {
        most = ahead;
        best = at;
      }
    }
    return best;
  }

  /** The bones from the hips down to the right hand. */
  private bones(): THREE.Bone[] {
    if (this.chain.length) return this.chain;
    const chain: THREE.Bone[] = [];
    for (let b: THREE.Object3D | null = this.animator.handBone('right'); b && (b as THREE.Bone).isBone; b = b.parent) chain.unshift(b as THREE.Bone);
    return (this.chain = chain);
  }

  /**
   * The axe in the world at a time of a recording, as the recording alone has it: the right hand from the move's
   * frames under the body's root as it stands now, and the axe as the hand holds it now. False with no axe or bones.
   */
  private recorded(move: BakedMove, seconds: number, at: THREE.Vector3, turn: THREE.Quaternion): boolean {
    const held = this.equipment.heldObject();
    const chain = this.bones();
    const hand = chain[chain.length - 1];
    if (!held || !hand || !chain[0].parent) return false;
    const f = THREE.MathUtils.clamp(seconds * move.fps, 0, move.frames.length - 1.0001);
    const i = Math.floor(f);
    const u = f - i;
    const a = move.frames[i];
    const b = move.frames[i + 1] ?? a;
    chain[0].parent.updateWorldMatrix(true, false);
    // (The body's root is where the animator last put it, a frame ago: moved on to where he stands now, or the whole
    // path is 3 cm behind him while the game steps him into the strike.)
    _m.makeTranslation(this.stands.x - this.animator.rootPosition.x, this.stands.y - this.animator.rootPosition.y, this.stands.z - this.animator.rootPosition.z).multiply(chain[0].parent.matrixWorld);
    for (const bone of chain) {
      const k = move.bones.indexOf(bone.name);
      if (k < 0) _q.copy(bone.quaternion);
      else {
        _q.fromArray(a, 3 + k * 4);
        _q2.fromArray(b, 3 + k * 4);
        _q.slerp(_q2, u);
      }
      if (bone === chain[0]) _v.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
      else _v.copy(bone.position);
      _m.multiply(_m2.compose(_v, _q, bone.scale));
    }
    // The axe as the hand holds it: the same in every pose.
    hand.updateWorldMatrix(true, false);
    held.updateWorldMatrix(true, false);
    _m.multiply(_m2.copy(hand.matrixWorld).invert()).multiply(held.matrixWorld);
    _m.decompose(at, turn, _s);
    return true;
  }

  /** Where the axe is wanted at the blow for a target, from the recording's own axe there. */
  private plan(move: BakedMove, contact: number, target: StrikeTarget, gentle: boolean): boolean {
    const { made, wanted } = this;
    if (!this.recorded(move, contact, made.at, made.turn)) return false;
    if (gentle) {
      // A slash, kept as it is: the blade's turn is the recording's, and its edge is only brought toward the point, by
      // GENTLE at the most. (Made to land edge first, as an axe into wood, a slash across his front was bent 75 to
      // 93 cm and turned 95 degrees, and no longer looked like the recording at all.)
      this.equipment.heldObject()!.getWorldScale(_s);
      const edge = _y2.copy(CUT_EDGE).multiply(_s).applyQuaternion(made.turn).add(made.at);
      const by = _v.copy(target.point).sub(edge);
      if (by.length() > GENTLE) by.setLength(GENTLE);
      wanted.turn.copy(made.turn);
      wanted.at.copy(made.at).add(by);
      this.offset.identity();
      this.last.movedCm = by.length() * 100;
      this.last.turnedDeg = 0;
      return true;
    }
    // The edge against the normal. The handle then lies in the surface, and which way in it is the one freedom left:
    // it points to the target from where his forearm comes from (a place below and outside his right shoulder, where
    // the elbow hangs), as a hammer's does. (First it was the recording's own handle laid into the surface: a strike
    // swept across his front has its handle nearly along the normal of a surface facing him, so what was left of it
    // pointed anywhere, and put the hand on the far side of the target with the wrist 60 to 80 degrees short.)
    const edge = _x.copy(target.normal).normalize().negate();
    const chain = this.bones();
    const from = chain[chain.length - 3].getWorldPosition(_y2);
    from.y -= 0.3;
    const handle = _y.copy(target.point).sub(from);
    handle.addScaledVector(edge, -handle.dot(edge));
    if (handle.lengthSq() < 1e-4) handle.set(0, 1, 0).applyQuaternion(made.turn).addScaledVector(edge, -_y.dot(edge));
    handle.normalize();
    wanted.turn.setFromRotationMatrix(_m2.makeBasis(edge, handle, _z.crossVectors(edge, handle)));
    // (The axe's own size in the world: the hand it is in may be scaled.)
    this.equipment.heldObject()!.getWorldScale(_s);
    wanted.at.copy(target.point).sub(_v.copy(CUT_EDGE).multiply(_s).applyQuaternion(wanted.turn));
    this.offset.copy(wanted.turn).multiply(_q.copy(made.turn).invert());
    this.last.movedCm = wanted.at.distanceTo(made.at) * 100;
    this.last.turnedDeg = THREE.MathUtils.radToDeg(2 * Math.acos(Math.min(1, Math.abs(this.offset.w))));
    return true;
  }

  /**
   * The reach that bends this frame of a recorded strike onto its target. `time01` is the game's share of the strike
   * and `contact01` the share at which its blow lands (the clip is played over the whole of it). Planned once, when a
   * strike (or a new target) begins: the target is where the thing was then.
   */
  update(clip: string, time01: number, contact01: number, target: StrikeTarget | null, stands: THREE.Vector3, gentle = false): ReachSpec[] {
    const move = this.moves.get(clip);
    this.stands.copy(stands);
    this.last.share = 0;
    if (!move || !target) return [];
    const contact = contact01 * move.duration;
    const seconds = THREE.MathUtils.clamp(time01, 0, 0.9999) * move.duration;
    // (Planned again each frame: the game steps him into a strike, and the recording's axe goes with him.)
    if (!this.plan(move, contact, target, gentle)) return [];
    // Up to the blow, the recording with a rising share of the difference laid over it: at the blow, all of it. From
    // the blow the axe is in the thing: it stays as it landed for a moment while the body goes on, and is then let
    // back onto the recording's path. (Left to sweep on through at the recording's speed, 12 cm a frame, the edge was
    // on its point only between two frames: 3 cm short in one and 10 cm past in the next.)
    const rising = THREE.MathUtils.smootherstep(seconds, contact - BEND.before, contact);
    const release = THREE.MathUtils.smootherstep(seconds, contact + BEND.hold, contact + BEND.after);
    const share = seconds < contact ? rising : 1 - release;
    this.last.share = share;
    if (share <= 0.001) return [];
    const { out, made, wanted } = this;
    if (!this.recorded(move, seconds, out.at, out.turn)) return [];
    if (seconds < contact) {
      out.at.addScaledVector(_v.copy(wanted.at).sub(made.at), share);
      out.turn.premultiply(_q.identity().slerp(this.offset, share));
    } else {
      out.at.lerpVectors(wanted.at, out.at, release);
      out.turn.copy(_q.copy(wanted.turn).slerp(out.turn, release));
    }
    this.last.at.copy(out.at);
    this.last.turn.copy(out.turn);
    // The hand's turn for the axe to lie so, and the place in the hand that the axe's own origin is at.
    const hand = this.animator.handBone('right')!;
    const held = this.equipment.heldObject()!;
    held.getWorldQuaternion(_q);
    hand.getWorldQuaternion(_q2);
    out.grip.copy(_q.invert()).multiply(_q2).premultiply(out.turn);
    // What must land is the middle of the edge, not the hand's hold on the handle: where the wrist cannot give all of
    // the turn, a hold put exactly leaves the edge, a forearm's length out, 6 or 7 cm off its point.
    held.getWorldScale(_s);
    out.at.add(_v.copy(CUT_EDGE).multiply(_s).applyQuaternion(out.turn));
    hand.worldToLocal(held.localToWorld(out.gripAt.copy(CUT_EDGE)));
    // (All of the reach once a quarter of the bend is on: the place it is sent to already has the share in it.)
    return [{ hand: 'right', target: out.at, weight: Math.min(1, share * 4), grip: out.grip, at: out.gripAt, exact: true }];
  }
}

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _y2 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q3 = new THREE.Quaternion();
const _UP = new THREE.Vector3(0, 1, 0);
const _z = new THREE.Vector3();
