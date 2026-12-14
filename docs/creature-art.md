# Drawing a creature

A creature starts as one sheet with four views, which is cut into four drawings and turned into a 3D shape, as the hero's body was. Not tried on a creature yet: make the slime first and take it all the way before spending on the rest.

1. Attach `public/assets/reference/hero_clean/turnaround_4view.png`, for the style.
2. Ask for a **square image, 2K**, one creature at a time, with the prompt below.
3. For the next creature, start a new chat, attach the same picture, and replace only the CREATURE paragraph.

## The prompt, with the slime

```text
Create a character reference sheet of ONE creature, to be turned into a 3D game model.

The attached picture is ONLY a style reference. Match its style: hand-painted anime look, dark ink outlines, soft painted shading, warm natural colours. Do NOT draw the boy.

CREATURE
A small forest slime, knee-high to the boy. A smooth, rounded dome, slightly wider than tall, with a flat base and a soft, thick lower edge. Moss green, lighter on top and darker near the ground. Fully OPAQUE, like thick jelly: not see-through, and nothing visible inside. Two simple dark oval eyes on the front and a tiny calm mouth. One small two-leaf sprout on the very top, in the centre. No arms, no legs, no drips, no puddle.

LAYOUT
One square image, 2048 x 2048, with exactly four views in a 2 x 2 arrangement:
- Top left: FRONT view, looking straight at us.
- Top right: BACK view.
- Bottom left: SIDE view, facing the LEFT edge of the picture.
- Bottom right: SIDE view, facing the RIGHT edge of the picture.
Keep wide empty space around each view. Nothing touches, overlaps or is cut off.

RULES
- The same creature in all four views: same size, proportions, colours and pose.
- Flat, straight-on views at the creature's own height, with no perspective and no tilt.
- The left and right halves of the body mirror each other.
- Neutral standing pose, calm face, mouth closed.
- Soft even lighting. Clear, solid shapes, with no loose strands or thin wisps.
- Plain pure white background.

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

## Before using a sheet

- All four views are the same animal at the same size, and the two sides face opposite ways.
- You can see white between the legs.
- Nothing is cut off, and there is no shadow under the feet.

`tools/image_to_3d.sh` sends the drawings to a public service: ask the owner before sending new ones.
