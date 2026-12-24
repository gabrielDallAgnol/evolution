import * as THREE from 'three';
import { QUALITY } from '../quality';
import { toWarm } from '../warmup';
import { attachInkOutline, createToonMaterial } from '../../engine3d/toonMaterial';
import { loadStaticGlb } from '../assets';
import { farModel, farModelsReady } from '../creatures/farModel';
import { Foliage, v } from './foliage';
import type { BushPlace } from './food';
import { plantGround } from './groundCover';
import { landHeight, onWaterPath, POOL, shoreAt, streamLine, WATER_Y } from './land';
import { inOutcrop, onCaveView } from './outcropPlace';
import { rockMaterial } from './rocks/rockMaterial';
import { wearStoneSkin } from './rocks/skins';
import { makeRock } from './rocks/rocks';
import type { RockKind } from './rocks/rockShape';
import { FOREST, HOME_X, HOUSE, landGeometry, TRACK, type Blocker, type Level, type TreeInstance, type TreeKind } from './level';

/**
 * Draws the woods: every standing tree, the undergrowth and the forest floor around home.
 * Trees are planted by level.ts (they block and can be cut); this file only draws them, as
 * instanced batches, and adds what grows between them. A tree that is struck is swapped for a
 * real object (see `standAlone`) so it can shudder and fall on its own.
 */

const TREE_KINDS: TreeKind[] = ['tree_oak_a', 'tree_oak_b', 'tree_pine_a', 'tree_pine_b', 'tree_birch_a', 'tree_dead_a'];

/** A boulder as it lies: where, how big beside the others (0.6 to 1.7; it is about 1.1 m across at 1), and what stops a body at it. */
export interface Boulder {
  x: number;
  z: number;
  scale: number;
  blocker: Blocker;
}

export interface Forest {
  /** Give a tree its own object, so it can move: the whole tree, and the part above the cut. Safe to call again. */
  standAlone: (tree: TreeInstance) => { root: THREE.Object3D; upper: THREE.Object3D };
  /** Once a frame, after the camera has moved. `focus` is the point the camera looks at, `feet` where the hero stands. */
  update: (dt: number, camera: THREE.Camera, focus: THREE.Vector3, feet: { x: number; y: number; z: number }, renderer: THREE.WebGLRenderer) => void;
  /** Where the small creatures are, so that grass and ferns do not hide them. The nearest first: only a few are heeded. */
  clearFor: (small: Array<{ x: number; z: number; radius: number }>) => void;
  /** Old fallen trunks lying about: woodcutting.ts puts them down, since they can be split. */
  fallen: Array<{ species: 'oak' | 'birch'; x: number; z: number; yaw: number; length: number; radius: number }>;
  /** The boulders that lie about the woods (rocks made in code), each with what stops a body at it. */
  boulders: Boulder[];
  /**
   * Draw a tree of the level, a boulder or a fruit bush at `k` times the size it was planted at, grown from its foot
   * (the hero's gift of size: gift/landGift.ts). Its solid part and what else goes by its size are the caller's. False
   * for a thing the woods do not draw.
   */
  sized: (thing: TreeInstance | Boulder | BushPlace, k: number) => boolean;
  /**
   * The low growth (grass, ferns, clover, flowers, leaf litter, and the bushes and saplings that stop nobody) is not
   * drawn where `under` says, until this is called again: what was cleared last time for the same `name` comes back
   * first. `under` null only brings it back. For a thing set down on the ground for a while (the house: gift/houseGift.ts).
   * Returns how many pieces it cleared, and how many came back.
   */
  clearGround: (name: string, under: ((x: number, z: number) => boolean) | null) => { cleared: number; back: number };
  /** Bushes that bear fruit, which food.ts hangs on them. */
  fruitBushes: BushPlace[];
  /** What the water does not mirror: grass, leaf litter, ink and the ground, which cost much and would hardly be missed. */
  plain: THREE.Object3D[];
  /** The mirror is being drawn: nothing is dissolved in front of the hero there. */
  mirrored: (on: boolean) => void;
  /** Resolves when every model has loaded (or turned out to be missing). */
  ready: Promise<void>;
  /** Each kind of tree's model, as it is drawn here, once loaded: the far woods take pictures of them (treeCards.ts). */
  treeModels: Map<TreeKind, THREE.Object3D>;
}

// ---------------------------------------------------------------------------------------------
// Shared shader additions
// ---------------------------------------------------------------------------------------------

/** How many small creatures the undergrowth can give way to at once. */
const SMALL = 8;

const uniforms = {
  uForestTime: { value: 0 },
  /** How far in front of the camera the hero stands. */
  uForestFocus: { value: 5 },
  uForestRes: { value: new THREE.Vector2(1, 1) },
  /** How high on the screen the hero's feet are, as the see-through measures it (-0.5 bottom, 0.5 top). */
  uForestFeet: { value: -1 },
  /** Where the hero's feet are. */
  uForestHero: { value: new THREE.Vector3(0, -100, 0) },
  /** Small creatures that low growth must not hide: where each stands, and how wide it is (0 for none). */
  uForestSmall: { value: Array.from({ length: SMALL }, () => new THREE.Vector4(0, 0, 0, 0)) },
};

/**
 * Sway in the wind, growing with height, and (for `seeThrough`) dissolve what stands between the
 * camera and the hero, so a low crown never hides the hero. `clumps` are leaf cards that turn to
 * face the camera about their own middles (see tools/blender/build_trees.py). `parts` is for soft
 * low growth that gives way to the hero: grass, ferns, bushes. Never wood, which does not bend.
 */
