# Strength: a prompt plan

Written 17 December 2026. The owner wants the hero's strength to show in how he works: stronger, the moves that take
effort go faster; weaker, slower. The body may change a little with it, never dramatically. This page is a series of
prompts, one per session, to be given in order. Each is self-contained: paste it as it is.

## What exists (so no prompt starts from nothing)

- `HERO_STRENGTH = 30` in `src/game/hero/interaction.ts`: kilograms lifted with both hands without straining. `effort(mass)`
  is mass over that; `useSeconds(seconds, effort)` makes a use 60% longer at effort 1 and 2.2 times at effort 2; effort
  also sets how deep he crouches (`planPosture`) and his lean while carrying. Used in `src/game/game.ts` (lift, drop,
  place, carry).
- `swingRate(kilograms)` in `game.ts`: how fast the axe swings, from the tool's mass only.
- Baked moves (`src/game/hero/bakedMoves.ts`, played by `animator.perform`) always play at the speed they were baked.
  `animator.setPerformanceRate(rate)` can change that.
- The pose lab's joint strengths, `STRENGTH` in `src/game/labs/poseRig.ts` (newton metres per joint): they set stress, and so
  which poses a baked move may take.
- `src/game/creatures/needs.ts`: the hero's needs (`Needs`), the natural home for a strength that changes in play.

## Every prompt starts with this

> Read AGENTS.md and docs/strength-plan.md first. Work on a branch from `main`. Use the body at a person's proportions
> (`?body=hero_base`). Measure before and after with the project's own checks, and report the numbers. Stage only your
> own files. Write what you learn in docs/strength-plan.md under the prompt's heading.

---

## Prompt 1: one strength value, and a way to set it

> The hero gets one strength value: 1 is today's hero, 0.7 weak, 1.4 strong. Put it in one place
> (`src/game/hero/interaction.ts`, beside `HERO_STRENGTH`), with a URL switch `?strength=0.7` and a getter and setter on
> `__GAME__` for scripts. `effort(mass)` becomes mass over (HERO_STRENGTH × strength). Add a strength row to the
> character lab (`?lab`), with 0.7, 1 and 1.4. Nothing else changes yet.
>
> Done when: `npm run build` passes; at `?strength=1` every number is as before
> (`npm run play -- "?body=hero_base" "check=verify:lifting a log,carrying a log,putting the log down"` the same as
> without it); at 0.7 and 1.4 the uses written in code take longer and shorter (print `useSeconds` for the log at each).

## Prompt 2: the baked moves play faster or slower

> Baked moves always play at the speed they were baked. Each was baked at one effort (the log lift at 17 kg for
> strength 1). Play each baked use at a rate from the effort now against the effort it was baked at:
> rate = useSeconds(1, bakedEffort) / useSeconds(1, effortNow), held to 0.75 to 1.3 (past that the pose should change,
> not only the speed: prompt 5). Use `animator.setPerformanceRate`. Make sure the moment he takes hold (contact) and the
> places the hands go still line up at any rate. The walk, run and standing pose do not change.
>
> Done when: at strengths 0.7, 1 and 1.4, `check=verify:lifting a log,carrying a log,putting the log down` has nothing
> wrong; the baked-uses check takes every log
> (`node scripts/play.mjs "?trials&body=hero_base&strength=0.7" run=scripts/runs/use-check.js`, and at 1.4);
> `scripts/runs/log-contact.js` gives the palms on the log ends as close as at 1. Send the owner a film of the lift at
> 0.7 and 1.4 side by side (`scripts/motion/tryout.js`).

## Prompt 3: swings by effort

> `swingRate(kilograms)` in `src/game/game.ts` sets the axe's speed from its mass only. Make it from effort (mass over
> strength), so a stronger hero swings faster, with today's speed at strength 1. Keep the chop in time with its hits
> and sounds.
>
> Done when: at strength 1 the swing is as before to the millisecond; `check=verify` passes at 0.7 and 1.4 for the axe
> scenarios; the sound lab (`npm run play -- sounds=all`) still has the chop sounds on the hits.

## Prompt 4: what makes him stronger (the owner decides first)

> Ask the owner before writing any code: does strength grow from the work itself (chopping, carrying logs), from food
> and rest (`src/game/creatures/needs.ts`), or both, and does it fall when he is hungry or tired? Then make strength change in
> play by that rule, slowly (days of play, not minutes), saved with the house, and shown somewhere the player can see.
> Read docs/story-and-world.md before proposing anything: the game is quiet and slow, so no bars or numbers on screen
> unless the owner asks.
>
> Done when: a script plays a few in-game days of work and prints strength each day; the save keeps it; `?strength=`
> still overrides it for checks.

## Prompt 5 (later): a different pose for a stronger or weaker body

> Played faster or slower, a move holds up only between about 0.75 and 1.3 times. Past that, a strong man lifts a log
> with less squat and a straighter back, and a weak one sinks deeper and leans back further. The pose lab can make
> that: bake the log lift with its joint strengths (`STRENGTH` in `src/game/labs/poseRig.ts`) scaled by 0.7 and 1.4, under
> the same caps, into `public/assets/hero/moves/hero_base/` beside the one there (say `pick_up_the_log@0.7.json`), and
> have the game pick the nearest one for the hero's strength. Read docs/making-hero-moves.md first.
>
> Done when: each bake reads no frame broken and most stress under the cap; `node scripts/motion/stops.mjs` gives no more
> stops than the strength-1 lift; the three are filmed side by side for the owner.

## Prompt 6 (optional): a body that shows it, a little

> A subtle "stronger" shape on hero_base, as a shape key (morph target) on its own mesh, driven by strength: never a
> new skeleton, the joints do not move. Have the base sheet drawn a little more muscled at the same pose and joints
> (ask the owner before sending drawings to the image-to-3D service), build it, and fit hero_base's own mesh onto it in
> Blender, so the shape is the same skin moved. In the game, set the shape from strength and measure the body again
> for keeping the arms clear (`HeroAnimator.measureShapes`).
>
> Done when: the body report passes for the shaped mesh; at full shape, `check=verify` and the skin strain
> (`npm run play -- run=scripts/runs/skin-strain.js`) are no worse than at none; the owner has seen it in the lab.
