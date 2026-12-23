# Genshin Impact as a style reference (20 December 2026)

The owner wants the hero's moves to feel as good as Genshin Impact's. This is what was measured of the Traveler's
walk, run and sprint, how, and what it says about the hero's. **Nothing of theirs is in the game or in git**: their
model and clips are theirs (all rights reserved by COGNOSPHERE). They are watched and measured, and the numbers are
kept as targets. The pictures taken are in `scratch/genshin/` (ignored by git).

## Where their moves can be seen

https://skowt.cc has a viewer of the game's own models, 128 characters, each playable one with:

- **Move**: walk, run, sprint, jump, climb, glide, swim.
- **Idle**: a still, an idle loop (1.83 s), two fidgets (5 to 13 s, different for each character), menu poses.
- **Combat**: the normal attack chain, charged, plunge, skill, ultimate.
- **Extras**: thinking, sit, lyre, photo poses.

Walk, run and the rest of **Move** are shared by build: the Traveler (Aether) and Bennett have the same lengths for
every one; Diluc (a grown man) has his own (walk 1.33 s, run 0.77, sprint 0.53). Fidgets and attacks are each
character's own. There are no starts, stops, turns, dodges, blows taken or picking up, and no joins between moves:
those are only in the game itself.

## How it was measured

1. The viewer's **Cameras** has a true side view (also front and top). Its time input steps in sixtieths of a second;
   from the page's console, set `input[aria-label="Time"]` and send an `input` event.
2. Its **Pose** tab draws a white dot on every joint (head, neck, shoulders, chest, elbows, wrists, spine, the two
   hips as one long dot from the side, knees, ankles; none on the feet).
3. A picture of the stage every second frame, then `node scripts/motion/joint-dots.mjs <prefix>` finds the dots in
   each. Which dot is which joint is read by eye from the first picture and followed down the rows.
4. Scale: the model is 1.69 m and stands about 456 pixels in the pictures, so 270 pixels a metre (within about 3%;
   the camera has perspective).

What did not work: the viewer's canvases cannot be read from the page (the drawing buffer is not kept), and the page
does not give out its scene. Cutting the body out as a silhouette was too rough: the site's name is written across the
stage and the trousers are nearly as dark as the background. The dots are what made numbers possible.

## What was measured (the Traveler, 1.69 m, from the side)

| | Their walk | His walk | Their run | His run | Their sprint |
|---|---|---|---|---|---|
| One step (s) | 0.55 | about 0.50 | 0.33 | about 0.37 | 0.23 |
| Steps a minute | 109 | about 120 | 180 | about 160 | 257 |
| Speed (m/s), from the planted foot | about 1.05 | 1.25 | about 5.1 | 4.2 | about 7.2 |
| Step length (m) | 0.59 | 0.62 | 1.7 | 1.6 | 1.7 |
| Hips up and down (cm) | 4.8 | 3.9 | 14 | 7.3 | 5.5 |
| Trunk's lean forward (deg) | 3.5 | 3 | 27 | 7 | 40 |
| Knee's most bend in the swing (deg) | 58 | 72 to 75 | | 110 to 114 | |
| A hand's swing, front to back (cm) | 44 | 30 and 36 | | 23 and 32 | |
| Elbow's bend (deg) | 17 to 18, nearly still | 13 to 32 | | 48 to 123 | |
| Foot on the ground, of a step | | | about 40% | not measured | about 40% |

His columns are from `npm run play -- run=scripts/runs/gait-fidelity.js` (the game as it plays), except his steps a
minute, which are worked out from his clips' lengths (walk 2.83 s for four steps at 0.88 m/s, run 0.73 s for two at
4.3 m/s) and the game's speeds, not measured.

## What it says

