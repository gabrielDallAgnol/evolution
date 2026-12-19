# The hero: what the best version needs

The hero is on screen all the time, seen mostly from behind, using tools and wearing armour. This says what is wrong with the current model for that, what a new one must have, and how tools and armour attach. How other assets work is in [asset-system.md](asset-system.md).

## What the current hero cannot do

Measured on `public/assets/hero/hero_master.glb` on 12 December 2026:

| Finding | Effect |
|---|---|
| **Fingers are fused.** Each hand is one lump of about 230 vertices with the fingers sculpted together | No finger bones are possible. The hand cannot open, close round a handle or pinch |
| **The texture is the front view projected straight through.** The back shows the front of the tunic, and a face shows through the hair on the back of the head | The player looks at the hero's back most of the time |
| **The sides are smeared.** Projection stretches the image along the arms, the sides of the head and the top of the hands | Visible whenever the camera turns |
| **Clothes, hair and body are one mesh** (one material, 42 disconnected fragments) | Nothing can be taken off. Armour can only sit on top, and a helmet has hair poking through |
| **25 bones, no fingers or toes** | Fine for the body; nothing for the hands |

Rigging cannot fix any of these. They are in the model and its texture, so the best hero needs a new model made to the spec below. The skeleton, clips, tools and armour system all carry over.

## The new model

### Built in layers

Separate named meshes in one file, all skinned to the same skeleton, so the game can show or hide each:

| Mesh name | What | Why separate |
|---|---|---|
| `body_head` | Head, face, ears, neck | Always shown |
| `body_hair` | Hair | Hidden under a helmet or hood |
| `body_torso` | Chest, belly, back, hips, in plain underclothes | Hidden under body armour |
| `body_arms` | Upper arms and forearms | Hidden under sleeves or arm armour |
| `body_hands` | Both hands, with separate fingers | Hidden under gloves |
| `body_legs` | Thighs and shins | Hidden under leg armour |
| `body_feet` | Feet | Hidden under boots |
| `wear_tunic`, `wear_trousers`, `wear_boots`, `wear_belt` | The starting clothes | Replaced as better clothes are found |

The starting look is the body plus the four `wear_` pieces, and should match the current hero's ragged tunic, rope belt and boots.

### Hands

- **Fingers separate,** modelled relaxed and slightly open, not as a fist.
- **Three groups are enough** for this style: thumb, index, and the other three fingers together as one. Mixamo's auto-rigger offers reduced finger skeletons like this.
- If separate fingers cannot be had from image-to-3D, the fallback is two hand meshes swapped by the game: `body_hands_open` and `body_hands_grip`.

### Texture

- **Painted from every side.** Front, back and both sides each need their own view; a front projection is not acceptable.
- **The back gets the most care:** back of the hair, back of the tunic, backs of the legs and heels.
- **One 2048 px texture** for the body, and one 1024 px texture per `wear_` piece.

### Pose and proportions

- **T-pose or A-pose,** arms clear of the body, legs slightly apart, hands open.
- **1.65 m tall,** facing the same way as the current hero.
- **Keep the current proportions** unless you want to change them. Longer arms would make reaching and gripping look better; that is a style decision.

### Skeleton

- Mixamo bone names (`mixamorig:*`), so every Mixamo clip still applies.
- The current 25 bones plus the finger bones for whichever finger set is chosen.
- Rigged with `tools/blender/rig_for_mixamo.py` (which will be extended for fingers and layers) or with Mixamo's auto-rigger.

## Tools

One rule makes any tool fit the hand with no per-tool tuning.

- **Model it with the grip at the origin and the working end along +Y.** The pommel or butt end points to −Y. An axe blade or a sword's edge faces +X.
- **Two-handed tools** carry an empty named `grip_l` where the second hand goes.
- **Size in metres** against the 1.65 m hero. A hand axe is about 0.6 m.
- **Files:** `tools/<name>.glb`.

In the game:

- **In hand:** the tool sits in the hand's grip frame, the same one already solved for the sword.
- **What it does** (chop, strike, slash, dig) is a line in the tool's row in the tools table, and picks the hero's action.

### Where a carried tool hangs

Nobody says which tool goes where. The body has a few places things can hang, and each tool finds its own:

| Place | Where the grip sits | Longest tool that fits | Taken by |
|---|---|---|---|
| `hip_right` | At the belt just behind the right hip, tool hanging down | 0.5 m | Right hand |
| `lower_back` | Across the small of the back, grip toward the right | 0.72 m | Right hand |
| `back_right` | Slung across the back, grip standing up past the right shoulder | 1.3 m | Right hand |
| `back_left`, `hip_left` | The same on the left | 1.3 m, 0.5 m | Left hand |

