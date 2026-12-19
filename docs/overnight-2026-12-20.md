# The night of 19 to 20 December 2026: animations

Asked: check the animations found in Mixamo, implement them, think about the moves in between (fighting, being hit,
getting up), build the tools that make sense, anticipate the farm, and try the moves for making furniture. Decided
before the owner slept: the floor sit is a **kneel on the heels**, the fight **uses the axe pack**, merge to main when
the checks pass, and for building **a plan and one try**.

## What to try in the morning

| Where | What |
|---|---|
| The game, **key 0** | Kneels down and sits back on his heels, upright; 0 again stands him up |
| The game, **key B** | Knocked out onto his back; B again, he gets up (the faint, and the cave's waking) |
| The game, **the axe in hand, J** (or the strike button) **at an animal or the air** | Recorded axe strikes (trees and logs still get the chop). Press again in rhythm for the combo |
| The game, **roll, block, being hit** | Recorded, on his body |
| The phone, `?stage&play`, the **moves…** list | Every move: the 33 from Mixamo, the seats, the kneel, and `lash a joint kneeling` (the building try) |

## What was done

- **The library**: 103 Mixamo clips on hero_base (docs/animation-library.md), and a run that bakes any of them into game
  moves (`bake-library.js`), **lifted out of the ground** (his body sank where the actor kneels: up to 18 cm) and **in
  place** where the game moves him. 33 baked (fighting, falls, the roll, climbing a step, reading standing, picking fruit
  at three heights, planting, digging, watering, carrying a box, kneeling at work, crouching).
- **How good a move looks, measured on his real skin** (`move-quality.js`: under the ground, sudden changes of speed,
  sliding feet), because the rules misread floor work. Contact sheets from side and front (`move-sheet.js`), any move
  joined smoothly to the next (`join-moves.js`), any move lifted out of the ground (`ground-lift.js`).
- **The floor sit** (docs/sitting.md): Mixamo's kneeling, then onto his heels by **exact warp keys** (new: a pose put,
  not searched for). A rule mended for it: the knee's twist, now the turn between the knee's and the ankle's hinges.
- **The fight**: recorded strikes, roll, hit and block in place of the first hero's clips. The swing with the axe is a
  chop only at wood. The three strikes are cut from **one recorded combo**, so a press in rhythm chains as a person
  does (the in-between): jumps from 45-55 cm down to 20.
- **Building** (docs/building-moves.md): the plan (the four joints, what each needs) and the first try, lashing a joint
  kneeling: the hands on the joint to the centimetre, the body the recording's.

## Checks, at the end

- Types clean. The animal fight check (`animal-combat.js`): as on main (the roll clears the charge, the faint faints),
  over three runs; it is not steady (one run differed in two cases).
- The baked uses as a player (`npm run check:uses`): log 22 of 22, slime 24 of 24 (a first run, alongside another bake,
  took the log 7 of 21; main alone, 11 of 22: **this check is not reliable while the machine is busy**).
- The lab's own moves and the fuzz (dry bake): exactly as before the night's rule change.
- People against the rules (`rules-vs-people.js`): as before.

## Not good yet, and next

1. **A late combo press** still jumps 36 cm (cross-fade from further on in the strike); the hit and roll start
   mid-motion. A rule for the next press to wait for the cut's end would make it seamless.
2. **Travel in a move** (the faint ends 1.3 m back, the climb 77 cm aside): the game plays a move where he stands and he
   goes back after. The game should move him with a move's travel (root motion) for falls, climbs and carrying.
3. **The rules and kneeling**: the rules see no feet under a kneel and the knees "in" the ground; every kneeling frame is
   "broken" though it looks right. Knees and tucked toes as what he stands on.
4. **Building**: a warp key on a point held in the hand (the axe's head) for Drive and Notch; the piece as a prop for Lay.
5. **The farm**: planting, digging, pulling, watering and picking at three heights are baked and look right on the
   stage; picking fruit can be blended by height as the seats are.
