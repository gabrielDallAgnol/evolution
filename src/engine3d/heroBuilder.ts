import * as THREE from 'three';
import type { EquipmentConfig } from '../engine/types';
import { VerletClothCape } from './clothSim';
import { attachInkOutline, createToonMaterial, getHeroTextures } from './toonMaterial';

export interface HeroBones {
  root: THREE.Bone;
  pelvis: THREE.Bone;
  spine: THREE.Bone;
  chest: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;

  leftUpperArm: THREE.Bone;
  leftForearm: THREE.Bone;
  leftHand: THREE.Bone;

  rightUpperArm: THREE.Bone;
  rightForearm: THREE.Bone;
  rightHand: THREE.Bone;

  leftThigh: THREE.Bone;
  leftShin: THREE.Bone;
  leftFoot: THREE.Bone;

  rightThigh: THREE.Bone;
  rightShin: THREE.Bone;
  rightFoot: THREE.Bone;
}

export interface HeroRig3D {
  group: THREE.Group;
  bones: HeroBones;
  skeleton: THREE.Skeleton;
  clothCape: VerletClothCape;
  bellPivot: THREE.Group;
  weaponTipMarker: THREE.Object3D;
  weaponBaseMarker: THREE.Object3D;
  /** Holds every weapon mesh and the slash markers; re-parented onto an imported GLB's hand socket. */
  weaponSocket: THREE.Group;
  weaponMeshes: {
    dagger: THREE.Group;
    sword: THREE.Group;
    staff: THREE.Group;
  };
  shieldMesh: THREE.Group;
  vestMesh: THREE.SkinnedMesh;
  cloakCollar: THREE.Group;
  hoodGroup: THREE.Group;
  hairOuterGroup: THREE.Group;
  skeletonHelper: THREE.SkeletonHelper;
  applyEquipment: (eq: EquipmentConfig) => void;
}

/**
 * Create a continuous, smoothly weighted 2-bone SkinnedMesh tube (shoulder->elbow->wrist or hip->knee->ankle).
 * Guarantees ZERO Pinocchio joint seams — ink outlines and fabric bend organically around every bend!
 */
