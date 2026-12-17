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
// How much of the drawing is taken, measure by measure (17 December 2026, each the most the rules allowed, or near it):
// the drawings exaggerate, as drawings do. The walk's thigh at 0.3 takes his head's rise and fall from 1.4 to 4.3 cm (a
// person's 4 or 5; the drawing's 12 at his size). The run's thigh at any share put the landing ankle over its cap (86%
// at 0.15): 0, until the owner decides (docs/gait-reference.md). Knees are only folded further, never straightened.
const SHARE = {
  walk: { thigh: 0.3, knee: 0, arm: 0.8, elbow: 0.5, lean: 0.5 },
  run: { thigh: 0, knee: 0, arm: 0.6, elbow: 0.4, lean: 0 },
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
  // Which of the finder's sides is his left: the leg furthest ahead in the first drawing, as his left is in his first moment.
  const first = side[0];
  const leftIs = first.ankleL[0] > first.ankleR[0] ? 'L' : 'R';
  const rightIs = leftIs === 'L' ? 'R' : 'L';
  const mid = (f, a, b) => ({ x: (f[a][0] + f[b][0]) / 2, y: -(f[a][1] + f[b][1]) / 2 });
  const curve = (fn) => [0, 1, 2, 3, 4, 5].map((i) => (fn(side[i], leftIs) + fn(side[(i + 3) % 6], rightIs)) / 2);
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
  const settings = { bones: move.bones, frames: move.frames, duration: move.duration, speed: move.speed, cap: CAP[name], skip: move.skip ?? ['balance'], elbowsHome: 15, fit: target, grounded: name === 'walk', fitShare: Object.fromEntries(['thigh', 'knee', 'arm', 'elbow', 'lean'].map((k) => [k, Number(q.get(k) ?? q.get('share') ?? SHARE[name][k])])) };
  // (Not retimed to the foot's speed on the ground: tried, it made 194 steps a minute and the feet slid more, 11.8 cm a
  // step. The fitted walk's feet slide 6.7 cm a step in check=moves, 4.0 before the fit: holding the planted foot is
  // for foot locking, docs/gait-reference.md.)
  const b = P.bakeFrom(name, settings);
  const own = b.fitted.stanceSpeed;
  saves[`public/assets/hero/moves/${name}.json`] = JSON.stringify({ ...b, fitted: undefined });
  const c = b.check;
  const r = (a) => a.map((v) => Math.round(v)).join(' ');
  const heads = b.fitted.heads;
  const legM = 0.55; // (his hip to ankle, near enough, to put the drawing's head heights in his metres)
  report[name] = {
    rules: `most ${Math.round(c.mostStress * 100)}% (${c.mostAt}), broken ${c.brokeIn}/${c.frames} ${JSON.stringify(c.byRule)} ${c.first}`,
    sidesOfTheFinder: `his left is the finder's ${leftIs}`,
    ...Object.fromEntries(Object.keys(target).map((k) => [k, `drawing ${r(target[k])} | him before ${r(b.fitted.his[k])}`])),
    headRiseAndFall: `drawing ${((Math.max(...headShare) - Math.min(...headShare)) * legM * 100).toFixed(1)} cm (at his size), him before ${((Math.max(...b.fitted.his.head) - Math.min(...b.fitted.his.head)) * 100).toFixed(1)} cm, after ${((Math.max(...heads) - Math.min(...heads)) * 100).toFixed(1)} cm`,
  };
}
return report;
