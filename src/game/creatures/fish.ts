import * as THREE from 'three';
import { createGlbLoader } from '../../engine3d/glbLoader';
import { fetchAsset } from '../assets';
import { Bones, dressed, moments, toward } from './bones';
import { meet, turnTo, type Contact, type Herd } from './herd';
import { depthAt, flowAt, landHeight, POOL, shoreAt, WATER_Y } from '../world/land';
import type { Body, Level } from '../world/level';

/**
 * The river trout, moved by code on one spine (tools/blender/build_fish.py).
 *
 * It swims as a fish does: a bend runs down the body to the tail, and only that gives it speed. Left
 * alone it glides and slows. It goes where it points, up and down as well, and never sideways. Out of
 * the water nothing but gravity acts on it.
 *
 * `createFish` is the mind: a few of them keep to the deep of the pool, hold against the stream, pick
 * at the bed, come up to sip at the surface, leap now and then, and dart off from whoever wades in.
 */

export type FishAct = 'idle' | 'swim' | 'dart' | 'feed' | 'rise' | 'leap' | 'hurt';
export const FISH_ACTS: FishAct[] = ['idle', 'swim', 'dart', 'feed', 'rise', 'leap', 'hurt'];
const SECONDS: Record<FishAct, number> = { idle: Infinity, swim: 2.6, dart: 0.9, feed: 2.8, rise: 3.2, leap: 4, hurt: 0.9 };

/** Metres a second, and how fast each is come to by the tail. */
const SPEED: Record<FishAct, number> = { idle: 0, swim: 0.42, dart: 2.3, feed: 0.05, rise: 0.2, leap: 3, hurt: 2 };
const PUSH: Record<FishAct, number> = { idle: 0.5, swim: 0.9, dart: 17, feed: 0.5, rise: 0.6, leap: 13, hurt: 15 };
const GRAVITY = 9.8;
/** From its middle to the point of its snout, and to its back and its belly (metres, at scale 1). */
const REACH = { nose: 0.143, up: 0.095, down: 0.066 };
/** Never in water shallower than this. */
const LEAST = 0.36;

/** The water it is in: the pool, or the lab's tank. */
export interface Waters {
  surface: number;
  bed: (x: number, z: number) => number;
  flow: (x: number, z: number) => [number, number];
}
const POOL_WATER: Waters = { surface: WATER_Y, bed: (x, z) => (shoreAt(x, z) < 0 ? landHeight(x, z) : WATER_Y), flow: flowAt };
/** For the creature lab and the movement check: a metre of still water on a level floor. */
export const TANK: Waters = { surface: 1, bed: () => 0, flow: () => [0, 0] };

export interface FishEvents {
  /** Something of it meets the surface: 0 a sip, 1 all of it coming down. */
  surface?: (fish: Fish, weight: number) => void;
}

const { clamp, smoothstep, lerp } = THREE.MathUtils;

let model: Promise<THREE.Group | null> | null = null;
const loadModel = () =>
  (model ??= (async () => {
    const file = await fetchAsset('creatures/fish.glb');
    return file ? (await createGlbLoader().parseAsync(file, '')).scene : null;
  })());

export class Fish {
  readonly object = new THREE.Group();
  readonly body: Body;
  yaw = 0;
  heading = 0;
  act: FishAct = 'idle';
  time = 0;
  readonly air = 0;
  forcedFace: string | null = null;
  /** The height it would like to keep, when nothing it does says otherwise. */
  level: number;
  /** Speed through the water, the way it points; and nose up above 0. */
  pace = 0;
  climb = 0;

  private readonly bones: Bones;
  /** Where in its beat the tail is, how hard it beats, and how far the body is bent into a turn. */
  private beat = Math.random() * 6;
  private stroke = 0;
  private bent = 0;
  private gills = Math.random() * 6;
  /** Leaping: speed upward once it is out of the water. */
  private out = false;
  /** Come down again, and not yet all of it under. */
  private entering = false;
  private upward = 0;
  private along = 0;
  private sipped = false;

