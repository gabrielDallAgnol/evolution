# The hero's gift: size

Decided by the owner on 23 December 2026, after [game-plan.md](game-plan.md) and newer than it: **the hero's one
gift is size.** He can make a thing bigger or smaller. It is what makes him special in that world. It grows by
training: he starts with one small thing, and at the end he can do the whole house.

This page says what was agreed, what is built, what the numbers are and where they came from, and what is not
done. Step 1 (24 December 2026) built the rules and a lab. Step 2 (the same day) put the gift in play: an aim,
two keys, a mark, a sound, training that shows, and an overreach that staggers him. It is below, under
[The gift in play](#the-gift-in-play).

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
| `scripts/runs/size-gift.js` | The check of the gift in play. |
| `src/game/labs/sizeLab.ts` | The size lab, `?size`. |
| `scripts/runs/size-lab.js` | The lab's check. |

Step 1 touched neither `game.ts` nor `features.ts`. Step 2 added two fields to `World` (`facing`, `herds`) and
the two lines in `game.ts` that fill them.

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
- No change is shorter than 0.9 s, so the pop is always seen.
- In its last 0.6 s a held thing trembles, more as the end comes. That is the mark that it is going.

### Training

| What | Trained by | To the next level |
|---|---|---|
| REACH | A change at his edge counts 1. One class under counts a quarter. Further under counts nothing. An overreach counts 1.5: failing teaches. A refusal counts a tenth. | 6 uses, then 10, 15, 25, 39, 63 **guess** |
| HOLD | Holding. A change counts the share of its time it was held: 1 when it ran out by itself. A quarter of that past his reach. | 4 whole holds, then 5.4, 7.3 and so on (×1.35) **guess** |
| COUNT | Each change made while he holds as many as he can counts 1. One too many counts 1.5. | 8, then 12, 18, 27, 40 **guess** |

One use never gives more than one level.

### The pop

0.35 s out, 0.24 s back. It passes its size by 18% a little over half way and has settled, with no speed left, by
the end. Scales are joined by ratio, so growing and shrinking overshoot alike: a thing going big touches 2.53
before it rests at 2.2.

### Big is slow, small is quick

- Mass goes by the cube of the scale.
- A thing's own time runs at `1 / sqrt(scale)`: 0.67 big, 1.58 small. A body 2.2 times as long takes 1.5 times
  as long over each step, as a pendulum does. Whoever updates a creature gives it `dt × pace`.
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

`scale` is marked `readonly` on Slime and Boar, and the gift writes it through a cast. See the ideas at the end.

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
1.74 and COUNT 2 at the eighth. Four turnips asked past his reach took REACH from 0 to 1. Saved and read again,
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
| Logs, sticks, spruce branches | `level.usables` of kind `carry`, as they come and go | hand | 8, 0.4, 3 kg | `sizeableUsable` |
| Slimes | `world.herds`, by the object's name | creature, strength 1 | 30 kg | `sizeableCritter`, `all` |
| Boars | the same | creature, strength 4 | 90 kg | `sizeableCritter`, `steps` |

The list is kept in step every frame: a log cut from a tree is offered when it falls, and withdrawn (at normal
size) when it leaves `level.usables`.

### Asking past his reach

The thing does what sizing.ts says. Then:

- He is struck through `hitHero` (`animalCombat.ts`) with `harm: 0` and `throws: false`, away from the thing.
  He reels with the recorded reaction for that side. His health does not change (measured: 0 lost).
- The gift is gone from him for the stagger's time: 0.5 s for an overreach, 0.9 s refused, 0.4 s for one thing
  too many (that one with no blow). A key pressed meanwhile does nothing. The ring is dim.

**What that blow also does, unasked:** the game's own answer to any blow. The screen's edges flash red, the
word WHAM is drawn over him, the blow's sound plays, the camera shakes a little, and his health waits before it
mends. The red and the WHAM say "hurt", which is not quite true. See the ideas at the end.

### Sound and the drawn word

- Bigger: the rising note of picking a thing up (`audio.pickup`). Smaller: the falling thud of setting one down
  (`audio.liftOrDrop(false)`). Both are stand-ins from what was there.
- **No drawn word yet.** The impact words have no way in for another feature: `game.ts` reaches them through
  its own map of features. The gift tells `happenings` and leaves the word for later.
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

## What is not done

- **No move of his own.** He does not raise a hand. The thing just changes.
- **No drawn word, and no sound of its own.** See above.
- **Built furniture is not offered.** `house.builds` says what was made and where a seat is, and not the object
  that was drawn. Nor the door, the ladder, the axe: they lean on things, and nothing says where they stand.
- **Typing.** The keys are ignored while a text box has the cursor (the reader's search). With the reader open
  and no box chosen, Z and X still reach the gift.
- **A big creature is not slower.** `pace` is offered. The herds are updated in `game.ts` with the plain `dt`.
- **Nothing keeps a saved change.** Leave the page and every thing is normal again. Only training is kept.
- **The solid part in the level.** A `Sizeable` says its radius and height. Nothing yet makes a blocker in the
  level follow it, so in play a big stool would be walked through at its edges. The lab has no hero to walk.
- **Taking and carrying.** They are in `game.ts`, which another session is changing. A log made big can still be
  taken as if it weighed 8 kg. `sizeableUsable` moves the hand's height and the standing distance, and no more.
- **A creature's mind.** A big slime's hop is longer, and a big boar's body is wider, but how near either comes
  before it lunges or gores (`slime.ts`, `boar.ts`: the minds) still goes by numbers set when it was made. Its
  blows are as strong as at normal size. `tough` and `mass` are offered and nobody reads them.
- **The rabbit, the fish and the bird** have not been tried.
- **Land, a room, the house** are classes with nothing in them.
- **The numbers of the journey** (how many uses to a level, how long a hold) are guesses.
- **The picture was looked at as two stills.** The pop, the tremble and the boar finding its feet have been
  measured and not seen moving.

## Ideas this work turned up

From step 2:

- **A stagger that is not a hurt.** `hitHero` with no harm still flashes red and draws WHAM. One more field on
  `Blow` (say `quiet: true`), read in `takeBlow` to leave out the red, the word and the wait before mending,
  would make the overreach read as "the gift bit back". Four lines in `game.ts`, when that file is free. Urgent
  before the owner plays it: the red will look like a bug.
- **Features that can draw a word.** `World` could carry `word(text, at, kind)`, filled by `game.ts` from the
  impact words. Then the gift draws POP and SNAP, and any later feature can too. One field and one line, and a
  `size` kind in `impactWords.ts` with its own look.
- **`step.holding`.** A feature cannot know that another has the controls (the reader open). One boolean on
  `Step` would stop keys leaking between features. One line in `game.ts`.

From step 1:

- **A `resize(k)` on `Critter`.** The gift writes Slime's and Boar's `readonly scale` through a cast. It works
  because neither keeps a copy, and nothing checks that. A method on the creature (three lines each) would make it
  a promise, and the rabbit, fish and bird could be added the same way. Costs an edit to each creature file.
  Urgent before the gift is used on creatures in play.
- **Size in the movement check.** `npm run check:creatures` asks whether feet slide at normal size only. The
  boar's 71 cm a second was found here by one measure. Running that check at 0.4 and 2.2 for every creature would
  catch the next one. An hour or so.
- **A blocker that can change.** `Level.blockers` are plain boxes made once. A thing that grows needs its box to
  grow. One small helper, used by the stool, the log and later the rooms, before step 2 puts a big thing in his way.