- **Their walk is a real person's walk, slow and loose.** Hips, lean, step and knee are all within what people do.
  What is theirs: the arms swing a third further than his and stay almost straight, and the head and chest do not
  move forward or back at all (the head's dot stays within a pixel through the whole step).
- **Their run is where the style is, and where his is furthest from it.** They lean 27 degrees where he leans 7; the
  hips rise and fall 14 cm where his move 7; about three fifths of each step is in the air. A real runner at that
  speed leans 5 to 10 degrees and rises 6 to 10 cm. His run is a real person's; theirs is pushed well past one.
- **Their sprint is another body shape, not a faster run:** lean 40 degrees, the head 26 cm lower than in the walk,
  and the hips nearly level (5.5 cm).
- **His two sides differ** (thigh swing 55 and 61 degrees, hand swing 36 and 30 cm in the walk; 32 and 23 in the
  run). Theirs could not be compared from one side.
- **`gait-fidelity.js` reads his hips' side to side in the run as 597 cm**, which is wrong: it does not take out his
  travel sideways.

Much of how theirs looks is in none of these numbers: the scarf, braid and hair streaming behind in the run, the
hands (open in the walk, fists in the run), and how the game joins one move to the next.

## Not done

- (The fidgets were watched on 23 December 2026, for how they are built: [acts.md](acts.md). The site's terms forbid scripts
  that collect from it; look at it as a person does.)
- Jump, idle and the fidgets; the front and top views (hips' and shoulders' turn, side to side); Diluc's set.
- Every frame of a step: every second one was taken, so times are within a sixtieth or two.
- Their foot's time on the ground is from the ankle's height, there being no dot on the foot.

## Their walk on his body, as a test (20 December 2026)

The owner asked for the Traveler's moves on the hero one to one, to try. **A test only: the move's file is kept out of
git (`.git/info/exclude`) and must not ship.**

- The viewer's **Pose** tab has **File > Copy text**: the pose of the frame shown, as text. Each joint's turn is in
  the world and measured from the character standing still (the *Still* pose reads as no turn at all), with the hips'
  offset in metres. 49 joints: body, collarbones and every finger. Stepping the time and copying each frame gives a
  whole move exactly; the joint dots are no longer needed for this.
- The text comes out of the page only as what a script in the page returns (the pane refuses requests from the page
  to this machine, and drawing the numbers as pixels to photograph was refused by the app's own guard: do not try
  either again). So rows are kept short: every second frame, body joints only, whole numbers.
- `node scripts/motion/pose-rows-to-move.mjs scratch/genshin/poses/walk.txt "genshin walk" speed=0.96` puts each
  turn on the same bone of the hero as he stands in his idle, and writes
  `public/assets/hero/moves/hero_base/genshin_walk.json`.
- `npm run play -- "?stage&move=genshin walk&dur=1.1" run=scripts/runs/look-sheet.js size=360x480` makes its
  contact sheets (`scratch/shots/look_genshin_walk_side__sheet.jpg`, `_front_`).

First result: the walk comes across whole and reads as theirs (long loose arm swing, the body turned a little to one
side). Not yet done: the fingers and toes (they stay as he stands), his feet against the ground (his legs are not
their length, so they will slide or sink a little; not measured), the run and the sprint, and playing it in the game.

### The run, and both in play

- The run is brought across the same way (`scratch/genshin/poses/run.txt`, 20 frames, `speed=4.6`); its sheet shows
  their lean and reach on his body.
- **`?gait=genshin`** has the game play `genshin walk` and `genshin run` in place of his own walk and run
  (`game.ts`, after `loadBodyClips`), at the speeds the game already moves him at. With the files absent it warns in
  the console and his own stay. `__GAIT__` in the console shows the speeds in use (0.96 and 4.6 when it has taken).
- Not checked: `check=moves` with `?gait=genshin` gave the same usual slide as his own walk and run (3.5 and 2.2 cm),
  so the check may not be passing the switch on; his feet against the ground with these moves are still unmeasured.

### Why they looked different in play, and what was changed (20 December 2026)

The owner saw the moves distorted in the game beside the stage's sheets. Measured with the gait comparison
(`"?stage&moves=genshin walk,genshin run" run=scripts/runs/gait-baked.js` beside `"?gait=genshin"
run=scripts/runs/gait-fidelity.js`):

- **The game played the walk 30% faster and reached 12% further with each foot.** He walks at 1.25 m/s and the move
  was made at 0.96; the animator plays a stride faster and stretches it when he outpaces it (`faster`, `reachOut` in
  `heroAnimator.ts`). Thigh swing 44.8 degrees as made, 52.5 in the game; foot ahead 57.6 cm and 64.3. The run was
  played 9% slower for the same reason (4.2 against 4.6). **Now `?gait=` sets his walking and running speed to the
  moves' own**, and the walk reads the same in both to a tenth (44.9, 57.6), the run's legs too (92.7 and 92.7).
- **The two loops began at different places in the stride.** The game mixes walk and run at one phase, the left foot
  furthest ahead a quarter of the way in; theirs began where the viewer's clips begin. `pose-rows-to-move.mjs` now
  turns each loop round to start there (the foot's reach read from the thigh's and shin's turns).
- **The first reading of the run was the measure's fault, not the game's:** `gait-fidelity.js` read which way he was
  going once, and his run curves, so everything measured along his heading came out about 0.6 of itself (lean 14 for
  23, foot ahead 55 for 93). It reads his heading each frame now. Its hips' side to side, and the pelvis' and
  shoulders' turn while he curves, are still wrong (76 and 96 degrees for 39 and 51): they need his body's facing,
  not his velocity's.

Still unlike theirs, and in the stage too: his elbows stay bent in the walk (35 to 54 degrees; theirs 17), because
each turn is laid on his own standing pose, whose arms are bent where theirs hang straight; fingers and toes.

### The animator's layers over the move, bone by bone (20 December 2026)

The owner still saw something interfering. `npm run play -- "?gait=genshin" run=scripts/runs/gait-layers.js` sets each
frame of play beside the nearest moment of the move as made and gives each bone's turn away from it:

| Bone | Walk, usual (most), degrees | Run | What does it |
|---|---|---|---|
| Right upper arm, right hand | 8.3 (12.2), 8.6 (13.1) | 10.3 (15), 9.1 (13.9) | the way of carrying, keeping the arms clear of the body |
| Left upper arm, left hand | 5.1 (8.8), 6.5 (10.5) | 6.4 (8.5), 6.3 (8) | keeping clear |
| Head, neck | 4.5, 2.5 | 4.7, 2.5 | the head's look |
| Thighs, feet | 2.4 to 2.7 (to 8.5) | 3.7 to 5.5 (to 14.5) | the step narrowed toward his line and lengthened |
| Fingers | 4.3 | 4.3 | the shaping of the hands |

With `?gait=` the animator now lays nothing over the clips while he only stands, walks or runs with no hand reaching
(`gaitAsMade` in `heroAnimator.ts`, the same path a baked move takes): every bone reads 0.1 to 0.7 degrees usual,
fingers 0.1. The "most" that is left (3 to 9 degrees, a frame at a time) is the measure's own: the move is kept at 30
frames a second and set beside play at 60. Uneven ground still moves the feet. Not looked at: the join from standing
into the walk, and from walk to run.

### Their zero pose is not standing at ease: the arms (20 December 2026)

The owner saw the arms of the walk and run unlike the Traveler's. **The turns in the pose text are measured from the
viewer's *Still*, which is the model's zero pose: arms 37 degrees out from the body and straight, legs straight and
close.** They had been laid on the hero's idle, whose arms hang 15 degrees out with the elbows bent 27 and whose
knees are bent 20, so his arms stayed in and bent, and his knees kept their bend, all through their moves. (An
earlier note above says the turns are "from the character standing still": true, but that standing is this pose.)

- Their zero pose was read from the joint dots, front and side, in the same picture scale (485 pixels a metre):
  shoulder to elbow to wrist in one straight line, 37 degrees from straight down, in the plane of the chest.
- His idle was read on the stage (which way each bone points, from joint to joint).
- `pose-rows-to-move.mjs` now turns each of his limb bones, the short way, from where it points in his idle to
  where theirs points in their zero pose, before laying their turns on (`STAND`, `ZERO`; `zero=0` leaves it out), and
  stands his hips 1.4 cm higher for the straight legs.

| | Theirs | His, before | His, now |
|---|---|---|---|
| Walk, elbow's bend (deg) | 17 to 18 | 35 to 54 | 15 to 34 |
| Walk, knee's most bend (deg) | 58 | 72 | 54 |
| Walk, a hand's swing (cm) | 44 | 39 | 48 |
| Run, elbow's bend (deg) | not measured | 57 to 131 | 34 to 119 |

Left as it was: the collarbones (his slope 14 degrees, theirs 32; turning them moves the skin of his shoulders),
the back, neck and head (within 2 to 7 degrees), and how the forearm and hand are turned about their own length,
which this cannot set and which may show as a wrist turned a little wrong. `STAND` is his idle on hero_base only.

### The arms again: the pose of no turn is not the viewer's Still (20 December 2026)

With the correction above his arms were too far from his body. **The section above is wrong about the arms:** the
37 degrees was read from the viewer's *Still*, and that is not the pose in which every turn is none.

- Their walk from the front, a real frame at 0.27 s: upper arm 22 degrees out (left) and 16 (right), forearm 16 and 17.
- Loading a pose text with every turn at none (`File > paste > Load pasted`) shows the upper arm 18 degrees out (23 on
  the other side) and the forearm 36 to 37: the elbows turned out. That is the pose the turns are measured from, and
  it agrees with the walk frame's own turns (upper arm 4 degrees up from it, forearm 19 down).
- Tests by loading poses: each joint's turn is in the world, not handed on from its parent (a thigh and shin both
  turned 45 degrees make a straight leg 45 degrees back; a thigh turned out 30 leaves the shin upright; with the
  collarbone or the chest set to none the upper arm points as before).
- `ZERO` now has the upper arm 18 degrees out and the forearm 36. His walk from the front, eight moments: upper arm
  18 to 23 degrees out (left), 12 to 16 (right); forearm 9 to 19. Theirs at the one moment measured: 22 and 16; 16 and 17.

Not measured: the pose of no turn from the side (the arms are taken to lie in the plane of the chest), and why the
two sides differ by 5 degrees. `scratch/arm-out.js` is the measure of his arms from the front (not kept in `scripts/`).

### "The layers are back": the speeds had not reached the animator (20 December 2026)

In the owner's own tab the animator still had his usual paces (`__GAME__.animator.set`: walk 1.25, run 4.2) though
`?gait=` had set the stances' to 0.96 and 4.6: the game hands them over only when his stance changes (`stanceKey`), and
the tried moves had loaded after that. So the walk was played 30% too fast again, which reads as something laid over
it. The check from a command did not show it: there the moves load before the first frame. `?gait=` now asks for the
hand-over again once each move has loaded; in the owner's tab the animator reads 0.96 and 4.6. **When play and the
checks disagree, read the live values in the owner's tab** (`__GAME__.animator.set`, `.plainGait`, `.holdClip`).
The layers also come back, as meant, whenever he is not simply standing, walking or running: struck, holding a tool,
reaching, crouching.

### Every layer off, at the owner's word (20 December 2026)

The owner still saw the moves interfered with and asked for the layer to be removed. With `?gait=` (and now `?plain`,
for his own walk and run) nothing at all is laid over a walk, run or stand: besides what was already off, **the feet
are no longer fitted to the ground** (on a slope they are where the move has them, so they will float or sink there)
and **the whole body no longer leans into a turn or a start** (`placeRoot`'s bank and pitch, which `gait-layers.js`
does not see: it reads the bones, and that lean is on the body's root). A tool held or a crouch no longer brings the
layers back; a hand reaching, a blow, a roll or a fall still does. What still shapes what is seen: the mixing of
stand, walk and run by his speed, the joins between moves (by inertia), and his hair.

### The same angle is not the same distance: `arms=8` (20 December 2026)

With the arms at their angles the owner still saw them a bit far from his body (a picture from play, from behind).
The angles matched; the bodies do not. His shoulders are 36 cm apart joint to joint and theirs about 23, on a body nine
tenths their size, so at their angle his wrist was about 31 cm from his middle where theirs, at his size, is 22.
`pose-rows-to-move.mjs ... arms=8` brings upper arm and forearm 8 degrees in: his wrists are then 24 to 27 cm from
his middle (left) and 22 to 25 (right), his upper arm 10 to 15 degrees out (left) and 3 to 8 (right). Both moves are
made with it now. A departure from one to one, chosen by eye and by the wrist's distance; the number is the owner's
to change. With the layers off nothing keeps his right arm clear of the axe on his belt.

### "His arms look long, or his legs too high": the two bodies' proportions (20 December 2026)

The owner, from a picture of him standing in play. Measured:

- **Standing is the same with and without `?gait=`** (`scratch/stand-shot.js` in `?lab`): shoulders 1.27 m, wrists
  0.79 to 0.80, hips 0.84. Nothing of theirs is in his standing.
- **The bodies differ.** Shoulder to wrist over the hip joint's height: his 0.50 m over 0.83, 0.61 (a person's is
  about 0.63); theirs 0.40 m over 0.91, 0.44. Beside the Traveler his arms are two fifths longer for his legs. The
  same turns of the joints put his hands lower on his thighs and swing them through a wider arc. This is the body
  (hero_base, a person's proportions by the owner's choice of 17 December), not the moves.
- **Through their walk on him** (`scratch/heights.js` on the stage): his hips ride 83 to 87 cm (standing 83 to 84) and
  his lowest foot joint is 1 to 5 cm up where standing it is 3: he floats and sinks about 2 cm. Not corrected.

### His build part of the way to theirs: `?build=` (20 December 2026)

The two bodies, measured (his on the stage, theirs from the joint dots, front view, at the site's 1.69 m):

| | His | Theirs | His, of height | Theirs |
|---|---|---|---|---|
| Height (m) | 1.64 | 1.69 | | |
| Hip joint above the ground | 0.81 | 0.92 | 50% | 54% |
| Leg, thigh and shin | 0.75 | 0.81 | 46% | 48% |
| Trunk, hip joint to shoulder | 0.46 | 0.36 | 28% | 21% |
| Arm, shoulder to wrist | 0.50 | 0.40 | 31% | 23% |
| Shoulders, joint to joint | 0.37 | 0.24 | 23% | 14% |
| Hips, joint to joint | 0.20 | 0.14 | 12% | 8% |

The owner asked to bring his a bit toward theirs. **`?build=0.5`** (0 to 1; `bodySkeleton.ts`, `applyBuild`) moves
the joints of his arms, trunk and collarbones that share of the way, after the skin is bound, so the skin goes with
them: at 0.5 his shoulders stand 5 cm lower (1.22 m), his head 6 cm lower, his wrists 2 cm higher; at 1, 10, 12 and 8.
The legs and the hips' height are kept, so every clip and baked move still stands him on the ground: his legs become a
larger share of him only because the rest is shorter (he is 1.58 m at 0.5).

What was learned making it: the game puts the skeleton back in its bound pose whenever gear is placed or a limb is
measured (`inBindPose` in `equipment.ts` and `heroAnimator.ts`), and clips that carry every joint's place (`idle`,
`jump`) put the joints back too; the build is applied again after the first and those tracks are left out for the
second. **It is a trial, not a body:** the skin slides together at the elbows, shoulders and waist rather than being
redrawn (not looked at close up); the arms' length used for reaching is still the built one, so hands will miss
things; the move stage does not show it (its hero is loaded another way). A body to keep needs new drawings and a build.

### What was really interfering: a replaced clip left in the mixer (20 December 2026)

The owner kept seeing the moves interfered with after every layer was off. Measured in his own tab, live (the
bones against the move while a script held W): every bone 15 to 43 degrees off, and the hips at 0.726 m where the
clip playing had them at 0.834. The mixer's own sum for the hips showed why: 0.834 and 0.618 in equal parts.

**`HeroAnimator.addClip` put a clip of a name already there over the old one in its own table and left the old one's
actions in the mixer**, at whatever weight they had at that moment, never touched again. In his tab the old `roll`
(the first hero's, from hero_master.glb) had been replaced by its baked move while at full weight, so its first frame,
a crouch, was mixed half and half into every pose from then on. The baked moves load after play has begun in a
browser; from a command they arrive before the first frame, when every weight is nought, which is why no check showed
it. `addClip` now stops and uncaches the old actions.

- This is not of `?gait=`: any clip replaced while it weighs anything does it (the baked `stand` replacing the made
  one while he stands; a baked strike arriving in mid swing). It may be part of why his moves have looked wrong in
  play and right in every check.
- `gait-layers.js` now ends with `clips left in the mixer` and those with weight: it must say none.
- **How it was found, to do again:** read the owner's tab, not a fresh page. `__GAME__.animator.glb.mixer._bindings`
  has, for `mixamorigHips.position`, the incoming value, the sum and the rest value; `_actions` not in
  `animator.clips` and `_isActiveAction` are the left-overs.

### Their standing on him, and smaller hands (20 December 2026)

The owner set their idle beside his, front and side: theirs upright, chest lifted, arms hanging straight, legs
straight and close with the feet turned out; his with the head and shoulders forward, the elbows and knees bent, a
wide stance, large hands.

- `?gait=genshin` now also takes `genshin idle` for his standing, if the file is there (`game.ts`; the baked `idle`
  no longer replaces it). Made from one row (`scratch/genshin/poses/idle.txt`, `fps=1 arms=8`): **one held pose, no
  breathing**. The viewer gave the same pose at every time of the idle this time (in its Pose tab the time did not
  move); the idle's movement was not read.
- `?build=` also makes his hands smaller as a whole (0.8 at 1): the hand bones' scale, put back after every return to
  the bound pose like the rest.
- The viewer lays itself out differently in a narrow pane (no time under Pose, other buttons): set the pane to
  1280 wide before driving it.

Not done: his own idle remade to that posture in the pose lab (the one to keep; theirs is a test), his head's size,
his legs' length. The pictures taken from a command (`?fair`, `look=`) did not frame him from the front and side as
meant: the owner's own look in play is the check.

### The owner did not like their standing on him; his own idle stood up straighter instead (20 December 2026)

Their idle on his body leant and looked stiff (one held pose, arms dead straight). It is removed
(`genshin_idle.json` deleted; `?gait=` still takes one if it is there).

`node scripts/motion/upright-idle.mjs` makes `idle_upright.json` from his own `idle.json`, frame by frame, so the
breathing and small movements stay: thighs and shins three quarters of the way to straight down (feet flat as they
were, hips 1.2 cm higher), upper arms and forearms three quarters of the way to hanging by his sides with a little
bend, the chest lifted 5 degrees and the head brought back 6. `share=`, `chest=` and `neck=` change how far.
**`?stand=idle upright`** plays it as his standing. Seen on the stage from the front and the side beside his idle:
legs straight, stance narrower, arm by his side, back upright. His own move, so it can be kept; not yet in the
moves' index, not judged by the pose lab's rules, and not seen in play by me.

**Kept, by the owner's word (20 December 2026):** `idle upright` is his standing (`GAME_MOVES.stand`; `?stand=idle`
gives the old one). Before it was kept its legs were remade: turned bone by bone the feet crept 1.6 cm as he breathed
(`check=moves`, standing; his idle holds them to 0.1), so each ankle now has one place for the whole move and thigh
and shin are solved to it from the hips of each frame (`leg=`, `out=`, `ankle=` in `upright-idle.mjs`). Standing now:
usual slide 0.2 cm, 0.1 cm under the ground. The creation screen still shows the idle as baked.

### Slimmer hips and belly: `?slim=` (20 December 2026)

The owner asked for his hips and belly a bit slimmer. **`?slim=0.6`** (0 to 1; `bodySkeleton.ts`, with `applyBuild`)
scales the hips' bone and the lower back's across (side to side and front to back; 0.82 and 0.8 at 1) and scales
the bones after them back, so legs, chest, arms and head keep their size and the hip joints come in with the hips.
Clips' scale tracks are left out while it is tried. Seen standing from the front and the back at 0, 0.6 and 1
(`scratch/front.js`, which turns the game's camera to his own heading: the way to photograph him square on). Not
looked at: him moving (a thigh swung far under scaled hips is sheared a little), and close up.

**`slim` is 0.6 as he is played, by the owner's word (20 December 2026); `?slim=0` is the body as built.** Made the
default, the first form (hips narrowed front to back as well) slid his feet 5.9 cm walking and 4.4 running against a
limit of 4: a thigh swung forward under hips scaled front to back is shortened with them, so each step reached 11%
less. The hips are narrowed side to side only now (the belly both ways): walking 3.2 cm, running 1.7, standing 0.3,
as before it. The uses check was not run with it, at the owner's word.

## Their normal attack on him: `?strike=genshin` (20 December 2026)

A test, as the walk and run: the files (`genshin_strike_1..3.json`) are kept out of git and must not ship.

- **The viewer's "Normal attack" (8.90 s) is five separate strikes end to end**, not one move: cuts at 1.03, 2.63, 3.82
  and 5.82 s, found as frames where every joint jumps (the whole body 50 to 107 degrees a joint in a sixtieth of a
  second, the hips up to 38 cm) with slow movement either side. Each strike is: a jump into the swing, the blow, a
  held pose, a slow return to standing. **Each begins from the held pose of the one before**, not from standing, which
  is how the game chains them. The first three were brought across (`scratch/genshin/poses/strike1..3.txt`, 31, 48 and
  36 frames at 30 a second); the fourth and fifth, the charged attack and the plunge were not.
- Thinning the frames was tried and dropped: between frames 4 apart a joint is up to 15 degrees from a straight
  blend. Every second frame was taken, as for the walk. Each file was checked against sums worked out in the page.
- `pose-rows-to-move.mjs ... loop=0 arms=8 fingers=combat_strike_1 strike=1`: `fingers=` takes both hands' fingers from
  another baked move's first frame (closed on a grip; theirs are not brought across), and `strike=1` finds the blow
  as the end of the right hand's last burst of turning and keeps it in the move (`contact`, and `free`, 0.2 s later,
  when the next may begin). Blows at 0.23, 0.23 and 0.27 s. The right hand's whole turn was already taken from their
  wrist; the forearm's twist is in the forearm's own turn.
- **`?strike=genshin`** (game.ts, as `?gait=`): the three play in place of attack1..3, each at its own length, the
  blow where the move has it, the next taken from `free`, with nothing laid over a strike (`strikeAsMade` in
  heroAnimator.ts) and no step forward from the game. The axe at wood is still the chop stroke.
- **Measured, not judged:** `npm run play -- "?fair&strike=genshin" run=scripts/runs/strike-layers.js` strikes three
  times in rhythm and sets every frame beside the same moment of the move: all bones 0.15 to 0.24 degrees off as a
  rule, each strike played 0.40 to 0.47 s before the next takes over, clips left in the mixer none. The "most" (to 20
  degrees, a frame or two) is the join by inertia still being taken up after the first 0.2 s, and 30 frames a second
  set beside 60.
- Not done: each strike played alone to its end; the strikes in the owner's own tab; their travel (strike 3 turns
  right round and its hips move 11 cm, played in place); the axe in the stage's contact sheets (the stage shows him
  bare-handed: `look_genshin_strike_N_side__sheet.jpg`).

