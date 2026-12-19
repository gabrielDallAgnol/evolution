# Drawing the hero's hairstyles

Prompts for Gemini (Nano Banana): one head sheet per hairstyle, drawn on hero_base's own bald head, for the 3D generator
(`tools/image_to_3d.sh`). The hair will be cut from the generated head by hero_base's bald head and painted by the game.
Written 17 December 2026 from the owner's sheet of six styles, and a long one the owner asked for. Each block is complete: copy the
whole block and change nothing.

| Style | Attach | Save the result as |
|---|---|---|
| [Messy shaggy crop](#messy-shaggy-crop) | `public/assets/reference/hero_base/hair/bald_heads.png` | `public/assets/reference/hero_base/hair/messy-shaggy-crop.png` |
| [Practical topknot](#practical-topknot) | `public/assets/reference/hero_base/hair/bald_heads.png` | `public/assets/reference/hero_base/hair/practical-topknot.png` |
| [Textured undercut](#textured-undercut) | `public/assets/reference/hero_base/hair/bald_heads.png` | `public/assets/reference/hero_base/hair/textured-undercut.png` |
| [Short adventurer braid](#short-adventurer-braid) | `public/assets/reference/hero_base/hair/bald_heads.png` | `public/assets/reference/hero_base/hair/short-adventurer-braid.png` |
| [Spiky anime adventurer](#spiky-anime-adventurer) | `public/assets/reference/hero_base/hair/bald_heads.png` | `public/assets/reference/hero_base/hair/spiky-anime-adventurer.png` |
| [Rustic curly shag](#rustic-curly-shag) | `public/assets/reference/hero_base/hair/bald_heads.png` | `public/assets/reference/hero_base/hair/rustic-curly-shag.png` |
| [Long loose hair](#long-loose-hair) | `public/assets/reference/hero_base/hair/bald_heads.png` | `public/assets/reference/hero_base/hair/long-loose-hair.png` |

`bald_heads.png` is the four heads of `public/assets/reference/hero_base/sheet_2048.png` cut out and enlarged 2.33 times,
each in its quarter. Gemini draws on top of it, so each new sheet lines up with it and with the body.

## The sheets as drawn (17 December 2026)

Six of the seven came back from Gemini on the first try (long loose hair not yet drawn). Each was saved at 2048 px over
`bald_heads.png`. Gemini kept the head and body where they were: across the four views, the body below the neck differs
from the bald heads by 0.45 to 1.2% of brightness (the braid's front view is highest because the braid lies on the
chest), and the shoulders' outline moved 2 px at most. The backgrounds are white to within 1%.

What each will ask of the 3D step:

| Style | For the 3D step |
|---|---|
| Messy shaggy crop | Good clumps. A lock falls between the brows close to the face, and a few thin hairs stand on the crown: both may melt into the head. |
| Practical topknot | The cleanest shape: smooth hair close on the skull and one round bun. The cord's loose ends are too thin to come out and may be added by hand. |
| Textured undercut | The clipped sides are only paint on the scalp, with no thickness, so cutting by the bald head drops them: paint them on the scalp instead. The top is good. |
| Short adventurer braid | The braid lies on the collarbone and against the neck, so it will fuse with the body. A braid is easier to model (three twisted tubes along a curve) than to generate. |
| Spiky anime adventurer | Big separate spikes with clear outlines; the tips may come out rounded. |
| Rustic curly shag | The curls are the finest detail of all: expect a bumpy mass, with the curls painted on. |

## First shapes from the 3D generator (17 December 2026)

Spiky and topknot sent to Hunyuan3D-2mv (`tools/image_to_3d.sh hair_<style> 1234 384 "front back left right"`, each
sheet cut into its quarters as `evolution-3d/raw/hair_<style>_<view>.png`). Shapes in `evolution-3d/raw/hair_*_shape_white.glb`
(810k and 680k triangles); pictures from five sides in `scratch/hair3d/`.

- **Spiky:** the big spikes at the front and crown came out as drawn, and the fringe stands off the face. The back
  of the head did not: a melted, lumpy mass with drops and small loose pieces floating off it. As it is, it falls short
  of the reference. It needs loose pieces removed, a smoothing remesh, and the back rebuilt or taken from another seed.
- **Topknot:** the bun, its cord and the two loose locks came out well. The hair pulled tight on the skull is only the
  skull's own surface, as expected: that part is paint, on a thin shell over the scalp.
- Both busts are far more muscular than the drawing; they are thrown away, only the hair is kept.

## Versions for the 3D generator

*17 December 2026.* The first shapes (spiky and topknot) came out rough because the generator reads paint as shape:
the strand lines, scratchy strokes and shine in the drawings became thin loose strands, drops and lumps, worst at the back
of the head where Gemini had painted the most small strokes. So each sheet is redrawn once more, for the generator only:
the same hair, painted as plain shapes. The detailed sheet stays the guide for colour; the game paints its own strands.

What changes, and why:

| In the drawing | Became in 3D | In the redraw |
|---|---|---|
| Strand lines and texture strokes inside clumps | Thin strands and grooves | One flat brown and one soft shadow per clump |
| Shine bands and light streaks | Bumps and ridges | None |
| Small flicks, wisps, lone hairs | Drops and loose floating pieces | Merged into big clumps; none narrower than an eye |
| Many small clumps at the back | A melted, lumpy mass | Few big layered clumps, each outlined, with a shadow under it |
| Clumps lying flat on the skin with no shadow | Hair fused to forehead and neck | A thin shadow under every clump that lifts off |

How to use them: a new chat for each; attach the style's own sheet, `public/assets/reference/hero_base/hair/<style>.png`
(not the bald heads); paste the block; save the result as `public/assets/reference/hero_base/hair/<style>_3d.png`.
The long hair has no sheet yet: draw it first with its prompt above, then this.

### Spiky anime adventurer for the generator

Attach `public/assets/reference/hero_base/hair/spiky-anime-adventurer.png`.

```text
Redraw the attached head model sheet for 3D reconstruction software. The software turns the painting into a 3D shape: it reads every painted line, stroke and shine as a bump or groove in the surface. So this version must show the SHAPE of the hair as simply and clearly as possible, not its texture.

KEEP EXACTLY THE SAME
- The four views, their places in the picture and their size.
- The boy's face, ears, neck, shoulders and chest, untouched.
- The hairstyle's design: the same clumps in the same places, the same outline, the same length and height.

CHANGE ONLY HOW THE HAIR IS PAINTED
- Paint each clump in ONE flat mid brown, with ONE soft darker brown only where a clump is in shadow: underneath it, where it tucks under the clump above, and in the gaps between clumps. No other tones.
- NO strand lines, NO hair-texture strokes, NO scratchy marks inside the clumps.
- NO shine, NO highlight bands, NO white or light streaks.
- Keep ONE clean dark outline round each clump and round the whole hair. No other lines.
- FEWER, BIGGER clumps: merge the small ones into the large ones next to them. No clump is narrower than the width of one of his eyes, anywhere along its length except the very last part of its tip.
- No loose single hairs, no thin wisps, no tiny flicks, no hairs standing up alone on the crown, no detached bits.
- Each tip is a solid point: wide at its root, tapering, with a firm sharp end, never needle-thin or frayed.
- Where a clump lifts off the head (the fringe over the forehead, the clumps over the ears, the spikes at the back), show a thin soft shadow on the skin or hair under it, so it clearly stands apart from the head.
- The BACK view matters most: draw it as clearly layered big clumps, each with its outline and its shadow under it. Nothing smudged, nothing lumpy, no mass of small curls or scribbles.
- The hair is identical in all four views: the same number of clumps, the same height on top, the same length at the nape and over the ears.
- The skin stays plain and evenly lit. Light comes evenly from the front. White background (#FFFFFF).

THIS HAIRSTYLE
Spiky anime adventurer: about 7 big spikes on the crown and back of the head, 4 shorter spikes over the forehead, 3 at each side over the ears. The two biggest spikes on top stay as tall as now. Every spike as thick at its root as the ones in front are; the back spikes as big and clear as the front ones, each pointing back and out. Leave out the small flicks round the edge of the outline.

Return one finished image, the same size as the attached one.
```

### Practical topknot for the generator

Attach `public/assets/reference/hero_base/hair/practical-topknot.png`.

```text
Redraw the attached head model sheet for 3D reconstruction software. The software turns the painting into a 3D shape: it reads every painted line, stroke and shine as a bump or groove in the surface. So this version must show the SHAPE of the hair as simply and clearly as possible, not its texture.

KEEP EXACTLY THE SAME
- The four views, their places in the picture and their size.
- The boy's face, ears, neck, shoulders and chest, untouched.
- The hairstyle's design: the same clumps in the same places, the same outline, the same length and height.

CHANGE ONLY HOW THE HAIR IS PAINTED
- Paint each clump in ONE flat mid brown, with ONE soft darker brown only where a clump is in shadow: underneath it, where it tucks under the clump above, and in the gaps between clumps. No other tones.
- NO strand lines, NO hair-texture strokes, NO scratchy marks inside the clumps.
- NO shine, NO highlight bands, NO white or light streaks.
- Keep ONE clean dark outline round each clump and round the whole hair. No other lines.
- FEWER, BIGGER clumps: merge the small ones into the large ones next to them. No clump is narrower than the width of one of his eyes, anywhere along its length except the very last part of its tip.
- No loose single hairs, no thin wisps, no tiny flicks, no hairs standing up alone on the crown, no detached bits.
- Each tip is a solid point: wide at its root, tapering, with a firm sharp end, never needle-thin or frayed.
- Where a clump lifts off the head (the fringe over the forehead, the clumps over the ears, the spikes at the back), show a thin soft shadow on the skin or hair under it, so it clearly stands apart from the head.
- The BACK view matters most: draw it as clearly layered big clumps, each with its outline and its shadow under it. Nothing smudged, nothing lumpy, no mass of small curls or scribbles.
- The hair is identical in all four views: the same number of clumps, the same height on top, the same length at the nape and over the ears.
- The skin stays plain and evenly lit. Light comes evenly from the front. White background (#FFFFFF).

THIS HAIRSTYLE
Practical topknot: the hair on the skull is pulled smooth and tight, so paint it as one smooth flat brown cap with no combing lines, showing a thin even thickness at the hairline. The bun is a solid round knot of 2 or 3 thick loops, each loop clearly outlined, with its shadow under it. The cord round its base is a solid band as thick as a pencil, its two ends short, solid and thick (or leave them out). The two loose locks in front of the ears are solid, as wide as an eye, ending in a firm point at the cheekbone, with a shadow behind them.

Return one finished image, the same size as the attached one.
```

### Messy shaggy crop for the generator

Attach `public/assets/reference/hero_base/hair/messy-shaggy-crop.png`.

```text
Redraw the attached head model sheet for 3D reconstruction software. The software turns the painting into a 3D shape: it reads every painted line, stroke and shine as a bump or groove in the surface. So this version must show the SHAPE of the hair as simply and clearly as possible, not its texture.

KEEP EXACTLY THE SAME
- The four views, their places in the picture and their size.
- The boy's face, ears, neck, shoulders and chest, untouched.
- The hairstyle's design: the same clumps in the same places, the same outline, the same length and height.

CHANGE ONLY HOW THE HAIR IS PAINTED
- Paint each clump in ONE flat mid brown, with ONE soft darker brown only where a clump is in shadow: underneath it, where it tucks under the clump above, and in the gaps between clumps. No other tones.
- NO strand lines, NO hair-texture strokes, NO scratchy marks inside the clumps.
- NO shine, NO highlight bands, NO white or light streaks.
- Keep ONE clean dark outline round each clump and round the whole hair. No other lines.
- FEWER, BIGGER clumps: merge the small ones into the large ones next to them. No clump is narrower than the width of one of his eyes, anywhere along its length except the very last part of its tip.
- No loose single hairs, no thin wisps, no tiny flicks, no hairs standing up alone on the crown, no detached bits.
- Each tip is a solid point: wide at its root, tapering, with a firm sharp end, never needle-thin or frayed.
- Where a clump lifts off the head (the fringe over the forehead, the clumps over the ears, the spikes at the back), show a thin soft shadow on the skin or hair under it, so it clearly stands apart from the head.
- The BACK view matters most: draw it as clearly layered big clumps, each with its outline and its shadow under it. Nothing smudged, nothing lumpy, no mass of small curls or scribbles.
- The hair is identical in all four views: the same number of clumps, the same height on top, the same length at the nape and over the ears.
- The skin stays plain and evenly lit. Light comes evenly from the front. White background (#FFFFFF).

THIS HAIRSTYLE
Messy shaggy crop: about 12 to 16 big layered clumps in all. The fringe is 5 broad pointed clumps over the forehead, lifted a little off the skin, none of them hanging between the eyes. No hairs standing up on the crown. At the back, 3 layers of broad clumps ending in pointed tips at the nape.

Return one finished image, the same size as the attached one.
```

### Textured undercut for the generator

Attach `public/assets/reference/hero_base/hair/textured-undercut.png`.

```text
Redraw the attached head model sheet for 3D reconstruction software. The software turns the painting into a 3D shape: it reads every painted line, stroke and shine as a bump or groove in the surface. So this version must show the SHAPE of the hair as simply and clearly as possible, not its texture.

KEEP EXACTLY THE SAME
- The four views, their places in the picture and their size.
- The boy's face, ears, neck, shoulders and chest, untouched.
- The hairstyle's design: the same clumps in the same places, the same outline, the same length and height.

CHANGE ONLY HOW THE HAIR IS PAINTED
- Paint each clump in ONE flat mid brown, with ONE soft darker brown only where a clump is in shadow: underneath it, where it tucks under the clump above, and in the gaps between clumps. No other tones.
- NO strand lines, NO hair-texture strokes, NO scratchy marks inside the clumps.
- NO shine, NO highlight bands, NO white or light streaks.
- Keep ONE clean dark outline round each clump and round the whole hair. No other lines.
- FEWER, BIGGER clumps: merge the small ones into the large ones next to them. No clump is narrower than the width of one of his eyes, anywhere along its length except the very last part of its tip.
- No loose single hairs, no thin wisps, no tiny flicks, no hairs standing up alone on the crown, no detached bits.
- Each tip is a solid point: wide at its root, tapering, with a firm sharp end, never needle-thin or frayed.
- Where a clump lifts off the head (the fringe over the forehead, the clumps over the ears, the spikes at the back), show a thin soft shadow on the skin or hair under it, so it clearly stands apart from the head.
- The BACK view matters most: draw it as clearly layered big clumps, each with its outline and its shadow under it. Nothing smudged, nothing lumpy, no mass of small curls or scribbles.
- The hair is identical in all four views: the same number of clumps, the same height on top, the same length at the nape and over the ears.
- The skin stays plain and evenly lit. Light comes evenly from the front. White background (#FFFFFF).

THIS HAIRSTYLE
Textured undercut: the clipped sides and back are painted as one flat, even, darker brown tone tight on the skull, with no dots, no stubble texture and no lines. The long top is 6 to 8 big chunky clumps swept up and back, with one clear outline and a shadow under the edge where the top overhangs the clipped sides.

Return one finished image, the same size as the attached one.
```

### Short adventurer braid for the generator

Attach `public/assets/reference/hero_base/hair/short-adventurer-braid.png`.

```text
Redraw the attached head model sheet for 3D reconstruction software. The software turns the painting into a 3D shape: it reads every painted line, stroke and shine as a bump or groove in the surface. So this version must show the SHAPE of the hair as simply and clearly as possible, not its texture.

KEEP EXACTLY THE SAME
- The four views, their places in the picture and their size.
- The boy's face, ears, neck, shoulders and chest, untouched.
- The hairstyle's design: the same clumps in the same places, the same outline, the same length and height.

CHANGE ONLY HOW THE HAIR IS PAINTED
- Paint each clump in ONE flat mid brown, with ONE soft darker brown only where a clump is in shadow: underneath it, where it tucks under the clump above, and in the gaps between clumps. No other tones.
- NO strand lines, NO hair-texture strokes, NO scratchy marks inside the clumps.
- NO shine, NO highlight bands, NO white or light streaks.
- Keep ONE clean dark outline round each clump and round the whole hair. No other lines.
- FEWER, BIGGER clumps: merge the small ones into the large ones next to them. No clump is narrower than the width of one of his eyes, anywhere along its length except the very last part of its tip.
- No loose single hairs, no thin wisps, no tiny flicks, no hairs standing up alone on the crown, no detached bits.
- Each tip is a solid point: wide at its root, tapering, with a firm sharp end, never needle-thin or frayed.
- Where a clump lifts off the head (the fringe over the forehead, the clumps over the ears, the spikes at the back), show a thin soft shadow on the skin or hair under it, so it clearly stands apart from the head.
- The BACK view matters most: draw it as clearly layered big clumps, each with its outline and its shadow under it. Nothing smudged, nothing lumpy, no mass of small curls or scribbles.
- The hair is identical in all four views: the same number of clumps, the same height on top, the same length at the nape and over the ears.
- The skin stays plain and evenly lit. Light comes evenly from the front. White background (#FFFFFF).

THIS HAIRSTYLE
Short adventurer braid: the short hair as for the shaggy crop (big clumps, no wisps). The braid is a thick solid rope of clearly outlined, same-sized rounded links, as wide as two fingers all the way down. It hangs a finger's width away from the neck and does NOT lie on the collarbone or chest: it stops above the shoulder, with a clear gap of white between braid and skin in every view. The tie is a solid band; the brush below it is one solid pointed clump.

Return one finished image, the same size as the attached one.
```

### Rustic curly shag for the generator

Attach `public/assets/reference/hero_base/hair/rustic-curly-shag.png`.

```text
Redraw the attached head model sheet for 3D reconstruction software. The software turns the painting into a 3D shape: it reads every painted line, stroke and shine as a bump or groove in the surface. So this version must show the SHAPE of the hair as simply and clearly as possible, not its texture.

KEEP EXACTLY THE SAME
- The four views, their places in the picture and their size.
- The boy's face, ears, neck, shoulders and chest, untouched.
- The hairstyle's design: the same clumps in the same places, the same outline, the same length and height.

CHANGE ONLY HOW THE HAIR IS PAINTED
- Paint each clump in ONE flat mid brown, with ONE soft darker brown only where a clump is in shadow: underneath it, where it tucks under the clump above, and in the gaps between clumps. No other tones.
- NO strand lines, NO hair-texture strokes, NO scratchy marks inside the clumps.
- NO shine, NO highlight bands, NO white or light streaks.
- Keep ONE clean dark outline round each clump and round the whole hair. No other lines.
- FEWER, BIGGER clumps: merge the small ones into the large ones next to them. No clump is narrower than the width of one of his eyes, anywhere along its length except the very last part of its tip.
- No loose single hairs, no thin wisps, no tiny flicks, no hairs standing up alone on the crown, no detached bits.
- Each tip is a solid point: wide at its root, tapering, with a firm sharp end, never needle-thin or frayed.
- Where a clump lifts off the head (the fringe over the forehead, the clumps over the ears, the spikes at the back), show a thin soft shadow on the skin or hair under it, so it clearly stands apart from the head.
- The BACK view matters most: draw it as clearly layered big clumps, each with its outline and its shadow under it. Nothing smudged, nothing lumpy, no mass of small curls or scribbles.
- The hair is identical in all four views: the same number of clumps, the same height on top, the same length at the nape and over the ears.
- The skin stays plain and evenly lit. Light comes evenly from the front. White background (#FFFFFF).

THIS HAIRSTYLE
Rustic curly shag: 15 to 20 big rounded curl clumps, each the size of his ear, each one flat brown with one dark outline and a shadow under its curl: no small curls, no frizz, no spiral lines inside the curls. The outline of the whole hair is a row of large round bumps.

Return one finished image, the same size as the attached one.
```

### Long loose hair for the generator

Attach `public/assets/reference/hero_base/hair/long-loose-hair.png`.

```text
Redraw the attached head model sheet for 3D reconstruction software. The software turns the painting into a 3D shape: it reads every painted line, stroke and shine as a bump or groove in the surface. So this version must show the SHAPE of the hair as simply and clearly as possible, not its texture.

KEEP EXACTLY THE SAME
- The four views, their places in the picture and their size.
- The boy's face, ears, neck, shoulders and chest, untouched.
- The hairstyle's design: the same clumps in the same places, the same outline, the same length and height.

CHANGE ONLY HOW THE HAIR IS PAINTED
- Paint each clump in ONE flat mid brown, with ONE soft darker brown only where a clump is in shadow: underneath it, where it tucks under the clump above, and in the gaps between clumps. No other tones.
- NO strand lines, NO hair-texture strokes, NO scratchy marks inside the clumps.
- NO shine, NO highlight bands, NO white or light streaks.
- Keep ONE clean dark outline round each clump and round the whole hair. No other lines.
- FEWER, BIGGER clumps: merge the small ones into the large ones next to them. No clump is narrower than the width of one of his eyes, anywhere along its length except the very last part of its tip.
- No loose single hairs, no thin wisps, no tiny flicks, no hairs standing up alone on the crown, no detached bits.
- Each tip is a solid point: wide at its root, tapering, with a firm sharp end, never needle-thin or frayed.
- Where a clump lifts off the head (the fringe over the forehead, the clumps over the ears, the spikes at the back), show a thin soft shadow on the skin or hair under it, so it clearly stands apart from the head.
- The BACK view matters most: draw it as clearly layered big clumps, each with its outline and its shadow under it. Nothing smudged, nothing lumpy, no mass of small curls or scribbles.
- The hair is identical in all four views: the same number of clumps, the same height on top, the same length at the nape and over the ears.
- The skin stays plain and evenly lit. Light comes evenly from the front. White background (#FFFFFF).

THIS HAIRSTYLE
Long loose hair: 10 to 14 long broad clumps, each as wide as two eyes at the root, tapering to a point. At the back and sides they hang clear of the neck and back, with a gap and a shadow between hair and skin. No strands, no wisps, no straight-cut ends.

Return one finished image, the same size as the attached one.
```

### Settings for the next run

- **Head and neck only, filling the picture.** Each view will be cut to the head and neck and enlarged, so the hair has
  about four times the pixels it had (the head was a quarter of each view; the chest is thrown away anyway).
- **Standard quality:** `STEPS=30` (Turbo, used so far, is 5) and the finest detail the page allows, 512:
  `STEPS=30 tools/image_to_3d.sh hair_<style> 1234 512 "front back left right"`.
- The same seed, 1234, so that the run can be set beside the first. Pictured from the same five sides with the same
  Blender script, in `scratch/hair3d/`.

### The first redraw through the better settings (17 December 2026)

Messy shaggy crop, redrawn flat (`messy-shaggy-crop_3d.png`; body within 2 px of the bald heads), cut to head and neck
(`hair_shaggy3d_<view>.png`, one crop size and top row for all four views, so they share a scale), `STEPS=30`, 512.
2.0 million triangles. Pictures in `scratch/hair3d/hair_shaggy3d_*.png`.

- **Better:** no loose pieces and no drops. The back is smooth layered clumps with pointed tips at the nape, where the
  spiky one's back had melted.
- **Still wrong:** the top reads as a smooth bowl or helmet, too big for the head; the fringe and the hair over the
  ears melt into the brow and ear; a few small horn-like nubs stand out of the surface (from the few lines left inside
  the hair). Not yet the reference's quality.
- The drawing, the crop and the settings were all changed at once, so which one helped is not known.

### Other generators on the same drawing (17 December 2026)

The redrawn shaggy crop's front view only (`hair_shaggy3d_front.png`), seed 1234.

- **Hunyuan3D-2.1** (`tencent/Hunyuan3D-2.1` Space; one picture; 30 steps, 512; about 60 s of GPU): the best so far
  from the front and the three-quarter view. Clean, separate, anime-like clumps, a fringe that stands off the brow,
  crisp tips, a tidy ear. The back is guessed, since it saw only the front: a smooth dome with a few small spikes.
  The shape is at `/static/<id>/white_mesh.glb` on the page, not where the API's answer points.
  `evolution-3d/raw/hair_shaggy_hy21.glb`, 1.9 million triangles.
- **TRELLIS.2** (`microsoft/TRELLIS.2`): refused with no reason. Its `generate_glb` asks the GPU for 240 s at once,
  which is more than was left of the free daily allowance after four runs. Try it first thing after the allowance
  resets, or with a PRO account.

So: 2mv (four views) gets the back right and the front wrong; 2.1 (one view) gets the front right and guesses the
back. Hunyuan3D-2.1 has no four-view version on Hugging Face.

### On the hero (17–18 December 2026)

The shaggy crop is on hero_base: `public/assets/hero/hair/hero_base_shaggy.glb` (about 24,000 triangles) and its
`.json` (the head under it, as an ellipsoid), hung on the Head bone by `src/game/hero/heroHairMesh.ts` (`?body=hero_base`;
`?hair=<style>` picks `hero_base_<style>.glb`). A body with grown hair (a scalp json) keeps that instead.

How it is made, start to end:

```bash
# 1. The 2.1 front and the 2mv back joined as one solid (each placed on the body first)
Blender -b --factory-startup --python-exit-code 1 --python tools/blender/merge_heads.py -- public/assets/armour/set_hero_base.glb \
  evolution-3d/raw/hair_shaggy_hy21.glb 0.2425,0.0005,-0.01,1.4721 \
  evolution-3d/raw/hair_shaggy3d_shape_white.glb 0.2100,-0.00411,-0.02934,1.49148 evolution-3d/raw/hair_shaggy_merged.glb 0.02
# 2. The hair cut out, cleaned, given less volume and its shading and movement data
HAIR_TRANSFORM=0.2425,0.0005,-0.01,1.4721 HAIR_IMGBOX=-0.999,0.995,-0.921,0.914 Blender -b --factory-startup --python-exit-code 1 \
  --python tools/blender/fit_hair.py -- public/assets/armour/set_hero_base.glb evolution-3d/raw/hair_shaggy_merged.glb \
  public/assets/hero/hair/hero_base_shaggy.glb scratch/hairfit/shaggy evolution-3d/raw/hair_shaggy3d_front.png 24000 \
  scratch/hairfit/bald_for_shaggy_front.png
```

- **Placing 2.1 on the body:** `fit_hair.py`'s profile fit (the face's side profile below the fringe), scale 0.2425.
  Lining up the noses put the hair 10 cm low (the fringe stands further forward than the nose); a similarity ICP
  on the face shrank it to half; the neck's width was 20% out.
- **Placing 2mv:** its face is too melted for the profile fit (it gave 0.3275, far too big). It is matched instead to
  the fitted 2.1 hair, scale and move only, scored both ways over the upper hair (a one-way score prefers small):
  scale 0.21. (`tools/blender/match_hair_shapes.py -- <fitted hair.glb> <other shape.glb>` prints it.)
- **Joining:** cutting both as open surfaces and keeping the outer one gave a patchwork; cutting each as a solid at
  2 cm behind the head's middle (boolean with a box), joining, remeshing at 1.5 mm and smoothing a 9 cm band round
  the seam 400 times gives one surface with no seam. Less smoothing left a visible step.
- **Which part is hair:** behind the face and above the brow, everything over the head; over the face, what the front
  drawing paints as hair (the dark region joined to the top, thin joins cut by eroding first), less the bald drawing's
  own face lines (brows, eyes) unless the lock stands 12 mm clear of the skin (the fringe tips over the brows); below
  the ears at the back, what the back drawing paints as hair (so the nape ends in its own tips, not a flat cut).
- **Nubs** (small horns from lines left in the drawing): a point standing 5.5 mm over the median of the hair within
  1.6 cm round it is pulled down to it, with a 1.8 cm soft ring. Smoothing does not do it: plain smoothing shrinks
  the whole surface (every patch reads as a nub) and Taubin smoothing leaves the nubs (they are wider than it reaches).
- **Volume:** above the ears every point is brought 25% closer to the scalp past 1 cm (`HAIR_DEFLATE`): the
  generator's hair stood 5 cm over the crown and flared at the sides, a helmet.
- **Data for the game, as the vertex colour:** r, how deep in a crease between clumps (concavity, by percentile);
  g, how free to move (0 at the crown, 1 at the lowest point).

In the game (`heroHairMesh.ts`): one brown, warmer toward the tips; darker in the creases, with an ink line in the
deepest; fine strands down from the crown; short hard strokes of shine on the upper head. It moves on two springs, a
quick one (3.1 Hz) and a slow one (1.7 Hz), mixed differently from clump to clump so that the locks do not move as one
shell; the step's bob pushes at 0.45 (else the hair sat at its limit all through a run); it turns with the head and
goes with the wind, and nothing that was outside the head's ellipsoid goes into it. Measured
(`npm run play -- "?body=hero_base" run=scripts/runs/hair-mesh.js size=700x700`): 0.7 cm standing (the breeze),
4.5 cm at most in a run, 1.5 cm after a stop, settling in about half a second; 5.5 cm (its limit) in a quick turn.
A film: `run=scripts/runs/hair-mesh-film.js`, frames made into a video with Blender.

Still to do: the sideburn over each ear ends in a flat edge; two small curled tips remain on the top; the clumps
are read by shading, not by their own shapes (the generator does not make them separate); the back was made from a
different generator's guess of the drawing than the front.

### Hair from VRoid Studio (18 December 2026)

A tryout of ready-made hair: VRoid Studio's own male hair sample (`HairSample_Male.vrm`, CC0 by the VRoid Project, from
https://opengameart.org/content/vroid-studio-cc0-models; kept in `evolution-3d/vroid/`). VRoid hair is what the generator
cannot make: 114 separate locks (9,196 triangles), UVs running down each lock, a colour texture, a band-of-shine texture
and spring bones. On hero_base it reads as locks from every side, where the shaggy crop reads as a shell
(`scratch/vroid/game/compare.png`, top shaggy, bottom VRoid). `?body=hero_base&hair=vroid_male`.

```bash
cp evolution-3d/vroid/hairsample_male/HairSample_Male.vrm scratch/vroid/vroid_male.glb   # a .vrm is glTF
Blender -b --factory-startup --python-exit-code 1 --python tools/blender/fit_vrm_hair.py -- \
  public/assets/armour/set_hero_base.glb scratch/vroid/vroid_male.glb public/assets/hero/hair/hero_base_vroid_male.glb scratch/vroid/vroid_male
```

- **Fitting:** VRoid's head above the nose is matched to the body's, axis by axis (here 0.97, 1.01, 1.01); VRM 0.x faces +y
  in Blender, so it is turned round first.
- **Out of the head:** hero_base's skull is fuller low at the back than VRoid's (points up to 39 mm inside). Pushing each
  point to the scalp on its own flattened the layers into one shell, which showed as shards; one push per direction from
  the head's centre (36 x 18), the most any point there needs, widened a little, keeps the layers in order. The back
  stands a little further out than the shaggy crop's for it.
- **The shine** is only in the VRM extension (`F00_000_Hair_00_spe`): Blender's reader leaves it out, so the script reads
  it from the file's buffer and writes it as the emissive map.
- **In the game** (`heroHairMesh.ts`, when the file has a texture): the texture's light and dark are kept and coloured
  with the hero's browns (so any VRoid hair becomes his colour), the shine laid on, tips cut by alpha, both sides drawn,
  VRoid's normals kept. Movement is our two springs, weighted by each point's weight on VRoid's hair joints; VRoid's
  spring bones are not used yet. Measured with `run=scripts/runs/hair-mesh.js`: 1.5 cm after a stop, 5.5 cm (the limit)
  in a quick turn, as the shaggy crop.
  On 18 December the owner asked for 40% less: `MOVE = 0.6` in `heroHairMesh.ts` scales all of it (2.7 cm at most in a
  run, 0.9 after a stop, 3.3 in a quick turn). `__HAIRMESH__().freedom` still goes from still (0) to that (1).
- **The hero's hair since 18 December 2026:** hero_base became the body the game starts with and this its hair. The
  animation check on hero_base fails 24 of 34 (hero_clean: 20); new on hero_base is a shin passing ~4 cm into the other
  leg in crouches (lifting, picking up, drinking, the door, the ladder), and the jar missed overhead (28 cm). hero_base
  has no changing faces yet (docs/face.md is fitted to hero_clean).
- **Next:** style hair in VRoid Studio itself (free) from its presets, export VRM, and run the same command. Check each
  preset's licence in VRoid: its own presets may be used commercially unless they say otherwise.

### More VRoid hair: the other CC0 samples (18 December 2026)

Eight more styles from the same CC0 page (https://opengameart.org/content/vroid-studio-cc0-models, VRoid Project; the page
refuses scripted fetches but opens in a browser, and its files download with curl). Zips and `.vrm` in `evolution-3d/vroid/`.
Each is `?body=hero_base&hair=<style>`; sheets of all of them: `scratch/shots/hairstyles_a.jpg`, `_b.jpg`.

| Style | From | What it is |
|---|---|---|
| `vroid_male` | HairSample_Male | the hero's: short, messy, a fringe over one eye |
| `vroid_fumiriya` | Sakurada Fumiriya | short, spiky, a tuft on top: the other short boy's cut |
| `vroid_female` | HairSample_Female | twin tails with bows |
| `vroid_d` | AvatarSample_D | chin-length bob, straight fringe |
| `vroid_d_dark` | AvatarSample_D_Darkness | almost the same as `vroid_d` (the horns are in the skin, not the hair) |
| `vroid_e` | AvatarSample_E | round bob with buns |
| `vroid_f` | AvatarSample_F | full bob with bear ears in the hair |
| `vroid_g` | AvatarSample_G | side ponytail to the shoulders |
| `vroid_shino` | Sendagaya Shino | long and straight, to mid-back |

```bash
cp "evolution-3d/vroid/sakurada_fumiriya/Sakurada Fumiriya.vrm" scratch/vroid/src_sakurada_fumiriya.glb
Blender -b --factory-startup --python-exit-code 1 --python tools/blender/fit_vrm_hair.py -- \
  public/assets/armour/set_hero_base.glb scratch/vroid/src_sakurada_fumiriya.glb public/assets/hero/hair/hero_base_vroid_fumiriya.glb scratch/vroid/fit/vroid_fumiriya
npm run play -- "?body=hero_base&hair=vroid_fumiriya" run=scripts/runs/hair-style.js size=500x500   # four sides, held still
```

What `fit_vrm_hair.py` had to learn for a whole character rather than a hair sample:

- **The back of the hair is in the Body mesh** (a `HairBack` material): those faces are taken too, bound to the head (give 0).
- **The skull is measured from skin only.** Measured with the HairBack faces in, the box is the hair's, not the head's.
- **Several hair materials, one texture each** (`Hair_00_HAIR_01`..`03`, one shine map between them): packed side by side
  into one atlas at the locks' own size (512 x 1024 a tile), UVs moved into their tile. Only the materials still used
  count: the first run kept the body's skin and clothes as tiles (8 tiles, 5 MB a file; now 3-4 tiles, 1.3-2.1 MB).
- **Horns widen the skull's box** (D_Darkness: 0.196 m half-width against 0.108): when the width's scale is more than 20%
  off the height's, the height's is used.
- The girls' heads are shorter front to back than hero_base's: depth scale about 1.15 (the male sample 1.01). AvatarSample_E
  is a child's head, scaled up 1.12-1.27.

Not yet looked at: the long styles (`vroid_shino`, `vroid_g`, the tails of `vroid_female`) in motion. The swing only keeps
the hair out of the head's ellipsoid, so hair on the back and shoulders will pass into them in a run.

### Growing the hair longer (18 December 2026)

Any VRoid style can be drawn at any length from x0.75 to x3 of the style as made: `?hairlength=2`, the lab's *hair* row
(×0.75 .. ×3), or `__HAIRMESH__().length = 2`. Sheet of six lengths from four sides:
`npm run play -- "?body=hero_base" run=scripts/runs/hair-length.js size=500x500 sheet=hairlen`.

How: `fit_vrm_hair.py` grows the hair in Blender against the body at x0.75 and every 0.25 from x1.25 to x3, and writes
each as offsets from the hair as made (glTF attributes `_G075` .. `_G300`); the shader blends the two nearest. Hair fitted
before this has none, and does not grow.

```bash
# 1. The body as it stands in play, in the hair's frame (skin, and the body's shapes at that moment)
npm run play -- "?body=hero_base" run=scripts/runs/hair-rest-pose.js        # -> scratch/hairfit/hero_base_rest_pose.json
# 2. Fit and grow against it
HAIR_REST=scratch/hairfit/hero_base_rest_pose.json Blender -b --factory-startup --python-exit-code 1 --python tools/blender/fit_vrm_hair.py -- \
  public/assets/armour/set_hero_base.glb scratch/vroid/src_hairsample_male.glb public/assets/hero/hair/hero_base_vroid_male.glb scratch/vroid/vroid_male
# 3. Check it against his skin, standing and moving
npm run play -- "?body=hero_base" run=scripts/runs/hair-collide.js size=500x500 sheet=hairhit
```

- **A lock and its middle line:** each lock is its own strip, and VRoid runs one texture coordinate from root to tip; the
  middle line is the mean of the points in 16 steps of it, and the end nearer the skull is the root (181 strips, the
  longest 31.8 cm).
- **Grown k times:** a point a way along its lock goes to k times that way along the lock's path. Up to the old tip that is
  the lock as made, so the crown stays covered; past it the lock carries on in 5 mm steps, pulled down 0.12 a step, 6 mm off
  the skin, and out of a zone before the face, to its side. Each point keeps its place across the lock, so the lock keeps
  its width and taper. Then every point is kept 3 mm off the skin.
- **The fringe** (16 locks: any whose path passes before the face) grows at a third of the rate (`FRINGE_RATE`).
- **The skin it grows against** is the body standing in play (`HAIR_REST`), not the bind pose: that is a T-pose, and hair
  grown beside its arms went 54 mm into the shoulders once they were down.
- The fitter prints how deep the hair goes into that skin at every 0.05 of length, as the game blends it ("as blended").

In the game (`heroHairMesh.ts`), one rule for head and body: **no point goes deeper into one of them than it was at rest.**

- **The head:** an ellipsoid, the head's box at full size (it was 0.92 of the box, and only points that began outside it
  were kept out, judged before growing). Between two grown lengths the blend may not go deeper than either end.
- **The body:** nine parts, each fitted at load to the skin bound mostly to one bone (its 3rd to 97th percentile in the
  bone's frame): the chest and shoulders as ellipsoids, the neck and arms as capsules (round to their ends: as ellipsoids the
  arms let the hair in at the shoulder and elbow). They follow their bones; their rest is the moment of `HAIR_REST`, written
  into the hair's json (`restShapes`).
- **Long hair rests on the body:** from the head's lowest point down 9 cm, a point goes over from moving with the head to
  moving with the upper chest (Spine2), and from the upper chest's middle to the lower chest's, over to the lower chest
  (Spine1). Rigid on the head, it went 5 cm into the shoulders whenever he stood otherwise than when it was grown (after a
  run, say). The lower chest took vroid_shino at x2 in a run from 198 points to 155.
- `HeroHairMesh.pointNow(i)` is the same on the CPU; **keep the two alike.** `__HAIRCHECK__()` (`src/game/labs/hairCheck.ts`)
  measures the hair as drawn against his skinned skin (a point over 5 mm under the nearest skin point, along its normal; the
  forearms and hands left out) and can mark the points red.

Measured with `hair-collide.js` (every third of 7,903 points, every third frame), points under the skin at most / deepest:

| Length | Standing | Running | Turning | The stop |
|---|---|---|---|---|
| x1 | 0 | 1 / 6 mm | 5 / 9 mm (head) | 1 / 6 mm |
| x2 | 4 / 10 mm | 24 / 28 mm | 29 / 37 mm | 5 / 10 mm |
| x3 | 1 / 6 mm | 10 / 44 mm | 18 / 38 mm | 14 / 40 mm |

Before (rigid on the head, grown against the T-pose): x2 standing 80 / 54 mm, x3 the stop 116 / 64 mm.

The other styles, grown the same way (all eight re-fitted with `HAIR_REST`): `vroid_fumiriya` behaves like the hero's (x2:
at most 8 points, 29 mm, in a turn); `vroid_shino`, to the waist as made, is clean standing but in a run goes into the back
(x1: 74 points / 33 mm; x2: 155 / 37 mm). Its locks are 68 cm as made: past about x1.5 the long styles are not worth growing.

Tried, and why not:
- **The bones** for where a lock runs: VRoid binds most of each lock to the head bone; they reached 3.4 cm on 1,577 points.
- **Each point moved by its vector from the lock's root, bent down in the shader:** right up to x1.6; past it the crown's
  locks left the crown (scalp at x2.5), the hair went through the shoulders, the fringe fell over the eyes by x1.3.
- **The fringe by where it is rooted:** 2 locks; the ones over the eyes start on top of the head.
- **Grown lengths every 0.5:** the straight blend between them sagged up to 21 mm into the skin.
- **The fitter's push out of the head skipped every point 8 cm below the nose:** the nape was 22 mm inside the neck, as made.
  What the push leaves under the skin now goes out along the skin's own normal.

Still wrong: the last ~1% in a run or turn, up to 4 cm, at the sides of the back, the shoulders and the upper arms (the torso
twists in a run; the ellipsoids are coarse there), and much more for hair that reaches the waist. Four rounds of shapes and
following went into this; what is left needs hair that moves as chains of its own, kept off the body, not a shell that
follows bones; from x2 the locks from the top of the head fall over the eyes; at x0.75
the shortened locks leave gaps at the back of the crown; the springs are those of the short hair.

### More VRoid hair: the other CC0 samples (18 December 2026)

Eight more styles from the same CC0 page (https://opengameart.org/content/vroid-studio-cc0-models, VRoid Project; the page
refuses scripted fetches but opens in a browser, and its files download with curl). Zips and `.vrm` in `evolution-3d/vroid/`.
Each is `?body=hero_base&hair=<style>`; sheets of all of them: `scratch/shots/hairstyles_a.jpg`, `_b.jpg`.

| Style | From | What it is |
|---|---|---|
| `vroid_male` | HairSample_Male | the hero's: short, messy, a fringe over one eye |
| `vroid_fumiriya` | Sakurada Fumiriya | short, spiky, a tuft on top: the other short boy's cut |
| `vroid_female` | HairSample_Female | twin tails with bows |
| `vroid_d` | AvatarSample_D | chin-length bob, straight fringe |
| `vroid_d_dark` | AvatarSample_D_Darkness | almost the same as `vroid_d` (the horns are in the skin, not the hair) |
| `vroid_e` | AvatarSample_E | round bob with buns |
| `vroid_f` | AvatarSample_F | full bob with bear ears in the hair |
| `vroid_g` | AvatarSample_G | side ponytail to the shoulders |
| `vroid_shino` | Sendagaya Shino | long and straight, to mid-back |

```bash
cp "evolution-3d/vroid/sakurada_fumiriya/Sakurada Fumiriya.vrm" scratch/vroid/src_sakurada_fumiriya.glb
Blender -b --factory-startup --python-exit-code 1 --python tools/blender/fit_vrm_hair.py -- \
  public/assets/armour/set_hero_base.glb scratch/vroid/src_sakurada_fumiriya.glb public/assets/hero/hair/hero_base_vroid_fumiriya.glb scratch/vroid/fit/vroid_fumiriya
npm run play -- "?body=hero_base&hair=vroid_fumiriya" run=scripts/runs/hair-style.js size=500x500   # four sides, held still
```

What `fit_vrm_hair.py` had to learn for a whole character rather than a hair sample:

- **The back of the hair is in the Body mesh** (a `HairBack` material): those faces are taken too, bound to the head (give 0).
- **The skull is measured from skin only.** Measured with the HairBack faces in, the box is the hair's, not the head's.
- **Several hair materials, one texture each** (`Hair_00_HAIR_01`..`03`, one shine map between them): packed side by side
  into one atlas at the locks' own size (512 x 1024 a tile), UVs moved into their tile. Only the materials still used
  count: the first run kept the body's skin and clothes as tiles (8 tiles, 5 MB a file; now 3-4 tiles, 1.3-2.1 MB).
- **Horns widen the skull's box** (D_Darkness: 0.196 m half-width against 0.108): when the width's scale is more than 20%
  off the height's, the height's is used.
- The girls' heads are shorter front to back than hero_base's: depth scale about 1.15 (the male sample 1.01). AvatarSample_E
  is a child's head, scaled up 1.12-1.27.

Not yet looked at: the long styles (`vroid_shino`, `vroid_g`, the tails of `vroid_female`) in motion. The swing only keeps
the hair out of the head's ellipsoid, so hair on the back and shoulders will pass into them in a run.

### Growing the hair longer (18 December 2026)

The hero's hair (`vroid_male`) can be drawn at any length from x0.75 to x3 of the style as made: `?hairlength=2`, the lab's
*hair* row (×0.75 .. ×3), or `__HAIRMESH__().length = 2`. Sheet of six lengths from four sides:
`npm run play -- "?body=hero_base" run=scripts/runs/hair-length.js size=500x500 sheet=hairlen`.

How: `fit_vrm_hair.py` grows the hair in Blender against the body at x0.75, 1.25, 1.5, 2, 2.5 and 3, and writes each as
offsets from the hair as made (glTF attributes `_G075` .. `_G300`); the shader blends between the two nearest. Hair fitted
before this has none, and does not grow (re-run the fitter on it).

- **A lock and its middle line:** each lock is its own strip, and VRoid runs one texture coordinate from root to tip; the
  middle line is the mean of the points in 16 steps of it, and the end nearer the skull is the root (181 strips, the
  longest 31.8 cm).
- **Grown k times:** a point a way along its lock goes to k times that way along the lock's path. Up to the old tip that is
  the lock as made, so the crown stays covered; past it the lock carries on in 5 mm steps, pulled down 0.12 a step, 6 mm off
  the body's skin (head, neck, shoulders, back), and out of a zone before the face, to its side. Each point keeps its place
  across the lock, so the lock keeps its width and taper. Then every point is kept 3 mm off the skin (3,013 over all
  lengths: the middle line alone let wide locks' edges into the chest).
- **The fringe** (16 locks: any whose path passes before the face) grows at a third of the rate (`FRINGE_RATE`).

Tried, and why not:
- **The bones:** VRoid binds most of each lock to the head bone; the hair bones reached 3.4 cm on 1,577 of 7,775 points.
- **Each point moved by its vector from the lock's root, bent down in the shader:** right up to x1.6; past it the crown's
  locks left the crown (scalp at x2.5), the hair went through the shoulders, and the fringe fell over the eyes by x1.3.
- **The fringe by where it is rooted** (front of the head, above the brows): 2 locks; the ones over the eyes start on top.

Still wrong: from x2 the locks from the top of the head fall over the eyes; at x0.75 the shortened locks leave gaps at the
back of the crown; the springs are those of the short hair (only the head is kept out of, so long hair will go into the
back and shoulders as he moves: not yet looked at in motion). The other styles have not been grown.

### Colours (18 December 2026)

Any style can be shown in any colour: the paint takes three colours (roots, tips, shine), and VRoid's texture is
kept only as light and dark. Nine are named in `HAIR_COLOURS` in `src/game/hero/heroHairMesh.ts`: brown (the drawing's,
the default), dark_brown, black, auburn, ginger, light_brown, blonde, ash, silver.

- `?haircolor=blonde`, or three hex colours `?haircolor=34241a,5a3e2c,76583f`; with `?hair=` for the style.
- Live: `__HAIRMESH__().colour('ginger')`; `__HAIRMESH__().colours` lists the names.
- Every colour on a style, front and three-quarter, as one sheet:
  `npm run play -- "?body=hero_base&hair=vroid_male" run=scripts/runs/hair-colours.js size=600x600 sheet=haircol_vroid_male`
  (`scratch/shots/haircol_vroid_male_sheet.jpg`). Use the plain game, not `?lab`: the lab's joint panels fill the frame.

### What to check in the redraw

- Laid over the first sheet, the outline of the hair and the face are in the same place.
- Inside the hair: flat colour and shadows only. Zoom in: any line that is not a clump's outline will become a groove.
- Nothing thinner than an eye's width but the very ends of the tips; nothing floating loose.
- The back view is as clear as the front.

## How to use them

1. A **new chat for each style**. Choose **square (1:1)** at **2K** if there is a setting for it.
2. Attach only `bald_heads.png`.
3. Paste the whole block.
4. Check the result against the list below; for one thing wrong, use a correction line rather than starting again.

## What to check

- The face, ears, neck and shoulders are the attached ones, the same size and in the same place (lay the two pictures on each other).
- Four views where they should be: front, back, facing the picture's left edge, facing its right edge.
- Hair in thick separate clumps with ink outlines; no wisps, no glossy white shine, nothing see-through.
- The same clumps in every view; the hair's height on top the same in the front, back and side views.
- The braid is on his left only (the right of the picture in front).
- The long hair's ends are inside the picture, behind the shoulders from the front, and not stuck to the neck or back.

Correction lines:

```text
Keep everything, but make the head, face and ears exactly the size and shape of the attached picture's.
Keep everything, but the views must be flat and straight-on at eye level, with no three-quarter turn.
Keep everything, but the second side view must be the exact horizontal mirror image of the first.
Keep everything, but take away the white shine spots: soft shading only.
Keep everything, but make every lock a thick solid clump with an ink outline: no thin loose hairs.
```

## Messy shaggy crop

```text
Draw a head model sheet of ONE boy, to be turned into a 3D game model by software. Accuracy and consistency matter more than a beautiful picture.

The attached picture shows this boy's head from the front, back, left and right, with his hair shaved to nothing. Keep EVERYTHING of him exactly as drawn: the shape and size of the skull, face, eyes, brows, nose, mouth, ears, neck and shoulders, the skin colour, the calm serious face, and where each head sits in its quarter of the picture. Only ADD HAIR on top of that head. The hair must sit on that skull as hair really does: close at the roots, with real thickness, never a helmet floating off the head.

STYLE: hand-painted anime look, clean dark ink outlines, soft painted shading, warm natural colours, as in the attached picture.

THE HAIR
Short-to-medium, full and messy, as if cut with a knife and left to grow a little. Thick layered clumps fall from the crown in all directions. A ragged fringe of five or six pointed clumps falls over the forehead to just above the brows, parted a little off centre. At the sides the clumps cover the top half of the ears. At the back they fall in layers to the top of the neck and end in a few pointed tips at the nape. The outline round the whole head is ragged with pointed clump tips, but the mass is full and rounded, about 3 to 5 cm off the scalp on top.

HAIR COLOUR AND PAINTING (the same for every hairstyle)
Dark chocolate brown, slightly darker at the roots and a touch warmer and lighter at the tips. Soft shading only: one soft lighter band across the top is fine, but no bright white shine spots and no glossy highlights. Big, clearly separated, solid clumps with a dark ink outline round each; fine strand lines painted inside each clump to show the flow. No single loose hairs, no thin wisps, no fuzzy or see-through edges: every lock is thick enough to be modelled.

LAYOUT
One square image, 2048 x 2048, with exactly four views in a 2 x 2 arrangement, exactly where they are in the attached picture and at the same size:
- Top left: FRONT view, looking straight at us.
- Top right: BACK view, seen from directly behind (no face at all).
- Bottom left: SIDE view, facing the LEFT edge of the picture (we see his right side).
- Bottom right: SIDE view, facing the RIGHT edge of the picture (we see his left side).
Head, neck and shoulders only, cut off as in the attached picture. Keep wide empty pure white space round each view. Nothing touches, overlaps or is cut off at the top or sides.

RULES
- The same boy, the same head and the same hair in all four views: same size, same shapes, same clumps.
- Flat, straight-on orthographic views at eye level: no three-quarter angle, no perspective, no tilt, no looking up or down.
- The hairstyle is symmetric: its left and right halves mirror each other, and the two side views are exact horizontal mirror images of each other.
- The face, ears and neck stay exactly as in the attached picture wherever the hair does not cover them. The hair never covers the eyes.
- Soft, even light from the front. No strong shadows.
- Plain pure white background (#FFFFFF).

DO NOT ADD
Clothes, hats, headbands, ribbons (other than what the hairstyle asks for), jewellery, scenery, text, labels, arrows, borders, grid lines, effects or extra views.

Return one finished image.
```

## Practical topknot

```text
Draw a head model sheet of ONE boy, to be turned into a 3D game model by software. Accuracy and consistency matter more than a beautiful picture.

The attached picture shows this boy's head from the front, back, left and right, with his hair shaved to nothing. Keep EVERYTHING of him exactly as drawn: the shape and size of the skull, face, eyes, brows, nose, mouth, ears, neck and shoulders, the skin colour, the calm serious face, and where each head sits in its quarter of the picture. Only ADD HAIR on top of that head. The hair must sit on that skull as hair really does: close at the roots, with real thickness, never a helmet floating off the head.

STYLE: hand-painted anime look, clean dark ink outlines, soft painted shading, warm natural colours, as in the attached picture.

THE HAIR
Medium-long hair pulled back tightly from the forehead, temples and nape, all of it gathered into one round bun on the crown, a little behind the top of the head, tied at its base with a thin dark brown leather cord wound twice. The bun is the size of a small apple, made of two or three thick loops of hair, with two short pointed ends sticking out of it. The hair on the head is smooth and close, with combing lines running up to the bun. Two short thick locks have come loose in front of the ears, one each side, hanging to the cheekbones. The forehead and ears are uncovered.

HAIR COLOUR AND PAINTING (the same for every hairstyle)
Dark chocolate brown, slightly darker at the roots and a touch warmer and lighter at the tips. Soft shading only: one soft lighter band across the top is fine, but no bright white shine spots and no glossy highlights. Big, clearly separated, solid clumps with a dark ink outline round each; fine strand lines painted inside each clump to show the flow. No single loose hairs, no thin wisps, no fuzzy or see-through edges: every lock is thick enough to be modelled.

LAYOUT
One square image, 2048 x 2048, with exactly four views in a 2 x 2 arrangement, exactly where they are in the attached picture and at the same size:
- Top left: FRONT view, looking straight at us.
- Top right: BACK view, seen from directly behind (no face at all).
- Bottom left: SIDE view, facing the LEFT edge of the picture (we see his right side).
- Bottom right: SIDE view, facing the RIGHT edge of the picture (we see his left side).
Head, neck and shoulders only, cut off as in the attached picture. Keep wide empty pure white space round each view. Nothing touches, overlaps or is cut off at the top or sides.

RULES
- The same boy, the same head and the same hair in all four views: same size, same shapes, same clumps.
- Flat, straight-on orthographic views at eye level: no three-quarter angle, no perspective, no tilt, no looking up or down.
- The hairstyle is symmetric: its left and right halves mirror each other, and the two side views are exact horizontal mirror images of each other.
- The face, ears and neck stay exactly as in the attached picture wherever the hair does not cover them. The hair never covers the eyes.
- Soft, even light from the front. No strong shadows.
- Plain pure white background (#FFFFFF).

DO NOT ADD
Clothes, hats, headbands, ribbons (other than what the hairstyle asks for), jewellery, scenery, text, labels, arrows, borders, grid lines, effects or extra views.

Return one finished image.
```

## Textured undercut

```text
Draw a head model sheet of ONE boy, to be turned into a 3D game model by software. Accuracy and consistency matter more than a beautiful picture.

The attached picture shows this boy's head from the front, back, left and right, with his hair shaved to nothing. Keep EVERYTHING of him exactly as drawn: the shape and size of the skull, face, eyes, brows, nose, mouth, ears, neck and shoulders, the skin colour, the calm serious face, and where each head sits in its quarter of the picture. Only ADD HAIR on top of that head. The hair must sit on that skull as hair really does: close at the roots, with real thickness, never a helmet floating off the head.

STYLE: hand-painted anime look, clean dark ink outlines, soft painted shading, warm natural colours, as in the attached picture.

THE HAIR
The sides and back of the head are clipped very short, a few millimetres: painted as a darker brown stubble tone tight on the scalp, the skull's shape fully visible, the ears uncovered, with a sharp clean line where the long hair begins. The top is left long, 5 to 7 cm, from the forehead to the crown: thick chunky clumps swept up from the forehead and back, a few of them flicking forward over the front edge, standing about 4 cm off the scalp at the front and lying flatter towards the crown. The long top overhangs the short sides a little.

HAIR COLOUR AND PAINTING (the same for every hairstyle)
Dark chocolate brown, slightly darker at the roots and a touch warmer and lighter at the tips. Soft shading only: one soft lighter band across the top is fine, but no bright white shine spots and no glossy highlights. Big, clearly separated, solid clumps with a dark ink outline round each; fine strand lines painted inside each clump to show the flow. No single loose hairs, no thin wisps, no fuzzy or see-through edges: every lock is thick enough to be modelled.

LAYOUT
One square image, 2048 x 2048, with exactly four views in a 2 x 2 arrangement, exactly where they are in the attached picture and at the same size:
- Top left: FRONT view, looking straight at us.
- Top right: BACK view, seen from directly behind (no face at all).
- Bottom left: SIDE view, facing the LEFT edge of the picture (we see his right side).
- Bottom right: SIDE view, facing the RIGHT edge of the picture (we see his left side).
Head, neck and shoulders only, cut off as in the attached picture. Keep wide empty pure white space round each view. Nothing touches, overlaps or is cut off at the top or sides.

RULES
- The same boy, the same head and the same hair in all four views: same size, same shapes, same clumps.
- Flat, straight-on orthographic views at eye level: no three-quarter angle, no perspective, no tilt, no looking up or down.
- The hairstyle is symmetric: its left and right halves mirror each other, and the two side views are exact horizontal mirror images of each other.
- The face, ears and neck stay exactly as in the attached picture wherever the hair does not cover them. The hair never covers the eyes.
- Soft, even light from the front. No strong shadows.
- Plain pure white background (#FFFFFF).

DO NOT ADD
Clothes, hats, headbands, ribbons (other than what the hairstyle asks for), jewellery, scenery, text, labels, arrows, borders, grid lines, effects or extra views.

Return one finished image.
```

## Short adventurer braid

```text
Draw a head model sheet of ONE boy, to be turned into a 3D game model by software. Accuracy and consistency matter more than a beautiful picture.

The attached picture shows this boy's head from the front, back, left and right, with his hair shaved to nothing. Keep EVERYTHING of him exactly as drawn: the shape and size of the skull, face, eyes, brows, nose, mouth, ears, neck and shoulders, the skin colour, the calm serious face, and where each head sits in its quarter of the picture. Only ADD HAIR on top of that head. The hair must sit on that skull as hair really does: close at the roots, with real thickness, never a helmet floating off the head.

STYLE: hand-painted anime look, clean dark ink outlines, soft painted shading, warm natural colours, as in the attached picture.

THE HAIR
Short messy hair like a shaggy crop: thick layered clumps, a ragged fringe of pointed clumps to just above the brows, covering the top of the ears, layered at the back to the top of the neck. ONE thin braid on HIS LEFT SIDE ONLY: it starts at his left temple, runs back over the top of his left ear, and hangs down behind the left ear to the collarbone, tied at its end with a thin dark leather cord, with a short brush of hair below the tie. The braid is three-strand, chunky and clearly drawn, about two fingers wide. His right side has no braid.

HAIR COLOUR AND PAINTING (the same for every hairstyle)
Dark chocolate brown, slightly darker at the roots and a touch warmer and lighter at the tips. Soft shading only: one soft lighter band across the top is fine, but no bright white shine spots and no glossy highlights. Big, clearly separated, solid clumps with a dark ink outline round each; fine strand lines painted inside each clump to show the flow. No single loose hairs, no thin wisps, no fuzzy or see-through edges: every lock is thick enough to be modelled.

LAYOUT
One square image, 2048 x 2048, with exactly four views in a 2 x 2 arrangement, exactly where they are in the attached picture and at the same size:
- Top left: FRONT view, looking straight at us.
- Top right: BACK view, seen from directly behind (no face at all).
- Bottom left: SIDE view, facing the LEFT edge of the picture (we see his right side).
- Bottom right: SIDE view, facing the RIGHT edge of the picture (we see his left side).
Head, neck and shoulders only, cut off as in the attached picture. Keep wide empty pure white space round each view. Nothing touches, overlaps or is cut off at the top or sides.

RULES
- The same boy, the same head and the same hair in all four views: same size, same shapes, same clumps.
- Flat, straight-on orthographic views at eye level: no three-quarter angle, no perspective, no tilt, no looking up or down.
- The hairstyle is NOT symmetric: the braid is on his left side only. In the FRONT view it hangs on the right of the picture; in the BACK view on the left of the picture; it is fully visible in the bottom-right side view and hidden behind the head in the bottom-left side view. Everything else about the hair mirrors from side to side.
- The face, ears and neck stay exactly as in the attached picture wherever the hair does not cover them. The hair never covers the eyes.
- Soft, even light from the front. No strong shadows.
- Plain pure white background (#FFFFFF).

DO NOT ADD
Clothes, hats, headbands, ribbons (other than what the hairstyle asks for), jewellery, scenery, text, labels, arrows, borders, grid lines, effects or extra views.

Return one finished image.
```

## Spiky anime adventurer

```text
Draw a head model sheet of ONE boy, to be turned into a 3D game model by software. Accuracy and consistency matter more than a beautiful picture.

The attached picture shows this boy's head from the front, back, left and right, with his hair shaved to nothing. Keep EVERYTHING of him exactly as drawn: the shape and size of the skull, face, eyes, brows, nose, mouth, ears, neck and shoulders, the skin colour, the calm serious face, and where each head sits in its quarter of the picture. Only ADD HAIR on top of that head. The hair must sit on that skull as hair really does: close at the roots, with real thickness, never a helmet floating off the head.

STYLE: hand-painted anime look, clean dark ink outlines, soft painted shading, warm natural colours, as in the attached picture.

THE HAIR
Short-to-medium hair in big, thick, pointed spikes, the classic young anime adventurer. Spikes sweep up and back from the forehead; three or four large spikes stand out at the crown and back of the head, pointing back and out; spikes at the sides point back over the ears and cover their tops; a few shorter spikes fall forward over the forehead to just above the brows. Each spike is a solid tapering clump, wide at its root, with a sharp point. The silhouette from every side is a clear star-like outline of spikes, about 5 to 8 cm off the scalp at the crown.

HAIR COLOUR AND PAINTING (the same for every hairstyle)
Dark chocolate brown, slightly darker at the roots and a touch warmer and lighter at the tips. Soft shading only: one soft lighter band across the top is fine, but no bright white shine spots and no glossy highlights. Big, clearly separated, solid clumps with a dark ink outline round each; fine strand lines painted inside each clump to show the flow. No single loose hairs, no thin wisps, no fuzzy or see-through edges: every lock is thick enough to be modelled.

LAYOUT
One square image, 2048 x 2048, with exactly four views in a 2 x 2 arrangement, exactly where they are in the attached picture and at the same size:
- Top left: FRONT view, looking straight at us.
- Top right: BACK view, seen from directly behind (no face at all).
- Bottom left: SIDE view, facing the LEFT edge of the picture (we see his right side).
- Bottom right: SIDE view, facing the RIGHT edge of the picture (we see his left side).
Head, neck and shoulders only, cut off as in the attached picture. Keep wide empty pure white space round each view. Nothing touches, overlaps or is cut off at the top or sides.

RULES
- The same boy, the same head and the same hair in all four views: same size, same shapes, same clumps.
- Flat, straight-on orthographic views at eye level: no three-quarter angle, no perspective, no tilt, no looking up or down.
- The hairstyle is symmetric: its left and right halves mirror each other, and the two side views are exact horizontal mirror images of each other.
- The face, ears and neck stay exactly as in the attached picture wherever the hair does not cover them. The hair never covers the eyes.
- Soft, even light from the front. No strong shadows.
- Plain pure white background (#FFFFFF).

DO NOT ADD
Clothes, hats, headbands, ribbons (other than what the hairstyle asks for), jewellery, scenery, text, labels, arrows, borders, grid lines, effects or extra views.

Return one finished image.
```

## Rustic curly shag

```text
Draw a head model sheet of ONE boy, to be turned into a 3D game model by software. Accuracy and consistency matter more than a beautiful picture.

The attached picture shows this boy's head from the front, back, left and right, with his hair shaved to nothing. Keep EVERYTHING of him exactly as drawn: the shape and size of the skull, face, eyes, brows, nose, mouth, ears, neck and shoulders, the skin colour, the calm serious face, and where each head sits in its quarter of the picture. Only ADD HAIR on top of that head. The hair must sit on that skull as hair really does: close at the roots, with real thickness, never a helmet floating off the head.

STYLE: hand-painted anime look, clean dark ink outlines, soft painted shading, warm natural colours, as in the attached picture.

THE HAIR
Medium-short thick wavy-to-curly hair, untamed. The hair is made of chunky rounded curls, each curl a solid clump with a clear spiral or hook shape, about the size of a thumb: not fine frizz. Curls pile up on top, about 5 to 7 cm off the scalp, and tumble forward into a fringe of curls to the brows. At the sides they cover the top half of the ears; at the back they fall to the top of the neck in curling ends. The outline is rounded and bumpy with curls.

HAIR COLOUR AND PAINTING (the same for every hairstyle)
Dark chocolate brown, slightly darker at the roots and a touch warmer and lighter at the tips. Soft shading only: one soft lighter band across the top is fine, but no bright white shine spots and no glossy highlights. Big, clearly separated, solid clumps with a dark ink outline round each; fine strand lines painted inside each clump to show the flow. No single loose hairs, no thin wisps, no fuzzy or see-through edges: every lock is thick enough to be modelled.

LAYOUT
One square image, 2048 x 2048, with exactly four views in a 2 x 2 arrangement, exactly where they are in the attached picture and at the same size:
- Top left: FRONT view, looking straight at us.
- Top right: BACK view, seen from directly behind (no face at all).
- Bottom left: SIDE view, facing the LEFT edge of the picture (we see his right side).
- Bottom right: SIDE view, facing the RIGHT edge of the picture (we see his left side).
Head, neck and shoulders only, cut off as in the attached picture. Keep wide empty pure white space round each view. Nothing touches, overlaps or is cut off at the top or sides.

RULES
- The same boy, the same head and the same hair in all four views: same size, same shapes, same clumps.
- Flat, straight-on orthographic views at eye level: no three-quarter angle, no perspective, no tilt, no looking up or down.
- The hairstyle is symmetric: its left and right halves mirror each other, and the two side views are exact horizontal mirror images of each other.
- The face, ears and neck stay exactly as in the attached picture wherever the hair does not cover them. The hair never covers the eyes.
- Soft, even light from the front. No strong shadows.
- Plain pure white background (#FFFFFF).

DO NOT ADD
Clothes, hats, headbands, ribbons (other than what the hairstyle asks for), jewellery, scenery, text, labels, arrows, borders, grid lines, effects or extra views.

Return one finished image.
```

## Long loose hair

```text
Draw a head model sheet of ONE boy, to be turned into a 3D game model by software. Accuracy and consistency matter more than a beautiful picture.

The attached picture shows this boy's head from the front, back, left and right, with his hair shaved to nothing. Keep EVERYTHING of him exactly as drawn: the shape and size of the skull, face, eyes, brows, nose, mouth, ears, neck and shoulders, the skin colour, the calm serious face, and where each head sits in its quarter of the picture. Only ADD HAIR on top of that head. The hair must sit on that skull as hair really does: close at the roots, with real thickness, never a helmet floating off the head.

STYLE: hand-painted anime look, clean dark ink outlines, soft painted shading, warm natural colours, as in the attached picture.

THE HAIR
Long, straight-to-slightly-wavy hair, worn loose, falling past the shoulders to the top of the shoulder blades; the ends must stay inside the picture. It is parted a little off centre on top and falls in long, thick, tapering clumps: over the ears, down the sides of the neck, and down the back. In front, a ragged fringe of pointed clumps falls to just above the brows, and longer clumps frame the face down to the jaw, clear of the eyes. At the front the hair falls BEHIND the shoulders on both sides, so the neck and collarbones stay visible from the front. The ends are layered and pointed, not cut straight. Each clump stands clearly apart from the neck and shoulders, with a thin gap of white or shadow where possible, so the hair can be separated from the body.

HAIR COLOUR AND PAINTING (the same for every hairstyle)
Dark chocolate brown, slightly darker at the roots and a touch warmer and lighter at the tips. Soft shading only: one soft lighter band across the top is fine, but no bright white shine spots and no glossy highlights. Big, clearly separated, solid clumps with a dark ink outline round each; fine strand lines painted inside each clump to show the flow. No single loose hairs, no thin wisps, no fuzzy or see-through edges: every lock is thick enough to be modelled.

LAYOUT
One square image, 2048 x 2048, with exactly four views in a 2 x 2 arrangement, exactly where they are in the attached picture and at the same size:
- Top left: FRONT view, looking straight at us.
- Top right: BACK view, seen from directly behind (no face at all).
- Bottom left: SIDE view, facing the LEFT edge of the picture (we see his right side).
- Bottom right: SIDE view, facing the RIGHT edge of the picture (we see his left side).
Head, neck and shoulders only, cut off as in the attached picture. Keep wide empty pure white space round each view. Nothing touches, overlaps or is cut off at the top or sides.

RULES
- The same boy, the same head and the same hair in all four views: same size, same shapes, same clumps.
- Flat, straight-on orthographic views at eye level: no three-quarter angle, no perspective, no tilt, no looking up or down.
- The hairstyle is symmetric: its left and right halves mirror each other, and the two side views are exact horizontal mirror images of each other.
- The face, ears and neck stay exactly as in the attached picture wherever the hair does not cover them. The hair never covers the eyes.
- Soft, even light from the front. No strong shadows.
- Plain pure white background (#FFFFFF).

DO NOT ADD
Clothes, hats, headbands, ribbons (other than what the hairstyle asks for), jewellery, scenery, text, labels, arrows, borders, grid lines, effects or extra views.

Return one finished image.
```
