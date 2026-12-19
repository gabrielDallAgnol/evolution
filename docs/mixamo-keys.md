# Mixamo's motion in the pose lab: reading it, judging it, and the plan to bend it onto things

Begun 19 December 2026. The aim, from the owner: every use (picking up, putting down, building, at any height) should
**adapt** to where the thing is, and should **move like a person**. Mixamo knows how a person moves; the pose lab
knows his body and the thing. So: take Mixamo's keys, read them as lab poses, move only the contact onto the real
thing, let the solver and the rules keep the rest as near Mixamo's as the body allows, and bake a few heights that
the game blends between.

## The plan

1. **Read a recorded frame as a lab pose** (done: `PoseRig.readPose`).
2. **Rules that are fair to people** (done for the six recordings there are): put Mixamo's recordings through the rules, and where real people break
   a rule, mend how it is measured or set its range from them.
3. **A clip bent onto the thing** (`__POSE__.warp`, works within a recording's own height band): find a clip's key moments by themselves (a hand slowing to take, a foot planting); each is a
   lab key that starts from the recorded pose; only the contact is moved onto the thing, eased in before and out after.
4. **Heights**: bake each use at a few heights (ground, knee, waist, chest, overhead) and blend the two nearest in the
   game, with the last centimetres by IK.
5. **Remake the uses**: picking up and putting down at any height first (building needs them), then berries at any
   height, the log, the slime, sitting.

## 1. Reading a frame (`PoseRig.readPose`)

Sets nothing: reads the bones as they are and says them the lab's way. The pelvis's turn over its bind turn gives
`yaw`, its share of `lean` and of `side`; the three back bones are read as one turn and split evenly as the lab does
(the cube root of their product, so that the chest ends exactly where it was); `curl` and `sideCurl` are what the back
adds beyond its share; the neck and head likewise. Hands are aimed at where their palms are. Elbows and knees take
the way their joint points (for a knee, the unit `n` whose `n + 0.6 up`, off the leg's line, points there). A foot
whose toes are on the ground is planted, its heel raised by its pitch; one off the ground is held at its pitch.

Two things were added to `Pose` for it, both optional, so every pose made before is as it was:

- `collar`: each collarbone turned from where it stands. Without it the arms were 17° off (the shoulder joint moved).
- `sideCurl`: the back bent sideways by itself, as `curl` is forward. Without it the pelvis and back could not each
  have their own side bend, and the hips' line was 28° off at worst.

**The round trip** (`scripts/runs/pose-reader.js`: set a frame, read it, solve it back, compare), every 0.1 s:

| Clip | Limbs pointing off, typical (worst) | Hands | Feet |
|---|---|---|---|
| walk, run (his own) | 0–3° (5°); neck 9° | exact | 0–1 cm |
| Lifting Object | 0–3° (13° back); neck 12° (31°) | exact | 1–3 cm |
| Lifting | 0–3° (24° arm, briefly) | exact | exact |
| Push | 3–9° (back 12°) | exact | 1 cm |
| chair sit | 5–7° (13°) | exact | 1 cm |

(The "24° arm, briefly" of Lifting was not the reader: the run file read each frame with the shoulders where the
frame before had left them, as the warp did until the fourth round, below. With every bone put back first, Lifting's
right arm is 12° off at worst, not 24°, its forearm 10°, not 21°, and the right hand exact, where it was 5.7 cm off at
worst. The other rows were not made again.)

What it cannot say: the toes' bend; the forearm's roll split between its two bones (the lab gives the forearm half);
the neck and head share a nod evenly; a finger spread or rolled (the fingers' curl is read since the fourth round,
below; before it they were the standing pose's). The roll counts in the turn but not in where a limb points: forearms read 20–37°
off in turn and 1–3° in line.

First tried, not kept: reading the back's three turns as one Euler triple (side bends of 114° came out of a deep
stoop: the three were multiplied before being split).

## 2. Judging recorded motion

`bakeFrom` (Mixamo as a baked move) judged every frame **as if he were standing**: the rules read the bones, but the
pose they were given (a heel raised or not, a foot planted or in the air) was the standing one. Mixamo's walk read 77
of 86 frames broken, the left knee at 713%. It now judges the pose read from the bones.

Then, with the rules seeing real people (`scripts/runs/rules-vs-people.js`: every frame of his walk and run, Lifting
Object, Lifting, Push, the chair sit and stand, beside each rule's range):

**How a straight limb was measured.** A knee 3° bent read "foot turned out from the knee 94°" and the hip "turned out
86°": the way a knee points is kept from the last frame it bent, or is noise. Now, as the knee straightens, the way
the foot points stands in for it, and the knee's own twist fades out (both over 5° to 25° of bend). The same for the
elbow's "turned out" (Mixamo's arms hanging read -37°, past -35°): it fades as the arm straightens and shows as the
forearm's roll. Mixamo's walk went from 713% to 103% (its ankles, on one foot).

**The hip behind the body**: 30°, from 20°, the usual clinical norm. Mixamo's run reaches 32° at push-off.

**Where people still go past a rule**, measured on his skeleton (19 December 2026):

| Rule | Allowed | People | Where |
|---|---|---|---|
| knee: foot turned out from the knee | ±20° | -36 to 31° | deep squats; a bent knee twists further, a straight one hardly at all |
| ankle: shin over the foot | 30° | 38° | the push's lunge, the heavy lift |
| hip: out | 45° | 74° | the heavy lift's squat, knees wide |
| hip: turned out | 50° / -25° | 68° / -45° | the heavy lift's squat; sitting down |
| back: bent | 50° | 86° | the heavy lift's stoop (not yet trusted: see below) |
| back: to the side | 30° | 62° | the same moment (not yet trusted) |
| shoulder: elbow turned out | -35° | -68° | the heavy lift |
| heel raised | 60° | 63° | the push |
| neck: nod | -50° | -56° | the heavy lift |

Not yet changed. Real ranges grow with the bend of the joint next to them (a hip opens and turns further flexed; a
knee twists further bent), so the right change is ranges that depend on the bend, as the hip's forward already does
on the knee's, not wider fixed numbers.

**Not measured on recorded motion at all**: the wrist's bend and the forearm's roll read 0 in every frame. The rig works
them out only when it aims a hand itself (`bent`, `rolled` in `solve`). They must be measured from the bones.

**Hands in the thighs.** Mixamo's hands are 6 to 9 cm inside his thighs in the heavy lift and the chair sit, and the
skin check alone finds 6.6 cm there: his thighs are thicker than the actor's. The body's shapes are measured from his
own skin, so this is the recording not fitting him, and it is what step 3 is for.

**What these changes did to the lab's own moves** (every move baked dry, beside the code before, same body):
unchanged but for sitting down and standing up, whose peak went from 122% to 143% (the left shoulder as he rocks back:
the search now finds a pose with the elbow turned out 46° where it found 41°; already over its cap before), and the
slime, a frame either way. `__POSE__.fuzz(110, 1)`, clean before, now finds the left hand 2.1 cm in the thigh: the
straight arm's noisy "turned out" had been refusing that pose by chance. The rules' shapes miss it (seeds 2 to 4 find
the same kind before and after); it wants the inside check mended, not the noise back.

### The ranges set from people (19 December 2026, second round)

The owner: real people do this; a recording must not be thrown out for going past a number that was guessed. So:

- **Ranges that grow with the joint beside them** (`flexed` in poseRig.ts): the knee's twist from ±20° straight to
  ±40° at a right angle; the shin over the foot from 30° to 40° as the knee bends to 60°; the hip's opening from 45° to
  75° and its turn from 50°/-35° to 70°/-50° as the hip flexes to 90°.
- **Wider where people go**: the back's bend 50° to 90° and side bend 30° to 40°; the nod down -50° to -60°; the elbow
  turned in at the shoulder -35° to -70°; the heel 60° to 65°; the hip behind the body 20° to 35°; the wrist 72° to
  85° (the lab's own; the animation check keeps `BODY_LIMITS.wristDeg`).
- **The wrist on recorded motion** is measured from the bones (`wayFromBones`): people stay inside the forearm's roll
  range, which was set on the first hero.
- **The hip's turn** is now read as a clinician reads it (forward, then out, then about the thigh's length; Grood and
  Suntay), from the thigh's bone. Read from the way the knee points against a way ahead, it was noise with the knee
  straight (94°) and with the thigh behind the body and the knee bent (the run, 78°); as a twist against the standing
  line, it drifted in a deep squat (90°). Checked on poses whose turn is known: feet out 20° reads 23°, in 20° reads -19°.
- **A hand at his side rests on his hip and thigh** (the 2 cm of give a hand on its knee has), in poses read from a
  recording.

After it, every rule holds every person in his walk, run, Lifting Object, Lifting, Push and the chair sit and stand, but
for two frames of Lifting Object: the back bent 86° (90° allowed now) and **its side bend 62°**, which no person does:
not trusted, it is to be looked at (the back read as three equal turns, from an actor whose pelvis and back share a
stoop differently).

**Looked at (third round, `scripts/runs/back-side-bend.js`): it is mostly real, and the reading is not at fault.** At
1.2 s of Lifting Object the line through his shoulders is 47° from the line through his hips, seen from the front of
the pelvis (the hips' line 4° off level, the shoulders' 43°: he drops one shoulder far down in a 74° stoop); with the
collarbones' shrug left out, 44°. Not under 40°, so not a misreading by the test set for it. The split of the back into
three equal turns is cleared (the three bones' own side bends, read one by one and added, come to 63° against the
rule's 62°, within 1° on every frame), and so is the measure (it reports that sum). The 15° between 62° and 47° is two
ways of saying a side bend: the rule adds each bone's bend about its own fore-and-aft line, and under a deep stoop the
upper bones' lines point down, so their bend shows less from the front. Tried in the run file, not kept: reading the
side bend from the shoulder joints (it counts a shrug as the back: Lifting at 1.3 s reads 20° with a back bent 3 to
5°), and from the chest's own line (44° at 1.2 s, but then a lab pose with the same turns would read 44° where it
reads 62° today). **For the owner to choose**: keep the sum of the bones' bends (the recording is then past the rule,
62° against 40°), or read the bend as seen from the front (lab poses that bend forward and sideways together would
read less). Either way two frames of Lifting Object stay past 40° (42° and 44° seen from the front).

What it did to the lab's own moves (each baked without saving, beside the code before): idle, walk, run, the berries,
the axe, the slime, stretch, looking at his hand unchanged or easier (the high berry 43% to 30%, the rabbit 12 broken
frames to 8). **Sitting down and standing up**, already over their cap (122%), now peak at 286%: the search, with more
room, finds the right arm reaching back over his head as he rocks back. **The log lift** is now 4 frames off balance by
1.1 cm at the touch: with the back allowed further, the search stoops deeper. The game is untouched (it plays the moves
as baked; nothing was baked again). `__POSE__.fuzz(110, 1)` is clean again; seeds 2 to 4 find what they found before.

## 3. A recording bent onto a thing (`__POSE__.warp`)

Motion warping, as games do it: every frame of the recording is read as a lab pose; at a few key moments the pose is
fitted (the hand pulled onto the thing, the body following under the rules, starting from the recorded pose, the
search charging for every change from it); what each fit changed is spread smoothly over the time between keys and
added to every frame. The recording's timing and small motions stay; only what the thing asks changes. A hand that
takes nothing rides on the chest as recorded. Then it is baked and every frame judged.

`npm run play -- "?pose&body=hero_base&to=3.2" run=scripts/runs/warp-lift.js` bends Mixamo's Lifting (one hand; it
takes at 1.50 s, the palm 2 cm up, 29 cm ahead) to a thing at 5, 30, 60, 90 and 120 cm, trying the thing at several
distances ahead for each and keeping the best:

