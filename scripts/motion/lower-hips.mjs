// A baked move whose body hangs in the air part of the way through, let down onto the ground: his hips lowered by a
// curve, nothing else touched.
//   node scripts/motion/lower-hips.mjs "<move>" "<seconds>:<centimetres> <seconds>:<centimetres> ..."
//   node scripts/motion/lower-hips.mjs "<move>" off
// The curve is read off what `run=scripts/runs/hurt-ground.js` prints (how high the lowest of his skin is, by seconds
// of the move), and eased from point to point. It is written into the move's file with what it did (`lowered`), so
// run again, the old curve is taken off first: it never adds up, and `off` gives back the move as it was baked.
// For moves where he is on the ground with something other than his feet (a roll, a fall): a foot under the ground is
// `ground-lift.js` or `ground-legs.js` instead. The curves in use are in docs/hero-moves.md.
import fs from 'fs';
const [name, curve] = process.argv.slice(2);
if (!name || !curve) throw new Error('say which move, and the curve (or "off")');
const file = `public/assets/hero/moves/hero_base/${name.replace(/ /g, '_')}.json`;
const text = fs.readFileSync(file, 'utf8');
const move = JSON.parse(text);
/** The curve's metres at a time: eased between its points, and nothing before the first or after the last. */
const at = (points, t) => {
  for (let i = 1; i < points.length; i++) {
    const [[t0, a], [t1, b]] = [points[i - 1], points[i]];
    if (t < t0 || t > t1) continue;
    const u = (t - t0) / (t1 - t0);
    return (a + (b - a) * u * u * (3 - 2 * u)) / 100;
  }
  return 0;
};
const points = curve === 'off' ? [] : curve.trim().split(/[\s,]+/).map((p) => p.split(':').map(Number));
if (points.some(([t, cm], i) => !(t >= 0) || Number.isNaN(cm) || (i && t <= points[i - 1][0]))) throw new Error(`not a curve: ${curve}`);
const before = move.lowered ?? [];
const round = (v) => Math.round(v * 1e5) / 1e5;
move.frames.forEach((row, i) => (row[1] = round(row[1] + round(at(before, i / move.fps)) - round(at(points, i / move.fps)))));
delete move.lowered;
if (points.length) move.lowered = points;
fs.writeFileSync(file, JSON.stringify(move) + (text.endsWith('\n') ? '\n' : ''));
console.log(`${file}: ${points.length ? `lowered by up to ${Math.max(...points.map((p) => p[1]))} cm` : 'as it was baked'}`);
