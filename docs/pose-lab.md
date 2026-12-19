# The pose lab: posing the hero by hand, under rules

Begun 15 December 2026. http://localhost:5173/?pose

## What it is for

To try, by hand, the idea that a body can be moved with no recorded animation at all: only **limits** (poses a body
cannot take are refused) and **stress** (poses a body would rather not take are shown, joint by joint). It is a place
to find out how far that idea goes before anything in the game is built on it.

The hero's own body (`public/assets/armour/set_hero_clean.glb`, with the game's tidied skin weights) stands alone on
a floor. No clip plays. Every pose is solved from where fifteen dots are.

## Using it

- **Drag a white dot**: hips, chest, head, each hand and its fingers, each elbow, each foot and its toes, each knee. Drag anywhere else to turn the view.
  A drag moves in the plane facing you, so use `side` to move forward and back, `front` to move left and right.
- The hips carry the body; the feet stay where they stand. The chest dot leans the trunk (the back takes 45% of a
  lean, up to its range; the pelvis turning on the hips takes the rest). An elbow or knee dot chooses which way that
  joint points. The fingers dot bends the wrist. The toes dot turns a foot on the ground, and the knee turns with
  it, since a leg turns at the hip; a knee by itself goes only 20° from where its foot points. A foot lifted off
  the ground stops carrying weight and hangs from its shin.
- **rules: stop me / only show**. Stopping, a drag goes as far as no rule breaks and then slides along what stopped
  it, and the rule is named at the top right. Only showing, anything can be posed and the broken rules are listed in
  red, with the joint's spot in purple.
- **body: follows the dot / stays as put**. Following, the parts nobody has placed (the hips, the lean and turn of
  the trunk, the nod of the head, which way the elbows point) go where the whole body is least stressed while the
  dot is pulled, so pulling a hand toward the floor makes him sit back, lean and turn. A hips, chest, head or elbow
  dot that was dragged is *placed*: it turns blue and stays put. A hand nobody has dragged hangs from its shoulder
  by its own weight. `let go of all` frees everything again; so does a pose button.
- **most stress**: no joint may pass this (70% to start with; 100% is no cap). It is a rule like the others.
- **heels up**: both heels off the ground, the feet on their toes. Following, the body lifts them by itself.
- **seat**: a seat behind him, its top at this height (under 15 cm: none). Its top is ground to the hips, and
  carries him when he is on it. The `sit` pose puts one there at 28 cm.
- Poses `sit` and `take from the floor` are done by pulling (the hips onto the seat; both hands to the ground
  ahead of the feet) with the body following, so they come out differently under a different cap.
- **hands: go with the body / stay in place**. Staying in place is for a hand on something.
- **carried**: a weight in the hands, in both or one. It moves the centre of mass and loads the arms, back and legs.
- The **spots** on the joints go from green to red with stress. On the floor, the green ring is what he stands on
  and the blue point is under his centre of mass.

## The rules (`src/game/labs/poseRig.ts`)

| Rule | What it refuses |
|---|---|
| range | A joint past what a joint does (`AXES`: every way each joint turns, with its ends). Some depend on another joint: the thigh comes further forward with the knee bent (90° straight, 125° bent: the hamstrings); the upper arm goes less far back when raised; the foot may be turned only 20° from where the knee points, and the whole leg 50° out or 25° in at the hip, so a leg cannot be twisted by itself. |
| reach | A planted foot, or a hand held in place, pulled off its place because the limb is at full stretch. |
| inside | A wrist, hand, fingers, thumb, forearm, elbow, knee, ankle or toes inside the trunk, the head or a leg. Each is tested as a small ball against oval tubes measured on the body's own skin, one slice for each bone. |
| ground | A wrist, elbow, knee, the hips or the head under the floor. |
| balance | The centre of mass, with what is carried, outside the ring round the soles (and round a hand or knee on the ground). |
| strength | A joint asked for more turning force than it has (`STRENGTH`). |
| stress | A joint under more stress than the `most stress` slider allows. |

