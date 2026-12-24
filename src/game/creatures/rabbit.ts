import * as THREE from 'three';
import { Temper, TEMPERS } from '../combat/animalCombat';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createGlbLoader, setFillLight } from '../../engine3d/glbLoader';
import { attachInkOutline, createToonMaterial } from '../../engine3d/toonMaterial';
import { fetchAsset } from '../assets';
import { giveWay, meet, placesOf, roomAt, strideBy, turnTo, type Contact, type Herd } from './herd';
import { blocked, moveBody, type Body, type Level } from '../world/level';
import { follow, MouthTo, Needs, slopeUnder, type Wants } from './needs';

/**
 * The horned rabbit, moved by code on a small skeleton (tools/blender/build_rabbit.py).
 *
 * An act says how the body is held. Going anywhere is a string of bounds (`travel`), and those are
 * physics: speed changes only while the hind feet push against the ground, nothing but gravity acts
 * in the air, and the speed of one bound carries into the next. The legs work themselves out: a paw
 * that is down stays at its spot in the world while the body passes over it. Ears and tail are on
 * springs and follow by themselves.
 *
 * `createRabbits` is the mind. They graze, sit up to look about and sleep; they let a walking hero
 * come fairly near, and bolt from a running one. Struck, a rabbit is afraid and not angry: it bolts from
 * further off and runs further for a while. `charge` (horn down) is left unused on purpose (docs/animal-combat.md).
 */

export type RabbitAct = 'idle' | 'graze' | 'alert' | 'hop' | 'run' | 'notice' | 'happy' | 'charge' | 'hurt' | 'sleep' | 'wake' | 'drink' | 'eat';
export const RABBIT_ACTS: RabbitAct[] = ['idle', 'graze', 'alert', 'hop', 'run', 'notice', 'happy', 'charge', 'hurt', 'sleep', 'wake', 'drink', 'eat'];

type Key = 'blink' | 'wide' | 'happy' | 'angry';
const FACES = {
  calm: {},
  startled: { wide: 1 },
  happy: { happy: 1 },
  angry: { angry: 1 },
  asleep: { blink: 1 },
} satisfies Record<string, Partial<Record<Key, number>>>;
export type RabbitFace = keyof typeof FACES;
export const RABBIT_FACES = Object.keys(FACES) as RabbitFace[];

const SECONDS: Record<RabbitAct, number> = { idle: Infinity, graze: 3.2, alert: 3, hop: Infinity, run: Infinity, notice: 1.1, happy: 1.05, charge: Infinity, hurt: 0.7, sleep: Infinity, wake: 1.3, drink: 5.5, eat: 2.6 };

/** A jump on the spot: off the ground between these moments, as high as gravity makes that. */
const JUMPS: Partial<Record<RabbitAct, { up: number; down: number }>> = { notice: { up: 0.03, down: 0.22 }, happy: { up: 0.17, down: 0.68 } };

const GRAVITY = 9.8;
/** Struck, it is knocked off its feet at this speed upward: 5 cm, and down again in 0.2 s. */
const KNOCK = 0.98;
/** The most the front paws may tip the trunk down to stay where they are, in radians. */
const TIP = 0.25;
/** The speed of a hop, the top speed of a run, and the most one push can add: metres a second. */
const SPEED = { hop: 1.5, run: 4.3, push: 2.4 };
/** Seconds: gathering before a bound from standing, and the push that follows. */
const START = { gather: 0.11, push: 0.11 };
/** Seconds on the ground between two bounds, and in the air, going slowly and at a run. */
const DOWN = { slow: 0.2, fast: 0.135 };
const ALOFT = { slow: 0.23, fast: 0.27 };
/** The hips are this much higher as the legs leave the ground and meet it, stretched, than at rest. */
const STRETCHED = 0.015;
/** How soon the knees take up a landing, when no bound follows. */
const SOAK = 15;

/** A bound under way: gathered and pushed off, or (with `carry`) straight on out of the last landing. */
interface Bound {
  carry: boolean;
  /** Speed coming in and going out. */
  from: number;
  to: number;
  time: number;
  flying: boolean;
  aloft: number;
  /** Speed downward it came in with, if it carries on. */
  fall: number;
}

/** A paw: down at a spot in the world, or not. `on` goes from 0 to 1 as it comes down. */
interface Paw {
  down: boolean;
  x: number;
  z: number;
  on: number;
  /** A small step to get back under the body: seconds into it, or -1. */
  step: number;
  stepFrom: number;
  stepAside: number;
  /** How far the paw is from where it should be: what the leg could not reach. */
  slip: number;
}

/** How the body is held. Metres and radians; a pitch above 0 brings the nose down. */
interface Pose {
  /** The hips, up and forward of where they rest. */
  rise: number;
  fore: number;
  pitch: number;
  chest: number;
  neck: number;
  head: number;
  headYaw: number;
  headRoll: number;
  /** The front paws: forward and up of where they rest, and 0 on the ground or 1 carried with the body. */
  pawFore: number;
  pawRise: number;
  carried: number;
  /** On the ground: one front paw scraping, forward and up, and the left hind foot raised to stamp. */
  scrape: number;
  scrapeRise: number;
  stamp: number;
  /** The hind feet, off the ground, and how far the heel is lifted. */
  footFore: number;
  footRise: number;
  heel: number;
  /** Ears laid back (above 0) or pricked forward, and spread. */
  ears: number;
  spread: number;
  roll: number;
}
const REST: Pose = { rise: 0, fore: 0, pitch: 0, chest: 0, neck: 0, head: 0, headYaw: 0, headRoll: 0, pawFore: 0, pawRise: 0, carried: 0, scrape: 0, scrapeRise: 0, stamp: 0, footFore: 0, footRise: 0, heel: 0, ears: 0, spread: 0, roll: 0 };

const { clamp, smoothstep, lerp } = THREE.MathUtils;
const over = (t: number, a: number, b: number) => smoothstep(t, a, b);
/** Up from `a` to `b`, held, and down again from `c` to `d`. */
const during = (t: number, a: number, b: number, c: number, d: number) => over(t, a, b) * (1 - over(t, c, d));
/** A path from `a` to `b` that starts at speed `va` and ends at `vb`, over `span` seconds. */
const curve = (u: number, span: number, a: number, va: number, b: number, vb: number) =>
  (2 * u ** 3 - 3 * u ** 2 + 1) * a + (u ** 3 - 2 * u ** 2 + u) * span * va + (3 * u ** 2 - 2 * u ** 3) * b + (u ** 3 - u ** 2) * span * vb;
const offsetOf = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

export interface RabbitEvents {
  land?: (rabbit: Rabbit, weight: number) => void;
  /** A hind foot stamped, to warn the others. */
  thump?: (rabbit: Rabbit) => void;
  /** Its tongue in the water, here; or its teeth on a fruit. */
  lap?: (rabbit: Rabbit, at: THREE.Vector3) => void;
  bite?: (rabbit: Rabbit) => void;
}

