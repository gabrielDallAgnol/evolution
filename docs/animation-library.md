# The animation library: Mixamo clips on hero_base

Downloaded 19 December 2026 in the Browser pane from the owner's Mixamo account, whose character is
`HERO_BASE_RIGGED_FOR_MIXAMO2` (hero_base, uploaded 17 December): every clip comes on his own skeleton. FBX Binary, 30
fps, no keyframe reduction. The raw files stay in `evolution-3d/mixamo/hero_base/dl/` (ignored by git: Mixamo's terms
forbid passing them on); each set is converted with `tools/blender/body_clips.py --fingers --out` into one file the lab
reads (`scripts/runs/bake-mixamo.js`, `warp`, `pose-reader.js` take `file=<name>&clip=<clip>`).

| File (`evolution-3d/mixamo/hero_base/`) | Clips | For |
|---|---|---|
| `axe_pack.glb` (Pro Melee Axe Pack, 47) | attacks: downward, horizontal, backhand, 360 high and low, kicks, three combos, run-jump attack; block idle and block reaction; hits from left, right, gut; idle, idle looking, walk and run in four ways, turns, jump; crouch idle and to standing; taunts; drawing and putting away the axe over the shoulder and underarm; and the same unarmed | **The boar fight.** The game's attacks, block, roll, jump and hit are still the first hero's (`hero_master.glb`, a body removed 18 December) |
| `farming_pack.glb` (Farming Pack, 25) | dig and plant seeds, plant a plant, plant a tree, pull a plant (2), watering, cow milking, **pick fruit at three heights**, kneeling idle, carrying a box (idle, walk, turns), holding (idle, walk, turns), wheelbarrow (idle, walk, turns, dump) | **The farm** (the owner: there will be one), fruit at any height (the three heights blended, as the seats are: sitting.ts), carrying |
| `adventure_pack.glb` (Action Adventure Pack, 22) | crouched sneaking left and right, cover in and out, falling idle, falling to a roll, hard landing, jumping up, run to stop, running, walking, turns, idles | Leaving the cave (crouching through a low gap), falls |
| `singles.glb` (9) | `getup_back` (getting up from lying on his back, 8.3 s), `knocked_out_back` (knocked out, falling onto his back), `sit_crosslegged` (sitting cross-legged on the floor, loose), `kneel_down_pray` (standing down to kneeling, 6.7 s), `kneel_up_pray` (kneeling up to standing), `quick_roll` (a dodge roll into a run), `climb_onto_box` (climbing onto a box or short fence), `texting_standing` and `texting_walking` (holding a phone and reading, standing and walking) | Waking in the cave (`getup_back`), fainting in the fight, the floor sit (down by kneeling, the cross-legged pose, up by kneeling), dodging, the rock step, **the reader** (a phone held as he would hold it) |
| `chair_sit.glb`, `chair_stand.glb`, `lift_heavy.glb`, `lift_light.glb`, `push.glb` | from 17 December | the seats (docs/sitting.md), the warp's first tries (docs/mixamo-keys.md) |

Not on Mixamo (searched): sitting down onto the floor or getting up from it (hence kneeling, then crossing the legs);
meditation or yoga (the owner wants the floor sit nearer to that: upright, hands on the knees: the cross-legged clip
straightened in the lab); reading a book (the phone clips stand in).

## Downloading more

The pane's own download goes to a save dialog the owner sees; instead, after Download, Mixamo's `monitor` call answers
with a link to the file good for five minutes (`read_network_requests`, the last `/monitor`), which `curl` fetches. The
link's security token changes every few minutes, so each link has to be read whole. A **pack** is one link for all its
clips: look for a pack first (search `pack`). A page in the pane cannot send to this computer (a receiver on
127.0.0.1 was refused).

## Baked and in the game (20 December 2026, night)

`npm run play -- "?pose&body=hero_base&save=1" run=scripts/runs/bake-library.js` bakes the list in
`scripts/runs/library-moves.json` (name, file, clip, `from`/`to` seconds, `loop`, `inPlace`) into moves: judged frame by
frame as a person's motion, **kept out of the ground** (his body is not the actor's: where the actor kneels or lies his
skin went under the ground, planting 18 cm, lying 9; each frame the body is lifted by what is under, eased over a
quarter second), and **in place** where the game moves him itself (`inPlace`: the hips' travel along the ground taken
out). 33 moves; every one can be played on the phone stage (`?stage&play`, the `moves…` list).

**How good they look** is measured on his real skin, not by the rules, which misread floor work (a knee down is not a
fault): `npm run play -- "?stage" run=scripts/runs/move-quality.js`: skin under the ground, sudden changes of a
joint's speed from one frame to the next, a planted foot creeping. After the lift: nothing more than 0.7 cm under the
ground; strikes and hits change speed 4 to 10 cm a frame where the axe stops or a blow lands (what they are); the dodge
roll and the hard landing start mid-motion (blended into from what he was doing in the game).

In the game:

| Where | Moves |
|---|---|
| **Fighting** (bakedMoves.ts `GAME_MOVES`: attack1-3, roll, hit, block) | `combat strike 1-3` (cut from the axe pack's recorded combo 2, 1.2 to 1.36 s each, the blow 42% in: below), `combat roll` (Mixamo's quick roll, in place), `combat hit` (hit in the gut, the first second), `combat block` (block idle). With the axe the swing at anything but wood is now a recorded strike, at the axe's tempo (about a second, as the chop): game.ts `chopSwing`. The chop stroke stays for trees and logs. The animal fight check (`scripts/runs/animal-combat.js`) comes out as before (and is not steady: two runs of one build differed in two of its seven cases) |
| **Key 0** | `sit on his heels`, `stand up from his heels` (the floor sit: docs/sitting.md) |
| **Key B** | `knocked out onto his back`, `get up from his back` (the faint; the waking in the cave). They travel (the fall ends 1.3 m back): played where he stands, he goes back to his place after; the game does not move him with a move's travel yet |
| **Key G** | the stool sit |

**Combos, the in-between.** First the three strikes were three separate recordings: pressed during the one before, the
hands jumped 45 to 55 cm in a frame, from one strike's follow-through into the next one's wind-up (a cross-fade of 0.07 s,
then 0.18, did not mend it). Now all three are cut from one recorded combo (`standing_melee_combo_attack_ver_2`, blows at
1.0, 1.8 and 2.7 s): each cut is as long as makes 66% of it (when the game lets the next swing start, chop.ts `FREE`)
fall where the next cut begins, with its blow at 42% (`CONTACT`). Pressed in rhythm (every 40 to 44 frames), the largest
jump is 20 cm (inside a strike, where the axe stops); pressed late (50 frames), 36 cm, a cross-fade from further on. A
press at the right moment chains as the recording does. Measured with
`npm run play -- "?fair&gap=44" run=scripts/runs/strike-film.js` (three strikes, filmed from the side).

## The strikes toned down (20 December 2026)

The owner found the axe strikes too dramatic for a plain attack. Every attack in Mixamo's axe pack is a fighting-game
swing: 4 to 5 m of hand travel a blow, the axe up to 45 cm over his head, the chest turned 150 to 200° (measured on
his body with `scripts/runs/strike-size.js`). The three strikes are still cut from the one combo, so they still run
into each other, but baked with `tone: 0.5` (`bake-library.js`): every frame blended halfway toward the recording's
ready stance at 0 s. The timing and the follow-through stay the recording's; the wind-up, spin and travel halve.
Broken frames went from 27, 35, 18 to 11, 5, 3; the worst stress from 183% to 107%.