**Stress** of a joint is the larger of: the turning force gravity asks of it over its strength; and how far it is
from **where a person keeps that joint at ease**, toward the end of its range. `AXES` gives each turn of each joint a
band of ease (an arm hanging to 30° lifted, an elbow bent up to 100°, a knee up to 25°, a back bent up to 8°, a
wrist up to 15°, and so on, loosely after the posture scores used for people at work, RULA and REBA). In the band
the joint costs nothing; from the band to the end of the range its stress goes from 0 to 1. Arms overhead are hard
(0.75) and not refused. The force on a standing leg comes from the ground pushing up
through the sole; the weight is shared between two feet by where the centre of mass is between them.

## What is guessed and what is measured

- Measured on the hero: bone lengths, the soles, the shapes a limb may not enter, the skin crushed (the same count
  as the animation check, `BODY_LIMITS.skinCrushed`).
- From books, for a grown man, not the hero: his mass (70 kg), each part's share of it, each joint's strength.
- Round numbers from anatomy: the ranges. Loosely from RULA and REBA: the bands of ease.

## What it does not know

- **Movement.** It makes poses, not the way from one to the next.
- **What looks like a person**, beyond stress: with `body: follows` it chooses the least-stressed pose it can find
  by small steps from where it is, which is not always the least there is, and depends on the way the dot came.
- The fingers do not move, the forearm does not turn palm up or down, the feet do not come up on their toes, and the
  shoulders do not shrug.
- With a hand or knee on the ground the legs and back are still charged with the whole weight (the panel says so).
- The "inside" rule tests balls along each limb against oval slices of the body, not skin against skin. The random
  test below holds it to the real skin: the worst it lets through is about 2 cm, the animation check's own limit.
- One arm is not tested against the other arm.

## From a script

```js
__POSE__.preset('squat');                       // stand, squat, bend, reach up, reach forward, one leg
__POSE__.pull('left hand', 0.2, 1.4, 0.3);      // as a drag does; returns the rules that stopped it
                                                // dots: hips, chest, head, left/right hand, fingers, elbow, foot, toes, knee
__POSE__.move((p) => { p.hips.y -= 0.2; p.load = 20; });
__POSE__.enforce(false);                        // rules only shown
__POSE__.read();                                // broken rules, balance, skin crushed, every joint's numbers
__POSE__.view(-4.6, 0.9, 0);                    // camera
__POSE__.dots();                                // where each dot is on the page, for dragging with the mouse
__POSE__.skin();                                // how deep each forearm, hand, shin and foot is in the real skin, now
__POSE__.fuzz(110, 1);                          // the random test: 110 pulls, seed 1 (about 10 s; see below)
__POSE__.put(found[0].pose);                    // show a pose the random test found
__POSE__.aim('left', [0.2, 1, 0.3], [0, 0, 1], [0, 1, 0]);  // a palm at a place, fingers ahead, facing up
__POSE__.handView('left');                      // the small close view of a hand: 'auto', 'left', 'right', 'off'
__POSE__.lookAtHand('left');                    // the main camera close on a hand
__POSE__.marks(false);                          // hide the dots and spots, to see the body and hands bare
__POSE__.play('pick up the log');               // an action, in time, on the page
__POSE__.rehearse('pick up the log');           // the same frame by frame, not drawn: where a rule broke on the way
__POSE__.seek('pick up the log', 1.2);          // stand him at a time through it, to look
```

## First findings (15 December 2026)

- Pulling the hips straight down stops at 0.57 m (from 0.68) on the **ankles**: 30° of shin over foot. Down and
  back, it goes to 0.27 m and stops on **balance**, the centre of mass at the heels, until the chest is leaned
  forward. Both are what a person meets.
- Arms straight ahead hold 37 kg before the shoulders give out; bent over (`bend`) with 25 kg hanging from the hands
  the back is at 86% of its strength.