  private constructor(source: THREE.Group, readonly scale: number, private readonly events: FishEvents, readonly water: Waters) {
    const { root } = dressed(source, 'fish', { color: 0xffffff, rim: 0xffe2b8, fill: 0.1, ink: 0.0028 });
    root.scale.setScalar(scale);
    this.bones = new Bones(root);
    this.object.name = 'Fish';
    this.object.add(root);
    this.body = { x: 0, y: 0, z: 0, vx: 0, vz: 0, radius: 0.14 * scale, height: 0.1 * scale };
    this.level = (water.surface + water.bed(0, 0)) / 2;
    this.placeAt(0, 0);
  }

  static async make(scale = 1, events: FishEvents = {}, water: Waters = POOL_WATER): Promise<Fish | null> {
    const source = await loadModel();
    return source ? new Fish(source, scale, events, water) : null;
  }

  placeAt(x: number, z: number, yaw = 0): void {
    const bed = this.water.bed(x, z);
    this.level = lerp(bed, this.water.surface, 0.42);
    Object.assign(this.body, { x, z, y: this.level, vx: 0, vz: 0 });
    this.yaw = this.heading = yaw;
    this.pace = this.climb = this.stroke = this.bent = 0;
    this.out = false;
    this.settle();
    this.place();
  }

  get busy(): boolean {
    return this.act !== 'idle';
  }

  /** Out of the water, with nothing to push on. */
  falling(): boolean {
    return this.out;
  }
  /** Leaving the water, or on its way there. */
  leaving(): boolean {
    return this.act === 'leap' || this.entering;
  }

  play(act: FishAct): void {
    // (There is no thinking better of a leap once in the air.)
    if (this.out) return;
    this.act = act;
    this.time = 0;
    this.sipped = false;
  }

  struck(x: number, z: number): void {
    this.heading = Math.atan2(x, z);
    this.play('hurt');
  }

  nudge(x: number, z: number): void {
    if (this.act === 'dart' || this.out) return;
    this.heading = Math.atan2(x, z);
    this.play('dart');
  }

  update(dt: number, _level?: Level): void {
    if (dt <= 0) return;
    const [x, z] = [this.body.x, this.body.z];
    for (const h of moments(dt)) this.live(h);
    this.body.vx = (this.body.x - x) / dt;
    this.body.vz = (this.body.z - z) / dt;
    this.settle();
    this.place();
  }

