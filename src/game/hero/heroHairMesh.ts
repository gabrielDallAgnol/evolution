import * as THREE from 'three';
import { createGlbLoader } from '../../engine3d/glbLoader';
import { attachInkOutline, createToonMaterial } from '../../engine3d/toonMaterial';
import { wearHairColour } from './heroLook';
// (Where a hairstyle hangs from the head: one function for grown and modelled hair, kept in heroHair.ts. The creation
// screen and the game take it from here.)
export { hairPlace } from './heroHair';

/**
 * Modelled hair: a hairstyle made by the 3D generator from a drawing, cut down to the hair and fitted to one
 * body's bald head by tools/blender/fit_hair.py (docs/hairstyle-art.md). Its file is
 * public/assets/hero/hair/<body>_<style>.glb, in the body's bind-pose metres as the grown hair's geometry is,
 * with a json beside it (the head under it, as an ellipsoid). It hangs on the Head bone.
 * `?hair=<style>` picks the style (default vroid_male; shaggy is the generator's); `?haircolor=<name>` its colour; `?hairlength=1.5` its length.
 *
 * The file carries, per point, as its colour: r, how deep it lies in a crease between clumps; g, how free
 * it is to move (0 at the crown, 1 at the lowest tips). The shader draws the clumps apart with the first and
 * swings the hair with the second: two springs, a quick one and a slow one, mixed differently from clump
 * to clump so that the locks do not move as one shell.
 */
const STYLE = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('hair') ?? 'vroid_male' : 'vroid_male';

/**
 * Hair colours to try, each as the toon light shows it: at the roots, at the tips, and the shine. `brown` is the
 * drawing's and the default. `?haircolor=<name>` picks one, or `?haircolor=root,tip,shine` in hex (`34241a,5a3e2c,76583f`);
 * `__HAIRMESH__().colour(name)` changes it live.
 */
export const HAIR_COLOURS: Record<string, [number, number, number]> = {
  brown: [0x34241a, 0x5a3e2c, 0x76583f],
  dark_brown: [0x1f1510, 0x36251b, 0x4f3a2c],
  black: [0x0e0d10, 0x1c1a20, 0x3a3846],
  auburn: [0x3a1a12, 0x6e2e1c, 0x9a4a30],
  ginger: [0x6a2a10, 0xb0521e, 0xe0843e],
  light_brown: [0x5a3e28, 0x8a6440, 0xb08a60],
  blonde: [0x8a6a38, 0xc8a460, 0xf0d898],
  ash: [0x4a4640, 0x7a756c, 0xa8a298],
  silver: [0x8a8c94, 0xc4c6cc, 0xf0f2f6],
};
/** How long the hair is, of the style as made (1); `?hairlength=1.5`. */
const LENGTH = typeof location !== 'undefined' ? Number(new URLSearchParams(location.search).get('hairlength') ?? 1) || 1 : 1;
/** The lengths fit_vrm_hair.py grows the hair to, in hundredths of the style as made. */
const GROWN = ['075', '125', '150', '175', '200', '225', '250', '275', '300'];
/** `?haircolor=` to try a colour; without it the hair takes the colour of the hero's look (heroLook.ts, the creation screen). */
const COLOUR_ASKED = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('haircolor') : null;
const COLOUR = COLOUR_ASKED ?? 'brown';