interface Joint {
  bone: THREE.Bone;
  parent: Joint | null;
  /** At rest, in the model's own space. */
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  /** Now: how far it has turned from rest, and where it is. */
  now: THREE.Quaternion;
  where: THREE.Vector3;
}

let model: Promise<THREE.Group | null> | null = null;
const loadModel = () =>
  (model ??= (async () => {
    const file = await fetchAsset('creatures/horned_rabbit.glb');
    return file ? (await createGlbLoader().parseAsync(file, '')).scene : null;
  })());

export class Rabbit {
  readonly object = new THREE.Group();
  readonly body: Body;
  yaw = 0;
  heading = 0;
  act: RabbitAct = 'idle';
  time = 0;
  gaze: THREE.Vector3 | null = null;
  mood: RabbitFace = 'calm';
  forcedFace: RabbitFace | null = null;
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
    this.body.radius = 0.2 * this.scale;
    this.body.height = 0.5 * this.scale;
  }
  nextBlink = 1 + Math.random() * 3;
  /** The height its mouth goes to when it drinks or eats; null for the ground. */
  meal: number | null = null;
  private readonly mouthTo = new MouthTo();
  private lapped = 0;

  private readonly root: THREE.Object3D;
  private readonly joints = new Map<string, Joint>();
  private readonly eyes: THREE.Mesh;
  private readonly weights = new Map<Key, number>();
  private readonly pose: Pose = { ...REST };
  private readonly ears = { l: { at: 0, speed: 0 }, r: { at: 0, speed: 0 } };
  private readonly tail = { at: 0, speed: 0 };
  private clock = Math.random() * 10;
  private blink = 0;
  private twitch = { side: 'l' as 'l' | 'r', next: 1.5 };
  private thumped = false;
  private lastHeight = 0;
  /** Speed over the ground, and what the legs are doing about it. */
  pace = 0;
  private bound: Bound | null = null;
  /** Seconds since it last came down, and how fast it was falling. */
  private landed = 9;
  private landing = 0;
  private jumping = false;
  /** Knocked into the air by a blow: from this height, and until this moment of the act. */
  private knocked: { from: number; down: number } | null = null;
  private leaning = 0;
  /** The way it is going: set by the push, and not to be changed in the air. */
  private course = 0;
  private bounds = 0;
  /** Height of the hips over where they rest, from bounding. */
  private lift = 0;
  private readonly legs: Record<'front_l' | 'front_r' | 'hind_l' | 'hind_r', Paw> = { front_l: newPaw(), front_r: newPaw(), hind_l: newPaw(), hind_r: newPaw() };
  private push = new THREE.Vector2();
  /** Where each paw really is, in the model's space: for `measure`. */
  private readonly paws: Record<string, THREE.Vector3> = {};

  private constructor(source: THREE.Group, private readonly made: number, private readonly events: RabbitEvents) {
    const scale = made;
    this.root = clone(source);
    this.root.scale.setScalar(scale);
    const meshes: THREE.SkinnedMesh[] = [];
    this.root.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
    });
    const part = (name: string) => meshes.find((m) => m.name === name)!;
    // Lit and inked to be found at a glance, as the slime is (docs/slime-model.md).
    const skin = part('rabbit_body');
    skin.material = createToonMaterial({ color: 0xf6dab0, map: (skin.material as THREE.MeshStandardMaterial).map ?? undefined, rimColor: 0xfff1d6, rimStrength: 0.16 });
    skin.castShadow = true;
    skin.receiveShadow = false;
    setFillLight(skin, 0.06);
    attachInkOutline(skin, 0.0065, 0x1b1412, 0.012);
    this.eyes = part('rabbit_eyes');
    const paint = createToonMaterial({ rimStrength: 0 });
    paint.vertexColors = true;
    paint.polygonOffset = true;
    paint.polygonOffsetFactor = paint.polygonOffsetUnits = -2;
    this.eyes.material = paint;
    setFillLight(this.eyes, 0.2);
    for (const m of meshes) m.frustumCulled = false;

    // The skeleton at rest, in the model's own space.
    this.root.updateMatrixWorld(true);
    const inverse = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const m = new THREE.Matrix4();
    const size = new THREE.Vector3();
    this.root.traverse((o) => {
      if (!(o as THREE.Bone).isBone) return;
      const at = new THREE.Vector3();
      const turn = new THREE.Quaternion();
      m.multiplyMatrices(inverse, o.matrixWorld).decompose(at, turn, size);
      this.joints.set(o.name, { bone: o as THREE.Bone, parent: this.joints.get(o.parent?.name ?? '') ?? null, at, turn, now: new THREE.Quaternion(), where: at.clone() });
    });
    this.object.name = 'Horned rabbit';
    this.object.add(this.root);
    this.body = { x: 0, y: 0, z: 0, vx: 0, vz: 0, radius: 0.2 * scale, height: 0.5 * scale };
    this.placeAt(0, 0);
  }

  static async make(scale = 1, events: RabbitEvents = {}): Promise<Rabbit | null> {
    const source = await loadModel();
    return source ? new Rabbit(source, scale, events) : null;
  }

  placeAt(x: number, z: number, yaw = 0): void {
    Object.assign(this.body, { x, z, y: 0, vx: 0, vz: 0 });
    this.yaw = this.heading = yaw;
    this.pace = this.lift = this.air = this.lastHeight = 0;
    this.bound = null;
    this.knocked = null;
    this.jumping = false;
    this.push.set(0, 0);
    this.landed = 9;
    for (const [name, paw] of Object.entries(this.legs)) Object.assign(paw, newPaw(), this.spot(restOf(name).z, restOf(name).x));
    this.settle(this.pose, 1);
    this.place();
  }

  get busy(): boolean {
    return this.act !== 'idle';
  }

  /** `reach` makes a hop or a run slower or faster: 1 is its own speed. */
  play(act: RabbitAct, reach = 1): void {
    this.act = act;
    this.time = 0;
    this.lapped = 0;
    this.thumped = false;
    this.bounds = 0;
    this.knocked = null;
    if (act === 'hop') this.spring(SPEED.hop * reach);
    if (act === 'run') this.spring(SPEED.run * reach);
  }

  /** Begin a bound that leaves the ground at this speed, or as near to it as one push can come. */
  private spring(speed: number): void {
    if (this.bound) return;
    const carry = this.landed < 0.07 && this.pace > 0.4;
    const from = carry ? this.pace : 0;
    // Off to one side it pushes off aslant; to go back the way it came, it first hops round.
    const left = turnTo(this.yaw, this.heading);
    this.course = this.yaw + clamp(left, -0.5, 0.5);
    if (Math.abs(left) > 1.1) speed = Math.min(speed, 0.4);
    this.bound = { carry, from, to: clamp(speed, from - SPEED.push * 1.3, from + SPEED.push), time: carry ? this.landed : 0, flying: false, aloft: 0, fall: carry ? this.landing : 0 };
    this.bounds++;
  }

  /** The place in the world this far ahead of the middle of the body, and to its left (in the model's own metres). */
  private spot(ahead: number, across: number): { x: number; z: number } {
    const [sin, cos] = [Math.sin(this.yaw) * this.scale, Math.cos(this.yaw) * this.scale];
    return { x: this.body.x + sin * ahead + cos * across, z: this.body.z + cos * ahead - sin * across };
  }
  /** How far a paw that is down now stands ahead of where it rests. */
  private offset(name: string, paw: Paw): number {
    return ((paw.x - this.body.x) * Math.sin(this.yaw) + (paw.z - this.body.z) * Math.cos(this.yaw)) / this.scale - restOf(name).z;
  }
  /** And how far to the left of it. */
  private aslant(name: string, paw: Paw): number {
    return ((paw.x - this.body.x) * Math.cos(this.yaw) - (paw.z - this.body.z) * Math.sin(this.yaw)) / this.scale - restOf(name).x;
  }

  /**
   * Speed and height for this moment of a bound, and how the body is held in it. Fills in `pace`,
   * `lift` (on the ground) and `air` (off it), and adds to the pose.
   */
  private travel(dt: number, p: Pose): void {
    // Too fast to stop on the spot, and no bound asked for: one or two slower ones first.
    if (!this.bound && this.landed > 0.02 && this.landed < 0.07 && this.pace > 1.8) {
      if (this.act === 'idle') this.play('hop');
      else this.spring(SPEED.hop);
    }
    const b = this.bound;
    if (!b) {
      // Coming to rest: the knees give, and the paws hold it back.
      this.landed += dt;
      const t = this.landed;
      if (t > 0.04) this.pace = Math.max(0, this.pace - Math.max(12, this.landing * 14) * dt);
      this.lift = t < 1 ? (STRETCHED + (SOAK * STRETCHED - this.landing) * t) * Math.exp(-SOAK * t) : 0;
      if (!this.jumping) this.air = 0;
      const give = Math.exp(-9 * t) * clamp(this.landing, 0, 1.3);
      p.pitch += 0.13 * give;
      p.neck -= 0.1 * give;
      return;
    }
    const how = clamp((b.to - 1) / 3, 0, 1);
    const far = lerp(0.45, 1, how);
    const aloft = lerp(ALOFT.slow, ALOFT.fast, how);
    const rise = (GRAVITY * aloft) / 2; // speed upward as it leaves the ground
    b.time += dt;
    /** Nose up as it leaves the ground, and down to meet it. In the air it turns evenly. */
    const [leave, meet] = [-0.24 * far, 0.2 * far];
    if (!b.flying) {
      this.air = 0;
      const span = b.carry ? lerp(DOWN.slow, DOWN.fast, how) : START.gather + START.push;
      const u = Math.min(1, b.time / span);
      if (b.carry) {
        this.pace = lerp(b.from, b.to, over(u, 0.3, 1));
        this.lift = curve(u, span, STRETCHED, -b.fall, STRETCHED, rise);
        p.pitch += lerp(meet, leave, over(u, 0.15, 1));
        p.chest += 0.3 * far * Math.sin(Math.PI * u);
      } else if (b.time < START.gather) {
        const k = over(b.time, 0, START.gather);
        this.pace = 0;
        this.lift = -0.045 * k;
        p.pitch += 0.05 * k;
        p.chest += 0.12 * far * k;
        p.ears += 0.15 * k;
      } else {
        const k = Math.min(1, (b.time - START.gather) / START.push);
        this.pace = b.to * k;
        this.lift = curve(k, START.push, -0.045, 0, STRETCHED, rise);
        p.pitch += lerp(0.05, leave, over(k, 0, 1));
        p.chest += 0.12 * far * (1 - k);
      }
      if (b.time >= span) {
        b.flying = true;
        b.time -= span;
      }
    }
    if (b.flying) {
      const t = Math.min(b.time, aloft);
      const u = t / aloft;
      this.pace = b.to;
      this.lift = 0;
      this.air = (STRETCHED + rise * t - (GRAVITY * t * t) / 2) * this.scale;
      p.pitch += lerp(leave, meet, u);
      p.chest += -0.1 * far * Math.sin(Math.PI * u);
      // The hind legs trail, then swing up past the front ones, which tuck and reach for the ground.
      p.footFore = lerp(-0.17, 0.13, over(u, 0.2, 1)) * far;
      p.footRise = 0.05 * Math.sin(Math.PI * u) + 0.012;
      p.heel = lerp(1.15 * far, 0.12, over(u, 0.1, 0.8));
      p.pawFore = lerp(-0.05, 0.07, over(u, 0.25, 0.9)) * far;
      p.pawRise = 0.05 * (1 - over(u, 0.45, 1));
      if (b.time >= aloft) {
        this.landed = b.time - aloft;
        this.landing = rise;
        this.bound = null;
        this.air = 0;
        this.lift = STRETCHED - rise * this.landed;
        this.events.land?.(this, lerp(0.4, 0.8, how));
      }
    }
    p.neck -= 0.75 * p.pitch;
    p.ears = Math.max(p.ears, 0.2 + 0.5 * how);
  }

  /** Which paws are down, and where. */
  private tread(dt: number, p: Pose): void {
    const b = this.bound;
    const flying = !!b?.flying || this.jumping;
    const since = this.landed;
    for (const [name, paw] of Object.entries(this.legs)) {
      const front = name.startsWith('front');
      // (The two front paws come down one just ahead of the other.)
      const lead = name === 'front_r' ? -0.035 * clamp(this.pace / 2, 0, 1) : 0;
      let off = paw.down ? this.offset(name, paw) : 0;
      const aside = paw.down ? this.aslant(name, paw) : 0;
      const late = !!b && b.time > 0.07; // (the push is nearly over: what lets go now stays up)
      if (flying) paw.down = false;
      // A foot lets go when the leg has no more to give.
      else if (!front && paw.down && this.pace > 1 && (off < 0 && Math.hypot(off, 1.3 * aside) + this.pace * dt * 0.5 > 0.25 || paw.slip > 0.004)) paw.down = false;
      else if (b && !b.carry) {
        // From standing the front leaves first, and the hind feet stay down to the end of the push.
        if (front && b.time > START.gather + START.push * 0.3) paw.down = false;
      } else if (b && front && paw.down && (b.time > lerp(DOWN.slow, DOWN.fast, clamp((b.to - 1) / 3, 0, 1)) * 0.55 || off < -0.1)) paw.down = false;
      else if (!paw.down && !(b && front && b.time > 0.05) && (front || since > 0.025 || (b && b.time > 0.025)) && !(b && !front && late)) {
        // Down, ahead of where it rests: the body is about to come over it.
        const ahead = this.landed < 0.2 ? (front ? clamp(this.pace * 0.02, 0, 0.075) : clamp(this.pace * 0.035, 0, 0.13)) : 0;
        Object.assign(paw, this.spot(restOf(name).z + ahead + lead, restOf(name).x), { down: true, step: -1 });
        off = ahead + lead;
      }
      paw.on = clamp(paw.on + (paw.down ? dt / 0.03 : -dt / 0.035), 0, 1);

      // Standing still with a paw out of place, it takes a small step: front first, and one at a time.
      if (paw.step < 0 && paw.down && !b && ((this.pace < 0.2 && since > 0.12 && Math.hypot(off, aside) > 0.012) || Math.hypot(off, aside) > 0.085)) {
        const waiting = Math.hypot(off, aside) < 0.085 && Object.values(this.legs).some((other) => other !== paw && other.step >= 0 && other.step < 0.06);
        if (!waiting) Object.assign(paw, { step: 0, stepFrom: off, stepAside: aside });
      }
      if (paw.step >= 0) {
        paw.step += dt;
        const u = Math.min(1, paw.step / 0.13);
        Object.assign(paw, this.spot(restOf(name).z + lerp(paw.stepFrom, 0, over(u, 0, 1)), restOf(name).x + lerp(paw.stepAside, 0, over(u, 0, 1))));
        if (u >= 1 || b) paw.step = -1;
      }
    }
    if (!flying && b) p.heel = 0;
  }

  struck(x: number, z: number, strength = 1): void {
    this.play('hurt');
    this.push.set(x, z).multiplyScalar((3 * strength) / this.sized); // (sent further small, less far big)
    // In a bound it carries on along its arc. On its feet it is knocked off them, all four at once: with the paws left
    // where they stood and the body shoved off them, the head dived 17 cm to stay in their reach, and came back.
    if (this.bound) this.bound.to *= 0.3;
    else {
      this.pace = 0;
      const from = this.air / this.scale;
      this.knocked = { from, down: (KNOCK + Math.sqrt(KNOCK * KNOCK + 2 * GRAVITY * from)) / GRAVITY };
    }
  }

  nudge(x: number, z: number): void {
    this.push.x += x * 0.05;
    this.push.y += z * 0.05;
  }

  update(dt: number, level: Level): void {
    if (dt <= 0) return; // (two frames drawn in the same instant: nothing has happened)
    dt /= Math.sqrt(this.sized); // (its own time: slower big, quicker small)
    this.time += dt;
    this.clock += dt;
    if (this.time >= SECONDS[this.act]) this.play('idle');
    const t = this.time;
    const p: Pose = { ...REST };
    let face: RabbitFace = this.mood;
    let quick = 16; // how fast the body goes to the pose

    // ----- At rest: breathing, and a nose that is never still -----
    p.rise = 0.0025 * Math.sin(this.clock * 3.1);
    p.chest = 0.012 * Math.sin(this.clock * 3.1 + 0.6);
    const sniff = Math.max(0, Math.sin(this.clock * 0.9)) * 0.022 * Math.sin(this.clock * 31);
    p.head = sniff;
    const [side, up] = this.gazeAt();
    p.headYaw = side;
    p.neck = -0.35 * up;
    p.head -= 0.45 * up;

    if (this.act === 'graze') {
      const down = during(t, 0, 0.45, 2.75, 3.2);
      p.pitch = 0.2 * down;
      p.chest += 0.24 * down;
      p.neck = lerp(p.neck, 0.62, down);
      p.head = lerp(p.head, -0.3, down) + 0.06 * Math.sin(t * 19) * down;
      p.headYaw = 0.22 * Math.sin(t * 1.7) * down;
      p.ears = 0.12 * down;
    } else if (this.act === 'drink' || this.act === 'eat') {
      // Down, or up, to what it wants; then lapping, or chewing with the head up again.
      const drinking = this.act === 'drink';
      const at = during(t, 0, 0.5, drinking ? 4.9 : 1.1, drinking ? 5.4 : 1.5);
      const high = this.mouth();
      const want = this.meal ?? this.body.y + 0.02;
      const k = this.mouthTo.aim(dt, high.y, at > 0.15 ? want : null);
      const lapping = drinking && Math.abs(high.y - want) < 0.03;
      // (Down on its elbows with its nose out in front, and not curled up over it.)
      p.rise -= 0.02 * Math.max(0, k);
      p.pitch = 0.4 * Math.max(0, k);
      p.chest += 0.34 * k;
      p.neck = lerp(p.neck, 0.5 * k, Math.min(1, at * 3));
      p.head = lerp(p.head, -0.62 * k, Math.min(1, at * 3));
      p.headYaw *= 1 - at;
      p.ears = 0.15 * at;
      if (lapping) p.head += 0.05 * Math.sin(t * 24);
      if (!drinking && t > 1.15) p.head += 0.05 * Math.sin(t * 27);
      if (lapping && t - this.lapped > 0.42) {
        this.lapped = t;
        this.events.lap?.(this, high);
      }
      if (!drinking && !this.lapped && t > 0.75) {
        this.lapped = t;
        this.events.bite?.(this);
      }
    } else if (this.act === 'alert') {
      // Up on its haunches, paws to its chest, and a look to each side.
      const sat = during(t, 0, 0.35, 2.6, 3);
      p.pitch = -0.72 * sat;
      p.chest -= 0.3 * sat;
      p.rise = -0.012 * sat;
      p.fore = -0.02 * sat;
      p.neck = 0.5 * sat;
      p.head += 0.46 * sat;
      p.headYaw = 0.75 * (during(t, 0.5, 0.7, 1.35, 1.6) - during(t, 1.5, 1.75, 2.3, 2.6));
      p.carried = over(sat, 0.05, 0.5);
      p.pawRise = -0.055 * sat;
      p.pawFore = -0.075 * sat;
      p.ears = -0.22 * sat;
    } else if (this.act === 'notice') {
      face = 'startled';
      quick = 40;
      p.rise = 0.012;
      p.pitch = -0.1;
      p.neck -= 0.16;
      p.ears = -0.3;
      p.spread = -0.08;
      // Then one foot stamped.
      const foot = during(t, 0.55, 0.66, 0.68, 0.72);
      p.stamp = 0.035 * foot;
      if (t > 0.72 && !this.thumped) {
        this.thumped = true;
        this.events.thump?.(this);
      }
    } else if (this.act === 'hurt') {
      face = 'asleep';
      quick = 40;
      const low = 1 - over(t, 0.35, 0.7);
      p.rise = -0.045 * low;
      p.pitch = -0.1 * low;
      p.neck = -0.3 * low;
      p.head = 0.3 * low;
      p.ears = 0.95 * low;
      p.roll = 0.12 * Math.sin(t * 30) * Math.exp(-6 * t);
    } else if (this.act === 'sleep') {
      // Down in a loaf, with the ears along its back.
      face = 'asleep';
      quick = 4;
      p.rise = -0.07 + 0.004 * Math.sin(this.clock * 1.5);
      p.pitch = 0.02;
      p.chest = 0.1 + 0.015 * Math.sin(this.clock * 1.5);
      p.neck = 0.42;
      p.head = -0.1;
      p.headYaw = 0;
      p.ears = 0.95;
      p.spread = -0.1;
    } else if (this.act === 'wake') {
      // The front goes down and forward, the back up: a long stretch.
      face = t < 0.35 ? 'asleep' : 'calm';
      const s = during(t, 0.15, 0.55, 0.8, 1.2);
      p.rise = 0.022 * s;
      p.pitch = 0.2 * s;
      p.fore = -0.04 * s;
      p.neck = -0.35 * s;
      p.ears = 0.5 * s;
    } else if (this.act === 'charge') {
      face = 'angry';
      const aim = over(t, 0, 0.3) * (this.bounds >= 3 && !this.bound ? Math.exp(-5 * this.landed) : 1);
      p.neck = 0.62 * aim;
      p.head = 0.34 * aim;
      p.headYaw = 0;
      p.ears = 0.9 * aim;
      if (t > 0.6 && !this.bound && this.bounds < 3) this.spring(SPEED.run);
      if (this.bounds >= 3 && !this.bound && this.landed > 0.5) this.play('idle');
      if (!this.bounds) {
        // Drawn back, pawing the ground.
        p.fore = -0.035 * aim;
        p.rise = -0.018 * aim;
        p.scrape = 0.03 * Math.max(0, Math.sin(t * 26)) * aim;
        p.scrapeRise = 0.02 * Math.max(0, Math.cos(t * 26)) * aim;
      }
    } else if (this.act === 'happy') {
      face = t > 0.1 ? 'happy' : this.mood;
    }

    // ----- A jump on the spot -----
    const jump = JUMPS[this.act];
    const jumped = this.jumping;
    this.jumping = this.knocked ? t < this.knocked.down : !!jump && t >= jump.up && t < jump.down;
    if (jump && this.act === 'happy' && t < jump.up) {
      const go = over(t, jump.up - 0.06, jump.up);
      p.rise += -0.035 * over(t, 0, 0.1) * (1 - go) + 0.02 * go;
      p.heel = 0.6 * go;
      quick = 34;
    }
    if (this.knocked && this.jumping) {
      this.air = (this.knocked.from + KNOCK * t - (GRAVITY * t * t) / 2) * this.scale;
    } else if (jump && this.jumping) {
      const span = jump.down - jump.up;
      const u = (t - jump.up) / span;
      this.air = ((GRAVITY * span * span) / 2) * u * (1 - u) * this.scale;
      quick = 34;
      if (this.act === 'happy') {
        // A kick and a twist at the top, as rabbits do when all is well.
        const twist = Math.sin(Math.PI * u);
        p.roll = 0.55 * Math.sin(Math.PI * 2 * u);
        p.pitch = lerp(-0.2, 0.2, u);
        p.headYaw = -0.6 * twist;
        p.footFore = -0.08 * twist;
        p.footRise = 0.05 * twist;
        p.pawRise = 0.045 * twist;
        p.ears = 0.1;
        p.spread = 0.3 * twist;
      }
    } else if (jumped) {
      this.landed = 0;
      this.landing = this.act === 'happy' ? 2 : 0.6;
      this.events.land?.(this, this.act === 'happy' ? 0.8 : 0.3);
    }

    // ----- Going somewhere -----
    const striding = !!this.bound;
    this.travel(dt, p);
    if (striding) quick = 60;
    // (One bound of a hop or a run is over as it comes down. Whoever leads it may ask for the next at once.)
    if (striding && !this.bound && (this.act === 'hop' || this.act === 'run')) this.play('idle');
    const flying = !!this.bound?.flying || this.jumping;

    // ----- Over the ground -----
    if (!this.bound && this.pace < 0.01) this.course = this.yaw;
    const [sin, cos] = [Math.sin(this.course), Math.cos(this.course)];
    // (All of the shove there is in this moment, so it goes as far at any frame rate.)
    // Knocked off its feet it goes only while it is in the air: its paws come down and hold, and shoved on over them
    // its head would dive after all.
    const shoved = this.knocked ? clamp(this.knocked.down - (t - dt), 0, dt) : dt;
    const spent = (1 - Math.exp(-6 * shoved)) / (6 * dt);
    // (Over the ground by its size, and by the gift's size less than that: herd.ts `strideBy`.)
    const stride = this.scale * strideBy(this.sized);
    this.body.vx = sin * this.pace * stride + this.push.x * spent;
    this.body.vz = cos * this.pace * stride + this.push.y * spent;
    this.push.multiplyScalar(shoved < dt ? 0 : Math.exp(-6 * dt));
    if (Math.hypot(this.body.vx, this.body.vz) > 0.01) {
      const [x, z] = [this.body.x, this.body.z];
      moveBody(this.body, level, dt);
      // Run into something, the speed is gone, and not waiting for when it comes clear.
      const went = ((this.body.x - x) * sin + (this.body.z - z) * cos) / (dt * stride);
      if (this.pace > 0.5 && went < this.pace * 0.75) {
        this.pace = Math.max(0, went);
        if (this.bound) this.bound.to = Math.min(this.bound.to, Math.max(0.3, went));
      }
    }
    if (this.act !== 'sleep' && this.act !== 'alert') {
      // It turns in the air. On the ground its feet hold it: a little, over them, and for more it hops about.
      const left = turnTo(this.yaw, this.heading);
      const most = flying ? 9 : this.bound ? 0 : Math.abs(left) < 0.3 && this.pace < 0.2 ? 1.2 : 0;
      const turn = clamp(left * (1 - Math.exp(-14 * dt)), -most * dt, most * dt);
      this.yaw += turn;
      this.leaning += (clamp(turn / Math.max(dt, 1e-4), -6, 6) * (flying ? 0.03 : 0) - this.leaning) * (1 - Math.exp(-18 * dt));
      p.roll -= this.leaning;
      if (!this.bound && this.act === 'idle' && Math.abs(left) >= 0.3 && this.pace < 0.2 && this.landed > 0.12) this.spring(0.35);
    }

    // ----- Ears and tail, on springs: they lag behind what the body does -----
    this.twitch.next -= dt;
    if (this.twitch.next <= 0 && this.act !== 'hurt') {
      this.ears[this.twitch.side].speed += 9;
      this.tail.speed += 10;
      this.twitch = { side: Math.random() < 0.5 ? 'l' : 'r', next: 0.8 + Math.random() * 3.2 };
    }
    const height = this.air + this.lift;
    const climb = (height - this.lastHeight) / Math.max(dt, 1e-4);
    this.lastHeight = height;
    for (let left = dt; left > 1e-5; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      for (const [s, want, stiff, damp] of [
        [this.ears.l, p.ears + clamp(climb * 0.16, -0.3, 0.4), 210, 13],
        [this.ears.r, p.ears + clamp(climb * 0.16, -0.3, 0.4), 180, 12],
        [this.tail, clamp(-climb * 0.2, -0.5, 0.5), 260, 12],
      ] as const) {
        s.speed += ((want - s.at) * stiff - s.speed * damp) * h;
        s.at += s.speed * h;
      }
    }

    this.tread(dt, p);
    this.settle(p, 1 - Math.exp(-quick * dt));
    this.express(dt, this.forcedFace ?? face);
    this.place();
  }

  private gazeAt(): [side: number, up: number] {
    if (!this.gaze) return [0, 0];
    const [dx, dz] = [this.gaze.x - this.body.x, this.gaze.z - this.body.z];
    const up = Math.atan2(this.gaze.y - 0.35, Math.max(0.5, Math.hypot(dx, dz)));
    return [clamp(turnTo(this.yaw, Math.atan2(dx, dz)), -0.85, 0.85), clamp(up, -0.5, 0.7)];
  }

  /** Go `k` of the way to a pose, and bend the skeleton into it. */
  private settle(to: Pose, k: number): void {
    const p = this.pose;
    for (const key of Object.keys(p) as Array<keyof Pose>) p[key] += (to[key] - p[key]) * k;
    const j = (name: string) => this.joints.get(name)!;
    const q = new THREE.Quaternion();
    const offset = new THREE.Vector3(0, p.rise + this.lift, p.fore);
    /** Turn a joint from how its parent holds it. */
    const bend = (name: string, pitch: number, yaw = 0, roll = 0) => {
      const one = j(name);
      one.now.setFromAxisAngle(X, pitch);
      if (yaw) one.now.premultiply(q.setFromAxisAngle(Y, yaw));
      if (roll) one.now.premultiply(q.setFromAxisAngle(Z, roll));
      if (one.parent) {
        one.now.premultiply(one.parent.now);
        one.where.copy(one.at).sub(one.parent.at).applyQuaternion(one.parent.now).add(one.parent.where);
      } else one.where.copy(one.at).add(offset);
    };
    bend('hips', p.pitch, 0, p.roll);
    bend('chest', p.chest);
    // Front paws that stay on the ground hold the body down to where they can reach it.
    if (!this.bound && !this.jumping) {
      let sink = 0;
      for (let i = 0; i < 3; i++) {
        let most = 0;
        for (const s of ['l', 'r'] as const) {
          const [paw, arm, hand] = [this.legs[`front_${s}`], j(`arm_${s}`), j(`hand_${s}`)];
          if (!paw.down) continue;
          const at = offsetOf.copy(arm.at).sub(j('chest').at).applyQuaternion(j('chest').now).add(j('chest').where);
          const long = Math.hypot(hand.at.y - arm.at.y, hand.at.z - arm.at.z) + Math.hypot(PAW(s).y - hand.at.y, PAW(s).z - hand.at.z) - 0.0005;
          const away = Math.hypot(PAW(s).z + this.offset(`front_${s}`, paw) - at.z, this.aslant(`front_${s}`, paw));
          most = Math.max(most, (at.y - PAW(s).y - Math.sqrt(Math.max(0, long * long - away * away))) * (1 - clamp(p.carried * 8, 0, 1)));
        }
        if (most < 0.0003) break;
        sink = Math.min(TIP, sink + most / 0.22); // (the shoulders are this far ahead of the hips)
        bend('hips', p.pitch + sink, 0, p.roll);
        bend('chest', p.chest);
      }
    }
    bend('neck', p.neck, p.headYaw * 0.35);
    bend('head', p.head, p.headYaw * 0.65, p.headRoll);
    bend('tail', this.tail.at * 0.6);
    for (const s of ['l', 'r'] as const) {
      const sign = s === 'l' ? 1 : -1;
      const back = this.ears[s].at;
      bend(`ear_${s}`, -back, 0, -sign * p.spread);
      bend(`ear_tip_${s}`, -back * 0.55 - this.ears[s].speed * 0.012);
    }

    // ----- The legs, each in its own upright plane -----
    const aim = new THREE.Vector3();
    const hung = new THREE.Vector3();
    /** Bend two joints so the end of the second comes to `aim`. The middle one folds the way it does at rest. */
    const stretch = (upper: Joint, lower: Joint, end: THREE.Vector3) => {
      upper.where.copy(upper.at).sub(upper.parent!.at).applyQuaternion(upper.parent!.now).add(upper.parent!.where);
      const [ay, az] = [lower.at.y - upper.at.y, lower.at.z - upper.at.z];
      const [by, bz] = [end.y - lower.at.y, end.z - lower.at.z];
      const [la, lb] = [Math.hypot(ay, az), Math.hypot(by, bz)];
      const fold = Math.sign(ay * bz - az * by) || 1;
      // Out to one side, the whole leg swings about the shoulder: it is solved upright and then leant.
      const slant = aim.x - upper.where.x - (end.x - upper.at.x);
      const lean = Math.atan2(slant, Math.max(0.02, upper.where.y - aim.y));
      let [dy, dz] = [-Math.hypot(upper.where.y - aim.y, slant) * Math.sign(upper.where.y - aim.y || 1), aim.z - upper.where.z];
      const d = clamp(Math.hypot(dy, dz), Math.abs(la - lb) + 1e-3, la + lb - 1e-4);
      const way = Math.atan2(dz, dy);
      [dy, dz] = [Math.cos(way) * d, Math.sin(way) * d];
      const first = way - fold * Math.acos(clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1));
      const [my, mz] = [Math.cos(first) * la, Math.sin(first) * la];
      const second = Math.atan2(dz - mz, dy - my);
      upper.now.setFromAxisAngle(X, first - Math.atan2(az, ay));
      lower.now.setFromAxisAngle(X, second - Math.atan2(bz, by));
      q.setFromAxisAngle(Z, lean);
      upper.now.premultiply(q);
      lower.now.premultiply(q);
      lower.where.copy(lower.at).sub(upper.at).applyQuaternion(upper.now).add(upper.where);
      return end.clone().sub(lower.at).applyQuaternion(lower.now).add(lower.where);
    };
    /** A point that rests at `rest`, carried with a joint. */
    const carry = (rest: THREE.Vector3, by: Joint) => hung.copy(rest).sub(by.at).applyQuaternion(by.now).add(by.where);
    for (const s of ['l', 'r'] as const) {
      const paw = PAW(s);
      const front = this.legs[`front_${s}`];
      const held = Math.max(p.carried, 1 - front.on);
      const stepped = (one: Paw) => (one.step >= 0 ? 0.022 * Math.sin(Math.PI * Math.min(1, one.step / 0.13)) : 0);
      const down = front.down ? this.offset(`front_${s}`, front) : 0;
      const wide = front.down ? this.aslant(`front_${s}`, front) : 0;
      const scraping = s === 'r' ? 1 : 0;
      aim.set(paw.x + wide, paw.y + p.scrapeRise * scraping + stepped(front), paw.z + down + p.scrape * scraping);
      const wanted = aim.z;
      if (held > 0.001) aim.lerp(carry(paw, j('chest')).add(new THREE.Vector3(0, p.pawRise, p.pawFore)), held);
      // (No paw goes under the ground, however the body is held.)
      aim.y = Math.max(aim.y, paw.y - this.air / this.scale);
      const end = stretch(j(`arm_${s}`), j(`hand_${s}`), paw);
      this.paws[`front_${s}`] = end;
      front.slip = front.down && held < 0.01 ? Math.hypot(end.z - wanted, end.y - aim.y) : 0;

      const hind = this.legs[`hind_${s}`];
      const foot = j(`foot_${s}`);
      const toe = TOE(s);
      const back = hind.down ? this.offset(`hind_${s}`, hind) : 0;
      const out = hind.down ? this.aslant(`hind_${s}`, hind) : 0;
      // The heel comes up round the toes, the further the body has gone past them.
      const heel = lerp(p.heel, 1.25 * over(-back, 0.02, 0.3), this.bound ? hind.on : 0);
      const at = new THREE.Vector3(toe.x + out, toe.y + (s === 'l' ? p.stamp : 0) + stepped(hind), toe.z + back);
      const planted = at.clone();
      if (hind.on < 0.999) at.lerp(carry(toe, j('hips')).add(new THREE.Vector3(0, p.footRise, p.footFore)), 1 - hind.on);
      at.y = Math.max(at.y, toe.y - this.air / this.scale);
      foot.now.setFromAxisAngle(X, heel);
      aim.copy(foot.at).sub(toe).applyQuaternion(foot.now).add(at);
      const ankle = stretch(j(`thigh_${s}`), j(`shin_${s}`), foot.at);
      foot.where.copy(ankle);
      this.paws[`hind_${s}`] = toe.clone().sub(foot.at).applyQuaternion(foot.now).add(ankle);
      hind.slip = hind.down && hind.on > 0.99 ? this.paws[`hind_${s}`].distanceTo(planted) : 0;
    }

    const mine = new THREE.Quaternion();
    for (const one of this.joints.values()) {
      mine.copy(one.now).multiply(one.turn);
      if (one.parent) one.bone.quaternion.copy(q.copy(one.parent.now).multiply(one.parent.turn).invert()).multiply(mine);
      else {
        one.bone.quaternion.copy(mine);
        one.bone.position.copy(one.where);
      }
    }
  }

  private express(dt: number, look: RabbitFace): void {
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.blink = 0.15;
      this.nextBlink = 2.2 + Math.random() * 4;
    }
    this.blink = Math.max(0, this.blink - dt);
    const want: Partial<Record<Key, number>> = FACES[look];
    const morph = this.eyes.morphTargetInfluences!;
    const names = this.eyes.morphTargetDictionary!;
    const lid = this.blink > 0 ? Math.sin((Math.PI * this.blink) / 0.15) : 0;
    const shut = Math.max(this.weights.get('happy') ?? 0, this.weights.get('blink') ?? 0);
    for (const key of Object.keys(names) as Key[]) {
      const now = this.weights.get(key) ?? 0;
      const next = now + ((want[key] ?? 0) - now) * (1 - Math.exp(-(look === 'startled' || this.act === 'hurt' ? 34 : 16) * dt));
      this.weights.set(key, next);
      morph[names[key]] = key === 'blink' ? Math.max(next, lid * (1 - shut)) : key === 'happy' ? next : next * (1 - lid);
    }
  }

  private place(): void {
    const { x, y, z } = this.body;
    this.object.position.set(x, y + this.air, z);
    this.object.rotation.set(slopeUnder(x, z, this.yaw, 0.14), this.yaw, 0, 'YXZ');
  }

  /** Where its mouth is, as drawn. */
  mouth(): THREE.Vector3 {
    this.object.updateMatrixWorld(true);
    const head = this.joints.get('head')!;
    return head.bone.localToWorld(MOUTH.clone().sub(head.at).applyQuaternion(head.turn.clone().invert()));
  }

  /** Read back from the bones as they are drawn, and not from where the legs were sent. */
  contacts(): Contact[] {
    this.object.updateMatrixWorld(true);
    return Object.entries(this.legs).map(([name, paw]) => {
      const [pair, s] = name.split('_') as ['front' | 'hind', 'l' | 'r'];
      const last = this.joints.get(`${pair === 'front' ? 'hand' : 'foot'}_${s}`)!;
      const end = pair === 'front' ? PAW(s) : TOE(s);
      const at = last.bone.localToWorld(end.sub(last.at).applyQuaternion(last.turn.clone().invert()));
      return { name, at, down: paw.down && paw.on >= 1 && paw.step < 0 && !(pair === 'front' ? this.pose.carried > 0.01 || (s === 'r' && this.pose.scrapeRise + this.pose.scrape > 0.002) : s === 'l' && this.pose.stamp > 0.001) };
    });
  }

  measure() {
    const round = (n: number) => Math.round(n * 1000) / 1000;
    const paws = Object.fromEntries(Object.entries(this.paws).map(([k, v]) => [k, [round(v.y), round(v.z)]]));
    return { act: this.act, time: round(this.time), air: round(this.air), x: round(this.body.x), z: round(this.body.z), paws, ears: [round(this.ears.l.at), round(this.ears.r.at)], pace: round(this.pace), height: round(this.air + this.lift), down: Object.entries(this.legs).filter(([, v]) => v.down).map(([k]) => k), slip: Object.fromEntries(Object.entries(this.legs).map(([k, v]) => [k, round(v.slip)])) };
  }
}

