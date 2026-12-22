# His walk and run beside real people's

> **18 December 2026:** the walk made from real people (`gait-from-real.js`), the fit to the owner's drawings (`drawing-points.js`, `fit-to-drawing.js`, `gait-sheet.js`, `__STAGE__.sheet`) and the drawings themselves were for the first hero (hero_clean) and were removed with him. `npm run check:gait` stays. The hero now walks and runs with Mixamo's clips made on his body.

Built 16 December 2026, because the owner found the walk and run unnatural while every number the project had for
them passed: those numbers were set by us, and nothing set them beside a real person.

```bash
npm run check:gait
```

Real walks and runs from the CMU motion capture set (`evolution-3d/cmu`) are converted onto his own skeleton
(`clipRetarget.ts`), his baked strides are posed on the same skeleton, and both are measured the same way over one step
cycle, from his left foot's furthest reach ahead to the next (`src/game/hero/gaitReference.ts`). Angles are the same
whatever the size; heights are in shares of the leg's length, so a taller walker is not taken for a bouncier one.

| It gives | Where |
|---|---|
| Every measure, worst first: how far his curve is from their mean, in their standard deviations (over 2 is marked `!!`: further from them than nearly any of them is from the rest), and the range and mean of each | printed |
| His step's length in time beside theirs, and theirs made his size (a step scales with the square root of the leg, at the same Froude number; their legs taken as 0.9 m) | printed |
| A chart for each measure: their mean (black), one standard deviation (grey), his (orange) | `scratch/gait/walk.svg`, `run.svg` |

`&walk=02_01,07_01` or `&run=16_35` choose the recordings. By default: 18 walks (34 steps) and 18 runs (8 steps: the
runs are short recordings, and most hold less than one whole step).

The measures: thigh forward of upright, knee bend, foot toe-up, foot off the ground, hips up and down, hips side to
side, pelvis tilt, pelvis turn, shoulders against the pelvis, trunk lean, upper arm forward, elbow bend.

## What its first run found (16 December 2026)

The walk (step 0.67 s; theirs at his size 0.90 s):

- **Hips bob 3 times theirs** (10.5% of the leg against 3.1%), in sharp spikes: the stride caps the hips where a leg
  can just reach (`Stride.hips`, a `Math.min`), and each cap is a corner.
- **The knee dips and jumps early in the step** and bends too little in the swing (peak about 45°, theirs 60°).
- **No pelvis tilt** (1° against 11°).
- **Corners in the thigh, knee and foot curves**: pieces joined, not one movement.
- **Hurried**: 30% more steps a minute than a person of his size walks at the same Froude number. The game walks him
  at 1.6 m/s, which for his legs (0.66 m) is a brisk man's 1.9 m/s.
- Arms swing about twice as far as theirs.

The run: thighs and knees swing far more than theirs (thigh range 82° against 68°), the arms swing forward and back
where runners hold them back and bent (mean -26°), shoulders and pelvis turn twice as much, little lean (7° against
19°), the foot down 18% of the step against 35%.

## The walk made from real people (16 December 2026)

The owner chose to build the walk from real people's average rather than tune the stride generator, and to slow the
game's walk from 1.6 to 1.25 m/s (1.1 carrying). `npm run play -- "?pose" run=scripts/runs/gait-from-real.js`:

1. The 34 steps above are posed on his skeleton, each turned to face the way he does, and every bone's turn averaged
   (`averageGait`), 60 frames to the step.
2. **The twist along the thigh, shin and foot is taken out**, measured from his rest pose. Converted from other bodies
   the average turned his feet 25° out from his knees (57° running), past what a knee does; the lab refused it at up
   to 367%. (Taken from no turn at all instead of his rest pose, it turned his feet 160°: his thigh at rest is itself
   turned half round.)
3. **Set on the ground**: the hips put so that the lowest of his ankles and toe joints is where it is when he stands.
4. **The planted foot kept still**: averaged, it crept within each step (5.5 cm a step in `check=moves`); the hips
   are moved along a little so that the foot he stands on goes back at an even speed. 3.8 cm now, the old walk 4.0.
5. **His size in time, at the game's pace**: a stride of 0.79 s, 151 steps a minute, at 1.25 m/s; their own pace at
   his size would be 0.90 s and 1.10 m/s, and the game stretching that slid the feet more.
