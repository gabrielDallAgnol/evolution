import * as THREE from 'three';
import { inOutcrop } from '../world/outcropPlace';
import type { Food, Fruit } from '../world/food';
import { landHeight, POOL, shoreAt, streamLine, WATER_Y } from '../world/land';
import { FOREST, type Body, type Level } from '../world/level';

/**
 * Thirst and hunger, and how an animal gets to what will end them.
 *
 * Every animal that lives on land carries a `Needs`. When one of them is strong enough, and nothing
 * else is the matter, it gives an `Errand`: a way there round the trunks, where to stand, which way to
 * face, and what the mouth goes to. The animal's own mind walks it there in its own way (hopping,
 * walking, flying) and plays `drink` or `eat`. Fright ends an errand, and it is taken up again later.
 */

export interface Errand {
  kind: 'drink' | 'eat';
  path: Array<{ x: number; z: number }>;
  stand: { x: number; z: number };
  face: number;
  /** What the mouth goes to. */
  target: THREE.Vector3;
  fruit: Fruit | null;
  /** Seconds it has gone on: one that does not come off is given up. */
  time: number;
  /** Mouthfuls left. */
  more: number;
}

/** What an animal's body asks of the place where it eats or drinks. */
export interface Build {
  /** From its middle to its mouth with the head down, and the room it needs between things. */
  reach: number;
  /** The same with the head right down, at the water. Left out: the same. */
  stoops?: number;
  radius: number;
  /** Heights it can take fruit at. */
  low: number;
  high: number;
  /** It flies: no way round is needed. */
  flies?: boolean;
}

interface Shore {
  x: number;
  z: number;
  /** The way to the water. */
  nx: number;
  nz: number;
}

/** Squares of half a metre over the woods: where a body of some width can go. */
const CELL = 0.5;
const SIDE = Math.ceil(112 / CELL);
const CORNER = { x: FOREST.x - 56, z: FOREST.z - 56 };

export interface Wants {
  food: Food;
  shores: Shore[];
  /** Everybody who wants anything. */
  all: Needs[];
  /** A way from here to there round what is solid, or null when there is none. */
  way: (from: { x: number; z: number }, to: { x: number; z: number }, radius: number) => Array<{ x: number; z: number }> | null;
}

