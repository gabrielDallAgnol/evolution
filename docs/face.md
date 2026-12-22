# The hero's face

The body's face is painted on from the front drawing. On the hero's body (hero_base) **only the
eyelids move**: see the next part. The drawn faces described after it were made for the first hero
(hero_clean, removed 18 December 2026): no sheet has been drawn for hero_base, so `equipment.face`
is null in play and nothing feeds `HeroFace.update`. They are kept for the day a sheet is drawn.

## The eyelids (22 December 2026)

`src/game/hero/eyelids.ts`. He blinks, screws his eyes shut at a blow, and keeps them shut while he
is knocked down. No new art and no face bones: the lids are drawn in the body's own shader
(`heroLook.ts` puts them in, before the skin is recoloured), at the place of the eyes in the bind
pose, so they move with the head exactly.

| When | What | Seconds |
|---|---|---|
| every 2 to 6 s, and one in six or so twice | a blink | shuts in 0.06, stays 0.04, opens in 0.12 |
| he looks somewhere else by more than 0.35 rad (a glance, an animal, a thing to use), 1.8 s or more after the last | a blink on the way | the same |
| a blow | a wince, 0.9 shut | shuts in 0.04, stays 0.30, opens in 0.18 |
| falling and lying knocked down, or in a faint | shut | opens over 0.35 as he begins to get up |

- **The skin of a lid is the skin painted just under that eye**, read from the outfit's own picture
  and folded up over it, then recoloured with the rest. So it has the tone, the paint, the light and
  the dirt of what is round it. (First tried: the palette's skin colour, flat. It stood out clean on
  the worn face.) A little rosier than the cheek, and darker up in the socket: with only the cheek's
  colour the lid was a yellow disc.
- **Shut, the lower lid comes up to meet the lash line** over the last third of the way. With the
  upper lid alone a sliver of white stayed under the lashes, at the corners most.
- The painted upper lash line is covered as the lid leaves it, and its shadow stays as the crease.
- **There is no tired, sleepy or resting half-lid, on purpose.** Passing through half shut for two
  frames reads as a lid; held there it is where a painted lid shows most.
- Chance is a stream of its own, not `Math.random`, so the checks draw the same numbers as before.
- Open, the shader skips it all. The sums each frame are a few lines, and allocate nothing.
- The creation screen (`?create`) draws the lids right in every skin tone, but he does not blink
  there: nothing calls `eyelids.update` on that page yet.

Looking at it: `npm run play -- "?fair&blind" run=scripts/runs/eyelids.js size=960x720` (open, half
and shut, from the front, three-quarters and at play's distance, in two skin tones, on one sheet;
`&skins=`, `&fit=`, `&lids=`, `&single`; `&shots=0` for the numbers only). From the console,
`__APPEARANCE__.eyelids.pin(0.5)` holds them, `pin(null)` lets them go.

Measured: standing for 60 s he blinks 17 to 27 times (the glances bring some), each 0.20 s and fully
shut, at 60 frames a second and at 30. A blow shuts his eyes for 0.5 s, a knock-down for 2.2 s. Of 18
looks elsewhere in 60 s, 15 to 18 had a blink within a tenth of a second (the rest came too soon after
the last). The cost: 0.1 microseconds a frame on the processor; the body filling the picture,
drawn with no graphics chip, took 61 to 68 ms with the lids and 62 to 70 without, so nothing that shows
over the noise. Not timed on a real graphics chip.

**Another body** needs its eyes measured: `npm run play -- "?fair&blind" run=scripts/runs/eye-places.js size=160x100`
lays its painted face flat with a millimetre grid (`scratch/shots/eye_places.jpg`) and prints the rule
from a place on the face to its paint. Put them in `EYES` in `eyelids.ts`. On hero_base the rule
misses by at most 1.2 and 3.9 pixels of 2048.

# The drawn faces (made for the first hero)

