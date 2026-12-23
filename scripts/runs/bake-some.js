// Bake some of the pose lab's moves again and write them, keeping every other line of the index:
//   npm run play -- "?pose&body=hero_base&moves=pick up the slime,put the slime down" run=scripts/runs/bake-some.js
// (bake-moves.js bakes all of the lab's and writes an index of only those; this is for one or two.) `&save=0` says
// the numbers only.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const q = new URLSearchParams(location.search);
const dir = `public/assets/hero/moves/${q.get('body') ?? 'hero_base'}`;
const index = await (await fetch(`/${dir.replace('public/', '')}/index.json`, { cache: 'no-store' })).json();
const out = [];
for (const name of q.get('moves').split(',')) {
  // (The lab still has the first way of a move since written as curves: baked here it would take the new one's place.)
  if (/^written/.test(index[name]?.source ?? '') && !q.has('again')) { out.push(`${name}: left alone, it is ${index[name].source} (scripts/runs/author-acts.js); &again=1 to bake the lab's over it`); continue; }
  const b = P.bake(name);
  const c = b.check;
  const file = name.replace(/ /g, '_');
  const before = index[name];
  index[name] = { ...(before ?? {}), file: `${file}.json`, duration: +b.duration.toFixed(3), loop: b.loop, speed: b.speed, cap: b.cap, framesBroken: c.brokeIn, frames: c.frames, mostStress: c.mostStress, mostAt: c.mostAt, skinCm: c.skinCm, thingCm: c.thingCm, thingIn: c.thingIn, rules: c.byRule };
  out.push(`${name}: ${b.duration.toFixed(2)} s, broken ${c.brokeIn}/${c.frames} ${JSON.stringify(c.byRule)}, most ${Math.round(c.mostStress * 100)}%, skin ${c.skinCm} cm, thing ${c.thingCm} cm${before ? ` (was broken ${before.framesBroken}/${before.frames}, most ${Math.round(before.mostStress * 100)}%)` : ''}`);
  if (q.get('save') !== '0') saves[`${dir}/${file}.json`] = JSON.stringify(b);
}
if (q.get('save') !== '0') saves[`${dir}/index.json`] = JSON.stringify(index, null, 1);
return out.join('\n');
