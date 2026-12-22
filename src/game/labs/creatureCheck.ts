import * as THREE from 'three';
import { CREATURES, type CheckName, type Kind, type Subject } from '../creatures/creatures';
import { FOREST, type Level } from '../world/level';

/**
 * The movement check: `npm run check:creatures` (scripts/check_creatures.mjs).
 *
 * Plays every creature through every act on open ground, with the game's own code, and measures how
 * it moves. A still picture cannot show that a creature is dragged, skates or floats: each pose can
 * be right and the motion wrong, as it was with the rabbit's first run. The feet are read back from
 * the bones as drawn, not from what the code meant them to do.
 */

/** What is measured, and the most it may be. */
export const LIMITS: Record<CheckName, { most: number; unit: string; what: string }> = {
  gravity: { most: 1.5, unit: 'm/s²', what: 'how far the fall is from 9.8' },
  air: { most: 0.1, unit: 'm/s', what: 'speed over the ground gained or lost in the air' },
  start: { most: 45, unit: 'm/s²', what: 'hardest start or stop' },
  slide: { most: 1.5, unit: 'cm', what: 'furthest a foot slides while it holds the ground' },
  ground: { most: 1.5, unit: 'cm', what: 'furthest a foot that is down is from the ground, or any foot under it' },
  pop: { most: 4, unit: 'cm', what: 'furthest its trunk goes up or down in one frame (at 60 a second) with the ground under it' },
  rate: { most: 8, unit: '%', what: 'difference in distance gone at 30, 60 and 144 frames a second' },
  aside: { most: 15, unit: 'degrees', what: 'furthest it swims or flies from the way it faces' },
  unpushed: { most: 1, unit: 'W/kg', what: 'speed or height gained in water or air with no stroke of tail or wings' },
  strays: { most: 1, unit: 'cm', what: 'furthest a bone is above the water or under its bed, when it is not leaping' },
};

export interface Row {
  creature: string;
  scenario: string;
  found: Partial<Record<CheckName, number>>;
  /** Why it could not be measured, if it could not. */
  broken?: string;
}
export interface Finding {
  row: Row;
  check: CheckName;
  value: number;
  allowed: string | null;
}

const GRAVITY = 9.8;

/** Open ground. */
const open: Level = {
  group: new THREE.Group(),
  surfaces: [{ x0: FOREST.x - 90, x1: FOREST.x + 90, z0: FOREST.z - 90, z1: FOREST.z + 90, y0: 0, y1: 0 }],
  blockers: [],
  spawn: { x: FOREST.x, y: 0, z: FOREST.z },
  cameraSolids: [],
  usables: [],
  trees: [],
  placeName: () => '',
};

interface Scenario {
  name: string;
  /** Called before every frame. */
  lead: (one: Subject, frame: number, dt: number) => void;
  /** Struck or pushed: its speed may change at once. */
  pushed?: boolean;
  seconds: number;
}

function scenarios(kind: Kind): Scenario[] {
  const out: Scenario[] = [];
  for (const act of kind.acts) {
    const times = kind.travels[act] ?? 1;
    let done = 0;
    if (act === 'hurt') {
      out.push({ name: 'struck', pushed: true, seconds: 2.5, lead: (one, frame) => void (frame === 0 && one.struck(0, -1)) });
      continue;
    }
    out.push({
      name: times > 1 ? `${act} x${times}` : act,
      seconds: times > 1 ? 4.5 : 3.6,
      lead: (one, frame) => {
        if (frame === 0) done = 0;
        if (act === 'idle' || one.busy || done >= times) return;
        done++;
        one.play(act);
      },
    });
  }
  out.push({ name: 'turning about', seconds: 2.5, lead: (one, frame) => void (frame === 0 && (one.heading = one.yaw + 2.4)) });
  for (const [act, times] of Object.entries(kind.travels)) {
    let done = 0;
    out.push({
      name: `${act}, swerving`,
      seconds: 4.5,
      lead: (one, frame) => {
        if (frame === 0) done = 0;
        if (one.busy || done >= times) return;
        done++;
        one.heading = one.yaw + (done % 2 ? 0.7 : -0.7);
        one.play(act);
      },
    });
  }
  return out;
}

/** Everything chance decides is the same in every run. */
function steadied<T>(run: () => T): T {
  const real = Math.random;
  let seed = 20141;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  try {
    return run();
  } finally {
    Math.random = real;
  }
}

/** A tail or a wing that has gone less than this, against the body, in this many seconds is doing nothing. */
const STROKE = { far: 0.006, over: 0.12 };

