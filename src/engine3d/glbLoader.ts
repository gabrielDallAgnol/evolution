import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { attachInkOutline, createToonMaterial } from './toonMaterial';
import type { AnimState } from '../engine/types';

/**
 * Clip names written by the Blender pipeline (tools/blender: assemble_master.py for the
 * Mixamo route, cutout/build_cutout_rig.py for the 2D cut-out route). Keep in sync with
 * tools/blender/_common.py CLIPS.
 */
export const PIPELINE_CLIPS = ['idle', 'walk', 'run', 'attack1', 'attack2', 'attack3', 'block', 'roll', 'jump', 'hit'] as const;

/** Equipment sockets (bone-parented empties) written by the same pipeline. */
export const PIPELINE_SOCKETS = ['socket_right_hand', 'socket_left_forearm', 'socket_back_cape', 'socket_head'] as const;

/** Engine state (+ combo step for attacks) -> pipeline clip name. */
export function clipNameForState(state: AnimState, comboStep: number): string {
  switch (state) {
    case 'attack':
      return `attack${(comboStep % 3) + 1}`;
    case 'dodge':
      return 'roll';
    default:
      return state;
  }
}

export interface ImportedGlbCharacter {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
  activeAction: THREE.AnimationAction | null;
  /** True when the GLB carries the pipeline's named clips, so it can follow the controller. */
  hasPipelineClips: boolean;
  /** Socket empties found in the GLB, by name (see PIPELINE_SOCKETS). */
  sockets: Partial<Record<(typeof PIPELINE_SOCKETS)[number], THREE.Object3D>>;
  /** Manually play a clip from the clip chips; the controller takes over again on its next state change. */
  playClip: (index: number) => void;
  /**
   * Follow the engine controller: pick the clip for its state/combo step and pose it at the
   * controller's normalised time (0..1), so combos, hitstop, scrubbing and stepped-FPS mode stay in sync.
   */
  syncToController: (state: AnimState, comboStep: number, time01: number, dt: number) => void;
  dispose: () => void;
}

/** Decode raw image bytes directly without URL.createObjectURL (which sandboxed webviews can block). */
async function decodeImageBytes(bytes: Uint8Array, mimeType: string): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      return await createImageBitmap(new Blob([ab], { type: mimeType }), { imageOrientation: 'none' });
    } catch {
      // fall through to data-URL HTMLImageElement
    }
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  const dataUrl = `data:${mimeType};base64,${btoa(binary)}`;
  return await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = dataUrl;
  });
}

/**
 * One decoded picture for each different picture, whichever files it came in. The trees, logs, benches and ivy each
 * carry their own copy of the same bark and leaves; decoded apart, each copy was sent to the graphics chip again
 * (ten oaks and pines, twelve leaves: about 50 MB of 161, `scripts/runs/texture-memory.js`, 20 December 2026).
 * Textures that share a source and are set up alike share one texture on the chip.
 */
const sources = new Map<string, Promise<THREE.Source<ImageBitmap | HTMLImageElement>>>();
/** Two plain hashes of every byte, and the length: not `crypto.subtle`, which a phone on Wi-Fi (http) does not have. */
function fingerprint(bytes: Uint8Array): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < bytes.length; i++) {
    a = Math.imul(a ^ bytes[i], 0x01000193);
    b = (Math.imul(b, 31) + bytes[i]) | 0;
  }
  return `${bytes.length}:${a >>> 0}:${b >>> 0}`;
}
function sharedSource(bytes: Uint8Array, mime: string): Promise<THREE.Source<ImageBitmap | HTMLImageElement>> {
  const key = `${fingerprint(bytes)}:${mime}`;
  let got = sources.get(key);
  if (!got) {
    got = decodeImageBytes(bytes, mime).then((image) => new THREE.Source(image));
    sources.set(key, got);
    got.catch(() => sources.delete(key));
  }
  return got;
}

/**
 * Pictures kept as KTX2 (made by `npm run assets`, scripts/assets.mjs) stay compressed on the graphics chip: a quarter
 * to an eighth of the memory of a PNG or JPEG decoded there. One reader for the page, told once where three's
 * transcoder is; which formats the chip takes is asked of a context of its own, so that no caller has to hand a
 * renderer in (the labs and the creation screen each have theirs; the chip is the same).
 */
let basisPath = 'assets/_packed/basis/';
export function setBasisPath(url: string): void {
  basisPath = url;
}
let ktx2: KTX2Loader | null = null;
function ktx2Loader(): KTX2Loader {
  if (ktx2) return ktx2;
  const gl = document.createElement('canvas').getContext('webgl2');
  const extensions = { has: (name: string) => !!gl?.getExtension(name), get: (name: string) => gl?.getExtension(name) };
  ktx2 = new KTX2Loader().setTranscoderPath(basisPath).detectSupport({ extensions } as unknown as THREE.WebGLRenderer);
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return ktx2;
}
const packedTextures = new Map<string, Promise<THREE.CompressedTexture>>();
/**
 * A KTX2 file's bytes as a texture. The same bytes asked for again give a texture sharing the first one's picture, so
 * it is on the chip once (as `sharedSource` does for PNG and JPEG).
 */
