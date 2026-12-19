import * as THREE from 'three';
import type { FeatureDef } from '../features';
import { unlitLight } from './daytime';
import { WATER_Y } from './land';
import type { Water } from './water';
import { CAVE_LINE, FALLS, faceZ, inCave, inOutcrop, MOUTH, OUTCROP, UPPER_POOL } from './outcropPlace';
import { rockMaterial } from './rocks/rockMaterial';
import { wearStoneSkin } from './rocks/skins';
import { growIvy, ivyMaterial } from './ivy';
import { makeRock } from './rocks/rocks';
import { QUALITY } from '../quality';
import { attachInkOutline } from '../../engine3d/toonMaterial';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { splitForRays } from './raySplit';
import type { RockKind } from './rocks/rockShape';
import type { TreeKind } from './level';

/**
 * The outcrop at the north end of the stream (step 3 of docs/episodes-one-and-two.md; docs/outcrop.md): a crescent
 * of rock built of the rocks made in code (rocks/), the small falls over its middle into the upper pool, and behind
 * them, at its foot, the dark mouth of the cave, closed until the cave is built. Where it all is: outcropPlace.ts.
 */

/** One piece of the rock: its kind and seed, its size, where it stands (across from the falls, back from the face, up), and its turn. */
interface Piece {
  kind: RockKind;
  seed: number;
  scale: number;
  across: number;
  back: number;
  up: number;
  yaw?: number;
  /** Near the falls: wet up to this height. */
  wet?: boolean;
}

/** The pieces, by hand: the foot of the face, the beam over the mouth, the row above it, the mass behind, the ends and the foot. */
const PIECES: Piece[] = [
  // Standing either side of the mouth, just clear of the curtain of water.
  { kind: 'pillar', seed: 13, scale: 1.0, across: -2.95, back: -0.1, up: 0, yaw: 0.3, wet: true },
  { kind: 'pillar', seed: 14, scale: 1.05, across: 3.0, back: -0.1, up: 0, yaw: -0.4, wet: true },
  // Big rocks against the foot of the wall, either side of the pool (the owner liked the first outcrop, built of them).
  { kind: 'ledge', seed: 11, scale: 1.6, across: -7.4, back: 0.4, up: 0, yaw: 0.12 },
  { kind: 'ledge', seed: 12, scale: 1.25, across: -4.6, back: -0.6, up: 0, yaw: 0.9, wet: true },
  { kind: 'ledge', seed: 15, scale: 1.3, across: 4.8, back: -0.5, up: 0, yaw: -0.8, wet: true },
  { kind: 'ledge', seed: 16, scale: 1.7, across: 8.0, back: 0.5, up: 0, yaw: -0.14 },
  // And on its top.
  { kind: 'ledge', seed: 21, scale: 1.8, across: -8.6, back: 2.6, up: 4.0, yaw: 0.05 },
  { kind: 'ledge', seed: 22, scale: 1.6, across: 4.4, back: 2.8, up: 4.7, yaw: -0.08 },
  { kind: 'ledge', seed: 33, scale: 1.4, across: 9.4, back: 2.0, up: 3.4, yaw: -0.2 },
  // Broken pieces on the skyline, so the top is not one line.
  { kind: 'ledge', seed: 18, scale: 1.1, across: -7.2, back: 2.2, up: 4.7, yaw: 0.2 },
  { kind: 'boulder', seed: 36, scale: 0.8, across: -3.4, back: 2.6, up: 5.3, yaw: 0.9 },
  { kind: 'ledge', seed: 20, scale: 1.0, across: 6.4, back: 2.4, up: 4.9, yaw: -0.25 },
  { kind: 'pillar', seed: 37, scale: 0.8, across: 9.8, back: 1.6, up: 2.6, yaw: 0.6 },
  // The ends, where the crescent runs into the woods.
  { kind: 'boulder', seed: 25, scale: 1.0, across: -12.4, back: -0.2, up: 0, yaw: 1.1 },
  { kind: 'boulder', seed: 26, scale: 0.95, across: 12.4, back: -0.2, up: 0, yaw: -0.7 },
  // Fallen at the foot, by the pool.
  { kind: 'boulder', seed: 27, scale: 0.45, across: -4.3, back: -2.2, up: 0, yaw: 0.5, wet: true },
  { kind: 'stone', seed: 28, scale: 1.6, across: 4.0, back: -2.6, up: 0, yaw: 1.4, wet: true },
  { kind: 'slab', seed: 29, scale: 0.45, across: -3.0, back: -5.0, up: 0, yaw: 0.6, wet: true },
];

