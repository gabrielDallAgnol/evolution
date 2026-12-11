# Design

## The idea

In a survivors-like the horde comes from a spawn table: more of them, later, because the clock says so. Here there is no spawn table. The valley holds four dens, some rabbits and two herds of deer. A wolf that eats twice finds a fed mate and whelps. A pup inherits its parents' traits. Most of the meat in the valley is what the player kills and cannot carry.

So the usual loop is turned on its side. Killing is not what ends the horde: killing and walking on is what feeds it. And because wolves differ, and only the ones that ate breed, the player's habits choose which wolves there will be more of.

## The three laws

1. Who kills, eats. A kill lies where it fell. Whoever gets to it has it.
2. Who eats, breeds. Two meals (one for a small wolf) and a fed mate at the den make a litter.
3. What eats at your fire is yours. A wolf with its fear gone, given meat by a kneeling hand, stays.

## How the causes are wired

- **Fear** is a distance, 30 + 200 × F pixels. A wolf will not take meat nearer the man than that. Hunger shrinks it to nothing at hunger 0.85.
- **The spear's reach** is 110 pixels and is drawn on the ground. Anything wild inside it is thrown at. Fear below 0.4 is a fear shorter than the spear: those wolves stand inside the reach to eat, and are the ones speared. The spear-thrower lengthens the reach to 150 and moves that line to 0.6.
- **Meat** is the only currency: it heals the man, feeds him, feeds dogs, pays for pups (one portion each), and breeds wolves if left lying. It rots in 45 seconds.
- **The fire** (kneel) is the one way to deny meat: a carcass within 60 pixels burns to bones. Kneeling puts the spear down.
- **Bait** (tap while walking) is the one way to spend meat on safety: a wolf with its fear gone takes meat within 150 pixels instead of the man.
- **A bite is a meal.** The wolf that bites you has eaten, and will breed.
- **The man eats.** A portion every 24 seconds, or a heart every 9. This is what stops "burn everything" from being the answer: an empty valley starves him in winter.
- **Dogs** are wolves with the same genes. A dog pup that inherits Fear of 0.5 or more turns wild when grown (a throwback), carrying your breeding back into the dens.
- **Knacks** (hide coat, spear-thrower, bow, drying rack) arrive when a want has been felt often enough and the means are in hand, as in Eden. Not on a level-up.

## Planned on purpose

These are set by hand, not caused. Listed so nobody takes them for emergent.

- The year lasts 720 seconds, in four seasons that start at 0, 150, 360 and 510. The rabbits' numbers per season are a table.
- The valley starts with four dens of two grown wolves and two or three pups each, with a lean per den (quick, big, bold, many pups).
- Three lean wolves from the bold den start 330 to 430 pixels from the man, so the first minute is not empty.
- The man starts with three portions.
- No more than 520 wolves live at once (a cap for the machine, reached in no measured run).
- The bots' dodge skill is a number (0.7), not a model of a hand.
- The thaw ends the year and is the only win.

## What was considered

Five ideas were written up by a panel and judged by two critics (a third critic and the panel's own summary did not finish).

1. **What the Wolves Left**: you are the deer herd, and your build is who is still alive in it.
2. **Throwback**: this game.
3. **Lean Year**: a food chain, and a band that follows a fire-carrier.
4. **Firsthand**: one hand that holds either a brand or a thing; crafts come from wanting with a thing in hand.
5. **Ring of Years**: a ring of fast time around the player ages everything in it, friends included.

One critic ranked Ring of Years first and Throwback second; the other ranked Throwback first. Both ran an early prototype and found the same faults, which are fixed here: the spear's reach is now the visible selector, meat can be denied by burning, kneeling is a deliberate tap, each pup costs a portion, and the year opens with wolves already near. The crouch-and-spring attack comes from Firsthand. Ring of Years is the one most worth building next.

## Known limits

See `docs/RUNS.md` for the numbers. In short: how the player handles meat changes the number of wolves by a large factor within one year. The change in their mean traits within one year is small; it shows across years, since each year's founders are the wolves the last one left.
