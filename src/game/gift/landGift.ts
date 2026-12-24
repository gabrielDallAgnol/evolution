import * as THREE from 'three';
import type { FeatureDef, World } from '../features';
import { woodOf } from '../home/woodcutting';
import { SMALL_BEARS, type BushPlace } from '../world/food';
import type { Boulder } from '../world/forest';
import { landHeight } from '../world/land';
import type { Blocker, TreeInstance } from '../world/level';
import { heldGift } from './gift';
import type { Sizeable } from './sizeable';
import { giftOffers } from './sizeGift';
import { STEP_OVER } from './solid';
import { classRank, massFactor, paceFactor, toughFactor, type Size } from './sizing';

/**
 * Parts of the land offered to the gift of size, as the class `land` (REACH 4): the boulders that lie about the
 * woods, standing trees, and the bushes that bear fruit. The fifth step of his journey (docs/size-gift.md, "Parts of
 * the land"). Each does something by its size:
 *
 * - **A boulder** small is stepped over where it stood in his way; big, it is a wall, to him, to every creature and
 *   to the camera. (It cannot be stood on: a step up is 35 cm at most, level.ts `STEP`, and he has no climb.)
 * - **A tree** small is felled in one stroke and gives half the logs; big, it takes 4.84 times the strokes and
 *   gives four times the logs (woodcutting.ts `woodOf`). Felled, it keeps the size it fell at for good.
 * - **A fruit bush** big bears every fruit it can at once, each 2.2 times as big, once a day; small, it bears a
 *   third as many, small ones, low enough for a rabbit (food.ts `resize`, `ripen`).
 *
 * The land is not drawn by objects of its own but as copies in the woods' batches, so its size is set through
 * `forest.sized` (forest.ts) and each thing's solid part is the blocker the level already had for it, changed in
 * place. A thing made bigger than planted also stops the camera (`level.cameraSolids`), which no tree or boulder
 * does otherwise: those are dissolved in front of the lens.
 *
 * Until his REACH is one class short of the land (3), none of this is aimed at: the woods would be full of red
 * rings from the first minute. Scripts: `__GAME__.features.landGift`.
 */

/** His REACH from which the land is aimed at: one class short of it, where asking is an overreach and teaches. */
export const LAND_SHOWN_FROM = classRank('land') - 1;
/** A bush made big bears all its fruit this many times a day. */
const BEARS_A_DAY = 1;
/** How far up a thing counts for the word drawn over it and the like, in metres: a tree's top is out of the picture. */
const SEEN_TO = 2.2;

type Kind = 'tree' | 'boulder' | 'bush';
export interface LandThing {
  id: string;
  kind: Kind;
  x: number;
  z: number;
  /** Times its planted size now. */
  scale: number;
  /** How far its solid part reaches now, and how high it stops a body (0: it stops nobody). */
  radius: number;
  stops: number;
  /** It stops the camera now. */
  camera: boolean;
  /** A tree: felled, and what it would give if felled as it is now (woodcutting.ts `woodOf`). */
  felled?: boolean;
  wood?: { strokes: number; timbers: number; logs: number };
}

