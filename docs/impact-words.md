# Impact words

Big drawn manga sound effects (WHAM, THUD, CRACK, BLOCK!) on the screen beside what was hit, as in anime. Built
19 December 2026 as a feature (`src/game/combat/impactWords.ts`, one line in `featureList.ts`). Nothing in play calls
it yet: combat with the boar will. The plan it comes from: [episodes-one-and-two.md](episodes-one-and-two.md#combat-with-the-boar-and-the-impact-words).

## How combat calls it

```ts
const words = features.get('impactWords')?.api as ImpactWordsApi; // see below for where combat gets it
words.show(null, hitPoint, 'heavy');   // the kind's next word: THUD, then BOOM, then WHUMP
words.show('THUD', hitPoint, 'heavy'); // a word by name
```

From scripts and the console: `__GAME__.features.impactWords.show(word, {x, y, z}, kind)` (`__GAME__.features` holds
each feature's api itself, not an object with `.api`).

- `at` is the point in the world that was hit (where the blade met the boar, where the boar met the shield), in
  metres. The word stands off it up and to one side, and the side alternates, so two hits together do not cover each
  other. It is placed through the camera every frame, so it stays on the point while the camera moves, and kept whole
  on the screen.
- `kind` chooses the look and the words:

| Kind | For | Words, in turn | Katakana | Look |
|---|---|---|---|---|
| `strike` | an ordinary hit | WHAM, SMACK, THWACK | バシッ ドガッ バキッ | white, red edge, 0.8 s |
| `heavy` | the boar's charge into the shield, a full swing | THUD, BOOM, WHUMP | ドン ドスン ズシン | yellow, dark red edge, shakes, impact lines, 1 s |
| `block` | a blow taken on the shield or the axe | BLOCK!, CLANG, BLOCK!, THUNK | ガキン ガッ | blue, little lean, no shake |
| `crit` | the blow that ends it, a weak spot | KRA-KOOM!!, WHAM!!, CRASH!! | ドカーン!! ズドン!! | orange on white, a spiked yellow burst, hardest shake, biggest |
| `break` | a stick, a branch, a board breaking | CRACK, SNAP, KRAK | バキッ ポキッ メキッ | pale wood, brown edge, lines |
| `growl` | the stomach (story-and-world.md) | GRRRMBLE..., GRRRWL... | グゥゥ… ぐうぅ… | small, lilac, wobbles up slowly, 1.8 s |
| `anger` | an animal getting mad ([animal-combat.md](animal-combat.md)) | GRRR!, HMPH!, GRRR! (and SNORT! from the boar) | ムカッ ゴゴゴ | small, hot red, dark red edge, trembles, 1.2 s |
| `grow` | the gift of size making a thing bigger ([size-gift.md](size-gift.md)) | POP!, BWOOM, FWOOMP | ボンッ ムクッ | mint, deep green edge, upright, a few lines, 0.9 s |
| `shrink` | the gift making a thing smaller | PIP!, ZWIP, FWIP | シュン キュッ | the same family, paler and much smaller, 0.7 s |
| `snap` | a changed thing snapping back by itself | SNAP!, TWANG, BOING | パチン ビヨン | amber, brown edge, a short tremble, 0.8 s |
| `refuse` | the gift refusing a thing | BZZT, NNGH..., FZZT | ビリッ ブブー | small, dull violet-grey, wobbles, 1 s |

The gift's four are cool and green on purpose: none of them should read as a hurt.

## How any other part of the game draws a word

Since 24 December 2026 a feature does not need this file, nor `game.ts`:

```ts
import { drawnWords } from '../features';
drawnWords.draw(null, { x, y, z }, 'grow');   // the kind's next word
drawnWords.draw('POP!', { x, y, z }, 'grow'); // a word by name
```

`drawnWords` is in `src/game/features.ts`, beside `happenings`. The impact words feature says it is the drawer when
it is made. Where it is not made, nothing is drawn and `draw` returns false. A kind it does not know is drawn as a
strike. The gift of size uses this (`sizeGift.ts`). `__GAME__.features.impactWords.shown` lists the words on the
screen now (text, kind, age), for a check to read.

The words are chosen by what happened, never at random: each kind takes its own list in turn (`wordFor(kind)`), so the
first hit of a kind always gets the first word. Give the word by name when the event has one of its own (THUD for the
charge into the shield, CRACK for a stick).

- **Katakana:** `?katakana` in the address, or `api.katakana = true`. Chosen words come from the katakana lists, and a
  Latin word given by name is turned into its katakana (`LATIN_TO_KANA`). Its font (2.5 MB) is fetched only then.
  When there is a settings screen, this is a line in it.
- **Hit stop:** the words go on moving during the game's hit stop (they are what the stop is for).
- `api.clear()` takes every word off; `api.count` is how many are up.

Where combat lives decides how it reaches the api. The blows and the creatures are in `game.ts` today (`herds`), so
there it is `features.get('impactWords')?.api` (`features` is the map `makeFeatures` returns). A combat feature of its
own would need `World` to give it the other features' api: add that to `features.ts` in one place when it comes
(adding-a-feature.md, "When `World` is not enough"). Combat code can also import `ImpactWordsApi` for the type.

## The test key

Until combat calls it, **P** (on a touch screen, the **Pow** button) shows the next kind (strike, heavy, block, crit, break, growl, anger, then the gift's grow, shrink, snap, refuse, round again) over the
nearest creature (its middle, high up) or the nearest tree's trunk at chest height on the hero's side, within 30 m.
I was free in `input.ts`. Remove the key, or move it behind `?lab`, once combat calls the words.

## How it looks like drawn lettering

All in code, on one 2D canvas over the 3D (`canvas.impact-words`, above the game, under nothing that takes clicks):

- **Font:** Bangers (Latin) and Dela Gothic One (Japanese), both from Google Fonts' own repository and bundled.
- **Outlines in passes,** so that neighbouring letters' outlines run together as one shape: a dark drop shadow down
  and to the right, a thick coloured outer outline (0.30 of the letter size), a dark ink outline (0.14), then the fill.
- **Fill** in two flat bands, light over deep, as a cel-shaded colour does, not a smooth gradient.
- **Slant and turn:** skewed forward (0.08 to 0.24) and turned against the side it stands on.
- **Uneven letters:** the first letter biggest (1.18 to 1.26), the rest from 0.86 to 1.06, each lifted and turned a
  little. Fixed by the word, so WHAM is always the same WHAM.
- **Pop:** in at 1.95 times its size, under to 0.9 by 60 ms, settled by 130 ms; the first 50 ms the fill is white
  (a flash).
- **Fall:** in the last third of its life the letters drop one after another, spin a little and shrink to nothing.
  They do not fade: a letter fading in passes shows its outlines through its fill (tried first; it looked smeared).
- **Shake** (heavy, crit, break): in steps of a 40th of a second, as drawn shakes are, dying in 0.35 s.
- **Burst** (crit) and **impact lines** (heavy, crit, break), gone in a fifth of a second.
- **Size** is a share of the screen's height (0.085 to 0.15), a little smaller far off (to 0.8) and bigger close (to 1.1).

## Checking it

```bash
PLAY_PORT=5197 npm run play -- "?fair" run=scripts/runs/impact-words.js size=1280x720
```

Add `&katakana` after `?fair` for the katakana. It makes, in `scratch/shots/`: `words_key.jpg` (the test key, as the
player sees it), `words_kinds__sheet.jpg` (every kind settled), and `words_thud__sheet.jpg` and `words_crit__sheet.jpg`
(the pop and fall frame by frame, from 17 ms to 950 ms). `npm run play`'s own `shot` takes the 3D canvas only, so the
script lays the words' canvas over it itself.

## The fonts

In `public/assets/fonts/`, each with its licence (SIL Open Font Licence 1.1, no Reserved Font Name):

| File | From | Size |
|---|---|---|
| `Bangers-Regular.ttf`, `OFL-Bangers.txt` | github.com/google/fonts, `ofl/bangers/` | 93 KB |
| `DelaGothicOne-Regular.ttf`, `OFL-DelaGothicOne.txt` | github.com/google/fonts, `ofl/delagothicone/` | 2.5 MB, fetched only with katakana on |

Dela Gothic One could be cut down to the katakana and the few signs used (a few tens of KB) with `pyftsubset`, which
is not installed here; under the OFL a cut-down copy may keep its name, since none is reserved.

## Still to do

- (Combat calls it for blows he takes and, since 22 December 2026, for the animals he strikes: `strike`, and `heavy` for the
  third of a combo.) The test key goes.
- The stomach growl calls `show(null, hero's middle, 'growl')` when he is hungry.
- A settings line for katakana.
- The Gemini sheet of hand-lettered words (episodes-one-and-two.md) to tune the outline widths and slant against.