Over the painted face the game lays drawn faces that change as he lives: he blinks, glances,
strains, pants, winces, chews and smiles. Started 16 December 2026.

## How it is made

1. **The drawing.** One sheet of twelve faces, 4 across and 3 down, drawn by Gemini (Nano Banana)
   from `public/assets/reference/hero_clean/front.png`: `public/assets/reference/hero_clean/face/expressions.jpg`.
   The prompt is at the end of this page. The owner preferred the sheet's finer lines to the painted
   face, so the sheet's face is the one shown, not a copy of the old one.
2. **The fit:** `tools/face_sheet.py`, run with Blender (it has numpy; PIL is not installed):

   ```bash
   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/face_sheet.py -- --body hero_clean
   ```

   - finds the twelve heads by their ink and lines each up on the calm one by phase correlation
     (the hair, ears and outline are the same in each); the report gives how far each moved and how
     far its hair then differs;
   - pictures the body's head (as built, from `evolution-3d/bodies/set_<body>_painted.glb` once
     build_hair.py has repainted the one in play) from the front with no perspective, finds each
     painted eye by its white and then the iris inside it, and scales and moves the calm face so its
     irises land on them;
   - keeps the sheet's skin as drawn: build_hair.py paints the head that colour (the body's own is
     within 2% of it);
   - cuts the faces off just over the highest brow of any face, and takes out the drawn lock between
     the brows: the hair the game grows hangs over the forehead (docs/hair.md). The cut is the atlas's
     last cell (`keep` in the json);
   - writes every face cut to one square window on the head, `public/assets/hero/face/<body>.jpg`
     (4 x 4 cells of 512), and `<body>.json` (the window in the body's bind-pose metres, the cells,
     the mask, the report);
   - writes `scratch/face/<body>_on_body.png`: each face laid on the front picture as the game will,
     the painted face first. **Look at it before going into the game.**
3. **In the game:** `src/game/hero/heroFace.ts`. When a body with a face is put on (`Equipment.setBody`),
   its material blends the window in, inside a soft-edged oval, over brows, eyes, nose and mouth.
   - The window is placed from each vertex's bind-pose position, so the face moves with the head exactly.
   - Only what the Head bone mostly carries and what faces forward takes it, so the neck, collar,
     ears and back of the head keep their paint.
   - Eyes and brows come from one face and the mouth from another, changing over below the nose
     (`split` in the json). So "calm eyes, open mouth" (panting) needs no drawing of its own.
   - A change fades over 0.08 s (a blink over 0.03 s).
   - Light, rim, wetness and the ink outline are the body material's own and are untouched.

## What he shows, and when (`HeroFace.update`; nothing calls it now)

| He is | Eyes / mouth |
|---|---|
| standing about | calm; a blink every 2 to 6 s (now and then twice); a glance to one side every 5 to 11 s |
| looking well to one side (over 0.45 rad from where his head points) | the glance that way, for at most 1.5 s, while the head catches up |
| ready to fight (`combat` stance) | frown |
| running for 2 s or more, or winded from work (`breath`) | mouth open (`breath`), until a few seconds after |
| swinging the axe, attacking, lifting | effort (eyes screwed up, teeth clenched) |
| struck | surprised for a tenth of a second, then pain; pain while lying hurt |
| eating | chewing twice a second, then happy for 1.6 s |
| drinking, the water at his mouth | eyes shut |

`glance` is drawn looking to the picture's right, which is the hero's **left**; `glance_other` is
that face mirrored by the tool. The sheet's sixth cell, `glance_slight`, came out looking the same
way as the fifth and is not used.

## Checking it

- `?lab=face`, row **face**: *as in play*, any one face pinned, or *painted* to see the body's own.
- `npm run play -- "?lab=face" run=scripts/runs/face.js size=600x600`: every face close up in the
  game's light, from the front and at three-quarters: `scratch/shots/face_front__sheet.jpg`, `face_side__sheet.jpg`.
