import * as THREE from 'three';
import type { Feature, FeatureDef, World } from '../features';
import { PLOT } from '../home/house';
import { landHeight, shoreAt } from '../world/land';
import { FOREST, HOUSE, HOUSE_AT, inHouse, turnedBy } from '../world/level';
import { inOutcrop } from '../world/outcropPlace';
import { heldGift } from './gift';
import { pocketGlow } from './pocketGlow';
import { aimedNow, giftOffers } from './sizeGift';
import type { Sizeable } from './sizeable';
import { madeRooms } from './smallBuild';
import { classRank, type Change, type Size } from './sizing';

/**
 * The house in his pocket: the last step of the gift's journey (docs/size-gift.md, "The house in his pocket").
 *
 * - With REACH at the house's class, standing outside it and aiming at it, **Z** folds the whole house up: the pop, slower
 *   and grander (`SECONDS`), down to a toy that rides by his shoulder. With it go its walls, door, bed, fire, workbench,
 *   chopping block, the books on their shelf, the ladder, and what was made from a book on its ground (home/house.ts
 *   `takeAway`). Where it stood is bare earth.
 * - Carrying it, a faint outline of its ground lies ahead of him: pale where it would fit, red where it would not (a
 *   slope, water, a tree, a boulder, an animal, the thicket). **X** there sets it down full size. A house whose repairs
 *   are all done is set down facing him, its door toward where he stands, by quarter turns (the level's boxes are
 *   square to the land); one still being repaired keeps its door to the south (house.ts `turns` says why).
 * - With it go the things built small and grown that stand on its ground (smallBuild.ts), and where it stands the low
 *   growth of the woods is cleared (forest.ts `clearGround`) and comes back where it stood.
 * - Where it stands, or that it is folded up, is kept in the browser (house.ts `PLACE_KEY`).
 * - Short of that REACH it is as every overreach: one class short it shrinks for a moment and snaps back, two short it
 *   shudders, and he staggers. Under `FROM_REACH` it is not offered at all, so nobody new to the gift is troubled by it.
 *
 * The aim, the keys, the ring, the word, the sound, the stagger and the training are sizeGift.ts's: the house is one
 * more thing offered to it. What is its own is here: it does not run on HOLD (folded, it stays folded), it is shrunk far
 * further than `small`, and growing it is a matter of where.
 *
 * Scripts: `__GAME__.features.houseGift` (`state()`, `fits(x, z)`, `ahead()`, `find(far)`).
 */

const ID = 'house';
/** The toy's size beside the house: its 4.7 m of wall are 40 cm. (Until round 3 they were 23 cm, a speck at the game's camera distance.) */
const TOY = 0.085;
/** Seconds of folding up, and of growing again. */
export const HOUSE_SECONDS = 1.2;
/** The REACH from which the house can be aimed at (two classes short: it shudders and refuses). */
const FROM_REACH = 4;
/** How near its walls he must stand to aim at it, and how far before him the near edge of its ground is laid. */
const NEAR = 3;
const AHEAD = 1;
/** Released within this of where it was first built, it stands exactly there again. */
const HOME_SNAP = 0.9;
/** How far from level, in metres, the ground under it may be: it stands at the height of the woods' floor. */
const LEVEL = 0.06;
const SHOULDER = { side: 0.6, up: 1.46, back: 0.1 };
/** How long an answer to "does it fit ahead" is good for while he stands still, in seconds: an animal can walk onto the place. */
const FITS_FOR = 0.25;
const COLOUR = { fits: 0xf4f1e4, not: 0xd9523c };

const PLOT_MID = { x: (PLOT.x0 + PLOT.x1) / 2, z: (PLOT.z0 + PLOT.z1) / 2 };
const PLOT_HALF = { x: (PLOT.x1 - PLOT.x0) / 2, z: (PLOT.z1 - PLOT.z0) / 2 };
/** Its ground about the middle of its floor, turned by `q` quarter turns: still square to the land. */
const plotOf = (q: number) => {
  const [ax, az] = turnedBy(q, PLOT.x0, PLOT.z0);
  const [bx, bz] = turnedBy(q, PLOT.x1, PLOT.z1);
  return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
};
const QUARTER = Math.PI / 2;

