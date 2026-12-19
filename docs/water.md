# Water and rain

The pool and stream west of the house, and the weather. Built 14 December 2026.

## See it

| Address | What |
|---|---|
| http://localhost:5173/?water | Starts at the pool |
| `?water&rain` | The same, in steady rain |
| `?fair` | No showers |

Left alone, the first shower comes after 3 to 5 minutes and lasts 2 to 3. `?verify`, `?moves`, `?lab` and `?look` always have fair weather.

From the console: `__GAME__.weather.set(1)` brings rain on as it would come, `weather.set(1, true)` at once, and `weather.set(0)` clears it. Each part of the look has a strength, so one can be seen without the others: `__GAME__.water.parts.mirror.value = 0` (also `waves`, `rings`, `caustics`, `glitter`, `foam`).

## Where it is

| File | What |
|---|---|
| `src/game/world/land.ts` | The shape: course, pool, bed, banks, flow. `landHeight`, `depthAt`, `shoreAt` and `flowAt` answer for any place |
| `src/game/world/water.ts` | The surface, mirror, rings, bed, wet ground, puddles, lilies and floating leaves |
| `src/game/world/weather.ts` | Showers, light, haze, falling rain and splashes |
| `src/game/world/skyLight.ts` | One sky, used by the dome, the pool and the puddles |
| `src/engine3d/waterLight.ts` | Light thrown from the water on to trunks, leaves and people, in every toon material |

The stream runs north to south, so that it can fall over the cliff of [home-hill-plan.md](home-hill-plan.md). `landHeight` is the function that plan asks for. The water is all at one level (`WATER_Y`), because one mirror can only serve one level: a fall or a second pool needs its own.

## How it behaves

- The hero wades to 0.62 m (`wades` on his body), slower the deeper, and goes along the edge of anything deeper. Swimming begins by changing that.
- A body without `wades` keeps 0.45 m off the waterline. That is every creature today.
- Anything can make rings: `water.disturb(x, z, radius, push)`. The fish do.
- What swims goes in `water.swimmers`, or it is coloured as if it lay on the bed. See [fish-model.md](fish-model.md).
- Small things put down in the water, and short logs, float (`restHeight`). A felled trunk lies level across it.

## What was learnt

- **Rings died within a metre** at a damping of 0.988 a step. 0.9955 lets them cross the pool.
- **Stripes on the water**: see the end of this page.
- **Light on the trunks was there and could not be seen**: about 1 part in 255. Measure an effect, do not trust that it is on.
- **Timings drift.** The mirror looked like 16 ms a frame when measured once; taken in turns with the mirror off, and the middle of seven kept, it was about 4 ms at 2240 × 1260. Always measure in turns.
- The mirror leaves out grass, leaf litter, ink and the ground (`forest.plain`). Anything costly that is added should go there too.
- Refraction only shivers; it does not bend by the true angle. The true angle moves the picture over a metre at a low view, and draws a ghost of the hero above himself.
- Planting is filtered after it is done, not while it is done, so trees elsewhere stay where they were.
- **Cost**: 8.1 ms a frame without any water, 11.3 ms with all of it (1280 × 633, at the pool, development Mac). Most of it is the far woods drawn a second time in the mirror.

## Rain that meets everything

Built 14 December 2026, so that nothing has to be told about the rain one by one.

1. **The rain map** (`src/game/world/rainMap.ts`). 2.5 times a second while it is wet, the 28 m round the hero are drawn from straight above, keeping only heights: of the first thing that stops rain, and of the first leaf. **Whatever casts a shadow keeps off the rain**; that is the whole rule. A hole in the roof lets it in, and mending the roof stops it, with no code for either. Falling rain, splashes, the ground, puddles and all toon materials read it (`coverAt`, `openAt` in `waterLight.ts`), and so does the game (`rainMap.openAt(x, y, z)`: 1 open, 0.45 under leaves, 0 under cover).
2. **Wetness** (`src/game/world/wetness.ts`). What moves has its own: `wetness.tend(object, body, STUFF.cloth, ...)` each frame is all it takes. It soaks from the top down, is wet up to where it waded, drips, and dries under cover, up to 8 times faster by a fire. What stands still has no number and reads the map where it is.
3. **What it is made of** (`STUFF`). Seconds to soak and to dry, how much darker, how much shine, and whether it drips. A new kind is one line. A creature gets its stuff where its herd is listed in `game.ts`.
4. **What is held.** Leaves and eaves go on dripping for about 100 seconds after a shower (`weather.held`).

Bare skin hardly darkens: it is found by the bones that pull it (`markSkin`; head, neck, forearms, hands). An outfit with long sleeves needs its own list.

Not done: rain does not put out a fire; logs wet from the rain weigh and burn the same; grass does not darken; a patch of floor dries at once when the roof over it is closed.

**Cost**, 1920 × 1080, development Mac: rain adds 2 ms a frame at the pool (13.9 to 15.9) and 3.5 in the yard (9.9 to 13.5). Most of that is shading wet ground. The map is 0.5 ms and the drops 0.3.

Learnt on the way:

- **The stripes on the pool were a fault in the game**, though an earlier version of this page blamed the check. Coming near the pool, the rings' picture was wiped with the sky's colour in place of nothing: a wave 30 cm high that took seconds to die. A texture that holds numbers must be cleared to a colour said outright.
- A roof of branches is painted the same way as leaves on a tree. So being a leaf is marked where trees are planted (`userData.leaves`) and not guessed from the material.

## Hands over the water

Waist deep and more, the hero holds the hands up out of the water and a little out to the sides, as
someone wading does, and they swing less (`keepHandsDry` in `game.ts`). Measured in the middle of the
pool, 0.62 m deep: both hands 18 to 20 cm over the surface standing, never under it walking in.
`npm run play -- run=scripts/runs/wade.js` wades in, prints depth and hand heights, and makes a contact sheet.

## Other water that looks like this water (19 December 2026)

`Water.seeThrough` gives the picture of what is behind the water, copied just before the surface is drawn, and the
screen's size. Anything drawn after the surface (renderOrder above 2) can read it to look like the same water: the
falls at the outcrop do (docs/outcrop.md). The pool, the stream and the upper pool are one system (`land.ts`: depth
and flow at every point), so swimming, when it comes, is one rule for all of them: deep enough, and the hero swims.