- **Length is measured from the model,** along its working axis.
- **Longest first, each tool takes the free place that is best for it** among those long enough. Best is how much of the arm's length is left over with the hand on the grip, less a cost for the left-hand places, since tools are used in the right hand and have to be passed across.
- **A tool that comes with a shield hangs on the right,** because the left hand is busy with the shield.
- **Chopping has its own movement** (13 December 2026), not the sword slash. The axe is a small hatchet swung in one hand. `src/game/hero/chop.ts` builds the stroke in one plane through the shoulder: hips first, then chest, arm, and last the axe, which whips through as it lands. The axe stays rigid in the fist and the wrist keeps to its natural range; the blow is arranged round that, never the other way. The hips turn and tip, the chest leans into it, the eyes stay on the cut, the body overshoots and is thrown back when the blade stops, and each stroke differs a little from the last. Trees are cut round from the side, the forearm rolling to lay the axe over. A cut is a notch that follows the bark and lies the way the edge did; each side struck gets its own, and they all count toward felling it.
- **A load is held by the arms, not fixed to the chest** (13 December 2026): level and square ahead at chest height, sinking a little on each step, and lifted and set down by the legs and back.
- **No sword or shield for now** (decided 13 December 2026): nothing in the game needs them yet. The hero starts with empty hands and finds the axe at the workbench. `?armed` hands over all three, and the animation checks still use them.
- **The hero carries little** (decided 12 December 2026): the sword and shield, and one working tool, the axe. Everything carried hangs in plain sight, so the list is short. It is `STARTING_TOOLS` in `src/game/game.ts`; the pick and the hammer still exist and can be handed over with `equipment.carry`.
- **The result:** the sword (1.11 m) across the back over the right shoulder, the hand axe (0.44 m) hanging from the belt just behind the right hip. A longer or shorter tool, or a hero with different arms, lands somewhere else with no change to the code.
- **The axe is held at the very end of its handle.** A butt sticking out past the hand ran up into the forearm when the hand closed on the axe where it hangs.
- **The axe is a hand axe.** At 0.63 m it lay across the small of the back and stuck out past the body on both sides, where the swinging arms pass. Nothing that long has a place on this hero that the arms do not go through, so the placeholder is now 0.44 m. The small of the back only takes tools of 0.5 m or more (`minLength`), so a short one does not end up lying across it.
- **The shield rides flat on the back** when it is not on the arm, and is taken by its rim at the left shoulder blade.
- **Hanging things rest against the body as it moves.** Each hangs where it was placed on its bone, but where the bending body comes up through it, it is lifted off and tipped about the point it hangs from, as a strapped shield tips on a bent back. A tool at the hip hangs from the belt, and the thigh coming up under it swings it outward. (`Equipment.settle`)
- **The arms go round what hangs on the body.** A hand may touch only the thing it is reaching for.

A new place is one more row in `STOW_SLOTS` in `src/game/hero/equipment.ts`.

### Switching tools

`Q` in the current build. Put away what is in hand, then take the next.

- **The palm lands on the grip.** The point of the hand that holds a handle is brought to the tool's grip, wherever the tool hangs. Measured over 21 takes and put-aways, standing and running: within 7 cm every time, most within 4 cm.
- **Nothing changes hands unless the hand is there.** At the moment of taking or leaving a tool, the hand must be within 7 cm of its grip. If the body is mid-stride and the grip is just out of reach, the hand waits up to 0.3 s; if it still is not there, nothing is taken, the hand comes back and the change ends. The same rule holds for picking things up (10 cm) and for lifting with both hands (12 cm each).
- **The tool is slid home, not let go of near its place.** Over the approach the hand turns toward the way the tool must lie, as far as a wrist turns (60° of bend, 86° of forearm turn). What the wrist cannot do, the fingers do: the handle turns in the hand over the last of the way in, so the tool in the hand ends lying exactly on the tool as it hangs, and there is no jump when one replaces the other. Drawing runs the same in reverse.
- **It travels round the body.** The path is bent outward wherever a straight line would pass through the torso or the head, and kept away from the hand's own shoulder joint.
- **The elbow is steered as well,** to where the whole arm is clearest of the body and the wrist is asked for least, at a limited speed.
- **The shoulder goes after a grip that is hard to reach:** the collar bone carries the shoulder joint toward it.
- **The chest turns** toward a grip that is behind the hero.
- **The shield goes round the left side of the body, between the back and the arm.** It is not swung through the air on the end of the arm (a first version did that, and the wide disc went through the head and the far shoulder). It travels a set way round the upright line through the body, face outward, swinging 20 cm wide at the middle and dipping a little under the hair, and turns from facing back to facing front as it goes. Its two ends are exactly where it hangs and exactly where it sits on the forearm, so it neither jumps when it sets off nor when it arrives. The left hand goes with its leading rim. (`shieldArc` in `game.ts`)
- **After the wrist is brought back into its range, the palm is put back on the grip.** Turning the hand moves the point of it that holds; the wrist is carried the same way back. This took the hand from 4 to 7 cm off a grip to about 1 cm in most takes.
- **A tool hanging on the left is passed between the hands** (none does with what the hero carries now).
- **A longer reach takes longer:** about half a second to the small of the back, up to a second over the shoulder.
- **Only the upper body is involved,** so the hero keeps walking or running.
- **Where each tool hangs is chosen by how near it is to the hanging hand.** Longest first, each tool takes the free place nearest to where the hand is when the arm hangs at the side, among those it fits. So the hand axe hangs at the right hip, and a sword, too long for the hip, across the back. (Until 15 December 2026 the nearness was measured from the shoulder joint, which put everything that fitted behind the shoulder: the hand axe was lifted over the head to hang there, and the animation check found its blade 7.6 cm inside the head when it was put away running.)
- **To or from the hip, the hand goes out to the side and behind the thigh,** so what it carries does not cross the front of the leg as the leg comes up (`LOW_HANG` in `game.ts`). A tool at the hip hangs head down and is held head up: it is turned over the whole of the way, and the change takes 0.22 s longer.
- **The hand sets off from where the swinging arm has it,** not from where it was when the key was pressed: from a place held still, a hand swinging at a run is stopped and sent off again in a few frames.
- **A tool in the hand is given more room round the head** than an empty hand (`TOOL_HEAD_ROOM`): its head reaches past the hand.

