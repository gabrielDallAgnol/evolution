// His own idle stood up straighter, keeping its breathing and small movements: an upright version to try as his
// standing (`?stand=idle upright`).
//   node scripts/motion/upright-idle.mjs [share=0.75] [chest=5] [neck=6]
// Each frame of public/assets/hero/moves/hero_base/idle.json: the thighs and shins are turned most of the way to
// straight down (the feet keep their own turn and stay flat, the hips rise by what the legs gain), the upper arms
// and forearms most of the way to hanging by his sides with a little bend, the chest is lifted and the head brought
// back. `share` is how far the limbs go to those; the rest of his idle's own way of standing is kept. Writes
// idle_upright.json beside it. docs/genshin-reference.md says why.
import fs from 'fs';
const opt = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const share = +(opt.share ?? 0.75), chest = (+(opt.chest ?? 5) * Math.PI) / 180, neck = (+(opt.neck ?? 6) * Math.PI) / 180;
const dir = 'public/assets/hero/moves/hero_base/';
const idle = JSON.parse(fs.readFileSync(dir + 'idle.json', 'utf8'));
const bones = idle.bones;
const parentOf = (b) => {
  const n = b.replace('mixamorig', '');
  const side = n.startsWith('Left') ? 'Left' : n.startsWith('Right') ? 'Right' : '';
  const p = side ? n.slice(side.length) : n;
  const up = { Hips: null, Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck', HeadTop_End: 'Head' }[n];
  if (up !== undefined) return up && 'mixamorig' + up;
  const limb = { UpLeg: 'Hips', Leg: side + 'UpLeg', Foot: side + 'Leg', ToeBase: side + 'Foot', Shoulder: 'Spine2', Arm: side + 'Shoulder', ForeArm: side + 'Arm', Hand: side + 'ForeArm' }[p];
  if (limb) return 'mixamorig' + limb;
  const finger = p.match(/^Hand(\w+?)(\d)$/);
  return 'mixamorig' + side + (finger[2] === '1' ? 'Hand' : `Hand${finger[1]}${+finger[2] - 1}`);
};
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const inv = (q) => [-q[0], -q[1], -q[2], q[3]];
const unit = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
const turn = (q, v) => { const p = mul(mul(q, [...v, 0]), inv(q)); return [p[0], p[1], p[2]]; };
const arc = (a, b) => { const na = Math.hypot(...a), nb = Math.hypot(...b); a = a.map((v) => v / na); b = b.map((v) => v / nb); return unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2]]); };
const about = (axis, angle) => [...axis.map((v) => v * Math.sin(angle / 2)), Math.cos(angle / 2)];
const locals = (row) => Object.fromEntries(bones.map((b, k) => [b, row.slice(3 + k * 4, 7 + k * 4)]));
const worlds = (local) => { const w = {}; for (const b of bones) { const p = parentOf(b); w[b] = p ? unit(mul(w[p], local[b])) : local[b]; } return w; };
// Which way each limb bone points as he stands in the idle's first frame (x to his left, y up, z ahead), measured on
// the stage, and where it should point standing upright. Lengths in metres.
const STAND = { LeftArm: [0.259, -0.951, -0.17], LeftForeArm: [0.089, -0.954, 0.285], RightArm: [-0.262, -0.95, -0.17], RightForeArm: [-0.092, -0.954, 0.286], LeftUpLeg: [0.068, -0.991, 0.113], LeftLeg: [0.053, -0.968, -0.244], RightUpLeg: [-0.068, -0.991, 0.115], RightLeg: [-0.053, -0.968, -0.244] };
const WANT = { LeftArm: [0.19, -0.98, -0.06], LeftForeArm: [0.12, -0.98, 0.14], RightArm: [-0.19, -0.98, -0.06], RightForeArm: [-0.12, -0.98, 0.14], LeftUpLeg: [0.03, -0.999, 0.03], LeftLeg: [0.02, -0.998, -0.05], RightUpLeg: [-0.03, -0.999, 0.03], RightLeg: [-0.02, -0.998, -0.05] };
const LENGTH = { UpLeg: 0.388, Leg: 0.362 };
const first = worlds(locals(idle.frames[0]));
// The legs are not turned bone by bone (that let the feet creep 1.6 cm as he breathed, where his idle holds them to
// 0.1): each ankle is given one place for the whole move, under its hip and a little out, and thigh and shin are
// solved to reach it from wherever the hips are in that frame, the knee bending ahead. `leg` is how straight he
// stands in the first frame, as a share of the leg's whole length.
const joints = JSON.parse(fs.readFileSync('public/assets/armour/set_hero_base.joints.json', 'utf8')).joints;
const hipAt = (side) => joints[side + 'UpLeg'].map((v, i) => v - joints.Hips[i]);
const legShare = +(opt.leg ?? 0.992), whole = LENGTH.UpLeg + LENGTH.Leg;
const ankleY = +(opt.ankle ?? 0.087), out = +(opt.out ?? 0.012);
const row0 = idle.frames[0];
const plant = {}, lift = {};
for (const side of ['Left', 'Right']) {
  const h = turn(first.mixamorigHips, hipAt(side));
  const x = row0[0] + h[0] + (side === 'Left' ? out : -out), z = row0[2] + h[2] - 0.01;
  // How high the hip must be for the leg to be that straight over this ankle.
  const flat = Math.hypot(x - (row0[0] + h[0]), z - (row0[2] + h[2]));
  lift[side] = ankleY + Math.sqrt((whole * legShare) ** 2 - flat ** 2) - (row0[1] + h[1]);
  plant[side] = [x, ankleY, z];
}
const rise = (lift.Left + lift.Right) / 2;
const solveLeg = (side, hips, hipsTurn) => {
  const h = turn(hipsTurn, hipAt(side)), from = [hips[0] + h[0], hips[1] + h[1], hips[2] + h[2]];
  let d = plant[side].map((v, i) => v - from[i]), far = Math.hypot(...d);
  const reach = Math.min(far, whole * 0.9995);
  d = d.map((v) => v / far);
  // The knee's angle off the line from hip to ankle, by the cosine rule; it bends ahead (z), squared off that line.
  const a = Math.acos(Math.min(1, Math.max(-1, (LENGTH.UpLeg ** 2 + reach ** 2 - LENGTH.Leg ** 2) / (2 * LENGTH.UpLeg * reach))));
  let side2 = [0, 0, 1].map((v, i) => v - d[i] * d[2]); const l = Math.hypot(...side2); side2 = side2.map((v) => v / l);
  const thigh = d.map((v, i) => v * Math.cos(a) + side2[i] * Math.sin(a));
  const knee = from.map((v, i) => v + thigh[i] * LENGTH.UpLeg);
  const end = from.map((v, i) => v + d[i] * reach);
  let shin = end.map((v, i) => v - knee[i]); const ls = Math.hypot(...shin); shin = shin.map((v) => v / ls);
  return { UpLeg: thigh, Leg: shin };
};
const mix = (a, b, t) => { const m = a.map((v, i) => v * (1 - t) + b[i] * t); const l = Math.hypot(...m); return m.map((v) => v / l); };
const frames = idle.frames.map((row) => {
  const local = locals(row), was = worlds(local), now = {};
  const hipsNow = [row[0], row[1] + rise, row[2]];
  const legs = { Left: solveLeg('Left', hipsNow, was.mixamorigHips), Right: solveLeg('Right', hipsNow, was.mixamorigHips) };
  for (const b of bones) {
    const n = b.replace('mixamorig', ''), p = parentOf(b);
    let w = p ? unit(mul(now[p], local[b])) : local[b];
    if (STAND[n]) {
      // Where the bone points in this frame, and the same turned `share` of the way to where it should.
      const points = turn(mul(was[b], inv(first[b])), STAND[n]);
      const part = n.replace(/^(Left|Right)/, ''), side = n.startsWith('Left') ? 'Left' : 'Right';
      w = unit(mul(arc(points, LENGTH[part] ? legs[side][part] : mix(points, WANT[n], share)), was[b]));
    } else if (/Foot$/.test(n)) w = was[b]; // flat as it was
    else if (n === 'Spine1' || n === 'Spine2') w = unit(mul(about([1, 0, 0], -chest / 2 * (n === 'Spine2' ? 2 : 1)), was[b]));
    else if (n === 'Neck') w = unit(mul(about([1, 0, 0], -chest - neck / 2), was[b]));
    else if (n === 'Head') w = unit(mul(about([1, 0, 0], -chest * 0.4 - neck), was[b]));
    else if (/Shoulder$/.test(n)) w = unit(mul(about([1, 0, 0], -chest), was[b]));
    now[b] = w;
  }
  const out = [row[0], row[1] + rise, row[2]];
  for (const b of bones) { const p = parentOf(b); out.push(...(p ? unit(mul(inv(now[p]), now[b])) : now[b])); }
  return out.map((v) => +v.toFixed(5));
});
fs.writeFileSync(dir + 'idle_upright.json', JSON.stringify({ ...idle, name: 'idle upright', frames }));
console.log('idle_upright.json', frames.length, 'frames; hips', idle.frames[0][1], '->', frames[0][1]);
