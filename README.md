# evolution

Dark-fantasy 2.5D character pipeline: hand-painted art → one animated `hero_master.glb` (10 clips, 4 equipment sockets) for a Three.js renderer. It goes either through a 2D cut-out rig built from part sheets, or through image-to-3D + Mixamo.

- **Game** (`src/game/`): *The Spire*, a third-person game about rebuilding a home beside a tower (`npm install`, then `npm run dev`). Concept in [`docs/concept.md`](docs/concept.md), demo scope and asset list in [`docs/demo-plan.md`](docs/demo-plan.md), how assets are reused and upgraded in [`docs/asset-system.md`](docs/asset-system.md), the hero, tools and armour in [`docs/hero-spec.md`](docs/hero-spec.md)
- **Character studio** (`src/main.ts`, at `/?studio`): the Vite + Three.js 2.5D cel-shaded studio for checking assets
  - `src/engine3d/`: skinned 3D hero, toon + ink-outline shader, Verlet cape, combat controller, FX
  - `src/engine3d/glbLoader.ts`: drag-and-drop `.glb` import. Pipeline GLBs (the 10 clip names below) follow the controller: WASD walk/run, 3-hit combo → `attack1..3`, roll → `roll`, block, jump, hit
  - `src/engine/`: the earlier 2D cut-out (paper-doll) studio
- [`docs/blender-pipeline.md`](docs/blender-pipeline.md): how to make `hero_master.glb` (Blender + Mixamo) for the engine
- [`tools/blender/`](tools/blender): Blender 5.3 scripts (headless or through Blender MCP)
  - `prep_for_mixamo.py`: Checkpoint 1, clean and normalize the generated mesh, export FBX for Mixamo
  - `assemble_master.py`: Checkpoint 2, merge the Mixamo clips, add equipment sockets, export GLB
  - `check_glb.py`: re-import the GLB and fail on missing clips/sockets or root drift
  - `tests/make_fixtures.py`: stand-in assets for testing without real art
  - `cutout/`: 2D cut-out route (`slice_sheet.py`, `hero_front.json` layout, `clips.py`, `build_cutout_rig.py`)

Quick start (cut-out route; the part sheets go in `evolution-3d/art/`):

```bash
blender -b --factory-startup --python-exit-code 1 --python tools/blender/cutout/build_cutout_rig.py -- --preview
```

On macOS, `blender` is `/Applications/Blender.app/Contents/MacOS/Blender`.