/** A colour by name, or as three hex numbers; brown when it is neither. */
function hairColours(c: string): [THREE.Color, THREE.Color, THREE.Color] {
  const hex = c.split(',').map((h) => h.trim().replace(/^#/, ''));
  const three = hex.length === 3 && hex.every((h) => /^[0-9a-f]{6}$/i.test(h)) ? hex.map((h) => parseInt(h, 16)) : HAIR_COLOURS[c] ?? HAIR_COLOURS.brown;
  return [new THREE.Color(three[0]), new THREE.Color(three[1]), new THREE.Color(three[2])];
}
const [ROOT, TIP, SHINE] = hairColours(COLOUR);

interface Fit {
  centre: [number, number, number];
  axes: [number, number, number];
  /** The body's shapes at the pose the hair was grown against (scripts/runs/hair-rest-pose.js): hair frame to unit sphere. */
  restShapes?: number[][];
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** How much the hair moves, of what its springs give: 0.6 since 18 December 2026 (the owner asked for 40% less). */
const MOVE = 0.6;

interface Uniforms {
  uQuick: { value: THREE.Vector3 };
  uSlow: { value: THREE.Vector3 };
  uTwist: { value: number };
  uWind: { value: THREE.Vector4 };
  /** The hair's length less one (0 as made), from -0.25 to 2. */
  uGrow: { value: number };
  uCentre: { value: THREE.Vector3 };
  uAxes: { value: THREE.Vector3 };
  uShapeNow: { value: THREE.Matrix4[] };
  uShapeNowInv: { value: THREE.Matrix4[] };
  uShapeBind: { value: THREE.Matrix4[] };
  /** Where a point fixed to the upper chest at rest is now (hair frame), and the heights over which hair goes over to it. */
  /** Each part's rounded ends, of its half length (1: an ellipsoid). */
  uShapeCap: { value: number[] };
  uFollow: { value: THREE.Matrix4 };
  uFollowLow: { value: THREE.Matrix4 };
  /** Heights (hair frame, at rest): over from the head to the upper chest (x to y), then to the lower chest (z to w). */
  uFollowY: { value: THREE.Vector4 };
  uRoot: { value: THREE.Color };
  uTip: { value: THREE.Color };
  uShine: { value: THREE.Color };
  /** For hair with its own texture (from VRoid Studio): the band of shine, and the pattern's mean brightness. */
  uShineMap: { value: THREE.Texture | null };
  uPatternMean: { value: number };
}

/** The swing, for the hair and its ink line alike. */
/** The body's parts the hair keeps out of, besides the head: each an ellipsoid fitted to the skin on that bone at load. */
const BODY_SHAPES = ['Neck', 'Spine2', 'Spine1', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'];
const NS = BODY_SHAPES.length;

/** The swing, for the hair and its ink line alike. */
const SWING_PARS = /* glsl */ `
  attribute vec3 hairData;
  ${GROWN.map((k) => `attribute vec3 hairG${k};`).join('\n  ')}
  uniform float uGrow;
  uniform vec3 uQuick;
  uniform vec3 uSlow;
  uniform float uTwist;
  uniform vec4 uWind;
  uniform vec3 uCentre;
  uniform vec3 uAxes;
  uniform mat4 uShapeNow[${NS}];
  uniform mat4 uShapeNowInv[${NS}];
  uniform mat4 uShapeBind[${NS}];
  uniform float uShapeCap[${NS}];
  uniform mat4 uFollow;
  uniform mat4 uFollowLow;
  uniform vec4 uFollowY;
  varying vec3 vHairRest;
  varying vec2 vHairData;
  float hairHeadE(vec3 p) { return length((p - uCentre) / uAxes); }
  vec3 hairOutOfHead(vec3 p, float least) {
    float e = hairHeadE(p);
    return e < least ? uCentre + (p - uCentre) * (least / max(e, 1e-4)) : p;
  }
  // A body part in its unit box: round across (x, z); along y straight for 1 - s of the box each way, then a rounded end
  // of length s (s = 1: an ellipsoid; for an arm, s is its radius over its half length, so it stays round to its ends).
  vec3 hairShapeCore(vec3 q, float s) { return vec3(0.0, sign(q.y) * min(abs(q.y), 1.0 - s), 0.0); }
  float hairShapeQ(vec3 q, float s) { vec3 c = hairShapeCore(q, s); return length(vec3(q.x, (q.y - c.y) / s, q.z)); }
  vec3 hairShapeOut(vec3 q, float s, float least) {
    vec3 c = hairShapeCore(q, s);
    vec3 d = vec3(q.x, (q.y - c.y) / s, q.z);
    float e = length(d);
    if (e >= least) return q;
    d *= least / max(e, 1e-4);
    return vec3(d.x, c.y + d.y * s, d.z);
  }
  float hairShapeE(mat4 m, vec3 p, float s) { return hairShapeQ((m * vec4(p, 1.0)).xyz, s); }`;

/**
 * Where a point is drawn: grown to the length asked (two of the lengths fit_vrm_hair.py grew, blended), then swung. The rule
 * for the head and the body alike: no point goes deeper into one of them than it was at rest (the head an ellipsoid fitted
 * to its box; the body's parts ellipsoids on their bones, following them). Mirrored on the CPU by HeroHairMesh.pointNow,
 * for the checks: change one, change the other.
 */
const SWING = /* glsl */ `
  {
    float k = clamp(1.0 + uGrow, 0.75, 3.0);
    vec3 gA = vec3(0.0);
    vec3 gB = vec3(0.0);
    float f = 0.0;
    ${growBlendGlsl()}
    vec3 pA = transformed + gA;
    vec3 pB = transformed + gB;
    vec3 rest = mix(pA, pB, f);
    // Between two grown lengths the straight line can sag into the head: no deeper than either end.
    rest = hairOutOfHead(rest, min(min(hairHeadE(pA), hairHeadE(pB)), 1.0));
    float headLeast = min(hairHeadE(rest), 1.0);
    // Hair below the head rests on the body: from the head's lowest point down 9 cm it goes over from moving with the head
    // to moving with the upper chest (uFollow: where a point fixed to the chest at rest is now). Rigid on the head, long hair
    // went up to 5 cm into the shoulders once he stood otherwise than when it was grown.
    // Lower still (long hair down the back), from the upper chest's height to the lower chest's, over to the lower chest.
    float follow = 1.0 - smoothstep(uFollowY.y, uFollowY.x, rest.y);
    float followLow = 1.0 - smoothstep(uFollowY.w, uFollowY.z, rest.y);
    vec3 restHere = mix(rest, mix((uFollow * vec4(rest, 1.0)).xyz, (uFollowLow * vec4(rest, 1.0)).xyz, followLow), follow);
    float bodyLeast[${NS}];
    for (int i = 0; i < ${NS}; i++) bodyLeast[i] = min(min(hairShapeE(uShapeBind[i], pA, uShapeCap[i]), hairShapeE(uShapeBind[i], pB, uShapeCap[i])), 1.0);
    vHairRest = rest - uCentre;
    vHairData = hairData.rg;
    float give = hairData.g * hairData.g * (1.5 - 0.5 * hairData.g);
    vec3 rel = rest - uCentre;
    // Which spring this clump follows more: neighbouring points alike, clumps across the head not.
    float mixq = 0.5 + 0.5 * sin(dot(rel, vec3(37.0, 23.0, 51.0)) + 1.7);
    vec3 off = mix(uSlow, uQuick, mixq) * give;
    off += uTwist * give * vec3(rel.z, 0.0, -rel.x);
    float gust = 0.55 + 0.45 * sin(uWind.w * 2.7 + dot(rel, vec3(31.0, 17.0, 23.0)));
    off += uWind.xyz * give * gust;
    vec3 moved = hairOutOfHead(restHere + off, headLeast);
    for (int i = 0; i < ${NS}; i++) {
      vec3 q = (uShapeNow[i] * vec4(moved, 1.0)).xyz;
      if (hairShapeQ(q, uShapeCap[i]) < bodyLeast[i]) moved = (uShapeNowInv[i] * vec4(hairShapeOut(q, uShapeCap[i], bodyLeast[i]), 1.0)).xyz;
    }
    transformed = moved;
  }`;

/** The two grown lengths either side of k, and how far between them (GLSL, setting gA, gB and f). */
function growBlendGlsl(): string {
  const ks = GROWN.map((g) => Number(g) / 100);
  const lines = [`if (k < 1.0) { gA = hairG${GROWN[0]}; f = (1.0 - k) / ${(1 - ks[0]).toFixed(3)}; }`];
  let prev = { k: 1, a: 'vec3(0.0)' };
  for (let i = 1; i < ks.length; i++) {
    const last = i === ks.length - 1;
    lines.push(`else if (k < ${ks[i].toFixed(3)}${last ? ' + 1e-4' : ''}) { gA = ${prev.a}; gB = hairG${GROWN[i]}; f = (k - ${prev.k.toFixed(3)}) / ${(ks[i] - prev.k).toFixed(3)}; }`);
    prev = { k: ks[i], a: `hairG${GROWN[i]}` };
  }
  // Below 1, the line runs from as made (gB, zero) to x0.75 (gA): swap so f runs from A to B.
  lines[0] = `if (k < 1.0) { gA = vec3(0.0); gB = hairG${GROWN[0]}; f = (1.0 - k) / ${(1 - ks[0]).toFixed(3)}; }`;
  return lines.join('\n    ');
}

/**
 * Paint for hair that brings its own texture (tools/blender/fit_vrm_hair.py): the texture's light and dark are kept as
 * a pattern and coloured with the hero's browns, so the colour stays ours; its band of shine is laid on as drawn.
 */
const TEXTURED_PAINT = /* glsl */ `
  #include <color_fragment>
  {
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    float t = clamp(lum / max(uPatternMean, 1e-3), 0.0, 2.2);
    float along = clamp(vHairData.y, 0.0, 1.0);
    vec3 c = mix(uRoot, uTip, 0.35 + 0.65 * smoothstep(0.0, 1.0, along)) * (0.45 + 0.55 * t);
    float s = texture2D(uShineMap, vMapUv).r;
    c = mix(c, uShine * 1.25, smoothstep(0.25, 0.75, s) * 0.7);
    diffuseColor.rgb = c;
  }`;

function addSwing(material: THREE.Material, u: Uniforms, paint: boolean | 'textured'): void {
  const inner = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    inner.call(material, shader, renderer);
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SWING_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWING}`);
    if (!paint) return;
    if (paint === 'textured') {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uRoot;
          uniform vec3 uTip;
          uniform vec3 uShine;
          uniform sampler2D uShineMap;
          uniform float uPatternMean;
          varying vec3 vHairRest;
          varying vec2 vHairData;`
        )
        .replace('#include <color_fragment>', TEXTURED_PAINT);
      return;
    }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRoot;
        uniform vec3 uTip;
        uniform vec3 uShine;
        uniform vec3 uAxes;
        varying vec3 vHairRest;
        varying vec2 vHairData;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 d = normalize(vHairRest / uAxes);
          float around = atan(d.x, d.z);
          // One brown, a little warmer and lighter toward the tips; the light and the creases do the rest.
          float along = clamp(vHairData.y, 0.0, 1.0);
          vec3 c = mix(uRoot, uTip, 0.45 + 0.55 * smoothstep(0.1, 1.0, along));
          // Fine strands running down from the crown, broken up so they do not read as stripes.
          float strand = fract(around * 13.0 + sin(around * 5.0 + d.y * 4.0) * 0.7 + d.y * 0.9);
          c *= 1.0 - 0.12 * (1.0 - smoothstep(0.0, 0.06, abs(strand - 0.5)));
          // The creases between clumps: darker, and an ink line in the deepest.
          float crease = vHairData.x;
          c *= 1.0 - 0.5 * smoothstep(0.3, 0.85, crease);
          c = mix(c, vec3(0.07, 0.045, 0.03), smoothstep(0.8, 0.86, crease) * 0.85);
          // Short strokes of shine on the upper head, a few clumps apart, hard-edged, as drawn on dark hair.
          float wob = 0.05 * sin(around * 7.0) + 0.03 * sin(around * 19.0 + 1.3);
          float stroke = step(abs(d.y - 0.56 - wob), 0.016 + 0.008 * sin(around * 9.0)) * step(0.55, sin(around * 4.0 + 0.8));
          float band = stroke * (1.0 - smoothstep(0.2, 0.5, crease)) * step(0.0, d.z + 0.4);
          c = mix(c, uShine, band * 0.6);
          diffuseColor.rgb = c;
        }`
      );
  };
  const hasMap = Boolean((material as THREE.MeshBasicMaterial).map);
  material.customProgramCacheKey = () => `hair-mesh-${paint === 'textured' ? 'tex' : paint ? 'paint' : hasMap ? 'cutline' : 'line'}-${material.type}`;
  material.needsUpdate = true;
}

export class HeroHairMesh {
  /** 0 still .. 1 free: how much the hair moves (the lab can stop it). */
  freedom = 1;
  private quick = V();
  private quickVel = V();
  private slow = V();
  private slowVel = V();
  private twist = 0;
  private twistVel = 0;
  private lastPos: THREE.Vector3 | null = null;
  private lastVel = V();
  private lastYaw = 0;
  private lastYawVel = 0;
  private clock = 0;
  private readonly _p = V();
  private readonly _q = new THREE.Quaternion();
  private readonly _inv = new THREE.Quaternion();
  private readonly _s = V();
  private readonly _w = V();

  constructor(
    readonly mesh: THREE.Mesh,
    private outline: THREE.Mesh,
    readonly u: Uniforms,
    readonly style: string,
    /** The body's parts the hair keeps out of: each a bone and the matrix taking its bone-local frame into the unit sphere. */
    readonly shapes: Array<{ name: string; bone: THREE.Bone; unit: THREE.Matrix4 } | null> = []
  ) {}

  private readonly _m = new THREE.Matrix4();

  /** The body's parts where they are now, in the hair's own frame (call after the skeleton and the hair have moved). */
  private placeShapes(): void {
    for (let i = 0; i < this.shapes.length; i++) {
      const sh = this.shapes[i];
      if (!sh) continue;
      // hair-local -> world -> the bone's frame now -> the unit sphere
      this._m.copy(sh.bone.matrixWorld).invert().multiply(this.mesh.matrixWorld);
      this.u.uShapeNow.value[i].multiplyMatrices(sh.unit, this._m);
      this.u.uShapeNowInv.value[i].copy(this.u.uShapeNow.value[i]).invert();
    }
    const c = BODY_SHAPES.indexOf('Spine2'), c1 = BODY_SHAPES.indexOf('Spine1');
    if (this.shapes[c]) this.u.uFollow.value.multiplyMatrices(this.u.uShapeNowInv.value[c], this.u.uShapeBind.value[c]);
    if (this.shapes[c1]) this.u.uFollowLow.value.multiplyMatrices(this.u.uShapeNowInv.value[c1], this.u.uShapeBind.value[c1]);
    else this.u.uFollowLow.value.copy(this.u.uFollow.value);
  }

  /**
   * Where point i of the hair is drawn now, in the hair's own frame: the shader's SWING, on the CPU, for the checks
   * (scripts/runs/hair-collide.js). Keep it the same as the shader.
   */
  pointNow(i: number, out = new THREE.Vector3()): THREE.Vector3 {
    const g = this.mesh.geometry;
    const at = (name: string, v: THREE.Vector3) => v.fromBufferAttribute(g.getAttribute(name) as THREE.BufferAttribute, i);
    const p = at('position', V());
    const k = THREE.MathUtils.clamp(1 + this.u.uGrow.value, 0.75, 3);
    const ks = GROWN.map((x) => Number(x) / 100);
    let gA = V(), gB = V(), f = 0;
    if (k < 1) { gB = at(`hairG${GROWN[0]}`, V()); f = (1 - k) / (1 - ks[0]); }
    else {
      let pk = 1, pa: THREE.Vector3 = V();
      for (let j = 1; j < ks.length; j++) {
        if (k < ks[j] + (j === ks.length - 1 ? 1e-4 : 0)) { gA = pa; gB = at(`hairG${GROWN[j]}`, V()); f = (k - pk) / (ks[j] - pk); break; }
        pk = ks[j]; pa = at(`hairG${GROWN[j]}`, V());
      }
    }
    const c = this.u.uCentre.value, ax = this.u.uAxes.value;
    const headE = (q: THREE.Vector3) => q.clone().sub(c).divide(ax).length();
    const outOfHead = (q: THREE.Vector3, least: number) => { const e = headE(q); return e < least ? q.clone().sub(c).multiplyScalar(least / Math.max(e, 1e-4)).add(c) : q; };
    const core = (q: THREE.Vector3, sc: number) => V(0, Math.sign(q.y) * Math.min(Math.abs(q.y), 1 - sc), 0);
    const shapeQ = (q: THREE.Vector3, sc: number) => { const cc = core(q, sc); return V(q.x, (q.y - cc.y) / sc, q.z).length(); };
    const shapeOut = (q: THREE.Vector3, sc: number, least: number) => {
      const cc = core(q, sc), dd = V(q.x, (q.y - cc.y) / sc, q.z), e = dd.length();
      if (e >= least) return q;
      dd.multiplyScalar(least / Math.max(e, 1e-4));
      return V(dd.x, cc.y + dd.y * sc, dd.z);
    };
    const caps = this.u.uShapeCap.value;
    const pA = p.clone().add(gA), pB = p.clone().add(gB);
    let rest = pA.clone().lerp(pB, f);
    rest = outOfHead(rest, Math.min(headE(pA), headE(pB), 1));
    const headLeast = Math.min(headE(rest), 1);
    const bodyLeast = this.u.uShapeBind.value.map((m, j) => Math.min(shapeQ(pA.clone().applyMatrix4(m), caps[j]), shapeQ(pB.clone().applyMatrix4(m), caps[j]), 1));
    const fy = this.u.uFollowY.value;
    const sm = (e0: number, e1: number, x: number) => { const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
    const follow = 1 - sm(fy.y, fy.x, rest.y);
    const followLow = 1 - sm(fy.w, fy.z, rest.y);
    const onChest = rest.clone().applyMatrix4(this.u.uFollow.value).lerp(rest.clone().applyMatrix4(this.u.uFollowLow.value), followLow);
    const restHere = rest.clone().lerp(onChest, follow);
    const d = at('hairData', V());
    const give = d.y * d.y * (1.5 - 0.5 * d.y);
    const rel = rest.clone().sub(c);
    const mixq = 0.5 + 0.5 * Math.sin(rel.dot(V(37, 23, 51)) + 1.7);
    const off = this.u.uSlow.value.clone().lerp(this.u.uQuick.value, mixq).multiplyScalar(give);
    off.add(V(rel.z, 0, -rel.x).multiplyScalar(this.u.uTwist.value * give));
    const w = this.u.uWind.value;
    const gust = 0.55 + 0.45 * Math.sin(w.w * 2.7 + rel.dot(V(31, 17, 23)));
    off.add(V(w.x, w.y, w.z).multiplyScalar(give * gust));
    let moved = outOfHead(restHere.clone().add(off), headLeast);
    for (let j = 0; j < NS; j++) {
      const q = moved.clone().applyMatrix4(this.u.uShapeNow.value[j]);
      if (shapeQ(q, caps[j]) < bodyLeast[j]) moved = shapeOut(q, caps[j], bodyLeast[j]).applyMatrix4(this.u.uShapeNowInv.value[j]);
    }
    return out.copy(moved);
  }

  remove(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.outline.geometry.dispose();
  }

  /** Change the hair's colour: a name from HAIR_COLOURS, or 'root,tip,shine' in hex. */
  colour(c: string): void {
    const [root, tip, shine] = hairColours(c);
    this.u.uRoot.value.copy(root);
    this.u.uTip.value.copy(tip);
    this.u.uShine.value.copy(shine);
  }

  /** The names of the colours to try. */
  get colours(): string[] {
    return Object.keys(HAIR_COLOURS);
  }

  /** How long the hair is, of the style as made: 1 as made, 1.5 half as long again; from 0.75 to 3. */
  get length(): number {
    return 1 + this.u.uGrow.value;
  }

  set length(k: number) {
    this.u.uGrow.value = THREE.MathUtils.clamp(k, 0.75, 3) - 1;
  }

  /** How far the tips are swung now, in metres (for the checks). */
  get swing(): number {
    return Math.max(this.u.uQuick.value.length(), this.u.uSlow.value.length());
  }

  /** One spring toward where gravity puts the tips, pushed back by the head's acceleration. */
  private spring(pos: THREE.Vector3, vel: THREE.Vector3, hz: number, damping: number, push: number, most: number, dt: number, acc: THREE.Vector3, grav: THREE.Vector3): void {
    const omega = 2 * Math.PI * hz;
    const pull = grav.clone().sub(pos).multiplyScalar(omega * omega).addScaledVector(acc, -push).addScaledVector(vel, -2 * damping * omega);
    vel.addScaledVector(pull, dt);
    pos.addScaledVector(vel, dt);
    if (pos.length() > most) pos.setLength(most);
  }

  /** Move the hair for this frame. `wind` is the wind in the world, metres a second. */
  update(dt: number, wind: THREE.Vector3 | null = null): void {
    if (dt <= 0) return;
    dt = Math.min(dt, 1 / 20);
    this.clock += dt;
    this.mesh.updateWorldMatrix(true, false);
    this.mesh.matrixWorld.decompose(this._p, this._q, this._s);
    this._inv.copy(this._q).invert();
    const vel = this.lastPos ? this._p.clone().sub(this.lastPos).divideScalar(dt) : V();
    const acc = vel.clone().sub(this.lastVel).divideScalar(dt);
    if (acc.length() > 60) acc.setLength(60); // a teleport is not a jolt
    this.lastPos = (this.lastPos ?? V()).copy(this._p);
    this.lastVel.copy(vel);
    const local = acc.applyQuaternion(this._inv);
    // The bob of each step pushes less than a start or a stop: the hair is not to bounce with every footfall.
    local.y *= 0.45;
    // As the head tips, the tips fall toward the ground.
    const grav = V(0, -1, 0).applyQuaternion(this._inv).sub(V(0, -1, 0)).multiplyScalar(0.03);
    this.spring(this.quick, this.quickVel, 3.1, 0.3, 0.2, 0.04, dt, local, grav);
    this.spring(this.slow, this.slowVel, 1.7, 0.22, 0.26, 0.055, dt, local, grav);
    // Turning: the locks fan the other way and come round after.
    const yaw = Math.atan2(2 * (this._q.w * this._q.y + this._q.x * this._q.z), 1 - 2 * (this._q.y ** 2 + this._q.x ** 2));
    let dyaw = yaw - this.lastYaw;
    if (dyaw > Math.PI) dyaw -= 2 * Math.PI;
    if (dyaw < -Math.PI) dyaw += 2 * Math.PI;
    const yawVel = dyaw / dt;
    const yawAcc = THREE.MathUtils.clamp((yawVel - this.lastYawVel) / dt, -400, 400);
    this.lastYaw = yaw;
    this.lastYawVel = yawVel;
    const omega = 2 * Math.PI * 2.2;
    this.twistVel += (-omega * omega * this.twist - 2 * 0.25 * omega * this.twistVel - yawAcc * 0.6) * dt;
    this.twist = THREE.MathUtils.clamp(this.twist + this.twistVel * dt, -0.6, 0.6);

    this.placeShapes();
    const k = this.freedom * MOVE;
    this.u.uQuick.value.copy(this.quick).multiplyScalar(k);
    this.u.uSlow.value.copy(this.slow).multiplyScalar(k);
    this.u.uTwist.value = this.twist * k;
    if (wind) this._w.copy(wind).applyQuaternion(this._inv).multiplyScalar(0.006 * k);
    else this._w.set(0, 0, 0);
    this.u.uWind.value.set(this._w.x, this._w.y, this._w.z, this.clock);
  }
}

/** The mean brightness of a texture's opaque pixels, as the shader reads it (linear), for its pattern to be scaled by. */
function meanBrightness(tex: THREE.Texture): number {
  const img = tex.image as CanvasImageSource & { width: number; height: number };
  if (!img || typeof document === 'undefined') return 0.1;
  const w = 64;
  const h = Math.max(1, Math.round((w * img.height) / img.width));
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const cx = cv.getContext('2d');
  if (!cx) return 0.1;
  cx.drawImage(img, 0, 0, w, h);
  const d = cx.getImageData(0, 0, w, h).data;
  const lin = (v: number) => Math.pow(v / 255, 2.2);
  let sum = 0;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    sum += 0.3 * lin(d[i]) + 0.59 * lin(d[i + 1]) + 0.11 * lin(d[i + 2]);
    n++;
  }
  return n ? sum / n : 0.1;
}

/** Load the body's modelled hair, if it has one in the style asked for, and hang it on the head. */
/**
 * The body's parts the hair keeps out of: for each bone in BODY_SHAPES, the skin bound mostly to it (weight over 0.5), in
 * the bone's own frame at bind, its 3rd to 97th percentile on each axis taken as an ellipsoid's box. Returned as the matrix
 * from the bone's frame into the unit sphere, and the bind matrix from the hair's frame (the body's bind space) into it.
 */
function bodyShapes(body: THREE.SkinnedMesh): { shapes: Array<{ name: string; bone: THREE.Bone; unit: THREE.Matrix4 } | null>; bind: THREE.Matrix4[]; cap: number[] } {
  const g = body.geometry;
  const pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
  const shapes: Array<{ name: string; bone: THREE.Bone; unit: THREE.Matrix4 } | null> = [];
  const bind: THREE.Matrix4[] = [];
  const cap: number[] = [];
  const far = new THREE.Matrix4().makeTranslation(1000, 0, 0); // a part the body lacks: nothing is ever inside it
  for (const name of BODY_SHAPES) {
    const j = body.skeleton.bones.findIndex((b) => b.name.endsWith(name) && !b.name.endsWith('Head' + name));
    if (j < 0 || !si || !sw) { shapes.push(null); bind.push(far.clone()); cap.push(1); continue; }
    const toBone = body.skeleton.boneInverses[j].clone().multiply(body.bindMatrix);
    const xs: number[][] = [[], [], []];
    const v = V();
    for (let i = 0; i < pos.count; i++) {
      let w = 0;
      for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === j) w += sw.getComponent(i, c);
      if (w <= 0.5) continue;
      v.fromBufferAttribute(pos, i).applyMatrix4(toBone);
      xs[0].push(v.x); xs[1].push(v.y); xs[2].push(v.z);
    }
    if (xs[0].length < 20) { shapes.push(null); bind.push(far.clone()); cap.push(1); continue; }
    const pct = (a: number[], q: number) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(q * (b.length - 1))]; };
    const lo = xs.map((a) => pct(a, 0.03)), hi = xs.map((a) => pct(a, 0.97));
    const unit = new THREE.Matrix4()
      .makeScale(2 / (hi[0] - lo[0]), 2 / (hi[1] - lo[1]), 2 / (hi[2] - lo[2]))
      .multiply(new THREE.Matrix4().makeTranslation(-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -(lo[2] + hi[2]) / 2));
    shapes.push({ name, bone: body.skeleton.bones[j], unit });
    // Arms and the neck are round to their ends (a capsule along the bone, y); the chest and shoulders are ellipsoids.
    const across = ((hi[0] - lo[0]) + (hi[2] - lo[2])) / 4, along = (hi[1] - lo[1]) / 2;
    cap.push(/Arm|Neck/.test(name) ? THREE.MathUtils.clamp(across / along, 0.2, 1) : 1);
    bind.push(unit.clone().multiply(toBone));
  }
  return { shapes, bind, cap };
}

/** A person's own hair (people/person.ts): a style and its three colours, not the hero's. */
export interface OwnHair {
  style: string;
  root: THREE.ColorRepresentation;
  tip: THREE.ColorRepresentation;
  shine: THREE.ColorRepresentation;
}
interface HairFile {
  source: THREE.Mesh;
  fit: Fit;
}
/** The hair files read for other people, by address: twenty people of one style share its points and its picture. */
const keptHair = new Map<string, Promise<HairFile | null>>();

/** A style's file read and its points made ready. */
async function readHair(base: string): Promise<HairFile | null> {
  // (Asked for once, in the ordinary way: a question about a file only (HEAD) is not answered by what an installed
  // game keeps on the phone, and he had no hair with no network. A server that has no such file sends the page.)
  const res = await fetch(`${base}.glb`);
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('gltf')) return null;
  const bytes = await res.arrayBuffer();
  const fitRes = await fetch(`${base}.json`);
  const fit: Fit = fitRes.ok ? await fitRes.json() : { centre: [0, 1.5, 0], axes: [0.1, 0.12, 0.12] };
  const gltf = await createGlbLoader().parseAsync(bytes, `${base.slice(0, base.lastIndexOf('/') + 1)}`);
  let source: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => {
    if (!source && (o as THREE.Mesh).isMesh) source = o as THREE.Mesh;
  });
  if (!source) return null;
  const geometry = (source as THREE.Mesh).geometry;
  // The per-point data comes as the file's colour; it is data, not paint.
  const data = geometry.getAttribute('color');
  if (data) {
    geometry.setAttribute('hairData', data);
    geometry.deleteAttribute('color');
  } else {
    geometry.setAttribute('hairData', new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3), 3));
  }
  // The hair grown to other lengths (glTF's _G075 .. _G300, offsets from as made; zero, so no growth, for hair made
  // before them).
  for (const k of GROWN) {
    const a = geometry.getAttribute(`_g${k}`);
    if (a) geometry.deleteAttribute(`_g${k}`);
    geometry.setAttribute(`hairG${k}`, a ?? new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3), 3));
  }
  return { source, fit };
}

/**
 * The modelled hair of a body, on its head. `own`: another person's (a style and colours of their own; the file is
 * read once for all who wear that style). Left out, the hero's: `?hair=` and the colour of his look.
 */
export async function hairMeshFor(body: string, head: THREE.Bone, place: THREE.Matrix4, bodyMesh: THREE.SkinnedMesh | null = null, own: OwnHair | null = null): Promise<HeroHairMesh | null> {
  const style = own?.style ?? STYLE;
  if (!/^\w+$/.test(style)) return null;
  const base = `${import.meta.env.BASE_URL}assets/hero/hair/${body}_${style}`;
  try {
    let reading = own ? keptHair.get(base) : undefined;
    if (!reading) {
      reading = readHair(base);
      if (own) keptHair.set(base, reading);
    }
    const file = await reading;
    if (!file) return null;
    const { source, fit } = file;
    const geometry = source.geometry;
    // Hair with its own texture keeps its own normals (VRoid's are smoothed over each lock for the toon light).
    const srcMat = source.material as THREE.MeshStandardMaterial;
    const pattern = srcMat.map ?? null;
    if (!pattern || !geometry.getAttribute('normal')) geometry.computeVertexNormals();
    const shapeSet = bodyMesh ? bodyShapes(bodyMesh) : { shapes: [], bind: BODY_SHAPES.map(() => new THREE.Matrix4().makeTranslation(1000, 0, 0)), cap: BODY_SHAPES.map(() => 1) };
    const u: Uniforms = {
      uQuick: { value: V() },
      uSlow: { value: V() },
      uTwist: { value: 0 },
      uWind: { value: new THREE.Vector4() },
      uGrow: { value: THREE.MathUtils.clamp(LENGTH, 0.75, 3) - 1 },
      // The head, a little smaller than its box: the hair at rest may lie inside the box's ellipsoid.
      uCentre: { value: V(...fit.centre) },
      // The head's box as an ellipsoid, full size: no point goes deeper into it than it was at rest, so hair that lies
      // inside it at rest is not pushed out (it was 0.92 of the box, with a point kept out only if it began outside).
      uAxes: { value: V(...fit.axes) },
      uShapeNow: { value: BODY_SHAPES.map(() => new THREE.Matrix4().makeTranslation(1000, 0, 0)) },
      uShapeNowInv: { value: BODY_SHAPES.map(() => new THREE.Matrix4().makeTranslation(-1000, 0, 0)) },
      // Rest, for the rule: the shapes as the body stood when the hair was grown, else at bind.
      uFollow: { value: new THREE.Matrix4() },
      uShapeCap: { value: shapeSet.cap },
      // From the head's lowest point (as its box) to 9 cm below it.
      uFollowLow: { value: new THREE.Matrix4() },
      uFollowY: { value: new THREE.Vector4(fit.centre[1] - fit.axes[1] + 0.01, fit.centre[1] - fit.axes[1] - 0.08, 0, -1) },
      uShapeBind: { value: fit.restShapes?.length === NS ? fit.restShapes.map((e) => new THREE.Matrix4().fromArray(e)) : shapeSet.bind },
      // Coloured as the hero's look has it (heroLook.ts), unless `?haircolor=` asks for one to try.
      uRoot: { value: ROOT.clone() },
      uTip: { value: TIP.clone() },
      uShine: { value: SHINE.clone() },
      uShineMap: { value: srcMat.emissiveMap ?? null },
      uPatternMean: { value: pattern ? meanBrightness(pattern) : 1 },
    };
    if (own) {
      u.uRoot.value.set(own.root);
      u.uTip.value.set(own.tip);
      u.uShine.value.set(own.shine);
    } else if (COLOUR_ASKED === null) await wearHairColour(u);
    // The upper and lower chest's middles at rest, in the hair's frame: where long hair goes over from one to the other.
    const mid = (i: number) => new THREE.Vector3().applyMatrix4(u.uShapeBind.value[i].clone().invert()).y;
    const y2 = mid(BODY_SHAPES.indexOf('Spine2')), y1 = mid(BODY_SHAPES.indexOf('Spine1'));
    if (Math.abs(y2) < 100 && Math.abs(y1) < 100) u.uFollowY.value.setZ(y2).setW(y1);
    else u.uFollowY.value.setZ(-10).setW(-11);
    const material = pattern
      ? createToonMaterial({ color: 0xffffff, map: pattern, alphaTest: 0.5, side: THREE.DoubleSide, rimColor: 0xffd9b0, rimStrength: 0.14 })
      : createToonMaterial({ color: 0xffffff, rimColor: 0xffd9b0, rimStrength: 0.14 });
    addSwing(material, u, pattern ? 'textured' : true);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'hair';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(place);
    head.add(mesh);
    // Its shadow grows and swings with it.
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: pattern, alphaTest: pattern ? 0.5 : 0 });
    addSwing(depth, u, false);
    mesh.customDepthMaterial = depth;
    // The same ink line, swinging with it; alpha-cut by the hair texture so transparent tips do not draw black V-shapes,
    // and thinner with a deeper push so inner VRoid locks do not poke through outer locks as black specks.
    const outline = attachInkOutline(
      mesh,
      pattern ? 0.0028 : 0.0048,
      0x16100d,
      pattern ? 0.035 : 0.02,
      pattern ? { alphaCutMap: pattern, alphaTest: 0.5 } : undefined
    );
    outline.geometry.setAttribute('hairData', geometry.getAttribute('hairData'));
    for (const k of GROWN) outline.geometry.setAttribute(`hairG${k}`, geometry.getAttribute(`hairG${k}`));
    addSwing(outline.material as THREE.Material, u, false);
    return new HeroHairMesh(mesh, outline, u, style, shapeSet.shapes);
  } catch (e) {
    console.warn('hair mesh', e);
    return null;
  }
}