  private live(dt: number): void {
    const { body, water } = this;
    this.time += dt;
    this.gills += dt * 4.4;
    if (this.time >= SECONDS[this.act] && !this.out) this.play('idle');
    const top = water.surface - REACH.up * this.scale;
    const floor = water.bed(body.x, body.z) + REACH.down * this.scale + 0.02;
    const t = this.time;
    if (body.y < top - 0.06 || t > 0.5) this.entering = false;

    if (this.out) {
      // Only gravity. It follows its own path through the air, nose first, and lashes about.
      this.upward -= GRAVITY * dt;
      body.y += this.upward * dt;
      this.move(Math.sin(this.yaw) * this.along * dt, Math.cos(this.yaw) * this.along * dt);
      this.climb = Math.atan2(this.upward, Math.max(0.3, this.along));
      this.stroke = toward(this.stroke, 0.7, dt * 4);
      this.beat += dt * 30;
      if (this.upward < 0 && body.y < water.surface) {
        this.out = false;
        this.entering = true;
        this.pace = Math.hypot(this.along, this.upward);
        this.events.surface?.(this, 1);
        this.act = 'swim';
        this.time = 0;
        this.level = lerp(water.bed(body.x, body.z), water.surface, 0.4);
      }
      return;
    }

    // ----- Where it is going: how fast, and how high -----
    let want = SPEED[this.act];
    let high = this.level;
    if (this.act === 'dart' || this.act === 'hurt') {
      // One lash, and then it glides.
      if (t > 0.3) want = 0;
      high = Math.min(this.level, body.y);
    } else if (this.act === 'feed') {
      high = floor + 0.03;
    } else if (this.act === 'rise') {
      high = t < 1.9 ? top + 0.03 : this.level;
      if (!this.sipped && (body.y > top - 0.006 || t > 1.8)) {
        this.sipped = true;
        if (body.y > top - 0.05) this.events.surface?.(this, 0);
      }
    }
    high = clamp(high, floor, Math.max(floor, top));
    // The nose points where it wants to go. With hardly any way on, the fins and the bladder lift it level.
    let nose = clamp(Math.atan2(high - body.y, 0.22 + 0.25 * this.pace), -0.65, 0.65);
    if (this.act === 'feed') nose = -0.75 * smoothstep(t, 0.2, 0.8) * (1 - smoothstep(t, 2.2, 2.7));
    if (this.act === 'rise') nose = 0.42 * smoothstep(t, 0, 0.7) * (1 - smoothstep(t, 1.6, 2.3));
    let turns = 5;
    if (this.act === 'leap') {
      // Down a little, round, and up with all it has.
      nose = t < 0.35 ? -0.25 : 1.02;
      want = t < 0.35 ? 0.5 : SPEED.leap;
      turns = 13;
      if (t > 1.6) this.play('idle'); // (it never came to the surface)
    }
    this.climb += (nose - this.climb) * (1 - Math.exp(-turns * dt));

    // ----- The tail: it beats as hard as more speed is wanted, and only its beat gives speed -----
    const short = want - this.pace;
    const hold = want > 0.02 ? 0.35 : 0.1;
    const effort = short > 0.02 ? clamp(hold + (short * 3) / Math.max(0.5, want), 0, 1) : short > -0.15 ? hold : 0;
    this.stroke += (effort - this.stroke) * (1 - Math.exp(-(effort > this.stroke ? 26 : 6) * dt));
    this.beat += dt * (3.2 + 9 * Math.min(1.6, this.pace) + (PUSH[this.act] > 5 ? 26 : 5) * this.stroke);
    const gain = short > 0 ? Math.min(short / dt, PUSH[this.act] * this.stroke) : 0;
    this.pace = Math.max(0, this.pace + (gain - (short < 0 ? 0.25 * this.pace + 1.15 * this.pace * this.pace : 0)) * dt);

    // ----- The turn: the body bends into it, and the quicker it must be the more -----
    const left = turnTo(this.yaw, this.heading);
    const quick = this.act === 'dart' || this.act === 'hurt' ? 13 : this.act === 'leap' ? 3 : 2.6;
    const rate = clamp(left * 5, -quick, quick);
    this.bent += (rate - this.bent) * (1 - Math.exp(-18 * dt));
    this.yaw += this.bent * dt;

    // ----- Through the water, the way it points; and with the water where that goes -----
    const [fx, fz] = water.flow(body.x, body.z);
    const level = Math.cos(this.climb) * this.pace;
    this.move((Math.sin(this.yaw) * level + fx) * dt, (Math.cos(this.yaw) * level + fz) * dt);
    let rise = Math.sin(this.climb) * this.pace;
    if (this.act !== 'leap') rise += clamp((high - body.y) * 1.2, -0.09, 0.09) * (1 - Math.min(1, this.pace));
    body.y += rise * dt;
    if (this.act === 'leap' && body.y >= water.surface && rise > 1) {
      this.out = true;
      this.upward = rise;
      this.along = level;
      this.events.surface?.(this, 0.6);
    } else if (this.act !== 'leap') body.y = clamp(body.y, Math.min(floor, body.y + 0.6 * dt), Math.max(top, body.y - 0.9 * dt));
    else body.y = Math.max(body.y, floor);
  }

  /** Is there room for it here? */
  fits(x: number, z: number): boolean {
    return this.water.surface - this.water.bed(x, z) >= LEAST;
  }

  /** Along the edge of the deep, not over it. */
  private move(dx: number, dz: number): void {
    const { body } = this;
    if (this.fits(body.x + dx, body.z + dz) || !this.fits(body.x, body.z)) {
      body.x += dx;
      body.z += dz;
    } else if (this.fits(body.x + dx, body.z)) body.x += dx;
    else if (this.fits(body.x, body.z + dz)) body.z += dz;
  }

