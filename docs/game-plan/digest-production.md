# What it costs to make things for The Spire

> A digest read from the documents and code at commit 485ca7a on 23 December 2026, for [the whole-game plan](../game-plan.md). It will go out of date: check the source it names before relying on a line.

All paths are relative to `/home/user/evolution`. Where documents disagree the later wins: `docs/vroid-hair.md` (18 Dec) over `docs/hairstyle-art.md` (17 Dec; drawn hair "reads as a helmet"); AGENTS.md "Building a body" over `docs/blender-pipeline.md` (the first hero, removed 18 Dec). `docs/asset-system.md` is headed "Status: proposed": its catalog, layouts and clip packs were never built. Memory: no notes.

## 1. How each kind is made today

| Kind | Steps, and who | Status |
|---|---|---|
| Human body | Owner draws four views (Gemini) → agent runs `tools/image_to_3d.sh` (a public service: "Ask before sending drawings that have not been sent before"; "about 3 shapes a day" free, boar-model.md) → Blender `build_tier.py --fit-skeleton --strict` onto the hero's skeleton → weights fitted, eyelids placed (AGENTS.md) | BUILT once (hero_base) |
| Villager, companion | Silent as a pipeline. The parts exist: his body, outfits, hair, palette. "Not done yet": "villagers dressed from the palette" (character-creation.md). Shared clips: "This needs proving on a second character before we rely on it" (asset-system.md) | OPEN: no second person is in the game |
| Outfit | Owner draws a 2×2 sheet on hero_base → `check_turnaround_sheet.py --strict --slice` → `tools/paint_outfit.py <name> --strict` (atlas, skin and iris mask) → one line in `OUTFITS` → `?lab&outfit=` (outfit-art.md) | BUILT: 8, seven kept at first try |
| Hair | A VRoid Studio `.vrm` → Blender `fit_vrm_hair.py` → `?hair=`; colour from `palettes.json` (vroid-hair.md) | BUILT: 10 files in `public/assets/hero/hair/` |
| Creature with legs | Owner draws a 2×2 sheet from the written prompt → checker → image-to-3D → `build_<animal>.py`, a copy of the boar's (`_animal.py` "does the work for every four-legged animal") → mind and acts written as code (`walker.ts`) → `CREATURES`, `npm run check:creatures`, creature lab (creature-art.md, boar-model.md) | BUILT: slime, rabbit, boar, fish, bird. Wolf: prompt written, untried |
| Boss | Silent: the word is in no document | OPEN |
| Prop, building | (a) furniture: owner designs in Nano Banana from the wood sheet, agent builds it of the game's own logs, "Not by image-to-3D" (house-building.md); (b) Blender scripts (`build_shack.py`); (c) CC0 kits through `tools/import_prop.mjs` | (a), (b) BUILT; (c) PROPOSED, the tool does not exist |
| Place | Agent code only: rocks by kind and seed, one tiling stone picture laid by code (`skins.ts`), trees from drawings by `build_trees.py` and instanced, water; each a feature, one line in `featureList.ts` (rocks.md, adding-a-feature.md) | BUILT: house, woods, pool, outcrop, cave. Layouts and scatter PROPOSED |
| Hero move | A Mixamo pack downloaded on his own rig from the owner's account → `body_clips.py` → a line in `library-moves.json` → `bake-library.js` → `move-quality.js` → `GAME_MOVES`; or key poses in the pose lab, baked. A film to the owner each time (animation-library.md) | BUILT: 33 baked; downloaded: axe 47, farming 25, adventure 22, singles 9 |
| Move for another human | Same skeleton: every clip "works on it unchanged" (AGENTS.md). Other proportions: the old walk on new legs slid "16.8 cm (limit 4)"; it needs its own Mixamo downloads (character-checks.md) | OPEN, unproven |
| Sound | Agent writes it in `foley.ts`, a line in `SOUNDS`, `npm run play -- sounds=all`; "An agent cannot hear: send the owner the recordings" (AGENTS.md, sounds.md) | BUILT, all 118 synthesised |
| Music | Silent, but for "A music piece for home and one for the tower" (demo-plan.md) | OPEN |
| Picture for a screen | Owner draws in Gemini, agent saves and wires. `opening_card.png` is saved; "The waking scene that shows it is not built yet" (gemini-art-brief.md) | Picture BUILT, scene not |

## 2. Cost, and the riskiest step

