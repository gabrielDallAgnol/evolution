# Drawing a creature

A creature starts as one sheet with four views, which is cut into four drawings and turned into a 3D shape, as the hero's body was. Not tried on a creature yet: make the slime first and take it all the way before spending on the rest.

1. Attach `public/assets/reference/hero_clean/front.png`, for the style. (Using the single square view gives the same style as `turnaround_4view.png` without pulling a 1 × 4 layout into a 2 × 2 sheet.)
2. Ask for a **square image, 2K** (`2048 × 2048`), one creature at a time, with the prompt below.
3. For the next creature, start a new chat, attach the same picture, and replace only the CREATURE paragraph.

## The prompt, with the slime

```text
Create a character reference sheet of ONE creature, to be turned into a 3D game model.

The attached picture is ONLY a style reference. Match its style: hand-painted anime look, clean dark ink outlines, soft painted shading, warm natural feel. Do NOT draw the boy, his clothes or any person.

CREATURE
A small, cute, elementless slime, knee-high to the boy. One single solid, plump, bubbly rounded cushion-dome body, slightly wider than tall, resting upright on a flat base, with gentle, thick, pillowy rounded bubble-lobes smoothly merged along the lower cheeks and base rim (one clean unbroken dark ink outline; no detached floating bubbles). Very light, clean, pale milky ice-blue (nearly pearl-white-blue on top, softly shading to pale sky-blue near the bottom) with no pink cheeks or other colours, so it stands out against green woods and can easily be tinted or made translucent later in 3D. Painted completely OPAQUE like smooth porcelain-jelly clay for clean 3D reconstruction: not see-through, nothing visible inside. Two simple dark oval eyes set apart on the front and a tiny calm closed smile. No leaf, no sprout, no horns, no arms, no legs, no drips, no puddle.

LAYOUT
One square image, 2048 x 2048, with exactly four views in a 2 x 2 arrangement, one centred in each quarter:
- Top left: FRONT view, looking straight at us.
- Top right: BACK view, seen from directly behind (no face at all).
- Bottom left: SIDE view, facing the LEFT edge of the picture.
- Bottom right: SIDE view, facing the RIGHT edge of the picture.
Keep wide empty pure white space around each view. Nothing touches, overlaps or is cut off.

RULES
- The same creature in all four views: same height, proportions, colours and pose.
- Flat, straight-on orthographic views at the creature's own height, with no three-quarter angle, no perspective and no tilt.
- The left and right halves of the body mirror each other.
- Features that stick out to the left and right (ears, cheeks, horns, leaves) line up narrow in the side views.
- The second side view is the exact horizontal mirror image of the first.
- Neutral standing pose, calm face, mouth closed.
- Soft, even, centred light from the front. Clear, solid, thick shapes with closed dark outlines; no strong shadows, no bright white shine spots, no loose strands or thin wisps.
- Plain pure white background (#FFFFFF).

DO NOT ADD
Ground, shadows on the ground, scenery, text, labels, arrows, borders, grid lines, effects, weapons, or extra views.

Return one finished image.
```

## The other CREATURE paragraphs

**Horned rabbit**

```text
CREATURE
A wild horned rabbit, a little bigger than a real hare. Round, sturdy body, big hind legs, short front legs. Warm brown fur with a cream belly, painted as smooth solid shapes with only a few chunky tufts. Two long thick ears standing upright and slightly apart. One short, thick, cream-coloured horn in the centre of the forehead, pointing up and forward. Dark round eyes, alert but not evil. Small round tail. It stands on all four feet, with a clear gap between the front and hind legs.
```

**Boar**

```text
CREATURE
An aggressive wild boar, as high as the boy's waist. Heavy and powerful: massive shoulders, high back, smaller hindquarters, big low head with a broad snout. Dark brown bristly fur painted as smooth solid shapes, with one chunky ridge of darker mane along the spine. Two short thick ivory tusks curving up, the same on both sides. Small angry amber eyes, an old scar across the snout. Short strong legs with dark hooves. It stands square on all four straight legs, with clear empty space between all the legs. Short tail hanging slightly away from the body.
```

**Wolf**

```text
CREATURE
A lean, dangerous forest wolf, its back as high as the boy's waist. Deep chest, narrow waist, long strong legs, big paws. Dark grey fur with a lighter muzzle, chest and belly, painted as smooth solid shapes with chunky tufts only at the neck and cheeks. Upright pointed ears, pale yellow eyes, a cold stare, mouth closed. It stands square on all four straight legs, head level, with clear empty space between all the legs. Thick tail hanging down and held clearly away from the hind legs.
```

## Checking and slicing a sheet

Run the turnaround checker before sending drawings to 3D:

```bash
python3 tools/check_turnaround_sheet.py path/to/sheet.png --strict
```

It measures square size, pure `#FFFFFF` borders, clear centre seams, per-quadrant margins and centering, height and width parity across views, front/back bilateral silhouette symmetry, and whether the two side views mirror each other and face opposite ways.

To clean off-white margins, centre all four views on one baseline, mirror the right view from the left if desired, and slice straight into `evolution-3d/raw/<name>_{front,back,left,right}.png` for `tools/image_to_3d.sh`:

```bash
python3 tools/check_turnaround_sheet.py path/to/sheet.png \
  --mirror-right \
  --slice evolution-3d/raw --name slime \
  --write-sheet scratch/slime_sheet_2048.png
```

Also verify by eye:

- For legged creatures, you can see white between the legs.
- There is no shadow under the feet or base.

`tools/image_to_3d.sh` sends the drawings to a public service: ask the owner before sending new ones.
