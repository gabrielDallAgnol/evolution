# Hero Gear Concepts & Modular 2D→3D Assembly Guide

This branch (`gear-concepts`) contains four progression-tier gear concepts for Wren styled after `public/assets/reference/hero_apose.png`, split into:

1. **Full front & back turnarounds** + **1024×1024 square `front.png` / `back.png` views** ready for multi-view 2D→3D generation (Meshy / Tripo3D / Hunyuan3D).
2. **Isolated modular part sheets** + **24 standalone 1024×1024 piece PNGs** (`parts/*.png`) so individual helmets, chests, pauldrons, packs, shields, and swords can be generated and swapped independently.
3. **Playable 3D gear sets** (`src/game/gearSets.ts`, switchable in-game via `T`, `1`–`5`, or the top-right HUD pills) with **automatic `.glb` override loading** in `src/game/equipment.ts`.
4. **Blender extraction & weight-transfer helper** (`tools/blender/extract_gear_parts.py`) to transfer `hero_master.glb`'s exact 53-bone Mixamo joints onto either whole armored 2D→3D meshes or sliced anatomical regions (`head`, `chest`, `shoulders`, `forearms`, `legs`, `shins`).

---

## Asset Directory Layout

All reference assets live under `public/assets/reference/gear/`:

| Tier | Folder | Full Turnaround & Multi-View | Isolated 1024×1024 Part PNGs (`parts/`) |
|---|---|---|---|
| **T1 — Patchwork Scavenger** | `t1_scavenger/` | `turnaround.png`, `front.png`, `back.png`, `parts_sheet.png` | `chest_vest.png`, `shoulders_pauldron.png`, `back_pack.png`, `forearms_bracer.png`, `shield_buckler.png`, `tool_axe.png` |
| **T2 — Woodsman Leather** | `t2_woodsman/` | `turnaround.png`, `front.png`, `back.png`, `parts_sheet.png` | `back_hood_cloak.png`, `chest_cuirass.png`, `shoulders_pauldron.png`, `forearms_bracer.png`, `shield_oak_round.png`, `weapon_sword.png` |
| **T3 — Spire Iron Plate** | `t3_spire_iron/` | `turnaround.png`, `front.png`, `back.png`, `parts_sheet.png` | `head_nasal_helm.png`, `chest_breastplate.png`, `shoulders_pauldron_cape.png`, `shins_greave.png`, `shield_heater.png`, `weapon_sword.png` |
| **T4 — Relic Warden** | `t4_relic_warden/` | `turnaround.png`, `front.png`, `back.png`, `parts_sheet.png` | `head_warden_helm.png`, `chest_rune_cuirass.png`, `shoulders_pauldron.png`, `shins_greave.png`, `shield_bell.png`, `weapon_relic_sword.png` |

---

## 2D→3D Assembly Workflows (Sharing `hero_master.glb`'s Joints)

Because `Equipment.wearSoft()` binds any skinned `.glb` directly to `hero_master.glb`'s Mixamo skeleton by bone name, you do **not** need to re-download Mixamo clips for new gear.

### Workflow A — Whole-Set 2D→3D Swap (Fastest 1:1)
1. Upload `public/assets/reference/gear/<tier>/front.png` + `back.png` to your multi-view 2D→3D generator.
2. Skin the exported `.glb` to `hero_master.glb`'s exact Mixamo joints:
   ```bash
   blender -b --factory-startup --python-exit-code 1 \
     --python tools/blender/extract_gear_parts.py -- \
     --source evolution-3d/raw/t3_spire_iron.glb \
     --region full \
     --out public/assets/armour/set_spire_iron.glb
   ```
3. Run `npm run check:assets` and press `4` (or `T`) in-game — `Equipment` automatically loads `public/assets/armour/set_<tierId>.glb` (`set_scavenger.glb`, `set_woodsman.glb`, `set_spire_iron.glb`, `set_relic_warden.glb`).

### Workflow B — Modular Region Extraction (Head / Chest / Pauldrons / Legs)
1. Either generate a single isolated part from `parts/<piece>.png` OR extract a region straight out of a full-body 2D→3D armored character:
   ```bash
   blender -b --factory-startup --python-exit-code 1 \
     --python tools/blender/extract_gear_parts.py -- \
     --source evolution-3d/raw/t4_relic_warden.glb \
     --region chest \
     --out public/assets/armour/t4_relic_cuirass.glb
   ```
2. Drop the resulting `.glb` at `public/assets/armour/<wearable_id>.glb` (matching the wearable IDs in `src/game/gearSets.ts`, e.g. `t3_iron_helm.glb`, `t3_steel_breastplate.glb`, `t4_warden_helm.glb`, `t4_relic_cuirass.glb`).
3. The game automatically swaps each present `.glb` over its procedural counterpart (`wearSoft()` for skinned pieces, `wear()` for rigid pieces).
