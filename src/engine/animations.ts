import {
  clamp,
  easeInCubic,
  easeInOutSine,
  easeOutBack,
  easeOutCubic,
  lerp,
  smoothstep,
  TAU,
} from './math';
import { RIG_METRICS } from './rigConfig';
import type { AnimState, CharacterPose, EquipmentConfig } from './types';

export interface AnimClipMeta {
  state: AnimState;
  label: string;
  duration: number; // seconds per cycle / clip
  loop: boolean;
}

export const ANIM_CLIPS: Record<AnimState, AnimClipMeta> = {
  idle: { state: 'idle', label: 'Idle', duration: 2.6, loop: true },
  walk: { state: 'walk', label: 'Walk', duration: 0.84, loop: true },
  run: { state: 'run', label: 'Run', duration: 0.56, loop: true },
  attack: { state: 'attack', label: 'Attack', duration: 0.52, loop: false },
  block: { state: 'block', label: 'Block', duration: 1.6, loop: true },
  jump: { state: 'jump', label: 'Jump', duration: 0.86, loop: false },
  dodge: { state: 'dodge', label: 'Dodge', duration: 0.52, loop: false },
  hit: { state: 'hit', label: 'Hit', duration: 0.44, loop: false },
};

export function createNeutralPose(): CharacterPose {
  return {
    pelvisX: 0,
    pelvisY: 0,
    pelvisRot: 0,
    torsoRot: 0,
    torsoScaleX: 1,
    torsoScaleY: 1,
    headRot: 0,
    headOffsetX: 0,
    headOffsetY: 0,
    nearFootX: RIG_METRICS.nearFootRestX,
    nearFootY: 0,
    nearFootRot: 0,
    farFootX: RIG_METRICS.farFootRestX,
    farFootY: 0,
    farFootRot: 0,
    nearUpperArmRot: -0.08,
    nearForearmBend: 0.22,
    nearHandRot: 0.05,
    farUpperArmRot: 0.14,
    farForearmBend: 0.26,
    farHandRot: 0.04,
    weaponExtraRot: 0,
    weaponTrailAlpha: 0,
    shieldGuard: 0,
    cloakSway: 0,
    bodySquashX: 1,
    bodySquashY: 1,
    airHeight: 0,
  };
}

export function blendPoses(a: CharacterPose, b: CharacterPose, t: number): CharacterPose {
  const k = clamp(t, 0, 1);
  return {
    pelvisX: lerp(a.pelvisX, b.pelvisX, k),
    pelvisY: lerp(a.pelvisY, b.pelvisY, k),
    pelvisRot: lerp(a.pelvisRot, b.pelvisRot, k),
    torsoRot: lerp(a.torsoRot, b.torsoRot, k),
    torsoScaleX: lerp(a.torsoScaleX, b.torsoScaleX, k),
    torsoScaleY: lerp(a.torsoScaleY, b.torsoScaleY, k),
    headRot: lerp(a.headRot, b.headRot, k),
    headOffsetX: lerp(a.headOffsetX, b.headOffsetX, k),
    headOffsetY: lerp(a.headOffsetY, b.headOffsetY, k),
    nearFootX: lerp(a.nearFootX, b.nearFootX, k),
    nearFootY: lerp(a.nearFootY, b.nearFootY, k),
    nearFootRot: lerp(a.nearFootRot, b.nearFootRot, k),
    farFootX: lerp(a.farFootX, b.farFootX, k),
    farFootY: lerp(a.farFootY, b.farFootY, k),
    farFootRot: lerp(a.farFootRot, b.farFootRot, k),
    nearUpperArmRot: lerp(a.nearUpperArmRot, b.nearUpperArmRot, k),
    nearForearmBend: lerp(a.nearForearmBend, b.nearForearmBend, k),
    nearHandRot: lerp(a.nearHandRot, b.nearHandRot, k),
    farUpperArmRot: lerp(a.farUpperArmRot, b.farUpperArmRot, k),
    farForearmBend: lerp(a.farForearmBend, b.farForearmBend, k),
    farHandRot: lerp(a.farHandRot, b.farHandRot, k),
    weaponExtraRot: lerp(a.weaponExtraRot, b.weaponExtraRot, k),
    weaponTrailAlpha: lerp(a.weaponTrailAlpha, b.weaponTrailAlpha, k),
    shieldGuard: lerp(a.shieldGuard, b.shieldGuard, k),
    cloakSway: lerp(a.cloakSway, b.cloakSway, k),
    bodySquashX: lerp(a.bodySquashX, b.bodySquashX, k),
    bodySquashY: lerp(a.bodySquashY, b.bodySquashY, k),
    airHeight: lerp(a.airHeight, b.airHeight, k),
  };
}

