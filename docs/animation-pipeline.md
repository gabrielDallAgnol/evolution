# The hero's animation pipeline: what to build it on

A proposal, written 15 December 2026, for the owner to decide on. Nothing here is built yet beyond what is said
to exist. The goal: very good animations for the hero, and for everything he does with things (logs, water, food,
a plate with a knife and fork, lying down in bed, running, climbing), on a base where each new interaction is a
known recipe, the way a creature is (drawings by Gemini, then 3D, then checks), not fifteen rounds of tuning.

## Why the present way will not get there

Since November the hero's uses have been made procedurally: curves and inverse kinematics (IK) written by hand,
then measured and corrected. Eating from a bush shows the limit. Each round fixed what the numbers showed (the
wrist turned 878°, the elbow went 13 cm into the chest, the berry stopped 18 cm from the mouth) and the next round
found the next thing. It got *correct*; it did not get *natural*, because nothing in it came from a person moving.

Games do not compute human movement. They record it (motion capture), and code adjusts only the last few
centimetres: the hand onto the exact handle, the feet onto the ground, the body turned to face the thing. Even
research systems that make convincing movement by themselves learn it from motion capture. So the base should be
**recorded motion**, with our code doing what code is good at: fitting it to the world, and checking it.

## What exists to build on

The hero is on the Mixamo skeleton (`mixamorig:*`), and his walk, run, idle, roll, jump and attacks already come
from Mixamo files (`evolution-3d/mixamo/*.fbx`) through `tools/blender/`. The game already:

- looks for a clip before falling back to computed movement (`ACTIONS[...].clip`, `resolveClip` in
  heroBehaviour.ts: `reach`, `lift`, `put_down`, `inspect` are asked for, and none exist yet);
- plays a clip for the upper body only over walking (`perform(name, { upperOnly })`);
- has IK for arms and legs with joint ranges, keeps arms out of the body, plants feet on the ground;
- shapes the fingers from named poses (`HAND_POSES`);
- has the checks to judge the result: `?verify` (body, world, joints, jumps, skin), the motion measure, the lab.

What is missing is the middle: getting a recorded clip to meet a particular log or berry, and the data that says
where on a thing the hands go.

## Every way considered

