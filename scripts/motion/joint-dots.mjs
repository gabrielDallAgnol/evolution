// Finds the white joint dots a model viewer draws over a character, in a row of pictures of one move.
//   node scripts/motion/joint-dots.mjs scratch/genshin/traveler/walk_dots_
// Reads every <prefix>NN.png (NN the frame), prints the dots of each frame (x,y in pixels, * for two dots run
// together, as the two hips are from the side) and writes <prefix>.json. Which dot is which joint is read by eye
// from the first picture and followed down the rows. docs/genshin-reference.md says how the pictures are taken.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const sharp = createRequire(path.resolve('package.json'))('sharp');
const prefix = process.argv[2];
if (!prefix) { console.error('usage: node scripts/motion/joint-dots.mjs <prefix of the pictures>'); process.exit(1); }
const dir = path.dirname(prefix), base = path.basename(prefix);
const files = fs.readdirSync(dir).filter((f) => f.startsWith(base) && /\d+\.png$/.test(f)).sort();
const frames = [];
for (const file of files) {
  const { data: d, info } = await sharp(path.join(dir, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height;
  const white = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) white[i] = d[i * 3] > 232 && d[i * 3 + 1] > 232 && d[i * 3 + 2] > 232 ? 1 : 0;
  const seen = new Uint8Array(w * h), stack = [], dots = [];
  for (let i = 0; i < w * h; i++) {
    if (!white[i] || seen[i]) continue;
    let n = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    stack.push(i); seen[i] = 1;
    while (stack.length) {
      const p = stack.pop(), px = p % w, py = (p / w) | 0;
      n++; sx += px; sy += py;
      if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
      for (const q of [p - 1, p + 1, p - w, p + w]) if (q >= 0 && q < w * h && white[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    // (A dot is about 9 pixels across; the top 60 rows hold the viewer's own buttons.)
    if (n >= 25 && n <= 220 && bw >= 6 && bh >= 6 && bw <= 22 && bh <= 16 && sy / n > 60) dots.push({ x: +(sx / n).toFixed(1), y: +(sy / n).toFixed(1), pixels: n });
  }
  const frame = +file.match(/(\d+)\.png$/)[1];
  frames.push({ frame, dots });
  console.log(String(frame).padStart(3), dots.length, dots.map((b) => `${Math.round(b.x)},${Math.round(b.y)}${b.pixels > 75 ? '*' : ''}`).join(' '));
}
fs.writeFileSync(prefix.replace(/_$/, '') + '.json', JSON.stringify(frames));
