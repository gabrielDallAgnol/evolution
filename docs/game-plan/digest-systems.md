# The Spire: systems of play, and what progression can hang on

> A digest read from the documents and code at commit 485ca7a on 23 December 2026, for [the whole-game plan](../game-plan.md). It will go out of date: check the source it names before relying on a line.

Marks: **BUILT**, **AGREED** (decided, not built), **PROPOSED**, **TURNED DOWN**, **OPEN**. 

## 1. The hero's verbs today

| Verb | Key | Status |
|---|---|---|
| Walk, run | WASD; Shift runs | BUILT (hero-spec.md; keys from `src/game/input.ts`) |
| Roll | Space or L | BUILT; a blow misses for the first 0.52 s (animal-combat.md) |
| Strike, fists | J or left mouse | BUILT: his own three strikes, a lunge to an animal within 1.9 m (strike-aim.md) |
| Strike, axe | same | BUILT: dash at 9 m/s to an animal within 2.6 m; hit freeze 0.05, 0.05, 0.09 s. The default set is Bennett's two attacks: "A trial still: the files are his publisher's, are kept out of git ... and cannot ship". `?strike=own` plays his own three |
| Block | K or right mouse are mapped | Not in play: "The hero has no block in play (no shield for now), so rolling is his only defence" |
| Jump | none | Silent; no binding in `input.ts` |
| Change tool | Q | BUILT (axe only: "No sword or shield for now (decided 13 December 2026)") |
| Use | E | BUILT: chop a tree, pick up, lift, carry and put down a log, place it in the house, eat berries, drink, read the paper book, mark a build place, pick up a young slime |
| Sit | G | BUILT: nearest seat within 1.4 m at its height, otherwise kneel on his heels (sitting.md) |
| Open the reader | R | BUILT |
| Feed the rabbit (U), berry at three heights (6, 7, 8), stretch (I) | try keys | "Most actions are tried, not yet part of play" (hero-moves.md) |
| Swim, kneel to work, drag, pull a cart, drive, notch, lash, weave | none | Not built |

Dev keys: H takes a hit, N knocks him down, T adds armour, P shows an impact word.

## 2. The reader (reader.md, 19 December 2026)

- **BUILT.** Three tabs: Library, Store, Search. The hero stands still while it is open.
- **Catalogue.**
  - *The Little Yellow Coat* is owned from the start; its pages are placeholder text.
  - *Simple Furniture* costs 3 points at level 1 (stool, table, bench, wall shelf).
  - Five placeholders show as *Soon*: Roofs and Shelters, Fire and Hearth, Fences and Snares, Hand Tools, Rafts and Small Boats (4 to 10 points, levels 2 to 5).
- **Reading a book.** A building book gives the paper book's step-by-step pages and *Make it here* / *Mark a place for it*. A text book is pages of text.
- **Experience, first time.**

  | Done | Experience |
  |---|---|
  | A house step | 60 |
  | A thing made from a book | 40 |
  | A creature beaten (`defeated`) | 30 |
  | A tool found | 25 |
  | A food eaten (`ate`) | 20 |
  | The first log carried | 15 |
  | Anything else (`first`) | 15 |

- **Repeats** give 0.6 of the last time, "never under 1".
- **Levels** want 100, 150, 200, 250; each brings 3 points. `addPoints` exists for "a rare find".
- **Doc against code.** reader.md says `ate` is "Not told yet", but `src/game/game.ts:2524` tells it. `defeated` is told by nothing (`features.ts`: "Not yet told").
- **Not done.** Asking in words (a small model), the battery that charges in sunlight, and "The books are not yet *needed*" (the paper book teaches everything, owned or not).

## 3. House and furniture (house-building.md, agreed 16 December 2026)

- **Repair steps: BUILT.** Wall, door, ladder made, ladder stood, roof, fire, bed.
- **AGREED, not built:** "The game starts with a broken bed"; sleeping "is what brings the next book".
- **Books of plans: BUILT as data** (`PLANS` in `builds.ts`).
  - *Simple Furniture*: stool, table, bench, wall shelf.
  - *House & Hearth* (19 December): book chest, tool rack, firewood rack, coat stand.
  - *Yard & Shelter*: log fence, porch lean-to, wood shed, garden planter.
