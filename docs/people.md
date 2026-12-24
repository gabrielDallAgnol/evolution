# Other people: a pilot

Built 24 December 2026. The plan ([game-plan.md](game-plan.md), "The people") says everyone shares the hero's one
body and face, and is told apart by clothes, hair and colours. It also says this needs a pilot before anything is
built on it: "a second person measured on a phone (one, five and twenty)". This page is that pilot. It says what a
person is made of, what one, five and twenty cost, who the peddler is, and what is missing before a village.

No phone was at hand. The numbers below are counted in a cloud container with no graphics chip. Draw calls,
triangles, the processor's time and texture memory are true anywhere. What a phone could bear from them is a
**guess, marked as a guess**.

## Where the code is

| File | What is in it |
|---|---|
| `src/game/people/person.ts` | `Person`: the hero's body in another outfit, hair and colours. Stands, breathes, blinks, watches a point, walks a path, steps back, does an act, shows a mark. `CROWD_LOOKS` (eight looks), `PEDDLER`. |
| `src/game/people/visitor.ts` | The feature `visitor`: the peddler by the track. Scripts: `__GAME__.features.visitor`. `?nopeople` leaves him out. |
| `src/game/labs/personLab.ts` | The person lab, `?person`. Scripts: `__PERSON__`. |
| `scripts/runs/person-lab.js` | The lab's check: one person whole, the head, the walk, acts, marks, and a crowd. |
| `scripts/runs/people-cost.js` | What 0, 1, 5 and 20 people cost in the game. |
| `scripts/runs/visitor.js` | The peddler's check. |

## What a person is made of

- **The body** is the hero's: `public/assets/armour/set_hero_base.glb`, 53 bones. It is read once. Every person
  is a copy that shares its points and the points of its ink line. Each has bones of their own.
- **The outfit** is one of the painted atlases in `public/assets/outfits/`, with its mask. Skin and eyes are
  recoloured through the mask in the body's shader, as the hero's are. Colours come by name from
  `public/assets/palettes.json`. Each person has a material of their own. People in the same outfit share its
  two pictures.
- **The hair** is one of the VRoid styles in `public/assets/hero/hair/`, in a colour of the palette. People
  with the same style share its points and its picture.
- **The eyelids** are their own. Nobody blinks with the hero.
- **The moves** are the hero's baked moves (`public/assets/hero/moves/hero_base/`): `idle upright` for
  standing, `walk`, and three acts over the standing: `combat hit` at 55% for 0.7 s (a flinch), `look far` (he
  peers), `think`.
- **The look** at a point is laid over the pose: Spine1, Spine2, Neck and Head each turn about the upright by a
  share (14, 20, 24 and 42 hundredths). The head turns at most 80 degrees on the body, at most 260 degrees a
  second. Past 49 degrees the body turns to help, at 137 degrees a second.
- **The mark** over the head is a sprite drawn on a canvas, with no words: `startle` (!), `ask` (?), `heart`,
  `sweat`, `coin`, and `astonish` (two strokes with rays). It pops, stays and fades.

### What had to be freed from the hero

Three small changes outside `src/game/people/`:

- `heroLook.ts`: `wearOwnLook(material, look, lid)` lays a look on a body that is not the hero's. It does not
  change when the hero's look does. `recolourable` takes whose eyelids to use.
- `heroHairMesh.ts`: `hairMeshFor(..., own)` takes a style and three colours. The reading of the file moved
  into `readHair`, and for other people it is kept by style. The hero's own path is as it was.
- `features.ts`: `wonders`, told by the gift (one line in `sizeGift.ts`) and heard by the peddler.

`game.ts` was not touched. `World` gained nothing.

### Why not the hero's animator

`HeroAnimator` (hero/heroAnimator.ts) cannot be made a second time as it stands. Three things tie it to the hero:

1. It is made from the hero's own file, `hero_master.glb`, with the first hero's skeleton refitted
   (`refitSkeleton`). The body is put on that skeleton by `Equipment`, and `Equipment` needs the built-in hero
   (`HeroRig3D`) for the weapon and shield sockets.