| Height | Ahead | Palm at the touch | Worst stress |
|---|---|---|---|
| 5 cm | 39 cm | 6 cm off (the fingers stop at the ground) | 60% |
| 30 cm | 29 cm | 1.2 cm off | 52% |
| 60 cm | 19 cm | 12 cm off | 104% |
| 90 cm | 59 cm | 15 cm off | 150% |
| 120 cm | 69 cm | 20 cm off | 155% |

**Within its own band a recording bends well; past about 30 cm it is the wrong recording.** Lifting is a ground pick:
a wide, staggered stance and a 94° stoop. Fitted to 90 cm, standing up from it put the hips past their range (the
stance) and, with the thing at his belly, the elbow folded into the waist. That is the log pilot's lesson again
(docs/animation-pipeline.md: past about 10 cm drawn, the wrong recording). So the plan's step 4 is not a nicety: **a
recording for each height band** (ground, knee, waist, chest, overhead), each bent only across its band, and **where he
stands is part of each** (the game walks him to the spot the move was made at, docs/baked-uses.md).

Still wrong in all of them, as first made: the free hand starts 2.3 to 2.6 cm in the thigh (past the 2 cm a resting
hand has) and the skin check finds 6 to 7 cm of skin in skin somewhere in each: the recording's arms on his thicker
body. (Mended in part: the next section.)

