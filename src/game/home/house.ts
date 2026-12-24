import * as THREE from 'three';
import { loadStaticGlb } from '../assets';
import { ACTIONS } from '../hero/heroBehaviour';
import { FOREST, HOUSE, HOUSE_AT, turnedBy, type Blocker, type Level, type LogSpecies, type Material, type Usable } from '../world/level';
import { makeLog } from './woodcutting';
import { createBuilds, forgetBuilds, shelfWithBook, type Builds, type Lifted } from './builds';

/**
 * The house: for now one poor room of short logs (home/house_shack.glb, built by
 * tools/blender/build_shack.py), falling to pieces.
 *
 * It is built by hand, in steps (see STEPS). Whatever a step needs is carried to it and put in
 * place with one press: it is raised, pushed home and stays. The steps can be done in any order,
 * except that the roof is reached by the ladder. What has been done is kept in the browser.
 *
 * Whatever part of the house stands between the hero and the camera sinks out of the way, so the
 * camera never has to squeeze into the room.
 */

const SAVE_KEY = 'spire.house.v2';
/** Where it stands, once the hero's gift has moved it, and whether it is folded up: `{ x, z, away }`. */
export const PLACE_KEY = 'spire.house.place.v1';
/** The wall alone, as first kept. */
const OLD_KEY = 'spire.house.v1';
/** What is left standing of a wall that is in the camera's way, and where the roof is cut off. */
const WALL_STUB = 0.5;
const ROOF_CUT = 1.79; // below the feet of the gable poles
const WHOLE = 4;

/** `build` is a part of something made from a book (builds.ts), not of the house's own repairs. */
export type StepId = 'wall' | 'door' | 'bench' | 'ladder' | 'roof' | 'fire' | 'bed' | 'build';

/**
 * The ground that goes with the house when it is folded up, in its own space: its walls, the workbench and chopping block
 * to the west, and before the door the places of the leaning door and the ladder. What is made within it goes too.
 */
export const PLOT = { x0: -3.15, x1: 2.45, z0: -1.85, z1: 2.65 };

/** What left the level, or came back into it, when the house was folded up or set down. (It has no surfaces: its floor is the land.) */
export interface HouseMoved {
  surfaces: number;
  blockers: number;
  usables: number;
  /** Things made from books, or being made, that stand on its ground. */
  made: number;
  /** Objects that ride with it (logs put in, ghosts of the next steps, the leaning door, the axe). */
  objects: number;
}

/**
 * Where the house was kept standing in a browser, or null (never moved, or what is kept cannot be read). A place that is
 * no number, or out in the thicket, is not a place.
 */
export function readHousePlace(store: Pick<Storage, 'getItem'> | null): { x: number; z: number; away: boolean; turn: number } | null {
  try {
    const kept = JSON.parse(store?.getItem(PLACE_KEY) ?? 'null') as { x?: unknown; z?: unknown; away?: unknown; turn?: unknown } | null;
    if (!kept || typeof kept.x !== 'number' || typeof kept.z !== 'number' || !Number.isFinite(kept.x + kept.z)) return null;
    if (Math.hypot(kept.x - FOREST.x, kept.z - FOREST.z) > 50) return null;
    // (Quarter turns from how it was built: a whole number from 0 to 3, or it was never turned.)
    return { x: kept.x, z: kept.z, away: kept.away === true, turn: [1, 2, 3].includes(kept.turn as number) ? (kept.turn as number) : 0 };
  } catch {
    return null;
  }
}

/** The ladder where it stands: the middle of its foot in the world, how far it leans in for each metre up, and its rungs. (It goes with the house.) */
export const LADDER = { x: HOUSE.x + 1.55, z: HOUSE.z + HOUSE.halfZ + 0.95, lean: 0.333, rung: 0.27 };
/** Where along the front wall the old door leans: clear of the ladder's place, which is on the other side of the doorway. */
const DOOR_LEANS = -1.12;
/** The middle of the workbench, in the house's own space. Its length is along z; it is worked at from the west. */
export const BENCH = { x: -2.75, z: -0.2, top: 0.74 };
type PartName = 'north' | 'south' | 'east' | 'west' | 'roof' | 'inside' | 'door';

interface StepDef {
  id: StepId;
  part: PartName;
  /** What each thing in turn is made of. */
  needs: Material[];
  after?: StepId;
  /** What the prompt says for each material. */
  say: Partial<Record<Material, string>>;
  status: (done: Record<Material, number>) => string;
  news: string;
  /** What is made from these at the workbench, instead of them staying where they are put. */
  makes?: Material;
}

const STEPS: StepDef[] = [
  { id: 'wall', part: 'east', needs: Array<Material>(6).fill('log'), say: { log: 'Put the log in the wall' }, status: (n) => `Broken wall · ${n.log} of 6 logs`, news: 'The wall is whole again' },
  { id: 'door', part: 'door', needs: ['door'], say: { door: 'Hang the door' }, status: () => 'Fallen door · lift it and hang it in the doorway', news: 'The door hangs again' },
  {
    id: 'bench',
    part: 'inside',
    needs: ['log', 'log'],
    say: { log: 'Put the log on the workbench' },
    status: (n) => (n.log < 2 ? `Workbench · ${n.log} of 2 logs for a ladder` : 'Workbench · build the ladder'),
    news: 'A ladder, made by your own hands',
    makes: 'ladder',
  },
  { id: 'ladder', part: 'inside', needs: ['ladder'], say: { ladder: 'Stand the ladder against the roof' }, status: () => 'Ladder · carry it round to the hole in the roof', news: 'Now the roof can be reached' },
  {
    id: 'roof',
    part: 'roof',
    needs: Array<Material>(6).fill('branch'),
    after: 'ladder',
    say: { branch: 'Climb up and lay the branches' },
    status: (n) => `Hole in the roof · ${n.branch} of 6 spruce branches`,
    news: 'The roof is closed',
  },
  { id: 'fire', part: 'inside', needs: ['log', 'log', 'log'], say: { log: 'Lay the log on the fire' }, status: (n) => `Cold fire · ${n.log} of 3 logs`, news: 'The fire is lit' },
  {
    id: 'bed',
    part: 'inside',
    needs: ['log', 'log', 'log', 'log', 'log', 'branch', 'branch'],
    say: { log: 'Lay the log for the bed', branch: 'Spread the branches on the bed' },
    status: (n) => `Bed · ${n.log} of 5 logs, ${n.branch} of 2 spruce branches`,
    news: 'A bed to sleep in',
  },
];

