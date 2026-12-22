# The slime

`public/assets/creatures/slime.glb`, built 14 December 2026 from the drawings in `public/assets/reference/slime/`. Three live in the woods by the house, moved by `src/game/creatures/slime.ts`.

| | |
|---|---|
| Size | 0.60 m wide, 0.41 m tall: up to the hero's knee |
| Triangles | 2,944 (body 2,400, face 544). No texture |
| `slime_body` | One plain material, `slime_body`: change its colour or opacity freely |
| `slime_face` | Eyes and mouth as their own mesh, so they stay dark when the body is tinted or see-through. 11 shape keys: `blink wide happy hurt angry`, `open grin frown small`, `look_side look_up` |
| Pivot | Middle of the base, on the ground. Faces +Z, as the hero does |

## How it moves

Nothing is a recorded clip. An act says how tall the body wants to be and how it leans, and the body follows on a spring, so starts, landings and blows wobble by themselves. Squashed it widens, so it keeps its volume.

| Act | What it does |
|---|---|
| `idle` | Breathes and blinks; its eyes follow what it watches |
| `look` | Looks left, then right |
| `hop` | Crouches, stretches in the air, lands flat. How it gets about |
| `notice` | A start: wide eyes, open mouth, a small jump |
| `happy` | Bobs from side to side with a grin |
| `hurt` | Squashed and pushed back, eyes screwed up |
| `sleep`, `wake` | Slumps and breathes slowly; stretches tall when woken |
| `lunge` | Draws back, trembles, leaps with an angry face; flattens on what it hits, and bounces off |

In the woods (`createSlimes`): they wander near home, notice the hero within 5.5 m, follow at 1.4 to 2.6 m, are pleased with one who stands by quietly, shy from one who runs at them, and hop away for 7 seconds when struck. The third is asleep until footsteps wake it. They do no harm and cannot be killed yet. They are left out of `?verify`, `?lab` and `?look`.

## Struck (22 December 2026)

Measured with `scripts/runs/animals-struck.js`.

- **It springs back.** Its height went 0.68, crept up to 0.94, sagged to 0.88 and reached 1 after 0.7 s, as if it leaked: the act
  held it low just when the spring would have thrown it up. Now 0.68, 1.26 at 0.3 s, and still by 0.5 s.
- **Struck in the air it flies.** It used to come straight down at a steady 4 cm a frame from the top of its hop, with its landing
  squash and sound while still in the air. Now the blow knocks it up at 1.4 m/s and it falls at 9.8 (`fall` in `slime.ts`):
  from 17 cm up to 25, down after 22 frames, 0.9 m away in place of 0.46, one landing. A leap cut short by anything else falls too.

## Checking it: the creature lab

http://localhost:5173/?creature=slime shows it alone in the game's own light, with a button for every act, expression, colour and see-through, and time that stops, steps and slows. From a script:

```js
__CREATURE__.play('hop'); __CREATURE__.step(20);  // 20 frames on, time stopped; returns its height, lean and face
__CREATURE__.face('angry');                       // hold an expression; null lets go
```

## Building it again

```bash
for v in front back left right; do cp public/assets/reference/slime/$v.png evolution-3d/raw/slime_$v.png; done
```

```bash
tools/image_to_3d.sh slime 1234 256 "front back left right"
```

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_slime.py
```

## What was learned

- **Four straight-on drawings do not say that a body is round.** The generator made a rounded square: its reach from the corner was 1.199 times its reach square on (1 is round, 1.41 a square). It looks right from the front, back and sides, and wrong from every other angle. `build_slime.py` makes every level an oval, which brings it to 1.009, and stops if it is over 1.03. Look at any generated creature from a corner.
- **The drawings' paint is not used.** They have soft shine patches that do not agree between views, and paint would get in the way of changing the colour.
- **Outline:** `attachInkOutline` with a depth push of 0. The depth push of 0.045 the hero uses shrinks the outline behind the body at close range, and it vanishes.
- **See-through:** leave the ink outline off. It is a dark shell round the back, and it shows through the body and turns it grey.
- **Expressions can sink into the body.** Each is laid on the surface, but mixed with a sideways look the points travel in a straight line through a curved body: hurt while looking aside ended 2.1 mm inside. So the eyes travel less (`look_side`, `look_up`), less still in a strong expression (`STRONG`, in both `build_slime.py` and `slime.ts`: keep them the same), and the build measures 42 mixes and stops under 0.5 mm. It is at 0.53.
- **Ripples in its own shadow:** the side away from the sun showed rings. It takes no shadows now, which ends them.

## Why it stands out

Before this the woods hid it: dark blue in the trees' shade, half covered by grass and ferns, a pale dot from afar. It is drawn the way anime draws a figure over a painted background:

| | Where |
|---|---|
| A clear blue, `0x3fa9f8`. The game's light washes colour out, so it is set deeper than it looks | `BLUE` in `slime.ts` |
| The trees' shade does not dim it: it takes no shadows, and has a little light of its own (0.16) | `receiveShadow`, `setFillLight` |
| A bright rim (0.3) and a hard white shine at its top left, whichever way it is seen from | `rimStrength`, and `glint` in `toonMaterial.ts` |
| An ink line of 12 mm, up from 7 | `attachInkOutline` |
| Grass and ferns lie down round it, and further out on the camera's side. Six creatures at once, the nearest first | `clearFor` in `forest.ts` |

Any new creature can have the same: `glint` is an option of `createToonMaterial`, and `clearFor` takes any list of places. Look at it in shade, in tall grass, behind a fern and from about 8 m, beside the hero.
