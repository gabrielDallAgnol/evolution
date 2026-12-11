# Evolution: a year among wolves

A survivors-like where the horde is not spawned. It is bred, by you.

You walk a valley for one year with a spear that throws itself. Nothing comes from a clock. Every wolf after the first few is the pup of two wolves that ate, and most of what there is to eat is what you kill and leave lying. So the size of the horde, and what kind of wolves are in it, is the record of how you played.

Three laws:

1. **Who kills, eats.**
2. **Who eats, breeds.**
3. **What eats at your fire is yours.**

## Play

    python3 serve.py

Then open `http://localhost:8766/index.html`. No build step, no dependencies. It also runs from any static host.

- **Walk**: drag anywhere, or WASD / arrows. The spear throws itself at whatever wild thing stands inside the ring drawn on the ground.
- **Tap while walking** (Space): drop one portion of meat behind you. A wolf with its fear gone eats that instead of you.
- **Tap while still**: kneel and light a fire. The spear is down. Meat heals you, feeds your dogs, pairs them (each pup costs a portion), and any carcass within the fire's round burns to bones.
- **P** pauses, **M** mutes.

What to know:

- Each wolf carries five inherited traits: Fear, Size, Speed, Litter and Hue. A pup takes one copy of each from each parent. Pale coats are bold, dark coats are shy.
- A wolf takes meat that lies farther from you than its fear. Hunger eats the fear. A wolf with none left comes for you: it crouches, then springs in a straight line. Step aside.
- You eat too: one portion every 24 seconds. With an empty pouch you lose a heart every 9. The wolves are the danger and the winter larder.
- A wolf with its fear gone, offered meat by a kneeling hand, eats and stays. Its pups are born yours, unless they inherit too much fear: those turn wild when grown.
- The year is twelve minutes. The only win is the thaw.

The strip in the top right shows how the wild wolves' Fear is spread, bold on the left. The red line is where a wolf's fear is exactly as long as your spear: wolves left of it stand inside your reach when they are not hungry.

## Files

    index.html, style.css    the page
    src/data.js              every number
    src/sim.js               the valley: no DOM, fixed 60 steps a second, seeded
    src/bots.js              players made of code, for measuring a habit over a whole year
    src/view.js, ground.js   the picture
    src/gfx.js               sprite loading and recolouring
    src/ui.js, main.js       the paper over the picture, and the loop
    src/input.js, sound.js   one stick and one tap; sound made in code
    src/tests.js, tests.html tests, in a browser
    tools/                   the same tests and the run tables for machines with Node
    docs/DESIGN.md           the idea, the rules that are planned and not caused, what else was considered
    docs/RUNS.md             numbers from runs

## Check

Open `/tests.html`: it must say `0 failed`. The button under it prints the standard table.

With Node:

    node tools/test.js
    node tools/table.js baiter,burner,keeper 6 1
    IMMORTAL=1 node tools/table.js leaver,baiter,burner 6 1

Test hooks in the address: `?seed=7`, `?bot=keeper&speed=8` (a bot plays), `&until=300` (stop there).

## Credits

Art from Eden. See `CREDITS.md`: some scenery is derived from Yar's CC-BY 3.0 tileset.
