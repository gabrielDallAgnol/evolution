import * as THREE from 'three';
import { HOUSE, HOUSE_AT, inHouse, turnedBy, type Blocker, type Level, type LogSpecies, type Material, type Usable } from '../world/level';
import type { Site, Slot } from './house';
import { landHeight, shoreAt } from '../world/land';
import { makeStick, STICK } from './sticks';
import { createToonMaterial } from '../../engine3d/toonMaterial';
import { makeLog } from './woodcutting';
import { BOOK, createBookModel } from './bookModel';

/**
 * Things made from books (docs/house-building.md): the hero chooses one in a book, marks where it
 * goes by standing there, and brings its parts one step at a time. Every step is a part carried to
 * its place and put in with one press, as the house's own repairs are.
 *
 * A plan is data only: its parts in the order they are put in, each with where it ends up and which
 * way its length lies in the thing's own space (x across, z toward whoever marked it, y up).
 * Drawings in the book are made from the same data, so a new plan needs nothing else.
 */

/** `cross_stool` and `low_table` were the first two plans, before the owner's drawings: kept so that what was made from them still loads. */
export type PlanId =
  | 'stool'
  | 'table'
  | 'bench'
  | 'wall_shelf'
  | 'book_chest'
  | 'tool_rack'
  | 'firewood_rack'
  | 'coat_stand'
  | 'log_fence'
  | 'lean_to'
  | 'wood_shed'
  | 'planter_box'
  | 'cross_stool'
  | 'low_table';

export interface PartDef {
  material: Material;
  /** Where its middle ends up, in the thing's own space (a half log: the middle of its flat face). */
  at: [number, number, number];
  /** Which way its length lies (every piece of wood lies along its own x; a half log lying flat keeps its flat face up). */
  along: [number, number, number];
  say: string;
  /** For a stick: its length, when not the stick of docs/house-building.md (33 cm). */
  long?: number;
}

export interface PlanDef {
  id: PlanId;
  title: string;
  about: string;
  /** Half its size on the ground, across (x) and in depth (z), and its height. */
  half: { x: number; z: number };
  height: number;
  /** In the order they are put in, from the ground up: the order of the owner's parts drawing. */
  parts: PartDef[];
  news: string;
  /** How it is made, as the book says it beside the parts drawing: its numbers are the drawing's. */
  howTo?: string[];
  /** It hangs on a wall: not to be placed freely (placing on a wall is not made yet). */
  wall?: boolean;
}

export interface BookDef {
  id: string;
  title: string;
  plans: PlanId[];
}

/** The sizes of the wood, in metres (docs/house-building.md, "The wood, and how it is worked"). */
export const WOOD = {
  log: { length: 0.66, radius: 0.112 },
  half_log: { length: 0.66, radius: 0.11 },
  rail: { length: 0.66, side: 0.08 },
  short_rail: { length: 0.33, side: 0.08 },
  stick: { length: 0.33, side: 0.04 },
};
/** A part's length along its own x. */
export const partLength = (part: PartDef): number =>
  part.material === 'stick' ? (part.long ?? WOOD.stick.length) : part.material in WOOD ? WOOD[part.material as keyof typeof WOOD].length : 0.66;

/** A leg from where its top goes in, leaning out from the middle by `splay` radians: its middle, and the way it lies. */
const leg = (material: Material, top: [number, number, number], out: [number, number], splay: number, say: string): PartDef => {
  const length = material === 'rail' ? WOOD.rail.length : WOOD.short_rail.length;
  const n = Math.hypot(out[0], out[1]) || 1;
  const [ox, oz] = [out[0] / n, out[1] / n];
  const [s, c] = [Math.sin(splay), Math.cos(splay)];
  const half = length / 2;
  return { material, at: [top[0] + ox * s * half, top[1] - c * half, top[2] + oz * s * half], along: [-ox * s, c, -oz * s], say };
};
const across = (material: Material, at: [number, number, number], along: [number, number, number], say: string): PartDef => ({ material, at, along, say });

/** The old stool: the legs cross in an X, each this far from upright, and a log rests in the forks. */
const LEAN = 0.7;
const legAlong = (s: 1 | -1): [number, number, number] => [0, Math.cos(LEAN), s * Math.sin(LEAN)];
const CROSS = 0.25;
const SEAT = CROSS + 0.112 / Math.sin(LEAN);

/** The stool: where the tops of its three legs go in under the seat, and how far they lean out. */
const STOOL_TOP = 0.323;
const STOOL_SPLAY = 0.21;
/** The table: the tops of its legs, and the bearers and top above them. */
const TABLE_TOP = 0.63;
const TABLE_SPLAY = 0.3;
const TABLE_BEARER = TABLE_TOP + WOOD.rail.side / 2;
const TABLE_FACE = TABLE_BEARER + WOOD.rail.side / 2 + WOOD.half_log.radius;
/** The bench: its three frames along x, the feet on the ground, the legs leaning together in each. */
const BENCH_FRAMES = [-0.6, 0, 0.6];
const BENCH_LEG_TOP = 0.36;

