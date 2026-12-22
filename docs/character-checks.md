# Checking a character

> **18 December 2026:** the first hero (hero_clean) and his outfits were removed: the hero's body is hero_base, the default (no `?body=` needed). Sections below about hero_clean, `?body=file`, `?gait` and `?oldmoves` are the record of how the present body came about.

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

**If `?lab` shows the woods and not the bare stage** (19 December 2026): the lab takes the scene from the first
time it is drawn to the screen, and dresses it. It used to take the first time it was drawn at all; once the stream ran
near the lab's spot, that was the pool's underwater pass (`water.ts`), which puts the sky and the camera's layers back
when it is done, and the stage was undone on its first frame. In a script, `g.scene.background` reads `8f96a3` on the
stage and `8a93a6` (the sky) in the woods.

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
| **Both: far-side legs to the near thigh, then sharpen 1.5** | **3,431** | **In use**: `tidySkinWeights` in `src/game/hero/skinWeights.ts`, as each body loads. |

The weights in the hero's own file (`?body=file`) were measured as a possible donor: they are worse (drinking:
1,560 crushed), so there was nothing good to copy from.

With the tidied weights, the most crushed at once (the animation check's measure): eating 455, drinking 397, as
against 628 and 803. `?verify` now fails a scenario over 550 (`SKIN_CRUSHED_LIMIT`); with the weights as built
(`?rawweights`) it fails five: picking up from the ground 816, lifting a log 704, putting it down 747, drinking
802 and 882.

The posture asked the most of the skin that any posture could: a full squat with the back bent too. How the body
goes down to a thing now depends on its weight: see [interactions.md](interactions.md).

### Still to do (as it was on 15 December)

- The tidying belongs in the build (`build_tier.py`), with the count in the body report, so a body is checked
  before it ever reaches the game. It runs at load for now because that could be measured on the game's own poses
  at once.
- The front of the hip and the back of the knee still crush in a deep squat, as skin does. Corrective shapes, or
  helper bones with weights made for them (not moved over from the old ones, as was tried), are the next step.

## The weights fitted to his own poses (22 December 2026)

Seven rows of the animation check failed on crushed skin. The weights of hero_base were still Blender's, tidied. Every
pose the check and 23 baked moves put him in was kept as matrices (`scripts/runs/skin-poses.js`), so that weights can be
tried on some 2,500 poses in half a minute outside the browser.

**Where it was crushed.** Of the 300 triangles crushed when he only stands, 240 are the armpits and shoulders: his body
was made with the arms straight out. On top of that come the hips, the inside of the knees, and, in three moves, one
line across the belly: the back's lowest joint had 59 degrees of bend picking something up and 62 getting up, the two
joints above it 8 and nothing.

**The weights are fitted now** (`scripts/skin/fit.mjs`): the skin in some 110 of those poses is asked to stay as near as it can to the
skin at rest, each patch turned but not stretched, and only how much each place follows each bone may change (four bones,
as before). Standing, walking and running are held to what they were; head, hands and soles are left alone. The result
is written into `set_hero_base.glb` in place of Blender's weights, so it costs nothing to load, and `tidySkinWeights`
leaves a body so marked alone.

```bash
node scripts/skin/fit.mjs off
npm run play -- "?trials&blind" run=scripts/runs/skin-poses.js size=160x100
npm run play -- "?stage&body" run=scripts/runs/skin-poses.js size=160x100
node scripts/skin/fit.mjs
node scripts/skin/crumple.mjs fitted
node scripts/skin/fit.mjs write
```

| Most crushed at once, in the animation check (limit 550) | Before | Now |
|---|---|---|
| Three-hit combo | 624 | under 550 |
| Roll | 565 | under 550 |
| Knocked down and getting up | 689 | under 550 |
| Swinging the axe; chopping a tree | 558; 563 | under 550 |
| Picking up from the ground | 863 | **595** |
| Picking up from waist height | 695 | **565** |

The check looks at every twelfth frame. At every third, the worst moment (same poses, only the weights changed):

| | Before | Now | | Before | Now |
|---|---|---|---|---|---|
| Roll | 880 | **844** | sit on the stool | 609 | 455 |
| getting up | 727 | 475 | sit on a seat of 30 cm | 630 | 516 |
| standing | 307 | 212 | crouch | 616 | 472 |
| walk | 396 | 326 | kneel and work | 453 | 325 |
| drinking | 322 | 297 | eating | 433 | 381 |
| dodge roll | 838 | **774** | sit on his heels | 480 | 498 |
| pull a plant | 899 | **753** | lifting a log | 489 | 544 |

So the roll is still past the limit for a moment the check does not look at, and plain squats (sitting on his heels,
lifting a log) crush a little more than they did, while their stretched skin fell by a sixth to a third. What shows in the
pictures (`scripts/runs/skin-look.js`): the rope belt stays one level line round him where it was torn into a zigzag,
and the knee keeps its paint where it was wrung into a spiral.

**His shape standing, walking and running is the same**: pictures of the game from three sides differ by 0.4 to 1.8 of 255,
against 0.01 to 1.05 for two runs of the same build, all of it hairlines at his edge (`scripts/runs/skin-same.js`). The
movement check gives the same number in every row, breath and joins too; the floor check gives the same highest and lowest.

**A deep fold is shared** (`src/game/hero/backBend.ts`): past 25 degrees in the back's lowest joint, over half of the rest goes to the
pelvis, turning over the thighs, and the rest to the two joints above. Legs, chest and head stay as they were turned. It
is laid on before the arms reach, so the hands still arrive. Picking up from the ground: 874 before, 752 with the weights
alone, 597 with both.

**What was tried and left out**

- **Going after the count.** A last stage that moved weights to open whatever was crushed brought every pose under 550 (the roll to
  458). It had done it by crumpling: more sharp creases than before in most poses, and light specks on the back of his
  shoulder as he stands. `scripts/skin/crumple.mjs` counts the creases (an edge that bends 60 degrees more than at rest):
  at the worst moment, on average over 44 moves, 215 before, 263 so (more in 40 of the 44), and 152 as it is now (more in none). Made to count only skin
  facing the right way, the same stage gained nothing. **The count of crushed triangles can be bought: read it beside the creases.**
- **A bone more at each joint, turned half as far**, with weights fitted for it: a tenth fewer crushed again. Left out:
  nine more bones for every place that lists his skeleton.
- **The soles fitted too**: his feet slid 5.3 cm running for 4.2, with the bones the same. They are held out of it.
- **The lean shared at once, not after the reach**: the reach then bent the lowest joint again by as much, and 890 became 924.
- **The hard poses counted three times**: picking up no better (615), lifting a log worse (580).
- **The shared bend in getting up**: 473 for 487, not worth an arm pulled straight from the hand he leans on.

**What is left.** Picking up from the ground is a full squat with the knees folded 98 to 126 degrees: the crush left is at knees, ankles
and groin and no bend of the back helps it. Lower it by asking less squat of him for a light thing (`planPosture`), or
by a recording of picking up.

**Found on the way: his legs went.** Knocked down, his walk is a stand, which covers no ground; once his speed was exactly nothing the
stride became 0 / 0, that went into the hold of his feet, and both legs were gone from the picture (NaN) as he got up. It
needs him to have stood still for some seconds first. Mended in `playClips`.

## Scenarios that never ran (22 December 2026)

The animation check passed over the building of the house without a word, and said "did not begin" for drinking and eating, which both
work in play. One cause: the log it makes when none is left had no shape, so the baked lift waited for ever for a hand to come to
its ends, and everything after began with him in that lift. The game now refuses a thing with no ends; the check's log has a
shape; a thing it cannot take up, a scenario that does not begin and one that does not end are each said, with what stood in the
way (`inTheWay`). It has 35 scenarios now and had 29, so its count of what is wrong is not to be set beside older ones.

The limit of 550 crushed triangles was set on the hero before this one, who had 110 standing. This one has 280 to 300 standing
still. Seven of the scenarios fail by it alone; the limit has not been changed.

## Not covered yet

- **A wrist turned a long way.** All of a hand's turn about the arm is taken up at the wrist,
  because the skeleton has no bone along the forearm to share it. Carrying a log (86 degrees) the
  wrist narrows a little. A forearm twist bone would fix it; nothing measures it yet.
- **Elbows, shoulders, knees and neck** are looked at in the lab but have no numbers in the
  report.
- **The report's limits** come from one body.

## A body of other proportions

*17 December 2026.* The hero was built about 3.5 heads tall, with legs and arms about 70% of a person's, and every
source of motion (Mixamo, CMU, Uthana, the gait from real people) assumes a person's proportions. Squats crushed the
skin, forearms went into shins, and a run looked as if he were sitting. So a new base body was drawn at about
6.25 heads, and the skeleton made to fit it.

| | Old hero | hero_base | A person |
|---|---|---|---|
| Heads tall | 3.5 | about 6.25 | 7 to 7.5 |
| Hip joints, of the height | 0.40 | 0.50 | about 0.50 |
| Knees | 0.23 | 0.265 | about 0.285 |
| Shoulder to wrist | 0.23 | 0.30 | about 0.33 |

**The drawing.** Gemini would not draw these proportions, from numbers (pixel landmarks), from an edit ("make the
head 25% smaller" changed 1% of the pixels) or with the hero's picture attached (which pulls back to the big head).
Its sheet was corrected instead, by measure:

- `tools/sheet/reproportion.py`: per view, the head scaled about the neck (blending to 1 through the neck), bands of
  the legs stretched (thigh and shin apart: Gemini draws the shins long), then the figure fitted to its quarter.
- `tools/sheet/arms.py`: each arm lifted off along its outline, stretched along its own line, the hand carried with it,
  and what was behind filled in from each side.
- `tools/sheet/mannequin.py <heads> <out.png>`: a plain mannequin sheet at that many heads, to attach as a body to
  follow.

The result is `public/assets/reference/hero_base/` (the sheet, and the four views); `tools/check_turnaround_sheet.py`
passes it.

**The skeleton.** `build_tier.py --fit-skeleton` (with `--name hero_base --bare-wrists`):

1. Finds every joint on the shape, not only the arms (`fit_body_joints`): the hip joints at 0.50 of the height (the
   generated shape fills in between the thighs below the drawn crotch, at 0.42, so that is only where the legs part),
   knees at 0.265, ankles at 0.047; spine shares between hips and neck as the old table had them; the arm's joints
   where the drawing has them. Each is centred in the body's own cross-section there. The head turns over the neck,
   not in the middle of the face.
2. Rigs and weights the body to those joints, and straightens the arms to the T-pose.
3. Writes `public/assets/armour/set_<name>.joints.json`: each joint, in the body's space as the game reads it.
4. Moves the hero's skeleton onto them (`refit_skeleton`): each bone moved whole, so it keeps its direction and roll
   (clips turn bones in their own frames); the fingers move with the hand, and the hero's hands, which every body
   takes, are carried out to the new wrists (+15 cm out and +14 cm up on hero_base). Without this they were grafted
   at the old wrists, cutting the forearm short.
5. Writes `raw/<name>_rigged_for_mixamo.fbx`: the body on that skeleton, to upload to Mixamo.

**In the game** (`src/game/hero/bodySkeleton.ts`), `?body=hero_base` picks the body. As the hero's file loads, before
the animator measures anything, the skeleton's joints are moved to the file's, each bone keeping its orientation;
the clips, which carry a position for every bone, get the new ones, and the hips' travel is scaled by how much
higher they stand (1.25). The speeds at which a recorded stride keeps its feet still (`CLIP_SPEED`) grow with the
legs. With no joints file (the hero now), nothing changes: `check=moves` gives the same numbers to the digit.

`npm run play -- "?lab&body=hero_base" run=scripts/runs/body-look.js size=700x700` shows it standing, walking and
running from the side; `play` passes `body=` on to `check=`.

**What the checks say** (`npm run play -- "?body=hero_base" check=moves`), with the old Mixamo walk and run:

| | Old hero | hero_base |
|---|---|---|
| Running, usual slide | 2.8 cm | 3.2 cm |
| Walking, usual slide | 2.9 cm | 16.8 cm (limit 4) |
| Running, under the ground | 2.1 cm | 4.5 cm (limit 2.5) |

The walk recorded for the old legs, stretched over these, does not plant its feet: no single speed helps (scaled by
1.0 to 1.8 it slid 8 to 33 cm, best near 1.2), and measuring each clip's standstill speed on the skeleton did worse
than scaling by the legs (walk 23 cm). A walk and run recorded for this body (Mixamo, from the file above) are the
answer; measure their standstill speeds when they come.

## Not covered yet

- **A wrist turned a long way.** All of a hand's turn about the arm is taken up at the wrist,
  because the skeleton has no bone along the forearm to share it. Carrying a log (86 degrees) the
  wrist narrows a little. A forearm twist bone would fix it; nothing measures it yet.
- **Elbows, shoulders, knees and neck** are looked at in the lab but have no numbers in the
  report.
- **The report's limits** come from one body.

### Real people's walk and run on the new body (`?gait`, 17 December 2026)

`?gait` (with `?body=hero_base`) replaces the walk and run with loops cut from CMU recordings (default 16_15 walk,
16_35 run; `?gait=16_15@1,16_35@0.6` picks others), converted onto the skeleton *after* it is moved to the body,
so the stride is that body's. `src/game/hero/gaitClips.ts` cuts one stride where the end pose is closest to the start,
takes the travel out, turns it straight ahead, and starts it with the left foot furthest forward a quarter in
(where the game sounds the left step). The speed at which its planted foot stands still is measured from the
stride, and replaces CLIP_SPEED for it. `npm run play -- "?body=hero_base&gait" check=moves` passes it through.

Usual slide on the soles, cm (limit 4):

| Move | hero_clean, old clips | hero_base, old clips | hero_base, `?gait` |
|---|---|---|---|
| Walking | 2.9 | 18.5 | 3.6 |
| Running | 2.8 | 3.3 (4.5 under) | 2.8 |
| Walk, run, walk | 2.9 | 9.8 | 4.8 |
| Walking in a circle | 8.7 | 28.1 | 5.2 |
| Running in a circle | 7.4 | 10.0 | 4.3 |

Turning on the spot and punching slide 16–50 cm on every body: an old fault of those moves, not of the body.

**A bug this found:** `refitSkeleton` moved the joints after the mixer had kept their old places to give back
wherever no playing clip sets them. A stand with no positions in it then had the old legs, 20 cm short, and the
new body stood 20 cm in the air. It now lets go of the mixer's kept places before moving anything. Earlier
hero_base numbers measured before that (walking 16.8) were taken partly with floating feet.

Mixamo was not tried then: the account had been signed out. It has been since: see the next section.

### A walk and run made in Mixamo on the new body (17 December 2026)

`raw/hero_base_rigged_for_mixamo.fbx` was uploaded to Mixamo and a walk and a run downloaded (FBX, 30 fps). They come
back on hero_base's own skeleton: every bone's rest turn matches the hero's file to 0.04 degrees, so they play on it
as they are. `tools/blender/body_clips.py -- --name hero_base walk=<Walking.fbx> run=<Running.fbx>` writes them,
skeleton and actions only and with no finger curves (the game poses the fingers), to
`public/assets/hero/clips/hero_base.glb`. With `?body=hero_base` the game loads that file (`loadBodyClips` in
`src/game/hero/gaitClips.ts`) and uses it in place of the baked walk and run (`?gait` still takes the recordings). One stride
is cut from each, as from a recording: the walk is two strides long (2.8 s) and walks forward 2.3 m; the run is in place
(0.7 s). An in-place clip has no travel to give its speed, so it is the speed at which its planted foot goes back under
the hips: 3.48 m/s for the run; the walk's travel gives 0.88 m/s.

- **Arms and lean.** For a plain walk and run with the baked moves off (`?oldmoves`), the animator throws the clip's arms
  away for its own swing and straightens the back (`locomotionFor`): written for the old clips, recorded with sword and
  shield up. The body's own clips (`BODY_GAIT.own`) are played as made.
- **A race at load.** The game runs on while the clips load. The way he moves was chosen once, before they came, and kept
  until the stance changed: with the axe on the belt it stayed wrong, and taking the axe in hand put it right. The
  stance's key now includes whether the clips have come. `npm run play` steps time by hand and never shows this: look at it
  in the browser.
- **Still differs from Mixamo:** the relaxed stance runs at 4.2 m/s (4.6 in a fight) and this run stands still at 3.48,
  so at full speed the strides are lengthened (STRIDE_SHARE) and quickened to keep up.
- Not yet measured with `check=moves` on this body.

Other walks tried with the 16_35 run (usual slide, cm: walking / walk-run-walk / walking in a circle / running in a circle):
16_16 3.1 / 4.2 / 5.9 / 2.5; 07_01 6 / 3 / 1.4 / 4.4; 08_01 3.9 / 12.7 / 8.2 / 2.5; 16_21 4.9 / 6 / 4.1 / 5.7;
02_01 10 / 6 / 3.3 / 3.3; 16_31 14.8 / 13.4 / 11.1 / 4. None is better everywhere than 16_15, which stays. Taking the
planted foot's creep in the recording off the speed made 16_15 worse (walking 8.9) and helped no other clearly: the
game's foot placing (STEP_WIDTH, stride lengthening in heroAnimator.ts) changes the planted foot after the clip, so
the speed wants measuring in the game, not in the recording. A tool that would end this guessing: play each loop
at a row of speeds in `?moves` and keep the one where the planted sole stands still.

### The run's speed, found by the movement check (18 December 2026)

A clip made in place has no travel to say how fast the ground goes by under it, so its speed is read from its planted
foot creeping back, and the game's own foot placing then moves that foot. `?gaitspeed=run:4.3` (and `walk:`) sets it, and
`play` passes it on to `check=moves`, so a row of speeds can be tried. hero_base's Mixamo run slides least at 4.3 m/s:
running 2.2 cm, walk-run-walk 2.9, about turn 2.3 (limit 4), where the 3.94 read from the clip gave 6.4, 4.4 and 6.2. It is
kept in `SPEED_FOUND` in `src/game/hero/gaitClips.ts`, with the row tried. Its walk is best at the 0.88 read from the clip.
Also found: the clip was cut a frame short (the stride search on a clip that already loops) and resampled from before
its first key; the hands skipped where the loop joined, 6.7 cm in a frame. Mixamo's loops are now cut at their own length.

### The streaks on the new body's legs (17 December 2026)

Two different things, told apart by hiding the ink outline (`_outline` meshes) in the lab:

- **The line down the shin** was the game's ink outline showing through a crease in the generated mesh. It went
  with the knee bar (below), since the paint no longer changes there.
- **The bar across the side of each knee** was in the texture. From the side the arm hangs over the body, so the side
  drawings are kept off a strip where the arm hangs. That strip was placed by the old hero's arm
  (`rig_for_mixamo.SIDE`) and ended at 38 cm, under hero_base's knee. Above it the paint came from the front and back,
  below it from the sides: a hard line. With `--fit-skeleton` the strip now follows the drawing's own arm
  (BODY_JOINTS: it ends at 57 cm, above the knee), and the side drawings come back over 8 cm under it (ARM_FADE).
  The wrist fade for `--bare-wrists` also uses the drawing's own arm now.
- Also added, and found **not** to be the cause: the ink drawn inside a side drawing's outline (the near leg's back
  edge, the arm, the hand) is painted over before projecting (`drop_inner_ink`). It is kept as it removes about
  6,700 pixels of ink that would otherwise land wherever a side drawing paints.

Still there: reddish marks on the side of the upper arms, and a dark patch on the side of the face.
The old body is kept in `evolution-3d/backup/`.

### The run limped (17 December 2026)

The first `?gait` run (16_35, a jog) never closed into a loop: its best stride ended 5.1 (sum of joint angles,
radians) from where it began, against 1.2 to 2 for other recordings. Closing it by force kept the left foot within
19 cm of the ground while the right rose 36 (the actor lifted both about 35 cm): a limp. The run is now 09_01, which
closes at 1.2 and lifts the feet 46 and 39 cm. `gaitClips.ts` now warns in the console when a stride does not close
(gap over 3). Moves on hero_base with 09_01, usual slide cm: running 2.8 (worst 11.3, was 20.5), running in a circle
1.5, running about turn 5.8, walk-run-walk 7.1 (was 4.8: the two loops' rhythms now differ more).

Recorded runs, as loops on hero_base: 09_01 2.86 m/s, gap 1.18; 09_05 2.80, 1.42; 09_02 2.82, 3.00; 16_55 2.66, 2.01
(feet lift only 20 cm in the loop); 35_17 2.48, 0.93; 35_22 2.78, 1.67; 02_03 2.21, 1.41; 16_36 2.21, 1.38. In
every one the hands swing from about level with the hip joint to 30–50 cm ahead of it: the forward carried arms
are how people run, not a fault of the conversion (`?noclear` changes nothing).

Every recording here runs at 2.2 to 2.9 m/s; the game's run is 4.6, so the clip is played about 1.6 times as fast
(the stride drawn out 1.3 times, the steps 1.2 times quicker). A faster recorded run, or a slower game run, would
need less stretching.

### On main, with the pose lab's baked moves (17 December 2026)

Main's walk, run, rest and uses are baked in the pose lab on the old body. On hero_base their hips' travel is
scaled as the file's clips are (`fitClip` in bodySkeleton.ts), but the legs are longer than the moves were made
for. Movement check, usual slide cm (limit 4):

| Move | hero_clean, baked | hero_base, baked | hero_base, `?gait` |
|---|---|---|---|
| Walking | 3.0 | 20.2 | 5.5 |
| Running | 7.6 | 23.0 | 5.3 |
| Walk, run, walk | 8.6 | 21.2 | 5.2 |
| Walking in a circle | 4.5 | 9.6 | 5.8 |
| Running in a circle | 7.0 | 30.0 | 1.5 |

The baked uses (log, slime, berries, axe, sitting) were posed for the old arms and legs too: on hero_base they
want baking again in the pose lab, on a body model of the new proportions.

### The pose lab on the new body (17 December 2026)

`?pose&body=hero_base` and `?stage&body=hero_base` load set_hero_base.glb, whose armature is already fitted (it
matches the game's refitted skeleton to the millimetre). `npm run play -- "?pose&body=hero_base"
run=scripts/runs/bake-moves.js` bakes every move on it into `public/assets/hero/moves/hero_base/`; the game loads a
body's own moves first (bakedMoves.ts `ownBody`), plays them unscaled, and takes their speed as measured on these
legs (`GAIT_SPEED`, not stretched by `skeletonFit.legs`, which would count the longer legs twice).

Baked, frames that break a rule / most stress, old body → new: walk 10/24 86% → 2/20 80%; run 15/17 220% → 0/19
32%; idle, stretch, axe, slime, log unbroken or nearly; eat a low berry 0 → 9 (limb 3.3 cm in the skin), eat a high
berry 0 → 9 (stress), sit and stand up 9 → 14 and 22 (6 cm in the skin), feed the rabbit 0 → 12. Those keys were
placed for the old arms and legs and want placing again on the new body.

In the game on hero_base with its own moves (usual slide cm): walking 8.6, running 3.5, walk-run-walk 4.4, circles
7.2 and 6.7; feet up to 3–4 cm under the ground. `npm run check:uses`: log 19/19 and slime 24/24 taken.
The walk's slide in play is not in the bake (the skeletons match): it comes from what the game does to the stride.

### The new body's walk scuffed its toes (17 December 2026)

Traced sole by sole in the game (each sole point while it is down, how far from where it landed): the heel held to
1 cm, but the ball of the foot stayed within 1.2 cm of the ground for 28 frames and dragged 30 to 40 cm forward at
each push-off. The walk in moveBook.ts is written in metres and seconds for legs of 0.577 m (1.5 m/s, 0.68 s a
stride, the ankle lifted 5 cm in the swing); on hero_base's 0.75 m that is a quick shuffle the longer foot cannot clear.
`gaitForBody` now makes it for the rig's legs by the Froude rule (lengths by the leg ratio, times and speed by its
square root): 1.71 m/s, 0.775 s. The old body's walk comes out unchanged. The ball now moves 6 cm at most while
down; walking 8.6 → 6.7 usual slide, walk-run-walk 3.9.

Not the cause, measured: the game's walking pace (×0.8 to ×1.37: 6.3 to 16.6 cm with no trend), the step narrowing
and the stride stretching in heroAnimator.ts (off: 7.7 and 12). The run is left as written: scaled to the legs it
reached 113% stress and past a joint's range; as written on hero_base it keeps every rule (32%).
Still open: walking 6–7 cm and walking in a circle about 11; feet 3.5–4 cm under the ground in a stride (2.5 allowed).
