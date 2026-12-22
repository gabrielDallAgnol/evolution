# The horned rabbit

`public/assets/creatures/horned_rabbit.glb`, built 14 December 2026 from the drawings in `public/assets/reference/horned_rabbit/`. Three live in the woods round the yard, moved by `src/game/creatures/rabbit.ts`.

| | |
|---|---|
| Size | 0.56 m to the tips of the ears, 0.56 m long |
| Triangles | 7,644 (body 7,000, eyes 644). One 1024 texture |
| `rabbit_body` | Skinned, painted from the four drawings |
| `rabbit_eyes` | Their own mesh on the head, coloured by vertex, with shape keys `blink wide happy angry` |
| Bones | 19: hips, chest, neck, head, tail; and for each side ear, ear_tip, arm, hand, thigh, shin, foot |

## Building it again

```bash
for v in front back left right; do cp public/assets/reference/horned_rabbit/$v.png evolution-3d/raw/horned_rabbit_$v.png; done
```

```bash
tools/image_to_3d.sh horned_rabbit 1234 384 "front back left right"
```

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_rabbit.py
```

The build stops if the skin is not one closed piece, if a foot is more than 8 mm off the ground, if an eye sinks into the head, or if the skinning fails.

## How it moves

There are no recorded clips. An act says how the body is held; the legs work themselves out from where the paws are. Ears and tail are on springs.

**Going anywhere is a string of bounds, and those are physics** (`travel` and `tread` in `rabbit.ts`):

- Speed changes only while the hind feet push against the ground: 0 to 2.4 m/s in the first bound, 4.3 in the second. In the air it is constant.
- In the air only gravity acts, at 9.8 m/s². How long a bound is in the air (0.23 to 0.27 s) decides how high it goes (7 to 9 cm), and not the other way round.
- The fall of one landing is taken up by the legs and carries into the next bound. With none to follow, it slows with a shorter bound first, and then stops.
- A paw that is down stays at its spot in the world while the body passes over it, and lets go when the leg runs out of reach. It turns in the air, and hops round to turn on the spot. Measured on the bones by `npm run check:creatures`: 6 mm of slide at most, swerving at full speed.

| Act | What it does |
|---|---|
| `idle`, `graze`, `alert` | Breathes and sniffs; nibbles; sits up on its haunches and looks about |
| `hop`, `run` | A gentle hop at 1.5 m/s, and a run at 4.3, a little slower than the hero's |
| `notice` | A start, then one hind foot stamped |
| `happy` | A leap with a twist in the air |
| `hurt`, `sleep`, `wake` | Knocked off its feet, with its ears flat; a loaf with its ears back; a long stretch |
| `charge` | Horn down, paws the ground, two low bounds. **Not used in play**: for when fighting is built |

In the woods it sees the hero within 8.5 m, lets a walking one come to about 3 m, and bolts at 6 m from a running one, until it is 12 m off. It cannot be killed or eaten yet.

See it alone at http://localhost:5173/?creature=horned_rabbit.

## Struck (22 December 2026)

Its head dived 17 cm and came back within 5 frames: the blow shoved the body on while the paws stayed where they stood,
and the trunk tipped down to keep them in reach. Now the blow lifts all four paws, 5 cm for 0.2 s by the same gravity as a
bound, and the shove ends as they come down (left on, the head dived on landing instead). The most the tip of an ear moves
in a frame, measured with `scripts/runs/animals-struck.js`: 11.3 cm before, 1.6 now; struck in a leap 12.6 and 3.9 (it falls from where it was,
where it used to be on the ground at once). Struck in a bound it carries on along its arc, and still dips
as it lands: 9.3 cm before, 5.2 now that the paws may tip the trunk 0.25 radians at most.

## What was learned

- **Moving only while off the ground looks like being dragged.** The first version went at a steady 5.6 m/s in the air and stood still on the ground, and fell at 18 m/s², nearly twice gravity. Each pose looked right in stills; only the motion was wrong. `npm run check:creatures` measures this now: see [creature-checks.md](creature-checks.md).
- **Four legs on real bones work**, which `docs/asset-system.md` had as untested. The boar and the wolf can be built the same way: bones placed by reading the side drawing, Blender's automatic weights, and legs solved from the paws. `BONES` in `build_rabbit.py` is the part to change. (The boar was: see [boar-model.md](boar-model.md).)
- **Drawn fur becomes crumbs on the shape.** It is smoothed away, all but the face, ears, horn and paws, and the paint carries the fur.
- **Ink lines inside a drawing smear.** Where a leg is drawn in front of a thigh, the line lands on the thigh behind. They are taken out before painting, but for the face and toes.
- **The drawn eyes are painted over** and made as their own mesh, so it can blink, and no eye is painted twice.
- **The game's light washes cream fur out to white.** The texture is tinted `0xf6dab0` in `rabbit.ts`; `0xeecb98` was too orange.
