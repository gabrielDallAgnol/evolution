import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createGlbLoader, setFillLight } from '../../engine3d/glbLoader';
import { attachInkOutline, createToonMaterial } from '../../engine3d/toonMaterial';
import { fetchAsset } from '../assets';
import { giveWay, meet, placesOf, roomAt, strideBy, turnTo, type Contact, type Herd } from './herd';
import { blocked, moveBody, type Body, type Level } from '../world/level';
import { follow, MouthTo, Needs, slopeUnder, type Wants } from './needs';
import { Walker, type Gait } from './walker';
import { hitHero, showAnger, Temper, TEMPERS } from '../combat/animalCombat';

/**
 * The boar, moved by code on its skeleton (tools/blender/build_boar.py). Its legs are walker.ts's.
 *
 * It is heavy: it takes time to get going and more to stop, and it turns wide at speed.
 *
 * `createBoars` is the mind. It digs about and sleeps, and it will not have anyone near: it looks up,
 * then snorts and scrapes the ground (SNORT!), and whoever stays is charged. A charge that meets the hero
 * throws him to the ground; one he rolls out of runs on past. Close up it swings its tusks (`gore`), which
 * staggers him. Struck, it is angry (GRRR!) for a while: it trots after him and charges again and again, then
 * gives up and goes home. See docs/animal-combat.md.
 */

export type BoarAct = 'idle' | 'root' | 'look' | 'walk' | 'trot' | 'snort' | 'charge' | 'gore' | 'hurt' | 'sleep' | 'wake' | 'drink' | 'eat';
export const BOAR_ACTS: BoarAct[] = ['idle', 'root', 'look', 'walk', 'trot', 'snort', 'charge', 'gore', 'hurt', 'sleep', 'wake', 'drink', 'eat'];

type Key = 'blink' | 'wide' | 'happy' | 'angry' | 'look_side' | 'look_up';
const FACES = {
  calm: { angry: 0.65 },
  alert: { angry: 0.4 },
  angry: { angry: 1 },
  hurt: { blink: 1 },
  asleep: { blink: 1 },
} satisfies Record<string, Partial<Record<Key, number>>>;
export type BoarFace = keyof typeof FACES;
export const BOAR_FACES = Object.keys(FACES) as BoarFace[];

const SECONDS: Record<BoarAct, number> = { idle: Infinity, root: 4, look: 2.8, walk: 2.6, trot: 2.4, snort: 1.9, charge: Infinity, gore: 0.95, hurt: 0.7, sleep: Infinity, wake: 1.6, drink: 7, eat: 2.8 };

/** Metres a second, and how hard it can gather speed and stop. */
const SPEED = { walk: 1, trot: 2.4, charge: 5 };
const PUSH = { walk: 2.6, trot: 5, charge: 8.5 };
/** Stopping from a charge; and with a man in front of it, whom it has met or is about to hook. */
const BRAKE = { charge: 9, met: 16 };
/** How fast it comes round, in radians a second: standing, and at full charge. */
const TURN = { still: 1.7, charge: 1.1 };
/** A charge: lowering its head and scraping first, and then for this long unless it is stopped. */
const CHARGE = { ready: 0.75, run: 1.5 };

const GAITS = {
  walk: { cycle: 0.8, duty: 0.62, order: [0, 0.25, 0.5, 0.75], lift: 0.07 },
  trot: { cycle: 0.46, duty: 0.46, order: [0, 0.5, 0.5, 0], lift: 0.09 },
  charge: { cycle: 0.35, duty: 0.3, order: [0, 0.46, 0.13, 0.59], lift: 0.12 },
} satisfies Record<string, Gait>;

/** The swing of the tusks: a step into him between these moments of it, this fast and gathered this hard. */
const LUNGE = { from: 0.2, to: 0.42, speed: 2.2, push: 20 };
/** How long its head is thrown back by the man it has run into, in seconds. */
const RECOIL = 0.35;
/** How fast the trunk goes down to where the hooves can reach, and comes up again when they lift, a second. */
const SINK = { down: 60, up: 10, most: 0.2 };

/** Where the hooves stand, as built: the ends of the last bones in build_boar.py, at the model's size. */
const UNIT = 0.92 / 1.36;
const HOOVES = { front: new THREE.Vector3(0.18 * UNIT, 0.006, 0.45 * UNIT), hind: new THREE.Vector3(0.18 * UNIT, 0.006, -0.455 * UNIT) };

const MOUTH = new THREE.Vector3(0, 0.57 * UNIT, 1.25 * UNIT);

interface Pose {
  rise: number;
  pitch: number;
  roll: number;
  chest: number;
  chestYaw: number;
  neck: number;
  head: number;
  headYaw: number;
  headRoll: number;
  /** Ears laid back (above 0) or pricked. */
  ears: number;
  /** Tail: hanging at 0, straight out behind at 1, stood up at 1.8; and how hard it lashes. */
  tail: number;
  lash: number;
  /** Mane: 0 as it lies, 1 stood on end. */
  bristle: number;
  lying: number;
}
const REST: Pose = { rise: 0, pitch: 0, roll: 0, chest: 0, chestYaw: 0, neck: 0, head: 0, headYaw: 0, headRoll: 0, ears: 0, tail: 0, lash: 0.25, bristle: 0, lying: 0 };

const { clamp, smoothstep, lerp } = THREE.MathUtils;
const over = (t: number, a: number, b: number) => smoothstep(t, a, b);
const during = (t: number, a: number, b: number, c: number, d: number) => over(t, a, b) * (1 - over(t, c, d));

export interface BoarEvents {
  step?: (boar: Boar, weight: number) => void;
  snort?: (boar: Boar) => void;
  /** Pulling up hard: hooves dug in. */
  skid?: (boar: Boar) => void;
  lap?: (boar: Boar, at: THREE.Vector3) => void;
  bite?: (boar: Boar) => void;
}

let model: Promise<THREE.Group | null> | null = null;
const loadModel = () =>
  (model ??= (async () => {
    const file = await fetchAsset('creatures/boar.glb');
    return file ? (await createGlbLoader().parseAsync(file, '')).scene : null;
  })());