export const PLANS: Record<PlanId, PlanDef> = {
  stool: {
    id: 'stool',
    title: 'A Stool',
    about: 'Three legs splayed under a half log, held by a triangle of sticks. Somewhere to sit by the fire.',
    half: { x: 0.34, z: 0.15 },
    height: STOOL_TOP + WOOD.half_log.radius,
    parts: [
      leg('short_rail', [-0.14, STOOL_TOP, 0.05], [-0.14, 0.04], STOOL_SPLAY, 'Stand the first leg'),
      leg('short_rail', [0.14, STOOL_TOP, 0.05], [0.14, 0.04], STOOL_SPLAY, 'Stand the second leg'),
      leg('short_rail', [0, STOOL_TOP, -0.07], [0, -0.08], STOOL_SPLAY, 'Stand the third leg'),
      across('stick', [0, 0.16, 0.075], [1, 0, 0], 'Lash a stick between the front legs'),
      across('stick', [0.09, 0.17, -0.02], [-0.726, 0, -0.688], 'Lash a stick to the back leg'),
      across('stick', [-0.09, 0.18, -0.02], [0.726, 0, -0.688], 'Lash the last stick to the back leg'),
      across('half_log', [0, STOOL_TOP + WOOD.half_log.radius, 0], [1, 0, 0], 'Set the seat on the legs, and peg it'),
    ],
    howTo: [
      '1–3. Stand the three legs, splayed a little outward.',
      '4–6. Lay a stick between each pair of legs, half way down, and lash each end with cord (7–9).',
      '10. Set the half log on the legs, its flat side up, the legs going into holes beneath it.',
      '11–13. Drive a peg through the seat into each leg.',
    ],
    news: 'A stool, made by your own hands',
  },
  table: {
    id: 'table',
    title: 'A Table',
    about: 'Four legs, two bearers and a top of three half logs. Somewhere to eat, sitting on the stool.',
    half: { x: 0.35, z: 0.34 },
    height: TABLE_FACE,
    parts: [
      ...([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([sx, sz], i) =>
        leg('rail', [sx * 0.2, TABLE_TOP, sz * 0.18], [sx * 0.2, sz * 0.18], TABLE_SPLAY, ['Stand the first leg', 'Stand the second leg', 'Stand the third leg', 'Stand the fourth leg'][i])
      ),
      across('rail', [0, 0.2, -0.27], [1, 0, 0], 'Lash a stretcher across the back legs'),
      across('rail', [0, 0.2, 0.27], [1, 0, 0], 'Lash a stretcher across the front legs'),
      across('rail', [-0.3, 0.26, 0], [0, 0, 1], 'Lash a stretcher along the left side'),
      across('rail', [0.3, 0.26, 0], [0, 0, 1], 'Lash a stretcher along the right side'),
      across('rail', [-0.2, TABLE_BEARER, 0], [0, 0, 1], 'Lay the first bearer across the legs, and peg it'),
      across('rail', [0.2, TABLE_BEARER, 0], [0, 0, 1], 'Lay the second bearer, and peg it'),
      across('half_log', [0, TABLE_FACE, -0.22], [1, 0, 0], 'Lay the first half log of the top'),
      across('half_log', [0, TABLE_FACE, 0], [1, 0, 0], 'Lay the second half log beside it'),
      across('half_log', [0, TABLE_FACE, 0.22], [1, 0, 0], 'Lay the last half log, and peg the top down'),
    ],
    howTo: [
      '1–4. Stand the four legs, splayed a little outward.',
      '5–7. Lash a rail between each pair of legs, low down (cords 8–13).',
      '14–15. Lay the two bearers across the tops of the legs, and peg them (16–19).',
      '20–22. Lay the three half logs side by side on the bearers, flat side up, and peg them down (23–26).',
    ],
    news: 'A table, made by your own hands',
  },
  bench: {
    id: 'bench',
    title: 'A Bench',
    about: 'Three pairs of legs, each on its foot, under two half logs laid end to end. Somewhere to sit along a wall.',
    half: { x: 0.67, z: 0.34 },
    height: BENCH_LEG_TOP + WOOD.half_log.radius,
    parts: [
      ...BENCH_FRAMES.map((x, i) => across('rail', [x, WOOD.rail.side / 2, 0], [0, 0, 1], i === 0 ? 'Lay the first foot' : i === 1 ? 'Lay the middle foot' : 'Lay the last foot')),
      ...BENCH_FRAMES.flatMap((x, i) =>
        ([-1, 1] as const).map((sz): PartDef => ({ material: 'short_rail', at: [x, 0.22, sz * 0.145], along: [0, 0.881, -sz * 0.472], say: i === 0 ? 'Stand a leg in the first foot' : i === 1 ? 'Stand a leg in the middle foot' : 'Stand a leg in the last foot' }))
      ),
      ...BENCH_FRAMES.map((x): PartDef => across('stick', [x + 0.05, 0.2, 0], [0, 0, 1], 'Lash a stick across the pair of legs')),
      across('rail', [-0.3, 0.22, 0], [1, 0, 0], 'Lay a rail along the first bay'),
      across('rail', [0.3, 0.22, 0], [1, 0, 0], 'Lay a rail along the second bay'),
      across('half_log', [-0.33, BENCH_LEG_TOP + WOOD.half_log.radius, 0], [1, 0, 0], 'Set the first half of the seat'),
      across('half_log', [0.33, BENCH_LEG_TOP + WOOD.half_log.radius, 0], [1, 0, 0], 'Set the second half of the seat, and peg it'),
    ],
    howTo: [
      '1–3. Lay the three feet on the ground, 66 cm apart.',
      '4–9. Stand two legs in notches in each foot, leaning together.',
      '10–12. Lash a stick across each pair of legs (cords 15–17).',
      '13–14. Lay a rail along each bay, between the pairs.',
      '18–19. Set the two half logs end to end on the legs, flat side up, and peg them (20–22).',
    ],
    news: 'A bench, made by your own hands',
  },
  wall_shelf: {
    id: 'wall_shelf',
    title: 'A Wall Shelf',
    about: 'Two arms set into a log wall, a brace under each, and a half log on top. Somewhere for books and jars.',
    half: { x: 0.34, z: 0.2 },
    height: 1.4,
    wall: true,
    parts: [
      across('short_rail', [-0.2, 1.03, 0.1], [0, 0.781, 0.625], 'Set the first brace in the wall'),
      across('short_rail', [0.2, 1.03, 0.1], [0, 0.781, 0.625], 'Set the second brace in the wall'),
      across('short_rail', [-0.2, 1.2, 0.14], [0, 0, 1], 'Set the first arm in the wall'),
      across('short_rail', [0.2, 1.2, 0.14], [0, 0, 1], 'Set the second arm in the wall'),
      across('half_log', [0, 1.35, 0.13], [1, 0, 0], 'Lay the shelf on the arms, and peg it'),
    ],
    howTo: [
      '1–2. Set the two braces in notches cut in a lower wall log.',
      '3–4. Set the two arms in notches above, their ends on the braces; peg them (7–8) and lash them (5–6).',
      '9. Lay the half log on the arms, flat side up, and peg it (10–11).',
    ],
    news: 'A shelf, made by your own hands',
  },
  book_chest: {
    id: 'book_chest',
    title: 'A Book Chest',
    about: 'A cribbed chest of half logs and rails on two runners, with a lift-off lid. Keeps books dry off the floor.',
    half: { x: 0.36, z: 0.25 },
    height: 0.46,
    parts: [
      across('short_rail', [-0.22, 0.04, 0], [0, 0, 1], 'Lay the first runner on the ground'),
      across('short_rail', [0.22, 0.04, 0], [0, 0, 1], 'Lay the second runner beside it'),
      across('half_log', [0, 0.19, -0.112], [1, 0, 0], 'Lay the back half log of the floor'),
      across('half_log', [0, 0.19, 0.112], [1, 0, 0], 'Lay the front half log of the floor'),
      across('rail', [0, 0.23, -0.185], [1, 0, 0], 'Set the lower back rail'),
      across('rail', [0, 0.23, 0.185], [1, 0, 0], 'Set the lower front rail'),
      across('short_rail', [-0.29, 0.23, 0], [0, 0, 1], 'Notch the lower left end into the rails'),
      across('short_rail', [0.29, 0.23, 0], [0, 0, 1], 'Notch the lower right end into the rails'),
      across('rail', [0, 0.31, -0.185], [1, 0, 0], 'Set the upper back rail'),
      across('rail', [0, 0.31, 0.185], [1, 0, 0], 'Set the upper front rail'),
      across('short_rail', [-0.29, 0.31, 0], [0, 0, 1], 'Notch the upper left end'),
      across('short_rail', [0.29, 0.31, 0], [0, 0, 1], 'Notch the upper right end'),
      across('stick', [-0.18, 0.365, 0], [0, 0, 1], 'Lay the first batten for the lid'),
      across('stick', [0.18, 0.365, 0], [0, 0, 1], 'Lay the second batten for the lid'),
      across('half_log', [0, 0.46, -0.112], [1, 0, 0], 'Set the back half of the lid, and peg it'),
      across('half_log', [0, 0.46, 0.112], [1, 0, 0], 'Set the front half of the lid, and peg it'),
    ],
    howTo: [
      '1–2. Lay the two short-rail runners on the ground, 44 cm apart.',
      '3–4. Lay two half logs across the runners, flat side up, for the chest floor.',
      '5–12. Stack two courses of notched rails and short rails round the four walls, and peg the corners.',
      '13–16. Peg two sticks under two half logs to make a lift-off lid, and set it on top.',
    ],
    news: 'A book chest, made by your own hands',
  },
  tool_rack: {
    id: 'tool_rack',
    title: 'A Tool Rack',
    about: 'Two braced uprights over a half-log tray, with pegged crossbars to lean an axe and handles by the door.',
    half: { x: 0.35, z: 0.2 },
    height: 0.85,
    parts: [
      across('short_rail', [-0.26, 0.04, 0], [0, 0, 1], 'Lay the left foot on the ground'),
      across('short_rail', [0.26, 0.04, 0], [0, 0, 1], 'Lay the right foot on the ground'),
      across('half_log', [0, 0.19, 0], [1, 0, 0], 'Set the half log across the feet, flat side up'),
      across('rail', [-0.26, 0.52, 0], [0, 1, 0], 'Stand the left upright on the tray'),
      across('rail', [0.26, 0.52, 0], [0, 1, 0], 'Stand the right upright on the tray'),
      across('short_rail', [-0.26, 0.23, 0.11], [0, 0.8, -0.6], 'Brace the front of the left upright'),
      across('short_rail', [-0.26, 0.23, -0.11], [0, 0.8, 0.6], 'Brace the back of the left upright'),
      across('short_rail', [0.26, 0.23, 0.11], [0, 0.8, -0.6], 'Brace the front of the right upright'),
      across('short_rail', [0.26, 0.23, -0.11], [0, 0.8, 0.6], 'Brace the back of the right upright'),
      across('rail', [0, 0.74, -0.06], [1, 0, 0], 'Lash the back crossbar across the uprights'),
      across('rail', [0, 0.74, 0.06], [1, 0, 0], 'Lash the front crossbar across the uprights'),
      across('stick', [-0.14, 0.74, 0.08], [0, 0, 1], 'Drive the first divider peg into the bar'),
      across('stick', [0, 0.74, 0.08], [0, 0, 1], 'Drive the middle divider peg'),
      across('stick', [0.14, 0.74, 0.08], [0, 0, 1], 'Drive the last divider peg'),
    ],
    howTo: [
      '1–3. Lay the two short-rail feet and peg the half log across them, flat side up.',
      '4–9. Stand both upright rails at the ends and peg four angled short-rail braces down to the feet.',
      '10–11. Lash the two crossbar rails front and back near the top of the uprights.',
      '12–14. Drive three stick dividers through the front bar to keep tool handles apart.',
    ],
    news: 'A tool rack, made by your own hands',
  },
  firewood_rack: {
    id: 'firewood_rack',
    title: 'A Firewood Rack',
    about: 'A raised cradle of rails with four corner uprights. Keeps cut firewood dry and off the hearth floor.',
    half: { x: 0.35, z: 0.2 },
    height: 0.74,
    parts: [
      across('short_rail', [-0.28, 0.04, 0], [0, 0, 1], 'Lay the left foot on the ground'),
      across('short_rail', [0.28, 0.04, 0], [0, 0, 1], 'Lay the right foot on the ground'),
      across('rail', [0, 0.12, -0.11], [1, 0, 0], 'Lay the back cradle rail across the feet'),
      across('rail', [0, 0.12, 0.11], [1, 0, 0], 'Lay the front cradle rail across the feet'),
      across('rail', [-0.28, 0.41, -0.13], [0, 1, 0], 'Stand the back-left upright'),
      across('rail', [-0.28, 0.41, 0.13], [0, 1, 0], 'Stand the front-left upright'),
      across('rail', [0.28, 0.41, -0.13], [0, 1, 0], 'Stand the back-right upright'),
      across('rail', [0.28, 0.41, 0.13], [0, 1, 0], 'Stand the front-right upright'),
      across('stick', [-0.28, 0.34, 0], [0, 0, 1], 'Lash a lower brace across the left uprights'),
      across('stick', [-0.28, 0.62, 0], [0, 0, 1], 'Lash an upper brace across the left uprights'),
      across('stick', [0.28, 0.34, 0], [0, 0, 1], 'Lash a lower brace across the right uprights'),
      across('stick', [0.28, 0.62, 0], [0, 0, 1], 'Lash an upper brace across the right uprights'),
    ],
    howTo: [
      '1–2. Lay the two short-rail feet on the ground, 56 cm apart.',
      '3–4. Notch and peg the two cradle rails across the feet to hold wood off the floor.',
      '5–8. Stand the four upright rails at the corners.',
      '9–12. Lash two sticks across each end pair to tie the rack firm.',
    ],
    news: 'A firewood rack, made by your own hands',
  },
  coat_stand: {
    id: 'coat_stand',
    title: 'A Coat Stand',
    about: 'A crossed foot, four braces and a tall lashed post with pegged hooks for a cloak, bag or lantern.',
    half: { x: 0.34, z: 0.34 },
    height: 1.2,
    parts: [
      across('rail', [0, 0.04, 0], [1, 0, 0], 'Lay the first foot rail on the ground'),
      across('rail', [0, 0.08, 0], [0, 0, 1], 'Notch the second foot rail across it'),
      across('rail', [0, 0.41, 0], [0, 1, 0], 'Stand the lower post in the middle'),
      across('short_rail', [-0.14, 0.21, 0], [0.7, 0.71, 0], 'Peg the left brace to the post'),
      across('short_rail', [0.14, 0.21, 0], [-0.7, 0.71, 0], 'Peg the right brace to the post'),
      across('short_rail', [0, 0.21, -0.14], [0, 0.71, 0.7], 'Peg the back brace to the post'),
      across('short_rail', [0, 0.21, 0.14], [0, 0.71, -0.7], 'Peg the front brace to the post'),
      across('rail', [0.075, 0.85, 0], [0, 1, 0], 'Lash the upper post alongside the lower'),
      across('stick', [0.185, 1.08, 0], [0.75, 0.66, 0], 'Drive the first hook stick near the top'),
      across('stick', [-0.035, 1.08, 0], [-0.75, 0.66, 0], 'Drive the opposite hook stick'),
      across('stick', [0.075, 1.08, 0.11], [0, 0.66, 0.75], 'Drive the front hook stick'),
      across('stick', [0.075, 1.08, -0.11], [0, 0.66, -0.75], 'Drive the back hook stick'),
    ],
    howTo: [
      '1–2. Notch two rails together into a flat cross on the ground.',
      '3–7. Stand the lower upright rail in the centre and peg four angled short-rail braces to the foot.',
      '8. Overlap the upper upright rail beside the lower and lash them tightly with cord.',
      '9–12. Drive four upward-angled sticks into holes near the top as hooks.',
    ],
    news: 'A coat stand, made by your own hands',
  },
  log_fence: {
    id: 'log_fence',
    title: 'A Log Fence',
    about: 'A sturdy two-bay section of rails and posts. Set several end to end to enclose a yard or garden.',
    half: { x: 0.68, z: 0.18 },
    height: 0.74,
    parts: [
      across('short_rail', [-0.62, 0.04, 0], [0, 0, 1], 'Lay the left post foot'),
      across('short_rail', [0, 0.04, 0], [0, 0, 1], 'Lay the middle post foot'),
      across('short_rail', [0.62, 0.04, 0], [0, 0, 1], 'Lay the right post foot'),
      across('rail', [-0.62, 0.41, 0], [0, 1, 0], 'Stand the left fence post'),
      across('rail', [0, 0.41, 0], [0, 1, 0], 'Stand the middle fence post'),
      across('rail', [0.62, 0.41, 0], [0, 1, 0], 'Stand the right fence post'),
      across('rail', [-0.31, 0.34, 0], [1, 0, 0], 'Lash the lower left rail'),
      across('rail', [-0.31, 0.62, 0], [1, 0, 0], 'Lash the upper left rail'),
      across('rail', [0.31, 0.34, 0], [1, 0, 0], 'Lash the lower right rail'),
      across('rail', [0.31, 0.62, 0], [1, 0, 0], 'Lash the upper right rail'),
      across('stick', [-0.31, 0.48, 0.04], [0.85, 0.52, 0], 'Lash a diagonal brace across the left bay'),
      across('stick', [0.31, 0.48, 0.04], [-0.85, 0.52, 0], 'Lash a diagonal brace across the right bay'),
    ],
    howTo: [
      '1–3. Lay three short-rail feet in a line, 62 cm apart.',
      '4–6. Stand an upright rail post on each foot and peg it firm.',
      '7–10. Lash two horizontal rails across each bay, lower and upper.',
      '11–12. Lash a diagonal stick brace across each bay to keep the fence square.',
    ],
    news: 'A fence section, made by your own hands',
  },
  lean_to: {
    id: 'lean_to',
    title: 'A Porch Lean-To',
    about: 'A pitched timber shelter bay with a half-log roof. Place bays side by side to extend cover outside the house.',
    half: { x: 0.36, z: 0.36 },
    height: 1.5,
    parts: [
      across('rail', [-0.28, 0.04, 0], [0, 0, 1], 'Lay the left sill rail on the ground'),
      across('rail', [0.28, 0.04, 0], [0, 0, 1], 'Lay the right sill rail on the ground'),
      across('rail', [-0.28, 0.41, -0.24], [0, 1, 0], 'Stand the back-left lower post'),
      across('rail', [0.28, 0.41, -0.24], [0, 1, 0], 'Stand the back-right lower post'),
      across('rail', [-0.28, 0.41, 0.24], [0, 1, 0], 'Stand the front-left lower post'),
      across('rail', [0.28, 0.41, 0.24], [0, 1, 0], 'Stand the front-right lower post'),
      across('rail', [-0.21, 1.05, -0.24], [0, 1, 0], 'Lash the taller back-left upper post'),
      across('rail', [0.21, 1.05, -0.24], [0, 1, 0], 'Lash the taller back-right upper post'),
      across('rail', [-0.21, 0.92, 0.24], [0, 1, 0], 'Lash the front-left upper post'),
      across('rail', [0.21, 0.92, 0.24], [0, 1, 0], 'Lash the front-right upper post'),
      across('rail', [0, 1.38, -0.24], [1, 0, 0], 'Lay the high back roof purlin across the posts'),
      across('rail', [0, 1.25, 0.24], [1, 0, 0], 'Lay the lower front roof purlin across the posts'),
      across('half_log', [-0.22, 1.42, 0], [0, -0.25, 0.968], 'Lay the left roof half log along the slope'),
      across('half_log', [0, 1.42, 0], [0, -0.25, 0.968], 'Lay the middle roof half log'),
      across('half_log', [0.22, 1.42, 0], [0, -0.25, 0.968], 'Lay the right roof half log, and peg the roof'),
    ],
    howTo: [
      '1–2. Lay the two sill rails parallel on the ground, 56 cm apart.',
      '3–6. Stand four lower upright rails at the corners of the sills.',
      '7–10. Overlap four upper rails beside them — higher at the back — and lash tightly with cord.',
      '11–12. Peg the back and front purlin rails across the post tops.',
      '13–15. Lay three half logs down the slope from back to front and peg them to the purlins.',
    ],
    news: 'A porch lean-to, made by your own hands',
  },
  wood_shed: {
    id: 'wood_shed',
    title: 'A Wood Shed',
    about: 'A covered outdoor rack with a raised rail bed and sloped half-log roof to keep cut timber dry in the rain.',
    half: { x: 0.36, z: 0.36 },
    height: 1.08,
    parts: [
      across('rail', [-0.28, 0.04, 0], [0, 0, 1], 'Lay the left ground runner'),
      across('rail', [0.28, 0.04, 0], [0, 0, 1], 'Lay the right ground runner'),
      across('rail', [0, 0.12, -0.16], [1, 0, 0], 'Lay the back floor rail across the runners'),
      across('rail', [0, 0.12, 0.16], [1, 0, 0], 'Lay the front floor rail across the runners'),
      across('rail', [-0.28, 0.41, -0.24], [0, 1, 0], 'Stand the back-left post'),
      across('rail', [0.28, 0.41, -0.24], [0, 1, 0], 'Stand the back-right post'),
      across('rail', [-0.28, 0.41, 0.24], [0, 1, 0], 'Stand the front-left post'),
      across('rail', [0.28, 0.41, 0.24], [0, 1, 0], 'Stand the front-right post'),
      across('short_rail', [-0.21, 0.8, -0.24], [0, 1, 0], 'Lash the back-left riser for roof pitch'),
      across('short_rail', [0.21, 0.8, -0.24], [0, 1, 0], 'Lash the back-right riser for roof pitch'),
      across('rail', [0, 0.96, -0.24], [1, 0, 0], 'Peg the back roof beam across the risers'),
      across('rail', [0, 0.78, 0.24], [1, 0, 0], 'Peg the front roof beam across the front posts'),
      across('half_log', [-0.22, 0.98, 0], [0, -0.34, 0.94], 'Lay the left half log of the roof'),
      across('half_log', [0, 0.98, 0], [0, -0.34, 0.94], 'Lay the middle half log of the roof'),
      across('half_log', [0.22, 0.98, 0], [0, -0.34, 0.94], 'Lay the right half log, and peg it down'),
    ],
    howTo: [
      '1–4. Lay two runners on the ground and peg two floor rails across them to keep logs off the damp earth.',
      '5–8. Stand the four upright rails at the corners.',
      '9–10. Lash two short-rail risers to the back posts so the roof sheds rain forward.',
      '11–12. Peg the back and front roof beams across the posts.',
      '13–15. Lay three half logs down the slope and peg them to the beams.',
    ],
    news: 'A wood shed, made by your own hands',
  },
  planter_box: {
    id: 'planter_box',
    title: 'A Garden Planter',
    about: 'A raised square bed of notched logs pinned by corner stakes. Good for herbs and roots beside the house.',
    half: { x: 0.37, z: 0.37 },
    height: 0.44,
    parts: [
      across('log', [0, 0.112, -0.26], [1, 0, 0], 'Lay the lower back log'),
      across('log', [0, 0.112, 0.26], [1, 0, 0], 'Lay the lower front log'),
      across('log', [-0.26, 0.112, 0], [0, 0, 1], 'Notch the lower left log across them'),
      across('log', [0.26, 0.112, 0], [0, 0, 1], 'Notch the lower right log across them'),
      across('short_rail', [-0.18, 0.22, -0.18], [0, 1, 0], 'Drive the back-left corner stake'),
      across('short_rail', [0.18, 0.22, -0.18], [0, 1, 0], 'Drive the back-right corner stake'),
      across('short_rail', [-0.18, 0.22, 0.18], [0, 1, 0], 'Drive the front-left corner stake'),
      across('short_rail', [0.18, 0.22, 0.18], [0, 1, 0], 'Drive the front-right corner stake'),
      across('log', [0, 0.32, -0.26], [1, 0, 0], 'Stack the upper back log'),
      across('log', [0, 0.32, 0.26], [1, 0, 0], 'Stack the upper front log'),
      across('log', [-0.26, 0.32, 0], [0, 0, 1], 'Notch the upper left log'),
      across('log', [0.26, 0.32, 0], [0, 0, 1], 'Notch the upper right log, and peg the corners'),
    ],
    howTo: [
      '1–4. Lay four logs in a notched square on the ground.',
      '5–8. Drive four short-rail corner stakes inside the corners to hold the walls straight.',
      '9–12. Stack and notch the second course of four logs around the stakes, and peg the corners.',
    ],
    news: 'A garden planter, made by your own hands',
  },
  cross_stool: {
    id: 'cross_stool',
    title: 'A stool',
    about: 'Two pairs of sticks crossed, and a log laid in the forks.',
    half: { x: 0.36, z: 0.3 },
    height: SEAT + 0.112,
    parts: [
      { material: 'stick', long: 0.9, at: [0.25, CROSS, 0], along: legAlong(1), say: 'Stand the first leg' },
      { material: 'stick', long: 0.9, at: [0.19, CROSS, 0], along: legAlong(-1), say: 'Cross the second leg over it' },
      { material: 'stick', long: 0.9, at: [-0.19, CROSS, 0], along: legAlong(1), say: 'Stand the third leg' },
      { material: 'stick', long: 0.9, at: [-0.25, CROSS, 0], along: legAlong(-1), say: 'Cross the fourth leg over it' },
      { material: 'log', at: [0, SEAT, 0], along: [1, 0, 0], say: 'Lay the log in the forks' },
    ],
    news: 'A stool, made by your own hands',
  },
  low_table: {
    id: 'low_table',
    title: 'A low table',
    about: 'Two logs on the ground, and sticks laid across them side by side.',
    half: { x: 0.47, z: 0.34 },
    height: 0.27,
    parts: [
      { material: 'log', at: [0.3, 0.112, 0], along: [0, 0, 1], say: 'Lay the first foot' },
      { material: 'log', at: [-0.3, 0.112, 0], along: [0, 0, 1], say: 'Lay the second foot' },
      ...[-0.24, -0.12, 0, 0.12, 0.24].map((z): PartDef => ({ material: 'stick', long: 0.9, at: [0, 0.224 + STICK.radius, z], along: [1, 0, 0], say: 'Lay a stick across' })),
    ],
    news: 'A table, made by your own hands',
  },
};

export const BOOKS: Record<string, BookDef> = {
  simple_furniture: { id: 'simple_furniture', title: 'Simple Furniture', plans: ['stool', 'table', 'bench', 'wall_shelf'] },
  house_and_hearth: { id: 'house_and_hearth', title: 'House & Hearth', plans: ['book_chest', 'tool_rack', 'firewood_rack', 'coat_stand'] },
  yard_and_shelter: { id: 'yard_and_shelter', title: 'Yard & Shelter', plans: ['log_fence', 'lean_to', 'wood_shed', 'planter_box'] },
};

/** How many of each material a plan takes. */
export const needsOf = (plan: PlanDef): Partial<Record<Material, number>> => {
  const needs: Partial<Record<Material, number>> = {};
  for (const part of plan.parts) needs[part.material] = (needs[part.material] ?? 0) + 1;
  return needs;
};

/** The part's turn in the thing's own space. */
export const partTurn = (part: PartDef) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(...part.along).normalize());

