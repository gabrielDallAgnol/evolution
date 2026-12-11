import { ANIM_CLIPS, blendPoses, createNeutralPose, sampleAnimation } from './animations';
import { clamp, Spring1D } from './math';
import { solveRig } from './rigSolver';
import type {
  AnimState,
  CharacterPose,
  EquipmentConfig,
  Facing,
  FlipX,
  Particle,
  SolvedRig,
  WeaponTrailPoint,
} from './types';

export class CharacterController {
  state: AnimState = 'walk';
  prevState: AnimState = 'idle';
  facing: Facing = 'front';
  flipX: FlipX = 1;

  equipment: EquipmentConfig = {
    weapon: 'sword',
    shield: true,
    vest: false,
    cloak: true,
    hood: false,
  };

  // Playback state
  time = 0; // normalized [0..1) inside current clip
  prevTime = 0;
  blendAlpha = 1; // 0 = prevState, 1 = current state
  blendDuration = 0.14;
  playing = true;
  speed = 1.0;

  // World position (used in playable sandbox mode)
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  hitFlash = 0;

  // Secondary spring dynamics
  private cloakSpring = new Spring1D(0, 110, 11);
  private headSpring = new Spring1D(0, 175, 16);
  private weaponSpring = new Spring1D(0, 210, 15);
  private prevTorsoRot = 0;
  private prevPhaseForEvents = 0;

  // Visual FX
  particles: Particle[] = [];
  weaponTrail: WeaponTrailPoint[] = [];

  // Current solved rig & cached pose
  currentPose: CharacterPose = createNeutralPose();
  solvedRig: SolvedRig;

  constructor() {
    this.solvedRig = solveRig(this.currentPose, this.facing, this.flipX, this.equipment, {
      cloakAngle: 0,
      headLag: 0,
      weaponLag: 0,
    });
  }

  setState(next: AnimState, forceRestart = false, blendSec = 0.12): void {
    if (next === this.state && !forceRestart) return;
    this.prevState = this.state;
    this.prevTime = this.time;
    this.state = next;
    this.time = 0;
    this.prevPhaseForEvents = 0;
    this.blendDuration = Math.max(0.01, blendSec);
    this.blendAlpha = 0;

    if (next === 'hit') {
      this.hitFlash = 1.0;
      this.cloakSpring.impulse(4.2);
      this.headSpring.impulse(-3.2);
    } else if (next === 'dodge') {
      this.cloakSpring.impulse(-4.5);
    } else if (next === 'attack') {
      this.weaponTrail = [];
    }
  }

  setNormalizedTime(t: number): void {
    this.time = clamp(t, 0, 0.9999);
    this.blendAlpha = 1;
    this.evaluateRig(0.016, 0, 0, 1, false);
  }

