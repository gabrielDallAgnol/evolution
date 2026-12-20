# Art brief for Gemini: the opening of the game

Written 19 December 2026. Everything the first episodes still need drawn, for Gemini to draw **and put in the game**.
The game is The Spire: an anime-style 3D game (Three.js, TypeScript). Read `AGENTS.md` first; the story and plan are in
`docs/episodes-one-and-two.md`.

The hero dies saving a child from a car and wakes at the bottom of a cave in another world, in the clothes he died in
(a hoodie and jeans), dirty, with only his e-reader. He walks out through a waterfall into the woods and finds an old
house. The cave, the falls and the woods are built; what they lack is **painted surfaces on every rock** and **his
clothes**. You may also improve the **shapes** of the rocks (see "Improving the rocks' shapes").

## How to work

- Draw the pieces **in the order below**. After each, put it in the game as its section says, check it as its section
  says, and only then go on.
- **Image settings:** a new chat for each prompt; square (1:1) at 2K where there is a setting; attach only the pictures
  the section names; paste the whole prompt block unchanged. If one thing is wrong, send one correction line in the same
  chat rather than starting over.
- **The art style of the whole game:** anime cel-shading, clean dark ink lines, flat colour areas with one or two soft
  shadow tones, warm natural colours. No photographic texture, no realism, no heavy gradients, no shine spots.
- **Do not change game code** beyond the lines each section names. Stage and commit only your own files (`AGENTS.md`,
  "Working in this folder"). Never open the game with `?fresh` in a browser the owner plays in: it erases his save.
- **Report** at the end: each picture as kept, what it is used for, the checks' results, and the screenshots.

## What to make

