# His axe strike made to land where it must (20 December 2026)

His strikes with the axe at anything but wood are recordings (`combat strike 1..3`, bakedMoves.ts `GAME_MOVES`,
docs/animation-library.md). A recording swings the axe through one path whatever is in front of him. `src/game/hero/strikeAim.ts`
bends it, only around the blow, so that **the middle of the axe's cutting edge arrives on a given point with the edge
turned into the surface there**. It is built on his own strikes and owes nothing to the Traveler's
(docs/genshin-reference.md), which were only watched for timing.

## The measure, built first: `npm run stress:strike`

`scripts/runs/strike-aim.js`, in the real game (`?fair`). A point at seven heights (0.3 to 1.6 m), straight ahead and
0.35 m to each side, 0.85 m from where he stands, on a surface facing him; four more low down on a surface facing up;
and strikes 2 and 3 of the chain at three heights. For each, at the frame the game lands the blow:

| It gives | Where |
|---|---|
| How far the middle of the edge is from the point (cm), and how far the edge's direction is from straight into the surface (degrees); `ok` is 2 cm and 10 degrees | printed, and `scratch/stress/strike.json` |
| The nearest the edge came within a tenth of the strike of the blow, the miss as right, up, ahead, how far the point is from his shoulder, how far the wrist was left short of the turn asked, and how far the blow was moved and turned from the recording's | the same |
| A picture of every case at the blow, from his side and from above, the point a red ball and its normal a red stick | `scratch/shots/strikeaim_side__sheet.jpg`, `strikeaim_top__sheet.jpg` |

`"?fair&aim=0"` runs it on the strikes as recorded; `&only=h090`, `&ahead=0.8`, `&strikes=1`. `scratch/strike-debug.js`
(not kept in `scripts/`) prints one strike frame by frame.

## How it bends the recording

1. **The recording's own path of the axe** is worked out from the move's frames: the bones from the hips to the right
   hand, under the body's root where he stands this frame, then the axe as the hand holds it. Nothing the game lays
   over the clip is in it. Set beside the axe as played, it is 0 to 1 cm off once the join from standing is over.
