import { add2, lerp, rot2, solveTwoBoneIK } from './math';
import { RIG_METRICS, WEAPON_SPECS } from './rigConfig';
import type {
  CharacterPose,
  EquipmentConfig,
  Facing,
  FlipX,
  SolvedRig,
} from './types';

export interface SecondarySpringState {
  cloakAngle: number;
  headLag: number;
  weaponLag: number;
}

/**
 * Solves full 2D skeleton hierarchy (pelvis -> torso -> head, FK arms with elbow lag,
 * and 2-bone IK legs locked cleanly to ground foot targets).
 *
 * Local character coordinates:
 *   Origin (0, 0) = ground contact directly under character center
 *   +X = character forward (right), +Y = down
 */
export function solveRig(
  pose: CharacterPose,
  facing: Facing,
  flipX: FlipX,
  equipment: EquipmentConfig,
  springs: SecondarySpringState
): SolvedRig {
  const isBack = facing === 'back';

  // 1. Pelvis (root)
  const pelvis = {
    x: pose.pelvisX,
    y: RIG_METRICS.restPelvisY + pose.pelvisY,
  };
  const pelvisAngle = pose.pelvisRot;

  // 2. Waist -> Torso
  const waist = add2(pelvis, rot2(RIG_METRICS.pelvisToWaist, pelvisAngle));
  const torsoAngle = pelvisAngle + pose.torsoRot;

  // Helper to transform torso-local offset with torso scale & rotation
  const torsoPoint = (offset: { x: number; y: number }) =>
    add2(
      waist,
      rot2(
        {
          x: offset.x * pose.torsoScaleX,
          y: offset.y * pose.torsoScaleY,
        },
        torsoAngle
      )
    );

  // 3. Neck -> Head (with subtle spring lag for organic weight!)
  const neckBase = torsoPoint(
    isBack ? RIG_METRICS.torsoToNeckBack : RIG_METRICS.torsoToNeck
  );
  const neck = {
    x: neckBase.x + pose.headOffsetX,
    y: neckBase.y + pose.headOffsetY,
  };
  const headAngle = torsoAngle + pose.headRot + springs.headLag;

  // 4. Shoulders
  const nearShoulder = torsoPoint(
    isBack ? RIG_METRICS.torsoToNearShoulderBack : RIG_METRICS.torsoToNearShoulderFront
  );
  const farShoulder = torsoPoint(
    isBack ? RIG_METRICS.torsoToFarShoulderBack : RIG_METRICS.torsoToFarShoulderFront
  );

  // 5. Arms (FK with anatomical weapon/shield role + natural outward silhouette clearance in Back view)
  // In FRONT view: viewer-left (near) = character's RIGHT arm (weapon), viewer-right (far) = character's LEFT arm (shield)
  // In BACK view:  viewer-left (near) = character's LEFT arm (shield), viewer-right (far) = character's RIGHT arm (weapon)
  // Notice: to keep legs & arms strictly in natural counter-phase (matching ref back_stride!),
  // viewer-left arm uses nearUpperArmRot (negative = swings outward-left away from torso!),
  // and viewer-right arm uses farUpperArmRot (positive = swings outward-right away from torso!),
  // except during active combat attack/block when weapon/shield poses swap to their anatomical hand!
  const activeCombatSwap =
    isBack && (pose.weaponTrailAlpha > 0.02 || pose.shieldGuard > 0.55 || Math.abs(pose.nearUpperArmRot) > 0.95);

  let nearUpperRot = activeCombatSwap ? pose.farUpperArmRot : pose.nearUpperArmRot;
  let nearForeBend = activeCombatSwap ? pose.farForearmBend : pose.nearForearmBend;
  let nearHandDelta = activeCombatSwap ? pose.farHandRot : pose.nearHandRot;

  let farUpperRot = activeCombatSwap ? pose.nearUpperArmRot : pose.farUpperArmRot;
  let farForeBend = activeCombatSwap ? pose.nearForearmBend : pose.farForearmBend;
  let farHandDelta = activeCombatSwap ? pose.nearHandRot : pose.farHandRot;

  if (isBack) {
    // Give both arms crisp outward silhouette separation on Back 3/4 view so neither arm folds behind the spine!
    // Viewer-left (near) arm hangs/swings slightly outward-left (-rot), with gentler elbow bend so forearm never crosses spine
    nearUpperRot = Math.min(nearUpperRot - 0.16, 0.18);
    nearForeBend = Math.min(nearForeBend * 0.55, 0.45);
    // Viewer-right (far) arm reaches slightly outward-right (+rot) so sword crossguard & hand clear the cloak hem!
    farUpperRot = farUpperRot + (equipment.weapon !== 'none' ? 0.24 : 0.16);
    farForeBend = Math.max(farForeBend * 0.72, 0.28);
  }

  // Straight down = +PI/2; +rot swings right (+X, counter-clockwise => subtract), -rot swings left (-X)
  const nearUpperArmAngle = Math.PI / 2 + torsoAngle * 0.5 - nearUpperRot;
  const nearElbow = {
    x: nearShoulder.x + Math.cos(nearUpperArmAngle) * RIG_METRICS.upperArmLength,
    y: nearShoulder.y + Math.sin(nearUpperArmAngle) * RIG_METRICS.upperArmLength,
  };
  // In Back view, viewer-left arm elbow naturally flexes slightly outward-left (+bend) instead of folding inward across the spine!
  const nearForearmAngle = isBack
    ? nearUpperArmAngle + nearForeBend * 0.45
    : nearUpperArmAngle - nearForeBend;
  const nearWrist = {
    x: nearElbow.x + Math.cos(nearForearmAngle) * RIG_METRICS.forearmLength,
    y: nearElbow.y + Math.sin(nearForearmAngle) * RIG_METRICS.forearmLength,
  };
  const nearHandAngle = nearForearmAngle - nearHandDelta;

  const farUpperArmAngle = Math.PI / 2 + torsoAngle * 0.5 - farUpperRot;
  const farElbow = {
    x: farShoulder.x + Math.cos(farUpperArmAngle) * RIG_METRICS.upperArmLength,
    y: farShoulder.y + Math.sin(farUpperArmAngle) * RIG_METRICS.upperArmLength,
  };
  const farForearmAngle = farUpperArmAngle - farForeBend;
  const farWrist = {
    x: farElbow.x + Math.cos(farForearmAngle) * RIG_METRICS.forearmLength,
    y: farElbow.y + Math.sin(farForearmAngle) * RIG_METRICS.forearmLength,
  };
  const farHandAngle = farForearmAngle - farHandDelta;

  // 6. Hips -> 2-Bone IK Legs!
  const nearHip = add2(
    pelvis,
    rot2(
      isBack ? RIG_METRICS.pelvisToNearHipBack : RIG_METRICS.pelvisToNearHip,
      pelvisAngle
    )
  );
  const farHip = add2(
    pelvis,
    rot2(
      isBack ? RIG_METRICS.pelvisToFarHipBack : RIG_METRICS.pelvisToFarHip,
      pelvisAngle
    )
  );

  // Convert foot sole target (x, y) into ankle center target (above sole by ankleHeight)
  const nearAnkleTarget = {
    x: pose.nearFootX - Math.sin(pose.nearFootRot) * 6,
    y: pose.nearFootY - RIG_METRICS.ankleHeight,
  };
  const farAnkleTarget = {
    x: pose.farFootX - Math.sin(pose.farFootRot) * 6,
    y: pose.farFootY - RIG_METRICS.ankleHeight,
  };

  // bendDir = -1 bends knee forward (+X) when pointing down (+Y)
  const nearLegIK = solveTwoBoneIK(
    nearHip,
    nearAnkleTarget,
    RIG_METRICS.thighLength,
    RIG_METRICS.shinLength,
    -1
  );
  const farLegIK = solveTwoBoneIK(
    farHip,
    farAnkleTarget,
    RIG_METRICS.thighLength,
    RIG_METRICS.shinLength,
    -1
  );

  // 7. Weapon world transform (attached to character's RIGHT hand)
  const weaponWrist = isBack ? farWrist : nearWrist;
  const weaponHandAngle = isBack ? farHandAngle : nearHandAngle;
  // Offset grip slightly into palm/fist center along hand axis
  const weaponGrip = {
    x: weaponWrist.x + Math.cos(weaponHandAngle) * 14,
    y: weaponWrist.y + Math.sin(weaponHandAngle) * 14,
  };

  let weaponAngle = weaponHandAngle;
  let weaponTip = { ...weaponGrip };
  let weaponBase = { ...weaponGrip };
  if (equipment.weapon !== 'none') {
    const spec = WEAPON_SPECS[equipment.weapon];
    // Weapon sprites point straight UP (-PI/2); align relative to forearm/hand + grip restAngle
    weaponAngle =
      weaponHandAngle - Math.PI / 2 + spec.restAngle + pose.weaponExtraRot + springs.weaponLag;
    weaponTip = add2(weaponGrip, rot2(spec.tipOffsetLocal, weaponAngle));
    weaponBase = add2(weaponGrip, rot2(spec.baseOffsetLocal, weaponAngle));
  }

  // 8. Shield world transform (attached to character's LEFT forearm/wrist)
  const shieldElbow = isBack ? nearElbow : farElbow;
  const shieldWrist = isBack ? nearWrist : farWrist;
  const shieldForeAngle = isBack ? nearForearmAngle : farForearmAngle;

  // Center shield over forearm/wrist so no arm stub pokes above rim; on Back view offset slightly outward-left
  const shieldPos = isBack
    ? {
        x: lerp(shieldElbow.x, shieldWrist.x, 0.62) - 10,
        y: lerp(shieldElbow.y, shieldWrist.y, 0.62) + 2,
      }
    : {
        x: lerp(shieldElbow.x, shieldWrist.x, 0.60) + pose.shieldGuard * 6,
        y: lerp(shieldElbow.y, shieldWrist.y, 0.60) - pose.shieldGuard * 10,
      };
  const shieldAngle = lerp(shieldForeAngle - Math.PI / 2, 0.05, pose.shieldGuard);

  return {
    facing,
    flipX,
    pelvis,
    pelvisAngle,
    waist,
    torsoAngle,
    torsoScaleX: pose.torsoScaleX,
    torsoScaleY: pose.torsoScaleY,
    neck,
    headAngle,
    nearShoulder,
    nearElbow,
    nearWrist,
    nearUpperArmAngle,
    nearForearmAngle,
    nearHandAngle,
    farShoulder,
    farElbow,
    farWrist,
    farUpperArmAngle,
    farForearmAngle,
    farHandAngle,
    nearHip,
    nearKnee: nearLegIK.mid,
    nearAnkle: nearLegIK.end,
    nearThighAngle: nearLegIK.angle1,
    nearShinAngle: nearLegIK.angle2,
    nearBootAngle: pose.nearFootRot,
    farHip,
    farKnee: farLegIK.mid,
    farAnkle: farLegIK.end,
    farThighAngle: farLegIK.angle1,
    farShinAngle: farLegIK.angle2,
    farBootAngle: pose.farFootRot,
    weaponTip,
    weaponBase,
    weaponAngle,
    weaponTrailAlpha: pose.weaponTrailAlpha,
    shieldPos,
    shieldAngle,
    shieldGuard: pose.shieldGuard,
    cloakAngle: torsoAngle + springs.cloakAngle,
    bodySquashX: pose.bodySquashX,
    bodySquashY: pose.bodySquashY,
    airHeight: pose.airHeight,
  };
}