6. **Baked through the lab's rules** (`__POSE__.bakeFrom`, which judges a move given as the bones' turns). What the
   recordings do not move (fingers, toes) is kept from his old stride. The arms 3° out from his sides.

Against real people now: every measure within about one standard deviation of theirs (the hips' bob 3.1% of the leg,
theirs 3.1; the pelvis tilting 10°, theirs 11; the knee 55° of range, theirs 57), where before five were past two.

What the rules still say of it: the ankle at 78 to 85% as each heel comes down, over the walk's 70% cap (the lab
judges a body standing still, and a heel strike is a moment of motion); a forearm 0.1 to 0.3 cm into the waist as the
hand passes the hip, not mended by turning the arms out even 10°. `check=verify`: 12 of 29 scenarios with something,
against 13 before; new are a hand jumping 8.8 cm as he starts to run and 7.1 cm at the end of the log lift, both where
the new walk meets the old run or the carry.

The run is not made so yet: its reference is 8 steps, and in them his feet stay turned out 37° even with the twist
taken out. More and longer run recordings first.

## Jumps, and a back held still (17 December 2026)

The owner: from the front and back the walk looks good but jumps some frames; from the side his back is straight the
whole time, walking and running. A new count and a new view:

| Check | Run | It answers |
|---|---|---|
| Jumps in a move | `node scripts/motion/jumps.mjs [move.json]` (default walk and run) | Frames where a bone turns much more, or less, than the frames either side, and the hips' largest move in a frame. A knee stopping as it turns back, and a foot slapping down, are real and show here too |
| From the side | `__STAGE__.film('side')` in `?stage` | Walking then running, from exactly his side and level with him |

What they found, and what was done:

- **His upper back was held still.** The bones the recordings do not move are kept from his old stride, and the
  table that says which they are (`CMU_TO_HERO`) was read the wrong way round: its keys are his bones, its values
  the recordings'. `Spine2` was taken for one they do not move, and held in one pose all through the step.
- **The thigh turned 15° in one frame (5 usually), the hips moved 5.9 cm (1.2 usually)**, where one foot takes over
  from the other: keeping the planted foot still and setting him on the ground both change feet at once. The finished
  step is now smoothed round its loop (`smoothLoop`, a bell over ±3 of 60 frames): hips 3.5 cm at most.
- **The old run's knee turned 37° in one frame.** The run is still the generated one (its reference is thin); it is
  now smoothed the same way and leaned 12° forward over the three bones of his back
  (`npm run play -- "?pose&move=run&lean=12" run=scripts/runs/smooth-stride.js`): trunk 14° (theirs 19), jumps from 23
  to 6, the hips 1.7 cm at most.
- **`bakeFrom` judged knees and elbows against the way left by the last solve.** The lab writes down which way a knee
  and an elbow point while solving a pose; a move given as the bones' turns is not solved, and the old run, good when
  baked, read a foot 35° out from its knee. They are now read from where the joint is (`PoseRig.wayFromBones`). Tried
  first and wrong: turning the bind pose's way with the thigh (it read 174° out).
- **Read rightly, the walk's elbows were rolled 50 to 60°** from where his point, at up to 216% stress. Taking the
  twist out of the upper arm, as for the legs, made it worse (63°). Each upper arm is now turned about the line from
  shoulder to wrist until its elbow is within 15° of his own way (`PoseRig.elbowsHome`): the swing is kept, the roll
  mended.

