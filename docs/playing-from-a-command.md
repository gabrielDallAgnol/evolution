# Playing from a command

`npm run play` opens the real game in a browser nobody sees, does what it is told, and brings back pictures, timings and the hero's checks. It needs Google Chrome (or set `CHROME` to another one) and nothing else: no running server, no window.

```bash
npm run play -- "?water&rain" at=-160,1.2 look=1.35,0.3,5 hold=KeyW:2 shot=pool
```

```bash
npm run play -- check=verify twice
```

| Step | What it does |
|---|---|
| `at=x,z` | Puts the hero there |
| `look=yaw,up,far` | Turns the camera: the way round and up in radians, and how far back |
| `sheet=prefix` | Puts every shot taken so far whose name begins with `prefix` into one picture, `prefix_sheet.jpg`, in order and labelled. In a `run=` file, `await sheet('prefix', columns, crop)`: for seeing a move whole |
| `view=x,y,z,tx,ty,tz` | Puts the camera anywhere, looking at a point, for the shots that follow; `view=off` gives it back to the game. For seeing a place from where the hero cannot stand |
| `wait=seconds` | Lets time go by |
| `hold=KeyW:2` | Holds a key for that long; `KeyW+ShiftLeft:2` holds two |
| `rain=0..1` | That much rain, at once |
| `shot=name` | Saves `scratch/shots/name.jpg` |
| `screen=name` | Saves the whole page as the player sees it, the HTML screens over the 3D included (the reader, the book), as `scratch/shots/name.jpg`. `shot=` takes the 3D canvas only |
| `time=60` | Milliseconds a frame takes: the middle of nine goes of that many frames |
| `run=file.js` | Runs a file in the page, with `g` (the game), `go(seconds)`, `hold(keys, seconds)`, `time(frames)` and `await shot(name)`. What it returns is printed |
| `size=1920x1080` | Size of the picture |
| `check=verify` | The animation check. `check=verify:roll,ladder` plays only those (and what they need, such as the log taken up first), in about half a minute instead of four; the others are left out, so a number may differ a little from the whole check, which is still the judge. `check=moves` is the hero's movement. With `"?clips"` as the first word, the check plays the recorded uses (docs/animation-pipeline.md) |
| `twice` | Runs each check in two fresh browsers and says what was not the same |

**Without a graphics chip** (a cloud container), put `&blind` in the switches: time goes by with nothing drawn but the shots, and no shaders are made ahead. `npm run play -- "?fair&blind" run=scripts/runs/joins.js size=160x100` then takes about 10 seconds where it did not finish before. The numbers are the same: only drawing is left out. Do not use it to time frames.

Steps are done in the order given. It ends with an error when a check fails or the page reports one, errors included that nobody would see in the picture. A first word that begins with `?` is the game's own switches; left out, it is `?fair`.

`PLAY_HANG=60` before the command: when the page has not answered for that many seconds it is stopped where it is and the functions it is in are printed, for a game that freezes (docs/error-reports.md). A `run=` file can keep a file with `saves[path] = text`, under `scratch/` or `public/assets/hero/clips/`.

It serves the files itself and does not watch them, so another session saving a file does not disturb a run. Two sessions can play at once if the second sets `PLAY_PORT` (say `PLAY_PORT=5191 npm run play -- ...`): without it the second stops with "Port 5190 is already in use".

## The same every time

The checks give the same numbers to the last digit. Pictures show the same woods, water and hero, but creatures may stand a little differently, as they still draw on chance while they load: take a picture twice before blaming a change for a moved slime. (`play` adds `?still`, which keeps the game from running until it is told to.) Until 14 December 2026 they did not: `?verify` found 12, 13 or 14 faults in the same game. There were three reasons:

- **The game ran while it loaded**, so the pose a check began from depended on how long loading took. In `?verify` and `?moves` the ordinary loop now never runs (`manual` in `game.ts`), and they begin when everything has arrived (`allLoaded` in `repeatable.ts`).
- **Chance.** Each scenario now has luck of its own, fixed by its name (`fixChance`), so one scenario changing does not disturb those after it.
- **Trees were coloured in the order their models arrived**, so the woods differed at every visit. Anything that takes a number from `rand` must do it before it waits.

So a check that changes now changed because of the game. Since the hero has no sword or shield for now, `?verify` leaves them out; `?verify&armed` still goes through them.

## Far models

`src/game/creatures/farModel.ts` makes a simpler version of each tree, stump and sapling as it loads, for use more than 24 m away. The surface may move 2.5 cm, about a pixel and a half there. It took the solid far triangles from 740,000 to 226,000, and frames from 10.0 to 9.6 ms at the pool: worth having for a bigger world, but triangles were not what cost most. Spruces are left as they are, since their boughs are two-sided cards that cannot be joined.

At 1920 × 1080 on the development Mac a frame takes 13.5 ms at the pool and 9.9 in the yard. No one thing stands out: grass about 1 ms, wood 2, leaves 1, the mirror 1.5 to 2, the game itself 0.5.