export async function parseKtx2(bytes: Uint8Array): Promise<THREE.CompressedTexture> {
  const key = fingerprint(bytes);
  let got = packedTextures.get(key);
  if (!got) {
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    got = new Promise<THREE.CompressedTexture>((resolve, reject) => void ktx2Loader().parse(buffer, resolve, reject));
    packedTextures.set(key, got);
    got.catch(() => packedTextures.delete(key));
  }
  const tex = (await got).clone();
  tex.needsUpdate = true;
  return tex;
}

/**
 * A GLTFLoader that decodes embedded textures itself, straight from the file's bytes.
 * (The stock loader goes through fetch('blob:...'), which sandboxed and proxied previews can stall on.)
 */
export function createGlbLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  // Decode embedded bufferView images directly so sandboxed/proxied previews never stall on fetch('blob:...').
  // A packed model's pictures (KHR_texture_basisu). Under the extension's own name, so that it stands in for three's
  // reader of it, which wants a renderer and goes through fetch('blob:...').
  loader.register((parser) => ({
    name: 'KHR_texture_basisu',
    loadTexture(textureIndex: number) {
      const json = parser.json;
      const texDef = json.textures?.[textureIndex];
      const packed = texDef?.extensions?.KHR_texture_basisu;
      const srcDef = packed ? json.images?.[packed.source] : undefined;
      if (!srcDef || srcDef.bufferView === undefined) return null;
      return parser.getDependency('bufferView', srcDef.bufferView).then(async (bv: ArrayBuffer) => {
        const tex = await parseKtx2(new Uint8Array(bv));
        tex.name = texDef.name || srcDef.name || `tex_${textureIndex}`;
        const sampler = texDef.sampler !== undefined ? json.samplers?.[texDef.sampler] : undefined;
        tex.wrapS = sampler?.wrapS || THREE.RepeatWrapping;
        tex.wrapT = sampler?.wrapT || THREE.RepeatWrapping;
        return tex;
      });
    },
  }));
  loader.register((parser) => ({
    name: 'direct_bufferview_texture',
    loadTexture(textureIndex: number) {
      const json = parser.json;
      const texDef = json.textures?.[textureIndex];
      const srcDef = texDef?.source !== undefined ? json.images?.[texDef.source] : undefined;
      if (!srcDef || srcDef.bufferView === undefined) return null;
      return parser.getDependency('bufferView', srcDef.bufferView).then(async (bv: ArrayBuffer) => {
        const mime = srcDef.mimeType || 'image/png';
        const tex = new THREE.Texture();
        tex.source = await sharedSource(new Uint8Array(bv), mime);
        tex.flipY = false;
        tex.name = texDef.name || srcDef.name || `tex_${textureIndex}`;
        const sampler = texDef.sampler !== undefined ? json.samplers?.[texDef.sampler] : undefined;
        if (sampler?.wrapS) tex.wrapS = sampler.wrapS;
        else tex.wrapS = THREE.RepeatWrapping;
        if (sampler?.wrapT) tex.wrapT = sampler.wrapT;
        else tex.wrapT = THREE.RepeatWrapping;
        tex.needsUpdate = true;
        return tex;
      });
    },
  }));
  return loader;
}

/**
 * Load any external .glb / .gltf (from free Hunyuan3D 2.0, Meshy, Tripo3D, Blender, or Mixamo),
 * auto-scale to 1.65m grounded at y=0, and automatically apply our Hand-Painted Cel-Shader + Ink Outlines!
 */