| Kind | Cost | Why, and the risk |
|---|---|---|
| Villager on the hero's body | M | A sheet at most; but nothing puts a second person in the world, and the hero's code is "About 3,200 lines" inside `game.ts`. Risk: the first one |
| Human of other proportions (child, woman, elder) | L | "Gemini would not draw these proportions": sheet corrected by measure, skeleton refitted, new Mixamo downloads, weights, eyes, every outfit painted again. Risk: sliding feet |
| Outfit | M, small | Clothes are paint on the body: "bare hands and head (hoods down only)", "hems at or above mid-thigh", "no fur/fringe/tassels/chains/loose ribbons/see-through cloth"; skirts "split between the legs like painted shorts". So no hats, helmets, capes, robes or shaped armour |
| Hair | S fitted; M a new style | Licence: "check each one" |
| Four-legged creature | M | One sheet, one service call, a copied build, a mind in code. Risk: "A drawing can be wrong for part of a shape"; motion that stills hide |
| Two-legged monster | L | Never made |
| Boss | M on an existing body (scaled, recoloured, new acts); L on a new one | His strikes are checked for targets "0.3 to 1.6 m" high; "Be struck by the hero" is not yet a feature hook |
| Prop | S (M once, for the kit importer) | Draw calls: the house went "from 94 draws to 146" |
| Enterable building | L | The one house sinks parts in the camera's way, "so there is no interior camera" |
| Place | M, agent only; more if trees or stone are drawn | Frame budget; no way to load a second place |
| Hero move | S from a downloaded pack; M with a thing; L where Mixamo has none (floor sitting, "meditation or yoga", "reading a book", eating) | Joins, feet, crushed skin; "too dramatic for a plain attack" |
| Sound, picture | S | The owner must listen |
| Music | unknown | No pipeline |

## 3. Budgets

- `npm run check:frame` fails over 500 draw calls and 1.97 million triangles in light quality, 700 and 4.4 million in full: "about a tenth over what they drew on 19 December 2026 (light at most 459 and 1.78 million; full 3.99 million, at the pool)". "Raise a number only knowing what was added" (playing-on-a-phone.md).
- Each asset: "characters about 14k triangles; the house shell up to 25k; a tree up to 3k ... props under 3k. One 1024 px texture each, 2048 for the hero and the house" (demo-plan.md). The boar is 17,500, the hair 9,196.
- Textures on the chip 65.5 MB (64.3 light), from 161.2; start download 24.3 MB; the installed build keeps 60 MB (tooling-and-look-plan.md).
- iPhone, light quality: "24 frames a second, 16 ms of the processor's work a frame", capped at 30; pool and cave 40 to 44 ms. The forest is 35 to 45% of a frame, 1.0 to 1.1 million triangles "wherever he is".
- A region of people: silent, never measured. My inference: light quality has some 40 draws and 190 thousand triangles to spare; a person as heavy as the hero (14k body, 9k hair, as many again for ink, again for shadows) is about 50 thousand. So three or four full people in view beside woods; a village needs far versions of people, fewer trees, or a raised budget. The phone's limit was its processor, and each person is another skeleton.

## 4. The tooling plan of 20 December 2026

Its rule: "**hand-make only what the player looks at closely or touches**"; its size "five to six weeks of sessions".

- 1 CI, 4 lint: not done. 2 kept pictures, 3 unit tests: held back, "**No tests on what is not settled** (the owner, 20 December 2026)".
- 5 packed textures, 6 mesh queries, 7 installable phone build: BUILT.
- 8 post-processing: BUILT, "The owner chose **storybook**". 9 cascaded shadows: TURNED DOWN by its session, "Worth coming back to only if the world opens up (a meadow, the valley)".
- PROPOSED, none started: 10 atmosphere and clouds; 11 scanned stone (yet rocks.md, 19 Dec: "Scanned rocks (Poly Haven) were offered and not taken"); 12 trees from a seed; 13 forest floor by rule; 14 CC0 kits, first "six houses, fences, a cart"; 15 pathfinding; 16 tempers as trees, a wolf "as a tree only, with no new code"; 17 recorded sound; 18 physics "on logs only".

## 5. Hard limits

- Lights are there from the start: "a light that appears later makes every material build itself again" (a comment in `src/game/home/house.ts`; no document says it).
- Shaders are made under the loading screen (`compileAsync`, views drawn four ways, kept copies: loading.md); one made in play stalls a phone for seconds.
- Regions: silent. One world is built at start; nothing loads or frees a place. OPEN.
- Phone: touch gets light quality, which "must not get slower".
- Save: the browser's local storage; "The address is the save."; "Cut trees and loose logs are not kept yet".
- A feature cannot yet be struck by the hero nor add a thing to carry (adding-a-feature.md).
- "Ask before downloading anything or sending anything to a service"; Mixamo's files stay out of git; CC0 only.
- An agent neither sees motion nor hears: films and recordings go to the owner.

## 6. Much play from little art

- **People from one body**: 8 outfits (villager_a, villager_b, woodcutter, farmer), 10 hairs, 9 hair, 8 eye and 6 skin colours; "Any outfit painted later gets recolouring for free"; dyes listed "for later". They share one face and build.
- **Moves already downloaded**: farming ("dig and plant seeds ... watering, cow milking"; "the owner: there will be one"), taunts, kicks, sneaking, climbing: S each.
- **Creature variants**: the slime's "One plain material ... change its colour or opacity freely"; "The wolf can use it as it is" (`walker.ts`); "a bigger, redder imp is data only" is PROPOSED.
- **Places from rules**: rocks by seed; "one picture makes a wall of any size and never repeats".
- **Words for story**: `say(text, seconds)`, `placeName`, impact words from a font, the reader's screens, `happenings`. Dialogue: silent.
- **Sound** is all code.

## Improvements to propose

- **A second person, measured** (S to M; urgent): one villager on the hero's body in the world, with draws, triangles and processor time for one, five and twenty. Every village plan rests on it.
- **How a second place loads** (M; urgent): a decision and a pilot. Nothing says it today.
- **The lights rule written down, with a check that the count never changes in play** (S): it lives in one code comment.
