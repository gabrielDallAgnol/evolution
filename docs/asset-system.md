# How assets, reuse and upgrades fit together

How the game is put together so that it can grow: a new tree, creature or house upgrade should be a file and a few lines of data, never new code. This is a design to agree before building on it. What to build first is in [demo-plan.md](demo-plan.md).

Status: proposed. Nothing here is built yet except where it says so.

## The idea in one paragraph

Code knows only a handful of **kinds of thing** (a tree you can cut, a part of the house you can improve, a creature that hops). Everything specific lives in data: a **catalog** that says "an oak is a cuttable thing with this model that gives 3 wood", and **layouts** that say where things go. Antigravity adds a model and a catalog entry; the game picks it up. New code is only needed for a new kind of behaviour.

## Three layers

| Layer | What it is | Who changes it | Changes how often |
|---|---|---|---|
| **Kinds** | Behaviour in code: how a resource is gathered, how a creature moves, how a house part upgrades | Claude | Rarely |
| **Catalog** | Data: one entry per tree, rock, item, recipe, house part, creature | Antigravity for assets it makes; Claude for rules and balance | All the time |
| **Layouts** | Data: where things are in the world, and the rules for scattering them | Either | Often |

### The kinds

| Kind | Does | Examples |
|---|---|---|
| `prop` | Stands there. May block the way | Fence, boulder, ruined cart |
| `resource` | Gathered with a tool or by hand, changes look when used up, grows back | Tree, rock, berry bush, water |
| `slot piece` | Fills a slot on a building, has upgrade tiers | Door, roof, hearth, bed, window |
| `station` | Opens an activity when used | Hearth (cook), bed (sleep), workbench (make) |
| `container` | Holds items | Chest, woodpile |
| `item` | Lives in the bag; may be held in the hand | Wood, berries, axe, stew |
| `creature` | Moves and reacts, using one of the body types below | Rabbit, slime, forest imp |
| `building` | A shell with slots and places for extensions | The house, later a shed or a friend's hut |

A catalog entry may combine kinds: a hearth is a slot piece and a station.

## The catalog

Plain JSON under `public/assets/catalog/`, one file per category. Every entry has an `id` that never changes; everything else refers to things by `id`.

```json
{
  "id": "tree_oak",
  "kind": "resource",
  "models": { "full": ["land/tree_oak_a.glb", "land/tree_oak_b.glb"], "used": "land/stump.glb" },
  "size": [1.2, 7, 1.2],
  "blocks": 0.35,
  "vary": { "scale": [0.8, 1.4], "turn": true, "tint": 0.08 },
  "gather": { "tool": "axe", "seconds": 4, "gives": { "wood": 3 }, "regrowDays": 5 }
}
```

- **`models`** lists the look for each state. Several files for one state are variants, picked at random.
- **`size`** is the grey box drawn until the model exists, so the game can be built before the art.
- **`vary`** is how each copy differs: size range, random turn, a small colour shift.
- **Rules live here too:** what a thing gives, what a repair costs, what a recipe needs. Balancing is editing numbers, with no code change.

## What makes one asset serve many uses

1. **Variation in the game, not in the files.** Each copy gets its own size, turn and tint. Four tree models make a wood that doesn't look copied.
2. **States are separate looks of the same thing.** A bush with berries and without; a tree and its stump. The game swaps them.
3. **Standard sizes.** A door fits any doorway because every doorway is the same size (table below). A door made for the house also fits the shed and a friend's hut.
4. **One skeleton for every two-legged character.** The hero, friends and two-legged monsters all use the same bones, so a `chop` or `walk` clip made once works on all of them (see Characters).
5. **One set of hand sockets.** Any tool or weapon fits any two-legged character's hand.
6. **Shared origin within a set.** Every tier of a piece sits on the same origin, so swapping tiers never shifts anything.
7. **Recolours count as new things.** A catalog entry can reuse a model with a different tint, size and numbers: a bigger, redder imp is data only.

## File names

`<folder>/<thing>[_<variant>][_<state or tier>].glb`, lowercase with underscores.

| Part | Meaning | Example |
|---|---|---|
| variant | A different shape of the same thing: `a`, `b`, `c` | `land/tree_oak_b.glb` |
| state | How it looks right now | `land/bush_berry_full.glb`, `land/bush_berry_bare.glb` |
| tier | Upgrade level, from `t0` (broken) upward | `home/door_t0.glb`, `home/door_t1.glb` |

Folders: `home/` (buildings and their pieces), `land/` (plants, rocks, ground, sky), `creatures/`, `hero/`, `npc/`, `tools/`, `clips/`, `ui/`, `sound/`, `catalog/`, `layouts/`.

## The house: slots, tiers and extensions

The house is built to be upgraded for the whole game, in three independent ways.

**Changed on 13 December 2026: it is built by hand.** A part of the house is not bought and swapped; the hero carries each big piece to it and puts it in place. So a part that can be built or mended is delivered in pieces, with a `slot_<n>` point for each, in the order they go in. Expansions stay fixed ones; furniture is to be placed freely.

