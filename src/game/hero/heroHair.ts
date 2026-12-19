import * as THREE from 'three';
import { attachInkOutline, createToonMaterial } from '../../engine3d/toonMaterial';

/**
 * The hero's hair: grown in the game from a few numbers, so it can be any length and move.
 *
 * `tools/blender/build_hair.py` takes the painted hair off the body, puts in a smooth head, and
 * writes that head's shape (public/assets/hero/hair/<body>.json): an ellipsoid, the height of the
 * brows, the hairline and the nape, and the hair's colours from the drawn face. Here clumps are
 * grown from it: tapered, flattened locks combed away from the crown and down, the fringe forward
 * over the forehead to the brows. Longer hair, past the widest part of the head, hangs.
 *
 * The hair hangs rigidly on the Head bone; the tips move in the vertex shader, more the further
 * along the lock (the texture's second coordinate):
 *  - a spring that the head's own acceleration drives (it lags on a start, swings on a stop);
 *  - a second spring for the head's turning (the locks fan round on a quick turn);
 *  - gravity as the head tips (they fall toward the ground when he bows);
 *  - wind, with gusts that travel across the head;
 * and no point of a lock is let inside the head.
 *
 * See docs/hair.md.
 */

export interface ScalpLayout {
  body: string;
  /** Middle of the head, in the body's bind-pose metres (y up, the face toward +z). */
  centre: [number, number, number];
  /** Half-lengths of the head along x, y and z. */
  axes: [number, number, number];
  brow: number;
  hairline: number;
  nape: number;
  /** Root, middle and tip colours, sRGB. */
  colours: number[][];
  /** How far the drawn hair stood off the head, by direction (tools/blender/hair_shape.py). */
  shell?: { lon: number; lat: number; thickness: number[] };
}

export interface HairStyle {
  /** Length of a lock on the crown, metres. Grows with time. */
  length: number;
  /** How many locks. */
  locks: number;
  /** Width of a lock at its root, metres. */
  width: number;
  /** How far the locks stand off the head at their tips (volume, messiness), metres. */
  volume: number;
  seed: number;
}

export const DEFAULT_STYLE: HairStyle = { length: 0.1, locks: 75, width: 0.085, volume: 0.03, seed: 7 };

const layouts = new Map<string, Promise<ScalpLayout | null>>();