const BUILDS_KEY = 'spire.builds.v1';
/** Forget everything made from books. */
export function forgetBuilds(): void {
  localStorage.removeItem(BUILDS_KEY);
}

interface BuildSite {
  plan: PlanDef;
  x: number;
  z: number;
  yaw: number;
  slots: Slot[];
  blocker: Blocker | null;
}

interface Saved {
  /** 1: before the owner's drawings, when `stool` was the stool of crossed sticks (now `cross_stool`). */
  version: 1 | 2;
  sites: Array<{ plan: PlanId; x: number; z: number; yaw: number; placed: Array<LogSpecies | null> }>;
}

/** How far from the house what lies about counts as the hero's own. */
const STOCK_REACH = 45;

export interface Builds {
  /** Start choosing where a thing goes: it is shown in front of the hero until marked or let go. */
  startAiming: (plan: PlanId) => void;
  stopAiming: () => void;
  readonly aiming: PlanDef | null;
  /** Where the hero stands and faces, while aiming. Says whether it fits there. */
  aim: (x: number, z: number, faceX: number, faceZ: number) => boolean;
  /** Mark the place aimed at. Returns what to tell, or null if it does not fit there. */
  mark: () => string | null;
  siteFor: (x: number, z: number, material: Material) => Site | null;
  loosePose: (slot: Slot, side: 1 | -1, position: THREE.Vector3, turn: THREE.Quaternion) => void;
  place: (slot: Slot, side: 1 | -1, species: LogSpecies) => THREE.Object3D;
  status: (x: number, z: number) => string | null;
  /** How many of a material lie about the house, the one carried included. */
  stock: (material: Material) => number;
  /** How many of a plan have been made. */
  made: (plan: PlanId) => number;
  /** What can be sat on, of what has been made (stools, benches): see `Seat`. */
  seats: () => Seat[];
  /**
   * Things made another way that stand as made things (built small and grown by the gift: gift/smallBuild.ts).
   * Whoever made them keeps this list. They are counted by `made`, and sat on while `seat` is true.
   */
  readonly guests: Array<Seat & { seat: boolean }>;
  /** Bring back what was made, once the log models have loaded. */
  restore: () => void;
  /**
   * A piece of ground is going away with all that stands on it (the house, folded up by the gift: house.ts): every thing
   * made or being made whose middle `inside` says is on it leaves the level, and is returned with its objects for whoever
   * carries them. They are still kept in the browser, where they stood.
   */
  /**
   * Sets them down again, `dx` and `dz` from where they stood, and, with `about`, first turned `quarters` quarter turns
   * about that place (the middle of the house they stood by, as it was). (Their objects are the caller's to bring:
   * `level.group.attach`.) `solid`: their solid parts stay in the level meanwhile (a house that is only shuddering).
   */
  lift: (inside: (x: number, z: number) => boolean, solid?: boolean) => Lifted;
  setDown: (lifted: Lifted, dx: number, dz: number, about?: { x: number; z: number; quarters: number }) => void;
  update: (dt: number, focus: THREE.Vector3, carrying: Material | null) => void;
}

