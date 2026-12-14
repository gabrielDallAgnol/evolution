import { loading } from './assets';

/**
 * What a check needs to come out the same every time it is run: the same luck, and nothing still
 * on its way. (Frame times are the third thing: a check steps the game itself, from the very first
 * frame. See `manual` in game.ts.)
 */

/** From here on chance is a fixed row of numbers. Called again with the same number, it starts over. */
export function fixChance(seed: number): void {
  let s = seed >>> 0;
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number for a name, so that each part of a check has luck of its own, whatever came before it. */
export const seedOf = (name: string): number => [...name].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

/** Resolves when no model has been loading for a moment. */
export async function allLoaded(): Promise<void> {
  for (let quiet = 0; quiet < 8; ) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    quiet = loading.count === 0 ? quiet + 1 : 0;
  }
}
