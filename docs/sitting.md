# Sitting: on what is there, at its height, or on the floor

Begun 19 December 2026. The owner: he should see whether there is something near to sit on and sit on it, adjusted to
its height; otherwise sit on the floor, cross-legged, loosely ("like meditation, but not 100").

## What is built

| Piece | Where | State |
|---|---|---|
| What can be sat on | `Builds.seats()` (src/game/home/builds.ts) | Done: finished stools, benches and the old cross stool, each with its place, turn, seat height (43, 47, 54 cm) and size |
| Which seat, where on it, which way | `chooseSeat` (src/game/hero/sitting.ts) | Done: the nearest within 1.4 m (from his feet to its edge); along a bench the nearest place to him, 18 cm in from its ends; he faces away from it on the side he came from |
| Where his feet go | `standSpot` | Done: from where the sit ends his hips, in his own frame (`seat.hips`, kept in each baked sit) |
| Any height | `blendForHeight`; moves `sit on a seat of N cm` and `stand up from a seat of N cm`, N = 30, 38, 46, 55 | Done: baked by `scripts/runs/warp-stool.js &seat=` from Mixamo's chair sit and stand; any height between is the two nearest blended frame by frame (they share the recording's timing) |
| Walking there, turning, sitting, standing | game.ts (`startSmartSit`, `runSeat`) | **Done (20 December 2026)**: pressing **G** chooses the nearest seat within 1.4 m (`chooseSeat`), walks to `standSpot`, squares up to `facing`, plays the height-blended sit (`blendForHeight`), holds its last pose, and stands up on **G** again. With no seat in reach, **G** kneels on his heels (and stands up on **G** again). |
| On the floor, kneeling on his heels | `sit on his heels`, `stand up from his heels` | **Done & polished (20 December 2026)**: see below |

`npm run play -- "?pose&body=hero_base" run=scripts/runs/seat-check.js` checks the three done pieces together: seats
of four heights (34 to 54 cm, two of them between the heights baked), turned any way, approached from up to 1.3 m. First
run: in all 24 his hips end **0.0 cm** from the seat's middle at the right height, and the stand-up starts 0.0 cm from
where the sit ended.

