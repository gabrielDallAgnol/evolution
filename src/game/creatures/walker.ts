import * as THREE from 'three';

/**
 * Four legs that walk, for any animal built by tools/blender/_animal.py with three lengths to each
 * leg (boar.ts uses it). The body goes where it is told; this decides which hoof lifts when, where it
 * comes down, and bends the legs to fit.
 *
 * A hoof that is down stays at its spot in the world until its turn to lift. It comes down as far
 * ahead of its resting place as the ground will carry it behind by the time it lifts again, worked
 * out from how that corner of the body is moving, so walking, trotting, curving and turning on the
 * spot are all the same thing. Each gait is only an order and a share of time on the ground.
 */

export interface Gait {
  /** Seconds for all four to have their turn. */
  cycle: number;
  /** The share of that a hoof is down. */
  duty: number;
  /** When each comes down, as a share of the cycle: hind left, front left, hind right, front right. */
  order: [number, number, number, number];
  /** How high a hoof is lifted, in metres. */
  lift: number;
}

export interface Joint {
  bone: THREE.Bone;
  parent: Joint | null;
  /** At rest, in the model's own space. */
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  /** Now: how far it has turned from rest, and where it is. */
  now: THREE.Quaternion;
  where: THREE.Vector3;
}

export interface Leg {
  name: string;
  front: boolean;
  upper: Joint;
  lower: Joint;
  last: Joint;
  /** Where the hoof stands at rest. */
  rest: THREE.Vector3;
  /** Its place in its own turn, 0..1: it came down at 0. */
  phase: number;
  down: boolean;
  /** Where it is down, in the world. */
  x: number;
  z: number;
  /** In the air: how far through, and where it left from, from its resting place in the model's space. */
  swing: number;
  /** Seconds this whole swing takes. */
  takes: number;
  from: THREE.Vector3;
  /** Where it is now from its resting place, across, up and ahead. */
  off: THREE.Vector3;
  /** Held by the act, and not by the walk: where, from its resting place. */
  held: THREE.Vector3 | null;
}

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const { clamp, smoothstep, lerp } = THREE.MathUtils;
/** A hoof lets go when it is this far behind its resting place, and faster than this all four may be off the ground at once. */
const LEFT = 0.26;
const GALLOP = 3.2;
const q = new THREE.Quaternion();
const v = new THREE.Vector3();

export class Walker {
  readonly joints = new Map<string, Joint>();
  readonly legs: Leg[];
  private clock = 0;

  /** `hooves`: where they stand, front and hind, for the left side. */
  constructor(root: THREE.Object3D, hooves: { front: THREE.Vector3; hind: THREE.Vector3 }, private readonly onStep?: (leg: Leg) => void) {
    root.updateMatrixWorld(true);
    const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const m = new THREE.Matrix4();
    const size = new THREE.Vector3();
    root.traverse((o) => {
      if (!(o as THREE.Bone).isBone) return;
      const at = new THREE.Vector3();
      const turn = new THREE.Quaternion();
      m.multiplyMatrices(inverse, o.matrixWorld).decompose(at, turn, size);
      this.joints.set(o.name, { bone: o as THREE.Bone, parent: this.joints.get(o.parent?.name ?? '') ?? null, at, turn, now: new THREE.Quaternion(), where: at.clone() });
    });
    this.legs = (['hind_l', 'front_l', 'hind_r', 'front_r'] as const).map((name) => {
      const [pair, s] = name.split('_');
      const front = pair === 'front';
      const rest = (front ? hooves.front : hooves.hind).clone();
      if (s === 'r') rest.x = -rest.x;
      const [upper, lower, last] = (front ? ['arm', 'fore', 'hoof'] : ['thigh', 'shin', 'foot']).map((n) => this.joint(`${n}_${s}`));
      return { name, front, upper, lower, last, rest, phase: 0, down: true, x: 0, z: 0, swing: 0, takes: 0.12, from: new THREE.Vector3(), off: new THREE.Vector3(), held: null };
    });
  }

  joint(name: string): Joint {
    const one = this.joints.get(name);
    if (!one) throw new Error(`no bone called ${name}`);
    return one;
  }

  /** Stand here, square. */
  stand(body: { x: number; z: number }, yaw: number, scale: number): void {
    for (const leg of this.legs) {
      Object.assign(leg, { down: true, swing: 0, held: null });
      leg.off.set(0, 0, 0);
      this.plant(leg, 0, 0, body, yaw, scale);
    }
  }

