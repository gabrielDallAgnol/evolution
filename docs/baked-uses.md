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
2. Add one line to `BAKED_USES` in `src/game/bakedMoves.ts`: the action, the move's clip, the prop's name (the
   thing's label in the game), and how he faces it (`square` for a long thing across his front, `face` otherwise).
3. Give the thing its own touch check in `onContact` (the log has `palmsOffEnds`).
4. Run **`npm run check:uses`**. It tries every baked use the way a player does: walked or run up from random places,
   the thing turned any way, E pressed on the way, frames of 16 to 50 ms. Every try must be taken.
5. Then try it yourself in play, and read `scratch/browser-errors.log` for `use missed`.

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
- Only the log lift goes through this so far. Berries, the axe, sitting, the slime and the rabbit are still tried by
  key where he stands; each needs its line in `BAKED_USES`, its touch check and its thing in the trials.
- `aside` (a thing to his side) is read from the bake but no use has one yet: its sign is not tried.
- The shuffle slides his feet; a small step made in the pose lab would be better.