What the rules say of the bakes (judged as a person's; docs/mixamo-keys.md "Sitting on the stool"): every height lands
0.0 cm on its seat; the sits 49 to 53 of 69 frames broken (the knees swivelled in, the weight behind the feet as he
lowers, a hand at the seat's edge; at 55 cm also the legs near full stretch as he lowers, 61 frames "reach"), the
stand-ups 40 to 44 of 147 (a hand at the seat's edge, "-0 cm" readings, the weight leaving the seat). The stool's own
moves (key G) are the 43 cm ones, kept for trying.

Below about 30 cm (a log on the ground, a low stump) the chair recording is the wrong start (docs/mixamo-keys.md, the
lift): those are for the floor sit.

## Trying it by hand, on a phone

`?stage&play` (the move stage, src/game/labs/moveStage.ts) has a button for each seat height: 30, 38, the stool's 43,
the bench's 47, the cross stool's 54 and 55 cm, and `floor` (the lab's floor sit). Each plays him sitting down onto a
seat drawn at that height, a moment sat, and standing up, blended as the game will blend them (`blendForHeight`);
`view` turns the camera round him. On a phone: build with `npx vite build --mode phone --outDir scratch/dist-phone-sit`
and serve with `npx vite preview --outDir scratch/dist-phone-sit --host 0.0.0.0 --port 5183` (`npm run phone` does the
same on 5182), then `http://<the Mac's address>:5183/?stage&play`. The stage draws him without hair.

## The floor sit, kneeling on the heels (20 December 2026, night)

The owner chose it over cross-legged (Mixamo's "Sitting Cross Legged" is legs crossed **on a chair**, hips 48 cm up;
there is no floor cross-legged clip). `npm run play -- "?pose&body=hero_base" run=scripts/runs/warp-seiza.js` (`&save=1`)
makes `sit on his heels` and `stand up from his heels` from Mixamo's kneeling down and up (their praying left out): the
kneel held, and **exact warp keys** (new: `exact` on a key puts the pose, not searched for: the search could not leave
the recorded kneel, the rules seeing no feet under him on his tucked toes) take the hips down onto the heels (30 cm,
6 cm behind the feet), the back upright, the hands flat on the thighs; the stand-up the same backwards, eased out of the
sit's last pose (`join-moves.js`). Lifted out of the ground after (`ground-lift.js`: the knees were 8 cm in).

On key 0 in the game (the pose lab's knees-up floor sit is kept as a move, off the key). Looked at from the side and
front on the stage: down onto the knees, then back onto the heels, upright. His toes stay tucked (as the recording
kneels): kneeling up on the toes, not the flat-footed seiza. The rules still flag the ankle (52 to 61° over the foot: his
skeleton has no toe joint, so the ankle takes what the toes would) and the knee folded 162° (a full kneel).

**A rule mended for it**: the knee's "foot turned out" read 171° kneeling (the toes, bent past square at the ankle,
crossed the shin's line). It is now the turn about the shin between the knee's hinge and the ankle's, either way round;
it reads people as before (rules-vs-people.js) and the kneel at 9°.

**Polished (20 December 2026, `scripts/runs/polish-moves.js`)**: `poseRig.ts`'s `planted()` threshold toggled in a
single frame while kneeling, snapping `LeftToeBase`/`RightToeBase` 61°–71° and `UpLeg` 12°–15° (4.1 cm foot jump on
`stand up from his heels`), and planted feet crept 4.3 cm on `sit on his heels` and 4.8–5.8 cm on the stool and 30–55 cm
seat sits/stand-ups. `polish-moves.js` eases isolated single-frame snaps with cubic `slerp` and pins planted feet with
two-bone leg IK (`Limb`): all 12 moves (`sit/stand on his heels`, `stool`, and `30/38/46/55 cm` seats) now pass
`move-quality.js` (`sit on his heels`: slide 4.3 -> 2.0 cm, jump 3.4 cm; `stand up from his heels`: jump 4.1 -> 2.6 cm,
slide 1.1 cm; seat stand-ups: slide 5.8 -> 0.0 cm; seat sits: slide 4.8–5.0 -> 1.3–2.7 cm).
## Cross-legged on the floor: what was tried

From the lab's floor sit (`P.preset('sit on the floor')`, his hips 10 cm up) the feet were put under the opposite shins,
the knees turned out, the hands laid on the knees, judged as a person (`scratch/runs/cross-try.js`, three placings of
the feet). Each time the hips **turned** (60 to 72°, at their end) and **folded** (to 125°, their end) instead of
**opening** (the hip's "out" stayed at -5 to 14°, where a person sitting cross-legged has about 40), and the shins
ended 3 to 7 cm in the other thigh. The lab's way of saying where a knee points does not reach that pose; working it out
by hand would be rounds of guessing.

**What would end it**: a recording of a person sitting cross-legged (Mixamo has floor sitting idles: docs/hero-moves.md,
18 December). Read as a lab pose (`readPose`), it is the crossed pose a real body takes; he would get down as the
lab's floor sit does and be eased into it, and the reverse to stand.

## The kneel made quicker, the praying arms taken out, and no sliding on the knees (20 December 2026)

The owner found the kneel too slow, the arms strange on the way down, and that he could walk while kneeling.

- The arms were the actor's: "Falling To Knees In Prayer" brings the hands together to pray going down. Now the arms
  (shoulders, arms, hands) are held as at the recording's start, hanging, and the warp puts the hands on the front of
  the thighs from part-way down (45% of the descent, the thigh where it is at that moment) and keeps them there.
- Too slow: 3.4 s down and 5.5 s up. The recordings play 1.4× faster (`&speed`), the held kneel is 0.6 s, not 1.6
  (`&hold`), and the stand-up starts at 4.4 s of its recording, not 2.6: from 2.6 he waited 1.5 s upright on his knees
  before rising, the actor's pause. Now 1.9 s down, 2.3 s up. Broken frames 93 and 138 → 45 and 49.
- A move tried where he stands (TRY_KEYS: kneeling, the stool, lying down) holds him in place (game.ts: `trying`
  sets the move to nothing and locks strikes). Pushed to go from a pose he holds, he plays its way out first, then
  walks. Checked by `npm run play -- run=scripts/runs/kneel-move.js`: hips 30 cm up kneeling, in place; 81 cm up
  after 2.5 s of pushing; walking by 4 s.

