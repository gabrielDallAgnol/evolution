# The ground

Worked over on 15 December 2026, because it looked unfinished: one painted sheet at 7 cm to a pixel, with thin grass and large bare patches of plain olive, and nothing on it that moved.

| Part | Where |
|---|---|
| The big sheet: tones, the track, shade under trees | `forestFloor` in `src/game/world/forest.ts` |
| What it is close up: turf, earth, leaf mould | `groundTiles` in `src/game/world/groundCover.ts`, laid on in `wetGround` in `src/game/world/water.ts` |
| What grows and lies on it | `plantGround` in `src/game/world/groundCover.ts` |
| Butterflies, dragonflies, falling leaves | `src/game/world/smallLife.ts` |

**The sheet says what the ground is, and the tiles say what that looks like.** Where the sheet is green there is turf, where it is brown there is earth with stones, and where the trees keep it dark there is leaf mould. So to change what the ground is somewhere, paint the sheet.

**Nothing is strewn evenly.** Each plant has places it likes (`likes`, slow waves over the land; toadstools, moss and leaves also ask how near a tree is), so there are beds and gaps. A new plant is a small geometry and one line in `plantGround`. It has luck of its own, so the trees and bushes stay where they were.

Butterflies keep near the hero, sit down now and then, and go up when he comes close. Dragonflies are over the pool. Both stay out of the rain. Leaves fall from oaks and birches that still stand.

## Cost

At 1920 × 1080 on the development Mac, in turns with the version before, animals included: the yard 11.0 to 14.2 ms a frame, the woods 8.3 to 10.2, the pool 14.8 to 16.7, of which the trout and birds are 0.2. **The pool is at the limit for 60 frames a second**; the game softens the picture by itself when it falls behind.

## What was learned

- The plain ground lies hidden under the sheet and was being painted close up as well, for nothing (`painted` in `wetGround`).
- Moss as rounded cushions in a light green looked like glowing boulders. It is flat and dark now.
- Laid once, a tile of 2.6 m shows that it repeats. Turf is laid twice, at an angle, and mixed in patches.
