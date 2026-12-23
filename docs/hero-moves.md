# The hero's moves, made in the pose lab

> **18 December 2026:** only hero_base's moves are kept (`public/assets/hero/moves/hero_base/`); the first hero's were removed with him, as was `?oldmoves`. Earlier sections speak of him.

Written the night of 15–16 December 2026. The hero's walk, run and rest, and his actions with things and animals,
made with **no recorded or hand-keyed animation**: every frame is a pose the pose lab solved from wishes (where a
foot is, where a hand goes, what it holds), judged by the lab's rules and held under its stress cap, and only then
kept. Read [posing-without-clips.md](posing-without-clips.md) first: this builds on it. **The short guide to making a
move is [making-hero-moves.md](making-hero-moves.md)**; this is the full record, round by round.

## What there is

| Move | Seconds | Cap | Most stress | Frames that break a rule | Notes |
|---|---|---|---|---|---|
| walk | 0.74 (loop) | 70% | 48% | 0 of 22 | 1.5 m/s, 162 steps a minute; heel strike, roll, toe-off |
| run | 0.64 (loop) | 80% | 53% | 0 of 19 | 3.0 m/s, 188 steps a minute; on the middle of the foot |
| idle | 8 (loop) | 40% | 26% | 0 of 240 | breathing, weight from foot to foot, a look round |
| stretch, look at his hand | | | | | made anew on 23 December 2026 with five more small acts, as written curves: [acts.md](acts.md) |
| eat a berry (at his waist) | 4.9 | 70% | 54% | 0 | |
| eat a low berry | 6.0 | 70% | 62% | 0 | squats, the free hand sliding down its thigh; from his chest on, the waist berry's keys |
| eat a high berry | 5.3 | 70% | 57% | 0 | reaches over his head |
| draw the axe / put it back | 2.6 each | 70% | 65% | 0 | the hanging axe presses 0.9 cm into his trouser leg |
| pick up the slime / put it down | 5.2 each | 80% | 80% | 0 | a young slime, 0.33 m, 5 kg |
| feed the rabbit | 8.9 | 70% | 70% | 0 | berry on the palm, the rabbit eats, he strokes its head, up the way he came down |
| sit on the floor / stand up | 5.7 each | 80% | 98% | 9 of 172 | a hip at 83–98% for a third of a second as he rocks back: see below |
| pick up the log / put it down | 3.1 each | 80% | 74% | 0 | the lab's own; the log presses 3 cm into his shirt |

Skin (the deepest a limb goes into the real skin, asked every third frame) is under 1 cm in all but sitting (3.2 cm:
the thighs folding against the belly as he rocks back).

`public/assets/hero/moves/index.json` has the numbers as they came out of the last bake, for every move.