export function createWants(level: Level, food: Food): Wants {
  // ----- Places to drink: along the edge, with nothing solid in the way -----
  const shores: Shore[] = [];
  const tryFrom = (x: number, z: number, dx: number, dz: number) => {
    for (let d = 0; d < 9; d += 0.04) {
      const [px, pz] = [x + dx * d, z + dz * d];
      if (shoreAt(px, pz) < 0) continue;
      const [gx, gz] = [shoreAt(px + 0.1, pz) - shoreAt(px - 0.1, pz), shoreAt(px, pz + 0.1) - shoreAt(px, pz - 0.1)];
      const g = Math.hypot(gx, gz);
      if (g < 0.05 || Math.hypot(px - FOREST.x, pz - FOREST.z) > 48 || inOutcrop(px, pz, 1)) return;
      const s = { x: px, z: pz, nx: -gx / g, nz: -gz / g };
      // (No stone where it would stand, or at its nose.)
      const free = level.blockers.every((b) => Math.hypot(Math.max(b.x0 - (px - s.nx * 0.35), 0, px - s.nx * 0.35 - b.x1), Math.max(b.z0 - (pz - s.nz * 0.35), 0, pz - s.nz * 0.35 - b.z1)) > 0.42);
      if (free && shores.every((o) => Math.hypot(o.x - px, o.z - pz) > 0.8)) shores.push(s);
      return;
    }
  };
  for (let i = 0; i < 60; i++) tryFrom(POOL.x, POOL.z, Math.cos((i / 60) * 6.2832), Math.sin((i / 60) * 6.2832));
  for (let i = 0; i < streamLine.length; i += 2) for (const s of [1, -1]) tryFrom(streamLine[i].x, streamLine[i].z, s, 0);

  // ----- Ways round -----
  const grids = new Map<number, { made: number; cells: Uint8Array }>();
  const grid = (radius: number): Uint8Array => {
    const known = grids.get(radius);
    const now = performance.now();
    if (known && now - known.made < 20000) return known.cells; // (trees fall and walls are built, but not often)
    const cells = new Uint8Array(SIDE * SIDE);
    for (let j = 0; j < SIDE; j++) {
      for (let i = 0; i < SIDE; i++) {
        const [x, z] = [CORNER.x + (i + 0.5) * CELL, CORNER.z + (j + 0.5) * CELL];
        if (shoreAt(x, z) < 0.3 || Math.hypot(x - FOREST.x, z - FOREST.z) > 50 || inOutcrop(x, z, 0.5)) cells[j * SIDE + i] = 1;
      }
    }
    const room = radius + 0.12;
    for (const b of level.blockers) {
      if (b.y0 > 0.5 || b.y1 < 0.1) continue;
      const [x, z] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
      for (let i = Math.floor((b.x0 - room - CORNER.x) / CELL); i <= (b.x1 + room - CORNER.x) / CELL; i++) {
        for (let j = Math.floor((b.z0 - room - CORNER.z) / CELL); j <= (b.z1 + room - CORNER.z) / CELL; j++) {
          if (i < 0 || j < 0 || i >= SIDE || j >= SIDE) continue;
          const [cx, cz] = [CORNER.x + (i + 0.5) * CELL, CORNER.z + (j + 0.5) * CELL];
          if (b.round === undefined || Math.hypot(cx - x, cz - z) < b.round + room) cells[j * SIDE + i] = 1;
        }
      }
    }
    grids.set(radius, { made: now, cells });
    return cells;
  };
  const way: Wants['way'] = (from, to, radius) => {
    const cells = grid(radius);
    const cellOf = (p: { x: number; z: number }) => [Math.floor((p.x - CORNER.x) / CELL), Math.floor((p.z - CORNER.z) / CELL)];
    const placeOf = (n: number) => ({ x: CORNER.x + ((n % SIDE) + 0.5) * CELL, z: CORNER.z + (Math.floor(n / SIDE) + 0.5) * CELL });
    /** The free square nearest to a place. */
    const freeBy = (p: { x: number; z: number }): number => {
      const [ci, cj] = cellOf(p);
      let best = -1;
      let least = Infinity;
      for (let r = 0; r < 6 && best < 0; r++) {
        for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
          if (i < 0 || j < 0 || i >= SIDE || j >= SIDE || cells[j * SIDE + i]) continue;
          const d = Math.hypot(i - ci, j - cj);
          if (d < least) [best, least] = [j * SIDE + i, d];
        }
      }
      return best;
    };
    const clear = (a: { x: number; z: number }, b: { x: number; z: number }) => {
      const far = Math.hypot(b.x - a.x, b.z - a.z);
      for (let d = 0; d <= far; d += CELL / 2) {
        const [i, j] = cellOf({ x: a.x + ((b.x - a.x) * d) / Math.max(far, 1e-6), z: a.z + ((b.z - a.z) * d) / Math.max(far, 1e-6) });
        if (cells[j * SIDE + i]) return false;
      }
      return true;
    };
    const [start, end] = [freeBy(from), freeBy(to)];
    if (start < 0 || end < 0) return null;
    // The shortest way over the squares (A*), with a heap.
    // (Whole numbers of precision, as the sums are made in: kept as halves, a cost was put away a hair greater than
    // the sum it came from, so the same way to a square looked shorter every time it was reached again, and every
    // square was gone over once for each of the ways to it. Between an animal and the pool that is more ways than
    // there is memory for: the game stopped for good, and then the page died. 15 December 2026, docs/error-reports.md.)
    const cost = new Float64Array(SIDE * SIDE).fill(Infinity);
    const done = new Uint8Array(SIDE * SIDE);
    const came = new Int32Array(SIDE * SIDE).fill(-1);
    const heap: Array<[number, number]> = [];
    const push = (f: number, n: number) => {
      let k = heap.push([f, n]) - 1;
      while (k > 0 && heap[(k - 1) >> 1][0] > heap[k][0]) {
        [heap[k], heap[(k - 1) >> 1]] = [heap[(k - 1) >> 1], heap[k]];
        k = (k - 1) >> 1;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let k = 0; ; ) {
          let l = 2 * k + 1;
          if (l >= heap.length) break;
          if (l + 1 < heap.length && heap[l + 1][0] < heap[l][0]) l++;
          if (heap[l][0] >= heap[k][0]) break;
          [heap[k], heap[l]] = [heap[l], heap[k]];
          k = l;
        }
      }
      return top[1];
    };
    const [ei, ej] = [end % SIDE, Math.floor(end / SIDE)];
    const left = (n: number) => Math.hypot((n % SIDE) - ei, Math.floor(n / SIDE) - ej);
    cost[start] = 0;
    push(left(start), start);
    while (heap.length) {
      const n = pop();
      if (n === end) break;
      // (A square is gone over once: it may be in the heap again from a longer way found first.)
      if (done[n]) continue;
      done[n] = 1;
      const [i, j] = [n % SIDE, Math.floor(n / SIDE)];
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const [a, b] = [i + di, j + dj];
        if ((!di && !dj) || a < 0 || b < 0 || a >= SIDE || b >= SIDE || cells[b * SIDE + a]) continue;
        if (di && dj && (cells[j * SIDE + a] || cells[b * SIDE + i])) continue; // (not across a corner)
        const to = b * SIDE + a;
        const c = cost[n] + Math.hypot(di, dj);
        if (c >= cost[to]) continue;
        cost[to] = c;
        came[to] = n;
        push(c + left(to), to);
      }
    }
    if (cost[end] === Infinity) return null;
    const steps = [placeOf(end)];
    for (let n = came[end]; n >= 0; n = came[n]) steps.unshift(placeOf(n));
    // Straight on wherever the way is open.
    const out: Array<{ x: number; z: number }> = [];
    for (let k = 0; k < steps.length - 1; ) {
      let far = steps.length - 1;
      while (far > k + 1 && !clear(steps[k], steps[far])) far--;
      out.push(steps[far]);
      k = far;
    }
    out.push({ x: to.x, z: to.z });
    return out;
  };
  return { food, shores, all: [], way };
}

