import type { Hand, LocomotionSet } from './heroAnimator';
import { BODY_GAIT } from './gaitClips';

/**
 * What the hero can do, as three tables. Nothing here is code for one activity: a stance says
 * how the hero stands and moves, a tool says how it is held and how it slows the hero,
 * and an action says what the hero does to something. Any stance, tool and action combine.
 *
 * Clips are asked for by name from most to least specific, and the first that exists is used:
 *
 *     <stance>_<tool>_<clip>   relaxed_axe_walk
 *     <tool>_<clip>            axe_walk
 *     <stance>_<clip>          relaxed_walk
 *     <clip>                   walk
 *     ...then each fallback in the row, the same way
 *
 * So every combination works with the clips that exist today, and a new clip dropped into the
 * hero's file improves every combination it is the best match for, with no change here.
 */

export type StanceId = 'relaxed' | 'combat' | 'carrying' | 'hurt' | 'down';
export type ActionId = 'reach' | 'inspect' | 'lift' | 'drop' | 'place' | 'climb' | 'work' | 'eat' | 'drink';

/** A clip to look for, then what to settle for if it is missing. */
export type ClipChain = string[];

export interface StanceDef {
  idle: ClipChain;
  walk: ClipChain;
  run: ClipChain;
  /** Ground speed in m/s. `run` equal to `walk` means this stance cannot run. */
  walkSpeed: number;
  runSpeed: number;
  /** How quickly the hero turns to face a new direction (higher is snappier). */
  turnRate: number;
  canMove: boolean;
  canRoll: boolean;
  canBlock: boolean;
  /** The arms are held up in a guard, as the plain walk and run clips have them. */
  guard?: boolean;
  /** How much of the plain walk's forward lean to take out, 0..1 (default 0.97). Someone hurt stays bent. */
  upright?: number;
}

export const STANCES: Record<StanceId, StanceDef> = {
  // Around the house, hands empty or holding a working tool.
  relaxed: {
    idle: ['idle_calm', 'stand'],
    walk: ['walk_calm', 'walk'],
    run: ['run_calm', 'run'],
    // (1.25 m/s, the owner's choice of 16 December 2026: a natural pace for his short legs, 0.66 m; 1.6 was a tall
    // man's brisk walk, and looked hurried. docs/gait-reference.md.)
    walkSpeed: 1.25,
    runSpeed: 4.2,
    turnRate: 11,
    canMove: true,
    canRoll: true,
    canBlock: false,
  },
  // Weapon drawn.
  combat: {
    idle: ['idle'],
    walk: ['walk'],
    run: ['run'],
    walkSpeed: 1.8,
    runSpeed: 4.6,
    turnRate: 15,
    canMove: true,
    canRoll: true,
    canBlock: true,
    guard: true,
  },
  // Something heavy in both arms: a slower run, no rolling.
  carrying: {
    idle: ['carry_idle', 'stand'],
    walk: ['carry_walk', 'walk'],
    run: ['carry_run', 'run_calm', 'run'],
    walkSpeed: 1.1, // (slower than empty-handed, 1.25)
    runSpeed: 3.5,
    turnRate: 9,
    canMove: true,
    canRoll: false,
    canBlock: false,
  },
  // Badly hurt or worn out: slow.
  hurt: {
    upright: 0.2,
    idle: ['hurt_idle', 'stand'],
    walk: ['hurt_walk', 'walk'],
    run: ['hurt_walk', 'walk'],
    walkSpeed: 1.0,
    runSpeed: 1.6,
    turnRate: 6,
    canMove: true,
    canRoll: false,
    canBlock: false,
  },
  // Knocked flat. The only way out is getting up.
  down: {
    idle: ['down_idle', 'stand'],
    walk: ['down_idle', 'stand'],
    run: ['down_idle', 'stand'],
    walkSpeed: 0,
    runSpeed: 0,
    turnRate: 0,
    canMove: false,
    canRoll: false,
    canBlock: false,
  },
};

export interface ToolBehaviour {
  /** The stance the hero takes with this in hand. */
  stance: StanceId;
  /** Multiplies the stance's speeds: a heavy tool slows the hero down. */
  speed: number;
  /** A held pose for the arms, layered over walking, when one exists. */
  hold: ClipChain;
}

/** `empty` is bare hands. */
export const TOOLS: Record<string, ToolBehaviour> = {
  empty: { stance: 'relaxed', speed: 1, hold: [] },
  sword: { stance: 'combat', speed: 1, hold: [] },
  axe: { stance: 'relaxed', speed: 0.95, hold: ['hold_axe'] },
  pick: { stance: 'relaxed', speed: 0.9, hold: ['hold_pick'] },
  hammer: { stance: 'relaxed', speed: 0.95, hold: ['hold_hammer'] },
};

export interface ActionDef {
  /** How close to stand, measured from the edge of the thing, in metres. */
  standOff: number;
  /** How long it takes when no clip sets the length, in seconds. */
  seconds: number;
  /** When in the action the contact happens, 0..1: the hit lands, the hand closes. */
  contact: number;
  /** Clips to try. Empty means the action is made of posture and reaching alone. */
  clip: ClipChain;
}