  /** The bend that runs down it, and the turn it is in. */
  private settle(): void {
    const { bones, stroke, beat } = this;
    const deep = 0.12 + 0.88 * stroke;
    const into = clamp(this.bent * 0.075, -0.62, 0.62);
    const wave = (late: number) => Math.sin(beat - late) * deep;
    bones.bend('chest', -this.climb, 0.05 * wave(0.3) - into * 0.2, -into * 0.35);
    bones.bend('head', 0, -0.075 * wave(0) + into * 0.55);
    bones.bend('hips', 0, 0.15 * wave(0.9) - into * 0.5);
    bones.bend('tail', 0, 0.28 * wave(1.8) - into * 0.65);
    bones.bend('fluke', 0, 0.42 * wave(2.8) - into * 0.4);
    // The side fins scull when it is still, and lie back along it at speed.
    const still = 1 - Math.min(1, this.pace / 0.8);
    for (const [s, sign] of [['l', 1], ['r', -1]] as const) {
      const scull = Math.sin(this.gills + (sign > 0 ? 0 : 1.1)) * 0.3 * still;
      bones.bend(`fin_${s}`, 0.2 * scull, sign * (0.55 * (1 - still) - 0.15 + scull * 0.5), sign * scull);
    }
    bones.apply();
  }

  private place(): void {
    this.object.position.set(this.body.x, this.body.y, this.body.z);
    this.object.rotation.set(0, this.yaw, 0);
  }

  contacts(): Contact[] {
    return [];
  }

  /** The end of the tail, as drawn, seen from the body: what it pushes with. */
  pushes(): THREE.Vector3 {
    this.object.updateMatrixWorld(true);
    return this.object.worldToLocal(this.bones.carried('fluke', this.bones.rest('fluke').clone().add(new THREE.Vector3(0, 0, -0.065)))).divideScalar(this.scale);
  }

  measure() {
    const round = (n: number) => Math.round(n * 1000) / 1000;
    return { act: this.act, time: round(this.time), x: round(this.body.x), y: round(this.body.y), z: round(this.body.z), deep: round(this.water.surface - this.body.y), pace: round(this.pace), climb: round(this.climb), stroke: round(this.stroke), out: this.out };
  }
}

// ---------------------------------------------------------------------------------------------
// Trout in the pool
// ---------------------------------------------------------------------------------------------

/** Whoever comes into the water, or stands at its edge and moves, is kept away from. */
const SHY = { wading: 3.4, running: 4.6, still: 1.5 };

interface Mind {
  fish: Fish;
  wait: number;
  goal: { x: number; z: number } | null;
  /** Seconds it stays out of sight after a fright. */
  wary: number;
}

