# Food and water

Animals get thirsty and hungry and see to it themselves; the hero can do both with E. Built 15 December 2026. **Nothing comes of it yet**: no one grows weak without, and for the hero a drink only settles his breath. What eating every day or two is to mean is in [story-and-world.md](story-and-world.md).

| File | What |
|---|---|
| `src/game/world/food.ts` | The fruit: where it hangs, plucking, swallowing, growing again |
| `src/game/creatures/needs.ts` | Thirst and hunger, places to drink, the way there, and `MouthTo` |
| `fruitBushes` in `src/game/world/forest.ts` | Where the 13 bushes stand: round the yard, by the pool, along the track and in the woods |
| `eat` and `drink` in `src/game/game.ts` | The hero's |

## Fruit

Three bushes in five bear red berries, the others blue. Each has up to 15 mouthfuls (a mouthful is three berries together). One that is eaten is bare for about 25 seconds, then grows from green to ripe in 170 (`GROWS`).

A bush changed by the hero's gift of size bears by its size (`food.resize`, `food.ripen`; [size-gift.md](size-gift.md#a-fruit-bush)): big, all its fruit at once, once a day, each berry 2.2 times as big and hanging up to 1.7 m; small, one fruit in three, low enough for a rabbit.

## Animals

| | Drinks | Eats fruit hanging at |
|---|---|---|
| Rabbit | Crouched at the edge, lapping | 10 to 46 cm |
| Boar | The same, for longer | 15 to 75 cm |
| Slime | Leans its front in and swells; it goes down again in 45 seconds | 10 to 30 cm, whole |
| Songbird | Beak down, then head thrown back to swallow, three times | From on top of the bush |

Each wants to drink every 110 to 220 seconds and to eat every 80 to 160, nothing else being the matter. Fright ends an errand, and it is taken up again later. They keep clear of the hero and of each other's places. The trout feed at the bed as before.

The way there is found over squares of half a metre (`way`), round trunks, stones, the house and the water, and is worked out anew as trees fall and walls go up. The boar comes about 45 m to the pool, so **it can now be met near the house**.

To give another animal all this: acts called `drink` and `eat`, a `mouth()` read from its bones, a `Needs` in its mind, and `needsOf` in its herd. The rabbit is the one to copy.

## The hero

`E` by a ripe fruit within reach: *Eat red berries*. `E` facing the water at its edge, or standing in it up to 50 cm: *Drink*, two handfuls.

## What was learned

- **A pose does not bring a mouth to the water.** The bank slopes, and no two animals are one size. `MouthTo` looks at where the drawn mouth is each frame and bends a little more or less until it is there: within 1 cm in height for the rabbit and the boar.
- How far ahead a mouth is depends on how low it is. The boar stood 31 cm short of the water until it had a distance of its own for stooping (`stoops`).
- The hero's hand needs 0.6 to 0.7 seconds to get to his mouth: the arms are eased. The fruit was swallowed at his chest at first.