| # | Piece | Becomes | Needed for |
|---|---|---|---|
| 1 | [Cliff stone](#1-cliff-stone) | Tiling texture on the outcrop's face and the big rocks on it | The rock looks painted, not built |
| 2 | [Cave stone](#2-cave-stone) | Tiling texture inside the cave | The cave's walls (today they read as a built tunnel) |
| 3 | [Wet stone](#3-wet-stone) | Tiling texture by the falls, the pools and the stream | The stones round the water |
| 4 | [Boulder stone](#4-boulder-stone) | Tiling texture on the boulders in the woods | Today they read almost black under the trees |
| 5 | [The hoodie, clean](#5-the-hoodie-outfit-clean-and-dirty) | An outfit on the hero's body | What he died in |
| 6 | [The hoodie, dirty](#5-the-hoodie-outfit-clean-and-dirty) | The same outfit, as he wakes | The waking |
| 7 | [The opening card](#7-the-opening-card) | One painted picture, full screen | The first seconds of the game |
| — | [Improving the rocks' shapes](#improving-the-rocks-shapes) | Code: the shapes made in code | Optional, after the textures |

## Every rock in the game

All the rocks are made in code: no rock model is a file. Their **shape** comes from `src/game/world/rocks/rockShape.ts`
(or, for the big pieces, from their own files below); their **paint** from the rock material,
`src/game/world/rocks/rockMaterial.ts` (toon light in bands, moss on what faces up, darker hollows, a wet band low down,
and in the cave a darkness with daylight at the mouth and under a crack); and their **colour** from a skin,
`src/game/world/rocks/skins.ts`: a tiling picture, the one you draw, or one drawn in code until you do.

| Rock | Where in the world | Shape made by | Skin it wears |
|---|---|---|---|
| Boulders in the woods (46, three shapes) | Under the trees round the house | `rockShape.ts` kind `boulder`, placed by `src/game/world/forest.ts` | `boulder` |
| Stones by the water (about 200, two shapes, flattened) | Along the stream and round both pools, some awash | `rockShape.ts` kind `stone`, placed by `forest.ts` | `wet` |
| The outcrop's face and its top | The rock hill at the head of the stream, 6 m high, the falls over its middle | One surface, `wallGeometry` in `src/game/world/outcrop.ts` | `cliff` |
| Big rocks on and at the foot of the outcrop | Ledges, pillars by the cave's mouth, boulders at its ends, stones fallen by the pool | `rockShape.ts` kinds `ledge`, `pillar`, `boulder`, `stone`, `slab`, placed by `PIECES` in `outcrop.ts` | `cliff`, or `wet` near the falls |
| The cave's walls, roof and floor | Inside the outcrop's hill, from the mouth behind the falls to where he wakes | One shell, `shellGeometry` in `src/game/world/cave.ts` | `cave` |
| Every kind side by side | The rock lab, `http://localhost:5173/?rock` | `rockShape.ts` | as you set it there |

`docs/rocks.md` and `docs/outcrop.md` say how each is made and what was learnt making them.

---

## The stone textures (1 to 4)

**Since 19 December 2026 a stone drawing is only surface:** code cuts it into stones, turns and tones each, and sets
light, tint and contrast (`rocks/skins.ts`, `docs/rocks.md`). A drawing that is a little too dark or too regular is
fixed there by a number; draw again only when the grain or colour itself is wrong.

### How a stone texture gets into the game

The rocks are shaped in code (`docs/rocks.md`); their colour comes from a **skin**: a square picture that tiles both
ways, laid on from three sides by world position, so it needs no UVs. Until a skin is drawn, each stone wears one
drawn in code. To put a drawn one on:

1. Save the picture as a PNG at the path in its section (`public/assets/land/textures/`).
2. In `src/game/world/rocks/skins.ts`, set that kind's `file` to the path from `public/`, e.g.
   `cliff: { file: 'assets/land/textures/rock_cliff.png', metres: 7, fallback: 2 }`. Nothing else changes.
3. `metres` is how many metres one copy covers. Leave it, unless the blocks look too large or too small in the game.

**Make it tile.** Image generators rarely tile cleanly. After saving, check the seams (put four copies side by side,
2×2, and look at the joins). If they show, repair them: offset the picture by half its size each way (so the seams
come to the middle) and paint the cross out, or ask in the same chat with the correction line under each prompt.

**What makes a stone skin good here** (learnt from the ones drawn in code, `docs/rocks.md`): big, uneven shapes, not
small even rows (rows of even blocks read as a built wall); dark ink only in the main cracks and joints; the same
brightness and detail everywhere (no one stone that stands out, no darker corners: it repeats); no strong light from
one side (the game lights it).

**Attach for style** (all four): `public/assets/reference/outfits/hero_start/sheet.png` (for the drawing style only:
the line, the flat colours, the soft shading).

### 1. Cliff stone

Save as `public/assets/land/textures/rock_cliff.png`; set `cliff` in `skins.ts`. It covers the outcrop's face (a rock
wall about 6 m high in beds of stone about a metre thick) and the big rocks on it, 7 m to a copy on the wall.

```text
Paint a flat, repeating ROCK TEXTURE for a game. It will cover the face of a rock outcrop about six metres high, repeated side by side and one above the other. It is NOT a picture of a cliff or a landscape: the rock fills the whole image, from edge to edge.

The attached picture is ONLY a style reference. Copy its style: hand-painted anime look, dark ink lines, soft painted shading, warm natural colours. Do NOT draw anything from it.

THE ROCK
Old, weathered sedimentary stone, seen exactly straight on, showing an area about 7 metres wide and 7 metres high.

IT MUST HAVE
- Large, simple slabs of stone in uneven, roughly horizontal beds, each bed between half a metre and one and a half metres thick, a little tilted and bent, never ruler-straight.
- Each bed broken into big blocks of very different widths by a few slanted cracks, so it reads as natural stone and NOT as a built wall or brickwork.
- Warm grey-brown stone, with some blocks slightly lighter or darker, and faint ochre stains running down.
- Dark ink lines only in the main joints between beds and the main cracks; a pale thin line along the top edge of some blocks.
- The same amount of detail, the same brightness and the same colours everywhere in the image.

IT MUST NOT HAVE
- Sky, horizon, ground, grass, a top or a bottom of the cliff.
- Trees, plants, moss, flowers, water, caves, ledges, stairs, ruins, carvings, animals or people.
- Even rows of blocks of the same size: it must not look like masonry.
- One special stone, crack or stain that stands out. It would be noticed each time the image repeats.
- Strong light from one side, deep black shadows, or darker corners and edges.
- Small pebbles, sand, noise or photographic detail.

LAYOUT
One square image, 2048 x 2048, completely filled with rock, with no border or margin.
It must tile seamlessly: the left edge continues exactly into the right edge, and the top edge continues exactly into the bottom edge.
Completely flat view: no perspective and no tilt.
No text, no labels, no watermark.

Return one finished image.
```

### 2. Cave stone

Save as `public/assets/land/textures/rock_cave.png`; set `cave` in `skins.ts`. It covers the inside of the cave (walls,
arched roof and floor), 3.5 m to a copy. The game darkens it itself; draw it in daylight colours.

```text
Paint a flat, repeating ROCK TEXTURE for a game. It will cover the walls, roof and floor of a small natural cave by being repeated side by side and one above the other. It is NOT a picture of a cave: the rock fills the whole image, from edge to edge.

The attached picture is ONLY a style reference. Copy its style: hand-painted anime look, dark ink lines, soft painted shading, natural colours. Do NOT draw anything from it.

THE ROCK
Old limestone inside a cave, seen exactly straight on, showing an area about 3.5 metres wide and 3.5 metres high, painted as it would look in plain daylight (the game makes it dark).

IT MUST HAVE
- Rounded, water-worn shapes: broad smooth bulges and shallow hollows, as rock that water has run over for a very long time, with a few large flat faces between them.
- Cool blue-grey stone with a few warmer ochre streaks running down, where water has stained it.
- Dark ink lines only along the deepest folds and a few long cracks.
- The same amount of detail, the same brightness and the same colours everywhere in the image.

IT MUST NOT HAVE
- Sky, light from an opening, a cave entrance, ground, grass, water, crystals, gems, mushrooms, bones, torches, carvings, animals or people.
- Stalactites or anything that sticks out: this is a flat surface.
- Blocks, bricks or straight rows: nothing that looks built.
- One special stone, crack or stain that stands out. It would be noticed each time the image repeats.
- Strong light from one side, deep black shadows, or darker corners and edges.
- Noise, grain or photographic detail.

LAYOUT
One square image, 2048 x 2048, completely filled with rock, with no border or margin.
It must tile seamlessly: the left edge continues exactly into the right edge, and the top edge continues exactly into the bottom edge.
Completely flat view: no perspective and no tilt.
No text, no labels, no watermark.

Return one finished image.
```

### 3. Wet stone

Save as `public/assets/land/textures/rock_wet.png`; set `wet` in `skins.ts`. It covers the rocks round the falls and the
upper pool, 3.2 m to a copy. The game adds moss on what faces up; a little in the cracks is enough.

```text
Paint a flat, repeating ROCK TEXTURE for a game. It will cover the rocks around a small waterfall and its pool by being repeated side by side and one above the other. It is NOT a picture of a waterfall: the rock fills the whole image, from edge to edge.

The attached picture is ONLY a style reference. Copy its style: hand-painted anime look, dark ink lines, soft painted shading, natural colours. Do NOT draw anything from it.

THE ROCK
Dark grey stone that is always damp from spray, seen exactly straight on, showing an area about 3 metres wide and 3 metres high.

IT MUST HAVE
- Large, simple, rounded slabs with a few clean cracks between them, of very different sizes.
- Dark slate grey, darker where it is wettest, with soft painted pale highlights where light catches the wet surface.
- A little rich green moss deep in the cracks only, spread evenly over the whole image.
- Dark ink lines only in the main cracks and along the main edges.

IT MUST NOT HAVE
- Water, foam, a waterfall, sky, ground, plants other than the moss in cracks, flowers, animals or people.
- Blocks, bricks or straight rows.
- One special stone or patch of moss that stands out.
- Strong light from one side, deep black shadows, or darker corners and edges.
- Noise, grain or photographic detail.

LAYOUT
One square image, 2048 x 2048, completely filled with rock, with no border or margin.
It must tile seamlessly: the left edge continues exactly into the right edge, and the top edge continues exactly into the bottom edge.
Completely flat view: no perspective and no tilt.
No text, no labels, no watermark.

Return one finished image.
```

### 4. Boulder stone

Save as `public/assets/land/textures/rock_boulder.png`; set `boulder` in `skins.ts`. It covers the boulders in the woods,
2.5 m to a copy: rounded stones about a metre across that sit in the shade of the trees, so draw them a little lighter
than the cliff (in the shade they come out dark: today almost black).

```text
Paint a flat, repeating ROCK TEXTURE for a game. It will cover old boulders lying on a forest floor, repeated side by side and one above the other. It is NOT a picture of a boulder or a forest: the rock fills the whole image, from edge to edge.

The attached picture is ONLY a style reference. Copy its style: hand-painted anime look, dark ink lines, soft painted shading, warm natural colours. Do NOT draw anything from it.

THE ROCK
The weathered skin of old granite boulders that have lain in a forest for centuries, seen exactly straight on, showing an area about 2.5 metres wide and 2.5 metres high.

IT MUST HAVE
- Broad, gently rounded planes of stone meeting at soft edges, with a few long cracks; flecked grain in two or three tones, as granite has.
- A light warm grey with patches of pale lichen (pale grey-green and a little ochre), lighter than a cliff, so that it still reads in the shade of trees.
- Dark ink lines only in the main cracks.
- The same amount of detail, the same brightness and the same colours everywhere in the image.

IT MUST NOT HAVE
- Sky, ground, grass, leaves, moss in big patches (the game adds moss on top), water, animals or people.
- Blocks, bricks, beds or straight rows.
- One special stone, crack or patch of lichen that stands out.
- Strong light from one side, deep black shadows, or darker corners and edges.
- Noise or photographic detail.

LAYOUT
One square image, 2048 x 2048, completely filled with rock, with no border or margin.
It must tile seamlessly: the left edge continues exactly into the right edge, and the top edge continues exactly into the bottom edge.
Completely flat view: no perspective and no tilt.
No text, no labels, no watermark.

Return one finished image.
```

**Correction lines** (same chat, alone):

```text
Keep everything exactly the same, but make it tile seamlessly: the left edge must continue exactly into the right edge and the top edge exactly into the bottom edge.
```

```text
Keep the same rock and colours, but make the blocks fewer, bigger and much more uneven in size and shape: it must look like natural stone, not like a built wall.
```

```text
Keep everything exactly the same, but remove the stone that stands out, and make the brightness even across the whole image, with no darker corners.
```

### Checking the stones

1. `npm run build` passes.
2. Pictures from the game (in `scratch/shots/`), each looked at: no seams showing as lines, no stone repeating so it
   is noticed, the rock reading as natural stone and not as a built wall, the same style as the woods round it.
   - The outcrop from four places: `npm run play -- run=scripts/runs/outcrop.js`
   - The falls close up: `npm run play -- run=scripts/runs/falls.js`
   - Inside the cave and the hill from outside: `npm run play -- "?cave" run=scripts/runs/cave.js` (the cave dark,
     with light at the mouth and under the crack)
   - The woods' boulders and the stones by the pool: put the camera with `view=` (`docs/playing-from-a-command.md`);
     the hero must stand just behind the camera, or the woods between are drawn see-through.
3. `http://localhost:5173/?rock` then in the console `__ROCK__.skin('/assets/land/textures/rock_cliff.png', 3.5)`:
   every kind of rock with the skin, close up.
4. Send the owner the pictures.

---

## 5. The hoodie outfit, clean and dirty

The hero's clothes are **painted onto his body**, not modelled: a 2×2 sheet of him from four sides is drawn, checked,
cut into four views and projected onto his body's texture by `tools/paint_outfit.py`. Six outfits were made this way;
**read `docs/outfit-art.md` first** (the prompts that worked, the rules of the 3D, the checks) and
`docs/character-creation.md` (how an outfit is chosen in the game).

Two outfits: `hero_hoodie` (clean, what he died in) and `hero_hoodie_dirty` (the same, as he wakes in the cave).

**Attach** (both, in this order): `public/assets/reference/hero_base/sheet_2048.png` (his body, pose and layout) and
`public/assets/reference/outfits/hero_start/sheet.png` (his hair and the drawing style only).

### Prompt: `hero_hoodie`

```text
Create a 2x2 orthographic character outfit turnaround sheet for a 3D anime game, dressing the EXACT character from the attached reference sheets in a NEW outfit.

REFERENCE IMAGES:
- Image 1 (bald base body): Keep his EXACT body, proportions (about 6.25 heads tall), straight broad torso with NO narrow waist, face, skin tone, pose, scale, and 2x2 framing.
- Image 2 (clothed hero): Copy ONLY his EXACT short-to-medium shaggy layered warm dark chestnut brown anime hairstyle and cel-shaded line/shading style. Do NOT copy the clothes from Image 2; draw the completely new outfit described below.

LAYOUT (MATCH IMAGE 1 EXACTLY):
- Top left: FRONT view, facing straight forward, exact same A-pose (arms angled out at 45 degrees, palms open, legs straight and slightly apart).
- Top right: BACK view, seen directly from behind, exact same A-pose.
- Bottom left: LEFT side view, facing the LEFT edge of the picture, arms hanging straight down at sides.
- Bottom right: RIGHT side view, facing the RIGHT edge of the picture, exact horizontal mirror of the bottom left view.
- Same figure height across all four views, wide empty pure white (#FFFFFF) margins around every view and clear white space down the vertical and horizontal center.

OUTFIT: HERO HOODIE (ordinary modern clothes from our world: what he was wearing the day he died):
- TOP: A plain zip-up hoodie in faded dark green, zipped up to mid-chest, long sleeves ending exactly at the wrists with simple ribbed cuffs, a ribbed hem band ending at the hips. Straight, slightly loose fit over his broad trunk with NO narrow waist and NO tight tailoring. A plain grey crew-neck T-shirt shows in the open part of the zip.
- HOOD: The hood is DOWN, lying flat and neatly on his upper back and shoulders, so his head and hair are completely bare.
- BOTTOM: Straight-leg dark blue jeans, not tight, with simple drawn seams, ending at the ankles over the shoes.
- SHOES: Plain white low trainers with grey soles, following the foot closely.
- BARE HANDS AND HEAD: No gloves, no hat, hood DOWN (never up).
- PLAIN: no logos, no prints, no writing, no brand marks anywhere; no drawstrings hanging from the hood, no pockets sticking out, no belt, no bag, no jewellery, no weapons.

STYLE AND RULES:
- Anime cel-shaded game art style matching the attached sheets: clean dark ink outlines, flat colour areas with a few simple drawn fold lines and one soft shadow tone. No realism, no photographic fabric texture, no heavy gradients, no shine spots.
- Make every garment layer's edges clear and separate (hoodie with hood down, T-shirt at the neck, jeans, trainers).
- Strictly symmetrical left-to-right silhouette in front and back views (the zip down the middle). Bottom-right side view is the exact horizontal mirror of bottom-left.
- Flat straight-on orthographic views, no perspective, no three-quarter angle.
- Plain pure white background (#FFFFFF). NO ground, NO shadows, NO divider lines, NO borders, NO text, NO labels.
```

### Then, in the same chat: `hero_hoodie_dirty`

```text
Keep everything exactly the same (body, pose, hair, layout, size, every garment and its colours), but make him and his clothes dirty, as if he had woken up on the floor of a damp cave: grey-brown dust and dried mud on the knees and shins of the jeans, on the elbows and the back of the hoodie, and on the trainers; a faint smudge of dirt on one cheek and on the backs of the hands. Nothing torn, nothing wet, no blood.
```

### Putting them in the game

For each of the two (`hero_hoodie`, then `hero_hoodie_dirty`):

1. Save the sheet as `public/assets/reference/outfits/<name>/sheet.png`.
2. Check and cut it: `python3 tools/check_turnaround_sheet.py public/assets/reference/outfits/<name>/sheet.png --strict --slice public/assets/reference/outfits/<name>`.
   It must pass. If it fails, use the correction lines in `docs/outfit-art.md` and draw again.
3. Paint it onto his body: `python3 tools/paint_outfit.py <name> --check-dir scratch/outfit_masks --strict` (makes
   `public/assets/outfits/<name>/atlas_2k.jpg` and `mask_2k.png`; `--strict` must pass).
4. Add it to `OUTFITS` in `src/game/hero/heroLook.ts`: `{ id: 'hero_hoodie', name: 'Hoodie' }` and
   `{ id: 'hero_hoodie_dirty', name: 'Hoodie, after the cave' }`. Do not change which outfit is first (the default):
   that is the owner's choice.
5. Look at it: `http://localhost:5173/?lab&outfit=<name>` (the hero alone, all sides) and
   `npm run play -- "?outfit=<name>&cave" shot=hoodie_<name>` (in the cave). Hands and head must be bare and clean; no
   colour bleeding onto the skin; the zip down the middle.
6. Add a section for each to `docs/outfit-art.md` (kept attempt, rejected ones and why, the prompt, the checker's numbers).

---

## 7. The opening card

The first seconds of the game, before he wakes: black, a car horn, one painted picture, black again (story beat 1 in
`docs/episodes-one-and-two.md`). It must say *a child in a yellow raincoat was saved* without showing an accident: no
car, no hurt, no blood. The yellow raincoat is the thread of the whole story (his daughter, never said outright).

Save as `public/assets/story/opening_card.png` (a wide 16:9 picture, 2560 × 1440 if there is a setting). The waking
scene that shows it is not built yet: **save it only**; do not add code for it.

**Attach for style:** `public/assets/reference/hero_base/front.png` (the drawing style only).

```text
Paint one wide still from an anime film, the kind of quiet frame that opens a story. Landscape, 16:9.

The attached picture is ONLY a style reference for the painting style: hand-painted anime look, clean dark ink outlines, soft painted shading. Do NOT draw the person from it.

THE SCENE
A city street at dusk, in soft steady rain. The frame is low, at a small child's height. In the middle of the frame, on the pavement at the edge of a pedestrian crossing, stands a small child of about five, seen from BEHIND, in a bright yellow raincoat with the hood up, small red rubber boots, safe and standing still. The child is looking back over one shoulder toward the street, where everything is lost in a blur of warm white light, as if headlights had just passed. Wet asphalt reflects the yellow of the raincoat. The rest of the street is dark and quiet: blue-grey shapes of buildings, the soft round glow of street lamps through the rain.

MOOD
Still, sad and tender, not frightening. The only strong colour in the frame is the yellow raincoat.

IT MUST NOT HAVE
- A car, a vehicle, a crash, broken glass, a person lying down, blood or anything frightening.
- The child's face.
- Other people, text, signs with readable writing, logos, a watermark.

Return one finished image.
```

Check: the yellow raincoat is the clear centre of the picture and the only strong colour; nothing frightening; no
readable text. Send it to the owner.

---

## Improving the rocks' shapes

Optional, after the textures, and only with the checks below. The shapes are made in code, so they are improved in code.

**What a rock needs to read as stone** (`docs/rocks.md`): flat faces where it split, meeting at edges, and lumps kept
off those faces; uneven layers, never ruler-straight; no fine ripples (in the toon light a fine ripple crosses a band's
edge back and forth and draws stripes). A ball with noise is a lump, not a rock. The owner liked the outcrop built
of big rocks; flat walls read as plain.

**Where to work:**

- `RECIPES` in `rockShape.ts`: each kind's size, how many split faces and how deep, lumps, grain, layers, cracks.
  Change one number at a time and look in `?rock` (`__ROCK__.seed(n)` for other rocks of a kind,
  `__ROCK__.close('boulder')`, `__ROCK__.wire(true)`), and with `npm run play -- "?rock" run=scripts/runs/rocks.js`.
- `PIECES` in `outcrop.ts`: which big rocks stand on and at the foot of the outcrop, where, how big, turned how. Keep the
  mouth and the falls clear: the hero walks out of the cave through the falls into the pool.
- `faceOut` and `wallHeight` in `outcrop.ts`: the beds and blocks of the outcrop's face.
- `shellGeometry` in `cave.ts`: how uneven the cave's walls and roof are.

**Do not:** make any passage of the cave narrower or lower than it is (the owner could barely pass before it was
widened); move the outcrop, the cave, the pools or the house (they are placed in `outcropPlace.ts` so the house is seen
from the cave's mouth); make the woods' boulders or stones bigger than they are (the animation check finds the hero's
shin in a stone by the pool when they grow).

**Checks after any change to a shape** (all must hold):

1. `npm run build`.
2. `npm run play -- "?cave" run=scripts/runs/cave-walk.js`: it prints `"out": true` (the hero walks from where he
   wakes out through the falls).
3. `npm run play -- run=scripts/runs/outcrop-walk.js`: the hero stops at the face, not inside it.
4. `npm run play -- check=verify`: the same number of scenarios as before your change, with the same findings (compare
   the lines; a new finding means a rock is in the hero's way).
5. `npm run check:creatures`: passes.
6. Pictures, looked at, before and after, sent to the owner.

## Optional, if time allows

These were drafted in `docs/episodes-one-and-two.md` ("Prompts for Gemini"); the game does not need them yet:

- **The reader** (the e-reader's face, plain, unbranded): `public/assets/reference/props/reader.png`, for when the
  reader screen gets a drawn frame and a 3D model.
- **Impact words, a style sheet**: `public/assets/reference/ui/impact_words.png`, to compare with the impact words the
  game draws with a font (`docs/impact-words.md`).
- **The cave mouth and the falls, a look picture**: a reference for the look, not used in the game.
