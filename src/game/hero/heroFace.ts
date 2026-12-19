import * as THREE from 'three';

/**
 * The hero's face: drawn faces laid over the body's own paint, changed as he lives.
 *
 * The body's face is painted on and never moves. `tools/face_sheet.py` cuts a drawn sheet of
 * expressions to one window on the head (public/assets/hero/face/<body>.jpg and .json); here the
 * body's material blends that window in, inside a soft-edged oval, over the eyes, brows, nose and
 * mouth. The eyes and brows come from one face and the mouth from another, so "calm eyes, open
 * mouth" (out of breath) needs no drawing of its own. A change of face fades over a few
 * hundredths of a second, as a drawn face would be swapped.
 *
 * The window is placed by the body's bind pose (the position before skinning), so the face
 * moves with the head exactly; only what the Head bone mostly carries, and what faces forward,
 * takes it, so the neck, collar and ears keep their own paint.
 *
 * See docs/face.md.
 */

export interface FaceLayout {
  body: string;
  window: { x0: number; x1: number; y0: number; y1: number };
  cols: number;
  rows: number;
  cells: Record<string, number>;
  mask: { cx: number; cy: number; rx: number; ry: number; feather: number };
  split: number;
  split_band: number;
  /** The cell that is not a face: white where a face shows, black over the brows where the hair is. */
  keep?: number;
}

export type EyesName = 'calm' | 'frown' | 'blink' | 'sleepy' | 'glance' | 'glance_other' | 'glance_slight' | 'effort' | 'breath' | 'pain' | 'happy' | 'surprised' | 'chew';
export type MouthName = EyesName;

/** The faces that move the eyes the way the hero's own right is: drawn looking to the picture's right, which is his left. */
const GLANCE_TO_HIS_LEFT: EyesName = 'glance';
const GLANCE_TO_HIS_RIGHT: EyesName = 'glance_other';

interface FaceKit {
  layout: FaceLayout;
  texture: THREE.Texture;
}

const kits = new Map<string, Promise<FaceKit | null>>();

/** The face made for a body, or null if none has been made (the body keeps its painted face). */
export function faceKitFor(body: string): Promise<FaceKit | null> {
  let kit = kits.get(body);
  if (!kit) {
    kit = (async () => {
      try {
        const base = `${import.meta.env.BASE_URL}assets/hero/face/${body}`;
        const res = await fetch(`${base}.json`);
        if (!res.ok || (res.headers.get('content-type') ?? '').includes('text/html')) return null;
        const layout = (await res.json()) as FaceLayout;
        const texture = await new THREE.TextureLoader().loadAsync(`${base}.jpg`);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        return { layout, texture };
      } catch (err) {
        console.warn(`No face for ${body}; the painted one stays`, err);
        return null;
      }
    })();
    kits.set(body, kit);
  }
  return kit;
}

/** The uniforms one body's material shares with its face. */
interface FaceUniforms {
  uFaceMap: { value: THREE.Texture | null };
  uFaceWin: { value: THREE.Vector4 };
  uFaceHead: { value: number };
  uFaceCell: { value: THREE.Vector2 };
  uFaceMask: { value: THREE.Vector4 };
  uFaceMix: { value: THREE.Vector4 };
  /** Atlas corners of the eyes now and before (xy, zw). */
  uFaceEyes: { value: THREE.Vector4 };
  /** Atlas corners of the mouth now and before. */
  uFaceMouth: { value: THREE.Vector4 };
  /** How far the eyes and the mouth have faded from before to now. */
  uFaceFade: { value: THREE.Vector2 };
  /** Atlas corner of the cut over the brows (x < 0: none). */
  uFaceKeep: { value: THREE.Vector2 };
}

/**
 * Give a body's material the face. The material keeps everything it did (light, rim, wetness);
 * the face only changes the colour it starts from. Returns the face to drive, or null.
 */