  private plant(leg: Leg, across: number, ahead: number, body: { x: number; z: number }, yaw: number, scale: number): void {
    const [sin, cos] = [Math.sin(yaw) * scale, Math.cos(yaw) * scale];
    const [x, z] = [leg.rest.x + across, leg.rest.z + ahead];
    leg.x = body.x + cos * x + sin * z;
    leg.z = body.z - sin * x + cos * z;
    leg.down = true;
  }

  /** One moment of walking. `pace` is the speed ahead and `turning` the turn of the body, in radians a second. */
  step(dt: number, gait: Gait, body: { x: number; z: number }, yaw: number, scale: number, pace: number, turning: number): void {
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const going = Math.max(pace, Math.abs(turning) * 0.33) > 0.06;
    if (going) this.clock = (this.clock + dt / gait.cycle) % 1;
    else this.clock = (gait.duty + 0.02) % 1; // (so that the first to lift does so at once)
    this.legs.forEach((leg, i) => {
      // How this corner of the body goes over the ground, in the model's own space.
      const [vx, vz] = [turning * leg.rest.z, pace / scale - turning * leg.rest.x];
      const half = (gait.cycle * gait.duty) / 2;
      const [across, ahead] = going ? [clamp(vx * half, -0.2, 0.2), clamp(vz * half, -0.34, 0.34)] : [0, 0];
      if (leg.down) {
        const [dx, dz] = [(leg.x - body.x) / scale, (leg.z - body.z) / scale];
        leg.off.set(dx * cos - dz * sin - leg.rest.x, 0, dx * sin + dz * cos - leg.rest.z);
      }
      const its = (this.clock - gait.order[i] + 1) % 1;
      if (leg.held) {
        if (leg.down) {
          leg.down = false;
          leg.from.copy(leg.off);
        }
        leg.off.copy(leg.held);
        leg.from.copy(leg.held);
        leg.swing = 0.4;
        leg.takes = 0.12;
        return;
      }
      if (leg.down) {
        // Its turn; or it has been left as far behind as a leg can reach. (Pulling up from a charge, one was held down
        // behind, the last on the ground, and the trunk went down 5 cm in a frame to it. In a gallop all four may be up.)
        const far = Math.hypot(leg.off.x, leg.off.z);
        const others = this.legs.filter((other) => other !== leg && !other.down).length;
        const due = going ? (its >= gait.duty && its < gait.duty + 0.5 * (1 - gait.duty) && far > 0.02) || ((far > 0.33 || leg.off.z < -LEFT) && others < (pace > GALLOP ? 4 : 3)) : far > 0.02 && others === 0;
        if (!due) return;
        leg.down = false;
        leg.swing = 0;
        // In time for its turn on the ground. (Let go with that turn all but come, it was down again 50 cm on in one frame.)
        leg.takes = !going ? 0.24 : its >= gait.duty ? Math.max(0.1, (1 - its) * gait.cycle) : 0.12;
        leg.from.copy(leg.off);
      }
      // Through the air: up and over to where it will come down.
      leg.swing = Math.min(1, leg.swing + dt / leg.takes);
      const u = leg.swing;
      const k = smoothstep(u, 0, 1);
      leg.off.set(lerp(leg.from.x, across, k), lerp(leg.from.y, 0, k) + gait.lift * Math.sin(Math.PI * Math.pow(u, 0.8)), lerp(leg.from.z, ahead, k));
      if (u >= 0.999) {
        leg.off.y = 0;
        this.plant(leg, leg.off.x, leg.off.z, body, yaw, scale);
        this.onStep?.(leg);
      }
    });
  }

  // ----- The skeleton -----

  /** Turn a joint from how its parent holds it. Positive `pitch` brings the nose down. */
  bend(name: string, pitch: number, yaw = 0, roll = 0, offset?: THREE.Vector3): void {
    const one = this.joint(name);
    one.now.setFromAxisAngle(X, pitch);
    if (yaw) one.now.premultiply(q.setFromAxisAngle(Y, yaw));
    if (roll) one.now.premultiply(q.setFromAxisAngle(Z, roll));
    if (one.parent) {
      one.now.premultiply(one.parent.now);
      one.where.copy(one.at).sub(one.parent.at).applyQuaternion(one.parent.now).add(one.parent.where);
    } else {
      one.where.copy(one.at);
      if (offset) one.where.add(offset);
    }
  }

