import * as THREE from 'three';
import { controlsHeld, type Feature, type FeatureDef, type World } from '../features';
import { BENCH } from '../home/house';
import { ghostShape, makePart, needsOf, partTurn, PLANS, SEAT_PLANS, type PlanDef, type PlanId, type Seat } from '../home/builds';
import { makeStick, STICK } from '../home/sticks';
import { landHeight, restHeight } from '../world/land';
import { blocked, HOUSE_AT, turnedBy, type Blocker, type Material, type Usable } from '../world/level';
import { heldGift } from './gift';
import type { Sizeable } from './sizeable';
import { giftOffers } from './sizeGift';
import { solidFor, type Solid } from './solid';
import { massFactor, paceFactor, popBetween, popEase, POP_SECONDS, SCALE, toughFactor } from './sizing';

/**
 * Built small, then grown (docs/size-gift.md, "Built small, then grown"): a second way to make what the books
 * show, which costs no move of his. When the parts of a plan lie near him a small turning outline of the thing
 * hangs over them. One key (C; a button on a touch screen) and the parts go small where they lie and fly
 * together, one by one, into a small model of the thing on the nearest flat place: the workbench, a table made
 * this way, or the ground before him.
 *
 * The small thing is a toy and a real thing he made. It is carried by the game's own lift, as a branch is. Set
 * on the ground it is offered to the gift as furniture: grown within his REACH it becomes the thing itself at its
 * true size, for good, where it stands; past his REACH it swells and snaps back, and stays a toy.
 *
 * Grown, it is the same thing the old way makes (the same pieces by `makePart`, in the same places): it stops
 * him, it is counted (`builds.made`), a stool is sat on (`builds.guests`), and it is still furniture to the gift.
 * The old way of building (builds.ts: mark a place, carry each part) is as it was.
 *
 * Scripts: `__GAME__.features.smallBuild` (`lay`, `layPlan`, `ready`, `start()`, `state()`, `things`, `forget()`).
 */

/** The key that starts it. C was free in input.ts, bakedMoves.ts `TRY_KEYS` and every feature (24 December 2026). */
export const BUILD_KEY = 'KeyC';
/** How small a thing is built: the gift's own small. */
const TOY = SCALE.small;
/**
 * How high a thing's origin is over what it stands on, in metres, whatever its size: the game sets a carried
 * thing down with its origin 11 cm over the ground (game.ts `startDrop`), so a toy's origin is there.
 */
const REST = 0.11;
/** Parts count as gathered within this many metres of him. */
const GATHER = 2.2;
/** Seconds: the parts going small where they lie, one part's flight, and the wait before the next. */
const TIMES = { shrink: POP_SECONDS, fly: 0.34, pause: 0.12 };
/** How high a part rises on its way, in metres. */
const ARC = 0.16;
/** A toy standing higher than this over the land is on a bench or a table: grown, it hops down to the ground beside it first. */
const RAISED = 0.3;
/** Seconds a toy takes to hop down (inside the pop, so it has landed before it is its true size), and how high it rises on the way. */
const HOP = { seconds: 0.28, rise: 0.22 };
/** What each piece weighs in a thing made, in kilograms (a plan's stick is a third of the stick of the woods; a half log half a log). */
const PIECE_KG: Partial<Record<Material, number>> = { log: 8, half_log: 4, rail: 3, short_rail: 1.5, stick: 0.45 };
/** How high a loose part's origin lies over the ground. */
const PART_REST: Partial<Record<Material, number>> = { half_log: 0.11, rail: 0.04, short_rail: 0.04, stick: STICK.radius };
const PART_LABEL: Partial<Record<Material, string>> = { half_log: 'half log', rail: 'rail', short_rail: 'short rail', stick: 'stick' };
const TABLES: PlanId[] = ['table', 'low_table'];
const SAVE_KEY = 'spire.smallbuilds.v1';
const MARK_COLOR = 0xffe2a8;

/** Plans that can be built small: not hung on a wall, and with no whole log in them (a log's model is the house's to give). */
export const SMALL_PLANS: PlanDef[] = Object.values(PLANS).filter((p) => !p.wall && p.parts.every((part) => part.material !== 'log'));

const massOfPlan = (plan: PlanDef) => plan.parts.reduce((kg, part) => kg + (PIECE_KG[part.material] ?? 1), 0);