Learned on the way: `&debug` on the run prints what the recorded pose breaks at the touch and what standing up from it
would break, which is how the stance was found.

### The free hand kept out of the body (19 December 2026, third round)

In `warp`, a hand that a key does not name is now cleared at that key: on the frame the move will have there (the
recording, the fit's differences, the hand carried by the chest), if a rule finds its wrist, hand, fingers, thumb or
forearm inside him, it is moved along the line through his shoulders, away from the middle of the thigh it is in, a
centimetre at a time and 8 cm at most, until none does. The move is kept in the chest's frame and eased between keys
like the rest. A key may have no palms (nothing is pulled; only this is done), and a whole warp puts one at 0 s and
one at the end if none is there, so the first and last frames are cleared too.

Measured with `"?pose&body=hero_base&to=3.2&heights=0.05,0.3&aheads=0,0.1" run=scripts/runs/warp-lift.js`, before
(the code as committed in 7c6f34c) and after:

| Height | | Palm at the touch | Frames broken | Inside | Skin in skin | First fault |
|---|---|---|---|---|---|---|
| 5 cm | before | 6.9 cm off | 64 of 97 | 66 | 3.6 cm | 0.00 s, left fingers 2.4 cm in the left thigh |
| | after | 6.5 cm off | 62 of 97 | 59 | 3.8 cm | 0.13 s, left thumb 2.0 cm in the left thigh |
| 30 cm | before | 3.3 cm off | 29 of 97 | 31 | 3.2 cm | 0.00 s, left fingers 2.4 cm in the left thigh |
| | after | 3.2 cm off | 24 of 97 | 18 | 2.5 cm | 0.17 s, right thumb 2.3 cm in the right thigh |

At 0 s the left hand was 5.7 cm in the thigh at its deepest (the 2.4 cm was only the first fault listed) and came clear
4 cm out; at 0.3 s it was 2.5 to 3.4 cm in and came clear 1 to 2 cm out; from 0.6 s on and at the end it was clear as
recorded. The palm's miss is no worse. **The count is down, not well down, and it is not done.** The run now says what
is inside what and when (`inside, by what`), and that names the two things left:

- **The hand that works is never cleared.** It is named at every key, and its way down is the recorded path moved
  toward the thing; as the crouch is refitted that path goes through his own thigh: at 30 cm the right thumb 2.9 cm in
  for 10 frames (0.17 to 0.47 s); at 5 cm the right thumb, fingers and hand in the thigh and then the shin from 0.20 to
  1.20 s, 8.6 cm at the deepest. Only the touch is a contact; the keys before and after it are places the hand passes
  through, and should give way to the body (a `through` on a warp's key, as the lab's own keys have).
- **Between keys the free hand goes back in.** It is cleared every 0.3 s, to the first centimetre that is clear, and
  the move eases from 4 cm to 2 cm to none while the thumb is still beside the thigh: 8 frames at 30 cm (0.20 to
  0.53 s, 2.7 cm), 14 at 5 cm (3.3 cm). It wants clearing on a time line of its own (every 0.1 s, on the frame as
  eased), with a centimetre to spare.

The numbers in the brief for this round (107 and 117 frames inside; palms 6.4 and 1.2 cm off) were not what this
command gave on the committed code (66 and 31; 6.9 and 3.3 cm). With `aheads=0,0.1` the distance now picked is 29 cm
for the thing at 5 cm and 39 cm for 30 cm, the other way round from the table above, so the table above was made on an
earlier state of the rules or of the pick. At 5 cm and 29 cm ahead the move is a poor one whatever the free hand does
(stress 100% at the right shoulder, 31 frames past a range, 12 in the ground).

All five heights again, after it (the run with no `heights` or `aheads`; sheets of each in `scratch/shots/`):

| Height | Ahead | Palm at the touch | Frames broken | Inside | Worst stress |
|---|---|---|---|---|---|
| 5 cm | 29 cm | 6.5 cm off | 65 of 97 | 62 | 100% (right shoulder, 0.27 s) |
| 30 cm | 39 cm | 3.2 cm off | 25 of 97 | 21 | 52% |
| 60 cm | 59 cm | 13.6 cm off | 45 of 97 | 9 | 92% (right wrist) |
| 90 cm | 59 cm | 15.3 cm off | 67 of 97 | 18 | 145% (right wrist) |
| 120 cm | 59 cm | 21.1 cm off | 68 of 97 | 11 | 178% (right wrist) |

The band is as before: good at 30 cm, the wrong recording from 60 cm up (in the sheets he crouches under a thing at his
chest). **A fit is not the same twice** (the cause was found in the fourth round, below). The thing at 5 cm, 29 cm ahead, gave 59 frames inside when two distances had
been tried before it and 62 when four had, and the free hand was moved at 0.3 s in one and not in the other: something
of the lab's state goes from one fit into the next (the pose the search starts from is set, so it is something else
the search reads). Until that is found, two runs are only to be compared when they make the same calls in the same
order, as the before and after above do.

