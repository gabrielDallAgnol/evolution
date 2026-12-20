# Rocks

Rocks made in code, 19 December 2026: step 2 of [episodes-one-and-two.md](episodes-one-and-two.md). The owner
chose procedural rocks with real depth in their shape, so that a painted skin from Gemini can go on later without
anything else changing. Scanned rocks (Poly Haven) were offered and not taken.

## Where they are

| File | What |
|---|---|
| `src/game/world/rocks/rockShape.ts` | The shapes: `makeRockGeometry(kind, { seed, scale, fineness })` |
| `src/game/world/rocks/rockMaterial.ts` | The paint: `rockMaterial({ color, moss, skin, skinMetres, wetBelow })`, `setRockSkin(material, texture)` |
| `src/game/world/rocks/rocks.ts` | `makeRock(kind, material, options)`: shape, paint, ink line, shadows |
| `src/game/labs/rockLab.ts` | The rock lab, `?rock` |
| `src/game/world/forest.ts` | The woods' boulders (three shapes) and the stones by the water (two shapes, flatter) are these rocks |

## How a rock is made

A ball, divided finely (a boulder about 10,500 triangles, a stone about 3,400; `fineness` takes fewer), then:

1. **Cut by planes**: the faces where the stone split, flat with edges (a softened minimum, so the edges are a little
   worn). Most cuts are on the sides: seen from the side, a rock must not be a dome.
2. **Worn**: big lumps and a fine grain, both kept off the split faces, which stay flat.
3. **Layered** (slab, pillar, ledge): beds with a short drop into the joint between them.
4. **Cracked**: thin grooves over part of the stone.
5. **Flat underneath**, sunk a little into the ground.
6. Normals sharp across the splits and smooth elsewhere (creased at 38°), and indexed again so far versions can be made.

How deep each point lies in a hollow, a joint or a crack goes in the vertex colour, and the paint darkens by it.

| Kind | Size (m) | For |
|---|---|---|
| `boulder` | 2.2 × 1.35 × 1.8 | Big stones on the forest floor |
| `slab` | 2.4 × 0.6 × 1.7 | Flat stones by the stream, steps |
| `stone` | 0.65 × 0.42 × 0.55 | What lies about |
| `pillar` | 1.3 × 3.2 × 1.2 | The outcrop's foot, the cave's mouth |
| `ledge` | 4 × 2.2 × 1.8 | Pieces of wall: the outcrop and the inside of the cave |

Each `seed` is a different rock of the kind, the same every time.

## The paint, and the skin to come

The game's toon light in bands, over a colour made from where the surface is in the world (blotches, warm and cool
stones, grain, rain streaks), so rocks side by side never show a seam. Hollows darker, moss with a painted edge on what
faces up, darker and wet below `wetBelow`.

**The skin:** `setRockSkin(material, texture, metres)` puts a painted tiling texture on, laid from three sides by world
position (triplanar): no UVs, any shape. The hollows, moss and light still go over it. The prompts for the textures are
in [episodes-one-and-two.md](episodes-one-and-two.md#prompts-for-gemini) (cave wall stone, wet stone). To try one:
open `?rock`, then in the console `__ROCK__.skin('/assets/reference/land/cave_rock.png', 3)`.

**The painted stone, drawn in code** (`rocks/paintedStone.ts`, 19 December 2026): until the Gemini skins exist, a skin
painted on a canvas: beds of uneven height broken into uneven blocks by slanted joints, each block its own warm grey,
lighter on top and darker below, a few pale facets and cracks, dark ink round it and a pale line along its top. It tiles
both ways (each block's details have their own luck, so the nine copies drawn for the tiling match). In the rock lab,
`__ROCK__.skin('painted', 3.5)`. The outcrop wears it. Small and regular, it read as a built wall: blocks must be big
and uneven, and laid large (7 m to a tile on a wall).

**Skins: Gemini's pictures, laid by code** (`rocks/skins.ts`, 19 December 2026). A drawing is only the grain and colour
of a stone; how it lies on a rock is code. With `stone` set, the surface is cut into irregular stones (Voronoi, in world
metres, wider than tall with `wide`), each showing its own piece of the picture, turned up to ±26° and shifted, a
little lighter or darker, warmer or cooler, darker near its crack, with thin ink in the cracks that fades with
distance. So one picture makes a wall of any size and never repeats, and a look that is wrong is fixed by a number
(`light`, `contrast`, `tint`, `stone`, `wide`, `ink`, `vary`), not by asking for a new drawing. Try a look live:
`__ROCK__.look('cliff')` or `__ROCK__.look({ file, metres, stone, ... })` in `?rock`.

What was learnt: Gemini's cliff drawing was even blocks in rows (a built wall), and cutting a picture of blocks into
stones still shows its blocks; the cliff is now made from the boulders' granite, warmed and toned down (`rock_cliff.png`
is kept, unused). Small stones (1.2 m) with strong ink read as crazy paving; big ones (2.2 m, twice as wide as tall)
with faint ink read as bedded rock. The wet stone as drawn read black by the water: `light: 1.35`. The cave's drawing
is right as drawn: no stones.

Cost: three Voronoi searches a pixel at most; the blend between the three sides is sharper when cut, so most pixels
need one. Light quality (phones) does not cut (`QUALITY.stoneCells`): the picture as drawn, toned.

## The rock lab

http://localhost:5173/?rock (or `?rock=ledge` to start close on one): every kind side by side in the game's light, a
1.75 m post for scale, triangles and size of each. Buttons: seed, turn, close on a kind, wire, a stand-in skin, moss.

From a script: `npm run play -- "?rock" run=scripts/runs/rocks.js` takes a picture of each kind, the wire and the skin.
`__ROCK__` has `seed(n)`, `close(kind)`, `turn(angle)`, `wire(on)`, `moss(amount)`, `skin(url, metres)`, `stats()`.
(The play command drives `?rock` as it drives `?book`.)

## What was found getting here

- **A ball with noise is a lump, not a rock.** What makes stone read as stone is flat split faces with edges; noise has
  to stay off them.
- **Stripes on the dark side** were the rock shading itself in the sun's shadow (acne), at a grazing angle. The light is
  shared by everything, so the rock's shader looks the shadow up five times further out along its surface than the
  light's own normal bias. Things still cast shadows on it.
- **Fine grain draws stripes in toon light**: a ripple crossing the edge of a band back and forth. The grain is kept small.
- **An ink line of a centimetre is under a pixel** from the game's camera 7 m off. It scales with the rock: 2 cm a metre.
- **The game is lighter than the lab**: the colour looked right on the stage and washed out in the yard. The stone's
  base colour was set from the yard.
- **In the forest**, a material may be given to only one model (`forestParts` adds the forest's shader once per model);
  the far versions need the simplifier loaded first (`farModelsReady`); and the old blob stones took six draws of the
  woods' luck, which are still taken so the rest of the woods grow where they did.
- **The stones by the pool** are flatter than wide (squash 0.72) and a little smaller than first made: full size, the
  hero kneeling to drink had a shin 3 to 5 cm into one (`?verify`, *Drinking from the pool*).

## Pictures from play

To see the woods' rocks from a command, put the hero just behind the camera: the woods draw see-through whatever stands
between the camera and the hero, and anything within 3 m of the lens.

## Next

- The Gemini skins, then try them in `?rock`.
- The outcrop, the small falls and the cave, built of `ledge` and `pillar` pieces (steps 3 and 4).
- A number in the lab for how much of a rock's surface is split face against worn surface, so a new kind can be
  checked for the "lump" fault without looking.
