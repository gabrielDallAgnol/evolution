# Checking how a creature moves

```bash
npm run check:creatures
```

About a second, no browser. `npm run check:creatures -- horned_rabbit` tries one. It fails (exit 1) when something is wrong. **Run it after any change to a creature's movement or skeleton, and before saying a new creature is done.**

It plays every creature through every act on open ground with the game's own code (`src/game/labs/creatureCheck.ts`), strings its hops and runs together, makes it turn about and swerve, strikes it, and measures:

| Column | What it is | At most |
|---|---|---|
| `gravity` | How far its fall is from 9.8 m/s² | 1.5 |
| `air` | Speed over the ground gained or lost in the air, where there is nothing to push on | 0.1 m/s |
| `start` | Its hardest start or stop. A body that is at full speed at once looks dragged | 45 m/s² |
| `slide` | Furthest a foot slides while it holds the ground | 1.5 cm |
| `ground` | Furthest a foot that is down is from the ground, or any foot is under it | 1.5 cm |
| `pop` | Furthest its trunk goes up or down in one frame at 60 a second, with the ground under it | 4 cm |
| `rate` | Difference in distance gone at 30, 60 and 144 frames a second | 8 % |
| `aside` | Swimming or flying: furthest it goes from the way it faces | 15° |
| `unpushed` | In water or air: speed or height gained while the tail or the wings do nothing | 1 W/kg |
| `strays` | In water: furthest a bone is above the surface or under the bed, when it is not leaping | 1 cm |

