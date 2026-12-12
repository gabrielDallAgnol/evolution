# Character animation pipeline (Blender 5.3)

Turns hand-painted character art into an animated `hero_master.glb` for a live 2.5D renderer, at zero cost. There are two routes, and both export the same contract: `mixamorig:*` bone names, the same 4 socket empties and the same 10 clip names (`idle walk run attack1 attack2 attack3 block roll jump hit`).

| Route | Input | Result | Status |
|---|---|---|---|
| **B. Image-to-3D + Mixamo** (target) | one A-pose image | smooth skinned 3D mesh with real mocap clips, which the engine toon-shades and outlines | **the chosen direction**; blocked on the A-pose image |
| **A. 2D cut-out** (stand-in) | part sheets (head, torso, limbs on transparent PNG) | flat painted quads rigidly pinned to bones, unlit, front view only | built; use it to test the engine's clip binding, not as final art. Rigid pins are exactly the "Pinocchio" look |

### In the engine

The engine loads `public/assets/hero/hero_master.glb` on start; copy a new `export/hero_master.glb` there to ship it. **Built-in Hero** switches back to the procedural rig, and you can still drop any GLB onto the studio (or use **Import .GLB**). `src/engine3d/glbLoader.ts` checks for all 10 pipeline clip names. If they're all there, the model follows `HeroController3D`:

| Controller state | Clip |
|---|---|
| `idle` / `walk` / `run` / `block` / `jump` / `hit` | same name |
| `attack`, combo step 0 / 1 / 2 | `attack1` / `attack2` / `attack3` |
| `dodge` | `roll` |

The weapons (sword, dagger, staff, with the slash-trail markers) and the shield move onto the GLB's `socket_right_hand` and `socket_left_forearm` empties while it's active (`src/engine3d/gearMount.ts`, offsets in `GLB_GEAR_MOUNTS`). Vest, hood and cloak are shaped for the procedural body and stay with it.

Each clip is posed at the controller's normalised time, so combo chaining, hitstop, timeline scrubbing and the stepped "Dead Cells · Crisp" mode all stay in sync. Clicking a clip chip plays that clip until the controller changes state.

- **Materials:** lit materials get the toon ramp and ink outline. Unlit ones (the cut-out rig) keep their painted pixels.
- **Sockets:** they're found and exposed as `importedGlb.sockets`, but the engine's weapons and shield aren't mounted on them yet.

## Route A: 2D cut-out rig (stand-in)

```bash
blender -b --factory-startup --python-exit-code 1 --python tools/blender/cutout/slice_sheet.py -- --sheet evolution-3d/art/hero_parts_front.png --out evolution-3d/art/parts_front
```

```bash
blender -b --factory-startup --python-exit-code 1 --python tools/blender/cutout/build_cutout_rig.py -- --preview
```

```bash
blender -b --factory-startup --python-exit-code 1 --python tools/blender/check_glb.py
```

- **`slice_sheet.py`** splits a part sheet into rows, then columns, along empty gaps. It writes `r<row>c<col>.png` crops plus `parts.json`. Sheets with real alpha keep it; opaque white sheets fall back to flood-filling the white from the edges.
- **`hero_front.json`** is the layout, and the only file you should need to tweak. For each part it sets:
  - the slice it uses (`img`) and the bone it rides (`bone`)
  - its draw layer (`z`)
  - named pivot points in crop pixels (`points`)
  - which point docks onto which point of the parent part (`attach`)
  - optional `keep`/`clip` rects to cut a slice (the pants are split into hips plus two thighs this way)
  Nudge a point by a few pixels and rebuild if a joint gaps or overlaps.
- **`build_cutout_rig.py`** lays out the parts, scales the doll to 1.65 m and builds the bones. It puts one quad per part in the XZ plane, 4 mm apart in depth, with materials that export as `KHR_materials_unlit` + alpha `MASK`. Then it adds the sockets, bakes the clips onto NLA tracks and exports `export/hero_master.glb` plus `hero_cutout.blend`. With `--preview` it also writes `export/previews/cutout_clips.png` (6 frames of each clip).
- **`clips.py`** holds the hand-keyed 2D clips. Angles are counter-clockwise as seen on screen, and the hero faces viewer-right. Loops: idle, walk, run, block.

Limits of the cut-out route:
- **Front view only.** Mirror the model on X to face left. Turning around needs the back sheet (`hero_parts_back.png`) as a second set of parts.
- **Fixed draw order.** In poses like the upside-down part of the roll, some parts end up hidden behind the body.