2. It keeps speeds in the module, not in the animator: `setClipSpeed`, `GAIT_SPEED`, the stances. A second
   animator would share them.
3. `game.ts` feeds it every frame from the controller: the ground under each foot, what is in each hand, what
   to keep clear of.

So a person has a plain mixer on the body file's own bones, as the creation screen and the move stage have. That
is the least that frees it. What a person does **not** have, and the hero has: feet held to the ground (they slide,
see below), joins by inertia (moves are mixed evenly over a quarter of a second), hands that reach, breath and
follow-through of their own (`bodyLife.ts`), the hair's wind from the weather.

## The person lab

http://localhost:5173/?person (`?person=5` starts with five). None, one, five or twenty people at a button. Each
can walk 3 m and back, step back, watch the camera, flinch, peer and think, and show each mark. Time stops, steps
and slows. Views: `all`, `one`, `face`, `mark`, `side`, `top`. The readout says what the frame draws.

```bash
npm run play -- "?person&blind" run=scripts/runs/person-lab.js size=160x100
```

`&pics` with `size=900x600` takes pictures into `scratch/shots/`: `person_one`, `person_face`, `person_five`,
`person_twenty`, `person_marks_sheet`, `person_walk_sheet`, `person_act_flinch`, `person_act_peer`.

What it printed on 24 December 2026:

| What | Number |
|---|---|
| One person | 53 bones; 65,268 triangles of body, hair and their two ink lines |
| Standing 16 s | the chest rises 4.3 mm with the breath; 4 blinks; the head 1.42 m high |
| Watching a point 30 degrees round | head on it exactly, within 5 degrees after 0.27 s, 198 degrees a second at most |
| 70 degrees round | the body turns 23, the head 47; on it after 0.30 s |
| 150 degrees round | the body turns 103, the head 47; on it after 0.50 s |
| Walking 3 m and back | 5.2 s at 1.25 m/s; ends where he began |
| Foot that is down, over 4 s of walking | slides 0.37 m at his pace (1.25 m/s); 0.56 m at the pace the walk was made at (1.71 m/s) |
| A step back of 0.6 m | 0.65 s, not turned; the foot that is down slides 0.25 to 0.32 m (two runs) |
| Flinch | 0.68 s; the head moves 29 cm, the hips drop 7 cm; back to standing |
| Marks | 0.34 m across, 0.47 m over the head; `astonish` 0.61 m; each gone when its time is up |
| Anything that was no number | none |

**The sliding is real.** Nothing holds a person's foot to the ground. The measure takes the lower toe as down, so
some of what it reads is the foot rolling over the toe. But a slide of 9 to 14 cm a second at a walk would be seen
close up. The hero's own feet are held by `placeFeet` in his animator.

**The head.** The first way of laying the look on turned the head at 600 to 1700 degrees a second and left it 14
degrees short. The cause: the mixer writes a bone only when its value changed since the frame before. A bone it
left alone still had last frame's turn on it, and the turn was added again. Now the turn is taken off first.
The check reads the head against a twin, the same person at the same moment of the same standing who watches
nothing, because the standing itself looks about by several degrees.

## What people cost

```bash
npm run play -- "?fair&quality=low&cost" run=scripts/runs/people-cost.js size=160x100
```

```bash
npm run play -- "?fair&quality=high&cost" run=scripts/runs/people-cost.js size=160x100
```

In the game, by the track, the camera turned to them. Every pass of the frame is counted (the shadow pass too).
"A frame drawn here" is a renderer in software, with no graphics chip, at 320 by 240: it is only good for setting
one row beside another, and it wanders by a third from run to run.

**Light quality** (what a phone gets), the hero 7 m from them, each drawn in full:

| People | Draw calls | Triangles | Each person adds | Their own frame, processor | A frame drawn here |
|---|---|---|---|---|---|
| 0 | 322 | 1,517k | | 0.002 ms | 401 ms |
| 1 (the game as it is) | 328 | 1,615k | 6 draws, 98k | 0.056 ms | 458 ms |
| 5 | 352 | 2,081k | 6 draws, 113k | 0.188 ms | 611 ms |
| 20 | 442 | 3,782k | 6 draws, 113k | 0.610 ms | 862 ms |