### "It deforms him a bit, and it is a bit fast" (the owner, 20 December 2026)

Measured on the stage, on his real skin, their three strikes beside his own three
(`npm run play -- "?stage&moves=genshin strike 1,...,combat strike 3" run=scripts/runs/strike-compare.js`):

| | Theirs on him | His own |
|---|---|---|
| Right hand's top speed (m/s) | 28, 38, 40 | 4.2, 4.8, 4.8 |
| The most a joint turns in a sixtieth of a second | 61°, 95°, 70° | 14°, 14°, 12° |
| Chest's whole turn over the strike | 435°, 417°, 612° | 185°, 206°, 150° |
| Skin stretched at its worst (triangles of 20,564; standing 268) | 2184, 1963, 1868 | 1165, 1162, 1488 |
| Skin crushed at its worst (standing 262; the clay look is past 550) | 572, 731, 590 | 574, 580, 499 |
| Back's bones, triangles strained over standing (Spine, Spine1, Spine2) | +212 to +319 each | +80 to +128 |

- **The speed is theirs, as made.** A blow of theirs goes from wound up to landed in two or three sixtieths of a
  second: no arm moves at 30 to 40 m/s (a hard sword cut is 10 to 15). It is drawn to be seen with their game's slash
  trail, flash and stop on a hit over it, which the viewer and this game do not show. Nothing in the bringing across
  adds speed: in play the bones are 0.2° from the move.
