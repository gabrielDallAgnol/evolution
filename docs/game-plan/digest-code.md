# The Spire: what is in the code today, and where a larger game can attach

> A digest read from the documents and code at commit 485ca7a on 23 December 2026, for [the whole-game plan](../game-plan.md). It will go out of date: check the source it names before relying on a line.

Checkout at commit 485ca7a (23 December 2026). Every item is BUILT unless marked. Nothing was run; all of it is read from source. 

## 1. What a player can do today
- **Start.** First visit: the creation screen (five outfits, hair, eyes, skin), then *Wake up* straight into play (`src/main.ts` `makingHero`, `hero/heroLook.ts`). Later visits: the title, "An old house, and the woods around it." (`game.ts`).
- **Where.** He starts in the yard at (-144, -1.5) at 9:30 (`world/level.ts` spawn, `world/daytime.ts`). The cave start is only `?cave`, or after a faint (`game.ts:1041, 3102`). AGREED, not the default: "He wakes at the bottom of a cave" (docs/episodes-one-and-two.md).
- **Wood.** E takes "the old axe" at the workbench, Q holds it (`home/house.ts:520`). J fells trees: tree, timbers, logs; pine gives spruce branches, oak and birch give sticks (`home/woodcutting.ts`).
- **House.** Seven steps (`house.ts` STEPS): wall (6 logs), door, workbench (2 logs make a ladder), ladder stood up, roof (6 branches), fire (3 logs; it warms and dries him), bed (5 logs, 2 branches). The bed's news is "A bed to sleep in", but there is no sleeping.
- **Books.** E on three paper books on the shelf: choose a plan, mark its place, bring parts (`home/builds.ts`). R opens the reader.
- **Body.** He eats red and blue berries, drinks, and wades to 0.62 m. No swimming, no jump. Walk 1.8 m/s, run 4.6 m/s.
- **Fighting.** Fists or axe (combo, dash to an animal), roll, block in the `combat` stance only. Sword and shield are carried only with `?armed`.
- **Being hurt.** Health 100, shown only as red screen edges; it mends 5 a second after 8 s. At 0 he faints and comes to in the cave, mended (`game.ts:3013-3110`). No animal has health; none can be beaten and nothing drops.
- **The edge.** Up the stream, through the falls into the cave. Then: "The woods are too thick to go on".

## 2. The world
- **Size.** One region. Walkable: a circle of radius 51 m round (-150, -4) (`level.ts` WOODS_EDGE), plus the cave (`level.beyond`). Land is drawn 440 m square and is flat except at the water (`world/land.ts`).
- **Named places** (`level.ts`, `world/outcropPlace.ts`):
  - Home: within 14 m of (-150, -4). House floor at (-150, -6), 4.4 × 3.3 m.
  - The woods.
  - The pool: (-168, 2), the only deep water.
  - The stream: from (-173.5, -24.5) south to (-167, 62).
  - The falls: outcrop at (-173.5, -27.5), 24 m wide, 34 m deep, 6.2 m high.
  - The cave: from the mouth behind the falls to the waking chamber at (-175.7, -52.7).
  - The track: east along z = -1.5 to x = -108, "lost among the trees".
- **Horizon** (`world/horizon.ts`): three painted mountain ridges at 1,900, 2,900 and 4,300 m, snow on the last, and "The pass to the north-east is a dip in the last ridge". No village, cliff, valley or tower is drawn: "All that is left of the view from the cliff (vista.ts, removed with the cliff on 19 December 2026".
- **Trees.** Up to 560 in a 60 m circle: oak (two models), pine (two), birch, dead. Axe blows to fell: 4, 3, 2, 2. Also bushes, a thicket ring, boulders, ferns, flowers, reeds and fruit bushes (`world/forest.ts`).
- **Animals** (`creatures/*.ts` HOMES): 4 slimes east of the yard (one young, can be carried), 3 horned rabbits south of it, 1 boar at (-117, -5), 5 trout in the pool, 5 songbirds.
- **Animal needs.** Land animals have thirst and hunger and find water and fruit by A* on a 0.5 m grid (`creatures/needs.ts`).
- **Tempers** (`combat/animalCombat.ts`): the boar fights (charge 40, tusks 20), a struck slime fights (12), the rabbit flees. `trust` is "Not used yet: what feeding will build".