/** Where a piece stands in the world. */
const placeOf = (p: Piece) => {
  const x = OUTCROP.x + p.across;
  return new THREE.Vector3(x, p.up, faceZ(x) - p.back);
};

// ----- The wall: the face, its top and its back, as one surface -----

const hash2 = (x: number, y: number) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const noise2 = (x: number, y: number) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j];
  const [a, b] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)];
  return (hash2(i, j) * (1 - a) + hash2(i + 1, j) * a) * (1 - b) + (hash2(i, j + 1) * (1 - a) + hash2(i + 1, j + 1) * a) * b;
};
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** How high the wall stands at `s` metres across from the falls: lower toward the ends, and down to the lip at the notch. */
function wallHeight(s: number): number {
  const w = OUTCROP.halfWidth;
  const ends = 1 - smoothstep(w - 3.5, w + 0.5, Math.abs(s));
  const shoulders = 1 - 0.3 * (s / w) ** 2;
  const rough = (noise2(s * 0.35, 3.1) - 0.5) * 1.1;
  const notch = Math.exp(-((s / (FALLS.width * 0.75)) ** 2));
  const full = OUTCROP.height * shoulders + rough;
  return (full + (FALLS.lipY - 0.12 - full) * notch) * ends;
}

/**
 * How far the face stands out (+) or is set back (−) from its line, at `s` across and `y` up: beds of stone about a
 * metre thick, each in blocks a few metres wide stepping in and out, leaning back a little as it rises, and the mouth
 * cut back into it at its foot. Also how much light the place gets (1 open, less in joints and the mouth).
 */
function faceOut(s: number, y: number): [number, number, number] {
  // Beds of uneven thickness, a little tilted and bent, so they do not read as planks.
  const level = y / 1.15 + 0.07 * s + 0.9 * noise2(s * 0.09, 1.3) + 0.35 * noise2(s * 0.3, y * 0.2 + 7);
  const bed = Math.floor(level);
  const inBed = level - bed;
  // Blocks across each bed, of uneven width, standing in or out; and, here and there, a whole column of them.
  const across = s / (1.7 + 1.4 * hash2(bed * 0.7, 9.1)) + 0.8 * noise2(bed * 1.7, 2.2);
  const block = Math.floor(across);
  const inBlock = across - block;
  // (Small steps: a block standing well out over the bed below made a dark slot under it that read as a window.)
  const step = (hash2(bed * 3.1, block * 1.9) - 0.5) * 0.28 + (noise2(s * 0.18, 4.4) - 0.5) * 0.6;
  // A short slope under each bed into the joint (kept shallow: deeper, the joints showed as black pockets).
  const joint = smoothstep(0.0, 0.12, inBed) * smoothstep(1.0, 0.92, inBed);
  const crack = smoothstep(0.0, 0.05, inBlock) * smoothstep(1.0, 0.95, inBlock);
  let out = step - 0.1 * (1 - joint) - 0.06 * (1 - crack) - 0.07 * y + (noise2(s * 0.9, y * 0.9) - 0.5) * 0.16;
  let light = 0.6 + 0.4 * Math.min(joint, 0.4 + 0.6 * crack);
  // The mouth: a hole back into the rock behind the falls, darker the further in.
  const m = smoothstep(MOUTH.halfWidth + 0.15, MOUTH.halfWidth - 0.2, Math.abs(s - (MOUTH.x - OUTCROP.x))) * smoothstep(MOUTH.height + 0.1, MOUTH.height - 0.35, y);
  if (m > 0) {
    out -= 2.6 * m;
    light *= 1 - 0.92 * m;
  }
  return [out, light, m];
}

