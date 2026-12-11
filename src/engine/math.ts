export interface Vec2 {
  x: number;
  y: number;
}

export const TAU = Math.PI * 2;
export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  if (diff < -Math.PI) diff += TAU;
  return a + diff * t;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  return lerpAngle(current, target, 1 - Math.exp(-lambda * dt));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

export function easeInCubic(t: number): number {
  const u = clamp(t, 0, 1);
  return u * u * u;
}

export function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;
}

export function easeOutBack(t: number, overshoot = 1.70158): number {
  const u = clamp(t, 0, 1) - 1;
  return 1 + (overshoot + 1) * u * u * u + overshoot * u * u;
}

export function easeOutExpo(t: number): number {
  const u = clamp(t, 0, 1);
  return u === 1 ? 1 : 1 - Math.pow(2, -10 * u);
}

export function vec2(x = 0, y = 0): Vec2 {
  return { x, y };
}

export function add2(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub2(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function rot2(v: Vec2, rad: number): Vec2 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

export function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Analytic 2-bone Inverse Kinematics solver with soft-reach clamping
 * to eliminate harsh knee/elbow popping when approaching full extension.
 *
 * bendDir: +1 bends joint clockwise from root->target, -1 bends counter-clockwise.
 */
export interface TwoBoneIKResult {
  mid: Vec2;
  end: Vec2;
  angle1: number;
  angle2: number;
}

export function solveTwoBoneIK(
  root: Vec2,
  target: Vec2,
  l1: number,
  l2: number,
  bendDir: 1 | -1
): TwoBoneIKResult {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  let d = Math.hypot(dx, dy);
  const baseAngle = Math.atan2(dy, dx);

  const minReach = Math.abs(l1 - l2) + 0.5;
  const maxReach = (l1 + l2) * 0.996;

  // Soft-knee damping zone in the outer 5% of max reach prevents snapping pops
  const softStart = maxReach * 0.94;
  if (d > softStart) {
    const excess = d - softStart;
    const softSpan = maxReach - softStart;
    d = softStart + softSpan * (1 - Math.exp(-excess / Math.max(softSpan, 0.001)));
  }
  d = clamp(d, minReach, maxReach);

  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const offsetA = Math.acos(cosA);
  const angle1 = baseAngle + bendDir * offsetA;

  const mid: Vec2 = {
    x: root.x + Math.cos(angle1) * l1,
    y: root.y + Math.sin(angle1) * l1,
  };

  const end: Vec2 = {
    x: root.x + Math.cos(baseAngle) * d,
    y: root.y + Math.sin(baseAngle) * d,
  };

  const angle2 = Math.atan2(end.y - mid.y, end.x - mid.x);
  return { mid, end, angle1, angle2 };
}

/**
 * Damped harmonic spring for secondary physics (cloak sway, head lag, squash/stretch, bell pendulum).
 */
export class Spring1D {
  value: number;
  velocity = 0;
  stiffness: number;
  damping: number;

  constructor(initial = 0, stiffness = 140, damping = 14) {
    this.value = initial;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  step(target: number, dt: number): number {
    const clampedDt = Math.min(dt, 0.033);
    const force = (target - this.value) * this.stiffness;
    const drag = -this.velocity * this.damping;
    this.velocity += (force + drag) * clampedDt;
    this.value += this.velocity * clampedDt;
    return this.value;
  }

  impulse(vel: number): void {
    this.velocity += vel;
  }

  reset(val = 0): void {
    this.value = val;
    this.velocity = 0;
  }
}
