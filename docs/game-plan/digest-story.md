# Story, world and rules of feel: what the documents say

> A digest read from the documents and code at commit 485ca7a on 23 December 2026, for [the whole-game plan](../game-plan.md). It will go out of date: check the source it names before relying on a line.

Read in full: `docs/story-and-world.md` (S&W, agreed to 14 Dec 2026), `concept.md` (12-13 Dec), `demo-plan.md` (12-13 Dec), `episodes-one-and-two.md` (E12, 19 Dec), `home-hill-plan.md` (14-15 Dec, headed "Replaced, 19 December 2026"), `home-hill-map.svg`, `outcrop.md` (19 Dec), `overnight-2026-12-20.md`, and the only transcript, `transcripts/2026-12-14-slime-model-sheet.md`. For coordinates and three rules I also read parts of `src/game/world/{level,land,outcropPlace}.ts`, `animal-combat.md`, `reader.md`, `house-building.md`, `strength-plan.md`.

Precedence: E12 ("this page is the newer decision") beats S&W; S&W beats concept.md and demo-plan.md.

Most "rules" below are the documents' record of what was agreed. Verbatim owner speech exists only in the transcript and one line of outcrop.md.

## 1. The feeling and the owner's rules

- **AGREED** (S&W): "An anime you control: slow, warm, and free. You start with nothing and build a life more peaceful than the old one. Staying home must be a full game on its own, and so must going out to fight and explore. Nothing has to be repeated over and over, and nobody becomes overpowered."
- **AGREED**: the village "is never required" (S&W); "Home is complete without leaving." (home-hill-plan).
- **AGREED, bars**: "He sleeps, and eats every one or two days. There are no bars: his stomach growls in drawn lettering, then he slows, then he faints." (S&W). strength-plan.md: "the game is quiet and slow, so no bars or numbers on screen unless the owner asks." **BUILT**: 100 health "shown only as red at the edges of the screen" (animal-combat.md).
- **Levels**: S&W said "He gets stronger by doing (chopping, fighting). There are no levels." E12 replaces it: "He gains **levels**", but "He does **not** get stronger from levels: strength still comes from doing ..., so the boar fight is won by skill, and nobody becomes overpowered." "One currency, not two." **BUILT** (reader.md): experience, levels, 3 points a level, "Repeats give less" (0.6 each time).
- **Fainting, BUILT** (animal-combat.md): the last blow brings "a **faint**: the dark comes over him (1.6 s), he is moved to the cave where he first woke (`WAKE`), mended". Fainting from hunger: AGREED, not built.
- **Rabbits, BUILT**: "**Never fights** (the owner's wish); its `charge` is kept unused" (animal-combat.md). This turns down S&W's "proposed: it charges when cornered". S&W still lists its role as "Food".
- **Building by hand, AGREED 16 Dec, first slice BUILT** (house-building.md): "**Everything is done by the hero.** There is no placing editor, no cursor and no grid."; "Building goes step by step, like a flat-pack instruction sheet"; "Where furniture stands is free"; books "are the only screen for building".
- **Look, AGREED** (S&W): "One recognisable look: the clean hero, with no rope and no bag. No armour sets."; "The bag, weapons and small things such as a necklace are separate items."; "Dirty and washed are two paint jobs on the same body."
- **Owner verbatim** on the slime (transcript): "it has a leaf on top and that makes a very clear kind of forest one, and the color blends too much with the current forest"; "I would prefer to make it as a element less line, very bubbly and and cute"; "he can be a bit transparent even a bit bluish". On the falls (outcrop.md): "the water goes upwards, too plain, the rocks don't look so good, and the house's plants on the stones".
- **Grind, HUD**: silent as words. demo-plan's "a HUD count" and "Health and time-of-day markers" are PROPOSED (12 Dec, before the no-bars rule).
- **Decided** (demo-plan): "free third-person view with no jump".

## 2. The story today