export function fitFace(mesh: THREE.SkinnedMesh, kit: FaceKit): HeroFace | null {
  const mat = mesh.material as THREE.MeshToonMaterial;
  if (Array.isArray(mat) || !mat.isMaterial) return null;
  const head = mesh.skeleton.bones.findIndex((b) => /Head$/.test(b.name) && !/Top/.test(b.name));
  if (head < 0) return null;
  const { layout } = kit;
  const w = layout.window;
  const size = w.x1 - w.x0;
  const existing = mat.userData.face as FaceUniforms | undefined;
  const u: FaceUniforms = existing ?? {
    uFaceMap: { value: kit.texture },
    uFaceWin: { value: new THREE.Vector4(w.x0, w.y1, 1 / size, 1) },
    uFaceHead: { value: head },
    uFaceCell: { value: new THREE.Vector2(1 / layout.cols, 1 / layout.rows) },
    uFaceMask: { value: new THREE.Vector4(layout.mask.cx, layout.mask.cy, layout.mask.rx, layout.mask.ry) },
    uFaceMix: { value: new THREE.Vector4(layout.mask.feather, layout.split, layout.split_band, 1) },
    uFaceEyes: { value: new THREE.Vector4() },
    uFaceMouth: { value: new THREE.Vector4() },
    uFaceFade: { value: new THREE.Vector2(1, 1) },
    uFaceKeep: {
      value: layout.keep === undefined ? new THREE.Vector2(-1, -1) : new THREE.Vector2((layout.keep % layout.cols) / layout.cols, Math.floor(layout.keep / layout.cols) / layout.rows),
    },
  };
  if (!existing) {
    mat.userData.face = u;
    const inner = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
      inner.call(mat, shader, renderer);
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec4 uFaceWin;
          uniform float uFaceHead;
          varying vec2 vFaceUv;
          varying float vFaceOn;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          // Where on the face window this point is, in the bind pose: the face moves with the head.
          vFaceUv = vec2((position.x - uFaceWin.x) * uFaceWin.z, (uFaceWin.y - position.y) * uFaceWin.z);
          #ifdef USE_SKINNING
          float faceHead = dot(skinWeight, vec4(equal(skinIndex, vec4(uFaceHead))));
          #else
          float faceHead = 1.0;
          #endif
          // Only what the head carries and what faces forward: not the neck, collar, ears or the back of the head.
          vFaceOn = smoothstep(0.35, 0.75, faceHead) * smoothstep(0.1, 0.4, normal.z) * uFaceWin.w;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uFaceMap;
          uniform vec2 uFaceCell;
          uniform vec4 uFaceMask;
          uniform vec4 uFaceMix;
          uniform vec4 uFaceEyes;
          uniform vec4 uFaceMouth;
          uniform vec2 uFaceFade;
          uniform vec2 uFaceKeep;
          varying vec2 vFaceUv;
          varying float vFaceOn;
          vec3 faceCell(vec2 corner, vec2 uv) {
            vec2 at = corner + clamp(uv, 0.002, 0.998) * uFaceCell;
            return texture2D(uFaceMap, vec2(at.x, 1.0 - at.y)).rgb;
          }`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          {
            vec2 fuv = vFaceUv;
            float fe = length((fuv - uFaceMask.xy) / uFaceMask.zw);
            float fa = clamp((1.0 - fe) / uFaceMix.x, 0.0, 1.0) * vFaceOn;
            if (uFaceKeep.x >= 0.0) fa *= faceCell(uFaceKeep, fuv).r;
            // (Sampled whatever the mask, so the texture's mip level is the same either side of its edge.)
            vec3 eyes = mix(faceCell(uFaceEyes.zw, fuv), faceCell(uFaceEyes.xy, fuv), uFaceFade.x);
            vec3 mouth = mix(faceCell(uFaceMouth.zw, fuv), faceCell(uFaceMouth.xy, fuv), uFaceFade.y);
            vec3 face = mix(eyes, mouth, smoothstep(uFaceMix.y - uFaceMix.z, uFaceMix.y + uFaceMix.z, fuv.y));
            diffuseColor.rgb = mix(diffuseColor.rgb, face * diffuse, fa);
          }`
        );
    };
    mat.needsUpdate = true;
  }
  return new HeroFace(layout, u);
}

