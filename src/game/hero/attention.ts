import type { Critter, Herd } from '../creatures/herd';
import type { Body, Usable } from '../world/level';
import { ownChance } from './bodyLife';

/**
 * What matters round him: the angry animal he must watch, the one he has just struck, and, going by, a thing worth a
 * glance (docs/hero-moves.md, "Standing: ready, hurt, and with nothing to do"). It only chooses; the head is turned by
 * heroAnimator.ts `turnHead`, on its springs, and the body made ready by bearing.ts.
 */

/** Off, he looks at what he did before 22 December 2026. */
const ON = typeof location === 'undefined' || new URLSearchParams(location.search).get('bearing') !== '0';

/** An angry animal is watched from this near (m), and until it is this far off. A boar warns at 7.5 m, a slime follows to 13. */
const WATCH = { from: 8, to: 10 };
/** Another takes his eyes from the one he is watching when it is this much nearer (m). */
const NEARER = 1.2;
/** What he has struck is looked at for this long (s) after the blow. */
const STRUCK_FOR = 1.8;
/** A glance at something as he goes by: how long, how long between two, and how long before the same thing draws another (s). */
const GLANCE = { least: 0.8, most: 1.4, gapLeast: 2.2, gapMost: 5, again: 25 };
/** Only at what is this far off (m), and this far round from the way he goes (radians): not underfoot, and not behind. */
const PASSING = { near: 1.4, far: 6, least: 0.2, most: 1.1 };

/** The minds of the creatures that fight say how they feel; the rest have no `mood` or never this one. */
type Moody = Critter & { mood?: string; act?: string };
type Herds = ReadonlyArray<{ herd: Herd }>;

export class Attention {
  /** The angry animal he watches, or null. */
  threat: Critter | null = null;
  /** Where there is something to glance at, going by; null for nothing. */
  passing: { x: number; y: number; z: number } | null = null;
  private struckOne: Critter | null = null;
  private struckLeft = 0;
  private left = 0;
  private gap = 1.5;
  private at = { x: 0, y: 0, z: 0 };
  private passingOne: Critter | null = null;
  /** The last few things glanced at, and when. */
  private seen: Array<{ what: object | null; at: number }> = Array.from({ length: 8 }, () => ({ what: null, at: -99 }));
  private seenNext = 0;
  private clock = 0;
  private chance = ownChance(20261223);

  /** A blow of his has landed on this one. */
  struck(one: Critter): void {
    this.struckOne = one;
    this.struckLeft = STRUCK_FOR;
  }

  /** The animal he must have his eyes on: the angry one, or the one he has just struck. */
  get eyesOn(): Critter | null {
    return this.threat ?? (this.struckLeft > 0 ? this.struckOne : null);
  }

  update(dt: number, hero: Readonly<Body>, facing: { x: number; y: number }, herds: Herds, usables: readonly Usable[]): void {
    if (!ON) return;
    this.clock += dt;
    this.struckLeft = Math.max(0, this.struckLeft - dt);
    if (this.struckOne && (this.struckLeft <= 0 || !this.struckOne.object.visible)) this.struckOne = null;

    let nearest: Critter | null = null;
    let far = Infinity;
    for (const { herd } of herds)
      for (const one of herd.list as Moody[]) {
        if (one.mood !== 'angry' || one.act === 'sleep' || !one.object.visible) continue;
        const d = Math.hypot(one.body.x - hero.x, one.body.z - hero.z) - (one === this.threat ? NEARER : 0);
        if (d < far && d < (one === this.threat ? WATCH.to - NEARER : WATCH.from)) [nearest, far] = [one, d];
      }
    this.threat = nearest;
    this.glance(dt, hero, facing, herds, usables);
  }

  private glance(dt: number, hero: Readonly<Body>, facing: { x: number; y: number }, herds: Herds, usables: readonly Usable[]): void {
    const going = Math.hypot(hero.vx, hero.vz);
    if (going < 0.4 || this.eyesOn) {
      this.passing = null;
      return;
    }
    if (this.passing) {
      this.left -= dt;
      if (this.passingOne) this.at.x = this.passingOne.body.x, this.at.z = this.passingOne.body.z;
      if (this.left <= 0 || this.round(this.at.x, this.at.z, hero, facing) > PASSING.most + 0.15) {
        this.passing = null;
        this.gap = GLANCE.gapLeast + this.chance() * (GLANCE.gapMost - GLANCE.gapLeast);
      }
      return;
    }
    this.gap -= dt;
    if (this.gap > 0) return;
    this.gap = 0.3; // (looked for now and then, not every frame)
    let best: object | null = null;
    let score = Infinity;
    const weigh = (what: object, x: number, z: number): boolean => {
      const d = Math.hypot(x - hero.x, z - hero.z);
      if (d < PASSING.near || d > PASSING.far || d >= score || this.lately(what)) return false;
      const round = this.round(x, z, hero, facing);
      if (round < PASSING.least || round > PASSING.most) return false;
      best = what;
      score = d;
      return true;
    };
    this.passingOne = null;
    for (const u of usables)
      if (!u.taken && weigh(u, u.x, u.z)) this.at.x = u.x, this.at.y = hero.y + u.height, this.at.z = u.z;
    for (const { herd } of herds)
      for (const one of herd.list)
        if (one.object.visible && weigh(one, one.body.x, one.body.z)) {
          this.passingOne = one;
          this.at.x = one.body.x, this.at.y = one.object.position.y + one.air + one.body.height * 0.6, this.at.z = one.body.z;
        }
    if (!best) return;
    this.passing = this.at;
    this.left = GLANCE.least + this.chance() * (GLANCE.most - GLANCE.least);
    const slot = this.seen[this.seenNext];
    slot.what = best;
    slot.at = this.clock;
    this.seenNext = (this.seenNext + 1) % this.seen.length;
  }

  /** How far round from the way he faces a place is, in radians. */
  private round(x: number, z: number, hero: Readonly<Body>, facing: { x: number; y: number }): number {
    const [dx, dz] = [x - hero.x, z - hero.z];
    return Math.abs(Math.atan2(dx * facing.y - dz * facing.x, dx * facing.x + dz * facing.y));
  }

  private lately(what: object): boolean {
    for (const s of this.seen) if (s.what === what && this.clock - s.at < GLANCE.again) return true;
    return false;
  }
}
