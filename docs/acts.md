# His small acts: the style they are made in, and how to make another

For the stretch and everything else he does left alone. The acts are written as curves in `scripts/motion/acts.js`, put
on his body by `scripts/runs/author-acts.js`, and played by `src/game/hero/restless.ts`.

The owner wants them to feel as if one animator had made them all, with the feel of Genshin Impact's idle acts. So those
were watched, what they have in common was written down as rules with numbers, and ours are made new from the rules.
**None of their motion is in the game or in git** (docs/genshin-reference.md): no pose, curve or row of theirs is
copied. What is taken is how such an act is built.

## What was watched (23 December 2026)

On skowt.cc, in the viewer as anyone uses it: played, paused, looked at from the front and the side, and laid out by the
viewer's own contact sheet (**Capture > Sheet**, 12 or 16 moments of a clip on one page, nothing saved). **The site's terms
ask that it be used "the way a person would", and forbid scripts that collect from it and pulling its data out. So
no script reads joints or frames from the page.** Numbers here are read by eye from pictures: times to about 0.1 s where
the stretch was stepped through and to half a second elsewhere, angles to about 10 degrees.

Both idle acts of eleven characters: the Traveler, Bennett, Kazuha, Diluc, Itto, Heizou, Beidou, Tartaglia, Kaveh,
Gaming and Zhongli. They last 5.3 to 14.5 s; those with no toy or animal in them mostly 5.5 to 10.

### The Traveler's stretch, moment by moment (5.33 s)

| Time (s) | What is seen |
|---|---|
| 0 to 0.3 | Nearly nothing. The head begins to go down |
| 0.35 to 0.75 | The fists come in and up **close to the body**, belly then chest. Head down, eyes shut |
| 1.0 | Folded: fists under the chin, elbows down, seen from the side as one closed shape |
| 1.45 | The elbows go up and **out**, wide, the hands beside the head: the body opens from the elbows |
| 1.9 to 2.1 | Arms long, over and a little behind the head. Heels leave the ground. Face up, about 30 degrees |
| 2.1 to 3.9 | "Held", but never still: the arms open slowly from steep to wide, the trunk leans on to his left and the head goes with it. One arm is higher and longer than the other all the time |
| 3.9 to 4.45 | Let go: heels down first, then the arms fall **out to the sides**, all the way in half a second. The head comes forward past level |
| 4.45 to 5.33 | Hands float out a little and settle, last of all. The final half second is nearly standing |

Ours before this lifted two straight arms in front of him, both alike, then leaned left and right by the same amount.

## The rules

**1. One idea, one shape.** An act is one thing he does, and its main pose can be read from the outline alone.
A second idea is another act.

**2. In, open, hold, let go, settle.** Shares of the whole, from the acts that have no toy in them:

| Part | Share | What it does |
|---|---|---|
| In | 10 to 25% | The opposite of what comes: he folds before he opens, looks down before up |
| Open | 8 to 15% | The quickest going of the act. It arrives by easing, a little past, and comes back |
| Hold | 30 to 45% | The thing itself |
| Let go | 8 to 15% | Quicker than it came, and by another way than it came |
| Settle | 15 to 25% | Hands and head arrive after the body. The last tenth is nearly standing |

**3. A hold is never still.** Something goes on slowly through all of it: 5 to 15 degrees in an arm, 3 to 6 in the trunk
or head, in one direction, not back and forth. In a long hold there is one small second beat (a nod, a finger, a glance).

**4. The two sides are never alike.** One arm leads by 0.05 to 0.15 s and one ends higher or longer by 10 to 20 degrees.
Mostly one arm does the act and the other has work of its own: holds the elbow, rests on the hip, hangs.

**5. The body goes first, the hand last.** Eyes and head, then hips, then chest, shoulder, elbow, wrist, fingers, each 0.05
to 0.12 s after the one before. On the way out the same: what is heavy settles first, fingers last.

**6. Hands travel near him and in curves.** Up the front of the body, not at arm's length; out and round on the way down.
A hand that touched his face or neck leaves outward with a small turn of the wrist before it drops.

**7. Weight is on one leg.** Hips over the standing foot, shoulders tilted against them, before the arms arrive. Both
feet stay planted in about two acts of three. When one moves it is a real step, with the weight taken off it first.

**8. The head says what he thinks.** It turns before the body and by more than is needed: 15 to 30 degrees. Eyes shut or
narrowed on effort.

**9. He starts from standing and ends standing**, in the same place, so that any act can follow any other.

## His limits

The site's bodies are not his: his arms are two fifths longer for his legs and his shoulders half as wide again
(docs/genshin-reference.md). The same angles put his hands somewhere else, so an act for him is said by what the hand is
*at* (under the chin, on the hip) where it touches, and by angles only where it is in the air.

What his joints do is in `src/game/labs/poseRig.ts` (the ranges of a person). An act may use a share of it, its `cap`:

