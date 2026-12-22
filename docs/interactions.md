# Interactions: taking, holding and using things

How the hero reaches for a thing, takes it, and does something with it, and how to add a new one. The code is
[src/game/hero/interaction.ts](../src/game/hero/interaction.ts); game.ts runs it (`interact`).

## Why it is built this way

Until 15 December 2026 each use (eating, drinking, lifting) was a hand-written curve in game.ts, and every thing
below the knee was reached with the same squat: crouch 0.95, bent forward 0.62 rad, whatever it weighed. Two
things came of that:

- **The body looked like clay.** A full squat with the back bent too folds the hips, the thighs and the belly all
  at once. Most of it was the skin weights (see "The skin in a crouch" in
  [character-checks.md](character-checks.md)), but the posture asked the most of them that any posture could.
- **Each new thing to use meant new code**, with its own timing and its own ways of being wrong (the cupped hand
  came up palm back at the face when drinking, and covered it).

## The parts

| Part | What it decides | Where |
|---|---|---|
| Mass | What a thing weighs: its own `mass`, or by kind (`MASS`): fruit 0.05 kg, a handful of water 0.15, the test log 16, a door 18 | `massOf`, `MASS` |
| Strength | What the hero lifts from the ground with both hands without straining: 30 kg. One hand is 0.55 of that | `HERO_STRENGTH`, `effort` |
| Effort | mass ÷ strength. 0 is nothing, 1 is as much as is easy | `effort` |
| Posture | How the body goes down to a height: light things with the knees part bent and a bend at the hips, heavy ones with the legs and a straight back | `planPosture`, `LIGHT`, `HEAVY` |
| Time | A use takes longer the heavier the thing: × (1 + 0.6 × effort), up to effort 2 | `useSeconds` |
| Hand paths | Between key poses the hand goes nearly straight, at minimum-jerk pace (it eases off and eases in, quickest in the middle), as people's hands do. A key can bow its stretch out to the hand's side (`bow`) where a straight line would go through the body | `arc`, `minJerk` |
| Key poses | Where the hand is, which way its palm faces and how its fingers are shaped, at moments of the use; and how far down the body is | `InteractionDef`, `poseAt` |

The animator keeps the rest: it bends the body further if a hand still cannot reach, keeps the joints in range,
and keeps the arms out of the body (heroAnimator.ts).

## A use as key poses

```ts
export const EAT: InteractionDef = {
  seconds: 3.2,
  contact: 0.2,          // when the hand closes on the fruit
  bow: 0.55,             // how far the path bows out, per metre
  hand: [
    { at: 0,    anchor: 'rest',  pose: 'relaxed', weight: 0 },
    { at: 0.17, anchor: 'thing', offset: [-0.07, 0, 0], palm: [1, 0, 0], pose: 'open',  weight: 1 },
    { at: 0.21, anchor: 'thing', offset: [-0.07, 0.01, 0], palm: [1, 0, 0], pose: 'pinch', weight: 1 },
    { at: 0.38, anchor: 'mouth', offset: [0.05, -0.08, 0.02], palm: [-1, 0.35, 0.3], pose: 'pinch', weight: 1 },
    ...
  ],
  // the hand sets off first, and the body follows it down
  posture: [{ at: 0, down: 0 }, { at: 0.09, down: 0 }, { at: 0.21, down: 1 }, { at: 0.23, down: 1 }, { at: 0.38, down: 0 }],
  events: [{ at: 0.58, name: 'swallow' }],
};
```

- `anchor` is what the key is placed on: `thing` (the point the hand goes to), `mouth`, or `rest` (where the
  clips have the hand; with weight 0 the clip has the hand back).
- `offset` and `palm` are in the hero's own frame as he faces the thing: **ahead, up, out** (out is toward the
  side of the hand in use, so one definition serves either hand).
- `pose` is one of the finger shapes in `HAND_POSES` (heroAnimator.ts): open, relaxed, cradle, grip, fist, pinch.
- `posture.down` is how much of the planned posture the body is in, and `bend` how much of its forward bend.
- `events` are reported once each as the use passes them; game.ts turns them into sounds, splashes, swallowing.

## What makes a use look natural, and how to tell

Written after eating from a bush was measured and redone (15 December 2026), and the owner still found it
"moving the hands far too much". Each rule below is something that went wrong, found with
`npm run play -- "?trials" run=scripts/runs/motion.js` (src/game/labs/motionMeasure.ts), which prints the hand's
path, how many pushes of speed it makes, how many degrees each joint turned, and how far apart the joints start,
and films the use from the side of the working hand.