interface Part {
  plane: THREE.Plane;
  cut: number;
}

export interface Slot {
  step: StepId;
  material: Material;
  /** Where it is held when the hands let it go, and where it ends up. */
  at: THREE.Vector3;
  home: THREE.Vector3;
  turn: THREE.Quaternion;
  species: LogSpecies | null;
  /** 0 as the hands leave it .. 1 home. */
  driven: number;
  /** Seconds since the hands brought it. */
  since: number;
  /** The side it was put in from: 1 or -1. */
  side: 1 | -1;
  object: THREE.Object3D | null;
  /** The part of the house's model that takes its place once it is home. */
  becomes: THREE.Object3D | null;
  ghost: THREE.Mesh;
}

/** Somewhere to put what is being carried. */
export interface Site {
  slot: Slot;
  side: 1 | -1;
  /** Where it is raised from, and how near the hero then steps. */
  stand: THREE.Vector2;
  close: number;
  toward: THREE.Vector2;
  /** Put down at the feet, not raised. */
  low: boolean;
  /** Reached by the ladder. */
  climb: boolean;
  say: string;
}

export interface House {
  /** Where something of this material carried by someone standing here would go, or null. */
  siteFor: (x: number, z: number, material: Material) => Site | null;
  /** How a thing lies in its slot as the hands leave it. */
  loosePose: (slot: Slot, side: 1 | -1, position: THREE.Vector3, turn: THREE.Quaternion) => void;
  /** Put a thing in. It goes home by itself. Returns it. */
  place: (slot: Slot, side: 1 | -1, species: LogSpecies) => THREE.Object3D;
  done: (step: StepId) => boolean;
  /** What lay on the bench has been made into something. Returns what to tell. */
  made: () => string;
  /** Tools found so far, by id. */
  tools: ReadonlySet<string>;
  foundTool: (id: string) => void;
  /** How the work stands, for someone near enough to see it; otherwise null. */
  status: (x: number, z: number, carrying: Material | null) => string | null;
  update: (dt: number, focus: THREE.Vector3, camera: THREE.Vector3, carrying: Material | null) => void;
  slots: Slot[];
  /** How much the fire warms someone here, 0..1. */
  warmth: (x: number, z: number) => number;
  /** Things made from books. */
  builds: Builds;
  /**
   * The house folded up and set down elsewhere, by the hero's gift (gift/houseGift.ts, docs/size-gift.md). `model` is the
   * whole of it as one object. `takeAway` takes it out of the level (walls, things to use, what is made on its ground) and
   * gathers every loose part of it into `model`, which is then the caller's to shrink and carry. `setDown` puts it back
   * into the level with the middle of its floor at a place; the caller brings `model` there at its true size and calls
   * `settle`, which hands the loose parts back to the level. Null when it cannot be done now (`busy`, or done already).
   */
  model: THREE.Group;
  /** Its model has come and what was built is restored. */
  readonly loaded: boolean;
  /** Out of the level. */
  readonly away: boolean;
  /** Something of it is in his hands or on its way home: not now. */
  readonly busy: boolean;
  /** It was folded up when this browser last kept it. */
  readonly keptAway: boolean;
  /**
   * Quarter turns from how it was built (level.ts `turnedBy`): 0 its door to the south, 1 the east, 2 the north, 3 the
   * west. And whether it can be set down turned: only when every repair is done. Until then the places of its repairs,
   * the hands that put them in and the climb to the roof (game.ts) all go by a house whose door is to the south.
   */
  readonly turn: number;
  readonly turns: boolean;
  /** `solid`: what stops him stays in the level (it is only shuddering, and will stand where it stood: no body may come to stand in its walls meanwhile). */
  takeAway: (solid?: boolean) => HouseMoved | null;
  /** `quarters`: turned so from how it was built (left out, or when it cannot be turned: as it was). */
  setDown: (x: number, z: number, quarters?: number) => HouseMoved | null;
  settle: () => void;
  /** Keep where it stands (or that it is folded up) in the browser. */
  keepPlace: () => void;
}

export interface HouseOptions {
  save: boolean;
  /** The look of a tool, for one that lies about waiting to be found. */
  toolModel: (id: string) => THREE.Object3D | null;
  /** A thing has gone home. `news` is set when that finishes a step. */
  onHome: (slot: Slot, news: string | null) => void;
}

const SPECIES: LogSpecies[] = ['oak', 'pine', 'birch', 'dead'];

/** Forget what has been built. */
export function forgetHouse(): void {
  localStorage.removeItem(SAVE_KEY);
  localStorage.removeItem(OLD_KEY);
  localStorage.removeItem(PLACE_KEY);
  forgetBuilds();
}