const newPaw = (): Paw => ({ down: true, x: 0, z: 0, on: 1, step: -1, stepFrom: 0, stepAside: 0, slip: 0 });
const restOf = (name: string) => (name.startsWith('front') ? PAW : TOE)(name.endsWith('_l') ? 'l' : 'r');

/** Where the paws touch the ground at rest: the ends of the last bones in build_rabbit.py, at the model's size. */
const UNIT = 0.56 / 1.966;
const PAW = (s: 'l' | 'r') => new THREE.Vector3((s === 'l' ? 0.17 : -0.17) * UNIT, 0.0425 * UNIT, 0.48 * UNIT);
const MOUTH = new THREE.Vector3(0, 1.03 * UNIT, 0.9 * UNIT);
const TOE = (s: 'l' | 'r') => new THREE.Vector3((s === 'l' ? 0.33 : -0.33) * UNIT, 0.0425 * UNIT, -0.16 * UNIT);

// ---------------------------------------------------------------------------------------------
// Rabbits in the woods
// ---------------------------------------------------------------------------------------------

/** Where each lives, from the house: out of the yard, where the trees begin. */
const HOMES = [
  { x: 2, z: 13.5, scale: 1, asleep: false },
  { x: -11, z: 7, scale: 0.9, asleep: false },
  { x: 13, z: 10, scale: 1.08, asleep: true },
];
/** It sees the hero from here, and lets them come this near: walking, and running. */
const NOTICE = 8.5;
const BOLT = { walking: 3, running: 6 };
const SAFE = 12;
const ROAM = 6;

