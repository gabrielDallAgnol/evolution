import * as THREE from 'three';
import { createGlbLoader } from '../../engine3d/glbLoader';
import { fetchAsset, loadStaticGlb } from '../assets';
import { Bones, dressed, moments, toward } from './bones';
import { placesOf, turnTo, type Contact, type Herd } from './herd';
import { landHeight, shoreAt } from '../world/land';
import { blocked, type Body, type Level, type TreeInstance, type TreeKind } from '../world/level';
import { Needs, type Wants } from './needs';

/**
 * The songbird, moved by code on a small skeleton (tools/blender/build_bird.py).
 *
 * On the ground it hops, both feet at once, and turns only in the air. Flying, it goes where it faces:
 * it turns by leaning over, climbs and gains speed only while its wings beat, and between bursts of
 * beating it glides and sinks, as small birds do. It comes down by slowing, body up and tail spread.
 * The wings are folded by a shape of the skin (`fold`) and not by the bones.
 *
 * `createBirds` is the mind: they look for food about the yard and the wood's edge, sing from bare
 * branches, and go up together when the hero comes near.
 */

export type BirdAct = 'idle' | 'look' | 'peck' | 'hop' | 'sing' | 'ruffle' | 'fly' | 'hurt' | 'drink' | 'eat';
export const BIRD_ACTS: BirdAct[] = ['idle', 'look', 'peck', 'hop', 'sing', 'ruffle', 'fly', 'hurt', 'drink', 'eat'];
const SECONDS: Record<BirdAct, number> = { idle: Infinity, look: 1.8, peck: 1.1, hop: Infinity, sing: 2.6, ruffle: 0.9, fly: Infinity, hurt: 0.5, drink: 4.8, eat: 1.5 };

type Key = 'blink' | 'wide' | 'happy' | 'angry';
const FACES = { calm: {}, startled: { wide: 1 }, content: { happy: 1 }, asleep: { blink: 1 } } satisfies Record<string, Partial<Record<Key, number>>>;
export type BirdFace = keyof typeof FACES;
export const BIRD_FACES = Object.keys(FACES) as BirdFace[];

const GRAVITY = 9.8;
/** One length of the generated shape, in metres (tools/blender/build_bird.py). */
const UNIT = 0.1146;
/** The middle of the body over the soles of its feet, standing; and the soles under the top of the feet. */
const STAND = 0.056;
const SOLE = new THREE.Vector3(0, -0.065 * UNIT, 0);
const HOP = { crouch: 0.06, push: 0.05, aloft: 0.2, soak: 0.06 };
const FLY = { speed: 5.2, gain: 7, brake: 8, beats: 9.5, crouch: 0.09, spring: 1.7 };

const { clamp, smoothstep, lerp } = THREE.MathUtils;
/** Up from `a` to `b`, held, and down again from `c` to `d`. */
const during = (t: number, a: number, b: number, c: number, d: number) => smoothstep(t, a, b) * (1 - smoothstep(t, c, d));

export interface BirdEvents {
  sing?: (bird: Bird) => void;
  /** Wings opened to go. */
  flush?: (bird: Bird) => void;
  lap?: (bird: Bird, at: THREE.Vector3) => void;
  bite?: (bird: Bird) => void;
}

let model: Promise<THREE.Group | null> | null = null;
const loadModel = () =>
  (model ??= (async () => {
    const file = await fetchAsset('creatures/bird.glb');
    return file ? (await createGlbLoader().parseAsync(file, '')).scene : null;
  })());

/** A hop under way. */
interface Hop {
  time: number;
  speed: number;
  from: number;
  to: number;
  flying: boolean;
}

export class Bird {
  readonly object = new THREE.Group();
  /** `y` is the height of its feet, wherever they are: on the ground, on a branch or in the air. */
  readonly body: Body;
  yaw = 0;
  heading = 0;
  act: BirdAct = 'idle';
  time = 0;
  /** Height over the land below. */
  air = 0;
  gaze: THREE.Vector3 | null = null;
  mood: BirdFace = 'calm';
  forcedFace: BirdFace | null = null;
  /** What is in the way of flying: round, and up to this height. */
  obstacles: ReadonlyArray<{ x: number; z: number; radius: number; top: number }> = [];

  private readonly bones: Bones;
  private readonly skin: THREE.SkinnedMesh;
  private readonly eyes: THREE.SkinnedMesh;
  private goal = new THREE.Vector3();
  private flying = false;
  private startled = false;
  private hop: Hop | null = null;
  /** Seconds since it came down. */
  private resting = 9;
  /** The height a hop left from. */
  private from = 0;
  private speed = 0;
  private upward = 0;
  private turning = 0;
  private bank = 0;
  private beat = 0;
  private effort = 0;
  private rhythm = 0;
  /** 1 with the wings folded. */
  private folded = 1;
  private pitch = -0.38;
  private head = { pitch: 0, yaw: 0, roll: 0 };
  private glance = { yaw: 0, roll: 0, next: 0.5 };
  private dip = 0;
  private clock = Math.random() * 10;
  private blink = 0;
  private nextBlink = 1;
  private sung = false;
  private lapped = -1;
  private readonly weights = new Map<Key, number>();
  /** Where each foot stands in the world, or null with the feet drawn up. */
  private feet: Record<'l' | 'r', { x: number; z: number }> | null = null;
  private tucked = 0;

