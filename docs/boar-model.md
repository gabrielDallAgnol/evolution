# The boar

`public/assets/creatures/boar.glb`, built 14 December 2026 from the drawings in `public/assets/reference/boar/`. One lives well along the track, about 33 m from the house, moved by `src/game/creatures/boar.ts`.

| | |
|---|---|
| Size | 0.92 m to the top of the mane, 1.33 m long |
| Triangles | About 17,500: body 12,500, eyes 2,400, mane and tail brush about 2,700. One 1024 texture |
| `boar_eyes` | Balls in the sockets with lids over them. Shape keys `blink wide happy angry look_side look_up` |
| `boar_mane` | Locks of hair, with shape keys `bristle flat sway`. Its ink outline is given the same ones in `boar.ts` |
| Bones | 20: hips, chest, neck, head, tail and its tip; and for each side an ear and two legs of three lengths |

## Building it again

```bash
for v in front back left right; do cp public/assets/reference/boar/$v.png evolution-3d/raw/boar_$v.png; done
```

```bash
tools/image_to_3d.sh boar 1234 384 "front back left right"
```

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_boar.py
```

`tools/blender/_animal.py` does the work for every four-legged animal; `build_boar.py` and `build_rabbit.py` only say what each one is. The next animal is a copy of one of those.

## How it moves

`src/game/creatures/walker.ts` walks any animal with three lengths to each leg. A hoof that is down stays at its spot in the world. It comes down as far ahead of its resting place as the ground will have carried it behind by its next turn to lift, worked out from how that corner of the body is moving. So walking, trotting, curving and turning on the spot are one thing, and a gait is only an order and a share of time on the ground. The wolf can use it as it is.

It is heavy: it gathers speed at 2.6 to 8.5 m/s² and brakes at 9, and turns at 1.1 radians a second at full charge against 1.7 standing.

| Act | What it does |
|---|---|
| `idle`, `root`, `look` | Breathes; turns the ground over with its snout; lifts its head and looks about |
| `walk`, `trot` | 1 and 2.4 m/s |
| `snort` | A toss of the head and a hoof scraped along the ground: the warning |
| `charge` | Head down, a gallop at 5 m/s, faster than the hero runs |
| `gore` | The tusks, down and up to one side. **Not used in play** |
| `hurt`, `sleep`, `wake` | Flinches; lies down; gets up and shakes. **No boar sleeps in play yet**, and lying down its hind legs stretch out behind, which wants another look |

In the woods it looks up at the hero from 12 m and warns from 7.5 m. One who stays 2.4 seconds, or comes within 4.2 m, is charged. **There is no harm in the game yet, so the charge is a bluff**, as real boars make: it pulls up about 2 m short. Left alone, it goes back to digging.

## Its face

Built a second time on 14 December 2026, after the owner saw the first close up: the eyes looked like stickers, and the nose and tusks were deformed.

- **Eyes** (`tools/blender/_eyeball.py`): a ball sunk in the socket, so the brow covers the top of it, with two lids coloured from the skin round them. They turn before the head does, and are never quite still. Four ways of drawing them are in `EYES` in `build_boar.py`; `-- --eyes ember` builds another, and `CHOSEN` is the one in use: the owner chose `beast`. The sockets face 42° out to the side, so the balls are turned in 18° (`aim`) to look at whoever stands in front; at 28° and more it looks cross-eyed.
- **The drawings are bent to fit the head** (`warp`). The side drawing has the eye, the cheek and the ear 10 to 11 cm further back at the model's scale than the shape does, so it painted a second eye, a second tusk and a third nostril. **Set the bare shape and the painted one side by side, close up, for every new animal**, before anything else.
- **The tusks are painted by hand** (`dyes`), and taken out of the drawings.
- **More triangles go to the face** (`detail`). Thinned evenly, the nostrils and the tusks lost their shape.
- **Mane, tail and ears** follow its temper: the mane stands up when it snorts and charges, the tail too, as a real boar's does, and the ears go back.

The creature lab has a `face` view now, for exactly this.

## What was learned

- **A frame can take no time at all,** and dividing by it made the boar's place "not a number" for good, and then the drawing fail. Every creature's `update` now does nothing for such a frame, and `npm run check:creatures` puts them in.
- **A drawing can be wrong for part of a shape:** the snout drawn turned toward the viewer from the side, the beard under the chin, the mane seen behind the rump from the back. `trusts` in `build_boar.py` says where each is not to be believed.
- **The free 3D service allows about 3 shapes a day** without an account. `tools/image_to_3d.sh --key` saves a key for more.
