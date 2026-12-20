# Cloth: a trial of three-drape (NeDO in WebGPU)

A test only, on its own page. Nothing in the game uses it. Tried on 20 December 2026, on the branch `feat/cloth-nedo-test`.

[three-drape](https://github.com/serdarozturk/three-drape) (Apache-2.0, v0.1.0, one maintainer) runs NeDO, a learned cloth
optimizer from NVIDIA and Dalian University of Technology, in WebGPU compute shaders. It is not on npm. It is installed
from git, pinned to commit `682ba9a`, and ships as TypeScript (hence `@webgpu/types` and `src/webgpu.d.ts`). It needs
three.js 0.160 or later; the game has 0.187.

## The cape in the game: `?cape` (20 December 2026)

`src/game/hero/cape.ts`, a feature (one line in `featureList.ts`), made only with `?cape` in the address. A cape
curved round his back, its top row pinned to his `Spine2` bone; his body without arms and hands as the collider, and
the ground. Made again where he is when he is put somewhere else (a jump of more than 1.5 m), and on a new body when
his outfit changes it. Without WebGPU it hangs still from the bone and the place line says so. To give it the hero's
model, `World` gained `heroModel()` (to read, never to move).

`&capeinfo` puts a line of numbers at the foot of the screen; `&capeacross=`, `&capedown=`, `&capedt=` (substeps a
second) and `&capeiter=` change it. Defaults: 18 × 24 (864 triangles) on a computer, 14 × 20 (560) on light
quality, 120 substeps a second and 10 iterations. `npm run play -- "?fair&cape" run=scripts/runs/cape.js` stands,
walks, runs and stops him in real time and says the cloth's speed.

In the whole game on the M1 the scene's drawing shares the chip with the cloth:

| Quality | Cape | Step | Cloth speed |
|---|---|---|---|
| full | 1,320 tris, 150/s, 15 it | 82–262 ms | 47–82% (two runs) |
| full | 864 tris, 120/s, 10 it | 96–130 ms | 68–72% |
| light | 384 tris, 90/s, 8 it | 9–10 ms | 100% |
| light | 864 tris, 120/s, 10 it | 14–17 ms | 100% |
| light | 1,320 tris, 150/s, 15 it | 27–28 ms | 99–100% |

So at full quality on this machine it does not keep up with time and the cape lags as he runs; on light quality it
has room. A phone has not been measured yet.

### How it is held and how it looks (20 December 2026)

- **Laid on his skin.** When it is made, his body as posed is put in a tree of boxes (three-mesh-bvh) and rays find
  his skin: the collar is an oval round the base of his neck (0.15 m to each side, 0.085 m behind) from the top of one
  shoulder to the other; each row below hangs 2.5 cm behind his back as it is (forearms, hands and head let through),
  widening to the hem. So it starts on him and does not have to fall into place.
- **Held by the bones under it.** Each collar point is pinned to a blend of his chest bone and the collarbone on its
  side: at the back of the neck all chest, on the shoulder all collarbone (between 4 and 12 cm out). His upper arms are
  in the collider now, so the sides rest on them.
- **Fastened.** A leather cord from each end of the collar over his collarbones to a gold brooch at the throat, on his
  chest bone.
- **Drawn as the game is.** The game's toon material; wool drawn on a canvas (a weave, long soft streaks), a gold band
  along the hem and sides, and a dark ink line at the edge; inside, a linen lining (a second mesh on the same geometry,
  drawn from the back).
- Defaults since the owner's trial: density 0.9, bend 0.02, air drag 0.15, damping 4, smoothing 0.5.

`scripts/runs/cape.js` takes close views of him standing from behind, the side and the front
(`scratch/shots/cape_view_*.jpg`).

### Blown up in the pool (21 December 2026)

On the owner's phone the cape kept up with time (98 to 100 per cent, a step of 14 to 55 ms, 560 triangles, self-contact
on: its reports in `scratch/browser-errors.log`) but blew up, its mean edge 343 then 915 per cent of its length, the
moment he waded into the pool's deep part, his feet 0.74 m below 0. The cape's floor was a plane at height 0: in the
pool the lower half of the cape was under it, and the solver shoved it up through it at once. The floor is now moved
each frame to the height of his feet. And three frames in a row with an edge past 2.5 times its length lays it on him
again at once (`blowUps`). `npm run play -- "?water&cape&quality=low" run=scripts/runs/cape-pool.js size=500x600`
stands, walks and rolls him in the deep part: mean stretch 0.2 to 0.6 per cent, nothing blown up.