### The hand that looked broken, the rest of the clearance, and fits that repeat (fourth round, the same day)

The owner, on the sheet at 90 cm: the hand looks broken. It was. **A hand sent to another place kept the way it
pointed in the world**, the recording's: fingers down, for a thing on the ground. Taken to his chest on a forearm that
now pointed forward, it was bent back on the wrist past its range (the right wrist 145% at 90 cm, 178% at 120 cm).
Now the hand keeps the wrist it had: in every frame its palm is turned as its forearm has turned from the recording's
(`bent` in `warp`; the forearm's line elbow to wrist, from the recorded pose as the solver makes it, so that a frame
nothing was changed in has its hand exactly as read; done twice, since turning the hand moves the wrist a little).
At 90 cm: 67 broken frames of 97 became 22, the worst stress 145% (the wrist) became 77% (the shoulder), and the wrist
at the touch reads 3%, bent 10°.

**The palm's miss in the tables above was not the move's.** "Palm N cm off" is said of the fit of the body, in which
the hand is not aimed (it lies along the forearm). In the move itself the palm is aimed at the thing, and the run now
says that too (`in the move at the touch`): 0.0 cm off at 5 and at 30 cm.

**The clearance is on a time line of its own**, as the third round asked: every tenth of a second, on the frame as it
is eased there, each hand a rule finds inside him is moved out along the line through his shoulders (its own side
first, the other way if that does not clear it), a centimetre at a time and 8 cm at most, and then a centimetre more;
eased between. Only at a key that is a contact is a hand left where it was sent: a key of `warp` may be marked
`through` (the hand is on its way), and `warp-lift.js` marks every key but the touch. A key with no palms is now left
out (as a mark with no differences it would have undone the fits either side of it).

