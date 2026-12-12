import * as THREE from 'three';
import type { ImportedGlbCharacter } from '../engine3d/glbLoader';
import type { HeroRig3D } from '../engine3d/heroBuilder';
import { attachInkOutline, createToonMaterial } from '../engine3d/toonMaterial';

/**
 * What the hero wears and carries.
 *
 * Two attachment rules cover everything rigid, and neither needs per-item tuning:
 *  - A **wearable** (helmet, chest plate, bracer, pack) is modelled in place on the hero's
 *    T-pose, in metres, with its origin at the hero's feet. The game puts it there once, in the
 *    bind pose, and hands it to the bone it names; from then on it follows that bone.
 *  - A **tool** (axe, hammer, sword) is modelled with its grip at the origin and its working end
 *    along +Y. Held, it sits in the hand's grip frame, the same one the sword already uses. Stowed,
 *    it is placed like a wearable: where it hangs on the T-pose body, following a bone.
 *
 * Soft pieces that must bend with the body (tunic, boots, gloves) need skinning to the hero's
 * skeleton and are not handled here yet; see docs/hero-spec.md.
 */

/** Where something worn goes. One item per slot. */
export type WearSlot = 'head' | 'chest' | 'shoulders' | 'forearms' | 'hands' | 'legs' | 'shins' | 'feet' | 'back';

/** One rigid part of a wearable: an object placed on the T-pose body and the bone it follows. */
export interface WearPart {
  /** Mixamo bone name without the prefix, e.g. `Head`, `Spine2`, `LeftForeArm`. */
  bone: string;
  object: THREE.Object3D;
}

export interface WearableDef {
  id: string;
  slot: WearSlot;
  /** Builds the parts in T-pose character space (feet at the origin, +Y up, facing +Z, hero's left at +X). */
  build: () => WearPart[];
  /** Named parts of the hero's own mesh to hide underneath (needs a hero built in layers). */
  hides?: string[];
}

/** A soft wearable (tunic, trousers, gloves, boots, cloak) skinned to the hero's skeleton. */
export interface SoftWearableDef {
  id: string;
  slot: WearSlot;
  /** Scene or SkinnedMesh authored in T-pose character space with Mixamo bone weights. */
  root: THREE.Object3D;
  hides?: string[];
}

export interface ToolDef {
  id: string;
  /** Builds the tool with the grip at the origin and the working end along +Y. Null: use the built-in sword. */
  build: (() => THREE.Object3D) | null;
  /** Comes with a shield on the other arm, taken and put away by the left hand at the same time. */
  withShield?: boolean;
  /** Grip thickness multiplier for procedural finger closing (1 = standard handle). */
  gripScale?: number;
}

/**
 * A place on the body where a tool can hang. Nothing says which tool goes where: each tool
 * takes the place that is easiest for the hand to reach among those long enough for it.
 */
export interface StowSlot {
  id: string;
  /** The bone it moves with. */
  bone: string;
  /** Where the tool's grip sits, on the T-pose body (metres, feet at the origin, facing +Z, left at +X). */
  grip: THREE.Vector3;
  /** Which way the tool points from its grip. */
  along: THREE.Vector3;
  /** Which way is away from the body here; the tool's flat side faces it. */
  outward: THREE.Vector3;
  /** Longest tool that fits without sticking out or dragging. */
  maxLength: number;
  /** The hand that takes from here. */
  hand: 'left' | 'right';
  /** Extra breathing room between the tool's body-facing surface and the clothes, in metres. */
  clearance: number;
}