/**
 * Its scale through folding and through growing, `u` from 0 to 1. Not the gift's own pop (sizing.ts `popBetween`), which
 * passes its size by 18% of the way in ratio: over a change of twenty times that is a house 1.7 times its size.
 * Folding, it swells a twentieth first, as a breath drawn, and then goes down ever faster in ratio. Growing, it comes up
 * to its size three quarters of the way through, passes it by 7%, and settles.
 */
const swell = (u: number, from: number, to: number, by: number) => 1 + by * Math.sin(Math.PI * Math.min(1, Math.max(0, (u - from) / (to - from))));
export const foldScale = (u: number): number => TOY ** (u * u * (3 - 2 * u)) * swell(u, 0, 0.3, 0.05);
export const growScale = (u: number): number => TOY ** ((1 - Math.min(1, u / 0.75)) ** 3) * swell(u, 0.55, 1, 0.07);

export interface HouseGiftApi {
  /** `standing`, `folding`, `folded`, `growing`, or `shudder` (asked past his reach); where it stands; the counts of the last fold and release; and the way he faces. */
  state(): Record<string, unknown>;
  /** Would the house fit with the middle of its floor here, turned `q` quarter turns (left out: as built)? And if not, why not. */
  fits(x: number, z: number, q?: number): { ok: boolean; why: string | null };
  /** Where the middle of its floor would go if released now, how it would be turned, and whether it fits. */
  ahead(): { x: number; z: number; q: number; ok: boolean; why: string | null };
  /** For a check: the nearest place it fits at least `far` metres from where it stands (or stood), searched on a grid. */
  find(far: number): { x: number; z: number } | null;
}

