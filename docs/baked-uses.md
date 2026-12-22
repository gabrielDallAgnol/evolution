# Baked uses: the one rule for starting any animation with a thing

Written 16 December 2026, after making the log lift work in play took most of two long sessions. Read it before
putting any new move with a thing (a log, a berry, the axe, a slime) into play.

## The rule

**Put him where and how the move was made, then let the move play as made.**

A move baked in the pose lab is made with the thing at one place in front of his feet. Everything that went wrong
with the log came from the game starting the move with him somewhere else: a few centimetres or a few degrees off is
a hand that misses. So for every baked use:

1. **Walk to the spot.** The spot is read from the bake itself (`useSpot` in `bakedMoves.ts`): where the thing is,
   ahead of his feet and to his side, at the moment of contact. He walks all the way there, giving up only when he
   makes no headway for 1.5 s, never on a clock.
2. **Square up exactly.** Over the first 0.35 s of the move he is eased from wherever he is onto the spot and turned
   as the move has him, ending exactly there (`t.baked` in `game.ts`).
3. **Play the move as made.** Nothing in the game moves his arms or the thing while it plays (`HeroAnimator.asBaked`).
4. **Judge the touch at the moment of contact.** The move is held there (`HeroAnimator.stopAt`) until the game has
   looked at the hands. Touching: the thing is taken. A little off: he puts it right first (slides it with a hand on
   it, or shuffles). Too far off: he leaves it, and the miss is written to `scratch/browser-errors.log`.

## Adding a new baked use

