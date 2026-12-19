# Working on The Spire

A third-person game in Three.js and TypeScript (Vite): a hero, an old house and the woods round
it. This page is for any agent picking the project up. It says what tools exist for checking
work, because the ones for characters are easy to miss and expensive to do without.

## This project will grow: propose tools, and propose improvements

There will be more characters, more outfits, more animations and more of the world. Anything
that is hard to get right once will have to be got right many times. So two things are asked of
every agent working here, and both are wanted, not just allowed.

### When a fix is a struggle, stop and propose a tool

A struggle is a sign that a way of seeing or measuring is missing. Do not push through it by
hand a third time. These are the signs:

- You are on the second round of fixing the same thing.
- Something you reported as done is reported back as still wrong.
- You are judging from a picture that is not what the player sees (a render from another
  program, a far shot, a single pose, a still of something that moves).
- You are guessing at a cause when it could be measured.
- Checking the result takes a long sequence done by hand each time.
- The same question has to be asked of every new character, level or asset.

When you see one, say so plainly and propose the tool before going on:

1. **What the struggle is**, in a sentence: what keeps going wrong, and why the present way of
   checking does not show it.
2. **What tool would end it**: what it shows or measures, and how it is run (a URL, a command, a
   flag).
3. **What it costs**: roughly how much work, and what it touches.
4. **Ask.** Building a tool is the owner's call. If it is small and plainly inside the task you
   were given, build it and say that you did.

The character lab is the example to follow. The hands of the clean hero were "fixed" five times
from Blender renders and distant stills while the owner was looking at them close up and moving.
The lab took less time to build than those rounds, found the real cause on its first use, and
found a second problem nobody had reported.

A tool worth having here:

- runs the game's real code and real assets, so that what it shows is what play shows;
- takes away whatever was in the way (the world, the camera, the speed of time, chance);
- gives a number or a picture from a fixed view, so two attempts can be set side by side;
- is one URL, one command or one flag, with no setup;
- can be driven from a script, so an agent can use it without a person;
- is written down in `docs/` and listed in the table below, in the same change that adds it.

Then make what it found permanent: if a defect can be given a number, add the check to the
report or the checker that already runs, so that the next asset is checked for it without anyone
having to look.

### Every time you solve something, say what would make the project better

While you are working out a problem you see things nobody else is looking at: a number that was
guessed and never measured, a step done by hand that could be checked, a rule that lives in one
person's head, a file that two things depend on for different reasons, a document that is out of
date. Say them. They are among the most useful things you can bring back.

- Put them at the end of your reply, apart from the work you were asked for, under their own
  heading.
- Each one in a line or two: **what**, **why it would help**, and **roughly what it costs**.
- Three good ones are better than ten. Leave out the ones you would not do yourself.
- Propose; do not do them unasked. They are the owner's to choose between.
- Say which ones the present task made urgent, if any.

Kinds of idea that have been worth raising here: a check that would have caught the bug you just
fixed; a limit that was set on one example and needs a second; a pipeline step that fails
silently; a convention (a file name, a pose, a scale) that should be checked and not just
described; a tool that exists but is not where someone would look for it.

### Write down what you learn

When you find a cause, put it in `docs/` with the numbers, in the document about that thing, and
say what was tried that did not work. The next agent starts from what is written, not from what
you remember. If you add a tool, a check or a rule, update this page too.

## Running it

```bash
npm run dev
```

The game is then at http://localhost:5173. `npm run build` type-checks and builds. To play on a phone, `npm run phone` (docs/playing-on-a-phone.md). The loading screen and start-up time: docs/loading.md.

## Checking a character: use the lab

**Before saying a change to the hero's body, rig or animation is done, look at it in the lab and
read the body report.** A model that looks right in a Blender render, or from the game's normal
camera, can still show a ledge, a pinch or a band of colour close up and in motion. Joining the
clean hero's hands to its arms took many rounds for exactly that reason; the lab was built so it
does not happen again. The full guide is [docs/character-checks.md](docs/character-checks.md).