/** The head made for a body, or null if its hair is still painted on. */
export function scalpFor(body: string): Promise<ScalpLayout | null> {
  let got = layouts.get(body);
  if (!got) {
    got = (async () => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}assets/hero/hair/${body}.json`);
        if (!res.ok || (res.headers.get('content-type') ?? '').includes('text/html')) return null;
        return (await res.json()) as ScalpLayout;
      } catch {
        return null;
      }
    })();
    layouts.set(body, got);
  }
  return got;
}

/** A small seeded random, so the same style always grows the same hair. */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Grow the locks: a BufferGeometry in the body's bind-pose space. */
export function growHair(scalp: ScalpLayout, style: HairStyle): { geometry: THREE.BufferGeometry; locks: number } {
  const c = V(...scalp.centre);
  const ax = V(...scalp.axes);
  const rand = rng(style.seed);
  const between = (a: number, b: number) => a + (b - a) * rand();
  const onHead = (dir: THREE.Vector3) => {
    const d = dir.clone().normalize();
    const r = 1 / Math.sqrt((d.x / ax.x) ** 2 + (d.y / ax.y) ** 2 + (d.z / ax.z) ** 2);
    return c.clone().addScaledVector(d, r);
  };
  const normalAt = (p: THREE.Vector3) => V((p.x - c.x) / ax.x ** 2, (p.y - c.y) / ax.y ** 2, (p.z - c.z) / ax.z ** 2).normalize();
  /** Over 1 outside the head. */
  const outside = (p: THREE.Vector3) => Math.hypot((p.x - c.x) / ax.x, (p.y - c.y) / ax.y, (p.z - c.z) / ax.z);
  // How far the drawn hair stood off the head this way (tools/blender/hair_shape.py), as long as the hair is.
  const grown = THREE.MathUtils.clamp(style.length / DEFAULT_STYLE.length, 0.45, 1.4);
  const shell = (p: THREE.Vector3) => {
    const sh = scalp.shell;
    if (!sh) return style.volume;
    const d = p.clone().sub(c).normalize();
    const lon = ((Math.atan2(d.x, d.z) / (2 * Math.PI) + 1) % 1) * sh.lon - 0.5;
    const lat = (Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) / Math.PI + 0.5) * sh.lat - 0.5;
    const i0 = THREE.MathUtils.clamp(Math.floor(lat), 0, sh.lat - 1);
    const i1 = Math.min(i0 + 1, sh.lat - 1);
    const fi = THREE.MathUtils.clamp(lat - i0, 0, 1);
    const j0 = ((Math.floor(lon) % sh.lon) + sh.lon) % sh.lon;
    const j1 = (j0 + 1) % sh.lon;
    const fj = lon - Math.floor(lon);
    const at = (i: number, j: number) => sh.thickness[i * sh.lon + j];
    const v = (at(i0, j0) * (1 - fj) + at(i0, j1) * fj) * (1 - fi) + (at(i1, j0) * (1 - fj) + at(i1, j1) * fj) * fi;
    return Math.max(0.008, v) * grown;
  };
  const crown = onHead(V(0, 1, -0.45));
  const front = (p: THREE.Vector3) => p.z > c.z + 0.03;
  // Over the eyes no hair goes; beside the face it may.
  const overFace = (p: THREE.Vector3) => p.z > c.z + 0.02 && p.y < scalp.brow && Math.abs(p.x - c.x) < 0.115;
  const down = V(0, -1, 0);

  type Kind = 'outer' | 'spike' | 'fringe';
  /** The mass of hair under the locks stands out this share of the drawn hair's shape. */
  const MASS = 0.8;
  const locks: Array<{ root: THREE.Vector3; kind: Kind }> = [];
  const allowed = (p: THREE.Vector3) => (front(p) ? p.y >= scalp.hairline - 0.022 : p.y >= (p.z > c.z - 0.04 ? scalp.brow - 0.005 : scalp.nape + 0.02));
  const spread = (count: number, kind: Kind, keep: (p: THREE.Vector3) => boolean) => {
    const mine: THREE.Vector3[] = [];
    let spacing = Math.sqrt((4 * Math.PI * ax.x * ax.z * 0.6) / count) * 0.95;
    for (let tries = 0; mine.length < count && tries < 30000; tries++) {
      const p = onHead(V(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1));
      if (!allowed(p) || !keep(p)) continue;
      if (mine.some((q) => q.distanceTo(p) < spacing)) {
        if (tries % 3000 === 2999) spacing *= 0.94;
        continue;
      }
      mine.push(p);
    }
    for (const root of mine) locks.push({ root, kind });
  };
  const n = style.locks;
  // An under layer for fullness, the outer locks that make the shape, and a few spikes on the crown.
  spread(Math.round(n * 0.85), 'outer', (p) => !(front(p) && p.y < scalp.hairline + 0.03));
  spread(Math.round(n * 0.07), 'spike', (p) => p.y > c.y + ax.y * 0.6);
  // The fringe: a row along the hairline and a few behind it, so it is full wherever the hairline sits.
  const across = ax.x * 0.66;
  for (let x = -across; x <= across + 1e-6; x += style.width * 0.5) {
    for (const up of [0.012, 0.03]) {
      const p = onHead(V(x + (rand() - 0.5) * 0.01, scalp.hairline + up - c.y, ax.z));
      if (p.z > c.z + 0.02) locks.push({ root: p, kind: 'fringe' });
    }
  }

  // A lock's cross-section: a diamond with a ridge along its top, so light gives it a lit side and a dark side.
  const RIDGE: Array<[number, number]> = [[-1, 0], [0, 1], [1, 0], [0.35, -0.5], [-0.35, -0.5]];
  const SEG = 7;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let made = 0;
  for (const { root, kind } of locks) {
    const n0 = normalAt(root);
    let want: THREE.Vector3;
    let length = style.length * between(0.8, 1.2);
    let reach = 1; // of the shell
    let flick = between(0.004, 0.016);
    let width = style.width * between(0.85, 1.25);
    if (kind === 'fringe') {
      want = V(between(-0.35, 0.35) + 0.3 * Math.sign(root.x - c.x), -1, 0.55);
      length = Math.max(length, (root.y - scalp.brow) * 1.45 + 0.012) * between(0.95, 1.1);
      reach = 0.35;
      flick = between(0.003, 0.008);
      width *= 0.9;
    } else {
      const away = root.clone().sub(crown);
      away.addScaledVector(n0, -away.dot(n0));
      if (away.length() < 0.02) away.set(rand() - 0.5, 0, rand() - 0.5);
      want = away.normalize().addScaledVector(down, kind === 'spike' ? -0.2 : 0.5);
      if (kind === 'spike') {
        // Messy tufts on the crown that stand up and out, as drawn.
        reach = 1.25;
        length *= 0.6;
        width *= 0.8;
      } else {
        reach = between(0.9, 1.15);
        if (root.y < c.y) length *= 0.85;
      }
    }
    let f = want.clone().addScaledVector(n0, -want.dot(n0)).normalize();
    // The root sits in the mass (or, for the fringe, in the scalp).
    const pts: THREE.Vector3[] = [root.clone().addScaledVector(n0, kind === 'fringe' ? -0.006 : shell(root) * (MASS - 0.15))];
    const ts: number[] = [0];
    let p = root.clone();
    const step = length / SEG;
    for (let s = 1; s <= SEG; s++) {
      const t = s / SEG;
      const nn = normalAt(p);
      let q: THREE.Vector3;
      if (nn.y < -0.05 || outside(p) > 1.25) {
        // Past the widest part of the head, the lock hangs, clear of the head.
        f.lerp(down, 0.45).normalize();
        q = p.clone().addScaledVector(f, step);
        const e = outside(q);
        if (e < 1.03) q.sub(c).multiplyScalar(1.03 / e).add(c);
      } else {
        q = onHead(p.clone().addScaledVector(f, step).sub(c));
        f = q.clone().sub(p).normalize();
      }
      p = q;
      // On the hair's mass (the drawn shape), a little proud of it toward the tip, and the tip flicks out.
      const off =
        kind === 'fringe'
          ? 0.004 + 0.012 * THREE.MathUtils.smoothstep(t, 0, 0.4) + flick * t ** 3
          : outside(q) > 1.01
            ? 0.004 + MASS * shell(q) * (1 - t)
            : shell(q) * (MASS - 0.08 + (reach - MASS + 0.08) * t) + flick * t ** 3;
      const point = q.clone().addScaledVector(normalAt(q), off);
      if (overFace(point)) break;
      pts.push(point);
      ts.push(t);
    }
    if (pts.length < 3) continue;
    made++;
    const thick = width * between(0.32, 0.45);
    const column = Math.floor(rand() * 16);
    const base = pos.length / 3;
    const m = pts.length - 1;
    for (let i = 0; i < m; i++) {
      const t = i / m;
      const tan = pts[i + 1].clone().sub(pts[i]).normalize();
      const nr = normalAt(pts[i]);
      nr.addScaledVector(tan, -nr.dot(tan)).normalize();
      const bi = V().crossVectors(tan, nr);
      // Wide for most of its length, then to a sharp point.
      const taper = 1 - t ** 1.6;
      const w = (width / 2) * taper + 0.0015;
      const h = (thick / 2) * (0.35 + 0.65 * taper);
      for (const [a, b] of RIDGE) {
        const v = pts[i].clone().addScaledVector(bi, a * w).addScaledVector(nr, b * h);
        pos.push(v.x, v.y, v.z);
        uv.push((column + 0.5) / 16, ts[i]);
      }
    }
    const tip = pts[m];
    pos.push(tip.x, tip.y, tip.z);
    uv.push((column + 0.5) / 16, 1);
    const k = RIDGE.length;
    for (let i = 0; i < m - 1; i++) {
      for (let j = 0; j < k; j++) {
        const a0 = base + i * k + j;
        const a1 = base + i * k + ((j + 1) % k);
        const b0 = a0 + k;
        const b1 = a1 + k;
        index.push(a0, b1, a1, a0, b0, b1);
      }
    }
    const last = base + (m - 1) * k;
    const tipI = base + m * k;
    for (let j = 0; j < k; j++) index.push(last + j, tipI, last + ((j + 1) % k));
    // The root end is closed too (it can show where a lock stands off the head).
    for (let j = 1; j < k - 1; j++) index.push(base, base + j + 1, base + j);
  }
  // The mass: a smooth hood over the scalp out to MASS of the drawn shape, thinning to the scalp at
  // its edge (the hairline, over the ears, the nape), so nothing of the head shows between the locks.
  {
    const LON = 48;
    const LAT = 24;
    const grid: Array<Array<number | null>> = [];
    for (let i = 0; i <= LAT; i++) {
      const row: Array<number | null> = [];
      const lat = -Math.PI / 2 + (Math.PI * i) / LAT;
      for (let j = 0; j < LON; j++) {
        const lon = (2 * Math.PI * j) / LON;
        const d = V(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
        const q = onHead(d);
        if (!allowed(q) || overFace(q)) {
          row.push(null);
          continue;
        }
        // How far above this column's lowest allowed point: the mass thins to nothing over the last 2.5 cm.
        const nn = normalAt(q);
        let edge = 1;
        for (const below of [0.008, 0.016, 0.025]) {
          const r = onHead(q.clone().addScaledVector(V(0, -1, 0).addScaledVector(nn, nn.y), below).sub(c));
          if (!allowed(r) || overFace(r)) {
            edge = Math.min(edge, below / 0.025);
            break;
          }
        }
        const v = q.clone().addScaledVector(nn, -0.002 + shell(q) * MASS * edge);
        row.push(pos.length / 3);
        pos.push(v.x, v.y, v.z);
        uv.push(0.5 / 16, 0.12);
      }
      grid.push(row);
    }
    for (let i = 0; i < LAT; i++) {
      for (let j = 0; j < LON; j++) {
        const a0 = grid[i][j];
        const a1 = grid[i][(j + 1) % LON];
        const b0 = grid[i + 1][j];
        const b1 = grid[i + 1][(j + 1) % LON];
        if (a0 !== null && a1 !== null && b0 !== null && b1 !== null) index.push(a0, a1, b1, a0, b1, b0);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return { geometry, locks: made };
}

/**
 * The locks' colour, by how far along (rows, root to tip) and sixteen shades across: dark at the root,
 * warmer and lighter toward the tip, and a band of shine near the top of each lock, broken differently
 * on each shade, which round the head reads as the ring of light anime hair has.
 */
function hairTexture(colours: number[][]): THREE.DataTexture {
  const rows = 128;
  const data = new Uint8Array(16 * rows * 4);
  const [a, b, cc] = colours;
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    for (let x = 0; x < 16; x++) {
      const vary = 1 + (((x * 7919) % 16) / 15 - 0.5) * 0.16;
      // Where this shade's shine sits and how wide it is.
      const at = 0.2 + (((x * 2731) % 16) / 15) * 0.14;
      const wide = 0.035 + (((x * 1543) % 16) / 15) * 0.04;
      const shine = Math.max(0, 1 - Math.abs(t - at) / wide);
      const glint = shine > 0 ? Math.min(1, shine * 1.8) : 0;
      for (let ch = 0; ch < 3; ch++) {
        const root = a[ch] * 0.75;
        let v = t < 0.5 ? root + (b[ch] - root) * (t / 0.5) : b[ch] + (cc[ch] * 1.15 - b[ch]) * ((t - 0.5) / 0.5);
        v *= vary;
        // The shine: toward a light warm brown, as a highlight is drawn on dark hair.
        const light = [0.62, 0.5, 0.42][ch];
        v = v + (light - v) * glint * 0.75;
        data[(r * 16 + x) * 4 + ch] = Math.round(Math.min(1, v) * 255);
      }
      data[(r * 16 + x) * 4 + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, 16, rows);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter; // the shine's edges stay drawn, not blurred
  tex.needsUpdate = true;
  return tex;
}

interface SwayUniforms {
  uHairSway: { value: THREE.Vector3 };
  uHairTwist: { value: number };
  uHairWind: { value: THREE.Vector4 };
  uHairCentre: { value: THREE.Vector3 };
  uHairAxes: { value: THREE.Vector3 };
}

/** The same movement for the hair and its ink line. */
function addSway(material: THREE.Material, u: SwayUniforms): void {
  const inner = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    inner.call(material, shader, renderer);
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uHairSway;
        uniform float uHairTwist;
        uniform vec4 uHairWind;
        uniform vec3 uHairCentre;
        uniform vec3 uHairAxes;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float along = uv.y;
          float give = along * along * (1.6 - 0.6 * along);
          vec3 rel = transformed - uHairCentre;
          vec3 off = uHairSway * give;
          off += uHairTwist * give * vec3(rel.z, 0.0, -rel.x);
          // Gusts travel across the head: neighbouring locks go together.
          float gust = 0.55 + 0.45 * sin(uHairWind.w * 2.7 + dot(rel, vec3(31.0, 17.0, 23.0)));
          off += uHairWind.xyz * give * gust;
          transformed += off;
          // Never inside the head.
          vec3 q = (transformed - uHairCentre) / (uHairAxes * 1.03);
          float e = length(q);
          if (e < 1.0 && along > 0.05) transformed = uHairCentre + (transformed - uHairCentre) / e;
        }`
      );
  };
  material.customProgramCacheKey = () => `hair-sway-${material.type}`;
  material.needsUpdate = true;
}

