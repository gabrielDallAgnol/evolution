import { copyDrawnSoFar, isMainPicture } from '../../engine3d/screenBuffer';
import { groundTiles, TILE } from './groundCover';
import * as THREE from 'three';
import { WATER_LIGHT_PARS, waterUniforms } from '../../engine3d/waterLight';
import { QUALITY } from '../quality';
import { createToonMaterial } from '../../engine3d/toonMaterial';
import { depthAt, flowAt, landHeight, POOL, shoreAt, streamLine, SURVEY, surveyed, WATER_Y, WET_LAND } from './land';
import { RIPPLE_PARS, SKY_PARS, skyUniforms } from './skyLight';
import { unlitLight } from './daytime';

/**
 * The water: the pool west of the house and the stream through it. What makes it look like water is
 * several things at once, each of which can be turned off by itself to see what it does (see
 * docs/water.md): a mirror of the woods, the bed seen through it, the net of sunlight on the bed,
 * waves that go with the flow, and a small simulation round the hero in which real rings spread
 * from legs, raindrops and whatever else touches it.
 */

export interface Water {
  /** Something touches the water: how wide, and how far it pushes the surface down (metres, or up below 0). */
  disturb: (x: number, z: number, radius: number, push: number) => void;
  /** Once a frame, after the camera has moved. */
  update: (dt: number, focus: { x: number; z: number }) => void;
  /** Draw what the water mirrors. Just before the picture itself. */
  reflect: (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) => void;
  /** Not seen in the mirror, for speed or because it cannot be. */
  hideInMirror: THREE.Object3D[];
  /** Called with true before the mirror is drawn and false after. */
  onMirror: (on: boolean) => void;
  /** How strong each part is, 0..1 (more is allowed). */
  parts: Record<'mirror' | 'waves' | 'rings' | 'caustics' | 'glitter' | 'foam', { value: number }>;
  /** What swims: each is seen through as much water as lies over it, and not through all there is down to the bed. */
  swimmers: THREE.Object3D[];
  /** What the last frame did, for checks. */
  seen: { mirror: boolean; simulated: boolean };
  /**
   * What is seen through the water: the picture drawn so far, copied just before the water is drawn (`behind`, in the
   * screen's own colours), and the screen's size. Other water drawn after it (the falls, outcrop.ts) reads the same.
   */
  seeThrough: { behind: { value: THREE.Texture }; screen: THREE.Vector2 };
}

// ---------------------------------------------------------------------------------------------
// What the shaders read
// ---------------------------------------------------------------------------------------------

/** The survey of the land, for the shaders. */
function landTexture(): THREE.DataTexture {
  const half = new Uint16Array(surveyed.length);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(surveyed[i]);
  const map = new THREE.DataTexture(half, SURVEY.w, SURVEY.h, THREE.RGBAFormat, THREE.HalfFloatType);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Small waves going every way, as a tile that repeats: slope across, slope along, height. */
function rippleTexture(): THREE.DataTexture {
  const n = 256;
  let seed = 91;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const waves = Array.from({ length: 46 }, () => {
    const k = 2 + 22 * rand() ** 1.6;
    const a = rand() * Math.PI * 2;
    const [kx, kz] = [Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k)];
    return { kx, kz, size: 1 / Math.max(1, Math.hypot(kx, kz)) ** 1.15, phase: rand() * Math.PI * 2 };
  });
  const raw = new Float32Array(n * n * 3);
  let power = 0;
  let tall = 0;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      let [sx, sz, h] = [0, 0, 0];
      for (const w of waves) {
        const at = ((w.kx * i + w.kz * j) / n) * Math.PI * 2 + w.phase;
        const c = Math.cos(at) * w.size;
        sx += c * w.kx;
        sz += c * w.kz;
        h += Math.sin(at) * w.size;
      }
      raw.set([sx, sz, h], (j * n + i) * 3);
      power += sx * sx + sz * sz;
      tall = Math.max(tall, Math.abs(h));
    }
  }
  const even = 1 / Math.sqrt(power / (n * n));
  const data = new Uint16Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    data[i * 4] = THREE.DataUtils.toHalfFloat(raw[i * 3] * even);
    data[i * 4 + 1] = THREE.DataUtils.toHalfFloat(raw[i * 3 + 1] * even);
    data[i * 4 + 2] = THREE.DataUtils.toHalfFloat(raw[i * 3 + 2] / tall);
    data[i * 4 + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const map = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

const mirrorTarget = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 2 });

/** What the pool and the puddles share. */
export const sheetUniforms = {
  ...skyUniforms,
  uRipple: { value: null as THREE.Texture | null },
  /** How hard it rains, 0..1. */
  uRain: { value: 0 },
  uMirror: { value: mirrorTarget.texture },
  uMirrorMatrix: { value: new THREE.Matrix4() },
  /** 1 while the mirror is being drawn; without it only the sky is reflected. */
  uMirrorOn: { value: 0 },
  /** How far the puddles have filled. */
  uPuddles: { value: 0 },
};

const MIRROR_PARS = /* glsl */ `
uniform sampler2D uMirror;
uniform mat4 uMirrorMatrix;
uniform float uMirrorOn;
`;

// ---------------------------------------------------------------------------------------------
// The ground, wet and dry, and the bed
// ---------------------------------------------------------------------------------------------

let tiles: ReturnType<typeof groundTiles> | null = null;

