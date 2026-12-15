# The game's sounds

| What | How |
|---|---|
| **Which sound is that?** | http://localhost:5173/?hear names each sound on screen as you play |
| **Listen to one** | http://localhost:5173/?sounds: every sound at a button, once or in the rhythm of play, with its picture and numbers |
| **Measure them** | `npm run play -- sounds=all` (or `sounds=water,hit`). Prints the numbers, says what is broken, and saves recordings and a picture in `scratch/sounds/` |

The same code makes the sound in the game and in the lab. A new sound needs a line in `SOUNDS` in `src/game/soundLab.ts`.

## How they are made

`src/game/foley.ts` builds the sounds of feet, swings, blows and water out of what they are: water is bubbles (short notes that rise, the small ones high and quiet), wood rings at several pitches that do not belong together, grass and grit are many small scrapes over a soft thud. Each has six versions, picked so that none comes twice running, each time a little higher or lower. `src/game/audio.ts` says when and how loud. A real recording can take the place of any of them there.

The falls and the wind on the cliff are made the same way: the falls a deep roar under many low bubbles, the wind air rising and falling in gusts, both as loops whose swells fit them exactly so the seam is not heard. Every one to three minutes the village's bell rings three times, faint and dulled by the distance, heard only out by the edge and not in rain (`bell` in `foley.ts`, `villageBell` in `audio.ts`): the village is there to be heard as well as seen.

Creature cries, lifting, picking up and taking out tools are still made the old way, from a burst of noise and a sliding note.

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
