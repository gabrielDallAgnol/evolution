import * as THREE from 'three';
import {
  clamp,
  damp,
  easeInOutSine,
  easeOutBack,
  easeOutCubic,
  lerp,
  Spring1D,
  TAU,
} from '../engine/math';
import type { AnimState, EquipmentConfig } from '../engine/types';
import type { Particles3D, SlashRibbon3D } from './fx3d';
import type { HeroBones, HeroRig3D } from './heroBuilder';

export interface AnimClipInfo3D {
  state: AnimState;
  label: string;
  duration: number;
  loop: boolean;
}

export const ANIM_CLIPS_3D: Record<AnimState, AnimClipInfo3D> = {
  idle: { state: 'idle', label: 'Idle', duration: 2.4, loop: true },
  walk: { state: 'walk', label: 'Walk', duration: 0.78, loop: true },
  run: { state: 'run', label: 'Run', duration: 0.50, loop: true },
  attack: { state: 'attack', label: '3-Hit Combo', duration: 0.46, loop: false },
  block: { state: 'block', label: 'Shield Block', duration: 1.6, loop: true },
  jump: { state: 'jump', label: 'Jump / Flip', duration: 0.80, loop: false },
  // (The game lets him out of these two early, where his feet are under him: game.ts OUT. At 0.52 and 0.42 s, each over
  // whole, a roll and a stagger of a second and more were played two and a half times too fast: docs/hero-moves.md.)
  dodge: { state: 'dodge', label: '360° Roll', duration: 0.64, loop: false },
  hit: { state: 'hit', label: 'Hit Stagger', duration: 0.72, loop: false },
};

interface Vec3Rot {
  x: number;
  y: number;
  z: number;
}

interface Pose3D {
  pelvisY: number;
  pelvisZ: number;
  pelvisRot: Vec3Rot;
  spineRot: Vec3Rot;
  chestRot: Vec3Rot;
  headRot: Vec3Rot;

  lUpperArm: Vec3Rot;
  lForearmX: number;
  lHandRot: Vec3Rot;

  rUpperArm: Vec3Rot;
  rForearmX: number;
  rHandRot: Vec3Rot;

  lThighX: number;
  lThighZ: number;
  lShinX: number;
  lFootX: number;

  rThighX: number;
  rThighZ: number;
  rShinX: number;
  rFootX: number;

  squashX: number;
  squashY: number;
  trailAlpha: number;
}

function neutralPose3D(): Pose3D {
  return {
    pelvisY: 0.72,
    pelvisZ: 0,
    pelvisRot: { x: 0, y: 0, z: 0 },
    spineRot: { x: 0, y: 0, z: 0 },
    chestRot: { x: 0, y: 0, z: 0 },
    headRot: { x: 0, y: 0, z: 0 },
    lUpperArm: { x: 0.06, y: 0, z: 0.14 },
    lForearmX: -0.25,
    lHandRot: { x: 0, y: 0, z: 0 },
    rUpperArm: { x: 0.06, y: 0, z: -0.14 },
    rForearmX: -0.28,
    rHandRot: { x: 0, y: 0, z: 0 },
    lThighX: 0,
    lThighZ: 0.04,
    lShinX: 0.08,
    lFootX: -0.04,
    rThighX: 0,
    rThighZ: -0.04,
    rShinX: 0.08,
    rFootX: -0.04,
    squashX: 1,
    squashY: 1,
    trailAlpha: 0,
  };
}

