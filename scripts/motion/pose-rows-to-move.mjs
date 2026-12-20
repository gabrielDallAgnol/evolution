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
// `fingers=combat_strike_1`: the fingers of both hands as another baked move has them at its start (closed on a grip,
// for a move with a tool in the hand: their own fingers are not brought across, and his standing hand is open).
if (opt.fingers) {
  const from = JSON.parse(fs.readFileSync(dir + opt.fingers + '.json', 'utf8'));
  from.bones.forEach((b, k) => { if (/Hand(Thumb|Index|Middle|Ring|Pinky)/.test(b) && local0[b]) local0[b] = from.frames[0].slice(3 + k * 4, 7 + k * 4); });
}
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

let rows = fs.readFileSync(file, 'utf8').trim().split('\n').map((r) => r.split(',').map(Number));
// `timed=1`: each row begins with its frame's number in sixtieths of a second, and frames that could be left out are
// (rows thinned in the viewer where a straight blend between two kept frames is within 2 degrees of the frame between:
// docs/strike-aim.md). They are filled in again here, at `fps`.
if (opt.timed) {
  const unitQ = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
  const sl = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const sg = d < 0 ? -1 : 1; d = Math.min(1, Math.abs(d)); const th = Math.acos(d); if (th < 1e-4) return unitQ(a.map((v, k) => v + (sg * b[k] - v) * t)); return unitQ(a.map((v, k) => (v * Math.sin((1 - t) * th) + sg * b[k] * Math.sin(t * th)) / Math.sin(th))); };
  const at = rows.map((r) => r[0] / 60), body = rows.map((r) => r.slice(1));
  const out = [];
  for (let f = 0; f / fps <= at[at.length - 1] + 1e-6; f++) {
    const t = f / fps; let i = 1; while (i < at.length - 1 && at[i] < t) i++;
    const u = Math.min(1, Math.max(0, (t - at[i - 1]) / (at[i] - at[i - 1]))), a = body[i - 1], b = body[i], row = a.slice();
    for (let k = 0; k < 3; k++) row[k] = a[k] + (b[k] - a[k]) * u;
    for (let j = 0; j < JOINTS.length; j++) sl(unitQ(a.slice(3 + j * 4, 7 + j * 4)), unitQ(b.slice(3 + j * 4, 7 + j * 4)), u).forEach((v, k) => { row[3 + j * 4 + k] = v * 1000; });
    out.push(row);
  }
  console.log(`timed: ${rows.length} rows filled in to ${out.length} frames`);
  rows = out;
}
/** The frames as they came, and when each is played (seconds) once time has been drawn out: for finding the blow. */
let cameRows = rows, cameAt = null;
// `soften=0.4`: that share of the back's, neck's and head's turn away from the hips is taken out (their strikes turn the
// trunk two to three times as far as his own, and his skin has three back bones to spread it over: it stretches).
// `cap=22`: no joint may turn more than that many degrees in a sixtieth of a second: where one would, time is drawn
// out there, and only there (a blow of theirs lands in two or three sixtieths, made to be seen under a slash trail). The
// holds and the slow parts keep their length. Both are departures from one to one, for a second set to try.
{
  const Q = (row, j) => unit(row.slice(3 + JOINTS.indexOf(j) * 4, 7 + JOINTS.indexOf(j) * 4));
  const put = (row, j, q) => q.forEach((v, k) => { row[3 + JOINTS.indexOf(j) * 4 + k] = v * 1000; });
  const slerp = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const sg = d < 0 ? -1 : 1; d = Math.min(1, Math.abs(d)); const th = Math.acos(d); if (th < 1e-4) return unit(a.map((v, k) => v + (sg * b[k] - v) * t)); return unit(a.map((v, k) => (v * Math.sin((1 - t) * th) + sg * b[k] * Math.sin(t * th)) / Math.sin(th))); };
  const soften = +(opt.soften ?? 0), cap = +(opt.cap ?? 0);
  if (soften) for (const row of rows) for (const j of ['spine', 'chest', 'neck', 'head']) { const h = Q(row, 'hips'); put(row, j, mul(h, slerp([0, 0, 0, 1], mul(inv(h), Q(row, j)), 1 - soften))); }
  // `lunge=0.6`: the legs keep that share of their turn away from standing (measured from the way the hips face, so a
  // strike that turns him round still does), and the hips come down only as far as legs so bent bring them: the drop
  // is worked out from the legs before and after (thigh and shin as two equal lengths) and the difference taken off
  // the hips' own, so that what was in the air stays in the air and the lower foot stays on the ground. The hips'
  // travel along the ground is kept by the same share. (The stretch of his skin in their strikes is at the hips and
  // thighs in the wind-up, 33 cm down with the legs wide: docs/genshin-reference.md.)
  const lunge = +(opt.lunge ?? 1);
  if (lunge < 1) {
    const turnDir = (q, v) => { const [x, y, z, w] = q, [a, b, c] = v; const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };
    const LEG = 0.75 / scale; // his leg (thigh and shin), in their metres as the rows have them
    const down = (row) => Math.max(...['L', 'R'].map((sd) => 0.5 * (-turnDir(Q(row, 'hip-' + sd), ZERO[(sd === 'L' ? 'Left' : 'Right') + 'UpLeg'])[1] - turnDir(Q(row, 'knee-' + sd), ZERO[(sd === 'L' ? 'Left' : 'Right') + 'Leg'])[1])));
    let most = 0;
    for (const row of rows) {
      const h = Q(row, 'hips'), yaw = unit([0, h[1], 0, h[3] || 1e-9]);
      const before = down(row);
      for (const j of ['hip-L', 'knee-L', 'ankle-L', 'hip-R', 'knee-R', 'ankle-R']) put(row, j, mul(yaw, slerp([0, 0, 0, 1], mul(inv(yaw), Q(row, j)), lunge)));
      const rise = (down(row) - before) * LEG * 10000;
      most = Math.max(most, rise);
      row[1] += rise;
      row[0] *= lunge;
      row[2] *= lunge;
    }
    console.log(`lunge ${lunge}: the hips up to ${(most / 100 * scale).toFixed(1)} cm higher`);
  }
  const turnV = (q, v) => { const [x, y, z, w] = q, [a, b, c] = v; const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };
  // `upright=0.3`: the trunk brought that share of the way back to upright: each of the hips, back, chest, neck, head
  // and collarbones has its own up-and-down line turned that share of the way to straight up, keeping its turn about
  // that line. For a strike that leans further forward than wanted; the arms and legs are left as they are.
  const upright = +(opt.upright ?? 0);
  if (upright) for (const row of rows) for (const j of ['hips', 'spine', 'chest', 'neck', 'head', 'clavicle-L', 'clavicle-R']) {
    const q = Q(row, j);
    put(row, j, unit(mul(slerp([0, 0, 0, 1], arc(turnV(q, [0, 1, 0]), [0, 1, 0]), upright), q)));
  }
  // `backleg=0.5`: a foot behind his hips goes only that share as far behind them. The foot's place is worked out
  // from the thigh and shin (two equal lengths), its distance behind the hips (the way they face) is cut to that
  // share at the same height and the same distance to the side, and thigh and shin are solved to it with the knee
  // bending the way it did. A foot ahead of the hips is left alone. (Turning the leg's bones less would stand the leg
  // up straighter and push the foot into the ground: the foot is moved and the knee bends for it.)
  const backleg = +(opt.backleg ?? 1);
  if (backleg < 1) for (const row of rows) {
    // (The way his hips face, flat on the ground: read from where their front points, not from their turn about
    // upright, which is far out when they are tipped well forward, as in a deep lunge.)
    const f3 = turnV(Q(row, 'hips'), [0, 0, 1]), fl = Math.hypot(f3[0], f3[2]) || 1, fwd = [f3[0] / fl, 0, f3[2] / fl];
    for (const sd of ['L', 'R']) {
      const side = sd === 'L' ? 'Left' : 'Right';
      const d1 = turnV(Q(row, 'hip-' + sd), ZERO[side + 'UpLeg']), d2 = turnV(Q(row, 'knee-' + sd), ZERO[side + 'Leg']);
      const n1 = Math.hypot(...d1), n2 = Math.hypot(...d2), u1 = d1.map((v) => v / n1), u2 = d2.map((v) => v / n2);
      const foot = u1.map((v, k) => 0.5 * (v + u2[k]));
      const behind = -(foot[0] * fwd[0] + foot[2] * fwd[2]);
      if (behind <= 0) continue;
      const to = foot.map((v, k) => v + fwd[k] * behind * (1 - backleg));
      const L = Math.min(0.999, Math.hypot(...to)), t = to.map((v) => v / Math.hypot(...to));
      // The knee's side of the line from hip to foot, as it was.
      const along = u1[0] * t[0] + u1[1] * t[1] + u1[2] * t[2];
      let pole = u1.map((v, k) => v - t[k] * along); const pl = Math.hypot(...pole);
      pole = pl > 1e-4 ? pole.map((v) => v / pl) : fwd;
      const sin = Math.sqrt(1 - L * L);
      // (The knee no lower than it was: with the foot nearer, a knee bending the way it did goes down, and in a deep
      // lunge into the ground. The knee's side is turned toward straight up, as little as keeps its height.)
      const upAlong = t[1]; let upPole = [-t[0] * upAlong, 1 - t[1] * upAlong, -t[2] * upAlong]; const ul = Math.hypot(...upPole);
      if (ul > 1e-4) {
        upPole = upPole.map((v) => v / ul);
        for (let step = 0; step <= 10 && t[1] * L + pole[1] * sin < u1[1] - 1e-4; step++) { const mixed = pole.map((v, k) => v * (1 - 0.1) + upPole[k] * 0.1), ml = Math.hypot(...mixed) || 1; pole = mixed.map((v) => v / ml); }
      }
      const e1 = t.map((v, k) => v * L + pole[k] * sin), e2raw = t.map((v, k) => v * L - 0.5 * e1[k]), e2n = Math.hypot(...e2raw), e2 = e2raw.map((v) => v / e2n);
      put(row, 'hip-' + sd, unit(mul(arc(u1, e1), Q(row, 'hip-' + sd))));
      put(row, 'knee-' + sd, unit(mul(arc(u2, e2), Q(row, 'knee-' + sd))));
    }
  }
  if (cap) {
    const deg = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;
    // Each step's length: as it was, or as long as its fastest joint needs under the cap. (The first step too: a
    // strike of theirs begins with a jump from the pose before.)
    const at = [0];
    for (let i = 1; i < rows.length; i++) { const most = Math.max(...JOINTS.map((j) => deg(Q(rows[i], j), Q(rows[i - 1], j)))); at.push(at[i - 1] + Math.max(1, most / (cap * (60 / fps))) / fps); }
    const out = [];
    for (let f = 0; f / fps <= at[at.length - 1] + 1e-6; f++) {
      const t = f / fps; let i = 1; while (i < at.length - 1 && at[i] < t) i++;
      const u = Math.min(1, Math.max(0, (t - at[i - 1]) / (at[i] - at[i - 1]))), a = rows[i - 1], b = rows[i], row = a.slice();
      for (let k = 0; k < 3; k++) row[k] = a[k] + (b[k] - a[k]) * u;
      for (const j of JOINTS) put(row, j, slerp(Q(a, j), Q(b, j), u));
      out.push(row);
    }
    console.log(`cap ${cap}: ${rows.length} frames drawn out to ${out.length}`);
    cameRows = rows.map((r) => r.slice());
    cameAt = at;
    rows = out;
  }
}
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
// A strike (`strike=1`): the moment of its blow, read from the right hand's turning: the end of the last burst of
// speed (over half the most; the first step is left out, a strike of theirs begins with a jump from standing or from the
// strike before). Kept in the move as `contact` (seconds), with `free`, when the next strike may begin (their chain
// starts each strike from the held pose after the blow of the one before).
if (opt.strike) {
  const at = (row) => unit(row.slice(3 + JOINTS.indexOf('wrist-R') * 4, 7 + JOINTS.indexOf('wrist-R') * 4));
  const turned = cameRows.map((row, i) => (i < 2 ? 0 : (2 * Math.acos(Math.min(1, Math.abs(at(row).reduce((s, v, k) => s + v * at(cameRows[i - 1])[k], 0)))) * 180) / Math.PI));
  const most = Math.max(...turned);
  let last = turned.length - 1;
  while (turned[last] < most * 0.5) last--;
  move.contact = +(cameAt ? cameAt[last] : last / fps).toFixed(3);
  move.free = +Math.min(move.duration * 0.8, move.contact + 0.2).toFixed(3);
  console.log('right hand, degrees a frame:', turned.map((v) => Math.round(v)).join(' '));
  console.log('blow at', move.contact, 's; the next may begin at', move.free, 's');
}
// `trim=0.2`: that many seconds taken off the end (a strike of theirs ends on a flourish). `slow=1.15`: the whole move
// played that many times slower: the frames are kept and only their rate changes, so nothing is blended.
if (+(opt.trim ?? 0) > 0) {
  move.frames.splice(Math.max(2, move.frames.length - Math.round(+opt.trim * fps)));
  move.duration = (move.frames.length - 1) / fps;
  if (move.free !== undefined) move.free = +Math.min(move.free, move.duration * 0.9).toFixed(3);
}
// `ending=0.3,2`: the last 0.3 s is drawn out, he going slower and slower through it until at its very end he is
// going at half his speed (one over the second number). For a strike cut off in mid-swing by `trim`, which otherwise
// stops dead at full speed. Frames are blended (each bone's turn the short way round).
if (opt.ending) {
  const [tail, by] = opt.ending.split(',').map(Number), F = move.frames, D = (F.length - 1) / fps, out = [];
  const at = (pos) => { const f = Math.min(F.length - 1.0001, pos * fps), i = Math.floor(f), u = f - i, a = F[i], b = F[i + 1], row = a.slice(); for (let k = 0; k < 3; k++) row[k] = a[k] + (b[k] - a[k]) * u; for (let k = 3; k < a.length; k += 4) { const x = a.slice(k, k + 4), y = b.slice(k, k + 4), sg = x[0] * y[0] + x[1] * y[1] + x[2] * y[2] + x[3] * y[3] < 0 ? -1 : 1; unit(x.map((v, j) => v * (1 - u) + sg * y[j] * u)).forEach((v, j) => { row[k + j] = +v.toFixed(5); }); } return row; };
  for (let pos = 0; pos < D - 1e-6; ) { out.push(at(pos)); const through = Math.max(0, (pos - (D - tail)) / tail); pos += (1 - (1 - 1 / by) * through) / fps; }
  out.push(at(D));
  if (move.contact !== undefined && move.contact > D - tail) move.contact = +Math.min((out.length - 1) / fps, move.contact + (out.length - F.length) / fps * ((move.contact - (D - tail)) / tail)).toFixed(3);
  move.frames = out;
  move.duration = (out.length - 1) / fps;
}
if (+(opt.slow ?? 1) !== 1) {
  move.fps = +(fps / +opt.slow).toFixed(4);
  move.duration = (move.frames.length - 1) / move.fps;
  if (move.contact !== undefined) move.contact = +(move.contact * +opt.slow).toFixed(3);
  if (move.free !== undefined) move.free = +(move.free * +opt.slow).toFixed(3);
}
if (opt.trim || opt.slow) console.log(`trimmed and slowed: ${move.frames.length} frames, ${move.duration.toFixed(3)} s, blow at ${move.contact} s`);
const out = dir + name.replace(/ /g, '_') + '.json';
fs.writeFileSync(out, JSON.stringify(move));
console.log(out, frames.length, 'frames', move.duration.toFixed(3), 's');
