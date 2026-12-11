import type { PartAnchor } from './types';

/**
 * Character design metrics in logical units (total standing height ≈ 380u, ground = y 0).
 * Calibrated 1:1 against the artist's assembled walk cycle reference sheet.
 */
export const RIG_METRICS = {
  designHeight: 380,

  // Rest pelvis center (rope belt) above ground
  restPelvisY: -164,

  // Offsets from pelvis (rope belt) in local pelvis coordinates
  pelvisToWaist: { x: 0, y: 2 },
  pelvisToNearHip: { x: -19, y: 36 },
  pelvisToFarHip: { x: 18, y: 35 },

  pelvisToNearHipBack: { x: -18, y: 36 },
  pelvisToFarHipBack: { x: 19, y: 35 },

  // Offsets from waist (torso pivot at belt) in local torso coordinates
  torsoToNeck: { x: 1, y: -82 },
  torsoToNearShoulderFront: { x: -29, y: -62 },
  torsoToFarShoulderFront: { x: 26, y: -63 },

  torsoToNeckBack: { x: 0, y: -74 },
  torsoToNearShoulderBack: { x: -34, y: -60 },
  torsoToFarShoulderBack: { x: 31, y: -61 },

  // Limb bone lengths (matched cleanly to surgically cleaned sprites)
  upperArmLength: 43,
  forearmLength: 39,
  thighLength: 50,
  shinLength: 47,
  ankleHeight: 34, // ankle center height above boot sole when foot is flat on ground

  // Default standing foot X positions (character facing right)
  nearFootRestX: -20,
  farFootRestX: 22,
} as const;

/**
 * Exact normalized (0..1) joint coordinates calibrated to the cleaned modular sprites.
 */
