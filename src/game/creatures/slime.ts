import * as THREE from 'three';
import { createGlbLoader, setFillLight } from '../../engine3d/glbLoader';
import { attachInkOutline, createToonMaterial } from '../../engine3d/toonMaterial';
import { fetchAsset } from '../assets';
import { giveWay, meet, placesOf, strideBy, turnTo, type Contact, type Herd } from './herd';
import { follow, Needs, type Wants } from './needs';
import { blocked, moveBody, type Body, type Level } from '../world/level';
import { hitHero, showAnger, Temper, TEMPERS } from '../combat/animalCombat';

/**
 * The slime: one soft body and a face, moved by code (tools/blender/build_slime.py makes the model).
 *
 * `Slime` is the puppet. Give it an act (hop, notice, sleep ...) and it plays it: each act says how
 * tall the body wants to be and which way it leans, and the body follows on a spring, so every
 * start, landing and blow wobbles by itself. Squashed it widens, so it never loses volume.
 * The face is a mix of expressions, each eased in and out, with blinks and a gaze on top.
 *
 * `createSlimes` is the mind: it puts slimes in the woods and picks their acts. They wander, look
 * about and sleep; they notice the hero and follow at a little distance. Struck, a slime is angry (GRRR!): it
 * hops after him and lunges, and a lunge that meets him staggers him. See docs/animal-combat.md.
 */

export type SlimeAct = 'idle' | 'look' | 'hop' | 'notice' | 'happy' | 'lunge' | 'hurt' | 'sleep' | 'wake' | 'drink' | 'eat';
export const SLIME_ACTS: SlimeAct[] = ['idle', 'look', 'hop', 'notice', 'happy', 'lunge', 'hurt', 'sleep', 'wake', 'drink', 'eat'];

/** The shape keys in the model. */
type Key = 'blink' | 'wide' | 'happy' | 'hurt' | 'angry' | 'open' | 'grin' | 'frown' | 'small' | 'look_side' | 'look_up';

/** Expressions, as mixes of the shape keys. */
export const SLIME_FACES = {
  calm: {},
  curious: { wide: 0.45, small: 1 },
  surprised: { wide: 1, open: 1 },
  happy: { happy: 1, grin: 1 },
  angry: { angry: 1, frown: 1 },
  hurt: { hurt: 1, frown: 1 },
  worried: { wide: 0.5, frown: 1 },
  asleep: { blink: 1, small: 1 },
  sipping: { small: 1, blink: 0.55 },
  gulping: { open: 1, wide: 0.3 },
} satisfies Record<string, Partial<Record<Key, number>>>;
export type SlimeFace = keyof typeof SLIME_FACES;

/** A face pulled into one of these looks about less, or it would sink into the body (as in build_slime.py). */
const STRONG: Partial<Record<Key, number>> = { happy: 0.35, hurt: 0.35, angry: 0.35, open: 0.6 };

/** How long each act lasts, in seconds. `sleep` goes on until it is woken. */
const SECONDS: Record<SlimeAct, number> = { idle: Infinity, look: 2.6, hop: 0.96, notice: 0.95, happy: 1.5, lunge: 1.5, hurt: 0.85, sleep: Infinity, wake: 1.2, drink: 5, eat: 1.9 };

/** A leap: off the ground between these moments of the act, to this height and this far. */
const LEAPS: Partial<Record<SlimeAct, { up: number; down: number; height: number; length: number }>> = {
  hop: { up: 0.26, down: 0.64, height: 0.24, length: 0.62 },
  lunge: { up: 0.62, down: 1.0, height: 0.32, length: 1.35 },
  notice: { up: 0.1, down: 0.36, height: 0.13, length: 0 },
};

/** The spring the body is on: how stiff it is, and how soon a wobble dies. */
const STIFF = 260;
const DAMP = 11;
/** The way its shove dies away, a second: along the ground, and in the air, where little holds it. */
const DRAG = { ground: 5, air: 1.5 };
/** Struck in the air it is knocked up at this speed, and falls as anything does. */
const KNOCK = 1.4;
const GRAVITY = 9.8;
const HEIGHT = { least: 0.42, most: 1.5 };
const SIZE = { radius: 0.27, height: 0.42 };
const BLUE = 0x3fa9f8;

const { clamp, smoothstep, lerp } = THREE.MathUtils;
/** 0 before `a`, 1 from `b`. */
const over = (t: number, a: number, b: number) => smoothstep(t, a, b);