- The `squat` pose keeps every rule with 423 skin triangles crushed (limit 550); standing is 113. Its most stressed
  joints are the hips (0.87: forward 112° of 125°).

## Second round (15 December 2026): what the owner found, and why

- **A hand could go into the head.** Two causes. Only the centres of the wrist and knuckles were tested, so the
  palm and fingers went in before either centre did; and each shape was measured on the skin its own bone pulls
  hardest, which for the pelvis and chest is a small patch (the pelvis came out 5 cm wide). Now each limb point is
  a ball with a radius, the fingers and thumb are tested, and the trunk's slices take all the trunk's skin at that
  height (the pelvis is 18 cm from its middle to its side).
- **A leg could be twisted by itself.** The knee dot swung the knee while the foot stayed flat and forward, and a
  nearly straight leg was not measured at all. Now the turn of the whole leg at the hip and the turn of the foot
  from the knee are both measured about the leg's own length, straight or bent, and both have ranges.
- **Stress knew only the ends of the ranges.** An arm held overhead read as no stress. It is now measured from the
  band where a person keeps each joint.

## The random test: the rules held to the real skin

`__POSE__.fuzz(steps, seed)` pulls dots chosen by chance (the same chance for the same seed) to places in and round
the body, half of them aimed at a part of the body, with the rules stopping them. After each pull it asks two
things. Was any rule left broken? And is any forearm, hand, shin or foot inside the rest of the body, asked of the
real skin (`src/game/labs/poseSkin.ts`: for a spread of skin points on each limb, whether the body's surface wraps round
it, as the animation check does)? It returns every case deeper than 2 cm with the pose that made it.

**Run it after any change to the rules or to the body**, with three or four seeds. It is the check that a hand in
the head would have failed.

What it found on its first runs (15 December 2026), over about 800 pulls each time:

| | Deepest limb in the body | A rule left broken |
|---|---|---|
| The rules as the owner tried them (second round) | 4.0 cm: hand in thigh, forearm in waist | a pose stopped exactly at a limit read back as just past it, and the dots then jammed |
| Forearm and shin tested along their length, shapes the full size of the skin, the feet given shapes | 2.2 to 2.5 cm, one case in every two runs: shin against shin, forearm against belly | none |

The jam was the last digit of a number: a search now counts a rule as broken a hair before its limit, and a pose
that was taken is read a hair after it (`hair` in poseRig.ts).

## Third round (15 December 2026): the freeze, the stress cap, and the body following

**The freeze.** From a pose that broke a rule, a move was taken only if it broke *less*. One shoulder a hair past
its range (which the drag itself could leave, before the `hair` fix) and every other dot was refused: the owner's
picture shows a right hand refused for the left shoulder's 17° of 17°. Now a move may not *add* to what is already
broken, and nothing else is asked of it; a hand moves 0.39 m with the other shoulder 17° past its range.

**The cap on stress**, and how far it lets a hand go from standing, the body following (left hand pulled to 0.10 m
up, 0.35 m ahead; right hand pulled to 1.75 m up):

| Most stress | Lowest the hand comes | Highest | What gives first |
|---|---|---|---|
| 40% | 0.65 m | 1.44 m | knees and ankles at 0.31, the shoulder at 0.40 |
| 60% | 0.52 m | 1.53 m | hips and knees |
| 80% | 0.35 m | 1.53 m | ankles, hips |
| none | 0.19 m | 1.53 m | hips 0.89, back 0.88 |

So 40% does keep him looking easy, and it also keeps his hand above his knees: nothing on the ground can be
taken under it. A cap is a setting for how the pose *looks* at rest, not for what he may do; taking something from
the ground needs 80% or more on this scale.

**The body following** is a search by small steps (each free part a step either way, and several at once by
chance, since sitting back needs the hips down and back while the trunk leans). Its cost: every joint's stress
squared; the worst joint counted three times; steeply more past 70%; a hand's distance from where it was pulled;
the centre of mass within 4 cm of the edge of the feet; the head off level. Without the steep part it ran the
ankles to 99% and stopped at 0.53 m with no cap, worse than with a cap of 80%.

