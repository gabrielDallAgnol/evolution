import { clamp, dist2 } from './math';
import { PART_ANCHORS, WEAPON_SPECS } from './rigConfig';
import type {
  DebugOptions,
  EquipmentConfig,
  PartAnchor,
  Particle,
  SolvedRig,
  SpriteAtlas,
  WeaponTrailPoint,
} from './types';

interface SpriteMetrics {
  naturalAngle: number;
  naturalLength: number;
}

const metricsCache = new Map<string, SpriteMetrics>();

function getBoneSpriteMetrics(key: string, img: HTMLImageElement, anchor: PartAnchor): SpriteMetrics {
  const cached = metricsCache.get(key);
  if (cached) return cached;

  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const px = anchor.pivotU * w;
  const py = anchor.pivotV * h;
  const ex = (anchor.endU ?? anchor.pivotU) * w;
  const ey = (anchor.endV ?? anchor.pivotV + 0.5) * h;
  const dx = ex - px;
  const dy = ey - py;
  const m = {
    naturalAngle: Math.atan2(dy, dx),
    naturalLength: Math.hypot(dx, dy),
  };
  metricsCache.set(key, m);
  return m;
}

/**
 * Draw a single sprite anchored at its pivot point (pivotU, pivotV).
 */
function drawAnchoredPart(
  ctx: CanvasRenderingContext2D,
  atlas: SpriteAtlas,
  key: string,
  x: number,
  y: number,
  angle: number,
  scaleX = 1,
  scaleY = 1,
  offsetX = 0,
  offsetY = 0
): void {
  const img = atlas[key];
  const anchor = PART_ANCHORS[key];
  if (!img || !anchor) return;

  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const s = anchor.scale;
  const mx = anchor.flipX ? -1 : 1;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + (anchor.angleOffset ?? 0));
  ctx.scale(scaleX * s * mx, scaleY * s);
  ctx.drawImage(
    img,
    -anchor.pivotU * w + offsetX,
    -anchor.pivotV * h + offsetY
  );
  ctx.restore();
}

/**
 * Draw a 2-joint bone sprite cleanly locked between joint A and joint B.
 * Aligns exact ball-to-ball vector so joints NEVER detach or drift at any angle!
 */
function drawBonePart(
  ctx: CanvasRenderingContext2D,
  atlas: SpriteAtlas,
  key: string,
  a: { x: number; y: number },
  b: { x: number; y: number },
  matchLength = true
): void {
  const img = atlas[key];
  const anchor = PART_ANCHORS[key];
  if (!img || !anchor) return;

  const m = getBoneSpriteMetrics(key, img, anchor);
  const targetAngle = Math.atan2(b.y - a.y, b.x - a.x);
  const targetLen = dist2(a, b);
  const baseScaledLen = m.naturalLength * anchor.scale;
  const stretch =
    matchLength && baseScaledLen > 1
      ? clamp(targetLen / baseScaledLen, 0.85, 1.18)
      : 1;

  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const s = anchor.scale;

  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(targetAngle - m.naturalAngle);
  // Subtle volume-preserving scale when limb stretches slightly
  ctx.scale(s, s * stretch);
  ctx.drawImage(img, -anchor.pivotU * w, -anchor.pivotV * h);
  ctx.restore();
}

/**
 * Draw a hand/fist sprite aligned to wrist + handAngle.
 */
function drawHandPart(
  ctx: CanvasRenderingContext2D,
  atlas: SpriteAtlas,
  key: string,
  wrist: { x: number; y: number },
  handAngle: number
): void {
  const img = atlas[key];
  const anchor = PART_ANCHORS[key];
  if (!img || !anchor) return;

  const m = getBoneSpriteMetrics(key, img, anchor);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const s = anchor.scale;

  ctx.save();
  ctx.translate(wrist.x, wrist.y);
  ctx.rotate(handAngle - m.naturalAngle);
  ctx.scale(s, s);
  ctx.drawImage(img, -anchor.pivotU * w, -anchor.pivotV * h);
  ctx.restore();
}