Now: the walk within about one standard deviation of real people on every measure, its feet sliding 4.0 cm a step (as
the old walk); the rules still read the ankle at 72 to 84% as each heel lands (over the walk's 70%) and grazes of 0.2
to 0.4 cm (a forearm on the waist, a thumb on the thigh). The run: 2 frames of 19 with an ankle at 81 to 82% (its cap
80%); its feet slide 3.3 cm a step (2.7 before smoothing).

## Beside the drawings (17 December 2026)

The owner gave drawings of how he should walk and run: six moments of a stride from the side, the front and the back
(`public/assets/reference/hero_clean/gait/walk_sheet.jpg`, `run_sheet.jpg`).

```bash
npm run play -- "?stage" run=scripts/runs/gait-sheet.js
```

draws `scratch/gait/sheet_walk.png` and `sheet_run.png`: the drawing above, and below it him laid out the same way
(`__STAGE__.sheet(name, start)`): six even moments of one stride from where his left foot reaches furthest ahead,
square on, without perspective, on white, at the drawing's size. `&start=0.25` moves his first moment on.

What it showed, and the carriage changed toward the drawing at baking (`PoseRig.restyle`, about his own left-right
and forward lines, so no bone's axes are guessed; the rules judge the result like any frame):

| | Seen | Done |
|---|---|---|
| Walk | His arms hardly left his sides; the drawing's swing well forward and behind | Swing ×1.7, then 18° forward (enlarged about hanging straight down it had gone 22° back on average), 4° out from his sides (the forearms grazed his waist): upper arm range 48° (people 27, the drawing more) |
| Walk | The drawing leans a little, head ahead | Back 5° forward, neck 5° back: trunk 7° (people 4) |
| Run | Leaning the back last round tipped his head down: he looked at the ground | Neck turned back the 12° of the lean |
| Run | His fists met before his chest, hugging; the drawing pumps them at his sides, the back elbow behind him | Arms 12° out, swing ×1.2 and 10° further back (×1.35 and 15° took the shoulder to 97%, over the 80% cap) |

The rules: the walk breaks only on the heel strike (ankle 72 to 86%, its cap 70%); the run on one frame of 19 (ankle at
80%). `check=verify`: 10 of 29 scenarios with something, from 12; the hand's jump at the end of the log lift is gone,
and as he starts to run it is 6.1 cm (8.8 before).

Not done: **the run's legs**. The drawing's back leg reaches far behind and the front knee comes high; his stay under
him in short steps. The rules hold his hip to 20° behind upright, a guessed number (docs/pose-lab.md); the drawing's
back leg is about 35° behind. A run made from more and longer real recordings would settle it.

## Fitted to the drawings (17 December 2026)

The owner: the head stays at one height all through the walk, which is unnatural, and the run's legs do not open as
drawn; put points on the drawings and match them.

```bash
npm run play -- "?stage" run=scripts/runs/drawing-points.js
```

finds the body's points on every figure of the drawings with **MediaPipe's pose landmarker** (`@mediapipe/tasks-vision`,
Apache 2.0, a dev dependency; the model `pose_landmarker_heavy.task`, 30 MB, in `evolution-3d/models/` from
storage.googleapis.com/mediapipe-models). It writes `public/assets/reference/hero_clean/gait/<move>_points.json` and
draws them over the drawing in `scratch/gait/points_<move>.png`. On these drawings it found every figure, the side row
cleanly: look at the picture before trusting a new drawing.

```bash
npm run play -- "?pose" run=scripts/runs/fit-to-drawing.js
```

measures the side row at its six moments as he is measured (`PoseRig.sagittal`: each thigh and upper arm's swing,
each knee and elbow's fold, the back's lean, the head over the lowest foot), bends him toward it all through the stride
(`PoseRig.bendBy`, `bakeFrom`'s `fit`), keeps a walk's lowest foot on the ground (that is what makes the head rise and
fall), and bakes it through the rules. It starts from `public/assets/hero/moves/sources/` (the moves before the fit).

The drawings exaggerate, so a share of each difference is taken (`SHARE` in the script), the most the rules allow or
near it, and a knee is only ever folded further, never straightened (the walk's drawing folds the swinging knee 40°
where he folds it 76°; straightened, his foot met the ground).

| | Drawing (at his size) | Before | Now |
|---|---|---|---|
| Walk, the head's rise and fall | 12 cm | 1.4 cm | 4.3 cm (a person's is 4 or 5) |
| Run, the head's rise and fall | 9.7 cm | 10.3 cm | 11.2 cm |
| Walk, thigh's swing | 38° ahead to 30° behind | 39° to 13° behind | a third of the way there |

Shares: walk thigh 0.3, arm 0.8, elbow 0.5, lean 0.5; run arm 0.6, elbow 0.4, **thigh 0**: any opening of the run's
stride put the landing ankle over the run's 80% cap (86% at 0.15, 91% at 0.3). The lab judges a frame as a body held
still, and a running landing is not; whether to let the run's cap give at landing is the owner's to decide.

What it cost: the walk's feet slide **6.7 cm a step** in `check=moves` (4.0 before the fit): the thigh bent further moves
the planted foot. Tried to mend it, and each worse: the hips moved along within each step (by the ankle, 5.9 cm in the
bake; by the ankle or toe on the ground, 8.1), and the stride retimed to the foot's speed (194 steps a minute, 11.8).
**Foot locking** is the way: the planted foot pinned where it lands and the leg bent to reach it (the lab has the leg's
solver). (Built since: "The feet's hold on the ground", below.)

Also kept: the run is no longer put on the ground (it has moments with both feet off it: put down, its hips bobbed 19%
of his leg and its feet slid 20 cm). `check=verify`: 10 of 29, as before.

## One to one (17 December 2026)

The owner: little changed, the head still level, the legs never go far ahead or behind; then "ignore the stress limits
for now and make it one to one with the references". What had kept it from being one to one, each found by measuring
him after the fit, which had not been done:

- **Only a share of each difference was taken**, and knees were only ever folded further, so the drawing's straight
  legs never came. Now all of it, knees both ways (`SHARE` in fit-to-drawing.js: 1 for everything).
- **The steps after the bend undid part of it** (the arms turned out, the elbows' roll mended, the feet put on the
  ground). The fit now measures him as he will be baked and puts right what is still off, four rounds over
  (`bakeFrom`): after it, every measure at every one of the six moments is the drawing's, to the degree.
- **The finder's left and right were swapped** on some side views: fitted by its names, both thighs went forward at once,
  a sitting hop. His left leg is now the one leading frames 1 to 3 (ahead in 1 and 2, on the ground in the passing frame
  3), his right 4 to 6.
- **The sheet found its first frame again on the fitted move**, which fell elsewhere: the fitted move now says where
  the drawing's first moment is in it (`phase0`), and the sheet shows the same six.
- **`elbowsHome` run on the fitted arms flipped an elbow's roll** as the arm straightened: an upper arm turned 70 to 90°
  in one frame and the hand jumped 25 cm. The moves the fit starts from have it already; the fit does not run it.
- **The run is put on the ground too**: fitted one to one without, it floated with both feet up where the drawing
  plants one. Its arms are turned 38° out from his sides: at the drawing's elbow its fists went 4.6 cm into his belly.
  Limbs inside the body are the one rule still kept.

In the game: the walk's head rises and falls 10 cm (drawing 12, before 4), the thighs 22° behind to 51° ahead; the
run's head 21 cm, thighs 63° behind to 76° ahead. The feet slide 3.0 cm a step walking (4.0 before the fit: the
standing leg now straight, as a person's) and 7.6 running (3.3). The stress rules are far past their caps (walk 395%,
run 455%), by the owner's choice. `check=verify`: 12 of 29 (10 before): the run's longer stride meets the axe on his
belt (5.2 cm), and the log lift's last hand jump is back (9.2 cm); the jump as he starts to run is gone.

## The feet's hold on the ground (22 December 2026)

What was seen: a foot snapped forward by a boot's length in one frame, at every start and turn and on ordinary walking
steps; after a stop he stood split for a third of a second and then both feet slid home; toes brushed the ground; turning
on the spot scraped. All of it was the hold on the planted foot (`placeFeet` in `heroAnimator.ts`), and the owner's walk
and run were never at fault: with the hold off the jumps were gone, and the feet slid instead (7.1 cm a step).

The cause: the hold was *a share of the way to a fixed place*. A foot took hold as soon as it was within 4 cm of standing
height, though still swinging, so the clip ran away from it; past 28 cm it was let go and, still low, took hold again on
the next frame at the clip's place, and the 20 to 26 cm still shown went in one frame.

Now (`holdFoot`) what is kept is *how far the foot is shown from where the clips have it*. Holding, letting go and
stepping all begin from the foot as it is seen, so none can move it at once.

- A foot takes hold when the clips carry it no faster than he goes: when it has landed.
- Let go, it returns to the clips at 14 a second (a twentieth of the way left after 0.2 s).
- Left behind (14 cm standing, 24 moving), turned 40° under him, or still out by 3 cm when he has come to rest, it takes
  a step of 0.16 s, one foot at a time.
- Its direction is held too, to 54° at most.
- The toes are kept 3.4 cm up as they swing past; the standing height is measured in the T-pose, for any body.
- Every set-off begins at the same moment of the stride (`SET_OFF_STRIDE`), once for each set-off. The clock used to run
  on while he stood. (Alternating the foot, or choosing it by the stance, brought his ankles together after a strike.)
- Turning on the spot no longer mixes in some walk, which threw a foot 33 cm ahead: the held feet step round.
- Going sideways fast (the dash to a strike), a held foot may not be left on the other foot's side. Without this rule
  his ankles crossed by 2 cm in "at a slime, W tapped" in two runs of three.

Worst slide in `npm run play -- check=moves`, in cm (and the usual one):

| | before | now |
|---|---|---|
| walking | 25.3 (1.7) | 1.9 (1.3) |
| running | 30.2 (1.5) | 4.3 (0.9) |
| walk, run, walk | 25.3 (1.4) | 3.6 (1.2) |
| running, about turn | 33.2 (1.6) | 4.5 (0.7) |
| walking in a circle | 32.6 (3.5) | 3.7 (0.7) |
| running in a circle | 5.0 (2.8) | 3.5 (0.9) |
| turning on the spot | 32.1 (10.2) | 20.5 (0.5) |

`npm run play -- "?fair&blind" run=scripts/runs/gait-suite.js size=160x100` tries each start, stop and turn from six
moments of the stride. "Pop" is how far one frame's step stands out from its neighbours; "slide" is the toes along the
ground, the mean of a case:

| | pop, worst (cm) | slide (cm) |
|---|---|---|
| stand to walk | 24.1, now 1.8 | 22.7, now 5.8 |
| stand to run | 26.0, now 1.4 | 22.2, now 4.9 |
| walking | 20.9, now 1.8 | 12.3, now 3.9 |
| walk to run | 24.0, now 1.7 | 24.2, now 3.1 |
| stop from a walk | 14.7, now 2.1 | 24.0, now 5.9 |
| stop from a run | 15.7, now 2.1 | 31.5, now 5.2 |
| about turn, running | 22.3, now 1.4 | 38.2, now 3.9 |
| about turn, walking | 21.2, now 2.6 | 48.7, now 5.3 |
| back, from standing | 20.9, now 1.8 | 45.1, now 24.9 |

A strike begun from a walk or run kinks a foot as before (5.3 and 12.2 cm; 4.3 and 11.4), but coming out of it 7.6 and
7.7 where it was 17.5 and 17.6. A roll is unchanged at about 16 both ways: that is the roll's own join.
`strike-feet.js`: at a slime the left foot slides 21 to 32 cm where it slid 64.

`npm run play -- "?fair&blind" run=scripts/runs/ground-slopes.js size=160x100`: slopes of 0.14 to 0.16 up and down, and 30, 60
and 120 frames a second: pops 14 to 28 cm before, 1.2 to 4.7 now; at rest the feet are within 1.5 cm of their height on the
ground. And over the lip of the cave's mouth, some 20 cm, where the ground under a foot in the air is somewhere else from one
frame to the next: 10 to 17 cm, before and with the new hold; 1.1 to 2.6 since the ground each foot goes by moves at most 2.6 m/s
down and 4 up (`GROUND_FALLS`). For a few frames a foot is then up to 13 cm in the edge (16 before). The first version of that case
was measured inside the rock, where he stood against a wall: the script now says so if he never went over the edge.

**A strike played as made** (`strikeAsMade`: another character's, tried; `?plain`) fits no foot to the ground, and at first left the
holds as they were: when it was over a foot was dragged 10 to 48 cm back to where it had stood before. They are let go now
("strike as made > stop" in `gait-suite.js`, 0.0 cm), and a hold over 0.7 m is forgotten wherever it comes from.

What was tried and did not work: easing the animator's speed faster (30 a second for 12) so that the legs catch up with the
body, which gave pops of 11 cm at a run's start; forgetting the holds when a strike takes the feet, which crossed his ankles
(they are eased away under it instead).

What was left then, turning right about from standing still (20.5 cm), is mended below.

## Into a roll, into a strike, turning about, and a stagger (22 December 2026)

```bash
npm run play -- "?fair&blind" run=scripts/runs/feet-acts.js size=160x100
```

plays a roll and a strike from 16 moments of the walk and the run, five turns from standing, and a stagger from each side
(`&only=turn&pics=turn`, `&only=struck&pics=struck` with `size=300x300`: a sheet of stills of each).

| | before | now |
|---|---|---|
| Turning on the spot, `check=moves`, worst slide | 20.1 cm | 2.3 cm |
| Right about from standing: the most a toe slides in one go; both feet in all | 15.5; 22.1 | 8.7; 10.0 |
| A quarter turn right, the same | 7.8; 14.9 | 4.9; 9.4 |
| Run into a roll: a foot's kink, mean and worst of 16 | 14.1, 24.4 | 11.4, 15.8 |
| Walk into a roll | 13.4, 20.1 | 11.4, 16.2 |
| Run into a strike | 10.3, 14.3 | 6.9, 10.8 |
| Walk into a strike | 3.6, 6.7 | 3.4, 7.5 |
| Coming out of a roll to a run, worst of 8 (`gait-suite.js`) | 15.3 | 11.2 |
| A stagger: each foot slides (four sides) | 91 to 115 cm | 1 to 8 |
| The same: a foot's worst kink | 17 to 19 | 3 to 4 |

How quickly he faces the new way is unchanged (0.33 s right about, 0.18 a quarter), and so is when a roll, a strike and
every kept press begin.

- **Turning, a foot goes round on its ball.** One foot is lifted round, as before, and the other could only be turned
  54° under him: past that it was turned about its ankle, and the toes swept over the ground. Now the ball stays where it
  is and the heel goes round it, 3 cm up, until the first foot is down and this one steps in its turn.
- **A step in progress is not a lost hold.** The place a foot stood before its step was still being asked whether it was too
  far off (0.7 m), and a foot half way through a step went the rest of it, 24 cm, in one frame. It was seen in 1 of 6
  about turns at a walk, once the ball of the foot moved that place.
- **A join carries the speed a part has, also away from where it is going** (`inertialBlend.ts`). It used to be
  stopped dead: a foot in full swing as a roll began lost 24 cm of a frame's step at once. It goes on, slows and comes
  back, 17° at the most. The legs are given 0.13 s into a roll, where the body has 0.1.
- **A roll gathers its speed over 0.06 s** from the speed he had, and goes as far as it did (`rollSpeed`, game.ts): from a
  walk every part of him jumped 9 cm in its first frame. About 7 of the foot's 11 cm into a roll from a walk is still that.
- **Struck on the move, a foot stayed in the air.** The feet are held where they are through a strike at nothing, and from a
  run that was 10 to 20 cm off the ground, for the whole of the strike. A foot in the air is now set down in 0.13 s, flat,
  one ahead and one behind where he is stopping (`hero/strikePlant.ts`). No number had shown it: it was found by listing the
  height of each ankle. After the strike his own hold takes the feet and steps them home, in place of a slide.
- **Struck, his feet hold the ground.** The hold was off in a stagger: the recording throws one foot back 36 cm in two
  frames, on the ground. It is a step now, as is the way home.
- **A held foot is put back after the join** (`footPins`): what is left of a join is laid over the turns of the
  bones, and moved a foot that stood still by up to 15 cm.

Tried, and wrong: bending the leg back onto its place from the joined pose. The joined leg passes through straight, the
knee went backward and came round 17 cm in one frame as he struck from standing (`strike-exit.js` showed it, `joins.js` too);
mirroring the bend sent the knee sideways. The leg is now taken as it was before the join, swung to its place (`Limb.place`).
Pinning a foot that is still on its way down gave a kink of 17 cm into a strike from a run (10 without).

Swinging the leg to its place once, it missed by up to 2 cm, his hips being scaled, and the feet crept through a punch
(`check=moves` 5.2 cm, `strike-feet.js` 9 and 13): it is done up to three times, and they slide 3.9 there and 5.2 and 1.8.

Alike at 30, 60 and 120 frames a second, but for one turn of four that is no better than it was: back and left at 30
(14.9 cm in one go, 16.6 before) and a quarter right at 120 (13.9, 11.6 before).

What is left:

- A foot still kinks 11 cm into a roll, 16 at the worst; about 10 is the recording's own. In the roll's first tenth of a
  second his lowest skin is 7.4 cm in the ground for a frame or two (3 there before, and 6 later on, as before).
- Leaving a strike begun on the run, at the one moment `joins.js` plays, a knee kinks 11 cm where it was 4. Over the
  eight moments of `gait-suite.js` the same way out is better than it was (worst 7.3, was 7.7).
- An axe strike aimed at 0.9 m: the left foot steps forward, and in some runs passes 3 cm over the ground at its fastest and
  not 5. `strike-feet.js` counts what is under 4.5, and then reads 31 cm of sliding for 19.6: it is the same step.
- A blow that throws him down still slides his feet some 50 cm.

## What it does not do yet

- The run's reference is thin (8 steps). More run recordings would help (subject 9 has eleven short ones).
- It measures the bake, not the game playing it: `scripts/runs/gait-fidelity.js` measures the game.
- No film of a real walk beside his yet: the charts are the comparison (the stage films his: `__STAGE__.film('walk')`).