Then lying on his back (B: knocked out, and B again to get up), in the shallows: the cape was caught between him and
the ground and blew up six times. Lying down is now carried like the roll: `knocked out onto his back` (and its held
pose) and `get up from his back` are in the carried moves; `World.heroMove()` says which baked move he plays, with
` (held)` once it holds its last pose. Not the held end of getting up: carried stiff from his bent back it stood out
like a board. `scripts/runs/cape-lie.js` (`&at=here` on land): no blow-ups, nothing folded. Left: as he walks out of
the held pose it flares out behind him once and settles within a second.

An `AbortError` is expected: a step under way when the cloth is taken off (a roll, laying it again) is cut short. It
is no longer shown.

### Caught folded over, and the roll (21 December 2026)

The owner saw the cape folded up on itself on his phone. `api.stats().foldedPct` gives the share of its triangles
whose inside faces away from him (hanging or streaming behind, the inside faces forward or down; folded over, part of
it faces back). `npm run play -- "?fair&cape&quality=low" run=scripts/runs/cape-folds.js size=500x600` plays strikes,
rolls, turns and runs in real time, lets him stand 2.5 s after each, and says how much is folded then, with a picture
from behind of each on one sheet (`scratch/shots/cape_fold__sheet.jpg`).

What was found, one fix at a time (folded after: three strikes / roll / run and turn / roll while walking / turn round):

| | Folded | What it looked like |
|---|---|---|
| As it was | 18 / 37 / 36 / 17 / 13% | sides folded by strikes; after a roll the whole cape **wound round his neck** like a scarf, or thrown over his head (his head is not in the collider) and caught in front of him for good |
| A wall in front of his chest, turned with him (a plane collider moved each frame) | 5–33%, laid again 3 times | nothing in front of him any more; a roll still bunched it on his shoulders |
| Through a roll (`dodge`), carried with his chest in the shape it was laid in, let go at his speed along the ground | 5 / 11 / 18 / 3 / 2%, never laid again | no bunching; folds where it passed through itself |
| And self-contact | 0–6% | clean; a step 26–38 ms against 21–23 (light quality, M1) |

Tried and dropped: carrying it through the roll **in the shape it had** when the roll began (let go, it sprang back
over his head and came down inside out); letting it go **at his chest's whole speed** (coming out of a roll his chest
rises fast, and the cape was thrown up onto his shoulders); his upper arms out of the collider (more folds, not fewer).

As a last resort, folded over more than 20% for a second while he stands, it is laid on him again (`resets`).

Switches: `&capewall=0` (no wall) or `=0.12` (metres in front of his chest), `&caperigid=dodge,hit` (what it is
carried through; empty for nothing), `&capeself=0`. Under `?cape` it posts its numbers every 10 s to the server
(`kind: "cape"` in `scratch/browser-errors.log`), so what a phone does can be read on the Mac.

### Fabric that does not stretch (20 December 2026)

`stats()` measures every edge of the grid against its length as made: `stretchMeanPct` (the mean edge, over the frames)
and `stretchMostPct` (the most any edge was, in any frame) with `stretchWhere`. Light quality, one run each:

