/**
 * A person: somebody other than the hero, made from the hero's own body (docs/people.md).
 *
 * The plan (docs/game-plan.md, "The people") has everyone share one body and one face, told apart by clothes, hair
 * and colours. This file is the pilot of that: the same skinned body (`armour/set_hero_base.glb`), another painted
 * outfit laid on it, a hair style and colours from the one palette (public/assets/palettes.json), and the hero's own
 * baked moves played on it. What twenty of them cost is measured by scripts/runs/people-cost.js.
 *
 * A person can:
 * - stand and breathe (the hero's baked standing, `idle upright`), and blink by a clock of their own;
 * - turn head and chest to watch a point (`watch`), and turn the whole body to face one (`face`);
 * - walk a short path with the hero's baked walk (`walkTo`), and step back without turning round (`stepBack`);
 * - do a short act over the standing (`act`: flinch, peer, think);
 * - show a mark over the head, drawn on a canvas, with no words (`mark`: ! ? a heart, a sweat drop, a coin).
 *
 * What shares what: every person shares the body's points, its ink line's points, the moves, and (by outfit and by
 * hair style) the pictures. Each has bones, two materials (body and hair) and a hair's ink line of their own.
 *
 * NOT the hero's animator (hero/heroAnimator.ts). That one is made from the hero's own file with the first hero's
 * skeleton refitted, has the body put on it by `Equipment`, which needs the built-in hero (`HeroRig3D`) for its
 * sockets, and keeps speeds in the module (`setClipSpeed`, `GAIT_SPEED`). A person has a plain mixer on the body
 * file's own bones, as the creation screen and the move stage have: no feet held to the ground, no joining by
 * inertia, no keeping clear of the body, no hands that reach.
 */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createGlbLoader } from '../../engine3d/glbLoader';
import { attachInkOutline, createToonMaterial } from '../../engine3d/toonMaterial';
import { fetchAsset } from '../assets';
import { bakedClip, loadBakedMove } from '../hero/bakedMoves';
import { hairMeshFor, hairPlace, type HeroHairMesh } from '../hero/heroHairMesh';
import { loadPalette, OUTFIT_BODY, wearOwnLook } from '../hero/heroLook';
import { tidySkinWeights } from '../hero/skinWeights';

/** How a person looks: a painted outfit (public/assets/outfits/), a hair style (public/assets/hero/hair/), and colours by their names in the palette. */
export interface PersonLook {
  outfit: string;
  hairStyle: string;
  hair: string;
  eyes: string;
  skin: string;
}

/** The marks a person can show over the head. `astonish` is the startle drawn with rays, for something enormous. */
export type MarkKind = 'startle' | 'ask' | 'heart' | 'sweat' | 'coin' | 'astonish';
export const MARKS: readonly MarkKind[] = ['startle', 'ask', 'heart', 'sweat', 'coin', 'astonish'];

/** Short acts played over the standing, each a baked move of the hero's. */
const ACTS = { flinch: 'combat hit', peer: 'look far', think: 'think' } as const;
export type ActName = keyof typeof ACTS;
/** How much of each act is laid over the standing: a flinch is a share of a blow taken, not the whole of it. */
const ACT_SHARE: Record<ActName, number> = { flinch: 0.55, peer: 1, think: 1 };
/** How long of each act is played, in seconds (the whole of it when longer than the move). */
const ACT_SECONDS: Record<ActName, number> = { flinch: 0.7, peer: 99, think: 99 };