/** Make a ground material show how it is painted close up (not for the one that lies under another), the bed, the wet, and the puddles that rain leaves. */
export function wetGround(mat: THREE.MeshStandardMaterial, painted = true): void {
  tiles ??= groundTiles();
  const { turf, earth, mould } = tiles;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, waterUniforms, sheetUniforms, { uTurf: { value: turf }, uEarth: { value: earth }, uMould: { value: mould } });
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        ${WATER_LIGHT_PARS}${SKY_PARS}${RIPPLE_PARS}${MIRROR_PARS}
        uniform float uPuddles;
        uniform sampler2D uTurf, uEarth, uMould;
        /** A painted tile, laid twice at an angle and mixed in patches, so that its repeating is not seen. */
        vec3 laid(sampler2D tile, vec2 p, float patchy) {
          vec2 q = p / ${TILE.toFixed(2)};
          return mix(texture2D(tile, q).rgb, texture2D(tile, mat2(0.799, 0.602, -0.602, 0.799) * q * 0.83 + 0.37).rgb, patchy);
        }
        /** How open it is round about: drops come down aslant and scatter, so a beam overhead leaves no line on the ground. */
        float openRound(vec3 at) {
          if (!mapped(at.xz)) return 1.0;
          // (Frayed by a finger's width: the map's own squares would show in the edge of a puddle.)
          at.xz += (vec2(skyNoise(at.xz * 9.0), skyNoise(at.xz * 9.0 + 31.0)) - 0.5) * 0.22;
          float sum = 0.0;
          for (int i = 0; i < 8; i++) {
            float far = 0.42 * sqrt((float(i) + 0.5) / 8.0);
            float a = float(i) * 2.39996;
            vec2 c = coverAt(at.xz + far * vec2(cos(a), sin(a)));
            sum += step(c.x, at.y + 0.2) * (c.y > at.y + 0.2 ? 0.75 : 1.0);
          }
          return sum / 8.0;
        }
        /** Round stones lying close: how near the middle of one (1) or between them (0), and which. */
        vec2 pebbles(vec2 p) {
          vec2 c = floor(p);
          vec2 f = p - c;
          float near = 8.0;
          float second = 8.0;
          float id = 0.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j));
            vec3 h = ringHash(c + o);
            float d = length(o + 0.15 + 0.7 * h.xy - f) * (0.8 + 0.5 * h.z);
            if (d < near) { second = near; near = d; id = h.z; } else second = min(second, d);
          }
          return vec2(smoothstep(0.02, 0.28, second - near), id);
        }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        mat3 toWorld = transpose(mat3(viewMatrix));
        vec3 at = cameraPosition - toWorld * vViewPosition;
        vec4 lie = landAt(at.xz);
        float puddle = 0.0;
        ${painted ? '' : '#if 0'}
        {
          // Close up: turf where the sheet is green, earth where it is brown, leaf mould where the trees keep it dark.
          vec3 sheet = diffuseColor.rgb;
          float sum = max(sheet.r + sheet.g + sheet.b, 0.001);
          float frayed = skyNoise(at.xz * 1.9) - 0.5 + 0.6 * (skyNoise(at.xz * 6.1 + 4.0) - 0.5);
          float earthy = smoothstep(-0.045, 0.045, (sheet.r - sheet.g) / sum + 0.1 * frayed);
          float shaded = smoothstep(0.17, 0.09, sum / 3.0 * (1.0 + 0.5 * frayed) + 0.055);
          float patchy = smoothstep(0.42, 0.58, skyNoise(at.xz * 0.7 + 9.0));
          vec3 near = mix(laid(uTurf, at.xz, patchy), texture2D(uEarth, at.xz / ${TILE.toFixed(2)}).rgb, earthy);
          near = mix(near, texture2D(uMould, at.zx / ${(TILE * 0.9).toFixed(2)}).rgb, shaded);
          diffuseColor.rgb *= mix(vec3(1.0), near * 4.6, 0.85);
        }
        ${painted ? '' : '#endif'}
        if (lie.r < 1.2) {
          // Down the bank the moss gives way to stones and silt.
          float edge = lie.r + 0.5 * (skyNoise(at.xz * 2.3) - 0.5);
          float bare = 1.0 - smoothstep(0.0, 0.55, edge);
          vec2 big = pebbles(at.xz * 4.2);
          vec2 small = pebbles(at.xz * 11.0 + 5.0);
          vec3 silt = mix(vec3(0.14, 0.11, 0.06), vec3(0.25, 0.2, 0.115), skyNoise(at.xz * 1.7));
          vec3 stone = mix(vec3(0.15, 0.145, 0.12), vec3(0.42, 0.39, 0.31), small.y) * (0.35 + 0.65 * small.x);
          vec3 bigger = mix(vec3(0.17, 0.17, 0.15), vec3(0.45, 0.42, 0.35), big.y) * (0.3 + 0.7 * big.x);
          float stony = smoothstep(0.35, 0.6, skyNoise(at.xz * 0.8 + 3.0) + 0.35 * length(lie.ba));
          float strewn = smoothstep(0.6, 0.7, small.y * (0.75 + 0.35 * stony)) * smoothstep(0.2, 0.45, small.x);
          vec3 bed = mix(silt * (0.82 + 0.36 * skyNoise(at.xz * 23.0)), stone, strewn * (0.45 + 0.4 * stony));
          bed = mix(bed, bigger, step(0.78, big.y * (0.85 + 0.2 * stony)) * smoothstep(0.25, 0.42, big.x) * (0.55 + 0.4 * stony));
          // Deep down, weed and shade.
          bed = mix(bed, vec3(0.07, 0.085, 0.04), smoothstep(1.6, 4.5, -lie.r) * 0.75);
          diffuseColor.rgb = mix(diffuseColor.rgb, bed, bare);
          // Always damp just above the waterline.
          diffuseColor.rgb *= 1.0 - 0.45 * (1.0 - smoothstep(0.05, 0.42, edge)) * step(0.0, lie.r);
        }
        float soaked = uWet > 0.0 ? uWet * openRound(at) : 0.0;
        if (soaked > 0.0) {
          diffuseColor.rgb *= 1.0 - 0.3 * soaked;
          if (uPuddles > 0.0 && lie.r > 0.9) {
            // Rain gathers in the low places, and first in the ruts of the track.
            float low = 0.62 * skyNoise(at.xz * 0.55 + 11.0) + 0.3 * skyNoise(at.xz * 1.5) + 0.08 * skyNoise(at.xz * 6.0);
            float rut = smoothstep(0.5, 0.1, abs(abs(at.z + 1.5) - 0.75)) * step(-143.0, at.x) * step(at.x, -108.0);
            // What runs off an edge, or comes through a hole, gathers under it.
            float ran = 0.0;
            if (mapped(at.xz)) for (int i = 0; i < 4; i++) {
              vec2 way = i < 2 ? vec2(float(i) * 2.0 - 1.0, 0.0) : vec2(0.0, float(i) * 2.0 - 5.0);
              float over = coverAt(at.xz + way * 0.55).x;
              ran = max(ran, step(at.y + 1.6, over) * step(over, at.y + 3.6));
            }
            low += 0.13 * rut + 0.14 * ran - (1.0 - smoothstep(0.12, 0.5, soaked / uWet));
            float fill = mix(0.86, 0.645, uPuddles);
            puddle = smoothstep(fill, fill + 0.05, low);
            diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(fill - 0.08, fill, low);
          }
        }`
      )
      .replace(
        '#include <opaque_fragment>',
        `if (soaked > 0.0) {
          vec3 look = normalize(at - cameraPosition);
          vec2 tilt = puddle > 0.0 ? rainSlope(at.xz, uWaterTime) * 0.16 + texture2D(uRipple, at.xz * 0.5 + uWaterTime * 0.03).xy * 0.012 : vec2(0.0);
          vec3 n = normalize(vec3(-tilt.x, 1.0, -tilt.y));
          float facing = clamp(dot(-look, n), 0.0, 1.0);
          float shine = 0.04 + 0.96 * pow(1.0 - facing, 4.0);
          vec3 off = reflect(look, n);
          off.y = abs(off.y);
          vec3 seen = puddle > 0.0 ? skyAt(off) * 1.15 : vec3(0.0);
          if (puddle > 0.0 && uMirrorOn > 0.0) {
            vec4 p = uMirrorMatrix * vec4(at.x + n.x * 1.6, at.y, at.z + n.z * 1.6, 1.0);
            vec4 m = texture2D(uMirror, p.xy / p.w);
            seen = mix(seen, m.rgb / max(m.a, 0.01), m.a);
          }
          outgoingLight = mix(outgoingLight, seen, puddle * clamp(shine * 1.5 + 0.1, 0.0, 0.9));
          // Wet earth has a dull shine of its own.
          outgoingLight += uSkyLow * (1.0 - puddle) * soaked * 0.1 * pow(1.0 - facing, 3.0) * step(0.0, lie.r);
        }
        #include <opaque_fragment>`
      );
  };
  mat.customProgramCacheKey = () => `wet-ground:${painted}`;
}

