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

## Installed, with no network (20 December 2026)

The phone's build is now an installable app (`vite-plugin-pwa`, in `vite.config.ts`, for `--mode phone` only): a
manifest (The Spire, full screen, landscape, icons in `public/icons/` from `node scripts/icons.mjs`) and a service
worker that keeps every file the build holds, 60 MB in 225 files, whatever their kind. Hair styles that only `?hair=`
asks for (30 MB) are left out, and kept from the first time one is tried. Once kept, the game starts with no network
and with the Mac off.

**A new build** is fetched in the background on the next start with the Mac in reach; that start still plays the old
one, and the start after it plays the new. Only files that changed are fetched again. Which build a phone is running is
on the first line of the performance report (`build 2026-12-20T13:47:27 (kept on this device)`) and in
`document.documentElement.dataset.build`.

**The saved house and the hero's look are not touched** by any of this: they are in the browser's own storage for the
address, and the service worker only manages its store of files.

**It needs https, or localhost.** A browser runs a service worker only from a secure address, and
`http://192.168.0.179:5182` is not one: there the game plays exactly as before and keeps nothing. Three ways to a
secure address, the owner's to choose between:

| Way | For | What it takes |
|---|---|---|
| The phone's own `localhost`, over a cable | Android | `adb reverse tcp:5182 tcp:5182` on the Mac, then open `http://localhost:5182` in Chrome on the phone. No certificate. |
| A certificate the phone trusts | iPhone and Android, on Wi-Fi | `mkcert` on the Mac (`mkcert -install`, then `mkcert -key-file scratch/cert/key.pem -cert-file scratch/cert/cert.pem 192.168.0.179 localhost`), and its root certificate put on the phone and trusted there (iPhone: send `rootCA.pem` to it, install the profile, then Settings → General → About → Certificate Trust Settings). With the two files in `scratch/cert/`, `npm run phone` serves over https by itself. The Mac's address must stay the same. |
| The build on a web host with https | Any phone, anywhere | Upload `scratch/dist-phone/` to a static host. This puts the game on the internet. |

**Chosen, 20 December 2026: the certificate.** `mkcert` is installed and the certificate made for `192.168.0.186`, in
`scratch/cert/` (not in git), with the root certificate to put on the phone beside it as `rootCA.pem`. If the Mac's
address changes, make it again with the new address.

A self-signed certificate that the phone has only been told to go past is not enough: Safari and Chrome both refuse a
service worker over it.

**The address is the save.** A phone that has played at `http://192.168.0.179:5182` has its house saved under that
address. At `https://…` it starts with no house and no hero.

To install: on the iPhone, Safari → Share → *Add to Home Screen*; on Android, Chrome → menu → *Install app* (or *Add to
Home screen*). Open it once with the Mac in reach and leave it on the title a minute, for the files to be kept.

**The check** is `npm run check:pwa` (`scripts/pwa-check.mjs`, about a minute): it builds the phone's game into
`scratch/dist-pwa`, serves it on localhost to a fresh Chrome, waits until the files are kept, stops the server and
starts the game again, builds again, and looks for the old build on the first start and the new on the second, with
what was saved still there. Run it after any change to how the game fetches a file. On 20 December 2026, on the Mac
with no limit on the network: first start ready at 4.3 s, started from the kept files with the server stopped at 3.1 s,
223 files and 59 MB kept. Its first run found that with no network he had no hair: the hair's model was first asked
about with a HEAD request, which a service worker's store does not answer (`heroHairMesh.ts` now fetches it once).

Not checked: a real phone. Whether iOS shows it in landscape and full screen from the manifest, and how long 60 MB
takes to be kept over Wi-Fi, are to be seen on one. `npm run load-time` on a phone build reports almost nothing over the
wire on a first visit, because the service worker fetches the files and the limit on the network is on the page only;
time a first visit on a build made without `--mode phone`.

`npm run load-time` had waited five minutes and failed in any fresh browser since the creation screen was added,
because a browser with no hero made stops there. It now gives its browser a hero first, as the check above does.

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
| ❚❚ (top right) | Pause. Tap the pause screen to go on. **Copy report** and **Measure parts** are on it (below). |
| Do (bottom right, left of Roll) | The ring: press, drag toward an action, let go. Everything that is only a key on the keyboard: kneel (0), sit (G), lie down (B), stretch (I), hand (O), impact words (P), the reader (R), pressed as the keyboard would (`RING` in `touchControls.ts`). The way is read from where the finger went down; let go there and nothing happens. A pose (kneel, sit, lie down) is left by choosing it again. In the reader, tap its tabs and buttons; **Close**, or a tap outside it, shuts it. (Read and Pow were buttons at the top until 20 December 2026: there were getting to be too many buttons.) Checked from a script: `npm run play -- "?touch" run=scripts/runs/touch-ring.js size=390x844`. |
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

## Heat: a limit on frames, and what a frame costs by part (19 December 2026)

The phone (the foldable, open: 951 × 620 points) got hot. Its own log (`scratch/browser-errors.log`) said why: light
quality drew **22 to 45 frames a second with nothing holding it back**, so the processor and the graphics chip never
rested, and a frame was 1.4 to 2.5 million triangles. Frame time did not follow triangles: 25 ms at home with 2.5
million, 40 to 44 ms at the pool and in the cave with 1.4 to 2.2 million. What costs there is the work for each point
of the picture, not the shapes.

Two measures were made for this, both from a command, in light quality (`?quality=low`):

```bash
npm run play -- "?fair&quality=low" run=scripts/runs/frame-parts.js
```

```bash
npm run play -- "?fair&quality=low" size=2560x1440 run=scripts/runs/frame-cost.js
```