export interface SlimeEvents {
  /** It comes down; `weight` is 0..1. */
  land?: (slime: Slime, weight: number) => void;
  leap?: (slime: Slime) => void;
  lap?: (slime: Slime, at: THREE.Vector3) => void;
  bite?: (slime: Slime) => void;
}

let model: Promise<THREE.Group | null> | null = null;
const loadModel = () =>
  (model ??= (async () => {
    const file = await fetchAsset('creatures/slime.glb');
    return file ? (await createGlbLoader().parseAsync(file, '')).scene : null;
  })());

export class Slime {
  readonly object = new THREE.Group();
  readonly body: Body;
  /** The way it faces, and the way it is turning to. */
  yaw = 0;
  heading = 0;
  act: SlimeAct = 'idle';
  time = 0;
  /** Where it is looking, in the world; null to look ahead. */
  gaze: THREE.Vector3 | null = null;
  /** What the face goes back to when an act has none of its own. */
  mood: SlimeFace = 'calm';
  /** Holds one expression whatever it does (the lab). */
  forcedFace: SlimeFace | null = null;
  /** Height of the base off the ground. */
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
  /** The gift makes it `k` times its made size: its steps, its body and how it is drawn (it draws by `scale` each frame) follow. */
  resize(k: number): void {
    if (!(k > 0) || !Number.isFinite(k)) return; // (never a size that is no size)
    this.grown = k;
    this.body.radius = SIZE.radius * this.scale;
    this.body.height = SIZE.height * this.scale;
  }
  /** What the length of its leaps goes by: its size, and less than that made big by the gift, more made small (herd.ts `strideBy`). */
  get stride(): number {
    return this.scale * strideBy(this.sized);
  }
  /** How much it has drunk: it is that much bigger, and it goes down again by itself. */
  full = 0;
  private lapped = 0;

  private readonly flesh = new THREE.Group();
  private readonly skin: THREE.Mesh;
  private readonly face: THREE.Mesh;
  private readonly ink: THREE.Mesh;
  private readonly weights = new Map<Key, number>();
  /** Height (1 is at rest) and lean ahead and to its left, each with its speed. */
  private tall = { at: 1, speed: 0 };
  private ahead = { at: 0, speed: 0 };
  private aside = { at: 0, speed: 0 };
  private clock = Math.random() * 10;
  private nextBlink = 1 + Math.random() * 3;
  private blink = 0;
  private airborne = false;
  /** Its leap cut short in the air: its own speed upward, with gravity on it. Null when nothing has. */
  private fall: number | null = null;
  private reach = 1;
  private push = new THREE.Vector2();

  private constructor(source: THREE.Group, private readonly made: number, private readonly events: SlimeEvents) {
    const scale = made;
    const part = (name: string) => {
      const mesh = (source.getObjectByName(name) as THREE.Mesh).clone();
      mesh.material = createToonMaterial({ color: (mesh.material as THREE.MeshStandardMaterial).color.clone(), rimColor: 0xd8f4ff, rimStrength: name === 'slime_body' ? 0.3 : 0, glint: name === 'slime_body' ? 0.92 : 0 });
      this.flesh.add(mesh);
      return mesh;
    };
    this.skin = part('slime_body');
    // Drawn the way anime draws a figure over a painted background, so it is found at a glance: a flat
    // clear colour that the trees' shade does not dim (it takes no shadows, and has a little light of
    // its own), a bright rim, a wet shine and a heavy line. The grass lies down for it as well (forest.ts).
    this.skin.castShadow = true;
    this.skin.receiveShadow = false;
    setFillLight(this.skin, 0.16);
    this.ink = attachInkOutline(this.skin, 0.012, 0x1b1412, 0);
    this.face = part('slime_face');
    const paint = this.face.material as THREE.MeshToonMaterial;
    paint.polygonOffset = true;
    paint.polygonOffsetFactor = paint.polygonOffsetUnits = -2;
    this.setColour(BLUE);
    this.flesh.matrixAutoUpdate = false;
    this.object.name = 'Slime';
    this.object.add(this.flesh);
    this.body = { x: 0, y: 0, z: 0, vx: 0, vz: 0, radius: SIZE.radius * scale, height: SIZE.height * scale };
    this.pose();
  }

  /** Null when the model is missing. */
  static async make(scale = 1, events: SlimeEvents = {}): Promise<Slime | null> {
    const source = await loadModel();
    return source ? new Slime(source, scale, events) : null;
  }

