import { Bird, BIRD_ACTS, BIRD_FACES } from './bird';
import { Boar, BOAR_ACTS, BOAR_FACES } from './boar';
import { Fish, FISH_ACTS, TANK } from './fish';
import type { Critter } from './herd';
import { Rabbit, RABBIT_ACTS, RABBIT_FACES } from './rabbit';
import { Slime, SLIME_ACTS, SLIME_FACES } from './slime';

/** What the creature lab and the movement check need of a creature. */
export interface Subject extends Critter {
  act: string;
  readonly busy: boolean;
  forcedFace: string | null;
  heading: number;
  placeAt(x: number, z: number, yaw?: number): void;
  play(act: string): void;
  measure(): object;
  setColour?(colour: number): void;
  setOpacity?(opacity: number): void;
}

/** What the movement check asks (src/game/labs/creatureCheck.ts). */
export type CheckName = 'gravity' | 'air' | 'start' | 'slide' | 'ground' | 'pop' | 'rate' | 'aside' | 'unpushed' | 'strays';

export interface Kind {
  make: () => Promise<Subject | null>;
  acts: string[];
  faces: string[];
  /** For the lab: the height it looks at, and how much it takes in. */
  middle: number;
  half: number;
  /** Where its face is, ahead of the middle of it and up, and how much to take in close up. */
  face: { ahead: number; up: number; half: number };
  /** It lives in water: how deep the lab's tank is. */
  tank?: number;
  /** The acts it gets about by, done this many times running. */
  travels: Record<string, number>;
  /** Where it may go past a limit of the movement check: how far, and why. Say why: it is printed. */
  allowed?: Partial<Record<CheckName, { upTo: number; why: string }>>;
}

/** Every creature there is. A new one is listed here, and then the lab shows it and the movement check tries it. */
export const CREATURES: Record<string, Kind> = {
  slime: {
    make: () => Slime.make() as Promise<unknown> as Promise<Subject | null>,
    acts: SLIME_ACTS,
    faces: Object.keys(SLIME_FACES),
    middle: 0.26,
    half: 0.36,
    face: { ahead: 0.1, up: 0.2, half: 0.2 },
    travels: { hop: 4 },
    allowed: {
      start: { upTo: 240, why: 'A jelly goes splat, hop, splat: it lets go all at once and stops where it lands. Left so on purpose.' },
      gravity: { upTo: 8.5, why: 'It comes down quicker than it should, which keeps it snappy. Left so on purpose.' },
    },
  },
  horned_rabbit: {
    make: () => Rabbit.make() as Promise<unknown> as Promise<Subject | null>,
    acts: RABBIT_ACTS,
    faces: RABBIT_FACES,
    middle: 0.28,
    half: 0.4,
    face: { ahead: 0.19, up: 0.34, half: 0.15 },
    travels: { hop: 4, run: 5 },
  },
  boar: {
    make: () => Boar.make() as Promise<unknown> as Promise<Subject | null>,
    acts: BOAR_ACTS,
    faces: BOAR_FACES,
    middle: 0.46,
    half: 0.86,
    face: { ahead: 0.6, up: 0.56, half: 0.3 },
    travels: { walk: 1, trot: 1, charge: 1 },
  },
  fish: {
    make: () => Fish.make(1, {}, TANK) as Promise<unknown> as Promise<Subject | null>,
    acts: FISH_ACTS,
    faces: [],
    middle: 0.01,
    half: 0.24,
    face: { ahead: 0.09, up: 0.01, half: 0.08 },
    tank: TANK.surface,
    travels: { swim: 2, dart: 3, leap: 1 },
  },
  bird: {
    make: () => Bird.make() as Promise<unknown> as Promise<Subject | null>,
    acts: BIRD_ACTS,
    faces: BIRD_FACES,
    middle: 0.07,
    half: 0.17,
    face: { ahead: 0.06, up: 0.09, half: 0.05 },
    travels: { hop: 6, fly: 1 },
  },
};