function createContinuousSkinnedTube(params: {
  name: string;
  skeleton: THREE.Skeleton;
  boneAIndex: number;
  boneBIndex: number;
  startPos: THREE.Vector3;
  midPos: THREE.Vector3;
  endPos: THREE.Vector3;
  radii: number[]; // radial profile along length (e.g. 9 rings)
  radialSegs?: number;
  material: THREE.Material;
  outlineThickness?: number;
  vStart?: number;
  vEnd?: number;
}): THREE.SkinnedMesh {
  const {
    name,
    skeleton,
    boneAIndex,
    boneBIndex,
    startPos,
    midPos,
    endPos,
    radii,
    radialSegs = 14,
    material,
    outlineThickness = 0.017,
  } = params;

  const rings = radii.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const totalLenA = startPos.distanceTo(midPos);
  const totalLenB = midPos.distanceTo(endPos);
  const totalLen = totalLenA + totalLenB;
  const midFrac = totalLenA / Math.max(totalLen, 0.001);

  const dir = new THREE.Vector3().subVectors(endPos, startPos).normalize();
  const refUp = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3().crossVectors(dir, refUp).normalize();
  const bitangent = new THREE.Vector3().crossVectors(dir, tangent).normalize();

  for (let r = 0; r < rings; r++) {
    const t = r / (rings - 1);
    let center: THREE.Vector3;
    if (t <= midFrac) {
      center = new THREE.Vector3().lerpVectors(startPos, midPos, t / Math.max(midFrac, 0.001));
    } else {
      center = new THREE.Vector3().lerpVectors(
        midPos,
        endPos,
        (t - midFrac) / Math.max(1 - midFrac, 0.001)
      );
    }

    // Smooth S-curve weight blending across the knee/elbow joint (widest blend around midFrac)
    const blendHalf = 0.16;
    const rawW = THREE.MathUtils.clamp((t - (midFrac - blendHalf)) / (blendHalf * 2), 0, 1);
    const wB = rawW * rawW * (3 - 2 * rawW);
    const wA = 1 - wB;

    const rad = radii[r];
    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const angle = u * Math.PI * 2;
      const cx = Math.cos(angle) * rad;
      const cz = Math.sin(angle) * rad;

      const vx = center.x + tangent.x * cx + bitangent.x * cz;
      const vy = center.y + tangent.y * cx + bitangent.y * cz;
      const vz = center.z + tangent.z * cx + bitangent.z * cz;

      positions.push(vx, vy, vz);
      uvs.push(u, THREE.MathUtils.lerp(params.vStart ?? 0, params.vEnd ?? 1, t));
      skinIndices.push(boneAIndex, boneBIndex, 0, 0);
      skinWeights.push(wA, wB, 0, 0);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < rings - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      // Outward-facing counter-clockwise winding!
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const sm = new THREE.SkinnedMesh(geo, material);
  sm.name = name;
  sm.castShadow = true;
  sm.receiveShadow = true;
  sm.bind(skeleton);
  attachInkOutline(sm, outlineThickness);
  return sm;
}

/**
 * Create a continuous 3-bone skinned lathe torso/tunic/vest mesh (pelvis -> spine -> chest).
 */
function createSkinnedTorsoMesh(params: {
  name: string;
  skeleton: THREE.Skeleton;
  pelvisIdx: number;
  spineIdx: number;
  chestIdx: number;
  profile: Array<{ y: number; rx: number; rz: number }>;
  material: THREE.Material;
  outlineThickness?: number;
}): THREE.SkinnedMesh {
  const { name, skeleton, pelvisIdx, spineIdx, chestIdx, profile, material, outlineThickness = 0.02 } =
    params;
  const radialSegs = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const yMin = profile[0].y;
  const yMax = profile[profile.length - 1].y;
  const ySpan = Math.max(0.001, yMax - yMin);

  for (let r = 0; r < profile.length; r++) {
    const { y, rx, rz } = profile[r];
    const t = (y - yMin) / ySpan;

    // Smooth tri-bone weights across pelvis (0.0) -> spine (0.5) -> chest (1.0)
    let wPelvis = 0;
    let wSpine = 0;
    let wChest = 0;
    if (t < 0.5) {
      const u = t / 0.5;
      const s = u * u * (3 - 2 * u);
      wPelvis = 1 - s;
      wSpine = s;
    } else {
      const u = (t - 0.5) / 0.5;
      const s = u * u * (3 - 2 * u);
      wSpine = 1 - s;
      wChest = s;
    }

    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const angle = u * Math.PI * 2;
      const x = Math.sin(angle) * rx;
      const z = Math.cos(angle) * rz;
      positions.push(x, y, z);
      uvs.push(u, t);
      skinIndices.push(pelvisIdx, spineIdx, chestIdx, 0);
      skinWeights.push(wPelvis, wSpine, wChest, 0);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < profile.length - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const sm = new THREE.SkinnedMesh(geo, material);
  sm.name = name;
  sm.castShadow = true;
  sm.receiveShadow = true;
  sm.bind(skeleton);
  attachInkOutline(sm, outlineThickness);
  return sm;
}

/**
 * Build the complete 2.5D Cel-Shaded Skinned 3D Hero with modular gear & live cloth cape.
 * Character height ≈ 1.62m, facing +Z in bind pose, feet planted at y = 0.
 */
export function buildHeroRig3D(): HeroRig3D {
  const tex = getHeroTextures();
  const group = new THREE.Group();
  group.name = 'Hero3D';

  // ===== 1. SKELETON HIERARCHY =====
  const root = new THREE.Bone();
  root.name = 'root';

  const pelvis = new THREE.Bone();
  pelvis.name = 'pelvis';
  pelvis.position.set(0, 0.72, 0);
  root.add(pelvis);

  const spine = new THREE.Bone();
  spine.name = 'spine';
  spine.position.set(0, 0.16, 0);
  pelvis.add(spine);

  const chest = new THREE.Bone();
  chest.name = 'chest';
  chest.position.set(0, 0.22, 0);
  spine.add(chest);

  const neck = new THREE.Bone();
  neck.name = 'neck';
  neck.position.set(0, 0.14, 0);
  chest.add(neck);

  const head = new THREE.Bone();
  head.name = 'head';
  head.position.set(0, 0.08, 0.01);
  neck.add(head);

  // Arms (bind pose slightly angled down-outward so elbows skin super cleanly!)
  const leftUpperArm = new THREE.Bone();
  leftUpperArm.name = 'leftUpperArm';
  leftUpperArm.position.set(0.24, 0.07, 0);
  chest.add(leftUpperArm);

  const leftForearm = new THREE.Bone();
  leftForearm.name = 'leftForearm';
  leftForearm.position.set(0.05, -0.25, 0);
  leftUpperArm.add(leftForearm);

  const leftHand = new THREE.Bone();
  leftHand.name = 'leftHand';
  leftHand.position.set(0.02, -0.23, 0);
  leftForearm.add(leftHand);

  const rightUpperArm = new THREE.Bone();
  rightUpperArm.name = 'rightUpperArm';
  rightUpperArm.position.set(-0.24, 0.07, 0);
  chest.add(rightUpperArm);

  const rightForearm = new THREE.Bone();
  rightForearm.name = 'rightForearm';
  rightForearm.position.set(-0.05, -0.25, 0);
  rightUpperArm.add(rightForearm);

  const rightHand = new THREE.Bone();
  rightHand.name = 'rightHand';
  rightHand.position.set(-0.02, -0.23, 0);
  rightForearm.add(rightHand);

  // Legs
  const leftThigh = new THREE.Bone();
  leftThigh.name = 'leftThigh';
  leftThigh.position.set(0.12, -0.04, 0);
  pelvis.add(leftThigh);

  const leftShin = new THREE.Bone();
  leftShin.name = 'leftShin';
  leftShin.position.set(0, -0.31, 0);
  leftThigh.add(leftShin);

  const leftFoot = new THREE.Bone();
  leftFoot.name = 'leftFoot';
  leftFoot.position.set(0, -0.28, 0);
  leftShin.add(leftFoot);

  const rightThigh = new THREE.Bone();
  rightThigh.name = 'rightThigh';
  rightThigh.position.set(-0.12, -0.04, 0);
  pelvis.add(rightThigh);

  const rightShin = new THREE.Bone();
  rightShin.name = 'rightShin';
  rightShin.position.set(0, -0.31, 0);
  rightThigh.add(rightShin);

  const rightFoot = new THREE.Bone();
  rightFoot.name = 'rightFoot';
  rightFoot.position.set(0, -0.28, 0);
  rightShin.add(rightFoot);

  const boneList = [
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    leftUpperArm,
    leftForearm,
    leftHand,
    rightUpperArm,
    rightForearm,
    rightHand,
    leftThigh,
    leftShin,
    leftFoot,
    rightThigh,
    rightShin,
    rightFoot,
  ];
  const boneIdx = (b: THREE.Bone) => boneList.indexOf(b);

  group.add(root);
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);

  // ===== 2. SHARED HAND-PAINTED CEL MATERIALS =====
  const skinMat = createToonMaterial({ color: 0xe3b18d, rimColor: 0xffd5a6, rimStrength: 0.18 });
  const tunicMat = createToonMaterial({ map: tex.burlapTunic, rimColor: 0x62e3c8, rimStrength: 0.22 });
  const trousersMat = createToonMaterial({ map: tex.darkTrousers, rimColor: 0x62e3c8, rimStrength: 0.18 });
  const bootMat = createToonMaterial({ map: tex.leatherBoot, rimColor: 0xe0a458, rimStrength: 0.16 });
  const vestMat = createToonMaterial({ map: tex.leatherVest, rimColor: 0xe0a458, rimStrength: 0.22 });
  const ropeMat = createToonMaterial({ color: 0xb08a57, rimColor: 0xfde68a, rimStrength: 0.18 });
  const hairMat = createToonMaterial({ map: tex.hairStrands, rimColor: 0x62e3c8, rimStrength: 0.22 });
  const steelMat = createToonMaterial({ map: tex.steelBlade, rimColor: 0xffffff, rimStrength: 0.35 });
  const ironMat = createToonMaterial({ color: 0x5c6066, rimColor: 0xbae6fd, rimStrength: 0.28 });
  const woodMat = createToonMaterial({ color: 0x6d4a2f, rimColor: 0xe0a458, rimStrength: 0.16 });
  const brassMat = createToonMaterial({
    color: 0xd9a84e,
    emissive: 0x3b2606,
    emissiveIntensity: 0.35,
    rimColor: 0xfef08a,
    rimStrength: 0.42,
  });

  // ===== 3. CONTINUOUS SKINNED BODY MESHES (ZERO PINOCCHIO SEAMS!) =====
  // 3A. Torso & Ragged Tunic (continuous pelvis -> spine -> chest)
  const torsoSkinned = createSkinnedTorsoMesh({
    name: 'hero_torso_tunic',
    skeleton,
    pelvisIdx: boneIdx(pelvis),
    spineIdx: boneIdx(spine),
    chestIdx: boneIdx(chest),
    material: tunicMat,
    outlineThickness: 0.021,
    profile: [
      { y: 0.56, rx: 0.24, rz: 0.19 }, // flared ragged tunic skirt hem
      { y: 0.66, rx: 0.21, rz: 0.16 }, // hips
      { y: 0.74, rx: 0.18, rz: 0.14 }, // waist (cinched by rope belt)
      { y: 0.88, rx: 0.20, rz: 0.15 }, // mid ribcage
      { y: 1.04, rx: 0.23, rz: 0.16 }, // upper chest
      { y: 1.15, rx: 0.22, rz: 0.15 }, // shoulders
      { y: 1.22, rx: 0.11, rz: 0.10 }, // collar
    ],
  });
  group.add(torsoSkinned);

  // 3B. Optional Skinned Leather Vest (laced cuirass hugging spine -> chest!)
  const vestMesh = createSkinnedTorsoMesh({
    name: 'hero_leather_vest',
    skeleton,
    pelvisIdx: boneIdx(pelvis),
    spineIdx: boneIdx(spine),
    chestIdx: boneIdx(chest),
    material: vestMat,
    outlineThickness: 0.022,
    profile: [
      { y: 0.75, rx: 0.205, rz: 0.165 },
      { y: 0.88, rx: 0.225, rz: 0.178 },
      { y: 1.05, rx: 0.25, rz: 0.182 },
      { y: 1.17, rx: 0.235, rz: 0.162 },
      { y: 1.21, rx: 0.135, rz: 0.115 },
    ],
  });
  group.add(vestMesh);

  // Rope belt, coiled rope loop, and belt pouch on Pelvis bone
  const beltGroup = new THREE.Group();
  const beltTorus = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.028, 10, 24), ropeMat);
  beltTorus.rotation.x = Math.PI / 2;
  beltTorus.scale.set(1.04, 0.82, 1.1);
  beltTorus.position.set(0, 0.03, 0);
  attachInkOutline(beltTorus, 0.014);
  beltGroup.add(beltTorus);

  // Coiled rope on right hip (-X)
  for (let i = 0; i < 3; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 8, 16), ropeMat);
    coil.position.set(-0.21 - i * 0.01, -0.05, -0.01 + i * 0.012);
    coil.rotation.y = Math.PI / 2 - 0.2;
    attachInkOutline(coil, 0.01);
    beltGroup.add(coil);
  }
  // Solid pelvis undershorts cap so 360° dodge roll never exposes a hollow tunic interior!
  const pelvisCap = new THREE.Mesh(new THREE.SphereGeometry(0.195, 14, 10), trousersMat);
  pelvisCap.scale.set(1.06, 0.72, 0.86);
  pelvisCap.position.set(0, -0.06, 0);
  pelvis.add(pelvisCap);

  // Leather pouch on left hip (+X)
  const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), bootMat);
  pouch.scale.set(0.85, 1.05, 0.72);
  pouch.position.set(0.21, -0.03, 0.02);
  attachInkOutline(pouch, 0.013);
  beltGroup.add(pouch);
  pelvis.add(beltGroup);

  // Neck cylinder
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.084, 0.14, 12), skinMat);
  neckMesh.position.set(0, 0.04, 0);
  attachInkOutline(neckMesh, 0.014);
  neck.add(neckMesh);

  // 3C. Continuous Skinned Arms (Shoulder -> Elbow -> Wrist — zero elbow seam!)
  const leftArmMesh = createContinuousSkinnedTube({
    name: 'hero_arm_left',
    skeleton,
    boneAIndex: boneIdx(leftUpperArm),
    boneBIndex: boneIdx(leftForearm),
    startPos: new THREE.Vector3(0.24, 1.17, 0),
    midPos: new THREE.Vector3(0.29, 0.92, 0),
    endPos: new THREE.Vector3(0.31, 0.69, 0),
    radii: [0.088, 0.076, 0.068, 0.062, 0.058, 0.056, 0.052, 0.046],
    material: skinMat,
    outlineThickness: 0.016,
  });
  group.add(leftArmMesh);

  const rightArmMesh = createContinuousSkinnedTube({
    name: 'hero_arm_right',
    skeleton,
    boneAIndex: boneIdx(rightUpperArm),
    boneBIndex: boneIdx(rightForearm),
    startPos: new THREE.Vector3(-0.24, 1.17, 0),
    midPos: new THREE.Vector3(-0.29, 0.92, 0),
    endPos: new THREE.Vector3(-0.31, 0.69, 0),
    radii: [0.088, 0.076, 0.068, 0.062, 0.058, 0.056, 0.052, 0.046],
    material: skinMat,
    outlineThickness: 0.016,
  });
  group.add(rightArmMesh);

  // Ragged tunic sleeves & cloth wrist wraps attached cleanly to upper arms & forearms
  const addSleeveAndWrap = (upper: THREE.Bone, fore: THREE.Bone, hand: THREE.Bone, signX: number) => {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.102, 0.16, 12, 1, false), tunicMat);
    sleeve.position.set(signX * 0.02, -0.07, 0);
    sleeve.rotation.z = signX * 0.14;
    attachInkOutline(sleeve, 0.015);
    upper.add(sleeve);

    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.055, 0.085, 12), ropeMat);
    wrap.position.set(signX * 0.014, -0.17, 0);
    attachInkOutline(wrap, 0.012);
    fore.add(wrap);

    // Stylized sculpted hand/fist
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), skinMat);
    fist.scale.set(0.92, 1.12, 0.85);
    fist.position.set(0, -0.035, 0.01);
    attachInkOutline(fist, 0.013);
    hand.add(fist);
  };
  addSleeveAndWrap(leftUpperArm, leftForearm, leftHand, 1);
  addSleeveAndWrap(rightUpperArm, rightForearm, rightHand, -1);

  // 3D. Continuous Skinned Legs (Hip -> Knee -> Ankle — ZERO knee cutout!)
  const leftLegMesh = createContinuousSkinnedTube({
    name: 'hero_leg_left',
    skeleton,
    boneAIndex: boneIdx(leftThigh),
    boneBIndex: boneIdx(leftShin),
    startPos: new THREE.Vector3(0.12, 0.68, 0),
    midPos: new THREE.Vector3(0.12, 0.37, 0),
    endPos: new THREE.Vector3(0.12, 0.10, 0),
    radii: [0.115, 0.105, 0.095, 0.088, 0.086, 0.084, 0.082, 0.076],
    material: trousersMat,
    outlineThickness: 0.018,
  });
  group.add(leftLegMesh);

  const rightLegMesh = createContinuousSkinnedTube({
    name: 'hero_leg_right',
    skeleton,
    boneAIndex: boneIdx(rightThigh),
    boneBIndex: boneIdx(rightShin),
    startPos: new THREE.Vector3(-0.12, 0.68, 0),
    midPos: new THREE.Vector3(-0.12, 0.37, 0),
    endPos: new THREE.Vector3(-0.12, 0.10, 0),
    radii: [0.115, 0.105, 0.095, 0.088, 0.086, 0.084, 0.082, 0.076],
    material: trousersMat,
    outlineThickness: 0.018,
  });
  group.add(rightLegMesh);

  // Cuffed 3D Leather Adventurer Boots on Foot bones (feet rest cleanly at y = 0!)
  const buildBoot = (footBone: THREE.Bone, shinBone: THREE.Bone) => {
    // Folded leather boot cuff around lower shin
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.088, 0.11, 12), bootMat);
    cuff.position.set(0, -0.21, 0);
    attachInkOutline(cuff, 0.016);
    shinBone.add(cuff);

    // Boot foot + rounded toe box + thick sole
    const bootGroup = new THREE.Group();
    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.082, 0.10, 12), bootMat);
    ankle.position.set(0, -0.02, 0);
    attachInkOutline(ankle, 0.015);
    bootGroup.add(ankle);

    const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.11, 8, 12), bootMat);
    toe.rotation.x = Math.PI / 2;
    toe.scale.set(1.06, 1.0, 0.78);
    toe.position.set(0, -0.048, 0.075);
    attachInkOutline(toe, 0.015);
    bootGroup.add(toe);

    const soleMat = createToonMaterial({ color: 0x3b261b, rimColor: 0xe0a458, rimStrength: 0.1 });
    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.10, 6, 10), soleMat);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.04, 1.0, 0.32);
    sole.position.set(0, -0.072, 0.068);
    attachInkOutline(sole, 0.01);
    bootGroup.add(sole);

    footBone.add(bootGroup);
  };
  buildBoot(leftFoot, leftShin);
  buildBoot(rightFoot, rightShin);

  // ===== 4. EXPRESSIVE 3D HERO HEAD & SCULPTED LAYERED HAIR =====
  const headFaceMat = createToonMaterial({
    map: tex.heroFace,
    rimColor: 0xffd5a6,
    rimStrength: 0.14,
  });
  const headGeo = new THREE.SphereGeometry(0.225, 24, 20);
  headGeo.rotateY(-Math.PI / 2);
  const headMesh = new THREE.Mesh(headGeo, headFaceMat);
  headMesh.scale.set(0.98, 1.05, 0.96);
  headMesh.position.set(0, 0.19, 0.01);
  headMesh.castShadow = true;
  attachInkOutline(headMesh, 0.019);
  head.add(headMesh);

  // Stylized ears
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), skinMat);
    ear.scale.set(0.55, 1.15, 0.8);
    ear.position.set(sx * 0.215, 0.17, -0.01);
    attachInkOutline(ear, 0.011);
    head.add(ear);
  }

  // Organic rounded sculpted hair locks (instead of sharp geometric pyramids!)
  const hairOuterGroup = new THREE.Group();
  hairOuterGroup.position.set(0, 0.20, 0);
  const lockMat = createToonMaterial({ map: tex.hairStrands, rimColor: 0xe0a458, rimStrength: 0.12 });
  const lockGeo = new THREE.SphereGeometry(0.088, 10, 8);
  lockGeo.scale(0.75, 1.65, 0.65);
  lockGeo.translate(0, 0.06, 0);

  const locks: Array<[number, number, number, number, number, number, number]> = [
    // Crown volume + sweeping locks
    [0, 0.15, -0.02, -0.22, 0, 0.06, 1.18],
    [-0.10, 0.14, 0.01, 0.12, 0, 0.45, 1.08],
    [0.10, 0.14, 0.01, 0.12, 0, -0.45, 1.08],
    [-0.17, 0.07, 0.01, 0.08, 0, 0.92, 1.02],
    [0.17, 0.07, 0.01, 0.08, 0, -0.92, 1.02],
    // Layered messy back hair
    [0, 0.11, -0.14, -1.02, 0, 0, 1.24],
    [-0.11, 0.09, -0.14, -1.12, 0, 0.44, 1.14],
    [0.11, 0.09, -0.14, -1.12, 0, -0.44, 1.14],
    [-0.16, -0.01, -0.13, -1.52, 0, 0.68, 1.08],
    [0.16, -0.01, -0.13, -1.52, 0, -0.68, 1.08],
    [0, -0.05, -0.16, -2.02, 0, 0, 1.18],
    [-0.09, -0.07, -0.15, -2.2, 0, 0.32, 1.0],
    [0.09, -0.07, -0.15, -2.2, 0, -0.32, 1.0],
    // Soft angled front bangs breaking up the hairline naturally!
    [-0.11, 0.11, 0.14, 1.32, 0, 0.34, 0.72],
    [-0.03, 0.12, 0.16, 1.38, 0, 0.10, 0.78],
    [0.05, 0.12, 0.16, 1.38, 0, -0.12, 0.76],
    [0.12, 0.11, 0.14, 1.32, 0, -0.34, 0.70],
  ];
  for (const [x, y, z, rx, ry, rz, sc] of locks) {
    const t = new THREE.Mesh(lockGeo, lockMat);
    t.position.set(x, y, z);
    t.rotation.set(rx, ry, rz);
    t.scale.set(sc, sc, sc);
    t.castShadow = true;
    attachInkOutline(t, 0.012);
    hairOuterGroup.add(t);
  }
  head.add(hairOuterGroup);

  // ===== 5. CLEAN 3D RAGGED HOOD COWL (Symmetric Face Opening Centered on +Z!) =====
  const hoodGroup = new THREE.Group();
  const hoodOuterMat = createToonMaterial({
    map: tex.burlapCloak,
    side: THREE.FrontSide,
    rimColor: 0xe0a458,
    rimStrength: 0.14,
  });
  const hoodInnerMat = createToonMaterial({
    color: 0x261c14,
    side: THREE.BackSide,
    rimColor: 0x000000,
    rimStrength: 0,
  });
  // In Three.js SphereGeometry, +Z (front face) is at phi = PI/2.
  // Leaving phi [0.20*PI .. 0.80*PI] completely OPEN frames the face symmetrically with zero seam!
  const cowlGeo = new THREE.SphereGeometry(
    0.295,
    24,
    18,
    Math.PI * 0.80,
    Math.PI * 1.40,
    0.04,
    Math.PI * 0.86
  );
  const cowlOuter = new THREE.Mesh(cowlGeo, hoodOuterMat);
  cowlOuter.scale.set(1.06, 1.12, 1.16);
  cowlOuter.position.set(0, 0.20, -0.01);
  cowlOuter.castShadow = true;
  hoodGroup.add(cowlOuter);

  // Dark shadowed inner hood lining behind face
  const cowlInner = new THREE.Mesh(cowlGeo, hoodInnerMat);
  cowlInner.scale.set(1.03, 1.09, 1.13);
  cowlInner.position.set(0, 0.20, -0.01);
  hoodGroup.add(cowlInner);

  // Solid curved hood crown cap seals the entire top dome so ZERO wedge notch ever appears!
  const crownGeo = new THREE.SphereGeometry(0.298, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42);
  const cowlCrown = new THREE.Mesh(crownGeo, hoodOuterMat);
  cowlCrown.scale.set(1.06, 1.12, 1.16);
  cowlCrown.position.set(0, 0.20, -0.01);
  cowlCrown.rotation.x = 0.14;
  cowlCrown.castShadow = true;
  attachInkOutline(cowlCrown, 0.014);
  hoodGroup.add(cowlCrown);

  // Rolled fabric hood rim torus framing the face opening cleanly flush with the cowl!
  const hoodRim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.036, 10, 24, Math.PI * 1.25), hoodOuterMat);
  hoodRim.rotation.z = -Math.PI * 0.125;
  hoodRim.position.set(0, 0.20, 0.16);
  attachInkOutline(hoodRim, 0.013);
  hoodGroup.add(hoodRim);

  // Pointed ragged hood peak at back
  const peak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 8), hoodOuterMat);
  peak.rotation.x = -Math.PI * 0.62;
  peak.position.set(0, 0.24, -0.27);
  attachInkOutline(peak, 0.015);
  hoodGroup.add(peak);

  // Thick wrapped cowl neck scarf
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.062, 10, 20), hoodOuterMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.scale.set(1.12, 1.0, 0.95);
  scarf.position.set(0, 0.0, 0.01);
  attachInkOutline(scarf, 0.015);
  hoodGroup.add(scarf);
  head.add(hoodGroup);

  // ===== 6. OPTIONAL CLOAK SHOULDER MANTLE + REAL-TIME 3D VERLET CAPE =====
  const cloakCollar = new THREE.Group();
  const mantle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.34, 0.24, 16, 1, true),
    createToonMaterial({ map: tex.burlapCloak, side: THREE.DoubleSide, rimColor: 0xe0a458, rimStrength: 0.12 })
  );
  mantle.position.set(0, 0.05, 0);
  cloakCollar.add(mantle);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), ropeMat);
  knot.position.set(0, 0.07, 0.22);
  attachInkOutline(knot, 0.011);
  cloakCollar.add(knot);
  chest.add(cloakCollar);

  // Real-time 3D Verlet cloth cape (world-space simulated!)
  const clothCape = new VerletClothCape();

  // ===== 7. MODULAR 3D WEAPONS ON RIGHT HAND SOCKET =====
  const weaponSocket = new THREE.Group();
  weaponSocket.position.set(0, -0.05, 0.02);
  // Natural downward-forward diagonal carry angle (not stiff horizontal across thighs!)
  weaponSocket.rotation.x = Math.PI * 0.36;
  rightHand.add(weaponSocket);

  const weaponTipMarker = new THREE.Object3D();
  const weaponBaseMarker = new THREE.Object3D();
  weaponSocket.add(weaponTipMarker, weaponBaseMarker);

  // 7A. Rusted Short Sword
  const swordGroup = new THREE.Group();
  const swordHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.22, 8), bootMat);
  swordHandle.position.set(0, -0.02, 0);
  attachInkOutline(swordHandle, 0.01);
  swordGroup.add(swordHandle);

  const swordPommel = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), ironMat);
  swordPommel.position.set(0, -0.14, 0);
  attachInkOutline(swordPommel, 0.01);
  swordGroup.add(swordPommel);

  const swordGuard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.036, 0.052), ironMat);
  swordGuard.position.set(0, 0.09, 0);
  attachInkOutline(swordGuard, 0.012);
  swordGroup.add(swordGuard);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.052, 0);
  bladeShape.lineTo(0.052, 0);
  bladeShape.lineTo(0.044, 0.62);
  bladeShape.lineTo(0, 0.82);
  bladeShape.lineTo(-0.044, 0.62);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  bladeGeo.translate(0, 0.10, -0.011);
  const swordBlade = new THREE.Mesh(bladeGeo, steelMat);
  swordBlade.castShadow = true;
  attachInkOutline(swordBlade, 0.013);
  swordGroup.add(swordBlade);
  weaponSocket.add(swordGroup);

  // 7B. Curved Hunting Dagger
  const daggerGroup = new THREE.Group();
  const dagGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.16, 8), woodMat);
  attachInkOutline(dagGrip, 0.009);
  daggerGroup.add(dagGrip);

  const dagGuard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.042), brassMat);
  dagGuard.position.set(0, 0.08, 0);
  attachInkOutline(dagGuard, 0.009);
  daggerGroup.add(dagGuard);

  const dagBlade = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.44, 4), steelMat);
  dagBlade.scale.set(1.0, 1.0, 0.35);
  dagBlade.position.set(0, 0.30, 0);
  dagBlade.castShadow = true;
  attachInkOutline(dagBlade, 0.012);
  daggerGroup.add(dagBlade);
  weaponSocket.add(daggerGroup);

  // 7C. Gnarled Bell Staff (tall shepherd's crook angled outward-right clear of hood & shoulder!)
  const staffGroup = new THREE.Group();
  // Tilt naturally forward-outward (-X is right side of character) so crook & bell tower cleanly in silhouette!
  staffGroup.rotation.set(-Math.PI * 0.14, 0, 0.26);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 1.72, 8), woodMat);
  shaft.position.set(0, 0.34, 0);
  shaft.castShadow = true;
  attachInkOutline(shaft, 0.012);
  staffGroup.add(shaft);

  const staffWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.24, 8), ropeMat);
  staffWrap.position.set(0, 0.0, 0);
  attachInkOutline(staffWrap, 0.01);
  staffGroup.add(staffWrap);

  // Curved shepherd's crook curling outward-right (-X) well above head & shoulder!
  const crook = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.027, 8, 16, Math.PI * 1.18), woodMat);
  crook.position.set(-0.14, 1.18, 0);
  crook.rotation.y = Math.PI;
  attachInkOutline(crook, 0.012);
  staffGroup.add(crook);

  // Rope cord + physics-driven brass bell dangling vertically downward below the outer tip of the crook!
  const bellPivot = new THREE.Group();
  bellPivot.position.set(-0.28, 1.15, 0);

  const bellCord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 6), ropeMat);
  bellCord.position.set(0, -0.045, 0);
  bellPivot.add(bellCord);

  const bellBody = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.15, 12), brassMat);
  bellBody.position.set(0, -0.15, 0);
  attachInkOutline(bellBody, 0.012);
  bellPivot.add(bellBody);

  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), brassMat);
  clapper.position.set(0, -0.23, 0);
  bellPivot.add(clapper);
  staffGroup.add(bellPivot);
  weaponSocket.add(staffGroup);

  // ===== 8. TRUE 3D ROUND SHIELD ON LEFT FOREARM (Boss Outward Front + Straps Inner Back!) =====
  const shieldMesh = new THREE.Group();
  shieldMesh.position.set(0.11, -0.13, 0.05);
  // Facing outward-forward-left so Front-R shows crisp Boss Front and Back-R shows Wood Back + Leather Straps!
  shieldMesh.rotation.set(0, Math.PI * 0.22, 0);

  const shieldFrontMat = createToonMaterial({ map: tex.shieldFront, rimColor: 0xe0a458, rimStrength: 0.22 });
  const shieldBackMat = createToonMaterial({ map: tex.shieldBack, rimColor: 0x62e3c8, rimStrength: 0.14 });
  const shieldRimMat = ironMat;

  const shieldDiscGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.044, 24);
  shieldDiscGeo.rotateX(Math.PI / 2);
  const shieldDisc = new THREE.Mesh(shieldDiscGeo, [shieldRimMat, shieldFrontMat, shieldBackMat]);
  shieldDisc.castShadow = true;
  attachInkOutline(shieldDisc, 0.017);
  shieldMesh.add(shieldDisc);

  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), ironMat);
  boss.rotation.x = Math.PI / 2;
  boss.position.set(0, 0, 0.016);
  attachInkOutline(boss, 0.013);
  shieldMesh.add(boss);

  const backStrap = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.015, 8, 12, Math.PI), bootMat);
  backStrap.rotation.y = Math.PI;
  backStrap.position.set(0, 0, -0.02);
  shieldMesh.add(backStrap);

  leftForearm.add(shieldMesh);

  // Optional debug SkeletonHelper
  const skeletonHelper = new THREE.SkeletonHelper(root);
  skeletonHelper.visible = false;

  const applyEquipment = (eq: EquipmentConfig) => {
    daggerGroup.visible = eq.weapon === 'dagger';
    swordGroup.visible = eq.weapon === 'sword';
    staffGroup.visible = eq.weapon === 'staff';
    shieldMesh.visible = eq.shield;
    vestMesh.visible = eq.vest;
    cloakCollar.visible = eq.cloak;
    clothCape.mesh.visible = eq.cloak;
    hoodGroup.visible = eq.hood;
    // Tuck outer hair spikes neatly inside hood when hood is worn!
    hairOuterGroup.scale.setScalar(eq.hood ? 0.62 : 1.0);

    // Update weapon smear trail tip/base markers per weapon length!
    if (eq.weapon === 'dagger') {
      weaponBaseMarker.position.set(0, 0.14, 0);
      weaponTipMarker.position.set(0, 0.54, 0);
    } else if (eq.weapon === 'staff') {
      weaponBaseMarker.position.set(0.06, 0.45, 0);
      weaponTipMarker.position.set(0.22, 0.96, 0);
    } else {
      weaponBaseMarker.position.set(0, 0.22, 0);
      weaponTipMarker.position.set(0, 0.92, 0);
    }
  };

  return {
    group,
    bones: {
      root,
      pelvis,
      spine,
      chest,
      neck,
      head,
      leftUpperArm,
      leftForearm,
      leftHand,
      rightUpperArm,
      rightForearm,
      rightHand,
      leftThigh,
      leftShin,
      leftFoot,
      rightThigh,
      rightShin,
      rightFoot,
    },
    skeleton,
    clothCape,
    bellPivot,
    weaponTipMarker,
    weaponBaseMarker,
    weaponSocket,
    weaponMeshes: {
      dagger: daggerGroup,
      sword: swordGroup,
      staff: staffGroup,
    },
    shieldMesh,
    vestMesh,
    cloakCollar,
    hoodGroup,
    hairOuterGroup,
    skeletonHelper,
    applyEquipment,
  };
}
