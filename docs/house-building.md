# Building for the house: books, steps and free placing

Agreed with the owner on 16 December 2026. The first slice is built: see [What is built](#what-is-built-16-december-2026). What the house can do today
(the wall, the door, the bench and ladder, the roof, a fire and a bed made of logs and branches) is
in `src/game/home/house.ts`; this page is where it goes next.

## What was decided

- **Everything is done by the hero.** There is no placing editor, no cursor and no grid.
- **The first season builds with logs and sticks only** (and spruce branches). Plain wood (planks)
  and other materials are for the second season. Because everything later stands on it, the log
  and stick building has to be really well made.
- **The game starts with a broken bed** that he mends. Above it is a shelf with the first book.
- **Books hold only whole things to build, never repairs.** Mending what was left (the wall, the
  door, the roof, the bed) stays a repair of the house, as today, apart from the books.
- **Books are real, old hardcover books**: the ones his daughter leaves at his grave (see
  [story-and-world.md](story-and-world.md)). They are the only screen for building. A book says
  what a thing needs, how much of it he has, and the steps to make it.
- **Building goes step by step, like a flat-pack instruction sheet**: lay the parts out, then put
  them together one step at a time, each step shown in the book.
- **Where furniture stands is free**: it goes where he is standing, facing the way he faces.
- Later he builds **a book chest and a wooden handcart**, so that his books, and things he has
  found, can go with him if he moves (to the village, or anywhere).
- The house itself should one day grow in any shape, a round house included, and he should be
  able to build in the village too. That is after the furniture: see [Later](#later).
- **Painting is set aside** for now. When it comes back, the proposal was to paint by area with
  a few folk patterns, in pigments found in the world.

## The loop

**Choose in the book → lay out the parts → put it together step by step → it is his.**

### The book

He takes a book down with E and opens it. The book fills the screen, held in his hands. Each thing
that can be made is a spread:

- on the left, a drawing of the finished thing and its parts, with how many he has: `logs 2 / 2`,
  `sticks 3 / 4`;
- on the right, the numbered steps, each with a small drawing.

**What he has** is what lies near the house (on the ground, in a pile) and what he carries. When
all of it is there, the page offers **Build this**. When it is not, he can still choose it: the
place is marked and waits, and the page then shows only what is still missing.

### Choosing where it goes

**Build this** closes the book and puts a faint outline of the finished thing on the ground in
front of him. It goes with him as he walks; turning him turns it. Near a wall it turns to lie flat
against it. It does not show where it cannot go: in a wall, in the doorway, or where it would leave
no way through to the bed, the fire or the door. One press marks the place: the outline stays, and
the parts are then brought to it.

### Step by step

1. **Laying out the parts.** He carries each part to the marked place and it is set down beside
   it, in order, as parts come out of a box.
2. **Putting it together.** The part for the step glows and the step after shows faintly. He picks
   it up and does the step with one press. The book's page turns on to the next step by itself;
   he can open the book to see where he is.
3. **Done.** The last step settles the thing. In the book, its drawing gets a small tick.

A thing half made stays as it is, for days if need be, and is saved.

### The joints

Every thing is made of a few ways of joining wood. Each one is made once, and made well (the
hero's moves from the pose lab, its sound, and the wood answering), and every new thing in a book
is then only a list of steps made of them.

| Joint | What he does | First used for | Season |
|---|---|---|---|
| **Lay** | Sets a log or a stick in its place | Everything | 1, exists today as "place" |
| **Drive** | Knocks a stick into a hole, a few blows | Stool legs, wall pegs | 1 |
| **Notch** | Cuts a hollow in a log with the axe for the next to sit in | Log walls, bed rails | 1 |
| **Lash** | Binds two pieces with cord | Table, ladder, chest | 1, needs cord |
| **Weave** | Weaves thin sticks between posts | Fences, a woven seat, baskets | 1 |
| Saw, nail | | Planks | 2 |

**Steps are data**, not code: each step names its part, its joint and where the part ends up on
the thing. A check can then walk every page of every book and say that each step can be done in
its order, and the stress stage can try each joint at the heights it is used at.

## Few moves for the hero

Every new way of moving the hero has to be made well, and even taking up and putting down a log
has been hard (December 2026). So building asks for **as few new moves as possible**: everything
rides on the ones there are, and each of those is made really good once.

| Move | Exists | Used for |
|---|---|---|
| **Carry in both arms** | Yes | Short logs, split halves, a bundle of sticks (tied, it is one thing), finished furniture |
| **Carry a long thing** | Yes, the ladder | Nothing yet: no piece is longer than a log (long logs for walls come later) |
| **Take up and put down / place** | Yes, being refined | Laying out the parts, and every "lay" step |
| **Strike** | Yes, the axe | Drive (pegs, legs), notch, cut, split |
| **Work at the bench** | Yes | Lash and weave: hands busy at a height, the same move at any place |
| **Pull a cart** | No | The cart, later: the one new move accepted as needed |

Lengths of wood are fixed breaks, as today, not cut where he swings. Long heavy logs that would
have to be dragged wait for rooms, and may come by cart instead. A new kind of thing should fit one
of these moves; if it cannot, that is a reason to change the thing, not to add a move.

## The first book: Simple Furniture

On the shelf over the broken bed when the game begins.

| Page | Parts | Steps |
|---|---|---|
| **A stool** | 1 short thick log, 3 sticks | Lay the seat upside down · drive in each leg · turn it over |
| **A wall shelf** | 2 sticks, 1 split log | Drive the two pegs into the wall · lay the board on them |
| **A low table** | 2 logs, 5 sticks | Lay the two logs as feet · lay the sticks across · drive the pegs |

The bed is not in the book: it is mended as a repair of the house, and comes first because sleeping
is what brings the next book. The book chest and the cart are in a second book, *Carts and Barrows*.

### Sticks

Sticks are a new material. Proposal: when an oak or a birch falls, its crown leaves a few sticks
on the ground, as a felled pine leaves spruce branches today (`woodcutting.ts`).

## The first piece to build

In this order, each part checked before the next:

1. **A version on the house's save**, with the old one read into the new. Moving from fixed steps
   to things made from books changes the save; without this, the owner's own house would be lost.
2. **Sticks**, from the crowns of fallen oaks and birches.
3. **The broken bed**, mended as a repair of the house (today's bed step, starting from a broken
   frame instead of nothing).
4. **The book on the shelf, and reading it**: E takes it down, the spread shows the stool's page
   with what he has.
5. **The stool**: Build this, the outline in front of him, marking the place, laying out the parts,
   the steps, and the new joint **Drive**.
6. **This page and AGENTS.md updated** with what was learned and any check that was added.

## What is built (16 December 2026)

The first slice, with **no new moves for the hero** (the owner asked for the things first and the
moves after):

- **Sticks** (`src/game/home/sticks.ts`): a felled oak or birch leaves three by its crown
  (`woodcutting.ts`, `breakTrunk`). Carried in both arms like a log for now; 1.2 kg.
- **The book on its shelf** over the bed (`shelfWithBook` in `src/game/home/builds.ts`). E reads it; it
  opens at once, with no move yet.
- **The book screen** (`src/game/home/book.ts`): a spread per plan, the parts with how many lie within
  45 m of the house, the numbered steps, arrows to turn pages, Enter to build, E or Esc to close.
- **Marking the place**: the outline goes in front of the hero, turning with him, and is hidden
  where it does not fit (`fits` in `builds.ts`). E marks; Esc lets it go.
- **Step by step**: the next part glows at the site and the rest show faintly; each part is
  carried and put in with today's place move. The status line says the step.
- **Plans as data** (`PLANS` in `builds.ts`): the stool and the low table. The book's drawings are
  made from the same data until drawn ones are there.
- **Saved** under `spire.builds.v1`, apart from the house's own save; `?fresh` forgets it too.
- Checked in the game on a separate server: the stool built from four sticks and a log, saved,
  and back after a reload.

**Learned:** the broken east wall also takes logs, and stood nearer than the stool, so the first log
went into the wall. A marked build now comes first within 1.8 m of its next part (`siteFor` in
`house.ts`).

**Not done yet:** the moves (reading, driving a leg in, a bundle of sticks); laying the parts out
beside the site before putting them together; snapping flat to a wall; lifting a finished thing
again; the wall shelf (it needs a split board). The broken bed is still today's bed step.

## The wood, and how it is worked

Agreed 16 December 2026. **Every piece comes from a log and only gets smaller**: nothing can be
longer than what it was cut from. In the forest the axe **chops**: a fallen trunk into logs. At the
**workbench** a log is **split along** into halves, a half into rails, and a rail is cut and split
into sticks. Everything is carried in both arms. Long logs for walls come later, with rooms.

| Piece | Size | Weight | Made | Used for |
|---|---|---|---|---|
| **Log** | 66 cm long, 22 cm thick | 16 kg | Chopped from a fallen tree (exists, unchanged) | Seats, upright legs, feet |
| **Half log** | 66 × 22 × 11 cm, flat face | 8 kg | Bench: a log split along | Seats, table tops, shelves, benches |
| **Rail** | 66 × 8 × 8 cm | 3 kg | Bench: a half log split along | Legs, rails, frames |
| **Short rail** | 33 × 8 × 8 cm | 1.5 kg | Bench: a rail cut across in half | Legs for seats, arms for shelves |
| **Stick** | 33 × 4 × 4 cm | 0.4 kg | Bench: a rail cut across and split | Stretchers, small parts |

Not built yet: today's stick is 90 × 5 cm and comes from crowns; there is no half log or rail, and
the bench does not split.

## Having the furniture designed and drawn

The owner has each piece designed and drawn in Nano Banana, from a reference sheet of the hero and
the wood at one scale. The drawing is the design; the piece in the game is then built from the
game's own logs, half logs, rails and sticks laid where the drawing puts them, each a part of its own, hidden
until the hero brings it. (Not by image-to-3D: that gives one solid shape with no parts to hide, and
parts that would not match what he carries.)

**The reference sheet** is `public/assets/reference/wood/sheet.png`, made by
`tools/blender/wood_sheet.py` from the game's own log (each piece split from it) and the hero's
front drawing (1.65 m). Run it again whenever a size changes:

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/blender/wood_sheet.py
```

Two pictures per piece, both made with the sheet attached:

- **The finished piece, in ink**, for the book's left page: `public/assets/books/<plan>.jpg`.
- **The parts pulled apart and numbered**, which the piece is built from, and from which the step
  pictures can be cut later: kept in `public/assets/reference/furniture/<plan>_parts.jpg`.

### Prompt 1: the finished piece

> The attached sheet shows a young man 1.65 m tall and the only pieces of wood he has, drawn to one
> scale with their sizes: a log 66 cm long and 22 cm thick; a half log (a log split along its
> length, 66 × 22 × 11 cm, flat on one side); a rail (a half log split again, 66 × 8 × 8 cm); a stick
> (a rail cut and split, 33 × 4 × 4 cm). No piece is longer than 66 cm. Design the piece of furniture
> described below, built only from these pieces at these sizes, as he could make it alone with an axe
> at a simple workbench: nothing else is shaped, and no piece is joined end to end to make it
> longer. Pieces are
> joined only by notches cut with the axe, legs or pegs driven into holes, short wooden pegs, and
> cord lashings. No planks, no boards, no nails, no metal, no glue, no carving, no turned legs.
> Every piece must be whole and countable. Keep the bark on.
>
> Draw it as an illustration from an old hand-bound book of country crafts, of the kind a village
> carpenter would keep: black-brown ink drawn with a dip pen on warm cream paper, fine confident
> outlines, cross-hatching for shadow and the grain of the wood, a very light sepia wash, no colour
> besides. The piece alone in the middle of the page, seen from above and to the front-left at
> about 30 degrees, whole and not cut off, with plenty of empty paper around it. Do not draw the
> man. No background, no ground except a faint shadow under the piece, no text, no labels, no
> border. Square image.
>
> The piece: [BRIEF]

### Prompt 2: the parts pulled apart

Attach the sheet and the finished drawing from prompt 1.

> The second attached picture is a piece of furniture built from the wood on the first attached
> sheet. Draw the same piece, in the same style, the same view and the same scale, pulled apart: each
> piece of wood moved a little away from where it goes, along the way it is put in, so that every
> piece can be seen whole and none hides another. Draw the pegs and cord lashings too, apart from
> the wood. Put a small number beside each piece, in the order it is put together, starting from
> the one that stands on the ground. No other text. Square image.

### The briefs

Heights are the rule for every piece from now on: **a seat 45–50 cm high, a table 75–80 cm**.

| Plan | [BRIEF] |
|---|---|
| `stool` | A stool for one, to sit by the fire. The seat 45–50 cm from the ground, steady on uneven ground. |
| `table` | A table to eat at, sitting on the stool. The top 75–80 cm from the ground, about 66 cm square, flat enough to set a bowl on. |
| `bench` | A bench to sit on along a wall, made long by its seat of half logs laid side by side or end to end on its own legs. The seat 45 cm from the ground. |
| `wall_shelf` | A shelf hung on a wall of horizontal logs, at the height of his chest, for a few books and jars. |

Send back the pictures with their plan's name; the plans in `builds.ts` are then made from the
parts pictures, and the drawings replace the book's own.

## The book as a thing (16 December 2026)

Every book is the same old hardcover, made in the game (`src/game/home/bookModel.ts`) and not by
image-to-3D, which would give one solid that cannot open and a title that cannot be read:

- **The leather** is the owner's drawing of a binding laid open, back cover, spine and front cover
  left to right, with no text: `public/assets/books/cover.jpg` (2000 × 1194; the spine is from 43.7%
  to 56.2% across, `SPINE_U`). It is wrapped round a book 17 × 23 × 4.5 cm.
- **The title** is written by the game in gold on the spine, in the panel between the second and
  third bands (`TITLE_PANEL`), and on the front cover in the book screen. So a new book is only a new
  title in `BOOKS`, with no new picture.
- **The front cover hangs on the spine** and can swing open (`open(k)`), for when the hero opens a
  book in his hands (a move for later).
- **On the shelf** over the bed the book stands upright, its spine out into the room, with room
  beside it for more.
- **The book screen** has a frame of the same leather, and opens shut: the front cover with its
  title, which swings back over the spine to show the pages. The left half shows only once the
  cover stands upright. A drawn picture that arrives while the book is open takes its place on the
  page, without the page being drawn again: drawing it again had thrown the opening cover away.

The prompt for the leather is kept here, should it ever be drawn again:

> A flat texture image of an old hardcover book's binding, laid open and seen straight on, for
> wrapping around a 3D book: from left to right the back cover, the spine, and the front cover, side
> by side with no gaps, filling the whole image edge to edge. The book is 17 cm wide, 23 cm tall and
> 4.5 cm thick, so the image is 38.5 by 23 in proportion (wide), with the spine the narrow 4.5 cm
> band in the middle. Worn dark brown leather over boards, old and well used: scuffed corners,
> softened edges, a few scratches and faded patches where hands held it, the leather a little darker
> along the spine. On the spine, four raised bands across it, with thin faded gold lines tooled along
> each band, and an empty space between the second and third bands where a title would go. On the
> front cover, a simple thin gold border a little in from the edges, faded and partly worn away. The
> back cover plain, with the same wear. No text, no letters, no title, no symbols, no pictures on the
> covers. No shadows, no background, no table, no perspective: just the flat leather, lit evenly.

**Not yet:** the shelf under the book is a plain board, which is a plank and breaks the season's
rule; the wall shelf from the drawings should take its place. The steps on the stool's right-hand
page are still the old crossed-stick stool's, until the pieces are rebuilt from the drawings.

## The first four pieces, from the drawings (16 December 2026)

Drawn by the owner in Nano Banana from the wood sheet and the prompt above. The finished drawings
are in `public/assets/books/` (1024 px, JPG) and the book shows them; full size, with the parts
pictures, in `public/assets/reference/furniture/`. All four keep the rules: split wood with its bark,
joined by pegs, notches and cord lashings, no planks or metal, and made by the same hands.

What each is made of, read from its parts picture. Pegs and cords are not carried: they go in as
part of the step they belong to.

| Piece | Carried parts | Pegs, cords | Read from the drawing |
|---|---|---|---|
| **Stool** | 1 half log (seat), 3 short rails (legs), 3 sticks (stretchers) | 3 pegs, 3 cords | Three splayed legs under a half log, a triangle of stretchers lashed half way down |
| **Table** | 3 half logs (top), 2 rails (bearers under the top), 4 rails (legs), 4 rails (stretchers) | 8 pegs, 4 cords | Four legs, two bearers across them, three half logs side by side for a top 66 cm square |
| **Bench** | 2 half logs (seat, end to end), 3 rails (feet on the ground), 6 short rails (legs), 3 sticks (across each pair of legs), 2 rails (along, one per bay) | 3 pegs, 2+ cords | Three A-shaped pairs of legs, each on a foot, under two half logs |
| **Wall shelf** | 1 half log (shelf), 2 short rails (arms into the wall), 2 short rails (braces) | 4 pegs, 2 cords | Two arms set in notches in the wall logs, a brace under each, the half log pegged on top |

**A size the drawings need:** legs for a seat 45–50 cm high are about 33 cm long and as thick as a
rail. So a **short rail** (a rail cut across in half: 33 × 8 × 8 cm, 1.5 kg) joins the wood table.
It keeps the rule: it is smaller than what it is cut from.

**Where a drawing breaks a rule:**

- **The bench** has one stretcher along its whole length, about 1.3 m: longer than any piece can be.
  In the game it is two rails, one between each pair of legs (the pairs stand 66 cm apart, so a rail
  fits exactly). The drawing can be redrawn to match (see the prompt below), or kept, since it is
  hard to see.
- **The table's** stretchers are longer than a stick and shorter than a rail. In the game they are
  rails whose ends stand out past the legs, lashed, as the bench's do.
- **The table's** parts picture uses 6 twice, and **the bench's** leaves out 16. The order the game
  uses is its own, from the ground up.

To have the bench redrawn, attach the sheet and both bench pictures:

> These two pictures are a bench built from the wood on the attached sheet. One piece breaks a rule:
> the long stretcher along the bench is about 1.3 m, and no piece may be longer than 66 cm. Draw both
> pictures again, the same in every other way, with that stretcher made of two rails, one between
> each pair of legs, each lashed at both ends. Two separate images: the FINISHED bench, then the
> PARTS picture, numbered from the ground up with no number missing or repeated.

## The book and the four pieces, made to the drawings (16 December 2026)

- **The plans are now the owner's four pieces** (`PLANS` in `builds.ts`): the stool, the table, the
  bench and the wall shelf, their parts laid out from the parts drawings, in the drawings' order.
  Each takes half logs, rails, short rails and sticks (`WOOD` gives their sizes), drawn plainly for
  now: bark outside, new wood where split. Nothing makes those pieces yet, so in play the book
  shows "0 of 3" and the place can be marked, but not filled. The wall shelf cannot be placed:
  placing on a wall is not made.
- The first two plans stay as `cross_stool` and `low_table`, out of the book, so that what was
  built with them still loads (saves of version 1 call the crossed stool `stool`).
- **The book looks printed long ago**: yellowed paper, foxed and darker toward the gutter, an old
  serif in small capitals, ink a little soaked in, page numbers in roman, "Of wood" with dotted
  leaders, and no buttons: the leaves turn at the corners (☙ ❧) and what to make is written in red
  under the steps. The drawings are printed onto the paper (multiplied, a little sepia, their edges
  faded out).
- **The right-hand page is the parts drawing** (`public/assets/books/<plan>_parts.jpg`) with the
  steps beneath it, numbered as the drawing is (`howTo`). A plan without a parts drawing still gets
  small drawings made from its parts.
- Checked in the game on a separate server: all four spreads; the stool (7 parts), the table (13)
  and the bench (16) built in the yard through the game's own steps, and back after a reload.

### The book as one pen on old paper (17 December 2026)

Asked by the owner: the same pen and ink for everything, an old type, drops of ink, and the leaves
of a thick, much-used book. All in `src/game/home/book.ts`:

- **One ink.** Every drawing, the owner's and the ones made from a plan, goes through the filter
  `book-ink`: made grey, then mapped so that its darks are the page's ink (`INK`, #33210f), its
  washes the same ink thinned, and its paper white, which multiplied onto the page leaves the page's
  own paper. The text, the ornaments, the wood wanting and "Mark a place for it" are all that ink:
  the red is gone.
- **Old type**: Hoefler Text for the text (small capitals, old-style figures) and Big Caslon for the
  title, both on every Mac; Baskerville and Palatino after them elsewhere. A bundled font (IM Fell
  English, free) would make it the same on any computer.
- **Drops of ink**: two or three blots on each leaf (`blots`), ragged as ink that has bled into the
  paper, with spatter, only in the margins (its head, its outer edge, by the gutter), never at its
  foot where the words are. Each leaf has its own, the same every time it is opened (`seeded`).
- **Paper**: a grain of fibre and mottle over every leaf (`GRAIN`), browner toward its edges and
  the gutter, and a thumb's grime at the outer foot where the leaves are turned.
- **A thick, used book**: the edges of fourteen leaves stacked under each page out to the boards
  (`LEAF_EDGES`), the outer corners worn round, bits torn from the outer edges (`wornLeaf`), and
  some leaves dog-eared at the top or foot of their outer corner (`dogEar`).

## The book in 3D: LeafThrough, and the book lab (17 December 2026)

Asked by the owner: a real book, with real leaves to count, the leaves below to be seen, corners
really worn, and a page that can be taken by its corner and turned.

**What was looked at** (17 December 2026): [LeafThrough](https://github.com/dmtrbrl/leafthrough)
(MIT, plain three.js, shader-bent sheets that fold toward the hand, drag/click/keys, shadows,
`paper.cutout`), postext-folio (best thickness model, but tied to its own documents), book.js and
turngl (too young, no thickness or corner drag), StPageFlip (2D only). None uses bones. LeafThrough
was tried first; it is in `package.json` (`leafthrough` 0.1.8).

**How it is put together:**

- `src/game/home/bookPages.ts` draws every page onto a canvas (1100 × 1488, a 17 × 23 cm page): the
  paper, the one ink (the drawings are inked pixel by pixel with the same table as the flat book),
  the old type, blots, and each leaf's worn outline cut into its edge as transparency. With
  `paper.cutout` LeafThrough makes that into paper that is not there. A sheet is a right page and
  the left page behind it; the left page is cut to the mirror of the right page's outline.
- The pages, in LeafThrough's order: the front cover (the owner's leather, its title in gold), the
  inside of the board, a title page, two pages per plan, blank leaves still to be written, the inside
  of the back board and the back cover. The count is made even, so the back cover is a left page.
- `src/game/labs/bookLab.ts` is the lab, `?book`: the book on a table in a window's light, LeafThrough
  set for old paper (no grain or sheen of its own, matte ink, 0.25 mm sheets so the block shows).

**Checked** (`npm run play -- "?book" run=scripts/runs/book-turn.js size=1280x800`): the stool
spread from four views, and a page dragged from its foot corner over to the left, filmed every six
frames. The page lifts from the corner, curls toward the hand, shadows the spread below, shows its
back and lands; the block of leaves shows as a stack from low down, and the worn corners and torn
edges are real.

**Learned:** cutting a canvas with `destination-in` keeps it as much as the fill is opaque; the fill
left over from painting was the paper's faint grain, and every paper page came out 1–10% opaque.
Set a solid fill first. And a script that moves the camera has to update its matrices before
projecting with it, or it measures with the last view's camera.

**Learned, from the owner trying it:** pages let go mid-turn stayed in the air. LeafThrough starts
each turn at `performance.now()` and moves it on by the time given to `tick(now)`, so the two must
be one clock. The lab gave `tick` a clock of its own starting at 0, seconds behind the browser's, so
a released page waited for a time that never came. The scripted film had not shown it, because it
stepped time by hand far enough to catch up. Now the lab's clock *is* `performance.now()` (the lab
replaces it, so slowing and pausing still work); in the game, `tick` gets the browser's own time.
Checked in real time: let go halfway, a page finishes its turn; let go early, it falls back.

**A page pulled back** (asked by the owner): a page dragged over and then pulled back ran its turn
backwards, its curl still leading the way it was first taken. LeafThrough's open book bends a page by
its *direction* (+1 turning on, -1 back): a flight sets it, which is why ← or → on a page in the air
brought its curl round, but a drag kept the direction it started with. `src/game/home/bookFlex.ts` wraps
LeafThrough's spread engine (private; written against 0.1.8) so that a held page's direction follows
the hand (once it moves at more than 0.2 of a turn per second one way), and a page let go falls with
the direction it really goes in. Filmed with `scripts/runs/book-pullback.js` (`?book&flex=0` without,
to compare): on the way back the curl now leads toward the hand.

Found on the way: LeafThrough decides a release was a click if the pointer is let go within a few
pixels of where it was pressed, and a click turns the page, so a page dragged over and brought back
to its place turned anyway. The same file makes a page that was turned more than 0.03 at any time
while held count as dragged. Checked in real time: over and back stays; let go halfway turns; let go
early falls back; a plain click still turns.

**Thicker leaves** (asked by the owner): a leaf in LeafThrough has no thickness of its own; what
makes the block stand is the gap between leaves (`paper.sheetGap`). It is now 0.5 mm a leaf (it was
0.25), and `?book&paper=<mm>` tries another; `scripts/runs/book-thick.js` films the block from low
down, close on the corner, and with a page held half way, at the thickness given. Up to 0.8 mm the
leaves hold together at the spine. Past about 0.5 mm the gap between leaves starts to show as lines
apart rather than one block: an edge of its own for each leaf would be needed for thicker still.

**Hard covers and a spine** (asked by the owner): `src/game/home/bookBoards.ts` puts two boards (2.7 mm,
a little larger than the leaves, leather outside and endpaper inside) and a spine on the LeafThrough
book. The cover leaves are hidden and a board drawn in each one's place: turned by its leaf's angle
(`uFlipRotation`), standing where its leaf would on the block (`uStackGap`), and stiff, its curl taken
away. The spine is a band of the owner's leather with the title in gold, from one board's spine edge
to the other's, bowed out away from the leaves, so shut it is as thick as the block. Filmed with
`scripts/runs/book-boards.js`: shut from three views and close on the spine, the cover opened by its
corner, and the book open from low down. `?book&boards=0` without, to compare.

Learned: LeafThrough bows resting leaves up off the spine by as much as 0.048 of a page (about 8 mm),
more than the whole block is thick, so shut under a flat board they rose through it and the title
page showed where the cover should be. A shut board now presses them flat: their bow and wrinkles
(`uStackLift`) are taken away while a board is shut on them and come back as it opens. The spine's
title came out mirrored and then upside down: across the band its picture runs from the front board
to the back, and along it from the foot up.

**The spine open, and leather with substance** (asked by the owner): lying open, the spine had
vanished, both boards hinging on the gutter's line, and the leather read as paper-thin. Now the
boards' spine edges stand apart by the spine's width as the book opens (`open`, from the two boards'
angles), so the spine lies between them under the gutter; it is solid leather 1 mm thick
(`SPINE_LEATHER`), rounded when shut and pulled nearly flat lying open; the boards are 3.4 mm; and
inside each board the leather is folded over its edges round the endpaper (`TURN_IN`). The lab's
table is lower (-0.04) for the spine to round out beneath an open book (`FLOOR`). Filmed from the
foot of the book with `scripts/runs/book-spine.js`: shut, opening, open, and the inside of the board.

**A page let go goes to the side it is over** (asked by the owner): past the middle of the book it
finishes its turn, short of it it falls back, unless flicked (the hand moving at more than 1.6 turns
a second, `FLICK` in `bookFlex.ts`, a guess not yet felt by the owner). LeafThrough itself turned a
page if the hand had travelled a fifth of a turn since taking it, whatever the page had done since,
and always put it back when the browser cancelled the press (`pointercancel`, `lostpointercapture`),
so a page already past the middle could go back. Checked in real time: let go at 61% turns; at 49%
after being pulled back falls back; cancelled at 60% turns; let go at 24% falls back.

(The first try, a bow added to `uTailBend` in `shapeTurn`, did nothing: that is LeafThrough's
single-page engine. The open book uses `SpreadEngine`, which shapes pages from `direction` and
`curve`.)

**Not yet:** the boards. The book is leaves only; the covers are leaves with the leather printed on
them, as thin as paper, and nothing lies under the stacks. It is not yet in the game, where it would
replace the flat book screen, with "Mark a place for it" taken by a ray onto the page.

## Books 2 and 3: House & Hearth, Yard & Shelter (19 December 2026)

Eight more buildable pieces added to `PLANS` in `src/game/home/builds.ts`, all built strictly from Season 1 wood (`log`, `half_log`, `rail`, `short_rail`, `stick`, max length 66 cm, pegs and cord lashings), organized into two new hardcover books standing beside *Simple Furniture* on the house's shelf (`shelfWithBook`):

- **Book 2 — *House & Hearth*** (`house_and_hearth`, inspect in `?book=house_and_hearth`):
  - `book_chest` (*A Book Chest*): 16 parts — 2 short-rail runners, 2 half-log floor, 8 cribbed wall rails/short rails, 2 stick battens, 2 half-log lift-off lid. Hand-drawn ink illustration in `public/assets/books/book_chest.jpg`.
  - `tool_rack` (*A Tool Rack*): 14 parts — 2 short-rail feet, 1 half-log tray, 2 upright rails, 4 angled short-rail braces, 2 crossbar rails, 3 stick dividers. Hand-drawn ink illustration in `public/assets/books/tool_rack.jpg`.
  - `firewood_rack` (*A Firewood Rack*): 12 parts — 2 short-rail feet, 2 cradle rails, 4 corner upright rails, 4 lashed end sticks.
  - `coat_stand` (*A Coat Stand*): 12 parts — 2 notched cross-foot rails, 4 angled short-rail foot braces, 2 overlapping lashed upright rails, 4 angled stick hooks.
- **Book 3 — *Yard & Shelter*** (`yard_and_shelter`, inspect in `?book=yard_and_shelter`):
  - `log_fence` (*A Log Fence*): 12 parts — modular two-bay fence section (3 short-rail feet, 3 upright rail posts, 4 horizontal rails, 2 diagonal stick braces) to enclose a yard or garden.
  - `lean_to` (*A Porch Lean-To*): 15 parts — modular pitched shelter bay (2 ground sills, 8 overlapping lashed upright rails higher at the back, 2 purlins, 3 sloped half-log roof slabs) that can be placed side by side to extend cover outside the house.
  - `wood_shed` (*A Wood Shed*): 15 parts — covered outdoor timber rack (2 ground runners, 2 raised floor rails, 4 upright posts, 2 back short-rail risers, 2 roof beams, 3 sloped half-log roof slabs).
  - `planter_box` (*A Garden Planter*): 12 parts — raised square bed of 8 cribbed logs pinned by 4 internal short-rail corner stakes.

`src/game/home/bookPages.ts` now also renders a procedural sepia-ink isometric sketch (and exploded numbered parts diagram) from `plan.parts` whenever `public/assets/books/<plan>.jpg` or `<plan>_parts.jpg` has not been drawn yet; dropping a Nano Banana JPG at those paths automatically replaces the sketch.

## A second way: built small, then grown (24 December 2026)

The hero's gift is size ([size-gift.md](size-gift.md)). With the parts of a plan gathered in one place, a small
model of the thing turns over them; one key (C) and they go small and fly together into a toy on the workbench,
a table or the ground. He carries the toy and grows it where it should stand, once his REACH covers furniture.
It needs no move of his. Grown, it is the same thing this page's way makes: the same pieces by `makePart`, the
same box, counted by `made` and sat on (`Builds.guests`). The way described above is unchanged. How it works,
its check and what is missing: [size-gift.md](size-gift.md#built-small-then-grown).

**The house can be somewhere else** (24 December 2026). At the end of the gift's journey he folds the whole house
up and sets it down where he likes. `HOUSE` in `level.ts` is where it was first built; `HOUSE_AT` is where it stands
now, and `away` while it is folded. Anything new that goes with the house must read `HOUSE_AT`, and anything new
made on its ground should be lifted with it (`builds.lift`). What follows and what does not:
[size-gift.md](size-gift.md#every-place-that-assumed-the-house-is-at-house).

## Later

- **Rooms of any shape.** He drives stakes and runs a rope between them to mark a wall's line, or
  ties a rope to one stake and walks round it to mark a circle; the wall's logs then fill along the
  rope. A roof is made for each room from its shape (a ridge over a room with four sides, a cone
  over a round one, a lean-to against a wall). The shack becomes simply the first room. Hard parts:
  roofs over free shapes, log corners at any angle, and the ground under a room. It needs a check
  that lays out hundreds of random rooms and reports gaps, leaks and walls that cannot be reached.
- **Building in the village**: the same rooms, on a plot he is given, from materials found nearby.
- **The book chest and the handcart**: wheels cut as discs from a thick log; the chest rides on the
  cart and is the library at home. The cart is the first thing pulled over the ground, and needs
  its own movement check.
- **Painting.**

## Open

- **What wood is, and how it is carried.** Today a tree ends as short logs of 0.66 m, carried in the
  arms; furniture needs longer pieces, thin ones and split ones. Being worked out.

- Does the world stop while he reads?
- How far from the house do things count as his stock?
- Can a thing he has set down be lifted and moved again? Proposed: yes, furniture can; walls cannot.
