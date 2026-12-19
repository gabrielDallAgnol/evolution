import * as THREE from 'three';
import { BASE_BODY } from './bodySkeleton';
import type { ImportedGlbCharacter } from '../../engine3d/glbLoader';
import type { HeroRig3D } from '../../engine3d/heroBuilder';
import { attachInkOutline, createToonMaterial } from '../../engine3d/toonMaterial';
import { loadBodyGlb, loadWearableGlb } from '../assets';
import { ARM, PART, discOf, samplePoints, type BodyCollider, type Contact } from './bodyCollider';
import type { GearSetDef } from './gearSets';
import { turnToward } from './ik';
import { tidySkinWeights } from './skinWeights';
import { faceKitFor, fitFace, type HeroFace } from './heroFace';
import { HeroHair, hairPlace, scalpFor } from './heroHair';
import { HeroHairMesh, hairMeshFor } from './heroHairMesh';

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
  /** What it weighs, in kilograms: a heavier tool is slower to swing and steadies the arm that carries it. */
  mass: number;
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
  /** Shortest tool worth hanging here: a short thing across the back only sticks out past the body. */
  minLength?: number;
  /** The hand that takes from here. */
  hand: 'left' | 'right';
  /** Extra breathing room between the tool's body-facing surface and the clothes, in metres. */
  clearance: number;
}

export const STOW_SLOTS: StowSlot[] = [
  // Hanging at the right hip: short things only, or they hit the knee. It hangs from the
  // belt, so the hand finds it in the same place at any stride, and the thigh coming up under
  // it tips it outward about the loop it hangs from (see `settle`).
  // It sits just behind the side seam, where a hammer loop is: the arm hangs and swings in front of it.
  { id: 'hip_right', bone: 'Hips', grip: new THREE.Vector3(-0.19, 0.8, -0.07), along: new THREE.Vector3(0.04, -1, -0.12), outward: new THREE.Vector3(-0.8, 0, -0.6), maxLength: 0.5, hand: 'right', clearance: 0.036 },
  // Across the small of the back, grip toward the right hand.
  { id: 'lower_back', bone: 'Hips', grip: new THREE.Vector3(-0.17, 0.78, -0.15), along: new THREE.Vector3(1, -0.1, 0), outward: new THREE.Vector3(0, 0, -1), maxLength: 0.72, minLength: 0.5, hand: 'right', clearance: 0.038 },
  // Slung across the back, grip up behind the right shoulder: the only place long things fit.
  // The grip stands up past the shoulder, a forearm's length from the joint, where a hand
  // coming over the shoulder closes on it without the arm having to fold right up.
  // It also stands out past the side of the head: straight behind the head's edge, the forearm
  // has to pass through the head to reach it.
  { id: 'back_right', bone: 'Spine2', grip: new THREE.Vector3(-0.26, 1.28, -0.17), along: new THREE.Vector3(0.48, -0.87, -0.03), outward: new THREE.Vector3(0, 0, -1), maxLength: 1.3, hand: 'right', clearance: 0.038 },
  // The same over the left shoulder and at the left hip, for the left hand.
  { id: 'back_left', bone: 'Spine2', grip: new THREE.Vector3(0.26, 1.28, -0.17), along: new THREE.Vector3(-0.48, -0.87, -0.03), outward: new THREE.Vector3(0, 0, -1), maxLength: 1.3, hand: 'left', clearance: 0.038 },
  { id: 'hip_left', bone: 'Hips', grip: new THREE.Vector3(0.19, 0.8, -0.07), along: new THREE.Vector3(-0.04, -1, -0.12), outward: new THREE.Vector3(0.8, 0, -0.6), maxLength: 0.5, hand: 'left', clearance: 0.036 },
];
/** Where a handle sits in a hand with fingers: back from the finger roots and below the palm (metres), and its two angles (radians). */
const GRIP = { behindFingerRoots: 0.02, belowPalm: 0.04, diagonal: (30 * Math.PI) / 180, tilt: (20 * Math.PI) / 180 };
/** Gap kept between a hanging thing and the moving body, in metres. */
const REST_GAP = 0.014;
/** Extra gap kept from the head, whose hair the body's shapes only roughly cover, in metres. */
const HAIR_GAP = 0.07;
/** How quickly a hanging thing settles back once the body is out of its way, per second. */
const REST_RELEASE = 8;

