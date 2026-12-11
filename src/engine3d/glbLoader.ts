import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { attachInkOutline, createToonMaterial } from './toonMaterial';

export interface ImportedGlbCharacter {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
  activeAction: THREE.AnimationAction | null;
  playClip: (index: number) => void;
  dispose: () => void;
}

/**
 * Load any external .glb / .gltf (from free Hunyuan3D 2.0, Meshy, Tripo3D, Blender, or Mixamo),
 * auto-scale to 1.65m grounded at y=0, and automatically apply our Hand-Painted Cel-Shader + Ink Outlines!
 */
export async function loadAndToonifyGlb(file: File): Promise<ImportedGlbCharacter> {
  const buffer = await file.arrayBuffer();
  const loader = new GLTFLoader();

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

  const outlineThickness = 0.018 / Math.max(scale, 0.05);
  for (const m of meshes) {
    m.castShadow = true;
    m.receiveShadow = true;
    const orig = m.material as THREE.MeshStandardMaterial;
    if (orig && !Array.isArray(orig)) {
      const toon = createToonMaterial({
        color: orig.color ? orig.color.clone() : 0xffffff,
        map: orig.map ?? undefined,
        transparent: orig.transparent,
        alphaTest: orig.alphaTest,
        side: orig.side,
        rimColor: 0x62e3c8,
        rimStrength: 0.25,
      });
      m.material = toon;
    }
    attachInkOutline(m, outlineThickness);
  }

  const mixer = new THREE.AnimationMixer(model);
  const clips = gltf.animations ?? [];
  let activeAction: THREE.AnimationAction | null = null;

  const playClip = (index: number) => {
    if (!clips.length) return;
    const clip = clips[index % clips.length];
    const next = mixer.clipAction(clip);
    if (activeAction && activeAction !== next) {
      next.reset().play();
      activeAction.crossFadeTo(next, 0.2, false);
    } else {
      next.reset().play();
    }
    activeAction = next;
  };

  if (clips.length > 0) {
    playClip(0);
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
    playClip,
    dispose,
  };
}
