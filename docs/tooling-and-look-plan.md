# Tools, look and systems: a prompt plan

Written 20 December 2026. The owner wants a game that plays well and looks good without everything in it being made
by hand. The rule this plan follows: **hand-make only what the player looks at closely or touches** (the hero, his
moves, what he builds, the book and reader, the story's set pieces), and get the rest from libraries, free collections
and rules that generate. This page is a series of prompts, one per session, as in [strength-plan.md](strength-plan.md).
Each is self-contained: paste it as it is.

## What exists (so no prompt starts from nothing)

- Runtime dependencies are `three` and `leafthrough` only. No physics, pathfinding, post-processing, test runner,
  linter or CI. No `.github/workflows`.
- `scripts/play.mjs` plays the game headless and already runs on Linux with software rendering
  (`--enable-unsafe-swiftshader`), so the checks can run on a hosted machine.
- Checks run by hand: `build`, `check:assets`, `check:creatures`, `check:frame`, `check:uses`, `check:gait`.
- Already in the game: toon shading with outlines (`src/engine3d/toonMaterial.ts`), hit-stop, camera shake, particles
  (`fx3d.ts`), tone mapping in `daylight.ts`, a sky in `weather.ts`, rocks made in code, quality tiers
  (`src/game/quality.ts`), features that plug in by one line (`featureList.ts`).
- `public/assets` is 120 MB: 162 PNG, 39 GLB, 33 JPG. All sound is synthesised (`src/game/sound/`).
- `game.ts` is 3,832 lines; `noUnusedLocals` is off.

## Order, and what can run side by side

| Phase | Prompts | Why here | Side by side? |
|---|---|---|---|
| A. The checks that exist, run every time | 1 CI, 4 lint and dead code | Nothing new is tested: what is already checked by hand is checked on every push | 1 first. 4 alone, in a quiet window |
| B. Lighter and faster | 5 compressed assets, 6 mesh queries, 7 install on a phone | Makes room on the phone for phase C | All three together |
| C. The look | 8 post-processing, 9 shadows, 10 atmosphere, 11 scanned materials | The largest gain in looks for the least handwork | 8 first (the others are judged through it). Then 9, 10, 11 together |
| D. A world from rules | 12 trees, 13 scatter, 14 prop kits | Fills the woods and the valley | 12 and 14 together; 13 after 12 |
| E. Systems that make moments | 15 pathfinding, 16 behaviour trees, 17 recorded sound, 18 physics pilot | Each new creature and thing then costs numbers, not code | 15 then 16. 17 and 18 any time after A |
| Held back | 2 kept pictures, 3 unit tests | Only for what the owner has called settled; see the end | When asked for |

**No tests on what is not settled** (the owner, 20 December 2026). A test fixes a thing in place, and most of this game
is still being decided: the look is about to change in phase C, and the reader's levels, the save and the pose rules
are still moving. So this plan adds no test of how anything should look or behave. CI (prompt 1) only runs the checks
that already exist. Prompts 2 and 3 are held back, at the end of this page, each to be used on one part at a time when
the owner says that part is settled. Until then, a prompt that changes the look compares before and after once, on a
sheet of pictures sent to the owner, and keeps nothing.

A rough size for the whole: five to six weeks of sessions if done one after another, about half that with the side-by-side
ones in worktrees.

## Decisions that are the owner's

1. **Licences.** This plan uses CC0 sources only (Poly Haven, ambientCG, Quaternius, KayKit, Kenney, Freesound's CC0
   filter) and the Sonniss GDC bundles (royalty-free, own licence). Say if any is not wanted. Each prompt that downloads
   asks before the first download and lists what it took in `docs/credits.md`.
2. **What is settled.** Prompts 2 and 3 wait for the owner to name a part as settled (a view, a rule, a format).
3. **The formatting commit** (prompt 4) touches every file once. It needs a moment when no other session has
   uncommitted work.
4. **Physics** (prompt 18) is a pilot on logs only. Whether it goes further is decided from its report.
5. **How strong the look is** (prompt 8): the prompt makes three grades to choose between; the owner picks from pictures.

## Every prompt starts with this

> Read AGENTS.md and docs/tooling-and-look-plan.md first. Work on a branch from `main`, in a worktree. A new part of
> the game is a feature (docs/adding-a-feature.md); do not wire it into `game.ts`. Measure before and after with the
> project's own checks (`npm run build`, `npm run check:frame`, and the ones the prompt names) and report the numbers.
> Light quality (`?quality=low`) must not get slower: say what it costs there. Ask before downloading anything or
> sending anything to a service. Stage only your own files. Write what you learn in docs/tooling-and-look-plan.md under
> the prompt's heading, and add any new tool to the table in AGENTS.md in the same change.

---

# Phase A: the checks that exist, run every time

## Prompt 1: the checks run on every push

> Add `npm run check`, which runs `build`, `check:assets`, `check:creatures`, `check:frame`, `check:uses` and
> `check:gait` in that order and stops at the first failure with its name. Add `.github/workflows/check.yml` that runs
> it on every push and pull request on Ubuntu, with Chrome installed and `CHROME` set. Time each check there. Any that
> takes over five minutes, or that does not give the same answer twice under software rendering, goes to a second job
> that runs nightly and on demand; say which and why. `?verify` (3.5 minutes) is in the nightly job.
>
> Done when: a push shows a green or red mark with the failing check's name; a deliberate break (a texture over budget)
> turns it red; the time of each check on CI is written here.

## Prompt 4: lint, format, and what nothing uses

> Only when no other session has uncommitted work (ask the owner). Add Biome with the formatter set to match the
> code as it is as nearly as possible (measure: choose the settings that change the fewest lines). One commit that only
> formats, listed in `.git-blame-ignore-revs`. Then lint rules as warnings; make errors of the ones with no present
> offenders. Run `knip` and report files, exports and dependencies nothing uses (`@mediapipe/tasks-vision`, leftovers of
> the first hero); remove only what is plainly dead, list the rest for the owner. Turn on `noUnusedLocals` if the count
> is small enough to fix in the session; otherwise report the count.
>
> Done when: `npm run lint` is in `npm run check`; the build and every existing check give the same result before
> and after the formatting commit.

---

# Phase B: lighter and faster

## Prompt 5: textures and models compressed for the graphics chip

> Add a build step (`npm run assets`, with `@gltf-transform/cli`) that writes, beside each model and texture the game
> loads, a compressed one: textures as KTX2 (UASTC for normal maps, masks and anything with hard edges such as the
> hero's skin and iris masks and the reader's screen; ETC1S for the rest), geometry with Meshopt. Sources stay as they
> are; outputs go where the loader looks first. Wire `KTX2Loader` and `MeshoptDecoder` into `src/game/assets.ts` and
> `src/engine3d/glbLoader.ts`, falling back to the source. Measure before and after: bytes downloaded and time
> (`npm run load-time`), graphics memory for textures (`renderer.info`, and a sum of width × height × bytes a pixel),
> and a dozen pictures from fixed views compared once, before against after (`pixelmatch`, nothing kept). Any picture
> that changes visibly gets the lossless setting; list which. Teach `check:assets` to
> fail when a source is newer than its compressed copy.
>
> Done when: download size and texture memory are each down by at least half; no picture differs to the eye; the phone report
> (docs/playing-on-a-phone.md) is taken before and after if the owner has the phone to hand.

### What was done and learned (20 December 2026)

Measured first, with a new run, `npm run play -- "?fair" run=scripts/runs/texture-memory.js`: every texture the
scene's materials use, its size on the chip, and the files fetched. That changed the work.

| | Textures on the chip | Asset files fetched to start |
|---|---|---|
| Before | 161.2 MB | 25.8 MB |
| The same picture decoded once (no packing: `?packed=0`) | 119.5 MB | 25.8 MB |
| With the packed copies | 65.5 MB (64.3 in light quality) | 24.3 MB |
| A build's `assets/` folder | 152.5 MB | 83.9 MB |

- **A quarter of the memory was the same pictures many times over.** Each tree, log, bench and ivy model carries its
  own copy of the same bark and leaves, and each copy was decoded and sent to the chip again. `glbLoader.ts` now
  decodes each different picture once (`sharedSource`). No change in looks; nothing to build.
- **`npm run assets`** (`scripts/assets.mjs`) makes the packed copies in `public/assets/_packed/` (ignored by git;
  `npm run build` and `npm run phone` make them first; `npm run dev` without them loads the sources). The game looks
  there first (`fetchAsset` for models, the new `loadTexture` in `src/game/assets.ts` for pictures). `?packed=0` loads
  the sources. `npm run check:assets` fails when a copy is not made from its source as it is now.
- **The target "download down by half" was wrong.** The sources are already JPEG and PNG, small to download and large
  on the chip. KTX2 that is nearly as drawn (UASTC) is two to five times a JPEG's size to download for a quarter of its
  memory; the softer kind (ETC1S) is smaller than both. So: UASTC for the outfit's atlas and masks and for creatures,
  ETC1S for bark, leaves, the house and stone (`RULES` in the script). Memory is down 59%, the download 6%.
- **Not packed, and why:** hair (the game reads its pixels: `heroHairMesh.ts`), `hero_master.glb` and the armour set
  (their own pictures are never drawn, so packing only made them bigger to download), the book's cover and anything
  drawn to a canvas, `reference/`.
- **Geometry is untouched** (no Meshopt, no quantising): the pose lab and the checks read the skin's points, and the
  models are 14 MB of a 24 MB download that the server's own compression already shrinks. Not worth the risk yet.
- **What `check:frame` caught.** The first packed models drew 317 thousand triangles more at home: the library writes
  a vertex's attributes interleaved by default, three then gives another kind of attribute, and `farModel.ts` would not
  simplify it. Fixed in the script (`VertexLayout.SEPARATE`). Anything that rewrites a model must keep its layout.
- **Compared once, nothing kept** (`node scripts/compare-shots.mjs src1_ pk_`, six views): two runs of the sources
  differ by 0.0 to 0.4 of 255 a pixel (the bird moves); sources against packed by 1.6 to 3.6. Close up, the outfit
  (UASTC) is the same; bark (ETC1S) loses a little of its finest grain at arm's length.
- **A build no longer carries what the game never fetches** (`leanBuild` in `vite.config.ts`): `assets/reference`
  (50 MB of drawings) and the source of anything packed.
- **Not done:** the phone's own report before and after (needs the phone).

What is left on the chip, largest first: the forest floor's painted canvas (2048², 21 MB, the same in light quality),
the book's cover (2000×1194, 12 MB, at home whether or not a book is open), the outfit atlas (5.3 MB packed).

## Prompt 6: fast questions of a mesh

> Add `three-mesh-bvh`. Use it first where a check is slow or coarse: limbs and held things inside the body in the pose
> lab, skin depth in the log (`scripts/runs/log-contact.js`), `__POSE__.fuzz`. Each must give the same verdicts as
> before (run old and new side by side on the same seeds) and report its time before and after. Then one use in play:
> the camera keeping out of the cave's walls and the rocks (`src/game/hero/followCamera.ts`), behind a switch
> `?camhit=0` to compare.
>
> Done when: the fuzz gives the same answers and its time is written here; the camera does not pass through the cave
> wall from any of eight sides (a run in `scripts/runs/` that proves it).

### What was done and learned (20 December 2026)

`three-mesh-bvh` (0.10) is in, and used in the two places where measuring showed a mesh was being questioned slowly.

| | Before | After | The same answers? |
|---|---|---|---|
| `__POSE__.fuzz(110, seed)`, one seed | 7.0 s | 1.7 s | Yes, on seeds 1 to 8: the same limbs found in the same bones at the same depths |
| One question of the skin (`SkinInside.measure`, standing: 170 points, 13,170 skin points) | 69 ms | 12.8 ms | |
| The camera's five rays of a frame, in the cave (Mac) | 1,553 µs against 209 tiles | 19 µs against 4 meshes | Yes: over 240 camera places the distances add up to 827.76 m and 827.75 m |

- **The skin inside the body** (`src/game/labs/poseSkin.ts`). Nearly all of the fuzz's time was this one question: how
  many times the rest of the body's surface wraps round a point, a sum over every triangle for each of 170 points.
  Now a tree of boxes over the posed skin (fitted again to each pose, 1 ms) is asked first: twelve rays from the
  point, each leaving of the surface counting one and each entering taking one away. All but one of them even means
  outside, and that settles most points. The rest get 48 rays, and only a point that comes out between 0.2 and 0.8
  gets the whole sum. `__POSE__.skinExact(true)` asks the whole sum of every point, as before. Baking a move asks the
  same question every third frame, so bakes are quicker by the same measure (not timed).
  **To prove it again:** `npm run play -- "?pose&body=hero_base&seeds=1,2,3,4" run=scripts/runs/fuzz-time.js`.
- **The camera** (`forRays` in `src/game/world/raySplit.ts`). The plan was wrong here: the camera already kept out of
  the cave's shell, the outcrop's wall and its rocks, by cutting each into tiles so a ray tested fewer triangles. It
  still cost 1.5 ms a frame in the cave on the Mac, which on a phone is a good part of a frame. Each is now one
  invisible mesh with a tree of boxes. `?raytiles` cuts tiles as before, to compare (the plan's `?camhit=0` would
  have turned off something that was already on).
  **To prove it again:** `npm run play -- "?cave" run=scripts/runs/camera-walls.js`: ten places in and by the cave,
  eight sides, three heights; the line from his head to the camera crosses no drawn rock in any of the 240.
- **Not done, because a tree would not help:** the log's contact (`scripts/runs/log-contact.js`) and the skin in held
  things test each skin point against a round shape by arithmetic, which is already as quick as it can be. The
  animation check's own body probe (`verify.ts`) asks the same wrapping question as the fuzz and could take the same
  change; `?verify` plays in real time, so it would not finish sooner.
- Not checked: the frame time on a phone in the cave before and after (the report's `cpu` column there will show it).

## Prompt 7: on the phone's home screen

> Add `vite-plugin-pwa` to the phone build only: a manifest (name, icons, landscape, full screen) and a service worker
> that keeps the game's files so it starts with no network. A new build must replace the old on next start, and the
> saved house must survive it. Write the steps to install on iOS and Android in docs/playing-on-a-phone.md.
>
> Done when: installed, it starts in aeroplane mode; after a new build it shows the new version on the second start;
> `npm run load-time` on a second visit is reported.

### What was done and learned (20 December 2026)

Done, and proved on the Mac by `npm run check:pwa`: the phone's build installs, starts with its server stopped with no
file missing (3.1 s), plays the old build on the first start after a new one and the new on the second, and keeps what
was saved. 60 MB in 225 files are kept. The whole account, and how to install, is in docs/playing-on-a-phone.md.

- **Not done, and the owner's to choose:** a phone only keeps the game from https or localhost, and `npm run phone`
  serves plain http on Wi-Fi. The three ways (a cable to an Android phone, a trusted certificate, a web host) are in
  that document; `npm run phone` serves https by itself once a certificate is in `scratch/cert/`. Until one is chosen,
  the phone plays as before and nothing is kept. Moving to https also starts a new save on the phone.
- The check's first run found the hero bald with no network (a HEAD request). Fixed.
- `npm run load-time` had been failing in a fresh browser since the creation screen was added. Fixed.

---

# Phase C: the look

## Prompt 8: one chain of full-screen passes, and a grade for each hour

> Add the `postprocessing` library (pmndrs) as a feature that owns the final render: soft shadow in creases and under
> things (`n8ao`), a little bloom on sky, water glints and fire, and a colour grade from a lookup table that changes
> with the hour (dawn, day, dusk, night; driven by `src/game/world/daylight.ts`). The outlines and tone mapping that
> exist must come out as now or better; say how they sit in the chain. Three strengths of grade (plain, warm,
> storybook) as `?grade=`, for the owner to choose from a contact sheet of a dozen fixed views (cave, falls, pool, home, woods, valley; morning, noon, evening) at each. Tiers: full
> quality gets all; light quality gets the grade only, merged into one pass. `?post=0` turns it all off. Impact words
> and HTML screens are not graded.
>
> Done when: `check:frame` and `scripts/runs/frame-cost.js` before and after, in both qualities, are written here; light
> quality loses under one millisecond a frame; the contact sheet is sent to the owner, who chooses.

### What was done and learned (20 December 2026)

The chain is built (`src/game/picture.ts`, a feature with a new `draw` hook) and **is off unless a grade is asked for**
(`?grade=plain`, `warm` or `storybook`), because it costs more than the plan allowed and which grade is the owner's to
choose. The sheets to choose from: `scratch/shots/grade_morning__sheet.jpg`, `grade_noon__sheet.jpg`,
`grade_evening__sheet.jpg` (six views, each as it was and with the three grades).

- **How it sits with the outlines and the tone mapping.** The world is drawn into a buffer exactly as to the screen:
  three develops a picture (tone mapping by material, the screen's colour space) only for the screen or a headset's
  buffer, so the buffer is marked as a headset's. The outlines are meshes and come with it. With every part off the
  picture is the old one: over four views the difference is 0.00 to 0.11 of 255, which is what two unchanged runs differ
  by. Shade (n8ao, half size), bloom (three's, quarter size) and the grade then work on the developed picture.
- **The grade is arithmetic, not a lookup table:** a tint for the dark, one for the light, contrast, colour and dark
  corners, set for night, dawn, day and dusk and blended by the hour (`GRADES` in picture.ts). A painted table could
  take its place later; nothing else would change.
- **Two things had to be taught that the main picture may be a buffer:** the water (it skipped its own set-up and went
  dark and flat: `isMainPicture`, `copyDrawnSoFar` in `src/engine3d/screenBuffer.ts`), and `shot=` with `view=` in
  `npm run play` (it drew past the chain: `g.draw()`).
- **What it costs, and the plan's limit is not met.** On the Mac's chip at 2560×1440 (`frame-cost.js`'s size; the
  machine was busy and the same view read ±3 ms between runs):

  | | A frame without | With | |
  |---|---|---|---|
  | Light quality, the grade only | 10.6 to 24 ms | +4 to +5 ms | the plan allowed 1 ms |
  | Full quality, shade + bloom + grade | 12 to 34 ms | +10 to +20 ms | |
  | The same with no smoothing in the buffer (`?ms=0`) | | grade +0 to +1.5 ms; all +1 to +10 ms | edges are then jagged |

  **Nearly all of it is the smoothing of edges.** Any pass over the finished picture has to bring the four-sample
  picture down to one first, and that alone is 4 ms at this size, whether the world is drawn into our buffer or to the
  screen and copied (both were tried; light quality uses the copy, which needs no buffer of its own). Without smoothing
  the grade is free. So the choice is not which effects but how edges are smoothed: as now (and pay 4 ms at this size
  before any effect), or in the last pass (FXAA: nearly free, slightly softer thin lines), which would also let the
  canvas itself go unsmoothed (`?aa=0`), and that alone made the plain frame about 15% cheaper.
- `check:frame` passes without it (it is off) and with it (`&grade=warm`, full quality, home: 502 draws against 482).
- **Seen, not explained:** one run of the sheets had the hero with no hair in every picture; the next run and single
  shots had it. His hair is fetched differently since prompt 7 (`heroHairMesh.ts`); if it is seen again, look there
  first.
- Not done: the creation screen draws by itself and is not graded; shade is drawn over see-through things (mist at
  the foot of the falls is a little darker); nothing was measured on a phone.

**For the owner to choose:** a grade from the sheets; and whether edges may be smoothed in the last pass instead, which
is what makes any of this affordable on the phone.

### Chosen and changed, later on 20 December 2026

The owner chose **storybook**, and to try smoothing the edges in the last pass. That is now how the game draws:
the canvas and the buffer keep one sample a point, the last pass smooths the edges (FXAA, five readings, in
`picture.ts`), and the storybook grade is on; shade and bloom in full quality only. `?smooth=msaa` smooths as before,
`?grade=plain|warm|none` changes the grade, `?post=0` is the game as it was. In the checks and labs the pass only
smooths edges: nothing there is shaded, bloomed or graded.

A whole frame on the Mac's chip at 2560×1440 (`scripts/runs/frame-whole.js`: the middle of 30 frames, taken twice):

| | cave, looking out | woods | home |
|---|---|---|---|
| Light quality, as it was (`?post=0`) | 10.7 ms | 18.5 | 23.5 |
| Light quality now: FXAA, storybook grade | 8.9 | 16.4 | 18.9 |
| Full quality, as it was | 12.4 | 29 | 30 to 41 |
| Full quality now: FXAA, shade, bloom, storybook | 17 | 33 | 30 |
| The same without shade (`&shade=0`) | 13.2 | 27.5 | 25 |

So light quality **gained** 2 to 4.5 ms a frame with the grade on, where the plan allowed a loss of one; full quality
pays 0 to 5 ms, nearly all of it the shade. `check:frame` and `check:creatures` pass. Close up
(`scratch/shots/fx_msaa_near_c.jpg` beside `fx_fxaa_near_c.jpg`) the ink lines hold; the finest paint in leaves and
grass is a little softer. Not seen on a phone, where the screen draws one point for each of its own and the softening
may show more: `?smooth=msaa` there to compare, with the report's frame times.

## Prompt 9: shadows sharp near him and steady far off

> Replace the sun's single shadow map with cascades (three's CSM addon, or the same done by hand if it does not sit with
> the toon material), in full quality only. Compare at home, in the woods and at the valley view, noon and evening:
> shadow edge on the ground at his feet, shimmer while the camera turns (film ten seconds, count changed pixels in a
> still region), and frame cost. Rain's shelter map (docs/water.md, "Rain that meets everything") must still agree.
>
> Done when: the numbers are here; `check:frame` passes; nothing sheltered gets wet in `?water&rain`.

### What was done and learned (20 December 2026): not built, and why

Cascades were not built. What was looked at first says they would buy little here and cost a great deal.

- **Near him the shadows are already sharp:** one map of 2048 points over 26 m is 1.3 cm a point, and it steps by whole
  points as he moves.
- **Far from him there is little ground to see a shadow on.** `?shadowreach=2` (full quality; kept as a switch) makes
  the one map reach twice as far each way at the same sharpness. From above, home and woods, the two pictures are
  nearly the same (`scratch/shots/sh1_home.jpg`, `sh2_home.jpg`): trees cast a shadow only within 24 m of him
  (`forest.ts`), and from the play camera the ground beyond 13 m is behind grass and trunks. It adds 9 draws and 30k
  triangles to the shadow pass, and put the cave 3 draws over the frame budget.
- **three's cascades have to be written into every lit material.** The game's are its own (toon, water's light,
  wetness, rocks, hair), each changed as it is compiled: weeks of risk to every one of them for the little above.
- The map's step was a 2048th of its width whatever the map's size, so half a point in light quality. It is now by the
  map's own width. A measure for edges that crawl (`scripts/runs/shadow-crawl.js`) showed no difference, and cannot
  yet tell shadows from trees changing their detail: it is kept with that said in it.
- Frame times could not be compared: the machine was busy and the same view read 17 ms and 30 ms an hour apart.

Worth coming back to only if the world opens up (a meadow, the valley), where far ground is in view.

## Prompt 10: air, distance and clouds

> Try `@takram/three-atmosphere` and `@takram/three-clouds` for the sky, distance haze and clouds, driven by
> `daylight.ts` and `weather.ts`, as a feature beside the present sky (`?sky=new`). The valley view is the test: the
> village and far woods should fade to the sky's colour with distance, and weather should come from cloud cover, not a
> flat tint. If the libraries cost too much on the phone, keep them for full quality and give light quality the haze
> alone as a formula in the fog. Say plainly if they are not worth it and the present sky with better haze is.
>
> Done when: valley, home and pool at four hours, fair and rain, old beside new on one sheet; frame cost in both
> qualities; the owner chooses.

## Prompt 11: scanned stone, bark and soil under the toon shader

> Ask before downloading. From Poly Haven and ambientCG (CC0) take 1K or 2K sets (colour, normal, roughness) for: two
> rocks, wet rock, cave wall, bark, forest soil, moss. Put them through the toon material so they keep the game's
> style (flatten the colour's contrast, keep the normal for the bands of light); try each on the rock lab first
> (`__ROCK__.skin(url)`, `npm run play -- "?rock" run=scripts/runs/rocks.js`), then the ground and the cave. Compare
> with the painted textures on one sheet. Compress with prompt 5's step. Then mark in docs/gemini-art-brief.md which
> drawings are no longer needed. List every file and its source in `docs/credits.md`.
>
> Done when: the sheet is with the owner; texture memory before and after; `check:frame`; no tiling seen from the
> game's camera at home, the pool and the cave (pictures).

---

# Phase D: a world from rules

## Prompt 12: trees from a seed

> Try `ez-tree` (MIT) for the woods: two or three kinds defined by numbers, each tree from a seed, built once and drawn
> as instances with the far models and the limits `src/game/world/forest.ts` has now. If its meshes are too heavy,
> generate offline into GLBs (twelve of each kind) and keep the instancing. The trees must take the toon material,
> the wind, the rain and wetness, chopping (`src/game/home/woodcutting.ts`) and the birds' perches. `?trees=old` to
> compare.
>
> Done when: a sheet of twelve trees of each kind beside the present ones and the hero for scale; `check:frame` and
> `frame-parts.js` before and after; a tree still falls to the axe (`check:uses` and one picture).

## Prompt 13: the forest floor placed by rule

> A scatter pass, as a feature, that places small things from rules and a seed: moss on north faces and near water,
> ferns in shade, mushrooms under old trees, stones in the stream bed, fallen sticks under trees, nothing on steep
> ground or on paths or in the house's plot. Rules are data in one file (what, where it likes, how dense, how big).
> Drawn as instances, only near him, within light quality's budget. Special finds stay placed by hand and the scatter
> keeps clear of them. A top-down picture coloured by kind (`npm run play -- ... run=scripts/runs/scatter-map.js`)
> shows the whole map at once.
>
> Done when: the map and four ground-level pictures; the same seed gives the same woods twice; `check:frame`.

## Prompt 14: ready-made props, checked on the way in

> Ask before downloading. Write `tools/import_prop.mjs`: takes a GLB from a CC0 kit (Quaternius, KayKit, Kenney),
> scales it to metres against a stated real size, moves its origin to the ground, puts the toon material on, compresses
> it, and prints a report like the animals' (triangles, texture size, closed or not, on the ground); over budget fails.
> A prop lab (`?prop=<name>`) shows one beside the hero in the game's light. Bring in a first set for the valley's
> village seen from far (six houses, fences, a cart) and for the house (pots, a bucket, baskets). Credits in
> `docs/credits.md`.
>
> Done when: each prop's report passes; a sheet of all with the hero for scale; the village seen from the cliff view,
> before and after.

---

# Phase E: systems that make moments

## Prompt 15: animals that find their way

> Add `recast-navigation-js` (WASM). Build a walkable map of the land from the level's solid things (rocks, trees,
> the house, water deeper than the animal wades), rebuilt in tiles when a tree falls or something is built. Give the
> boar path following for its charge, its backing off and its way home; keep its present mind for everything else.
> `?navmesh` draws the map. Measure in `scripts/runs/animal-combat.js` and a new run that puts a rock between boar and
> hero from eight sides: does it reach him, how long, does it ever walk through anything. `check:creatures` must pass.
>
> Done when: the boar goes round the rock in all eight cases; build time and memory of the map; frame cost with five
> animals pathing.

## Prompt 16: tempers as data

> After prompt 15. Move the boar's mind into a behaviour tree (`mistreevous`, or a small one of our own if that is
> less code than the adapter): warn, charge, back off, go home, eat, drink, as nodes with numbers. Then write the
> slime's and the rabbit's as trees from the same nodes, and show a fourth (a wolf: follows at a distance, comes in
> when his back is turned) as a tree only, with no new code, to prove the point. The creature lab shows the tree and
> the node that is running. docs/animal-combat.md says how to give a new animal a temper.
>
> Done when: `animal-combat.js` gives the same outcomes as before for boar, slime and rabbit; the wolf's tree runs in
> the creature lab on the boar's body.

## Prompt 17: recorded sound under the made sound

> Ask before downloading. From Freesound (CC0 only) and the Sonniss GDC bundles take: footsteps on soil, leaves, stone,
> wood and in water (six of each); axe on wood, wood on wood, a log dropped; stream, falls, rain on leaves, wind in
> trees; birds at dawn; the boar. Trim, level and store as small Opus files, loaded after the game starts. Layer under
> the synthesised sounds in `src/game/sound/`, which stay for variation; pick by ground under his foot. Each has a
> button in `?sounds` with old, new and both. An agent cannot hear: send the owner recordings of a walk across each
> ground, the axe and the falls, old beside new. Credits in `docs/credits.md`.
>
> Done when: the owner has heard them and chosen; added download size and `npm run load-time`; `npm run play --
> sounds=all` passes.

## Prompt 18: physics, tried on logs only

> A pilot, to decide. Add Rapier (`@dimforge/rapier3d-compat`) as a feature that owns only logs and sticks that are
> not in his hands and not built into anything: they fall, roll down slopes, come to rest on each other, and can be
> stacked. The land, rocks and house are fixed shapes in it. When he takes a log it leaves the physics world and the
> baked move plays as now; when he puts it down or drops it, it goes back in with his hand's speed. Fixed time step,
> same result twice from the same start (prove it). Nothing of the hero is simulated. Measure: `check:uses` and
> `log-sweep.js` unchanged; a log dropped on the slope by the stream comes to rest and can be taken again from where it
> stopped; cost per frame with 40 logs asleep and with 10 moving, in both qualities; WASM size and load time.
>
> Then report, for the owner to decide: what it would take, and what it would buy, to extend it to (a) furniture set
> down and things knocked over, (b) him going limp when the boar throws him, (c) the character's collision with the
> world. Recommend one or none.
>
> Done when: a film of logs dropped on the slope and of a stack of five; the numbers; the report.

---

# Held back until a part is settled

## Prompt 2: pictures compared against kept ones (held back)

Not before the look is chosen (after phase C), and then only for the views the owner names as settled. Kept pictures
for CI would be made on CI, since software rendering and Metal do not give the same pixels.

> Add `npm run check:shots`. It takes pictures with `scripts/play.mjs` from fixed views at fixed hours, with chance and
> time held still (`src/game/repeatable.ts`), of these settled views only: <the owner's list>. Adding a view later is
> one line.
> It compares each with a kept picture (`pixelmatch`, a dev dependency) and fails over a threshold, writing the two
> pictures and their difference side by side to `scratch/shots/diff/`. `npm run check:shots -- accept` replaces the
> kept ones. Kept pictures for CI are made on CI (an `accept` job run by hand) and live in `tests/shots/ci/`; a second
> set for macOS in `tests/shots/mac/` with a looser threshold. First prove each view comes out the same twice; drop or
> fix any that does not, and say what moved.
>
> Done when: two runs with no change pass; moving the sun by half an hour fails with a readable difference picture;
> it is in `npm run check` and in docs/playing-from-a-command.md.

## Prompt 3: fast tests for the parts that are only arithmetic (held back)

Only for the parts the owner names as settled; the list in the prompt is of candidates, not a decision.

> Add Vitest (`npm test`), in Node, no browser. Write tests only for these, which the owner has called settled: <the owner's list>.
> Candidates, when their time comes: the reader's experience, levels and
> points; the book catalogue's search; `effort` and `useSeconds` in `src/game/hero/interaction.ts`; the save format
> (what is written reads back the same; an old save still loads); `scripts/motion/jumps.mjs` and `stops.mjs` on a small
> made-up move. Then see whether the pose rules in `src/game/labs/poseRig.ts` can be judged without a renderer: if so,
> a test that 200 seeded random poses give the same verdicts as today (kept in a file), so a change to the rules shows
> exactly which verdicts moved. If they cannot, say what ties them to the browser and what it would cost to untie.
>
> Done when: `npm test` runs in under ten seconds and is in `npm run check`; breaking a level threshold fails a test.

---

## What was learned

*(Each session writes under its prompt's heading above, and anything that cuts across prompts here.)*
