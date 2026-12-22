// His skin's weights fitted to the poses he is really put in, so that a fold is shared out over the skin round it and
// does not crush a few triangles flat (docs/character-checks.md, "The weights fitted to his own poses").
//   node scripts/skin/fit.mjs              fits, prints before and after, keeps the weights in scratch/skin/fitted.json
//   node scripts/skin/fit.mjs write        puts what was fitted into public/assets/armour/set_hero_base.glb
//   node scripts/skin/fit.mjs off          puts Blender's weights back (and the game tidies them as it loads, as before)
// The poses come from scripts/runs/skin-poses.js: `off` first, then run it on "?trials&blind" and "?stage&body". Some
// three minutes. A body built again has Blender's weights and must be fitted again; until then it is tidied as it loads.
//
// How: the skin in a pose is asked to be as near as it can to the skin at rest, each patch turned but not stretched (as
// rigid as possible), over some 110 poses at once; the only thing that may change is how much each place follows each
// bone, four bones at most. It starts from the tidied weights. In the poses he is mostly seen in (standing, walking,
// running) each place is also held to where it was.
import fs from 'fs';
import { byBone, over, pose, readBody, readPoses } from './strain.mjs';

const arg = (name, usual) => Number(process.argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? usual);
const GLB = 'public/assets/armour/set_hero_base.glb';
const BUILT = 'scripts/skin/hero_base.weights-as-built.bin';

if (process.argv[2] === 'write' || process.argv[2] === 'off') {
  const file = fs.readFileSync(GLB);
  const size = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + size));
  const bin = Buffer.from(file.subarray(20 + size + 8));
  const part = json.meshes[0].primitives[0];
  const at = (n) => json.bufferViews[json.accessors[part.attributes[n]].bufferView];
  const [ji, jw] = [at('JOINTS_0'), at('WEIGHTS_0')];
  if (!part.extras?.weightsFitted) fs.writeFileSync(BUILT, Buffer.concat([bin.subarray(ji.byteOffset, ji.byteOffset + ji.byteLength), bin.subarray(jw.byteOffset, jw.byteOffset + jw.byteLength)]));
  if (process.argv[2] === 'off') {
    const built = fs.readFileSync(BUILT);
    built.copy(bin, ji.byteOffset, 0, ji.byteLength);
    built.copy(bin, jw.byteOffset, ji.byteLength);
    delete part.extras;
  } else {
    const fitted = JSON.parse(fs.readFileSync('scratch/skin/fitted.json', 'utf8'));
    if (fitted.weights.length * 4 !== jw.byteLength) throw new Error('these weights are for another body');
    fitted.bones.forEach((b, i) => bin.writeUInt8(b, ji.byteOffset + i));
    fitted.weights.forEach((w, i) => bin.writeFloatLE(w, jw.byteOffset + i * 4));
    part.extras = { weightsFitted: true };
  }
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20);
  file.copy(head, 0, 0, 20);
  head.writeUInt32LE(text.length, 12);
  head.writeUInt32LE(20 + text.length + 8 + bin.length, 8);
  fs.writeFileSync(GLB, Buffer.concat([head, text, file.subarray(20 + size, 20 + size + 8), bin]));
  console.log(process.argv[2] === 'off' ? 'as Blender weighted it' : 'fitted weights written', GLB);
  process.exit(0);
}

const ROUNDS = arg('rounds', 60), KEEP = arg('keep', 0.6), STAY = arg('stay', 0.0005), CRUSH = arg('crush', 5), CAND = arg('bones', 10);
const body = readBody('scratch/skin/body.json');
const sets = { trials: readPoses('trials'), stage: readPoses('stage') };
const nb = body.bones.length, nv = body.position.length / 3;

