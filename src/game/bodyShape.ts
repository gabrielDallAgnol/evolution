import * as THREE from 'three';

/**
 * A rough shape of the hero's body, used to keep hands and arms from passing through it.
 * Everything here is in the torso's own space, which follows the spine: up runs from the hips to
 * the neck, left is +X, forward is +Z, and the origin is where the feet would be if the hero
 * stood straight. So the shape stays on the body when the hero leans, crouches or runs bent over.
 *
 * The torso is an upright column with an oval cross-section; the head is a ball. That is
 * crude, but a hand only needs to know which way is out.
 */
export const TORSO = { halfWidth: 0.19, halfDepth: 0.13, bottom: 0.5, top: 1.32 };
export const HEAD = { centre: new THREE.Vector3(0, 1.47, 0), radius: 0.24 };

/**
 * How clear of the body a point is: below 1 it is inside, 1 is on the surface, 2 is as far
 * out again as the body is thick.
 */
export function clearance(p: THREE.Vector3): number {
  let clear = Infinity;
  if (p.y > TORSO.bottom && p.y < TORSO.top) clear = Math.hypot(p.x / TORSO.halfWidth, p.z / TORSO.halfDepth);
  return Math.min(clear, p.distanceTo(HEAD.centre) / HEAD.radius);
}

const _push = new THREE.Vector3();

/**
 * A point `s` (0..1) of the way from one place to another, bent outward wherever the straight
 * line would come closer to the body than `margin` body-thicknesses. The two ends are left
 * exactly where they are, so a hand still arrives on a grip that sits against the body.
 * `side` is +1 for the left hand and -1 for the right: which way round to go when dead centre.
 */
export function clearOfBody(from: THREE.Vector3, to: THREE.Vector3, s: number, side: number, out: THREE.Vector3, margin = 1.45): THREE.Vector3 {
  out.lerpVectors(from, to, s);
  // Full strength through the middle, easing to nothing over the first and last fifth, so the
  // hand leaves the body's side early and only closes in on the grip at the very end.
  const edge = Math.min(s, 1 - s) / 0.2;
  const bend = edge >= 1 ? 1 : edge <= 0 ? 0 : edge * edge * (3 - 2 * edge);
  if (out.y > TORSO.bottom && out.y < TORSO.top) {
    const rx = TORSO.halfWidth * margin;
    const rz = TORSO.halfDepth * margin;
    const inside = Math.hypot(out.x / rx, out.z / rz);
    if (inside < 1) {
      const px = inside < 1e-3 ? side * rx : out.x / inside;
      const pz = inside < 1e-3 ? 0 : out.z / inside;
      out.x += (px - out.x) * bend;
      out.z += (pz - out.z) * bend;
    }
  }
  const radius = HEAD.radius * margin * 0.9;
  const fromHead = out.distanceTo(HEAD.centre);
  if (fromHead < radius && fromHead > 1e-4) {
    _push.subVectors(out, HEAD.centre).multiplyScalar(radius / fromHead).add(HEAD.centre);
    out.lerp(_push, bend);
  }
  return out;
}
