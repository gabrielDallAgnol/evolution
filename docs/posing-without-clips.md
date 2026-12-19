# Posing and acting without clips: a guide

Written 15 December 2026, at the end of the work that made the pose lab. This is the short version: what was
built, how to use it, and what was learned that the next person should not have to learn again. The long version,
round by round with every number, is [pose-lab.md](pose-lab.md).

## The question, and the answer so far

Can the hero take hold of things of any size, weight and place, looking like a person, with **no recorded or
written animation**? Only a description of his body and of the thing?

So far: yes for poses, and yes for short actions made of poses. In the lab he sits on a seat and on the ground,
reaches the floor, picks up a 17 kg log with his hands on it and his fingers round it, takes an apple from a shelf
and a mushroom from the ground. Nothing in any of that says how a joint is turned or how a hand is held.

It is a lab. Nothing in the game uses it yet.

## Where it is

| | |
|---|---|
| The lab | http://localhost:5173/?pose |
| The body, its rules and the solver | `src/game/labs/poseRig.ts` |
| The page, the search, grips, things and actions | `src/game/labs/poseLab.ts` |
| The real-skin check | `src/game/labs/poseSkin.ts` |
| From a script | `__POSE__` in the page's console (listed in [pose-lab.md](pose-lab.md#from-a-script)) |

## How it works, in six layers

Each layer was added because the one before was not enough, and each is small.

1. **A pose is a handful of wishes**, not joint angles: where the hips are, how the trunk leans and rounds, where
   each hand and foot is, which way each elbow and knee points. `solve` puts the bones there.
2. **Rules refuse what a body cannot do**: joint ranges (some depending on a neighbour), reach, no limb inside the
   body or the ground, balance, strength. A drag goes as far as no rule breaks and slides along what stopped it.
3. **Stress says what a body would rather not do.** For each joint, the larger of: the turning force gravity asks
   of it over its strength; and how far it is from where it is at ease, toward the end of its range.
4. **A search lets the rest of the body follow.** Pull one dot and the parts nobody placed go where the whole is
   least stressed. It tries small steps, several parts at once, and the handful of ways a person gets low.
5. **Grips come from a thing's shape.** A cylinder can be wrapped anywhere round it; a small thing can be cupped or
   pinched from any side. The grip taken is the one that costs the arm least. The palm is aimed at it, and each
   finger curls until it touches the surface.
6. **An action is a few solved poses in time.** Hands to the thing, take its weight, carry it somewhere; blended
   with the ease of a hand's own movement, and solved at places on the way so that the way there keeps the rules.

## The checks, and when to run them

Every one of these was built after a fault that was found by eye and could have been found by number.

| Check | Run | It answers |
|---|---|---|
| Random test | `__POSE__.fuzz(110, seed)`, three or four seeds | With the rules on, can a limb still end up inside the body's real skin? Is any rule left broken? |
| Drag replay | `__POSE__.replay(dot, x, y, z)` | Does the body follow a dragged dot steadily, or wander and flicker? (1 is steady.) |
| Rehearsal | `__POSE__.rehearse(action)` | Over every frame of an action: how many break a rule, the most stress, limbs in the skin, and the faults of the grip. |
| Hand view | the small view at the bottom right; `__POSE__.lookAtHand('left')` | What the grip looks like from behind the hand. |

Run the random test after any change to the rules or the body. Run the rehearsals after any change to the search,
the grips or the fingers. A change is not done until both are run.

## What was learned

These are the lessons that cost the most to learn. Most of them are the same lesson in different clothes.

### 1. "Low stress but wrong" always means something is not being measured

A pose can keep every rule, read low on every joint, and look wrong. Each time, the cause was a way the body can
turn that no number covered, so it cost nothing and the search left it anywhere:

- a leg twisted along its own length (the knee swung while the foot stayed put);
- an arm twisted along its own length (palm up, elbow the wrong way);
- a forearm that could not roll at all, so a hand lay beside a thing instead of on it.

**When a pose looks wrong at low stress, do not tune the numbers. Find the turn that is not in `AXES` and add it.**

### 2. A joint at its end must have a neighbour that can give

Four times a joint at the end of its range blocked something a person does easily, because the model gave no
other way:

| Blocked | Why | What a person does, now modelled |
|---|---|---|
| A deep squat | ankles stop at 30° with the heels down | the heels lift |
| A hand to the ground | straight fingers hit the ground before the wrist got low | the wrist bends |
| Reaching his boots, sitting | hips at their end, and a lean was split in a fixed share with the back | the back rounds by itself |
| The log on the ground | arms 0.44 m long | the shoulders come forward 6 cm |

**When something easy is refused, ask what gives in a real body at that moment.**