1. Make and bake the move in the pose lab (docs/making-hero-moves.md), with the thing as a prop.
2. Add one line to `BAKED_USES` in `src/game/hero/bakedMoves.ts`: the action, the move's clip, the prop's name (the
   thing's label in the game; every whole log is `log`, whatever its label: `propOf` in game.ts), and how he faces it (`square` for a long thing across his front, `face` otherwise).
3. Give the thing its touch check in `onContact`. The simple one that fits any thing is `offWhereMade`: is the thing
   where the move has it, from his feet, at the moment of touch (within 5 cm)? He is on his spot, so his hands are on
   it as they were made. (Do not measure the palm from the hand's bones and compare it with the lab's palm: the lab's
   palm is a point on the skin, and turned up under the slime the two are 7 cm apart with the hands just so.)
4. Run **`npm run check:uses`**. It tries every baked use the way a player does: walked or run up from random places,
   the thing turned any way, E pressed on the way, frames of 16 to 50 ms. Every try must be taken.
5. Then try it yourself in play, and read `scratch/browser-errors.log` for `use missed`.

## The uses that follow it

| Use | Thing | Faces it | Touch check | Put down |
|---|---|---|---|---|
| Lift a log | the log (`?trials`, and the woods) | square, either side | both palms within 4 cm of its end faces (`palmsOffEnds`) | E: `put_down` |
| Pick up a slime | a young slime only (scale 0.6, by the house): the move was made for one 33 cm across | facing it | its middle within 5 cm of where the move has it (`offWhereMade`) | E: `put_slime` where he stands; it is glad after |

**The slime**, 16 December 2026. A slime keeps its distance from him (1.35 m), so press E from a little further off;
once E is pressed it keeps still and watches him come (`Herd.hold`, `waiting`), and in his arms the game places it
where the move has it (`carried`), his upper body keeping the pose the pick-up ends in (`lift_slime:held`). The move
was made shorter and smoother on the way up (5.2 s to 3.6 s: one bounce in his hands, not two); a curve through the
half-way key on the way down took his right hip to 81%, over the cap, so that key is still a stop.

Two faults found on the way, both in the pose lab's bookkeeping, not the body:
- **A thing changed hands half way between two keys** (`poseAt`'s props): the slime was still on the ground by the
  bake while his hands were already 20 cm up, and the game took that as the moment of touch. A thing taken now goes
  with the hand from the key where the hand closes on it, and one set down stays with it to the key where it lets go.
- **The game played the log's lift for the slime**: a baked use now plays its own clip (`BAKED_USES` `clip`).

## The checks

| Check | Run | Says |
|---|---|---|
| Every baked use, as a player | `npm run check:uses` (`&seed=7`, `&tries=40`) | How many walk-ups were taken, and the game's own words for each that was not |
| The log in detail | `npm run play -- "?trials" run=scripts/runs/log-sweep.js` (`&sweep=round`, `nudged`, `quick`, `&frame=0.05`) | Turns, sides, the log moved as he arrives, him arriving turned; how far the palms were, what he slid or shuffled |
| Stops in a move | `node scripts/motion/stops.mjs [move.json]` | Where a baked move comes nearly to a standstill, which reads as robotic |
| Misses in real play | `scratch/browser-errors.log`, kind `use missed` | How far the palm was, how far he was from his spot and off square, and from how far the move began |

## What is not proven yet

- `npm run check:uses` was built after the last failure the owner saw, and does not reproduce it: with the two fixes
  that ended it switched off, the check still passed. It plays like a player as far as can be told from a script; the
  owner's browser is the final judge, and every miss there now reaches the error log with its numbers.
- The log and the slime go through this so far. Berries, the axe, sitting and the rabbit are still tried by key where
  he stands; each needs its line in `BAKED_USES`, its touch check, and its thing in `useThings` (game.ts) for the check.
- While carried, the slime does not breathe or blink (its own update is off): it is placed, not alive.
- `aside` (a thing to his side) is read from the bake but no use has one yet: its sign is not tried.
- The shuffle slides his feet; a small step made in the pose lab would be better.

## A log not where the lift was made, and the slime at his hips (20 December 2026)

The owner could not pick logs up on the phone and saw the slime carried at his hips under hands held at his chest.

- **The log.** The phone's error report had every try missed with him exactly on his spot and square (0 cm, 0°), the
  palms 11.9 cm off and 8 cm under the log's ends. Logs lie where they fall (`restHeight`), and one on a bump or a
  slope is higher than the one the lift was made with; nothing moved a baked move's hands. Raised 8 cm, the trial log
  was never taken (`scripts/runs/log-height.js`, `&dy=`). Now the lift's hands are moved by how far the log is from
  where the move had it at the touch (`ReachSpec.shift`, up to 16 cm), eased in as they come down and out after he has
  it. Raised 8 and 12 cm it is taken; `?noshift` turns it off to compare. Every try that went to the log in
  `check:uses` took it (19/19, 22/22); with `?noshift`, one seed took 13 of 21.
- **The check is unsteady.** The same command gives different counts from run to run (8/21 once, 22/22 the next); a
  failed put-down leaves the log carried and every later try fails behind it. Trust a run that took everything; run a
  poor one again before believing it.
- **The slime.** The lab's pick-up ends with the wrists 128 cm up and its record of the slime at 92 cm, and its hands
  stop 45 cm up as he crouches, about 20 cm over a slime on the ground (the crouch is too shallow on hero_base). The
  lab's checks do not compare a held thing with the hands, so it passed. Rebaking changed nothing. Now a carried slime
  sits between his palms wherever they are; his wrists are drawn to its sides as he comes down (`ReachSpec.baked`);
  and as he takes it, it hops up into his hands in 0.3 s (`SLIME_HOP`), a young slime that wants to be held.
  `npm run play -- run=scripts/runs/slime-carry.js` takes it from four sides with a picture of each carry.
- **Still to do:** remake the slime pick-up with a deeper crouch (its hands should reach the ground), and give the
  bake a check that a held thing is between the hands.


## Every log, both hands on its ends, and things that could not be lifted at all (22 December 2026)

- **Refused in about a third of tries** (15 of 21, 18 of 22): the palms 5.2 to 6.4 cm from the ends, limit 4. Most of it
  was the arm falling short in `ik.ts` (fixed the same day by another change); after that every try was taken, the
  palms at 2.8 to 3.8 cm, which is on the edge: a log 62 cm long, 5 shorter than the test one, was refused at 5.2 every
  time. Now each hand is moved by its own amount onto its own end (`hero/logHands.ts`, in the lift and in the set-down),
  not both by the log's middle.
- **And two causes under that**, which `log-sweep.js` showed once it ran all its cases (66 of 97 taken, 31 left):
  (1) a hand given back its turn after the arm was bent came back up to 4 degrees off, by which way he faced (the arm's bones
  are scaled unevenly), and the palm with it, 0.8 cm: 4.2 against a limit of 4. Each palm is now sent to its *place*,
  worked out as he is posed and gone over three times (`ReachSpec.palmTo`). (2) While he put it right (`beginSettle`) the
  hands were let go back to where the move has them, and he was judged from there: a log put right once was further off
  than before (5.5 cm), and left. Now **97 of 97** (the other 11 presses were nearer the notice), the palms 3.6 cm at most by a measure
  that has skin on the end at 3.4, and not one needed putting right, moved up to 12 cm or him turned 20 degrees.
  `use-check.js` with the animals held still: every log taken (20 of 20, 23 of 23, and 22 of 22).
- **Pine, birch and dry logs did not use the baked lift.** The table knew a log by the label "log"; the woods' are "pine
  log" and so on. They were lifted by the old computed squat. Known by what they are now (`isLog`).
- **The door, the ladder and the branches could never be taken up.** With no baked use of their own they were given the
  log's lift all the same, judged by a log's ends, and refused for ever: the house could not be finished. A thing plays
  a baked move only when the move was made for it.
- **A thing with no shape held him in the lift for ever** (an empty group, in the animation check): `beginSettle` waited for a
  distance that was not a number. It is refused.
- `npm run play -- "?trials&blind" run=scripts/runs/log-hands.js`: the gap between the skin of each hand and its end
  face, for the test log and one of each tree, taken, standing, walking and set down: from 2.2 cm in the wood to 0.8 off it.
- `scripts/runs/use-check.js` takes `&still` (the animals hold still, so that a boar's charge is not counted as a refusal) and
  `&species=pine|birch|dead`. `log-sweep.js` holds them still always: struck as he put the log down, he kept it, and
  101 of its 108 cases were then passed over as "elsewhere" with nothing said.