/**
 * Compute grounded stride trajectory for a single foot (phase in [0, 1)).
 * [0.00 .. 0.50]: stance phase — foot stays locked to ground y=0 sweeping backward smoothly
 * [0.50 .. 1.00]: swing phase  — foot lifts in a curved arc and sweeps forward with realistic boot roll
 */
function sampleFootGait(
  phase: number,
  strideHalf: number,
  liftHeight: number,
  centerX: number,
  isRun: boolean
): { x: number; y: number; rot: number } {
  const p = ((phase % 1) + 1) % 1;
  const stanceEnd = isRun ? 0.42 : 0.52;

  if (p < stanceEnd) {
    // Stance (grounded): sweeps linearly from +strideHalf (contact) to -strideHalf (push-off)
    const u = p / stanceEnd;
    const x = centerX + lerp(strideHalf, -strideHalf, u);
    // Heel strike at start, flat midstance, toe push-off at end
    let rot = 0;
    if (u < 0.16) {
      // Heel strike: toe slightly angled up (-rot in screen coords pitches toe up!)
      rot = lerp(-0.18, 0, easeOutCubic(u / 0.16));
    } else if (u > 0.72) {
      // Toe push-off: heel lifts, boot pitches forward (+rot tilts toe down/heel up)
      const pushU = (u - 0.72) / 0.28;
      rot = lerp(0, isRun ? 0.34 : 0.22, easeInCubic(pushU));
    }
    const y = u > 0.85 ? -lerp(0, isRun ? 5 : 2, (u - 0.85) / 0.15) : 0;
    return { x, y, rot };
  } else {
    // Swing phase (airborne): lifts & accelerates smoothly forward
    const u = (p - stanceEnd) / (1 - stanceEnd);
    const sweep = easeInOutSine(u);
    const x = centerX + lerp(-strideHalf, strideHalf, sweep);
    // Asymmetric arc: rises quickly after toe-off, descends gracefully into heel contact
    const liftShape = Math.sin(Math.pow(u, 0.86) * Math.PI);
    const y = -liftHeight * liftShape;
    // Boot angle: trails toe-down during early lift, then dorsiflexes toe-up ready for heel strike
    let rot: number;
    if (u < 0.45) {
      rot = lerp(isRun ? 0.34 : 0.22, isRun ? 0.24 : 0.14, u / 0.45);
    } else {
      rot = lerp(isRun ? 0.24 : 0.14, -0.18, smoothstep(0.45, 1.0, u));
    }
    return { x, y, rot };
  }
}

function sampleIdle(phase: number, eq: EquipmentConfig): CharacterPose {
  const p = createNeutralPose();
  const breath = Math.sin(phase * TAU);
  const breathLag = Math.sin((phase - 0.12) * TAU);
  const weightShift = Math.sin(phase * TAU * 0.5);

  const hasWeapon = eq.weapon !== 'none';
  const hasShield = eq.shield;

  p.pelvisX = weightShift * 2.2;
  p.pelvisY = 3 + breath * 2.2;
  p.pelvisRot = weightShift * 0.018;

  // Breathing expands chest subtly and shifts torso angle
  p.torsoRot = 0.02 + breath * 0.022;
  p.torsoScaleX = 1 - breath * 0.012;
  p.torsoScaleY = 1 + breath * 0.022;

  // Head counter-balances breathing with subtle living gaze bob
  p.headRot = -0.015 - breathLag * 0.028;
  p.headOffsetY = breath * -1.2;

  // Grounded athletic stance
  p.nearFootX = RIG_METRICS.nearFootRestX - 4;
  p.farFootX = RIG_METRICS.farFootRestX + 5;
  p.nearFootY = 0;
  p.farFootY = 0;

  // Arms breathe naturally with slight weapon poise
  if (hasWeapon) {
    const isStaff = eq.weapon === 'staff';
    p.nearUpperArmRot = (isStaff ? 0.14 : -0.12) + breathLag * 0.035;
    p.nearForearmBend = (isStaff ? 0.62 : 0.48) + breath * 0.04;
    p.nearHandRot = (isStaff ? -0.1 : 0.08) + breathLag * 0.03;
    p.weaponExtraRot = isStaff ? -0.25 : 0.05;
  } else {
    p.nearUpperArmRot = -0.10 + breathLag * 0.03;
    p.nearForearmBend = 0.24 + breath * 0.03;
    p.nearHandRot = 0.04;
  }

  if (hasShield) {
    p.farUpperArmRot = 0.22 + breathLag * 0.03;
    p.farForearmBend = 0.62 + breath * 0.035;
    p.farHandRot = 0.06;
    p.shieldGuard = 0.28;
  } else {
    p.farUpperArmRot = 0.14 + breathLag * 0.03;
    p.farForearmBend = 0.28 + breath * 0.03;
    p.farHandRot = 0.02;
  }

  p.cloakSway = -0.02 + breathLag * 0.035;
  return p;
}