**Why a fit was not the same twice**, found by the reviewer of the third round's change: a solve moves the upper-arm
bones toward a far hand (the shoulder coming forward, up to 6 cm), and only the next solve puts them back. A recorded
frame was put on the bones by setting the hips' place and the bones' turns, so it was read with the shoulders where
the last pose solved had left them: the palm read up to 6 cm off the recording, differently each time. Every bone is
now put back where it stands before a recorded frame is set (`recorded` in `warp`, `posed` in `bakeFrom`, and the run
file). An agent set to find the cause without being told it came to the same one by measuring: the same fit asked
three times gave the palm 3.1, 1.2 and 2.8 cm off, the upper-arm bones 2.3 cm from where they stand before the second;
`scripts/runs/fit-twice.js` is its check, and now gives the same note and score three times to the last figure. One
more of the kind is still there, not met yet: a straight limb keeps the way its knee or elbow pointed in the last
solve (`wayFromBones`). Also from that review: a fault printed as 0.0 cm was read as clear, and is not now; the count of frames inside
counted a frame once for each point of a limb, and counts it once now.

**The fingers are read** (`PoseRig.readFingers`, the inverse of `curlFingers`; made by an agent in a worktree of its
own, checked by `scripts/runs/fingers-read.js`). They were the standing pose's in every recorded frame, so a hand
never closed on what it took. Fingertips now come back within 1.9 cm at worst in Lifting (4.4 cm before) and 2.8 cm
in Lifting Object (6.1 cm); typical 0.1 to 0.9 cm. Not within 1 cm: the recordings spread and roll the knuckles and
the thumb (up to 31° at a thumb's first joint), which the lab's fingers cannot do; only the curl is read. The round
trip of the limbs is the same to the byte.

The same command as the third round (`heights=0.05,0.3&aheads=0,0.1`), from the start of the day to now:

| Height | | Frames broken | Inside | Other rules | Worst stress |
|---|---|---|---|---|---|
| 5 cm | as committed in 7c6f34c | 64 of 97 | 66 | range 34, stress 39, reach 18, ground 12 | 100% |
| | third round (cleared at the keys) | 62 | 59 | range 31, stress 41, reach 15, ground 12 | 100% |
| | wrist kept, cleared every 0.1 s, `through` | 59 | 3 | range 49, stress 54, reach 32, ground 12 | 100% |
| | bones put back before each recorded frame | 23 | 8 | range 6, stress 11, reach 5, ground 10 | 100% |
| | fingers read | 21 | 9 | range 5, stress 10, reach 5, ground 10 | 100% (right shoulder, 1.00 s) |
| 30 cm | as committed in 7c6f34c | 29 of 97 | 31 | reach 12 | 55% |
| | third round | 24 | 18 | reach 12 | 52% |
| | now | 12 | 0 | reach 12 (the left leg at full stretch, its foot 1 cm short) | 52% |

At 30 cm nothing is inside him at any frame and the skin check finds 2.4 cm (3.2 cm before). At 5 cm, 29 cm ahead,
what is left is the working arm on its way past his own knee (the right forearm 3.8 cm in the thigh for 3 frames, the
thumb for 2, and the right shoulder at 100% as the hand is moved 8 cm out and is still 3.6 cm in): there the hand
wants to go round the knee in front, not sideways, or the thing wants to be further ahead (the pick of distance still
scores the fit of the body, not the move).

All five heights (the run with no `heights` or `aheads`; made before the fingers were read, which moved 5 cm from 23
broken frames to 21 and nothing else at 30 cm; sheets of each in `scratch/shots/`):

| Height | Ahead | Palm in the move at the touch | Frames broken | Inside | Worst stress |
|---|---|---|---|---|---|
| 5 cm | 29 cm | 0.0 cm off | 23 of 97 (stress 11, ground 10, inside 8, range 6, reach 5) | 8 | 100% (right shoulder) |
| 30 cm | 39 cm | 0.0 cm off | 12 (reach: the left foot 1 cm short) | 0 | 52% |
| 60 cm | 49 cm | 0.0 cm off | **0** | 0 | 52% |
| 90 cm | 59 cm | 0.0 cm off | 7 (reach 5, stress 2) | 0 | 77% (right shoulder) |
| 120 cm | 59 cm | 0.0 cm off | 11 (reach 10, stress 1) | 0 | 76% (right shoulder) |

**Fits repeat now**: the rows for 5 and 30 cm are the same to the last figure whether two distances were tried before
them or four (they were 59 and 62 frames inside before the bones were put back).

**This changes what was concluded above.** Most of what broke from 60 cm up was not the recording's stance: it was the
hand pointing as recorded (the wrist) and the shoulders read where the last solve had left them. By the rules, Lifting
now bends to a thing at 60 cm with nothing broken, and to 120 cm with a foot 1 cm short. **But the sheets show what no
rule measures**: he still goes down into the recording's crouch to take a thing that is at his chest (the fit keeps as
much of the recording as the body allows, and the crouch is allowed). A person would not. So a recording for each
height band is still wanted, for how it looks and not for the rules; and a measure is missing (how far he lowers
himself beyond what the reach asks), which is the next number to build before a height is called good.

