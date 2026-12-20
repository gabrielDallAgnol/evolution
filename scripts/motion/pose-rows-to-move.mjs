// Puts another character's move on the hero's skeleton, to try it on him: a test, never to be kept in the game.
//   node scripts/motion/pose-rows-to-move.mjs scratch/genshin/poses/walk.txt "genshin walk" speed=1.05 fps=30
// Each row of the file is one frame: the hips' offset (x, y, z, in tenths of a millimetre) and then each joint's turn
// in the world, measured from that character standing still (x, y, z, w in thousandths), for JOINTS in order. Each
// turn is put on the same bone of the hero standing (his idle's first frame), so his standing is their standing and
// everything else follows. Bones with no row (toes, fingers) stay as he stands. Writes
// public/assets/hero/moves/hero_base/<name>.json, which the stage shows: `__STAGE__.look(name, t)`.
// docs/genshin-reference.md says where the rows come from.
import fs from 'fs';
const [file, name, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map((a) => a.split('=')));
const fps = +(opt.fps ?? 30), speed = +(opt.speed ?? 0), loop = opt.loop !== '0';
/** Their hips' height over the hero's, so that their rise and fall is his size. */
const scale = +(opt.scale ?? 0.91);
const dir = 'public/assets/hero/moves/hero_base/';
const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'clavicle-L', 'shoulder-L', 'elbow-L', 'wrist-L', 'clavicle-R', 'shoulder-R', 'elbow-R', 'wrist-R', 'hip-L', 'knee-L', 'ankle-L', 'hip-R', 'knee-R', 'ankle-R'];
const BONE = { hips: 'Hips', spine: 'Spine', chest: 'Spine2', neck: 'Neck', head: 'Head', 'clavicle-L': 'LeftShoulder', 'shoulder-L': 'LeftArm', 'elbow-L': 'LeftForeArm', 'wrist-L': 'LeftHand', 'clavicle-R': 'RightShoulder', 'shoulder-R': 'RightArm', 'elbow-R': 'RightForeArm', 'wrist-R': 'RightHand', 'hip-L': 'LeftUpLeg', 'knee-L': 'LeftLeg', 'ankle-L': 'LeftFoot', 'hip-R': 'RightUpLeg', 'knee-R': 'RightLeg', 'ankle-R': 'RightFoot' };
const parentOf = (b) => {
  const n = b.replace('mixamorig', '');
  const side = n.startsWith('Left') ? 'Left' : n.startsWith('Right') ? 'Right' : '';
  const p = side ? n.slice(side.length) : n;
  const up = { Hips: null, Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck', HeadTop_End: 'Head' }[n];
  if (up !== undefined) return up && 'mixamorig' + up;
  const limb = { UpLeg: 'Hips', Leg: side + 'UpLeg', Foot: side + 'Leg', ToeBase: side + 'Foot', Shoulder: 'Spine2', Arm: side + 'Shoulder', ForeArm: side + 'Arm', Hand: side + 'ForeArm' }[p];
  if (limb) return 'mixamorig' + limb;
  const finger = p.match(/^Hand(\w+?)(\d)$/);
  if (finger) return 'mixamorig' + side + (finger[2] === '1' ? 'Hand' : `Hand${finger[1]}${+finger[2] - 1}`);
  throw new Error('no parent known for ' + b);
};
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const inv = (q) => [-q[0], -q[1], -q[2], q[3]];
const unit = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
const mid = (a, b) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return unit(a.map((v, i) => v + s * b[i])); };

const idle = JSON.parse(fs.readFileSync(dir + 'idle.json', 'utf8'));
const bones = idle.bones, stand = idle.frames[0].slice();
const local0 = Object.fromEntries(bones.map((b, k) => [b, stand.slice(3 + k * 4, 7 + k * 4)]));
const world = (local) => { const w = {}; for (const b of bones) { const p = parentOf(b); w[b] = p ? unit(mul(w[p], local[b])) : local[b]; } return w; };
const world0 = world(local0);