export class Boar {
  readonly object = new THREE.Group();
  readonly body: Body;
  yaw = 0;
  heading = 0;
  act: BoarAct = 'idle';
  time = 0;
  gaze: THREE.Vector3 | null = null;
  mood: BoarFace = 'calm';
  forcedFace: BoarFace | null = null;
  air = 0;
  /**
   * The hero's gift (docs/size-gift.md): how many times its made size he has made it. 1 unless he has, and then
   * nothing here differs. Set by `resize` alone. Big, its own time runs slower (by the square root, as a longer
   * pendulum swings) and a blow moves it less; small, it is quick and is sent flying.
   */
  get sized(): number {
    return this.grown;
  }
  private grown = 1;
  /** Its size now: as it was made, times what the gift has made it. Its steps go by this every frame. */
  get scale(): number {
    return this.made * this.grown;
  }
  /** The gift makes it `k` times its made size: its steps, its body, and how it is drawn (the scale of `object`, which nothing here writes) follow. */
  resize(k: number): void {
    if (!(k > 0) || !Number.isFinite(k)) return; // (never a size that is no size)
    this.grown = k;
    this.object.scale.setScalar(k);
    this.body.radius = 0.36 * this.scale;
    this.body.height = 0.85 * this.scale;
  }
  nextBlink = 1 + Math.random() * 3;
  /** Speed over the ground. */
  pace = 0;
  /** In a charge: stop now. */
  halt = false;
  /** The height its mouth goes to when it drinks or eats; null for the ground. */
  meal: number | null = null;
  private readonly mouthTo = new MouthTo();
  private lapped = 0;

  private readonly walker: Walker;
  private readonly eyes: THREE.Mesh;
  private readonly mane: THREE.Mesh;
  private readonly weights = new Map<Key, number>();
  private readonly pose: Pose = { ...REST };
  private readonly ears = { l: { at: 0, speed: 0 }, r: { at: 0, speed: 0 } };
  private readonly tail = { at: 0, speed: 0 };
  private readonly lifted = { at: 0, speed: 0 };
  private readonly hair = { up: { at: 0, speed: 0 }, side: { at: 0, speed: 0 } };
  private wasTurning = 0;
  private glance = { side: 0, up: 0, next: 1 };
  private twitch = { side: 'l' as 'l' | 'r', next: 1.5 };
  private clock = Math.random() * 10;
  private blink = 0;
  private turning = 0;
  private beat = 0;
  private gait: Gait = GAITS.walk;
  private snorted = 0;
  private skidded = false;
  private push = new THREE.Vector2();
  /** How far the trunk is let down now, for the hooves that are down to reach. */
  private sunk = 0;
  private readonly hang = new THREE.Vector3();
  /** The blow it is flinching from: how much of it came at its face, and how much carries it to its left. */
  private blow = { front: 0, side: 0 };
  /** This charge has met him; and seconds left of its head thrown back by it. */
  private met = false;
  private recoil = 0;