export function createHouse(level: Level, options: HouseOptions): House {
  const { halfX, halfZ } = HOUSE;
  // Where it stands: where the gift last set it down (kept in the browser), or its yard. `?houseat=x,z` starts with it
  // at a place, and `?houseat=x,z,away` folded up from there, as a reload would find them: to try, with nothing kept.
  const words = (new URLSearchParams(location.search).get('houseat') ?? '').split(',');
  const tried = words.slice(0, 2).map(Number);
  const trying = tried.length === 2 && words[0] !== '' && Number.isFinite(tried[0] + tried[1]);
  const keptPlace = trying ? { x: tried[0], z: tried[1], away: words[2] === 'away', turn: 0 } : options.save ? readHousePlace(localStorage) : null;
  let cx = keptPlace?.x ?? HOUSE.x;
  let cz = keptPlace?.z ?? HOUSE.z;
  /** Quarter turns from how it was built. (Made as built; one kept turned is turned once its model has come: below.) */
  let turn = 0;
  Object.assign(HOUSE_AT, { x: cx, z: cz, away: false, turn: 0 });
  /** A place of the world in the house's own space, as it stands now. */
  const local = (x: number, z: number) => turnedBy(4 - turn, x - cx, z - cz);
  LADDER.x = cx + 1.55;
  LADDER.z = cz + halfZ + 0.95;
  const group = new THREE.Group();
  group.name = 'House';
  group.position.set(cx, 0, cz);
  level.group.add(group);

  const part = (): Part => ({ plane: new THREE.Plane(new THREE.Vector3(0, -1, 0), WHOLE), cut: 0 });
  const parts: Record<PartName, Part> = { north: part(), south: part(), east: part(), west: part(), roof: part(), inside: part(), door: part() };
  /** Give everything in `object` its own material, cut off along the part's plane. Its shadow stays whole. */
  const belongTo = (object: THREE.Object3D, name: PartName) => {
    object.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      const own = mesh.material.clone();
      // (Cloning a material leaves out the code that gives it its ink and rim light.)
      own.onBeforeCompile = mesh.material.onBeforeCompile;
      own.clippingPlanes = [parts[name].plane];
      mesh.material = own;
    });
  };

  let loaded = false;
  /** Folded up by the gift: out of the level (see `takeAway`, below). */
  let away = false;
  /** Its loose parts are gathered into `group`, which is another's to move: from `takeAway` until `settle`. */
  let loose = false;
  let books: Usable[] = [];
  let axeUse: Usable | null = null;

  // ----- What stops the hero -----
  /** Every blocker of the house's own: they go where it goes. */
  const ownBlockers: Blocker[] = [];
  /** Each one's box in the house's own space, as built. */
  const ownBoxes = new Map<Blocker, [number, number, number, number]>();
  /** Every blocker of its own where the house stands now, turned as it is. */
  const seatBlockers = () => {
    for (const [b, [x0, x1, z0, z1]] of ownBoxes) {
      const [ax, az] = turnedBy(turn, x0, z0);
      const [bx, bz] = turnedBy(turn, x1, z1);
      Object.assign(b, { x0: cx + Math.min(ax, bx), x1: cx + Math.max(ax, bx), z0: cz + Math.min(az, bz), z1: cz + Math.max(az, bz) });
    }
  };
  const wall = 0.12;
  /** A box in the house's own space. Switched off, it has no height. */
  const block = (x0: number, x1: number, z0: number, z1: number, height: number, round?: number) => {
    const blocker: Blocker = { x0: cx + x0, x1: cx + x1, z0: cz + z0, z1: cz + z1, y0: 0, y1: height, ...(round ? { round } : {}) };
    level.blockers.push(blocker);
    ownBlockers.push(blocker);
    ownBoxes.set(blocker, [x0, x1, z0, z1]);
    return (on: boolean) => {
      blocker.y1 = on ? height : -1;
    };
  };
  const walls: Array<[number, number, number, number]> = [
    [-halfX - wall, halfX + wall, -halfZ - wall, -halfZ + wall],
    [-halfX - wall, -halfX + wall, -halfZ, halfZ],
    [halfX - wall, halfX + wall, -halfZ, halfZ],
    [-halfX - wall, -HOUSE.door, halfZ - wall, halfZ + wall],
    [HOUSE.door, halfX + wall, halfZ - wall, halfZ + wall],
  ];
  for (const [x0, x1, z0, z1] of walls) block(x0, x1, z0, z1, 2.1);
  const fallenDoorBlocks = block(DOOR_LEANS - 0.46, DOOR_LEANS + 0.46, halfZ, halfZ + 0.62, 1.8);
  const openDoorBlocks = block(-0.6, -0.42, halfZ - 0.94, halfZ - 0.05, 1.8);
  const bedBlocks = block(-2.06, -1.39, -1.5, -0.02, 0.4);
  const fireBlocks = block(-0.73, 0.03, -0.73, 0.03, 0.6, 0.38);
  const ladderBlocks = block(1.3, 1.8, halfZ + 0.5, halfZ + 0.9, 1.4);
  for (const off of [openDoorBlocks, bedBlocks, fireBlocks, ladderBlocks]) off(false);
  block(BENCH.x - 0.3, BENCH.x + 0.3, BENCH.z - 0.8, BENCH.z + 0.8, 0.8);
  block(BENCH.x - 0.36, BENCH.x + 0.12, BENCH.z + 0.96, BENCH.z + 1.44, 0.5, 0.24);

  // ----- What is to be built -----
  const slots: Slot[] = [];
  const logs = new Map<LogSpecies, THREE.Object3D>();
  let branches: THREE.Object3D | null = null;
  let heap: THREE.Object3D[] = [];
  const logShape = new THREE.CylinderGeometry(0.112, 0.112, 0.66, 12).rotateZ(Math.PI / 2);
  const builds = createBuilds(level, { save: options.save, logModel: (species) => logs.get(species) ?? logs.get('oak') ?? null, onHome: (slot, news) => options.onHome(slot, news) });
  const slope = Math.atan2(1.06, halfZ);

  const of = (step: StepId) => slots.filter((s) => s.step === step);
  /** The bench's work is done: its two logs are a ladder. */
  let ladderMade = false;
  const done = (step: StepId) => {
    if (step === 'bench') return ladderMade;
    const its = of(step);
    return its.length > 0 && its.every((s) => s.driven === 1);
  };
  const nextIn = (step: StepId) => of(step).find((s) => !s.species) ?? null;
  const available = (def: StepDef) => !done(def.id) && (!def.after || done(def.after));

  const UP = new THREE.Vector3(0, 1, 0);
  const loosePose: House['loosePose'] = (slot, side, position, turn) => {
    if (slot.step === 'build') return builds.loosePose(slot, side, position, turn);
    position.copy(slot.at);
    turn.copy(slot.turn);
    if (slot.step === 'wall') {
      // Standing a little out of the wall, not quite straight.
      position.x += side * 0.1;
      position.y += 0.012;
      turn.setFromAxisAngle(UP, 0.1 * side).multiply(slot.turn);
    } else if (slot.step === 'door') position.z += 0.07;
    else if (slot.step === 'ladder') position.z += 0.05;
    else if (slot.step !== 'roof') position.y += 0.03;
  };
  const _loose = new THREE.Vector3();
  const _turn = new THREE.Quaternion();
  const pose = (slot: Slot) => {
    if (!slot.object || slot.object === leaf) return;
    loosePose(slot, slot.side, _loose, _turn);
    // Hands push it faster and faster until it is stopped; a throw rises and comes down.
    const k = slot.step === 'roof' ? slot.driven : slot.driven ** 2;
    slot.object.position.lerpVectors(_loose, slot.home, k);
    if (slot.step === 'roof') slot.object.position.y += 0.16 * Math.sin(Math.PI * k);
    slot.object.quaternion.copy(_turn).slerp(slot.turn, k);
    if (slot.step === 'roof') slot.object.rotateX(slope * k);
  };

  // ----- The door: it leans by the wall, is carried, and then swings on its post -----
  const leaf = new THREE.Group();
  leaf.name = 'House_Door';
  const hinge = new THREE.Group();
  hinge.position.set(-0.47, 0, halfZ);
  group.add(hinge);
  let doorUse: Usable | null = null;
  let swing = 0;
  /** When it was hung: it does not swing open until the hands are off it. */
  let hungAt = -Infinity;

  // ----- The workbench, and the ladder made on it -----
  const tools = new Set<string>();
  const ladder = new THREE.Group();
  ladder.name = 'House_Ladder';
  let ladderUse: Usable | null = null;
  let workUse: Usable | null = null;
  const drop = (usable: Usable | null) => {
    const i = usable ? level.usables.indexOf(usable) : -1;
    if (i >= 0) level.usables.splice(i, 1);
  };
  /** With everything it takes on the bench, it can be worked on. */
  const offerWork = () => {
    if (workUse || ladderMade || nextIn('bench')) return;
    workUse = { kind: 'work', label: 'Build the ladder', x: cx + BENCH.x, z: cz + BENCH.z, radius: 0.3, height: 0.86 };
    level.usables.push(workUse);
  };
  const layOutLadder = () => {
    // Along the bench, its near rail toward whoever stands at it.
    ladder.position.set(cx + BENCH.x - 0.2, BENCH.top + 0.12, cz + BENCH.z);
    ladder.quaternion.setFromAxisAngle(UP, Math.PI / 2);
    level.group.add(ladder);
    ladderUse = { kind: 'carry', label: 'ladder', material: 'ladder', x: ladder.position.x, z: ladder.position.z, radius: 0.1, height: BENCH.top + 0.1, object: ladder };
    level.usables.push(ladderUse);
  };
  const made: House['made'] = () => {
    ladderMade = true;
    for (const slot of of('bench')) slot.object?.removeFromParent();
    drop(workUse);
    workUse = null;
    layOutLadder();
    save();
    return STEPS.find((d) => d.id === 'bench')!.news;
  };
  const foundTool = (id: string) => {
    tools.add(id);
    save();
  };

  // ----- The fire -----
  const flames = new THREE.Group();
  flames.position.set(-0.35, 0.26, -0.35);
  flames.visible = false;
  const tongue = new THREE.ConeGeometry(1, 1, 7, 3).translate(0, 0.5, 0);
  for (const [color, r, h, n] of [[0xd9531e, 0.14, 0.55, 5], [0xf2992e, 0.1, 0.42, 4], [0xffe08a, 0.06, 0.28, 3]] as const) {
    for (let i = 0; i < n; i++) {
      const flame = new THREE.Mesh(tongue, new THREE.MeshBasicMaterial({ color, toneMapped: false, depthWrite: false, transparent: true }));
      flame.renderOrder = 10 - r * 20; // the paler, inner ones show through the outer
      const a = (i / n) * Math.PI * 2 + r * 20;
      flame.position.set(Math.cos(a) * r * 1.1, 0, Math.sin(a) * r * 1.1);
      flame.userData = { r, h, phase: i * 2.1 + r * 40 };
      flames.add(flame);
    }
  }
  group.add(flames);
  // (There from the start, dark: a light that appears later makes every material build itself again.)
  const glow = new THREE.PointLight(0xffb46a, 0, 6, 1.4);
  glow.position.set(-0.35, 0.75, -0.35);
  group.add(glow);

  /** What changes in the house once a thing is home. */
  const settle = (slot: Slot) => {
    slot.driven = 1;
    pose(slot);
    if (slot.becomes) {
      slot.object?.removeFromParent();
      slot.becomes.visible = true;
    }
    if (slot.step === 'fire' && done('fire')) {
      flames.visible = true;
      fireBlocks(true);
    }
    if (slot.step === 'bed' && done('bed')) bedBlocks(true);
    if (slot.step === 'bench') offerWork();
    if (slot.step === 'ladder') ladderBlocks(true);
  };

  const place: House['place'] = (slot, side, species) => {
    if (slot.step === 'build') return builds.place(slot, side, species);
    let object: THREE.Object3D;
    if (slot.material === 'door') {
      object = leaf;
      hinge.add(leaf);
      leaf.position.set(slot.at.x - cx - hinge.position.x, slot.at.y, slot.at.z + 0.07 - cz - hinge.position.z);
      leaf.quaternion.copy(slot.turn);
      drop(doorUse);
    } else if (slot.material === 'ladder') {
      object = ladder;
      level.group.add(ladder);
      drop(ladderUse);
    } else {
      const model = slot.material === 'branch' ? branches : (logs.get(species) ?? logs.get('oak'));
      if (!model) object = new THREE.Mesh(logShape, new THREE.MeshToonMaterial({ color: slot.material === 'branch' ? 0x5c7434 : 0x7a5a3a }));
      else object = slot.material === 'branch' ? model.clone() : makeLog(model);
      belongTo(object, STEPS.find((d) => d.id === slot.step)!.part);
      level.group.add(object);
    }
    Object.assign(slot, { species, side, object, driven: 0, since: 0 });
    pose(slot);
    slot.ghost.visible = false;
    if (slot.step === 'bed') for (const h of heap) h.visible = false;
    save();
    return object;
  };

  const save = () => {
    if (!options.save) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...Object.fromEntries(STEPS.map((d) => [d.id, of(d.id).map((s) => s.species)])), tools: [...tools], ladderMade }));
    } catch {
      // Storage can be full or switched off; the house then lasts as long as the page.
    }
  };
  const restore = () => {
    if (!options.save) return;
    try {
      const kept = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as (Partial<Record<StepId, Array<LogSpecies | null>>> & { ladderMade?: boolean }) | null;
      const old = JSON.parse(localStorage.getItem(OLD_KEY) ?? '[]') as Array<{ species?: LogSpecies } | null>;
      const read = kept ?? { wall: old.map((s) => s?.species ?? null) };
      ladderMade = kept?.ladderMade === true;
      const wanted = STEPS.flatMap((d) => of(d.id).map((slot, i) => ({ slot, species: read[d.id]?.[i] })));
      for (const { slot, species } of wanted) {
        if (!species || !SPECIES.includes(species)) continue;
        place(slot, 1, species);
        settle(slot);
      }
      if (ladderMade) {
        for (const slot of of('bench')) slot.object?.removeFromParent();
        if (!done('ladder')) layOutLadder();
      }
    } catch {
      // Unreadable: start from the ruin.
    }
  };

  /** (Set further down, where the folding is; called once the model has come.) */
  const late: { turnKept: (() => void) | null } = { turnKept: null };
  void (async () => {
    const [shack, boughs, bench, rungs, yard] = await Promise.all([
      loadStaticGlb('home/house_shack.glb'),
      loadStaticGlb('land/branches.glb'),
      loadStaticGlb('home/workbench.glb'),
      loadStaticGlb('home/ladder.glb'),
      loadStaticGlb('home/yard.glb'),
      ...SPECIES.map(async (species) => {
        const model = await loadStaticGlb(`land/log_${species}.glb`);
        if (model) logs.set(species, model);
      }),
    ]);
    branches = boughs ?? null;
    if (bench) {
      bench.position.set(BENCH.x, 0, BENCH.z);
      group.add(bench);
    }
    if (rungs) ladder.add(rungs);
    if (yard) {
      // The old fence is the yard's, not the house's: it stays where the house was first built, wherever the house goes.
      yard.position.set(HOUSE.x, 0, HOUSE.z);
      level.group.add(yard);
      const fence = (x0: number, x1: number, z0: number, z1: number, height: number, round?: number) =>
        level.blockers.push({ x0: HOUSE.x + x0, x1: HOUSE.x + x1, z0: HOUSE.z + z0, z1: HOUSE.z + z1, y0: 0, y1: height, ...(round ? { round } : {}) });
      for (const point of yard.children) {
        const { x, z } = point.position;
        if (point.name.startsWith('post_')) fence(x - 0.08, x + 0.08, z - 0.08, z + 0.08, 0.9, 0.08);
        else if (point.name.startsWith('railx_')) fence(x, x + 1.5, z - 0.05, z + 0.05, 0.8);
        else if (point.name.startsWith('railz_')) fence(x - 0.05, x + 0.05, z, z + 1.5, 0.8);
      }
    }
    if (!shack) {
      // No model yet: plain walls where the real ones would be.
      const grey = new THREE.MeshStandardMaterial({ color: 0x6b5a4a, roughness: 0.92 });
      for (const [x0, x1, z0, z1] of walls) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 1.9, z1 - z0), grey);
        box.position.set((x0 + x1) / 2, 0.95, (z0 + z1) / 2);
        group.add(box);
      }
      fallenDoorBlocks(false);
      loaded = true;
      return;
    }

    const later = new Map<string, THREE.Object3D>();
    const points = new Map<string, THREE.Object3D>();
    for (const child of [...shack.children]) {
      const name = child.name.split('_')[0];
      if (name === 'slot') {
        points.set(child.name, child);
      } else if (name === 'door') {
        belongTo(child, 'door');
        leaf.add(child);
      } else if (/^(patch|bedding)/.test(name)) {
        belongTo(child, name.startsWith('patch') ? 'roof' : 'inside');
        child.visible = false;
        later.set(name, child);
        group.add(child);
      } else {
        belongTo(child, name in parts ? (name as PartName) : 'inside');
        group.add(child);
        if (name === 'heap') heap.push(child);
      }
    }

    for (const def of STEPS) {
      def.needs.forEach((material, i) => {
        const point = points.get(`slot_${def.id}_${i + 1}`);
        if (!point) return;
        const home = point.position.clone().add(group.position);
        // The roof is reached over the eave, from the ladder; what is laid there is pushed on up.
        const at = def.id === 'roof' ? new THREE.Vector3(THREE.MathUtils.lerp(LADDER.x, home.x, 0.6), 2.22, cz + halfZ + 0.42) : home.clone();
        if (def.id === 'bench') at.y += 0.14; // let go a little above, and dropped
        const shape =
          material === 'door'
            ? new THREE.BoxGeometry(0.92, 1.7, 0.12)
            : material === 'ladder'
              ? new THREE.BoxGeometry(2.4, 0.06, 0.4).translate(0, -0.07, 0.18)
            : def.id === 'roof'
              ? new THREE.BoxGeometry(0.8, 0.06, 0.6)
              : material === 'branch'
                ? new THREE.BoxGeometry(0.68, 0.08, 0.6)
                : logShape;
        const clip = parts[def.id === 'door' ? 'south' : def.part].plane;
        const ghost = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0, depthWrite: false, clippingPlanes: [clip] }));
        ghost.position.copy(home);
        ghost.quaternion.copy(point.quaternion);
        if (def.id === 'roof') ghost.rotateX(slope);
        ghost.visible = false;
        level.group.add(ghost);
        if (material === 'ladder') {
          // Its length up the lean, its far rail to the east.
          const up = new THREE.Vector3(0, 1, -LADDER.lean).normalize();
          const east = new THREE.Vector3(1, 0, 0);
          point.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(up, new THREE.Vector3().crossVectors(east, up), east));
          ghost.quaternion.copy(point.quaternion);
        }
        const becomes = def.id === 'roof' ? later.get(`patch${i + 1}`) : material === 'branch' ? later.get(`bedding${i - 4}`) : undefined;
        slots.push({ step: def.id, material, at, home, turn: point.quaternion.clone(), species: null, driven: 0, since: 0, side: 1, object: null, becomes: becomes ?? null, ghost });
      });
    }

    // The old door, off its post and leaning on the wall, its crossbars outward.
    leaf.position.set(cx + DOOR_LEANS, 0.86, cz + halfZ + 0.47);
    leaf.quaternion.setFromEuler(new THREE.Euler(-0.2, 0, 0)).multiply(_turn.setFromAxisAngle(UP, Math.PI));
    level.group.add(leaf);
    doorUse = { kind: 'carry', label: 'door', material: 'door', x: leaf.position.x, z: leaf.position.z, radius: 0.12, height: 0.86, object: leaf };
    level.usables.push(doorUse);
    restore();
    builds.restore();
    const before = level.usables.length;
    shelfWithBook(level, group, (object) => belongTo(object, 'inside'));
    books = level.usables.slice(before);

    // The axe, left in the chopping block when whoever lived here went.
    const axe = tools.has('axe') ? null : options.toolModel('axe');
    if (axe) {
      axe.position.set(cx + BENCH.x - 0.16, 0.86, cz + BENCH.z + 1.2);
      axe.quaternion.setFromEuler(new THREE.Euler(0.12, 0.9, Math.PI - 0.28));
      level.group.add(axe);
      axeUse = { kind: 'item', label: 'the old axe', tool: 'axe', x: axe.position.x, z: axe.position.z, radius: 0.1, height: 0.86, object: axe };
      level.usables.push(axeUse);
    }
    loaded = true;
    // Kept turned: it was made as built, and is now turned where it stands. (What was made on its ground was kept
    // where it then stood, turned already.)
    late.turnKept?.();
  })();

  const within = (x: number, z: number, margin = 0) => {
    if (away) return false;
    const [lx, lz] = local(x, z);
    return Math.abs(lx) < halfX + margin && Math.abs(lz) < halfZ + margin;
  };
  /** Every repair is done: nothing of it is waited for, put in by hand or climbed to any more, and it can be set down turned. */
  const whole = () => STEPS.every((d) => done(d.id));

  // ----- Folded up, and set down elsewhere (the hero's gift: gift/houseGift.ts) -----
  let gathered: THREE.Object3D[] = [];
  let outBlockers: Blocker[] = [];
  let outUsables: Usable[] = [];
  let lifted: Lifted | null = null;
  const inPlot = (x: number, z: number) => {
    const [lx, lz] = local(x, z);
    return lx > PLOT.x0 && lx < PLOT.x1 && lz > PLOT.z0 && lz < PLOT.z1;
  };
  /** (Its own parts only, and not what is made on its ground: to turn a house kept turned, at the start.) */
  let ownOnly = false;
  const busy = () => !loaded || loose !== away || slots.some((s) => s.species && s.driven < 1) || !!doorUse?.taken || !!ladderUse?.taken || builds.aiming !== null;
  const takeAway: House['takeAway'] = (solid = false) => {
    if (away || busy()) return null;
    // Every part of it that lies loose in the level (logs put in, the ghosts of the next steps, the door leaning, the
    // ladder, the axe in its block) and what is made on its ground: into the one object, where they are.
    const mine = new Set<THREE.Object3D>();
    for (const slot of slots) {
      slot.ghost.visible = false;
      mine.add(slot.ghost);
      if (slot.object?.parent === level.group) mine.add(slot.object);
    }
    for (const u of [doorUse, ladderUse, axeUse]) if (u?.object?.parent === level.group && level.usables.includes(u) && inPlot(u.x, u.z)) mine.add(u.object);
    lifted = ownOnly ? { sites: [], objects: [], blockers: 0 } : builds.lift(inPlot, solid);
    gathered = [...mine, ...lifted.objects];
    group.updateMatrixWorld(true);
    for (const object of gathered) group.attach(object);
    // Out of the level: what stops him, and what he can use.
    outBlockers = solid ? [] : ownBlockers.filter((b) => level.blockers.includes(b));
    for (const b of outBlockers) level.blockers.splice(level.blockers.indexOf(b), 1);
    outUsables = [doorUse, ladderUse, workUse, axeUse, ...books].filter((u): u is Usable => !!u && level.usables.includes(u) && inPlot(u.x, u.z));
    for (const u of outUsables) level.usables.splice(level.usables.indexOf(u), 1);
    away = loose = true;
    HOUSE_AT.away = true;
    for (const p of Object.values(parts)) Object.assign(p, { cut: 0 }).plane.constant = WHOLE;
    return { surfaces: 0, blockers: outBlockers.length + lifted.blockers, usables: outUsables.length, made: lifted.sites.length, objects: gathered.length };
  };
  const setDown: House['setDown'] = (x, z, quarters) => {
    if (!away || !lifted || !Number.isFinite(x + z)) return null;
    // (Only a house with every repair done is turned: see `turns`.)
    const to = quarters !== undefined && Number.isFinite(quarters) && whole() ? ((Math.round(quarters) % 4) + 4) % 4 : turn;
    const by = (to - turn + 4) % 4;
    const [dx, dz] = [x - cx, z - cz];
    const was = { x: cx, z: cz };
    /** From where it was to where it is now, turned about the house's middle. */
    const move = (p: { x: number; z: number }) => {
      const [rx, rz] = turnedBy(by, p.x - was.x, p.z - was.z);
      p.x = x + rx;
      p.z = z + rz;
    };
    for (const u of outUsables) {
      move(u);
      level.usables.push(u);
    }
    // (The places of its repairs keep to a house not turned: none is used once all are done, and only then is it turned.)
    for (const slot of slots) {
      for (const p of [slot.at, slot.home]) {
        p.x += dx;
        p.z += dz;
      }
    }
    move(LADDER);
    [cx, cz, turn] = [x, z, to];
    seatBlockers();
    level.blockers.push(...outBlockers);
    const moved: HouseMoved = { surfaces: 0, blockers: outBlockers.length + lifted.blockers, usables: outUsables.length, made: lifted.sites.length, objects: gathered.length };
    builds.setDown(lifted, dx, dz, by ? { x: was.x, z: was.z, quarters: by } : undefined);
    [outBlockers, outUsables, lifted] = [[], [], null];
    away = false;
    Object.assign(HOUSE_AT, { x: cx, z: cz, away: false, turn });
    return moved;
  };
  const comeToRest: House['settle'] = () => {
    if (!loose || away) return;
    group.position.set(cx, 0, cz);
    group.rotation.set(0, (turn * Math.PI) / 2, 0);
    group.scale.setScalar(1);
    group.updateMatrixWorld(true);
    for (const object of gathered) level.group.attach(object);
    gathered = [];
    loose = false;
    // (Exactly where their places say, not where the sums of being carried left them. Turned, they are where the
    // house's own turning put them: their places are those of a house not turned.)
    if (turn === 0) {
      for (const slot of slots) {
        slot.ghost.position.copy(slot.home);
        if (slot.object?.parent === level.group) pose(slot);
      }
    }
  };
  late.turnKept = () => {
    if (!keptPlace?.turn || !whole()) return;
    ownOnly = true;
    if (takeAway()) {
      setDown(cx, cz, keptPlace.turn);
      comeToRest();
    }
    ownOnly = false;
  };
  const keepPlace: House['keepPlace'] = () => {
    if (!options.save || trying) return;
    try {
      localStorage.setItem(PLACE_KEY, JSON.stringify({ x: cx, z: cz, away, turn }));
    } catch {
      // Storage can be full or switched off: it then stands where it is as long as the page.
    }
  };

  const siteFor: House['siteFor'] = (x, z, material) => {
    if (away) return builds.siteFor(x, z, material);
    const inside = within(x, z);
    let best: Site | null = null;
    let bestWay = 1.7;
    for (const def of STEPS) {
      if (!available(def)) continue;
      const slot = nextIn(def.id);
      if (!slot || slot.material !== material) continue;
      let side: 1 | -1 = 1;
      const toward = new THREE.Vector2(0, -1);
      if (def.id === 'wall') {
        // From outside, only from before this wall: not round a corner.
        if (!inside && x < cx + halfX + 0.1) continue;
        side = inside ? -1 : 1;
        toward.set(-side, 0);
      } else if (def.id === 'door' || def.id === 'roof' || def.id === 'ladder') {
        if (z < cz + halfZ + 0.1) continue;
      } else if (def.id === 'bench') {
        if (inside || x > cx + BENCH.x) continue;
        toward.set(1, 0);
      } else {
        if (!inside) continue;
        if (def.id === 'fire' && z < slot.at.z) side = -1;
        toward.set(0, -side);
        if (material === 'branch') toward.set(-1, 0);
      }
      const low = slot.at.y < 0.7;
      const y = slot.at.y;
      // Further back for one that goes by the face; closer in for one above the shoulder, which takes the arms' whole length.
      // (Low, by as much as his knees need in a squat before a log's round and the wall it lies on: at 0.45 his shins went 6 cm in.)
      const close = low ? (material === 'branch' ? 0.55 : 0.53) : ACTIONS.place.standOff + 0.07 * THREE.MathUtils.smoothstep(y, 1, 1.3) * (1 - THREE.MathUtils.smoothstep(y, 1.42, 1.62));
      const climb = def.id === 'roof';
      const stand = climb ? new THREE.Vector2(LADDER.x, LADDER.z + 0.27) : new THREE.Vector2(slot.at.x, slot.at.z).addScaledVector(toward, -(low ? close : close + 0.26));
      const way = Math.hypot(stand.x - x, stand.y - z);
      if (way > bestWay) continue;
      bestWay = way;
      best = { slot, side, stand, close, toward, low, climb, say: def.say[material] ?? 'Place' };
    }
    // Something being made from a book was chosen on purpose: within reach of it, it comes first.
    const making = builds.siteFor(x, z, material);
    if (making && (!best || Math.hypot(making.slot.home.x - x, making.slot.home.z - z) < 1.8 || Math.hypot(making.stand.x - x, making.stand.y - z) < bestWay)) return making;
    return best;
  };

  const status: House['status'] = (x, z, carrying) => {
    const making = builds.status(x, z);
    if (making) return making;
    if (away || !slots.length || !within(x, z, 3.5)) return null;
    if (!tools.has('axe')) return 'An abandoned house · look for a tool at the old workbench';
    const open = STEPS.filter(available);
    const [lx, lz] = local(x, z);
    const atBench = Math.hypot(lx - BENCH.x, lz - BENCH.z) < 1.9 ? open.find((d) => d.id === 'bench') : undefined;
    const def = atBench ?? open.find((d) => carrying && nextIn(d.id)?.material === carrying) ?? open[0];
    if (!def) return null;
    const count: Record<Material, number> = { log: 0, branch: 0, door: 0, ladder: 0, stick: 0, half_log: 0, rail: 0, short_rail: 0, made: 0 };
    for (const s of of(def.id)) if (s.species) count[s.material]++;
    return def.status(count);
  };

  // ----- Out of the camera's way -----
  const _from = new THREE.Vector3();
  const _to = new THREE.Vector3();
  const _p = new THREE.Vector3();
  const wanted: Record<PartName, boolean> = { north: false, south: false, east: false, west: false, roof: false, inside: false, door: false };
  /** Does the line of sight pass through this wall, or close over the top of it? */
  const crosses = (axis: 'x' | 'z', at: number, halfAcross: number) => {
    const a = _from[axis] - at;
    const b = _to[axis] - at;
    if (a * b > 0 && Math.abs(b) > 0.45) return false;
    _p.lerpVectors(_from, _to, a * b > 0 ? 1 : a / (a - b || 1));
    return Math.abs(axis === 'x' ? _p.z : _p.x) < halfAcross + 0.35 && _p.y < 2.9;
  };

  let time = 0;
  // (Read at once: the hero is handed what was found before the house itself has loaded.)
  if (options.save) {
    try {
      const kept = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as { tools?: string[] } | null;
      for (const id of kept?.tools ?? []) tools.add(id);
    } catch {
      // Unreadable: nothing found yet.
    }
  }

  const update: House['update'] = (dt, focus, camera, carrying) => {
    time += dt;
    builds.update(dt, focus, carrying);
    if (loose) {
      // Folded up, or on its way: whole, and another's to move.
      flicker();
      return;
    }
    _from.copy(focus).sub(group.position);
    _to.copy(camera).sub(group.position);
    // (Into the house's own space: its walls are named by the side they were built on.)
    if (turn) for (const v of [_from, _to]) [v.x, v.z] = turnedBy(4 - turn, v.x, v.z);
    wanted.north = crosses('z', -halfZ, halfX);
    wanted.south = crosses('z', halfZ, halfX);
    wanted.east = crosses('x', halfX, halfZ);
    wanted.west = crosses('x', -halfX, halfZ);
    const hung = leaf.parent === hinge;
    wanted.door = hung && wanted.south; // (carried about, it stays whole)
    wanted.roof = within(focus.x, focus.z);
    for (let i = 1; i <= 16 && !wanted.roof; i++) {
      _p.lerpVectors(_from, _to, i / 16);
      wanted.roof = Math.abs(_p.x) < halfX + 0.5 && Math.abs(_p.z) < halfZ + 0.5 && _p.y > 1.6 && _p.y < 3.5;
    }
    for (const name of Object.keys(parts) as PartName[]) {
      const p = parts[name];
      p.cut += ((wanted[name] ? 1 : 0) - p.cut) * (1 - Math.exp(-9 * dt));
      const [whole, low] = name === 'roof' ? [3.5, ROOF_CUT] : [2.2, WALL_STUB];
      p.plane.constant = p.cut < 0.004 ? WHOLE : THREE.MathUtils.lerp(whole, low, p.cut);
    }

    // ----- What has just been put in place goes home by itself -----
    for (const slot of slots) {
      if (!slot.species || slot.driven === 1) continue;
      slot.since += dt;
      slot.driven = THREE.MathUtils.clamp((slot.since - 0.06) / (slot.step === 'roof' ? 0.5 : 0.17), 0, 1);
      pose(slot);
      if (slot.driven < 1) continue;
      settle(slot);
      if (slot.step === 'door') hungAt = time;
      options.onHome(slot, done(slot.step) ? STEPS.find((d) => d.id === slot.step)!.news : null);
    }

    // ----- The empty places: the next step faintly to anyone close by, and plainly to someone bringing what it needs -----
    const open = STEPS.filter(available);
    for (const def of STEPS) {
      const next = nextIn(def.id);
      const bringing = carrying !== null && next?.material === carrying;
      for (const slot of of(def.id)) {
        const near = 1 - THREE.MathUtils.smoothstep(Math.hypot(focus.x - slot.home.x, focus.z - slot.home.z), 2, 6);
        let strength = 0;
        if (!slot.species && open.includes(def)) {
          if (bringing && slot === next) strength = 0.42 + 0.14 * Math.sin(time * 4);
          else if (def === open[0] || bringing) strength = 0.09 * near;
        }
        slot.ghost.visible = strength > 0.005;
        (slot.ghost.material as THREE.MeshBasicMaterial).opacity = strength;
      }
    }

    // ----- The door opens inward for someone at it, and falls to behind them -----
    if (slots.length) fallenDoorBlocks(leaf.parent === level.group && Math.abs(leaf.position.x - cx - DOOR_LEANS) < 0.01 && leaf.position.y > 0.8);
    if (hung) {
      const atDoor = done('door') && time - hungAt > 0.8 && Math.hypot(_from.x, _from.z - halfZ) < 1.35;
      swing += ((atDoor ? 1 : 0) - swing) * (1 - Math.exp(-(atDoor ? 9 : 4) * dt));
      hinge.rotation.y = swing * 1.6;
      openDoorBlocks(swing > 0.9);
      // Pushed home from a hand's breadth out.
      const slot = of('door')[0];
      leaf.position.z = slot.at.z - cz - halfZ + 0.07 * (1 - slot.driven);
    }

    flicker();
  };
  const flicker = () => {
    if (flames.visible) {
      for (const flame of flames.children) {
        const { r, h, phase } = flame.userData as { r: number; h: number; phase: number };
        const lick = 0.75 + 0.2 * Math.sin(time * 9 + phase) + 0.12 * Math.sin(time * 17.3 + phase * 2);
        flame.scale.set(r * (1.1 - 0.2 * lick), h * lick, r * (1.1 - 0.2 * lick));
        flame.rotation.set(0.14 * Math.sin(time * 5 + phase), 0, 0.14 * Math.cos(time * 6.1 + phase));
      }
      glow.intensity = 2.6 + 0.35 * Math.sin(time * 11) + 0.25 * Math.sin(time * 23.7);
    }
  };

  const warmth: House['warmth'] = (x, z) => {
    if (!flames.visible || away) return 0;
    const [lx, lz] = local(x, z);
    return 1 - THREE.MathUtils.smoothstep(Math.hypot(lx - flames.position.x, lz - flames.position.z), 1, 3);
  };

  return {
    warmth, siteFor, loosePose, place, done, made, tools, foundTool, status, update, slots, builds,
    model: group,
    get loaded() {
      return loaded;
    },
    get away() {
      return away;
    },
    get busy() {
      return busy();
    },
    keptAway: keptPlace?.away === true,
    get turn() {
      return turn;
    },
    get turns() {
      return loaded && whole();
    },
    takeAway,
    setDown,
    settle: comeToRest,
    keepPlace,
  };
}
