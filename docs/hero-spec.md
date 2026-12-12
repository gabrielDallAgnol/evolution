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
| `hip_right` | At the belt on the right hip, tool hanging down | 0.5 m | Right hand |
| `lower_back` | Across the small of the back, grip toward the right | 0.72 m | Right hand |
| `back_right` | Slung across the back, grip up behind the right shoulder | 1.3 m | Right hand |
| `back_left`, `hip_left` | The same on the left | 1.3 m, 0.5 m | Left hand |

- **Length is measured from the model,** along its working axis.
- **Longest first, each tool takes the free place that is best for it** among those long enough. Best is how much of the arm's length is left over with the hand on the grip, less a cost for the left-hand places, since tools are used in the right hand and have to be passed across.
- **A tool that comes with a shield hangs on the right,** because the left hand is busy with the shield.
- **The result with the four placeholder tools:** the sword (1.11 m) across the back over the right shoulder, the pick (0.73 m) over the left shoulder, the axe (0.63 m) at the small of the back, the hammer (0.43 m) at the right hip. A longer or shorter tool, or a hero with different arms, lands somewhere else with no change to the code.
- **The shield rides flat on the back** when it is not on the arm, and is taken by its rim at the left shoulder blade.

A new place is one more row in `STOW_SLOTS` in `src/game/equipment.ts`.

### Switching tools

`Q` in the current build. Put away what is in hand, then take the next.

- **The hand goes to the tool's actual grip,** wherever that tool hangs. Measured, the wrist lands on every grip to within a centimetre, standing or running.
- **It travels round the body.** The path is bent outward wherever a straight line would pass through the torso or the head, and kept away from the hand's own shoulder joint, so the hand arcs round the hip or up over the shoulder.
- **The elbow is steered as well.** With the hand where it has to be, the elbow can still swing round the line from shoulder to wrist; the game puts it where the whole arm is clearest of the body, and limits how fast it swings.
- **The body's shape follows the spine.** Everything above is worked out in the torso's own space, so it stays right when the hero leans forward, as the fighting run does. Places on the body are handed to the animator in that space and put on that frame's body, so nothing lags when the hero is moving.
- **The chest turns** toward a grip that is behind the hero.
- **The left hand works too.** With a tool that brings a shield, it fetches or stows the shield at the same moment.
- **A tool hanging on the left is passed between the hands.** The left hand takes it from where it hangs and brings it to the front of the chest, where the right takes it; putting it away runs the other way.
- **A longer reach takes longer:** about half a second to the hip, up to a second over the shoulder, a second for a hand-over.
- **Only the upper body is involved,** so the hero keeps walking or running.