/** What the hero is doing, as far as his face cares. */
export interface FaceInput {
  dt: number;
  /** Ground speed, metres a second. */
  speed: number;
  /** 0..1: straining (a swing of the axe, a heavy lift, an attack). */
  effort: number;
  /** Struck now, or lying hurt. */
  hurt: boolean;
  /** 0..1: how out of breath. */
  breath: number;
  /** Chewing what he has just eaten. */
  chewing: boolean;
  /** Drinking, the water at his mouth. */
  drinking: boolean;
  /** Ready to fight. */
  combat: boolean;
  /** Where the eyes are drawn to, as a turn from where the head points, radians (+ toward his left). */
  lookSide: number;
  /** Standing about with nothing to do: the eyes wander now and then. */
  idle: boolean;
}

/**
 * Drives one face. Blinks come every two to six seconds, now and then twice; the eyes go to where
 * he looks before the head has turned there; a mood shows on the eyes and the mouth apart.
 */
export class HeroFace {
  /** Pinned faces, for the lab and scripts: while set, play does not change them. */
  pinned: { eyes: EyesName | null; mouth: MouthName | null } = { eyes: null, mouth: null };
  /** The faces now shown. */
  eyes: EyesName = 'calm';
  mouth: MouthName = 'calm';
  /** Stop blinking (for pictures that compare one face with another). */
  blinking = true;

  private nextBlink = 1.5;
  private blinkLeft = 0;
  private chewClock = 0;
  private struck = 0;
  private wasHurt = false;
  private happy = 0;
  private wasChewing = false;
  private glanceHold = 0;
  private glanceSide: EyesName | null = null;
  private fade = { eyes: 1, mouth: 1 };
  private nextWander = 4;
  private puff = 0;
  private panting = false;
  private heldAside = 0;
  private wander = 0;
  private wanderSide: EyesName = 'glance';

  constructor(
    readonly layout: FaceLayout,
    private u: FaceUniforms
  ) {
    this.show('calm', 'calm', true);
  }

  /** Names of every face drawn. */
  get faces(): string[] {
    return Object.keys(this.layout.cells);
  }

  /** Turn the face off (the body's painted face shows) or on. */
  set enabled(on: boolean) {
    this.u.uFaceWin.value.w = on ? 1 : 0;
  }
  get enabled(): boolean {
    return this.u.uFaceWin.value.w > 0;
  }

