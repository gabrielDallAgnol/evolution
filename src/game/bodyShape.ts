import * as THREE from 'three';

/**
 * A contoured shape of the hero's body, used to keep hands, arms, shields and held tools from
 * passing through it. Everything here is in the torso's own space, which follows the spine:
 * up runs from the hips to the neck, left is +X, forward is +Z, and the origin is where the
 * feet would be if the hero stood straight. So the shape stays on the body when the hero
 * leans, crouches or runs bent over.
 *
 * The torso uses a height-contoured oval (wider at the shoulders and tunic skirt/hips,
 * slimmer at the waist) and a sphere for the head.
 */
export const TORSO = { halfWidth: 0.21, halfDepth: 0.155, bottom: 0.42, top: 1.32 };
export const HEAD = { centre: new THREE.Vector3(0, 1.47, 0.01), radius: 0.25 };

/** Half-width and half-depth of the torso cross-section at height `y` (in torso space). */
function torsoRadii(y: number): [number, number] {
  // Slight flare at the tunic hem / hips (y ~ 0.62) and at the shoulders (y ~ 1.15).
  const hipFlare = Math.exp(-Math.pow((y - 0.64) / 0.18, 2)) * 0.035;
  const chestFlare = Math.exp(-Math.pow((y - 1.12) / 0.17, 2)) * 0.03;
  const rx = TORSO.halfWidth + hipFlare + chestFlare;
  const rz = TORSO.halfDepth + hipFlare * 0.8 + chestFlare * 0.55;
  return [rx, rz];
}

/**
 * How clear of the body a point is: below 1 it is inside, 1 is on the surface, 2 is as far
 * out again as the body is thick.
 */
export function clearance(p: THREE.Vector3): number {
  let clear = Infinity;
  if (p.y > TORSO.bottom && p.y < TORSO.top) {
    const [rx, rz] = torsoRadii(p.y);
    clear = Math.hypot(p.x / rx, p.z / rz);
  }
  return Math.min(clear, p.distanceTo(HEAD.centre) / HEAD.radius);
}

const _push = new THREE.Vector3();

/**
 * If `p` (in torso space) lies closer than `margin` body-thicknesses, writes the minimum
 * outward push vector (in torso space) into `out` and returns true. Otherwise sets `out` to
 * zero and returns false.
 */
export function bodyPenetrationPush(
  p: THREE.Vector3,
  side: number,
  margin: number,
  out: THREE.Vector3
): boolean {
  out.set(0, 0, 0);
  let pushed = false;

  if (p.y > TORSO.bottom && p.y < TORSO.top) {
    const [baseRx, baseRz] = torsoRadii(p.y);
    const rx = baseRx * margin;
    const rz = baseRz * margin;
    const inside = Math.hypot(p.x / rx, p.z / rz);
    if (inside < 1) {
      const px = inside < 1e-3 ? side * rx : p.x / inside;
      const pz = inside < 1e-3 ? 0 : p.z / inside;
      out.x = px - p.x;
      out.z = pz - p.z;
      pushed = true;
    }
  }

  const headR = HEAD.radius * margin * 0.94;
  const fromHead = p.distanceTo(HEAD.centre);
  if (fromHead < headR && fromHead > 1e-4) {
    _push.subVectors(p, HEAD.centre).multiplyScalar((headR - fromHead) / fromHead);
    if (_push.lengthSq() > out.lengthSq()) {
      out.copy(_push);
      pushed = true;
    }
  }

  return pushed;
}

/**
 * A point `s` (0..1) of the way from one place to another, bent outward wherever the straight
 * line would come closer to the body than `margin` body-thicknesses. The two ends are left
 * exactly where they are, so a hand still arrives on a grip that sits against the body.
 * `side` is +1 for the left hand and -1 for the right: which way round to go when dead centre.
 */
export function clearOfBody(
  from: THREE.Vector3,
  to: THREE.Vector3,
  s: number,
  side: number,
  out: THREE.Vector3,
  margin = 1.55
): THREE.Vector3 {
  out.lerpVectors(from, to, s);
  // Full strength through the middle, easing to nothing over the first and last fifth, so the
  // hand leaves the body's side early and only closes in on the grip at the very end.
  const edge = Math.min(s, 1 - s) / 0.18;
  const bend = edge >= 1 ? 1 : edge <= 0 ? 0 : edge * edge * (3 - 2 * edge);
  if (out.y > TORSO.bottom && out.y < TORSO.top) {
    const [baseRx, baseRz] = torsoRadii(out.y);
    const rx = baseRx * margin;
    const rz = baseRz * margin;
    const inside = Math.hypot(out.x / rx, out.z / rz);
    if (inside < 1) {
      const px = inside < 1e-3 ? side * rx : out.x / inside;
      const pz = inside < 1e-3 ? 0 : out.z / inside;
      // Gently favour going round the hand's own side when nearly straight behind/front.
      const sideBias = Math.abs(out.x) < 0.06 ? side * rx * 0.35 : 0;
      out.x += (px + sideBias - out.x) * bend;
      out.z += (pz - out.z) * bend;
    }
  }
  const radius = HEAD.radius * margin * 0.92;
  const fromHead = out.distanceTo(HEAD.centre);
  if (fromHead < radius && fromHead > 1e-4) {
    _push.subVectors(out, HEAD.centre).multiplyScalar(radius / fromHead).add(HEAD.centre);
    out.lerp(_push, bend);
  }
  return out;
}