interface Mind {
  rabbit: Rabbit;
  home: THREE.Vector2;
  wait: number;
  aware: boolean;
  fleeing: boolean;
  /** Which side it last swerved to. */
  swerve: number;
  goal: THREE.Vector2 | null;
  hops: number;
  needs: Needs | null;
  /** Struck, it is afraid for a while: it bolts from further off and runs further. It never fights back. */
  temper: Temper;
}

export function createRabbits(level: Level, middle: { x: number; z: number }, events: RabbitEvents, wants?: Wants): Herd<Rabbit> {
  const minds: Mind[] = [];
  const list: Rabbit[] = [];
  const inSight: Herd['inSight'] = [];
  void (async () => {
    for (const home of HOMES) {
      const rabbit = await Rabbit.make(home.scale, events);
      if (!rabbit) return;
      const at = roomAt(level, middle.x + home.x, middle.z + home.z, rabbit.body);
      rabbit.placeAt(at.x, at.z, Math.random() * 6.3);
      if (home.asleep) rabbit.play('sleep');
      level.group.add(rabbit.object);
      list.push(rabbit);
      minds.push({ rabbit, home: new THREE.Vector2(at.x, at.z), wait: 1 + Math.random() * 2, aware: false, fleeing: false, swerve: 1, goal: null, hops: 0, temper: new Temper(TEMPERS.horned_rabbit), needs: wants ? new Needs(wants, { reach: 0.27 * home.scale, stoops: 0.22 * home.scale, radius: 0.2, low: 0.1, high: 0.46 }) : null });
    }
  })();

  /** Is the way clear for this far? */
  const clear = (r: Rabbit, yaw: number, far: number) => {
    for (let d = 0.5; d <= far; d += 0.5) if (blocked(level, r.body.x + Math.sin(yaw) * d, r.body.z + Math.cos(yaw) * d, 0, r.body)) return false;
    return true;
  };

  const think = (m: Mind, dt: number, hero: { x: number; y: number; z: number; vx: number; vz: number }) => {
    const r = m.rabbit;
    const [dx, dz] = [hero.x - r.body.x, hero.z - r.body.z];
    const distance = Math.hypot(dx, dz);
    const speed = Math.hypot(hero.vx, hero.vz);
    m.wait -= dt;
    m.needs?.tick(dt, r.body);
    m.temper.tick(dt, distance);
    const scared = m.temper.afraid ? 2.2 : 1;
    const near = distance < (speed > 3 ? BOLT.running : speed > 0.3 ? BOLT.walking : 1.8) * scared;

    if (r.act === 'sleep') {
      if (near) {
        r.play('notice');
        m.aware = true;
      }
      return;
    }
    if (r.act === 'hurt' || r.act === 'run' || r.act === 'hop' || r.act === 'wake' || r.act === 'charge') return;
    if (m.fleeing && distance > SAFE * (m.temper.afraid ? 1.8 : 1)) {
      if (r.pace > 2) return void r.play('hop'); // it slows before it stops
      m.fleeing = false;
      m.home.set(r.body.x, r.body.z); // it settles where it ended up
      m.wait = 0.2;
      r.play('alert');
    }
    // (A start comes first, but a short one when there is no time for it.)
    if (near && (r.act !== 'notice' || r.time > 0.3)) m.fleeing = m.aware = true;
    if (m.fleeing) {
      m.needs?.cancel();
      // Away, swerving, by the clearest way nearest to straight.
      m.swerve = -m.swerve;
      const away = Math.atan2(-dx, -dz) + m.swerve * 0.35;
      let best = away;
      for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1]) {
        if (clear(r, away + turn, 2.5)) {
          best = away + turn;
          break;
        }
      }
      r.heading = best;
      r.gaze = null;
      r.mood = 'startled';
      r.play('run');
      return;
    }
    if (!m.aware && distance < NOTICE && (Math.cos(turnTo(r.yaw, Math.atan2(dx, dz))) > -0.5 || distance < 4)) {
      m.aware = true;
      m.goal = null;
      r.play('notice');
      m.wait = 1.2;
      return;
    }
    if (m.aware && distance > NOTICE + 2) m.aware = false;
    r.mood = 'calm';
    // (One eye on the hero is enough: it turns its head, and not itself.)
    r.gaze = m.aware && r.act !== 'graze' ? new THREE.Vector3(hero.x, hero.y + 1.2, hero.z) : null;
    if (r.act === 'drink' || r.act === 'eat') {
      r.gaze = null;
      if (r.time + dt >= SECONDS[r.act] && m.needs) m.needs.over();
      return;
    }
    if (r.busy) return;
    const errand = m.aware ? (m.needs?.cancel(), null) : m.needs?.think(r.body, hero, NOTICE + 1);
    if (errand) {
      m.goal = null;
      const to = follow(errand, r.body);
      if (to.last && to.left < 0.06) {
        // There: round to it, a small hop at a time, and down.
        r.heading = errand.face;
        if (Math.abs(turnTo(r.yaw, r.heading)) > 0.12 || r.pace > 0.05) return;
        r.meal = errand.target.y;
        r.play(errand.kind);
        return;
      }
      r.heading = Math.atan2(to.x - r.body.x, to.z - r.body.z);
      if (Math.abs(turnTo(r.yaw, r.heading)) < 0.6) r.play('hop', clamp(to.left / 0.62, 0.12, 1.15));
      return;
    }

    if (m.goal) {
      const left = Math.hypot(m.goal.x - r.body.x, m.goal.y - r.body.z);
      if (left < 0.4 || m.hops <= 0) {
        m.goal = null;
        m.wait = 0.4 + Math.random() * 1.2;
        if (!m.aware) r.play('graze');
      } else {
        r.heading = Math.atan2(m.goal.x - r.body.x, m.goal.y - r.body.z);
        if (Math.abs(turnTo(r.yaw, r.heading)) < 0.6) {
          if (clear(r, r.heading, 0.9)) {
            r.play('hop', clamp(left / 0.6, 0.4, 1.1));
            m.hops--;
          } else m.goal = null; // something in the way: somewhere else, then
        }
      }
    } else if (m.wait <= 0) {
      const pick = Math.random();
      m.wait = 0.8 + Math.random() * 2;
      if (pick < 0.34) r.play(m.aware ? 'alert' : 'graze');
      else if (pick < 0.5) r.play('alert');
      else if (pick < 0.56 && !m.aware) r.play('happy');
      else if (!m.aware) {
        const [turn, out] = [Math.random() * Math.PI * 2, ROAM * Math.sqrt(Math.random())];
        const goal = new THREE.Vector2(m.home.x + Math.cos(turn) * out, m.home.y + Math.sin(turn) * out);
        if (!blocked(level, goal.x, goal.y, 0, r.body)) {
          m.goal = goal;
          m.hops = 2 + Math.floor(Math.random() * 5);
        }
      }
    }
  };

  return {
    list,
    inSight,
    needsOf: (one) => minds.find((m) => (m.rabbit as unknown) === one)?.needs ?? null,
    update: (dt, hero) => {
      if (dt <= 0) return;
      for (const m of minds) {
        const r = m.rabbit;
        r.object.visible = Math.hypot(r.body.x - hero.x, r.body.z - hero.z) < 45;
        if (!r.object.visible) continue;
        think(m, dt, hero);
        r.update(dt, level);
        giveWay(r, hero, level, dt);
      }
      placesOf(list, hero, inSight);
    },
    find: (x, z, facing, reach) => meet(list, x, z, facing, reach),
    strike: (r, direction, strength) => {
      r.struck(direction.x, direction.y, strength);
      const m = minds.find((one) => one.rabbit === r)!;
      m.needs?.cancel();
      m.aware = m.fleeing = true;
      m.goal = null;
      m.temper.provoke();
    },
  };
}