  setColour(colour: THREE.ColorRepresentation): void {
    (this.skin.material as THREE.MeshToonMaterial).color.set(colour);
  }

  /** 1 is solid. See-through it goes without its ink, which is a dark shell that would show through it. */
  setOpacity(opacity: number): void {
    const m = this.skin.material as THREE.MeshToonMaterial;
    m.opacity = opacity;
    if (m.transparent !== opacity < 1) {
      m.transparent = opacity < 1;
      m.needsUpdate = true;
    }
    this.ink.visible = opacity >= 1;
  }

  placeAt(x: number, z: number, yaw = 0): void {
    Object.assign(this.body, { x, z, y: 0, vx: 0, vz: 0 });
    this.yaw = this.heading = yaw;
    this.air = 0;
    this.airborne = false;
    this.fall = null;
    this.push.set(0, 0);
    this.pose();
  }

  get busy(): boolean {
    return this.act !== 'idle';
  }

  /** `reach` stretches or shortens a leap: 1 is its own length. */
  play(act: SlimeAct, reach = 1): void {
    this.act = act;
    this.time = this.lapped = 0;
    this.reach = reach;
    if (LEAPS[act]) this.fall = null;
    else if (this.airborne) {
      // Its leap is over in the air: from here it falls, and it has not landed yet.
      this.airborne = false;
      this.fall ??= 0;
    }
  }

  /** Struck from this direction (a unit vector the way the blow goes). */
  struck(x: number, z: number, strength = 1): void {
    this.play('hurt');
    // (How far it is sent goes against its size. Its wobble does not: that is the blow, whatever it weighs.)
    const flung = strength / this.sized;
    if (this.fall !== null || this.air > 0.03) this.fall = KNOCK * flung;
    this.push.set(x, z).multiplyScalar(2.6 * flung);
    this.tall.speed -= 7 * strength;
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    this.ahead.speed += (x * sin + z * cos) * 7 * strength;
    this.aside.speed += (x * cos - z * sin) * 7 * strength;
  }

  /** Its lunge has met him: it goes no further, flattens on him and is thrown back. */
  bounce(): void {
    this.reach = 0;
    this.push.set(-Math.sin(this.yaw), -Math.cos(this.yaw)).multiplyScalar(1.6);
    this.tall.speed -= 6;
  }

  /** Shoved aside by something walking into it. */
  nudge(x: number, z: number, dt: number): void {
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    this.ahead.speed += (x * sin + z * cos) * 22 * dt;
    this.aside.speed += (x * cos - z * sin) * 22 * dt;
  }

