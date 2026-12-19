// Mixamo's "Lifting" (one hand, light) bent onto a thing at several heights by motion warping (__POSE__.warp,
// docs/mixamo-keys.md step 3): the touch is found in the recording, the palm sent to the thing at each height, and
// each result baked and judged; six pictures of each across the move, from the working hand's side, as one sheet
// (scratch/shots/warp_<height>_sheet.jpg: start, half way down, the touch, a third and two thirds up, the end; the
// red ball is the thing). Both hands are kept out of the body through the move; only the touch is a contact.
//   npm run play -- "?pose&body=hero_base" run=scripts/runs/warp-lift.js size=700x700
// `&file=lift_light&hand=1&heights=0.05,0.3,0.6,0.9,1.2&to=3.2&aheads=-0.1,0,0.1,0.2&every=0.3&debug`
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
if (new URLSearchParams(location.search).has('debug')) window.WARP_DEBUG = true;
const rig = P.rig;
const q = new URLSearchParams(location.search);
const body = q.get('body') ?? 'hero_base';
const file = q.get('file') ?? 'lift_light';
const k = +(q.get('hand') ?? 1);
const heights = (q.get('heights') ?? '0.05,0.3,0.6,0.9,1.2').split(',').map(Number);
const THREE = await import('/node_modules/.vite/deps/three.js');
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const gltf = await createGlbLoader().parseAsync(await (await fetch(`/evolution-3d/mixamo/${body}/${file}.glb`)).arrayBuffer(), '');
const clip = gltf.animations[0];
const to = Math.min(clip.duration, +(q.get('to') ?? clip.duration));
const fps = 30;
const turns = clip.tracks.filter((t) => t.name.endsWith('.quaternion'));
const place = clip.tracks.find((t) => /Hips\.position$/.test(t.name));
const bones = turns.map((t) => t.name.split('.')[0]);
const ip = [place, ...turns].map((t) => t.createInterpolant());
const frames = [];
for (let n = 0; n * (1 / fps) <= to + 1e-6; n++) frames.push(ip.flatMap((i) => [...i.evaluate(n / fps)].map((v) => +v.toFixed(5))));
const rec = { bones, frames, duration: (frames.length - 1) / fps, cap: +(q.get('cap') ?? 0.7) };
// Where the hand is through the recording: the touch is where the palm is lowest and slowest.
const skeleton = rig.mesh.skeleton.bones;
const slot = bones.map((n) => skeleton.find((b) => b.name === n));
const hips = skeleton.find((b) => /Hips$/.test(b.name));
const palmAt = (n) => {
  const f = frames[n];
  rig.solve(rig.standing); // (every bone back where it stands: a solve moves the shoulders, and the frame would be read with them there)
  hips.position.set(f[0], f[1], f[2]);
  slot.forEach((b, i) => b && b.quaternion.fromArray(f, 3 + i * 4));
  rig.root.updateMatrixWorld(true);
  rig.wayFromBones();
  return rig.palm(k).at.clone();
};
const path = frames.map((_, n) => palmAt(n));
let touch = 0;
let best = Infinity;
for (let n = 1; n < path.length - 1; n++) {
  const speed = path[n + 1].distanceTo(path[n - 1]) * fps / 2;
  const cost = path[n].y + speed * 0.1;
  if (cost < best) [best, touch] = [cost, n];
}
const tTouch = touch / fps;
const there = path[touch];
const out = { recording: `${file} to ${to.toFixed(2)} s; ${k ? 'right' : 'left'} palm lowest and slowest at ${tTouch.toFixed(2)} s, ${(there.y * 100).toFixed(0)} cm up, ${(there.z * 100).toFixed(0)} cm ahead`, heights: {} };
const unwarped = P.bakeFrom(`${file} as recorded`, { ...rec, speed: 0, loop: false, skip: [] });
out.asRecorded = `broken ${unwarped.check.brokeIn}/${unwarped.check.frames} ${JSON.stringify(unwarped.check.byRule)}, most ${Math.round(unwarped.check.mostStress * 100)}% (${unwarped.check.mostAt}), skin ${unwarped.check.skinCm} cm`;
for (const h of heights) {
  const name = `${file} at ${h} m`;
  // Where the thing is, ahead of him: a thing at his belly is taken standing back from it. Each distance is tried
  // at the touch alone and the best kept (the palm's miss, the stress, the rules); the game walks him to it.
  const aheads = (q.get('aheads') ?? '0,0.1,0.2,0.3').split(',').map(Number);
  let pick = { ahead: 0, score: Infinity, note: '' };
  for (const a of aheads) {
    const f = P.warp(`${name} try`, rec, [{ t: tTouch, palms: [[k, [there.x, h, there.z + a]]] }], fps, true);
    if (f.score[0] < pick.score) pick = { ahead: a, score: f.score[0], note: f.fits[0] };
  }
  const ahead = pick.ahead;
  // The hand's whole way is bent toward the thing, not only the touch: keys every `every` seconds, each palm sent to
  // where it was recorded moved by the touch's difference, eased in to the touch and out after it.
  const every = +(q.get('every') ?? 0.3);
  const lift = new THREE.Vector3(0, h - there.y, ahead);
  const keys = [];
  for (let t = every; t < rec.duration - every / 2; t += every) {
    const n = Math.round(t * fps);
    const u = t <= tTouch ? t / tTouch : 1 - (t - tTouch) / (rec.duration - tTouch);
    const w = u * u * (3 - 2 * u);
    // (Only the touch is a contact: at the others the hand is on its way, and gives way to his own body.)
    keys.push({ t: n / fps, palms: [[k, path[n].clone().addScaledVector(lift, w).toArray()]], through: Math.abs(n / fps - tTouch) > 0.5 / fps });
  }
  if (!keys.some((key) => Math.abs(key.t - tTouch) < 0.5 / fps)) keys.push({ t: tTouch, palms: [[k, [there.x, h, there.z + ahead]]] });
  const b = P.warp(name, rec, keys, fps);
  const c = b.check;
  out.heights[h] = `thing ${((there.z + ahead) * 100).toFixed(0)} cm ahead (tried ${aheads.join(', ')} further; best: ${pick.note}); fit at the touch: ${b.fits.find((f) => f.startsWith(tTouch.toFixed(2)))}; worst fit: ${b.fits.filter((f) => / palm [\d.]+ cm off/.test(f)).sort((x, y) => parseFloat(y.split('palm ')[1]) - parseFloat(x.split('palm ')[1]))[0]}; hands kept out: ${b.cleared}; baked: broken ${c.brokeIn}/${c.frames} ${JSON.stringify(c.byRule)}, most ${Math.round(c.mostStress * 100)}% (${c.mostAt}), skin ${c.skinCm} cm; first: ${c.first}`;
  // The move itself at the touch (the fit above is of the body alone): how far the palm is from the thing, and the wrist.
  P.showAt(name, tTouch);
  const wristAt = P.read().joints[`${k ? 'right' : 'left'} wrist`];
  out.heights[h] += `; in the move at the touch: palm ${(rig.palm(k).at.distanceTo(new THREE.Vector3(there.x, h, there.z + ahead)) * 100).toFixed(1)} cm off, wrist ${Math.round(wristAt.stress * 100)}% (${wristAt.note})`;
  // What is inside what through the move, and when: each kind with its first and last frame, how many, the deepest.
  const kinds = {};
  for (let n = 0; n <= Math.round(rec.duration * fps); n++) {
    const here = new Set(); // (one name is asked of several points: a frame is counted once for each kind)
    for (const text of P.showAt(name, n / fps)) {
      const m = text.match(/^inside: the (.+) is ([\d.]+) cm inside the (.+)$/);
      if (!m) continue;
      const what = `${m[1]} in the ${m[3]}`;
      const kind = (kinds[what] ??= { from: n / fps, to: n / fps, frames: 0, cm: 0 });
      [kind.to, kind.frames, kind.cm] = [n / fps, kind.frames + (here.has(what) ? 0 : 1), Math.max(kind.cm, +m[2])];
      here.add(what);
    }
  }
  out.heights[h] += `; inside, by what: ${Object.entries(kinds).map(([what, v]) => `${what} ${v.from.toFixed(2)}-${v.to.toFixed(2)} s (${v.frames} frames, ${v.cm} cm at most)`).join(' | ') || 'nothing'}`;
  // Six pictures across the move, from the side of the hand that works, the thing as a red ball.
  const tag = `warp_${String(h).replace('.', '_')}`;
  const D = rec.duration;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
  ball.position.set(there.x, h, there.z + ahead);
  rig.root.parent.add(ball);
  P.marks(false);
  P.handView('off');
  P.view(k ? -6 : 6, 0.9, 0.35, 0, 0.85, 0.35);
  const moments = [[0, 'start'], [tTouch / 2, 'half_down'], [tTouch, 'touch'], [tTouch + (D - tTouch) / 3, 'third_up'], [tTouch + ((D - tTouch) * 2) / 3, 'two_thirds_up'], [D, 'end']];
  for (const [n, [t, label]] of moments.entries()) {
    P.showAt(name, t);
    await shot(`${tag}_${n + 1}_${label}`);
  }
  await sheet(tag, 6);
  rig.root.parent.remove(ball);
}
out.log = window.WARP_LOG;
return out;
