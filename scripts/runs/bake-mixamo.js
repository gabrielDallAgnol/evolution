// A recording from Mixamo, made on the body's own rig, judged by the pose lab's rules and baked as a move the game plays
// like any other (docs/hero-moves.md, "Recordings from Mixamo as baked moves").
//
//   1. Convert the download:  Blender -b --factory-startup --python tools/blender/body_clips.py -- --name hero_base \
//        --fingers --out evolution-3d/mixamo/hero_base/<file>.glb <clip>=<download.fbx>
//   2. Judge it, and bake it if asked:
//        npm run play -- "?pose&body=hero_base&file=<file>&clip=<clip>&name=<move name>&cap=0.8" run=scripts/runs/bake-mixamo.js
//      `&from=0.5&to=2` keeps those seconds of it; `&seat=0.42` gives him a seat at that height to sit on;
//      `&save=1` writes public/assets/hero/moves/<body>/<move_name>.json and its line in index.json.
// It prints the same check as every bake: frames broken and by which rule, most stress and where, skin.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const q = new URLSearchParams(location.search);
const body = q.get('body') ?? 'hero_base';
const file = q.get('file');
const name = q.get('name') ?? file;
const cap = +(q.get('cap') ?? 0.8);
const fps = 30;
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
// `gait=walk` or `gait=run` takes the body's own walk or run (public/assets/hero/clips/<body>.glb) instead of a file.
const url = q.has('gait') ? `/assets/hero/clips/${body}.glb` : `/evolution-3d/mixamo/${body}/${file}.glb`;
const gltf = await createGlbLoader().parseAsync(await (await fetch(url)).arrayBuffer(), '');
const clip = gltf.animations.find((a) => a.name === (q.get('clip') ?? q.get('gait'))) ?? gltf.animations[0];
const from = +(q.get('from') ?? 0);
const to = Math.min(clip.duration, +(q.get('to') ?? clip.duration));
// Every bone the recording turns, and the hips' place: sampled at 30 a second, as a bake keeps them.
const turns = clip.tracks.filter((t) => t.name.endsWith('.quaternion'));
const place = clip.tracks.find((t) => t.name === 'mixamorigHips.position');
const bones = turns.map((t) => t.name.split('.')[0]);
const at = [place, ...turns].map((t) => t.createInterpolant());
const count = Math.round((to - from) * fps) + 1;
const frames = [];
for (let n = 0; n < count; n++) {
  const t = Math.min(to, from + n / fps);
  frames.push(at.flatMap((i) => [...i.evaluate(t)].map((v) => +v.toFixed(5))));
}
if (q.has('seat')) P.seat(+q.get('seat'));
const b = P.bakeFrom(name, { bones, frames, duration: (count - 1) / fps, speed: 0, cap, loop: false, skip: [] });
if (q.has('seat')) P.seat(null);
const c = b.check;
const report = `${name}: ${b.duration.toFixed(2)} s, cap ${Math.round(cap * 100)}%, most ${Math.round(c.mostStress * 100)}% (${c.mostAt}), broken ${c.brokeIn}/${c.frames} ${JSON.stringify(c.byRule)}, skin ${c.skinCm} cm\n  first: ${c.first}\n  kinds: ${c.kinds.join(' | ')}\n  peaks: ${c.peaks.slice(0, 4).join(' | ')}`;
if (q.get('save') === '1') {
  const dir = `public/assets/hero/moves/${body}`;
  const index = await (await fetch(`/assets/hero/moves/${body}/index.json`)).json();
  const fileName = name.replace(/ /g, '_');
  index[name] = { file: `${fileName}.json`, duration: +b.duration.toFixed(3), loop: false, speed: 0, cap, framesBroken: c.brokeIn, frames: c.frames, mostStress: c.mostStress, mostAt: c.mostAt, skinCm: c.skinCm, thingCm: c.thingCm, thingIn: c.thingIn, rules: c.byRule, source: `Mixamo: ${file}` };
  saves[`${dir}/${fileName}.json`] = JSON.stringify(b);
  saves[`${dir}/index.json`] = JSON.stringify(index, null, 1);
}
return report;
