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
  - `apose.png` (`1024 × 1024` clean front A-pose)
  - `turnaround_4view.png` (orthographic 4-view turnaround, <0.7% height variance across all 4 views)
  - `front.png`, `back.png`, `left.png`, `right.png` (pre-sliced `1024 × 1024` views for `build_tier.py`)
- Side views follow the same rule as the gear tiers: `left.png` is the character's left side with the
  character facing the picture's left edge, `right.png` the right side facing the right edge. (They were
  first committed the other way round and have been swapped.)
- The drawings are used as drawn; there is no paint-out step. Build with the existing skeleton & clips:
  ```bash
  for v in front back left right; do cp public/assets/reference/hero_clean/$v.png evolution-3d/raw/hero_clean_$v.png; done
  tools/image_to_3d.sh hero_clean 1234 384 "front back left right"
  blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_tier.py -- --name hero_clean --bare-wrists --preview
  ```
- The game uses it as the hero's body when no gear is on (`BASE_BODY` in `src/game/hero/equipment.ts`), in
  place of the body in `hero_master.glb`, which still carries the skeleton, the clips and the sockets.

### Case C — Upcoming Villager Clothes & Gear Tiers (`t1`–`t4`)
- `tools/blender/build_tier.py` and `tools/blender/hands.py` serve every body that shares `Hero_Armature`:
  - **Blended paint:** each point of the surface mixes the drawings that look at it squarely and are not
    hidden from it, onto a texture of the body's own; a surface no drawing looks at better than at a
    glance (the top of a shoulder, the inside of an arm) takes its colour from the surface around it.
    This replaces the per-triangle paint, and with it the shoulder-ridge and ink-bleed patches that
    were written for that painter: a grazing surface is no longer painted from a drawing's edge at all.
  - **Bare-wrist join (`--bare-wrists`):** the hero's hand comes as a closed piece whose stub sits
    inside the arm's open end, which a wrist wrap hides and a bare arm does not. With this flag:
    - the hand gets back the wrist it was modelled with. When the hands were put on the hero their
      wrist ends were widened to the hero's arm (8.8 x 7.4 cm on the left, 8.6 x 9.4 on the right)
      to close the join under its wraps; as modelled the wrist is 5.4 x 5.2 cm. Left widened on a
      bare arm it is a club: a wrist as thick as the forearm with a slim hand after it;
    - the arm is cut at its real wrist, 1.4 cm past the joint. The cut a wrap hides is 4.7 cm past
      it, which on a bare arm leaves the heel of the drawn hand on the arm and the new hand's
      wrist after it: two wrists in a row;
    - neither thing that meets has a wrist worth keeping: a drawn forearm is a round tube to its
      end (7.7 x 7.0 cm on the clean hero) and the modelled hand ends in a round stub narrower
      than its own fingers. So the wrist is sized from the palm it leads into: four fifths of the
      palm's width, and oval (6.8 x 6.5 cm here, from a palm 8.5 cm wide). The forearm slims into
      it over its last 15 cm, as a real one does, and comes over to the hand's line as it goes
      (the hand stays on its own bones); the hand widens to it over its first 4.5 cm; and the two
      are bridged into one closed skin;
    - arm and hand follow the bones by one rule across the wrist (forearm to hand by position
      along the arm; the fingers' bones only take up their share 4.5 cm past the rim), so the join
      does not pull apart when the wrist or the thumb moves;
    - the directions the hand's surface faced in the hero's file are cleared and worked out afresh,
      so light falls the same either side of the join;
    - the forearm's drawn shading eases into the forearm's own skin colour over its last 7 cm, and
      the hand's painting is brought to exactly that colour at its rim.
  - **Painted hands:** `swap_hands()` copies the hero's painted hand UV block into a strip along the top
    of the body's texture (one material, as `glbLoader.ts` needs), tinted to the body's own skin colour,
    with a flat skin swatch as the fallback when the hero's hands are not painted.

How to check a body once it is built (the report, the lab, the gates) is in `docs/character-checks.md`.
