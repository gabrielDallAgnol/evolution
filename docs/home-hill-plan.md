# The home hill: plan

Nothing here is built yet. The aim: the house stands on high ground by a cliff, with the village below and the tower far away. Written 14 December 2026.

![Map and views](home-hill-map.svg)

## What it must achieve

1. **Home is high above everything.** The village is small and far below, and at night you see its lights.
2. **Going to the village is a journey,** two or three episodes long with nights on the way. It is never required.
3. **Home is complete without leaving.** The top has space for later building, a garden and creatures.

## The shape of the land

All distances are first guesses, to be settled in step 1.

| Place | What | Size |
|---|---|---|
| **The top** | Flat ground around the house, at the height it has today | About 35 m across |
| **The forest** | Rises gently behind the house | The woods we have, on a slope |
| **The cliff** | South of the house, in front of the door. The hero stops at the edge and cannot fall | About 20 m from the door, about 120 m high |
| **The big tree** | Alone at the cliff's edge | About 12 m tall |
| **The mountains** | Close off everything behind home. One high pass is blocked by snow, which a later season can open | Scenery |
| **The journey** | The only way down. Deep forest, then the river, then open fields, each with a place to camp | About 2 km: 21 minutes walking, 8 running, without stops |
| **The village** | Seen from the cliff as small roofs, and lights at night | About 650 m in a straight line |
| **The tower** | A hazy outline on the horizon | Far-off scenery |

- **The cliff is the landmark.** From the village it stands about 210 pixels high on a screen 1000 pixels tall, with the big tree on it at about 20. The house itself is only about 6, so its smoke and its light show where it is.
- **The valley can be scenery at first.** Nobody can walk there until the journey is built, so the home hill does not wait for it.

## What it means for the code

Today every object assumes the ground is at height 0. The plan is one function, `landHeight(x, z)`, that everything asks.

**The top stays at height 0 and the valley goes down to about -120.** The house, the ladder, the workbench and saved houses then need no change.

| Part | Change | Risk |
|---|---|---|
| Ground (`level.ts`) | A shaped land mesh in place of the flat box; the painted forest floor laid over it | Medium |
| Walking (`level.ts`) | Follow `landHeight`; refuse slopes steeper than about 40°, which is what makes the cliff an edge | Medium |
| Hero's feet (`heroAnimator.ts`) | Already adapt to slopes. Check running downhill and carrying | Low |
| Trees, grass, bushes (`forest.ts`) | Stand at the land's height | Low |
| Cutting trees (`woodcutting.ts`) | Trunks fall, and logs lie, on a slope | **High** |
| Things put down | Lie on the slope; never placed over the edge | Medium |
| Camera (`game.ts`) | Does not go under the hill | Medium |
| Distance | Simple versions of far trees; the valley drawn as scenery; haze that keeps the village readable and the tower faint | **High**, for speed |

## Steps

Each step ends with something to look at. Stop and change the plan after any of them.

| | Step | Done when |
|---|---|---|
| 1 | **The view.** Bare land shape, plain blocks for village and tower, the big tree | Standing at the cliff feels high, and looking back up from the village works. Heights and distances are settled here, while they are cheap to change |
| 2 | **The walk.** Hero, camera and cliff edge on the new land | You can walk all over the hill and the first bend of the track, and cannot fall or get stuck |
| 3 | **The woods.** Trees, grass and painted ground on the slopes; far trees made simple | It looks as good as today's forest, and runs as fast as it does now |
| 4 | **The work.** Cutting, carrying and putting down on slopes | Logs lie properly, and `?verify` reports nothing new |
| 5 | **The feeling.** Cliff face painted in our style, haze, smoke from the chimney, the first view of the valley | A screenshot from the cliff makes you want to go down, or to stay |

**After this plan:** the journey, built one stretch at a time (forest, river, fields), each a small episode with its own camp. It needs night, fire and creatures first. Then the village itself.

## To decide after step 1

- Is the cliff high enough, and does the village look far but reachable?
- Does the player first see the house or the valley? Proposal: the house first; the valley when they turn round.
