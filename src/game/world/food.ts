import * as THREE from 'three';
import { createToonMaterial } from '../../engine3d/toonMaterial';
import { landHeight } from './land';
import type { Level } from './level';

/**
 * Fruit bushes. forest.ts plants and draws the leaves (`fruitBushes`); this hangs the fruit on them,
 * lets whoever comes take it, and grows it again. One `Fruit` is a few berries together, which is one
 * mouthful: it is plucked, goes with the hand or the mouth that took it, and is swallowed.
 */

export interface BushPlace {
  x: number;
  z: number;
  scale: number;
  yaw: number;
  kind: 'red' | 'blue';
}
export interface Fruit {
  bush: BushPlace;
  /** Where it hangs, in the world. */
  at: THREE.Vector3;
  /** 0 just set .. 1 ripe. */
  ripe: number;
  /** Plucked: it goes with this, until it is swallowed. */
  with: (() => THREE.Vector3) | null;
  since: number;
  /** Somebody is on the way to it. */
  wanted: number;
}

export interface Food {
  fruits: Fruit[];
  bushes: BushPlace[];
  /** The nearest ripe one, at a height between these over the ground. */
  nearest: (x: number, z: number, within: number, low: number, high: number) => Fruit | null;
  /** It lets go of the bush, and goes with `holder`. */
  pluck: (fruit: Fruit, holder: () => THREE.Vector3) => void;
  swallow: (fruit: Fruit) => void;
  update: (dt: number) => void;
  /**
   * A bush is `k` times its planted size (the hero's gift: gift/landGift.ts). Its fruit hangs where its leaves now
   * are and is as many times as big. Smaller than planted it bears less: only every third fruit stays on it, and
   * the rest are back, as ripe as they were, when it is its own size again. `sizeOf` says what was last set.
   */
  resize: (bush: BushPlace, k: number) => void;
  sizeOf: (bush: BushPlace) => number;
  /** Every fruit of a bush that is not ripe is ripe now (a bush made big bears all it can): how many that was. */
  ripen: (bush: BushPlace) => number;
}
/** Of a bush made smaller than planted, one fruit in this many stays on it. */
export const SMALL_BEARS = 3;

/** Seconds from bare to ripe. */
const GROWS = 170;
const ON_EACH = 15;
/** The lobes of the two bushes, as build_trees.py makes them: middle, and half their size each way. */
const LOBES: Record<BushPlace['kind'], Array<[number, number, number, number, number, number]>> = {
  red: [[0, 0.5, 0, 0.62, 0.5, 0.6], [0.5, 0.34, 0.14, 0.45, 0.36, 0.44], [-0.46, 0.34, 0.2, 0.46, 0.38, 0.44], [0.06, 0.32, -0.46, 0.44, 0.36, 0.42]],
  blue: [[0, 0.36, 0, 0.5, 0.4, 0.48], [0.42, 0.46, -0.1, 0.46, 0.42, 0.44], [-0.4, 0.28, -0.14, 0.4, 0.32, 0.38]],
};
/**
 * Where a bush of the game's own (land/bush_a.glb, red) stands so that a fruit hangs at `fruit` on its side toward him,
 * him being at the origin facing +z; and the bush's shape, its lobes, for keeping a hand out of its leaves (negative
 * inside, in metres). For the moves made in the pose lab and the stage that films them, so that they are made with, and
 * shown with, the bush the game has. A fruit higher than a bush of the game's own sizes (0.82 to 1.12) can reach is put
 * on one made as big as it has to be: `scale` says how big.
 */