export const ACTIONS: Record<ActionId, ActionDef> = {
  // Hand to a point: touch, pick up, put down. Height decides how far the hero crouches.
  reach: { standOff: 0.24, seconds: 1.25, contact: 0.5, clip: ['reach'] },
  // A fruit off a bush and up to the mouth, chewed and swallowed.
  eat: { standOff: 0.24, seconds: 3.2, contact: 0.2, clip: ['eat'] },
  // Down at the water's edge: two handfuls, scooped up and drunk.
  drink: { standOff: 0.36, seconds: 4.8, contact: 0.2, clip: ['drink'] },
  // Both hands under something heavy and up into the arms.
  lift: { standOff: 0.3, seconds: 1.5, contact: 0.5, clip: ['lift'] },
  // Set down what is being carried, just in front.
  drop: { standOff: 0, seconds: 1.6, contact: 0.5, clip: ['put_down'] },
  // Raise what is being carried and push it into its place in a wall.
  place: { standOff: 0.45, seconds: 2, contact: 0.7, clip: [] },
  // Up the ladder with a load on the shoulder, lay it on the roof, and down again (see CLIMB in game.ts).
  climb: { standOff: 0, seconds: 5.8, contact: 0.66, clip: [] },
  // Hew and knock together what lies on the bench.
  work: { standOff: 0.33, seconds: 3.4, contact: 0.97, clip: [] },
  // Lean in and look closely.
  inspect: { standOff: 0.75, seconds: 1.9, contact: 0.5, clip: ['inspect'] },
};

/** First clip that exists for this stance and tool, following the fallback order above. */
export function resolveClip(chain: ClipChain, stance: StanceId, tool: string, has: (name: string) => boolean): string | null {
  for (const clip of chain) {
    for (const name of [`${stance}_${tool}_${clip}`, `${tool}_${clip}`, `${stance}_${clip}`, clip]) {
      if (has(name)) return name;
    }
  }
  return null;
}

/**
 * The walk and run are the baked ones (bakedMoves.ts), with the arms and the trunk as a person's already: the arm swing
 * and the straightening made for the recorded walk are not laid over them (they took the shoulders' turn and the arms'
 * own swing away).
 */
let bakedLocomotion = false;
export function useBakedLocomotion(on: boolean): void {
  bakedLocomotion = on;
}

/** The clips and speeds for moving in a stance with a tool. */
export function locomotionFor(stance: StanceId, tool: string, has: (name: string) => boolean): LocomotionSet {
  const def = STANCES[stance];
  const speed = TOOLS[tool]?.speed ?? 1;
  const walk = resolveClip(def.walk, stance, tool, has) ?? 'walk';
  // A walk and run made on this body (gaitClips.ts, loadBodyClips) are played as they were made.
  const own = BODY_GAIT.own && walk === 'walk';
  return {
    idle: resolveClip(def.idle, stance, tool, has) ?? 'idle',
    walk,
    run: resolveClip(def.run, stance, tool, has) ?? 'run',
    walkSpeed: Math.max(def.walkSpeed * speed, 0.01),
    runSpeed: Math.max(def.runSpeed * speed, 0.02),
    // The plain walk and run were recorded with sword and shield up. A stance that is not a
    // fighting one, and has no walk of its own yet, lets the arms hang and swing instead.
    arms: own || bakedLocomotion || def.guard || walk !== 'walk' ? 'clip' : 'swing',
    // Likewise their lean: a fighter's advance and charge. Walking, nearly all of it comes out
    // in any stance, leaving the two or three degrees people walk with. Running, it comes down
    // to a runner's eight or so; only a fighter with a weapon drawn still leans into the charge.
    // (A walk or run recorded for the stance is left as it was recorded.)
    upright: own || bakedLocomotion || walk !== 'walk' ? undefined : { walk: def.upright ?? 0.97, run: def.guard ? 0.55 : tool === 'empty' ? 0.95 : 0.85 },
  };
}

/**
 * How the body shapes itself to reach a point at `height` above the ground the hero stands on:
 * crouch for low things, bend at the waist for things below the hands.
 */
export function postureForHeight(height: number): { crouch: number; lean: number } {
  const low = Math.min(1, Math.max(0, (0.85 - height) / 0.7));
  // A little forward bend even at waist height: the hero's arms are short.
  const mid = height < 1.2 ? 0.22 : 0;
  // Only part of the bend is set here; the body bends further by itself if the arm still
  // cannot reach (see `followReach` in heroAnimator.ts).
  return { crouch: low, lean: mid + low * 0.4 };
}

/**
 * How far from a point at `height` the hero should stand to reach it comfortably. A thing at
 * shoulder height is reached at nearly arm's length; one far above or below is reached from
 * closer in, since the arm also has to cover the difference in height.
 */
export function reachStandOff(height: number): number {
  const ARM = 0.44; // shoulder to palm, a little bent
  const SHOULDER = 1.1;
  const { crouch } = postureForHeight(height);
  const rise = Math.max(0, Math.abs(height - SHOULDER) - crouch * 0.44);
  const minOff = height < 0.4 ? 0.34 : 0.28;
  return Math.min(ARM, Math.max(minOff, Math.sqrt(Math.max(0, ARM * ARM - rise * rise))));
}

/** The hand that is free to reach with: the right if it holds nothing, otherwise the left. */
export function freeHand(tool: string | null): Hand {
  return tool ? 'left' : 'right';
}