Limits: the handle turning in the fingers is drawn as a plain rotation of the tool in a closed fist, since the fingers have no clips of their own. When a hand closes on the sword where it hangs, the pommel can lie 3 cm into the forearm, because the elbow is not always where a real one would be for that grip. If a take fails with the shield on its way, the shield goes back in one jump.

## Armour and clothes

There are two kinds, by whether the piece bends.

### Rigid pieces: helmet, chest plate, shoulder guards, bracers, shin guards, pack

- **Model each piece in place on the hero's T-pose,** in metres, with the origin at the hero's feet. No offsets or alignment data.
- **Name the bone it follows** in its catalog entry: `Head`, `Spine2`, `LeftArm`, `LeftForeArm`, `LeftLeg` and so on. A pair, such as two bracers, is two parts in one entry.
- **List what it hides:** a helmet hides `body_hair`; a chest plate hides `body_torso`.
- **Files:** `armour/<name>.glb`.

Built and working today with placeholder shapes for all six. (`T` in the current build puts on one more piece per press.) Hiding does nothing yet, because the current hero has no layers.

### Soft pieces: tunic, trousers, boots, gloves, hood, cloak

- **Model in place on the T-pose** like the rigid ones.
- **They must bend with the body,** so they are skinned to the hero's skeleton. A pipeline step will copy the body's skin weights onto the piece, so nobody paints weights by hand.
- **Files:** `armour/<name>.glb`.

Not built yet: the weight-copying step and the game side that binds a soft piece to the hero's skeleton. Both need the new layered hero to test against.

### Fit

Armour must sit on the body, close to its surface, with no gap and nothing poking through. The placeholder helmet shows what happens otherwise: it rests on top of the hair and looks wrong.

- **Model each piece against the layer it covers,** not against what is drawn on top. A helmet fits the skull with the hair hidden; a chest plate fits the torso with the tunic hidden or tucked under.
- **The piece hides what it covers** (its `hides` list), so there is nothing underneath to poke through.
- **A few millimetres of clearance,** enough that the surfaces do not flicker against each other.
- **Claude will add a fit check** to `npm run check:assets`: it measures the gap between a piece and the body layer it covers and reports pieces that float or cut in.

This cannot be done properly on the current hero. Its hair is part of the head mesh and cannot be hidden, so any helmet either floats above the hair or cuts through it. It needs the layered model.

### Slots

One item per slot: `head`, `chest`, `shoulders`, `forearms`, `hands`, `legs`, `shins`, `feet`, `back`. Catalog entries for armour carry the slot, the model, what it hides, and its numbers (protection, comfort and so on).

Friends and two-legged monsters share the skeleton, so they can wear and carry the same pieces, provided their proportions are close to the hero's.

## Animation

Built on the current hero, with its ten existing clips. All of it is computed in the game on top of the clips (`src/game/hero/heroAnimator.ts`, `src/game/hero/ik.ts`), so it carries over unchanged to a new model, to new clips, and to any two-legged character on the same skeleton.