/**
 * The hair on one body: grows it, hangs it on the head, and moves it.
 */
export class HeroHair {
  readonly mesh: THREE.Mesh;
  private outline: THREE.Mesh;
  private u: SwayUniforms;
  private material: THREE.MeshToonMaterial;
  style: HairStyle;
  locks = 0;
  /** 0 still .. 1 free: how much the hair moves (the lab can stop it). */
  freedom = 1;

  // The springs, in the hair's own space.
  private sway = V();
  private swayVel = V();
  private twist = 0;
  private twistVel = 0;
  private lastPos: THREE.Vector3 | null = null;
  private lastVel = V();
  private lastYaw = 0;
  private lastYawVel = 0;
  private clock = 0;

  constructor(
    readonly scalp: ScalpLayout,
    private head: THREE.Bone,
    /** The body's skinning: the head bone's inverse and the mesh's bind matrix place the hair. */
    place: THREE.Matrix4,
    style: Partial<HairStyle> = {}
  ) {
    this.style = { ...DEFAULT_STYLE, ...style };
    this.u = {
      uHairSway: { value: V() },
      uHairTwist: { value: 0 },
      uHairWind: { value: new THREE.Vector4() },
      uHairCentre: { value: V(...scalp.centre) },
      uHairAxes: { value: V(...scalp.axes) },
    };
    this.material = createToonMaterial({ map: hairTexture(scalp.colours), rimColor: 0xffd9b0, rimStrength: 0.16 });
    addSway(this.material, this.u);
    const grown = growHair(scalp, this.style);
    this.locks = grown.locks;
    this.mesh = new THREE.Mesh(grown.geometry, this.material);
    this.mesh.name = 'hair';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.matrix.copy(place);
    head.add(this.mesh);
    this.outline = this.makeOutline();
  }