// ---------------------------------------------------------------------------------------------
// The rings that spread
// ---------------------------------------------------------------------------------------------

/** The simulated square: its side in metres, and points along it. */
const SIM = { size: 22, n: 320 };
const DROPS = 24;

class Rings {
  private a = this.target();
  private b = this.target();
  private readonly quad: THREE.Mesh;
  private readonly scene = new THREE.Scene();
  private readonly eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;
  private waiting: Array<[number, number, number, number]> = [];
  private spare = 0;
  /** Its middle, on a grid of its own points so that nothing blurs as it follows the hero. */
  readonly middle = new THREE.Vector2(NaN, NaN);
  readonly map = { value: this.a.texture };
  private clear = true;

  private target(): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(SIM.n, SIM.n, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  }

  constructor() {
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uLast: { value: null },
        uLand: waterUniforms.uLand,
        uLandRect: waterUniforms.uLandRect,
        uMiddle: { value: new THREE.Vector2() },
        uMoved: { value: new THREE.Vector2() },
        uDrops: { value: Array.from({ length: DROPS }, () => new THREE.Vector4()) },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D uLast;
        uniform highp sampler2D uLand;
        uniform vec4 uLandRect;
        uniform vec2 uMiddle;
        uniform vec2 uMoved;
        uniform vec4 uDrops[${DROPS}];
        vec2 last(vec2 uv) {
          vec2 off = step(vec2(0.0), uv) * step(uv, vec2(1.0));
          return texture2D(uLast, uv).rg * off.x * off.y;
        }
        void main() {
          const float px = 1.0 / ${SIM.n.toFixed(1)};
          vec2 uv = vUv + uMoved;
          vec2 here = last(uv);
          float l = last(uv - vec2(px, 0.0)).r, r = last(uv + vec2(px, 0.0)).r, d = last(uv - vec2(0.0, px)).r, u = last(uv + vec2(0.0, px)).r;
          float corner = last(uv + px).r + last(uv - px).r + last(uv + vec2(px, -px)).r + last(uv + vec2(-px, px)).r;
          // Height and speed; the corners count too, or the rings come out square.
          float pull = ((l + r + d + u) * 4.0 + corner - 20.0 * here.r) / 6.0;
          float speed = (here.g + pull * 0.16) * 0.9955;
          float height = (here.r + speed) * 0.9992;
          vec2 at = uMiddle + (vUv - 0.5) * ${SIM.size.toFixed(1)};
          for (int i = 0; i < ${DROPS}; i++) {
            vec4 one = uDrops[i];
            if (one.w == 0.0) continue;
            float k = length(at - one.xy) / one.z;
            height -= one.w * (1.0 - k * k) * exp(-k * k) ;
          }
          // It stops at the shore, and dies away at the edge of the square.
          float shore = texture2D(uLand, (at - uLandRect.xy) * uLandRect.zw).r;
          float wet = 1.0 - smoothstep(-0.05, 0.25, shore);
          vec2 rim = smoothstep(vec2(0.5), vec2(0.44), abs(vUv - 0.5));
          gl_FragColor = vec4(clamp(vec2(height, speed) * wet * rim.x * rim.y, -0.3, 0.3), 0.0, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  drop(x: number, z: number, radius: number, push: number): void {
    if (this.waiting.length < DROPS * 3) this.waiting.push([x, z, Math.max(radius, 0.09), push]);
  }

  /** Nothing to do here now. */
  rest(): void {
    this.waiting.length = 0;
    this.clear = true;
  }

  step(renderer: THREE.WebGLRenderer, dt: number, x: number, z: number): void {
    const u = this.material.uniforms;
    const cell = SIM.size / SIM.n;
    const before = renderer.getRenderTarget();
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    if (this.clear) {
      // (To nothing, said outright: left alone, the renderer wipes with the sky's colour, which is a wave 30 cm high.)
      const color = renderer.getClearColor(new THREE.Color());
      const alpha = renderer.getClearAlpha();
      renderer.setClearColor(0x000000, 0);
      for (const t of [this.a, this.b]) {
        renderer.setRenderTarget(t);
        renderer.clear();
      }
      renderer.setClearColor(color, alpha);
      this.middle.set(Math.round(x / cell) * cell, Math.round(z / cell) * cell);
      this.clear = false;
    }
    this.spare = Math.min(this.spare + dt, 0.05);
    while (this.spare >= 1 / 60) {
      this.spare -= 1 / 60;
      const [nx, nz] = [Math.round(x / cell) * cell, Math.round(z / cell) * cell];
      u.uMoved.value.set((nx - this.middle.x) / SIM.size, (nz - this.middle.y) / SIM.size);
      this.middle.set(nx, nz);
      u.uMiddle.value.copy(this.middle);
      const now = this.waiting.splice(0, DROPS);
      (u.uDrops.value as THREE.Vector4[]).forEach((v, i) => (now[i] ? v.set(...now[i]) : v.set(0, 0, 1, 0)));
      u.uLast.value = this.a.texture;
      renderer.setRenderTarget(this.b);
      renderer.render(this.scene, this.eye);
      [this.a, this.b] = [this.b, this.a];
    }
    this.map.value = this.a.texture;
    renderer.setRenderTarget(before);
    renderer.shadowMap.autoUpdate = auto;
  }
}

// ---------------------------------------------------------------------------------------------
// The surface
// ---------------------------------------------------------------------------------------------

/** Squares of water wherever there is any, and a little up the bank, which hides its edge. */
function surfaceGeometry(): THREE.BufferGeometry {
  const step = 1;
  const position: number[] = [];
  for (let x = WET_LAND.x0; x < WET_LAND.x1; x += step) {
    for (let z = WET_LAND.z0; z < WET_LAND.z1; z += step) {
      if (shoreAt(x + step / 2, z + step / 2) > 1.2) continue;
      position.push(x, 0, z, x, 0, z + step, x + step, 0, z, x + step, 0, z, x, 0, z + step, x + step, 0, z + step);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geometry;
}

const surfaceVertex = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
varying vec3 vAt;
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  #include <fog_vertex>
  vAt = (modelMatrix * vec4(position, 1.0)).xyz;
}`;

const surfaceFragment = /* glsl */ `${QUALITY.name === 'light' ? '#define WATER_PLAIN' : ''}
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying vec3 vAt;
uniform mat4 uView;
uniform sampler2D uBehind;
uniform sampler2D uSwims;
uniform vec2 uScreen;
uniform sampler2D uRings;
uniform vec2 uRingsAt;
uniform float uMirrorPart, uWaves, uRingsPart, uCaustics, uGlitter, uFoam, uUnlit;
${WATER_LIGHT_PARS}${SKY_PARS}${RIPPLE_PARS}${MIRROR_PARS}

vec3 toLinear(vec3 c) { return mix(pow(c * 0.9478672986 + 0.0521327014, vec3(2.4)), c * 0.0773993808, vec3(lessThanEqual(c, vec3(0.04045)))); }
float ringsAt(vec2 p) { return texture2D(uRings, (p - uRingsAt) / ${SIM.size.toFixed(1)} + 0.5).r; }

void main() {
  vec4 lie = landAt(vAt.xz);
  float depth = ${WATER_Y.toFixed(3)} - lie.g;
  // The water laps: its edge comes and goes by a finger's width.
  float lap = 0.018 * sin(uWaterTime * 1.1 + vAt.x * 1.7 + vAt.z * 1.1) + 0.012 * sin(uWaterTime * 1.9 - vAt.z * 2.3);
  depth += lap * 0.5;
  if (depth < 0.0 && lie.r > 0.4) discard;
  vec2 p = vAt.xz;
  vec2 flow = lie.ba;
  float pace = length(flow);

  // ----- The shape of the surface -----
  // Still water shivers where the air touches it, in patches; running water carries its waves along.
  float gust = smoothstep(-0.25, 0.55, texture2D(uRipple, p * 0.028 + uWaterTime * vec2(0.011, 0.007)).b);
  vec2 still = texture2D(uRipple, p * 0.21 + uWaterTime * vec2(0.021, 0.013)).xy
    + 0.8 * texture2D(uRipple, p.yx * vec2(-0.57, 0.57) + uWaterTime * vec2(-0.026, 0.034)).yx * vec2(1.0, -1.0);
  float c0 = fract(uWaterTime * 0.45), c1 = fract(uWaterTime * 0.45 + 0.5);
  vec2 carried = flow * 2.6;
  vec2 run = mix(
    texture2D(uRipple, (p - carried * c0) * 0.42).xy + 0.7 * texture2D(uRipple, (p - carried * c0 * 1.2) * 1.05 + 0.3).xy,
    texture2D(uRipple, (p - carried * c1) * 0.42 + 0.37).xy + 0.7 * texture2D(uRipple, (p - carried * c1 * 1.2) * 1.05 + 0.71).xy,
    abs(1.0 - 2.0 * c0));
  float shallow = 1.0 - smoothstep(0.0, 0.14, depth);
  vec2 slope = (still * mix(0.006, 0.024, gust) + run * 0.1 * smoothstep(0.06, 0.6, pace)) * uWaves * (1.0 - 0.5 * shallow);
  vec2 e = vec2(${(SIM.size / SIM.n).toFixed(5)}, 0.0);
  float h0 = ringsAt(p), hr = ringsAt(p + e.xy), hl = ringsAt(p - e.xy), hu = ringsAt(p + e.yx), hd = ringsAt(p - e.yx);
  vec2 inside = step(abs(p - uRingsAt), vec2(${(SIM.size / 2 - 0.2).toFixed(2)}));
  float near = inside.x * inside.y * uRingsPart;
  slope += vec2(hr - hl, hu - hd) / (2.0 * e.x) * near;
  float away = distance(cameraPosition, vAt);
  slope += rainSlope(p, uWaterTime) * 0.42 * (1.0 - smoothstep(12.0, 34.0, away)) * uRingsPart;
  slope += texture2D(uRipple, p * 1.7 + uWaterTime * 0.2).xy * 0.035 * uRain;
  slope = clamp(slope, -0.9, 0.9);
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 look = normalize(vAt - cameraPosition);
  float sun = getShadowMask() * uWaterGlow;

  // ----- What lies under it -----
  vec2 here = gl_FragCoord.xy / uScreen;
  vec4 c = uView * vec4(vAt, 1.0);
  vec4 bent = uView * vec4(vAt + vec3(n.x, 0.0, n.z) * min(depth, 0.7) * 1.1, 1.0);
  vec2 under = here + (bent.xy / bent.w - c.xy / c.w) * 0.5;
  vec3 bed = toLinear(texture2D(uBehind, clamp(under, 0.001, 0.999)).rgb);
  // Where this line of sight meets the bed, for the net of light on it.
  vec3 down = refract(look, vec3(0.0, 1.0, 0.0), 0.75);
  vec2 foot = p + down.xz / max(-down.y, 0.2) * depth;
  float focus = smoothstep(0.02, 0.22, depth) * (1.0 - 0.75 * smoothstep(0.5, 1.2, depth));
  vec2 drift = slope * 0.5;
  #ifdef WATER_PLAIN
    float net = 1.3 * caustic(foot * 0.34 + drift, uWaterTime * 0.9);
  #else
    float net = caustic(foot * 0.34 + drift, uWaterTime * 0.9) + 0.55 * caustic(foot * 0.21 - drift + 0.3, uWaterTime * 0.7 + 9.0);
  #endif
  // Rings bend the light as well: each throws a bright line on the bed below it.
  float lens = clamp((hr + hl + hu + hd - 4.0 * h0) / (e.x * e.x) * -0.05, -0.5, 1.6) * near;
  bed *= 1.0 + (vec3(1.0, 0.96, 0.8) * net * 1.7 + lens * 1.5 - 0.16) * focus * (0.12 + 0.88 * sun) * uCaustics;
  // Water takes the red first, and gives back a little green of its own.
  // (A fish is seen through the water over it, and that thinned: it is there to be noticed.)
  vec4 swims = texture2D(uSwims, clamp(under, 0.001, 0.999));
  float over = mix(depth, clamp(swims.r / max(swims.g, 0.01), 0.0, depth) * 0.28, swims.g);
  float through = over * (1.0 + 0.9 / max(-down.y, 0.35));
  vec3 left = exp(-through * vec3(1.7, 0.5, 0.75));
  vec3 own = vec3(0.028, 0.105, 0.088) * (0.55 + 0.6 * sun) * (1.0 - 0.25 * uOvercast) * uUnlit;
  vec3 color = bed * left + own * (1.0 - exp(-through * 1.15));

  // ----- What it mirrors -----
  float facing = clamp(dot(-look, n), 0.0, 1.0);
  float shine = (0.025 + 0.975 * pow(1.0 - facing, 3.6)) * smoothstep(-0.01, 0.05, depth);
  vec3 off = reflect(look, n);
  off.y = abs(off.y);
  vec3 seen = skyAt(normalize(off));
  if (uMirrorOn > 0.0) {
    // Waves draw a reflection out toward the eye more than they shake it from side to side.
    vec4 m4 = uMirrorMatrix * vec4(vAt + vec3(n.x, 0.0, n.z) * (1.2 + 0.12 * away), 1.0);
    vec4 m = texture2D(uMirror, clamp(m4.xy / m4.w, 0.002, 0.998));
    vec3 woods = toneMapping(m.rgb / max(m.a, 0.01));
    seen = mix(seen, woods, m.a);
  }
  color = mix(color, seen, clamp(shine * uMirrorPart, 0.0, 1.0));

  // ----- Sunlight off it -----
  vec3 halfway = normalize(uGleam - look);
  #ifdef WATER_PLAIN
    vec2 fine = texture2D(uRipple, p * 1.9 + uWaterTime * vec2(0.05, -0.04)).xy * 1.6;
  #else
    vec2 fine = texture2D(uRipple, p * 1.9 + uWaterTime * vec2(0.05, -0.04)).xy + texture2D(uRipple, p * 3.1 - uWaterTime * vec2(0.06, 0.03)).xy;
  #endif
  vec3 glint = normalize(vec3(-slope.x - fine.x * 0.06, 1.0, -slope.y - fine.y * 0.06));
  float spark = pow(max(dot(glint, halfway), 0.0), 900.0) * 5.0 + pow(max(dot(n, halfway), 0.0), 90.0) * 0.22;
  color += vec3(1.0, 0.9, 0.7) * spark * sun * uGlitter * smoothstep(0.0, 0.08, depth);

  // ----- Foam: a thin line at the edge, and flecks carried down the stream -----
  float f0 = texture2D(uRipple, (p - carried * c0) * 0.33).b, f1 = texture2D(uRipple, (p - carried * c1) * 0.33 + 0.37).b;
  float fleck = mix(f0, f1, abs(1.0 - 2.0 * c0));
  float lace = texture2D(uRipple, p * 1.3 + uWaterTime * 0.02).b;
  float rim = smoothstep(0.022, 0.0, depth + lace * 0.015) * 0.26 * (1.0 - 0.7 * uOvercast);
  float flecks = smoothstep(0.34, 0.62, fleck + lace * 0.3) * smoothstep(0.35, 0.65, pace) * 0.42;
  float broken = smoothstep(0.03, 0.08, abs(h0)) * near * 0.3 * smoothstep(0.1, 0.3, depth) * (1.0 - uRain) * smoothstep(-0.2, 0.5, lace);
  color = mix(color, vec3(0.62, 0.67, 0.64) * (0.6 + 0.4 * sun) * uUnlit, clamp((rim + flecks + broken) * uFoam, 0.0, 0.7));

  gl_FragColor = linearToOutputTexel(vec4(color, smoothstep(-0.012, 0.02, depth)));
  #include <fog_fragment>
}`;

/** Marks of `swimmers` on this layer, so that they can be drawn by themselves. */
const SWIMS = 3;
/** Draws how far under the surface a thing is. */
const sunkMaterial = () =>
  new THREE.ShaderMaterial({
    name: 'Sunk',
    vertexShader: `#include <common>
#include <skinning_pars_vertex>
varying float vDeep;
void main() {
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 at = modelMatrix * vec4(transformed, 1.0);
  vDeep = ${WATER_Y.toFixed(3)} - at.y;
  gl_Position = projectionMatrix * viewMatrix * at;
}`,
    fragmentShader: 'varying float vDeep; void main() { gl_FragColor = vec4(max(vDeep, 0.0), 1.0, 0.0, 1.0); }',
  });

export function createWater(level: { group: THREE.Group }): Water {
  const group = new THREE.Group();
  group.name = 'Water';
  level.group.add(group);

  waterUniforms.uLand.value = landTexture();
  // (The survey's points lie on the middles of the texture's own.)
  waterUniforms.uLandRect.value.set(WET_LAND.x0 - 0.125, WET_LAND.z0 - 0.125, 4 / SURVEY.w, 4 / SURVEY.h);
  waterUniforms.uWaterGlow.value = 1;
  sheetUniforms.uRipple.value = rippleTexture();

  const parts: Water['parts'] = { mirror: { value: 1 }, waves: { value: 1 }, rings: { value: 1 }, caustics: { value: 1 }, glitter: { value: 1 }, foam: { value: 1 } };
  const rings = new Rings();
  const behind = { value: new THREE.FramebufferTexture(16, 16) };
  const screen = new THREE.Vector2(16, 16);
  const view = new THREE.Matrix4();
  const sunk = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });
  const sinking = sunkMaterial();
  let anySunk = true;

  const material = new THREE.ShaderMaterial({
    name: 'Water',
    uniforms: {
      ...THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]),
      ...waterUniforms,
      ...sheetUniforms,
      uView: { value: view },
      uBehind: behind,
      uSwims: { value: sunk.texture },
      uScreen: { value: screen },
      uRings: rings.map,
      uRingsAt: { value: rings.middle },
      uMirrorPart: parts.mirror,
      uWaves: parts.waves,
      uRingsPart: parts.rings,
      uCaustics: parts.caustics,
      uGlitter: parts.glitter,
      uFoam: parts.foam,
      uUnlit: unlitLight,
    },
    vertexShader: surfaceVertex,
    fragmentShader: surfaceFragment,
    lights: true,
    fog: true,
    transparent: true,
    depthWrite: false,
  });
  const surface = new THREE.Mesh(surfaceGeometry(), material);
  surface.name = 'Water_Surface';
  surface.position.y = WATER_Y;
  surface.receiveShadow = true;
  // After everything see-through that lies on the bed, and before dust, spray and rain.
  surface.renderOrder = 2;
  surface.onBeforeRender = (renderer, _scene, camera) => {
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!isMainPicture(renderer)) return;
    // What has been drawn so far is what is seen through the water.
    renderer.getDrawingBufferSize(screen);
    if (behind.value.image.width !== screen.x || behind.value.image.height !== screen.y) {
      behind.value.dispose();
      behind.value = new THREE.FramebufferTexture(screen.x, screen.y);
      behind.value.minFilter = behind.value.magFilter = THREE.LinearFilter;
    }
    copyDrawnSoFar(renderer, behind.value);
  };
  group.add(surface);

  const afloat = createAfloat(group);

  // ----- The mirror -----
  const eye = new THREE.PerspectiveCamera();
  const frustum = new THREE.Frustum();
  const _v = new THREE.Vector3();
  const _plane = new THREE.Plane();
  const _clip = new THREE.Vector4();
  const _q = new THREE.Vector4();
  const _turn = new THREE.Matrix4();
  const _size = new THREE.Vector2();
  /** Points on the water, to ask whether any is in view. */
  const places: THREE.Vector3[] = [];
  for (const p of streamLine) places.push(new THREE.Vector3(p.x, WATER_Y, p.z));
  for (let i = 0; i < 16; i++) places.push(new THREE.Vector3(POOL.x + Math.cos(i * 0.4) * POOL.rx * 0.85, WATER_Y, POOL.z + Math.sin(i * 0.4) * POOL.rz * 0.85));

  const focusAt = new THREE.Vector2();
  let pending = 0;
  let clock = 0;

  /** Frames until the lights are looked for again, to be put on the swimmers' layer (a light may be added). */
  let lightsChecked = 0;
  /** How deep what swims is, for each point of the picture. */
  const drawSunk = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) => {
    frustum.setFromProjectionMatrix(_turn.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const near = water.swimmers.filter((o) => o.visible && o.position.distanceTo(camera.position) < 36 && frustum.containsPoint(o.position));
    if (!near.length && !anySunk) return;
    anySunk = near.length > 0;
    renderer.getDrawingBufferSize(_size);
    const [w, h] = [Math.max(16, _size.x >> 1), Math.max(16, _size.y >> 1)];
    if (sunk.width !== w || sunk.height !== h) sunk.setSize(w, h);
    for (const o of near) if (!o.userData.swims) (o.userData.swims = true), o.traverse((m) => m.layers.enable(SWIMS));
    // The lights are seen on the swimmers' layer too, though what draws them here takes no light: with none there,
    // three.js finds the lights changed, and again for the next picture, and looks up the shader of every lit thing
    // in the world twice a frame (a fifth of a frame's work, the most of it on a phone: docs/playing-on-a-phone.md).
    if (lightsChecked-- <= 0) {
      lightsChecked = 120;
      scene.traverse((o) => (o as THREE.Light).isLight && o.layers.enable(SWIMS));
    }
    const [before, alpha, auto, mask] = [renderer.getRenderTarget(), renderer.getClearAlpha(), renderer.shadowMap.autoUpdate, camera.layers.mask];
    const { background, overrideMaterial } = scene;
    const color = renderer.getClearColor(new THREE.Color());
    // (A picture that holds numbers is cleared to nothing, said outright.)
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.autoUpdate = false;
    scene.background = null;
    scene.overrideMaterial = sinking;
    camera.layers.set(SWIMS);
    renderer.setRenderTarget(sunk);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    camera.layers.mask = mask;
    Object.assign(scene, { background, overrideMaterial });
    renderer.shadowMap.autoUpdate = auto;
    renderer.setClearColor(color, alpha);
  };

  const water: Water = {
    parts,
    swimmers: [],
    hideInMirror: [surface],
    seeThrough: { behind, screen },
    onMirror: () => {},
    seen: { mirror: false, simulated: false },
    disturb: (x, z, radius, push) => {
      if (Math.abs(x - focusAt.x) < SIM.size / 2 && Math.abs(z - focusAt.y) < SIM.size / 2) rings.drop(x, z, radius, push);
    },
    update: (dt, focus) => {
      clock += dt;
      waterUniforms.uWaterTime.value += dt;
      pending += dt;
      focusAt.set(focus.x, focus.z);
      afloat(clock, dt);
    },
    reflect: (renderer, scene, camera) => {
      camera.updateMatrixWorld();
      // ----- Rings -----
      const close = shoreAt(focusAt.x, focusAt.y) < 12;
      water.seen.simulated = close && parts.rings.value > 0;
      if (water.seen.simulated) rings.step(renderer, pending, focusAt.x, focusAt.y);
      else rings.rest();
      pending = 0;
      drawSunk(renderer, scene, camera);

      // ----- Is there anything to mirror in? -----
      frustum.setFromProjectionMatrix(_turn.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const puddles = sheetUniforms.uPuddles.value > 0.04;
      const inView = places.some((p) => p.distanceTo(camera.position) < 36 && frustum.containsPoint(p));
      water.seen.mirror = parts.mirror.value > 0 && camera.position.y > WATER_Y + 0.05 && (inView || puddles);
      sheetUniforms.uMirrorOn.value = water.seen.mirror ? 1 : 0;
      if (!water.seen.mirror) return;
      renderer.getDrawingBufferSize(_size);
      const [w, h] = [Math.max(16, Math.round(_size.x * 0.42)), Math.max(16, Math.round(_size.y * 0.42))];
      if (mirrorTarget.width !== w || mirrorTarget.height !== h) mirrorTarget.setSize(w, h);

      // The eye, as far under the plane as the camera is above it, looking up as the camera looks down.
      // Away from the water it is the puddles that mirror, and they lie level with the ground.
      const level = inView ? WATER_Y : 0;
      _turn.extractRotation(camera.matrixWorld);
      eye.position.set(camera.position.x, 2 * level - camera.position.y, camera.position.z);
      eye.up.set(0, 1, 0).applyMatrix4(_turn);
      eye.up.y *= -1;
      _v.set(0, 0, -1).applyMatrix4(_turn);
      _v.y *= -1;
      eye.lookAt(_v.add(eye.position));
      eye.far = camera.far;
      eye.updateMatrixWorld();
      eye.projectionMatrix.copy(camera.projectionMatrix);
      sheetUniforms.uMirrorMatrix.value
        .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(eye.projectionMatrix)
        .multiply(eye.matrixWorldInverse);
      // Nothing under the plane is drawn: the near plane is tilted to lie along it (Lengyel's way).
      _plane.setFromNormalAndCoplanarPoint(_v.set(0, 1, 0), new THREE.Vector3(0, level - 0.02, 0)).applyMatrix4(eye.matrixWorldInverse);
      _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
      const m = eye.projectionMatrix.elements;
      _q.set((Math.sign(_clip.x) + m[8]) / m[0], (Math.sign(_clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
      _clip.multiplyScalar(2 / _clip.dot(_q));
      m[2] = _clip.x;
      m[6] = _clip.y;
      m[10] = _clip.z + 1;
      m[14] = _clip.w;
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();

      const hidden = water.hideInMirror.filter((o) => o.visible);
      for (const o of hidden) o.visible = false;
      const { background } = scene;
      scene.background = null;
      const auto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      const before = renderer.getRenderTarget();
      const alpha = renderer.getClearAlpha();
      renderer.setClearAlpha(0);
      sheetUniforms.uMirrorOn.value = 0;
      sheetUniforms.uMirror.value = null as unknown as THREE.Texture;
      water.onMirror(true);
      renderer.setRenderTarget(mirrorTarget); // (cleared as it is drawn)
      renderer.render(scene, eye);
      renderer.setRenderTarget(before);
      water.onMirror(false);
      sheetUniforms.uMirror.value = mirrorTarget.texture;
      sheetUniforms.uMirrorOn.value = 1;
      renderer.setClearAlpha(alpha);
      renderer.shadowMap.autoUpdate = auto;
      scene.background = background;
      for (const o of hidden) o.visible = true;
    },
  };
  return water;
}

// ---------------------------------------------------------------------------------------------
// What floats on it
// ---------------------------------------------------------------------------------------------

/** Lily pads at anchor in the quiet side of the pool, and fallen leaves that go down with the stream. */
function createAfloat(group: THREE.Group): (time: number, dt: number) => void {
  let seed = 517;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const m = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const tip = new THREE.Euler();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();

  // A pad: round, with a cut in it and a rim that turns up a little.
  const padGeometry = new THREE.CircleGeometry(1, 22, 0.22, Math.PI * 2 - 0.44).rotateX(-Math.PI / 2);
  const spot = padGeometry.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < spot.count; i++) {
    const r = Math.hypot(spot.getX(i), spot.getZ(i));
    spot.setY(i, 0.02 + 0.07 * r * r);
    const c = new THREE.Color(r < 0.1 ? 0xa9b86a : i % 2 ? 0x6f9346 : 0x5d8240);
    colors.push(c.r, c.g, c.b);
  }
  padGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const padMaterial = createToonMaterial({ side: THREE.DoubleSide, rimStrength: 0 });
  padMaterial.vertexColors = true;
  const pads: Array<{ x: number; z: number; r: number; yaw: number }> = [];
  for (let tries = 0; pads.length < 46 && tries < 4000; tries++) {
    const [cx, cz] = [[-171.4, 5], [-166, 5.6], [-164.6, -0.6], [-172.4, 0.4]][tries % 4];
    const [a, d] = [rand() * 6.3, rand() * 1.9];
    const [x, z, r] = [cx + Math.cos(a) * d, cz + Math.sin(a) * d, 0.11 + rand() * 0.15];
    if (depthAt(x, z) < 0.2 || shoreAt(x, z) > -0.3 || pads.some((p) => Math.hypot(p.x - x, p.z - z) < (p.r + r) * 0.9)) continue;
    pads.push({ x, z, r, yaw: rand() * 6.3 });
  }
  const padMesh = new THREE.InstancedMesh(padGeometry, padMaterial, pads.length);
  padMesh.receiveShadow = true;
  padMesh.frustumCulled = false;
  const tint = new THREE.Color();
  pads.forEach((_, i) => padMesh.setColorAt(i, tint.setHSL(0.24 + rand() * 0.05, 0.25, 0.75 + rand() * 0.2)));

  // A few of them flower.
  const petal = new THREE.SphereGeometry(1, 6, 4).scale(0.3, 0.14, 0.85).translate(0, 0.1, 0.75);
  const flowerGeometry = new THREE.BufferGeometry();
  const [fp, fn, fc, fi]: number[][] = [[], [], [], []];
  for (let i = 0; i < 15; i++) {
    const inner = i >= 9;
    const g = petal.clone().rotateX(inner ? -0.95 : -0.35).rotateY((i / (inner ? 6 : 9)) * Math.PI * 2 + (inner ? 0.3 : 0));
    if (inner) g.scale(0.75, 0.95, 0.75);
    const first = fp.length / 3;
    fp.push(...(g.getAttribute('position').array as Float32Array));
    fn.push(...(g.getAttribute('normal').array as Float32Array));
    for (let k = 0; k < g.getAttribute('position').count; k++) fc.push(...(inner ? [1, 0.82, 0.86] : [0.97, 0.9, 0.92]));
    fi.push(...Array.from(g.index!.array, (k) => k + first));
  }
  flowerGeometry.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  flowerGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(fn, 3));
  flowerGeometry.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
  flowerGeometry.setIndex(fi);
  const flowerMaterial = createToonMaterial({ rimStrength: 0.1 });
  flowerMaterial.vertexColors = true;
  const flowering = pads.filter((p, i) => i % 7 === 2 && p.r > 0.13);
  const flowers = new THREE.InstancedMesh(flowerGeometry, flowerMaterial, Math.max(1, flowering.length));
  flowers.frustumCulled = false;

  const leafMaterial = createToonMaterial({ side: THREE.DoubleSide, rimStrength: 0 });
  const leafGeometry = new THREE.CircleGeometry(0.05, 6).scale(1, 0.55, 1).rotateX(-Math.PI / 2);
  const leaves = Array.from({ length: 80 }, () => {
    const p = streamLine[Math.floor(rand() * streamLine.length)];
    return { x: p.x + (rand() - 0.5) * 2, z: p.z + (rand() - 0.5) * 2, yaw: rand() * 6.3, spin: (rand() - 0.5) * 0.5, size: 0.7 + rand() * 0.8 };
  });
  // (Half of them begin on the pool, where they go slowest and are seen most.)
  leaves.forEach((l, i) => i % 2 && Object.assign(l, { x: POOL.x + (rand() - 0.5) * 10, z: POOL.z + (rand() - 0.5) * 8 }));
  const leafMesh = new THREE.InstancedMesh(leafGeometry, leafMaterial, leaves.length);
  leafMesh.frustumCulled = false;
  leaves.forEach((_, i) => leafMesh.setColorAt(i, tint.set([0xc27a2c, 0xa8552a, 0xd2a640, 0x8a7a3a][i % 4])));
  group.add(padMesh, flowers, leafMesh);

  const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, s: number, time: number) => {
    const sway = x * 1.3 + z * 0.9;
    tip.set(0.035 * Math.sin(time * 1.3 + sway), yaw, 0.035 * Math.cos(time * 1.1 + sway), 'YXZ');
    mesh.setMatrixAt(i, m.compose(at.set(x, y + 0.004 * Math.sin(time * 1.2 + sway), z), turn.setFromEuler(tip), size.setScalar(s)));
  };
  return (time, dt) => {
    pads.forEach((p, i) => put(padMesh, i, p.x + 0.03 * Math.sin(time * 0.4 + p.yaw), WATER_Y, p.z + 0.03 * Math.cos(time * 0.33 + p.yaw), p.yaw + 0.06 * Math.sin(time * 0.3 + p.x), p.r, time));
    flowering.forEach((p, i) => put(flowers, i, p.x, WATER_Y + 0.02, p.z, p.yaw, 0.085, time));
    leaves.forEach((l, i) => {
      const [fx, fz] = flowAt(l.x, l.z);
      l.x += (fx + 0.015 * Math.sin(time * 0.3 + i)) * dt;
      l.z += (fz + 0.015 * Math.cos(time * 0.27 + i * 2)) * dt;
      l.yaw += l.spin * dt;
      // Off the bank, and round again from the top when the stream has taken it out of the woods.
      const shore = shoreAt(l.x, l.z);
      if (shore > -0.12) {
        l.x -= (shoreAt(l.x + 0.2, l.z) - shore) * 2 * dt;
        l.z -= (shoreAt(l.x, l.z + 0.2) - shore) * 2 * dt;
      }
      if (l.z > WET_LAND.z1 - 4) Object.assign(l, { x: streamLine[6].x, z: streamLine[6].z });
      put(leafMesh, i, l.x, Math.max(WATER_Y, landHeight(l.x, l.z)) + 0.008, l.z, l.yaw, l.size, time);
    });
    for (const mesh of [padMesh, flowers, leafMesh]) mesh.instanceMatrix.needsUpdate = true;
  };
}