/** Things made, out of the level for a while (`Builds.lift`): their objects, and how many stopped the hero. */
export interface Lifted {
  sites: unknown[];
  objects: THREE.Object3D[];
  blockers: number;
}

/** Plans that are sat on. Each is sat on from either long side, along its length (local x). */
export const SEAT_PLANS: PlanId[] = ['stool', 'bench', 'cross_stool'];

/**
 * A thing made that can be sat on: where its middle is on the ground, its turn (its length along its own x), the height
 * of its top and its half size, as the plan has them (sitting.ts chooses one and where on it).
 */
export interface Seat {
  plan: PlanId;
  x: number;
  z: number;
  yaw: number;
  height: number;
  half: { x: number; z: number };
}

export interface BuildsOptions {
  save: boolean;
  logModel: (species: LogSpecies) => THREE.Object3D | null;
  onHome: (slot: Slot, news: string | null) => void;
}

const GHOST_COLOR = 0xffe2a8;
/** Half a round log, lying along x with its flat face up and the middle of that face at the origin. */
const halfLogShape = () => {
  const { length, radius } = WOOD.half_log;
  // (A cylinder's sweep starts at +z: from a quarter turn on, the half on the -z side; then that side turned down and the length along x.)
  const round = new THREE.CylinderGeometry(radius, radius, length, 14, 1, false, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
  const face = new THREE.PlaneGeometry(length, 2 * radius).rotateX(-Math.PI / 2);
  return { round, face };
};
/** The shape of a part, for its outline. */
export const ghostShape = (part: PartDef) => {
  const m = part.material;
  if (m === 'log') return new THREE.CylinderGeometry(0.112, 0.112, 0.66, 12).rotateZ(Math.PI / 2);
  if (m === 'half_log') {
    const { round } = halfLogShape();
    return round;
  }
  if (m === 'rail' || m === 'short_rail') return new THREE.BoxGeometry(partLength(part), WOOD.rail.side, WOOD.rail.side);
  return new THREE.CylinderGeometry(0.028, 0.028, partLength(part), 6).rotateZ(Math.PI / 2);
};
const BARK = 0x3f2c1c;
const SPLIT = 0x9c7a4e;

/**
 * The piece of wood itself, as it is drawn in a thing made (and by whatever else makes the same things: gift/smallBuild.ts).
 * Half logs, rails and short rails are drawn plainly for now: bark outside, new wood where they were split.
 */
export function makePart(part: PartDef, species: LogSpecies, index: number, logModel: (species: LogSpecies) => THREE.Object3D | null = () => null): THREE.Object3D {
  if (part.material === 'stick') {
    const stick = makeStick(index);
    // (The stick model is 90 cm long and 5 cm thick: a stick of the wood table is shorter and thinner.)
    stick.scale.set(partLength(part) / STICK.length, part.long ? 1 : WOOD.stick.side / 2 / STICK.radius, part.long ? 1 : WOOD.stick.side / 2 / STICK.radius);
    return stick;
  }
  if (part.material === 'half_log') {
    const { round, face } = halfLogShape();
    const piece = new THREE.Group();
    piece.add(new THREE.Mesh(round, createToonMaterial({ color: BARK })), new THREE.Mesh(face, createToonMaterial({ color: SPLIT })));
    return piece;
  }
  if (part.material === 'rail' || part.material === 'short_rail') {
    // Split faces on two sides, bark on the other two: as a quarter of a half log comes out.
    const split = createToonMaterial({ color: SPLIT });
    const bark = createToonMaterial({ color: BARK });
    return new THREE.Mesh(new THREE.BoxGeometry(partLength(part), WOOD.rail.side, WOOD.rail.side), [split, split, bark, split, bark, split]);
  }
  const model = logModel(species);
  if (model) return makeLog(model);
  return new THREE.Mesh(ghostShape(part), new THREE.MeshToonMaterial({ color: 0x7a5a3a }));
}

export function createBuilds(level: Level, options: BuildsOptions): Builds {
  const sites: BuildSite[] = [];
  const UP = new THREE.Vector3(0, 1, 0);
  const _q = new THREE.Quaternion();
  const _v = new THREE.Vector3();

  /** A point of the thing's own space, in the world. */
  const toWorld = (x: number, z: number, yaw: number, local: THREE.Vector3, out: THREE.Vector3) =>
    out.copy(local).applyAxisAngle(UP, yaw).add(_v.set(x, landHeight(x, z), z));

  /** Its parts as faint shapes, for the outline shown while choosing where it goes. */
  const outline = new THREE.Group();
  outline.name = 'Build_Outline';
  outline.visible = false;
  level.group.add(outline);
  const outlineMaterial = new THREE.MeshBasicMaterial({ color: GHOST_COLOR, transparent: true, opacity: 0.32, depthWrite: false });
  let aiming: { plan: PlanDef; x: number; z: number; yaw: number; ok: boolean } | null = null;

  const startAiming: Builds['startAiming'] = (id) => {
    const plan = PLANS[id];
    outline.clear();
    for (const part of plan.parts) {
      const mesh = new THREE.Mesh(ghostShape(part), outlineMaterial);
      mesh.position.set(...part.at);
      mesh.quaternion.copy(partTurn(part));
      outline.add(mesh);
    }
    aiming = { plan, x: 0, z: 0, yaw: 0, ok: false };
  };
  const stopAiming = () => {
    aiming = null;
    outline.visible = false;
  };

  /** Is the point inside this site's ground, grown by `margin`? */
  const insideSite = (site: { plan: PlanDef; x: number; z: number; yaw: number }, px: number, pz: number, margin: number) => {
    const [dx, dz] = [px - site.x, pz - site.z];
    const [c, s] = [Math.cos(site.yaw), Math.sin(site.yaw)];
    // (Into the thing's own space: the turn about y undone.)
    const u = c * dx - s * dz;
    const v = s * dx + c * dz;
    return Math.abs(u) < site.plan.half.x + margin && Math.abs(v) < site.plan.half.z + margin;
  };

  /** Does a thing of this plan fit here: on dry ground on the top, clear of everything solid, of the doorway and of other things being made? */
  const fits = (plan: PlanDef, x: number, z: number, yaw: number) => {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    for (let u = -plan.half.x; u <= plan.half.x + 1e-6; u += plan.half.x / 3) {
      for (let v = -plan.half.z; v <= plan.half.z + 1e-6; v += plan.half.z / 3) {
        const px = x + c * u + s * v;
        const pz = z - s * u + c * v;
        if (shoreAt(px, pz) < 0.4) return false;
        // (The doorway, wherever the house stands and whichever way it is turned.)
        const [hx, hz] = inHouse(px, pz);
        if (!HOUSE_AT.away && Math.abs(hx) < HOUSE.door + 0.35 && Math.abs(hz - HOUSE.halfZ) < 0.9) return false;
        for (const b of level.blockers) {
          if (b.y1 <= 0.05) continue;
          if (b.round !== undefined) {
            if (Math.hypot(px - (b.x0 + b.x1) / 2, pz - (b.z0 + b.z1) / 2) < b.round + 0.04) return false;
          } else if (px > b.x0 - 0.04 && px < b.x1 + 0.04 && pz > b.z0 - 0.04 && pz < b.z1 + 0.04) return false;
        }
        for (const site of sites) if (!site.blocker && insideSite(site, px, pz, 0.1)) return false;
      }
    }
    return true;
  };

  const aim: Builds['aim'] = (x, z, fx, fz) => {
    if (!aiming) return false;
    const f = Math.hypot(fx, fz) || 1;
    const ahead = 0.55 + aiming.plan.half.z;
    aiming.x = x + (fx / f) * ahead;
    aiming.z = z + (fz / f) * ahead;
    // Its own z the way the hero faces.
    aiming.yaw = Math.atan2(fx, fz);
    aiming.ok = fits(aiming.plan, aiming.x, aiming.z, aiming.yaw);
    outline.position.set(aiming.x, landHeight(aiming.x, aiming.z), aiming.z);
    outline.rotation.set(0, aiming.yaw, 0);
    outline.visible = aiming.ok;
    return aiming.ok;
  };

  const newSite = (plan: PlanDef, x: number, z: number, yaw: number): BuildSite => {
    const site: BuildSite = { plan, x, z, yaw, slots: [], blocker: null };
    _q.setFromAxisAngle(UP, yaw);
    for (const part of plan.parts) {
      const home = toWorld(x, z, yaw, new THREE.Vector3(...part.at), new THREE.Vector3());
      const turn = _q.clone().multiply(partTurn(part));
      const ghost = new THREE.Mesh(ghostShape(part), new THREE.MeshBasicMaterial({ color: GHOST_COLOR, transparent: true, opacity: 0, depthWrite: false }));
      ghost.position.copy(home);
      ghost.quaternion.copy(turn);
      ghost.visible = false;
      level.group.add(ghost);
      site.slots.push({ step: 'build', material: part.material, at: home.clone(), home, turn, species: null, driven: 0, since: 0, side: 1, object: null, becomes: null, ghost });
    }
    sites.push(site);
    return site;
  };

  const mark: Builds['mark'] = () => {
    if (!aiming?.ok) return null;
    const { plan, x, z, yaw } = aiming;
    newSite(plan, x, z, yaw);
    stopAiming();
    save();
    const needs = needsOf(plan);
    const list = (Object.keys(needs) as Material[]).map((m) => `${needs[m]} ${m}${needs[m]! > 1 ? 's' : ''}`).join(' and ');
    return `${plan.title} · bring ${list}`;
  };

  const siteOf = (slot: Slot) => sites.find((s) => s.slots.includes(slot)) ?? null;
  const nextOf = (site: BuildSite) => site.slots.find((s) => !s.species) ?? null;
  const finished = (site: BuildSite) => site.slots.every((s) => s.driven === 1);

  const siteFor: Builds['siteFor'] = (x, z, material) => {
    let best: Site | null = null;
    let bestWay = 2.2;
    for (const site of sites) {
      const slot = nextOf(site);
      if (!slot || slot.material !== material) continue;
      const toward = new THREE.Vector2(slot.home.x - x, slot.home.z - z);
      const way = toward.length();
      if (way > bestWay) continue;
      if (way < 1e-3) toward.set(0, -1);
      toward.normalize();
      const close = 0.45;
      const stand = new THREE.Vector2(slot.home.x, slot.home.z).addScaledVector(toward, -close);
      bestWay = way;
      best = { slot, side: 1, stand, close, toward, low: slot.at.y < 0.7, climb: false, say: site.plan.parts[site.slots.indexOf(slot)].say };
    }
    return best;
  };

  const loosePose: Builds['loosePose'] = (slot, _side, position, turn) => {
    position.copy(slot.at);
    position.y += 0.05;
    turn.copy(slot.turn);
  };
  const _loose = new THREE.Vector3();
  const _turn = new THREE.Quaternion();
  const pose = (slot: Slot) => {
    if (!slot.object) return;
    loosePose(slot, slot.side, _loose, _turn);
    const k = slot.driven ** 2;
    slot.object.position.lerpVectors(_loose, slot.home, k);
    slot.object.quaternion.copy(_turn).slerp(slot.turn, k);
  };

  const newPart = (part: PartDef, species: LogSpecies, index: number): THREE.Object3D => makePart(part, species, index, options.logModel);

  const place: Builds['place'] = (slot, side, species) => {
    const site = siteOf(slot);
    const index = site ? site.slots.indexOf(slot) : 0;
    const object = newPart(site ? site.plan.parts[index] : { material: slot.material, at: [0, 0, 0], along: [1, 0, 0], say: '' }, species, index);
    object.traverse((child) => ((child as THREE.Mesh).castShadow = true));
    level.group.add(object);
    Object.assign(slot, { species, side, object, driven: 0, since: 0 });
    pose(slot);
    slot.ghost.visible = false;
    save();
    return object;
  };

  /** A thing made: it stops the hero from here on. */
  const stand = (site: BuildSite) => {
    if (site.blocker) return;
    const [c, s] = [Math.cos(site.yaw), Math.sin(site.yaw)];
    const hx = Math.abs(c) * site.plan.half.x + Math.abs(s) * site.plan.half.z;
    const hz = Math.abs(s) * site.plan.half.x + Math.abs(c) * site.plan.half.z;
    site.blocker = { x0: site.x - hx, x1: site.x + hx, z0: site.z - hz, z1: site.z + hz, y0: 0, y1: site.plan.height };
    level.blockers.push(site.blocker);
  };

  const status: Builds['status'] = (x, z) => {
    let best: BuildSite | null = null;
    let bestWay = 4;
    for (const site of sites) {
      if (site.blocker) continue;
      const way = Math.hypot(site.x - x, site.z - z);
      if (way < bestWay) [best, bestWay] = [site, way];
    }
    if (!best) return null;
    const next = nextOf(best);
    if (!next) return null;
    const i = best.slots.indexOf(next);
    return `${best.plan.title} · step ${i + 1} of ${best.slots.length}: ${best.plan.parts[i].say.toLowerCase()}`;
  };

  const stock: Builds['stock'] = (material) => {
    let n = 0;
    for (const u of level.usables) if (u.kind === 'carry' && u.material === material && Math.hypot(u.x - HOUSE_AT.x, u.z - HOUSE_AT.z) < STOCK_REACH) n++;
    return n;
  };

  const guests: Builds['guests'] = [];
  const made: Builds['made'] = (id) => sites.filter((s) => s.plan.id === id && s.blocker).length + guests.filter((g) => g.plan === id).length;
  // (A site is finished when it has its blocker: what is made stands in the hero's way.)
  const seats: Builds['seats'] = () =>
    sites
      .filter((s) => s.blocker && SEAT_PLANS.includes(s.plan.id))
      .map((s): Seat => ({ plan: s.plan.id, x: s.x, z: s.z, yaw: s.yaw, height: s.plan.height, half: s.plan.half }))
      .concat(guests.filter((g) => g.seat && SEAT_PLANS.includes(g.plan)));

  const save = () => {
    if (!options.save) return;
    const kept: Saved = { version: 2, sites: [...sites, ...gone].map((s) => ({ plan: s.plan.id, x: s.x, z: s.z, yaw: s.yaw, placed: s.slots.map((slot) => slot.species) })) };
    try {
      localStorage.setItem(BUILDS_KEY, JSON.stringify(kept));
    } catch {
      // Storage can be full or switched off: what is made then lasts as long as the page.
    }
  };

  const restore: Builds['restore'] = () => {
    if (!options.save) return;
    try {
      const kept = JSON.parse(localStorage.getItem(BUILDS_KEY) ?? 'null') as Saved | null;
      if (kept?.version !== 1 && kept?.version !== 2) return;
      for (const s of kept.sites) {
        const plan = PLANS[kept.version === 1 && s.plan === 'stool' ? 'cross_stool' : s.plan];
        if (!plan) continue;
        const site = newSite(plan, s.x, s.z, s.yaw);
        site.slots.forEach((slot, i) => {
          const species = s.placed[i];
          if (!species) return;
          place(slot, 1, species);
          slot.driven = 1;
          pose(slot);
        });
        if (finished(site)) stand(site);
      }
    } catch {
      // Unreadable: nothing made yet.
    }
  };

  /** Sites lifted out of the level (`lift`): kept in the browser still, where they stood. */
  const gone: BuildSite[] = [];
  const lift: Builds['lift'] = (inside, solid = false) => {
    const lifted: Lifted = { sites: [], objects: [], blockers: 0 };
    for (const site of sites.filter((s) => inside(s.x, s.z))) {
      sites.splice(sites.indexOf(site), 1);
      gone.push(site);
      lifted.sites.push(site);
      const i = site.blocker && !solid ? level.blockers.indexOf(site.blocker) : -1;
      if (i >= 0) {
        level.blockers.splice(i, 1);
        lifted.blockers++;
      }
      for (const slot of site.slots) {
        slot.ghost.visible = false;
        lifted.objects.push(slot.ghost);
        if (slot.object) lifted.objects.push(slot.object);
      }
    }
    return lifted;
  };
  const setDown: Builds['setDown'] = (lifted, dx, dz, about) => {
    const q = about ? about.quarters : 0;
    const move = (p: { x: number; z: number }) => {
      const [x, z] = about ? turnedBy(q, p.x - about.x, p.z - about.z) : [p.x, p.z];
      p.x = x + (about?.x ?? 0) + dx;
      p.z = z + (about?.z ?? 0) + dz;
    };
    _q.setFromAxisAngle(UP, (q * Math.PI) / 2);
    for (const site of lifted.sites as BuildSite[]) {
      const i = gone.indexOf(site);
      if (i < 0) continue;
      gone.splice(i, 1);
      move(site);
      site.yaw += (q * Math.PI) / 2;
      for (const slot of site.slots) {
        for (const p of [slot.at, slot.home]) move(p);
        slot.turn.premultiply(_q);
      }
      if (site.blocker) {
        // (Its box again where it stands now, as `stand` makes it; put back unless it never left.)
        const was = site.blocker;
        site.blocker = null;
        stand(site);
        Object.assign(was, site.blocker);
        level.blockers.splice(level.blockers.indexOf(site.blocker!), 1);
        site.blocker = was;
        if (!level.blockers.includes(was)) level.blockers.push(was);
      }
      sites.push(site);
    }
    lifted.sites.length = 0;
    save();
  };

  let time = 0;
  const update: Builds['update'] = (dt, focus, carrying) => {
    time += dt;
    for (const site of sites) {
      for (const slot of site.slots) {
        if (!slot.species || slot.driven === 1) continue;
        slot.since += dt;
        slot.driven = THREE.MathUtils.clamp((slot.since - 0.06) / 0.17, 0, 1);
        pose(slot);
        if (slot.driven < 1) continue;
        const done = finished(site);
        if (done) stand(site);
        options.onHome(slot, done ? site.plan.news : null);
      }
      // The whole thing faintly, as in the book's drawing; the next step plainly, and plainer still to someone bringing it.
      const next = nextOf(site);
      const near = 1 - THREE.MathUtils.smoothstep(Math.hypot(focus.x - site.x, focus.z - site.z), 3, 9);
      for (const slot of site.slots) {
        let strength = 0;
        if (!slot.species) {
          if (slot === next) strength = carrying === slot.material ? 0.42 + 0.14 * Math.sin(time * 4) : 0.22 * near;
          else strength = 0.07 * near;
        }
        slot.ghost.visible = strength > 0.005;
        (slot.ghost.material as THREE.MeshBasicMaterial).opacity = strength;
      }
    }
  };

  return {
    startAiming,
    stopAiming,
    get aiming() {
      return aiming?.plan ?? null;
    },
    aim,
    mark,
    siteFor,
    loosePose,
    place,
    status,
    stock,
    made,
    seats,
    guests,
    restore,
    lift,
    setDown,
    update,
  };
}

/** The first book, on a shelf over the bed, where whoever lived here left it. `inside` gives it the house's cut-away. */
export function shelfWithBook(level: Level, house: THREE.Group, inside: (object: THREE.Object3D) => void): Usable {
  const shelf = new THREE.Group();
  shelf.name = 'House_BookShelf';
  // On the west wall, over the bed.
  const wallFace = -HOUSE.halfX + 0.12;
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.62), new THREE.MeshToonMaterial({ color: 0x8a6a46 }));
  board.position.set(wallFace + 0.12, 1.24, -0.75);
  shelf.add(board);
  for (const z of [-0.98, -0.52]) {
    const peg = makeStick(z > -0.7 ? 1 : 2);
    peg.scale.set(0.24, 1.2, 1.2);
    peg.position.set(wallFace + 0.1, 1.2, z);
    shelf.add(peg);
  }
  // The books stand along the shelf, spines out into the room so their titles can be read.
  const shelfBooks: Array<{ id: keyof typeof BOOKS; z: number }> = [
    { id: 'simple_furniture', z: -0.98 + BOOK.thickness / 2 },
    { id: 'house_and_hearth', z: -0.75 },
    { id: 'yard_and_shelter', z: -0.52 - BOOK.thickness / 2 },
  ];
  let firstUsable!: Usable;
  for (const entry of shelfBooks) {
    const def = BOOKS[entry.id];
    const book = createBookModel(def.title).object;
    book.rotation.y = Math.PI; // (its spine, on its own left, turned to face away from the wall)
    book.position.set(wallFace + 0.02 + BOOK.width / 2, 1.2575, entry.z);
    shelf.add(book);
    const usable: Usable = { kind: 'book', label: def.title, book: def.id, x: house.position.x + book.position.x, z: house.position.z + book.position.z, radius: 0.11, height: 1.37 };
    level.usables.push(usable);
    if (!firstUsable) firstUsable = usable;
  }
  shelf.traverse((child) => ((child as THREE.Mesh).castShadow = true));
  inside(shelf);
  house.add(shelf);
  return firstUsable;
}
