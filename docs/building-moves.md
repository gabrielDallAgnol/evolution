# Building by hand: the hero's moves for making furniture

Begun 20 December 2026 (night). The owner: making furniture is "more surgical": the hands must be exactly where the
work is (a peg in its hole, a cord round a joint, a board on its bearers), while the body moves like a person's.

## The idea

The two halves of that are now separate tools, and building is where they meet:

- **The body from a recording.** Kneeling, crouching, bending over a thing, striking: Mixamo has real people doing these
  (docs/animation-library.md: the farming pack's kneeling work, planting, digging; the axe pack's downward strike;
  kneeling down and up). A recording gives the weight shifts, the timing and the small motions no rule makes.
- **The hands from the lab, exactly.** `__POSE__.warp` with **exact keys** (`exact: { … }`, poseLab.ts) puts each
  palm where the work is, to the centimetre, at the moments given, and spreads the change over the time between, so the
  recording's body carries on round it. The rules then judge every frame, and `ground-lift.js` keeps him out of the
  ground.

What a building step then is: **a recording of the body, the joint's place on the thing, and the hands' path at the
joint** (a few keys), baked per height band where the joint can be at different heights (as the seats are: sitting.ts
`blendForHeight`).

## The four joints (house-building.md "The joints"), what each needs

| Joint | Body (recording) | Hands at the joint | State |
|---|---|---|---|
| **Lash** (bind two pieces with cord) | kneeling work (farming pack `kneeling_idle`); standing at a table height: holding idle | both palms on the joint, one winding round it, one holding | **First try made**: `lash a joint kneeling` (below) |
| **Drive** (knock a peg or a leg in) | kneeling or crouched, the axe's back as a hammer: the axe pack's downward strike, shortened, from a kneel | the left hand holds the peg upright; the right hand's axe head meets the peg's top at the blow (the axe's length from the palm: equipment.ts) | Next: needs a key on the **tool's head**, not the palm (a small addition to `warp`: a key for a point held in a palm) |
| **Lay** (set a piece in its place) | picking up and putting down at a height (the farming pack's box carry, `pick fruit` at three heights; a putting-down recording to download) | both palms on the piece's ends, the piece following the palms (as the log does) | Next: the piece as a prop in the warp (its path from the palms), and heights as the seats are |
| **Notch** (cut a hollow with the axe) | the axe pack's downward strike, standing, at a log on the ground | the axe head at the notch | After Drive: the same key on the tool's head |

## The first try: lashing a joint, kneeling (`scripts/runs/warp-lash.js`)

Mixamo's kneeling work, with exact keys every 0.2 s: the left palm holding the joint, the right going round it in a 4 cm
circle every 0.8 s. The joint 25 cm up, 24 cm ahead of his knees (a stool's stretcher on its legs).

- Both palms **0.0 cm** from where they were sent, at every moment measured (0.4, 1.2, 2.0, 2.8 s).
- On his real skin (move-quality.js): lifted 5.3 cm out of the ground (his knees on it), then 0.3 cm under at most,
  a 4 cm jump at its very end (the last key to the recording's end), no sliding.
- The rules (as a person's): every frame "broken" for balance and ground: kneeling, the rules see no feet under him
  (his toes are tucked) and the knees on the ground read as in it. These are the rules' faults with kneeling, not the
  move's (the seiza has the same): a rule that knows a kneel is on its knees is the next rule to mend.
- Looked at from the front (move-sheet.js): kneeling upright, hands down at the joint before his knees. The circle is
  small at this size; the palms face up where they should face the work (to set per joint: `palmDown`, or a facing
  given with the key).

## What to build next, in order

1. **A key on a point held in the hand** (the axe's head, a peg's tip): for Drive and Notch.
2. **The piece as a prop in the warp**: its path taken from the palms between taking and setting, so Lay can be baked
   with the piece and the game can place it from the bake (docs/baked-uses.md).
3. **The rules for kneeling**: knees and tucked toes as what he stands on (balance), a knee on the ground not "in" it.
4. **Downloads**: putting a thing down at a table and on a shelf, hammering (Mixamo has hammering and pick-up/put-down
   clips not yet taken), each a single link or a pack.
