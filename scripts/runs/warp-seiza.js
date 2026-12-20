// The floor sit: kneeling, sitting back on the heels (seiza), upright, hands on the thighs (docs/sitting.md). From
// Mixamo's "Falling To Knees In Prayer" (down onto the knees) and "Kneeling In Prayer To Standing Up", their praying
// left out: the kneel-down to its upright kneel, held, and bent by the warp (__POSE__.warp) so that his hips go down
// onto his heels and his hands lie on his thighs; the stand-up the same backwards.
//   npm run play -- "?pose&body=hero_base" run=scripts/runs/warp-seiza.js size=600x600     (`&save=1` writes them)
// `&down=1.8` where the kneel-down's kneel ends, `&upfrom=4.4` where the stand-up's rise begins, `&heels=0.3` the hips'
// height on the heels, `&back=0.06` how far behind the feet the hips go.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const rig = P.rig;
const q = new URLSearchParams(location.search);
const THREE = await import('/node_modules/.vite/deps/three.js');
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const fps = 30;
const clips = (await createGlbLoader().parseAsync(await (await fetch('/evolution-3d/mixamo/hero_base/singles.glb')).arrayBuffer(), '')).animations;
// `&speed=1.4` how much faster than recorded (the actor goes down slowly, to pray: 3.4 s down and 5.5 up was too slow
// in play, 20 December 2026). The arms are not the actor's: his hands come together to pray on the way down, which read
// as a strange pose. They hang as at the recording's start (`armsFrom`) and the warp puts the hands on the thighs.
const speed = +(q.get('speed') ?? 1.4);
const ARMS = /(Shoulder|Arm|Hand)/;
const framesOf = (name, from, to, armsAt = null) => {
  const clip = clips.find((c) => c.name === name);
  const turns = clip.tracks.filter((t) => t.name.endsWith('.quaternion'));
  const ip = [clip.tracks.find((t) => /Hips\.position$/.test(t.name)), ...turns].map((t) => t.createInterpolant());
  const frames = [];
  for (let n = 0; from + (n * speed) / fps <= Math.min(to, clip.duration) + 1e-6; n++) frames.push(ip.flatMap((i) => [...i.evaluate(from + (n * speed) / fps)].map((v) => +v.toFixed(5))));
  const bones = turns.map((t) => t.name.split('.')[0]);
  if (armsAt != null) {
    const arms = ip.flatMap((i) => [...i.evaluate(armsAt)].map((v) => +v.toFixed(5)));
    bones.forEach((b, k) => {
      if (!ARMS.test(b)) return;
      for (const f of frames) for (let j = 3 + k * 4; j < 7 + k * 4; j++) f[j] = arms[j];
    });
  }
  return { bones, frames };
};
const down = +(q.get('down') ?? 1.8);
const upFrom = +(q.get('upfrom') ?? 4.4); // (from 2.6 he waited 1.5 s upright on his knees first: the actor's pause)
const heels = +(q.get('heels') ?? 0.3);
const back = +(q.get('back') ?? 0.06);
const hold = +(q.get('hold') ?? 0.6);
// Down: to the kneel, then the kneel held while the warp takes him onto his heels.
const d = framesOf('kneel_down_pray', 0, down, 0);
const last = d.frames[d.frames.length - 1];
for (let n = 0; n < hold * fps; n++) d.frames.push([...last]);
const sitRec = { bones: d.bones, frames: d.frames, duration: (d.frames.length - 1) / fps, cap: 0.8 };
// Up: the kneel held first (the warp starts him on his heels), then the recording's rise.
const u = framesOf('kneel_up_pray', upFrom, 99, 99);
const first = u.frames[0];
const upHold = +(q.get('uphold') ?? 0.5);
const pre = Array.from({ length: Math.round(upHold * fps) }, () => [...first]);
const upRec = { bones: u.bones, frames: [...pre, ...u.frames], duration: (pre.length + u.frames.length - 1) / fps, cap: 0.8 };
// Where things are in the held kneel.
const at = (rec, n) => { rig.putFrame(rec.bones, rec.frames[n]); return { hips: rig.at('Hips'), feet: rig.at('LeftFoot').add(rig.at('RightFoot')).multiplyScalar(0.5), knees: [rig.at('LeftLeg'), rig.at('RightLeg')], hipsL: [rig.at('LeftUpLeg'), rig.at('RightUpLeg')] }; };
const kneel = at(sitRec, d.frames.length - 1);
const seat = [kneel.hips.x, heels, kneel.feet.z + back];
// The hands on the thighs, a little way back from the knees, on top: in the kneel (thighs upright) and on the heels.
const onThigh = (k, sat) => {
  const hip = kneel.hipsL[k].clone();
  if (sat) hip.set(hip.x, heels, seat[2]);
  const knee = kneel.knees[k];
  const p = hip.clone().lerp(knee, 0.62);
  return [p.x * 1.05, p.y + (sat ? 0.075 : 0.02), p.z + (sat ? 0.0 : 0.07)];
};
// The front of a thigh, a little above the knee, where it is at a frame of a recording.
const thighAt = (rec, n, k) => {
  const w = at(rec, n);
  const p = w.hipsL[k].clone().lerp(w.knees[k], 0.62);
  return [p.x * 1.05, p.y + 0.02, p.z + 0.07];
};
// Sat on the heels: upright, the head level, the hands flat on the thighs.
const SAT = { lean: +(q.get('lean') ?? 0.08), curl: 0, nod: 0, palmDown: true };
const tDown = (sitRec.frames.length - 1 - hold * fps) / fps;
const sitKeys = [
  // The hands go to the thighs as he bends to go down, and stay on them.
  { t: tDown * 0.45, palms: [[0, thighAt(sitRec, Math.round(tDown * 0.45 * fps), 0)], [1, thighAt(sitRec, Math.round(tDown * 0.45 * fps), 1)]] },
  { t: tDown, palms: [[0, onThigh(0, false)], [1, onThigh(1, false)]], exact: { palmDown: true } },
  { t: tDown + hold * 0.75, palms: [[0, onThigh(0, true)], [1, onThigh(1, true)]], hips: seat, exact: SAT },
  { t: sitRec.duration, palms: [[0, onThigh(0, true)], [1, onThigh(1, true)]], hips: seat, exact: SAT },
];
const sit = P.warp('sit on his heels', sitRec, sitKeys, fps);
const upKneel = at(upRec, pre.length);
const upKeys = [
  { t: 0, palms: [[0, onThigh(0, true)], [1, onThigh(1, true)]], hips: seat, exact: SAT },
  { t: upHold * 0.8, palms: [[0, onThigh(0, false)], [1, onThigh(1, false)]], hips: upKneel.hips.toArray(), exact: { palmDown: true } },
];
const stand = P.warp('stand up from his heels', upRec, upKeys, fps);
const said = (b) => `${b.duration.toFixed(2)} s; fits: ${b.fits.join(' | ')}; broken ${b.check.brokeIn}/${b.check.frames} ${JSON.stringify(b.check.byRule)}, most ${Math.round(b.check.mostStress * 100)}% (${b.check.mostAt}), skin ${b.check.skinCm} cm; peaks: ${b.check.peaks.slice(0, 3).join(' | ')}`;
const out = { kneel: `hips ${kneel.hips.toArray().map((v) => (v * 100).toFixed(0))}, feet ${kneel.feet.toArray().map((v) => (v * 100).toFixed(0))}; seat ${seat.map((v) => (v * 100).toFixed(0))}`, sit: said(sit), stand: said(stand) };
for (const [name, b] of [['sit on his heels', sit], ['stand up from his heels', stand]]) {
  for (let i = 0; i < 6; i++) { P.showAt(name, (i / 5) * b.duration); await shot(`seiza_${name.startsWith('sit') ? 'sit' : 'up'}_${i}`); }
}
await sheet('seiza_sit', 6);
await sheet('seiza_up', 6);
if (q.get('save') === '1') {
  const dir = 'public/assets/hero/moves/hero_base';
  const index = await (await fetch('/assets/hero/moves/hero_base/index.json', { cache: 'no-store' })).json();
  for (const [name, b] of [['sit on his heels', sit], ['stand up from his heels', stand]]) {
    const { fits, score, cleared, ...move } = b;
    const c = b.check;
    index[name] = { file: `${name.replace(/ /g, '_')}.json`, duration: +b.duration.toFixed(3), loop: false, speed: 0, cap: 0.8, framesBroken: c.brokeIn, frames: c.frames, mostStress: c.mostStress, mostAt: c.mostAt, skinCm: c.skinCm, thingCm: c.thingCm, thingIn: c.thingIn, rules: c.byRule, source: `Mixamo singles/${name.startsWith('sit') ? 'kneel_down_pray' : 'kneel_up_pray'}, warped onto his heels` };
    saves[`${dir}/${name.replace(/ /g, '_')}.json`] = JSON.stringify(move);
  }
  saves[`${dir}/index.json`] = JSON.stringify(index, null, 1);
}
return out;