/** A rigid thing hanging on the body: where it hangs on its bone, and how far the body has pushed it off that. */
interface Hanging {
  object: THREE.Object3D;
  bone: THREE.Object3D;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  points: Float32Array;
  pushed: THREE.Vector3;
  turned: THREE.Quaternion;
}

const _P = new THREE.Vector3();
const _Q = new THREE.Quaternion();
const _pt = new THREE.Vector3();
const _hitAt = new THREE.Vector3();
const _out = new THREE.Vector3();
const _lever = new THREE.Vector3();
const _turnAxis = new THREE.Vector3();
const _dq = new THREE.Quaternion();
const _parentQ = new THREE.Quaternion();
const _noTurn = new THREE.Quaternion();
const _mat = new THREE.Matrix4();
const _place = new THREE.Matrix4();
const _scale = new THREE.Vector3();
const _touch: Contact = { depth: 0, normal: new THREE.Vector3(), bone: '' };
/** How much easier a place must be to be worth passing the tool from the left hand to the right. */
const HAND_OVER_COST = 0.6;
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
    mass: 1.3,
  },
  {
    id: 'axe',
    gripScale: 1.05,
    mass: 1.4,
    build: () => {
      const axe = new THREE.Group();
      // A hand axe: short enough to hang from the belt without reaching the knee. A long axe
      // has nowhere to hang on this hero that the swinging arms do not pass through.
      // It is held at the very end of the handle: a butt sticking out past the hand runs up
      // into the forearm when the hand closes on the axe where it hangs.
      const handle = part(new THREE.CylinderGeometry(0.017, 0.021, 0.44, 8), wood(), [0, 0.175, 0]);
      const wrap = part(new THREE.CylinderGeometry(0.022, 0.022, 0.11, 8), leather(), [0, 0.012, 0]);
      const collar = part(new THREE.BoxGeometry(0.055, 0.085, 0.036), darkMetal(), [0, 0.335, 0]);
      const blade = part(new THREE.BoxGeometry(0.145, 0.125, 0.02), metal(), [0.075, 0.335, 0]);
      blade.rotation.z = -0.06;
      axe.add(handle, wrap, collar, blade);
      return axe;
    },
  },
  {
    id: 'pick',
    gripScale: 1.05,
    mass: 2.4,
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
    mass: 0.9,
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
}

/** `?rawweights`: the body's skin weights as Blender made them, to compare with the tidied ones. */
const RAW_WEIGHTS = new URLSearchParams(location.search).has('rawweights');
// (BASE_BODY, `?body=`, is in bodySkeleton.ts: a body of other proportions moves the skeleton's joints as the hero loads.)

export class Equipment {
  private bones = new Map<string, THREE.Bone>();
  private skeletons: THREE.Skeleton[] = [];
  private worn = new Map<WearSlot, { id: string; hides?: string[]; objects: THREE.Object3D[] }>();
  private tools = new Map<string, StowedToolEntry>();
  private shieldStowed: THREE.Object3D | null = null;
  /** A third copy of the shield, shown only while it travels between the back and the arm. */
  private shieldTransit: THREE.Object3D | null = null;
  private shieldSize = 0;
  private heldId: string | null = null;
  private hanging = new Map<THREE.Object3D, Hanging>();
  /** How each in-hand copy sits in the hand for use. */
  private heldHome = new Map<THREE.Object3D, THREE.Quaternion>();
  /** The axis the handle is turning about in the hand during the slide in progress (zero: none). */
  private slideAxis = new THREE.Vector3();
  private defaultSwordChildren: THREE.Object3D[];
  private defaultShieldChildren: THREE.Object3D[];
  private customSwordNode: THREE.Object3D | null = null;
  private customShieldNode: THREE.Object3D | null = null;
  private cloakPivots: THREE.Object3D[] = [];
  private cloakTilt = 0;
  private activeGearSetId = 'base';
  /** The hero's own skinned meshes and where each hangs in the scene, for when a tier's body takes their place. */
  private ownBody: Array<{ mesh: THREE.Object3D; parent: THREE.Object3D }> = [];
  /** The tier body now standing in for the hero's own (null: the hero's own is on). */
  private tierBody: { id: string; container: THREE.Group; skeletons: THREE.Skeleton[] } | null = null;
  /** The face that changes on the body now worn, when one has been drawn for it (src/game/hero/heroFace.ts). */
  face: HeroFace | null = null;
  /** The hair grown on the body now worn, when its painted hair has been taken off (src/game/hero/heroHair.ts). */
  hair: HeroHair | null = null;
  /** Modelled hair on the body now worn, when it has a hairstyle made for it (src/game/hero/heroHairMesh.ts). */
  hairMesh: HeroHairMesh | null = null;
  /** Tier bodies asked for so far, by tier id (null once known to be missing). */
  private bodies = new Map<string, Promise<THREE.Group | null>>();

