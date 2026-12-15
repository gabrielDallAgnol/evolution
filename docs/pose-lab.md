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
- **most stress**: no joint may pass this (40% to start with; 100% is no cap). It is a rule like the others.
- **hands: go with the body / stay in place**. Staying in place is for a hand on something.
- **carried**: a weight in the hands, in both or one. It moves the centre of mass and loads the arms, back and legs.
- The **spots** on the joints go from green to red with stress. On the floor, the green ring is what he stands on
  and the blue point is under his centre of mass.

## The rules (`src/game/poseRig.ts`)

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
real skin (`src/game/poseSkin.ts`: for a spread of skin points on each limb, whether the body's surface wraps round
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