- **The deforming is mostly his back.** Their strikes turn the trunk two to three times as far as his own, and his
  skin has three back bones and no twist bones to spread it over; theirs is a body made for these poses. Stretched
  skin is up by half to nearly double; crushed skin is about as his own strikes have it. His arms being a quarter
  longer than theirs for his size also makes the same turn a longer, faster arc.
- Not looked at: where on the back it shows (no close picture), and theirs slowed down or toned toward his stance.

### A slower, softer set to try: `?strike=genshin soft` (20 December 2026)

The owner asked for theirs a bit slower and softened. `pose-rows-to-move.mjs ... cap=22 soften=0.4` makes a second set
(`genshin_soft_strike_1..3.json`, kept out of git as the first) from the same rows:

- **`cap=22`**: no joint turns more than 22 degrees in a sixtieth of a second (his own strikes: 12 to 14; theirs: 61 to
  95). Where one would, time is drawn out there and only there; the holds and the slow parts keep their length.
- **`soften=0.4`**: two fifths of the back's, neck's and head's turn away from the hips is taken out.

| | Theirs as made | Soft | His own |
|---|---|---|---|
| Length (s) | 1.0, 1.57, 1.17 | 1.2, 1.8, 1.47 | 1.2, 1.33, 1.27 |
| Blow at (s) | 0.23, 0.23, 0.27 | 0.46, 0.47, 0.53 | 0.50, 0.56, 0.53 |
| Right hand's top speed (m/s) | 28, 38, 40 | 10, 12, 15 | 4.2, 4.8, 4.8 |
| Chest's whole turn | 435°, 417°, 612° | 319°, 340°, 537° | 185°, 206°, 150° |
| Skin stretched at its worst | 2184, 1963, 1868 | 2026, 1939, 1768 | 1165, 1162, 1488 |
| Skin crushed at its worst | 572, 731, 590 | 544, 508, 562 | 574, 580, 499 |