The first house is working: `home/house_shack.glb`, one poor room of short logs, made from the trees' own paint by `tools/blender/build_shack.py` and run by `src/game/home/house.ts`.

| | |
|---|---|
| **Placing** | Carry a thing to where it goes and press `E` once: it is raised, pushed home and stays. No knocking in |
| **Steps** | Wall (6 logs), door (hang the old one), workbench (2 logs make a ladder), ladder (stand it at the hole), roof (6 spruce branches, carried up the ladder), fire (3 logs), bed (5 logs, 2 branches). Listed as data in `STEPS` in `house.ts`; any order the list allows |
| **Workbench** | `home/workbench.glb`, against the west wall. Tools come from here: the axe stands in its chopping block, and the hero starts without it. A step with `makes` turns what is laid on the bench into something to carry. Better benches, furniture and more tools are to grow from this |
| **Abandoned** | Tall grass, ivy, saplings and a broken fence (`home/yard.glb`). They do not change as the house is mended yet |
| **Branches** | A felled spruce gives three armfuls when its trunk is broken |
| **Parts** | Meshes are named by part (`north_*`, `south_*`, `east_*`, `west_*`, `roof_*`, `inside_*`), and what appears once built by its step (`patch1_*`, `bedding1_*`). `slot_<step>_<n>` points say where each thing goes. A part in the camera's way sinks, so there is no interior camera |
| **Kept** | In the browser's local storage. `?fresh` starts from the ruin. Cut trees and loose logs are not kept yet |

The tiers below are the earlier plan, and still hold for the pieces inside (door, hearth, bed).

### 1. The shell has tiers

The walls, floor and roof are one model per tier, made as a whole so it looks hand-built:

| Tier | Look |
|---|---|
| `t0` | Ruined: holes in the roof, leaning walls |
| `t1` | Weatherproof: patched roof, straight walls |
| `t2` | Comfortable: plastered, a chimney, shutters |
| `t3` and up | Later: larger, finer |

Files: `home/house_shell_t0.glb`, with its roof separate as `home/house_roof_t0.glb` so it can fade when the hero is inside.

### 2. The shell has slots, and each slot's piece has its own tiers

The shell marks where things go with named empty points. A piece is made once, on its own origin, and the game puts it on the point.

| Slot name in the model | Standard opening or footprint | Pieces |
|---|---|---|
| `slot_door_1` | 1.1 m wide, 2.1 m tall | `home/door_t0…` |
| `slot_window_1`, `_2` | 0.9 × 0.9 m, sill at 1.0 m | `home/window_t0…` |
| `slot_hearth_1` | 1.6 × 0.8 m against a wall | `home/hearth_t0…` |
| `slot_bed_1` | 1.0 × 2.0 m | `home/bed_t0…` |
| `slot_workbench_1` | 1.6 × 0.7 m | `home/workbench_t0…` |
| `slot_storage_1` | 1.0 × 0.6 m | `home/chest_t1…` |
| `slot_furniture_1…n` | 1.0 × 1.0 m | Table, stool, shelf, rug |

Every tier of the shell carries the same slot names in the same places, so upgrading the shell keeps everything that was in it. A larger shell may add slots; it never removes them.

Each tier has a cost and effects, in the catalog:

```json
{
  "id": "hearth",
  "kind": "slot piece",
  "slot": "hearth",
  "tiers": [
    { "model": "home/hearth_t0.glb" },
    { "model": "home/hearth_t1.glb", "cost": { "stone": 6, "wood": 2 }, "effects": ["unlock:cooking", "comfort:1"] },
    { "model": "home/hearth_t2.glb", "cost": { "stone": 12, "ore": 3 }, "effects": ["recipes:2", "comfort:2"] }
  ]
}
```

Effects come from a short fixed list (`unlock:…`, `storage:+n`, `comfort:+n`, `recipes:n`, `friends:+n`). **Comfort** adds up across the house and is what lets friends move in, which ties the look of the house to its progress.

### 3. The shell has places for extensions

Points named `ext_east`, `ext_north` and so on take a whole extra piece of building: a porch, a storeroom, a second room, a workshop. Each extension is its own small shell with its own slots. This is how the house gets bigger without remaking it.

### The yard works the same way

The ground around the house has slots too (fence, garden plot, well, woodshed), listed in the home layout file since there is no model to carry them.

**Not planned:** letting the player place walls freely. Slots and extensions give most of the feeling for a fraction of the work, and free placement of furniture can be added later on top of the same catalog.

## Characters and creatures

### Two-legged: one skeleton, shared clips

Everything that goes through Mixamo has the same bones. So clips are stored once, in **clip packs**, and any two-legged character can play them:

| Clip pack | Clips | Used by |
|---|---|---|
| `clips/everyday.glb` | `idle_calm walk_calm run gather chop hammer stir eat sit sleep talk` | Hero, friends |
| `clips/combat.glb` | `idle walk run attack1 attack2 attack3 block roll hit death` | Hero, armed friends |
| `clips/imp.glb` | `idle walk attack hit death` | Two-legged monsters |

A new friend is then a mesh and a line of data, with no animation work. A new clip reaches every character at once.