/** A soft patch of bare earth, darker in the middle. */
function earthTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  let luck = 7;
  const rand = () => (luck = (luck * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    const [x, y] = [14 + rand() * 100, 14 + rand() * 100];
    const r = 6 + rand() * 12;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = rand() < 0.5 ? '92,78,58' : '74,62,46';
    g.addColorStop(0, `rgba(${tone},0.5)`);
    g.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function create(world: World) {
  const held = heldGift();
  const offers = giftOffers();
  if (!held || !offers) throw new Error('the gift and sizeGift features must come before houseGift in featureList.ts');
  const { gift } = held;
  const { house, level, hero } = world;
  const model = house.model;
  const rooms = madeRooms();

  type State = 'standing' | 'folding' | 'folded' | 'growing' | 'shudder';
  let state: State = 'standing';
  /** Seconds into folding or growing. */
  let t = 0;
  /** The scale the gift gives it (a shudder, a moment's shrinking): its own while it is asked past his reach. */
  let k = 1;
  /** Where it was taken from, and where it is being set down. */
  const from = { x: HOUSE_AT.x, z: HOUSE_AT.z };
  const target = { x: HOUSE_AT.x, z: HOUSE_AT.z, q: 0 };
  let started = false;
  let lastFold: unknown = null;
  let lastRelease: unknown = null;
  let foldSeconds = 0;

  // ----- Where it fits -----
  let fitsAsked = 0;
  const fits: HouseGiftApi['fits'] = (x, z, q = 0) => {
    fitsAsked++;
    const plot = plotOf(q);
    const [x0, x1, z0, z1] = [x + plot.x0, x + plot.x1, z + plot.z0, z + plot.z1];
    const inside = (px: number, pz: number, margin: number) => px > x0 - margin && px < x1 + margin && pz > z0 - margin && pz < z1 + margin;
    if (inside(hero.x, hero.z, 0.3)) return { ok: false, why: 'he stands there' };
    for (let px = x0; px <= x1 + 1e-6; px += (x1 - x0) / 14) {
      for (let pz = z0; pz <= z1 + 1e-6; pz += (z1 - z0) / 12) {
        if (Math.hypot(px - FOREST.x, pz - FOREST.z) > 47) return { ok: false, why: 'the thicket' };
        if (Math.abs(landHeight(px, pz)) > LEVEL) return { ok: false, why: 'not level' };
        if (shoreAt(px, pz) < 0.4) return { ok: false, why: 'water' };
        if (inOutcrop(px, pz, 0.4)) return { ok: false, why: 'the rock' };
      }
    }
    for (const b of level.blockers) {
      if (b.y1 <= 0.05 || b.y0 > 3) continue;
      if (b.round !== undefined) {
        const [mx, mz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
        // (The nearest point of its ground to the round thing's middle.)
        if (Math.hypot(mx - Math.min(x1, Math.max(x0, mx)), mz - Math.min(z1, Math.max(z0, mz))) < b.round) return { ok: false, why: 'something stands there' };
      } else if (b.x1 > x0 && b.x0 < x1 && b.z1 > z0 && b.z0 < z1) return { ok: false, why: 'something stands there' };
    }
    for (const tree of level.trees) if (inside(tree.x, tree.z, tree.radius)) return { ok: false, why: 'a tree' };
    for (const bush of world.forest.fruitBushes) if (inside(bush.x, bush.z, 0.5)) return { ok: false, why: 'a fruit bush' };
    for (const herd of world.herds) for (const one of herd.list) if (one.object.visible && inside(one.body.x, one.body.z, one.body.radius + 0.2)) return { ok: false, why: 'an animal' };
    return { ok: true, why: null };
  };
  /**
   * How it would be turned, set down now: its door toward him, to the nearest quarter turn. (He faces north: as built,
   * 0. West: its door to the east, 1. South: 2. East: 3.) It keeps to a turn until he has plainly turned to another,
   * so that the outline does not flick between two at a diagonal. A house not yet whole is not turned.
   */
  let quarter = 0;
  const quarterNow = (): number => {
    if (!house.turns) return (quarter = house.turn);
    const f = world.facing();
    const want = Math.abs(f.y) >= Math.abs(f.x) ? (f.y < 0 ? 0 : 2) : f.x < 0 ? 1 : 3;
    if (want !== quarter && Math.max(Math.abs(f.x), Math.abs(f.y)) > 1.2 * Math.min(Math.abs(f.x), Math.abs(f.y))) quarter = want;
    return quarter;
  };
  /** The middle of its floor, were it released now: its ground's near edge a metre before him. */
  const ahead = (): { x: number; z: number; q: number } => {
    const f = world.facing();
    const q = quarterNow();
    const plot = plotOf(q);
    const far = (Math.abs(f.x) * (plot.x1 - plot.x0)) / 2 + (Math.abs(f.y) * (plot.z1 - plot.z0)) / 2 + AHEAD + hero.radius;
    const [x, z] = [hero.x + f.x * far - (plot.x0 + plot.x1) / 2, hero.z + f.y * far - (plot.z0 + plot.z1) / 2];
    // (Near enough to where it was first built, and turned as it was built, it goes back onto its own old ground exactly.)
    return q === 0 && Math.hypot(x - HOUSE.x, z - HOUSE.z) < HOME_SNAP ? { x: HOUSE.x, z: HOUSE.z, q } : { x, z, q };
  };
  /**
   * Whether it fits ahead, for the outline's colour: asked again only when the place ahead has moved, or after
   * `FITS_FOR` seconds. (Until round 3 it was asked every frame he carried it: 195 heights of the land, every blocker
   * and every tree, 140 microseconds a frame.) X asks afresh.
   */
  const lastFit = { x: NaN, z: NaN, q: -1, at: -1, ok: false, why: null as string | null };
  const fitsAhead = (a: { x: number; z: number; q: number }) => {
    if (a.q !== lastFit.q || Math.abs(a.x - lastFit.x) + Math.abs(a.z - lastFit.z) > 0.02 || clock - lastFit.at > FITS_FOR) Object.assign(lastFit, a, fits(a.x, a.z, a.q), { at: clock });
    return lastFit;
  };
  const find: HouseGiftApi['find'] = (far) => {
    let best: { x: number; z: number } | null = null;
    let bestWay = Infinity;
    for (let x = FOREST.x - 46; x <= FOREST.x + 46; x += 0.5) {
      for (let z = FOREST.z - 46; z <= FOREST.z + 46; z += 0.5) {
        const way = Math.hypot(x - from.x, z - from.z);
        if (way < far || way >= bestWay || !fits(x, z, house.turn).ok) continue;
        [best, bestWay] = [{ x, z }, way];
      }
    }
    return best;
  };

  // ----- The marks: the outline of its ground ahead, and the bare earth it leaves -----
  const frame = (() => {
    const quads: Array<[number, number, number, number]> = [];
    const w = 0.07;
    quads.push([PLOT.x0, PLOT.x1, PLOT.z0, PLOT.z0 + w], [PLOT.x0, PLOT.x1, PLOT.z1 - w, PLOT.z1], [PLOT.x0, PLOT.x0 + w, PLOT.z0, PLOT.z1], [PLOT.x1 - w, PLOT.x1, PLOT.z0, PLOT.z1]);
    // The walls within, thinner, and the doorway: a sill out from it, so that he sees which way the door will be.
    const [hx, hz, t2] = [HOUSE.halfX, HOUSE.halfZ, 0.035];
    quads.push([-hx, hx, -hz, -hz + t2], [-hx, -hx + t2, -hz, hz], [hx - t2, hx, -hz, hz], [-hx, -HOUSE.door, hz - t2, hz], [HOUSE.door, hx, hz - t2, hz]);
    quads.push([-HOUSE.door, HOUSE.door, hz + 0.1, hz + 0.75]);
    const position: number[] = [];
    for (const [x0, x1, z0, z1] of quads) position.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: COLOUR.fits, transparent: true, opacity: 0, depthWrite: false, fog: true }));
    mesh.name = 'House_Outline';
    mesh.renderOrder = 2;
    mesh.visible = false;
    mesh.frustumCulled = false;
    return mesh;
  })();
  world.scene.add(frame);
  let frameShown = 0;

  const earth = new THREE.MeshLambertMaterial({ map: earthTexture(), transparent: true, depthWrite: false });
  const patch = (name: string) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * PLOT_HALF.x + 0.9, 2 * PLOT_HALF.z + 0.9).rotateX(-Math.PI / 2), earth);
    mesh.name = name;
    mesh.renderOrder = 1;
    mesh.receiveShadow = true;
    mesh.visible = false;
    world.scene.add(mesh);
    return mesh;
  };
  /** The earth where it was first built, shown whenever it does not stand there; and the earth under it elsewhere (or where it was last taken from). */
  const yardPatch = patch('House_YardPatch');
  const underPatch = patch('House_UnderPatch');
  yardPatch.position.set(HOUSE.x + PLOT_MID.x, 0.03, HOUSE.z + PLOT_MID.z);
  const asBuilt = () => HOUSE_AT.turn === 0 && Math.abs(HOUSE_AT.x - HOUSE.x) + Math.abs(HOUSE_AT.z - HOUSE.z) < 0.01;
  const patches = () => {
    const atHome = asBuilt();
    yardPatch.visible = !atHome || HOUSE_AT.away;
    underPatch.visible = !atHome;
    const [mx, mz] = turnedBy(HOUSE_AT.turn, PLOT_MID.x, PLOT_MID.z);
    underPatch.position.set(HOUSE_AT.x + mx, 0.03, HOUSE_AT.z + mz);
    underPatch.rotation.y = HOUSE_AT.turn * QUARTER;
  };

  // ----- The low growth under it: cleared where it stands, and back where it stood -----
  let cleared = { cleared: 0, back: 0 };
  /** (Where it was first built nothing grows indoors, and what grows by its walls there is left as it always was.) */
  const clearUnder = (x: number, z: number, q: number) => {
    const plot = plotOf(q);
    const m = 0.2;
    cleared = world.forest.clearGround('house', asBuiltAt(x, z, q) ? null : (px, pz) => px > x + plot.x0 - m && px < x + plot.x1 + m && pz > z + plot.z0 - m && pz < z + plot.z1 + m);
  };
  const asBuiltAt = (x: number, z: number, q: number) => q === 0 && Math.abs(x - HOUSE.x) + Math.abs(z - HOUSE.z) < 0.01;

  // ----- What rides with it: the things built small and grown that stand on its ground (smallBuild.ts) -----
  interface Rider {
    id: string;
    root: THREE.Object3D;
    /** Where it stands and how it is turned, in the house's own space. */
    lx: number;
    lz: number;
    yaw: number;
    /** Out of the level (a true fold), or only shuddering where it stands, to be put back exactly. */
    lifted: boolean;
    was: { position: THREE.Vector3; turn: THREE.Quaternion; scale: THREE.Vector3 };
  }
  let riders: Rider[] = [];
  const takeRiders = (lifting: boolean) => {
    riders = [];
    for (const p of rooms?.grown() ?? []) {
      const [lx, lz] = inHouse(p.x, p.z);
      if (!(lx > PLOT.x0 && lx < PLOT.x1 && lz > PLOT.z0 && lz < PLOT.z1)) continue;
      const root = lifting ? rooms!.lift(p.id) : rooms!.object(p.id);
      if (!root) continue;
      riders.push({ id: p.id, root, lx, lz, yaw: p.yaw - HOUSE_AT.turn * QUARTER, lifted: lifting, was: { position: root.position.clone(), turn: root.quaternion.clone(), scale: root.scale.clone() } });
      model.attach(root);
    }
  };
  const landRiders = () => {
    for (const r of riders) {
      if (r.lifted) {
        const [x, z] = turnedBy(HOUSE_AT.turn, r.lx, r.lz);
        rooms!.setDown(r.id, HOUSE_AT.x + x, HOUSE_AT.z + z, r.yaw + HOUSE_AT.turn * QUARTER);
      } else {
        level.group.attach(r.root);
        r.root.position.copy(r.was.position);
        r.root.quaternion.copy(r.was.turn);
        r.root.scale.copy(r.was.scale);
      }
    }
    riders = [];
  };

  // ----- What it is to the gift -----
  const thing: Sizeable = {
    id: ID,
    object: model,
    klass: 'house',
    living: false,
    strength: 0,
    get scale() {
      return k;
    },
    get mass() {
      return 4000 * k ** 3;
    },
    // (For the aim: to its walls where it stands; folded up, the half of its ground that lies toward him.)
    get radius() {
      return state === 'folded' ? Math.min(PLOT_HALF.x, PLOT_HALF.z) : 2.3;
    },
    get height() {
      return state === 'folded' ? 1.7 : 3.1;
    },
    pace: 1,
    tough: 1,
    // (Folded, it is its own: it takes no place among the things he holds, and lets go of none of them.)
    apart: true,
    setScale(to: number) {
      if (to > 0 && Number.isFinite(to)) k = to;
    },
  };
  const reach = () => Math.floor(gift.training.reach + 1e-9);
  const outside = (margin: number) => {
    const [lx, lz] = inHouse(hero.x, hero.z);
    return Math.abs(lx) > HOUSE.halfX + margin || Math.abs(lz) > HOUSE.halfZ + margin;
  };
  const here = () => {
    if (!house.loaded) return false;
    if (state === 'folded') return true;
    // Standing: aimed at from outside and close by, and only by one who is near to it in training. (Indoors he aims at what is in the room.)
    return state === 'standing' && reach() >= FROM_REACH && !house.busy && hero.y < 0.05 && outside(0.2) && !outside(NEAR);
  };
  const _at = { x: 0, z: 0 };
  const at = () => {
    if (state !== 'folded') return HOUSE_AT;
    const a = ahead();
    const [mx, mz] = turnedBy(a.q, PLOT_MID.x, PLOT_MID.z);
    _at.x = a.x + mx;
    _at.z = a.z + mz;
    return _at;
  };
  /** Asked just before the gift is: smaller only where it stands, bigger only folded up and where it fits. */
  const before = (to: Size): boolean => {
    if (state === 'standing') return to === 'small' && here();
    if (state !== 'folded' || to !== 'big') return false;
    const a = ahead();
    if (!fits(a.x, a.z, a.q).ok) return false;
    Object.assign(target, a);
    return true;
  };
  offers.offer(thing, 3, at, here, { before });

  // ----- By his shoulder -----
  const shoulder = new THREE.Vector3();
  const rides = new THREE.Vector3();
  const shoulderNow = (out: THREE.Vector3) => {
    const f = world.facing();
    return out.set(hero.x + f.y * SHOULDER.side - f.x * SHOULDER.back, hero.y + SHOULDER.up, hero.z - f.x * SHOULDER.side - f.y * SHOULDER.back);
  };
  const smooth = (u: number, a: number, b: number) => THREE.MathUtils.smoothstep(u, a, b);
  let clock = 0;

  /**
   * Out of the level and into one object. `solid`: only for a moment (asked past his reach): its walls and what else
   * stops a body stay in the level, so that nobody comes to stand where they will be again; and what rides with it is
   * not lifted either.
   */
  const fold = (solid = false) => {
    const moved = house.takeAway(solid);
    if (!moved) return false;
    Object.assign(from, { x: HOUSE_AT.x, z: HOUSE_AT.z });
    takeRiders(!solid);
    lastFold = { ...moved, grown: riders.length, solid };
    return true;
  };
  const glow = pocketGlow(world.scene, 'House_Glow');
  let glowing = 0;
  const _glowAt = new THREE.Vector3();
  let turnFrom = 0;
  let turnBy = 0;
  /** A change of the gift's that is not a true fold or release (asked past his reach): seen once. */
  let seen: Change | null = null;

  const feature: Feature = {
    hideInMirror: [frame, glow.sprite],
    update: ({ dt, hitstop }) => {
      if (!house.loaded) return;
      if (!started) {
        started = true;
        // Folded up when this browser was last left: it is with him still. But only if the gift he has now could set it
        // down: with what he trained lost from this browser and the house's place kept, X would be refused for ever and
        // the house never stand again (scripts/runs/size-recheck.js found it so). It then stands where it was taken
        // from, and that is what is kept. (`?houseat=x,z,away` is a trial, and folds it whatever he has trained.)
        if (house.keptAway) {
          if ((reach() >= classRank('house') || world.modes.has('houseat')) && fold()) {
            state = 'folded';
            model.scale.setScalar(TOY);
            model.position.copy(shoulderNow(rides));
          } else house.keepPlace();
        }
        // Standing somewhere other than as it was built: the low growth there is cleared from under it.
        if (state === 'standing') clearUnder(HOUSE_AT.x, HOUSE_AT.z, HOUSE_AT.turn);
        quarter = house.turn;
      }
      clock += dt;
      const step = hitstop ? 0 : dt;

      // What the gift was asked, this frame (sizeGift.ts, the feature before this one).
      const c = gift.changeOf(ID);
      if (c && c !== seen && c.phase === 'out') {
        const whole = !c.overreach && c.holds > 0;
        if (state === 'standing') {
          if (whole && c.size === 'small' && fold()) {
            // Within his reach: it is folded up, and stays so. (It does not run on HOLD: the change is the house's own from here.)
            gift.keep(ID);
            house.keepPlace();
            // (What grew where it stood comes back.)
            cleared = world.forest.clearGround('house', null);
            state = 'folding';
            t = 0;
          } else if (fold(true)) {
            // Past his reach: it shrinks a moment or shudders, by the gift's own scale, and is set down where it was.
            state = 'shudder';
          }
        } else if (state === 'folded') {
          gift.keep(ID);
          if (whole && c.size === 'big') {
            const moved = house.setDown(target.x, target.z, target.q);
            lastRelease = moved && { ...moved, grown: riders.length, turn: HOUSE_AT.turn };
            house.keepPlace();
            clearUnder(HOUSE_AT.x, HOUSE_AT.z, HOUSE_AT.turn);
            // (It turns the short way round from however it was turned at his shoulder.)
            turnFrom = model.rotation.y;
            turnBy = Math.atan2(Math.sin(HOUSE_AT.turn * QUARTER - turnFrom), Math.cos(HOUSE_AT.turn * QUARTER - turnFrom));
            state = 'growing';
            t = 0;
          }
        }
        seen = gift.changeOf(ID);
        k = 1;
      }

      if (state === 'shudder') {
        model.scale.setScalar(k);
        if (!gift.changeOf(ID)) {
          house.setDown(from.x, from.z);
          house.settle();
          landRiders();
          seen = null;
          state = 'standing';
        }
      } else if (state === 'folding') {
        t += step;
        const u = Math.min(1, t / HOUSE_SECONDS);
        shoulderNow(shoulder);
        model.scale.setScalar(foldScale(u));
        model.position.set(from.x, 0, from.z).lerp(shoulder, smooth(u, 0.3, 1));
        if (u >= 1) {
          state = 'folded';
          foldSeconds = t;
          rides.copy(shoulder);
        }
      } else if (state === 'folded') {
        // It rides by his shoulder, a little behind his movement, turning slowly.
        shoulderNow(shoulder);
        rides.lerp(shoulder, 1 - Math.exp(-12 * dt));
        model.position.copy(rides);
        model.position.y += 0.02 * Math.sin(clock * 2.1);
        model.rotation.y = ((model.rotation.y + 0.5 * step + Math.PI) % (2 * Math.PI)) - Math.PI;
        model.scale.setScalar(TOY);
      } else if (state === 'growing') {
        t += step;
        const u = Math.min(1, t / HOUSE_SECONDS);
        model.scale.setScalar(growScale(u));
        model.position.copy(rides).lerp(shoulder.set(target.x, 0, target.z), smooth(u, 0, 0.4));
        model.rotation.y = turnFrom + turnBy * smooth(u, 0, 0.4);
        if (u >= 1) {
          house.settle();
          landRiders();
          world.audio.liftOrDrop(false);
          state = 'standing';
        }
      }
      patches();

      // The outline of its ground ahead of him, while he carries it and it is what he aims at.
      const shown = state === 'folded' && aimedNow() === ID;
      frameShown = Math.min(1, Math.max(0, frameShown + (shown ? dt : -dt) / 0.2));
      if (shown) {
        const a = ahead();
        frame.position.set(a.x, 0.05, a.z);
        frame.rotation.y = a.q * QUARTER;
        (frame.material as THREE.MeshBasicMaterial).color.setHex(fitsAhead(a).ok ? COLOUR.fits : COLOUR.not);
      }
      (frame.material as THREE.MeshBasicMaterial).opacity = frameShown * 0.5;
      frame.visible = frameShown > 0;

      // The light round the toy while it rides, so that it reads from the game's own camera.
      glowing = Math.min(1, Math.max(0, glowing + (state === 'folded' ? dt : -dt) / 0.3));
      glow.set(_glowAt.copy(model.position).setY(model.position.y + 1.3 * TOY), 7.4 * TOY, glowing, clock);
    },
  };
  const api: HouseGiftApi = {
    state: () => ({
      state,
      at: { x: HOUSE_AT.x, z: HOUSE_AT.z, away: HOUSE_AT.away, turn: HOUSE_AT.turn },
      turns: house.turns,
      fitsAsked,
      riders: riders.map((r) => r.id),
      cleared,
      toy: { across: 4.7 * TOY, glow: glow.sprite.visible ? glow.sprite.scale.x : 0 },
      from: { ...from },
      scale: model.scale.x,
      model: { x: model.position.x, y: model.position.y, z: model.position.z },
      foldSeconds,
      lastFold,
      lastRelease,
      outline: frame.visible ? { x: frame.position.x, z: frame.position.z, q: Math.round(frame.rotation.y / QUARTER), colour: (frame.material as THREE.MeshBasicMaterial).color.getHex() } : null,
      patches: { yard: yardPatch.visible, under: underPatch.visible },
      offered: here(),
      facing: { x: world.facing().x, z: world.facing().y },
    }),
    fits,
    ahead: () => {
      const a = ahead();
      return { ...a, ...fits(a.x, a.z, a.q) };
    },
    find,
  };
  feature.api = api;
  return feature;
}

export const houseGiftFeature: FeatureDef = {
  name: 'houseGift',
  when: (world) => !world.alone,
  create,
};