  private constructor(source: THREE.Group, private readonly made: number, private readonly events: BoarEvents) {
    const scale = made;
    const root = clone(source);
    root.scale.setScalar(scale);
    const meshes: THREE.SkinnedMesh[] = [];
    root.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
    });
    const part = (name: string) => meshes.find((m) => m.name === name)!;
    // Lit and inked to be found at a glance, as the others are (docs/slime-model.md).
    const skin = part('boar_body');
    skin.material = createToonMaterial({ map: (skin.material as THREE.MeshStandardMaterial).map ?? undefined, rimColor: 0xffd9b8, rimStrength: 0.2 });
    skin.castShadow = true;
    skin.receiveShadow = false;
    setFillLight(skin, 0.14);
    attachInkOutline(skin, 0.0095, 0x1b1412, 0.015);
    this.eyes = part('boar_eyes');
    const paint = createToonMaterial({ rimStrength: 0 });
    paint.vertexColors = true;
    this.eyes.material = paint;
    setFillLight(this.eyes, 0.16);
    this.mane = part('boar_mane');
    const hair = createToonMaterial({ rimColor: 0xffd9b8, rimStrength: 0.12 });
    hair.vertexColors = true;
    this.mane.material = hair;
    this.mane.castShadow = true;
    setFillLight(this.mane, 0.2);
    // (Its ink has to move as the hair does.)
    const line = attachInkOutline(this.mane, 0.006, 0x120c0a, 0.01);
    line.geometry.morphAttributes = this.mane.geometry.morphAttributes;
    line.geometry.morphTargetsRelative = this.mane.geometry.morphTargetsRelative;
    line.morphTargetInfluences = this.mane.morphTargetInfluences;
    line.morphTargetDictionary = this.mane.morphTargetDictionary;
    line.frustumCulled = false;
    for (const m of meshes) m.frustumCulled = false;
    this.walker = new Walker(root, HOOVES, () => this.events.step?.(this, clamp(this.pace / SPEED.charge, 0.15, 1)));
    this.object.name = 'Boar';
    this.object.add(root);
    this.body = { x: 0, y: 0, z: 0, vx: 0, vz: 0, radius: 0.36 * scale, height: 0.85 * scale };
    this.placeAt(0, 0);
  }

  static async make(scale = 1, events: BoarEvents = {}): Promise<Boar | null> {
    const source = await loadModel();
    return source ? new Boar(source, scale, events) : null;
  }

  placeAt(x: number, z: number, yaw = 0): void {
    Object.assign(this.body, { x, z, y: 0, vx: 0, vz: 0 });
    this.yaw = this.heading = yaw;
    this.pace = this.turning = this.recoil = 0;
    this.push.set(0, 0);
    this.walker.stand(this.body, yaw, this.scale);
    this.bones(Infinity); // (at once: there is nothing to ease from)
    this.place();
  }

  get busy(): boolean {
    return this.act !== 'idle';
  }

  play(act: BoarAct): void {
    this.act = act;
    this.time = 0;
    this.snorted = this.lapped = 0;
    this.halt = this.skidded = this.met = false;
  }

  struck(x: number, z: number, strength = 1): void {
    this.play('hurt');
    this.push.set(x, z).multiplyScalar((1.1 * strength) / this.sized); // (there is a lot of it to move; less of it, made small)
    this.pace *= 0.3;
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    this.blow.front = -(x * sin + z * cos) * strength;
    this.blow.side = (x * cos - z * sin) * strength;
  }

  /** Its charge has met him: most of its way goes into him, and it digs in. It is heavy, so nothing throws it back. */
  runInto(): void {
    this.pace *= 0.3;
    this.halt = this.met = true;
    this.recoil = RECOIL;
  }

  nudge(): void {}

  update(dt: number, level: Level): void {
    if (dt <= 0) return; // (two frames drawn in the same instant: nothing has happened)
    dt /= Math.sqrt(this.sized); // (its own time: slower big, quicker small)
    this.time += dt;
    this.clock += dt;
    if (this.time >= SECONDS[this.act]) this.play('idle');
    const t = this.time;
    const p: Pose = { ...REST };
    let face: BoarFace = this.mood;
    let quick = 11;
    let want = 0;
    let push = PUSH.walk;
    let scraping = 0;

    // ----- At rest: breathing from the flanks -----
    p.rise = 0.004 * Math.sin(this.clock * 2.2);
    p.chest = 0.01 * Math.sin(this.clock * 2.2 + 0.7);
    const [side, up] = this.gazeAt();
    p.headYaw = side;
    p.neck = -0.3 * up;
    p.head = -0.3 * up + 0.012 * Math.sin(this.clock * 1.3);

    if (this.act === 'root') {
      // Snout in the ground, shoving and turning it over.
      const down = during(t, 0, 0.7, 3.4, 4);
      const shove = Math.max(0, Math.sin(t * 4.6));
      p.rise -= 0.045 * down;
      p.pitch = 0.13 * down;
      p.chest += 0.16 * down;
      p.neck = lerp(p.neck, 0.48 - 0.1 * shove, down);
      p.head = lerp(p.head, 0.2 - 0.22 * shove, down);
      p.headYaw = lerp(p.headYaw, 0.3 * Math.sin(t * 2.1), down);
      p.headRoll = 0.12 * Math.sin(t * 4.6) * down;
      p.tail = 0.25 * down;
      p.lash = 1.1;
    } else if (this.act === 'drink' || this.act === 'eat') {
      const drinking = this.act === 'drink';
      const at = during(t, 0, 0.7, drinking ? 6.2 : 1.3, drinking ? 6.9 : 1.9);
      const high = this.mouth();
      const want = this.meal ?? this.body.y + 0.03;
      const k = this.mouthTo.aim(dt, high.y, at > 0.1 ? want : null);
      const lapping = drinking && Math.abs(high.y - want) < 0.05;
      p.rise -= 0.06 * Math.max(0, k);
      p.pitch = 0.17 * Math.max(0, k);
      p.chest += 0.2 * k;
      p.neck = lerp(p.neck, 0.62 * k, Math.min(1, at * 3));
      p.head = lerp(p.head, 0.16 * k, Math.min(1, at * 3));
      p.headYaw *= 1 - at;
      p.tail = 0.3;
      p.lash = 0.7;
      p.ears = 0.25 * at;
      if (lapping) p.head += 0.035 * Math.sin(t * 15);
      if (!drinking && t > 1.35) p.head += 0.07 * Math.sin(t * 17);
      if (lapping && t - this.lapped > 0.5) {
        this.lapped = t;
        this.events.lap?.(this, high);
      }
      if (!drinking && !this.lapped && t > 1) {
        this.lapped = t;
        this.events.bite?.(this);
      }
    } else if (this.act === 'look') {
      face = 'alert';
      const lift = during(t, 0, 0.25, 2.4, 2.8);
      p.neck = -0.2 * lift;
      p.head = -0.08 * lift;
      p.headYaw = this.gaze ? side : 0.7 * (during(t, 0.3, 0.6, 1.2, 1.5) - during(t, 1.3, 1.65, 2.2, 2.6));
      p.ears = -0.5 * lift;
      p.tail = 0.5 * lift;
      p.bristle = 0.35 * lift;
    } else if (this.act === 'walk' || this.act === 'trot') {
      want = t < SECONDS[this.act] - 0.45 ? SPEED[this.act] : 0;
      push = PUSH[this.act];
      p.tail = this.act === 'trot' ? 0.9 : 0.25;
      p.lash = 0.6;
    } else if (this.act === 'snort') {
      face = 'angry';
      const low = during(t, 0, 0.3, 1.5, 1.9);
      const toss = during(t, 0.12, 0.26, 0.3, 0.5) + during(t, 1.1, 1.24, 1.28, 1.45);
      p.neck = 0.26 * low - 0.42 * toss;
      p.head = 0.16 * low - 0.3 * toss;
      p.headRoll = 0.1 * Math.sin(t * 9) * low;
      p.pitch = 0.04 * low;
      p.ears = 0.75 * low;
      p.tail = 1.45 * low;
      p.lash = 0.9;
      p.bristle = low;
      if (t > 0.45 && t < 1.15) scraping = (t - 0.45) / 0.35;
      for (const [i, at] of [0.16, 1.14].entries()) {
        if (t > at && this.snorted <= i) {
          this.snorted = i + 1;
          this.events.snort?.(this);
        }
      }
    } else if (this.act === 'charge') {
      face = 'angry';
      const ready = over(t, 0, 0.3);
      p.neck = 0.3 * ready;
      p.head = 0.2 * ready;
      p.ears = 1.0 * ready;
      p.tail = 1.7 * ready; // (a boar that means it runs with its tail up)
      p.lash = 0.5;
      p.bristle = ready;
      p.pitch = 0.05 * ready;
      if (t < CHARGE.ready) {
        p.rise -= 0.03 * ready;
        if (t > 0.2 && t < 0.6) scraping = (t - 0.2) / 0.4;
        if (!this.snorted) {
          this.snorted = 1;
          this.events.snort?.(this);
        }
      } else if (!this.halt && t < CHARGE.ready + CHARGE.run) {
        want = SPEED.charge;
        push = PUSH.charge;
      } else {
        // Sat back on its hocks, with the front legs out to stop it.
        const brake = clamp(this.pace / 3, 0, 1);
        p.pitch = -0.1 * brake;
        p.neck = lerp(0.05, 0.12, brake);
        p.head = lerp(0, -0.12, brake);
        if (!this.skidded && this.pace > 2) {
          this.skidded = true;
          this.events.skid?.(this);
        }
        if (this.pace < 0.05) this.play('idle');
      }
    } else if (this.act === 'gore') {
      // Down, and up to one side with everything behind it.
      face = 'angry';
      quick = 22;
      const down = during(t, 0, 0.26, 0.3, 0.4);
      const hook = during(t, 0.32, 0.46, 0.54, 0.95);
      p.neck = 0.42 * down - 0.46 * hook;
      p.head = 0.3 * down - 0.4 * hook;
      p.headYaw = -0.25 * down + 0.55 * hook;
      p.headRoll = 0.15 * down - 0.5 * hook;
      p.chest = 0.12 * down - 0.1 * hook;
      p.chestYaw = 0.12 * hook;
      p.rise -= 0.05 * down;
      p.ears = 0.9;
      p.tail = 1.3;
      p.bristle = 1;
      // A step into it: from where it stood, the tusks came up 0.6 m short of the man they threw.
      // (By how much of this moment it is pushing, so that it goes as far at any frame rate.)
      const pushing = this.halt ? 0 : clamp((Math.min(t, LUNGE.to) - Math.max(t - dt, LUNGE.from)) / dt, 0, 1);
      if (pushing > 0) {
        want = LUNGE.speed;
        push = LUNGE.push * pushing;
      }
    } else if (this.act === 'hurt') {
      face = 'hurt';
      // Quick at first, so that some of it is in the frames the blow is held in.
      quick = t < 0.1 ? 50 : 26;
      const hit = 1 - over(t, 0.2, 0.7);
      // The way it was hit: its head thrown up from in front and down from behind, or knocked round to the far side.
      const k = Math.min(1, t / 0.03) * Math.max(0, 1 - Math.max(0, t - 0.1) / 0.45) ** 2;
      const { front, side: aside } = this.blow;
      p.pitch = -0.11 * k * front;
      p.neck = -0.32 * k * front;
      p.head = -0.18 * k * front;
      p.headYaw = 0.5 * k * aside;
      p.chestYaw = 0.2 * k * aside;
      p.rise -= 0.04 * hit;
      p.roll = 0.05 * Math.sin(t * 26) * Math.exp(-5 * t) - 0.16 * k * aside;
      p.ears = 0.9 * hit;
      p.tail = -0.35 * hit;
      p.bristle = 0.6 * hit;
    } else if (this.act === 'sleep') {
      face = 'asleep';
      quick = 2.6;
      p.lying = 1;
      p.rise = -0.255 + 0.008 * Math.sin(this.clock * 1.2);
      p.neck = 0.34;
      p.head = 0.06;
      p.headYaw = 0;
      p.ears = 0.45;
      p.lash = 0.06;
    } else if (this.act === 'wake') {
      // The front up first, then the back, and a shake.
      face = t < 0.3 ? 'asleep' : 'calm';
      quick = 5;
      const shake = during(t, 0.95, 1.05, 1.3, 1.55);
      p.roll = 0.05 * Math.sin(t * 34) * shake;
      p.headRoll = 0.3 * Math.sin(t * 34 + 0.6) * shake;
      p.lash = 0.3 + 3 * shake;
      p.bristle = 0.7 * shake;
      p.pitch = -0.1 * during(t, 0, 0.25, 0.4, 0.8);
    }

    if (this.recoil > 0) {
      // Its head stopped by what it ran into, and the rest of it coming up behind. (It may have come to a stand by now.)
      const back = Math.sin(Math.PI * Math.sqrt(1 - this.recoil / RECOIL));
      p.pitch -= 0.12 * back;
      p.neck -= 0.3 * back;
      p.rise -= 0.03 * back;
      quick = 30;
      this.recoil = Math.max(0, this.recoil - dt);
    }

    // ----- Speed: gathered and lost, never had at once -----
    const brake = this.act === 'gore' || this.met ? BRAKE.met : this.act === 'charge' ? BRAKE.charge : 4.5;
    this.pace = this.pace < want ? Math.min(want, this.pace + push * dt) : Math.max(want, this.pace - brake * dt);
    const fast = clamp(this.pace / SPEED.charge, 0, 1);
    const still = this.act === 'sleep' || this.act === 'wake' || scraping > 0 || (this.act === 'gore' && this.time > 0.3) || this.act === 'hurt';
    const most = still ? 0 : lerp(TURN.still, TURN.charge, fast);
    const turn = clamp(turnTo(this.yaw, this.heading) * 5, -most, most);
    this.turning += clamp(turn - this.turning, -9 * dt, 9 * dt);
    if (Math.abs(this.turning) < 0.02 && turn === 0) this.turning = 0;
    this.yaw += this.turning * dt;
    this.travel(dt, level);

    // ----- The legs -----
    // (The step into a swing of the tusks is one stride of a trot, two feet at a time, from the first: begun as a walk, a
    // front hoof was left half a metre behind, and the body went down 19 cm to it.)
    const gait = this.pace > 3.2 ? GAITS.charge : this.pace > 1.55 || this.act === 'gore' ? GAITS.trot : GAITS.walk;
    if (gait !== this.gait) this.gait = gait;
    const scraper = this.walker.legs[3];
    if (scraping > 0) {
      // Forward in the air, and back hard along the ground.
      const u = scraping % 1;
      scraper.held = new THREE.Vector3(0, 0.055 * Math.max(0, Math.sin(Math.PI * Math.min(1, u * 2))), u < 0.5 ? lerp(-0.12, 0.13, over(u, 0, 0.5)) : lerp(0.13, -0.12, over(u, 0.5, 0.85)));
    } else scraper.held = null;
    this.walker.step(dt, this.gait, this.body, this.yaw, this.scale, this.pace * this.sized * strideBy(this.sized), this.turning);

    // ----- What going does to the body -----
    this.beat = (this.beat + dt / this.gait.cycle) % 1;
    const wave = Math.sin(Math.PI * 2 * this.beat);
    if (this.gait === GAITS.charge) {
      p.pitch += 0.075 * wave * fast;
      p.chest -= 0.11 * Math.sin(Math.PI * 2 * this.beat + 0.9) * fast;
      p.neck -= 0.06 * wave * fast;
      p.rise -= 0.035;
      quick = 24;
    } else if (this.pace > 0.1) {
      const some = clamp(this.pace, 0, 1);
      p.rise -= 0.012 * some + 0.009 * Math.cos(Math.PI * 4 * this.beat) * some;
      p.neck += 0.045 * Math.sin(Math.PI * 4 * this.beat) * some;
      p.roll += 0.016 * wave * some;
      p.chestYaw += 0.03 * wave * some;
    }
    p.chestYaw += clamp(this.turning * 0.13, -0.2, 0.2);
    p.headYaw += clamp(this.turning * 0.2, -0.3, 0.3);
    p.roll -= this.turning * 0.03 * fast;

    const k = 1 - Math.exp(-quick * dt);
    for (const key of Object.keys(p) as Array<keyof Pose>) this.pose[key] += (p[key] - this.pose[key]) * k;
    this.springs(dt);
    this.bones(dt);
    this.express(dt, this.forcedFace ?? face);
    this.place();
  }

  private travel(dt: number, level: Level): void {
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const spent = (1 - Math.exp(-6 * dt)) / (6 * dt);
    // (Its speeds are in metres whatever its made size; the gift's size shortens or lengthens them: herd.ts `strideBy`.)
    const gifted = this.sized * strideBy(this.sized);
    this.body.vx = sin * this.pace * gifted + this.push.x * spent;
    this.body.vz = cos * this.pace * gifted + this.push.y * spent;
    this.push.multiplyScalar(Math.exp(-6 * dt));
    if (Math.hypot(this.body.vx, this.body.vz) < 0.005) return;
    // Its snout is well ahead of the middle of it: that is what meets a trunk first.
    const ahead = 0.5 * this.scale;
    if (this.pace > 0.1 && blocked(level, this.body.x + sin * (ahead + this.pace * dt), this.body.z + cos * (ahead + this.pace * dt), 0, { ...this.body, radius: 0.26 * this.scale })) {
      this.pace = Math.max(0, this.pace - 30 * dt);
      this.halt = true;
      this.body.vx = sin * Math.min(this.pace, 0.2);
      this.body.vz = cos * Math.min(this.pace, 0.2);
    }
    moveBody(this.body, level, dt);
  }

  private gazeAt(): [side: number, up: number] {
    if (!this.gaze) return [0, 0];
    const [dx, dz] = [this.gaze.x - this.body.x, this.gaze.z - this.body.z];
    return [clamp(turnTo(this.yaw, Math.atan2(dx, dz)), -0.8, 0.8), clamp(Math.atan2(this.gaze.y - 0.6, Math.max(0.6, Math.hypot(dx, dz))), -0.4, 0.5)];
  }

  private springs(dt: number): void {
    this.twitch.next -= dt;
    if (this.twitch.next <= 0) {
      this.ears[this.twitch.side].speed += 13;
      this.tail.speed += (Math.random() < 0.5 ? -1 : 1) * 7;
      this.twitch = { side: Math.random() < 0.5 ? 'l' : 'r', next: 0.7 + Math.random() * 2.6 };
    }
    const going = clamp(this.pace / 2, 0, 1);
    const bounce = Math.sin(Math.PI * 4 * this.beat) * going;
    const swung = (this.turning - this.wasTurning) / Math.max(dt, 1e-4);
    this.wasTurning = this.turning;
    // The tail lashes in bouts: flicks at flies when nothing is the matter, hard when something is.
    const bout = 0.35 + 0.65 * Math.max(0, Math.sin(this.clock * 0.7) + 0.4);
    const lash = this.pose.lash * bout * (0.75 * Math.sin(this.clock * 5.2) + 0.25 * Math.sin(this.clock * 8.9 + 1));
    for (let left = dt; left > 1e-5; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      for (const [s, want, stiff, damp] of [
        [this.ears.l, this.pose.ears + 0.16 * bounce, 190, 11],
        [this.ears.r, this.pose.ears + 0.16 * bounce, 170, 10],
        [this.tail, lash - clamp(this.turning * 0.35, -0.5, 0.5), 90, 6],
        [this.lifted, this.pose.tail + 0.2 * bounce + 0.12 * clamp(this.pace / 2, 0, 1), 70, 7],
        [this.hair.up, this.pose.bristle + 0.3 * bounce * (0.4 + 0.6 * going), 150, 9],
        [this.hair.side, clamp(-swung * 0.06 - this.turning * 0.25 - this.pose.headYaw * 0.15 + this.pose.roll * 4, -0.9, 0.9), 90, 6],
      ] as const) {
        s.speed += ((want - s.at) * stiff - s.speed * damp) * h;
        s.at += s.speed * h;
      }
    }
    const morph = this.mane.morphTargetInfluences!;
    const names = this.mane.morphTargetDictionary!;
    morph[names.bristle] = Math.max(0, this.hair.up.at);
    morph[names.flat] = clamp(-this.hair.up.at * 1.5 + 0.35 * clamp(this.pace / 5, 0, 1) * (1 - clamp(this.hair.up.at, 0, 1)), 0, 1);
    morph[names.sway] = this.hair.side.at;
  }

  /** The hips and the chest as posed, let down this far. */
  private trunk(drop: number): void {
    const { walker: w, pose: p } = this;
    w.bend('hips', p.pitch, 0, p.roll, this.hang.set(0, p.rise - drop, 0));
    w.bend('chest', p.chest, p.chestYaw);
  }

  private bones(dt: number): void {
    const { walker: w, pose: p } = this;
    this.trunk(0);
    // The hooves that are down hold the body to where they can reach.
    let drop = 0;
    if (p.lying < 0.02) {
      for (let i = 0; i < 3; i++) {
        const more = w.short();
        if (more < 0.0004) break;
        drop = Math.min(SINK.most, drop + more);
        this.trunk(drop);
      }
    }
    // Down quickly, or a hoof would leave the ground, and up again slowly. With neither, the whole trunk jumped 9 to
    // 10 cm in one frame at every step, as the hoof that held it down lifted (docs/boar-model.md).
    // (No faster than 2 m/s: struck in the middle of a charge, the trunk dropped 5 cm in a frame.)
    this.sunk += clamp((drop - this.sunk) * (1 - Math.exp(-(drop > this.sunk ? SINK.down : SINK.up) * dt)), -2 * dt, 2 * dt);
    this.trunk(this.sunk);
    w.bend('neck', p.neck, p.headYaw * 0.4, p.headRoll * 0.3);
    w.bend('head', p.head, p.headYaw * 0.6, p.headRoll * 0.7);
    // (The end of it comes after the rest.)
    w.bend('tail', this.lifted.at * 0.95, 0, this.tail.at * 0.75);
    w.bend('tail_tip', this.lifted.at * 0.28 - this.lifted.speed * 0.05, 0, this.tail.at * 0.5 - this.tail.speed * 0.075);
    // Laid back, an ear folds down along the neck as it goes.
    for (const s of ['l', 'r'] as const) {
      const sign = s === 'l' ? -1 : 1;
      w.bend(`ear_${s}`, -this.ears[s].at * 0.9, -sign * this.ears[s].at * 0.35, sign * Math.max(0, this.ears[s].at) * 0.5);
    }
    w.settle(p.lying);
  }

  private express(dt: number, look: BoarFace): void {
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.blink = 0.16;
      this.nextBlink = 2 + Math.random() * 4;
    }
    this.blink = Math.max(0, this.blink - dt);
    const want: Partial<Record<Key, number>> = FACES[look];
    const morph = this.eyes.morphTargetInfluences!;
    const names = this.eyes.morphTargetDictionary!;
    const lid = this.blink > 0 ? Math.sin((Math.PI * this.blink) / 0.16) : 0;
    for (const key of Object.keys(names) as Key[]) {
      if (key === 'look_side' || key === 'look_up') continue;
      const now = this.weights.get(key) ?? 0;
      const next = now + ((want[key] ?? 0) - now) * (1 - Math.exp(-15 * dt));
      this.weights.set(key, next);
      morph[names[key]] = key === 'blink' ? Math.max(next, lid) : next * (1 - Math.max(lid, this.weights.get('blink') ?? 0));
    }
    // The eyes get there before the head does, and are never quite still.
    this.glance.next -= dt;
    if (this.glance.next <= 0) {
      const about = this.gaze ? 0.12 : 0.8;
      this.glance = { side: (Math.random() - 0.5) * about, up: (Math.random() - 0.6) * about * 0.6, next: 0.5 + Math.random() * 2.2 };
    }
    const [side, up] = this.gaze ? this.gazeAt() : [0, 0];
    const left = clamp((side - this.pose.headYaw) * 1.6 + this.glance.side, -1, 1);
    for (const [key, to] of [['look_side', left], ['look_up', clamp(up * 0.6 + this.glance.up, -0.7, 0.8)]] as const) {
      const now = this.weights.get(key) ?? 0;
      const next = now + (to - now) * (1 - Math.exp(-26 * dt));
      this.weights.set(key, next);
      morph[names[key]] = next;
    }
  }

  private place(): void {
    this.object.position.set(this.body.x, this.body.y, this.body.z);
    this.object.rotation.set(slopeUnder(this.body.x, this.body.z, this.yaw, 0.32), this.yaw, 0, 'YXZ');
  }

  /** Where its mouth is, as drawn. */
  mouth(): THREE.Vector3 {
    this.object.updateMatrixWorld(true);
    return this.walker.carried('head', MOUTH);
  }

  contacts(): Contact[] {
    this.object.updateMatrixWorld(true);
    return this.walker.legs.map((leg) => ({ name: leg.name, at: this.walker.hoofAt(leg), down: leg.down && this.pose.lying < 0.02 }));
  }

  measure() {
    const round = (n: number) => Math.round(n * 1000) / 1000;
    return { act: this.act, time: round(this.time), pace: round(this.pace), turning: round(this.turning), x: round(this.body.x), z: round(this.body.z), down: this.walker.legs.filter((l) => l.down).map((l) => l.name), rise: round(this.pose.rise) };
  }
}

