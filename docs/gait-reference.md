# His walk and run beside real people's

Built 16 December 2026, because the owner found the walk and run unnatural while every number the project had for
them passed: those numbers were set by us, and nothing set them beside a real person.

```bash
npm run check:gait
```

Real walks and runs from the CMU motion capture set (`evolution-3d/cmu`) are converted onto his own skeleton
(`clipRetarget.ts`), his baked strides are posed on the same skeleton, and both are measured the same way over one step
cycle, from his left foot's furthest reach ahead to the next (`src/game/gaitReference.ts`). Angles are the same
whatever the size; heights are in shares of the leg's length, so a taller walker is not taken for a bouncier one.

| It gives | Where |
|---|---|
| Every measure, worst first: how far his curve is from their mean, in their standard deviations (over 2 is marked `!!`: further from them than nearly any of them is from the rest), and the range and mean of each | printed |
| His step's length in time beside theirs, and theirs made his size (a step scales with the square root of the leg, at the same Froude number; their legs taken as 0.9 m) | printed |
| A chart for each measure: their mean (black), one standard deviation (grey), his (orange) | `scratch/gait/walk.svg`, `run.svg` |

`&walk=02_01,07_01` or `&run=16_35` choose the recordings. By default: 18 walks (34 steps) and 18 runs (8 steps: the
runs are short recordings, and most hold less than one whole step).

The measures: thigh forward of upright, knee bend, foot toe-up, foot off the ground, hips up and down, hips side to
side, pelvis tilt, pelvis turn, shoulders against the pelvis, trunk lean, upper arm forward, elbow bend.

## What its first run found (16 December 2026)

The walk (step 0.67 s; theirs at his size 0.90 s):

- **Hips bob 3 times theirs** (10.5% of the leg against 3.1%), in sharp spikes: the stride caps the hips where a leg
  can just reach (`Stride.hips`, a `Math.min`), and each cap is a corner.
- **The knee dips and jumps early in the step** and bends too little in the swing (peak about 45°, theirs 60°).
- **No pelvis tilt** (1° against 11°).
- **Corners in the thigh, knee and foot curves**: pieces joined, not one movement.
- **Hurried**: 30% more steps a minute than a person of his size walks at the same Froude number. The game walks him
  at 1.6 m/s, which for his legs (0.66 m) is a brisk man's 1.9 m/s.
- Arms swing about twice as far as theirs.

The run: thighs and knees swing far more than theirs (thigh range 82° against 68°), the arms swing forward and back
where runners hold them back and bent (mean -26°), shoulders and pelvis turn twice as much, little lean (7° against
19°), the foot down 18% of the step against 35%.

## What it does not do yet

- The run's reference is thin (8 steps). More run recordings would help (subject 9 has eleven short ones).
- It measures the bake, not the game playing it: `scripts/runs/gait-fidelity.js` measures the game.
- No film of a real walk beside his yet: the charts are the comparison.