/** Seconds until it wants something again: at least, and as much again at most. */
const THIRST = 110;
const HUNGER = 80;

export class Needs {
  thirst = 10 + Math.random() * 70;
  hunger = 10 + Math.random() * 60;
  errand: Errand | null = null;
  /** For checks: how often it has done each. */
  readonly done = { drink: 0, eat: 0 };

  constructor(private readonly wants: Wants, readonly build: Build) {
    wants.all.push(this);
  }

  /** Every frame. Where it has stood in the wet, it is let walk out before it minds the water again. */
  tick(dt: number, body: Body): void {
    this.thirst -= dt;
    this.hunger -= dt;
    if (this.errand) {
      this.errand.time += dt;
      if (this.errand.fruit) this.errand.fruit.wanted = 2;
      if (this.errand.time > 90) this.cancel();
    } else if (body.wades !== undefined && shoreAt(body.x, body.z) > 0.5 + body.radius) body.wades = undefined;
  }

  cancel(): void {
    if (!this.errand) return;
    const { fruit } = this.errand;
    if (fruit?.with) this.wants.food.swallow(fruit);
    else if (fruit) fruit.wanted = 0;
    this.errand = null;
    this.thirst = Math.max(this.thirst, 12 + Math.random() * 10);
    this.hunger = Math.max(this.hunger, 12 + Math.random() * 10);
  }

  /** Nothing else is the matter: is there something it would rather be doing? `hero` is kept away from by this much. */
  think(body: Body, hero: { x: number; z: number }, away: number): Errand | null {
    if (this.errand) return this.errand;
    if (Math.min(this.thirst, this.hunger) > 0) return null;
    const errand = this.thirst <= this.hunger ? this.toDrink(body, hero, away) : this.toEat(body, hero, away);
    if (!errand) {
      // (Nowhere to go now: later, then.)
      if (this.thirst <= this.hunger) this.thirst = 15 + Math.random() * 10;
      else this.hunger = 15 + Math.random() * 10;
      return null;
    }
    if (errand.kind === 'drink') body.wades = 0.07;
    return (this.errand = errand);
  }

  private toDrink(body: Body, hero: { x: number; z: number }, away: number): Errand | null {
    const far = (s: { x: number; z: number }) => Math.hypot(s.x - body.x, s.z - body.z);
    const open = this.wants.shores.filter((s) => far(s) < 60 && Math.hypot(s.x - hero.x, s.z - hero.z) > away).sort((a, b) => far(a) - far(b));
    const { reach, stoops = reach, radius, flies } = this.build;
    for (let tries = 0; tries < 3 && open.length; tries++) {
      const s = open.splice(Math.floor(Math.random() * Math.min(5, open.length)), 1)[0];
      // Its nose a hand's breadth out over the edge.
      const back = stoops - 0.07;
      const stand = { x: s.x - s.nx * back, z: s.z - s.nz * back };
      if (this.crowded(stand)) continue;
      const path = flies ? [stand] : this.wants.way(body, stand, radius);
      if (path) return { kind: 'drink', path, stand, face: Math.atan2(s.nx, s.nz), target: new THREE.Vector3(s.x + s.nx * 0.07, WATER_Y, s.z + s.nz * 0.07), fruit: null, time: 0, more: 1 };
    }
    return null;
  }

