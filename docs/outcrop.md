# The outcrop, the falls and the upper pool

Step 3 of [episodes-one-and-two.md](episodes-one-and-two.md), built 19 December 2026. The rock the hero walks out
of at the start of the game: a crescent of rock at the north end of the stream, about 45 m from the house, a small
falls over its middle into a shallow pool, and the cave's mouth behind the falls.

## Where it is

| File | What |
|---|---|
| `src/game/world/outcropPlace.ts` | Where everything is: `OUTCROP`, `FALLS`, `UPPER_POOL`, `MOUTH`, `faceZ(x)`, `inOutcrop(x, z, margin)`. Plain numbers, imported by the land, the trees, the woods and the animals |
| `src/game/world/outcrop.ts` | The feature (`outcrop` in `featureList.ts`): the wall, the rocks on it, the falls and their spray, the trees on top, what is solid, the sound, the place name |
| `src/game/world/land.ts` | The upper pool, and the stream starting from it |
| `scripts/runs/outcrop.js`, `outcrop-walk.js` | Pictures from four places; walking at the face |

## How it is made

- **The wall** is one surface (`wallGeometry`): column by column along the crescent, up the face, over the top and
  down the back into the ground. The face is beds of stone about a metre thick, uneven and a little tilted, each in
  blocks that stand in or out, with shallow joints (`faceOut`). Its height drops at the ends and down to the falls' lip
  at the notch (`wallHeight`). It is painted with the rock material (rocks.md), with the painted stone skin
  (`paintedStone`, laid 7 m to a tile on the wall, 3.2 m on the rocks): moss on what is level, so the top is green.
- **Ivy** is the house's own (the `_ivy` cards of `house_shack.glb`, `world/ivy.ts`), grown in patches over the wall
  and the big rocks, never on an underside.
- **The mouth** is cut into the face at its foot, 2.6 m back, darker the further in (the vertex colour). It is closed:
  the solid boxes go across it until the cave is built (step 4).
- **The rocks on it** are the rocks made in code (`PIECES`): pillars either side of the mouth, big ledges at the foot
  either side of the pool and on the top (the owner liked the first version, built only of big rocks), broken pieces
  on the skyline, boulders at the ends, stones fallen by the pool.
- **The falls** are two strips from the lip, out at about 1.2 m/s and falling freely, wider as they fall: behind, the
  body of the water, darker and slower; a hand's breadth in front, white streaks running down fast. White where the
  water bends over the lip and where it breaks up low; torn at the edges. A ring of churning foam where they land.
  **The body is the pool's own water, falling**: it reads the same picture of what is behind it that the pool copies
  just before it is drawn (`water.seeThrough`), bends it a little by the streaks, takes the red out and gives back the
  pool's green-blue, with the sky off it at a slant. So the rock and the ivy show through it, as the bed shows through
  the pool. (Drawn after the pool, renderOrder 3, so the copy is there.)