## 3. Features and the feature interface
- **Rule.** A feature is its own file and one line in `featureList.ts`: "It does not edit `game.ts`" (docs/adding-a-feature.md).
- **Given** (`World`, `src/game/features.ts`): scene, renderer, camera, level, forest, water, weather, daytime, wetness, rainMap, house, audio, modes, alone, hero ("Read it; never move it"), `say(text, seconds)`.
- **Hooks** (`Feature`): `update` (dt, time, playing, hitstop, input), `hideInMirror`, `ready`, `holdsControls`, `placeName`, `draw`, `api` (reached as `__GAME__.features.<name>`).
- **List, in order:** horizon, smallLife, impactWords, reader, cave, outcrop, fireflies, picture.
- **Happenings bus:** `{ kind: 'ate' | 'defeated' | 'first'; what }`. Only `ate` is told (`game.ts:2524`); `defeated` is "Not yet told".
- **Not possible from a feature yet** (adding-a-feature.md): being struck by the hero (blows and creatures are in `game.ts`), and adding a thing to carry or use. `game.ts` is 4,819 lines, "nearly all of it the hero".
- **Attach points that exist:**
  - `level.usables` kinds: item, notice, carry, work, fruit, water, book.
  - `level.beyond`, for ground past the thicket.
  - `holdsControls`, for any screen.
  - The `CREATURES` registry (`creatures/creatures.ts`).
  - `hitHero(blow)`.
  - `reader.gain`, `addPoints`, `first`.
  - Five stow sockets (hips, lower back, back) and nine wear slots (`hero/equipment.ts`).
- **Defined but not in play:** tools pick and hammer; placeholder armour (helmet, chest plate, pauldrons, bracers, greaves, pack). Gear sets: only "Starting Rags" (`hero/gearSets.ts`).

## 4. Books and furniture plans
Reader catalogue (`reader/catalogue.ts`):

| Book | Points | Level | Teaches | State |
|---|---|---|---|---|
| The Little Yellow Coat | 0 | 1 | nothing (placeholder pages) | owned |
| Simple Furniture | 3 | 1 | stool, table, bench, wall shelf | buyable |
| Roofs and Shelters | 5 | 2 | lean-to, shutters, porch roof | placeholder |
| Fire and Hearth | 4 | 2 | fire ring, spit, drying rack | placeholder |
| Fences and Snares | 6 | 3 | rail fence, gate, snare | placeholder |
| Hand Tools | 6 | 3 | mallet, spade, stone knife | placeholder |
| Rafts and Small Boats | 10 | 5 | log raft, paddle | placeholder |

- **Experience** (`reader/progress.ts`): house step 60, build 40, tool 25, ate 20, defeated 30, first 15; each repeat gives 0.6 of the last. A level wants 100, 150, 200 and so on, and brings 3 points. "Levels make the hero no stronger: strength comes from doing".
- **Paper books** (`builds.ts` BOOKS):
  - Simple Furniture: stool, table, bench, wall shelf.
  - House & Hearth: book chest, tool rack, firewood rack, coat stand.
  - Yard & Shelter: log fence, porch lean-to, wood shed, garden planter.
  - Two older plans (`cross_stool`, `low_table`) are kept only so that saves load.
- **OPEN: none of the 12 plans can be finished by play.** All need half logs, rails or short rails, and "nothing makes them yet" (`level.ts:68`).
- **OPEN:** the wall shelf cannot be placed: "placing on a wall is not made yet".
- **OPEN:** "The books are not yet *needed*: the paper Simple Furniture in the house still teaches everything, owned or not" (docs/reader.md).

## 5. Keys and touch buttons
- **Keyboard** (`input.ts`, `hero/bakedMoves.ts` TRY_KEYS):
  - Moving: WASD move, arrows look, Shift run, wheel zoom.
  - Acting: J or click strike, Space or L roll, K or right click block, E use, Q tool.
  - Screens: Enter, Esc, M mute, R reader (1, 2, 3 are its tabs).
  - Poses and tryouts: G sit, 0 kneel, B lie down, 6/7/8 berry moves, 9 draw axe, Y pick up slime, U feed rabbit, I stretch, O look at hand.
  - Test and debug: P impact word, H hit, N knock-down. T and 1 to 5 are outfit keys, dead while `OUTFITS = false`.