  private constructor(source: THREE.Group, readonly scale: number, private readonly events: BirdEvents) {
    const { root, skin, eyes } = dressed(source, 'bird', { color: 0xffffff, rim: 0xfff1d6, fill: 0.08, ink: 0.0018 });
    root.scale.setScalar(scale);
    this.skin = skin;
    this.eyes = eyes;
    this.bones = new Bones(root);
    this.object.name = 'Songbird';
    this.object.add(root);
    this.body = { x: 0, y: 0, z: 0, vx: 0, vz: 0, radius: 0.06 * scale, height: 0.1 * scale };
    this.placeAt(0, 0);
  }

  static async make(scale = 1, events: BirdEvents = {}): Promise<Bird | null> {
    const source = await loadModel();
    return source ? new Bird(source, scale, events) : null;
  }

  placeAt(x: number, z: number, yaw = 0, y = 0): void {
    Object.assign(this.body, { x, z, y, vx: 0, vz: 0 });
    this.yaw = this.heading = yaw;
    this.flying = false;
    this.hop = null;
    this.speed = this.upward = this.turning = this.bank = this.effort = this.dip = this.tucked = 0;
    this.folded = 1;
    this.resting = 9;
    this.act = 'idle';
    this.stand();
    this.settle();
    this.place();
  }

  get busy(): boolean {
    return this.act !== 'idle';
  }
  get aloft(): boolean {
    return this.flying;
  }
  /** Off the ground in a hop, with its wings shut. */
  falling(): boolean {
    return !!this.hop?.flying;
  }

  play(act: BirdAct): void {
    if (act === 'fly') return this.flyTo(new THREE.Vector3(this.body.x + Math.sin(this.heading) * 7, 0, this.body.z + Math.cos(this.heading) * 7));
    if (this.flying) return;
    if (act === 'hop') return this.hopOn();
    this.act = act;
    this.time = 0;
    this.sung = false;
    this.lapped = -1;
  }

  /** One hop, this far, toward `heading`. */
  hopOn(far = 0.17): void {
    if (this.flying || this.hop) return;
    const left = turnTo(this.yaw, this.heading);
    const turn = clamp(left, -1.1, 1.1);
    this.hop = { time: 0, speed: (Math.abs(left) > 1.2 ? 0.02 : far) / (HOP.aloft + (HOP.push + HOP.soak) / 2), from: this.yaw, to: this.yaw + turn, flying: false };
    this.act = 'hop';
    this.time = 0;
  }

  /** Off to somewhere: `goal` is where its feet are to come down. */
  flyTo(goal: THREE.Vector3, startled = false): void {
    if (this.falling()) return;
    this.goal.copy(goal);
    this.startled = startled;
    this.hop = null;
    this.act = 'fly';
    if (this.flying) return;
    this.time = 0;
    this.rhythm = 0;
  }

  struck(x: number, z: number): void {
    this.heading = Math.atan2(x, z);
    if (!this.falling()) this.hop = null;
    this.play('hurt');
  }
  nudge(): void {}

  update(dt: number, level?: Level): void {
    if (dt <= 0) return;
    const [x, z] = [this.body.x, this.body.z];
    for (const h of moments(dt)) this.live(h, level);
    this.body.vx = (this.body.x - x) / dt;
    this.body.vz = (this.body.z - z) / dt;
    this.air = Math.max(0, this.body.y - landHeight(this.body.x, this.body.z));
    this.express(dt);
    this.settle();
    this.place();
  }

  /** Both feet down, under it. */
  private stand(): void {
    const side = Math.abs(this.bones.rest('foot_l').x) * this.scale;
    const at = (s: number) => ({ x: this.body.x + Math.cos(this.yaw) * side * s, z: this.body.z - Math.sin(this.yaw) * side * s });
    this.feet = { l: at(1), r: at(-1) };
  }

  private live(dt: number, level?: Level): void {
    this.time += dt;
    this.clock += dt;
    this.resting += dt;
    if (this.time >= SECONDS[this.act]) this.play('idle');
    if (this.act === 'fly') this.fly(dt);
    else if (this.hop) this.bound(dt, this.hop, level);
    else if (this.act === 'hop' && this.resting >= HOP.soak) this.play('idle'); // (not before it has come to a stop)
    if (!this.flying) {
      this.effort = toward(this.effort, 0, dt * 8);
      this.bank = toward(this.bank, 0, dt * 6);
    }
    const open = this.act === 'fly' ? 0 : this.act === 'ruffle' ? 1 - 0.3 * during(this.time, 0, 0.15, 0.6, 0.85) : 1;
    this.folded = toward(this.folded, open, dt / (open < this.folded ? 0.08 : 0.17));
    this.tucked = toward(this.tucked, this.feet ? 0 : this.flying ? 1 : 0.15, dt / 0.14);
    this.hold(dt);
  }