export async function loadAndToonifyGlb(file: File): Promise<ImportedGlbCharacter> {
  const buffer = await file.arrayBuffer();
  const loader = createGlbLoader();

  const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
    (resolve, reject) => {
      loader.parse(buffer, '', (parsed) => resolve(parsed), (err) => reject(err));
    }
  );

  const root = new THREE.Group();
  root.name = `Imported_${file.name}`;
  const model = gltf.scene;
  root.add(model);

  // Normalize height to ~1.65m and ground feet cleanly at y = 0
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const targetHeight = 1.65;
  const maxDim = Math.max(size.y, 0.001);
  const scale = targetHeight / maxDim;
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

  // Convert standard PBR materials -> Cel-Shaded Toon + Bone-Skinned Ink Outlines!
  const meshes: Array<THREE.Mesh | THREE.SkinnedMesh> = [];
  model.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      meshes.push(obj as THREE.Mesh | THREE.SkinnedMesh);
    }
  });

  // Crisp illustrated ink outline (~9.5 mm) so fingers, neck, and hair tips stay clean without heavy blobs.
  const outlineThickness = 0.0095 / Math.max(scale, 0.05);
  for (const m of meshes) {
    m.castShadow = true;
    m.receiveShadow = true;
    const orig = m.material as THREE.MeshStandardMaterial;
    // Unlit materials (KHR_materials_unlit, e.g. the painted cut-out rig) keep their exact pixels:
    // toon ramps and inverted-hull outlines would turn their alpha-masked quads into dark cards.
    if ((orig as unknown as THREE.MeshBasicMaterial)?.isMeshBasicMaterial) {
      m.castShadow = false;
      continue;
    }
    if (orig && !Array.isArray(orig)) {
      const toon = createToonMaterial({
        color: orig.color ? orig.color.clone() : 0xffffff,
        map: orig.map ?? undefined,
        transparent: orig.transparent,
        alphaTest: orig.alphaTest,
        side: orig.side,
        rimColor: 0xffe9c8,
        rimStrength: 0.16,
      });
      m.material = toon;
    }
    // 4.5 cm depth push: interior overhangs (hair fringe over the eyes, chin over neck) stop drawing ink bands,
    // while the outer silhouette against the floor and background keeps its full crisp outline.
    attachInkOutline(m, outlineThickness, 0x1b1412, 0.045);
  }

  const mixer = new THREE.AnimationMixer(model);
  const clips = gltf.animations ?? [];
  let activeAction: THREE.AnimationAction | null = null;

  const byName = new Map(clips.map((c) => [c.name, c]));
  const hasPipelineClips = PIPELINE_CLIPS.every((n) => byName.has(n));

  const sockets: ImportedGlbCharacter['sockets'] = {};
  for (const name of PIPELINE_SOCKETS) {
    const obj = model.getObjectByName(name);
    if (obj) sockets[name] = obj;
  }

  const fadeTo = (next: THREE.AnimationAction, seconds: number) => {
    if (activeAction === next) return;
    next.reset().play();
    if (activeAction) activeAction.crossFadeTo(next, seconds, false);
    activeAction = next;
  };

  let manual = false;
  let lastState: string | null = null;

  const playClip = (index: number) => {
    if (!clips.length) return;
    manual = true;
    const action = mixer.clipAction(clips[index % clips.length]);
    action.paused = false;
    fadeTo(action, 0.2);
  };

  const syncToController = (state: AnimState, comboStep: number, time01: number, dt: number) => {
    const name = clipNameForState(state, comboStep);
    if (manual) {
      if (lastState !== null && name !== lastState) manual = false;
      lastState = name;
      if (manual) {
        mixer.update(dt);
        return;
      }
    }
    lastState = name;
    const clip = byName.get(name) ?? byName.get('idle');
    if (!clip) return;
    const action = mixer.clipAction(clip);
    // Non-looping clips (combo hits, roll, jump, hit) cut in fast like Dead Cells; loops blend.
    fadeTo(action, name.startsWith('attack') || name === 'hit' ? 0.06 : 0.14);
    mixer.update(dt); // advances cross-fade weights
    action.time = THREE.MathUtils.clamp(time01, 0, 0.9999) * clip.duration;
    mixer.update(0); // apply the controller-driven pose
  };

  if (clips.length > 0) {
    if (hasPipelineClips) {
      fadeTo(mixer.clipAction(byName.get('idle')!), 0);
    } else {
      playClip(0);
      manual = false;
    }
  }

  const dispose = () => {
    mixer.stopAllAction();
    model.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((mt) => mt.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
  };

  return {
    root,
    mixer,
    clips,
    get activeAction() {
      return activeAction;
    },
    hasPipelineClips,
    sockets,
    playClip,
    syncToController,
    dispose,
  };
}

/** Update the Fresnel rim tint and strength across all toon materials inside a loaded GLB. */
export function setGlbRimLight(root: THREE.Object3D, color: THREE.ColorRepresentation, strength: number): void {
  root.traverse((obj) => {
    const mat = (obj as THREE.Mesh).material as THREE.Material | undefined;
    const u = mat?.userData?.rimUniforms as { uRimColor: { value: THREE.Color }; uRimStrength: { value: number } } | undefined;
    if (u) {
      u.uRimColor.value.set(color);
      u.uRimStrength.value = strength;
    }
  });
}

/** A soft light of their own for everything toon-shaded under `root`, so a character still reads in deep shade. */
export function setFillLight(root: THREE.Object3D, strength: number): void {
  root.traverse((obj) => {
    const mat = (obj as THREE.Mesh).material as THREE.Material | undefined;
    const fill = (mat?.userData?.rimUniforms as { uFill?: { value: number } } | undefined)?.uFill;
    if (fill) fill.value = strength;
  });
}
