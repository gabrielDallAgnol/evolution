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
| **Move stage** | http://localhost:5173/?stage | The hero's baked moves (walk, run, rest, berries, axe, slime, rabbit, sitting, log) on his real body in daylight, with the real slime and rabbit. `__STAGE__.film('rabbit')` records a scene to MP4 in real time; `__STAGE__.at(scene, t)` shows a moment. See [docs/hero-moves.md](docs/hero-moves.md). |
| **Baking a move** | `__POSE__.bake(name)` in `?pose` | Plays a move frame by frame, has the rules judge every frame (stress cap, range, limbs and held things inside the body, skin), and returns it as a clip with its check. Bake every move and write `public/assets/hero/moves/`: `npm run play -- "?pose" run=<file>` with `saves[...]`. Bake again after any change to the rules, the rig or a move. |
| **Gait comparison** | `npm run play -- run=scripts/runs/gait-fidelity.js`, beside `"?stage" run=scripts/runs/gait-baked.js` | The walk and run measured as the game plays them and as baked: bob, pelvis and shoulder turn, knee, thigh, foot, arm swing. Run it after any change to a stride or to the animator's layers; the stage alone hides what the game does to a move. See [docs/hero-moves.md](docs/hero-moves.md#measured-in-the-game-16-december-2026). |
| **Gait against real people** | `npm run check:gait` | His baked walk and run beside 18 real walks and runs (CMU) on his own skeleton, measured the same way over a step: each measure in their standard deviations, worst first, and charts in `scratch/gait/`. Run it before and after any change to a stride. The walk itself is made from them: `npm run play -- "?pose" run=scripts/runs/gait-from-real.js`. See [docs/gait-reference.md](docs/gait-reference.md). |
| **Another character's move on him, to try** | `node scripts/motion/pose-rows-to-move.mjs <rows> "<name>" speed=<m/s>`; `npm run play -- "?stage&move=<name>&dur=<s>" run=scripts/runs/look-sheet.js size=360x480` | Rows of joint turns read from a model viewer put on the hero as he stands, as a baked move, and a contact sheet of any move not in the index. A test only: the move is kept out of git. See [docs/genshin-reference.md](docs/genshin-reference.md). |
| **What the game adds to a gait, by bone** | `npm run play -- "?gait=genshin" run=scripts/runs/gait-layers.js` | Each frame of play beside the nearest moment of the walk or run as made: how far the animator's layers turn each bone away from it (degrees, usual and most). Run it when a move looks different in play from the stage. It ends with the clips left in the mixer that the animator no longer holds: any with weight is mixed into every pose (a replaced clip did this in the owner's browser and in no check). See [docs/genshin-reference.md](docs/genshin-reference.md). |
| **A strike where it must land** | `npm run stress:strike` (`"?fair&aim=0"` as recorded; `&only=h090`) | His recorded axe strike bent onto a grid of targets (heights 0.3 to 1.6 m, ahead and to each side, a surface facing him or up): at the blow, the edge's distance from the point (cm) and its direction off the surface's normal (degrees), how short the wrist was left, and a picture of every case. Run it after any change to `strikeAim.ts`, to the exact reach in the animator, or to a strike's recording. See [docs/strike-aim.md](docs/strike-aim.md). |
| **Speed and feet through a strike** | `npm run play -- "?fair" run=scripts/runs/strike-speed.js`; `run=scripts/runs/strike-feet.js` | The edge's speed and the hand's turning every frame of an aimed strike (does it gather, snap, stop, hold: set it beside the references in docs/strike-aim.md), and how far each foot slides along the ground while it is down, for strikes at nothing and aimed. Run both after any change to a strike's pace, to `chop.ts`, or to how the game moves him in a strike. |
| **Legs through a strike, and leaving one** | `npm run play -- "?fair" run=scripts/runs/strike-legs.js` (`&shots=<case>` for pictures from the front) | Frames with his knees or ankles crossed and how near they come, through a strike whole, one left by a tap to move, and three in a row, at nothing and at a slime; and how many frames after the tap the strike gives way. Run it after any change to what holds his feet in a strike or to how a strike ends. |
| **The dash to a strike** | `npm run play -- "?fair" run=scripts/runs/strike-dash.js size=300x300` | Attack pressed at a slime from four sides and four distances: how far he dashed, how soon the strike began, how far from the animal he then stands, what the arm had left to make up and in which direction, the wrist's shortfall, and a picture of each at the blow. Run it after any change to an animal's hit point (`hit` in game.ts), to `perfectStand` or to the dash. See [docs/strike-aim.md](docs/strike-aim.md). |
| **Presses and strikes** | `npm run play -- "?fair" run=scripts/runs/strike-input.js` | How many strikes one, two and three presses give, with fists and with the axe, at nothing and at a slime (never more than pressed); which set of strikes plays; and when a way to move or a roll pressed during a strike takes over. Run it after any change to the combo, the dash or what interrupts a strike. |
| **A strike's shape, and feet out of the ground leg by leg** | `npm run play -- "?stage&moves=<a>,<b>" run=scripts/runs/strike-shape.js`; `"?stage&moves=<a>,<b>&save=1" run=scripts/runs/ground-legs.js` | The first: a baked strike's forward lean, how far the back foot goes behind his hips, how low the hips go, and the hand's speed through its last quarter second, for fine adjustments made in the converter (`upright=`, `backleg=`, `ending=`). The second: each foot that would be under the ground is raised and its knee bent, the body left where the move has it; for a move from another body, in place of `ground-lift.js`, which lifts all of him by as much as one foot was under. See [docs/strike-aim.md](docs/strike-aim.md). |
| **A strike in play beside the move as made** | `npm run play -- "?fair&strike=genshin" run=scripts/runs/strike-layers.js` (his own: `"?fair"`) | Three strikes in rhythm, each frame set beside the same moment of its move: each bone's turn away from it, each strike's length in play, and the clips left in the mixer (must be none). For another character's strikes tried with `?strike=` (docs/genshin-reference.md). |
| **Strikes side by side** | `npm run play -- "?stage&moves=genshin strike 1,combat strike 1" run=scripts/runs/strike-compare.js` | Any baked strikes on his real skin: skin crushed and stretched and by which bones, the hand's top speed, the most a joint turns in a frame, the chest's whole turn. For why a move brought from elsewhere looks deformed or fast on him. See [docs/genshin-reference.md](docs/genshin-reference.md). |
| **Joint dots from a viewer** | `node scripts/motion/joint-dots.mjs scratch/genshin/traveler/walk_dots_` | Finds the white joint dots a model viewer draws over a character in a row of pictures of one move, frame by frame: how another game's walk, run or sprint is measured without taking its files. See [docs/genshin-reference.md](docs/genshin-reference.md). |
| **Jumps in a move** | `node scripts/motion/jumps.mjs [move.json]`, and `__STAGE__.film('side')` in `?stage` | Frames of a baked move where a bone turns much more than the frames either side (what reads as jumping), and the walk and run filmed from exactly his side. See [docs/gait-reference.md](docs/gait-reference.md#jumps-and-a-back-held-still-17-december-2026). |
| **Log contact** | `npm run play -- "?trials" run=scripts/runs/log-contact.js` | In the game: each palm's distance from its end of the log when it is taken, the log's jump, and how deep the real skin of hands and arms is in it while lifted and carried. Run it after any change to taking or carrying. |
| **Baked uses, as a player** | `npm run check:uses` (`npm run play -- "?trials&blind" run=scripts/runs/use-check.js` with no graphics chip) | Every use played as a baked move, tried as a player does: walked or run up from random places, E pressed on the way, uneven frames. All must be taken. `&still` holds the animals still (a charge is not a refusal), `&species=pine` tries another tree's log. Run it before showing any use to the owner. See [docs/baked-uses.md](docs/baked-uses.md). |
| **Log sweep** | `npm run play -- "?trials" run=scripts/runs/log-sweep.js` (`&sweep=round` or `&sweep=nudged`; `&blind` with no graphics chip) | The log taken from eight sides, turned five ways, and moved as he arrives: taken or not, how far the palms are at the touch and when it rises, and what he had to slide or shuffle to put it right. Run it after any change to taking a thing. |
| **Stops in a move** | `node scripts/motion/stops.mjs [move.json]` | How often a baked move comes nearly to a standstill on its way, which reads as robotic, with its speed as a line. Mark keys he only passes through `through`. |
| **Changing tools** | `npm run play -- "?fair&blind" run=scripts/runs/tool-switch.js size=160x100` (`&n=16`, `&only=run`, `&only=broken`, `&fps=30`) | The axe drawn and put away standing, walking and running, from many moments of the stride: jumps of the hands, jumps in the tool's turning, how deep the tool is in him. Run it after any change to the tool change, to where things hang, or to what turns a wrist. See [docs/hero-moves.md](docs/hero-moves.md#changing-tools-22-december-2026). |
| **Hands on a log's ends** | `npm run play -- "?trials&blind" run=scripts/runs/log-hands.js size=160x100` (`&species=pine`, `&pics`) | The gap between the skin of each hand and its end of the log, for the test log and one of each tree, taken, standing, walking and set down. Run it with `log-contact.js` after any change to the lift, the carry or the logs. See [docs/baked-uses.md](docs/baked-uses.md). |
| **Joins between moves** | `npm run play -- "?fair" run=scripts/runs/joins.js` (`"?fair&joins=crossfade"` as before 20 December 2026, `joins=eased`) | At each change of move (strike from standing, a walk and a run, roll, a blow taken, a move by key): how far a part's change of movement in one frame stands out from the frames round it, the kink a join adds. Run it after any change to how moves are joined or to a fade's length. See [docs/hero-moves.md](docs/hero-moves.md#joining-one-move-to-the-next-by-inertia-20-december-2026). |
| **Joint inspector** | http://localhost:5173/?look=wrists | The same close views beside the real game, for something seen only at a place or a moment in play. |
| **Body report** | end of `tools/blender/build_tier.py` | Numbers for a built body: one closed skin, triangle budget, skinning, wrist shape, ledges, joins. `--strict` fails the build on it. |
| **Play from a command** | `npm run play -- at=-160,1.2 look=1.35,0.3,5 shot=pool` | Pictures, frame times and the hero's checks with no window and no server. `check=verify twice` proves a check comes out the same; `view=x,y,z,tx,ty,tz` puts the camera anywhere (the cliff from the valley); `sheet=prefix` makes a contact sheet of a move. Another session already playing? Set `PLAY_PORT=5191`. See [docs/playing-from-a-command.md](docs/playing-from-a-command.md). |
| **Animation check** | http://localhost:5173/?verify | Plays the hero through everything (about 3.5 minutes) and reports meshes inside the body, joints past their range, hands that miss, jumps, and skin crushed past 550 triangles (the clay look). |
| **Motion measure** | `npm run play -- "?trials" run=scripts/runs/motion.js` | How natural a use is, in numbers: the hand's path and its pushes of speed, how far each joint turned, how far apart the joints start, the free hand; and a film from the side of the working hand. Use it before saying a new way to take or use something is done. See [docs/interactions.md](docs/interactions.md#what-makes-a-use-look-natural-and-how-to-tell). |
| **Skin strain** | `npm run play -- run=scripts/runs/skin-strain.js`, and the `skin:` line in `?lab` | How many of the body's triangles are crushed or stretched in a pose, by bone, eating and drinking. The hero's file now holds fitted weights (next row); `node scripts/skin/fit.mjs off` puts Blender's back to compare, `write` the fitted. See [docs/character-checks.md](docs/character-checks.md#the-skin-in-a-crouch-why-eating-and-drinking-look-like-clay). |
| **Skin weights fitted to his poses** | `scripts/runs/skin-poses.js` (`"?trials&blind"`, then `"?stage&body"`), then `node scripts/skin/fit.mjs`, `node scripts/skin/crumple.mjs fitted`, `node scripts/skin/fit.mjs write` | Keeps every pose of the animation check and of 23 baked moves, and fits his skin's weights to them in some three minutes: crushed and stretched before and after, by move. `strain.mjs trials bones` says which joints crush what; `crumple.mjs` whether the skin was creased to get there (always read both). Run it after building a body again. `npm run play -- "?stage&poses=trials:Roll:0.3&close" run=scripts/runs/skin-look.js size=420x420` shows two sets of weights in the same poses side by side; `run=scripts/runs/skin-same.js` him standing, walking and running, for `compare-shots.mjs`. See [docs/character-checks.md](docs/character-checks.md#the-weights-fitted-to-his-own-poses-22-december-2026). |
| **Size lab** | http://localhost:5173/?size, `npm run play -- "?size&blind" run=scripts/runs/size-lab.js size=960x540` (`&pics=0`, `&own=none`) | The hero's gift of size (small, normal, big) with no hero: a pebble, a turnip, the game's log, a stool, a real slime and a real boar on a bare floor with a post of his height. The run grows and shrinks each, waits out a hold, asks past his reach and his count, trains from nothing, and says the scale reached, the pop and hold times, each creature's body and how far its feet slide at each size, and that no number is NaN. Scripted through `__SIZE__`. Run it after any change to `src/game/gift/` or to how a creature uses its `scale`. See [docs/size-gift.md](docs/size-gift.md). |
| **Rock lab** | http://localhost:5173/?rock, `npm run play -- "?rock" run=scripts/runs/rocks.js` | Every kind of rock made in code, in the game's light, with a post for scale: seed, close views, wire, triangles, moss, and a painted skin tried live (`__ROCK__.skin(url)`). See [docs/rocks.md](docs/rocks.md). |
| **Movement check** | `npm run check:creatures` | How every creature moves, in a second: gravity, speed in the air, starts and stops, sliding or floating feet, the body popping up or down between steps (`pop`, 4 cm), frame rate; for what swims or flies, going sideways or gaining speed with no stroke. Run it after any change to a creature, and before calling a new one done. See [docs/creature-checks.md](docs/creature-checks.md). |
| **Hero's movement** | http://localhost:5173/?moves | The same questions asked of the hero, on the skin of his soles: sliding feet, starts and stops, frame rate. About 10 seconds. See [docs/creature-checks.md](docs/creature-checks.md#the-hero). |
| **Water and weather** | http://localhost:5173/?water, `?water&rain` | Starts at the pool, fair or in rain. Each part of the water can be turned off from the console. See [docs/water.md](docs/water.md). |
| **Animal build report** | end of `tools/blender/build_<animal>.py` | One closed skin, triangles, feet on the ground, and **no paint shared** between two places on the body, which shows as patches of one part on another. A failure stops the build and says where. |
| **Sound lab** | http://localhost:5173/?sounds, `?hear`, `npm run play -- sounds=all` | Every sound at a button with its picture and numbers; the name of each sound as you play; and a check from a command that also saves recordings. An agent cannot hear: send the owner the recordings. See [docs/sounds.md](docs/sounds.md). |
| **Error reports** | `scratch/browser-errors.log`, written by the game itself under `npm run dev` | Errors, failed promises, slow frames and freezes in the owner's own browser (any browser), each with what the hero was doing. Read it first when the owner says something went wrong in play. For a freeze the checks do not show, the soak lets the game run in real time and `PLAY_HANG` names the function it is stuck in: `PLAY_HANG=170 npm run play -- "?trials&soak=130" run=scripts/runs/soak.js`. See [docs/error-reports.md](docs/error-reports.md). |
| **Stress stage** | `npm run stress -- lift`, `npm run stress -- pick` | One interaction from many places, on a bare floor: the thing at each height, the hero coming from each side. A table of where it holds and breaks, and a picture of every case at the moment he takes hold. Run it before saying a way of taking or using something is done; one case at his feet proves little. See [docs/interaction-stress.md](docs/interaction-stress.md). |
| **Animation library** | `npm run play -- "?pose&body=hero_base&save=1" run=scripts/runs/bake-library.js` (list: `scripts/runs/library-moves.json`); `"?stage" run=scripts/runs/move-quality.js`; `"?stage&moves=a,b" run=scripts/runs/move-sheet.js`; `?stage&play` (the moves list) | Mixamo clips on his body baked into game moves (out of the ground, in place where the game moves him), how good each looks on his real skin (under the ground, jumps, sliding), contact sheets from side and front, and every move playable on a phone. Also `ground-lift.js`, `join-moves.js`, and `polish-moves.js` (smooths single-frame foot/toe snaps and pins planted feet with leg IK) for moves made otherwise. See [docs/animation-library.md](docs/animation-library.md). |
| **Building moves** | `npm run play -- "?pose&body=hero_base" run=scripts/runs/warp-lash.js` | A recorded body with the hands put exactly on a joint by exact warp keys: the first building move. See [docs/building-moves.md](docs/building-moves.md). |
| **Mixamo in the pose lab** | `npm run play -- "?pose&body=hero_base&file=lift_heavy" run=scripts/runs/pose-reader.js`; `run=scripts/runs/rules-vs-people.js`; `"?pose&body=hero_base&to=3.2" run=scripts/runs/warp-lift.js` | A recording read as lab poses (`PoseRig.readPose`) and solved back, with each limb's miss; every rule's range beside how far Mixamo's people go on his body (run it after any change to the rules, with the fuzz); and a recording bent onto a thing at several heights (`__POSE__.warp`), with what is inside what and when, and six pictures of each height on a sheet (`scratch/shots/warp_<height>_sheet.jpg`). `run=scripts/runs/back-side-bend.js` sets the back's side bend as the rules read it beside the shoulders' line over the hips'; `"?pose&body=hero_base&file=lift_light" run=scripts/runs/fingers-read.js` says how near a recording's fingers come back when read. The start of moves made from Mixamo's keys and fitted to things at any height. See [docs/mixamo-keys.md](docs/mixamo-keys.md). |
| **Mixamo as a baked move** (rules not yet fair to recordings) | `npm run play -- "?pose&body=hero_base&file=<file>&clip=<clip>&name=<move>" run=scripts/runs/bake-mixamo.js` | A Mixamo download made on the body's rig, converted by `tools/blender/body_clips.py --fingers --out`, judged frame by frame by the pose lab's rules and baked with `&save=1`. Read [docs/hero-moves.md](docs/hero-moves.md#recordings-from-mixamo-as-baked-moves-scriptsrunsbake-mixamojs) first: the rules misread real motion. |
| **Gait speed sweep** | `npm run play -- "?body=hero_base&gaitspeed=run:4.3" check=moves` | Sets the speed at which a body's own walk or run stands its foot still, to try a row of them against the movement check. See [docs/character-checks.md](docs/character-checks.md#the-runs-speed-found-by-the-movement-check-18-december-2026). |
| **Hair from VRoid** | `tools/blender/fit_vrm_hair.py`; `?hair=<style>`; `npm run play -- run=scripts/runs/hair-mesh.js size=700x700` | Ready-made anime hair from a VRoid Studio `.vrm`, fitted to a bald head with its own locks, texture and shine, coloured as the hero's in the game; and how it swings through a run, a stop and a turn. See [docs/vroid-hair.md](docs/vroid-hair.md). |
| **Creation screen** | http://localhost:5173/?create (and before play when no hero has been made); `npm run play -- "?create" run=scripts/runs/create-sheet.js size=600x600` | The hero's outfit and hair, eye and skin colours chosen and seen live in the game's light, then *Wake up*. The run makes one contact sheet of every choice, morning and evening (`scratch/shots/create_sheet.jpg`); `run=scripts/runs/look-lab.js` in `"?lab"` shows each eye colour and skin tone close up in the game. Scripted through `__CREATE__`; the look in play through `__APPEARANCE__`. Colours are in `public/assets/palettes.json`. See [docs/character-creation.md](docs/character-creation.md). |
| **Outfit masks** | `python3 tools/paint_outfit.py --all --check-dir scratch/outfit_masks --strict` | Beside every painted outfit, `mask_2k.png` (r: the skin that shows, g: the irises) for recolouring skin and eyes; how much of hands and head is skin, and the irises found, failing under `--strict`; and each mask laid over its outfit in four views. Run it after painting any outfit. See [docs/character-creation.md](docs/character-creation.md#the-masks-toolspaint_outfitpy-and-toolsoutfit_maskspy). |
| **Impact words** | `npm run play -- "?fair" run=scripts/runs/impact-words.js size=1280x720` (`?fair&katakana`); key **P** in play | Every kind of word settled, and the pop and fall frame by frame as contact sheets. See [docs/impact-words.md](docs/impact-words.md). |
| **Reader** | `PLAY_PORT=5193 npm run play -- "?fair" run=scripts/runs/reader.js screen=reader_store run=scripts/runs/reader-buy.js screen=reader_read`; `__GAME__.features.reader` | Opens the reader, gains a level, buys and reads a book, searches; prints the numbers and saves pictures of the whole page. `screen=name` (a picture with the HTML screens over the game; `shot=` is the 3D only) works for any screen. See [docs/reader.md](docs/reader.md). |
| **Animal combat** | `npm run play -- "?fair" run=scripts/runs/animal-combat.js size=960x540` | Each animal alone with the hero in the real game: the boar when he stays, backs off, strikes it, rolls; the slime and the rabbit struck; a faint. Its acts, the blows and when, the words, his health. Run it after any change to a creature's mind or to what a blow does. See [docs/animal-combat.md](docs/animal-combat.md). |
| **Asset check** | `npm run check:assets` | Triangle and texture budgets, clips, sockets, bones. |
| **A body of other proportions** | `?body=<id>` (the hero's, hero_base, is the default); `build_tier.py --fit-skeleton`; `tools/sheet/*.py`; `npm run play -- "?lab&body=hero_base" run=scripts/runs/body-look.js` | A body drawn with a person's proportions on a skeleton moved to its joints: correcting a drawing's proportions by measure, fitting every joint, the joints file the game moves the skeleton by, and the file for Mixamo. See [docs/character-checks.md](docs/character-checks.md#a-body-of-other-proportions). |
| **Turnaround check** | `python3 tools/check_turnaround_sheet.py <sheet> --strict` | Checks a 2×2 creature model sheet for `#FFFFFF` margins, height/width parity, front/back symmetry and mirrored opposite side views; `--slice` outputs centered `front/back/left/right` PNGs for `image_to_3d.sh`. |
| **Wood sheet** | `Blender -b --factory-startup --python tools/blender/wood_sheet.py` | The hero beside every piece of wood he builds with (log, half log, rail, stick), to scale, from the game's own log: the sheet sent with the prompts for having furniture designed. See [docs/house-building.md](docs/house-building.md#having-the-furniture-designed-and-drawn). |
| **On a phone** | `npm run phone` (the build, served to the Wi-Fi), then the `Network:` address on the phone; `?touch` on any screen | The game over Wi-Fi with touch controls: a stick under the left thumb, drag right to look, pinch to zoom, buttons for strike, use, roll, tool, block, pause. When it lags, the pause screen's **Copy report** gives frame times, the processor's share of each, stalls (with the shaders and sounds made in them), see-through two-sided materials drawn in two passes, the device and errors as text to paste. Touch screens get light quality (`quality.ts`; `?quality=high` or `low`). See [docs/playing-on-a-phone.md](docs/playing-on-a-phone.md). |
| **Installed on a phone** | `npm run check:pwa` | Builds the phone's game, installs it in a fresh Chrome, stops the server and starts it again, then builds again: it must start from what it kept with nothing missing, show the new build on the second start, and still have what was saved. Run it after any change to how the game fetches a file (a HEAD request, a new kind of file). A phone keeps the game only over https or localhost. See [docs/playing-on-a-phone.md](docs/playing-on-a-phone.md#installed-with-no-network-20-december-2026). |
| **The skin question, both ways** | `npm run play -- "?pose&body=hero_base&seeds=1,2,3,4" run=scripts/runs/fuzz-time.js` | The pose lab's random test asked the quick way (rays through a tree of boxes, `poseSkin.ts`) and the whole sum, on the same seeds: the verdicts must be the same, and the time of each. Run it after any change to `poseSkin.ts` or to the body. `__POSE__.skinExact(true)` asks the old way. |
| **The camera and the rock** | `npm run play -- "?cave" run=scripts/runs/camera-walls.js` (`?cave&raytiles` as it was) | The camera turned to eight sides at three heights from ten places in and by the cave: the line from his head to it must cross no drawn rock; and what its five rays of a frame cost. Run it after any change to the cave, the outcrop or what the camera may not pass (`forRays`, `raySplit.ts`). |
| **The picture's grade** | `?grade=plain`, `warm`, `none` (storybook without it); `?smooth=msaa`; `?post=0` (the game as it was); `npm run play -- "?fair&quality=low" size=2560x1440 run=scripts/runs/frame-whole.js` (a whole frame's cost, to set two set-ups side by side); `npm run play -- "?fair&quality=high&grade=plain" size=960x540 run=scripts/runs/grade-sheet.js` | Shade in creases, bloom and a colour grade by the hour, over the picture as it is drawn (`src/game/picture.ts`). The run makes a contact sheet for morning, noon and evening: six views, as it was and with each grade. `__GAME__.features.picture.set({ grade, shade, bloom, off })` changes it live; `?ms=0` and `?aa=0` turn off the smoothing of edges in its buffer and in the canvas, to measure. See [docs/tooling-and-look-plan.md](docs/tooling-and-look-plan.md), prompt 8. |
| **Measuring with no graphics chip** | `npm run play -- "?fair&blind" run=<file> size=160x100` | `?blind` runs the game without drawing it (a `shot()` still draws): about 15 seconds in a cloud container, where drawing every frame takes many minutes. For any run that reads numbers off the hero or an animal. A run that needs Three.js imports `/scripts/runs/three.js`. See [docs/playing-from-a-command.md](docs/playing-from-a-command.md). |
| **Starts, stops, turns and feet** | `npm run play -- "?fair&blind" run=scripts/runs/gait-suite.js size=160x100` (`&only=stop`); `run=scripts/runs/ground-slopes.js` | The first: how far a foot pops in one frame through every start, stop, turn and change of pace, and joins from eight moments of the stride. The second: feet on slopes and over the lip of the cave's mouth, at 30, 60 and 120 frames a second. Run both after any change to what holds his feet (`placeFeet`, `holdFoot`). See [docs/gait-reference.md](docs/gait-reference.md). |
| **Feet through what is sudden; a roll out of a stroke** | `npm run play -- "?fair&blind" run=scripts/runs/feet-acts.js size=160x100` (`&only=turn`, `roll`, `strike`, `struck`, `out`; `&fps=30`; `&only=turn&pics=turn size=300x300`); `run=scripts/runs/stroke-roll-out.js` (`&trace=<n>`) | The first: a roll and a strike begun at 16 moments of the walk and the run, turning about from standing, a stagger from each side: kinks and slides of each foot. The second: how far the axe's edge and the hands jolt as he rolls out of an aimed stroke, at 14 moments. Run them after any change to joins (`inertialBlend.ts`), to what holds his feet, or to how a stroke is let go of. See [docs/gait-reference.md](docs/gait-reference.md) and [docs/strike-aim.md](docs/strike-aim.md). |
| **His small acts** (stretch, think, look far) | `npm run play -- "?pose&body=hero_base&acts=think&save=1" run=scripts/runs/author-acts.js size=160x100`; `node scripts/motion/act-style.mjs think` | Small acts written as curves (`scripts/motion/acts.js`), fitted to his limits and baked; and whether one is in the style they all share: its five parts, a hold that goes on, unlike sides, the body first. Read [docs/acts.md](docs/acts.md) before making or changing one. |
| **How he stands, and what he looks at** | `npm run play -- "?fair&blind&restless" run=scripts/runs/bearing.js size=160x100` (add `&trials` for E pressed meanwhile; `&pics` with `size=360x480` for pictures); `"?fair&blind" run=scripts/runs/attention.js size=160x100`; `?bearing=0` as before | The first: standing ready near an angry animal, badly hurt, and the small acts he does left alone: the kink and the frames to an answer out of each into a strike, a roll, a walk and a run, from many moments. The second: how soon his face is on an animal that is angry with him and whether it stays there, how fast the head goes, and glances at things he passes. Run them after any change to `bearing.ts`, `attention.ts`, `restless.ts` or `turnHead`. See [docs/hero-moves.md](docs/hero-moves.md#standing-ready-hurt-and-with-nothing-to-do-22-december-2026). |
| **Breath and follow-through** | `npm run play -- "?fair&blind" run=scripts/runs/body-life.js size=160x100`; `"?trials&blind" run=scripts/runs/log-sway.js` | How much the breath moves chest, shoulders and head, rested and winded; how his hands swing on as he stops; how fast his head looks round; and the log following his sway. Run them after any change to `bodyLife.ts`. See [docs/hero-moves.md](docs/hero-moves.md#breath-and-weight-22-december-2026). |
| **The camera's motion** | `npm run play -- "?fair&blind" run=scripts/runs/camera-feel.js size=160x100` | What the camera does to him in the picture, in pixels: a roll, a fall, the shake of a blow (him and the trees must move together), the wheel, the self-turning, the stick, at 30, 60 and 120 frames a second. Run it after any change to `followCamera.ts` or `triggerShake`. See [docs/camera.md](docs/camera.md). |
| **Being struck, thrown and rolling** | `npm run play -- "?fair&blind" at=-120,10 run=scripts/runs/hurt-felt.js size=160x100`; `run=scripts/runs/hurt-ground.js` | The first: whether a press at any moment of a roll, a stagger or a fall is kept and does its one act, and when; where the head goes for a blow from each side; jolts and sliding feet. The second: how high his lowest skin is through the roll, the fall and the rise, and when thrown in the middle of another move. A move that hangs in the air is let down by `node scripts/motion/lower-hips.mjs`. |
| **Jolts through a strike and out of it** | `npm run play -- "?fair&blind&who=axe" run=scripts/runs/strike-exit.js size=160x100` (`&who=fist`); `run=scripts/runs/strike-fists.js` (`&at=rabbit`, `&pics`) | The first: the worst single-frame jolts of hands, feet and the edge, for strikes whole, chained, left by a step or a roll. The second: how near each bare fist comes to an animal and how far he goes down for it, with pictures: look for a back bent double. |
| **An animal struck; the boar and the slime meeting him** | `npm run play -- "?fair&blind" run=scripts/runs/animals-struck.js size=160x100`; `run=scripts/runs/boar-meets.js`; `run=scripts/runs/slime-lunge.js` | How much of a flinch is in the picture the hit freeze holds, and the flight and landing after; whether the boar's tusks reach the man they hurt, also off to one side, and that it is never inside him; where a lunge lands. Run them after any change to a creature's body or mind. |
| **His eyelids** | `npm run play -- "?fair&blind&shots=0" run=scripts/runs/eyelids.js size=160x100`; without `shots=0`, `size=960x720`, for pictures; `run=scripts/runs/eye-places.js` for a new body | How often he blinks and for how long, looks that bring a blink, eyes shut by a blow; close pictures of lids open, half and shut; and where the eyes are on a new body's face. See [docs/face.md](docs/face.md). |
| **What a frame costs, by part** | `npm run play -- "?fair&quality=low" run=scripts/runs/frame-parts.js`; `npm run play -- "?fair&quality=low" size=2560x1440 run=scripts/runs/frame-cost.js` | Draw calls and triangles of a whole frame (every pass) and of each part of the scene, at home, the pool, the woods and the cave; and the graphics chip's time for a frame with each part hidden. Run both before and after anything meant to make the game lighter, or that adds something drawn everywhere. **`npm run check:frame`** fails when a frame draws more than its budget, in light and full quality: run it after adding anything drawn in the world. On a phone, the pause screen's **Measure parts** does the timing on the phone's own chip and puts it in the report and in `scratch/browser-errors.log` (`measure`). See [docs/playing-on-a-phone.md](docs/playing-on-a-phone.md#heat-a-limit-on-frames-and-what-a-frame-costs-by-part-19-december-2026). |
| **Textures in memory, and packed copies** | `npm run play -- "?fair" run=scripts/runs/texture-memory.js`; `npm run assets`; `?packed=0` | Every texture the scene uses and its megabytes on the graphics chip, largest first, and the files fetched to start. `npm run assets` makes the copies the game loads first (KTX2, in `public/assets/_packed/`, not in git; builds make them); `?packed=0` loads the sources. Run the measure after adding any model or picture. See [docs/tooling-and-look-plan.md](docs/tooling-and-look-plan.md#what-was-done-and-learned-20-december-2026). |
| **Two sets of pictures side by side** | `node scripts/compare-shots.mjs before_ after_` | For each view in `scratch/shots/` taken twice (`shot=before_home`, `shot=after_home`): how far apart the two pictures are, and both with their difference on one sheet. For a change that should not show, or that should. Take the same views twice unchanged first, to know what two runs differ by. |
| **Random play** | `npm run play -- "?trials&blind" run=scripts/runs/random-play.js size=160x100` (`&seed=2`, `&only=log`, `&fps=30`) | Keys, blows and things used at random moments, and every single-frame jolt of a hand, foot or head with the presses before it. It finds what no planned check asks. Two or three seeds after any change to the animator, to joins, or to what interrupts what. See [docs/hero-moves.md](docs/hero-moves.md#random-play). |
| **Is all of him there** | `npm run play -- "?fair&blind" run=scripts/runs/whole-body.js size=160x100` | Every act begun from standing perfectly still, and whether every bone still has a place: one that is no number is not drawn, and every measure of depth or distance passes it. Run it after any change to the animator. `?verify` asks the same in each scene. See [docs/filming-changes.md](docs/filming-changes.md#what-the-first-films-found-22-december-2026). |
| **A change filmed, before and after** | `npm run film -- stop thrown before=main` | The same scene of the real game as it was (top) and as it is (bottom), at speed and then slowly, as an MP4 for a phone, in `scratch/films/`. **Send the owner one with every change to how something moves.** Scenes are in `scripts/runs/film.js`, a line each. See [docs/filming-changes.md](docs/filming-changes.md). |
| **Load time** | `npm run load-time -- http://localhost:5182/` (`fast`, `shots`); `__LOAD__` in the page | How long the game takes to start from nothing at Wi-Fi speed, by stage (code, woods, hero, files, shaders), the slowest files, and any file fetched twice. Run it after adding models or start-up work. See [docs/loading.md](docs/loading.md). |
| **The game plan's whiteboard** | `python3 tools/whiteboard/plan_data.py && python3 tools/whiteboard/plan_doc.py && python3 tools/whiteboard/make_board.py && python3 tools/whiteboard/batches.py` | The whole-game plan kept as one data file, from which its page (docs/game-plan.md) and its whiteboard are both made: the board laid out by code, a rough picture of every box, a list of what overlaps, and what changed since it was last sent. Run it after any change to the plan. See [docs/game-plan.md](docs/game-plan.md#the-whiteboard). |
| **The gift of size in play** | `npm run play -- "?fair&trials&blind" run=scripts/runs/size-gift.js size=160x100` (`&touch`, `&pics` with `size=640x400`); `__GAME__.features.sizeGift` | He is walked up to a pebble, a log, a slime and a boar and X (bigger) and Z (smaller) are pressed through the game's input: what was aimed at, sizes reached, training before and after, an overreach and a refusal on a creature (he reels, no health lost), the touch buttons, and training read back from the store. Ends with `notANumber`, which must be `none`. Run it after any change to `src/game/gift/`, to a creature's `scale`, or to `hitHero`. See [docs/size-gift.md](docs/size-gift.md#the-gift-in-play). |
| **Built small, then grown** | `npm run play -- "?fair&blind" run=scripts/runs/size-build.js size=160x100` (`&pics` with `size=640x400`; `"?fair&blind&touch"` with `&touch`); `?parts=stool` in play; `__GAME__.features.smallBuild` | A stool is made the old way, then one is built small from its parts by the key C, followed frame by frame, asked to grow past his reach, carried by the game's lift, and grown with REACH at furniture: pieces placed and when, seconds, final scale, its pieces and box beside the old way's (must be the same to under 3 mm), whether it stops him, is counted and sat on; one built on the workbench, a table and a stool on it; all read back from the store. Ends with `notANumber`. Run it after any change to `src/game/gift/smallBuild.ts`, to `PLANS` or `makePart` (builds.ts), or to taking and setting down. See [docs/size-gift.md](docs/size-gift.md#built-small-then-grown). |
| **What a sized thing does** | `npm run play -- "?fair&trials&blind" run=scripts/runs/size-does.js size=160x100` (`&only=log,way,creatures,blows`; `&pics` with `size=640x400`) | At small, normal and big: what a log weighs, whether and how fast it is taken, whether it is in his way (`level.blockers`); a slime's, a boar's and a rabbit's speed, sliding feet and how far a blow sends each; what a slime's and a boar's blow takes from him. Ends with `normalAgain` and `notANumber`. Run it after any change to `sized` in a creature, to `strideBy` (herd.ts), to `solid.ts`, or to how a thing is taken. See [docs/size-gift.md](docs/size-gift.md#what-a-sized-thing-does). |
| **The gift unused, and saves that cannot be read** | `npm run play -- "?fair&trials&blind" run=scripts/runs/size-review.js size=160x100` | Rubbish under the gift's two keys in the browser must be read as nothing; with nothing sized the level's blockers and things must not change and every thing offered is at scale 1; a log made big and let go leaves no blocker. Ends with `faults`, which must be `none`. Run it after any change to what the gift keeps, to `solid.ts`, or to what is offered. See [docs/size-gift.md](docs/size-gift.md#the-review). |
| **The gift's loose ends** | `npm run play -- "?fair&trials&blind" run=scripts/runs/size-ends.js size=160x100` (`&only=words,controls,training,flight,bench,pace,resize`; `&only=picture` with `screen=gift_words size=960x540`) | The gift's drawn words and sounds, and that the stagger of an overreach is no hurt (no red, no WHAM, beside a real blow); Z, X and C doing nothing with the reader or the book open, typing or paused; what one thing pressed back and forth trains, and how many uses and minutes each step of REACH takes; a toy read again from the store while its parts fly; a toy grown from the workbench (hops down, or refused with no room); his pace with a small log; each creature's `resize`. Ends with `faults` and `notANumber`, which must be `none`. Run it after any change to `sizing.ts`, to what the gift tells (`drawnWords`, the four `size` sounds), to `takeBlow`, or to a creature's `resize`. See [docs/size-gift.md](docs/size-gift.md#the-loose-ends). |
| **The land under the gift of size** | `npm run play -- "?fair&blind" run=scripts/runs/size-land.js size=160x100` (`&only=boulder,tree,bush`; `&frame`; `&pics` with `size=640x400`) | A boulder, a tree and a fruit bush at the three sizes in the real game: what stops a body and the camera, strokes of the axe and logs, fruit borne and how high it hangs, the animals at a sized bush. Run it after any change to `landGift.ts`, to how the woods draw their copies (`forest.sized`), to `woodcutting.ts` or to `food.ts`. See [docs/size-gift.md](docs/size-gift.md#parts-of-the-land). |
| **The house in his pocket** | `npm run play -- "?fair&blind" run=scripts/runs/size-house.js size=160x100` (`&pics` with `size=640x400`; `&houseat=-125,-2` or `&houseat=-150,-6,away` for a start as a reload finds it); `?houseat=x,z` in play; `__GAME__.features.houseGift` | The whole house folded up by the gift (Z, REACH 6), carried 25 m at his shoulder and set down (X): the seconds of the fold, what left and rejoined the level (blockers, usables, things made), that he walks where it stood, that its walls stop him and its door lets him in where it is now, that he sits on a stool inside, the outline's colour where it fits and does not, and what the browser kept. Run it after any change to `house.ts`, `builds.ts` or anything that reads where the house is (`HOUSE_AT` in level.ts). See [docs/size-gift.md](docs/size-gift.md#the-house-in-his-pocket). |
| **Book lab** | http://localhost:5173/?book, `npm run play -- "?book" run=scripts/runs/book-turn.js size=1280x800` (also `book-pullback.js`, `book-thick.js`, `book-boards.js`, `book-spine.js`) | A book alone in 3D on a table (LeafThrough, pages drawn by `bookPages.ts`, hard covers by `bookBoards.ts`): drag a page by its corner, step and slow time, fixed views (reading, low, corner, top). From a script, `__BOOK__.drag(from, to, seconds)` films a turn into a contact sheet. See [docs/house-building.md](docs/house-building.md#the-book-in-3d-leafthrough-and-the-book-lab-17-december-2026). |

Useful switches: `?strike=<name>` plays another character's strikes in place of his own, with a dash to the animal and a gentle bend onto it; with no switch it tries `genshin main` (Bennett's first two attacks, the owner's trial of 21 December 2026: files kept out of git, so absent anywhere but the owner's machine), and `?strike=own` is his own strikes (docs/strike-aim.md); `?aim=0` leaves his axe strikes as recorded, aimed at nothing (docs/strike-aim.md); `?aim=bend` aims them by bending the recording, as first built (an aimed strike is otherwise generated for its target, the body going down for a low one); `?slim=0.6` narrows his hips and belly as a trial, like `?build=` (docs/genshin-reference.md); `?stand=idle upright` plays another baked move as his standing, to try a posture (`node scripts/motion/upright-idle.mjs` makes that one from his idle: docs/genshin-reference.md); `?build=0.5` moves his build (arms, trunk, shoulders) that share of the way to the Traveler's, as a trial of proportions (docs/genshin-reference.md); `?gait=genshin` plays another character's walk and run put on him, to try (a test, files kept out of git: docs/genshin-reference.md); `?joins=crossfade` joins one move to the next by mixing them evenly, as before 20 December 2026, and `?joins=eased` by an eased mixture (now by inertia: docs/hero-moves.md); `?fps=60` (or `0`) lifts light quality's limit of 30 frames a second, and `?allround` draws the woods all round him as before 19 December 2026 (docs/playing-on-a-phone.md); `?cave` starts in the cave inside the outcrop, where the hero wakes (docs/outcrop.md); `?oldposture` plans the squat and bend for lifting and picking up as before 15 December 2026, to set beside the new (`npm run play -- "?oldposture" check=verify`); `?hour=21` starts the game at that hour (the checks stay at noon); `?trials` lays out the things to try (mushroom, apple, jar, log) as `?lab` and `?verify` do; `?lab=elbows` starts on another joint; `?body=<id>` tries another body built the same way (the hero's is hero_base); `?keyed` in `?pose` bakes a move stopping at every key, as before 18 December 2026, to compare. In play, keys 6 to 0 and Y, U, I, O try the baked moves where he stands (docs/hero-moves.md).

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
animation**: only a description of his body and of the thing. His walk, run, rest and actions (berries, the axe, a
log, a slime, a rabbit, sitting) are made here and baked into the clips the game plays. **Read
[docs/posing-without-clips.md](docs/posing-without-clips.md) before touching it**, and
[docs/making-hero-moves.md](docs/making-hero-moves.md) before making a move: both are short, and hold what was
learned the hard way.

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
- Moves for the game are made here and baked (`__POSE__.bake`): see [docs/hero-moves.md](docs/hero-moves.md). When a
  hand stops short, the key's note says which rule stopped it; read that before moving targets about.

## Building a body

A body is built from four drawings (front, back, left, right) onto the hero's own skeleton, so
every clip works on it unchanged:

```bash
for v in front back left right; do cp public/assets/reference/hero_base/$v.png evolution-3d/raw/hero_base_$v.png; done
```

```bash
tools/image_to_3d.sh hero_base 1234 384 "front back left right"
```

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_tier.py -- --name hero_base --bare-wrists --fit-skeleton --preview --strict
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
- The hero's body is `BASE_BODY` in `src/game/hero/bodySkeleton.ts`: hero_base, at a person's proportions
  (`public/assets/armour/set_hero_base.glb` and its joints file). His moves are in `public/assets/hero/moves/hero_base/`,
  his walk and run from Mixamo in `public/assets/hero/clips/hero_base.glb`, his hair from VRoid (docs/vroid-hair.md). The skeleton, the tool sockets and the attacks,
  roll, jump, block and hit stay in `public/assets/hero/hero_master.glb`.
- The first hero (hero_clean, 3.5 heads tall), his moves, his drawings and the four gear tiers drawn for him were
  removed on 18 December 2026, with the tools that served only them (`?oldmoves`, the CMU `?gait`, the `?clips`
  tryout, the clip workshop, fitting the walk to his drawings). They are in git history.

## Where things are written down

- [docs/character-checks.md](docs/character-checks.md): how to check a character, and what each check catches.
- [docs/posing-without-clips.md](docs/posing-without-clips.md): the guide to posing and acting with no clips: how the pose lab works, its checks, what was learned, and what it cannot do yet. Read this first; pose-lab.md is the full record.
- [docs/pose-lab.md](docs/pose-lab.md): the pose lab: posing by limits and stress with no recorded motion, its rules, and what is guessed in them.
- [docs/character-creation.md](docs/character-creation.md): the creation screen, the hero's saved look, the skin and iris masks the outfit painter makes, and the palette of every colour a person can have.
- [docs/vroid-hair.md](docs/vroid-hair.md): the hero's hair, ready-made from VRoid Studio: how it is fitted, coloured and moved.
- [docs/hero-model-analysis.md](docs/hero-model-analysis.md): what was wrong with the hero's model and how the body build deals with it.
- [docs/hero-spec.md](docs/hero-spec.md): how the hero moves, and the animation check's limits.
- [docs/blender-pipeline.md](docs/blender-pipeline.md): the hero's own asset pipeline.
- [docs/episodes-one-and-two.md](docs/episodes-one-and-two.md): the plan of 19 December 2026: he wakes in a cave with an e-reader, the cliff goes, a small waterfall, levels and a book store, boar combat with impact words, the Gemini prompts for rocks, the hoodie and the reader, and how to split the code for parallel agents.
- [docs/reader.md](docs/reader.md): the reader (R): library, store and search over the book catalogue, and experience, levels and points; how other parts give experience (`happenings`).
- [docs/story-and-world.md](docs/story-and-world.md): the agreed story, world, hero and creatures. Read this before proposing content.
- [docs/game-plan.md](docs/game-plan.md): **the whole game, proposed on 23 December 2026 and not yet agreed**: an isekai anime played one episode a day, four ideas that carry every system (four elements and a light, one card, one book a life, one day), six ways to live, seven regions, the five troubles every life can answer, the Spire and the last bell, the people, the order to build it in, and fourteen questions for the owner. What it was merged from is in `docs/game-plan/`: six designs, two critiques, the research on some forty games and on isekai (`research/`), and all 190 proposals ranked (`proposals-ranked.md`).
- [docs/size-gift.md](docs/size-gift.md): **the hero's one gift is size** (the owner's decision of 23 December 2026, newer than the game plan): three sizes, REACH, HOLD and COUNT trained by use, what overreach does, how a creature takes a size, the size lab and its check, the gift in play (Z smaller, X bigger, the ring, the dots, the stagger) and its check, and what is not built yet. Read it before making anything that can be grown or shrunk. Also what a sized thing does: its weight in his arms, its solid part in his way, a creature's pace, blow and how far it is sent (`sized` in slime.ts, boar.ts and rabbit.ts; `strideBy` in herd.ts). And building small: the parts of a plan fly together into a toy, which is carried and grown into the thing itself (`smallBuild.ts`, key C, `?parts=stool`). And the loose ends of round 2: the gift's own words and sounds, `drawnWords` and `controlsHeld` in features.ts for any feature, a quiet blow, training that one thing cannot be pressed for, `resize(k)` on a creature. And parts of the land (`landGift.ts`): a boulder a wall or stepped over, a tree cut in one stroke or for sixteen logs (`woodOf`), a fruit bush that bears all at once; `forest.sized` sizes one copy in the woods' batches, and `World` gives features the fruit (`food`). The last step is there too: the house folded up, carried and set down elsewhere, and the list of what does and does not follow the house (`HOUSE_AT`).
- [docs/camera.md](docs/camera.md): what the camera does as he rolls, falls, strikes and turns, in pixels, and why.
- [docs/filming-changes.md](docs/filming-changes.md): how a change is filmed before and after for the owner's phone.
- [docs/face.md](docs/face.md): the hero's eyelids: how he blinks, and how to place them on a new body.
- [docs/animal-combat.md](docs/animal-combat.md): animals that fight back: each kind's temper, what a blow does to the hero (health, thrown down, fainting into the cave), and its check.
- [docs/impact-words.md](docs/impact-words.md): the impact words (WHAM, THUD, BLOCK!): drawn manga sound effects over a hit, how combat calls them, the test key (I), the fonts.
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
- [docs/baked-uses.md](docs/baked-uses.md): **the one rule for starting any animation with a thing**: put him where and how the move was made, then play it. How to add a use, and its check. Read it before putting a move with a thing into play.
- [docs/animation-library.md](docs/animation-library.md): the Mixamo clips on his body (axe, farming and adventure packs, singles), which are baked, which are in the game, and how to download more.
- [docs/building-moves.md](docs/building-moves.md): making furniture by hand: a recorded body with the hands exactly at the joint; the four joints and what each needs.
- [docs/making-hero-moves.md](docs/making-hero-moves.md): **the guide to making a move for the hero**: the steps from wishes to the game, the caps, what must be true of every move, and the lessons. Read it before making one.
- [docs/acts.md](docs/acts.md): **the small acts he does left alone**: the style they share, in rules with numbers, his limits, and how to make another.
- [docs/strike-aim.md](docs/strike-aim.md): his recorded axe strike bent so that the edge lands on a point, turned into the surface: how, its stress run, every miss and why, and what was tried.
- [docs/genshin-reference.md](docs/genshin-reference.md): Genshin Impact's walk, run and sprint measured from a viewer of its models, beside the hero's, and what the difference is. Nothing of theirs is in the game.
- [docs/gait-reference.md](docs/gait-reference.md): his walk and run measured beside real people's, and what that found.
- [docs/mixamo-keys.md](docs/mixamo-keys.md): Mixamo's motion read and judged in the pose lab, and the plan for uses that adapt to any height from Mixamo's keys.
- [docs/hero-moves.md](docs/hero-moves.md): the hero's walk, run, rest and actions made in the pose lab and baked into clips: how each is made, its numbers, the stage that films them, and what is left.
- [docs/interaction-stress.md](docs/interaction-stress.md): the stress stage: how to run it, what `BROKEN` and `odd` mean, and what its first run found about lifting and picking up.
- [docs/tooling-and-look-plan.md](docs/tooling-and-look-plan.md): the plan of 20 December 2026, as prompts in order, for CI and picture checks, compressed assets, post-processing and atmosphere, a world from rules and ready-made kits, pathfinding, recorded sound and a physics pilot.
- [docs/strength-plan.md](docs/strength-plan.md): the plan, as prompts in order, for the hero's strength to set how fast he works (and, a little, how he looks).
- [docs/interactions.md](docs/interactions.md): how the hero takes, holds and uses things: mass and strength, the posture it asks for, and uses written as key poses. Read it before adding a new thing to pick up or use.
- [docs/loading.md](docs/loading.md): the loading screen, `npm run load-time`, and what makes the start slow.
- [docs/playing-on-a-phone.md](docs/playing-on-a-phone.md): playing on a phone over Wi-Fi, the touch controls, light quality and the performance report.
- [docs/outcrop.md](docs/outcrop.md): the outcrop at the head of the stream, its falls over the cave's mouth, the shallow upper pool, and how they are made.
- [docs/gemini-art-brief.md](docs/gemini-art-brief.md): everything the opening still needs drawn (every rock's texture, the hoodie clean and dirty, the opening card), with the prompts, where each goes and how to check it in the game.
- [docs/rocks.md](docs/rocks.md): rocks made in code: the shapes, the paint, the skin to come from Gemini, and the rock lab.
- [docs/water.md](docs/water.md): the pool, the stream and the rain: how they are made, how deep the hero wades, and what swimming will need.
- [docs/house-building.md](docs/house-building.md): building for the house: books as the only screen, step-by-step making, free placing by the hero, the first book (Simple Furniture, built: stool and low table), and how to have the book's ink drawings made.
- [docs/home-hill-plan.md](docs/home-hill-plan.md): the cliff, the falls and the view of the valley and village (built), and the plan for the journey down.
- [docs/concept.md](docs/concept.md) and [docs/demo-plan.md](docs/demo-plan.md): what the game is and what comes first.

## Where the code is

`src/game/` is in folders by area (since 19 December 2026). Put a new file in the folder of what it is about.

| Folder | What is in it |
|---|---|
| `src/game/` | `game.ts` (the loop and the wiring), input, touch controls, quality, loading of assets, warm-up, error and frame reports |
| `src/game/hero/` | The hero: the creation screen and his look, animator, behaviour, baked moves, face, hair, equipment and gear, the body and skeleton, gait, IK, skin weights, interactions, chopping, the camera |
| `src/game/creatures/` | Slime, rabbit, boar, fish, bird, herds, four-legged walking, bones, far models, animals' hunger and thirst |
| `src/game/world/` | The level and the land, forest and ground, water, weather, rain, wetness, daylight and time of day, small life, fruit, the horizon |
| `src/game/home/` | The house, building, sticks, woodcutting, the book |
| `src/game/reader/` | The reader (a feature): the book catalogue, experience, levels and points, its screen |
| `src/game/sound/` | Sounds, made and played |
| `src/game/reader/` | The reader (the e-reader): its screen, the book catalogue, experience, levels and points |
| `src/game/gift/` | The hero's gift of size (a feature): its rules (`sizing.ts`), what a thing offers to be sized (`sizeable.ts`), its solid part in the level (`solid.ts`), the gift in play (`sizeGift.ts`), things built small and grown (`smallBuild.ts`), parts of the land (`landGift.ts`). What a creature does about its size is in its own file, by its `sized`; the house folded up and set down elsewhere (`houseGift.ts`) |
| `src/game/combat/` | Combat: the impact words (more to come with the boar fight) |
| `src/game/labs/` | Every lab and check: `?lab`, `?pose` (and its move book), `?stage`, `?creature`, `?rock`, `?book`, `?sounds`, `?look`, `?verify`, the stress stage, motion measure, hair and skin checks |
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