  // ----- On its feet -----
  private bound(dt: number, h: Hop, level?: Level): void {
    const { body } = this;
    const rise = (GRAVITY * HOP.aloft) / 2;
    const go = (speed: number) => {
      const [x, z] = [body.x + Math.sin(h.to) * speed * this.scale * dt, body.z + Math.cos(h.to) * speed * this.scale * dt];
      if (level && blocked(level, x, z, body.y, body)) h.speed = 0;
      else [body.x, body.z] = [x, z];
    };
    h.time += dt;
    if (!h.flying) {
      const k = clamp((h.time - HOP.crouch) / HOP.push, 0, 1);
      this.dip = k > 0 ? -0.008 * (1 - k) : -0.008 * smoothstep(h.time, 0, HOP.crouch);
      go(h.speed * k);
      if (k >= 1) {
        h.flying = true;
        h.time = 0;
        this.feet = null;
        this.upward = rise;
        this.from = body.y;
      }
      return;
    }
    this.dip = 0;
    body.y += this.upward * dt - (GRAVITY * dt * dt) / 2;
    this.upward -= GRAVITY * dt;
    const u = clamp(h.time / HOP.aloft, 0, 1);
    this.yaw = lerp(h.from, h.to, smoothstep(u, 0, 1));
    go(h.speed);
    if (this.upward < 0 && body.y <= this.from) {
      body.y = this.from;
      this.yaw = h.to;
      this.hop = null;
      this.resting = 0;
      this.upward = 0;
      this.speed = h.speed;
      // (Down a little ahead: the body comes on over them as it stops.)
      const on = (h.speed * HOP.soak * this.scale) / 2;
      [body.x, body.z] = [body.x + Math.sin(h.to) * on, body.z + Math.cos(h.to) * on];
      this.stand();
      [body.x, body.z] = [body.x - Math.sin(h.to) * on, body.z - Math.cos(h.to) * on];
    }
  }

  // ----- On the wing -----
  private fly(dt: number): void {
    const { body, goal } = this;
    if (!this.flying) {
      // Down, and off with a push of the legs as the wings open.
      this.dip = -0.012 * smoothstep(this.time, 0, FLY.crouch);
      if (this.time < FLY.crouch) return;
      this.flying = true;
      this.feet = null;
      this.dip = 0;
      this.upward = FLY.spring;
      this.speed = 0;
      this.beat = Math.PI / 2;
      this.effort = 1;
      this.events.flush?.(this);
    }
    const [dx, dz] = [goal.x - body.x, goal.z - body.z];
    const far = Math.hypot(dx, dz);
    let way = Math.atan2(dx, dz);
    // Round trunks and the house, by the nearer side.
    for (const o of this.obstacles) {
      if (body.y > o.top) continue;
      const [ox, oz] = [o.x - body.x, o.z - body.z];
      const off = Math.hypot(ox, oz);
      const room = o.radius + 0.32;
      if (off > room + 2.6 || off > far + o.radius) continue;
      const angle = turnTo(Math.atan2(ox, oz), way);
      const wide = Math.asin(Math.min(1, room / Math.max(off, room)));
      if (Math.abs(angle) < wide) way = Math.atan2(ox, oz) + (angle < 0 ? -wide : wide);
    }
    const left = far > 0.06 ? turnTo(this.yaw, way) : 0;

    // ----- How fast -----
    const top = FLY.speed * (this.startled ? 1.25 : 1);
    let want = Math.min(top, Math.sqrt(2 * 3.4 * far), far * 3 + 0.1) * clamp(Math.cos(left), 0.12, 1);
    if (far < 0.06) want = 0;
    // ----- How high: up to clear what grows, and down on to the place from above -----
    const arch = Math.min(1.5, Math.max(0, far - 0.5) * 0.42);
    const high = goal.y + arch + 0.3 * Math.min(far, 0.6);
    const climb = clamp((high - body.y) * 3.6 - 0.14, -2.2, this.startled ? 3 : 2.4);

    // ----- The wings: bursts, and a glide between when there is height and speed enough -----
    this.rhythm += dt;
    const easy = this.speed > 3.4 && far > 2.2 && climb < 0.35;
    const gliding = easy && this.rhythm % 0.85 > 0.48;
    const work = gliding ? 0 : clamp(0.45 + 0.35 * Math.max(0, climb) + (this.speed < 2 ? 0.4 : 0), 0, 1);
    this.effort = toward(this.effort, work, dt * 14);
    this.beat += dt * Math.PI * 2 * FLY.beats * (0.8 + 0.3 * this.effort);

    // Only what the wings do adds speed or height.
    const wings = smoothstep(this.effort, 0.05, 0.4);
    const faster = want - this.speed;
    this.speed += faster > 0 ? Math.min(faster, FLY.gain * wings * dt) : Math.max(faster, -(gliding ? 0.9 : FLY.brake) * dt);
    if (gliding) this.speed = Math.max(0, this.speed - 0.7 * dt);
    const fall = gliding ? Math.min(climb, -0.45) : climb;
    const rise = fall - this.upward;
    this.upward += rise > 0 ? Math.min(rise, (this.upward < 0 ? 9 : 11 * wings) * dt) : Math.max(rise, -8 * dt);

    const quick = lerp(7.5, 3.1, clamp(this.speed / 5, 0, 1));
    this.turning += (clamp(left * 6, -quick, quick) - this.turning) * (1 - Math.exp(-14 * dt));
    this.yaw += this.turning * dt;
    this.heading = this.yaw;
    this.bank += (-Math.atan((this.speed * this.turning) / GRAVITY) - this.bank) * (1 - Math.exp(-12 * dt));

    body.x += Math.sin(this.yaw) * this.speed * dt;
    body.z += Math.cos(this.yaw) * this.speed * dt;
    if (far < 0.2) {
      // The last of it, hovering in.
      const k = 1 - Math.exp(-(far < 0.06 ? 7 : 3) * dt);
      body.x += dx * k;
      body.z += dz * k;
    }
    // (Never into the ground on the way.)
    const least = far < 0.3 ? goal.y : landHeight(body.x, body.z) + 0.1;
    body.y = Math.max(body.y + this.upward * dt, Math.min(least, body.y + 1.5 * dt));
    if (far < 0.012 && this.speed < 0.1 && body.y <= goal.y + 0.012) {
      body.y = goal.y;
      this.flying = this.startled = false;
      this.speed = this.upward = this.turning = 0;
      this.resting = 0;
      this.act = 'idle';
      this.stand();
    }
  }