In play (`"?fair&strike=genshin soft" run=scripts/runs/strike-layers.js`): bones 0.12 to 0.13 degrees from the move,
clips left in the mixer none.

**The softening hardly helped the skin** (stretched down by 1% to 7%): the stretch is at the wind-up, 0.1 to 0.2 s in,
and its bones are the thighs and hips first (the lunge 33 cm down with the legs wide), then the back. His own strikes
stretch the same places. Taking turn out of the back was the wrong lever; the depth of the lunge, or the skin at his
hips, is the right one. `?build=` (his build toward theirs) can be tried with it: `?strike=genshin soft&build=0.5`
(not measured: the stage does not show `?build=`).

Made on the way: the blow of a strike is now found from the frames as they came and carried through the drawing
out of time (found after it, every joint goes at the cap and the "last burst" was the return to standing).

### The soft set with a shallower lunge: `lunge=0.6` (20 December 2026)

By the owner's word. `pose-rows-to-move.mjs ... cap=22 soften=0.4 lunge=0.6`, then
`npm run play -- "?pose&body=hero_base&moves=genshin soft strike 1,genshin soft strike 2,genshin soft strike 3&save=1" run=scripts/runs/ground-lift.js`.
`?strike=genshin soft` now plays this.

- **`lunge=0.6`**: the legs keep three fifths of their turn away from standing, measured from the way the hips face
  (so strike 3 still turns him round), the hips' travel along the ground is kept by the same share, and the hips come
  down less: up to 18, 17 and 14 cm higher than theirs.
