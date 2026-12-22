// His skin's weights tried on every pose kept by scripts/runs/skin-poses.js, without the browser: the most triangles
// crushed at once in each scenario or move, and by which bone.
//   node scripts/skin/strain.mjs [stage|trials|both] [bones]
// (With the weights the poses were taken with; for others beside them, scripts/skin/fit.mjs and crumple.mjs.)
import fs from 'fs';
const un = (s, T) => { const b = Buffer.from(s, 'base64'); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
export function readBody(file = 'scratch/skin/body-raw.json') {
  const b = JSON.parse(fs.readFileSync(file, 'utf8'));
  return { ...b, position: un(b.position, Float32Array), normal: un(b.normal, Float32Array), uv: un(b.uv, Float32Array), index: un(b.index, Uint32Array), skinIndex: un(b.skinIndex, Float32Array), skinWeight: un(b.skinWeight, Float32Array) };
}
export function readPoses(which) {
  const p = JSON.parse(fs.readFileSync(`scratch/skin/poses-${which}.json`, 'utf8'));
  return { poses: p.poses, matrices: un(p.matrices, Float32Array) };
}
/** The skin in pose `k`. */
export function pose(body, si, sw, matrices, k, out) {
  const nb = body.bones.length, P = body.position, base = k * nb * 12;
  for (let i = 0, n = P.length / 3; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    let X = 0, Y = 0, Z = 0;
    for (let j = 0; j < 4; j++) {
      const w = sw[i * 4 + j];
      if (!w) continue;
      const m = base + si[i * 4 + j] * 12;
      X += w * (matrices[m] * x + matrices[m + 3] * y + matrices[m + 6] * z + matrices[m + 9]);
      Y += w * (matrices[m + 1] * x + matrices[m + 4] * y + matrices[m + 7] * z + matrices[m + 10]);
      Z += w * (matrices[m + 2] * x + matrices[m + 5] * y + matrices[m + 8] * z + matrices[m + 11]);
    }
    out[i * 3] = X; out[i * 3 + 1] = Y; out[i * 3 + 2] = Z;
  }
  return out;
}
export const area = (p, c, t) => {
  const a = c[t * 3] * 3, b = c[t * 3 + 1] * 3, d = c[t * 3 + 2] * 3;
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
};
export const edge = (p, c, t, k) => { const a = c[t * 3 + k] * 3, b = c[t * 3 + (k + 1) % 3] * 3; return Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]); };
const EDGE = Math.log(1.5);
export function strain(body, posed) {
  const c = body.index, nt = c.length / 3, P = body.position;
  if (!body.area) {
    body.area = Float64Array.from({ length: nt }, (_, t) => area(P, c, t));
    body.edge = Float64Array.from({ length: nt * 3 }, (_, i) => edge(P, c, (i / 3) | 0, i % 3));
  }
  let crushed = 0, stretched = 0, surface = 0;
  const which = [];
  for (let t = 0; t < nt; t++) {
    const a0 = body.area[t];
    if (a0 < 1e-10) continue;
    const r = area(posed, c, t) / a0;
    let worst = 0;
    for (let k = 0; k < 3; k++) if (body.edge[t * 3 + k] > 1e-7) worst = Math.max(worst, Math.abs(Math.log(edge(posed, c, t, k) / body.edge[t * 3 + k])));
    if (r < 0.5) { crushed++; surface += a0; which.push(t); } else if (r > 1.6 || worst > EDGE) stretched++;
  }
  return { crushed, stretched, surface, which };
}
export function over(body, si, sw, set) {
  const nb = body.bones.length, posed = new Float32Array(body.position.length), rows = new Map();
  set.poses.forEach(([name, t], k) => {
    const s = strain(body, pose(body, si, sw, set.matrices, k, posed));
    const row = rows.get(name) ?? { crushed: -1, stretched: 0, n: 0, sum: 0, sumS: 0, each: [] };
    if (s.crushed > row.crushed) Object.assign(row, { crushed: s.crushed, at: t, k, surface: s.surface, which: s.which });
    row.stretched = Math.max(row.stretched, s.stretched); row.n++; row.each.push([k, s.crushed]); row.sum += s.crushed; row.sumS += s.stretched;
    rows.set(name, row);
  });
  return rows;
}
export const byBone = (body, si, sw, which) => {
  const n = {};
  for (const t of which) { const v = body.index[t * 3]; const pairs = [0, 1, 2, 3].map((k) => [sw[v * 4 + k], body.bones[si[v * 4 + k]]]).filter((p) => p[0] > 0.08).sort((a, b) => b[0] - a[0]).map((p) => p[1]); const key = pairs.slice(0, 2).sort().join('+'); n[key] = (n[key] ?? 0) + 1; }
  return Object.entries(n).sort((a, b) => b[1] - a[1]);
};
if (process.argv[1]?.endsWith('strain.mjs')) {
  const which = process.argv[2] ?? 'both';
  const body = readBody('scratch/skin/body.json');
  for (const one of which === 'both' ? ['trials', 'stage'] : [which]) {
    const set = readPoses(one);
    for (const [name, r] of over(body, body.skinIndex, body.skinWeight, set))
      console.log(`${r.crushed > 550 ? 'OVER' : '    '} ${name.padEnd(46)} ${String(r.crushed).padStart(4)} at ${r.at.toFixed(2)} s, ${String(Math.round(r.surface * 1e4)).padStart(5)} cm2, stretched ${String(r.stretched).padStart(4)}` + (process.argv.includes('bones') ? '  ' + byBone(body, body.skinIndex, body.skinWeight, r.which).slice(0, 9).map(([b, n]) => `${b} ${n}`).join(', ') : ''));
  }
}