function play(one: Subject, scenario: Scenario, fps: number, tank?: number): { found: Partial<Record<CheckName, number>>; gone: number } {
  const dt = 1 / fps;
  one.play('idle');
  one.placeAt(FOREST.x, FOREST.z - 20, 0);
  one.yaw = one.heading = 0;
  for (let i = 0; i < fps; i++) one.update(dt, open);
  const start = new THREE.Vector2(one.body.x, one.body.z);

  const found: Partial<Record<CheckName, number>> & { air: number; start: number; slide: number; ground: number; pop: number } = { air: 0, start: 0, slide: 0, ground: 0, pop: 0 };
  if (one.pushes) Object.assign(found, { aside: 0, unpushed: 0 });
  if (tank !== undefined) found.strays = 0;
  /** For what swims or flies: how far the tail or wing has gone lately, and the energy a kilogram of it has. */
  const strokes: number[] = [];
  const energies: number[] = [];
  let tip = one.pushes?.();
  const bones: THREE.Object3D[] = [];
  if (tank !== undefined) one.object.traverse((o) => void ((o as THREE.Bone).isBone && bones.push(o)));
  const _at = new THREE.Vector3();
  /** The first bone is the trunk; with no bones, it is all of it. */
  let trunk: THREE.Object3D = one.object;
  one.object.traverse((o) => void (trunk === one.object && (o as THREE.Bone).isBone && (trunk = o)));
  one.object.updateMatrixWorld(true);
  let high = trunk.getWorldPosition(_at).y;
  const falls: number[] = [];
  /** Where each foot came down. */
  const held = new Map<string, THREE.Vector3>();
  let before = { x: one.body.x, z: one.body.z, speed: 0, height: 0, rise: 0, flown: 0 };
  let gone = 0;
  for (let frame = 0; frame < scenario.seconds * fps; frame++) {
    scenario.lead(one, frame, dt);
    one.update(dt, open);
    // (A frame can take no time at all: two drawn in the same instant. It must change nothing.)
    if (frame % 7 === 3) one.update(0, open);
    const feet = one.contacts();
    const speed = Math.hypot(one.body.x - before.x, one.body.z - before.z) / dt;
    gone += speed * dt;
    const height = one.object.position.y;
    const rise = (height - before.height) / dt;
    const flown = (one.falling ? one.falling() : feet.every((f) => !f.down) && height > 0) ? before.flown + 1 : 0;
    one.object.updateMatrixWorld(true);
    const stood = trunk.getWorldPosition(_at).y;
    if ((one.pushes ? feet.some((f) => f.down) : feet.length > 0) && !flown && !before.flown) found.pop = Math.max(found.pop, Math.abs(stood - high) * 100);
    high = stood;
    if (![speed, height, ...feet.flatMap((f) => f.at.toArray())].every(Number.isFinite)) throw new Error(`not a number at ${(frame * dt).toFixed(2)} s`);
    if (!scenario.pushed) {
      // (Not the frame it left the ground in, which is part push, nor the change from that one to the next.)
      if (flown > 2) found.air = Math.max(found.air, Math.abs(speed - before.speed));
      found.start = Math.max(found.start, Math.abs(speed - before.speed) / dt);
      if (flown > 2) falls.push((before.rise - rise) / dt);
    }
    for (const foot of feet) {
      found.ground = Math.max(found.ground, (foot.down ? Math.abs(foot.at.y - REST(one, foot.name)) : REST(one, foot.name) - foot.at.y) * 100);
      const spot = held.get(foot.name);
      if (!foot.down) held.delete(foot.name);
      else if (!spot) held.set(foot.name, foot.at.clone());
      else if (!scenario.pushed) found.slide = Math.max(found.slide, Math.hypot(foot.at.x - spot.x, foot.at.z - spot.z) * 100);
    }
    if (one.pushes && tip) {
      const now = one.pushes();
      strokes.push(now.distanceTo(tip));
      tip = now;
      // (In water it weighs next to nothing, so height costs it nothing.)
      const all = Math.hypot(speed, rise);
      energies.push(all ** 2 / 2 + (tank === undefined ? GRAVITY * height : 0));
      const n = Math.round(STROKE.over * fps);
      const carried = flown > 0 || feet.some((f) => f.down);
      if (carried) strokes.length = energies.length = 0;
      else if (energies.length > 2 * n) {
        const stroked = strokes.slice(-2 * n).reduce((sum, d) => sum + d, 0);
        if (stroked < STROKE.far && !scenario.pushed) found.unpushed = Math.max(found.unpushed!, (energies[energies.length - 1] - energies[energies.length - 1 - n]) / STROKE.over);
        if (speed > 0.5) {
          const way = Math.atan2(one.body.x - before.x, one.body.z - before.z);
          found.aside = Math.max(found.aside!, Math.abs(Math.atan2(Math.sin(way - one.yaw), Math.cos(way - one.yaw))) * (180 / Math.PI));
        }
      }
    }
    if (tank !== undefined && !one.leaving?.() && !flown && before.flown === 0) {
      one.object.updateMatrixWorld(true);
      for (const bone of bones) {
        const y = bone.getWorldPosition(_at).y;
        found.strays = Math.max(found.strays!, (y - tank) * 100, -y * 100);
      }
    }
    before = { x: one.body.x, z: one.body.z, speed, height, rise, flown };
  }
  falls.sort((a, b) => a - b);
  const all: Partial<Record<CheckName, number>> = { ...found };
  if (falls.length > 4) all.gravity = Math.abs(falls[falls.length >> 1] - GRAVITY);
  return { found: all, gone: Math.max(gone, start.distanceTo(new THREE.Vector2(one.body.x, one.body.z))) };
}

