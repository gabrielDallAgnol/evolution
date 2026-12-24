# The hero's gift: size

Decided by the owner on 23 December 2026, after [game-plan.md](game-plan.md) and newer than it: **the hero's one
gift is size.** He can make a thing bigger or smaller. It is what makes him special in that world. It grows by
training: he starts with one small thing, and at the end he can do the whole house.

This page says what was agreed, what is built, what the numbers are and where they came from, and what is not
done. Step 1 (24 December 2026) built the rules and a lab. Step 2 (the same day) put the gift in play: an aim,
two keys, a mark, a sound, training that shows, and an overreach that staggers him. It is below, under
[The gift in play](#the-gift-in-play). Step 3 (the same day) made a sized thing behave as its size says: its
weight in his arms, its solid part in his way, a creature's pace and blow, and how far a blow sends it. It is
under [What a sized thing does](#what-a-sized-thing-does). Step 4 (the same day) added a second way to build:
the parts go small and fly together into a small model, which he carries and grows. It is under
[Built small, then grown](#built-small-then-grown). Round 2, step 1 (still 24 December 2026) mended the loose ends
of that first night: words and sounds of the gift's own, a stagger that is not a hurt, keys that keep to
themselves, training that cannot be pressed out of one pebble, parts kept while they fly, a toy grown from the
bench, his pace with a light or heavy thing, and a creature's own `resize`. It is under
[The loose ends](#the-loose-ends). Round 2, step 2 (the same day) offered parts of the land to the gift: boulders,
standing trees and fruit bushes. It is under [Parts of the land](#parts-of-the-land). Round 2, step 3 (the same
day) is the end of the journey: the whole house folded up, carried and set down elsewhere. It is under
[The house in his pocket](#the-house-in-his-pocket). Round 2, step 4 (the same day) shows the journey: a card
drawn large the first time each of its seven steps is reached, a quiet page of the seven, and the sixth step, a
room, made real. It is under [The journey, shown](#the-journey-shown), with the pictures and films made for the
owner. Round 3, step 1 (still 24 December 2026) measured what the gift costs a frame and mended it, and mended what
the second review had left: the house set down turned, with what stands in it and bare ground under it. It is under
[Round 3: the cost of the gift unused, and what the second review left](#round-3-the-cost-of-the-gift-unused-and-what-the-second-review-left).
Round 3, step 2 (the same day) put a second person in the world, the peddler by the track, who is startled by the gift: see
[Somebody sees it](#somebody-sees-it) and [people.md](people.md).
Where an older part of this page says otherwise, the newer section is right.

## What was agreed

- Three sizes only: small, normal, big. No slider.
- Three things are trained by use and kept in the browser:
  - **REACH**: how large a thing he can change. A pebble, then things for the hand, furniture, living things
    (briefly), parts of the land, a room, the house.
  - **HOLD**: how long a change stays before it snaps back. At the top, until he lets go.
  - **COUNT**: how many things are changed at once, from 1 to about 6.
- Asking for more than he has trained makes the thing snap back early and staggers him. Failing and trying
  again is part of the fun.
- Living things resist. The stronger the creature, the shorter it holds.
- Big is slow and heavy. Small is quick and fragile. Things keep their nature.
- Nobody is overpowered in a bad way.
- Nothing has to be read: marks, drawn words (the impact words), sounds.
- Building, later: build small on a table and grow it.

## Where the code is

| File | What is in it |
|---|---|
| `src/game/gift/sizing.ts` | The rules, with no game in them: sizes, classes, training, overreach, holds, the pop, saving. `Gift` is the gift as he has it now. |
| `src/game/gift/sizeable.ts` | What a thing offers to be sized (`Sizeable`), three ready-made kinds (a plain object, a level `Usable`, a creature), and `Sizeables`, which keeps every thing in step with the gift. |
| `src/game/gift/gift.ts` | The feature `gift`: the player's own `Gift`, kept under `spire.gift.v1`, and its `Sizeables`. It moves them each frame. Scripts reach it as `__GAME__.features.gift`. `heldGift()` gives it to the feature below. |
| `src/game/gift/sizeGift.ts` | The feature `sizeGift` (left out when `world.alone`): the aim, the keys, the ring, the dots, the sound, the stagger, and what of the world is offered. Scripts: `__GAME__.features.sizeGift`. |
| `src/game/gift/giftThings.ts` | The pebble and the turnip, made in code, for the lab and for the game. |
| `src/game/gift/solid.ts` | The solid part of a sized thing in `level.blockers`: there while it stands over 30 cm, gone when it is low. |
| `src/game/gift/smallBuild.ts` | The feature `smallBuild` (left out when `world.alone`): a thing of the books built small from its parts, carried, and grown. Scripts: `__GAME__.features.smallBuild`. |
| `scripts/runs/size-build.js` | The check of building small and growing. |
| `scripts/runs/size-does.js` | The check of what a sized thing does, at the three sizes. |
| `scripts/runs/size-gift.js` | The check of the gift in play. |
| `src/game/labs/sizeLab.ts` | The size lab, `?size`. |
| `scripts/runs/size-lab.js` | The lab's check. |
| `scripts/runs/size-review.js` | The review's check: saves that cannot be read, and the gift unused. |
| `scripts/runs/size-ends.js` | The check of the loose ends: words and sounds, the controls, training, parts in flight, the bench, his pace, `resize`. |
| `src/game/gift/landGift.ts` | The feature `landGift` (left out when `world.alone`): boulders, standing trees and fruit bushes offered as the class `land`. Scripts: `__GAME__.features.landGift`. |
| `scripts/runs/size-land.js` | The check of the land at the three sizes. |
| `src/game/gift/houseGift.ts` | The feature `houseGift` (left out when `world.alone`): the house offered as the class `house`, folded up, carried at his shoulder and set down. Scripts: `__GAME__.features.houseGift`. |
| `scripts/runs/size-house.js` | The check of the house folded, carried 25 m and set down. |
| `src/game/gift/journey.ts` | The feature `journey`: the seven steps, the card drawn once for each, the page (V), all drawn in code. Scripts: `__GAME__.features.journey`. |
| `src/game/gift/roomGift.ts` | The feature `roomGift` (left out when `world.alone`): grown furniture that stands together offered as the class `room`, folded into a bundle at his left shoulder and set down. Scripts: `__GAME__.features.roomGift`. |
| `scripts/runs/size-journey.js` | The whole journey by script, from untrained to the house released in a new place with the room set down in it. |
| `scripts/runs/film.js` (`gift_pebble`, `gift_slime`, `gift_stool`, `gift_house`) | Four scenes of the gift for `npm run film`. |
| `src/game/gift/pocketGlow.ts` | The ring of light round a thing carried folded up at his shoulder (round 3). |
| `scripts/runs/size-cost.js` | What each feature of the gift costs the processor a frame, in six states (`?cost`). |
| `scripts/runs/size-round3.js` | The check of round 3: COUNT and the house, walls kept through a shudder, a room never lost, a tree felled in a pop, the house turned. |

Step 1 touched neither `game.ts` nor `features.ts`. Step 2 added two fields to `World` (`facing`, `herds`) and
the two lines in `game.ts` that fill them. Step 3 left `World` alone and changed three lines of `game.ts`
(`isLog`, `propOf`, `nearestUsable`: see [A thing in his arms](#a-thing-in-his-arms)), added two fields to
`Usable` in `level.ts`, and one field, `sized`, to each of `slime.ts`, `boar.ts` and `rabbit.ts`.

## The rules, and their numbers

Every number here was chosen on 24 December 2026 and none has been played with a hero. They are guesses to start
from. The ones that set how long the journey is are marked **guess**.

### Sizes

| Size | Times its length | Times its mass (the cube) |
|---|---|---|
| small | 0.4 | 0.064 (a sixteenth) |
| normal | 1 | 1 |
| big | 2.2 | 10.6 |

Why 2.2: a log (0.66 m) becomes a beam of 1.45 m. A stool (0.43 m) becomes a table. A slime is waist high. A boar
(0.85 m at the back) stands 1.87 m, just over the hero's head, which is a monster he can still see over. A log of
8 kg weighs 85 kg, which nobody carries.

Why 0.4: a log is a stick of 26 cm and half a kilogram. A boar is the size of a rabbit. A stool is 17 cm high and
stands on a table, to be built there and grown. Small to normal is 2.5 times and normal to big is 2.2 times, so the
two pops look alike.

### Classes, for REACH

`pebble < hand < furniture < creature < land < room < house`, ranks 0 to 6. REACH is a number from 0 to 6. Its
whole part is the largest class he changes with no trouble.

### Asking past what he has trained

| The thing is | What happens | He staggers |
|---|---|---|
| within his reach | It changes and holds its time. | no |
| one class past | **Overreach.** It changes, holds a seventh of the time (0.9 s at least, 4 s at most), and snaps back. | 0.5 s |
| two or more past | **Refused.** It goes a fifth of the way (×1.2 for big) and snaps back at once. | 0.9 s |
| one more thing than his COUNT | It changes. The oldest thing he held goes back to make room. | 0.4 s |

### Holding

- A change holds `6 × 1.45^HOLD` seconds: 6 s untrained, then 8.7, 12.6, 18.3, and four minutes just under the
  top. At HOLD 10 it holds until he lets go. **guess**
- A living thing holds half of that, divided by 1 + its strength. Strength: 1 a slime, 4 a boar (1.5 was meant
  for a rabbit). At HOLD 3 a log holds 18.3 s, a slime 4.6 s, a boar 1.8 s. **guess**
- A living thing never holds for ever. At the top of HOLD a slime holds 60 s and a boar 24 s.
- The land holds a third as long as a loose thing (`HOLD_SHARE`, round 2 step 2): 2 s untrained, 12.8 s at HOLD 5,
  39 s at HOLD 8, and until he lets go at the top. **guess**
- No change is shorter than 0.9 s, so the pop is always seen.
- In its last 0.6 s a held thing trembles, more as the end comes. That is the mark that it is going.

### Training

| What | Trained by | To the next level |
|---|---|---|
| REACH | A change at his edge counts 1. One class under counts a quarter. Further under counts nothing. An overreach counts 1.5: failing teaches. A refusal counts a tenth. | 6 uses, then 150, 240, 384, 614, 983 **guess** (until round 2: 6, 10, 15, 25, 39, 63) |
| HOLD | Holding. A change counts the share of its time it was held: 1 when it ran out by itself. A quarter of that past his reach. | 4 whole holds, then 5.4, 7.3 and so on (×1.35) **guess** |
| COUNT | A change made **while another thing is held**, at his limit, counts 1. One too many counts 1.5. (Until round 2: any change at his limit, so COUNT grew with one thing alone.) | 8, then 12, 18, 27, 40 **guess** |

One use never gives more than one level.

**A thing teaches again only when the hold it would have had is over** (round 2; `Gift.teaches`, `REST_MOST`).
Bigger, smaller, bigger on one pebble is one use, not three. The wait is the hold a thing of its kind has within
his reach, 30 s at most, counted from the press, whether it was held to the end or let go. Another thing teaches at
once. This goes for REACH and COUNT; HOLD always went by time held. How long the journey is now is under
[The loose ends](#the-loose-ends).

### The pop

0.35 s out, 0.24 s back. It passes its size by 18% a little over half way and has settled, with no speed left, by
the end. Scales are joined by ratio, so growing and shrinking overshoot alike: a thing going big touches 2.53
before it rests at 2.2.

### Big is slow, small is quick

- Mass goes by the cube of the scale.
- A thing's own time runs at `1 / sqrt(scale)`: 0.67 big, 1.58 small. A body 2.2 times as long takes 1.5 times
  as long over each step, as a pendulum does. A creature with `sized` (slime, boar, rabbit) keeps this time itself
  and is given the plain `dt`; only a creature without it would be given `dt × pace` (see
  [One field in each creature](#one-field-in-each-creature)).
- What a thing can bear goes by the square (`tough`): 4.8 big, 0.16 small. Nothing uses it yet.

### Saving

`localStorage`, key `spire.gift.v1`: `{ reach, hold, count }`. What is read is checked: a value that is not a
number becomes the start, and one out of range is brought into it. The lab keeps its own under
`spire.gift.lab.v1` and never touches the player's.

## Creatures: where the size goes

A creature sets its own place, turn and squash every frame, so a size given from outside could be written over.
What was found, by reading `slime.ts`, `boar.ts` and `walker.ts` and then measuring:

- Neither ever writes the scale of its `object`. That one multiplier is safe.
- Both keep a number of their own, `scale`, and read it every frame.
  - The **slime** draws by it (its squash is `scale` times the act's) and hops by it (a hop's length and height
    are multiples of it). Writing that one number does everything.
  - The **boar** was drawn at it once, when made, but `walker.ts` plants every hoof by it each frame. So the gift
    writes it, and draws by the scale of `object`.

`sizeableCritter(..., { own })` says which: `all` (slime), `steps` (boar), `none` (the object only).

**What was tried first and did not work:** the boar sized by its object alone. It stood right, and its hooves slid
**71 cm a second big and 78 cm small** as it walked, because each hoof was planted for a body of normal size.
`?size&own=none` shows it again. With `steps` the slide is 0.00 big, 0.25 small and 0.03 normal.

One thing nobody wrote: a boar made big where it stands has its hooves too close under it, and steps them out one
at a time over some two seconds. It looks like an animal finding its feet. It is `walker.ts` doing what it always
does.

Since round 2 each of the three does this itself, by `resize(k)` (herd.ts `Critter`), and nothing writes a
creature's field from outside: see [The loose ends](#the-loose-ends).

## The size lab

http://localhost:5173/?size

On a bare floor in the game's light, with a post of the hero's height (1.75 m): a pebble and a turnip made in
code, the game's oak log (as a level `Usable`), the stool of the first book (made from `PLANS.stool`, not by
`createBuilds`, which would write to the player's saved house), a real slime and a real boar.

- Buttons: small, normal, big and a close view for each thing, and `all`. Acts for the creatures (walk, trot, hop).
  What he has trained, up and down. Time: stop, one frame, slow. Views: `all`, `low`, `top`, `end`.
- Marks: a ring under a changed thing that empties as its hold runs out, red when it was asked past his reach.
  The tremble. The post shakes while he would stagger.
- The readout: what he has trained, the last answer, and for each thing its class, size, scale, mass, solid part
  and the hold it has left.

From a script, `__SIZE__`:

```js
const S = __SIZE__;
S.manual = true;                 // time goes only by step
S.train({ reach: 2, hold: 3, count: 2 });
S.grow('stool');                 // { kind: 'done', holds: 18.3, stagger: 0, dropped: [] }
S.shrink('boar');                // { kind: 'overreach', ... }
S.step(1);                       // a second on; returns the state
S.state().things.stool;          // size, scale, phase, left, mass, radius, height, pace
S.contacts('boar');              // where its hooves are as drawn, and which are down
S.view('low'); S.draw(); await shot('mine');
S.reset();                       // everything normal at once
```

## The check

```bash
npm run play -- "?size&blind" run=scripts/runs/size-lab.js size=960x540
```

About five seconds with no graphics chip. `&pics=0` leaves the two pictures out. It ends with `notANumber`, which
must be `none`. What it printed on 24 December 2026:

| Thing | Big: mass, solid part, height | Small: mass, solid part, height | Holds (HOLD 0) |
|---|---|---|---|
| pebble (0.25 kg) | 2.66 kg, 0.11 m, 0.12 m | 0.016 kg, 0.02 m, 0.02 m | 6 s |
| turnip (0.2 kg) | 2.13 kg, 0.10 m, 0.46 m | 0.013 kg, 0.02 m, 0.08 m | 6 s |
| log (8 kg) | 85 kg, 0.73 m, 0.49 m | 0.51 kg, 0.13 m, 0.09 m | 6 s |
| stool (9 kg) | 96 kg, 0.75 m, 0.95 m | 0.58 kg, 0.14 m, 0.17 m | 6 s |
| slime (30 kg) | 319 kg, body 0.59 m, 0.92 m | 1.9 kg, body 0.11 m, 0.17 m | 1.5 s |
| boar (90 kg) | 958 kg, body 0.79 m, 1.87 m | 5.8 kg, body 0.14 m, 0.34 m | 0.9 s |

For every thing: scale reached 2.2 and 0.4 exactly, overshoot 1.177, first at its size after 0.117 s, pop 0.35 s,
held for what it was told to within a frame (6.017 s for 6), back in 0.25 s, normal again at exactly 1.

Creatures, after 360 frames of their own updates and then three seconds of getting about:

| | Scale kept | Body radius | Drawn height | Foot slide while down | Went in 3 s |
|---|---|---|---|---|---|
| slime normal / small / big | 1 / 0.4 / 2.2 | 0.27 / 0.108 / 0.594 m | 0.40 / 0.17 / 0.88 m | 0 | 1.86 / 1.24 / 2.73 m |
| boar normal / small / big | 1 / 0.4 / 2.2 | 0.36 / 0.144 / 0.792 m | 0.98 / 0.39 / 2.15 m | 0.03 / 0.25 / 0.00 cm/s | 2.27 / 4.01 / 1.84 m |

A boar's hooves stand 0.66 m apart from first to last at normal, 0.26 small and 1.45 big: its size times normal.
No foot goes under the ground.

Past what he has trained, untrained (reach 0):

- The turnip, one class past: `overreach`, staggered 0.5 s, peaked at 2.53, went back after 1.25 s, normal again.
- The stool, two past: `refused`, staggered 0.9 s, peaked at 1.20, went back at 0.35 s, normal again.
- The boar: `refused`.
- COUNT 2 and a third thing asked: the pebble (the oldest) went back, he staggered 0.4 s, and held the other two.

Training from nothing, a pebble grown and left to its hold eight times: REACH reached 1 at the sixth, HOLD was
1.74 at the eighth (and COUNT 2, until round 2: now it stays 1 with one thing alone). Four turnips asked past his reach
(each once its hold would have run out) took REACH from 0 to 1. Saved and read again,
the numbers came back the same; rubbish in the store was read as the start; the player's key was not touched.

The two pictures are `scratch/shots/size_big.jpg` and `size_small.jpg`.

`npm run build` passed, and `npm run play -- "?fair&blind" run=scripts/runs/whole-body.js size=160x100` said
`whole` for all twelve acts.

## The gift in play

Built 24 December 2026 (`src/game/gift/sizeGift.ts`). Every number here is a first guess. None was played by a
person: an agent cannot feel a key.

### What the player does

- He walks near a thing. A thin ring lies on the ground under the thing he aims at. Nothing is written.
  - Pale ring: within his reach. It will change and hold.
  - Amber ring: one class past his reach. It will change for a moment, snap back, and stagger him.
  - Red ring: further past. It will refuse.
- **X** makes it one size bigger. **Z** makes it one size smaller. Small, normal, big: Z on a big thing brings
  it back to normal, and Z again makes it small. X on a big thing does nothing.
- On a touch screen two buttons, **－** and **＋**, sit left of the pause. They press Z and X
  (`KEY_BUTTONS` in `touchControls.ts`, which was empty and waiting for this).
- For 3.2 seconds after a use, three rows of dots show at the bottom of the screen: REACH (pale, 6 dots), HOLD
  (blue, 10), COUNT (yellow, 5). A dot is a level. The one he is on fills from below as he trains.

Z and X were free: not in `input.ts`, not in `TRY_KEYS` (`bakedMoves.ts`), not in any feature. C, V and F are
free too.

### The aim

The nearest thing ahead of him. "Ahead" is within 55 degrees of the way he faces. "Near" is 4 m to its edge. A
thing off to the side counts as up to 1.5 m further than one straight ahead. A thing he stands against (under
25 cm) is aimed at through a half turn. A thing in his arms is not aimed at.

### What is offered

| Thing | From | Class | Mass | How |
|---|---|---|---|---|
| 5 pebbles, 3 turnips | Laid by the feature within 4 m of where he starts | pebble, hand | 0.25, 0.2 kg | `sizeableObject` |
| Logs, sticks, spruce branches | `level.usables` of kind `carry`, as they come and go | hand | 8, 1.2, 3 kg (the game's own `MASS`, since step 3) | `sizeableUsable` |
| Slimes | `world.herds`, by the object's name | creature, strength 1 | 30 kg | `sizeableCritter`, `all` |
| Boars | the same | creature, strength 4 | 90 kg | `sizeableCritter`, `steps` |
| Horned rabbits (since step 3) | the same | creature, strength 1.5 | 4 kg | `sizeableCritter`, `steps` |

The list is kept in step every frame: a log cut from a tree is offered when it falls, and withdrawn (at normal
size) when it leaves `level.usables`.

### Asking past his reach

The thing does what sizing.ts says. Then:

- He is struck through `hitHero` (`animalCombat.ts`) with `harm: 0` and `throws: false`, away from the thing.
  He reels with the recorded reaction for that side. His health does not change (measured: 0 lost).
- The gift is gone from him for the stagger's time: 0.5 s for an overreach, 0.9 s refused, 0.4 s for one thing
  too many (that one with no blow). A key pressed meanwhile does nothing. The ring is dim.

**What that blow also did, unasked, until round 2:** the game's own answer to any blow. The screen's edges
flashed red, WHAM was drawn over him, the blow's sound played and his health waited before it mended. The blow is
now `quiet` and does none of that: see [The loose ends](#the-loose-ends).

### Sound and the drawn word

- Until round 2: the rising note of picking a thing up for bigger, the thud of setting one down for smaller, and
  no drawn word. Now it has four sounds and four words of its own: see [The loose ends](#the-loose-ends).
- The first time a class is sized (and it did change): `happenings.tell({ kind: 'first', what: 'sized a pebble' })`,
  and so for `hand`, `creature`. The reader gives its 15 experience for each, once.

### What `World` gained

Two fields in `features.ts`, and the two lines in `game.ts` that fill them, side by side where `world` is built:

- `facing()`: the way the hero faces on the ground. The aim needs it, and `hero` is only his body.
- `herds`: every kind of creature about.

The step was given one field. The aim could not be built without the other. Both are read only.

### The check

```bash
npm run play -- "?fair&trials&blind" run=scripts/runs/size-gift.js size=160x100
```

About 15 seconds. `?trials` lays the log. `&touch` presses the two touch buttons too. `&pics` with
`size=640x400` takes two pictures. He is walked at each thing by the W key, and Z and X go through the window as
a keyboard's do. It puts back what was trained in that browser when it ends. What it printed:

| Step | What | Result |
|---|---|---|
| Offered | at the start | 5 pebbles, 3 turnips, 1 log, 4 slimes, 1 boar |
| Pebble, untrained | aimed from 1.37 m, pale ring 0.22 m | X: `done`, big 2.2, holds 6 s, dots shown. X again: nothing. Z: 1. Z: 0.4, back to 1 after 6.13 s. Dots gone 3.5 s later. |
| | trained by those two uses | REACH 0 to 0.333, HOLD 0 to 0.258, COUNT 1 to 1.25. `first`: pebble |
| Nine pebbles in all | each left to its hold | REACH 1.042, HOLD 1.185, COUNT 1.875 |
| Log, REACH 1 | within reach | big 2.2: hand point 0.11 to 0.242 m, its middle 0.244 m up. Small 0.4: 0.044 and 0.043 m. Normal: 0.11 again. Holds 9.32 s. |
| Slime, REACH 1 | red ring, two past | `refused`: swelled to 1.204, normal after 0.63 s. He: `hit`, 0 health lost, gift gone 0.9 s. X meanwhile: nothing asked. |
| Slime, REACH 3 | within reach | big: its own scale 1.12 to 2.464, body 0.30 to 0.665 m. Held 2.5 s. Back to 1.12. |
| Boar, REACH 2 | amber ring, one past | `overreach`: 2.53 at the peak, held 0.9 s, normal after 1.6 s. He: `hit`, 0 health lost, gone 0.5 s. REACH 2.098 after. |
| Boar, REACH 0 | Z | `refused`: down to 0.806, normal after 0.65 s. He: `hit`, 0 health lost. Its own scale, body and drawing back at 1, 0.36 m, 1. |
| Touch | ＋ then － twice | 2.2, then 0.4 |
| Kept | 1.5, 2.25, 2 trained | stored as `{"reach":1.5,"hold":2.25,"count":2}`; a new `Gift` read from the store had the same |
| `notANumber` | every scale, every drawn thing, his bones, the ring | none |

The store is read again by a new `Gift`, as a reload reads it. The page itself was not reloaded: `play` cannot.

`npm run build` passed. `whole-body.js` said `whole` for all twelve acts. `size-lab.js` still ends with
`notANumber: none`.

Seen in three stills only (`scratch/shots/gift_boar.jpg` and two taken from above him): the ring under a pebble,
the pebble big inside a wider ring, and a boar taller than him while he reels.

### What was learned

- **The pebbles cannot be told from the ground's own.** The ground already draws grey pebbles everywhere near
  home. The gift's five look the same. Only the ring says which can be sized. The turnips stand out.
- **The ring is thin and lies 3.5 cm over the land.** In long grass it will be hidden. Seen on short grass only.
- **A slime with the most room round it had to be chosen for the check.** Walked at the nearest slime, he aimed
  at a pebble that lay nearer. That is the aim doing what it says, and in play it will happen: near home there
  is often a pebble between him and what he means.

## What a sized thing does

Built 24 December 2026. Every number is a first guess and none was played by a person.

### The rule for creatures, and why it is not the plain one

Agreed: big is slow, small is quick. A body 2.2 times as long, moving as bodies do, takes 1.5 times as long over
each step, and each step is 2.2 times as long. So it covers **more** ground than before, by half. That is true
of an elephant and it is not what was agreed. So two things are set, and they are not the same thing:

- **Its own time** runs at `1 / sqrt(size)`: 0.67 big, 1.58 small. Its steps, hops, breath and blinks all go by
  it. This is in each creature's own `update`, by one field, `sized`.
- **Its stride** is cut to `size ** -0.75` of what its new legs would take (`strideBy`, `herd.ts`). Together the
  two give a ground speed of `size ** -0.25`: **0.82 big, 1.26 small**.

The cost is in the legs. A small boar takes strides that are long for its body. Its hooves slide 5 to 7 cm a
second on average while down, at a trot of 3 m a second, where a normal boar's slide 0.2. That is 2% of its
speed on an animal 34 cm tall, and it has not been seen moving. What was tried:

| Ground speed by | Small boar's trot | Its hooves slide (mean, cm/s) | Big boar |
|---|---|---|---|
| `size ** -0.5` (its own time, strides as before in metres) | 1.58 times normal | 23 | 0.67, slide 0 |
| `size ** -0.25` (chosen) | 1.26 | 5 to 7 | 0.82, slide 0.1 |
| the same as normal | 1 | 2.2 | 1, slide 0.2 |
| `size ** 0.5` (as bodies do) | 0.63 | 1.6 | 1.48, slide 0.5 |

### One field in each creature

`sized` on `Slime`, `Boar` and `Rabbit`: how many times its made size the gift has made it. Since round 2 it can
only be read; the creature's own `resize(k)` sets it. At 1 nothing differs: `dt / sqrt(1)` and `1 ** -0.75` are exactly `dt` and 1.
Each creature reads it in four places, all marked with a comment:

| Where | What |
|---|---|
| `update(dt)` | `dt /= Math.sqrt(this.sized)`: its own time. |
| going over the ground | the slime's leap length (`stride`), the boar's speed and what its walker is told, the rabbit's bound. |
| `struck` | how far it is sent: `strength / sized`. The slime's wobble and the boar's flinch stay as the blow was. |
| its blow on him (the mind) | `harm × sized`. A boar under 0.6 of its size throws nobody down. |

Whoever updates these three gives them the plain `dt`. The size lab did the slowing itself before; it now leaves
it to them (`paces` on what `sizeableCritter` returns).

### A thing in his arms

`Usable` (`level.ts`) gained two fields, set by `sizeableUsable` while a thing is not its normal size and taken
away at normal size:

- `mass`: `massOf` (`hero/interaction.ts`) already read a thing's own mass before its kind's. So effort, the
  squat, the seconds of taking and setting down, and the lean under a load all follow, with no change there.
  The normal mass is the game's own (`MASS`: a log 8 kg, a stick 1.2, a branch 3), not a number of the gift's.
- `scale`: for the two places in `game.ts` that must know a thing is not the size its move was made for.

**Three lines of `game.ts` were changed**, each a test added to a line that was there:

| Line | Was | Now also |
|---|---|---|
| `isLog` | a carried thing of material `log` | `&& usable.scale === undefined`: a sized log is not the log the baked lift, the baked drop and the hands on its ends were made for |
| `propOf` | `isLog ? 'log' : usable.label` | a thing with a `scale` is `'sized'`, so no baked use takes it (the test log is labelled `log`, and was still given the baked lift) |
| `nearestUsable` | `if (usable.taken) continue` | or a thing to carry of effort over 2 (60 kg): it is not offered |

`World` was not changed.

Step 4 touched neither `game.ts` nor `features.ts`. What it changed outside `src/game/gift/` is listed under
[Built small, then grown](#built-small-then-grown).

What was tried first: the mass alone. The baked lift played for a small log and for a big one, his hands came
down 20 cm from a small log's ends, the game judged them off and he stood up empty after 4 seconds, at every
size but normal. That is the "tries and gives up" that exists, and it is by accident: it says nothing of weight.
So a sized log is taken by the computed lift, as a branch is, and one too heavy is not offered at all.

### Solid parts

`solid.ts`. A thing that stands over 30 cm (`STEP_OVER`, a guess: half way up his shin) is in the level's
blockers, which stop him and every creature. Under that it is stepped over, as a log always was. A round thing
is one round blocker. A thing that lies (a log, a stick) is a row of round blockers along it, each as wide as
it is across, so a body slides along its side and round its end. The feature moves them each frame and takes
them out when the thing is low, in his arms, or withdrawn.

### The check

```bash
npm run play -- "?fair&trials&blind" run=scripts/runs/size-does.js size=160x100
```

About a minute. `&only=log,way,creatures,blows` runs some parts. `&pics` with `size=640x400` takes one picture
(`scratch/shots/size_log_in_the_way.jpg`). Creatures are driven with no mind, by their own `update` alone, so
the slime's and the rabbit's numbers are the same every run and the boar's nearly (its small trot slid 5.4 and
6.9 cm a second in two runs); the blows are with their minds. It ends with `normalAgain` and
`notANumber`, which must be `none`. What it printed on 24 December 2026:

| The log | small | normal | big |
|---|---|---|---|
| Weighs | 0.51 kg | 8 kg | 85 kg |
| Effort (1 is what he lifts with ease) | 0.03, one hand's worth | 0.27 | 2.84 |
| E takes it | yes, a computed lift | yes, the baked lift | not offered (E went to the notice 2 m off) |
| Pressed to in his arms | 1.70 s | 2.45 s | |
| Pressed to free to walk | 2.47 s | 4.15 s | |
| Set down | 0.78 s | 1.62 s | |
| Walks and runs with it | 1.1 and 3.5 m/s | 1.1 and 3.5 m/s | |
| Each palm from its end of the log | 15 cm | 6 and 7 cm | |

A small log let go of while in his arms is a log of 8 kg again there: still in his arms, the worst jolt of a
hand 2.2 cm, and it is set down as a log.

| In his way (a log across it, W held 2.5 s from 2.2 m) | small | normal | big |
|---|---|---|---|
| Stands | 0.09 m | 0.22 m | 0.49 m |
| Blockers in the level | 0 | 0 | 5, each 0.25 m round, 1.45 m from end to end |
| How far past its middle he got | 0.87 m | 0.87 m | 0.47 m short of it |

A pebble made big stands 12 cm: stepped over. A turnip made big stands 46 cm: one blocker of 10 cm.

| Creature, no mind | small | normal | big |
|---|---|---|---|
| Slime: body radius, kg | 0.11 m, 1.9 | 0.27 m, 30 | 0.59 m, 319 |
| Slime: hops in 3 s, metres, fastest | 5, 2.47, 2.05 m/s | 4, 1.86, 1.63 | 3, 1.51, 1.34 |
| Slime: struck with the axe, sent | 1.62 m | 0.65 m | 0.29 m |
| Boar: body radius, kg | 0.14 m, 5.8 | 0.36 m, 90 | 0.79 m, 958 |
| Boar: fastest at a trot | 3.02 m/s | 2.40 | 1.97 |
| Boar: hooves sliding while down, mean and worst | 5.4 to 6.9 and 274 cm/s | 0.2 and 10 to 15 | 0.1 and 6 to 12 |
| Boar: struck, sent | 0.57 m | 0.23 m | 0.10 m |
| Rabbit: tall, kg | 0.20 m, 0.3 | 0.50 m, 4 | 1.10 m, 43 |
| Rabbit: hops in 3 s, metres | 12, 5.48 | 7, 4.27 | 5, 3.47 |
| Rabbit: paws sliding, mean and worst | 0 and 0 to 3 cm/s | 0 and 1 | 0.3 and 7 |
| Rabbit: struck from rest, sent | 1.09 m | 0.44 m | 0.20 m |

| Its blow on him, with its mind | small | normal | big |
|---|---|---|---|
| Slime's lunge takes | 4.8 | 12 | 26.4 |
| Boar's charge takes | 16, and he keeps his feet | 40, thrown down | 88, thrown down |
| Boar's tusks | 8 (by the rule; not seen in the run) | 20 | 44 (the same) |

A small rabbit is 39 lines of a 1080-line picture from 6 m, where a normal one is 97 and a big one 212. A
strike meets it within 1.03 m of its middle, not 1.15. Nothing else was done to hide it.

At normal size nothing changed. `npm run check:creatures` passes, and differs from before only by what it
differs by from one run to the next (0.1 to 0.3 cm in the `pop` and `slide` columns of the rabbit and the boar:
two runs of the same code differ in 6 to 13 lines). `scripts/runs/animal-combat.js` gives the same blows (40,
12, a faint), the same words and the same acts as one or other of two runs made before the change: that run
also differs from itself, because the animals choose by chance.

### What was learned

- **The mass was already wanted.** `massOf` read `thing.mass` first, and nothing had ever set it.
- **A baked move is for one size.** Anything sized has to leave every baked use, or his hands go where the
  thing's ends used to be.
- **"Big is slow" has to be chosen.** Scaling time alone makes a big animal faster over the ground.
- **A rabbit struck in a bound is not sent anywhere**: it goes on along its arc. Measured from rest the
  numbers are steady; measured whenever, they were 0.07 to 0.44 m for the same blow.
- **The log's label.** A baked use knows a thing by its label unless it is a log, and the test log's label is
  `log`. A log that was "not a log" was still given the log's lift.

## Built small, then grown

Built 24 December 2026 (`src/game/gift/smallBuild.ts`). The owner wants building to cost little animation: he
makes a thing small and grows it. This is a second way to make what the books show. It needs no move of his.
The old way (mark a place, carry each part to it) is as it was.

Every number is a first guess. None was played by a person.

### What the player does

1. He gathers the parts of a thing in one place. Parts count within 2.2 m of him.
2. When every part of a plan is there, **a small faint model of the thing turns in the air over the parts**.
   That is the mark. Nothing is written. On a touch screen a button (✦) appears left of the pause, and goes
   again when there is nothing to build.
3. He presses **C** (or the button). The parts go small where they lie, by the pop. Then they fly, one by one,
   into a small model of the thing. Each flight takes 0.34 s with a wait of 0.12 s before the next. A stool
   (7 parts) takes 3.6 s. A table (13 parts) takes 6.3 s.
4. The small model stands on the nearest flat place:
   - the **workbench**, if he is within 1.9 m of it (three places along it);
   - a **table made this way**, if he is within 1.8 m of one and its top is free;
   - else **the ground**, 0.8 m ahead of him, turned the way he faces.
5. The small thing is a toy, and a real thing he made. It is 0.4 of its true size (the gift's own small): a
   stool 17 cm high that weighs 0.63 kg.
6. He lifts it with **E**, by the game's own lift, as he lifts a branch. No move was added. He carries it at his
   chest and sets it down with E.
7. On the ground he aims at it and presses **X**. What happens goes by his REACH:
   - REACH under 1 (two classes short): refused. It swells to 0.50 and snaps back. He staggers 0.9 s.
   - REACH 1 (one class short): overreach. It swells past its true size (1.18), holds 0.9 s, and snaps back to
     a toy. He staggers 0.5 s. This trains REACH, as any overreach does.
   - REACH 2 or more (furniture): it grows to its true size in 0.35 s and **stays for good**. It is the thing
     itself from then on.
8. Grown, it stops him, it is counted with what he has made (the reader's experience follows), and a stool is
   sat on with G. It is still furniture to the gift: X makes it big for a hold, Z small for a hold.

Until round 2 a toy on the bench or on a table was not offered to the gift, and had to be taken down first.
Now it is offered there. Grown within his reach it **hops down** to the ground beside it and is the thing itself
there; with no room on the ground it is refused. See [The loose ends](#the-loose-ends).

### Which plans

Ten of the fourteen: stool, table, bench, book chest, tool rack, firewood rack, coat stand, log fence, lean-to,
wood shed. Left out: the wall shelf (it hangs on a wall) and the three with whole logs in them (planter box,
the old cross stool, the old low table). A log's model belongs to the house, and a feature is not given it.

If the parts of several plans lie there, the plan he chose in a book (while its outline shows) is built. If he
chose none, the plan with the most parts is built. The mark shows which.

### The parts do not exist in play yet

`level.ts` says it: half logs, rails and short rails are made at the workbench, and nothing makes them. Only
sticks can be gathered. So today no player sees the mark. Two ways to try it:

- **`?parts=stool`** (or `table`, `bench`, any plan above) lays that plan's parts 4.5 m from where he starts.
- From a script, `__GAME__.features.smallBuild.layPlan('stool', x, z)` or `.lay('short_rail', x, z)`.

This is the first thing to mend. See the ideas at the end.

### How a toy is a size of its own

The gift knows three sizes and a hold that runs out. A toy has to rest small without being held, and has to
become normal for good. So a thing made this way is its own kind of `Sizeable`:

- It keeps `set`: false while a toy, true once grown.
- The gift's scale `k` is turned into the scale it is drawn at. A toy draws at `0.4 × 2.5^(ln k / ln 2.2)`
  for `k` over 1, so the gift's big (2.2) is exactly its true size (1), and the pop's overshoot goes with it.
  Under 1 a toy draws at `0.4 × k`. A grown thing draws at `k`.
- When the gift says a toy has reached big, and it was within his reach, the thing is `set`, and the gift is
  told to forget the change with no pop back: `Gift.keep(id)`, new in `sizing.ts`. The drawn scale is 1 before
  and after, so nothing jumps. HOLD learns nothing from it: nothing was held.

Its origin is 11 cm over its foot at every size. The game sets a carried thing down with its origin 11 cm over
the ground (that is a log's radius, in `startDrop`), so a toy made that way lands standing on the ground with
no change to `game.ts`. Measured: foot 0.000 m over the land after it is set down, leaning 0 degrees.

### The same stool

The pieces are made by `makePart`, the function the old way draws its pieces with (moved out of `createBuilds`
and exported), and stand where `PLANS` has them. At its true size it has the old way's own box in the level
(`builds.ts` `stand`), and not a round blocker.

### What was changed outside `src/game/gift/`

| File | What |
|---|---|
| `home/builds.ts` | `newPart` moved out as `makePart` (exported; the old way calls it). `partTurn`, `ghostShape` and `SEAT_PLANS` exported. `Builds.guests`: things made another way that stand as made things. `made` counts them, `seats` includes those whose `seat` is true. |
| `home/house.ts` | `BENCH` exported. A `made: 0` in one count of materials. |
| `world/level.ts` | `Material` gained `'made'`: a whole thing made small. Without it a toy would be a log to the builder, and E near a wall would build it into the house. |
| `home/book.ts`, `home/bookPages.ts` | A name for `made` in each table of names. |
| `gift/sizing.ts` | `Gift.keep(id)`. |
| `gift/sizeGift.ts` | `giftOffers()`: another feature offers a thing of its own to the aim and the keys. An offered thing may say how high it stands (`top`), for the ring. |
| `touchControls.ts` | One more button in `KEY_BUTTONS` (✦, the C key). The feature hides it while there is nothing to build. |
| `featureList.ts` | One line. |

`game.ts` and `features.ts` were not touched.

### Kept in the browser

`localStorage`, key `spire.smallbuilds.v1`: each thing's plan, place, the height of what it stands on, its
turn, and whether it is grown. Written when C is pressed (round 2: as the toy it will be, so a page left while the
parts fly loses nothing), when a toy is finished, a second after one is set down, and when one is grown. Read when the game starts. Not kept under `?verify` or `?moves` (the feature is not made there).
**`?fresh` forgets them, with the house.** The parts used are gone for good, so a toy lost on a reload would
be a theft.

### The check

```bash
npm run play -- "?fair&blind" run=scripts/runs/size-build.js size=160x100
```

About 25 seconds. `&pics` with `size=640x400` takes six pictures (`scratch/shots/build_*.jpg`). With `?touch`
and `&touch` in the address the second build is started by the touch button. It puts back what the browser
kept, and ends with `notANumber`, which must be `none`. What it printed on 24 December 2026:

| Step | What | Result |
|---|---|---|
| The old way | a place marked, 7 parts put in | counted 1, a seat. Box in its own space: x −0.330 to 0.330, y −0.010 to 0.433, z −0.185 to 0.114 m. 7 pieces, 8 meshes. |
| Parts laid | 7, he walks up | ready: `stool`, the mark shows |
| C pressed | followed frame by frame | 7 parts used up. Pieces in after 0.70, 1.15, 1.62, 2.08, 2.53, 3.00, 3.47 s. Done in 3.58 s. On the ground. |
| The toy | | scale 0.4, 17.3 cm tall, 0.63 kg, 7 pieces. Its box times 2.5 is the old way's to 0.00 mm. No blocker. Can be lifted. |
| X, untrained | red ring of 0.20 m | `refused`: 0.496 at the peak, 0.4 again. No health lost. Still a toy. |
| X, REACH 1 | amber | `overreach`: 1.176 at the peak, held 0.9 s, 0.4 again. Still a toy. |
| E | the game's lift | in his arms after 1.22 s, 0.63 kg, 0.86 m up and 0.34 m ahead. Not aimed at while carried. |
| E again | after 1.4 m | set down in 0.82 s. Foot 0.000 m over the land. Leans 0 degrees. |
| X, REACH 2 | pale | `done`: 1.176 at the peak, grown in 0.35 s. Scale exactly 1. Not held by the gift. The same 8 s later. |
| **The same stool** | beside the old way's | **7 pieces, 8 meshes, box the same to 0.00 mm.** 9.85 kg, 0.433 m tall. |
| It stands | | counted 1 more, 1 more seat, 1 box in the level. W held at it: he stops 0.67 m from its middle. No longer lifted. REACH 2 to 2.065. |
| X then Z, Z | grown | big 2.2 (0.95 m tall, a round blocker, not a seat); normal (its box and seat back); small 0.4; let go: 1. |
| At the workbench | the same, from 1 m west of it | built on the bench in 3.57 s, foot 0.74 m up. Not offered to the gift there (until round 2; now it is: see The loose ends). Lifted from it in 3.3 s. Set down: foot 0.000, and offered. |
| Built square to the land | he faces along z | turn 0. Grown. Box the same to 0.00 mm. **Sat on with G: hips 0.85 m standing, 0.53 seated, 3 cm from its middle.** |
| A table | 13 parts | 6.32 s. Toy 32.8 cm, 2.69 kg. Grown: 0.82 m, 42 kg, its box in the level. |
| A stool on that table | | built on the table, foot 0.82 m up, at its middle. Lifted from it in 3.3 s. |
| Read again from the store | as a reload | all 5 came back: the same places, turns, sizes, seats, things to lift and blockers. |
| `notANumber` | every scale, every piece, his bones, where he stands | none |

`npm run build` passed. `whole-body.js` said `whole` for all twelve acts. `size-gift.js`, `size-lab.js` and
`size-does.js` (`&only=log,way`) still end with `notANumber: none`.

Seen in stills only, and well in four of six: the toy in his arms (cradled at his chest, hands under it), on
the workbench, a stool on a grown table, and the grown stool beside him in its ring. In the still of the build
one small half log shows in the grass. In the still of the toy on the ground, taken from 1 m at knee height,
**the toy cannot be seen at all: ferns cover it.** The flight was measured and not seen moving.

### What was learned

- **A stool turned is not sat on, whoever made it.** The first stool of the run stood at 146 degrees. G walked
  him to 0.55 m from it and he stayed standing. A stool made the old way at the same turn does the same
  (0.56 m). The box in the level is square to the land (`stand`, builds.ts), so a turned stool has a fat box
  (0.37 by 0.32 m, for a seat 0.34 by 0.15) and the place to sit from is inside it. Square to the land both are
  sat on. This is the old way's fault, found here, and not mended: see the ideas.
- **The legs are 1 cm in the ground**, in both ways (y −0.0104). It is in `PLANS.stool`.
- **A toy and the game's lift.** Nothing had to change. A thing of the level of kind `carry` with its own
  `mass` is lifted by the computed lift from any height, the bench's 0.85 m included.
- **Pressing E by a bench takes whatever he faces.** In the run he had to be turned to the bench first: facing
  away, E found nothing in 9 s.
- **On the ground the toy is lost in the undergrowth.** A stool 17 cm high is lower than the ferns. Two stills
  of it on the ground show ferns. On the bench or a table it reads at once. The bench is the place for it, and
  the ground is a poor third.
- **A part in flight is fast**: 8 m/s at its quickest, over 1.2 m in a third of a second. Not seen moving.

## The review

24 December 2026, after step 4: the four steps read as one change against `main`, and every check run again.

```bash
npm run play -- "?fair&trials&blind" run=scripts/runs/size-review.js size=160x100
```

About ten seconds. It ends with `faults`, which must be `none`. It asks what the other runs do not:

- **Saves that cannot be read.** Nine kinds of rubbish under the training's key and thirteen under
  `spire.smallbuilds.v1` (not JSON, `null`, a number, a list, no `things`, `things` that is no list, a thing that
  is `null`, a plan that is none, a place that is a word or `null`). Each must be read as nothing.
- **The gift unused.** Two seconds of play with nothing sized: the level has the same blockers (980) and things
  (10), none of the 17 things offered has a solid part, and each is at scale exactly 1.
- **A log made big and let go.** 5 blockers come, and 0 are left.

What it found, and what was mended:

- **A stool kept at `x: null` came back, standing nowhere.** The places read from the store were tested by
  their sum, and `null + 1` is 1. Each number is now asked by itself, and a list that is no list, or a thing
  in it that is no thing, is passed over without stopping the rest.
- **Every log's matrices were worked out every frame** to know which way it lies, and the land's height asked
  under every thing offered, with the gift unused. Now a thing low enough to step over (every thing nobody has
  made big) costs one comparison a frame.
- **Things made every frame with the gift unused**: a list of the gift's changes and one of events (`Gift.update`),
  a set of every creature (`sizeGift.ts`), two lists of the things near him (`smallBuild.ts`), and the touch
  button looked for in the page. None is made now while nothing is sized and fewer than two parts lie near.
  With a thing made small standing somewhere, one `Euler` a frame was made for each; it is one kept.
- This page said whoever updates a creature gives it `dt × pace`. Since step 3 the three creatures keep their
  own time.

At normal size the creatures are as before by reading: `dt / sqrt(1)`, `1 ** -0.75`, `x * 1` and `x / 1` are
exact. `npm run check:creatures` passes. No thing of the level weighs enough to be refused by the new test in
`nearestUsable` (the heaviest, the door, is 18 kg: effort 0.6, and the test is over 2).

What the gift changes in play when it is **not** used, all meant, and all to know about:

- Five pebbles and three turnips lie within 4 m of where he starts.
- A ring shows under whatever he faces within 4 m that can be sized, from the first minute, before he has
  pressed anything.
- Z, X and C are keys now, and a touch screen has two more buttons (the third shows only with parts near).

What it found and did not mend is under [What is not done](#what-is-not-done), "From the review".

## The loose ends

Round 2, step 1, 24 December 2026. Eight things the first night left undone, each mended and each asked for a
number by one run:

```bash
npm run play -- "?fair&trials&blind" run=scripts/runs/size-ends.js size=160x100
```

About 40 seconds. `&only=words,controls,training,flight,bench,pace,resize` runs some. It ends with `faults` and
`notANumber`, which must both be `none`. It puts back what the browser kept. Every number of feel below is a
guess: nothing here was played, seen moving or heard by a person.

### Words and sounds of its own

| When | Word (in turn) | Sound (`audio.ts`) |
|---|---|---|
| a thing made bigger (and X on a small thing, back to normal) | POP!, BWOOM, FWOOMP | `sizeGrow` |
| a thing made smaller (and Z on a big thing, back to normal) | PIP!, ZWIP, FWIP | `sizeShrink` |
| it goes back by itself: its hold ran out, it was past his reach, or it made room for another | SNAP!, TWANG, BOING | `sizeSnap` |
| refused: two classes past his reach, or no room | BZZT, NNGH..., FZZT | `sizeRefuse` |

- The words are four new kinds of impact word, in the same lettering: `grow`, `shrink`, `snap`, `refuse`
  ([impact-words.md](impact-words.md)). They are green, pale, amber and grey. None is red.
- **The way in for any feature:** `drawnWords.draw(text, at, kind)` in `features.ts`, beside `happenings`. The
  impact words feature listens. The gift does not import it, and `game.ts` was not touched for it.
- The word stands over the thing's top. What happens more than 25 m from him is neither drawn nor heard, and
  nearer than that the sound is quieter with distance.
- The sounds are made in code as the pick-up and the lift are: sliding notes and a breath of noise
  ([sounds.md](sounds.md) has what each is made of). `npm run play -- sounds=all` measures them with the rest and
  passes. **The recordings to listen to: `scratch/sounds/size_grow.wav`, `size_shrink.wav`, `size_snap.wav`,
  `size_refuse.wav`** (made by that command; `sounds=size` makes only these four).
- `__GAME__.features.sizeGift.state().told` lists every word and sound of the gift so far, for a check.

Printed: bigger `POP! [grow]` with `sizeGrow`; its hold ran out, `snap`; smaller `PIP! [shrink]`; a turnip one
class past, `FWOOMP [grow]` and then `snap`; no room, `BZZT [refuse]`. One picture of the four words:
`scratch/shots/gift_words.jpg` (`&only=picture` with `screen=gift_words size=960x540`).

### A stagger that is not a hurt

`Blow` (`animalCombat.ts`) has `quiet`. The gift's blow sets it. In `takeBlow` (`game.ts`) a quiet blow still
makes him reel, with the recorded reaction for its side, and still shoves him. It does not flash the red, draw
WHAM, play the blow's sound, or make his health wait to mend, and the camera shakes less than half as much.

| | A real blow of no harm (`g.combat.hurt(0)`) | The stagger of an overreach |
|---|---|---|
| Lands | `hit` | `hit` (he reels) |
| Word drawn | `WHAM [strike]` | `FWOOMP [grow]` only |
| Red at the edges, at its most | 0.73 | 0 |
| Health lost | 0 | 0 |

### The keys keep to themselves

Z, X and C do nothing, and no ring shows, unless he is in play with the controls his own. `controlsHeld(me)` in
`features.ts` says whether another feature holds them (`holdsControls`: the reader) or the book is open. It
needed no line of `game.ts`: `makeFeatures` remembers what it made. Paused, no feature is updated at all.

| With | X, Z and C pressed |
|---|---|
| the reader open | aimed at nothing, nothing asked, the pebble normal, nothing built |
| the book open (its page shown by the script, as the book shows it) | the same |
| a text box chosen | nothing asked |
| the game paused | nothing asked |
| in play again | X: `done`, the pebble big |

### Training that cannot be pressed out of one pebble

The rules are under [Training](#training). What the run printed:

- One pebble pressed bigger and back six times in six seconds: REACH 0.167. One use. COUNT stays 1.
- Pressed again once its hold would have run out: REACH 0.333.
- Two pebbles pressed in turn, twelve presses in twelve seconds: REACH 0.667. Each taught twice.
- One thing held forty times alone: COUNT 1. Two held side by side: COUNT 2 to 3 after 9 pairs.

**How many honest uses each step of REACH takes now**, and how long for a player who does nothing but use the
gift at his edge, by the rules alone (`Gift`, its own clock):

| Step | Uses | Patient: one thing, each hold waited out | Busy: four things in turn, a press every 2.5 s |
|---|---|---|---|
| pebble to hand | 6 | 0.7 min | 0.3 min |
| hand to furniture | 150 | 194 min | 42 min |
| furniture to creature | 240 | 319 min | 85 min |
| creature to land | 384 | 389 min | 97 min |
| land to room | 614 | 317 min | 79 min |
| room to house | 983 | 508 min | 127 min |
| all of it | 2,379 | 29 hours | 7 hours |

The aim was the first step in about a minute and furniture in about an evening. The first is met. Furniture
takes between 42 minutes and three hours of nothing else, which is an evening or two of play with other things
done between. **All of these are guesses.** What makes the patient player slow is HOLD: by the end of the second
step his holds are over 30 s, and the wait is capped there (`REST_MOST`). COUNT reaches 5 for the busy player
during the second step, which is fast; it was not tuned.

`size-lab.js` now waits 8 s between its four turnips (sooner, a thing teaches nothing), and still ends with REACH 1.

### Parts are not lost while they fly

The toy is kept in the browser when C is pressed, as the toy it will be. In the run: seven parts laid, C, one
second on (1 piece of 7 in, 0 loose parts left), then every thing made was taken away and read again from the
store as a reload reads it. One toy came back: a stool, 7 pieces, drawn at 0.4, foot 0.000 m over the land, to be
lifted. He does not see the rest of the flight again; the toy is simply there.

### A toy grown from the bench or a table

A toy standing on the workbench or a table is offered to the gift where it stands. An offered thing may now say
`before(to)` (`GiftOffers`, `sizeGift.ts`): asked just before the gift is. The toy uses it:

- **Past his reach**, nothing differs: it swells on the bench and snaps back, still a toy on the bench.
- **Within his reach (REACH 2) and room on the ground beside it**: it hops down while it grows. 0.28 s, rising
  22 cm on the way, inside the 0.35 s of the pop, so it has landed before it is its true size. It is then the
  thing itself there, for good.
- **Within his reach and no room**: refused. BZZT and the refusing sound, no stagger, nothing learnt, and it stays
  a toy on the bench.

Room is looked for in rings of 0.5 to 2 m round where it stands, twelve ways each: a place where a body as wide as
the thing would not be blocked, not on him, not on another thing made this way, and not down a bank (35 cm). The
nearest such place is taken, and of equals the one on his side.

Printed: built on the bench (foot 0.74 m up). REACH 1: `overreach`, still raised, still a toy. REACH 2 with the
ground all round taken: `refused`, `BZZT [refuse]`, nothing trained, still on the bench. REACH 2 with room:
`done`; 0.86 m up at the start, 0.67 at 0.15 s, on the ground at 0.28 s, its true size at 0.35 s; grown, foot
0.000 m over the land, 1 m from where it stood and 0.74 m from him, its box in the level, not held by the gift,
the same 8 s later; and the bench free for the next toy.

### His pace with a light thing or a heavy one

There is one place: `refreshStance` in `game.ts` asks `locomotionFor` for the stance's speeds. It now passes
`carryPace(carried)` (`hero/interaction.ts`). Only a thing that says its own mass differs, which is a thing the
gift has changed or a toy: a normal log, a stick, the door and the ladder are carried exactly as before (pace 1).

| In his arms | Pace | Walks | Runs | Toes sliding while low, walking and running |
|---|---|---|---|---|
| a normal log, 8 kg | 1 | 1.10 m/s | 3.50 m/s | 9.8 and 19.2 cm/s |
| a small log, 0.51 kg | 1.11 | 1.22 m/s | 3.89 m/s | 5.3 and 15.5 cm/s |
| by the rule: a toy stool 0.63 kg, a toy table 2.7 kg | 1.11, 1.08 | | | |
| by the rule: a big stick 12.8 kg, a big branch 32 kg, 60 kg | 0.96, 0.79, 0.55 | | | |

The animator already plays a stride faster or slower to match his speed, so no new gait was needed. The slide is
a rough measure (each toe's travel along the ground while within 4.5 cm of it); it says the small log's is no
worse than the normal log's, not that either is right. The heavy end is by the rule only: nothing in the level
weighs enough to try, and a big log (85 kg) is not offered.

### A creature's own `resize`

`Critter` (herd.ts) has `resize?(k)` and `sized?`. Slime, boar and rabbit have both. `scale` is now read from
"as made" times "as the gift has it", and `sized` can only be read: writing it from outside does nothing. The
slime draws and hops by `scale`; the boar and the rabbit also set the scale of their `object`, which nothing
else in them writes. Each sets its own body. `sizeableCritter` calls `resize` and writes no field of a creature.
A creature without `resize` (the fish, the bird) is scaled by its object alone, as `?size&own=none` still shows.

| | Big (2.2) | Small (0.4) | 0, −2, NaN, Infinity | Back at 1 | `sized = 3` from outside |
|---|---|---|---|---|---|
| Slime | scale 2.2, body 0.594 m | 0.4, 0.108 m | left as it was | exactly as made | refused |
| Rabbit | 2.2, body 0.44 m, drawn 2.2 | 0.4, 0.08 m | left as it was | exactly as made | refused |
| Boar | 2.2, body 0.792 m, drawn 2.2 | 0.4, 0.144 m | left as it was | exactly as made | refused |

`size-lab.js` and `size-does.js` print what they printed before for all three (hops, trots, slides, how far a
blow sends each). `npm run check:creatures` passes.

### What was touched outside `src/game/gift/`

| File | What |
|---|---|
| `game.ts` | **8 lines.** In `takeBlow`, five lines each given a test of `blow.quiet` (the wait to mend, the red, the word, the sound, the shake). In `refreshStance`, `carryPace` in the stance's key and in the call to `locomotionFor`. One name added to an import. |
| `features.ts` | `drawnWords` and `controlsHeld()`; `makeFeatures` remembers what it made. `World` and `Step` were not changed. |
| `combat/impactWords.ts` | Four kinds, their words and looks; it listens to `drawnWords`; `api.shown`; the test key goes through them too. |
| `combat/animalCombat.ts` | `Blow.quiet`. |
| `sound/audio.ts`, `labs/soundLab.ts` | Four sounds, and their four lines in the lab. |
| `hero/interaction.ts`, `hero/heroBehaviour.ts` | `carryPace`; `locomotionFor` takes a pace. |
| `creatures/slime.ts`, `boar.ts`, `rabbit.ts`, `herd.ts` | `resize(k)`, `sized` and `scale` to read only. |

### The checks at the end

`npm run build` passed. `size-ends.js`: `faults: none`, `notANumber: none`. `size-gift.js`, `size-lab.js`,
`size-does.js`, `size-build.js`: `notANumber: none`; `size-review.js`: `faults: none`. `npm run check:creatures`:
all creatures move as they should. `use-check.js` (`?trials&blind`): the log taken 20 of 20, the slime 23 of 23.
`whole-body.js`: `whole` for all twelve acts. `npm run play -- sounds=all`: no sound is broken.

### What was learned

- **`sounds=all` fails about one run in three by itself.** `step wood walk` is judged "every step the same" over
  60%, and comes out between 48 and 62 from run to run with nothing changed. The gift's sounds are not the cause.
- **`blocked()` lets a body walk out of a box it is in.** Asked "is there room here" for a body standing at the
  place asked about, a box round that place is not counted. The room for a toy is asked for a body whose own
  place is far away.
- **A float that is nearly a whole level.** Six uses of a sixth each came to 0.9999999, and the seventh was then
  charged at the first level's price. `reachNeeds` now rounds as the rest of the rules do.
- **The reader already looked for the book by its page** (`#book` not hidden). `controlsHeld` does the same.

### What does not work yet

- **Nobody has heard the sounds or seen the words move.** Four recordings and one still.
- **A toy that hops down lands where the search says**, which the player does not choose. It can land behind the
  bench from him if that is nearer to the toy.
- **The hop is not checked against things in its path**: it passes through the bench's edge as it comes down.
- **The heavy end of his pace** has nothing in the level to try it on.
- **A hold that ends in his arms** changes his pace in that moment (1.11 to 1): not looked at.
- **COUNT trains fast** for a player who presses one thing after another: 5 during the second step of REACH.
- **The journey's lengths** are from the rules alone, for two made-up players.
- **A small log is still a whole log to the builder** (from the review; not in this step).

## Parts of the land

Round 2, step 2, 24 December 2026 (`src/game/gift/landGift.ts`). The fifth step of his journey: the class `land`,
which asks REACH 4. Three kinds of thing are offered: the boulders that lie about the woods (42), standing trees
(478) and the bushes that bear fruit (12). Every number here is a first guess. None was played by a person.

```bash
npm run play -- "?fair&blind" run=scripts/runs/size-land.js size=160x100
```

About 30 seconds. `&only=shown,holds,boulder,tree,bush,animals` runs some. `&frame` counts what a frame draws.
`&pics` with `size=640x400` takes six pictures (`scratch/shots/land_*.jpg`). It ends with `faults` and
`notANumber`, which must both be `none`. It puts back what was trained in that browser.

### What the player finds

- **Nothing of the land is aimed at until his REACH is 3**, one class short of it (`LAND_SHOWN_FROM`). There are
  trees everywhere, and untrained every one would have had a red ring from the first minute. At REACH 3 the ring
  is amber: the thing changes for a moment, snaps back and staggers him, and that teaches. At REACH 4 it is pale
  and the change holds.
- **The land holds a third as long** as a loose thing (`HOLD_SHARE` in `sizing.ts`): 2 s untrained, 12.8 s at
  HOLD 5, 39 s at HOLD 8, and until he lets go at the top.
- The words and sounds are the gift's own (POP!, PIP!, SNAP!). The ring lies round the foot of the thing.

| REACH | Walked at a boulder | X |
|---|---|---|
| 0 | not aimed at, no ring | nothing asked |
| 3 | amber ring of 0.69 m | `overreach`: holds 1.83 s, he staggers 0.5 s |
| 4 | pale ring | `done`: holds 12.82 s (HOLD 5) |

### A boulder

Its solid part is the blocker the woods had made for it (`forest.boulders`), changed in place: as wide and as
high as the boulder is now. Under 30 cm high (`STEP_OVER`) it stops nobody.

| Boulder 29 (1.02 m across, 0.61 m high) | small | as it lay | big |
|---|---|---|---|
| Across | 0.41 m | 1.02 m | 2.23 m |
| Stops a body up to | nothing (24 cm high: stepped over) | 0.61 m | 1.34 m |
| W held straight at it for 5 s | went over its middle (within 0.14 m) and 3.4 m on | went round, 0.73 m from its middle | went round, 1.34 m from its middle, and got 0.7 m past |
| Stops the camera | no | no | yes |

- **Small, it is no longer in his way.** One that lay over 0.75 m high (the largest are 1.02 m) is still over
  30 cm when small and still stops him, narrower.
- **Big, it is a wall**: to him, to every creature (they use the same blockers) and to the camera.
- **It is not a step up.** He steps up 35 cm at most (`STEP` in `level.ts`) and has no climb. The smallest boulder
  made big is 79 cm high. A surface on top of it would be one he cannot get onto. So: only a wall.
- It is not picked up when small. A small boulder weighs some 50 kg by the rule.

### The camera

**No tree and no boulder stopped the camera before this step.** `level.cameraSolids` held the house's boxes, the
ground and the cave. The woods are dissolved in front of the lens by their shader instead. (A note in `level.ts`
says a tree's trunk "still stops the camera". Nothing ever put it in the list.) So "must still stop the camera"
was a thing to add, not to keep. A thing made bigger than planted now has a plain shape in `level.cameraSolids`,
never drawn: a round post for a trunk, a lump for a boulder. It is taken out when the thing is its own size again.

| He stands 0.6 m from it, the camera level behind it | as planted | big |
|---|---|---|
| The largest boulder (1.69 m across) | camera 5.21 m from him, through the boulder | 0.98 m from him, on his side of it |
| The same, looked at from above (pitch 0.6) | | 5.22 m: it looks over the top, 2.2 m high |
| An oak (trunk 0.98 m across) | 5.21 m, through the trunk | 1.30 m, on his side |

`camera-walls.js` was not run: the cave was not touched.

### A tree

The woods draw trees as copies in batches (`Batch`, `forest.ts`), not as objects. One tree's size is changed by
`forest.sized(tree, k)`: the copy's matrix is its matrix as planted times `k`, from its foot, and the batch it is in
is chosen again. A tree already struck is an object of its own (`standAlone`); its scale is set too, and its cuts
go with it. **This costs nothing to draw**: a frame with a tree, a boulder and a bush made big in the picture drew
318 calls and 2,264,364 triangles, the same as before to the triangle.

What woodcutting counts by is set on the tree itself: `scale`, `radius`, its blocker (roots and height), and a new
field `sized` (`TreeInstance`, `level.ts`). `woodcutting.ts` reads them at each blow, and goes by three rules
(`SIZED_WOOD`, `woodOf`):

- Strokes to fell go by the trunk's cross-section, the square of its size: 0.16 small, 4.84 big. This is the
  first use of the gift's `tough`.
- The trunk breaks into timbers by its length: as many times as many, one at least.
- A timber of a tree felled big is thick and splits into four logs, not two.

| An oak (`tree_oak_a`) | small | as planted | big |
|---|---|---|---|
| Trunk across, roots stop a body at | 0.27 m, 0.22 m | 0.69 m, 0.55 m | 1.44 m, 1.15 m |
| Strokes of the axe to fell it | **1** | 4 | **20** |
| The blow lands at | 0.48 m | 0.95 m | 0.95 m |
| The fallen trunk | 1.16 m long, 0.26 m thick | 2.95 m, 0.65 m | 6.14 m, 1.36 m |
| Timbers, and strokes to break the trunk | 1, 1 | 2, 2 | 4, 4 |
| Logs, and strokes to split the timbers | **2**, 2 | 4, 4 | **16**, 8 |
| Sticks | 3 | 3 | 3 |
| Strokes in all, and for each log | 4, 2.0 | 10, 2.5 | 32, 2.0 |
| Its stump after | 0.26 m high | 0.66 m | 1.38 m, and it stops the camera |

By the same rules a pine gives 2, 6 and 28 logs for 1, 3 and 15 strokes to fell, and a birch 2, 4 and 16 for 1, 2
and 10.

- **A felled tree keeps the size it fell at, for good.** The gift lets go of it with no pop back (`Gift.keep`), as
  it does of a toy grown. Its stump, its trunk and its logs stay. The logs are ordinary logs. Measured: not held by
  the gift after; the stump the same size after everything was let go.
- **What was cut stays cut.** An oak made big and struck five times had 2.967 of its 4 blows left. Let go, it was
  drawn at its planted size again, and fell to 3 more strokes.
- **As a player** (the axe in his hand, W held at the tree until its roots stop him, the attack key every 1.6 s):
  a small oak fell to 1 press, one as planted to 4, and 12 presses at a big one all landed and left 1.521 of its 4
  blows. He stood about 0.2 m outside their roots each time (0.47, 0.88 and 1.29 m from their middles in one run).
  The other rows are by woodcutting's own `find` and `strike`, with no swing. **Once, in one run of six, twelve
  presses at the oak as planted landed nothing.** The cause was not found; an animal near him takes his strokes, so
  the run now picks the oak furthest from every animal, and has passed twice since.
- So small is the quick way to two logs, and big is the way to many logs from one tree, if his hold lasts twenty
  strokes. At HOLD 8 the land holds 39 s.

### A fruit bush

`food.resize(bush, k)` and `food.ripen(bush)` (`food.ts`). The fruit hangs where the leaves now are, and each berry
is as many times as big.

| Bush 8 (red, 15 mouthfuls) | small | as planted | big |
|---|---|---|---|
| Ripe fruit on it | 4 of the 12 it had (one in three stays) | 15 | 15: the 5 that were eaten are back at once |
| They hang at | 0.14 to 0.19 m | 0.12 to 0.76 m | 0.28 to 1.71 m |
| Out to | 0.33 m from its middle | 0.83 m | 1.82 m |
| A mouthful's berries, across | 2.1 cm | 5.2 cm | 11.4 cm |
| Within his reach (0.2 to 1.35 m), a rabbit's, a boar's | 0, 4, 3 | 13, 10, 12 | 14, 2, 6 |

- **Big, it bears all it can, once a day.** Every fruit that was bare or green is ripe the moment it is big. Let
  go, the fruit stays: that is the gain. Three more eaten and the bush made big again the same day: nothing more
  (12 ripe). The day is counted by the hour passing midnight.
- **Past his reach it bears nothing.** At REACH 3 it swells and goes back, and the eaten fruit stays eaten.
- **Small, it bears less**: two fruits in three are off it. They are back, as ripe as they were, when it is its own
  size again. None is within his reach then; all four are within a rabbit's.
- **A bigger berry feeds nobody more yet.** Nothing comes of eating at all yet (`food-and-water.md`).
- **The animals.** A fruit that goes off a small bush reads as not ripe, which every animal already meets when
  another eats it first. With every bush one size for a minute and the animals about, they plucked **10 fruits
  from big bushes** and **6 from small ones**, when that size came first (`&first=big`, `&first=small`); 16 or 17
  as planted. Whichever size comes later in a run gets few or none (0 to 4): animals that have eaten do not eat
  again for a minute or two. No error in any run. A bush has no solid part at any size.

### What was touched outside `src/game/gift/`

| File | What |
|---|---|
| `game.ts` | **1 line**: `food,` where `world` is built. |
| `features.ts` | **1 field of `World`**: `food`, the fruit on the bushes (null in the checks that have none). |
| `featureList.ts` | One line. |
| `world/forest.ts` | `Forest.boulders` and `Forest.sized(thing, k)`; a `Boulder`; each tree's, boulder's and fruit bush's matrix as planted is kept. `standAlone` draws a tree at its planted size times the gift's. |
| `world/food.ts` | `Food.resize`, `sizeOf`, `ripen`; `SMALL_BEARS`. A fruit off a small bush does not ripen meanwhile. |
| `home/woodcutting.ts` | A standing tree's thickness, size and blow height are read from the tree at each blow. `SIZED_WOOD`, `woodOf`. A falling tree keeps the size it fell at. A trunk's timbers and a timber's logs go by `sized`. `tree.felled`. |
| `world/level.ts` | `TreeInstance.sized` and `.felled`. |
| `gift/sizing.ts` | `HOLD_SHARE`. |

At their planted size nothing differs: `x / 1²`, `round(timbers × 1)` and two logs a timber are what was there.
`use-check.js` (`?trials&blind`): the log taken 20 of 20, the slime 23 of 23. `npm run check:creatures`: all
creatures move as they should. `size-review.js`: `faults: none`, with 549 things offered and none with a solid part
of the gift's, the level's 980 blockers unchanged. `size-gift.js`, `size-ends.js`, `size-build.js`, `size-does.js`
(`&only=log,way`): `notANumber: none`. `whole-body.js`: `whole` for all twelve acts. `npm run build` passes.

**`npm run check:frame`** ran to the end here (about nine minutes for each half, with no graphics chip). Light
quality: kept (485 draws of 500 at home, 1,786k triangles of 1,970k). Full quality: **over at the cave, 707 draws
of 700**. That was so before this step too (707 with the step's changes put aside). It came from the first night:
the five pebbles and three turnips laid at home are 17 small meshes, and cost 34 draws a frame even from the cave,
55 m off. They are now drawn only while he is within 40 m of where he starts (`LAID_SEEN`, `sizeGift.ts`): the cave
draws 673, home 529 as before. The whole check was not run again after that, only those two places counted.

### What was learned

- **Things laid at home were drawn from everywhere.** Seventeen small meshes cost 34 draws at the cave. Nobody had
  finished `check:frame` since they were laid.
- **The woods never stopped the camera.** See above. Anything meant to hide him from the lens has to be put in
  `level.cameraSolids` by whoever makes it.
- **A copy in a batch can be sized for nothing.** One matrix and `batch.dirty`. No object has to be made.
- **Three things read a tree's size, and each kept its own copy**: the wood target (`radius`, `scale`), the
  falling trunk (`tree.scale` at each frame of the fall), and the blocker. The first now reads the tree, the second
  keeps the size it fell at.
- **The woods' blockers stand on height 0**, whatever the land is under them. It is level there.
- **The task said 13 bushes and 46 boulders**; 12 and 42 are in the game (the outcrop and the water take some).

### What does not work yet

- **Nobody has seen any of it move.** Six stills, three looked at, from poor views: a thick trunk behind him, big
  berries at his shoulder. The pop of a tree 15 m tall has not been seen at all.
- **A tree nearly cut through, then made big, falls to one stroke and gives sixteen logs.** What was cut stays cut
  as a share of the trunk. It is cheap wood for a player who thinks of it. See the ideas.
- **A big tree's roots are 1.15 m out** and its neighbours stand 2.5 m off. Nothing stops two big trees
  overlapping, or a tree growing through a boulder. A body caught inside a thing that grows is eased out
  (`moveBody`); that was not measured here.
- **The shade painted under each tree** and the far pictures of the woods do not follow a tree's size.
- **Not offered:** stumps, old fallen trunks, saplings, the bushes with no fruit, the stones by the water, the
  outcrop's rock.
- **A bush has no solid part**, big or small. He walks through a bush 2.2 m high as through any bush.
- **A small tree's crown is at his head** (2 to 3 m tall). The lens dissolves it as it does any leaves.
- **The word is drawn 2.2 m up at most** over a tree, not over its top.
- **The first big tree a player fells stays big for good**, stump and all. Nothing shrinks a stump.
- **`npm run check:frame` was not run whole after the pebbles were hidden far off.** Two places were counted.
  Light quality at home has 15 draws to spare.
- **The journey to REACH 4** is 780 honest uses by the rules. Nothing here was tried at that length.

## The house in his pocket

Built 24 December 2026 (round 2, step 3). The owner's words: "he has the ability to [take] his home with him
always but in a magical way where he just 'release' the house and it would have [its] full size", and "Start with
one thing and later on you can do the full house." Every number is a first guess. Nobody has played it: an agent
cannot feel a key or see a house shrink.

### What the player does

- With REACH 6 he stands outside the house, within 3 m of its walls, facing it. A pale ring lies round it.
- **Z** folds it up. It swells a twentieth, as a breath drawn, then goes down to a toy of 23 cm in 1.2 seconds and
  rises to his right shoulder. The word and the sound are the gift's own for smaller. The toy rides there, turning
  slowly. His hands stay free: he can carry a log, strike and roll with it.
- Where it stood is bare earth. Nothing stops him there. The old fence stays: it is the yard's.
- While he carries it and aims at nothing nearer, an outline of its ground lies on the ground ahead: the plot, the
  walls inside it, and a sill before the door, so that he sees which way the door will be. It is pale where the
  house fits and red where it does not.
- **X** where it is pale sets it down. It grows to its size in 0.9 s, passes it by 7%, and settles. Where it is
  red, X is refused with the gift's word and sound, and nothing happens to him.
- Released within 0.9 m of where it was first built, it stands exactly there again.

### Short of the REACH

| REACH | Aiming at the house | Z |
|---|---|---|
| under 4 | It is not offered. No ring. | Nothing. |
| 4 | Red ring. | `refused`: it shudders down to 0.81 and is back in 0.65 s. He staggers 0.9 s. No health lost. |
| 5 | Amber ring. | `overreach`: it shrinks to 0.34, holds a moment, and stands again after 1.55 s. He staggers 0.5 s. |
| 6 | Pale ring. | It folds. |

Under 4 it is left out on purpose (`FROM_REACH`). He lives beside the house. A red ring round it every time he
came home, for the 1,400 uses before REACH 4, would be noise. The land is left out the same way until REACH 3.

He must be outside its walls. Indoors he aims at what is in the room, as before. X on the standing house is refused:
there is no big house.

### What goes with it, and what stays

Goes (`PLOT` in `house.ts`: 5.6 m by 4.5 m, from the workbench in the west to the wall in the east, and 1 m before
the door):

- The walls, roof, door (hung, or leaning by the wall), bed, fire and its light.
- The workbench and the chopping block, and the axe if it is still in the block.
- The three books on their shelf. The ladder, on the bench or against the roof.
- Every log and branch put into a step, and the faint shapes of the steps to come.
- Things made from a book whose middle is on the plot, finished or half made (`builds.lift`).

Stays:

- The old fence (`yard.glb`). It was a child of the house's object. It is now the level's, at `HOUSE`.
- Loose things lying in the room (a log on the floor). A door or ladder he dropped outside the plot.
- **Things built small and grown (`smallBuild.ts`).** A stool grown in the room stayed on the bare earth until
  round 3. Now it goes with the house; a toy not yet grown still stays.

### How it is done

`level.ts` has a second place beside `HOUSE`: **`HOUSE_AT`** (`x`, `z`, `away`). `HOUSE` is where the house was
first built, and the yard, the clearing and the animals' homes still go by it. `HOUSE_AT` is where the house
stands now. What goes with the house reads `HOUSE_AT`.

`house.ts` gained five things on `House`:

| | |
|---|---|
| `model` | The whole house as one object. |
| `takeAway()` | Takes its blockers and usables out of the level, lifts what is made on its plot, and moves every loose part of it (logs put in, ghosts, the leaning door, the ladder, the axe) into `model` where they are (`attach`). From then `model` is the caller's to scale and move. Returns the counts. |
| `setDown(x, z)` | Puts blockers and usables back, moved by the difference. Moves the places of every step, `LADDER`, and `HOUSE_AT`. |
| `settle()` | Called with `model` at its true size at the place: hands the loose parts back to the level and sets each exactly on its place. |
| `keepPlace()` | Keeps `{ x, z, away }` under `spire.house.place.v1`. |

Also `loaded`, `away`, `busy` (a part is in his hands or on its way home, or he is choosing a place to build) and
`keptAway`. Between `takeAway` and `settle`, `house.update` does nothing to the house but flicker its fire.

`houseGift.ts` offers the house to `sizeGift.ts` as one more thing (`giftOffers().offer`). So the aim, the ring, the
keys, the word, the sound, the stagger, the training and the first-time experience are the gift's own code. What is
the house's own:

- **It does not run on HOLD.** When the gift answers `done`, the feature calls `gift.keep('house')` at once. The
  change is forgotten and the fold is the house's own from there. Folded, it stays folded. It does not count
  against COUNT either. **This is a choice the owner has not made.** The other way: it snaps back to where it stood
  when the hold runs out, until HOLD is at its top.
- **It is shrunk twenty times, not 2.5.** The gift's pop passes its size by 18% of the way in ratio. Over twenty
  times that is a house 1.7 times its size (measured on the first run: 1.703). So it has its own curves,
  `foldScale` and `growScale`: 7% past, measured 1.07.
- **Growing is a matter of where.** `before('big')` asks `fits` and refuses without asking the gift.
- Asked past his reach, the house is truly taken out of the level for the moment it shudders (13 blockers gone for
  0.65 s or 1.55 s) and set down where it was. One path for everything. He staggers away meanwhile, and walks after.

### Where it fits

`fits(x, z)`, for the middle of its floor. All must hold over the plot:

- He does not stand on it (30 cm to spare).
- Inside the woods: 47 m from their middle at most.
- Level: the land within 6 cm of the height of the woods' floor at 195 points. The house has no slope in it.
- 40 cm from water. Not in the outcrop's rock.
- No blocker of the level touches the plot (trees, stumps, boulders, the fence, made things, the test things).
- No tree, no fruit bush, no animal on it.

Its near edge is laid 1 m ahead of him. **The house is not turned** (until round 3: a house whose repairs are all
done is now set down by quarter turns, its door toward him). Its door is to the south wherever it stands.
"Facing him" is true only when he faces north. The walls are boxes along x and z, and so are the camera's cut-away
and every step's place. Turning by quarter turns would touch all of them.

### Every place that assumed the house is at `HOUSE`

| Where | What | Follows? |
|---|---|---|
| `house.ts` `cx`, `cz` | walls, door, bed, fire, bench, steps, ghosts, cut-away, warmth, status | Yes. They are variables now. |
| `house.ts` `LADDER` | the climb in `game.ts` reads it each frame | Yes. `setDown` moves it. |
| `house.ts` yard | the old fence and its blockers | Stays, on purpose. |
| `builds.ts` `fits` | nothing built in the doorway | Yes (`HOUSE_AT`; no doorway while away). |
| `builds.ts` `stock` | wood within 45 m of the house is his | Yes. Folded: of where it last stood. |
| `builds.ts` shelf | the books' usables | Yes: moved with the house's usables. |
| `builds.ts` sites | things made on the plot | Yes (`lift`, `setDown`). |
| `smallBuild.ts` bench | a toy is built on the workbench | Yes (`HOUSE_AT`; no bench while away). |
| `smallBuild.ts` things | toys and grown things in the room | **No.** They stay. |
| `game.ts` `surfaceAt` | footsteps sound of earth indoors | **No**, and left so: `game.ts` was not touched. At its first place the bare earth still sounds of earth, which is right. In a new place his steps indoors sound of grass, which the floor there is. |
| `game.ts` creatures | `createSlimes(level, HOUSE, ...)`: where herds live | Stays, on purpose: they live round the yard. |
| `forest.ts` `trodden`, dabs, yard bushes and saplings | bare painted ground and no undergrowth under the house | **No**, until round 3: the low growth is now cleared under it where it stands and comes back where it stood (`forest.clearGround`). The painted earth stays in the yard. |
| `groundCover.ts` `indoors` | no small cover indoors | **No.** The same. |
| `outcropPlace.ts` `HOUSE_DOOR` | which way he looks coming out of the cave | Stays. |
| `level.ts` `placeName`, `spawn` | "Home" is the yard; he starts in the yard | Stays. |
| rain | anything that casts a shadow keeps it off | Should follow by itself. Not looked at. |

Two patches of earth are drawn by the feature: one on the yard whenever the house does not stand there, one under
the house wherever else it stands (and where it was last taken from). They are 3 cm over the land and hide only
what is lower.

### Kept in the browser

`spire.house.place.v1`: `{ x, z, away }`. Written when a fold begins and when a release begins. Read by
`createHouse` before anything is built, so the house is made where it stands. `away: true`: it is made where it
was taken from and folded at once on the first frame, with no pop, if his REACH still covers the house (with the
training lost from the browser it stands where it was taken from: "The second review"). A place that is no number, or over 50 m from the
woods' middle, is read as never moved. `forgetHouse` (`?fresh`) removes the key. Things made on the plot are kept
by `builds.ts` as before, where they stand, also while lifted.

`?houseat=x,z` starts with the house at a place, and `?houseat=x,z,away` folded up from there, with nothing kept.
That is how a reload is tried: `play` cannot reload a page.

In a lab or check that is `alone` (`?lab`), there is no gift: a house kept folded stands where it was taken from.

### Raising training for a check

`__GAME__.features.gift.gift.train({ reach: 6 })` (it was there since step 1; it also keeps it). Put back what was
kept when done, as every run here does.

### The check

```bash
npm run play -- "?fair&blind" run=scripts/runs/size-house.js size=160x100
```

About a minute. The animals are held still (`&animals` lets them move). `&pics` with `size=640x400` takes `scratch/shots/house_gone.jpg`, `house_toy.jpg` and
`house_moved.jpg`. He is walked by the W key and Z, X and G go through the window. What it printed:

| Step | Result |
|---|---|
| The level at the start, with a stool made in the room | 66 surfaces, 978 blockers, 5 usables |
| As it stands | stopped at the back wall 1.98 m from the middle; in by the door; stopped at the front wall; a log has its place in the wall; 3 books; ladder 1.55, 2.59 from the middle |
| REACH 0 and 3 | not offered, no ring, Z does nothing |
| REACH 4 | red ring 3.06 m; `refused`; smallest 0.806; standing again after 0.65 s; staggers 0.9 s; 0 health; walks after |
| REACH 5 | amber ring; `overreach`; smallest 0.34; standing after 1.55 s; staggers 0.5 s; 0 health; walks after |
| X on the standing house | refused; scale 1 |
| **The fold**, REACH 6 | pale ring; `done`; **1.2 s**; smallest on the way 0.05; toy 23.3 cm across, 0.43 m from him, 1.34 m up; word and sound `shrink`/`sizeShrink` |
| What left the level | **0 surfaces** (the house has none: its floor is the land), **13 blockers** (12 of the house, 1 the stool), **5 usables** (the door, the axe, three books), 1 thing made, 42 objects gathered. Level then: 66, 965, 0. No seat left. No place for a log there. |
| Where it stood | he walked 5.68 m through where both walls were, to 1.06 m past the back wall. The fence still stops him. Kept: `{"x":-150,"z":-6,"away":true}` |
| Carried | 24.73 m walked to a place 25.32 m off, on the old track. The toy never more than 0.45 m from him, 1.32 to 1.36 m up. Nothing in his arms. |
| The outline | facing south: red (`something stands there`). Facing north: pale. |
| **The release** | `done`; **1.2 s**; biggest on the way 1.07; scale 1 exactly; at -125.02, -1.82 as aimed, 25.33 m from where it stood; word and sound `grow`/`sizeGrow`; the door faces him |
| What rejoined | 0 surfaces, 13 blockers, 5 usables, 1 thing made, 42 objects. The level's counts as before the fold. |
| Where it is now | the same six answers as where it first stood, to the centimetre |
| Inside | in by the door; the stool 0.9, -0.1 from the middle as before; hips 0.80 m standing, **0.53 m seated**, 0.16 m from the seat's middle, 0.83 m up again |
| Where it first stood | no place for a log; still walked through |
| Kept | `{"x":-125.018...,"z":-1.816...,"away":false}`; read back the same; four kinds of rubbish read as never moved; the stool kept 0.9, -0.1 from the new middle |
| Folded again and released at its first place | snapped to -150, -6 exactly (0 m off); counts as before; both patches gone; the six answers the same |
| `&houseat=-125,-2` (a start, as a reload) | stands there; the six answers the same; walked through its first place |
| `&houseat=-150,-6,away` (a start while carried) | `folded` on the first frame, 0.43 m from him; 12 blockers and 5 usables out; X at the track: `done`, standing, all back |
| `notANumber` | none |

After it, with the house not moved: `npm run build` passed. `whole-body.js`: `whole` for all twelve acts.
`check:uses` (`?trials&blind`): log 20 of 20, slime 23 of 23. `size-build.js`: `notANumber: none`, and the second
toy still built on the bench. `size-gift.js`, `size-ends.js`, `size-land.js`: `none`.
`check=verify:ladder` (the climb reads `LADDER`) says the same one thing before and after this change: right forearm
and hand 3.2 cm in the ladder at 2.00 s.

Seen in three stills only: the bare earth inside the fence, the toy as a dark speck by his head, and the house on
the track with ferns against its walls and a boar walking past.

### What was learned

- **Nearly all of the house was already in one object.** Only what is put in by hand lies loose in the level.
  `attach` moves those in and out with no sums. That is why this took one night.
- **A boar can take the aim from the house.** Twice in eight runs a Z that should have folded the house did not.
  The second time the run printed why: `boar 8` stood nearer, was aimed at, and was made small. The aim takes the
  nearest thing ahead, and a boar lives 8 m from where the run sets the house down. Once more it charged him and
  he would not turn from it. The run now holds the animals still, as `use-check.js` does with `&still`
  (`&animals` lets them go). In play the ring says which thing a key will change; a player will still be surprised
  now and then, and a house set down beside a boar's home is a house with a boar at the door.
- **A short step does not always turn him.** The run turns him by 0.12 s of W. Once in four runs that left him
  facing west, the outline lay on trees, and X was refused. The run now steps until he faces the way (the feature
  says which way he faces, in `state()`).
- **The toy is small and dark.** At 23 cm by his shoulder it is a speck in the game's camera. The fire's light
  rides with it, undimmed.

### What does not work yet

- **The house is not turned.** The door is always to the south.
- **Grass and ferns in the room** in a new place, and bare painted ground left in the yard. The woods' cover is
  planted once.
- **Things built small and grown do not go with it.** Nor loose things in the room.
- **HOLD and COUNT are not asked.** See above: the owner's to decide.
- **Footsteps indoors** sound of grass in a new place.
- **Nobody has seen it move.** No film: `npm run film` has no scene for it.
- **An animal can walk onto the plot during the 1.2 s** and be walled in. He cannot: the walls are in from the
  first frame, and he stands a metre off.
- **The camera** was not measured against the house in a new place (`camera-walls.js` is the cave's). The cut-away
  goes by `cx`, `cz` and should follow.
- **A blow, a roll or a fall while it rides** was not tried. The toy follows his body's place, not his shoulder
  bone: thrown down, it will float where his shoulder was.
- `check:frame` and `?verify` whole were not run. The outline and the patches are three draws at most, none with
  the house at home and standing.

## The journey, shown

Round 2, step 4, 24 December 2026 (`src/game/gift/journey.ts`, `src/game/gift/roomGift.ts`). From
[game-plan.md](game-plan.md), "An anime you control": a first is drawn large, once, and nothing has to be read.
Every number is a first guess. Nobody has played it.

### The pictures and films to look at

Kept in the repository, small:

| | |
|---|---|
| ![The seven cards](size-gift/cards.jpg) | The seven cards, as drawn. |
| ![The page](size-gift/page.jpg) | The page (V) at three moments: after the first pebble, at living things, at the end. |
| ![A pebble](size-gift/pebble.jpg) | A pebble before and big. Only the ring says which pebble is his. |
| ![A slime](size-gift/slime.jpg) | A slime before, big, and back. |
| ![A stool](size-gift/stool.jpg) | A stool built small, grown, the two stools folded at his shoulder, and set down. |
| ![The house](size-gift/house.jpg) | The house standing, folding, in his pocket, released 25 m off, and the room indoors. |

In `scratch/` (not in git; made again by the commands below):

- Films, each at speed and then slowly, 640 by 420, for a phone: `scratch/films/gift_pebble.mp4` (the first
  press, POP!, the card, PIP!), `gift_slime.mp4` (grown, held, SNAP!), `gift_stool.mp4` (the parts fly together,
  the toy grows), `gift_house.mp4` (folded up, at his shoulder, released). Each has a sheet of stills beside it
  (`gift_pebble.jpg` and so on).
- Sheets: `scratch/shots/journey_card_sheet.jpg`, `journey_page.jpg`, `journey_a_pebble_sheet.jpg`,
  `journey_b_slime_sheet.jpg`, `journey_c_stool_sheet.jpg`, `journey_d_house_sheet.jpg`.

```bash
npm run film -- gift_pebble gift_slime gift_stool gift_house
```

```bash
npm run play -- "?fair&blind&pics" run=scripts/runs/size-journey.js size=480x300
```

The films took about eight minutes for the four with no graphics chip. In them the impact words and the card are laid
over each frame by `film.js` (they are drawn by the page, not in the 3D picture, and a film is the 3D picture).

### The seven steps

| Step | REACH | Its card says | Reached when |
|---|---|---|---|
| a pebble | 0 | PEBBLE! | the gift first changes anything |
| things for the hand | 1 | IN HAND! | his REACH covers it |
| furniture | 2 | FURNITURE! | the same |
| living things | 3 | ALIVE! | the same |
| the land | 4 | THE LAND! | the same |
| a room | 5 | A ROOM! | the same |
| the house | 6 | HOME! | the same |

The pebble's class is his from the start, so its step is the first use. Every other step is the frame his REACH
passes a whole number.

### The card

- 0.55 s after the step is gained (so the pop that earned it is seen first), the picture is held still for 1.3 s and
  the card lands over it: from large, past its size, settled, as the impact words land. It stays 2.5 s in all and
  fades over the last 0.4 s. Play goes on under the last 1.2 s of it.
- **Held still is the game's own hit-stop.** `World` gained one field, `holdStill(seconds)`, and `game.ts` one line
  that fills it with the freeze a heavy hit uses. The hero, the animals, the wood and the gift's own pops wait.
  Keys pressed meanwhile are kept, as in any freeze. No animal can strike him under a card.
- The card is drawn on a canvas in code (`drawCard`): the thing small on his open hand, three strokes, the thing big
  on a ground line with a burst behind it, and one or two words in the impact lettering (Bangers). No sentence.
  The words are decoration: the picture says it.
- Shown once for a browser: `spire.journey.v1` keeps `{ done: [0, 1, ...] }`. `?fresh` forgets it. Rubbish there
  is read as nothing shown.
- **A browser that was trained before the cards existed gets no cards for what it already has.** On the first
  frame, steps his REACH already covers are noted without a card. A card is for the moment it happens.
- Several steps at once (only a script does that) draw the furthest one.
- Each step is told: `happenings.tell({ kind: 'first', what: 'The gift reaches furniture' })`. The reader gives its
  15 experience for each, once. (`sizeGift.ts` still tells `sized a pebble` and the like the first time a class is
  really sized. That is another first.)
- The sound is the pick-up note. It has no sound of its own yet.

### The page

- **V** opens it (free in `input.ts`, `TRY_KEYS` and every feature). On a touch screen a button, ◔, in the row with
  － and ＋ (`KEY_BUTTONS`, `touchControls.ts`).
- Seven tiles in a row. A step reached: its picture in colour, framed in its colour. The next one: its shape in
  grey, in a dashed frame. Those after: a dot. No word on it.
- It holds the controls while open (`holdsControls`): he stands, the gift's keys do nothing, Esc does not pause.
  Esc, V again, or a touch anywhere closes it.

### A room in his pocket

The sixth step had nothing in it. Now it has, in the cheapest honest way found:

- **A room is the furniture he made and grew that stands together**: two or more pieces built small and grown
  (`smallBuild.ts`) within 3.5 m of him, eight at most.
- **Aiming:** each piece is still aimed at by itself from beside it. Standing among them and facing their middle,
  he aims at the room: the gift's small ring lies at the middle and a wide ring goes round them all. Pale within his
  reach, red short of it.
- **Z** at REACH 5 folds them up in 0.9 s: each rises, shrinks to 0.14 of its size, and goes to his **left**
  shoulder (the house rides at his right). They keep how they stood to one another, huddled.
- Carrying it, a ring lies ahead for each piece, 0.9 m past him: pale where all fit, red where one does not.
  **X** sets them down in 0.9 s, as they stood to one another. X where it is red is refused, with the gift's word
  and sound.
- **Short of the REACH** it is as the house: under 4 not offered; at 4 it is one class past, so the pieces shrink
  where they stand, hold a moment, snap back, and he staggers.
- **It does not run on HOLD**, as the house does not: folded, it stays folded (`gift.keep`). The owner has not
  decided this for either.
- **With the house:** this is how furniture made the new way moves house. Fold the room, fold the house, walk,
  release the house (it is the further of the two ahead, and aimed at first), go in, release the room. The run does
  exactly that.
- **Kept:** a piece folded up is still kept in the browser where it stood (`spire.smallbuilds.v1`). A page left
  with a room in his pocket finds the furniture where it was taken from. Nothing is lost.

`smallBuild.ts` gained `madeRooms()` for this: `grown()`, `lift(id)`, `object(id)`, `roomAt(id, x, z)`,
`setDown(id, x, z)`. A lifted piece is out of the level (its box, its seat, its place in what is counted) until it
is set down.

Not in a room: things made the old way (`builds.ts`), the workbench (it is the house's), toys not yet grown, and
anything not made by him.

### The check

```bash
npm run play -- "?fair&blind" run=scripts/runs/size-journey.js size=160x100
```

About 25 seconds. It always saves the two sheets of cards and page. `&pics` (with `size=480x300`, some four
minutes) takes the game's pictures too. The animals are held still; the slime being sized is moved on by its own
update. It puts back what the browser kept. It ends with `faults` and `notANumber`, which must both be `none`.

Honest uses are presses of the real keys by a hero the script stands beside each thing. Where a step takes more
than a minute of game time the script sets his REACH (`gift.train`) and says so. What it printed:

| Step | How his REACH was raised | Honest uses | Game time | Its card | One use of the new class |
|---|---|---|---|---|---|
| a pebble | the first press of X at a pebble | 1 | 3.8 s | at 1.5 s; the picture stood still 1.3 s | `done`, the pebble at 2.2 |
| things for the hand | honest: 5 more presses, on the five pebbles in turn | 6 in all | 9.2 s | at 9.5 s; 1.3 s | a turnip: `done`, 2.2 |
| furniture | by the script (150 uses by the rules) | 0 | 8.1 s | at 14.7 s; 1.3 s | a stool built small by C in 3.57 s (17 cm), grown by X: the thing itself, 43 cm, a seat |
| living things | by the script (240) | 0 | 5.7 s | at 22.7 s; 1.3 s | a slime: `done`, 2.2, 319 kg, body 0.67 m; said to hold 1.66 s; normal again 2.25 s after the press; words `grow`, `snap` |
| the land | by the script (384) | 0 | 4 s | at 28.5 s; 1.3 s | a boulder: `done`, 1.2 m across to 2.64 m, holds 2.43 s |
| a room | by the script (614) | 0 | 20.5 s | at 43.5 s; 1.3 s | see below |
| the house | by the script (983) | 0 | 36.6 s | at 53.6 s; 1.3 s | see below |
| **all of it** | | **7 honest**, 2,371 stood for by the script | **89.6 s** | 7 cards, each once | |

The room (two stools 1.71 m apart):

- At REACH 4: aimed at as `room`, one class past, the wide ring red. Z: `overreach`. Standing again after 1.72 s,
  both stools as they were.
- At REACH 5: the wide ring pale. Z: `done`, folded in 0.9 s. Each piece at 0.14 of its size, 0.35 and 0.46 m from
  him, 1.3 m up. 2 blockers and 2 seats left the level.
- Carried to the nearest place 5 m off where both fit. Two rings ahead, pale. X: `done`, set down in 0.9 s, 4.97 m
  from where they stood, still 1.712 m apart. Blockers, seats and the count of stools made: as before the fold.

The house, with the room in his other pocket:

- The room folded first (`done`). Then Z at the house: `done`, folded in 1.18 s, a toy 23.5 cm across.
- 25.13 m walked. With both folded the house is what he aims at first. X: `done`, standing after 1.18 s at
  -125.01, -1.82, which is 25.34 m from where it stood.
- In by the door. Facing east the two rings were pale at once. X: `done`. Both stools indoors, 2 seats.

Then:

| | |
|---|---|
| Cards shown | 1 each, seven in all |
| Trained down to 0 and up to 6 again | no card more |
| Kept in the browser | `{"done":[0,1,2,3,4,5,6]}`; read again: the seven |
| Five kinds of rubbish in the store | read as nothing shown (and `[9,-1,"a",2.5,3]` as step 3 alone) |
| The reader heard | 7 firsts |
| V | the page opens: 7 tiles, all `done` |
| W held 0.6 s with it open | moved 0 m; X asked nothing of the gift |
| Esc | closes it; the game is not paused; W then moves him 0.58 m |
| V, V | opens and closes |
| A touch on the page | closes it |
| The touch button | not on the screen of this run; run again with `"?fair&blind&touch"`: there, and `faults: none` |
| `faults`, `notANumber` | none, none |

After it: `npm run build` passed. `whole-body.js`: `whole` for all twelve acts. `size-review.js`, `size-ends.js`,
`size-land.js`: `faults: none`. `size-gift.js`, `size-house.js`, `size-build.js`, `size-does.js` (`&only=log,way`):
`notANumber: none`.

### What was touched outside `src/game/gift/`

| File | What |
|---|---|
| `game.ts` | **1 line**: `holdStill: (seconds) => freeze(seconds),` where `world` is built. |
| `features.ts` | **1 field of `World`**: `holdStill(seconds)`. |
| `featureList.ts` | Two lines: `roomGiftFeature`, `journeyFeature`. |
| `touchControls.ts` | One more button in `KEY_BUTTONS` (◔, the V key). |
| `scripts/runs/film.js` | Four scenes, and the page's drawn words and card laid over the frames of scenes named `gift_`. |
| `scripts/runs/size-*.js` (seven) | One line each: `g.features.journey?.quiet()`. See below. |

### What was learned

- **A card breaks every timed check of the gift.** The first run of `size-review.js` and `size-ends.js` after the
  card was made failed: "a log let go of left something behind", "a hold ran out with no snap". Each begins
  untrained in a new browser, so its first press earned the pebble's card, and the card held the gift still for
  1.3 s in the middle of what was being timed. `journey.quiet()` turns the journey off for a check; the seven
  `size-*.js` runs call it. **Any new check that times the gift from untrained must call it too.**
- **The impact words and the card are not in the 3D picture**, so `shot()` and a film do not show them. `film.js`
  lays them over. `screen=name` shows them in a still.
- **A feature can hold the picture still honestly only through the game's freeze.** Holding the controls alone
  (`holdsControls`) would have left him standing while a boar came on.
- **Held still, a slime is not drawn at its size.** The run holds the animals still by replacing their herd's
  update; a slime draws by its own update. The one being sized is moved on by `update(dt, level)`, with no mind.
- **The pebble cannot be seen in its own film until it is big.** It is one grey stone among the ground's own.
  This was known; the film makes it plain.
- **A toy at his shoulder is small in any picture.** The stools ride 6 cm high. The house's toy is 23 cm. In the
  house's film, taken from 10 m, the toy cannot be seen at all; the bare earth and the house coming back can.

### What does not work yet

- **Nobody has played it.** The films and sheets are the first time any of the gift has been seen moving, and an
  agent saw them only as rows of stills.
- **The hand on the cards is rough.** It reads as a hand under the thing; it is not a good drawing.
- **The card has no sound of its own**, and the page opens with none.
- **A room is only furniture built small and grown.** The old way's furniture, the workbench and loose things are
  not part of it. And no part of the game yet makes the parts to build small (see "From step 4" below).
- **Standing among his furniture at REACH 4 or more, the room takes the aim** when he faces its middle. To size one
  piece he must stand beside that piece.
- **The pieces go through whatever is between** on their way to his shoulder and back, walls included.
- **In a narrow room he must turn until the rings are pale.** In the run, east fitted at once in the house.
- **The bundle follows his body's place**, not his shoulder bone, as the house's toy does.
- **The journey itself is still 2,371 uses by the rules** (7 hours for a busy player). The cards do not change that.
  Whether seven cards over seven hours is the right pace is the owner's to feel.
- **Not run:** `npm run check:frame` (the room adds nine ring meshes, hidden unless aimed at, and the page and card
  are HTML), `?verify` whole, the touch button on a real phone.

## The second review

24 December 2026, after the loose ends, the land, the house and the journey: the diff since the first review read
whole (`git diff 0c3afa1 -- src scripts`), and every check run again.

```bash
npm run play -- "?fair&trials&blind" run=scripts/runs/size-recheck.js size=160x100
```

About fifteen seconds. It ends with `faults` and `notANumber`, which must be `none`. It asks two things:

- **A refusal is no first use.** Untrained, a boulder (four classes past him) is asked to be big: `refused`. The
  journey must count no step and draw no card. Then a pebble: step 0, one card.
- **Saves that cannot be read**, every key the gift keeps: 8 kinds of rubbish under `spire.gift.v1` (each reads
  as the start; all 99 reads as 6, 10, 6), 8 under `spire.house.place.v1` (each reads as never moved), 4 under
  `spire.journey.v1` (only whole steps 0 to 6 are kept), 5 under `spire.smallbuilds.v1` (nothing made).

What it found, and what was mended:

- **The first card was drawn for a refusal.** `journey.ts` took any change that reached its size for the first
  use. A refused change also "reaches its size": a fifth of the way, for no time. So a new player who first
  pressed X at a stool got PEBBLE! and the picture held still, with nothing sized. Before: 1 step, 1 card after
  the refusal. Now: 0 and 0, and the card comes with the first thing that holds.
- **A house kept folded could be lost for good.** Folded, X asks the gift for a thing of class `house`. With
  REACH under 6 that is refused, every time (tried three times: `refused`, still `folded`). REACH never goes down
  in play, but the training and the house's place are two keys: with `spire.gift.v1` lost or unwritten and
  `spire.house.place.v1` saying `away`, the house would be folded on the first frame and never stand again.
  Now it is folded at the start only if his REACH covers it. If not, it stands where it was taken from and that
  is what is kept. `?houseat=x,z,away` still folds it whatever he has trained: it is a trial.
  **Not tried as a reload** (`play` cannot reload a page): the build passes, and `size-house.js` with
  `&houseat=-150,-6,away` answers as before.
- **A list was made every frame with the gift unused**: `roomGift.ts` emptied its list of pieces by making a new
  one, each frame he stood free. Short of REACH 4 nothing is made now.

Run again after the mending, all `none`: `size-gift`, `size-does`, `size-ends`, `size-review`, `size-build`,
`size-house` (also with `&houseat=-150,-6,away`), `size-journey`, `size-land`, `size-lab`. `npm run build` and
`npm run check:creatures` pass. `whole-body.js`: 12 of 12 whole.

At normal size, by reading: a creature's `scale` is now `made * grown` with `grown` 1, exact. `locomotionFor` times
1. `takeBlow` is as before for a blow that is not `quiet`. Woodcutting divides a bite by 1, rounds a whole number of
timbers, and adds 0 across; the taper of a trunk's timbers is `0.14 * i * n / n`, which can differ from `0.14 * i`
in the last binary place. The old fence is put in the level at `HOUSE` and no longer in the house's group: the
same place while the house has not moved.

What it found and did not mend (all of these were mended in round 3, step 1, but the room set down, which now keeps
its places; see [Round 3](#round-3-the-cost-of-the-gift-unused-and-what-the-second-review-left)):

- **Asked past his reach, the house leaves the level for the moment it shrinks** (up to 4 s at REACH 5, and he
  staggers only 0.5 s). He, or an animal, can walk onto its floor, and the walls come back round or onto them.
  `fits` is not asked for the way back.
- **A folded room has the same lock as the house had**, but is not kept: a reload puts the furniture back.
- **With REACH 3 or more, every frame costs more with the gift unused**: the aim goes through some 530 parts of the land
  (a distance each), and from REACH 4 `roomGift.ts` makes four or five small lists a frame (`grown`, filter, sort)
  when two grown things exist. Carrying the folded house, `fits` is asked twice a frame while it is aimed at: 195
  places of land, every blocker and every tree. None was measured on a phone.
- **`Sizeables.update` asks the gift for every thing every frame**: 17 things in the first review, about 570 now
  with the land. A look-up each. Not measured; a list of the things changed would end it.
- **The house counts against COUNT for one frame** when it is folded: with as many things held as he can hold, the
  oldest is let go.
- **A tree felled while it pops back** keeps the size it had that frame (1.6, say), for good.
- **A room set down** is asked for room when X is pressed, and stands 0.9 s later: he can have walked there.
- Also still true from the steps' own lists: a tree nearly cut through and then made big gives 16 logs for one
  stroke; `check:frame` was not run whole after the pebbles were hidden far from home.

## Round 3: the cost of the gift unused, and what the second review left

Round 3, step 1, 24 December 2026. Every number of feel is still a guess: nobody has played any of this.

```bash
npm run play -- "?fair&blind&cost" run=scripts/runs/size-cost.js size=160x100
```

```bash
npm run play -- "?fair&blind" run=scripts/runs/size-round3.js size=160x100
```

The first takes some 20 seconds and prints microseconds a frame. The second takes about a minute
(`&only=count,solid,room,tree,turn`; `&pics` with `size=960x540` takes three pictures) and ends with `faults` and
`notANumber`, which must both be `none`.

### The cost of the gift unused

**How it is measured.** `?cost` makes `makeFeatures` (`features.ts`) time every feature's `update`:
`featureCost` holds milliseconds and frames by name. Nothing is timed without the switch. `size-cost.js` sets the
counters to 0, plays 1,200 frames of standing still, and divides. A page's clock is coarse (0.1 ms), so one frame
says nothing; 1,200 agree to some 2 microseconds from run to run. It is the processor of this container, with no
graphics chip and nothing drawn (`?blind`): a whole frame of the game is about 950 microseconds here. A phone is
several times slower. The numbers are for setting two versions side by side, not for a budget.

Microseconds a frame in the `update` of the gift's seven features together, before and after, the same run on the
same machine with nothing else running (before: the files of commit 1b30797 with only the timer added):

| State | Before | After | What was costing |
|---|---|---|---|
| untrained, at home, nothing sized | 58.7 | 36.8 | `gift`: 19.2 to 1.3 |
| REACH 6 at home, nothing sized | 137.2 | 40.8 | `sizeGift`: 103.5 to 29.4 |
| REACH 6 in the woods, a tree aimed at | 138.6 | 37.9 | the same |
| REACH 6 beside two grown stools (a room aimed at) | 137.0 | 52.2 | and `roomGift`: 8.3 to 3.9 |
| REACH 6, a pebble, a turnip, a boulder and a tree held big | 152.0 | 56.6 | |
| REACH 6, the house folded, its outline ahead | 238.6 | 60.9 | `houseGift`: 110.2 to 12.9 |

By feature, untrained at home, after: `gift` 1.3, `sizeGift` 23.8, `smallBuild` 5.9, `landGift` 0.3, `houseGift` 3.1,
`roomGift` 1.8, `journey` 0.5.

What was mended:

- **`Sizeables.update` asked every thing its scale every frame**: 550 look-ups with the land. It now keeps a set
  of the things the gift has changed, and looks at those alone. With nothing changed it does nothing. A thing let
  go of is told to be normal once, and then forgotten (a felled tree, which will not be, was told sixty times a
  second for ever). `Gift.changing` and `Gift.changed()` say what is changed with nothing made.
- **The aim weighed every thing offered**: 550 a frame, 530 of them trees, boulders and bushes that never move.
  A thing offered as `still` (`GiftOffers.offer`, `more.still`) is now kept by the square of ground it stands on
  (5 m squares, `CELL`). The aim weighs the things that roam (17 at home: pebbles, turnips, the log, the animals,
  the house, the room) and the still things of the few squares within his aim. **Weighed a frame: 550 before; 20
  at home, 29 in the woods, 46 by a boulder made big.** `sizeGift.counts()` says so.
- **Solid parts were looked for among all 550.** Those with one (some 20) are a list of their own.
- **Whether a thing of the level is still there** was asked by looking through the level's list for each; a set is
  filled once a frame.
- **`fits()` was asked 60 times a second while the house was carried and aimed at** (once a frame for the outline's
  colour: 195 heights of the land, every blocker, every tree). The answer is now kept while the place ahead has not
  moved, for a quarter of a second at most (`FITS_FOR`: an animal can walk on). **Asked 3.9 times a second.** X asks
  afresh. (The second review said twice a frame. It was once: the aim asks only where the place is.)
- **The room's lists** (`grown`, filter, sort) were made every frame from REACH 4 with two grown things. They are
  made when he has moved 3 cm, when the count of grown things changes, or after 0.3 s. `MadeRooms.grownCount()`
  counts with nothing made.

What is left: `sizeGift` at 24 microseconds with the gift unused. By reading, it is the keeping in step with the
level's things and every animal (some 30 look-ups a frame), the 20 things weighed, and the ring and the dots. It
could be done four times a second and not sixty; a log cut from a tree would then be offered a quarter of a
second late. Not done.

**What a frame draws** (`npm run check:frame`, the whole of it, before any change of this step): light quality
kept, home 486 draws of 500 and 1,785k triangles of 1,970k, the pool 289, the woods 179, the cave 342. Full quality
kept too: home 528 draws of 700, the pool 509 and 3,993k triangles of 4,400k, the woods 296, the cave 673. This is
the first time the whole check has finished since the gift was begun. It took over an hour here, with other runs
beside it. The step adds two sprites (the lights round the toys), drawn only while something is folded up.

Run whole again after the step (38 minutes, with a film and three checks beside it): **both kept, and the same to
the draw** at home, the pool and the cave in both qualities (486, 289, 342; 528, 509, 673). The woods drew 179 and
303 (296 before: the animals there are not where they were).

### Past his reach, the house keeps its walls

Asked at REACH 4 or 5 the house shrinks for a moment or shudders, and stands again where it stood. Until now it
left the level for that time (up to 4 s), and he or an animal could walk onto its floor and be walled in.

`house.takeAway(solid)` and `builds.lift(inside, solid)`: with `solid`, nothing that stops a body leaves the level.
The house is still gathered into one object, so that all of it shrinks together. The things built small and grown
that stand in it shudder with it and are put back exactly.

Printed (REACH 5, Z from behind the back wall, then W held at the wall until it stood again): `overreach`; smallest
0.34 of its size; 4.67 s; **979 blockers before, never fewer meanwhile, 979 after**; he came no nearer than 0.34 m
short of the wall's line.

### A folded room is never lost

A folded room was not kept in the browser, so a reload put the furniture back. But in one sitting, a room folded
and his REACH then under 5 (training lost or lowered) could never be set down: X was refused every time, as it was
for the house. Now a folded room that he can no longer set down **goes back by itself to where it was taken from**.

Printed: folded at REACH 6, REACH set to 3, standing again 0.92 s later, both stools 0.000 m from where they stood,
seats as before.

**Its places are kept while it comes down.** Room was asked when X was pressed and the furniture stood 0.9 s later.
A round thing is now put in the level at each piece's place for those 0.9 s, which eases out any body that walks in
(`moveBody`). Printed: 2 places kept at the press, 0 after; he was put on the first place a tenth of a second
after X and held W: he ended 0.68 m from the nearest stool.

### The house and the room take no place among the things he holds

`Sizeable.apart` and `Change.apart` (`sizing.ts`): the house and a room are their own. COUNT is not asked for
them, nothing is let go of for them, and they do not train it. Printed (COUNT 2, a pebble and a turnip held big):
the room folded, `letGoOf: []`; the house folded, `letGoOf: []`; both still held after; COUNT 2.083 before and after.

### A tree felled while its size is changing

- **It takes the size it was going to.** `TreeInstance.settle` (`level.ts`), set by `landGift.ts` and asked by
  `woodcutting.ts` just before a tree falls: growing, it falls big; shrinking, small; on its way back, or only
  swelling past his reach, its planted size. Until now it kept the size of that frame (1.6, say) for good.
- **Wood by the share still uncut.** Each blow at a standing tree adds its share of the cutting, times the logs a
  tree of the size it then was gives (`WoodTarget.gives`). The trunk breaks into timbers by its length, but never
  into more than half its logs, and the logs are shared out along them (`timbersOf`): a timber gives 1 to 4 logs.
  A tree at one size from first blow to last gives what it always gave (`size-land.js` prints the same).

| An oak (4 blows, 4 logs; big: 20 strokes, 16 logs) | Scale when struck | Fell at | Timbers, logs of each | Logs |
|---|---|---|---|---|
| Three blows of four as planted, then made big, felled 0.1 s into the pop | 2.01 | **2.2** (its trunk 5.41 m) | 3: 2, 2, 3 | **7** (was 16) |
| Three blows, made big, held 2.4 s, felled 0.08 s into its way back | 0.98 | **its planted size** | 2: 2, 2 | 4 |
| One blow of four as planted, then big to the end (15 more strokes) | 2.2 | 2.2 | 4: 3, 3, 3, 4 | **13** |

A tree cut big and shrunk for the last stroke gives 4 logs at most: one small timber. That loses wood. Left so.

### The house, set down turned

**By quarter turns, and only a house whose repairs are all done.** The level's boxes are square to the land, so
the house can stand four ways and no other. Folded, it is set down **with its door toward him**: he faces north,
it stands as built; west, its door is to the east; south, to the north; east, to the west. The outline ahead shows
the turn (the sill before the door is on his side). It keeps to a turn until he has plainly turned to another (the
larger part of the way he faces 1.2 times the smaller), so that it does not flick at a diagonal.

**Why only a whole house.** The places of its repairs, where he stands to put a log in, how a log lies in the
wall, and the climb to the roof in `game.ts` (the ladder leans north there, in eight lines) all go by a house whose
door is to the south. Once every repair is done none of them is used again. So `house.turns` is true only then,
and a house still being repaired is set down as built, as before. `game.ts` was not touched.

How it is done:

- `HOUSE_AT.turn` (`level.ts`): quarter turns from how it was built, 0 to 3. `turnedBy(q, x, z)` turns a place of
  the house's own space; `inHouse(x, z)` gives a place of the world in the house's own space.
- `house.ts`: each of its blockers keeps its box as built and is seated again by `seatBlockers`. The things to use
  (the books, the axe) and `LADDER` are turned about its middle. `within`, `warmth`, `status` and the cut-away for
  the camera work in its own space. The model is turned by `rotation.y`, and its loose parts with it.
  `setDown(x, z, quarters)`.
- `builds.ts`: things made from a book on its ground are turned about the house's middle (`setDown(..., about)`):
  place, turn, the places of their parts, and the box in the level. The doorway nothing may be built in follows.
- `smallBuild.ts`: the workbench's three places follow the turn.
- Kept in the browser: `spire.house.place.v1` is now `{ x, z, away, turn }`. Read at the start, a house kept turned
  is made as built and turned where it stands once its model has come, if it is whole.

**What stands in it goes with it.** Things built small and grown (`smallBuild.ts`) whose middle is on its ground
are lifted with it, ride in its model, and are set down where they stood in the house, turned with it
(`MadeRooms.setDown(id, x, z, yaw)`). A toy not yet grown, and loose things on the floor, still stay.

**The ground under it.** `forest.clearGround(name, under)` (`forest.ts`): the low growth (grass, ferns, clover,
flowers, leaf litter, and the bushes and saplings that stop nobody) is not drawn under its ground where it stands,
and **comes back where it stood** when it is folded up again. Where it was first built nothing is cleared: nothing
grows indoors there, and the ferns by its walls are left. The bare painted earth of the yard stays in the yard.

Printed (every repair done by the script through `house.place`; a stool built small and grown in the room):

| He faces | Turn | Its door looks | Moved | Back wall stops him, in by the door, front wall stops him | Books by the bed | The stool in the house's own space | Low growth cleared | Level's counts |
|---|---|---|---|---|---|---|---|---|
| (as built) | 0 | south | | yes, yes, yes | 3 | 0.9, 0.376 | 0 | 0, 0, 0 |
| west | 1 | east, toward him | 17.1 m | yes, yes, yes | 3 | the same to 0.000 m, turned with it | 233 pieces | as before the fold |
| east | 3 | west, toward him | 19.0 m | yes, yes, yes | 3 | the same | 232 (the 233 came back) | as before |
| south | 2 | north, toward him | 22.8 m | yes, yes, yes | 3 | the same | 190 (the 232 came back) | as before |
| north, at its first place | 0 | south | 0 | yes, yes, yes | 3 | the same | 0 | as before |

The fire warms him indoors each time (1). The stool stops a body each time, and is a seat. Kept:
`{"x":-163.12...,"z":-17,"away":false,"turn":1}`. Before its repairs were done: `turns: false`, and
`size-house.js` and `size-journey.js` print what they printed (their house is not whole).

One still from above of the house standing turned, its roof whole and bare earth under it:
`scratch/shots/pocket_house_turned.jpg`.

### Toys that can be seen

| | Until round 3 | Now |
|---|---|---|
| The house at his right shoulder | 23 cm across (0.05 of its size) | **40 cm** (0.085), 0.6 m out from him and 1.46 m up |
| A stool of the room at his left | 6 cm high (0.14) | **12 cm** (0.28), pieces 0.11 of their true distance apart |
| Light | none | a ring of light round each, clear in the middle (`pocketGlow.ts`): warm round the house, 0.63 m across; pale blue round the room, 0.65 m |

Looked at in two stills from the game's own camera at its own distance, from behind him and from before
(`scratch/shots/pocket_toys.jpg`, `pocket_toys_front.jpg`): a small roofed house in a ring by one shoulder and a
stool in a ring by the other, both plain against dark trees and against bright grass. The light is one sprite each,
one draw, and none while nothing is folded.

### What was touched outside `src/game/gift/`

| File | What |
|---|---|
| `game.ts` | **Nothing.** |
| `features.ts` | `featureCost`, and the timing of each feature's `update` under `?cost`. `World` was not changed. |
| `world/level.ts` | `HOUSE_AT.turn`, `turnedBy`, `inHouse`; `TreeInstance.settle`. |
| `home/house.ts` | `turn`, `turns`, `takeAway(solid)`, `setDown(x, z, quarters)`; its blockers seated from their boxes as built; `within`, `warmth`, `status`, the cut-away and the door in its own space; the kept place has a `turn`. |
| `home/builds.ts` | `lift(inside, solid)`, `setDown(lifted, dx, dz, about)`; the doorway in the house's own space. |
| `home/woodcutting.ts` | `gives` on a tree, a trunk and a timber; `timbersOf`; `tree.settle` asked before a tree falls; a timber gives 1 to 4 logs. |
| `world/forest.ts` | `clearGround`. |

### The checks at the end

`npm run build` passes. `size-round3.js`: `faults: none`, `notANumber: none`. `size-gift`, `size-does`, `size-ends`,
`size-review`, `size-recheck`, `size-build`, `size-lab`, `size-house` (also with `&houseat=-150,-6,away`),
`size-journey`, `size-land`: all `none`. `npm run check:creatures`: all creatures move as they should.
`whole-body.js`: `whole` for all twelve acts.

### What was learned

- **`check:frame` takes 40 minutes to over an hour here**, and so nobody had finished it. A check that long is not run. See the
  ideas.
- **A thing kept in step every frame "just in case" is the usual cost.** All three large costs were of that kind:
  every thing asked its scale, every thing weighed for the aim, the house asked whether it fits. None showed in any
  check, because every check asked what happened and none asked what it cost.
- **Nearly all of the house turns for nothing.** Its model is one object, and `attach` carries the loose parts.
  What does not turn is what was written as "x greater than the east wall": the repairs.
- **A felled tree was being told to be normal sixty times a second**, and refusing. Found by counting how often a
  size is set (`Sizeables.sized`).
- **The first try at standing him before a turned place failed** by 35 cm of the script's own, and the house was
  refused there. A place asked for with half a metre to spare each way is found every time.

### What does not work yet

- **Nobody has seen it move.** `npm run film -- gift_house` was made again (`scratch/films/gift_house.mp4`, two
  minutes here): in a frame of it the toy can now be made out by his shoulder from 10 m, where it could not be seen
  at all. No film was made of the turn: three stills.
- **A house still being repaired is not turned.** That is most houses a player will have when he first reaches
  REACH 6, unless he has finished it. Turning one would need the repairs' places, `siteFor`, `loosePose` and the
  climb in `game.ts` to work in the house's own space.
- **A house kept turned was not tried as a reload.** `play` cannot reload a page, and `?houseat` has no turn. The
  path is written (`turnKept` in `house.ts`) and uses the same `setDown` the release uses.
- **Footsteps indoors** in a new place still sound of grass (`surfaceAt` in `game.ts`).
- **Toys not yet grown and loose things** in the room stay behind. A toy on the bench is left in the air where the
  bench was.
- **The camera's cut-away for a turned house** is written in its own space and was not looked at in a picture from
  indoors.
- **The yard's painted earth** stays in the yard, and no earth is painted in a new place: the patch drawn there is
  a flat picture 3 cm over the land.
- **A tree cut big and felled small** gives 4 logs at most.
- **The room's kept places are round**, each as wide as its piece: two pieces close together leave a gap a rabbit
  can stand in.
- **`sizeGift` still costs 24 microseconds a frame unused**, here.

## Somebody sees it

Round 3, step 2 (24 December 2026). The gift is what makes him special in that world, and until now nobody in that
world saw it. Now one person does: the peddler by the track ([people.md](people.md), `src/game/people/visitor.ts`).

- **The gift tells what it did.** `wonders` in `features.ts`: `{ kind: 'grow' | 'shrink' | 'snap' | 'refuse', klass,
  x, y, z }`. `sizeGift.ts` tells it in `tell`, the one place where the drawn word and the sound are made, before
  the check of how near the hero is. So a thing that snaps back far from the hero is told too. That is the one line
  this step added to the gift.
- **The house** goes through the same `tell` with the class `house`, folded up (`shrink`) and set down (`grow`).
- **Who hears** is not the gift's business. The peddler is startled the first time (!), peers the second (?),
  winces at a refusal (a sweat drop), and is astonished at the house (a larger mark, held 4.5 s). The numbers and
  the check (`scripts/runs/visitor.js`) are in [people.md](people.md).
- Not told: a thing built small and grown (`smallBuild.ts`), unless it goes through `tell` as any offered thing
  does; a room folded up is told with the class `room`, and he takes it as any other wonder, not as the house.

## What is not done

From the review:

- **A small log is a whole log to the builder.** Made small (0.5 kg), taken, and put to a wall of the house or a
  plan, it counts as a log: the house and `builds.ts` go by `material`. It is then withdrawn from the gift at
  normal size. Light work for a full log. A test of `usable.scale` where a carried thing is placed would end it.
- **HOLD gains a share for a thing let go of early.** It is the share of its time it was held, so nothing is
  given away; but nothing makes him wait a hold out. (The rest of this entry, and the parts lost in flight, were
  mended in round 2.)
- **A hold that ends while a small log is in his arms** makes it 8 kg and a log again there (measured in step 3:
  a jolt of 2.2 cm). Then the baked set-down is used for a thing taken by the computed lift.
- **`localStorage` itself refusing** (a browser with storage blocked) is caught where the gift reads and writes,
  but `gift.ts` and `smallBuild.ts` name `localStorage` outside a `try` once each, as other parts of the game do.
- **`npm run check:frame` did not finish** in nine minutes with no graphics chip. (`check:uses` was run in round
  2: all taken.) The gift adds eight small meshes near home and one ring: the budget should be asked on a machine
  with a chip before this is merged.
- **`sync` in `sizeGift.ts` asks of every thing of the level whether it is still there**, each frame, by looking
  through the list: fine for ten things, slow for hundreds.


From step 4:

- **Nothing makes the parts.** No half log, rail or short rail exists in play. Until the workbench splits logs,
  built small is reached only by `?parts=` or a script.
- **No move of his.** He stands while the parts fly. The start has the gift's own sound for smaller (round 2);
  the end still has the pick-up note. The build itself draws no word.
- **A grown thing cannot be moved.** Made small with Z it is small for a hold, and it is not lifted. Shrink,
  carry and grow again would be the gift's best use on furniture. What stops it: a hold that ends in his arms
  would make it 9 kg (or 42) there.
- **Plans with whole logs, and the wall shelf**, are not built small.
- **Which plan** is chosen for him when several fit. He cannot say otherwise except through the book.
- **The parts go small without the gift being asked.** No REACH is needed to build small, and nothing is
  trained by it. Only growing asks the gift.
- **A table's top is one place.** One toy on it at a time, at its middle. The bench has three.
- **The ladder on the bench.** The house makes its ladder on the same bench. A toy can stand where it lies.
- **The mark has been seen in no picture.** It is measured as shown and hidden, and that is all.
- **The ring under a toy on the ground** is the gift's thin ring, as hidden in grass as before.
- **Other bodies.** A slime can hop onto a toy. Nothing was done about it.
- **Not run:** `npm run check:frame`. A toy adds some 8 small meshes each.

From the steps before:

- **No move of his own.** He does not raise a hand. The thing just changes.
- **Built furniture is not offered.** `house.builds` says what was made and where a seat is, and not the object
  that was drawn. Nor the door, the ladder, the axe: they lean on things, and nothing says where they stand.
- **His hands are not on a small log's ends.** 15 cm from each. The hold is the one made for a log 66 cm long.
- **A thing too heavy is not tried.** It is not offered, and nothing says why. No act of trying and giving up.
- **Nobody eats a turnip.** It is not a thing of the level. A big one weighs 2.1 kg and that is all it shows.
- **The fish and the bird** have no `sized`. Furniture, the door and the ladder are still not offered.
- **A big creature's reach.** How near a slime comes before it lunges, and where a boar's tusks meet him, go
  by its body, which follows its size. Whether a boar 1.9 m tall gores a man it can reach was not measured:
  in the run it only charged.
- **`tough`** (what a thing bears) is still read by nobody: nothing in the game can be broken or killed.
- **Nothing keeps a saved change.** Leave the page and every thing is normal again. Only training is kept.
- **The camera and a grown thing.** A blocker put in the level for a big log stops bodies. Whether the camera
  treats it as rock was not looked at. (A boulder or a tree made big does stop the camera, since round 2 step 2.)
- (Done in round 2.) A room and the house were classes with nothing in them. The land has boulders, trees and
  fruit bushes since step 2, the house is folded since step 3, and a room is furniture folded together since step 4.
- **The numbers of the journey** (how many uses to a level, how long a hold) are guesses.
- **The picture was looked at as two stills.** The pop, the tremble and the boar finding its feet have been
  measured and not seen moving.

## Ideas this work turned up

From round 3, step 1:

- **A quick `check:frame`.** Urgent, made so by this step: the whole check took 40 minutes to over an hour with no graphics chip,
  so for three rounds nobody finished it, and 34 draws a frame went unseen. It counts draws and triangles, which
  need no picture: `renderer.info` after one frame drawn into a 16 by 16 target at each place would give the same
  counts in a minute. An hour or two in `frame-parts.js`; then it can be run with every step.
- **`?cost` for everything, with a budget.** The timer in `features.ts` times features only. The same few lines
  round the hero, the animals and the woods in `game.ts` would give a table of the processor's whole frame by part,
  and a check that fails when a part grows. This step found three costs nobody had looked for. An hour, when
  `game.ts` is free.
- **The repairs in the house's own space.** `siteFor`, `loosePose`, `pose` and the roof's climb written against the
  house's middle and turn (`inHouse`, `turnedBy` are there now) would let any house be turned, not only a whole
  one. Half a day in `house.ts`, and eight lines of the climb in `game.ts`.

From round 2, step 4 (the journey):

- **A first-use guard in `play`.** Urgent, made so by this step: anything that happens "the first time" (a card, a
  hint, the reader's toast) happens in every check, because each run is a new browser. Two checks failed on it
  here. `play.mjs` could set one switch (`?quiet`) that features read to leave out firsts, in place of a line in
  each script. An hour, in `play.mjs` and `features.ts`.
- **Films of the gift's other checks.** `film.js` now lays the drawn words over a frame. Scenes for the overreach
  stagger, a boulder as a wall and a tree felled small would show the owner what three nights of numbers describe.
  A line each, and some six minutes of drawing each with no graphics chip.
- **The room as the old way's furniture too.** `builds.ts` has `lift` and `setDown` for things made on the house's
  ground (step 3). Offering those through `madeRooms()` as well would make "a room" every stool he owns, whichever
  way it was made. Two hours, in `builds.ts` and `roomGift.ts`.

From round 2, step 2 (the land):

- **A tree's yield by the size it was cut at.** Urgent before the land is played: a tree notched to its last sliver
  at its own size, then made big, gives sixteen logs for one stroke. Count each blow's share of the cutting with the
  size it was struck at, and give timbers by that mean. An hour in `woodcutting.ts`, and one more line in
  `size-land.js` to hold it.
- **The land in the size lab.** `?size` has no tree, boulder or bush, and pictures taken in the woods are hidden
  by the woods (this step's six stills show little). One of each on the lab's bare floor, with the post for scale
  and its fixed views, would show the pop of a tree and a boulder as a wall. It needs the forest's batches or
  three plain objects of the same models. Two or three hours in `sizeLab.ts`.
- **Say what stops the camera.** A note in `level.ts` says a trunk stops the camera; nothing ever did. One line in
  `camera-walls.js` that lists what `level.cameraSolids` holds by name and count, and the note put right, would
  have saved this step an hour. Twenty minutes.

From step 4:

- **The workbench splits wood.** Urgent, made so by this step: nothing in play makes a half log or a rail, so
  neither way of building can be played, only scripted. A use at the bench (a log on it, the axe, two half
  logs fall; a half log, two rails; a rail, two short rails) with the chop he has. Half a day, in `house.ts`,
  and it is what turns the first book on.
- **A box in the level that turns.** `Blocker` is a box square to the land or a round. A turned stool or
  bench gets a fat box, and is then not sat on (measured above, both ways of building). A blocker with a turn
  (`level.ts` `moveBody`, and the camera's rays) would mend seats and every later piece of furniture. A few
  hours; or, for seats only, a row of rounds along the seat as `solid.ts` does for a log, an hour.
- **Shrink, carry, grow.** A grown piece made small becomes a toy again while it is held small. It needs one
  rule for a hold that ends in his arms (the hold waits until it is set down). An hour in `smallBuild.ts`, and
  then furniture is moved by the gift and by nothing else.

From step 3:

- **Size in the movement check.** Asked for in step 1 and now urgent: three creatures have a `sized`, and only
  `size-does.js` looks at their feet, at one act each. `npm run check:creatures` run at 0.4 and 2.2 would give
  every act the same questions. The small boar's 6.9 cm a second would be judged against a limit and not by eye.
  An hour or two, in `creatureCheck.ts`.
- **A try that fails, as a move.** A thing too heavy is silently not offered. One short baked move (he bends,
  heaves, lets go, shakes his hands) would say "too heavy" with nothing to read, and would serve any thing too
  heavy, sized or not. One move in the pose lab and a branch in `startUse`.
- **(Done in round 2.) `resize(k)` on `Critter`**, in place of the cast that writes `scale` and now `sized`. Each creature would
  set both itself. Three lines in each of three files, and the fish and the bird could say no.

From step 2:

- **(Done in round 2.) A stagger that is not a hurt.** `hitHero` with no harm still flashes red and draws WHAM. One more field on
  `Blow` (say `quiet: true`), read in `takeBlow` to leave out the red, the word and the wait before mending,
  would make the overreach read as "the gift bit back". Four lines in `game.ts`, when that file is free. Urgent
  before the owner plays it: the red will look like a bug.
- **(Done in round 2, through `drawnWords` in features.ts and not through `World`.) Features that can draw a word.** `World` could carry `word(text, at, kind)`, filled by `game.ts` from the
  impact words. Then the gift draws POP and SNAP, and any later feature can too. One field and one line, and a
  `size` kind in `impactWords.ts` with its own look.
- **(Done in round 2, as `controlsHeld()` in features.ts, with no line of `game.ts`.) `step.holding`.** A feature cannot know that another has the controls (the reader open). One boolean on
  `Step` would stop keys leaking between features. One line in `game.ts`.

From step 1:

- **(Done in round 2.) A `resize(k)` on `Critter`.** The gift writes Slime's and Boar's `readonly scale` through a cast. It works
  because neither keeps a copy, and nothing checks that. A method on the creature (three lines each) would make it
  a promise, and the rabbit, fish and bird could be added the same way. Costs an edit to each creature file.
  Urgent before the gift is used on creatures in play.
- **Size in the movement check.** `npm run check:creatures` asks whether feet slide at normal size only. The
  boar's 71 cm a second was found here by one measure. Running that check at 0.4 and 2.2 for every creature would
  catch the next one. An hour or so.
- **A blocker that can change.** `Level.blockers` are plain boxes made once. A thing that grows needs its box to
  grow. One small helper, used by the stool, the log and later the rooms, before step 2 puts a big thing in his way.
