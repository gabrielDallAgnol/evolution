#!/usr/bin/env node
/**
 * Two sets of pictures of the same views, set side by side: `node scripts/compare-shots.mjs before_ after_`
 * takes every scratch/shots/before_<view>.jpg that has an after_<view>.jpg, and for each says how far apart they are
 * (the mean difference of a pixel, of 255, and the share of pixels more than 24 apart), and writes
 * scratch/shots/compare_<view>.jpg: before, after, and the difference made eight times stronger.
 * For a change that should not be seen (compressed textures) or that should (a new look): nothing is kept.
 * Take the same views twice with no change first, to know how much two runs differ by themselves.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const [a, b] = process.argv.slice(2);
if (!a || !b) throw new Error('node scripts/compare-shots.mjs before_ after_');
const dir = path.resolve('scratch/shots');
const views = fs.readdirSync(dir).filter((f) => f.startsWith(a) && f.endsWith('.jpg') && fs.existsSync(path.join(dir, b + f.slice(a.length)))).map((f) => f.slice(a.length, -4));
for (const view of views) {
  const [pa, pb] = await Promise.all([a, b].map((p) => sharp(path.join(dir, `${p}${view}.jpg`)).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
  const { width, height } = pa.info;
  if (pb.info.width !== width || pb.info.height !== height) throw new Error(`${view}: the two pictures are not the same size`);
  const diff = Buffer.alloc(width * height * 3);
  let sum = 0;
  let far = 0;
  for (let i = 0; i < diff.length; i += 3) {
    const d = Math.max(Math.abs(pa.data[i] - pb.data[i]), Math.abs(pa.data[i + 1] - pb.data[i + 1]), Math.abs(pa.data[i + 2] - pb.data[i + 2]));
    sum += d;
    if (d > 24) far++;
    diff[i] = diff[i + 1] = diff[i + 2] = Math.min(255, d * 8);
  }
  const raw = { raw: { width, height, channels: 3 } };
  await sharp({ create: { width: width * 3, height, channels: 3, background: '#000' } })
    .composite([
      { input: pa.data, ...raw, left: 0, top: 0 },
      { input: pb.data, ...raw, left: width, top: 0 },
      { input: diff, ...raw, left: width * 2, top: 0 },
    ])
    .jpeg({ quality: 90 })
    .toFile(path.join(dir, `compare_${view}.jpg`));
  console.log(`${view.padEnd(14)} mean ${(sum / (width * height)).toFixed(2).padStart(5)} of 255, ${((100 * far) / (width * height)).toFixed(2).padStart(5)}% of pixels far apart   scratch/shots/compare_${view}.jpg`);
}
if (!views.length) console.log(`no pictures named ${a}<view>.jpg with a ${b}<view>.jpg in scratch/shots`);
