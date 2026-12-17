// Bake every move of docs/hero-moves.md into public/assets/hero/moves, with each one's check (about six minutes):
// npm run play -- "?pose" run=scripts/runs/bake-moves.js
// For another body, `?pose&body=hero_base`: its moves go to public/assets/hero/moves/hero_base/ (bakedMoves.ts reads them).
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const out = [];
const all = ['idle', 'walk', 'run', 'eat a low berry', 'eat a berry', 'eat a high berry', 'draw the axe', 'put the axe back', 'sit on the floor', 'stand up from the floor', 'pick up the slime', 'put the slime down', 'feed the rabbit', 'stretch', 'look at his hand', 'pick up the log', 'put the log down'];
const index = {};
const body = new URLSearchParams(location.search).get('body');
const dir = body && body !== 'hero_clean' && body !== 'file' ? `public/assets/hero/moves/${body}` : 'public/assets/hero/moves';
for (const name of all) {
  const b = P.bake(name);
  const c = b.check;
  const file = name.replace(/ /g, '_');
  index[name] = { file: `${file}.json`, duration: +b.duration.toFixed(3), loop: b.loop, speed: b.speed, cap: b.cap, framesBroken: c.brokeIn, frames: c.frames, mostStress: c.mostStress, mostAt: c.mostAt, skinCm: c.skinCm, thingCm: c.thingCm, thingIn: c.thingIn, rules: c.byRule };
  out.push(`${name.padEnd(24)} ${String(b.duration.toFixed(1)).padStart(5)} s  cap ${Math.round(b.cap * 100)}%  most ${Math.round(c.mostStress * 100)}%  broken ${c.brokeIn}/${c.frames} ${JSON.stringify(c.byRule)}  skin ${c.skinCm} cm  held thing in him ${c.thingCm} cm`);
  saves[`${dir}/${file}.json`] = JSON.stringify(b);
}
saves[`${dir}/index.json`] = JSON.stringify(index, null, 1);
return out.join('\n');
