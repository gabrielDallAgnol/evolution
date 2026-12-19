/**
 * Where the outcrop, its falls and the upper pool are: plain numbers, with nothing imported, so the land, the trees,
 * the woods' small things and the animals can all keep out of the rock before it is built (outcrop.ts builds it).
 * The plan: docs/episodes-one-and-two.md, step 3; how it is made: docs/outcrop.md.
 *
 * The outcrop is a crescent of rock at the north end of the stream, opening south toward the house (about 45 m off).
 * The falls come over its middle into the upper pool, and behind them, at its foot, is the cave's mouth.
 */

/** The middle of the face at its foot (x, z), how far it runs each way, how deep it goes back, and how high. */
export const OUTCROP = { x: -175.5, z: -41.2, halfWidth: 12, depth: 10, height: 6.2 };

/**
 * The falls: where they come over the lip (x, z, height above the ground), and how wide the sheet of water is: as wide as the cave's
 * mouth and a little more, a curtain the hero walks out through.
 */
export const FALLS = { x: OUTCROP.x, z: OUTCROP.z + 0.1, lipY: 4.9, width: 2.7 };

/**
 * The pool the falls fill, in front of the face; the stream leaves it to the south. Its far edge runs in under
 * the face, so there is water from the cave's mouth outward, edge to edge. Shallow (land.ts): it is waded.
 */
export const UPPER_POOL = { x: OUTCROP.x, z: OUTCROP.z + 2.4, rx: 4.0, rz: 3.0 };

/** The cave's mouth, behind the falls: its middle and half its width, and its height. Closed until the cave is built. */
export const MOUTH = { x: OUTCROP.x, halfWidth: 1.05, height: 2.3 };

/** The face's line: for each x, the z of its foot. The two ends come forward, so the face is a crescent. */
export function faceZ(x: number): number {
  const dx = (x - OUTCROP.x) / OUTCROP.halfWidth;
  return OUTCROP.z + 3.2 * dx * dx;
}

/** True inside the rock (or within `margin` metres of it): nothing grows there, and nothing walks or stands in it. */
export function inOutcrop(x: number, z: number, margin = 0): boolean {
  if (Math.abs(x - OUTCROP.x) > OUTCROP.halfWidth + margin) return false;
  return z < faceZ(x) + margin && z > OUTCROP.z - OUTCROP.depth - margin;
}