export const STOW_SLOTS: StowSlot[] = [
  // Hanging at the back-right hip: tucked behind where the arm hangs naturally at rest and
  // angled slightly out/back so the head stays clear of both the thigh and the hanging arm.
  { id: 'hip_right', bone: 'RightUpLeg', grip: new THREE.Vector3(-0.19, 0.79, -0.1), along: new THREE.Vector3(-0.04, -1, -0.14), outward: new THREE.Vector3(-0.78, 0, -0.62), maxLength: 0.5, hand: 'right', clearance: 0.036 },
  // Across the small of the back, grip toward the right hand.
  { id: 'lower_back', bone: 'Hips', grip: new THREE.Vector3(-0.17, 0.79, -0.16), along: new THREE.Vector3(1, -0.08, -0.03), outward: new THREE.Vector3(0, 0, -1), maxLength: 0.72, hand: 'right', clearance: 0.038 },
  // Slung across the back, grip up behind the right shoulder: snug against the back with a slight outward pitch.
  { id: 'back_right', bone: 'Spine2', grip: new THREE.Vector3(-0.16, 1.25, -0.16), along: new THREE.Vector3(0.48, -0.87, -0.09), outward: new THREE.Vector3(0, 0, -1), maxLength: 1.3, hand: 'right', clearance: 0.038 },
  // The same over the left shoulder and at the back-left hip, for the left hand.
  { id: 'back_left', bone: 'Spine2', grip: new THREE.Vector3(0.16, 1.25, -0.16), along: new THREE.Vector3(-0.48, -0.87, -0.09), outward: new THREE.Vector3(0, 0, -1), maxLength: 1.3, hand: 'left', clearance: 0.038 },
  { id: 'hip_left', bone: 'LeftUpLeg', grip: new THREE.Vector3(0.19, 0.79, -0.1), along: new THREE.Vector3(0.04, -1, -0.14), outward: new THREE.Vector3(0.78, 0, -0.62), maxLength: 0.5, hand: 'left', clearance: 0.036 },
];
/** Where a handle sits in a hand with fingers: back from the finger roots and below the palm (metres), and its two angles (radians). */
const GRIP = { behindFingerRoots: 0.02, belowPalm: 0.04, diagonal: (30 * Math.PI) / 180, tilt: (20 * Math.PI) / 180 };
/** How much easier a place must be to be worth passing the tool from the left hand to the right. */
const HAND_OVER_COST = 0.25;
/** Where the shield rides when it is not on the arm: flat on the back, cleanly layered over slung tools. */
const SHIELD_STOW = { bone: 'Spine2', position: new THREE.Vector3(0.02, 1.03, -0.17), clearance: 0.088, radius: 0.25, pitch: -0.16 };

const metal = () => createToonMaterial({ color: 0x8c9199, rimColor: 0xfff0d4, rimStrength: 0.16 });
const darkMetal = () => createToonMaterial({ color: 0x4d535c, rimColor: 0xdce7f5, rimStrength: 0.14 });
const leather = () => createToonMaterial({ color: 0x6b4a32, rimColor: 0xffe8c8, rimStrength: 0.1 });
const wood = () => createToonMaterial({ color: 0x7a5a3a, rimColor: 0xffe8c8, rimStrength: 0.1 });

function part(geometry: THREE.BufferGeometry, material: THREE.Material, at: [number, number, number]): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...at);
  mesh.castShadow = true;
  attachInkOutline(mesh, 0.012);
  return mesh;
}

/** Placeholder armour: plain shapes sized for the 1.65 m hero, until real pieces exist. */
export const PLACEHOLDER_WEARABLES: WearableDef[] = [
  {
    id: 'helmet',
    slot: 'head',
    hides: ['body_hair'],
    build: () => {
      const dome = part(new THREE.SphereGeometry(0.245, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), metal(), [0, 1.47, 0]);
      const rim = part(new THREE.TorusGeometry(0.242, 0.016, 6, 20), darkMetal(), [0, 1.47, 0]);
      rim.rotation.x = Math.PI / 2;
      const nose = part(new THREE.BoxGeometry(0.04, 0.13, 0.03), metal(), [0, 1.42, 0.24]);
      const helmet = new THREE.Group();
      helmet.add(dome, rim, nose);
      return [{ bone: 'Head', object: helmet }];
    },
  },
  {
    id: 'chest_plate',
    slot: 'chest',
    hides: ['body_torso'],
    build: () => {
      const plate = part(new THREE.CylinderGeometry(0.21, 0.18, 0.34, 16), metal(), [0, 0.99, 0]);
      plate.scale.z = 0.8;
      return [{ bone: 'Spine2', object: plate }];
    },
  },
  {
    id: 'pauldrons',
    slot: 'shoulders',
    build: () =>
      (['Left', 'Right'] as const).map((side) => ({
        bone: `${side}Arm`,
        object: part(new THREE.SphereGeometry(0.095, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), metal(), [
          side === 'Left' ? 0.22 : -0.22,
          1.17,
          0,
        ]),
      })),
  },
  {
    id: 'bracers',
    slot: 'forearms',
    build: () =>
      (['Left', 'Right'] as const).map((side) => {
        const bracer = part(new THREE.CylinderGeometry(0.052, 0.046, 0.15, 12), leather(), [side === 'Left' ? 0.45 : -0.45, 1.13, 0]);
        bracer.rotation.z = Math.PI / 2; // the arm runs along X in the T-pose
        return { bone: `${side}ForeArm`, object: bracer };
      }),
  },
  {
    id: 'greaves',
    slot: 'shins',
    build: () =>
      (['Left', 'Right'] as const).map((side) => ({
        bone: `${side}Leg`,
        object: part(new THREE.CylinderGeometry(0.075, 0.07, 0.2, 12), metal(), [side === 'Left' ? 0.14 : -0.14, 0.27, 0]),
      })),
  },
  {
    id: 'pack',
    slot: 'back',
    build: () => [{ bone: 'Spine2', object: part(new THREE.BoxGeometry(0.26, 0.3, 0.14), leather(), [0, 1.0, -0.22]) }],
  },
];

