# Episodes one and two: the cave, the reader, the falls

A plan, written 19 December 2026 from the owner's brief. Nothing here is built yet. Where it disagrees with
[story-and-world.md](story-and-world.md), this page is the newer decision.

## What the owner asked for

- **The cliff and the valley view go.** The 120 m cliff, the big tree, the falls over the edge, the valley and the
  village far below (`cliff.ts`, `vista.ts`, the edge in `hill.ts`). The book code (LeafThrough, the book lab) stays:
  it may be useful later.
- **He wakes at the bottom of a cave**, dirty, in the clothes he died in: a hoodie, jeans or joggers, trainers.
- **The only thing he has is an e-reader.** Through it he learns things. Books are bought with what he earns.
- **He earns by living:** building the house, defeating monsters. He gains **levels**. (This replaces "there are no
  levels" in story-and-world.md.)
- **He climbs out, finds the house**, and starts building.
- **A small waterfall** near the cave and near the house, in place of today's small pool alone.
- **Combat with the boar**, with anime impact words: big drawn lettering on the screen when something is hit.

## The two episodes, beat by beat

| # | Beat | What the player learns | Built from |
|---|---|---|---|
| 1 | Black. A car horn, a child's yellow raincoat. Black again. | Nothing yet: tone | A short drawn card, no 3D |
| 2 | He wakes on his back on cold stone, a shaft of daylight far above. Dripping water. | Look, stand up | The cave floor, a light shaft |
| 3 | The reader is in his hoodie pocket, still on. One book on it, his daughter's (proposed). | Open the reader (one key) | The reader screen |
| 4 | He follows the draught and the sound of water through two or three chambers. | Walk, crouch through a low gap, climb a step of rock | Cave chambers, rocks |
| 5 | He comes out behind the waterfall. Daylight, the pool, the woods. | The world opens | Cave mouth, small falls, pool |
| 6 | Hungry. Fruit bush, drinks at the pool. The reader suggests a first free book. | Eat, drink, the reader's search | Existing food and water |
| 7 | Smoke-blackened chimney through the trees: the old house. | Find home | Existing house |
| 8 | First night. First thing built (the stool, from the free book). First level. | Building gives experience | Existing builds |
| 9 | Episode two: the boar at the fruit bushes. It charges. | Block, roll, strike, impact words | Boar, combat |
| 10 | The boar down: meat, hide, a big level. The first book bought. | The loop: do, earn, buy, learn | Shop in the reader |

## The cave

**Layout.** Three small spaces, about 60 m of walking in all, so it is a five-minute opening and not a dungeon:
the waking chamber (about 8 m across, light from a crack above), a low passage he crouches through, and a wet chamber
that opens behind the falls. The falls hide the mouth, so from outside the cave is a secret until he walks out.

**How it is made.** Not one big generated mesh: the shell is built in code (or Blender) as a few displaced tubes and
domes, and the rocks are separate pieces set along it. That keeps the walking floor under our control (`landHeight`)
and lets the inside be reused for later caves.

**Light.** The cave is where the game's toon shading has to work hardest: one shaft of sun, wet highlights, and the
warm glow of the reader's screen on his face. Fog inside the cave, not outside.

## Really nice rocks: which way

Three ways were weighed. The recommendation is the first, with the second for one or two hero rocks.

| Way | What it gives | Against it |
|---|---|---|
| **1. Scanned rock shapes (CC0) under our own painted shading** (recommended) | Poly Haven and ambientCG give real scanned boulders and cliff pieces free (CC0, no credit needed). We keep the shape and throw away the photo colour: the surface comes from a hand-painted tiling rock texture laid on by world position (triplanar), the game's toon ramp and its ink line. Real shapes, our look. | Scans are heavy: each must be decimated to the budget (`npm run check:assets`) |
| 2. Gemini drawing of a boulder, then the 3D generator | Shapes drawn in our style. The prompt is below. | `tools/image_to_3d.sh` gives shape only, and generated rocks tend to come out as smooth lumps. Good for one memorable rock, slow for twenty |
| 3. Procedural rocks in code | Infinite variety, no files | Looks procedural unless a lot of work goes in |

The painted texture is what makes them "really nice" in this game, more than the shape: the cliff's prompt
([creature-art.md](creature-art.md#the-cliff-rock)) gives a tiling rock already, and two more are below (cave wall, wet
stone). The cliff's rock shader in `cliff.ts` (beds, blotches, cracks per pixel) is worth keeping as the base of the
rock material when the cliff goes.

**Before saying the rocks are done**, there should be a rock lab like the creature lab: `?rock=<name>` alone in the
game's light, turning, with the triplanar seams and the triangle count shown (see the improvements at the end).

## The waterfall

Small: about 4 to 6 m high, over a lip of the same rock as the cave, into a pool. It replaces the cliff falls, and the
stream it makes is today's stream. The pool, the mirror and the rain already work (docs/water.md); what is new is
the falling sheet, the mist where it lands, and the sound, which `audio.cliff()` already makes at a distance and can be
reused at a smaller scale.

Placement: today's pool is at (-168, 2), west of the house. The cave's rock outcrop goes at the north end of the
stream, with the falls dropping into a new upper pool, the stream running down to today's pool. The hero walks out from
behind the falls and sees the house's chimney within about 80 m.

## The reader (in place of the paper books)

**Name.** Not "Kindle" in the game (a trademark): an unbranded e-reader, his own from home. He calls it "the reader".

**What it does.**

1. **Library**: the books he owns. Reading one is the existing step-by-step building (house-building.md), shown on an
   e-ink screen instead of paper. Far easier to draw well than the 3D book.
2. **Store**: books to buy. Each costs points; some need a level. A book unlocks a family of things to make (Simple
   Furniture: stool, low table, shelf...).
3. **Search, or ask**: the player types "I want to build a table" and is told which book has it, whether he owns it,
   and what it costs. See below for how.
4. **Battery** (proposed): it charges in sunlight, so reading at night costs something and a solar cover can be a
   bought upgrade. A gentle limit, and a reason to go outside.

**The yellow raincoat thread stays**: the one book already on it when he wakes is a children's book with a small yellow
figure in it. Proposed: the store's new books are "sent" by someone (the daughter at the grave) and that is never said
outright.

### Asking the reader in words: can a free AI do it?

Yes, and it can run in the player's browser with no server and no cost, but it should not be trusted to make things up.

| Option | Size and cost | Verdict |
|---|---|---|
| **A small text-matching model** (Transformers.js with a sentence-embedding model, about 25 MB) | Free, offline, fast on a phone | **Recommended first.** It turns "I want to build a table" into the nearest entries in our own book catalogue. No made-up answers, because it can only point at what exists |
| A small chat model in the browser (WebLLM: models of 0.5 to 1.5 billion parameters, roughly 0.4 to 1 GB to download, needs WebGPU) | Free, offline after the download | Possible on desktop as an option, for the reader's voice. Too heavy for the phone build and the load time (docs/loading.md) |
| The browser's built-in model (Chrome's Gemini Nano prompt API) | Free, nothing to download | Only some Chrome versions and machines: can be used when present, never relied on |
| A hosted API (Gemini, Claude) | Needs a key, a server and money per question | Not for the shipped game |

The design that works with any of them: **the answer is always chosen from the catalogue** (a JSON list of books, what
each teaches, its price and level), and the model only picks and phrases. With the embedding model alone, the reply is
a template ("*Simple Furniture* has a low table. 40 points. You have 25."). A chat model, where there is one, only
rewrites that sentence in a warmer voice. So the game works the same with no AI at all.

## Levels and points

- **Experience** from doing: finishing a build, a first time doing anything, defeating a creature, eating a new food.
  Repeating the same thing gives less each time (the "nothing repeated over and over" rule in story-and-world.md).
- **Levels** come from experience and mark the story's pace; they gate a few books.
- **Points to spend** in the store come with each level and with rare finds. One currency, not two.
- He does **not** get stronger from levels: strength still comes from doing (story-and-world.md), so the boar fight is
  won by skill, and nobody becomes overpowered.

## Combat with the boar, and the impact words

The boar charges for real since 19 December 2026, and the slimes fight back ([animal-combat.md](animal-combat.md)). The fight needs, in order: the boar's charge and its tell; the hero's block,
roll and strike (in the game, their clips being fixed in another session); hits that land with weight (a few frames'
stop, a shake, a puff); and the words.

**The words: a font, not Gemini.** Drawn on the screen near what was hit, in 2D over the 3D, so they stay sharp:

- Free fonts under the SIL Open Font Licence that read as manga sound effects: **Bangers** (Latin, heavy comic),
  **Dela Gothic One** and **Rampart One** (Japanese and Latin, the second with a built-in outline), **Reggae One**.
  Bundled with the game, not loaded from Google.
- What makes them look drawn, in code: a thick dark outline and a coloured second outline, a slant and a slight
  rotation, letters at a little different sizes, a pop in (big, then settle in a tenth of a second) and a fall away,
  a shake on heavy hits, the colour by the kind of hit (white for a strike, orange for a crit, blue for a block).
- Words chosen by what happened, not random: *THUD* for the boar's charge into the shield, *WHAM* for a full strike,
  *CRACK* for a stick breaking, *BLOCK!*, and katakana (*ドン*, *バキッ*) as an option in settings.
- Gemini is useful for one thing here: a sheet of hand-lettered words to set the style, which the font and the
  outline are then tuned to match. The prompt is below.

The stomach growl in drawn lettering (story-and-world.md) is the same system: build it once.

## The cliff, removed (19 December 2026)

Done: `cliff.ts`, `vista.ts`, `hill.ts` and `treeCards.ts` are deleted, with the hero's braking and looking down at
the edge, the village bell and the note on first seeing the valley (`game.ts`), the edge in walking, the ground and the
trees (`world/level.ts`), the turned fall of a tree near the edge (`home/woodcutting.ts`), and the edge in the forest,
the building places and the animals' map (`world/forest.ts`, `home/builds.ts`, `creatures/needs.ts`). The three run
scripts made for the edge are gone (`edge-approach`, `fell-at-edge`, `cliff-edge`).

- **The stream** runs south again past z = 60 and out of the woods, as before the cliff (`world/land.ts`).
- **The woods** grow back where the meadow and the edge were.
- **The horizon** keeps only the mountains, in `world/horizon.ts`, with `hazed` (the far air) for anything far.
- **Kept for later:** the falls and wind sounds (`audio.cliff`, `soundLab`'s *falls* and *wind*) for the small
  waterfall; the village bell (`audio.villageBell`). The cliff's rock shader (beds, blotches, cracks per pixel) is in
  git before this date, for the rock material.

## Order of work

1. ~~Remove the cliff and the valley; keep a horizon.~~ Done 19 December 2026.
2. ~~The rock material and the first boulders, and a rock lab.~~ Done 19 December 2026, made in code and not scanned (the owner's choice): [rocks.md](rocks.md). The painted skins from Gemini are still to come.
3. ~~The outcrop, the small falls and the upper pool.~~ Done 19 December 2026: [outcrop.md](outcrop.md). The falls are a curtain over the cave's mouth and the pool runs to the rock, so he wades out.
4. ~~The cave inside~~, built 19 December 2026 (`?cave`; [outcrop.md](outcrop.md#the-cave-inside-step-4-19-december-2026)). The waking scene itself is next: lying, getting up, the first lines, the reader.
5. The hoodie outfit on hero_base, clean and dirty (outfits are painted on the body).
6. The reader: library, store, search with the embedding model. Levels and points. **Built 19 December 2026 without the model** (plain-word search): [reader.md](reader.md).
7. Episode two: boar combat and the impact words.

Steps 2 and 6 do not depend on each other and could go in parallel sessions.

## Organising the code so several agents can work at once

Moving files is not what stops agents working in parallel: **`game.ts` is** (over 3,000 lines). Two sessions adding two
features both edit it, and one of them loses. So the plan has two parts, and the second matters more.

**1. Folders by area: done 19 December 2026.** Every import and every path written in `docs/`, `scripts/` and
`AGENTS.md` was moved with them. The map is in AGENTS.md under *Where the code is*.

**2. Each feature plugs itself in: done 19 December 2026.** `src/game/features.ts` (the interface) and
`src/game/featureList.ts` (the list); the horizon and small life are the first two, and the camera moved to
`hero/followCamera.ts`. Every new part of this plan (cave, falls, rocks, reader, impact words) should be a
feature: [adding-a-feature.md](adding-a-feature.md). The hero's own code is still in `game.ts`.

**When.** Not while other sessions have uncommitted work: 35 files are modified in this checkout now, and moving them
would break every session working on them. The order: commit or stash what each session has; one session does the
move alone, in one commit, with `npm run build` and `?verify` before and after; then parallel work starts in worktrees
(one per session), each mostly inside its own folder. Removing the cliff is best done in the same quiet window, since it
touches the same files.

## Prompts for Gemini

As in [creature-art.md](creature-art.md#how-to-use-them): a new chat for each, square 2K, attach only the picture
named, paste the whole block. None has been tried yet.

| Prompt | Attach | Becomes | Save as |
|---|---|---|---|
| [Cave wall stone](#cave-wall-stone) | `public/assets/reference/hero_base/front.png` (for style only) | Tiling texture | `public/assets/reference/land/cave_rock.png` |
| [Wet stone](#wet-stone-by-the-falls) | the same | Tiling texture | `public/assets/reference/land/wet_rock.png` |
| [Boulder sheet](#a-boulder-four-sides) | the same | Shape, by the 3D generator | `public/assets/reference/land/boulder_a_4view.png` |
| [The cave mouth](#the-cave-mouth-and-the-falls-a-look-picture) | the same | A picture to agree the look. Not built from | `public/assets/reference/land/cave_mouth_look.png` |
| [Hoodie outfit](#the-hoodie-outfit) | `public/assets/reference/hero_base/sheet_2048.png` | The outfit painted on hero_base | `public/assets/reference/hero_base/hoodie/` |
| [The reader](#the-reader) | none | The screen's frame and the 3D prop | `public/assets/reference/props/reader.png` |
| [Impact words](#impact-words-a-style-sheet) | none | A style to match with the font | `public/assets/reference/ui/impact_words.png` |

### Cave wall stone

```text
Paint a flat, repeating ROCK TEXTURE for a game. It will cover the walls, ceiling and floor of a small natural cave by being repeated side by side and one above the other. It is NOT a picture of a cave: the rock fills the whole image, from edge to edge.

The attached picture is ONLY a style reference. Copy its style: hand-painted anime look, dark ink lines, soft painted shading, natural colours. Do NOT draw the person.

THE ROCK
Old limestone inside a cave, seen exactly straight on, showing an area about 4 metres wide and 4 metres high.

IT MUST HAVE
- Rounded, water-worn shapes: smooth bulges and shallow hollows, as rock that water has run over for a very long time.
- Cool blue-grey stone with a few warmer ochre streaks running down, where water has stained it.
- Dark ink lines only along the deepest folds and a few cracks.
- The same amount of detail, the same brightness and the same colours everywhere in the image.

IT MUST NOT HAVE
- Sky, light from an opening, a cave entrance, ground, grass, water, crystals, gems, mushrooms, bones, torches, carvings, animals or people.
- Stalactites or anything that sticks out: this is a flat surface.
- One special stone, crack or stain that stands out. It would be noticed each time the image repeats.
- Strong light from one side, deep black shadows, or darker corners and edges.
- Noise, grain or photographic detail.

LAYOUT
One square image, 2048 x 2048, completely filled with rock, with no border or margin.
It must tile seamlessly: the left edge continues exactly into the right edge, and the top edge continues exactly into the bottom edge.
Completely flat view: no perspective and no tilt.
No text, no labels, no watermark.

Return one finished image.
```

### Wet stone by the falls

```text
Paint a flat, repeating ROCK TEXTURE for a game. It will cover the rocks around a small waterfall and its pool by being repeated side by side and one above the other. It is NOT a picture of a waterfall: the rock fills the whole image, from edge to edge.

The attached picture is ONLY a style reference. Copy its style: hand-painted anime look, dark ink lines, soft painted shading, natural colours. Do NOT draw the person.

THE ROCK
Dark grey stone that is always damp from spray, seen exactly straight on, showing an area about 3 metres wide and 3 metres high.

IT MUST HAVE
- Large, simple, rounded slabs with a few clean cracks between them.
- Dark slate grey, darker where it is wet, with soft painted highlights where light catches the wet surface.
- Rich green moss in the cracks and on the tops of the slabs, spread evenly over the whole image.
- Dark ink lines only in the main cracks and along the main edges.

IT MUST NOT HAVE
- Water, foam, a waterfall, sky, ground, plants other than moss, flowers, animals or people.
- One special stone or patch of moss that stands out.
- Strong light from one side, deep black shadows, or darker corners and edges.
- Noise, grain or photographic detail.

LAYOUT
One square image, 2048 x 2048, completely filled with rock, with no border or margin.
It must tile seamlessly: the left edge continues exactly into the right edge, and the top edge continues exactly into the bottom edge.
Completely flat view: no perspective and no tilt.
No text, no labels, no watermark.

Return one finished image.
```

### A boulder, four sides

```text
Draw ONE single boulder for a game, from four sides, as a model sheet. A 3D model will be made from these four drawings, so the four views must match each other exactly.

The attached picture is ONLY a style reference. Copy its style: hand-painted anime look, dark ink outlines, soft painted shading. Do NOT draw the person.

THE BOULDER
A large, old boulder resting on the forest floor near a cave, about as tall as a person's chest and about twice as wide as it is tall. A strong, simple shape that is good to look at: a broad rounded top, one flat face that was split off long ago, and a few large chunky facets. Grey-brown stone with green moss only on the top.

IT MUST HAVE
- Big, clear planes and edges: it reads as stone, not as a smooth lump.
- A flat underside where it sits on the ground.
- The same boulder, at the same size, in all four views.

IT MUST NOT HAVE
- Grass, soil, other rocks, plants other than the moss, water, animals, people, carvings or ruins.
- Holes through it, or parts hanging out over nothing.
- A shadow under it.

LAYOUT
One square image, 2048 x 2048, split into four equal quarters:
- top left: FRONT view, straight on
- top right: BACK view, straight on
- bottom left: the LEFT side, straight from the side
- bottom right: the RIGHT side, straight from the side
Each view centred in its quarter, all four sitting on the same baseline, with wide empty white space around each. No perspective, no view from above or below.

RULES
- Soft, even light. No strong shadows.
- Plain pure white background (#FFFFFF).
- No text, no labels, no borders, no lines between the quarters.

Return one finished image.
```

### The cave mouth and the falls: a look picture

This one is to agree what the place looks like before building it. It is not cut up or turned into 3D.

```text
Paint one wide scene from an anime film, for a game's concept art.

The attached picture is ONLY a style reference for the painting style: hand-painted anime look, dark ink outlines, soft painted shading, warm natural colours. Do NOT draw the person.

THE SCENE
A quiet clearing in an old temperate forest, mid-morning, soft sunlight through the trees. At the back of the clearing a low outcrop of grey, mossy rock, about as high as a two-storey house, with trees growing on top of it. Over its lip falls a SMALL waterfall, about five metres high and one metre wide, a gentle white ribbon, not a torrent. It falls into a small round pool of clear green water with large rounded stones around it. Behind the falling water, half hidden, is the dark opening of a cave, just tall enough for a man to walk through. From the pool a narrow stream runs toward the viewer and out of the picture. Ferns and moss around the stones. Through the trees, far on the right, the thin smoke of a chimney.

IT MUST NOT HAVE
- People, animals, buildings in view, bridges, ruins, statues, signs, or a path.
- A big waterfall, a cliff, mountains or a view of a valley.
- Night, fog over everything, or rain.

LAYOUT
A wide landscape image, 16:9. The viewer stands at the edge of the clearing, at the height of a person's eyes, looking at the falls. No text, no labels, no watermark.

Return one finished image.
```

### The hoodie outfit

The outfit is painted on hero_base, not modelled (decided 18 December 2026). Clean first, then the same sheet dirty.

```text
The attached picture is a model sheet of a young man from four sides: front, back, left side, right side. Keep EVERYTHING about him exactly as it is: his body, proportions, pose, head, face, hair, the four views, the layout, the size and the plain white background. Only dress him.

DRESS HIM IN
- A plain zip-up hoodie in faded dark green, zipped halfway, hood down and lying on his back, sleeves to the wrists.
- A plain grey T-shirt under it.
- Dark blue jeans, straight, not tight.
- Plain white trainers with grey soles.

THE CLOTHES MUST
- Sit close to the body, so the outline of the body barely changes. No loose flaps, strings, pockets that stick out, or folds that stand away from him.
- Stop exactly at the wrists and the ankles. The hands are bare.
- Be the same in all four views: the same colours, the same zip height, the same hood.
- Be plain: no logos, prints, writing or brand marks anywhere.

Plain pure white background (#FFFFFF). No shadows, no ground, no text.

Return one finished image.
```

Then, in the same chat:

```text
Keep everything exactly the same, but make him and his clothes dirty, as if he had woken up on the floor of a damp cave: grey-brown dust and mud on the knees, the elbows, the back of the hoodie and the trainers, a smudge on one cheek. Nothing torn.
```

### The reader

```text
Draw one small e-book reader for a game, seen exactly from the front, as a clean product drawing in a hand-painted anime style with dark ink outlines.

THE READER
A plain, slightly worn e-ink reader, about the size of a paperback book, with a dark charcoal body, rounded corners and a wide bezel that is a little thicker at the bottom. The screen is a soft off-white, like paper, and is EMPTY. It has been carried in a pocket and slept on: small scuffs on the corners, a thin hairline crack in one corner of the screen.

IT MUST NOT HAVE
- Any logo, brand name, writing, buttons with symbols, or anything on the screen.
- A hand, a table, a cover, a cable, or a background scene.

LAYOUT
One square image, 2048 x 2048, the reader centred, upright, straight on, with wide white space around it. Plain pure white background (#FFFFFF). Soft even light, no shadow.

Return one finished image.
```

### Impact words: a style sheet

```text
Draw a style sheet of anime and manga sound-effect lettering for a game's combat, on a plain pure white background.

Six separate words, in two rows of three, each in its own space with white between them: WHAM, THUD, CRACK, BLOCK!, SNAP, WHOOSH.

THE LETTERING
- Hand-drawn, heavy, bold block letters, as in a Japanese action manga.
- Each word slanted and slightly rotated, with letters of a little different sizes, as if bursting out.
- A thick black outline around every letter, then a second, wider outline in a strong colour: WHAM in orange, THUD in red, CRACK in yellow, BLOCK! in blue, SNAP in white with a grey outer line, WHOOSH in pale green.
- Flat colours inside the letters, with one simple highlight. No gradients and no 3D bevel.
- Short speed lines or a small starburst behind two of the words only.

IT MUST NOT HAVE
- Characters, scenes, speech bubbles, panels, borders or any other text.

LAYOUT
One square image, 2048 x 2048. Plain pure white background (#FFFFFF).

Return one finished image.
```

## Open

- Is the one book on the reader when he wakes from the daughter? And who "sells" the store's books?
- How long is the cave: the five minutes proposed, or longer with a first slime inside?
- Can he die in the boar fight, or only faint (still open in story-and-world.md)?
- Does the reader replace the paper books for good, or do rare paper books still turn up as special finds?