// ----- One place for the vertices that share it (the paint's seams split them) -----
const weld = new Int32Array(nv), first = [];
{ const seen = new Map();
  for (let i = 0; i < nv; i++) {
    const key = [0, 1, 2].map((k) => Math.round(body.position[i * 3 + k] * 1e5)).join();
    let u = seen.get(key);
    if (u === undefined) { u = first.length; seen.set(key, u); first.push(i); }
    weld[i] = u;
  } }
const n = first.length;
const P = new Float64Array(n * 3);
first.forEach((i, u) => { for (let k = 0; k < 3; k++) P[u * 3 + k] = body.position[i * 3 + k]; });
const tris = Int32Array.from(body.index, (i) => weld[i]);
const nt = tris.length / 3;

// ----- The poses: the worst of every scenario and move, some of the rest, and those he is mostly seen in -----
const isKept = (name) => /^(idle|walk|run)$|^Standing/.test(name);
const picked = [];
for (const [which, set] of Object.entries(sets)) {
  const rows = over(body, body.skinIndex, body.skinWeight, set);
  for (const [name, r] of rows) {
    const all = set.poses.map((p, k) => [p[0], k]).filter((p) => p[0] === name).map((p) => p[1]);
    const ks = new Set(isKept(name) ? [0, 0.17, 0.33, 0.5, 0.67, 0.83].map((s) => all[Math.floor(s * (all.length - 1))]) : [r.k, all[Math.floor(all.length * 0.37)]]);
    if (name === 'Standing with empty hands') ks.clear(), ks.add(all[2]);
    // (Of the hard ones a moment more: the worst that is some way from the worst.)
    if (r.crushed > 480 && !isKept(name)) { const far = r.each.filter(([k]) => Math.abs(k - r.k) > 5).sort((a, b) => b[1] - a[1])[0]; if (far) ks.add(far[0]); }
    for (const k of ks) picked.push({ which, k, name, kept: isKept(name) });
  }
}
const np = picked.length;
const T = new Float64Array(np * nb * 12);
picked.forEach((p, q) => T.set(sets[p.which].matrices.subarray(p.k * nb * 12, (p.k + 1) * nb * 12), q * nb * 12));
console.log(`${n} places, ${nt} triangles, fitted to ${np} poses`);

// ----- The skin at rest, with his hips and belly as narrow as he is played (?slim=): each bone's own scale -----
const joints = body.joints;
const S = body.bones.map((_, b) => [0, 1, 2].map((c) => { const m = b * 12 + c * 3; return Math.hypot(T[m], T[m + 1], T[m + 2]); }));
const slimAt = [];
body.bones.forEach((_, b) => { const p = body.parent[b]; slimAt[b] = p < 0 ? [...joints[b]] : [0, 1, 2].map((k) => slimAt[p][k] + S[p][k] * (joints[b][k] - joints[p][k])); });