/** Placeholder tools with clean silhouettes and `grip_l` markers on two-handed tools. */
export const PLACEHOLDER_TOOLS: ToolDef[] = [
  {
    id: 'sword',
    build: null,
    withShield: true,
    gripScale: 1.0,
  },
  {
    id: 'axe',
    gripScale: 1.05,
    build: () => {
      const axe = new THREE.Group();
      const handle = part(new THREE.CylinderGeometry(0.017, 0.021, 0.61, 8), wood(), [0, 0.16, 0]);
      const wrap = part(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 8), leather(), [0, 0.0, 0]);
      const collar = part(new THREE.BoxGeometry(0.055, 0.085, 0.036), darkMetal(), [0, 0.41, 0]);
      const blade = part(new THREE.BoxGeometry(0.145, 0.135, 0.02), metal(), [0.075, 0.41, 0]);
      blade.rotation.z = -0.06;
      axe.add(handle, wrap, collar, blade);
      return axe;
    },
  },
  {
    id: 'pick',
    gripScale: 1.05,
    build: () => {
      const pick = new THREE.Group();
      const handle = part(new THREE.CylinderGeometry(0.017, 0.021, 0.71, 8), wood(), [0, 0.25, 0]);
      const wrap = part(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 8), leather(), [0, 0.0, 0]);
      const collar = part(new THREE.BoxGeometry(0.065, 0.065, 0.044), darkMetal(), [0, 0.59, 0]);
      const spikeL = part(new THREE.ConeGeometry(0.026, 0.19, 6), metal(), [0.115, 0.57, 0]);
      spikeL.rotation.z = -Math.PI / 2 - 0.18;
      const spikeR = part(new THREE.ConeGeometry(0.026, 0.17, 6), metal(), [-0.105, 0.57, 0]);
      spikeR.rotation.z = Math.PI / 2 + 0.18;
      // Optional second-hand grip marker (used by two-handed hold poses when empty-handed on the left).
      const gripL = new THREE.Object3D();
      gripL.name = 'grip_l';
      gripL.position.set(0, 0.24, 0);
      pick.add(handle, wrap, collar, spikeL, spikeR, gripL);
      return pick;
    },
  },
  {
    id: 'hammer',
    gripScale: 0.95,
    build: () => {
      const hammer = new THREE.Group();
      const handle = part(new THREE.CylinderGeometry(0.015, 0.018, 0.39, 8), wood(), [0, 0.08, 0]);
      const wrap = part(new THREE.CylinderGeometry(0.02, 0.02, 0.11, 8), leather(), [0, 0.0, 0]);
      const collar = part(new THREE.BoxGeometry(0.055, 0.072, 0.056), darkMetal(), [0, 0.26, 0]);
      const head = part(new THREE.BoxGeometry(0.145, 0.068, 0.056), metal(), [0, 0.26, 0]);
      hammer.add(handle, wrap, collar, head);
      return hammer;
    },
  },
];

interface StowedToolEntry {
  def: ToolDef;
  held: THREE.Object3D | null;
  stowed: THREE.Object3D;
  marker: THREE.Object3D;
  length: number;
  box: THREE.Box3;
  slot: StowSlot | null;
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  outwardLocal: THREE.Vector3;
  swayOffset: number;
  swayVel: number;
}

export class Equipment {
  private bones = new Map<string, THREE.Bone>();
  private skeletons: THREE.Skeleton[] = [];
  private worn = new Map<WearSlot, { id: string; hides?: string[]; objects: THREE.Object3D[] }>();
  private tools = new Map<string, StowedToolEntry>();
  private shieldStowed: THREE.Object3D | null = null;
  private shieldStowedBasePos = new THREE.Vector3();
  private shieldStowedBaseQuat = new THREE.Quaternion();
  private shieldStowedOutward = new THREE.Vector3();
  private shieldArmBasePos: THREE.Vector3 | null = null;
  private shieldArmOffset = 0;
  private heldId: string | null = null;

