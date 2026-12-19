# The stress stage: one interaction from many places

Built 15 December 2026, because the lift was judged, round after round, on one log lying square at the hero's feet.

```bash
npm run stress -- lift
```

```bash
npm run stress -- pick
```

The hero and one thing, alone on a bare floor (`src/game/labs/stress.ts`). For each case the thing is put at a height (on
a post if off the ground) and turned, the hero is put down somewhere round it, E is pressed, and the game's own
code does the rest. While he acts he is measured on his real skin with the animation check's probes, and a picture
is taken from his working side at the moment he takes hold. A lift is followed by putting the thing down again.

| It gives | Where |
|---|---|
| A table: each case `ok`, `odd` or `BROKEN`, with its numbers | printed |
| Every case at the moment of taking, in one picture | `scratch/shots/stress_<use>_take__sheet.jpg` (and `_down_` for a lift) |
| The rows | `scratch/stress/<use>.json` |

`film=h11_from0` also films that case all through; `only=h30` keeps the cases whose names begin so; `clips` tries
the recorded uses. With another session playing: `PLAY_PORT=5191 npm run stress -- lift`.

The cases now (`casesFor`): a log at 0.11, 0.3, 0.5 and 0.75 m, come to from four sides, and once lying askew and
once with the hero already at it; a small thing at seven heights from 0.09 to 1.5 m, from two sides.

**BROKEN** is a limit of the body (`bodyModel.ts`): a limb more than 2 cm inside it, more than 550 skin triangles
crushed, a joint past its range, a hand that missed, a use that did not end as it should. **odd** is what does not
read as a person, as far as it has a number (`LOOKS` in stress.ts): the trunk past 60° from upright, the head under
the hips, a hand that jolts more than 6 cm in a frame, a hand drawn more than 12 cm from a recorded movement.
`LOOKS` are the first guesses of 15 December: change them as the owner's eye says.

## What its first run found

Lifting, 18 cases and their putting down: **none clean**, 20 parts broken and 16 odd.

| Log at | Trunk at the taking | Limb inside the body |
|---|---|---|
| 0.11 m (the ground) | 75° to 77° | 2.0 to 3.6 cm |
| 0.3 m (the knee) | 63° | 2.5 to 3.4 cm, a forearm in a thigh |
| 0.5 m | 56° | 5.6 to 6.1 cm |
| 0.75 m (the waist) | 34° | 0 to 5.0 cm, by which side he came from |

- **He squats and folds as much for a log at his knees as for one on the ground.** His build asks for 53° at the
  ground (docs/clip-workshop.md) and far less higher up: at 0.5 m his shoulders need come down only 24 cm, which the
  knees alone can do. The posture is planned too low and too bent at every height above the ground.
- **A forearm goes into a thigh at every height**, the waist included: it is how the arms go down, not how far.
- **Which side he comes from changes the result** at the waist (0 to 5 cm): the taking depends on how he arrived.
- **Putting down after a lift from a post**: the hand jolts 11 to 19 cm in a frame.

Picking up a small thing, 16 cases: 4 clean (at 0.3 and 0.5 m), 2 broken (at 0.75 m the hand is 11 to 12 cm off
and the thing is not taken; the post here is thinner than the trial stump, so look before believing it), the ground
at 61° to 64°. In the pictures he squats right down for a thing at 0.3 m.

## The posture rebuilt on it (15 December 2026)

What changed, each judged by a run of the stage:

1. **The squat and the bend measured** (`scripts/stress/posture-map.js`, kept as `POSTURE_MAP` in `bodyModel.ts`):
   the squat alone brings the shoulders straight down to 0.61 m with the trunk upright, for about 330 skin triangles
   at any depth and nothing inside the body. The old slope by height bent the back first.
2. **`planReach`** (`interaction.ts`): every squat and bend tried, standing as near as the knees allow, and the
   easiest from which the wrists reach taken. Used for lifting, putting down and picking up below 1.2 m.
   `?oldposture` gives the old slope back, to compare.
3. **The chest goes after the hands only a little** (0.3 of its range, and only as they come in): going after them
   all the way while the knees were still bending, it tipped him to 54° on the way down to a log he takes at 33°.
4. **The hands leave the sides at once and go out wide of the knees** (0.24 m past the ends at the most), coming in
   onto the ends at the last. Left hanging, the thighs came up into the forearms 0.4 s in (2.3 to 3.8 cm); sent
   straight to the ends, they went through the knees (4.5 to 5.9 cm); at 0.14 m wide the ground still broke.

| | Before | After |
|---|---|---|
| Lifting, 36 parts: ok / odd / broken | 0 / 16 / 20 | 14 / 21 / 1 |
| Trunk at the ground, the knee, the thigh, the waist | 76°, 63°, 56°, 34° | 61°, 38°, 33°, 35° |
| A limb inside the body, lifting from the ground | 2.0 to 3.6 cm | 0 to 1.5 cm |
| The hand's jolt putting down after a lift from a post | 11 to 19 cm | 1.6 cm |
| Picking up, 16 parts: ok / odd / broken | 4 / 10 / 2 | 12 / 3 / 1 |
| Trunk picking up at 0.3 m, 0.5 m | 51°, 30° | 37°, 22° |

What is left:

- **Every lift from the ground and every putting down is still `odd`**: the trunk at 61° to 62° against a mark of
  60°. His build asks for about 55° there (docs/clip-workshop.md); the mark is a guess.
- **A log lying askew** (40°): a forearm 7.3 cm in the head 0.3 s after he takes it, as it is turned square in his
  arms. It was 3.6 cm before.
- **Picking up from the ground with the hero already at it**: a forearm 2.5 cm in a leg at 0.25 s.
- **Tried and undone**: making the full squat (down on the knees) a last resort: no better for the forearms, and 9°
  more tip at knee height. Planning reaches above the shoulders: he leant in under the shelf and missed by 12 cm.

The whole animation check, old posture against new (`npm run play -- "?oldposture" check=verify`): 13 scenarios
with something wrong against 14. New with the plan: 571 skin triangles (limit 550) picking up from waist height
with a tool in the other hand; a hand's jolt of 6.0 cm drinking (the limit is 6) and of 11.7 cm walking into a tree,
neither of which uses the plan, so they come from where the scenario before left him. The shin 23 cm in the stump
in that picking up was there before.

## Not on the stage yet

Eating (fruit is on bushes, not a thing that can be moved), drinking, the bench, carrying into the house, anything
with a creature, sloping ground, a tool in the hand. A new interaction should be added to `casesFor` and to
`StressStage` in the change that makes it.