  /** How the body and the head are held. */
  private hold(dt: number): void {
    const t = this.time;
    let pitch = -0.38;
    let [nod, look, tilt] = [0, 0, 0];
    let quick = 14;
    // The head goes from one look to the next at once, and is still between.
    this.glance.next -= dt;
    if (this.glance.next <= 0) {
      this.glance = { yaw: (Math.random() - 0.5) * 1.7, roll: (Math.random() - 0.5) * 0.5, next: 0.35 + Math.random() * (this.mood === 'startled' ? 0.5 : 1.6) };
    }
    if (this.gaze && !this.flying) {
      // It looks with one eye, and so a little past what it looks at.
      const side = turnTo(this.yaw, Math.atan2(this.gaze.x - this.body.x, this.gaze.z - this.body.z));
      look = clamp(side - Math.sign(side || 1) * 0.5, -1.3, 1.3);
    } else {
      look = this.glance.yaw;
      tilt = this.glance.roll;
    }
    if (this.flying) {
      // Level at speed. Slowing to land, the body comes up and the tail goes down, to brake.
      const slow = 1 - clamp(this.speed / 2.6, 0, 1);
      pitch = lerp(0.02 - 0.14 * clamp(this.upward, -1.5, 2), -0.75, slow);
      look = clamp(this.turning * 0.12, -0.4, 0.4);
      tilt = 0;
      quick = 9;
    } else if (this.act === 'peck') {
      const down = Math.max(during(t, 0.05, 0.2, 0.26, 0.4), during(t, 0.5, 0.62, 0.68, 0.85));
      pitch = lerp(-0.38, 0.62, down);
      nod = 0.5 * down;
      look *= 1 - Math.min(1, during(t, 0, 0.1, 0.9, 1.1));
      tilt = 0;
      quick = 40;
    } else if (this.act === 'drink') {
      // A beakful, and the head thrown back to let it run down: a bird cannot swallow otherwise.
      const u = t % 1.5;
      const down = during(u, 0.05, 0.28, 0.42, 0.62);
      const back = during(u, 0.62, 0.82, 1.15, 1.4);
      pitch = lerp(lerp(-0.38, 0.72, down), -0.62, back);
      nod = 0.5 * down - 0.5 * back;
      look = tilt = 0;
      quick = 22;
      if (u > 0.34 && t < 4.5 && Math.floor(t / 1.5) !== this.lapped) {
        this.lapped = Math.floor(t / 1.5);
        this.events.lap?.(this, this.mouth());
      }
    } else if (this.act === 'eat') {
      const down = during(t, 0.1, 0.28, 0.4, 0.55);
      const back = during(t, 0.6, 0.75, 1, 1.25);
      pitch = lerp(lerp(-0.38, 0.5, down), -0.6, back);
      nod = 0.4 * down - 0.4 * back;
      look = tilt = 0;
      quick = 34;
      if (this.lapped < 0 && t > 0.34) {
        this.lapped = t;
        this.events.bite?.(this);
      }
    } else if (this.act === 'look') {
      pitch = -0.58;
      look = 1.15 * (during(t, 0.15, 0.22, 0.7, 0.77) - during(t, 0.9, 0.97, 1.5, 1.57));
    } else if (this.act === 'sing') {
      const on = during(t, 0, 0.25, 2.2, 2.5);
      pitch = lerp(-0.38, -0.72, on);
      nod = -0.18 * on + 0.06 * on * Math.sin(t * 44);
      look = 0;
      if (t > 0.28 && !this.sung) {
        this.sung = true;
        this.events.sing?.(this);
      }
    } else if (this.act === 'hurt') {
      pitch = 0.1;
      nod = 0.2;
      quick = 30;
    } else if (this.hop) pitch = this.hop.flying ? -0.2 : -0.12;
    this.pitch += (pitch - this.pitch) * (1 - Math.exp(-quick * dt));
    // (The head stays level whatever the body does.)
    const snap = 1 - Math.exp(-30 * dt);
    this.head.pitch += (-this.pitch * 0.82 + nod - this.head.pitch) * (1 - Math.exp(-40 * dt));
    this.head.yaw += (look - this.head.yaw) * snap;
    this.head.roll += (tilt - this.bank * 0.7 - this.head.roll) * snap;
    if (!this.hop && this.act !== 'fly') {
      // Knees, after coming down.
      const since = this.resting;
      const speed = this.speed * Math.max(0, 1 - since / HOP.soak);
      if (since < HOP.soak) {
        this.body.x += Math.sin(this.yaw) * speed * this.scale * dt;
        this.body.z += Math.cos(this.yaw) * speed * this.scale * dt;
      }
      this.dip = since < 1 ? -0.1 * since * Math.exp(-since * 16) * 2.2 : 0;
    }
  }