  update(input: FaceInput): void {
    const dt = Math.min(input.dt, 0.1);
    // ----- Blinks -----
    this.nextBlink -= dt;
    if (this.nextBlink <= 0 && this.blinking) {
      this.blinkLeft = 0.13;
      this.nextBlink = Math.random() < 0.18 ? 0.32 : 2 + Math.random() * 4;
    }
    this.blinkLeft = Math.max(0, this.blinkLeft - dt);

    // ----- Moments that stay a while -----
    if (input.hurt && !this.wasHurt) this.struck = 0.9;
    this.wasHurt = input.hurt;
    this.struck = Math.max(0, this.struck - dt);
    if (this.wasChewing && !input.chewing) this.happy = 1.6;
    this.wasChewing = input.chewing;
    this.happy = Math.max(0, this.happy - dt);
    if (input.chewing) this.chewClock += dt;
    // Running winds him: two seconds of it and he breathes through his mouth, until a few seconds after he stops.
    this.puff = input.speed > 3.5 ? Math.min(1, this.puff + dt / 4) : Math.max(0, this.puff - dt / 10);
    this.panting = this.puff > 0.5 || (this.panting && this.puff > 0.15);

    // ----- Where the eyes go -----
    // A look well to one side shows in the eyes first; they come back as the head catches up.
    // Standing about, now and then a look to one side and back, for a second or so.
    if (input.idle) {
      this.nextWander -= dt;
      if (this.nextWander <= 0) {
        this.wander = 0.5 + Math.random() * 0.6;
        this.wanderSide = Math.random() < 0.5 ? GLANCE_TO_HIS_LEFT : GLANCE_TO_HIS_RIGHT;
        this.nextWander = 5 + Math.random() * 6;
      }
    } else this.wander = 0;
    this.wander = Math.max(0, this.wander - dt);
    // Eyes held at their corner tire: past a second and a half they come back, until the look changes.
    const side = input.lookSide;
    const far = Math.abs(side) > 0.45;
    this.heldAside = far ? this.heldAside + dt : 0;
    const lead = far && this.heldAside < 1.5;
    const want = lead && side > 0 ? GLANCE_TO_HIS_LEFT : lead ? GLANCE_TO_HIS_RIGHT : this.wander > 0 ? this.wanderSide : null;
    if (want) {
      this.glanceSide = want;
      // A look that leads the head stays a moment after; a glance while standing about is its own length.
      this.glanceHold = this.wander > 0 ? 0 : 0.35;
    } else {
      this.glanceHold = Math.max(0, this.glanceHold - dt);
      if (this.glanceHold === 0) this.glanceSide = null;
    }

    // ----- The face for now -----
    let eyes: EyesName = input.combat ? 'frown' : 'calm';
    let mouth: MouthName = input.combat ? 'frown' : 'calm';
    if (this.glanceSide && !input.combat) eyes = this.glanceSide;
    if (input.breath > 0.35 || this.panting) mouth = 'breath';
    if (this.happy > 0) {
      eyes = 'happy';
      mouth = 'happy';
    }
    if (input.chewing) {
      eyes = 'calm';
      // The jaw goes about twice a second: open-shut, with the cheek full between.
      mouth = Math.sin(this.chewClock * Math.PI * 2 * 1.8) > -0.2 ? 'chew' : 'calm';
    }
    if (input.drinking) eyes = 'blink';
    if (input.effort > 0.5) {
      eyes = 'effort';
      mouth = 'effort';
    }
    if (input.hurt || this.struck > 0) {
      eyes = this.struck > 0.75 ? 'surprised' : 'pain';
      mouth = this.struck > 0.75 ? 'surprised' : 'pain';
    }
    // A blink shuts the eyes that are open; eyes already shut or screwed up stay as they are.
    if (this.blinkLeft > 0 && (eyes === 'calm' || eyes === 'frown' || eyes === 'glance' || eyes === 'glance_other' || eyes === 'glance_slight' || eyes === 'surprised')) eyes = 'blink';

    this.show(this.pinned.eyes ?? eyes, this.pinned.mouth ?? mouth);
    // A blink is a swap; other changes fade over 0.08 s.
    const quick = this.eyes === 'blink' || this.prevEyes === 'blink' ? 1 / 0.03 : 1 / 0.08;
    this.fade.eyes = Math.min(1, this.fade.eyes + dt * quick);
    this.fade.mouth = Math.min(1, this.fade.mouth + dt / 0.08);
    this.u.uFaceFade.value.set(this.fade.eyes, this.fade.mouth);
  }

  private prevEyes: EyesName = 'calm';

  /** Show these faces now (the lab's buttons use this through `pinned`). */
  show(eyes: EyesName, mouth: MouthName, at = false): void {
    if (eyes !== this.eyes || at) {
      const before = this.corner(this.eyes);
      const now = this.corner(eyes);
      this.u.uFaceEyes.value.set(now.x, now.y, at ? now.x : before.x, at ? now.y : before.y);
      this.prevEyes = this.eyes;
      this.eyes = eyes;
      this.fade.eyes = at ? 1 : 0;
    }
    if (mouth !== this.mouth || at) {
      const before = this.corner(this.mouth);
      const now = this.corner(mouth);
      this.u.uFaceMouth.value.set(now.x, now.y, at ? now.x : before.x, at ? now.y : before.y);
      this.mouth = mouth;
      this.fade.mouth = at ? 1 : 0;
    }
  }

  private corner(name: string): THREE.Vector2 {
    const k = this.layout.cells[name] ?? this.layout.cells.calm;
    return new THREE.Vector2((k % this.layout.cols) / this.layout.cols, Math.floor(k / this.layout.cols) / this.layout.rows);
  }
}
