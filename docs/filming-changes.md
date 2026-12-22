# Filming a change, for someone on a phone

The owner often follows from a phone and wants to see what a change looks like. A number cannot show it, and an agent
cannot see motion, so **every change to how something moves is sent with a film**.

```bash
npm run film -- thrown stop before=main
```

Each scene comes out as `scratch/films/<scene>.mp4`: the real game with the same keys at the same moments, as it was
(top) and as it is (bottom), at full speed and then slowly. H.264 at 640x840, which any phone plays. Leave `before=`
out to film only the present.

- `before=` is a commit, laid out once under `scratch/film-trees/`, or a folder with the game in it.
- `slow=0.35`, `rate=30` (60 for something over in a few frames, twice as long to draw), `size=640x420`, `quality=low`.
- Scenes are in `scripts/runs/film.js`: how long, the camera, what is done first, and keys at their moments. Add one
  for a new move: a line. `side(...)` follows him from the side, low and near for feet; `play` is the game's own camera,
  for anything that is about the camera; `face` is close to his face.
- Time is stepped, so both films show the same moments however slow the machine. Chance is fixed, but a fight can still
  go another way once the two versions differ.
- With no graphics chip a drawn frame takes half a second to a second and a half: a scene takes some minutes. Run it in
  the background. Only what is within 30 m is drawn, without the picture's grade, to save half of that.

Look at the film as stills before sending it:

```bash
ffmpeg -i scratch/films/stop.mp4 -vf "fps=1.5,scale=300:-1,tile=6x3" -frames:v 1 scratch/films/stop.jpg
```

## What the first films found (22 December 2026)

The second film made, a throw and the rise from it, showed him standing up **with no legs**. Every check had passed it.
Struck down, he has standing for his walk and run, which cover no ground; standing perfectly still, how much faster than
the clip he goes was nothing over nothing. That is no number, and it went from the length of the stride into the feet's
holds and from there into both legs, for good. After any walk his speed is only nearly nothing, so the checks, which all
move him first, never met it. A measure cannot see it either: no number is not deeper than 2 cm, nor further than 6.

`?verify` now fails a scene in which any bone has no place, and `scripts/runs/whole-body.js` begins every act from
perfect stillness.