What it gives: reaching low he stoops with soft knees, turns the shoulder of the reaching arm forward and lets the
other arm hang; lifting a foot, his hips go over the other foot first (0.18 m) and the foot then comes up.

## Fourth round (15 December 2026): low stress and not natural

The owner's picture: a hand dragged in front of the waist, every joint under 30%, and the arm turned about its own
length so the palm faced up and the elbow pointed the wrong way. **The cause was a turn nobody measured.** A
shoulder was scored on where the upper arm points (lifted, back, across) and not on the arm's turn about its own
length, so that turn cost nothing; and the body following a dot swings the elbows by chance, so with no cost it
left them wherever chance put them.

`AXES.shoulderTurn` now measures it: how far the elbow points from where it points by itself (`ELBOW_WAY`: behind,
below and a little out, from the chest), about the line from shoulder to wrist. At ease from 10° in to 25° out;
it goes 35° in (the elbow toward the back) and 90° out. The same hand place now comes out with the elbow by the
side and the forearm forward, turn -2°; over six other places for the hand it settles between -17° and 36°.

The lesson for the next "low stress but wrong": look for the turn that is not in `AXES`. Still not in it: the
forearm turning palm up or down (the hand goes with the elbow), and the shoulder shrugging.

## Fifth round (15 December 2026): the scale, sitting, the floor, and the flicker

The owner: at 40% he could do little, 65 to 70% was better, he could not sit or take a thing from the floor, and
the body following a dot flickered.

**The scale was that of standing.** The bands of ease were those of a person standing at work, so a knee or a hip
at a right angle read as far from ease: sitting was 65% and a squat 87%. A bent knee is hard standing because of
the turning force on it, which is counted apart. The bands now run to the middle of each range (knee and elbow to
110°, hip to 95°, back to 20°, ankle to 15°), and stress from the angle begins only toward its end.

**Sitting.** There was nothing to sit on, and nothing but feet carried weight. Now a seat (`rig.seat`), and the
weight is shared between feet, knees on the ground and the seat by how near under the centre of mass each is.
On a 28 cm seat every joint is under 12%.

**The floor.** Three things stopped a hand short of it: the ankles (30° with the heels down), fingers held straight
on from the forearm going into the ground before the wrist got low, and the search (below). Now the heels lift
(the foot turns on the joint of the toes, and what he stands on shrinks to the front of the sole), and the wrists
bend while following. How low the fingertips come, from standing:

| Most stress | One hand | Both hands (`take from the floor`) |
|---|---|---|
| 40% | 0.20 m | does not start |
| 55% | 0.08 m | 0.16 m |
| 70% | 0.13 m | 0.12 m |
| 85% | 0.01 m | 0.07 m |
| none | 0.01 m | 0.03 m |

So one hand touches the ground at 85%, and a thing 10 cm or more high can be taken in both hands at 70%.

**The flicker** was measured before it was mended: `__POSE__.replay(dot, x, y, z)` plays a drag back and gives how
far the hips travelled over how far they ended from where they began (1 is a steady move).

| | Hand to the floor | Hand high | Hand to the side | Foot lifted |
|---|---|---|---|---|
| As the owner had it | 5.6 | 3.8 | 5.3 | 2.4 |
| Now | 1.6 | 1.9 | 2.2 | 1.0 |

Its causes: every frame the search tried new moves by chance and kept any that gained a ten-thousandth, so the
body wandered where the cost was flat; and what was drawn jumped from pose to pose. Now moving costs a little,
a gain under 0.002 is not taken, the search rests once it finds nothing until the dot moves, and what is drawn
follows the pose a part of the way each frame.

**The search was caught by small steps**: the knees went forward until the ankles stopped them, and sitting back
was then uphill both ways, so how low a hand came went up and down with the cap (0.58 m at 70%, 0.13 m at 85%,
0.34 m with none). It now also tries the ways a person gets low (`WAYS` in poseLab.ts: stand, stoop, half squat,
squat, squat on the toes), each part of the way and all the way from where he is. That is strategy written by
hand, and the first place where rules and stress alone were not enough.

