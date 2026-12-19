// Sitting down on the stool and standing up from it, from Mixamo's "Stand To Sit" and "Stand Up" (chair), bent onto the
// game's stool by motion warping (__POSE__.warp with a hips target; docs/mixamo-keys.md, "Sitting on the stool").
//   npm run play -- "?pose&body=hero_base" run=scripts/runs/warp-stool.js size=600x600
// `&save=1` writes both into public/assets/hero/moves/hero_base/ with their lines in index.json.
// `&seat=0.30` bends them onto a seat of that height instead, as `sit on a seat of 30 cm` and `stand up from a seat of
// 30 cm` (the heights the game blends between, sitting.ts); with `&save=1` their index lines go to
// scratch/seat-index-<cm>.json, to be put into index.json by hand (runs for several heights at once would overwrite it).
// The stand-up is from a higher seat (hips 63 cm) and recorded 35 cm further along: it is moved onto the sit's feet
// first, then its seated part bent down onto the stool.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const rig = P.rig;
const THREE = await import('/node_modules/.vite/deps/three.js');
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const { PLANS } = await import('/src/game/home/builds.ts');
const { SEAT_UNDER } = await import('/src/game/labs/poseRig.ts');
const q = new URLSearchParams(location.search);
const fps = 30;
const seatTop = q.has('seat') ? +q.get('seat') : PLANS.stool.height;
const cm = Math.round(seatTop * 100);
const [sitName, standName] = q.has('seat') ? [`sit on a seat of ${cm} cm`, `stand up from a seat of ${cm} cm`] : ['sit on the stool', 'stand up from the stool'];
// (Half a centimetre over: at exactly the seat the rule reads "the hips is 0 cm into the seat", 84 frames of the stand-up.)
const hipsOnSeat = seatTop + SEAT_UNDER + 0.005;
const load = async (f) => {
  const clip = (await createGlbLoader().parseAsync(await (await fetch(`/evolution-3d/mixamo/hero_base/${f}.glb`)).arrayBuffer(), '')).animations[0];
  const turns = clip.tracks.filter((t) => t.name.endsWith('.quaternion'));
  const bones = turns.map((t) => t.name.split('.')[0]);
  const ip = [clip.tracks.find((t) => t.name.endsWith('Hips.position')), ...turns].map((t) => t.createInterpolant());
  const frames = [];
  for (let n = 0; n / fps <= clip.duration + 1e-6; n++) frames.push(ip.flatMap((i) => [...i.evaluate(n / fps)].map((v) => +v.toFixed(5))));
  return { bones, frames, duration: (frames.length - 1) / fps, cap: 0.8 };
};
const at = (rec, n, bone) => (rig.putFrame(rec.bones, rec.frames[n]), rig.at(bone));
const feet = (rec, n) => at(rec, n, 'LeftFoot').add(at(rec, n, 'RightFoot')).multiplyScalar(0.5);
const sit = await load('chair_sit');
const stand = await load('chair_stand');
// The stand-up moved so that its feet are where the sit's are: the hips' place in a frame is in its parent's frame, so
// the move is found by trying each of its three ways.
const shift = feet(sit, sit.frames.length - 1).sub(feet(stand, 0));
shift.y = 0;
const base = at(stand, 0, 'Hips');
const cols = [0, 1, 2].map((c) => {
  const f = [...stand.frames[0]];
  f[c] += 0.01;
  rig.putFrame(stand.bones, f);
  return rig.at('Hips').sub(base).multiplyScalar(100);
});
const toLocal = new THREE.Matrix3().set(cols[0].x, cols[1].x, cols[2].x, cols[0].y, cols[1].y, cols[2].y, cols[0].z, cols[1].z, cols[2].z).invert();
const local = shift.clone().applyMatrix3(toLocal);
for (const f of stand.frames) [f[0], f[1], f[2]] = [f[0] + local.x, f[1] + local.y, f[2] + local.z];

// When the sit comes down onto the seat: the first frame within a centimetre of its last height.
const sitLast = at(sit, sit.frames.length - 1, 'Hips');
let land = 0;
while (land < sit.frames.length - 1 && at(sit, land, 'Hips').y > sitLast.y + 0.01) land++;
// When the stand-up starts to rise: the last frame within a centimetre of its first height.
const standFirst = at(stand, 0, 'Hips');
let rise = 0;
while (rise < stand.frames.length - 1 && at(stand, rise + 1, 'Hips').y < standFirst.y + 0.01) rise++;
let up = rise;
const standTop = at(stand, stand.frames.length - 1, 'Hips').y;
while (up < stand.frames.length - 1 && at(stand, up, 'Hips').y < standTop - 0.01) up++;

