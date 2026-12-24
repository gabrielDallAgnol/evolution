import type * as THREE from 'three';
import type { InputFrame } from './input';
import type { HeroAudio } from './sound/audio';
import type { Daytime } from './world/daytime';
import type { Food } from './world/food';
import type { Forest } from './world/forest';
import type { Body, Level } from './world/level';
import type { RainMap } from './world/rainMap';
import type { Water } from './world/water';
import type { Weather } from './world/weather';
import type { Wetness } from './world/wetness';
import type { House } from './home/house';
import type { Herd } from './creatures/herd';

/**
 * A feature: one part of the game that adds itself to it (the horizon, small life, and the cave, the
 * waterfall, the reader and the rest to come). It lives in its own folder, is made once by game.ts from
 * the list in featureList.ts, and is told each frame what it needs. So a new part of the game is a new
 * file and one line in that list, and two sessions adding two parts do not both edit game.ts.
 *
 * What it may not do through here it should not do at all: move the hero, or change another feature.
 * A part that needs more of the game than `World` gives should ask for it to be added here, in one
 * place, rather than reach into game.ts. See docs/adding-a-feature.md.
 */

/** What every feature is given when it is made: the world as it stands, read and added to, not replaced. */
export interface World {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  /** The land, the trees as solid things, what can be used (`level.usables`), and where things can stand. */
  level: Level;
  forest: Forest;
  /** The fruit on the bushes (food.ts), for a part that changes a bush (the gift of size); null in the checks that have none. */
  food: Food | null;
  water: Water;
  weather: Weather;
  daytime: Daytime;
  /** Who is in the rain: `wetness.tend(object, body, stuff, dt, rain)` each frame for anything that should get wet. */
  wetness: Wetness;
  rainMap: RainMap;
  house: House;
  audio: HeroAudio;
  /** The page's switches (`?lab`, `?rain`, `?hour=21`...). */
  modes: URLSearchParams;
  /** True in the checks and labs that want the world quiet (`?verify`, `?lab`, `?moves`...): leave out what moves by itself. */
  alone: boolean;
  /** Where the hero is and how fast they go. Read it; never move it. */
  hero: Readonly<Body>;
  /** The way the hero faces on the ground: a unit vector, `x` east and `y` along z. Read it; never turn it. */
  facing(): { readonly x: number; readonly y: number };
  /** Every kind of creature about (herd.ts), for a part that acts on animals (the gift of size). Empty when `alone`. */
  herds: readonly Herd[];
  /** A line in the place line at the top of the screen, for `seconds`. */
  say(text: string, seconds?: number): void;
  /** Holds the picture still for `seconds`, as a heavy hit does (the hero, the animals and the gift wait; features are still updated, with `hitstop` true): for a first drawn large (gift/journey.ts). */
  holdStill(seconds: number): void;
}

/** One frame, as a feature sees it. */
export interface Step {
  /** Seconds since the last frame. */
  dt: number;
  /** Seconds of game time since the start (stops while paused). */
  time: number;
  /** The player is in play: not the title, not paused. */
  playing: boolean;
  /** The game has stopped for a hit (a few frames): things that move with the action should hold still. */
  hitstop: boolean;
  /** This frame's controls. `keysPressed` has the keys (KeyboardEvent.code) that went down this frame. */
  input: InputFrame;
}

export interface Feature {
  /** Each frame, while the game is not paused. */
  update?(step: Step): void;
  /** Left out of the pool's mirror (far or small things the water does not need to show). */
  hideInMirror?: THREE.Object3D[];
  /** The loading screen stays up until this is done (models fetched, pictures made). */
  ready?: Promise<unknown>;
  /**
   * True while this feature has the controls (a screen of its own is open): the hero then stands still
   * and Esc does not pause. The feature reads `step.input` itself, and closes on Esc.
   */
  holdsControls?(): boolean;
  /** A name for where the hero is (the place line), or null to leave it to the level. */
  placeName?(x: number, z: number): string | null;
  /**
   * Draws the frame, in place of the plain `renderer.render(scene, camera)`: for the one feature that owns the final
   * picture (picture.ts). The first feature in the list that has it is the one used.
   */
  draw?(): void;
  /** Anything scripts and the console should reach: `__GAME__.features.<name>`. */
  api?: unknown;
}

export interface FeatureDef {
  /** Short, one word: how it is named in `__GAME__.features` and in errors. */
  name: string;
  /** Made only when this is true (left out, always). For example `(w) => !w.alone`. */
  when?(world: World): boolean;
  create(world: World): Feature;
}

/**
 * What each feature's `update` costs the processor, under `?cost` only: milliseconds in all and frames counted, by
 * name. A check sets both to 0, plays some hundreds of frames and divides (scripts/runs/size-cost.js). The clock of a
 * page is coarse (some 0.1 ms), so one frame says nothing and a thousand say it well.
 */
