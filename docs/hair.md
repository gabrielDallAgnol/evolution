# The hero's hair

The hair is grown by the game, not modelled or painted: tapered locks on the scalp, any length, that
move with the head, fall with gravity and go with the wind. Begun 16 December 2026.

## How the body and the hair are made

1. **A body with no hair to speak of.** The four drawings were edited by Gemini to cut his hair down
   to a close dark cap that follows the skull, ears and forehead clear
   (`public/assets/reference/hero_clean/turnaround_bald.jpg`, cut to `bald/front.png` and the rest so
   that the body under the neck lies on the old drawings to 2–4% of brightness). The body is built from
   them as any body is (AGENTS.md, "Building a body").
2. **The face:** `tools/face_sheet.py` fits the drawn faces to the new head (docs/face.md).
3. **The drawn hair's shape:** `tools/blender/hair_shape.py` (below).
4. **The scalp and the skin:** `tools/blender/build_hair.py` fits an ellipsoid to the points painted
   as the hair's cap, measures the hairline and the nape, and writes them to
   `public/assets/hero/hair/<body>.json`. It paints the scalp one dark colour and the head's skin the
   drawn face's colour (the ears keep their ink).
5. **The hair:** `src/game/hero/heroHair.ts` grows the locks from that file when the body is put on, and
   hangs them on the Head bone.

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/face_sheet.py -- --body hero_clean
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_hair.py -- --name hero_clean
```

## How the locks grow (`growHair`)

The aim is the drawing's hair: anime, messy, full, spiky at its edges; not flat shingles.

- **The drawn shape** (`shell`): `tools/blender/hair_shape.py` takes the hair-painted points of the body
  built from the drawings with their hair (`evolution-3d/raw/hero_clean_with_hair/`), moves them onto the bald
  head by the eyes (found by their whites) and the bridge of the nose, and keeps, in 36 x 18 directions, how far
  the hair stood off the scalp: about 3.7 cm on top, 4.5 at the sides, 7.6 behind, 9 at most.
  ```bash
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/blender/hair_shape.py -- --name hero_clean
  ```
- **The mass:** a smooth hood over the scalp out to 0.8 of that shape, thinning to the scalp over its last
  2.5 cm at the hairline, over the ears and at the nape. Nothing of the head shows between the locks.
- **The locks** lie on the mass and stand a little proud of it toward the tip, which flicks out:
  - *outer* locks, combed away from the crown and down (most of them);
  - *spikes* on the crown that stand up and out, as drawn;
  - the *fringe*, a row along the hairline and one behind it, forward and down over the forehead to the brows.
  Past the widest part of the head a lock hangs, clear of the head. Nothing goes over the eyes.
- **A lock's shape:** a diamond with a ridge along its top, so the light gives it a lit side and a dark side;
  wide for most of its length, then to a sharp point.
- **Colour:** dark at the root, warmer and lighter to the tip, from the drawn face's own hair; a band of shine
  near the top of each lock, placed and sized differently for each of sixteen shades, which round the head reads
  as anime hair's ring of light; drawn with hard edges. Ink line 4.8 mm.
- **Style** (`HairStyle`): `length` (a crown lock, metres; 0.1 as grown: the shape is the drawn one at this
  length, thinner shorter and fuller longer), `locks` (75), `width` (8.5 cm), `volume` (used where there is no
  drawn shape), `seed`. `restyle({ ... })` grows it again at once; the same seed grows the same hair.
  `scratch/hair/styles_compared.jpg` set 110, 75 and 55 locks side by side in the game's light (16 December);
  75 was taken.

## How it moves (vertex shader, `HeroHair.update`)

Every point moves by how far along its lock it is (`uv.y`), so roots stay and tips swing:

| What | How |
|---|---|
| The head's acceleration | a spring (2.4 Hz for hair as grown, slower for longer, damping 0.32); 0.3 of the head's acceleration pushes it; at most 3.5 cm for hair as grown |
| Gravity | as the head tips, the tips go toward the ground (2.2 cm for hair as grown) |
| Turning | a second spring on the head's turn: the locks fan round and come back |
| Wind | `heroWind` in game.ts (a light breeze now), with gusts that travel across the head |
| The head | no point of a lock goes inside the scalp's ellipsoid |

The ink line round the hair moves with it (the same shader on the outline).

## Checking it

- `?lab`, row **hair**: *short*, *as grown*, *long*, *longer*, and *still* (no movement).
- `npm run play -- "?lab" run=scripts/runs/hair.js size=500x500`: the tips' offset and the locks' turn
  through standing, a run, a stop, a quick turn; and pictures from the side through the stop
  (`scratch/shots/hair_stop__sheet.jpg`). The stop swings the fringe forward and it settles in about
  a third of a second.
- From the console: `__HAIR__()`; `.restyle({ length: 0.14 })`, `.freedom = 0`.

## What was tried and did not work

- **Grown locks on the bare scalp** (16 December, first try): flat lens-shaped locks lying on the head read as
  shingles or a pine cone, nothing like the drawing. Locks raised to the drawn shape with nothing under them
  floated in loose layers, like a nest. The mass under the locks is what made it read as hair.
- **Hair modelled in Blender to fill the painted hair's shape.** Clumps grown to the old hair's outline
  looked like straw, then like a pine cone, and could not grow or move. Growing them in the game,
  from a few numbers, is what made length and movement cheap.
- **Taking the painted hair off the old body.** The hair was the head's outer layer, with folds lying
  inside each other. Pulling the points onto a smooth head left a crumpled surface; relaxing them
  tore holes; cutting the hair away and putting in a smooth new head worked, but took the ears with it
  and left a seam round the face. Drawing and building the body again without hair replaced all of it.
- **Colours read from Blender as if in linear light.** An 8-bit image's pixels come from Blender as
  drawn (sRGB); converting them made the skin dark orange and the hair black.

## Not done yet

- **Modelled hairstyles for hero_base** (planned 17 December 2026): the grown locks read as shards close up. Seven styles are to
  be drawn on hero_base's bald head ([hairstyle-art.md](hairstyle-art.md)), made 3D by the generator, cut down to the hair
  by the bald head, painted by the game and moved by spring bones. The first, the shaggy crop, is on hero_base
  (`src/game/hero/heroHairMesh.ts`, `tools/blender/fit_hair.py`, `tools/blender/merge_heads.py`), and moves on two springs;
  see hairstyle-art.md, "On the hero".

- **The bald body crushes more skin in a crouch than the body before it.** The body built on 16 December
  passes all 11 checks of the body report, but `npm run play -- check=verify:roll,eat,lift` fails all three on
  skin crushed past 550 triangles: roll 557, lifting a log 801, eating 567 (the body before it passed roll and
  lift; eating fails on both, because it "did not begin"). `run=scripts/runs/skin-strain.js`: eating 613 crushed
  (was 455), drinking 516 (was 397), nearly all of it in the thighs, shins and lower spine: the new shape's legs
  and hips, not the head. See docs/character-checks.md on the skin in a crouch.

- The hair does not grow with the game's days yet: `restyle({ length })` is there for it, and the
  length would have to be saved with the game.
- The wind is a fixed breeze: it should come from the weather when there is wind in it.
- Gear that covers the head (a helmet) does not hide the hair yet.