2. **The axe wanted at the blow**: its edge (the tool's +X) against the surface's normal. That leaves one freedom,
   which way the handle lies in the surface: it points to the target from where his forearm comes from (30 cm under
   his right shoulder), as a hammer's does.
3. **Up to the blow** the difference between that and the recording's axe at the blow is laid over the recording by
   a share that rises from nothing, 0.24 s before, to all of it at the blow: the timing stays the recording's.
   **From the blow the axe stays as it landed** for 0.07 s while the body goes on, and is back on the recording's path
   0.32 s after the blow.
4. The game gives it to the animator as a reach of the right hand with `exact: true` (ReachSpec, heroAnimator.ts
   `reachExactly`): the point of the hand that must land is **the edge itself**, the elbow is swung round the line from
   shoulder to wrist to where the wrist is left least short of the turn within its real range, the forearm rolls for
   it, and nothing is eased. It is made again after everything else in the frame.

The game's side (game.ts): a target is taken when a recorded strike with the axe begins, from a check
(`__GAME__.strikeTarget = { point, normal }`) or from the animal in front of him (the side of it that faces him, a
little from above). `?aim=0` turns it off. The step into the strike stops short of the target as it did for wood.

## What it measures

| | Within 2 cm and 10° | Edge from the point | Edge's direction off |
|---|---|---|---|
| As recorded (`aim=0`) | 0 of 31 | 35 to 119 cm | 45° (strike 1) |
| Bent (now) | 24 of 31 | 0.1 to 0.8 cm in the 21 of strike 1 on a surface facing him | 0.1° to 11° |

The misses, all of them:

| Case | Miss | Why |
|---|---|---|
| 0.9 m, straight ahead and to the right, facing him | 10.4° and 11° (edge on the point) | the wrist is left 9° to 10° short: at waist height in front of his right side the forearm comes in nearly along the normal |
| 0.7 and 0.9 m, facing up | 6.2 and 3.5 cm | not found: the turn is right (1°); the hand does not arrive. The point is close under his chest there |
| strike 2 at 0.5 m | 2.1 cm | wrist 15° short |
| strike 3 at 0.5 m | 7 cm | not found (wrist not short) |
| strike 3 at 0.9 m | 19.8° | wrist 17° short |

## What was tried, and what each cost

- **The handle as the recording has it, laid into the surface.** His strikes sweep across his front, so the
  recording's handle lies nearly along the normal of a surface facing him: what was left of it pointed anywhere, and
  put his hand on the far side of the target with the wrist 60° to 80° short. Every case missed by 20 to 50 cm.
- **The animator's usual reach with a grip.** It seeks comfort: the elbow eased, the forearm rolled at a limited rate
  and only 0.62 of the way, the wrist to 60°. In a swing over in a quarter of a second it arrives late: 5 to 40 cm.
- **Planned once when the strike began.** The game steps him 15 cm forward before the blow, and the plan stayed
  behind. It is planned each frame, from where he stands that frame (the animator's root is a frame old).
- **The hold on the handle as the point to land.** Where the wrist was 10° short, the edge, 37 cm out, was 6 to 7 cm
  off. The edge is the point now.
- **Sweeping on through the point at the recording's speed.** The edge passes at 12 cm a frame: 3 cm short in one
  frame and 10 past in the next, never on it. Hence the axe staying as it landed.
- The join from the move before, the keeping clear of the body and the shaping of the hand all come after the reaches
  and each moved the axe a few centimetres: hence the exact reach made again last.

## Not done, and not looked at

- **How it looks moving.** Only stills at the blow were seen (the hammer-like blow reads as a person's in them). No
  film, and `joins.js` and the animal fight check were not run with it. The elbow is chosen afresh each frame with only
  a small cost on moving: it may flick.
- **An animal as the target** is wired but was not seen: the point and normal on a slime, rabbit or boar are a guess
  from its body's radius.
- **The legs and trunk do not go down for a low target**: at 0.3 m the arm alone reaches. The crouch a low blow asks
  for (the game has one for wood, `swing.low`) is not used with the axe's recorded strike.
- Targets nearer or further than 0.85 m, the reach of a person as a rule (the grid's far corners are 1.27 m from his
  shoulder and still land), and what happens when the point is out of reach (the hand goes as far as it can).
- Without the axe (fists) nothing is aimed.

## A strike generated for its target (20 December 2026, later)

The owner, after seeing the Traveler's and then Razor's strikes on him: not one to one, but a strike of his own that
gets where it must and makes the body do the compensating. **This is now what an aimed strike is.** The bent recording
above is kept behind `?aim=bend`; `?aim=0` is his strikes as recorded.

### What the two characters' chains have in common

Measured the same way for both (`scratch/genshin/study.cjs`, in the viewer's page for Razor and in node for the
Traveler's rows): the Traveler's first three strikes, and Razor's four (his chain, 9.78 s, cuts at 1.78, 3.95 and
6.10 s; none of Razor's was put on the hero, and only his first strike's rows are on disk, `scratch/genshin/poses/razor1.txt`).

| | Traveler 1, 2, 3 | Razor 1, 2, 3, 4 | His chop stroke |
|---|---|---|---|
| Wind-up, start to the swing (s) | 0.17, 0.17, 0.23 | 0.27, 0.32, 0.20, 0.62 | 0.30 |
| Swing, to the blow (s) | 0.10, 0.10, 0.07 | 0.08, 0.18, 0.23, 0.05 | 0.12 |
| Blow at (s) | 0.23, 0.23, 0.27 | 0.33, 0.48, 0.42, 0.65 | 0.42 |
| Chest's turn from wound back to the blow (deg) | 67, 109, 50 | 230, 65, 171, 22 | 69 |
| Hips' turn at the blow (deg from the start) | 96, 95, 269 | 140, 379, 220, 217 | 35 |
| Hips at their lowest (cm) | 34, 32, 28 | 39, 47, 38, 59 | 11 to 37 by the target's height |

- **Razor is the nearer model for an axe**: a wind-up of a quarter to a third of a second where the Traveler has a
  sixth, and the last strike of his chain winds up for 0.62 s. The chop stroke's timing (0.30, 0.12, blow at 0.42) is
  already inside Razor's range, so it was kept.
- **In both, the body carries the arm**: the hips turn as far as the chest or further, and sink 28 to 59 cm, lowest at
  the blow or just before it. The hips, chest and arm are all at their fastest within 0.05 to 0.2 s of the blow.
- **Not taken**: their turning right round (140 to 379 degrees of the hips), which is theirs to hide under effects
  and stretches his skin (docs/genshin-reference.md).

### How it is made (`Chop.beginAimed`, chop.ts)

The chop's own model (hips, then chest, then arm, then axe, all in one plane; no recording), with everything worked
out from the point and its normal when the strike begins:

1. **The body goes down for a low point**: the crouch is none above 1.05 m and 0.85 of its whole at 0.3 m, the trunk
   bends with it, and the feet spread further.
2. **The plane holds the way in**, so the edge goes square into the surface. The handle's way in the surface is the
   hammer's rule from above, taken from where his shoulder will be at the blow.
3. **The arm's angle and reach** are found for where the fist must be (every angle, four reaches).
4. **The feet** go to where the edge then reaches, ahead and across, and the arm makes up what is left; the right
   hand's reach is exact with the edge as its point (as above).

### What it measures (`npm run stress:strike`)

| | Within 2 cm and 10° | Edge from the point | Edge's direction off |
|---|---|---|---|
| Generated | 14 to 16 of 31 (it differs run to run: each stroke's pace is drawn by chance) | 0.3 to 3.6 cm, one case 4.8 | 0.7° to 28° |
| Bent recording (`?aim=bend`) | 24 of 31 | 0.1 to 0.8 cm mostly | 0.1° to 11° |

- **The body does compensate, and reads so in the pictures** (`strikeaim_side__sheet.jpg`): down on one knee for 0.3
  and 0.5 m, a half crouch for 0.7 and 0.9, upright from 1.1 up, the arm overhead at 1.6.
- **The edge is near but not as near as the bent recording's**: 1 to 3 cm where that had under 1. The stroke shakes
  the axe as it bites (3 degrees) and settles the body after the blow; not separated out.
- **The direction misses are to his right and straight ahead between 0.9 and 1.3 m** (11° to 28°, the wrist 14° to
  26° short), and the surface facing up at 0.7 m (12° to 14°).
- **Not found: "the arm makes up" 15 to 30 cm in most cases**, though the feet are sent to where the edge reaches.
  Standing him with the point before his right shoulder (not his middle) did not change it. Until it is found the arm
  is reaching further than planned, which is likely where the wrist's shortfall comes from.

Not done: seen moving (stills at the blow only); an animal as the target; the wind-up and what follows the blow
judged at all (they are the chop's, with the body lower); `joins.js`, the animal fight check and `check=verify` with it;
the trunk and hips turning further through the blow, as both characters' do (the chop's chest turns 69 degrees and
its hips 35).

### Two things the owner saw in play (20 December 2026)

- **"The arm does the swing from inside the body if the enemy is very close."** The stroke had one plane all through,
  built on the handle's line at the blow. For a low or near target that line lies over or points down, so the axe was
  drawn back down beside his hip and came up through him. The plane now has two lines (`plane.raised`, `plane.over`):
  the axe is drawn back up over his right shoulder whatever the target, and the plane turns to the target's as the arm
  comes down. On a slime 0.49 m away (`scratch/strike-slime.js`, `&gap=0.2`): he steps back 48 cm, raises the axe over
  his shoulder, goes down on a knee and lands; the axe's head is never within 14 cm of the middle of his chest. Seen as
  eleven stills of the whole stroke, from his side. Not measured on his real skin (the stress stage's probes).
- **"It does not make sense that he moves forward to hit when nothing is there."** Every recorded strike stepped
  him forward (1.8 to 2.6 m/s for a quarter of the strike), target or no. He now steps in only toward something: wood,
  or an animal in front of him (found for fists as well as the axe). Struck at nothing he moves 0 cm.

### Speed through the strike (the owner: "ours is constant, the references speed up and down", 20 December 2026)

`npm run play -- "?fair" run=scripts/runs/strike-speed.js`: the edge's speed and the right hand's turning, every
frame of one aimed strike. Set beside Razor's first strike and the Traveler's (the hand's turning from their rows):

| | Razor 1 | Aimed, as first made | Aimed, now |
|---|---|---|---|
| Start | steady, 600 to 800 deg/s | a jump: the edge at 18 m/s in the first frame | off gently: 3, 2, 6, 10 m/s |
| Wind-up | steady to the top, no stop | slows to 1 m/s and stands 0.1 s | rises to 13 m/s, falls to 1 at the top, creeping |
| The way down | 3300 deg/s for two frames, four to five times the wind-up | six frames gathering speed, 8 to 21 m/s | 8, 12, 13, 20, 24 m/s; the hand 2900 deg/s |
| The stop | from 1900 to 100 deg/s in three frames | dead in one frame | dead in two frames |
| Held | 0.7 s | 0.2 s | 0.25 s |
| Back | 400 to 500 deg/s for 0.6 s | 6 m/s, then thrown to his side at 10 m/s | 4 to 5 m/s, ending at rest |
| Top speed over the usual | | 3.8 | 4.9 |

`PACE` in chop.ts holds it (how late in the way down the arm and the axe do their going, when the axe is levered out,
how fast the arm is taken up and given back). **Only the aimed stroke was changed; the chop at wood keeps its pace.**
Not done: the hold is still a third of Razor's (a longer one delays the next strike, `FREE`), and the grid was not
run again with the new pace.

### His feet sliding in a strike (the owner, 20 December 2026)

`npm run play -- "?fair" run=scripts/runs/strike-feet.js`: how far each foot's ball moves along the ground while it is
down, through a strike.

| | Left, right (cm), and the most in one frame | Now |
|---|---|---|
| Fists at nothing | 19.9, 24.2 (8.6) | 11.0, 12.0 (1.5) |
| Axe at nothing | 30.4, 34.9 (7.6) | 10.5, 18.3 (1.8) |
| Aimed at 0.9 m | 30.9, 7.6 (3.4) | 16.3, 8.0 (1.6) |
| Aimed at 1.4 m | 26.4, 4.8 (3.1) | 12.0, 4.6 (1.6) |

- **A strike at nothing**: the recordings were made in place for a game that stepped him forward; with the step gone
  (above) nothing held the feet. Now each foot is kept where and how it stood when the strike began (`plantedFeet` in
  game.ts; the animator's `feet` takes each foot's turn as well as its ankle's place), and let go over a quarter of a
  second after the strike. What was tried: holding the ankles only from a fifth of the way in (the step out to the
  recording's wide stance and back is itself a shuffle: 34 to 38 cm), and holding the ankles' places without the
  feet's turn (the toes swung 12 cm round the ankle and went 1 cm under the ground).
- **An aimed strike**: the step into its stance lifted the foot 2 to 4 cm over 20 cm, which reads and measures as a
  slide. The foot is lifted 5 to 13 cm now.
- **What is left is small movement added up over a second** (under 2 cm in any frame). The measure adds up every
  frame's movement, so a foot trembling by 2 mm a frame reads 12 cm; where it ends from where it began was not taken.
  Three strikes in a row at nothing read 21 and 27 cm, more than one: not looked into.
- Not done: a strike toward a target with fists (he still steps in, and the recording's feet are not held then).

### The combo against an animal (the owner: "the combo does not happen", 20 December 2026)

Measured as a player pressing every 0.45 s, five times, at a slime (`scratch/combo.js`): **three strikes in 1.5 s,
beginning at 0.03, 0.95 and 1.52 s**, and every one the same stroke. Three causes:

- An aimed stroke could not be followed until two thirds of the way through it (the chop's `FREE`, made for wood).
  It can now from 0.54, a tenth after its blow.
- A press is remembered for 0.15 s. Made while a strike is still going, it had gone by the time the next could
  begin, so every second press was lost. A press made during any strike is now kept until the next can begin.
- Every aimed stroke was the one shape. `beginAimed` now takes the game's place in the combo and makes three: down
  from over his right shoulder; a backhand, drawn back across his chest to his left shoulder with the chest wound the
  other way; and a heavy one from high over his head, wound up longer, sunk deeper and a seventh slower.

Now: five presses, five strikes, beginning at 0.03, 0.55, 1.13, 1.73 and 2.32 s (strikes 1, 2, 3, 1, 2). Seen as 24
stills from his side, in which the three strokes are hard to tell apart (their difference is across him, and the
view is from his side). Not seen from the front, not seen moving, and the grid was not run for strokes 2 and 3 as
remade. The slime is knocked away by the first blow and the later ones are aimed at wherever it then is, or at
nothing when it is out of reach.

### Three more things from the owner in play (20 December 2026)

- **"If I tap to start moving, the animation should stop."** A strike gave way to moving only from 0.7 of the way
  through it. Now a way to move newly asked for during a strike (a key or the stick not held a frame before) stops it
  at once and drops any strike waiting to follow; a way held since before the strike still does not, since that is how
  a swing is aimed. Measured (`npm run play -- "?fair" run=scripts/runs/strike-legs.js`): the strike gives way 1 frame
  after the tap, at nothing and at a slime.
- **"The legs' positions get weird sometimes"** (two pictures: knees together and feet close while standing; legs
  crossed leaning into a walk). The second is the strike's hold on his feet outliving the strike: the aimed stroke
  gave its feet back over half a second, and the feet held in a strike at nothing over a quarter, while he was already
  walking off. Both are let go at once now when he moves (`Chop.end(true)`, `strikePlant`). The same run counts frames
  with knees or ankles crossed across the way his hips face: none in its six cases (a strike whole, left by a tap,
  three in a row; at nothing and at a slime), knees never nearer than 16 cm, ankles 12. **The first picture was not
  reproduced**: no case of the run shows it, and it was not measured before the change, so it is not known to be mended.
- **"In combat he should keep a strong position; down on one knee only to cut something out of combat."** An aimed
  stroke now takes `kneel` (StrikeTarget, `beginAimed`). Without it, as against an animal: the knees bend no further
  than a fighting stance (the crouch between 0.14 and 0.34 of its whole, 0.42 for the heavy third stroke) and the
  trunk bends for the rest of a low point. With it, as before, down to 0.85. Nothing in the game asks for `kneel`
  yet (wood is still the chop stroke); the grid takes `&kneel`. In the fighting stance the grid reads 18 of 31 within
  2 cm and 10 degrees. Seen on a slime 0.7 m away, eleven stills from his side: a wide stance on both feet, the trunk
  bent over, the arm down to it.

### A dash to where the strike is made from (the owner, 20 December 2026)

"A perfect hit position for every enemy, so that if we tap to hit near him we dash to the position where the body does
not get in a weird position ... not just one spot but a radius around him."

- **Each kind of animal has a hit point** (`hit` on its herd in game.ts, in shares of its body's radius: how far up
  and how far out toward him). The slime's is its crown (1.3 up, 0.5 out: about 45 cm off the ground); the rabbit's
  and the boar's are first guesses, not seen.
- **`Chop.perfectStand`** works the stroke out for that point and gives back the place to stand from which the edge
  lands on it with nothing across or ahead left for the arm. Taken along the line he is coming from, that is one
  point on a ring round the animal for each side he comes from.
- **Attack pressed with the axe and an animal ahead within 2.6 m** (`beginDash`): he is carried to that place at
  9 m/s, turned to it, and the strike begins as he arrives; the press is kept meanwhile. Nearer than 10 cm to it
  already, he strikes at once. A roll, a blow taken or 0.4 s end a dash.

`npm run play -- "?fair" run=scripts/runs/strike-dash.js size=300x300`: a slime, four sides, four distances.

| | Measured |
|---|---|
| Dashed | 22 to 104 cm, the strike beginning 3 to 8 frames after the press |
| The pose at the blow | the same in all 14 pictures (`scratch/shots/dash__sheet.jpg`): on both feet, the trunk bent, the arm down |
| Landed | 14 of 16; in two he never reached the blow (not looked into: the slime strikes back) |
| From the slime's middle when the strike begins | 0.74 to 1.06 m: **not one distance**. The slime hops while he comes and after; whether that is all of it was not separated |
| Left for the arm to make up | 19 cm, 17 of it straight down |

**What the unexplained "arm makes up 30 cm" was** (above): all of it straight down. Two causes. The arm's angle was
chosen by how far the edge was from the point up and across together, and gave up height for across, which is the
feet's to mend: it is chosen by height alone now. And on his feet (no kneeling) the stroke as worked out cannot put
the edge as low as a slime's side: the slime's hit point was raised to its crown, the arm given a longer reach to
try (0.56 m) and the trunk more bend for a low point. 31 cm became 17. The rest is still made up by the arm, and the
wrist is 8 to 22 degrees short with it.

Not done: the rabbit and the boar; fists (no dash); a dash across uneven ground or through something in the way
(nothing is checked on the way: he is carried in a straight line); the grid after these changes reads 12 of 31
(it was 18): its low points on a surface facing him are the ones the fighting stance cannot reach down to.

### Back to recorded motion: the Genshin strikes as the body, with the layers that measured well (20 December 2026)

The owner: "I'm afraid the quality is going backwards. Maybe a mixture of the two animations we got from Genshin, but
make the character move correctly when attacking." Asked which base, theirs as a trial or his licensed recordings
retimed: theirs. **A trial: their files are kept out of git and cannot ship** (docs/genshin-reference.md).

What went wrong before this, to be plain: the generated stroke replaced recorded motion with a model tuned by numbers
taken at one instant, the blow, and each thing the owner then saw was patched without the whole motion being looked
at. It read 12 to 18 of 31 on the grid where the bent recording had read 24.

**`?strike=genshin mix`**: the Traveler's first and second strikes and Razor's first as the third, each slowed where
it snaps, softened in the back and with the shallower lunge (`cap=22 soften=0.4 lunge=0.6`, then `ground-lift.js`;
Razor's rows are thinned, `timed=1` fills them in). Over them, only:

- **The dash** to where the strike is made from (`StrikeAim.perfectStand`: where the recording's own edge comes over
  the point). A dash begun from a strike, after an animal knocked away, lets the combo go on from where it was.
- **The blow moved to when the blade passes in front.** The converter marks a strike's blow as the end of the hand's
  last burst of turning; for a slash that is the end of the swing, the edge 2 m up over his shoulder. It is found again
  at first use as when the edge is furthest ahead of him in the third of a second before (`furthestAhead`).
- **A gentle bend**: the edge brought toward the point by 30 cm at the most, the blade's turn left as recorded. Made
  to land edge first like an axe into wood, a slash was moved 75 to 93 cm and turned 95 degrees.
- The combo's kept press, a tap to move ending the strike, no step forward at nothing.

Measured at a slime from four sides and four distances (`"?fair&strike=genshin mix" run=scripts/runs/strike-dash.js`):
dashed 56 to 119 cm, the strike beginning 5 to 9 frames after the press; he then stands 1.05 to 1.18 m from its
middle in 12 of 16 (0.67 and two with no blow besides); at the blow the edge is 7 to 18 cm from the slime's middle
and 52 to 64 cm up in 12 of 14, that is, passing over its crown. Three presses 0.6 s apart: strikes at 0.08, 0.73 and
1.30 s, with a short run after the slime before the second and third.

Seen as 40 stills of that combo from his side and 40 from the front (`scratch/shots/combo_side__sheet.jpg`,
`combo_front__sheet.jpg`): it reads as their slashes. **In the second and third strikes he is doubled over, head near
his knees**, for several frames: the shallower lunge straightened his legs and left the trunk's bend as it was.
Not done: his feet in this set (`strike-feet.js` not run on it; the recordings' own footwork is played as made and
nothing holds the feet), the rabbit and the boar, the two tries with no blow, a film at speed.

### Bennett's first two attacks as his axe attack (the owner's choice, 21 December 2026)

"You can discard the other character attacks. We can still have the radius attack from enemies, but I want the first
two attacks of [Bennett] as the main character's attack using the axe." **A trial still: the files are his publisher's,
are kept out of git (`genshin_main_strike_1.json`, `_2`), and cannot ship.**

- **Discarded**: the Traveler's and Razor's strike files (`genshin_strike_*`, `genshin_soft_*`, `genshin_mix_*`). Their
  rows are still in `scratch/genshin/poses/`.
- **Bennett's chain** (6.95 s, https://skowt.cc/a/E3L507bvq) cuts unlike the others: his first attack is half a second
  (blow at about 0.25 s) with no return to standing, and the second begins from its held pose with no jump of pose,
  only of speed (blow at about 0.68 s of the chain), and is back standing at 1.87 s. Rows: `bennett1.txt` (15, thinned)
  and `bennett2.txt` (31), each checked against sums worked out in the page (one mistyped number found and mended).
- **As made on him**: the hand at 51 and 38 m/s, a joint turning 93 and 98 degrees in a sixtieth of a second, his feet
  up to 8 cm in the ground. Made with `timed=1 cap=22` and then `ground-lift.js` (lifted up to 9 and 15 cm): the hand
  at 13 and 14 m/s, 0.73 and 1.57 s long, nothing under the ground. Not softened and the lunge left as theirs (the
  shallower lunge doubled him over in the set before). Skin: 599 and 620 triangles crushed at the worst, 2101 and 2083
  stretched (his own strikes: about 575 and 1165).
- **In the game with no switch** (`?strike=own` for his own strikes): game.ts tries `genshin main` by default and says
  nothing where the files are not there. A set of two strikes is a combo of two (1, 2, 1, 2). Over it, as before: the
  dash to the ring round the animal, the blow taken as when the blade is furthest ahead, the gentle bend (30 cm at the
  most, the blade's turn kept), the kept press, a tap to move.

Measured at a slime: dashed 57 to 131 cm, the strike beginning 5 to 10 frames after the press; he then stands 0.83 to
1.17 m from its middle; four presses 0.55 s apart give strikes at 0.08, 0.70, 1.28 and 1.83 s (1, 2, 1, 2) with a short
run after the slime between them. **At the blow the edge is 8 to 22 cm from the slime's middle but 85 to 90 cm up**:
over a slime half a metre high the blade passes 35 cm above it at that moment, even with the bend. It comes lower
after (the strips show the axe down by his shin two frames on). Seen as 40 stills from his side and 40 from the front
(`combo_side__sheet.jpg`, `combo_front__sheet.jpg`): an overhead cut into a forward lunge, then a low sweep; he is
not doubled over and his feet look to be on the ground. Not done: his feet's sliding in this set, the rabbit and the
boar, a film at speed, and the moment of the blow for a low animal (it should be when the edge is nearest the point,
not when it is furthest ahead).

### Two fixes before the push (the owner, 21 December 2026)

- **"I should only see that animation when using a weapon."** The tried strikes had taken the place of attack1..3
  outright, so his fists played them too. Both sets of clips are kept now and the animator is given the right one
  whenever what he holds changes (`strikeSet` in game.ts): the tried set with the axe, his own with empty hands.
- **"Sometimes it continues the combo when I'm not pressing any more; walking and rolling should interrupt at the end
  of the current one."** A press during a strike asks for one more; the asking was never spent for a tried strike, so
  once asked, another strike followed every strike. It is spent when that strike begins. A roll pressed, or a way to
  move newly pressed, during a strike takes the asking back, and takes over where the next strike could have begun
  (not in the middle of the strike, as a tap to move did from 20 December, and not at half way, as a roll did).

`npm run play -- "?fair" run=scripts/runs/strike-input.js`: fists play his own strikes (0.38 s) and the tried set is
off; with the axe it is on. One, two and three presses give one, two and two strikes (never more than pressed; a
press made while he is dashing to the animal is not kept). Two presses then W: one strike, and he is out of it 0.30 s
after the press, the strike 61% through. Two presses then a roll: one strike, rolling 0.22 s after, 52% through.

**Shorter and slower (the owner, 21 December 2026):** "remove the last 0.2 s of each ... so it is less dramatic, and
slow them down 15%". `pose-rows-to-move.mjs ... trim=0.2 slow=1.15` (the frames are kept and played at 26.1 a second,
so nothing is blended): the strikes are 0.61 and 1.57 s. The press check after it: one, two and three presses give
one, two and two strikes; a roll takes over 52% through. Two of its cases ended early (a strike of 0.17 s; a dash
that never began): the slime hits back and ends them, which the check does not tell apart from a fault.

### Fine adjustments to Bennett's two strikes (the owner, 21 December 2026)

"The first strike can slow a bit on its final part; on both, the lean a bit less forward; the back leg a bit less
back, like half way." Made with
`timed=1 cap=22 upright=0.3 backleg=0.5 trim=0.2 [ending=0.3,2.5 for the first] slow=1.15`, then `ground-legs.js`.
Measured on the stage (`"?stage&moves=genshin main strike 1,genshin main strike 2" run=scripts/runs/strike-shape.js`):

| | Strike 1, before and now | Strike 2, before and now |
|---|---|---|
| Chest leans forward at the most | 30°, 19° | 57°, 38° |
| Back foot behind the hip joint while held | about 34 cm, 18 | about 50 cm, 26 |
| Hand through its last quarter second | 7 to 11 m/s, ending at 9; now 7 falling to 5, ending at 1.3 | as it was |
| Length | 0.61 s, 0.80 s | 1.57 s, 1.57 s |

- **`ending=tail,by`**: the last `tail` seconds drawn out, slower and slower, to one over `by` of his speed at the
  very end. The first strike had been cut off in mid-swing by `trim` and stopped dead at 9 to 11 m/s.
- **`upright=share`**: each of the hips, back, chest, neck, head and collarbones has its own up-and-down line turned
  that share of the way to straight up, keeping its turn about that line.
- **`backleg=share`**: a foot behind his hips goes that share as far behind, at the same height and to the same side,
  thigh and shin solved to it with the knee no lower than it was. Two things got wrong first: the way his hips face
  was read from their turn about upright, which is far out when they are tipped well forward (it is read from where
  their front points, flattened); and the knee, bending the way it did with the foot nearer, went into the ground.
- **`scripts/runs/ground-legs.js` in place of `ground-lift.js` for these.** His feet floated: in the second strike
  his back foot, up on its toes in the lunge, would be 20 cm under the ground on his longer legs, and lifting the
  whole body by the lowest point left him 6 to 21 cm in the air for the whole move (he began it 18 cm up). Each foot
  that would be under is now raised and its knee bends, and the body stays where the move has it: his lowest foot
  joint rides 1.5 to 5.5 cm up (standing: 2.5 to 3.6), nothing is under, and his hips go as low as the move means
  (46 cm in the second, where the lifted one read 63).

In play: bones 0.07 degrees from the move, clips left in the mixer none; two presses at a slime give strikes at 0.07
and 0.75 s. Seen as 40 stills from his side and 40 from the front. Not seen moving.

**The back-leg change taken out (the owner, 21 December 2026: "you basically broke the leg").** Both strikes are made
again without `backleg=`; the lean, the first strike's ending and `ground-legs.js` are kept. `backleg=` stays in the
converter but is used by nothing: bringing a trailing foot half way in with the knee solved to it bent the leg in a
way that read as broken in play, which no number here caught (the knees' bend stayed between 6 and 90 degrees). A
lunge's back leg is better left as recorded. As they are now: the back foot rides on its toes on the ground, the
knees bend 6 to 90 degrees, a foot that would be 8 and 14 cm under is raised and nothing is under the ground.

## The blow: what is held, what gives, and leaving it (22 December 2026)

Measured in play with no pictures, before and after (`scripts/runs/strike-exit.js`, `strike-fists.js`; the axe's own stroke,
not the tried strikes, which are not in every checkout).

- **The end of a stroke jumped.** The game went on posing the stroke for the frame after the strike had ended, with the
  strike's clock already back at nought: the edge went 55 to 99 cm in a frame, and a foot 59 cm, away and back. It is let go of
  (`Chop.end`) in the frame the strike ends, and quickly when he rolls or is struck. No jolt is now left at the end of
  a strike; the worst of three in a row at a slime was 117 cm and is about 39, inside the dash or the blow itself.
  Letting go *quickly* for the dash to the next strike was tried and was worse (37 to 45 cm at the dash).
- **The freeze held the wrong pose.** It began in the frame of the blow, before that frame was drawn, so what was held was
  the frame before: the edge 18 to 33 cm short of what it had hit. It begins a frame later now, once the blow has been
  drawn. What that uncovered: the last frame of a freeze was drawn with his lean and twist added a second time (the head 18 cm
  down and ahead for one frame); that frame is held too now.
- **0.05, 0.05 and 0.09 s** for the three strikes, and the animal gives before it is held (docs/animal-combat.md).
- **The top of the wind-up.** The hips and chest set off 0.03 and 0.02 s before the stroke changes over from drawing back to
  coming down, and so jumped to where they would have been. They set off with it now. Over that moment, three chops at a tree and
  three strokes at a slime: the edge's worst jolt went from 12 to 36 cm to 3 to 16, the hand's from 8 to 25 to 3 to 20. The stress
  run lands 11 or 12 of 31 as against 13 before: most targets moved by under 1 cm, and those near the 2 cm line fall on
  one side of it or the other.
- **The recorded strikes 1 and 3 at nothing** are shown on a bent clock (`strikeShown`, game.ts): 0.75u + 0.25u⁴ up to the
  blow and eased out after it. The strike's length and the moment of its blow are as they were. The edge passes the
  blow at 11 m/s, where it was 7 to 8 and level for a dozen frames; the top is quieter. It costs a little at the very start
  (a jolt of 5 cm became 8 to 10, in the edge only). The second strike is quickest before its blow and is left alone.

### His fists at an animal

The recorded blows are at a man's chest. At a slime the hand went by 69 to 83 cm from the middle of its top and 39 to
48 cm over it. He now goes down (0.32, and 0.42 for the third: no further than with the axe), leans, and the fist is brought
to the point: 26 to 33 cm from the middle, which is its near side. Three things got wrong first: brought there by an even
ease, the fist arrived four frames early and stood still when it struck, so its weight now gathers to the blow (power 1.8);
a firm reach snatched it 61 cm in a frame in the third blow (now 32); and the full lean on the third, which is recorded
leaning, bent his back level (now 0.2). A longer step was not tried: the step already slides his feet. Looked at in one still of each
blow from the side.

`strike-size`, `strike-dash`, `strike-speed`, `strike-legs`, `strike-aim` and `strike-feet` asked for a file of Vite's that
is not there under `npm run play`; they take three.js from `scripts/runs/three.js` now.

## Rolling out of an aimed stroke (22 December 2026)

```bash
npm run play -- "?fair&blind" run=scripts/runs/stroke-roll-out.js size=160x100
```

rolls out of the stroke at 14 moments, twice, ahead, back and to each side: the worst jolt of the edge, the hands and the
feet, beside the worst in the stroke before it.

| Leaving by a roll, 26 or 27 cases | before | now |
|---|---|---|
| The edge, mean and worst (cm) | 58, 157 | 28, 32 |
| The right hand | 30, 84 | 10, 13 |
| The right foot | 14, 17 | 8, 10 |
| In the stroke itself, the edge | 25, 41 | the same |

The cause: the axe was given back *by weight*. While the weight went down (0.24 s, after 0.1 s had been worse), the edge was
still held, exactly, to a place in the world worked out for a man standing up and facing where he now faced; he was already
turning and going over. The arm that could still meet that place changed from one side of its reach to the other from
one frame to the next, and the edge swung round with every turn of his. The worst were late in the stroke (0.72 and on)
and rolls back or to a side. Now the stroke is dropped whole in the frame the roll begins, and the arm goes on from the pose
and the speed it had, by the join, over 0.24 s (`Chop.end`, `HeroAnimator.letArmsGo`). For that the join had to know
the pose as it was shown, the exact reach made after it included (`InertialBlend.note`), and to carry a speed that goes
away from the new pose. The same serves when he is struck in the middle of a stroke, and when he walks off from one.

His bare fists at a rabbit: the full lean had his back level and his fist in the grass. For a point lower than a slime's
crown he leans 0.22 in place of 0.5, and the fist goes no lower than 42 cm.

## Bare fists: a lunge inside the blow (22 December 2026)

A film of two punches at a slime a little over a metre away showed him striking the air above it from where he stood. With
the axe he dashes to where the stroke is made from; with bare hands he had only his 0.95 m reach, and from 1.2 m the fist
ended 64 cm short, in a game where one's own eye says that is near enough.

- **A dash first, as with the axe**, reached it (5 cm from 1.0 to 1.5 m) but put a few frames of a run between standing
  and the blow: the hand moved 30 cm in one frame in a chain of three, and the blow came 0.1 s after the press.
- **What is in the game:** the blow begins at the press, and he goes there while the fist is drawn back (`LUNGE_RANGE`
  1.9 m, `LUNGE_STAND`, `LUNGE_SPEED` in `game.ts`). From 0.8 to 1.8 m the hand is at the animal at the blow (from
  1.3 m: hand 1.37 m out, the slime's side at 1.30), he is there one or two frames before it, and the worst jump in the
  chain is 12.5 cm. At nothing he still stays where he stands.