export interface RenderCharacterOptions {
  worldX: number;
  worldY: number;
  scale: number;
  alpha?: number;
  tintFilter?: string;
  hitFlash?: number;
}

/**
 * Render dynamic soft ground contact shadow directly beneath character.
 */
export function renderGroundShadow(
  ctx: CanvasRenderingContext2D,
  rig: SolvedRig,
  worldX: number,
  worldY: number,
  scale: number
): void {
  const airFactor = clamp(1 - rig.airHeight / 210, 0.32, 1);
  const footSpread = Math.abs(rig.farAnkle.x - rig.nearAnkle.x) * 0.25;
  const rx = (56 + footSpread) * scale * airFactor;
  const ry = 14 * scale * airFactor;
  const centerX = worldX + rig.pelvis.x * rig.flipX * scale * 0.45;
  const centerY = worldY + 4 * scale;

  ctx.save();
  const grad = ctx.createRadialGradient(centerX, centerY, rx * 0.1, centerX, centerY, rx);
  grad.addColorStop(0, `rgba(10, 8, 12, ${0.46 * airFactor})`);
  grad.addColorStop(0.65, `rgba(10, 8, 12, ${0.22 * airFactor})`);
  grad.addColorStop(1, 'rgba(10, 8, 12, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(centerX, centerY, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Render tapered translucent motion smear ribbon along the weapon's recent swing arc.
 */
export function renderWeaponTrail(
  ctx: CanvasRenderingContext2D,
  trail: WeaponTrailPoint[],
  equipment: EquipmentConfig
): void {
  if (trail.length < 2 || equipment.weapon === 'none') return;
  const spec = WEAPON_SPECS[equipment.weapon];

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (let i = 1; i < trail.length; i++) {
    const p0 = trail[i - 1];
    const p1 = trail[i];
    const lifeAlpha = clamp(1 - p1.age / 0.16, 0, 1) * p1.alpha;
    if (lifeAlpha <= 0.02) continue;

    // Outer glow ribbon
    ctx.beginPath();
    ctx.moveTo(p0.base.x, p0.base.y);
    ctx.lineTo(p0.tip.x, p0.tip.y);
    ctx.lineTo(p1.tip.x, p1.tip.y);
    ctx.lineTo(p1.base.x, p1.base.y);
    ctx.closePath();

    const grad = ctx.createLinearGradient(p1.base.x, p1.base.y, p1.tip.x, p1.tip.y);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.45, spec.trailGlow);
    grad.addColorStop(1, spec.trailColor);
    ctx.globalAlpha = lifeAlpha * 0.94;
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp luminous outer blade edge streak
    ctx.strokeStyle = spec.trailColor;
    ctx.lineWidth = Math.max(1.5, 4.5 * lifeAlpha);
    ctx.beginPath();
    ctx.moveTo(p0.tip.x, p0.tip.y);
    ctx.lineTo(p1.tip.x, p1.tip.y);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Render particles (footstep dust, jump burst, bell-staff chime rings).
 */
export function renderParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  ctx.save();
  for (const pt of particles) {
    const t = clamp(pt.life / pt.maxLife, 0, 1);
    const fade = (1 - t) * pt.alpha;
    if (fade <= 0.01) continue;

    ctx.globalAlpha = fade;
    if (pt.kind === 'ring') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1.2, (1 - t) * 4);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius * (0.4 + t * 2.1), 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.kind === 'spark') {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius * (1 - t * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius * (0.65 + t * 0.9), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Render the complete assembled modular character with exact Front / Back z-order.
 */
export function renderCharacter(
  ctx: CanvasRenderingContext2D,
  atlas: SpriteAtlas,
  rig: SolvedRig,
  equipment: EquipmentConfig,
  opts: RenderCharacterOptions
): void {
  const isBack = rig.facing === 'back';
  const suffix = isBack ? 'back' : 'front';
  const hasWeapon = equipment.weapon !== 'none';

  ctx.save();
  if (opts.alpha !== undefined && opts.alpha < 1) {
    ctx.globalAlpha = opts.alpha;
  }
  if (opts.tintFilter) {
    ctx.filter = opts.tintFilter;
  }

  // World transform + character flip + squash/stretch around ground plane
  ctx.translate(opts.worldX, opts.worldY);
  ctx.scale(opts.scale * rig.flipX * rig.bodySquashX, opts.scale * rig.bodySquashY);

  // Helper for drawing weapon at character's right hand grip
  const drawWeapon = () => {
    if (!hasWeapon) return;
    const spec = WEAPON_SPECS[equipment.weapon as 'dagger' | 'sword' | 'staff'];
    const wrist = isBack ? rig.farWrist : rig.nearWrist;
    const handAngle = isBack ? rig.farHandAngle : rig.nearHandAngle;
    const gripX = wrist.x + Math.cos(handAngle) * 14;
    const gripY = wrist.y + Math.sin(handAngle) * 14;
    drawAnchoredPart(ctx, atlas, spec.partKey, gripX, gripY, rig.weaponAngle);
  };

  // Helper for drawing shield (front face in Front view, strapped back face in Back view)
  const drawShield = (boostScale = 1) => {
    if (!equipment.shield) return;
    const key = isBack ? 'shield_back' : 'shield_front';
    drawAnchoredPart(
      ctx,
      atlas,
      key,
      rig.shieldPos.x,
      rig.shieldPos.y,
      rig.shieldAngle,
      boostScale,
      boostScale
    );
  };

  if (!isBack) {
    // =========================================================================
    // FRONT 3/4 VIEW Z-ORDER
    // =========================================================================
    const raiseShieldInFront = equipment.shield && rig.shieldGuard > 0.55;

    // 1. Rear cloak tail peeking behind body when cloak is equipped
    if (equipment.cloak) {
      drawAnchoredPart(
        ctx,
        atlas,
        'cloak_back',
        rig.neck.x - 4,
        rig.neck.y + 10,
        rig.cloakAngle,
        0.92,
        0.95
      );
    }

    // 2. Far Arm (character's left arm / offhand) — behind torso unless actively blocking
    if (!raiseShieldInFront) {
      drawBonePart(ctx, atlas, `upper_arm_far_${suffix}`, rig.farShoulder, rig.farElbow);
      drawBonePart(ctx, atlas, `forearm_far_${suffix}`, rig.farElbow, rig.farWrist);
      drawHandPart(
        ctx,
        atlas,
        equipment.shield ? 'fist_palm' : 'hand_palm_front',
        rig.farWrist,
        rig.farHandAngle
      );
      if (equipment.shield) {
        drawShield(1);
      }
    }

    // 3. Far Leg (boot behind shin so rolled trouser cuff drapes seamlessly over leather boot top!)
    drawBonePart(ctx, atlas, `thigh_far_${suffix}`, rig.farHip, rig.farKnee);
    drawAnchoredPart(ctx, atlas, `boot_far_${suffix}`, rig.farAnkle.x, rig.farAnkle.y, rig.farBootAngle);
    drawBonePart(ctx, atlas, `shin_far_${suffix}`, rig.farKnee, rig.farAnkle);

    // 4. Near Leg
    drawBonePart(ctx, atlas, `thigh_near_${suffix}`, rig.nearHip, rig.nearKnee);
    drawAnchoredPart(ctx, atlas, `boot_near_${suffix}`, rig.nearAnkle.x, rig.nearAnkle.y, rig.nearBootAngle);
    drawBonePart(ctx, atlas, `shin_near_${suffix}`, rig.nearKnee, rig.nearAnkle);

    // 5. Pelvis / Rope Belt / Torn Shorts (drapes seamlessly over both thighs!)
    drawAnchoredPart(ctx, atlas, `pelvis_${suffix}`, rig.pelvis.x, rig.pelvis.y, rig.pelvisAngle);

    // 6. Torso (tunic hem overlaps cleanly down onto rope belt — zero midriff gap!)
    drawAnchoredPart(
      ctx,
      atlas,
      `torso_${suffix}`,
      rig.waist.x,
      rig.waist.y,
      rig.torsoAngle,
      rig.torsoScaleX,
      rig.torsoScaleY
    );

    // 7. Leather Vest (if equipped)
    if (equipment.vest) {
      drawAnchoredPart(
        ctx,
        atlas,
        'vest_front',
        rig.waist.x + 1,
        rig.waist.y - 2,
        rig.torsoAngle,
        rig.torsoScaleX,
        rig.torsoScaleY
      );
    }

    // 8. Near Upper Arm (shoulder cap sits on tunic, cloak mantle drapes over it if equipped)
    drawBonePart(ctx, atlas, `upper_arm_near_${suffix}`, rig.nearShoulder, rig.nearElbow);

    // 9. Front Cloak Mantle (drapes cleanly over upper shoulders & chest)
    if (equipment.cloak) {
      drawAnchoredPart(
        ctx,
        atlas,
        'cloak_front',
        rig.neck.x - 1,
        rig.neck.y + 10,
        rig.torsoAngle + (rig.cloakAngle - rig.torsoAngle) * 0.35,
        rig.torsoScaleX,
        rig.torsoScaleY
      );
    }

    // 10. Head & Optional Face-Framing Hood
    if (equipment.hood) {
      // Dark interior cowl depth behind face
      drawAnchoredPart(
        ctx,
        atlas,
        'hood_front_inner',
        rig.neck.x + 1,
        rig.neck.y + 10,
        rig.headAngle
      );
      // Clip stray outer hair spikes cleanly inside cowl while keeping full expressive face visible!
      ctx.save();
      ctx.translate(rig.neck.x, rig.neck.y);
      ctx.rotate(rig.headAngle);
      ctx.beginPath();
      ctx.ellipse(2, -52, 43, 50, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.rotate(-rig.headAngle);
      ctx.translate(-rig.neck.x, -rig.neck.y);
      drawAnchoredPart(ctx, atlas, `head_${suffix}`, rig.neck.x, rig.neck.y, rig.headAngle);
      ctx.restore();
      // Carved outer hood cowl rim + scarf framing the face cleanly!
      drawAnchoredPart(
        ctx,
        atlas,
        'hood_front',
        rig.neck.x + 1,
        rig.neck.y + 10,
        rig.headAngle
      );
    } else {
      drawAnchoredPart(ctx, atlas, `head_${suffix}`, rig.neck.x, rig.neck.y, rig.headAngle);
    }

    // 11. Near Forearm -> Weapon -> Hand/Fist (emerges cleanly in front of cloak!)
    drawBonePart(ctx, atlas, `forearm_near_${suffix}`, rig.nearElbow, rig.nearWrist);
    if (hasWeapon) {
      drawWeapon();
      drawHandPart(ctx, atlas, 'fist_back', rig.nearWrist, rig.nearHandAngle);
    } else {
      drawHandPart(ctx, atlas, 'hand_back_front', rig.nearWrist, rig.nearHandAngle);
    }

    // 12. Raised Blocking Shield pops cleanly in front of chest, fully covering the holding forearm!
    if (raiseShieldInFront) {
      drawBonePart(ctx, atlas, `upper_arm_far_${suffix}`, rig.farShoulder, rig.farElbow);
      drawBonePart(ctx, atlas, `forearm_far_${suffix}`, rig.farElbow, rig.farWrist);
      drawHandPart(ctx, atlas, 'fist_palm', rig.farWrist, rig.farHandAngle);
      drawShield(1.08);
    }
  } else {
    // =========================================================================
    // BACK 3/4 VIEW Z-ORDER
    // =========================================================================
    // 1. Far Arm (character's RIGHT arm / weapon arm, reaching forward-right away from camera)
    drawBonePart(ctx, atlas, `upper_arm_far_${suffix}`, rig.farShoulder, rig.farElbow);
    drawBonePart(ctx, atlas, `forearm_far_${suffix}`, rig.farElbow, rig.farWrist);
    if (hasWeapon) {
      drawWeapon();
      drawHandPart(ctx, atlas, 'fist_palm', rig.farWrist, rig.farHandAngle);
    } else {
      drawHandPart(ctx, atlas, 'hand_palm_back', rig.farWrist, rig.farHandAngle);
    }

    // 2. Far Leg (boot behind shin so rolled trouser cuff drapes seamlessly over leather boot!)
    drawBonePart(ctx, atlas, `thigh_far_${suffix}`, rig.farHip, rig.farKnee);
    drawAnchoredPart(ctx, atlas, `boot_far_${suffix}`, rig.farAnkle.x, rig.farAnkle.y, rig.farBootAngle);
    drawBonePart(ctx, atlas, `shin_far_${suffix}`, rig.farKnee, rig.farAnkle);

    // 3. Near Leg
    drawBonePart(ctx, atlas, `thigh_near_${suffix}`, rig.nearHip, rig.nearKnee);
    drawAnchoredPart(ctx, atlas, `boot_near_${suffix}`, rig.nearAnkle.x, rig.nearAnkle.y, rig.nearBootAngle);
    drawBonePart(ctx, atlas, `shin_near_${suffix}`, rig.nearKnee, rig.nearAnkle);

    // 4. Pelvis Back
    drawAnchoredPart(ctx, atlas, `pelvis_${suffix}`, rig.pelvis.x, rig.pelvis.y, rig.pelvisAngle);

    // 5. Near Upper Arm (and Near Forearm when tucked forward past belly so it stays behind spine!)
    const nearForearmBehindTorso = !equipment.shield && rig.nearWrist.x > rig.waist.x - 14;
    drawBonePart(ctx, atlas, `upper_arm_near_${suffix}`, rig.nearShoulder, rig.nearElbow);
    if (nearForearmBehindTorso) {
      drawBonePart(ctx, atlas, `forearm_near_${suffix}`, rig.nearElbow, rig.nearWrist);
      drawHandPart(ctx, atlas, 'hand_back_back', rig.nearWrist, rig.nearHandAngle);
    }

    // 6. Torso Back (tunic sleeves overlap shoulder seams & bottom hem covers belt cleanly)
    drawAnchoredPart(
      ctx,
      atlas,
      `torso_${suffix}`,
      rig.waist.x,
      rig.waist.y,
      rig.torsoAngle,
      rig.torsoScaleX,
      rig.torsoScaleY
    );

    // 7. Leather Vest Back (if equipped)
    if (equipment.vest) {
      drawAnchoredPart(
        ctx,
        atlas,
        'vest_back',
        rig.waist.x,
        rig.waist.y - 2,
        rig.torsoAngle,
        rig.torsoScaleX,
        rig.torsoScaleY
      );
    }

    // 8. Flowing Back Cloak (drapes over back & shoulders!)
    if (equipment.cloak) {
      drawAnchoredPart(
        ctx,
        atlas,
        'cloak_back',
        rig.neck.x - 1,
        rig.neck.y + 8,
        rig.cloakAngle,
        rig.torsoScaleX,
        rig.torsoScaleY
      );
    }

    // 9. Near Forearm + Hand + Strapped Back Shield (emerges cleanly on viewer-left side, NEVER buried behind cloak!)
    if (!nearForearmBehindTorso) {
      drawBonePart(ctx, atlas, `forearm_near_${suffix}`, rig.nearElbow, rig.nearWrist);
      drawHandPart(
        ctx,
        atlas,
        equipment.shield ? 'fist_back' : 'hand_back_back',
        rig.nearWrist,
        rig.nearHandAngle
      );
      if (equipment.shield) {
        drawShield(1);
      }
    }

    // 10. Head Back & Optional Hood Back
    if (equipment.hood) {
      ctx.save();
      ctx.translate(rig.neck.x, rig.neck.y);
      ctx.rotate(rig.headAngle);
      ctx.beginPath();
      ctx.ellipse(6, -54, 44, 50, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.rotate(-rig.headAngle);
      ctx.translate(-rig.neck.x, -rig.neck.y);
      drawAnchoredPart(ctx, atlas, `head_${suffix}`, rig.neck.x, rig.neck.y, rig.headAngle);
      ctx.restore();
      drawAnchoredPart(
        ctx,
        atlas,
        'hood_back',
        rig.neck.x + 2,
        rig.neck.y + 8,
        rig.headAngle
      );
    } else {
      drawAnchoredPart(ctx, atlas, `head_${suffix}`, rig.neck.x, rig.neck.y, rig.headAngle);
    }
  }

  // Brief additive flash on hit stagger
  if (opts.hitFlash && opts.hitFlash > 0.02) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = `rgba(255, 220, 200, ${opts.hitFlash * 0.45})`;
    ctx.fillRect(-200, -450, 400, 500);
  }

  ctx.restore();
}

/**
 * Render bone hierarchy & IK target debug overlay for precision inspection.
 */
export function renderRigDebug(
  ctx: CanvasRenderingContext2D,
  rig: SolvedRig,
  debug: DebugOptions,
  worldX: number,
  worldY: number,
  scale: number
): void {
  if (!debug.showBones && !debug.showIKTargets) return;

  ctx.save();
  ctx.translate(worldX, worldY);
  ctx.scale(scale * rig.flipX * rig.bodySquashX, scale * rig.bodySquashY);

  const line = (a: { x: number; y: number }, b: { x: number; y: number }, color: string, width = 2.2) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };

  const dot = (p: { x: number; y: number }, color: string, r = 4.5) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0d1117';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  };

  if (debug.showBones) {
    // Spine
    line(rig.pelvis, rig.waist, '#f59e0b', 3);
    line(rig.waist, rig.neck, '#f59e0b', 3);
    // Far limbs (cooler cyan)
    line(rig.waist, rig.farShoulder, '#38bdf8', 2);
    line(rig.farShoulder, rig.farElbow, '#38bdf8', 2.4);
    line(rig.farElbow, rig.farWrist, '#38bdf8', 2.2);
    line(rig.pelvis, rig.farHip, '#38bdf8', 2);
    line(rig.farHip, rig.farKnee, '#38bdf8', 2.6);
    line(rig.farKnee, rig.farAnkle, '#38bdf8', 2.4);
    // Near limbs (bright emerald)
    line(rig.waist, rig.nearShoulder, '#34d399', 2);
    line(rig.nearShoulder, rig.nearElbow, '#34d399', 2.4);
    line(rig.nearElbow, rig.nearWrist, '#34d399', 2.2);
    line(rig.pelvis, rig.nearHip, '#34d399', 2);
    line(rig.nearHip, rig.nearKnee, '#34d399', 2.6);
    line(rig.nearKnee, rig.nearAnkle, '#34d399', 2.4);

    // Joint dots
    for (const j of [
      rig.pelvis,
      rig.waist,
      rig.neck,
      rig.nearShoulder,
      rig.nearElbow,
      rig.nearWrist,
      rig.farShoulder,
      rig.farElbow,
      rig.farWrist,
      rig.nearHip,
      rig.nearKnee,
      rig.nearAnkle,
      rig.farHip,
      rig.farKnee,
      rig.farAnkle,
    ]) {
      dot(j, '#fef08a', 4);
    }
  }

  if (debug.showIKTargets) {
    const drawCross = (x: number, y: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 9, y);
      ctx.lineTo(x + 9, y);
      ctx.moveTo(x, y - 9);
      ctx.lineTo(x, y + 9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.stroke();
    };
    drawCross(rig.nearAnkle.x, rig.nearAnkle.y + 40, '#10b981');
    drawCross(rig.farAnkle.x, rig.farAnkle.y + 40, '#38bdf8');
  }

  ctx.restore();
}
