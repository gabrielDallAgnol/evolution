import type { Vec2 } from './math';

export type Facing = 'front' | 'back';
export type FlipX = 1 | -1;
export type WeaponType = 'none' | 'dagger' | 'sword' | 'staff';
export type AnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'attack'
  | 'block'
  | 'jump'
  | 'dodge'
  | 'hit';

export interface EquipmentConfig {
  weapon: WeaponType;
  shield: boolean;
  vest: boolean;
  cloak: boolean;
  hood: boolean;
}

export interface SpriteAssetInfo {
  file: string;
  w: number;
  h: number;
  sheet: string;
  sourceBBox: [number, number, number, number];
}

export type SpriteAtlas = Record<string, HTMLImageElement>;

/**
 * Pivot & anchor definition for a modular body part sprite.
 * Coordinates are normalized (0..1) inside the sprite's width/height.
 */
export interface PartAnchor {
  /** Primary parent joint pivot inside sprite (0..1) */
  pivotU: number;
  pivotV: number;
  /** Optional child joint point inside sprite (0..1) for 2-joint limb alignment */
  endU?: number;
  endV?: number;
  /** Base uniform display scale relative to character 400-unit design height */
  scale: number;
  /** Optional local horizontal mirror (e.g., hood_back faces left on sheet) */
  flipX?: boolean;
  /** Optional extra angle offset in radians */
  angleOffset?: number;
}

/**
 * High-level procedural pose parameters blended between animation states.
 * All positions are in character local space (x = forward right, y = down, ground = 0).
 */
export interface CharacterPose {
  // Pelvis / root offset relative to rest height
  pelvisX: number;
  pelvisY: number;
  pelvisRot: number;

  // Torso relative to pelvis
  torsoRot: number;
  torsoScaleX: number;
  torsoScaleY: number;

  // Head relative to torso
  headRot: number;
  headOffsetX: number;
  headOffsetY: number;

  // Foot IK targets in character local space (y=0 is ground plane)
  nearFootX: number;
  nearFootY: number;
  nearFootRot: number; // world boot angle relative to horizontal

  farFootX: number;
  farFootY: number;
  farFootRot: number;

  // Arm FK angles (radians, 0 = straight down, positive = forward/right, negative = back/left)
  // Using FK + elbow lag gives super expressive arcs for walking, swinging, and combat!
  nearUpperArmRot: number;
  nearForearmBend: number; // bend relative to upper arm (positive = curls forward/up)
  nearHandRot: number;     // wrist flick relative to forearm

  farUpperArmRot: number;
  farForearmBend: number;
  farHandRot: number;

  // Weapon extra grip angle & trail intensity (0..1)
  weaponExtraRot: number;
  weaponTrailAlpha: number;

  // Shield placement mode (0 = relaxed arm carry, 1 = raised defensive guard)
  shieldGuard: number;

  // Cloak sway target (radians)
  cloakSway: number;

  // Character-wide squash/stretch (around feet)
  bodySquashX: number;
  bodySquashY: number;

  // Air elevation (0 = grounded, >0 = airborne)
  airHeight: number;
}

export interface SolvedRig {
  facing: Facing;
  flipX: FlipX;

  // Solved world-local joint positions (in character local coords, ground y = 0, facing right)
  pelvis: Vec2;
  pelvisAngle: number;

  waist: Vec2;
  torsoAngle: number;
  torsoScaleX: number;
  torsoScaleY: number;

  neck: Vec2;
  headAngle: number;

  nearShoulder: Vec2;
  nearElbow: Vec2;
  nearWrist: Vec2;
  nearUpperArmAngle: number;
  nearForearmAngle: number;
  nearHandAngle: number;

  farShoulder: Vec2;
  farElbow: Vec2;
  farWrist: Vec2;
  farUpperArmAngle: number;
  farForearmAngle: number;
  farHandAngle: number;

  nearHip: Vec2;
  nearKnee: Vec2;
  nearAnkle: Vec2;
  nearThighAngle: number;
  nearShinAngle: number;
  nearBootAngle: number;

  farHip: Vec2;
  farKnee: Vec2;
  farAnkle: Vec2;
  farThighAngle: number;
  farShinAngle: number;
  farBootAngle: number;

  weaponTip: Vec2;
  weaponBase: Vec2;
  weaponAngle: number;
  weaponTrailAlpha: number;

  shieldPos: Vec2;
  shieldAngle: number;
  shieldGuard: number;

  cloakAngle: number;
  bodySquashX: number;
  bodySquashY: number;
  airHeight: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'dust' | 'spark' | 'ring';
}

export interface WeaponTrailPoint {
  tip: Vec2;
  base: Vec2;
  alpha: number;
  age: number;
}

export interface DebugOptions {
  showBones: boolean;
  showIKTargets: boolean;
  showOnionSkin: boolean;
  showReference: boolean;
  showGroundGrid: boolean;
}
