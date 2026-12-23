# Making a move for the hero: the guide

Written 16 December 2026. **Work in progress**: the main points are here, and the record of how they were found,
round by round with every number, is [hero-moves.md](hero-moves.md). Read
[posing-without-clips.md](posing-without-clips.md) first: every move is made with the pose lab.

## The idea in one paragraph

**His small acts (a stretch, a hand to his chin) are the exception: written as curves, by [acts.md](acts.md).**

No other move is recorded or keyed by hand. A move is **wishes in time** (where the feet go, where a hand goes, what it
takes hold of), the pose lab's solver turns each into a pose, and its **rules judge every frame**: joint ranges,
reach, balance, strength, a **stress cap**, no limb inside his body, no arm inside what he holds, no skin in the
ground. Only then is the move **baked**: every bone's turn in every frame is kept as a clip, and the game plays the
clip as it was baked.

## The steps

1. **Write the move.** A stride or a rest that loops goes in `src/game/labs/moveBook.ts`, as a pose for each moment. An
   action goes in `buildMore` in `src/game/labs/poseLab.ts`, as a few keys, each a solved pose: `takeHold` sends hands to
   grips with the body following; `keyNow` keeps the pose as a key; things are put in the world, on a bone or in a
   palm with `attach`. Describe the thing (its shape and where it is), not the hand.
2. **Rehearse it** in the lab: `__POSE__.rehearse(name)`. Every key's note says the most stressed joint and, when a
   hand falls short, which rule stopped it. Read that before moving anything.
3. **Bake it**: `__POSE__.bake(name)`, or every move with
   `npm run play -- "?pose" run=scripts/runs/bake-moves.js`. The check that comes with it must read **no frame
   broken**, **most stress under the cap**, and nothing in the skin.
4. **Look at it**: http://localhost:5173/?stage plays it on his real body; `__STAGE__.film(scene)` records it.
5. **Put it in the game** by the one rule in [baked-uses.md](baked-uses.md) (a line in `BAKED_USES`, then
   `npm run check:uses`); `src/game/hero/bakedMoves.ts`, `game.ts`: the walk, run and stand replace the file's own by
   name; the log lift and set-down replace `lift` and `put_down`; the rest are tried by key (`TRY_KEYS`).
6. **Measure it in the game**, not only on the stage: the game lays its own layers over clips, and the stage hides
   them. `scripts/runs/gait-fidelity.js` for a walk or run; `scripts/runs/log-contact.js` for taking a thing;
   `check=verify` and `check=moves` as for any change.

## The caps

A cap is how relaxed a move looks, set per move: **40%** for standing at rest, **70%** for walking and taking small
things, **80%** for running and for lifting from the ground or getting down to it. Never raise a cap to make a move
pass without saying so; find what gives in a real body first.

## What must be true of every move

- **Nothing is taken that is not touched.** A hand that stops short is a fault to fix, not a gap to hide: the game
  gives the log only if both palms are within 4 cm of its end faces. When he arrives a little off, the move is held
  at the touch while he puts it right (the log slid by the hand on its face, or a shuffle), as a person would.
- **No arm inside what he holds, no limb inside him.** Measured on the real skin, not only on points of the bones.
- **The thing must be the game's thing.** Make it in the lab at the size the game has it (the lab's log was 0.62 m,
  the game's 0.67: his hands were inside it).
- **What the game shows is what was baked.** While a baked move plays, the animator does not lay its own layers on
  it (`HeroAnimator.asBaked`); a walk that is baked keeps its own arms (`useBakedLocomotion`).

## The lessons that cost most

1. **Measure his body before choosing any number.** He is 1.65 m with short legs (hip joint 0.66 m up): a man's
   stride asked past his hip's range. His steps are short and quick.
2. **A person moves the whole body.** The first walk bobbed on bent knees with the shoulders still, and read as
   "only the knees moving". A walk needs the standing knee near straight, the pelvis and shoulders turning against
   each other, and the arms swinging: give each a number and check it (the gait comparison).
3. **Two good poses do not make a good move between them.** Solve places on the way: a hand from a bush to the
   mouth went through the chest; from the ground to the knee, through the thigh.
4. **A free hand needs somewhere to be.** Left hanging as he crouches it goes into the thigh, and a limb touching
   the body freezes every later move. Lay it on the thigh and let it slide down to the knee as he goes down.
5. **A hand on his own body may rest on it** (`Pose.rests`, 2 cm of give); every other limb is kept out.
6. **When a hand stops short, read what stopped it** in the key's note. Three rounds were spent moving targets
   before reading that a forearm 0.0 cm inside the waist was refusing every move.
7. **A change of what the hands do is `put`, not `move`**: moved, the rules stop it half way with the hand still
   aimed at its old grip.
8. **The front of his head is his fringe, not his nose**: things are found on the mesh by what they are, not by the
   furthest point.
9. **A key he only passes through is `through`**: otherwise he stops at it, and a move of many keys reads as
   robotic (the log lift stopped 8 times). A stretch of `through` keys is timed as one movement with one ease
   (`STRETCH_EASE`): quick to start, slow into where he stops. Count the stops with `node scripts/motion/stops.mjs`.
10. **Measure a thing on its own shape, in its own frame.** A box of it in the world is bigger when it lies askew:
   the log was refused at every angle but 0° and 90°. Try a take with `scripts/runs/log-sweep.js`, not one log lying
   square.
11. **The game changes what it plays.** Arm swing, straightening, arm clearing, hand shapes and its own idea of where
   a carried thing goes all changed the baked moves until they were measured in the game and turned off.

## Not done yet

- **Sitting down and getting up** go over their cap for a third of a second as he rocks back (a hip at 83–98%).
  A hand on the ground to lower himself wants an arm that takes weight, which the lab does not have yet.
- **The berry stops 6 cm before his lips** and he leans in to it: the rules' shape of his head is an oval rounder
  than his face. A face shape from the real skin would let the fingers reach.
- **Most actions are tried by key, not yet part of play**: they need hooks to real bushes, rabbits, slimes and the
  axe he carries. Placing a log into the wall still uses the old grip.
- **The game's walk slides 4 cm a step in `check=moves`** (the old clip 2), and at the game's 1.6 m/s his short legs
  take 188 steps a minute. A slower walk speed would look less hurried.
- **The lab's and the game's counts of skin in a held thing differ** (0.8 against 2 cm): they should be one measure.
- **His face cannot move**: see the proposal at the end of [hero-moves.md](hero-moves.md#his-face-a-proposal).

## Where things are

| | |
|---|---|
| Strides and the rest | `src/game/labs/moveBook.ts` |
| Actions, things, baking, the skin-in-things count | `src/game/labs/poseLab.ts` (`buildMore`, `bake`) |
| The body, its rules (`things`, `rests`, `onSurface`, `inBody`) | `src/game/labs/poseRig.ts` |
| Baked moves | `public/assets/hero/moves/` (`index.json` has each one's check) |
| Playing them in the game | `src/game/hero/bakedMoves.ts`, `game.ts`, `heroAnimator.ts` (`asBaked`, `perform` with `keep`) |
| The filming stage | `src/game/labs/moveStage.ts`, http://localhost:5173/?stage |
| Run files | `scripts/runs/bake-moves.js`, `bake-log.js`, `log-sweep.js`, `scripts/motion/stops.mjs`, `film-moves.js`, `gait-fidelity.js`, `gait-baked.js`, `gait-sweep.js`, `log-contact.js` |
| Trying them in play | keys 6, 7, 8 berries; 9 the axe; 0 sit; Y the slime; U the rabbit; I stretch; O look at his hand; E a log |
