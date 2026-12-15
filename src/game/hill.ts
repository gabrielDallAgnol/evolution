/**
 * The shape of the home hill (docs/home-hill-plan.md): the top, where the house and the woods are, at
 * height 0; the cliff along its south side, about 22 m in front of the door; and the valley 120 m
 * below, which is scenery until the journey down is built. Plain numbers, no drawing: land.ts,
 * level.ts, cliff.ts and vista.ts all ask here, so that the edge is in one place.
 *
 * The edge bends back north on both sides of the house, so home stands on a headland: from the edge
 * the cliff is seen running away east and west, and the valley opens to the south.
 */

/** Height of the valley floor at the foot of the cliff. */
export const VALLEY_Y = -120;
/** Where the stream goes over the edge: x of the notch it has cut, which is where the falls are. */
export const FALLS_X = -172.5;
/** How near the edge a body's middle comes before it stops. The toes are then at the lip. */
export const EDGE_MARGIN = 0.55;

/** The line of the edge: for each x, the z beyond which there is only air. */
export function edgeZ(x: number): number {
  const u = x + 150;
  const headland = 18 - 0.0024 * u * u;
  const wobble = 1.6 * Math.sin(x * 0.083 + 0.6) + 0.9 * Math.sin(x * 0.21 + 2.1) + 0.35 * Math.sin(x * 0.57 + 0.4);
  // The notch the stream has worn back into the edge.
  const notch = -2.4 * Math.exp(-(((x - FALLS_X) / 4.2) ** 2));
  return headland + wobble + notch;
}

/** Metres from the edge, roughly: above 0 on the top, below 0 over the air. */
export function toEdge(x: number, z: number): number {
  return edgeZ(x) - z;
}

/** True on the top of the hill (anywhere that is not past the edge, less `margin`). */
export const onTop = (x: number, z: number, margin = 0): boolean => toEdge(x, z) > margin;

const hash = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const noise = (x: number, z: number): number => {
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const [u, v] = [x - i, z - j];
  const [a, b] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)];
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
};

/** The river across the valley: west to east, swinging, about 260 m out from the cliff. */
export function riverZ(x: number): number {
  return 300 + 70 * Math.sin(x * 0.0042 + 0.8) + 28 * Math.sin(x * 0.011 + 2.0);
}

/** The village, seen from the cliff to the south-east, about 650 m away as the bird flies. */
export const VILLAGE = { x: 300, z: 470, radius: 70 };

/**
 * Height of the valley floor. Low rolling ground, a little higher toward the far hills, with the
 * river in a shallow bed and the village on a gentle rise above it.
 */
export function valleyHeight(x: number, z: number): number {
  const out = Math.max(0, z - edgeZ(x));
  let h = VALLEY_Y + 6 * (noise(x * 0.006, z * 0.006) - 0.5) + 3 * (noise(x * 0.02 + 9, z * 0.02) - 0.5);
  // Scree heaped at the foot of the cliff.
  h += 22 * Math.exp(-out / 9);
  // Far hills, rising toward the horizon.
  h += Math.max(0, z - 1400) * 0.022 + 70 * Math.max(0, noise(x * 0.0025, z * 0.0025) - 0.4) * Math.min(1, Math.max(0, (z - 700) / 700));
  // The river's bed.
  const across = Math.abs(z - riverZ(x));
  h -= 4 * Math.exp(-((across / 14) ** 2));
  // The village's rise.
  const v = Math.hypot(x - VILLAGE.x, z - VILLAGE.z) / (VILLAGE.radius * 1.6);
  h += 5 * Math.exp(-v * v);
  return h;
}

/**
 * The meadow between the yard and the edge: open ground in front of the house, widening toward the
 * cliff, so that the valley is seen from the door. No trees or bushes grow in it, only grass and flowers.
 */
export function inMeadow(x: number, z: number): boolean {
  if (z < -3) return false;
  const half = 8 + (z + 3) * 0.5 + 1.8 * Math.sin(z * 0.31 + 1) + 1.2 * Math.sin(z * 0.77);
  return Math.abs(x - -149) < half && toEdge(x, z) > -1;
}