  /** The skeleton, from all of that. */
  private settle(): void {
    const { bones, folded, effort, beat } = this;
    const shiver = this.act === 'ruffle' ? during(this.time, 0.05, 0.2, 0.6, 0.85) * Math.sin(this.clock * 60) : 0;
    const breath = 0.0006 * Math.sin(this.clock * 7);
    const drop = new THREE.Vector3(0, this.dip + breath, 0);
    bones.bend('chest', this.pitch, 0, this.bank + 0.12 * shiver, drop);
    bones.bend('head', this.head.pitch, this.head.yaw, this.head.roll - 0.2 * shiver);
    const braking = this.flying ? 1 - clamp(this.speed / 2.6, 0, 1) : 0;
    const flick = this.act === 'fly' ? 0 : 0.16 * Math.max(0, Math.sin(this.clock * 2.3)) ** 12;
    bones.bend('tail', 0.28 * braking - (this.flying ? 0 : 0.22) - flick * 2, 0.2 * shiver - this.turning * 0.03, 0);
    const open = 1 - folded;
    const up = Math.sin(beat);
    const lag = Math.sin(beat - 1);
    // Coming up, the hand of the wing is drawn in and back; going down it is spread.
    const rising = Math.max(0, Math.cos(beat)) * effort;
    for (const [s, sign] of [['l', 1], ['r', -1]] as const) {
      const arm = (0.1 + 0.95 * up * effort) * open;
      const hand = (0.62 * lag * effort - 0.04) * open;
      bones.bend(`arm_${s}`, -0.22 * Math.cos(beat) * effort * open, sign * 0.1 * rising * open, sign * arm);
      bones.bend(`hand_${s}`, 0, sign * 0.5 * rising * open, sign * hand);
      const rest = bones.rest(`foot_${s}`);
      if (this.feet) {
        // Where the foot stands, in the model's own space.
        const [fx, fz] = [this.feet[s].x - this.body.x, this.feet[s].z - this.body.z];
        const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
        bones.hold(`foot_${s}`, new THREE.Vector3((fx * cos - fz * sin) / this.scale, -STAND - SOLE.y, (fx * sin + fz * cos) / this.scale));
      } else bones.bend(`foot_${s}`, 0.3 * this.tucked, 0, 0, new THREE.Vector3(0, -(STAND + rest.y + SOLE.y) * (1 - this.tucked), 0));
    }
    bones.apply();
    this.skin.morphTargetInfluences![this.skin.morphTargetDictionary!.fold] = folded * folded * (3 - 2 * folded);
  }