- **Placing: BUILT.** A faint outline in front of him turns with him and is hidden where it does not fit; E marks, Esc lets go. Parts are carried in one at a time, and a half-made thing is saved (`spire.builds.v1`).
- **Plans that cannot be finished.** The plans need half logs, rails and short rails. "Nothing makes those pieces yet, so in play the book shows "0 of 3" and the place can be marked, but not filled. The wall shelf cannot be placed: placing on a wall is not made." The workbench does not split wood. Whether this changed is silent; sitting.md treats finished stools and benches as existing.
- **Building by hand** (building-moves.md, 20 December). The owner: furniture is "more surgical". A recorded body, with the hands put exactly at the joint. Joints: Lay (exists as place), Drive, Notch, Lash (first try made, kneeling), Weave. Saw and nail are for season two.
- **AGREED, later:** rooms of any shape, "Building in the village" on a plot, a handcart ("Pull a cart": "the one new move accepted as needed").
- **Set aside:** painting.
- **OPEN:** does the world stop while he reads; how far stock counts (45 m today); moving furniture (PROPOSED: yes, walls no).

## 4. Strength (strength-plan.md, 17 December 2026)

"stronger, the moves that take effort go faster; weaker, slower. The body may change a little with it, never dramatically."

- **BUILT:** `HERO_STRENGTH = 30` kg, a constant. Effort is mass over strength; a use takes × (1 + 0.6 × effort); the axe's swing rate comes from its mass.
- **The prompts, in order:**
  1. One strength value (0.7, 1, 1.4) and `?strength=`.
  2. Baked moves play at a rate of 0.75 to 1.3.
  3. Swings by effort.
  4. What makes him stronger: "Ask the owner before writing any code" (work, food and rest, or both); "slowly (days of play, not minutes)". **OPEN.**
  5. Different poses for a stronger or weaker body.
  6. Optional: a subtle shape on the body.
- **None is recorded as built.** There are no notes under any prompt and no `?strength` in `src`; interactions.md (22 December) says "`HERO_STRENGTH` is a constant for now".

## 5. Food, water, hunger (food-and-water.md, 15 December 2026)

- **BUILT.** 13 bushes, red and blue berries, 15 mouthfuls each, ripe again in about 195 s. E eats; E at the water drinks.
- **Animals BUILT.** Rabbit, boar, slime and songbird drink every 110 to 220 s and eat every 80 to 160 s, finding their own way. The boar "can now be met near the house".
- **No bars, and no effect yet:** "**Nothing comes of it yet**: no one grows weak without".
- **AGREED** (story-and-world.md): "There are no bars: his stomach growls in drawn lettering, then he slows, then he faints." The `growl` word exists but nothing calls it.

## 6. Combat with animals (animal-combat.md, 19 to 22 December 2026)

- **Tempers: BUILT.**
  - Boar: warns with SNORT!, lets him go if he backs off, and charges if he stays 2.4 s or comes within 4.2 m. Struck, it is angry for 22 s.
  - Slime: curious. Struck, it is angry for 12 s and lunges every 2.2 to 3 s.
  - Horned rabbit: runs. "**Never fights** (the owner's wish)".
  - Bird and fish: flee.
- **Blows: BUILT.** Charge 40 (thrown down, 2.5 s), tusks 20, slime's lunge 12.
- **Health: BUILT.** 100, "shown only as red at the edges of the screen". After 8 s free of blows it returns at 5 a second.
- **Fainting: BUILT.** He is moved "to the cave where he first woke (`WAKE`), mended". Any penalty: silent.
- **Animals' health or death:** silent. A blow only halves what is left of an animal's anger.
- **`Temper.trust`:** "there and unused. Feeding will raise it". PROPOSED.
- **Impact words: BUILT.** Kinds are `strike`, `heavy`, `block`, `crit`, `break`, `growl`, `anger`, with a katakana option. Combat calls them for blows taken and given.
- "All the numbers ... are first guesses".