Not done: a knee on the ground is counted as carrying weight but no pose button kneels.

## Sixth round (15 December 2026): sitting on the ground

`sit on the floor`. What it took:

- **The ground carries the hips** as a seat does: under the hip joints, and along the thighs where they lie on it.
  (The hips used to be refused under 12 cm; the skin he sits on is 9 cm under the hip bone.)
- **A foot rests on its heel.** With the hips low and the foot more than 0.3 m ahead of them, the foot is not laid
  flat: it hangs from its shin as it does standing, toes up, and touches the ground at one place. Flat, the ankle
  would be bent 90°, twice what it goes.
- **A knee points up when the leg is laid out.** Which way a knee points was asked along the ground ("ahead"); with
  the leg itself pointing ahead that says nothing, and the knees folded down into the ground. `kneeWay` adds "and
  up", which changes nothing with the leg under him.
- **A hand nobody placed hangs no lower than 0.2 m**, so its fingers clear the ground.
- **He is put there, not led there.** Between standing and sitting on the ground no pose balances without the
  hands, which is how a person gets down, so the button sets the pose and lets the body settle under the hips.

What comes out: hips on the ground, knees 21 cm up, feet on their heels, the trunk leaning back 24°; no rule
broken, the hips at 48% (forward 105° of 121°) and the back at 46%. Leaning back is the search easing the hips,
as a person does. His hands hang behind him and do not yet carry weight: propping on them would ease the back.

## Seventh round (15 December 2026): sitting, the hips at 100%, and his boots out of reach

The owner sat him upright on the ground: hips at 100%, and a hand could not be brought to a boot.

**The number was right and the cause was the trunk.** Sitting with the knees up, the thighs are already 117°
forward of the pelvis, of the 119° a hip goes with the knee that much bent. But a lean of the trunk was always
split in one share, 45% to the back and 55% to the pelvis turning on the hips, so 4° more lean was refused by the
hips with the back bent 2° of its 50°. A person whose hips are at their end rounds his back.

Now the back rounds by itself (`curl` in the pose, the `round back` slider, and a part the body varies while
following). The chest dot gives the pelvis as much of a lean as the hips allow and the rest to the back, worked out
from where the dot is pulled and not from the pose before, so it comes out the same each time (standing it is as
it was: a pull to 45° forward is lean 45°, curl 0°; sitting, lean 3°, curl 37°).

Sitting on the ground, both hands pulled to his toes: the back rounds 47° to 49° and the fingertips come within
0.11 m of the joint of the toes (the hands are on the boots) at a cap of 70%, the back at 69% and the hips at 70%.

## Eighth round (15 December 2026): actions, and picking up a log

The `do` buttons: **pick up the log**, **put the log down**, **pick a mushroom**, **take from the shelf**,
**sit down**. Each is a few key poses that the solver works out from where the thing is: both hands are sent to
the log's ends, the body follows, the weight comes into the hands and the body finds how to carry it, the hands
go to the knees and then to the chest. No pose is written down and no clip is played. Between keys the pose is
blended with the ease of a hand's own movement (slow, fast, slow). A long stage is solved at places on the way
too, so that the way there keeps the rules and not only its end.

`__POSE__.rehearse(name)` goes through one at 30 frames a second without drawing it and gives, for each key, the
most stressed joint and how far the hands were left from where they were sent; and over all the frames, how many
broke a rule, the most stress and when, and the deepest a limb was in the body's real skin.

| Action | Frames breaking a rule | Most stress | Limb in the skin |
|---|---|---|---|
| pick up the log (17 kg), cap 80% | 0 of 95 | hip 75%, taking its weight | 0 cm |
| put the log down | 0 of 95 | back 78% | 0 cm |
| pick a mushroom, cap 70% | 0 of 65 | ankle 65%, on the way down | 0 cm |
| take from the shelf | 0 of 59 | shoulder 30% | 0 cm |
| sit down | 17 of 43, balance | hip 36% | 0 cm |