  private express(dt: number): void {
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) [this.blink, this.nextBlink] = [0.1, 1.5 + Math.random() * 3];
    this.blink = Math.max(0, this.blink - dt);
    const face = this.forcedFace ?? (this.act === 'hurt' ? 'asleep' : this.act === 'sing' && this.time > 0.3 ? 'content' : this.mood);
    const want: Partial<Record<Key, number>> = FACES[face];
    const [morph, names] = [this.eyes.morphTargetInfluences!, this.eyes.morphTargetDictionary!];
    for (const key of ['blink', 'wide', 'happy', 'angry'] as const) {
      const now = this.weights.get(key) ?? 0;
      const next = now + ((want[key] ?? 0) - now) * (1 - Math.exp(-20 * dt));
      this.weights.set(key, next);
      const shut = Math.max(this.weights.get('happy') ?? 0, this.weights.get('blink') ?? 0);
      morph[names[key]] = key === 'blink' ? Math.max(next, Math.sin((Math.PI * this.blink) / 0.1) * (1 - shut)) : next;
    }
  }

  private place(): void {
    this.object.position.set(this.body.x, this.body.y + STAND * this.scale, this.body.z);
    this.object.rotation.set(0, this.yaw, 0);
  }

  /** The tip of its beak, as drawn. */
  mouth(): THREE.Vector3 {
    this.object.updateMatrixWorld(true);
    return this.bones.carried('head', new THREE.Vector3(0, 0.2 * UNIT, 0.79 * UNIT));
  }

  contacts(): Contact[] {
    this.object.updateMatrixWorld(true);
    return (['l', 'r'] as const).map((s) => ({ name: `foot_${s}`, at: this.bones.carried(`foot_${s}`, this.bones.rest(`foot_${s}`).clone().add(SOLE)), down: !!this.feet }));
  }

  /** The tip of a wing, as drawn, seen from the body: what it pushes with. */
  pushes(): THREE.Vector3 {
    this.object.updateMatrixWorld(true);
    return this.object.worldToLocal(this.bones.carried('hand_l', this.bones.rest('hand_l').clone().add(new THREE.Vector3(0.38 * UNIT, 0, 0.14 * UNIT)))).divideScalar(this.scale);
  }

  measure() {
    const round = (n: number) => Math.round(n * 1000) / 1000;
    return { act: this.act, time: round(this.time), x: round(this.body.x), y: round(this.body.y), z: round(this.body.z), flying: this.flying, speed: round(this.speed), upward: round(this.upward), effort: round(this.effort), folded: round(this.folded), pitch: round(this.pitch), bank: round(this.bank) };
  }
}

// ---------------------------------------------------------------------------------------------
// Birds in the woods
// ---------------------------------------------------------------------------------------------

/** Where each looks for food, from the house. */
const HOMES = [
  { x: 6, z: 9, scale: 1 },
  { x: 7, z: 10, scale: 0.94 },
  { x: -6, z: 11, scale: 1.05 },
  { x: 15, z: 3, scale: 0.97 },
  { x: -9, z: 3, scale: 1 },
];
const SHY = { running: 6.5, walking: 4.2, still: 2.2 };
const ROAM = 3.5;

interface Perch {
  at: THREE.Vector3;
  tree: TreeInstance;
}

/** Places on the bare branches of the trees where a bird can stand: the upper side of the wood itself, read off the models. */
async function findPerches(level: Level): Promise<Perch[]> {
  const out: Perch[] = [];
  for (const kind of ['tree_dead_a', 'tree_birch_a', 'tree_oak_a', 'tree_oak_b'] as TreeKind[]) {
    const trees = level.trees.filter((t) => t.kind === kind);
    const root = trees.length ? await loadStaticGlb(`land/${kind}.glb`) : null;
    if (!root) continue;
    root.updateMatrixWorld(true);
    const spots: THREE.Vector3[] = [];
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || /leaves|stump|outline/.test(`${mesh.name} ${mesh.parent?.name ?? ''} ${(mesh.material as THREE.Material).name}`)) return;
      const at = mesh.geometry.getAttribute('position');
      const index = mesh.geometry.index;
      const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      const flat = new THREE.Vector3();
      for (let i = 0; i < (index ? index.count : at.count); i += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(at, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
        flat.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
        const middle = a.clone().add(b).add(c).divideScalar(3);
        const out = Math.hypot(middle.x, middle.z);
        if (flat.y > 0.72 && middle.y > 1.9 && middle.y < 4.2 && out > 0.35 && spots.every((s) => s.distanceTo(middle) > 0.4)) spots.push(middle);
      }
    });
    for (const tree of trees) for (const s of spots) out.push({ tree, at: s.clone().multiplyScalar(tree.scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), tree.yaw).add(new THREE.Vector3(tree.x, 0, tree.z)) });
  }
  return out;
}

interface Mind {
  bird: Bird;
  home: THREE.Vector2;
  wait: number;
  perch: Perch | null;
  /** Seconds until it takes fright, when another has. */
  alarm: number;
  /** Seconds it stays up after a fright. */
  wary: number;
  hops: number;
  needs: Needs | null;
}