After the fourth round, run again and set beside the same baseline: every lab move baked without saving and the fuzz
for seeds 1 to 4, line for line the same; `rules-vs-people.js` the same (with the fingers read, nothing new is inside
anything). Lifting as recorded, whole (`bake-mixamo.js`, 7.23 s): 94 broken frames of 218 (inside 154, ground 12),
60% at most: the recording as it is, with its hands in his thighs, which the warp now clears and a plain bake does not.

Sitting down and standing up, given to an agent for 12 minutes (it took 40): not mended, nothing changed. What it
found: both peaks are single frames a third of the way **between** two keys (2.50 s, the left shoulder 144%; 2.67 s,
the right shoulder 286%), not at a key: the search moves each free hand 3 cm a step, separately at each of the four
keys of rocking back, and the straight line between two of the places it chose passes up behind the shoulder. Hands
on the thighs at the knee all the way back (as the low berry's free hand) was tried and undone: the shoulders were
cured (72%) but the left wrist went to 273% (the forearm rolled 175°) and 27 frames broke where 11 had. What it wants
is the free hands eased in the chest's frame between those keys, or one place for them through all four.

### Pictures of a warped move

A picture taken straight after `showAt` showed him standing, for any move. The cause was not the warp: the lab draws
in its frame loop, and a run file that sets a pose and takes a picture in the same breath (`P.showAt(...); await
shot(...)`: nothing waits) never lets a frame come, so the canvas still held the last one drawn. `showAt` and `seek`
now draw at once (`draw()` in poseLab.ts, which the frame loop uses too). A warped move also puts the lab's log and
shelf away, as a loop does: the hand was going into the log that lies where the thing is.

`warp-lift.js` now takes six pictures of each height from the side of the working hand (start, half way down, the
touch, a third and two thirds of the way up, the end), the thing as a red ball, on one sheet:
`scratch/shots/warp_<height>_sheet.jpg` (`warp_0_05_sheet.jpg`, `warp_0_3_sheet.jpg`). Looked at: at 30 cm the palm is
on the ball at the touch and he stands up with the hand before him; at 5 cm he stoops to the ground with the free arm
up behind his back, as the recording has it.

### What the third round did to everything else

Nothing, as meant: it touched only `warp`, how `showAt` and `seek` draw, and the run file. Run before it and after it
and set side by side, line for line the same: every lab move baked without saving (sitting down and standing up still
11 broken frames of 172 and 286%, the log lift 4 frames off balance, the high berry 30%, the rabbit 8 broken frames;
walk, run, idle, the axe, the slime, stretch as written in index.json or easier), `__POSE__.fuzz(110, s)` for s = 1 to
4 (1 clean; 2 to 4 the forearm and hand 2.2 to 2.4 cm in the belly or thigh, as before), and
`scripts/runs/rules-vs-people.js` (one rule past: the back's side bend, 62°, above). Sitting down's 286% is not mended.

## Two ranges for each rule (19 December 2026, evening)

Widening the ranges to what people do was right for judging a recording, and wrong for the lab's search, which then
chose the new room: sitting down went from 122% to 286% and the log lift 4 frames off balance. So there are now two:

- `AXES`: what a person can do, with ranges that widen with the joint beside them (`flexed`). Recordings are judged by
  these: `bakeFrom`, `warp` (its fits and its bake), and `rules-vs-people.js`.
- `SEARCH_AXES`: what the lab's search may choose, the ranges as they were before this work (nod -50, back 50 and 30
  to the side, elbow turned in -35, wrist 72, hip behind 20, hip turned in -25, heel 60), and none widen. Every move made
  by the search, and its bake, is judged by these.

`PoseRig.ranges` says which ('search' unless a recording is being judged). How a lean is split between the pelvis and the
back no longer uses the back's range: it is `BACK_SHARE` (-20 to 50°), as before, in `solve`, `readPose` and the measure.

Measured, every lab move baked without saving, beside what `index.json` holds from their last bake: the log lift back to
0 broken frames and 78% (4 off balance with one range); sitting down and standing up 143% (286% with one range, 122%
before any of this: the rest is the straight arm's "turned out" fading, a fix of how it is measured, not a range: the
search finds the left elbow turned in 46° where it found 41°, as it rocks back, already over its cap); the slime 84%
(82); the rest as written or easier. `__POSE__.fuzz(110, s)`, s = 1 to 4: as before this work (1 clean). People against
the rules: one past, the back's side bend at 62° (above). The warp at 5 and 30 cm: 21 and 12 broken frames of 97 (23 and
12 before), the palm exact at the touch in both.

