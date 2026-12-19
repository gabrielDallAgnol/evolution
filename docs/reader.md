# The reader, and levels and points

Built 19 December 2026, as step 6 of [episodes-one-and-two.md](episodes-one-and-two.md) ("The reader"; "Levels and
points"), **without** the asking-in-words part (no model): that is for later, and the design leaves room for it.

The hero's e-reader, his one thing from home. Unbranded: it is "the reader", never a trade name. **R** opens it; on a touch screen, the **Read** button (top right), and **Close** or a tap outside it shuts it.

## What it is

| Part | File |
|---|---|
| The feature: the key, what he has done, the save, `__GAME__.features.reader` | `src/game/reader/reader.ts` |
| The catalogue of books, as data | `src/game/reader/catalogue.ts` |
| Experience, levels, points, books owned (numbers only, no page) | `src/game/reader/progress.ts` |
| Search in plain words | `src/game/reader/search.ts` |
| The screen | `src/game/reader/readerScreen.ts` |

It is a feature (adding-a-feature.md): one line at the end of `src/game/featureList.ts`. It is left out of the
checks and labs (`world.alone`).

## The screen

An e-ink reader held up over the view: a charcoal body with a wider bezel at the foot and a hairline crack in one
corner, a paper-grey screen, black type, no colour. Changing a page flashes the screen black for 90 ms, as e-ink does.

- **Library**: the books he owns. *Read* opens one on the reader itself. A book of building (Simple Furniture) is the
  same step-by-step building as the paper book (`home/book.ts`): one thing a page, its drawing (the same drawing,
  `drawing()` from book.ts, in grey), the wood it takes and how much of it lies about the house, the steps, and
  *Make it here* / *Mark a place for it*, which closes the reader and starts choosing where it goes
  (`house.builds.startAiming`), exactly as the paper book does. A book of text (the yellow coat) is pages of text.
- **Store**: the books not owned, with what they make, their price and level. *Buy* is greyed with the reason when
  he cannot (level, points). Placeholders show as *Soon*.
- **Search**: type "I want to build a table" and Enter. Every book whose title, things taught or other words meet the
  words is listed with a sentence made from the catalogue: "*Simple Furniture* has the table. 3 points. You have 0."

Keys while it is up: **1** Library, **2** Store, **3** Search, **← →** turn the page, **R** or **Esc** close. The
mouse is free (the reader lets go of it), and the hero stands still (`holdsControls`). Typing in the search box goes
to the box only: the box's keys are kept from the game's input, so typing "wasd" walks nobody.

## Experience, levels and points

| Done | Experience the first time | Found how |
|---|---|---|
| A step of the house (wall, door, ladder made, ladder stood, roof, fire, bed) | 60 | The reader looks at `house.done()` every half second |
| A thing made from a book | 40 | `house.builds.made(plan)` |
| A tool found | 25 | `house.tools` |
| The first log carried | 15 | A `carry` usable that is `taken` |
| A food eaten (each food its own) | 20 | Told: `happenings.tell({ kind: 'ate', what })`. **Not told yet: needs one line in game.ts** |
| A creature beaten (each kind its own) | 30 | Told: `happenings.tell({ kind: 'defeated', what })`, for the combat work |
| Anything else, the first time | 15 | Told: `happenings.tell({ kind: 'first', what })` |

- **Repeats give less**: each kind of thing (`key`) gives 0.6 of what it gave the last time, never under 1. A
  second stool gives 24, a third 14; red berries 20, 12, 7, 4... (`REPEAT` in progress.ts). These numbers are first
  guesses, not tuned by play.
- **Levels**: level 1 to 2 wants 100, then 150, 200, 250 (`toNext`). Each level brings **3 points** (`POINTS_PER_LEVEL`).
  He starts with none: the first book is bought after the first level, which is about one house step and a stool.
- **Levels make him no stronger** (story-and-world.md).
- Gains show at the foot of the screen for a few seconds (`+40 · Made a stool`); a level says so in the place line too.

Things counted are remembered (`counted` in the save), so a reload does not give them again; and since what was made
comes back only after the logs load, a count is never lowered. The first time the reader runs on a house built before
it existed, it gives the experience for what is already there, once.

## The catalogue

`catalogue.ts`: each book's `id`, `title`, `blurb`, `teaches` (plain words, shown and searched), `plans` (the things it
makes, from builds.ts), or `pages` (text), `price`, `level`, `owned` (from the start), `placeholder` (not in the game
yet: shown, not sold), and `words` (more words to be found by: "sit" finds the stool).