// Their turns are measured from their own zero pose, which is not a person standing at ease: the arms are held 37
// degrees out and straight, the legs straight and close (read from the viewer's joint dots, front and side, 20
// December 2026). His idle has the arms hanging 15 degrees out with the elbows bent 27, and the knees bent 20. So
// each limb bone of his standing pose is first turned, the short way, to point as theirs does in that pose (STAND:
// which way the bone points as he stands in his idle; ZERO: as theirs does; x to his left, y up, z ahead), and the
// hand goes with the forearm. Without this his arms stayed in and bent through their walk and run.
const STAND = { LeftArm: [0.259, -0.951, -0.17], LeftForeArm: [0.089, -0.954, 0.285], RightArm: [-0.262, -0.95, -0.17], RightForeArm: [-0.092, -0.954, 0.286], LeftUpLeg: [0.068, -0.991, 0.113], LeftLeg: [0.053, -0.968, -0.244], RightUpLeg: [-0.068, -0.991, 0.115], RightLeg: [-0.053, -0.968, -0.244] };
// (The arms: with every turn at none the viewer shows the upper arm 18 degrees out from straight down and the forearm
// 36, both in the plane of the chest. The first reading, 37 for both, was of the viewer's Still, which is another
// pose, and put his arms too far from his body: docs/genshin-reference.md.)
const ZERO = { LeftArm: [0.309, -0.951, 0], LeftForeArm: [0.588, -0.809, 0], RightArm: [-0.309, -0.951, 0], RightForeArm: [-0.588, -0.809, 0], LeftUpLeg: [-0.019, -0.999, -0.024], LeftLeg: [-0.016, -0.997, -0.075], RightUpLeg: [0.019, -0.999, -0.024], RightLeg: [0.016, -0.997, -0.075] };
// `arms=8` brings both arms that many degrees in toward his sides (upper arm and forearm alike), for a body whose
// shoulders are wider and hips narrower than theirs: the same angle leaves more air between his arm and his side.
const armsIn = (+(opt.arms ?? 0) * Math.PI) / 180;
if (armsIn) for (const b of ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm']) {
  const [x, y, z] = ZERO[b], side = Math.sign(x), out = Math.atan2(Math.abs(x), -y) - armsIn, len = Math.hypot(x, y);
  ZERO[b] = [side * Math.sin(out) * len, -Math.cos(out) * len, z];
}
const arc = (a, b) => { const na = Math.hypot(...a), nb = Math.hypot(...b); a = a.map((v) => v / na); b = b.map((v) => v / nb); return unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2]]); };
if (opt.zero !== '0') {
  for (const b of Object.keys(STAND)) world0['mixamorig' + b] = unit(mul(arc(STAND[b], ZERO[b]), world0['mixamorig' + b]));
  for (const side of ['Left', 'Right']) world0[`mixamorig${side}Hand`] = unit(mul(arc(STAND[side + 'ForeArm'], ZERO[side + 'ForeArm']), world0[`mixamorig${side}Hand`]));
  // (With the legs straight his hips stand 1.4 cm higher than in his idle.)
  stand[1] += 0.014;
}

const rows = fs.readFileSync(file, 'utf8').trim().split('\n').map((r) => r.split(',').map(Number));
const frames = rows.map((row) => {
  const turn = {};
  JOINTS.forEach((j, k) => { turn['mixamorig' + BONE[j]] = unit(row.slice(3 + k * 4, 7 + k * 4)); });
  turn.mixamorigSpine1 = mid(turn.mixamorigSpine, turn.mixamorigSpine2);
  const w = {}, local = {};
  for (const b of bones) {
    const p = parentOf(b);
    if (turn[b]) { w[b] = unit(mul(turn[b], world0[b])); local[b] = p ? unit(mul(inv(w[p]), w[b])) : w[b]; }
    else { local[b] = local0[b]; w[b] = p ? unit(mul(w[p], local[b])) : local[b]; }
  }
  const hips = [stand[0] + (row[0] / 10000) * scale, stand[1] + (row[1] / 10000) * scale, stand[2] + (row[2] / 10000) * scale];
  return [...hips, ...bones.flatMap((b) => local[b])].map((v) => +v.toFixed(5));
});
// The game mixes walk and run at one place in the stride, the left foot furthest ahead a quarter of the way in
// (gaitClips.ts): a loop is turned round to start there. The foot's place is read from the thigh's and shin's turns.
if (loop && speed > 0) {
  const down = (q) => { const [x, y, z, w] = q; return -2 * (y * z + w * x); }; // how far forward a bone hanging down points
  const reach = rows.map((row) => { const at = (j) => unit(row.slice(3 + JOINTS.indexOf(j) * 4, 7 + JOINTS.indexOf(j) * 4)); return down(at('hip-L')) + down(at('knee-L')); });
  const furthest = reach.indexOf(Math.max(...reach));
  const start = (furthest - Math.round(frames.length / 4) + frames.length) % frames.length;
  frames.push(...frames.splice(0, start));
  console.log('left foot furthest ahead at frame', furthest, '-> loop starts at', start);
}
const move = { name, fps, duration: loop ? frames.length / fps : (frames.length - 1) / fps, loop, speed, cap: 1, skip: ['all'], bones, frames };
const out = dir + name.replace(/ /g, '_') + '.json';
fs.writeFileSync(out, JSON.stringify(move));
console.log(out, frames.length, 'frames', move.duration.toFixed(3), 's');
