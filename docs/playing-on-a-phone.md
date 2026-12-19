# Playing on a phone

The game runs in the phone's browser (Safari on the iPhone), served from the Mac over Wi-Fi.

## Starting it

On the Mac:

```bash
npm run phone
```

This builds the game (2-3 s) and serves the build to the local network on port 5182. Vite prints a `Network:` address
such as `http://192.168.0.179:5182`; open that on the phone, with the phone on the same Wi-Fi. The build starts in
about half the time of the dev server (docs/loading.md), and its errors still come to `scratch/browser-errors.log`
(it is built with `--mode phone`). Run it again after a change: it does not rebuild by itself.

`npm run dev:phone` is the dev server open to the network instead (port 5173): it reloads on every change, but sends
the code as some ninety separate files, which is slow to start on a phone. (The Mac's address is also
`ipconfig getifaddr en0`.) If macOS asks whether node may accept incoming connections, allow it.

On the phone, Share → *Add to Home Screen* opens it full screen, without Safari's bars.

The save belongs to the browser, so the phone has its own house, apart from the Mac's.

## The controls (`src/game/touchControls.ts`)

Shown on a touch screen (`pointer: coarse`), or on any screen with `?touch`; `?notouch` hides them.

| Where | Does |
|---|---|
| Left 45% of the screen | A stick appears under the thumb. A small push walks, a full push runs (as a pad's stick, `moveAnalog`). |
| Right 55% | Drag turns the camera; two fingers pinch to zoom. |
| Strike | Held: swing after swing, as holding J. |
| Use, Roll, Tool | As E, Space, Q. |
| Block | Held, as K. |
| ❚❚ (top right) | Pause. Tap the pause screen to go on. |
| Read, Pow (top right, left of the pause) | Press R and P as the keyboard would, for features that read keys (`KEY_BUTTONS` in `touchControls.ts`): the reader, and the impact words' test. In the reader, tap its tabs and buttons; **Close**, or a tap outside it, shuts it. |
| Title screen | Tap to begin. |

The controls feed the same `Input` as the keyboard and pad (`touchMove`, `touchLook`, `touchZoom`, `touchButton`
in `src/game/input.ts`). A tap shorter than one frame is still seen: a press is latched until the next poll.

## What has been checked, and what has not

Checked (19 December 2026) in the browser pane at 375×812 and 880×760 with `?touch`, with scripted pointer
events: the title starts on a tap, the stick shows and drives him (full push runs), a sub-frame tap on Strike
registers, pause and resume. Not yet checked: a real iPhone (the iOS simulator would not boot), frame rate on the
phone, reading a book and placing a built thing by touch, and the foldable's unfolded screen beyond the resize the
game already handles.

## When it lags: the performance report

Pause (❚❚), then **Copy report**: the report is copied, ready to paste to an agent (where the browser refuses to
copy, it is shown below the button to select by hand). `__PERF__.text()` gives the same from the console. It is
made by `src/game/perfReport.ts` and holds:

- the device, its screen and pixel ratio, and its graphics chip;
- how long loading took, by stage (as `__LOAD__`, docs/loading.md);
- every 10 s: frames a second, the middle, 90th in a hundred and longest frame, how many took over 50 ms, and what a
  frame drew (draw calls, triangles, pixels, sharpness);
- every frame over 100 ms, with the screen, what the hero was doing, and `+N shaders` when shaders were made in it;
- errors.

Under `npm run phone` and `npm run dev`, the same frame times also go to `scratch/browser-errors.log` every 10 s as
`frames` lines, with draw calls, triangles, shaders and pixels in their state.

## What the first reports from the phone said (19 December 2026)

Freezes of 3-5 s, from the title on, and the picture made softer by the game itself (sharpness 2 to 1.5). Two causes
found on the Mac with the report, both stalls that come once, at the start of play:

- **Shaders made when play began.** `compileAsync` under the loading screen leaves out what is made as it is drawn
  (shadows, the pool's mirror, what the title's view leaves out): 40-58 shaders, 0.3 s on the Mac, seconds in Safari
  on a phone. The loading screen now also draws the view from behind the hero four ways, so they are made under it.
- **Sounds made when first heard.** Each sound is made by code (foley.ts) the first time it plays: the first steps
  stalled 0.75-1.5 s on the Mac. They are now made one at a time while the title is up (`makeAhead`), except in the
  checks and scripted play, whose luck it would move.

What the phone's frame rate is in steady play is not known yet: the next report will say.

## The first report from the phone, and light quality (19 December 2026)

An iPhone on iOS 18 (4 cores, screen 951 × 537 points at 3 pixels each), full quality: **6-12 frames a second**,
75-85 ms a frame, 325-379 draw calls and 2.2-2.5 million triangles; loading 9.0 s; one stall of 4.4 s in play with no
shaders made in it (cause not known: the report now names a sound being made, if one is). When the game made the picture
softer itself (sharpness 1.75 to 1.5, 26 % fewer pixels), frames came down only 11 %: pixels are not most of it.

So a touch screen now gets **light quality** (`src/game/quality.ts`; `?quality=high` or `?quality=low` on any
device): sharpness from 1.25, a 1024 shadow map with plain edges, no pool mirror, the ground's small things drawn to
0.6 of their distance and the trees' outlines and shadows to 0.6 of theirs. On the Mac, full against light at the
same place: 2.48 against 1.66 million triangles, 375 against 340 draw calls, 3.1 against 1.2 million pixels,
180 against 112 shaders, 8 against 6-7 ms of processor work a frame (the Mac draws 60 frames a second either way).

What one frame draws, by part (Mac, light, at home; not counting the shadow pass): the forest 73 draws and 775
thousand triangles, the far valley's pictures 35 draws, the fish 24 and birds 15 (each with outline and eyes), the
books on the shelf 13. The report now says, every 10 s, how long the processor worked on the middle frame (`cpu`):
the rest of a frame is the graphics chip. That says which to cut next.

## The second report: the processor, and what it was doing (19 December 2026)

Light quality on the same iPhone: still 7-17 frames a second, 60-80 ms a frame, with sharpness already down to 1 at
951 × 537. The report's `cpu` column said **50-70 ms of each frame was the processor's own work**: not pixels, not the
graphics chip. The same work was 6-7 ms on the Mac. Profiles of steady play on the Mac (a build without minifying,
`vite build --minify false`, profiled from Chrome's DevTools protocol) found three things that should not have been
there at all:

| What | Why | Mac, per frame, before → after |
|---|---|---|
| The camera's five rays a frame tested every triangle of the land's underside and the cliff's camera stop (8,400) | each was one mesh over the whole land, so no ray could skip it | logic 2.9 → 1.2 ms: both are cut into 24 m tiles (`raySplit.ts`) |
| Every lit material's shader looked up again, twice a frame | the pass that draws what is under the water sets the camera to the swimmers' layer, where no light was; three.js counts the lights changed, and changed back | drawing 3.3 → 2.3 ms: the lights are on that layer too (`water.ts`) |
| The strike's ribbon, the dragonflies' wings, the rain, and every chip and leaf thrown by a blow, looked up twice a frame | see-through and two-sided, three.js draws them in two passes and marks them changed for each | `forceSinglePass` on each; the report now lists any such material it finds |

In all, the processor's work per frame on the Mac went from 6.7 to 4.0 ms. A phone should gain in proportion.

The stalls were the sounds. Made one at a time on the game's thread while the title was up, the three that go on and
on took 0.13-0.28 s each on the Mac (the stream, the falls, the wind): the phone's stalls of 1-2.3 s on the title. All
118 are now made in a worker (`foleyWorker.ts`), away from the game; where a browser will not make a worker, one at a
time as before. The report names a sound made during any long frame. The first key or touch also makes the browser's
sound system (`unlock`, 0.6 s on the Mac); on a phone that falls on the tap that leaves the title.

Tried and found not to matter: the 209 rays of a blow's notch against the whole tree (now against the wood only,
which is right anyway, but the time of a blow did not change on the Mac); giving the far trees shadows so near and far
share a shader (in this three.js taking shadows is a switch in the shader, not another shader; undone).

## The first time: stalls that came once (19 December 2026)

After the fixes above the phone was smoother, with a freeze at the first movement and at the first blow on a tree.
Watched frame by frame on the Mac (every frame over 25 ms, and every shader made or thrown away):

- **Dust, chips, sparks: a shader made, thrown away, and made again.** Each particle had its own material, thrown away
  as it faded; with the last of a kind gone, three.js deleted its shader, and the next puff of dust from his feet made
  it again, at every setting off. Now one of each kind is kept for good, never drawn, and its shader made under the
  loading screen (`Particles3D.keepers()`, `src/game/warmup.ts`).
- **The first blow on a tree: three shaders.** A struck tree is taken out of the woods' shared drawing and drawn alone,
  which needs other versions of its wood, leaf and outline shaders. A copy of each tree model is now kept in the same
  never-drawn group, and the notch's material with them.
- **Putting a tool on the body: 0.18 s on the Mac** (`Equipment.carry`, measuring where it hangs). Its rays went at the
  skinned body, which works out every vertex from the bones for each ray. In the bind pose a skin lies where its plain
  mesh does: 40 rays at both gave the same hits within 1.3 mm, in 54 ms against 374. The rays now go at plain copies.

After: no shader made in play from the title to the third blow, no frame over 25 ms but one of 32 ms at the very
first step, and none over 6 s of walking.

## The third report: 24 frames a second, and one stall at the first step (19 December 2026)

Light quality after the fixes above: **24 frames a second, 16 ms of the processor's work a frame** (from 54), no shader
made in play. One stall of 3.4 s at the first movement, with no shader in it; on the Mac the same moment is one frame
of 32 ms, a hundred times less, where the processor is only some eight times faster: something of the phone's own.
The report now says, for each long frame, how much of it was the game's work and how much of that was drawing (the rest
is the browser: an event, its sound, collecting rubbish, the graphics driver), and notes how long starting the sound
took and in what state it was left. Sound is also started on `touchend`, the only touch iOS lets start it.