- `npm run play -- "?trials" run=scripts/runs/face-play.js`: which face he wears, second by second,
  standing, running, after running, hit, knocked down, eating. On 16 December: standing 85% calm;
  panting from 2 s into a run to 3 s after; pain 2.5 s of a knock-down; 1.6 s chewing then 1.6 s happy.
- From the console: `__FACE__()` is the face; `.pinned = { eyes: 'blink', mouth: 'calm' }`,
  `.enabled = false`, `.blinking = false`, `.faces`.

## What was found on the way

- The cells of one Gemini sheet lined up on each other to within half a pixel, and their hair
  differs from the calm cell's by 3 to 5% of brightness. A sheet is good enough; one picture per
  face is not needed.
- The sheet's eyes are 2.52 times closer together, in its pixels, than the body's painted ones in
  the front picture's pixels. Lined up on the eyes, its nose and mouth land on the body's within a
  few pixels, so a single scale and shift is enough, with no warping.
- The iris finder takes the darkest tenth of a box round each eye, so the upper lash line pulls
  it up a little. It does so the same on the sheet and on the body, so the two still agree.

## Drawing another set

Start a new chat, attach `front.png` of the body, and paste the prompt below. Save the result as
`public/assets/reference/<body>/face/expressions.jpg` and run the tool with `--body <body>`. The
tool stops if it does not find 4 x 3 heads and warns about any face that does not line up.

```text
Create a FACIAL EXPRESSION SHEET for the boy in the attached picture, to be used as face textures in a 3D game.

Draw ONLY his head and the top of his neck, seen straight from the front, exactly as in the attached picture: same face, same hair and fringe, same colours, same ink lines, same hand-painted anime style. Head perfectly straight and upright, looking at us, no tilt or turn.

LAYOUT
One square image, 2048 x 2048, divided into a 4 x 3 grid of 12 equal cells (4 across, 3 down). One head in each cell, centred, the SAME size and in the SAME position in every cell, so the cells could be stacked on top of each other and only the face would change. Plain pure white background (#FFFFFF). Wide white space around each head; nothing touches or is cut off.

IN EVERY CELL THE HEAD, HAIR, FRINGE, EARS AND FACE SHAPE ARE IDENTICAL. ONLY THE EYES, EYEBROWS AND MOUTH CHANGE.

THE 12 CELLS, left to right, top row first:
1. Exactly as in the attached picture: frowning eyebrows, eyes open, mouth closed.
2. Calm: eyebrows level and relaxed, eyes open and soft, mouth closed and neutral.
3. Blink: both eyes fully closed, single curved lash line, eyebrows relaxed, mouth closed.
4. Sleepy: both eyes half closed, eyebrows relaxed, mouth closed.
5. Looking left: calm face, irises moved to the picture's LEFT corner of each eye, mouth closed.
6. Looking right: calm face, irises moved to the picture's RIGHT corner of each eye, mouth closed.
7. Effort: eyes squeezed narrow, eyebrows pulled down and together, teeth clenched and showing.
8. Out of breath: eyebrows slightly raised, eyes open, mouth open in a small oval.
9. Pain: eyes shut tight, eyebrows pulled up in the middle, mouth open in a grimace.
10. Happy: eyes closed in upward curves, eyebrows relaxed, small closed-mouth smile.
11. Surprised: eyes wide with small irises, eyebrows raised high, mouth a small open "o".
12. Eating: calm eyes, eyebrows relaxed, mouth slightly open as if chewing.

DO NOT ADD
Text, numbers, labels, grid lines, borders, shadows, body, clothes, background, or extra heads.

Return one finished image.
```

- The first body's head sat lower in the front picture than the bald body's; looking for its eyes in
  a fixed box found the shading by the ears on the second (eyes 40% too far apart). Finding the
  whites first does not depend on where the head sits.

## Not done yet

- A gear tier with a helmet or another body has no face of its own until a sheet is drawn and fitted for it.
- `sleepy` is drawn but nothing in play asks for it yet (no tiredness to drive it).