Light quality, the hero 20 m from them, each drawn lightly (no ink line, no shadow cast):

| People | Draw calls | Triangles | Each person adds | Their own frame, processor | A frame drawn here |
|---|---|---|---|---|---|
| 0 | 371 | 1,887k | | 0.002 ms | 377 ms |
| 1 | 373 | 1,920k | 2 draws, 33k | 0.037 ms | 336 ms |
| 5 | 381 | 2,075k | 2 draws, 38k | 0.147 ms | 393 ms |
| 20 | 411 | 2,642k | 2 draws, 38k | 0.744 ms | 763 ms |

**Full quality**, 7 m: 365 draws and 2,408k triangles with nobody; 371 and 2,506k with one; 395 and 2,972k with
five; 485 and 4,672k with twenty. From 20 m: 407 and 2,778k; 409 and 2,810k; 417 and 2,966k; 447 and 3,533k. A
person adds the same as in light quality. Only the distance at which they go light differs.

**Textures on the graphics chip.** The peddler holds 4 pictures, 21.3 MB: his outfit and its mask, 5.3 MB each
(packed, KTX2), and his hair's picture, 10.7 MB (2048 by 1024, not packed). Twenty people in eight looks (five
outfits, eight hair styles) hold 18 pictures, 114.7 MB. Everything in the scene with those twenty in it is 178.3 MB,
so the scene without them is some 64 MB.

**The frame budget** (`npm run check:frame`): from its view of home, 8.6 m from his post, light quality draws 439
calls and 1,663k triangles without him and 441 and 1,695k with him, against a budget of 500 and 1,970k. Full
quality: 483 and 2,664k against 700 and 4,400k. Both kept. He is behind the camera in that view, so only his shadow
is counted. Looked at, he adds 98k: still kept. `check:frame` itself was not run (it takes 40 to 60 minutes here).

### What is shared, and what is not

| | Shared by everybody | A person's own |
|---|---|---|
| Body | points, the ink line's points and its material | 53 bones, one material |
| Outfit | atlas and mask, by outfit | |
| Hair | points and picture, by style | a material, a shadow material, the ink line's points and its material |
| Moves | the clips | a mixer |
| Marks | the six pictures | a sprite |

A person is far off when the hero is more than 16 m away (9.6 m in light quality: `FULL_WITHIN` in visitor.ts).
Then the ink line is not drawn and no shadow is cast: a third of the triangles, 2 draws for 6.
Further than 60 m, or at night, a person is neither moved nor drawn.

### What a phone could bear: a guess

**This is a guess.** It rests on one fact from a real phone (docs/playing-on-a-phone.md): an iPhone in light
quality drew 24 frames a second with a frame of about this size (1.5 to 1.9 million triangles), and the limit there
was triangles and pixels, not the processor.

- **One person** adds 6% to the triangles when near, 2% when far. A phone should not notice. The processor's
  share (0.06 ms) is nothing.
- **Five near** add a third (564k). A guess: 3 to 5 frames a second lost. Five far add 190k: bearable.
- **Twenty near** more than double the frame (plus 2,265k). A phone could not bear it. Twenty far add 755k, half
  a frame again: a guess, 6 to 8 frames a second lost, which is too many.
- **Memory** is the nearer wall. Each new look is some 21 MB of pictures. Eight looks are 115 MB over a scene of
  64 MB. A phone's browser tab is killed somewhere past a few hundred megabytes.
- The processor is not the limit: twenty people cost 0.6 ms a frame.

So: **the one body works, and one or two people cost nothing that matters. A village of twenty does not fit as it
is.** Body and hair are 32,636 triangles, drawn three times when near (themselves, their ink lines, their shadow). Before a
village, in the order of what they save:

1. **A light body for far people**: the same skeleton with some 3,000 triangles, drawn past 10 m. Twenty would
   then add 60k, not 755k. It needs Blender (not at hand tonight).