export const featureCost = new Map<string, { ms: number; frames: number }>();
function timed(name: string, feature: Feature, world: World): Feature {
  const update = feature.update;
  if (!update || !world.modes.has('cost')) return feature;
  const cost = { ms: 0, frames: 0 };
  featureCost.set(name, cost);
  feature.update = (step) => {
    const from = performance.now();
    update.call(feature, step);
    cost.ms += performance.now() - from;
    cost.frames++;
  };
  return feature;
}

/** Makes every feature in the list that wants to be made, in order. A feature that fails to make is reported and left out. */
export function makeFeatures(defs: readonly FeatureDef[], world: World): Map<string, Feature> {
  const made = new Map<string, Feature>();
  for (const def of defs) {
    if (made.has(def.name)) throw new Error(`two features are called "${def.name}"`);
    if (def.when && !def.when(world)) continue;
    try {
      made.set(def.name, timed(def.name, def.create(world), world));
    } catch (e) {
      console.error(`feature "${def.name}" failed to start:`, e);
    }
  }
  madeNow = made;
  return made;
}

/**
 * A drawn word (the impact words: WHAM, POP!), asked for by any part of the game without knowing who draws it:
 * `drawnWords.draw('POP!', at, 'grow')`. The impact words feature (combat/impactWords.ts) listens and draws; where
 * it is not made, nothing is drawn. `text` null takes the next of the kind's own words. `kind` is one of its kinds
 * (docs/impact-words.md); one it does not know is drawn as a strike. Returns whether anybody drew it.
 */
type WordDrawer = (text: string | null, at: { x: number; y: number; z: number }, kind: string) => void;
let wordDrawer: WordDrawer | null = null;
export const drawnWords = {
  draw(text: string | null, at: { x: number; y: number; z: number }, kind: string): boolean {
    try {
      wordDrawer?.(text, at, kind);
    } catch (e) {
      console.error('a drawn word failed:', e);
    }
    return wordDrawer !== null;
  },
  /** Whoever draws them says so (one at a time: the last to say so draws). */
  drawer(fn: WordDrawer | null): void {
    wordDrawer = fn;
  },
};

/**
 * Something of the gift that anybody standing near could see: a thing grown, shrunk, snapped back or refused, and
 * where. Told by whoever does it (gift/sizeGift.ts), heard by whoever might be watching (people/visitor.ts), so
 * that neither knows the other. `klass` is the thing's class (pebble, hand ... house: gift/sizing.ts).
 */
export type Wonder = { kind: 'grow' | 'shrink' | 'snap' | 'refuse'; klass: string; x: number; y: number; z: number };
const watchers = new Set<(w: Wonder) => void>();
export const wonders = {
  tell(w: Wonder): void {
    for (const see of watchers) {
      try {
        see(w);
      } catch (e) {
        console.error('a watcher of the gift failed:', e);
      }
    }
  },
  /** Watch; returns how to stop. */
  hear(fn: (w: Wonder) => void): () => void {
    watchers.add(fn);
    return () => watchers.delete(fn);
  },
};

/**
 * Has another part of the game the controls: a feature with a screen of its own open (`holdsControls`, the reader),
 * or the book? A feature that reads keys of its own (the gift's Z, X and C) asks this first, since every feature is
 * given every frame's keys. `but`: the feature asking, which does not count against itself.
 */
let madeNow: Map<string, Feature> | null = null;
export function controlsHeld(but?: Feature): boolean {
  if (madeNow) for (const f of madeNow.values()) if (f !== but && f.holdsControls?.()) return true;
  // (The book is the house's, not a feature: open, its page is shown.)
  const book = typeof document === 'undefined' ? null : document.getElementById('book');
  return !!book && !book.classList.contains('hidden');
}

/**
 * Things the hero has done that other parts of the game may care about (the reader's experience, for one):
 * told by whoever saw them happen, heard by whoever listens. Added for the reader (docs/reader.md), which
 * finds builds, house steps and tools by itself; the rest have to be told:
 *
 * - `ate`: game.ts, where the hero swallows a fruit, `happenings.tell({ kind: 'ate', what: 'red berries' })`.
 * - `defeated`: the combat, when a creature is beaten, `what` its kind. Not yet told.
 * - `first`: anything done for the first time that is worth a little experience (`what` names it, once).
 */
export type Happening = { kind: 'ate' | 'defeated' | 'first'; what: string };
const listeners = new Set<(h: Happening) => void>();
export const happenings = {
  tell(h: Happening): void {
    for (const hear of listeners) {
      try {
        hear(h);
      } catch (e) {
        console.error('a listener to happenings failed:', e);
      }
    }
  },
  /** Listen; returns how to stop. */
  hear(fn: (h: Happening) => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
