// Join two baked moves that follow each other (the second played from where the first ends: a try key's move and its
// `back`, a fall and the getting up): over its first `ease` seconds the second comes out of the first's last pose
// (the hips' place in a straight line, each bone's turn the shortest way), as warp-stool.js does for the stool. Without
// it the game jumps from one to the other in a frame (the stool's stand-up: the right hand 33.5 cm).
//   npm run play -- "?pose&body=hero_base&from=knocked out onto his back&to=get up from his back&ease=0.8&save=1" run=scripts/runs/join-moves.js
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const q = new URLSearchParams(location.search);
const THREE = await import('/node_modules/.vite/deps/three.js');
const get = async (name) => (await fetch(`/assets/hero/moves/hero_base/${name.replace(/ /g, '_')}.json`, { cache: 'no-store' })).json();
const a = await get(q.get('from'));
const b = await get(q.get('to'));
if (a.bones.join() !== b.bones.join()) return 'the two moves keep different bones';
const from = a.frames[a.frames.length - 1];
const gap = Math.hypot(from[0] - b.frames[0][0], from[1] - b.frames[0][1], from[2] - b.frames[0][2]);
const n = Math.round(+(q.get('ease') ?? 0.6) * b.fps);
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
let turned = 0;
for (let i = 0; i < Math.min(n, b.frames.length); i++) {
  const u = i / n;
  const w = 1 - u * u * (3 - 2 * u);
  const f = b.frames[i];
  for (let c = 0; c < 3; c++) f[c] = +(f[c] + (from[c] - f[c]) * w).toFixed(5);
  for (let c = 3; c + 3 < f.length; c += 4) {
    qa.fromArray(f, c);
    qb.fromArray(from, c);
    if (i === 0) turned = Math.max(turned, qa.angleTo(qb));
    qa.slerp(qb, w).toArray(f, c);
    for (let j = 0; j < 4; j++) f[c + j] = +f[c + j].toFixed(5);
  }
}
if (q.get('save') === '1') saves[`public/assets/hero/moves/hero_base/${q.get('to').replace(/ /g, '_')}.json`] = JSON.stringify(b);
return `${q.get('to')} now comes out of the end of ${q.get('from')} over ${(n / b.fps).toFixed(2)} s; they were ${(gap * 100).toFixed(0)} (hips' place, its own units ×100) and ${Math.round((turned * 180) / Math.PI)}° (most turned bone) apart`;