function sampleWalk(phase: number, eq: EquipmentConfig): CharacterPose {
  const p = createNeutralPose();
  const strideHalf = 52;
  const liftHeight = 23;

  const nearFoot = sampleFootGait(phase, strideHalf, liftHeight, -2, false);
  const farFoot = sampleFootGait(phase + 0.5, strideHalf, liftHeight, 4, false);

  p.nearFootX = nearFoot.x;
  p.nearFootY = nearFoot.y;
  p.nearFootRot = nearFoot.rot;
  p.farFootX = farFoot.x;
  p.farFootY = farFoot.y;
  p.farFootRot = farFoot.rot;

  // Classic double-frequency vertical bounce: lowest at contact/down, highest at passing (straightens stance knee!)
  const bob = Math.cos((phase - 0.06) * TAU * 2);
  p.pelvisY = 2 + bob * 6.5;
  p.pelvisX = Math.sin(phase * TAU * 2) * 2.5;
  p.pelvisRot = Math.sin(phase * TAU) * 0.045;

  // Forward walk lean + counter-bounce torso tilt
  const torsoBounce = Math.cos((phase - 0.15) * TAU * 2);
  p.torsoRot = 0.075 + torsoBounce * 0.028;
  p.torsoScaleY = 1 - bob * 0.015;
  p.torsoScaleX = 1 + bob * 0.012;

  // Head stabilizes horizon (counter-rotates against torso bob with slight lag)
  const headLag = Math.cos((phase - 0.22) * TAU * 2);
  p.headRot = -0.055 - headLag * 0.032;
  p.headOffsetY = headLag * 1.5;

  // Natural counter-swinging arms (opposite to same-side leg) with pendulum elbow lag!
  // Near leg is forward around phase 0.0 -> so near arm swings BACK at phase 0.0, FORWARD at phase 0.5
  const armWave = -Math.cos(phase * TAU);
  const armWaveLag = -Math.cos((phase - 0.12) * TAU);
  const wristLag = -Math.cos((phase - 0.20) * TAU);

  const hasWeapon = eq.weapon !== 'none';
  if (hasWeapon) {
    const isStaff = eq.weapon === 'staff';
    const swingAmp = isStaff ? 0.22 : 0.34;
    p.nearUpperArmRot = (isStaff ? 0.12 : -0.04) + armWave * swingAmp;
    p.nearForearmBend = (isStaff ? 0.62 : 0.45) + Math.max(0, armWaveLag) * 0.24 + armWaveLag * 0.12;
    p.nearHandRot = wristLag * 0.08;
    p.weaponExtraRot = isStaff ? -0.22 - armWaveLag * 0.14 : 0.08 - armWaveLag * 0.12;
  } else {
    p.nearUpperArmRot = 0.02 + armWave * 0.48;
    p.nearForearmBend = 0.30 + (armWaveLag * 0.5 + 0.5) * 0.36;
    p.nearHandRot = wristLag * 0.10;
  }

  // Far arm swings opposite to near arm
  const farWave = -armWave;
  const farWaveLag = -armWaveLag;
  if (eq.shield) {
    p.farUpperArmRot = 0.18 + farWave * 0.24;
    p.farForearmBend = 0.60 + farWaveLag * 0.16;
    p.farHandRot = 0.05;
    p.shieldGuard = 0.25;
  } else {
    p.farUpperArmRot = 0.06 + farWave * 0.46;
    p.farForearmBend = 0.32 + (farWaveLag * 0.5 + 0.5) * 0.36;
    p.farHandRot = -wristLag * 0.10;
  }

  // Cloak trails slightly behind motion and ripples with each step
  p.cloakSway = -0.14 + Math.sin((phase - 0.18) * TAU * 2) * 0.07;
  return p;
}