// ---------------------------------------------------------------------------------------------
// Boars in the woods
// ---------------------------------------------------------------------------------------------

/** Where each lives, from the house: well out among the trees, past the first slimes. */
const HOMES = [{ x: 33, z: 1, scale: 1, asleep: false }];
/** It looks up at the hero from here, warns from here, and charges one who stays, or who comes this near. */
const SEES = 12;
const WARNS = 7.5;
const CLOSE = 4.2;
const PATIENCE = 2.4;
/** A bluff: it pulls up this far short. */
const ROAM = 6;
/** What its blows take of the hero's health (he has 100): a charge throws him down, the tusks stagger him. */
const HARM = { charge: 40, gore: 20 };
/** It turns its tusks on him from this near (from its middle to his): a step in the swing takes them the rest of the way. */
const TUSKS = 1.6;
/** It steps no nearer than this, so as not to stand in him. */
const ROOM = 1.25;
/** They have met him when the snout, as drawn, is within this of the middle of him. */
const TOUCH = 0.5;
/** Nearer than this there is no room to run at him. */
const RUN_UP = 2.2;
/** Seconds it stands over a man it has thrown, and lets him get up, before it goes for him again. */
const GLOATS = 3.3;
/** When in the gore the tusks come up through where he is. */
const HOOK = 0.4;
/** An angry boar comes after him from this far, and gives up past it. */
const CHASES = 24;