export function addForestShader(mat: THREE.Material, sway: number, seeThrough: boolean, clumps = false, parts = false): void {
  const inner = mat.onBeforeCompile;
  const innerKey = inner.toString();
  mat.onBeforeCompile = (shader, renderer) => {
    inner.call(mat, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nuniform float uForestTime;\nuniform vec3 uForestHero;\nuniform vec4 uForestSmall[${SMALL}];${clumps ? '\nattribute vec3 _center;\nattribute vec2 _corner;' : ''}`).replace(
      '#include <project_vertex>',
      `{
        mat4 forestM = modelMatrix;
        #ifdef USE_INSTANCING
          forestM = modelMatrix * instanceMatrix;
        #endif
        float forestPhase = uForestTime * 1.3 + forestM[3].x * 0.35 + forestM[3].z * 0.27;
        ${clumps ? 'transformed = _center;' : ''}
        float forestBend = ${sway.toFixed(5)} * transformed.y * transformed.y;
        transformed.x += forestBend * (sin(forestPhase) + 0.4 * sin(forestPhase * 2.7));
        transformed.z += forestBend * cos(forestPhase * 0.8);
      }
      #include <project_vertex>
      ${
        clumps
          ? `{
        mat4 clumpM = modelViewMatrix;
        #ifdef USE_INSTANCING
          clumpM = modelViewMatrix * instanceMatrix;
        #endif
        float clumpScale = length(clumpM[0].xyz);
        // The clump's top follows the tree's, so a tree lying down has its leaves lying with it.
        vec2 clumpUp = clumpM[1].xy / clumpScale + vec2(0.0, 0.2);
        clumpUp = normalize(clumpUp + vec2(0.0, 1e-4));
        // Each one stirs a little by itself.
        float stir = 0.045 * sin(uForestTime * 1.7 + dot(_center, vec3(2.1, 1.3, 1.7)));
        clumpUp = normalize(clumpUp + stir * vec2(clumpUp.y, -clumpUp.x));
        mvPosition.xy += (vec2(clumpUp.y, -clumpUp.x) * _corner.x + clumpUp * _corner.y) * clumpScale;
        gl_Position = projectionMatrix * mvPosition;
      }`
          : ''
      }
      ${!parts ? '' : `{
        // Low growth leans away from the hero's legs and is trodden down a little.
        mat4 partM = modelMatrix;
        #ifdef USE_INSTANCING
          partM = modelMatrix * instanceMatrix;
        #endif
        vec3 partP = (partM * vec4(${clumps ? '_center' : 'transformed'}, 1.0)).xyz;
        vec2 partD = partP.xz - uForestHero.xz;
        float partR = max(length(partD), 0.02);
        float partH = partP.y - uForestHero.y;
        float part = (1.0 - smoothstep(0.12, ${clumps ? '0.95' : '0.62'}, partR)) * smoothstep(0.0, 0.3, partH) * (1.0 - smoothstep(1.2, 1.7, partH));
        if (part > 0.0) {
          mvPosition.xyz += mat3(viewMatrix) * vec3(partD.x / partR * part * 0.3, -part * partH * 0.35, partD.y / partR * part * 0.3);
          gl_Position = projectionMatrix * mvPosition;
        }
        // It lies down round a small creature, and further out on the camera's side, where it would hide it.
        float lying = 0.0;
        for (int i = 0; i < ${SMALL}; i++) {
          vec4 small = uForestSmall[i];
          if (small.w <= 0.0) continue;
          vec2 off = partP.xz - small.xz;
          vec2 toEye = normalize(cameraPosition.xz - small.xz + vec2(1e-4));
          off -= toEye * clamp(dot(off, toEye), 0.0, small.w * 3.2);
          lying = max(lying, 1.0 - smoothstep(small.w * 0.9, small.w * 1.7, length(off)));
        }
        if (lying > 0.0) {
          mvPosition.xyz -= mat3(viewMatrix) * vec3(0.0, lying * 0.82 * max(partP.y, 0.0), 0.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      }`}`
    );
    if (!seeThrough) return;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uForestFocus;\nuniform vec2 uForestRes;\nuniform float uForestFeet;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        {
          float forestDepth = 1.0 / gl_FragCoord.w;
          vec2 forestP = (gl_FragCoord.xy / uForestRes - 0.5) * vec2(uForestRes.x / uForestRes.y, 1.0);
          float forestGone = (1.0 - smoothstep(uForestFocus - 1.5, uForestFocus - 0.6, forestDepth)) * (1.0 - smoothstep(0.3, 0.55, length(forestP)));
          // Only what could stand in front of the hero: nothing below the feet on screen hides them. (A fern at the
          // cliff's lip, in front of the hero and under them on screen, was dissolved into dark hatching against the river.)
          forestGone *= smoothstep(uForestFeet - 0.03, uForestFeet + 0.01, forestP.y);
          // Right in front of the lens, leaves go wherever they are on screen.
          forestGone = max(forestGone, 1.0 - smoothstep(1.5, 3.0, forestDepth));
          float forestNoise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (forestGone > forestNoise + 0.001) discard;
        }`
      );
  };
  mat.customProgramCacheKey = () => `forest:${sway}:${seeThrough}:${clumps}:${parts}:${innerKey}`;
}

// ---------------------------------------------------------------------------------------------
// Instanced batches that follow the hero
// ---------------------------------------------------------------------------------------------

/** One mesh of a model, with its ink hull when it has one. */
interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  outline?: { geometry: THREE.BufferGeometry; material: THREE.Material };
  /** Where the mesh sits in the model. */
  offset: THREE.Matrix4;
  receiveShadow?: boolean;
}

export interface Item {
  x: number;
  z: number;
  matrix: THREE.Matrix4;
  color: THREE.Color;
  /** No longer drawn here (it has become an object of its own). */
  gone?: boolean;
  /** The camera is inside it: its ink hull would fill the view. */
  noOutline?: boolean;
}

interface BatchOptions {
  /** Not drawn at all beyond this distance from the hero. */
  range?: number;
  /** Drawn with ink outline and shadow within this distance. */
  detail?: number;
  castShadow?: boolean;
  /** Where its ink goes, so that it can be hidden apart from the rest. */
  ink?: THREE.Group;
}

/**
 * What the camera can see of the woods, from above: a wedge. Its point is behind the camera and it is wider than
 * the picture, so a tree's crown at the picture's edge is in it, and the camera can turn and move a little before
 * the copies are chosen again (`turn` counts those times).
 */
interface View {
  x: number;
  z: number;
  fx: number;
  fz: number;
  /** Cosine of half the wedge's angle; -1 when everything is to be drawn (looking straight down, or up). */
  cos: number;
  turn: number;
}
/** Within this of the hero, everything is drawn whichever way the camera looks: shadows, the rain's map, his feet. */
const VIEW_NEAR = 24;
/** How far behind the camera the wedge's point is, and how much wider than the picture it is to each side. */
const VIEW_BACK = 14;
const VIEW_MARGIN = THREE.MathUtils.degToRad(16);
/** The camera may turn this much, and move this far, before the copies are chosen again. */
const VIEW_TURN = THREE.MathUtils.degToRad(10);
const VIEW_MOVE = 2;

/** Draws many copies of a model. Only those near the hero carry an outline and a shadow. */
class Batch {
  private near: THREE.InstancedMesh[] = [];
  private far: THREE.InstancedMesh[] = [];
  private outlines: Array<THREE.InstancedMesh | null> = [];
  private lastX = Infinity;
  private lastZ = Infinity;
  /** The view (its `turn`) the copies were last chosen for. */
  private seen = -1;
  dirty = true;

  constructor(
    group: THREE.Group,
    private parts: Part[],
    readonly items: Item[],
    private options: BatchOptions = {}
  ) {
    const make = (geometry: THREE.BufferGeometry, material: THREE.Material, castShadow: boolean, receiveShadow: boolean, into = group) => {
      const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
      mesh.count = 0;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      mesh.userData.leaves = material.alphaTest > 0; // growing, so some of the rain comes through (see rainMap.ts)
      mesh.frustumCulled = false; // the copies surround the hero
      into.add(mesh);
      return mesh;
    };
    const split = options.detail !== undefined;
    for (const part of parts) {
      const lit = part.receiveShadow ?? true;
      this.near.push(make(part.geometry, part.material, options.castShadow ?? false, lit));
      if (split) this.far.push(make(farModel(part.geometry), part.material, false, false));
      const outline = part.outline ? make(part.outline.geometry, part.outline.material, false, false, options.ink ?? group) : null;
      if (outline) outline.renderOrder = -1;
      this.outlines.push(outline);
    }
  }

