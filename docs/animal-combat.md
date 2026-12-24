# Animals that fight back

Since 19 December 2026 the animals can hurt the hero. What each kind does is its **temper**
(`src/game/combat/animalCombat.ts`, `TEMPERS`); the minds that act on it are in `boar.ts`, `slime.ts` and `rabbit.ts`;
what a blow does to him is in `game.ts` (`takeBlow`, `tendHurt`).

## What each kind does

| Kind | He comes near | He strikes it |
|---|---|---|
| Boar | Looks up, then **SNORT!** with its angry face. If he backs off it lets him go. If he stays (2.4 s) or comes within 4.2 m, it **charges for real**. Within 1.6 m it swings its tusks (`gore`), with a step into him; from there to 2.2 m, too near to run, it walks up to him first. A trunk between them: it trots round it. | **GRRR!**, angry for 22 s: trots after him from up to 24 m, and charges again every 3 to 4.5 s. Then it gives up and walks home. |
| Slime | Curious; follows a little way off (as before) | **GRRR!**, angry for 12 s: hops after him and lunges from 1.9 m, every 2.2 to 3 s |
| Horned rabbit | Runs (as before) | Afraid for 30 s: bolts from more than twice as far and runs nearly twice as far. **Never fights** (the owner's wish); its `charge` is kept unused |
| Bird, fish | Fly or swim off, unchanged | Unchanged |

Anger runs down four times faster once he is further than the kind's `lets` distance. A blow that lands halves what is
left of it.

## What a blow does to him

He has **100 health**, shown only as red at the edges of the screen: a flash at each blow, and a lasting red edge
below about 65. With 8 s free of blows it comes back at 5 a second.

| Blow | Takes | Does | Word |
|---|---|---|---|
| Boar's charge | 40 | Throws him to the ground, turned toward the blow and over backward (fall, lie, get up: 2.5 s), and carries him about 1.5 m | `heavy`: THUD, BOOM, WHUMP |
| Boar's tusks | 20 | A stagger, for the side it came from, and a short shove | `strike`: WHAM, SMACK, THWACK |
| Slime's lunge | 12 | A stagger, and a short shove | `strike` |
| Any blow that takes the last of it | | Thrown down, then a **faint**: the dark comes over him (1.6 s), he is moved to the cave where he first woke (`WAKE`), mended, and the dark lifts | `crit`: KRA-KOOM!! |

- **Rolling** (Space) through a blow makes it miss: **WHOOSH** (a `block` word) if it would have met him. It misses for the
  first 0.52 s of the roll, though the roll is shown for 0.64.
- **A press made while he reels, rolls or lies there is kept** and done as soon as he can ([hero-moves.md](hero-moves.md#one-press-one-act)).
- **What he strikes reacts in the freeze**: an animal is moved on a thirtieth of a second in all, whatever the frame's length, in the frame of the blow and then held squashed
  with him (a slime is 10 cm into its give; it used to stand untouched through the whole freeze). The freeze is 0.05,
  0.05 and 0.09 s for the three strikes of a combo, with sparks at the point struck and an impact word.
- On the ground, in a faint, for 1 s after he gets up, or with a screen of his own open (the reader), no blow lands.
- The words are the impact words ([impact-words.md](impact-words.md)). The kind `anger` (GRRR!, HMPH!, SNORT!; ムカッ in
  katakana) was added for an animal getting mad: hot red, small, trembling.

## What the blow does to the animal (22 December 2026)

Measured with `boar-meets.js`, `slime-lunge.js` and `animals-struck.js` ([creature-checks.md](creature-checks.md#what-a-blow-does-to-it)).

| | Before | Now |
|---|---|---|
| Boar, after its charge has hit him | Ran on 1.2 to 1.35 m through him (5 to 10 frames inside him), then swung its tusks at him on the ground, 0.7 s after | Digs in (`runInto`: keeps 0.3 of its speed, brakes at 16 m/s² and not 9, head thrown back): runs on 0.06 m, never inside him, snout 0.36 m or more off |
| Then | | Stands over him and snorts for 3.3 s (`gloat`), then walks up. He is up after 2.6 s and safe until 3.6; its next blow can land at about 4.4 s |
| A charge that misses | Runs on past, 2.2 m or more | The same, 3.4 m in the run |
| Tusks, snout to his hips at the blow, begun from 1.2, 1.4, 1.5 and 1.6 m | 0.39, 0.58, 0.66, 0.73 m: thrown by something that never came near | 0.34, 0.26, 0.29, 0.39 m, never inside him |
| Slime, half a second after a lunge that hit | Sat 0.53 to 0.71 m from him | Flattens on him and bounces off: 1.2 m |

- The tusks are judged by the snout **as drawn** (within 0.5 m of him, `TOUCH`), and no longer by the distance between
  the two middles, so a hit is always one he saw, and stepping back out of the swing works.
- A boar pushed back by its own charge was tried and left out: it looked light.
- With the charge stopped short, the man gets up 1.6 to 2.2 m from it, which was a gap where it neither charged nor
  swung: it stood there for good. That is why it now walks up.
- A slime cannot hit him any more before it has left the ground.
- The game steps a struck animal twice before the hit freeze, so everything that should be in that picture has to begin
  in `struck`, and at once: in two updates the slime's furthest point has moved 15 cm, the rabbit's 13, the boar's 10.

## How it is joined up

- A creature calls `hitHero(blow)` and gets back `'hit'`, `'dodged'` or `'no'`; it calls `showAnger(at, word)` when it gets
  angry. The game sets who takes the blows with `setVictim`. With no victim (the creature lab, `?verify` and the other
  checks, which are `alone`), blows go nowhere, so those are unchanged.
- A blow with `quiet: true` (24 December 2026) makes him reel and nothing else: no red at the edges, no drawn word,
  no sound of a blow, and his health does not wait to mend. It is for a blow that is not a hurt: the gift of size
  striking back at an overreach ([size-gift.md](size-gift.md)). Only with `harm: 0` and `throws: false`.
- `__GAME__.combat` in scripts: `health` (read and set), `fainted`, `down`, and `hurt(harm, throws, from)` to try a blow (`from`: the side of him it comes
  from in radians, 0 ahead, a quarter turn his left).
- **Feeding, later:** `Temper.trust` is there and unused. Feeding will raise it, and trust should take anger away and
  keep a kind from warning. Nothing else should need to change.

## Checking it

```bash
npm run play -- "?fair" run=scripts/runs/animal-combat.js size=960x540
```

Each case alone with the hero in the real game: the boar when he stays, when he backs off, struck and walked away from,
rolled through; the slime struck; the rabbit struck; and a faint. It prints the acts, the blows with their times, the
words and his health. The first run of 19 December 2026:

| Case | Acts | Blows | Words |
|---|---|---|---|
| He stays | snort, charge, gore | 6.1 s −40 | SNORT!, THUD |
| He backs off | snort, root | none | SNORT! |
| Struck, walked away | hurt, charge, charge (22 December: it hits from further off, so it charges again where it gored) | 2.4 s −40, 7.8 s −40 (it was 60 in all) | GRRR!, BOOM, WHAM |
| Rolled through | hurt, charge, charge | none | HMPH! |
| Slime (since 22 December it is thrown off him, and may hop back first: 2.8, 5.4, 8.0 s) | hurt, lunge ×3 | 1.9, 4.5, 6.7 s, −12 each | GRRR!, SMACK, THWACK, WHAM |
| Rabbit | hurt, run | none | none; 10 to 20 m off after 6 s |
| Faint (4 health) | hurt, gore | −9 | KRA-KOOM!!; in the cave, 100 health |

What was found on the way: the boar would stand snorting forever when a trunk stood between it and him, because it
will not charge through one. It now trots round to the open side. The first slime lunged every 1.4 s, five blows in 10 s,
which was relentless; it is now 2.2 to 3 s.

## What is guessed

All the numbers (harm, the 100, the reaches, the anger times) are first guesses, set to feel right in a test and not yet
played by the owner. The boar's charge throws from its snout 0.45 m ahead of its middle; `boar-meets.js` measures how
far the snout is from him at that moment (0.4 to 0.5 m). The hero has no block in play (no shield for now), so rolling is his only defence.
