# Starting the game: the loading screen and the time it takes

## The loading screen

`index.html` holds the loading screen as plain HTML and CSS (`#loading`), so it is on screen before any script has
arrived. The studio's markup in the same page is hidden unless the address has `?studio` (`body.studio`): before
19 December 2026 it showed while the game's code was on its way, and then the world appeared piece by piece.

`game.ts` takes the screen away when the world is in place: the hero's body is on, the woods are planted, no file has
been on its way for 0.3 s, and `renderer.compileAsync` has made every material's shaders (the first frame would
otherwise stall on them), and then drawn the view from behind the hero four ways, with the pool's mirror, which makes
the shaders `compileAsync` leaves out (docs/playing-on-a-phone.md). Until then the title does not take Enter or a tap. The bar is files come over files asked
for (`loading` in `assets.ts`).

The studio and the labs (`?book`, `?sounds`, `?pose`, `?creature`) take it away at once (`main.ts`); so do `?lab`,
`?look`, `?verify`, `?moves`, `?stress` and any page driven by a script (`navigator.webdriver`, as `npm run play` is),
since they wait for what they need themselves and their pictures must not show it.

## Measuring it: `npm run load-time`

```bash
npm run load-time -- http://localhost:5182/
```

A fresh Chrome with no cache, at home Wi-Fi speed (40 Mbit/s) unless `fast` is added; `shots` saves pictures
part-way through (`scratch/load-*.jpg`). It prints the game's own marks, which are also in the page as `__LOAD__`
(and in the console as `loaded in … s`):

| Mark | Is |
|---|---|
| `script` | the game's code has run its setup: the world is built, before any model is in |
| `woods` | the trees are planted |
| `hero` | the hero's body is on |
| `files` | no file on its way |
| `shaders` | shaders made: the loading screen goes |

and the slowest files and any fetched more than once. Timings on a Mac that other sessions are busy on vary by 30%
or more; compare runs taken one after the other, or use the profile.

## What was found, 19 December 2026

Cold start on this Mac, at 40 Mbit/s:

| | Before | After |
|---|---|---|
| Dev server (`npm run dev`) | 7.5 s; 94 script files, 24.6 MB over the wire | 5.6 s |
| Built (`npm run phone`) | 8.3 s | **3.7 s**; 51 requests, 13.9 MB |
| Models | 41 files, 15.5 MB | 29 files, 12.7 MB |

What was changed:

- **Files fetched more than once.** Trees and logs were each fetched two or three times (`tree_oak_a` and `log_oak`
  three times), because each part of the game asks for its own. `fetchAsset` now shares one fetch between all who
  ask while it is on its way and for 20 s after; each gets a copy to parse. `__LOAD__.twice` lists any that are still
  fetched again, and `npm run load-time` prints them.
- **The painted ground.** `groundTiles` (`groundCover.ts`) paints three 1024² tiles at start and then evens their
  colour pixel by pixel, two powers for each channel of each pixel: 0.72 s on this Mac, the largest single piece of
  the start after the shaders. Done by tables of the 256 values a channel can have it is 0.27 s, with exactly the
  same pixels (the same formula on the same whole numbers).
- **The hero first.** His file (1.8 MB) was asked for only after the world was built, so it came last. It is now asked
  for as the game starts and comes while the world is built.
- **Bundled.** The dev server sends the code as 94 separate, unminified files; the build (`npm run phone`) is a few.

Where the start's own work goes now (a CPU profile, no network limit, 1.1 s in `startGame` in all):
the shaders made for the first frame (0.8-1.1 s, now behind the loading screen), the ground tiles' drawing (0.27 s),
`survey` in `land.ts` (0.2 s, at load of the module), planting the forest (0.3 s), the far view (0.18 s).

Not tried yet: compressing the models (gzip takes the hero from 1.75 to 1.07 MB and the boar from 1.23 to 0.58 MB,
but `vite preview` does not compress; Draco or meshopt would do more), painting the ground tiles once into PNGs, and
loading the creatures and the far view after the loading screen has gone. A real phone has not been measured: its
processor is slower than this Mac's, so the start's own work counts for more there than the download.