- **Free:** C, F, V, X, Z, Tab, Ctrl, Alt, F-keys, punctuation.
- **Pad:** X strike, Y use, A or B roll, bumpers and triggers block, d-pad up tool. Stick clicks and d-pad down are free.
- **Touch** (`touchControls.ts`): stick, drag to look, pinch; Strike, Use, Roll, Tool, Block, Pause; a "Do" ring with Kneel, Sit, Lie down, Stretch, Hand, Pow, Read. `KEY_BUTTONS` is empty.

## 6. Saving
The browser's localStorage only, written as things change. No save key, no slots, no export.

| Key | Holds |
|---|---|
| `spire.hero.v1` | outfit, hair, eyes, skin |
| `spire.house.v2` (old `v1`) | pieces placed per step, tools found, ladder made |
| `spire.builds.v1` | sites: plan, place, yaw, pieces placed |
| `spire.reader.v1` | experience, level, points, books owned, counts |

- `?fresh` erases the house, builds and reader; `?verify` and `?moves` neither read nor write.
- **Not saved:** where he is, health, the hour, weather, felled trees, loose logs, creatures, what he carries.

## 7. Time and weather
- **Day** (`daytime.ts`): 30 minutes "were it all light"; the night goes 2.5 times faster: "about 21 minutes, six of them dark". Dusk, stars, moonlight, fireflies at night. `?hour=21` sets the start.
- **No** day count, calendar or seasons; nothing passes time.
- **Weather** (`world/weather.ts`): fair or rain. First shower after 200 to 320 s; showers last 110 to 200 s and come 380 to 700 s apart. Wet ground, puddles, dripping leaves; he gets wet, roofs keep it off, the fire dries him.
- **Wind** is one fixed vector: "it should come from the weather" (`game.ts:460`).

## 8. Sound
- All made in code, "zero external audio assets" (`sound/audio.ts`, `foley.ts`): footsteps by surface, swings, impacts, wood, tools, roll, hit; every animal's steps and cries; lapping, munching, splashes; rain, stream, falls.
- **No music** (the word appears nowhere in `src/game`). `villageBell` exists and is called only by the sound lab.

## 9. Confirmed absent
- People of any kind, dialogue, names over heads, quests or a journal.
- A map, compass or markers.
- Money, shops or trade in the world; a bag or inventory screen. He holds one carried thing plus belt tools.
- Magic, spirits, spells, mana, a skill tree or per-skill growth. Reader levels buy books only.
- Enemy health, death, loot, bosses; night monsters; weapons beyond fists and axe in normal play.
- Gardening, cooking, sleeping, fishing, pets or companions. A slime can only be carried.
- Hero hunger or thirst: eating gives experience only.
- Swimming, jumping, climbing (but for the ladder).
- A second region, travel, loading by area, a village or a tower.
- Pathfinding for anything but animals' errands, and only on the 112 m home grid.
- A saved world state, save slots, music, seasons, a visible HUD for health.

## Where documents and code disagree (the code is later and wins)
- AGENTS.md calls the cliff and "view of the valley and village" built (docs/home-hill-plan.md). `horizon.ts` records their removal on 19 December 2026.
- AGENTS.md says Simple Furniture is "built: stool and low table". The plans were redrawn and need wood that cannot be made (docs/house-building.md: "there is no half log or rail").
- AGENTS.md gives the impact-word test key as I; the code uses P (I is the stretch).
- docs/reader.md puts a Read button top right on touch; the code has it in the "Do" ring.
- docs/adding-a-feature.md's table omits the `picture` feature.

## What would make the project better (proposed, not done)
- **A check that every plan in a book can be finished from what play can make.** It would have caught the 12 unbuildable plans. Small: a script over `PLANS` and the materials anything produces.
- **Tell `defeated` and give creatures a way to be beaten before any combat path is planned.** The reader already pays 30 experience for it and nothing can earn it. Medium: it touches `game.ts` `herds`.
- **One save of the world's state** (place, hour, trees, loose wood) behind one interface, before more systems add keys of their own. Medium; the whole-game plan makes it urgent.