export const PART_ANCHORS: Record<string, PartAnchor> = {
  // ===== FRONT BODY =====
  head_front: {
    pivotU: 0.46,
    pivotV: 0.88,
    scale: 0.46,
  },
  torso_front: {
    pivotU: 0.51,
    pivotV: 0.78,
    scale: 0.49,
  },
  pelvis_front: {
    pivotU: 0.50,
    pivotV: 0.30,
    scale: 0.40,
  },
  upper_arm_near_front: {
    pivotU: 0.30,
    pivotV: 0.19,
    endU: 0.69,
    endV: 0.84,
    scale: 0.46,
  },
  upper_arm_far_front: {
    pivotU: 0.70,
    pivotV: 0.19,
    endU: 0.31,
    endV: 0.84,
    scale: 0.46,
  },
  forearm_near_front: {
    pivotU: 0.47,
    pivotV: 0.16,
    endU: 0.57,
    endV: 0.88,
    scale: 0.42,
  },
  forearm_far_front: {
    pivotU: 0.55,
    pivotV: 0.16,
    endU: 0.46,
    endV: 0.88,
    scale: 0.42,
  },
  hand_back_front: {
    pivotU: 0.53,
    pivotV: 0.12,
    endU: 0.50,
    endV: 0.88,
    scale: 0.35,
  },
  hand_palm_front: {
    pivotU: 0.40,
    pivotV: 0.12,
    endU: 0.54,
    endV: 0.88,
    scale: 0.35,
  },
  thigh_near_front: {
    pivotU: 0.42,
    pivotV: 0.18,
    endU: 0.56,
    endV: 0.70,
    scale: 0.55,
  },
  thigh_far_front: {
    pivotU: 0.58,
    pivotV: 0.18,
    endU: 0.44,
    endV: 0.70,
    scale: 0.55,
  },
  shin_near_front: {
    pivotU: 0.52,
    pivotV: 0.15,
    endU: 0.48,
    endV: 0.65,
    scale: 0.52,
  },
  shin_far_front: {
    pivotU: 0.51,
    pivotV: 0.15,
    endU: 0.48,
    endV: 0.65,
    scale: 0.52,
  },
  boot_near_front: {
    pivotU: 0.36,
    pivotV: 0.30,
    scale: 0.46,
  },
  boot_far_front: {
    pivotU: 0.37,
    pivotV: 0.29,
    scale: 0.46,
  },

  // ===== BACK BODY =====
  head_back: {
    pivotU: 0.50,
    pivotV: 0.86,
    scale: 0.46,
  },
  torso_back: {
    pivotU: 0.50,
    pivotV: 0.78,
    scale: 0.49,
  },
  pelvis_back: {
    pivotU: 0.48,
    pivotV: 0.30,
    scale: 0.40,
  },
  upper_arm_near_back: {
    pivotU: 0.30,
    pivotV: 0.19,
    endU: 0.69,
    endV: 0.84,
    scale: 0.46,
  },
  upper_arm_far_back: {
    pivotU: 0.70,
    pivotV: 0.19,
    endU: 0.31,
    endV: 0.84,
    scale: 0.46,
  },
  forearm_near_back: {
    pivotU: 0.45,
    pivotV: 0.16,
    endU: 0.56,
    endV: 0.88,
    scale: 0.42,
  },
  forearm_far_back: {
    pivotU: 0.55,
    pivotV: 0.16,
    endU: 0.45,
    endV: 0.88,
    scale: 0.42,
  },
  hand_back_back: {
    pivotU: 0.52,
    pivotV: 0.12,
    endU: 0.50,
    endV: 0.88,
    scale: 0.35,
  },
  hand_palm_back: {
    pivotU: 0.50,
    pivotV: 0.12,
    endU: 0.48,
    endV: 0.88,
    scale: 0.35,
  },
  thigh_near_back: {
    pivotU: 0.42,
    pivotV: 0.18,
    endU: 0.56,
    endV: 0.70,
    scale: 0.55,
  },
  thigh_far_back: {
    pivotU: 0.58,
    pivotV: 0.18,
    endU: 0.44,
    endV: 0.70,
    scale: 0.55,
  },
  shin_near_back: {
    pivotU: 0.52,
    pivotV: 0.15,
    endU: 0.48,
    endV: 0.65,
    scale: 0.52,
  },
  shin_far_back: {
    pivotU: 0.51,
    pivotV: 0.15,
    endU: 0.48,
    endV: 0.65,
    scale: 0.52,
  },
  boot_near_back: {
    pivotU: 0.36,
    pivotV: 0.30,
    scale: 0.46,
  },
  boot_far_back: {
    pivotU: 0.36,
    pivotV: 0.29,
    scale: 0.46,
  },

  // ===== GRIP FISTS & WEAPONS =====
  fist_back: {
    pivotU: 0.47,
    pivotV: 0.12,
    endU: 0.50,
    endV: 0.88,
    scale: 0.37,
  },
  fist_palm: {
    pivotU: 0.52,
    pivotV: 0.12,
    endU: 0.48,
    endV: 0.88,
    scale: 0.37,
  },
  weapon_dagger: {
    pivotU: 0.52,
    pivotV: 0.83,
    scale: 0.44,
  },
  weapon_sword: {
    pivotU: 0.50,
    pivotV: 0.83,
    scale: 0.60,
  },
  weapon_staff: {
    pivotU: 0.36,
    pivotV: 0.58,
    scale: 0.78,
  },
  shield_front: {
    pivotU: 0.50,
    pivotV: 0.50,
    scale: 0.47,
  },
  shield_back: {
    pivotU: 0.50,
    pivotV: 0.50,
    scale: 0.47,
  },

  // ===== ARMOR / WEARABLES =====
  vest_front: {
    pivotU: 0.50,
    pivotV: 0.88,
    scale: 0.58,
  },
  vest_back: {
    pivotU: 0.50,
    pivotV: 0.84,
    scale: 0.48,
  },
  cloak_front: {
    pivotU: 0.50,
    pivotV: 0.14,
    scale: 0.58,
  },
  cloak_back: {
    pivotU: 0.50,
    pivotV: 0.10,
    scale: 0.50,
  },
  hood_front: {
    pivotU: 0.53,
    pivotV: 0.83,
    scale: 0.64,
  },
  hood_front_inner: {
    pivotU: 0.53,
    pivotV: 0.83,
    scale: 0.64,
  },
  hood_back: {
    pivotU: 0.48,
    pivotV: 0.82,
    scale: 0.57,
    flipX: true,
  },
};

export interface WeaponVisualSpec {
  partKey: string;
  tipOffsetLocal: { x: number; y: number };
  baseOffsetLocal: { x: number; y: number };
  trailColor: string;
  trailGlow: string;
  restAngle: number;
}

export const WEAPON_SPECS: Record<'dagger' | 'sword' | 'staff', WeaponVisualSpec> = {
  dagger: {
    partKey: 'weapon_dagger',
    tipOffsetLocal: { x: 2, y: -96 },
    baseOffsetLocal: { x: 0, y: -28 },
    trailColor: 'rgba(240, 248, 255, 0.96)',
    trailGlow: 'rgba(135, 205, 255, 0.72)',
    restAngle: Math.PI * 0.42,
  },
  sword: {
    partKey: 'weapon_sword',
    tipOffsetLocal: { x: 0, y: -144 },
    baseOffsetLocal: { x: 0, y: -44 },
    trailColor: 'rgba(255, 244, 205, 0.98)',
    trailGlow: 'rgba(255, 178, 72, 0.76)',
    restAngle: Math.PI * 0.44,
  },
  staff: {
    partKey: 'weapon_staff',
    tipOffsetLocal: { x: 24, y: -102 },
    baseOffsetLocal: { x: 4, y: -42 },
    trailColor: 'rgba(255, 236, 145, 0.96)',
    trailGlow: 'rgba(98, 255, 220, 0.76)',
    restAngle: Math.PI * 0.46,
  },
};