/** How high each foot's point is when it stands at rest: a paw has some thickness. */
const rests = new WeakMap<object, Map<string, number>>();
function REST(one: Subject, name: string): number {
  return rests.get(one)?.get(name) ?? 0;
}
function learnRest(one: Subject): void {
  one.placeAt(FOREST.x, FOREST.z - 20, 0);
  rests.set(one, new Map(one.contacts().map((c) => [c.name, c.at.y])));
}

export async function checkCreature(name: string, kind: Kind): Promise<Row[]> {
  const one = await kind.make();
  if (!one) return [{ creature: name, scenario: 'loading', found: {}, broken: 'its model is missing' }];
  learnRest(one);
  return scenarios(kind).map((scenario) => {
    const row: Row = { creature: name, scenario: scenario.name, found: {} };
    try {
      const runs = [30, 60, 144].map((fps) => steadied(() => play(one, scenario, fps, kind.tank)));
      row.found = runs[1].found;
      const far = runs.map((r) => r.gone);
      if (Math.min(...far) > 0.3) row.found.rate = ((Math.max(...far) - Math.min(...far)) / far[1]) * 100;
    } catch (error) {
      row.broken = String(error instanceof Error ? error.message : error);
    }
    return row;
  });
}

export function judge(rows: Row[], allowed: Kind['allowed']): Finding[] {
  return rows.flatMap((row) =>
    (Object.keys(LIMITS) as CheckName[]).flatMap((check) => {
      const value = row.found[check];
      if (value === undefined || value <= LIMITS[check].most) return [];
      const let_ = allowed?.[check];
      return [{ row, check, value, allowed: let_ && value <= let_.upTo ? let_.why : null }];
    })
  );
}

/**
 * A creature that moves as the rabbit's first run did: still on the ground, at full speed the moment
 * it leaves it, and down at twice gravity. The check is tried on it every time: if this one passes,
 * the check is broken.
 */
function dragged(towed = false): Subject {
  const object = new THREE.Group();
  const body = { x: 0, y: 0, z: 0, vx: 0, vz: 0, radius: 0.2, height: 0.5 };
  const one: Record<string, any> = {
    object, body, yaw: 0, heading: 0, air: 0, act: 'idle', time: 0, forcedFace: null,
    get busy() { return one.act !== 'idle'; },
    placeAt(x: number, z: number) { Object.assign(body, { x, z }); one.air = 0; object.position.set(x, 0, z); },
    play(act: string) { one.act = act; one.time = 0; },
    struck() {}, nudge() {}, measure: () => ({}),
    update(dt: number) {
      one.time += dt;
      const u = (one.time - 0.06) / 0.24;
      one.air = 0;
      if (one.act === 'run' && u > 0 && u < 1) {
        one.air = 4 * 0.13 * u * (1 - u);
        body.z += 5.6 * dt;
      }
      // A foot that is said to be down, under a body that goes on regardless.
      if (one.act === 'run' && one.time > 0.36) one.play('idle');
      if (one.act === 'skate') body.z += 0.4 * dt;
      // In the water or the air: along sideways, faster and higher, with nothing beating.
      if (one.act === 'tow') [body.x, one.air] = [body.x + Math.min(2, one.time * 2) * dt, Math.min(0.4, one.time * 0.3)];
      object.position.set(body.x, one.air, body.z);
      // Pulled down further at every frame, and let go at once.
      if (one.act === 'skate') object.position.y = -0.09 * ((one.time * 5) % 1);
    },
    contacts: () => (towed ? [] : [{ name: 'foot', at: object.position.clone(), down: one.air <= 0 }]),
    ...(towed ? { falling: () => false, pushes: () => new THREE.Vector3() } : {}),
  };
  if (towed) object.add(new THREE.Bone());
  return one as unknown as Subject;
}

export async function selfTest(): Promise<string[]> {
  const kind: Kind = { make: async () => dragged(), acts: ['run', 'skate'], faces: [], middle: 0, half: 0, face: { ahead: 0, up: 0, half: 0 }, travels: { run: 5 } };
  const caught = new Set(judge(await checkCreature('a dragged block', kind), undefined).map((f) => f.check));
  const towed: Kind = { ...kind, make: async () => dragged(true), acts: ['tow'], travels: {}, tank: 0.2 };
  for (const f of judge(await checkCreature('a towed block', towed), undefined)) caught.add(f.check);
  return (['gravity', 'start', 'slide', 'pop', 'aside', 'unpushed', 'strays'] as const).filter((c) => !caught.has(c));
}

export async function checkAll(only: string[] = []): Promise<Array<{ name: string; rows: Row[]; findings: Finding[] }>> {
  const unknown = only.filter((n) => !CREATURES[n]);
  if (unknown.length) throw new Error(`no creature called ${unknown.join(', ')}; there are: ${Object.keys(CREATURES).join(', ')}`);
  const out = [];
  for (const [name, kind] of Object.entries(CREATURES)) {
    if (only.length && !only.includes(name)) continue;
    const rows = await checkCreature(name, kind);
    out.push({ name, rows, findings: judge(rows, kind.allowed) });
  }
  return out;
}