export function createFish(level: Level, events: FishEvents): Herd<Fish> {
  const minds: Mind[] = [];
  const list: Fish[] = [];
  const spot = (least: number): { x: number; z: number } => {
    for (let i = 0; i < 80; i++) {
      const [a, r] = [Math.random() * Math.PI * 2, Math.sqrt(Math.random()) * 0.86];
      const [x, z] = [POOL.x + Math.cos(a) * POOL.rx * r, POOL.z + Math.sin(a) * POOL.rz * r];
      if (depthAt(x, z) > least) return { x, z };
    }
    return { x: POOL.x, z: POOL.z };
  };
  void (async () => {
    for (const scale of [1.25, 1.12, 1.05, 0.95, 0.82]) {
      const fish = await Fish.make(scale, events);
      if (!fish) return;
      const at = spot(0.6);
      fish.placeAt(at.x, at.z, Math.random() * 6.3);
      level.group.add(fish.object);
      list.push(fish);
      minds.push({ fish, wait: Math.random() * 3, goal: null, wary: 0 });
    }
  })();

  /** The way nearest to `yaw` that stays in deep water for this far. */
  const clearest = (f: Fish, yaw: number, far: number): number => {
    let best = yaw;
    let most = -1;
    for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, -2.6, Math.PI]) {
      let d = 0;
      while (d < far && f.fits(f.body.x + Math.sin(yaw + turn) * (d + 0.2), f.body.z + Math.cos(yaw + turn) * (d + 0.2))) d += 0.2;
      if (d >= far) return yaw + turn;
      if (d > most) [most, best] = [d, yaw + turn];
    }
    return best;
  };

  const think = (m: Mind, dt: number, hero: { x: number; z: number; vx: number; vz: number }) => {
    const f = m.fish;
    m.wait -= dt;
    m.wary = Math.max(0, m.wary - dt);
    if (f.act === 'leap' || f.act === 'hurt') return;
    const [dx, dz] = [f.body.x - hero.x, f.body.z - hero.z];
    const away = Math.hypot(dx, dz);
    const speed = Math.hypot(hero.vx, hero.vz);
    const feels = speed > 3 ? SHY.running : speed > 0.2 ? SHY.wading : SHY.still;
    if (shoreAt(hero.x, hero.z) < 1 && away < feels && (f.act !== 'dart' || f.time > 0.45)) {
      f.heading = clearest(f, Math.atan2(dx, dz) + (Math.random() - 0.5) * 0.9, 1.6);
      f.level = f.water.bed(f.body.x, f.body.z) + 0.13;
      f.play('dart');
      Object.assign(m, { goal: null, wary: 6 + Math.random() * 6, wait: 1.2 });
      return;
    }
    if (f.act === 'dart') return;

    // Not into each other.
    for (const other of list) {
      if (other === f || Math.hypot(other.body.x - f.body.x, other.body.y - f.body.y, other.body.z - f.body.z) > 0.32) continue;
      if (!m.goal) Object.assign(m, { goal: spot(0.5), wait: 5 });
    }
    if (m.goal) {
      const [gx, gz] = [m.goal.x - f.body.x, m.goal.z - f.body.z];
      if (Math.hypot(gx, gz) < 0.5 || m.wait <= 0) {
        m.goal = null;
        m.wait = 1.5 + Math.random() * 4;
      } else {
        f.heading = clearest(f, Math.atan2(gx, gz), 0.8);
        if (!f.busy) f.play('swim');
      }
      return;
    }
    if (f.busy) {
      if (!f.fits(f.body.x + Math.sin(f.yaw) * 0.5, f.body.z + Math.cos(f.yaw) * 0.5)) f.heading = clearest(f, f.yaw, 0.8);
      return;
    }
    // At rest it keeps its head to the stream, and swims enough to stay where it is.
    const [fx, fz] = f.water.flow(f.body.x, f.body.z);
    if (Math.hypot(fx, fz) > 0.03) f.heading = Math.atan2(-fx, -fz);
    if (m.wait > 0) return;
    const deep = depthAt(f.body.x, f.body.z);
    const pick = Math.random();
    m.wait = 2 + Math.random() * 5;
    if (m.wary > 0) return;
    if (pick < 0.2) f.play('feed');
    else if (pick < 0.36) f.play('rise');
    else if (pick < 0.41 && deep > 0.75 && away > 4 && f.scale > 0.8 && [0.6, 1.2, 1.8, 2.3].every((d) => depthAt(f.body.x + Math.sin(f.yaw) * d, f.body.z + Math.cos(f.yaw) * d) > 0.6)) {
      f.heading = f.yaw;
      f.play('leap');
    } else {
      m.goal = spot(0.5);
      m.wait = 9;
      const floor = f.water.bed(m.goal.x, m.goal.z);
      f.level = lerp(floor, f.water.surface, 0.3 + Math.random() * 0.4);
    }
  };

  return {
    list,
    inSight: [], // (it presses down no grass)
    update: (dt, hero) => {
      if (dt <= 0) return;
      for (const m of minds) {
        const f = m.fish;
        f.object.visible = Math.hypot(f.body.x - hero.x, f.body.z - hero.z) < 32;
        if (!f.object.visible && !f.falling()) continue;
        think(m, dt, hero);
        f.update(dt);
      }
    },
    // A hand goes no deeper than this.
    find: (x, z, facing, reach) => meet(list.filter((f) => f.water.surface - f.body.y < 0.5), x, z, facing, reach - 0.15),
    strike: (f, direction) => f.struck(direction.x, direction.y),
  };
}