- **The mist** where the falls come down: seven soft white veils, each one card turned to the eye, that billow up from
  the water, grow and thin away over about five seconds, one after another; painted in two soft steps, not smoke.
  (Drawn from both sides: turned to the game's camera, they were culled in pictures taken from another.) It took the
  place of a spray of points: the owner wanted the damp air round a fall, not particles.
  **Their streaks run down at a steady speed**: at first the speed grew with the height, and after a few seconds that
  turned the pattern round, so the water seemed to climb (the owner saw it). As wide as the mouth and a
  little more (2.7 m): a curtain the hero walks out through. Spray goes up where they land, and the pool is stirred there.
- **The upper pool** reaches in under the face, so there is water from the mouth outward, edge to edge. It is as
  shallow as the stream (0.2 to 0.4 m; the hero wades to 0.62): walking out of the cave, he wades through it.
- **Trees on top** are the woods' own models, rooted where a ray down meets the wall, once the woods have loaded.
- **Solid**: boxes along the face, to its line and a little in front, for walking and the camera; the big rocks at
  the foot by their own size. The hero stops about 0.8 m from the face's line.
- **Nothing grows in the rock**: trees are taken out of it (`level.ts`), the woods' small things there are drawn at no
  size (`forest.ts`), and animals do not walk or drink there (`needs.ts`).
- **Sound**: the cliff's falls sound, heard as a small fall (`audio.cliff` at 1.7 times the distance).

## The falls, after the owner's picture from the side (19 December 2026)

Seen from the side, the falls were two thin lines (two flat strips edge on), and the foam where they land was a solid
white disc that filled the screen up close. Rebuilt the way stylized waterfalls are made in games, from these:

- RiME's waterfall, as rebuilt in Unity: water mostly opaque, a pattern scrolling down it, hard-edged gaps where it breaks
  up, white foam bands ([80.lv, part 4](https://80.lv/articles/creating-a-stylized-waterfall-in-unity-part-4);
  [The Rookies](https://discover.therookies.co/2019/11/05/stylized-vfx-in-unity-a-rime-inspired-waterfall/)).
- Unity's nature shaders: the falls and the ripples at their foot as separate meshes, the ripples cut by noise
  ([Unity blog](https://unity.com/blog/engine-platform/nature-shaders-with-shader-graph-in-2022-lts)).
- Splash and mist as their own layers rising from the impact
  ([Roblox, waterfalls](https://create.roblox.com/docs/tutorials/use-case-tutorials/vfx/create-waterfalls)).

What is built: the falls are a **rounded column** (an oval across, as wide as the falls and about half a metre deep),
not a strip, so from the side they are a body of water; **more of the water's own colour** and less of what is behind
(all clear, it read as glass); **torn into threads** where the column turns away from the eye, and not ruler-straight
down its sides; an **open ring of foam** thrown up round the foot, boiling upward and thinning, cut out hard; the foam on
the water **broken into patches** that are gone by the rim; the mist lighter. `scripts/runs/falls.js` takes the four
views.

## The cave inside (step 4, 19 December 2026)

The outcrop is now a hill of rock 34 m deep, wooded on top, and the cave runs inside it from the mouth behind the falls
to the chamber where the hero wakes. `?cave` starts the game there.

- **Its line** (`CAVE` in `outcropPlace.ts`): the way in from the mouth, the wet chamber behind the falls, a low passage
  (2 m), and the waking chamber (8 m across, 6 m high) under a crack of light. About 35 m from where he wakes to the falls.
  `inCave(x, z)` says how far inside its floor a place is.
- **The shell** (`world/cave.ts`, feature `cave`): one surface along the line, seen from inside, a flat floor 6 cm over the
  ground (nearer, the forest floor showed through it) and an uneven arched roof, closed at the far end. Painted stone.
- **Dark**, as the rock material's `cave` option: dark where no daylight comes, lit near the mouth and in a pool under
  the crack. It takes no sun's shadows (the trees on the hill threw leaves onto its walls).
- **The crack and its beam**: a bright opening in the roof and a cone of warm light down from it, with a little dust.
- **The way in**: the back of the mouth's hollow in the wall is open (the wall's triangles there are left out).
- **Solid**: the whole hill but the cave, in half-metre strips merged into runs (a box a cell was some 3,000 to test
  each step); over the cave, rock from 40 cm under its roof up, for the camera only (from the roof itself, the camera
  slipped into the rock over the mouth and saw the ink outline from inside).
- **Past the woods' edge**: the cave goes beyond the thicket, so the level lets a body go there (`level.beyond`).
- **Checks**: `scripts/runs/cave-walk.js` walks the hero out as a player would, from where he wakes, through every
  chamber, the mouth and the falls into the pool; `scripts/runs/cave.js` takes pictures inside and of the hill.

Not done: the hero is lit inside as outside (his light is game.ts's); the waking itself (lying, getting up, the first
lines, the reader in his pocket); the painted skin reads as a built tunnel inside (the Gemini cave-wall texture).

## After the owner walked it (19 December 2026)

- **Nearer the house**: the outcrop, the cave and the upper pool moved 14 m nearer it (`OUTCROP` x −173.5, z −27.5),
  the stream shortened to match, and the way from the mouth to the house's door is kept clear of trees and anything
  tall (`onCaveView`): coming out under the falls, the house is in view. (Moving the house would have moved the yard,
  the track, saved houses and the checks.)
- **Wider**: the mouth 2.8 m and 2.7 m high, the falls 3.2 m to cover it; no passage under 3.1 m across or 2.7 m high.
  The narrow way past the waking chamber, which led nowhere and read as a door, is gone: the chamber ends there.
- **Feet on the floor**: the cave's floor is 6 cm over the ground, and the hero stood on the ground under it, his feet
  in it. The floor is now walked on at its own height (`level.surfaces`, in strips).
- **The camera keeps off the rock as drawn** (the cave's shell and the outcrop's wall, cut into tiles for its rays),
  not only off the boxes of what is solid: at the start it was inside the stone.
- **Nothing through the stone at the entrance**: a fallen log of the woods lay through the cave's wall (fallen logs are
  now kept out of the rock); the wall's own hollow showed round the entrance (the wall is opened wider and the cave
  starts at the face); the wall's ivy grew in the mouth (kept out of it).
- **The pool starts at the face**, a short bank down, not in under it: under it, the cave's floor ended at a drop into
  its bed and the hero would not step off. `cave-walk.js` walks him out again.
- **Plants inside**: the house's ivy where daylight comes in, on the walls near the mouth and round the crack, and
  smaller on the floor under it.
- **Fireflies** (`world/fireflies.ts`, feature `fireflies`): soft blinking lights that drift; in the cave always, outside
  as the light goes, over both pools and in the woods between. Kept between 3 and 22 pixels across (by distance alone,
  one by the lens filled the screen). `scripts/runs/fireflies.js` at `?hour=22`.

## What was tried

1. **Built only of big rocks** (ledges, pillars, slabs): read as a pile of loaves with sky between them, and the water
   seemed to come out of the air. The owner liked how big the rocks were.
2. **One wall surface** with beds and blocks: a rock face. First drawn black (the triangles faced inward); then the beds
   read as planks (made uneven and tilted) and the joints as black slots (made shallower, and the blocks step less).
3. **The wall, with big rocks on it, and trees on top.**
4. **After the owner's look** ("the water goes upwards, too plain, the rocks don't look so good, and the house's plants on
   the stones"): the falls' direction fixed and given two layers, a lip and foam; the painted stone skin; the house's ivy.
   The skin was first rows of even blocks, which read as a built wall: now fewer, bigger, uneven blocks, laid large.
   The ivy was first lone clumps, then one great mass: now many small patches.

## Checks

`?verify` reports as before the outcrop (13 of 29, the same findings), the creature check passes. A first version that
changed the stream's course and took the trees out of the rock moved the woods' luck: a stump came onto the check's
running path, and the hero's foot went 34 cm into its roots. (See *Next*.)

## Next

- The cave inside, through the mouth (step 4).
- Getting wet walking through the falls (the wetness system: the falls as rain, in a box).
- The painted skins from Gemini for the wall (rocks.md).
- The woods' luck in streams of their own, so a change to the land does not move every bush and stump after it.
