# The home hill: plan

**Replaced, 19 December 2026.** The cliff, the falls over it, the valley and the village were removed from the game (`cliff.ts`, `vista.ts`, `hill.ts`, `treeCards.ts`; only the mountains are kept, in `horizon.ts`). The opening now starts in a cave by a small waterfall: see [episodes-one-and-two.md](episodes-one-and-two.md). This page is kept as the record of what was built and why; the code is in git before that date.

Steps 1 and 2 are built, and parts of 3 and 5: see [What is built](#what-is-built) at the end. The aim: the house stands on high ground by a cliff, with the village below and the tower far away. Written 14 December 2026.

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

## What is built

15 December 2026. Look at it with `npm run play -- at=-140,15 look=2.6,0.12,6 shot=edge` (the village from beside the big tree), or from anywhere with `view=x,y,z,tx,ty,tz` (see [playing-from-a-command.md](playing-from-a-command.md)).

| Part | Where | What it is |
|---|---|---|
| **The edge** | `src/game/hill.ts` | One function, `edgeZ(x)`: for each x, the z past which there is air. 20 m south of the house (24 m from the door), bending back north on both sides, so home is on a headland. A notch where the stream has worn it back. Everything that asks where the edge is asks here: `toEdge`, `onTop`, `inMeadow` |
| **The top** | `level.ts` `landGeometry` | The ground sheet ends exactly at the lip: each column of points runs north to south and its last point is on the edge, so the lip is one clean line whatever the grid. The camera's floor (`Under_Top`) is strips that follow it |
| **Not going over** | `level.ts` `groundAt` and `blocked` | Nobody comes nearer the lip than `EDGE_MARGIN` plus half their width: the hero stops with the toes at the lip (measured 0.66 m from the line, running straight at it from three places). Animals and birds take it as a wall; the animals' way-finding grid (`needs.ts`) keeps 1.2 m back |
| **At the edge** | `game.ts`, after the hero's speed is set, and `lookAround` | Coming to the lip, the hero is held to no faster toward it than would stop them there braking at 2.6 m/s²: from a run, they ease to a walk over the last 3.5 m and stop at the lip, rather than being stopped. Standing there facing out, the eyes go over the lip and down, and the hero settles a little lower. The first time in a visit, the place line says: *Far below, roofs and smoke: a village. There is no way down from here. Not yet.* `npm run play -- run=scripts/runs/edge-approach.js` prints speed against distance and makes a contact sheet |
| **The meadow** | `hill.ts` `inMeadow` | Open ground from the yard to the edge, widening toward it, so the valley is seen from the door. No trees, bushes, stones or litter; grass and flowers |
| **The face** | `src/game/cliff.ts` | 120 m of rock in bands that stand out or back, with ledges that catch moss, buttresses and gullies, water streaks and paler scars, a lip of turf and soil. Close up, the shader adds blotches, soft joints between beds a few metres thick, and cracks in patches (`ROCK`): beds 1.25 m apart and cracks everywhere read as graph paper. Its top 14 m near home stops the camera |
| **The falls** | `cliff.ts` `falls` | The stream (`land.ts` now ends at the lip) leaves at about 2.4 m/s and falls as a sheet that frays into streaks, with spray at the foot. A brook runs from there across the valley to the river |
| **The big tree** | `cliff.ts` `BIG_TREE` | An oak 12.5 m tall at the east side of the meadow, 3 m back from the edge, with nothing else within 7 m. It cannot be cut. To be replaced by the drawn one ([creature-art.md](creature-art.md)) |
| **The valley** | `src/game/vista.ts` | Rolling floor 120 m down, scree at the cliff's foot, the river about 300 m out, fields drawn per pixel round the village and along the river, 14 000 trees in woods that are thickest below the cliff east of home (the first stretch of the journey). The river lies on the land, not in a bed: the valley is drawn from points tens of metres apart, and a river in its bed showed only in patches |
| **The rest of the top** | `vista.ts` `farTop` | The hilltop beyond the woods the hero walks in, out to the mountains and along the whole cliff, with up to 7 000 more firs on it, from 140 m out: without it the top ended 220 m either side of the house, and the cliff further along had nothing behind its lip |
| **The village** | `vista.ts` `village` | About 40 houses on two lanes that cross at a green, a church with a spire, a windmill that turns, farms among the fields, and smoke from a third of the chimneys. 636 m from the edge in front of the house |
| **The far trees** | `src/game/treeCards.ts` | Pictures of the woods' own tree models (two pines, two oaks, a birch), taken once as they load, from two sides and 20° above, in the game's light with their leaf cards and ink. Each far tree is a card that turns to face the eye and shows one of them. Until the models are in, and if they never load, the plain cones stand in. A new tree model gets its far self by being added to the list in `game.ts` |
| **Day and night** | `src/game/world/daytime.ts` | A day goes by in about 21 minutes of play, six of them dark (the night goes 2.5 times as fast). The sun keeps its place, since the shadows are made for it; its light weakens and warms in the evening, and at night it is a weak blue moon. The sky darkens and stars come out; the village's windows light up (points a few pixels wide that show through the haze), the hawks go to roost and the bell is silent. What no light falls on (the far tree pictures, smoke, the falls, the water's own colour and foam) is darkened with it, through `unlitLight`, or it glows. `?hour=21` starts at that hour; the checks stand at noon with the clock stopped. `npm run play -- "?fair&hour=22" ...` takes night pictures |
| **The mountains** | `vista.ts` `mountains` | A ring 1.9 to 4.7 km out from west through north to east, coloured by height and slope: woods low down, rock where steep, snow over about 470 m above the valley where it can lie. A dip to the north-east for the pass the snow keeps shut. Open to the south |
| **Hawks** | `vista.ts` `hawks` | Three circling 30 to 70 m below the top, beating their wings now and then and gliding between: seen from above, they say how high home is |
| **The tower** | `vista.ts` `tower` | A dark shape 430 m tall, 5 km to the south-east, mostly lost in the haze |
| **The haze** | `vista.ts` `hazed` | What is far is not under the game's fog (which ends at 520 m) but under thinner air of its own, which follows the fog's colour and grows with it: the village is plain in fair weather and nearly gone in rain |
| **The sound** | `audio.ts` `cliff`, `foley.ts` `falls` and `wind` | The falls carry: faint in the yard, filling the ears at the lip. Wind grows from a murmur in the woods (its top taken off by the trees) to gusts in the open at the edge, and more in rain. In the sound lab as `falls` and `wind` |

