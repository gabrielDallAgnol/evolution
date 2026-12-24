# Adding a part of the game: features

Since 19 December 2026 a new part of the game (the cave, the waterfall, the reader, the impact words...) is
a **feature**: its own file or folder, and **one line** in `src/game/featureList.ts`. It does not edit
`game.ts`. That is what lets several sessions work at once: two features touch two different lines of the
list and nothing else they share.

## The shape of one

```ts
// src/game/world/waterfall.ts
import type { FeatureDef } from '../features';

export const waterfallFeature: FeatureDef = {
  name: 'waterfall',
  when: (world) => !world.alone, // left out of ?verify, ?lab, ?moves, ?look
  create: (world) => {
    const falls = buildFalls();          // your own code
    world.scene.add(falls);
    return {
      update: ({ dt, time, hitstop }) => animate(falls, time),
      hideInMirror: [falls.mist],        // not drawn in the pool's mirror
      ready: loadTextures(),             // the loading screen waits for it
      placeName: (x, z) => (near(x, z) ? 'The falls' : null),
      api: falls,                        // __GAME__.features.waterfall in scripts and the console
    };
  },
};
```

Then add `waterfallFeature,` to the list in `featureList.ts`.

## What a feature is given (`World`, in `src/game/features.ts`)

The scene, renderer and camera; the level (land, solid things, `level.usables`), forest, water, weather,
daytime, wetness and rain map, the fruit on the bushes (`food`, null in the checks that have none), the house, the sound (`audio`); the page's switches (`modes`); `alone` (a
check or lab that wants the world quiet); the hero's body to read (never to move), and the way he faces
(`facing()`); every kind of creature about (`herds`); `say(text, seconds)` for the place line; and
`holdStill(seconds)`, which holds the picture still as a heavy hit does (the hero, the animals and the gift wait;
features are still updated, with `hitstop` true), for a first drawn large (the journey's cards).

## What it can do (`Feature`)

| Hook | What for |
|---|---|
| `update(step)` | Each frame while not paused: `dt`, `time`, `playing`, `hitstop`, and `input` (this frame's controls; `input.keysPressed` has every key that went down, by code, such as `KeyR`) |
| `hideInMirror` | Objects the pool's mirror should leave out |
| `ready` | A promise the loading screen waits for |
| `holdsControls()` | True while it has a screen of its own open (the reader): the hero stands still, Esc does not pause, and the feature reads `step.input` and closes itself on Esc |
| `placeName(x, z)` | A name for where the hero is, before the level's own |
| `api` | What scripts reach as `__GAME__.features.<name>` |

Anything that should get wet: `world.wetness.tend(...)` in its update ("Rain that meets everything" in
[water.md](water.md)). Anything that should keep off the rain only has to cast a shadow.

## When `World` is not enough

Add what is missing to `World` or `Feature` in `features.ts`, in one place, with a line saying what it is for.
Do not reach into `game.ts` from a feature. Things a feature cannot do yet, that the plan will need:

- Be struck by the hero: the hero's blows and the creatures are still in `game.ts` (`herds`). Striking *him* has a
  hook now: `hitHero(blow)` in `src/game/combat/animalCombat.ts` ([animal-combat.md](animal-combat.md)).
- Add a thing to take or carry: `level.usables` takes items, but carrying and using are in `game.ts`.

## Telling what the hero did: `happenings`

`happenings.tell({ kind: 'ate' | 'defeated' | 'first', what })` in `features.ts`: whoever sees the hero do something
tells it, and whoever cares hears it (`happenings.hear(fn)`). The reader gives experience for these. Tell rather than
call another feature, so neither depends on the other.

## Drawing a word, and knowing who has the controls

- `drawnWords.draw(text, at, kind)` in `features.ts` draws an impact word (POP!, SNAP!) without the feature knowing
  who draws it ([impact-words.md](impact-words.md)).
- `controlsHeld(me)` in `features.ts` says whether another part has the controls: a feature whose `holdsControls()`
  is true (the reader), or the book open. **A feature that reads keys of its own must ask it first**: every feature
  is given every frame's keys, whoever has a screen open. (`step.playing` is false on the title; paused, no feature
  is updated at all.) The gift of size does: `playing && !controlsHeld(feature) && !typing()`.

## Something of the gift that others could see: `wonders`

`wonders.tell({ kind: 'grow' | 'shrink' | 'snap' | 'refuse', klass, x, y, z })` in `features.ts`: the gift tells it
each time a thing is grown, shrunk, snaps back or refuses (`gift/sizeGift.ts`), and anybody who might be watching
hears it (`wonders.hear(fn)`: the peddler, `people/visitor.ts`). The gift does not know who watches.

## Checking one

`npm run build`, then `npm run play -- "?fair" run=<script>` with a script that reads
`g.features.<name>`. A feature that throws while it is made is reported in the console and left out; the
rest of the game goes on.

What a feature costs the processor each frame: `?cost` times every feature's `update` (`featureCost` in
`features.ts`: milliseconds and frames, by name). `scripts/runs/size-cost.js` shows how to read it. Ask it of any
feature that keeps a list in step every frame: three of the gift's did, and none showed in any other check.