| Rule | What went wrong without it | Eating: before → after |
|---|---|---|
| **Hold the hand from start to end** (weight 1, with `rest` keys at both ends, where the hand already is). | The hold faded in while the hand moved: the two blends made a looping path, 2.25 times the straight line. | reach 2.25 → 1.0 times the straight line |
| **Ask the palm to turn as little as will do, and say where the fingers point** (`fingers`). | Palms facing four ways spun the wrist 878° in 2.9 s. With the fingers left to point up, the hand picking a berry stood upright, palm out, like a sign to stop. | wrist 878° → 313° (standing still: 61°) |
| **A palm and fingers together are a grip**: the forearm rolls for it and the elbow is placed for it (heroAnimator.ts, `reachWith`). | Turned at the wrist alone, the fingers could not come up to the lips: the berry stopped 18 cm short. | berry 18 → 6 cm from the mouth |
| **At rest, let go of the hand's turn** (`turn: 0`), and change the turn and the head early in each stretch, not at the hand's pace. | A turn asked for at rest bent the wrist down; the head stayed bowed over a hand going down, so the face slid over it; the hand went down held out palm up. | gone in the film |
| **Keep the arm out of the body in the plan, not by the animator's correction.** Take a thing in front from the hand's own side of it (`SIDE`), stand at arm's length. | The elbow went 13 cm into the chest; the animator pushed the arm clear late, and the hand wobbled 9 cm off its path. Standing nearer (0.7 and 0.85 of arm's length) folded the elbow into the ribs. | hand off its path 9.0 → 4.8 cm |
| **The body meets the hand.** Lean in with the reach, at the hand's pace; at the mouth the head comes down to the food. | The arm did everything; the spine turned 32° in all. | |

All of it: hand path 183 → 115 cm, top speed 3.0 → 1.2 m/s, every joint's turning added up 1,708° → 1,064°.

Still not right: at the mouth the forearm passes under the hair, 3.9 cm into the head by the animation
check's count (it does not show from close by); moving the hand clear of it leaves the berry 9 cm from the
lips. And the free hand moves 23 cm, which nothing asks it to.

## Adding a new thing to take or use

1. Give the thing a `mass` (on its `Usable`), or a kind with a mass in `MASS`.
2. Write its `InteractionDef` next to `EAT` and `DRINK`: where the hand goes, in what shape, and when.
3. In game.ts, call `interact(DEF, t, progress, height)` from `runTask` for its action, and act on its events.
4. Run `npm run play -- "?trials" run=scripts/runs/motion.js` (change it to go to the new thing) and read its numbers and its film; then `npm run play -- check=verify:<its name>` and look at it in `?lab` (go to it, `use`, `0.25×`, `close`, and read the
   skin line). A use is done when the check has nothing to say about it.

## What was measured

The animation check (`?verify`) is the measure: it places everything the same way every run, where a script
that eats from a bush twice eats a different berry the second time (one posture measured 328 and then 528 that
way). Run the check with only some scenarios (`?verify=eating,drink,pick,lift`) to try a change in a few minutes.

**The postures** (`LIGHT`, `HEAVY`), against crushed skin and the arms in the body:

| Tried | What happened |
|---|---|
| Old: every low thing at crouch 1.0, bend 0.62 | Lifting a log, forearm 2.2 cm in the body; drinking with the axe, 2.7 |
| Light 0.45 / 0.35 | The hand missed the mushroom on the ground by 15 cm; forearms into the body lifting and putting down |
| Heavy 0.92 / 0.18 (straight back) | Lifting a log, left shin 2.7 cm into the body |
| Heavy 0.95 / 0.35 | Putting the log down, forearm 2.1 cm in |
| **Light 0.62 / 0.48, heavy 0.95 / 0.45** | **In use.** Lifting, putting down and drinking with nothing in the body |

**The hand's path when eating**: bowed up, the forearm went 6 cm into the belly as the body bent over it;
bowed out and forward, 3.9; with the body starting down after the hand sets off (at 0.09 of the use), 2.3; with a
wider bow (0.55), nothing.

**Drinking**: the cupped hand comes up palm up under the chin, and the face stays clear of it.

## Things at waist height were never taken on hero_base (20 December 2026)

The old axe in the chopping block, and the apple and the jar of `?trials`, were missed at the moment of taking by
13 to 22 cm, every time; the mushroom on the ground was taken. The arm could reach (the shoulder 47 cm from the
point): with `?noclear` the hand landed at 0.0 cm. Reaching down and forward, the upper arm grazed the ribs (2 to 4 cm
into Spine1), and keeping the arm out of the body (heroAnimator `keepClear`), when swinging the elbow did not clear
it, turned the whole arm at the shoulder, eased in over frames, and the hand went with it. It came back onto the thing
only at 87% of the use, long after the taking at 50%.