// ----- Weights: the tidied ones, on the bones each place or its neighbours follow -----
const ring = Array.from({ length: n }, () => new Set());
for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { ring[tris[t * 3 + k]].add(tris[t * 3 + (k + 1) % 3]); ring[tris[t * 3 + (k + 1) % 3]].add(tris[t * 3 + k]); }
for (let u = 0; u < n; u++) ring[u].delete(u);
const W0 = Array.from({ length: n }, () => new Map());
first.forEach((i, u) => { for (let k = 0; k < 4; k++) { const w = body.skinWeight[i * 4 + k]; if (w > 1e-4) W0[u].set(body.skinIndex[i * 4 + k], w); } });
const side = body.bones.map((b) => (/^Left/.test(b) ? 1 : /^Right/.test(b) ? -1 : 0));
const FROZEN = /Hand|Head|Toe|HeadTop/;
// (And his soles, up to the ankle: they are what the ground is measured by. Fitted too, they slid 1 to 2 cm more a step.)
const SOLE = 0.09;
const frozen = new Uint8Array(n);
let cand = [], W = [];
for (let u = 0; u < n; u++) {
  let hold = 0;
  for (const [b, w] of W0[u]) if (FROZEN.test(body.bones[b])) hold += w;
  frozen[u] = hold > 0.4 || P[u * 3 + 1] < SOLE ? 1 : 0;
  const say = new Map(W0[u]);
  let edgeOf = [u];
  const seen = new Set([u]);
  for (let r = 0; r < 4 && !frozen[u]; r++) {
    const next = [];
    for (const a of edgeOf) for (const c of ring[a]) if (!seen.has(c)) { seen.add(c); next.push(c); for (const [b, w] of W0[c]) say.set(b, (say.get(b) ?? 0) + w * 0.03 / (r + 1)); }
    edgeOf = next;
  }
  // (A leg never moves the other side of the body: see skinWeights.ts.)
  const list = [...say].filter(([b]) => W0[u].has(b) || !(side[b] && /Leg|Foot/.test(body.bones[b]) && side[b] * P[u * 3] < 0.01)).sort((a, b) => b[1] - a[1]).slice(0, frozen[u] ? 4 : CAND).map((p) => p[0]);
  cand.push(Int32Array.from(list));
  W.push(Float64Array.from(list, (b) => W0[u].get(b) ?? 0));
}
const rest = new Float64Array(n * 3);
for (let u = 0; u < n; u++) for (const [b, w] of W0[u]) for (let k = 0; k < 3; k++) rest[u * 3 + k] += w * (slimAt[b][k] + S[b][k] * (P[u * 3 + k] - joints[b][k]));

// ----- Edges, each weighing by the skin beside it over its length squared -----
const edges = new Map();
const restArea = new Float64Array(nt);
const areaOf = (X, o, t) => {
  const a = o + tris[t * 3] * 3, b = o + tris[t * 3 + 1] * 3, c = o + tris[t * 3 + 2] * 3;
  const ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2];
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
};
for (let t = 0; t < nt; t++) {
  restArea[t] = areaOf(rest, 0, t);
  for (let k = 0; k < 3; k++) {
    const [a, b] = [tris[t * 3 + k], tris[t * 3 + (k + 1) % 3]].sort((x, y) => x - y);
    if (a === b) continue;
    const key = a * n + b;
    const e = edges.get(key) ?? { a, b, area: 0, tris: [] };
    e.area += restArea[t]; e.tris.push(t);
    edges.set(key, e);
  }
}
const E = [...edges.values()];
const near = Array.from({ length: n }, () => []);
E.forEach((e, i) => { e.c = e.area / Math.max(1e-6, (rest[e.a * 3] - rest[e.b * 3]) ** 2 + (rest[e.a * 3 + 1] - rest[e.b * 3 + 1]) ** 2 + (rest[e.a * 3 + 2] - rest[e.b * 3 + 2]) ** 2); near[e.a].push([e.b, i]); near[e.b].push([e.a, i]); });