/** The outcrop's wall as one surface: up the face, over the top and down the back, column by column across the crescent. */
function wallGeometry(): THREE.BufferGeometry {
  const w = OUTCROP.halfWidth + 0.8;
  const position: number[] = [];
  const shade: number[] = [];
  const index: number[] = [];
  let rows = 0;
  let cols = 0;
  const holes: boolean[] = [];
  for (let s = -w; s <= w + 1e-6; s += 0.22) {
    cols++;
    const x = OUTCROP.x + s;
    const foot = faceZ(x);
    const slope = (faceZ(x + 0.1) - faceZ(x - 0.1)) / 0.2;
    const [nx, nz] = [-slope / Math.hypot(slope, 1), 1 / Math.hypot(slope, 1)];
    const h = wallHeight(s);
    const column: Array<[number, number, number, number]> = [];
    const open: boolean[] = [];
    // Up the face (a little below the ground to start, so there is no gap at the foot).
    const faceRows = 44;
    for (let k = 0; k <= faceRows; k++) {
      const y = -0.3 + ((h + 0.3) * k) / faceRows;
      const [out, light, m] = faceOut(s, y);
      column.push([x + nx * out, y, foot + nz * out, light]);
      // The back of the mouth's hollow is open: the cave goes on from there (CAVE in outcropPlace.ts).
      // (Wide: kept to the deepest part, the hollow's own sides showed inside the cave's entrance, pale with black edges.)
      open.push(m > 0.35);
    }
    // Over the top: a rounded back of rock, mossy where it is level, rising behind the face into a hill over the cave.
    const [topOut] = faceOut(s, h);
    const topRows = 34;
    const hill = Math.min(1, h / OUTCROP.height);
    for (let k = 1; k <= topRows; k++) {
      const t = k / topRows;
      const back = topOut - 0.4 - t * OUTCROP.depth;
      const swell = (0.35 + 0.6 * noise2(s * 0.4, t * 9)) * Math.sin(Math.PI * Math.min(1, t * 6)) * Math.min(1, h / 2);
      const rise = 3.4 * smoothstep(0.03, 0.3, t) * (1 - smoothstep(0.82, 1, t)) * hill + (noise2(s * 0.25, t * 6) - 0.5) * 0.9 * hill;
      const y = h + swell + rise - 0.6 * smoothstep(0.85, 1, t) * h;
      column.push([x + nx * back, y, foot + nz * back, 0.95]);
      open.push(false);
    }
    // Down the back, into the ground.
    const last = column[column.length - 1];
    for (let k = 1; k <= 6; k++) {
      const t = k / 6;
      column.push([last[0] - nx * t * 1.2, last[1] * (1 - t) - 0.4 * t, last[2] - nz * t * 1.2, 0.8]);
      open.push(false);
    }
    holes.push(...open);
    rows = column.length;
    for (const [px, py, pz, light] of column) {
      position.push(px, py, pz);
      shade.push(light, light, light);
    }
  }
  for (let c = 0; c < cols - 1; c++) {
    for (let r = 0; r < rows - 1; r++) {
      const a = c * rows + r;
      const b = (c + 1) * rows + r;
      if (holes[a] && holes[a + 1] && holes[b] && holes[b + 1]) continue;
      // (Facing out: across, then up, is counter-clockwise from in front. The other way round it faced into the rock and drew black.)
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // Sharp where a bed steps out, smooth where the stone is worn.
  g = mergeVertices(toCreasedNormals(g, THREE.MathUtils.degToRad(40)));
  g.computeBoundingSphere();
  return g;
}

// ----- The falls -----

/**
 * The way the water goes over the lip and down: out at about 1.2 m/s and falling freely, to the pool. A rounded column,
 * not a flat strip: an oval across, as wide as the falls and about half a metre deep, wider as it falls, so that from
 * the side it is still water (a flat strip, seen from the side, was two thin lines: the owner's picture). `grow`
 * makes it a little bigger all round, for the streaks drawn over the body.
 */
function fallsGeometry(grow = 1): THREE.BufferGeometry {
  const rows = 40;
  const around = 20;
  const [top, bottom] = [FALLS.lipY, WATER_Y - 0.1];
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let along = 0;
  let last: THREE.Vector3 | null = null;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    // The first stretch goes over the lip; then it falls.
    const over = Math.min(1, t / 0.08);
    const drop = Math.max(0, (t - 0.08) / 0.92);
    const y = top + 0.12 * (1 - over) - (top - bottom) * drop * drop * 0.15 - (top - bottom) * drop * 0.85;
    const fallen = Math.max(0, top - y);
    const z = FALLS.z - 0.9 + 0.9 * over + 1.2 * Math.sqrt((2 * fallen) / 9.8);
    const mid = new THREE.Vector3(FALLS.x + 0.05 * Math.sin(drop * 5.1), y, z);
    if (last) along += mid.distanceTo(last);
    last = mid;
    // (Not ruler-straight down its sides: it swells and narrows a little as it falls.)
    const halfW = (FALLS.width / 2) * grow * (1 + 0.3 * drop) * (1 + 0.025 * Math.sin(along * 2.3 + 0.7) + 0.015 * Math.sin(along * 5.9));
    // Thin over the lip, rounder as it falls and the water spreads.
    const halfD = (0.12 + 0.2 * drop) * grow * over;
    for (let k = 0; k <= around; k++) {
      const a = (k / around) * Math.PI * 2;
      position.push(mid.x + Math.cos(a) * halfW, y, mid.z + Math.sin(a) * halfD);
      uv.push(k / around, along);
    }
    if (r < rows) {
      for (let k = 0; k < around; k++) {
        const i = r * (around + 1) + k;
        const j = i + around + 1;
        index.push(i, j, i + 1, i + 1, j, j + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * Falling water as it is drawn in an anime. Two sheets: behind, the body of the water, darker and slower; in front,
 * white streaks running down fast. Both run down at a steady speed (their speed once grew with the height, and after
 * a few seconds that turned the pattern round so the water seemed to climb). White where the water bends over the
 * lip and where it breaks up low down; thin and torn at the edges.
 */
function fallsMaterial(time: { value: number }, front: boolean, through: Water['seeThrough']): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: time,
      uBehind: through.behind,
      uScreen: { value: through.screen },
      uUnlit: unlitLight,
      uDeep: { value: new THREE.Color(front ? 0x9ccfd0 : 0x4f8f95) },
      uMid: { value: new THREE.Color(front ? 0xc9e6e4 : 0x76afb2) },
      uFoam: { value: new THREE.Color(0xf6faf8) },
      uFront: { value: front ? 1 : 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vToEye;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vToEye = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uUnlit; uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uFoam; uniform float uFront;
      uniform sampler2D uBehind; uniform vec2 uScreen;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vToEye;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        // Down the fall at a steady speed: the front faster than the body behind it.
        float speed = mix(1.1, 2.6, uFront);
        float run = vUv.y * 0.55 - uTime * speed * 0.45;
        // Long streaks: stretched along the fall, narrow across it.
        // (Round the oval: uv.x goes once round it, about six metres.)
        float streak = n(vec2(vUv.x * mix(28.0, 44.0, uFront), run)) * 0.6 + n(vec2(vUv.x * 80.0, run * 2.7 + 3.0)) * 0.4;
        float lip = 1.0 - smoothstep(0.15, 0.7, vUv.y);
        float low = smoothstep(2.8, 4.8, vUv.y);
        float whiteAt = mix(0.66, 0.5, max(lip, low));
        vec3 c;
        if (uFront < 0.5) {
          // The body of the falls is the pool's own water, falling: the rock seen through it, bent a little by the
          // streaks, with the red taken out and the green-blue the pool gives back (water.ts), and the sky off it at
          // a slant.
          vec2 here = gl_FragCoord.xy / uScreen;
          vec2 bend = vec2(n(vec2(vUv.x * 6.0, run * 1.4)) - 0.5, n(vec2(vUv.x * 5.0 + 7.0, run)) - 0.5) * 0.014;
          vec3 behind = texture2D(uBehind, clamp(here + bend, 0.001, 0.999)).rgb;
          // (Half its own colour: all clear, the column read as a block of glass.)
          vec3 water = mix(behind * vec3(0.5, 0.78, 0.76) + vec3(0.04, 0.12, 0.11) * uUnlit, uDeep * uUnlit, 0.7);
          float facing = abs(dot(normalize(vNormal), normalize(vToEye)));
          // The painted tones over it, lighter where the streaks are.
          c = mix(water, mix(water, uMid * uUnlit, 0.6), step(0.46, streak));
          c = mix(c, uFoam, step(whiteAt, streak) * 0.85);
          // White where the column turns away from the eye, and over the lip: anime falls have white edges, and a
          // clear edge read as glass.
          float side = 1.0 - smoothstep(0.18, 0.55, facing);
          c = mix(c, uFoam * mix(0.92, 1.0, step(0.5, streak)), max(side * step(0.3, streak + 0.25 * side), lip * 0.85));
        } else {
          c = mix(uDeep, uMid, step(0.46, streak));
          c = mix(c, uFoam, step(whiteAt, streak));
          c = mix(c, uFoam, lip * 0.6);
        }
        // Thin and torn at the edges, torn more lower down.
        // Torn: open only low down, where the water breaks up (the column's sides are its own edges).
        float edge = 1.0;
        float torn = n(vec2(vUv.x * 20.0, run * 0.8 + 11.0));
        float body = mix(0.96, 0.0, uFront) + mix(0.0, 0.92, uFront) * step(0.5 - 0.15 * low, streak);
        float alpha = body * step(0.2 * low, 0.55 * torn + 0.3);
        // Ragged where the column turns away from the eye: torn into threads at its edges, not cut by a ruler.
        float turned = 1.0 - smoothstep(0.1, 0.45, abs(dot(normalize(vNormal), normalize(vToEye))));
        alpha *= step(turned * 0.85, torn * 0.7 + streak * 0.45);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(uFront < 0.5 ? c : c * uUnlit, alpha);
      }`,
  });
}

/** Foam where the falls come down: a churning white ring on the pool, in flat painted blobs. */
function foamMaterial(time: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uUnlit: unlitLight, uFoam: { value: new THREE.Color(0xf4f8f6) } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uUnlit; uniform vec3 uFoam;
      varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        // Blobs pushed out from the middle, boiling.
        float boil = n(vec2(a * 3.0, r * 5.0 - uTime * 1.6)) * 0.6 + n(vec2(a * 7.0 + 4.0, r * 9.0 - uTime * 2.4)) * 0.4;
        // Broken patches, thickest at the middle and gone by the rim (a solid disc filled the screen up close).
        float ring = smoothstep(1.0, 0.2, r);
        float foam = step(0.78 - 0.3 * ring, boil) * ring;
        if (foam < 0.05) discard;
        gl_FragColor = vec4(uFoam * uUnlit, 0.8 * smoothstep(0.0, 0.5, ring));
      }`,
  });
}

/**
 * The splash where the falls hit the pool: an open ring of foam thrown up round them, blobs boiling upward and thinning
 * out toward its top, cut out hard (as painted) and not faded.
 */
function splashMaterial(time: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uUnlit: unlitLight, uFoam: { value: new THREE.Color(0xf4f8f6) }, uShade: { value: new THREE.Color(0xb9d6d6) } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uUnlit; uniform vec3 uFoam; uniform vec3 uShade;
      varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 q = vec2(vUv.x * 18.0, vUv.y * 2.2 - uTime * 1.3);
        float boil = n(q) * 0.65 + n(q * 2.1 + 7.0) * 0.35;
        // Thick at the water, thin and broken toward the top.
        float keep = step(0.35 + 0.5 * vUv.y, boil);
        if (keep < 0.5) discard;
        vec3 c = mix(uShade, uFoam, step(0.5 + 0.45 * vUv.y, boil));
        gl_FragColor = vec4(c * uUnlit, 0.9 * (1.0 - vUv.y * 0.6));
      }`,
  });
}

/**
 * The mist where the falls come down: soft white veils that billow up from the water and thin away, as an anime
 * paints the damp air round a fall. Each veil is one flat card turned to the eye, its edge soft and its body moving.
 */
function mistMaterial(time: { value: number }, seed: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uSeed: { value: seed }, uFade: { value: 0 }, uUnlit: unlitLight },
    transparent: true,
    depthWrite: false,
    // (Turned to the game's camera; seen from another, as pictures from a command are, its back was culled.)
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uSeed; uniform float uFade; uniform float uUnlit;
      varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        // Soft at its edge, and lower down, where it comes out of the water.
        float soft = smoothstep(1.0, 0.25, length(p * vec2(1.0, 1.2)));
        vec2 q = p * 1.7 + vec2(uSeed * 3.7, uSeed * 1.3 - uTime * 0.28);
        float billow = n(q) * 0.6 + n(q * 2.3 + 5.0) * 0.4;
        float a = soft * smoothstep(0.3, 0.8, billow) * uFade;
        // In two soft steps, as painted, not smooth smoke.
        a = 0.18 * smoothstep(0.05, 0.12, a) + 0.12 * smoothstep(0.22, 0.32, a);
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(0.94, 0.97, 0.97) * uUnlit, a);
      }`,
  });
}

