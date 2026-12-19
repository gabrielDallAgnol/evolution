# The clip workshop: fitting a recording to the hero's own body

Begun 15 December 2026. **It runs and measures; it has not yet made a lift that is good.** Read "What it found"
before building on it.

## Why

A recording put on the hero joint for joint keeps the actor's turns, not where his hands were. The hero's arms are
shorter and his legs thicker, so the same squat puts a forearm in a shin and folds the skin of the hips into itself.
Mending that while the game plays (a reach, the chest following the reach, the arms kept clear of the body) meant
three things correcting one another every frame: docs/animation-pipeline.md, fourth round.

The workshop does the fitting once, before the game, as a recording is put on a robot of another build: describe
the body, mark the movement, and search for the movement nearest the recording that keeps every limit.

## The pieces

| Piece | Where |
|---|---|
| The body described once: its limits, and where a thing held in both arms is | `src/game/hero/bodyModel.ts`. The animation check reads its limits from here |
| The fitter | `src/game/hero/clipFit.ts` (`LiftFitter`) |
| Run it | `npm run fit:lift` (with another session playing: `PLAY_PORT=5191 npm run fit:lift`) |
| What it gives | the fit and its report, printed; a film, `scratch/shots/fit_lift__sheet.jpg`; the clip, `public/assets/hero/clips/lift.json` |
| A run file keeping a file | `saves[path] = text` in any `run=` file, under `scratch/` or `public/assets/hero/clips/` only |

The body is measured on its own skin, by the animation check's probes (`BodyProbe`, `JointProbe`, `SkinStrain`),
not on capsules. Outside solvers (MuJoCo and what is built on it) were considered and not installed: they cannot
see skin folding into itself, and that is the limit that fails.

What the fitter may change, about the moment of taking: how much of the recorded squat to take; more bend of the
back; how far off to stand; the hips lower, further back, tipped forward (feet kept planted by the legs); the collar
bones; the knees swung out; the heels lifted; how far the hands bow out on the way down; the elbows swung out. The
hands go by one path of least jerk to the marks, and the thing by one from the ground to the chest. The cost is how
far all that is from the recording, and, at seven moments, every limit broken. The search is by steps one at a time
and then by chance (the same chance each time), from two starting postures: about 500 fits in 3 minutes.

`window.fitOnly = true; window.fitStart = {...}` in a run file before it measures and films one fit without
searching (7 s). `window.fitBase = 'lift_kneel'` fits the lift from one knee; the default is the squat recording.

## What it found (the numbers)

For a log lying on the ground, taken by its ends:

| | Skin crushed (limit 550) | Limb inside the body (limit 2 cm) | Looks |
|---|---|---|---|
| The squat recording as it is ("Lifting Object") | 621 | 8.1 cm, forearm in thigh | a deep fold over the log |
| The same, fitted, starting from it | 613 | 4.3 cm | the same |
| The same, fitted, starting on the balls of the feet | 586 | 8.4 cm, forearm past the head on the way up | **worse: folded into a ball, face on the ground** |
| The one-knee kneel recording as it is | 485 (428 held still) | 3.0 cm | upright |
| The kneel, fitted | 570 | 6.8 cm, wrists 9 cm short | not filmed |
| The game's computed lift (no recording) | 428 | 2.4 cm | stiff, but a body |

What that says:

- **The hero's build is the difficulty, not the join.** His arm is about 0.44 m; the ends of a log on the ground are
  0.09 to 0.16 m up; so his shoulders must come down to about half a metre. No recording of an adult does that
  without folding, and the computed lift does it by going right down on the balls of the feet (hips 0.25 m up,
  knees 0.14 m, trunk 60° forward).
- **The search keeps limits; it does not know what looks like a person.** Given the heels and a lower drop it found
  a posture with less skin crushed and his face on the ground. The cost has no term for the head staying up, for
  how far the trunk tips, or for balance beyond "the neck not far past the toes". It needs them before its fits
  are worth filming.
- **Tried and not enough**: the knees swung out or in (626 to 597); bending the back as far as allowed (the crushed
  skin moves from the hips to the back); starting from the recording (the search never leaves it).
- **The kneel is the better recording for this body** as it stands, but joined straight into standing up it is
  never held at the bottom, and its contact moment was taken as the lowest hand, which is not when he is lowest.

## The hero's build, measured, and what it means for anything on the ground

`measureSegments` in `bodyModel.ts`, on the hero's file:

| | Hero | A grown person of his height (1.65 m) |
|---|---|---|
| Shoulder to wrist | 0.38 m | 0.55 m |
| Hip to ankle | 0.58 m | 0.81 m |
| Hip joints to shoulders | 0.48 m | 0.48 m |
| Wrists, standing | 10 cm **above** the hip joints | about 6 cm below them |
| Head, neck to crown | 0.47 m | 0.30 m |

His arms and legs are short and his trunk is a grown person's: arms to legs is ordinary (0.66; a person's is about
0.68), arms to trunk is not (0.79 against 1.15).

So, for both hands on something on the ground (wrists 0.16 m up at the highest): in the deepest squat his hips are
0.25 m up, and his shoulders must be no higher than 0.16 + 0.38 = 0.54 m, which with a trunk of 0.48 m means
**tipped at least 53° forward, arms hanging straight down**. A grown person needs about 10°. That is why every
version folds him over the log, recorded, fitted or computed (the computed lift is at 60°), and why the fitter,
told to keep the trunk under 50°, came back 6 cm short of the log with 628 skin triangles crushed and a shin 4.7 cm
in an upper arm.

**Tried on 15 December and undone**: the computed lift given the order and pace of the recording (the back bending
first and most halfway down, the legs pushing first on the way up, 0.8 s down and 1.05 s up, the log coming up
with the legs). The bottom pose is the same fold, since the reach decides it, not the timing; and the check went
from a forearm 2.4 cm in a shin to 4.3 cm. The curves are in the git history of `interaction.ts` if wanted
(`LIFT_ORDER`), with where they were read from.

What follows from the build:

- With the hands at knee height or above (about 0.3 m), the trunk need tip only about 35°, and recordings fit.
  Eating, carrying, the bench and tools are all there.
- Below that, he folds. Either the fold is accepted as how he is, or the thing is brought up first (a log tipped
  onto its end, a thing on a stump), or his arms are drawn longer: at 0.46 m to the wrist the least tip is 40°.

## What would come next (not done)

1. Terms in the cost for looking like a person: head above the shoulders, trunk no further forward than the
   computed lift's 60°, weight over the feet.
2. The kneel held at the bottom for the take (`kneel_idle`), and its taking moment given, not found.
3. The game playing a fitted clip: the stand-off from the file's `ahead`, the thing moved by the file's `thing`
   path, the hands drawn only the last centimetres.
4. Or change what is asked of him: a log stood on its end first, so that the hands never go below the knees.