| What | How it works | State |
|---|---|---|
| **Walk and run blend** | Idle, walk and run mix by ground speed. Walk and run stay in step and play faster or slower to match the speed, so feet do not slide. The hero walks; holding `Shift` runs; a stick says how fast by how far it is pushed | Working |
| **Standing up straighter than the clips** | The plain walk and run were recorded as a fighter's advance and charge: the body leans 16° forward at a walk and 40° at a run. A share of that lean is taken out, by gait and by what is in hand (`upright` in `heroBehaviour.ts`): walking leans 8° in any stance; running leans 17° with empty hands, 25° with a working tool, and keeps the 40° charge with the sword drawn. The back is turned up and the head turned down by most of the same; the change between stances takes most of a second | Working |
| **Body in two halves** | Every clip is split at the waist. A full-body action (attack, roll, hit) takes both halves; an upper-body one leaves the legs walking | Working for block: the shield stays up while walking |
| **Lean** | The body banks into turns and tips with acceleration | Working |
| **Feet on the ground** | Each foot is placed on the ground actually under it, and the hips lower to let the downhill foot reach | Working on stairs and ramps |
| **Head look** | Neck and head turn toward what the hero is using, otherwise where the camera looks, and give up past the shoulder. An animal moving within 7 m, in front or to the side, draws the eye and holds it a second or two after it stops (`animalInView` in `game.ts`) | Working |
| **Reach** | The right arm bends to bring the hand to a point in the world, blended in and out | Working |
| **Use something** | `E` near a tree: walk to the right spot, turn to face it, then act. With a tool in hand the act is a swing that lands on the trunk; with empty hands it is a reach to the trunk | Working on trees only |
| **Nothing inside the body** | After the clips and the reaches, each arm, the tool in the hand and the shield on the forearm are moved out of the body and off what hangs on it: the wrist turns a held tool away, the elbow swings round, the hand is drawn back, or the arm turns at the shoulder or elbow. If that leaves more in the way than the clips had, the arm is put back | Working; see the animation check |
| **A body measured from the mesh** | The body is known as one shape per bone: a tube with an oval cross-section read from the hero's own mesh at five stations along the bone. A different hero gets its own shapes with no typing (`src/game/hero/bodyCollider.ts`) | Working |
| **Joints have ranges** | An elbow or knee folds no tighter than 30° between its bones. A wrist bends at most 60° from the forearm's line and turns at most 86°, whatever put the hand where it is | Working |
| **Arms that hang and swing** | In any stance that is not a fighting one, the arms hang from the shoulders by their own weight (straight down, however the chest is tipped) and swing against the legs, read from where the feet are. Running bends the elbows. An arm carrying something swings less, by its weight | Working; replaces the guard arms of the fighting walk when relaxed |
| **The body follows a reach** | When a target is further than the arm is long, the collar bone carries the shoulder toward it, the chest turns, and the back bends, each only as far as still needed and within its range. With both hands reaching, the body is placed for both before either arm | Working |
| **Feet under the body** | Walking and running, a foot that would land wider than a stride's width is brought in toward the line the body travels along: 95% of the hip width walking, 80% running. The recorded walk and run put the feet 9 to 13 cm wider than the hips; they now land at most 1.7 cm wider | Working |
| **The sword is carried clear of the shield** | The walk and run were recorded with a smaller shield; with this one the blade crosses the shield's face for a third of every stride. Moving with a tool in one hand and a shield on the other arm, the tool is carried tipped 34° over to the right, the same all through the stride (`carry` in `heroAnimator.ts`), so the two do not meet. A remaining overlap is eased out at 3 cm a frame. Measured: none of the blade inside the shield standing, walking, running, blocking or swinging; 5.8 cm in the roll | Working, except the roll |
| **Corrections ease in and out** | What keeping clear adds to an arm changes by at most 5° a frame (faster on an arm that is already reaching), and lets go gradually. A first version moved the arm clear in a single frame and the sword flickered when running: its turning changed by up to 63° between two frames. It is now 4° at most; the recorded run alone is 2° | Working. The cost is a moment of overlap when something comes into the way suddenly, mostly in tool changes |
| **Weight** | A heavier tool swings slower: the same arc takes longer (the pick, at 2.4 kg, about a third longer than the 1.3 kg sword). A hanging thing swings off the body and settles back | Working |

### Stances, tools and actions

What the hero does is three tables in `src/game/hero/heroBehaviour.ts`, with no code per activity:

| Table | A row says | Rows today |
|---|---|---|
| **Stances** | Idle, walk and run clips; speeds; how fast the hero turns; whether it can move, roll, block; whether the shield is up | `relaxed`, `combat`, `carrying`, `hurt`, `down` |
| **Tools** | The stance it puts the hero in; what striking with it is called and which clips to try; a speed change | `empty`, `sword`, `axe`, `hammer` |
| **Actions** | How close to stand; how long it takes; when the contact happens | `strike`, `reach`, `inspect`, `lift`, `drop` |

**Clips are looked up from most to least specific,** and the first that exists is used:

1. `<stance>_<tool>_<clip>`, such as `relaxed_axe_strike`
2. `<tool>_<clip>`
3. `<stance>_<clip>`
4. `<clip>`
5. then each fallback named in the row, the same way

So every combination works on the ten clips that exist, and a new clip added to the hero's file is picked up by every combination it is the best match for, with no code change.

Working today:

| What | How |
|---|---|
| **Relaxed and combat stances** | Drawing the sword switches to combat (fighting stance, shield up, faster). Putting it away switches to relaxed, with a cross-fade |
| **A calm standing pose** | Made in code from the T-pose: arms hanging at the sides, a slow breath. It stands in for a relaxed idle until a recorded `idle_calm` exists |
| **Strike with any tool** | The axe uses the downward slash, the hammer the cross slash, each lined up on the target |
| **Reach at any height** | The hero squats and bends by how low the thing is, the body follows the reach, and the arm does the rest. Something on the ground is picked up from beside the foot, with the arm coming down outside the bent leg, not between the knees. Down on the heels, the other hand goes beside its own knee, on the outside (`restOnKnee` in `game.ts`), with a tool in it or not: left hanging, it lay 2.9 cm in the thigh, and a hand holding the axe was pushed about by the legs. Such a hand is `resting`: the body does not move for it, so it comes and goes without the other arm jumping. Measured: the wrist ends 0.5 cm from where it was sent for the mushroom on the ground, 1.4 cm for the apple on the stump, 7 cm for the jar overhead, which is at the limit of the hero's reach |
| **Either hand** | The free hand reaches: the right when empty, the left when the right holds a tool. The palm turns to face what it touches |
| **Items change hands** | At the contact moment the item attaches to the hand and moves with it, then goes away into the bag |
| **Lift, carry, put down** | Both hands cup the ends of a heavy thing from below and outside (measured about 1 cm from where they were sent), it comes up into the arms and rides in front of the chest with the hands kept under its ends. The hero switches to the carrying stance (a slower run, no rolling, tool put away) until it is set down just ahead or, at the house, put in its place |
| **Switching tools** | Two reaches that go round the body to where each tool actually hangs, with the chest and the shield hand joining in. See Switching tools above |
| **Inspect** | Line up, lean in, look at it |
| **A hand to what stops you** | Walking into a trunk or a wall and pushing on, the hand on that side (the left, if the right holds a tool) goes out flat against it at shoulder height, round toward its own side of a trunk or along the wall: straight ahead, the hero stands too close and the arm folded against the chest. It lets go when the push stops. Measured: the wrist 1 cm from the bark (`braceAgainst` in `game.ts`; `npm run play -- run=scripts/runs/brace.js`) |
| **Drink** | At the water's edge: down on the heels, one hand cupped into the water and up to the mouth three times, the other beside its knee. The eyes are on the water while the hand fills, and the head comes up to meet the hand (left bowed, the hand met the forehead). The hand only goes for the water once the hero is down, or the forearm crosses the thigh coming up |
| **Knocked down** | Falls flat, lies, gets up; nothing else can happen meanwhile. Done by tipping the whole body, since there is no clip for it |