A reach can now be `firm` (`ReachSpec.firm`): the correction may move the elbow and the shoulder, and the hand is then
put back on its target. Picking up uses it. Axe 7 of 7 taken at 0.0 cm (was 0 of 7), apple 6/6, jar 5/5, mushroom
6/6. A real upper arm presses a little into the side; it does not pull the hand off what it is taking.
Measured with `scripts/runs/take-check.js` (`&thing=apple`) and `scripts/runs/reach-trace.js` (the hand against its
target every frame, and what the correction found in the way).

## His own legs in the plan, and hands that let go (22 December 2026)

- **The plan was for another man.** `POSTURE_MAP` and `ARM_REACH` (bodyModel.ts), which say where the shoulders and knees are at
  each squat and bend, were measured on the hero before this one: shoulders 15 cm lower, arms 11 cm shorter, knees 13 cm
  less far ahead. Measured again (`scripts/stress/posture-map.js`). Measure them for every new body.
- **Room for the knees.** `solidBefore` (level.ts) says how far what a thing lies on comes toward him at the height of his
  shins, and `planReach` (`before`) has him stand that much further back, with the squat that leaves him: his shin was
  38 cm in the stump, 3 cm in the shelf. The test stump is also as wide now to stand before as it is drawn (it was 30 cm
  across under a stump of 80), and the jar's shelf counts by its board and not its post. Stood back, his forearm went 17 cm
  through the rim on its way in a line from his side: the hand now goes up first and then over (`over`). Both are at 1 cm.
- **Laying a log in the wall**: he stops 53 cm from it, not 45 (his last step put a shin 6 cm in). The hands now come out from
  under it and go in a line to where they hang. Let go of by weight alone, each arm swung down in front of him nearly
  straight, 8 cm into the log just laid (now under 4).
- **Drinking.** The hand goes out over the knee before the knee comes up (the forearm was 6 cm in the thigh); the way from
  the mouth to the water takes half a second and not a third; the hand leads and the back follows on the way up; and the
  back does not go after a hand that is on its way to the mouth. Tried and worse: the hand bowed out ahead on its way up
  (it goes past his reach, the back goes after it, both come back with a jolt). The hand's worst jump is 5 cm, from 8.1. With the axe in
  the right hand it is 5.7, and the left forearm is still 3.3 cm in the thigh for some frames as he goes down (was 6.7). The use is 0.4 s longer (5.2 s).
- **Eating.** The hand stops 4 cm further from the face: it was 4.2 cm in it. Measured with the head of the hero before.
- **Still there**: working at the bench, never seen by the check before, has a forearm 9 cm in the log on it as he comes up and
  a hand that jumps 7 cm as he hews; walking into a tree puts a shin 15 cm in the flare of its roots; a full squat with the back bent crushes 820 to 860 skin triangles (limit 550), and standing this body has
  280 where the limit was set on one with 110; putting one on the workbench swings a shin 3 to 6 cm through its leg as he steps in;
  laying a log on the fire puts a shin 6 cm in the hearth's stones, since
  no stand reaches the fire over knees 44 cm ahead (he should drop it from the knee, or kneel: a move to make).

## Not done yet

- **The three-hit combo** crushes 603 skin triangles, over the check's limit of 550: the first thing the new
  measure found outside eating and drinking. Not looked into yet.
- **Running with a log** has the left forearm 4.5 cm in the body (3.5 before these changes): the log is taken
  up a little differently with the new posture. **Placing a log high** is 2.2 cm in, from the fuller body the
  tidied weights give. Both want the carry's hold (`holdWithBothHands`) to become a definition here.
- **Lifting, putting down and placing** take their posture and their time from the effort, but their hands are
  still the old code (`holdWithBothHands`, `raiseIntoPlace` in game.ts). They are the next to become definitions.
- **Kneeling.** A thing on the ground that takes a while (drinking, gathering) is better done on one knee than in a
  squat; the animator can place the feet (`feet`, as on the ladder) but no kneel is written yet.
- **Balance.** Nothing yet checks that the hero and what he holds stand over his feet. A heavy thing held out at
  arm's length should pull him forward or be refused.
- **Too heavy.** Effort over about 1.5 should mean dragging or refusing, not a slower lift.
- **Strength that changes** (tired, hurt, stronger with time): `HERO_STRENGTH` is a constant for now.

## How the squat and the bend are chosen now (15 December 2026)

`planReach` in `interaction.ts` replaces the slope by height (`planPosture`) for lifting, putting down and picking
up below 1.2 m: it reads where the shoulders really are at each squat and bend (`POSTURE_MAP` in `bodyModel.ts`)
and takes the easiest from which the wrists reach, standing as near as the knees allow. How it was arrived at, and
what the stress stage says of it: [docs/interaction-stress.md](interaction-stress.md). Run `npm run stress -- lift`
after any change to it.