Sitting down breaks balance for its last 0.6 s, and that is so of a person: the last of sitting down is a fall
onto the seat.

What picking up the log took, each found by a rehearsal and not by looking:

- **The game's hold of a log on the ground is at the edge of this body.** `TWO_HAND_HOLD.wristOnGround` has the
  wrists 16 cm up. With no cap at all his hands were 5 cm short of it with the back at 93% (his arm is 0.44 m,
  as docs/clip-workshop.md found). He now takes it by its ends, the wrists 25 cm up and a little outside them,
  the fingers down the end faces.
- **The shoulder comes forward on a long reach**, up to 6 cm (`AXES.shoulderReach`), as a person's does.
- **The straight blend between two good poses was not good**: standing to squatting passed through the knees
  forward and the ankles at 91%. Hence the places solved on the way.
- **The weight was refused, not carried.** Put into his hands under the rules, 17 kg stopped at 6 to 11 kg: more
  tipped his centre of mass past his toes, and nothing asked the body to move back. Now the weight is put there
  regardless and the search, which counts what is broken above everything, takes the hips back until he balances.
- **70% is not enough for it.** At 70% he reaches the log and is left 0.9 cm out of balance with it; at 80% it is
  clean. The button raises the cap to 80%.
- He ended standing on his toes with the log at his chest, because nothing brought the heels down: standing on
  the toes now costs a little.

Not yet: he does not walk to a thing (it lies where his hands can come to it), the fingers do not close on it,
and the log slides in his hands between the hold on the ground and the hold at the chest.

## Ninth round (15 December 2026): hands that make sense on a thing

The owner: the hand's position made no sense, and whatever mends it must hold for the things still to come.

**What was wrong.** Only the *wrist* was sent to a place. Which way the palm faced was whatever the elbow left it,
the forearm could not roll, and so a hand ended beside a thing and not on it.