  update(dt: number, level: Level): void {
    if (dt <= 0) return; // (two frames drawn in the same instant: nothing has happened)
    dt /= Math.sqrt(this.sized); // (its own time: slower big, quicker small)
    this.time += dt;
    this.clock += dt;
    if (this.time >= SECONDS[this.act]) this.play('idle');
    const t = this.time;

    // ----- What the act asks of the body and the face -----
    let tall = 1 + 0.018 * Math.sin(this.clock * 2.3); // breathing
    let ahead = 0;
    let aside = 0;
    let look: SlimeFace = this.mood;
    let [eyeSide, eyeUp] = this.eyes();
    const leap = LEAPS[this.act];
    if (this.act === 'look') {
      const side = over(t, 0.15, 0.4) * (1 - over(t, 1.1, 1.4)) - over(t, 1.15, 1.45) * (1 - over(t, 2.2, 2.5));
      eyeSide = side;
      eyeUp = 0.4 * Math.abs(side);
      aside = 0.12 * side;
      look = 'curious';
    } else if (this.act === 'hop') {
      ahead = t < leap!.up ? -0.1 : 0.12 * (1 - over(t, 0.5, 0.75));
    } else if (this.act === 'notice') {
      look = t < 0.8 ? 'surprised' : 'curious';
      ahead = -0.14 * (1 - over(t, 0.45, 0.8));
    } else if (this.act === 'happy') {
      // Bobbing from side to side.
      const bob = over(t, 0, 0.15) * (1 - over(t, 1.2, 1.5));
      tall += 0.13 * Math.sin(t * 17) * bob;
      aside = 0.2 * Math.sin(t * 8.5) * bob;
      look = 'happy';
    } else if (this.act === 'lunge') {
      look = t < 1.15 ? 'angry' : this.mood;
      // Drawn down and back, trembling, and then let go.
      ahead = t < leap!.up ? -0.3 * over(t, 0.05, 0.4) : 0.34 * (1 - over(t, 0.95, 1.2));
      if (t < leap!.up) aside = 0.05 * Math.sin(t * 60) * over(t, 0.25, 0.5);
    } else if (this.act === 'hurt') {
      look = 'hurt';
      // Flat, and then a little taller than it is, so that the spring throws it up past its own height. (Held low
      // for the whole of it, it filled slowly like something with a leak.)
      tall += t < 0.1 ? -0.14 : 0.1 * (1 - over(t, 0.3, 0.6));
    } else if (this.act === 'sleep') {
      look = 'asleep';
      tall = lerp(1, 0.8, over(t, 0, 1.2)) + 0.035 * Math.sin(this.clock * 1.25);
      eyeSide = eyeUp = 0;
    } else if (this.act === 'drink') {
      // Over the edge with its front in the water, drawing it in: it swells as it does.
      const on = over(t, 0, 0.5) * (1 - over(t, 4.2, 4.7));
      ahead = 0.42 * on;
      tall = 1 - 0.13 * on + 0.06 * Math.sin(t * 7.5) * on;
      look = t < 4.3 ? 'sipping' : 'happy';
      if (on > 0.9) this.full = Math.min(1, this.full + dt * 0.3);
      if (on > 0.9 && t - this.lapped > 0.6) {
        this.lapped = t;
        this.events.lap?.(this, this.mouth());
      }
    } else if (this.act === 'eat') {
      // Back, wide open, over it; and then a swallow goes down.
      ahead = t < 0.4 ? -0.16 * over(t, 0, 0.3) : 0.46 * over(t, 0.4, 0.62) * (1 - over(t, 0.85, 1.1));
      look = t < 0.8 ? 'gulping' : 'happy';
      if (t > 0.85) tall += 0.14 * Math.sin((t - 0.85) * 15) * Math.exp(-(t - 0.85) * 3.2);
      if (!this.lapped && t > 0.62) {
        this.lapped = t;
        this.events.bite?.(this);
      }
    } else if (this.act === 'wake') {
      look = t < 0.35 ? 'asleep' : t < 0.95 ? 'surprised' : 'curious';
      tall = t < 0.35 ? 0.85 : 1 + 0.2 * (1 - over(t, 0.6, 1));
    }

    // ----- A leap: down, up long and thin, and down flat -----
    let along = 0;
    // How much of this moment it is off the ground, so that it goes as far at any frame rate.
    if (leap) along = ((leap.length * this.stride * this.reach) / (leap.down - leap.up)) * clamp((Math.min(t, leap.down) - Math.max(t - dt, leap.up)) / dt, 0, 1);
    if (leap) {
      const flying = t >= leap.up && t < leap.down;
      if (t < leap.up) tall = lerp(1, this.act === 'lunge' ? 0.58 : this.act === 'hop' ? 0.74 : 0.88, over(t, 0, leap.up * 0.8));
      if (flying) {
        const u = (t - leap.up) / (leap.down - leap.up);
        this.air = 4 * leap.height * this.scale * u * (1 - u);
        tall = 1.16 - 0.14 * Math.sin(Math.PI * u);
        if (!this.airborne) {
          this.airborne = true;
          this.tall.speed += 4;
          this.events.leap?.(this);
        }
      }
    }
    if (this.airborne && (!leap || t >= leap.down)) {
      this.airborne = false;
      if (leap) this.air = 0; // (it is down, and not just above the ground)
      const weight = clamp((leap?.height ?? 0.1) / 0.32, 0, 1);
      this.tall.speed -= 4.5 + 4 * weight;
      this.events.land?.(this, weight);
    }
    if (this.fall !== null) {
      // Cut short in the air, by a blow: on up a little, and down.
      this.air = Math.max(0, this.air + this.fall * dt - (GRAVITY / 2) * dt * dt);
      this.fall -= GRAVITY * dt;
      if (this.air <= 0) {
        this.fall = null;
        this.tall.speed -= 6;
        this.events.land?.(this, 0.7);
      }
    } else if (!this.airborne) this.air = Math.max(0, this.air - 2.4 * dt);

    // ----- Over the ground -----
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const drag = this.fall !== null ? DRAG.air : DRAG.ground;
    const spent = (1 - Math.exp(-drag * dt)) / (drag * dt);
    this.body.vx = sin * along + this.push.x * spent;
    this.body.vz = cos * along + this.push.y * spent;
    this.push.multiplyScalar(Math.exp(-drag * dt));
    if (Math.hypot(this.body.vx, this.body.vz) > 0.01) moveBody(this.body, level, dt);
    // It turns on the ground, and only a little in the air.
    if (this.act !== 'sleep') {
      const turn = turnTo(this.yaw, this.heading) * (1 - Math.exp(-(this.airborne || this.fall !== null ? 1.5 : 7) * dt));
      this.yaw += turn;
      aside -= clamp(turn / Math.max(dt, 1e-4), -4, 4) * 0.025;
    }

    // ----- The spring. In short steps, so it does the same at any frame rate -----
    for (let left = dt; left > 1e-5; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      for (const [s, want, stiff, damp] of [
        [this.tall, tall, STIFF, DAMP],
        [this.ahead, ahead, STIFF * 0.6, DAMP * 0.8],
        [this.aside, aside, STIFF * 0.6, DAMP * 0.8],
      ] as const) {
        s.speed += ((want - s.at) * stiff - s.speed * damp) * h;
        s.at += s.speed * h;
      }
    }
    this.tall.at = clamp(this.tall.at, HEIGHT.least, HEIGHT.most);
    this.ahead.at = clamp(this.ahead.at, -0.5, 0.5);
    this.aside.at = clamp(this.aside.at, -0.5, 0.5);

    if (this.act !== 'drink') this.full = Math.max(0, this.full - dt / 45);
    this.express(dt, this.forcedFace ?? look, eyeSide, eyeUp);
    this.pose();
  }