function sampleRun(phase: number, eq: EquipmentConfig): CharacterPose {
  const p = createNeutralPose();
  const strideHalf = 52;
  const liftHeight = 36;

  const nearFoot = sampleFootGait(phase, strideHalf, liftHeight, -4, true);
  const farFoot = sampleFootGait(phase + 0.5, strideHalf, liftHeight, 4, true);

  p.nearFootX = nearFoot.x;
  p.nearFootY = nearFoot.y;
  p.nearFootRot = nearFoot.rot;
  p.farFootX = farFoot.x;
  p.farFootY = farFoot.y;
  p.farFootRot = farFoot.rot;

  // Pronounced athletic run bounce with flight apex
  const bob = Math.cos((phase - 0.06) * TAU * 2);
  p.pelvisY = 10 + bob * 11;
  p.pelvisX = 4 + Math.sin(phase * TAU * 2) * 3.5;
  p.pelvisRot = 0.06 + Math.sin(phase * TAU) * 0.07;

  // Dynamic forward sprint lean
  const torsoLag = Math.cos((phase - 0.14) * TAU * 2);
  p.torsoRot = 0.22 + torsoLag * 0.045;
  p.torsoScaleY = 1 - bob * 0.025;
  p.torsoScaleX = 1 + bob * 0.02;

  // Eyes locked ahead
  const headLag = Math.cos((phase - 0.20) * TAU * 2);
  p.headRot = -0.17 - headLag * 0.04;
  p.headOffsetX = 3;
  p.headOffsetY = headLag * 2;

  // Energetic pumping arms (deep elbow bend)
  const armWave = -Math.cos(phase * TAU);
  const armLag = -Math.cos((phase - 0.12) * TAU);
  const hasWeapon = eq.weapon !== 'none';

  if (hasWeapon) {
    const isStaff = eq.weapon === 'staff';
    p.nearUpperArmRot = (isStaff ? -0.08 : -0.22) + armWave * (isStaff ? 0.36 : 0.52);
    p.nearForearmBend = (isStaff ? 0.85 : 0.72) + armLag * 0.25;
    p.nearHandRot = armLag * 0.12;
    p.weaponExtraRot = isStaff ? -0.45 : -0.30 - armLag * 0.15;
  } else {
    p.nearUpperArmRot = 0.04 + armWave * 0.78;
    p.nearForearmBend = 0.95 + (armLag * 0.5 + 0.5) * 0.45;
    p.nearHandRot = armLag * 0.14;
  }

  const farWave = -armWave;
  const farLag = -armLag;
  if (eq.shield) {
    p.farUpperArmRot = 0.24 + farWave * 0.35;
    p.farForearmBend = 0.88 + farLag * 0.2;
    p.shieldGuard = 0.35;
  } else {
    p.farUpperArmRot = 0.08 + farWave * 0.76;
    p.farForearmBend = 0.95 + (farLag * 0.5 + 0.5) * 0.45;
  }

  // Cloak streams dramatically backward during sprint!
  p.cloakSway = -0.34 + Math.sin((phase - 0.16) * TAU * 2) * 0.10;
  return p;
}

