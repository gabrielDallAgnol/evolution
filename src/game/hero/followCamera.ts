import * as THREE from 'three';
import type { InputFrame } from '../input';
import { SHADOW_HALF, SUN_OFFSET } from '../world/daylight';

/**
 * The free third-person camera: it orbits the hero, turned with the mouse, arrows or right stick, keeps
 * out of walls, shakes on hits, and carries the sun's shadows along with it. Moved out of game.ts on
 * 19 December 2026 (docs/adding-a-feature.md); game.ts tells it each frame where the hero is. What each
 * of its motions is for, with the numbers: docs/camera.md.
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
/** The five rays that ask for walls: the middle, and near the picture's corners (metres right, up). */
const WALL_RAYS = [
  [0, 0],
  [0.2, 0.14],
  [-0.2, 0.14],
  [0.2, -0.14],
  [-0.2, -0.14],
] as const;
/** The self-turning waits this long after the player last turned the view. */
const LOOK_WAIT = 0.6;
/** A shake turns the camera this many radians for each unit of its amount, and never more than the most: about 5 px
 *  of a 720 px picture for a blow on a slime (0.05), 15 px at the very most. */
const SHAKE_TURN = 0.12;
const SHAKE_MOST = 0.02;
/** Shakes a second: six frames each at 60 a second, three at 30, so it reads as a shake at both. */
const SHAKE_HZ = 10;
/** With the system's "reduce motion" on, this much of a shake is left: a blow is still told, hardly moving. */
const SHAKE_CALM = 0.25;
/** How far the camera's eye goes down with him when he lies on the ground, in metres. */
const DOWN_LOOK = 0.5;
/** Camera orbit: yaw 0 puts the camera on the +z side; it starts behind the hero, facing the house. */
export const START_YAW = Math.atan2(0.8, 0.6);

/** What the camera needs to know of the hero each frame. */
export interface CameraHero {
  body: { x: number; z: number; vx: number; vz: number };
  /** Drawn height of the feet (eased over stairs). */
  drawY: number;
  /** How far down the hero is crouched, 0..1. */
  crouch: number;
  /** How far he has fallen: 0 on his feet, 1 flat on the ground (the same value that lays his body down). */
  fall: number;
  /** Busy with a task: the camera does not come round by itself. */
  busy: boolean;
  /** The controller's own shake, 0.. (hits). */
  shake: number;
  /** Time is stopped on a hit: the shake keeps its strength until it goes on. */
  frozen: boolean;
  /** The hero's state: a block narrows the view, as a close look does. */
  state: string;
  inspecting: boolean;
}

export class FollowCamera {
  yaw = START_YAW;
  pitch = 0.22;
  /** How far the camera is now (pulled in by walls). */
  dist = CAMERA_DISTANCE;
  /** How far back the camera is asked to sit (the wheel; checks that need a close look), and how high it looks. */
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
  /** The reach as it glides to where the wheel has put it. */
  private near = CAMERA_DISTANCE;
  /** 0..1: how far the camera looks down at him lying; and what tells his getting up from his falling. */
  private low = 0;
  private lastFall = 0;
  private rising = false;
  private shakeAmp = 0;
  private shakeTime = 0;
  private shakeNew = false;
  /** The player's system asks for less motion (read each frame: it can be changed while the game runs). */
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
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

  /** A jolt of `amount` (a heavy step, a blow): it dies away by itself. A weaker one does not break into a stronger. */
  shake(amount: number): void {
    if (amount < this.shakeAmp) return;
    this.shakeAmp = amount;
    this.shakeTime = 0;
    this.shakeNew = true;
  }