  /** Which way the eyes turn to see `gaze`, each -1..1. */
  private eyes(): [side: number, up: number] {
    if (!this.gaze) return [0, 0];
    const [dx, dz] = [this.gaze.x - this.body.x, this.gaze.z - this.body.z];
    const off = turnTo(this.yaw, Math.atan2(dx, dz));
    const up = Math.atan2(this.gaze.y - this.body.y - 0.15 * this.scale, Math.max(0.4, Math.hypot(dx, dz)));
    return [clamp(off / 0.8, -1, 1), clamp(up / 0.7, -1, 1)];
  }

  private express(dt: number, look: SlimeFace, side: number, up: number): void {
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.blink = 0.15;
      this.nextBlink = Math.random() < 0.2 ? 0.3 : 1.8 + Math.random() * 3.6; // now and then twice running
    }
    this.blink = Math.max(0, this.blink - dt);

    const want: Partial<Record<Key, number>> = SLIME_FACES[look];
    const morph = this.face.morphTargetInfluences!;
    const names = this.face.morphTargetDictionary!;
    let far = 1;
    for (const key of Object.keys(names) as Key[]) {
      if (key === 'look_side' || key === 'look_up') continue;
      const now = this.weights.get(key) ?? 0;
      const next = now + ((want[key] ?? 0) - now) * (1 - Math.exp(-(look === 'hurt' || look === 'surprised' ? 34 : 15) * dt));
      this.weights.set(key, next);
      morph[names[key]] = next;
      const strong = STRONG[key];
      if (strong !== undefined) far = Math.min(far, lerp(1, strong, next));
    }
    // A blink shuts whatever the eyes are doing, unless they are shut or screwed up already.
    const shut = Math.max(this.weights.get('happy') ?? 0, this.weights.get('hurt') ?? 0, this.weights.get('blink') ?? 0);
    const lid = this.blink > 0 ? Math.sin((Math.PI * this.blink) / 0.15) * (1 - shut) : 0;
    if (lid > 0) {
      for (const key of ['wide', 'angry'] as const) morph[names[key]] *= 1 - lid;
      morph[names.blink] = Math.max(morph[names.blink], lid);
    }
    for (const [key, to] of [['look_side', side], ['look_up', up]] as const) {
      const now = this.weights.get(key) ?? 0;
      const next = now + (to - now) * (1 - Math.exp(-12 * dt));
      this.weights.set(key, next);
      morph[names[key]] = next * far;
    }
  }

  private pose(): void {
    const { x, y, z } = this.body;
    this.object.position.set(x, y + this.air, z);
    this.object.rotation.y = this.yaw;
    const big = this.scale * (1 + 0.13 * this.full);
    const h = this.tall.at * big;
    const w = big / Math.sqrt(this.tall.at);
    // Scaled, and sheared so the base stays where it is and the top leans.
    this.flesh.matrix.set(w, this.aside.at * h, 0, 0, 0, h, 0, 0, 0, this.ahead.at * h, w, 0, 0, 0, 0, 1);
    this.flesh.matrixWorldNeedsUpdate = true;
  }

  /** Where its mouth is, as drawn. */
  mouth(): THREE.Vector3 {
    this.object.updateMatrixWorld(true);
    return this.flesh.localToWorld(new THREE.Vector3(0, 0.13, 0.25));
  }

  contacts(): Contact[] {
    this.object.updateMatrixWorld(true);
    return [{ name: 'base', at: new THREE.Vector3().setFromMatrixPosition(this.flesh.matrixWorld), down: !this.airborne && this.air <= 0 }];
  }

  /** For the lab and for checks. */
  measure() {
    const round = (n: number) => Math.round(n * 1000) / 1000;
    const face = Object.fromEntries(Object.entries(this.face.morphTargetDictionary!).map(([k, i]) => [k, round(this.face.morphTargetInfluences![i])]).filter(([, v]) => v !== 0));
    return { act: this.act, time: round(this.time), tall: round(this.tall.at), ahead: round(this.ahead.at), aside: round(this.aside.at), air: round(this.air), x: round(this.body.x), z: round(this.body.z), face };
  }
}