## Route B: image-to-3D + Mixamo

```mermaid
flowchart LR
    A["A-pose image"] --> B["Image-to-3D<br/>(Hunyuan3D 2 / Tripo / Meshy)"]
    B --> C["prep_for_mixamo.py<br/>1.65 m, one mesh, FBX"]
    C --> R["rig_for_mixamo.py<br/>mixamorig skeleton, T-pose"]
    R --> D["Mixamo (pre-rigged upload)<br/>+ 10 clips"]
    D --> E["assemble_master.py<br/>NLA clips, sockets, GLB"]
    E --> F["check_glb.py"]
    F --> G["hero_master.glb → Three.js"]
```

The scripts live in [`tools/blender/`](../tools/blender). They work headless from a terminal or through Blender MCP, and they need no viewport.

## Working folder

The scripts default to `evolution-3d/` at the repo root, which git ignores because the files are large binaries. Use `--project <dir>` or the `EVOLUTION_3D_DIR` environment variable to point them somewhere else.

```text
evolution-3d/
├── raw/hero_apose.glb          # from the image-to-3D tool
├── raw/hero_for_mixamo.fbx     # written by Checkpoint 1
├── raw/hero_rigged_for_mixamo.fbx  # written by Checkpoint 1b
├── mixamo/<clip>.fbx           # 10 Mixamo downloads
└── export/
    ├── hero_master.glb         # written by Checkpoint 2
    ├── hero_master.report.json # tris, bones, sockets, clip ranges
    └── previews/*.png          # with --preview
```

## Step 1: Base mesh

The A-pose (front view, arms ~45°, no gear, white background) is `public/assets/reference/hero_apose.png`; copy it to `evolution-3d/raw/hero_apose.png`.

**Shape (Hunyuan3D 2, free).** The `tencent/Hunyuan3D-2` Space has a public Gradio API (`/upload`, then `/call/shape_generation`). Shape-only takes ~8 s of GPU and works without an account. Save the result as `raw/hero_shape_white.glb`.

**Texture.** `/call/generation_all` (shape + texture) runs out of the anonymous ZeroGPU quota. Either run it signed in on the Space page and save the textured file as `raw/hero_apose.glb`, or project the A-pose image on in Blender:

```bash
blender -b --factory-startup --python-exit-code 1 --python tools/blender/project_texture.py -- --preview
```

`project_texture.py` maps the image's silhouette box onto the mesh's front box and gives every face planar UVs from the front. It trims the anti-aliased edge and bleeds colour outward, and it paints back-facing head faces with a band of the hair, so there's no face on the back of the head. Front: exact. Sides: stretched. Back: shirt and pants colours carried through. Good enough for rigging and toon-shaded play.

## Step 2: Checkpoint 1, prep for Mixamo

```bash
blender -b --factory-startup --python-exit-code 1 --python tools/blender/prep_for_mixamo.py -- --preview
```

What it does:
- Imports the GLB and prints every object, its triangle count and the materials.
- Bakes parent transforms, drops empties and armatures, and joins everything into `Hero_Mesh`.
- Welds duplicate vertices. Image-to-3D GLBs are often triangle soup, which decimation shreds and Mixamo can't skin. Also clears imported custom normals.
- Scales the mesh to **1.65 m** tall, centres it on X/Y, puts the feet at Z=0 and applies all transforms.
- Decimates down to ~14k triangles if the mesh has more than 22k.
- Saves GLB-embedded textures to `raw/textures/` (the FBX exporter only embeds files on disk), packs them and exports `raw/hero_for_mixamo.fbx` with `path_mode='COPY'` and `embed_textures=True`.