2. **Pack the hair's pictures** as the outfits are packed (10.7 MB down to some 2.7 MB each).
3. **Atlases of 1024 for everybody but the hero** (5.3 MB down to 1.3 MB for each of the two).
4. Then measure again, on a phone.

## The peddler

The one person in the game: the feature `visitor`. Red waistcoat, grey-black hair, a tanned skin, grey eyes
(`PEDDLER`). He stands by the track where the yard's clear ground ends, 2.3 m north of the ruts and 7.9 m from
where the hero starts (`POST`). There is no talk and no trade yet.

- **By day**, 6.30 to 19.30. He comes and goes only while the hero is more than 38 m off, so he is never seen to
  appear.
- **He watches the hero** within 9 m: head first, then the body.
- **He steps out of the way** when the hero comes within 1.25 m: 0.9 m to the side of the hero's path that he is
  already on, or straight back when the hero stands still. He tries other ways when a tree or the fence is behind
  him. He goes no further than 3.2 m from his post.
- **Left alone** for 5 s with the hero 4.5 m off, he walks back to his post and faces the yard.
- **He is not solid.** A hero who hems him in can walk through him.

### What he makes of the gift

The gift tells `wonders` (features.ts) each time a thing is grown, shrunk, snaps back or refuses. The peddler
hears it. Neither knows the other. He sees a thing change within 17 m and within 115 degrees of the way his body
faces; within 3.5 m he feels it whichever way he faces. He answers after 0.22 s.

| What he sees | What he does |
|---|---|
| The first thing changed | **Startled**: the mark !, a flinch, a step of 0.55 m away from it, and he stares at it for 3.5 s |
| The second | **He peers**: the mark ?, a hand to his brow (`look far`), and he stares for 6.5 s |
| Later ones | The mark ?, shorter |
| A thing that refuses the gift (the hero staggers) | **He winces**: a sweat drop |
| The house folded up or set down | **Astonished**: the mark with rays at 1.8 times the size, held 4.5 s, two quick steps back (1.3 m), and he stares for 7 s |
| Nothing strange for 90 s | He is calm, and the next thing startles him again |

### Its check

```bash
npm run play -- "?fair&blind" run=scripts/runs/visitor.js size=160x100
```

`&pics` with `size=900x600` takes `scratch/shots/visitor_gate.jpg` and `visitor_startled.jpg`. What it printed on
24 December 2026:

| What | Number |
|---|---|
| At his post | on the ground (0 mm off), head 1.42 m high, drawn, not watching a hero 14 m off |
| The hero 5 m in front | his face on him exactly, after 0.15 s (head 17 degrees) |
| 4 m to his side | after 0.30 s (body 60 degrees, head 47) |
| 4 m behind him | after 0.67 s (body 128, head 48) |
| 12 m off | not watched |
| Walked at from four sides at 1.6 m/s | he stepped 1.8 m each time (two steps); the hero came no nearer than 0.79 m; never through him |
| Left alone | back at his post after 6.4 s, 3 cm off it, facing the yard |
| The first pebble grown, 5.9 m from him | startled: ! after 0.23 s, a flinch, 0.55 m back, his face on the pebble |
| The second, 8.8 m | peered: ? and `look far` |
| The third, 9.8 m | wondered: ? |
| A rabbit, past the hero's reach, 3.4 m | the gift refused; he winced: a sweat drop |
| A pebble 30 m off, and one 8 m behind his back | unseen |
| One 2 m behind his back | felt |
| The house folded, 15.2 m from him | astonished: the mark at 1.8 after 0.23 s, held 4.5 s, 1.3 m back |
| Night | gone, and not there when the hero comes near; does not appear in front of him at morning; back when he has been away |
| The hero 64 m off | not drawn |
| Anything that was no number | none |

## What does not work yet

- **Nobody has seen him move.** An agent cannot. The pictures show him standing, startled and in a crowd. A film
  for the owner's phone (`npm run film`) has no scene of him yet.