| `&capestretch=` (times the library's stiffness for its weight) | Stand mean | Run mean | Run most | Note |
|---|---|---|---|---|
| 1 | 2.2% | 4.5% | 83% | |
| 3 | 0.7% | 1.8% | 70% | |
| 10 | 0.2% | 1.05% | 50% | |
| 30 | 0.3% | 1.0% | 56% | 186% once walking, swing doubled: the solver's limit |
| 10, 15 iterations | 0.2% | 0.84% | 42% | chosen: 22 ms a step against 17 |
| 10, 15 iterations, 150 substeps/s | 0.4% | 0.74% | 38% | 182% once standing |

The worst edges move about from run to run (the side under the collar end, down the back, after a stop), with or
without his upper arms in the collider, and friction 0.05 to 0.6 made no difference: they are single frames where the
learned optimizer has not finished its work in a fast move, not one place catching. Chosen: stretch 10, 15 iterations.

### Calming the cape (20 December 2026)

Weight does not stop a cape swinging: gravity pulls light and heavy cloth alike, and a pendulum's swing does not
depend on its weight. Weight only lessens what the air does to it. three-drape's `damping` slows the cloth against the
**world**, not against him, so while he runs it holds the cape back like air; `velocitySmoothing` evens out ripples
and leaves the whole cape's motion alone.

`api.stats()` measures the middle of the cape's bottom edge in his chest's frame: `swingCm` (root mean square from
where it usually is), `reachCm` (the most) and `speedCmS`. `scripts/runs/cape.js` gives them standing, walking,
running, turning and stopping. Light quality, one run each:

| Setting | Stand | Walk | Run | Stop |
|---|---|---|---|---|
| damping 0.5, smoothing 0.05 | 2.8 cm | 15 cm | 58 cm | 45 cm |
| damping 2 | 1.6 | 14 | 55 | 28 |
| damping 4 | 0.9 | 13 | 53 | 20 |
| damping 2, smoothing 0.3 | 1.0 | 12.5 | 59 | 7 (47 in a second run) |
| that, air drag 0.1, density 1 | 1.4 | 12 | 56 | 36 |

Damping calms him standing; nothing tried here changes running (about 55 to 65 cm, reaching 90). That is how the cape
hangs from him, not the cloth. Runs of the same setting differ by up to six times after a stop, because the run is
played in real time with keys and three-drape steps on its own clock: small differences between settings are not
readable from it. Chosen: damping 2, smoothing 0.3.

## Running it

| Address | What |
|---|---|
| http://localhost:5173/?cloth=flag | A banner 1.2 × 1.6 m pinned along its top edge; wind x and z on sliders |
| `?cloth=cape` | A cape 0.56 × 0.95 m on the hero (hero_base, his baked walk and run blended by a slider) as he goes round a ring. Its top row is pinned to his `Spine2` bone and moved each frame with `setPinPosition`. His body is a mesh collider without arms and hands. |
| `?cloth=drop` | A sheet 1.4 m square dropped onto a ball |

Switches: `&res=16|32|64` (segments a side), `&dt=150` (substeps a second; 300 is what the network was trained at and
the library's default), `&iter=8` (optimizer iterations a substep, default 15), `&pending=1` (every step finished
before the next is started), `&self=1` (cloth-cloth contact), `&gpu=0` (as a browser without WebGPU), `&backend=cpu`.

From a command, with numbers and a picture in `scratch/shots/cloth_<case>_<res>.jpg`:

```bash
npm run play -- "?cloth=cape&res=32&dt=150" run=scripts/runs/cloth.js size=960x600
```

The overlay and `__CLOTH__.stats()` give the backend, triangles, frame rate, the main thread's share of a step
(`submit`), the time from a step to its positions written back (`step whole`), and **cloth speed**: seconds of cloth
simulated for each second of the world.

## How it is wired, and why

- `main.ts` imports `labs/clothLab.ts` only for `?cloth`; the lab imports three-drape only once WebGPU has answered.
  In a build three-drape is its own chunk (145 KB) and the weights (`public/assets/cloth/nedo-48.bin`, 118 KB) are
  fetched only by the lab; the service worker does not keep the weights (`globIgnores` in `vite.config.ts`).
- The drawing stays on the game's `WebGLRenderer`. three-drape opens its own WebGPU device, and after each step
  reads the positions back to the CPU and writes them into the mesh, then works out the normals there.
- Without WebGPU the lab asks for `backend: 'webgpu'` (never `'auto'`, which falls back to the CPU solver with only a
  warning), shows the cloth still and writes a warning to the console.
- **`drape.step()` drops a call while `maxPending` (2) steps are under way**, and that frame's time is lost: the cloth
  goes slower than the world, while the frame rate looks perfect. The lab keeps the dropped time and gives it to the
  next step it takes (up to `maxSubsteps`, 8). Any use in the game must do the same, and watch the cloth's speed, not
  the frame rate.
- The library's `selfContact` is on by default; the lab turns it off.

## What it cost (Apple M1, 8 GB, headless Chromium with Metal, float16)

The game's frame rate stayed at 60 in every case, because the cloth runs beside the frame and not in it. What limits it
is whether the cloth keeps up with time.

At dt = 1/300 (the library's default), maxPending 2:

| Case | res | Triangles | Submit (main thread) | Step whole | Cloth speed |
|---|---|---|---|---|---|
| flag | 16 | 512 | 0.16 ms | 79 ms (8 substeps) | 61% |
| flag | 32 | 2,048 | 0.12 ms | 108 ms | 45% |
| flag | 64 | 8,192 | 0.24 ms | 206 ms | 25% |
| cape | 16 | 512 | 0.51 ms | 65 ms | 74% |
| cape | 32 | 2,048 | 0.43 ms | 121 ms | 41% |
| cape | 64 | 8,192 | 0.35 ms | 286 ms | 18% |
| drop | 32 | 2,048 | 0.33 ms | 78 ms | 57% |
| drop, self-contact on | 32 | 2,048 | 0.20 ms | 92 ms | 53% |

At dt = 1/150 (3 substeps a frame at 60 fps):

| Case | res | Step whole | Cloth speed |
|---|---|---|---|
| flag | 32 | 16 ms | 100% |
| cape | 32 | 19 ms (2.5 ms submit) | 100%; 88% in a second run |
| drop | 32 | 71 ms | 94% |
| flag | 64 | 192 ms | 52% |
| cape | 64 | 208 ms | 49% |

flag, res 32, dt 1/300 with 8 iterations in place of 15: 95%.

One step with every step waited for (`&pending=1`, 5 substeps): 23 ms at res 16, 28 ms at res 32, 83 ms at res 64. A
substep costs about 5 ms at res 32 on this machine; 300 of them a second would need 3.3 ms. Below about 1,000 vertices
the cost hardly falls with fewer vertices: it is the number of passes (15 iterations a substep), not the size.

The numbers vary from run to run by 10 to 20%. Once the cloth falls behind it takes bigger steps (8 substeps) and can
stay behind, so a case near the limit reads 100% in one run and 88% in the next. All of it is on a laptop under other
work, headless; a phone's chip will be slower.

## What was seen

- The banner hangs, blows and settles; the sheet drapes the ball; the cape stays on his back and swings out as he goes
  round. At dt = 1/150 none of them blew up. (Seen in stills only; nobody has watched them move yet.)
- With self-contact off the folds of the dropped sheet pass through each other at its sides, as expected.
- The cape's mesh collider is skinned on the CPU every step: about 0.3 ms of the main thread for hero_base.

## Not tried

- A phone. WebGPU there needs a recent Chrome on Android or iOS 26 Safari; `npm run phone` serves the lab to try it.
- The owner's own browser (not headless), and a film of the cape in motion.
- Cloth in the game itself, under the game's own GPU load: here the scene is nearly empty.