interface Made {
  id: string;
  plan: PlanDef;
  /** Its origin is `REST` over its foot at every size; `inner` holds the pieces in the plan's own space. */
  root: THREE.Group;
  inner: THREE.Group;
  /** Grown for good: its true size is its normal size from here on. Until then it is a toy. */
  set: boolean;
  /** The gift's scale for it (1: as it is by nature, toy or grown), and the scale it is drawn at. */
  k: number;
  s: number;
  /** While a toy: the thing of the level that he lifts. */
  usable: Usable | null;
  /** Once grown: where it stands. */
  x: number;
  z: number;
  yaw: number;
  /** The height of what its foot stands on. */
  foot: number;
  thing: Sizeable;
  solid: Solid;
  /** Grown and at its true size: the same box in the level that the old way gives it. */
  box: Blocker | null;
  guest: (Seat & { seat: boolean }) | null;
  wasTaken: boolean;
  /** Hopping down from a bench or a table to the ground beside it, as it is grown: from where, to where, and seconds into it. */
  hop: { from: THREE.Vector3; to: THREE.Vector3; time: number } | null;
  /** Seconds until where it was set down is kept (it is let down the last of the way over some frames). */
  keepIn: number;
  /** Folded up with the room (roomGift.ts): out of the level, and its object the room's to move, until it is set down. */
  away: boolean;
}

interface Flying {
  object: THREE.Object3D;
  own: THREE.Vector3;
  from: THREE.Vector3;
  fromTurn: THREE.Quaternion;
  to: THREE.Vector3;
  toTurn: THREE.Quaternion;
}

interface Saved {
  version: 1;
  things: Array<{ plan: PlanId; x: number; z: number; foot: number; yaw: number; set: boolean }>;
}

export interface SmallBuildApi {
  /** Lay a loose part on the ground (nothing in play makes half logs or rails yet). Returns the thing of the level. */
  lay(material: Material, x: number, z: number, yaw?: number): Usable;
  /** Lay every part of a plan in a loose heap round a place. */
  layPlan(plan: PlanId, x: number, z: number): Usable[];
  /** The plan whose parts lie near him now, or null. */
  readonly ready: PlanId | null;
  /** As the key does: begin building what is ready. False when nothing is, or one is being built. */
  start(): boolean;
  /** What is ready, what is being built and how far, and every thing made this way. */
  state(): { ready: PlanId | null; mark: boolean; building: { plan: PlanId; placed: number; of: number; time: number; takes: number } | null; things: SmallBuildApi['things']; on: string | null };
  readonly things: Array<{ id: string; plan: PlanId; set: boolean; size: string; scale: number; drawn: number; x: number; z: number; foot: number; yaw: number; pieces: number; mass: number; height: number; taken: boolean; raised: boolean; boxed: boolean; seat: boolean; away: boolean }>;
  /** The object of a thing made, for a script that measures it. */
  object(id: string): THREE.Object3D | null;
  /** Take away every thing made this way, and what is kept of them in the browser. */
  forget(): void;
  /** Take them away and make them again from what the browser kept, as a reload does. Returns how many came back. */
  reread(): number;
}

/**
 * The grown things made this way, for the part that folds several of them up as one room (roomGift.ts): which stand
 * where, one lifted out of the level (its object is then the caller's to move and scale), whether there is room for
 * one at a place, and one set down there. A thing lifted is still kept in the browser where it stood: a page left
 * with a room folded up finds its furniture where it was taken from.
 */
export interface MadeRooms {
  grown(): Array<{ id: string; plan: PlanId; x: number; z: number; yaw: number; radius: number; height: number }>;
  /** How many stand grown now, with nothing made to count them: asked every frame. */
  grownCount(): number;
  lift(id: string): THREE.Object3D | null;
  /** The object of one that stands (to shudder it where it is). */
  object(id: string): THREE.Object3D | null;
  roomAt(id: string, x: number, z: number): boolean;
  /** `yaw`: turned this way from here on (left out: as it stood). */
  setDown(id: string, x: number, z: number, yaw?: number): boolean;
}
let rooms: MadeRooms | null = null;
/** Those of the game now running; null where nothing is built small. */
export const madeRooms = (): MadeRooms | null => rooms;

/** For the stall (people/trade.ts): a finished toy of a plan set on the ground, as if he had built it small. Its id, or null. */
let toyMaker: ((plan: PlanId, x: number, z: number, yaw?: number) => string | null) | null = null;
export const layToy = (plan: PlanId, x: number, z: number, yaw = 0): string | null => toyMaker?.(plan, x, z, yaw) ?? null;