Check `export/previews/apose.png`: the hero should face the camera (Blender's −Y). If it doesn't, rerun with `--rotate-z 180` (or 90 / −90).

## Step 2b: Checkpoint 1b, rig in Blender

Mixamo's auto-rigger fails on the current hero ("Unknown error while generating motion", even with the No Fingers skeleton), most likely because the A-pose arms hang ~2 cm from the torso. Mixamo skips the auto-rigger for an upload that already has a skeleton with Mixamo bone names, so we rig it ourselves:

```bash
blender -b --factory-startup --python-exit-code 1 --python tools/blender/rig_for_mixamo.py -- --preview
```

- Builds a 22-bone `mixamorig:*` skeleton (hips, 3 spine, neck, head, shoulder/arm/forearm/hand, upleg/leg/foot/toe) at joint positions measured from the mesh (`CENTRE` / `SIDE` tables, scaled to the mesh height; edit them for a different body).
- Skins with Blender's automatic weights and fails if more than 1% of vertices stay unweighted.
- Straightens the arms horizontal, applies that to the mesh and makes it the rest pose, so the bind pose is the T-pose Mixamo expects.
- Exports `raw/hero_rigged_for_mixamo.fbx`. With `--preview` it renders the T-pose and a strong test pose (`rig_tpose.png`, `rig_testpose*.png`) to judge the weights.

## Step 3: Mixamo

Upload `hero_rigged_for_mixamo.fbx` at mixamo.com. Mixamo shows a Review step instead of the markers; press Next. (If you use the auto-rigger on `hero_for_mixamo.fbx` instead, place the chin, wrists, elbows, knees and groin markers with symmetry on.) Download each clip as **FBX Binary, 30 fps, Keyframe Reduction: none** into `evolution-3d/mixamo/`. Downloads land in `~/Downloads` under the animation's title, so rename each one before the next (several share a title).

| File | Mixamo animation (description) | Skin | In place |
|---|---|---|---|
| `idle.fbx` | Sword And Shield Idle | **With skin** | n/a |
| `walk.fbx` | Sword And Shield Walk | without | on |
| `run.fbx` | Sword And Shield Run | without | on |
| `attack1.fbx` | Sword And Shield Slash (Downward Slash) | without | n/a |
| `attack2.fbx` | Sword And Shield Slash (Cross Slash) | without | n/a |
| `attack3.fbx` | Sword And Shield Slash (Power Slash) | without | n/a |
| `block.fbx` | Sword And Shield Block Idle | without | n/a |
| `roll.fbx` | Quick Roll To Run (Quick Roll Evade To Run) | without | none offered; `assemble_master.py` removes the 4.2 m drift |
| `jump.fbx` | Sword And Shield Jump (Jump From Idle) | without | n/a |
| `hit.fbx` | Sword And Shield Impact (Unblocked Impact) | without | n/a |

Only `idle.fbx` is required. Missing clips are skipped with a warning.

## Step 4: Checkpoint 2, assemble and export

```bash
blender -b --factory-startup --python-exit-code 1 --python tools/blender/assemble_master.py -- --preview
```

```bash
blender -b --factory-startup --python-exit-code 1 --python tools/blender/check_glb.py
```

`assemble_master.py`:
- Imports `idle.fbx` as `Hero_Armature` + `Hero_Mesh`, with its action renamed to `idle`.
- Imports each other clip, renames its action after the file, sets a fake user and deletes the temporary rig.
- **Root drift guard** for `walk`, `run`, `roll` and `jump`: finds which hips location channels are horizontal in world space and removes their *net* drift (a linear ramp from the first key to the last). Sway and vertical bounce stay. `--zero-root` flattens those channels completely instead.
- Puts one NLA track per clip on `Hero_Armature`.
- Adds bone-parented sockets: `socket_right_hand` → RightHand, `socket_left_forearm` → LeftForeArm, `socket_back_cape` → Spine2, `socket_head` → Head.
- Sets Principled BSDF to roughness 0.85 / metallic 0 wherever those inputs aren't texture-driven, so the cel shader gets clean diffuse. `--keep-materials` skips this.
- Exports `export/hero_master.glb` (GLB, +Y up, `export_apply=False`, `export_animation_mode='NLA_TRACKS'`) and writes `hero_master.report.json`.
- With `--preview`, renders `idle`, `run` at mid-stride and `attack1` at mid-slash.

`check_glb.py` re-imports the GLB into an empty scene and fails (exit 1) if a clip or socket is missing, or if an in-place clip ends more than 2 cm from where it started.

## Running it through Blender MCP

Install `ahujasid/blender-mcp` (add-on in Blender plus the MCP server in Claude), connect, then ask Claude to run:

```python
import runpy, sys
sys.argv = ["blender", "--", "--project", "/Users/<you>/Projects/evolution/evolution-3d", "--preview"]
runpy.run_path("/Users/<you>/Projects/evolution/tools/blender/prep_for_mixamo.py", run_name="__main__")
```

Over MCP, Claude can take viewport screenshots to check the facing direction and the poses in place of `--preview`.

## Differences from the original plan (Blender 4.2 → 5.3)

- **`action.fcurves` is gone** (layered actions since 4.4, legacy API removed in 5.0). The scripts reach F-curves through `bpy_extras.anim_utils.action_get_channelbag_for_slot`.
- **`export_nla_strips=True` is replaced** by `export_animation_mode='NLA_TRACKS'`.
- **Leaf bones are kept on import** (`ignore_leaf_bones=False`). Dropping them can delete a hand or head bone on a short chain, and then its socket has nothing to attach to.
- **"Zero the hips X/Y" was wrong for Mixamo.** The hips bone points up, so in local space its *Y* is world up and *X/Z* are horizontal. Hard-zeroing also kills hip sway, so the default removes only net drift.
- **Grease Pencil Line Art changed in 4.3** (GPv3: `GreasePencilLineartModifier`). The Checkpoint 3 outline needs rewriting for that API.

## Not built yet: Checkpoint 3, sprite + normal-map bake

The plan: orthographic camera at a 30° pitch, transparent film, Eevee, 160×160 (or 256×256) frames. Render every 2nd frame (15 fps) at the yaw angles `-45°, +45°, -135°, +135°`, with an albedo pass (cel diffuse + ink line) and a camera-space normal pass (view-space XYZ [−1,1] → RGB [0,1]). Stitch each into `export/sprites/<clip>_albedo.png` / `<clip>_normal.png` plus a `manifest.json` (frame size, fps, clip bounds).

## New hands (`--hands`)

Image-to-3D gives hands as one fused lump. `assemble_master.py --hands` cuts them off just past the wrist and grafts on a modelled hand with five fingers, each on its own chain of bones (`tools/blender/hands.py`). The character must be in a T-pose with something at the wrists to hide the join; the hero has cloth wraps.

```bash
blender -b --factory-startup --python-exit-code 1 --python tools/blender/assemble_master.py -- --hands
```

- **The hand** is the stylized hand from Blender Studio's Human Base Meshes bundle (CC0), kept as `tools/blender/assets/hand_stylized.json`. To take it from the bundle again, download the bundle from download.blender.org and run `extract_hand_base.py` on its `.blend`.
- **Fit:** the constants at the top of `hands.py` set the hand's length, how much thicker and wider it is than the source, and the arm radius its wrist flares out to. Lengths are for a 1.65 m character and scale with height.
- **Joints and weights** are derived from the regions the source hand is divided into, so a different hand mesh needs its regions listed in `FINGER_SETS`.

The hero in `public/assets/hero/` is built this way.

## Other characters (enemies, family, NPCs)

Every script takes `--name` (default `hero`). Another name keeps its files apart from the hero's:

| | Hero | `--name husk` |
|---|---|---|
| Inputs | `raw/hero_apose.png`, `raw/hero_shape_white.glb` | `raw/husk_apose.png`, `raw/husk_shape_white.glb` |
| Mixamo clips | `mixamo/<clip>.fbx` | `mixamo/husk/<clip>.fbx` |
| Output | `export/hero_master.glb` | `export/husk_master.glb` |
| Previews | `export/previews/` | `export/previews/husk/` |

```bash
blender -b --factory-startup --python-exit-code 1 --python tools/blender/prep_for_mixamo.py -- --name husk --height 1.4
blender -b --factory-startup --python-exit-code 1 --python tools/blender/assemble_master.py -- --name husk
blender -b --factory-startup --python-exit-code 1 --python tools/blender/check_glb.py -- --name husk
```

- **Clips:** every `<clip>.fbx` in the character's Mixamo folder is assembled, named after its file, with `idle` (downloaded With Skin) first. `--clips idle,walk,attack` makes those required, so a missing one is reported. The same holds for the hero: drop `cast.fbx` into `mixamo/` and it is added after the 10 standard clips.
- **In place:** clips named `walk`, `run`, `roll` or `jump` get their root drift removed.
- **Height:** `--height` sets the size in metres (the hero is 1.65).
- **Rigging:** Mixamo's auto-rigger only takes two-legged humanoids. `rig_for_mixamo.py` places its joints for the hero's proportions, scaled to the mesh height; for a very different body, use Mixamo's own auto-rigger or adjust `JOINTS`.
- **Shipping:** copy `export/<name>_master.glb` to the path the game loads, as listed in [demo-plan.md](demo-plan.md) (for example `public/assets/enemies/husk.glb`).

## Testing without real art

```bash
blender -b --factory-startup --python tools/blender/tests/make_fixtures.py -- --project /tmp/e3d
```

This writes a stand-in mesh and 10 fake mixamorig clips (walk and run drift 0.8 m on purpose), so both checkpoints and `check_glb.py` can run end to end. Add `--name husk` for a second character with an enemy's clips (`idle walk attack hit death`).
