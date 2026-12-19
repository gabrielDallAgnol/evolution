# The Spire: demo plan

What a well-made first demo needs under the new direction: management first, combat second, starting from a ruined house. The concept is in [concept.md](concept.md); the character pipeline is in [blender-pipeline.md](blender-pipeline.md).

Two agents work in parallel: **Claude** writes the game (`src/`), **Antigravity** makes the assets (`public/assets/`, `evolution-3d/`). The split and the hand-off rules are in [Working in parallel](#working-in-parallel).

## Current milestone: the home area

The first thing to finish is the house, the trees and the creatures around the house, looking very good. The tower and the friend come after that. So steps 1 to 3 of the [order of work](#order-of-work) are the milestone, with creatures added; steps 4 and 5 wait.

How assets are named, reused and upgraded is designed in [asset-system.md](asset-system.md). Where its file names differ from a path in this plan, asset-system.md is right.

**The hero comes first.** Before the house and trees, the hero is being rebuilt for third person, tools and armour. What the new model needs, and how tools and armour attach, is in [hero-spec.md](hero-spec.md).

Names of items, creatures and the friend below are placeholders. Several parts of this plan rest on proposals that are not agreed yet; they are listed in [Decisions that block work](#decisions-that-block-work).

> **13 December 2026:** the tower has been taken out of the world; the first part is the house and the forest only (see [concept.md](concept.md)). Everything about the tower below is on hold.

## What the demo has to prove

That fixing up the house is satisfying on its own, and that the tower makes it better. One session of 20 to 30 minutes:

1. Wake in a house that is falling to pieces. Step outside: trees all round, the tower far off.
2. Gather wood and stone by hand. Fix the first thing (the door), then find an axe and fix more.
3. Repair the hearth and cook a first meal.
4. Find a weapon. Walk to the tower.
5. Fight through one floor, bring back things the woods don't have, and bring back a friend.
6. The friend settles in and starts working. The house now looks like someone lives there.

If a player reaches step 3 and wants to keep going before the tower has appeared, the home loop works. Everything outside this list is cut.

## Scope

| In | Out |
|---|---|
| One house you can enter, with six things to repair | Free building and placing, more buildings, a village |
| Gathering wood, stone, berries and water near home | Farming, animals, seasons |
| Cooking at the hearth: three recipes | Hunger or thirst meters |
| Two tools (axe, hammer) and one weapon (sword), with block and roll | The three stances, upgrade trees |
| Day and night; sleeping in the bed saves | Weather |
| The tower's first floor: two enemy types, one bell, tower-only resources | Floors 2 and up |
| One friend rescued from the tower, with one job at home | More friends, relationships, their stories |

- **The house's six repairs:** door, roof, hearth, bed, window, workbench. Each is a visible piece, and each unlocks something: the hearth unlocks cooking, the bed unlocks sleeping and saving, the workbench unlocks making the hammer.
- **Meals** are the only healing and give a boost for the next tower trip. That makes cooking matter without a hunger meter.
- **The friend's job** produces something over time (wood, for instance) so the home keeps moving while you are in the tower.
- **End of demo:** the friend is settled, the six repairs are done, and the way to floor 2 opens on a short card.

## What exists today

| Have | Where |
|---|---|
| Third-person game shell: title, pause, mouse and stick camera that avoids walls, keyboard and gamepad | `src/game/game.ts`, `input.ts` |
| The world: the house and its yard, 560 trees, an overgrown track, a thicket all round | `src/game/world/level.ts` |
| Movement in every direction with walls, obstacles, ramps and edges; roll, three-hit combo, block | `src/game/world/level.ts`, `game.ts` |
| Hero mesh, rigged, 14k tris, combat clips only (`idle walk run attack1 attack2 attack3 block roll jump hit`) | `public/assets/hero/hero_master.glb` |
| Toon ramp and ink outline for any GLB; slash trail, dust, sparks | `src/engine3d/` |
| Asset route for any two-legged character: A-pose image → image-to-3D → Blender → Mixamo → GLB, with a checker | `tools/blender/` (`--name`) |
| Character studio for checking assets | `/?studio` |

Not there at all: anything to interact with, items, repairs, cooking, an interior, time of day, enemies, health, the friend, saving, sound.

## Code still needed (Claude)

| Area | What |
|---|---|
| **Interaction** | Look at something close, see a prompt, press or hold a key to use it. Everything below hangs off this |
| **Items and inventory** | About a dozen item types, a small bag, pick-ups, a HUD count, a storage chest at home |
| **Gathering** | Trees, rocks, bushes and water as sources that take time or a tool and grow back |
| **Repairs** | Each broken part of the house shows what it needs; paying the cost swaps the broken piece for the fixed one and unlocks what it gives |
| **The house interior** | Walk in through the door; the roof and near wall fade so the camera can see inside |
| **Cooking** | Recipes at the hearth, a short cooking action, meals that heal and boost |
| **Tools and weapon** | Finding the axe, making the hammer, finding the sword; what is in hand changes with the task |
| **Day and night** | Light, sky and fog change through the day; sleeping skips to morning and saves |
| **Tower floor** | A front wall and a real entrance, enemies with telegraphed attacks, health and damage, the bell, resources to carry out, what happens on defeat |
| **The friend** | Found on the floor, walks home with you, then follows a simple routine: work, eat, sleep, talk |
| **Dialogue and guidance** | Short lines with a portrait; a quiet "what next" hint so the first minutes need no tutorial text |
| **Save** | Local save of the house, bag, friend, day and tower progress |
| **Sound** | Playback and mixing; ambience that changes between woods, house and tower |
| **Asset loading** | Load each asset by fixed path, with a grey placeholder when the file is missing; draw many copies of trees and rocks cheaply |
| **Feel and tuning** | Costs, gather times, grow-back rates, enemy counts, 60 fps on a laptop |

## Assets still needed (Antigravity)

Priority: **P0** blocks the loop, **P1** is needed for the demo to look finished, **P2** is polish. The house and the trees come first: they are what the player sees for the first ten minutes.

### The house

Everything shares one origin, so each piece drops into place at the house's position with no offset.

| Asset | Notes | File | Pri |
|---|---|---|---|
| House shell, ruined | Walls, floor, a doorway and window openings. Hollow, with a real interior about 6 × 5 m and 2.6 m to the ceiling. Carries the named slot points from [asset-system.md](asset-system.md#the-house-slots-tiers-and-extensions) | `home/house_shell_t0.glb` | P0 |
| Roof, as a separate piece | Split from the walls so the game can fade it when the hero is inside | `home/house_roof_t0.glb` | P0 |
| House shell and roof, repaired | The same house weatherproof, with the same slot points in the same places | `home/house_shell_t1.glb`, `home/house_roof_t1.glb` | P1 |
| Slot pieces, broken and fixed | Two tiers each of door, hearth, bed, window and workbench, made on their own origin at the standard sizes | `home/<piece>_t0.glb`, `home/<piece>_t1.glb` | P0 |
| Storage chest, table, stool, shelf | Furniture that makes the fixed house feel lived in | `home/chest.glb` and so on | P1 |
| Yard | Fence pieces, woodpile, a path of flat stones, a water barrel or well | `home/yard_*.glb` | P1 |

### The land

| Asset | Notes | File | Pri |
|---|---|---|---|
| Trees | Two kinds, two shapes of each. Trunk and foliage must look right from every side. The game varies size, turn and tint, so four models make a wood | `land/tree_<kind>_<a or b>.glb` | P0 |
| Stump and felled log | What a tree becomes when cut | `land/stump.glb`, `land/log.glb` | P0 |
| Rocks | Three sizes; the middle one is what you gather stone from | `land/rock_<s, m or l>.glb` | P0 |
| Berry bush | With berries and picked | `land/bush_berry_full.glb`, `land/bush_berry_bare.glb` | P0 |
| Ground | A grass texture and a dirt-path texture that tile with no visible repeat | `land/ground_grass.png`, `land/ground_path.png` | P0 |
| Grass tufts, ferns, flowers, mushrooms | Small scatter that breaks up the ground | `land/scatter_*.glb` | P1 |
| Sky | Dawn, day, dusk and night, each as one wide image that wraps all the way round | `land/sky_<time>.png` | P1 |
| The tower from afar | Its full outline, tall and strange, readable from 150 m | `tower/spire_far.glb` | P0 |

### Creatures around the house

Mixamo only rigs two-legged humanoids, so the first creatures are ones the game can move itself, plus one two-legged monster. Body types are in [asset-system.md](asset-system.md#characters-and-creatures).

| Asset | Body type | Notes | File | Pri |
|---|---|---|---|---|
| Rabbit | `hopper` | By day, runs from you. One unrigged mesh | `creatures/rabbit.glb` | P0 |
| Bird | `flyer` | By day, in the trees. Body and two wings as separate parts | `creatures/bird.glb` | P1 |
| Slime | `blob` | By night, comes at you. One unrigged mesh | `creatures/slime.glb` | P0 |
| Forest imp | two-legged | By night, the first real fight. Through Mixamo: `idle walk attack hit death` | `creatures/imp.glb` | P1 |
| A four-legged animal | `walker4` | One only, as a test: body, head, four legs and tail as separate parts | `creatures/boar.glb` | P2 |

### The hero

| Asset | Notes | File | Pri |
|---|---|---|---|
| Back and sides repainted | The player mostly sees the hero from behind now. The current texture was projected from the front | `hero/hero_master.glb` | P0 |
| Everyday clips | `idle_calm` (standing at ease, not a fighting stance), `walk_calm`, `chop`, `gather` (bend and pick up), `hammer`, `stir`, `eat`, `sleep`, `death` | added to `hero/hero_master.glb` | P0 |
| Tools and weapon | Axe, hammer, cooking pot and ladle, sword. Each with its grip at the origin | `tools/<name>.glb` | P0 |

### The tower

| Asset | Notes | File | Pri |
|---|---|---|---|
| Entrance | The tower's base seen up close: the door, the steps to it, the first few metres of wall | `tower/entrance.glb` | P1 |
| Floor 1 kit | Floor tile, wall panel, pillar, stair flight, gate | `tower/f1/*.glb` | P1 |
| Bell and its frame | One model; the game swings it | `props/bell.glb` | P1 |
| Two enemies | Both two-legged, so they can go through Mixamo: `idle walk attack hit death` | `enemies/<name>.glb` | P1 |
| Tower-only resources | Two things the woods don't have, as they lie on the floor (ore, for instance) | `tower/pickup_*.glb` | P1 |

### The friend

| Asset | Notes | File | Pri |
|---|---|---|---|
| The friend | Two-legged. Clips: `idle walk talk work sit sleep` | `npc/friend.glb` | P1 |
| Portraits | Hero and friend, for dialogue | `ui/portrait_*.png` | P1 |

### Interface

| Asset | Notes | File | Pri |
|---|---|---|---|
| Item icons | One per item: wood, stone, berries, water, the three meals, the tower resources, each tool | `ui/item_*.png` | P0 |
| Health and time-of-day markers | | `ui/icon_*.png` | P1 |
| Title logo and a text font | The font must be licensed for redistribution | `ui/logo.png`, `ui/font.*` | P1 |

### Sound

Who makes these is undecided; they are needed either way.

| Asset | Pri |
|---|---|
| Woods ambience by day and by night; wind; birds | P0 |
| Footsteps on grass, dirt, wood floor and stone | P0 |
| Chopping, a tree falling, stone breaking, picking up, hammering, a repair finishing | P0 |
| Fire crackling, cooking, eating | P1 |
| Sword swing and hit, block, enemy voices, the bell | P1 |
| A music piece for home and one for the tower | P1 |

## Asset contract

So a file dropped in place just works.

- **Format:** `.glb`, +Y up, 1 unit = 1 m, standing on the origin, transforms applied.
- **Scale:** the hero is 1.65 m. Size everything against that, doors and ceilings above all.
- **Seen from every side:** the player turns the camera freely and walks right up to things. Every asset has to hold up from the back and sides and at arm's length. A front-projected texture is not enough on its own.
- **Interiors are real:** the house is hollow and the hero walks inside. Walls need an inside face.
- **Rigged characters:** `mixamorig:*` bone names, clips named exactly as in the tables, every looping clip in place (no root drift). Build each one with `--name <character>` (see [blender-pipeline.md](blender-pipeline.md#other-characters-enemies-family-npcs)), check it with `tools/blender/check_glb.py`, and copy `export/<name>_master.glb` to its path.
- **Budget:** characters about 14k triangles; the house shell up to 25k; a tree up to 3k, since there are 150 of them; props under 3k. One 1024 px texture each, 2048 for the hero and the house.
- **Foliage** may use flat cards with cut-out transparency. Make them double-sided.
- **Materials:** plain lit materials with a base-colour texture. The engine adds the toon ramp and outline, so bake no outlines or lighting into the texture.
- **Images:** PNG; icons 256 px, portraits 512 px, sky images 4096 × 2048.
- **Sound:** `.ogg`, mono for effects, stereo for music and ambience, loops cut to loop cleanly.
- **Paths:** exactly as in the tables, under `public/assets/`. Lowercase, underscores, no version suffixes; replace the file to update it.

## Working in parallel

- **Ownership:** Claude edits `src/`, `index.html`, `docs/` and `tools/blender/`. Antigravity edits `public/assets/` and the untracked working folder `evolution-3d/`. Two agents never edit the same file.
- **Placeholders first:** the game is built against grey boxes at the paths above. When a real file lands at a path it replaces the placeholder with no code change. Today that works for the hero and the bell; each other path is wired as its system is built.
- **Checking an asset:** open the studio at `/?studio` and drop the GLB on it to see it toon-shaded and outlined. Turn it right round: the back matters now.
- **Branches:** assets and code go on separate branches and merge often; they touch different folders, so merges stay clean.

## Order of work

| Step | Claude | Antigravity |
|---|---|---|
| 0 | The asset foundation in [asset-system.md](asset-system.md#what-to-build-first-claude): catalog, layouts, slots and tiers, body types | The style reference sheet |
| 1 | Interaction, items and bag, gathering wood, stone and berries | Hero back repainted, `idle_calm`, `walk_calm`, `gather`. Trees, rocks, bush, ground |
| 2 | The house you can enter, the six repairs, the roof fading | House shell, roof, the six repair pairs |
| 3 | Tools, cooking, the bed, day and night, saving, creatures by day and by night | Axe, hammer, pot. `chop`, `hammer`, `stir`, `eat`, `sleep`. Item icons. Sky. Rabbit, slime, bird, imp |
| 4 (after the milestone) | Tower entrance, floor 1 with enemies, health, the bell, tower resources | Tower from afar, entrance, floor 1 kit, two enemies, sword, bell |
| 5 (after the milestone) | The friend: rescue, the walk home, the job, dialogue | The friend, portraits, furniture, yard |
| 6 | Sound, guidance, title and end card, tuning with outside playtesters | Scatter, polish on whatever reads worst in play |

The home loop is playable with placeholders at the end of step 3, before the tower does anything. That is the point to judge whether fixing the house is fun by itself.

## Decisions that block work

None of these is agreed yet. Each has a proposal so work can start; say which to change.

| Decision | Blocks | Proposal |
|---|---|---|
| **Who the hero is now** | Story text, the friend, the hero's look | The hero arrives alone. The earlier family is dropped; the friends from the tower become the household. Keep the name Wren unless you want the player to choose |
| **Pressure at home** | Cooking, pacing | No hunger or thirst. Meals are the only healing and boost the next tower trip, so you cook because it helps, not because a meter is draining |
| **Building** | The house assets, the repair system | Fixed repair spots only. Free placement of walls and furniture comes after the demo, if at all |
| **Time** | Light, sky, the friend's routine | Day and night pass at home, with no deadline. Sleeping skips to morning and saves |
| **Getting to the tower** | The land between, pacing | Walk the path the first time. After that, a signpost at the yard gate takes you there and back at once |
| **Defeat in the tower** | Economy, tone | Wake in your bed the next morning with half of what you were carrying |
| **How much combat** | Hero clips, enemies | One sword, block and roll. The three stances wait until the home loop is proven |
| **The bells** | Tower rules, the friend's rescue | Keep them. A floor's bell brings monsters until it is silenced, and silencing floor 1's bell is what frees the first friend |
| **Who makes the sound** | Step 6 | Open |

Already decided: free third-person view with no jump; desktop browser with keyboard, mouse and gamepad.
