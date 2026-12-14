# Working on The Spire

A third-person game in Three.js and TypeScript (Vite): a hero, an old house and the woods round
it. This page is for any agent picking the project up. It says what tools exist for checking
work, because the ones for characters are easy to miss and expensive to do without.

## Running it

```bash
npm run dev
```

The game is then at http://localhost:5173. `npm run build` type-checks and builds.

## Checking a character: use the lab

**Before saying a change to the hero's body, rig or animation is done, look at it in the lab and
read the body report.** A model that looks right in a Blender render, or from the game's normal
camera, can still show a ledge, a pinch or a band of colour close up and in motion. Joining the
clean hero's hands to its arms took many rounds for exactly that reason; the lab was built so it
does not happen again. The full guide is [docs/character-checks.md](docs/character-checks.md).

| Tool | Where | Use it for |
|---|---|---|
| **Character lab** | http://localhost:5173/?lab | The hero alone on a bare stage. Stop time, step frames, slow motion; make it walk, run, roll, strike, carry; four-sided close views of any joint, with its angles. |
| **Joint inspector** | http://localhost:5173/?look=wrists | The same close views beside the real game, for something seen only at a place or a moment in play. |
| **Body report** | end of `tools/blender/build_tier.py` | Numbers for a built body: one closed skin, triangle budget, skinning, wrist shape, ledges, joins. `--strict` fails the build on it. |
| **Animation check** | http://localhost:5173/?verify | Plays the hero through everything (about 3.5 minutes) and reports meshes inside the body, joints past their range, hands that miss, jumps. |
| **Asset check** | `npm run check:assets` | Triangle and texture budgets, clips, sockets, bones. |

Useful switches: `?lab=elbows` starts on another joint; `?lab&body=file` and `?verify&body=file`
use the body in the hero's own file, to compare; `?lab&gear=scavenger` shows a gear tier.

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

## Building a body

A body is built from four drawings (front, back, left, right) onto the hero's own skeleton, so
every clip works on it unchanged:

```bash
for v in front back left right; do cp public/assets/reference/hero_clean/$v.png evolution-3d/raw/hero_clean_$v.png; done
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
- The body the hero wears with no gear on is `BASE_BODY` in `src/game/equipment.ts`
  (`public/assets/armour/set_hero_clean.glb`). The skeleton, clips and sockets stay in
  `public/assets/hero/hero_master.glb`.

## Where things are written down

- [docs/character-checks.md](docs/character-checks.md): how to check a character, and what each check catches.
- [docs/hero-model-analysis.md](docs/hero-model-analysis.md): what was wrong with the hero's model and how the body build deals with it.
- [docs/hero-spec.md](docs/hero-spec.md): how the hero moves, and the animation check's limits.
- [docs/blender-pipeline.md](docs/blender-pipeline.md): the hero's own asset pipeline.
- [docs/concept.md](docs/concept.md) and [docs/demo-plan.md](docs/demo-plan.md): what the game is and what comes first.

## Working in this folder

- More than one session may be working in this checkout at once. Stage only the files, and the
  lines, that are yours; leave other uncommitted changes alone.
- `.claude/launch.json` is local to a machine and is not committed.
- `evolution-3d/` and `scratch/` are ignored by git: working files and previews go there.