  private toEat(body: Body, hero: { x: number; z: number }, away: number): Errand | null {
    const { low, high, flies, radius } = this.build;
    for (let tries = 0; tries < 4; tries++) {
      const fruit = this.wants.food.nearest(body.x + (Math.random() - 0.5) * 8 * tries, body.z + (Math.random() - 0.5) * 8 * tries, 45, low, high);
      if (!fruit || Math.hypot(fruit.at.x - hero.x, fruit.at.z - hero.z) < away) continue;
      const one = this.at(fruit);
      if (this.crowded(one.stand)) continue;
      const path = flies ? [one.stand] : this.wants.way(body, one.stand, radius);
      if (path) return { kind: 'eat', path, ...one, fruit, time: 0, more: 2 + Math.floor(Math.random() * 3) };
    }
    return null;
  }

  /** Is somebody there already, or on the way there? */
  private crowded(stand: { x: number; z: number }): boolean {
    return this.wants.all.some((n) => n !== this && n.errand && Math.hypot(n.errand.stand.x - stand.x, n.errand.stand.z - stand.z) < n.build.radius + this.build.radius + 0.3);
  }

  /** Where to stand for this one, and how. */
  private at(fruit: Fruit): { stand: { x: number; z: number }; face: number; target: THREE.Vector3 } {
    const { bush } = fruit;
    const out = Math.atan2(fruit.at.x - bush.x, fruit.at.z - bush.z);
    const back = this.build.flies ? -this.build.reach : this.build.reach;
    // (One that flies comes down on the bush itself, and takes it from above.)
    const face = this.build.flies ? out : out + Math.PI;
    return { stand: { x: fruit.at.x + Math.sin(out) * back, z: fruit.at.z + Math.cos(out) * back }, face, target: fruit.at.clone() };
  }

  /** The fruit is in its mouth. */
  bite(mouth: () => THREE.Vector3): Fruit | null {
    const e = this.errand;
    const fruit = e?.fruit;
    if (!fruit || fruit.with || fruit.ripe < 1) return null;
    this.wants.food.pluck(fruit, mouth);
    return fruit;
  }

  /** One mouthful, or a long drink, is over. Returns true when there is another at hand, and it stays. */
  over(): boolean {
    const e = this.errand;
    if (!e) return false;
    if (e.fruit?.with) this.wants.food.swallow(e.fruit);
    this.done[e.kind]++;
    if (e.kind === 'eat' && --e.more > 0) {
      const { low, high } = this.build;
      const next = this.wants.food.nearest(e.stand.x, e.stand.z, 1.1, low, high);
      if (next && next.bush === e.fruit?.bush && !this.crowded(this.at(next).stand)) {
        const one = this.at(next);
        Object.assign(e, one, { fruit: next, path: [one.stand], time: 0 });
        return true;
      }
    }
    if (e.kind === 'drink') this.thirst = THIRST * (1 + Math.random());
    else this.hunger = HUNGER * (1 + Math.random());
    this.errand = null;
    return false;
  }
}

/** The next place to make for on the way: how far off it is, and whether it is the last. */
export function follow(e: Errand, body: Body): { x: number; z: number; left: number; last: boolean } {
  while (e.path.length > 1 && Math.hypot(e.path[0].x - body.x, e.path[0].z - body.z) < 0.55) e.path.shift();
  const [p] = e.path;
  return { x: p.x, z: p.z, left: Math.hypot(p.x - body.x, p.z - body.z), last: e.path.length === 1 };
}

/** How far the ground falls away ahead of a body this long, facing this way, in radians: nose down is above 0. */
export function slopeUnder(x: number, z: number, yaw: number, half: number): number {
  if (shoreAt(x, z) > 1.6) return 0;
  const [sx, sz] = [Math.sin(yaw) * half, Math.cos(yaw) * half];
  return Math.atan2(landHeight(x - sx, z - sz) - landHeight(x + sx, z + sz), 2 * half);
}

/**
 * Brings a mouth to a height: each frame it is told how far off the drawn mouth still is, and bends a
 * little more or less. So it meets the water and the fruit whatever the ground and the animal's size.
 */
export class MouthTo {
  /** 0 the head as it is held at rest .. 1 all the way down. */
  bend = 0;
  aim(dt: number, high: number, want: number | null, least = -0.6, most = 1.25): number {
    if (want === null) this.bend += (0 - this.bend) * (1 - Math.exp(-7 * dt));
    else this.bend = THREE.MathUtils.clamp(this.bend + THREE.MathUtils.clamp((high - want) * 9, -2.2, 2.2) * dt, least, most);
    return this.bend;
  }
}