export function bushFor(fruit: THREE.Vector3): { at: THREE.Vector3; scale: number; shape: (q: THREE.Vector3) => number } {
  const [cx, cy, cz, hx, hy, hz] = LOBES.red[0];
  // On the front of its main lobe, a little under its widest at the top of an ordinary bush, else where it is.
  const scale = Math.max(1, fruit.y / (cy + hy * 0.9));
  const yl = fruit.y / scale;
  const zl = cz - hz * Math.sqrt(Math.max(0, 1 - ((yl - cy) / hy) ** 2));
  const at = new THREE.Vector3(fruit.x - cx * scale, 0, fruit.z - zl * scale);
  const shape = (q: THREE.Vector3) =>
    Math.min(
      ...LOBES.red.map(([x, y, z, sx, sy, sz]) => {
        const d = q.clone().sub(at).divideScalar(scale).sub(new THREE.Vector3(x, y, z));
        return (Math.hypot(d.x / sx, d.y / sy, d.z / sz) - 1) * Math.min(sx, sy, sz) * scale;
      }),
    );
  return { at, scale, shape };
}
/** A fruit is three berries of this radius round its middle; what they look like ripe. */
export { BERRY };
export const FRUIT_LOOK = { red: 0xe0283c, blue: 0x4d5fd6 };

const LOOK = {
  red: { ripe: new THREE.Color(0xe0283c), green: new THREE.Color(0x9fb25a) },
  blue: { ripe: new THREE.Color(0x4d5fd6), green: new THREE.Color(0x9db078) },
};
const BERRY = 0.026;

