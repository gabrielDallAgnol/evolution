# Drawing creatures and land pieces

Prompts for Gemini (Nano Banana). Each block is complete: copy the whole block and change nothing. **The slime is drawn and modelled already**, with the prompt below. See [slime-model.md](slime-model.md). So are the [horned rabbit](horned-rabbit-model.md), the [boar](boar-model.md), the [fish](fish-model.md) and the [songbird](bird-model.md), whose prompt is not kept here. The other prompts have not been tried yet.

| Prompt | Attach this picture | What the drawing becomes |
|---|---|---|
| [Slime](#slime) | `public/assets/reference/hero_clean/front.png` | 3D model, by the 3D generator |
| [Horned rabbit](#horned-rabbit) | the same | 3D model, by the 3D generator |
| [Boar](#boar) | the same | 3D model, by the 3D generator |
| [Fish](#fish) | the same | 3D model, by the 3D generator. Save as `public/assets/reference/fish/turnaround_4view.png` |
| [Wolf](#wolf) | the same | The same as the boar, and it can walk as the boar does |
| [Big tree](#the-big-tree-on-the-cliff) | `public/assets/reference/land/trees/tree_oak_a_front.png` | Leaves and bark for our own tree builder, `tools/blender/build_trees.py`. **Not** for the 3D generator |
| [Cliff rock](#the-cliff-rock) | the same as the big tree | A flat texture on the cliff. **Not** for the 3D generator |

## How to use them

1. Start a **new chat for each prompt**. Choose a **square (1:1)** image at **2K** if there is a setting for it.
2. Attach only the picture named in the table.
3. Paste the whole block.
4. Check the result against the list below. If one thing is wrong, use a correction line instead of starting again.
5. Save the creature sheets as `public/assets/reference/<rabbit, boar or wolf>/turnaround_4view.png`, the tree as `public/assets/reference/land/trees/tree_big_front.png` and the rock as `public/assets/reference/land/cliff_rock.png`.

Do not cut the creature sheet yourself: the checker below does it. `left` is the one facing the picture's left edge.

## Creatures

### Slime

As it was drawn: `public/assets/reference/slime/`. An earlier moss-green one with a sprout on top was turned down: it belonged too much to the forest, and blended into it.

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

### Horned rabbit

As it was drawn: `public/assets/reference/horned_rabbit/`. Built: [horned-rabbit-model.md](horned-rabbit-model.md).

```text
Draw a model sheet of ONE creature. It will be turned into a 3D game model by software, so accuracy and consistency matter more than a beautiful composition.

The attached picture is ONLY a style reference. Copy its style: hand-painted anime look, clean dark ink outlines, soft painted shading, warm natural colours. Do NOT draw the boy, his clothes or any person. Do not copy his pose.

THE CREATURE
A wild horned rabbit: a sturdy hare with one horn. Round solid body, large strong hind legs, shorter front legs. Alert and wild, but not evil. It lives in a dark green and brown forest, so its light fur must stand out clearly there.

IT MUST HAVE
- Light sandy-cream fur, with a paler cream belly and chest, and soft reddish-brown tips on the ears.
- Two long THICK ears, standing straight up and slightly apart.
- Exactly ONE short, thick, smooth, cream-coloured horn with a blunt tip, in the centre of the forehead, pointing up and forward.
- Dark round eyes, one on each side of the head.
- One small, round, solid tail.
- At most a few large chunky tufts of fur, on the chest and cheeks.

IT MUST NOT HAVE
- A second horn, antlers, wings, fangs or claws.
- Whiskers or any thin hairs.
- Clothes, a collar, scars or magic marks.
- Folded, bent or drooping ears.

POSE
It stands on all four feet like a hare at rest, belly lifted clear of the ground, the front feet side by side and the hind feet side by side. Hind legs naturally bent. Not jumping, not sitting upright. Head level, looking straight ahead, mouth closed.

LAYOUT
One square image, 2048 x 2048. Exactly four drawings of the same creature, in two rows of two, one centred in each quarter:
- Top left: FRONT view, the creature looking straight at us.
- Top right: BACK view, seen from directly behind.
- Bottom left: SIDE view, its head pointing to the LEFT edge of the picture.
- Bottom right: SIDE view, its head pointing to the RIGHT edge of the picture.
Leave wide empty white space around each drawing. Nothing touches, overlaps or is cut off.

HOW EACH VIEW MUST LOOK
- Front: the horn is centred between the ears, and both ears are fully visible.
- Back: both ears and the tail are visible, with no face.
- Sides: the legs on the far side are exactly hidden behind the near ones, so we see one front leg and one hind leg, with a wide gap of white between them under the belly. The two ears line up and look like one. The horn is clearly visible in front of them.
- The second side view is the exact mirror image of the first.

RULES FOR ALL FOUR DRAWINGS
- The same creature every time: same height, proportions, colours, markings and pose. Only the direction we see it from changes.
- The camera is level with the middle of the creature and exactly straight on: no three-quarter view, no view from above or below, no perspective.
- The left and right halves of the body mirror each other.
- Every shape is solid and thick, with a closed dark outline.
- Fur is painted ON smooth solid shapes. No loose hairs, no wisps, no fuzzy edge.
- White background is clearly visible between the left and right legs in the front and back views. Legs never touch or merge.
- Soft, even light from the front. No strong shadows and no bright white shine spots.
- Plain pure white background (#FFFFFF).

DO NOT ADD ANYTHING ELSE
No ground, no shadow under the creature, no scenery, no text, no labels, no arrows, no borders, no lines between the drawings, no effects, no weapons, no extra views, no close-ups, no second creature.

Return one finished image.
```

### Boar

As it was drawn: `public/assets/reference/boar/`. Built: [boar-model.md](boar-model.md).

```text
Draw a model sheet of ONE creature. It will be turned into a 3D game model by software, so accuracy and consistency matter more than a beautiful composition.

The attached picture is ONLY a style reference. Copy its style: hand-painted anime look, clean dark ink outlines, soft painted shading, warm natural colours. Do NOT draw the boy, his clothes or any person. Do not copy his pose.

THE CREATURE
An aggressive wild boar, the first truly dangerous animal of the game. Heavy and powerful: massive shoulders, high back, smaller hindquarters, and a big low head with a broad flat snout.

IT MUST HAVE
- Warm rust-red-brown fur on the body, clearly redder and lighter than tree bark.
- Near-black lower legs, and a paler, dusty tan snout and cheeks.
- One thick ridge of near-black mane along the spine from head to rump, drawn as a single chunky solid shape.
- Exactly TWO short, thick ivory tusks, one on each side of the mouth, curving up, the same size.
- Small amber eyes with heavy angry brows.
- One old pale scar straight across the top of the snout, reaching both sides.
- Two short, thick, pointed ears.
- Short strong legs with dark hooves.
- A short thick tail, hanging slightly away from the body.

IT MUST NOT HAVE
- Extra tusks or horns, spikes, armour or a saddle.
- An open mouth, visible teeth, a tongue or drool.
- Blood, fresh wounds, mud, or plants stuck to the fur.
- A thin curly pig tail or thin single bristles.

POSE
It stands still on flat ground with all four feet down and its weight even on all four upright legs, with the natural shape of the animal's hind legs, the front feet side by side and the hind feet side by side. Not walking, not sitting, not crouching. Head level, looking straight ahead, mouth closed. The anger is only in the eyes.

LAYOUT
One square image, 2048 x 2048. Exactly four drawings of the same creature, in two rows of two, one centred in each quarter:
- Top left: FRONT view, the creature looking straight at us.
- Top right: BACK view, seen from directly behind.
- Bottom left: SIDE view, its head pointing to the LEFT edge of the picture.
- Bottom right: SIDE view, its head pointing to the RIGHT edge of the picture.
Leave wide empty white space around each drawing. Nothing touches, overlaps or is cut off.

HOW EACH VIEW MUST LOOK
- Front: both tusks, both eyes and both ears are visible. The front legs hide the hind legs.
- Back: the rump, tail and hind legs, with the top of the shoulders behind them. No face.
- Sides: the legs on the far side are exactly hidden behind the near ones, so we see one front leg and one hind leg, with a wide gap of white between them under the belly. One tusk, one eye and one ear are visible.
- The second side view is the exact mirror image of the first.

RULES FOR ALL FOUR DRAWINGS
- The same creature every time: same height, proportions, colours, markings and pose. Only the direction we see it from changes.
- The camera is level with the middle of the creature and exactly straight on: no three-quarter view, no view from above or below, no perspective.
- The left and right halves of the body mirror each other.
- Every shape is solid and thick, with a closed dark outline.
- Fur is painted ON smooth solid shapes. No loose hairs, no wisps, no fuzzy edge.
- White background is clearly visible between the left and right legs in the front and back views. Legs never touch or merge.
- Soft, even light from the front. No strong shadows and no bright white shine spots.
- Plain pure white background (#FFFFFF).

DO NOT ADD ANYTHING ELSE
No ground, no shadow under the creature, no scenery, no text, no labels, no arrows, no borders, no lines between the drawings, no effects, no weapons, no extra views, no close-ups, no second creature.

Return one finished image.
```

### Fish

As it was drawn: `public/assets/reference/fish/`. Built: [fish-model.md](fish-model.md).

For the pool west of the house ([water.md](water.md)). It is seen mostly from above through green water, which is why its back is warm and its fins are bright.

```text
Draw a model sheet of ONE creature. It will be turned into a 3D game model by software, so accuracy and consistency matter more than a beautiful composition.

The attached picture is ONLY a style reference. Copy its style: hand-painted anime look, clean dark ink outlines, soft painted shading, warm natural colours. Do NOT draw the boy, his clothes or any person. Do not copy his pose.

THE CREATURE
A plump wild freshwater fish, like a stout river trout, about as long as the boy's forearm. Healthy, smooth and lively: a good catch for dinner, not a pet goldfish and not a monster. It is mostly seen from above through blue-green water, so its warm back must stand out clearly there.

IT MUST HAVE
- A rounded, solid, streamlined body: deepest just behind the head, narrowing smoothly to the tail.
- A warm amber-copper back and upper sides, golden lower sides and a pale cream belly, with soft changes between them.
- Six to eight large, round, dark brown spots on each side, high on the body, the same on both sides.
- A broad tail fin with a shallow notch, coral-orange, standing straight up and down.
- One short, rounded fin in the middle of the back, coral-orange.
- Two rounded fins low behind the gills, one on each side, held a little out from the body.
- One small rounded fin under the belly, near the tail.
- One simple curved gill line on each side.
- Large round dark eyes, one on each side of the head, and a small closed mouth.

IT MUST NOT HAVE
- Whiskers, teeth, spikes, horns, legs or long trailing fins.
- See-through, torn or paper-thin fins. Every fin is solid, opaque and thick, like a leaf of clay.
- Individually drawn scales, shiny metal, rainbow colours or glowing marks.
- A hook, fishing line, plate, water, bubbles or splashes.

POSE
It floats level and perfectly straight, as if swimming calmly, with no bend in the body or tail. Head level, mouth closed, all fins gently open and not touching each other.

LAYOUT
One square image, 2048 x 2048. Exactly four drawings of the same creature, in two rows of two, one centred in each quarter:
- Top left: FRONT view, the fish looking straight at us.
- Top right: BACK view, seen from directly behind the tail.
- Bottom left: SIDE view, its head pointing to the LEFT edge of the picture.
- Bottom right: SIDE view, its head pointing to the RIGHT edge of the picture.
Leave wide empty white space around each drawing. Nothing touches, overlaps or is cut off.

HOW EACH VIEW MUST LOOK
- Front: a tall oval body, narrower than it is high, with one eye at each side, the two side fins sticking out evenly and the back fin standing up in the centre.
- Back: the tail fin is a narrow upright shape in the centre, with the round body visible behind it and the two side fins sticking out evenly. No face.
- Sides: the whole length of the fish, with the tail, back, belly and one side fin clearly visible, and one eye.
- The second side view is the exact mirror image of the first.

RULES FOR ALL FOUR DRAWINGS
- The same creature every time, drawn at the same scale: the body is equally high in all four, with the same proportions, colours, markings and pose. Only the direction we see it from changes. The front and back views are much narrower than the side views; do not enlarge them.
- The camera is level with the middle of the creature and exactly straight on: no three-quarter view, no view from above or below, no perspective.
- The left and right halves of the body mirror each other.
- Every shape is solid and thick, with a closed dark outline.
- Soft, even light from the front. No strong shadows and no bright white shine spots.
- Plain pure white background (#FFFFFF).

DO NOT ADD ANYTHING ELSE
No ground, no shadow under the creature, no scenery, no text, no labels, no arrows, no borders, no lines between the drawings, no effects, no extra views, no close-ups, no second creature.

Return one finished image.
```

### Wolf

```text
Draw a model sheet of ONE creature. It will be turned into a 3D game model by software, so accuracy and consistency matter more than a beautiful composition.

The attached picture is ONLY a style reference. Copy its style: hand-painted anime look, clean dark ink outlines, soft painted shading, warm natural colours. Do NOT draw the boy, his clothes or any person. Do not copy his pose.

THE CREATURE
A lean, dangerous forest wolf. Deep chest, narrow waist, long strong legs, big paws. Cold and patient: a real predator, not a pet dog and not a werewolf.

IT MUST HAVE
- Dark grey fur, with a lighter grey muzzle, chest and belly.
- Two upright, pointed, thick ears.
- Pale yellow eyes with a cold stare.
- A dark nose and a long closed muzzle.
- Large chunky solid tufts of fur at the neck and cheeks only.
- One thick tail hanging down, held clearly away from the hind legs, with white background visible between them in the side views.

IT MUST NOT HAVE
- An open mouth, visible teeth, a tongue or drool.
- Horns, spikes, armour, a collar or glowing eyes.
- Blood, scars or magic marks.
- Long hanging fur that hides the legs or the belly outline.

POSE
It stands still on flat ground with all four feet down and its weight even on all four upright legs, with the natural shape of the animal's hind legs, the front feet side by side and the hind feet side by side. Not walking, not sitting, not crouching. Head level, looking straight ahead, mouth closed.

LAYOUT
One square image, 2048 x 2048. Exactly four drawings of the same creature, in two rows of two, one centred in each quarter:
- Top left: FRONT view, the creature looking straight at us.
- Top right: BACK view, seen from directly behind.
- Bottom left: SIDE view, its head pointing to the LEFT edge of the picture.
- Bottom right: SIDE view, its head pointing to the RIGHT edge of the picture.
Leave wide empty white space around each drawing. Nothing touches, overlaps or is cut off.

HOW EACH VIEW MUST LOOK
- Front: both eyes and both ears are visible. The front legs hide the hind legs.
- Back: the tail hangs straight down the middle, with the hind legs apart on either side of it. No face.
- Sides: the legs on the far side are exactly hidden behind the near ones, so we see one front leg and one hind leg, with a wide gap of white between them under the belly. One eye is visible, and the two ears line up.
- The second side view is the exact mirror image of the first.

RULES FOR ALL FOUR DRAWINGS
- The same creature every time: same height, proportions, colours, markings and pose. Only the direction we see it from changes.
- The camera is level with the middle of the creature and exactly straight on: no three-quarter view, no view from above or below, no perspective.
- The left and right halves of the body mirror each other.
- Every shape is solid and thick, with a closed dark outline.
- Fur is painted ON smooth solid shapes. No loose hairs, no wisps, no fuzzy edge.
- White background is clearly visible between the left and right legs in the front and back views. Legs never touch or merge.
- Soft, even light from the front. No strong shadows and no bright white shine spots.
- Plain pure white background (#FFFFFF).

DO NOT ADD ANYTHING ELSE
No ground, no shadow under the creature, no scenery, no text, no labels, no arrows, no borders, no lines between the drawings, no effects, no weapons, no extra views, no close-ups, no second creature.

Return one finished image.
```

## Land pieces for the cliff

### The big tree on the cliff

```text
Draw ONE single tree, for a game. Its leaves and bark will be cut out of the picture and reused, so clear, separate shapes matter more than a beautiful composition.

The attached picture is the style reference: copy its painting style, ink outlines, colours and the way leaves are grouped in clumps. It shows a DIFFERENT, ordinary oak. Do not copy its shape.

THE TREE
A very old, lone, giant oak that has stood for centuries at the edge of a high cliff. It is the landmark of the whole valley, so its outline must be easy to recognise from far away. Broad and noble, not scary.

IT MUST HAVE
- A very thick, short, slightly twisted trunk, with wide strong roots gripping the ground.
- A wide, low crown, clearly wider than the tree is tall, leaning gently to the RIGHT as if shaped by years of wind.
- One long heavy branch reaching out to the right, lower than the others.
- 10 to 14 large, rounded, solid clumps of leaves, each with its own closed dark outline. At least three are complete, with nothing in front of them.
- Warm green leaves, sunlit yellow-green on top and deeper green below.
- Brown bark with long, simple, painted grooves. The middle of the trunk is clear, with nothing covering it.

IT MUST NOT HAVE
- A swing, rope, lantern, door, face, carving, birdhouse, animal or person.
- Flowers, fruit, vines, hanging moss or falling leaves.
- Grass, soil, rocks or a piece of cliff at the base. The roots simply end.
- Loose single leaves or thin bare twigs.

LAYOUT
One square image, 2048 x 2048, with exactly one drawing: the whole tree, centred, seen straight on from the front, from the tips of the roots to the top of the crown. Wide empty white space on every side. Nothing is cut off. No perspective and no view from above or below.

RULES
- Soft, even light. No strong shadows.
- Plain pure white background (#FFFFFF).
- No ground, no shadow under the tree, no scenery, no text, no labels, no borders, no second tree.

Return one finished image.
```

### The cliff rock

```text
Paint a flat, repeating ROCK TEXTURE for a game. It will cover the face of a very high cliff by being repeated side by side and one above the other. It is NOT a picture of a cliff or a landscape: the rock fills the whole image, from edge to edge.

The attached picture is ONLY a style reference. Copy its style: hand-painted anime look, dark ink lines, soft painted shading, warm natural colours. Do NOT draw the tree.

THE ROCK
Old, weathered cliff stone, seen exactly straight on, showing an area about 20 metres wide and 20 metres high.

IT MUST HAVE
- Large, simple, blocky slabs of stone in uneven, roughly horizontal layers, with some vertical cracks.
- Warm grey-brown stone, with a few slabs slightly lighter or darker.
- Dark ink lines only in the main cracks and along the main edges.
- A little muted green moss in a few cracks, spread evenly.
- The same amount of detail, the same brightness and the same colours everywhere in the image.

IT MUST NOT HAVE
- Sky, horizon, ground, grass, a cliff top or a cliff bottom.
- Trees, bushes, roots, flowers, water, caves, ledges, stairs, ruins, animals or people.
- One special stone, crack or patch of moss that stands out. It would be noticed each time the image repeats.
- Strong light from one side, deep black shadows, or darker corners and edges.
- Small pebbles, sand, noise or photographic detail.

LAYOUT
One square image, 2048 x 2048, completely filled with rock, with no border or margin.
It must tile seamlessly: the left edge continues exactly into the right edge, and the top edge continues exactly into the bottom edge.
Completely flat view: no perspective and no tilt.
No text, no labels, no watermark.

Return one finished image.
```

## Check before using a picture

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

For swimming or flying creatures (such as the fish or bird) where a small rear fin or tucked toes appear in one of the front/back views but not the other, use `--align-vertical top` (or `center`) and `--height-mode envelope` (which checks `max(front, back)` against `max(left, right)` and compares front/back body-core heights). Add `--match-height` and `--auto-split` when normalizing a raw sheet whose side views were drawn slightly smaller or whose views drifted across the midpoint, and `--align-strip scratch/align.png` to inspect a 1 × 4 horizontal guide-line strip across all four views:

```bash
python3 tools/check_turnaround_sheet.py path/to/raw_bird.jpg \
  --auto-split --match-height --align-vertical top --mirror-right \
  --slice public/assets/reference/bird \
  --write-sheet public/assets/reference/bird/turnaround_4view.png \
  --align-strip scratch/bird_align.png

python3 tools/check_turnaround_sheet.py public/assets/reference/bird/turnaround_4view.png \
  --height-mode envelope --strict --strict-warnings
```

It needs Python with Pillow (`pip install pillow`). It measures outlines, not what is drawn, so look at the sheet as well:

**Creatures**

- Exactly four drawings, and the two side views face opposite ways.
- The same animal at the same size in all four: compare the height of the back, the ears and the eyes.
- Really straight on: the front view shows no flank, and the side views show only one eye.
- White between the left and right legs from the front and the back, and between the front and hind legs from the side.
- Nothing cut off, no shadow under the feet, no text.

**Big tree:** whole tree in the picture, at least three complete leaf clumps, a clear trunk, nothing at the roots.

**Cliff rock:** rock to every edge, and no stone that catches the eye. Image generators often miss the seamless edges; that can be repaired afterwards, so do not spend attempts on it.

## Correction lines

Send one in the same chat, with nothing else.

```text
Keep everything exactly the same, but make all four drawings the same height and the same proportions as the front view.
```

```text
Keep everything exactly the same, but the two side views must face opposite ways: bottom left faces the LEFT edge of the picture, bottom right faces the RIGHT edge.
```

```text
Keep everything exactly the same, but redraw the side views exactly from the side, with no three-quarter angle: only one eye visible, and the far legs hidden behind the near legs.
```

```text
Keep everything exactly the same, but remove the shadows and everything else on the ground. The background is plain pure white.
```

## Why the prompts say what they say

- **Four square views, 2 x 2:** each view gets 1024 x 1024, the size the hero's views were built from.
- **The hero's front drawing is attached, not his four-view sheet:** that sheet has its views in one row, which contradicts the 2 x 2 layout.
- **Legs upright and lined up:** the views must describe one pose. A side view showing all four legs apart would not agree with the front view. Legs that touch come out joined.
- **Opaque, solid, no thin hairs:** the generator makes one closed shape. See-through jelly, whiskers and wisps become lumps or holes.
- **No shine spots or strong shadows:** the drawing becomes the model's paint, and the game adds its own light.
- **No size next to the hero in the prompt:** it invites the boy into the picture. Sizes are set in the game: slime knee-high, rabbit a little bigger than a hare, boar and wolf with their backs at the hero's waist.

`tools/image_to_3d.sh` sends the drawings to a public service: ask the owner before sending new ones.
