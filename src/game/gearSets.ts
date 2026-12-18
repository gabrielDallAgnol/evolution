import * as THREE from 'three';
import type { WearableDef } from './equipment';

/**
 * The hero's outfits. Only the base is left: the four gear tiers (scavenger, woodsman, spire iron, relic warden) were
 * drawn and built for the first body, 3.5 heads tall, and were removed with it on 18 December 2026. Outfits for the
 * body at a person's proportions are to be drawn over it (public/assets/reference/hero_base/).
 */
export type GearTierId = 'base';

export interface GearSetDef {
  id: GearTierId;
  tier: number;
  name: string;
  subtitle: string;
  wearables: WearableDef[];
  /** Custom 3D sword (grip at origin, blade along +Y, edge along +X). Null keeps the default rusted sword. */
  buildSword: (() => THREE.Object3D) | null;
  /** Custom 3D shield (painted face +Z, straps -Z, centred at origin). Null keeps the default plank shield. */
  buildShield: (() => THREE.Object3D) | null;
  /** Custom 3D hand-axe (grip at origin, working end along +Y). Null keeps the default hand-axe. */
  buildAxe: (() => THREE.Object3D) | null;
}

export const GEAR_SETS: GearSetDef[] = [
  // ---------------------------------------------------------------------------
  // TIER 0: BASE (STARTING RAGS)
  // ---------------------------------------------------------------------------
  {
    id: 'base',
    tier: 0,
    name: 'Starting Rags',
    subtitle: 'Wren’s weathered burlap tunic, rope belt & rusted sword',
    wearables: [],
    buildSword: null,
    buildShield: null,
    buildAxe: null,
  },
];