| Joint (degrees from standing) | All of it | At a cap of 80% |
|---|---|---|
| Head down, up | 45, 60 | 39, 49 |
| Head to a side; turned | 35; 70 | 29; 60 |
| Back forward, arched | 90, 20 | 76, 17 |
| Back to a side; twisted | 40; 40 | 33; 34 |
| Arm across his front; behind him | 45; 50 | |
| Elbow bent; turned out | 153; 70 to 90 | 144 |
| Wrist bent; forearm rolled | 85; 80 to 135 | 71 |
| Heel up | 65 | 56 |

Caps: 70 to 80% for these acts. **The stretch has 85%**: a stretch goes to the end of the back's arch by its nature. What
an act asks past its cap is taken back by the tool, the least that will do, and printed.

## How to make another

1. Say the one idea, then its five parts in seconds (`beats`). Look at people doing it, not at one clip.
2. Write it in `scripts/motion/acts.js`. The channels and what they mean are at its top. Trunk, head and weight first, with
   the arms still hanging: it should already say what he does. Then the arms, then the hands. The nearest act there is a
   good start.
3. Where a hand is laid on him, write a `touchL` or `touchR` and only rough arm keys on either side of it. The tool finds
   the elbow and the turn of the wrist that keep furthest inside his limits, and has the arm arrive and leave by them.
   Choose the last key before a touch so that the hand comes round him: the arm goes straight from that key to the place.
4. Bake it: `npm run play -- "?pose&body=hero_base&acts=think&save=1" run=scripts/runs/author-acts.js size=160x100`.
   It must say `broken 0`. `still:` names what a touch could not be given.
5. Check it, in this order (names with spaces are files with `_`):

| Check | Good |
|---|---|
| `node scripts/motion/act-style.mjs think` | no `!`, or a reason for it: the rules above, measured |
| `node scripts/motion/jumps.mjs public/assets/hero/moves/hero_base/think.json` | no arm, trunk or head bone (fingers may) |
| `npm run play -- "?stage&moves=think" run=scripts/runs/move-quality.js size=160x100` | `ok` |
| `npm run play -- "?stage&moves=think&n=10&cols=5&crop=0.8" run=scripts/runs/move-sheet.js size=360x480` | look at it |

6. Put its name in `OWN_ACTS` (`src/game/hero/restless.ts`): the game loads it and plays it. Then
   `npm run play -- "?fair&blind&restless&acts=think" run=scripts/runs/bearing.js size=160x100` breaks it off at eight moments
   by walking, striking and rolling, and says how it joins and how deep a hand goes into him.
7. Film it: `npm run film -- idle 'with=trials&restless&act=think'` (docs/filming-changes.md).

`act-style.mjs` allows a little more than was seen (an "in" from 8%, a hold to 55%): the numbers were read by eye.

## What there is (23 December 2026)

| Act | Seconds | What he does | Most of a joint | Eyes shut |
|---|---|---|---|---|
| stretch (key I) | 5.7 | folds, fists to his chin; opens from the elbows, up on his toes, over to his left; lets go to the sides | 84% (back) | folding, reaching, letting go |
| look at his hand (key O) | 5.2 | the right hand before his face, opened, closed slowly to a fist | 45% | |
| look far | 6.6 | shades his eyes, the other hand on his hip, follows something from right to left | 73% | |
| think | 7.8 | hand to his chin, the other holding that arm; looks up as it comes to him, nods | 69% | |
| rub his neck | 6.4 | the left hand to the back of his head, rubbing, the head going over; rolls the shoulder | 72% | while he rubs |
| hands on his hips | 7.5 | one hand and then the other, a breath, the chest open, weight from leg to leg | 69% | breathing in |
| swing his arms | 5.6 | turns from the hips and lets his arms be thrown round, less each time | 71% | |

All seven: no frame past a rule, none slides a foot (0.1 cm) or jumps (0.8 cm at most). A hand laid on him is up to 3 cm
into his skin, so that it lies on him and is not held off. Broken off at eight moments of each
(bearing.js; cm of kink, the usual and the most), beside the two acts there were before, measured on the same machine:

| Into | These seven | The old two |
|---|---|---|
| a walk | 4.5; 6.9 | 3.2 to 3.5; 11.0 |
| a strike | 7.5 to 7.6; 7.6 | 7.5 to 7.6; 7.6 |
| a roll | 8.1 to 11.9; 13.4 | 8.3 to 9.4; 12.8 |

No falling arm goes through his head or trunk (at most 2.7 cm, a hand that was resting on him, or passing his side), and
he answers as quickly as before (1 frame, 2 to a walk).

## Not done

- **No act steps or lifts a foot.** In about one of the acts watched in three, a foot moves.
- His fingers cannot be spread, nor his eyes turned without his head: he has no bones for it.
- Only small acts are written so. Walking, fighting and work are recordings, on their own path (docs/hero-moves.md).
- Watched in films and stills; nobody has said yet how they feel in play.