**A palm that is aimed** (`poseRig.ts`). The palm is measured once on the hand: the middle of it on its skin, which
way the fingers point, which way it faces (across the fingers and the line of the knuckles). A pose can aim a hand
(`aim`, `palmAt`, `palmF`, `palmN`): the solver turns the hand to that, works back to where the wrist must be, and
the arm goes there. What that asks of the forearm is split into a **roll about its own line** (new: the forearm
bone takes half of it, as a forearm's two bones do) and a bend at the wrist, and both are scored like any joint.
Measured on the hero, hand held out ahead: palm up is a roll of -117°, thumb up -33°, palm down +62°; the range is
-135° to +80°, at ease from -80° to +25°.

**Grips come from the thing's shape** (`poseLab.ts`, "Grips"). A thing does not say how a hand is held; a shape
offers places a palm can go:

| Shape | Offered | Made by |
|---|---|---|
| A cylinder: log, handle, jar | the palm on its side anywhere along and round it, the fingers wrapping either way | `wrap` |
| A small round thing: mushroom, apple | the palm laid on it from any side, or the fingertips on it from any side | `cup`, `pinch` |
| A flat end | the palm on it, fingers any way across | written out for the log's ends |

**The one taken is the one that costs the arm least** (`choose`): each offered grip is tried in the pose he is in
and scored on the shoulder, elbow and wrist's stress, how far short the hand falls, and whether the hand would be
in the ground or the body. Then the body follows (`takeHold`), and the grip is chosen again from where that left
him. A new thing needs its shape and where it is, and nothing about hands.

What came out, with nothing said about hands in any action:

| Action | The grip chosen | Frames breaking a rule |
|---|---|---|
| pick up the log, on the ground | palms on top of it near its ends, fingers over it (wrists bent 34° to 40°, rolled 43° to 49°) | 0 of 95 |
| the log at the chest | under it, palms up (rolled about -80°) | |
| put the log down | the same, backwards | 0 of 95 |
| pick a mushroom | in the fingertips from above | 6 of 65: the other hand brushes the thigh by 0.3 cm on the way up (the real skin says 0) |
| take from the shelf | the palm on the apple from the front (wrist bent 22°, rolled -14°) | 0 of 59 |

Two things found on the way:

- **He stayed squatting with the log at his chest.** Standing up was a long move, moving costs, and nothing in his
  stress was bad enough to pay for it. Working out an action, a whole other way of standing (`WAYS`) is now free
  of that cost and taken for a gain of a tenth; under a dragged dot it is still charged, or the body jumps about
  (the drag replay went from 1.8 to 3.1 without that).
- **Blending a hanging hand straight to an aimed one bent the wrist to 107% on the way.** A reach is therefore
  solved at a place half way too, the hand already turned as it will take the thing.

Not done (the fourth step of the plan): **the fingers do not close.** The palm is on the thing and the fingers
lie straight. Also: the log's grip changes from over it to under it between the knees and the chest, and the
hands slide round it as it does; nothing yet says "a weight wants a hand beneath it" except that the action
offers only under-grips at the chest.

## Tenth round (15 December 2026): fingers that close

**Each finger curls onto the thing** (`closeHand` in poseRig.ts). A pose now holds the curl of every finger joint
(thumb, index, middle, ring, little; three joints each), and a hand holding nothing lies a little curled
(`FINGERS_AT_REST`). To close a hand on a thing, each finger curls joint by joint from its knuckle: each joint
turns until the bone beyond it touches the thing's surface, or it has curled as far as it goes. A bone that lies in
the thing before it has curled at all opens away from it first (the thumb, on a thing under the palm). The thing is
only its shape: how far a place is from its surface (`cylinder`, `roundThing` in poseLab.ts). Nothing about
fingers is written for any thing.

Which way a joint curls is worked out from the hand, not written: about the line across the finger and the palm's
facing, the way that takes the fingertip toward the palm; the thumb's about a line that takes it across the palm
toward the other fingers.

In the actions the hands close as he takes a thing and are closed again at every key while he carries it, since
the grip changes; the blend between keys is what is seen as closing.

| Action | Fingers on the thing | Deepest a finger is in it |
|---|---|---|
| the log, on the ground and to the chest | 5 of 5, each hand | 0.9 cm |
| the apple on the shelf | 3 of 5 | under 0.3 cm |
| the mushroom | 2 of 5 | under 0.3 cm |

Before the opening-away, a finger was 3.2 cm inside the log: the thumb, which at rest points to the palm's side.

Still weak: **the thumb**. It closes onto a thing and keeps out of it, but it does not yet come round to face the
fingers, so the mushroom is held between two fingers and not between finger and thumb. And a small thing does not
decide how many fingers it needs.

## Eleventh round (15 December 2026): the hand on the apple, the thumb, and a view of the hand

The owner's picture of the hand on the apple showed three faults, and each had its own cause:

| What was seen | Cause | Now |
|---|---|---|
| Fingers curled into a loop in the air over the apple | A finger that met nothing went on curling to the end of its joints | A finger that never touches the thing goes back to how it lies at rest |
| The thumb down through the shelf | Only the thing was known to the hand; the shelf was not | A hand closing is given whatever else is there (`inTheWay`, and always the ground): a finger stops at it and does not count it as held |
| The hand coming at the apple from the front, its thumb with nowhere to go | The grips offered were from the front, the side and under; the choice did not know of the shelf either | `choose` charges a grip whose open hand would lie in what is in the way, and the apple is offered from above too. It is now taken from above: five fingers on it, the thumb across from them |

**The thumb comes round** (`thumbRound` in the pose). It turns about the line the fingers point along, to stand in
front of the palm. Closing a hand, the fingers close first; the thumb is then tried at seven places round the palm
and kept where it touches the thing furthest from the fingertips that touch it, which is across the thing from
them.

**A thing taken in the fingertips** (`pinch`, `tips` on a grip): thumb, first and middle finger close on it and
the other two curl in out of the way. Where the thing has to be for that is measured on the hand, by pinching
(`rig.pinchIn`: 2 to 3 cm along the fingers and 4.5 cm off the palm), and not guessed: guessed at 7 cm along, the
thumb did not reach it. The mushroom went from two fingers and no thumb to three fingers and the thumb.

**The hand view**: a small close view at the bottom right of whichever hand is aimed at a grip (`hand: auto` in
the `view` row; `left`, `right`, `off`), from behind the hand and its thumb's side, with no dots. From the palm's
side the thing held is in the way, which was the first try.

| Action | Fingers on the thing | Thumb | Frames breaking a rule |
|---|---|---|---|
| the log | 5, each hand | across | 0 of 95 |
| the apple | 5 | across | 0 of 59 |
| the mushroom | 3 | across | 2 of 65 (the idle hand's thumb, 0.2 cm in the thigh) |

Still: on the mushroom the fingers reach past it to the ground beside it; a small thing would want the hand
higher and the fingers more bent. And the idle hand's thumb, now a little round the palm at rest, is the limb the
random test finds nearest the thigh (2.3 cm).

## Twelfth round (15 December 2026): fingertips straight or toward the thing, and a check of the grip

The owner, from four close views: fingertips bent *outward*, away from what the hand held. The rule asked for:
**a fingertip ends straight, or turned toward the thing; never away from it.**

**The cause was in how a finger closed.** Joint by joint from the knuckle, the knuckle turned down until its bone
touched the thing. The bone beyond then ran on straight into the thing, and was got out again by bending its joint
*back*: a fingertip pointing outward, by construction. With bending back simply forbidden, that bone stayed in the
thing instead, 3.4 cm deep in the log.

**Now** (`closeHand` in poseRig.ts) the knuckle is tried at every angle it has. At each, the two joints beyond
curl forward from straight, each until its bone touches something; they never bend back. An angle at which any bone
of the finger would lie in the thing is passed over. Of the angles left, the one kept puts the finger on the thing
if any does, with its tip nearest the thing. So a knuckle is never turned down further than lets the rest of the
finger land on the surface. Only a knuckle may open back, and only 0.3 rad (a thumb's 0.7), to lift a finger off
what it lies in. A fingertip that would still end bent and turned away is laid straight from its knuckle.

A finger that does not reach the thing takes the curl, up to half way, that brings its tip nearest it. The thumb
may also stand a little *behind* the palm, where it lies beside a thing held under the palm.

**A small thing sets how far off the hand stands** (`pinch` takes the thing's radius): by most of the thing's
size, so that the fingertips come down on it and not past it to the ground.

**The grip is checked** (`hands` in what `__POSE__.rehearse` returns, and in each key's note), over every key at
which the hands closed:

| Fault | What it is |
|---|---|
| not reaching | a finger that takes part and is not on the thing |
| turned away | a fingertip bent and pointing away from the thing (the slope of the thing's shape at the tip) |
| thumbs off | a thumb not on the thing |
| in the thing | how deep the deepest finger bone is in it |
| in what is beside it | the same for the shelf, the ground, the log beside the mushroom |

| Action | Not reaching | Turned away | Thumbs off | In the thing |
|---|---|---|---|---|
| the log, before this round's change | 5 | 0 | 5 | 3.4 cm |
| the log | 12 | 0 | 0 | 0.3 cm |
| the apple | 0 | 0 | 0 | 0.1 cm |
| the mushroom | 0 | 0 | 0 | 0.1 cm |

The log's twelve are the fingers that lie straight under it while it is carried on the palms at his chest: he
carries it on open hands, the thumbs on it. On the ground all five fingers and the thumb of each hand are on it.

**The hand view** now takes the first of five places from which nothing stands between the eye and the hand (the
thing held and what is beside it are known to it), so a log beside the mushroom no longer fills it.
