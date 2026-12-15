# Checking a character

How to tell whether a body is right, before anyone has to play the game to find out.

The clean hero's hands took several rounds to join to its arms, each one found by eye in play: a
hand that was a separate piece, a wrist as thick as the forearm, two wrists in a row, a join that
pulled apart when the thumb moved, a band of the wrong colour. Every one of those can be seen in
half a minute in the lab or read off a number in the report. This page is the order to do it in.

## The four checks

| Check | Where | What it catches | How long |
|---|---|---|---|
| **Body report** | end of `build_tier.py` | shape, joins and skinning that are wrong as numbers | part of the build |
| **Lab** | `?lab` in the game | anything that looks wrong: proportion, ledges, bands, pinching, in any pose | a minute or two |
| **Animation check** | `?verify` in the game | meshes passing through the body, joints past their range, hands that miss, jumps | about 3.5 minutes |
| **Asset check** | `npm run check:assets` | triangle and texture budgets, missing clips, sockets and bones | seconds |

Do them in that order. The report costs nothing and stops a bad build before anyone looks at it;
the lab is where a person or an agent decides it looks right; the animation check and the asset
check are the gates before it is committed.

## 1. The body report

`build_tier.py` measures every body it builds and prints a line per check, `ok` or `FAIL`, with
what it found and what it wanted. The same goes to
`evolution-3d/export/previews/<name>/report.json`. `--strict` makes a failed report fail the build
(the body is still exported, so it can be looked at).

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_tier.py -- --name hero_clean --bare-wrists --preview --strict
```

What it measures, and the mistake each one was written for:

- **One closed skin**: pieces and open edges. A hand that is only pushed into the arm is a second
  piece.
- **Triangles** and **skinning**: the character budget; no vertex without a bone, none on more
  than four.
- **The wrist is narrower than the forearm**, both ways, with the forearm, wrist and palm sizes
  in centimetres. A wrist as thick as the arm is a club.
- **No ledge from forearm to hand**: the largest change in the arm's size from one centimetre to
  the next. A wrist that steps in, or a second wrist, shows as a jump.
- **The wrist moves as one**: how differently two joined vertices follow the bones. Where that
  is large the skin tears when the joint moves.
- **The two wrists match**. The hero's own were 7.4 and 9.4 cm thick.
- **Colour across the wrist**, in levels out of 255.

The limits sit at the top of the report's section in `build_tier.py`. They were set on the clean
hero, the only body measured so far: when a new body fails one, look at it in the lab before
deciding whether the body or the limit is wrong.

The shape checks only run for a body with bare wrists (`--bare-wrists`). Under a wrist wrap the
hand's end is hidden and none of them apply.

## 2. The lab

```
http://localhost:5173/?lab
```

The game itself, with the same body, skeleton and animation code, but the world is not drawn: the
hero stands on a plain gridded floor, with only the things it can pick up or work at. Nothing can
stand in front of what you are checking.

- **Left**: the stage, with the game's own camera (drag to look, wheel to zoom).
- **Right**: the same frame close up from the front, the hero's left, the back and its right, at
  one joint, without perspective, and under them how far each wrist is bent and turned and each
  elbow and knee folded.
- **Top left**, the controls:
  - *time*: stop, one frame at a time, or half, quarter and tenth speed;
  - *do*: walk, run, roll, strike, block, change tool, use, take a hit, be knocked down;
  - *look at*: wrists, hands, elbows, shoulders, neck, face, hips, knees, ankles, whole body;
  - *camera*: front, either side, back; whole figure or close;
  - *go to*: the open floor, or beside each thing to pick up, carry or work at;
  - *world*: draw the world again.

Keys: `P` stops and starts time, `.` steps a frame, `[` and `]` change joint.

Other bodies: `?lab&body=file` is the body in the hero's own file; `?lab&gear=scavenger` a gear
tier; `?lab=elbows` starts on another joint.

### What to look at, for a new body

1. Standing, *look at* **body**: proportions from all four sides.
2. Each joint in turn, standing: wrists, elbows, shoulders, neck, knees, ankles.
3. **Run** at a tenth speed with *look at* **wrists**, then **elbows**, then **knees**. Stop on
   the frames where a limb is most bent.
4. *Go to* **log**, **use**: carrying turns each wrist about 86 degrees, the hardest thing a wrist
   is asked to do here.
5. **Roll** and **knock down**, stepping frame by frame.
6. **Change tool** with *look at* **hands**.

A joint is right when, from all four sides, its outline has no step and no pinch, no band of
colour crosses it, and no ink line runs round it.

### From a script

An agent drives the lab through the page's console and takes pictures of the result:

```js
const press = (label) => [...document.querySelectorAll('#lab-bar button')].find((b) => b.textContent === label).click();
press('run'); press('0.25×'); press('wrists');
__LOOK__.measure();   // { 'Left wrist bent': 5, 'Left wrist turned': -16, 'Left elbow': 35, ... }
__LOOK__.freeze();    // stop time
__LAB__.step(5);      // five frames on
__LAB__.goTo(x, z); __LAB__.cameraFrom(Math.PI); __LAB__.setSpeed(0.1); __LAB__.world(true);
```

## The same views, in the real world

```
http://localhost:5173/?look=wrists
```

The game as it is played, in a pane, with the close views beside it. Use this when something is
only seen at a place or in a moment of play: go there, and the views show it from all sides. The
close views still draw only the hero.

## 3 and 4. The gates

```
http://localhost:5173/?verify
```

```bash
npm run check:assets
```

`?verify&body=file` runs the animation check on the body in the hero's own file, to compare.

## Watching a move from a command

Something that goes wrong between two frames, or in one corner of a move, is easiest to find as a
contact sheet: every few frames of it in one picture, from a fixed place. `npm run play` takes
`view=x,y,z,tx,ty,tz` for the camera and `sheet=prefix` to put shots together; in a `run=` file,
`window.view` can follow the hero and `await sheet('name', 5)` makes the picture. The files in
`scripts/runs/` are worked examples: putting the axe away while running (`axe-stow-sheet.js`),
drinking with the axe in the other hand (`drink-sheet.js`), and a frame-by-frame tracer that prints
where a hand jumps or the tool flicks, and at what point of the change (`axe-trace.js`).

The animation check names a scenario and the worst moment; the tracer names the frame; the sheet
shows what it looks like. All three were needed on 15 December 2026: the check said "axe 7.6 cm
inside the head", the sheet showed the axe being lifted over the head to hang behind the shoulder,
and the cause was the rule that chose where it hangs.

## Hands and feet against the world

The animation check also tests each forearm and hand, and each shin and foot, against the solid
things round the hero: walls, logs, trunks, stumps, the bench, the ladder, stones. A point is
inside one when rays from it along the six axes all leave through the back of a surface (at least
four must meet something), and how deep is the nearest of those. A hand on bark touches; one
in the bark by more than 2 cm fails, and the report says what it was in and when. Leaves, grass,
water, the ground and anything 8 m across or more (floors, the cliff) are left out, and so is what
is being carried. Last in the check are two scenarios that are all about this: walking into a
tree and pushing on, and wading deep into the pool.

It was added because the faults of December 2026 in reaching, drinking and bracing were all
between a hand and the world, which the check did not look at. The first version cast rays at
every mesh near the hero, ground included, and took more than ten minutes; leaving out what is
wider than a field, and gathering the solids only when the hero has moved on, brought the whole check
back to about two minutes.

What it found on its first run (15 December 2026), none of it seen before:

| Scenario | What | How deep |
|---|---|---|
| Walking into a tree, punching a tree, picking up beside a stump | a foot in the roots of the stump. The hero stops at the trunk's round blocker, and the roots flare out past it | 11 to 22 cm |
| Placing a log in the wall | the right hand in the log below, as the new one goes down | 5 cm |
| Placing a log high in the wall | the left hand still round the log just placed, as it lets go | 8 cm |
| Hanging the door | a foot in the old door leaning by the frame | 6 cm |
| Putting a log on the workbench, working at the bench | a hand in the bench's top, and the steadying hand in the log being worked | 6 and 10 cm |

The roots were the largest and the easiest. A tree's blocker now stops the body at 1.6 times the
trunk's radius, where the roots are at ankle height (measured on the six models: 1.55 to 1.83), and
keeps the trunk's own radius as `surface`, where a hand goes to brace. Walking into a tree went
from 18.6 to 10.5 cm; the wrist braced against the bark is now 5 cm off it, where the palm (8 cm
long) lies on the bark, not 1 cm, where it went into it. The roots' tips at the ground still reach
further than that. Punching a tree (11 cm at its first frame) is where the check puts the hero,
not where the hero could walk to. The hands at the house want the reach to stop at the surface it goes to.

## When something still looks wrong

1. Find it in the lab, stop time on the frame, and say which joint, which view and which action.
   A picture of the lab is worth more than one from play: it has all four sides and the angles.
2. Ask what it is before changing anything. In the hands' case every round fixed something real
   and the wrist still looked wrong, because the cause was upstream: the hand had been widened
   for another arm. Measure both things that meet (the report prints the forearm, the wrist and
   the palm) before reshaping either.
3. Give it a number and put it in the report, so the next body is checked for it without anyone
   having to look.

## The skin in a crouch: why eating and drinking look like clay

Measured on 15 December 2026 with `npm run play -- run=scripts/runs/skin-strain.js`, on `Hero_clean_Mesh`
(19,825 vertices, 21,148 triangles). The script skins the body on the CPU every sixth frame and counts the
triangles whose area falls under half of the bind pose's or goes over 1.6 times, by the bone each follows most.

| | crushed (< ½ area) | stretched (> 1.6×) | where, over standing still |
|---|---|---|---|
| standing still | 194 | 257 | armpits and shoulders (the bind pose has the arms straight out) |
| eating from a bush | 628 | 829 | thighs +205 / +164, shins +111 / +93, right hand +105, lower spine +96, hips +53 |
| drinking at the pool | 806 | 995 | thighs +334 / +330, lower spine +169, hips +113, shins +113 / +96 |

So the clay look is the skin, not the animation's angles: every joint stays inside its range, but in a crouch
the hips, thighs and belly fold into one another. Listing the bones each crushed triangle follows showed why:
much of the skin round the hips followed **the left thigh, the pelvis and the right thigh at once**. The trousers
are one closed shell across the crotch, so Blender's bone heat (`skin()` in `tools/blender/rig_for_mixamo.py`)
let each thigh pull the far side of the body; in a squat the thighs turn apart and tear that skin between them.
Bone heat also spreads each bone wide, and a linear blend over a wide band loses volume as the joint folds.

### What was tried

Scored on four poses taken from the game (standing, eating low, drinking low, drinking with the hand up), as the
crushed and stretched triangles of the three moving poses added up. 4,419 to start with.

| Tried | Total | |
|---|---|---|
| Dual-quaternion skinning (in the shader) | 5,585 | Crushes less, but bulges the joints out much more with weights this wide. A 25/75 mix: 4,520. Taken out again. |
| Smoothing the weights, 5 to 60 rounds | 5,678 to 7,788 | Wider bands: worse. |
| Half-joint helper bones at hips, knees, spine, elbows | 4,394 to 5,010 | Nothing at the hips (the crushed skin is not where hips and thigh share), worse at the knees. |
| Sharpening the weights (each to the power 1.5, then renormalised) | 3,780 | Narrower bands. |
| A leg's weight on the far side of the middle given to the near thigh | 4,196 | |
| **Both: far-side legs to the near thigh, then sharpen 1.5** | **3,431** | **In use**: `tidySkinWeights` in `src/game/skinWeights.ts`, as each body loads. |

The weights in the hero's own file (`?body=file`) were measured as a possible donor: they are worse (drinking:
1,560 crushed), so there was nothing good to copy from.

With the tidied weights, the most crushed at once (the animation check's measure): eating 455, drinking 397, as
against 628 and 803. `?verify` now fails a scenario over 550 (`SKIN_CRUSHED_LIMIT`); with the weights as built
(`?rawweights`) it fails five: picking up from the ground 816, lifting a log 704, putting it down 747, drinking
802 and 882.

The posture asked the most of the skin that any posture could: a full squat with the back bent too. How the body
goes down to a thing now depends on its weight: see [interactions.md](interactions.md).

### Still to do

- The tidying belongs in the build (`build_tier.py`), with the count in the body report, so a body is checked
  before it ever reaches the game. It runs at load for now because that could be measured on the game's own poses
  at once.
- The front of the hip and the back of the knee still crush in a deep squat, as skin does. Corrective shapes, or
  helper bones with weights made for them (not moved over from the old ones, as was tried), are the next step.

## Not covered yet

- **A wrist turned a long way.** All of a hand's turn about the arm is taken up at the wrist,
  because the skeleton has no bone along the forearm to share it. Carrying a log (86 degrees) the
  wrist narrows a little. A forearm twist bone would fix it; nothing measures it yet.
- **Elbows, shoulders, knees and neck** are looked at in the lab but have no numbers in the
  report.
- **The report's limits** come from one body.
