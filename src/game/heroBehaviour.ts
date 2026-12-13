import type { Hand, LocomotionSet } from './heroAnimator';

/**
 * What the hero can do, as three tables. Nothing here is code for one activity: a stance says
 * how the hero stands and moves, a tool says how it is held and what striking with it means,
 * and an action says what the hero does to something. Any stance, tool and action combine.
 *
 * Clips are asked for by name from most to least specific, and the first that exists is used:
 *
 *     <stance>_<tool>_<clip>   relaxed_axe_strike
 *     <tool>_<clip>            axe_strike
 *     <stance>_<clip>          relaxed_strike
 *     <clip>                   strike
 *     ...then each fallback in the row, the same way
 *
 * So every combination works with the clips that exist today, and a new clip dropped into the
 * hero's file improves every combination it is the best match for, with no change here.
 */

export type StanceId = 'relaxed' | 'combat' | 'carrying' | 'hurt' | 'down';
export type ActionId = 'strike' | 'reach' | 'inspect' | 'lift' | 'drop';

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
  /** How much of the plain walk's forward lean to take out, 0..1 (default 0.6). Someone hurt stays bent. */
  upright?: number;
}

export const STANCES: Record<StanceId, StanceDef> = {
  // Around the house, hands empty or holding a working tool.
  relaxed: {
    idle: ['idle_calm', 'stand'],
    walk: ['walk_calm', 'walk'],
    run: ['run_calm', 'run'],
    walkSpeed: 1.6,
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
  // Something heavy in both arms: no running, no rolling.
  carrying: {
    idle: ['carry_idle', 'stand'],
    walk: ['carry_walk', 'walk'],
    run: ['carry_walk', 'walk'],
    walkSpeed: 1.3,
    runSpeed: 1.3,
    turnRate: 7,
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
  /** What to call striking with it, for prompts. */
  strikeVerb: string;
  /** Clips for a strike with this tool, most wanted first. */
  strike: ClipChain;
  /** Multiplies the stance's speeds: a heavy tool slows the hero down. */
  speed: number;
  /** A held pose for the arms, layered over walking, when one exists. */
  hold: ClipChain;
}

/** `empty` is bare hands. */
export const TOOLS: Record<string, ToolBehaviour> = {
  empty: { stance: 'relaxed', strikeVerb: 'Touch', strike: [], speed: 1, hold: [] },
  sword: { stance: 'combat', strikeVerb: 'Slash', strike: ['slash', 'attack1'], speed: 1, hold: [] },
  axe: { stance: 'relaxed', strikeVerb: 'Chop', strike: ['chop', 'strike', 'attack1'], speed: 0.95, hold: ['hold_axe'] },
  pick: { stance: 'relaxed', strikeVerb: 'Mine', strike: ['mine', 'strike', 'attack3'], speed: 0.9, hold: ['hold_pick'] },
  hammer: { stance: 'relaxed', strikeVerb: 'Hammer', strike: ['hammer', 'strike', 'attack2'], speed: 0.95, hold: ['hold_hammer'] },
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
  // Swing what is in hand at something. The clip comes from the tool's row.
  strike: { standOff: 0.78, seconds: 0.6, contact: 0.41, clip: [] },
  // Hand to a point: touch, pick up, put down. Height decides how far the hero crouches.
  reach: { standOff: 0.24, seconds: 1.25, contact: 0.5, clip: ['reach'] },
  // Both hands under something heavy and up into the arms.
  lift: { standOff: 0.3, seconds: 1.5, contact: 0.5, clip: ['lift'] },
  // Set down what is being carried, just in front.
  drop: { standOff: 0, seconds: 1.3, contact: 0.55, clip: ['put_down'] },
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

/** The clips and speeds for moving in a stance with a tool. */
export function locomotionFor(stance: StanceId, tool: string, has: (name: string) => boolean): LocomotionSet {
  const def = STANCES[stance];
  const speed = TOOLS[tool]?.speed ?? 1;
  const walk = resolveClip(def.walk, stance, tool, has) ?? 'walk';
  return {
    idle: resolveClip(def.idle, stance, tool, has) ?? 'idle',
    walk,
    run: resolveClip(def.run, stance, tool, has) ?? 'run',
    walkSpeed: Math.max(def.walkSpeed * speed, 0.01),
    runSpeed: Math.max(def.runSpeed * speed, 0.02),
    // The plain walk and run were recorded with sword and shield up. A stance that is not a
    // fighting one, and has no walk of its own yet, lets the arms hang and swing instead.
    arms: def.guard || walk !== 'walk' ? 'clip' : 'swing',
    // Likewise their lean: a fighter's advance and charge. Walking, most of it comes out in
    // any stance. Running, a fighter with a weapon drawn keeps the charge; with a working
    // tool in hand about half comes out; with empty hands, most of it. (A walk or run
    // recorded for the stance is left as it was recorded.)
    upright: walk !== 'walk' ? undefined : { walk: def.upright ?? 0.6, run: def.guard ? 0 : tool === 'empty' ? 0.7 : 0.45 },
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