interface Mind {
  boar: Boar;
  home: THREE.Vector2;
  wait: number;
  aware: boolean;
  /** Seconds the hero has stayed since it warned them. */
  put: number;
  warned: boolean;
  /** Seconds before it will charge again. */
  spent: number;
  goal: THREE.Vector2 | null;
  needs: Needs | null;
  temper: Temper;
  /** This charge or this swing of the tusks has met him already (or missed him): one blow each. */
  dealt: boolean;
  /** Seconds left of standing over the man it threw. */
  gloat: number;
  /** Seconds left of going round something that stands between it and him. */
  round: number;
}

/** Over its head, for a word. */
const aboveOf = (b: Boar) => ({ x: b.body.x, y: b.body.y + 1.15 * b.scale, z: b.body.z });

type Target = { x: number; y: number; z: number; radius: number };

/** Its snout, ahead of the middle of it, is within this of him. */
function meets(b: Boar, hero: Target, within: number): boolean {
  const ahead = 0.45 * b.scale;
  return Math.hypot(b.body.x + Math.sin(b.yaw) * ahead - hero.x, b.body.z + Math.cos(b.yaw) * ahead - hero.z) < within;
}

/** A blow at him, the way it is going. */
function blow(b: Boar, hero: Target, harm: number, throws: boolean) {
  const [dx, dz] = [hero.x - b.body.x, hero.z - b.body.z];
  const far = Math.hypot(dx, dz) || 1;
  // (A charge throws him the way it runs; the tusks, away from it.)
  const [wx, wz] = throws ? [Math.sin(b.yaw), Math.cos(b.yaw)] : [dx / far, dz / far];
  // (The gift: its blow goes by its size, and one made small, the size of a rabbit, throws nobody down.)
  return hitHero({ from: 'boar', x: hero.x, y: hero.y + 1, z: hero.z, dx: wx, dz: wz, harm: harm * b.sized, throws: throws && b.sized > 0.6 });
}

