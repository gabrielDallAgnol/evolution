# The songbird

`public/assets/creatures/bird.glb`, built 14 December 2026 from the drawings in `public/assets/reference/bird/`. Five live round the yard and the wood's edge, moved by `src/game/creatures/bird.ts`. One alone: http://localhost:5173/?creature=bird.

| | |
|---|---|
| Size | 21 cm from beak to tail, 22 cm across the wings |
| Triangles | 7,000 and 644 for the eyes. One 1024 texture |
| `bird_body` | Shape key `fold`: the wings laid along its sides and the tail drawn together |
| Bones | 9: `chest` (the root), `head`, `tail`, and for each side `arm` and `hand` (the wing) and `foot` |

## Building it again

```bash
for v in front back left right; do cp public/assets/reference/bird/$v.png evolution-3d/raw/bird_$v.png; done
```

```bash
tools/image_to_3d.sh bird 1234 384 "front back left right"
```

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_bird.py
```

## How it moves

On the ground it hops, both feet at once, and turns only in the air. Flying, it goes where it faces, leans into turns, and climbs or gains speed only while its wings beat. Between bursts of beating it glides and sinks. To land it slows, body up and tail down.

| Act | What it does |
|---|---|
| `idle`, `look` | The head goes from one look to the next at once and is still between; it stays level whatever the body does |
| `hop`, `peck` | Looks for food |
| `sing`, `ruffle` | On a branch. There are three tunes, at five heights |
| `fly` | 5.2 m/s, and a quarter faster when frightened |
| `hurt` | Struck, and then it goes |

They feed on the ground, go up to a branch to sing, and stay up in the rain. One walking sends them off from 4.2 m, one running from 6.5 m, and one that goes up takes those near it along. The branches are read off the tree models as the game loads (`findPerches`), so a new tree kind only has to be named there. A tree that is cut down is left.

## What was learned

- **The front and side drawings disagree**: wings spread in one, folded in the other. The 3D service was sent them as they are and made sound, spread wings. So both are used: `fold` puts the wings where the side drawings have them. Those drawings are not believed for the wing or for the flank under it (`trusts`), or the bird would have a second pair painted on its sides.
- **Slivers hung under the wings** of the raw shape. `prepare` brings them up to the underside before anything else is done.
- The head is drawn 7 cm further back, at the generator's scale, than the shape has it (`warp`).
- **A check that shares the code's assumptions proves nothing.** In pictures the birds seemed to stand on air. Measuring against the models `findPerches` reads said they did not, but that was the same reading twice. Against the woods as drawn, their feet are within 1 cm of the wood. The game dissolves what is nearer the camera than the hero, branches too.
