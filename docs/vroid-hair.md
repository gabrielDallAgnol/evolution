# The hero's hair from VRoid Studio

Since 18 December 2026 the hero's hair is ready-made anime hair from VRoid Studio, fitted to hero_base's bald head and
coloured as his in the game. `?hair=<style>` picks another file.

## Why VRoid

Hair from the 3D generator (a drawing made into a solid) comes as one shell: the locks are only shading, and close up
it reads as a helmet. Genshin-like hair needs what the generator cannot make: separate locks, UVs running down each,
a painted band of shine, and smooth normals for the toon light. VRoid Studio (free, by pixiv) makes exactly that, from
presets that can be restyled. VRoid's guidelines allow its preset items to be used and sold commercially unless an item
shows its own terms; check each one.

## The first one: `vroid_male`

VRoid's own male hair sample (`HairSample_Male.vrm`, CC0 by the VRoid Project, as its file's own metadata says too;
from https://opengameart.org/content/vroid-studio-cc0-models). 114 locks, 9,196 triangles, a 512 x 1024 colour
texture and a shine texture, and 24 hair joints. The files kept out of git are in `evolution-3d/vroid/`.

```bash
cp evolution-3d/vroid/hairsample_male/HairSample_Male.vrm scratch/vroid/vroid_male.glb   # a .vrm is glTF
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/blender/fit_vrm_hair.py -- \
  public/assets/armour/set_hero_base.glb scratch/vroid/vroid_male.glb public/assets/hero/hair/hero_base_vroid_male.glb scratch/vroid/vroid_male
```

It writes the hair (`.glb`), the head under it (`.json`) and five pictures of the hair on the bald body.

## How it is fitted (`tools/blender/fit_vrm_hair.py`)

- **Turned round:** a VRM 0.x model faces +y in Blender; the hero faces -y.
- **Sized:** VRoid's head above the nose (the cranium the hair sits on) is matched to the body's, axis by axis
  (0.97, 1.01, 1.01 for hero_base).
- **Out of the head:** hero_base's skull is fuller low at the back than VRoid's (points up to 39 mm inside it).
  *Tried and dropped:* pushing each point to the scalp on its own flattened the layers of locks onto one shell, which
  showed as shards at the back. *What works:* one push for each direction from the head's centre (36 x 18), the most any
  point there needs, widened a little, so the layers move together and keep their order. The back stands a little
  further out for it.
- **The shine** is only in the VRM extension (`F00_000_Hair_00_spe`): Blender's glTF reader leaves it out, so the
  script reads it from the file's buffer and writes it as the emissive map.
- **Per point, as the colour:** g, how free to move: its weight on VRoid's hair joints (0 where it is bound to the head).

## In the game (`src/game/hero/heroHairMesh.ts`)

- **Colour:** the texture's light and dark are kept as a pattern and coloured with the hero's hair colour (root, tip
  and shine, from `public/assets/palettes.json`, as chosen on the creation screen: docs/character-creation.md), so any VRoid hair becomes his colour; the shine texture is laid on; tips are cut by alpha; both sides of a
  lock are drawn; VRoid's normals are kept. The same ink line as the body's.
- **Movement:** two springs (3.1 Hz and 1.7 Hz) mixed from lock to lock, the head's turn, gravity and a light breeze,
  scaled by `MOVE`. The owner asked for 40% less than the springs give, so `MOVE = 0.6`: 2.7 cm at most in a run,
  0.9 cm after a stop, 3.3 cm in a quick turn (`npm run play -- run=scripts/runs/hair-mesh.js size=700x700`).
  `__HAIRMESH__().freedom` goes from still (0) to that (1). VRoid's spring bones are not used yet.

- **Ink line (19 December 2026):** `attachInkOutline` now accepts `{ alphaCutMap: pattern, alphaTest: 0.5 }` (copying
  UVs onto the outline geometry and discarding transparent tip pixels while keeping solid ink colour), with thickness
  `0.0028` and `depthPush = 0.035`. Previously the un-alpha-tested outline drew black V-shapes past transparent tips,
  a black spike across the cheek, and black speckles where inner locks' 4.8 mm hulls poked through outer locks.

## Not done yet

- Each lock on its own chain of VRoid's spring bones, in place of the two shared springs.
- The shine reads faintly.
- Hair styled in VRoid Studio itself, for the hero (the sample is VRoid's).