// ----- The fit: turn of each patch, then each place's best share of its bones, round and round -----
const X = new Float64Array(np * n * 3);
const place = (q, u) => {
  const x = P[u * 3], y = P[u * 3 + 1], z = P[u * 3 + 2], o = (q * n + u) * 3, bones = cand[u], w = W[u];
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < bones.length; i++) {
    if (!w[i]) continue;
    const m = (q * nb + bones[i]) * 12;
    a += w[i] * (T[m] * x + T[m + 3] * y + T[m + 6] * z + T[m + 9]);
    b += w[i] * (T[m + 1] * x + T[m + 4] * y + T[m + 7] * z + T[m + 10]);
    c += w[i] * (T[m + 2] * x + T[m + 5] * y + T[m + 8] * z + T[m + 11]);
  }
  X[o] = a; X[o + 1] = b; X[o + 2] = c;
};
for (let q = 0; q < np; q++) for (let u = 0; u < n; u++) place(q, u);
const X0 = X.slice();
const Q = new Float64Array(np * n * 4);
for (let i = 0; i < np * n; i++) Q[i * 4 + 3] = 1;
const R = new Float64Array(np * n * 9);
/** The turn that best takes a patch at rest to the patch as posed, from last round's (Müller 2016). */
const C = new Float64Array(9);
function turnOf(q, u, steps) {
  C.fill(0);
  const o = q * n * 3;
  for (const [v, i] of near[u]) {
    const c = E[i].c;
    const ex = rest[u * 3] - rest[v * 3], ey = rest[u * 3 + 1] - rest[v * 3 + 1], ez = rest[u * 3 + 2] - rest[v * 3 + 2];
    const dx = X[o + u * 3] - X[o + v * 3], dy = X[o + u * 3 + 1] - X[o + v * 3 + 1], dz = X[o + u * 3 + 2] - X[o + v * 3 + 2];
    C[0] += c * dx * ex; C[1] += c * dy * ex; C[2] += c * dz * ex;
    C[3] += c * dx * ey; C[4] += c * dy * ey; C[5] += c * dz * ey;
    C[6] += c * dx * ez; C[7] += c * dy * ez; C[8] += c * dz * ez;
  }
  const iq = (q * n + u) * 4, ir = (q * n + u) * 9;
  let [x, y, z, w] = [Q[iq], Q[iq + 1], Q[iq + 2], Q[iq + 3]];
  let r0, r1, r2, r3, r4, r5, r6, r7, r8;
  for (let s = 0; ; s++) {
    r0 = 1 - 2 * (y * y + z * z); r1 = 2 * (x * y + z * w); r2 = 2 * (x * z - y * w);
    r3 = 2 * (x * y - z * w); r4 = 1 - 2 * (x * x + z * z); r5 = 2 * (y * z + x * w);
    r6 = 2 * (x * z + y * w); r7 = 2 * (y * z - x * w); r8 = 1 - 2 * (x * x + y * y);
    if (s >= steps) break;
    const ox = r1 * C[2] - r2 * C[1] + r4 * C[5] - r5 * C[4] + r7 * C[8] - r8 * C[7];
    const oy = r2 * C[0] - r0 * C[2] + r5 * C[3] - r3 * C[5] + r8 * C[6] - r6 * C[8];
    const oz = r0 * C[1] - r1 * C[0] + r3 * C[4] - r4 * C[3] + r6 * C[7] - r7 * C[6];
    const d = 1 / (Math.abs(r0 * C[0] + r1 * C[1] + r2 * C[2] + r3 * C[3] + r4 * C[4] + r5 * C[5] + r6 * C[6] + r7 * C[7] + r8 * C[8]) + 1e-12);
    const ax = ox * d, ay = oy * d, az = oz * d, a = Math.hypot(ax, ay, az);
    if (a < 1e-6) break;
    const h = Math.sin(a / 2) / a, [bx, by, bz, bw] = [ax * h, ay * h, az * h, Math.cos(a / 2)];
    [x, y, z, w] = [bw * x + bx * w + by * z - bz * y, bw * y - bx * z + by * w + bz * x, bw * z + bx * y - by * x + bz * w, bw * w - bx * x - by * y - bz * z];
    const l = 1 / Math.hypot(x, y, z, w); x *= l; y *= l; z *= l; w *= l;
  }
  Q[iq] = x; Q[iq + 1] = y; Q[iq + 2] = z; Q[iq + 3] = w;
  R[ir] = r0; R[ir + 1] = r1; R[ir + 2] = r2; R[ir + 3] = r3; R[ir + 4] = r4; R[ir + 5] = r5; R[ir + 6] = r6; R[ir + 7] = r7; R[ir + 8] = r8;
}
const heavy = new Float32Array(np * E.length).fill(1);
const H = new Float64Array(CAND * CAND), D = new Float64Array(CAND * 3);
function best(u) {
  const bones = cand[u], w = W[u], m = bones.length;
  if (m < 2 || frozen[u]) return;
  H.fill(0);
  const x = P[u * 3], y = P[u * 3 + 1], z = P[u * 3 + 2];
  let total = 0;
  for (let q = 0; q < np; q++) {
    const o = q * n * 3, ru = (q * n + u) * 9;
    let sum = 0, gx = 0, gy = 0, gz = 0;
    for (const [v, i] of near[u]) {
      const c = E[i].c * heavy[q * E.length + i], rv = (q * n + v) * 9;
      const ex = (rest[u * 3] - rest[v * 3]) / 2, ey = (rest[u * 3 + 1] - rest[v * 3 + 1]) / 2, ez = (rest[u * 3 + 2] - rest[v * 3 + 2]) / 2;
      gx += c * (X[o + v * 3] + (R[ru] + R[rv]) * ex + (R[ru + 3] + R[rv + 3]) * ey + (R[ru + 6] + R[rv + 6]) * ez);
      gy += c * (X[o + v * 3 + 1] + (R[ru + 1] + R[rv + 1]) * ex + (R[ru + 4] + R[rv + 4]) * ey + (R[ru + 7] + R[rv + 7]) * ez);
      gz += c * (X[o + v * 3 + 2] + (R[ru + 2] + R[rv + 2]) * ex + (R[ru + 5] + R[rv + 5]) * ey + (R[ru + 8] + R[rv + 8]) * ez);
      sum += c;
    }
    if (picked[q].kept) { const k = KEEP * sum, i = o + u * 3; gx += k * X0[i]; gy += k * X0[i + 1]; gz += k * X0[i + 2]; sum += k; }
    gx /= sum; gy /= sum; gz /= sum;
    total += sum;
    for (let i = 0; i < m; i++) {
      const t = (q * nb + bones[i]) * 12;
      D[i * 3] = T[t] * x + T[t + 3] * y + T[t + 6] * z + T[t + 9] - gx;
      D[i * 3 + 1] = T[t + 1] * x + T[t + 4] * y + T[t + 7] * z + T[t + 10] - gy;
      D[i * 3 + 2] = T[t + 2] * x + T[t + 5] * y + T[t + 8] * z + T[t + 11] - gz;
    }
    for (let i = 0; i < m; i++) for (let j = i; j < m; j++) H[i * m + j] += sum * (D[i * 3] * D[j * 3] + D[i * 3 + 1] * D[j * 3 + 1] + D[i * 3 + 2] * D[j * 3 + 2]);
  }
  for (let i = 0; i < m; i++) for (let j = 0; j < i; j++) H[i * m + j] = H[j * m + i];
  // (Held a little to the weights it began with, as if each share of 1 moved it ten centimetres in every pose.)
  const lam = STAY * total * 0.01;
  // Weight moved between two bones at a time: they always add up to one and none goes under nothing.
  for (let sweep = 0; sweep < 4; sweep++)
    for (let i = 0; i < m; i++)
      for (let j = i + 1; j < m; j++) {
        let gi = 0, gj = 0;
        for (let k = 0; k < m; k++) { gi += H[i * m + k] * w[k]; gj += H[j * m + k] * w[k]; }
        gi += lam * (w[i] - (W0[u].get(bones[i]) ?? 0)); gj += lam * (w[j] - (W0[u].get(bones[j]) ?? 0));
        const curve = H[i * m + i] + H[j * m + j] - 2 * H[i * m + j] + 2 * lam;
        if (curve < 1e-18) continue;
        const d = Math.min(w[j], Math.max(-w[i], (gj - gi) / curve));
        w[i] += d; w[j] -= d;
      }
}
function weigh() {
  // A triangle crushed to under 0.65 in a pose is heard louder there.
  const loud = new Float32Array(nt);
  for (let q = 0; q < np; q++) {
    for (let t = 0; t < nt; t++) { const r = areaOf(X, q * n * 3, t) / Math.max(1e-10, restArea[t]); loud[t] = r < 0.65 ? 1 + CRUSH * (1 - r) : 1; }
    for (let i = 0; i < E.length; i++) { const e = E[i]; let m = 1; for (const t of e.tris) if (loud[t] > m) m = loud[t]; const h = q * E.length + i; heavy[h] += 0.4 * (m - heavy[h]); }
  }
}
const four = () => {
  for (let u = 0; u < n; u++) {
    const order = [...W[u].keys()].sort((a, b) => W[u][b] - W[u][a]).slice(0, 4).filter((i) => W[u][i] > 0.004);
    const sum = order.reduce((s, i) => s + W[u][i], 0);
    cand[u] = Int32Array.from(order, (i) => cand[u][i]);
    W[u] = Float64Array.from(order, (i) => W[u][i] / sum);
  }
};
const start = Date.now();
for (let round = 0; round < ROUNDS; round++) {
  if (round === Math.round(ROUNDS * 0.7)) { four(); for (let q = 0; q < np; q++) for (let u = 0; u < n; u++) place(q, u); }
  if (CRUSH) weigh();
  for (let q = 0; q < np; q++) for (let u = 0; u < n; u++) turnOf(q, u, round ? 3 : 25);
  for (let u = 0; u < n; u++) { best(u); if (!frozen[u]) for (let q = 0; q < np; q++) place(q, u); }
  if (round % 10 === 9) {
    let crushed = 0;
    for (let q = 0; q < np; q++) for (let t = 0; t < nt; t++) if (areaOf(X, q * n * 3, t) < 0.5 * body.area[t]) crushed++;
    console.log(`round ${round + 1}, ${((Date.now() - start) / 1000).toFixed(0)} s: ${(crushed / np).toFixed(0)} crushed in a pose of those fitted`);
  }
}
four();
const bones = new Array(nv * 4).fill(0), weights = new Array(nv * 4).fill(0);
for (let i = 0; i < nv; i++) cand[weld[i]].forEach((b, k) => { bones[i * 4 + k] = b; weights[i * 4 + k] = Math.fround(W[weld[i]][k]); });
fs.writeFileSync(`scratch/skin/fitted${process.argv.find((a) => a.startsWith('to='))?.slice(3) ?? ''}.json`, JSON.stringify({ bones, weights }));