  update(x: number, z: number, view: View): void {
    const { range = Infinity, detail = Infinity } = this.options;
    // (What is drawn only near him is drawn all round: the camera turning changes nothing for it.)
    const turned = range > VIEW_NEAR && this.seen !== view.turn;
    if (!this.dirty && !turned && Math.hypot(x - this.lastX, z - this.lastZ) < 1.5) return;
    this.dirty = false;
    this.seen = view.turn;
    this.lastX = x;
    this.lastZ = z;
    const m = new THREE.Matrix4();
    this.parts.forEach((part, p) => {
      const near = this.near[p];
      const far = this.far[p];
      const outline = this.outlines[p];
      let n = 0;
      let f = 0;
      let o = 0;
      for (const item of this.items) {
        if (item.gone) continue;
        const d = Math.hypot(item.x - x, item.z - z);
        if (d > range) continue;
        // Beyond what stands round him, only what the camera can see (most of a frame's triangles were behind it).
        if (d > VIEW_NEAR && view.cos > -1) {
          const [vx, vz] = [item.x - view.x, item.z - view.z];
          if (vx * view.fx + vz * view.fz < view.cos * Math.hypot(vx, vz)) continue;
        }
        m.multiplyMatrices(item.matrix, part.offset);
        // Small things shrink away at the edge of their range instead of popping.
        if (range !== Infinity) {
          const s = THREE.MathUtils.clamp((range - d) / (range * 0.25), 0.05, 1);
          if (s < 1) m.scale(_scale.setScalar(s));
        }
        if (d <= detail) {
          near.setMatrixAt(n, m);
          near.setColorAt(n++, item.color);
          if (outline && !item.noOutline) outline.setMatrixAt(o++, m);
        } else {
          far.setMatrixAt(f, m);
          far.setColorAt(f++, item.color);
        }
      }
      for (const [mesh, count] of [[near, n], [far, f], [outline, o]] as Array<[THREE.InstancedMesh | null | undefined, number]>) {
        if (!mesh) continue;
        mesh.count = count;
        mesh.visible = count > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    });
  }
}
const _scale = new THREE.Vector3();
const _feet = new THREE.Vector3();

/** The meshes of a loaded model, ready for a batch. */
function partsOf(model: THREE.Object3D): Part[] {
  model.updateMatrixWorld(true);
  const parts: Part[] = [];
  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.name.endsWith('_outline')) return;
    const hull = mesh.children.find((c) => c.name.endsWith('_outline')) as THREE.Mesh | undefined;
    parts.push({
      geometry: mesh.geometry,
      material: mesh.material as THREE.Material,
      outline: hull && { geometry: hull.geometry, material: hull.material as THREE.Material },
      offset: mesh.matrixWorld.clone(),
      receiveShadow: mesh.receiveShadow,
    });
  });
  return parts;
}

// ---------------------------------------------------------------------------------------------
// Undergrowth models
// ---------------------------------------------------------------------------------------------

function grassGeometry(rand: () => number): THREE.BufferGeometry {
  const f = new Foliage();
  const root = new THREE.Color(0x3a4527);
  const mid = new THREE.Color(0x66763c);
  const tip = new THREE.Color(0x93a052);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + rand() * 0.6;
    const r = 0.03 + rand() * 0.2;
    const h = 0.15 + rand() * 0.18;
    const lean = 0.05 + rand() * 0.14;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const turn = a + Math.PI / 2 + (rand() - 0.5) * 1.6;
    const [wx, wz] = [Math.cos(turn) * 0.014, Math.sin(turn) * 0.014];
    const [bx, bz] = [dx * r, dz * r];
    const [mx, mz] = [bx + dx * lean * 0.35, bz + dz * lean * 0.35];
    const b0 = v(bx - wx, 0, bz - wz);
    const b1 = v(bx + wx, 0, bz + wz);
    const m0 = v(mx - wx * 0.8, h * 0.6, mz - wz * 0.8);
    const m1 = v(mx + wx * 0.8, h * 0.6, mz + wz * 0.8);
    f.tri(b0, b1, m1, root, root, mid);
    f.tri(b0, m1, m0, root, mid, mid);
    f.tri(m0, m1, v(bx + dx * lean, h, bz + dz * lean), mid, mid, tip);
  }
  return f.build();
}

function fernGeometry(rand: () => number): THREE.BufferGeometry {
  const f = new Foliage();
  const dark = new THREE.Color(0x2f4526);
  const light = new THREE.Color(0x728c42);
  const fronds = 9;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + rand() * 0.4;
    const len = 0.5 + rand() * 0.22;
    const rise = 0.34 + rand() * 0.16;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    /** The frond arches up and over: a point t of the way along it. */
    const at = (t: number) => v(dx * len * t, rise * Math.sin(t * 2.35) + 0.02, dz * len * t);
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      const t0 = s / (steps + 1);
      const p = at(t0);
      const q = at(t0 + 0.13);
      const w = 0.17 * Math.sin(Math.PI * Math.min(1, t0 * 0.85 + 0.2)) * (1 - t0 * 0.35);
      const tone = dark.clone().lerp(light, t0);
      const edge = tone.clone().lerp(light, 0.5);
      for (const side of [-1, 1]) {
        f.tri(p, q, v(q.x - dz * w * side, q.y - 0.035, q.z + dx * w * side), tone, tone, edge);
      }
    }
  }
  return f.build();
}

/** A clump of reeds: tall blades that bend over at the top, and a bulrush or two standing above them. */
function reedGeometry(rand: () => number, heads: number): THREE.BufferGeometry {
  const q = new Foliage();
  const [low, high, dry] = [new THREE.Color(0x2f3d1c), new THREE.Color(0x7d9448), new THREE.Color(0xb0a25c)];
  for (let i = 0; i < 17; i++) {
    const [a, out] = [rand() * 6.3, rand() * 0.17];
    const lean = 0.12 + rand() * 0.38;
    const tall = 0.65 + rand() * 0.85;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const w = 0.011 + rand() * 0.011;
    const tip = high.clone().lerp(dry, rand() * 0.6);
    const at = (t: number, s: number) => v(dx * (out + lean * t * t) - dz * w * s * (1 - t * t * 0.9), tall * (t - 0.16 * lean * t * t), dz * (out + lean * t * t) + dx * w * s * (1 - t * t * 0.9));
    const shade = (t: number) => low.clone().lerp(tip, t);
    for (let k = 0; k < 4; k++) {
      const [t0, t1] = [k / 4, (k + 1) / 4];
      const [c0, c1] = [shade(t0), shade(t1)];
      for (const s of [1, -1]) {
        q.tri(at(t0, -s), at(t0, s), at(t1, s), c0, c0, c1);
        q.tri(at(t0, -s), at(t1, s), at(t1, -s), c0, c1, c1);
      }
    }
  }
  const [stalk, brown] = [new THREE.Color(0x6f7d40), new THREE.Color(0x5a3a20)];
  const rod = (x: number, z: number, y0: number, y1: number, r: number, c: THREE.Color) => {
    for (let i = 0; i < 5; i++) {
      const [a, b] = [(i / 5) * 6.2832, ((i + 1) / 5) * 6.2832];
      const p = (t: number, y: number) => v(x + Math.cos(t) * r, y, z + Math.sin(t) * r);
      q.tri(p(a, y0), p(b, y1), p(b, y0), c);
      q.tri(p(a, y0), p(a, y1), p(b, y1), c);
    }
  };
  for (let i = 0; i < heads; i++) {
    const [x, z, tall] = [(rand() - 0.5) * 0.24, (rand() - 0.5) * 0.24, 1.15 + rand() * 0.45];
    rod(x, z, 0, tall, 0.006, stalk);
    rod(x, z, tall - 0.04, tall + 0.14, 0.021, brown);
    rod(x, z, tall + 0.14, tall + 0.22, 0.004, stalk);
  }
  return q.build();
}