| Book | Price | Level | |
|---|---|---|---|
| The Little Yellow Coat | — | — | Owned from the start: the children's book with the small yellow figure. Its three pages are placeholder text |
| Simple Furniture | 3 | 1 | Real: stool, table, bench, wall shelf (builds.ts) |
| Roofs and Shelters, Fire and Hearth, Fences and Snares, Hand Tools, Rafts and Small Boats | 4 to 10 | 2 to 5 | Placeholders |

A new book of building: add its plans to `PLANS` and a `BookDef` to `BOOKS` in builds.ts, then an entry here with
`plans: plansOf('<id>')`. Nothing else.

## Saved

In the browser, beside the house: `localStorage['spire.reader.v1']`. `?fresh` forgets it with the house (and, as
with the house, must never be used in the browser the owner plays in). `?verify` and `?moves` neither read nor keep it.

## From a script or another feature

`__GAME__.features.reader`:

| | |
|---|---|
| `open(tab?)`, `close()`, `show(tab)`, `read(id, page?)`, `turn(by)`, `find(words)` | The screen |
| `isOpen`, `tab`, `state` (level, experience, points, owned, done, counted), `into` ({ have, want } of this level) | To read |
| `gain(amount, why, key?)` | Experience; repeats of `key` give less. For anything not yet told through `happenings` |
| `first(what, why?)` | 15, once ever per `what` |
| `addPoints(amount, why)` | Points from a rare find |
| `buy(id)` | Returns why not, or `bought <title>` |
| `search(words)` | `[{ book, says }]`, what Search shows |

A feature should rather `happenings.tell(...)` (features.ts) than call the reader, so it does not depend on it.

## Checking it

```bash
PLAY_PORT=5193 npm run play -- "?fair" run=scripts/runs/reader.js screen=reader_store run=scripts/runs/reader-buy.js screen=reader_read run=scripts/runs/reader-close.js run=scripts/runs/reader-search.js screen=reader_search
```

It prints the numbers at each step (level, experience, points, books, the searches, that the hero does not move while
it is open, that Esc closes it without pausing) and saves two pictures of the whole page. `screen=name` is a step added
to `npm run play` for this: `shot=` takes the 3D canvas only, and the reader is HTML over it.

## Hooks added

- `happenings` in `src/game/features.ts`: things the hero did, told by whoever saw them. game.ts does not tell any
  yet; eating needs `happenings.tell({ kind: 'ate', what: fruit.bush.kind === 'red' ? 'red berries' : 'blue berries' })`
  where the fruit is swallowed.
- `drawing` and `NAMES` exported from `src/game/home/book.ts`, so the reader draws a plan as the paper book does.
- While the reader is open it keeps `pointerlockchange` from game.ts (a capturing listener on `window`), because
  game.ts takes losing the mouse for a pause and does not ask `holding()` there. The better fix is one line in
  game.ts's `pointerlockchange` handler: `if (book.isOpen || holding()) return;`.

## Not done yet

- Asking in words with a small model (episodes-one-and-two.md has the options). The search's sentence is already the
  template a model would only rephrase.
- The battery that charges in sunlight.
- The books are not yet *needed*: the paper Simple Furniture in the house still teaches everything, owned or not.
  When the opening moves to the cave, the paper book goes and the plans should be offered only from owned books.
- Drawn art for the reader (the Gemini prompt is in episodes-one-and-two.md); it is drawn in CSS for now.
