// The pose lab's random test asked the quick way (rays through a tree of boxes, poseSkin.ts) and the way it was
// (every point the whole sum), on the same seeds: the verdicts must be the same, and how long each took.
//   npm run play -- "?pose&body=hero_base" run=scripts/runs/fuzz-time.js      (&seeds=1,2,3,4,5,6&steps=110)
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const q = new URLSearchParams(location.search);
const seeds = (q.get('seeds') ?? '1,2,3,4').split(',').map(Number);
const steps = Number(q.get('steps') ?? 110);
const run = (exact, seed) => {
  P.skinExact(exact);
  const t0 = performance.now();
  const r = P.fuzz(steps, seed);
  return { ms: Math.round(performance.now() - t0), found: r.found.map((f) => `${f.limb} in ${f.into} ${f.cm} (${f.dot})`), left: r.left.length };
};
const rows = [];
let same = true;
for (const seed of seeds) {
  const quick = run(false, seed);
  const whole = run(true, seed);
  const agree = JSON.stringify(quick.found) === JSON.stringify(whole.found) && quick.left === whole.left;
  same &&= agree;
  rows.push({ seed, quickMs: quick.ms, wholeMs: whole.ms, same: agree, found: quick.found, ...(agree ? {} : { wholeFound: whole.found }) });
}
// One measure alone, standing, each way.
const one = (exact) => {
  P.skinExact(exact);
  P.skin();
  const t = performance.now();
  for (let i = 0; i < 20; i++) P.skin();
  return +((performance.now() - t) / 20).toFixed(1);
};
const quickOne = one(false);
const counts = P.skinExact(false);
const wholeOne = one(true);
const wholeCounts = P.skinExact(false);
return { verdicts: same ? 'THE SAME on every seed' : 'DIFFERENT', rows, oneMeasureMs: { quick: quickOne, whole: wholeOne }, standing: { quick: counts, whole: wholeCounts } };
