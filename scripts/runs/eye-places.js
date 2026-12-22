// npm run play -- "?fair&blind" run=scripts/runs/eye-places.js size=160x100
// Where the eyes are painted on the body, for its eyelids (EYES in src/game/hero/eyelids.ts, docs/face.md). Run it for a
// new body. Saves the painted face laid flat, front on, in the body's bind pose, with a grid every 10 mm and its
// numbers in millimetres (scratch/shots/eye_places.jpg: read the eyes' middles, the lash line and the lower line off
// it), and returns the rule from a place on the face to its place in the paint (u and v), with its worst miss in pixels.
let mesh = null;
g.heroModel.traverse((o) => { if (!mesh && o.isSkinnedMesh && o.visible && o.geometry.attributes.uv) mesh = o; });
const { position: P, uv: UV } = mesh.geometry.attributes;
const I = mesh.geometry.index;
const { outfit } = await __APPEARANCE__.current();
const paint = new Image();
paint.src = `/assets/outfits/${outfit}/atlas_2k.jpg`;
await paint.decode();
const read = document.createElement('canvas');
[read.width, read.height] = [paint.width, paint.height];
const rc = read.getContext('2d', { willReadFrequently: true });
rc.drawImage(paint, 0, 0);
const from = rc.getImageData(0, 0, read.width, read.height);

// ----- The face laid flat: the front-most triangle at every place -----
const [x0, x1, y0, y1, S] = [-0.09, 0.09, 1.44, 1.56, 8000];
const [W, H] = [Math.round((x1 - x0) * S), Math.round((y1 - y0) * S)];
const at = new Float32Array(W * H * 3).fill(-9);
for (let t = 0; t < I.count; t += 3) {
  const [a, b, c] = [0, 1, 2].map((k) => I.getX(t + k)).map((i) => [P.getX(i), P.getY(i), P.getZ(i), UV.getX(i), UV.getY(i)]);
  const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  if (den <= 0 || Math.max(a[2], b[2], c[2]) < 0.06) continue;
  const X = [a, b, c].map((q) => (q[0] - x0) * S);
  const Y = [a, b, c].map((q) => (y1 - q[1]) * S);
  for (let y = Math.max(0, Math.floor(Math.min(...Y))); y <= Math.min(H - 1, Math.max(...Y)); y++)
    for (let x = Math.max(0, Math.floor(Math.min(...X))); x <= Math.min(W - 1, Math.max(...X)); x++) {
      const [px, py] = [x0 + (x + 0.5) / S, y1 - (y + 0.5) / S];
      const l = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / den;
      const m = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / den;
      const n = 1 - l - m;
      if (Math.min(l, m, n) < -1e-4) continue;
      const k = (y * W + x) * 3;
      const z = l * a[2] + m * b[2] + n * c[2];
      if (z < at[k]) continue;
      at[k] = z;
      at[k + 1] = l * a[3] + m * b[3] + n * c[3];
      at[k + 2] = l * a[4] + m * b[4] + n * c[4];
    }
}
const out = document.createElement('canvas');
[out.width, out.height] = [W, H];
const oc = out.getContext('2d');
const flat = oc.createImageData(W, H);
for (let i = 0; i < W * H; i++) {
  if (at[i * 3] < -1) continue;
  const k = (Math.min(from.height - 1, Math.floor(at[i * 3 + 2] * from.height)) * from.width + Math.min(from.width - 1, Math.floor(at[i * 3 + 1] * from.width))) * 4;
  flat.data.set([from.data[k], from.data[k + 1], from.data[k + 2], 255], i * 4);
}
oc.putImageData(flat, 0, 0);
oc.strokeStyle = oc.fillStyle = 'rgba(0,100,255,0.7)';
oc.font = '14px sans-serif';
oc.lineWidth = 0.6;
const line = (...p) => { oc.beginPath(); oc.moveTo(p[0], p[1]); oc.lineTo(p[2], p[3]); oc.stroke(); };
for (let m = -80; m <= 80; m += 10) { const x = (m / 1000 - x0) * S; line(x, 0, x, H); oc.fillText(m, x + 2, 12); }
for (let m = y0 * 1000 + 10; m < y1 * 1000; m += 10) { const y = (y1 - m / 1000) * S; line(0, y, W, y); oc.fillText(Math.round(m), 2, y - 2); }
window.shots.eye_places = out.toDataURL('image/jpeg', 0.92);

// ----- From a place on the face to the paint: the best plane through the vertices round the eyes -----
// (Only the patch of paint the skin under his left eye is on, where the lids take their colour: others meet it at the nose.)
const mid = (Math.floor((y1 - 1.466) * S) * W + Math.floor((0.043 - x0) * S)) * 3;
const pts = [];
for (let i = 0; i < P.count; i++) {
  const p = [P.getX(i), P.getY(i), UV.getX(i), UV.getY(i)];
  if (P.getZ(i) > 0.09 && Math.abs(p[0]) < 0.06 && p[1] > 1.46 && p[1] < 1.515 && Math.hypot(p[2] - at[mid + 1], p[3] - at[mid + 2]) < 0.05) pts.push(p);
}
const mean = (k) => pts.reduce((a, p) => a + p[k], 0) / pts.length;
const [mx, my] = [mean(0), mean(1)];
const plane = (k) => {
  let [xx, xy, yy, xk, yk] = [0, 0, 0, 0, 0];
  for (const p of pts) { const [a, b, c] = [p[0] - mx, p[1] - my, p[k] - mean(k)]; xx += a * a; xy += a * b; yy += b * b; xk += a * c; yk += b * c; }
  const d = xx * yy - xy * xy;
  const [A, B] = [(xk * yy - yk * xy) / d, (yk * xx - xk * xy) / d];
  const C = mean(k) - A * mx - B * my;
  return { rule: [A, B, C].map((v) => +v.toFixed(5)), worstMissPx: +(Math.max(...pts.map((p) => Math.abs(p[k] - A * p[0] - B * p[1] - C))) * from.width).toFixed(1) };
};
// Where the paint really is under each eye, left and right, beside the rule: a place that is far off it is in another patch.
const under = [-0.054, -0.043, -0.03, 0.03, 0.043, 0.054].map((x) => { const k = (Math.floor((y1 - 1.466) * S) * W + Math.floor((x - x0) * S)) * 3; return [x, +at[k + 1].toFixed(4), +at[k + 2].toFixed(4)]; });
return { body: g.equipment.bodyId, outfit, vertices: pts.length, u: plane(2), v: plane(3), underTheEyes: under };