function create(world: World) {
  const held = heldGift();
  const offers = giftOffers();
  if (!held || !offers) throw new Error('the gift and sizeGift features must come before smallBuild in featureList.ts');
  const { gift } = held;
  const { level, hero } = world;
  const builds = world.house.builds;
  const saving = !world.modes.has('verify') && !world.modes.has('moves');
  if (world.modes.has('fresh')) localStorage.removeItem(SAVE_KEY);

  const made: Made[] = [];
  let count = 0;

  // ----- Loose parts -----
  let laid = 0;
  const lay: SmallBuildApi['lay'] = (material, x, z, yaw = 0) => {
    const rest = PART_REST[material];
    if (rest === undefined) throw new Error(`no loose part is made of "${material}"`);
    const object = material === 'stick' ? makeStick(laid) : makePart({ material, at: [0, 0, 0], along: [1, 0, 0], say: '' }, 'oak', laid);
    laid++;
    object.traverse((child) => ((child as THREE.Mesh).castShadow = true));
    object.position.set(x, restHeight(x, z, rest), z);
    object.rotation.y = yaw;
    level.group.add(object);
    const usable: Usable = { kind: 'carry', label: PART_LABEL[material] ?? material, x, z, radius: 0, height: rest, object, species: 'oak', material };
    level.usables.push(usable);
    return usable;
  };
  const layPlan: SmallBuildApi['layPlan'] = (id, x, z) =>
    PLANS[id].parts.map((part, i) => {
      // (A loose heap: a ring of some 60 cm, each part turned its own way.)
      const a = i * 2.4;
      return lay(part.material, x + Math.cos(a) * (0.25 + 0.07 * i), z + Math.sin(a) * (0.25 + 0.07 * i), a * 1.7);
    });

  // ----- A thing made -----
  const drawnAt = (m: Made, k: number) => (m.set ? k : k >= 1 ? TOY * (1 / TOY) ** (Math.log(k) / Math.log(SCALE.big)) : TOY * k);
  const apply = (m: Made) => {
    m.s = drawnAt(m, m.k);
    m.root.scale.setScalar(m.s);
    m.inner.position.y = -REST / m.s;
    if (m.usable) m.usable.mass = massOfPlan(m.plan) * massFactor(m.s);
  };
  const raised = (m: Made) => m.foot - landHeight(m.x, m.z) > RAISED;
  /** Where a toy is now: the level says where it lies, and its object how high and which way. */
  const follow = (m: Made) => {
    if (!m.usable || m.usable.taken || m.hop) return;
    m.x = m.usable.x;
    m.z = m.usable.z;
    m.foot = m.root.position.y - REST;
    m.yaw = _turn.setFromQuaternion(m.root.quaternion, 'YXZ').y;
  };
  const _turn = new THREE.Euler();

  const pieceCount = (m: Made) => m.inner.children.length;
  const newMade = (plan: PlanDef, x: number, z: number, foot: number, yaw: number, set: boolean): Made => {
    const root = new THREE.Group();
    root.name = `Made_${plan.id}`;
    const inner = new THREE.Group();
    root.add(inner);
    root.position.set(x, foot + REST, z);
    root.rotation.y = yaw;
    level.group.add(root);
    const id = `${plan.id} made ${++count}`;
    const radius = Math.max(plan.half.x, plan.half.z) * 0.8;
    const m: Made = { id, plan, root, inner, set, k: 1, s: 1, usable: null, x, z, yaw, foot, thing: null as unknown as Sizeable, solid: null as unknown as Solid, box: null, guest: null, wasTaken: false, hop: null, keepIn: 0, away: false };
    m.thing = {
      id,
      object: root,
      klass: 'furniture',
      living: false,
      strength: 0,
      get scale() {
        return m.k;
      },
      get mass() {
        return massOfPlan(plan) * massFactor(m.s);
      },
      get radius() {
        return radius * m.s;
      },
      get height() {
        return plan.height * m.s;
      },
      get pace() {
        return paceFactor(m.s);
      },
      get tough() {
        return toughFactor(m.s);
      },
      setScale(to: number) {
        if (!(to > 0) || !Number.isFinite(to)) return;
        m.k = to;
        apply(m);
      },
      onSize(size) {
        // A toy that reached its true size within his reach is the thing itself from here on.
        const change = gift.changeOf(id);
        if (!m.set && size === 'big' && change && !change.overreach && change.holds > 0 && !m.usable?.taken && !raised(m)) settle(m);
      },
    };
    m.solid = solidFor(level, m.thing);
    apply(m);
    made.push(m);
    return m;
  };
  /** Its pieces, each where the plan has it. */
  const fill = (m: Made) =>
    m.plan.parts.map((part, i) => {
      const object = makePart(part, 'oak', i);
      object.traverse((child) => ((child as THREE.Mesh).castShadow = true));
      object.position.set(...part.at);
      object.quaternion.copy(partTurn(part));
      m.inner.add(object);
      return object;
    });

  /** A toy, finished: a thing of the level to lift, and furniture to the gift while it stands on the ground. */
  const offerToy = (m: Made) => {
    m.usable = { kind: 'carry', label: m.plan.title.replace(/^An? /, '').toLowerCase(), material: 'made', x: m.x, z: m.z, radius: 0, height: m.foot + REST - landHeight(m.x, m.z), object: m.root };
    level.usables.push(m.usable);
    apply(m);
    offer(m);
  };
  const offer = (m: Made) =>
    offers.offer(
      m.thing,
      0, // (the ring by its own radius, which follows the size it is drawn at)
      () => m,
      () => (m.set ? true : !!m.usable && !m.usable.taken),
      { top: () => m.foot - landHeight(m.x, m.z), before: (to) => makeRoom(m, to) },
    );

  // ----- A toy on a bench or a table, asked to grow: it hops down to the ground beside it, if there is room -----
  const inReach = () => gift.training.reach + 1e-9 >= 2; // (furniture: sizing.ts CLASSES)
  /** A free place on the ground for the thing at its true size, the nearest to where it stands; null when there is none. */
  const roomBeside = (m: Made): { x: number; z: number } | null => {
    const radius = Math.max(m.plan.half.x, m.plan.half.z);
    // (Asked as a body standing there. Its own place is far off, so that no box counts as one it is already inside.)
    const body = { x: 1e9, y: 0, z: 1e9, vx: 0, vz: 0, radius, height: m.plan.height };
    let best: { x: number; z: number } | null = null;
    let least = Infinity;
    for (let far = 0.5; far <= 2.01; far += 0.25) {
      for (let i = 0; i < 12; i++) {
        const [x, z] = [m.x + Math.sin((i * Math.PI) / 6) * far, m.z + Math.cos((i * Math.PI) / 6) * far];
        const ground = landHeight(x, z);
        if (Math.abs(ground - landHeight(m.x, m.z)) > 0.35) continue; // (not down a bank)
        if (blocked(level, x, z, ground, body)) continue;
        if (Math.hypot(x - hero.x, z - hero.z) < radius + hero.radius + 0.1) continue; // (not onto him)
        if (made.some((o) => o !== m && Math.hypot(o.x - x, o.z - z) < radius + o.thing.radius + 0.1)) continue;
        // The nearest to it, and of those the nearest to him: it comes down on his side.
        const cost = far + 0.2 * Math.hypot(x - hero.x, z - hero.z);
        if (cost < least) [least, best] = [cost, { x, z }];
      }
      if (best) return best;
    }
    return null;
  };
  /**
   * Asked by the gift's keys just before the gift is (sizeGift.ts `before`). A toy standing on a bench or a table, to
   * be grown within his reach: it hops down if there is room on the ground beside it, and is refused if there is
   * none. Past his reach it swells where it stands and snaps back, as any toy.
   */
  const makeRoom = (m: Made, to: string): boolean => {
    if (m.set || to !== 'big' || !raised(m) || !m.usable || !inReach()) return true;
    const place = roomBeside(m);
    if (!place) return false;
    m.hop = { from: m.root.position.clone(), to: new THREE.Vector3(place.x, landHeight(place.x, place.z) + REST, place.z), time: 0 };
    // (Where it is from now on, for the aim, the ring and the level: only its drawing is still on the way.)
    [m.x, m.z, m.foot] = [place.x, place.z, m.hop.to.y - REST];
    [m.usable.x, m.usable.z, m.usable.height] = [m.x, m.z, REST];
    return true;
  };
  const hopOn = (m: Made, dt: number) => {
    const h = m.hop;
    if (!h) return;
    h.time += dt;
    const u = Math.min(1, h.time / HOP.seconds);
    m.root.position.lerpVectors(h.from, h.to, u);
    m.root.position.y += HOP.rise * 4 * u * (1 - u);
    if (u >= 1) m.hop = null;
  };

  /** Grown within his reach: it stands here at its true size for good. */
  const settle = (m: Made) => {
    m.hop = null;
    follow(m);
    gift.keep(m.id);
    m.set = true;
    m.k = 1;
    if (m.usable) {
      const i = level.usables.indexOf(m.usable);
      if (i >= 0) level.usables.splice(i, 1);
      m.usable = null;
    }
    level.group.attach(m.root);
    m.root.position.set(m.x, m.foot + REST, m.z);
    m.root.rotation.set(0, m.yaw, 0);
    apply(m);
    stand(m);
    world.say(m.plan.news, 5);
    world.audio.pickup();
    save();
  };
  /** A thing grown: counted with what is made, and a seat if it is one. */
  const stand = (m: Made) => {
    m.guest = { plan: m.plan.id, x: m.x, z: m.z, yaw: m.yaw, height: m.plan.height, half: m.plan.half, seat: false };
    builds.guests.push(m.guest);
  };
  /** At its true size it stops him as a thing made the old way does (builds.ts `stand`); at another size by its round (solid.ts). */
  const blocks = (m: Made) => {
    const boxed = m.set && m.k === 1;
    if (boxed && !m.box) {
      const [c, s] = [Math.cos(m.yaw), Math.sin(m.yaw)];
      const hx = Math.abs(c) * m.plan.half.x + Math.abs(s) * m.plan.half.z;
      const hz = Math.abs(s) * m.plan.half.x + Math.abs(c) * m.plan.half.z;
      m.box = { x0: m.x - hx, x1: m.x + hx, z0: m.z - hz, z1: m.z + hz, y0: m.foot, y1: m.foot + m.plan.height };
      level.blockers.push(m.box);
    } else if (!boxed && m.box) {
      const i = level.blockers.indexOf(m.box);
      if (i >= 0) level.blockers.splice(i, 1);
      m.box = null;
    }
    m.solid.update(m.x, m.z, m.foot, 0, !boxed && !m.usable?.taken);
    if (m.guest) m.guest.seat = boxed && SEAT_PLANS.includes(m.plan.id) && m.foot - landHeight(m.x, m.z) < 0.05;
  };

  // ----- Kept in the browser -----
  const save = () => {
    if (!saving) return;
    const kept: Saved = { version: 1, things: made.map((m) => ({ plan: m.plan.id, x: m.x, z: m.z, foot: m.foot, yaw: m.yaw, set: m.set })) };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(kept));
    } catch {
      // Storage can be full or switched off: what is made then lasts as long as the page.
    }
  };
  const restore = () => {
    if (!saving) return;
    try {
      const kept = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Saved | null;
      if (kept?.version !== 1 || !Array.isArray(kept.things)) return;
      for (const t of kept.things) {
        // (Each number asked by itself: `null + 1` is 1, and a stool kept at `x: null` stood nowhere.)
        if (!t || typeof t !== 'object' || ![t.x, t.z, t.foot, t.yaw].every((n) => typeof n === 'number' && Number.isFinite(n))) continue;
        const plan = PLANS[t.plan];
        if (!plan || !SMALL_PLANS.includes(plan)) continue;
        const m = newMade(plan, t.x, t.z, t.foot, t.yaw, !!t.set);
        fill(m);
        if (m.set) {
          offer(m);
          stand(m);
        } else offerToy(m);
      }
    } catch {
      // Unreadable: nothing made this way yet.
    }
  };

  // ----- What is ready: the plan whose parts lie near him -----
  let ready: { plan: PlanDef; parts: Usable[]; x: number; z: number } | null = null;
  const findReady = (): typeof ready => {
    // (First with nothing made: no plan has fewer than two parts that are not whole logs, and most frames none lie near.)
    let near = 0;
    for (const u of level.usables) if (u.kind === 'carry' && u.material !== undefined && u.material !== 'made' && !u.taken && Math.hypot(u.x - hero.x, u.z - hero.z) < GATHER) near++;
    if (near < 2) return null;
    const loose = level.usables
      .filter((u) => u.kind === 'carry' && !u.taken && u.object?.visible && u.material !== undefined && u.material !== 'made' && u.scale === undefined && Math.hypot(u.x - hero.x, u.z - hero.z) < GATHER)
      .sort((a, b) => Math.hypot(a.x - hero.x, a.z - hero.z) - Math.hypot(b.x - hero.x, b.z - hero.z));
    if (loose.length < 2) return null;
    let best: PlanDef | null = null;
    for (const plan of SMALL_PLANS) {
      const needs = needsOf(plan);
      if (!(Object.keys(needs) as Material[]).every((m) => loose.filter((u) => u.material === m).length >= needs[m]!)) continue;
      // The one he chose in a book, if its parts are here; otherwise the one that takes the most of what lies here.
      if (builds.aiming === plan) return gathered(plan, loose);
      if (!best || plan.parts.length > best.parts.length) best = plan;
    }
    return best ? gathered(best, loose) : null;
  };
  /** The nearest parts for each piece of the plan, in the plan's order. */
  const gathered = (plan: PlanDef, loose: Usable[]): NonNullable<typeof ready> => {
    const left = [...loose];
    const parts = plan.parts.map((part) => left.splice(left.findIndex((u) => u.material === part.material), 1)[0]);
    const [x, z] = [parts.reduce((n, u) => n + u.x, 0) / parts.length, parts.reduce((n, u) => n + u.z, 0) / parts.length];
    return { plan, parts, x, z };
  };

  // ----- The mark: the thing itself, small and faint, turning over the parts -----
  const mark = new THREE.Group();
  mark.name = 'SmallBuild_Mark';
  mark.visible = false;
  world.scene.add(mark);
  const markMaterial = new THREE.MeshBasicMaterial({ color: MARK_COLOR, transparent: true, opacity: 0, depthWrite: false });
  let markOf: PlanDef | null = null;
  let markShown = 0;
  let clock = 0;
  const drawMark = (plan: PlanDef) => {
    if (markOf === plan) return;
    markOf = plan;
    for (const child of [...mark.children]) (child as THREE.Mesh).geometry.dispose();
    mark.clear();
    for (const part of plan.parts) {
      const mesh = new THREE.Mesh(ghostShape(part), markMaterial);
      mesh.position.set(part.at[0], part.at[1] - plan.height / 2, part.at[2]);
      mesh.quaternion.copy(partTurn(part));
      mark.add(mesh);
    }
  };
  /** On a touch screen the key's button shows only while there is something to build. */
  let found: HTMLElement | null = null;
  let shown: boolean | null = null;
  /** (Looked for until it is there, and not each frame after.) */
  const button = () => (found?.isConnected ? found : (found = document.querySelector<HTMLElement>(`#touch-keys [data-code="${BUILD_KEY}"]`)));

  // ----- The flat place it is built on -----
  // (Where the house stands now: the gift can take the house, and its bench with it, elsewhere. gift/houseGift.ts)
  // (And as it is turned now: `benchAt` is a place in the house's own space, in the world.)
  const benchAt = (lx: number, lz: number) => {
    const [x, z] = turnedBy(HOUSE_AT.turn, lx, lz);
    return { x: HOUSE_AT.x + x, z: HOUSE_AT.z + z };
  };
  const benchNow = () => benchAt(BENCH.x, BENCH.z);
  const freeAt = (x: number, z: number) => made.every((m) => Math.hypot(m.x - x, m.z - z) > 0.3);
  const flatPlace = (): { x: number; z: number; foot: number; yaw: number; on: 'bench' | 'table' | 'ground' } => {
    const face = world.facing();
    const yaw = Math.atan2(face.x, face.y);
    const bench = benchNow();
    if (!HOUSE_AT.away && Math.hypot(hero.x - bench.x, hero.z - bench.z) < 1.9) {
      // (Three places along the bench's length, the nearest free one to him.)
      const spots = [-0.45, 0, 0.45].map((dz) => benchAt(BENCH.x + 0.04, BENCH.z + dz)).filter((p) => freeAt(p.x, p.z));
      spots.sort((a, b) => Math.hypot(a.x - hero.x, a.z - hero.z) - Math.hypot(b.x - hero.x, b.z - hero.z));
      if (spots[0]) return { ...spots[0], foot: landHeight(bench.x, bench.z) + BENCH.top, yaw: Math.PI / 2 + (HOUSE_AT.turn * Math.PI) / 2, on: 'bench' };
    }
    const table = made.find((m) => m.set && !m.away && m.k === 1 && TABLES.includes(m.plan.id) && Math.hypot(hero.x - m.x, hero.z - m.z) < 1.8 && freeAtTop(m));
    if (table) return { x: table.x, z: table.z, foot: table.foot + table.plan.height, yaw: table.yaw, on: 'table' };
    const [x, z] = [hero.x + face.x * 0.8, hero.z + face.y * 0.8];
    return { x, z, foot: hero.y > 0.05 ? hero.y : landHeight(x, z), yaw, on: 'ground' };
  };
  const freeAtTop = (table: Made) => made.every((m) => m === table || Math.hypot(m.x - table.x, m.z - table.z) > 0.3);

  // ----- Building: the parts go small where they lie, then fly together one by one -----
  let building: { m: Made; pieces: Flying[]; time: number; placed: number; takes: number } | null = null;
  let builtOn: string | null = null;
  const start = (): boolean => {
    if (building) return false;
    ready = findReady();
    if (!ready) return false;
    const place = flatPlace();
    builtOn = place.on;
    const m = newMade(ready.plan, place.x, place.z, place.foot, place.yaw, false);
    m.root.updateWorldMatrix(true, true);
    const innerTurn = m.inner.getWorldQuaternion(new THREE.Quaternion()).invert();
    const pieces = fill(m).map((object, i): Flying => {
      const part = ready!.parts[i];
      const from = new THREE.Vector3();
      const fromTurn = new THREE.Quaternion();
      part.object!.getWorldPosition(from);
      part.object!.getWorldQuaternion(fromTurn);
      // The part itself is used up: its piece takes its place, lying as it lay.
      part.object!.removeFromParent();
      const at = level.usables.indexOf(part);
      if (at >= 0) level.usables.splice(at, 1);
      const piece: Flying = { object, own: object.scale.clone(), from: m.inner.worldToLocal(from), fromTurn: innerTurn.clone().multiply(fromTurn), to: object.position.clone(), toTurn: object.quaternion.clone() };
      object.position.copy(piece.from);
      object.quaternion.copy(piece.fromTurn);
      object.scale.copy(piece.own).multiplyScalar(1 / TOY);
      return piece;
    });
    building = { m, pieces, time: 0, placed: 0, takes: TIMES.shrink + pieces.length * (TIMES.fly + TIMES.pause) };
    ready = null;
    world.audio.sizeShrink();
    // Kept from this moment, as the toy it will be: the parts are used up now, and a page left while they fly
    // must not lose them. (Read again, it is the toy finished, where it was to stand.)
    save();
    return true;
  };
  const _at = new THREE.Vector3();
  const build = (dt: number) => {
    const b = building;
    if (!b) return;
    b.time += dt;
    // Small where they lie: by the pop, as anything the gift changes.
    const shrink = popBetween(1 / TOY, 1, Math.min(1, b.time / TIMES.shrink));
    let placed = 0;
    b.pieces.forEach((p, i) => {
      const u = (b.time - TIMES.shrink - i * (TIMES.fly + TIMES.pause)) / TIMES.fly;
      p.object.scale.copy(p.own).multiplyScalar(shrink);
      if (u <= 0) return;
      if (u >= 1) {
        p.object.position.copy(p.to);
        p.object.quaternion.copy(p.toTurn);
        placed++;
        return;
      }
      const e = popEase(u);
      p.object.position.lerpVectors(p.from, p.to, e).add(_at.set(0, (ARC / TOY) * Math.sin(Math.PI * u), 0));
      p.object.quaternion.copy(p.fromTurn).slerp(p.toTurn, Math.min(1, e));
    });
    b.placed = placed;
    if (b.time < b.takes) return;
    building = null;
    offerToy(b.m);
    world.audio.pickup();
    save();
  };

  // ----- For the room (roomGift.ts): grown things lifted out of the level and set down elsewhere -----
  const standing = (m: Made) => m.set && !m.away && m.k === 1 && !gift.changeOf(m.id);
  rooms = {
    grownCount: () => {
      let n = 0;
      for (const m of made) if (standing(m)) n++;
      return n;
    },
    grown: () => made.filter(standing).map((m) => ({ id: m.id, plan: m.plan.id, x: m.x, z: m.z, yaw: m.yaw, radius: Math.max(m.plan.half.x, m.plan.half.z), height: m.plan.height })),
    lift: (id) => {
      const m = made.find((o) => o.id === id);
      if (!m || !standing(m)) return null;
      offers.withdraw(m.id);
      if (m.box) level.blockers.splice(level.blockers.indexOf(m.box), 1);
      m.box = null;
      if (m.guest) builds.guests.splice(builds.guests.indexOf(m.guest), 1);
      m.guest = null;
      m.solid.update(0, 0, 0, 0, false);
      m.away = true;
      return m.root;
    },
    object: (id) => made.find((o) => o.id === id)?.root ?? null,
    roomAt: (id, x, z) => {
      const m = made.find((o) => o.id === id);
      if (!m) return false;
      const radius = Math.max(m.plan.half.x, m.plan.half.z);
      const ground = landHeight(x, z);
      if (Math.abs(ground - landHeight(hero.x, hero.z)) > 0.35) return false; // (not down a bank)
      if (blocked(level, x, z, ground, { x: 1e9, y: 0, z: 1e9, vx: 0, vz: 0, radius, height: m.plan.height })) return false;
      if (Math.hypot(x - hero.x, z - hero.z) < radius + hero.radius + 0.1) return false; // (not onto him)
      return !made.some((o) => o !== m && !o.away && Math.hypot(o.x - x, o.z - z) < radius + o.thing.radius + 0.1);
    },
    setDown: (id, x, z, yaw) => {
      const m = made.find((o) => o.id === id);
      if (!m || !m.away) return false;
      [m.x, m.z, m.foot, m.k, m.away] = [x, z, landHeight(x, z), 1, false];
      if (yaw !== undefined && Number.isFinite(yaw)) m.yaw = yaw;
      level.group.attach(m.root);
      m.root.position.set(x, m.foot + REST, z);
      m.root.rotation.set(0, m.yaw, 0);
      apply(m);
      offer(m);
      stand(m);
      save();
      return true;
    },
  };

  const takeAway = () => {
    building = null;
    for (const m of made.splice(0)) {
      offers.withdraw(m.id);
      m.solid.remove();
      if (m.box) level.blockers.splice(level.blockers.indexOf(m.box), 1);
      if (m.guest) builds.guests.splice(builds.guests.indexOf(m.guest), 1);
      if (m.usable && level.usables.includes(m.usable)) level.usables.splice(level.usables.indexOf(m.usable), 1);
      m.root.removeFromParent();
    }
  };
  const forget: SmallBuildApi['forget'] = () => {
    takeAway();
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // (nothing kept, nothing to forget)
    }
  };

  restore();
  // `?parts=stool`: the parts of a plan laid near where he starts, to try this where nothing yet makes them.
  if (world.modes.has('parts')) {
    const plan = (world.modes.get('parts') || 'stool') as PlanId;
    if (PLANS[plan] && SMALL_PLANS.includes(PLANS[plan])) layPlan(plan, level.spawn.x + 1.2, level.spawn.z + 4.4);
  }

  const typing = () => {
    const el = document.activeElement;
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
  };

  const things = (): SmallBuildApi['things'] =>
    made.map((m) => ({
      id: m.id,
      plan: m.plan.id,
      set: m.set,
      size: gift.sizeOf(m.id),
      scale: m.k,
      drawn: m.s,
      x: m.x,
      z: m.z,
      foot: m.foot,
      yaw: m.yaw,
      pieces: pieceCount(m),
      mass: m.thing.mass,
      height: m.thing.height,
      taken: !!m.usable?.taken,
      raised: raised(m),
      boxed: !!m.box,
      seat: !!m.guest?.seat,
      away: m.away,
    }));
  toyMaker = (id, x, z, yaw = 0) => {
    const plan = SMALL_PLANS.find((p) => p.id === id);
    if (!plan) return null;
    const m = newMade(plan, x, z, landHeight(x, z), yaw, false);
    fill(m);
    offerToy(m);
    save();
    return m.id;
  };
  const api: SmallBuildApi = {
    lay,
    layPlan,
    get ready() {
      return ready?.plan.id ?? null;
    },
    start,
    get things() {
      return things();
    },
    state: () => ({
      ready: ready?.plan.id ?? null,
      mark: mark.visible,
      building: building && { plan: building.m.plan.id, placed: building.placed, of: building.pieces.length, time: building.time, takes: building.takes },
      things: things(),
      on: builtOn,
    }),
    object: (id) => made.find((m) => m.id === id)?.root ?? null,
    forget,
    reread: () => {
      takeAway();
      restore();
      return made.length;
    },
  };

  const feature: Feature = {
    api,
    hideInMirror: [mark],
    update: ({ dt, playing, hitstop, input }: { dt: number; playing: boolean; hitstop: boolean; input: { keysPressed: ReadonlySet<string> } }) => {
      clock += dt;
      // (Not with the reader or the book open, nor while he types: the key is his only when the controls are.)
      const free = playing && !controlsHeld(feature) && !typing();
      ready = free && !building ? findReady() : null;
      if (free && input.keysPressed.has(BUILD_KEY)) start();
      if (!hitstop) build(dt);

      for (const m of made) {
        if (m === building?.m || m.away) continue;
        if (!hitstop) hopOn(m, dt);
        follow(m);
        blocks(m);
        // Set down somewhere else: that is where it is kept.
        const taken = !!m.usable?.taken;
        if (m.wasTaken && !taken) m.keepIn = 1;
        m.wasTaken = taken;
        if (m.keepIn > 0 && (m.keepIn -= dt) <= 0) save();
      }

      // The mark over the parts, and the button on a touch screen.
      markShown = Math.min(1, Math.max(0, markShown + (ready ? dt : -dt) / 0.25));
      if (ready) {
        drawMark(ready.plan);
        mark.position.set(ready.x, landHeight(ready.x, ready.z) + 0.62 + 0.03 * Math.sin(clock * 2.2), ready.z);
        mark.rotation.y = clock * 0.9;
        mark.scale.setScalar(TOY * (0.85 + 0.15 * markShown));
      }
      markMaterial.opacity = markShown * (0.5 + 0.12 * Math.sin(clock * 4));
      mark.visible = markShown > 0;
      const b = button();
      if (b && shown !== !!ready) b.style.display = (shown = !!ready) ? '' : 'none';
    },
  };
  return feature;
}

export const smallBuildFeature: FeatureDef = {
  name: 'smallBuild',
  when: (world) => !world.alone,
  create,
};