  /** Put the camera somewhere at once, with no glide (checks, labs, scripted pictures). */
  place(yaw: number, pitch: number, distance: number, height: number): void {
    this.yaw = yaw;
    this.pitch = pitch;
    this.reach = this.near = distance;
    this.height = height;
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
      // can be steered without it. Any touch of the view takes it back: the turning dies away in about 0.15 s
      // (it was cut in one frame, 60 degrees a second to none, which read as a stumble) and waits its time again.
      const looked = Math.abs(frame.lookDX) + Math.abs(frame.lookDY) > 0.5 || frame.lookRateX !== 0 || frame.lookRateY !== 0;
      this.sinceLook = looked ? 0 : this.sinceLook + dt;
      const going = Math.hypot(body.vx, body.vz);
      const steer = this.sinceLook > LOOK_WAIT && going > 0.8 && !hero.busy ? -frame.moveX * THREE.MathUtils.clamp(going / 4, 0.35, 1) * CAMERA_FOLLOW : 0;
      this.steer += (steer - this.steer) * (1 - Math.exp(-(this.sinceLook > LOOK_WAIT ? 4 : 14) * dt));
      this.yaw += this.steer * dt;
    }
    const { focus, dir, right, up, camera } = this;
    // Thrown down, he is looked at where he lies. It goes down a little after him, which gives the fall its weight, and
    // starts up as soon as he does: waiting for him to be up, he overtook it and stood too high in the picture.
    if (hero.fall !== this.lastFall) this.rising = hero.fall < this.lastFall;
    this.lastFall = hero.fall;
    const low = this.rising ? 0 : hero.fall;
    this.low = snap ? low : this.low + (low - this.low) * (1 - Math.exp(-5 * dt));
    // The focus follows the drawn hero closely; a little lag takes the edge off stairs and rolls.
    const k = snap ? 1 : 1 - Math.exp(-14 * dt);
    focus.x += (body.x - focus.x) * k;
    // (Not with the view near level or from below, nor in the water: looking lower would bring it down onto the ground
    // or the water, which pulls it in to him: from 5.2 m to 0.55 in the pool.)
    const stands = hero.drawY + this.height - hero.crouch * 0.28;
    const lower = Math.max(Math.min(stands, 0.95), stands - this.low * DOWN_LOOK * THREE.MathUtils.smoothstep(this.pitch, -0.1, 0.1));
    focus.y += (lower - focus.y) * k;
    focus.z += (body.z - focus.z) * k;

    // Multi-ray wall avoidance (center + 4 near-plane corners) so grazing walls never clips through.
    dir.set(Math.cos(this.pitch) * Math.sin(this.yaw), Math.sin(this.pitch), Math.cos(this.pitch) * Math.cos(this.yaw));
    right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    up.crossVectors(right, dir).normalize();
    // The wheel's step is glided through, in as out (taken for a wall, a step in was a cut of 55 cm in one frame).
    const wasNear = this.near;
    this.near = snap ? this.reach : this.near + (this.reach - this.near) * (1 - Math.exp(-14 * dt));
    let minDist = this.near;
    this.raycaster.far = this.near + CAMERA_WALL_GAP;
    for (const [ox, oy] of WALL_RAYS) {
      this.rayOrigin.copy(focus).addScaledVector(right, ox).addScaledVector(up, oy);
      this.raycaster.set(this.rayOrigin, dir);
      const hit = this.raycaster.intersectObjects(this.solids, false)[0];
      if (hit) minDist = Math.min(minDist, Math.max(0.55, hit.distance - CAMERA_WALL_GAP));
    }
    // Pull in at once (never show the inside of a wall), ease back out. (A wheel's step out is already eased.)
    const out = this.dist + Math.max(0, this.near - wasNear);
    this.dist = minDist < out || snap ? minDist : out + (minDist - out) * (1 - Math.exp(-6 * dt));

    // Subtle dynamic FOV framing: opens a little with speed, tightens on a block or a close look. A roll asks for
    // nothing of its own: it used to open 4 degrees, and with the camera's lag he shrank by a seventh and grew again
    // at every roll, which pumped the picture.
    const speed = Math.hypot(body.vx, body.vz);
    const targetFov = this.calm.matches
      ? CAMERA_FOV
      : hero.state === 'block' || hero.inspecting
        ? CAMERA_FOV - 2.5
        : CAMERA_FOV + THREE.MathUtils.clamp((speed - 2.5) * 1.1, 0, 2);
    this.fov = snap ? CAMERA_FOV : this.fov + (targetFov - this.fov) * (1 - Math.exp(-5 * dt));
    if (Math.abs(camera.fov - this.fov) > 0.02) {
      camera.fov = this.fov;
      camera.updateProjectionMatrix();
    }

    camera.position.copy(focus).addScaledVector(dir, this.dist);
    camera.lookAt(focus);

    // The shake turns the camera after it has looked at him, so that he moves in the picture with everything else.
    // (Moved sideways before looking, it turned back onto him: the trees slid and he and what he hit stood still.)
    // It is a cosine from the blow, so its first drawn frame is its full strength, always the same; and it keeps that
    // strength while the hit holds time still, to die away as things move again.
    if (hero.shake * 0.08 > this.shakeAmp) this.shakeAmp = hero.shake * 0.08;
    if (this.shakeNew) this.shakeNew = false;
    else {
      this.shakeTime += dt;
      if (!hero.frozen) this.shakeAmp *= Math.exp(-10 * dt);
    }
    if (this.shakeAmp > 1e-4) {
      const turn = Math.min(SHAKE_MOST, this.shakeAmp * SHAKE_TURN) * (this.calm.matches ? SHAKE_CALM : 1);
      const beat = 2 * Math.PI * SHAKE_HZ * this.shakeTime;
      camera.rotateX(-turn * Math.cos(beat));
      camera.rotateZ(turn * 0.5 * Math.sin(beat * 0.8));
    } else this.shakeAmp = 0;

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