This needs proving on a second character before we rely on it: characters with very different proportions may need small corrections. It also needs a pipeline step that exports clips without a mesh (Claude).

### Everything else: body types moved by code

Mixamo cannot rig anything that is not a two-legged humanoid. For the rest, the game moves a plain unrigged model itself:

| Body type | Moves by | Good for | Art needed |
|---|---|---|---|
| `blob` | Squash, stretch and slide | Slime, mushroom creature | One mesh |
| `hopper` | Hops with a squash on landing | Rabbit, frog | One mesh |
| `flyer` | Bobs and flaps | Bird, bat, moth, wisp | Body and two wings |
| `swimmer` | Wiggles side to side | Fish | One mesh |
| `walker4` | Four legs stepping in turn | Boar, deer, wolf | Body, head, four legs, tail as separate parts |

One body type serves every creature of that shape. A catalog entry sets the model, size, speed, temper and when it is about:

```json
{
  "id": "rabbit",
  "kind": "creature",
  "body": "hopper",
  "model": "creatures/rabbit.glb",
  "temper": "skittish",
  "about": ["day"],
  "drops": { "meat": 1 }
}
```

- **Temper** is one of `passive`, `skittish`, `territorial`, `hostile`.
- **`about`** is `day`, `night` or both. Monsters that come out at night give a reason to fix the door and walls.

**Tried on 14 December 2026:** the horned rabbit has a real skeleton moved by code, and it works (see [horned-rabbit-model.md](horned-rabbit-model.md)). What follows was written before that.

**The weak point is four-legged animals.** `walker4` with separate rigid parts will look a little like a wooden toy at the joints. It suits the toon style, but a wolf or deer will not move as well as the hero. The alternatives are rigging each animal by hand in Blender, or finding an auto-rigging service that handles four legs; neither is tested. Until one is, the first creatures should be two-legged, blobs, hoppers and flyers.

## Layouts: where things go

Under `public/assets/layouts/`, one file per area. A layout has hand-placed things and scatter rules:

```json
{
  "id": "home",
  "place": [{ "thing": "house", "at": [0, 0], "turn": 90 }],
  "scatter": [
    { "things": { "tree_oak": 3, "tree_pine": 2 }, "count": 150, "denserNear": [0, 0], "keepClear": ["path", "yard"] },
    { "things": { "rock_m": 1, "bush_berry": 2 }, "count": 40 }
  ],
  "creatures": [
    { "thing": "rabbit", "count": 6, "about": ["day"] },
    { "thing": "slime", "count": 4, "about": ["night"], "notWithin": 15 }
  ]
}
```

Scatter uses a fixed seed, so the wood is the same every time. A new area, such as the land round the tower, is a new file.

## Keeping it fast

- **Copies are cheap, unique models are not.** The game draws all copies of one model in a single pass. The budget to watch is the number of different models and textures in view, about 40, not how many trees there are.
- **Far things get simpler.** Distant trees switch to a flat picture of themselves. The game makes that picture from the model; no extra art.
- **Textures:** one per model, 1024 px (2048 for the hero and the house shell).

## Keeping it looking like one game

Image-to-3D output varies from asset to asset, and that is the main risk to "very good looking".

- **One style reference:** a single sheet with the palette, how much detail, and three finished assets to match.
- **The game unifies what it can:** the same toon shading and outline on everything.
- **A line-up check:** before an asset is accepted, look at it in the game next to the hero and the house, from all sides. Claude will add a line-up view to the studio for this.
- **Backs and sides painted,** since the camera is free.

## Checking assets automatically

A command, `npm run check:assets`, that reads the catalog and every model and reports:

- a catalog entry whose file is missing (allowed, shown as "placeholder");
- a shell missing a slot name, or tiers whose slots don't match;
- a character missing a bone or a clip its pack needs;
- a model over its triangle budget, or the wrong size (a door that doesn't fit the doorway).

It runs without Blender, so either agent can run it after every change.

## What to build first (Claude)

| Step | What | Proves |
|---|---|---|
| 1 | Catalog loader, grey-box placeholders from `size`, the check command | Things appear from data alone |
| 2 | The home layout: scatter from rules, copies drawn cheaply, replacing today's hand-written trees | A whole area from one file |
| 3 | Slots and tiers on a grey-box house: upgrade the door and hearth with a key press | The upgrade model |
| 4 | Body types `blob`, `hopper`, `flyer` with tempers and day/night | Creatures from data |
| 5 | A clip pack played on a second two-legged character | Shared clips |

After step 3 Antigravity can deliver house pieces one at a time and see each appear in place.

## Open questions

| Question | Proposal |
|---|---|
| Whole shell per tier, or walls built from small panels | Whole shells. Panels reuse better but image-to-3D cannot make pieces that join cleanly, and a hand-built look matters more here |
| Who edits the catalog | Antigravity adds entries for the assets it makes; Claude owns the format and the rule numbers |
| Four-legged animals | Start without them; test `walker4` on one animal before committing to more |
| Free placement of furniture | Later, on top of the same catalog |
