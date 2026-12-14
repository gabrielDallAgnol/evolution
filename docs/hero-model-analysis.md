# Hero 3D Model Analysis & Clean Base Pipeline

Diagnostic audit of `public/assets/hero/hero_master.glb` (`12,092` verts / `16,838` tris) and `public/assets/armour/set_scavenger.glb` (`13,505` verts / `22,642` tris), plus the pipeline fixes and clean clothes-only base reference assets.

## 1. Defects Measured on Current Working Models

### Shoulder / Sleeve Seam Artifact (`hero_master.glb`)
Observed from the high-rear-quarter camera angle during idle/walk/run:
1. **Side-head UV island leaking onto shoulder tops (`66` triangles):** `39` triangles from `head_left` and `27` from `head_right` sit on the upward-facing top of both shoulders (`y ≈ 1.19 m`, `normal.y > 0.35`). They sample the narrow bottom collar/neck strip of the side-head UV islands (`v ≈ 1317`), stretching neck skin + dark collar ink straight across the top of the shoulder.
2. **Grazing-angle top-edge ink smear (`82` dark shoulder-top triangles):** Upward-facing shoulder triangles mapped to `front` (`85` tris) and `back` (`85` tris) have near-zero vertical UV span (down to `0.0048` UV/3D area ratio), stretching the 2D drawing's dark top-shoulder outline across the shoulder ridge.
3. **Sleeve-to-arm transition (`arm_left` / `arm_right`):** The left edge of each bare-arm UV strip holds a compressed vertical slice of sleeve cloth that streaks horizontally when the arm drops from T-pose.

### Other Measured Defects
| Finding | Model(s) | Measured Evidence | Cause |
|---|---|---|---|
| **3D sculpted bag & rope** | `hero_master.glb` | Waist extends to `±0.233 m` X and `+0.182 m` Z; coiled rope, hanging rope tail, and hip pouch are sculpted geometry in `Hero_Mesh` | Generated as one welded mesh from `hero_apose.png` |
| **Torn wrist-wrap stub & dark wrist cuff** | `hero_master.glb` | `310 / 1,675` wrist triangles sample dark wrist-wrap/border pixels; jagged geometry protrudes at the right wrist | `hands.py` cuts at `CUT = 0.047` right through the knotted cloth wrist wraps from `hero_apose.png` |
| **Plain background UV leaks** | `hero_master.glb` | `150` triangles (`52` front, `32` back, `24` arm_left, `21` side_right, `11` side_left, `10` head sides) sample plain `#5C4B3B` background | Insufficient bleed padding around UV islands |
| **Top-shoulder grazing stretch** | `set_scavenger.glb` / `build_tier.py` | Upward-facing shoulder/pauldron faces stretch silhouette ink across the top ridge | `paint()` projects only from 4 horizontal orthographic views with no upward-facing inset or ink-skipping bleed |
| **Flat 1-pixel hand shading** | `set_scavenger.glb` / `build_tier.py` | Grafted hands have uniform flat color | `swap_hands()` collapsed every hand UV loop to a single constant texel |

## 2. Analysis by Use Case

### Case A — Immediate Patch on Existing `hero_master.glb`
- **What it fixes:** Cleaned skin/hair/tunic/trousers/boots (`hero_atlas_clean_2048.png`), remapped the `66` shoulder-top triangles off `head_left`/`head_right` onto clean interior front/back tunic cloth, inset grazing shoulder-top dark-ink samples into clean tunic cloth, widened bleed across the `150` background-leaking triangles, and painted clean skin over the dark wrist-wrap border.
- **What still needs a new mesh:** Removing the bag/pouch and coiled/hanging rope cleanly requires regenerating the 3D shape without those sculpted protrusions.

### Case B — Clean Clothes-Only Base Hero (No Bag, No Rope, No Wrist Wraps)
- Ready-to-use reference art lives in `public/assets/reference/hero_clean/`:
  - `apose.png` (`1024 × 1024` clean front A-pose for image-to-3D)
  - `turnaround_4view.png` (orthographic 4-view turnaround, <0.7% height variance across all 4 views)
  - `front.png`, `back.png`, `left.png`, `right.png` (pre-sliced `1024 × 1024` views for `build_tier.py`)
  - `tools/blender/tiers/hero_clean.json` (pipeline config with no mask edits required)
- Build with the existing skeleton & clips:
  ```bash
  blender -b --factory-startup --python-exit-code 1 --python tools/blender/clean_views.py -- --name hero_clean
  # generate <project>/raw/hero_clean_shape_white.glb from apose.png / 4 views
  blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_tier.py -- --name hero_clean --bare-wrists --preview
  ```

### Case C — Upcoming Villager Clothes & Gear Tiers (`t1`–`t4`)
- Fixing `tools/blender/build_tier.py` and `tools/blender/hands.py` fixes all future bodies that share `Hero_Armature`:
  - **Shoulder-ridge protection:** side views no longer win upward-facing shoulder-ridge faces, and strongly upward-facing non-head faces (`normal.z > 0.62`) inset slightly downward into interior cloth instead of sampling the dark top-edge outline.
  - **Ink-safe bleed:** outline ink pixels (`value < 0.25`) are excluded from the outward bleed seed so black outlines never smear across stretched side/top seams.
  - **Bare-wrist fit (`--bare-wrists`):** supports `WRIST_FIT = 1.0` when a character has no wrist wraps hiding the cut seam.
  - **Preserved painted hand shading:** `swap_hands()` copies the hero's shaded hand UV region into the unused bottom-right margin of the `right` tile (keeping a single material compatible with `glbLoader.ts`), with safe fallback to single-texel skin sampling.
