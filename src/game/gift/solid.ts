import type { Blocker, Level } from '../world/level';
import type { Sizeable } from './sizeable';

/**
 * He steps over what is lower than this, in metres, and is stopped by what is higher: a log as it lies (22 cm)
 * is stepped over as it always was, and a log made big (49 cm) is in his way. A guess, about half way up his shin.
 */
export const STEP_OVER = 0.3;

export interface Solid {
  /** Each frame: where the thing is, which way it lies, and whether it is there to be walked into (not in his arms, not hidden). */
  update(x: number, z: number, y: number, yaw: number, here: boolean): void;
  /** Take its solid part out of the level. */
  remove(): void;
  /** What it puts in the level's blockers now: none while it is low enough to step over. */
  readonly parts: readonly Blocker[];
}

/**
 * The solid part of a thing that changes size, in the level's blockers (`level.blockers`, which stop the hero and
 * every creature): there while the thing stands higher than `STEP_OVER`, as wide as the thing is now, and gone
 * when it is small again. So a log made big blocks the way and a small one does not.
 *
 * A round thing is one round blocker of its `radius`. A thing that `lies` (a log) is a row of round blockers along
 * it, each as wide as the log is across, so that a body slides round its end and along its side as it does round
 * a trunk. A thing grown where he stands eases him out of it (`moveBody`, level.ts, does that for anything round).
 */
export function solidFor(level: Level, thing: Sizeable, lies = false): Solid {
  const parts: Blocker[] = [];
  let inLevel = false;
  const take = () => {
    if (!inLevel) return;
    for (const b of parts) {
      const i = level.blockers.indexOf(b);
      if (i >= 0) level.blockers.splice(i, 1);
    }
    inLevel = false;
  };
  return {
    parts,
    update(x, z, y, yaw, here) {
      const height = thing.height;
      if (!here || height < STEP_OVER || !Number.isFinite(x + z + y + yaw + height + thing.radius)) {
        take();
        parts.length = 0;
        return;
      }
      // Across, a thing that lies is as wide as it is high; its ends are `radius` from its middle.
      const half = lies ? Math.min(thing.radius, height / 2) : thing.radius;
      const reach = lies ? thing.radius - half : 0;
      const count = reach > 0.01 ? Math.ceil((2 * reach) / half) + 1 : 1;
      if (parts.length !== count) {
        take();
        parts.length = 0;
        for (let i = 0; i < count; i++) parts.push({ x0: 0, x1: 0, z0: 0, z1: 0, y0: 0, y1: 0, round: half });
      }
      // (Its own x, turned by `yaw` about the upright: the way `rotation.y` turns it.)
      const [ax, az] = [Math.cos(yaw), -Math.sin(yaw)];
      parts.forEach((b, i) => {
        const along = count === 1 ? 0 : -reach + (2 * reach * i) / (count - 1);
        const [cx, cz] = [x + ax * along, z + az * along];
        Object.assign(b, { x0: cx - half, x1: cx + half, z0: cz - half, z1: cz + half, y0: y, y1: y + height, round: half });
      });
      if (!inLevel) {
        level.blockers.push(...parts);
        inLevel = true;
      }
    },
    remove() {
      take();
      parts.length = 0;
    },
  };
}