- **Opening**. AGREED 14 Dec: "You jump to save a child from a car. You die, and wake on your back looking at the sun, close to an old house." Changed 19 Dec (E12): black, a car horn, "a child's yellow raincoat" on a drawn card; then "He wakes at the bottom of a cave", "dirty, in the clothes he died in: a hoodie, jeans or joggers, trainers", walks out behind a waterfall and sees the chimney. Cave, falls and clear view to the house are BUILT (outcrop.md). The card and the waking scene are NOT built; a knocked-out-and-get-up move is baked (overnight doc, key B).
- **The daughter, AGREED**: "The child is your daughter. The game does not say so at first. She leaves books at your grave, and they reach this world." Yellow raincoat: PROPOSED in S&W; E12: "The yellow raincoat thread stays".
- **Books, AGREED 14 Dec**: "Sometimes, not often, you wake with a book beside you, at home or at a camp. Books teach you things to make, and which ones come follows how you have been living. That is how the story is told: it is based on the life the player leads." Paper hardcovers BUILT (three books, 3D book; house-building.md).
- **19 Dec change** (E12): "The only thing he has is an e-reader. Through it he learns things. Books are bought with what he earns."; "He earns by living: building the house, defeating monsters." Reader BUILT (R: library, store, plain-word search; "The Little Yellow Coat" owned from the start with placeholder pages; five placeholder titles). PROPOSED, not built: battery charged by sunlight; store books "sent" by the daughter; search by a small in-browser model.
- **Also 19 Dec**: the cliff, valley and village view removed; a small waterfall; boar combat with impact words (BUILT).
- **Silent**: whether "which ones come follows how you have been living" survives a store.
- **OPEN**: the tower ("will probably exist. What it is, is open"); death; how often books come.

## 3. Older ideas set aside (concept.md "earlier concept", demo-plan; none agreed)

- **Wren**: "the eldest child of a poor family in Lowmarsh, a village at the foot of a tower called the Spire", climbing because "the tower is the only work that pays". demo-plan proposed: arrives alone, family dropped, "Keep the name Wren unless you want the player to choose".
- **Lowmarsh**: house then village improve; every purchase visible ("a roof, a hearth, medicine, schooling, a forge, a well") and "also unlocks something in the tower"; the village advances "one step per return... Dawn is the tick".
- **Bells**: "every floor has a bell that keeps tolling monsters into being until it is silenced"; silencing opens the way up; proposed that floor 1's bell "frees the first friend". Grey-box tower, floors, gates and bells removed 13 Dec (commit `2a1788a`).
- **Souls**: brought home with money; proposed "Keep the souls, lose a share of the money."
- **Death**: "the tower puts the dead back out at its foot at dawn, carrying what they gathered"; demo proposal: "Wake in your bed the next morning with half of what you were carrying".
- **Mentor and rival**: gained on the climb; "each argue a side" of the ending.
- **Ordeal on floor 8, final choice on floor 10**: proposed "Silence the last bell or leave it tolling"; "the home track decides what the choice costs."
- **Ten floors**, 5 to 10 minutes each, "Each floor is a chapter with its own scenery, creatures and rule"; autosave per bell; start-higher at floors 4 and 7; "No loading".
- **Three stances**: "sword, shield and magic. Upgrades link them, so you can specialise or build around switching."
- **Friends from the tower** (12 Dec): "over time the tower gives friends, and tools that let the home grow"; the tower "is where resources come from"; one rescued friend with a job, routine "work, eat, sleep, talk". On hold since 13 Dec.
- **Tone** proposed: "Older and darker in the tower, warm at home."
- Demo proposals: six repairs (door, roof, hearth, bed, window, workbench); meals as the only healing; a signpost to the tower.

## 4. Geography (−x is west, +z is south)

| Place | Where | Status |
|---|---|---|
| House | (−150, −6), door facing south | BUILT |
| Yard, overgrown track "lost among the trees", thicket "on every side" | round the house; track's direction: silent | BUILT |
| Pool | (−168, 2), about 20 m west-south-west | BUILT |
| Stream | upper pool, south through the pool, "past z = 60 and out of the woods" | BUILT |
| Outcrop, falls, upper pool | (−173.5, −27.5), north-west; 6.2 m high, falls 3.2 m wide over the mouth. Docs say "about 45 m from the house", written before it "moved 14 m nearer": coordinates give about 32 m | BUILT |
| Cave | mouth behind the falls, wet chamber, passage, waking chamber (8 m across); he wakes at (−175.7, −52.7), about 53 m north-north-west; "About 35 m" to the falls; beyond the thicket | BUILT. Planned crouch gap dropped |
| Cliff, meadow, big oak, cliff falls | edge 20 m south, 120 m high | BUILT 15 Dec, REMOVED 19 Dec |
| Valley, river, fields, village (about 40 houses, church, windmill), hawks | village 636 m south of the edge, "About 2 km" on foot | Scenery BUILT, REMOVED 19 Dec; bell sound kept |
| The journey: deep forest, river, open fields, two camps | east and south, below the cliff | AGREED 14 Dec, never built; route now silent |
| Mountains | ring 1.9 to 4.7 km, west through north to east; open south | BUILT, kept (`world/horizon.ts`) |
| Snow pass | dip to the north-east, "which a later season can open" | PROPOSED |
| Tower | "A dark shape 430 m tall, 5 km to the south-east" | BUILT 15 Dec, REMOVED 19 Dec: no tower is drawn now |