**One way to put a recorded frame on the bones**: `PoseRig.putFrame(names, frame, next, u)`. It puts every bone back
where it stands first, then the frame, then reads the joints' ways and the wrists. Four places had set bones by hand and
each had the same leak; `bakeFrom`, `warp`, `pose-reader.js`, `rules-vs-people.js` (which still had it), `warp-lift.js`
and `fit-twice.js` (but for its `&asbefore`, which shows the leak on purpose) now use it.

## Sitting on the stool, the first warped move in the game (19 December 2026)

`npm run play -- "?pose&body=hero_base" run=scripts/runs/warp-stool.js` (`&save=1` writes them) makes **sit on the stool**
and **stand up from the stool** from Mixamo's chair "Stand To Sit" and "Stand Up" (`chair_sit`, `chair_stand`). `warp`
keys now take `hips`, a place the hips are pulled to with the body following from the recorded pose. The stool's seat top
is 43.3 cm (`PLANS.stool.height`), so his hips go to 52.8 cm (`SEAT_UNDER` and half a centimetre: at exactly the seat
the rule reads "0 cm into the seat"). The sit came down to 46 cm: lifted 6 cm, from its landing (1.53 s) to its end. The
stand-up is from a higher seat (63 cm) and was recorded 36 cm further along: moved onto the sit's feet first, then its
seated part brought down onto the stool, eased back to the recording once he is up (1.90 s). Both land on the seat 0.0
cm off.

