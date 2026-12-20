import * as THREE from 'three';
import type { InputFrame } from '../input';
import { SHADOW_HALF, SUN_OFFSET } from '../world/daylight';

/**
 * The free third-person camera: it orbits the hero, turned with the mouse, arrows or right stick, keeps
 * out of walls, shakes on hits, and carries the sun's shadows along with it. Moved out of game.ts on
 * 19 December 2026 as it was (docs/adding-a-feature.md); game.ts tells it each frame where the hero is.
 */

export const CAMERA_FOV = 50;
export const CAMERA_DISTANCE = 5.2;
export const CAMERA_FOCUS_HEIGHT = 1.45;
const CAMERA_ZOOM_MIN = 2.6;
const CAMERA_ZOOM_MAX = 7.8;
const CAMERA_PITCH_MIN = -0.25; // radians; negative looks up from below the hero's shoulder
const CAMERA_PITCH_MAX = 1.25;
const MOUSE_SENSITIVITY = 0.0026; // radians per pixel
/** How fast the camera comes round by itself behind a hero running sideways, in radians a second. */
const CAMERA_FOLLOW = 1.05;
const LOOK_RATE = 2.4; // radians per second from keys or stick
/** Keep this far from any wall the camera is pushed against. */
const CAMERA_WALL_GAP = 0.32;
/** Camera orbit: yaw 0 puts the camera on the +z side; it starts behind the hero, facing the house. */
export const START_YAW = Math.atan2(0.8, 0.6);

/** What the camera needs to know of the hero each frame. */
export interface CameraHero {
  body: { x: number; z: number; vx: number; vz: number };
  /** Drawn height of the feet (eased over stairs). */
  drawY: number;
  /** How far down the hero is crouched, 0..1. */
  crouch: number;
  /** Busy with a task: the camera does not come round by itself. */
  busy: boolean;
  /** The controller's own shake, 0.. (hits). */
  shake: number;
  /** The hero's state: a roll widens the view, a block or a close look narrows it. */
  state: string;
  inspecting: boolean;
}