  constructor(
    private glb: ImportedGlbCharacter,
    private hero: HeroRig3D
  ) {
    this.defaultSwordChildren = [...hero.weaponMeshes.sword.children];
    this.defaultShieldChildren = [...hero.shieldMesh.children];
    glb.root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        // glTF import drops the colon: "mixamorig:Head" arrives as "mixamorigHead".
        this.bones.set(obj.name.replace(/^mixamorig:?/, ''), obj as THREE.Bone);
      }
      const skinned = obj as THREE.SkinnedMesh;
      if (skinned.isSkinnedMesh && !this.skeletons.includes(skinned.skeleton)) this.skeletons.push(skinned.skeleton);
      if (skinned.isSkinnedMesh && !skinned.name.endsWith('_outline') && skinned.parent) this.ownBody.push({ mesh: skinned, parent: skinned.parent });
    });
  }

  /** The id of the tier whose body the hero has in place of its own, or null. */
  get bodyId(): string | null {
    return this.tierBody?.id ?? null;
  }

  /** The body built for a tier (public/assets/armour/set_<id>.glb), or null when none has been built yet. */
  private bodyOf(id: string): Promise<THREE.Group | null> {
    let body = this.bodies.get(id);
    if (!body) this.bodies.set(id, (body = loadBodyGlb(`armour/set_${id}.glb`)));
    return body;
  }

  /**
   * Put a tier's whole body in place of the hero's own, or (null) the hero's own back.
   *
   * A tier is another body on the same skeleton, not armour over the hero: the hero's mesh
   * leaves the scene while it is on, so everything that asks "where is the body?" (the shapes
   * that keep arms and gear out of it, the places gear hangs, the animation check) finds the
   * tier's, pack and pauldron included.
   */
  private setBody(id: string | null, root: THREE.Group | null): void {
    this.face = null;
    this.hair?.remove();
    this.hair = null;
    this.hairMesh?.remove();
    this.hairMesh = null;
    if (this.tierBody) {
      this.tierBody.container.removeFromParent();
      this.skeletons = this.skeletons.filter((s) => !this.tierBody!.skeletons.includes(s));
      this.tierBody = null;
    }
    const own = this.ownBody[0];
    if (!id || !root || !own) {
      for (const { mesh, parent } of this.ownBody) parent.add(mesh);
      return;
    }
    const container = new THREE.Group();
    container.name = `body:${id}`;
    const skeletons: THREE.Skeleton[] = [];
    const fallback = this.bones.get('Hips')!;
    this.inBindPose(() => {
      // It stands exactly where the hero's own mesh does, which is the space it was built in.
      container.position.copy(own.mesh.position);
      container.quaternion.copy(own.mesh.quaternion);
      container.scale.copy(own.mesh.scale);
      own.parent.add(container);
      container.updateMatrixWorld(true);
      const size = container.getWorldScale(new THREE.Vector3()).x;
      root.traverse((obj) => {
        const src = obj as THREE.SkinnedMesh;
        if (!src.isSkinnedMesh) return;
        const bones = src.skeleton.bones.map((b) => this.bones.get(b.name.replace(/^mixamorig:?/, '')) ?? fallback);
        const mesh = new THREE.SkinnedMesh(src.geometry, src.material);
        mesh.name = src.name || `body_${id}`;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        container.add(mesh);
        mesh.updateMatrixWorld(true);
        // The bones stand in their bind pose here, so the skeleton takes its inverses from them as they are.
        const skeleton = new THREE.Skeleton(bones);
        mesh.bind(skeleton, mesh.matrixWorld);
        // So that a crouch does not crush it (see skinWeights.ts); before the outline copies the weights. `?rawweights` leaves them as built.
        if (!RAW_WEIGHTS) tidySkinWeights(mesh);
        // The same line as round the hero's own body (see loadAndToonifyGlb).
        attachInkOutline(mesh, 0.0095 / Math.max(size, 0.05), 0x1b1412, 0.045);
        skeletons.push(skeleton);
        // A face that changes, if one has been drawn for this body.
        void faceKitFor(id).then((kit) => {
          if (kit && this.tierBody?.container === container) this.face = fitFace(mesh, kit);
        });
        // And hair, if its painted hair has been taken off.
        void scalpFor(id).then((scalp) => {
          const at = hairPlace(mesh);
          if (scalp && at && this.tierBody?.container === container && !this.hair) this.hair = new HeroHair(scalp, at.head, at.place);
          // No grown hair: a modelled hairstyle, if one has been fitted to this body.
          if (!scalp && at)
            void hairMeshFor(id, at.head, at.place, mesh).then((h) => {
              if (h && this.tierBody?.container === container && !this.hairMesh) this.hairMesh = h;
              else h?.remove();
            });
        });
      });
    });
    for (const { mesh } of this.ownBody) mesh.removeFromParent();
    this.skeletons.push(...skeletons);
    this.tierBody = { id, container, skeletons };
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

  get gearSetId(): string {
    return this.activeGearSetId;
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

  /** Take off every worn piece across all slots. */
  unwearAll(): void {
    for (const slot of [...this.worn.keys()]) this.unwear(slot);
    this.cloakPivots = [];
    this.cloakTilt = 0;
  }

  /**
   * Change to a gear tier. A tier is a whole character: where its body has been built
   * (`armour/set_<id>.glb`) that body takes the hero's place. A tier with no body yet shows
   * its stand-in pieces on the hero's own body instead. Either way the sword and shield models
   * change with it, and what hangs on the body is put back in place on the new shape.
   *
   * Resolves once the look is on (the body may have to load); the caller then re-measures the
   * body (`HeroAnimator.remeasureBody`). Resolves false if another tier was chosen meanwhile.
   */
  async applyGearSet(set: GearSetDef): Promise<boolean> {
    this.activeGearSetId = set.id;
    // With no gear on, the hero wears the clean clothes-only body; the body in the hero's own
    // file (bag and rope modelled on) only shows if that one is missing.
    const bodyId = set.tier > 0 ? set.id : BASE_BODY;
    const body = await this.bodyOf(bodyId);
    if (this.activeGearSetId !== set.id) return false;
    this.unwearAll();
    this.setBody(body ? bodyId : null, body);

    if (!body) for (const wearable of set.wearables) this.wear(wearable);

    // Collect any sculpted cape pivots so running adds a gentle wind/stride tilt.
    this.cloakPivots = [];
    for (const entry of this.worn.values()) {
      for (const obj of entry.objects) {
        obj.traverse((child) => {
          if (child.name === 'cloak_pivot') this.cloakPivots.push(child);
        });
      }
    }

    // ----- Swap sword visual cleanly (detach inactive children so bounds stay exact) -----
    if (this.customSwordNode) {
      this.customSwordNode.removeFromParent();
      this.customSwordNode = null;
    }
    if (set.buildSword) {
      for (const child of this.defaultSwordChildren) child.removeFromParent();
      this.customSwordNode = set.buildSword();
      this.customSwordNode.name = `gear_sword:${set.id}`;
      this.hero.weaponMeshes.sword.add(this.customSwordNode);
    } else {
      for (const child of this.defaultSwordChildren) {
        if (child.parent !== this.hero.weaponMeshes.sword) this.hero.weaponMeshes.sword.add(child);
      }
    }

    const swordEntry = this.tools.get('sword');
    if (swordEntry) {
      this.hanging.delete(swordEntry.stowed);
      swordEntry.stowed.removeFromParent();
      const stowed = this.hero.weaponMeshes.sword.clone();
      stowed.name = 'stowed:sword';
      stowed.visible = this.heldId !== 'sword';
      stowed.position.set(0, 0, 0);
      stowed.quaternion.identity();
      stowed.scale.set(1, 1, 1);
      stowed.updateMatrixWorld(true);
      swordEntry.stowed = stowed;
      swordEntry.box = new THREE.Box3().setFromObject(stowed);
      swordEntry.length = swordEntry.box.max.y - Math.min(swordEntry.box.min.y, 0);
    }

    // ----- Swap shield visual cleanly (on-arm, stowed-on-back, and in-transit copies) -----
    if (this.customShieldNode) {
      this.customShieldNode.removeFromParent();
      this.customShieldNode = null;
    }
    if (set.buildShield) {
      for (const child of this.defaultShieldChildren) child.removeFromParent();
      this.customShieldNode = set.buildShield();
      this.customShieldNode.name = `gear_shield:${set.id}`;
      this.hero.shieldMesh.add(this.customShieldNode);
    } else {
      for (const child of this.defaultShieldChildren) {
        if (child.parent !== this.hero.shieldMesh) this.hero.shieldMesh.add(child);
      }
    }

    if (this.shieldStowed) {
      const wasStowed = this.shieldStowed.visible;
      this.hanging.delete(this.shieldStowed);
      this.shieldStowed.removeFromParent();
      this.shieldTransit?.removeFromParent();

      const stowed = this.hero.shieldMesh.clone();
      stowed.name = 'shield:back';
      stowed.visible = wasStowed;
      stowed.position.set(0, 0, 0);
      stowed.quaternion.identity();
      stowed.scale.set(1, 1, 1);
      this.shieldStowed = stowed;

      const transit = this.hero.shieldMesh.clone();
      transit.name = 'shield:hand';
      transit.visible = false;
      transit.scale.set(1, 1, 1);
      this.glb.root.add(transit);
      this.shieldTransit = transit;
      this.shieldSize = 0;
    }

    this.arrange();
    this.setShieldStowed(!this.usesShield(this.heldId));
    if (set.tier > 0 && !body) void this.loadGearGlbOverrides(set);
    return true;
  }

  /**
   * For a tier that has no body yet: look for a model of each stand-in piece under
   * `public/assets/armour/<wearableId>.glb` and wear it in place of the procedural one
   * (skinned via `wearSoft`, rigid via `wear`). Missing files are ignored.
   */
  private async loadGearGlbOverrides(set: GearSetDef): Promise<void> {
    const requestedId = set.id;

    const slotBone: Record<WearSlot, string> = {
      head: 'Head',
      chest: 'Spine2',
      shoulders: 'Spine2',
      forearms: 'Spine2',
      hands: 'Spine2',
      legs: 'Hips',
      shins: 'Hips',
      feet: 'Hips',
      back: 'Spine2',
    };
    await Promise.all(
      set.wearables.map(async (w) => {
        const loaded = await loadWearableGlb(`armour/${w.id}.glb`);
        if (!loaded || this.activeGearSetId !== requestedId) return;
        if (loaded.skinned) {
          this.wearSoft({ id: w.id, slot: w.slot, root: loaded.root, hides: w.hides });
        } else {
          this.wear({
            id: w.id,
            slot: w.slot,
            hides: w.hides,
            build: () => [{ bone: slotBone[w.slot], object: loaded.root }],
          });
        }
      })
    );
  }

  /** Gently billow worn capes backward with movement speed so cloaks stay lively and clear of legs. */
  updateCloakSway(speed: number, dt: number): void {
    if (this.cloakPivots.length === 0) return;
    const target = THREE.MathUtils.clamp(speed * 0.085, 0, 0.42);
    this.cloakTilt += (target - this.cloakTilt) * (1 - Math.exp(-8 * dt));
    for (const pivot of this.cloakPivots) {
      pivot.rotation.x = this.cloakTilt;
    }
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
    });
    if (def.withShield && !this.shieldStowed) {
      const shield = this.hero.shieldMesh.clone();
      shield.name = 'shield:back';
      shield.visible = true;
      shield.scale.set(1, 1, 1);
      this.shieldStowed = shield;
      const transit = this.hero.shieldMesh.clone();
      transit.name = 'shield:hand';
      transit.visible = false;
      transit.scale.set(1, 1, 1);
      this.glb.root.add(transit);
      this.shieldTransit = transit;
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
        // In use the arm hangs at the side: measure from where the hand is then, straight down from
        // the shoulder. (Measured from the shoulder joint, the place behind the shoulder always won,
        // and a hand axe was swung up past the head to hang there, with its blade through the head.)
        const hanging = a.clone().add(new THREE.Vector3(0, -arm + 0.08, 0));
        return 1 - hanging.distanceTo(slot.grip) / arm;
      };
      // Tools are used in the right hand, so a place the left hand takes from costs a hand-over.
      const worth = (slot: StowSlot) => ease(slot) - (slot.hand === 'left' ? HAND_OVER_COST : 0);
      // How far the body's surface lies beyond a point, going outward: above 0 the point is inside.
      // (In the bind pose a skin is where its unskinned mesh is, so the rays go at plain copies: the same hits within
      // 1.3 mm, seven times sooner. At the skinned mesh, putting a tool on the body stopped the game 0.18 s on a Mac
      // and over a second on a phone: docs/playing-on-a-phone.md.)
      const bodyMeshes: THREE.Object3D[] = [];
      this.glb.root.traverse((obj) => {
        if (!(obj as THREE.SkinnedMesh).isSkinnedMesh || obj.name.endsWith('_outline')) return;
        const mesh = obj as THREE.SkinnedMesh;
        const plain = new THREE.Mesh(mesh.geometry, mesh.material);
        plain.matrixWorld.copy(mesh.matrixWorld);
        plain.matrixAutoUpdate = false;
        bodyMeshes.push(plain);
      });
      const raycaster = new THREE.Raycaster();
      const surfaceBeyond = (point: THREE.Vector3, outward: THREE.Vector3) => {
        const reach = 0.65;
        raycaster.set(point.clone().addScaledVector(outward, reach), outward.clone().negate());
        raycaster.far = reach * 2;
        const hit = raycaster.intersectObjects(bodyMeshes, false)[0];
        return hit ? reach - hit.distance : -Infinity;
      };

      const hasBackGear = this.worn.has('back');
      const shieldBackExtra = hasBackGear ? 0.052 : 0;
      const toolBackExtra = hasBackGear ? 0.022 : 0;

      // Place the stowed shield on the measured back surface with a subtle backward pitch so its
      // bottom rim stays clear of the curving lower back (and any worn cape/pack).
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
        this.shieldStowed.position
          .copy(SHIELD_STOW.position)
          .addScaledVector(outward, Math.max(0, inside + shieldHalfDepth + SHIELD_STOW.clearance + shieldBackExtra));
        this.shieldStowed.rotation.set(SHIELD_STOW.pitch, Math.PI, 0);
        this.shieldStowed.scale.set(1, 1, 1);
        // From here it rests against the back as the back moves (see `settle`).
        if (this.follow(SHIELD_STOW.bone, this.shieldStowed)) this.hangs(this.shieldStowed);
      }

      const free = new Set(STOW_SLOTS);
      const byLength = [...this.tools.values()].sort((x, y) => y.length - x.length);
      for (const tool of byLength) {
        // A tool that brings the shield keeps the left hand busy, so it must hang on the right.
        const fits = [...free]
          .filter((slot) => slot.maxLength >= tool.length && (slot.minLength ?? 0) <= tool.length && !(tool.def.withShield && slot.hand === 'left'))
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
        const extra = slot.id.startsWith('back_') ? toolBackExtra : 0;
        const pushOut = Math.max(0, inside + inwardDepth + slot.clearance + extra);
        const grip = slot.grip.clone().addScaledVector(outward, pushOut);
        tool.stowed.removeFromParent();
        tool.stowed.position.copy(grip);
        tool.stowed.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
        tool.stowed.scale.set(1, 1, 1);
        if (this.follow(slot.bone, tool.stowed)) this.hangs(tool.stowed);
        // An empty point at the same grip, which stays on the body while the tool is in a hand.
        tool.marker.removeFromParent();
        tool.marker.position.copy(grip);
        this.follow(slot.bone, tool.marker);
      }
    });
    this.hold(this.heldId);
  }

  /** Note where a thing hangs on its bone, as it has just been placed. */
  private hangs(object: THREE.Object3D): void {
    const old = this.hanging.get(object);
    this.hanging.set(object, {
      object,
      bone: object.parent!,
      position: object.position.clone(),
      quaternion: object.quaternion.clone(),
      points: old?.points ?? samplePoints(object, 8),
      pushed: new THREE.Vector3(),
      turned: new THREE.Quaternion(),
    });
  }

  /**
   * Rest every hanging thing against the body as it is posed now. A thing hangs where it was
   * placed on its bone, but the body under it bends: where the body's surface comes up
   * through it, it is lifted off and tipped, as a strapped shield tips on a bent back. Call
   * once the hero is posed for the frame.
   */
  settle(collider: BodyCollider, dt: number): void {
    const release = Math.exp(-REST_RELEASE * Math.max(dt, 1e-3));
    for (const item of this.hanging.values()) {
      const { object, bone } = item;
      if (object.parent !== bone) continue; // in a hand just now
      // From where it hangs, plus a fading share of how far it was pushed last frame.
      object.position.copy(item.position).addScaledVector(item.pushed, release);
      object.quaternion.copy(_noTurn).slerp(item.turned, release).multiply(item.quaternion);
      object.updateWorldMatrix(false, false);
      object.matrixWorld.decompose(_P, _Q, _scale);
      for (let pass = 0; pass < 10; pass++) {
        let depth = 0;
        for (let k = 0; k < item.points.length; k += 3) {
          _pt.set(item.points[k], item.points[k + 1], item.points[k + 2]).applyQuaternion(_Q).add(_P);
          let d = collider.probe(_pt, REST_GAP, ARM.left | ARM.right, _touch);
          if (d > depth) {
            depth = d;
            _hitAt.copy(_pt);
            _out.copy(_touch.normal);
          }
          // Hair stands out past the head's measured shape: keep further off the head.
          d = collider.probe(_pt, REST_GAP + HAIR_GAP, ~PART.head, _touch);
          if (d > depth) {
            depth = d;
            _hitAt.copy(_pt);
            _out.copy(_touch.normal);
          }
        }
        if (depth < 0.001) break;
        // Part of the way by lifting off, the rest by tipping about where it is held.
        _lever.subVectors(_hitAt, _P);
        _turnAxis.crossVectors(_lever, _out);
        const reach = _lever.length();
        if (reach > 0.1 && _turnAxis.lengthSq() > 1e-8) {
          _P.addScaledVector(_out, depth * 0.55);
          _Q.premultiply(_dq.setFromAxisAngle(_turnAxis.normalize(), Math.min((depth * 0.5) / reach, 0.2)));
        } else {
          _P.addScaledVector(_out, depth);
        }
      }
      // Back into the bone's space, and remember how far it has been moved.
      bone.getWorldQuaternion(_parentQ);
      object.position.copy(bone.worldToLocal(_P));
      object.quaternion.copy(_parentQ.invert()).multiply(_Q);
      item.pushed.subVectors(object.position, item.position);
      item.turned.copy(object.quaternion).multiply(_dq.copy(item.quaternion).invert());
      object.updateWorldMatrix(false, true);
    }
  }

  /**
   * Show the shield on its way between the back and the arm, at a place and turn in the
   * world. With no place, it is put away (it is then on the back or on the arm instead).
   */
  shieldInTransit(position: THREE.Vector3 | null, quaternion?: THREE.Quaternion): void {
    const shield = this.shieldTransit;
    if (!shield) return;
    shield.visible = position !== null;
    if (!position || !quaternion) return;
    const root = this.glb.root;
    root.updateWorldMatrix(true, false);
    shield.position.copy(root.worldToLocal(_P.copy(position)));
    root.getWorldQuaternion(_parentQ);
    shield.quaternion.copy(_parentQ.invert()).multiply(quaternion);
    shield.updateMatrixWorld(true);
  }

  /**
   * Where a thing is in the world, for a hand to go to. For a thing hanging in its place,
   * that is where it hangs at rest, not where the body has pushed it this instant: a tool at
   * the hip is knocked about by the thigh at every stride, and a hand that follows it there
   * is knocked about with it. For a thing in a hand, it is where it is.
   */
  private restingPlace(object: THREE.Object3D, out: THREE.Matrix4): THREE.Matrix4 {
    const item = this.hanging.get(object);
    if (!item || object.parent !== item.bone) {
      object.updateWorldMatrix(true, false);
      return out.copy(object.matrixWorld);
    }
    item.bone.updateWorldMatrix(true, false);
    return out.compose(item.position, item.quaternion, object.scale).premultiply(item.bone.matrixWorld);
  }

  /** The rigid things hanging on the body, for the arms to go round. */
  obstacles(): THREE.Object3D[] {
    return [...this.hanging.keys()];
  }

  /** The hanging copy of a carried tool. */
  stowedObject(id: string): THREE.Object3D | null {
    return this.tools.get(id)?.stowed ?? null;
  }

  /** How far the shield's rim is from its middle, in metres. */
  get shieldRadius(): number {
    if (this.shieldSize === 0 && this.shieldStowed) this.shieldSize = discOf(samplePoints(this.shieldStowed, 16))?.radius ?? 0.3;
    return this.shieldSize || 0.3;
  }

  get shieldOnBack(): THREE.Object3D | null {
    return this.shieldStowed;
  }

  /** The thing in the hand right now, or null for empty hands. */
  heldObject(): THREE.Object3D | null {
    const tool = this.heldId ? this.tools.get(this.heldId) : null;
    return tool ? (tool.held ?? this.hero.weaponMeshes.sword) : null;
  }

  /** What the thing in the hand weighs, in kilograms. */
  get heldMass(): number {
    return this.heldId ? (this.tools.get(this.heldId)?.def.mass ?? 0) : 0;
  }

  massOf(id: string | null): number {
    return id ? (this.tools.get(id)?.def.mass ?? 0) : 0;
  }

  /**
   * What it takes for the in-hand copy of a tool to lie exactly on its other copy, wherever
   * that is (hanging in its place, or held in the other hand): the point in the world where
   * the tool's grip is, how the hand bone must be turned (in the world), and which point of
   * the hand (in the hand bone's own space) is the one that holds the grip.
   */
  handAim(id: string, hand: THREE.Object3D, point: THREE.Vector3, quaternion: THREE.Quaternion, at: THREE.Vector3): boolean {
    const tool = this.tools.get(id);
    if (!tool) return false;
    const inHand = tool.held ?? this.hero.weaponMeshes.sword;
    inHand.updateWorldMatrix(true, false);
    hand.updateWorldMatrix(true, false);
    const other = this.restingPlace(tool.stowed, _place);
    // hand' = other copy * (in-hand copy)^-1 * hand
    _mat.copy(inHand.matrixWorld).invert().premultiply(other).multiply(hand.matrixWorld);
    _mat.decompose(_P, quaternion, _scale);
    point.setFromMatrixPosition(other);
    hand.worldToLocal(at.setFromMatrixPosition(inHand.matrixWorld));
    return true;
  }

  /**
   * Turn a tool in the hand toward the way its other copy lies, by `amount` (0: as it is held
   * for use; 1: lying exactly as it hangs). A handle turns in the fingers as it is slid into
   * its place or drawn out of it; the wrist alone cannot take it all the way.
   */
  slide(id: string | null, amount: number): void {
    const tool = id ? this.tools.get(id) : null;
    if (!tool) return;
    const inHand = tool.held ?? this.hero.weaponMeshes.sword;
    let home = this.heldHome.get(inHand);
    if (!home) this.heldHome.set(inHand, (home = inHand.quaternion.clone()));
    inHand.quaternion.copy(home);
    if (amount <= 0.001 || !inHand.parent) {
      this.slideAxis.set(0, 0, 0);
      return;
    }
    inHand.parent.updateWorldMatrix(true, false);
    inHand.parent.getWorldQuaternion(_parentQ);
    this.restingPlace(tool.stowed, _place).decompose(_P, _Q, _scale);
    // The handle turns the same way round all through one slide. Left to take the shorter way
    // each frame, it flips to the other way round whenever the two come out about equal, and
    // the tool jumps half a turn.
    turnToward(home, _parentQ.invert().multiply(_Q), Math.min(1, amount), this.slideAxis, inHand.quaternion);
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