## What is a feature now

| Feature | File |
|---|---|
| `horizon` (the mountains) | `src/game/world/horizon.ts` |
| `smallLife` (butterflies, dragonflies, falling leaves) | `src/game/world/smallLife.ts` |
| `cave` (the cave inside the outcrop's hill, its dark and its crack of light; [outcrop.md](outcrop.md)) | `src/game/world/cave.ts` |
| `fireflies` (blinking lights in the cave, and outside at night) | `src/game/world/fireflies.ts` |
| `outcrop` (the rock, falls and upper pool at the head of the stream; [outcrop.md](outcrop.md)) | `src/game/world/outcrop.ts` |
| `impactWords` (drawn manga sound effects over hits; [impact-words.md](impact-words.md)) | `src/game/combat/impactWords.ts` |
| `reader` (the e-reader, experience, levels, points: [reader.md](reader.md)) | `src/game/reader/reader.ts` |
| `gift` (the hero's gift of size: what he has trained, and the things that can be sized; [size-gift.md](size-gift.md)) | `src/game/gift/gift.ts` |
| `sizeGift` (the gift in play: the aim, the keys Z and X, the ring, the dots, the stagger) | `src/game/gift/sizeGift.ts` |
| `smallBuild` (a thing of the books built small from its parts by the key C, carried, and grown) | `src/game/gift/smallBuild.ts` |
| `landGift` (boulders, standing trees and fruit bushes offered to the gift of size, from REACH 3) | `src/game/gift/landGift.ts` |
| `houseGift` (the whole house folded up by the gift at REACH 6, carried at his shoulder and set down elsewhere) | `src/game/gift/houseGift.ts` |
| `roomGift` (grown furniture standing together folded up as one room at REACH 5, carried at his other shoulder and set down) | `src/game/gift/roomGift.ts` |
| `journey` (the seven steps of the gift: a card drawn large the first time each is reached, and a page of them on V) | `src/game/gift/journey.ts` |
| `visitor` (one person, the peddler, by the track: he watches the hero, steps out of his way, and reacts to the gift; [people.md](people.md)) | `src/game/people/visitor.ts` |
| `trade` (the peddler's stall of doll's-house furniture and the one coin: [people.md](people.md)) | `src/game/people/trade.ts` |

The camera moved out of `game.ts` too, into `src/game/hero/followCamera.ts`, but it is not a feature: the hero's
movement needs it every frame.

## What is still in `game.ts`, and could move next

About 3,200 lines, nearly all of it the hero: movement, using things, tasks, reaching, the animator, combat
with the creatures, the HUD, the loop and the loading screen. Moving the hero's parts into `src/game/hero/` is the
next step, done piece by piece with `?verify` before and after each one (it must report the same).