function create(world: World) {
  const held = heldGift();
  const offers = giftOffers();
  if (!held || !offers) throw new Error('gift and sizeGift must come before landGift in featureList.ts');
  const { gift } = held;
  const { level, forest, food } = world;

  // ----- What stops the camera at a thing made bigger than planted: a plain shape, never drawn -----
  const unseen = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const post = new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0);
  const lump = new THREE.SphereGeometry(1, 12, 8);
  const cameraSolid = (shape: THREE.BufferGeometry) => {
    const mesh = new THREE.Mesh(shape, unseen);
    mesh.name = 'Gift_Land_Solid';
    mesh.visible = false; // (a ray still meets it: the camera asks the mesh, not the picture)
    mesh.matrixAutoUpdate = false;
    return mesh;
  };
  const inCamera = (mesh: THREE.Mesh, on: boolean) => {
    const i = level.cameraSolids.indexOf(mesh);
    if (on && i < 0) level.cameraSolids.push(mesh);
    if (!on && i >= 0) level.cameraSolids.splice(i, 1);
  };
  const place = (mesh: THREE.Mesh, x: number, y: number, z: number, wide: number, tall: number) => {
    mesh.position.set(x, y, z);
    mesh.scale.set(wide, tall, wide);
    mesh.updateMatrix();
    mesh.matrixWorld.copy(mesh.matrix);
  };

  /** Each thing as the feature keeps it: what the gift sees, and what a script reads. */
  interface Kept {
    kind: Kind;
    thing: Sizeable;
    at: { x: number; z: number };
    read: () => LandThing;
    /** Each frame while it is not its planted size. */
    tend?: () => void;
  }
  const kept = new Map<string, Kept>();
  /** Trees felled while their size was changing, and the size each took: for a check. */
  const settled: Array<{ id: string; was: string; to: number }> = [];
  /** Those not at their planted size now: the only ones looked at each frame. */
  const changed = new Set<Kept>();
  const shown = () => gift.training.reach + 1e-9 >= LAND_SHOWN_FROM;
  /** A sizeable thing of the land: `apply(k)` does what its size means; the rest is the same for all three. */
  const landThing = (id: string, kind: Kind, at: { x: number; z: number }, shape: { mass: number; radius: () => number; height: () => number }, apply: (k: number) => void, more: Partial<Pick<Sizeable, 'onSize'>> & { fixed?: () => boolean } = {}): Sizeable => {
    let k = 1;
    const marker = new THREE.Object3D();
    marker.position.set(at.x, landHeight(at.x, at.z), at.z);
    const thing: Sizeable = {
      id,
      object: marker,
      klass: 'land',
      living: false,
      strength: 0,
      onSize: more.onSize,
      get scale() {
        return k;
      },
      get mass() {
        return shape.mass * massFactor(k);
      },
      get radius() {
        return shape.radius();
      },
      get height() {
        return Math.min(SEEN_TO, shape.height());
      },
      get pace() {
        return paceFactor(k);
      },
      get tough() {
        return toughFactor(k);
      },
      setScale(to: number) {
        if (!(to > 0) || !Number.isFinite(to) || more.fixed?.()) return;
        k = to;
        marker.scale.setScalar(k);
        apply(k);
        const mine = kept.get(id);
        if (mine) k === 1 ? changed.delete(mine) : changed.add(mine);
      },
    };
    return thing;
  };

  // ----- Boulders -----
  forest.boulders.forEach((b: Boulder, i) => {
    const id = `boulder ${i + 1}`;
    const s = b.scale;
    const solid = cameraSolid(lump);
    const was: Blocker = { ...b.blocker };
    let k = 1;
    const top = () => 0.6 * s * k;
    const thing = landThing(id, 'boulder', b, { mass: 900 * s ** 3, radius: () => 0.5 * s * k, height: top }, (to) => {
      k = to;
      forest.sized(b, k);
      if (k === 1) Object.assign(b.blocker, was);
      else {
        const r = 0.5 * s * k;
        // Low enough to step over, it stops nobody (its blocker stays in the level, with no height).
        Object.assign(b.blocker, { x0: b.x - r, x1: b.x + r, z0: b.z - r, z1: b.z + r, round: r, y1: top() < STEP_OVER ? was.y0 - 1 : top() });
      }
      // Bigger than it lay, it is rock to the camera too.
      inCamera(solid, k > 1.02);
      if (k > 1.02) place(solid, b.x, landHeight(b.x, b.z) + 0.1 * s * k, b.z, 0.5 * s * k, 0.52 * s * k);
    });
    kept.set(id, {
      kind: 'boulder',
      thing,
      at: b,
      read: () => ({ id, kind: 'boulder', x: b.x, z: b.z, scale: k, radius: b.blocker.round ?? 0, stops: Math.max(0, b.blocker.y1 - b.blocker.y0), camera: level.cameraSolids.includes(solid) }),
    });
    offers.offer(thing, 0.62 * s, () => b, shown, { still: true });
  });

  // ----- Standing trees -----
  /** The roots flare to this many times the trunk (level.ts `ROOT_SPREAD`), and the trunk stops a body to this many times its scale. */
  const ROOTS = 1.6;
  const TRUNK_TALL = 2.6;
  level.trees.forEach((tree: TreeInstance, i) => {
    const id = `tree ${i + 1}`;
    const planted = { scale: tree.scale, radius: tree.radius };
    const solid = cameraSolid(post);
    let k = 1;
    const thing = landThing(
      id,
      'tree',
      tree,
      { mass: 600 * planted.scale ** 3, radius: () => tree.radius, height: () => TRUNK_TALL * tree.scale },
      (to) => {
        k = to;
        // What woodcutting.ts counts by: its size and thickness, and how many times its planted size it is.
        tree.scale = planted.scale * k;
        tree.radius = planted.radius * k;
        if (k === 1) delete tree.sized;
        else tree.sized = k;
        const roots = tree.radius * ROOTS;
        Object.assign(tree.blocker, { x0: tree.x - roots, x1: tree.x + roots, z0: tree.z - roots, z1: tree.z + roots, y1: TRUNK_TALL * tree.scale, round: roots, surface: tree.radius });
        forest.sized(tree, k);
        inCamera(solid, k > 1.02);
        if (k > 1.02) place(solid, tree.x, landHeight(tree.x, tree.z) - 0.2, tree.z, tree.radius, TRUNK_TALL * tree.scale + 0.2);
      },
      // (Felled, it is as it fell: its stump, its trunk and its logs keep that size, and the gift has let go of it.)
      { fixed: () => !!tree.felled },
    );
    const mine: Kept = {
      kind: 'tree',
      thing,
      at: tree,
      read: () => ({ id, kind: 'tree', x: tree.x, z: tree.z, scale: k, radius: tree.radius, stops: tree.blocker.y1 - tree.blocker.y0, camera: level.cameraSolids.includes(solid), felled: !!tree.felled, wood: woodOf(tree.kind, k) }),
      tend: () => {
        if (!tree.felled) return;
        // It fell at this size. The gift forgets it with no pop back; what stops the camera is its stump.
        gift.keep(id);
        changed.delete(mine);
        if (level.cameraSolids.includes(solid)) place(solid, tree.x, landHeight(tree.x, tree.z) - 0.2, tree.z, tree.radius, tree.blocker.y1 + 0.2);
      },
    };
    kept.set(id, mine);
    // Felled in the middle of a pop, it takes the size it was going to, at once: big if it was growing, small if it
    // was shrinking, its own size if it was on its way back or was only swelling past his reach (woodcutting.ts asks,
    // just before it falls). Until round 3 it kept whatever size that frame had, 1.6 say, for good.
    tree.settle = () => {
      const c = gift.changeOf(id);
      if (!c || tree.felled) return;
      const to = c.phase === 'back' || c.holds === 0 ? 1 : c.to;
      thing.setScale(to);
      gift.keep(id);
      settled.push({ id, was: c.phase, to });
      if (settled.length > 20) settled.shift();
    };
    offers.offer(thing, planted.radius * ROOTS * 1.15, () => tree, () => !tree.felled && shown(), { still: true });
  });

  // ----- Bushes that bear fruit -----
  /** Days gone by since the game began (the hour passing midnight), and the day each bush last bore all at once. */
  let day = 0;
  let lastHour = world.daytime.hour;
  const bore = new Map<BushPlace, { day: number; times: number }>();
  const borne: Array<{ id: string; ripened: number }> = [];
  forest.fruitBushes.forEach((bush: BushPlace, i) => {
    const id = `bush ${i + 1}`;
    let k = 1;
    const thing = landThing(
      id,
      'bush',
      bush,
      { mass: 12 * bush.scale ** 3, radius: () => 0.62 * bush.scale * k, height: () => 1.0 * bush.scale * k },
      (to) => {
        k = to;
        forest.sized(bush, k);
        food?.resize(bush, k);
      },
      {
        onSize: (size: Size) => {
          // Made big within his reach, it bears all it can: once a day. (Past his reach it only swells and goes back.)
          if (size !== 'big' || !food || gift.changeOf(id)?.overreach) return;
          const b = bore.get(bush);
          if (b && b.day === day && b.times >= BEARS_A_DAY) return;
          bore.set(bush, { day, times: b && b.day === day ? b.times + 1 : 1 });
          borne.push({ id, ripened: food.ripen(bush) });
          if (borne.length > 20) borne.shift();
        },
      },
    );
    kept.set(id, { kind: 'bush', thing, at: bush, read: () => ({ id, kind: 'bush', x: bush.x, z: bush.z, scale: k, radius: 0.62 * bush.scale * k, stops: 0, camera: false }) });
    offers.offer(thing, 0.7 * bush.scale, () => bush, shown, { still: true });
  });

  const api = {
    /** Every part of the land offered, as it is now. */
    get things(): LandThing[] {
      return [...kept.values()].map((m) => m.read());
    },
    thing: (id: string): LandThing | null => kept.get(id)?.read() ?? null,
    /** The nearest of a kind to a place (a tree not yet felled). */
    nearest: (kind: Kind, x: number, z: number): LandThing | null => {
      let best: Kept | null = null;
      let least = Infinity;
      for (const m of kept.values()) {
        if (m.kind !== kind) continue;
        const d = Math.hypot(m.at.x - x, m.at.z - z);
        if (d < least && !(m.kind === 'tree' && (m.at as TreeInstance).felled)) [best, least] = [m, d];
      }
      return best?.read() ?? null;
    },
    /** The tree, boulder or bush itself, for a check. */
    of: (id: string): object | null => kept.get(id)?.at ?? null,
    state: () => ({ shown: shown(), shownFrom: LAND_SHOWN_FROM, changed: [...changed].map((m) => m.thing.id), settled: settled.slice(), day, borne: borne.slice(), smallBears: `1 in ${SMALL_BEARS}`, cameraSolids: level.cameraSolids.filter((o) => o.name === 'Gift_Land_Solid').length }),
  };

  return {
    api,
    update: () => {
      const hour = world.daytime.hour;
      if (hour < lastHour - 12) day++;
      lastHour = hour;
      // (With no part of the land changed, which is nearly every frame, nothing more is done.)
      if (changed.size === 0) return;
      for (const m of changed) m.tend?.();
    },
  };
}

export const landGiftFeature: FeatureDef = {
  name: 'landGift',
  when: (world) => !world.alone,
  create,
};