The camera now sees 7 km. All of the far view costs about 0.6 ms a frame at 1920 × 1080 on the development Mac (13.3 ms in the yard with it, 12.6 without; nothing measurable at the pool). It first cost 4.4 ms: it was drawn a second time in the pool's mirror, where none of it shows, and its 26 000 trees were one block that was always drawn. Now the mirror leaves it out (but for the mountains) and the trees are in blocks 300 m wide, which are not drawn when out of sight.

### What was tried, and why it changed

- **The mountains first wrapped 150° each way and stood 1.4 km out.** They walled in the valley beside the village and took the open view away. Now 103° each way from north, tapering to nothing, from 1.9 km.
- **Fields were first coloured at the valley mesh's points,** which are 6 to 80 m apart: they smeared into streaks. Now the shader draws them from the world position, with hedges and furrows.
- **Haze at the same thickness for everything** hid the snow on the mountains: they take 0.3 of the valley's.
- **The mountains were first coloured by height alone** and built from long thin triangles: a grey wall with streaks down it, and spikes. Now finer rings in front, gentler crests, and snow only where the slope can hold it.
- **The far trees were plain cones and lumpy balls**, with a darkened edge for ink: they read as woods but not as trees, and were the weakest part of the view. Now cards with pictures of the near trees (see above). At the cones' sizes the cards read as orchards, with trunks between thin crowns: they are made 1.3 times as tall as the cones were, and darker (0.6 to 0.85 of the picture), so the woods close up as the cones did. Frame time unchanged (12.8 ms in the yard at 1920×1080, 13.3 before).
- **What the owner saw wrong on 15 December 2026, and what was done:**
  - *The mountains* were a lit mesh coloured by slope: from the yard, a grey smear with streaks. Now three flat painted ridges (`mountains`), paler and bluer the further, light along the near crests and snow only on the high peaks of the last, ragged where it ends. A first try put the snow colour over the whole height and the last ridge turned white.
  - *The far distance broke:* the valley floor and river ended 2 km either way (a slab with the river on it, looking along the cliff), the cliff face ended at x = -900 while the hilltop ran on (a slab against the sky), and the ridges' ends stood 40 m over the floor. Now the floor and river run 7 km and 8 km out, the face goes round until it is behind the nearest ridge, and the ridges go down under the floor where they die away. Look along the cliff (`view=-128,2.5,14,-700,-110,150`) after any change to these.
  - *The fields were bare green:* farmland was drawn only where land was near the village **and** near the river (a `min` where a `max` was meant). Now `farmed` spreads fields round the village, along the river and in patches of farms; hedgerow trees, orchards in rows (an orchard is a field whose cell says so, the same in the shader and in `fieldAt`) and alders on the banks are cards like the woods, which are thicker and reach 2.2 km out. Frame time unchanged.
  - *The cliff's edge looked unfinished:* a smooth clay face under a smooth band of soil. The face is now stepped in slabs (beds 1.7 m thick, blocks 3.2 m wide), with drawn joints that fade past 40 m, and inked rocks (`lipRocks`) run along the lip in runs with gaps and stand out of the face just under it. None reaches more than 0.45 m in from the edge's line.
  - *A weird shape on the river when the camera moved:* a plant at the lip was being dissolved by the see-through that keeps the hero in view, into dark hatching. Now nothing below the hero's feet on screen is dissolved (`uForestFeet` in forest.ts).
- **At the first night, everything drawn without light glowed**: the far tree pictures, the chimney smoke, the falls and the water's own green (the stream shone cyan in the dark). Each now takes `unlitLight` (or `hazed(..., true)`). Anything new drawn without light needs the same.
- **The plain firs on the hilltop first stood from 70 m out**, where they were seen beside the drawn trees of the woods and looked like what they are. Now from 140 m.

### Still to do

- Step 4, done in part: a tree struck so that it would fall over the edge comes down along it, turned as little as keeps its top and middle on the hill (`fell` in `woodcutting.ts`; `npm run play -- run=scripts/runs/fell-at-edge.js` fells the tree nearest the edge toward it and says where its top lies: 0.4 m short of the lip, where it would have gone out over the air). Nothing put down by the hero goes over (the hero cannot stand near enough). Not yet looked at: logs rolling, and stumps on the slope of the stream's notch.
- The track toward the journey down, and where it leaves the top.
- The big tree as drawn: it is the oak model made 12.5 m tall. The prompt is in [creature-art.md](creature-art.md#the-big-tree-on-the-cliff); the drawing is the owner's to have made.