export const outcropFeature: FeatureDef = {
  name: 'outcrop',
  create: (world) => {
    const group = new THREE.Group();
    group.name = 'Outcrop';
    world.level.group.add(group);

    // ----- The rock -----
    // Painted stone on it all (paintedStone.ts, until the Gemini skins come: the same slot, rocks.md).
    const dry = rockMaterial({ moss: 0.75 });
    const wet = rockMaterial({ moss: 0.35, wetBelow: 2.4 });
    // (The skins: drawn by Gemini when there, else drawn in code. rocks/skins.ts, docs/gemini-art-brief.md.)
    wearStoneSkin(dry, 'cliff', 3.2);
    wearStoneSkin(wet, 'wet');
    for (const p of PIECES) {
      const rock = makeRock(p.kind, p.wet ? wet : dry, { seed: p.seed, scale: p.scale, fineness: QUALITY.rockFineness });
      rock.position.copy(placeOf(p));
      rock.rotation.y = p.yaw ?? 0;
      group.add(rock);
    }

    // ----- The wall, with the mouth cut into it (closed for now: the solid below goes across it) -----
    const wallPaint = rockMaterial({ moss: 0.8, wetBelow: 1.0 });
    wearStoneSkin(wallPaint, 'cliff');
    const wall = new THREE.Mesh(wallGeometry(), wallPaint);
    wall.name = 'Outcrop_Wall';
    wall.castShadow = true;
    wall.receiveShadow = true;
    attachInkOutline(wall, 0.03, 0x1b1612);
    group.add(wall);
    // The camera keeps off the wall as it is drawn, as well as the boxes of what is solid (raySplit.ts).
    for (const tile of splitForRays(wall, 4)) {
      tile.visible = false;
      group.add(tile);
      world.level.cameraSolids.push(tile);
    }

    // ----- Solid: to walk into, and for the camera -----
    // The whole hill, but for the cave inside it (outcropPlace.ts CAVE): in strips half a metre deep, each run of
    // solid cells across a strip one box, so walking stays cheap (a box a cell was some 3,000 to test each step).
    // Over the cave, the rock above its roof is solid for the camera, so it stays inside.
    const solid: THREE.BufferGeometry[] = [];
    const CELL = 0.5;
    const back = OUTCROP.z - OUTCROP.depth;
    const [left, right] = [OUTCROP.x - OUTCROP.halfWidth - 1, OUTCROP.x + OUTCROP.halfWidth + 1];
    const roofAt = (x: number, z: number) => {
      let best = CAVE_LINE[0];
      for (const p of CAVE_LINE) if (Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z)) best = p;
      return best.roof;
    };
    for (let z = back; z < OUTCROP.z + 4; z += CELL) {
      let run: number | null = null;
      const close = (x: number) => {
        if (run === null) return;
        world.level.blockers.push({ x0: run, x1: x, z0: z, z1: z + CELL, y0: -1, y1: OUTCROP.height });
        solid.push(new THREE.BoxGeometry(x - run, OUTCROP.height + 4, CELL).translate((run + x) / 2, (OUTCROP.height + 4) / 2 - 0.5, z + CELL / 2));
        run = null;
      };
      for (let x = left; x < right; x += CELL) {
        const [cx, cz] = [x + CELL / 2, z + CELL / 2];
        const rock = cz < faceZ(cx) + 0.35 && inCave(cx, cz) < 0.3;
        if (rock && run === null) run = x;
        if (!rock) close(x);
        // Over the cave: rock above its roof, for the camera only.
        if (inCave(cx, cz) >= 0.3) {
          const roof = roofAt(cx, cz);
          // (From 40 cm under the roof: from the roof itself, the camera slipped into the rock over the mouth, where the
          // roof dips lower, and saw the ink outline from inside, black.)
          solid.push(new THREE.BoxGeometry(CELL, 12, CELL).translate(cx, roof - 0.4 + 6, cz));
        }
      }
      close(right);
    }
    // The rocks at the foot that stand out in front of the face are solid by their own size (a little inside it).
    for (const rock of group.children.filter((c) => c.name.startsWith('Rock_'))) {
      if (rock.position.y > 1) continue;
      const box = new THREE.Box3().setFromObject(rock).expandByScalar(-0.15);
      if (box.max.z < faceZ(rock.position.x) + 0.3) continue;
      world.level.blockers.push({ x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z, y0: -1, y1: box.max.y });
    }
    {
      const merged = new THREE.Mesh(mergeGeometries(solid), new THREE.MeshBasicMaterial());
      merged.name = 'Outcrop_Solid';
      // (In tiles, so the camera's rays test only the few they cross: raySplit.ts.)
      for (const tile of splitForRays(merged, 6)) {
        tile.visible = false;
        group.add(tile);
        world.level.cameraSolids.push(tile);
      }
      merged.geometry.dispose();
    }

    // ----- The falls -----
    const time = { value: 0 };
    const falls = new THREE.Mesh(fallsGeometry(), fallsMaterial(time, false, world.water.seeThrough));
    falls.name = 'Falls';
    // (After the pool, which copies what is behind it just before it is drawn: the falls read that copy.)
    falls.renderOrder = 3;
    // The white streaks, round the body of the water, a little outside it.
    const streaks = new THREE.Mesh(fallsGeometry(1.06), fallsMaterial(time, true, world.water.seeThrough));
    streaks.name = 'Falls_Streaks';
    streaks.renderOrder = 4;
    group.add(falls, streaks);
    // The foam where they land.
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(FALLS.width * 2.0, 3.2).rotateX(-Math.PI / 2), foamMaterial(time));
    foam.position.set(FALLS.x, WATER_Y + 0.02, FALLS.z + 1.3);
    foam.name = 'Falls_Foam';
    foam.renderOrder = 5;
    group.add(foam);
    // The splash thrown up round them: an open ring, wider at its top, as wide as the falls where they land.
    const splash = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.8, 0.9, 32, 1, true), splashMaterial(time));
    splash.scale.set(FALLS.width * 0.72, 1, 0.75);
    splash.position.set(FALLS.x, WATER_Y + 0.4, FALLS.z + 1.25);
    splash.name = 'Falls_Splash';
    splash.renderOrder = 5;
    group.add(splash);
    // Where they land, and the spray that goes up from there.
    const landing = new THREE.Vector3(FALLS.x, WATER_Y, FALLS.z + 1.25);
    // The mist: veils that rise from where the water lands, grow and thin away, one after another.
    const MIST = 7;
    const veils = Array.from({ length: MIST }, (_, i) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mistMaterial(time, i * 1.37 + 0.4));
      mesh.renderOrder = 6;
      mesh.name = 'Falls_Mist';
      group.add(mesh);
      return { mesh, life: i / MIST, side: (i % 2 ? 1 : -1) * (0.3 + 0.5 * ((i * 0.61) % 1)), out: (i * 0.37) % 1 };
    });
    // ----- Ivy over it, the house's own (ivy.ts): on the wall and the big rocks, in patches -----
    void ivyMaterial().then((leaf) => {
      if (!leaf) return;
      const stones = [wall, ...group.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh && c.name.startsWith('Rock_'))];
      // (Not in the mouth: ivy grew on the hollow there and showed inside the cave.)
      group.add(growIvy(stones, leaf, { tries: 5500, seed: 3, size: [0.4, 0.8], cover: 0.3, patchScale: 0.85, where: (p) => inCave(p.x, p.z) < -1.2 }));
    });

    // ----- Trees on its top, once the woods' models are in: the same trees, rooted on the rock -----
    const TOP_TREES: Array<{ kind: TreeKind; across: number; back: number; scale: number; yaw: number }> = [
      { kind: 'tree_pine_a', across: -9.5, back: 5.5, scale: 0.9, yaw: 0.4 },
      { kind: 'tree_oak_a', across: -5.2, back: 7.0, scale: 0.85, yaw: 2.1 },
      { kind: 'tree_birch_a', across: -1.8, back: 6.2, scale: 0.8, yaw: 1.2 },
      { kind: 'tree_oak_b', across: 3.2, back: 6.8, scale: 0.9, yaw: 4.0 },
      { kind: 'tree_pine_b', across: 7.4, back: 5.2, scale: 1.0, yaw: 0.9 },
      { kind: 'tree_oak_a', across: 10.4, back: 3.6, scale: 0.7, yaw: 3.2 },
      // Further back, the woods on the hill over the cave.
      { kind: 'tree_oak_b', across: -8.0, back: 12.0, scale: 1.0, yaw: 0.3 },
      { kind: 'tree_pine_a', across: 1.5, back: 13.5, scale: 1.1, yaw: 2.6 },
      { kind: 'tree_birch_a', across: 8.5, back: 11.0, scale: 0.9, yaw: 1.7 },
      { kind: 'tree_oak_a', across: -4.0, back: 18.0, scale: 1.1, yaw: 5.1 },
      { kind: 'tree_pine_b', across: 6.0, back: 19.5, scale: 1.0, yaw: 0.8 },
      { kind: 'tree_oak_b', across: -9.5, back: 23.0, scale: 0.95, yaw: 3.9 },
      { kind: 'tree_pine_a', across: 2.5, back: 25.0, scale: 1.05, yaw: 1.1 },
      { kind: 'tree_birch_a', across: 9.0, back: 26.0, scale: 0.85, yaw: 4.4 },
    ];
    const down = new THREE.Raycaster();
    void world.forest.ready.then(() => {
      wall.updateMatrixWorld(true);
      for (const t of TOP_TREES) {
        const model = world.forest.treeModels.get(t.kind);
        if (!model) continue;
        const x = OUTCROP.x + t.across;
        const z = faceZ(x) - t.back;
        down.set(new THREE.Vector3(x, 30, z), new THREE.Vector3(0, -1, 0));
        const hit = down.intersectObject(wall, false)[0];
        if (!hit) continue;
        const tree = model.clone();
        tree.position.set(x, hit.point.y - 0.15, z);
        tree.rotation.y = t.yaw;
        tree.scale.setScalar(t.scale);
        tree.traverse((o) => {
          o.castShadow = true;
          o.receiveShadow = true;
        });
        tree.name = `Outcrop_Tree_${t.kind}`;
        group.add(tree);
      }
    });

    const placeName = (x: number, z: number) =>
      Math.hypot((x - UPPER_POOL.x) / (UPPER_POOL.rx + 4), (z - UPPER_POOL.z) / (UPPER_POOL.rz + 4)) < 1 || inOutcrop(x, z, 2) ? 'The falls' : null;

    return {
      placeName,
      api: { group, falls, pieces: PIECES.length },
      update: ({ dt }) => {
        time.value += dt;
        // The mist rises, grows and thins; each veil faces the eye.
        for (const v of veils) {
          v.life = (v.life + dt / 5.5) % 1;
          const t = v.life;
          const size = 1.6 + 2.2 * t;
          v.mesh.position.set(landing.x + v.side * FALLS.width * 0.6, WATER_Y + 0.35 + 1.9 * t, landing.z - 0.2 + 0.9 * v.out + 0.5 * t);
          v.mesh.scale.set(size * 1.25, size, 1);
          v.mesh.quaternion.copy(world.camera.quaternion);
          (v.mesh.material as THREE.ShaderMaterial).uniforms.uFade.value = Math.min(1, t * 5) * (1 - t) ** 1.5;
        }
        // The pool stirred where the water comes down.
        if (Math.random() < dt * 14) world.water.disturb(landing.x + (Math.random() - 0.5) * FALLS.width, landing.z + (Math.random() - 0.5) * 0.5, 0.3, 0.012);
        // Heard from the yard, faintly; a small fall, not the cliff's.
        const hero = world.hero;
        world.audio.cliff(Math.hypot(hero.x - landing.x, hero.z - landing.z) * 1.7, 0, world.weather.rain);
      },
    };
  },
};