// ----- Before and after, over every pose kept, fitted or not -----
const posedA = new Float32Array(nv * 3), posedB = new Float32Array(nv * 3);
for (const set of Object.values(sets)) {
  const a = over(body, body.skinIndex, body.skinWeight, set), b = over(body, bones, weights, set);
  for (const [name, r] of a) {
    const s = b.get(name);
    let far = 0, sq = 0;
    pose(body, body.skinIndex, body.skinWeight, set.matrices, s.k, posedA); pose(body, bones, weights, set.matrices, s.k, posedB);
    for (let i = 0; i < nv; i++) { const d = Math.hypot(posedA[i * 3] - posedB[i * 3], posedA[i * 3 + 1] - posedB[i * 3 + 1], posedA[i * 3 + 2] - posedB[i * 3 + 2]); far = Math.max(far, d); sq += d * d; }
    console.log(`${s.crushed > 550 ? 'OVER' : '    '} ${name.padEnd(44)} crushed ${String(r.crushed).padStart(4)} -> ${String(s.crushed).padStart(4)} (usual ${String(Math.round(r.sum / r.n)).padStart(3)} -> ${String(Math.round(s.sum / s.n)).padStart(3)}), stretched ${String(r.stretched).padStart(4)} -> ${String(s.stretched).padStart(4)}, moved ${(Math.sqrt(sq / nv) * 1000).toFixed(1)} mm, most ${(far * 1000).toFixed(0)}` + (process.argv.includes('by') ? '  ' + byBone(body, bones, weights, s.which).slice(0, 7).map(([k, c]) => `${k} ${c}`).join(', ') : ''));
  }
}
