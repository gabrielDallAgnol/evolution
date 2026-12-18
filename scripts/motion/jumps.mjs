// Where a baked move jumps: node scripts/motion/jumps.mjs [move.json ...] (default walk and run).
// For each frame, how far every bone turns to the next (and the hips move); a jump is a frame that turns much more, or
// much less, than the frames either side of it (the second difference over the move's usual turn). A loop is read
// round its end to its start, where a seam shows as a jump at the last frame.
import { readFileSync } from 'node:fs';
const files = process.argv.slice(2).length ? process.argv.slice(2) : ['public/assets/hero/moves/hero_base/walk.json', 'public/assets/hero/moves/hero_base/run.json'];
for (const file of files) {
  const m = JSON.parse(readFileSync(file, 'utf8'));
  const n = m.frames.length;
  const turnOf = (a, b, k) => 2 * Math.acos(Math.min(1, Math.abs(a[3 + k * 4] * b[3 + k * 4] + a[4 + k * 4] * b[4 + k * 4] + a[5 + k * 4] * b[5 + k * 4] + a[6 + k * 4] * b[6 + k * 4])));
  const next = (i) => (m.loop ? (i + 1) % n : Math.min(n - 1, i + 1));
  const rows = [];
  for (let k = 0; k < m.bones.length; k++) {
    const speed = Array.from({ length: m.loop ? n : n - 1 }, (_, i) => turnOf(m.frames[i], m.frames[next(i)], k) * (180 / Math.PI));
    const usual = speed.reduce((a, b) => a + b, 0) / speed.length;
    for (let i = 0; i < speed.length; i++) {
      const before = speed[(i - 1 + speed.length) % speed.length], after = speed[(i + 1) % speed.length];
      const jolt = speed[i] - (before + after) / 2;
      if (usual > 0.3 && Math.abs(jolt) > Math.max(1.5, usual * 0.8)) rows.push({ bone: m.bones[k].replace(/^mixamorig/, ''), frame: i, deg: +speed[i].toFixed(1), around: `${before.toFixed(1)}/${after.toFixed(1)}`, usual: +usual.toFixed(1) });
    }
  }
  const hips = Array.from({ length: m.loop ? n : n - 1 }, (_, i) => Math.hypot(...[0, 1, 2].map((c) => m.frames[next(i)][c] - m.frames[i][c])) * 100);
  console.log(`${m.name}: ${n} frames at ${m.fps} a second; ${rows.length} jumps; hips move most ${Math.max(...hips).toFixed(1)} cm in a frame (usually ${(hips.reduce((a, b) => a + b, 0) / hips.length).toFixed(1)})`);
  for (const r of rows.sort((a, b) => Math.abs(b.deg - b.usual) - Math.abs(a.deg - a.usual)).slice(0, 12)) console.log(`  ${r.bone.padEnd(16)} frame ${String(r.frame).padStart(2)}: ${r.deg}° (frames either side ${r.around}, usually ${r.usual})`);
}
