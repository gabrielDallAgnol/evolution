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
export const OUTCROP = { x: -175.5, z: -41.2, halfWidth: 12, depth: 34, height: 6.2 };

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

/**
 * The cave inside the hill, from the mouth behind the falls to the chamber where the hero wakes: its middle line, each
 * point with half its width and the height of its roof. The floor is the ground (height 0) all the way. In order: the
 * way in from the mouth, the wet chamber behind the falls, a low passage, and the waking chamber under a crack of light.
 */
export const CAVE: ReadonlyArray<{ x: number; z: number; half: number; roof: number }> = [
  { x: OUTCROP.x, z: OUTCROP.z - 0.4, half: 1.05, roof: 2.3 },
  { x: OUTCROP.x, z: OUTCROP.z - 4, half: 1.25, roof: 2.6 },
  { x: OUTCROP.x + 1.2, z: OUTCROP.z - 8.5, half: 3.1, roof: 4.0 },
  { x: OUTCROP.x + 2.4, z: OUTCROP.z - 12.5, half: 2.9, roof: 3.8 },
  { x: OUTCROP.x + 1.6, z: OUTCROP.z - 16.5, half: 1.0, roof: 2.05 },
  { x: OUTCROP.x - 0.6, z: OUTCROP.z - 20, half: 1.05, roof: 2.2 },
  { x: OUTCROP.x - 2.0, z: OUTCROP.z - 24.5, half: 4.2, roof: 5.8 },
  { x: OUTCROP.x - 1.6, z: OUTCROP.z - 29.5, half: 3.4, roof: 5.0 },
  { x: OUTCROP.x - 0.8, z: OUTCROP.z - 32.2, half: 1.2, roof: 2.4 },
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