P.seat(seatTop);
const onSeat = (rec, n, z) => { const h = at(rec, n, 'Hips'); return [h.x, hipsOnSeat, z ?? h.z]; };
const sitKeys = [
  { t: land / fps, palms: [], hips: onSeat(sit, land) },
  { t: sit.duration, palms: [], hips: onSeat(sit, sit.frames.length - 1) },
];
const sitMove = P.warp(sitName, sit, sitKeys, fps);
// The stand-up starts where the sit left him: the hips on the seat, as far back as the sit put them.
const standKeys = [
  { t: 0, palms: [], hips: onSeat(stand, 0, sitLast.z) },
  { t: rise / fps, palms: [], hips: onSeat(stand, rise, sitLast.z) },
  { t: up / fps, palms: [], hips: at(stand, up, 'Hips').toArray() },
];
const standMove = P.warp(standName, stand, standKeys, fps);
P.seat(null);
// The stand-up begins where the sit ended: over its first `ease` seconds it comes out of the sit's last pose (the sit
// ends with the hands on the thighs, Mixamo's stand-up begins with them on the knees: in the game the right hand jumped
// 33.5 cm in one frame at the join). Both bakes keep every bone of the skeleton, in the same order.
const ease = +(q.get('ease') ?? 0.6);
{
  const from = sitMove.frames[sitMove.frames.length - 1];
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const n = Math.round(ease * fps);
  for (let i = 0; i < Math.min(n, standMove.frames.length); i++) {
    const u = i / n;
    const w = 1 - u * u * (3 - 2 * u);
    const f = standMove.frames[i];
    for (let c = 0; c < 3; c++) f[c] = +(f[c] + (from[c] - f[c]) * w).toFixed(5);
    for (let c = 3; c + 3 < f.length; c += 4) {
      qa.fromArray(f, c);
      qb.fromArray(from, c);
      qa.slerp(qb, w).toArray(f, c);
      for (let j = 0; j < 4; j++) f[c + j] = +f[c + j].toFixed(5);
    }
  }
}
const said = (b) => `${b.duration.toFixed(2)} s; fits: ${b.fits.join(' | ')}; baked: broken ${b.check.brokeIn}/${b.check.frames} ${JSON.stringify(b.check.byRule)}, most ${Math.round(b.check.mostStress * 100)}% (${b.check.mostAt}), skin ${b.check.skinCm} cm; first: ${b.check.first}; peaks: ${b.check.peaks.slice(0, 3).join(' | ')}; kinds: ${b.check.kinds.join(' | ')}`;
const out = {
  stool: `seat top ${(seatTop * 100).toFixed(1)} cm, hips on it at ${(hipsOnSeat * 100).toFixed(1)} cm; recorded: sat at ${(sitLast.y * 100).toFixed(0)} cm (lands ${(land / fps).toFixed(2)} s), stand-up from ${(standFirst.y * 100).toFixed(0)} cm (rises ${(rise / fps).toFixed(2)} s, up ${(up / fps).toFixed(2)} s); stand-up moved ${(shift.length() * 100).toFixed(0)} cm onto the sit's feet`,
  sit: said(sitMove),
  stand: said(standMove),
};
for (const [name, b] of [[sitName, sitMove], [standName, standMove]]) {
  for (let i = 0; i < 6; i++) {
    P.showAt(name, (i / 5) * b.duration);
    await shot(`stool${cm}_${name.startsWith('sit') ? 'sit' : 'stand'}_${i}`);
  }
}
await sheet(`stool${cm}_sit`, 6);
await sheet(`stool${cm}_stand`, 6);
if (q.get('save') === '1') {
  const dir = 'public/assets/hero/moves/hero_base';
  const index = await (await fetch('/assets/hero/moves/hero_base/index.json')).json();
  const lines = {};
  for (const [name, b, src] of [[sitName, sitMove, 'chair_sit'], [standName, standMove, 'chair_stand']]) {
    const file = name.replace(/ /g, '_');
    const c = b.check;
    const { fits, score, cleared, ...move } = b;
    // Where his hips are over the seat, in his own frame (x to his left, z ahead of his feet): the game puts the seat
    // under them (sitting.ts). Read from the sit's last frame and the stand-up's first: they are the same place.
    rig.putFrame(move.bones, name === sitName ? move.frames[move.frames.length - 1] : move.frames[0]);
    const hips = rig.at('Hips');
    move.seat = { height: +seatTop.toFixed(3), hips: [+hips.x.toFixed(3), +hips.y.toFixed(3), +hips.z.toFixed(3)] };
    lines[name] = index[name] = { file: `${file}.json`, duration: +b.duration.toFixed(3), loop: false, speed: 0, cap: b.cap, framesBroken: c.brokeIn, frames: c.frames, mostStress: c.mostStress, mostAt: c.mostAt, skinCm: c.skinCm, thingCm: c.thingCm, thingIn: c.thingIn, rules: c.byRule, source: `Mixamo ${src}, warped onto the stool (seat ${(seatTop * 100).toFixed(1)} cm)` };
    saves[`${dir}/${file}.json`] = JSON.stringify(move);
  }
  if (q.has('seat')) saves[`scratch/seat-index-${cm}.json`] = JSON.stringify(lines, null, 1);
  else saves[`${dir}/index.json`] = JSON.stringify(index, null, 1);
}
return out;