// ---------------------------------------------------------------------------------------------
// Slimes in the woods
// ---------------------------------------------------------------------------------------------

/** Where each lives, from the hero's first steps: one by the yard, the others further along and behind. */
const HOMES = [
  { x: 9, z: 3.6, scale: 1, asleep: false },
  { x: 17, z: -3.2, scale: 0.8, asleep: false },
  { x: 21, z: 1.4, scale: 1.12, asleep: true },
  // A young one, small enough to be picked up (the baked move was made for one 33 cm across: docs/baked-uses.md).
  { x: 12, z: 0.6, scale: 0.6, asleep: false },
];
const NOTICE = 5.5;
const FORGET = 9.5;
/** It keeps this far from the hero: no nearer than the first, and follows past the second. */
const NEAR = 1.35;
const FAR = 2.6;
/** How far from home it will go. */
const ROAM = 5;
const TETHER = 13;
/** Angry: it lunges from this far, a lunge takes this much of the hero's health (he has 100), and it waits this long between. */
const LUNGES = 1.9;
const HARM = 12;
const BETWEEN = 2.2;

interface Mind {
  slime: Slime;
  home: THREE.Vector2;
  wait: number;
  aware: boolean;
  /** Seconds left of keeping away after a blow. */
  wary: number;
  /** Seconds spent beside a hero who does it no harm. */
  trust: number;
  goal: THREE.Vector2 | null;
  hops: number;
  needs: Needs | null;
  /** Held for the hero (Herd.hold). */
  held: 'waiting' | 'carried' | null;
  temper: Temper;
  /** This lunge has met him already (or missed). */
  dealt: boolean;
  /** Seconds before it lunges again. */
  cool: number;
}