Dev keys in the current build: `H` takes a hit, `N` knocks the hero down, `T` adds an armour piece.

### Clips to make, in order of how much each improves

Each name below is already looked for. Adding the clip to the hero's file is all it takes, except where noted.

| Order | Clips | Replaces |
|---|---|---|
| 1 | `idle_calm`, `walk_calm`, `run_calm` | The code-made stand, and the sword-and-shield walk and run used when relaxed |
| 2 | `chop`, `hammer` | The sword slashes used for working tools |
| 3 | `reach` | Nothing recorded today: reaching is posture and arm only |
| 4 | `inspect` | Likewise |
| 5 | `carry_idle`, `carry_walk`, `lift`, `put_down` | Carrying uses the calm stand and the fighting walk under arms held by the game; lifting and setting down are posture only |
| 6 | `hurt_idle`, `hurt_walk` | Likewise for hurt |
| 7 | `knockdown`, `down_idle`, `get_up` | The tipped-over body. Needs a small code change to play them |
| 8 | `hold_axe`, `hold_hammer` | How the arms carry a tool while walking. Listed in the table but not played yet |
| 9 | Walks to the side and backward | Lets the hero face an enemy while moving; needs new movement code too |

Limits that come from the current clips and model, not from the code:

- **No recorded calm stance.** The relaxed idle is a stiff code-made pose, and relaxed walking still uses the fighting walk.
- There is no chop, hammer, gather or carry clip yet: chopping and carrying are made in code (see above).
- **Hand shapes are few.** The hand opens to reach and closes to grip, but there is no recorded finger motion.

Still to build, in rough order: using things through the catalog's stand and grip points in place of the hand-written test objects; playing a tool's hold pose; putting a carried thing onto something (a pile, a table) and not only the ground.

A rule the code now keeps, worth knowing when adding clips: every frame starts again from the pose the clips produced, and only then are lean, feet, head and hands adjusted. Without that, an adjustment to a bone that a clip holds perfectly still builds up frame after frame. That was the cause of the head spinning in the relaxed stance on 12 December 2026.

## Animation check

Open the game with `?verify` (for example `http://localhost:5173/?verify`). It plays the hero through every stance, action and tool change and reports what is wrong in each. It takes about two minutes. `?verify=roll,change` measures only the scenarios whose names contain one of those words. The code is `src/game/labs/verify.ts`.