function sampleAttack(phase: number, eq: EquipmentConfig): CharacterPose {
  const p = sampleIdle(0, eq);
  const t = clamp(phase, 0, 1);
  const weapon = eq.weapon;

  // 3-phase combat timing:
  //   0.00 .. 0.28 : Anticipation / Wind-up (coil back, crouch slightly, raise weapon)
  //   0.28 .. 0.54 : Explosive Strike / Slash (snap forward, torso lunge, max weapon arc & smear)
  //   0.54 .. 1.00 : Follow-through & Elastic Recovery
  if (weapon === 'sword' || weapon === 'staff') {
    const isStaff = weapon === 'staff';
    if (t < 0.30) {
      // Wind-up: coil back, raise weapon high over shoulder
      const u = easeOutCubic(t / 0.30);
      p.pelvisX = lerp(0, -10, u);
      p.pelvisY = lerp(3, 12, u);
      p.pelvisRot = lerp(0, -0.08, u);
      p.torsoRot = lerp(0.02, -0.24, u);
      p.torsoScaleY = lerp(1, 0.96, u);
      p.headRot = lerp(0, 0.14, u);
      p.nearFootX = lerp(-22, -32, u);
      p.farFootX = lerp(25, 18, u);
      // Raise sword/staff high behind head
      p.nearUpperArmRot = lerp(-0.1, isStaff ? -1.45 : -1.65, u);
      p.nearForearmBend = lerp(0.45, isStaff ? 1.15 : 1.35, u);
      p.nearHandRot = lerp(0, -0.35, u);
      p.weaponExtraRot = lerp(0.05, -0.55, u);
      // Counter-balance offhand forward
      p.farUpperArmRot = lerp(0.2, 0.72, u);
      p.farForearmBend = lerp(0.5, 0.95, u);
      p.shieldGuard = eq.shield ? lerp(0.28, 0.62, u) : 0;
      p.cloakSway = lerp(-0.02, 0.18, u);
    } else if (t < 0.56) {
      // EXPLOSIVE CLEAVE! Fast snappy easeOutExpo arc
      const u = (t - 0.30) / 0.26;
      const snap = easeOutCubic(Math.min(1, u * 1.15));
      p.pelvisX = lerp(-10, 22, snap);
      p.pelvisY = lerp(12, 16, snap);
      p.pelvisRot = lerp(-0.08, 0.12, snap);
      p.torsoRot = lerp(-0.24, 0.34, snap);
      p.torsoScaleX = 1 + Math.sin(u * Math.PI) * 0.05;
      p.torsoScaleY = 1 - Math.sin(u * Math.PI) * 0.04;
      p.headRot = lerp(0.14, -0.22, snap);
      // Front foot steps decisively forward into lunge
      p.nearFootX = lerp(-32, -30, snap);
      p.farFootX = lerp(18, 48, easeOutCubic(u));
      p.farFootY = -Math.sin(u * Math.PI) * 14;
      p.farFootRot = Math.sin(u * Math.PI) * -0.14;
      // Whip arm from high-back through overhead to low-forward follow-through!
      p.nearUpperArmRot = lerp(isStaff ? -1.45 : -1.65, 1.38, snap);
      p.nearForearmBend = lerp(isStaff ? 1.15 : 1.35, 0.16, snap);
      p.nearHandRot = lerp(-0.35, 0.32, snap);
      p.weaponExtraRot = lerp(-0.55, 0.65, snap);
      p.weaponTrailAlpha = Math.sin(u * Math.PI) * 1.0;
      // Offhand pulls back for torque
      p.farUpperArmRot = lerp(0.72, -0.32, snap);
      p.farForearmBend = lerp(0.95, 0.78, snap);
      p.shieldGuard = eq.shield ? lerp(0.62, 0.35, snap) : 0;
      p.cloakSway = lerp(0.18, -0.48, snap);
    } else {
      // Smooth elastic recovery back to ready stance
      const u = easeInOutSine((t - 0.56) / 0.44);
      const impact = sampleAttack(0.559, eq);
      const rest = sampleIdle(0, eq);
      const rec = blendPoses(impact, rest, u);
      rec.weaponTrailAlpha = Math.max(0, 1 - (t - 0.56) / 0.14) * 0.5;
      return rec;
    }
    return p;
  }

  if (weapon === 'dagger') {
    // Fast agile lunging slash-stab
    if (t < 0.22) {
      const u = easeOutCubic(t / 0.22);
      p.pelvisX = lerp(0, -8, u);
      p.pelvisY = lerp(3, 14, u);
      p.torsoRot = lerp(0.02, -0.14, u);
      p.headRot = lerp(0, 0.08, u);
      p.nearFootX = lerp(-22, -30, u);
      p.farFootX = lerp(25, 22, u);
      p.nearUpperArmRot = lerp(-0.1, -0.82, u);
      p.nearForearmBend = lerp(0.45, 1.55, u);
      p.weaponExtraRot = lerp(0.05, 0.65, u);
      p.cloakSway = lerp(-0.02, 0.14, u);
    } else if (t < 0.50) {
      const u = (t - 0.22) / 0.28;
      const snap = easeOutBack(u, 1.2);
      p.pelvisX = lerp(-8, 24, clamp(snap, 0, 1.1));
      p.pelvisY = lerp(14, 17, u);
      p.torsoRot = lerp(-0.14, 0.36, clamp(snap, 0, 1.08));
      p.headRot = lerp(0.08, -0.26, clamp(snap, 0, 1));
      p.nearFootX = -30;
      p.farFootX = lerp(22, 46, easeOutCubic(u));
      p.farFootY = -Math.sin(u * Math.PI) * 10;
      p.nearUpperArmRot = lerp(-0.82, 1.52, clamp(snap, 0, 1.05));
      p.nearForearmBend = lerp(1.55, 0.08, clamp(snap, 0, 1));
      p.nearHandRot = lerp(-0.1, 0.28, u);
      p.weaponExtraRot = lerp(0.65, 0.92, clamp(snap, 0, 1));
      p.weaponTrailAlpha = Math.sin(u * Math.PI);
      p.farUpperArmRot = lerp(0.3, -0.45, u);
      p.cloakSway = lerp(0.14, -0.44, u);
    } else {
      const u = easeInOutSine((t - 0.50) / 0.50);
      const peak = sampleAttack(0.499, eq);
      const rest = sampleIdle(0, eq);
      const rec = blendPoses(peak, rest, u);
      rec.weaponTrailAlpha = Math.max(0, 1 - (t - 0.50) / 0.12) * 0.4;
      return rec;
    }
    return p;
  }

  // Unarmed snappy punch strike
  if (t < 0.24) {
    const u = easeOutCubic(t / 0.24);
    p.pelvisX = lerp(0, -7, u);
    p.pelvisY = lerp(3, 11, u);
    p.torsoRot = lerp(0.02, -0.16, u);
    p.nearUpperArmRot = lerp(-0.1, -0.75, u);
    p.nearForearmBend = lerp(0.24, 1.65, u);
    p.farUpperArmRot = lerp(0.14, 0.68, u);
    p.farForearmBend = lerp(0.28, 1.25, u);
  } else if (t < 0.52) {
    const u = (t - 0.24) / 0.28;
    const snap = easeOutCubic(u);
    p.pelvisX = lerp(-7, 18, snap);
    p.pelvisY = lerp(11, 14, snap);
    p.torsoRot = lerp(-0.16, 0.28, snap);
    p.headRot = lerp(0.08, -0.18, snap);
    p.farFootX = lerp(25, 42, snap);
    p.nearUpperArmRot = lerp(-0.75, 1.48, snap);
    p.nearForearmBend = lerp(1.65, 0.08, snap);
    p.farUpperArmRot = lerp(0.68, -0.35, snap);
    p.farForearmBend = lerp(1.25, 1.35, snap);
    p.cloakSway = lerp(0.1, -0.32, snap);
  } else {
    const u = easeInOutSine((t - 0.52) / 0.48);
    return blendPoses(sampleAttack(0.519, eq), sampleIdle(0, eq), u);
  }
  return p;
}

