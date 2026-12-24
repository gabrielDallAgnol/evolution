# The game's sounds

| What | How |
|---|---|
| **Which sound is that?** | http://localhost:5173/?hear names each sound on screen as you play |
| **Listen to one** | http://localhost:5173/?sounds: every sound at a button, once or in the rhythm of play, with its picture and numbers |
| **Measure them** | `npm run play -- sounds=all` (or `sounds=water,hit`). Prints the numbers, says what is broken, and saves recordings and a picture in `scratch/sounds/` |

The same code makes the sound in the game and in the lab. A new sound needs a line in `SOUNDS` in `src/game/labs/soundLab.ts`.

## How they are made

`src/game/sound/foley.ts` builds the sounds of feet, swings, blows and water out of what they are: water is bubbles (short notes that rise, the small ones high and quiet), wood rings at several pitches that do not belong together, grass and grit are many small scrapes over a soft thud. Each has six versions, picked so that none comes twice running, each time a little higher or lower. `src/game/sound/audio.ts` says when and how loud. A real recording can take the place of any of them there.

The falls and the wind on the cliff are made the same way: the falls a deep roar under many low bubbles, the wind air rising and falling in gusts, both as loops whose swells fit them exactly so the seam is not heard. Every one to three minutes the village's bell rings three times, faint and dulled by the distance, heard only out by the edge and not in rain (`bell` in `foley.ts`, `villageBell` in `audio.ts`): the village is there to be heard as well as seen.

Creature cries, lifting, picking up and taking out tools are still made the old way, from a burst of noise and a sliding note.

The gift of size has four of its own, made that old way too (24 December 2026, `audio.ts`; [size-gift.md](size-gift.md)). Nobody has heard them: an agent cannot. The recordings are `scratch/sounds/size_grow.wav`, `size_shrink.wav`, `size_snap.wav` and `size_refuse.wav` after `npm run play -- sounds=size`.

| Sound | When | Made of | Loudest, heard for, pitch |
|---|---|---|---|
| `sizeGrow` | a thing made bigger | a note sliding up an octave (196 to 392 Hz) with a fifth over it, air opening under it, and a small ring at 784 Hz where it arrives | -36 dB, 267 ms, 258 Hz |
| `sizeShrink` | a thing made smaller | the note sliding down an octave (523 to 262 Hz), air closing, and a high pip at its end | -32 dB, 188 ms, 573 Hz |
| `sizeSnap` | a changed thing snapping back by itself | a short twang falling from 660 to 247 Hz over a held 330 Hz, with a tick | -35 dB, 83 ms, 586 Hz |
| `sizeRefuse` | the gift refusing | a dull low buzz (116 and 174 Hz, falling a little) | -42 dB, 83 ms, 826 Hz |

Each takes `near` (0 to 1): a thing snapping back far from him is quieter, and past 25 m silent.

## What was wrong on 14 December 2026

The owner heard water steps and "running or hitting" as terrible. Measured:

| Sound | Was | Why it was bad |
|---|---|---|
| Running in water | -33 dB, 25 % static | 14 dB louder than a step on grass: white noise three times a second |
| Punching a tree | one note at 166 Hz | No knock; the swing before it was as loud |
| Hitting a creature | only its cry | The blow itself made no sound |
| Every footstep | heard for 25 ms | A click. The fades were set to 85 ms, but fell by 60 dB in that time, so most of it was never heard |
| Rain and stream | one second over and over | The ear finds the repeat |

`wrong` in `soundLab.ts` now checks for these. The numbers find what is broken; they cannot say that a sound is good. That takes someone listening.

## What was wrong on 15 December 2026

- **Steps sounded like knocking on a door.** Each was two low thuds 50 ms apart (heel, then toe), loud and
  sudden: exactly a knuckle on wood. Now the weight is one soft, slow press (attack 12 ms, under 200 Hz and
  quiet) and what is heard is the grass or the grit, in a narrow band round 1 to 2 kHz: grass walk 1640 Hz,
  -40 dB, rise 15 ms. A first try put the rustle up to 4.8 kHz and the lab called it static (25 %); kept under
  2.6 kHz it is 3 %. The lab now calls a step that is low (under 600 Hz) and sudden (under 8 ms) a knock.
- **The stream was a run of sharp high peaks.** It was 620 plinks up to 2.1 kHz, all nearly as loud. Now it
  is a low rush that swells and settles (120 to 650 Hz), 380 bubbles under 1.1 kHz that swell in and are
  mostly quiet, and a few bright drops. Splashes in the shallows lost their bubbles up to 3.8 kHz the same way.
- **Then the steady sounds were tiring.** The stream, falls, wind and rain were each held at one level all the
  time. Now they are about half as loud (stream -52 dB, was -46; falls and wind -53) and each swells and settles
  on its own over tens of seconds, between 0.55 and 1 of its level (`swell` in audio.ts). The stream's top is
  taken off above 1.6 kHz. Steps are a quarter quieter (grass walk -42 dB).
- **And the steps still drowned the birds:** the owner stood still to hear them. Steps are now about 12 dB lower
  again and duller (rustle under 1.3 kHz, a slower press): grass walk -54 dB, running -48, against bird song at
  -36. Splashes, wading and wet ground were brought down with them. The lab now calls a step louder than -46 dB
  too loud, and one quieter than -58 too quiet to hear.
