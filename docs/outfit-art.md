# Drawing full-body outfits

Prompts and records for Gemini (Nano Banana) full-body outfit turnaround sheets for the hero (`hero_base`) and villagers. All six sheets are drawn on the hero's real body (`public/assets/reference/hero_base/sheet_2048.png`, ~6.25 heads tall, straight broad trunk with no narrow waist) in the same 2 × 2 orthographic layout used by `tools/check_turnaround_sheet.py`.

## Summary

| Outfit | Folder | Reference images attached | Attempt kept | Checker (`--strict`) |
|---|---|---|---|---|
| [`hero_start`](#hero_start) | `public/assets/reference/outfits/hero_start/` | `hero_base/sheet_2048.png` | v1 | PASS (`h_spread=0.27%`, `sym=0.988/0.977`, `mirror=0.976`) |
| [`hero_everyday`](#hero_everyday) | `public/assets/reference/outfits/hero_everyday/` | `hero_base/sheet_2048.png`, `outfits/hero_start/sheet.png` | v1 | PASS (`h_spread=0.53%`, `sym=0.987/0.982`, `mirror=0.966`) |
| [`woodcutter`](#woodcutter) | `public/assets/reference/outfits/woodcutter/` | `hero_base/sheet_2048.png`, `outfits/hero_start/sheet.png` | v1 | PASS (`h_spread=0.53%`, `sym=0.933/0.961`, `mirror=0.982`) |
| [`farmer`](#farmer) | `public/assets/reference/outfits/farmer/` | `hero_base/sheet_2048.png`, `outfits/hero_start/sheet.png` | v2 (v1 rejected) | PASS (`h_spread=0.27%`, `sym=0.986/0.981`, `mirror=0.980`) |
| [`villager_a`](#villager_a) | `public/assets/reference/outfits/villager_a/` | `hero_base/sheet_2048.png`, `outfits/hero_start/sheet.png` | v1 | PASS (`h_spread=0.53%`, `sym=0.946/0.981`, `mirror=0.982`) |
| [`villager_b`](#villager_b) | `public/assets/reference/outfits/villager_b/` | `hero_base/sheet_2048.png`, `outfits/hero_start/sheet.png` | v1 | PASS (`h_spread=0.27%`, `sym=0.987/0.983`, `mirror=0.980`) |
| [`hero_hoodie`](#hero_hoodie) | `public/assets/reference/outfits/hero_hoodie/` | `hero_base/sheet_2048.png`, `outfits/hero_start/sheet.png` | v1 | PASS (`h_spread=0.00%`, `sym=0.987/0.981`, `mirror=0.981`) |
| [`hero_hoodie_dirty`](#hero_hoodie_dirty) | `public/assets/reference/outfits/hero_hoodie_dirty/` | `outfits/hero_hoodie/sheet.png` | v1 | PASS (`h_spread=0.00%`, `sym=0.985/0.958`, `mirror=0.988`) |

Each painted atlas has a mask beside it, `mask_2k.png` (skin and irises), made by the same painter so the hero's skin and eye colours can be chosen in any outfit: see [character-creation.md](character-creation.md).

All six sheets are saved at `public/assets/reference/outfits/<name>/sheet.png` and sliced into `front.png`, `back.png`, `left.png`, and `right.png` via:

```bash
python3 tools/check_turnaround_sheet.py public/assets/reference/outfits/<name>/sheet.png \
  --strict --slice public/assets/reference/outfits/<name>
```

## Notes on references and consistency

- **Hair reference:** `docs/vroid-hair.md` and `src/game/hero/heroHairMesh.ts` describe his VRoid Studio male sample hair (`HairSample_Male.vrm`, warm dark chestnut brown `#34241a` root to `#5a3e2c` tip with `#76583f` shine). Because `node_modules` was not installed in the generation environment to render `?lab`, `hero_start` was generated from `hero_base/sheet_2048.png` with the hair described from those files. Once `hero_start` passed `--strict`, both `hero_base/sheet_2048.png` (for exact body/pose/framing) and `outfits/hero_start/sheet.png` (for exact hair and cel-shaded style only) were attached to the remaining five prompts. That kept the face, hair, proportions, and 2 × 2 framing pixel-consistent across all six sheets (`front` height 374–375 px on a 1024 × 1024 canvas).
- **Resolution warning:** Gemini image generation returned 1024 × 1024 JPEG sheets (saved losslessly as PNG). `check_turnaround_sheet.py --strict` passes all six cleanly with two non-blocking warnings: 1024 × 1024 vs recommended 2048 × 2048, and slight JPEG compression off-white (min channel 250–251) on the outer border (cleaned automatically to pure `#FFFFFF` in the sliced 1024 × 1024 tiles).
- **3D pipeline constraints honoured in every sheet:** straight broad trunk (no narrow waist or tight tailoring), hems at or above mid-thigh, bare hands and head (hoods down only), simple close-fitting footwear, no fur/fringe/tassels/chains/loose ribbons/see-through cloth, and clear separate garment edges for building one layer at a time.

---

## Outfits

### `hero_start`

- **Kept:** v1 (`public/assets/reference/outfits/hero_start/sheet.png`). Passed `--strict` on first try; proportions, pose, hair, and worn-linen simplicity all matched the spec.
- **Rejected:** none.

**Layers to build:**
- **Top:** Loose, straight-hanging undyed off-white/oatmeal linen shirt-tunic, open slit round neckline, loose 3/4 sleeves, straight hem at upper-to-mid thigh.
- **Bottom:** Loose, straight-cut worn grey-brown wool trousers tucked into foot wraps.
- **Belt:** Thick twisted hemp rope tied once around the waist.
- **Shoes:** Warm oatmeal linen cloth foot wraps bound closely around feet and lower ankles.
- **Extras:** None.

**Prompt used (v1):**
```text
Create a 2x2 orthographic character outfit turnaround sheet for a 3D anime game, dressing the EXACT character from the attached reference sheet.

REFERENCE BODY AND LAYOUT (KEEP EXACTLY):
- Use the exact same body, proportions (about 6.25 heads tall), straight broad torso with NO narrow waist, face, skin tone, pose, scale, and 2x2 framing as the attached reference sheet.
- Top left: FRONT view, facing straight forward, exact same A-pose (arms angled out at 45 degrees, palms open, legs straight and slightly apart).
- Top right: BACK view, seen directly from behind, exact same A-pose.
- Bottom left: LEFT side view, facing the LEFT edge of the picture, arms hanging straight down at sides.
- Bottom right: RIGHT side view, facing the RIGHT edge of the picture, exact horizontal mirror of the bottom left view.
- Keep the exact same figure height across all four views, with wide empty pure white (#FFFFFF) margins around every view and wide empty pure white space down the vertical center and across the horizontal center.

HAIR (ADD TO HIS BALD HEAD):
- Add short-to-medium shaggy layered VRoid-style anime boy's hair in warm dark chestnut brown, with layered bangs parting gently over the forehead and eyebrows, tapered side locks framing the ears, and layered short locks at the nape. Keep the hair clean, cel-shaded, and symmetrical enough for a turnaround.

OUTFIT: HERO START (humble, plain, slightly worn clothes he wakes up in):
- TOP: A loose, straight-hanging undyed off-white/oatmeal linen shirt-tunic with a simple open slit round neckline, loose three-quarter sleeves ending mid-forearm, and a straight hem ending at upper-to-mid thigh. Slightly worn/creased look with a few clean drawn fold lines, gathered gently by the belt, hanging straight over his broad trunk with NO tight tailoring and NO narrow waist.
- BELT: A simple thick twisted hemp rope tied once around the waist with a small neat knot centered in front (no long dangling ends).
- BOTTOM: Loose, straight-cut worn grey-brown wool trousers tucked neatly into the foot wraps.
- SHOES: Simple warm oatmeal linen cloth foot wraps bound closely around the feet and lower ankles, following the foot shape closely.
- BARE HANDS AND HEAD: No gloves, no hat, no hood, no bag, no weapons, no fur, no fringe, no tassels, no chains, no loose ribbons.

STYLE AND RULES:
- Anime cel-shaded game art style matching the attached sheet: clean dark ink outlines, flat colour areas with a few simple drawn fold lines and one soft shadow tone. No realism, no photographic fabric texture, no heavy gradients, no bright shine spots.
- Make every garment layer's edges clear and separate (tunic, rope belt, trousers, foot wraps).
- Strictly symmetrical left-to-right silhouette in front and back views. Bottom-right side view is the exact horizontal mirror of bottom-left.
- Flat straight-on orthographic views, no perspective, no three-quarter angle.
- Plain pure white background (#FFFFFF). NO ground, NO shadows on the ground, NO divider lines, NO borders, NO text, NO labels.
```

---

### `hero_everyday`

- **Kept:** v1 (`public/assets/reference/outfits/hero_everyday/sheet.png`). Passed `--strict` on first try; clean separation between hood-down cowl, moss-green tunic, belt, trousers, and low boots.
- **Rejected:** none.

**Layers to build:**
- **Top:** Straight-hanging moss-green wool tunic (one main flat colour, re-dyeable), long sleeves with simple folded cuffs, mid-thigh hem with short side vents, over an undyed linen undershirt visible only at the neckline.
- **Bottom:** Straight-cut walnut-brown wool trousers tucked into boots.
- **Belt:** Sturdy dark walnut leather belt with a simple rectangular brass buckle.
- **Shoes:** Simple dark brown leather ankle-height low boots following the foot closely.
- **Extras:** Separate undyed oatmeal wool shoulder-cowl with hood resting neatly down on the upper back and shoulders (not a cape).

**Prompt used (v1):**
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

OUTFIT: HERO EVERYDAY (his settled home clothes, humble, warm and cared-for):
- TOP: A clean, straight-hanging moss-green wool tunic (one main flat moss-green colour with simple drawn folds and seams), hem ending at mid-thigh with short neat side vents, long straight sleeves with simple folded cuffs at the wrists, and a small open V-neck showing an undyed linen-white undershirt collar peeking underneath. Straight silhouette over his broad trunk, gathered gently at the waist by the belt, NO narrow waist and NO tight tailoring.
- EXTRAS (HOOD DOWN): A separate undyed oatmeal wool shoulder-cowl with its hood resting neatly DOWN on his upper back and shoulders (short, compact, tidy collar-to-shoulder shape, NOT a cape, hood is DOWN so his head and hair are completely bare).
- BELT: A sturdy dark walnut-brown leather belt with a simple brass rectangular buckle centered in front.
- BOTTOM: Straight-cut walnut-brown wool trousers tucked neatly into the boots.
- SHOES: Simple dark brown leather low boots (ankle-height medieval turnshoe boots following the foot closely, flat soles).
- BARE HANDS AND HEAD: No gloves, no hat, hood DOWN (never up), no bag, no weapons, no fur, no fringe, no tassels, no chains, no loose ribbons.

STYLE AND RULES:
- Anime cel-shaded game art style matching the attached sheets: clean dark ink outlines, flat colour areas with a few simple drawn fold lines and one soft shadow tone. No realism, no photographic texture, no heavy gradients, no shine spots.
- Make every garment layer's edges clear and separate (hood-down cowl, moss-green tunic, leather belt, trousers, low boots).
- Strictly symmetrical left-to-right silhouette in front and back views. Bottom-right side view is the exact horizontal mirror of bottom-left.
- Flat straight-on orthographic views, no perspective, no three-quarter angle.
- Plain pure white background (#FFFFFF). NO ground, NO shadows, NO divider lines, NO borders, NO text, NO labels.
```

---

### `woodcutter`

- **Kept:** v1 (`public/assets/reference/outfits/woodcutter/sheet.png`). Passed `--strict` on first try; 3D-consistent diagonal strap and left-hip pouch across all four views while staying within silhouette symmetry limits (`sym=0.933/0.961`, `mirror=0.982`).
- **Rejected:** none.

**Layers to build:**
- **Top:** Undyed oatmeal linen work shirt with sleeves neatly rolled up to the elbows and open collar.
- **Bottom:** Sturdy straight-cut dark grey-brown wool work trousers tucked into boots.
- **Belt:** Sturdy dark brown leather work belt with rectangular iron buckle.
- **Shoes:** Sturdy mid-calf dark brown leather work boots with simple folded cuff bands.
- **Extras:** Sleeveless walnut-brown heavy wool/leather overtunic (jerkin) laced down the upper chest with mid-thigh hem; flat leather crossbody chest strap and compact leather work pouch at the left hip.

**Prompt used (v1):**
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

OUTFIT: WOODCUTTER (practical medieval countryside work clothes for chopping wood and carrying logs):
- TOP (UNDER-SHIRT): An undyed oatmeal linen work shirt with sleeves neatly rolled up to the elbows (showing bare forearms and bare hands) and a simple open collar.
- EXTRAS (SLEEVELESS OVERTUNIC / VEST): A straight-hanging sleeveless walnut-brown heavy wool/leather overtunic (work jerkin/vest) worn over the shirt, laced cleanly down the upper chest with simple leather cord, straight boxy cut over his broad trunk with NO narrow waist, hem ending at upper-to-mid thigh.
- BELT AND POUCH/STRAP: A sturdy dark brown leather work belt around the waist with a simple rectangular iron buckle centered in front, a small compact flat leather work pouch worn neatly on the belt at the hip (tucked flat so it does not poke out past the hip outline), and a simple flat leather shoulder strap resting neatly over the overtunic.
- BOTTOM: Sturdy straight-cut dark grey-brown wool work trousers tucked into the boots.
- SHOES: Sturdy mid-calf dark brown leather work boots with simple folded cuff bands at the top, following the foot and lower calf closely, flat soles.
- BARE HANDS AND HEAD: No gloves, no hat, no hood, no axe or weapons, no fur, no fringe, no tassels, no chains, no loose ribbons.

STYLE AND RULES:
- Anime cel-shaded game art style matching the attached sheets: clean dark ink outlines, flat colour areas with a few simple drawn fold lines and one soft shadow tone. No realism, no photographic texture, no heavy gradients, no shine spots.
- Make every garment layer's edges clear and separate (rolled-sleeve linen shirt, sleeveless walnut overtunic/vest, leather belt with pouch and strap, trousers, mid-calf boots).
- Strictly symmetrical left-to-right outer silhouette in front and back views. Bottom-right side view is the exact horizontal mirror of bottom-left.
- Flat straight-on orthographic views, no perspective, no three-quarter angle.
- Plain pure white background (#FFFFFF). NO ground, NO shadows, NO divider lines, NO borders, NO text, NO labels.
```

---

### `farmer`

- **Kept:** v2 (`public/assets/reference/outfits/farmer/sheet.png`). Passed `--strict` (`h_spread=0.27%`, `sym=0.986/0.981`, `mirror=0.980`) with a smooth front sash band and a single neat knot at the center back.
- **Rejected:** v1. Although v1 passed `--strict`, it drew a knotted sash tie on the front-left waist *and* a second bow tie at the center back of the same madder-rust sash. Prompting explicitly for a smooth flat front wrap with a single back knot fixed it in v2.

**Layers to build:**
- **Top:** Short, straight-hanging straw-coloured (warm pale ochre-straw) coarse linen tunic with loose short sleeves ending above the elbows and upper-thigh hem.
- **Bottom:** Loose straight-cut grey-brown linen trousers with neatly rolled cuffs just above the ankles.
- **Belt:** Woven muted madder-rust wool waist sash wrapped smoothly across the front and tied in a single flat knot at the center back.
- **Shoes:** Simple soft walnut-brown leather medieval turnshoes (low slip-on shoes following the foot closely).
- **Extras:** Short undyed linen-white half-apron worn at the waist over the front of the thighs, ending at mid-thigh, with one centered stitched front pocket.

**Prompt used (v2):**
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

OUTFIT: FARMER (humble medieval countryside field worker, practical and breathable):
- TOP: A short, straight-hanging straw-coloured (warm pale ochre-straw) coarse linen tunic with loose short sleeves ending just above the elbows (showing bare forearms and hands), simple open round neckline, straight boxy cut over his broad trunk with NO narrow waist, hem ending at upper thigh.
- EXTRAS (SHORT APRON): A short, practical undyed linen-white half-apron worn at the waist over the front of the tunic and upper thighs, ending strictly at mid-thigh (NO lower than mid-thigh), with one simple centered stitched front pocket and clean straight edges.
- BELT: A simple woven muted madder-rust wool waist sash wrapped smoothly and flatly across the front waistband of the apron (NO knot and NO hanging ends in the front view), tied neatly in a single small flat knot at the center back only.
- BOTTOM: Loose straight-cut grey-brown linen trousers with neatly rolled cuffs just above the ankles.
- SHOES: Simple soft walnut-brown leather medieval turnshoes (low slip-on leather shoes following the foot closely, flat soles).
- BARE HANDS AND HEAD: No gloves, no straw hat, no hood, no tools or weapons, no fur, no fringe, no tassels, no chains, no loose ribbons.

STYLE AND RULES:
- Anime cel-shaded game art style matching the attached sheets: clean dark ink outlines, flat colour areas with a few simple drawn fold lines and one soft shadow tone. No realism, no photographic texture, no heavy gradients, no shine spots.
- Make every garment layer's edges clear and separate (straw-coloured short-sleeved tunic, short mid-thigh linen apron, rust waist sash, rolled-cuff trousers, low turnshoes).
- Strictly symmetrical left-to-right outer silhouette in front and back views. Bottom-right side view is the exact horizontal mirror of bottom-left.
- Flat straight-on orthographic views, no perspective, no three-quarter angle.
- Plain pure white background (#FFFFFF). NO ground, NO shadows, NO divider lines, NO borders, NO text, NO labels.
```

---

### `villager_a`

- **Kept:** v1 (`public/assets/reference/outfits/villager_a/sheet.png`). Passed `--strict` on first try; distinct yoked smock-tunic and snug ochre neck scarf silhouette.
- **Rejected:** none.

**Layers to build:**
- **Top:** Straight-hanging muted woad-blue wool smock-tunic with a square-cut horizontal shoulder yoke seam, loose 3/4 sleeves, and mid-thigh hem.
- **Bottom:** Straight-cut pale oatmeal-grey wool trousers tucked into dark brown wool ankle socks/hose.
- **Belt:** Narrow walnut-brown leather hip belt with a simple brass ring clasp.
- **Shoes:** Simple walnut-brown leather low medieval turnshoes over dark ankle hose, following the foot closely.
- **Extras:** Short, neatly folded ochre-gold linen neck scarf wrapped snugly around the neck (no loose hanging tails).

**Prompt used (v1):**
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

OUTFIT: VILLAGER A (everyday medieval village craftsperson look, distinct silhouette with a yoked smock-tunic and snug neck scarf):
- TOP: A straight-hanging muted woad-blue wool smock-tunic (one main flat woad-blue colour with simple drawn folds and seams) with a distinct horizontal square-cut shoulder yoke seam, loose three-quarter sleeves ending mid-forearm, and a straight boxy hem ending at mid-thigh (NO lower than mid-thigh) over his broad trunk with NO narrow waist and NO tight tailoring.
- EXTRAS (NECK SCARF): A short, neatly folded ochre-gold linen neck scarf wrapped snugly around the neck and tucked cleanly into the collar (compact ring shape, NO long loose hanging tails).
- BELT: A narrow walnut-brown leather belt worn slightly low on the hips with a simple centered brass ring clasp.
- BOTTOM: Straight-cut pale oatmeal-grey wool trousers tucked neatly into the shoes.
- SHOES: Simple walnut-brown leather low medieval turnshoes following the foot closely, flat soles.
- BARE HANDS AND HEAD: No gloves, no hat, no hood, no bag, no weapons, no fur, no fringe, no tassels, no chains, no loose ribbons.

STYLE AND RULES:
- Anime cel-shaded game art style matching the attached sheets: clean dark ink outlines, flat colour areas with a few simple drawn fold lines and one soft shadow tone. No realism, no photographic texture, no heavy gradients, no shine spots.
- Make every garment layer's edges clear and separate (ochre neck scarf, woad-blue yoked smock-tunic, narrow hip belt, oatmeal-grey trousers, low turnshoes).
- Strictly symmetrical left-to-right outer silhouette in front and back views. Bottom-right side view is the exact horizontal mirror of bottom-left.
- Flat straight-on orthographic views, no perspective, no three-quarter angle.
- Plain pure white background (#FFFFFF). NO ground, NO shadows, NO divider lines, NO borders, NO text, NO labels.
```

---

### `villager_b`

- **Kept:** v1 (`public/assets/reference/outfits/villager_b/sheet.png`). Passed `--strict` on first try; distinct layered short-over-long silhouette (waist-length open vest over mid-thigh white tunic with fuller gathered sleeves).
- **Rejected:** none.

**Layers to build:**
- **Top:** Straight-hanging undyed linen-white long-sleeved tunic with fuller relaxed sleeves gathered into narrow wrist cuffs, upper-to-mid thigh hem.
- **Bottom:** Straight-cut dark walnut-brown wool trousers tucked into ankle boots.
- **Belt:** Broad dark grey-brown woven cloth waist sash wrapped smoothly beneath the vest edge.
- **Shoes:** Simple dark brown leather cuffed ankle boots following the foot closely.
- **Extras:** Short, boxy, open-front sleeveless madder-red wool waistcoat/vest ending cleanly at the waist.

**Prompt used (v1):**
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

OUTFIT: VILLAGER B (everyday medieval village townsfolk look, distinct layered silhouette with a short open-front vest over a fuller-sleeved tunic and broad cloth sash):
- TOP (UNDER-TUNIC): A straight-hanging undyed linen-white long-sleeved tunic with slightly fuller, relaxed sleeves gathered neatly into narrow wrist cuffs, hem ending cleanly at upper-to-mid thigh. Straight cut over his broad trunk with NO narrow waist.
- EXTRAS (SHORT OPEN-FRONT VEST): A short, boxy, open-front sleeveless madder-red wool waistcoat/vest (one main flat muted madder-red colour) ending cleanly at the waist, worn unbuttoned/open over the white tunic so the tunic front and lower hem show clearly below it.
- BELT: A broad dark grey-brown woven cloth waist sash wrapped smoothly around the waist just under the vest's bottom edge (clean flat wrap, no loose hanging tails).
- BOTTOM: Straight-cut dark walnut-brown wool trousers tucked neatly into ankle boots.
- SHOES: Simple dark brown leather ankle boots with a small neatly folded cuff at the ankle, following the foot closely, flat soles.
- BARE HANDS AND HEAD: No gloves, no hat, no hood, no bag, no weapons, no fur, no fringe, no tassels, no chains, no loose ribbons.

STYLE AND RULES:
- Anime cel-shaded game art style matching the attached sheets: clean dark ink outlines, flat colour areas with a few simple drawn fold lines and one soft shadow tone. No realism, no photographic texture, no heavy gradients, no shine spots.
- Make every garment layer's edges clear and separate (short open-front madder-red vest, white long-sleeved tunic, broad grey-brown cloth sash, walnut trousers, cuffed ankle boots).
- Strictly symmetrical left-to-right outer silhouette in front and back views. Bottom-right side view is the exact horizontal mirror of bottom-left.
- Flat straight-on orthographic views, no perspective, no three-quarter angle.
- Plain pure white background (#FFFFFF). NO ground, NO shadows, NO divider lines, NO borders, NO text, NO labels.
```

---

### `hero_hoodie`

- **Kept:** v1 (`public/assets/reference/outfits/hero_hoodie/sheet.png`). Passed `--strict` on first try (`height_spread=0.00%`, `sym_iou=0.987/0.981`, `mirror_iou=0.981`, `L/R_w_diff=1.18%`; mask check `hands 100%`, `head 98%`, `painted 1.0%`, `irises 2` -> PASS). Clean zip centered down the middle, hood lying flat on upper back, bare hands and head with no colour bleed.
- **Rejected:** none.

**Layers to build:**
- **Top:** Plain faded dark green zip-up hoodie zipped to mid-chest over a plain grey crew-neck T-shirt, ribbed wrist cuffs and hip hem, hood lying flat down on the upper back and shoulders.
- **Bottom:** Straight-leg dark blue jeans ending at the ankles over the shoes.
- **Shoes:** Plain white low trainers with grey soles, following the foot closely.
- **Extras:** None.

**Prompt used (v1):**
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

---

### `hero_hoodie_dirty`

- **Kept:** v1 (`public/assets/reference/outfits/hero_hoodie_dirty/sheet.png`), edited directly from `hero_hoodie/sheet.png`. Passed `--strict` on first try (`height_spread=0.00%`, `sym_iou=0.985/0.958`, `mirror_iou=0.988`, `L/R_w_diff=0.00%`; mask check `hands 100%`, `head 98%`, `painted 0.9%`, `irises 2` -> PASS). Grey-brown cave dust and dried mud on the knees, shins, elbows, back of the hoodie, and trainers, with subtle dirt smudges on cheek and hands; nothing torn, nothing wet, no blood.
- **Rejected:** none.

**Layers to build:**
- Same garments as `hero_hoodie`, weathered with grey-brown cave dust and dried mud from waking on the cave floor.

**Prompt used (v1, from `hero_hoodie/sheet.png`):**
```text
Keep everything exactly the same (body, pose, hair, layout, size, every garment and its colours), but make him and his clothes dirty, as if he had woken up on the floor of a damp cave: grey-brown dust and dried mud on the knees and shins of the jeans, on the elbows and the back of the hoodie, and on the trainers; a faint smudge of dirt on one cheek and on the backs of the hands. Nothing torn, nothing wet, no blood.
```