function sampleBlock(phase: number, eq: EquipmentConfig): CharacterPose {
  const p = createNeutralPose();
  const breath = Math.sin(phase * TAU);

  // Low, planted defensive brace
  p.pelvisX = -6;
  p.pelvisY = 18 + breath * 1.8;
  p.pelvisRot = -0.04;
  p.torsoRot = 0.14 + breath * 0.015;
  p.torsoScaleY = 0.97 + breath * 0.015;
  p.headRot = -0.12 - breath * 0.015;
  p.headOffsetY = 2;

  // Wide solid stance
  p.nearFootX = -32;
  p.farFootX = 34;

  // Shield arm thrust forward cleanly behind shield boss
  p.farUpperArmRot = 0.58 + breath * 0.02;
  p.farForearmBend = 0.92 + breath * 0.02;
  p.farHandRot = 0.05;
  p.shieldGuard = eq.shield ? 1.0 : 0.0;

  // Weapon arm coiled back-left ready to counter-strike — completely clear of both shield and face!
  if (eq.weapon !== 'none') {
    p.nearUpperArmRot = -0.56 + breath * 0.02;
    p.nearForearmBend = 0.58 + breath * 0.025;
    p.nearHandRot = -0.25;
    p.weaponExtraRot = eq.weapon === 'staff' ? -1.18 : -1.36;
  } else {
    p.nearUpperArmRot = 0.42 + breath * 0.02;
    p.nearForearmBend = 1.55;
  }

  p.cloakSway = -0.10 + breath * 0.03;
  return p;
}

