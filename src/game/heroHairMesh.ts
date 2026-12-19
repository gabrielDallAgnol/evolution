import * as THREE from 'three';
import { createGlbLoader } from '../engine3d/glbLoader';
import { attachInkOutline, createToonMaterial } from '../engine3d/toonMaterial';
import { wearHairColour } from './heroLook';

/**
 * Modelled hair: a hairstyle fitted to one body's bald head, today from VRoid Studio by tools/blender/fit_vrm_hair.py
 * (docs/vroid-hair.md). Its file is public/assets/hero/hair/<body>_<style>.glb, in the body's bind-pose metres, with a
 * json beside it (the head under it, as an ellipsoid). It hangs on the Head bone.
 * `?hair=<style>` picks the style (default vroid_male).
 *
 * The file carries, per point, as its colour: r, how deep it lies in a crease between clumps; g, how free
 * it is to move (0 at the crown, 1 at the lowest tips). The shader draws the clumps apart with the first and
 * swings the hair with the second: two springs, a quick one and a slow one, mixed differently from clump
 * to clump so that the locks do not move as one shell.
 */
const STYLE = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('hair') ?? 'vroid_male' : 'vroid_male';


interface Fit {
  centre: [number, number, number];
  axes: [number, number, number];
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** How much the hair moves, of what its springs give: 0.6 since 18 December 2026 (the owner asked for 40% less). */
const MOVE = 0.6;

interface Uniforms {
  uQuick: { value: THREE.Vector3 };
  uSlow: { value: THREE.Vector3 };
  uTwist: { value: number };
  uWind: { value: THREE.Vector4 };
  uCentre: { value: THREE.Vector3 };
  uAxes: { value: THREE.Vector3 };
  uRoot: { value: THREE.Color };
  uTip: { value: THREE.Color };
  uShine: { value: THREE.Color };
  /** For hair with its own texture (from VRoid Studio): the band of shine, and the pattern's mean brightness. */
  uShineMap: { value: THREE.Texture | null };
  uPatternMean: { value: number };
}

/** The swing, for the hair and its ink line alike. */
const SWING_PARS = /* glsl */ `
  attribute vec3 hairData;
  uniform vec3 uQuick;
  uniform vec3 uSlow;
  uniform float uTwist;
  uniform vec4 uWind;
  uniform vec3 uCentre;
  uniform vec3 uAxes;
  varying vec3 vHairRest;
  varying vec2 vHairData;`;
const SWING = /* glsl */ `
  {
    vHairRest = transformed - uCentre;
    vHairData = hairData.rg;
    float give = hairData.g * hairData.g * (1.5 - 0.5 * hairData.g);
    vec3 rel = transformed - uCentre;
    // Which spring this clump follows more: neighbouring points alike, clumps across the head not.
    float mixq = 0.5 + 0.5 * sin(dot(rel, vec3(37.0, 23.0, 51.0)) + 1.7);
    vec3 off = mix(uSlow, uQuick, mixq) * give;
    off += uTwist * give * vec3(rel.z, 0.0, -rel.x);
    float gust = 0.55 + 0.45 * sin(uWind.w * 2.7 + dot(rel, vec3(31.0, 17.0, 23.0)));
    off += uWind.xyz * give * gust;
    vec3 moved = transformed + off;
    // Never into the head: what was outside it stays outside.
    float eRest = length(rel / uAxes);
    vec3 q = (moved - uCentre) / uAxes;
    float e = length(q);
    if (e < 1.0 && eRest >= 1.0) moved = uCentre + (moved - uCentre) / e;
    transformed = moved;
  }`;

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
    readonly style: string
  ) {}

  remove(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.outline.geometry.dispose();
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

/** Where hair hangs on a body: its head bone, and the body's bind-pose space as seen from that bone. */
export function hairPlace(mesh: THREE.SkinnedMesh): { head: THREE.Bone; place: THREE.Matrix4 } | null {
  const i = mesh.skeleton.bones.findIndex((b) => /Head$/.test(b.name) && !/Top/.test(b.name));
  if (i < 0) return null;
  return { head: mesh.skeleton.bones[i], place: mesh.skeleton.boneInverses[i].clone().multiply(mesh.bindMatrix) };
}

/** Load the body's modelled hair, if it has one in the style asked for, and hang it on the head. */
export async function hairMeshFor(body: string, head: THREE.Bone, place: THREE.Matrix4): Promise<HeroHairMesh | null> {
  if (!/^\w+$/.test(STYLE)) return null;
  const base = `${import.meta.env.BASE_URL}assets/hero/hair/${body}_${STYLE}`;
  try {
    const res = await fetch(`${base}.glb`, { method: 'HEAD' });
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('gltf')) return null;
    const fitRes = await fetch(`${base}.json`);
    const fit: Fit = fitRes.ok ? await fitRes.json() : { centre: [0, 1.5, 0], axes: [0.1, 0.12, 0.12] };
    const gltf = await createGlbLoader().loadAsync(`${base}.glb`);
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
    // Hair with its own texture keeps its own normals (VRoid's are smoothed over each lock for the toon light).
    const srcMat = (source as THREE.Mesh).material as THREE.MeshStandardMaterial;
    const pattern = srcMat.map ?? null;
    if (!pattern || !geometry.getAttribute('normal')) geometry.computeVertexNormals();
    const u: Uniforms = {
      uQuick: { value: V() },
      uSlow: { value: V() },
      uTwist: { value: 0 },
      uWind: { value: new THREE.Vector4() },
      // The head, a little smaller than its box: the hair at rest may lie inside the box's ellipsoid.
      uCentre: { value: V(...fit.centre) },
      uAxes: { value: V(...fit.axes).multiplyScalar(0.92) },
      // Coloured as the hero's look has it, from the palette (public/assets/palettes.json; heroLook.ts).
      uRoot: { value: new THREE.Color() },
      uTip: { value: new THREE.Color() },
      uShine: { value: new THREE.Color() },
      uShineMap: { value: srcMat.emissiveMap ?? null },
      uPatternMean: { value: pattern ? meanBrightness(pattern) : 1 },
    };
    await wearHairColour(u);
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
    addSwing(outline.material as THREE.Material, u, false);
    return new HeroHairMesh(mesh, outline, u, STYLE);
  } catch (e) {
    console.warn('hair mesh', e);
    return null;
  }
}
