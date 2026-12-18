// Bake some moves into public/assets/hero/moves/<body>/, keeping the others' entries: by default the log's two (pick up, put
// down); "?pose&moves=pick up the slime,put the slime down" any others.
// npm run play -- "?pose" run=scripts/runs/bake-log.js   (bake-moves.js bakes them all, in about six minutes)
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const body = new URLSearchParams(location.search).get('body') ?? 'hero_base'; const dir = `public/assets/hero/moves/${body}`; const index = await (await fetch('/' + dir.replace('public/', '') + '/index.json')).json();
const out = [];
for (const name of (new URLSearchParams(location.search).get('moves') ?? 'pick up the log,put the log down').split(',')) {
  const b = P.bake(name);
  const c = b.check;
  const file = name.replace(/ /g, '_');
  index[name] = { file: `${file}.json`, duration: +b.duration.toFixed(3), loop: b.loop, speed: b.speed, cap: b.cap, framesBroken: c.brokeIn, frames: c.frames, mostStress: c.mostStress, mostAt: c.mostAt, skinCm: c.skinCm, thingCm: c.thingCm, thingIn: c.thingIn, rules: c.byRule };
  out.push(`${name.padEnd(24)} ${String(b.duration.toFixed(1)).padStart(5)} s  cap ${Math.round(b.cap * 100)}%  most ${Math.round(c.mostStress * 100)}% (${c.mostAt})  broken ${c.brokeIn}/${c.frames} ${JSON.stringify(c.byRule)} ${c.first ?? ''}  skin ${c.skinCm} cm  held thing in him ${c.thingCm} cm (${c.thingIn})`);
  saves[`${dir}/${file}.json`] = JSON.stringify(b);
}
saves[`${dir}/index.json`] = JSON.stringify(index, null, 1);
return out.join('\n');
