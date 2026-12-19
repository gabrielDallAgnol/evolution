/**
 * Where the outcrop, its falls and the upper pool are: plain numbers, with nothing imported, so the land, the trees,
 * the woods' small things and the animals can all keep out of the rock before it is built (outcrop.ts builds it).
 * The plan: docs/episodes-one-and-two.md, step 3; how it is made: docs/outcrop.md.
 *
 * The outcrop is a crescent of rock at the north end of the stream, opening south toward the house (about 45 m off).
 * The falls come over its middle into the upper pool, and behind them, at its foot, is the cave's mouth.
 */

/** The middle of the face at its foot (x, z), how far it runs each way, how deep it goes back, and how high. */
/** (Deep: since the cave (step 4) it is a hill of rock the cave runs into, with woods on top.) */
/** (Moved 14 m nearer the house on 19 December 2026, so that coming out of the cave the house is in view.) */
export const OUTCROP = { x: -173.5, z: -27.5, halfWidth: 12, depth: 34, height: 6.2 };

/**
 * The falls: where they come over the lip (x, z, height above the ground), and how wide the sheet of water is: as wide as the cave's
 * mouth and a little more, a curtain the hero walks out through.
 */
export const FALLS = { x: OUTCROP.x, z: OUTCROP.z + 0.1, lipY: 4.9, width: 3.2 };

/**
 * The pool the falls fill, in front of the face; the stream leaves it to the south. Its far edge runs in under
 * the face, so there is water from the cave's mouth outward, edge to edge. Shallow (land.ts): it is waded.
 */
// (From the face itself and not in under it: under it, the cave's floor ended at a drop into its bed, and he would
// not step off. The water begins at the mouth, a short bank down.)
export const UPPER_POOL = { x: OUTCROP.x, z: OUTCROP.z + 3.0, rx: 4.0, rz: 3.0 };

/** The cave's mouth, behind the falls: its middle and half its width, and its height. Closed until the cave is built. */
/** (Wide and high enough to walk through without stooping: the owner could barely pass the first.) */
export const MOUTH = { x: OUTCROP.x, halfWidth: 1.4, height: 2.7 };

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

/**
 * The cave inside the hill, from the mouth behind the falls to the chamber where the hero wakes: its middle line, each
 * point with half its width and the height of its roof. The floor is the ground (height 0) all the way. In order: the
 * way in from the mouth, the wet chamber behind the falls, a low passage, and the waking chamber under a crack of light.
 */
export const CAVE: ReadonlyArray<{ x: number; z: number; half: number; roof: number }> = [
  // (Starting at the face itself: started inside it, the hollow in the wall showed round the entrance.)
  { x: OUTCROP.x, z: OUTCROP.z + 0.1, half: MOUTH.halfWidth, roof: MOUTH.height },
  { x: OUTCROP.x, z: OUTCROP.z - 4, half: 1.6, roof: 3.0 },
  { x: OUTCROP.x + 1.2, z: OUTCROP.z - 8.5, half: 3.3, roof: 4.2 },
  { x: OUTCROP.x + 2.4, z: OUTCROP.z - 12.5, half: 3.1, roof: 4.0 },
  // The low passage: low for the cave, but no stooping (it was 1 m wide each way, and the owner could barely pass).
  { x: OUTCROP.x + 1.6, z: OUTCROP.z - 16.5, half: 1.55, roof: 2.7 },
  { x: OUTCROP.x - 0.6, z: OUTCROP.z - 20, half: 1.6, roof: 2.8 },
  { x: OUTCROP.x - 2.0, z: OUTCROP.z - 24.5, half: 4.4, roof: 6.0 },
  // The waking chamber's far side: it ends here. (A narrow way on past it went nowhere, and read as a door.)
  { x: OUTCROP.x - 1.8, z: OUTCROP.z - 28.8, half: 3.4, roof: 4.6 },
];

/** Where the hero wakes: on the floor of the waking chamber, under the crack of light, facing the way out. */
export const WAKE = { x: OUTCROP.x - 2.2, z: OUTCROP.z - 25.2, yaw: 0 };
/** The crack of light in the waking chamber's roof. */
export const SHAFT = { x: OUTCROP.x - 2.6, z: OUTCROP.z - 25.6 };

/** The cave's line as short straight pieces, curved through its points: x, z, half width, roof. */
export const CAVE_LINE: ReadonlyArray<{ x: number; z: number; half: number; roof: number }> = (() => {
  const out: Array<{ x: number; z: number; half: number; roof: number }> = [];
  const keys = ['x', 'z', 'half', 'roof'] as const;
  for (let i = 0; i < CAVE.length - 1; i++) {
    const [p0, p1, p2, p3] = [CAVE[Math.max(0, i - 1)], CAVE[i], CAVE[i + 1], CAVE[Math.min(CAVE.length - 1, i + 2)]];
    for (let k = 0; k < 10; k++) {
      const t = k / 10;
      const at = (n: (typeof keys)[number]) =>
        0.5 * (2 * p1[n] + (p2[n] - p0[n]) * t + (2 * p0[n] - 5 * p1[n] + 4 * p2[n] - p3[n]) * t * t + (3 * p1[n] - p0[n] - 3 * p2[n] + p3[n]) * t * t * t);
      out.push({ x: at('x'), z: at('z'), half: at('half'), roof: at('roof') });
    }
  }
  out.push({ ...CAVE[CAVE.length - 1] });
  return out;
})();

/** How far inside the cave's floor (x, z) is: above 0 inside, by that many metres from its wall; below 0 outside. */
export function inCave(x: number, z: number): number {
  let best = -Infinity;
  for (let i = 0; i < CAVE_LINE.length - 1; i++) {
    const [a, b] = [CAVE_LINE[i], CAVE_LINE[i + 1]];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const long = Math.hypot(dx, dz) || 1;
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (long * long)));
    const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    best = Math.max(best, a.half + (b.half - a.half) * t - d);
  }
  return best;
}

/** The house's door, as seen from the mouth: the way the hero looks coming out of the cave (level.ts HOUSE). */
const HOUSE_DOOR = { x: -150, z: -3.5 };

/** True along the line of sight from the cave's mouth to the house: no tree or bush stands there (level.ts, forest.ts). */
export function onCaveView(x: number, z: number, margin = 0): boolean {
  const [ax, az] = [OUTCROP.x, OUTCROP.z + 2];
  const [dx, dz] = [HOUSE_DOOR.x - ax, HOUSE_DOOR.z - az];
  const long = Math.hypot(dx, dz);
  const t = ((x - ax) * dx + (z - az) * dz) / (long * long);
  if (t < 0 || t > 1) return false;
  return Math.hypot(x - ax - dx * t, z - az - dz * t) < 3.2 + margin;
}

