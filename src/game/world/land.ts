/**
 * The shape of the ground where it is not flat: the stream that comes down through the woods west of
 * the house, the pool it fills, and the bed under both. Everything that asks how high the ground is,
 * or whether a place is wet, asks here. The rest of the land is at height 0.
 *
 * (The stream runs from the north to the south: it begins in the upper pool under the falls at the outcrop
 * (outcropPlace.ts), passes the house on its west, fills the pool, and goes on out of the woods.)
 */

import { UPPER_POOL } from './outcropPlace';

/** Height of the water's surface: one level for the pool and the stream, so one mirror serves both. */
export const WATER_Y = -0.12;
/** The part of the land that is shaped. Nothing outside it is. */
export const WET_LAND = { x0: -192, x1: -152, z0: -46, z1: 60 };
export const POOL = { x: -168, z: 2, rx: 6.6, rz: 5.8 };
/** How far the bank slopes back from the waterline before the ground is level. */
export const BANK = 1;

/** The way the stream takes: x, z, and half its width. */
const COURSE: Array<[number, number, number]> = [
  // (From the upper pool, under the falls: it used to come down from the thicket in the north.)
  [UPPER_POOL.x, UPPER_POOL.z, 1.2], [-175, -33, 1.4], [-170, -26, 1.25], [-173, -14, 1.35], [-169, -4, 1.7],
  [-168, 3, 2], [-171, 12, 1.6], [-174, 21, 1.35], [-168, 32, 1.4], [-171, 46, 1.4], [-167, 62, 1.6],
];

/** The course as short straight lengths, curved through its points. */
const line: Array<{ x: number; z: number; half: number }> = [];
for (let i = 0; i < COURSE.length - 1; i++) {
  const [p0, p1, p2, p3] = [COURSE[Math.max(0, i - 1)], COURSE[i], COURSE[i + 1], COURSE[Math.min(COURSE.length - 1, i + 2)]];
  for (let k = 0; k < 8; k++) {
    const t = k / 8;
    const curve = (n: number) => 0.5 * (2 * p1[n] + (p2[n] - p0[n]) * t + (2 * p0[n] - 5 * p1[n] + 4 * p2[n] - p3[n]) * t * t + (3 * p1[n] - p0[n] - 3 * p2[n] + p3[n]) * t * t * t);
    line.push({ x: curve(0), z: curve(1), half: curve(2) });
  }
}

const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
const wobble = (x: number, z: number) => Math.sin(x * 0.9 + 1.7 * Math.sin(z * 0.5)) * 0.16 + Math.sin(z * 1.3 + 1.1 * Math.sin(x * 0.8)) * 0.14 + Math.sin((x - z) * 2.3) * 0.05;

/** Worked out from nothing, for the grid below: metres to the waterline (below 0 in the water), the height, and which way the water goes. */
function survey(x: number, z: number): [number, number, number, number] {
  let stream = Infinity;
  let [fx, fz] = [0, 1];
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const long = Math.hypot(dx, dz);
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (long * long)));
    const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t) - (a.half + (b.half - a.half) * t);
    if (d < stream) {
      stream = d;
      [fx, fz] = [dx / long, dz / long];
    }
  }
  const [px, pz] = [(x - POOL.x) / POOL.rx, (z - POOL.z) / POOL.rz];
  const [ux, uz] = [(x - UPPER_POOL.x) / UPPER_POOL.rx, (z - UPPER_POOL.z) / UPPER_POOL.rz];
  // The pool by the house, and the upper pool under the falls: the nearer is the one that counts.
  const lower = (Math.hypot(px, pz) - 1) * Math.min(POOL.rx, POOL.rz);
  const upper = (Math.hypot(ux, uz) - 1) * Math.min(UPPER_POOL.rx, UPPER_POOL.rz);
  const pool = Math.min(lower, upper);
  // The two run together without a corner between them.
  const k = 1.6;
  const h = Math.max(k - Math.abs(stream - pool), 0) / k;
  const shore = Math.min(stream, pool) - h * h * k * 0.25 + wobble(x, z);
  // Only the pool by the house goes deep. The upper pool is as shallow as the stream, right up to the rock: walking
  // out of the cave, the hero wades through it under the falls.
  const inPool = smooth((0.8 - lower) / 2.4);
  const running = (1 - Math.max(inPool, smooth((0.8 - upper) / 2.4))) * 0.62 + 0.05;
  let height = 0;
  if (shore < 0) height = WATER_Y - 0.34 * smooth((-shore + 0.12) / 1.3) * (1 + 0.25 * Math.sin(x * 2.1 + z * 1.3)) - inPool * 0.8 * smooth((-shore - 0.5) / 4) + 0.34 * smooth(0.12 / 1.3);
  else if (shore < BANK) height = WATER_Y * (1 - smooth(shore / BANK));
  return [shore, height, fx * running, fz * running];
}

/** Points of the grid, 0.25 m apart. It is also what the shaders read (see water.ts). */
export const SURVEY = { w: (WET_LAND.x1 - WET_LAND.x0) * 4 + 1, h: (WET_LAND.z1 - WET_LAND.z0) * 4 + 1 };
/** Four numbers to a point: metres to the waterline, height, flow along x and along z in metres a second. */
export const surveyed = new Float32Array(SURVEY.w * SURVEY.h * 4);
for (let j = 0; j < SURVEY.h; j++) {
  for (let i = 0; i < SURVEY.w; i++) surveyed.set(survey(WET_LAND.x0 + i / 4, WET_LAND.z0 + j / 4), (j * SURVEY.w + i) * 4);
}

function read(x: number, z: number, channel: number): number {
  const [u, v] = [(x - WET_LAND.x0) * 4, (z - WET_LAND.z0) * 4];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [s, t] = [u - i, v - j];
  const at = (a: number, b: number) => surveyed[(b * SURVEY.w + a) * 4 + channel];
  return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
}
const outside = (x: number, z: number) => x < WET_LAND.x0 || z < WET_LAND.z0 || x >= WET_LAND.x1 || z >= WET_LAND.z1;

/** Metres to the waterline: above 0 on land, below 0 in the water. Large far from any water. */
export const shoreAt = (x: number, z: number): number => (outside(x, z) ? 20 : read(x, z, 0));
/** Height of the ground, which is the bed where there is water. */
export const landHeight = (x: number, z: number): number => (outside(x, z) ? 0 : read(x, z, 1));
/** How deep the water is here; 0 on land. */
export const depthAt = (x: number, z: number): number => (outside(x, z) || read(x, z, 0) > 0.3 ? 0 : Math.max(0, WATER_Y - read(x, z, 1)));
/** Which way the water goes, in metres a second. */
export const flowAt = (x: number, z: number): [number, number] => (outside(x, z) ? [0, 0] : [read(x, z, 2), read(x, z, 3)]);
/** Where something of this thickness lies when let go: on the ground, or floating low in the water. */
export const restHeight = (x: number, z: number, radius: number): number => (depthAt(x, z) > radius ? WATER_Y + radius * 0.25 : landHeight(x, z) + radius);
/** The middle of the stream, for whatever is set out along it. */
export const streamLine: ReadonlyArray<{ x: number; z: number; half: number }> = line;
/** The way from the yard to the pool, kept clear of trees so that the water is seen from the house. */
export const onWaterPath = (x: number, z: number): boolean => x > -163 && x < -154 && Math.abs(z - 0.8 - Math.sin(x * 0.6) * 0.5) < 1.9;