  /**
   * Advance animation state machine, spring physics, and particle FX.
   */
  update(
    dt: number,
    worldOriginX: number,
    worldOriginY: number,
    renderScale: number,
    autoReturnToIdle = false
  ): void {
    const clip = ANIM_CLIPS[this.state];
    const scaledDt = dt * this.speed;

    if (this.playing) {
      const prevPhase = this.time;
      this.time += scaledDt / clip.duration;

      if (clip.loop) {
        this.time = ((this.time % 1) + 1) % 1;
      } else if (this.time >= 1) {
        if (autoReturnToIdle) {
          this.setState('idle', false, 0.14);
        } else {
          // In showcase loop mode, hold briefly or seamlessly replay one-shots
          this.time = this.time % 1;
        }
      }

      // Advance previous state phase slightly during cross-fade so legs never freeze mid-blend
      const prevClip = ANIM_CLIPS[this.prevState];
      this.prevTime = (this.prevTime + scaledDt / prevClip.duration) % 1;

      if (this.blendAlpha < 1) {
        this.blendAlpha = clamp(this.blendAlpha + dt / this.blendDuration, 0, 1);
      }

      this.triggerAnimationEvents(prevPhase, this.time, worldOriginX, worldOriginY, renderScale);
    }

    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 3.8);
    }

    this.evaluateRig(dt, worldOriginX, worldOriginY, renderScale, this.playing);
    this.updateParticles(dt);
  }

  private evaluateRig(
    dt: number,
    worldOriginX: number,
    worldOriginY: number,
    renderScale: number,
    recordTrail: boolean
  ): void {
    const curr = sampleAnimation(this.state, this.time, this.equipment);
    if (this.blendAlpha < 1) {
      const prev = sampleAnimation(this.prevState, this.prevTime, this.equipment);
      // Smooth cubic cross-fade
      const smooth = this.blendAlpha * this.blendAlpha * (3 - 2 * this.blendAlpha);
      this.currentPose = blendPoses(prev, curr, smooth);
    } else {
      this.currentPose = curr;
    }

    // Step damped harmonic springs for organic secondary motion
    const torsoVel = dt > 0.0001 ? (this.currentPose.torsoRot - this.prevTorsoRot) / Math.max(dt, 0.008) : 0;
    this.prevTorsoRot = this.currentPose.torsoRot;

    const cloakVal = this.playing
      ? this.cloakSpring.step(this.currentPose.cloakSway - clamp(torsoVel * 0.04, -0.25, 0.25), dt)
      : this.currentPose.cloakSway;

    const headLagVal = this.playing
      ? this.headSpring.step(clamp(-torsoVel * 0.025, -0.14, 0.14), dt)
      : 0;

    const weaponLagVal = this.playing
      ? this.weaponSpring.step(clamp(-torsoVel * 0.03, -0.2, 0.2), dt)
      : 0;

    this.solvedRig = solveRig(this.currentPose, this.facing, this.flipX, this.equipment, {
      cloakAngle: cloakVal,
      headLag: headLagVal,
      weaponLag: weaponLagVal,
    });

    // Update weapon trail ribbon in screen/world coordinates
    if (!recordTrail) {
      // When paused or scrubbing, synthesize exact historical arc ribbon so slash smears show clearly on every frame!
      this.weaponTrail = [];
      if (this.solvedRig.weaponTrailAlpha > 0.05 && this.equipment.weapon !== 'none') {
        const sx = renderScale * this.flipX * this.solvedRig.bodySquashX;
        const sy = renderScale * this.solvedRig.bodySquashY;
        const samples = 9;
        for (let i = samples; i >= 0; i--) {
          const sampleT = clamp(this.time - i * 0.018, 0, 1);
          const sp = sampleAnimation(this.state, sampleT, this.equipment);
          const sr = solveRig(sp, this.facing, this.flipX, this.equipment, {
            cloakAngle: sp.cloakSway,
            headLag: 0,
            weaponLag: 0,
          });
          this.weaponTrail.push({
            tip: { x: worldOriginX + sr.weaponTip.x * sx, y: worldOriginY + sr.weaponTip.y * sy },
            base: { x: worldOriginX + sr.weaponBase.x * sx, y: worldOriginY + sr.weaponBase.y * sy },
            alpha: this.solvedRig.weaponTrailAlpha,
            age: (i / samples) * 0.14,
          });
        }
      }
      return;
    }

    for (let i = this.weaponTrail.length - 1; i >= 0; i--) {
      this.weaponTrail[i].age += dt;
      if (this.weaponTrail[i].age > 0.16) {
        this.weaponTrail.splice(i, 1);
      }
    }

    if (this.solvedRig.weaponTrailAlpha > 0.08 && this.equipment.weapon !== 'none') {
      const sx = renderScale * this.flipX * this.solvedRig.bodySquashX;
      const sy = renderScale * this.solvedRig.bodySquashY;
      this.weaponTrail.push({
        tip: {
          x: worldOriginX + this.solvedRig.weaponTip.x * sx,
          y: worldOriginY + this.solvedRig.weaponTip.y * sy,
        },
        base: {
          x: worldOriginX + this.solvedRig.weaponBase.x * sx,
          y: worldOriginY + this.solvedRig.weaponBase.y * sy,
        },
        alpha: this.solvedRig.weaponTrailAlpha,
        age: 0,
      });
      if (this.weaponTrail.length > 28) {
        this.weaponTrail.shift();
      }
    }
  }

  private triggerAnimationEvents(
    prevPhase: number,
    currPhase: number,
    wx: number,
    wy: number,
    scale: number
  ): void {
    const crossed = (threshold: number) =>
      (prevPhase < threshold && currPhase >= threshold) ||
      (prevPhase > currPhase && (prevPhase < threshold || currPhase >= threshold));

    // Footstep dust puffs on heel-strike!
    if (this.state === 'walk' || this.state === 'run') {
      const count = this.state === 'run' ? 5 : 2;
      if (crossed(0.03) || crossed(0.53)) {
        this.spawnDust(wx + (Math.random() - 0.5) * 14 * scale, wy, count, this.state === 'run' ? 1.3 : 0.8);
      }
    }

    // Jump takeoff & landing dust bursts
    if (this.state === 'jump') {
      if (crossed(0.18)) {
        this.spawnDust(wx, wy, 7, 1.35);
      }
      if (crossed(0.81)) {
        this.spawnDust(wx, wy, 10, 1.7);
      }
    }

    // Dodge burst dust
    if (this.state === 'dodge' && crossed(0.12)) {
      this.spawnDust(wx - 22 * this.flipX * scale, wy, 8, 1.5);
    }

    // Attack strike sparks / bell staff chime ring!
    if (this.state === 'attack' && crossed(0.40)) {
      const sx = scale * this.flipX;
      const tipX = wx + this.solvedRig.weaponTip.x * sx;
      const tipY = wy + this.solvedRig.weaponTip.y * scale;
      if (this.equipment.weapon === 'staff') {
        this.particles.push({
          x: tipX,
          y: tipY,
          vx: 0,
          vy: 0,
          radius: 18 * scale,
          alpha: 0.9,
          life: 0,
          maxLife: 0.42,
          color: '#7efce0',
          kind: 'ring',
        });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          this.particles.push({
            x: tipX,
            y: tipY,
            vx: Math.cos(a) * (45 + Math.random() * 45),
            vy: Math.sin(a) * (45 + Math.random() * 45),
            radius: 3.5 * scale,
            alpha: 0.95,
            life: 0,
            maxLife: 0.36,
            color: i % 2 === 0 ? '#fde68a' : '#7efce0',
            kind: 'spark',
          });
        }
      } else if (this.equipment.weapon !== 'none') {
        for (let i = 0; i < 6; i++) {
          this.particles.push({
            x: tipX,
            y: tipY,
            vx: (Math.random() - 0.2) * 90 * this.flipX,
            vy: (Math.random() - 0.6) * 70,
            radius: 2.8 * scale,
            alpha: 0.85,
            life: 0,
            maxLife: 0.26,
            color: '#fff3c4',
            kind: 'spark',
          });
        }
      }
    }

    this.prevPhaseForEvents = currPhase;
  }

  spawnDust(x: number, y: number, count: number, strength = 1): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y - Math.random() * 6,
        vx: (Math.random() - 0.5) * 55 * strength - this.flipX * 20 * strength,
        vy: -(16 + Math.random() * 34) * strength,
        radius: (4 + Math.random() * 5) * strength,
        alpha: 0.42,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.24,
        color: '#c7b89c',
        kind: 'dust',
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.kind === 'dust') {
        pt.vx *= Math.exp(-3.5 * dt);
        pt.vy *= Math.exp(-2.5 * dt);
      } else if (pt.kind === 'spark') {
        pt.vy += 120 * dt;
      }
    }
  }

  /**
   * Sample an arbitrary pose at a given offset (used for Onion-Skinning!)
   */
  sampleOffsetRig(phaseDelta: number): SolvedRig {
    const t = (((this.time + phaseDelta) % 1) + 1) % 1;
    const pose = sampleAnimation(this.state, t, this.equipment);
    return solveRig(pose, this.facing, this.flipX, this.equipment, {
      cloakAngle: pose.cloakSway,
      headLag: 0,
      weaponLag: 0,
    });
  }
}