function flowerGeometry(): THREE.BufferGeometry {
  const f = new Foliage();
  const stem = new THREE.Color(0x56683a);
  const petal = new THREE.Color(0xffffff);
  const eye = new THREE.Color(0xd9a441);
  const heads: Array<[number, number, number]> = [[0, 0.3, 0], [0.12, 0.22, 0.05], [-0.07, 0.25, 0.11]];
  for (const [x, h, z] of heads) {
    f.tri(v(x * 0.6 - 0.006, 0, z * 0.6), v(x * 0.6 + 0.006, 0, z * 0.6), v(x, h, z), stem);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const p = (r: number, da: number, y: number) => v(x + Math.cos(a + da) * r, h + y, z + Math.sin(a + da) * r);
      f.tri(v(x, h, z), p(0.042, -0.5, 0.014), p(0.042, 0.5, 0.014), petal);
      f.tri(v(x, h + 0.018, z), p(0.013, -0.65, 0.018), p(0.013, 0.65, 0.018), eye);
    }
  }
  return f.build();
}

/** A few fallen leaves lying on the ground. */
function litterGeometry(rand: () => number): THREE.BufferGeometry {
  const f = new Foliage();
  for (let i = 0; i < 7; i++) {
    const [x, z] = [(rand() - 0.5) * 1.1, (rand() - 0.5) * 1.1];
    const a = rand() * Math.PI * 2;
    const l = 0.045 + rand() * 0.035;
    const [dx, dz] = [Math.cos(a) * l, Math.sin(a) * l];
    const y = 0.022 + rand() * 0.012;
    const tone = new THREE.Color(0xffffff).multiplyScalar(0.7 + rand() * 0.3);
    const [head, tail] = [v(x + dx, y, z + dz), v(x - dx, y, z - dz)];
    f.tri(head, tail, v(x - dz * 0.5, y + 0.012, z + dx * 0.5), tone);
    f.tri(head, tail, v(x + dz * 0.5, y + 0.012, z - dx * 0.5), tone);
  }
  return f.build();
}

// ---------------------------------------------------------------------------------------------
// The forest floor
// ---------------------------------------------------------------------------------------------