/** Looks to make a crowd from, in the lab and in the cost run: the outfits a villager could wear, varied hair and colours. */
export const CROWD_LOOKS: readonly PersonLook[] = [
  { outfit: 'villager_b', hairStyle: 'vroid_e', hair: 'grey-black', eyes: 'grey', skin: 'tan' },
  { outfit: 'villager_a', hairStyle: 'vroid_female', hair: 'chestnut', eyes: 'green', skin: 'fair' },
  { outfit: 'farmer', hairStyle: 'vroid_d', hair: 'dark blond', eyes: 'blue', skin: 'light' },
  { outfit: 'woodcutter', hairStyle: 'shaggy', hair: 'black', eyes: 'dark brown', skin: 'brown' },
  { outfit: 'hero_everyday', hairStyle: 'vroid_shino', hair: 'copper', eyes: 'hazel', skin: 'warm' },
  { outfit: 'villager_a', hairStyle: 'vroid_g', hair: 'ash brown', eyes: 'grey-blue', skin: 'deep' },
  { outfit: 'villager_b', hairStyle: 'vroid_f', hair: 'auburn', eyes: 'amber', skin: 'light' },
  { outfit: 'farmer', hairStyle: 'vroid_fumiriya', hair: 'light brown', eyes: 'brown', skin: 'tan' },
];
/** The peddler (people/visitor.ts): a red waistcoat, grey-black hair, a weathered skin. */
export const PEDDLER: PersonLook = CROWD_LOOKS[0];

// ----- What every person shares -----

interface Template {
  root: THREE.Object3D;
  has: (bone: string) => boolean;
}
let template: Promise<Template | null> | null = null;
/** The body, read once: its weights tidied and its ink line made, so that every copy shares the points of both. */
function bodyTemplate(): Promise<Template | null> {
  template ??= (async () => {
    const buffer = await fetchAsset(`armour/set_${OUTFIT_BODY}.glb`);
    if (!buffer) return null;
    const root = (await createGlbLoader().parseAsync(buffer, '')).scene;
    root.updateMatrixWorld(true);
    const meshes: THREE.SkinnedMesh[] = [];
    const bones = new Set<string>();
    root.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
      if ((o as THREE.Bone).isBone) bones.add(o.name);
    });
    if (!meshes.length) return null;
    for (const m of meshes) {
      tidySkinWeights(m); // (before the line copies the weights)
      // The same line as round the hero (equipment.ts `setBody`), measured in the body's own scale.
      attachInkOutline(m, 0.0095 / Math.max(m.getWorldScale(new THREE.Vector3()).x, 0.05), 0x1b1412, 0.045);
    }
    return { root, has: (bone: string) => bones.has(bone) };
  })();
  return template;
}

const clips = new Map<string, Promise<THREE.AnimationClip | null>>();
/** One of the hero's baked moves as a clip, made once for everybody. */
function clipOf(file: string, has: (bone: string) => boolean): Promise<THREE.AnimationClip | null> {
  let clip = clips.get(file);
  if (!clip) {
    clip = loadBakedMove(file).then((move) => {
      if (!move) return null;
      const made = bakedClip(move, file, has);
      made.userData = { speed: move.speed };
      return made;
    });
    clips.set(file, clip);
  }
  return clip;
}

// ----- The marks, drawn once each -----