| Tool | Where | Use it for |
|---|---|---|
| **Character lab** | http://localhost:5173/?lab | The hero alone on a bare stage. Stop time, step frames, slow motion; make it walk, run, roll, strike, carry; four-sided close views of any joint, with its angles. |
| **Creature lab** | http://localhost:5173/?creature=slime, `?creature=horned_rabbit`, `?creature=boar`, `?creature=fish`, `?creature=bird` | A creature alone in the game's light: every act and expression at a button, time that stops and steps, colour and see-through live. Scripted through `__CREATURE__`. See [docs/slime-model.md](docs/slime-model.md). |
| **Pose lab** | http://localhost:5173/?pose | The hero's body posed by hand with no clip: drag hips, chest, head, hands and fingers, elbows, feet and toes, knees. Poses a body cannot take are refused (range, reach, limb inside the body, balance, strength) and each joint shows its stress, from effort and from how far it is from where a person keeps it; the rest of the body follows a dragged dot to the least-stressed pose, under a cap on stress; a weight can be put in the hands. It has actions made of solved poses only (pick up a log, sit down, take from a shelf); `__POSE__.rehearse(name)` goes through one frame by frame and says where a rule broke. Scripted through `__POSE__`; `__POSE__.fuzz()` tries the rules against the real skin with random pulls, to run after any change to them. See [docs/pose-lab.md](docs/pose-lab.md). |
| **Joint inspector** | http://localhost:5173/?look=wrists | The same close views beside the real game, for something seen only at a place or a moment in play. |
| **Body report** | end of `tools/blender/build_tier.py` | Numbers for a built body: one closed skin, triangle budget, skinning, wrist shape, ledges, joins. `--strict` fails the build on it. |
| **Play from a command** | `npm run play -- at=-160,1.2 look=1.35,0.3,5 shot=pool` | Pictures, frame times and the hero's checks with no window and no server. `check=verify twice` proves a check comes out the same; `view=x,y,z,tx,ty,tz` puts the camera anywhere (the cliff from the valley); `sheet=prefix` makes a contact sheet of a move. Another session already playing? Set `PLAY_PORT=5191`. See [docs/playing-from-a-command.md](docs/playing-from-a-command.md). |
| **Animation check** | http://localhost:5173/?verify | Plays the hero through everything (about 3.5 minutes) and reports meshes inside the body, joints past their range, hands that miss, jumps, and skin crushed past 550 triangles (the clay look). |
| **Motion measure** | `npm run play -- "?trials" run=scripts/runs/motion.js` | How natural a use is, in numbers: the hand's path and its pushes of speed, how far each joint turned, how far apart the joints start, the free hand; and a film from the side of the working hand. Use it before saying a new way to take or use something is done. See [docs/interactions.md](docs/interactions.md#what-makes-a-use-look-natural-and-how-to-tell). |
| **Recorded motion (tryout)** | `?clips`; `scripts/motion/survey.js`, `try-clip.js`, `tryout.js` | The hero's uses from the CMU motion capture set (in `evolution-3d/cmu`), converted onto his skeleton: find the seconds wanted, look at a recording on the hero, compare a use with and without. See [docs/animation-pipeline.md](docs/animation-pipeline.md#the-tryout-15-december-2026). |
| **Skin strain** | `npm run play -- run=scripts/runs/skin-strain.js`, and the `skin:` line in `?lab` | How many of the body's triangles are crushed or stretched in a pose, by bone, eating and drinking. `?rawweights` shows the weights as Blender made them, to compare. See [docs/character-checks.md](docs/character-checks.md#the-skin-in-a-crouch-why-eating-and-drinking-look-like-clay). |
| **Movement check** | `npm run check:creatures` | How every creature moves, in a second: gravity, speed in the air, starts and stops, sliding or floating feet, frame rate; for what swims or flies, going sideways or gaining speed with no stroke. Run it after any change to a creature, and before calling a new one done. See [docs/creature-checks.md](docs/creature-checks.md). |
| **Hero's movement** | http://localhost:5173/?moves | The same questions asked of the hero, on the skin of his soles: sliding feet, starts and stops, frame rate. About 10 seconds. See [docs/creature-checks.md](docs/creature-checks.md#the-hero). |
| **Water and weather** | http://localhost:5173/?water, `?water&rain` | Starts at the pool, fair or in rain. Each part of the water can be turned off from the console. See [docs/water.md](docs/water.md). |
| **Animal build report** | end of `tools/blender/build_<animal>.py` | One closed skin, triangles, feet on the ground, and **no paint shared** between two places on the body, which shows as patches of one part on another. A failure stops the build and says where. |
| **Sound lab** | http://localhost:5173/?sounds, `?hear`, `npm run play -- sounds=all` | Every sound at a button with its picture and numbers; the name of each sound as you play; and a check from a command that also saves recordings. An agent cannot hear: send the owner the recordings. See [docs/sounds.md](docs/sounds.md). |
| **Error reports** | `scratch/browser-errors.log`, written by the game itself under `npm run dev` | Errors, failed promises, slow frames and freezes in the owner's own browser (any browser), each with what the hero was doing. Read it first when the owner says something went wrong in play. For a freeze the checks do not show, the soak lets the game run in real time and `PLAY_HANG` names the function it is stuck in: `PLAY_HANG=170 npm run play -- "?trials&soak=130" run=scripts/runs/soak.js`. See [docs/error-reports.md](docs/error-reports.md). |
| **Stress stage** | `npm run stress -- lift`, `npm run stress -- pick` | One interaction from many places, on a bare floor: the thing at each height, the hero coming from each side. A table of where it holds and breaks, and a picture of every case at the moment he takes hold. Run it before saying a way of taking or using something is done; one case at his feet proves little. See [docs/interaction-stress.md](docs/interaction-stress.md). |
| **Clip workshop** (begun, not yet making good clips) | `npm run fit:lift` | Fits a recording to the hero's own body within the limits of `src/game/hero/bodyModel.ts`, measured on his real skin: prints the fit and its report beside the recording as it was, and films it. Read [docs/clip-workshop.md](docs/clip-workshop.md) first: it keeps limits but does not yet know what looks like a person. |
| **Reader** | `PLAY_PORT=5193 npm run play -- "?fair" run=scripts/runs/reader.js screen=reader_store run=scripts/runs/reader-buy.js screen=reader_read`; `__GAME__.features.reader` | Opens the reader, gains a level, buys and reads a book, searches; prints the numbers and saves pictures of the whole page. `screen=name` (a picture with the HTML screens over the game; `shot=` is the 3D only) works for any screen. See [docs/reader.md](docs/reader.md). |
| **Asset check** | `npm run check:assets` | Triangle and texture budgets, clips, sockets, bones. |
| **Face** | http://localhost:5173/?lab=face (row *face*), `npm run play -- "?lab=face" run=scripts/runs/face.js size=600x600`, `run=scripts/runs/face-play.js` | The drawn faces laid over the hero's painted one: each pinned close up, or which face play gives second by second. Fitted from a Gemini sheet by `tools/face_sheet.py`. See [docs/face.md](docs/face.md). |
| **Hair** | http://localhost:5173/?lab (row *hair*), `npm run play -- "?lab" run=scripts/runs/hair.js size=500x500` | The hair the game grows: its length, and how it moves through a run, a stop and a turn, with pictures from the side. The scalp it grows on comes from `tools/blender/build_hair.py`, the drawn shape it fills from `tools/blender/hair_shape.py`. See [docs/hair.md](docs/hair.md). |
| **A body of other proportions** | `?body=hero_base`; `build_tier.py --fit-skeleton`; `tools/sheet/*.py`; `npm run play -- "?lab&body=hero_base" run=scripts/runs/body-look.js` | A body drawn with a person's proportions on a skeleton moved to its joints: correcting a drawing's proportions by measure, fitting every joint, the joints file the game moves the skeleton by, and the file for Mixamo. See [docs/character-checks.md](docs/character-checks.md#a-body-of-other-proportions). |
| **Modelled hair** | `tools/blender/fit_hair.py`, `tools/blender/merge_heads.py`; `?body=hero_base&hair=shaggy`; `npm run play -- "?body=hero_base" run=scripts/runs/hair-mesh.js size=700x700` | A hairstyle generated from a drawing, fitted to a bald body's head, cut down to the hair, and hung on the head with its own shading and springs. See [docs/hairstyle-art.md](docs/hairstyle-art.md#on-the-hero-1718-december-2026). |
| **Hair from VRoid** | `tools/blender/fit_vrm_hair.py`; `?body=hero_base&hair=vroid_male` | Ready-made anime hair from a VRoid Studio `.vrm`, fitted to a bald head with its own locks, texture and shine, coloured as the hero's in the game. `?haircolor=<name>` and `run=scripts/runs/hair-colours.js` try its colours; nine styles from VRoid's CC0 samples (`vroid_shino`, `vroid_fumiriya`, ...), each from four sides with `run=scripts/runs/hair-style.js`; grown longer with `?hairlength=2` (x0.75 to x3; the lab's *hair* row; `run=scripts/runs/hair-length.js`). **Before saying a change to the hair is done, run `run=scripts/runs/hair-collide.js`**: how far it goes into his head and body, standing and moving, with the points marked red (`__HAIRCHECK__()`). See [docs/hairstyle-art.md](docs/hairstyle-art.md#hair-from-vroid-studio-18-december-2026). |
| **Turnaround check** | `python3 tools/check_turnaround_sheet.py <sheet> --strict` | Checks a 2×2 creature model sheet for `#FFFFFF` margins, height/width parity, front/back symmetry and mirrored opposite side views; `--slice` outputs centered `front/back/left/right` PNGs for `image_to_3d.sh`. |
| **Wood sheet** | `Blender -b --factory-startup --python tools/blender/wood_sheet.py` | The hero beside every piece of wood he builds with (log, half log, rail, stick), to scale, from the game's own log: the sheet sent with the prompts for having furniture designed. See [docs/house-building.md](docs/house-building.md#having-the-furniture-designed-and-drawn). |
| **On a phone** | `npm run phone` (the build, served to the Wi-Fi), then the `Network:` address on the phone; `?touch` on any screen | The game over Wi-Fi with touch controls: a stick under the left thumb, drag right to look, pinch to zoom, buttons for strike, use, roll, tool, block, pause. When it lags, the pause screen's **Copy report** gives frame times, the processor's share of each, stalls (with the shaders and sounds made in them), see-through two-sided materials drawn in two passes, the device and errors as text to paste. Touch screens get light quality (`quality.ts`; `?quality=high` or `low`). See [docs/playing-on-a-phone.md](docs/playing-on-a-phone.md). |
| **Load time** | `npm run load-time -- http://localhost:5182/` (`fast`, `shots`); `__LOAD__` in the page | How long the game takes to start from nothing at Wi-Fi speed, by stage (code, woods, hero, files, shaders), the slowest files, and any file fetched twice. Run it after adding models or start-up work. See [docs/loading.md](docs/loading.md). |
| **Book lab** | http://localhost:5173/?book, `npm run play -- "?book" run=scripts/runs/book-turn.js size=1280x800` (also `book-pullback.js`, `book-thick.js`, `book-boards.js`, `book-spine.js`) | A book alone in 3D on a table (LeafThrough, pages drawn by `bookPages.ts`, hard covers by `bookBoards.ts`): drag a page by its corner, step and slow time, fixed views (reading, low, corner, top). From a script, `__BOOK__.drag(from, to, seconds)` films a turn into a contact sheet. See [docs/house-building.md](docs/house-building.md#the-book-in-3d-leafthrough-and-the-book-lab-17-december-2026). |

Useful switches: `?oldposture` plans the squat and bend for lifting and picking up as before 15 December 2026, to set beside the new (`npm run play -- "?oldposture" check=verify`); `?hour=21` starts the game at that hour (the checks stay at noon); `?trials` lays out the things to try (mushroom, apple, jar, log) as `?lab` and `?verify` do; `?lab=elbows` starts on another joint; `?lab&body=file` and `?verify&body=file`
use the body in the hero's own file, to compare; `?lab&gear=scavenger` shows a gear tier.

In the lab, `go to` also has `fruit bush` and `pool`, and `use` then eats or drinks.

The lab can be driven from the page's console, which is how an agent uses it:

```js
const press = (label) => [...document.querySelectorAll('#lab-bar button')].find((b) => b.textContent === label).click();
press('run'); press('0.25×'); press('wrists');
__LOOK__.measure();  // bend and turn of each wrist, fold of each elbow and knee
__LOOK__.freeze();   // stop time; __LAB__.step(5) goes five frames on
```

When reporting a character change, say which joints, views and actions were looked at in the
lab. When a new kind of defect turns up, give it a number in the body report so the next body is
checked for it without anyone having to look.

## Posing and acting without clips: the pose lab

http://localhost:5173/?pose is a lab where the hero is posed, and does short actions, with **no recorded or written
animation**: only a description of his body and of the thing. He sits, reaches the floor, picks up a 17 kg log with
his fingers round it, takes an apple from a shelf. Nothing in the game uses it yet. **Read
[docs/posing-without-clips.md](docs/posing-without-clips.md) before touching it**: it is short, and it holds what
was learned the hard way.

- The body, its rules and the solver are in `src/game/labs/poseRig.ts`; the page, the search, grips, things and actions in
  `src/game/labs/poseLab.ts`. It is driven from the page's console through `__POSE__`.
- After any change to the rules or the body, run `__POSE__.fuzz(110, seed)` with three or four seeds: it tries the
  rules against the body's real skin. After any change to the search, the grips or the fingers, run
  `__POSE__.rehearse(action)` for each action: it counts the frames that break a rule and the faults of the grip.
- A pose that looks wrong while every joint reads low stress means a way the body turns is not being measured.
  Find it and add it to `AXES`; do not tune the numbers.
- When something a person does easily is refused, ask what gives in a real body at that moment (the heels lift, the
  back rounds, the shoulder comes forward), and model that.
- An agent cannot see motion. Build the number that shows a fault before changing the code that causes it.

## Building a body

A body is built from four drawings (front, back, left, right) onto the hero's own skeleton, so
every clip works on it unchanged:

```bash
for v in front back left right; do cp public/assets/reference/hero_clean/bald/$v.png evolution-3d/raw/hero_clean_$v.png; done
```

```bash
tools/image_to_3d.sh hero_clean 1234 384 "front back left right"
```

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_tier.py -- --name hero_clean --bare-wrists --preview --strict
```

- `tools/image_to_3d.sh` uploads the drawings to a public image-to-3D service. Ask before
  sending drawings that have not been sent before.
- The drawings are used as drawn. If one is wrong (a weapon drawn on the body, a mirrored side
  view), ask for a new drawing; do not paint it out.
- `left.png` is the character's left side with the character facing the picture's left edge;
  `right.png` is the right side facing the right edge. All four views share one pose, one scale
  and a plain white background.
- `--bare-wrists` is for a body with no wrist wraps: it joins hand and arm as one skin. Leave it
  off when a wrap or a cuff hides where the hand goes on.
- The body the hero wears with no gear on is `BASE_BODY` in `src/game/hero/bodySkeleton.ts`: since 18 December 2026
  `hero_base` (`public/assets/armour/set_hero_base.glb`), with the VRoid hair (`hero_base_vroid_male.glb`,
  docs/hairstyle-art.md). `?body=hero_clean` gives the body before it, with grown hair and the changing faces. The skeleton, clips and sockets stay in
  `public/assets/hero/hero_master.glb`.
- The clean hero is drawn with his hair cut to a close dark cap (`public/assets/reference/hero_clean/bald/`):
  the game grows his hair (docs/hair.md) and lays on his face (docs/face.md). After building the body, run
  `tools/face_sheet.py -- --body hero_clean` and then `tools/blender/build_hair.py -- --name hero_clean`
  and `tools/blender/hair_shape.py -- --name hero_clean` (all with Blender, as in those pages), or he has his drawing's frown and no hair.

## Where things are written down

- [docs/character-checks.md](docs/character-checks.md): how to check a character, and what each check catches.
- [docs/face.md](docs/face.md): the hero's face that changes: the expression sheet, the tool that fits it to the head, and when he shows which face.
- [docs/hair.md](docs/hair.md): the hair the game grows and moves, the body drawn without hair for it, and what was tried before.
- [docs/hairstyle-art.md](docs/hairstyle-art.md): the Gemini prompts for seven hairstyles drawn on hero_base's bald head, to be generated in 3D and cut down to the hair.
- [docs/hero-model-analysis.md](docs/hero-model-analysis.md): what was wrong with the hero's model and how the body build deals with it.
- [docs/hero-spec.md](docs/hero-spec.md): how the hero moves, and the animation check's limits.
- [docs/blender-pipeline.md](docs/blender-pipeline.md): the hero's own asset pipeline.
- [docs/episodes-one-and-two.md](docs/episodes-one-and-two.md): the plan of 19 December 2026: he wakes in a cave with an e-reader, the cliff goes, a small waterfall, levels and a book store, boar combat with impact words, the Gemini prompts for rocks, the hoodie and the reader, and how to split the code for parallel agents.
- [docs/reader.md](docs/reader.md): the reader (R): library, store and search over the book catalogue, and experience, levels and points; how other parts give experience (`happenings`).
- [docs/story-and-world.md](docs/story-and-world.md): the agreed story, world, hero and creatures. Read this before proposing content.
- [docs/creature-art.md](docs/creature-art.md): how to have a creature, the cliff's big tree or the cliff rock drawn, with the prompts.
- [docs/creature-checks.md](docs/creature-checks.md): how to check that a creature moves as a body would, and how to add a creature to the check.
- [docs/slime-model.md](docs/slime-model.md): the slime: its model, how it moves, and what to look for in the next creature.
- [docs/horned-rabbit-model.md](docs/horned-rabbit-model.md): the horned rabbit: the first creature with legs and bones, and how to build the next one.
- [docs/boar-model.md](docs/boar-model.md): the boar: how animals that walk are built and moved, for the wolf and whatever comes next.
- [docs/fish-model.md](docs/fish-model.md): the trout: an animal that swims, and how things are seen through the water.
- [docs/bird-model.md](docs/bird-model.md): the songbird: wings that beat and fold, and where it perches.
- [docs/ground.md](docs/ground.md): the ground: how it is painted close up, what grows on it, and the small life over it.
- [docs/food-and-water.md](docs/food-and-water.md): fruit bushes, and how animals and the hero eat and drink.
- [docs/animation-pipeline.md](docs/animation-pipeline.md): the proposed base for the hero's animations (recorded clips fitted to things by warping and IK), every way considered, and the pilot that decides it. Read it before making a new move for the hero.
- [docs/posing-without-clips.md](docs/posing-without-clips.md): the guide to posing and acting with no clips: how the pose lab works, its checks, what was learned, and what it cannot do yet. Read this first; pose-lab.md is the full record.
- [docs/pose-lab.md](docs/pose-lab.md): the pose lab: posing by limits and stress with no recorded motion, its rules, and what is guessed in them.
- [docs/interaction-stress.md](docs/interaction-stress.md): the stress stage: how to run it, what `BROKEN` and `odd` mean, and what its first run found about lifting and picking up.
- [docs/clip-workshop.md](docs/clip-workshop.md): fitting a recording to the hero's body by search: the body description, the fitter, what it found on the lift, and what it still lacks.
- [docs/interactions.md](docs/interactions.md): how the hero takes, holds and uses things: mass and strength, the posture it asks for, and uses written as key poses. Read it before adding a new thing to pick up or use.
- [docs/loading.md](docs/loading.md): the loading screen, `npm run load-time`, and what makes the start slow.
- [docs/playing-on-a-phone.md](docs/playing-on-a-phone.md): playing on a phone over Wi-Fi, and the touch controls.
- [docs/water.md](docs/water.md): the pool, the stream and the rain: how they are made, how deep the hero wades, and what swimming will need.
- [docs/house-building.md](docs/house-building.md): building for the house: books as the only screen, step-by-step making, free placing by the hero, the first book (Simple Furniture, built: stool and low table), and how to have the book's ink drawings made.
- [docs/home-hill-plan.md](docs/home-hill-plan.md): the cliff, the falls and the view of the valley and village (built), and the plan for the journey down.
- [docs/concept.md](docs/concept.md) and [docs/demo-plan.md](docs/demo-plan.md): what the game is and what comes first.

## Where the code is

`src/game/` is in folders by area (since 19 December 2026). Put a new file in the folder of what it is about.

| Folder | What is in it |
|---|---|
| `src/game/` | `game.ts` (the loop and the wiring), input, touch controls, quality, loading of assets, warm-up, error and frame reports |
| `src/game/hero/` | The hero: animator, behaviour, moves, face, hair, equipment and gear, the body and skeleton, clips, IK, skin weights, interactions, chopping |
| `src/game/creatures/` | Slime, rabbit, boar, fish, bird, herds, four-legged walking, bones, far models, animals' hunger and thirst |
| `src/game/world/` | The level and the land, forest and ground, water, weather, rain, wetness, daylight and time of day, small life, fruit, the horizon |
| `src/game/home/` | The house, building, sticks, woodcutting, the book |
| `src/game/reader/` | The reader (a feature): the book catalogue, experience, levels and points, its screen |
| `src/game/sound/` | Sounds, made and played |
| `src/game/labs/` | Every lab and check: `?lab`, `?pose`, `?creature`, `?book`, `?sounds`, `?look`, `?verify`, the stress stage, motion measure, hair and skin checks |
| `src/engine3d/`, `src/engine/` | Rendering and animation pieces not tied to this game |

**A new part of the game is a feature:** its own file, and one line in `src/game/featureList.ts`. Do not wire it
into `game.ts`. How, and what a feature is given: [docs/adding-a-feature.md](docs/adding-a-feature.md).

## Working in this folder

- More than one session may be working in this checkout at once. Stage only the files, and the
  lines, that are yours; leave other uncommitted changes alone.
- **`?fresh` erases the saved house**, and so does anything with `fresh` in the address. The save belongs to the
  browser: never use it in one the owner plays in, not even in another tab. `?verify` and `?moves` neither read nor write it.
- `.claude/launch.json` is local to a machine and is not committed.
- Anything new that should keep off the rain only has to cast a shadow, and anything new that should get wet needs one line. See "Rain that meets everything" in [docs/water.md](docs/water.md).
- `evolution-3d/` and `scratch/` are ignored by git: working files and previews go there.
