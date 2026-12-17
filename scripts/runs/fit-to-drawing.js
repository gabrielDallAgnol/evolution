// His walk and run fitted to the owner's drawings (docs/gait-reference.md, "fitted to the drawings"):
// npm run play -- "?pose" run=scripts/runs/fit-to-drawing.js        ("&moves=run", "&share=0.7" or one measure "&thigh=0.5", "&from=walk:/assets/hero/moves/sources/walk_before_fit.json")
// The points found on the drawings' side row (scripts/runs/drawing-points.js) give, at six even moments of a stride,
// each thigh and upper arm's swing, each knee and elbow's bend and the back's lean; he is bent toward them all through
// his stride, his feet kept on the ground (which is what makes his head rise and fall), and baked through the pose
// lab's rules. Prints the drawing beside him before, and his head's rise and fall beside the drawing's.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const q = new URLSearchParams(location.search);
const CAP = { walk: 0.7, run: 0.8 };
// How much of the drawing is taken, measure by measure: all of it, the owner's choice of 17 December 2026 ("ignore the
// stress limits for now and make it one to one with the references"). At the rules' limits it was walk thigh 0.3,
// arm 0.8, elbow 0.5, lean 0.5; run arm 0.6, elbow 0.4, nothing else (docs/gait-reference.md). Knees are only folded
// further, never straightened (straightened, the walk's swinging foot met the ground). Limbs inside the body are still
// not let through: the run's fists, pumping before him at the drawing's elbow, went 4.6 cm into his belly, and its arms
// are turned 38° out from his sides (under 1 cm left).
// Degrees each upper arm is turned out from his side on top of the fit (a run's fist pumping before him went 4.6 cm
// into his belly at the drawing's elbow): "&runArmOut=".
const ARM_OUT = { walk: 0, run: 38 };
// Kept with a foot on the ground: the walk always; the run, fitted one to one, floated with both feet up where the
// drawing plants one ("&runGrounded=0" to try it without).
const GROUNDED = { walk: true, run: true };
// (No elbowsHome here: the moves it starts from have it already, and run again on the fitted arms it flipped an
// elbow's roll as the arm straightened, turning an upper arm 70 to 90° in one frame, the hand jumping 25 cm.)
const ARM_OUT_RIGHT = { walk: 0, run: 0 };
const SHARE = {
  walk: { thigh: 1, knee: 1, arm: 1, elbow: 1, lean: 1 },
  run: { thigh: 1, knee: 1, arm: 1, elbow: 1, lean: 1 },
};
const from = Object.fromEntries((q.get('from') ?? 'walk:/assets/hero/moves/sources/walk_before_fit.json,run:/assets/hero/moves/sources/run_before_fit.json').split(',').map((p) => p.split(':')));
const deg = (r) => (r * 180) / Math.PI;
const report = {};
for (const name of (q.get('moves') ?? 'walk,run').split(',')) {
  const pts = await (await fetch(`/assets/reference/hero_clean/gait/${name}_points.json`, { cache: 'no-store' })).json();
  const side = [1, 2, 3, 4, 5, 6].map((i) => pts.figures[`side${i}`].points);
  // In the drawing he faces right: forward is +x, up is -y.
  const P2 = (f, n) => ({ x: f[n][0], y: -f[n][1] });
  const swing = (f, a, b) => { const [p, r] = [P2(f, a), P2(f, b)]; return deg(Math.atan2(r.x - p.x, -(r.y - p.y))); };
  const fold = (f, a, b, c) => { const [p, r, s] = [P2(f, a), P2(f, b), P2(f, c)]; const u = { x: r.x - p.x, y: r.y - p.y }, v = { x: s.x - r.x, y: s.y - r.y }; return deg(Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y) / Math.hypot(u.x, u.y) / Math.hypot(v.x, v.y))))); };
  // Which of the finder's legs and arms is his left, frame by frame. The finder names them, but from the side it often
  // names them the wrong way round (fitted by its names, both his thighs went forward at once, a sitting hop). So the
  // drawing says: his left leg leads frames 1 to 3, his right 4 to 6; which leg leads, below. An arm goes with the other side's leg.
  const lowest = (f, s) => Math.max(f[`ankle${s}`][1], f[`heel${s}`][1], f[`toe${s}`][1]);
  const sideOf = side.map((f, i) => {
    const ahead = f.ankleL[0] > f.ankleR[0] ? 'L' : 'R';
    const down = lowest(f, 'L') > lowest(f, 'R') ? 'L' : 'R';
    // (Frames 1-2 and 4-5: the leading leg is still the one further ahead, its foot coming down; in the passing frames 3
    // and 6 it is the one on the ground. Taken by the foot on the ground in frame 2 too, both feet down, it chose wrong.)
    const leading = i % 3 === 2 ? down : ahead; // the finder's name for the leg that leads now
    const leftLeg = i < 3 ? leading : leading === 'L' ? 'R' : 'L';
    return { L: leftLeg, R: leftLeg === 'L' ? 'R' : 'L' };
  });
  const leftIs = sideOf[0].L;
  const mid = (f, a, b) => ({ x: (f[a][0] + f[b][0]) / 2, y: -(f[a][1] + f[b][1]) / 2 });
  // His left side's curve: his left at each frame, and his right half a stride on, the two averaged.
  // (The legs by the finder's names as set above; the arms likewise, the finder naming an arm as it named its leg.)
  const curve = (fn) => [0, 1, 2, 3, 4, 5].map((i) => (fn(side[i], sideOf[i].L) + fn(side[(i + 3) % 6], sideOf[(i + 3) % 6].R)) / 2);
  const target = {
    thigh: curve((f, s) => swing(f, `hip${s}`, `knee${s}`)),
    knee: curve((f, s) => fold(f, `hip${s}`, `knee${s}`, `ankle${s}`)),
    arm: curve((f, s) => swing(f, `shoulder${s}`, `elbow${s}`)),
    elbow: curve((f, s) => fold(f, `shoulder${s}`, `elbow${s}`, `wrist${s}`)),
    lean: side.map((f) => { const [h, n] = [mid(f, 'hipL', 'hipR'), mid(f, 'shoulderL', 'shoulderR')]; return deg(Math.atan2(n.x - h.x, n.y - h.y)); }),
  };
  // The drawing's head over its lowest foot, in shares of its leg (hip to knee to ankle), to set beside his.
  const legOf = (f) => ['L', 'R'].map((s) => Math.hypot(f[`hip${s}`][0] - f[`knee${s}`][0], f[`hip${s}`][1] - f[`knee${s}`][1]) + Math.hypot(f[`knee${s}`][0] - f[`ankle${s}`][0], f[`knee${s}`][1] - f[`ankle${s}`][1])).reduce((a, b) => Math.max(a, b));
  const legPx = Math.max(...side.map(legOf));
  const headShare = side.map((f) => (Math.max(f.ankleL[1], f.ankleR[1], f.heelL[1], f.heelR[1], f.toeL[1], f.toeR[1]) - (f.earL[1] + f.earR[1]) / 2) / legPx);
  const move = await (await fetch(from[name], { cache: 'no-store' })).json();
  const settings = { bones: move.bones, frames: move.frames, duration: move.duration, speed: move.speed, cap: CAP[name], skip: move.skip ?? ['balance'], style: { armOut: Number(q.get(`${name}ArmOut`) ?? ARM_OUT[name]), armOutRight: Number(q.get(`${name}ArmOutRight`) ?? ARM_OUT_RIGHT[name]) }, fit: target, grounded: q.get(`${name}Grounded`) ? q.get(`${name}Grounded`) === '1' : GROUNDED[name], fitShare: Object.fromEntries(['thigh', 'knee', 'arm', 'elbow', 'lean'].map((k) => [k, Number(q.get(k) ?? q.get('share') ?? SHARE[name][k])])) };
  // (Not retimed to the foot's speed on the ground: tried, it made 194 steps a minute and the feet slid more, 11.8 cm a
  // step. The fitted walk's feet slide 6.7 cm a step in check=moves, 4.0 before the fit: holding the planted foot is
  // for foot locking, docs/gait-reference.md.)
  const b = P.bakeFrom(name, settings);
  const own = b.fitted.stanceSpeed;
  // How fast the stride goes over the ground: two steps of the length it has at contact, in one stride's time. Fitted,
  // the legs go much further than before, and played at the old speed the feet skated (19 cm a step walking, 47
  // running, in check=moves). The game plays a stride faster or slower to its own speed from this (setClipSpeed).
  const natural = b.fitted.step ? (2 * b.fitted.step) / b.duration : move.speed;
  saves[`public/assets/hero/moves/${name}.json`] = JSON.stringify({ ...b, speed: +natural.toFixed(3), fitted: undefined, phase0: b.phase0 });
  const c = b.check;
  const r = (a) => a.map((v) => Math.round(v)).join(' ');
  const heads = b.fitted.heads;
  const legM = 0.55; // (his hip to ankle, near enough, to put the drawing's head heights in his metres)
  report[name] = {
    speed: `a step ${b.fitted.step ? (b.fitted.step * 100).toFixed(0) : '?'} cm at contact: ${natural.toFixed(2)} m/s at its own pace (it was made for ${move.speed}; the game walks him at 1.25 and runs him at 4.2)`,
    rules: `most ${Math.round(c.mostStress * 100)}% (${c.mostAt}), broken ${c.brokeIn}/${c.frames} ${JSON.stringify(c.byRule)} ${c.first}`,
    sidesOfTheFinder: `his left is the finder's ${leftIs}`,
    ...Object.fromEntries(Object.keys(target).map((k) => [k, `drawing ${r(target[k])} | him after ${r(b.fitted.after[k])} | before ${r(b.fitted.his[k])}`])),
    headRiseAndFall: `drawing ${((Math.max(...headShare) - Math.min(...headShare)) * legM * 100).toFixed(1)} cm (at his size), him before ${((Math.max(...b.fitted.his.head) - Math.min(...b.fitted.his.head)) * 100).toFixed(1)} cm, after ${((Math.max(...heads) - Math.min(...heads)) * 100).toFixed(1)} cm`,
  };
}
return report;
