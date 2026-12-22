// Whether his skin folds or crumples: the count of crushed triangles can be bought by creasing the skin, and this is what
// would show it. Every edge between two triangles is asked how much more sharply it bends than at rest; an edge past 60
// degrees more is a crease. Beside it, the triangles crushed. For weights beside those the poses were taken with:
//   node scripts/skin/crumple.mjs fitted [another ...]       (files of scratch/skin/, made by fit.mjs)
import fs from 'fs';
import { over, pose, readBody, readPoses } from './strain.mjs';
const body = readBody('scratch/skin/body.json');
const tried = [['before', body.skinIndex, body.skinWeight], ...process.argv.slice(2).map((f) => { const j = JSON.parse(fs.readFileSync(`scratch/skin/${f}.json`)); return [f, j.bones, j.weights]; })];
const c = body.index, nt = c.length / 3, key = (i) => [0, 1, 2].map((k) => Math.round(body.position[i * 3 + k] * 1e5)).join();
const ids = new Map(), weld = Array.from({ length: body.position.length / 3 }, (_, i) => { const k = key(i); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); });
const seen = new Map(), pairs = [];
for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const e = [weld[c[t * 3 + k]], weld[c[t * 3 + (k + 1) % 3]]].sort((a, b) => a - b).join(); if (seen.has(e)) pairs.push([seen.get(e), t]); else seen.set(e, t); }
const N = new Float64Array(nt * 3);
const bends = (p) => {
  for (let t = 0; t < nt; t++) {
    const [a, b, d] = [c[t * 3] * 3, c[t * 3 + 1] * 3, c[t * 3 + 2] * 3];
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = 1 / (Math.hypot(x, y, z) || 1);
    N[t * 3] = x * l; N[t * 3 + 1] = y * l; N[t * 3 + 2] = z * l;
  }
  return Float64Array.from(pairs, ([a, b]) => Math.acos(Math.min(1, Math.max(-1, N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2]))) * 57.3);
};
const rest = bends(body.position), posed = new Float32Array(body.position.length);
for (const which of ['trials', 'stage']) {
  const set = readPoses(which), names = new Map();
  set.poses.forEach(([n], k) => { if (!names.has(n)) names.set(n, []); names.get(n).push(k); });
  const worst = over(body, body.skinIndex, body.skinWeight, set);
  for (const [name, ks] of names) {
    const some = [worst.get(name).k, ...ks.filter((_, i) => i % 6 === 0)];
    console.log(name.padEnd(44) + tried.map(([label, si, sw]) => {
      let most = 0, sum = 0;
      for (const k of some) { const b = bends(pose(body, si, sw, set.matrices, k, posed)); let n = 0; for (let i = 0; i < b.length; i++) if (b[i] - rest[i] > 60) n++; most = Math.max(most, n); sum += n; }
      return `${label}: creases ${String(most).padStart(4)}, usual ${String(Math.round(sum / some.length)).padStart(4)}`;
    }).join('   '));
  }
}