Caps are the ones [posing-without-clips.md](posing-without-clips.md#3-what-counts-as-at-ease-decides-everything-a-stress-cap-allows)
gives: 40% at rest, 70% for taking small things, 80% for lifting from the ground (the log, the slime) and for
getting down to the floor and up, where an arm takes weight.

## Where it is

| | |
|---|---|
| Strides and the rest, as poses in time | `src/game/labs/moveBook.ts` |
| The actions, the things in them, and baking | `src/game/labs/poseLab.ts` (`buildMore`, `bake`) |
| Baked moves | `public/assets/hero/moves/*.json`, `index.json` |
| Playing them in the game | `src/game/hero/bakedMoves.ts`; the walk, run and stand replace the file's own (`?oldmoves` keeps the old) |
| The stage that films them | http://localhost:5173/?stage, `src/game/labs/moveStage.ts` |

## How to use it

Bake every move (about six minutes; it prints each move's check):

```bash
npm run play -- "?pose" run=scripts/runs/bake-moves.js
```

Film the scenes to `scratch/films/` (`walk`, `idle`, `berries`, `axe`, `log`, `sit`, `slime`, `rabbit`), one each time
the file is run, in real time at 30 frames a second:

```bash
npm run play -- "?stage" size=1280x720 run=scripts/runs/film-moves.js run=scripts/runs/film-moves.js run=scripts/runs/film-moves.js run=scripts/runs/film-moves.js run=scripts/runs/film-moves.js run=scripts/runs/film-moves.js run=scripts/runs/film-moves.js run=scripts/runs/film-moves.js
```

From the console:

```js
const f = await __STAGE__.film('berries'); // { type, frames, late, data }
```

`late` counts frames the page could not draw in time; it should be 0, so film with nothing else heavy running.
`__STAGE__.at('berries', 3.2)` shows one moment, for a still.

## How a move is made

**A stride** (`moveBook.ts`) is written from the study of gait, scaled to his build. He is 1.65 m with a 0.38 m
head and short legs (hip joint 0.66 m up; thigh and shin 0.28 m each), so a man's stride is far too long for him: the
walk is the same Froude number (speed² over leg length times g, about 0.2) as a man's 1.4 m/s. Each foot strikes with
its heel, toes up, rolls flat over the first sixth of stance, and pushes off on its toes; in the air it follows its
shin and levels to strike. The hips bob, sway over the foot that stands, the pelvis turns with the leg that swings and
the shoulders turn back; the arms swing against the legs about the shoulders. Two things are solved, not set:

- the hips come down only as far as the front foot needs to reach the ground;
- the back heel rises exactly as much as keeps the thigh within 11° behind upright (14° running) and the shin within
  21° over the foot (24°), from the thigh and shin lengths.

The left foot comes down a quarter of the way through, as the game's footsteps expect.

**An action** is solved poses in time, as in the lab, with these added tonight:

- *Things that ride on him.* A thing is in the world, on a bone (the axe on his belt), in a palm (where the hand
  closed on it, kept as it was held), or gone (eaten). Each key keeps where each thing is.
- *A hand on his own body.* A hand laid on a knee, a thigh or his face rests on it: it may be 2 cm into the rules'
  shape of that part (`Pose.rests`), as clothes and flesh give. Every other limb is kept out as before.
- *A free hand.* The search may move a hand that holds nothing; and going down, the free hand slides down its thigh
  to the knee (`goDown`), as a person's does.
- *Held things.* The bake now asks of the axe and the log what it asks of limbs: how deep in his body each goes.

## The log in the game

On 16 December 2026 the owner asked for the log to be taken from its sides, since getting a hand under a log lying on
the ground is the hard part, and for it to weigh 5 to 10 kg. It is now 8 kg (a dry pine log, in the lab and in
`interaction.ts`), taken with a palm flat on each end face, the fingers over the rim, and carried so. At 8 kg both
moves keep every rule under the 70% cap the lab uses for small things (the back is at 70% as it takes the weight,
in two goes); at 17 kg they needed 80%.

In the game, `E` at a log stands him 0.36 m from its middle (where it lies in the baked move) and plays the baked
lift at full strength; the log goes with his hands from the moment it leaves the ground; while he carries it the
game holds his hands on its ends; setting it down plays the baked move and leaves it where his hands put it. The
game's own drawing of the hands onto the log is eased out while a baked move has them and back in after (in one
frame, the hands jumped 7 to 20 cm). Putting a log into the wall still takes it with the hands under it, as before.
`check=verify:log`: 3 of 7 scenarios with something wrong, the same three placings as with `?oldmoves` (which has 4).

## Measured in the game, 16 December 2026

The owner reported the walk as "only the knees going up and down" and the log taken without touching it, the hands
inside it. Both had been judged from the stage alone, which plays the bake with nothing over it. Two checks now
measure the game itself:

| Check | Run | It answers |
|---|---|---|
| Gait comparison | `npm run play -- run=scripts/runs/gait-fidelity.js` beside `npm run play -- "?stage" run=scripts/runs/gait-baked.js` (and `"?oldmoves"` for the old clips) | Hips' bob, pelvis and shoulder turn, thigh swing, knee bend, foot pitch, hand swing, elbow bend: the bake alone and as the game plays it |
| Stride sweep | `npm run play -- "?pose" run=<file setting window.GAIT and window.TRIES> run=scripts/runs/gait-sweep.js` | For each set of a stride's numbers: its rules (bake) and the same measures |
| Log contact | `npm run play -- "?trials" run=scripts/runs/log-contact.js` | How far each palm is from its end face when the log is taken, how far the log jumps then, and how deep the real skin of hands and arms is in the log while it is lifted and carried |

What they found, and what was done:

- **The walk itself was stiff.** Hips bobbing 8.1 cm on knees never straighter than 31°, the shoulders turning 3°
  against the pelvis. Now (by the sweep, under the cap): hips at standing height, the foot down under him, bob 6 cm,
  the standing knee 10°, pelvis 14° and shoulders 15° against it, hands swinging 31 cm. The run: heel kicked up (knee
  to 121°), pelvis and shoulders 18° each. In the game the gait comparison gives the same numbers as the bake.
- **The game laid its own arm swing and straightening over any walk named `walk`** (`swingArms`, `straighten`), made
  for the recording's guard: off for baked walks (`useBakedLocomotion`).
- **The log in the game is 0.67 m, the lab's was 0.62**: the palms placed on the lab's ends were inside the game's.
  The lab's log is now 0.66 by 0.224.
- **Nothing kept an arm out of a thing he holds.** A new rule in the rig (`PoseRig.things`): no upper arm, elbow,
  forearm, wrist or back of the hand inside a thing held or reached for. And the bake now measures the real skin of
  hands and arms in the thing (`skinInThingCm`), not only points on the bones: the thumb's skin had been 6 cm into the
  wood. On a flat end face the hand now presses flat, thumb alongside, 1.8 cm off the face.
- **The game moved the arms and fingers the lab had placed**: the arm clearing, the hand shapes, the straightening,
  the lean and twist. While a baked move plays the animator now plays it as baked (`HeroAnimator.asBaked`).
- **The game put the log between his wrists**, which are above and behind its middle when the palms are on its ends:
  into his forearms. It now goes where the move has it, and is carried where the lift leaves it, with the hands where
  the lift left them on it.
- **He is only given the log if both palms are within 4 cm of its end faces** (`palmsOffEnds` in `game.ts`).

Now: the palms 1.9 cm from the faces when it is taken, the log moving 1.7 cm then, no arm in it, the skin of the
hands at most 2 cm into the wood (pressing on it). `check=verify:log`: one scenario wrong, the placing in the wall,
which is wrong with the old moves too.

What is left: the lab's own count of skin in the log reads 0.8 cm where the game's reads 2; the two should be made one
measure. The game walks him at 1.6 m/s, which for his legs is 188 steps a minute: right for his build, but hurried.

## The log not taken, and the lift that stopped at every key (16 December 2026, after the merge)

The owner reported that sometimes he does not take the log, and that the lift looks robotic, with too few key
poses. Two new measures, and what they found:

| Check | Run | It answers |
|---|---|---|
| Log sweep | `npm run play -- "?trials" run=scripts/runs/log-sweep.js` (`&sweep=round`: the log turned 0 to 140° and come to from eight sides, near and far; `&sweep=nudged`: the log moved 3 to 12 cm along or across as he arrives) | Is it taken, how far the further palm is from its face at the touch and when it is taken, and whether he had to put it right first (how far the log was slid, how far he shuffled) |
| Stops in a move | `node scripts/motion/stops.mjs [move.json ...]` (default: the log's two moves) | How often a baked move comes nearly to a standstill on its way (the whole body's speed under 45% of its usual), with its speed over time as a line of characters |

**Why it was not taken.** The game's check that both palms are on the end faces (`palmsOffEnds`) took the log's
length from a box of it turned into the world and back. For a log lying askew that box is longer than the log, so the
ends were measured 6 to 7 cm further out than they are and the log was refused with both palms flat on it. Square to
the world (0° or 90°) it was taken 29 times in 32; at 25°, 60° and 140°, none in 48. Its length and girth are now
measured on its own vertices in its own frame (`extentAlong`), and its girth and axis from the vertices of its two end
faces only: the trial log has a stub of a branch along it, which made it 28 cm across instead of 22, and a palm 12 cm
off the side of a face counted as on it.
Now: every case of the round sweep taken, the palms 2 cm from the faces.

**When he really arrives off.** In the world the log may not be where he judged (ground not flat, a spot he could
not stand on). At the touch the move is now held (`HeroAnimator.setPerformanceRate(0)`) while he puts it right
(`beginSettle` in `game.ts`), and then it is judged again:

- what both hands are off by alike along the log is mended by **sliding the log**, but only by a hand that is on the
  face it pushes (touching it, or pressed into it): nothing moves that is not touched;
- the rest by **a shuffle** of his feet;
- what the hands differ by (a log longer or shorter than his grip), more than 18 cm, or more than 8 cm up or down,
  cannot be mended so, and he leaves it, as before. Two tries at most.

It takes 0.3 to 0.7 s, by how far, eased in and out. Nudged sweep: 22 of 22 taken, each after one settle at most.
Where a hand was on the face it pushes, the log was slid 3 to 10 cm; where none was (the log also 6 cm aside, so the
palm was off the face), he shuffled 4 to 10 cm instead. The further palm 1.9 to 3.3 cm from its face as it rose.
A shuffle is his body eased over the ground, not a step: past 5 cm it is a foot sliding, and a small step made in the
pose lab would be better (not done).

**Why it looked robotic.** Between any two keys the lab eased out and in (`poseAt`), so the body came to a standstill
at every key, including the ones that only route the hands on their way (`toward …`). The lift stopped 8 times in
3.3 s. A key can now be marked `through`: he goes on through it on a curve (Catmull-Rom's, made of lerps of poses),
and stops only where a hand comes onto something, at the full weight, and at the end. The log's way through the air
follows the same curve, so the hands stay on it. Now 4 stops, all meant (the palms landing at 1.2 s, the weight
coming on at 1.4 to 1.7 s); no frame broken, most stress 80% (its cap), the log at most 0.3 cm in his shin (was 3).
Other moves have no `through` keys yet and bake as before.

**Square to it, as well as on the spot.** After the speed-up the owner could not take the log in play ("a palm 11
to 12 cm from its end"). The move was made with him square to the log, and the game stood him on its spot but never
turned him square: a turn that ended a few degrees off (it stops at 8°, or when it runs out of time) puts one palm
ahead of its face and the other behind, which no slide mends. He now turns square over the same first third of a
second in which he steps onto the spot (`squareBy`). The one simple rule: **at the start of a baked use, put him
where and how the move was made, then let the move play.** Nudged sweep at 20 frames a second, with him also turned
6 to 20° off: 28 of 28 taken. (The lift is also held at its moment of taking hold until the hands are judged there,
`HeroAnimator.stopAt`.)

**And all the way there.** Still not taken in the owner's play: "2.3 cm from his spot, square, a palm 6.3 cm off".
The walk up gave up after 2.5 s wherever he was, and E pressed from a few metres away began the lift a metre or more
short; the lift then eased him onto his spot by a share each frame, which left him short. For a baked use he now walks
until he is there (giving up only after 1.5 s with no headway), and is put from where the act begins to his spot and
square on an ease that ends exactly there. The sweeps never pressed E from further than 1.4 m; `scratch`-style
walk-ups from 2.4 m, walking and running, are all taken.

**Then faster, with one ease to a stretch.** The owner still found it robotic at 3.3 s. Each stretch of keys between
two he stops at is now timed as one movement with one ease (`STRETCH_EASE` in `poseLab.ts`, CSS's
cubic-bezier(0.32, 0, 0.16, 1): he gets going quickly and comes in slowly, most of the slowing in the last third),
and the curve leaves and reaches the stretch's ends at the speed of its first and last piece, the ease doing the
starting and stopping. The keys were shortened to 2.4 s in all: the reach 0.84 s, the weight 0.42 s, to the knees
0.5 s, to the chest 0.62 s. What it reads as (`stops.mjs`): a quick reach slowing onto the log at 0.8 s, a strain
as the weight comes on to 1.3 s, a heave, and a settle at the chest. No frame broken, most stress 80% (its cap), the
log nowhere in him (0 cm). In the game: every case of the quick sweep taken, the palms 2.2 cm from the faces at most.

## What was learned

1. **His proportions decide every number.** The first walk used a man's stride and asked 36–44° of hip extension:
   past his range. Measure the body before choosing a gait.
2. **The ankle is the joint a long step costs.** Standing on one foot with his weight 20 cm ahead of the ankle reads
   75–100% ankle effort. Shorter, quicker steps took the walk from 95% to 50%: as short-legged people walk.
3. **A limb touching the body froze everything.** The rule against a limb inside the body counts a touch as 0.2 at
   once, and a pose that breaks a rule may not move to break more. A free forearm brushing the waist stopped every
   reach after it (the key notes now say what stopped a hand). Three ways out were needed: free hands the search may
   move, a hand laid on the body allowed to rest on it, and the free hand given somewhere to be (the thigh).
4. **Reaching for something on his own hips, the body went down after it**, and took the axe down with it. The
   hips are now kept still while the hand goes to the belt.
5. **The front-most point of the head is his fringe, not his nose** (25.8 cm out at 1.51 m, against 20.8 at
   1.40). Taken for the nose, it put his mouth at his eyes. The lips are found from the chin up.
6. **A hand going from aimed to hanging is blended toward where it was last aimed**, through the body. Each key now
   keeps where a free hand's palm really is, so the blend goes there.
7. **Changing the hold on the way flips the forearm.** Keep the hold a hand has while it carries a thing between
   two places, and change it only where nothing is in the way.
8. **A change of what the hands are asked to do is not a move.** Made with `move`, the rules may stop it half way,
   and half way a hand is still aimed at its old grip; the search then bent the wrists toward it. Such a change is
   `put`, and the rules judge the pose that comes of it.

## What is left

- **Sitting down and standing up go over the cap for a third of a second**: as he rocks back onto the ground, a
  hip reaches 83–98% under an 80% cap. He goes down into a squat, reaches forward with both arms to balance, rocks
  back with the seat going back before down, and takes his shins. The rock back is a moment of motion: balance
  standing still is not asked of it (`Key.moving`). A hand flat on the ground behind him, to lower himself as a
  person often does, needs a wrist bent past its end with the forearm upright, and an arm in the lab takes no
  weight. It wants the arm to carry load.
- **The fingers do not quite reach the lips.** The rules' shape of his head is an oval much rounder than his face,
  so fingertips at the lips read as inside it. The berry is brought 6 cm before his mouth and he leans his head in to
  it. A face shape measured on the real skin would let the fingers go to the lips.
- **The game's walk slides more than the old one** in `check=moves`: usual 5.2 cm a step against 2.1, though the
  run slides far less (12 against 56 cm), standing hardly at all (0.1 against 1.1), turning on the spot 7 against 39
  and walk-run-walk 23 against 39. It is not the walk's speed: 1.0, 1.2, 1.4 and 1.5 m/s were tried, and 1.2 and 1.5
  are best. Nor much the game's lengthening of strides (`STRIDE_SHARE` 0.15 to 0.7 moves it by a centimetre). Next to
  look at: whether the check counts a foot rolling from heel to toe, which these feet do and the recording's barely
  did, as sliding; and the game's narrowing of steps, tuned on the recording.
- **The animation check (`check=verify`) is about even**: 13 of 34 scenarios with something wrong, against 14 with
  `?oldmoves`. New with these moves: drawing the axe turns it 27° in a frame; running with the axe a shin touches a
  forest mesh (3 cm); putting the log down a forearm touches the thigh (2.1 cm). Gone: running with a log, and the
  hand jumps drinking at the pool. The others are the same in both.
- **Most actions are tried, not yet part of play.** In the game, `E` at a log lifts it with the baked move (below);
  the others play where he stands, by key, with their things (TRY_KEYS in `bakedMoves.ts`): **6** a berry at his
  waist, **7** low, **8** overhead, **9** draw the axe (9 again puts it back), **0** sit on the floor (0 again stands
  up), **Y** pick up the young slime (Y again puts it down), **U** feed the rabbit, **I** stretch, **O** look at his
  hand. They do not yet go to a real bush, a real rabbit or the axe he carries: each needs its hook in
  `heroBehaviour.ts` and `interaction.ts`.
- **No one has watched these at full size and speed.** The films are for that.
- **His face cannot move.** It is painted on the one mesh, with no bones and no shape keys.

## His face: a proposal

His face is painted into the body's one texture (`hero_clean_multiview_painted`), on a mesh with no face bones and no
shape keys. Nothing can move it: no smile, no mouth that opens to eat.

(Amended 22 December 2026. This said that painting lids over the texture at run time would look like a trick close up.
That was a guess, and it was tried: for a blink, a wince and eyes shut lying down it reads as a lid at 0.42 m, from the
front and from three-quarters, in every skin tone, once the lid takes the skin painted under the eye and the lower lid
meets it. So he blinks now: [face.md](face.md#the-eyelids-22-december-2026). It holds only because the lids pass through
half shut in two frames; a held half-lid, the brows and the mouth still need what follows.)

What the slime and the rabbit already do is the way: **eyes and mouth as a mesh of their own on the head, with
shape keys** (the slime's `slime_face` has `blink wide happy hurt angry open grin frown small look_side look_up`).
For the hero:

1. Draw the face's parts apart from the head (eyes with lids, brows, mouth) in the hero's style, front and three-
   quarter: the drawings `docs/creature-art.md` asks of a creature, for a face.
2. In `build_tier.py`, a thin face mesh fitted to the head's front (the profile is measured: chin at 1.25 m, lips at
   1.33 m, nose 20.8 cm ahead of the head bone at 1.40 m), weighted to `Head`, with shape keys: blink (each eye), look
   (four ways), brows up and down, smile, open (to eat), chew, effort (a log, a squat), wince.
3. The head's painted eyes and mouth painted out under it, once, in the texture.
4. In the moves: a face track beside the bones. Effort follows the most stressed joint (a log at 74% shows in his
   face); eating opens and chews at the keys `leans in to it` and `chews`; looking follows what the hands go to;
   blinking by chance, more often after effort.

Cost: a drawing session, a day of Blender work on the build script, an afternoon to play the keys. The body report
should then check the face mesh stays on the head through every move (no gap at the cheek when he turns his head).

## The log lift on hero_base: a stop, a snap, and arms that flapped (17 December 2026)

The owner, playing `?body=hero_base`: the lift's legs and hands were right, but near its end he stopped and snapped
to a new pose, and walking or running with the log the arms moved too much.

- **The stop and the snap were in the bake.** The hips held still at 0.48 m from 0.67 to 1.33 s (the hands' stop on
  the log, then the two keys where its weight comes in and the body hardly moves), then rose 24 cm in 0.30 s
  (1.18 m/s). `stops.mjs`: 5 stops. Now the weight keys are 0.14 and 0.16 s (from 0.2 and 0.22) and the heave is
  slower ('to the knees' 0.9 s, 'to the chest' 0.9 s, from 0.5 and 0.62): at the bottom 0.57 s, the rise 0.57 s, at
  most 0.67 m/s; 2.93 s in all; no frame broken, most stress 78% (cap 80%), the log 2.8 cm in a thigh (was 2.1).
  Not done: making the full weight a key he passes through. The back and the right hip then went to 80 and 82%, over
  the cap: he has to settle under it.
- **The arms while carrying.** The log had no held pose (the slime had `lift_slime:held`), so the walk's and run's
  arms played under hands drawn onto its ends: the elbows went 9 to 17 cm about at each step. The log's use now has
  `back: 'put_down'`, which keeps the lift's last pose as `lift:held`, and that is the hold clip while a log is
  carried, kept under the hands' reaches (`setHoldClip(name, { underReaches })`). Elbows now 4 to 7 cm.
- Measured with `scratch`-level scripts (each frame's largest joint move in his own frame; the elbows about the chest
  while carrying). `check=verify:lifting a log,carrying a log,running with a log,putting the log down`: 0 of 4 wrong
  (before, the lift had a forearm 2.4 cm in a thigh and a hand jumping 6.3 cm). The baked-uses check on hero_base:
  16 of 16 taken.
- Still, at the time: once up he stood holding it with nothing moving above the waist, not even breathing. Since 22
  December he breathes under it, looks round, and the log goes with his sway ("Breath and weight", below).

## The new body's other moves, a night's round (18 December 2026)

Every move baked on hero_base, re-baked with the code of the day to see which faults were still real (all were):

| Move | Before | After | What it was |
|---|---|---|---|
| pick up / put down the slime | 4 and 1 frames broken, elbows 82% (cap 80) | none, 73% | held 30 cm out; on the longer arms both elbows folded to 145°. Now 35 cm |
| eat a berry | 2 broken, wrist 80% (cap 70) | 1 (forearm 0.2 cm on the waist), 50% | the hand stopped just short of the mouth (5 cm left, 12 down, 10 out) and rolled the forearm 69° of 80 getting there. Now from 3, 17, 18 |
| eat a high berry | 9 broken, wrist 81% | none, 65% | half way through a reach the hand already had its last way of holding: now half way turned too (`reachTo`) |
| put the log down | log 3.7 cm in a thigh | 2.3 cm | the lift played backwards; re-baked to match the re-timed lift |
| sit on the floor / stand up | 14 and 22 broken, 122% | not changed | see below |
| eat a low berry, feed the rabbit | 9 and 12 broken | not changed | see below |

Tried and not kept:

- **The slime's "goes down to it" passed through** (a stop of 9): the left wrist went through the thigh, 23 frames broken.
- **The low berry and the rabbit**: the left fingers or thumb 2 to 3.3 cm in the left thigh where the left hand lies on
  it as he goes down. The hand 12 mm off the thigh instead of 4, and coming onto it from 5 cm above, each helped one move
  and made another worse; at the place above the thigh the thumb was already 2.1 cm in. So it is the flat hand's shape
  (the thumb and fingers below the palm's plane on this body's hand), not where it is put: it wants measuring (how far
  the fingertips and thumb are below the palm, flat) before anything else is moved.
- **The berry's lowering and bringing up further out** (3 cm): the brush on the waist moved along the path and the low
  berry, which reuses those keys, went from 9 broken frames to 14.
- **Sitting on the floor from Mixamo.** Mixamo has floor sitting idles but no sitting down to the floor or getting up
  from it; "Stand To Sit" and "Stand Up" are to and from a chair (hips at 0.46 and 0.63 m). Kept in
  `evolution-3d/mixamo/hero_base/` for the stool.

### Recordings from Mixamo as baked moves (`scripts/runs/bake-mixamo.js`)

`body_clips.py --fingers --out evolution-3d/mixamo/<body>/<file>.glb <clip>=<download.fbx>` converts a download;
`npm run play -- "?pose&body=hero_base&file=<file>&clip=<clip>&name=<move>&cap=0.8" run=scripts/runs/bake-mixamo.js`
samples it at 30 a second, has `__POSE__.bakeFrom` (which now takes `loop: false`) judge every frame by the lab's rules,
and with `&save=1` writes it as a baked move. **The rules cannot yet judge recorded motion fairly**: the lab's own
standing pose given back through it reads clean, but Mixamo's walk, which looks right in the game, reads 22 of 31
frames broken, the ankles at 196% ("heel raised 0°": the rules take a planted foot as carrying weight however the
body leans over it), and Mixamo's chair sit breaks at its first frame, standing. What would end this: put real people's
recordings (the 18 CMU walks and runs of `check:gait`, and Mixamo's) through the rules and see which rules call a
person's ordinary motion broken; set those from people, not from the lab's own poses.

### Downloading from Mixamo in the Browser pane

The pane saves no downloads. Mixamo's export still runs: after Download, its `monitor` call answers with a link to the
file, good for five minutes, which `curl` fetches. (The page itself can neither fetch that link nor send to this
computer.)

## Flowing through the keys, and the stage with the game's own things (18 December 2026)

The owner: "he is just transitioning between the key positions; make it more constant and fluid", and on the films,
the log on its end, berries that were not the game's, feet in the ground.

**Flowing.** Every piece between two keys eased in and out on its own, so a move went pose, stop, pose, stop. Now
(`poseAt`, `FLOW`) he goes on through every key but where something is taken or let go, where he holds a pose (a key no
further than 1 cm of the body's places from the one before or after: holding the stretch on his toes), and keys marked
`stop`. Along the same straight way between keys as before, so the poses the rules judged are the ones he passes through,
timed by how far the solved body goes (hips twice, hands, fingertips, elbows, feet, knees, head) and easing over 0.4 s at
each end of a stretch. `?keyed` shows the old way.

- Tried first and not kept: curving through every key (Catmull-Rom, as `through` does). The curve cut the corners
  where the arms keep clear of the body: 27 to 69 frames broken in a move. Then pacing by the pose's own numbers (the
  hand's place, the hips): an aimed hand and arms let hang are only wishes in a pose, so a piece where only they moved
  looked like no way at all, got no time, and jumped in one frame. Measured on the solved body, the jumps went.
- Pulses (the body slowing under 60% of the speed before and after, and going on), keyed then flowing: drawing the axe 5
  then 0, putting it back 5 then 0, looking at his hand 3 then 0, the slime 7 then 3, the berry 11 then 7. No frame newly
  broken. Kept keyed until their own faults are mended (flowing made them worse): sitting and standing up (14 and 46
  broken), the rabbit (12 and 63), the low berry (9 and 39), and the log, timed by hand (the log 3.4 cm in a thigh, was 2.8).
- The dry bake (`scratch`-level, `bake-dry.js`) prints stops, pulses and one-frame spikes for every move.

**The stage played the old body's moves.** It read `moves/<name>.json` whatever the body: on hero_base his hips stood
17 cm low and the skin of his feet was 13 to 18 cm in the ground. It now reads `moves/<body>/` first, as the game does,
and the feet are on the ground (0 cm) in every scene; `__STAGE__.skin()` gives his skinned body for measuring that.
(The stage's walk scene still dips a toe 4 cm: it plays the pose lab's baked walk, which the game no longer uses on
hero_base.) Every film made on the stage before this was of the old moves.

**The game's own things.** The log is `land/log_oak.glb` (woodcutting.ts `makeLog`); the lab's log is a cylinder given a
quarter turn to lie along x, and the stage gave it that turn again, standing it on end. The bush is `land/bush_a.glb`
and the fruit three berries of 2.6 cm with the game's ink line (food.ts). `bushFor(fruit)` in food.ts says where the
game's bush stands with a fruit on its side toward him, and its lobes as a shape: the lab keeps the hand out of them,
and the stage draws the bush there. The berry moves are now made with the game's berry (2.6 cm, was 1.3): the waist
berry breaks nothing (was 1 frame), the high berry at most 43% (was 65%). The berries' camera looks from ahead on his
left, over the bush: from his right, in front, the game's bush (1.8 m across) stood between him and the camera.

**Not real yet: the high berry.** The game's bushes are 0.87 to 1.19 m tall, so no fruit hangs at 1.5 m. `bushFor` makes
a bush 1.58 times its size to hold it, and says so. Either the high berry goes (or comes down to the top of a bush), or
something taller in the game bears fruit: the owner's to choose.

**The slime held further out was taken back (18 December 2026).** Baked with the slime 35 cm out, in the game he
sometimes stopped 14.7 cm short of where he takes it, coming at a run (the baked-uses check: 5 of 10, 4 of 12, in some
runs). Its spot comes from the move, and the move had moved. The slime moves are again those baked at 30 cm (elbows at
82% under an 80% cap in the lab, but taken in the game). Note too that the slime fails now and then on main as well,
"not taken, and nothing said why" (18 of 24 and 23 of 24 in two runs): the baked-uses check is not steady for it.

## Joining one move to the next by inertia (20 December 2026)

Until now a change of move (stand to strike, run to roll, a blow taken, a move tried by key) mixed the old and the new
for 0.06 to 0.3 s, going evenly from one to the other. An even mixture starts and ends with a jump of speed, and for as
long as it lasts no frame is either move.

Now the new move plays whole from its first frame, and what is kept of the old is only how far each bone was from where
the new one has it and how fast it was going. That difference is laid over the pose and taken away along a curve with no
jump of speed or push at either end (David Bollo's "Inertialization", GDC 2018). It is in
`src/engine3d/inertialBlend.ts`; the animator asks for a join wherever it used to begin a fade (`heroAnimator.ts`,
`JOINS`), for the same length of time. `?joins=crossfade` plays them as before, `?joins=eased` mixes with the mixture
eased in and out.

**The measure: `npm run play -- "?fair" run=scripts/runs/joins.js`** (and with `"?fair&joins=crossfade"`). He strikes
from standing, a walk and a run, rolls, stops, is struck, and tries a move by key. At each change it gives the *kink*:
the most that a part's change of movement in one frame stands out from the three frames either side, in cm at 60
frames a second, in his own frame. A move's own motion, however violent, changes over several frames; a join that
jolts is one frame. Run it after any change to how moves are joined or to a fade's length.

| | mixed evenly (before) | mixed, eased | by inertia, over the clips | by inertia, over the finished pose (now) |
|---|---|---|---|---|
| mean kink over 20 joins (cm) | 7.05 | 4.82 | 5.27 | 4.13 |
| worst (cm) | 21.1 | 10.3 | 11.6 | 10.9 |
| strike's end, standing | 5.4 | 3.7 | 1.3 | 1.2 |
| a move by key begins, ends | 9.5, 8.8 | 9.5, 8.8 | 9.3, 9.5 | 1.1, 0.3 |

The animation check is the same either way (14 of 29, the same 14), the movement check the same but for the punch,
whose foot slides 15.4 cm where it slid 20.7, and the log's contact the same (hands 1.7 cm in, 1.6 before).

What was learned on the way:

- **Lay it over the finished pose, not the clips.** Over the clips alone a hand still went 9.5 cm in a frame when a move
  tried by key began and ended: a baked move turns the layers off at once (`asBaked`), and that jump is not in the clips.
  Laid on last, after layers and reaches, the join takes up whatever changed at once. The bones' places in the world must
  be worked out again after it: left stale for one frame, the axe on his belt read 3.8 cm inside his thigh.
- **The speed that counts is the body's less the new move's.** The new move's speed is not known on its first frame, so
  the body goes on one frame as it was going and the join is measured on the next.
- **When two joins are asked in one frame, the shorter counts.** A knock-down asks for the blow (0.06 s) and a change of
  stance (0.3 s) together. With the longer, his forearm took 0.3 s to come round and went 10 cm through his chest.
- **The first measure was wrong.** It took the largest change of movement after a join, and the new move, playing whole
  at once, counted against itself. The kink (one frame against its neighbours) is what a join adds.
- **Easing the mixture is nearly as good and is three lines** (4.82 against 7.05). What inertia adds is that the new
  move is never diluted (a strike's end, 1.2 against 3.7) and that jumps which are not a mixture are taken up too.

What was left then: the roll (about 10 cm, in and out) and a blow taken (6 and 11 cm), at 0.1 and 0.06 s; the next
section is what was done about them. The run is not the same twice at one place: starting to run from standing, the state
goes walk, run, walk, run in some runs and a hand moves 10 cm in a frame, by any way of joining. Nobody has looked at
the new joins in play yet: an agent cannot see motion, and the owner should try `?joins=crossfade` beside it.

**Added on 22 December 2026.** Three things a join now does (numbers and what else was tried: "Into a roll, into a
strike" in [gait-reference.md](gait-reference.md)):

- **A part going away from where it is wanted keeps its speed**, slows and comes back, at most 17° further off (`CARRY`).
  It was stopped dead in that frame. The hips are not carried so: it helped no kink, and took him 4 cm into the ground as
  he got up.
- **Some bones may be given longer than the rest** (`linger`): the legs into a roll, 0.13 s to the body's 0.1; the arms out
  of a stroke he rolls from, 0.24. The legs were at 0.17 first, with smaller kinks (worst 14 cm against 16), and he hung
  8 to 12 cm off the ground for two frames in the roll: `hurt-ground.js` showed it, no check of the feet did.
- **What moves a bone after the join says so** (`note`), so that the next join goes on from what was seen.

## Struck, thrown and rolling (22 December 2026)

Everything here is measured by `scripts/runs/hurt-felt.js` (presses, sides, jolts, a faint) and `hurt-ground.js` (how
high the lowest of his skin is through a roll, a fall and getting up). An agent cannot see motion: the fall and the
rise were looked at as 15 stills from the side.

| | Before | Now |
|---|---|---|
| Join out of a stagger, worst kink | 12.6 to 13 cm | 1.4 cm |
| Skid after a roll from standing | 1.02 m | 0.36 m |
| Skin through a roll: deepest under, highest over the ground | 10 cm, 13 cm | 6 cm, 3 cm |
| Skin at the deepest in a fall | 21 cm under the ground | 4 cm |
| A press in the first quarter second of a stagger, or in the middle of a roll | lost | kept |

- **Into an action and out of it are two lengths** (`FADE_IN`, `FADE_OUT`, heroAnimator.ts). A blow takes him in 0.06 s; he
  used to stand up from it in 0.06 s too.
- **They are shown for longer than they hold him.** The stagger was 0.42 s for a recording of a second, the roll 0.52 for one
  of 1.33. They are 0.72 and 0.64 now, and let him go early for whatever he asks (`OUT`, game.ts): the roll at 0.52 s, the
  stagger at 0.32 (a roll) or 0.40 (a strike, walking off). Running out of a roll later than that was tried: his feet were
  down by then and were dragged 104 cm in the next quarter second, against 50.
- **The roll's speed** goes from 6.6 m/s to 5 and, if nothing is asked, slows to a stop. Slowed more (to 4, then 1.2) he
  skidded less and his feet slid back under him: the recording's own feet want 5 to 6 m/s as they come down.
- **He hung in the air.** From the shoulders to the knees the roll was 8 to 13 cm off the ground, the fall up to 10, the rise up to 8.
  `scripts/motion/lower-hips.mjs` lets a move down by a curve, which is kept in its file (`lowered`), so it can be run again
  or taken off:

```bash
node scripts/motion/lower-hips.mjs "combat roll" "0.04:0 0.11:-2 0.21:1 0.33:-3.5 0.42:-3.5 0.49:4.5 0.54:10 0.60:11 0.70:10 0.80:9 0.86:6.5 0.93:-1 1.00:-1 1.13:1 1.20:5 1.26:7 1.34:6"
node scripts/motion/lower-hips.mjs "knocked out onto his back" "1.6:0 1.9:6 2.05:5.5 2.25:0.5 2.43:6 2.7:2 5:2"
node scripts/motion/lower-hips.mjs "get up from his back" "0:2 4.3:2 4.42:-1 4.49:-2.5 4.63:-3.5 4.75:-1.5 5:-1 5.07:2 5.15:7.5 5.25:7 5.4:4.5 5.58:1.3 5.7:0"
```

  Bake one of these again and its curve must be read and laid on again.
- **A hand went 10 cm into the ground in the roll**, pushed there by what keeps his arms out of his body. Leaving that out in a roll
  cured the hand and put a wrist 10 degrees past its range and a forearm 3 cm in the thigh; it is kept, and the hand is then
  lifted off the ground (`handsOffGround`).
- **A blow has a side.** From his left or right the two recorded reactions play (the head goes 50 cm to his left, or 17 to his right);
  from ahead and behind, the one that folds him over. It is chosen as the blow lands. The freeze begins 0.05 s after
  the blow, so that what is held is him struck and not him standing.
- **Knocked down, he falls and gets up by two recordings**, cut from `knocked out onto his back` (1.1 to 2.7 s) and
  `get up from his back` (4.3 to 5.9 s) by `MOVE_CUTS` in bakedMoves.ts: 0.85 s falling, 0.55 lying, 1.08 getting up. They are
  those loaded already for a move by key. Where the hips go over the ground is taken out of the moves and given to
  his body, so a wall stops him and he gets up where he fell. He turns to the blow as he falls, a quarter turn at most. Until
  the files are there he is tipped over about his heels as before.
- **What the animation check says of it:** the row "Knocked down and getting up" was right before and is wrong now. Curled up
  to rise, knees to his chest, 640 to 700 of his skin's triangles are crushed (limit 550; the roll's tuck was 669 and is wrong in the same way). (A
  forearm also went 6.5 cm through a thigh as he began to get up, mostly in the join; his arms are kept clear over the
  join now, and none does.) It did not see the old fall go 21 cm into the
  ground: it looks for limbs in things, not for the ground. Tried: sharing the back's bend, which is all in its lowest joint, among
  three: the end of the rise fell from 600 to 470, the tuck stayed at 740, and he hung in the air again; not kept. A
  recording of getting up by one side, without the tuck, would settle it. **Later the same day his skin's weights were fitted to
  these poses and the row's crushed skin is under the limit, the recording untouched** ([character-checks.md](character-checks.md#the-weights-fitted-to-his-own-poses-22-december-2026)).
  The row is still wrong for one frame: thrown from the end of a stagger, a forearm is 4 cm in his thigh as the fall begins. Over 12
  falls begun at different moments, sampled with one point of the limb in 24: 3.1 cm in every one, getting up, before; 1.5 or
  less in ten and 4 in two now. **That sampling missed the worst**: with five times the points a forearm passes 6 to 7 cm
  through a thigh for a frame or two as he gets up. `?verify` samples 120 points a limb now, so its rows are not to be set
  beside those from before this change.
- **A roll, a strike or a blow in the middle of a move** (lifting, setting down, a stretch) used to be mixed half and half with
  it. A roll begun as he let go of a log turned all of him about in one frame as it passed upside down: the feet by 70 cm.
  The move ends at once now, as it did for a knock-down; the join covers it. Random play found it (below).
- **His legs come into a stagger over 0.2 s** (`LEGS_INTO_HIT`), the rest of him in 0.06. Struck at a run they swapped over in
  three frames, a foot going 45 cm in one. Over one seed of random play: 23 jolts of a foot past 12 cm, the worst 24, before;
  11 and 15 at 0.2 s; 10 and 16 at both 0.3 and 0.42.

### Random play

`npm run play -- "?trials&blind" run=scripts/runs/random-play.js size=160x100` (`&seed=2`, `&n=60`, `&fps=30`, `&only=log`): keys, blows
and things used at random moments in random order, about 4.5 minutes, and every single-frame jolt of a hand, a foot or the
head past its limit, with the last presses before it. The planned checks play what their writer thought of. This found, on its first
two seeds, the roll above, which none of them had. What it still shows is feet, 12 to 15 cm, early in a blow and at the end
of a roll. Run two or three seeds after any change to the animator, the joins or what interrupts what.

### One press, one act

A press made while he cannot do it (in a strike, a roll, a stagger, the freeze of a blow; a roll also while he lies on the
ground) is kept until he can, and is then done once. The last press wins. Four presses of the attack in a roll are one strike.
A second press of the roll within 0.28 s is the same tap (0.12 at first: a real double tap is 0.15 to 0.25 s, and gave two rolls). A strike pressed on the ground is not kept: he would get up swinging
at nothing two seconds later; it takes back a roll asked for. A tool, a use and the shield are kept through a roll and a stagger too.
What was asked for is forgotten when a screen opens. A tap to move during a strike takes back a strike that was asked for, as before.

## Changing tools (22 December 2026)

`npm run play -- "?fair&blind" run=scripts/runs/tool-switch.js` (`&n=`, `&only=run`, `&fps=30`) draws the axe and puts it away standing,
walking and running, from many moments of the stride, and prints the middle, the ninetieth part and the worst of: a
wrist's change of movement in one frame (limit 6 cm), the tool's change of turning (15°) and how deep the tool is in him.

| Worst of 12 to 16 moments, before / after | wrist, cm | tool, degrees | tool in him, cm |
|---|---|---|---|
| Draw, standing | 6.1 / 2.2 | 21 / 7 | 1.6 / 2.1 |
| Put away, standing | 3.5 / 1.8 | 11 / 2 | 1.6 / 2.0 |
| Draw, walking | 7.5 / 3.6 | 20 / 7 | 5.3 / 3.8 |
| Put away, walking | 6.1 / 2.5 | 15 / 5 | 4.6 / 4.5 |
| Draw, running | 6.3 / 4.6 | 15 / 11 | 6.5 / 3.8 |
| Put away, running | 5.3 / 4.8 | 89 / 6 | 9.2 / 2.3 |

- **The tool turns, not the hand** (`hero/toolTurn.ts`). The axe hangs head down and is held head up. The wrist used to turn as
  far as it could toward that and the fingers made up the rest from where the hand had been a frame before, so every
  start and stop of the wrist showed in the blade. Now the tool's own turn is planned, from how the resting arm would
  hold it to how it hangs, all one way round, and set after the arm is posed. The hand only brings its fist in line with
  the handle.
- **Which way round is settled once**, as the hand sets off and again as it comes away, by which way the blade passes clear
  of him. Followed through the stride, the shorter way round changed in the middle (112° in a frame); taken always the
  shorter way, the blade swung through his back for some moments (10 cm).
- **The hand closes in on the hip over the last two fifths**, not the last fifth (7 cm in a frame), and passes 4 cm wide of the
  thigh, not 10, which held the elbow out like a wing.
- **A wrist turns to a grip at a pace** (`WRIST_PACE`): how much of its turn it gives back for the last centimetres could go from all
  to nothing between two frames (30° and back, and 8 cm of hand by it).
- It takes as long as it did. Running, at 30 frames a second the worst are 1.8 cm and 7°; at 120, 5.5 cm and 16° (once, drawing).
- **The left hand's 9 cm "as he starts to run with empty hands"** was not the start of a run (3.7 cm): the check had run him into
  something standing by the track. From 4.2 m/s to nothing between two frames, his swinging arm went with it. What his gait is
  shown now falls by 32 m/s² at most (`velocityToShow` in game.ts), faster than he ever stops by himself: 2.4 cm.

## Breath and weight (22 December 2026)

Standing, his chest turned by a degree and his shoulders by 0.1: carved. Letting go of the key, body, head and hands all
came to rest on the same frame. Eight seconds of running left no mark on him. What a body does by itself is now laid over
standing, walking and running in one place, `src/game/hero/bodyLife.ts`, after the arms are hung and before any reach, so a
hand that holds something is put back on it.

- **Breath**: chest, shoulders, neck and head, the last two a little late; given back at the upper arms, or a rising
  shoulder swings both hands 3 cm out.
- **Weight**: chest, head and arms each on a damped spring pushed by the body's changes of speed. It is solved, not
  stepped: at 30, 60 and 120 frames a second the hands follow the same course from a tenth or two of a second on. A tool
  in the hand halves that arm's swing.
- **Exertion**: the game's `breath` rises by running (0.62 after 8 s), a roll and a strike, as it did by chopping, and falls
  again in some 15 s. It goes to the animator as `AnimatorFrame.exertion`. The heave of a chopping man reads the same
  breath, eased on and off: 6° of lean used to go in one frame as he began to walk.
- **The lean** in starts and stops tells a run from a walk: 0.007 a m/s², from -0.13 to 0.16, eased at 10 a second. At
  0.012 stopped at 0.12 every start in the game asked for the same lean, and it came when the push was over.
- **The head** is on springs, the neck slower than the head. A glance began at 90° a second on its first frame and crept
  in; now 12, 33, 47, up to 68, and there in 0.53 s. The standing move's own look round is taken off while he looks at
  something, or the two added up.
- **Standing**, the pace of the idle wanders (0.65 to 1.35), so the shift of weight does not come round every 8 s like a
  clock. Only the idle: other loops keep even time.
- **Carrying**, he glances at half the angle, and the log follows 0.8 of his sway from side to side, late, at most 3 cm
  each way, only standing and once it has settled.

`npm run play -- "?fair&blind" run=scripts/runs/body-life.js size=160x100` gives the numbers; full in against full out,
and how far ahead of his hips the hands are each tenth of a second after a run stops (cm):

| | before | now |
|---|---|---|
| shoulder joint, rested; winded 0.7 | about 0 | 1.2; 3.8 |
| head, rested; winded 0.7 | about 0 | 1.7; 5.4 |
| right hand after the stop | 29 28 20 3 -1 -2 -2 -2 | 35 43 40 22 5 -5 -9 -7 -4 -1 1 |

A speed gone in one frame (a run into a wall) reaches the springs over the next few, at 25 m/s²: cut to one frame's worth, his arms
swung 6.4° at 30 frames a second, 3.2 at 60, 1.6 at 120; now 30 at each. (The stop is measured on open ground: by the start he brushed
something just before it, and half his speed was gone already.)

`npm run play -- "?trials&blind" run=scripts/runs/log-sway.js size=160x100`, 12 s with the log: it moves 5 cm with a
chest that moves 4.5, where it hung still (0.05) over hips that slid 5; palms 4.7 cm from its ends (4.9 without the
follow). `log-contact.js` and `log-sweep.js` (quick and nudged) come out as before.

**It must be dropped at once** when a strike, a roll, a blow or a baked move takes the body: the inertial join then takes
up what it was adding. Faded out over an eighth of a second, it went on moving the arms under the new move, and a
strike from standing kinked 6.0 cm for 2.1. Its springs are stilled too, or an old swing comes back after a strike.

`joins.js` with this and the feet's new hold (docs/gait-reference.md): mean kink 5.9 cm, 12.2 before; worst 13.2, 32.4
before. Strike from standing 2.1, as before. Worse in that one run: a strike from a run (4.7 to 11.3) and the roll (9.1 and
9.7 to 12); over eight moments of the stride each (`gait-suite.js`) they are level.

**A turn of nothing moved the arm.** The first version turned its bones with `rotateBoneWorld` (`ik.ts`) and the animation
check found the axe hand jumping. Any turn did it, one of a thousandth of a degree too: his hips and chest are scaled, so
the bones under them are skewed in the world, and reading a bone's turn there and putting it back moved the upper arm
by up to 4.8°. The axe then went into his thigh and was pushed out in one frame. `bodyLife` now lays the turn on the
bone's own rotation. Taking an apple with the axe in the other hand, from 24 moments, a hand's worst jolt: 4.2 cm with the
first version, 2.2 now, 2.6 without any of this. `rotateBoneWorld` itself was put right the same way
afterwards, for every layer: worst kink in `joins.js` 12.4 to 11.2 cm, a walk's slide 1.9 to 2.6 and its usual 1.3 to 0.9, the aimed strike
as before (14 of 31).

`check=verify`: 16 of 29, the same 16 as before; the numbers within them go up and down with the moment of the stride at which
each begins (the same scenario after other ones gives another number, in the old version too). Better: the axe no longer
in his thigh as it is drawn standing, nor the hand over the ground as he picks up from it (9.6 cm, now 7.8). Worse: his left hand
moves 9.6 cm in a frame as he starts to run, and 12.6 (10.2) as he takes the apple; the axe 5.6 cm in his shin as he draws it
running (7.6 and 4.7 before, in other orders of the scenarios); a forearm 3.0 cm in his thigh as a chop begins (2.9 before, likewise).

Tried and not kept: the head leading into a turn. The body turns a quarter in 0.25 s and the lead reached 5° when he was two
thirds round, so the head swung after the turn. Not made: a stretch or a look at his hand when left standing long: it
would begin a move nobody asked for, and is the owner's to decide.

A trap in the checks: `check:uses` leaves some logs in every version (a palm 5.2 to 6.4 cm from its end: 48 of 65 taken before,
50 of 65 now, animals held still), and its slime hops about on the game's own chance, so two versions can only be set
beside each other with the animals stilled (then 24 of 24 slimes in both).

## Standing: ready, hurt, and with nothing to do (22 December 2026)

A boar scraping the ground at him, 15 health left, or five minutes at the yard's gate: he stood the same way in all three,
and with an angry animal at his side he looked at whatever moved, or where the camera looked. Three small parts, each its
own file, each off by one constant (`?bearing=0` turns off the first two, to compare):

- **What he watches** (`src/game/hero/attention.ts`): an angry animal (`mood` angry, within 8 m, let go at 10; another takes
  over only when 1.2 m nearer) before anything else, with the whole turn of the head; then what he has just struck, for
  1.8 s; then what was there before (a thing in reach, something alive and moving), and, going by, a glance of 0.8 to 1.4 s
  at a thing or an animal 1.4 to 6 m off and 11 to 63° round, the same one not again for 25 s.
- **How he bears himself** (`src/game/hero/bearing.ts`). **Ready**: his standing goes 42% of the way to "axe ready" below the waist
  and 60% above it with the axe (all of that recording is a deep lunge, and he stands upright). Bare hands take 30%
  of it above the waist, and both fists come up by two resting reaches in the torso's space. He turns to face the animal,
  4 radians a second, stepping round. On in 0.4 s (83%), off in about 1.5 after a wait of 1.2. **Hurt**: from 55% of his health down
  to 15%, up to 0.07 of crouch and 10° of bend (at 0.05 and 4° a film showed nothing at all), and the breath deeper by 1.1 and slower by a quarter (`bodyLife.ts`).
- **With nothing to do** (`src/game/hero/restless.ts`): after 20 to 35 s with nothing pressed, one of his small acts
  (seven since 23 December 2026: [acts.md](acts.md)), never the same twice running, then every 35 to 70 s. Not with anything in his hands, in water, hurt, with an animal within 5 m, in a book or the reader,
  in the checks, or in scripted play unless `&restless` asks. Any press ends it in that frame (`HeroAnimator.giveUp`), the body
  coming down by inertia over 0.35 s while the legs already go.

`npm run play -- "?fair&blind&restless" run=scripts/runs/bearing.js size=160x100` (1.5 minutes; `&pics` with `size=360x480` for the
sheet of poses), 8 moments of each. The kink at the join (cm, the usual and the most) and the frames from press to answer:

| | fists, no animal | fists, ready | axe, no animal | axe, ready |
|---|---|---|---|---|
| strike | 4.8, 4.8; 1 | 4.8, 4.8; 1 | 1.1, 1.2; 1 | 1.2, 1.2; 1 |
| roll | 9.6, 9.8; 1 | 9.2, 9.5; 1 | 9.7, 9.7; 1 | 10.8, 11.0; 1 |
| walk | 4.7, 5.9; 2 | 5.6, 5.9; 2 | 4.6, 4.6; 2 | 3.4, 3.5; 2 |
| run | 5.1, 5.1; 1 | 5.2, 5.2; 1 | 5.1, 5.1; 1 | 5.0, 5.0; 1 |

Making ready 1.3 to 1.6 usual, 2.3 most; letting it go 1.3 to 1.4, 2.4 most; no hand in the body. Badly hurt, a strike and a walk
as when whole. Out of an act of his own: to a walk 4.9 to 5.0 (5.3 most), to a roll 8.8 to 8.9 (10.9), to a strike 6.3 (6.4: from
standing it is 4.8, and here an arm may be over his head); the answer as quick as from standing. A strike with the axe and back to the
ready stance is 2.9 (3.1) for 2.3 back to plain standing.

`npm run play -- "?fair&blind" run=scripts/runs/attention.js size=160x100`, with the animals' own minds: each struck once from six sides.
Before, his face came onto the boar in 3 of 6 and stayed on it 43 to 100% of the time; onto the slime in 4 of 6. Now in all
twelve, in 0.02 to 0.15 s but for one of 0.88 (from furthest round), and then 89 to 100%. The head's top speed is 282° a second, as for a
thing in use (276, body-life.js); 137 for a glance going by (83 before, when there were none). Ready by the same share each tenth of a
second at 30, 60 and 120 frames.

Worth knowing:

- **What he faces is what he strikes.** Turned to an angry slime by himself, a press that before struck the air behind him
  now finds the slime, and with it the short dash there is to any animal (strike-input.js, "axe at nothing": begun after 0.15 s
  for 0.03; with the turn held off, 0.03 again). So too a roll with no way held goes the way he now faces. `TURN.speed` 0 in
  `bearing.ts` leaves him as he stood.
- His hands were first held open, high and close together, with fingers up: a man warding off a bee. Closed, further apart and
  at the chest they read as a guard. No number showed it; the pictures did.
- **A roll with no way held, near an angry animal, goes to its side** (it went through the boar and ended 0.1 to 0.2 m from it; 5.7 now).
- **The tool changed with the fists up** jumped a hand 45 cm: the guard's own spring let go at once. 6 cm now.
- An animal once looked at was watched by a clock of 1/60 s a frame: twice as long at 30 frames a second. It goes by time now.
- **A hand to his side when hurt** was left out: he can be walking off again at any moment, and it would want a pose made for it.
- **Blocking** is not in play. `canBlock` is only true in the `combat` stance, that is with the sword, which he does not have, and
  a blow is taken in full whether he blocks or not (`takeBlow` does not ask). "axe block" and "axe block hit" are baked and waiting;
  whether he may block with an axe or bare hands, and what that takes off a blow, is a rule of the game for the owner to set.