`frame-parts.js` counts draw calls and triangles for a whole frame (every pass: shadows, under the water) and for
each part of the scene, at home, the pool, the woods and the cave. `frame-cost.js` times the graphics chip: a frame
whole and with each part hidden, the chip made to finish before the clock is read; at a large size the pixels are most
of it, as on a phone. A Mac's chip is not a phone's: read the shares. Its numbers move by 1 to 2 ms between goes on
a busy Mac; a share under a tenth is not to be trusted.

What they found (Mac, light, 2560 × 1440): the forest 35 to 45 % of a frame, of which the forest floor's overlay
alone 3 to 5 ms of 22 to 28 (see-through, over all the ground in the picture, lit as a shiny thing is); the water 15
to 20 %, the surface 6.7 ms at the pool; shadows 12 %. In triangles: the forest 1.0 to 1.1 million wherever he is
(its batches are drawn all round him, behind the camera too), the outcrop's rocks 290 to 580 thousand (each rock 10
to 15 thousand, and as many again for its ink), the ground 152 thousand.

What was done:

| What | Where | Effect |
|---|---|---|
| **At most 30 frames a second in light quality** (`?fps=60`, or `?fps=0` for no limit, on any device) | `quality.ts`, `tick` in `game.ts` | 30 drawn of the 60 the screen shows; the rest of the time the phone rests. The picture is made softer only under about 25 a second now |
| Light quality starts at sharpness 1, not 1.25 | `quality.ts` | where the phone had brought itself within seconds |
| Trees beyond 24 m of him are drawn only where the camera can see (a wedge wider than the picture; chosen again when the camera has turned 10° or moved 2 m, the trees only, which costs nothing measurable). `?allround` draws all as before, to compare | `forest.ts` (`View`) | forest 1104 to 919 thousand triangles at home; 24 views compared with `?allround`, the same but for where the slime stood |
| The forest floor's overlay lit plainly in light quality (Lambert, not Standard) | `forest.ts` | the same picture; its share was 3 to 5 ms |
| The outcrop's rocks divided 0.65 as finely in light quality | `quality.ts`, `outcrop.ts` | outcrop 580 to 301 thousand triangles at the pool; the rocks' shapes the same, the ivy on them in other places (it grows by rays at them) |

In all a frame went from 2.09 to 1.78 million triangles at home, 2.28 to 1.70 at the pool, 1.86 to 1.57 at the cave.
**On the Mac the time of a frame did not change by more than the measure's noise** (23.0 to 22.4 ms at home, 28.2 to
26.9 at the pool): these are small. The limit is what rests the phone, and only where a frame takes under 33 ms (at
home, in the woods); at the pool and the cave a frame took 40 to 44 ms and the phone still works all the time there.

### Measured on the phone itself: "Measure parts" on the pause screen

The Mac's graphics chip is not the phone's, so the measure runs on the phone: pause (❚❚) where it is slow, **Measure
parts** (some seconds), then **Copy report**. `PerfReport.measureParts` (`perfReport.ts`) draws the frame whole, then
with each part hidden (each thing in the level by name, the forest as its trees, its undergrowth, its ink and its
floor, shadows, and *half the pixels*), the chip made to finish before the clock is read, and the whole frame timed
again between every two parts, since a frame's time drifts by more than most parts cost. For each part: the ms saved by
hiding it, how much of that was the processor handing the drawing over, and its share. The lines are in the report
under *what each part costs*, and under `npm run phone` they also go to `scratch/browser-errors.log` as a `measure`
line, so an agent can read them without anything being pasted. From a console: `await __PERF__.measureParts(() =>
__GAME__.step(0, true))`.

Its first go, on the Mac at the pool (1900 × 1240, light): a frame 22.5 ms; half the pixels 5.7 ms (25 %), the water
4.8, **the forest floor's overlay 4.8, though lit plainly by then**, shadows 2.3, the ground 1.9, undergrowth 1.8, the
outcrop 1.7; the trees themselves nothing that could be measured. The floor's overlay is a second see-through layer
over all the ground in the picture; without it the woods' ground is flat grey-green (tried, pictures compared), so it
stays. Painting it into the ground's own paint would save a layer: not done.

### The water, the lighter way

In light quality (`waterLook.plain` in `engine3d/waterLight.ts`, set by `quality.ts`; `WATER_PLAIN` in the shaders):
one net of light thrown up by the water on what stands near it in place of two laid over each other, the same on the
pool's bed, and one fine ripple in the glitter in place of two. In any quality the net is no longer worked out where
none of it would show (what faces away, or is out of the water's reach). Each net is four turns of sines and a square
root for every point within 4.5 m of the water, on every toon material. Pictures at the pool in both qualities look
right; what it saves was not measured apart on the Mac. The surface still takes about a fifth of a frame at the pool:
its copy of the picture behind it (to bend what is under the water) and some fourteen readings of the ripple texture
are what is left.

### A budget for a frame: `npm run check:frame`

`frame-parts.js` with `&budget` fails when a frame at home, the pool, the woods or the cave draws more than it may: in
light quality 500 draw calls and 1.97 million triangles, in full 700 and 4.4 million, about a tenth over what they drew
on 19 December 2026 (light at most 459 and 1.78 million; full 3.99 million, at the pool). Its first catch came the same
day: set at 450 draws on this branch (407 at home), it failed on main, where the house had gone from 94 draws to 146
with the same 53 thousand triangles, since the seats and the new things to build: 52 draws of next to nothing, half of
them in the shadow pass. The number was raised for it; the draws themselves are still to be looked at. Run it
after adding anything drawn in the world. Raise a number only knowing what was added, and write it here.

Not done, and where the next gain is: the forest floor painted into the ground (above); the water's surface; the
shadow pass (a tenth); and the forest's 110 draw calls. The phone's own **Measure parts** says which.