export function createBirds(level: Level, middle: { x: number; z: number }, events: BirdEvents & { raining?: () => boolean }, wants?: Wants): Herd<Bird> {
  const minds: Mind[] = [];
  const list: Bird[] = [];
  const inSight: Herd['inSight'] = [];
  let perches: Perch[] = [];
  const obstacles: Array<{ x: number; z: number; radius: number; top: number; tree?: TreeInstance }> = [{ x: middle.x, z: middle.z, radius: 3.1, top: 5.5 }];
  for (const tree of level.trees) obstacles.push({ x: tree.x, z: tree.z, radius: tree.radius, top: 4 * tree.scale, tree });
  /** A tree that has been cut down is a stump: nothing to sit in. */
  const standing = (p: Perch) => p.tree.blocker.y1 > 1.5;
  const free = (p: Perch) => standing(p) && !minds.some((m) => m.perch === p);
  const around = new THREE.Vector2();

  const groundNear = (bird: Bird, x: number, z: number, out: number): THREE.Vector3 | null => {
    for (let i = 0; i < 24; i++) {
      const [a, r] = [Math.random() * Math.PI * 2, out * Math.sqrt(Math.random())];
      const [gx, gz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      if (shoreAt(gx, gz) < 1.4 || blocked(level, gx, gz, 0, bird.body) || Math.hypot(gx - middle.x, gz - middle.z) < 3.4) continue;
      return new THREE.Vector3(gx, landHeight(gx, gz), gz);
    }
    return null;
  };
  void (async () => {
    perches = await findPerches(level);
    for (const home of HOMES) {
      const bird = await Bird.make(home.scale, events);
      if (!bird) return;
      bird.obstacles = obstacles;
      const at = groundNear(bird, middle.x + home.x, middle.z + home.z, 2) ?? new THREE.Vector3(middle.x + home.x, 0, middle.z + home.z);
      bird.placeAt(at.x, at.z, Math.random() * 6.3, at.y);
      level.group.add(bird.object);
      list.push(bird);
      minds.push({ bird, home: new THREE.Vector2(at.x, at.z), wait: 0.5 + Math.random() * 2, perch: null, alarm: -1, wary: 0, hops: 0, needs: wants ? new Needs(wants, { reach: 0.1, radius: 0.06, low: 0.5, high: 1.3, flies: true }) : null });
    }
  })();

  /** To a branch: one this far from the bird at most and, frightened, well away from the hero. */
  const upTo = (m: Mind, hero: { x: number; z: number }, fright: boolean): boolean => {
    const b = m.bird.body;
    const open = perches.filter((p) => {
      const far = Math.hypot(p.at.x - b.x, p.at.z - b.z);
      const off = Math.hypot(p.at.x - hero.x, p.at.z - hero.z);
      if (far < 2 || far > (fright ? 22 : 14) || off < (fright ? 9 : 5)) return false;
      // (Not over the hero's head to get there.)
      return (!fright || (p.at.x - b.x) * (b.x - hero.x) + (p.at.z - b.z) * (b.z - hero.z) > 0) && free(p);
    });
    if (!open.length) return false;
    open.sort((p, q) => Math.hypot(p.at.x - b.x, p.at.z - b.z) - Math.hypot(q.at.x - b.x, q.at.z - b.z));
    const perch = open[Math.floor(Math.random() * Math.min(open.length, 8))];
    m.perch = perch;
    m.bird.flyTo(perch.at, fright);
    return true;
  };

  const flee = (m: Mind, hero: { x: number; z: number }) => {
    const b = m.bird;
    m.alarm = -1;
    m.needs?.cancel();
    m.wary = 7 + Math.random() * 9;
    m.wait = 2 + Math.random() * 3;
    b.mood = 'startled';
    if (!upTo(m, hero, true)) {
      around.set(b.body.x - hero.x, b.body.z - hero.z).normalize().multiplyScalar(12);
      const at = groundNear(b, b.body.x + around.x, b.body.z + around.y, 5);
      m.perch = null;
      if (at) b.flyTo(at, true);
    }
    for (const other of minds) if (other !== m && other.alarm < 0 && !other.bird.aloft && Math.hypot(other.bird.body.x - b.body.x, other.bird.body.z - b.body.z) < 5) other.alarm = 0.08 + Math.random() * 0.35;
  };

  const think = (m: Mind, dt: number, hero: { x: number; y: number; z: number; vx: number; vz: number }) => {
    const b = m.bird;
    m.wait -= dt;
    m.wary = Math.max(0, m.wary - dt);
    m.needs?.tick(dt, b.body);
    if (b.act === 'fly') return;
    const distance = Math.hypot(b.body.x - hero.x, b.body.z - hero.z);
    const speed = Math.hypot(hero.vx, hero.vz);
    const up = !!m.perch;
    const near = (speed > 3 ? SHY.running : speed > 0.3 ? SHY.walking : SHY.still) * (up ? 0.5 : 1);
    if (m.alarm >= 0) m.alarm -= dt;
    if ((distance < near || (m.alarm < 0 && m.alarm > -1) || (m.perch && !standing(m.perch))) && !b.falling()) return flee(m, hero);
    const aware = distance < near * 1.9;
    b.mood = aware ? 'startled' : 'calm';
    b.gaze = aware ? new THREE.Vector3(hero.x, hero.y + 1.4, hero.z) : null;
    if (b.act === 'drink' || b.act === 'eat') {
      b.gaze = null;
      if (b.time + dt >= SECONDS[b.act] && m.needs) {
        // (Done, it does not stay there.)
        if (!m.needs.over()) m.wait = 0.4;
      }
      return;
    }
    if (b.busy || m.wait > 0) return;
    const errand = !aware && m.wary <= 0 && !events.raining?.() ? m.needs?.think(b.body, hero, SHY.running + 1) : null;
    if (errand) {
      m.hops = 0;
      const { stand, face, target, kind } = errand;
      if (Math.hypot(stand.x - b.body.x, stand.z - b.body.z) > 0.05) {
        m.perch = null;
        b.flyTo(new THREE.Vector3(stand.x, kind === 'eat' ? target.y - 0.01 : landHeight(stand.x, stand.z), stand.z));
      } else if (Math.abs(turnTo(b.yaw, face)) > 0.15) {
        b.heading = face;
        b.hopOn(0);
      } else b.play(kind);
      return;
    }
    // (Up on a bush, with nothing more to eat: down again.)
    if (!up && b.air > 0.25) {
      const at = groundNear(b, m.home.x, m.home.y, ROAM);
      if (at) b.flyTo(at);
      return;
    }

    const wet = events.raining?.() ?? false;
    const pick = Math.random();
    if (up) {
      // On a branch: it sings, shakes itself, and comes down again when all is quiet.
      m.wait = 1 + Math.random() * 3;
      if (m.wary > 0 || aware) b.play('look');
      else if (wet) b.play(pick < 0.5 ? 'ruffle' : 'look');
      else if (pick < 0.45) b.play('sing');
      else if (pick < 0.55) b.play('ruffle');
      else if (pick < 0.75) b.play('look');
      else {
        const at = groundNear(b, m.home.x, m.home.y, ROAM);
        if (at && Math.hypot(at.x - hero.x, at.z - hero.z) > SHY.running) {
          m.perch = null;
          b.flyTo(at);
        }
      }
      return;
    }
    if (aware) {
      m.wait = 0.6 + Math.random();
      b.play('look');
      return;
    }
    if (m.hops > 0) {
      m.hops--;
      m.wait = 0.04 + Math.random() * 0.18;
      const out = Math.hypot(b.body.x - m.home.x, b.body.z - m.home.y);
      if (out > ROAM) b.heading = Math.atan2(m.home.x - b.body.x, m.home.y - b.body.z);
      for (let i = 0; i < 5 && blocked(level, b.body.x + Math.sin(b.heading) * 0.35, b.body.z + Math.cos(b.heading) * 0.35, b.body.y, b.body); i++) b.heading += 1.1;
      b.hopOn(0.13 + Math.random() * 0.08);
      return;
    }
    m.wait = 0.25 + Math.random() * 1.1;
    if (wet || pick < 0.07) upTo(m, hero, false);
    else if (pick < 0.5) b.play('peck');
    else if (pick < 0.6) b.play('look');
    else if (pick < 0.64) b.play('ruffle');
    else {
      b.heading = b.yaw + (Math.random() - 0.5) * 2.4;
      m.hops = 1 + Math.floor(Math.random() * 5);
    }
  };

  return {
    list,
    inSight,
    needsOf: (one) => minds.find((m) => (m.bird as unknown) === one)?.needs ?? null,
    update: (dt, hero) => {
      if (dt <= 0) return;
      for (const m of minds) {
        const b = m.bird;
        b.object.visible = Math.hypot(b.body.x - hero.x, b.body.z - hero.z) < 45;
        if (!b.object.visible && b.act !== 'fly') continue;
        think(m, dt, hero);
        b.update(dt, level);
      }
      // (Only those on the ground part the grass.)
      placesOf(list.filter((b) => b.air < 0.2), hero, inSight);
    },
    find: (x, z, facing, reach) => {
      const one = list.filter((b) => b.air < 1.8).find((b) => {
        const [dx, dz] = [b.body.x - x, b.body.z - z];
        const far = Math.hypot(dx, dz);
        return far < reach && (dx * facing.x + dz * facing.y) / Math.max(far, 0.01) > 0.7;
      });
      return one ?? null;
    },
    strike: (b, direction) => {
      b.struck(direction.x, direction.y);
      const m = minds.find((one) => one.bird === b)!;
      m.alarm = 0.25;
    },
  };
}
