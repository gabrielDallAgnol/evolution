# Tree & Woodcutting Concept Assets

This branch (`tree-concepts`) holds hand-painted dark-fantasy tree variations, stumps, felled logs, and sapling concepts styled directly after `public/assets/reference/hero_apose.png`, formatted on pure white as **1024×1024 standalone PNGs** ready for 2D→3D generation (Meshy / Tripo3D / Hunyuan3D) and Blender assembly.

All files live under `public/assets/reference/land/trees/`:

## Standing Tree Variations

| Asset | Front View (1024×1024) | Alternate 90° Side/Back View | Target Runtime GLB (`docs/demo-plan.md`) | Role / Chop Balance |
|---|---|---|---|---|
| **Oak Variant A** | `tree_oak_a_front.png` | `tree_oak_a_alt.png` | `public/assets/land/tree_oak_a.glb` | Sturdy gnarled broadleaf around Home (4 chops → 3 wood) |
| **Oak Variant B** | `tree_oak_b_front.png` | `tree_oak_b_alt.png` | `public/assets/land/tree_oak_b.glb` | Leaning forked broadleaf with sunlit olive/russet crown (4 chops → 3 wood) |
| **Pine Variant A** | `tree_pine_a_front.png` | `tree_pine_a_alt.png` | `public/assets/land/tree_pine_a.glb` | Tall 4-tier spruce for vertical forest contrast (3 chops → 3 wood) |
| **Pine Variant B** | `tree_pine_b_front.png` | `tree_pine_b_alt.png` | `public/assets/land/tree_pine_b.glb` | Wind-swept older pine with exposed reddish lower trunk (3 chops → 3 wood) |
| **Birch / Pale Ash** | `tree_birch_a_front.png` | *(pending quota reset)* | `public/assets/land/tree_birch_a.glb` | Slender pale-barked grove accent along path (2 chops → 2 wood) |
| **Dead Spire Snag** | `tree_dead_a_front.png` | *(pending quota reset)* | `public/assets/land/tree_dead_a.glb` | Gnarled leafless dark snag near the Spire (2 chops → dry wood) |

## Cut States: Stumps, Logs & Regrowth

| Asset | Standalone PNG (1024×1024) | Target Runtime GLB | Notes |
|---|---|---|---|
| **Oak Stump** | `stump_oak.png` | `public/assets/land/stump_oak.glb` | Gnarled flared roots, mossy bark, pale heartwood rings (`y = 0..0.65 m`) |
| **Pine Stump** | `stump_pine.png` | `public/assets/land/stump_pine.glb` | Reddish plated bark, amber resin flecks, axe-split bevel |
| **Birch Stump** | `stump_birch.png` | `public/assets/land/stump_birch.glb` | Slender pale streaked bark, crisp cut cap |
| **Felled Oak Log** | `log_oak.png` | `public/assets/land/log_oak.glb` | Heavy hardwood log sized for Wren's two-handed `carry` pose (`~0.62 m` long) |
| **Felled Birch Log** | `log_birch.png` | `public/assets/land/log_birch.glb` | Slender pale-barked felled log |
| **Regrowing Sapling** | `tree_sapling.png` | `public/assets/land/tree_sapling.glb` | Young sprouting oak stage for stump regrowth |

## Reference Sheets (`sheets/`)
- `sheets/oak_variations.png` — Oak A & B front views
- `sheets/pine_variations.png` — Pine A & B front views
- `sheets/birch_and_dead.png` — Birch & Dead Snag front views
- `sheets/oak_pine_alt.png` — 90° side/back views for Oak A/B & Pine A/B
- `sheets/cut_states_kit.png` — All 6 woodcutting props (3 stumps, 2 logs, sapling)

## How the models are made
`tools/blender/build_trees.py` builds every file in `public/assets/land/` from these drawings. Leaf
clumps, bark and cut wood are the drawings' own paint:

```
/Applications/Blender.app/Contents/MacOS/Blender -b --python tools/blender/build_trees.py
```

- **Scale:** grounded at `y = 0`, `+Y` up, 1 unit = 1 m (trees 5-7 m against the 1.65 m hero).
- **Tree:** `stump` (up to the cut at `y = 0.65`), and `upper` pivoted at the cut, holding `trunk` and `leaves`.
- **Leaves:** cards the game turns to face the camera about `_CENTER` (see `addForestShader` in `src/game/world/forest.ts`).

## Cutting (`src/game/home/woodcutting.ts`)
Any swing that meets wood does damage: axe 1, sword 0.5, pick and hammer 0.34, bare hands 0.2. An oak
takes 4, a pine 3, a birch or dead tree 2. It falls whole; hitting the trunk breaks it into two or three
timbers, and each timber splits into two logs to carry.
