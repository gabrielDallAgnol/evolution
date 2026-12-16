# The hero's moves, made in the pose lab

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
| stretch | 4.6 | 70% | 69% | 0 | arms forward, up, onto his toes, down |
| look at his hand | 3.1 | 70% | 18% | 0 | |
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
| Strides and the rest, as poses in time | `src/game/moveBook.ts` |
| The actions, the things in them, and baking | `src/game/poseLab.ts` (`buildMore`, `bake`) |
| Baked moves | `public/assets/hero/moves/*.json`, `index.json` |
| Playing them in the game | `src/game/bakedMoves.ts`; the walk, run and stand replace the file's own (`?oldmoves` keeps the old) |
| The stage that films them | http://localhost:5173/?stage, `src/game/moveStage.ts` |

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
shape keys. Nothing can move it: no blink, no smile, no mouth that opens to eat. Faking it (painting lids over the
texture at run time) would look like a trick close up, which is where a face is seen.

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