/** One painted sheet over the ground around home: moss, earth, worn ground, and shade under each tree. */
function forestFloor(level: Level, rand: () => number): THREE.Mesh {
  const size = (FOREST.radius + 12) * 2;
  const px = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const g = canvas.getContext('2d')!;
  const k = px / size;
  const X = (x: number) => (x - FOREST.x + size / 2) * k;
  const Z = (z: number) => (z - FOREST.z + size / 2) * k;
  const dab = (x: number, z: number, r: number, rgb: string, alpha: number) => {
    const grad = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * k);
    grad.addColorStop(0, `rgba(${rgb},${alpha})`);
    grad.addColorStop(0.55, `rgba(${rgb},${alpha * 0.6})`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(X(x) - r * k, Z(z) - r * k, 2 * r * k, 2 * r * k);
  };
  g.fillStyle = 'rgb(82,88,56)';
  g.fillRect(0, 0, px, px);
  const tones = ['98,106,62', '70,80,46', '92,80,54', '78,66,46', '108,112,66', '62,72,44'];
  for (let i = 0; i < 2600; i++) {
    dab(FOREST.x + (rand() - 0.5) * size, FOREST.z + (rand() - 0.5) * size, 0.6 + rand() * 2.6, tones[Math.floor(rand() * tones.length)], 0.3 + rand() * 0.3);
  }
  // Worn earth before the door.
  for (let i = 0; i < 90; i++) dab(HOME_X + rand() * 10, -2.6 + (rand() - 0.5) * 3.2, 0.5 + rand() * 1.3, '101,90,68', 0.13); // (long unused)
  // The track: two worn ruts that fade as the woods take them back.
  for (let x = HOME_X + 7; x < TRACK.end; x += 0.4) {
    const worn = 1 - (x - HOME_X - 7) / (TRACK.end - HOME_X - 7);
    for (const z of [TRACK.z - 0.75, TRACK.z + 0.75]) dab(x, z + (rand() - 0.5) * 0.5, 0.4 + rand() * 0.6, '97,88,68', 0.15 + 0.4 * worn);
  }
  // The house has no floor but trodden earth, with a worn way out of the door and the ash of an old fire.
  for (let i = 0; i < 120; i++) {
    dab(HOUSE.x + (rand() - 0.5) * 2 * HOUSE.halfX, HOUSE.z + (rand() - 0.5) * 2 * HOUSE.halfZ, 0.35 + rand() * 0.6, rand() < 0.5 ? '92,78,58' : '74,62,46', 0.4);
  }
  for (let i = 0; i < 14; i++) dab(HOUSE.x + (rand() - 0.5) * 0.9, HOUSE.z + HOUSE.halfZ + rand() * 1.6, 0.4 + rand() * 0.5, '101,90,68', 0.35);
  for (let i = 0; i < 4; i++) dab(HOUSE.x - 0.35, HOUSE.z - 0.35, 0.5, '34,31,30', 0.6);
  for (const t of level.trees) {
    dab(t.x, t.z, 2.9 * t.scale, '34,38,28', 0.42);
    dab(t.x, t.z, 1.0 * t.scale, '40,34,26', 0.5);
  }
  // Many faint dabs on top of each other leave the canvas's own dither behind as a weave: shrink and
  // stretch the sheet once to smooth it away.
  const small = document.createElement('canvas');
  small.width = small.height = px / 4;
  const sg = small.getContext('2d')!;
  sg.imageSmoothingQuality = 'high';
  sg.drawImage(canvas, 0, 0, px / 4, px / 4);
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, px, px);
  // Flecks that read as earth and leaf mould close up.
  const flecks = ['40,36,24', '58,50,34', '138,136,88', '122,104,70'];
  for (let i = 0; i < 70000; i++) {
    g.fillStyle = `rgba(${flecks[Math.floor(rand() * flecks.length)]},${0.1 + rand() * 0.22})`;
    g.beginPath();
    g.ellipse(rand() * px, rand() * px, 0.7 + rand() * 2.4, 0.6 + rand() * 1.1, rand() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // Fade out into the plain ground.
  g.globalCompositeOperation = 'destination-in';
  const fade = g.createRadialGradient(px / 2, px / 2, px * 0.4, px / 2, px / 2, px * 0.5);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, px, px);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  // (It lies over the whole of the ground in the picture: in light quality a plainer light on it, with no shine to
  // work out for every point, which was 3 to 5 ms of a 22 to 28 ms frame: scripts/runs/frame-cost.js.)
  const paint = { map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const mat = QUALITY.name === 'light' ? new THREE.MeshLambertMaterial(paint) : new THREE.MeshStandardMaterial({ ...paint, roughness: 0.95 });
  const mesh = new THREE.Mesh(landGeometry(size / 2), mat);
  mesh.position.y = 0.008;
  mesh.receiveShadow = true;
  mesh.name = 'Forest_Floor';
  return mesh;
}

// ---------------------------------------------------------------------------------------------
// The forest
// ---------------------------------------------------------------------------------------------

export function createForest(level: Level): Forest {
  const group = new THREE.Group();
  group.name = 'Forest';
  level.group.add(group);
  const undergrowth = new THREE.Group();
  const ink = new THREE.Group();
  // (Named for the measure of what each part of a frame costs: perfReport.ts.)
  undergrowth.name = 'Forest_Undergrowth';
  ink.name = 'Forest_Ink';
  group.add(undergrowth, ink);

  let seed = 4211;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const batches: Batch[] = [];
  const UP = new THREE.Vector3(0, 1, 0);
  const item = (x: number, z: number, yaw: number, scale: number, tint = new THREE.Color(1, 1, 1), squash = 1): Item => ({
    x,
    z,
    // (In the outcrop's rock there is nothing, nor anything tall on the way the house is seen from the cave's mouth: made
    // of no size, so the luck the rest of the woods grow by is not moved.)
    matrix: new THREE.Matrix4().compose(v(x, landHeight(x, z), z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), inOutcrop(x, z, 0.3) || (scale > 0.7 && onCaveView(x, z)) ? v(0, 0, 0) : v(scale, scale * squash, scale)),
    color: tint,
  });

  // ----- Where undergrowth may stand -----
  const trodden = (x: number, z: number) =>
    (Math.abs(x - HOUSE.x) < HOUSE.halfX + 0.14 && Math.abs(z - HOUSE.z) < HOUSE.halfZ + 0.14) || // the house
    (x > HOME_X + 3 && x < HOME_X + 9 && Math.abs(z + 2.4) < 0.6) || // what is left of the way to the door
    (x > HOME_X + 7 && x < TRACK.end && Math.abs(Math.abs(z - TRACK.z) - 0.75) < 0.5 * (1 - (x - HOME_X) / (TRACK.end - HOME_X))) || // the ruts of the track
    (x > HOME_X + 2 && x < HOME_X + 12.5 && z > 1.8 && z < 4); // the things to try
  const clearing = (x: number, z: number) => Math.hypot(x - HOME_X, z + 4) < 10 || (x > HOME_X && x < HOME_X + 14 && z > -7 && z < 7);
  /** Solid things (and what the hero walks on) keep clear of the track and the yard. */
  const open = (x: number, z: number, gap: number) =>
    clearing(x, z) || (x > HOME_X && x < TRACK.end && Math.abs(z - TRACK.z) < 3 + gap) || level.trees.some((t) => Math.hypot(t.x - x, t.z - z) < gap + t.radius);
  const spots = (count: number, ok: (x: number, z: number) => boolean, ashore = 0.25) => {
    const out: Array<[number, number]> = [];
    for (let tries = 0; out.length < count && tries < count * 12; tries++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * (FOREST.radius + 4);
      const [x, z] = [FOREST.x + Math.cos(a) * r, FOREST.z + Math.sin(a) * r];
      if (ok(x, z)) out.push([x, z]);
    }
    // (None in the water; taken out afterwards, so that the rest of the woods grow as they did.)
    return out.filter(([x, z]) => shoreAt(x, z) > ashore);
  };
  const tinted = (hexes: number[], vary = 0.12) => new THREE.Color(hexes[Math.floor(rand() * hexes.length)]).multiplyScalar(1 - vary + rand() * vary * 2);

  const floor = forestFloor(level, rand);
  group.add(floor);

  // ----- Soft undergrowth: walked through, drawn only near the hero -----
  const leafy = (geometry: THREE.BufferGeometry, sway: number, tall = false): Part[] => {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    material.userData.walkedThrough = true; // (the animation check does not count a foot in it: verify.ts)
    addForestShader(material, sway, tall, false, true); // (what is tall enough to hide the hero is seen through)
    return [{ geometry, material, offset: new THREE.Matrix4() }];
  };
  const greens = [0xffffff, 0xf2f0d0, 0xdcecc8, 0xfff0c4];
  // (Light quality draws the ground's small things less far: quality.ts.)
  /** The batches of low growth, and the bushes and saplings that stop nobody: what `clearGround` may take away. */
  const lowBatches = new Set<Batch>();
  const lowItems = new Set<Item>();
  const soft = (geometry: THREE.BufferGeometry, sway: number, range: number, items: Item[], into = undergrowth, tall = false) => {
    const batch = new Batch(into, leafy(geometry, sway, tall), items, { range: range * QUALITY.groundReach });
    lowBatches.add(batch);
    batches.push(batch);
  };
  for (let i = 0; i < 3; i++) {
    soft(grassGeometry(rand), 0.4, 25, spots(11000, (x, z) => !trodden(x, z)).map(([x, z]) => item(x, z, rand() * 6.3, 0.75 + rand() * 0.75, tinted(greens))));
  }
  for (let i = 0; i < 2; i++) {
    soft(fernGeometry(rand), 0.1, 36, spots(900, (x, z) => !clearing(x, z) && !trodden(x, z)).map(([x, z]) => item(x, z, rand() * 6.3, 0.75 + rand() * 0.8, tinted(greens))));
  }
  soft(litterGeometry(rand), 0, 20, spots(5200, (x, z) => !trodden(x, z) && !clearing(x, z)).map(([x, z]) => item(x, z, rand() * 6.3, 1, tinted([0xa8702f, 0x8a5a2c, 0xb58a3c, 0x77612f], 0.2))));
  soft(
    flowerGeometry(),
    0.3,
    26,
    spots(700, (x, z) => !trodden(x, z) && (clearing(x, z) || (x > HOME_X && x < TRACK.end && Math.abs(z - TRACK.z) < 7) || rand() < 0.15)).map(([x, z]) => item(x, z, rand() * 6.3, 0.8 + rand() * 0.5, tinted([0xe8e2d0, 0xd8c46a, 0xa9a4cc], 0.06)))
  );

  // ----- Along the water: reeds standing in the shallows in beds, with gaps to see through, and taller grass on the bank -----
  const reeds = new THREE.Group();
  group.add(reeds);
  const beds = (x: number, z: number) => Math.sin(x * 0.55 + 0.8) + Math.sin(z * 0.62 + 2.1) + 0.6 * Math.sin((x + z) * 1.1);
  for (const heads of [0, 2, 3]) {
    const where: Array<[number, number]> = [];
    const bank = (x: number, z: number) => {
      const shore = shoreAt(x, z);
      if (shore > -0.75 && shore < 0.3 && beds(x, z) > 0.35 && !onWaterPath(x - 1.5, z) && !(x > POOL.x + 3 && Math.abs(z - POOL.z + 0.5) < 2.6)) where.push([x, z]);
    };
    for (let i = 0; i < 420; i++) {
      const a = rand() * 6.3;
      const out = 0.8 + rand() * 0.4;
      bank(POOL.x + Math.cos(a) * POOL.rx * out, POOL.z + Math.sin(a) * POOL.rz * out);
    }
    for (const p of streamLine) if (rand() < 0.7) bank(p.x + (rand() < 0.5 ? -1 : 1) * p.half * (0.8 + rand() * 0.3), p.z + rand() * 1.5);
    soft(reedGeometry(rand, heads), 0.06, 46, where.map(([x, z]) => item(x, z, rand() * 6.3, 0.75 + rand() * 0.45, tinted(greens))), reeds, true);
  }
  for (let i = 0; i < 2; i++) {
    const where: Array<[number, number]> = [];
    for (const p of streamLine) for (let k = 0; k < 9; k++) where.push([p.x + (rand() < 0.5 ? -1 : 1) * (p.half + 0.1 + rand() * 1.1), p.z + (rand() - 0.5) * 2]);
    for (let k = 0; k < 330; k++) {
      const [a, out] = [rand() * 6.3, 1.02 + rand() * 0.24];
      where.push([POOL.x + Math.cos(a) * POOL.rx * out, POOL.z + Math.sin(a) * POOL.rz * out]);
    }
    soft(grassGeometry(rand), 0.4, 30, where.filter(([x, z]) => shoreAt(x, z) > 0.12 && shoreAt(x, z) < 1.6).map(([x, z]) => item(x, z, rand() * 6.3, 1 + rand() * 0.75, tinted(greens))));
  }

  // ----- Nobody has lived here for years: the yard stands high, and weeds crowd the walls, inside as well -----
  const yard = (count: number): Array<[number, number]> =>
    Array.from({ length: count }, () => [HOUSE.x + (rand() - 0.5) * 12, HOUSE.z + 0.6 + (rand() - 0.5) * 10] as [number, number]).filter(([x, z]) => !trodden(x, z));
  const byWalls = (count: number, inside: number): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    while (out.length < count) {
      const off = rand() < inside ? -(0.2 + rand() * rand() * 0.6) : 0.18 + rand() * rand() * 0.7;
      const [hx, hz] = [HOUSE.halfX + off, HOUSE.halfZ + off];
      const along = rand() * 2 - 1;
      const [x, z] = rand() < hx / (hx + hz) ? [along * hx, rand() < 0.5 ? hz : -hz] : [rand() < 0.5 ? hx : -hx, along * hz];
      if (z > 0 && Math.abs(x) < 0.65) continue; // the doorway
      out.push([HOUSE.x + x, HOUSE.z + z]);
    }
    return out;
  };
  for (let i = 0; i < 2; i++) {
    soft(grassGeometry(rand), 0.4, 30, [
      ...yard(420).map(([x, z]) => item(x, z, rand() * 6.3, 1.05 + rand() * 0.7, tinted([0xf2f0d0, 0xe6d9a0, 0xdcecc8]))),
      ...byWalls(190, 0.22).map(([x, z]) => item(x, z, rand() * 6.3, 1.0 + rand() * 0.9, tinted(greens))),
    ]);
  }
  soft(fernGeometry(rand), 0.1, 36, [...yard(16), ...byWalls(34, 0.12)].map(([x, z]) => item(x, z, rand() * 6.3, 0.6 + rand() * 0.5, tinted(greens))));

  // ----- What fills the ground between all that (with luck of its own, so the rest of the woods grow as they did) -----
  plantGround({ level, soft: (geometry, sway, range, items) => soft(geometry, sway, range, items), item, trodden, clearing });

  // ----- Bushes and boulders -----
  const solidOptions: BatchOptions = { detail: 24 * QUALITY.detailReach, castShadow: true, ink };
  /** `sway` is for the leaves; trunks, branches and stones stand still. */
  const forestParts = (model: THREE.Object3D, sway: number, givesWay = false) => {
    const parts = partsOf(model);
    const seen = new Set<THREE.Material>();
    for (const part of parts) {
      const clumps = part.geometry.hasAttribute('_center');
      for (const m of [part.material, part.outline?.material]) {
        const leaf = part.material.alphaTest > 0;
        if (m && !seen.has(m)) addForestShader(m, leaf ? sway : 0, true, clumps, leaf && givesWay);
        if (m) seen.add(m);
      }
    }
    return parts;
  };
  /** Bushes between the trees, and a thicket around the outside, so that no bare horizon shows between the trunks. */
  const bushes = spots(380, (x, z) => !open(x, z, 1.3), 0.8).filter(([x, z]) => !onWaterPath(x, z)).map(([x, z]) => item(x, z, rand() * 6.3, 0.75 + rand() * 0.75, tinted(greens, 0.08)));
  for (const [x, z, s] of [[-2.9, -2.3, 0.75], [-0.4, -2.35, 0.6], [2.7, -2.5, 0.85], [-5.1, 2.4, 0.7], [4.4, -3.6, 0.8], [-2.95, 2.25, 0.45]]) bushes.push(item(HOUSE.x + x, HOUSE.z + z, rand() * 6.3, s, tinted(greens, 0.08)));
  // Those that bear fruit: round the yard, on the way to the pool, along the track and in the woods.
  // (Each near the place named, where there is room; with luck of its own.)
  const fruitBushes: BushPlace[] = [];
  {
    let own = 771;
    const luck = () => (own = (own * 16807) % 2147483647) / 2147483647;
    for (const [x, z] of [[-157.5, 5.5], [-141.5, 9.5], [-139, -9], [-158.5, -10], [-163, 9.5], [-162.5, -7], [-131, 4.5], [-122, -6.5], [-114, 3.5], [-147, 22], [-131, 17], [-146, -25], [-168, 17]]) {
      for (let i = 0; i < 120; i++) {
        const [a, r] = [i * 2.4, 0.28 * Math.sqrt(i)];
        const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
        // (Nor on the way the house is seen from the cave, nor in the outcrop: a bush there is drawn at no size, and its
        // berries were left hanging in the air over the grass.)
        if (shoreAt(px, pz) < 1.5 || onWaterPath(px, pz) || onCaveView(px, pz, 1.2) || inOutcrop(px, pz, 1.2) || Math.abs(pz - TRACK.z) < 1.7 && px > HOME_X || level.trees.some((t) => Math.hypot(t.x - px, t.z - pz) < t.radius + 1.15)) continue;
        fruitBushes.push({ x: px, z: pz, scale: 0.82 + luck() * 0.3, yaw: luck() * 6.3, kind: fruitBushes.length % 5 < 3 ? 'red' : 'blue' });
        break;
      }
    }
  }
  const besideFruit = (one: Item) => fruitBushes.some((b) => Math.hypot(b.x - one.x, b.z - one.z) < 1.5);
  const thicket: Item[] = [];
  for (let i = 0; i < 420; i++) {
    const a = (i / 420) * Math.PI * 2;
    const r = FOREST.radius - 9 + rand() * 13;
    const [x, z] = [FOREST.x + Math.cos(a) * r, FOREST.z + Math.sin(a) * r];
    const bush = item(x, z, rand() * 6.3, 1.9 + rand() * 1.6, tinted([0xb4c4a4, 0xa2b498], 0.1));
    if (shoreAt(x, z) > 0.9) thicket.push(bush);
  }
  /** What the gift of size can change (`sized`): each thing's copy in a batch, and its matrix as planted. */
  const planted = new Map<object, { item: Item; home: THREE.Matrix4 }>();
  const boulders: Boulder[] = [];
  /** The stones are in place (they wait for the far versions' simplifier). */
  let rocksPlaced: Promise<void> = Promise.resolve();
  const block = (x: number, z: number, rx: number, rz: number, top: number) => level.blockers.push({ x0: x - rx, x1: x + rx, z0: z - rz, z1: z + rz, y0: 0, y1: top, round: (rx + rz) / 2 });
  {
    const bankStones: Item[] = [];
    const bankStone = (x: number, z: number, s: number) => {
      const shore = shoreAt(x, z);
      if (shore > 0.7 || shore < -0.9 || onWaterPath(x, z)) return;
      // (Flatter than they are wide, as stones worn by water are: full height, the hero kneeling to drink at the pool
      // had a shin 5 cm into one, ?verify.)
      const one = item(x, z, rand() * 6.3, s, undefined, 0.72);
      one.matrix.elements[13] -= 0.08 * s;
      bankStones.push(one);
      if (s > 0.4) level.blockers.push({ x0: x - 0.5 * s, x1: x + 0.5 * s, z0: z - 0.5 * s, z1: z + 0.5 * s, y0: -1, y1: landHeight(x, z) + 0.6 * s, round: 0.5 * s });
    };
    // The stones are rocks made in code (rocks/rockShape.ts, docs/rocks.md): a few shapes of each, shared out.
    // (A material each: the forest's shader is added to a model's materials once per model, forestParts.)
    const shapes = (kind: RockKind, seeds: number[], scale: number, fineness: number, paint: () => THREE.Material) =>
      seeds.map((seed) => new THREE.Group().add(makeRock(kind, paint(), { seed, scale, fineness })));
    // (The blob boulders they replace took six of the woods' luck: taken still, so everything after grows where it did.)
    for (let i = 0; i < 6; i++) rand();
    // (Each wears its skin: drawn by Gemini when there, else drawn in code. rocks/skins.ts, docs/gemini-art-brief.md.)
    const dry = () => {
      const m = rockMaterial({ moss: 0.55 });
      wearStoneSkin(m, 'boulder');
      return m;
    };
    const wet = () => {
      const m = rockMaterial({ moss: 0.25, wetBelow: WATER_Y + 0.14 });
      wearStoneSkin(m, 'wet', 1.6);
      return m;
    };
    const items = spots(46, (x, z) => !open(x, z, 1.6), 0.8).map(([x, z]) => {
      const s = 0.6 + rand() * 1.1;
      block(x, z, 0.5 * s, 0.5 * s, 0.6 * s);
      const one = item(x, z, rand() * 6.3, s);
      const boulder: Boulder = { x, z, scale: s, blocker: level.blockers[level.blockers.length - 1] };
      boulders.push(boulder);
      planted.set(boulder, { item: one, home: one.matrix.clone() });
      return one;
    });
    // Stones in the stream and round the pool, some of them awash. The big ones are gone round.
    for (const p of streamLine) {
      for (let i = 0; i < 2; i++) {
        const [a, out] = [rand() * 6.3, p.half * (0.75 + rand() * 0.45)];
        bankStone(p.x + Math.cos(a) * out, p.z + Math.sin(a) * out, 0.16 + rand() ** 2 * 0.6);
      }
    }
    for (let i = 0; i < 60; i++) {
      const a = rand() * 6.3;
      bankStone(POOL.x + Math.cos(a) * (POOL.rx + rand() * 0.9 - 0.4), POOL.z + Math.sin(a) * (POOL.rz + rand() * 0.9 - 0.4), 0.14 + rand() ** 2 * 0.65);
    }
    // (The boulders were blobs of the size of `scale` 1 here: about 1.1 m across. A boulder is 2.2 m and a stone 0.65.)
    const share = (models: THREE.Group[], all: Item[]) =>
      models.forEach((model, k) => batches.push(new Batch(group, forestParts(model, 0), all.filter((_, i) => i % models.length === k), solidOptions)));
    // (Once the simplifier is in, as for the trees: their far versions are made from it.)
    rocksPlaced = farModelsReady.then(() => {
      share(shapes('boulder', [1, 2, 3], 0.5, 0.75, dry), items);
      share(shapes('stone', [1, 2], 1.4, 0.5, wet), bankStones);
    });
  }

  // ----- Models: the trees, and the stumps, fallen trunks and saplings between them -----
  const treeItems = new Map<TreeInstance, { item: Item; batch: Batch; model: THREE.Group }>();
  /** Each tree's size as planted, and as the gift has it now (1: as planted). */
  const plantedScale = new Map<TreeInstance, number>();
  const giftScale = new Map<TreeInstance, number>();
  const treeModels = new Map<TreeKind, THREE.Object3D>();

  const loadTrees = async (kind: TreeKind) => {
    const mine = level.trees.filter((t) => t.kind === kind);
    // (Before waiting: luck taken as each model arrives would colour the woods differently every time.)
    const tints = kind === 'tree_dead_a' ? [0xffffff, 0xe6e0da] : kind.startsWith('tree_pine') ? [0xffffff, 0xe2f2e2, 0xf6f2d6] : [0xffffff, 0xf4f6cc, 0xffe6b8, 0xdcecc4];
    const items = mine.map((t) => item(t.x, t.z, t.yaw, t.scale, tinted(tints, 0.08)));
    const [model] = await Promise.all([loadStaticGlb(`land/${kind}.glb`), farModelsReady]);
    if (!model) {
      for (const t of mine) level.group.add(t.placeholder);
      return;
    }
    const parts = forestParts(model, 0.0011);
    treeModels.set(kind, model);
    // A struck tree is drawn alone, not as one of many: its shaders made under the loading screen, not at the first blow.
    toWarm.add(model.clone());
    const batch = new Batch(group, parts, items, { detail: 26 * QUALITY.detailReach, castShadow: true, ink });
    batches.push(batch);
    mine.forEach((t, i) => {
      treeItems.set(t, { item: items[i], batch, model });
      planted.set(t, { item: items[i], home: items[i].matrix.clone() });
      plantedScale.set(t, t.scale);
    });
  };

  const scatterModel = async (path: string, sway: number, items: Item[], givesWay = false) => {
    const [model] = await Promise.all([loadStaticGlb(path), farModelsReady]);
    if (model) batches.push(new Batch(group, forestParts(model, sway, givesWay), items, solidOptions));
  };
  const saplings = spots(150, (x, z) => !open(x, z, 1.2), 0.7).map(([x, z]) => item(x, z, rand() * 6.3, 0.6 + rand() * 0.8));
  for (const [x, z, s] of [[-4.5, 3.3, 1.2], [3.5, -2.9, 1.35], [-3.9, -3.3, 1.0], [4.3, 3.4, 0.9], [-1.7, -3.2, 1.5]]) saplings.push(item(HOUSE.x + x, HOUSE.z + z, rand() * 6.3, s));
  for (const it of [...bushes, ...saplings]) lowItems.add(it);
  const solids: Array<[number, number]> = [];
  const solidSpots = (count: number, gap: number) =>
    spots(count, (x, z) => {
      if (open(x, z, gap) || shoreAt(x, z) < 1.2 || solids.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 5)) return false;
      solids.push([x, z]);
      return true;
    });
  const stumps = (count: number) =>
    solidSpots(count, 1.5).map(([x, z]) => {
      const s = 0.75 + rand() * 0.45;
      block(x, z, 0.34 * s, 0.34 * s, 0.65 * s);
      return item(x, z, rand() * 6.3, s);
    });
  const fallen: Forest['fallen'] = solidSpots(16, 2.2).map(([x, z], i) => ({
    species: (i % 3 === 2 ? 'birch' : 'oak') as 'oak' | 'birch',
    x,
    z,
    yaw: rand() * 6.3,
    length: 1.9 + rand() * 1.2,
    radius: 0.2 + rand() * 0.12,
    // (None in the outcrop's rock: one lay through the cave's wall at its mouth. Taken out after its luck is drawn.)
  })).filter((f) => !inOutcrop(f.x, f.z, f.length / 2 + 0.5));

  const fruitItems = (kind: BushPlace['kind']) =>
    fruitBushes.filter((b) => b.kind === kind).map((b) => {
      const one = item(b.x, b.z, b.yaw, b.scale, new THREE.Color(kind === 'red' ? 0xe2f0c8 : 0xc9e2d2));
      planted.set(b, { item: one, home: one.matrix.clone() });
      return one;
    });
  const ready = Promise.all([
    ...TREE_KINDS.map(loadTrees),
    scatterModel('land/bush_a.glb', 0.01, [...thicket, ...bushes.filter((b, i) => i % 3 !== 0 && !besideFruit(b)), ...fruitItems('red')], true),
    scatterModel('land/bush_b.glb', 0.01, [...bushes.filter((b, i) => i % 3 === 0 && !besideFruit(b)), ...fruitItems('blue')], true),
    scatterModel('land/tree_sapling.glb', 0.02, saplings),
    scatterModel('land/stump_oak.glb', 0, stumps(9)),
    scatterModel('land/stump_pine.glb', 0, stumps(7)),
    scatterModel('land/stump_birch.glb', 0, stumps(6)),
    rocksPlaced,
  ]).then(() => undefined);

  const alone = new Map<TreeInstance, { root: THREE.Object3D; upper: THREE.Object3D }>();
  const standAlone = (tree: TreeInstance) => {
    const known = alone.get(tree);
    if (known) return known;
    const entry = treeItems.get(tree);
    let root: THREE.Object3D = tree.placeholder;
    if (entry) {
      root = entry.model.clone();
      root.position.set(tree.x, 0, tree.z);
      root.rotation.y = tree.yaw;
      // (As planted, times what the gift has made of it: `tree.scale` is whatever its owner has set it to.)
      root.scale.setScalar((plantedScale.get(tree) ?? tree.scale) * (giftScale.get(tree) ?? 1));
      entry.item.gone = true;
      entry.batch.dirty = true;
    }
    level.group.add(root);
    root.updateMatrixWorld(true);
    const own = { root, upper: root.getObjectByName('upper') ?? root };
    alone.set(tree, own);
    return own;
  };

  const sized: Forest['sized'] = (thing, k) => {
    const mine = planted.get(thing);
    if (!mine || !(k > 0) || !Number.isFinite(k)) return false;
    // From its foot: its own origin is on the ground.
    mine.item.matrix.copy(mine.home).scale(_scale.setScalar(k));
    // (The few batches it could be in are chosen again; it is one of hundreds of copies, and costs nothing more to draw.)
    for (const batch of batches) if (batch.items.includes(mine.item)) batch.dirty = true;
    const tree = thing as TreeInstance;
    if (plantedScale.has(tree)) {
      giftScale.set(tree, k);
      // A tree that has been struck is an object of its own, and its cuts with it.
      alone.get(tree)?.root.scale.setScalar(plantedScale.get(tree)! * k);
    }
    return true;
  };

  const cam = new THREE.Vector3();
  const lastFocus = new THREE.Vector3();
  // ----- Only what the camera can see is drawn, beyond what stands round him (`?allround` draws it all, to compare) -----
  const view: View = { x: 0, z: 0, fx: 0, fz: 1, cos: -1, turn: 0 };
  const allRound = typeof location !== 'undefined' && new URLSearchParams(location.search).has('allround');
  const ahead = new THREE.Vector3();
  /** The wedge the view was last set to: where the camera was, which way it looked, and half its angle. */
  const set = { x: Infinity, z: Infinity, yaw: 0, half: -1 };
  const lookRound = (camera: THREE.PerspectiveCamera) => {
    if (allRound || !camera.isPerspectiveCamera) return;
    camera.getWorldDirection(ahead);
    const flat = Math.hypot(ahead.x, ahead.z);
    // Half the picture's width as an angle on the ground: wider the more the camera looks down or up.
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const reach = flat - tv * Math.abs(ahead.y);
    const half = reach > 0.2 ? Math.atan2(tv * camera.aspect, reach) + VIEW_MARGIN : Math.PI;
    const yaw = Math.atan2(ahead.x, ahead.z);
    const turned = Math.abs(Math.atan2(Math.sin(yaw - set.yaw), Math.cos(yaw - set.yaw)));
    const all = half >= Math.PI * 0.75;
    if (all ? set.half < Math.PI : set.half >= Math.PI || turned > VIEW_TURN || Math.abs(half - set.half) > 0.05 || Math.hypot(cam.x - set.x, cam.z - set.z) > VIEW_MOVE) {
      Object.assign(set, { x: cam.x, z: cam.z, yaw, half: all ? Math.PI : half });
      view.fx = ahead.x / (flat || 1);
      view.fz = ahead.z / (flat || 1);
      view.x = cam.x - view.fx * VIEW_BACK;
      view.z = cam.z - view.fz * VIEW_BACK;
      // (Wider by the turn it allows, so nothing at the picture's edge is missing before the next choosing.)
      view.cos = all ? -1 : Math.cos(Math.min(Math.PI, half + VIEW_TURN));
      view.turn++;
    }
  };
  const update = (dt: number, camera: THREE.Camera, focus: THREE.Vector3, feet: { x: number; y: number; z: number }, renderer: THREE.WebGLRenderer) => {
    uniforms.uForestHero.value.set(feet.x, feet.y, feet.z);
    uniforms.uForestTime.value += dt;
    camera.getWorldPosition(cam);
    lastFocus.copy(focus);
    uniforms.uForestFocus.value = cam.distanceTo(focus);
    renderer.getDrawingBufferSize(uniforms.uForestRes.value);
    uniforms.uForestFeet.value = _feet.set(feet.x, feet.y, feet.z).project(camera).y * 0.5;
    for (const [tree, { item: it, batch }] of treeItems) {
      const inside = Math.hypot(tree.x - cam.x, tree.z - cam.z) < 2.75 * tree.scale && cam.y < 7.8 * tree.scale;
      if (inside !== !!it.noOutline) {
        it.noOutline = inside;
        batch.dirty = true;
      }
    }
    lookRound(camera as THREE.PerspectiveCamera);
    for (const batch of batches) batch.update(focus.x, focus.z, view);
  };

  const clearedBy = new Map<string, Array<[Item, Batch]>>();
  const clearGround: Forest['clearGround'] = (name, under) => {
    const was = clearedBy.get(name) ?? [];
    for (const [it, batch] of was) {
      it.gone = false;
      batch.dirty = true;
    }
    const now: Array<[Item, Batch]> = [];
    if (under) {
      for (const batch of batches) {
        const low = lowBatches.has(batch);
        for (const it of batch.items) {
          if (it.gone || !(low || lowItems.has(it)) || !under(it.x, it.z)) continue;
          it.gone = true;
          batch.dirty = true;
          now.push([it, batch]);
        }
      }
    }
    clearedBy.set(name, now);
    return { cleared: now.length, back: was.length };
  };

  const clearFor: Forest['clearFor'] = (small) =>
    uniforms.uForestSmall.value.forEach((at, i) => {
      const one = small[i];
      if (one) at.set(one.x, 0, one.z, one.radius);
      else at.set(0, 0, 0, 0);
    });

  const ground = level.group.getObjectByName('Ground');
  return {
    standAlone,
    boulders,
    sized,
    clearGround,
    update,
    ready,
    treeModels,
    fallen,
    fruitBushes,
    clearFor,
    plain: [undergrowth, ink, floor, ...(ground ? [ground] : [])],
    mirrored: (on) => {
      if (on) uniforms.uForestFocus.value = -1000;
      else uniforms.uForestFocus.value = cam.distanceTo(lastFocus);
    },
  };
}
