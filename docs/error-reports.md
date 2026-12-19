# The game's own error reports

While the game runs from `npm run dev`, it writes what goes wrong to **`scratch/browser-errors.log`**, one JSON
line each, in any browser (Safari included) and with nobody watching. An agent reads that file; nobody has to
open a console or copy anything. A built game does none of this. Code: `src/game/errorReport.ts`, and the
`report` plugin in `vite.config.ts`, which writes the file.

| Kind | When |
|---|---|
| `loaded` | The page started. Lines after it belong to that visit. |
| `error` | Something was thrown and not caught. Since 15 December 2026 an error inside a frame no longer stops the game: the loop asks for the next frame first (`tick` in game.ts). Before that, one such error froze the game for good. |
| `unhandled promise` | A promise failed with nothing to catch it: often a file that could not be loaded. |
| `console.error` | Anything the game or three.js reports as an error (a shader that does not compile, a frame that failed). |
| `slow frame` | A frame took over 0.4 s with the page in view. |
| `freeze` | No frame for 3 s with the page in view, sent from a watchdog in a worker, which keeps running when the page is stuck. With no error just before it, something is going round without end. |
| `freeze over` | The frames came back, and how long the freeze lasted. A freeze with no `freeze over` never ended. |

Every line says what the game was doing (`state`): the screen, the task and its phase and how far in, where the
hero was, what he held and carried, a tool change under way. The same message is written once a minute at most.

`npm run play` writes its runs' reports to `scratch/play-errors.log` instead, apart from the owner's play.

## Reading it

```bash
tail -n 20 scratch/browser-errors.log
```

A page loaded before this existed, or from a server that has stopped, reports nothing: reload it (a plain reload
keeps the saved house; only `?fresh` erases it).

## A freeze that only happens in play: the soak and the hang catcher (15 December 2026)

The checks step the game by hand, a frame at a time. A freeze that needs the animals' own minutes, or real time,
does not show in them. Two things for that:

```bash
PLAY_HANG=170 npm run play -- "?trials&soak=130&seed=1" run=scripts/runs/soak.js
```

- **The soak** (`scripts/runs/soak.js`) lets the game run in real time for `soak` seconds, the hero walked about the
  pool by chance (`seed`), and says how many frames a second it made, the longest gap, and what the renderer holds.
- **`PLAY_HANG=<seconds>`**, on any `npm run play`: when the page has not answered for that long it is stopped
  where it is, and the functions it is in are printed, innermost first. Give it more seconds than the run takes.

### The freeze at the pool, and what it was

The owner's game froze for good twice on 15 December, both times with the hero by the pool
(`scratch/browser-errors.log`: a `freeze` with no `freeze over` after it), and the tab then died. Walking the hero
over the same ground by hand, 4 lucks, never froze. The soak froze on both of its first two lucks, and the catcher
said where:

    pop <- way <- toDrink <- think <- update <- step <- tick        (src/game/creatures/needs.ts)

An animal setting off to drink asked for the shortest way to the water. The costs of the squares were kept as
32-bit numbers and the sums made in 64: a cost was put away a hair greater than the sum it came from, so the same
way to a square looked shorter each time it was reached again, and every square was gone over once for each of the
ways to it. Over open ground between an animal and the pool that is more ways than there is memory for. The costs
are 64-bit now, and a square is gone over once. The same two soaks: 130 s each at 60 frames a second.

What it looked like on the way to finding it, for the next time: the tab's process had died ("Target crashed"),
on a Mac with 8 GB, which read as running out of memory; and it was, but from the loop, not from the game's size.
What the renderer holds does not grow (geometries 397 to 409, textures 102, page memory about 110 MB over two
minutes).