function lerpVec3(a: Vec3Rot, b: Vec3Rot, t: number): Vec3Rot {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

function blendPose3D(a: Pose3D, b: Pose3D, t: number): Pose3D {
  const k = clamp(t, 0, 1);
  return {
    pelvisY: lerp(a.pelvisY, b.pelvisY, k),
    pelvisZ: lerp(a.pelvisZ, b.pelvisZ, k),
    pelvisRot: lerpVec3(a.pelvisRot, b.pelvisRot, k),
    spineRot: lerpVec3(a.spineRot, b.spineRot, k),
    chestRot: lerpVec3(a.chestRot, b.chestRot, k),
    headRot: lerpVec3(a.headRot, b.headRot, k),
    lUpperArm: lerpVec3(a.lUpperArm, b.lUpperArm, k),
    lForearmX: lerp(a.lForearmX, b.lForearmX, k),
    lHandRot: lerpVec3(a.lHandRot, b.lHandRot, k),
    rUpperArm: lerpVec3(a.rUpperArm, b.rUpperArm, k),
    rForearmX: lerp(a.rForearmX, b.rForearmX, k),
    rHandRot: lerpVec3(a.rHandRot, b.rHandRot, k),
    lThighX: lerp(a.lThighX, b.lThighX, k),
    lThighZ: lerp(a.lThighZ, b.lThighZ, k),
    lShinX: lerp(a.lShinX, b.lShinX, k),
    lFootX: lerp(a.lFootX, b.lFootX, k),
    rThighX: lerp(a.rThighX, b.rThighX, k),
    rThighZ: lerp(a.rThighZ, b.rThighZ, k),
    rShinX: lerp(a.rShinX, b.rShinX, k),
    rFootX: lerp(a.rFootX, b.rFootX, k),
    squashX: lerp(a.squashX, b.squashX, k),
    squashY: lerp(a.squashY, b.squashY, k),
    trailAlpha: lerp(a.trailAlpha, b.trailAlpha, k),
  };
}

/**
 * Evaluate true 3D pose with authentic hip twist, counter-rotating chest, elbow phase lag,
 * 3-hit Dead Cells melee combos, and 360° acrobatic dodge roll.
 */
function samplePose3D(
  state: AnimState,
  phase: number,
  eq: EquipmentConfig,
  comboStep: number,
  doubleJumpFlip: boolean
): Pose3D {
  const p = neutralPose3D();
  const hasWeapon = eq.weapon !== 'none';
  const hasShield = eq.shield;

  if (state === 'idle') {
    const b = Math.sin(phase * TAU);
    const bLag = Math.sin((phase - 0.14) * TAU);
    const shift = Math.sin(phase * TAU * 0.5);

    p.pelvisY = 0.705 + b * 0.015;
    // Slight heroic combat 3/4 stance twist!
    p.pelvisRot = { x: 0.04, y: 0.18 + shift * 0.04, z: shift * 0.02 };
    p.spineRot = { x: 0.05 + b * 0.02, y: -0.08, z: -shift * 0.015 };
    p.chestRot = { x: 0.02 + b * 0.025, y: -0.10, z: 0 };
    p.headRot = { x: -0.04 - bLag * 0.03, y: 0.06 + Math.sin(phase * TAU * 0.5) * 0.06, z: 0 };

    // Athletic slight knee flex
    p.lThighX = -0.16;
    p.lShinX = 0.24;
    p.lFootX = -0.08;
    p.rThighX = 0.12;
    p.rShinX = 0.16;
    p.rFootX = -0.18;

    // Weapon arm poised at side-ready
    if (hasWeapon) {
      const isStaff = eq.weapon === 'staff';
      p.rUpperArm = { x: isStaff ? -0.22 : 0.12 + bLag * 0.04, y: 0.12, z: -0.22 - b * 0.03 };
      p.rForearmX = isStaff ? -0.95 : -0.62 - b * 0.04;
      p.rHandRot = { x: isStaff ? 0.35 : 0.12, y: 0, z: 0 };
    } else {
      p.rUpperArm = { x: 0.08 + bLag * 0.03, y: 0, z: -0.16 };
      p.rForearmX = -0.32 - b * 0.04;
    }

    // Shield arm angled forward protectively
    if (hasShield) {
      p.lUpperArm = { x: -0.38 + bLag * 0.03, y: -0.24, z: 0.26 + b * 0.02 };
      p.lForearmX = -0.78 - b * 0.03;
      p.lHandRot = { x: 0, y: 0.2, z: 0 };
    } else {
      p.lUpperArm = { x: -0.08 + bLag * 0.03, y: 0, z: 0.16 };
      p.lForearmX = -0.30 - b * 0.03;
    }
    return p;
  }

  if (state === 'walk') {
    const s = Math.sin(phase * TAU);
    const c = Math.cos(phase * TAU);
    const bob = Math.cos((phase - 0.08) * TAU * 2);

    // Double-frequency vertical stride bounce + natural hip sway
    p.pelvisY = 0.695 + bob * 0.032;
    p.pelvisRot = { x: 0.06, y: s * 0.20, z: s * 0.05 };
    p.spineRot = { x: 0.08 + bob * 0.02, y: -s * 0.14, z: -s * 0.04 };
    p.chestRot = { x: 0.05, y: -s * 0.14, z: 0 };
    p.headRot = { x: -0.10 - bob * 0.03, y: s * 0.08, z: 0 };

    // Smooth 3D bipedal gait with authentic knee bend during swing phase!
    const evalLeg = (ph: number) => {
      const a = ph * TAU;
      const swing = Math.sin(a); // +1 = forward, -1 = back
      const lift = Math.max(0, Math.cos(a - 0.5)); // peaks mid-swing as leg drives forward!
      const thighX = -swing * 0.58 - lift * 0.12;
      const shinX = 0.14 + lift * 0.82 + Math.max(0, -swing) * 0.22;
      const footX = -thighX * 0.35 - shinX * 0.45 + Math.cos(a) * 0.18;
      return { thighX, shinX, footX };
    };

    const legL = evalLeg(phase);
    const legR = evalLeg(phase + 0.5);
    p.lThighX = legL.thighX;
    p.lShinX = legL.shinX;
    p.lFootX = legL.footX;
    p.rThighX = legR.thighX;
    p.rShinX = legR.shinX;
    p.rFootX = legR.footX;

    // Counter-swinging arms with organic forearm lag!
    const armLag = Math.sin((phase - 0.12) * TAU);
    if (hasWeapon) {
      const amp = eq.weapon === 'staff' ? 0.32 : 0.44;
      p.rUpperArm = { x: -s * amp + 0.12, y: 0.08, z: -0.22 };
      p.rForearmX = -0.55 - Math.max(0, armLag) * 0.35;
      p.rHandRot = { x: eq.weapon === 'staff' ? 0.25 : 0.14 + c * 0.08, y: 0, z: 0 };
    } else {
      p.rUpperArm = { x: -s * 0.58, y: 0, z: -0.15 };
      p.rForearmX = -0.32 - Math.max(0, armLag) * 0.48;
    }

    if (hasShield) {
      p.lUpperArm = { x: s * 0.28 - 0.34, y: -0.22, z: 0.26 };
      p.lForearmX = -0.78 - Math.max(0, -armLag) * 0.18;
    } else {
      p.lUpperArm = { x: s * 0.58, y: 0, z: 0.15 };
      p.lForearmX = -0.32 - Math.max(0, -armLag) * 0.48;
    }
    return p;
  }

  if (state === 'run') {
    const s = Math.sin(phase * TAU);
    const bob = Math.cos((phase - 0.06) * TAU * 2);

    // Dead Cells dynamic forward sprint lean!
    p.pelvisY = 0.67 + bob * 0.065;
    p.pelvisRot = { x: 0.18, y: s * 0.28, z: s * 0.07 };
    p.spineRot = { x: 0.20 + bob * 0.04, y: -s * 0.20, z: -s * 0.06 };
    p.chestRot = { x: 0.12, y: -s * 0.18, z: 0 };
    p.headRot = { x: -0.36 - bob * 0.04, y: s * 0.10, z: 0 };

    const evalRunLeg = (ph: number) => {
      const a = ph * TAU;
      const swing = Math.sin(a);
      const lift = Math.max(0, Math.cos(a - 0.45));
      const thighX = -swing * 0.88 - lift * 0.24;
      const shinX = 0.22 + lift * 1.25 + Math.max(0, -swing) * 0.45;
      const footX = -thighX * 0.3 - shinX * 0.42 + Math.cos(a) * 0.22;
      return { thighX, shinX, footX };
    };
    const legL = evalRunLeg(phase);
    const legR = evalRunLeg(phase + 0.5);
    p.lThighX = legL.thighX;
    p.lShinX = legL.shinX;
    p.lFootX = legL.footX;
    p.rThighX = legR.thighX;
    p.rShinX = legR.shinX;
    p.rFootX = legR.footX;

    const armLag = Math.sin((phase - 0.12) * TAU);
    if (hasWeapon) {
      p.rUpperArm = { x: 0.35 - s * 0.55, y: 0.15, z: -0.28 };
      p.rForearmX = -0.85 - Math.max(0, armLag) * 0.42;
      p.rHandRot = { x: 0.45, y: 0, z: 0 };
    } else {
      p.rUpperArm = { x: -s * 0.92, y: 0, z: -0.18 };
      p.rForearmX = -1.05 - Math.max(0, armLag) * 0.45;
    }

    if (hasShield) {
      p.lUpperArm = { x: -0.45 + s * 0.35, y: -0.32, z: 0.28 };
      p.lForearmX = -1.02;
    } else {
      p.lUpperArm = { x: s * 0.92, y: 0, z: 0.18 };
      p.lForearmX = -1.05 - Math.max(0, -armLag) * 0.45;
    }
    return p;
  }

  if (state === 'attack') {
    // 3-HIT DEAD CELLS MELEE COMBO!
    const t = clamp(phase, 0, 1);
    const hitIdx = comboStep % 3;

    if (hitIdx === 0) {
      // COMBO HIT 1: Wide Explosive Forehand Horizontal Slash (right -> left across chest!)
      if (t < 0.26) {
        const u = easeOutCubic(t / 0.26);
        p.pelvisY = lerp(0.70, 0.62, u);
        p.pelvisZ = lerp(0, -0.10, u);
        p.pelvisRot = { x: lerp(0.04, 0.14, u), y: lerp(0.18, -0.68, u), z: 0 };
        p.spineRot = { x: lerp(0.05, 0.12, u), y: lerp(-0.08, -0.45, u), z: 0 };
        p.chestRot = { x: 0.06, y: lerp(-0.1, -0.35, u), z: 0 };
        p.headRot = { x: -0.12, y: lerp(0.06, 1.15, u), z: 0 }; // eyes locked on target!
        p.rUpperArm = { x: lerp(0.1, -0.35, u), y: lerp(0.1, -0.45, u), z: lerp(-0.22, -1.25, u) };
        p.rForearmX = lerp(-0.6, -0.95, u);
        p.rHandRot = { x: 0.15, y: 0, z: -0.4 * u };
        p.lUpperArm = { x: -0.55, y: -0.35, z: 0.35 };
        p.lForearmX = -0.95;
        p.lThighX = -0.45 * u;
        p.lShinX = 0.65 * u;
        p.rThighX = 0.35 * u;
        p.rShinX = 0.42 * u;
      } else if (t < 0.56) {
        const u = (t - 0.26) / 0.30;
        const snap = easeOutBack(Math.min(1, u * 1.12), 1.15);
        const s = clamp(snap, 0, 1.08);
        p.pelvisY = lerp(0.62, 0.60, u);
        p.pelvisZ = lerp(-0.10, 0.26, s);
        p.pelvisRot = { x: 0.20, y: lerp(-0.68, 0.72, s), z: 0 };
        p.spineRot = { x: 0.18, y: lerp(-0.45, 0.48, s), z: 0 };
        p.chestRot = { x: 0.12, y: lerp(-0.35, 0.38, s), z: 0 };
        p.headRot = { x: -0.28, y: lerp(1.15, -1.22, s), z: 0 };
        // Whip right arm across body in a sweeping horizontal 3D cleave!
        p.rUpperArm = { x: lerp(-0.35, -1.42, s), y: lerp(-0.45, 1.05, s), z: lerp(-1.25, 0.55, s) };
        p.rForearmX = lerp(-0.95, -0.18, s);
        p.rHandRot = { x: lerp(0.15, 0.55, s), y: 0, z: lerp(-0.4, 0.45, s) };
        p.lUpperArm = { x: lerp(-0.55, 0.42, s), y: 0.1, z: 0.48 };
        p.lForearmX = -0.82;
        p.lThighX = -0.62;
        p.lShinX = 0.72;
        p.rThighX = 0.48;
        p.rShinX = 0.36;
        p.squashX = 1 + Math.sin(u * Math.PI) * 0.06;
        p.squashY = 1 - Math.sin(u * Math.PI) * 0.05;
        p.trailAlpha = Math.sin(u * Math.PI);
      } else {
        const u = easeInOutSine((t - 0.56) / 0.44);
        const end = samplePose3D('attack', 0.559, eq, 0, false);
        const rest = samplePose3D('idle', 0, eq, 0, false);
        const rec = blendPose3D(end, rest, u);
        rec.trailAlpha = Math.max(0, 1 - (t - 0.56) / 0.14) * 0.45;
        return rec;
      }
      return p;
    }

    if (hitIdx === 1) {
      // COMBO HIT 2: Snappy Reverse Backhand Rip (left -> right!)
      if (t < 0.22) {
        const u = easeOutCubic(t / 0.22);
        p.pelvisY = 0.61;
        p.pelvisZ = lerp(0.12, 0.0, u);
        p.pelvisRot = { x: 0.18, y: lerp(0.55, 0.85, u), z: 0 };
        p.spineRot = { x: 0.16, y: 0.50, z: 0 };
        p.chestRot = { x: 0.10, y: 0.42, z: 0 };
        p.headRot = { x: -0.22, y: -1.35, z: 0 };
        p.rUpperArm = { x: -1.25, y: 1.15, z: 0.65 };
        p.rForearmX = -0.75;
        p.lUpperArm = { x: 0.35, y: 0.1, z: 0.45 };
        p.lForearmX = -0.9;
        p.lThighX = -0.52;
        p.lShinX = 0.68;
        p.rThighX = 0.42;
        p.rShinX = 0.45;
      } else if (t < 0.54) {
        const u = (t - 0.22) / 0.32;
        const s = clamp(easeOutBack(Math.min(1, u * 1.15), 1.1), 0, 1.08);
        p.pelvisY = 0.62;
        p.pelvisZ = lerp(0, 0.30, s);
        p.pelvisRot = { x: 0.18, y: lerp(0.85, -0.72, s), z: 0 };
        p.spineRot = { x: 0.14, y: lerp(0.50, -0.52, s), z: 0 };
        p.chestRot = { x: 0.08, y: lerp(0.42, -0.40, s), z: 0 };
        p.headRot = { x: -0.22, y: lerp(-1.35, 1.25, s), z: 0 };
        p.rUpperArm = { x: lerp(-1.25, -0.45, s), y: lerp(1.15, -0.95, s), z: lerp(0.65, -1.32, s) };
        p.rForearmX = lerp(-0.75, -0.14, s);
        p.rHandRot = { x: 0.42, y: 0, z: -0.35 };
        p.lUpperArm = { x: lerp(0.35, -0.62, s), y: -0.3, z: 0.32 };
        p.lForearmX = -0.88;
        p.rThighX = -0.58;
        p.rShinX = 0.66;
        p.lThighX = 0.46;
        p.lShinX = 0.40;
        p.trailAlpha = Math.sin(u * Math.PI);
      } else {
        const u = easeInOutSine((t - 0.54) / 0.46);
        const rec = blendPose3D(samplePose3D('attack', 0.539, eq, 1, false), samplePose3D('idle', 0, eq, 0, false), u);
        rec.trailAlpha = Math.max(0, 1 - (t - 0.54) / 0.12) * 0.4;
        return rec;
      }
      return p;
    }

    // COMBO HIT 3: Heavy Leaping Overhead Finisher Cleave!
    if (t < 0.32) {
      const u = easeOutCubic(t / 0.32);
      const hop = Math.sin(u * Math.PI * 0.8) * 0.34;
      p.pelvisY = 0.72 + hop;
      p.pelvisZ = lerp(0, 0.10, u);
      p.pelvisRot = { x: -0.14 * u, y: -0.28 * u, z: 0 };
      p.spineRot = { x: -0.24 * u, y: -0.18 * u, z: 0 };
      p.chestRot = { x: -0.20 * u, y: -0.12 * u, z: 0 };
      p.headRot = { x: 0.32 * u, y: 0.42 * u, z: 0 };
      // Hoist weapon high overhead!
      p.rUpperArm = { x: lerp(0.1, -2.75, u), y: -0.2, z: -0.28 };
      p.rForearmX = lerp(-0.5, -0.75, u);
      p.rHandRot = { x: -0.28 * u, y: 0, z: 0 };
      p.lUpperArm = { x: lerp(-0.3, -1.4, u), y: -0.2, z: 0.45 };
      p.lForearmX = -0.85;
      p.lThighX = -0.65 * u;
      p.lShinX = 1.05 * u;
      p.rThighX = 0.35 * u;
      p.rShinX = 0.75 * u;
      p.squashX = 1 - u * 0.07;
      p.squashY = 1 + u * 0.09;
    } else if (t < 0.58) {
      const u = (t - 0.32) / 0.26;
      const s = easeOutCubic(Math.min(1, u * 1.18));
      p.pelvisY = lerp(0.95, 0.54, s);
      p.pelvisZ = lerp(0.10, 0.38, s);
      p.pelvisRot = { x: lerp(-0.14, 0.36, s), y: lerp(-0.28, 0.35, s), z: 0 };
      p.spineRot = { x: lerp(-0.24, 0.32, s), y: lerp(-0.18, 0.25, s), z: 0 };
      p.chestRot = { x: lerp(-0.20, 0.24, s), y: 0.15, z: 0 };
      p.headRot = { x: lerp(0.32, -0.58, s), y: -0.45, z: 0 };
      // Crashing vertical overhead slam down to ground!
      p.rUpperArm = { x: lerp(-2.75, -0.22, s), y: 0.22, z: -0.12 };
      p.rForearmX = lerp(-0.75, -0.10, s);
      p.rHandRot = { x: lerp(-0.28, 0.65, s), y: 0, z: 0 };
      p.lUpperArm = { x: lerp(-1.4, 0.55, s), y: 0.1, z: 0.42 };
      p.lForearmX = -0.78;
      p.lThighX = -0.82;
      p.lShinX = 1.02;
      p.rThighX = 0.45;
      p.rShinX = 0.62;
      p.squashX = 1 + Math.sin(u * Math.PI) * 0.10;
      p.squashY = 1 - Math.sin(u * Math.PI) * 0.09;
      p.trailAlpha = Math.sin(u * Math.PI);
    } else {
      const u = easeInOutSine((t - 0.58) / 0.42);
      const rec = blendPose3D(samplePose3D('attack', 0.579, eq, 2, false), samplePose3D('idle', 0, eq, 0, false), u);
      rec.trailAlpha = Math.max(0, 1 - (t - 0.58) / 0.12) * 0.45;
      return rec;
    }
    return p;
  }

  if (state === 'block') {
    const b = Math.sin(phase * TAU);
    // Low grounded medieval shield brace — left shoulder & shield angled squarely toward threat!
    p.pelvisY = 0.60 + b * 0.012;
    p.pelvisRot = { x: 0.14, y: -0.45, z: 0 };
    p.spineRot = { x: 0.14 + b * 0.015, y: -0.18, z: 0 };
    p.chestRot = { x: 0.08, y: -0.15, z: 0 };
    p.headRot = { x: -0.22, y: 0.68, z: 0 }; // eyes peer squarely over top rim of shield!

    p.lThighX = -0.62;
    p.lShinX = 0.84;
    p.lFootX = -0.22;
    p.rThighX = 0.36;
    p.rShinX = 0.54;
    p.rFootX = -0.35;

    // Left forearm raised squarely across chest so 3D round shield blocks incoming blows!
    p.lUpperArm = { x: -0.92 + b * 0.02, y: -0.58, z: 0.18 };
    p.lForearmX = -1.12;
    p.lHandRot = { x: 0, y: 0.25, z: 0 };

    // Right weapon arm coiled behind right hip ready to riposte!
    p.rUpperArm = { x: 0.38, y: 0.22, z: -0.42 };
    p.rForearmX = -0.92;
    p.rHandRot = { x: 0.22, y: 0, z: -0.25 };
    return p;
  }

  if (state === 'jump') {
    const t = clamp(phase, 0, 1);
    if (t < 0.16) {
      // Anticipation crouch
      const u = easeInOutSine(t / 0.16);
      p.pelvisY = lerp(0.70, 0.54, u);
      p.spineRot = { x: 0.28 * u, y: 0, z: 0 };
      p.headRot = { x: -0.22 * u, y: 0, z: 0 };
      p.lThighX = -0.78 * u;
      p.lShinX = 1.18 * u;
      p.rThighX = -0.65 * u;
      p.rShinX = 1.05 * u;
      p.lUpperArm = { x: 0.65 * u, y: 0, z: 0.24 };
      p.rUpperArm = { x: 0.65 * u, y: 0, z: -0.24 };
      p.squashX = lerp(1, 1.12, u);
      p.squashY = lerp(1, 0.88, u);
    } else if (t < 0.82) {
      const airU = (t - 0.16) / 0.66;
      const height = Math.sin(airU * Math.PI) * 1.12;
      const vy = Math.cos(airU * Math.PI);
      const launch = Math.max(0, 1 - airU * 4.5);

      p.pelvisY = 0.72 + height;
      p.squashX = 1 - launch * 0.08;
      p.squashY = 1 + launch * 0.11;

      if (doubleJumpFlip) {
        // Dead Cells mid-air forward somersault!
        const flipU = easeInOutSine(clamp(airU * 1.15, 0, 1));
        p.pelvisRot = { x: flipU * TAU, y: 0, z: 0 };
        p.spineRot = { x: 0.45, y: 0, z: 0 };
        p.headRot = { x: 0.35, y: 0, z: 0 };
        p.lThighX = -1.35;
        p.lShinX = 1.85;
        p.rThighX = -1.25;
        p.rShinX = 1.75;
        p.lUpperArm = { x: -0.85, y: 0, z: 0.32 };
        p.lForearmX = -1.35;
        p.rUpperArm = { x: -0.85, y: 0, z: -0.32 };
        p.rForearmX = -1.35;
      } else {
        const tuck = Math.sin(airU * Math.PI);
        p.pelvisRot = { x: 0.12 - vy * 0.16, y: 0.15, z: 0 };
        p.spineRot = { x: 0.14 - vy * 0.12, y: -0.1, z: 0 };
        p.headRot = { x: -0.18 + vy * 0.12, y: 0, z: 0 };
        p.lThighX = lerp(-0.25, -1.12, tuck);
        p.lShinX = lerp(0.35, 1.48, tuck);
        p.lFootX = 0.32;
        p.rThighX = lerp(0.35, -0.45, tuck);
        p.rShinX = lerp(0.45, 1.12, tuck);
        p.rFootX = 0.38;
        p.lUpperArm = { x: lerp(-1.25, -0.35, airU), y: -0.2, z: 0.48 };
        p.lForearmX = -0.85;
        p.rUpperArm = { x: lerp(-1.05, 0.25, airU), y: 0.1, z: -0.48 };
        p.rForearmX = -0.75;
      }
    } else {
      // Snappy landing compression squash
      const lu = (t - 0.82) / 0.18;
      const sq = Math.sin(lu * Math.PI);
      p.pelvisY = 0.70 - sq * 0.18;
      p.spineRot = { x: sq * 0.32, y: 0, z: 0 };
      p.headRot = { x: -sq * 0.24, y: 0, z: 0 };
      p.lThighX = -sq * 0.85;
      p.lShinX = sq * 1.25;
      p.rThighX = -sq * 0.65;
      p.rShinX = sq * 1.08;
      p.lUpperArm = { x: sq * 0.45, y: 0, z: 0.38 };
      p.rUpperArm = { x: sq * 0.45, y: 0, z: -0.38 };
      p.squashX = 1 + sq * 0.14;
      p.squashY = 1 - sq * 0.12;
    }
    return p;
  }

  if (state === 'dodge') {
    // TRUE 360° DEAD CELLS FORWARD TUCK-ROLL!
    const t = clamp(phase, 0, 1);
    const rollEnv = Math.sin(t * Math.PI);
    // Smooth fast acceleration into full 360° forward rotation
    const spin = easeInOutSine(clamp((t - 0.08) / 0.74, 0, 1)) * TAU;

    p.pelvisY = 0.70 - rollEnv * 0.28 + Math.sin(t * Math.PI) * 0.08;
    p.pelvisRot = { x: spin, y: 0, z: 0 };
    p.spineRot = { x: rollEnv * 0.65, y: 0, z: 0 };
    p.chestRot = { x: rollEnv * 0.42, y: 0, z: 0 };
    p.headRot = { x: rollEnv * 0.48, y: 0, z: 0 };

    // Tuck knees & arms tight during roll, uncoil explosively at exit!
    p.lThighX = -rollEnv * 1.48;
    p.lShinX = rollEnv * 1.95;
    p.rThighX = -rollEnv * 1.38;
    p.rShinX = rollEnv * 1.85;

    p.lUpperArm = { x: -rollEnv * 1.15, y: -0.25, z: 0.22 };
    p.lForearmX = -0.3 - rollEnv * 1.25;
    p.rUpperArm = { x: -rollEnv * 1.15, y: 0.25, z: -0.22 };
    p.rForearmX = -0.3 - rollEnv * 1.25;

    p.squashX = 1 + rollEnv * 0.08;
    p.squashY = 1 - rollEnv * 0.08;
    return p;
  }

  // HIT STAGGER
  const t = clamp(phase, 0, 1);
  const imp = t < 0.22 ? easeOutCubic(t / 0.22) : 1 - easeInOutSine((t - 0.22) / 0.78);
  const whip = t < 0.30 ? easeOutCubic(t / 0.30) : 1 - easeInOutSine((t - 0.30) / 0.70);

  p.pelvisY = 0.70 - imp * 0.08;
  p.pelvisZ = -imp * 0.22;
  p.pelvisRot = { x: -imp * 0.26, y: imp * 0.22, z: 0 };
  p.spineRot = { x: -imp * 0.36, y: 0, z: 0 };
  p.chestRot = { x: -imp * 0.24, y: 0, z: 0 };
  p.headRot = { x: -whip * 0.45, y: -whip * 0.25, z: 0 };
  p.lUpperArm = { x: -imp * 0.55, y: 0, z: 0.85 * imp };
  p.lForearmX = -0.65;
  p.rUpperArm = { x: -imp * 0.55, y: 0, z: -0.85 * imp };
  p.rForearmX = -0.65;
  p.lThighX = -imp * 0.45;
  p.lShinX = imp * 0.55;
  p.rThighX = imp * 0.22;
  p.rShinX = imp * 0.35;
  return p;
}

function applyPoseToBones(bones: HeroBones, p: Pose3D): void {
  bones.pelvis.position.set(0, p.pelvisY, p.pelvisZ);
  bones.pelvis.rotation.set(p.pelvisRot.x, p.pelvisRot.y, p.pelvisRot.z);

  bones.spine.rotation.set(p.spineRot.x, p.spineRot.y, p.spineRot.z);
  bones.chest.rotation.set(p.chestRot.x, p.chestRot.y, p.chestRot.z);
  bones.head.rotation.set(p.headRot.x, p.headRot.y, p.headRot.z);

  bones.leftUpperArm.rotation.set(p.lUpperArm.x, p.lUpperArm.y, p.lUpperArm.z);
  bones.leftForearm.rotation.set(p.lForearmX, 0, 0);
  bones.leftHand.rotation.set(p.lHandRot.x, p.lHandRot.y, p.lHandRot.z);

  bones.rightUpperArm.rotation.set(p.rUpperArm.x, p.rUpperArm.y, p.rUpperArm.z);
  bones.rightForearm.rotation.set(p.rForearmX, 0, 0);
  bones.rightHand.rotation.set(p.rHandRot.x, p.rHandRot.y, p.rHandRot.z);

  bones.leftThigh.rotation.set(p.lThighX, 0, p.lThighZ);
  bones.leftShin.rotation.set(p.lShinX, 0, 0);
  bones.leftFoot.rotation.set(p.lFootX, 0, 0);

  bones.rightThigh.rotation.set(p.rThighX, 0, p.rThighZ);
  bones.rightShin.rotation.set(p.rShinX, 0, 0);
  bones.rightFoot.rotation.set(p.rFootX, 0, 0);

  bones.root.scale.set(p.squashX, p.squashY, p.squashX);
}

export class HeroController3D {
  state: AnimState = 'walk';
  prevState: AnimState = 'idle';
  comboStep = 0;
  doubleJumpFlip = false;

  equipment: EquipmentConfig = {
    weapon: 'sword',
    shield: true,
    vest: true,
    cloak: true,
    hood: false,
  };

  time = 0;
  prevTime = 0;
  blendAlpha = 1;
  blendDuration = 0.12;
  playing = true;
  speed = 1.0;
  /**
   * The studio's show of a swing: a trail from the built-in rig's weapon, and sparks, shake and a
   * freeze on every swing. The game turns it off: its trail comes from the real blade, and only a
   * blow that lands on something is felt.
   */
  ownTrail = true;

  // Dead Cells style stepped-FPS option (0 = smooth 60 FPS Hades style, 14 = snappy Dead Cells stepped feel!)
  steppedFps = 0;
  private stepAccum = 0;

  // Hitstop micro-freeze timer (seconds) & camera shake intensity
  hitstopTimer = 0;
  cameraShake = 0;

  // World transform
  pos = new THREE.Vector3(0, 0, 0);
  yaw = Math.PI * 0.24; // facing 3/4 front-right by default!
  targetYaw = Math.PI * 0.24;
  vel = new THREE.Vector3(0, 0, 0);

  private readonly bellSpringX = new Spring1D(0, 85, 5.5);
  private readonly bellSpringZ = new Spring1D(0, 85, 5.5);
  private readonly prevTipWorld = new THREE.Vector3();
  private readonly tipWorld = new THREE.Vector3();
  private readonly baseWorld = new THREE.Vector3();
  private readonly extraWind = new THREE.Vector3();
  private hasPrevTip = false;

  constructor(
    readonly hero: HeroRig3D,
    readonly slashRibbon: SlashRibbon3D,
    readonly particles: Particles3D
  ) {
    this.hero.applyEquipment(this.equipment);
  }

  setState(next: AnimState, forceRestart = false, blendSec = 0.11): void {
    if (next === 'attack') {
      // Chain 3-hit Dead Cells melee combo!
      if (this.state === 'attack' && this.time > 0.36) {
        this.comboStep = (this.comboStep + 1) % 3;
      } else if (forceRestart && this.state === 'attack') {
        this.comboStep = (this.comboStep + 1) % 3;
      } else if (this.state !== 'attack') {
        this.comboStep = 0;
      }
      this.slashRibbon.clear();
    }

    if (next === 'jump') {
      if (this.state === 'jump' && this.time > 0.18 && this.time < 0.72 && !this.doubleJumpFlip) {
        // Trigger mid-air double jump forward flip!
        this.doubleJumpFlip = true;
        this.time = 0.18;
        this.particles.spawnShockRing(this.pos.x, this.pos.y + 0.5, this.pos.z, 0x62e3c8);
        return;
      }
      this.doubleJumpFlip = false;
    }

    if (next === this.state && !forceRestart) return;

    this.prevState = this.state;
    this.prevTime = this.time;
    this.state = next;
    this.time = 0;
    this.blendDuration = Math.max(0.01, blendSec);
    this.blendAlpha = 0;
  }

  setNormalizedTime(t: number): void {
    this.time = clamp(t, 0, 0.9999);
    this.blendAlpha = 1;
    this.applyCurrentPose(0.016, false);
  }

  update(dt: number, autoReturnToIdle: boolean): void {
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 6.5);
    }

    // Crisp hitstop impact freeze for Dead Cells punch!
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.particles.update(dt * 0.25);
      return;
    }

    // Smooth 360° character turning
    let yawDiff = ((this.targetYaw - this.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
    if (yawDiff < -Math.PI) yawDiff += TAU;
    this.yaw += yawDiff * (1 - Math.exp(-15 * dt));

    this.hero.group.position.copy(this.pos);
    this.hero.group.rotation.y = this.yaw;

    const clip = ANIM_CLIPS_3D[this.state];
    const scaledDt = dt * this.speed;

    if (this.playing) {
      const prevPhase = this.time;
      this.time += scaledDt / clip.duration;

      if (clip.loop) {
        this.time = ((this.time % 1) + 1) % 1;
      } else if (this.time >= 1) {
        if (autoReturnToIdle) {
          this.doubleJumpFlip = false;
          this.setState('idle', false, 0.12);
        } else {
          // Showcase loop: auto-cycle through all 3 combo hits!
          if (this.state === 'attack') {
            this.comboStep = (this.comboStep + 1) % 3;
            this.slashRibbon.clear();
          }
          this.time = this.time % 1;
        }
      }

      const prevClip = ANIM_CLIPS_3D[this.prevState];
      this.prevTime = (this.prevTime + scaledDt / prevClip.duration) % 1;

      if (this.blendAlpha < 1) {
        this.blendAlpha = clamp(this.blendAlpha + dt / this.blendDuration, 0, 1);
      }

      this.triggerEvents(prevPhase, this.time);
    }

    // Optional Dead Cells stepped frame cadence (e.g. 14 FPS)
    let shouldEvaluatePose = true;
    if (this.playing && this.steppedFps > 0) {
      this.stepAccum += dt;
      const stepPeriod = 1 / this.steppedFps;
      if (this.stepAccum < stepPeriod) {
        shouldEvaluatePose = false;
      } else {
        this.stepAccum %= stepPeriod;
      }
    }

    if (shouldEvaluatePose) {
      this.applyCurrentPose(dt, this.playing);
    }

    // Step real-time 3D Verlet cloth cape every frame (always silky smooth!)
    const forwardDir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const syntheticRunWind =
      this.state === 'run' ? -9.5 : this.state === 'walk' ? -4.2 : this.state === 'dodge' ? -12 : -0.8;
    this.extraWind
      .copy(forwardDir)
      .multiplyScalar(syntheticRunWind)
      .addScaledVector(this.vel, -1.6);

    this.hero.clothCape.update(
      dt,
      this.hero.bones.chest,
      this.hero.bones.pelvis,
      this.extraWind
    );

    this.slashRibbon.update(dt, this.equipment.weapon);
    this.particles.update(dt);
  }

  private applyCurrentPose(dt: number, recordTrail: boolean): void {
    const curr = samplePose3D(this.state, this.time, this.equipment, this.comboStep, this.doubleJumpFlip);
    let finalPose = curr;
    if (this.blendAlpha < 1) {
      const prev = samplePose3D(this.prevState, this.prevTime, this.equipment, this.comboStep, false);
      const sm = this.blendAlpha * this.blendAlpha * (3 - 2 * this.blendAlpha);
      finalPose = blendPose3D(prev, curr, sm);
    }

    applyPoseToBones(this.hero.bones, finalPose);
    this.hero.group.updateMatrixWorld(true);

    // Measure live world weapon tip & base for ribbon smear & bell physics
    this.hero.weaponTipMarker.getWorldPosition(this.tipWorld);
    this.hero.weaponBaseMarker.getWorldPosition(this.baseWorld);

    // Keep hanging brass bell oriented vertically downward under world gravity + pendulum inertia!
    if (this.equipment.weapon === 'staff') {
      const parentQuat = new THREE.Quaternion();
      this.hero.bellPivot.parent!.getWorldQuaternion(parentQuat);
      // Cancel parent's tilt so bell hangs straight down along world -Y, then add spring swing!
      this.hero.bellPivot.quaternion.copy(parentQuat).invert();
      if (this.hasPrevTip && dt > 0.0001) {
        const accelX = clamp((this.tipWorld.x - this.prevTipWorld.x) / dt, -8, 8);
        const accelZ = clamp((this.tipWorld.z - this.prevTipWorld.z) / dt, -8, 8);
        const bx = this.bellSpringX.step(clamp(-accelZ * 0.14, -0.65, 0.65), dt);
        const bz = this.bellSpringZ.step(clamp(accelX * 0.14, -0.65, 0.65), dt);
        const swingQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(bx, 0, bz));
        this.hero.bellPivot.quaternion.multiply(swingQ);
      }
    }
    this.prevTipWorld.copy(this.tipWorld);
    this.hasPrevTip = true;

    if (this.ownTrail && recordTrail) {
      if (finalPose.trailAlpha > 0.06 && this.equipment.weapon !== 'none') {
        this.slashRibbon.pushSample(this.tipWorld, this.baseWorld, finalPose.trailAlpha);
      }
    } else if (this.ownTrail && finalPose.trailAlpha > 0.05 && this.equipment.weapon !== 'none') {
      // Smooth 22-segment curved 3D slash crescent when paused/scrubbed on an attack frame!
      const samples: Array<{ tip: THREE.Vector3; base: THREE.Vector3; alpha: number; age: number }> = [];
      const count = 22;
      for (let i = count; i >= 0; i--) {
        const st = clamp(this.time - i * 0.009, 0, 1);
        const sp = samplePose3D(this.state, st, this.equipment, this.comboStep, this.doubleJumpFlip);
        applyPoseToBones(this.hero.bones, sp);
        this.hero.group.updateMatrixWorld(true);
        const tip = new THREE.Vector3();
        const base = new THREE.Vector3();
        this.hero.weaponTipMarker.getWorldPosition(tip);
        this.hero.weaponBaseMarker.getWorldPosition(base);
        samples.push({ tip, base, alpha: finalPose.trailAlpha, age: (i / count) * 0.14 });
      }
      // Restore current pose
      applyPoseToBones(this.hero.bones, finalPose);
      this.hero.group.updateMatrixWorld(true);
      this.slashRibbon.setSamplesDirect(samples, this.equipment.weapon);
    } else if (this.ownTrail) {
      this.slashRibbon.clear();
    }
  }

  private triggerEvents(prevPhase: number, currPhase: number): void {
    const crossed = (th: number) =>
      (prevPhase < th && currPhase >= th) ||
      (prevPhase > currPhase && (prevPhase < th || currPhase >= th));

    if (this.state === 'walk' || this.state === 'run') {
      if (crossed(0.04) || crossed(0.54)) {
        this.particles.spawnDust(this.pos.x, this.pos.y, this.pos.z, this.state === 'run' ? 5 : 2, this.state === 'run' ? 1.15 : 0.7);
      }
    }

    if (this.state === 'jump') {
      if (crossed(0.17)) this.particles.spawnDust(this.pos.x, this.pos.y, this.pos.z, 7, 1.25);
      if (crossed(0.83)) {
        this.particles.spawnDust(this.pos.x, this.pos.y, this.pos.z, 9, 1.45);
        this.particles.spawnShockRing(this.pos.x, this.pos.y, this.pos.z, 0xd6c7ad);
      }
    }

    if (this.state === 'dodge' && (crossed(0.12) || crossed(0.76))) {
      this.particles.spawnDust(this.pos.x, this.pos.y, this.pos.z, 7, 1.3);
    }

    if (this.ownTrail && this.state === 'attack' && crossed(0.41)) {
      this.hero.weaponTipMarker.getWorldPosition(this.tipWorld);
      if (this.equipment.weapon === 'staff') {
        this.particles.spawnShockRing(this.tipWorld.x, this.tipWorld.y, this.tipWorld.z, 0x62e3c8);
        this.particles.spawnSparks(this.tipWorld, 10, 0x7efce0);
      } else if (this.equipment.weapon !== 'none') {
        this.particles.spawnSparks(this.tipWorld, this.comboStep === 2 ? 14 : 8, 0xffe49e);
      }
      if (this.comboStep === 2) {
        this.particles.spawnShockRing(this.pos.x, this.pos.y, this.pos.z, 0xfbbf24);
        this.hitstopTimer = 0.045; // Dead Cells weighty finisher hitstop!
        this.cameraShake = 0.35;
      } else {
        this.cameraShake = 0.14;
      }
    }
  }
}