  private makeOutline(): THREE.Mesh {
    const line = attachInkOutline(this.mesh, 0.0048, 0x16100d, 0.02);
    line.geometry.setAttribute('uv', this.mesh.geometry.getAttribute('uv'));
    addSway(line.material as THREE.Material, this.u);
    return line;
  }

  /** Grow (or cut) the hair to a new length or style. */
  restyle(style: Partial<HairStyle>): void {
    this.style = { ...this.style, ...style };
    const grown = growHair(this.scalp, this.style);
    this.locks = grown.locks;
    this.mesh.geometry.dispose();
    this.mesh.geometry = grown.geometry;
    this.outline.removeFromParent();
    this.outline.geometry.dispose();
    this.outline = this.makeOutline();
  }

  remove(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.outline.geometry.dispose();
  }

  private readonly _p = V();
  private readonly _q = new THREE.Quaternion();
  private readonly _inv = new THREE.Quaternion();
  private readonly _a = V();
  private readonly _g = V();
  private readonly _w = V();

  /**
   * Move the hair for this frame. `wind` is the wind in the world, metres a second.
   */
  update(dt: number, wind: THREE.Vector3 | null = null): void {
    if (dt <= 0) return;
    dt = Math.min(dt, 1 / 20);
    this.clock += dt;
    this.mesh.updateWorldMatrix(true, false);
    this.mesh.matrixWorld.decompose(this._p, this._q, this._w);
    this._inv.copy(this._q).invert();
    // How the head is moving: its acceleration, in the hair's space.
    const vel = this.lastPos ? this._p.clone().sub(this.lastPos).divideScalar(dt) : V();
    const acc = vel.clone().sub(this.lastVel).divideScalar(dt);
    if (acc.length() > 60) acc.setLength(60); // a teleport is not a jolt
    this.lastPos = (this.lastPos ?? V()).copy(this._p);
    this.lastVel.copy(vel);
    this._a.copy(acc).applyQuaternion(this._inv);
    // Longer hair moves more, and more slowly.
    const reach = this.style.length / DEFAULT_STYLE.length;
    const omega = (2 * Math.PI * 2.4) / Math.sqrt(Math.max(reach, 0.3));
    const damp = 2 * 0.32 * omega;
    // Gravity as the head tips: the tips go toward the ground, as far as a lock can bend.
    this._g.set(0, -1, 0).applyQuaternion(this._inv).sub(V(0, -1, 0)).multiplyScalar(0.022 * reach);
    // The spring: pulled to where gravity puts it, pushed back by the head's acceleration.
    const pull = this._g.clone().sub(this.sway).multiplyScalar(omega * omega).sub(this._a.clone().multiplyScalar(0.3)).addScaledVector(this.swayVel, -damp);
    this.swayVel.addScaledVector(pull, dt);
    this.sway.addScaledVector(this.swayVel, dt);
    const most = 0.035 * reach;
    if (this.sway.length() > most) this.sway.setLength(most);
    // Turning: the locks fan the other way, and come round after.
    const yaw = Math.atan2(2 * (this._q.w * this._q.y + this._q.x * this._q.z), 1 - 2 * (this._q.y ** 2 + this._q.x ** 2));
    let dyaw = yaw - this.lastYaw;
    if (dyaw > Math.PI) dyaw -= 2 * Math.PI;
    if (dyaw < -Math.PI) dyaw += 2 * Math.PI;
    const yawVel = dyaw / dt;
    const yawAcc = THREE.MathUtils.clamp((yawVel - this.lastYawVel) / dt, -400, 400);
    this.lastYaw = yaw;
    this.lastYawVel = yawVel;
    this.twistVel += (-omega * omega * this.twist - damp * this.twistVel - yawAcc * 0.5) * dt;
    this.twist = THREE.MathUtils.clamp(this.twist + this.twistVel * dt, -0.5, 0.5);

    this.u.uHairSway.value.copy(this.sway).multiplyScalar(this.freedom);
    this.u.uHairTwist.value = this.twist * this.freedom;
    if (wind) this._w.copy(wind).applyQuaternion(this._inv).multiplyScalar(0.004 * reach * this.freedom);
    else this._w.set(0, 0, 0);
    this.u.uHairWind.value.set(this._w.x, this._w.y, this._w.z, this.clock);
  }
}

/** Where the hair goes on the head bone: the bone's bind inverse, then the body's bind matrix. */
export function hairPlace(mesh: THREE.SkinnedMesh): { head: THREE.Bone; place: THREE.Matrix4 } | null {
  const i = mesh.skeleton.bones.findIndex((b) => /Head$/.test(b.name) && !/Top/.test(b.name));
  if (i < 0) return null;
  return { head: mesh.skeleton.bones[i], place: mesh.skeleton.boneInverses[i].clone().multiply(mesh.bindMatrix) };
}