export function createBoars(level: Level, middle: { x: number; z: number }, events: BoarEvents, wants?: Wants): Herd<Boar> {
  const minds: Mind[] = [];
  const list: Boar[] = [];
  const inSight: Herd['inSight'] = [];
  void (async () => {
    for (const home of HOMES) {
      const boar = await Boar.make(home.scale, events);
      if (!boar) return;
      const at = roomAt(level, middle.x + home.x, middle.z + home.z, { ...boar.body, radius: 0.8 });
      boar.placeAt(at.x, at.z, Math.random() * 6.3);
      if (home.asleep) boar.play('sleep');
      level.group.add(boar.object);
      list.push(boar);
      minds.push({ boar, home: new THREE.Vector2(at.x, at.z), wait: 1.5, aware: false, put: 0, warned: false, spent: 0, goal: null, needs: wants ? new Needs(wants, { reach: 0.7 * home.scale, stoops: 0.49 * home.scale, radius: 0.4, low: 0.15, high: 0.75 }) : null, temper: new Temper(TEMPERS.boar), dealt: false, gloat: 0, round: 0 });
    }
  })();

  const clear = (b: Boar, yaw: number, far: number) => {
    for (let d = 0.6; d <= far; d += 0.4) if (blocked(level, b.body.x + Math.sin(yaw) * d, b.body.z + Math.cos(yaw) * d, 0, b.body)) return false;
    return true;
  };

  const think = (m: Mind, dt: number, hero: Target & { vx: number; vz: number }) => {
    const b = m.boar;
    const [dx, dz] = [hero.x - b.body.x, hero.z - b.body.z];
    const distance = Math.hypot(dx, dz);
    const toward = Math.atan2(dx, dz);
    m.wait -= dt;
    m.spent = Math.max(0, m.spent - dt);
    m.gloat = Math.max(0, m.gloat - dt);
    m.needs?.tick(dt, b.body);
    if (b.act === 'sleep') {
      if (distance < 5) b.play('wake');
      return;
    }
    m.temper.tick(dt, distance);
    m.round = Math.max(0, m.round - dt);
    const angry = m.temper.angry;
    if (b.act === 'charge') {
      // It can bend its way a little, and runs through him: it pulls up only once it is past, or has met him.
      if (!b.halt && b.pace > 1) {
        const off = Math.abs(turnTo(b.yaw, toward));
        if (off < 0.8 && !m.dealt) b.heading = toward;
        if (!m.dealt && b.pace > 2.2 && meets(b, hero, b.body.radius + hero.radius + 0.25)) {
          m.dealt = true;
          const landed = blow(b, hero, HARM.charge, true);
          if (landed === 'hit') {
            b.runInto();
            m.temper.landed();
            m.gloat = GLOATS;
            m.wait = 0.4;
          }
        }
        if (off > 1.4 && distance > 1.2) b.halt = true; // (gone past him)
      }
      return;
    }
    if (b.act === 'gore') {
      if (distance < ROOM) b.halt = true; // (near enough)
      // It keeps turning onto him while it draws its head back, and not once the swing has begun: a man standing still a
      // little to one side of its nose was missed at most distances.
      if (b.time < 0.3) b.heading = toward;
      if (!m.dealt && b.time >= HOOK) {
        m.dealt = true;
        // Judged by the snout as it is drawn, so that a blow is always one he saw.
        const snout = b.mouth();
        if (Math.hypot(snout.x - hero.x, snout.z - hero.z) < TOUCH && blow(b, hero, HARM.gore, false) === 'hit') m.temper.landed();
      }
      return;
    }
    if (b.act === 'hurt' || b.act === 'wake' || b.act === 'snort') {
      if (b.act === 'snort') b.heading = toward;
      return;
    }
    // Angry and he is off: after him at a trot, until he is in reach of a charge (or too far to bother with).
    if (angry && distance >= WARNS && distance < CHASES) {
      m.needs?.cancel();
      m.goal = null;
      m.aware = m.warned = true;
      b.mood = 'angry';
      b.gaze = new THREE.Vector3(hero.x, hero.y + 1.3, hero.z);
      b.heading = toward;
      if (b.act !== 'trot' && Math.abs(turnTo(b.yaw, toward)) < 0.6) b.play('trot');
      else if (b.act === 'trot') b.time = Math.min(b.time, 1);
      return;
    }
    if (!angry && m.warned === false && b.act === 'idle' && m.home.distanceTo(new THREE.Vector2(b.body.x, b.body.z)) > ROAM + 4 && !m.goal) {
      // It went far after him: home again.
      m.goal = m.home.clone();
    }
    const near = distance < WARNS;
    b.gaze = distance < SEES && b.act !== 'root' ? new THREE.Vector3(hero.x, hero.y + 1.3, hero.z) : null;
    b.mood = m.warned || angry ? 'angry' : 'calm';
    if (distance > SEES + 2) m.aware = m.warned = false;
    if (!m.aware && distance < SEES && (Math.cos(turnTo(b.yaw, toward)) > -0.3 || near)) {
      m.aware = true;
      m.goal = null;
      b.play('look');
      return;
    }
    if (near && m.round > 0) {
      // Round the trunk that stood between, at a trot, before it looks for a clear run at him again.
      if (b.act !== 'trot') b.play('trot');
      if (b.halt) m.round = 0;
      return;
    }
    if (near) {
      m.needs?.cancel();
      m.goal = null;
      b.heading = toward;
      const facing = Math.abs(turnTo(b.yaw, toward)) < 0.35;
      const ready = m.gloat <= 0 && m.spent <= (angry ? 3 : 4);
      // Too near to run at and too far for the tusks, which is where the man it threw gets up: it walks up to him.
      const closing = m.warned && ready && facing && distance >= TUSKS && distance <= RUN_UP && (angry || m.put > PATIENCE) && clear(b, toward, distance - 0.6);
      if ((b.act === 'walk' && !closing) || b.act === 'trot' || b.act === 'root') b.play('idle');
      if (!m.warned) {
        if (facing) {
          m.warned = true;
          m.put = 0;
          b.play('snort');
          showAnger(aboveOf(b), 'SNORT!');
        }
        return;
      }
      m.put += dt;
      if (m.gloat > 0) {
        // He is down: it stands and snorts over him, and does not go for a man on the ground.
        if (facing && !b.busy && m.wait <= 0) {
          b.play('snort');
          m.wait = 3.4;
        }
        return;
      }
      if (facing && !b.busy && distance < TUSKS && ready) {
        // Too close to run at: the tusks.
        b.play('gore');
        m.dealt = false;
        m.spent = Math.max(m.spent, angry ? 4.5 : 5.5);
      } else if (closing) {
        if (!b.busy) b.play('walk');
      } else if (facing && m.spent <= 0 && (m.put > PATIENCE || distance < CLOSE || angry) && distance > RUN_UP && !b.busy && clear(b, toward, distance - 1.2)) {
        b.play('charge');
        m.dealt = false;
        m.spent = angry ? 3 + Math.random() * 1.5 : 5 + Math.random() * 3;
        m.put = 0;
      } else if (facing && m.spent <= 0 && (m.put > PATIENCE || angry) && distance >= TUSKS && !b.busy && !clear(b, toward, distance - 0.6)) {
        // Something stands between them: it goes round it, to whichever side is open.
        const side = [0.9, -0.9, 1.4, -1.4].find((turn) => clear(b, toward + turn, 2.2));
        if (side !== undefined) {
          b.heading = toward + side;
          m.round = 1.4;
        }
      } else if (!b.busy && m.put > 1.6 && m.spent > 0 && m.wait <= 0) {
        b.play('snort');
        m.wait = 3.4;
      }
      return;
    }
    if (m.warned && !angry && distance > WARNS + 1.5) m.warned = false;
    if (b.act === 'drink' || b.act === 'eat') {
      b.gaze = null;
      if (b.time + dt >= SECONDS[b.act]) m.needs?.over();
      return;
    }
    const errand = !b.busy || b.act === 'walk' ? m.needs?.think(b.body, hero, SEES) : null;
    if (errand) {
      m.goal = null;
      const to = follow(errand, b.body);
      const off = Math.abs(turnTo(b.yaw, Math.atan2(to.x - b.body.x, to.z - b.body.z)));
      if (to.last && (to.left < 0.1 || (to.left < 0.3 && off > 1.2))) {
        b.heading = errand.face;
        if (b.act === 'walk') b.play('idle');
        if (b.pace > 0.03 || Math.abs(turnTo(b.yaw, b.heading)) > 0.06) return;
        b.meal = errand.target.y;
        b.play(errand.kind);
        return;
      }
      b.heading = Math.atan2(to.x - b.body.x, to.z - b.body.z);
      if (b.halt) {
        // Something is in the way after all.
        b.halt = false;
        m.needs!.cancel();
      } else if (b.act !== 'walk' && off < 0.5) b.play('walk');
      // (On without stopping, and slower over the last of it, so that it comes to rest there.)
      else if (b.act === 'walk') b.time = !to.last || to.left > 0.2 ? Math.min(b.time, 1) : SECONDS.walk - 0.45;
      return;
    }
    if (b.busy && !(b.act === 'walk' && m.goal)) return;

    if (m.goal) {
      const left = Math.hypot(m.goal.x - b.body.x, m.goal.y - b.body.z);
      if (left < 0.8 || b.halt) {
        m.goal = null;
        m.wait = 0.6 + Math.random() * 1.4;
        b.halt = false;
        return;
      }
      b.heading = Math.atan2(m.goal.x - b.body.x, m.goal.y - b.body.z);
      if (!clear(b, b.heading, Math.min(left, 1.4))) m.goal = null;
      else if (b.act !== 'walk' && Math.abs(turnTo(b.yaw, b.heading)) < 0.7) b.play('walk');
      else if (b.act === 'walk' && left > 1.8) b.time = Math.min(b.time, 1); // (on without stopping)
    } else if (m.wait <= 0 && b.act === 'idle') {
      const pick = Math.random();
      m.wait = 1 + Math.random() * 2;
      if (pick < 0.45) b.play('root');
      else if (pick < 0.55) b.play('look');
      else {
        const [turn, out] = [Math.random() * Math.PI * 2, ROAM * Math.sqrt(Math.random())];
        const goal = new THREE.Vector2(m.home.x + Math.cos(turn) * out, m.home.y + Math.sin(turn) * out);
        const yaw = Math.atan2(goal.x - b.body.x, goal.y - b.body.z);
        if (!blocked(level, goal.x, goal.y, 0, b.body) && clear(b, yaw, Math.hypot(goal.x - b.body.x, goal.y - b.body.z))) m.goal = goal;
      }
    }
  };

  return {
    list,
    inSight,
    needsOf: (one) => minds.find((m) => (m.boar as unknown) === one)?.needs ?? null,
    update: (dt, hero) => {
      if (dt <= 0) return;
      for (const m of minds) {
        const b = m.boar;
        b.object.visible = Math.hypot(b.body.x - hero.x, b.body.z - hero.z) < 50;
        if (!b.object.visible) continue;
        think(m, dt, hero);
        b.update(dt, level);
        giveWay(b, hero, level, dt * 0.4);
      }
      placesOf(list, hero, inSight);
    },
    find: (x, z, facing, reach) => meet(list, x, z, facing, reach),
    strike: (b, direction, strength) => {
      b.struck(direction.x, direction.y, strength);
      const m = minds.find((one) => one.boar === b)!;
      m.needs?.cancel();
      m.aware = m.warned = true;
      m.put = PATIENCE; // it has been warned enough
      m.spent = Math.min(m.spent, 1.2);
      m.gloat = 0;
      m.goal = null;
      if (m.temper.provoke()) showAnger(aboveOf(b));
    },
  };
}