## 5. Episodes planned, in order

1. **demo-plan (12 Dec, tower parts on hold)**: wake in the ruin; gather, fix the door, find an axe; hearth and first meal; a weapon, walk to the tower; one floor, bring back a friend; the friend settles.
2. **E12 episode one** (beats 1 to 8): card; waking; the reader; chambers; out behind the falls; fruit and water; the house; first night, the stool, first level. Places and reader BUILT; card, waking and the reader's first suggestion not.
3. **E12 episode two** (9, 10): "the boar at the fruit bushes. It charges"; then "meat, hide, a big level. The first book bought." Charge, roll, words BUILT; meat and hide: silent.
4. **The journey** (home-hill-plan): three stretches, "each a small episode with its own camp. It needs night, fire and creatures first. Then the village itself." S&W: "two or three episodes".
5. **Seasons** (house-building.md): "The first season builds with logs and sticks only"; planks "for the second season". Later: a book chest and handcart "if he moves (to the village, or anywhere)", rooms of any shape, "Building in the village".

## 6. Creatures

| Creature | Temper | Status |
|---|---|---|
| Slime | "The first monster"; curious, follows; struck, angry 12 s and lunges | BUILT. Moss-green with a sprout TURNED DOWN |
| Horned rabbit | runs; struck, afraid 30 s; never fights | BUILT |
| Boar | "SNORT!", lets him go if he backs off, else "charges for real"; struck, angry 22 s | BUILT |
| Wolf | "later as a night pack" | PROPOSED |
| Trout | swims off; "Catching them is still open" | BUILT |
| Songbird | "frightened off by the hero" | BUILT |
| Forest imp | two-legged, "By night, the first real fight" (demo-plan) | PROPOSED 12 Dec, absent from S&W |
| Two tower enemies | two-legged | On hold |
| Hawks | circling below the cliff | REMOVED 19 Dec |
| Fireflies | lights in the cave and at dusk | BUILT |
| Moths, the stump creature, the tall night walker | | TURNED DOWN |

AGREED: "Fire keeps monsters away from a camp."

## 7. Open questions listed

- What the tower is (S&W, concept).
- "Whether the hero can die, or only faints and wakes somewhere" (S&W); "Can he die in the boar fight" (E12).
- How often books come (S&W).
- "Is the one book on the reader when he wakes from the daughter? And who "sells" the store's books?" (E12)
- "How long is the cave: the five minutes proposed, or longer with a first slime inside?" (E12)
- "Does the reader replace the paper books for good, or do rare paper books still turn up as special finds?" (E12)
- Whether Wren, the family and Lowmarsh stay; what bells, souls and the final choice become; how much combat; how he gets to the tower and back (concept).
- Tone; the ending; the village during a climb; saving mid-climb; what death costs (concept).
- Pressure at home; fixed or free building; time; who makes the sound (demo-plan).
- Catching trout (S&W).
- What wood is and how it is carried; "Does the world stop while he reads?"; how far stock counts; moving placed things (house-building.md).

## Documents out of step

- **S&W still describes the cliff home, paper books arriving and "no levels"**, with only a banner pointing to E12. One rewrite would stop every agent reconciling two pages. Small.
- **`tooling-and-look-plan.md` (20 Dec) prompts 10 and 14 test on "the valley view" and "the village seen from the cliff view"**, removed the day before. They need a new test view or to be parked.
- **Neither the tower nor the village is drawn anywhere now**, and no document says how the far world is reached since the cliff went. This is the largest hole for a whole-game plan.
