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
 * `x`, kept from falling below 1, with a rounded corner: well below 1 it comes out as 1, well
 * above it comes out as itself, and in between it bends smoothly from one to the other
 * (`round` is how wide the bend is). A hard floor would turn a hand's path at a sharp corner
 * where it meets the body's margin, and a sharp corner in a path is a jolt in the hand.
 */
export function softFloor(x: number, round = 0.3): number {
  const h = Math.min(1, Math.max(0, 0.5 + (0.5 * (1 - x)) / round));
  return x + (1 - x) * h + round * h * (1 - h);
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
  margin = 1.55,
  /** More room round the head, in metres: for a hand with a tool in it, whose head reaches past the hand. */
  headRoom = 0,
  /** Over how much of the way, at each end, the path closes in from that margin. */
  closing = 0.18
): THREE.Vector3 {
  out.lerpVectors(from, to, s);
  // Full strength through the middle, easing to nothing over the first and last fifth (`closing`), so the
  // hand leaves the body's side early and only closes in on the grip at the very end.
  const edge = Math.min(s, 1 - s) / closing;
  const bend = edge >= 1 ? 1 : edge <= 0 ? 0 : edge * edge * (3 - 2 * edge);
  // The column of the torso fades in over a hand's breadth at its top and bottom, not all at once.
  const within = Math.min(1, Math.max(0, Math.min(out.y - TORSO.bottom, TORSO.top - out.y) / 0.1));
  if (within > 0) {
    const [baseRx, baseRz] = torsoRadii(out.y);
    const rx = baseRx * margin;
    const rz = baseRz * margin;
    const inside = Math.hypot(out.x / rx, out.z / rz);
    // How far out it should be, as a share of the margin: at least all the way, with a rounded corner.
    const wanted = softFloor(inside);
    if (wanted > inside) {
      const px = inside < 1e-3 ? side * rx * wanted : (out.x / inside) * wanted;
      const pz = inside < 1e-3 ? 0 : (out.z / inside) * wanted;
      const k = bend * within * within * (3 - 2 * within);
      out.x += (px - out.x) * k;
      out.z += (pz - out.z) * k;
    }
  }
  const radius = HEAD.radius * margin * 0.92 + headRoom;
  const fromHead = out.distanceTo(HEAD.centre);
  const wantedHead = softFloor(fromHead / radius) * radius;
  if (wantedHead > fromHead && fromHead > 1e-4) {
    _push.subVectors(out, HEAD.centre).multiplyScalar(wantedHead / fromHead).add(HEAD.centre);
    out.lerp(_push, bend);
  }
  return out;
}