const markTextures = new Map<MarkKind, THREE.CanvasTexture>();
const INK = '#1b1412';
function drawMark(kind: MarkKind): THREE.CanvasTexture {
  const had = markTextures.get(kind);
  if (had) return had;
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const c = canvas.getContext('2d')!;
  c.lineJoin = c.lineCap = 'round';
  const inked = (fill: string, width = 9) => {
    c.strokeStyle = INK;
    c.lineWidth = width;
    c.stroke();
    c.fillStyle = fill;
    c.fill();
  };
  /** The stroke of an exclamation: a bar that narrows downward, and its dot. */
  const bang = (x: number, lean: number, fill: string) => {
    c.save();
    c.translate(x, 64);
    c.rotate(lean);
    c.beginPath();
    c.moveTo(-13, -46);
    c.lineTo(13, -46);
    c.lineTo(6, 14);
    c.lineTo(-6, 14);
    c.closePath();
    inked(fill);
    c.beginPath();
    c.arc(0, 36, 9.5, 0, Math.PI * 2);
    inked(fill);
    c.restore();
  };
  if (kind === 'startle') bang(64, 0.1, '#ffd23c');
  else if (kind === 'astonish') {
    // Rays round it, as a drawn shock has.
    c.strokeStyle = INK;
    c.lineWidth = 5;
    for (let k = 0; k < 9; k++) {
      const a = Math.PI + (k / 8) * Math.PI;
      c.beginPath();
      c.moveTo(64 + Math.cos(a) * 50, 70 + Math.sin(a) * 50);
      c.lineTo(64 + Math.cos(a) * 61, 70 + Math.sin(a) * 61);
      c.stroke();
    }
    bang(46, -0.12, '#ff7a2e');
    bang(82, 0.14, '#ff7a2e');
  } else if (kind === 'ask') {
    // The hook of a question mark as one thick line, inked first and then filled, and its dot.
    const hook = () => {
      c.beginPath();
      c.moveTo(40, 44);
      c.bezierCurveTo(40, 8, 92, 8, 90, 42);
      c.bezierCurveTo(89, 62, 64, 60, 64, 84);
    };
    hook();
    c.strokeStyle = INK;
    c.lineWidth = 27;
    c.stroke();
    hook();
    c.strokeStyle = '#f4f1e8';
    c.lineWidth = 14;
    c.stroke();
    c.beginPath();
    c.arc(64, 108, 9.5, 0, Math.PI * 2);
    inked('#f4f1e8');
  } else if (kind === 'heart') {
    c.beginPath();
    c.moveTo(64, 108);
    c.bezierCurveTo(8, 70, 18, 20, 48, 22);
    c.bezierCurveTo(58, 23, 64, 32, 64, 40);
    c.bezierCurveTo(64, 32, 70, 23, 80, 22);
    c.bezierCurveTo(110, 20, 120, 70, 64, 108);
    c.closePath();
    inked('#e8485c');
    c.beginPath();
    c.ellipse(44, 44, 7, 11, -0.6, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,.75)';
    c.fill();
  } else if (kind === 'sweat') {
    c.beginPath();
    c.moveTo(64, 14);
    c.bezierCurveTo(74, 44, 98, 60, 98, 82);
    c.bezierCurveTo(98, 102, 82, 114, 64, 114);
    c.bezierCurveTo(46, 114, 30, 102, 30, 82);
    c.bezierCurveTo(30, 60, 54, 44, 64, 14);
    c.closePath();
    inked('#7fc4ee');
    c.beginPath();
    c.ellipse(50, 84, 6, 12, 0.3, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,.8)';
    c.fill();
  } else {
    // A coin: a rim, a face, and a square hole as an old coin has (no letter on it).
    c.beginPath();
    c.arc(64, 64, 46, 0, Math.PI * 2);
    inked('#e9b93c');
    c.beginPath();
    c.arc(64, 64, 34, 0, Math.PI * 2);
    c.strokeStyle = '#a8761c';
    c.lineWidth = 5;
    c.stroke();
    c.beginPath();
    c.rect(53, 53, 22, 22);
    inked('#fff3c4', 6);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.name = `mark:${kind}`;
  markTextures.set(kind, texture);
  return texture;
}

// ----- A person -----

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (k: number) => k * k * (3 - 2 * k);
const UP = new THREE.Vector3(0, 1, 0);
/** How the turn of a look is shared out up the back: together they make the whole of it. */
const LOOK_SHARES: Array<[RegExp, number]> = [[/Spine1$/, 0.14], [/Spine2$/, 0.2], [/Neck$/, 0.24], [/Head$/, 0.42]];
/** Furthest the head turns from the way the body faces, in radians (80 degrees: further, and the body turns). */
const LOOK_MOST = 1.4;
/** Past this the body turns to help, while standing. */
const BODY_TURNS_AT = 0.85;
const TURN_RATE = 2.4;
/** Fastest the head comes round on the body, radians a second (260 degrees). */
const LOOK_FASTEST = 4.5;
const WALK_FADE = 0.25;

export class Person {
  /** At the feet, on the ground; the body faces +z when `yaw` is 0. Add it to the scene. */
  readonly group = new THREE.Group();
  x = 0;
  z = 0;
  /** The way the body faces: 0 toward +z, a quarter turn toward +x. */
  yaw = 0;
  /** How fast a path is walked, metres a second. The walk as made goes at `walkMade`; it is played faster or slower to match. */
  pace = 1.25;
  /** Triangles of body, hair and their two ink lines. */
  triangles = 0;
  hair: HeroHairMesh | null = null;
  readonly bones = new Map<string, THREE.Bone>();
  /** The eyelids, 0 open to 1 shut. */
  readonly lid = { value: 0 };

  private mixer: THREE.AnimationMixer;
  private stand: THREE.AnimationAction | null = null;
  private walk: THREE.AnimationAction | null = null;
  private acts = new Map<ActName, THREE.AnimationAction>();
  walkMade = 1.7;
  private walking = 0;
  private path: Array<{ x: number; z: number }> = [];
  private back: { dx: number; dz: number; left: number; speed: number } | null = null;
  private facing: number | null = null;
  private watched: THREE.Vector3 | null = null;
  private look = 0;
  private acting: { name: ActName; action: THREE.AnimationAction; time: number; seconds: number } | null = null;
  private actShare = 0;
  private sprite: THREE.Sprite;
  private marked: { kind: MarkKind; time: number; seconds: number; size: number } | null = null;
  private blinkIn: number;
  private blink = -1;
  private chance: () => number;
  private lookBones: Array<{ bone: THREE.Bone; share: number; base: THREE.Quaternion; wrote: THREE.Quaternion }> = [];
  private head: THREE.Bone | null = null;
  private materials: THREE.Material[] = [];
  private full = true;
  private lines: THREE.Object3D[] = [];
  private casters: THREE.Object3D[] = [];
  private readonly _q = new THREE.Quaternion();
  private readonly _p = new THREE.Quaternion();
  private readonly _r = new THREE.Quaternion();
  private readonly _v = new THREE.Vector3();

  private constructor(readonly lookWorn: PersonLook, private body: THREE.Object3D, seed: number) {
    let s = (seed * 2654435761) >>> 0 || 1;
    this.chance = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    this.blinkIn = 1 + this.chance() * 4;
    this.group.name = 'person';
    this.group.add(body);
    this.mixer = new THREE.AnimationMixer(body);
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    this.sprite.name = 'person mark';
    this.sprite.visible = false;
    this.sprite.renderOrder = 5;
    this.group.add(this.sprite);
  }

  /** Makes a person. Null when the body's file is not there. `seed` sets when they blink and where their standing begins. */
  static async make(look: PersonLook, seed = 1): Promise<Person | null> {
    const shared = await bodyTemplate();
    if (!shared) return null;
    const palette = await loadPalette();
    const person = new Person(look, cloneSkinned(shared.root), seed);
    const meshes: THREE.SkinnedMesh[] = [];
    person.body.traverse((o) => {
      if ((o as THREE.Bone).isBone) person.bones.set(o.name, o as THREE.Bone);
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
    });
    const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    let skin: THREE.SkinnedMesh | null = null;
    for (const m of meshes) {
      person.triangles += tris(m.geometry);
      m.receiveShadow = false;
      if (/_outline$/.test(m.name)) {
        person.lines.push(m); // (the ink line: its one material is everybody's)
        continue;
      }
      skin ??= m;
      m.castShadow = true;
      person.casters.push(m);
      const orig = m.material as THREE.MeshStandardMaterial;
      const toon = createToonMaterial({ color: 0xffffff, map: orig.map ?? undefined, rimColor: 0xffe9c8, rimStrength: 0.16 });
      await wearOwnLook(toon, { outfit: look.outfit, hair: look.hair, eyes: look.eyes, skin: look.skin }, person.lid);
      m.material = toon;
      person.materials.push(toon);
    }
    for (const [pattern, share] of LOOK_SHARES) {
      const bone = [...person.bones.values()].find((b) => pattern.test(b.name));
      if (bone) person.lookBones.push({ bone, share, base: bone.quaternion.clone(), wrote: new THREE.Quaternion(9, 9, 9, 9) });
      if (bone && /Head$/.test(bone.name)) person.head = bone;
    }
    // The moves: the hero's own, baked (bakedMoves.ts).
    const [stand, walk, ...acts] = await Promise.all([clipOf('idle upright', shared.has), clipOf('walk', shared.has), ...Object.values(ACTS).map((file) => clipOf(file, shared.has))]);
    if (stand) {
      person.stand = person.mixer.clipAction(stand);
      person.stand.play();
      // (Nobody breathes in step with anybody else.)
      person.stand.time = person.chance() * stand.duration;
    }
    if (walk) {
      person.walk = person.mixer.clipAction(walk);
      person.walk.play();
      person.walk.setEffectiveWeight(0);
      person.walkMade = (walk.userData as { speed?: number }).speed || 1.7;
    }
    (Object.keys(ACTS) as ActName[]).forEach((name, i) => {
      const clip = acts[i];
      if (!clip) return;
      const action = person.mixer.clipAction(clip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      person.acts.set(name, action);
    });
    person.mixer.update(0);
    person.group.updateMatrixWorld(true);
    // Left out of the picture when out of it: a ball round the body as it stands, half as wide again for a stride.
    for (const m of meshes) {
      m.computeBoundingSphere();
      if (m.boundingSphere) m.boundingSphere.radius *= 1.5;
      m.frustumCulled = true;
    }
    // The hair: a style of their own, in their own colours.
    const at = skin ? hairPlace(skin) : null;
    const colour = palette.hair.find((h) => h.name === look.hair) ?? palette.hair[0];
    if (at) person.hair = await hairMeshFor(OUTFIT_BODY, at.head, at.place, skin, { style: look.hairStyle, root: colour.root, tip: colour.tip, shine: colour.shine });
    if (person.hair) {
      person.hair.mesh.receiveShadow = false;
      person.casters.push(person.hair.mesh);
      person.lines.push(...person.hair.mesh.children.filter((c) => /_outline$/.test(c.name)));
      person.triangles += 2 * tris(person.hair.mesh.geometry);
    }
    return person;
  }

  /**
   * Drawn in full, or lightly: with no ink line and casting no shadow, which is a third of the triangles. For somebody
   * far off (people/visitor.ts decides how far).
   */
  detail(full: boolean): void {
    if (full === this.full) return;
    this.full = full;
    for (const o of this.lines) o.visible = full;
    for (const o of this.casters) o.castShadow = full;
  }

  /** Put somewhere, standing, facing `yaw`. */
  place(x: number, z: number, yaw = this.yaw): void {
    [this.x, this.z, this.yaw] = [x, z, yaw];
    this.path = [];
    this.back = null;
    this.facing = null;
    this.walking = 0;
  }

  /** Walk through these points in order, turning to the way gone. */
  walkTo(...path: Array<{ x: number; z: number }>): void {
    this.path = path.map((p) => ({ x: p.x, z: p.z }));
    this.back = null;
    this.facing = null;
  }

  /** Step this far along a direction on the ground without turning the body (the walk played backward or sideways as it is). */
  stepBack(dx: number, dz: number, metres: number, speed = 0.9): void {
    const far = Math.hypot(dx, dz);
    if (far < 1e-6 || metres <= 0) return;
    this.path = [];
    this.back = { dx: dx / far, dz: dz / far, left: metres, speed };
  }

  /** Turn the whole body to face a point, where they stand. */
  face(x: number, z: number): void {
    if (Math.hypot(x - this.x, z - this.z) > 1e-3) this.facing = Math.atan2(x - this.x, z - this.z);
  }

  /** Watch a point with head and chest (the body turns too when it is far round); null to look ahead again. */
  watch(point: { x: number; y?: number; z: number } | null): void {
    if (!point) this.watched = null;
    else (this.watched ??= new THREE.Vector3()).set(point.x, point.y ?? 0, point.z);
  }

  /** A short act over the standing. */
  act(name: ActName): boolean {
    const action = this.acts.get(name);
    if (!action) return false;
    if (this.acting) this.acting.action.stop();
    action.reset();
    action.play();
    this.acting = { name, action, time: 0, seconds: Math.min(ACT_SECONDS[name], action.getClip().duration) };
    return true;
  }

  /** A mark over the head for `seconds`, `size` times as large as usual. */
  mark(kind: MarkKind, seconds = 1.6, size = 1): void {
    const material = this.sprite.material;
    material.map = drawMark(kind);
    material.needsUpdate = true;
    this.marked = { kind, time: 0, seconds, size };
    this.sprite.visible = true;
  }

  get moving(): boolean {
    return this.path.length > 0 || this.back !== null;
  }
  /** What is happening, for a check. */
  state() {
    return {
      x: this.x, z: this.z, yaw: this.yaw, moving: this.moving, walking: this.walking, look: this.look,
      act: this.acting?.name ?? null, mark: this.marked?.kind ?? null, markSize: this.marked?.size ?? 0, lid: this.lid.value,
    };
  }
  /** Where the head is in the world (after an `update`). */
  headAt(out = new THREE.Vector3()): THREE.Vector3 {
    return this.head ? this.head.getWorldPosition(out) : out.set(this.x, this.group.position.y + 1.6, this.z);
  }

  /**
   * A frame. `ground`: how high the land is where they stand (a number, or a way to ask). `wind`: for the hair.
   * `free`: a way to ask whether a place can be stood on; a step into a place that cannot is not taken.
   */
  update(dt: number, ground: number | ((x: number, z: number) => number) = 0, wind: THREE.Vector3 | null = null, free: ((x: number, z: number) => boolean) | null = null): void {
    // ----- Going somewhere -----
    let wantWalk = 0;
    let rate = 1;
    if (this.back) {
      const step = Math.min(this.back.left, this.back.speed * dt);
      const [nx, nz] = [this.x + this.back.dx * step, this.z + this.back.dz * step];
      if (free && !free(nx, nz)) this.back = null;
      else {
        [this.x, this.z] = [nx, nz];
        this.back.left -= step;
        // (The walk goes backward when the step is away from where they face, forward otherwise.)
        const along = this.back.dx * Math.sin(this.yaw) + this.back.dz * Math.cos(this.yaw);
        wantWalk = 1;
        rate = ((along < 0 ? -1 : 1) * this.back.speed) / this.walkMade;
        if (this.back.left <= 1e-4) this.back = null;
      }
    } else if (this.path.length) {
      const to = this.path[0];
      const [dx, dz] = [to.x - this.x, to.z - this.z];
      const far = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz);
      const off = wrap(want - this.yaw);
      this.yaw += Math.sign(off) * Math.min(Math.abs(off), 5 * dt);
      // (Turned well away from the way to go, they turn first and then set off.)
      const go = Math.abs(off) < 1.1 ? 1 : 0;
      const step = Math.min(far, this.pace * dt * go);
      if (far > 1e-6) {
        const [nx, nz] = [this.x + (dx / far) * step, this.z + (dz / far) * step];
        if (free && !free(nx, nz)) this.path = [];
        else [this.x, this.z] = [nx, nz];
      }
      wantWalk = go;
      rate = this.pace / this.walkMade;
      if (far - step < 0.03) this.path.shift();
    } else if (this.facing !== null) {
      const off = wrap(this.facing - this.yaw);
      this.yaw += Math.sign(off) * Math.min(Math.abs(off), TURN_RATE * dt);
      if (Math.abs(off) < 0.01) this.facing = null;
    }
    this.walking += Math.sign(wantWalk - this.walking) * Math.min(Math.abs(wantWalk - this.walking), dt / WALK_FADE);

    // ----- The look: toward what is watched, the body helping when it is far round -----
    let wantLook = 0;
    if (this.watched) {
      wantLook = wrap(Math.atan2(this.watched.x - this.x, this.watched.z - this.z) - this.yaw);
      if (!this.moving && this.facing === null && Math.abs(wantLook) > BODY_TURNS_AT) {
        const turn = Math.sign(wantLook) * Math.min(Math.abs(wantLook) - BODY_TURNS_AT * 0.5, TURN_RATE * dt);
        this.yaw += turn;
        wantLook -= turn;
      }
      wantLook = THREE.MathUtils.clamp(wantLook, -LOOK_MOST, LOOK_MOST);
    }
    // (A head comes round quickly and settles: critically damped, about a third of a second.)
    // (No faster than `LOOK_FASTEST`: a head that snaps round reads as a machine's.)
    this.look += THREE.MathUtils.clamp((wantLook - this.look) * (1 - Math.exp(-dt * 7)), -LOOK_FASTEST * dt, LOOK_FASTEST * dt);
    this.yaw = wrap(this.yaw);

    // ----- The act over the standing -----
    if (this.acting) {
      const a = this.acting;
      a.time += dt;
      const [into, out] = [Math.min(1, a.time / 0.14), Math.min(1, Math.max(0, (a.seconds - a.time) / 0.4))];
      this.actShare = ACT_SHARE[a.name] * ease(Math.min(into, out)) * (1 - this.walking);
      if (a.time >= a.seconds) {
        a.action.stop();
        this.acting = null;
        this.actShare = 0;
      }
    }
    const act = this.acting ? this.actShare : 0;
    this.stand?.setEffectiveWeight((1 - this.walking) * (1 - act));
    if (this.walk) {
      this.walk.setEffectiveWeight(this.walking * (1 - act));
      this.walk.timeScale = rate;
    }
    this.acting?.action.setEffectiveWeight(act);
    this.mixer.update(dt);

    // ----- Where they stand -----
    const y = typeof ground === 'number' ? ground : ground(this.x, this.z);
    this.group.position.set(this.x, y, this.z);
    this.group.rotation.y = this.yaw;

    // The look laid over the pose: each bone of the back and neck turned about the world's upright by its share.
    // (A parent turned about the upright leaves its child's share about the upright unchanged, so the parents'
    // frames can be read in any order.)
    // (The mixer writes a bone only when its value has changed since the frame before: a bone it left alone still has
    // last frame's turn on it, which is taken off first. Without this the turn was added again and again: the head
    // went round at 600 to 1700 degrees a second and stopped 14 degrees short, 24 December 2026.)
    for (const l of this.lookBones) {
      if (l.bone.quaternion.equals(l.wrote)) l.bone.quaternion.copy(l.base);
      else l.base.copy(l.bone.quaternion);
    }
    this.group.updateMatrixWorld(true);
    for (const l of this.lookBones) {
      l.bone.parent!.getWorldQuaternion(this._p);
      this._r.setFromAxisAngle(UP, this.look * l.share);
      this._q.copy(this._p).invert().multiply(this._r).multiply(this._p);
      l.bone.quaternion.premultiply(this._q);
      l.wrote.copy(l.bone.quaternion);
    }
    this.group.updateMatrixWorld(true);

    // ----- Eyelids: a blink now and then, by their own clock -----
    this.blinkIn -= dt;
    if (this.blinkIn <= 0 && this.blink < 0) this.blink = 0;
    if (this.blink >= 0) {
      this.blink += dt;
      const k = this.blink / 0.16;
      this.lid.value = k >= 1 ? 0 : Math.sin(Math.PI * k);
      if (k >= 1) {
        this.blink = -1;
        this.blinkIn = 2.2 + this.chance() * 4;
      }
    }

    this.hair?.update(dt, wind);

    // ----- The mark: it pops, stays, and fades -----
    if (this.marked) {
      const m = this.marked;
      m.time += dt;
      const pop = m.time < 0.12 ? (m.time / 0.12) * 1.3 : m.time < 0.22 ? 1.3 - 0.3 * ((m.time - 0.12) / 0.1) : 1;
      const fade = Math.min(1, Math.max(0, (m.seconds - m.time) / 0.25));
      const size = 0.34 * m.size * pop;
      this.sprite.scale.set(size, size, 1);
      this.sprite.material.opacity = fade;
      // (In the group's own frame, which is turned and not scaled: over the head wherever the pose has it.)
      this.group.worldToLocal(this.headAt(this._v));
      this.sprite.position.set(this._v.x, this._v.y + 0.3 + 0.17 * m.size, this._v.z);
      if (m.time >= m.seconds) {
        this.marked = null;
        this.sprite.visible = false;
      }
    }
  }

  /** Taken out of the scene, and what was their own let go (the body's points, the moves and the pictures are everybody's). */
  remove(): void {
    this.group.removeFromParent();
    this.mixer.stopAllAction();
    this.hair?.remove();
    for (const m of this.materials) m.dispose();
    this.sprite.material.dispose();
  }
}