- **His feet slide** when he walks or steps back, and when he turns where he stands he turns as a post does.
- **He is not solid**, and he does not get wet in the rain.
- **He does not look up or down**, only round.
- **The flinch is a share of a blow taken**, not a move of its own. A startle made in the pose lab would be better.
- **No phone has measured anything here.**
- **A person's hair's ink line is built again for each person** (its points are not shared). Making five people in four new
  hair styles took 1.5 s on this machine, and fifteen more 0.5 s.
- **The loading screen waits for him**: three more files at the start. `npm run load-time` was not run.
- He has no pack, no cart and no wares. Nothing says he is a peddler but his place by the track.

## What was learned

- The body file's own bones play the hero's baked moves as they are. Nothing had to be fitted.
- A copy by `SkeletonUtils.clone` shares the points and rebinds the ink line to the copy's bones, when the line is
  made on the body before it is copied.
- A mixer leaves a bone alone when its value did not change. Anything laid over a mixed pose must take its own
  last turn off first.
- A standing that looks about by itself makes any reading of the head's turn wrong by up to 15 degrees. Read it
  against a twin.
- The hero's body and hair are heavy for a crowd: 32,636 triangles, and the ink line and the shadow each draw them again.

## The stall: doll's-house furniture, and the one coin (24 December 2026)

The owner's idea, in his words: "the store that he can access is like this: a very small doll furniture, like dollhouse, and
then he can buy stuff from there and then use his power to make full size." It joins the shop to the gift
([size-gift.md](size-gift.md)): to everyone in that world the peddler sells toys, and only the hero can make one the thing
itself. A bought thing needs no building and no new move.

![The stall by the track](people/stall.jpg)

It is the feature `trade` (`src/game/people/trade.ts`), made after the visitor.

- **The stall.** A board on two crates with a cloth over it stands beside the peddler by day, and goes when he goes. Four toys
  stand on it: the four cheapest plans that can be built small (stool, coat stand, tool rack, log fence today). Each has
  its price over it: a drawn coin and a number, nothing else written. The grass is cleared round it (`forest.clearGround`),
  and the board stops him while it is there.
- **Buying.** Standing by a toy (a ring shows under it), **T** buys it, or the touch button ● that shows only at the stall.
  The toy is set on the ground before him by `layToy` (smallBuild.ts), so it is the same toy as one he built small:
  lifted with E, refused past his REACH with the stagger, and the thing itself for good once his REACH covers furniture.
  The place on the table is empty for 240 s of play. Too few coins: the peddler shows a sweat drop and the BZZT word.
- **Selling.** With no toy in reach, T sells the nearest loose thing lying within 1.9 m of the stall: a log 4, a half log 3,
  a rail or a branch 2, a stick 1. The first of a kind is worth double; each time after, 0.6 of the time before, never
  under one coin. A thing made big is another kind and worth three times as much, and the first one astonishes him. A
  small one is worth half. Doors, ladders and things he made are not bought.
- **The coin.** He wakes with 2. The count shows for four seconds when it changes. Kept under `spire.coins.v1` with what
  has been sold; what cannot be read is read as a start. Coin buys things and never strength.

Its check: `npm run play -- "?fair&trials&blind" run=scripts/runs/trade.js size=160x100` (`&pics` with `size=900x600` for
`scratch/shots/stall.jpg`). Numbers of 24 December: too poor with 2 coins (`too dear`); a log sold for 8, 2, 1; a big log
24; the stool toy 10 coins, 17 cm tall, refused untrained, a 43 cm stool for good at REACH 2; `faults` and `notANumber`
none.

**Not there yet**, in the order I would do them:

- Only plans that already exist are sold, which he could also build. The point of the stall is what he cannot make from
  logs: a bed, a stove, a lamp, a window, a door, a cart. Each needs a model made in code and a class for the gift.
- A big thing sold snaps back in the peddler's hands when its hold runs out, and he should be seen startled: the thing is
  simply gone today.
- Requests (one picture over his head of what he wants today), and turnips, pebbles and berries sold: only loose things of
  the level are bought.
- Prices and worths are guesses, never played. A big log pays for two toys.
- No sound of its own, and the peddler does not turn to the stall or hand anything over.
- A page reload was not tried, only the store read back.
