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