function sampleJump(phase: number, eq: EquipmentConfig): CharacterPose {
  const p = createNeutralPose();
  const t = clamp(phase, 0, 1);

  // 0.00..0.18: Anticipation crouch
  // 0.18..0.52: Ascent stretch -> apex tuck
  // 0.52..0.82: Descent reach for ground
  // 0.82..1.00: Landing compression squash -> recover
  if (t < 0.18) {
    const u = easeInOutSine(t / 0.18);
    p.pelvisY = lerp(3, 28, u);
    p.torsoRot = lerp(0.02, 0.24, u);
    p.headRot = lerp(0, -0.16, u);
    p.nearFootX = -20;
    p.farFootX = 22;
    p.nearUpperArmRot = lerp(-0.1, -0.65, u);
    p.nearForearmBend = lerp(0.3, 0.7, u);
    p.farUpperArmRot = lerp(0.14, -0.45, u);
    p.farForearmBend = lerp(0.3, 0.6, u);
    p.bodySquashX = lerp(1, 1.08, u);
    p.bodySquashY = lerp(1, 0.92, u);
    p.cloakSway = lerp(0, -0.18, u);
  } else if (t < 0.80) {
    const airU = (t - 0.18) / 0.62; // 0..1 parabolic flight
    const height = Math.sin(airU * Math.PI) * 115;
    const vy = Math.cos(airU * Math.PI); // +1 launching up, 0 apex, -1 falling down
    p.airHeight = height;

    // Launch stretch at takeoff, slight tuck at apex, reach at landing
    const launchStretch = Math.max(0, 1 - airU * 4.5);
    p.bodySquashX = 1 - launchStretch * 0.07;
    p.bodySquashY = 1 + launchStretch * 0.09;

    p.pelvisY = -height + lerp(6, -4, Math.sin(airU * Math.PI));
    p.torsoRot = lerp(0.18, 0.04, airU) - vy * 0.08;
    p.headRot = -p.torsoRot * 0.65 - vy * 0.08;

    // Expressive mid-air leg pose: lead knee tucked high, trail leg swept gracefully behind!
    const tuck = Math.sin(airU * Math.PI);
    p.farFootX = lerp(22, 34, tuck);
    p.farFootY = -height - 34 * tuck;
    p.farFootRot = lerp(0.28, -0.18, airU);

    p.nearFootX = lerp(-20, -34, tuck);
    p.nearFootY = -height - 16 * tuck;
    p.nearFootRot = lerp(0.36, 0.08, airU);

    // Arms sweep upward on launch, balance outward at apex, rise slightly while falling
    p.nearUpperArmRot = lerp(0.75, -0.58, airU);
    p.nearForearmBend = 0.65 + tuck * 0.35;
    p.farUpperArmRot = lerp(0.95, 0.35, airU);
    p.farForearmBend = 0.55 + tuck * 0.30;
    p.shieldGuard = eq.shield ? 0.35 : 0;

    // Cloak billows downward on launch, billows UPWARD while falling!
    p.cloakSway = -0.15 - vy * 0.22 + (1 - Math.abs(vy)) * -0.15;
  } else {
    // Landing squash & smooth rise to neutral
    const landU = (t - 0.80) / 0.20;
    const squash = Math.sin(landU * Math.PI);
    p.pelvisY = 4 + squash * 26;
    p.torsoRot = 0.03 + squash * 0.22;
    p.headRot = -0.02 - squash * 0.16;
    p.nearFootX = -24;
    p.farFootX = 28;
    p.nearUpperArmRot = -0.12 - squash * 0.35;
    p.nearForearmBend = 0.35 + squash * 0.45;
    p.farUpperArmRot = 0.18 + squash * 0.35;
    p.farForearmBend = 0.38 + squash * 0.45;
    p.bodySquashX = 1 + squash * 0.10;
    p.bodySquashY = 1 - squash * 0.09;
    p.cloakSway = -0.05 - squash * 0.25;
  }

  return p;
}

