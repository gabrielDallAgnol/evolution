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

## 3D Export Contract for Cuttable Trees
- **Budget:** `≤ 3,000` triangles per tree (`≤ 1,000` for stumps/logs), one 1024 px base-color texture, matte Principled BSDF (toon ramp + ink outlines are applied by the engine).
- **Origin & Scale:** Grounded at `y = 0`, `+Y` up, 1 unit = 1 m (full trees ~5–8 m tall against the 1.65 m hero; stumps ~0.65 m tall).
- **Cut Split:** Export cuttable trees either with named child meshes `stump` (`y = 0..0.65 m`) and `upper` (pivoted at `(0, 0.65, 0)`) or paired with a matching `stump_<species>.glb` so the trunk can wobble on each chop and tip cleanly when felled.