export function createSlimes(level: Level, middle: { x: number; z: number }, events: SlimeEvents, wants?: Wants): Herd<Slime> {
  const minds: Mind[] = [];
  const list: Slime[] = [];
  void (async () => {
    for (const home of HOMES) {
      const slime = await Slime.make(home.scale, events);
      if (!slime) return;
      const at = new THREE.Vector2(middle.x + home.x, middle.z + home.z);
      // (Room is made for it if something stands there.)
      for (let i = 0; i < 40 && blocked(level, at.x, at.y, 0, slime.body); i++) {
        at.set(middle.x + home.x + Math.cos(i * 2.4) * 0.25 * Math.sqrt(i + 1) * 1.6, middle.z + home.z + Math.sin(i * 2.4) * 0.25 * Math.sqrt(i + 1) * 1.6);
      }
      slime.placeAt(at.x, at.y, Math.random() * 6.3);
      if (home.asleep) slime.play('sleep');
      level.group.add(slime.object);
      list.push(slime);
      minds.push({ slime, home: at, wait: 1 + Math.random() * 2, aware: false, wary: 0, trust: 0, goal: null, hops: 0, held: null, temper: new Temper(TEMPERS.slime), dealt: false, cool: 0, needs: wants ? new Needs(wants, { reach: 0.3 * home.scale, radius: 0.27, low: 0.1, high: 0.3 }) : null });
    }
  })();

  const eyesOn = new THREE.Vector3();
  /** Turn, and once facing it, hop. */
  const hopToward = (m: Mind, x: number, z: number, reach = 1) => {
    const { slime } = m;
    slime.heading = Math.atan2(x - slime.body.x, z - slime.body.z);
    if (Math.abs(turnTo(slime.yaw, slime.heading)) > 0.5) return;
    slime.play('hop', reach);
  };

  const think = (m: Mind, dt: number, hero: { x: number; y: number; z: number; vx: number; vz: number; radius: number }) => {
    const { slime } = m;
    const [dx, dz] = [hero.x - slime.body.x, hero.z - slime.body.z];
    const distance = Math.hypot(dx, dz);
    const speed = Math.hypot(hero.vx, hero.vz);
    const toward = Math.atan2(dx, dz);
    m.wary = Math.max(0, m.wary - dt);
    m.wait -= dt;
    m.cool = Math.max(0, m.cool - dt);
    m.needs?.tick(dt, slime.body);
    m.temper.tick(dt, distance);

    // In the air in a lunge: what it lands on is hit, once.
    if (slime.act === 'lunge' && !m.dealt && slime.time > LEAPS.lunge!.up && distance < slime.body.radius + hero.radius + 0.15) {
      m.dealt = true;
      const far = distance || 1;
      // (The gift: one made big lands harder, one made small hardly at all.)
      if (hitHero({ from: 'slime', x: hero.x, y: hero.y + 0.9, z: hero.z, dx: dx / far, dz: dz / far, harm: HARM * slime.sized, throws: false }) === 'hit') {
        m.temper.landed();
        slime.bounce();
      }
    }
    if (m.temper.angry && slime.act !== 'sleep') {
      m.aware = true;
      m.needs?.cancel();
      m.goal = null;
      slime.mood = 'angry';
      slime.gaze = eyesOn.set(hero.x, hero.y + 1.2, hero.z).clone();
      if (slime.busy || distance > FORGET + 4) return;
      slime.heading = toward;
      if (distance < LUNGES && m.cool <= 0) {
        if (Math.abs(turnTo(slime.yaw, toward)) > 0.3) return;
        slime.play('lunge', clamp((distance - hero.radius) / (LEAPS.lunge!.length * slime.stride), 0.5, 1.3));
        m.dealt = false;
        m.cool = BETWEEN + Math.random() * 0.8;
      } else if (distance >= LUNGES * 0.8) hopToward(m, hero.x, hero.z, clamp((distance - 1.2) / 0.62, 0.5, 1.4));
      return;
    }

    if (slime.act === 'sleep') {
      // Footsteps wake it: a run from further off than a walk.
      if (distance < (speed > 3 ? 4 : speed > 0.3 ? 1.9 : 0.8)) {
        slime.play('wake');
        m.aware = true;
        m.wait = 0.5;
      }
      return;
    }
    const ahead = Math.cos(turnTo(slime.yaw, toward));
    if (!m.aware && slime.act !== 'hurt' && distance < (ahead > -0.2 ? NOTICE : 2)) {
      m.aware = true;
      m.trust = 0;
      m.goal = null;
      if (!slime.busy || slime.act === 'look') {
        slime.heading = toward;
        slime.play('notice');
        m.wait = 0.7;
      }
    }
    if (m.aware && distance > FORGET) {
      m.aware = false;
      m.wait = 1.5;
    }
    slime.mood = m.wary > 0 ? 'worried' : m.aware ? 'curious' : 'calm';
    slime.gaze = m.aware ? eyesOn.set(hero.x, hero.y + 1.4, hero.z).clone() : null;
    if (slime.act === 'drink' || slime.act === 'eat') {
      if (slime.time + dt >= SECONDS[slime.act]) m.needs?.over();
      return;
    }
    if (slime.busy) return;

    if (m.aware) {
      m.needs?.cancel();
      slime.heading = toward;
      m.trust = distance < FAR + 0.6 && speed < 2.2 && m.wary <= 0 ? m.trust + dt : 0;
      const rushed = speed > 3 && distance < 2.6 && dx * hero.vx + dz * hero.vz < 0;
      if (m.wary > 0 || rushed || distance < NEAR) {
        if (distance < (m.wary > 0 ? 6 : 3)) hopToward(m, slime.body.x - dx, slime.body.z - dz, m.wary > 0 || rushed ? 1.5 : 0.7);
      } else if (m.trust > 3.5) {
        slime.play('happy');
        m.trust = -4;
      } else if (distance > FAR && m.wait <= 0 && Math.hypot(hero.x - m.home.x, hero.z - m.home.y) < TETHER) {
        hopToward(m, hero.x, hero.z, clamp((distance - NEAR) / 1.2, 0.4, 1.25));
        if (slime.act === 'hop') m.wait = 1 + Math.random() * 0.5;
      }
      return;
    }

    const errand = m.needs?.think(slime.body, hero, NOTICE + 1);
    if (errand) {
      m.goal = null;
      const to = follow(errand, slime.body);
      if (to.last && to.left < 0.08) {
        slime.heading = errand.face;
        if (Math.abs(turnTo(slime.yaw, slime.heading)) < 0.1) slime.play(errand.kind);
      } else hopToward(m, to.x, to.z, clamp(to.left / (0.62 * slime.stride), 0.1, 1.2));
      return;
    }

    // By itself: a few hops somewhere near home, then a while looking about.
    if (m.goal) {
      const left = Math.hypot(m.goal.x - slime.body.x, m.goal.y - slime.body.z);
      if (left < 0.4 || m.hops <= 0) {
        m.goal = null;
        m.wait = 1.2 + Math.random() * 3;
      } else {
        hopToward(m, m.goal.x, m.goal.y, clamp(left / 0.62, 0.4, 1));
        if (slime.act === 'hop') m.hops--;
      }
    } else if (m.wait <= 0) {
      const pick = Math.random();
      if (pick < 0.3) {
        slime.play('look');
        m.wait = SECONDS.look + 0.6;
      } else if (pick < 0.36) {
        slime.play('happy');
        m.wait = SECONDS.happy + 0.6;
      } else {
        const [turn, out] = [Math.random() * Math.PI * 2, ROAM * Math.sqrt(Math.random())];
        const goal = new THREE.Vector2(m.home.x + Math.cos(turn) * out, m.home.y + Math.sin(turn) * out);
        if (!blocked(level, goal.x, goal.y, 0, slime.body)) {
          m.goal = goal;
          m.hops = 3 + Math.floor(Math.random() * 4);
        }
      }
    }
  };

  const inSight: Herd['inSight'] = [];
  return {
    list,
    inSight,
    needsOf: (one) => minds.find((m) => (m.slime as unknown) === one)?.needs ?? null,
    update: (dt, hero) => {
      if (dt <= 0) return;
      for (const m of minds) {
        const { slime } = m;
        // Far off among the trees it is neither seen nor missed.
        slime.object.visible = Math.hypot(slime.body.x - hero.x, slime.body.z - hero.z) < 45;
        if (!slime.object.visible) continue;
        if (m.held === 'carried') continue; // (in his arms: the game places it)
        if (m.held === 'waiting') {
          // Still, and watching him come.
          slime.heading = Math.atan2(hero.x - slime.body.x, hero.z - slime.body.z);
          slime.mood = 'curious';
          slime.gaze = eyesOn.set(hero.x, hero.y + 1.4, hero.z).clone();
          if (slime.act === 'hop' || slime.act === 'lunge') slime.play('idle');
          slime.update(dt, level);
          continue;
        }
        think(m, dt, hero);
        slime.update(dt, level);
        giveWay(slime, hero, level, dt);
      }
      placesOf(list, hero, inSight);
    },
    find: (x, z, facing, reach) => meet(list, x, z, facing, reach),
    hold: (slime, state) => {
      const m = minds.find((one) => one.slime === slime);
      if (!m) return;
      const was = m.held;
      m.held = state;
      m.goal = null;
      m.needs?.cancel();
      // Set down again: it knows him now, and is glad of it.
      if (was === 'carried' && !state) {
        Object.assign(m, { aware: true, wary: 0, trust: 0, wait: 1.6 });
        slime.play('happy');
      }
    },
    strike: (slime, direction, strength) => {
      slime.struck(direction.x, direction.y, strength);
      const m = minds.find((one) => one.slime === slime)!;
      m.needs?.cancel();
      m.aware = true;
      m.goal = null;
      m.cool = Math.max(m.cool, 0.9); // (it gets its breath back before it comes at him)
      if (m.temper.provoke()) showAnger({ x: slime.body.x, y: slime.body.y + 0.75 * slime.scale, z: slime.body.z });
    },
  };
}