function sampleDodge(phase: number, eq: EquipmentConfig): CharacterPose {
  const p = createNeutralPose();
  const t = clamp(phase, 0, 1);

  // Low aerodynamic combat dash-evade!
  const dashEnv = Math.sin(t * Math.PI);
  const thrust = easeOutCubic(Math.min(1, t / 0.35)) * (1 - smoothstep(0.62, 1.0, t));

  p.pelvisX = thrust * 24;
  p.pelvisY = 6 + dashEnv * 26;
  p.pelvisRot = dashEnv * 0.18;
  p.torsoRot = 0.05 + dashEnv * 0.48;
  p.headRot = -0.04 - dashEnv * 0.38;
  p.headOffsetX = dashEnv * 6;

  // Low skimming stride
  p.farFootX = lerp(22, 54, thrust);
  p.farFootY = -Math.sin(clamp(t * 2, 0, 1) * Math.PI) * 18;
  p.farFootRot = -0.14 * dashEnv;

  p.nearFootX = lerp(-20, -48, thrust);
  p.nearFootY = -Math.sin(clamp((t - 0.15) * 1.8, 0, 1) * Math.PI) * 24;
  p.nearFootRot = 0.34 * dashEnv;

  // Arms swept back sleekly
  p.nearUpperArmRot = lerp(-0.1, -0.95, dashEnv);
  p.nearForearmBend = lerp(0.35, 0.55, dashEnv);
  p.weaponExtraRot = lerp(0, -0.55, dashEnv);

  p.farUpperArmRot = lerp(0.18, 0.65, dashEnv);
  p.farForearmBend = lerp(0.4, 1.1, dashEnv);
  p.shieldGuard = eq.shield ? dashEnv * 0.65 : 0;

  p.bodySquashX = 1 + dashEnv * 0.07;
  p.bodySquashY = 1 - dashEnv * 0.06;
  p.cloakSway = -0.58 * dashEnv;
  return p;
}

function sampleHit(phase: number, eq: EquipmentConfig): CharacterPose {
  const p = sampleIdle(0, eq);
  const t = clamp(phase, 0, 1);

  // Sudden impact recoil peaking at t=0.22, then damped recovery
  const impact = t < 0.22 ? easeOutCubic(t / 0.22) : 1 - easeInOutSine((t - 0.22) / 0.78);
  const whip = t < 0.30 ? easeOutCubic(t / 0.30) : 1 - easeInOutSine((t - 0.30) / 0.70);

  p.pelvisX = -impact * 20;
  p.pelvisY = 4 + impact * 10;
  p.pelvisRot = -impact * 0.14;
  p.torsoRot = -impact * 0.34;
  p.headRot = -whip * 0.28; // whiplash lags slightly behind torso!

  // Front foot jolts slightly off ground on impact
  p.nearFootX = -26 - impact * 8;
  p.farFootX = 24 - impact * 14;
  p.farFootY = -Math.sin(clamp(t / 0.55, 0, 1) * Math.PI) * 14;
  p.farFootRot = -impact * 0.22;

  // Arms flung outward in flinch
  p.nearUpperArmRot = -0.15 - impact * 0.62;
  p.nearForearmBend = 0.35 + impact * 0.42;
  p.farUpperArmRot = 0.2 + impact * 0.58;
  p.farForearmBend = 0.4 + impact * 0.45;
  p.shieldGuard = eq.shield ? 0.3 : 0;

  p.bodySquashX = 1 - impact * 0.05;
  p.bodySquashY = 1 + impact * 0.04;
  p.cloakSway = whip * 0.36; // cloak whips forward on sudden knockback!
  return p;
}

export function sampleAnimation(
  state: AnimState,
  normalizedTime: number,
  equipment: EquipmentConfig
): CharacterPose {
  switch (state) {
    case 'idle':
      return sampleIdle(normalizedTime, equipment);
    case 'walk':
      return sampleWalk(normalizedTime, equipment);
    case 'run':
      return sampleRun(normalizedTime, equipment);
    case 'attack':
      return sampleAttack(normalizedTime, equipment);
    case 'block':
      return sampleBlock(normalizedTime, equipment);
    case 'jump':
      return sampleJump(normalizedTime, equipment);
    case 'dodge':
      return sampleDodge(normalizedTime, equipment);
    case 'hit':
      return sampleHit(normalizedTime, equipment);
  }
}