  /**
   * How far the body stands too high for the hooves that are down, in metres (0 when they all reach). One on its way
   * down counts too, from where it is now, so that the body settles onto it and not all at once when it lands.
   */
  short(): number {
    let most = 0;
    for (const leg of this.legs) {
      if (!leg.down && leg.swing < 0.6) continue; // (before that it is so high that it asks for nothing)
      const { upper, lower, last } = leg;
      v.copy(upper.at).sub(upper.parent!.at).applyQuaternion(upper.parent!.now).add(upper.parent!.where);
      const long = upper.at.distanceTo(lower.at) + lower.at.distanceTo(last.at) - 0.002;
      const top = this.ankle(leg, this.lean(leg), new THREE.Vector3());
      const away = Math.hypot(top.x - v.x - (last.at.x - upper.at.x), top.z - v.z);
      most = Math.max(most, v.y - top.y - Math.sqrt(Math.max(0, long * long - away * away)));
    }
    return most;
  }

  /** How the last length of a leg leans, top forward above 0: over the hoof as the body passes, and folded as it swings. */
  private lean(leg: Leg): number {
    // (Well over the toe before it lifts: held to 0.75, a hoof left behind was out of reach, and pulled the body down 9 cm.)
    const over = clamp(-leg.off.z * 2.6, -0.55, 1.1);
    if (leg.down) return over;
    const fold = Math.sin(Math.PI * Math.min(1, leg.swing * 1.1)) * (leg.front ? 1.15 : 0.6);
    return over * (1 - Math.sin(Math.PI * leg.swing) * 0.6) + fold;
  }

  private ankle(leg: Leg, lean: number, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(leg.last.at).sub(leg.rest).applyAxisAngle(X, lean).add(leg.rest).add(leg.off);
  }

  /** Bend the legs to where the hooves are, and the bones to all of it. `folded` (0..1) lays them under a body that lies down. */
  settle(folded = 0): void {
    const aim = new THREE.Vector3();
    for (const leg of this.legs) {
      const { upper, lower, last } = leg;
      upper.where.copy(upper.at).sub(upper.parent!.at).applyQuaternion(upper.parent!.now).add(upper.parent!.where);
      const lean = lerp(this.lean(leg), leg.front ? 1.45 : -1.15, folded);
      last.now.setFromAxisAngle(X, lean);
      this.ankle(leg, lean, aim);
      if (folded) aim.y = Math.max(aim.y, 0.045);
      const [ay, az] = [lower.at.y - upper.at.y, lower.at.z - upper.at.z];
      const [by, bz] = [last.at.y - lower.at.y, last.at.z - lower.at.z];
      const [la, lb] = [Math.hypot(ay, az), Math.hypot(by, bz)];
      const fold = Math.sign(ay * bz - az * by) || 1;
      // Out to one side the whole leg swings about its top: it is solved upright and then leant.
      const slant = aim.x - upper.where.x - (last.at.x - upper.at.x);
      const drop = Math.max(0.02, upper.where.y - aim.y);
      const aside = Math.atan2(slant, drop);
      const [dy, dz] = [-Math.hypot(drop, slant), aim.z - upper.where.z];
      const d = clamp(Math.hypot(dy, dz), Math.abs(la - lb) + 1e-3, la + lb - 1e-4);
      const way = Math.atan2(dz, dy);
      const first = way - fold * Math.acos(clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1));
      const second = Math.atan2(Math.sin(way) * d - Math.sin(first) * la, Math.cos(way) * d - Math.cos(first) * la);
      upper.now.setFromAxisAngle(X, first - Math.atan2(az, ay)).premultiply(q.setFromAxisAngle(Z, aside));
      lower.now.setFromAxisAngle(X, second - Math.atan2(bz, by)).premultiply(q);
      lower.where.copy(lower.at).sub(upper.at).applyQuaternion(upper.now).add(upper.where);
      last.where.copy(last.at).sub(lower.at).applyQuaternion(lower.now).add(lower.where);
    }
    const mine = new THREE.Quaternion();
    for (const one of this.joints.values()) {
      mine.copy(one.now).multiply(one.turn);
      if (one.parent) one.bone.quaternion.copy(q.copy(one.parent.now).multiply(one.parent.turn).invert()).multiply(mine);
      else {
        one.bone.quaternion.copy(mine);
        one.bone.position.copy(one.where);
      }
    }
  }

  /** Where a hoof really is in the world, read back from its bone. */
  /** A point that rests at `rest` in the model's space, carried by this bone, in the world as drawn. */
  carried(name: string, rest: THREE.Vector3): THREE.Vector3 {
    const j = this.joint(name);
    return j.bone.localToWorld(rest.clone().sub(j.at).applyQuaternion(j.turn.clone().invert()));
  }

  hoofAt(leg: Leg): THREE.Vector3 {
    return leg.last.bone.localToWorld(leg.rest.clone().sub(leg.last.at).applyQuaternion(leg.last.turn.clone().invert()));
  }
}