In play, **key G**: he sits where he stands (back up to a stool first); G again, he stands (`TRY_KEYS`).
`npm run play -- "?fair" run=scripts/runs/stool-try.js` films it from his side and gives the largest jump of a joint
between two frames. The first try had the right hand jump **33.5 cm in one frame** at the join: the sit ends with the
hands on the thighs, the stand-up begins with them on the knees. The stand-up now comes out of the sit's last pose over
its first 0.6 s: the largest jump is 4 cm (the head, as he drops onto the seat).

What the rules still say (judged as a person's): the sit 47 of 69 frames, most 132% (the hips turned in 46° as he
swivels his knees to sit, past 37°; his weight behind his feet as he lowers, 17 frames, the standing balance rule; a hand
at the seat's edge); the stand-up 43 of 147 (a hand at the seat's edge, the lab's seat being endless sideways, and
"-0 cm" readings at its edge; his weight leaving the seat as he rises). The stand-up's check is of its frames before the
easing out of the sit (it is done after the bake). Not yet a use of the stool: he does not walk to it or turn his back to
it; that wants a touch for the hips on a seat in `BAKED_USES`, and changes in game.ts.

**Sitting on the floor** has no recording: Mixamo has no sitting down to the floor (18 December). It stays the lab's
move on key 0.

## Did the lab need remaking for the new body?

Asked by the owner. What it measures from the body is hero_base's: the shapes a limb may not enter (from his skin),
the limbs' lengths, the standing pose, the ankle's rest. What is written as numbers, and was set on the first hero or
never measured: `ELBOW_WAY` (where an elbow points by itself), `FINGERS_AT_REST`, the forearm's roll range ("measured
on the hero", the first one), `SEAT_FRONT` and `SEAT_UNDER`, and his mass and strengths (book values for a grown man).
The roll range is to be checked against Mixamo once the wrist is measured from bones (above).

## The tools

| Tool | Run | Says |
|---|---|---|
| Pose reader round trip | `npm run play -- "?pose&body=hero_base&file=lift_heavy" run=scripts/runs/pose-reader.js` (`gait=run`) | How near the lab can say a recording: each limb's miss in degrees, hands and feet in cm |
| Rules against people | `npm run play -- "?pose&body=hero_base" run=scripts/runs/rules-vs-people.js` | Every rule's range beside how far Mixamo's people go on his body, and what goes inside what |
| Mixamo as a baked move | `scripts/runs/bake-mixamo.js` (`gait=walk` added) | As before, now judged on the pose it is in |
| A recording bent onto a thing | `npm run play -- "?pose&body=hero_base&to=3.2" run=scripts/runs/warp-lift.js` (`&heights=`, `&aheads=`, `&debug`) | The touch found in the recording, the palm sent to a thing at each height and distance, each baked and judged; where the free hand was moved out of the body; what is inside what and when; and six pictures of each height on a sheet, `scratch/shots/warp_<height>_sheet.jpg` |
| Fingers read back | `npm run play -- "?pose&body=hero_base&file=lift_light" run=scripts/runs/fingers-read.js` | How near each fingertip comes back when a recorded frame is read and solved, beside the standing fingers, and the turn lost at each joint |
| A fit twice | `npm run play -- "?pose&body=hero_base" run=scripts/runs/fit-twice.js` | The same fit asked twice, and again after another: must be the same to the last figure. Run it after any change to how a recording is put on the bones or to the search |
| The back's side bend | `npm run play -- "?pose&body=hero_base" run=scripts/runs/back-side-bend.js` (`&files=`, `&all=1`) | The rule's reading of the back's side bend beside the shoulders' line over the hips' seen from the front, frame by frame |

Recordings: `evolution-3d/mixamo/hero_base/` (`lift_heavy`, `lift_light`, `push`, `chair_sit`, `chair_stand`), converted
with `tools/blender/body_clips.py --fingers --out <file>.glb <clip>=<file>.fbx`.
