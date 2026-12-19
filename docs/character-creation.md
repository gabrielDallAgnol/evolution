# Making the hero: the creation screen, the masks and the palette

Built 19 December 2026. Before the game starts, the player chooses the hero's clothes and the colour of his hair, eyes
and skin, sees him change at once, and wakes in the woods wearing them.

## The screen: `?create`

http://localhost:5173/?create, and on its own before play when no hero has been made yet (`src/main.ts`,
`makingHero`). It never comes before a check or a lab (`?lab`, `?look`, `?verify`, `?moves`, `?trials`, `?water`,
`?soak`, `?armed`) nor in `npm run play`, whose pages carry `still`. `?fresh` starts a new game and so shows it again.

- **What is shown** is the game's own: his body as play loads it (`loadBodyGlb`), his VRoid hair (`heroHairMesh.ts`),
  his baked idle (`public/assets/hero/moves/hero_base/idle.json`), the game's daylight (`daylight.ts`) at the hour he
  wakes (9.30), taken down by `daytime.ts` as in play. No world: a little meadow and the sky's haze, the quiet moment
  between dying and waking (docs/story-and-world.md).
- **He turns slowly.** Drag to turn him; scroll, or *Face*, to come in to his face.
- **The choices** are four rows in one panel: clothes (three outfits), hair (9), eyes (8), skin (6). Every swatch
  changes him at once. *Wake up* (or Enter) saves the look and goes straight into play, past the title.
- **From a script**: `__CREATE__.choose({ eyes: 'green' })`, `.view('face')`, `.turn(0.6)`, `.near(1)`,
  `.light('evening')`, `.plain()` (no panel, him in the middle), `.step(1/60)`, with `.manual = true` to stop its clock.
  `npm run play -- "?create" ...` drives it (it is a lab page to the play tool).

### Which outfits

The owner chose (19 December 2026) only those a man who starts with nothing could wake in: `hero_start` (worn linen),
`villager_a` (blue smock), `villager_b` (red waistcoat). `hero_everyday`, `woodcutter` and `farmer` are for later in
play. All six have masks; `?outfit=<name>` puts any of them on, over the saved look, for testing. The list is `OUTFITS` in
`src/game/hero/heroLook.ts`.

## The look in the game: `src/game/hero/heroLook.ts`

- **Saved** in the browser's storage as `spire.hero.v1` (`{ outfit, hair, eyes, skin }`, by name), beside the house's
  `spire.house.v2`. Not cleared by `?fresh` (a new hero is made then, which writes over it).
- **Laid on** wherever his body loads: `loadBodyGlb` (`assets.ts`) gives the body the outfits are painted on
  (`hero_base`) its outfit's atlas and the recolouring; `hairMeshFor` colours the hair. So play, `?lab`, `?stage` and
  `?pose` all wear it. (`?stage` and `?pose` have no hair.)