- **Meshes inside the body:** points on every tool in hand or hanging, the shield, and each forearm and hand and each shin and foot, against the skinned body mesh as posed that frame. A limb is tested against the rest of the body with its own skin left out. The report names the bone of the body each thing was deepest in. Deeper than 2 cm fails.
- **How "inside" is decided:** by how many times the body's surface wraps round the point, which holds up on a mesh with holes and loose pieces. Depth is the distance to the nearest body vertex.
- **Joints past their range:** each elbow and knee folded tighter than 27°, each wrist bent more than 72° from the forearm's line. More than 5° past fails.
- **Hands that missed:** every take, put-away, pick-up and lift, and how far the hand was from the thing. A miss fails.
- **A tool through the shield:** how much of the length of what is in the right hand lies inside the shield on the left arm. Over 2 cm fails.
- **Feet too wide:** in the walking and running scenarios, once under way, how much further apart the feet are side to side than the hip joints. Over 4 cm fails. (A fighting lunge or guard stands side-on by design and is not measured.)
- **A tool that jumps:** every frame, how much the turning of what is in the hand changes from the frame before, when standing, walking, running and carrying. More than 8° fails: that is a flicker.
- **Where and when:** a jump is reported with the moment it happened, which hand, and what the hero was in the middle of (`left hand jumps 7.7 cm at 0.17 s (climb turn 0.03 s)`), so it can be found with a frame tracer (see [character-checks.md](character-checks.md#watching-a-move-from-a-command)). At the bench the worst jump is each blow landing on the wood, which is a real stop, as in chopping.
- **Tools are tested along their whole length,** not only at their ends: a handle or a blade has vertices only at its ends, so points down its middle are added.
- **What it does not test:** tools against each other, armour, or anything against the world.

The check is independent of what keeps the hero clear: the game uses shapes fitted to the body (`bodyCollider.ts`), the check uses the real mesh.

### Result on 12 December 2026, night: 21 of 32 clean, on a stricter check

Two more measures were added after the hero was seen standing with the arms held out and flickering during weapon changes: a wrist jumping, and the held tool's turning jumping, both now measured through tool changes too. On the check as it stood in the late evening the figure was 28 of 32; the eleven that fail now fail mostly on the new measures or by a centimetre.

| | Morning | Night |
|---|---|---|
| Scenarios clean | 9 of 44 (one measure) | 21 of 32 (eight measures) |
| Arms when standing, from straight down | 24° by design | 21° (they had drifted to 34° and 42°) |
| Deepest outside tool changes | 5.9 cm (the roll) | 3.0 cm (a hand against the thigh in a swing) |
| Deepest in a tool change | 11.0 cm | 9.6 cm (the blade through the hair, drawing at a run) |
| Joints past their range | not measured | none |
| Hands that missed | not measured | none of 24; the worst 4 cm off |
| Feet wider than the hips, moving | about 11 cm | 1.7 cm at most |
| A wrist's movement changing between two frames, in a tool change | 20 to 50 cm when first measured | 4 to 8.5 cm |
| The tool's turning changing between two frames, in a tool change | 60° to 150° when first measured | 0° to 23° |
| The same, standing, walking and running | | 0° to 3°; wrists up to 6 cm at a fighting run |
| Blade inside the shield | not measured | none, except 7.5 cm in the roll |

What is left:

| What | How much | Where |
|---|---|---|
| **The blade and the body in a sword change** | 3.5 to 9.6 cm for a moment | The blade through the hair when drawn at a run; against the thigh when put away standing. Corrections ease in now, so a long blade is not moved clear at once |
| **The tool's turning is uneven in a sword change** | 20° to 23° between two frames (15° allowed) | Both sword draws and the put-away at a run. Not a flip any more, but not yet even |
| **A hand against the thigh in swings** | 2.7 to 3.0 cm | The combo and both swings: the free hand in the recorded clip |
| **The blade in the shield in the roll** | 7.5 cm of its length | The recorded tuck |
| **Wrists at a fighting run** | 6.1 cm between two frames (6 allowed) | The pumping arms, plus the correction that keeps the shield arm off the thigh |
| **Smaller** | 2 to 3 cm | The hung shield and a forearm in two changes; a forearm and the shin putting the log down |

### After merging main, 13 December 2026: 23 of 32 clean

Main brought a new hero file (painted from every side, new hands), five-finger hand poses, footsteps and sound, a richer standing idle, feet tilted to slopes, tool-carry poses, input buffering, a zoom, and its own way of keeping arms and gear out of the body. The two were joined like this:

| Kept from main | Kept from this branch | Dropped |
|---|---|---|
| The new model, hands and finger poses; sound and footsteps; the standing idle's breathing and weight shift; feet tilted to slopes; tool-carry poses (`holdStyle`); input buffering, zoom, camera and shadow changes; swing trails for every tool; the nicer tool models; where the shield is placed on the measured back | Keeping clear with shapes measured from the mesh; hanging things resting on the body; the weapon change (palm on the grip, the handle turning in the fingers, the shield going round the body, nothing changing hands unless the hand is there); joint ranges; arms that hang and swing; the body following a reach; feet under the body; the sword carried clear of the shield; the check's extra measures; sword, shield and hand axe as what is carried | Main's `clearArmsAndGear`, `updateStowedGear` and the palm directions and wider paths it used in tool changes: they answer the same question as keeping clear and resting, and two answers fought. Main carries all four tools; this keeps three |

Three things broke on joining and were mended: a carried log rides on the chest, so the chest must not go after it (the hands jumped 98 cm); main's tool-carry pose was carried into a swing, and with the new hands the axe went 12 cm through the head when chopping (corrections now come in fast during a swing); and the standing pose had lost its helpers.

| | Before the merge | After |
|---|---|---|
| Scenarios clean | 21 of 32 | 23 of 32 |
| Deepest outside tool changes | 3.0 cm | 3.4 cm (a shin against a forearm, putting the log down) |
| Deepest in a tool change | 9.6 cm | 9.0 cm (the blade against the thigh, putting the sword away standing) |
| Hands that missed | none | none of 24; the worst 6 cm off |
| A wrist's movement changing between two frames, in a sword change | 4 to 8.5 cm | 5 to 15 cm |
| The tool's turning changing between two frames, in a sword change | up to 23° | up to 20° |
| Blade inside the shield in the roll | 7.5 cm | 9.2 cm |

Sword changes were jerkier in the hands after the merge. They were then retuned for the new model (same day):

| Cause | Fix |
|---|---|
| The sword's grip sat straight behind the edge of the head, so the forearm went up to 9 cm through the head to reach it, and the hand stalled there and was shoved about | The grip stands out past the side of the head (`back_right` in `STOW_SLOTS`) |
| The hand went to where a hanging tool was that instant, and the thigh knocks a tool at the hip about at every stride | It goes to where the tool hangs at rest (`restingPlace` in `equipment.ts`) |
| The blade was turned to its place too early, with the hand still low, and its tip went into the far thigh | The turn runs from 15% to 80% of the way in |
| The left hand had 0.3 of the change to get to the shield's rim | It has 0.4 |
| A tool leaving the hand changed how the arm hangs in one frame | Its weight comes off the arm over a moment |

| | After the merge | After retuning |
|---|---|---|
| Scenarios clean | 23 of 32 | 23 of 32 |
| Deepest in a tool change | 9.0 cm | 6.8 cm (the blade against the far shoulder, drawing the sword standing) |
| A wrist's movement changing between two frames, in a tool change | 5 to 15 cm | 5 to 9 cm (6 allowed) |
| The tool's turning changing between two frames, in a tool change | up to 20° | 9° to 22° (15 allowed) |
| Hands that missed | none; worst 6 cm off | none; worst 5 cm off |
| Blade inside the shield in the roll | 9.2 cm | 8.0 cm |

Still failing: the roll (blade in the shield), four of the six tool changes (each on one or two of: a blade 2.5 to 6.8 cm into the body for a moment, a wrist at 6.5 to 9.3 cm, the tool's turning at 17° to 22°), wrists at a fighting run in a circle (6.1 cm), and 3 cm contacts lifting and putting down the log.

After walking was made the default and the lean reduced (13 December), the check stood at 22 of 32: running with empty hands now brushes the axe at the hip with the forearm (2.5 cm), and putting the sword away at a run is 8.5 cm against the far shoulder (6.7 before), since the body straightens as the stance changes with the sword still over the shoulder.

### 15 December 2026, night: 27 of 31 clean, with drinking measured

Without the sword and shield (the hero has neither for now). At the start of the night 9 of 29 failed; two drinking scenarios were added, last, so that the others start as they did.

| Was | Now | What changed |
|---|---|---|
| Putting the axe away running: blade 7.6 cm in the head | 2.2 cm of the hanging axe against the hand as it lets go | The axe hangs at the hip, not behind the shoulder (see Switching tools) |
| Taking the axe: forearm 5.3 cm in the chest, hand jumps 9 cm | clean | The same, and the hand sets off from the swinging arm |
| Putting the axe away standing: 4.6 cm in the back | clean | The same |
| Picking up from the ground: forearm 2.9 cm in the thigh | clean | The other hand goes beside its knee, as a resting reach |
| Lifting a log: forearm 2.2 cm over the toes | clean | Its ends taken a little beyond its middle line |
| Running with empty hands: hand jumps 11.7 cm | clean | (The axe no longer hangs behind the shoulder) |
| Climbing the ladder: hand jumps 7.7 cm | clean | Turning to the ladder with a load is eased, not set |
| Drinking (new): hand 5.7 to 7.6 cm in the face | clean empty-handed; 2.5 cm in the thigh with the axe in the other hand | The head comes up to the hand, which stops short of the face |

Still failing: the roll (2.4 cm, the recorded tuck), the bench (each blow landing on the wood, a real stop, 7.9 cm), drinking with the axe in the other hand (the forearm touching the thigh as the hero goes down, 2.5 cm), and putting the axe away at a run (2.2 cm).

### What made the weapon change flicker, and what was done

Measured frame by frame, each of these threw a hand or the tool from one place to another between two frames:

| Cause | Fix |
|---|---|
| The chest turned toward a grip "if it is behind", asked every frame; turning the chest moved the grip in front, so it turned back, and so on | Settled once, when the reach begins |
| The wrist was brought into its range by the shorter way round; near half a circle the shorter way changes from frame to frame, and the hand went from one end of its range to the other | The turn and the bend each keep going the way they went (`JointMemory` in `ik.ts`) |
| The hand's turn was blended in the world, between where the clips point it and where the grip wants it: half a circle apart, with no one shortest way | Blended at the wrist, between two turns that are both within a wrist's range |
| That blend was made afresh on each of four passes a frame, so it ran ahead, hung back, then whipped round | Made once a frame |
| How far the wrist gave way to let the hand reach was decided by stopping early on some frames | A smooth measure, the same number of passes every frame |
| A safeguard put the arm back if a correction did harm, on alternate frames | It holds instead |
| Corrections came in three and a half times faster on a reaching arm | The same limit for every arm, eased twice over so they start gently too |
| The shield went to where the arm was, while the arm went to where the shield was | Its place on the arm is taken from when the arm last held it at rest |
| A hand came back to where it set off from, then hurried on to where the new stance has it | It comes back to where the clips have it now |
| Hand paths turned a sharp corner where they met the body's margin | Rounded corners (`softFloor`) |
| The chest and back followed a reach all one way or all the other, flipping as the target crossed in front of the shoulder (a 20 cm jump picking up from the ground) | By how much it helps, through nothing |
| A thing put down went to the ground in one frame, taking the hands with it | It is let down the last of the way |

### Why the arms stood out

The body's shapes are ovals round clothes that are not oval, and they are widest just where the arms hang. With the arms at rest they reported the arm 4 to 6 cm inside the body, where the real mesh has it clear, and pushed the arms out to 34° and 42°. They are now calibrated: what they report in the resting pose is taken off, at each point of the arm (up to 4.5 cm, 3 cm for the hand). `?noclear` runs the game with keeping clear off, to compare.

## The hands

Replaced on 12 December 2026, without remaking the hero. The old fused hands are cut off at the wrist wraps and a modelled hand grafted in their place by `tools/blender/hands.py` (run through `assemble_master.py --hands`).

- **The hand** is the stylized hand from Blender Studio's Human Base Meshes bundle, which is released as CC0. It has five separate fingers and a natural thumb. A copy of just that mesh is kept in `tools/blender/assets/hand_stylized.json`; `extract_hand_base.py` shows how it was taken from the bundle.
- **Fitted to the hero:** scaled to the hero's size and made a quarter thicker to suit the chunky proportions.
- **The join** sits under the cloth wraps at the wrists. The old hand is sliced off with a flat cut, so the wrap ends in a straight edge, and the new hand is centred on the arm's measured cross-section there and widened to its size. (Centring on the wrist bone put it 2 cm off, because the bone does not run down the middle of the arm.)
- **Joints and skinning come from the mesh itself.** It is divided into one region per finger segment; a joint is where two regions meet, and each region follows its bone, eased across the joint. Nothing is placed or painted by hand.
- **Bones:** fifteen per hand, with Mixamo's names (`Thumb`, `Index`, `Middle`, `Ring`, `Pinky`, three each). The hero now has 53 bones.
- **Colour:** every part of the new hand samples one texel of painted skin taken from the old hand, so there is no new texture or material.
- **Clips:** unchanged. They carry no finger motion, so the game shapes the hands.

A first attempt the same day built the hands from simple tubes (thumb, index, and three fingers as one). It worked but looked crude and was replaced by this.

In the game (`src/game/hero/heroAnimator.ts`, `equipment.ts`):

| Hand shape | When |
|---|---|
| `relaxed` | Nothing to do |
| `grip` | A tool in the hand: fingers wrapped round the handle |
| `fist` | The shield arm |
| `open` | Reaching for something; flat under something carried |
| `pinch` | Closed on a small thing just picked up |

- **Tools sit in the palm.** The grip is worked out from the hand's own bones: the handle lies across the palm just behind the finger roots, on the diagonal from the heel of the hand to the base of the index finger, tipped a little toward the palm. The recorded swings assume that diagonal; held square, the blade went 7 to 11 cm into the body.
- **A different hand needs no retuning:** the grip and the finger axes are read from the bones in the T-pose.
- **The animation check** stood at 9 of 44 clean with these hands before they were re-centred (not run again since), against 11 with the old fused ones. Running in the fighting stance now fails by a small margin, since the hands are larger than the old fists; the sword swings improved from 4.4 to 3.3 cm.

Limits: the skin is one flat colour beside painted arms, with no nails or painted shading; painting the back and the palm in the hero's style and projecting them on would fix that. The middle, ring and little fingers close together, not one by one. The thumb closes toward the palm but does not truly oppose the fingers.

## Parked: known and accepted for now

Reviewed on 12 December 2026 and judged good enough to move on. Come back to these when the hero has real hands.

| Issue | What is seen | When to fix |
|---|---|---|
| **Tool change is not perfect** | Two of the six changes still put something about 3 cm into the body for a moment (see the animation check). Hands land up to 7 cm from a grip, which is the most allowed, so a take could fail now and then at a run | After the new hero, whose arms may be longer. A recorded draw and sheathe would replace the computed ones |
| **The roll brings sword and shield together** | 5.8 cm of the blade is inside the shield during the tuck | A roll recorded for this shield, or the shield let go flat against the arm in the roll |
| **Picking up from the ground folds the hero up** | The arms are shorter than the torso, so to touch the ground the hero squats right down and bends far forward | Longer arms on the new hero (see Open questions), or a recorded `reach` clip that kneels |
| **Helmet sits on the hair** | Armour cannot fit the head while the hair is part of it | With the layered hero (see Fit) |
| **Relaxed pose is stiff** | The standing pose is made in code; relaxed walking uses the fighting walk | When `idle_calm`, `walk_calm` and `run_calm` exist |
| **Knock-down tips like a plank** | The whole body rotates over | When `knockdown`, `down_idle` and `get_up` exist |

## Order of work

| Step | Claude | Antigravity |
|---|---|---|
| 1 | Done: tool and rigid-armour attachment, stowing, switching, with placeholders | The new hero model: layers, separate fingers, texture from every side |
| 2 | Extend the rig script for fingers and layers. Weight-copying step for soft pieces | First real tools (axe, hammer, sword) and two rigid pieces (helmet, chest plate) |
| 3 | Bind soft pieces in the game. Hide body layers under armour. Hand poses per tool | The starting clothes as soft pieces. Everyday clips |
| 4 | The interacting character from the earlier plan: line up, reach, look, carry | A second two-legged character, to prove shared clips and shared armour |

## Open questions

| Question | Proposal |
|---|---|
| How many finger groups | Three: thumb, index, the rest together |
| Keep the short-armed proportions | Lengthen the arms a little; it helps every interaction |
| Can image-to-3D produce a layered character | Probably not in one pass. Generate the body and each clothing piece separately from matching reference images, then fit them in Blender |