  constructor(
    private glb: ImportedGlbCharacter,
    private hero: HeroRig3D
  ) {
    glb.root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        // glTF import drops the colon: "mixamorig:Head" arrives as "mixamorigHead".
        this.bones.set(obj.name.replace(/^mixamorig:?/, ''), obj as THREE.Bone);
      }
      const skinned = obj as THREE.SkinnedMesh;
      if (skinned.isSkinnedMesh && !this.skeletons.includes(skinned.skeleton)) this.skeletons.push(skinned.skeleton);
    });
  }

  get held(): string | null {
    return this.heldId;
  }

  get carried(): string[] {
    return [...this.tools.keys()];
  }

  get wearing(): string[] {
    return [...this.worn.values()].map((w) => w.id);
  }

  /**
   * Run `place` with the hero standing at the origin in its bind (T-) pose, which is the space
   * wearables and stow poses are authored in. The animation puts the pose back on its next update.
   */
  private inBindPose(place: () => void): void {
    const root = this.glb.root;
    const position = root.position.clone();
    const quaternion = root.quaternion.clone();
    root.position.set(0, 0, 0);
    root.quaternion.identity();
    for (const skeleton of this.skeletons) skeleton.pose();
    root.updateMatrixWorld(true);
    place();
    root.position.copy(position);
    root.quaternion.copy(quaternion);
    root.updateMatrixWorld(true);
  }

  /** Hand an object, already placed in T-pose character space, to a bone. */
  private follow(boneName: string, object: THREE.Object3D): boolean {
    const bone = this.bones.get(boneName);
    if (!bone) {
      console.warn(`Equipment: the hero has no bone "${boneName}"`);
      return false;
    }
    this.glb.root.add(object);
    object.updateMatrixWorld(true);
    bone.attach(object); // keeps its place in the world, so it stays where it was modelled
    return true;
  }

  /**
   * Seat held tools in the palm of a hand that has fingers. The grip is worked out from the
   * hand's own bones in the T-pose, so it follows whatever hand the hero has: the handle lies
   * across the palm just behind the finger roots, pointing out past the thumb, with a blade's
   * edge facing the way the knuckles do. Returns false when the hand has no finger bones (the
   * old fused hand keeps the grip solved for it).
   */
  fitGrip(): boolean {
    const hand = this.bones.get('RightHand');
    const index = this.bones.get('RightHandIndex1');
    // The far end of the knuckle line: the little finger on a five-finger hand.
    const rest = this.bones.get('RightHandPinky1') ?? this.bones.get('RightHandMiddle1');
    const thumb = this.bones.get('RightHandThumb1');
    if (!hand || !index || !rest || !thumb) return false;
    this.inBindPose(() => {
      const wrist = hand.getWorldPosition(new THREE.Vector3());
      const roots = index.getWorldPosition(new THREE.Vector3()).add(rest.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
      const fingers = roots.clone().sub(wrist).normalize();
      const palm = new THREE.Vector3(0, -1, 0); // palms face the ground in the T-pose
      palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
      const pastThumb = new THREE.Vector3().crossVectors(palm, fingers).normalize();
      if (pastThumb.dot(thumb.getWorldPosition(new THREE.Vector3()).sub(wrist)) < 0) pastThumb.negate();

      const socket = this.hero.weaponSocket;
      this.glb.root.add(socket);
      socket.scale.set(1, 1, 1);
      socket.position.copy(roots).addScaledVector(fingers, -GRIP.behindFingerRoots).addScaledVector(palm, GRIP.belowPalm);
      // A handle does not lie square across the palm: it runs on a diagonal from the heel of
      // the hand to the base of the index finger, and tips a little toward the palm. The
      // recorded swings assume that; held square, the blade sweeps through the body.
      const y = pastThumb
        .clone()
        .multiplyScalar(Math.cos(GRIP.diagonal))
        .addScaledVector(fingers, Math.sin(GRIP.diagonal))
        .multiplyScalar(Math.cos(GRIP.tilt))
        .addScaledVector(palm, Math.sin(GRIP.tilt))
        .normalize();
      // Tool axes: +Y the working end, +X the edge (toward the knuckles), square to the handle.
      const x = fingers.clone().addScaledVector(y, -fingers.dot(y)).normalize();
      socket.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
      socket.updateMatrixWorld(true);
      hand.attach(socket);
    });
    return true;
  }

  /**
   * An empty point that follows a bone, placed where it is on the T-pose body (metres, feet at
   * the origin, facing +Z). Things parented to it keep the hero's own left, up and forward.
   */
  anchor(boneName: string, position: THREE.Vector3): THREE.Object3D {
    const point = new THREE.Object3D();
    this.inBindPose(() => {
      point.position.copy(position);
      this.follow(boneName, point);
    });
    return point;
  }

  /** Put a rigid wearable on, replacing whatever was in its slot. */
  wear(def: WearableDef): void {
    this.unwear(def.slot);
    const objects: THREE.Object3D[] = [];
    this.inBindPose(() => {
      for (const p of def.build()) {
        p.object.name = `armour:${def.id}`;
        if (this.follow(p.bone, p.object)) objects.push(p.object);
      }
    });
    this.worn.set(def.slot, { id: def.id, hides: def.hides, objects });
    this.setBodyPartsHidden(def.hides, true);
  }

  /**
   * Put a soft (skinned) wearable on, binding its SkinnedMeshes directly to the hero's own
   * skeleton by Mixamo bone name so clothes, gloves, boots and cloaks bend with the hero.
   */
  wearSoft(def: SoftWearableDef): void {
    this.unwear(def.slot);
    const attached: THREE.Object3D[] = [];
    const fallbackBone = this.bones.get('Hips') ?? this.skeletons[0]?.bones[0];
    this.inBindPose(() => {
      const container = new THREE.Group();
      container.name = `armour:${def.id}`;
      this.glb.root.add(container);
      def.root.updateMatrixWorld(true);
      const meshes: THREE.SkinnedMesh[] = [];
      def.root.traverse((obj) => {
        if ((obj as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(obj as THREE.SkinnedMesh);
      });
      for (const src of meshes) {
        const mappedBones: THREE.Bone[] = src.skeleton.bones.map((b) => {
          const clean = b.name.replace(/^mixamorig:?/, '');
          return this.bones.get(clean) ?? fallbackBone!;
        });
        const newSkeleton = new THREE.Skeleton(mappedBones);
        const clone = new THREE.SkinnedMesh(src.geometry, src.material);
        clone.name = src.name || `soft_${def.id}`;
        clone.castShadow = true;
        clone.receiveShadow = true;
        container.add(clone);
        clone.updateMatrixWorld(true);
        clone.bind(newSkeleton, clone.matrixWorld);
        newSkeleton.calculateInverses();
      }
      attached.push(container);
    });
    this.worn.set(def.slot, { id: def.id, hides: def.hides, objects: attached });
    this.setBodyPartsHidden(def.hides, true);
  }

  unwear(slot: WearSlot): void {
    const current = this.worn.get(slot);
    if (!current) return;
    for (const object of current.objects) object.removeFromParent();
    this.setBodyPartsHidden(current.hides, false);
    this.worn.delete(slot);
  }

  /** Hide the hero's own mesh under armour. Only a hero exported in named layers has these parts. */
  private setBodyPartsHidden(names: string[] | undefined, hidden: boolean): void {
    for (const name of names ?? []) {
      const bodyPart = this.glb.root.getObjectByName(name);
      if (bodyPart) bodyPart.visible = !hidden;
    }
  }

  /** Add a tool to what the hero carries. It shows on the body until it is taken in hand. */
  carry(def: ToolDef): void {
    if (this.tools.has(def.id)) return;
    const stowed = def.build ? def.build() : this.hero.weaponMeshes.sword.clone();
    // Names say what each thing is, for the animation check (see verify.ts).
    stowed.name = `stowed:${def.id}`;
    stowed.visible = true;
    stowed.position.set(0, 0, 0);
    stowed.quaternion.identity();
    stowed.scale.set(1, 1, 1);
    // Its length and thickness measured from the model: these decide where and how far out it hangs.
    stowed.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(stowed);
    const length = box.max.y - Math.min(box.min.y, 0);
    // The hand copy shares the built-in weapons' grip frame, already solved for this hero.
    let held: THREE.Object3D | null = null;
    if (def.build) {
      held = def.build();
      held.name = `held:${def.id}`;
      held.visible = false;
      this.hero.weaponSocket.add(held);
    }
    this.tools.set(def.id, {
      def,
      held,
      stowed,
      marker: new THREE.Object3D(),
      length,
      box,
      slot: null,
      basePos: new THREE.Vector3(),
      baseQuat: new THREE.Quaternion(),
      outwardLocal: new THREE.Vector3(),
      swayOffset: 0,
      swayVel: 0,
    });
    if (def.withShield && !this.shieldStowed) {
      const shield = this.hero.shieldMesh.clone();
      shield.name = 'shield:back';
      shield.visible = true;
      shield.scale.set(1, 1, 1);
      this.shieldStowed = shield;
    }
    this.arrange();
  }

  /**
   * Decide where every carried tool hangs. Longest first, each takes the free place that is
   * easiest for its hand to reach among those long enough: so a long sword ends up across the
   * back and a hammer at the hip, without either being told to.
   */
  private arrange(): void {
    this.inBindPose(() => {
      // How easy a place is: how much of the arm's length is left over when the hand is on it.
      const ease = (slot: StowSlot) => {
        const side = slot.hand === 'left' ? 'Left' : 'Right';
        const [shoulder, elbow, wrist] = [this.bones.get(`${side}Arm`), this.bones.get(`${side}ForeArm`), this.bones.get(`${side}Hand`)];
        if (!shoulder || !elbow || !wrist) return 0;
        const a = shoulder.getWorldPosition(new THREE.Vector3());
        const b = elbow.getWorldPosition(new THREE.Vector3());
        const c = wrist.getWorldPosition(new THREE.Vector3());
        const arm = a.distanceTo(b) + b.distanceTo(c) + 0.08; // plus the hand itself
        // In use the arm hangs at the side, so measure from the shoulder joint.
        return 1 - a.distanceTo(slot.grip) / arm;
      };
      // Tools are used in the right hand, so a place the left hand takes from costs a hand-over.
      const worth = (slot: StowSlot) => ease(slot) - (slot.hand === 'left' ? HAND_OVER_COST : 0);
      // How far the body's surface lies beyond a point, going outward: above 0 the point is inside.
      const bodyMeshes: THREE.Object3D[] = [];
      this.glb.root.traverse((obj) => {
        if ((obj as THREE.SkinnedMesh).isSkinnedMesh && !obj.name.endsWith('_outline')) bodyMeshes.push(obj);
      });
      const raycaster = new THREE.Raycaster();
      const surfaceBeyond = (point: THREE.Vector3, outward: THREE.Vector3) => {
        const reach = 0.65;
        raycaster.set(point.clone().addScaledVector(outward, reach), outward.clone().negate());
        raycaster.far = reach * 2;
        const hit = raycaster.intersectObjects(bodyMeshes, false)[0];
        return hit ? reach - hit.distance : -Infinity;
      };

      // Place the stowed shield on the measured back surface with a subtle backward pitch so its
      // bottom rim stays clear of the curving lower back when running or crouching.
      if (this.shieldStowed) {
        const outward = new THREE.Vector3(0, 0, -1);
        const shieldBox = new THREE.Box3().setFromObject(this.shieldStowed);
        const shieldHalfDepth = Math.max(0.025, (shieldBox.max.z - shieldBox.min.z) * 0.5);
        let inside = surfaceBeyond(SHIELD_STOW.position, outward);
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const pt = SHIELD_STOW.position.clone();
          pt.x += Math.cos(a) * SHIELD_STOW.radius;
          pt.y += Math.sin(a) * SHIELD_STOW.radius;
          inside = Math.max(inside, surfaceBeyond(pt, outward));
        }
        this.shieldStowed.removeFromParent();
        this.shieldStowed.position.copy(SHIELD_STOW.position).addScaledVector(outward, Math.max(0, inside + shieldHalfDepth + SHIELD_STOW.clearance));
        this.shieldStowed.rotation.set(SHIELD_STOW.pitch, Math.PI, 0);
        this.shieldStowed.scale.set(1, 1, 1);
        this.follow(SHIELD_STOW.bone, this.shieldStowed);
        this.shieldStowedBasePos.copy(this.shieldStowed.position);
        this.shieldStowedBaseQuat.copy(this.shieldStowed.quaternion);
        const bone = this.bones.get(SHIELD_STOW.bone);
        if (bone) {
          const inv = bone.matrixWorld.clone().invert();
          this.shieldStowedOutward.copy(outward).transformDirection(inv).normalize();
        }
      }

      const free = new Set(STOW_SLOTS);
      const byLength = [...this.tools.values()].sort((x, y) => y.length - x.length);
      for (const tool of byLength) {
        // A tool that brings the shield keeps the left hand busy, so it must hang on the right.
        const fits = [...free]
          .filter((slot) => slot.maxLength >= tool.length && !(tool.def.withShield && slot.hand === 'left'))
          .sort((x, y) => worth(y) - worth(x));
        // Nothing long enough left: take the roomiest place there is rather than vanish.
        const slot = fits[0] ?? [...free].sort((x, y) => y.maxLength - x.maxLength)[0] ?? null;
        tool.slot = slot;
        if (!slot) continue;
        free.delete(slot);
        // Point the tool along the place's direction, flat side away from the body.
        const y = slot.along.clone().normalize();
        const outward = slot.outward.clone().normalize();
        const z = outward.clone().addScaledVector(y, -outward.dot(y)).normalize();
        const x = new THREE.Vector3().crossVectors(y, z);

        // Measure the body surface across the tool's full length and width (pommel to tip, edge to
        // edge) and include the tool's own body-facing half-depth so wide heads clear the clothes.
        const inwardDepth = Math.max(0.015, -tool.box.min.z);
        const xSamples = [tool.box.min.x, 0, tool.box.max.x];
        let inside = -Infinity;
        for (let step = 0; step <= 5; step++) {
          const alongY = THREE.MathUtils.lerp(tool.box.min.y, tool.box.max.y, step / 5);
          for (const sideX of xSamples) {
            const at = slot.grip.clone().addScaledVector(y, alongY).addScaledVector(x, sideX);
            inside = Math.max(inside, surfaceBeyond(at, outward));
          }
        }
        const pushOut = Math.max(0, inside + inwardDepth + slot.clearance);
        const grip = slot.grip.clone().addScaledVector(outward, pushOut);
        tool.stowed.removeFromParent();
        tool.stowed.position.copy(grip);
        tool.stowed.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
        tool.stowed.scale.set(1, 1, 1);
        this.follow(slot.bone, tool.stowed);
        tool.basePos.copy(tool.stowed.position);
        tool.baseQuat.copy(tool.stowed.quaternion);
        const bone = this.bones.get(slot.bone);
        if (bone) {
          const inv = bone.matrixWorld.clone().invert();
          tool.outwardLocal.copy(outward).transformDirection(inv).normalize();
        }
        // An empty point at the same grip, which stays on the body while the tool is in a hand.
        tool.marker.removeFromParent();
        tool.marker.position.copy(grip);
        this.follow(slot.bone, tool.marker);
      }
    });
    this.hold(this.heldId);
  }

  /**
   * Subtle secondary motion & dynamic body clearance for rigid stowed gear: as the hero runs,
   * leans, crouches or rolls, hanging tools and the back shield ease slightly outward with a
   * damped spring so rigid shafts never bite into a curving spine or swinging thigh.
   */
  updateStowedGear(dt: number, speed: number, spineFlex: number, rolling: boolean, shieldOutwardExtra = 0): void {
    const moveFactor = THREE.MathUtils.clamp(speed / 4.5, 0, 1);
    const flexFactor = THREE.MathUtils.clamp(spineFlex, 0, 1);
    const stepDt = Math.min(dt, 0.05);

    if (this.shieldStowed && this.shieldStowed.visible) {
      const extra = (rolling ? 0.035 : 0) + flexFactor * 0.025 + moveFactor * 0.015;
      this.shieldStowed.position.copy(this.shieldStowedBasePos).addScaledVector(this.shieldStowedOutward, extra);
    }

    for (const tool of this.tools.values()) {
      if (!tool.slot || !tool.stowed.visible) continue;
      // Only adjust tools currently parented to their stow bone (not mid-handover in a hand).
      const bone = this.bones.get(tool.slot.bone);
      if (tool.stowed.parent !== bone) continue;
      const isHip = tool.slot.id.startsWith('hip_');
      const targetOut =
        (rolling ? 0.03 : 0) +
        (isHip ? moveFactor * 0.018 + flexFactor * 0.025 : moveFactor * 0.015 + flexFactor * 0.022);
      // Critically damped spring toward target clearance for subtle secondary feel without floating.
      const stiffness = 70;
      const damping = 16;
      const accel = (targetOut - tool.swayOffset) * stiffness - tool.swayVel * damping;
      tool.swayVel += accel * stepDt;
      tool.swayOffset = THREE.MathUtils.clamp(tool.swayOffset + tool.swayVel * stepDt, -0.005, 0.042);
      tool.stowed.position.copy(tool.basePos).addScaledVector(tool.outwardLocal, tool.swayOffset);
    }

    // Keep the shield on the left forearm clear of the ribs during tight tuck poses (roll / draw).
    // Multiply by shield.scale.z because GearMount scales the shield by 1/boneScale (e.g. 100 for Mixamo cm rigs).
    const shield = this.hero.shieldMesh;
    if (shield.parent && shield.visible) {
      if (!this.shieldArmBasePos) this.shieldArmBasePos = shield.position.clone();
      const target = (rolling ? 0.045 : 0) + shieldOutwardExtra * 0.65;
      this.shieldArmOffset += (target - this.shieldArmOffset) * (1 - Math.exp(-22 * stepDt));
      const outward = new THREE.Vector3(0, 0, 1).applyQuaternion(shield.quaternion);
      shield.position.copy(this.shieldArmBasePos).addScaledVector(outward, this.shieldArmOffset * shield.scale.z);
    }
  }

  /** World-space sample points along the currently held tool (for tool-aware body clearance). */
  heldToolPoints(id: string | null, out: THREE.Vector3[]): THREE.Vector3[] {
    out.length = 0;
    if (!id) return out;
    const tool = this.tools.get(id);
    if (!tool) return out;
    const obj = tool.held ?? this.hero.weaponMeshes.sword;
    if (!obj || !obj.visible) return out;
    return this.sampleToolObject(obj, tool.box, out);
  }

  /** World-space sample points along a stowed copy currently carried in a hand during handover. */
  stowedToolPoints(id: string | null, out: THREE.Vector3[]): THREE.Vector3[] {
    out.length = 0;
    if (!id) return out;
    const tool = this.tools.get(id);
    if (!tool || !tool.stowed.visible) return out;
    return this.sampleToolObject(tool.stowed, tool.box, out);
  }

  private sampleToolObject(obj: THREE.Object3D, box: THREE.Box3, out: THREE.Vector3[]): THREE.Vector3[] {
    obj.updateWorldMatrix(true, false);
    const { min, max } = box;
    const samples: Array<[number, number, number]> = [
      [0, min.y, 0],
      [0, THREE.MathUtils.lerp(min.y, max.y, 0.45), 0],
      [0, THREE.MathUtils.lerp(min.y, max.y, 0.78), 0],
      [0, max.y, 0],
      [max.x, max.y * 0.85, 0],
      [min.x, max.y * 0.85, 0],
    ];
    for (const [sx, sy, sz] of samples) {
      out.push(new THREE.Vector3(sx, sy, sz).applyMatrix4(obj.matrixWorld));
    }
    return out;
  }

  /** World-space tip & base of the held tool, for swing trails on every weapon/tool. */
  toolTipAndBase(id: string | null, tipOut: THREE.Vector3, baseOut: THREE.Vector3): boolean {
    if (!id) return false;
    const tool = this.tools.get(id);
    if (!tool) return false;
    const obj = tool.held ?? this.hero.weaponMeshes.sword;
    if (!obj || !obj.visible) return false;
    obj.updateWorldMatrix(true, false);
    tipOut.set(0, tool.box.max.y, 0).applyMatrix4(obj.matrixWorld);
    baseOut.set(0, Math.max(0.08, tool.box.max.y * 0.35), 0).applyMatrix4(obj.matrixWorld);
    return true;
  }

  /** World position of a two-handed tool's `grip_l` empty, or null if one-handed. */
  heldToolGripL(id: string | null, out: THREE.Vector3): THREE.Vector3 | null {
    if (!id) return null;
    const tool = this.tools.get(id);
    const obj = tool?.held ?? (id === 'sword' ? this.hero.weaponMeshes.sword : null);
    if (!obj || !obj.visible) return null;
    const grip = obj.getObjectByName('grip_l');
    if (!grip) return null;
    grip.updateWorldMatrix(true, false);
    return grip.getWorldPosition(out);
  }

  /** Grip thickness multiplier for the given tool (used by finger posing). */
  gripScale(id: string | null): number {
    return (id ? this.tools.get(id)?.def.gripScale : undefined) ?? 1.0;
  }

  /** Where each carried tool hangs and how long it measured, for checks and the UI. */
  get placement(): Array<{ id: string; slot: string | null; hand: string | null; length: number }> {
    return [...this.tools.entries()].map(([id, t]) => ({
      id,
      slot: t.slot?.id ?? null,
      hand: t.slot?.hand ?? null,
      length: Number(t.length.toFixed(2)),
    }));
  }

  /** The hand that takes this tool from where it hangs. */
  stowHand(id: string): 'left' | 'right' {
    return this.tools.get(id)?.slot?.hand ?? 'right';
  }

  /**
   * Put the tool's hanging copy into a hand, to be carried between where it hangs and the
   * hand that uses it. With `fromUse` it first jumps to where the in-use copy is, so it is
   * picked out of the using hand exactly where it was.
   */
  grab(id: string, hand: THREE.Object3D, fromUse = false): void {
    const tool = this.tools.get(id);
    if (!tool) return;
    this.glb.root.updateMatrixWorld(true);
    if (fromUse && tool.held?.parent) {
      // Sit it exactly on the in-use copy; `attach` below then keeps that place in the world.
      tool.held.parent.add(tool.stowed);
      tool.stowed.position.copy(tool.held.position);
      tool.stowed.quaternion.copy(tool.held.quaternion);
      tool.stowed.scale.copy(tool.held.scale);
      tool.stowed.updateMatrixWorld(true);
    }
    hand.attach(tool.stowed);
    tool.stowed.visible = true;
  }

  /** Hang every tool back in its place (after a hand-over has finished with a hanging copy). */
  release(): void {
    this.arrange();
  }

  /** True when this tool brings the shield with it. */
  usesShield(id: string | null): boolean {
    return id !== null && Boolean(this.tools.get(id)?.def.withShield);
  }

  /** Show the shield on the back (stowed) or leave that to the arm. */
  setShieldStowed(stowed: boolean): void {
    if (this.shieldStowed) this.shieldStowed.visible = stowed;
  }

  /** Where the shield rides on the back right now, in the world. Null when there is none. */
  shieldStowPoint(out: THREE.Vector3): THREE.Vector3 | null {
    return this.shieldStowed ? this.shieldStowed.getWorldPosition(out) : null;
  }

  /** Take a carried tool in hand (or null for empty hands). The others go back to where they hang. */
  hold(id: string | null): void {
    this.heldId = id && this.tools.has(id) ? id : null;
    for (const [toolId, tool] of this.tools) {
      const inHand = toolId === this.heldId;
      tool.stowed.visible = !inHand;
      if (tool.held) tool.held.visible = inHand;
    }
  }

  /** What `cycleTool` would take in hand next, without taking it. */
  nextTool(): string | null {
    const ids = [...this.tools.keys(), null];
    return ids[(ids.indexOf(this.heldId) + 1) % ids.length];
  }

  /** Where a carried tool's grip hangs on the body right now, in the world. Null if not carried. */
  stowPoint(id: string, out: THREE.Vector3): THREE.Vector3 | null {
    const tool = this.tools.get(id);
    return tool ? tool.marker.getWorldPosition(out) : null;
  }

  /** Next carried tool, then empty hands, then round again. */
  cycleTool(): string | null {
    const ids = [...this.tools.keys(), null];
    this.hold(ids[(ids.indexOf(this.heldId) + 1) % ids.length]);
    return this.heldId;
  }
}