`pop` was added on 22 December 2026 for the boar, whose hooves passed everything while its trunk fell and snapped back 9 to 18 cm at every step ([boar-model.md](boar-model.md#the-trunk-that-snapped-up-at-every-step-22-december-2026)). It looks at the first bone (the hips), or at the whole of a creature with no bones; a leap or a flight is not counted. The limit was set on the boar, now 2.4 at most, and the rabbit, 1.9. It does not see a head that dives on a still trunk: run `animals-struck.js` for that.

The last three are for the fish and the bird, and were set on those two alone.

`!` is wrong. `~` is past the limit and allowed, with the reason printed. The limits were set on two creatures: if a new one fails, look at it in the creature lab before deciding whether the creature or the limit is wrong.

**It does not see** how a pose looks, whether the skin pinches, whether feet or body pass through each other, or anything in the woods. Use the creature lab for those: http://localhost:5173/?creature=horned_rabbit.

## What a blow does to it

The check strikes each creature but does not say how the blow looks. Three runs do, all at 60 frames a second:

```bash
npm run play -- "?fair&blind" run=scripts/runs/animals-struck.js size=160x100
npm run play -- "?fair&blind" run=scripts/runs/boar-meets.js size=160x100
npm run play -- "?fair&blind" run=scripts/runs/slime-lunge.js size=160x100
```

- `animals-struck.js`: each alone. How much of the flinch is in the two updates the game gives a struck animal before the hit freeze (`held`: the picture everything stops on), and then the slime's height and flight, the rabbit's ear and the boar's snout frame by frame.
- `boar-meets.js`: the boar's charge and tusks on a man who stands, and a charge he steps out of.
- `slime-lunge.js`: a lunge that lands on him.

Run them after any change to `struck`, to `hurt`, or to what an animal does as its blow lands. The numbers they gave are in the page of each animal.

## Adding a creature

1. List it in `CREATURES` in `src/game/creatures/creatures.ts`. The lab and this check both read that list.
2. Give it `contacts()`: where its feet really are, read back from its **bones**, and which are holding the ground. Not where the code sent them: that is the mistake below.
3. If it swims or flies, give it `pushes()` (the end of its tail or wing, as drawn) and `falling()` (nothing holds it up). In water, set `tank` as well; the lab then shows it in one.
4. If it is meant to break a limit, say so in `allowed`, with how far and why.

## What it was made for

The rabbit's first run looked right in every still and was wrong in motion: it moved only while in the air. The owner saw it; the pictures did not show it. Every run of the check first tries itself on a block that moves that way, and on one towed sideways through water, and says so if either passes.

On its first use it found, on a rabbit already called finished:

- paws creeping 3 to 5 cm as it came to a stop. The legs' positions in the air were still being eased away after they had landed;
- front paws 3 cm off the ground when startled or stretching: the body was held higher than they could reach;
- feet skating 17 cm when it turned on the spot. It hops round now;
- the slime hanging above the ground for a moment after landing.

The rabbit's own measure had said 1 mm of slip. It compared the paws with where they were sent, and they were being sent to the wrong place.

## The hero

He only exists inside the whole game, so he has a page and not a command: http://localhost:5173/?moves. The results are also in `__MOVES__`. He is driven by the game's keys, and his feet are measured on the skin of the soles, under each heel and ball, while they are within 1.2 cm of the ground (`src/game/hero/heroMoves.ts`).

First measured 14 December 2026. **None of this is fixed yet.**

| Move | Worst slide of a planted foot | When | The ordinary step |
|---|---|---|---|
| Walking | 23 cm | the first 0.1 s | 2.5 cm, good |
| Running | 56 cm | the first 0.3 s | 2.7 cm, good |
| From a run to a walk | 29 cm | while slowing | 2.7 cm |
| Running, about turn | 48 cm | as he turns | 2.7 cm |
| Turning on the spot | 47 cm | all through | he spins as a statue does |
| Punching | 42 cm | after the blow, as his feet come back together | |

His speed is sound: starts and stops are 15 to 34 m/s², and frame rate changes the distance by 1.4 % at most. Two moves begin at full speed at once: the roll (6.4 m/s in one frame, 384 m/s²) and the step into a punch (108). That is what makes them answer at once, so it is a choice to weigh and not plainly a fault.

The cause is one thing: his steps are fitted to his speed, which holds while the speed does. When it changes, or one clip gives way to another, nothing keeps a foot that is down where it is. The rabbit has that (`tread` in `rabbit.ts`).

### Foot locking, ground clamp, and turning steps (20 December 2026)

Added in `src/game/hero/heroAnimator.ts` (`placeFeet` and `playClips`):
- **World-space foot locking**: when a foot is within 4 cm of its standing ankle height (`footRestY`, measured in bind pose) while moving or turning, its world XZ position is pinned via two-bone leg IK (`Limb.reach`, up to 26 cm reach, eased smoothly on lift).
- **Ground-sink clamp**: in locomotion, each foot target is clamped to at least `baseY + offset + footRestY - 0.004`, stopping running soles from sinking below the floor.
- **Turning on the spot**: `playClips` tracks `turnRate` and blends a light walk pace (`turnPace`) when rotating in place, so the hero steps around instead of spinning rigidly on both soles.

Measured with `npm run play -- check=moves` on `hero_base` (before -> after):

| Move | Peak slide (cm) | Usual slide (cm) | Under ground (cm) |
|---|---|---|---|
| Walking | 31.4 -> 23.2 | 3.5 -> 1.1 | 0.9 -> 1.8 |
| Running | 45.9 -> 33.2 | 2.2 -> 1.2 | 3.6 -> 1.3 |
| Walk, run, walk | 32.3 -> 28.4 | 2.9 -> 1.3 | 1.4 -> 1.9 |
| Running, about turn | 51.8 -> 33.2 | 2.3 -> 1.3 | 3.0 -> 3.4 |
| Walking in a circle | 21.0 -> 35.3 | 10.6 -> 4.0 | 2.4 -> 1.5 |
| Running in a circle | 32.5 -> 36.7 | 8.0 -> 2.8 | 3.0 -> 1.0 |
| Turning on the spot | 50.2 -> 30.4 | 44.8 -> 8.5 | 0.9 -> 1.2 |