export class FollowCamera {
  yaw = START_YAW;
  pitch = 0.22;
  /** How far the camera is now (pulled in by walls). */
  dist = CAMERA_DISTANCE;
  /** How far back and how high the camera sits; changed only by checks that need a close look. */
  reach = CAMERA_DISTANCE;
  height = CAMERA_FOCUS_HEIGHT;
  /** The point the camera looks at, just over the hero. */
  readonly focus: THREE.Vector3;
  /** From the focus toward the camera. */
  readonly dir = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly rayOrigin = new THREE.Vector3();
  private readonly raycaster = new THREE.Raycaster();
  private sinceLook = 0;
  private steer = 0;
  private shakeAmp = 0;
  private shakePhase = 0;
  private fov = CAMERA_FOV;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly keyLight: THREE.DirectionalLight,
    /** What the camera may not go through. */
    private readonly solids: THREE.Object3D[],
    start: { x: number; y: number; z: number }
  ) {
    this.focus = new THREE.Vector3(start.x, start.y + CAMERA_FOCUS_HEIGHT, start.z);
    // (Solids with a tree of boxes (raySplit.ts) then give only their nearest hit, which is all that is used.)
    (this.raycaster as THREE.Raycaster & { firstHitOnly?: boolean }).firstHitOnly = true;
  }

  /** A jolt of `amount` (a heavy step, a blow): it dies away by itself. */
  shake(amount: number): void {
    this.shakeAmp = Math.max(this.shakeAmp, amount);
  }

  update(dt: number, frame: InputFrame | null, hero: CameraHero, snap = false): void {
    const { body } = hero;
    if (frame) {
      this.yaw -= frame.lookDX * MOUSE_SENSITIVITY + frame.lookRateX * LOOK_RATE * dt;
      this.pitch += frame.lookDY * MOUSE_SENSITIVITY + frame.lookRateY * LOOK_RATE * dt;
      this.pitch = Math.min(CAMERA_PITCH_MAX, Math.max(CAMERA_PITCH_MIN, this.pitch));
      if (Math.abs(frame.zoomDelta) > 1e-4) {
        this.reach = THREE.MathUtils.clamp(this.reach + frame.zoomDelta * 0.55, CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX);
      }
      // Left alone, the camera comes round with the hero as they go off to one side, so a walk
      // can be steered without it. Any touch of the view takes it back at once.
      const looked = Math.abs(frame.lookDX) + Math.abs(frame.lookDY) > 0.5 || frame.lookRateX !== 0 || frame.lookRateY !== 0;
      this.sinceLook = looked ? 0 : this.sinceLook + dt;
      const going = Math.hypot(body.vx, body.vz);
      const steer = this.sinceLook > 0.6 && going > 0.8 && !hero.busy ? -frame.moveX * THREE.MathUtils.clamp(going / 4, 0.35, 1) * CAMERA_FOLLOW : 0;
      this.steer += (steer - this.steer) * (1 - Math.exp(-4 * dt));
      if (looked) this.steer = 0;
      this.yaw += this.steer * dt;
    }
    const { focus, dir, right, up, camera } = this;
    // The focus follows the drawn hero closely; a little lag takes the edge off stairs and rolls.
    const k = snap ? 1 : 1 - Math.exp(-14 * dt);
    focus.x += (body.x - focus.x) * k;
    focus.y += (hero.drawY + this.height - hero.crouch * 0.28 - focus.y) * k;
    focus.z += (body.z - focus.z) * k;

    // Multi-ray wall avoidance (center + 4 near-plane corners) so grazing walls never clips through.
    dir.set(Math.cos(this.pitch) * Math.sin(this.yaw), Math.sin(this.pitch), Math.cos(this.pitch) * Math.cos(this.yaw));
    right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    up.crossVectors(right, dir).normalize();
    let minDist = this.reach;
    const offsets: Array<[number, number]> = [
      [0, 0],
      [0.2, 0.14],
      [-0.2, 0.14],
      [0.2, -0.14],
      [-0.2, -0.14],
    ];
    this.raycaster.far = this.reach + CAMERA_WALL_GAP;
    for (const [ox, oy] of offsets) {
      this.rayOrigin.copy(focus).addScaledVector(right, ox).addScaledVector(up, oy);
      this.raycaster.set(this.rayOrigin, dir);
      const hit = this.raycaster.intersectObjects(this.solids, false)[0];
      if (hit) minDist = Math.min(minDist, Math.max(0.55, hit.distance - CAMERA_WALL_GAP));
    }
    // Pull in at once (never show the inside of a wall), ease back out.
    this.dist = minDist < this.dist || snap ? minDist : this.dist + (minDist - this.dist) * (1 - Math.exp(-6 * dt));

    // Smooth framerate-independent harmonic camera shake.
    const ctrlShake = hero.shake > 0 ? hero.shake * 0.08 : 0;
    this.shakeAmp = Math.max(this.shakeAmp * Math.exp(-14 * dt), ctrlShake);
    this.shakePhase += dt * 42;
    const sx = Math.sin(this.shakePhase) * this.shakeAmp;
    const sy = Math.cos(this.shakePhase * 1.37) * this.shakeAmp * 0.7;

    // Subtle dynamic FOV framing (widens gently during sprint/roll, tightens slightly on block/inspect).
    const speed = Math.hypot(body.vx, body.vz);
    const targetFov =
      hero.state === 'dodge'
        ? CAMERA_FOV + 4.0
        : hero.state === 'block' || hero.inspecting
          ? CAMERA_FOV - 2.5
          : CAMERA_FOV + THREE.MathUtils.clamp((speed - 2.5) * 1.1, 0, 2.8);
    this.fov = snap ? CAMERA_FOV : this.fov + (targetFov - this.fov) * (1 - Math.exp(-7 * dt));
    if (Math.abs(camera.fov - this.fov) > 0.02) {
      camera.fov = this.fov;
      camera.updateProjectionMatrix();
    }

    camera.position.copy(focus).addScaledVector(dir, this.dist);
    camera.position.addScaledVector(right, sx).addScaledVector(up, sy);
    camera.lookAt(focus);

    // Snap directional shadow target to texel grid to eliminate shadow-edge shimmer while moving.
    // (By the map's own width: it was by a 2048th whatever the map, half a point at light quality's 1024.)
    const texel = (SHADOW_HALF * 2) / this.keyLight.shadow.mapSize.x;
    const snapX = Math.round(focus.x / texel) * texel;
    const snapY = Math.round(focus.y / texel) * texel;
    const snapZ = Math.round(focus.z / texel) * texel;
    this.keyLight.target.position.set(snapX, snapY, snapZ);
    this.keyLight.position.set(snapX, snapY, snapZ).add(SUN_OFFSET);
  }
}
