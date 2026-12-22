# The camera that follows him

`src/game/hero/followCamera.ts`, told each frame by `updateCamera` in `game.ts`. This page says what each of its
motions is for, with the numbers of 22 December 2026, and what was tried and left out. Pixels are of a 1280x720
picture. The numbers come from one run, to repeat after any change to the camera, to what shakes it, or to a fall or
a roll:

```bash
npm run play -- "?fair&blind" run=scripts/runs/camera-feel.js size=160x100
```

The rule behind all of it: **the camera moves little, and only to say something.**

| Motion | What it is for | Before | Now |
|---|---|---|---|
| Shake, a blow on a slime | A blow is felt | he moves 0.1 px, trees 30 m off 1.6 to 6.9 by luck | he and the trees together: 4.7 px on the first frame, under 1 px by the 14th |
| Shake, struck; thrown down | The same, harder | he 0.2 and 0.3 px, trees up to 15 and 24 | together: 11 and 15 px; 15 is the most any shake gives |
| A roll, standing | Nothing | he shrinks 14%, 235 to 201 px, and grows again | 10%, 235 to 211 (the camera left behind, not the lens) |
| A roll out of a run | Nothing | shrinks 7% | 2% |
| Lying on the ground | He is seen where he lies | his hips 234 px below the middle | 157 px, and back at 81 to 87 as he stands |
| The wheel, a notch in | A glide, like a notch out | 55 cm in one frame | 21 cm in two frames, there in about 15; out the same |
| The view turning by itself, the mouse touched | The player's hand comes first | 60 degrees a second to none in a frame or two | dies away in about 0.15 s; still waits 0.6 s |
| The right stick, just past its dead zone | Fine aiming | jumps to 29 degrees a second | from 0; 6 at 0.3, 47 at 0.6, 138 at full |

At 30 and 120 frames a second the first frame of a shake, the roll, the resting height lying down and the wheel agree
with those at 60 (within 2 px).

## How each is done

- **Shake.** The camera is *turned* after it has looked at him. It used to be moved sideways before looking, and looking
  turned it back onto him, so all at his distance stood still while the trees slid: a blow moved the background only.
  The shake is a cosine at 10 a second from the blow, so the first drawn frame is always its strongest (it was a sine
  that ran for ever, met wherever it happened to be). It keeps its strength while the hit holds time still (`frozen`,
  from the controller's own hit-stop, so a longer stop holds it longer by itself), its beat going on, then dies at 10 a
  second. A weaker shake does not break into a stronger one. `triggerShake(amount)` is as before: 0.12 radians for each
  unit, 0.02 at most, so amounts over about 0.17 are all the same.
- **The lens** opens with speed only, 2 degrees at a full run. A roll no longer asks for 4 of its own.
- **Lying.** The point looked at goes down half a metre, by the same `fall` value that lays his body down, a little
  after him. It starts up as soon as that value begins to fall, so a changed fall or get-up keeps in time with no
  second set of numbers here. Waking in the cave after a faint he is lying, and the camera starts low there.
- **The wheel** sets `reach`; `near` glides to it. Walls are asked for at `near` and still pull the camera in at once.
  `setCamera` (`FollowCamera.place`) sets both, so scripts and checks have their distance as they did. Anything that
  writes `view.reach` directly gets the glide.
- **The self-turning** (running to one side) dies away at 14 a second for as long as the player's hand counts as on the
  view, and comes and goes at 4 otherwise.
- **The right stick** (`input.ts`) has one round dead zone of 0.18 and a curve of 1.6. Judged by axis, a shallow
  diagonal (0.6 and 0.15) went straight across; now it goes where it is pushed. Inside the dead zone it is exactly 0,
  as any other value counts as a look and would hold off the self-turning.
- **Less motion.** Where the player's system asks for it (`prefers-reduced-motion`), a quarter of the shake is left
  (1.2 px for the slime) and the lens stays at 50 degrees. It is read each frame.

## What is good and should stay

- The mouse is raw, with no smoothing.
- The lag behind him (rate 14): 0.08 m walking, 0.27 m running, 0.40 m in a roll; within 3 cm of that at 30 and 120 frames a second. No
  looking ahead: turning about already swings him from -53 to +64 px, and more would be more motion.
- It does not follow the bob of his hips or the tuck of a roll, and does not move in a strike at nothing.
- It looks lower at him lying only with the view from above (all of it from 0.1 rad down, none from 0.1 up), and never
  lower than 0.95 m: near level, and wading, the lower look brought it onto the ground or the water, which pulled it in to
  0.55 m. Now 5.2 m throughout with the view level and 0.18 from below, on land (`camera-feel.js`).
- The ground is one of its walls, so looking up from low down at him lying, the camera comes nearer and stays 0.2 m
  over the grass.

## Tried or proposed, and left out

- **Asking for his standing height back only when he is up**: he overtook the camera and stood 50 px too high.
- **A shorter wait (0.25 s) after a tiny mouse movement**: slow, careful aiming also comes as 1 to 2 px a frame, and the
  view would turn against the hand between movements.
- **Treating the eased distance as a wall's push alone** (so the wheel is free of it): a notch in with a wall behind
  would have dipped him nearer than the wall and back. The run has that case: the distance stays where the wall puts it.
- **Easing the arrow keys**, which still go from none to full turning in a frame: not tried.

The rock: `npm run play -- "?cave" run=scripts/runs/camera-walls.js` gives 0 of 240 views through it, with every distance
the same as before these changes. (That run could not find three.js when the server used another port; it asks the page now.)