- **Changed live** by `showLook(look)`, which updates every body and hair wearing it. `__APPEARANCE__.show(...)` does the
  same from the console in play and every lab (not `__LOOK__`: that name is the joint inspector's).

### Recolouring in the body's shader

The body's toon material gets, after `map_fragment`, the mask (`uLookMask`):

- **Skin** (mask r): the drawn colour scaled channel by channel to the chosen one (chosen over painted, in linear
  light), which keeps the drawn shading, blush and lips; and, for a tone away from the painted one, 60% of the way to the
  chosen colour at the drawn lightness (`SKIN_FLAT`). The painted tone (*warm*, the palette's `skin.painted`) leaves
  the body exactly as painted.
- **Irises** (mask g): the chosen colour times the drawn lightness over the painted iris's. The pupil stays dark; the
  drawn highlight is left out of the mask and stays white.
- With no mask, or no atlas, `uLookOn` is 0 and the body shows as painted.

## The masks: `tools/paint_outfit.py` and `tools/outfit_masks.py`

Every outfit the painter paints now also gets `public/assets/outfits/<name>/mask_2k.png` beside its atlas: **r**, the
skin that shows in that outfit; **g**, the irises. Any outfit painted later gets recolouring for free.

```bash
python3 tools/paint_outfit.py --all --check-dir scratch/outfit_masks --strict
```

It needs Pillow, numpy and scipy (`python3 -m venv scratch/pyenv && scratch/pyenv/bin/pip install pillow numpy scipy`).
On 19 December 2026 the Command Line Tools' macOS 27 SDK could not be read by its linker; the painter then builds its C
helper against Xcode's SDK by itself.

- **Kept skin.** The head and hands keep the body's own paint in every outfit. There, all is skin but the drawn
  features: dark below a lightness of 60 (brows, lashes), white (the eyes), and the irises.
- **Drawn skin.** On each outfit drawing, skin is told from cloth by hue and lightness, measured on the six outfits:
  skin lies at 119 to 137 degrees (Cb/Cr) and is mostly lighter than 140; the woodcutter's leather has the same hue but
  is darker than 116; rope and the farmer's tunic lie at 137 to 148, the red vest at 112. *Sure* skin is within 9 degrees
  of the head's hue and lighter than 125; a patch of it is kept only if coloured like skin (mean chroma 27 or more) and
  either shaded like skin (lightness spread 18 or more) or strongly coloured (38 or more). *Near* skin (13 degrees,
  lighter than 118) joins where it touches sure skin. The numbers are `SURE` and `NEAR` in `outfit_masks.py`.
- **Laid on the atlas exactly as the paint is**: the skin found on each drawing is spread past its outline by the same
  `bleed_view_c` (a picture of flags: white ground, red skin, black cloth) and projected with the same weights.
- **Irises**: beside each patch of eye white on the head, the dark disk (radius 4 to 13 texels) that stands out most
  from the ring round it; the drawn highlight in it is left out. Two found, radius 10.

### Its check

For each outfit the painter prints, and `--strict` fails on: how much of the hands and of the head is skin (all but the
features: at least 90% and 80%), how much of the painted part, and the irises found. On 19 December 2026:

| Outfit | hands | head | painted | irises |
|---|---|---|---|---|
| hero_start | 100% | 96% | 3.3% | 2 |
| villager_a | 100% | 97% | 1.9% | 2 |
| villager_b | 100% | 97% | 2.0% | 2 |
| hero_everyday | 100% | 97% | 0.7% | 2 |
| woodcutter | 100% | 97% | 3.4% | 2 |
| farmer | 100% | 96% | 14.6% | 2 |

`--check-dir` writes, per outfit, `<name>_mask.png` (the painter's four views, plain and with the skin washed magenta
and the irises cyan) and `<name>_mask_atlas.jpg`. All six were looked at: the face, neck, chest opening, forearms and
hands are in; no cloth, rope, belt, hair or boot is.

### What was tried

- *Skin by distance from the head's mean colour* (in Cb/Cr): missed the pale backs of the hands and the saturated orange
  shading on the chest; loosened, it ran into the woodcutter's jerkin.
- *Skin found on the spread paint* (after `bleed_view_c`): the thin forearms were lost in the smears. Found on the
  drawing as drawn and then spread, they are kept.
- *Kept skin by colour*, as for the drawings: the palest skin on the hands and cheeks was missed (hands 66%). All of it
  but the features is right.
- *Dark features below 85*: left the shading inside the ear painted, pink on darker skin. Below 60 it goes with the skin.
- *Recolouring skin only by scaling the drawn colour*: on darker skin, the drawing's warm shading under the chin and on
  the chest went a deep red apart from the face. Leaning 60% toward one hue at the drawn lightness keeps them together.
- The painter re-run for all six gave the same atlases (at most 8 levels apart in a few JPEG pixels, mean 0.001): the
  atlases in git were kept, and only the masks were added.

## The palette: `public/assets/palettes.json`

The one list of every colour a person can have: `hair` (root, tip and shine, for the hair's shader), `eyes` and `skin`
(each with `painted`, the colour the body's texture has, and `colours`), and `cloth` (dyes, for later). The first of each
list is the default. The creation screen reads its choices from it; the hair's colours that were in `heroHairMesh.ts`
are its first entry. Villagers and dyes made in play are to read it too.

Tuned in the game's light, morning and evening, not on white (`scripts/runs/create-sheet.js`). The hair's shader makes
reds and oranges far stronger than their hex: auburn, copper and chestnut were taken down twice to read as natural
shades. `grey` eyes were made more neutral (they read blue).

## Checking it

| What | How |
|---|---|
| Every choice, as one contact sheet | `npm run play -- "?create" run=scripts/runs/create-sheet.js size=600x600` → `scratch/shots/create_sheet.jpg` |
| Eyes and skin close up in the lab, and that cloth and hair are not tinted | `npm run play -- "?lab" run=scripts/runs/look-lab.js size=600x600` → `scratch/shots/look_eyes__sheet.jpg`, `look_skin__sheet.jpg` |
| The masks | `python3 tools/paint_outfit.py --all --check-dir scratch/outfit_masks --strict` |
| A first visit | in `npm run play`'s own browser, a same-origin frame at `/` with nothing saved: the screen comes, *Wake up* saves and plays |

Never test a first visit in the owner's browser: use `npm run play` (its own profile each time) or a dev server on
another port, which is another origin with its own storage.

## Head and neck cleanup (19 December 2026)

Three baked-in texture defects showed close up on the creation screen:
- **Dark neck band & back-of-neck hair tips**: every outfit drawing has its drawn chin outline/jaw shadow at
  `y ≈ 1.345..1.360` in `front.png` and its back hair starting at `y ≈ 1.355..1.390` in `back.png`. A single scalar
  `neck_y` (e.g. `1.395` for `villager_a`) projected both onto the 3D neck. `NECK_Y` in `tools/paint_outfit.py` now
  uses per-outfit `(front_y, back_y)` cutoffs interpolated by vertex normal Z (`1.325..1.332` in front,
  `1.335..1.372` in back), gated to the neck cylinder (`|x| <= 0.064..0.078`) or above the shoulders (`y >= 1.365`) so
  the tops of the shoulders (`y = 1.31..1.36, |x| > 0.078`) always keep their outfit cloth.
- **Baked chin/jawline black line and two brown cheek marks** on `set_hero_base.glb`'s own head texture:
  `HeroProjector._clean_base_head()` now inpaints dark pixels (`lum < 178`) in the chin/jaw zone (`y <= 1.408`, plus
  outer jaw, with the mouth strictly protected at `|x| < 0.032, y ∈ [1.409, 1.460], z > 0.105`) and the two cheek-mark
  zones (`|x| ∈ [0.060, 0.092], y ∈ [1.455, 1.498], z ∈ [0.068, 0.108]`), filling from clean skin (`lum >= 182`) and
  feathering across UV gutters so dark seam pixels never bleed back. All 6 outfits pass `--strict` with 100% hands,
  98% head, and 2 irises.
- **Close-up ink outline**: `createInkOutlineMaterial` (`src/engine3d/toonMaterial.ts`) now scales outline extrusion by
  `clamp(viewDist / 3.8, 0.22, 1.0)`, keeping gameplay/whole-body silhouettes unchanged while preventing a thick black
  outline blob around the chin, nose and shoulders in Face close-ups.
- **Tucked-in waists (no split skirts)**: because outfits are painted onto `set_hero_base.glb`'s separated thighs,
  hanging tunic skirts/aprons split between the legs like painted shorts. `HeroProjector._tuck_view()` and `TUCK_Y` in
  `tools/paint_outfit.py` replace the skirt band below each outfit's belt (`y ≈ 0.892..0.902`) down to the hem
  (`y ≈ 0.550..0.655`) with the outfit's own trouser shading sampled just below the hem, adding a subtle belt seam and
  cast shadow so every outfit wears cleanly tucked-in trousers.

## Not done yet

- *Change look* in play, and villagers dressed from the palette.