## 7. Water (water.md, 14 December 2026)

- **BUILT.**
  - He wades to 0.62 m, slower the deeper, hands held dry.
  - Showers come after 3 to 5 minutes and last 2 to 3.
  - Rain map: "**Whatever casts a shadow keeps off the rain**; that is the whole rule."
  - Wetness soaks and dries, "up to 8 times faster by a fire".
  - Small things and short logs float.
- **Swimming: not built.** "swimming, when it comes, is one rule for all of them: deep enough, and the hero swims."
- **Not done:** rain putting out a fire; wet logs weighing or burning differently.

## 8. Character creation (character-creation.md, 19 December 2026)

- **BUILT.** `?create` offers three outfits (`hero_start`, `villager_a`, `villager_b`), 9 hair, 8 eye and 6 skin colours.
- **Saved** as `spire.hero.v1` `{ outfit, hair, eyes, skin }`.
- **Painted, held back:** `hero_everyday`, `woodcutter`, `farmer` "are for later in play".
- **Not done:** "*Change look* in play, and villagers dressed from the palette" (the palette has `cloth` dyes "for later").
- **Armour** (hero-spec.md): nine slots carrying "protection, comfort and so on". Rigid placeholders are BUILT; soft pieces are not. "Friends and two-legged monsters share the skeleton".

## 9. Progression hooks

- **Reader:** `happenings` (`ate`, `defeated`, `first`), level, points, books owned, `addPoints` for rare finds, and price and level gates per book.
- **House:** `house.done()` steps, `builds.made(plan)`, `seats()`, the wood stock within 45 m, plans as data (a new book is data only).
- **Strength:** one value, 0.7 to 1.4, setting the speed of lifts and swings; prompt 4's rule for growth.
- **Food:** kinds eaten; `Needs`; `Temper.trust` by feeding; the young slime that is "glad after".
- **Combat:** health, harm per blow, anger times, the roll's safe window, combo length, a hit point per animal, the unused `kneel` stroke.
- **Water:** wade depth (0.62 m), wetness and how fast things dry, the *Rafts and Small Boats* placeholder.
- **Look:** held-back outfits, dyes, armour slots.
- **Tools:** `STOW_SLOTS`; the pick and the hammer exist; a tool's mass sets its swing.
- **Sound:** the village bell, "the village is there to be heard as well as seen" (sounds.md).

## 10. What a system must never do

- "**Levels make him no stronger**" (reader.md).
- Strength: "no bars or numbers on screen unless the owner asks"; the body "never dramatically"; "never a new skeleton".
- "**Everything is done by the hero.** There is no placing editor, no cursor and no grid."
- "**Books hold only whole things to build, never repairs.**" Books "are the only screen for building".
- "**Every piece comes from a log and only gets smaller**". Season one has no planks, nails or metal.
- A thing that fits no existing move: "that is a reason to change the thing, not to add a move."
- "**The hero carries little** ... Everything carried hangs in plain sight" (hero-spec.md, 12 December). The same file says a taken item "goes away into the bag". OPEN against chapter one's bag.
- "In combat he should keep a strong position; down on one knee only to cut something out of combat."
- Impact words are "chosen by what happened, never at random".
- "**Put him where and how the move was made, then let the move play as made.**"
- The reader is "never a trade name".
- A feature should `happenings.tell(...)` and not call the reader.

## Where documents disagree

- **Block.** hero-spec.md (12 to 15 December) lists it as working; animal-combat.md (22 December) wins: there is none in play.
- **Impact words.** The page's head says "Nothing in play calls it yet"; its own later note (22 December) wins.
- **Books.** reader.md's store does not list *House & Hearth* or *Yard & Shelter*, both 19 December. OPEN.
- **Book chest.** It was first put in *Carts and Barrows* (16 December); *House & Hearth* (19 December) wins.
- **Drinking.** "two handfuls" in food-and-water.md, "three times" in hero-spec.md. Neither is clearly the later.