### 3. What counts as "at ease" decides everything a stress cap allows

The first scale was that of a person standing at work: a knee or hip at a right angle read as far from ease, so
sitting was 65% and a squat 87%, and a cap of 40% forbade both. A bent knee is hard standing because of the force
on it, which is counted apart. Ease now runs to the middle of each range.

A cap is a setting for how relaxed a pose looks. It is not one limit for everything he does: resting poses fit
under 40%, taking a small thing from the ground needs about 70%, the log needs 80%.

### 4. A step-by-step search gets caught; give it the strategies a person has

Small steps alone ran the ankles to their end and stopped, because sitting back was uphill both ways from there.
How low a hand came went up and down with the cap, which is the mark of a search that is caught. Trying a few
whole ways of standing (stoop, half squat, squat, squat on the toes) fixed it. That is strategy written by hand,
and it is the one place where rules and stress alone were not enough.

Related: the search only chases what it is charged for. A weight put into his hands tipped him forward and
nothing asked him to move back, so he took 6 kg of 17. He stayed squatting with the log at his chest because
standing up was a long move and moving costs. Each needed its own term.

### 5. Two good poses do not make a good move between them

Blending straight from standing to squatting passed through the knees forward and the ankles at 91%. Blending a
hanging hand to an aimed one bent the wrist to 107% on the way. **Solve at places on the way**, and count the
frames between keys (the rehearsal does).

### 6. Describe the thing, not the hand

Sending a wrist to a point puts a hand beside a thing. What works is: the thing offers grips by its shape; the
palm (measured on the hand: its middle, where the fingers point, which way it faces) is aimed at one; fingers
close onto the surface. A new thing then needs its shape and where it is, and nothing else. The hand must also be
told what else is there (a shelf, the ground), or a thumb goes through it.

For fingers: choose the knuckle's angle so that the joints beyond, curling **forward only**, land on the surface.
Closing knuckle first and bending the next joint back out of the thing gives fingertips that point outward.

### 7. Measure on the hero, do not guess

Guessed numbers that were wrong: the body's shapes taken from the skin each bone pulls hardest (the pelvis came
out 5 cm wide); where a pinched thing sits (guessed 7 cm along the fingers, measured 2 to 3 cm); which way is palm
up. Each is now found on the mesh at load.

### 8. A limit met exactly must not read back as broken

A pose stopped exactly at a limit read as just past it, and the code then refused every other move: the body
froze. A search now stops a hair before each limit, and a move is refused only if it adds to what is broken.

### 9. An agent cannot see motion; build the number first

Every fault the owner found by looking was measurable. The order that worked: build the measure, get the number
bad, change the code, get the number good, then look at a still. The flicker went from 5.6 to 1.6 that way without
once being watched.

## What is guessed

- His mass (70 kg), each part's share of it, and each joint's strength are book values for a grown man.
- The joint ranges are round numbers from anatomy; the bands of ease are loosely from workplace posture scores.
- These decide every stress number. None has been measured for the hero or checked against how the game wants him
  to feel.

## What it cannot do yet

- **Walk or step to a thing.** Everything lies within reach of where he stands.
- **Kneel, or sit cross-legged.** A knee on the ground carries weight, but no pose gets him there.
- **Lean on his hands.** A hand on the ground counts for balance; the arm takes no load.
- **Hold a carried weight with the fingers.** At his chest the log lies on open palms.
- **Keep one grip through a carry.** The log's grip changes from over it to under it, and the hands slide.
- **Things that are not a cylinder or a ball.** A box, a sack, a rope, an animal.
- **Be watched.** No one has yet judged these actions in motion, at full size.
- **Run in the game.** The search takes a few seconds to work out an action. It would be run ahead of time, or
  made much faster, before the game could use it.

## Doing the common things

**Add a way a joint turns.** Measure it in `measure` (poseRig.ts), give it a row in `AXES` (least, the band of
ease, most), and add it to that joint's list of turns. If the body should use it while following, add it to
`FREE` in poseLab.ts. Run the random test.

**Add a thing.** Give its shape as a function of how far a place is from its surface (`cylinder`, `roundThing`,
`boxThing`), and offer grips on it with `wrap`, `cup` or `pinch`. Nothing about hands.

**Add an action.** In `build` (poseLab.ts): `takeHold` to put hands on grips with the body following, `grasp` to
close the fingers, `keyNow` to keep the pose as a key. Send a long move by way of a place between. Then
`__POSE__.rehearse` it until no frame breaks a rule and the grip has no fault.

**When the owner says it looks wrong.** Reproduce it from a script, find or build the number that shows it, and
only then change the code. Write the cause and the numbers into [pose-lab.md](pose-lab.md).
