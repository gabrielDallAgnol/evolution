# The fish

`public/assets/creatures/fish.glb`, a river trout built 14 December 2026 from the drawings in `public/assets/reference/fish/`. Five live in the pool west of the house, moved by `src/game/creatures/fish.ts`. See them at http://localhost:5173/?water, or one alone in a tank at `?creature=fish`.

| | |
|---|---|
| Size | 34 cm long at scale 1, 16 cm from fin to fin. The five are 0.82 to 1.25 of that |
| Triangles | 5,000 and 644 for the eyes. One 1024 texture |
| Bones | 7: `chest` (the root), `head`, `hips`, `tail`, `fluke`, and a `fin` each side |

## Building it again

```bash
for v in front back left right; do cp public/assets/reference/fish/$v.png evolution-3d/raw/fish_$v.png; done
```

```bash
tools/image_to_3d.sh fish 1234 384 "front back left right"
```

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_fish.py
```

## How it moves

A bend runs down the body to the tail, and only that gives it speed. Left alone it glides and slows. It goes where it points, up and down as well, and never sideways. At rest the side fins scull, and it keeps its head to the stream.

| Act | What it does |
|---|---|
| `idle`, `swim` | Holds its place; goes along at 0.42 m/s |
| `dart` | Curls, lashes once to 2.3 m/s, and glides |
| `feed` | Nose down at the bed |
| `rise` | Comes up and sips at the surface, which makes a ring |
| `leap` | Up and out at 3 m/s; in the air there is only gravity |
| `hurt` | Struck, it darts |

They keep to water at least 36 cm deep. Someone wading or moving at the edge sends them off from 3.4 m (4.6 m running), and they then lie low for 6 to 12 seconds. **Nothing can be caught yet.** A blow in the water only frightens one off.

## What was learned

- **Built and swimming, they could not be seen.** The water coloured what lies under it by how deep the *bed* is, so a fish 35 cm down was dimmed as if it lay on the bottom, and lost nearly all its red. What swims is now drawn a second time by itself, as a picture of how deep it is (`swimmers` in `water.ts`). Anything else that swims only has to be put in that list. The water over a fish is also counted as 0.28 of what it is, so that it is there to be noticed.
- **A fin over the body shared its place in the texture**: cream patches on the side fin, and coral specks on the belly behind it. The unwrapping lays out both at once when they face the same way. `apart` in `_animal.py` lays thin parts out by themselves. Use it for anything that lies over the body. The build report of every animal now checks for it (`no paint shared`): without `apart` the fish shares 1.25 % of its texture, and at most 0.2 % is let through. The rabbit and the boar have 0.04 %.
- The fins leave dark boxes at their roots from the side drawings (`roots`), and no drawing shows the back or the belly, which are coloured by hand (`dyes`).
- The pool used to make a ring by itself now and then, as if a fish had risen. That is gone, as they do it themselves.
