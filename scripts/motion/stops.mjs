// How often a baked move comes to a standstill on its way, which is what reads as robotic: node scripts/motion/stops.mjs
// [file.json ...] (default: the log lift and set-down). The body's speed in each frame is how far all its bones turn
// (and the hips move); a stop is a dip of it under 45% of the move's usual speed, between its start and end.
import { readFileSync } from 'node:fs';
const files = process.argv.slice(2).length ? process.argv.slice(2) : ['public/assets/hero/moves/hero_base/pick_up_the_log.json', 'public/assets/hero/moves/hero_base/put_the_log_down.json'];
for (const file of files) {
  const m = JSON.parse(readFileSync(file, 'utf8'));
  const speed = [];
  for (let f = 1; f < m.frames.length; f++) {
    const [a, b] = [m.frames[f - 1], m.frames[f]];
    // Hips' place (3 numbers), then a quaternion (4) for each bone.
    let turn = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 4; // (a metre of the hips as much as 4 radians of turning)
    for (let i = 3; i + 3 < a.length; i += 4) {
      const dot = Math.abs(a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3]);
      turn += 2 * Math.acos(Math.min(1, dot));
    }
    speed.push(turn * m.fps);
  }
  const sorted = [...speed].sort((x, y) => x - y);
  const usual = sorted[Math.floor(sorted.length * 0.5)];
  // The moving part: from when it first gets going to when it last is.
  const first = speed.findIndex((s) => s > usual * 0.2);
  const last = speed.length - 1 - [...speed].reverse().findIndex((s) => s > usual * 0.2);
  const stops = [];
  for (let f = first + 1; f < last; f++) {
    if (speed[f] < usual * 0.45 && speed[f] <= speed[f - 1] && speed[f] <= speed[f + 1]) stops.push(+((f + 1) / m.fps).toFixed(2));
  }
  const line = speed.map((s) => ' .:-=+*#%@'[Math.min(9, Math.round((s / (usual * 2)) * 9))]).join('');
  console.log(`${m.name}: ${m.duration.toFixed(2)} s, ${stops.length} stop(s) on the way${stops.length ? ` at ${stops.join(', ')} s` : ''}\n  speed ${line}`);
}
