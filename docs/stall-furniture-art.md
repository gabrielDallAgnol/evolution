# Drawing the stall's furniture

> Written on 24 December 2026. The owner wants what the peddler sells ([people.md](people.md), "The stall") to be real 3D
> models that look good, not shapes made in code: drawn in Gemini (Nano Banana), then turned into 3D by the same road as
> the creatures ([creature-art.md](creature-art.md)). Nothing here has been tried yet.

Each prompt is complete: start a **new chat**, choose a **square (1:1)** image at **2K**, attach
`public/assets/reference/hero_base/front.png` as the style picture, paste the whole block, and change only the two
lines marked CHANGE. Save the result as `public/assets/reference/stall/<name>/turnaround_4view.png`.

## What to draw first

Things he cannot make from logs, one of each kind of stuff, so the road is proved on all of them before many are drawn:

| Name | Stuff | What it is for in the game |
|---|---|---|
| `bed` | wood, cloth | Sleeping ends the day (the end card) |
| `stove` | iron | Cooking; warmth at night |
| `lamp` | iron, glass (drawn opaque) | Light that keeps the gloom off |
| `armchair` | wood, cloth | A seat by the stove |
| `cupboard` | wood | Keeps what he has gathered |
| `window` | wood, glass (drawn opaque) | Set into a wall of the house |

## The prompt

```text
Create a reference sheet of ONE piece of furniture, to be turned into a 3D game model.

The attached picture is ONLY a style reference. Match its style: hand-painted anime look, clean dark ink outlines, soft painted shading, warm natural feel. Do NOT draw the boy, his clothes or any person.

OBJECT
CHANGE: A single wooden bed for one person, as a village carpenter would make it: a low frame of thick warm oak posts and boards, a plump straw mattress, one fat pillow, and a folded patchwork quilt in faded red, cream and blue lying flat on the mattress. Headboard a little taller than the footboard, with one simple carved heart.
Sturdy, chunky and a little toy-like, as doll's-house furniture is: every part thick enough to hold between two fingers. One solid object standing upright on a flat floor.

LAYOUT
One square image, 2048 x 2048, with exactly four views in a 2 x 2 arrangement, one centred in each quarter:
- Top left: FRONT view, looking straight at us.
- Top right: BACK view, seen from directly behind.
- Bottom left: SIDE view, with the object's front facing the LEFT edge of the picture.
- Bottom right: SIDE view, with the object's front facing the RIGHT edge of the picture.
Keep wide empty pure white space around each view. Nothing touches, overlaps or is cut off.

RULES
- The same object in all four views: same height, proportions, colours and details.
- Flat, straight-on orthographic views at the object's own height, with no three-quarter angle, no perspective and no tilt.
- The second side view is the exact horizontal mirror image of the first.
- Everything painted completely OPAQUE, for clean 3D reconstruction: glass is drawn as a flat pale blue-grey panel, never see-through. Cloth lies close and thick, with no loose hanging corners, fringes, cords or tassels.
- No thin parts: no wires, thin bars, spindles, thin handles or gaps narrower than a finger. Legs and rails are thick. Doors and drawers are shut.
- Soft, even, centred light from the front. Clear, solid shapes with closed dark outlines; no strong shadows, no bright white shine spots.
- Plain pure white background (#FFFFFF).

DO NOT ADD
Ground, shadows on the ground, a room, scenery, other objects, things lying on it, text, labels, arrows, borders, grid lines, effects, or extra views.

Return one finished image.
```

### The OBJECT line for the others

- **stove**: `A small cast-iron wood stove on four short thick legs: a squat rounded black-iron body with a domed top, one round cooking plate on top, a shut door on the front with a thick knob and a small flat orange panel for the fire's glow, and a short fat stovepipe rising from the back of the top. Dark warm grey iron with soft brown rust at the edges.`
- **lamp**: `A standing oil lantern as tall as a man's knee: a wide round iron base, a thick iron frame of four posts, four flat pale warm-yellow panels between them (drawn opaque), and a pointed iron cap with one thick ring on top. Dark warm grey iron.`
- **armchair**: `A deep, low armchair: a thick oak frame with four fat short legs, a plump seat cushion and a rounded back cushion in faded moss-green cloth with a few large plain patches, and wide padded arms.`
- **cupboard**: `A waist-high cupboard of warm oak boards with two shut doors, each with one thick round wooden knob, a thick top board that overhangs a little, a plain plinth, and one simple carved leaf on each door.`
- **window**: `A square window as wide as a man's forearm is long: a thick oak frame, one thick cross of wood dividing it into four panes drawn as flat pale blue-grey panels (opaque), a deep sill board at the bottom and two shut board shutters folded flat against the frame at the sides.`

## Check before using a picture

`python3 tools/check_turnaround_sheet.py <sheet> --strict` checks the white margins, that the views are one height and
that the two side views mirror each other; `--slice` cuts the four views for `tools/image_to_3d.sh`. A piece of
furniture's front and back need not match, so read its symmetry line as advice.

By eye: the four views are one object; nothing is thinner than a finger; nothing is see-through; nothing lies on it;
the back view shows the back.

## From the drawing to the stall

1. `check_turnaround_sheet.py --slice`, then `tools/image_to_3d.sh <name> 1234 384 "front back left right"`. That sends
   the drawings to a public service: **ask the owner before sending new ones**.
2. A build script in Blender, like an animal's (`tools/blender/build_<animal>.py`) with no bones: clean the shape, cut the
   triangles to a budget (about 1,500 for a small piece, 3,000 for a bed), paint it from the four views, set its foot on
   the ground and its size in metres, and write `public/assets/stall/<name>.glb`. **This step needs Blender, which is on
   the owner's Mac and not in the cloud.** It is not written yet.
3. In the game: the stall sells a model by name in place of a plan's parts (`trade.ts`), and a bought thing is a toy of
   the gift as now (`layToy` in `smallBuild.ts` would take a model as well as a plan).

## Ready-made models instead

Free sets of low-poly furniture exist under licences that allow any use (Kenney's furniture kit and Quaternius's packs
are the usual ones; check each licence when downloading). They are quick and consistent with each other, but they are
flat-coloured and angular, and this game's look is hand-painted with ink lines: beside the hero and the house they
would read as from another game. Worth using only as stand-ins while the drawn ones are made.
