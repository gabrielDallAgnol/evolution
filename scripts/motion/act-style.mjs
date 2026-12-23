// Whether his small acts are made in the one style (docs/acts.md, "The rules"): node scripts/motion/act-style.mjs [act ...]
// Reads each act as it is baked and measures it against the guide's numbers. A line that is out of them is a question to
// look at, not a fault: say in acts.js why, or change it.
//   parts    the shares of in, open, hold, let go and settle, from the act's `beats`
//   hold     how far the acting arm, the trunk and the head go on while he holds (degrees), and the longest standstill (s)
//   sides    how unlike the two arms are, on the average of the hold (degrees)
//   order    when hips, chest, upper arm, hand have done half of their first going (s): the body first, the hand last
//   end      how much of his fastest is left in the last tenth
import { readFileSync } from 'node:fs';
import { ACTS } from './acts.js';
const GUIDE = { parts: [[0.08, 0.25], [0.08, 0.17], [0.28, 0.55], [0.08, 0.16], [0.15, 0.27]], arm: [5, 60], trunk: [3, 30], still: 0.5, sides: 10, end: 0.2 };
const PARTS = ['in', 'open', 'hold', 'let go', 'settle'];
const D = 180 / Math.PI;
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const apart = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * D;
/** The same turn on the other side of him. */
const mirrored = (q) => [q[0], -q[1], -q[2], q[3]];
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ACTS);
let out = 0;
for (const name of names) {
  const act = ACTS[name], m = JSON.parse(readFileSync(new URL(`../../public/assets/hero/moves/hero_base/${name.replace(/ /g, '_')}.json`, import.meta.url), 'utf8'));
  const at = Object.fromEntries(m.bones.map((b, i) => [b.replace(/^mixamorig:?/, ''), 3 + i * 4]));
  const own = (f, b) => m.frames[f].slice(at[b], at[b] + 4);
  // Turns from his hips' parent out, so that what a part does with those below it is counted.
  const chain = (f, list) => list.map((b) => own(f, b)).reduce(mul);
  const TRUNK = ['Hips', 'Spine', 'Spine1', 'Spine2'];
  const part = { hips: (f) => own(f, 'Hips'), trunk: (f) => chain(f, TRUNK), head: (f) => chain(f, [...TRUNK, 'Neck', 'Head']) };
  for (const s of ['Left', 'Right']) { part[`${s}arm`] = (f) => chain(f, [`${s}Shoulder`, `${s}Arm`]); part[`${s}fore`] = (f) => chain(f, [`${s}Shoulder`, `${s}Arm`, `${s}ForeArm`]); part[`${s}hand`] = (f) => chain(f, [`${s}Shoulder`, `${s}Arm`, `${s}ForeArm`, `${s}Hand`]); }
  const last = m.frames.length - 1, frame = (t) => Math.min(last, Math.round(t * m.fps));
  const said = [], check = (ok, text) => { if (!ok) out++; said.push(`${ok ? ' ' : '!'} ${text}`); };
  const ends = [0, ...act.beats, act.seconds];
  const shares = PARTS.map((_, i) => (ends[i + 1] - ends[i]) / act.seconds);
  shares.forEach((v, i) => { const [a, b] = GUIDE.parts[i]; if (v < a - 0.005 || v > b + 0.005) check(false, `${PARTS[i]} is ${Math.round(v * 100)}% of it (${a * 100} to ${b * 100}%)`); });
  said.unshift(`  parts ${shares.map((v, i) => `${PARTS[i]} ${Math.round(v * 100)}%`).join(', ')}`);
  const [h0, h1] = [frame(act.beats[1]), frame(act.beats[2])], arm = act.does === 'L' ? 'Left' : 'Right';
  /** The widest two moments of the hold are apart. */
  const range = (get) => { let w = 0; for (let i = h0; i <= h1; i += 3) for (let j = i + 3; j <= h1; j += 3) w = Math.max(w, apart(get(i), get(j))); return w; };
  const [a, t, h] = [range(part[`${arm}fore`]), range(part.trunk), range(part.head)];
  // The longest while in which nothing of him turns 3 degrees a second.
  let still = 0, run = 0;
  for (let f = h0 + 1; f <= h1; f++) { const most = Math.max(...['trunk', 'head', 'Leftfore', 'Rightfore'].map((p) => apart(part[p](f), part[p](f - 1)))) * m.fps; run = most < 3 ? run + 1 / m.fps : 0; still = Math.max(still, run); }
  // (An arm whose hand is laid on him goes with what it is laid on: its own drift is the trunk's and the head's.)
  const laid = !!(act.does === 'L' ? act.touchL : act.touchR);
  check((laid || a >= GUIDE.arm[0]) && Math.max(t, h) >= GUIDE.trunk[0] && still <= GUIDE.still, `hold: arm goes on ${a.toFixed(0)}°, trunk ${t.toFixed(0)}°, head ${h.toFixed(0)}°; longest standstill ${still.toFixed(2)} s`);
  let unlike = 0; for (let f = h0; f <= h1; f++) unlike += apart(part.Leftfore(f), mirrored(part.Rightfore(f))) / (h1 - h0 + 1);
  check(unlike >= GUIDE.sides, `sides: the arms are ${unlike.toFixed(0)}° unlike`);
  // Half of the way from standing to the farthest it is by the time the hold begins.
  const half = (get) => { let far = 0; for (let f = 0; f <= h0; f++) far = Math.max(far, apart(get(0), get(f))); for (let f = 0; f <= h0; f++) if (apart(get(0), get(f)) >= far / 2) return f / m.fps; };
  const order = [['head', part.head], ['trunk', part.trunk], ['arm', part[`${arm}arm`]], ['hand', part[`${arm}hand`]]].map(([n, g]) => [n, half(g)]);
  const body = Math.min(order[0][1], order[1][1]);
  check(act.swings || body <= order[2][1] + 0.001, `order: ${order.map(([n, v]) => `${n} ${v.toFixed(2)}`).join(', ')} s`);
  const speed = (f) => ['trunk', 'head', 'Lefthand', 'Righthand'].reduce((s, p) => s + apart(part[p](f), part[p](f - 1)), 0);
  let most = 0, late = 0; for (let f = 1; f <= last; f++) { const v = speed(f); most = Math.max(most, v); if (f > last * 0.9) late = Math.max(late, v); }
  check(late / most <= GUIDE.end, `end: ${Math.round((100 * late) / most)}% of his fastest in the last tenth`);
  console.log(`${name} (${m.duration.toFixed(1)} s)\n  ${said.join('\n  ')}`);
}
console.log(out ? `\n${out} to look at (!)` : '\nall in the style');