| Way | What it is | Natural? | Grows with new interactions? | Cost | Verdict |
|---|---|---|---|---|---|
| **A. Procedural, as now** | Curves and IK written per use | Correct, rarely natural | Each use is new tuning | Rounds of work per use | Keep only for the last centimetres and small things (a glance, a brace) |
| **B. Motion libraries + fitting** | Recorded clips (Mixamo first), fitted to the thing by warping and IK | Yes: it is a person moving | A new use is a clip and some data | Low: clips are free; the fitting is built once | **The base** |
| **C. Film it yourself** | A phone video of you doing it, turned into motion (Move AI's Move One and others) | Yes, if filmed well; fingers weak | For anything no library has: fork and knife, the bed as built | Free to try; cleanup in Blender | **Second source** |
| **D. AI text to motion** | "a man kneels and drinks from his cupped hands" → a clip (Uthana and others) | Variable; 4 to 10 s clips | Fast to try many | Paid service; untested on our rig | **Third source**, to try when A–C have nothing |
| **E. Keyframe by hand** | An animator poses it, in Blender or Cascadeur (which helps with balance and physics) | As good as the animator | Slow | Skilled time | For stylised or impossible moves only |
| **F. Motion matching** | Each frame, pick the best next pose from hours of motion | The best for moving about | Needs a large set of clips | Big to build | Later, for running and turning, if the clips there are not enough |
| **G. Physics or learned controllers** | A simulated body learns to move (DeepMimic and the like) | Can be | Research; heavy | Very high | No |
| **H. Another engine** | Unreal or Unity, which have this built in | Yes | Yes | Rewriting the game | No; we take their ideas instead (motion warping, contextual animation, smart objects) |

Libraries looked at (licences as published; check before shipping):

- **Mixamo**: about 2,500 clips, free, same skeleton as the hero. Adobe's help page says royalty-free use in
  commercial games; the raw files must not be passed on (they stay in `evolution-3d/`, which git ignores).
- **Anderson Rohr's packs**: 134 motion-capture moves, commercial use without attribution.
- **Quaternius Universal Animation Library**: 130+ clips, CC0, includes farming; not motion capture.
- **CMU motion capture database**: large and free, raw BVH that needs retargeting and cleaning.
- **Rokoko, MoCap Online**: commercial, with free packs.
- Not usable: the Bandai Namco and Ubisoft LAFAN1 datasets (non-commercial), the Unreal Game Animation Sample
  (for Unreal Engine).

Code libraries (help with touching things, not with natural motion): **three-mesh-bvh** (fast tests against a
thing's real shape: "until the hand touches it") and **Rapier** (collision shapes and physics: a dropped log that
rolls). Off-the-shelf IK libraries add nothing over the IK the game has.

## The proposed pipeline

The same shape as the creature pipeline: a source, a build step that checks, and data that says how it is used.

### 1. Get a clip (the source ladder)

1. Look in Mixamo, then the other libraries above.
2. If none fits, film it: one phone, the whole body in frame, plain light, the real object or a stand-in at the
   right height. Turn it into motion (Move One or similar).
3. If that fails, AI text to motion.
4. Last, keyframe it.

Whatever the source, the result is an FBX on a humanoid skeleton, and from here everything is the same.

### 2. Build it (one command, with a report)

`tools/blender/import_clip.py <file> --name <use>` (to build):

- retarget to `mixamorig:*` (Mixamo needs none; others through a bone map);
- take the travel out of the hips into root motion, so the game moves the hero and the clip moves the body;
- trim, and loop what loops (idles, carrying walk);
- find the moments that matter, from the motion itself: when each hand slows to a stop (taking, letting go), when
  each foot plants and lifts;
- export `public/assets/hero/clips/<use>.glb` and `<use>.json` (the moments, how long, the height the hand is at
  when it takes, one or two hands);
- **report**, as the body build does: feet sliding while planted, joints past their range, the hand's path and
  pushes (motion measure), skin crushed (skin strain), and fail the build with `--strict` past the limits.

### 3. Say where on a thing the hands go (data on the thing)

Each thing that can be used carries **interaction points**, as empties in its model or as data beside it:

- **grip points**: where a hand goes, which way the palm faces and the fingers point, which finger shape
  (`HAND_POSES`, with new ones for a fork, a knife, a cup), one hand or two;
- **an approach**: where to stand and which way to face; for furniture, where to sit or lie (`seat`, `bed` points);
- **a simple collision shape** (box, capsule, sphere), for touching it and for the checks;
- **its mass**, as now (`interaction.ts`).

### 4. Fit the clip to the thing (in the game)

In order, each frame:

1. **Choose the clip** by kind of use, height band (ground, knee, waist, chest, overhead) and effort (light,
   heavy). Neighbouring height bands can be blended, so a few clips cover every height.
2. **Warp** the approach: over the steps before the hand takes, move and turn the hero a little so that at the
   taking moment the hand in the clip is at the grip point. (Unreal calls this motion warping.)
3. **Contact IK**: from just before the taking moment, the hand goes onto the grip point exactly, palm and fingers
   as the point says; feet stay planted. Its weight comes and goes with the clip's moments, not by hand.
4. **Fingers** close to the grip point's shape, and stop at the collision shape.
5. **Keep clear**: the arms out of the body, as now; the animation check judges what is left.

The interaction definitions of `interaction.ts` stay, but say *which clip, which points, which moments*, not curves.

### 5. Check it (one page, and numbers)

- **A gallery in the lab**: every use against every height band, one button each, frozen at the taking moment
  or playing slowly, with the numbers beside it.
- **New checks in `?verify`**: the hand within 2 cm of the grip point at the taking moment; feet not sliding while
  planted; how far warping and IK moved the clip (past a limit, the clip is the wrong one for that height: get
  another, do not tune).
- **The owner's eye**: a film of each new use from the side of the working hand, set beside the last version.

## What the examples would need

| Interaction | Clip source | On the thing | Notes |
|---|---|---|---|
| Lift, carry, put down, place a log | Mixamo (lifting, carrying, putting down) | grip points at both ends, palms up | heavy: the effort chooses the clip and slows it |
| Drink at the water | Mixamo (kneel) + filmed (cupped hands to the mouth) | the water's edge as approach | upper body from the film over the kneel |
| Pick fruit, eat | Mixamo (pick up, eating) or filmed | the fruit as a pinch grip point | |
| Plate, knife and fork at a table | filmed, seated, upper body | seat on the chair; grip points on each tool; new finger shapes | the fork and knife ride in the hand like the axe does now |
| Lie down in bed, get up | Mixamo (lying down, getting up) | `bed` point and side | the whole body is warped onto the bed |
| Run, walk | Mixamo (a plain run; the present one is a fighter's charge) | — | motion matching later, if needed |
| Climb a ladder, up a ledge | Mixamo (climbing) | hand and foot points on rungs or the ledge | warping lines the hands up with each rung |

## Risks, and what answers them

- **Clips from different sources look different.** Prefer one source (Mixamo) and film only the rest; the build
  report puts every clip through the same numbers.
- **The hero's proportions are not an adult actor's** (a larger head, shorter arms). Hand-to-mouth and reaching
  will be off by some centimetres: contact IK takes up the rest, and the check says how much it had to.
- **Fingers.** Libraries have little finger motion, filming less. The finger shapes stay ours, per grip point.
- **The skin in deep poses.** A recorded deep squat still folds the hips. The skin check stays in the build and in
  `?verify`; better weights for the body are a separate task (docs/character-checks.md).
- **Licences.** Mixamo raw files stay out of git, as now.

## How to know it will work before committing to it: a pilot

Build the thinnest version of every layer above, for three uses chosen to be hard in different ways:

1. **Picking a berry and eating it**: light, exact, one hand, to the mouth.
2. **Lifting the log and putting it down**: heavy, two hands, from the ground.
3. **Drinking at the water**: kneeling, and hands cupped to the mouth.

It passes if:

- the owner, shown each one filmed beside the version made today, prefers the new one without asking for changes
  to the motion itself;
- each hand is within 2 cm of its grip point at the taking moment, the feet slide less than 1 cm while planted, and
  `?verify` has nothing to say about them;
- **the third use takes a fraction of the first**: it is mostly finding a clip and writing data. That is the test
  of the base.

Roughly two or three working sessions: the clip build step and its report, the grip points on the three things,
warping and contact IK, the gallery and the new checks. If it fails, what failed is known by number, and the
choice between the ways above is made again with that in hand.

## Sources

- [Mixamo common questions (Adobe)](https://helpx.adobe.com/en/creative-cloud/faq/mixamo-faq.html)
- [Download 130 free FBX mocap moves from Anderson Rohr (CG Channel)](https://www.cgchannel.com/2026/09/download-130-free-fbx-mocap-moves-from-anderson-rohr/)
- [Quaternius Universal Animation Library](https://store.godotengine.org/asset/quaternius/universal-animation-library/)
- [Bandai Namco Research Motiondataset (licence)](https://github.com/BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset/blob/master/README.md)
- [Move One (App Store)](https://apps.apple.com/us/app/move-one/id6448635527)
- [Uthana text to motion](https://uthana.com/product/text-to-motion)
- [Motion warping, the idea (Kinemation, for Unity)](https://kinemation.gitbook.io/motion-warping-for-unity/concept/introduction)
- [closed-chain-ik](https://npmjs.com/package/closed-chain-ik)

## The tryout (15 December 2026)

Built behind `?clips`, on the feature branch, not merged. Nothing was recorded by hand and nothing was keyframed:
every movement is from the CMU motion capture set (2,548 recordings, "free for all uses", included in
commercially sold products allowed), downloaded to `evolution-3d/cmu` (ignored by git).

| Piece | Where |
|---|---|
| Find: the hands' and hips' height over a recording, as lines of characters, to find the seconds wanted | `npm run play -- "?trials&survey=69_75,80_08" run=scripts/motion/survey.js` |
| Look: one recording on the hero, filmed | `npm run play -- "?trials&clip=69_75&from=2.3&to=4.3" run=scripts/motion/try-clip.js` |
| Convert: a recording onto the hero's skeleton (turns taken from both T-poses, in the world; the hips' travel scaled) | `src/game/hero/clipRetarget.ts` |
| The uses: which seconds of which recordings, joined with cross-fades; where the hand takes is found from the motion | `src/game/hero/clipLibrary.ts` |
| Compare: each use walked up to and done with E, filmed and measured, with and without `?clips` | `npm run play -- "?trials&clips" run=scripts/motion/tryout.js` |

The uses: lifting and putting down the log from 69_75 ("walk up to object, squat, pick up object, set down");
eating from 80_08 ("picking up something", played 1.35 times as fast, as the actor looked about first) and the arms
of 79_15 ("eating a sandwich"); drinking from 69_75's squat with the arms of 79_38 ("drinking water") and 69_75 again
to stand.

What went wrong on the way, and what it taught:

- The facing frame built from the thighs was a mirror (its third axis negated), which is no turn: the hero came out
  upside down. A turn's basis must be right-handed.
- The actor has turned since his T-pose (90° by the first frame of 115_06): the clip is lined up to the way he faces
  where it starts.
- The actor's standing height must be read in the T-pose: read where a clip starts in a squat, the squat was taken
  for standing and the hero rose 1.5 m into the air.
- Measuring a clip on the model leaves it posed: put it back, or the next conversion starts from the wrong pose.
- A part that gives only the arms keeps the legs and the hips' lean of the part before: eating after a bent-over
  pick, he ate bent over until the pick was played on to where the actor stood up.
- What the hands carry must follow the hands while a clip lifts or sets it down: held at the chest as if he stood,
  the log went through his head while he was still down.

The motion measure's "joints turned" is higher for recorded motion (3,800 to 4,300° against 1,000 to 3,400°): the
whole body moves, as a person's does. It measures economy of the hand, not how natural a body looks; for recorded
motion the owner's eye, the contact and the checks are the judges.

Not done in the tryout: the clips are converted as the game loads, from files that are not shipped (a build step
must bake them into `public/assets/hero/clips/`); the hand only meets the thing by a short pull of IK, with no grip
points; drinking still has a glass-drinker's head tilt; the animation check has not been run with `?clips`.

### Second round, after the owner played it

The owner found eating strange, the log taken in one hand and then two "at the last second", and at the water a
crouch with the hand pressed to the face. What was done, and what came of it:

- **The log, one hand then two**: 69_75's actor leads with his right hand (seen in the survey's separate lines
  for each hand). Changed to 115_08, where both hands go down together, played backwards to set it down. His hands
  were still drawn to the ends only at the last moment, and the body's clearance pushed them together (the arms
  passed the hair's ball as the head went down, and the clearance let go too slowly): with clearance off during a
  recorded lift, both hands land on the ends, 0 cm off. But the animation check then finds the left forearm 8.6 cm
  in the left thigh, and the log tips up between the knees as he rises.
- **The water**: the arms of "drinking water" (79_38) were a glass held to the face. The recording now gives only
  the body (115_08's crouch, held), and the hand goes by the DRINK key poses. No more hand to the face; but bent
  over, the mouth is at the water, so the hand never comes up to it until he has stood.
- **Eating**: the body from 80_08, made shallower to the fruit's height (how much of a clip to take is now a
  strength, 0 to 1, blended with standing: `setPerformanceStrength`), the hand by the EAT key poses, the arms
  otherwise the standing pose's (the recording's free arm held out what the actor had picked up). Calm; but at
  chest height the clip is hardly used, so this is mostly the computed eating.

What it says: where a recording does the very thing (squatting to lift a box), the body looks like a person's.
Where CMU has nothing that does it (drinking from the hands, crouched), joining pieces of other things is fragile,
and each join needs fixing by hand: the fifteen rounds the owner wanted to avoid. Recordings that do each thing are
what the approach needs; CMU alone does not have them for this game's uses.

### Third round: Mixamo, chosen and downloaded in the Browser pane

The hero (`evolution-3d/raw/hero_rigged_for_mixamo.fbx`) was uploaded to Mixamo as the character, so every clip
comes fitted to his own skeleton; downloaded as FBX Binary, without skin, 30 fps, no keyframe reduction, In Place
where offered, into `evolution-3d/mixamo/try/` (ignored by git). Twelve clips: Pick Fruit at the ground, low and at
eye level; Lifting Object (a heavy one, both hands); Putting Down; Box Idle and Holding Walk (carrying); Kneeling
Down, Kneeling (one knee), Standing (up from kneeling), Kneeling Inspecting; Drinking Fountain. Mixamo has nothing
for eating. `retargetFbx` (clipRetarget.ts) reads them with the same T-pose method as the CMU files, and the survey
and film scripts take a Mixamo name where they took a CMU number.

The uses now:

| Use | Made of | How it came out |
|---|---|---|
| Lifting the log | Lifting Object's squat and take, then its rise | Both hands on the ends, 0 cm off. Ends half down (the actor never stands with it); the clip eases out over 0.5 s into the carry |
| Putting it down | Lifting Object's second squat | Down, set on the ground, up |
| Eating | Pick Fruit at eye level (or from the ground, for fruit under 0.6 m); the key poses bring the berry to the mouth after the pick, and the arms ease to the standing pose's | Reach, pick, berry to the mouth, chew, arm down |
| Drinking | Kneeling Down, Kneeling held, Standing; the hands by the DRINK key poses | Kneels on one knee, scoops, drinks kneeling, twice, and gets up |

What the animation check still finds with `?clips` (`?verify=eating,drink,lifting a log,putting the log down&clips`):
in the lift's deep squat the skin crushes past the limit (695) and a forearm goes 5.4 cm into a thigh; setting it
down, a forearm 6.7 cm into a leg; kneeling to drink, the axe at the hip 3.7 cm into the foot. The check begins
before the clips have loaded, so its eating scenario did not start: it must wait for `clipsReady`.

### Fourth round: the lift and the setting down made whole, and what the check says

Same recordings (Mixamo, `evolution-3d/mixamo/try/`), composed differently, and the animation check run on them for
the first time: `npm run play -- "?clips" "check=verify:eating,lifting a log,carrying a log,putting the log down"`.
(Until now `play` dropped `?clips` from a check, so it gave the same result with and without; and the check began
before the clips had loaded. Both are mended.)

| Use | Made of now | The check, with `?clips` |
|---|---|---|
| Lifting the log | Lifting Object's squat and take (0.6 to 1.7 s), then its own standing up from the end of the recording (7.9 to 9.4 s), the arms going to Box Idle's hold | Both hands on the ends (2 and 7 cm). Still wrong: a forearm 7.0 cm in the shin going down, 634 skin triangles crushed in the squat (limit 550) |
| Putting it down | Its first going down (0.6 to 1.3 s) with Box Idle's arms, then its lowering to the ground, letting go and standing up (6.9 to 9.5 s) | A forearm 2.4 cm in the shin (limit 2), nothing else |
| Eating | As before; the hand is now drawn, before it takes, to where the key poses will have it | Nothing wrong. (Without `?clips` the computed eating has the hand 4.0 cm in the head.) |
| Carrying | unchanged | Nothing wrong |

What was found, each with its number:

- **The lift sat in a half squat for 1.4 s and never stood up**, because the actor never stands with his object. His
  standing up at the end of the recording, empty-handed, is from the same squat: joined to the take, with the arms
  eased to a recorded carrying pose, it is a whole lift. With his heave to the half squat kept in between he came
  half up, went down and stood: leave it out.
- **Setting down folded him double**, face to the ground, for 0.6 s. Two causes: the log was sent to a point 45 cm
  ahead while the hands were 41 cm from it, and the hands, kept on it, took the chest after them. It now goes down
  where the hands have it, and they let go over the first 0.3 of the rise.
- **The log follows the recording, and the hands go to its ends.** Following the hands as drawn, one hand of the
  box-holder's pose stood out ahead of it. Once up, it keeps its carried place from the chest (`carried` in
  `useClipInfo`): left at the recording's hands it lay on the thighs, a forearm 7 cm in one.
- **The chest must not follow the hands while the log follows the chest**: each going after the other, they sank to
  his knees and 22 cm to one side. `follow` on a reach can now be a number, so the chest lets go over a moment; as a
  switch it made the hands jump 15 cm in a frame.
- **Body clearance stays on.** Turned off for the lift and back on part of the way through, an arm that was in a
  thigh was thrown clear in one frame: 29 cm.
- **When a fruit is taken was wrong**: taken as the lowest either hand goes, it was the left hand hanging at his
  side. For a reach it is where the right hand is furthest from where it began (`reach` on a use).
- **Handing the hand from the recording to the key poses** jumped 10.8 cm: they take from the hand's own side of the
  fruit (10 cm), the recording was drawn to the fruit itself. Both now aim at the same place.
- **How deep the recorded squat is** (`RECORDED_SQUAT`, 0.85 of it, and no extra bend of the knees for the last of
  the way): the whole squat crushed 692 to 705 skin triangles and put a shin 4.7 cm into an upper arm; at 0.8 the
  skin passed (under 550 setting down, 612 lifting) but a forearm was 3.8 to 7.1 cm in a leg.

What is still not right, and why. The actor squats with his hands between his knees and folds over them; the hero
has shorter arms and thicker legs, so the same squat puts his forearms in his shins and crushes the skin at the
hips, and his head goes down to the log. The tryout's own number says so too: at the take the hands are 36 cm from
where the recording alone has them (it now prints "drawn N cm from the recording": what was added to meet the
thing), and 20 cm for the berry. Past about 10 cm it is the wrong recording for this body or this height, and no
tuning of the join mends it. What would: a lift recorded or generated for a short-armed body, hands outside the
knees; and for fruit, the three Pick Fruit heights blended by the fruit's height, so that less is drawn.

### Fifth round: Uthana text to motion (17 December 2026)

[Uthana](https://uthana.com/pricing) makes a clip from a sentence, pay as you go ($0.10 a second for model 3.0, $5
free on sign-up, no subscription; every finished take is charged, kept or not). Chosen over running a model locally
(NVIDIA Kimodo needs an NVIDIA card with about 17 GB). The terms let paid output go in a sold game without credit;
before the first purchase it needs the line "Animation generated with Uthana (uthana.com)".

How it was set up, in the web app (uthana.com/app):

- **The hero uploaded as the character** (`evolution-3d/raw/hero_rigged_for_mixamo.fbx`; rig type *Default*, which
  is Mixamo-compatible; *Face forward*; *Include finger joints*): $0.75, not the $0.15 the pricing page gives. Every
  take is then made on his own skeleton.
- **Model 3.0**, not the app's default 3.0 Lite (same price; 3.0 is the one the site gives for final takes).
  Length 4 to 10 s; 10 for a whole use.
- **The prompt says only what the body does**, in order (Uthana's guide: action, sequence, pace, posture). Words
  cannot place the hands or the start pose: there is no such control, here or in the API.
- **Download**: FBX, 30 keyframes a second, *Skeleton only*, *In place* off. Saved as
  `evolution-3d/mixamo/try/ut_<use>.fbx`; `retargetFbx` reads it like a Mixamo download, unchanged.
- In the game: `?clips&uthana` plays the Uthana take in place of the Mixamo one for each use in `UTHANA_USES`
  (clipLibrary.ts); `play` passes `uthana` on to a check. Films: `scripts/motion/try-clip.js` with `clip=ut_drink`.

The first take, drinking ("kneels down on one knee at the edge of a stream, leans forward, cups both hands together
low near the ground to scoop water, brings the cupped hands up to the mouth and drinks, does it a second time, then
stands back up calmly"): the first recording that does the very thing. Both hands go down together and come to the
mouth cupped, twice (the hands at 0.15 m and then 0.55 m, at 2.5 s and 4 s, and again at 5.5 s and 6.6 s), and he
stands. No key poses are needed for the hands. What the animation check says
(`npm run play -- "?clips&uthana" "check=verify:drink"`):

| | Mixamo kneel + DRINK key poses | Uthana, first take |
|---|---|---|
| Skin crushed (limit 550) | 641 | 846 to 873 |
| Limbs in the body | axe 2.4 cm in the right foot | a shin 2.9 cm in the left arm |
| Hand jumps | 6.6 to 7.9 cm | none |

He folds deeper than the Mixamo kneel, head down to the hands: natural for a person, but the hero's skin crushes at
the hips and knees past the limit (the clay look of docs/character-checks.md). Split into two parts at the first
scoop, to name it as the moment of taking, the join made a 9 cm jump of the hand: a take is used whole.

The second take asked for the back upright, one knee down and the other foot flat in front ("goes down onto the
right knee, the left foot flat on the ground in front, keeping the back fairly upright… both hands reach down in
front of the left knee"). It came out kneeling on both knees and sitting back on the heels, the back still well
over: the words for posture are taken loosely, as Uthana's own guide warns. The check: 805 to 811 skin triangles
crushed (from 846 to 873), a forearm 4.0 cm in the left leg, and with the axe in hand a hand 3.8 cm in the head
as it comes to the mouth. It is the one `?clips&uthana` plays (`ut_drink2`; `&take=ut_drink` for the first).

What it says: Uthana gives a whole use that reads as a person doing it, which neither CMU nor Mixamo had; but
every kneel tried so far, recorded or made, crushes the hero's skin past 550 (Mixamo's 641 too). The limit is met
by the body as much as by the motion: the skin at the hips and knees (docs/character-checks.md, skin strain) is
what to look at before buying more takes of a kneel.