How clear the arms stay, measured every frame through every change (elbow and mid-forearm; 1 is the body's surface, below 1 is inside it):

| | Closest, with elbow steering | Closest, without |
|---|---|---|
| Standing | 0.73 | 0.33 |
| Running | 1.00 | 0.33 |

Limits: standing, the forearm still dips about a quarter of the way into the body's outline in two of the five changes (drawing the sword, and the hand-over for the pick). The body's shape is an oval column and a ball for the head, so near the shoulders it is only approximate. The elbow moves up to 8 cm a frame on the over-the-shoulder reaches, against about 1 cm when just running; that is a fast arm, and whether it reads as a flick is for the eye to judge. Hand poses and the second hand on two-handed tools wait for a hero with real fingers.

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

Built on the current hero, with its ten existing clips. All of it is computed in the game on top of the clips (`src/game/heroAnimator.ts`, `src/game/ik.ts`), so it carries over unchanged to a new model, to new clips, and to any two-legged character on the same skeleton.

| What | How it works | State |
|---|---|---|
| **Walk and run blend** | Idle, walk and run mix by ground speed. Walk and run stay in step and play faster or slower to match the speed, so feet do not slide. `Shift` walks; a stick walks by how far it is pushed | Working |
| **Body in two halves** | Every clip is split at the waist. A full-body action (attack, roll, hit) takes both halves; an upper-body one leaves the legs walking | Working for block: the shield stays up while walking |
| **Lean** | The body banks into turns and tips with acceleration | Working |
| **Feet on the ground** | Each foot is placed on the ground actually under it, and the hips lower to let the downhill foot reach | Working on stairs and ramps |
| **Head look** | Neck and head turn toward what the hero is using, otherwise where the camera looks, and give up past the shoulder | Working |
| **Reach** | The right arm bends to bring the hand to a point in the world, blended in and out | Working |
| **Use something** | `E` near a tree: walk to the right spot, turn to face it, then act. With a tool in hand the act is a swing that lands on the trunk; with empty hands it is a reach to the trunk | Working on trees only |

### Stances, tools and actions

What the hero does is three tables in `src/game/heroBehaviour.ts`, with no code per activity:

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
| **A calm standing pose** | Made in code from the T-pose: arms at the sides, a slow breath. It stands in for a relaxed idle until a recorded `idle_calm` exists |
| **Strike with any tool** | The axe uses the downward slash, the hammer the cross slash, each lined up on the target |
| **Reach at any height** | The hero crouches and bends by how low the thing is, and the arm does the rest. Tested picking up from the ground, from a stump at waist height and from a shelf overhead; the hand ended 10 to 16 cm from each item's centre |
| **Either hand** | The free hand reaches: the right when empty, the left when the right holds a tool. The palm turns to face what it touches |
| **Items change hands** | At the contact moment the item attaches to the hand and moves with it, then goes away into the bag |
| **Lift, carry, put down** | Both hands go under a heavy thing, it comes up into the arms and rides in front of the chest with the hands kept under its ends. The hero switches to the carrying stance (slow, no running or rolling, tool put away) until it is set down just ahead |
| **Switching tools** | Two reaches that go round the body to where each tool actually hangs, with the chest and the shield hand joining in. See Switching tools above |
| **Inspect** | Line up, lean in, look at it |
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
- **Chopping is the sword slash.** There is no chop, hammer, gather or carry clip yet.
- **The hand stays a fist** when it reaches, since the fingers are fused.

Still to build, in rough order: using things through the catalog's stand and grip points in place of the hand-written test objects; playing a tool's hold pose; putting a carried thing onto something (a pile, a table) and not only the ground.

A rule the code now keeps, worth knowing when adding clips: every frame starts again from the pose the clips produced, and only then are lean, feet, head and hands adjusted. Without that, an adjustment to a bone that a clip holds perfectly still builds up frame after frame. That was the cause of the head spinning in the relaxed stance on 12 December 2026.

## Animation check

Open the game with `?verify` (for example `http://localhost:5173/?verify`). It plays the hero through 44 scenarios and reports, for each, the deepest point of anything inside the body. It takes about two and a half minutes. The code is `src/game/verify.ts`.

- **What is tested:** points on every tool in hand or hanging, the shield, and each forearm and hand and each shin and foot, against the skinned body mesh as posed that frame. A limb is tested against the rest of the body with its own skin left out, so a bent elbow or knee folding on itself does not count.
- **How "inside" is decided:** by how many times the body's surface wraps round the point, which holds up on a mesh with holes and loose pieces. Depth is the distance to the nearest body vertex.
- **What counts as a failure:** deeper than 2 cm.
- **What it does not test:** tools against each other, armour, or anything against the world.

### Result on 12 December 2026: 11 of 44 clean (the same before and after the new hands)

Clean: standing, walking and running in the fighting stance; taking a hit; standing with each tool or none; running with the sword; putting the hammer away.

| What goes into the body | Deepest | Where |
|---|---|---|
| **A tool in the hand during a change** | 11.0 cm | Putting the hammer away while running; also the axe (7.7) and the sword (8.4) |
| **An arm during a change while running** | 9.6 cm | The left forearm in the hand-over for the pick; the right forearm drawing the sword (6.3) |
| **The shield on the arm** | 8.3 cm | Drawing the sword while running; 5.9 in the roll |
| **The sword in the hand during swings** | 4.4 cm | All three slashes |
| **Tools hanging on the body** | 5.2 cm | The sword on the back while it is being drawn; the hammer on the thigh (up to 4.1) and the pick (3.9) in other moves |
| **The shield on the back** | 3.8 cm | Running: the back bends and the flat shield does not |
| **A forearm picking up from the ground** | 4.0 cm | The deep crouch |
| **Legs** | 0.5 cm | Clean everywhere |

What these come down to:

1. **The path is planned for the hand, not for what the hand holds.** A 60 cm tool swings through the torso while the hand goes round it. This is the largest and needs the tool's own length taken into account along the path.
2. **Rigid things on a bending body.** A flat shield and a straight handle cannot follow a spine that curls. Smaller gaps, or letting hanging things swing, would help.
3. **The fused fist and the borrowed grip.** The sword's blade passes through the body in the recorded slashes because of how it sits in the hand.

Three things the check found were fixed the same day: tools were hanging inside the clothes (they are now placed on the measured surface of the body), a tool at the hip cut into the thigh at every stride (it now rides on the thigh), and touching a tree put the hand in the chest (the hero now stands at a distance that suits the height of the reach).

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

In the game (`src/game/heroAnimator.ts`, `equipment.ts`):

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
| **Tool change is not perfect** | Standing, the forearm dips about a quarter of the way into the body in two of the five changes; the elbow moves fast on over-the-shoulder reaches | After the new hero, whose proportions may change the reach. A better body shape near the shoulders would help |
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