export function createFood(level: Level, bushes: BushPlace[]): Food {
  let seed = 3307;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const fruits: Fruit[] = [];
  const Y = new THREE.Vector3(0, 1, 0);
  for (const bush of bushes) {
    const lobes = LOBES[bush.kind];
    for (let tries = 0, hung = 0; hung < ON_EACH && tries < 400; tries++) {
      const [cx, cy, cz, rx, ry, rz] = lobes[Math.floor(rand() * lobes.length)];
      const [a, up] = [rand() * 6.2832, -0.75 + rand() * 1.6];
      if (up > 0.92) continue;
      const flat = Math.sqrt(1 - up * up);
      const p = new THREE.Vector3(cx + Math.cos(a) * flat * rx * 1.06, cy + up * ry * 1.04, cz + Math.sin(a) * flat * rz * 1.06);
      // On the outside of all of it, and off the ground.
      if (p.y < 0.13 || lobes.some(([x, y, z, sx, sy, sz]) => ((p.x - x) / sx) ** 2 + ((p.y - y) / sy) ** 2 + ((p.z - z) / sz) ** 2 < 1)) continue;
      p.multiplyScalar(bush.scale).applyAxisAngle(Y, bush.yaw).add(new THREE.Vector3(bush.x, landHeight(bush.x, bush.z), bush.z));
      if (fruits.some((f) => f.bush === bush && f.at.distanceTo(p) < 0.13)) continue;
      fruits.push({ bush, at: p, ripe: rand() < 0.85 ? 1 : rand(), with: null, since: 0, wanted: 0 });
      hung++;
    }
  }

  // Three berries to each, with a line of ink round them.
  const count = Math.max(1, fruits.length * 3);
  const ball = new THREE.IcosahedronGeometry(BERRY, 1);
  const skin = createToonMaterial({ rimColor: 0xffffff, rimStrength: 0.25, glint: 0.6 });
  const berries = new THREE.InstancedMesh(ball, skin, count);
  const ink = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(BERRY + 0.006, 1), new THREE.MeshBasicMaterial({ color: 0x1b1412, side: THREE.BackSide }), count);
  berries.castShadow = false;
  berries.frustumCulled = ink.frustumCulled = false;
  berries.name = 'Fruit';
  level.group.add(berries, ink);
  const spread = fruits.map(() => [0, 1, 2].map((k) => {
    const a = k * 2.1 + rand();
    return new THREE.Vector3(Math.cos(a) * BERRY * 1.02, (rand() - 0.5) * BERRY * 1.3, Math.sin(a) * BERRY * 1.02);
  }));

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const tone = new THREE.Color();
  // ----- The gift of size: where each fruit hangs on its bush as planted, each bush's size now, and the fruit a small bush has shed -----
  const home = fruits.map((f) => f.at.clone());
  const sizes = new Map<BushPlace, number>();
  const shed = new Map<Fruit, number>();
  const nth = new Map<Fruit, number>();
  {
    const seen = new Map<BushPlace, number>();
    for (const f of fruits) {
      nth.set(f, seen.get(f.bush) ?? 0);
      seen.set(f.bush, (seen.get(f.bush) ?? 0) + 1);
    }
  }
  const draw = (i: number) => {
    const f = fruits[i];
    const s = (f.ripe <= 0 ? 0 : 0.35 + 0.65 * f.ripe) * (sizes.get(f.bush) ?? 1);
    tone.copy(LOOK[f.bush.kind].green).lerp(LOOK[f.bush.kind].ripe, THREE.MathUtils.smoothstep(f.ripe, 0.55, 1));
    const held = f.with ? f.with() : null;
    const k = held ? THREE.MathUtils.smoothstep(f.since, 0, 0.16) : 0;
    for (let j = 0; j < 3; j++) {
      at.copy(f.at);
      if (held) at.lerp(held, k);
      at.addScaledVector(spread[i][j], s);
      m.compose(at, q, size.setScalar(s));
      berries.setMatrixAt(i * 3 + j, m);
      ink.setMatrixAt(i * 3 + j, m);
      berries.setColorAt(i * 3 + j, tone);
    }
    berries.instanceMatrix.needsUpdate = ink.instanceMatrix.needsUpdate = true;
    berries.instanceColor!.needsUpdate = true;
  };
  fruits.forEach((_, i) => draw(i));
  let clock = 0;

  return {
    fruits,
    bushes,
    nearest: (x, z, within, low, high) => {
      let best: Fruit | null = null;
      let least = within;
      for (const f of fruits) {
        const tall = f.at.y - landHeight(f.bush.x, f.bush.z);
        if (f.ripe < 1 || f.with || f.wanted > 0 || tall < low || tall > high) continue;
        const d = Math.hypot(f.at.x - x, f.at.z - z);
        if (d < least) [best, least] = [f, d];
      }
      return best;
    },
    pluck: (f, holder) => Object.assign(f, { with: holder, since: 0, wanted: 0 }),
    swallow: (f) => {
      Object.assign(f, { with: null, ripe: -0.15, wanted: 0 });
      draw(fruits.indexOf(f));
    },
    update: (dt) => {
      clock += dt;
      const slow = clock > 1;
      fruits.forEach((f, i) => {
        f.wanted = Math.max(0, f.wanted - dt);
        if (f.with) {
          f.since += dt;
          draw(i);
        } else if (slow && f.ripe < 1 && !shed.has(f)) {
          f.ripe = Math.min(1, f.ripe + clock / GROWS);
          draw(i);
        }
      });
      if (slow) clock = 0;
    },
    sizeOf: (bush) => sizes.get(bush) ?? 1,
    resize: (bush, k) => {
      if (!(k > 0) || !Number.isFinite(k) || (sizes.get(bush) ?? 1) === k) return;
      if (k === 1) sizes.delete(bush);
      else sizes.set(bush, k);
      const foot = landHeight(bush.x, bush.z);
      fruits.forEach((f, i) => {
        if (f.bush !== bush) return;
        const h = home[i];
        f.at.set(bush.x + (h.x - bush.x) * k, foot + (h.y - foot) * k, bush.z + (h.z - bush.z) * k);
        // Smaller than planted it bears less. (One in a mouth or a hand is whoever's has it.)
        const off = k < 1 && nth.get(f)! % SMALL_BEARS !== 0;
        if (off && !shed.has(f) && !f.with) {
          shed.set(f, f.ripe);
          f.ripe = 0;
          f.wanted = 0;
        } else if (!off && shed.has(f)) {
          f.ripe = shed.get(f)!;
          shed.delete(f);
        }
        draw(i);
      });
    },
    ripen: (bush) => {
      let n = 0;
      fruits.forEach((f, i) => {
        if (f.bush !== bush || f.with || f.ripe >= 1) return;
        if (shed.has(f)) {
          if (shed.get(f)! < 1) n++;
          shed.set(f, 1);
          return;
        }
        f.ripe = 1;
        n++;
        draw(i);
      });
      return n;
    },
  };
}