- **The hips' height worked out from the legs was not good enough**: thigh and shin taken as two equal lengths, with no
  ankle or toe, left his feet up to 8 cm in the ground. `ground-lift.js` then lifts each frame by what his real skin
  is under (4, 11 and 9 cm at the most); after it nothing is under. His lowest foot joint is then 2 to 10 cm up
  (standing 2.5 to 3.6): **he is off the ground by a few centimetres in places**, the price of lifting the whole body
  for the lowest point of one foot. Legs solved to feet planted on the ground (as `upright-idle.mjs` does for his
  standing) would be the right way.

| | Theirs as made | Soft | Soft, shallower | His own |
|---|---|---|---|---|
| Skin stretched at its worst | 2184, 1963, 1868 | 2026, 1939, 1768 | 1814, 1690, 1534 | 1165, 1162, 1488 |
| Skin crushed at its worst | 572, 731, 590 | 544, 508, 562 | 532, 480, 470 | 574, 580, 499 |

Stretched skin is down 17%, 14% and 18% from theirs as made, and crushed skin is under his own strikes' in all three.
The right thigh is still the most strained bone (+260 to +312 triangles over standing). In play: bones 0.12 degrees
from the move, clips left in the mixer none. Seen: strike 1 from the front, eight stills. Not seen: it moving, strikes
2 and 3, his feet sliding.
